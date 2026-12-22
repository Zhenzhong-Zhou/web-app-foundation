import type { INestApplication } from '@nestjs/common';
import { and, asc, eq, gt } from 'drizzle-orm';

import type { ErrorCode } from '../src/common/error-codes';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  countSheetLines,
  countSheets,
  products,
  productVariants,
  stockLevels,
  stockMovements,
} from '../src/database/schema';
import {
  addMember,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  customRole,
  registerOrganization,
} from './utils/fixtures';
import { lendToHolder } from './utils/holders';
import { item, receive } from './utils/reorder-world';
import type { authedAgent } from './utils/request';
import { resetDatabase } from './utils/reset-db';
import { type MessageId, said } from './utils/said';

type Agent = ReturnType<typeof authedAgent>;

interface Line {
  id: string;
  locationId: string;
  locationName: string | null;
  locationPath: string[];
  variantId: string;
  sku: string;
  lotId: string | null;
  lotCode: string | null;
  expiresAt: string | null;
  toCount: boolean;
  countedQuantity: string | null;
  bookQuantity?: string;
  bookReadAt?: string;
  difference?: string | null;
}

interface Sheet {
  id: string;
  number: string;
  status: string;
  locationId: string;
  locationName: string | null;
  locationPath: string[];
  lineCount: number;
  countedCount: number;
  startedByName: string;
  finishedAt: string | null;
  cancelledAt: string | null;
  cancelledByName: string | null;
  lines: Line[];
}

interface Entry {
  id: string;
  number: string;
  status: string;
  locationName: string | null;
  locationPath: string[];
  lineCount: number;
  countedCount: number;
  differences: number | null;
  startedAt: string;
  startedByName: string;
  submittedAt: string | null;
  submittedByName: string | null;
}

interface Page {
  entries: Entry[];
  nextCursor: string | null;
  counts: Record<string, number> | null;
}

/**
 * Count sheets started, listed, read and cancelled (ADR-101, R2, R3, R10,
 * R11): a place's stock listed as it is, blind while it is counted, one
 * open sheet over a place at a time.
 */
describe('Count sheets (e2e)', () => {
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
   * Main, its Zone B with two shelves, B-01 and B-02, and shelf A-03
   * beside the zone. On B-01, 10 STAND and 4 of SYRUP's lot L-1; on B-02,
   * 7.5 STAND; on A-03, 3 STAND; and BOX, once on B-02, gone since.
   */
  async function world(slug = 'alpha') {
    const org = await registerOrganization(app, slug);
    const place = (type: string, name: string, parentId?: string) =>
      createLocation(org.agent, { type, name, parentId });
    const main = await place('site', 'Main');
    const zone = await place('zone', 'Zone B', main);
    const b2 = await place('shelf', 'B-02', zone);
    const b1 = await place('shelf', 'B-01', zone);
    const a3 = await place('shelf', 'A-03', main);
    const stand = await item(org.agent, 'STAND');
    const syrup = await item(org.agent, 'SYRUP', true);
    const box = await item(org.agent, 'BOX');
    await receive(org.agent, stand, b1, '10');
    await receive(org.agent, syrup, b1, '4', {
      code: 'L-1',
      expiry: 'date',
      expiresAt: '2030-06-30',
    });
    await receive(org.agent, stand, b2, '7.5');
    await receive(org.agent, stand, a3, '3');
    await receive(org.agent, box, b2, '2');
    await adjust(org.agent, box, b2, '2');
    return { org, main, zone, b1, b2, a3, stand, syrup, box };
  }

  /** So many taken off a shelf, as a correction. */
  async function adjust(
    agent: Agent,
    variantId: string,
    fromLocationId: string,
    quantity: string,
  ) {
    await agent
      .post('/v1/stock/movements')
      .send({
        variantId,
        fromLocationId,
        quantity,
        reason: 'adjustment',
        note: 'Gone',
      })
      .expect(201);
  }

  const start = (agent: Agent, locationId: string) =>
    agent.post('/v1/count-sheets').send({ locationId });

  async function started(agent: Agent, locationId: string): Promise<Sheet> {
    const res = await start(agent, locationId).expect(201);
    return body<{ countSheet: Sheet }>(res).countSheet;
  }

  async function read(agent: Agent, id: string): Promise<Sheet> {
    const res = await agent.get(`/v1/count-sheets/${id}`).expect(200);
    return body<{ countSheet: Sheet }>(res).countSheet;
  }

  async function list(agent: Agent, query = ''): Promise<Page> {
    return body<Page>(await agent.get(`/v1/count-sheets${query}`).expect(200));
  }

  const preview = (agent: Agent, locationId: string) =>
    agent.get('/v1/count-sheets/preview').query({ locationId });

  /**
   * Start and the read before it give one refusal, its words and its code
   * (S5a), and nothing is kept.
   */
  async function refused(
    agent: Agent,
    locationId: string,
    code: ErrorCode,
    id: MessageId,
    values?: Parameters<typeof said>[2],
  ) {
    const before = await db.$count(countSheets);
    for (const res of [
      await preview(agent, locationId),
      await start(agent, locationId),
    ]) {
      expect(res.status, code).toBe(409);
      expect(body<object>(res), code).toMatchObject({
        code,
        message: said('en', id, values),
      });
    }
    expect(await db.$count(countSheets)).toBe(before);
  }

  /** A person with a role of these permissions alone. */
  async function holding(
    org: Awaited<ReturnType<typeof registerOrganization>>,
    name: string,
    keys: string[],
  ) {
    await customRole(app, org.organizationId, name, keys);
    return addMember(app, org, `${name.toLowerCase()}@alpha.example.com`, name);
  }

  const COUNTER = ['stock.view', 'stock.move', 'locations.view'];

  it('lists every stock row above zero at the place and under it, each with its book and when it was read (R2)', async () => {
    const w = await world();
    const from = Date.now();
    const sheet = await started(w.org.agent, w.main);

    expect(sheet).toMatchObject({
      number: 'CNT-000001',
      status: 'counting',
      locationId: w.main,
      locationName: 'Main',
      locationPath: [],
      lineCount: 4,
      countedCount: 0,
      finishedAt: null,
      cancelledAt: null,
    });
    // By shelf in the order of its path, then the item's code.
    expect(
      sheet.lines.map((line) => [
        [...line.locationPath, line.locationName].join(' › '),
        line.sku,
        line.lotCode,
        line.expiresAt,
        line.toCount,
        line.countedQuantity,
      ]),
    ).toEqual([
      ['Main › A-03', 'STAND', null, null, true, null],
      ['Main › Zone B › B-01', 'STAND', null, null, true, null],
      ['Main › Zone B › B-01', 'SYRUP', 'L-1', '2030-06-30', true, null],
      ['Main › Zone B › B-02', 'STAND', null, null, true, null],
    ]);

    // The lines are the stock rows: place, item, lot and quantity.
    const stock = await db
      .select({
        locationId: stockLevels.locationId,
        variantId: stockLevels.variantId,
        lotId: stockLevels.lotId,
        quantity: stockLevels.quantity,
      })
      .from(stockLevels)
      .where(
        and(
          eq(stockLevels.organizationId, w.org.organizationId),
          gt(stockLevels.quantity, '0'),
        ),
      )
      .orderBy(asc(stockLevels.locationId), asc(stockLevels.variantId));
    const kept = await db
      .select()
      .from(countSheetLines)
      .where(eq(countSheetLines.countSheetId, sheet.id))
      .orderBy(asc(countSheetLines.locationId), asc(countSheetLines.variantId));
    expect(
      kept.map((line) => ({
        locationId: line.locationId,
        variantId: line.variantId,
        lotId: line.lotId,
        quantity: line.bookQuantity,
      })),
    ).toEqual(stock);
    for (const line of kept) {
      expect(line.unitOfMeasure).toBe('each');
      expect(line.bookReadAt.getTime()).toBeGreaterThan(from - 5000);
      expect(line.bookReadAt.getTime()).toBeLessThan(Date.now() + 5000);
    }
  });

  it('lists one shelf alone, and the read before Start counts what Start then lists, keeping nothing (S5a)', async () => {
    const w = await world();
    for (const [place, lines] of [
      [w.b1, 2],
      [w.zone, 3],
      [w.main, 4],
    ] as const) {
      const res = await preview(w.org.agent, place).expect(200);
      expect(res.body).toEqual({ lines });
      expect(
        await db.$count(countSheets, eq(countSheets.status, 'counting')),
      ).toBe(0);

      const sheet = await started(w.org.agent, place);
      expect(sheet.lineCount).toBe(lines);
      expect(sheet.lines).toHaveLength(lines);
      await w.org.agent.post(`/v1/count-sheets/${sheet.id}/cancel`).expect(204);
    }
  });

  it('refuses a place that stands for whoever holds goods, a retired one, an empty one and one not of this organization, each in its own words', async () => {
    const w = await world();
    const acme = await createPartner(w.org.agent, { name: 'Acme Retail' });
    const held = await lendToHolder(app, w.org, {
      variantId: w.stand,
      fromLocationId: w.a3,
      quantity: '1',
      partnerId: acme,
    });
    await refused(
      w.org.agent,
      held,
      'count_sheet_place_holder',
      'countSheets.place.holder',
    );

    const empty = await createLocation(w.org.agent, {
      type: 'shelf',
      name: 'C-01',
      parentId: w.main,
    });
    await refused(
      w.org.agent,
      empty,
      'count_sheet_nothing_on_hand',
      'countSheets.place.empty',
    );

    await w.org.agent
      .patch(`/v1/locations/${w.a3}`)
      .send({ isActive: false })
      .expect(204);
    await refused(
      w.org.agent,
      w.a3,
      'count_sheet_place_retired',
      'countSheets.place.retired',
      { name: 'Main › A-03' },
    );

    // Another organization's place reads as unknown.
    const beta = await registerOrganization(app, 'beta');
    for (const res of [
      await preview(beta.agent, w.b1),
      await start(beta.agent, w.b1),
    ]) {
      expect(res.status).toBe(400);
      expect(body<{ message: string }>(res).message).toBe(
        said('en', 'stock.unknownLocation'),
      );
    }

    // No refusal took a number.
    expect((await started(w.org.agent, w.b1)).number).toBe('CNT-000001');
  });

  it('refuses a place with a retired place under it that still holds stock, naming the first by its path (S4b)', async () => {
    const w = await world();
    const retire = (id: string, isActive: boolean) =>
      w.org.agent.patch(`/v1/locations/${id}`).send({ isActive }).expect(204);
    await retire(w.b2, false);
    await retire(w.b1, false);
    for (const place of [w.main, w.zone]) {
      await refused(
        w.org.agent,
        place,
        'count_sheet_retired_place_inside',
        'countSheets.place.retiredInside',
        { name: 'Main › Zone B › B-01' },
      );
    }
    await retire(w.b1, true);
    await refused(
      w.org.agent,
      w.zone,
      'count_sheet_retired_place_inside',
      'countSheets.place.retiredInside',
      { name: 'Main › Zone B › B-02' },
    );

    // The other places one by one; and, once it holds nothing, the whole.
    await preview(w.org.agent, w.b1).expect(200);
    await retire(w.b2, true);
    await adjust(w.org.agent, w.stand, w.b2, '7.5');
    await retire(w.b2, false);
    expect((await started(w.org.agent, w.main)).lineCount).toBe(3);
  });

  it('refuses a place an open sheet covers, itself or one above or under it, naming the sheet, until it is closed (I3)', async () => {
    const w = await world();
    const sheet = await started(w.org.agent, w.zone);
    for (const place of [w.zone, w.main, w.b1]) {
      await refused(
        w.org.agent,
        place,
        'count_sheet_place_covered',
        'countSheets.place.covered',
        { number: sheet.number },
      );
    }
    // To review is open too.
    await toReview(sheet.id, w.org.userId);
    await refused(
      w.org.agent,
      w.main,
      'count_sheet_place_covered',
      'countSheets.place.covered',
      { number: sheet.number },
    );

    // A place beside it is free, and so is the place once it is cancelled.
    const beside = await started(w.org.agent, w.a3);
    expect(beside.number).toBe('CNT-000002');
    await w.org.agent.post(`/v1/count-sheets/${sheet.id}/cancel`).expect(204);
    expect((await started(w.org.agent, w.b1)).number).toBe('CNT-000003');
  });

  it('starts one sheet of two sent at once for one place, or for a place and the one above it', async () => {
    const w = await world();
    for (const [one, other] of [
      [w.b1, w.b1],
      [w.zone, w.b1],
    ]) {
      const both = await Promise.all([
        start(w.org.agent, one),
        start(w.org.agent, other),
      ]);
      expect(both.map((res) => res.status).sort()).toEqual([201, 409]);
      const won = both.find((res) => res.status === 201)!;
      const lost = both.find((res) => res.status === 409)!;
      const { countSheet } = body<{ countSheet: Sheet }>(won);
      expect(lost.body).toMatchObject({
        code: 'count_sheet_place_covered',
        message: said('en', 'countSheets.place.covered', {
          number: countSheet.number,
        }),
      });
      expect((await list(w.org.agent, '?status=open')).entries).toHaveLength(1);
      await w.org.agent
        .post(`/v1/count-sheets/${countSheet.id}/cancel`)
        .expect(204);
    }
  });

  it('takes 500 lines and refuses 501, saying how many (A4)', async () => {
    const w = await world();
    const shelf = await createLocation(w.org.agent, {
      type: 'shelf',
      name: 'Full',
      parentId: w.main,
    });
    const { organizationId } = w.org;
    const [product] = await db
      .insert(products)
      .values({ organizationId, name: 'Many', type: 'good' })
      .returning({ id: products.id });
    const many = await db
      .insert(productVariants)
      .values(
        Array.from({ length: 501 }, (_, index) => ({
          organizationId,
          productId: product.id,
          sku: `MANY-${index}`,
        })),
      )
      .returning({ id: productVariants.id });
    await db.insert(stockLevels).values(
      many.map(({ id }) => ({
        organizationId,
        variantId: id,
        locationId: shelf,
        quantity: '1',
      })),
    );
    await refused(
      w.org.agent,
      shelf,
      'count_sheet_too_many_lines',
      'countSheets.place.tooManyLines',
      { count: 501, max: 500 },
    );

    await db
      .update(stockLevels)
      .set({ quantity: '0' })
      .where(eq(stockLevels.variantId, many[0].id));
    expect((await started(w.org.agent, shelf)).lines).toHaveLength(500);
  });

  /** The sheet as Finish counting leaves it, until its route exists. */
  async function toReview(id: string, userId: string) {
    await db
      .update(countSheets)
      .set({ status: 'to_review', finishedAt: new Date(), finishedBy: userId })
      .where(eq(countSheets.id, id));
  }

  /** The sheet as Submit leaves it, until its route exists. */
  async function submitted(id: string, userId: string) {
    await db
      .update(countSheets)
      .set({
        status: 'submitted',
        submittedAt: new Date(),
        submittedBy: userId,
      })
      .where(eq(countSheets.id, id));
  }

  async function counted(id: string, countedQuantity: string, by: string) {
    await db
      .update(countSheetLines)
      .set({ countedQuantity, countedBy: by, countedAt: new Date() })
      .where(eq(countSheetLines.id, id));
  }

  it('holds no book and no difference while Counting, nor at To review for a role that only counts: the fields are absent (R3)', async () => {
    const w = await world();
    const counter = await holding(w.org, 'Counter', COUNTER);
    const first = await start(w.org.agent, w.b1).expect(201);
    const { countSheet: sheet } = body<{ countSheet: Sheet }>(first);
    await counted(sheet.lines[0].id, '9', w.org.userId);

    // Neither the fields nor the figures: 10 and 4 on the shelf, 1 short.
    const blind = (value: Sheet) => {
      expect(JSON.stringify(value)).not.toMatch(/book|difference|short/i);
      for (const line of value.lines) {
        expect(line).not.toHaveProperty('bookQuantity');
        expect(line).not.toHaveProperty('bookReadAt');
        expect(line).not.toHaveProperty('difference');
      }
    };
    blind(sheet);
    for (const agent of [w.org.agent, counter]) {
      const reading = await read(agent, sheet.id);
      blind(reading);
      expect(reading.countedCount).toBe(1);
      expect(reading.lines[0].countedQuantity).toBe('9.0000');
    }

    await toReview(sheet.id, w.org.userId);
    blind(await read(counter, sheet.id));
    const review = await read(w.org.agent, sheet.id);
    expect(
      review.lines.map((line) => [line.bookQuantity, line.difference]),
    ).toEqual([
      ['10.0000', '-1.0000'],
      ['4.0000', null],
    ]);

    await submitted(sheet.id, w.org.userId);
    expect((await read(counter, sheet.id)).lines[0]).toMatchObject({
      bookQuantity: '10.0000',
      difference: '-1.0000',
    });

    // Cancelled at review, it stays blind: its place may be counted again.
    const next = await started(w.org.agent, w.b2);
    await toReview(next.id, w.org.userId);
    await w.org.agent.post(`/v1/count-sheets/${next.id}/cancel`).expect(204);
    blind(await read(w.org.agent, next.id));
  });

  it('lists open sheets first, then the newest, with differences only once submitted, by status and a page at a time (R11)', async () => {
    const w = await world();
    const { agent, userId } = w.org;
    const one = await started(agent, w.b1);
    const two = await started(agent, w.b2);
    const three = await started(agent, w.a3);
    await counted(one.lines[0].id, '9', userId);
    await counted(one.lines[1].id, '4', userId);
    await toReview(one.id, userId);
    expect(
      (await list(agent)).entries.map((entry) => entry.differences),
    ).toEqual([null, null, null]);
    await submitted(one.id, userId);
    await agent.post(`/v1/count-sheets/${three.id}/cancel`).expect(204);
    const four = await started(agent, w.a3);

    const all = await list(agent);
    expect(all.entries.map((entry) => entry.number)).toEqual([
      four.number,
      two.number,
      three.number,
      one.number,
    ]);
    expect(all.counts).toEqual({ open: 2, submitted: 1, cancelled: 1, all: 4 });
    expect(all.nextCursor).toBeNull();
    const [, , , done] = all.entries;
    expect(done).toMatchObject({
      status: 'submitted',
      locationName: 'B-01',
      locationPath: ['Main', 'Zone B'],
      lineCount: 2,
      countedCount: 2,
      differences: 1,
      startedByName: one.startedByName,
      submittedByName: one.startedByName,
    });
    expect(done.submittedAt).not.toBeNull();
    expect(all.entries[0]).toMatchObject({
      status: 'counting',
      lineCount: 1,
      countedCount: 0,
      differences: null,
      submittedAt: null,
      submittedByName: null,
    });

    const numbers = async (query: string) =>
      (await list(agent, query)).entries.map((entry) => entry.number);
    expect(await numbers('?status=open')).toEqual([four.number, two.number]);
    expect(await numbers('?status=counting')).toEqual([
      four.number,
      two.number,
    ]);
    expect(await numbers('?status=to_review')).toEqual([]);
    expect(await numbers('?status=submitted')).toEqual([one.number]);
    expect(await numbers('?status=cancelled')).toEqual([three.number]);
    await agent.get('/v1/count-sheets?status=closed').expect(400);

    // A page at a time, each sheet once, the counts beside the first.
    const paged: string[] = [];
    let cursor: string | null = '';
    while (cursor !== null) {
      const page: Page = await list(
        agent,
        `?limit=1${cursor && `&cursor=${cursor}`}`,
      );
      expect(page.counts === null).toBe(cursor !== '');
      paged.push(...page.entries.map((entry) => entry.number));
      cursor = page.nextCursor;
    }
    expect(paged).toEqual(all.entries.map((entry) => entry.number));
  });

  it('cancels a sheet Counting or To review, writing nothing and keeping its number, and refuses one submitted or cancelled (R10)', async () => {
    const w = await world();
    const { agent, userId } = w.org;
    const movements = await db.$count(stockMovements);
    const cancel = (id: string) => agent.post(`/v1/count-sheets/${id}/cancel`);

    const one = await started(agent, w.b1);
    await counted(one.lines[0].id, '9', userId);
    await cancel(one.id).expect(204);
    const gone = await read(agent, one.id);
    expect(gone).toMatchObject({
      number: 'CNT-000001',
      status: 'cancelled',
      cancelledByName: one.startedByName,
      countedCount: 1,
    });
    expect(gone.cancelledAt).not.toBeNull();
    expect(await db.$count(stockMovements)).toBe(movements);

    const two = await started(agent, w.b1);
    expect(two.number).toBe('CNT-000002');
    await toReview(two.id, userId);
    await cancel(two.id).expect(204);

    const three = await started(agent, w.b1);
    await toReview(three.id, userId);
    await submitted(three.id, userId);
    for (const [sheet, status] of [
      [two, 'cancelled'],
      [three, 'submitted'],
    ] as const) {
      const res = await cancel(sheet.id).expect(409);
      expect(body<{ message: string }>(res).message).toBe(
        said('en', 'countSheets.cannotCancel', {
          number: sheet.number,
          status,
        }),
      );
      expect((await read(agent, sheet.id)).status).toBe(status);
    }
  });

  it('is started, looked up and cancelled by whoever may correct counts, and read by whoever sees stock, a place unnamed without locations.view', async () => {
    const w = await world();
    const counter = await holding(w.org, 'Counter', COUNTER);
    await preview(counter, w.b1).expect(403);
    await start(counter, w.b1).expect(403);
    const sheet = await started(w.org.agent, w.b1);
    await counter.post(`/v1/count-sheets/${sheet.id}/cancel`).expect(403);

    const reader = await holding(w.org, 'Reader', ['stock.view']);
    const unnamed = { locationName: null, locationPath: [] };
    const reading = await read(reader, sheet.id);
    expect(reading).toMatchObject(unnamed);
    for (const line of reading.lines) expect(line).toMatchObject(unnamed);
    expect((await list(reader)).entries[0]).toMatchObject(unnamed);
    expect((await read(counter, sheet.id)).locationName).toBe('B-01');

    // Another organization reads none of it.
    const beta = await registerOrganization(app, 'beta');
    await beta.agent.get(`/v1/count-sheets/${sheet.id}`).expect(404);
    await beta.agent.post(`/v1/count-sheets/${sheet.id}/cancel`).expect(404);
    expect(await list(beta.agent)).toEqual({
      entries: [],
      nextCursor: null,
      counts: { open: 0, submitted: 0, cancelled: 0, all: 0 },
    });
  });

  it('has a row in the Activity log for started and for cancelled, by its number, with no book quantity in it (R9)', async () => {
    const w = await world();
    const sheet = await started(w.org.agent, w.b1);
    await w.org.agent.post(`/v1/count-sheets/${sheet.id}/cancel`).expect(204);

    const rows = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.resourceId, sheet.id))
      .orderBy(asc(auditLog.id));
    expect(
      rows.map(({ action, resourceType, resourceLabel }) => [
        action,
        resourceType,
        resourceLabel,
      ]),
    ).toEqual([
      ['count_sheet.started', 'count_sheet', 'CNT-000001'],
      ['count_sheet.cancelled', 'count_sheet', 'CNT-000001'],
    ]);
    expect(rows[0].payload).toEqual({
      locationId: { id: w.b1, label: 'B-01' },
      lines: 2,
    });
  });
});
