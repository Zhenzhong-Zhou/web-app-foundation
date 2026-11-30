import type { INestApplication } from '@nestjs/common';
import { eq, type SQL, sql } from 'drizzle-orm';

import { todayOf } from '../src/core/organizations/time-zone';
import {
  type Database,
  type Transaction,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  CODE_FACTS_VERSION,
  codeFactFills,
  codeFacts,
} from '../src/database/schema';
import { lockProduct } from '../src/modules/stock/availability';
import {
  codeFactsOf,
  factsKept,
  keepCodeFacts,
  lockCodes,
  lockEveryCode,
  lotsOnHand,
  MOST_CODES_LOCKED,
  waitingPoolsOf,
  workedOutFacts,
  workedOutPools,
} from '../src/modules/stock/code-facts';
import { body, createE2eApp, registerOrganization } from './utils/fixtures';
import {
  item,
  order,
  partner,
  point,
  receive,
  site,
} from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';

type Org = Awaited<ReturnType<typeof registerOrganization>>;

/** A kept or worked-out row, each quantity and day as text. */
type Facts = {
  variant_id: string;
  listed: boolean;
  usable: string;
  coming: string;
  still_needed: string;
  position: string;
  status: string | null;
  expires_on_hand: string | null;
  waits_for_cost: boolean;
  true_through: string | null;
};

/** A row as the reader gives it. */
type Read = Pick<
  Facts,
  | 'variant_id'
  | 'listed'
  | 'position'
  | 'status'
  | 'expires_on_hand'
  | 'waits_for_cost'
>;

type Pool = { variant_id: string; lot_id: string | null; waiting: number };

/** A pile lotsOnHand finds: a stock row and its lot. */
type Pile = {
  id: string;
  variant_id: string;
  lot_id: string;
  quantity: string;
  expires_at: string;
};

/**
 * A code's facts kept ready (ADR-095, step 14): written by the one
 * function from the one rule, read back while they are true, and worked
 * out by the same rule wherever they are not (R9, R11; 4a, 12a, E5, E6).
 * The truth every test compares with is the worked-out read.
 */
describe('A code’s facts kept ready (e2e)', () => {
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

  /** The organization's today, as keepCodeFacts reads it. */
  function todayFor(org: Org): Promise<string> {
    return db.transaction((tx) => todayOf(tx, org.organizationId));
  }

  /** A day `days` after `day`, worked out in Postgres. */
  async function dayAfter(day: string, days = 1): Promise<string> {
    const { rows } = await db.execute<{ day: string }>(
      sql`select (${day}::date + ${days}::int)::text as day`,
    );
    return rows[0].day;
  }

  /** Every code of the organization's. */
  function everyCode(org: Org): SQL {
    return sql`(select v.id from product_variants v
      where v.organization_id = ${org.organizationId}::uuid)`;
  }

  async function idsOf(org: Org): Promise<string[]> {
    const { rows } = await db.execute<{ id: string }>(
      sql`select v.id from product_variants v
        where v.organization_id = ${org.organizationId}::uuid`,
    );
    return rows.map((row) => row.id);
  }

  /** keepCodeFacts in a transaction of its own, for these codes or all. */
  async function keep(org: Org, ids?: string[]): Promise<void> {
    const codes = ids ?? (await idsOf(org));
    await db.transaction((tx) => keepCodeFacts(tx, org.organizationId, codes));
  }

  /** Facts as text, from `from`, a subquery of keptRows' columns. */
  async function factsFrom(from: SQL): Promise<Facts[]> {
    const { rows } = await db.execute<Facts>(sql`
      select
        f.variant_id,
        f.listed,
        f.usable::numeric(18, 4)::text as usable,
        f.coming::numeric(18, 4)::text as coming,
        f.still_needed::numeric(18, 4)::text as still_needed,
        f.position::numeric(18, 4)::text as position,
        f.status,
        f.expires_on_hand::text as expires_on_hand,
        f.waits_for_cost,
        f.true_through::text as true_through
      from ${from} f
      order by f.variant_id
    `);
    return rows;
  }

  /** The kept rows, every column but the organization and the version. */
  function kept(org: Org): Promise<Facts[]> {
    return factsFrom(sql`(
      select * from code_facts k
      where k.organization_id = ${org.organizationId}::uuid
    )`);
  }

  /** The facts of every code, worked out at `today`. */
  function worked(org: Org, today: string): Promise<Facts[]> {
    return factsFrom(
      sql`(${workedOutFacts(org.organizationId, today, everyCode(org))})`,
    );
  }

  /** The reader's rows at `today`, for these codes or every one. */
  async function read(
    org: Org,
    today: string,
    variants?: SQL,
  ): Promise<Read[]> {
    const { rows } = await db.execute<Read>(sql`
      select
        f.variant_id,
        f.listed,
        f.position::numeric(18, 4)::text as position,
        f.status,
        f.expires_on_hand::text as expires_on_hand,
        f.waits_for_cost
      from (${codeFactsOf(org.organizationId, today, variants)}) f
      order by f.variant_id
    `);
    return rows;
  }

  /** The reader's columns of a full row. */
  function asRead(rows: Facts[]): Read[] {
    return rows.map((row) => ({
      variant_id: row.variant_id,
      listed: row.listed,
      position: row.position,
      status: row.status,
      expires_on_hand: row.expires_on_hand,
      waits_for_cost: row.waits_for_cost,
    }));
  }

  async function poolsFrom(from: SQL): Promise<Pool[]> {
    const { rows } = await db.execute<Pool>(sql`
      select p.variant_id, p.lot_id, p.waiting
      from ${from} p
      order by p.variant_id, p.lot_id nulls first
    `);
    return rows;
  }

  function keptPools(org: Org): Promise<Pool[]> {
    return poolsFrom(sql`(
      select * from waiting_pools wp
      where wp.organization_id = ${org.organizationId}::uuid
    )`);
  }

  async function isKept(org: Org): Promise<boolean> {
    const { rows } = await db.execute<{ kept: boolean }>(
      sql`select ${factsKept(org.organizationId)} as kept`,
    );
    return rows[0].kept;
  }

  /**
   * BOTTLE, tracked, in every state a fact tells apart: 40 in L-OLD,
   * expired in 2020, and 500 in L-NEW on the shelf, 30 of L-NEW in
   * quarantine, a place not available, and 20 in L-SOON, expiring 30 days
   * from today; each received without a cost, so each lot waits. A sale of
   * 100 confirmed, a purchase of 50, a point of 600: usable 520, Left
   * 520 + 50 − 100 = 470, low. CAPSULE, a point and nothing else: listed,
   * out. LOOSE, without lots, 5 received without a cost: its one pool has
   * no lot. IDLE: nothing, so not listed.
   */
  async function world(org: Org) {
    const { agent } = org;
    const today = await todayFor(org);
    const soon = await dayAfter(today, 30);
    const bottle = await item(agent, 'BOTTLE', true);
    const capsule = await item(agent, 'CAPSULE');
    const loose = await item(agent, 'LOOSE');
    const idle = await item(agent, 'IDLE');
    const shelf = await site(agent, 'SHELF');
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
    await receive(agent, bottle, shelf, '20', {
      code: 'L-SOON',
      expiresAt: soon,
    });
    await order(
      agent,
      'sale',
      await partner(agent, 'Northside'),
      bottle,
      '100',
    );
    await order(
      agent,
      'purchase',
      await partner(agent, 'Harbour'),
      bottle,
      '50',
    );
    await point(agent, bottle, '600');
    await point(agent, capsule, '10');
    await receive(agent, loose, shelf, '5');

    const lots = new Map(
      (
        await db.execute<{ code: string; id: string }>(
          sql`select code, id from lots where variant_id = ${bottle}::uuid`,
        )
      ).rows.map((row) => [row.code, row.id]),
    );
    return { today, soon, bottle, capsule, loose, idle, lots };
  }

  /** A wrong figure written over a kept row, as drift would leave it. */
  async function plant(variantId: string): Promise<void> {
    await db
      .update(codeFacts)
      .set({ position: '999', status: 'enough' })
      .where(eq(codeFacts.variantId, variantId));
  }

  it('keeps each code’s facts as the one rule works them out, with its waiting pools, in one statement', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { today, soon, bottle, capsule, loose, idle, lots } =
      await world(alpha);

    // One statement for all the codes it is given (E6), and the
    // organization's today read first.
    let statements = 0;
    await db.transaction(async (tx) => {
      const counted = new Proxy(tx, {
        get(target, property, receiver) {
          if (property === 'execute') {
            return (query: SQL) => {
              statements += 1;
              return target.execute(query);
            };
          }
          return Reflect.get(target, property, receiver) as unknown;
        },
      });
      await keepCodeFacts(counted, alpha.organizationId, [
        bottle,
        capsule,
        loose,
        idle,
        bottle,
      ]);
    });
    expect(statements).toBe(1);

    const rows = await kept(alpha);
    expect(rows).toEqual(await worked(alpha, today));
    const byId = new Map(rows.map((row) => [row.variant_id, row]));
    expect(byId.get(bottle)).toEqual({
      variant_id: bottle,
      listed: true,
      // The shelf's L-NEW and L-SOON: not the expired lot, nor quarantine.
      usable: '520.0000',
      coming: '50.0000',
      still_needed: '100.0000',
      position: '470.0000',
      status: 'low',
      // On hand, expired or not, wherever it sits: Expired reads it.
      expires_on_hand: '2020-01-01',
      waits_for_cost: true,
      // The day the soonest usable lot expires, still usable that day.
      true_through: soon,
    });
    expect(byId.get(capsule)).toMatchObject({
      listed: true,
      position: '0.0000',
      status: 'out',
      expires_on_hand: null,
      waits_for_cost: false,
      true_through: null,
    });
    expect(byId.get(idle)).toMatchObject({ listed: false, status: null });

    // A pool a lot, or none for a code without lots, each receipt without
    // a cost a value row that waits.
    const pools = await keptPools(alpha);
    expect(pools).toEqual(
      await poolsFrom(
        sql`(${workedOutPools(alpha.organizationId, everyCode(alpha))})`,
      ),
    );
    expect(new Map(pools.map((pool) => [pool.lot_id, pool.waiting]))).toEqual(
      new Map([
        [null, 1],
        [lots.get('L-OLD'), 1],
        [lots.get('L-NEW'), 2],
        [lots.get('L-SOON'), 1],
      ]),
    );
    expect(pools.find((pool) => pool.lot_id === null)?.variant_id).toBe(loose);

    // Kept again, nothing changed: the same rows, none twice, the pool with
    // no lot among them (NULLS NOT DISTINCT, E11).
    await keep(alpha);
    expect(await kept(alpha)).toEqual(rows);
    expect(await keptPools(alpha)).toEqual(pools);
  });

  it('finds the lots on hand of the codes it is given by the lot alone, the piles the lists find by the code and the lot (S19a)', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { bottle, lots } = await world(alpha);
    const org = alpha.organizationId;
    // TABLET, tracked too, at a place of its own: a lot coded as one of
    // BOTTLE's, which is TABLET's alone, and a lot with no expiry, which
    // neither shape reads.
    const tablet = await item(alpha.agent, 'TABLET', true);
    const back = await site(alpha.agent, 'BACK');
    await receive(alpha.agent, tablet, back, '12', {
      code: 'L-NEW',
      expiresAt: '2030-06-01',
    });
    await receive(alpha.agent, tablet, back, '7', {
      code: 'L-NONE',
      expiry: 'none',
    });

    /**
     * The piles of the codes in `variants`: as a save finds them, given
     * the codes, by the lot alone; or as the lists find them, by the code
     * and the lot, then kept to those codes.
     */
    async function piles(given: boolean, variants: SQL): Promise<Pile[]> {
      const { rows } = await db.execute<Pile>(sql`
        select sl.id, sl.variant_id, lt.id as lot_id,
          sl.quantity::text as quantity, lt.expires_at::text as expires_at
        from ${lotsOnHand(org, given ? { variants, byLot: true } : {})}
          ${given ? sql`` : sql`and lt.variant_id in ${variants}`}
        order by sl.id
      `);
      return rows;
    }

    for (const variants of [
      everyCode(alpha),
      sql`(select ${bottle}::uuid)`,
      sql`(select ${tablet}::uuid)`,
    ]) {
      expect(await piles(true, variants)).toEqual(await piles(false, variants));
    }
    // Not nothing: BOTTLE's four piles with an expiry, and TABLET's one,
    // in its own L-NEW.
    expect(await piles(true, everyCode(alpha))).toHaveLength(5);
    const ofTablet = await piles(true, sql`(select ${tablet}::uuid)`);
    expect(ofTablet).toEqual([
      expect.objectContaining({ variant_id: tablet, quantity: '12.0000' }),
    ]);
    expect(ofTablet[0].lot_id).not.toBe(lots.get('L-NEW'));
  });

  it('reads each kept row while its organization is filled, and works out every code when it is not, or under an older rule', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { today, bottle } = await world(alpha);
    await keep(alpha);
    const truth = asRead(await worked(alpha, today));
    await plant(bottle);

    const planted = (rows: Read[]) =>
      rows.find((row) => row.variant_id === bottle);
    expect(await isKept(alpha)).toBe(true);
    expect(planted(await read(alpha, today))).toMatchObject({
      position: '999.0000',
      status: 'enough',
    });

    const fill = eq(codeFactFills.organizationId, alpha.organizationId);
    // Filled under an older rule (E5).
    await db
      .update(codeFactFills)
      .set({ ruleVersion: CODE_FACTS_VERSION - 1 })
      .where(fill);
    expect(await isKept(alpha)).toBe(false);
    expect(await read(alpha, today)).toEqual(truth);

    // Being filled again: its last batch not committed.
    await db
      .update(codeFactFills)
      .set({ ruleVersion: CODE_FACTS_VERSION, filledAt: null })
      .where(fill);
    expect(await isKept(alpha)).toBe(false);
    expect(await read(alpha, today)).toEqual(truth);

    // Never filled.
    await db.delete(codeFactFills).where(fill);
    expect(await isKept(alpha)).toBe(false);
    expect(await read(alpha, today)).toEqual(truth);

    // A row of an older rule, in an organization filled: that code alone
    // worked out.
    await db.insert(codeFactFills).values({
      organizationId: alpha.organizationId,
      ruleVersion: CODE_FACTS_VERSION,
      filledAt: sql`now()`,
    });
    expect(planted(await read(alpha, today))?.position).toBe('999.0000');
    await db
      .update(codeFacts)
      .set({ ruleVersion: CODE_FACTS_VERSION - 1 })
      .where(eq(codeFacts.variantId, bottle));
    expect(await read(alpha, today)).toEqual(truth);
  });

  it('reads a row through its last true day, the expiry day itself, and works its code out the day after', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { soon, bottle, capsule } = await world(alpha);
    await keep(alpha);
    await plant(bottle);
    await plant(capsule);

    // Through the day L-SOON expires, which it is still usable on (S8a).
    const onTheDay = await read(alpha, soon);
    expect(onTheDay.find((row) => row.variant_id === bottle)).toMatchObject({
      position: '999.0000',
    });

    // The day after, BOTTLE alone is worked out, L-SOON's 20 no longer
    // usable: Left 500 + 50 − 100. CAPSULE, with nothing to expire, is
    // still read.
    const after = await dayAfter(soon);
    const dayAfterRows = await read(alpha, after);
    expect(dayAfterRows.find((row) => row.variant_id === bottle)).toEqual(
      asRead(await worked(alpha, after)).find(
        (row) => row.variant_id === bottle,
      ),
    );
    expect(dayAfterRows.find((row) => row.variant_id === bottle)).toMatchObject(
      { position: '450.0000', status: 'low' },
    );
    expect(
      dayAfterRows.find((row) => row.variant_id === capsule),
    ).toMatchObject({ position: '999.0000' });
  });

  it('works out a code with no kept row beside the kept ones, for every code or those asked', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { today, bottle, capsule } = await world(alpha);
    await keep(alpha);
    await plant(capsule);

    // Made after the rows were kept, and watched by a point: listed, out.
    const fresh = await item(alpha.agent, 'FRESH');
    await point(alpha.agent, fresh, '5');

    const rows = await read(alpha, today);
    expect(rows).toHaveLength((await idsOf(alpha)).length);
    expect(rows.find((row) => row.variant_id === fresh)).toEqual({
      variant_id: fresh,
      listed: true,
      position: '0.0000',
      status: 'out',
      expires_on_hand: null,
      waits_for_cost: false,
    });
    expect(rows.find((row) => row.variant_id === capsule)?.position).toBe(
      '999.0000',
    );

    // Those asked alone, kept and worked out alike.
    const asked = await read(
      alpha,
      today,
      sql`(select unnest(${sql.param([fresh, capsule])}::uuid[]))`,
    );
    expect(asked.map((row) => row.variant_id).sort()).toEqual(
      [fresh, capsule].sort(),
    );
    expect(asked.some((row) => row.variant_id === bottle)).toBe(false);
  });

  it('keeps a code’s waiting pools, drops one that stops waiting, and reads them as it reads the rows', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { bottle, capsule, lots } = await world(alpha);
    await keep(alpha);
    const truth = await keptPools(alpha);
    const pools = () =>
      poolsFrom(sql`(${waitingPoolsOf(alpha.organizationId)})`);
    expect(await pools()).toEqual(truth);

    // A wrong count read back while kept, mended by the next keep.
    await db.execute(sql`
      update waiting_pools set waiting = 9
      where variant_id = ${bottle}::uuid and lot_id = ${lots.get('L-NEW')}::uuid
    `);
    expect(
      (await pools()).find((pool) => pool.lot_id === lots.get('L-NEW'))
        ?.waiting,
    ).toBe(9);
    // A pool that waits no more, for a code with no lots: its row goes.
    await db.execute(sql`
      insert into waiting_pools (organization_id, variant_id, lot_id, waiting, rule_version)
      values (${alpha.organizationId}::uuid, ${capsule}::uuid, null, 3, ${CODE_FACTS_VERSION})
    `);
    expect(await pools()).toContainEqual({
      variant_id: capsule,
      lot_id: null,
      waiting: 3,
    });
    await keep(alpha, [bottle, capsule]);
    expect(await keptPools(alpha)).toEqual(truth);

    // Not filled: worked out, whatever is kept.
    await db.execute(sql`update waiting_pools set waiting = 9`);
    await db
      .update(codeFactFills)
      .set({ filledAt: null })
      .where(eq(codeFactFills.organizationId, alpha.organizationId));
    expect(await pools()).toEqual(truth);
  });

  it('counts from the kept rows what Stock’s and the Lot view’s counts count today, with no filter on', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { today } = await world(alpha);
    await keep(alpha);

    const stock = body<Record<string, number>>(
      await alpha.agent.get('/v1/stock/by-code/counts').expect(200),
    );
    const lot = body<Record<string, number>>(
      await alpha.agent.get('/v1/stock/by-lot/counts').expect(200),
    );
    const org = sql`${alpha.organizationId}::uuid`;
    const {
      rows: [fromKept],
    } = await db.execute<Record<string, number>>(sql`
      with f as (${codeFactsOf(alpha.organizationId, today)}),
      days as (
        select expiry_warning_days as n from organizations where id = ${org}
      )
      select
        (count(*) filter (where f.listed and f.status in ('low', 'out')))::int as low,
        (count(*) filter (where f.listed and f.status = 'out'))::int as out,
        (count(*) filter (
          where f.listed
            and f.expires_on_hand <= ${today}::date + (select n from days)
        ))::int as expiring,
        (count(*) filter (where f.listed and f.expires_on_hand < ${today}::date))::int as expired,
        (count(*) filter (where f.listed and f.waits_for_cost))::int as "needsCost",
        (count(*) filter (where f.listed))::int as total,
        (
          select count(*)::int from stock_levels sl
          where sl.organization_id = ${org}
            and sl.quantity > 0
            and sl.lot_id is not null
            and (sl.variant_id, sl.lot_id) in (
              select p.variant_id, p.lot_id
              from (${waitingPoolsOf(alpha.organizationId)}) p
            )
        ) as "lotNeedsCost"
      from f
    `);

    expect(fromKept).toEqual({
      low: stock.low,
      out: stock.out,
      expiring: stock.expiring,
      expired: stock.expired,
      needsCost: stock.needsCost,
      total: stock.total,
      lotNeedsCost: lot.needsCost,
    });
    // Not nothing: BOTTLE, CAPSULE and LOOSE; one low, one out; BOTTLE and
    // LOOSE waiting, BOTTLE's four piles.
    expect(fromKept).toMatchObject({
      low: 2,
      out: 1,
      needsCost: 2,
      total: 3,
      lotNeedsCost: 4,
    });
  });

  it('starts a new organization filled at the rule’s version, having no code to work out', async () => {
    const alpha = await registerOrganization(app, 'alpha');

    const [fill] = await db
      .select()
      .from(codeFactFills)
      .where(eq(codeFactFills.organizationId, alpha.organizationId));
    expect(fill).toMatchObject({ ruleVersion: CODE_FACTS_VERSION });
    expect(fill.filledAt).not.toBeNull();
    expect(fill.startedAt).not.toBeNull();
    expect(await isKept(alpha)).toBe(true);
  });

  describe('the locks', () => {
    /** Each transaction held open, ended after its test, whatever failed. */
    const held: (() => Promise<void>)[] = [];
    afterEach(async () => {
      await Promise.all(held.splice(0).map((release) => release()));
    });

    /**
     * Runs `hold` in a transaction kept open until the returned release
     * is called, once `hold` has taken its locks.
     */
    async function holding(
      hold: (tx: Transaction) => Promise<void>,
    ): Promise<{ release: () => Promise<void> }> {
      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      let taken!: () => void;
      const ready = new Promise<void>((resolve) => (taken = resolve));
      const done = db.transaction(async (tx) => {
        await hold(tx);
        taken();
        await released;
      });
      const end = async () => {
        release();
        await done;
      };
      held.push(end);
      // Its failure, if it fails before taking them, rather than a wait.
      await Promise.race([ready, done]);
      return { release: end };
    }

    /** Whether `take` gets its locks within a fifth of a second. */
    async function takes(take: (tx: Transaction) => Promise<void>) {
      return db
        .transaction(async (tx) => {
          await tx.execute(sql`set local lock_timeout = '200ms'`);
          await take(tx);
        })
        .then(
          () => true,
          (error: unknown) => {
            const cause = (error as { cause?: { code?: string } }).cause;
            const code = cause?.code ?? (error as { code?: string }).code;
            if (code !== '55P03') throw error;
            return false;
          },
        );
    }

    const ORG = '019a0000-0000-7000-8000-0000000000aa';
    const OTHER_ORG = '019a0000-0000-7000-8000-0000000000bb';
    const code = (n: number) =>
      `019a0000-0000-7000-8000-${n.toString(16).padStart(12, '0')}`;

    it('lets saves over other codes run beside one another, and holds a code’s save, and a wide write, until it ends', async () => {
      const save = await holding((tx) =>
        lockCodes(tx, ORG, [code(2), code(1)]),
      );

      // The same lock as ADR-045's, for each of its codes.
      expect(await takes((tx) => lockProduct(tx, ORG, code(1)))).toBe(false);
      expect(await takes((tx) => lockCodes(tx, ORG, [code(2)]))).toBe(false);
      // Another code's save: the organization lock is shared.
      expect(await takes((tx) => lockCodes(tx, ORG, [code(3)]))).toBe(true);
      // A wide write waits for every save; another organization's does not.
      expect(await takes((tx) => lockEveryCode(tx, ORG))).toBe(false);
      expect(await takes((tx) => lockEveryCode(tx, OTHER_ORG))).toBe(true);

      await save.release();
      expect(await takes((tx) => lockEveryCode(tx, ORG))).toBe(true);
    });

    it('takes the organization alone for a save over more codes than it locks one by one', async () => {
      const many = Array.from({ length: MOST_CODES_LOCKED + 1 }, (_, n) =>
        code(n + 1),
      );
      const wide = await holding((tx) => lockCodes(tx, ORG, many));

      // No code's lock is taken, and no other save of the organization runs.
      expect(await takes((tx) => lockProduct(tx, ORG, code(1)))).toBe(true);
      expect(await takes((tx) => lockCodes(tx, ORG, [code(500)]))).toBe(false);

      await wide.release();
      expect(await takes((tx) => lockCodes(tx, ORG, [code(500)]))).toBe(true);
    });
  });
});
