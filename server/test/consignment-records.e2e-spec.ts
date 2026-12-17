import type { INestApplication } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  documentSequences,
  lentRecords,
  lots,
  valuationPools,
} from '../src/database/schema';
import { runInTenantContext } from '../src/database/tenant-context';
import { LateNoticesService } from '../src/modules/loans/late-notices.service';
import { LentRecordPrintService } from '../src/modules/loans/lent-record-print.service';
import { todayFor } from './utils/code-facts';
import {
  body,
  createE2eApp,
  createLocation,
  createPartner,
  registerOrganization,
} from './utils/fixtures';
import { holderPlaceOf } from './utils/holders';
import { item, point, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { buy, cad } from './utils/valuation';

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

interface Record {
  id: string;
  number: string;
  kind: string;
  status: string;
  partnerId: string | null;
  whoAndWhere: string | null;
  purpose: string | null;
  expectedBack: string;
  note: string | null;
  lines: { id: string; variantId: string; quantity: string }[];
}

interface Refusal {
  message: string;
}

/**
 * Consignment records raised, read, changed and cancelled (ADR-099,
 * amended, R2): a second kind of lent record, held by a store, a partner,
 * asking no why, numbered CSG- by a series of its own; Raise and hand over
 * now stays a loan's. Every read of Lent keeps to loans (CS2a).
 */
describe('Consignment records (e2e)', () => {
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
   * Acme Retail, a store, and Northside Repairs; Main holding 100 STAND;
   * CAD the base currency, so Lent's value is read; Vancouver's days.
   */
  async function world() {
    const org = await registerOrganization(app, 'alpha');
    await org.agent
      .patch('/v1/organization')
      .send({ baseCurrency: 'CAD', timeZone: 'America/Vancouver' })
      .expect(204);
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const northside = await createPartner(org.agent, {
      name: 'Northside Repairs',
    });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const stand = await item(org.agent, 'STAND');
    await receive(org.agent, stand, main, '100');
    await point(org.agent, stand, '150');
    const today = await todayFor(db, org.organizationId);
    return { org, acme, northside, main, stand, today };
  }

  type World = Awaited<ReturnType<typeof world>>;

  function raise(w: World, fields: object) {
    return w.org.agent.post('/v1/lent-records').send({
      kind: 'consignment',
      partnerId: w.acme,
      expectedBack: dayFrom(w.today, 30),
      lines: [{ variantId: w.stand, quantity: '10' }],
      ...fields,
    });
  }

  async function read(w: World, id: string): Promise<Record> {
    return body<{ lentRecord: Record }>(
      await w.org.agent.get(`/v1/lent-records/${id}`).expect(200),
    ).lentRecord;
  }

  /** How far the CSG- series has counted, so a refusal is seen to take none. */
  async function consignmentCounter(w: World): Promise<number | null> {
    const [row] = await db
      .select({ next: documentSequences.nextValue })
      .from(documentSequences)
      .where(
        and(
          eq(documentSequences.organizationId, w.org.organizationId),
          eq(documentSequences.documentType, 'consignment_record'),
        ),
      );
    return row?.next ?? null;
  }

  it('raises a consignment record numbered CSG-, held by a store, with no why, nothing moved; changes and cancels it; a loan keeps LN- (R2)', async () => {
    const w = await world();
    const before = body<{ entries: { variantId: string; usable: string }[] }>(
      await w.org.agent.get('/v1/stock/by-code').expect(200),
    ).entries.find((row) => row.variantId === w.stand)!;

    const raised = body<{ lentRecord: Record }>(
      await raise(w, { theirReference: 'ACME-7', note: 'Spring shelf' }).expect(
        201,
      ),
    ).lentRecord;
    expect(raised).toMatchObject({
      number: 'CSG-000001',
      kind: 'consignment',
      status: 'to_hand_over',
      partnerId: w.acme,
      whoAndWhere: null,
      purpose: null,
      expectedBack: dayFrom(w.today, 30),
      note: 'Spring shelf',
    });
    // Nothing moves until Hand over.
    const after = body<{ entries: { variantId: string; usable: string }[] }>(
      await w.org.agent.get('/v1/stock/by-code').expect(200),
    ).entries.find((row) => row.variantId === w.stand)!;
    expect(after.usable).toBe(before.usable);

    // Its own series: a loan raised after it is still LN-000001.
    const loan = body<{ lentRecord: Record }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 5),
          lines: [{ variantId: w.stand, quantity: '1' }],
        })
        .expect(201),
    ).lentRecord;
    expect(loan).toMatchObject({
      number: 'LN-000001',
      kind: 'loan',
      purpose: 'show',
    });

    // Numbering names the series and its last number.
    const { numbering } = body<{
      numbering: {
        consignmentRecord: { prefix: string; digits: number; last: string };
        lentRecord: { last: string };
      };
    }>(await w.org.agent.get('/v1/organization/numbering').expect(200));
    expect(numbering.consignmentRecord).toMatchObject({
      prefix: 'CSG-',
      digits: 6,
      reset: 'never',
      last: 'CSG-000001',
    });
    expect(numbering.lentRecord.last).toBe('LN-000001');

    // Changed while to hand over: its day, its note and its lines.
    await w.org.agent
      .patch(`/v1/lent-records/${raised.id}`)
      .send({
        expectedBack: dayFrom(w.today, 40),
        note: 'Summer shelf',
        lines: [{ id: raised.lines[0].id, variantId: w.stand, quantity: '12' }],
      })
      .expect(204);
    expect(await read(w, raised.id)).toMatchObject({
      kind: 'consignment',
      purpose: null,
      expectedBack: dayFrom(w.today, 40),
      note: 'Summer shelf',
      lines: [expect.objectContaining({ quantity: '12.0000' })],
    });

    // The kind is given at the raise, never changed.
    await w.org.agent
      .patch(`/v1/lent-records/${raised.id}`)
      .send({ kind: 'loan' })
      .expect(400);

    await w.org.agent.post(`/v1/lent-records/${raised.id}/cancel`).expect(204);
    expect(await read(w, raised.id)).toMatchObject({
      kind: 'consignment',
      status: 'cancelled',
    });
  });

  it('refuses a consignment record with no store, a retired one, an item twice, a day already past or a why, each saying what to do, and takes no number (R2)', async () => {
    const w = await world();
    const refused = async (fields: object, status: number) =>
      body<Refusal>(await raise(w, fields).expect(status)).message;

    expect(
      await refused(
        { partnerId: undefined, whoAndWhere: 'Maria, sales car' },
        400,
      ),
    ).toBe(
      'Goods on consignment are held by a store, one of your partners. Choose it in Held by.',
    );
    expect(
      await refused(
        {
          lines: [
            { variantId: w.stand, quantity: '1' },
            { variantId: w.stand, quantity: '2' },
          ],
        },
        400,
      ),
    ).toMatch(/STAND is on this record twice/);
    expect(await refused({ expectedBack: dayFrom(w.today, -1) }, 400)).toBe(
      'Choose today or a later day.',
    );
    expect(await refused({ purpose: 'show' }, 400)).toBe(
      'Goods on consignment go to be sold, so they ask no reason. Leave Why out.',
    );

    await w.org.agent
      .patch(`/v1/partners/${w.northside}`)
      .send({ isActive: false })
      .expect(204);
    expect(await refused({ partnerId: w.northside }, 409)).toBe(
      'Northside Repairs is retired, so nothing new can go to them on consignment. Choose another store.',
    );

    // None took a number: the first raised is CSG-000001.
    expect(await consignmentCounter(w)).toBeNull();
    const first = body<{ lentRecord: Record }>(await raise(w, {}).expect(201));
    expect(first.lentRecord.number).toBe('CSG-000001');

    // Changed to our own people, or given a why: refused the same way.
    const patched = (fields: object) =>
      w.org.agent.patch(`/v1/lent-records/${first.lentRecord.id}`).send(fields);
    expect(
      body<Refusal>(
        await patched({ partnerId: null, whoAndWhere: 'Maria' }).expect(400),
      ).message,
    ).toBe(
      'Goods on consignment are held by a store, one of your partners. Choose it in Held by.',
    );
    expect(
      body<Refusal>(await patched({ purpose: 'show' }).expect(400)).message,
    ).toBe(
      'Goods on consignment go to be sold, so they ask no reason. Leave Why out.',
    );
  });

  it('words its refusals in 中文 by its kind, never 借出: an item twice, a hand-over and a change of a cancelled record, and Move to another lot at the store’s place by the record’s number alone; a loan keeps 借出单 (the board’s part ⑨; second review 2-15)', async () => {
    const w = await world();
    const inChinese = (res: { body: unknown }) =>
      (res.body as { message: string }).message;

    const twice = await w.org.agent
      .post('/v1/lent-records')
      .set('Accept-Language', 'zh-Hans')
      .send({
        kind: 'consignment',
        partnerId: w.acme,
        expectedBack: dayFrom(w.today, 30),
        lines: [
          { variantId: w.stand, quantity: '1' },
          { variantId: w.stand, quantity: '2' },
        ],
      })
      .expect(400);
    expect(inChinese(twice)).toContain('这张寄售单');

    const raised = body<{ lentRecord: Record }>(
      await raise(w, {}).expect(201),
    ).lentRecord;
    await w.org.agent.post(`/v1/lent-records/${raised.id}/cancel`).expect(204);
    const handOver = await w.org.agent
      .post(`/v1/lent-records/${raised.id}/hand-over`)
      .set('Accept-Language', 'zh-Hans')
      .send({ fromLocationId: w.main })
      .expect(409);
    expect(inChinese(handOver)).toContain('“寄售…”开一张新的寄售单');
    const change = await w.org.agent
      .patch(`/v1/lent-records/${raised.id}`)
      .set('Accept-Language', 'zh-Hans')
      .send({ note: 'Later' })
      .expect(409);
    expect(inChinese(change)).toContain('寄售单');

    // Move to another lot at the store's place names the record by its
    // number alone (second review 2-15; words Ⓖ, Ⓑ).
    const serum = await item(w.org.agent, 'SERUM', true);
    for (const [code, days] of [
      ['SR-1', 200],
      ['SR-2', 300],
    ] as const) {
      await receive(w.org.agent, serum, w.main, '2', {
        code,
        expiry: 'date',
        expiresAt: dayFrom(w.today, days),
      });
    }
    const lotIds = new Map(
      (
        await db
          .select({ id: lots.id, code: lots.code })
          .from(lots)
          .where(eq(lots.organizationId, w.org.organizationId))
      ).map((lot) => [lot.code, lot.id]),
    );
    const consigned = body<{ lentRecord: Record }>(
      await raise(w, {
        lines: [{ variantId: serum, quantity: '2' }],
      }).expect(201),
    ).lentRecord;
    await w.org.agent
      .post(`/v1/lent-records/${consigned.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    const lotChange = await w.org.agent
      .post(`/v1/stock/lots/${lotIds.get('SR-1')}/lot-changes`)
      .set('Accept-Language', 'zh-Hans')
      .send({
        locationId: await holderPlaceOf(app, w.org, w.acme),
        quantity: '1',
        toLotId: lotIds.get('SR-2'),
        note: 'Labelled wrong',
      })
      .expect(409);
    expect(inChinese(lotChange)).toContain(`要在 ${consigned.number} 上取回`);

    for (const refused of [twice, handOver, change, lotChange]) {
      expect(inChinese(refused)).not.toMatch(/借出/);
    }

    // A loan keeps every word it has.
    const loanTwice = await w.org.agent
      .post('/v1/lent-records')
      .set('Accept-Language', 'zh-Hans')
      .send({
        partnerId: w.acme,
        purpose: 'show',
        expectedBack: dayFrom(w.today, 30),
        lines: [
          { variantId: w.stand, quantity: '1' },
          { variantId: w.stand, quantity: '2' },
        ],
      })
      .expect(400);
    expect(inChinese(loanTwice)).toContain('这张借出单');
  });

  it('asks a loan its why, and keeps Raise and hand over now a loan’s (R2, G3)', async () => {
    const w = await world();
    expect(
      body<Refusal>(
        await w.org.agent
          .post('/v1/lent-records')
          .send({
            partnerId: w.acme,
            expectedBack: dayFrom(w.today, 5),
            lines: [{ variantId: w.stand, quantity: '1' }],
          })
          .expect(400),
      ).message,
    ).toBe('Choose why the goods go.');

    expect(
      body<Refusal>(
        await w.org.agent
          .post('/v1/lent-records/hand-over-now')
          .send({
            kind: 'consignment',
            partnerId: w.acme,
            expectedBack: dayFrom(w.today, 5),
            lines: [{ variantId: w.stand, quantity: '1' }],
            fromLocationId: w.main,
          })
          .expect(400),
      ).message,
    ).toBe(
      'Goods on consignment are raised first and handed over from the record’s page. Raise the record, then use Hand over….',
    );
    const [none] = await db
      .select({ id: lentRecords.id })
      .from(lentRecords)
      .where(eq(lentRecords.organizationId, w.org.organizationId));
    expect(none).toBeUndefined();
  });

  it('reads a why sent as null as left out: a loan asks for one, a consignment record takes none (review 3’s sweep)', async () => {
    const w = await world();
    const raise = (fields: object) =>
      w.org.agent.post('/v1/lent-records').send({
        partnerId: w.acme,
        expectedBack: dayFrom(w.today, 5),
        lines: [{ variantId: w.stand, quantity: '1' }],
        purpose: null,
        ...fields,
      });

    expect(body<Refusal>(await raise({}).expect(400)).message).toBe(
      'Choose why the goods go.',
    );
    await raise({ kind: 'consignment' }).expect(201);
  });

  it('keeps every read of Lent to loans: a consignment record in each state, late too, beside a late loan, changes none of them (CS2a)', async () => {
    const w = await world();
    const notices = app.get(LateNoticesService);

    /** Raised and handed over from Main, its day then put `late` days back. */
    async function handedOver(fields: object, late: number) {
      const record = body<{ lentRecord: Record }>(
        await w.org.agent
          .post('/v1/lent-records')
          .send({
            partnerId: w.acme,
            expectedBack: dayFrom(w.today, 10),
            lines: [{ variantId: w.stand, quantity: '4' }],
            ...fields,
          })
          .expect(201),
      ).lentRecord;
      await w.org.agent
        .post(`/v1/lent-records/${record.id}/hand-over`)
        .send({ fromLocationId: w.main })
        .expect(204);
      await db
        .update(lentRecords)
        .set({ expectedBack: dayFrom(w.today, -late) })
        .where(eq(lentRecords.id, record.id));
      return record;
    }

    // A loan, lent and 2 days late; one to hand over.
    const loan = await handedOver({ purpose: 'show' }, 2);
    await w.org.agent
      .post('/v1/lent-records')
      .send({
        partnerId: w.acme,
        purpose: 'repair',
        expectedBack: dayFrom(w.today, 3),
        lines: [{ variantId: w.stand, quantity: '1' }],
      })
      .expect(201);

    /** Every read of Lent the inventory lists, as a person would see it. */
    async function reads() {
      const list = body<{
        entries: { number: string }[];
        counts: object;
        valueLent: object | null;
      }>(await w.org.agent.get('/v1/lent-records').expect(200));
      const late = body<{ entries: { number: string }[] }>(
        await w.org.agent.get('/v1/lent-records?due=late').expect(200),
      );
      const soon = body<{ entries: { number: string }[] }>(
        await w.org.agent.get('/v1/lent-records?due=soon').expect(200),
      );
      const partners = body<{ entries: { number: string }[] }>(
        await w.org.agent
          .get(`/v1/lent-records?partnerId=${w.acme}&status=lent`)
          .expect(200),
      );
      const csv = (await w.org.agent.get('/v1/lent-records/export').expect(200))
        .text;
      const home = body<{
        cards: { kind: string; count: number; late: number | null }[];
      }>(await w.org.agent.get('/v1/home').expect(200)).cards.find(
        (card) => card.kind === 'lent',
      );
      const reorder = body<{
        lent: string;
        lentFirstDueBack: string | null;
        lentLate: boolean;
      }>(
        await w.org.agent
          .get(`/v1/stock/reorder-points/${w.stand}`)
          .expect(200),
      );
      // The not-usable line's lent part, on Stock's row (CS6a).
      const stock = body<{ entries: { variantId: string; lent: string }[] }>(
        await w.org.agent.get('/v1/stock/by-code').expect(200),
      ).entries.find((entry) => entry.variantId === w.stand);
      return {
        list: list.entries.map((entry) => entry.number),
        lentPart: stock?.lent,
        counts: list.counts,
        valueLent: list.valueLent,
        late: late.entries.map((entry) => entry.number),
        soon: soon.entries.map((entry) => entry.number),
        partners: partners.entries.map((entry) => entry.number),
        csv,
        home,
        reorder: {
          lent: reorder.lent,
          lentFirstDueBack: reorder.lentFirstDueBack,
          lentLate: reorder.lentLate,
        },
      };
    }

    const loansAlone = await reads();
    expect(loansAlone.late).toEqual([loan.number]);
    expect(loansAlone.home).toMatchObject({ count: 1, late: 1 });
    expect(loansAlone.lentPart).toBe('4.0000');
    expect(loansAlone.reorder).toEqual({
      lent: '4.0000',
      lentFirstDueBack: dayFrom(w.today, -2),
      lentLate: true,
    });

    // A consignment record in each state, for the same store: on
    // consignment and 5 days late, its day before the loan's; one due
    // within 7 days; one to hand over; one cancelled; one closed, taken
    // back whole.
    const consignment = { kind: 'consignment' };
    await handedOver(consignment, 5);
    const soon = await handedOver(consignment, 0);
    await db
      .update(lentRecords)
      .set({ expectedBack: dayFrom(w.today, 2) })
      .where(eq(lentRecords.id, soon.id));
    await raise(w, {}).expect(201);
    const cancelled = body<{ lentRecord: Record }>(
      await raise(w, {}).expect(201),
    ).lentRecord;
    await w.org.agent
      .post(`/v1/lent-records/${cancelled.id}/cancel`)
      .expect(204);
    const closed = await handedOver(consignment, 0);
    await w.org.agent
      .post(`/v1/lent-records/${closed.id}/take-back`)
      .send({
        piles: [
          {
            lineId: closed.lines[0].id,
            quantity: '4',
            condition: 'good',
            toLocationId: w.main,
          },
        ],
      })
      .expect(204);
    expect((await read(w, closed.id)).status).toBe('closed');

    expect(await reads()).toEqual(loansAlone);

    // The bell tells the late loan alone as late back: the consignment
    // record past its day is told in a notice of its own (R15).
    expect(await notices.check(noonOn(w.today))).toBe(2);
    const bell = body<{ entries: { type: string; resourceId: string }[] }>(
      await w.org.agent.get('/v1/notifications').expect(200),
    ).entries.filter((entry) => entry.type === 'lent_record.late');
    expect(bell.map((entry) => entry.resourceId)).toEqual([loan.id]);
  });
  /** Each line of a Hand over proposal, as the dialog reads it. */
  interface PlanLine {
    lineId: string;
    shortBy: string | null;
    piles: {
      lotCode: string | null;
      take: string;
      expired: boolean;
      expiresBeforeDue: boolean;
    }[];
  }

  async function plan(w: World, id: string, fromLocationId: string) {
    return body<{ handOver: { expectedBack: string; lines: PlanLine[] } }>(
      await w.org.agent
        .get(`/v1/lent-records/${id}/hand-over`)
        .query({ fromLocationId })
        .expect(200),
    ).handOver;
  }

  /** BOTTLE's lots at Main: one expired, one with 10 days left, one with 60. */
  async function bottleLots(w: World) {
    const bottle = await item(w.org.agent, 'BOTTLE', true);
    await receive(w.org.agent, bottle, w.main, '3', {
      code: 'B-OLD',
      expiry: 'date',
      expiresAt: dayFrom(w.today, -1),
    });
    await receive(w.org.agent, bottle, w.main, '5', {
      code: 'B-SOON',
      expiry: 'date',
      expiresAt: dayFrom(w.today, 10),
    });
    await receive(w.org.agent, bottle, w.main, '20', {
      code: 'B-LONG',
      expiry: 'date',
      expiresAt: dayFrom(w.today, 60),
    });
    return bottle;
  }

  it('hands a consignment record over by the store’s minimum days left, not by its day: a lot with fewer is by hand only, an expired lot always left out; a loan to the same store by its day (R3, CE9)', async () => {
    const w = await world();
    const bottle = await bottleLots(w);
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ minDaysLeft: 30 })
      .expect(204);
    const lines = [{ variantId: bottle, quantity: '22' }];
    const rows = (proposal: { lines: PlanLine[] }) =>
      proposal.lines[0].piles.map((pile) => [
        pile.lotCode,
        pile.take,
        pile.expired,
        pile.expiresBeforeDue,
      ]);

    // Its day, the next report, is in 5 days: B-SOON lasts to it, and
    // still has fewer than the 30 days the store needs.
    const record = body<{ lentRecord: Record }>(
      await raise(w, { expectedBack: dayFrom(w.today, 5), lines }).expect(201),
    ).lentRecord;
    const proposal = await plan(w, record.id, w.main);
    expect(proposal.expectedBack).toBe(dayFrom(w.today, 5));
    expect(rows(proposal)).toEqual([
      ['B-LONG', '20.0000', false, false],
      ['B-SOON', '0', false, true],
      ['B-OLD', '0', true, false],
    ]);
    expect(proposal.lines[0].shortBy).toBe('2.0000');

    // A loan to the same store, due back the same day, is held to its day.
    const loan = body<{ lentRecord: Record }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 5),
          lines,
        })
        .expect(201),
    ).lentRecord;
    expect(rows(await plan(w, loan.id, w.main))).toEqual([
      ['B-SOON', '5.0000', false, false],
      ['B-LONG', '17.0000', false, false],
      ['B-OLD', '0', true, false],
    ]);

    // Take from's places read the same rule: Main hands over what lasts.
    const places = body<{
      places: {
        locationId: string;
        byHandOnly: boolean;
        lines: { canHandOver: string; byHand: string }[];
      }[];
    }>(
      await w.org.agent
        .get(`/v1/lent-records/${record.id}/hand-over/places`)
        .expect(200),
    ).places;
    expect(places.find((place) => place.locationId === w.main)).toMatchObject({
      byHandOnly: false,
      lines: [{ canHandOver: '20.0000', byHand: '28.0000' }],
    });

    // Hand over refuses the short line in the store's words; by hand,
    // the lot with too few days goes.
    const refused = body<{ message: string }>(
      await w.org.agent
        .post(`/v1/lent-records/${record.id}/hand-over`)
        .send({ fromLocationId: w.main })
        .expect(409),
    );
    expect(refused.message).toBe(
      'BOTTLE: only 20 of 22 have the 30 days left the store needs. Choose the other 2 by hand if the store agrees.',
    );
    const lots = async (code: string) =>
      (
        await db.execute<{ id: string }>(sql`
          select id from lots
          where organization_id = ${w.org.organizationId}::uuid
            and code = ${code}
        `)
      ).rows[0].id;
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({
        fromLocationId: w.main,
        byHand: [
          {
            lineId: record.lines[0].id,
            lotId: await lots('B-LONG'),
            locationId: w.main,
            quantity: '20',
          },
          {
            lineId: record.lines[0].id,
            lotId: await lots('B-SOON'),
            locationId: w.main,
            quantity: '2',
          },
        ],
      })
      .expect(204);
    expect((await read(w, record.id)).status).toBe('lent');
  });

  it('leaves out only the expired lot where the store asks no minimum (R3, CE9)', async () => {
    const w = await world();
    const bottle = await bottleLots(w);
    const record = body<{ lentRecord: Record }>(
      await raise(w, {
        expectedBack: dayFrom(w.today, 30),
        lines: [{ variantId: bottle, quantity: '6' }],
      }).expect(201),
    ).lentRecord;
    const proposal = await plan(w, record.id, w.main);
    expect(
      proposal.lines[0].piles.map((pile) => [
        pile.lotCode,
        pile.take,
        pile.expiresBeforeDue,
      ]),
    ).toEqual([
      ['B-SOON', '5.0000', false],
      ['B-LONG', '1.0000', false],
      ['B-OLD', '0', false],
    ]);
  });

  it('keeps the store’s minimum days left in force at the hand-over, and which lots left under it, for History, the paper and the audit row: a lot under it and one above; the minimum changed after, nothing changes; a store with none keeps none; Undo hand-over takes it away (CS29a)', async () => {
    const w = await world();
    const bottle = await bottleLots(w);
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ minDaysLeft: 30 })
      .expect(204);
    const lotId = async (code: string) =>
      (
        await db.execute<{ id: string }>(sql`
          select id from lots
          where organization_id = ${w.org.organizationId}::uuid
            and code = ${code}
        `)
      ).rows[0].id;
    const handOver = async (id: string, lineId: string) =>
      w.org.agent
        .post(`/v1/lent-records/${id}/hand-over`)
        .send({
          fromLocationId: w.main,
          byHand: [
            {
              lineId,
              lotId: await lotId('B-LONG'),
              locationId: w.main,
              quantity: '5',
            },
            {
              lineId,
              lotId: await lotId('B-SOON'),
              locationId: w.main,
              quantity: '2',
            },
          ],
        })
        .expect(204);
    interface Kept {
      handOverMinDaysLeft: number | null;
      lines: { lots: { lotCode: string; underStoreMinimum: boolean }[] }[];
    }
    const kept = async (id: string) => {
      const record = body<{ lentRecord: Kept }>(
        await w.org.agent.get(`/v1/lent-records/${id}`).expect(200),
      ).lentRecord;
      return [
        record.handOverMinDaysLeft,
        record.lines[0].lots.map((lot) => [lot.lotCode, lot.underStoreMinimum]),
      ];
    };
    const printed = async (id: string) =>
      (
        await runInTenantContext(
          { userId: w.org.userId, organizationId: w.org.organizationId },
          () => app.get(LentRecordPrintService).read(id),
        )
      ).lines.map((line) => [line.lotCode, line.underStoreMinimum]);
    const lines = [{ variantId: bottle, quantity: '7' }];

    // B-SOON, 10 days left, is under the store's 30; B-LONG, 60, is not.
    const record = body<{ lentRecord: Record }>(
      await raise(w, { lines }).expect(201),
    ).lentRecord;
    expect((await kept(record.id))[0]).toBeNull();
    await handOver(record.id, record.lines[0].id);
    const asKept = [
      30,
      [
        ['B-SOON', true],
        ['B-LONG', false],
      ],
    ];
    expect(await kept(record.id)).toEqual(asKept);
    expect(await printed(record.id)).toEqual([
      ['B-SOON', true],
      ['B-LONG', false],
    ]);
    const [row] = await db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, w.org.organizationId),
          eq(auditLog.action, 'lent_record.handed_over'),
          eq(auditLog.resourceId, record.id),
        ),
      );
    expect(row.payload).toMatchObject({
      minDaysLeft: 30,
      lotsUnderMinimum: [{ id: await lotId('B-SOON') }],
    });

    // The store's rule changed after: the hand-over says what it did.
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ minDaysLeft: 5 })
      .expect(204);
    expect(await kept(record.id)).toEqual(asKept);

    // Undo hand-over takes it away with the hand-over.
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/undo-hand-over`)
      .send({ reason: 'Wrong lots' })
      .expect(204);
    expect((await kept(record.id))[0]).toBeNull();

    // A store with no minimum keeps none, and no lot is under it.
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ minDaysLeft: null })
      .expect(204);
    await handOver(record.id, record.lines[0].id);
    expect(await kept(record.id)).toEqual([
      null,
      [
        ['B-SOON', false],
        ['B-LONG', false],
      ],
    ]);
    const rows = await db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, w.org.organizationId),
          eq(auditLog.action, 'lent_record.handed_over'),
          eq(auditLog.resourceId, record.id),
        ),
      );
    expect(rows).toHaveLength(2);
    expect(
      rows.filter((one) =>
        JSON.stringify(one.payload).includes('lotsUnderMinimum'),
      ),
    ).toHaveLength(1);
  });

  it('keeps goods handed over to a store the organization’s: On hand and Stock value unchanged to the cent, Usable lower by what left; Undo hand-over puts them back (R1, R3)', async () => {
    const w = await world();
    const supplier = await createPartner(w.org.agent, {
      name: 'Harbour Supply',
    });
    const goods = await item(w.org.agent, 'SOAP');
    const s = { agent: w.org.agent, supplier, shelf: w.main };
    await buy(s, goods, '10', cad('5.00'));
    await buy(s, goods, '10', cad('6.00'));
    const value = async () =>
      (
        await db
          .select({ value: sql<string>`coalesce(sum(value), 0)::text` })
          .from(valuationPools)
          .where(eq(valuationPools.organizationId, w.org.organizationId))
      )[0].value;
    const row = async () =>
      body<{
        entries: { variantId: string; onHand: string; usable: string }[];
      }>(await w.org.agent.get('/v1/stock/by-code').expect(200)).entries.find(
        (entry) => entry.variantId === goods,
      )!;

    const record = body<{ lentRecord: Record }>(
      await raise(w, { lines: [{ variantId: goods, quantity: '8' }] }).expect(
        201,
      ),
    ).lentRecord;
    const valueBefore = await value();
    expect(Number(valueBefore)).toBeGreaterThan(0);
    const before = await row();
    expect(before).toMatchObject({ onHand: '20.0000', usable: '20.0000' });

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    expect(await value()).toBe(valueBefore);
    expect(await row()).toMatchObject({ onHand: '20.0000', usable: '12.0000' });
    expect(await read(w, record.id)).toMatchObject({
      kind: 'consignment',
      status: 'lent',
    });

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/undo-hand-over`)
      .send({ reason: 'Sent to the wrong store' })
      .expect(204);
    expect(await value()).toBe(valueBefore);
    expect(await row()).toMatchObject({ onHand: '20.0000', usable: '20.0000' });
    expect((await read(w, record.id)).status).toBe('to_hand_over');
  });
});
