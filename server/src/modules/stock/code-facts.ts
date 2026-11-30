import { and, eq, type SQL, sql } from 'drizzle-orm';

import { todayOf } from '../../core/organizations/time-zone';
import { CODE_FACTS_VERSION, lots, stockLevels } from '../../database/schema';
import { openNeedsCost } from '../costs/open-needs-cost';
import {
  comingOf,
  inVariantOrder,
  openSaleLines,
  productLockKey,
} from './availability';
import { codeFigures } from './code-figures';
import type { Tx } from './stock.service';
import { quickFiltersOf } from './stock-reads.service';

/**
 * A code's facts kept ready (ADR-095): what Stock's, the Lot view's,
 * Home's, Reorder's and Items' counts and the bell read of each code,
 * worked out by the one rule, stored by the save that changes them, and
 * read back for as long as they are true (schema/code-facts.ts).
 *
 * - **The rule is written once** (R11): `workedOutFacts` reads a code's
 *   figures (codeFigures) and, for what the lists hold, expire and wait
 *   for, the builders below, which the lists read too. What it gives is
 *   what keepCodeFacts stores, what the readers fall back to, and the
 *   truth the comparison and the tests compare the kept rows with.
 * - **A kept row is written by keepCodeFacts alone,** the save's last
 *   statement, after lockCodes, its first (11a, E6): never added to or
 *   subtracted from, never by a trigger, never in SQL of a migration.
 * - **A read takes a code's kept row while it is true:** its organization
 *   filled at CODE_FACTS_VERSION, the row of that version, and today not
 *   past its last true day; every other code is worked out by the same
 *   rule in the same statement (4a, 12a, E5).
 *
 * A change to the rule, or to a table it reads, raises CODE_FACTS_VERSION.
 * Every CTE here is named `cf_…`, so none hides a caller's of the same
 * name that its `variants` reads.
 */

/**
 * The organization lock's class (E12): the first of the two keys of
 * Postgres's two-key advisory locks, a key space apart from the one-key
 * locks lockProduct and every other lock here take. The second key is the
 * organization's hash: two organizations sharing one only wait for each
 * other's widest writes, never read a wrong count.
 */
const ORGANIZATION_LOCK = 95;

/**
 * The most codes a save locks one by one (S10a): Postgres plans for
 * max_locks_per_transaction locks a transaction, 64 by default, in a
 * table every connection shares. A save over more takes the organization
 * lock alone, exclusive.
 */
export const MOST_CODES_LOCKED = 64;

/**
 * A save's first statement (11a, S10a): the organization lock shared,
 * then ADR-045's lock on each code, once each, in inVariantOrder, so two
 * saves over one code serialise and a kept row's statement sees the save
 * before it. Over MOST_CODES_LOCKED codes, the organization lock
 * exclusive instead (lockEveryCode). Taken before the save reads, and
 * never after lockProduct or assertTakeable, which would wait on a lock
 * while holding one a wide write waits for.
 */
export async function lockCodes(
  tx: Tx,
  organizationId: string,
  variantIds: readonly string[],
): Promise<void> {
  const codes = inVariantOrder([...new Set(variantIds)], (id) => id);
  if (codes.length > MOST_CODES_LOCKED) {
    await lockEveryCode(tx, organizationId);
    return;
  }

  await tx.execute(
    sql`select pg_advisory_xact_lock_shared(${ORGANIZATION_LOCK}::int, hashtext(${organizationId}::text))`,
  );
  if (codes.length === 0) return;
  // In one statement: a function's rows come in the array's order, so the
  // locks are taken in inVariantOrder, as lockProduct takes them one by one.
  await tx.execute(sql`
    select pg_advisory_xact_lock(hashtextextended(k.key, 0))
    from unnest(${sql.param(
      codes.map((variantId) => productLockKey(organizationId, variantId)),
    )}::text[]) as k(key)
  `);
}

/**
 * lockCodes for the code of a lot named by its id, read from the lot,
 * whose code never changes, before any row of it is locked: the codes
 * locked, one or none for a lot not this organization's, which the save
 * then refuses as it does today.
 */
export async function lockLotCode(
  tx: Tx,
  organizationId: string,
  lotId: string,
): Promise<string[]> {
  const codes = (
    await tx
      .select({ variantId: lots.variantId })
      .from(lots)
      .where(and(eq(lots.id, lotId), eq(lots.organizationId, organizationId)))
  ).map((row) => row.variantId);
  await lockCodes(tx, organizationId, codes);

  return codes;
}

/**
 * A wide write's first statement (S10a): the organization lock alone,
 * exclusive, so no save of the organization runs beside it and it needs
 * no code's lock. A place's availability, many items' change and an
 * item's type take it, and write every code's row in one statement.
 * Never taken after lockCodes in one transaction: two such would wait on
 * each other's shared lock.
 */
export async function lockEveryCode(
  tx: Tx,
  organizationId: string,
): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(${ORGANIZATION_LOCK}::int, hashtext(${organizationId}::text))`,
  );
}

/**
 * A save's last statement (11a, E6): the facts of these codes worked out
 * by the one rule, at the organization's today, and stored with
 * CODE_FACTS_VERSION, the code rows and their waiting pools in one
 * statement, whatever the number of codes. A pool no longer waiting loses
 * its row. Its caller holds the codes' locks (lockCodes), so the statement
 * sees every save that held them before it.
 */
export async function keepCodeFacts(
  tx: Tx,
  organizationId: string,
  variantIds: readonly string[],
): Promise<void> {
  const codes = [...new Set(variantIds)];
  if (codes.length === 0) return;

  const today = await todayOf(tx, organizationId);
  const org = sql`${organizationId}::uuid`;
  const asked = sql`(select c.id from cf_codes c)`;

  // Data-modifying CTEs, each touching its own keys: the code rows, the
  // pools that stopped waiting, and the pools that wait.
  await tx.execute(sql`
    with cf_codes as materialized (
      select unnest(${sql.param(codes)}::uuid[]) as id
    ),
    cf_facts as materialized (${workedOutFacts(organizationId, today, asked)}),
    cf_pools as materialized (${workedOutPools(organizationId, asked)}),
    cf_kept as (
      insert into code_facts (
        organization_id, variant_id, listed, usable, coming, still_needed,
        position, status, expires_on_hand, waits_for_cost, true_through,
        rule_version
      )
      select
        ${org}, f.variant_id, f.listed, f.usable, f.coming, f.still_needed,
        f.position, f.status, f.expires_on_hand, f.waits_for_cost,
        f.true_through, ${CODE_FACTS_VERSION}::int
      from cf_facts f
      on conflict (organization_id, variant_id) do update set
        listed = excluded.listed,
        usable = excluded.usable,
        coming = excluded.coming,
        still_needed = excluded.still_needed,
        position = excluded.position,
        status = excluded.status,
        expires_on_hand = excluded.expires_on_hand,
        waits_for_cost = excluded.waits_for_cost,
        true_through = excluded.true_through,
        rule_version = excluded.rule_version
    ),
    cf_stopped as (
      delete from waiting_pools wp
      where wp.organization_id = ${org}
        and wp.variant_id in ${asked}
        and not exists (
          select 1 from cf_pools p
          where p.variant_id = wp.variant_id
            and p.lot_id is not distinct from wp.lot_id
        )
    ),
    cf_waiting as (
      insert into waiting_pools (
        organization_id, variant_id, lot_id, waiting, rule_version
      )
      select ${org}, p.variant_id, p.lot_id, p.waiting, ${CODE_FACTS_VERSION}::int
      from cf_pools p
      on conflict (organization_id, variant_id, lot_id) do update set
        waiting = excluded.waiting,
        rule_version = excluded.rule_version
    )
    select 1
  `);
}

/**
 * The facts of the codes in `variants`, a parenthesised list or subquery
 * of ids, worked out by the one rule at `today` (R11): what keepCodeFacts
 * stores, what the readers fall back to, and what a kept row is compared
 * with. Rows `variant_id, listed, usable, coming, still_needed, position,
 * status, expires_on_hand, waits_for_cost, true_through`, one per code of
 * this organization's among them; quantities numeric, as codeFigures
 * gives them.
 *
 * - `listed`, `waits_for_cost` and `expires_on_hand` by the builders the
 *   lists read (codesListed, codesWaiting, lotsOnHand), with no place;
 * - `true_through`, the usable stock's soonest expiry, codeFigures'
 *   expires_first: the rule counts a lot usable through its expiry day
 *   (usable-stock.ts), so the figures hold through that day (S8a), and
 *   no fact here changes with the day but through what is usable.
 *
 * Each part read once, in a CTE of its own, then joined, as codeFigures
 * asks of a caller that joins its rows.
 */
export function workedOutFacts(
  organizationId: string,
  today: string,
  variants: SQL,
): SQL {
  return sql`
    with cf_figures as materialized (${codeFigures(organizationId, today, variants)}),
    cf_listed as materialized (${codesListed(organizationId, variants)}),
    cf_expiry as materialized (
      select sl.variant_id, min(lt.expires_at) as expires_on_hand
      from ${lotsOnHand(organizationId, { variants, byLot: true })}
      group by sl.variant_id
    ),
    cf_waits as materialized (
      ${codesWaiting(organizationId, today, { variants })}
    )
    select
      f.variant_id,
      f.variant_id in (select l.variant_id from cf_listed l) as listed,
      f.usable,
      f.coming,
      f.still_needed,
      f.position,
      f.status,
      e.expires_on_hand,
      f.variant_id in (select w.variant_id from cf_waits w) as waits_for_cost,
      f.expires_first as true_through
    from cf_figures f
    left join cf_expiry e on e.variant_id = f.variant_id
  `;
}

/**
 * The pools of the codes in `variants` that wait for a cost, worked out
 * (S3a, S5a): a code and its lot, or none, with how many of its value
 * rows wait, from openNeedsCost, the one definition of waiting (ADR-048).
 * Rows `variant_id, lot_id, waiting`; their sum is every value row that
 * waits, as Home counts them.
 */
export function workedOutPools(organizationId: string, variants: SQL): SQL {
  return sql`
    select o.variant_id, o.lot_id, count(*)::int as waiting
    from (${openNeedsCost(organizationId, variants)}) o
    group by o.variant_id, o.lot_id
  `;
}

/**
 * Whether this organization's kept rows are read (E3, E5): filled at
 * CODE_FACTS_VERSION, its fill's last batch committed. A condition, and
 * a column a count's statement may return, so a fallback is seen with no
 * statement of its own.
 */
export function factsKept(organizationId: string): SQL {
  return sql`exists (
    select 1 from code_fact_fills ff
    where ff.organization_id = ${organizationId}::uuid
      and ff.rule_version = ${CODE_FACTS_VERSION}::int
      and ff.filled_at is not null
  )`;
}

/**
 * The share of an organization's kept rows past their last true day above
 * which a count reads it as not filled (ADR-095, E15). Below it, codeFactsOf
 * works out the rows past their day alone. At the large volume, Stock's
 * counts that way took 133 ms at 1 % of the codes after migration 0088,
 * 179 before it on the same rows, against about 172 for the worked-out
 * statement; and 782 at 20 %, timed before 0088: each part of the rule
 * reads the organization's stock whole for however few codes.
 */
export const MOST_PAST_SHARE = 0.01;

/**
 * Whether a count reads this organization's kept facts (E15): its kept
 * rows read (factsKept), and no more than MOST_PAST_SHARE of them past
 * their day at `today`. Otherwise the count runs the statement it ran
 * before ADR-095, the worked-out read (4a), never the reader with every
 * row worked out: Stock's counts took 2.4 s that way at the large volume,
 * 176 ms by the statement. A column of a statement the read runs anyway
 * where it has one (Home's, the counts' warning days), or factsReadOf's.
 */
export function factsRead(organizationId: string, today: string): SQL {
  return sql`(${factsKept(organizationId)} and (
    select count(*) filter (where k.true_through < ${today}::date)
      <= ${MOST_PAST_SHARE}::numeric * count(*)
    from code_facts k
    where k.organization_id = ${organizationId}::uuid
  ))`;
}

/**
 * factsRead, for a read with no statement of its own to carry it: in a
 * request's transaction, or on the global database for the bell's pass.
 */
export async function factsReadOf(
  tx: Pick<Tx, 'execute'>,
  organizationId: string,
  today: string,
): Promise<boolean> {
  const {
    rows: [row],
  } = await tx.execute<{ kept: boolean }>(
    sql`select ${factsRead(organizationId, today)} as kept`,
  );
  return row.kept;
}

/**
 * Whether this organization's counts fall back with no fill to explain it
 * (E3): its kept rows not read (factsKept), and no fill begun in the last
 * hour. A column of a statement Home runs anyway, so the fallback is seen
 * with no statement of its own, and reported (reportFallback).
 */
export function factsFallingBack(organizationId: string): SQL {
  return sql`(not ${factsKept(organizationId)} and not exists (
    select 1 from code_fact_fills ff
    where ff.organization_id = ${organizationId}::uuid
      and ff.started_at > now() - interval '1 hour'
  ))`;
}

/**
 * Whether the code_facts row `k` is read rather than worked out: its
 * organization's kept rows are, it is of this version and, when a day is
 * given, today is not past its last.
 */
function keptRow(organizationId: string, today?: string): SQL {
  return sql`k.rule_version = ${CODE_FACTS_VERSION}::int
    ${today ? sql`and (k.true_through is null or k.true_through >= ${today}::date)` : sql``}
    and ${factsKept(organizationId)}`;
}

/**
 * This organization's codes, those in `variants` when given, whose kept
 * row is not read (keptRow): the ones a reader works out.
 */
function workedOutCodes(
  organizationId: string,
  variants: SQL | undefined,
  today?: string,
): SQL {
  const org = sql`${organizationId}::uuid`;

  return sql`
    select v.id
    from product_variants v
    where v.organization_id = ${org}
      ${variants ? sql`and v.id in ${variants}` : sql``}
      and not exists (
        select 1 from code_facts k
        where k.organization_id = ${org}
          and k.variant_id = v.id
          and ${keptRow(organizationId, today)}
      )
  `;
}

/**
 * The facts of the codes in `variants`, every code of the organization's
 * when none (4a, 12a): each code's kept row while it is read (keptRow),
 * and the others worked out by the same rule, in one statement, so a
 * count over them never waits for a fill, a renewal or a write. For an
 * organization not filled at this version, every code worked out. Rows
 * `variant_id, listed, position, status, expires_on_hand,
 * waits_for_cost`, one per code.
 */
export function codeFactsOf(
  organizationId: string,
  today: string,
  variants?: SQL,
): SQL {
  const org = sql`${organizationId}::uuid`;

  return sql`
    with cf_worked as materialized (
      ${workedOutCodes(organizationId, variants, today)}
    )
    select
      k.variant_id, k.listed, k.position, k.status, k.expires_on_hand,
      k.waits_for_cost
    from code_facts k
    where k.organization_id = ${org}
      ${variants ? sql`and k.variant_id in ${variants}` : sql``}
      and ${keptRow(organizationId, today)}
    union all
    select
      w.variant_id, w.listed, w.position, w.status, w.expires_on_hand,
      w.waits_for_cost
    from (${workedOutFacts(
      organizationId,
      today,
      sql`(select s.id from cf_worked s)`,
    )}) w
  `;
}

/**
 * The pools that wait for a cost, of the codes in `variants` or of every
 * code (S3a, S5a): a code's kept pools while its kept row is of this
 * version in an organization filled at it, written with that row; the
 * other codes' worked out, in the same statement. No day: what waits does
 * not change with one. Rows `variant_id, lot_id, waiting`.
 */
export function waitingPoolsOf(organizationId: string, variants?: SQL): SQL {
  const org = sql`${organizationId}::uuid`;

  return sql`
    with cf_worked as materialized (
      ${workedOutCodes(organizationId, variants)}
    )
    select wp.variant_id, wp.lot_id, wp.waiting
    from waiting_pools wp
    where wp.organization_id = ${org}
      ${variants ? sql`and wp.variant_id in ${variants}` : sql``}
      and wp.rule_version = ${CODE_FACTS_VERSION}::int
      and ${factsKept(organizationId)}
      and not exists (select 1 from cf_worked s where s.id = wp.variant_id)
    union all
    select p.variant_id, p.lot_id, p.waiting
    from (${workedOutPools(
      organizationId,
      sql`(select s.id from cf_worked s)`,
    )}) p
  `;
}

/**
 * The codes watched by a reorder point, as a parenthesised subquery of
 * ids: the codes whose status a count reads from codeFactsOf, the Lot
 * view's Low stock, Home's, Reorder's counts, Items' Low set and the bell
 * (ADR-095), so no other code's facts are read or worked out for them.
 */
export function codesWithAPoint(organizationId: string): SQL {
  return sql`(
    select rp.variant_id from reorder_points rp
    where rp.organization_id = ${organizationId}::uuid
  )`;
}

/**
 * The codes Stock's list holds with no place chosen and Include empty off
 * (ADR-093, A2): every code with stock on hand, wanted by a confirmed
 * sale, coming on a confirmed purchase or a released run, or watched by a
 * reorder point, so Out lists a code at 0. Those in `variants` alone when
 * given. Rows `variant_id`, a code once for each reason. The list reads it
 * (stock-grouped.service.ts's presentOf), and a code's kept `listed`.
 */
export function codesListed(organizationId: string, variants?: SQL): SQL {
  const org = sql`${organizationId}::uuid`;
  const among = (column: SQL) =>
    variants ? sql`and ${column} in ${variants}` : sql``;

  return sql`
    select sl.variant_id from stock_levels sl
    where sl.organization_id = ${org} and sl.quantity > 0
      ${among(sql`sl.variant_id`)}
    union all
    -- Still needed and coming, by the rules the figures sum (availability.ts).
    select sl2.variant_id from (${openSaleLines(organizationId, variants)}) sl2
    union all
    select c.variant_id from (${comingOf(organizationId, variants)}) c
    union all
    select rp.variant_id from reorder_points rp
    where rp.organization_id = ${org}
      ${among(sql`rp.variant_id`)}
  `;
}

/**
 * The lots with stock on hand that have an expiry, each pile with its
 * stock (`lt`, `sl`), as the FROM and WHERE of a query: read from the lots
 * first (review 39), the organization's by lots_org_expires_at_idx, then
 * their stock, at the place chosen if one is, an expiry in `range` if one
 * is given. Stock's Expiring soon and Expired (holdingLots) and a code's
 * kept soonest expiry on hand read it.
 *
 * `byLot`, a lot's stock is found by the lot alone, through
 * stock_levels_org_lot_idx (ADR-095, S19a): workedOutFacts sets it.
 * `sl.variant_id = lt.variant_id` repeats the service's rule that a stock
 * row's lot is its code's (StockService's resolveLot), so leaving it out
 * changes no row. With it, the planner, which guesses 2 lots a code, reads
 * each lot's stock by its code instead: every stock row of the code again
 * for each of its lots, 69,133 buffers for a save over a code of 262 lots,
 * 1,276 without. The lists keep it: without it, Stock's Expiring soon and
 * Expired, worked out, read 30 and 53 % slower. Apart from `variants`, so
 * a list narrowed to some codes keeps its plan until it chooses the other.
 */
export function lotsOnHand(
  organizationId: string,
  {
    range,
    locationId,
    variants,
    byLot = false,
  }: {
    range?: SQL;
    locationId?: string;
    variants?: SQL;
    byLot?: boolean;
  } = {},
): SQL {
  const org = sql`${organizationId}::uuid`;

  return sql`lots lt
    join stock_levels sl
      on sl.organization_id = ${org}
      ${byLot ? sql`` : sql`and sl.variant_id = lt.variant_id`}
      and sl.lot_id = lt.id
      and sl.quantity > 0
      ${locationId ? sql`and sl.location_id = ${locationId}::uuid` : sql``}
    where lt.organization_id = ${org}
      and lt.expires_at is not null
      ${range ? sql`and ${range}` : sql``}
      ${variants ? sql`and lt.variant_id in ${variants}` : sql``}`;
}

/**
 * The codes holding stock on hand in a pool that waits for a cost, at the
 * place chosen if one is, from the stock rows alone (review 39, again):
 * a stock row's Waiting for a cost (quickFiltersOf), without the joins to
 * the item, the place and the lot that only it needs. Rows `variant_id`.
 * Stock's Waiting for a cost (rowFilters) and a code's kept
 * `waits_for_cost` read it.
 */
export function codesWaiting(
  organizationId: string,
  today: string,
  { locationId, variants }: { locationId?: string; variants?: SQL } = {},
): SQL {
  return sql`select ${stockLevels.variantId}
      from ${stockLevels}
      where ${and(
        sql`${stockLevels.organizationId} = ${organizationId}::uuid`,
        sql`${stockLevels.quantity} > 0`,
        locationId
          ? sql`${stockLevels.locationId} = ${locationId}::uuid`
          : undefined,
        variants ? sql`${stockLevels.variantId} in ${variants}` : undefined,
        quickFiltersOf(organizationId, today, undefined, variants).needsCost,
      )}`;
}
