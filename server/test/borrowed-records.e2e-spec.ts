import type { INestApplication } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  borrowedRecords,
  stockLevels,
  stockMovements,
  valuationPools,
} from '../src/database/schema';
import { keptAndWorkedOut, todayFor } from './utils/code-facts';
import {
  addMember,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  customRole,
  registerOrganization,
} from './utils/fixtures';
import { item, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';

type Org = Awaited<ReturnType<typeof registerOrganization>>;

interface Line {
  id: string;
  variantId: string | null;
  sku: string | null;
  description: string;
  lotOrSerial: string | null;
  locationId: string;
  quantity: string;
  givenBack: string;
  lostOrDamaged: string;
  stillHere: string;
}

interface BorrowedRecord {
  id: string;
  number: string;
  status: string;
  partnerId: string;
  partnerName: string;
  purpose: string;
  giveBackBy: string;
  daysLate: number | null;
  conditionOnArrival: string | null;
  lines: Line[];
  settlements: {
    outcome: string;
    whatHappened: string | null;
    ownerToldOn: string | null;
    lines: { lineId: string; quantity: string }[];
  }[];
}

interface Page {
  entries: {
    id: string;
    number: string;
    status: string;
    giveBackBy: string;
    daysLate: number | null;
    quantities: {
      unitOfMeasure: string | null;
      quantity: string;
      stillHere: string;
    }[];
    lineCount: number;
  }[];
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
 * Borrowed records (ADR-099, R7, Q2a): another party's goods kept here,
 * outside stock; given back in parts, lost or damaged here with the day
 * the owner was told (E6), closed at none still here; the Borrowed tab's
 * reads, late as a lent record is; the lookup, Recently opened, the
 * Activity log and Home's Borrowed tile (S16a).
 */
describe('Borrowed records (e2e)', () => {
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

  /** Pacific Labs; Main › Lab bench; STAND, 10 of it ours at Main. */
  async function world(slug = 'alpha') {
    const org = await registerOrganization(app, slug);
    const labs = await createPartner(org.agent, { name: 'Pacific Labs' });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const bench = await createLocation(org.agent, {
      type: 'zone',
      name: 'Lab bench',
      parentId: main,
    });
    const stand = await item(org.agent, 'STAND');
    await receive(org.agent, stand, bench, '10');
    const today = await todayFor(db, org.organizationId);
    return { org, labs, main, bench, stand, today };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /** A STAND of theirs and an analyser in words, kept on the lab bench. */
  async function record(
    w: World,
    extra: Record<string, unknown> = {},
  ): Promise<BorrowedRecord> {
    return body<{ borrowedRecord: BorrowedRecord }>(
      await w.org.agent
        .post('/v1/borrowed-records')
        .send({
          partnerId: w.labs,
          purpose: 'to_use',
          giveBackBy: dayFrom(w.today, 10),
          contact: 'Dr. Chen · 604-555-0177',
          theirReference: 'Loan 7731',
          conditionOnArrival: 'Good, with its case and power cord.',
          lines: [
            { variantId: w.stand, quantity: '3', locationId: w.bench },
            {
              description: 'Moisture analyser, model MA-50',
              lotOrSerial: 'SN 48-2231',
              quantity: '1',
              locationId: w.bench,
            },
          ],
          ...extra,
        })
        .expect(201),
    ).borrowedRecord;
  }

  async function read(w: World, id: string) {
    return body<{ borrowedRecord: BorrowedRecord }>(
      await w.org.agent.get(`/v1/borrowed-records/${id}`).expect(200),
    ).borrowedRecord;
  }

  async function list(org: Org, query = ''): Promise<Page> {
    return body<Page>(
      await org.agent.get(`/v1/borrowed-records${query}`).expect(200),
    );
  }

  /** The day to give back set as the clock would leave it. */
  async function setDue(id: string, due: string) {
    await db
      .update(borrowedRecords)
      .set({ giveBackBy: due })
      .where(eq(borrowedRecords.id, id));
  }

  /**
   * Stock and every count as they stand: each pile, how many movements,
   * the value pools, the kept counts (ADR-095), Stock's rows and their
   * counts.
   */
  async function standing(w: World) {
    const organizationId = w.org.organizationId;
    const levels = await db
      .select({
        locationId: stockLevels.locationId,
        variantId: stockLevels.variantId,
        quantity: stockLevels.quantity,
      })
      .from(stockLevels)
      .where(eq(stockLevels.organizationId, organizationId))
      .orderBy(asc(stockLevels.locationId), asc(stockLevels.variantId));
    const movements = await db
      .select({ id: stockMovements.id })
      .from(stockMovements)
      .where(eq(stockMovements.organizationId, organizationId));
    const pools = await db
      .select()
      .from(valuationPools)
      .where(eq(valuationPools.organizationId, organizationId))
      .orderBy(asc(valuationPools.id));
    const { kept } = await keptAndWorkedOut(db, organizationId);
    const get = async (path: string) =>
      body<unknown>(await w.org.agent.get(path).expect(200));
    return {
      levels,
      movements: movements.length,
      pools,
      kept,
      codes: await get('/v1/stock/by-code'),
      counts: await get('/v1/stock/by-code/counts'),
    };
  }

  it('records another party’s goods numbered BW-, an item or words with its lot or serial and its place, and no stock row, count or value changes as it is recorded, given back in parts and lost or damaged here, closed at none still here (R7, E6, Q2a)', async () => {
    const w = await world();
    const before = await standing(w);

    const borrowed = await record(w);
    expect(borrowed).toMatchObject({
      number: 'BW-000001',
      status: 'borrowed',
      partnerId: w.labs,
      partnerName: 'Pacific Labs',
      purpose: 'to_use',
      giveBackBy: dayFrom(w.today, 10),
      daysLate: null,
      conditionOnArrival: 'Good, with its case and power cord.',
      settlements: [],
    });
    const [stand, analyser] = borrowed.lines;
    expect(stand).toMatchObject({
      variantId: w.stand,
      sku: 'STAND',
      description: 'STAND',
      lotOrSerial: null,
      locationId: w.bench,
      quantity: '3.0000',
      stillHere: '3.0000',
    });
    expect(analyser).toMatchObject({
      variantId: null,
      sku: null,
      description: 'Moisture analyser, model MA-50',
      lotOrSerial: 'SN 48-2231',
      stillHere: '1.0000',
    });
    expect(await standing(w)).toEqual(before);

    // Given back in parts.
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({ lines: [{ lineId: stand.id, quantity: '2' }] })
      .expect(204);
    // More than is still here is refused at its line, nothing written.
    const over = await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({ lines: [{ lineId: stand.id, quantity: '2' }] })
      .expect(409);
    expect(body<{ message: string }>(over).message).toBe(
      said('en', 'loans.borrowed.moreThanHere', { count: '1', what: 'STAND' }),
    );
    // Lost or damaged here, with what happened and the day the owner was
    // told; a day after today is refused.
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/lost-or-damaged`)
      .send({
        lines: [{ lineId: analyser.id, quantity: '1' }],
        whatHappened: 'Dropped; the display is cracked.',
        ownerToldOn: dayFrom(w.today, 1),
      })
      .expect(400);
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/lost-or-damaged`)
      .send({
        lines: [{ lineId: analyser.id, quantity: '1' }],
        whatHappened: 'Dropped; the display is cracked.',
        ownerToldOn: w.today,
      })
      .expect(204);

    const partly = await read(w, borrowed.id);
    expect(partly.status).toBe('borrowed');
    expect(
      partly.lines.map((line) => [
        line.givenBack,
        line.lostOrDamaged,
        line.stillHere,
      ]),
    ).toEqual([
      ['2.0000', '0.0000', '1.0000'],
      ['0.0000', '1.0000', '0.0000'],
    ]);
    expect(partly.settlements).toEqual([
      expect.objectContaining({
        outcome: 'lost_or_damaged',
        whatHappened: 'Dropped; the display is cracked.',
        ownerToldOn: w.today,
        lines: [{ lineId: analyser.id, quantity: '1.0000' }],
      }),
      expect.objectContaining({
        outcome: 'given_back',
        whatHappened: null,
        ownerToldOn: null,
        lines: [{ lineId: stand.id, quantity: '2.0000' }],
      }),
    ]);

    // The last one given back: the record closes itself.
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({ lines: [{ lineId: stand.id, quantity: '1' }] })
      .expect(204);
    expect((await read(w, borrowed.id)).status).toBe('closed');
    const closed = await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({ lines: [{ lineId: stand.id, quantity: '1' }] })
      .expect(409);
    // What to do next, as every refusal says (review 61).
    expect(body<{ message: string }>(closed).message).toBe(
      'BW-000001 is closed: nothing of it is still here. Undo its last step to change it.',
    );

    expect(await standing(w)).toEqual(before);

    // Audited with its owner, why and day, and what as items; the
    // condition, the contact, the note and what happened stay out
    // (ADR-018).
    const entries = await db
      .select({ action: auditLog.action, payload: auditLog.payload })
      .from(auditLog)
      .where(eq(auditLog.resourceId, borrowed.id))
      .orderBy(asc(auditLog.id));
    expect(entries.map((entry) => entry.action)).toEqual([
      'borrowed_record.created',
      'borrowed_record.given_back',
      'borrowed_record.lost_or_damaged',
      'borrowed_record.given_back',
    ]);
    expect(entries[0].payload).toMatchObject({
      partnerId: { id: w.labs, label: 'Pacific Labs' },
      purpose: 'to_use',
      giveBackBy: dayFrom(w.today, 10),
      items: ['STAND 3', 'Moisture analyser, model MA-50 1'],
    });
    expect(entries[2].payload).toMatchObject({ ownerToldOn: w.today });
    expect(entries[3].payload).toMatchObject({ closed: true });
    const kept = JSON.stringify(entries);
    expect(kept).not.toContain('power cord');
    expect(kept).not.toContain('Dr. Chen');
    expect(kept).not.toContain('cracked');
  });

  it('refuses Other with no note, an item and words or neither, a day already past, a retired partner, another organization’s partner, item or place, and a line twice or not on the record, each saying what to do, saving nothing (R7)', async () => {
    const w = await world();
    const other = await world('beta');
    const refused = async (extra: Record<string, unknown>, status = 400) =>
      body<{ message: string }>(
        await w.org.agent
          .post('/v1/borrowed-records')
          .send({
            partnerId: w.labs,
            purpose: 'to_use',
            giveBackBy: dayFrom(w.today, 10),
            lines: [{ variantId: w.stand, quantity: '1', locationId: w.bench }],
            ...extra,
          })
          .expect(status),
      ).message;

    expect(await refused({ purpose: 'other' })).toBe(
      said('en', 'loans.borrowed.otherNeedsNote'),
    );
    expect(
      await refused({
        lines: [
          {
            variantId: w.stand,
            description: 'Stand',
            quantity: '1',
            locationId: w.bench,
          },
        ],
      }),
    ).toBe(said('en', 'loans.borrowed.itemOrWords'));
    expect(
      await refused({ lines: [{ quantity: '1', locationId: w.bench }] }),
    ).toBe(said('en', 'loans.borrowed.itemOrWords'));
    expect(await refused({ giveBackBy: dayFrom(w.today, -1) })).toBe(
      said('en', 'loans.dayPast'),
    );
    expect(await refused({ partnerId: other.labs })).toBe(
      said('en', 'loans.suchPartner'),
    );
    expect(
      await refused({
        lines: [{ variantId: other.stand, quantity: '1', locationId: w.bench }],
      }),
    ).toBe(said('en', 'loans.suchItem'));
    expect(
      await refused({
        lines: [{ variantId: w.stand, quantity: '1', locationId: other.bench }],
      }),
    ).toBe(said('en', 'locations.suchLocation'));
    await w.org.agent
      .patch(`/v1/partners/${w.labs}`)
      .send({ isActive: false })
      .expect(204);
    expect(await refused({}, 409)).toBe(
      said('en', 'loans.borrowed.partnerRetired', { name: 'Pacific Labs' }),
    );
    // Nothing was saved, and no number was taken.
    expect((await list(w.org)).entries).toEqual([]);
    await w.org.agent
      .patch(`/v1/partners/${w.labs}`)
      .send({ isActive: true })
      .expect(204);
    const borrowed = await record(w);
    expect(borrowed.number).toBe('BW-000001');

    const [stand] = borrowed.lines;
    const twice = await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({
        lines: [
          { lineId: stand.id, quantity: '1' },
          { lineId: stand.id, quantity: '1' },
        ],
      })
      .expect(400);
    expect(body<{ message: string }>(twice).message).toBe(
      said('en', 'loans.borrowed.lineTwice', { what: 'STAND' }),
    );
    const notOurs = (await record(other)).lines[0];
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({ lines: [{ lineId: notOurs.id, quantity: '1' }] })
      .expect(400);
    // What happened is required for lost or damaged.
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/lost-or-damaged`)
      .send({
        lines: [{ lineId: stand.id, quantity: '1' }],
        ownerToldOn: w.today,
      })
      .expect(400);
    expect((await read(w, borrowed.id)).settlements).toEqual([]);
  });

  it('lists the longest late first, then the soonest due, then the closed; Late and Due to give back within 7 days by the organization’s days, late the day after its day and never on it, each quick filter counted with the others kept (R7, R8, E2)', async () => {
    const w = await world();
    const twoLate = await record(w);
    await setDue(twoLate.id, dayFrom(w.today, -2));
    const oneLate = await record(w);
    await setDue(oneLate.id, dayFrom(w.today, -1));
    const dueToday = await record(w);
    await setDue(dueToday.id, w.today);
    const later = await record(w, { giveBackBy: dayFrom(w.today, 30) });
    const done = await record(w, { purpose: 'to_show' });
    await w.org.agent
      .post(`/v1/borrowed-records/${done.id}/give-back`)
      .send({
        lines: done.lines.map((line) => ({
          lineId: line.id,
          quantity: line.quantity,
        })),
      })
      .expect(204);

    const all = await list(w.org);
    expect(all.entries.map((entry) => entry.id)).toEqual([
      twoLate.id,
      oneLate.id,
      dueToday.id,
      later.id,
      done.id,
    ]);
    expect(all.entries.map((entry) => entry.daysLate)).toEqual([
      2,
      1,
      null,
      null,
      null,
    ]);
    expect(all.counts).toEqual({
      late: 2,
      soon: 1,
      borrowed: 4,
      closed: 1,
      cancelled: 0,
      all: 5,
    });
    // Quantities by unit, lines of words with none, never added.
    expect(all.entries[0]).toMatchObject({
      lineCount: 2,
      quantities: [
        { unitOfMeasure: 'each', quantity: '3.0000', stillHere: '3.0000' },
        { unitOfMeasure: null, quantity: '1.0000', stillHere: '1.0000' },
      ],
    });

    expect(
      (await list(w.org, '?due=late')).entries.map((entry) => entry.id),
    ).toEqual([twoLate.id, oneLate.id]);
    expect(
      (await list(w.org, '?due=soon')).entries.map((entry) => entry.id),
    ).toEqual([dueToday.id]);
    expect(
      (await list(w.org, '?status=closed')).entries.map((entry) => entry.id),
    ).toEqual([done.id]);
    // Counts keep the other filters: why.
    expect((await list(w.org, '?purpose=to_show')).counts).toEqual({
      late: 0,
      soon: 0,
      borrowed: 0,
      closed: 1,
      cancelled: 0,
      all: 1,
    });
    // The day recorded: all of them today.
    expect(
      (await list(w.org, `?from=${w.today}&to=${w.today}`)).entries,
    ).toHaveLength(5);
    expect(
      (await list(w.org, `?to=${dayFrom(w.today, -1)}`)).entries,
    ).toHaveLength(0);
    // A page at a time, by the cursor.
    const first = await list(w.org, '?limit=2');
    const second = await list(w.org, `?limit=2&cursor=${first.nextCursor}`);
    expect(second.counts).toBeNull();
    expect(second.entries.map((entry) => entry.id)).toEqual([
      dueToday.id,
      later.id,
    ]);

    // Its record says it as the list does.
    expect((await read(w, twoLate.id)).daysLate).toBe(2);
  });

  it('finds a record by its number or the owner’s, its owner, an item on it, a line’s words and its lot or serial, and exports what the filters keep as CSV, a line for each unit (R8, ADR-056, ADR-057)', async () => {
    const w = await world();
    const borrowed = await record(w);
    const plain = await record(w, {
      theirReference: undefined,
      lines: [
        { description: 'Display case', quantity: '2', locationId: w.main },
      ],
    });
    const found = async (q: string) =>
      (await list(w.org, `?search=${encodeURIComponent(q)}`)).entries.map(
        (entry) => entry.id,
      );

    expect(await found(borrowed.number)).toEqual([borrowed.id]);
    expect(await found('Loan 7731')).toEqual([borrowed.id]);
    expect((await found('Pacific')).sort()).toEqual(
      [borrowed.id, plain.id].sort(),
    );
    expect(await found('STAND')).toEqual([borrowed.id]);
    expect(await found('analyser')).toEqual([borrowed.id]);
    expect(await found('48-2231')).toEqual([borrowed.id]);
    expect(await found('Display')).toEqual([plain.id]);

    const [header, ...rows] = (
      await w.org.agent
        .get(`/v1/borrowed-records/export?search=${borrowed.number}`)
        .expect(200)
    ).text
      .trim()
      .split(/\r?\n/)
      .map((line) => line.split(','));
    expect(header).toEqual([
      'Number',
      'Status',
      'Partner',
      'Why',
      'Give back by',
      'Days late',
      'Quantity',
      'Still here',
      'Unit',
      'Lines',
      'Recorded',
    ]);
    expect(rows).toEqual([
      [
        borrowed.number,
        'Borrowed',
        'Pacific Labs',
        'To use',
        dayFrom(w.today, 10),
        '',
        '3',
        '3',
        'each',
        '2',
        w.today,
      ],
      [
        borrowed.number,
        'Borrowed',
        'Pacific Labs',
        'To use',
        dayFrom(w.today, 10),
        '',
        '1',
        '1',
        '',
        '2',
        w.today,
      ],
    ]);
  });

  it('keeps the records borrowed from a partner, in the list, its counts and its export, as its page reads them: the first five of seven, late first, the heading’s count the rows See all shows; never another owner’s (S22a)', async () => {
    const w = await world();
    const acme = await createPartner(w.org.agent, { name: 'Acme Retail' });
    const days = [12, -4, 3, 9, -1, 20, 6];
    const fromLabs: BorrowedRecord[] = [];
    for (const due of days) {
      const borrowed = await record(w);
      await setDue(borrowed.id, dayFrom(w.today, due));
      fromLabs.push(borrowed);
    }
    const cancelled = await record(w);
    await w.org.agent
      .post(`/v1/borrowed-records/${cancelled.id}/cancel`)
      .send({ reason: 'Recorded twice' })
      .expect(204);
    await record(w, { partnerId: acme });
    const inOrder = days
      .map((due, index) => ({ due, id: fromLabs[index].id }))
      .sort((a, b) => a.due - b.due)
      .map((each) => each.id);
    const ids = (page: Page) => page.entries.map((entry) => entry.id);

    const section = await list(
      w.org,
      `?partnerId=${w.labs}&status=borrowed&limit=5`,
    );
    expect(ids(section)).toEqual(inOrder.slice(0, 5));
    expect(section.entries[0]).toMatchObject({ daysLate: 4 });
    expect(section.nextCursor).not.toBeNull();
    expect(section.counts).toMatchObject({
      borrowed: 7,
      cancelled: 1,
      late: 2,
      all: 8,
    });

    const all = await list(w.org, `?partnerId=${w.labs}&status=borrowed`);
    expect(ids(all)).toEqual(inOrder);
    expect(all.entries).toHaveLength(section.counts!.borrowed);
    expect((await list(w.org, `?partnerId=${acme}`)).counts).toMatchObject({
      all: 1,
      borrowed: 1,
    });

    // Two units a record, so two lines each, the header aside.
    const csv = await w.org.agent
      .get(`/v1/borrowed-records/export?partnerId=${w.labs}&status=borrowed`)
      .expect(200);
    expect(csv.text.trim().split(/\r?\n/)).toHaveLength(1 + 7 * 2);

    await w.org.agent.get('/v1/borrowed-records?partnerId=labs').expect(400);
  });

  it('counts Home’s Borrowed by the one filter it opens, the Borrowed tab with Borrowed chosen, and its late by the tab’s Late; hidden until shown (S16a)', async () => {
    const w = await world();
    const late = await record(w);
    await setDue(late.id, dayFrom(w.today, -3));
    await record(w);
    const done = await record(w, {
      lines: [{ description: 'Cable', quantity: '1', locationId: w.main }],
    });
    await w.org.agent
      .post(`/v1/borrowed-records/${done.id}/give-back`)
      .send({ lines: [{ lineId: done.lines[0].id, quantity: '1' }] })
      .expect(204);

    const home = body<{
      cards: { kind: string }[];
      defaultLayout: { hidden: string[] };
    }>(await w.org.agent.get('/v1/home').expect(200));
    const tile = home.cards.find((card) => card.kind === 'borrowed');
    const opened = await list(w.org, '?status=borrowed');
    const lateOnes = await list(w.org, '?status=borrowed&due=late');
    expect(opened.entries).toHaveLength(2);
    expect(lateOnes.entries).toHaveLength(1);
    expect(tile).toEqual({
      kind: 'borrowed',
      hidden: true,
      count: opened.entries.length,
      late: lateOnes.entries.length,
      anyPoint: null,
    });
    expect(home.defaultLayout.hidden).toContain('borrowed');
  });

  it('is read with stock.view, recorded and given back with stock.move, lost or damaged with stock.adjust, and never across organizations (A3)', async () => {
    const w = await world();
    const borrowed = await record(w);
    const [stand] = borrowed.lines;

    await customRole(app, w.org.organizationId, 'Looker', ['stock.view']);
    const looker = await addMember(app, w.org, 'looker@alpha.test', 'Looker');
    expect(
      body<Page>(await looker.get('/v1/borrowed-records').expect(200)).entries,
    ).toHaveLength(1);
    await looker.get(`/v1/borrowed-records/${borrowed.id}`).expect(200);
    await looker.get('/v1/borrowed-records/export').expect(200);
    await looker
      .post('/v1/borrowed-records')
      .send({
        partnerId: w.labs,
        purpose: 'to_use',
        giveBackBy: dayFrom(w.today, 3),
        lines: [{ variantId: w.stand, quantity: '1', locationId: w.bench }],
      })
      .expect(403);

    await customRole(app, w.org.organizationId, 'Mover', [
      'stock.view',
      'stock.move',
    ]);
    const mover = await addMember(app, w.org, 'mover@alpha.test', 'Mover');
    await mover
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({ lines: [{ lineId: stand.id, quantity: '1' }] })
      .expect(204);
    await mover
      .post(`/v1/borrowed-records/${borrowed.id}/lost-or-damaged`)
      .send({
        lines: [{ lineId: stand.id, quantity: '1' }],
        whatHappened: 'Dropped',
        ownerToldOn: w.today,
      })
      .expect(403);

    const beta = await world('beta');
    expect((await list(beta.org)).entries).toEqual([]);
    await beta.org.agent.get(`/v1/borrowed-records/${borrowed.id}`).expect(404);
    await beta.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({ lines: [{ lineId: stand.id, quantity: '1' }] })
      .expect(404);
    expect((await read(w, borrowed.id)).lines[0].givenBack).toBe('1.0000');
  });

  describe('the lookup, Recently opened and the Activity log (R10)', () => {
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

    it('finds a borrowed record by ours or the owner’s number, its owner beside it, only with stock.view and never across organizations (A3)', async () => {
      const w = await world();
      const borrowed = await record(w);

      const byNumber = await lookup(w.org.agent, borrowed.number);
      // Its series' prefix names its kind, so it comes first (ADR-073).
      expect(byNumber[0].kind).toBe('borrowedRecord');
      expect(byNumber[0].results.filter((result) => !result.close)).toEqual([
        expect.objectContaining({
          id: borrowed.id,
          title: borrowed.number,
          detail: 'Pacific Labs',
          status: 'borrowed',
        }),
      ]);
      expect(
        (await lookup(w.org.agent, 'Loan 7731'))
          .find((group) => group.kind === 'borrowedRecord')
          ?.results.filter((result) => !result.close),
      ).toEqual([expect.objectContaining({ id: borrowed.id })]);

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
        (await lookup(orders, borrowed.number)).some(
          (group) => group.kind === 'borrowedRecord',
        ),
      ).toBe(false);
      const beta = await world('beta');
      expect(
        (await lookup(beta.org.agent, borrowed.number)).some(
          (group) => group.kind === 'borrowedRecord',
        ),
      ).toBe(false);
    });

    it('remembers a borrowed record opened, named by its number and its owner, for whoever may still see it; the Activity log names it the same way (A3)', async () => {
      const w = await world();
      const borrowed = await record(w);

      // recent_records_kind_check takes the kind (migration 0109).
      await w.org.agent
        .post('/v1/recent')
        .send({ kind: 'borrowedRecord', id: borrowed.id })
        .expect(204);
      const { recent } = body<{
        recent: { kind: string; id: string; title: string; detail: string }[];
      }>(await w.org.agent.get('/v1/recent').expect(200));
      expect(recent[0]).toMatchObject({
        kind: 'borrowedRecord',
        id: borrowed.id,
        title: borrowed.number,
        detail: 'Pacific Labs',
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
        .send({ kind: 'borrowedRecord', id: borrowed.id })
        .expect(403);

      const activity = body<{
        entries: {
          action: string;
          resourceLabel: string | null;
          resourceTypeName: string | null;
          actionName: string;
        }[];
      }>(await w.org.agent.get('/v1/audit').expect(200)).entries;
      expect(
        activity.find(
          (entry) =>
            entry.action === 'borrowed_record.created' &&
            entry.resourceLabel === `Pacific Labs · ${borrowed.number}`,
        ),
      ).toMatchObject({ resourceTypeName: 'Borrowed record' });

      // Numbering's last number read from the records (ADR-073).
      const numbering = body<{
        numbering: { borrowedRecord: { last: string | null } };
      }>(await w.org.agent.get('/v1/organization/numbering').expect(200));
      expect(numbering.numbering.borrowedRecord.last).toBe(borrowed.number);
    });
  });
});
