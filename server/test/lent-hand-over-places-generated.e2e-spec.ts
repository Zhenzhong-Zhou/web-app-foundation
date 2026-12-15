import type { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import fc from 'fast-check';

import { addDays } from '../src/common/today';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { usableByItem } from '../src/modules/stock/usable-stock';
import { todayFor } from './utils/code-facts';
import {
  body,
  createE2eApp,
  createLocation,
  createPartner,
  registerOrganization,
} from './utils/fixtures';
import { lendToHolder } from './utils/holders';
import { item, order, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';

/**
 * Take from's places against the proposal at each place (ADR-099's
 * amendment for #882, R3): the proposal is the referee. Each run makes a
 * site with a zone inside it, two shelves in each, one of the four set
 * apart; three or four items, tracked or not, their stock in lots that are
 * expired, expire before the day back, last, or never expire; one unit of
 * the first lent to a holder already; confirmed sales that hold part of an
 * item's usable stock or all of it; and a record of two to four lines, a
 * tracked line's lot asked for in some runs, a loan or a consignment
 * record, whose lots are held to its store's minimum days left in place
 * of a day back (ADR-099, amended, CE9). Then it reads Take from's
 * places, and the proposal at each place returned, and holds each line
 * there to it:
 *
 * - at a place marked available, what it hands over is the line less the
 *   proposal's shortfall there, at a place not available 0, each worked
 *   out by Postgres and compared as numeric(18, 4) text (ADR-025);
 * - what is there by hand is the proposal's piles there, added up;
 * - a place is by hand only where it is not available, or where none of
 *   the proposal's piles is within reach: one asked for, or one neither
 *   expired nor expiring before the day back.
 *
 * Every exact place of our own that holds some of the record is listed,
 * and no holder's place nor another organization's; the lines typed before
 * a record exists are answered as the record is (A3). The truth is the
 * proposal's read, never a figure worked out here. A fixed seed; a case it
 * finds is kept as a written test in lent-hand-over-places.e2e-spec.ts.
 * It fails where a case named below was never reached in its runs.
 */
const SEED = 882;
const RUNS = 30;

/** Shelves A and B in the site, C and D in its zone. */
type Shelf = 0 | 1 | 2 | 3;
type Expiry = 'expired' | 'short' | 'lasting' | 'none';

interface Goods {
  tracked: boolean;
  /** Each lot's expiry, `days` placing its day by its kind. */
  lots: { expiry: Expiry; days: number }[];
  /** Each pile received: a shelf, a lot by its place among `lots`. */
  piles: { shelf: Shelf; lot: number; quantity: number }[];
  /** A confirmed sale holding none, all, or all but `left` of it usable. */
  hold: 'none' | 'part' | 'all';
  left: number;
}

interface Run {
  /**
   * The days from today to the day expected back; for a consignment
   * record, the store's minimum days left, its own day tomorrow.
   */
  back: number;
  /** A consignment record (ADR-099, amended, CE9), or a loan. */
  consignment: boolean;
  setApart: Shelf;
  goods: Goods[];
  /** The record's lines, one an item in order, `asked` a pile's lot. */
  lines: { quantity: number; asked: number | null }[];
}

const shelfOf = fc.constantFrom<Shelf>(0, 1, 2, 3);

const goodsOf: fc.Arbitrary<Goods> = fc.record({
  tracked: fc.boolean(),
  lots: fc.array(
    fc.record({
      expiry: fc.constantFrom<Expiry>('expired', 'short', 'lasting', 'none'),
      days: fc.nat(40),
    }),
    { minLength: 1, maxLength: 3 },
  ),
  piles: fc.array(
    fc.record({
      shelf: shelfOf,
      lot: fc.nat(2),
      quantity: fc.integer({ min: 1, max: 12 }),
    }),
    { minLength: 0, maxLength: 3 },
  ),
  hold: fc.constantFrom<Goods['hold']>('none', 'none', 'part', 'all'),
  left: fc.integer({ min: 1, max: 4 }),
});

const runOf: fc.Arbitrary<Run> = fc.record({
  back: fc.integer({ min: 2, max: 20 }),
  consignment: fc.boolean(),
  setApart: shelfOf,
  goods: fc.array(goodsOf, { minLength: 3, maxLength: 4 }),
  lines: fc.array(
    fc.record({
      quantity: fc.integer({ min: 1, max: 15 }),
      asked: fc.option(fc.nat(2), { freq: 2 }),
    }),
    { minLength: 2, maxLength: 4 },
  ),
});

/** The cases a run can reach; each must be reached in some run. */
const CASES = [
  'held in part',
  'held in full',
  'expired',
  'not lasting',
  'asked for and expired',
  'asked for and good',
  'set apart',
  'a zone or a site over two shelves',
  'untracked',
  'nothing anywhere',
  'a holder’s place',
  'a consignment record',
] as const;
type Case = (typeof CASES)[number];

interface PlaceLine {
  lineId: string;
  canHandOver: string;
  byHand: string;
}

interface Place {
  locationId: string;
  locationName: string | null;
  type: string;
  hasPlacesInside: boolean;
  isAvailable: boolean;
  byHandOnly: boolean;
  lines: PlaceLine[];
}

interface Places {
  lines: { lineId: string; sku: string; quantity: string }[];
  places: Place[];
}

interface PlanLine {
  lineId: string;
  sku: string;
  quantity: string;
  tracksLots: boolean;
  shortBy: string | null;
  heldForSales: { takeable: string } | null;
  piles: {
    locationId: string;
    onHand: string;
    expired: boolean;
    expiresBeforeDue: boolean;
    asked: boolean;
  }[];
}

describe('Take from’s places against the proposal at each place, over generated stock (e2e)', () => {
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
    'gives at each place what the proposal there hands over, what it lists by hand and whether any of it is within reach, and lists every place of our own that holds some, over generated places, lots, holds and lines asked for (R3)',
    { timeout: RUNS * 8_000 },
    async () => {
      const org = await registerOrganization(app, 'alpha');
      const { agent } = org;
      const today = await todayFor(db, org.organizationId);
      const acme = await createPartner(agent, { name: 'Acme Retail' });
      const customer = await createPartner(agent, {
        name: 'Northside Pharmacy',
      });
      const reached = new Map<Case, number>(CASES.map((each) => [each, 0]));
      const reach = (each: Case) => reached.set(each, reached.get(each)! + 1);
      let runs = 0;

      /** A lot's expiry as a receipt sends it, by its kind. */
      function expiryOf(
        lot: Goods['lots'][number],
        back: number,
      ): { expiry: 'date' | 'none'; expiresAt?: string } {
        switch (lot.expiry) {
          case 'expired':
            return {
              expiry: 'date',
              expiresAt: addDays(today, -1 - (lot.days % 5)),
            };
          case 'short':
            return {
              expiry: 'date',
              expiresAt: addDays(today, lot.days % back),
            };
          case 'lasting':
            return {
              expiry: 'date',
              expiresAt: addDays(today, back + lot.days),
            };
          case 'none':
            return { expiry: 'none' };
        }
      }

      async function lotIdOf(variantId: string, code: string) {
        const { rows } = await db.execute<{ id: string }>(sql`
          select id from lots
          where organization_id = ${org.organizationId}::uuid
            and variant_id = ${variantId}::uuid
            and code = ${code}
        `);
        return rows[0].id;
      }

      async function run(spec: Run) {
        runs += 1;
        const n = runs;
        const place = (name: string, type: string, parentId?: string) =>
          createLocation(agent, { type, name: `${name}-${n}`, parentId });
        const site = await place('Site', 'site');
        const zone = await place('Zone', 'zone', site);
        const shelves = [
          await place('Shelf A', 'shelf', site),
          await place('Shelf B', 'shelf', site),
          await place('Shelf C', 'shelf', zone),
          await place('Shelf D', 'shelf', zone),
        ];
        await agent
          .patch(`/v1/locations/${shelves[spec.setApart]}`)
          .send({ isAvailable: false })
          .expect(204);

        const items: string[] = [];
        /** Each item's goods, by its code. */
        const goodsBySku = new Map<string, Goods>();
        for (const [index, goods] of spec.goods.entries()) {
          items.push(await item(agent, `I${n}-${index}`, goods.tracked));
          goodsBySku.set(`I${n}-${index}`, goods);
        }
        const lineCount = Math.min(spec.lines.length, spec.goods.length);

        // One of the first item already with a holder: a holder's place
        // that holds some of the record, never to be listed.
        const holderLot = spec.goods[0].tracked ? `H${n}` : null;
        await receive(
          agent,
          items[0],
          shelves[0],
          '1',
          holderLot ? { code: holderLot, expiry: 'none' } : undefined,
        );
        await lendToHolder(app, org, {
          variantId: items[0],
          fromLocationId: shelves[0],
          quantity: '1',
          partnerId: acme,
          lotId: holderLot ? await lotIdOf(items[0], holderLot) : null,
        });

        // The stock, each tracked pile in its lot, each lot's day sent once.
        const codeOf = (index: number, lot: number) => `L${n}-${index}-${lot}`;
        for (const [index, goods] of spec.goods.entries()) {
          const made = new Set<number>();
          for (const pile of goods.piles) {
            const lot = pile.lot % goods.lots.length;
            const sent = !goods.tracked
              ? undefined
              : made.has(lot)
                ? { code: codeOf(index, lot) }
                : {
                    code: codeOf(index, lot),
                    ...expiryOf(goods.lots[lot], spec.back),
                  };
            made.add(lot);
            await receive(
              agent,
              items[index],
              shelves[pile.shelf],
              String(pile.quantity),
              sent,
            );
          }
        }

        // Confirmed sales on the record's items: all of what is usable
        // held, or all but `left`, sized by usable stock's own rule.
        for (const [index, goods] of spec.goods.slice(0, lineCount).entries()) {
          if (goods.hold === 'none') continue;
          let quantity = '500';
          if (goods.hold === 'part') {
            const { rows } = await db.execute<{ sale: string }>(sql`
              select greatest(coalesce(u.usable, 0) - ${goods.left}::numeric, 0)
                ::numeric(18, 4)::text as sale
              from (values (${items[index]}::uuid)) as v(variant_id)
              left join (${usableByItem(
                org.organizationId,
                today,
                sql`(${items[index]}::uuid)`,
              )}) u on u.variant_id = v.variant_id
            `);
            quantity = rows[0].sale;
            if (quantity === '0.0000') continue;
          }
          await order(agent, 'sale', customer, items[index], quantity);
        }

        const lines = spec.lines.slice(0, lineCount).map((line, index) => {
          const goods = spec.goods[index];
          const asked =
            goods.tracked && line.asked !== null && goods.piles.length
              ? goods.piles[line.asked % goods.piles.length].lot %
                goods.lots.length
              : null;
          return {
            variantId: items[index],
            quantity: String(line.quantity),
            asked,
          };
        });
        const sent: {
          variantId: string;
          quantity: string;
          askedLotId?: string;
        }[] = [];
        for (const [index, line] of lines.entries()) {
          sent.push({
            variantId: line.variantId,
            quantity: line.quantity,
            ...(line.asked !== null && {
              askedLotId: await lotIdOf(
                line.variantId,
                codeOf(index, line.asked),
              ),
            }),
          });
        }
        const expectedBack = addDays(today, spec.back);
        // A consignment record is held to its store's minimum days left,
        // `back` days, never to its own day (CE9); a loan to its day, the
        // store's minimum, set all the same, left aside.
        await agent
          .patch(`/v1/partners/${acme}`)
          .send({ minDaysLeft: spec.consignment ? spec.back : spec.back + 7 })
          .expect(204);
        const record = body<{ lentRecord: { id: string } }>(
          await agent
            .post('/v1/lent-records')
            .send({
              partnerId: acme,
              ...(spec.consignment
                ? { kind: 'consignment', expectedBack: addDays(today, 1) }
                : { purpose: 'show', expectedBack }),
              lines: sent,
            })
            .expect(201),
        ).lentRecord;
        if (spec.consignment) reach('a consignment record');

        const read = body<Places>(
          await agent
            .get(`/v1/lent-records/${record.id}/hand-over/places`)
            .expect(200),
        );
        const proposals = new Map<string, PlanLine[]>();
        for (const each of read.places) {
          proposals.set(
            each.locationId,
            body<{ handOver: { lines: PlanLine[] } }>(
              await agent
                .get(`/v1/lent-records/${record.id}/hand-over`)
                .query({ fromLocationId: each.locationId })
                .expect(200),
            ).handOver.lines,
          );
        }

        // Each place as the database has it: ours, available, with places
        // inside.
        const listedIds = read.places.map((each) => each.locationId);
        const truth = new Map<
          string,
          { own: boolean; available: boolean; inside: boolean }
        >();
        if (listedIds.length) {
          const { rows } = await db.execute<{
            id: string;
            own: boolean;
            available: boolean;
            inside: boolean;
          }>(sql`
            select l.id, l.holder is null as own, l.is_available as available,
              exists (
                select 1 from locations c
                where c.parent_id = l.id
                  and c.organization_id = l.organization_id
              ) as inside
            from locations l
            where l.organization_id = ${org.organizationId}::uuid
              and l.id in (${sql.join(
                listedIds.map((id) => sql`${id}::uuid`),
                sql`, `,
              )})
          `);
          for (const row of rows) truth.set(row.id, row);
        }
        // Only places of our own, never a holder's nor another
        // organization's.
        expect(listedIds.filter((id) => !truth.get(id)?.own)).toEqual([]);

        // Every exact place of our own that holds some of the record is
        // listed; and the holder's place does hold some.
        const variants = sql.join(
          lines.map((line) => sql`${line.variantId}::uuid`),
          sql`, `,
        );
        const { rows: holding } = await db.execute<{
          location_id: string;
          own: boolean;
        }>(sql`
          select distinct sl.location_id, l.holder is null as own
          from stock_levels sl
          join locations l
            on l.id = sl.location_id
            and l.organization_id = sl.organization_id
          where sl.organization_id = ${org.organizationId}::uuid
            and sl.variant_id in (${variants})
            and sl.quantity > 0
            and not exists (
              select 1 from locations c
              where c.parent_id = l.id
                and c.organization_id = l.organization_id
            )
        `);
        expect(
          holding
            .filter((row) => row.own && !listedIds.includes(row.location_id))
            .map((row) => row.location_id),
        ).toEqual([]);
        if (holding.some((row) => !row.own)) reach('a holder’s place');

        // The proposal's figures at each place, each line's worked out by
        // Postgres: the line less its shortfall, and its piles added up.
        const pairs = read.places.flatMap((each) =>
          read.lines.map((line) => ({
            place: each,
            line,
            proposed: proposals
              .get(each.locationId)!
              .find((one) => one.lineId === line.lineId)!,
          })),
        );
        const worked: { can: string; by_hand: string }[] = pairs.length
          ? (
              await db.execute<{ can: string; by_hand: string }>(sql`
                select
                  (v.quantity - coalesce(v.short_by, 0))::numeric(18, 4)::text
                    as can,
                  (select coalesce(sum(each), 0) from unnest(v.on_hand) as each)
                    ::numeric(18, 4)::text as by_hand
                from (values ${sql.join(
                  pairs.map(
                    ({ line, proposed }, index) =>
                      sql`(${index}::int, ${line.quantity}::numeric, ${proposed.shortBy}::numeric, array[${sql.join(
                        proposed.piles.map(
                          (pile) => sql`${pile.onHand}::numeric`,
                        ),
                        sql`, `,
                      )}]::numeric[])`,
                  ),
                  sql`, `,
                )}) as v(i, quantity, short_by, on_hand)
                order by v.i
              `)
            ).rows
          : [];

        const within = (pile: PlanLine['piles'][number]) =>
          pile.asked || (!pile.expired && !pile.expiresBeforeDue);
        const sku = (lineId: string) =>
          read.lines.find((line) => line.lineId === lineId)!.sku;
        const name = (each: Place) => each.locationName ?? each.locationId;
        expect(
          read.places.map((each) => ({
            place: name(each),
            isAvailable: each.isAvailable,
            hasPlacesInside: each.hasPlacesInside,
            byHandOnly: each.byHandOnly,
            lines: [...each.lines]
              .map((line) => [sku(line.lineId), line.canHandOver, line.byHand])
              .sort(),
          })),
        ).toEqual(
          read.places.map((each) => {
            const known = truth.get(each.locationId)!;
            const here = pairs.flatMap((pair, index) =>
              pair.place === each ? [{ ...pair, ...worked[index] }] : [],
            );
            return {
              place: name(each),
              isAvailable: known.available,
              hasPlacesInside: known.inside,
              byHandOnly:
                !known.available ||
                !here.some(({ proposed }) => proposed.piles.some(within)),
              lines: here
                .map(({ line, can, by_hand }) => [
                  line.sku,
                  known.available ? can : '0.0000',
                  by_hand,
                ])
                .sort(),
            };
          }),
        );

        // The lines typed before a record exists, answered as the record:
        // a loan due back in `back` days, as a consignment record whose
        // store asks `back` days is.
        const typed = body<Places>(
          await agent
            .post('/v1/lent-records/hand-over-now/places')
            .send({ expectedBack, lines: sent })
            .expect(200),
        );
        const bySku = (answer: Places) =>
          answer.places.map((each) => ({
            locationId: each.locationId,
            byHandOnly: each.byHandOnly,
            lines: each.lines
              .map((line) => {
                const named = answer.lines.find(
                  (one) => one.lineId === line.lineId,
                )!.sku;
                return [named, line.canHandOver, line.byHand];
              })
              .sort(),
          }));
        expect(bySku(typed)).toEqual(bySku(read));

        // The cases this run reached.
        for (const each of read.places) {
          const known = truth.get(each.locationId)!;
          const proposed = proposals.get(each.locationId)!;
          const piles = proposed.flatMap((line) => line.piles);
          if (!known.available) reach('set apart');
          if (
            known.inside &&
            new Set(piles.map((pile) => pile.locationId)).size >= 2
          ) {
            reach('a zone or a site over two shelves');
          }
          for (const line of proposed) {
            if (line.heldForSales) {
              reach(
                line.heldForSales.takeable === '0.0000'
                  ? 'held in full'
                  : 'held in part',
              );
            }
            if (!line.tracksLots && line.piles.length) reach('untracked');
            for (const pile of line.piles) {
              if (pile.asked) {
                reach(
                  pile.expired ? 'asked for and expired' : 'asked for and good',
                );
              } else if (pile.expired) {
                reach('expired');
              } else if (pile.expiresBeforeDue) {
                reach('not lasting');
              }
            }
          }
        }
        for (const line of read.lines) {
          if (goodsBySku.get(line.sku)!.piles.length) continue;
          // Nothing anywhere: no place's proposal holds a pile of it.
          expect(
            [...proposals.values()].flatMap(
              (proposed) =>
                proposed.find((one) => one.lineId === line.lineId)!.piles,
            ),
          ).toEqual([]);
          reach('nothing anywhere');
        }
      }

      await fc.assert(fc.asyncProperty(runOf, run), {
        seed: SEED,
        numRuns: RUNS,
      });

      expect(
        CASES.filter((each) => reached.get(each) === 0),
        JSON.stringify(Object.fromEntries(reached)),
      ).toEqual([]);
    },
  );
});
