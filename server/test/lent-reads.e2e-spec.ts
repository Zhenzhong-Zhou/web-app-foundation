import type { INestApplication } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { auditLog, lentRecords, lots } from '../src/database/schema';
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

type Org = Awaited<ReturnType<typeof registerOrganization>>;

interface Row {
  id: string;
  number: string;
  status: string;
  partlyBack: boolean;
  partnerName: string | null;
  whoAndWhere: string | null;
  expectedBack: string;
  daysLate: number | null;
  dayMoves: number;
  quantities: {
    unitOfMeasure: string;
    quantity: string;
    stillWithThem: string;
  }[];
  lineCount: number;
}

interface Page {
  entries: Row[];
  nextCursor: string | null;
  counts: Record<string, number> | null;
}

/** The day `days` after a YYYY-MM-DD day. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Lent records read (ADR-099, R6, R8, R10): the list, its quick filters
 * and their counts, the longest late first, its search and its export;
 * Move the day, its History and its warnings (S12a); Home's tile kind
 * (S1a); Movements by record, a lot's Where it is now, and the Activity
 * log's words.
 */
describe('Lent records read (e2e)', () => {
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

  /** Acme Retail; Main, a site; STAND without lots and BOTTLE by lot. */
  async function world(slug = 'alpha') {
    const org = await registerOrganization(app, slug);
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const stand = await item(org.agent, 'STAND');
    const bottle = await item(org.agent, 'BOTTLE', true);
    await receive(org.agent, stand, main, '100');
    const today = await todayFor(db, org.organizationId);
    return { org, acme, main, stand, bottle, today };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /** Raised, for Acme unless our own people are named. */
  async function raise(
    w: World,
    lines: { variantId: string; quantity: string }[],
    holder: { partnerId?: string; whoAndWhere?: string } = {
      partnerId: w.acme,
    },
    purpose = 'show',
  ): Promise<{ id: string; number: string }> {
    return body<{ lentRecord: { id: string; number: string } }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          ...holder,
          purpose,
          expectedBack: dayFrom(w.today, 10),
          contact: 'Li Wei · 604-555-0142',
          lines,
        })
        .expect(201),
    ).lentRecord;
  }

  /** Raised and handed over from Main, then due back on `due`. */
  async function lent(
    w: World,
    due: string,
    lines = [{ variantId: w.stand, quantity: '1' }],
  ) {
    const record = await raise(w, lines);
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    await setDue(record.id, due);
    return record;
  }

  /** The day expected back set as the clock would leave it. */
  async function setDue(id: string, due: string) {
    await db
      .update(lentRecords)
      .set({ expectedBack: due })
      .where(eq(lentRecords.id, id));
  }

  async function list(org: Org, query = ''): Promise<Page> {
    return body<Page>(
      await org.agent.get(`/v1/lent-records${query}`).expect(200),
    );
  }

  const numbers = (page: Page) => page.entries.map((row) => row.number);

  async function lotOf(org: Org, code: string) {
    const [row] = await db
      .select({ id: lots.id })
      .from(lots)
      .where(
        and(eq(lots.organizationId, org.organizationId), eq(lots.code, code)),
      );
    return row.id;
  }

  it('lists the longest late first, then the soonest due, then to hand over and the ended; Late and Due back within 7 days by the organization’s days, late the day after its day and never on it, each quick filter counted with the others kept (R6, R8, E2)', async () => {
    const w = await world();
    const late5 = await lent(w, dayFrom(w.today, -5), [
      { variantId: w.stand, quantity: '2' },
    ]);
    const late1 = await lent(w, dayFrom(w.today, -1));
    const dueToday = await lent(w, w.today);
    const dueIn7 = await lent(w, dayFrom(w.today, 7));
    const dueIn8 = await lent(w, dayFrom(w.today, 8));
    const toHandOver = await raise(
      w,
      [{ variantId: w.stand, quantity: '3' }],
      { whoAndWhere: 'Maria, sales car' },
      'try_or_use',
    );
    const cancelled = await raise(w, [{ variantId: w.stand, quantity: '1' }]);
    await w.org.agent
      .post(`/v1/lent-records/${cancelled.id}/cancel`)
      .expect(204);
    // Partly back: 1 of late5's 2 taken back to Main.
    const detail = body<{ lentRecord: { lines: { id: string }[] } }>(
      await w.org.agent.get(`/v1/lent-records/${late5.id}`).expect(200),
    ).lentRecord;
    await w.org.agent
      .post(`/v1/lent-records/${late5.id}/take-back`)
      .send({
        piles: [
          {
            lineId: detail.lines[0].id,
            quantity: '1',
            condition: 'good',
            toLocationId: w.main,
          },
        ],
      })
      .expect(204);

    const all = await list(w.org);
    expect(numbers(all)).toEqual([
      late5.number,
      late1.number,
      dueToday.number,
      dueIn7.number,
      dueIn8.number,
      toHandOver.number,
      cancelled.number,
    ]);
    expect(all.counts).toEqual({
      late: 2,
      soon: 2,
      toHandOver: 1,
      lent: 5,
      closed: 0,
      cancelled: 1,
      all: 7,
    });
    const [first, second, third] = all.entries;
    expect(first).toMatchObject({
      status: 'lent',
      partlyBack: true,
      partnerName: 'Acme Retail',
      daysLate: 5,
      dayMoves: 0,
      quantities: [
        { unitOfMeasure: 'each', quantity: '2.0000', stillWithThem: '1.0000' },
      ],
      lineCount: 1,
    });
    expect(second).toMatchObject({ daysLate: 1, partlyBack: false });
    // Due today: not late on its day.
    expect(third).toMatchObject({ daysLate: null });
    expect(all.entries[5]).toMatchObject({
      status: 'to_hand_over',
      partnerName: null,
      whoAndWhere: 'Maria, sales car',
      daysLate: null,
      quantities: [
        { unitOfMeasure: 'each', quantity: '3.0000', stillWithThem: '0.0000' },
      ],
    });

    expect(numbers(await list(w.org, '?due=late'))).toEqual([
      late5.number,
      late1.number,
    ]);
    expect(numbers(await list(w.org, '?due=soon'))).toEqual([
      dueToday.number,
      dueIn7.number,
    ]);
    expect(numbers(await list(w.org, '?status=to_hand_over'))).toEqual([
      toHandOver.number,
    ]);
    // Why kept, so the counts follow it.
    const tried = await list(w.org, '?purpose=try_or_use');
    expect(numbers(tried)).toEqual([toHandOver.number]);
    expect(tried.counts).toMatchObject({ all: 1, toHandOver: 1, late: 0 });

    // A page at a time, by the cursor its keys make.
    const page1 = await list(w.org, '?limit=2');
    expect(numbers(page1)).toEqual([late5.number, late1.number]);
    const page2 = await list(
      w.org,
      `?limit=2&cursor=${encodeURIComponent(page1.nextCursor!)}`,
    );
    expect(numbers(page2)).toEqual([dueToday.number, dueIn7.number]);
    expect(page2.counts).toBeNull();

    // The day raised, in the organization's days.
    expect(
      (await list(w.org, `?from=${w.today}&to=${w.today}`)).counts,
    ).toMatchObject({ all: 7 });
    const tomorrow = await list(w.org, `?from=${dayFrom(w.today, 1)}`);
    expect(tomorrow.entries).toEqual([]);
    expect(tomorrow.counts).toMatchObject({ all: 0, late: 0 });
  });

  it('finds a record by its number, its holder, an item on it and a lot that left on it (R8, ADR-056)', async () => {
    const w = await world();
    const expires = dayFrom(w.today, 200);
    await receive(w.org.agent, w.bottle, w.main, '5', {
      code: 'BT-77',
      expiry: 'date',
      expiresAt: expires,
    });
    const stand = await lent(w, dayFrom(w.today, 3));
    const bottle = await lent(w, dayFrom(w.today, 4), [
      { variantId: w.bottle, quantity: '2' },
    ]);
    const maria = await raise(w, [{ variantId: w.stand, quantity: '1' }], {
      whoAndWhere: 'Maria, sales car',
    });

    expect(
      numbers(await list(w.org, `?search=${encodeURIComponent(stand.number)}`)),
    ).toEqual([stand.number]);
    expect(numbers(await list(w.org, '?search=maria'))).toEqual([maria.number]);
    expect(numbers(await list(w.org, '?search=acme'))).toEqual([
      stand.number,
      bottle.number,
    ]);
    expect(numbers(await list(w.org, '?search=BOTTLE'))).toEqual([
      bottle.number,
    ]);
    expect(numbers(await list(w.org, '?search=BT-77'))).toEqual([
      bottle.number,
    ]);
  });

  it('keeps the records a partner holds, in the list, its counts and its export, as its page reads them: the first five of seven lent to it, late first, the heading’s count the rows See all shows; never another holder’s nor another organization’s (S22a)', async () => {
    const w = await world();
    const harbour = await createPartner(w.org.agent, { name: 'Harbour Labs' });
    const days = [12, -4, 3, 9, -1, 20, 6];
    const toAcme: { id: string; number: string }[] = [];
    for (const due of days) {
      toAcme.push(await lent(w, dayFrom(w.today, due)));
    }
    // To hand over, to another holder, and to our own people: none kept
    // by Lent to them.
    const raisedOnly = await raise(w, [{ variantId: w.stand, quantity: '1' }]);
    await raise(w, [{ variantId: w.stand, quantity: '1' }], {
      partnerId: harbour,
    });
    await raise(w, [{ variantId: w.stand, quantity: '1' }], {
      whoAndWhere: 'Maria, sales car',
    });
    // By the day expected back, so the late lead: -4, -1, 3, 6, 9, 12, 20.
    const inOrder = days
      .map((due, index) => ({ due, number: toAcme[index].number }))
      .sort((a, b) => a.due - b.due)
      .map((each) => each.number);

    const section = await list(
      w.org,
      `?partnerId=${w.acme}&status=lent&limit=5`,
    );
    expect(numbers(section)).toEqual(inOrder.slice(0, 5));
    expect(section.entries[0]).toMatchObject({
      partnerName: 'Acme Retail',
      daysLate: 4,
    });
    expect(section.nextCursor).not.toBeNull();
    expect(section.counts).toMatchObject({
      lent: 7,
      toHandOver: 1,
      late: 2,
      all: 8,
    });

    // See all: the list's own rows, as many as the heading's count.
    const all = await list(w.org, `?partnerId=${w.acme}&status=lent`);
    expect(numbers(all)).toEqual(inOrder);
    expect(all.entries).toHaveLength(section.counts!.lent);
    expect(
      numbers(await list(w.org, `?partnerId=${w.acme}&status=to_hand_over`)),
    ).toEqual([raisedOnly.number]);
    expect((await list(w.org, `?partnerId=${harbour}`)).counts).toMatchObject({
      all: 1,
      lent: 0,
      toHandOver: 1,
    });

    // The export keeps it too: a line each, the header aside.
    const csv = await w.org.agent
      .get(`/v1/lent-records/export?partnerId=${w.acme}&status=lent`)
      .expect(200);
    const lines = csv.text.trim().split(/\r?\n/);
    expect(lines).toHaveLength(8);
    expect(lines.slice(1).every((line) => line.includes('Acme Retail'))).toBe(
      true,
    );

    await w.org.agent.get('/v1/lent-records?partnerId=acme').expect(400);
    const beta = await world('beta');
    expect((await list(beta.org, `?partnerId=${w.acme}`)).counts).toMatchObject(
      { all: 0 },
    );
  });

  it('exports what the filters keep as CSV, a line for each unit, its status as the list says it (R8, ADR-057)', async () => {
    const w = await world();
    const late = await lent(w, dayFrom(w.today, -2));
    await raise(w, [{ variantId: w.stand, quantity: '4' }]);

    const res = await w.org.agent
      .get('/v1/lent-records/export?due=late')
      .expect(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    const lines = res.text.trim().split(/\r?\n/);
    expect(lines[0]).toContain('Held by');
    expect(lines[0]).toContain('Days late');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(late.number);
    expect(lines[1]).toContain('Acme Retail');
    expect(lines[1]).toContain('For a show');
    expect(lines[1]).toContain(',2,');

    const [exported] = await db
      .select({
        payload: auditLog.payload,
        resourceType: auditLog.resourceType,
      })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, w.org.organizationId),
          eq(auditLog.action, 'list.exported'),
        ),
      );
    expect(exported).toMatchObject({
      resourceType: 'lent_records',
      payload: { list: 'lent_records', rows: 1 },
    });
  });

  it('moves the day with its reason, kept in History and counted, late cleared, the day before in the audit and the reason out of it; a record not lent, a day before today and the same day refused, nothing written (R6, E8)', async () => {
    const w = await world();
    const record = await lent(w, dayFrom(w.today, -3));
    const toHandOver = await raise(w, [{ variantId: w.stand, quantity: '1' }]);
    const moveDay = (
      id: string,
      expectedBack: string,
      reason = 'Show ran on',
    ) =>
      w.org.agent
        .post(`/v1/lent-records/${id}/move-day`)
        .send({ expectedBack, reason });

    let res = await moveDay(toHandOver.id, dayFrom(w.today, 5)).expect(409);
    expect(body<{ message: string }>(res).message).toBe(
      said('en', 'loans.moveDay.notLent', {
        number: toHandOver.number,
        status: 'to_hand_over',
      }),
    );
    await moveDay(record.id, dayFrom(w.today, -1)).expect(400);
    await moveDay(record.id, dayFrom(w.today, 5), '').expect(400);
    expect((await list(w.org)).entries[0]).toMatchObject({
      number: record.number,
      daysLate: 3,
      dayMoves: 0,
    });

    // Saved, it answers nothing; the page reads again (review 58).
    res = await moveDay(record.id, dayFrom(w.today, 5)).expect(204);
    expect(res.body).toEqual({});
    // The day it already has.
    res = await moveDay(record.id, dayFrom(w.today, 5)).expect(400);
    expect(body<{ message: string }>(res).message).toContain(record.number);
    await moveDay(
      record.id,
      dayFrom(w.today, 6),
      'Asked for one more day',
    ).expect(204);

    const row = (await list(w.org)).entries.find(
      (entry) => entry.id === record.id,
    )!;
    expect(row).toMatchObject({
      expectedBack: dayFrom(w.today, 6),
      daysLate: null,
      dayMoves: 2,
    });
    expect((await list(w.org, '?due=late')).entries).toEqual([]);

    const detail = body<{
      lentRecord: {
        daysLate: number | null;
        dayMoves: { fromDay: string; toDay: string; reason: string }[];
      };
    }>(
      await w.org.agent.get(`/v1/lent-records/${record.id}`).expect(200),
    ).lentRecord;
    expect(detail.daysLate).toBeNull();
    expect(
      detail.dayMoves.map((move) => [move.fromDay, move.toDay, move.reason]),
    ).toEqual([
      [dayFrom(w.today, 5), dayFrom(w.today, 6), 'Asked for one more day'],
      [dayFrom(w.today, -3), dayFrom(w.today, 5), 'Show ran on'],
    ]);

    const audits = await db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, w.org.organizationId),
          eq(auditLog.action, 'lent_record.day_moved'),
        ),
      )
      .orderBy(asc(auditLog.id));
    expect(audits).toHaveLength(2);
    expect(JSON.stringify(audits)).not.toContain('Show ran on');
    expect(JSON.stringify(audits[0].payload)).toContain(dayFrom(w.today, -3));
    expect(JSON.stringify(audits[0].payload)).toContain(dayFrom(w.today, 5));
  });

  it('warns, in the preview, of each lot still with the holder that is not expired and expires before the new day, by the test Hand over reads, and the save answers nothing; an expired lot and a lot whose day is the new day get none (S12a, review 58)', async () => {
    const w = await world();
    for (const code of ['SOON', 'ON-DAY', 'GONE']) {
      await receive(w.org.agent, w.bottle, w.main, '2', {
        code,
        expiry: 'date',
        expiresAt: dayFrom(w.today, 100),
      });
    }
    const record = await lent(w, dayFrom(w.today, 10), [
      { variantId: w.bottle, quantity: '6' },
    ]);
    const newDay = dayFrom(w.today, 30);
    const expire = async (code: string, day: string) =>
      db
        .update(lots)
        .set({ expiresAt: day })
        .where(eq(lots.id, await lotOf(w.org, code)));
    await expire('SOON', dayFrom(w.today, 20));
    await expire('ON-DAY', newDay);
    await expire('GONE', dayFrom(w.today, -1));

    const preview = body<{
      moveDay: { warnings: { lotCode: string; expiresAt: string }[] };
    }>(
      await w.org.agent
        .get(`/v1/lent-records/${record.id}/move-day?expectedBack=${newDay}`)
        .expect(200),
    ).moveDay;
    expect(preview).toEqual({
      expectedBack: newDay,
      warnings: [
        {
          lineId: expect.any(String) as string,
          sku: 'BOTTLE',
          lotId: await lotOf(w.org, 'SOON'),
          lotCode: 'SOON',
          expiresAt: dayFrom(w.today, 20),
          stillWithThem: '2.0000',
        },
      ],
    });
    // Nothing written by the preview.
    expect((await list(w.org)).entries[0].dayMoves).toBe(0);

    // Saved, it answers nothing, the page reading the record again
    // (ADR-068; review 58), whose lot says what the warning said.
    const saved = await w.org.agent
      .post(`/v1/lent-records/${record.id}/move-day`)
      .send({ expectedBack: newDay, reason: 'Repair takes longer' })
      .expect(204);
    expect(saved.body).toEqual({});
    const reread = body<{
      lentRecord: {
        lines: { lots: { lotCode: string; expiresBeforeDue: boolean }[] }[];
      };
    }>(
      await w.org.agent.get(`/v1/lent-records/${record.id}`).expect(200),
    ).lentRecord;
    expect(
      reread.lines[0].lots
        .filter((lot) => lot.expiresBeforeDue)
        .map((lot) => lot.lotCode),
    ).toEqual(['SOON']);
    // A day before the lot's: no warning.
    const sooner = body<{ moveDay: { warnings: unknown[] } }>(
      await w.org.agent
        .get(
          `/v1/lent-records/${record.id}/move-day?expectedBack=${dayFrom(w.today, 15)}`,
        )
        .expect(200),
    ).moveDay;
    expect(sooner.warnings).toEqual([]);
  });

  it('counts Home’s Lent by the one filter it opens, the list with Lent chosen, and its late by the list’s Late; hidden until shown (S16a)', async () => {
    const w = await world();
    await lent(w, dayFrom(w.today, -2));
    await lent(w, dayFrom(w.today, -1));
    await lent(w, dayFrom(w.today, 3));
    await raise(w, [{ variantId: w.stand, quantity: '1' }]);

    const home = body<{
      cards: { kind: string }[];
      defaultLayout: { hidden: string[] };
    }>(await w.org.agent.get('/v1/home').expect(200));
    const tile = home.cards.find((card) => card.kind === 'lent');
    // The rows the tile opens, and those its late line opens.
    const opened = await list(w.org, '?status=lent');
    const late = await list(w.org, '?status=lent&due=late');
    expect(opened.entries).toHaveLength(3);
    expect(late.entries).toHaveLength(2);
    expect(tile).toEqual({
      kind: 'lent',
      hidden: true,
      count: opened.entries.length,
      late: late.entries.length,
      anyPoint: null,
    });
    expect(home.defaultLayout.hidden).toContain('lent');
  });

  it('reads a record’s moves in Movements by the record, in its words, and its holder and contact at the holder’s place on a lot’s page; the Activity log names the record (R10)', async () => {
    const w = await world();
    await receive(w.org.agent, w.bottle, w.main, '5', {
      code: 'BT-9',
      expiry: 'date',
      expiresAt: dayFrom(w.today, 200),
    });
    const record = await lent(w, dayFrom(w.today, 10), [
      { variantId: w.bottle, quantity: '3' },
    ]);
    const other = await lent(w, dayFrom(w.today, 10));
    const holder = await holderPlaceOf(app, w.org, w.acme);

    const moves = body<{
      entries: { reason: string; reasonDetail: string | null }[];
    }>(
      await w.org.agent
        .get(`/v1/stock/movements?lentRecordId=${record.id}`)
        .expect(200),
    ).entries;
    expect(moves.map((move) => [move.reason, move.reasonDetail])).toEqual([
      ['transfer', 'lent'],
    ]);
    const csv = (
      await w.org.agent
        .get(`/v1/stock/movements/export?lentRecordId=${record.id}`)
        .expect(200)
    ).text;
    expect(csv).toContain('Moved: lent');
    expect(csv).not.toContain(other.number);

    const trace = body<{
      balances: {
        locationId: string;
        quantity: string;
        lentOn: unknown[];
      }[];
    }>(
      await w.org.agent
        .get(`/v1/stock/lots/${await lotOf(w.org, 'BT-9')}/trace`)
        .expect(200),
    );
    const atHolder = trace.balances.find(
      (balance) => balance.locationId === holder,
    )!;
    expect(atHolder.lentOn).toEqual([
      {
        lentRecordId: record.id,
        number: record.number,
        kind: 'loan',
        partnerId: w.acme,
        holderName: 'Acme Retail',
        contact: 'Li Wei · 604-555-0142',
        expectedBack: dayFrom(w.today, 10),
        quantity: '3.0000',
      },
    ]);
    expect(
      trace.balances.find((balance) => balance.locationId === w.main)!.lentOn,
    ).toEqual([]);

    const activity = body<{
      entries: {
        action: string;
        resourceLabel: string | null;
        resourceTypeName: string | null;
      }[];
    }>(await w.org.agent.get('/v1/audit').expect(200)).entries;
    expect(
      activity.find(
        (entry) =>
          entry.action === 'lent_record.handed_over' &&
          entry.resourceLabel === `Acme Retail · ${record.number}`,
      ),
    ).toMatchObject({ resourceTypeName: 'Lent record' });
  });

  it('is listed with stock.view, the day moved with stock.move alone, and never across organizations (A3)', async () => {
    const w = await world();
    const record = await lent(w, dayFrom(w.today, 2));
    await customRole(app, w.org.organizationId, 'Looker', ['stock.view']);
    const looker = await addMember(app, w.org, 'looker@alpha.test', 'Looker');
    expect(
      body<Page>(await looker.get('/v1/lent-records').expect(200)).entries,
    ).toHaveLength(1);
    await looker.get('/v1/lent-records/export').expect(200);
    await looker
      .get(
        `/v1/lent-records/${record.id}/move-day?expectedBack=${dayFrom(w.today, 4)}`,
      )
      .expect(403);
    await looker
      .post(`/v1/lent-records/${record.id}/move-day`)
      .send({ expectedBack: dayFrom(w.today, 4), reason: 'Mine now' })
      .expect(403);

    const beta = await world('beta');
    expect((await list(beta.org)).entries).toEqual([]);
    await beta.org.agent
      .post(`/v1/lent-records/${record.id}/move-day`)
      .send({ expectedBack: dayFrom(w.today, 4), reason: 'Not ours' })
      .expect(404);
    const [kept] = await db
      .select({ expectedBack: lentRecords.expectedBack })
      .from(lentRecords)
      .where(eq(lentRecords.id, record.id));
    expect(kept.expectedBack).toBe(dayFrom(w.today, 2));
  });

  describe('the lookup, Recently opened and Movements’ document (R10)', () => {
    /** The top bar's lookup's groups, for `q`. */
    async function lookup(agent: Org['agent'], q: string) {
      return body<{
        groups: {
          kind: string;
          results: {
            id: string;
            title: string;
            detail: string | null;
            status: string | null;
            close: boolean;
          }[];
        }[];
      }>(await agent.get(`/v1/lookup?q=${encodeURIComponent(q)}`).expect(200))
        .groups;
    }

    it('finds a lent record by ours or the holder’s number, its holder beside it, a partner or our own people’s words, only with stock.view and never across organizations (A3)', async () => {
      const w = await world();
      const repair = body<{ lentRecord: { id: string; number: string } }>(
        await w.org.agent
          .post('/v1/lent-records')
          .send({
            partnerId: w.acme,
            purpose: 'repair',
            expectedBack: dayFrom(w.today, 10),
            theirReference: 'REP-4471',
            lines: [{ variantId: w.stand, quantity: '1' }],
          })
          .expect(201),
      ).lentRecord;
      const own = await raise(w, [{ variantId: w.stand, quantity: '1' }], {
        whoAndWhere: 'Maria, sales car',
      });

      const byNumber = await lookup(w.org.agent, repair.number);
      // Its series' prefix names its kind, so it comes first (ADR-073).
      expect(byNumber[0].kind).toBe('lentRecord');
      // The other record's number is a close match only, which the box
      // shows only when nothing matches as typed (#654).
      expect(byNumber[0].results.filter((result) => !result.close)).toEqual([
        expect.objectContaining({
          id: repair.id,
          title: repair.number,
          detail: 'Acme Retail',
          status: 'to_hand_over',
        }),
      ]);
      expect(
        (await lookup(w.org.agent, 'REP-4471'))
          .find((group) => group.kind === 'lentRecord')
          ?.results.filter((result) => !result.close),
      ).toEqual([expect.objectContaining({ id: repair.id })]);
      expect(
        (await lookup(w.org.agent, own.number))
          .find((group) => group.kind === 'lentRecord')
          ?.results.filter((result) => !result.close),
      ).toEqual([
        expect.objectContaining({ id: own.id, detail: 'Maria, sales car' }),
      ]);

      await customRole(app, w.org.organizationId, 'Orders only', [
        'orders.view',
      ]);
      const orders = await addMember(
        app,
        w.org,
        'orders@alpha.test',
        'Orders only',
      );
      expect(
        (await lookup(orders, repair.number)).some(
          (group) => group.kind === 'lentRecord',
        ),
      ).toBe(false);
      const beta = await world('beta');
      expect(
        (await lookup(beta.org.agent, repair.number)).some(
          (group) => group.kind === 'lentRecord',
        ),
      ).toBe(false);
    });

    it('remembers a lent record opened, named by its number and its holder, for whoever may still see it (A3)', async () => {
      const w = await world();
      const record = await raise(w, [{ variantId: w.stand, quantity: '1' }]);

      // recent_records_kind_check takes the kind (migration 0108).
      await w.org.agent
        .post('/v1/recent')
        .send({ kind: 'lentRecord', id: record.id })
        .expect(204);
      const { recent } = body<{
        recent: { kind: string; id: string; title: string; detail: string }[];
      }>(await w.org.agent.get('/v1/recent').expect(200));
      expect(recent[0]).toMatchObject({
        kind: 'lentRecord',
        id: record.id,
        title: record.number,
        detail: 'Acme Retail',
      });

      await customRole(app, w.org.organizationId, 'Orders only', [
        'orders.view',
      ]);
      const orders = await addMember(
        app,
        w.org,
        'orders@alpha.test',
        'Orders only',
      );
      await orders
        .post('/v1/recent')
        .send({ kind: 'lentRecord', id: record.id })
        .expect(403);
    });

    it('names the lent record as the document of each of its moves, and its export’s For, for a reader of Movements with stock.view alone', async () => {
      const w = await world();
      const record = await lent(w, dayFrom(w.today, 10));
      await customRole(app, w.org.organizationId, 'Looker', ['stock.view']);
      const looker = await addMember(app, w.org, 'looker@alpha.test', 'Looker');

      for (const agent of [w.org.agent, looker]) {
        const moves = body<{
          entries: {
            document: { kind: string; id: string; number: string } | null;
          }[];
        }>(
          await agent
            .get(`/v1/stock/movements?lentRecordId=${record.id}`)
            .expect(200),
        ).entries;
        expect(moves.map((move) => move.document)).toEqual([
          {
            kind: 'lentRecord',
            id: record.id,
            number: record.number,
            lentKind: 'loan',
            reportedFrom: null,
          },
        ]);
      }
      // The export's For says the same.
      const [header, row] = (
        await looker
          .get(`/v1/stock/movements/export?lentRecordId=${record.id}`)
          .expect(200)
      ).text
        .trim()
        .split('\n')
        .map((line) => line.split(','));
      expect(row[header.indexOf('For')]).toBe(record.number);
    });
  });
});
