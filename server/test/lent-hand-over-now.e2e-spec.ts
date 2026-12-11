import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { auditLog, lentRecords, stockMovements } from '../src/database/schema';
import { todayFor } from './utils/code-facts';
import {
  body,
  createE2eApp,
  createLocation,
  createPartner,
  registerOrganization,
} from './utils/fixtures';
import { holderPlaceOf } from './utils/holders';
import { item, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { expectBooksToReconcile } from './utils/valuation';

/** The day `days` after a YYYY-MM-DD day. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

interface PlanLine {
  lineId: string;
  variantId: string;
  sku: string;
  piles: { lotCode: string | null; locationId: string; take: string }[];
  shortBy: string | null;
  askedLot: { lotCode: string; held: string; rest: string } | null;
}

/**
 * Raise and hand over now (ADR-099, Q4b): Hand over's proposal before the
 * record exists, and the raise and its hand-over saved as one, in one
 * transaction, so a refused hand-over keeps no record and takes no number.
 */
describe('Lent records raised and handed over now (e2e)', () => {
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
   * Acme Retail; Main, a site with Shelf A and Shelf B; BOTTLE by lot, an
   * early lot on Shelf A and a late one on Shelf B; STAND without lots on
   * Shelf B.
   */
  async function world() {
    const org = await registerOrganization(app, 'alpha');
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const shelfA = await createLocation(org.agent, {
      type: 'shelf',
      name: 'Shelf A',
      parentId: main,
    });
    const shelfB = await createLocation(org.agent, {
      type: 'shelf',
      name: 'Shelf B',
      parentId: main,
    });
    const bottle = await item(org.agent, 'BOTTLE', true);
    const stand = await item(org.agent, 'STAND');
    const today = await todayFor(db, org.organizationId);
    await receive(org.agent, bottle, shelfA, '4', {
      code: 'B-EARLY',
      expiresAt: dayFrom(today, 30),
    });
    await receive(org.agent, bottle, shelfB, '20', {
      code: 'B-LATE',
      expiresAt: dayFrom(today, 90),
    });
    await receive(org.agent, stand, shelfB, '3');
    return { org, acme, main, shelfA, shelfB, bottle, stand, today };
  }

  type World = Awaited<ReturnType<typeof world>>;

  function record(w: World, changes: Record<string, unknown> = {}) {
    return {
      partnerId: w.acme,
      purpose: 'show',
      expectedBack: dayFrom(w.today, 10),
      lines: [
        { variantId: w.bottle, quantity: '6' },
        { variantId: w.stand, quantity: '2' },
      ],
      ...changes,
    };
  }

  async function recordsOf(w: World) {
    return db
      .select({ id: lentRecords.id })
      .from(lentRecords)
      .where(eq(lentRecords.organizationId, w.org.organizationId));
  }

  it('proposes before the record exists what Hand over proposes once it does, each line by its item, and writes nothing (Q4b, R3)', async () => {
    const w = await world();

    const now = body<{ handOver: { lines: PlanLine[] } }>(
      await w.org.agent
        .post('/v1/lent-records/hand-over-now/preview')
        .send({
          fromLocationId: w.main,
          expectedBack: dayFrom(w.today, 10),
          lines: record(w).lines,
        })
        .expect(200),
    ).handOver;
    expect(await recordsOf(w)).toEqual([]);

    const raised = body<{ lentRecord: { id: string } }>(
      await w.org.agent.post('/v1/lent-records').send(record(w)).expect(201),
    ).lentRecord;
    const then = body<{ handOver: { lines: PlanLine[] } }>(
      await w.org.agent
        .get(`/v1/lent-records/${raised.id}/hand-over`)
        .query({ fromLocationId: w.main })
        .expect(200),
    ).handOver;

    expect(now.lines.map((line) => line.lineId)).toEqual([w.bottle, w.stand]);
    const shape = (lines: PlanLine[]) =>
      lines.map(({ lineId: _lineId, ...line }) => line);
    expect(shape(now.lines)).toEqual(
      shape(
        [...then.lines].sort(
          (a, b) =>
            [w.bottle, w.stand].indexOf(a.variantId) -
            [w.bottle, w.stand].indexOf(b.variantId),
        ),
      ),
    );
    expect(now.lines[0].piles.map((pile) => [pile.lotCode, pile.take])).toEqual(
      [
        ['B-EARLY', '4.0000'],
        ['B-LATE', '2.0000'],
      ],
    );
  });

  it('raises and hands over in one save: the record Lent with its number and Received by, each lot at the holder’s place as a transfer naming it, a line chosen by hand by its item, one entry in the log (Q4b, R2, R3)', async () => {
    const w = await world();

    const lent = body<{
      lentRecord: {
        id: string;
        number: string;
        status: string;
        fromLocationId: string;
        receivedBy: string;
        lines: {
          sku: string;
          lots: { lotCode: string | null; quantity: string }[];
        }[];
      };
    }>(
      await w.org.agent
        .post('/v1/lent-records/hand-over-now')
        .send({
          ...record(w),
          fromLocationId: w.main,
          receivedBy: 'Li Wei',
          byHand: [
            {
              lineId: w.stand,
              locationId: w.shelfB,
              quantity: '2',
            },
          ],
        })
        .expect(201),
    ).lentRecord;

    expect(lent).toMatchObject({
      number: 'LN-000001',
      status: 'lent',
      fromLocationId: w.main,
      receivedBy: 'Li Wei',
    });
    expect(
      lent.lines.map((line) => [
        line.sku,
        line.lots.map((lot) => [lot.lotCode, lot.quantity]),
      ]),
    ).toEqual([
      [
        'BOTTLE',
        [
          ['B-EARLY', '4.0000'],
          ['B-LATE', '2.0000'],
        ],
      ],
      ['STAND', [[null, '2.0000']]],
    ]);

    const holder = await holderPlaceOf(app, w.org, w.acme);
    const moves = await db
      .select({
        toLocationId: stockMovements.toLocationId,
        referenceType: stockMovements.referenceType,
        referenceId: stockMovements.referenceId,
      })
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.organizationId, w.org.organizationId),
          eq(stockMovements.reason, 'transfer'),
        ),
      );
    expect(moves).toHaveLength(3);
    for (const move of moves) {
      expect(move).toEqual({
        toLocationId: holder,
        referenceType: 'lent_record',
        referenceId: lent.id,
      });
    }

    const logged = await db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, w.org.organizationId),
          eq(auditLog.resourceId, lent.id),
        ),
      );
    expect(logged).toEqual([{ action: 'lent_record.raised_and_handed_over' }]);
  });

  it('keeps nothing where the hand-over is refused: no record, no number taken, no stock moved (Q4b)', async () => {
    const w = await world();

    const refused = await w.org.agent
      .post('/v1/lent-records/hand-over-now')
      .send({
        ...record(w, {
          lines: [{ variantId: w.stand, quantity: '5' }],
        }),
        fromLocationId: w.main,
      });
    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect(refused.status).toBeLessThan(500);
    expect(await recordsOf(w)).toEqual([]);
    expect(
      await db
        .select({ id: stockMovements.id })
        .from(stockMovements)
        .where(
          and(
            eq(stockMovements.organizationId, w.org.organizationId),
            eq(stockMovements.reason, 'transfer'),
          ),
        ),
    ).toEqual([]);

    const raised = body<{ lentRecord: { number: string } }>(
      await w.org.agent.post('/v1/lent-records').send(record(w)).expect(201),
    ).lentRecord;
    expect(raised.number).toBe('LN-000001');
  });

  it('refuses an item twice, in the proposal and in the save, as a raise refuses: a record holds an item on one line, so its item names the line before the record exists (Q4b, R2)', async () => {
    const w = await world();
    const twice = record(w, {
      lines: [
        { variantId: w.bottle, quantity: '2' },
        { variantId: w.bottle, quantity: '1' },
      ],
    });
    const words = 'BOTTLE is on this record twice. Put all of it on one line.';

    const preview = await w.org.agent
      .post('/v1/lent-records/hand-over-now/preview')
      .send({
        fromLocationId: w.main,
        expectedBack: twice.expectedBack,
        lines: twice.lines,
      })
      .expect(400);
    expect(body<{ message: string }>(preview).message).toBe(words);

    const save = await w.org.agent
      .post('/v1/lent-records/hand-over-now')
      .send({ ...twice, fromLocationId: w.main })
      .expect(400);
    expect(body<{ message: string }>(save).message).toBe(words);
    expect(await recordsOf(w)).toEqual([]);
    expect(
      await db
        .select({ id: stockMovements.id })
        .from(stockMovements)
        .where(
          and(
            eq(stockMovements.organizationId, w.org.organizationId),
            eq(stockMovements.reason, 'transfer'),
          ),
        ),
    ).toEqual([]);
  });

  it('refuses as a raise refuses, a day already past, before anything is handed over (Q4b, R2)', async () => {
    const w = await world();

    await w.org.agent
      .post('/v1/lent-records/hand-over-now')
      .send({
        ...record(w, { expectedBack: dayFrom(w.today, -1) }),
        fromLocationId: w.main,
      })
      .expect(400);
    expect(await recordsOf(w)).toEqual([]);
  });
});
