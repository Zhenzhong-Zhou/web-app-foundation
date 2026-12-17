import type { INestApplication } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  lentRecords,
  orderLines,
  valuationPools,
} from '../src/database/schema';
import { fillOrganization } from '../src/modules/stock/code-facts-upkeep';
import {
  expectFactsKept,
  keptAndWorkedOut,
  todayFor,
} from './utils/code-facts';
import {
  body,
  createE2eApp,
  createLocation,
  createPartner,
  registerOrganization,
} from './utils/fixtures';
import { item, point, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';
import { buy, cad, expectBooksToReconcile } from './utils/valuation';

/** The day `days` after a YYYY-MM-DD day, before it when negative. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

interface Quantity {
  unitOfMeasure: string;
  quantity: string;
  handedOver: string;
  sold: string;
  back: string;
  stillWithThem: string;
}

interface Summary {
  id: string;
  number: string;
  kind: string;
  status: string;
  sentOn: string | null;
  expectedBack: string;
  daysLate: number | null;
  dayMoves: number;
  quantities: Quantity[];
}

interface Page {
  entries: Summary[];
  nextCursor: string | null;
  counts: Record<string, number> | null;
  valueLent?: { amount: string } | null;
}

interface Lot {
  lotId: string | null;
  lotCode: string | null;
  sold: string;
  stillWithThem: string;
  expiresBeforeDue: boolean;
}

interface Read {
  id: string;
  number: string;
  kind: string;
  lines: {
    id: string;
    sku: string;
    sold: string;
    stillWithThem: string;
    lots: Lot[];
  }[];
  minDaysLeft: number | null;
  valueLent?: { amount: string } | null;
  sales: {
    orderId: string;
    orderNumber: string;
    reportNumber: string | null;
    soldThrough: string;
    quantities: { unitOfMeasure: string; quantity: string }[];
    invoice: { id: string; number: string | null; status: string } | null;
    reportedByName: string;
    voidedAt: string | null;
    voidedByName: string | null;
    voidReason: string | null;
  }[];
}

interface Reported {
  orderId: string;
  orderNumber: string;
  shipmentId: string;
  invoiceId: string | null;
}

/**
 * The reads of a consignment record (ADR-099, amended, R8, R9, R14;
 * CE12; #873's 16 and 17): On consignment's list by its kind, with what
 * was sent, sold and back and the day sent, sortable by it; each tab's
 * count in one read; the list's search reading the holder's reference,
 * for both kinds; the record's read with each line's Sold, the sales
 * reported and its lots flagged by the store's minimum days left (CS3a);
 * the sale's read naming its record; the lookup saying the kind.
 */
describe('Consignment records: the reads (e2e)', () => {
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
   * Acme Retail, a store asking no minimum days left; Main, a site; CAD
   * the base currency; Vancouver's days. SOAP, an item without lots, 20
   * bought at 5.00 onto Main; BOTTLE, by lot, 6 of SOON, which expires in
   * 20 days.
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
    await buy(
      { agent: org.agent, supplier, shelf: main },
      soap,
      '20',
      cad('5.00'),
    );
    const today = await todayFor(db, org.organizationId);
    const bottle = await item(org.agent, 'BOTTLE', true);
    await receive(org.agent, bottle, main, '6', {
      code: 'SOON',
      expiry: 'date',
      expiresAt: dayFrom(today, 20),
    });
    return { org, acme, main, soap, bottle, today };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /** A record of `kind` for Acme, its day in 10 days, raised. */
  async function raised(
    w: World,
    lines: { variantId: string; quantity: string }[],
    kind: 'consignment' | 'loan' = 'consignment',
    extra: { theirReference?: string } = {},
  ): Promise<Read> {
    return body<{ lentRecord: Read }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          kind,
          partnerId: w.acme,
          ...(kind === 'loan' ? { purpose: 'show' } : {}),
          expectedBack: dayFrom(w.today, 10),
          lines,
          ...extra,
        })
        .expect(201),
    ).lentRecord;
  }

  /** Raised, then handed over from Main as Hand over proposes. */
  async function handedOver(
    w: World,
    lines: { variantId: string; quantity: string }[],
    kind: 'consignment' | 'loan' = 'consignment',
  ): Promise<Read> {
    const record = await raised(w, lines, kind);
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    return read(w, record.id);
  }

  async function read(w: World, id: string): Promise<Read> {
    return body<{ lentRecord: Read }>(
      await w.org.agent.get(`/v1/lent-records/${id}`).expect(200),
    ).lentRecord;
  }

  async function list(w: World, query = ''): Promise<Page> {
    return body<Page>(
      await w.org.agent.get(`/v1/lent-records${query}`).expect(200),
    );
  }

  const numbers = (page: Page) => page.entries.map((entry) => entry.number);

  /** Report sold of the record's first line at 5.50. */
  async function reported(
    w: World,
    record: Read,
    quantity: string,
    extra: { reportNumber?: string; expectedBack?: string } = {},
  ): Promise<Reported> {
    return body<{ reportedSale: Reported }>(
      await w.org.agent
        .post(`/v1/lent-records/${record.id}/report-sold`)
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
          ...extra,
        })
        .expect(201),
    ).reportedSale;
  }

  it('lists On consignment by its kind, with what was sent, sold and back and the day sent, its counts and quick filters its own, and Lent unchanged (R9, CS2a, CS8a)', async () => {
    const w = await world();
    const loan = await handedOver(
      w,
      [{ variantId: w.soap, quantity: '2' }],
      'loan',
    );

    // Sent 10; 6 sold at a report that moves the day, 1 back; then the
    // day moved by hand, the one move the list counts (CS8a).
    const selling = await handedOver(w, [
      { variantId: w.soap, quantity: '10' },
    ]);
    await reported(w, selling, '6', { expectedBack: dayFrom(w.today, 20) });
    await w.org.agent
      .post(`/v1/lent-records/${selling.id}/take-back`)
      .send({
        piles: [
          {
            lineId: selling.lines[0].id,
            quantity: '1',
            condition: 'good',
            toLocationId: w.main,
          },
        ],
      })
      .expect(204);
    await w.org.agent
      .post(`/v1/lent-records/${selling.id}/move-day`)
      .send({
        expectedBack: dayFrom(w.today, 5),
        reason: 'The store reports early',
      })
      .expect(204);

    const waiting = await raised(w, [{ variantId: w.soap, quantity: '3' }]);
    const late = await handedOver(w, [{ variantId: w.soap, quantity: '2' }]);
    await db
      .update(lentRecords)
      .set({ expectedBack: dayFrom(w.today, -1) })
      .where(eq(lentRecords.id, late.id));

    const tab = await list(w, '?kind=consignment');
    expect(numbers(tab).sort()).toEqual(
      [selling.number, waiting.number, late.number].sort(),
    );
    expect(tab.counts).toEqual({
      late: 1,
      soon: 1,
      toHandOver: 1,
      lent: 2,
      closed: 0,
      cancelled: 0,
      all: 3,
    });
    const row = (id: string) => tab.entries.find((entry) => entry.id === id)!;
    expect(row(selling.id)).toMatchObject({
      kind: 'consignment',
      status: 'lent',
      sentOn: w.today,
      expectedBack: dayFrom(w.today, 5),
      daysLate: null,
      dayMoves: 1,
      quantities: [
        {
          unitOfMeasure: 'each',
          quantity: '10.0000',
          handedOver: '10.0000',
          sold: '6.0000',
          back: '1.0000',
          stillWithThem: '3.0000',
        },
      ],
    });
    expect(row(waiting.id)).toMatchObject({
      status: 'to_hand_over',
      sentOn: null,
      quantities: [
        expect.objectContaining({ handedOver: '0.0000', sold: '0.0000' }),
      ],
    });
    expect(row(late.id)).toMatchObject({ daysLate: 1 });
    expect(numbers(await list(w, '?kind=consignment&due=late'))).toEqual([
      late.number,
    ]);
    expect(numbers(await list(w, '?kind=consignment&due=soon'))).toEqual([
      selling.number,
    ]);

    // Lent keeps to loans, asked by its kind or by none (CS2a).
    for (const query of ['', '?kind=loan']) {
      const lent = await list(w, query);
      expect(numbers(lent)).toEqual([loan.number]);
      expect(lent.counts).toMatchObject({ all: 1, lent: 1, late: 0 });
      expect(lent.entries[0]).toMatchObject({
        kind: 'loan',
        sentOn: w.today,
        quantities: [
          expect.objectContaining({ handedOver: '2.0000', sold: '0.0000' }),
        ],
      });
    }
    await w.org.agent.get('/v1/lent-records?kind=store').expect(400);

    // Its export, its own columns and file: no why, the day sent, the
    // next report due, what was sent, sold and back.
    const csv = await w.org.agent
      .get('/v1/lent-records/export?kind=consignment&due=soon')
      .expect(200);
    expect(csv.headers['content-disposition']).toContain('consignment-records');
    const lines = csv.text.trim().split(/\r?\n/);
    expect(lines).toHaveLength(2);
    for (const header of [
      'Sent on',
      'Next report due',
      'Sent',
      'Sold',
      'Back',
      'Still with them',
    ]) {
      expect(lines[0]).toContain(header);
    }
    expect(lines[0]).not.toContain('Why');
    expect(lines[0]).not.toContain('Expected back');
    expect(lines[1]).toContain(selling.number);
    expect(lines[1]).toContain('Partly back');
    expect(lines[1]).toContain(`${w.today},${dayFrom(w.today, 5)}`);
    expect(lines[1]).toContain(',10,10,6,1,3,');
    // Lent reads On consignment for this kind.
    const lateLine = (
      await w.org.agent
        .get('/v1/lent-records/export?kind=consignment&due=late')
        .expect(200)
    ).text
      .trim()
      .split(/\r?\n/)[1];
    expect(lateLine).toContain(`${late.number},On consignment,`);
  });

  it('sorts by the day sent either way, a page at a time, those not handed over after, and refuses another order’s cursor (CE12)', async () => {
    const w = await world();
    const first = await handedOver(w, [{ variantId: w.soap, quantity: '1' }]);
    const second = await handedOver(w, [{ variantId: w.soap, quantity: '1' }]);
    const third = await handedOver(w, [{ variantId: w.soap, quantity: '1' }]);
    const waiting = await raised(w, [{ variantId: w.soap, quantity: '1' }]);
    // Sent 30, 20 and 10 days ago, the oldest raised first.
    for (const [record, days] of [
      [first, 30],
      [second, 20],
      [third, 10],
    ] as const) {
      await db
        .update(lentRecords)
        .set({ handedOverAt: new Date(Date.now() - days * 86_400_000) })
        .where(eq(lentRecords.id, record.id));
    }

    const pages = async (sort: string) => {
      const one = await list(w, `?kind=consignment&sort=${sort}&limit=2`);
      expect(one.nextCursor).not.toBeNull();
      const two = await list(
        w,
        `?kind=consignment&sort=${sort}&limit=2&cursor=${encodeURIComponent(one.nextCursor!)}`,
      );
      expect(two.nextCursor).toBeNull();
      return [numbers(one), numbers(two)];
    };
    expect(await pages('sentOn')).toEqual([
      [first.number, second.number],
      [third.number, waiting.number],
    ]);
    expect(await pages('-sentOn')).toEqual([
      [third.number, second.number],
      [first.number, waiting.number],
    ]);

    const late = await list(w, '?kind=consignment&limit=2');
    await w.org.agent
      .get(
        `/v1/lent-records?kind=consignment&sort=sentOn&cursor=${encodeURIComponent(late.nextCursor!)}`,
      )
      .expect(400);
    await w.org.agent.get('/v1/lent-records?sort=raised').expect(400);
  });

  it('finds a record by the holder’s reference, for both kinds, each on its own tab (#873’s 16)', async () => {
    const w = await world();
    const loan = await raised(
      w,
      [{ variantId: w.soap, quantity: '1' }],
      'loan',
      {
        theirReference: 'REP-4471',
      },
    );
    const consigned = await raised(
      w,
      [{ variantId: w.soap, quantity: '1' }],
      'consignment',
      { theirReference: 'ACME-PO-88' },
    );
    await raised(w, [{ variantId: w.soap, quantity: '1' }], 'loan');

    expect(numbers(await list(w, '?search=REP-4471'))).toEqual([loan.number]);
    expect((await list(w, '?search=REP-4471')).counts).toMatchObject({
      all: 1,
    });
    expect(
      numbers(await list(w, '?kind=consignment&search=ACME-PO-88')),
    ).toEqual([consigned.number]);
    expect(numbers(await list(w, '?search=ACME-PO-88'))).toEqual([]);
    expect(numbers(await list(w, '?kind=consignment&search=REP-4471'))).toEqual(
      [],
    );
  });

  it('counts the open records each tab holds in one read, closed and cancelled left out (#873’s 17)', async () => {
    const w = await world();
    const counts = async () =>
      body<{ lent: number; consignment: number; borrowed: number }>(
        await w.org.agent.get('/v1/lent-records/tab-counts').expect(200),
      );
    expect(await counts()).toEqual({ lent: 0, consignment: 0, borrowed: 0 });

    await raised(w, [{ variantId: w.soap, quantity: '1' }], 'loan');
    await handedOver(w, [{ variantId: w.soap, quantity: '1' }], 'loan');
    const cancelled = await raised(
      w,
      [{ variantId: w.soap, quantity: '1' }],
      'loan',
    );
    await w.org.agent
      .post(`/v1/lent-records/${cancelled.id}/cancel`)
      .expect(204);
    await handedOver(w, [{ variantId: w.soap, quantity: '2' }]);
    const sold = await handedOver(w, [{ variantId: w.soap, quantity: '1' }]);
    // Reported whole, so it closes itself.
    await reported(w, sold, '1');
    await w.org.agent
      .post('/v1/borrowed-records')
      .send({
        partnerId: w.acme,
        purpose: 'to_use',
        giveBackBy: dayFrom(w.today, 10),
        lines: [{ variantId: w.soap, quantity: '1', locationId: w.main }],
      })
      .expect(201);

    expect(await counts()).toEqual({ lent: 2, consignment: 1, borrowed: 1 });

    const beta = await registerOrganization(app, 'beta');
    expect(
      body(await beta.agent.get('/v1/lent-records/tab-counts').expect(200)),
    ).toEqual({ lent: 0, consignment: 0, borrowed: 0 });
  });

  it('reads each line’s Sold and the sales reported with their invoices, a voided one kept with who, when and why; a lot flagged by the store’s minimum days left, a loan’s by its day (R9, CS3a, CS9a)', async () => {
    const w = await world();
    const record = await handedOver(w, [
      { variantId: w.soap, quantity: '10' },
      { variantId: w.bottle, quantity: '4' },
    ]);
    const loan = await handedOver(
      w,
      [{ variantId: w.bottle, quantity: '2' }],
      'loan',
    );
    const soon = (r: Read) =>
      r.lines.find((line) => line.sku === 'BOTTLE')!.lots[0];

    // The store asks no minimum: SOON, 20 days left, flagged on neither.
    expect((await read(w, record.id)).minDaysLeft).toBeNull();
    expect(soon(await read(w, record.id))).toMatchObject({
      lotCode: 'SOON',
      expiresBeforeDue: false,
    });

    // It asks 30: SOON is flagged on the consignment record, while the
    // loan, due back in 10 days, holds it to its day still.
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ minDaysLeft: 30 })
      .expect(204);
    expect((await read(w, record.id)).minDaysLeft).toBe(30);
    expect(soon(await read(w, record.id)).expiresBeforeDue).toBe(true);
    const lent = await read(w, loan.id);
    expect(lent.minDaysLeft).toBeNull();
    expect(lent.sales).toEqual([]);
    expect(soon(lent).expiresBeforeDue).toBe(false);

    const kept = await reported(w, record, '6', { reportNumber: 'ACME-11' });
    const undone = await reported(w, record, '2');
    await w.org.agent.delete(`/v1/invoices/${undone.invoiceId}`).expect(204);
    await w.org.agent
      .post(`/v1/orders/${undone.orderId}/shipments/${undone.shipmentId}/void`)
      .send({ reason: 'The store counted wrong' })
      .expect(204);

    const after = await read(w, record.id);
    const soap = after.lines.find((line) => line.sku === 'SOAP')!;
    expect(soap).toMatchObject({ sold: '6.0000', stillWithThem: '4.0000' });
    expect(soap.lots).toEqual([
      expect.objectContaining({
        lotCode: null,
        sold: '6.0000',
        stillWithThem: '4.0000',
      }),
    ]);
    expect(after.lines.find((line) => line.sku === 'BOTTLE')!.sold).toBe(
      '0.0000',
    );
    expect(after.sales).toEqual([
      expect.objectContaining({
        orderId: undone.orderId,
        orderNumber: undone.orderNumber,
        reportNumber: null,
        soldThrough: w.today,
        quantities: [{ unitOfMeasure: 'each', quantity: '2.0000' }],
        invoice: null,
        voidedAt: expect.any(String) as string,
        voidedByName: expect.any(String) as string,
        voidReason: 'The store counted wrong',
      }),
      expect.objectContaining({
        orderId: kept.orderId,
        orderNumber: kept.orderNumber,
        reportNumber: 'ACME-11',
        quantities: [{ unitOfMeasure: 'each', quantity: '6.0000' }],
        invoice: { id: kept.invoiceId, number: null, status: 'draft' },
        voidedAt: null,
        voidedByName: null,
        voidReason: null,
      }),
    ]);
    // One member reported both and voided the one.
    expect(after.sales[0].reportedByName).toBe(after.sales[1].reportedByName);
    expect(after.sales[0].voidedByName).toBe(after.sales[1].reportedByName);
  });

  it('names the record a sale was reported from on the sale’s read, and the lookup says a record’s kind (R9)', async () => {
    const w = await world();
    const record = await handedOver(w, [{ variantId: w.soap, quantity: '4' }]);
    const loan = await raised(
      w,
      [{ variantId: w.soap, quantity: '1' }],
      'loan',
    );
    const sale = await reported(w, record, '1');

    const order = body<{
      reportedFrom: {
        lentRecordId: string;
        number: string;
        kind: string;
      } | null;
    }>(await w.org.agent.get(`/v1/orders/${sale.orderId}`).expect(200));
    expect(order.reportedFrom).toEqual({
      lentRecordId: record.id,
      number: record.number,
      kind: 'consignment',
    });

    const other = body<{ order: { id: string } }>(
      await w.org.agent
        .post('/v1/orders')
        .send({
          direction: 'sale',
          partnerId: w.acme,
          lines: [{ variantId: w.soap, quantityOrdered: '1' }],
        })
        .expect(201),
    ).order;
    expect(
      body<{ reportedFrom: unknown }>(
        await w.org.agent.get(`/v1/orders/${other.id}`).expect(200),
      ).reportedFrom,
    ).toBeNull();

    const found = async (q: string) =>
      body<{
        groups: {
          kind: string;
          results: { id: string; close: boolean; lentKind: string | null }[];
        }[];
      }>(await w.org.agent.get(`/v1/lookup?q=${q}`).expect(200))
        .groups.find((group) => group.kind === 'lentRecord')
        ?.results.filter((result) => !result.close);
    expect(await found(record.number)).toEqual([
      expect.objectContaining({ id: record.id, lentKind: 'consignment' }),
    ]);
    expect(await found(loan.number)).toEqual([
      expect.objectContaining({ id: loan.id, lentKind: 'loan' }),
    ]);
  });

  it('splits the not-usable line by the records: a loan and a consignment record holding the same lot at one store each read as their own part, to the unit, after a hand-over, a report, its void, a take-back and a close; Reorder names each apart (CS6a)', async () => {
    const w = await world();
    await point(w.org.agent, w.bottle, '10');

    /** BOTTLE's parts as Stock's row, Where it stands and Reorder read them. */
    async function parts() {
      const row = body<{
        entries: {
          variantId: string;
          notUsable: string;
          lent: string;
          consignment: string;
        }[];
      }>(await w.org.agent.get('/v1/stock/by-code').expect(200)).entries.find(
        (entry) => entry.variantId === w.bottle,
      )!;
      const reorder = body<{ lent: string; consignment: string }>(
        await w.org.agent
          .get(`/v1/stock/reorder-points/${w.bottle}`)
          .expect(200),
      );
      return {
        notUsable: row.notUsable,
        lent: row.lent,
        consignment: row.consignment,
        reorder: { lent: reorder.lent, consignment: reorder.consignment },
      };
    }

    const of = (lent: string, consignment: string) => ({
      notUsable: `${Number(lent) + Number(consignment)}.0000`,
      lent: `${lent}.0000`,
      consignment: `${consignment}.0000`,
      reorder: { lent: `${lent}.0000`, consignment: `${consignment}.0000` },
    });

    // A loan of 2 and a consignment record of 4, both of lot SOON, at
    // Acme's one place.
    await handedOver(w, [{ variantId: w.bottle, quantity: '2' }], 'loan');
    expect(await parts()).toEqual(of('2', '0'));
    const record = await handedOver(w, [
      { variantId: w.bottle, quantity: '4' },
    ]);
    expect(await parts()).toEqual(of('2', '4'));

    // 3 reported sold leave the store: on consignment falls, lent stays.
    const sale = await reported(w, record, '3');
    expect(await parts()).toEqual(of('2', '1'));

    // The report undone, its draft invoice deleted first: back to 4.
    await w.org.agent.delete(`/v1/invoices/${sale.invoiceId}`).expect(204);
    await w.org.agent
      .post(`/v1/orders/${sale.orderId}/shipments/${sale.shipmentId}/void`)
      .send({ reason: 'The store counted wrong' })
      .expect(204);
    expect(await parts()).toEqual(of('2', '4'));

    // 1 taken back onto Main, then 1 closed as lost, each of lot SOON.
    const { lotId } = (await read(w, record.id)).lines[0].lots[0];
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/take-back`)
      .send({
        piles: [
          {
            lineId: record.lines[0].id,
            lotId,
            quantity: '1',
            condition: 'good',
            toLocationId: w.main,
          },
        ],
      })
      .expect(204);
    expect(await parts()).toEqual(of('2', '3'));
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/close`)
      .send({
        piles: [
          {
            lineId: record.lines[0].id,
            lotId,
            quantity: '1',
            outcome: 'lost',
            note: 'Broken on the store’s shelf',
          },
        ],
      })
      .expect(204);
    expect(await parts()).toEqual(of('2', '2'));
  });

  it('reads each code’s part on consignment from its own records alone: a loan and a consignment record on another code change neither part, and after saves of both kinds on both codes the kept facts equal a fresh fill (#874)', async () => {
    const w = await world();
    const organizationId = w.org.organizationId;
    const { rows } = await db.execute<{ id: string; product_id: string }>(
      sql`select id, product_id from product_variants
        where id in (${w.soap}::uuid, ${w.bottle}::uuid)`,
    );
    const productOf = new Map(rows.map((row) => [row.id, row.product_id]));

    /**
     * Each code's parts, as Stock's list reads them for both codes in one
     * read, and as Where it stands reads each code alone: the two must
     * agree, since each reads only its own codes' records.
     */
    async function parts() {
      const listed = body<{
        entries: { variantId: string; lent: string; consignment: string }[];
      }>(await w.org.agent.get('/v1/stock/by-code').expect(200)).entries;
      const each = async (variantId: string) => {
        const row = listed.find((entry) => entry.variantId === variantId)!;
        const alone = body<{
          codes: { variantId: string; lent: string; consignment: string }[];
        }>(
          await w.org.agent
            .get(`/v1/products/${productOf.get(variantId)}/stock`)
            .expect(200),
        ).codes.find((code) => code.variantId === variantId)!;
        expect({ lent: alone.lent, consignment: alone.consignment }).toEqual({
          lent: row.lent,
          consignment: row.consignment,
        });
        return `${Number(row.lent)} lent, ${Number(row.consignment)} on consignment`;
      };
      return { bottle: await each(w.bottle), soap: await each(w.soap) };
    }

    // BOTTLE at Acme: a loan of 2 and a consignment record of 3.
    await handedOver(w, [{ variantId: w.bottle, quantity: '2' }], 'loan');
    await handedOver(w, [{ variantId: w.bottle, quantity: '3' }]);
    expect(await parts()).toEqual({
      bottle: '2 lent, 3 on consignment',
      soap: '0 lent, 0 on consignment',
    });

    // SOAP at the same store, both kinds, then 2 of it reported sold:
    // BOTTLE's parts do not move.
    await handedOver(w, [{ variantId: w.soap, quantity: '4' }], 'loan');
    const soap = await handedOver(w, [{ variantId: w.soap, quantity: '5' }]);
    expect(await parts()).toEqual({
      bottle: '2 lent, 3 on consignment',
      soap: '4 lent, 5 on consignment',
    });
    await reported(w, soap, '2');
    expect(await parts()).toEqual({
      bottle: '2 lent, 3 on consignment',
      soap: '4 lent, 3 on consignment',
    });

    // Every save kept its own codes; a fill from scratch writes the same.
    const kept = await expectFactsKept(db, organizationId);
    expect(kept.kept).toHaveLength(2);
    expect(await fillOrganization(db, organizationId)).toEqual({
      filled: true,
      codes: 2,
    });
    const filled = await keptAndWorkedOut(db, organizationId);
    expect(filled.kept).toEqual(kept.kept);
    expect(filled.keptPools).toEqual(kept.keptPools);
  });

  it('words a hand-over to a store On consignment in Movements and its export, from the record’s kind, a loan’s Lent; a reported sale’s shipment names its record beside the sale (CS4a, R11)', async () => {
    const w = await world();
    await handedOver(w, [{ variantId: w.soap, quantity: '2' }], 'loan');
    const record = await handedOver(w, [{ variantId: w.soap, quantity: '5' }]);
    const sale = await reported(w, record, '3');

    const entries = body<{
      entries: {
        reason: string;
        reasonDetail: string | null;
        document: {
          kind: string;
          number: string | null;
          lentKind: string | null;
          reportedFrom: {
            lentRecordId: string;
            number: string;
            kind: string;
          } | null;
        } | null;
      }[];
    }>(
      await w.org.agent
        .get(`/v1/stock/movements?variantId=${w.soap}`)
        .expect(200),
    ).entries;
    const handOvers = entries
      .filter((entry) => entry.document?.kind === 'lentRecord')
      .map((entry) => [entry.reasonDetail, entry.document?.lentKind]);
    expect(handOvers).toEqual(
      expect.arrayContaining([
        ['on_consignment', 'consignment'],
        ['lent', 'loan'],
      ]),
    );
    expect(handOvers).toHaveLength(2);
    const shipped = entries.find((entry) => entry.reason === 'shipment');
    expect(shipped?.document).toEqual({
      kind: 'order',
      id: sale.orderId,
      number: sale.orderNumber,
      lentKind: null,
      reportedFrom: {
        lentRecordId: record.id,
        number: record.number,
        kind: 'consignment',
      },
    });

    const csv = (
      await w.org.agent
        .get(`/v1/stock/movements/export?variantId=${w.soap}`)
        .expect(200)
    ).text;
    expect(csv).toContain('on consignment');
    expect(csv).toContain(`${sale.orderNumber} · ${record.number}`);
  });

  it('names each record on a pile at the store by its kind, a loan’s and a consignment record’s, on Stock’s opened code, the Lot view and a lot’s trace, which then names the store as receiving what it reported sold (R11)', async () => {
    const w = await world();
    const loan = await handedOver(
      w,
      [{ variantId: w.bottle, quantity: '2' }],
      'loan',
    );
    const record = await handedOver(w, [
      { variantId: w.bottle, quantity: '4' },
    ]);
    const kinds = (lentOn: { number: string; kind: string }[]) =>
      lentOn.map((on) => [on.number, on.kind]);
    const both = [
      [loan.number, 'loan'],
      [record.number, 'consignment'],
    ];

    type Pile = {
      locationId: string;
      lotId: string | null;
      lentOn: { number: string; kind: string }[];
    };
    const places = body<{ places: { locationId: string; lots: Pile[] }[] }>(
      await w.org.agent.get(`/v1/stock/by-code/${w.bottle}/places`).expect(200),
    ).places;
    const atStore = places.find((place) => place.lots[0].lentOn.length > 0)!;
    expect(kinds(atStore.lots[0].lentOn)).toEqual(expect.arrayContaining(both));

    const byLot = body<{ entries: Pile[] }>(
      await w.org.agent.get('/v1/stock/by-lot').expect(200),
    ).entries.find((pile) => pile.locationId === atStore.locationId)!;
    expect(kinds(byLot.lentOn)).toEqual(expect.arrayContaining(both));

    const trace = body<{
      balances: { lentOn: { number: string; kind: string }[] }[];
      recipients: unknown[];
    }>(
      await w.org.agent.get(`/v1/stock/lots/${byLot.lotId}/trace`).expect(200),
    );
    expect(kinds(trace.balances.flatMap((place) => place.lentOn))).toEqual(
      expect.arrayContaining(both),
    );
    expect(trace.recipients).toEqual([]);

    // Then sold to it: the store received what it reported, through the
    // sale, and the rest is still at its place (R11).
    const sale = await reported(w, record, '3');
    const sold = body<{
      balances: { locationId: string; quantity: string }[];
      recipients: {
        partnerId: string | null;
        partnerName: string | null;
        orderId: string | null;
        shipped: string;
      }[];
    }>(
      await w.org.agent.get(`/v1/stock/lots/${byLot.lotId}/trace`).expect(200),
    );
    expect(
      sold.recipients.map((row) => [
        row.partnerId,
        row.partnerName,
        row.orderId,
        row.shipped,
      ]),
    ).toEqual([[w.acme, 'Acme Retail', sale.orderId, '3.0000']]);
    expect(
      sold.balances.find((place) => place.locationId === atStore.locationId)
        ?.quantity,
    ).toBe('3.0000');
  });

  it('gives every record the figures its own page gives, a return to the store among them: the list, its export, the value on consignment, Stock’s pile line and a lot’s trace (CE6; review 1)', async () => {
    const w = await world();
    // Sold, then part of the sale returned to the store on the record
    // (CE6), each line: SOAP without lots, BOTTLE in lot SOON.
    const returned = await handedOver(w, [
      { variantId: w.soap, quantity: '8' },
      { variantId: w.bottle, quantity: '4' },
    ]);
    const sale = body<{ reportedSale: Reported }>(
      await w.org.agent
        .post(`/v1/lent-records/${returned.id}/report-sold`)
        .send({
          soldThrough: w.today,
          lines: returned.lines.map((line) => ({
            lineId: line.id,
            quantity: line.sku === 'SOAP' ? '6' : '3',
            unitPrice: '5.50',
            currency: 'CAD',
          })),
        })
        .expect(201),
    ).reportedSale;
    const saleLines = await db
      .select({ id: orderLines.id, variantId: orderLines.variantId })
      .from(orderLines)
      .where(eq(orderLines.orderId, sale.orderId));
    const soon = returned.lines.find((line) => line.sku === 'BOTTLE')!.lots[0]
      .lotId!;
    await w.org.agent
      .post(`/v1/orders/${sale.orderId}/returns`)
      .send({
        reason: 'Customer changed their mind',
        lentRecordId: returned.id,
        lines: saleLines.map((line) =>
          line.variantId === w.soap
            ? { lineId: line.id, quantity: '2' }
            : { lineId: line.id, lots: [{ lotId: soon, quantity: '1' }] },
        ),
      })
      .expect(201);
    const plain = await handedOver(w, [{ variantId: w.soap, quantity: '3' }]);
    const loan = await handedOver(
      w,
      [{ variantId: w.bottle, quantity: '1' }],
      'loan',
    );

    const sum = (values: string[]) =>
      values.reduce((total, value) => total + Number(value), 0);
    const csvOf = async (kind: string) => {
      const [head, ...rows] = (
        await w.org.agent
          .get(`/v1/lent-records/export?kind=${kind}`)
          .expect(200)
      ).text
        .trim()
        .split(/\r?\n/)
        .map((line) => line.split(','));
      return rows.map((row) =>
        Object.fromEntries(head.map((name, at) => [name, row[at]])),
      );
    };
    // A lot's value as the books hold it, its pool's unit cost.
    const unitCost = async (variantId: string, lotId: string | null) => {
      const [pool] = await db
        .select({
          quantity: valuationPools.quantity,
          value: valuationPools.value,
        })
        .from(valuationPools)
        .where(
          and(
            eq(valuationPools.organizationId, w.org.organizationId),
            eq(valuationPools.variantId, variantId),
            lotId === null
              ? sql`${valuationPools.lotId} is null`
              : eq(valuationPools.lotId, lotId),
          ),
        );
      return Number(pool.value) / Number(pool.quantity);
    };
    const variantOf = { SOAP: w.soap, BOTTLE: w.bottle } as Record<
      string,
      string
    >;
    type Pile = {
      lots: {
        lotId: string | null;
        lentOn: { number: string; quantity: string }[];
      }[];
    };
    const pilesOn = async (variantId: string, number: string) =>
      body<{ places: Pile[] }>(
        await w.org.agent
          .get(`/v1/stock/by-code/${variantId}/places`)
          .expect(200),
      ).places.flatMap((place) =>
        place.lots.flatMap((lot) =>
          lot.lentOn
            .filter((on) => on.number === number)
            .map((on) => [lot.lotId, on.quantity]),
        ),
      );
    const traced = body<{
      balances: { lentOn: { number: string; quantity: string }[] }[];
    }>(await w.org.agent.get(`/v1/stock/lots/${soon}/trace`).expect(200));

    let consignmentValue = 0;
    for (const record of [returned, plain, loan]) {
      const page = await read(w, record.id);
      const sold = sum(page.lines.map((line) => line.sold));
      const still = sum(page.lines.map((line) => line.stillWithThem));

      const entry = (await list(w, `?kind=${record.kind}`)).entries.find(
        (one) => one.number === record.number,
      )!;
      expect([
        sum(entry.quantities.map((each) => each.sold)),
        sum(entry.quantities.map((each) => each.stillWithThem)),
      ]).toEqual([sold, still]);

      const rows = (await csvOf(record.kind)).filter(
        (row) => row.Number === record.number,
      );
      expect([
        sum(rows.map((row) => row.Sold ?? '0')),
        sum(rows.map((row) => row['Still with them'])),
      ]).toEqual([sold, still]);

      let value = 0;
      for (const line of page.lines) {
        for (const lot of line.lots) {
          value +=
            Number(lot.stillWithThem) *
            (await unitCost(variantOf[line.sku], lot.lotId));
          // Stock's pile line at the store, by code: this record's part.
          const piles = await pilesOn(variantOf[line.sku], record.number);
          expect(
            sum(
              piles
                .filter(([lotId]) => lotId === lot.lotId)
                .map(([, quantity]) => quantity as string),
            ),
          ).toBe(Number(lot.stillWithThem));
          if (lot.lotId === soon) {
            expect(
              sum(
                traced.balances
                  .flatMap((place) => place.lentOn)
                  .filter((on) => on.number === record.number)
                  .map((on) => on.quantity),
              ),
            ).toBe(Number(lot.stillWithThem));
          }
        }
      }
      expect(page.valueLent?.amount).toBe(value.toFixed(2));
      if (record.kind === 'consignment') consignmentValue += value;
    }
    expect((await list(w, '?kind=consignment')).valueLent?.amount).toBe(
      consignmentValue.toFixed(2),
    );
    // The returned record: 2 of 6 SOAP and 1 of 3 BOTTLE back with the
    // store, so 4 and 2 with it.
    expect(
      (await read(w, returned.id)).lines.map((line) => line.stillWithThem),
    ).toEqual(['4.0000', '2.0000']);
  });

  it('says a record’s kind in Recently opened, a consignment record’s and a loan’s; other kinds none (R11)', async () => {
    const w = await world();
    const loan = await raised(
      w,
      [{ variantId: w.soap, quantity: '1' }],
      'loan',
    );
    const record = await raised(w, [{ variantId: w.soap, quantity: '1' }]);
    for (const opened of [loan, record]) {
      await w.org.agent
        .post('/v1/recent')
        .send({ kind: 'lentRecord', id: opened.id })
        .expect(204);
    }
    await w.org.agent
      .post('/v1/recent')
      .send({ kind: 'partner', id: w.acme })
      .expect(204);

    const recent = body<{
      recent: { kind: string; title: string | null; lentKind: string | null }[];
    }>(await w.org.agent.get('/v1/recent').expect(200)).recent;
    expect(
      recent.map((entry) => [entry.kind, entry.title, entry.lentKind]),
    ).toEqual([
      ['partner', 'Acme Retail', null],
      ['lentRecord', record.number, 'consignment'],
      ['lentRecord', loan.number, 'loan'],
    ]);
  });

  it('refuses to retire a store holding goods on consignment and on a loan, naming each record by its kind; a record reported sold whole is named no more (R11)', async () => {
    const w = await world();
    const loan = await handedOver(
      w,
      [{ variantId: w.soap, quantity: '2' }],
      'loan',
    );
    const record = await handedOver(w, [{ variantId: w.soap, quantity: '5' }]);
    const retire = async () =>
      body<{ message: string }>(
        await w.org.agent
          .patch(`/v1/partners/${w.acme}`)
          .send({ isActive: false })
          .expect(409),
      ).message;

    expect(await retire()).toBe(
      said('en', 'partners.retireGoodsOut', {
        name: 'Acme Retail',
        lent: 'some',
        lentRecords: loan.number,
        consigned: 'some',
        consignmentRecords: record.number,
        borrowed: 'none',
      }),
    );
    expect(await retire()).toContain(
      `still holds goods on consignment on ${record.number}: report them sold`,
    );

    await reported(w, record, '5');
    expect(await retire()).toBe(
      said('en', 'partners.retireGoodsOut', {
        name: 'Acme Retail',
        lent: 'some',
        lentRecords: loan.number,
        consigned: 'none',
        borrowed: 'none',
      }),
    );
  });
});
