import type { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import fc from 'fast-check';

import { addDays } from '../src/common/today';
import { todayOf } from '../src/core/organizations/time-zone';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { expectFactsKept } from './utils/code-facts';
import { body, createE2eApp, registerOrganization } from './utils/fixtures';
import { partner, recipe, site } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';

/**
 * The kept facts over generated orders of writes (ADR-095, R3, R6, 11a):
 * each run three new codes at two new places, A tracked by lot, B made
 * from C by a recipe. Each starts the same: stock, then a return, a void
 * and a reversal, a line closed and reopened. Then eight to fifteen writes
 * of the inventory's list in any order, a return, a void and a reversal
 * (a line reopened, a place made available again, an item made active
 * again, a type changed back) among them. After each, accepted or
 * refused, every kept row and pool equals what the rule works out
 * (expectFactsKept): the truth is the worked-out read, never a figure
 * worked out here.
 *
 * A write may be refused, a shipment of more than there is or a return
 * of a tracked line without its lots: a refusal is a 4xx and changes
 * nothing, and the rows must still hold. A fixed seed; a case it finds is
 * kept as a written test in code-facts-saves.e2e-spec.ts.
 */
const SEED = 716;
const RUNS = 25;

/** A run's code, its lot and its place, by their place among them. */
type Code = 0 | 1 | 2;
type LotOf = 0 | 1 | 2;
type Place = 0 | 1;

type Write =
  | {
      do: 'receive';
      code: Code;
      place: Place;
      lot: LotOf;
      quantity: number;
      priced: boolean;
    }
  | { do: 'out'; code: Code; place: Place; lot: LotOf; quantity: number }
  | { do: 'transfer'; code: Code; place: Place; lot: LotOf; quantity: number }
  | { do: 'sell'; code: Code; quantity: number }
  | { do: 'ship'; sale: number; quantity: number }
  | { do: 'void'; shipment: number }
  | { do: 'return'; shipment: number; quantity: number }
  | { do: 'buy'; code: Code; quantity: number }
  | {
      do: 'receiveLine';
      purchase: number;
      place: Place;
      lot: LotOf;
      quantity: number;
    }
  | { do: 'closeLine' | 'reopenLine' | 'cancel'; line: number }
  | { do: 'point'; code: Code; reorderPoint: number | null }
  | { do: 'available'; place: Place; available: boolean }
  | { do: 'expiry'; lot: LotOf; days: number }
  | { do: 'moveLot'; from: LotOf; to: LotOf; place: Place; quantity: number }
  | { do: 'cost' }
  | { do: 'active'; code: Code; active: boolean }
  | { do: 'equipment'; code: Code; equipment: boolean }
  | { do: 'release'; place: Place; quantity: number }
  | { do: 'output'; run: number; quantity: number }
  | { do: 'closeRun' | 'cancelRun'; run: number };

const codeOf = fc.constantFrom<Code>(0, 1, 2);
const lotOf = fc.constantFrom<LotOf>(0, 1, 2);
const placeOf = fc.constantFrom<Place>(0, 1);
const quantity = fc.integer({ min: 1, max: 12 });
const which = fc.nat(3);

const write: fc.Arbitrary<Write> = fc.oneof(
  {
    weight: 6,
    arbitrary: fc.record({
      do: fc.constant('receive' as const),
      code: codeOf,
      place: placeOf,
      lot: lotOf,
      quantity,
      priced: fc.boolean(),
    }),
  },
  ...(['out', 'transfer'] as const).map((kind) => ({
    weight: 2,
    arbitrary: fc.record({
      do: fc.constant(kind),
      code: codeOf,
      place: placeOf,
      lot: lotOf,
      quantity,
    }),
  })),
  ...(['sell', 'buy'] as const).map((kind) => ({
    weight: 3,
    arbitrary: fc.record({ do: fc.constant(kind), code: codeOf, quantity }),
  })),
  {
    weight: 3,
    arbitrary: fc.record({
      do: fc.constant('ship' as const),
      sale: which,
      quantity,
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      do: fc.constant('void' as const),
      shipment: which,
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      do: fc.constant('return' as const),
      shipment: which,
      quantity,
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      do: fc.constant('receiveLine' as const),
      purchase: which,
      place: placeOf,
      lot: lotOf,
      quantity,
    }),
  },
  ...(['closeLine', 'reopenLine', 'cancel'] as const).map((kind) => ({
    weight: 1,
    arbitrary: fc.record({ do: fc.constant(kind), line: fc.nat(7) }),
  })),
  {
    weight: 2,
    arbitrary: fc.record({
      do: fc.constant('point' as const),
      code: codeOf,
      reorderPoint: fc.option(fc.integer({ min: 1, max: 40 }), { freq: 4 }),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      do: fc.constant('available' as const),
      place: placeOf,
      available: fc.boolean(),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      do: fc.constant('expiry' as const),
      lot: lotOf,
      days: fc.integer({ min: -3, max: 3 }),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      do: fc.constant('moveLot' as const),
      from: lotOf,
      to: lotOf,
      place: placeOf,
      quantity,
    }),
  },
  { weight: 1, arbitrary: fc.record({ do: fc.constant('cost' as const) }) },
  {
    weight: 1,
    arbitrary: fc.record({
      do: fc.constant('active' as const),
      code: codeOf,
      active: fc.boolean(),
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      do: fc.constant('equipment' as const),
      code: codeOf,
      equipment: fc.boolean(),
    }),
  },
  {
    weight: 2,
    arbitrary: fc.record({
      do: fc.constant('release' as const),
      place: placeOf,
      quantity,
    }),
  },
  {
    weight: 1,
    arbitrary: fc.record({
      do: fc.constant('output' as const),
      run: which,
      quantity,
    }),
  },
  ...(['closeRun', 'cancelRun'] as const).map((kind) => ({
    weight: 1,
    arbitrary: fc.record({ do: fc.constant(kind), run: which }),
  })),
);

describe('The kept facts over generated orders of writes (e2e)', () => {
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

  it(
    'keeps every code’s row and pools as the rule works them out after each write, over generated receipts, shipments, sales and purchases, voids, returns, lines closed and reopened, points, places, lots, costs, items and runs',
    { timeout: RUNS * 8_000 },
    async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const { agent } = alpha;
      const today = await db.transaction((tx) =>
        todayOf(tx, alpha.organizationId),
      );
      // Costs are given in the organization's own currency.
      await agent
        .patch('/v1/organization')
        .send({ baseCurrency: 'CAD' })
        .expect(204);
      const customer = await partner(agent, 'Northside');
      const supplier = await partner(agent, 'Harbour');
      /** Each lot's code and its first day: soon, years away, expired. */
      const LOTS = [
        { code: 'SOON', expiresAt: addDays(today, 2) },
        { code: 'FAR', expiresAt: '2099-01-01' },
        { code: 'OLD', expiresAt: '2020-01-01' },
      ];
      let runs = 0;

      async function run(writes: Write[]) {
        runs += 1;
        const items: { productId: string; variantId: string; type: string }[] =
          [];
        for (const [sku, type, tracksLots] of [
          [`A-${runs}`, 'good', true],
          [`B-${runs}`, 'good', false],
          [`C-${runs}`, 'material', false],
        ] as const) {
          const { product } = body<{
            product: { id: string; variants: { id: string }[] };
          }>(
            await agent
              .post('/v1/products')
              .send({ type, name: sku, variant: { sku, tracksLots } })
              .expect(201),
          );
          items.push({
            productId: product.id,
            variantId: product.variants[0].id,
            type,
          });
        }
        const places = [
          await site(agent, `P0-${runs}`),
          await site(agent, `P1-${runs}`),
        ];
        const bomId = await recipe(
          agent,
          items[1].variantId,
          items[2].variantId,
          '1',
        );
        const lines: {
          orderId: string;
          lineId: string;
          code: Code;
          units: number;
        }[] = [];
        const sales: (typeof lines)[number][] = [];
        const purchases: (typeof lines)[number][] = [];
        const shipments: { orderId: string; id: string; lineId: string }[] = [];
        const pointed = new Set<Code>();
        const runIds: string[] = [];
        const tracked = (code: Code) => code === 0;
        const pick = <T>(list: T[], at: number): T | undefined =>
          list.length ? list[at % list.length] : undefined;

        /** A's lot by its place among LOTS: its id once it has one. */
        async function lotIdOf(lot: LotOf): Promise<string | undefined> {
          const { rows } = await db.execute<{ id: string }>(sql`
            select id from lots
            where variant_id = ${items[0].variantId}::uuid
              and code = ${LOTS[lot].code}
          `);
          return rows[0]?.id;
        }

        /** A receipt's lot: the one there is, or a new one with its day. */
        async function lotFor(code: Code, lot: LotOf) {
          if (!tracked(code)) return undefined;
          return (await lotIdOf(lot))
            ? { code: LOTS[lot].code }
            : { ...LOTS[lot], expiry: 'date' };
        }

        /** A write's answer: served or refused, never a fault. */
        const settled = async (
          request: { status: number } | PromiseLike<{ status: number }>,
        ) => {
          const { status } = await request;
          expect(status).toBeLessThan(500);
          return status < 300;
        };

        /**
         * A one-line order, confirmed: none when refused, as an order of an
         * item no longer in use is; a draft when its confirming is.
         */
        async function placed(
          direction: 'sale' | 'purchase',
          code: Code,
          units: number,
        ) {
          const res = await agent.post('/v1/orders').send({
            partnerId: direction === 'sale' ? customer : supplier,
            direction,
            lines: [
              {
                variantId: items[code].variantId,
                quantityOrdered: String(units),
                unitPrice: '0',
                currency: 'CAD',
              },
            ],
          });
          if (!(await settled(res))) return undefined;
          const made = body<{
            order: { id: string; lines: { id: string }[] };
          }>(res).order;
          await settled(
            agent.patch(`/v1/orders/${made.id}`).send({ status: 'confirmed' }),
          );
          return { orderId: made.id, lineId: made.lines[0].id, code, units };
        }

        async function apply(step: Write) {
          switch (step.do) {
            case 'receive': {
              const item = items[step.code];
              const lot = await lotFor(step.code, step.lot);
              if (!step.priced) {
                await settled(
                  agent.post('/v1/stock/movements').send({
                    variantId: item.variantId,
                    toLocationId: places[step.place],
                    quantity: String(step.quantity),
                    reason: 'receipt',
                    lot,
                  }),
                );
                return;
              }
              const bought = await placed('purchase', step.code, step.quantity);
              if (!bought) return;
              await settled(
                agent
                  .post(
                    `/v1/orders/${bought.orderId}/lines/${bought.lineId}/receipts`,
                  )
                  .send({
                    toLocationId: places[step.place],
                    quantity: String(step.quantity),
                    lot,
                  }),
              );
              return;
            }
            case 'out':
            case 'transfer': {
              const item = items[step.code];
              await settled(
                agent.post('/v1/stock/movements').send({
                  variantId: item.variantId,
                  lotId: tracked(step.code)
                    ? await lotIdOf(step.lot)
                    : undefined,
                  fromLocationId: places[step.place],
                  quantity: String(step.quantity),
                  ...(step.do === 'out'
                    ? {
                        reason: 'adjustment',
                        reasonDetail: 'damaged',
                        note: 'Broken in the move',
                      }
                    : {
                        reason: 'transfer',
                        toLocationId: places[1 - step.place],
                      }),
                }),
              );
              return;
            }
            case 'sell':
            case 'buy': {
              const line = await placed(
                step.do === 'sell' ? 'sale' : 'purchase',
                step.code,
                step.quantity,
              );
              if (!line) return;
              lines.push(line);
              (step.do === 'sell' ? sales : purchases).push(line);
              return;
            }
            case 'ship': {
              const sale = pick(sales, step.sale);
              if (!sale) return;
              const res = await agent
                .post(`/v1/orders/${sale.orderId}/shipments`)
                .send({
                  // From where the start's stock is.
                  fromLocationId: places[0],
                  lines: [
                    {
                      lineId: sale.lineId,
                      quantity: String(Math.min(step.quantity, sale.units)),
                    },
                  ],
                });
              if (await settled(res)) {
                shipments.push({
                  orderId: sale.orderId,
                  id: body<{ shipment: { id: string } }>(res).shipment.id,
                  lineId: sale.lineId,
                });
              }
              return;
            }
            case 'void': {
              const shipment = pick(shipments, step.shipment);
              if (!shipment) return;
              await settled(
                agent
                  .post(
                    `/v1/orders/${shipment.orderId}/shipments/${shipment.id}/void`,
                  )
                  .send({ reason: 'Recorded before the box left' }),
              );
              return;
            }
            case 'return': {
              const shipment = pick(shipments, step.shipment);
              if (!shipment) return;
              await settled(
                agent.post(`/v1/orders/${shipment.orderId}/returns`).send({
                  toLocationId: places[0],
                  reason: 'Damaged in transit',
                  lines: [
                    {
                      lineId: shipment.lineId,
                      quantity: String(step.quantity),
                    },
                  ],
                }),
              );
              return;
            }
            case 'receiveLine': {
              const purchase = pick(purchases, step.purchase);
              if (!purchase) return;
              await settled(
                agent
                  .post(
                    `/v1/orders/${purchase.orderId}/lines/${purchase.lineId}/receipts`,
                  )
                  .send({
                    toLocationId: places[step.place],
                    quantity: String(step.quantity),
                    lot: await lotFor(purchase.code, step.lot),
                  }),
              );
              return;
            }
            case 'closeLine':
            case 'reopenLine':
            case 'cancel': {
              const line = pick(lines, step.line);
              if (!line) return;
              const path = `/v1/orders/${line.orderId}`;
              await settled(
                step.do === 'cancel'
                  ? agent.patch(path).send({ status: 'cancelled' })
                  : step.do === 'closeLine'
                    ? agent
                        .post(`${path}/lines/${line.lineId}/close`)
                        .send({ reason: 'No more' })
                    : agent.post(`${path}/lines/${line.lineId}/reopen`),
              );
              return;
            }
            case 'point': {
              const path = `/v1/stock/reorder-points/${items[step.code].variantId}`;
              if (step.reorderPoint === null) {
                if (await settled(agent.delete(path))) {
                  pointed.delete(step.code);
                }
                return;
              }
              const fields = {
                source: 'bought',
                reorderPoint: String(step.reorderPoint),
                rule: 'just_enough',
              };
              const saved = await settled(
                pointed.has(step.code)
                  ? agent.put(path).send(fields)
                  : agent.post(path).send(fields),
              );
              if (saved) pointed.add(step.code);
              return;
            }
            case 'available': {
              await settled(
                agent
                  .patch(`/v1/locations/${places[step.place]}`)
                  .send({ isAvailable: step.available }),
              );
              return;
            }
            case 'expiry': {
              const lotId = await lotIdOf(step.lot);
              if (!lotId) return;
              await settled(
                agent.patch(`/v1/stock/lots/${lotId}`).send({
                  expiry: 'date',
                  expiresAt: addDays(today, step.days),
                }),
              );
              return;
            }
            case 'moveLot': {
              const from = await lotIdOf(step.from);
              if (!from || step.from === step.to) return;
              const to = await lotIdOf(step.to);
              await settled(
                agent.post(`/v1/stock/lots/${from}/lot-changes`).send({
                  locationId: places[step.place],
                  quantity: String(step.quantity),
                  note: 'Two runs in one delivery',
                  ...(to
                    ? { toLotId: to }
                    : { lot: { ...LOTS[step.to], expiry: 'date' } }),
                }),
              );
              return;
            }
            case 'cost': {
              const { entries } = body<{
                entries: { id: string; takesCost: boolean }[];
              }>(await agent.get('/v1/costs/needs-cost').expect(200));
              const waiting = entries.find((entry) => entry.takesCost);
              if (!waiting) return;
              await settled(
                agent
                  .put(`/v1/costs/valuations/${waiting.id}`)
                  .send({ unitPrice: '2.00', currency: 'CAD' }),
              );
              return;
            }
            case 'active':
            case 'equipment': {
              const item = items[step.code];
              await settled(
                agent
                  .patch(`/v1/products/${item.productId}`)
                  .send(
                    step.do === 'active'
                      ? { isActive: step.active }
                      : { type: step.equipment ? 'equipment' : item.type },
                  ),
              );
              return;
            }
            case 'release': {
              const res = await agent.post('/v1/production-orders').send({
                outputVariantId: items[1].variantId,
                bomId,
                locationId: places[step.place],
                quantityPlanned: String(step.quantity),
              });
              if (!(await settled(res))) return;
              const { id } = body<{ productionOrder: { id: string } }>(
                res,
              ).productionOrder;
              if (
                await settled(
                  agent
                    .post(`/v1/production-orders/${id}/release`)
                    .send({ sourceLocationId: places[step.place] }),
                )
              ) {
                runIds.push(id);
              }
              return;
            }
            case 'output': {
              const id = pick(runIds, step.run);
              if (!id) return;
              await settled(
                agent
                  .post(`/v1/production-orders/${id}/output`)
                  .send({ quantity: String(step.quantity) }),
              );
              return;
            }
            case 'closeRun':
            case 'cancelRun': {
              const id = pick(runIds, step.run);
              if (!id) return;
              await settled(
                step.do === 'closeRun'
                  ? agent.post(`/v1/production-orders/${id}/close`).send({})
                  : agent
                      .post(`/v1/production-orders/${id}/cancel`)
                      .send({ reason: 'Not needed after all' }),
              );
              return;
            }
          }
        }

        // Each run starts the same: stock at P0, A in two lots, B and C
        // without; then a return, a void and a reversal, a line closed
        // and reopened. The writes generated follow.
        const start: Write[] = [
          {
            do: 'receive',
            code: 0,
            place: 0,
            lot: 0,
            quantity: 10,
            priced: false,
          },
          {
            do: 'receive',
            code: 0,
            place: 0,
            lot: 1,
            quantity: 10,
            priced: true,
          },
          {
            do: 'receive',
            code: 1,
            place: 0,
            lot: 0,
            quantity: 10,
            priced: false,
          },
          {
            do: 'receive',
            code: 2,
            place: 0,
            lot: 0,
            quantity: 20,
            priced: true,
          },
          { do: 'sell', code: 1, quantity: 3 },
          { do: 'ship', sale: 0, quantity: 3 },
          { do: 'return', shipment: 0, quantity: 1 },
          { do: 'sell', code: 2, quantity: 2 },
          { do: 'ship', sale: 1, quantity: 2 },
          { do: 'void', shipment: 1 },
          { do: 'buy', code: 2, quantity: 5 },
          { do: 'closeLine', line: 2 },
          { do: 'reopenLine', line: 2 },
        ];
        await expectFactsKept(db, alpha.organizationId);
        for (const step of [...start, ...writes]) {
          await apply(step);
          await expectFactsKept(db, alpha.organizationId);
        }
      }

      await fc.assert(
        fc.asyncProperty(fc.array(write, { minLength: 8, maxLength: 15 }), run),
        { seed: SEED, numRuns: RUNS },
      );
    },
  );
});
