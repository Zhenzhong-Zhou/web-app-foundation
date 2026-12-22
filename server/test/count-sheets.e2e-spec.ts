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
  countedByName: string | null;
  countedAt: string | null;
  countedAgain: boolean;
  result?: string;
  quantityNow?: string;
  moved?: boolean;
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
  finishedByName: string | null;
  totals?: Record<string, number>;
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
 * Count sheets started, listed, read, counted, sent back and cancelled
 * (ADR-101, R2 to R5, R10, R11): a place's stock listed as it is, blind
 * while it is counted, one open sheet over a place at a time.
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

  /** So many of one lot taken off a shelf, as a correction. */
  async function adjustLot(
    agent: Agent,
    variantId: string,
    fromLocationId: string,
    quantity: string,
    lotId: string,
  ) {
    await agent
      .post('/v1/stock/movements')
      .send({
        variantId,
        fromLocationId,
        quantity,
        lotId,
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

  const finish = (agent: Agent, id: string) =>
    agent.post(`/v1/count-sheets/${id}/finish-counting`);

  async function toReview(agent: Agent, id: string): Promise<Sheet> {
    const res = await finish(agent, id).expect(200);
    return body<{ countSheet: Sheet }>(res).countSheet;
  }

  const save = (
    agent: Agent,
    sheet: Sheet,
    line: Line,
    countedQuantity: unknown,
  ) =>
    agent
      .put(`/v1/count-sheets/${sheet.id}/lines/${line.id}/count`)
      .send({ countedQuantity });

  async function counted(
    agent: Agent,
    sheet: Sheet,
    line: Line,
    countedQuantity: string | null,
  ): Promise<Line> {
    const res = await save(agent, sheet, line, countedQuantity).expect(200);
    return body<{ line: Line }>(res).line;
  }

  const again = (agent: Agent, id: string, lineIds: string[]) =>
    agent.post(`/v1/count-sheets/${id}/count-again`).send({ lineIds });

  async function sentBack(
    agent: Agent,
    id: string,
    lines: Line[],
  ): Promise<Sheet> {
    const res = await again(
      agent,
      id,
      lines.map((line) => line.id),
    ).expect(200);
    return body<{ countSheet: Sheet }>(res).countSheet;
  }

  /** Neither the fields nor the words of a book, a result or a total (R3). */
  function blind(value: Sheet) {
    expect(value).not.toHaveProperty('totals');
    expect(JSON.stringify(value)).not.toMatch(/book|difference|short/i);
    for (const line of value.lines) {
      for (const field of [
        'bookQuantity',
        'bookReadAt',
        'difference',
        'result',
        'quantityNow',
        'moved',
      ]) {
        expect(line).not.toHaveProperty(field);
      }
    }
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
    await toReview(w.org.agent, sheet.id);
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

  it('holds no book and no difference while Counting, nor at To review for a role that only counts: the fields are absent (R3)', async () => {
    const w = await world();
    const counter = await holding(w.org, 'Counter', COUNTER);
    const first = await start(w.org.agent, w.b1).expect(201);
    const { countSheet: sheet } = body<{ countSheet: Sheet }>(first);
    await counted(w.org.agent, sheet, sheet.lines[0], '9');

    blind(sheet);
    for (const agent of [w.org.agent, counter]) {
      const reading = await read(agent, sheet.id);
      blind(reading);
      expect(reading.countedCount).toBe(1);
      expect(reading.lines[0].countedQuantity).toBe('9.0000');
    }

    await toReview(w.org.agent, sheet.id);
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
    await toReview(w.org.agent, next.id);
    await w.org.agent.post(`/v1/count-sheets/${next.id}/cancel`).expect(204);
    blind(await read(w.org.agent, next.id));
  });

  it('saves one line’s count as typed, with who and when: zero is a count, null clears it to Not counted (R3, R4)', async () => {
    const w = await world();
    const counter = await holding(w.org, 'Counter', COUNTER);
    const sheet = await started(w.org.agent, w.b1);
    const [stand, syrup] = sheet.lines;

    const line = await counted(counter, sheet, stand, '9.5');
    expect(line).toMatchObject({
      id: stand.id,
      locationName: 'B-01',
      sku: 'STAND',
      countedQuantity: '9.5000',
      countedByName: 'Counter',
      countedAgain: false,
    });
    expect(line.countedAt).not.toBeNull();
    blind({ ...sheet, lines: [line] });
    // The line as the sheet lists it, the other untouched.
    expect((await read(counter, sheet.id)).lines).toEqual([line, syrup]);

    expect((await counted(counter, sheet, syrup, '0')).countedQuantity).toBe(
      '0.0000',
    );
    expect((await read(counter, sheet.id)).countedCount).toBe(2);
    expect(await counted(counter, sheet, syrup, null)).toEqual(syrup);
    expect((await read(counter, sheet.id)).countedCount).toBe(1);

    for (const wrong of ['-1', '', 'ten', '1.23456', 3, undefined]) {
      await save(counter, sheet, stand, wrong).expect(400);
    }
    expect((await read(counter, sheet.id)).lines[0]).toEqual(line);
    // Kept on the sheet, not in the log.
    expect(await db.$count(auditLog, eq(auditLog.resourceId, sheet.id))).toBe(
      1,
    );
  });

  it('keeps the later of two people’s counts on one line, and one of two sent at once', async () => {
    const w = await world();
    const counter = await holding(w.org, 'Counter', COUNTER);
    const sheet = await started(w.org.agent, w.b1);
    const [stand] = sheet.lines;

    await counted(w.org.agent, sheet, stand, '9');
    await counted(counter, sheet, stand, '8');
    expect((await read(counter, sheet.id)).lines[0]).toMatchObject({
      countedQuantity: '8.0000',
      countedByName: 'Counter',
    });

    await Promise.all([
      counted(w.org.agent, sheet, stand, '7'),
      counted(counter, sheet, stand, '6'),
    ]);
    // One person's count whole, never the figure of one by the other.
    const { countedQuantity, countedByName } = (await read(counter, sheet.id))
      .lines[0];
    expect([
      ['7.0000', sheet.startedByName],
      ['6.0000', 'Counter'],
    ]).toContainEqual([countedQuantity, countedByName]);
  });

  it('closes the counts at Finish counting, its answer holding the lines not counted, and refuses a count after it (R5)', async () => {
    const w = await world();
    const counter = await holding(w.org, 'Counter', COUNTER);
    const sheet = await started(w.org.agent, w.b1);
    const [stand, syrup] = sheet.lines;
    await counted(counter, sheet, stand, '9');

    const both = await Promise.all([
      finish(counter, sheet.id),
      finish(counter, sheet.id),
    ]);
    expect(both.map((res) => res.status).sort()).toEqual([200, 409]);
    const { countSheet: finished } = body<{ countSheet: Sheet }>(
      both.find((res) => res.status === 200)!,
    );
    expect(finished).toMatchObject({
      status: 'to_review',
      finishedByName: 'Counter',
      lineCount: 2,
      countedCount: 1,
    });
    expect(finished.finishedAt).not.toBeNull();
    expect(
      finished.lines
        .filter((line) => line.countedQuantity === null)
        .map((line) => line.id),
    ).toEqual([syrup.id]);
    // Whoever only counts still has no book.
    blind(finished);

    const closed = async (status: string) => {
      for (const res of [
        await save(counter, sheet, syrup, '4'),
        await save(counter, sheet, stand, null),
        await finish(counter, sheet.id),
      ]) {
        expect(res.status).toBe(409);
        expect(body<{ message: string }>(res).message).toBe(
          said('en', 'countSheets.notCounting', {
            number: sheet.number,
            status,
          }),
        );
      }
    };
    await closed('to_review');
    expect((await read(counter, sheet.id)).lines).toEqual(finished.lines);
    await submitted(sheet.id, w.org.userId);
    await closed('submitted');
  });

  it('gives at review each line’s book, difference, result and whether its stock moved, with the totals, to whoever may correct counts (R5, I1, I4)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.main);
    const [a3, b1, , b2] = sheet.lines;
    await counted(agent, sheet, a3, '3');
    await counted(agent, sheet, b1, '12.5');
    await counted(agent, sheet, b2, '0');

    const figures = (value: Sheet) =>
      value.lines.map((line) => [
        line.bookQuantity,
        line.difference,
        line.result,
        line.quantityNow,
        line.moved,
      ]);
    const review = await toReview(agent, sheet.id);
    expect(figures(review)).toEqual([
      ['3.0000', '0.0000', 'matches', '3.0000', false],
      ['10.0000', '2.5000', 'over', '10.0000', false],
      ['4.0000', null, 'not_counted', '4.0000', false],
      ['7.5000', '-7.5000', 'short', '7.5000', false],
    ]);
    expect(review.totals).toEqual({
      matches: 1,
      over: 1,
      short: 1,
      notCounted: 1,
      moved: 0,
    });

    // Moved since: another quantity, or none left; its book stands.
    await adjust(agent, w.stand, w.a3, '3');
    await receive(agent, w.stand, w.b1, '2.5');
    const moved = await read(agent, sheet.id);
    expect(figures(moved)).toEqual([
      ['3.0000', '0.0000', 'matches', '0.0000', true],
      ['10.0000', '2.5000', 'over', '12.5000', true],
      ['4.0000', null, 'not_counted', '4.0000', false],
      ['7.5000', '-7.5000', 'short', '7.5000', false],
    ]);
    // Each line once: one that moved is that alone.
    expect(moved.totals).toEqual({
      matches: 0,
      over: 0,
      short: 1,
      notCounted: 1,
      moved: 2,
    });

    // Submitted, what the stock does next is not the record's.
    await submitted(sheet.id, w.org.userId);
    const record = await read(agent, sheet.id);
    expect(record.totals).toMatchObject({ matches: 1, over: 1, moved: 0 });
    for (const line of record.lines) {
      expect(line).toHaveProperty('result');
      expect(line).not.toHaveProperty('moved');
      expect(line).not.toHaveProperty('quantityNow');
    }
  });

  it('sends chosen lines back Not counted, their book read again, the only ones typed then, with no earlier count in the read (R5, J1, J2, J4)', async () => {
    const w = await world();
    const { agent } = w.org;
    const counter = await holding(w.org, 'Counter', COUNTER);
    const sheet = await started(agent, w.zone);
    const [stand, syrup, b2] = sheet.lines;
    await counted(counter, sheet, stand, '8.75');
    await counted(counter, sheet, syrup, '4');
    const first = await toReview(agent, sheet.id);
    await receive(agent, w.stand, w.b1, '5');

    const back = await sentBack(agent, sheet.id, [stand, b2]);
    expect(back).toMatchObject({
      status: 'counting',
      finishedAt: null,
      finishedByName: null,
      countedCount: 1,
    });
    for (const reading of [back, await read(counter, sheet.id)]) {
      blind(reading);
      expect(JSON.stringify(reading)).not.toContain('8.75');
      expect(
        reading.lines.map((line) => [
          line.toCount,
          line.countedAgain,
          line.countedQuantity,
          line.countedByName,
        ]),
      ).toEqual([
        [true, true, null, null],
        [false, false, '4.0000', 'Counter'],
        [true, true, null, null],
      ]);
    }

    const refusal = await save(counter, sheet, syrup, '3').expect(409);
    expect(body<{ message: string }>(refusal).message).toBe(
      said('en', 'countSheets.lineNotSentBack'),
    );
    await counted(counter, sheet, stand, '15');

    const review = await toReview(agent, sheet.id);
    expect(
      review.lines.map((line) => [
        line.bookQuantity,
        line.countedQuantity,
        line.result,
        line.moved,
      ]),
    ).toEqual([
      ['15.0000', '15.0000', 'matches', false],
      ['4.0000', '4.0000', 'matches', false],
      ['7.5000', null, 'not_counted', false],
    ]);
    const readAt = (value: Sheet) =>
      value.lines.map((line) => Date.parse(line.bookReadAt!));
    expect(readAt(review)[0]).toBeGreaterThan(readAt(first)[0]);
    expect(readAt(review)[1]).toBe(readAt(first)[1]);

    // A second round is its own: a line of the first is not typed in it,
    // and stays marked as counted again.
    const second = await sentBack(agent, sheet.id, [syrup]);
    expect(
      second.lines.map((line) => [line.toCount, line.countedAgain]),
    ).toEqual([
      [false, true],
      [true, true],
      [false, true],
    ]);
    await save(counter, sheet, stand, '1').expect(409);
  });

  it('refuses Count again on a sheet not To review, on no line and on another sheet’s, changing nothing', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.b1);
    const other = await started(agent, w.b2);
    const [stand] = sheet.lines;
    const refusedAs = async (status: string) => {
      const res = await again(agent, sheet.id, [stand.id]).expect(409);
      expect(body<{ message: string }>(res).message).toBe(
        said('en', 'countSheets.notToReview', {
          number: sheet.number,
          status,
        }),
      );
    };
    await counted(agent, sheet, stand, '9');
    await refusedAs('counting');

    const review = await toReview(agent, sheet.id);
    await again(agent, sheet.id, []).expect(400);
    await again(agent, sheet.id, [stand.id, stand.id]).expect(400);
    const res = await again(agent, sheet.id, [
      stand.id,
      other.lines[0].id,
    ]).expect(400);
    expect(body<{ message: string }>(res).message).toBe(
      said('en', 'countSheets.unknownLine'),
    );
    expect(await read(agent, sheet.id)).toEqual(review);

    await submitted(sheet.id, w.org.userId);
    await refusedAs('submitted');
  });

  it('puts a line whose item started tracking lots into its start lot at Count again, its book read there (S3a)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.b1);
    const [stand] = sheet.lines;
    await counted(agent, sheet, stand, '10');

    const [{ productId }] = await db
      .select({ productId: productVariants.productId })
      .from(productVariants)
      .where(eq(productVariants.id, w.stand));
    const { lot } = body<{ lot: { id: string; code: string } }>(
      await agent
        .post(`/v1/products/${productId}/variants/${w.stand}/lot-tracking`)
        .send({ expiry: 'unknown' })
        .expect(201),
    );

    // The same 10, but in the lot now: moved, until it is counted again.
    const review = await toReview(agent, sheet.id);
    expect(review.lines[0]).toMatchObject({
      lotId: null,
      bookQuantity: '10.0000',
      quantityNow: '10.0000',
      moved: true,
    });
    expect(review.totals).toMatchObject({ matches: 0, moved: 1 });

    await adjustLot(agent, w.stand, w.b1, '1', lot.id);
    const back = await sentBack(agent, sheet.id, [stand]);
    const line = back.lines.find(({ id }) => id === stand.id)!;
    expect(line).toMatchObject({
      locationId: w.b1,
      lotId: lot.id,
      lotCode: lot.code,
      countedQuantity: null,
    });
    await counted(agent, sheet, line, '9');
    expect(
      (await toReview(agent, sheet.id)).lines.find(({ id }) => id === stand.id),
    ).toMatchObject({
      lotId: lot.id,
      bookQuantity: '9.0000',
      quantityNow: '9.0000',
      moved: false,
      result: 'matches',
    });
  });

  it('is counted and finished by whoever may move stock, and sent back by whoever may correct counts', async () => {
    const w = await world();
    const counter = await holding(w.org, 'Counter', COUNTER);
    const checker = await holding(w.org, 'Checker', [
      'stock.view',
      'stock.adjust',
    ]);
    const sheet = await started(checker, w.b1);
    const [stand] = sheet.lines;
    await save(checker, sheet, stand, '1').expect(403);
    await finish(checker, sheet.id).expect(403);
    await toReview(counter, sheet.id);
    await again(counter, sheet.id, [stand.id]).expect(403);
    await sentBack(checker, sheet.id, [stand]);

    // Another organization's sheet, and another sheet's line, are not found.
    const beta = await registerOrganization(app, 'beta');
    await save(beta.agent, sheet, stand, '1').expect(404);
    await finish(beta.agent, sheet.id).expect(404);
    await again(beta.agent, sheet.id, [stand.id]).expect(404);
    const other = await started(checker, w.b2);
    await save(counter, other, stand, '1').expect(404);
  });

  it('lists open sheets first, then the newest, with differences only once submitted, by status and a page at a time (R11)', async () => {
    const w = await world();
    const { agent, userId } = w.org;
    const one = await started(agent, w.b1);
    const two = await started(agent, w.b2);
    const three = await started(agent, w.a3);
    await counted(agent, one, one.lines[0], '9');
    await counted(agent, one, one.lines[1], '4');
    await toReview(agent, one.id);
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
    await counted(agent, one, one.lines[0], '9');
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
    await toReview(agent, two.id);
    await cancel(two.id).expect(204);

    const three = await started(agent, w.b1);
    await toReview(agent, three.id);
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

  it('has a row in the Activity log for started, counting finished, sent back and cancelled, by its number, with how many lines and no quantity in it (R9)', async () => {
    const w = await world();
    const sheet = await started(w.org.agent, w.b1);
    await counted(w.org.agent, sheet, sheet.lines[0], '9');
    await toReview(w.org.agent, sheet.id);
    await sentBack(w.org.agent, sheet.id, [sheet.lines[0]]);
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
      ['count_sheet.counting_finished', 'count_sheet', 'CNT-000001'],
      ['count_sheet.sent_back', 'count_sheet', 'CNT-000001'],
      ['count_sheet.cancelled', 'count_sheet', 'CNT-000001'],
    ]);
    expect(rows[0].payload).toEqual({
      locationId: { id: w.b1, label: 'B-01' },
      lines: 2,
    });
    expect(rows[1].payload).toEqual({ linesCounted: 1, lines: 2 });
    expect(rows[2].payload).toEqual({ lines: 1 });
  });
});
