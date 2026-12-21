import type { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import fc from 'fast-check';

import { readableQuantity } from '../src/common/readable-quantity';
import { addDays } from '../src/common/today';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { todayFor } from './utils/code-facts';
import {
  body,
  createE2eApp,
  createLocation,
  createPartner,
  createVariant,
  registerOrganization,
} from './utils/fixtures';
import { receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { type MessageId, said } from './utils/said';

/**
 * The lists' figures against each record's own page (ADR-099's amendment
 * for #920, R4): the page is the referee. Each run makes one organization
 * with three items, SOAP by the each without lots, BOTTLE by the each and
 * POWDER by the kg in lots, a short lot of each first so a line spans
 * two; and three to five records of both kinds for one store, sharing the
 * items and their lots. Then a generated order of actions, each on a
 * record and done only where the rules allow it: Hand over, the first
 * time a record is named, unless it stays to hand over; Take back and its
 * undo; Close and its undo; on a consignment record, Report sold, its
 * shipment's void, and a customer return on a reported sale sent back to
 * the store.
 *
 * Then, for each kind, every row of its list, on one page and a page of
 * two at a time, gives its record's page's figures, each line's added up
 * by unit by Postgres and compared as numeric(18, 4) text (ADR-025):
 * quantity, handed over, sold, back and still with them, in the list's
 * order, and partly back where it is lent with some back; and its CSV's
 * lines say the same. The value lent keeps its written tests: a total
 * rounded once is not the sum of rounded parts.
 *
 * A fixed seed; a case it finds is kept as a written test in
 * consignment-reads.e2e-spec.ts. It fails where a case named below was
 * reached fewer than REACHED times in its runs, so a change to the
 * generators that thins a case is seen.
 */
const SEED = 920;
const RUNS = 20;
/** How often each case must be reached in the runs (#920's review). */
const REACHED = 5;
/** The test's own limit, by its runs. */
const LIMIT = RUNS * 8_000;

/** SOAP, BOTTLE and POWDER, in that order. */
const ITEMS = [
  { sku: 'SOAP', unit: 'each', tracked: false },
  { sku: 'BOTTLE', unit: 'each', tracked: true },
  { sku: 'POWDER', unit: 'kg', tracked: true },
] as const;

interface RecordSpec {
  consignment: boolean;
  /** Each item's quantity on it, or none; at least one. */
  lines: (number | null)[];
  /** Never handed over, so a row to hand over is listed too. */
  staysToHandOver: boolean;
}

type Act =
  | 'takeBack'
  | 'undoTakeBack'
  | 'close'
  | 'undoClose'
  | 'reportSold'
  | 'void'
  | 'return';

interface Action {
  act: Act;
  /** The record, by its place among the run's, wrapped. */
  record: number;
  /** Which line, lot, close or sale, wrapped. */
  pick: number;
  /** How many, wrapped to what there is, at least one. */
  part: number;
}

interface Run {
  records: RecordSpec[];
  actions: Action[];
}

const recordOf: fc.Arbitrary<RecordSpec> = fc.record({
  consignment: fc.boolean(),
  lines: fc
    .tuple(
      fc.option(fc.integer({ min: 1, max: 6 }), { freq: 4 }),
      fc.option(fc.integer({ min: 1, max: 6 }), { freq: 4 }),
      fc.option(fc.integer({ min: 1, max: 6 }), { freq: 4 }),
    )
    .map((lines) => (lines.some((one) => one !== null) ? lines : [3, 3, null])),
  staysToHandOver: fc.constantFrom(false, false, false, false, true),
});

const runOf: fc.Arbitrary<Run> = fc.record({
  records: fc.array(recordOf, { minLength: 3, maxLength: 5 }),
  actions: fc.array(
    fc.record({
      // Weighted so each case below is reached at least REACHED times in
      // the 20 runs of seed 920, as the test checks: a close undone and a
      // sale voided were reached 2 and 3 times (#920's review).
      act: fc.constantFrom<Act>(
        'takeBack',
        'takeBack',
        'takeBack',
        'undoTakeBack',
        'undoTakeBack',
        'undoTakeBack',
        'close',
        'close',
        'undoClose',
        'undoClose',
        'undoClose',
        'reportSold',
        'reportSold',
        'reportSold',
        'void',
        'void',
        'void',
        'return',
        'return',
        'return',
      ),
      record: fc.nat(4),
      pick: fc.nat(11),
      part: fc.nat(11),
    }),
    { minLength: 10, maxLength: 30 },
  ),
});

/** The cases a run can reach; each must be reached REACHED times or more. */
const CASES = [
  'to hand over',
  'two units',
  'a line over two lots',
  'two records on one lot',
  'taken back',
  'a take-back undone',
  'closed in part',
  'a close undone',
  'reported sold',
  'a sale voided',
  'returned to the store',
  'closed by its figures',
  'partly back',
  'a next page',
] as const;
type Case = (typeof CASES)[number];

interface PageLot {
  lotId: string | null;
  quantity: string;
  stillWithThem: string;
}

interface PageLine {
  id: string;
  variantId: string;
  quantity: string;
  sold: string;
  back: string;
  stillWithThem: string;
  lots: PageLot[];
}

interface Page {
  id: string;
  number: string;
  kind: 'loan' | 'consignment';
  status: string;
  lines: PageLine[];
  takeBacks: { id: string }[];
  closes: { id: string }[];
}

interface Quantity {
  unitOfMeasure: string;
  quantity: string;
  handedOver: string;
  sold: string;
  back: string;
  stillWithThem: string;
}

interface Row {
  id: string;
  number: string;
  partlyBack: boolean;
  quantities: Quantity[];
}

interface List {
  entries: Row[];
  nextCursor: string | null;
}

/** A lot of a sale's line, or the line itself where it has no lots. */
interface Sent {
  lotId: string | null;
  shipped: string;
  returned: string;
}

interface Returnable {
  lineId: string;
  tracksLots: boolean;
  quantityFulfilled: string;
  quantityReturned: string;
  lots: { lotId: string; shipped: string; returned: string }[];
}

interface Sale {
  orderId: string;
  shipmentId: string;
  invoiceId: string | null;
  voided: boolean;
  returned: boolean;
}

describe('The lent records’ lists against each record’s own page, over generated records and actions (e2e)', () => {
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

  // A long test by design: each run's world, its actions and every read
  // of both lists, about 80 requests a run, 20 runs in about 33 seconds on
  // the Mac on 20 December 2026, far past the runner's default of 5. So
  // the test has a limit of its own, by its runs, as Take from's generated
  // test has: room, and no budget.
  it(
    'gives each row of each list, a page at once and two at a time, and each line of its CSV the figures of its record’s own page, by unit, with partly back, over records of both kinds sharing items and lots (R4)',
    { timeout: LIMIT },
    async () => {
      const reached = new Map<Case, number>(CASES.map((each) => [each, 0]));
      const reach = (each: Case) => reached.set(each, reached.get(each)! + 1);
      let runs = 0;

      async function run(spec: Run) {
        runs += 1;
        const org = await registerOrganization(app, `lists-${runs}`);
        const { agent } = org;
        await agent
          .patch('/v1/organization')
          .send({ baseCurrency: 'CAD' })
          .expect(204);
        const today = await todayFor(db, org.organizationId);
        const store = await createPartner(agent, { name: 'Acme Retail' });
        const main = await createLocation(agent, {
          type: 'site',
          name: 'Main',
        });
        // Where goods taken back go: nothing is handed over from it, so
        // an undone take-back always finds them there.
        const returns = await createLocation(agent, {
          type: 'site',
          name: 'Returns',
        });

        const items: string[] = [];
        for (const each of ITEMS) {
          items.push(
            await createVariant(agent, {
              type: 'good',
              name: each.sku,
              variant: {
                sku: each.sku,
                unitOfMeasure: each.unit,
                tracksLots: each.tracked,
              },
            }),
          );
        }
        const unitOf = new Map(
          ITEMS.map((each, index) => [items[index], each.unit]),
        );
        await receive(agent, items[0], main, '200');
        for (const index of [1, 2]) {
          // A short lot taken first, earliest expiry first, then one that
          // lasts: records share both, and a line may span the two.
          await receive(agent, items[index], main, '5', {
            code: `${ITEMS[index].sku}-A`,
            expiry: 'date',
            expiresAt: addDays(today, 60),
          });
          await receive(agent, items[index], main, '200', {
            code: `${ITEMS[index].sku}-B`,
            expiry: 'date',
            expiresAt: addDays(today, 120),
          });
        }

        const ids: string[] = [];
        for (const record of spec.records) {
          ids.push(
            body<{ lentRecord: { id: string } }>(
              await agent
                .post('/v1/lent-records')
                .send({
                  partnerId: store,
                  ...(record.consignment
                    ? { kind: 'consignment' }
                    : { kind: 'loan', purpose: 'show' }),
                  expectedBack: addDays(today, 10),
                  lines: record.lines.flatMap((quantity, index) =>
                    quantity === null
                      ? []
                      : [
                          {
                            variantId: items[index],
                            quantity: String(quantity),
                          },
                        ],
                  ),
                })
                .expect(201),
            ).lentRecord.id,
          );
        }

        const read = async (id: string) =>
          body<{ lentRecord: Page }>(
            await agent.get(`/v1/lent-records/${id}`).expect(200),
          ).lentRecord;
        const handedOver = new Set<string>();
        const takeBacks = new Map<string, string[]>(ids.map((id) => [id, []]));
        const sales = new Map<string, Sale[]>(ids.map((id) => [id, []]));
        const why = 'Entered by mistake';

        for (const action of spec.actions) {
          const at = action.record % ids.length;
          const id = ids[at];
          const record = spec.records[at];
          if (record.staysToHandOver) continue;
          if (!handedOver.has(id)) {
            await agent
              .post(`/v1/lent-records/${id}/hand-over`)
              .send({ fromLocationId: main })
              .expect(204);
            handedOver.add(id);
          }
          const page = await read(id);
          const lent = page.status === 'lent';
          const held = page.lines.flatMap((line) =>
            line.lots
              .filter((lot) => Number(lot.stillWithThem) > 0)
              .map((lot) => ({ line, lot })),
          );
          const many = (still: string) =>
            String(1 + (action.part % Number(still)));

          switch (action.act) {
            case 'takeBack':
            case 'close': {
              if (!lent || !held.length) break;
              const { line, lot } = held[action.pick % held.length];
              const pile = {
                lineId: line.id,
                ...(lot.lotId ? { lotId: lot.lotId } : {}),
                quantity: many(lot.stillWithThem),
              };
              if (action.act === 'takeBack') {
                await agent
                  .post(`/v1/lent-records/${id}/take-back`)
                  .send({
                    piles: [
                      { ...pile, condition: 'good', toLocationId: returns },
                    ],
                  })
                  .expect(204);
                const stack = takeBacks.get(id)!;
                stack.push(
                  (await read(id)).takeBacks.find(
                    (one) => !stack.includes(one.id),
                  )!.id,
                );
                reach('taken back');
              } else {
                await agent
                  .post(`/v1/lent-records/${id}/close`)
                  .send({ piles: [{ ...pile, outcome: 'handed_out' }] })
                  .expect(204);
                reach('closed in part');
              }
              break;
            }
            case 'undoTakeBack': {
              // The last take-back standing alone may be undone.
              const takeBackId = takeBacks.get(id)!.pop();
              if (!takeBackId) break;
              await agent
                .post(`/v1/lent-records/${id}/undo-take-back`)
                .send({ takeBackId, reason: why })
                .expect(204);
              reach('a take-back undone');
              break;
            }
            case 'undoClose': {
              if (!page.closes.length) break;
              await agent
                .post(`/v1/lent-records/${id}/undo-close`)
                .send({
                  closeId: page.closes[action.pick % page.closes.length].id,
                  reason: why,
                })
                .expect(204);
              reach('a close undone');
              break;
            }
            case 'reportSold': {
              const lines = page.lines.filter(
                (line) => Number(line.stillWithThem) > 0,
              );
              if (!record.consignment || !lent || !lines.length) break;
              const line = lines[action.pick % lines.length];
              const sale = body<{
                reportedSale: Omit<Sale, 'voided' | 'returned'>;
              }>(
                await agent
                  .post(`/v1/lent-records/${id}/report-sold`)
                  .send({
                    soldThrough: today,
                    lines: [
                      {
                        lineId: line.id,
                        quantity: many(line.stillWithThem),
                        unitPrice: '5.50',
                        currency: 'CAD',
                      },
                    ],
                  })
                  .expect(201),
              ).reportedSale;
              sales.get(id)!.push({ ...sale, voided: false, returned: false });
              reach('reported sold');
              break;
            }
            case 'void': {
              // A shipment with a return on it is never voided.
              const standing = sales
                .get(id)!
                .filter((sale) => !sale.voided && !sale.returned);
              if (!standing.length) break;
              const sale = standing[action.pick % standing.length];
              if (sale.invoiceId) {
                await agent
                  .delete(`/v1/invoices/${sale.invoiceId}`)
                  .expect(204);
              }
              await agent
                .post(
                  `/v1/orders/${sale.orderId}/shipments/${sale.shipmentId}/void`,
                )
                .send({ reason: 'The store counted wrong' })
                .expect(204);
              sale.voided = true;
              reach('a sale voided');
              break;
            }
            case 'return': {
              // Back to the store only while its record is open (CE13).
              const standing = sales.get(id)!.filter((sale) => !sale.voided);
              if (!lent || !standing.length) break;
              const sale = standing[action.pick % standing.length];
              const returnable = body<Returnable[]>(
                await agent
                  .get(`/v1/orders/${sale.orderId}/returns/returnable`)
                  .expect(200),
              );
              // What of the sale can still come back, a lot or a line
              // without lots, with how many: whole units, as sent.
              const returnables = returnable
                .flatMap((line) => {
                  const lots: Sent[] = line.tracksLots
                    ? line.lots
                    : [
                        {
                          lotId: null,
                          shipped: line.quantityFulfilled,
                          returned: line.quantityReturned,
                        },
                      ];
                  return lots.map((lot) => ({
                    line,
                    lotId: lot.lotId,
                    left: Number(lot.shipped) - Number(lot.returned),
                  }));
                })
                .filter((part) => part.left > 0);
              if (!returnables.length) break;
              const part = returnables[action.pick % returnables.length];
              const quantity = many(String(part.left));
              await agent
                .post(`/v1/orders/${sale.orderId}/returns`)
                .send({
                  reason: 'Customer changed their mind',
                  lentRecordId: id,
                  lines: [
                    part.lotId
                      ? {
                          lineId: part.line.lineId,
                          lots: [{ lotId: part.lotId, quantity }],
                        }
                      : { lineId: part.line.lineId, quantity },
                  ],
                })
                .expect(201);
              sale.returned = true;
              reach('returned to the store');
              break;
            }
          }
        }

        // Each record's page, then its lines added up by unit by Postgres,
        // in the list's order: the most first, then by the unit's name.
        const pages = new Map<string, Page>();
        for (const id of ids) pages.set(id, await read(id));
        const parts = [...pages.values()].flatMap((page) =>
          page.lines.flatMap((line) => {
            const unit = unitOf.get(line.variantId)!;
            return [
              sql`(${page.id}::uuid, ${unit}::text, ${line.quantity}::numeric, 0::numeric, ${line.sold}::numeric, ${line.back}::numeric, ${line.stillWithThem}::numeric)`,
              ...line.lots.map(
                (lot) =>
                  sql`(${page.id}::uuid, ${unit}::text, 0::numeric, ${lot.quantity}::numeric, 0::numeric, 0::numeric, 0::numeric)`,
              ),
            ];
          }),
        );
        const { rows: added } = await db.execute<{
          id: string;
          any_back: boolean;
          quantities: Quantity[];
        }>(sql`
          select u.id, bool_or(u.back > 0) as any_back,
            json_agg(json_build_object(
              'unitOfMeasure', u.unit,
              'quantity', u.quantity::numeric(18, 4)::text,
              'handedOver', u.handed::numeric(18, 4)::text,
              'sold', u.sold::numeric(18, 4)::text,
              'back', u.back::numeric(18, 4)::text,
              'stillWithThem', u.still::numeric(18, 4)::text
            ) order by u.quantity desc, u.unit) as quantities
          from (
            select p.id, p.unit, sum(p.quantity) as quantity,
              sum(p.handed) as handed, sum(p.sold) as sold,
              sum(p.back) as back, sum(p.still) as still
            from (values ${sql.join(parts, sql`, `)})
              as p(id, unit, quantity, handed, sold, back, still)
            group by p.id, p.unit
          ) u
          group by u.id
        `);
        const expected = new Map(
          added.map((row) => {
            const page = pages.get(row.id)!;
            return [
              row.id,
              {
                number: page.number,
                status: page.status,
                partlyBack: page.status === 'lent' && row.any_back,
                quantities: row.quantities,
              },
            ];
          }),
        );

        for (const kind of ['loan', 'consignment'] as const) {
          const ofKind = ids.filter((id) => pages.get(id)!.kind === kind);
          const shown = (rows: Row[]) =>
            rows.map((row) => ({
              number: row.number,
              partlyBack: row.partlyBack,
              quantities: row.quantities,
            }));
          const truth = (rows: Row[]) =>
            rows.map((row) => {
              const { number, partlyBack, quantities } = expected.get(row.id)!;
              return { number, partlyBack, quantities };
            });

          // The first page, every record on it.
          const whole = body<List>(
            await agent.get('/v1/lent-records').query({ kind }).expect(200),
          );
          expect(whole.entries.map((row) => row.id).sort()).toEqual(
            [...ofKind].sort(),
          );
          expect(shown(whole.entries)).toEqual(truth(whole.entries));

          // Two at a time: a next page holds its rows' figures too.
          const paged: Row[] = [];
          let cursor: string | null = null;
          let pagesRead = 0;
          do {
            const next: List = body<List>(
              await agent
                .get('/v1/lent-records')
                .query({ kind, limit: 2, ...(cursor ? { cursor } : {}) })
                .expect(200),
            );
            paged.push(...next.entries);
            cursor = next.nextCursor;
            pagesRead += 1;
          } while (cursor);
          if (pagesRead > 1 && paged.length > 2) reach('a next page');
          expect(paged.map((row) => row.id)).toEqual(
            whole.entries.map((row) => row.id),
          );
          expect(shown(paged)).toEqual(truth(paged));

          // Its CSV: a line for each unit, in the list's order, with the
          // status the list says.
          const [head, ...lines] = (
            await agent
              .get('/v1/lent-records/export')
              .query({ kind })
              .expect(200)
          ).text
            .trim()
            .split(/\r?\n/)
            .map((line) => line.split(','));
          const column = (id: MessageId) => head.indexOf(said('en', id));
          const columns: MessageId[] = [
            'exports.column.status',
            'exports.column.quantity',
            ...(kind === 'consignment'
              ? ([
                  'exports.column.sent',
                  'exports.column.sold',
                  'exports.column.back',
                ] as MessageId[])
              : []),
            'exports.column.stillWithThem',
            'exports.column.unit',
          ];
          for (const id of columns) expect(column(id), id).toBeGreaterThan(-1);
          const statusWords: Record<string, MessageId> = {
            to_hand_over: 'loans.status.toHandOver',
            lent:
              kind === 'consignment'
                ? 'loans.status.onConsignment'
                : 'loans.status.lent',
            closed: 'loans.status.closed',
          };
          const number = column('exports.column.number');
          expect(
            ofKind.map((id) => ({
              number: pages.get(id)!.number,
              lines: lines
                .filter((line) => line[number] === pages.get(id)!.number)
                .map((line) => columns.map((one) => line[column(one)])),
            })),
          ).toEqual(
            ofKind.map((id) => {
              const known = expected.get(id)!;
              return {
                number: known.number,
                lines: known.quantities.map((unit) => [
                  said(
                    'en',
                    known.partlyBack
                      ? 'loans.status.partlyBack'
                      : statusWords[known.status],
                  ),
                  readableQuantity(unit.quantity),
                  ...(kind === 'consignment'
                    ? [
                        readableQuantity(unit.handedOver),
                        readableQuantity(unit.sold),
                        readableQuantity(unit.back),
                      ]
                    : []),
                  readableQuantity(unit.stillWithThem),
                  said(
                    'en',
                    `products.unit.${unit.unitOfMeasure}` as MessageId,
                  ),
                ]),
              };
            }),
          );
        }

        // The cases this run reached.
        const all = [...pages.values()];
        if (all.some((page) => page.status === 'to_hand_over')) {
          reach('to hand over');
        }
        if (all.some((page) => page.status === 'closed')) {
          reach('closed by its figures');
        }
        if ([...expected.values()].some((known) => known.partlyBack)) {
          reach('partly back');
        }
        if (
          [...expected.values()].some((known) => known.quantities.length > 1)
        ) {
          reach('two units');
        }
        if (
          all.some((page) => page.lines.some((line) => line.lots.length > 1))
        ) {
          reach('a line over two lots');
        }
        const recordsOn = new Map<string, Set<string>>();
        for (const page of all) {
          for (const line of page.lines) {
            for (const lot of line.lots) {
              if (!lot.lotId) continue;
              const on = recordsOn.get(lot.lotId) ?? new Set<string>();
              on.add(page.id);
              recordsOn.set(lot.lotId, on);
            }
          }
        }
        if ([...recordsOn.values()].some((on) => on.size > 1)) {
          reach('two records on one lot');
        }
      }

      // fast-check stops 20 seconds before the test's limit, so a failure
      // found and still shrinking is reported with its case as far as it
      // shrank, where the limit would end the test with none (#920's step
      // 6: shrinking ran past 160 s). Stopped with no failure, too few runs
      // fail it, as the limit would.
      await fc.assert(fc.asyncProperty(runOf, run), {
        seed: SEED,
        numRuns: RUNS,
        plugins: [
          fc.interruptAfterTimeLimit(LIMIT - 20_000, { failOnInterrupt: true }),
        ],
      });

      expect(
        CASES.filter((each) => reached.get(each)! < REACHED),
        JSON.stringify(Object.fromEntries(reached)),
      ).toEqual([]);
    },
  );
});
