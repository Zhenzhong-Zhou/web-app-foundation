import type { INestApplication } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';

import { todayIn } from '../src/common/today';
import {
  type Database,
  type Transaction,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  exchangeRates,
  type MovementReason,
  stockMovements,
  stockValuations,
} from '../src/database/schema';
import { each, expectCostToFollow } from './utils/cost-follows';
import {
  body,
  createE2eApp,
  createLocation,
  createPartner,
  createVariant,
  registerOrganization,
} from './utils/fixtures';
import { resetDatabase } from './utils/reset-db';
import { clearOfMidnight, KIRITIMATI, PAGO_PAGO } from './utils/time-zones';
import {
  buy,
  cad,
  expectBooksToReconcile,
  lotIdOf,
  move,
  poolOf,
  sellAndShip,
  usd,
  valuationOf,
} from './utils/valuation';

interface OrderResponse {
  id: string;
  lines: { id: string; variantId: string }[];
}

/**
 * Value is a ledger beside the quantity ledger (ADR-048). Values are
 * compared as strings, as quantities are: numeric(18, 6) round-trips as
 * '1900.000000', and parsing it here would be the conversion ADR-025
 * forbids.
 */
describe('Stock valuation (e2e)', () => {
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

  /**
   * The reconciliation ADR-048 promises, after every test: each pool equals
   * the sum of its valuations, in quantity and in value, and its quantity
   * equals its stock levels; and no stock sits outside a pool. Written in
   * SQL here rather than through the service, because a check that reuses
   * the code under test agrees with itself while both are wrong.
   */
  afterEach(async () => {
    await expectBooksToReconcile(db);
  });

  async function setup(slugish: string, base: string | null = 'CAD') {
    const { agent, organizationId, userId } = await registerOrganization(
      app,
      slugish,
    );

    if (base) {
      await agent
        .patch('/v1/organization')
        .send({ baseCurrency: base })
        .expect(204);
    }

    const location = async (name: string) =>
      await createLocation(agent, { type: 'site', name });

    const partner = async (name: string, code: string) =>
      await createPartner(agent, { name, code });

    return {
      agent,
      organizationId,
      userId,
      shelf: await location('Shelf'),
      bin: await location('Returns'),
      supplier: await partner('Cascade Botanicals', 'CASC'),
      customer: await partner('Northside Pharmacy', 'NORTH'),
    };
  }

  type Setup = Awaited<ReturnType<typeof setup>>;

  async function variant(s: Setup, sku: string, tracksLots = false) {
    return await createVariant(s.agent, {
      type: 'material',
      name: sku,
      variant: { sku, tracksLots },
    });
  }

  async function movementWith(reason: MovementReason) {
    const [row] = await db
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.reason, reason));
    return row;
  }

  describe('receipts', () => {
    it('values a receipt at the price on its purchase line', async () => {
      const s = await setup('alpha');
      const blend = await variant(s, 'BLEND-FOCUS', true);

      const receipt = await buy(s, blend, '50', cad('38'), { code: 'BF-2609' });

      const row = await valuationOf(db, receipt);
      expect(row).toMatchObject({
        kind: 'movement',
        quantity: '50.0000',
        value: '1900.000000',
        unitPrice: '38.0000',
        currency: 'CAD',
        exchangeRate: null,
        needsCost: false,
      });

      const pool = await poolOf(db, blend, await lotIdOf(db, 'BF-2609'));
      expect(pool.quantity).toBe('50.0000');
      expect(pool.value).toBe('1900.000000');
    });

    it('records a receipt with no price at zero, and marks it as needing a cost', async () => {
      const s = await setup('alpha');
      const scoop = await variant(s, 'SCOOP');

      const byHand = await move(s, {
        variantId: scoop,
        toLocationId: s.shelf,
        quantity: '5',
        reason: 'receipt',
      });
      const unpriced = await buy(s, scoop, '5');

      for (const id of [byHand, unpriced]) {
        expect(await valuationOf(db, id)).toMatchObject({
          value: '0.000000',
          unitPrice: null,
          needsCost: true,
        });
      }
    });

    it('converts a foreign price at the latest rate, and waits when there is none', async () => {
      const s = await setup('alpha');
      const extract = await variant(s, 'EXTRACT');

      const early = await buy(s, extract, '100', usd('0.25'));

      // Kept as paid, so setting a rate later has something to convert.
      expect(await valuationOf(db, early)).toMatchObject({
        value: '0.000000',
        unitPrice: '0.2500',
        currency: 'USD',
        exchangeRate: null,
        needsCost: true,
      });

      await db.insert(exchangeRates).values([
        {
          organizationId: s.organizationId,
          currency: 'USD',
          rateDate: '2000-01-01',
          rate: '1.37',
        },
        // Dated after today, so never the rate for a receipt made now.
        {
          organizationId: s.organizationId,
          currency: 'USD',
          rateDate: '2999-01-01',
          rate: '9',
        },
      ]);

      const later = await buy(s, extract, '100', usd('0.25'));

      expect(await valuationOf(db, later)).toMatchObject({
        value: '34.250000',
        exchangeRate: '1.37000000',
        needsCost: false,
      });
    });

    /**
     * "On or before" includes the day itself: a rate entered this morning is
     * the rate for a receipt this afternoon. The organization's today, UTC
     * until it sets a zone, because that is the day valuation reads
     * (ADR-052, ADR-072).
     */
    it('uses a rate entered for the day of the receipt', async () => {
      const s = await setup('alpha');
      const extract = await variant(s, 'EXTRACT');

      const day = todayIn('UTC');

      await db.insert(exchangeRates).values([
        {
          organizationId: s.organizationId,
          currency: 'USD',
          rateDate: '2000-01-01',
          rate: '1.37',
        },
        {
          organizationId: s.organizationId,
          currency: 'USD',
          rateDate: day,
          rate: '1.40',
        },
      ]);

      const received = await buy(s, extract, '100', usd('0.25'));

      expect(await valuationOf(db, received)).toMatchObject({
        value: '35.000000',
        exchangeRate: '1.40000000',
        needsCost: false,
      });
    });

    /**
     * The organization's today, not UTC's (ADR-048, ADR-072): Kiritimati is
     * always a day or two ahead of Pago Pago, and UTC's day is one of the
     * two or between them, so a receipt costed by UTC's day would take the
     * wrong rate in at least one.
     */
    it("costs a receipt at the rate for the organization's today", async () => {
      const s = await setup('alpha');
      const extract = await variant(s, 'EXTRACT');

      await clearOfMidnight([KIRITIMATI, PAGO_PAGO]);
      await db.insert(exchangeRates).values([
        {
          organizationId: s.organizationId,
          currency: 'USD',
          rateDate: todayIn(PAGO_PAGO),
          rate: '1.30',
        },
        {
          organizationId: s.organizationId,
          currency: 'USD',
          rateDate: todayIn(KIRITIMATI),
          rate: '1.40',
        },
      ]);

      for (const [zone, rate] of [
        [PAGO_PAGO, '1.30000000'],
        [KIRITIMATI, '1.40000000'],
      ] as const) {
        await s.agent
          .patch('/v1/organization')
          .send({ timeZone: zone })
          .expect(204);
        const received = await buy(s, extract, '100', usd('0.25'));
        expect(await valuationOf(db, received)).toMatchObject({
          exchangeRate: rate,
          needsCost: false,
        });
      }
    });

    it('values nothing until the organization has a base currency', async () => {
      const s = await setup('alpha', null);
      const scoop = await variant(s, 'SCOOP');

      const receipt = await buy(s, scoop, '10', cad('2'));

      expect(await valuationOf(db, receipt)).toMatchObject({
        value: '0.000000',
        unitPrice: '2.0000',
        currency: 'CAD',
        needsCost: true,
      });
    });

    it('refuses a cost sent by a client', async () => {
      const s = await setup('alpha');
      const scoop = await variant(s, 'SCOOP');

      await s.agent
        .post('/v1/stock/movements')
        .send({
          variantId: scoop,
          toLocationId: s.shelf,
          quantity: '5',
          reason: 'receipt',
          cost: cad('1'),
        })
        .expect(400);
    });
  });

  describe('the average', () => {
    it('averages a lot that arrives twice at different prices', async () => {
      const s = await setup('alpha');
      const blend = await variant(s, 'BLEND-FOCUS', true);

      await buy(s, blend, '10', cad('2'), { code: 'L2024-A' });
      await buy(s, blend, '10', cad('3'), { code: 'L2024-A' });

      const lotId = await lotIdOf(db, 'L2024-A');
      const pool = await poolOf(db, blend, lotId);
      expect(pool.quantity).toBe('20.0000');
      expect(pool.value).toBe('50.000000');

      const out = await move(s, {
        variantId: blend,
        lotId,
        fromLocationId: s.shelf,
        quantity: '5',
        reason: 'shipment',
      });

      expect((await valuationOf(db, out)).value).toBe('-12.500000');
    });

    it('keeps a moving average without lots, and the last unit out takes what is left', async () => {
      const s = await setup('alpha');
      const bottle = await variant(s, 'BOTTLE-60');

      await buy(s, bottle, '10', cad('1'));
      await buy(s, bottle, '20', cad('2'));

      const first = await move(s, {
        variantId: bottle,
        fromLocationId: s.shelf,
        quantity: '10',
        reason: 'shipment',
      });

      // 10 × 50 ÷ 30, rounded to six places.
      expect((await valuationOf(db, first)).value).toBe('-16.666667');

      const last = await move(s, {
        variantId: bottle,
        fromLocationId: s.shelf,
        quantity: '20',
        reason: 'shipment',
      });

      // What was left, exactly, rather than 20 × 1.666667.
      expect((await valuationOf(db, last)).value).toBe('-33.333333');

      const pool = await poolOf(db, bottle);
      expect(pool.quantity).toBe('0.0000');
      expect(pool.value).toBe('0.000000');
    });

    it('writes nothing for a transfer', async () => {
      const s = await setup('alpha');
      const scoop = await variant(s, 'SCOOP');

      await buy(s, scoop, '10', cad('2'));

      await move(s, {
        variantId: scoop,
        fromLocationId: s.shelf,
        toLocationId: s.bin,
        quantity: '4',
        reason: 'transfer',
      });

      const rows = await db
        .select()
        .from(stockValuations)
        .where(eq(stockValuations.variantId, scoop));
      expect(rows).toHaveLength(1);

      const pool = await poolOf(db, scoop);
      expect(pool.quantity).toBe('10.0000');
      expect(pool.value).toBe('20.000000');
    });

    it('takes found stock at its pool’s average, and a new pool at zero', async () => {
      const s = await setup('alpha');
      const scoop = await variant(s, 'SCOOP');
      const lid = await variant(s, 'LID');

      await buy(s, scoop, '10', cad('2'));

      const found = await move(s, {
        variantId: scoop,
        toLocationId: s.shelf,
        quantity: '5',
        reason: 'adjustment',
        note: 'Found behind the rack',
      });

      expect(await valuationOf(db, found)).toMatchObject({
        value: '10.000000',
        needsCost: false,
      });

      const opening = await move(s, {
        variantId: lid,
        toLocationId: s.shelf,
        quantity: '5',
        reason: 'adjustment',
        note: 'Opening count',
      });

      expect(await valuationOf(db, opening)).toMatchObject({
        value: '0.000000',
        needsCost: true,
      });
    });
  });

  describe('stock coming back', () => {
    /**
     * 10 at 2 and 10 at 3 average 2.50; 4 ship at that; 10 more arrive at
     * 4, moving the average to 80 ÷ 26. What comes back left at 2.50.
     */
    async function shippedThenRepriced(s: Setup) {
      const scoop = await variant(s, 'SCOOP');

      await buy(s, scoop, '10', cad('2'));
      await buy(s, scoop, '10', cad('3'));

      const sale = await sellAndShip(s, scoop, '4');

      const shipped = await movementWith('shipment');
      expect((await valuationOf(db, shipped.id)).value).toBe('-10.000000');

      await buy(s, scoop, '10', cad('4'));

      return { scoop, ...sale };
    }

    it('takes a return back at the cost it shipped at', async () => {
      const s = await setup('alpha');
      const { order } = await shippedThenRepriced(s);

      await s.agent
        .post(`/v1/orders/${order.id}/returns`)
        .send({
          toLocationId: s.bin,
          reason: 'damaged in transit',
          lines: [{ lineId: order.lines[0].id, quantity: '1' }],
        })
        .expect(201);

      const returned = await movementWith('return');
      expect((await valuationOf(db, returned.id)).value).toBe('2.500000');
    });

    it('reverses a voided shipment at the cost it left at', async () => {
      const s = await setup('alpha');
      const { order, shipmentId } = await shippedThenRepriced(s);

      await s.agent
        .post(`/v1/orders/${order.id}/shipments/${shipmentId}/void`)
        .send({ reason: 'Recorded before the box left' })
        .expect(204);

      const reversal = await movementWith('adjustment');
      expect((await valuationOf(db, reversal.id)).value).toBe('10.000000');
    });
  });

  /**
   * A return with no cost it shipped at (#661; ADR-048 amended): a
   * shipment from before costs were kept, or a "Returned" receipt on Stock
   * with no order. It lands at its pool's average where the pool has one,
   * its row saying so, and otherwise waits; either takes a cost on its own
   * row.
   */
  describe('a return with no shipped cost', () => {
    /**
     * As if costs began now: the code's value rows gone, what is on hand
     * an opening balance at its value, as migration 0033 opened it. A
     * shipment already made then has no value rows.
     */
    async function costsKeptFromNow(variantId: string) {
      await db.execute(sql`
        delete from stock_valuations where variant_id = ${variantId}::uuid
      `);
      await db.execute(sql`
        insert into stock_valuations
          (organization_id, variant_id, lot_id, kind, quantity, value,
           needs_cost)
        select organization_id, variant_id, lot_id, 'opening', quantity,
               value, false
        from valuation_pools
        where variant_id = ${variantId}::uuid and quantity <> 0
      `);
    }

    async function returnOne(s: Setup, order: OrderResponse) {
      await s.agent
        .post(`/v1/orders/${order.id}/returns`)
        .send({
          toLocationId: s.bin,
          reason: 'damaged in transit',
          lines: [{ lineId: order.lines[0].id, quantity: '1' }],
        })
        .expect(201);
      return await valuationOf(db, (await movementWith('return')).id);
    }

    async function waiting(s: Setup) {
      const res = await s.agent.get('/v1/costs/needs-cost').expect(200);
      return body<{
        entries: { id: string; reason: string; takesCost: boolean }[];
      }>(res).entries;
    }

    /** Set cost's answer, for the three checks (R2; review 77). */
    async function setCost(s: Setup, valuationId: string, unitPrice: string) {
      return body<{
        cost: { held: string; issued: string; followed: { value: string }[] };
      }>(
        await s.agent
          .put(`/v1/costs/valuations/${valuationId}`)
          .send({ unitPrice, currency: 'CAD' })
          .expect(200),
      ).cost;
    }

    it('lands an order’s return at its pool’s average, marked so, and Set cost corrects it', async () => {
      const s = await setup('alpha');
      const scoop = await variant(s, 'SCOOP');
      await buy(s, scoop, '10', cad('2'));
      const { order } = await sellAndShip(s, scoop, '4');
      await costsKeptFromNow(scoop);

      const row = await returnOne(s, order);
      expect(row).toMatchObject({
        value: '2.000000',
        needsCost: false,
        referenceType: 'valuation_pool',
        referenceId: (await poolOf(db, scoop)).id,
      });

      const cost = await setCost(s, row.id, '3');
      expect((await poolOf(db, scoop)).value).toBe('15.000000');
      // 2.00 at the average to 3.00: 1.00 more.
      await expectCostToFollow(db, {
        variantId: scoop,
        change: '1.000000',
        most: each('3'),
        answer: cost,
      });
    });

    it('lets an order’s return that waits, its pool empty, take a cost on its own row', async () => {
      const s = await setup('alpha');
      const scoop = await variant(s, 'SCOOP');
      await buy(s, scoop, '4', cad('2'));
      const { order } = await sellAndShip(s, scoop, '4');
      await costsKeptFromNow(scoop);

      const row = await returnOne(s, order);
      expect(row).toMatchObject({
        value: '0.000000',
        needsCost: true,
        referenceType: null,
      });
      expect(await waiting(s)).toEqual([
        expect.objectContaining({ id: row.id, takesCost: true }),
      ]);

      const cost = await setCost(s, row.id, '2.50');
      expect((await poolOf(db, scoop)).value).toBe('2.500000');
      await expectCostToFollow(db, {
        variantId: scoop,
        change: '2.500000',
        most: each('2.50'),
        answer: cost,
      });
      expect(await waiting(s)).toEqual([]);
    });

    it('lands a “Returned” receipt with no order at its lot’s average, and its lot’s history says so', async () => {
      const s = await setup('alpha');
      const blend = await variant(s, 'BLEND-FOCUS', true);
      const bought = await buy(s, blend, '10', cad('2'), { code: 'BF-2609' });
      const lotId = await lotIdOf(db, 'BF-2609');

      const returned = await move(s, {
        variantId: blend,
        lotId,
        toLocationId: s.shelf,
        quantity: '5',
        reason: 'receipt',
        reasonDetail: 'returned',
      });
      const row = await valuationOf(db, returned);
      expect(row).toMatchObject({
        value: '10.000000',
        needsCost: false,
        referenceType: 'valuation_pool',
      });

      const res = await s.agent.get(`/v1/costs/lots/${lotId}`).expect(200);
      const { entries } = body<{
        lotCost: {
          entries: { id: string; atPoolAverage: boolean; takesCost: boolean }[];
        };
      }>(res).lotCost;
      const bySet = (id: string) => entries.find((e) => e.id === id);
      expect(bySet(row.id)).toMatchObject({
        atPoolAverage: true,
        takesCost: true,
      });
      expect(bySet((await valuationOf(db, bought)).id)).toMatchObject({
        atPoolAverage: false,
        takesCost: true,
      });

      const cost = await setCost(s, row.id, '2.40');
      expect((await poolOf(db, blend, lotId)).value).toBe('32.000000');
      // 5 at the average, 10.00, to 2.40 each: 2.00 more.
      await expectCostToFollow(db, {
        variantId: blend,
        change: '2.000000',
        most: each('2.40'),
        answer: cost,
      });
    });

    it('lets a “Returned” receipt wait where its pool waits, and take a cost', async () => {
      const s = await setup('alpha');
      const lid = await variant(s, 'LID');
      await move(s, {
        variantId: lid,
        toLocationId: s.shelf,
        quantity: '5',
        reason: 'receipt',
      });

      const returned = await move(s, {
        variantId: lid,
        toLocationId: s.shelf,
        quantity: '1',
        reason: 'receipt',
        reasonDetail: 'returned',
      });
      const row = await valuationOf(db, returned);
      expect(row).toMatchObject({
        value: '0.000000',
        needsCost: true,
        referenceType: null,
      });
      expect(
        (await waiting(s)).map(({ reason, takesCost }) => [reason, takesCost]),
      ).toEqual([
        ['receipt', true],
        ['receipt', true],
      ]);

      const cost = await setCost(s, row.id, '4');
      expect((await poolOf(db, lid)).value).toBe('4.000000');
      await expectCostToFollow(db, {
        variantId: lid,
        change: '4.000000',
        most: each('4'),
        answer: cost,
      });
    });
  });

  describe('base currency', () => {
    it('sets one, refusing anything but an ISO code', async () => {
      const s = await setup('alpha', null);

      // Refused in words, with an example, never the field's name (#148).
      const refusals: [string, string][] = [
        ['en', 'Enter the currency as three letters, such as CAD or USD.'],
        ['fr-CA', 'Saisissez la devise en trois lettres, comme CAD ou USD.'],
        ['zh-Hans', '请用三个字母填写币种，例如 CAD 或 USD。'],
      ];
      for (const [language, message] of refusals) {
        const refused = await s.agent
          .patch('/v1/organization')
          .set('Accept-Language', language)
          .send({ baseCurrency: 'cad' })
          .expect(400);
        expect(body<{ message: string[] }>(refused).message).toEqual([message]);
      }

      await s.agent
        .patch('/v1/organization')
        .send({ baseCurrency: 'CAD' })
        .expect(204);

      const res = await s.agent.get('/v1/organization').expect(200);
      expect(
        body<{ organization: { baseCurrency: string } }>(res).organization
          .baseCurrency,
      ).toBe('CAD');
    });

    it('refuses to change once stock is valued in it', async () => {
      const s = await setup('alpha');
      const scoop = await variant(s, 'SCOOP');

      await buy(s, scoop, '10', cad('2'));

      await s.agent
        .patch('/v1/organization')
        .send({ baseCurrency: 'USD' })
        .expect(409);

      // Sending the same one again is not a change.
      await s.agent
        .patch('/v1/organization')
        .send({ baseCurrency: 'CAD' })
        .expect(204);
    });

    it('allows a change while nothing carries a value', async () => {
      const s = await setup('alpha');
      const scoop = await variant(s, 'SCOOP');

      await move(s, {
        variantId: scoop,
        toLocationId: s.shelf,
        quantity: '5',
        reason: 'receipt',
      });

      await s.agent
        .patch('/v1/organization')
        .send({ baseCurrency: 'USD' })
        .expect(204);
    });
  });

  /**
   * What the tables hold a lot change to (ADR-094, Q1a), before a route
   * writes one: a movement at one place, out of one lot and into another,
   * and two value rows, one out of a pool and one into another, the row
   * in free to wait for a cost while it carries its share. Written by hand,
   * so the books stay as the routes left them: what is taken is undone,
   * and what is refused writes nothing.
   */
  describe('a lot change, as the tables hold it', () => {
    async function twoLots() {
      const s = await setup('alpha');
      const vitc = await variant(s, 'VITC', true);
      await buy(s, vitc, '10', cad('2'), { code: 'A' });
      await buy(s, vitc, '5', cad('3'), { code: 'B' });
      const a = await lotIdOf(db, 'A');
      const b = await lotIdOf(db, 'B');

      const change = (
        overrides: Partial<typeof stockMovements.$inferInsert> = {},
      ): typeof stockMovements.$inferInsert => ({
        organizationId: s.organizationId,
        variantId: vitc,
        sku: 'VITC',
        lotId: a,
        toLotId: b,
        fromLocationId: s.shelf,
        toLocationId: s.shelf,
        quantity: '4',
        reason: 'lot_change',
        actorId: s.userId,
        ...overrides,
      });

      const share = (
        movementId: string,
        overrides: Partial<typeof stockValuations.$inferInsert> = {},
      ): typeof stockValuations.$inferInsert => ({
        organizationId: s.organizationId,
        variantId: vitc,
        lotId: a,
        kind: 'lot_change',
        movementId,
        quantity: '-4',
        value: '-8',
        actorId: s.userId,
        ...overrides,
      });

      return { s, vitc, a, b, change, share };
    }

    /** The writes, then undone, so nothing stays. */
    async function undone(write: (tx: Transaction) => Promise<void>) {
      await expect(
        db.transaction(async (tx) => {
          await write(tx);
          tx.rollback();
        }),
      ).rejects.toThrow('Rollback');
    }

    it('takes one out of a pool and one into another, the row in waiting while it carries its share', async () => {
      const { b, change, share } = await twoLots();

      await undone(async (tx) => {
        const [moved] = await tx
          .insert(stockMovements)
          .values(change())
          .returning({ id: stockMovements.id });
        await tx.insert(stockValuations).values([
          share(moved.id),
          share(moved.id, {
            lotId: b,
            quantity: '4',
            value: '8',
            needsCost: true,
          }),
        ]);
      });
    });

    it('takes the stock with no lot into the first one, as tracking starts', async () => {
      const { a, change } = await twoLots();

      await undone(async (tx) => {
        await tx
          .insert(stockMovements)
          .values(change({ lotId: null, toLotId: a }));
      });
    });

    it('refuses a third value row for one lot change', async () => {
      const { b, change, share } = await twoLots();

      await expect(
        db.transaction(async (tx) => {
          const [moved] = await tx
            .insert(stockMovements)
            .values(change())
            .returning({ id: stockMovements.id });
          await tx.insert(stockValuations).values(share(moved.id));
          await tx
            .insert(stockValuations)
            .values(share(moved.id, { lotId: b, quantity: '4', value: '8' }));
          await tx
            .insert(stockValuations)
            .values(share(moved.id, { lotId: b, quantity: '1', value: '2' }));
        }),
      ).rejects.toMatchObject({
        cause: { constraint: 'stock_valuations_lot_change_key' },
      });
    });

    it('refuses a lot change between two places, into the lot it leaves, or into no lot', async () => {
      const { s, a, change } = await twoLots();

      const refusals: [Partial<typeof stockMovements.$inferInsert>, string][] =
        [
          [{ toLocationId: s.bin }, 'stock_movements_lot_change_shape_check'],
          [{ fromLocationId: null }, 'stock_movements_lot_change_shape_check'],
          [{ toLotId: a }, 'stock_movements_lot_change_shape_check'],
          [{ toLotId: null }, 'stock_movements_to_lot_check'],
        ];
      for (const [overrides, constraint] of refusals) {
        await expect(
          db.insert(stockMovements).values(change(overrides)),
        ).rejects.toMatchObject({ cause: { constraint } });
      }
    });

    it('refuses a lot to enter on any other movement, and keeps a transfer between two places', async () => {
      const { s, change } = await twoLots();

      await expect(
        db
          .insert(stockMovements)
          .values(change({ reason: 'transfer', toLocationId: s.bin })),
      ).rejects.toMatchObject({
        cause: { constraint: 'stock_movements_to_lot_check' },
      });
      await expect(
        db
          .insert(stockMovements)
          .values(change({ reason: 'transfer', toLotId: null })),
      ).rejects.toMatchObject({
        cause: { constraint: 'stock_movements_distinct_locations_check' },
      });
    });

    it('keeps any other row waiting for a cost at nothing', async () => {
      const { s, vitc, a, share } = await twoLots();
      const receipt = await buy(s, vitc, '1', undefined, { code: 'A' });

      await expect(
        db.insert(stockValuations).values(
          share(receipt, {
            kind: 'movement',
            quantity: '1',
            value: '2',
            needsCost: true,
            lotId: a,
          }),
        ),
      ).rejects.toMatchObject({
        cause: { constraint: 'stock_valuations_needs_cost_is_zero_check' },
      });
    });
  });
});
