import type { INestApplication } from '@nestjs/common';
import { and, asc, eq, like, or } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  lentRecords,
  lentRecordUndoneHandOvers,
} from '../src/database/schema';
import { runInTenantContext } from '../src/database/tenant-context';
import { LentRecordPrintService } from '../src/modules/loans/lent-record-print.service';
import { todayFor } from './utils/code-facts';
import {
  body,
  createE2eApp,
  createLocation,
  createPartner,
  registerOrganization,
} from './utils/fixtures';
import { item } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { buy, cad, expectBooksToReconcile } from './utils/valuation';

type Org = Awaited<ReturnType<typeof registerOrganization>>;

interface Pile {
  lineId: string;
  sku: string;
  quantity: string;
}

interface LentRecord {
  id: string;
  number: string;
  status: string;
  raisedByName: string;
  daysLate: number | null;
  cancelledByName: string | null;
  handedOverAt: string | null;
  receivedBy: string | null;
  lines: {
    id: string;
    back: string;
    closed: string;
    stillWithThem: string;
    lots: unknown[];
  }[];
  takeBacks: { id: string; piles: Pile[] }[];
  closes: { id: string; piles: Pile[] }[];
  undoneHandOvers: {
    handedOverAt: string;
    handedOverByName: string;
    receivedBy: string | null;
    undoneAt: string;
    undoneByName: string;
    undoReason: string;
  }[];
  undoneTakeBacks: {
    id: string;
    takenByName: string;
    piles: Pile[];
    undoneAt: string;
    undoneByName: string;
    undoReason: string;
  }[];
  undoneCloses: {
    id: string;
    closedByName: string;
    piles: Pile[];
    undoneAt: string;
    undoneByName: string;
    undoReason: string;
  }[];
  valueLent?: unknown;
}

/** The day `days` after a YYYY-MM-DD day. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * What was undone on a lent record (ADR-099, E11; S29a, K8, K22): its read
 * keeps each take-back, close and hand-over undone, with when, who and
 * why, for its History, while everything that counts them counts only
 * what stands; and the Activity log writes each loans action's quantities
 * as the page writes them (#160).
 */
describe('What was undone on a lent record (e2e)', () => {
  let app: INestApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createE2eApp();
    db = app.get<Database>(UNSAFE_GLOBAL_DB);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  afterEach(async () => {
    await expectBooksToReconcile(db);
  });

  /**
   * Acme Retail to lend to, Harbour Supply to buy from; Main, a site with
   * Shelf A inside holding 10 STAND at 5.00; CAD the base currency.
   */
  async function world() {
    const org = await registerOrganization(app, 'alpha');
    await org.agent
      .patch('/v1/organization')
      .send({ baseCurrency: 'CAD' })
      .expect(204);
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const supplier = await createPartner(org.agent, {
      name: 'Harbour Supply',
    });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const shelf = await createLocation(org.agent, {
      type: 'shelf',
      name: 'Shelf A',
      parentId: main,
    });
    const stand = await item(org.agent, 'STAND');
    await buy({ agent: org.agent, supplier, shelf }, stand, '10', cad('5.00'));
    const today = await todayFor(db, org.organizationId);
    return { org, acme, main, shelf, stand, today };
  }

  type World = Awaited<ReturnType<typeof world>>;

  async function raise(w: World, quantity: string) {
    return body<{ lentRecord: LentRecord }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines: [{ variantId: w.stand, quantity }],
        })
        .expect(201),
    ).lentRecord;
  }

  function handOver(w: World, id: string, receivedBy: string) {
    return w.org.agent
      .post(`/v1/lent-records/${id}/hand-over`)
      .send({ fromLocationId: w.main, receivedBy })
      .expect(204);
  }

  async function read(org: Org, id: string) {
    return body<{ lentRecord: LentRecord }>(
      await org.agent.get(`/v1/lent-records/${id}`).expect(200),
    ).lentRecord;
  }

  /**
   * Every figure that counts take-backs or closes (S29a): the record's
   * Back, Closed and Still with them, its status, late and value lent; the
   * paper; the list, its counts and total; the partner's page; Home's tile.
   */
  async function figures(w: World, id: string) {
    const record = await read(w.org, id);
    const list = (query: Record<string, string>) =>
      w.org.agent
        .get('/v1/lent-records')
        .query(query)
        .expect(200)
        .then((res) => res.body as unknown);
    const home = body<{ cards: { kind: string }[] }>(
      await w.org.agent.get('/v1/home').expect(200),
    );
    return {
      status: record.status,
      daysLate: record.daysLate,
      lines: record.lines,
      valueLent: record.valueLent,
      paper: await runInTenantContext(
        { userId: w.org.userId, organizationId: w.org.organizationId },
        () => app.get(LentRecordPrintService).read(id),
      ),
      list: await list({}),
      lent: await list({ status: 'lent' }),
      late: await list({ status: 'lent', due: 'late' }),
      partner: await list({ partnerId: w.acme }),
      tile: home.cards.find((card) => card.kind === 'lent'),
    };
  }

  /** The record lent from Main and made two days late. */
  async function lateRecord(w: World, quantity: string) {
    const raised = await raise(w, quantity);
    await handOver(w, raised.id, 'Li Wei');
    await db
      .update(lentRecords)
      .set({ expectedBack: dayFrom(w.today, -2) })
      .where(eq(lentRecords.id, raised.id));
    return read(w.org, raised.id);
  }

  it('keeps a take-back undone and a close undone with when, who and why, and every figure that counts them reads as before each, the record closed by each and open again (S29a, K8)', async () => {
    const w = await world();
    const record = await lateRecord(w, '6');
    const [line] = record.lines;
    const before = await figures(w, record.id);
    expect(before.status).toBe('lent');
    expect(before.daysLate).toBe(2);

    // Everything back closes the record; its undo opens it again.
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/take-back`)
      .send({
        piles: [
          {
            lineId: line.id,
            quantity: '6',
            condition: 'good',
            toLocationId: w.shelf,
          },
        ],
      })
      .expect(204);
    const taken = await figures(w, record.id);
    expect(taken.status).toBe('closed');
    expect(taken).not.toEqual(before);
    const [takeBack] = (await read(w.org, record.id)).takeBacks;
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/undo-take-back`)
      .send({ takeBackId: takeBack.id, reason: 'Counted twice by mistake' })
      .expect(204);
    expect(await figures(w, record.id)).toEqual(before);

    // Everything closed as lost, then the close undone.
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/close`)
      .send({
        piles: [
          {
            lineId: line.id,
            quantity: '6',
            outcome: 'lost',
            note: 'Not at the booth',
          },
        ],
      })
      .expect(204);
    expect((await figures(w, record.id)).status).toBe('closed');
    const [close] = (await read(w.org, record.id)).closes;
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/undo-close`)
      .send({ closeId: close.id, reason: 'Found in the van' })
      .expect(204);
    expect(await figures(w, record.id)).toEqual(before);

    const read2 = await read(w.org, record.id);
    const owner = read2.raisedByName;
    expect(read2.takeBacks).toEqual([]);
    expect(read2.closes).toEqual([]);
    expect(read2.undoneTakeBacks).toEqual([
      expect.objectContaining({
        id: takeBack.id,
        takenByName: owner,
        piles: [
          expect.objectContaining({
            lineId: line.id,
            sku: 'STAND',
            quantity: '6.0000',
          }),
        ],
        undoneAt: expect.any(String) as string,
        undoneByName: owner,
        undoReason: 'Counted twice by mistake',
      }),
    ]);
    expect(read2.undoneCloses).toEqual([
      expect.objectContaining({
        id: close.id,
        closedByName: owner,
        piles: [expect.objectContaining({ sku: 'STAND', quantity: '6.0000' })],
        undoneAt: expect.any(String) as string,
        undoneByName: owner,
        undoReason: 'Found in the van',
      }),
    ]);
  });

  it('keeps each hand-over undone, the last first, once handed over again and once cancelled, with who received it and why; a cancel names who (S29a)', async () => {
    const w = await world();
    const raised = await raise(w, '4');
    const owner = raised.raisedByName;
    await handOver(w, raised.id, 'Li Wei');
    const lent = await read(w.org, raised.id);
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/undo-hand-over`)
      .send({ reason: 'Wrong shelf' })
      .expect(204);

    // Its one home, written by the undo (S41a): the record keeps no
    // hand-over of its own while to hand over.
    const kept = await db
      .select({ reason: lentRecordUndoneHandOvers.undoReason })
      .from(lentRecordUndoneHandOvers)
      .where(eq(lentRecordUndoneHandOvers.lentRecordId, raised.id));
    expect(kept).toEqual([{ reason: 'Wrong shelf' }]);
    const undone = await read(w.org, raised.id);
    expect(undone).toMatchObject({
      status: 'to_hand_over',
      fromLocationId: null,
      handedOverAt: null,
      handedOverByName: null,
      receivedBy: null,
    });
    expect(undone).not.toHaveProperty('undoneAt');
    expect(undone).not.toHaveProperty('undoReason');
    const first = {
      handedOverAt: lent.handedOverAt,
      handedOverByName: owner,
      receivedBy: 'Li Wei',
      undoneAt: undone.undoneHandOvers[0]?.undoneAt,
      undoneByName: owner,
      undoReason: 'Wrong shelf',
    };
    expect(undone.undoneHandOvers).toEqual([first]);

    // Handed over again: the first stays, and this one stands.
    await handOver(w, raised.id, 'Mei Chen');
    const again = await read(w.org, raised.id);
    expect(again.status).toBe('lent');
    expect(again.receivedBy).toBe('Mei Chen');
    expect(again.undoneHandOvers).toEqual([first]);

    // Undone again, then cancelled: both, the last first.
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/undo-hand-over`)
      .send({ reason: 'Raised twice' })
      .expect(204);
    await w.org.agent.post(`/v1/lent-records/${raised.id}/cancel`).expect(204);
    const cancelled = await read(w.org, raised.id);
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.cancelledByName).toBe(owner);
    expect(cancelled.undoneHandOvers).toEqual([
      {
        handedOverAt: again.handedOverAt,
        handedOverByName: owner,
        receivedBy: 'Mei Chen',
        undoneAt: cancelled.undoneHandOvers[0]?.undoneAt,
        undoneByName: owner,
        undoReason: 'Raised twice',
      },
      first,
    ]);
    // Nothing left with them, and nothing counted twice.
    expect(cancelled.lines[0].lots).toEqual([]);
  });

  it('keeps a lent line an undone take-back names at Edit: changed in place by its id, and refused when removed or given another item (review 2, 2nd 5)', async () => {
    const w = await world();
    const banner = await item(w.org.agent, 'BANNER');
    const raised = await raise(w, '6');
    const [line] = raised.lines;
    await handOver(w, raised.id, 'Li Wei');
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/take-back`)
      .send({
        piles: [
          {
            lineId: line.id,
            quantity: '2',
            condition: 'good',
            toLocationId: w.shelf,
          },
        ],
      })
      .expect(204);
    const [takeBack] = (await read(w.org, raised.id)).takeBacks;
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/undo-take-back`)
      .send({ takeBackId: takeBack.id, reason: 'Counted twice by mistake' })
      .expect(204);
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/undo-hand-over`)
      .send({ reason: 'Wrong shelf' })
      .expect(204);

    // The line removed, another item in its place: refused, nothing changed.
    const refused = await w.org.agent
      .patch(`/v1/lent-records/${raised.id}`)
      .send({ lines: [{ variantId: banner, quantity: '1' }] })
      .expect(409);
    expect((refused.body as { message: string }).message).toBe(
      'STAND can’t be removed: History holds a step for it that was undone. Change its quantity, or cancel this record and start a new one.',
    );
    expect((await read(w.org, raised.id)).lines.map((one) => one.id)).toEqual([
      line.id,
    ]);

    // Sent with its id but another item: refused as removing it (2nd 5).
    const swapped = await w.org.agent
      .patch(`/v1/lent-records/${raised.id}`)
      .send({ lines: [{ id: line.id, variantId: banner, quantity: '6' }] })
      .expect(409);
    expect((swapped.body as { message: string }).message).toBe(
      'STAND can’t be removed: History holds a step for it that was undone. Change its quantity, or cancel this record and start a new one.',
    );
    expect((await read(w.org, raised.id)).lines).toMatchObject([
      { id: line.id, sku: 'STAND' },
    ]);

    // Sent with its id: changed in place, the undone take-back kept.
    await w.org.agent
      .patch(`/v1/lent-records/${raised.id}`)
      .send({
        lines: [
          { id: line.id, variantId: w.stand, quantity: '5' },
          { variantId: banner, quantity: '1' },
        ],
      })
      .expect(204);
    const edited = await read(w.org, raised.id);
    expect(edited.lines.map((one) => one.id)).toContain(line.id);
    expect(edited.lines).toHaveLength(2);
    expect(edited.undoneTakeBacks).toEqual([
      expect.objectContaining({
        id: takeBack.id,
        piles: [expect.objectContaining({ lineId: line.id, sku: 'STAND' })],
      }),
    ]);
  });

  it('keeps a lent line an undone close names at Edit, refused when removed (review 2’s close half, 2nd 28)', async () => {
    const w = await world();
    const banner = await item(w.org.agent, 'BANNER');
    const raised = await raise(w, '6');
    const [line] = raised.lines;
    await handOver(w, raised.id, 'Li Wei');
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/close`)
      .send({
        piles: [
          {
            lineId: line.id,
            quantity: '1',
            outcome: 'lost',
            note: 'Not found after the show',
          },
        ],
      })
      .expect(204);
    const [close] = (await read(w.org, raised.id)).closes;
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/undo-close`)
      .send({ closeId: close.id, reason: 'Found it in the van' })
      .expect(204);
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/undo-hand-over`)
      .send({ reason: 'Wrong shelf' })
      .expect(204);

    const refused = await w.org.agent
      .patch(`/v1/lent-records/${raised.id}`)
      .send({ lines: [{ variantId: banner, quantity: '1' }] })
      .expect(409);
    expect((refused.body as { message: string }).message).toBe(
      'STAND can’t be removed: History holds a step for it that was undone. Change its quantity, or cancel this record and start a new one.',
    );
  });

  it('keeps a borrowed line an undone give-back names at Edit: refused when removed or given another item, kept by its id (review 2, 2nd 5, C3)', async () => {
    const w = await world();
    const banner = await item(w.org.agent, 'BANNER');
    const borrowed = body<{ borrowedRecord: { id: string } }>(
      await w.org.agent
        .post('/v1/borrowed-records')
        .send({
          partnerId: w.acme,
          purpose: 'to_use',
          giveBackBy: dayFrom(w.today, 10),
          lines: [{ variantId: w.stand, quantity: '3', locationId: w.shelf }],
        })
        .expect(201),
    ).borrowedRecord;
    type Borrowed = {
      borrowedRecord: {
        lines: { id: string; sku: string | null }[];
        settlements: { id: string; undoneAt: string | null }[];
      };
    };
    const readBorrowed = async () =>
      body<Borrowed>(
        await w.org.agent
          .get(`/v1/borrowed-records/${borrowed.id}`)
          .expect(200),
      ).borrowedRecord;
    const [line] = (await readBorrowed()).lines;
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({ lines: [{ lineId: line.id, quantity: '2' }] })
      .expect(204);
    const [settlement] = (await readBorrowed()).settlements;
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
      .send({ settlementId: settlement.id, reason: 'Wrong record' })
      .expect(204);

    // The line left out, a typed one in its place: refused, nothing changed.
    const refused = await w.org.agent
      .patch(`/v1/borrowed-records/${borrowed.id}`)
      .send({
        lines: [
          { description: 'Folding table', quantity: '1', locationId: w.shelf },
        ],
      })
      .expect(409);
    expect((refused.body as { message: string }).message).toBe(
      'STAND can’t be removed: History holds a step for it that was undone. Change its quantity, or cancel this record and start a new one.',
    );

    // Kept by its id but another item, or words in its place: refused as
    // removing it, so History never names the wrong item (2nd 5, C3).
    for (const swap of [
      { variantId: banner },
      { description: 'Folding table' },
    ]) {
      const swapped = await w.org.agent
        .patch(`/v1/borrowed-records/${borrowed.id}`)
        .send({
          lines: [{ id: line.id, quantity: '3', locationId: w.shelf, ...swap }],
        })
        .expect(409);
      expect((swapped.body as { message: string }).message).toBe(
        'STAND can’t be removed: History holds a step for it that was undone. Change its quantity, or cancel this record and start a new one.',
      );
    }
    expect((await readBorrowed()).lines).toMatchObject([
      { id: line.id, sku: 'STAND' },
    ]);

    // Kept by its id: the undone give-back stays.
    await w.org.agent
      .patch(`/v1/borrowed-records/${borrowed.id}`)
      .send({
        lines: [
          {
            id: line.id,
            variantId: w.stand,
            quantity: '4',
            locationId: w.shelf,
          },
        ],
      })
      .expect(204);
    const edited = await readBorrowed();
    expect(edited.lines.map((one) => one.id)).toEqual([line.id]);
    expect(edited.settlements).toEqual([
      expect.objectContaining({
        id: settlement.id,
        undoneAt: expect.any(String) as string,
      }),
    ]);
  });

  it('names the first of the record’s lines where Edit leaves out two that History names (2nd 28)', async () => {
    const w = await world();
    const banner = await item(w.org.agent, 'BANNER');
    const borrowed = body<{
      borrowedRecord: { id: string; lines: { id: string }[] };
    }>(
      await w.org.agent
        .post('/v1/borrowed-records')
        .send({
          partnerId: w.acme,
          purpose: 'to_use',
          giveBackBy: dayFrom(w.today, 10),
          lines: [
            { variantId: w.stand, quantity: '3', locationId: w.shelf },
            { variantId: banner, quantity: '2', locationId: w.shelf },
          ],
        })
        .expect(201),
    ).borrowedRecord;
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({
        lines: borrowed.lines.map((line) => ({
          lineId: line.id,
          quantity: '1',
        })),
      })
      .expect(204);
    const { settlements } = body<{
      borrowedRecord: { settlements: { id: string }[] };
    }>(
      await w.org.agent.get(`/v1/borrowed-records/${borrowed.id}`).expect(200),
    ).borrowedRecord;
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
      .send({ settlementId: settlements[0].id, reason: 'Wrong record' })
      .expect(204);

    const refused = await w.org.agent
      .patch(`/v1/borrowed-records/${borrowed.id}`)
      .send({
        lines: [{ description: 'Tripod', quantity: '1', locationId: w.shelf }],
      })
      .expect(409);
    expect((refused.body as { message: string }).message).toMatch(/^STAND /);
  });

  it('writes every loans action’s quantities in the Activity log as the page writes them, 6 and never 6.0000, lent and borrowed (K22, #160)', async () => {
    const w = await world();
    const raised = await raise(w, '5');
    // Its lines changed before it leaves: what they were, as written
    // (review 25).
    await w.org.agent
      .patch(`/v1/lent-records/${raised.id}`)
      .send({
        lines: [{ id: raised.lines[0].id, variantId: w.stand, quantity: '6' }],
      })
      .expect(204);
    await handOver(w, raised.id, 'Li Wei');
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/undo-hand-over`)
      .send({ reason: 'Wrong shelf' })
      .expect(204);
    await handOver(w, raised.id, 'Li Wei');
    const [line] = (await read(w.org, raised.id)).lines;
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/take-back`)
      .send({
        piles: [
          {
            lineId: line.id,
            quantity: '2',
            condition: 'damaged',
            note: 'Scratched',
            toLocationId: w.shelf,
          },
        ],
      })
      .expect(204);
    const [takeBack] = (await read(w.org, raised.id)).takeBacks;
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/undo-take-back`)
      .send({ takeBackId: takeBack.id, reason: 'Wrong record' })
      .expect(204);
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/close`)
      .send({
        piles: [
          {
            lineId: line.id,
            quantity: '1',
            outcome: 'handed_out',
          },
        ],
      })
      .expect(204);
    const [close] = (await read(w.org, raised.id)).closes;
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/undo-close`)
      .send({ closeId: close.id, reason: 'Still at the booth' })
      .expect(204);
    await w.org.agent
      .post('/v1/lent-records/hand-over-now')
      .send({
        partnerId: w.acme,
        purpose: 'show',
        expectedBack: dayFrom(w.today, 10),
        lines: [{ variantId: w.stand, quantity: '1' }],
        fromLocationId: w.main,
      })
      .expect(201);

    const borrowed = body<{ borrowedRecord: { id: string } }>(
      await w.org.agent
        .post('/v1/borrowed-records')
        .send({
          partnerId: w.acme,
          purpose: 'to_use',
          giveBackBy: dayFrom(w.today, 10),
          lines: [{ variantId: w.stand, quantity: '3', locationId: w.shelf }],
        })
        .expect(201),
    ).borrowedRecord;
    const borrowedLine = body<{
      borrowedRecord: { lines: { id: string }[] };
    }>(await w.org.agent.get(`/v1/borrowed-records/${borrowed.id}`))
      .borrowedRecord.lines[0];
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({ lines: [{ lineId: borrowedLine.id, quantity: '2' }] })
      .expect(204);
    const settlement = body<{
      borrowedRecord: { settlements: { id: string }[] };
    }>(await w.org.agent.get(`/v1/borrowed-records/${borrowed.id}`))
      .borrowedRecord.settlements[0];
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
      .send({ settlementId: settlement.id, reason: 'Wrong record' })
      .expect(204);

    const entries = await db
      .select({ action: auditLog.action, payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, w.org.organizationId),
          or(
            like(auditLog.action, 'lent_record.%'),
            like(auditLog.action, 'borrowed_record.%'),
          ),
        ),
      )
      .orderBy(asc(auditLog.id));
    const items = (action: string) =>
      entries
        .filter((entry) => entry.action === action)
        .map((entry) => (entry.payload as { items?: string[] }).items);

    expect(items('lent_record.handed_over')).toEqual([
      ['STAND 6'],
      ['STAND 6'],
    ]);
    expect(items('lent_record.hand_over_undone')).toEqual([['STAND 6']]);
    expect(items('lent_record.taken_back')).toEqual([['STAND 2']]);
    expect(items('lent_record.take_back_undone')).toEqual([['STAND 2']]);
    expect(items('lent_record.goods_closed')).toEqual([['STAND 1']]);
    expect(items('lent_record.close_undone')).toEqual([['STAND 1']]);
    expect(items('lent_record.raised_and_handed_over')).toEqual([['STAND 1']]);
    // No loans action writes a quantity with four places, anywhere.
    for (const entry of entries) {
      expect([entry.action, JSON.stringify(entry.payload)]).not.toEqual([
        entry.action,
        expect.stringMatching(/\d\.\d{4}\b/),
      ]);
    }
    expect(entries.map((entry) => entry.action)).toEqual(
      expect.arrayContaining([
        'lent_record.created',
        'lent_record.raised_and_handed_over',
        'borrowed_record.created',
        'borrowed_record.given_back',
        'borrowed_record.give_back_undone',
      ]),
    );
  });
});
