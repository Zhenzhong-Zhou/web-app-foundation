import type { INestApplication } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  lentRecords,
  lentRecordSales,
  stockLevels,
  valuationPools,
} from '../src/database/schema';
import { calendarDay } from '../src/i18n/translate';
import { holdersApart } from '../src/modules/loans/holders-apart';
import { LateNoticesService } from '../src/modules/loans/late-notices.service';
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
import { said } from './utils/said';
import { buy, cad, expectBooksToReconcile } from './utils/valuation';

/** The day `days` after a YYYY-MM-DD day, before it when negative. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Noon in Vancouver on a day, as the hourly check would run then. */
function noonOn(day: string): Date {
  return new Date(`${day}T20:00:00Z`);
}

function message(res: { body: unknown }): string {
  return body<{ message: string }>(res).message;
}

interface Record {
  id: string;
  number: string;
  kind: string;
  status: string;
  expectedBack: string;
  daysLate: number | null;
  lines: {
    id: string;
    quantity: string;
    back: string;
    closed: string;
    stillWithThem: string;
  }[];
  dayMoves: {
    fromDay: string;
    toDay: string;
    reason: string | null;
    sale: { orderId: string; orderNumber: string } | null;
  }[];
}

interface Reported {
  orderId: string;
  orderNumber: string;
  shipmentId: string;
  invoiceId: string | null;
  recordClosed: boolean;
}

interface Warning {
  lotCode: string;
}

/**
 * A consignment record taken back, closed and late (ADR-099, amended, R7,
 * R8; CE2, CS3a): Take back and Close what will not come back are the lent
 * record's, held to what is still with the store, what it reported sold
 * counted, and the record closes itself at none. Its day is the next
 * report's, late the day after it by the lent record's rule; Move the day
 * moves it with why, and warns of no lot, since the day is a report's.
 */
describe('Consignment records: taken back, closed and late (e2e)', () => {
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
   * the base currency; Vancouver's days. SOAP, an item without lots, 10
   * bought at 5.00 and 10 at 6.00 onto Main; BOTTLE, by lot, 4 of lot SOON,
   * which expires in 20 days.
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
    const bottle = await item(org.agent, 'BOTTLE', true);
    await receive(org.agent, bottle, main, '4', {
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
  ): Promise<Record> {
    return body<{ lentRecord: Record }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          kind,
          partnerId: w.acme,
          ...(kind === 'loan' ? { purpose: 'show' } : {}),
          expectedBack: dayFrom(w.today, 10),
          lines,
        })
        .expect(201),
    ).lentRecord;
  }

  /** Raised, then handed over from Main as Hand over proposes. */
  async function handedOver(
    w: World,
    lines: { variantId: string; quantity: string }[],
    kind: 'consignment' | 'loan' = 'consignment',
  ): Promise<Record> {
    const record = await raised(w, lines, kind);
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    return read(w, record.id);
  }

  async function read(w: World, id: string): Promise<Record> {
    return body<{ lentRecord: Record }>(
      await w.org.agent.get(`/v1/lent-records/${id}`).expect(200),
    ).lentRecord;
  }

  /** The day as the clock would leave it, a day passing. */
  async function setDay(id: string, day: string) {
    await db
      .update(lentRecords)
      .set({ expectedBack: day })
      .where(eq(lentRecords.id, id));
  }

  function takeBack(w: World, record: Record, quantity: string) {
    return w.org.agent.post(`/v1/lent-records/${record.id}/take-back`).send({
      piles: [
        {
          lineId: record.lines[0].id,
          quantity,
          condition: 'good',
          toLocationId: w.main,
        },
      ],
    });
  }

  function close(w: World, record: Record, quantity: string) {
    return w.org.agent.post(`/v1/lent-records/${record.id}/close`).send({
      piles: [
        {
          lineId: record.lines[0].id,
          quantity,
          outcome: 'lost',
          note: 'Broken on the store’s shelf',
        },
      ],
    });
  }

  function moveDay(w: World, id: string, expectedBack: string) {
    return w.org.agent
      .post(`/v1/lent-records/${id}/move-day`)
      .send({ expectedBack, reason: 'The store reports at month end' });
  }

  /** Report sold of SOAP at 5.50, the next report due where one is sent. */
  function report(
    w: World,
    record: Record,
    quantity: string,
    expectedBack?: string,
  ) {
    return w.org.agent.post(`/v1/lent-records/${record.id}/report-sold`).send({
      soldThrough: w.today,
      lines: [
        {
          lineId: record.lines[0].id,
          quantity,
          unitPrice: '5.50',
          currency: 'CAD',
        },
      ],
      ...(expectedBack ? { expectedBack } : {}),
    });
  }

  async function warnings(w: World, id: string, expectedBack: string) {
    return body<{ moveDay: { warnings: Warning[] } }>(
      await w.org.agent
        .get(`/v1/lent-records/${id}/move-day`)
        .query({ expectedBack })
        .expect(200),
    ).moveDay.warnings;
  }

  /** Units and value of the organization's stock, to the cent. */
  async function books(w: World) {
    const [row] = await db
      .select({
        units: sql<string>`coalesce(sum(quantity), 0)::text`,
        value: sql<string>`coalesce(sum(value), 0)::numeric(18, 2)::text`,
      })
      .from(valuationPools)
      .where(
        and(
          eq(valuationPools.organizationId, w.org.organizationId),
          eq(valuationPools.variantId, w.soap),
        ),
      );
    return [row.units, row.value];
  }

  /** What the store's place holds of SOAP. */
  async function atStore(w: World) {
    const place = await holderPlaceOf(app, w.org, w.acme);
    const [row] = await db
      .select({ quantity: sql<string>`coalesce(sum(quantity), 0)::text` })
      .from(stockLevels)
      .where(
        and(
          eq(stockLevels.locationId, place),
          eq(stockLevels.variantId, w.soap),
        ),
      );
    return row.quantity;
  }

  it('closes itself at 10 handed over, 6 sold, 3 back and 1 lost; a take-back or a close of more than is still with the store is refused, saying how many, what it sold counted (R7)', async () => {
    const w = await world();
    const record = await handedOver(w, [{ variantId: w.soap, quantity: '10' }]);
    expect(await books(w)).toEqual(['20.0000', '110.00']);
    expect(await atStore(w)).toBe('10.0000');

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/report-sold`)
      .send({
        soldThrough: w.today,
        lines: [
          {
            lineId: record.lines[0].id,
            quantity: '6',
            unitPrice: '5.50',
            currency: 'CAD',
          },
        ],
      })
      .expect(201);
    expect(await books(w)).toEqual(['14.0000', '77.00']);

    // 4 are still with the store, not the 10 handed over.
    const tooMany = await takeBack(w, record, '5').expect(409);
    expect(message(tooMany)).toBe(
      said('en', 'loans.takeBack.moreThanWithThem', {
        count: '4',
        sku: 'SOAP',
        lot: '',
        tracked: 'no',
      }),
    );
    await takeBack(w, record, '3').expect(204);
    expect((await read(w, record.id)).status).toBe('lent');

    // 1 is still with the store, not the 10 handed over less the 3 back.
    const closeTooMany = await close(w, record, '2').expect(409);
    expect(message(closeTooMany)).toBe(
      said('en', 'loans.close.moreThanWithThem', {
        count: '1',
        sku: 'SOAP',
        lot: '',
        tracked: 'no',
      }),
    );
    await close(w, record, '1').expect(204);

    const closed = await read(w, record.id);
    expect(closed.status).toBe('closed');
    expect(closed.lines[0]).toMatchObject({
      quantity: '10.0000',
      back: '3.0000',
      closed: '1.0000',
      stillWithThem: '0.0000',
    });
    // The 3 back on Main moved no value; the 1 lost left at the pool's
    // average, 5.50.
    expect(await books(w)).toEqual(['13.0000', '71.50']);
    expect(await atStore(w)).toBe('0.0000');
    expect((await db.execute(holdersApart(w.org.organizationId))).rows).toEqual(
      [],
    );

    // Closed, nothing more is taken back or closed.
    const ended = await takeBack(w, record, '1').expect(409);
    expect(message(ended)).toBe(
      said('en', 'loans.takeBack.notLent', {
        number: record.number,
        status: 'closed',
      }),
    );
  });

  it('is late the day after its next report due, never on it, nor while to hand over; Move the day moves it with why and clears it, warning of no lot that expires before the new day, where a loan’s warns; its refusals say the next report (R8, CE2, CS3a)', async () => {
    const w = await world();
    const record = await handedOver(w, [
      { variantId: w.bottle, quantity: '2' },
    ]);
    expect(record.kind).toBe('consignment');

    await setDay(record.id, w.today);
    expect(await read(w, record.id)).toMatchObject({
      status: 'lent',
      daysLate: null,
    });
    await setDay(record.id, dayFrom(w.today, -1));
    expect((await read(w, record.id)).daysLate).toBe(1);

    // One to hand over is never late, its day past or not.
    const toHandOver = await raised(w, [{ variantId: w.soap, quantity: '1' }]);
    await setDay(toHandOver.id, dayFrom(w.today, -3));
    expect((await read(w, toHandOver.id)).daysLate).toBeNull();

    // SOON expires in 20 days. A loan of the same lot is warned of it at a
    // new day in 30; the consignment record never is.
    const loan = await handedOver(
      w,
      [{ variantId: w.bottle, quantity: '2' }],
      'loan',
    );
    const newDay = dayFrom(w.today, 30);
    expect(
      (await warnings(w, loan.id, newDay)).map((one) => one.lotCode),
    ).toEqual(['SOON']);
    expect(await warnings(w, record.id, newDay)).toEqual([]);

    await moveDay(w, record.id, newDay).expect(204);
    const moved = await read(w, record.id);
    expect(moved).toMatchObject({ expectedBack: newDay, daysLate: null });
    expect(
      moved.dayMoves.map((move) => [move.fromDay, move.toDay, move.reason]),
    ).toEqual([
      [dayFrom(w.today, -1), newDay, 'The store reports at month end'],
    ]);

    // Refused, nothing written, in the words of the next report due.
    const same = await moveDay(w, record.id, newDay).expect(400);
    expect(message(same)).toBe(
      said('en', 'loans.moveDay.sameReportDay', {
        number: record.number,
        day: calendarDay(newDay),
      }),
    );
    const notYet = await moveDay(w, toHandOver.id, newDay).expect(409);
    expect(message(notYet)).toBe(
      said('en', 'loans.moveDay.notOnConsignment', {
        number: toHandOver.number,
        status: 'to_hand_over',
      }),
    );
    const past = await moveDay(w, record.id, dayFrom(w.today, -1)).expect(400);
    expect(message(past)).toBe(said('en', 'loans.dayPast'));
    expect((await read(w, record.id)).dayMoves).toHaveLength(1);
  });

  it('moves its next report due at a report, in the same save, kept as a move at that report with its sale and left out of the moved count; a day before today refused by Move the day’s check, nothing written; the day it has, once past, refused for want of the next (CS31a), and a report that closes it moves none; the void leaves the day where it is; the audit row carries the day from and to (CS8a)', async () => {
    const w = await world();
    const record = await handedOver(w, [{ variantId: w.soap, quantity: '10' }]);
    const twoDaysAgo = dayFrom(w.today, -2);
    await setDay(record.id, twoDaysAgo);
    expect((await read(w, record.id)).daysLate).toBe(2);
    const sales = () =>
      db
        .select({ id: lentRecordSales.id })
        .from(lentRecordSales)
        .where(eq(lentRecordSales.lentRecordId, record.id));

    // A day before today, by Move the day's own check: nothing written.
    const past = await report(w, record, '2', dayFrom(w.today, -1)).expect(400);
    expect(message(past)).toBe(said('en', 'loans.dayPast'));
    expect(await sales()).toEqual([]);
    expect(await books(w)).toEqual(['20.0000', '110.00']);

    // The day it has, past: no next report named, refused (CS31a).
    const same = await report(w, record, '2', twoDaysAgo).expect(400);
    expect(message(same)).toBe(
      said('en', 'loans.reportSold.dayPassed', {
        day: calendarDay(twoDaysAgo),
      }),
    );
    expect(await sales()).toEqual([]);
    expect(await read(w, record.id)).toMatchObject({
      expectedBack: twoDaysAgo,
      daysLate: 2,
      dayMoves: [],
    });

    // A new day moves in the report's save: late no more.
    const newDay = dayFrom(w.today, 30);
    const moving = body<{ reportedSale: Reported }>(
      await report(w, record, '2', newDay).expect(201),
    ).reportedSale;
    const moved = await read(w, record.id);
    expect(moved).toMatchObject({ expectedBack: newDay, daysLate: null });
    expect(moved.dayMoves).toEqual([
      expect.objectContaining({
        fromDay: twoDaysAgo,
        toDay: newDay,
        reason: null,
        sale: { orderId: moving.orderId, orderNumber: moving.orderNumber },
      }),
    ]);

    // Report sold's audit row carries the day from and to.
    const rows = await db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, w.org.organizationId),
          eq(auditLog.action, 'lent_record.sold_reported'),
        ),
      )
      .orderBy(asc(auditLog.createdAt), asc(auditLog.id));
    expect(
      rows.map(
        (row) => (row.payload as { expectedBack?: unknown }).expectedBack,
      ),
    ).toEqual([{ from: twoDaysAgo, to: newDay }]);

    // Its void leaves the day where it is; History keeps the move.
    await w.org.agent.delete(`/v1/invoices/${moving.invoiceId}`).expect(204);
    await w.org.agent
      .post(`/v1/orders/${moving.orderId}/shipments/${moving.shipmentId}/void`)
      .send({ reason: 'The store counted wrong' })
      .expect(204);
    const voided = await read(w, record.id);
    expect(voided.expectedBack).toBe(newDay);
    expect(voided.dayMoves).toEqual(moved.dayMoves);

    // A report that closes the record moves no day: none is due.
    const closing = body<{ reportedSale: Reported }>(
      await report(w, record, '10', dayFrom(w.today, 40)).expect(201),
    ).reportedSale;
    expect(closing.recordClosed).toBe(true);
    const closed = await read(w, record.id);
    expect(closed).toMatchObject({ status: 'closed', expectedBack: newDay });
    expect(closed.dayMoves).toHaveLength(1);
  });

  it('asks for the next report’s day once its day has passed: refused without one, nothing written; saved with one, late no more on the list, Home and the bell; a report that closes the record asks for none; a day not yet passed may stay (CS31a)', async () => {
    const w = await world();
    const notices = app.get(LateNoticesService);
    const record = await handedOver(w, [{ variantId: w.soap, quantity: '10' }]);
    // Its day passed, as the record's page reads it, which the dialog asks
    // for the next day by (CS31a).
    const plan = async () =>
      body<{ lentRecord: { daysLate: number | null } }>(
        await w.org.agent.get(`/v1/lent-records/${record.id}`).expect(200),
      ).lentRecord.daysLate !== null;
    const late = async () => ({
      list: body<{ entries: { id: string }[] }>(
        await w.org.agent
          .get('/v1/lent-records?kind=consignment&due=late')
          .expect(200),
      ).entries.map((entry) => entry.id),
      home: body<{ cards: { kind: string; late: number | null }[] }>(
        await w.org.agent.get('/v1/home').expect(200),
      ).cards.find((card) => card.kind === 'consignment')?.late,
    });

    // Not yet passed: the day may stay, as before.
    expect(await plan()).toBe(false);
    await report(w, record, '1').expect(201);

    const yesterday = dayFrom(w.today, -1);
    await setDay(record.id, yesterday);
    expect(await plan()).toBe(true);
    expect(await late()).toEqual({ list: [record.id], home: 1 });

    // Left out, refused at the field in ⑮'s words: nothing written.
    const refused = await report(w, record, '2').expect(400);
    expect(message(refused)).toBe(
      said('en', 'loans.reportSold.dayPassed', {
        day: calendarDay(yesterday),
      }),
    );
    expect(await atStore(w)).toBe('9.0000');

    // With one: late no more, and the bell tells it not.
    const next = dayFrom(w.today, 14);
    await report(w, record, '2', next).expect(201);
    expect(await read(w, record.id)).toMatchObject({
      expectedBack: next,
      daysLate: null,
    });
    expect(await late()).toEqual({ list: [], home: 0 });
    expect(await notices.check(noonOn(w.today))).toBe(0);

    // Passed again, a report of all that is left closes the record and
    // asks for no day.
    await setDay(record.id, yesterday);
    const closing = body<{ reportedSale: Reported }>(
      await report(w, record, '7').expect(201),
    ).reportedSale;
    expect(closing.recordClosed).toBe(true);
    expect(await read(w, record.id)).toMatchObject({
      status: 'closed',
      expectedBack: yesterday,
    });
  });

  it('carries the kind on the audit rows of Hand over, Take back, Close, their undos and Move the day, as a raise and Report sold do; a loan’s carry none (step 7’s leftovers)', async () => {
    const w = await world();
    const record = await handedOver(w, [{ variantId: w.soap, quantity: '10' }]);
    const path = `/v1/lent-records/${record.id}`;
    const why = { reason: 'Entered by mistake' };
    await w.org.agent.post(`${path}/undo-hand-over`).send(why).expect(204);
    await w.org.agent
      .post(`${path}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    await takeBack(w, record, '2').expect(204);
    const [takeBackRow] = (
      (await read(w, record.id)) as unknown as { takeBacks: { id: string }[] }
    ).takeBacks;
    await w.org.agent
      .post(`${path}/undo-take-back`)
      .send({ takeBackId: takeBackRow.id, ...why })
      .expect(204);
    await close(w, record, '1').expect(204);
    const [closeRow] = (
      (await read(w, record.id)) as unknown as { closes: { id: string }[] }
    ).closes;
    await w.org.agent
      .post(`${path}/undo-close`)
      .send({ closeId: closeRow.id, ...why })
      .expect(204);
    await moveDay(w, record.id, dayFrom(w.today, 20)).expect(204);
    const loan = await handedOver(
      w,
      [{ variantId: w.soap, quantity: '1' }],
      'loan',
    );

    const rows = await db
      .select({
        action: auditLog.action,
        resourceId: auditLog.resourceId,
        payload: auditLog.payload,
      })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, w.org.organizationId),
          eq(auditLog.resourceType, 'lent_record'),
        ),
      )
      .orderBy(asc(auditLog.createdAt), asc(auditLog.id));
    const kindOf = (id: string) =>
      rows
        .filter((row) => row.resourceId === id)
        .map((row) => [
          row.action,
          (row.payload as { recordKind?: string } | null)?.recordKind,
        ]);
    expect(kindOf(record.id)).toEqual([
      ['lent_record.created', 'consignment'],
      ['lent_record.handed_over', 'consignment'],
      ['lent_record.hand_over_undone', 'consignment'],
      ['lent_record.handed_over', 'consignment'],
      ['lent_record.taken_back', 'consignment'],
      ['lent_record.take_back_undone', 'consignment'],
      ['lent_record.goods_closed', 'consignment'],
      ['lent_record.close_undone', 'consignment'],
      ['lent_record.day_moved', 'consignment'],
    ]);
    expect(kindOf(loan.id)).toEqual([
      ['lent_record.created', undefined],
      ['lent_record.handed_over', undefined],
    ]);
  });
});
