import type { INestApplication } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  invoices,
  lentRecordSales,
  lots,
  orderLines,
  orders,
  shipments,
  stockLevels,
  valuationPools,
} from '../src/database/schema';
import { InvoiceDraftsService } from '../src/modules/invoices/invoice-drafts.service';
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
import { item, point, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';
import { captureStatements } from './utils/statements';
import {
  buy,
  cad,
  expectBooksToReconcile,
  valuationOf,
} from './utils/valuation';

/** The day `days` after a YYYY-MM-DD day, before it when negative. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function message(res: { body: unknown }): string {
  return body<{ message: string }>(res).message;
}

interface Record {
  id: string;
  number: string;
  status: string;
  expectedBack: string;
  lines: { id: string; variantId: string; quantity: string; sold: string }[];
}

interface Plan {
  placeName: string;
  currency: string | null;
  lines: {
    lineId: string;
    sku: string;
    stillWithThem: string;
    unitPrice: string | null;
    currency: string | null;
    lots: {
      lotCode: string | null;
      expired: boolean;
      stillWithThem: string;
    }[];
  }[];
  sameReports: { sales: SameReport[]; more: number } | null;
  invoiceMakers: string[] | null;
}

interface SameReport {
  recordedOn: string;
  orderId: string;
  orderNumber: string;
  lentRecordId: string;
  recordNumber: string;
}

interface Reported {
  orderId: string;
  orderNumber: string;
  shipmentId: string;
  invoiceId: string | null;
  invoiceMakers: string[] | null;
  recordClosed: boolean;
  expiredLots: { sku: string; lotCode: string; expiresAt: string }[];
}

/**
 * Report sold on the server (ADR-099, amended, R1, R4, R5; CE1, CE4,
 * CE10): a store's sale makes a confirmed sale order to it, at the prices
 * given, and its one shipment, whole, out of the store's place, from the
 * record's own lots; still with them falls, and the record closes itself
 * at none. Voiding that shipment undoes it. The walk of every record holds
 * the store's place to both kinds of record, sold counted; every other way
 * out of a holder's place is still refused.
 */
describe('Consignment records: Report sold (e2e)', () => {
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
   * Acme Retail, a store; Harbour Supply, a supplier; Main, a site; CAD
   * the base currency; Vancouver's days. SOAP, an item without lots, 10
   * bought at 5.00 and 10 at 6.00 onto Main.
   */
  async function world() {
    const org = await registerOrganization(app, 'alpha');
    await org.agent
      .patch('/v1/organization')
      .send({ baseCurrency: 'CAD', timeZone: 'America/Vancouver' })
      .expect(204);
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const supplier = await createPartner(org.agent, {
      name: 'Harbour Supply',
    });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const soap = await item(org.agent, 'SOAP');
    const s = { agent: org.agent, supplier, shelf: main };
    await buy(s, soap, '10', cad('5.00'));
    await buy(s, soap, '10', cad('6.00'));
    const today = await todayFor(db, org.organizationId);
    return { org, acme, supplier, main, soap, today };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /** A consignment record of `lines` to Acme, raised and handed over. */
  async function consigned(
    w: World,
    lines: { variantId: string; quantity: string }[],
  ): Promise<Record> {
    const raised = body<{ lentRecord: Record }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          kind: 'consignment',
          partnerId: w.acme,
          expectedBack: dayFrom(w.today, 30),
          lines,
        })
        .expect(201),
    ).lentRecord;
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    return read(w, raised.id);
  }

  async function read(w: World, id: string): Promise<Record> {
    return body<{ lentRecord: Record }>(
      await w.org.agent.get(`/v1/lent-records/${id}`).expect(200),
    ).lentRecord;
  }

  function report(w: World, id: string, fields: object) {
    return w.org.agent
      .post(`/v1/lent-records/${id}/report-sold`)
      .send({ soldThrough: w.today, ...fields });
  }

  async function reported(
    w: World,
    record: Record,
    quantity: string,
    unitPrice = '5.50',
    fields: object = {},
  ): Promise<Reported> {
    return body<{ reportedSale: Reported }>(
      await report(w, record.id, {
        lines: [
          {
            lineId: record.lines[0].id,
            quantity,
            unitPrice,
            currency: 'CAD',
          },
        ],
        ...fields,
      }).expect(201),
    ).reportedSale;
  }

  async function plan(w: World, id: string, reportNumber?: string) {
    return body<{ reportSold: Plan }>(
      await w.org.agent
        .get(`/v1/lent-records/${id}/report-sold`)
        .query(reportNumber ? { reportNumber } : {})
        .expect(200),
    ).reportSold;
  }

  function voidShipment(w: World, sale: Reported) {
    return w.org.agent
      .post(`/v1/orders/${sale.orderId}/shipments/${sale.shipmentId}/void`)
      .send({ reason: 'The store counted wrong' });
  }

  /**
   * A wrong report undone (R5): its draft invoice deleted first, since a
   * void is refused while an invoice stands (CE11), then its shipment
   * voided.
   */
  async function undo(w: World, sale: Reported) {
    if (sale.invoiceId) {
      await w.org.agent.delete(`/v1/invoices/${sale.invoiceId}`).expect(204);
    }
    await voidShipment(w, sale).expect(204);
  }

  /** Units and value of the organization's stock, to the cent. */
  async function books(w: World) {
    const [row] = await db
      .select({
        units: sql<string>`coalesce(sum(quantity), 0)::text`,
        value: sql<string>`coalesce(sum(value), 0)::numeric(18, 2)::text`,
      })
      .from(valuationPools)
      .where(eq(valuationPools.organizationId, w.org.organizationId));
    return [row.units, row.value];
  }

  /** What the store's place holds of a code, all lots together. */
  async function atStore(w: World, variantId: string) {
    const place = await holderPlaceOf(app, w.org, w.acme);
    const [row] = await db
      .select({ quantity: sql<string>`coalesce(sum(quantity), 0)::text` })
      .from(stockLevels)
      .where(
        and(
          eq(stockLevels.locationId, place),
          eq(stockLevels.variantId, variantId),
        ),
      );
    return row.quantity;
  }

  async function apart(w: World) {
    return (await db.execute(holdersApart(w.org.organizationId))).rows;
  }

  it('makes the ADR’s example to the cent: 8 handed over, 6 reported sold at 5.50, a confirmed sale shipped whole from the store’s place; the void puts the 6 back at their cost; the rest taken back closes the record (R1, R4, R5)', async () => {
    const w = await world();
    expect(await books(w)).toEqual(['20.0000', '110.00']);
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    expect(await books(w)).toEqual(['20.0000', '110.00']);
    expect(await atStore(w, w.soap)).toBe('8.0000');

    const sale = await reported(w, record, '6', '5.50', {
      reportNumber: 'ACME-2026-11',
    });
    expect(sale).toMatchObject({ recordClosed: false, expiredLots: [] });
    // 6 units leave at their pool's average, 5.50, so 33.00 of 110.00.
    expect(await books(w)).toEqual(['14.0000', '77.00']);
    expect(await atStore(w, w.soap)).toBe('2.0000');
    expect(await apart(w)).toEqual([]);
    expect((await read(w, record.id)).status).toBe('lent');

    // A confirmed sale to the store, priced as given and shipped whole,
    // out of the store's place, with no pick list.
    const [order] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, sale.orderId));
    expect(order).toMatchObject({
      partnerId: w.acme,
      direction: 'sale',
      status: 'confirmed',
      number: sale.orderNumber,
    });
    expect(order.confirmedAt).not.toBeNull();
    const lines = await db
      .select()
      .from(orderLines)
      .where(eq(orderLines.orderId, sale.orderId));
    expect(lines).toEqual([
      expect.objectContaining({
        variantId: w.soap,
        quantityOrdered: '6.0000',
        quantityFulfilled: '6.0000',
        unitPrice: '5.5000',
        currency: 'CAD',
      }),
    ]);
    const [shipment] = await db
      .select()
      .from(shipments)
      .where(eq(shipments.id, sale.shipmentId));
    expect(shipment).toMatchObject({
      orderId: sale.orderId,
      fromLocationId: await holderPlaceOf(app, w.org, w.acme),
      pickListId: null,
      voidedAt: null,
    });

    // The void puts the 6 back at the store at the value that left.
    await undo(w, sale);
    expect(await books(w)).toEqual(['20.0000', '110.00']);
    expect(await atStore(w, w.soap)).toBe('8.0000');
    expect(await apart(w)).toEqual([]);

    // Reported again, then the 2 unsold taken back: nothing is with the
    // store, so the record closes itself.
    await reported(w, record, '6');
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/take-back`)
      .send({
        piles: [
          {
            lineId: record.lines[0].id,
            quantity: '2',
            condition: 'good',
            toLocationId: w.main,
          },
        ],
      })
      .expect(204);
    expect(await books(w)).toEqual(['14.0000', '77.00']);
    expect(await atStore(w, w.soap)).toBe('0.0000');
    expect((await read(w, record.id)).status).toBe('closed');
    expect(await apart(w)).toEqual([]);
  });

  it('names a reported sale’s record kind in the orders list, so its chip says sold at the store, and none for any other order (review 18)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const sale = await reported(w, record, '2', '5.50');
    const listed = body<{
      entries: { id: string; reportedKind: string | null }[];
    }>(
      await w.org.agent.get('/v1/orders?direction=sale&status=all').expect(200),
    );
    const kinds = new Map(
      listed.entries.map((entry) => [entry.id, entry.reportedKind]),
    );
    expect(kinds.get(sale.orderId)).toBe('consignment');
    expect(
      [...kinds].filter(([id]) => id !== sale.orderId).map(([, kind]) => kind),
    ).toEqual(expect.not.arrayContaining(['consignment', 'loan']));
  });

  it('closes the record when the report takes all that is still with the store, and its void, refused while an invoice stands, opens it again, On consignment (R4, R5)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    await reported(w, record, '3');
    const last = await reported(w, record, '5');
    expect(last.recordClosed).toBe(true);
    expect((await read(w, record.id)).status).toBe('closed');

    // A closed record reports nothing more.
    const refused = await report(w, record.id, {
      lines: [
        {
          lineId: record.lines[0].id,
          quantity: '1',
          unitPrice: '5.50',
          currency: 'CAD',
        },
      ],
    }).expect(409);
    expect(message(refused)).toBe(
      said('en', 'loans.reportSold.notOnConsignment', {
        number: record.number,
        status: 'closed',
      }),
    );

    // Refused while its draft invoice stands, as every void is.
    expect(last.invoiceId).not.toBeNull();
    const billed = await voidShipment(w, last).expect(409);
    expect(message(billed)).toBe(said('en', 'orders.void.draftInvoice'));
    expect((await read(w, record.id)).status).toBe('closed');

    await undo(w, last);
    expect((await read(w, record.id)).status).toBe('lent');
    expect(await atStore(w, w.soap)).toBe('5.0000');
    expect(await apart(w)).toEqual([]);
  });

  describe('a late cost, a report and its void, in each order (R5): the pool ends where it would be had nothing been reported', () => {
    /** SOAP2: 10 received with no price, its cost to come. */
    async function unpriced(w: World) {
      const goods = await item(w.org.agent, 'SOAP2');
      const receipt = await buy(
        { agent: w.org.agent, supplier: w.supplier, shelf: w.main },
        goods,
        '10',
      );
      return { goods, valuation: (await valuationOf(db, receipt)).id };
    }

    const setCost = (w: World, valuationId: string) =>
      w.org.agent
        .put(`/v1/costs/valuations/${valuationId}`)
        .send(cad('5.00'))
        .expect(200);

    async function pool(goods: string) {
      const [row] = await db
        .select({
          quantity: valuationPools.quantity,
          value: valuationPools.value,
        })
        .from(valuationPools)
        .where(eq(valuationPools.variantId, goods));
      return [row.quantity, row.value];
    }

    async function soldAndVoided(
      w: World,
      goods: string,
      between?: () => Promise<unknown>,
    ) {
      const record = await consigned(w, [{ variantId: goods, quantity: '4' }]);
      const sale = await reported(w, { ...record }, '1', '9.00');
      await between?.();
      await undo(w, sale);
    }

    it('the cost, then the report, then its void', async () => {
      const w = await world();
      const { goods, valuation } = await unpriced(w);
      await setCost(w, valuation);
      await soldAndVoided(w, goods);
      expect(await pool(goods)).toEqual(['10.0000', '50.000000']);
      expect(await apart(w)).toEqual([]);
    });

    it('the report, then the cost, then its void', async () => {
      const w = await world();
      const { goods, valuation } = await unpriced(w);
      await soldAndVoided(w, goods, () => setCost(w, valuation));
      expect(await pool(goods)).toEqual(['10.0000', '50.000000']);
      expect(await apart(w)).toEqual([]);
    });

    it('the report, then its void, then the cost', async () => {
      const w = await world();
      const { goods, valuation } = await unpriced(w);
      await soldAndVoided(w, goods);
      await setCost(w, valuation);
      expect(await pool(goods)).toEqual(['10.0000', '50.000000']);
      expect(await apart(w)).toEqual([]);
    });
  });

  it('takes the record’s lots at the store earliest expiry first, an expired one all the same, and says so; lots chosen by hand are taken as chosen (R4, CE4)', async () => {
    const w = await world();
    const bottle = await item(w.org.agent, 'BOTTLE', true);
    for (const [code, days, quantity] of [
      ['B-SOON', 40, '4'],
      ['B-LONG', 90, '6'],
    ] as const) {
      await receive(w.org.agent, bottle, w.main, quantity, {
        code,
        expiry: 'date',
        expiresAt: dayFrom(w.today, days),
      });
    }
    const record = await consigned(w, [{ variantId: bottle, quantity: '10' }]);
    // B-SOON has since expired at the store.
    const expiredOn = dayFrom(w.today, -1);
    await db
      .update(lots)
      .set({ expiresAt: expiredOn })
      .where(eq(lots.code, 'B-SOON'));

    const opened = await plan(w, record.id);
    expect(opened).toMatchObject({ placeName: 'Acme Retail', currency: 'CAD' });
    expect(opened.lines).toEqual([
      expect.objectContaining({
        sku: 'BOTTLE',
        stillWithThem: '10.0000',
        unitPrice: null,
        lots: [
          expect.objectContaining({
            lotCode: 'B-SOON',
            expired: true,
            stillWithThem: '4.0000',
          }),
          expect.objectContaining({
            lotCode: 'B-LONG',
            expired: false,
            stillWithThem: '6.0000',
          }),
        ],
      }),
    ]);

    const sale = await reported(w, record, '5', '12.00');
    expect(sale.expiredLots).toEqual([
      { sku: 'BOTTLE', lotCode: 'B-SOON', expiresAt: expiredOn },
    ]);
    expect(
      (await plan(w, record.id)).lines[0].lots.map((lot) => [
        lot.lotCode,
        lot.stillWithThem,
      ]),
    ).toEqual([['B-LONG', '5.0000']]);

    // By hand: 2 of B-LONG, whatever comes first.
    const longId = (
      await db.select({ id: lots.id }).from(lots).where(eq(lots.code, 'B-LONG'))
    )[0].id;
    await report(w, record.id, {
      lines: [
        {
          lineId: record.lines[0].id,
          quantity: '2',
          unitPrice: '12.00',
          currency: 'CAD',
          lots: [{ lotId: longId, quantity: '2' }],
        },
      ],
    }).expect(201);
    expect(
      (await plan(w, record.id)).lines[0].lots.map((lot) => lot.stillWithThem),
    ).toEqual(['3.0000']);
    expect(await apart(w)).toEqual([]);
  });

  it('proposes each line’s price from the store’s list, as New order does, in its currency (R4, CQ3a)', async () => {
    const w = await world();
    const listId = body<{ priceList: { id: string } }>(
      await w.org.agent
        .post('/v1/price-lists')
        .send({ name: 'Stores CAD', direction: 'sale', currency: 'CAD' })
        .expect(201),
    ).priceList.id;
    await w.org.agent
      .put(`/v1/price-lists/${listId}/items/${w.soap}`)
      .send({ unitPrice: '7.25' })
      .expect(200);
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ salePriceListId: listId })
      .expect(204);
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);

    expect((await plan(w, record.id)).lines[0]).toMatchObject({
      unitPrice: '7.2500',
      currency: 'CAD',
    });
  });

  // Where prices come from (review 51; second review 2-8, words Ⓒ and
  // Ⓓ): a list applies when the store has its own or the organization
  // has a default; the dialog says which words by hasPriceList alone.
  async function saleList(w: World, name: string) {
    return body<{ priceList: { id: string } }>(
      await w.org.agent
        .post('/v1/price-lists')
        .send({ name, direction: 'sale', currency: 'CAD' })
        .expect(201),
    ).priceList.id;
  }

  it('says a price list applies when the store has its own, even one with none of the record’s items (review 51; second review 2-8)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ salePriceListId: await saleList(w, 'Stores CAD') })
      .expect(204);
    expect(await plan(w, record.id)).toMatchObject({ hasPriceList: true });
  });

  it('says a price list applies when only the organization’s default list does (second review 2-8)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    await w.org.agent
      .patch('/v1/organization')
      .send({ defaultSalePriceListId: await saleList(w, 'Retail CAD') })
      .expect(204);
    expect(await plan(w, record.id)).toMatchObject({ hasPriceList: true });
  });

  it('says no price list applies when the store has none and the organization no default (review 51; second review 2-8)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    expect(await plan(w, record.id)).toMatchObject({ hasPriceList: false });
  });

  it('says a report number already recorded for this store, with its day and its sale, never refusing it; a voided one is not said (CE10)', async () => {
    const w = await world();
    const first = await consigned(w, [{ variantId: w.soap, quantity: '4' }]);
    const second = await consigned(w, [{ variantId: w.soap, quantity: '4' }]);
    expect((await plan(w, second.id, 'ACME-11')).sameReports).toBeNull();

    const sale = await reported(w, first, '1', '5.50', {
      reportNumber: 'ACME-11',
    });
    expect((await plan(w, second.id, 'ACME-11')).sameReports).toEqual({
      sales: [
        {
          recordedOn: w.today,
          orderId: sale.orderId,
          orderNumber: sale.orderNumber,
          lentRecordId: first.id,
          recordNumber: first.number,
        },
      ],
      more: 0,
    });
    expect((await plan(w, second.id, 'ACME-12')).sameReports).toBeNull();
    // Recorded again all the same.
    await reported(w, second, '1', '5.50', { reportNumber: 'ACME-11' });

    await undo(w, sale);
    const again = await plan(w, first.id, 'ACME-11');
    expect(again.sameReports?.sales[0]?.orderId).not.toBe(sale.orderId);
  });

  it('names each earlier sale of a report number with its record, this one or another of the store’s, whatever the number’s case and outer spaces, kept as typed; up to three, this record’s own first, then how many more; a voided one not counted (CE10, CS25a)', async () => {
    const w = await world();
    const first = await consigned(w, [{ variantId: w.soap, quantity: '6' }]);
    const second = await consigned(w, [{ variantId: w.soap, quantity: '6' }]);
    const named = (sale: Reported, record: Record) => ({
      recordedOn: w.today,
      orderId: sale.orderId,
      orderNumber: sale.orderNumber,
      lentRecordId: record.id,
      recordNumber: record.number,
    });

    const one = await reported(w, first, '1', '5.50', {
      reportNumber: 'Acme-Dec',
    });
    // Another record, asked in another case and with outer spaces.
    const onAnother = await plan(w, second.id, '  ACME-DEC ');
    expect(onAnother.sameReports).toEqual({
      sales: [named(one, first)],
      more: 0,
    });
    // The same record.
    expect((await plan(w, first.id, 'acme-dec')).sameReports).toEqual({
      sales: [named(one, first)],
      more: 0,
    });

    // Both: one on this record, one on another, each with its record.
    const two = await reported(w, second, '1', '5.50', {
      reportNumber: 'ACME-DEC',
    });
    expect((await plan(w, first.id, 'Acme-Dec')).sameReports).toEqual({
      sales: [named(one, first), named(two, second)],
      more: 0,
    });

    // Up to three named, this record's own first, then the first recorded
    // first, then how many more.
    const three = await reported(w, first, '1', '5.50', {
      reportNumber: 'acme-dec',
    });
    const four = await reported(w, second, '1', '5.50', {
      reportNumber: 'ACME-dec',
    });
    expect((await plan(w, second.id, 'ACME-DEC')).sameReports).toEqual({
      sales: [named(two, second), named(four, second), named(one, first)],
      more: 1,
    });

    // Each number is kept as typed.
    const kept = await db
      .select({ reportNumber: lentRecordSales.reportNumber })
      .from(lentRecordSales)
      .where(eq(lentRecordSales.organizationId, w.org.organizationId))
      .orderBy(lentRecordSales.id);
    expect(kept.map((row) => row.reportNumber)).toEqual([
      'Acme-Dec',
      'ACME-DEC',
      'acme-dec',
      'ACME-dec',
    ]);

    // A voided sale no longer counts.
    await undo(w, one);
    expect((await plan(w, second.id, 'acme-dec')).sameReports).toEqual({
      sales: [named(two, second), named(four, second), named(three, first)],
      more: 0,
    });
    expect((await plan(w, second.id, 'ACME-11')).sameReports).toBeNull();
  });

  it('names this record’s own earlier sale of a number first, however many of the store’s other records came before it, so the dialog warns of the same report typed twice (second review 2-3)', async () => {
    const w = await world();
    const records: Record[] = [];
    for (let i = 0; i < 4; i += 1) {
      records.push(await consigned(w, [{ variantId: w.soap, quantity: '4' }]));
    }
    const sales: Reported[] = [];
    for (const record of records) {
      sales.push(
        await reported(w, record, '1', '5.50', { reportNumber: 'HH-NOV' }),
      );
    }
    const named = (index: number) => ({
      recordedOn: w.today,
      orderId: sales[index].orderId,
      orderNumber: sales[index].orderNumber,
      lentRecordId: records[index].id,
      recordNumber: records[index].number,
    });

    // Typed again on the fourth: its own sale first, then the first
    // recorded of the others, then how many more.
    expect((await plan(w, records[3].id, 'HH-NOV')).sameReports).toEqual({
      sales: [named(3), named(0), named(1)],
      more: 1,
    });
    // A fifth record of the store's has none of its own.
    const fifth = await consigned(w, [{ variantId: w.soap, quantity: '4' }]);
    expect((await plan(w, fifth.id, 'HH-NOV')).sameReports).toEqual({
      sales: [named(0), named(1), named(2)],
      more: 1,
    });
  });

  it('refuses, each saying what to do and nothing written: a loan our own people hold, a record to hand over, a line not on it or twice, no price, no currency, lots not adding up or not its own, and more than is with the store, at its line (R4)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const lineId = record.lines[0].id;
    const line = (fields: object) => ({
      lineId,
      quantity: '1',
      unitPrice: '5.50',
      currency: 'CAD',
      ...fields,
    });
    const ordersBefore = await db.select({ id: orders.id }).from(orders);

    const loan = body<{ lentRecord: Record }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          whoAndWhere: 'Maria, sales car',
          purpose: 'show',
          expectedBack: dayFrom(w.today, 5),
          lines: [{ variantId: w.soap, quantity: '1' }],
        })
        .expect(201),
    ).lentRecord;
    await w.org.agent
      .post(`/v1/lent-records/${loan.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    const ourOwn = await report(w, loan.id, {
      lines: [line({ lineId: loan.lines[0].id })],
    }).expect(409);
    expect(message(ourOwn)).toBe(
      said('en', 'loans.reportSold.notPartner', { number: loan.number }),
    );
    await w.org.agent
      .get(`/v1/lent-records/${loan.id}/report-sold`)
      .expect(409);

    const raised = body<{ lentRecord: Record }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          kind: 'consignment',
          partnerId: w.acme,
          expectedBack: dayFrom(w.today, 30),
          lines: [{ variantId: w.soap, quantity: '1' }],
        })
        .expect(201),
    ).lentRecord;
    const toHandOver = await report(w, raised.id, {
      lines: [line({ lineId: raised.lines[0].id })],
    }).expect(409);
    expect(message(toHandOver)).toBe(
      said('en', 'loans.reportSold.notOnConsignment', {
        number: raised.number,
        status: 'to_hand_over',
      }),
    );

    const notOnIt = await report(w, record.id, {
      lines: [line({ lineId: raised.lines[0].id })],
    }).expect(400);
    expect(message(notOnIt)).toBe(
      said('en', 'loans.reportSold.notOnRecord', { number: record.number }),
    );

    const atItsLine = [
      [
        [line({}), line({})],
        400,
        said('en', 'loans.reportSold.lineTwice', { sku: 'SOAP' }),
      ],
      [
        [line({ unitPrice: undefined, currency: undefined })],
        400,
        said('en', 'loans.reportSold.priceNeeded', { sku: 'SOAP' }),
      ],
      [
        [line({ currency: undefined })],
        400,
        said('en', 'loans.reportSold.currencyNeeded', { sku: 'SOAP' }),
      ],
      [
        [line({ quantity: '9' })],
        409,
        said('en', 'loans.reportSold.moreThanWithStore', {
          count: '8',
          sku: 'SOAP',
          lot: '',
          tracked: 'no',
          store: 'Acme Retail',
        }),
      ],
    ] as const;
    for (const [lines, status, words] of atItsLine) {
      const res = await report(w, record.id, { lines }).expect(status);
      expect(message(res)).toBe(words);
      expect(body<{ code: string; details: object }>(res)).toMatchObject({
        code: 'loan_line_refused',
        details: { lineId },
      });
    }

    // No lots on an item without them.
    const lotOfLine = await report(w, record.id, {
      lines: [
        line({
          lots: [{ lotId: record.id, quantity: '1' }],
        }),
      ],
    }).expect(400);
    expect(message(lotOfLine)).toBe(
      said('en', 'loans.reportSold.lotOfLine', {
        sku: 'SOAP',
        number: record.number,
        tracked: 'no',
      }),
    );

    // Nothing written by any refusal.
    expect(await db.select({ id: orders.id }).from(orders)).toHaveLength(
      ordersBefore.length,
    );
    expect(await atStore(w, w.soap)).toBe('8.0000');
  });

  it('refuses lots by hand that do not add up to the line, or that are more of a lot than is with the store, at its line (R4)', async () => {
    const w = await world();
    const bottle = await item(w.org.agent, 'BOTTLE', true);
    await receive(w.org.agent, bottle, w.main, '6', {
      code: 'B-ONE',
      expiry: 'none',
    });
    const record = await consigned(w, [{ variantId: bottle, quantity: '6' }]);
    const lotId = (
      await db.select({ id: lots.id }).from(lots).where(eq(lots.code, 'B-ONE'))
    )[0].id;
    const sent = (quantity: string, lotQuantity: string) =>
      report(w, record.id, {
        lines: [
          {
            lineId: record.lines[0].id,
            quantity,
            unitPrice: '12.00',
            currency: 'CAD',
            lots: [{ lotId, quantity: lotQuantity }],
          },
        ],
      });

    const apartLots = await sent('3', '2').expect(400);
    expect(message(apartLots)).toBe(
      said('en', 'loans.reportSold.lotsAddUp', {
        sku: 'BOTTLE',
        chosen: '2',
        quantity: '3',
      }),
    );
    const over = await sent('7', '7').expect(409);
    expect(message(over)).toBe(
      said('en', 'loans.reportSold.moreThanWithStore', {
        count: '6',
        sku: 'BOTTLE',
        lot: 'B-ONE',
        tracked: 'yes',
        store: 'Acme Retail',
      }),
    );
    expect(body<{ details: object }>(over).details).toEqual({
      lineId: record.lines[0].id,
      lotId,
    });
  });

  it('leaves the figures right when a report and a take-back are sent at once: one waits for the other, and the second is held to what is left (R7, E7)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const [sold, back] = await Promise.all([
      report(w, record.id, {
        lines: [
          {
            lineId: record.lines[0].id,
            quantity: '6',
            unitPrice: '5.50',
            currency: 'CAD',
          },
        ],
      }),
      w.org.agent.post(`/v1/lent-records/${record.id}/take-back`).send({
        piles: [
          {
            lineId: record.lines[0].id,
            quantity: '4',
            condition: 'good',
            toLocationId: w.main,
          },
        ],
      }),
    ]);
    // 6 and 4 are more than the 8 handed over: one of them is refused.
    expect([sold.status, back.status].sort()).toEqual(
      sold.status === 201 ? [201, 409] : [204, 409],
    );
    expect(await apart(w)).toEqual([]);
    expect(await atStore(w, w.soap)).toBe(
      sold.status === 201 ? '2.0000' : '4.0000',
    );
  });

  it('finds no record of another organization for Report sold’s read or its save, nothing written (ADR-003; review 22)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const beta = await registerOrganization(app, 'beta');

    await beta.agent
      .get(`/v1/lent-records/${record.id}/report-sold`)
      .expect(404);
    await beta.agent
      .post(`/v1/lent-records/${record.id}/report-sold`)
      .send({
        soldThrough: w.today,
        lines: [
          {
            lineId: record.lines[0].id,
            quantity: '1',
            unitPrice: '5.50',
            currency: 'CAD',
          },
        ],
      })
      .expect(404);
    expect((await read(w, record.id)).lines[0].sold).toBe('0.0000');
    expect(await atStore(w, w.soap)).toBe('8.0000');
  });

  it('takes the same report sent twice at once one after the other: two sales while the goods allow, the second refused once they do not, Sold never past what was handed over, the walk agreeing (review 21)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const twice = (quantity: string) =>
      Promise.all(
        [1, 2].map(() =>
          report(w, record.id, {
            lines: [
              {
                lineId: record.lines[0].id,
                quantity,
                unitPrice: '5.50',
                currency: 'CAD',
              },
            ],
          }),
        ),
      );

    // 3 and 3 of 8: both are sales, as CE10 lets a number come twice.
    expect((await twice('3')).map((res) => res.status)).toEqual([201, 201]);
    expect(await atStore(w, w.soap)).toBe('2.0000');
    expect(await apart(w)).toEqual([]);

    // 2 and 2 of the 2 left: the one that waits is held to what is left.
    expect((await twice('2')).map((res) => res.status).sort()).toEqual([
      201, 409,
    ]);
    expect(await atStore(w, w.soap)).toBe('0.0000');
    expect((await read(w, record.id)).lines[0].sold).toBe('8.0000');
    expect(await apart(w)).toEqual([]);
  });

  it('keeps every other way out of the store’s place refused once a sale is reported: Ship, Ship’s preview, Ship out, a sample and a Move; a void of any other shipment goes back to its own shelf (R4)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    await reported(w, record, '2');
    const held = await holderPlaceOf(app, w.org, w.acme);
    const holderWords = said('en', 'locations.holder.movesByRecord', {
      holder: 'Acme Retail',
    });

    const order = body<{ order: { id: string; lines: { id: string }[] } }>(
      await w.org.agent
        .post('/v1/orders')
        .send({
          partnerId: w.acme,
          direction: 'sale',
          lines: [
            {
              variantId: w.soap,
              quantityOrdered: '2',
              unitPrice: '10',
              currency: 'CAD',
            },
          ],
        })
        .expect(201),
    ).order;
    await w.org.agent
      .patch(`/v1/orders/${order.id}`)
      .send({ status: 'confirmed' })
      .expect(204);
    const shipLines = [{ lineId: order.lines[0].id, quantity: '2' }];

    const refusals = [
      await w.org.agent
        .post(`/v1/orders/${order.id}/shipments`)
        .send({ fromLocationId: held, lines: shipLines }),
      await w.org.agent
        .post(`/v1/orders/${order.id}/shipments/preview`)
        .send({ fromLocationId: held, lines: shipLines }),
      await w.org.agent.post('/v1/stock/movements').send({
        variantId: w.soap,
        fromLocationId: held,
        quantity: '1',
        reason: 'shipment',
      }),
      await w.org.agent.post('/v1/stock/movements').send({
        variantId: w.soap,
        fromLocationId: held,
        quantity: '1',
        reason: 'sample',
        recipientPartnerId: w.acme,
      }),
      await w.org.agent.post('/v1/stock/movements').send({
        variantId: w.soap,
        fromLocationId: held,
        toLocationId: w.main,
        quantity: '1',
        reason: 'transfer',
      }),
    ];
    for (const res of refusals) {
      expect(res.status).toBe(409);
      expect(message(res)).toBe(holderWords);
    }

    // A sale shipped from Main is voided back onto Main, as before.
    const shipment = body<{ shipment: { id: string } }>(
      await w.org.agent
        .post(`/v1/orders/${order.id}/shipments`)
        .send({ fromLocationId: w.main, lines: shipLines })
        .expect(201),
    ).shipment;
    await w.org.agent
      .post(`/v1/orders/${order.id}/shipments/${shipment.id}/void`)
      .send({ reason: 'Packed twice' })
      .expect(204);
    const back = await db.execute<{ to_location_id: string }>(sql`
      select to_location_id from stock_movements
      where reference_id = ${shipment.id}::uuid and reason = 'adjustment'
    `);
    expect(back.rows).toEqual([{ to_location_id: w.main }]);
    expect(await atStore(w, w.soap)).toBe('6.0000');
    expect(await apart(w)).toEqual([]);
  });

  it('refuses Edit shipment details and the packing slip, its read and its PDF, for a reported sale’s shipment, saying nothing was sent, voided too; its read says it is one; an ordinary sale’s shipment is unchanged (CS30a)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const sale = await reported(w, record, '2');
    const nothingSent = said('en', 'orders.shipment.nothingSent', {
      kind: 'consignment',
    });
    const at = `/v1/orders/${sale.orderId}/shipments`;
    const refusedEach = async () => {
      for (const refused of [
        await w.org.agent
          .patch(`${at}/${sale.shipmentId}`)
          .send({ carrier: 'Canada Post', trackingNumber: 'CP-1' })
          .expect(409),
        await w.org.agent.get(`${at}/${sale.shipmentId}`).expect(409),
        await w.org.agent.get(`${at}/${sale.shipmentId}/pdf`).expect(409),
      ]) {
        expect(message(refused)).toBe(nothingSent);
      }
    };
    await refusedEach();
    const read = async (orderId: string) =>
      body<{ id: string; carrier: string | null; reportedSale: boolean }[]>(
        await w.org.agent.get(`/v1/orders/${orderId}/shipments`).expect(200),
      );
    expect(await read(sale.orderId)).toMatchObject([
      { id: sale.shipmentId, carrier: null, reportedSale: true },
    ]);

    // Voided, it reads the same.
    await undo(w, sale);
    await refusedEach();
    expect((await read(sale.orderId))[0].reportedSale).toBe(true);

    // A sale shipped from Main: its details and its slip as before.
    const order = body<{ order: { id: string; lines: { id: string }[] } }>(
      await w.org.agent
        .post('/v1/orders')
        .send({
          partnerId: w.acme,
          direction: 'sale',
          lines: [
            {
              variantId: w.soap,
              quantityOrdered: '2',
              unitPrice: '10',
              currency: 'CAD',
            },
          ],
        })
        .expect(201),
    ).order;
    await w.org.agent
      .patch(`/v1/orders/${order.id}`)
      .send({ status: 'confirmed' })
      .expect(204);
    const shipped = body<{ shipment: { id: string } }>(
      await w.org.agent
        .post(`/v1/orders/${order.id}/shipments`)
        .send({
          fromLocationId: w.main,
          lines: [{ lineId: order.lines[0].id, quantity: '2' }],
        })
        .expect(201),
    ).shipment;
    const ordinary = `/v1/orders/${order.id}/shipments/${shipped.id}`;
    await w.org.agent
      .patch(ordinary)
      .send({ carrier: 'Canada Post', trackingNumber: 'CP-2' })
      .expect(200);
    await w.org.agent.get(ordinary).expect(200);
    await w.org.agent.get(`${ordinary}/pdf`).expect(200);
    expect(await read(order.id)).toMatchObject([
      { id: shipped.id, carrier: 'Canada Post', reportedSale: false },
    ]);
  });

  it('refuses Undo hand-over once anything is reported sold, and allows it once that sale is voided; Edit then keeps the line the voided sale names (R3, review 2)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const sale = await reported(w, record, '2');

    const refused = await w.org.agent
      .post(`/v1/lent-records/${record.id}/undo-hand-over`)
      .send({ reason: 'Wrong store' })
      .expect(409);
    expect(message(refused)).toBe(
      said('en', 'loans.undoHandOver.sold', { number: record.number }),
    );

    await undo(w, sale);
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/undo-hand-over`)
      .send({ reason: 'Wrong store' })
      .expect(204);
    expect(await atStore(w, w.soap)).toBe('0.0000');

    const other = await item(w.org.agent, 'SPONGE');
    const kept = await w.org.agent
      .patch(`/v1/lent-records/${record.id}`)
      .send({ lines: [{ variantId: other, quantity: '1' }] })
      .expect(409);
    expect(message(kept)).toBe(
      said('en', 'loans.lineHoldsHistory', { item: 'SOAP' }),
    );
  });

  it('writes the start lot onto what a store reported sold when an item’s lot tracking starts, so the walk still agrees, and a void after it comes back into the lot (S2a)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const before = await reported(w, record, '2');
    await reported(w, record, '3');

    const [{ product_id: productId }] = (
      await db.execute<{ product_id: string }>(
        sql`select product_id from product_variants where id = ${w.soap}::uuid`,
      )
    ).rows;
    const { lot } = body<{ lot: { id: string } }>(
      await w.org.agent
        .post(`/v1/products/${productId}/variants/${w.soap}/lot-tracking`)
        .send({ expiry: 'unknown' })
        .expect(201),
    );
    expect(await apart(w)).toEqual([]);
    expect(
      (await plan(w, record.id)).lines[0].lots.map((one) => one.stillWithThem),
    ).toEqual(['3.0000']);

    await undo(w, before);
    expect(await apart(w)).toEqual([]);
    const [pile] = await db
      .select({ lotId: stockLevels.lotId, quantity: stockLevels.quantity })
      .from(stockLevels)
      .where(
        and(
          eq(stockLevels.locationId, await holderPlaceOf(app, w.org, w.acme)),
          eq(stockLevels.variantId, w.soap),
          sql`${stockLevels.quantity} > 0`,
        ),
      );
    expect(pile).toEqual({ lotId: lot.id, quantity: '5.0000' });
  });

  it('carries the kind in a consignment record’s audit rows, and Report sold names its sale and the store’s report number, as an order’s reference is kept (ADR-018; CS37b)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const sale = await reported(w, record, '3', '5.50', {
      reportNumber: 'ACME-R-7',
    });
    const raised = body<{ lentRecord: Record }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          kind: 'consignment',
          partnerId: w.acme,
          expectedBack: dayFrom(w.today, 30),
          lines: [{ variantId: w.soap, quantity: '1' }],
        })
        .expect(201),
    ).lentRecord;
    await w.org.agent
      .patch(`/v1/lent-records/${raised.id}`)
      .send({ expectedBack: dayFrom(w.today, 31) })
      .expect(204);
    await w.org.agent.post(`/v1/lent-records/${raised.id}/cancel`).expect(204);

    const rows = await db
      .select({ action: auditLog.action, payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, w.org.organizationId),
          eq(auditLog.resourceType, 'lent_record'),
        ),
      )
      .orderBy(asc(auditLog.createdAt), asc(auditLog.id));
    const kinds = rows.map((row) => [
      row.action,
      (row.payload as { recordKind?: string } | null)?.recordKind,
    ]);
    expect(kinds).toEqual([
      ['lent_record.created', 'consignment'],
      ['lent_record.handed_over', 'consignment'],
      ['lent_record.sold_reported', 'consignment'],
      ['lent_record.created', 'consignment'],
      ['lent_record.updated', 'consignment'],
      ['lent_record.cancelled', 'consignment'],
    ]);
    const reportRow = rows.find(
      (row) => row.action === 'lent_record.sold_reported',
    )!;
    expect(reportRow.payload).toMatchObject({
      // The sale by reference, labelled as it was then.
      orderId: {
        id: sale.orderId,
        label: `${sale.orderNumber} · Acme Retail`,
      },
      soldThrough: w.today,
      reportNumber: 'ACME-R-7',
      items: ['SOAP 3'],
    });
  });

  it('keeps a reported sale’s report number with the report when the sale’s Reference is edited, in the same save: Sales reported, the invoice and the same-number line read the new one; cleared, none (review 8)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const sale = await reported(w, record, '2', '5.50', {
      reportNumber: 'KNH-0412',
    });
    const reportNumbers = async () =>
      body<{ lentRecord: { sales: { reportNumber: string | null }[] } }>(
        await w.org.agent.get(`/v1/lent-records/${record.id}`).expect(200),
      ).lentRecord.sales.map((one) => one.reportNumber);
    const sameAs = async (number: string) =>
      (await plan(w, record.id, number)).sameReports?.sales.map(
        (one) => one.orderId,
      ) ?? [];

    await w.org.agent
      .patch(`/v1/orders/${sale.orderId}`)
      .send({ reference: 'KNH-0413' })
      .expect(204);
    expect(await reportNumbers()).toEqual(['KNH-0413']);
    expect(
      body<{ invoice: { orderReference: string | null } }>(
        await w.org.agent.get(`/v1/invoices/${sale.invoiceId}`).expect(200),
      ).invoice.orderReference,
    ).toBe('KNH-0413');
    expect(await sameAs('KNH-0413')).toEqual([sale.orderId]);
    expect(await sameAs('KNH-0412')).toEqual([]);
    // The Edit's row keeps the number before and after, as an order's
    // reference is kept (CS37b).
    const [edited] = await db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, w.org.organizationId),
          eq(auditLog.action, 'order.updated'),
          eq(auditLog.resourceId, sale.orderId),
          sql`${auditLog.payload} ? 'reference'`,
        ),
      );
    expect(edited.payload).toMatchObject({
      reference: { from: 'KNH-0412', to: 'KNH-0413' },
    });

    await w.org.agent
      .patch(`/v1/orders/${sale.orderId}`)
      .send({ reference: '' })
      .expect(204);
    expect(await reportNumbers()).toEqual([null]);
  });

  it('saves a price the read proposed as the list’s and any other as typed; keeps the store’s report number as the sale’s reference, which its invoice prints, and in Report sold’s audit row; refuses a Sales up to after today, nothing written (step 7’s leftovers; CS37b)', async () => {
    const w = await world();
    const sponge = await item(w.org.agent, 'SPONGE');
    await buy(
      { agent: w.org.agent, supplier: w.supplier, shelf: w.main },
      sponge,
      '5',
      cad('2.00'),
    );
    const listId = body<{ priceList: { id: string } }>(
      await w.org.agent
        .post('/v1/price-lists')
        .send({ name: 'Stores CAD', direction: 'sale', currency: 'CAD' })
        .expect(201),
    ).priceList.id;
    for (const [variant, price] of [
      [w.soap, '7.25'],
      [sponge, '3.00'],
    ]) {
      await w.org.agent
        .put(`/v1/price-lists/${listId}/items/${variant}`)
        .send({ unitPrice: price })
        .expect(200);
    }
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ salePriceListId: listId })
      .expect(204);
    const record = await consigned(w, [
      { variantId: w.soap, quantity: '8' },
      { variantId: sponge, quantity: '4' },
    ]);
    const lineOf = (variantId: string) =>
      record.lines.find((one) => one.variantId === variantId)!.id;
    const lines = [
      // The price the read proposed, as the dialog sends it back.
      {
        lineId: lineOf(w.soap),
        quantity: '2',
        unitPrice: '7.2500',
        currency: 'CAD',
      },
      // Another price, typed.
      {
        lineId: lineOf(sponge),
        quantity: '1',
        unitPrice: '2.75',
        currency: 'CAD',
      },
    ];

    // Sales up to tomorrow: a report covers days already past.
    const later = await report(w, record.id, {
      soldThrough: dayFrom(w.today, 1),
      reportNumber: 'ACME-R-12',
      lines,
    }).expect(400);
    expect(body<{ message: string }>(later).message).toBe(
      said('en', 'loans.reportSold.soldThroughLater', { kind: 'consignment' }),
    );
    expect(
      await db
        .select({ id: lentRecordSales.id })
        .from(lentRecordSales)
        .where(eq(lentRecordSales.lentRecordId, record.id)),
    ).toEqual([]);

    const sale = body<{ reportedSale: Reported }>(
      await report(w, record.id, { reportNumber: 'ACME-R-12', lines }).expect(
        201,
      ),
    ).reportedSale;
    const saved = await db
      .select({
        variantId: orderLines.variantId,
        priceSource: orderLines.priceSource,
        priceListId: orderLines.priceListId,
      })
      .from(orderLines)
      .where(eq(orderLines.orderId, sale.orderId));
    expect(saved).toEqual(
      expect.arrayContaining([
        { variantId: w.soap, priceSource: 'list', priceListId: listId },
        { variantId: sponge, priceSource: 'manual', priceListId: null },
      ]),
    );

    const [order] = await db
      .select({ reference: orders.reference })
      .from(orders)
      .where(eq(orders.id, sale.orderId));
    expect(order.reference).toBe('ACME-R-12');
    const invoice = body<{ invoice: { orderReference: string | null } }>(
      await w.org.agent.get(`/v1/invoices/${sale.invoiceId}`).expect(200),
    ).invoice;
    expect(invoice.orderReference).toBe('ACME-R-12');
    const rows = await db
      .select({ action: auditLog.action, payload: auditLog.payload })
      .from(auditLog)
      .where(eq(auditLog.organizationId, w.org.organizationId));
    expect(
      rows
        .filter((row) => JSON.stringify(row.payload).includes('ACME-R-12'))
        .map((row) => [row.action, row.payload]),
    ).toEqual([
      [
        'lent_record.sold_reported',
        expect.objectContaining({ reportNumber: 'ACME-R-12' }),
      ],
    ]);
  });

  it('writes the sale’s own rows in one statement, then the record’s own row; the void’s rows in one too (review 25; second review 2-10)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    // Each audit insert, by how many rows it writes.
    const auditWrites = (statements: { text: string }[]) =>
      statements
        .filter((one) => /^insert into "audit_log"/i.test(one.text))
        .map((one) => one.text.split(/\)\s*,\s*\(/).length);

    const reportedNow = await captureStatements(() => reported(w, record, '3'));
    // The sale's four rows, the handler's, in one statement; then the
    // record's own row, which the interceptor writes once the handler has
    // returned (concatMap).
    expect(auditWrites(reportedNow.statements)).toEqual([4, 1]);

    const voided = await captureStatements(() => undo(w, reportedNow.result));
    // The draft's delete, its own route's row; then the void and the
    // sale's cancel in one statement.
    expect(auditWrites(voided.statements)).toEqual([1, 2]);
  });

  it('writes the sale’s own rows as a sale made by hand has them, each as its route writes it and naming the record, once the save commits, every row of the report with the request’s actor, IP and user agent; a refused report writes none; the void’s row names the record (CS9a)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const place = await holderPlaceOf(app, w.org, w.acme);
    const rowsOf = () =>
      db
        .select({
          id: auditLog.id,
          action: auditLog.action,
          resourceId: auditLog.resourceId,
          payload: auditLog.payload,
          actorId: auditLog.actorId,
          ip: auditLog.ip,
          userAgent: auditLog.userAgent,
        })
        .from(auditLog)
        .where(eq(auditLog.organizationId, w.org.organizationId))
        .orderBy(asc(auditLog.createdAt), asc(auditLog.id));
    const sell = (quantity: string) =>
      w.org.agent
        .post(`/v1/lent-records/${record.id}/report-sold`)
        .set('User-Agent', 'Till/2.1')
        .send({
          soldThrough: w.today,
          lines: [
            {
              lineId: record.lines[0].id,
              quantity,
              unitPrice: '5.50',
              currency: 'CAD',
            },
          ],
        });
    const before = (await rowsOf()).length;

    // Refused: more than is with the store, so no row of any kind.
    await sell('9').expect(409);
    expect(await rowsOf()).toHaveLength(before);

    const sale = body<{ reportedSale: Reported }>(
      await sell('3').expect(201),
    ).reportedSale;
    const rows = (await rowsOf()).slice(before);
    expect(rows.map((row) => [row.action, row.resourceId])).toEqual([
      ['order.created', sale.orderId],
      ['order.updated', sale.orderId],
      ['order.shipped', sale.orderId],
      ['invoice.created', sale.invoiceId],
      ['lent_record.sold_reported', record.id],
    ]);
    const theRecord = {
      id: record.id,
      label: `Acme Retail · ${record.number}`,
    };
    expect(rows.map((row) => row.payload)).toEqual([
      { lentRecordId: theRecord },
      { status: 'confirmed', lentRecordId: theRecord },
      {
        items: ['SOAP 3'],
        locationId: { id: place, label: expect.any(String) as string },
        lentRecordId: theRecord,
      },
      {
        shipmentId: expect.objectContaining({
          id: sale.shipmentId,
        }) as unknown,
      },
      expect.objectContaining({ recordKind: 'consignment' }),
    ]);
    // One request: one actor, one IP, one user agent on every row.
    expect(
      new Set(rows.map((row) => `${row.actorId} ${row.ip} ${row.userAgent}`)),
    ).toEqual(new Set([`${w.org.userId} ${rows[0].ip} Till/2.1`]));
    expect(rows[0].ip).toBeTruthy();

    // The sale's History, which holds its shipment's, as a sale made by
    // hand: created, confirmed, shipped.
    const history = body<{ entries: { action: string }[] }>(
      await w.org.agent
        .get('/v1/audit')
        .query({ resourceId: sale.orderId })
        .expect(200),
    ).entries;
    expect(history.map((entry) => entry.action).sort()).toEqual([
      'order.created',
      'order.shipped',
      'order.updated',
    ]);

    // Its void names the record in its own row.
    await undo(w, sale);
    const [voided] = (await rowsOf()).filter(
      (row) => row.action === 'order.shipment_voided',
    );
    expect(voided.payload).toMatchObject({ lentRecordId: theRecord });
  });

  /** The organization's audit rows, the oldest first. */
  function auditRows(w: World) {
    return db
      .select({
        action: auditLog.action,
        resourceId: auditLog.resourceId,
        payload: auditLog.payload,
        actorId: auditLog.actorId,
        ip: auditLog.ip,
        userAgent: auditLog.userAgent,
      })
      .from(auditLog)
      .where(eq(auditLog.organizationId, w.org.organizationId))
      .orderBy(asc(auditLog.createdAt), asc(auditLog.id));
  }

  it('cancels a reported sale’s order when its shipment is voided, by the order’s own rule, its number kept: nothing waits to ship, so Free, Home’s orders to ship and Reorder read as before the report; the order’s History says so in its own row, naming the record, with the void’s actor, IP and user agent and never its reason; reported again, a new sale with a new number, the voided one not said (CS12a)', async () => {
    const w = await world();
    await point(w.org.agent, w.soap, '30');
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const figures = async () => {
      const home = body<{ cards: { kind: string }[] }>(
        await w.org.agent.get('/v1/home').expect(200),
      ).cards;
      const reorder = body<{ entries: { variantId: string }[] }>(
        await w.org.agent.get('/v1/stock/reorder-points').expect(200),
      ).entries;
      const stock = body<{
        entries: { variantId: string; onHand: string; free: string }[];
      }>(await w.org.agent.get('/v1/stock/by-code').expect(200)).entries;
      const soap = stock.find((row) => row.variantId === w.soap);
      return {
        toShip: home.find((card) => card.kind === 'toShip'),
        reorder: reorder.find((row) => row.variantId === w.soap),
        stock: { onHand: soap?.onHand, free: soap?.free },
      };
    };
    const before = await figures();
    expect(before.toShip).toBeDefined();
    expect(before.reorder).toBeDefined();
    expect(before.stock).toEqual({ onHand: '20.0000', free: '12.0000' });

    const sale = await reported(w, record, '6', '5.50', {
      reportNumber: 'ACME-12',
    });
    await w.org.agent.delete(`/v1/invoices/${sale.invoiceId}`).expect(204);
    const from = (await auditRows(w)).length;
    await voidShipment(w, sale).set('User-Agent', 'Till/2.1').expect(204);

    // Cancelled, its number kept, nothing on it shipped.
    const [order] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, sale.orderId));
    expect(order).toMatchObject({
      status: 'cancelled',
      number: sale.orderNumber,
    });
    const lines = await db
      .select({ quantityFulfilled: orderLines.quantityFulfilled })
      .from(orderLines)
      .where(eq(orderLines.orderId, sale.orderId));
    expect(lines).toEqual([{ quantityFulfilled: '0.0000' }]);
    // The holds let go: everything reads as before the report.
    expect(await figures()).toEqual(before);

    // Cancelled stays terminal.
    const confirmed = await w.org.agent
      .patch(`/v1/orders/${sale.orderId}`)
      .send({ status: 'confirmed' })
      .expect(409);
    expect(message(confirmed)).toBe(
      said('en', 'orders.orderGoStatusStatus', {
        from: 'cancelled',
        to: 'confirmed',
      }),
    );

    // The order's own row after the void's, as PATCH /orders/:id writes a
    // cancel, naming the record and the shipment voided (CS15a); one
    // actor, IP and user agent with the void's row; the void's reason on
    // neither (ADR-018).
    const rows = (await auditRows(w)).slice(from);
    expect(
      rows.map((row) => [row.action, row.resourceId, row.payload]),
    ).toEqual([
      [
        'order.shipment_voided',
        sale.orderId,
        expect.objectContaining({
          lentRecordId: expect.anything() as unknown,
        }) as unknown,
      ],
      [
        'order.updated',
        sale.orderId,
        {
          status: 'cancelled',
          lentRecordId: {
            id: record.id,
            label: `Acme Retail · ${record.number}`,
          },
          shipmentId: {
            id: sale.shipmentId,
            label: sale.orderNumber,
            orderId: sale.orderId,
          },
        },
      ],
    ]);
    expect(
      new Set(rows.map((row) => `${row.actorId} ${row.ip} ${row.userAgent}`)),
    ).toEqual(new Set([`${w.org.userId} ${rows[0].ip} Till/2.1`]));
    expect(rows[0].ip).toBeTruthy();
    expect(JSON.stringify(rows)).not.toContain('The store counted wrong');

    // Reported again: the voided report is not said, and the new sale has
    // a number of its own.
    expect((await plan(w, record.id, 'ACME-12')).sameReports).toBeNull();
    const again = await reported(w, record, '6', '5.50', {
      reportNumber: 'ACME-12',
    });
    expect(again.orderId).not.toBe(sale.orderId);
    expect(again.orderNumber).not.toBe(sale.orderNumber);
    const [next] = await db
      .select({ status: orders.status })
      .from(orders)
      .where(eq(orders.id, again.orderId));
    expect(next.status).toBe('confirmed');
  });

  it('leaves any other sale’s order confirmed when its shipment is voided, to ship again, with no row of its own (CS12a)', async () => {
    const w = await world();
    const order = body<{ order: { id: string; lines: { id: string }[] } }>(
      await w.org.agent
        .post('/v1/orders')
        .send({
          partnerId: w.acme,
          direction: 'sale',
          lines: [
            {
              variantId: w.soap,
              quantityOrdered: '2',
              unitPrice: '10',
              currency: 'CAD',
            },
          ],
        })
        .expect(201),
    ).order;
    await w.org.agent
      .patch(`/v1/orders/${order.id}`)
      .send({ status: 'confirmed' })
      .expect(204);
    const ship = () =>
      w.org.agent
        .post(`/v1/orders/${order.id}/shipments`)
        .send({
          fromLocationId: w.main,
          lines: [{ lineId: order.lines[0].id, quantity: '2' }],
        })
        .expect(201);
    const shipment = body<{ shipment: { id: string } }>(await ship()).shipment;

    const from = (await auditRows(w)).length;
    await w.org.agent
      .post(`/v1/orders/${order.id}/shipments/${shipment.id}/void`)
      .send({ reason: 'Packed twice' })
      .expect(204);
    const [row] = await db
      .select({ status: orders.status })
      .from(orders)
      .where(eq(orders.id, order.id));
    expect(row.status).toBe('confirmed');
    expect(
      (await auditRows(w)).slice(from).map((entry) => entry.action),
    ).toEqual(['order.shipment_voided']);

    await ship();
  });

  /** A record's History, the newest first, as its tab reads it. */
  async function historyOf(w: World, resourceId: string) {
    return body<{
      entries: { action: string; payload: { [key: string]: unknown } | null }[];
    }>(await w.org.agent.get('/v1/audit').query({ resourceId }).expect(200))
      .entries;
  }

  /** Each entry by its action, and the status it set where it set one. */
  function actions(entries: Awaited<ReturnType<typeof historyOf>>) {
    return entries.map((entry) => [
      entry.action,
      entry.payload?.status ?? null,
    ]);
  }

  it('reads a reported sale’s History oldest first as created, confirmed and shipped, and its draft invoice’s as created (CS15a)', async () => {
    const w = await world();
    const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
    const sale = await reported(w, record, '3');

    expect(actions(await historyOf(w, sale.orderId)).reverse()).toEqual([
      ['order.created', null],
      ['order.updated', 'confirmed'],
      ['order.shipped', null],
    ]);
    expect(actions(await historyOf(w, sale.invoiceId!))).toEqual([
      ['invoice.created', null],
    ]);
  });

  /** Enough voids, each two rows, for a tie between them to show. */
  const VOIDS = 20;

  it(
    'writes a reported sale’s void, then its cancel, one after the other: each of 20 orders’ History reads the void, then the cancel above it, naming the shipment voided and never the reason (CS15a)',
    { timeout: VOIDS * 1_500 },
    async () => {
      const w = await world();
      const record = await consigned(w, [
        { variantId: w.soap, quantity: String(VOIDS) },
      ]);
      const sales: Reported[] = [];
      for (let n = 0; n < VOIDS; n += 1) {
        sales.push(await reported(w, record, '1'));
      }
      for (const sale of sales) await undo(w, sale);

      for (const sale of sales) {
        const entries = await historyOf(w, sale.orderId);
        expect(actions(entries)).toEqual([
          ['order.updated', 'cancelled'],
          ['order.shipment_voided', null],
          ['order.shipped', null],
          ['order.updated', 'confirmed'],
          ['order.created', null],
        ]);
        expect(entries[0].payload).toEqual({
          status: 'cancelled',
          lentRecordId: expect.objectContaining({ id: record.id }) as unknown,
          shipmentId: expect.objectContaining({
            id: sale.shipmentId,
            orderId: sale.orderId,
          }) as unknown,
        });
      }
      expect(JSON.stringify(await auditRows(w))).not.toContain(
        'The store counted wrong',
      );
    },
  );

  describe('the draft invoice, and who may make it (R4, CE11)', () => {
    it('drafts an invoice of exactly what was reported, at the prices given, in the same save: no tax code, nothing issued', async () => {
      const w = await world();
      const sponge = await item(w.org.agent, 'SPONGE');
      await buy(
        { agent: w.org.agent, supplier: w.supplier, shelf: w.main },
        sponge,
        '5',
        cad('2.00'),
      );
      const record = await consigned(w, [
        { variantId: w.soap, quantity: '8' },
        { variantId: sponge, quantity: '4' },
      ]);
      const lineOf = (variantId: string) =>
        record.lines.find((one) => one.variantId === variantId)!.id;

      const sale = body<{ reportedSale: Reported }>(
        await report(w, record.id, {
          lines: [
            {
              lineId: lineOf(w.soap),
              quantity: '6',
              unitPrice: '5.50',
              currency: 'CAD',
            },
            {
              lineId: lineOf(sponge),
              quantity: '3',
              unitPrice: '3.25',
              currency: 'CAD',
            },
          ],
        }).expect(201),
      ).reportedSale;
      expect(sale.invoiceId).not.toBeNull();
      expect(sale.invoiceMakers).toBeNull();

      const invoice = body<{
        invoice: {
          status: string;
          number: string | null;
          total: string | null;
          currency: string;
          orderId: string;
          shipmentId: string;
          lines: {
            sku: string;
            quantity: string;
            unitPrice: string;
            taxCodeId: string | null;
          }[];
        };
      }>(
        await w.org.agent.get(`/v1/invoices/${sale.invoiceId}`).expect(200),
      ).invoice;
      expect(invoice).toMatchObject({
        status: 'draft',
        number: null,
        total: null,
        currency: 'CAD',
        orderId: sale.orderId,
        shipmentId: sale.shipmentId,
      });
      expect(
        invoice.lines.map((line) => [
          line.sku,
          line.quantity,
          line.unitPrice,
          line.taxCodeId,
        ]),
      ).toEqual([
        ['SOAP', '6.0000', '5.5000', null],
        ['SPONGE', '3.0000', '3.2500', null],
      ]);
      // The organization's one invoice, a draft: the save issues nothing.
      expect(
        await db
          .select({ status: invoices.status, number: invoices.number })
          .from(invoices)
          .where(eq(invoices.organizationId, w.org.organizationId)),
      ).toEqual([{ status: 'draft', number: null }]);
    });

    it('refuses a price or a currency sent as null at its line, as left out, for a member who may not create invoices, nothing written; a day sent as null on a loan is no day (review 3)', async () => {
      const w = await world();
      const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
      await customRole(app, w.org.organizationId, 'Counter', [
        'stock.view',
        'stock.move',
        'orders.create',
        'orders.ship',
      ]);
      const counter = await addMember(
        app,
        w.org,
        'counter@alpha.test',
        'Counter',
      );
      const line = (fields: object) =>
        counter.post(`/v1/lent-records/${record.id}/report-sold`).send({
          soldThrough: w.today,
          lines: [{ lineId: record.lines[0].id, quantity: '2', ...fields }],
        });

      const noPrice = await line({ unitPrice: null, currency: 'CAD' }).expect(
        400,
      );
      expect(message(noPrice)).toBe(
        said('en', 'loans.reportSold.priceNeeded', { sku: 'SOAP' }),
      );
      const noCurrency = await line({
        unitPrice: '5.50',
        currency: null,
      }).expect(400);
      expect(message(noCurrency)).toBe(
        said('en', 'loans.reportSold.currencyNeeded', { sku: 'SOAP' }),
      );
      expect(
        await db
          .select({ id: lentRecordSales.id })
          .from(lentRecordSales)
          .where(eq(lentRecordSales.lentRecordId, record.id)),
      ).toEqual([]);
      expect((await read(w, record.id)).lines[0].sold).toBe('0.0000');

      // A loan's report with its day sent as null moves no day, as one
      // that leaves it out.
      const loan = body<{ lentRecord: Record }>(
        await w.org.agent
          .post('/v1/lent-records')
          .send({
            partnerId: w.acme,
            purpose: 'show',
            expectedBack: dayFrom(w.today, 10),
            lines: [{ variantId: w.soap, quantity: '2' }],
          })
          .expect(201),
      ).lentRecord;
      await w.org.agent
        .post(`/v1/lent-records/${loan.id}/hand-over`)
        .send({ fromLocationId: w.main })
        .expect(204);
      await reported(w, await read(w, loan.id), '1', '5.50', {
        expectedBack: null,
      });
      expect((await read(w, loan.id)).expectedBack).toBe(dayFrom(w.today, 10));
    });

    it('makes the sale and its shipment alone for a member who may not create invoices, naming who may, before the save and after; the invoice is drafted later from the shipment', async () => {
      const w = await world();
      const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
      await customRole(app, w.org.organizationId, 'Counter', [
        'stock.view',
        'stock.move',
        'orders.create',
        'orders.ship',
      ]);
      const counter = await addMember(
        app,
        w.org,
        'counter@alpha.test',
        'Counter',
      );
      await addMember(app, w.org, 'admin@alpha.test', 'Admin');

      // The Owner may, so the save drafts it; the counter is told whom to
      // ask, those who joined first first.
      expect((await plan(w, record.id)).invoiceMakers).toBeNull();
      const theirPlan = body<{ reportSold: Plan }>(
        await counter
          .get(`/v1/lent-records/${record.id}/report-sold`)
          .expect(200),
      ).reportSold;
      expect(theirPlan.invoiceMakers).toEqual(['Owner', 'Admin']);

      const sale = body<{ reportedSale: Reported }>(
        await counter
          .post(`/v1/lent-records/${record.id}/report-sold`)
          .send({
            soldThrough: w.today,
            lines: [
              {
                lineId: record.lines[0].id,
                quantity: '3',
                unitPrice: '5.50',
                currency: 'CAD',
              },
            ],
          })
          .expect(201),
      ).reportedSale;
      expect(sale).toMatchObject({
        invoiceId: null,
        invoiceMakers: ['Owner', 'Admin'],
      });
      const [order] = await db
        .select({ status: orders.status })
        .from(orders)
        .where(eq(orders.id, sale.orderId));
      expect(order.status).toBe('confirmed');
      expect(await atStore(w, w.soap)).toBe('5.0000');
      expect(
        await db
          .select()
          .from(invoices)
          .where(eq(invoices.organizationId, w.org.organizationId)),
      ).toEqual([]);
      expect(
        await db
          .select()
          .from(auditLog)
          .where(
            and(
              eq(auditLog.organizationId, w.org.organizationId),
              eq(auditLog.action, 'invoice.created'),
            ),
          ),
      ).toEqual([]);

      // Drafted later from the shipment, as for any sale (ADR-046, amended).
      await w.org.agent
        .post('/v1/invoices')
        .send({ shipmentId: sale.shipmentId })
        .expect(201);
    });

    it('refuses the whole report in the invoice’s words when the draft refuses: no sale, no shipment, no invoice, the stock as it was', async () => {
      const w = await world();
      const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
      const before = await books(w);

      // The sale's line unpriced inside the save, set by rows directly as
      // #264's tests set theirs, so the draft's own check refuses it: no
      // report can send a sale the draft refuses.
      const drafts = app.get(InvoiceDraftsService);
      // Typed again: bind is untyped where strictBindCallApply is off.
      const draftWithin = drafts.draftWithin.bind(
        drafts,
      ) as InvoiceDraftsService['draftWithin'];
      const unpriced = vi
        .spyOn(drafts, 'draftWithin')
        .mockImplementationOnce(async (tx, organizationId, input, actorId) => {
          await tx.execute(sql`
            update order_lines set unit_price = null, currency = null
            where order_id = (
              select order_id from shipments
              where id = ${input.shipmentId}::uuid
            )
          `);
          return draftWithin(tx, organizationId, input, actorId);
        });
      try {
        const refused = await report(w, record.id, {
          lines: [
            {
              lineId: record.lines[0].id,
              quantity: '3',
              unitPrice: '5.50',
              currency: 'CAD',
            },
          ],
        }).expect(409);
        expect(unpriced).toHaveBeenCalledTimes(1);
        expect(message(refused)).toBe(
          'SOAP has no price on the order — price the order line before invoicing',
        );
      } finally {
        unpriced.mockRestore();
      }

      const org = w.org.organizationId;
      expect(
        await db.select().from(orders).where(eq(orders.partnerId, w.acme)),
      ).toEqual([]);
      expect(
        await db
          .select()
          .from(shipments)
          .where(eq(shipments.organizationId, org)),
      ).toEqual([]);
      expect(
        await db
          .select()
          .from(lentRecordSales)
          .where(eq(lentRecordSales.organizationId, org)),
      ).toEqual([]);
      expect(
        await db
          .select()
          .from(invoices)
          .where(eq(invoices.organizationId, org)),
      ).toEqual([]);
      expect(await books(w)).toEqual(before);
      expect(await atStore(w, w.soap)).toBe('8.0000');
      expect((await read(w, record.id)).status).toBe('lent');
      expect(await apart(w)).toEqual([]);
      expect(
        await db
          .select()
          .from(auditLog)
          .where(
            and(
              eq(auditLog.organizationId, org),
              eq(auditLog.action, 'lent_record.sold_reported'),
            ),
          ),
      ).toEqual([]);
    });

    it('writes the draft’s own Invoice created row as the invoice route writes it, so the invoice’s History starts with it; the record’s row names the sale and the invoice (ADR-018)', async () => {
      const w = await world();
      const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
      const sale = await reported(w, record, '3');

      const history = body<{ entries: { action: string }[] }>(
        await w.org.agent
          .get('/v1/audit')
          .query({ resourceId: sale.invoiceId })
          .expect(200),
      ).entries;
      expect(history.map((entry) => entry.action)).toEqual(['invoice.created']);

      const [recordRow] = await db
        .select({ payload: auditLog.payload })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.resourceId, record.id),
            eq(auditLog.action, 'lent_record.sold_reported'),
          ),
        );
      expect(recordRow.payload).toMatchObject({
        recordKind: 'consignment',
        orderId: { id: sale.orderId },
        invoiceId: { id: sale.invoiceId },
      });

      // The route's own row for the same shipment, its draft deleted first:
      // the two the same but for the invoice each names.
      await w.org.agent.delete(`/v1/invoices/${sale.invoiceId}`).expect(204);
      const again = body<{ invoice: { id: string } }>(
        await w.org.agent
          .post('/v1/invoices')
          .send({ shipmentId: sale.shipmentId })
          .expect(201),
      ).invoice;
      const rows = await db
        .select({
          actorId: auditLog.actorId,
          resourceType: auditLog.resourceType,
          resourceId: auditLog.resourceId,
          payload: auditLog.payload,
        })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.organizationId, w.org.organizationId),
            eq(auditLog.action, 'invoice.created'),
          ),
        )
        .orderBy(asc(auditLog.id));
      expect(rows.map((row) => row.resourceId)).toEqual([
        sale.invoiceId,
        again.id,
      ]);
      expect({ ...rows[0], resourceId: null }).toEqual({
        ...rows[1],
        resourceId: null,
      });
      expect(rows[0].payload).toMatchObject({
        shipmentId: { id: sale.shipmentId },
      });
    });
  });

  describe('a return after a sale, back with the store (CE6, CE13)', () => {
    interface Store {
      lentRecordId: string;
      number: string;
      storeName: string;
    }

    async function returnToStoreOf(w: World, orderId: string) {
      return body<{ returnToStore: Store | null }>(
        await w.org.agent.get(`/v1/orders/${orderId}`).expect(200),
      ).returnToStore;
    }

    async function saleLineOf(orderId: string) {
      const [line] = await db
        .select({ id: orderLines.id, returned: orderLines.quantityReturned })
        .from(orderLines)
        .where(eq(orderLines.orderId, orderId));
      return line;
    }

    function takeReturn(w: World, orderId: string, fields: object) {
      return w.org.agent
        .post(`/v1/orders/${orderId}/returns`)
        .send({ reason: 'Customer changed their mind', ...fields });
    }

    it('takes a customer’s return on a reported sale back to the store’s place, sent as the record: the record’s Sold falls and Still with them rises, the books as the ADR’s example has them, the walk agreeing; the return names the record in its row', async () => {
      const w = await world();
      const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
      const sale = await reported(w, record, '6');
      expect(await books(w)).toEqual(['14.0000', '77.00']);

      // The sale's read, and an RMA's on it, offer the store while the
      // record is open.
      const store = {
        lentRecordId: record.id,
        number: record.number,
        storeName: 'Acme Retail',
      };
      expect(await returnToStoreOf(w, sale.orderId)).toEqual(store);
      const line = await saleLineOf(sale.orderId);
      const rma = body<{ returnAuthorization: { id: string } }>(
        await w.org.agent
          .post('/v1/return-authorizations')
          .send({
            orderId: sale.orderId,
            reason: 'Damaged on the shelf',
            lines: [{ lineId: line.id, quantity: '2', resolution: 'credit' }],
          })
          .expect(201),
      ).returnAuthorization;
      expect(
        body<{ returnAuthorization: { returnToStore: Store | null } }>(
          await w.org.agent
            .get(`/v1/return-authorizations/${rma.id}`)
            .expect(200),
        ).returnAuthorization.returnToStore,
      ).toEqual(store);

      await takeReturn(w, sale.orderId, {
        lentRecordId: record.id,
        returnAuthorizationId: rma.id,
        lines: [{ lineId: line.id, quantity: '2' }],
      }).expect(201);

      // 2 of the 6 back, at the store: 16 units, 88.00, 4 with the store
      // (ADR-099's example, "4 with CE6").
      expect(await books(w)).toEqual(['16.0000', '88.00']);
      expect(await atStore(w, w.soap)).toBe('4.0000');
      expect((await saleLineOf(sale.orderId)).returned).toBe('2.0000');
      expect((await plan(w, record.id)).lines[0].stillWithThem).toBe('4.0000');
      expect(await apart(w)).toEqual([]);
      const [landed] = (
        await db.execute<{ to_location_id: string }>(sql`
          select r.to_location_id from order_returns r
          where r.order_id = ${sale.orderId}::uuid
        `)
      ).rows;
      expect(landed.to_location_id).toBe(
        await holderPlaceOf(app, w.org, w.acme),
      );
      const [row] = await db
        .select({ payload: auditLog.payload })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.organizationId, w.org.organizationId),
            eq(auditLog.action, 'order.return_received'),
          ),
        );
      expect(row.payload).toMatchObject({
        lentRecordId: {
          id: record.id,
          label: `Acme Retail · ${record.number}`,
        },
      });

      // The 4 still with the store reported sold in turn, so the record
      // closes itself.
      await reported(w, record, '4');
      expect((await read(w, record.id)).status).toBe('closed');
      expect(await atStore(w, w.soap)).toBe('0.0000');
      expect(await apart(w)).toEqual([]);
    });

    it('reads a record or a place sent as null as left out: no record and no place is refused with a 400, nothing written; a null place beside the record goes to the store (review 4)', async () => {
      const w = await world();
      const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
      const sale = await reported(w, record, '4');
      const line = await saleLineOf(sale.orderId);
      const lines = [{ lineId: line.id, quantity: '1' }];

      await takeReturn(w, sale.orderId, { lentRecordId: null, lines }).expect(
        400,
      );
      expect((await saleLineOf(sale.orderId)).returned).toBe('0.0000');

      await takeReturn(w, sale.orderId, {
        toLocationId: null,
        lentRecordId: record.id,
        lines,
      }).expect(201);
      expect(await atStore(w, w.soap)).toBe('5.0000');
      expect(await apart(w)).toEqual([]);
    });

    it('offers no store once the record is closed, and refuses one sent then, nothing written; the goods then land on a shelf of ours (CE13)', async () => {
      const w = await world();
      const record = await consigned(w, [{ variantId: w.soap, quantity: '6' }]);
      const sale = await reported(w, record, '6');
      expect((await read(w, record.id)).status).toBe('closed');
      expect(await returnToStoreOf(w, sale.orderId)).toBeNull();
      const line = await saleLineOf(sale.orderId);

      const refused = await takeReturn(w, sale.orderId, {
        lentRecordId: record.id,
        lines: [{ lineId: line.id, quantity: '2' }],
      }).expect(409);
      expect(message(refused)).toBe(
        said('en', 'orders.return.recordClosed', { number: record.number }),
      );
      expect((await saleLineOf(sale.orderId)).returned).toBe('0.0000');
      expect(await atStore(w, w.soap)).toBe('0.0000');

      await takeReturn(w, sale.orderId, {
        toLocationId: w.main,
        lines: [{ lineId: line.id, quantity: '2' }],
      }).expect(201);
      expect(await books(w)).toEqual(['16.0000', '88.00']);
      expect(await atStore(w, w.soap)).toBe('0.0000');
      expect((await read(w, record.id)).status).toBe('closed');
      expect(await apart(w)).toEqual([]);
    });

    it('refuses, each saying what to do and nothing written: a place and the record both, a record the sale was not reported from, a sale reported from none, and the store’s place by its id', async () => {
      const w = await world();
      const record = await consigned(w, [{ variantId: w.soap, quantity: '8' }]);
      const other = await consigned(w, [{ variantId: w.soap, quantity: '2' }]);
      const sale = await reported(w, record, '4');
      const line = await saleLineOf(sale.orderId);
      const lines = [{ lineId: line.id, quantity: '1' }];

      const both = await takeReturn(w, sale.orderId, {
        toLocationId: w.main,
        lentRecordId: record.id,
        lines,
      }).expect(400);
      expect(message(both)).toBe(said('en', 'orders.return.onePlace'));

      const notItsOwn = await takeReturn(w, sale.orderId, {
        lentRecordId: other.id,
        lines,
      }).expect(400);
      expect(message(notItsOwn)).toBe(
        said('en', 'orders.return.notReportedFrom'),
      );

      const byPlace = await takeReturn(w, sale.orderId, {
        toLocationId: await holderPlaceOf(app, w.org, w.acme),
        lines,
      }).expect(409);
      expect(message(byPlace)).toBe(
        said('en', 'locations.holder.movesByRecord', {
          holder: 'Acme Retail',
        }),
      );

      // A sale made by hand, shipped from Main.
      const order = body<{ order: { id: string; lines: { id: string }[] } }>(
        await w.org.agent
          .post('/v1/orders')
          .send({
            partnerId: w.acme,
            direction: 'sale',
            lines: [
              {
                variantId: w.soap,
                quantityOrdered: '1',
                unitPrice: '10',
                currency: 'CAD',
              },
            ],
          })
          .expect(201),
      ).order;
      await w.org.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(204);
      await w.org.agent
        .post(`/v1/orders/${order.id}/shipments`)
        .send({
          fromLocationId: w.main,
          lines: [{ lineId: order.lines[0].id, quantity: '1' }],
        })
        .expect(201);
      expect(await returnToStoreOf(w, order.id)).toBeNull();
      const byHand = await takeReturn(w, order.id, {
        lentRecordId: record.id,
        lines: [{ lineId: order.lines[0].id, quantity: '1' }],
      }).expect(400);
      expect(message(byHand)).toBe(said('en', 'orders.return.notReportedFrom'));

      expect((await saleLineOf(sale.orderId)).returned).toBe('0.0000');
      expect(await atStore(w, w.soap)).toBe('6.0000');
      expect(await apart(w)).toEqual([]);
    });

    it('takes a lot back to the store by its lot, the record’s lot rising, and keeps the walk agreeing when an item returned with no lot starts tracking lots (S2a)', async () => {
      const w = await world();
      const bottle = await item(w.org.agent, 'BOTTLE', true);
      await receive(w.org.agent, bottle, w.main, '6', {
        code: 'B-ONE',
        expiry: 'date',
        expiresAt: dayFrom(w.today, 90),
      });
      const record = await consigned(w, [
        { variantId: bottle, quantity: '6' },
        { variantId: w.soap, quantity: '4' },
      ]);
      const sale = body<{ reportedSale: Reported }>(
        await report(w, record.id, {
          lines: record.lines.map((one) => ({
            lineId: one.id,
            quantity: '3',
            unitPrice: '12.00',
            currency: 'CAD',
          })),
        }).expect(201),
      ).reportedSale;
      const orderLinesOf = await db
        .select({ id: orderLines.id, variantId: orderLines.variantId })
        .from(orderLines)
        .where(eq(orderLines.orderId, sale.orderId));
      const lineOf = (variantId: string) =>
        orderLinesOf.find((one) => one.variantId === variantId)!.id;
      const lotId = (
        await db
          .select({ id: lots.id })
          .from(lots)
          .where(eq(lots.code, 'B-ONE'))
      )[0].id;

      await takeReturn(w, sale.orderId, {
        lentRecordId: record.id,
        lines: [
          { lineId: lineOf(bottle), lots: [{ lotId, quantity: '2' }] },
          { lineId: lineOf(w.soap), quantity: '1' },
        ],
      }).expect(201);
      const opened = await plan(w, record.id);
      expect(
        opened.lines.map((one) => [
          one.sku,
          one.stillWithThem,
          one.lots.map((lot) => [lot.lotCode, lot.stillWithThem]),
        ]),
      ).toEqual([
        ['BOTTLE', '5.0000', [['B-ONE', '5.0000']]],
        ['SOAP', '2.0000', [[null, '2.0000']]],
      ]);
      expect(await apart(w)).toEqual([]);

      // SOAP starts tracking lots: what is at the store, the 1 back
      // included, goes into its start lot, and the walk still agrees.
      const [{ product_id: productId }] = (
        await db.execute<{ product_id: string }>(
          sql`select product_id from product_variants where id = ${w.soap}::uuid`,
        )
      ).rows;
      await w.org.agent
        .post(`/v1/products/${productId}/variants/${w.soap}/lot-tracking`)
        .send({ expiry: 'unknown' })
        .expect(201);
      expect(await apart(w)).toEqual([]);
      expect(
        (await plan(w, record.id)).lines.find((one) => one.sku === 'SOAP')!
          .stillWithThem,
      ).toBe('2.0000');
    });

    it('lists every move of the record in its Movements and their export, and no other record’s: the hand-over, each reported sale’s moves out of the store’s place, a void’s back, a return back to the store and a take-back; for each lot, the rows at the store’s place add up to Still with them (CS28a)', async () => {
      const w = await world();
      const bottle = await item(w.org.agent, 'BOTTLE', true);
      await receive(w.org.agent, bottle, w.main, '6', {
        code: 'B-ONE',
        expiry: 'date',
        expiresAt: dayFrom(w.today, 90),
      });
      await receive(w.org.agent, bottle, w.main, '4', {
        code: 'B-TWO',
        expiry: 'date',
        expiresAt: dayFrom(w.today, 180),
      });
      const record = await consigned(w, [
        { variantId: bottle, quantity: '8' },
        { variantId: w.soap, quantity: '4' },
      ]);
      // Another record of the same store, at the same place: none of its
      // moves is this one's.
      const other = await consigned(w, [{ variantId: w.soap, quantity: '2' }]);
      await reported(w, other, '1');
      const store = await holderPlaceOf(app, w.org, w.acme);

      const sell = async (quantity: string) =>
        body<{ reportedSale: Reported }>(
          await report(w, record.id, {
            lines: record.lines.map((one) => ({
              lineId: one.id,
              quantity,
              unitPrice: '12.00',
              currency: 'CAD',
            })),
          }).expect(201),
        ).reportedSale;
      await undo(w, await sell('2'));
      const sale = await sell('3');
      const orderLinesOf = await db
        .select({ id: orderLines.id, variantId: orderLines.variantId })
        .from(orderLines)
        .where(eq(orderLines.orderId, sale.orderId));
      const lineOf = (variantId: string) =>
        orderLinesOf.find((one) => one.variantId === variantId)!.id;
      const [{ id: lotOne }] = await db
        .select({ id: lots.id })
        .from(lots)
        .where(eq(lots.code, 'B-ONE'));
      await takeReturn(w, sale.orderId, {
        lentRecordId: record.id,
        lines: [
          { lineId: lineOf(bottle), lots: [{ lotId: lotOne, quantity: '1' }] },
          { lineId: lineOf(w.soap), quantity: '1' },
        ],
      }).expect(201);
      const soapLine = record.lines.find((one) => one.variantId === w.soap)!;
      await w.org.agent
        .post(`/v1/lent-records/${record.id}/take-back`)
        .send({
          piles: [
            {
              lineId: soapLine.id,
              quantity: '1',
              condition: 'good',
              toLocationId: w.main,
            },
          ],
        })
        .expect(204);

      interface Move {
        variantId: string;
        lotId: string | null;
        fromLocationId: string | null;
        toLocationId: string | null;
        quantity: string;
        reason: string;
        reasonDetail: string | null;
      }
      const moves = body<{ entries: Move[] }>(
        await w.org.agent
          .get(`/v1/stock/movements?lentRecordId=${record.id}&limit=100`)
          .expect(200),
      ).entries;
      // The hand-over's three piles, two reports of two lines each, the
      // first's void back, the return's two and the take-back.
      expect(
        moves.map((move) => [move.reason, move.reasonDetail]).reverse(),
      ).toEqual([
        ['transfer', 'on_consignment'],
        ['transfer', 'on_consignment'],
        ['transfer', 'on_consignment'],
        ['shipment', null],
        ['shipment', null],
        ['adjustment', 'shipment_voided'],
        ['adjustment', 'shipment_voided'],
        ['shipment', null],
        ['shipment', null],
        ['return', 'Customer changed their mind'],
        ['return', 'Customer changed their mind'],
        ['transfer', 'taken_back'],
      ]);

      // For each lot, what came to the store's place less what left it is
      // what the record says is still with the store.
      const atStore = new Map<string, number>();
      for (const move of moves) {
        const key = `${move.variantId}:${move.lotId}`;
        const signed =
          (move.toLocationId === store ? 1 : 0) -
          (move.fromLocationId === store ? 1 : 0);
        atStore.set(
          key,
          (atStore.get(key) ?? 0) + signed * Number(move.quantity),
        );
      }
      const lines = body<{
        lentRecord: {
          lines: {
            variantId: string;
            lots: { lotId: string | null; stillWithThem: string }[];
          }[];
        };
      }>(await w.org.agent.get(`/v1/lent-records/${record.id}`).expect(200))
        .lentRecord.lines;
      const still = new Map(
        lines.flatMap((line) =>
          line.lots.map((lot) => [
            `${line.variantId}:${lot.lotId}`,
            Number(lot.stillWithThem),
          ]),
        ),
      );
      expect(atStore).toEqual(still);
      // BOTTLE 8, 6 of B-ONE and 2 of B-TWO: 3 of B-ONE sold, 1 back to
      // the store. SOAP 4: 3 sold, 1 back to the store, 1 taken back.
      expect([...still.values()]).toEqual([4, 2, 1]);

      // The export carries the same rows.
      const csv = (
        await w.org.agent
          .get(`/v1/stock/movements/export?lentRecordId=${record.id}`)
          .expect(200)
      ).text
        .trim()
        .split('\n');
      expect(csv).toHaveLength(moves.length + 1);
      expect(csv.join('\n')).not.toContain(other.number);
    });
  });

  describe('a loan a partner holds, part of it bought (CQ6a)', () => {
    /** A loan of `quantity` SOAP to Acme, raised and handed over. */
    async function lent(w: World, quantity: string): Promise<Record> {
      const raised = body<{ lentRecord: Record }>(
        await w.org.agent
          .post('/v1/lent-records')
          .send({
            partnerId: w.acme,
            purpose: 'show',
            expectedBack: dayFrom(w.today, 10),
            lines: [{ variantId: w.soap, quantity }],
          })
          .expect(201),
      ).lentRecord;
      await w.org.agent
        .post(`/v1/lent-records/${raised.id}/hand-over`)
        .send({ fromLocationId: w.main })
        .expect(204);
      return read(w, raised.id);
    }

    it('says “the holder”, never “the store”, when a loan has nothing to report sold: one to hand over, one closed (review 19)', async () => {
      const w = await world();
      const raised = body<{ lentRecord: Record }>(
        await w.org.agent
          .post('/v1/lent-records')
          .send({
            partnerId: w.acme,
            purpose: 'show',
            expectedBack: dayFrom(w.today, 10),
            lines: [{ variantId: w.soap, quantity: '2' }],
          })
          .expect(201),
      ).lentRecord;
      const toHandOver = await report(w, raised.id, {
        lines: [
          {
            lineId: raised.lines[0].id,
            quantity: '1',
            unitPrice: '5.50',
            currency: 'CAD',
          },
        ],
      }).expect(409);
      expect(message(toHandOver)).toBe(
        said('en', 'loans.reportSold.notLentToHolder', {
          number: raised.number,
          status: 'to_hand_over',
        }),
      );
      expect(message(toHandOver)).toContain('the holder has nothing');

      const loan = await lent(w, '2');
      await reported(w, loan, '2');
      const closed = await report(w, loan.id, {
        lines: [
          {
            lineId: loan.lines[0].id,
            quantity: '1',
            unitPrice: '5.50',
            currency: 'CAD',
          },
        ],
      }).expect(409);
      expect(message(closed)).toBe(
        said('en', 'loans.reportSold.notLentToHolder', {
          number: loan.number,
          status: 'closed',
        }),
      );
      expect(message(closed)).not.toContain('store');
    });

    it('says “the holder” when a loan’s Sales up to is later than today, and the Activity log names the report number Report no. on either kind (second review 2-9; words Ⓔ, Ⓕ)', async () => {
      const w = await world();
      const loan = await lent(w, '2');
      const later = await report(w, loan.id, {
        soldThrough: dayFrom(w.today, 1),
        lines: [
          {
            lineId: loan.lines[0].id,
            quantity: '1',
            unitPrice: '5.50',
            currency: 'CAD',
          },
        ],
      }).expect(400);
      expect(message(later)).toBe(
        'Choose the last day the holder’s report covers: today or an earlier day.',
      );

      const store = await consigned(w, [{ variantId: w.soap, quantity: '2' }]);
      for (const [record, number] of [
        [loan, 'NP-0412'],
        [store, 'ACME-0412'],
      ] as const) {
        await reported(w, record, '1', '5.50', { reportNumber: number });
        const entries = body<{
          entries: {
            action: string;
            details: { field: string; value: { text: string } | null }[];
          }[];
        }>(
          await w.org.agent
            .get('/v1/audit')
            .query({ resourceId: record.id })
            .expect(200),
        ).entries;
        const sold = entries.find(
          (entry) => entry.action === 'lent_record.sold_reported',
        );
        expect(
          sold?.details.map((detail) => [detail.field, detail.value?.text]),
        ).toContainEqual(['Report no.', number]);
      }
    });

    it('refuses Undo hand-over on a loan once its partner bought some, as on a consignment record, though the partner holds the item on a consignment record too; allows it once that sale is voided (CQ6a, review 2)', async () => {
      const w = await world();
      // The same item at the same partner's place on a consignment record,
      // whose goods an undo let through would have taken.
      await consigned(w, [{ variantId: w.soap, quantity: '6' }]);
      const loan = await lent(w, '4');
      const sale = await reported(w, loan, '1');

      const refused = await w.org.agent
        .post(`/v1/lent-records/${loan.id}/undo-hand-over`)
        .send({ reason: 'Wrong partner' })
        .expect(409);
      expect(message(refused)).toBe(
        said('en', 'loans.undoHandOver.sold', { number: loan.number }),
      );
      expect((await read(w, loan.id)).status).toBe('lent');
      expect(await atStore(w, w.soap)).toBe('9.0000');
      expect(await apart(w)).toEqual([]);

      await undo(w, sale);
      await w.org.agent
        .post(`/v1/lent-records/${loan.id}/undo-hand-over`)
        .send({ reason: 'Wrong partner' })
        .expect(204);
      expect(await atStore(w, w.soap)).toBe('6.0000');
      expect(await apart(w)).toEqual([]);
    });

    it('makes the same sale, shipment and draft invoice as a store’s report, from the partner’s place: Sold rises and Still with them falls on the loan, the books to the cent, the walk agreeing; the sale names the loan by its kind; its void puts the goods back and opens a loan it closed, Lent', async () => {
      const w = await world();
      const loan = await lent(w, '8');
      expect(await plan(w, loan.id)).toMatchObject({
        lines: [{ sku: 'SOAP', stillWithThem: '8.0000' }],
        sameReports: null,
      });

      const sale = await reported(w, loan, '3');
      expect(sale).toMatchObject({ recordClosed: false, expiredLots: [] });
      expect(sale.invoiceId).not.toBeNull();
      // 3 units leave at their pool's average, 5.50: 16.50 of 110.00.
      expect(await books(w)).toEqual(['17.0000', '93.50']);
      expect(await atStore(w, w.soap)).toBe('5.0000');
      expect(await apart(w)).toEqual([]);

      const after = body<{
        lentRecord: {
          status: string;
          lines: { sold: string; stillWithThem: string }[];
          sales: { orderId: string }[];
        };
      }>(
        await w.org.agent.get(`/v1/lent-records/${loan.id}`).expect(200),
      ).lentRecord;
      expect(after.status).toBe('lent');
      expect(after.lines[0]).toMatchObject({
        sold: '3.0000',
        stillWithThem: '5.0000',
      });
      expect(after.sales.map((one) => one.orderId)).toEqual([sale.orderId]);

      // A confirmed sale to the partner, shipped whole from its place.
      const [order] = await db
        .select()
        .from(orders)
        .where(eq(orders.id, sale.orderId));
      expect(order).toMatchObject({
        partnerId: w.acme,
        direction: 'sale',
        status: 'confirmed',
      });
      const [shipment] = await db
        .select()
        .from(shipments)
        .where(eq(shipments.id, sale.shipmentId));
      expect(shipment.fromLocationId).toBe(
        await holderPlaceOf(app, w.org, w.acme),
      );

      // The sale's page names the loan by its kind, and offers no return
      // to the partner's place: a loan's goods come back to a shelf of ours.
      const detail = body<{
        reportedFrom: unknown;
        returnToStore: unknown;
      }>(await w.org.agent.get(`/v1/orders/${sale.orderId}`).expect(200));
      expect(detail.reportedFrom).toEqual({
        lentRecordId: loan.id,
        number: loan.number,
        kind: 'loan',
      });
      expect(detail.returnToStore).toBeNull();
      // The orders list says so too, so its chip says sold by the holder
      // (review 18).
      const listed = body<{
        entries: { id: string; reportedKind: string | null }[];
      }>(
        await w.org.agent
          .get('/v1/orders?direction=sale&status=all')
          .expect(200),
      );
      expect(
        listed.entries.find((entry) => entry.id === sale.orderId)?.reportedKind,
      ).toBe('loan');
      const [saleLine] = await db
        .select({ id: orderLines.id })
        .from(orderLines)
        .where(eq(orderLines.orderId, sale.orderId));
      const toPartner = await w.org.agent
        .post(`/v1/orders/${sale.orderId}/returns`)
        .send({
          reason: 'Customer changed their mind',
          lentRecordId: loan.id,
          lines: [{ lineId: saleLine.id, quantity: '1' }],
        })
        .expect(400);
      expect(message(toPartner)).toBe(
        said('en', 'orders.return.notReportedFrom'),
      );

      // The rest bought too: nothing is with the partner, so the loan
      // closes; voided, it reads Lent again with the 5 at the place.
      const rest = await reported(w, loan, '5');
      expect(rest.recordClosed).toBe(true);
      expect((await read(w, loan.id)).status).toBe('closed');
      await undo(w, rest);
      expect((await read(w, loan.id)).status).toBe('lent');
      expect(await atStore(w, w.soap)).toBe('5.0000');
      expect(await books(w)).toEqual(['17.0000', '93.50']);
      expect(await apart(w)).toEqual([]);

      // Its audit rows carry no kind, as a loan's never have (ADR-099,
      // amended); the report's names its sale.
      const [row] = await db
        .select({ payload: auditLog.payload })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.organizationId, w.org.organizationId),
            eq(auditLog.action, 'lent_record.sold_reported'),
            eq(auditLog.resourceId, loan.id),
          ),
        )
        .orderBy(asc(auditLog.createdAt), asc(auditLog.id))
        .limit(1);
      expect(row.payload).not.toHaveProperty('recordKind');
      expect(row.payload).toMatchObject({ items: ['SOAP 3'] });
    });

    it('refuses a next report due sent for a loan, whose day a report never moves, nothing written', async () => {
      const w = await world();
      const loan = await lent(w, '8');
      const ordersBefore = await db.select({ id: orders.id }).from(orders);
      const refused = await report(w, loan.id, {
        expectedBack: dayFrom(w.today, 20),
        lines: [
          {
            lineId: loan.lines[0].id,
            quantity: '1',
            unitPrice: '5.50',
            currency: 'CAD',
          },
        ],
      }).expect(400);
      expect(message(refused)).toBe(said('en', 'loans.reportSold.loanNoDay'));
      expect(await db.select({ id: orders.id }).from(orders)).toHaveLength(
        ordersBefore.length,
      );
      expect(await atStore(w, w.soap)).toBe('8.0000');
    });
  });
});
