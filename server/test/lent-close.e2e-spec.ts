import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { and, asc, eq, isNotNull, sql } from 'drizzle-orm';

import { ROLE_TEMPLATES } from '../src/core/authorization/permissions';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  stockLevels,
  stockMovements,
  valuationPools,
} from '../src/database/schema';
import { holdersApart } from '../src/modules/loans/holders-apart';
import { todayFor } from './utils/code-facts';
import {
  addMember,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  customRole,
  registerOrganization,
} from './utils/fixtures';
import { holderPlaceOf } from './utils/holders';
import { item, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';
import {
  buy,
  cad,
  expectBooksToReconcile,
  poolOf,
  valuationOf,
} from './utils/valuation';

type Org = Awaited<ReturnType<typeof registerOrganization>>;

type Outcome = 'lost' | 'damaged' | 'handed_out';

interface LentRecord {
  id: string;
  number: string;
  status: string;
  lines: {
    id: string;
    quantity: string;
    back: string;
    closed: string;
    stillWithThem: string;
    lots: {
      lotId: string | null;
      quantity: string;
      back: string;
      closed: string;
      stillWithThem: string;
    }[];
  }[];
  closes: {
    id: string;
    closedByName: string;
    piles: {
      lineId: string;
      lotId: string | null;
      quantity: string;
      outcome: Outcome;
      note: string | null;
    }[];
  }[];
}

interface Pile {
  lineId: string;
  lotId?: string;
  quantity: string;
  outcome: Outcome;
  note?: string;
}

/** The day `days` after a YYYY-MM-DD day. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function message(res: { body: unknown }): string {
  return body<{ message: string }>(res).message;
}

/**
 * Close what will not come back, and its undo (ADR-099, R5; S13a; F54):
 * lost or damaged as a correction, handed out as a sample, each out of the
 * holder's place at its pool's cost and naming the record; the undo one
 * movement for each the close made, naming it, at the value that left,
 * late costs since included; a recall reaching the holder through the
 * record.
 */
describe('Lent records closed (e2e)', () => {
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
   * Acme Retail, and Harbour Supply to buy from; Main, a site with Shelf A
   * inside; BOTTLE by lot and STAND without lots, both empty; CAD the base
   * currency.
   */
  async function world(slug = 'alpha') {
    const org = await registerOrganization(app, slug);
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
    const shelfA = await createLocation(org.agent, {
      type: 'shelf',
      name: 'Shelf A',
      parentId: main,
    });
    const bottle = await item(org.agent, 'BOTTLE', true);
    const stand = await item(org.agent, 'STAND');
    const today = await todayFor(db, org.organizationId);
    const s = { agent: org.agent, supplier, shelf: shelfA };
    return { org, acme, main, shelfA, bottle, stand, today, s };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /** A record raised for Acme and handed over from Main. */
  async function lent(
    w: World,
    lines: { variantId: string; quantity: string }[],
  ): Promise<LentRecord> {
    const raised = body<{ lentRecord: LentRecord }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines,
        })
        .expect(201),
    ).lentRecord;
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    return read(w.org, raised.id);
  }

  async function read(org: Org, id: string) {
    return body<{ lentRecord: LentRecord }>(
      await org.agent.get(`/v1/lent-records/${id}`).expect(200),
    ).lentRecord;
  }

  function close(org: Org, id: string, piles: Pile[]) {
    return org.agent.post(`/v1/lent-records/${id}/close`).send({ piles });
  }

  function undo(org: Org, id: string, closeId: string, reason: string) {
    return org.agent
      .post(`/v1/lent-records/${id}/undo-close`)
      .send({ closeId, reason });
  }

  /** The record's line's piles: `quantity` of it, lost, unless said. */
  function pile(
    record: LentRecord,
    quantity: string,
    outcome: Outcome = 'lost',
    note = 'Not found after the show',
  ): Pile {
    return { lineId: record.lines[0].id, quantity, outcome, note };
  }

  async function pool(variantId: string, lotId: string | null = null) {
    const row = await poolOf(db, variantId, lotId);
    return [row.quantity, row.value];
  }

  async function valueOf(org: Org) {
    const [row] = await db
      .select({ value: sql<string>`coalesce(sum(value), 0)::text` })
      .from(valuationPools)
      .where(eq(valuationPools.organizationId, org.organizationId));
    return row.value;
  }

  async function codeRow(org: Org, variantId: string) {
    const rows = body<{
      entries: {
        variantId: string;
        onHand: string;
        usable: string;
        lent: string;
      }[];
    }>(await org.agent.get('/v1/stock/by-code').expect(200)).entries;
    return rows.find((row) => row.variantId === variantId)!;
  }

  async function apart(org: Org) {
    return (await db.execute(holdersApart(org.organizationId))).rows;
  }

  /** The record's movements, in the order written. */
  async function movementsOf(org: Org, recordId: string) {
    return db
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.organizationId, org.organizationId),
          eq(stockMovements.referenceType, 'lent_record'),
          eq(stockMovements.referenceId, recordId),
        ),
      )
      .orderBy(asc(stockMovements.id));
  }

  /** The movements that name one they reverse, in the order written. */
  async function undoings(org: Org) {
    return db
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.organizationId, org.organizationId),
          isNotNull(stockMovements.reversesMovementId),
        ),
      )
      .orderBy(asc(stockMovements.id));
  }

  async function auditOf(org: Org, action: string) {
    return db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, org.organizationId),
          eq(auditLog.action, action),
        ),
      )
      .orderBy(asc(auditLog.id));
  }

  /** 10 received at no price; the receipt's value row, for its cost. */
  async function unpriced(w: World, variantId: string) {
    return (await valuationOf(db, await buy(w.s, variantId, '10'))).id;
  }

  const setCost = async (w: World, valuationId: string, unitPrice: string) =>
    body<{ cost: { held: string; issued: string } }>(
      await w.org.agent
        .put(`/v1/costs/valuations/${valuationId}`)
        .send(cad(unitPrice))
        .expect(200),
    ).cost;

  it('closes 1 of 4 lent as lost at its pool’s average, 104.50 of 110.00, and its undo brings back what left, 110.00: the undo’s movement the mirror of the close’s, naming it (R5, S13a)', async () => {
    const w = await world();
    await buy(w.s, w.stand, '10', cad('5.00'));
    await buy(w.s, w.stand, '10', cad('6.00'));
    const record = await lent(w, [{ variantId: w.stand, quantity: '4' }]);
    expect(await pool(w.stand)).toEqual(['20.0000', '110.000000']);
    const holder = await holderPlaceOf(app, w.org, w.acme);

    await close(w.org, record.id, [
      pile(record, '1', 'lost', 'Left behind at the booth'),
    ]).expect(204);

    expect(await pool(w.stand)).toEqual(['19.0000', '104.500000']);
    const closed = await read(w.org, record.id);
    expect(closed.status).toBe('lent');
    expect(closed.lines[0]).toMatchObject({
      quantity: '4.0000',
      back: '0.0000',
      closed: '1.0000',
      stillWithThem: '3.0000',
      lots: [
        {
          lotId: null,
          quantity: '4.0000',
          closed: '1.0000',
          stillWithThem: '3.0000',
        },
      ],
    });
    expect(closed.closes).toMatchObject([
      {
        piles: [
          {
            lineId: record.lines[0].id,
            sku: 'STAND',
            lotId: null,
            lotCode: null,
            quantity: '1.0000',
            outcome: 'lost',
            note: 'Left behind at the booth',
          },
        ],
      },
    ]);
    expect(await codeRow(w.org, w.stand)).toMatchObject({
      onHand: '19.0000',
      usable: '16.0000',
      lent: '3.0000',
    });
    expect(await apart(w.org)).toEqual([]);

    // A correction out of the holder's place, naming the record, at the
    // pool's average.
    const [, out] = await movementsOf(w.org, record.id);
    expect(out).toMatchObject({
      reason: 'adjustment',
      reasonDetail: 'lost',
      fromLocationId: holder,
      toLocationId: null,
      quantity: '1.0000',
      note: 'Left behind at the booth',
      reversesMovementId: null,
    });
    expect((await valuationOf(db, out.id)).value).toBe('-5.500000');

    await undo(w.org, record.id, closed.closes[0].id, 'Found it').expect(204);

    expect(await pool(w.stand)).toEqual(['20.0000', '110.000000']);
    const [back] = await undoings(w.org);
    expect(back).toMatchObject({
      variantId: out.variantId,
      lotId: out.lotId,
      quantity: out.quantity,
      fromLocationId: null,
      toLocationId: holder,
      reason: 'adjustment',
      reasonDetail: 'close_undone',
      referenceType: 'lent_record',
      referenceId: record.id,
      note: 'Found it',
      reversesMovementId: out.id,
    });
    expect((await valuationOf(db, back.id)).value).toBe('5.500000');
    const again = await read(w.org, record.id);
    expect(again.lines[0]).toMatchObject({
      closed: '0.0000',
      stillWithThem: '4.0000',
    });
    expect(again.closes).toEqual([]);
    expect(await codeRow(w.org, w.stand)).toMatchObject({
      onHand: '20.0000',
      lent: '4.0000',
    });
    expect(await apart(w.org)).toEqual([]);

    // What, and how it ended, in History; what happened stays out.
    const [closedEntry] = await auditOf(w.org, 'lent_record.goods_closed');
    expect(closedEntry.payload).toEqual({
      items: ['STAND 1'],
      lost: ['STAND 1'],
    });
    const [undoneEntry] = await auditOf(w.org, 'lent_record.close_undone');
    expect(undoneEntry.payload).toEqual({ items: ['STAND 1'] });
  });

  it('brings back what left when 10 more came in at 7.00 between: 180.00, not the day’s average; 3 then taken back leave it there (R5)', async () => {
    const w = await world();
    await buy(w.s, w.stand, '10', cad('5.00'));
    await buy(w.s, w.stand, '10', cad('6.00'));
    const record = await lent(w, [{ variantId: w.stand, quantity: '4' }]);
    await close(w.org, record.id, [pile(record, '1')]).expect(204);
    expect(await pool(w.stand)).toEqual(['19.0000', '104.500000']);

    await buy(w.s, w.stand, '10', cad('7.00'));
    expect(await pool(w.stand)).toEqual(['29.0000', '174.500000']);

    const [standing] = (await read(w.org, record.id)).closes;
    await undo(w.org, record.id, standing.id, 'Found it').expect(204);
    expect(await pool(w.stand)).toEqual(['30.0000', '180.000000']);

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/take-back`)
      .send({
        piles: [
          {
            lineId: record.lines[0].id,
            quantity: '3',
            condition: 'good',
            toLocationId: w.shelfA,
          },
        ],
      })
      .expect(204);
    expect(await pool(w.stand)).toEqual(['30.0000', '180.000000']);
  });

  it('names our own people and their words as whoever received goods they handed out, in the reader’s language, so a recall reaches them (2nd 26)', async () => {
    const w = await world();
    await receive(w.org.agent, w.bottle, w.shelfA, '10', {
      code: 'BT-2',
      expiry: 'none',
    });
    const raised = body<{ lentRecord: LentRecord }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          whoAndWhere: 'Maria, sales car',
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines: [{ variantId: w.bottle, quantity: '4' }],
        })
        .expect(201),
    ).lentRecord;
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    const record = await read(w.org, raised.id);
    const lotId = record.lines[0].lots[0].lotId!;
    await close(w.org, record.id, [
      {
        lineId: record.lines[0].id,
        lotId,
        quantity: '1',
        outcome: 'handed_out',
      },
    ]).expect(204);

    for (const [language, ours] of [
      ['en', 'Our own people'],
      ['fr-CA', 'Notre personnel'],
    ] as const) {
      const { recipients } = body<{
        recipients: {
          partnerId: string | null;
          partnerName: string | null;
          sampled: string;
        }[];
      }>(
        await w.org.agent
          .get(`/v1/stock/lots/${lotId}/trace`)
          .set('Accept-Language', language)
          .expect(200),
      );
      expect(recipients).toEqual([
        expect.objectContaining({
          partnerId: null,
          partnerName: `${ours} · Maria, sales car`,
          sampled: '1.0000',
        }),
      ]);
    }
  });

  it('hands out a sample from the holder’s place, which is not available, naming the record and never the partner: a lot’s trace and Movements name the holder, Where it is now the holder’s place; once undone the trace names no one (F54)', async () => {
    const w = await world();
    await receive(w.org.agent, w.bottle, w.shelfA, '10', {
      code: 'BT-1',
      expiry: 'none',
    });
    const record = await lent(w, [{ variantId: w.bottle, quantity: '4' }]);
    const lotId = record.lines[0].lots[0].lotId!;
    const holder = await holderPlaceOf(app, w.org, w.acme);

    await close(w.org, record.id, [
      {
        lineId: record.lines[0].id,
        lotId,
        quantity: '1',
        outcome: 'handed_out',
      },
    ]).expect(204);

    const moves = await movementsOf(w.org, record.id);
    expect(moves.at(-1)).toMatchObject({
      reason: 'sample',
      fromLocationId: holder,
      toLocationId: null,
      lotId,
      referenceType: 'lent_record',
      referenceId: record.id,
    });

    const trace = async () =>
      body<{
        balances: { locationId: string; quantity: string }[];
        recipients: {
          partnerId: string | null;
          partnerName: string | null;
          sampled: string;
        }[];
      }>(await w.org.agent.get(`/v1/stock/lots/${lotId}/trace`).expect(200));
    const traced = await trace();
    expect(traced.recipients).toEqual([
      expect.objectContaining({
        partnerId: w.acme,
        partnerName: 'Acme Retail',
        sampled: '1.0000',
      }),
    ]);
    expect(traced.balances).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          locationId: holder,
          locationName: 'Acme Retail',
          quantity: '3.0000',
        }),
      ]),
    );

    const sampled = body<{
      entries: {
        reason: string;
        recipient: { id: string; name: string; end: null } | null;
      }[];
    }>(
      await w.org.agent.get('/v1/stock/movements?reason=sample').expect(200),
    ).entries;
    expect(sampled.map((row) => row.recipient)).toEqual([
      { id: w.acme, name: 'Acme Retail', end: null },
    ]);

    const [standing] = (await read(w.org, record.id)).closes;
    await undo(
      w.org,
      record.id,
      standing.id,
      'Recorded on the wrong record',
    ).expect(204);
    expect((await trace()).recipients).toEqual([]);
    expect(await apart(w.org)).toEqual([]);
  });

  describe('a late cost, a close and its undo, in each order (R5)', () => {
    it('the cost, then the close, then its undo: the 1 leaves at 5.00 and comes back at it', async () => {
      const w = await world();
      const receipt = await unpriced(w, w.stand);
      await setCost(w, receipt, '5.00');
      const record = await lent(w, [{ variantId: w.stand, quantity: '4' }]);

      await close(w.org, record.id, [pile(record, '1')]).expect(204);
      expect(await pool(w.stand)).toEqual(['9.0000', '45.000000']);

      const [standing] = (await read(w.org, record.id)).closes;
      await undo(w.org, record.id, standing.id, 'Found it').expect(204);
      expect(await pool(w.stand)).toEqual(['10.0000', '50.000000']);
    });

    it('the close, then the cost, then its undo: the 1 away carries 5.00 of the 50.00 and its undo brings 5.00 back', async () => {
      const w = await world();
      const receipt = await unpriced(w, w.stand);
      const record = await lent(w, [{ variantId: w.stand, quantity: '4' }]);
      await close(w.org, record.id, [pile(record, '1')]).expect(204);

      expect(await setCost(w, receipt, '5.00')).toMatchObject({
        held: '45.000000',
        issued: '5.000000',
      });
      expect(await pool(w.stand)).toEqual(['9.0000', '45.000000']);

      const [standing] = (await read(w.org, record.id)).closes;
      await undo(w.org, record.id, standing.id, 'Found it').expect(204);
      const [back] = await undoings(w.org);
      expect((await valuationOf(db, back.id)).value).toBe('5.000000');
      expect(await pool(w.stand)).toEqual(['10.0000', '50.000000']);
    });

    it('the close, then its undo, then the cost: the cost follows the unit the undo brought back', async () => {
      const w = await world();
      const receipt = await unpriced(w, w.stand);
      const record = await lent(w, [{ variantId: w.stand, quantity: '4' }]);
      await close(w.org, record.id, [pile(record, '1')]).expect(204);
      const [standing] = (await read(w.org, record.id)).closes;
      await undo(w.org, record.id, standing.id, 'Found it').expect(204);
      expect(await pool(w.stand)).toEqual(['10.0000', '0.000000']);

      expect(await setCost(w, receipt, '5.00')).toMatchObject({
        held: '50.000000',
        issued: '0.000000',
      });
      expect(await pool(w.stand)).toEqual(['10.0000', '50.000000']);
    });
  });

  it('closes, undoes and closes again, each undo reversing its own close; the database takes a movement reversed once and never by itself (S13a)', async () => {
    const w = await world();
    await buy(w.s, w.stand, '10', cad('5.00'));
    const record = await lent(w, [{ variantId: w.stand, quantity: '4' }]);

    await close(w.org, record.id, [pile(record, '1')]).expect(204);
    const first = (await read(w.org, record.id)).closes[0];
    await undo(w.org, record.id, first.id, 'Found it').expect(204);
    await close(w.org, record.id, [
      pile(record, '2', 'damaged', 'Dropped from the stand'),
    ]).expect(204);
    const second = (await read(w.org, record.id)).closes[0];
    await undo(w.org, record.id, second.id, 'Wrong record').expect(204);

    const closes = (await movementsOf(w.org, record.id)).filter(
      (move) => move.reason === 'adjustment' && move.toLocationId === null,
    );
    expect(closes.map((move) => [move.reasonDetail, move.quantity])).toEqual([
      ['lost', '1.0000'],
      ['damaged', '2.0000'],
    ]);
    expect(
      (await undoings(w.org)).map((move) => [
        move.reversesMovementId,
        move.quantity,
      ]),
    ).toEqual([
      [closes[0].id, '1.0000'],
      [closes[1].id, '2.0000'],
    ]);
    expect(await pool(w.stand)).toEqual(['10.0000', '50.000000']);

    // The same movement reversed a second time, and a movement naming
    // itself, written straight to the ledger: the database refuses both.
    const [twice] = await undoings(w.org);
    const copy = (id: string, reverses: string) => sql`
      insert into stock_movements
        (id, organization_id, variant_id, sku, to_location_id, quantity,
         reason, reason_detail, note, actor_id, reverses_movement_id)
      select ${id}::uuid, organization_id, variant_id, sku, to_location_id,
        quantity, reason, reason_detail, note, actor_id, ${reverses}::uuid
      from stock_movements where id = ${twice.id}::uuid
    `;
    await expect(
      db.execute(copy(randomUUID(), twice.reversesMovementId!)),
    ).rejects.toMatchObject({
      cause: { constraint: 'stock_movements_reverses_movement_key' },
    });
    const self = randomUUID();
    await expect(db.execute(copy(self, self))).rejects.toMatchObject({
      cause: { constraint: 'stock_movements_reverses_other_check' },
    });
  });

  it('undoes a close once when two undos are sent at once, refusing the other, the pool where it was (S13a, E7)', async () => {
    const w = await world();
    await buy(w.s, w.stand, '10', cad('5.00'));
    await buy(w.s, w.stand, '10', cad('6.00'));
    const record = await lent(w, [{ variantId: w.stand, quantity: '4' }]);
    await close(w.org, record.id, [pile(record, '1')]).expect(204);
    const [standing] = (await read(w.org, record.id)).closes;

    const statuses = (
      await Promise.all([
        undo(w.org, record.id, standing.id, 'Found it'),
        undo(w.org, record.id, standing.id, 'Found it too'),
      ])
    )
      .map((res) => res.status)
      .sort();
    expect(statuses).toEqual([204, 409]);
    expect(await undoings(w.org)).toHaveLength(1);
    expect(await pool(w.stand)).toEqual(['20.0000', '110.000000']);
    expect(await apart(w.org)).toEqual([]);
  });

  it('undoes a close made before the item’s lot tracking started back into the start lot at the holder’s place, the close naming that lot (S2a, R5)', async () => {
    const w = await world();
    await buy(w.s, w.stand, '10', cad('5.00'));
    const record = await lent(w, [{ variantId: w.stand, quantity: '4' }]);
    await close(w.org, record.id, [pile(record, '1')]).expect(204);
    const holder = await holderPlaceOf(app, w.org, w.acme);

    const [{ product_id: productId }] = (
      await db.execute<{ product_id: string }>(
        sql`select product_id from product_variants where id = ${w.stand}::uuid`,
      )
    ).rows;
    const { lot } = body<{ lot: { id: string; code: string } }>(
      await w.org.agent
        .post(`/v1/products/${productId}/variants/${w.stand}/lot-tracking`)
        .send({ expiry: 'unknown' })
        .expect(201),
    );

    const started = await read(w.org, record.id);
    expect(started.closes[0].piles[0].lotId).toBe(lot.id);
    expect(started.lines[0].lots).toEqual([
      expect.objectContaining({
        lotId: lot.id,
        quantity: '4.0000',
        closed: '1.0000',
        stillWithThem: '3.0000',
      }),
    ]);

    await undo(w.org, record.id, started.closes[0].id, 'Found it').expect(204);

    const atHolder = await db
      .select({ lotId: stockLevels.lotId, quantity: stockLevels.quantity })
      .from(stockLevels)
      .where(
        and(
          eq(stockLevels.organizationId, w.org.organizationId),
          eq(stockLevels.locationId, holder),
        ),
      );
    expect(atHolder.filter((row) => row.quantity !== '0.0000')).toEqual([
      { lotId: lot.id, quantity: '4.0000' },
    ]);
    expect(await pool(w.stand, lot.id)).toEqual(['10.0000', '50.000000']);
    const [back] = await undoings(w.org);
    expect(back).toMatchObject({ lotId: null, toLocationId: holder });
    expect((await read(w.org, record.id)).lines[0].lots).toEqual([
      expect.objectContaining({ lotId: lot.id, stillWithThem: '4.0000' }),
    ]);
    expect(await apart(w.org)).toEqual([]);
  });

  it('refuses a record not handed over, a line not on it, lost or damaged with nothing said, a lot for an item without lots and more than is still with them, nothing moved; closes the rest and the record with it, its undo lending it again; Undo hand-over refused once anything is closed (R5, F62)', async () => {
    const w = await world();
    await buy(w.s, w.stand, '10', cad('5.00'));
    const raised = body<{ lentRecord: LentRecord }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'repair',
          expectedBack: dayFrom(w.today, 5),
          lines: [{ variantId: w.stand, quantity: '1' }],
        })
        .expect(201),
    ).lentRecord;
    expect(
      message(await close(w.org, raised.id, [pile(raised, '1')]).expect(409)),
    ).toBe(
      said('en', 'loans.close.notLent', {
        number: raised.number,
        status: 'to_hand_over',
      }),
    );

    const record = await lent(w, [{ variantId: w.stand, quantity: '4' }]);
    const value = await valueOf(w.org);
    const before = (await movementsOf(w.org, record.id)).length;

    await close(w.org, record.id, [
      { ...pile(record, '1'), lineId: randomUUID() },
    ]).expect(400);
    expect(
      message(
        await close(w.org, record.id, [
          { lineId: record.lines[0].id, quantity: '1', outcome: 'lost' },
        ]).expect(400),
      ),
    ).toBe(
      said('en', 'loans.close.noteNeeded', { sku: 'STAND', outcome: 'lost' }),
    );
    expect(
      message(
        await close(w.org, record.id, [
          { ...pile(record, '1'), lotId: randomUUID() },
        ]).expect(400),
      ),
    ).toBe(
      said('en', 'loans.close.lotOfLine', {
        kind: 'loan',
        sku: 'STAND',
        number: record.number,
        tracked: 'no',
      }),
    );
    expect(
      message(
        await close(w.org, record.id, [
          pile(record, '3'),
          pile(record, '2', 'handed_out'),
        ]).expect(409),
      ),
    ).toBe(
      said('en', 'loans.close.moreThanWithThem', {
        count: '4',
        sku: 'STAND',
        lot: '',
        tracked: 'no',
      }),
    );
    expect((await movementsOf(w.org, record.id)).length).toBe(before);
    expect(await valueOf(w.org)).toBe(value);

    await close(w.org, record.id, [
      { lineId: record.lines[0].id, quantity: '1', outcome: 'handed_out' },
    ]).expect(204);
    const undoHandOver = await w.org.agent
      .post(`/v1/lent-records/${record.id}/undo-hand-over`)
      .send({ reason: 'Recorded by mistake' })
      .expect(409);
    expect(message(undoHandOver)).toBe(
      said('en', 'loans.undoHandOver.closed', { number: record.number }),
    );

    await close(w.org, record.id, [pile(record, '3')]).expect(204);
    const whole = await read(w.org, record.id);
    expect(whole.status).toBe('closed');
    expect(whole.lines[0].stillWithThem).toBe('0.0000');
    expect(
      (await auditOf(w.org, 'lent_record.goods_closed')).map(
        (entry) => entry.payload,
      ),
    ).toEqual([
      { items: ['STAND 1'], handedOut: ['STAND 1'] },
      { items: ['STAND 3'], lost: ['STAND 3'], closed: true },
    ]);

    // The last close undone: the record is lent again, 3 still with them.
    await undo(w.org, record.id, whole.closes[0].id, 'Found them').expect(204);
    const reopened = await read(w.org, record.id);
    expect(reopened.status).toBe('lent');
    expect(reopened.lines[0].stillWithThem).toBe('3.0000');
    expect(
      message(
        await undo(w.org, record.id, whole.closes[0].id, 'Again').expect(409),
      ),
    ).toBe(
      said('en', 'loans.undoClose.none', {
        kind: 'loan',
        number: record.number,
      }),
    );
    expect(await apart(w.org)).toEqual([]);
  });

  it('is closed and undone with stock.adjust, never with stock.move alone, and never across organizations (A3)', async () => {
    const w = await world();
    await receive(w.org.agent, w.stand, w.shelfA, '5');
    const record = await lent(w, [{ variantId: w.stand, quantity: '2' }]);
    await customRole(
      app,
      w.org.organizationId,
      'Warehouse',
      ROLE_TEMPLATES.warehouse.permissions,
    );
    const warehouse = await addMember(
      app,
      w.org,
      'warehouse@alpha.test',
      'Warehouse',
    );
    await warehouse
      .post(`/v1/lent-records/${record.id}/close`)
      .send({ piles: [pile(record, '1')] })
      .expect(403);

    await close(w.org, record.id, [pile(record, '1')]).expect(204);
    const closeId = (await read(w.org, record.id)).closes[0].id;
    await warehouse
      .post(`/v1/lent-records/${record.id}/undo-close`)
      .send({ closeId, reason: 'Not mine' })
      .expect(403);

    const beta = await world('beta');
    await beta.org.agent
      .post(`/v1/lent-records/${record.id}/close`)
      .send({ piles: [pile(record, '1')] })
      .expect(404);
    await beta.org.agent
      .post(`/v1/lent-records/${record.id}/undo-close`)
      .send({ closeId, reason: 'Not ours' })
      .expect(404);
    expect((await read(w.org, record.id)).closes).toHaveLength(1);
  });
});
