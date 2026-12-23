import type { INestApplication } from '@nestjs/common';
import { and, asc, eq, gt, sql } from 'drizzle-orm';

import { csvMoment } from '../src/common/csv';
import type { ErrorCode } from '../src/common/error-codes';
import { dayIn, momentIn } from '../src/common/today';
import { PdfRenderer } from '../src/core/documents/pdf-renderer.service';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  countSheetLines,
  countSheets,
  locations,
  organizations,
  products,
  productVariants,
  stockLevels,
  stockMovements,
} from '../src/database/schema';
import { calendarDay } from '../src/i18n/translate';
import { lockCodes } from '../src/modules/stock/code-facts';
import { expectFactsKept } from './utils/code-facts';
import { wordsOf } from './utils/document-words';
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
import { item, order, receive } from './utils/reorder-world';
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
  firstCountedQuantity?: string | null;
  countedByName: string | null;
  countedAt: string | null;
  countedAgain: boolean;
  result?: string;
  why?: string | null;
  whyNote?: string | null;
  quantityNow?: string;
  moved?: boolean;
  pastTolerance?: boolean;
  shelfRetired?: boolean;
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
  submittedAt: string | null;
  submittedByName: string | null;
  cancelledAt: string | null;
  cancelledByName: string | null;
  finishedByName: string | null;
  countedAndSubmittedByOne: boolean;
  needsAnotherSubmitter: boolean;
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
 * Count sheets started, listed, read, counted, sent back, submitted and
 * cancelled (ADR-101, R2 to R11): a place's stock listed as it is, blind
 * while it is counted, one open sheet over a place at a time, and every
 * difference written in one save or none.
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

  const add = (
    agent: Agent,
    id: string,
    found: { locationId: unknown; variantId: unknown; lotId?: unknown },
  ) =>
    agent.post(`/v1/count-sheets/${id}/lines`).send({ lotId: null, ...found });

  async function added(
    agent: Agent,
    id: string,
    found: Parameters<typeof add>[2],
  ): Promise<Line> {
    const res = await add(agent, id, found).expect(201);
    return body<{ line: Line }>(res).line;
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

  const explain = (
    agent: Agent,
    sheet: Sheet,
    line: Line,
    chosen: { why?: unknown; note?: unknown },
  ) =>
    agent.put(`/v1/count-sheets/${sheet.id}/lines/${line.id}/why`).send(chosen);

  const submit = (agent: Agent, id: string) =>
    agent.post(`/v1/count-sheets/${id}/submit`);

  async function submitted(agent: Agent, id: string): Promise<Sheet> {
    const res = await submit(agent, id).expect(200);
    return body<{ countSheet: Sheet }>(res).countSheet;
  }

  /** The corrections a sheet wrote, by item, shelf and lot. */
  const corrections = (sheetId: string) =>
    db
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.referenceType, 'count_sheet'),
          eq(stockMovements.referenceId, sheetId),
        ),
      )
      .orderBy(asc(stockMovements.id));

  /** What one shelf holds of an item, lot by lot, as the stock says. */
  async function onHand(variantId: string, locationId: string) {
    const rows = await db
      .select({ lotId: stockLevels.lotId, quantity: stockLevels.quantity })
      .from(stockLevels)
      .where(
        and(
          eq(stockLevels.variantId, variantId),
          eq(stockLevels.locationId, locationId),
          gt(stockLevels.quantity, '0'),
        ),
      );
    return rows.map((row) => [row.lotId, row.quantity]);
  }

  /** Submit refused at these lines: nothing written, the sheet as it was. */
  async function refusedAt(
    agent: Agent,
    sheet: Sheet,
    lines: Line[],
    id: MessageId,
    values: Parameters<typeof said>[2],
  ) {
    const before = await db.$count(stockMovements);
    const res = await submit(agent, sheet.id).expect(409);
    const refusal = body<{
      message: string;
      code: string;
      details: { lineIds: string[] };
    }>(res);
    expect(refusal.message).toBe(said('en', id, values));
    expect(refusal.code).toBe('count_sheet_lines_refused');
    expect(refusal.details.lineIds.toSorted()).toEqual(
      lines.map((line) => line.id).toSorted(),
    );
    expect(await db.$count(stockMovements)).toBe(before);
    expect((await read(agent, sheet.id)).status).toBe('to_review');
  }

  /** Lot tracking started on an item: its start lot, none if none on hand. */
  async function startLots(agent: Agent, variantId: string) {
    const [{ productId }] = await db
      .select({ productId: productVariants.productId })
      .from(productVariants)
      .where(eq(productVariants.id, variantId));
    const res = await agent
      .post(`/v1/products/${productId}/variants/${variantId}/lot-tracking`)
      .send({ expiry: 'unknown' })
      .expect(201);
    return body<{ lot: { id: string; code: string } | null }>(res).lot;
  }

  /** Neither the fields nor the words of a book, a result or a total (R3). */
  function blind(value: Sheet) {
    expect(value).not.toHaveProperty('totals');
    expect(JSON.stringify(value)).not.toMatch(/book|difference|short/i);
    for (const line of value.lines) {
      for (const field of [
        'bookQuantity',
        'bookReadAt',
        'firstCountedQuantity',
        'difference',
        'result',
        'why',
        'whyNote',
        'quantityNow',
        'moved',
        'pastTolerance',
        'shelfRetired',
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

  /** A shelf with one each of so many items, and those items. */
  async function manyOn(w: Awaited<ReturnType<typeof world>>, count: number) {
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
        Array.from({ length: count }, (_, index) => ({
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
    return { shelf, many };
  }

  it('takes 500 lines and refuses 501, saying how many (A4)', async () => {
    const w = await world();
    const { shelf, many } = await manyOn(w, 501);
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

    await submitted(w.org.agent, sheet.id);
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
    await submitted(w.org.agent, sheet.id);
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
    await receive(agent, w.stand, w.a3, '3');
    await adjust(agent, w.stand, w.b1, '2.5');
    await submitted(agent, sheet.id);
    await receive(agent, w.stand, w.a3, '1');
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

    await submitted(w.org.agent, sheet.id);
    await refusedAs('submitted');
  });

  it('puts a line whose item started tracking lots into its start lot at Count again, its book read there (S3a)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.b1);
    const [stand] = sheet.lines;
    await counted(agent, sheet, stand, '10');

    const lot = (await startLots(agent, w.stand))!;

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

  it('writes a correction for each line whose count differs, at its shelf and lot, and nothing for one that matches or is not counted (R6, R8)', async () => {
    const w = await world();
    const { agent, organizationId, userId } = w.org;
    const sheet = await started(agent, w.main);
    const [a3, b1, syrup, b2] = sheet.lines;
    await counted(agent, sheet, a3, '3');
    await counted(agent, sheet, b1, '12.5');
    await counted(agent, sheet, syrup, '1');
    const before = await db.$count(stockMovements);
    await toReview(agent, sheet.id);

    const record = await submitted(agent, sheet.id);
    expect(record).toMatchObject({
      status: 'submitted',
      submittedByName: sheet.startedByName,
      countedCount: 3,
      totals: { matches: 1, over: 1, short: 1, notCounted: 1, moved: 0 },
    });
    expect(record.submittedAt).not.toBeNull();

    const written = await corrections(sheet.id);
    expect(await db.$count(stockMovements)).toBe(before + 2);
    const note = said('en', 'countSheets.correctionNote', {
      number: sheet.number,
    });
    const common = { reason: 'adjustment', note, actorId: userId };
    const found = written.find((one) => one.variantId === w.stand)!;
    const missing = written.find((one) => one.variantId === w.syrup)!;
    expect(found).toMatchObject({
      ...common,
      fromLocationId: null,
      toLocationId: w.b1,
      lotId: null,
      quantity: '2.5000',
      reasonDetail: 'found',
    });
    expect(missing).toMatchObject({
      ...common,
      fromLocationId: w.b1,
      toLocationId: null,
      lotId: syrup.lotId,
      quantity: '3.0000',
      reasonDetail: 'miscount',
    });

    // The stock is what was counted, and the line keeps its movement.
    expect(await onHand(w.stand, w.a3)).toEqual([[null, '3.0000']]);
    expect(await onHand(w.stand, w.b1)).toEqual([[null, '12.5000']]);
    expect(await onHand(w.syrup, w.b1)).toEqual([[syrup.lotId, '1.0000']]);
    expect(await onHand(w.stand, w.b2)).toEqual([[null, '7.5000']]);
    const kept = await db
      .select()
      .from(countSheetLines)
      .where(eq(countSheetLines.countSheetId, sheet.id));
    expect(new Map(kept.map((line) => [line.id, line.movementId]))).toEqual(
      new Map([
        [a3.id, null],
        [b1.id, found.id],
        [syrup.id, missing.id],
        [b2.id, null],
      ]),
    );

    await expectFactsKept(db, organizationId);
    expect((await list(agent)).entries[0].differences).toBe(2);
  });

  it('writes the note of its corrections in the organization’s language', async () => {
    const w = await world();
    const { agent, organizationId } = w.org;
    await db
      .update(organizations)
      .set({ documentLanguage: 'zh-Hans', documentSecondLanguage: null })
      .where(eq(organizations.id, organizationId));
    const sheet = await started(agent, w.a3);
    await counted(agent, sheet, sheet.lines[0], '2');
    await toReview(agent, sheet.id);
    await submitted(agent, sheet.id);
    expect((await corrections(sheet.id)).map((one) => one.note)).toEqual([
      said('zh-Hans', 'countSheets.correctionNote', { number: sheet.number }),
    ]);
  });

  it('submits once of two sent at once: the other reads who submitted and when (R6)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.b1);
    await counted(agent, sheet, sheet.lines[0], '9');
    await toReview(agent, sheet.id);

    const both = await Promise.all([
      submit(agent, sheet.id),
      submit(agent, sheet.id),
    ]);
    expect(both.map((res) => res.status).sort()).toEqual([200, 409]);
    const lost = both.find((res) => res.status === 409)!;
    const record = await read(agent, sheet.id);
    const [{ timeZone }] = await db
      .select({ timeZone: organizations.timeZone })
      .from(organizations)
      .where(eq(organizations.id, w.org.organizationId));
    expect(body<{ message: string }>(lost).message).toBe(
      said('en', 'countSheets.alreadySubmitted', {
        name: sheet.startedByName,
        day: calendarDay(dayIn(timeZone, record.submittedAt!)),
        time: momentIn(timeZone, record.submittedAt!).slice(11, 16),
      }),
    );
    expect(await corrections(sheet.id)).toHaveLength(1);
    expect(await onHand(w.stand, w.b1)).toEqual([[null, '9.0000']]);
  });

  it('refuses with the lines whose stock moved since it was listed, counted or not, and writes nothing until they are counted again (R7, K7a)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.main);
    const [a3, b1, , b2] = sheet.lines;
    await counted(agent, sheet, a3, '2');
    await counted(agent, sheet, b1, '9');
    await toReview(agent, sheet.id);
    // b1's count would now match, and b2 was never counted: both moved.
    await adjust(agent, w.stand, w.b1, '1');
    await receive(agent, w.stand, w.b2, '1');
    await refusedAt(agent, sheet, [b1, b2], 'countSheets.linesMoved', {
      count: 2,
    });

    await sentBack(agent, sheet.id, [b1, b2]);
    await counted(agent, sheet, b1, '9');
    await toReview(agent, sheet.id);
    await submitted(agent, sheet.id);
    expect(
      (await corrections(sheet.id)).map((one) => [
        one.fromLocationId,
        one.quantity,
      ]),
    ).toEqual([[w.a3, '1.0000']]);
  });

  it('waits for a movement under way on one of its items, then finds its line moved', async () => {
    const w = await world();
    const { agent, organizationId } = w.org;
    const sheet = await started(agent, w.b1);
    const [stand] = sheet.lines;
    await counted(agent, sheet, stand, '9');
    await toReview(agent, sheet.id);

    // A save that holds the item's lock and has not committed yet.
    const waiting = await db.transaction(async (tx) => {
      await lockCodes(tx, organizationId, [w.stand]);
      await tx
        .update(stockLevels)
        .set({ quantity: '8' })
        .where(
          and(
            eq(stockLevels.variantId, w.stand),
            eq(stockLevels.locationId, w.b1),
          ),
        );
      const response = submit(agent, sheet.id).then((res) => res);
      await vi.waitFor(
        async () => {
          const { rows } = await db.execute(
            sql`select 1 from pg_locks l
              join pg_database d on d.oid = l.database
              where d.datname = current_database()
                and l.locktype = 'advisory' and not l.granted`,
          );
          expect(rows).toHaveLength(1);
        },
        { timeout: 5000 },
      );
      return { response };
    });
    const res = await waiting.response;
    expect(res.status).toBe(409);
    expect(
      body<{ details: { lineIds: string[] } }>(res).details.lineIds,
    ).toEqual([stand.id]);
    expect(await corrections(sheet.id)).toEqual([]);
    expect(await onHand(w.stand, w.b1)).toEqual([[null, '8.0000']]);
  });

  it('writes nothing when one line’s correction is refused, the sheet still To review (R6)', async () => {
    const w = await world();
    const { agent, organizationId } = w.org;
    const sheet = await started(agent, w.main);
    for (const line of sheet.lines) await counted(agent, sheet, line, '1');
    const review = await toReview(agent, sheet.id);
    const movements = await db.$count(stockMovements);

    // A3 is the last made of the item's shelves, so its correction comes
    // after the others are written: refused, as something is put inside it.
    const [inside] = await db
      .insert(locations)
      .values({
        organizationId,
        parentId: w.a3,
        type: 'bin',
        name: 'Bin 1',
      })
      .returning({ id: locations.id });
    const res = await submit(agent, sheet.id).expect(409);
    expect(body<{ message: string }>(res).message).toBe(
      said('en', 'stock.nameContainsOtherLocations', { name: 'A-03' }),
    );
    expect(await db.$count(stockMovements)).toBe(movements);
    expect(await read(agent, sheet.id)).toEqual(review);
    expect(await onHand(w.stand, w.b1)).toEqual([[null, '10.0000']]);
    await expectFactsKept(db, organizationId);

    await db.delete(locations).where(eq(locations.id, inside.id));
    await submitted(agent, sheet.id);
    expect(await corrections(sheet.id)).toHaveLength(4);
  });

  it('refuses a difference at a shelf retired since, naming it by its path, and marks its lines, until it is in use again (S7a)', async () => {
    const w = await world();
    const { agent } = w.org;
    const use = (id: string, isActive: boolean) =>
      agent.patch(`/v1/locations/${id}`).send({ isActive }).expect(204);
    const sheet = await started(agent, w.main);
    const [a3, stand, syrup, b2] = sheet.lines;
    await counted(agent, sheet, a3, '2');
    await counted(agent, sheet, stand, '9');
    await counted(agent, sheet, syrup, '4');
    await counted(agent, sheet, b2, '7');
    await toReview(agent, sheet.id);

    await use(w.b1, false);
    await use(w.b2, false);
    expect(
      (await read(agent, sheet.id)).lines.map((line) => line.shelfRetired),
    ).toEqual([false, true, true, true]);
    // SYRUP matches, so it refuses nothing.
    await refusedAt(
      agent,
      sheet,
      [stand, b2],
      'countSheets.place.retiredInside',
      { name: 'Main › Zone B › B-01' },
    );
    await use(w.b1, true);
    await refusedAt(agent, sheet, [b2], 'countSheets.place.retiredInside', {
      name: 'Main › Zone B › B-02',
    });

    await use(w.b2, true);
    expect(await submitted(agent, sheet.id)).toMatchObject({
      status: 'submitted',
    });
    expect(await corrections(sheet.id)).toHaveLength(3);
  });

  it('submits over a retired shelf whose lines match or are not counted, writing nothing there (S7a)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.main);
    const [a3, stand] = sheet.lines;
    await counted(agent, sheet, a3, '2');
    await counted(agent, sheet, stand, '10');
    await toReview(agent, sheet.id);
    await agent
      .patch(`/v1/locations/${w.b1}`)
      .send({ isActive: false })
      .expect(204);
    await submitted(agent, sheet.id);
    expect(
      (await corrections(sheet.id)).map((one) => one.fromLocationId),
    ).toEqual([w.a3]);
  });

  it('says whether whoever submitted it counted every line counted (I2)', async () => {
    const w = await world();
    const { agent } = w.org;
    const counter = await holding(w.org, 'Counter', COUNTER);
    const one = async (countedBy: Agent[]) => {
      const sheet = await started(agent, w.b1);
      for (const [index, who] of countedBy.entries()) {
        const line = sheet.lines[index];
        await counted(who, sheet, line, line.sku === 'STAND' ? '10' : '4');
      }
      const review = await toReview(agent, sheet.id);
      expect(review.countedAndSubmittedByOne).toBe(false);
      return (await submitted(agent, sheet.id)).countedAndSubmittedByOne;
    };
    expect(await one([agent])).toBe(true);
    expect(await one([agent, counter])).toBe(false);
    expect(await one([counter])).toBe(false);
    // Nothing counted, so nobody counted it.
    expect(await one([])).toBe(false);
  });

  it('is refused at Submit to whoever counted a line on it, once the organization has someone else submit it (R19)', async () => {
    const w = await world();
    const { agent } = w.org;
    const checker = await holding(w.org, 'Checker', [
      'stock.view',
      'stock.move',
      'stock.adjust',
      'locations.view',
    ]);
    const secondPerson = (on: unknown) =>
      agent.patch('/v1/organization').send({ countSheetNeedsSecondPerson: on });
    // Another organization's switch says nothing here.
    const beta = await registerOrganization(app, 'beta');
    await beta.agent
      .patch('/v1/organization')
      .send({ countSheetNeedsSecondPerson: true })
      .expect(204);

    const sheet = await started(agent, w.b1);
    const [stand, syrup] = sheet.lines;
    await counted(agent, sheet, stand, '9');
    await counted(checker, sheet, syrup, '4');
    // Off by default: whoever counted may submit.
    expect((await toReview(agent, sheet.id)).needsAnotherSubmitter).toBe(false);

    await secondPerson(null).expect(400);
    await checker
      .patch('/v1/organization')
      .send({ countSheetNeedsSecondPerson: true })
      .expect(403);
    await secondPerson(true).expect(204);
    const refusedTo = async (who: Agent) => {
      expect((await read(who, sheet.id)).needsAnotherSubmitter).toBe(true);
      const before = await db.$count(stockMovements);
      const res = await submit(who, sheet.id).expect(409);
      expect(body<{ message: string }>(res).message).toBe(
        said('en', 'countSheets.needsAnotherSubmitter', {
          number: sheet.number,
        }),
      );
      expect(await db.$count(stockMovements)).toBe(before);
      expect((await read(who, sheet.id)).status).toBe('to_review');
    };
    // One line of two is enough, whoever counted the other.
    await refusedTo(agent);
    await refusedTo(checker);

    // Counted again by someone else, the first count is not kept, so its
    // counter is no longer held; whoever counted it now is.
    const again = await sentBack(agent, sheet.id, [stand]);
    expect(again.needsAnotherSubmitter).toBe(false);
    await counted(checker, sheet, stand, '9');
    await toReview(checker, sheet.id);
    await refusedTo(checker);
    expect((await read(agent, sheet.id)).needsAnotherSubmitter).toBe(false);
    const record = await submitted(agent, sheet.id);
    expect(record.status).toBe('submitted');
    expect(record.countedAndSubmittedByOne).toBe(false);
    expect(record.needsAnotherSubmitter).toBe(false);

    // Turned off, whoever counted may submit again; the log has each change.
    await secondPerson(false).expect(204);
    const next = await started(agent, w.b2);
    await counted(agent, next, next.lines[0], '7');
    await toReview(agent, next.id);
    expect((await submitted(agent, next.id)).countedAndSubmittedByOne).toBe(
      true,
    );
    const changes = await db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, w.org.organizationId),
          eq(auditLog.action, 'organization.updated'),
        ),
      )
      .orderBy(asc(auditLog.id));
    expect(changes.map((one) => one.payload)).toEqual([
      { countSheetNeedsSecondPerson: { from: false, to: true } },
      { countSheetNeedsSecondPerson: { from: true, to: false } },
    ]);
  });

  it('keeps a line’s first count beside the one that stands, however often it is sent back, for the review and the record, never while it is counted (R18)', async () => {
    const w = await world();
    const { agent } = w.org;
    const counter = await holding(w.org, 'Counter', COUNTER);
    const sheet = await started(agent, w.main);
    const [a3, stand, syrup, b2] = sheet.lines;
    await counted(counter, sheet, stand, '8.75');
    await counted(counter, sheet, syrup, '4');
    const first = await toReview(agent, sheet.id);
    expect(first.lines.map((line) => line.firstCountedQuantity)).toEqual([
      null,
      null,
      null,
      null,
    ]);

    // B-02 goes back with no count, so none is kept for it.
    await sentBack(agent, sheet.id, [stand, b2]);
    await counted(counter, sheet, stand, '9.25');
    await counted(counter, sheet, b2, '7');
    await toReview(counter, sheet.id);
    // Sent back once more: the first is kept, not the second.
    await sentBack(agent, sheet.id, [stand, b2]);
    const typed = await counted(counter, sheet, stand, '9.5');
    expect(typed).not.toHaveProperty('firstCountedQuantity');
    for (const who of [agent, counter]) {
      const reading = await read(who, sheet.id);
      blind(reading);
      expect(JSON.stringify(reading)).not.toMatch(/8\.75|9\.25/);
    }
    await toReview(agent, sheet.id);
    const unseen = await read(counter, sheet.id);
    blind(unseen);
    expect(JSON.stringify(unseen)).not.toContain('8.75');

    const both = [
      [a3.id, null, null],
      [stand.id, '9.5000', '8.7500'],
      [syrup.id, '4.0000', null],
      [b2.id, null, '7.0000'],
    ];
    const countsOf = (value: Sheet) =>
      value.lines.map((line) => [
        line.id,
        line.countedQuantity,
        line.firstCountedQuantity,
      ]);
    expect(countsOf(await read(agent, sheet.id))).toEqual(both);
    expect(countsOf(await submitted(agent, sheet.id))).toEqual(both);
    // The one that stands is what Submit corrected to.
    expect(await onHand(w.stand, w.b1)).toEqual([[null, '9.5000']]);
  });

  it('refuses a line counted once that is off its book by more than the organization’s tolerance, naming it, until it is counted again once (R18)', async () => {
    const w = await world();
    const { agent } = w.org;
    const tolerance = (percent: unknown) =>
      agent
        .patch('/v1/organization')
        .send({ countSheetTolerancePercent: percent });
    const kept = async () =>
      body<{ organization: { countSheetTolerancePercent: string | null } }>(
        await agent.get('/v1/organization').expect(200),
      ).organization.countSheetTolerancePercent;
    // Another organization's tolerance says nothing here.
    const beta = await registerOrganization(app, 'beta');
    await beta.agent
      .patch('/v1/organization')
      .send({ countSheetTolerancePercent: '0' })
      .expect(204);

    // Empty by default: any difference is submitted.
    expect(await kept()).toBeNull();
    const sheet = await started(agent, w.main);
    const [a3, stand, syrup, b2] = sheet.lines;
    await counted(agent, sheet, a3, '0');
    await counted(agent, sheet, stand, '9');
    await counted(agent, sheet, syrup, '4');
    const past = async () =>
      (await read(agent, sheet.id)).lines.map((line) => line.pastTolerance);
    expect(
      (await toReview(agent, sheet.id)).lines.map((line) => line.pastTolerance),
    ).toEqual([false, false, false, false]);

    for (const wrong of ['-1', '100.01', '101', '2.555', '2,5', '', 2, true]) {
      const res = await tolerance(wrong).expect(400);
      if (typeof wrong === 'string') {
        expect(JSON.stringify(res.body)).toContain(
          said('en', 'validation.countSheetTolerance'),
        );
      }
    }
    // One of 10 is 10%: at the tolerance is within it, and just under is
    // past. It holds for the sheet already open.
    await tolerance('10').expect(204);
    expect(await past()).toEqual([true, false, false, false]);
    await tolerance('9.99').expect(204);
    expect(await kept()).toBe('9.99');
    expect(await past()).toEqual([true, true, false, false]);
    await refusedAt(
      agent,
      sheet,
      [a3, stand],
      'countSheets.linesPastTolerance',
      { count: 2 },
    );

    // B-02 was never counted, so its count after this is its first; the
    // other two may be as far off as they were.
    await sentBack(agent, sheet.id, [a3, stand, b2]);
    await counted(agent, sheet, a3, '0');
    await counted(agent, sheet, stand, '9');
    await counted(agent, sheet, b2, '1');
    await toReview(agent, sheet.id);
    expect(await past()).toEqual([false, false, false, true]);
    await refusedAt(agent, sheet, [b2], 'countSheets.linesPastTolerance', {
      count: 1,
    });
    await sentBack(agent, sheet.id, [b2]);
    await counted(agent, sheet, b2, '1');
    await toReview(agent, sheet.id);
    await submitted(agent, sheet.id);
    expect(await corrections(sheet.id)).toHaveLength(3);

    // Zero asks for a second count of any difference; null for none.
    await tolerance('0.00').expect(204);
    expect(await kept()).toBe('0');
    const next = await started(agent, w.b1);
    await counted(agent, next, next.lines[0], '8.9999');
    await counted(agent, next, next.lines[1], '4');
    await toReview(agent, next.id);
    await refusedAt(
      agent,
      next,
      [next.lines[0]],
      'countSheets.linesPastTolerance',
      { count: 1 },
    );
    await tolerance(null).expect(204);
    await submitted(agent, next.id);

    const changes = await db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, w.org.organizationId),
          eq(auditLog.action, 'organization.updated'),
        ),
      )
      .orderBy(asc(auditLog.id));
    expect(changes.slice(0, 2).map((one) => one.payload)).toEqual([
      { countSheetTolerancePercent: { from: null, to: '10' } },
      { countSheetTolerancePercent: { from: '10', to: '9.99' } },
    ]);
  });

  it('writes each correction with the why and the note chosen at review, and Miscount or Found where none was (R16)', async () => {
    const w = await world();
    const { agent, organizationId } = w.org;
    const counter = await holding(w.org, 'Counter', COUNTER);
    const sheet = await started(agent, w.main);
    const [a3, stand, syrup, b2] = sheet.lines;
    await counted(counter, sheet, a3, '2');
    await counted(counter, sheet, stand, '9');
    await counted(counter, sheet, syrup, '6');
    const review = await toReview(agent, sheet.id);
    const whys = (value: Sheet) =>
      value.lines.map((line) => [line.why, line.whyNote]);
    expect(whys(review)).toEqual([
      ['miscount', null],
      ['miscount', null],
      ['found', null],
      [null, null],
    ]);
    const movements = await db.$count(stockMovements);

    const res = await explain(agent, sheet, stand, {
      why: 'damaged',
      note: '  Crushed {box}, <b>  ',
    }).expect(200);
    expect(body<{ line: Line }>(res).line).toMatchObject({
      id: stand.id,
      countedQuantity: '9.0000',
      why: 'damaged',
      whyNote: 'Crushed {box}, <b>',
    });
    // Chosen, then changed, its note taken away; and one with no note.
    await explain(agent, sheet, a3, { why: 'lost', note: 'Gone' }).expect(200);
    await explain(agent, sheet, a3, { why: 'expired', note: null }).expect(200);
    const chosen = [
      ['expired', null],
      ['damaged', 'Crushed {box}, <b>'],
      ['found', null],
      [null, null],
    ];
    expect(whys(await read(agent, sheet.id))).toEqual(chosen);
    expect(await db.$count(stockMovements)).toBe(movements);
    // Not to a role that only counts, whose read is still blind.
    const unseen = await read(counter, sheet.id);
    blind(unseen);
    expect(JSON.stringify(unseen)).not.toContain('Crushed');

    const record = await submitted(agent, sheet.id);
    expect(whys(record)).toEqual(chosen);
    const plain = said('en', 'countSheets.correctionNote', {
      number: sheet.number,
    });
    const written = new Map(
      (await corrections(sheet.id)).map((one) => [
        `${one.variantId} ${one.fromLocationId ?? one.toLocationId}`,
        [one.reason, one.reasonDetail, one.quantity, one.note],
      ]),
    );
    expect(written).toEqual(
      new Map([
        [`${w.stand} ${w.a3}`, ['adjustment', 'expired', '1.0000', plain]],
        [
          `${w.stand} ${w.b1}`,
          ['adjustment', 'damaged', '1.0000', `${plain}: Crushed {box}, <b>`],
        ],
        [`${w.syrup} ${w.b1}`, ['adjustment', 'found', '2.0000', plain]],
      ]),
    );
    expect(b2.countedQuantity).toBeNull();
    await expectFactsKept(db, organizationId);
  });

  it('takes a why only at review, on a line that differs, from the correction’s reasons and whoever may correct counts, and clears it as the line is sent back (R16)', async () => {
    const w = await world();
    const { agent } = w.org;
    const counter = await holding(w.org, 'Counter', COUNTER);
    const sheet = await started(agent, w.b1);
    const [stand, syrup] = sheet.lines;
    const damaged = { why: 'damaged', note: 'Crushed' };
    const refusedWith = async (id: MessageId, values?: object) => {
      const res = await explain(agent, sheet, stand, damaged).expect(409);
      expect(body<{ message: string }>(res).message).toBe(
        said('en', id, values as Parameters<typeof said>[2]),
      );
    };
    const as = (status: string) =>
      refusedWith('countSheets.notExplainable', {
        number: sheet.number,
        status,
      });

    await counted(agent, sheet, stand, '9');
    await as('counting');
    await toReview(agent, sheet.id);

    // A line not counted, and one that matches, have no difference.
    await explain(agent, sheet, syrup, damaged).expect(409);
    await sentBack(agent, sheet.id, [syrup]);
    await counted(agent, sheet, syrup, '4');
    await toReview(agent, sheet.id);
    const res = await explain(agent, sheet, syrup, damaged).expect(409);
    expect(body<{ message: string }>(res).message).toBe(
      said('en', 'countSheets.lineDoesNotDiffer'),
    );

    for (const wrong of [
      { why: 'shipment_voided', note: null },
      { why: null, note: null },
      { note: null },
      { why: 'damaged', note: '   ' },
      { why: 'damaged', note: 'x'.repeat(501) },
      { why: 'damaged', note: 5 },
    ]) {
      await explain(agent, sheet, stand, wrong).expect(400);
    }
    await explain(counter, sheet, stand, damaged).expect(403);
    const beta = await registerOrganization(app, 'beta');
    await explain(beta.agent, sheet, stand, damaged).expect(404);
    const other = await started(agent, w.b2);
    await counted(agent, other, other.lines[0], '1');
    await toReview(agent, other.id);
    await explain(agent, other, stand, damaged).expect(404);

    // Another difference than the one it was about.
    await explain(agent, sheet, stand, damaged).expect(200);
    await sentBack(agent, sheet.id, [stand]);
    await counted(agent, sheet, stand, '8');
    const again = await toReview(agent, sheet.id);
    expect(again.lines[0]).toMatchObject({ why: 'miscount', whyNote: null });

    await submitted(agent, sheet.id);
    await as('submitted');
    await agent.post(`/v1/count-sheets/${other.id}/cancel`).expect(204);
    const late = await explain(agent, other, other.lines[0], damaged);
    expect(late.status).toBe(409);
  });

  it('takes a line for stock found that it does not list, an item and one of its lots, its book zero, and Submit writes it as found (R17)', async () => {
    const w = await world();
    const { agent } = w.org;
    const counter = await holding(w.org, 'Counter', COUNTER);
    const sheet = await started(agent, w.zone);
    const syrup = sheet.lines.find((line) => line.sku === 'SYRUP')!;
    const before = await db.$count(stockMovements);

    // By whoever counts, as blind to them as any line, and not counted yet.
    const box = await added(counter, sheet.id, {
      locationId: w.b2,
      variantId: w.box,
    });
    expect(box).toMatchObject({
      sku: 'BOX',
      locationId: w.b2,
      locationPath: ['Main', 'Zone B'],
      lotId: null,
      toCount: true,
      countedQuantity: null,
      countedAgain: false,
    });
    const lot = await added(agent, sheet.id, {
      locationId: w.b2,
      variantId: w.syrup,
      lotId: syrup.lotId,
    });
    expect(lot).toMatchObject({ lotCode: 'L-1', expiresAt: '2030-06-30' });
    const counting = await read(agent, sheet.id);
    blind(counting);
    expect(counting).toMatchObject({ lineCount: 5, countedCount: 0 });
    // At its shelf, by its code, as a line listed at the start is.
    expect(
      counting.lines
        .filter((line) => line.locationId === w.b2)
        .map((line) => line.sku),
    ).toEqual(['BOX', 'STAND', 'SYRUP']);
    expect(await db.$count(stockMovements)).toBe(before);

    await counted(counter, sheet, box, '6');
    // One left empty writes nothing (R4).
    const review = await toReview(agent, sheet.id);
    const [{ createdAt }] = await db.select().from(countSheets);
    expect(review.lines.find(({ id }) => id === box.id)).toMatchObject({
      bookQuantity: '0.0000',
      bookReadAt: createdAt.toISOString(),
      difference: '6.0000',
      result: 'over',
      why: 'found',
      quantityNow: '0.0000',
      moved: false,
    });
    await submitted(agent, sheet.id);

    const written = await corrections(sheet.id);
    expect(written).toHaveLength(1);
    expect(written[0]).toMatchObject({
      variantId: w.box,
      toLocationId: w.b2,
      fromLocationId: null,
      quantity: '6.0000',
      reasonDetail: 'found',
      note: 'Count sheet CNT-000001',
    });
    expect(await onHand(w.box, w.b2)).toEqual([[null, '6.0000']]);
    await expectFactsKept(db, w.org.organizationId);
  });

  it('adds no line the sheet lists already, its item with no lot there among them, and says to count that one (R17, S3a)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.b1);
    const [stand, syrup] = sheet.lines;
    const listed = async (found: Parameters<typeof add>[2], line: Line) => {
      const res = await add(agent, sheet.id, found);
      expect(res.status).toBe(409);
      expect(body<object>(res)).toMatchObject({
        message: said('en', 'countSheets.add.listed', { sku: line.sku }),
        code: 'count_sheet_lines_refused',
        details: { lineIds: [line.id] },
      });
    };
    await listed({ locationId: w.b1, variantId: w.stand }, stand);
    await listed(
      { locationId: w.b1, variantId: w.syrup, lotId: syrup.lotId },
      syrup,
    );

    // Listed with no lot, its item tracking lots since: Count again puts
    // that line in the start lot, so no second one names it.
    const lot = (await startLots(agent, w.stand))!;
    await listed(
      { locationId: w.b1, variantId: w.stand, lotId: lot.id },
      stand,
    );
    await toReview(agent, sheet.id);
    const back = await sentBack(agent, sheet.id, [stand]);
    expect(back.lines).toHaveLength(2);
    expect(back.lines[0].lotId).toBe(lot.id);
    await listed(
      { locationId: w.b1, variantId: w.stand, lotId: lot.id },
      stand,
    );

    // Two at once for one line: one of them is added.
    const twice = await Promise.all(
      [1, 2].map(() =>
        add(agent, sheet.id, { locationId: w.b1, variantId: w.box }),
      ),
    );
    expect(twice.map((res) => res.status).sort()).toEqual([201, 409]);
    expect((await read(agent, sheet.id)).lines).toHaveLength(3);
  });

  it('has a line added counted again where stock came in since the start, its book read then (R17, K7a)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.b1);
    await receive(agent, w.box, w.b1, '5');
    const box = await added(agent, sheet.id, {
      locationId: w.b1,
      variantId: w.box,
    });
    await counted(agent, sheet, box, '5');
    const review = await toReview(agent, sheet.id);
    expect(review.lines.find(({ id }) => id === box.id)).toMatchObject({
      bookQuantity: '0.0000',
      quantityNow: '5.0000',
      moved: true,
    });
    await submit(agent, sheet.id).expect(409);

    await sentBack(agent, sheet.id, [box]);
    await counted(agent, sheet, box, '5');
    await toReview(agent, sheet.id);
    await submitted(agent, sheet.id);
    expect(await corrections(sheet.id)).toEqual([]);
    expect(await onHand(w.box, w.b1)).toEqual([[null, '5.0000']]);
  });

  it('adds a line only while Counting, at a shelf of its place in use, for an item and a lot of its own, up to 500 (R17)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.zone);
    const box = { locationId: w.b1, variantId: w.box };
    const refusedAs = async (
      found: Parameters<typeof add>[2],
      status: number,
      id: MessageId,
      values?: Parameters<typeof said>[2],
    ) => {
      const res = await add(agent, sheet.id, found);
      expect(res.status, id).toBe(status);
      expect(body<{ message: string }>(res).message).toBe(
        said('en', id, values),
      );
    };

    // Beside the place, above its shelves, and nowhere.
    for (const locationId of [w.a3, w.zone, w.main, sheet.id]) {
      await refusedAs(
        { ...box, locationId },
        400,
        'countSheets.add.notItsShelf',
      );
    }
    const old = await createLocation(agent, {
      type: 'shelf',
      name: 'B-03',
      parentId: w.zone,
    });
    await agent
      .patch(`/v1/locations/${old}`)
      .send({ isActive: false })
      .expect(204);
    await refusedAs(
      { ...box, locationId: old },
      409,
      'countSheets.place.retired',
      { name: 'Main › Zone B › B-03' },
    );

    const beta = await world('beta');
    const [theirs] = (await started(beta.org.agent, beta.b1)).lines.filter(
      (line) => line.lotId,
    );
    await refusedAs(
      { ...box, variantId: beta.box },
      400,
      'stock.unknownVariant',
    );
    await refusedAs(
      { locationId: w.b2, variantId: w.syrup, lotId: theirs.lotId },
      400,
      'stock.unknownLotVariant',
    );
    await refusedAs(
      { locationId: w.b2, variantId: w.syrup },
      400,
      'stock.lotTrackingStarted',
      { sku: 'SYRUP' },
    );
    await add(agent, sheet.id, { ...box, lotId: 'L-1' }).expect(400);
    await add(agent, sheet.id, { ...box, variantId: undefined }).expect(400);
    await add(beta.org.agent, sheet.id, box).expect(404);
    const reader = await holding(w.org, 'Reader', ['stock.view']);
    await add(reader, sheet.id, box).expect(403);
    expect((await read(agent, sheet.id)).lines).toHaveLength(3);

    await toReview(agent, sheet.id);
    await refusedAs(box, 409, 'countSheets.notCounting', {
      number: sheet.number,
      status: 'to_review',
    });
    await agent.post(`/v1/count-sheets/${sheet.id}/cancel`).expect(204);
    await refusedAs(box, 409, 'countSheets.notCounting', {
      number: sheet.number,
      status: 'cancelled',
    });

    const { shelf } = await manyOn(w, 500);
    const full = await started(agent, shelf);
    const res = await add(agent, full.id, { ...box, locationId: shelf });
    expect(res.status).toBe(409);
    expect(body<{ message: string }>(res).message).toBe(
      said('en', 'countSheets.add.full', { number: full.number, max: 500 }),
    );
  });

  it('refuses every write on a submitted sheet, which stays as it is (R8)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.b1);
    const [stand] = sheet.lines;
    await counted(agent, sheet, stand, '9');
    await toReview(agent, sheet.id);
    const record = await submitted(agent, sheet.id);
    const movements = await db.$count(stockMovements);

    for (const write of [
      save(agent, sheet, stand, '8'),
      save(agent, sheet, stand, null),
      add(agent, sheet.id, { locationId: w.b1, variantId: w.box }),
      finish(agent, sheet.id),
      again(agent, sheet.id, [stand.id]),
      explain(agent, sheet, stand, { why: 'lost', note: null }),
      submit(agent, sheet.id),
      agent.post(`/v1/count-sheets/${sheet.id}/cancel`),
    ]) {
      expect((await write).status).toBe(409);
    }
    expect(await read(agent, sheet.id)).toEqual(record);
    expect(await db.$count(stockMovements)).toBe(movements);
  });

  it('writes a count below what a confirmed sale holds as counted (A7)', async () => {
    const w = await world();
    const { agent, organizationId } = w.org;
    const customer = await createPartner(agent, { name: 'Acme Retail' });
    // All 20.5 STAND of the three shelves.
    await order(agent, 'sale', customer, w.stand, '20.5');
    const sheet = await started(agent, w.b1);
    await counted(agent, sheet, sheet.lines[0], '0');
    await toReview(agent, sheet.id);
    await submitted(agent, sheet.id);
    expect(await onHand(w.stand, w.b1)).toEqual([]);
    await expectFactsKept(db, organizationId);
  });

  it('refuses a counted line whose item started tracking lots since, until it is counted again in its lot (S3a)', async () => {
    const w = await world();
    const { agent, organizationId } = w.org;
    const sheet = await started(agent, w.b1);
    const [stand] = sheet.lines;
    await counted(agent, sheet, stand, '9');
    await toReview(agent, sheet.id);
    const lot = (await startLots(agent, w.stand))!;
    await refusedAt(agent, sheet, [stand], 'countSheets.linesMoved', {
      count: 1,
    });

    await sentBack(agent, sheet.id, [stand]);
    await counted(agent, sheet, stand, '9');
    await toReview(agent, sheet.id);
    await submitted(agent, sheet.id);
    expect(await corrections(sheet.id)).toMatchObject([
      { lotId: lot.id, quantity: '1.0000', fromLocationId: w.b1 },
    ]);
    expect(await onHand(w.stand, w.b1)).toEqual([[lot.id, '9.0000']]);
    await expectFactsKept(db, organizationId);
  });

  it('refuses a count with no lot to go into, of an item that started tracking lots with none on hand, naming it (S3a)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.a3);
    const [stand] = sheet.lines;
    await adjust(agent, w.stand, w.a3, '3');
    await adjust(agent, w.stand, w.b1, '10');
    await adjust(agent, w.stand, w.b2, '7.5');
    await startLots(agent, w.stand);
    await toReview(agent, sheet.id);
    await sentBack(agent, sheet.id, [stand]);
    await counted(agent, sheet, stand, '2');
    await toReview(agent, sheet.id);
    await refusedAt(agent, sheet, [stand], 'countSheets.linesWithoutLot', {
      items: ['STAND'],
    });

    // The way out it says: counted again as 0.
    await sentBack(agent, sheet.id, [stand]);
    await counted(agent, sheet, stand, '0');
    await toReview(agent, sheet.id);
    await submitted(agent, sheet.id);
    expect(await corrections(sheet.id)).toEqual([]);
  });

  /** Main counted: A-03 as its book, B-01 over, SYRUP short, B-02 not. */
  async function mainSubmitted(w: Awaited<ReturnType<typeof world>>) {
    const { agent } = w.org;
    const sheet = await started(agent, w.main);
    const [a3, b1, syrup] = sheet.lines;
    await counted(agent, sheet, a3, '3');
    await counted(agent, sheet, b1, '11');
    await counted(agent, sheet, syrup, '1');
    await toReview(agent, sheet.id);
    await sentBack(agent, sheet.id, [b1]);
    await counted(agent, sheet, b1, '12.5');
    await toReview(agent, sheet.id);
    await explain(agent, sheet, syrup, {
      why: 'damaged',
      note: 'Leaking',
    }).expect(200);
    return submitted(agent, sheet.id);
  }

  /** A CSV's rows, its header first; no value here holds a comma. */
  const rowsOf = (text: string) =>
    text
      .replace(/^\uFEFF/, '')
      .trimEnd()
      .split('\r\n')
      .map((row) => row.split(','));

  it('downloads a submitted sheet as CSV, a row a line, with every column of its record (R8)', async () => {
    const w = await world();
    const sheet = await mainSubmitted(w);
    const { agent } = w.org;

    const res = await agent
      .get(`/v1/count-sheets/${sheet.id}/export`)
      .expect(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    const [header, ...rows] = rowsOf(res.text);
    expect(header).toEqual([
      'Number',
      'Place counted',
      'Shelf',
      'Code',
      'Item',
      'Lot',
      'Expiry',
      'Unit',
      'Book quantity',
      'Book read at (UTC)',
      'Counted quantity',
      'First count',
      'Difference',
      'Result',
      'Why',
      'Note',
      'Counted again',
      'Counted by',
      'Counted at (UTC)',
      'Submitted by',
      'Submitted at (UTC)',
    ]);
    const by = sheet.submittedByName!;
    const shelf = (name: string) => `Main › Zone B › ${name}`;
    const expected = [
      [
        'Main › A-03',
        'STAND',
        '',
        '',
        '3',
        '3',
        '',
        '0',
        'Matches',
        '',
        '',
        'No',
      ],
      [
        shelf('B-01'),
        'STAND',
        '',
        '',
        '10',
        '12.5',
        '11',
        '2.5',
        'Over',
        'Found',
        '',
        'Yes',
      ],
      [
        shelf('B-01'),
        'SYRUP',
        'L-1',
        '2030-06-30',
        '4',
        '1',
        '',
        '-3',
        'Short',
        'Damaged',
        'Leaking',
        'No',
      ],
      [
        shelf('B-02'),
        'STAND',
        '',
        '',
        '7.5',
        '',
        '',
        '',
        'Not counted',
        '',
        '',
        'No',
      ],
    ];
    expect(rows).toEqual(
      expected.map(
        (
          [
            place,
            sku,
            lot,
            expiry,
            book,
            count,
            first,
            off,
            result,
            why,
            note,
            twice,
          ],
          at,
        ) => {
          const line = sheet.lines[at];
          return [
            sheet.number,
            'Main',
            place,
            sku,
            sku,
            lot,
            expiry,
            'each',
            book,
            csvMoment(line.bookReadAt!),
            count,
            first,
            off,
            result,
            why,
            note,
            twice,
            line.countedByName ?? '',
            line.countedAt ? csvMoment(line.countedAt) : '',
            by,
            csvMoment(sheet.submittedAt!),
          ];
        },
      ),
    );

    const [exported] = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'list.exported'));
    expect(exported).toMatchObject({
      resourceType: 'count_sheet',
      resourceLabel: sheet.number,
      payload: { list: 'count_sheet', rows: 4 },
    });

    // Its two places, only for a reader who may see places (96a).
    const seller = await holding(w.org, 'Seller', ['stock.view']);
    const [unplaced, first] = rowsOf(
      (await seller.get(`/v1/count-sheets/${sheet.id}/export`).expect(200))
        .text,
    );
    expect(unplaced.slice(0, 2)).toEqual(['Number', 'Code']);
    expect(first).toHaveLength(header.length - 2);
  });

  it('gives no file of another organization’s sheet, submitted or not (R8)', async () => {
    const w = await world();
    const beta = await registerOrganization(app, 'beta');
    const refused = async (sheetId: string) => {
      const res = await beta.agent
        .get(`/v1/count-sheets/${sheetId}/export`)
        .expect(404);
      const { message } = body<{ message: string }>(res);
      // As the sheet's own read refuses it.
      expect(message).toBe(
        body<{ message: string }>(
          await beta.agent.get(`/v1/count-sheets/${sheetId}`).expect(404),
        ).message,
      );
    };
    await refused((await mainSubmitted(w)).id);
    await refused((await started(w.org.agent, w.b1)).id);
  });

  it('has no file until it is submitted, nor once cancelled, for anyone (R3, R8)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.b1);
    const refusedAs = async (status: string) => {
      const res = await agent
        .get(`/v1/count-sheets/${sheet.id}/export`)
        .expect(409);
      expect(body<{ message: string }>(res).message).toBe(
        said('en', 'countSheets.cannotExport', {
          number: sheet.number,
          status,
        }),
      );
    };
    await refusedAs('counting');
    await toReview(agent, sheet.id);
    await refusedAs('to_review');
    await agent.post(`/v1/count-sheets/${sheet.id}/cancel`).expect(204);
    await refusedAs('cancelled');
  });

  /** Every word a sheet's PDF drew, and how it was sent. */
  async function printed(agent: Agent, id: string, query = '') {
    const render = vi.spyOn(app.get(PdfRenderer), 'render');
    try {
      const res = await agent
        .get(`/v1/count-sheets/${id}/pdf${query}`)
        .responseType('blob')
        .expect(200);
      expect((res.body as Buffer).toString('latin1')).toMatch(/^%PDF-/);
      return {
        words: wordsOf(render.mock.calls.at(-1)![0]),
        disposition: res.headers['content-disposition'],
      };
    } finally {
      render.mockRestore();
    }
  }

  it('prints as a PDF: before Submit the paper to count on, with no book for anyone, and once submitted the record (R14, R3)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.main);
    const [a3, b1, syrup] = sheet.lines;
    const book = said('en', 'documents.countSheet.book');
    const difference = said('en', 'documents.countSheet.difference');

    const paper = await printed(agent, sheet.id);
    expect(paper.disposition).toContain(
      `inline; filename="${sheet.number}.pdf"`,
    );
    for (const part of [
      said('en', 'documents.countSheet'),
      sheet.number,
      'Main',
      'Zone B › B-01',
      'SYRUP',
      'L-1',
      said('en', 'documents.countSheet.howTo'),
      said('en', 'documents.countSheet.countedBy'),
      said('en', 'documents.date'),
    ]) {
      expect(paper.words).toContain(part);
    }

    // To review, whoever may correct counts sees the book on the screen,
    // and still not on the paper: B-02 has 7.5, which nobody typed.
    await counted(agent, sheet, a3, '3');
    await counted(agent, sheet, b1, '11');
    await counted(agent, sheet, syrup, '1');
    expect((await toReview(agent, sheet.id)).lines[0].bookQuantity).toBe(
      '3.0000',
    );
    for (const { words } of [paper, await printed(agent, sheet.id)]) {
      expect(words).not.toContain(book);
      expect(words).not.toContain(difference);
      expect(words).not.toContain('7.5');
    }

    await submitted(agent, sheet.id);
    const record = await printed(agent, sheet.id, '?download=1&locale=en');
    expect(record.disposition).toContain(
      `attachment; filename="${sheet.number}.pdf"`,
    );
    for (const part of [
      book,
      difference,
      said('en', 'documents.countSheet.counted', { counted: 3, lines: 4 }),
      said('en', 'countSheets.result.short'),
      said('en', 'countSheets.why.miscount'),
      said('en', 'countSheets.result.notCounted'),
      '7.5',
    ]) {
      expect(record.words).toContain(part);
    }
    expect(record.words).not.toContain(
      said('en', 'documents.countSheet.howTo'),
    );

    // In the language of whoever opens it.
    const french = await printed(agent, sheet.id, '?locale=fr-CA');
    expect(french.words).toContain(
      said('fr-CA', 'documents.countSheet.difference'),
    );
  });

  it('prints for whoever may see stock, a place unnamed without locations.view, and not once cancelled (R14)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await started(agent, w.zone);

    const seller = await holding(w.org, 'Seller', ['stock.view']);
    const { words } = await printed(seller, sheet.id);
    expect(words).toContain('SYRUP');
    expect(words).not.toContain('Zone B');
    expect(words).not.toContain('B-01');

    const outsider = await holding(w.org, 'Outsider', ['products.view']);
    await outsider.get(`/v1/count-sheets/${sheet.id}/pdf`).expect(403);
    const beta = await registerOrganization(app, 'beta');
    await beta.agent.get(`/v1/count-sheets/${sheet.id}/pdf`).expect(404);

    await agent.post(`/v1/count-sheets/${sheet.id}/cancel`).expect(204);
    const res = await agent.get(`/v1/count-sheets/${sheet.id}/pdf`).expect(409);
    expect(body<{ message: string }>(res).message).toBe(
      said('en', 'countSheets.cannotPrint', { number: sheet.number }),
    );
  });

  it('is the source of each correction in Movements, which one sheet narrows to, in its export and beside a lot’s trace (R9)', async () => {
    const w = await world();
    const { agent } = w.org;
    const sheet = await mainSubmitted(w);
    const other = await started(agent, w.a3);
    await counted(agent, other, other.lines[0], '1');
    await toReview(agent, other.id);
    await submitted(agent, other.id);

    interface Moved {
      sku: string;
      quantityIn: string | null;
      quantityOut: string | null;
      reasonDetail: string | null;
      balance: string | null;
      document: object | null;
    }
    const movements = async (reader: Agent, query: string) =>
      body<{ entries: Moved[]; period: object | null }>(
        await reader.get(`/v1/stock/movements?${query}`).expect(200),
      );
    const document = {
      kind: 'countSheet',
      id: sheet.id,
      number: sheet.number,
      lentKind: null,
      reportedFrom: null,
    };
    // Seen with stock.view alone, as the sheet is.
    const seller = await holding(w.org, 'Seller', ['stock.view']);
    for (const reader of [agent, seller]) {
      const { entries } = await movements(reader, `countSheetId=${sheet.id}`);
      expect(
        entries
          .map((one) => [
            one.sku,
            one.quantityIn,
            one.quantityOut,
            one.reasonDetail,
            one.document,
          ])
          .toSorted(),
      ).toEqual([
        ['STAND', '2.5000', null, 'found', document],
        ['SYRUP', null, '3.0000', 'damaged', document],
      ]);
    }

    // One code of the sheet's keeps In and Out alone, its period too.
    const one = await movements(
      agent,
      `countSheetId=${sheet.id}&variantId=${w.stand}&from=2020-01-01T00:00:00Z`,
    );
    expect(one.entries.map((entry) => entry.balance)).toEqual([null]);
    expect(one.period).toEqual({
      opening: null,
      quantityIn: '2.5000',
      quantityOut: '0.0000',
      closing: null,
    });

    const [header, ...rows] = rowsOf(
      (
        await agent
          .get(`/v1/stock/movements/export?countSheetId=${sheet.id}`)
          .expect(200)
      ).text,
    );
    expect(rows.map((row) => row[header.indexOf('For')])).toEqual([
      sheet.number,
      sheet.number,
    ]);

    // A lot's trace counts the correction as any other.
    const { lotId } = sheet.lines[2];
    const trace = body<{ balances: { quantity: string }[] }>(
      await agent.get(`/v1/stock/lots/${lotId}/trace`).expect(200),
    );
    expect(trace.balances.map((balance) => balance.quantity)).toEqual([
      '1.0000',
    ]);
    expect(
      (await movements(agent, `lotId=${lotId}`)).entries[0].document,
    ).toEqual(document);
  });

  it('is submitted from To review alone, by whoever may correct counts', async () => {
    const w = await world();
    const { agent } = w.org;
    const counter = await holding(w.org, 'Counter', COUNTER);
    const sheet = await started(agent, w.b1);
    const refusedAs = async (status: string) => {
      const res = await submit(agent, sheet.id).expect(409);
      expect(body<{ message: string }>(res).message).toBe(
        said('en', 'countSheets.cannotSubmit', {
          number: sheet.number,
          status,
        }),
      );
    };
    await refusedAs('counting');
    await toReview(agent, sheet.id);
    await submit(counter, sheet.id).expect(403);
    const beta = await registerOrganization(app, 'beta');
    await submit(beta.agent, sheet.id).expect(404);
    await agent.post(`/v1/count-sheets/${sheet.id}/cancel`).expect(204);
    await refusedAs('cancelled');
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
    const { agent } = w.org;
    const one = await started(agent, w.b1);
    const two = await started(agent, w.b2);
    const three = await started(agent, w.a3);
    await counted(agent, one, one.lines[0], '9');
    await counted(agent, one, one.lines[1], '4');
    await toReview(agent, one.id);
    expect(
      (await list(agent)).entries.map((entry) => entry.differences),
    ).toEqual([null, null, null]);
    await submitted(agent, one.id);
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
    const { agent } = w.org;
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
    await submitted(agent, three.id);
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

  it('has a row in the Activity log for started, counting finished, sent back, submitted and cancelled, by its number, with how many lines and no quantity in it (R9)', async () => {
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

    const next = await started(w.org.agent, w.b1);
    await counted(w.org.agent, next, next.lines[0], '9');
    await toReview(w.org.agent, next.id);
    await submitted(w.org.agent, next.id);
    const [, , last] = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.resourceId, next.id))
      .orderBy(asc(auditLog.id));
    expect(last).toMatchObject({
      action: 'count_sheet.submitted',
      resourceLabel: 'CNT-000002',
      payload: { corrections: 1 },
    });
  });
});
