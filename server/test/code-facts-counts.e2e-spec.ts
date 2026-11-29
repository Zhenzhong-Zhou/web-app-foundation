import type { INestApplication } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';

import type * as Today from '../src/common/today';
import { addDays, startOfDayIn, todayIn } from '../src/common/today';
import { todayOf } from '../src/core/organizations/time-zone';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { codeFactFills } from '../src/database/schema';
import {
  codeFactsOf,
  factsKept,
  workedOutFacts,
} from '../src/modules/stock/code-facts';
import { LowStockNoticesService } from '../src/modules/stock/low-stock-notices.service';
import { bothWays, expectFactsKept } from './utils/code-facts';
import {
  body,
  correctedLot,
  createE2eApp,
  createVariant,
  registerOrganization,
} from './utils/fixtures';
import { order, partner, point, receive, site } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { captureStatements } from './utils/statements';
import { KIRITIMATI, PAGO_PAGO } from './utils/time-zones';
import { buy, cad } from './utils/valuation';

/**
 * The organization's today, moved with no write (R5): every read of a
 * day goes through todayIn, so the clock it reads is moved here, by
 * `clock.shift` milliseconds, for the server and this file alike. A
 * caller that names its own moment keeps it; sessions keep the real one.
 */
const clock = vi.hoisted(() => ({ shift: 0 }));
vi.mock('../src/common/today', async (importOriginal) => {
  const actual = await importOriginal<typeof Today>();
  return {
    ...actual,
    todayIn: (timeZone: string, now?: Date) =>
      actual.todayIn(timeZone, now ?? new Date(Date.now() + clock.shift)),
  };
});

type Org = Awaited<ReturnType<typeof registerOrganization>>;
type Agent = Org['agent'];

/**
 * The counts read from the kept facts equal today's read (ADR-095, R3 to
 * R5): with each filter a list takes (R4), as the organization's today
 * moves past a lot's expiry day and past its midnight, as its warning
 * days change, and as its time zone moves on and back (S8a, S11a). Each
 * read is made twice, the kept rows read and then every code worked out
 * (bothWays): the truth is the worked-out read, never a count worked out
 * here (R11).
 */
describe('The counts kept ready read as today’s (e2e)', () => {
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
    clock.shift = 0;
    await resetDatabase(app);
  });

  afterEach(() => {
    clock.shift = 0;
  });

  async function got<T>(agent: Agent, path: string): Promise<T> {
    return body<T>(await agent.get(path).expect(200));
  }

  /** Whether the organization's kept rows are read. */
  async function filled(org: Org): Promise<boolean> {
    const { rows } = await db.execute<{ kept: boolean }>(
      sql`select ${factsKept(org.organizationId)} as kept`,
    );
    return rows[0].kept;
  }

  /**
   * What the reader gives of each code at the organization's today, kept
   * or worked out, equal to what the rule works out (4a, 12a): read in
   * one snapshot, so a fill running beside it cannot fall between.
   */
  async function expectReaderRight(org: Org): Promise<void> {
    const id = org.organizationId;
    const columns = sql.raw(`f.variant_id, f.listed,
      f.position::numeric(18, 4)::text as position, f.status,
      f.expires_on_hand::text as expires_on_hand, f.waits_for_cost`);
    const { read, worked } = await db.transaction(
      async (tx) => {
        const today = await todayOf(tx, id);
        const every = sql`(select v.id from product_variants v
          where v.organization_id = ${id}::uuid)`;
        return {
          read: (
            await tx.execute(sql`
              select ${columns} from (${codeFactsOf(id, today)}) f
              order by f.variant_id
            `)
          ).rows,
          worked: (
            await tx.execute(sql`
              select ${columns} from (${workedOutFacts(id, today, every)}) f
              order by f.variant_id
            `)
          ).rows,
        };
      },
      { isolationLevel: 'repeatable read' },
    );
    expect(read).toEqual(worked);
  }

  /** A read made both ways, the two equal; the kept one. */
  async function asToday<T>(org: Org, read: () => Promise<T>): Promise<T> {
    const { kept, workedOut } = await bothWays(db, org.organizationId, read);
    expect(kept).toEqual(workedOut);
    return kept;
  }

  /**
   * Every count R3 names that a request reads, with no filter: Stock's,
   * the Lot view's, Home's tiles with their late counts, Reorder's and
   * Items' Low stock.
   */
  async function everyCount(agent: Agent) {
    return {
      stock: await got<Record<string, number>>(
        agent,
        '/v1/stock/by-code/counts',
      ),
      lots: await got<Record<string, number>>(agent, '/v1/stock/by-lot/counts'),
      home: await got<unknown>(agent, '/v1/home'),
      reorder: await got<unknown>(agent, '/v1/stock/reorder-points/counts'),
      items: (await got<{ counts: unknown }>(agent, '/v1/products')).counts,
    };
  }

  /** A code of its own item, of a type and a category when given. */
  async function code(
    agent: Agent,
    sku: string,
    fields: {
      name?: string;
      type?: 'good' | 'material';
      categoryId?: string;
      tracksLots?: boolean;
    } = {},
  ): Promise<string> {
    return createVariant(agent, {
      type: fields.type ?? 'good',
      name: fields.name ?? sku,
      categoryId: fields.categoryId,
      variant: { sku, unitOfMeasure: 'each', tracksLots: fields.tracksLots },
    });
  }

  async function productOf(variantId: string): Promise<string> {
    const { rows } = await db.execute<{ product_id: string }>(
      sql`select product_id from product_variants where id = ${variantId}::uuid`,
    );
    return rows[0].product_id;
  }

  async function category(agent: Agent, name: string, parentId?: string) {
    return body<{ category: { id: string } }>(
      await agent
        .post('/v1/products/categories')
        .send({ name, parentId })
        .expect(201),
    ).category.id;
  }

  /**
   * A stock that every filter tells apart. BOTTLE, a good in Fish oils
   * under Supplements, tracked: an expired lot, one for years, one also
   * in a place not available, one soon at BACK, one made here with its
   * supplier's lot and one whose code was corrected; sold, and watched
   * by a point. CAPSULE, a material in Supplements, bought at a price so
   * nothing of it waits, and more on order. LOOSE, a good with no lots,
   * received by hand at BACK, so it waits. IDLE, nothing at all.
   */
  async function world(org: Org) {
    const { agent } = org;
    const today = await db.transaction((tx) => todayOf(tx, org.organizationId));
    const supplements = await category(agent, 'Supplements');
    const fishOils = await category(agent, 'Fish oils', supplements);
    const bottle = await code(agent, 'BOTTLE', {
      name: 'Fish oil bottle',
      categoryId: fishOils,
      tracksLots: true,
    });
    const capsule = await code(agent, 'CAPSULE', {
      name: 'Gelatin capsule',
      type: 'material',
      categoryId: supplements,
    });
    const loose = await code(agent, 'LOOSE', { name: 'Loose leaf' });
    const idle = await code(agent, 'IDLE', { name: 'Idle item' });
    const shelf = await site(agent, 'SHELF');
    const back = await site(agent, 'BACK');
    const quarantine = await site(agent, 'QUARANTINE', false);

    await receive(agent, bottle, shelf, '40', {
      code: 'L-OLD',
      expiresAt: '2020-01-01',
    });
    await receive(agent, bottle, shelf, '500', {
      code: 'L-NEW',
      expiresAt: '2099-01-01',
    });
    await receive(agent, bottle, quarantine, '30', { code: 'L-NEW' });
    await receive(agent, bottle, back, '20', {
      code: 'L-SOON',
      expiresAt: addDays(today, 10),
    });
    await receive(agent, bottle, shelf, '15', {
      makeCode: true,
      supplierLot: 'SUP-7',
      expiry: 'none',
    });
    await correctedLot(agent, {
      variantId: bottle,
      toLocationId: back,
      from: 'FORMER-1',
      to: 'NOW-1',
    });
    const northside = await partner(agent, 'Northside');
    const harbour = await partner(agent, 'Harbour');
    await order(agent, 'sale', northside, bottle, '100');
    await point(agent, bottle, '700');
    await buy({ agent, supplier: harbour, shelf }, capsule, '8', cad('2.00'));
    await order(agent, 'purchase', harbour, capsule, '50');
    await point(agent, capsule, '100');
    await receive(agent, loose, back, '5');

    return {
      supplements,
      shelf,
      quarantine,
      bottleItem: await productOf(bottle),
      idle,
    };
  }

  it('counts as today’s read with each filter on, each view’s rows with each quick filter alone (R4)', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const w = await world(alpha);
    await expectFactsKept(db, alpha.organizationId);
    expect(await filled(alpha)).toBe(true);

    const QUICK = [
      'low=true',
      'out=true',
      'expiringWithin=30',
      'expired=true',
      'needsCost=true',
    ];
    const FILTERS = [
      '',
      'type=good',
      'type=material',
      `categoryId=${w.supplements}`,
      `locationId=${w.shelf}`,
      `locationId=${w.quarantine}`,
      `productId=${w.bottleItem}`,
      // A name, a code, a lot, a supplier's lot and a former code.
      'search=fish',
      'search=CAPSULE',
      'search=L-SOON',
      'search=SUP-7',
      'search=FORMER-1',
      'includeEmpty=true',
      `includeEmpty=true&locationId=${w.shelf}`,
      ...QUICK,
      // Another quick filter on, and one with a place.
      'low=true&expired=true',
      'needsCost=true&expiringWithin=30',
      `low=true&locationId=${w.shelf}`,
      `out=true&locationId=${w.quarantine}`,
      'type=good&search=fish&low=true',
    ];

    const reads = async () => {
      const { agent } = alpha;
      const counts: Record<string, unknown> = {};
      for (const filter of FILTERS) {
        counts[`by code ?${filter}`] = await got(
          agent,
          `/v1/stock/by-code/counts?${filter}`,
        );
        counts[`by lot ?${filter}`] = await got(
          agent,
          `/v1/stock/by-lot/counts?${filter}`,
        );
      }
      counts['by lot ?detailsToAdd=true'] = await got(
        agent,
        '/v1/stock/by-lot/counts?detailsToAdd=true',
      );
      counts['reorder ?search=fish'] = await got(
        agent,
        '/v1/stock/reorder-points/counts?search=fish',
      );
      const rows: Record<string, unknown> = {};
      for (const filter of ['', ...QUICK]) {
        rows[`by code ?${filter}`] = await got(
          agent,
          `/v1/stock/by-code?${filter}`,
        );
        rows[`by lot ?${filter}`] = await got(
          agent,
          `/v1/stock/by-lot?${filter}`,
        );
      }
      rows['items ?low=true'] = await got(agent, '/v1/products?low=true');
      return { counts, rows };
    };

    const kept = await asToday(alpha, reads);
    // Not nothing: the world holds stock for each quick filter but Out.
    for (const facet of ['low', 'expiring', 'expired', 'needsCost']) {
      expect(
        (kept.counts['by code ?'] as Record<string, number>)[facet],
      ).toBeGreaterThan(0);
      expect(
        (kept.counts['by lot ?'] as Record<string, number>)[facet],
      ).toBeGreaterThan(0);
    }
  });

  it('reads the kept facts while filled: a fact planted wrong moves a quick filter’s count, its rows and its export alike (R3, S6a)', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const w = await world(alpha);
    await expectFactsKept(db, alpha.organizationId);
    const org = sql`${alpha.organizationId}::uuid`;

    // Wrong on purpose, as no save writes them: IDLE, which holds nothing,
    // kept as listed, out, expired and waiting; the two codes low kept as
    // enough; and the BOTTLE's lots, which wait, kept as not waiting.
    await db.execute(sql`
      update code_facts set listed = true, status = 'out',
        expires_on_hand = '2000-01-01', waits_for_cost = true
      where organization_id = ${org} and variant_id = ${w.idle}::uuid
    `);
    await db.execute(sql`
      update code_facts set status = 'enough'
      where organization_id = ${org} and status = 'low'
    `);
    await db.execute(sql`
      delete from waiting_pools wp using lots lt
      where wp.organization_id = ${org}
        and lt.organization_id = ${org}
        and lt.id = wp.lot_id
    `);

    /** CSV rows, the header and the BOM left out. */
    const exported = async (path: string) =>
      (await alpha.agent.get(path).expect(200)).text
        .replace(/^\uFEFF/, '')
        .trimEnd()
        .split('\r\n').length - 1;

    const FILTERS = [
      ['by-code', '', 'total'],
      ['by-code', 'low=true', 'low'],
      ['by-code', 'out=true', 'out'],
      ['by-code', 'expiringWithin=30', 'expiring'],
      ['by-code', 'expired=true', 'expired'],
      ['by-code', 'needsCost=true', 'needsCost'],
      ['by-lot', 'low=true', 'low'],
      ['by-lot', 'needsCost=true', 'needsCost'],
    ] as const;
    const reads = async () => {
      const read: Record<string, number[]> = {};
      for (const [view, filter, facet] of FILTERS) {
        const counts = await got<Record<string, number>>(
          alpha.agent,
          `/v1/stock/${view}/counts?${filter}`,
        );
        const page = await got<{ entries: unknown[]; nextCursor: unknown }>(
          alpha.agent,
          `/v1/stock/${view}?${filter}`,
        );
        expect(page.nextCursor).toBeNull();
        read[`${view} ?${filter}`] = [
          counts[facet],
          counts.total,
          page.entries.length,
          await exported(`/v1/stock/${view}/export?${filter}`),
        ];
      }
      return read;
    };

    const { kept, workedOut } = await bothWays(db, alpha.organizationId, reads);
    for (const [view, filter] of FILTERS) {
      const name = `${view} ?${filter}`;
      // Its count, the rows the list shows and the export's: one condition.
      const [count, ...others] = kept[name];
      expect(others, name).toEqual([count, count, count]);
      // Read from the kept facts, not worked out: the planted fact shows.
      expect(count, name).not.toBe(workedOut[name][0]);
    }
  });

  /** A Home tile's count and late count. */
  async function tile(agent: Agent, kind: string): Promise<number[]> {
    const { cards } = await got<{
      cards: { kind: string; count: number; late: number }[];
    }>(agent, '/v1/home');
    const card = cards.find((each) => each.kind === kind)!;
    return [card.count, card.late];
  }

  it('reads the kept facts while filled: a status or a pool planted wrong moves Home’s Low stock and Waiting for a cost, Reorder’s counts, Items’ Low set and the bell (R3, S3a, 16a)', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { agent } = alpha;
    await world(alpha);
    await expectFactsKept(db, alpha.organizationId);
    const org = sql`${alpha.organizationId}::uuid`;

    // Wrong on purpose, as no save writes them: the codes low kept as
    // enough, and each waiting pool kept with one value row more.
    await db.execute(sql`
      update code_facts set status = 'enough'
      where organization_id = ${org} and status in ('low', 'out')
    `);
    await db.execute(sql`
      update waiting_pools set waiting = waiting + 1
      where organization_id = ${org}
    `);

    const reads = async () => ({
      lowStock: await tile(agent, 'lowStock'),
      costsWaiting: await tile(agent, 'costsWaiting'),
      reorder: await got(agent, '/v1/stock/reorder-points/counts'),
      reorderSearched: await got(
        agent,
        '/v1/stock/reorder-points/counts?search=fish',
      ),
      itemsLow: (await got<{ counts: { low: number } }>(agent, '/v1/products'))
        .counts.low,
      itemsShown: (
        await got<{ entries: unknown[] }>(agent, '/v1/products?low=true')
      ).entries.length,
    });

    const { kept, workedOut } = await bothWays(db, alpha.organizationId, reads);
    // Read from the kept facts, not worked out: each planted fact shows.
    for (const read of Object.keys(kept) as (keyof typeof kept)[]) {
      expect(kept[read], read).not.toEqual(workedOut[read]);
    }
    // Items' chip counts the rows its filter shows.
    expect(kept.itemsShown).toBe(kept.itemsLow);

    // The bell likewise: nothing falls low while the kept rows say enough;
    // once every code is worked out, the two low codes do.
    const notices = app.get(LowStockNoticesService);
    expect(await notices.check()).toBe(0);
    await db
      .update(codeFactFills)
      .set({ filledAt: null })
      .where(eq(codeFactFills.organizationId, alpha.organizationId));
    expect(await notices.check()).toBeGreaterThan(0);
  });

  it('reads an organization not filled, or with its rows past their day past the share, by the statements the counts ran before (E15)', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { agent } = alpha;
    const w = await world(alpha);
    await expectFactsKept(db, alpha.organizationId);
    const org = sql`${alpha.organizationId}::uuid`;
    const today = await db.transaction((tx) =>
      todayOf(tx, alpha.organizationId),
    );

    // Wrong on purpose, as no save writes them: the codes low kept as
    // enough, and each waiting pool kept with one value row more.
    await db.execute(sql`
      update code_facts set status = 'enough'
      where organization_id = ${org} and status in ('low', 'out')
    `);
    await db.execute(sql`
      update waiting_pools set waiting = waiting + 1
      where organization_id = ${org}
    `);

    /** Whether any statement sent read a kept row or pool. */
    const readKept = (statements: { text: string }[]) =>
      statements.some(({ text }) => /\b(k|wp)\.rule_version\b/.test(text));

    /**
     * The counts of Stock, the Lot view, Home's two tiles, Reorder and
     * Items' Low stock, Stock's first page with Low on, and whether any of
     * their statements read a kept row or pool: the decision reads only the
     * fill and how many rows are past their day.
     */
    const reads = async () => {
      const { result, statements } = await captureStatements(async () => ({
        stock: await got(agent, '/v1/stock/by-code/counts'),
        lots: await got(agent, '/v1/stock/by-lot/counts'),
        lowStock: await tile(agent, 'lowStock'),
        costsWaiting: await tile(agent, 'costsWaiting'),
        reorder: await got(agent, '/v1/stock/reorder-points/counts'),
        itemsLow: (
          await got<{ counts: { low: number } }>(agent, '/v1/products')
        ).counts.low,
        itemsShown: (
          await got<{ entries: unknown[] }>(agent, '/v1/products?low=true')
        ).entries.length,
        stockLow: (
          await got<{ entries: { variantId: string }[] }>(
            agent,
            '/v1/stock/by-code?low=true',
          )
        ).entries.map((entry) => entry.variantId),
      }));
      return { ...result, readsKept: readKept(statements) };
    };
    /** The bell's check, and whether its statements read a kept row. */
    const notices = app.get(LowStockNoticesService);
    const bell = async () => {
      const { result, statements } = await captureStatements(() =>
        notices.check(),
      );
      return { told: result, readsKept: readKept(statements) };
    };

    // Filled, no row past its day: the kept facts are read, the planted
    // ones shown; with the fill set back, the statements of before.
    const filled = await bothWays(db, alpha.organizationId, reads);
    expect(filled.kept.readsKept).toBe(true);
    expect(filled.workedOut.readsKept).toBe(false);
    expect(filled.kept.stock).not.toEqual(filled.workedOut.stock);
    expect(filled.kept.costsWaiting).not.toEqual(filled.workedOut.costsWaiting);
    expect(filled.kept.itemsLow).not.toEqual(filled.workedOut.itemsLow);
    expect(filled.kept.stockLow).not.toEqual(filled.workedOut.stockLow);
    // The bell, filled: the planted facts say enough, so nothing is told.
    expect(await bell()).toEqual({ told: 0, readsKept: true });

    // One row of four past its day, past MOST_PAST_SHARE: the organization
    // read as not filled, the planted facts with it.
    await db.execute(sql`
      update code_facts set true_through = ${today}::date - 1
      where organization_id = ${org} and variant_id = ${w.idle}::uuid
    `);
    const past = await bothWays(db, alpha.organizationId, reads);
    expect(past.kept.readsKept).toBe(false);
    expect(past.kept).toEqual(past.workedOut);
    expect(past.kept).toEqual(filled.workedOut);
    // The bell by the statement of before: the codes low are told.
    const told = await bell();
    expect(told.readsKept).toBe(false);
    expect(told.told).toBeGreaterThan(0);
  });

  it('counts an item once in Items’ Low stock however many of its codes are low, where a kept row is a code’s (16a, E9)', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { agent } = alpha;
    const shelf = await site(agent, 'SHELF');
    // MULTI's three codes: M-1 low and M-2 enough, both watched, M-3 not;
    // SINGLE enough.
    const m1 = await code(agent, 'M-1', { name: 'Multi' });
    const multi = await productOf(m1);
    const added = async (sku: string) =>
      body<{ variant: { id: string } }>(
        await agent
          .post(`/v1/products/${multi}/variants`)
          .send({ sku, name: sku })
          .expect(201),
      ).variant.id;
    const m2 = await added('M-2');
    const m3 = await added('M-3');
    const single = await code(agent, 'SINGLE');
    await receive(agent, m1, shelf, '50');
    await receive(agent, m2, shelf, '500');
    await receive(agent, m3, shelf, '5');
    await receive(agent, single, shelf, '500');
    for (const variant of [m1, m2, single]) await point(agent, variant, '100');
    await expectFactsKept(db, alpha.organizationId);

    const reads = async () => ({
      items: (await got<{ counts: { low: number } }>(agent, '/v1/products'))
        .counts.low,
      shown: (
        await got<{ entries: { id: string }[] }>(agent, '/v1/products?low=true')
      ).entries.map((entry) => entry.id),
      home: (await tile(agent, 'lowStock'))[0],
      reorder: (
        await got<{ low: number }>(agent, '/v1/stock/reorder-points/counts')
      ).low,
    });

    const before = await asToday(alpha, reads);
    expect(before.shown).toEqual([multi]);
    expect(before.items).toBe(1);

    // M-2 kept as low as well: Items still counts MULTI once, while Home
    // and Reorder count each code that is low, one more than worked out.
    await db.execute(sql`
      update code_facts set status = 'low'
      where organization_id = ${alpha.organizationId}::uuid
        and variant_id = ${m2}::uuid
    `);
    const { kept, workedOut } = await bothWays(db, alpha.organizationId, reads);
    expect(kept.shown).toEqual([multi]);
    expect(kept.items).toBe(workedOut.items);
    expect(kept.home).toBe(workedOut.home + 1);
    expect(kept.reorder).toBe(workedOut.reorder + 1);
  });

  it('follows the organization’s today with no write: a lot’s expiry day, the day after past its own midnight, and its warning days changed (R5, S8a)', async () => {
    const alpha = await registerOrganization(app, 'alpha', {
      timeZone: KIRITIMATI,
    });
    const { agent } = alpha;
    const today = await db.transaction((tx) =>
      todayOf(tx, alpha.organizationId),
    );
    const expiry = addDays(today, 3);
    const bottle = await code(agent, 'BOTTLE', { tracksLots: true });
    const capsule = await code(agent, 'CAPSULE');
    const shelf = await site(agent, 'SHELF');
    // 40 usable through `expiry`, 10 for years: enough for a point of 30
    // until the 40 expire.
    await receive(agent, bottle, shelf, '40', {
      code: 'L-SOON',
      expiresAt: expiry,
    });
    await receive(agent, bottle, shelf, '10', {
      code: 'L-FAR',
      expiresAt: '2099-01-01',
    });
    await order(agent, 'sale', await partner(agent, 'Northside'), bottle, '5');
    await point(agent, bottle, '30');
    await receive(agent, capsule, shelf, '5');
    await point(agent, capsule, '1');
    await expectFactsKept(db, alpha.organizationId);

    /** The counts at a moment, both ways, and the reader's rows there. */
    const at = async (moment: number) => {
      clock.shift = moment - Date.now();
      await expectReaderRight(alpha);
      return asToday(alpha, () => everyCount(agent));
    };

    // A minute either side of the organization's midnight after `expiry`:
    // the expiry day, still usable (S8a), then the day after.
    const midnight = startOfDayIn(KIRITIMATI, addDays(expiry, 1)).getTime();
    const onTheDay = await at(midnight - 60_000);
    const dayAfter = await at(midnight + 60_000);
    expect(dayAfter.stock.expired).toBeGreaterThan(onTheDay.stock.expired);
    expect(dayAfter.stock.low).toBeGreaterThan(onTheDay.stock.low);

    // Back to today, the warning days changed: 90, then 2, then 3, with
    // L-SOON 3 days away.
    clock.shift = 0;
    const days = async (warning: number) => {
      await agent
        .patch('/v1/organization')
        .send({ expiryWarningDays: warning, expiryCriticalDays: 1 })
        .expect(204);
      return asToday(alpha, () => everyCount(agent));
    };
    const ninety = await days(90);
    const two = await days(2);
    const three = await days(3);
    expect(two.stock.expiring).toBeLessThan(ninety.stock.expiring);
    expect(three.stock.expiring).toBe(ninety.stock.expiring);
    await expectReaderRight(alpha);
  });

  it('follows a change of time zone, on and back, the codes worked out at the new today (S11a)', async () => {
    // At 22:00 UTC, 11:00 in Pago Pago and noon the next day on
    // Kiritimati: a day apart, far from either midnight.
    clock.shift =
      Date.parse(`${todayIn('UTC', new Date())}T22:00:00.000Z`) - Date.now();
    const pagoPago = todayIn(PAGO_PAGO);
    expect(todayIn(KIRITIMATI)).toBe(addDays(pagoPago, 1));

    // On, a lot usable on its last day expires; back, a lot expired is
    // usable again on its last day, its code's kept row still dated true.
    for (const [slug, from, to] of [
      ['onward', PAGO_PAGO, KIRITIMATI],
      ['back', KIRITIMATI, PAGO_PAGO],
    ] as const) {
      const org = await registerOrganization(app, slug, { timeZone: from });
      const { agent } = org;
      const bottle = await code(agent, 'BOTTLE', { tracksLots: true });
      const shelf = await site(agent, 'SHELF');
      await receive(agent, bottle, shelf, '50', {
        code: 'L-DAY',
        expiresAt: pagoPago,
      });
      await point(agent, bottle, '10');
      await expectFactsKept(db, org.organizationId);
      const before = await asToday(org, () => everyCount(agent));

      await agent.patch('/v1/organization').send({ timeZone: to }).expect(204);

      await expectReaderRight(org);
      const after = await asToday(org, () => everyCount(agent));
      expect(after.stock.expired).not.toBe(before.stock.expired);
      expect(after.stock.low).not.toBe(before.stock.low);
    }
  });
});
