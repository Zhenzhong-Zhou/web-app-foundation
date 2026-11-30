import { type SQL, sql } from 'drizzle-orm';

import { reportFault } from '../../common/faults/tracker';
import { todayOf } from '../../core/organizations/time-zone';
import type { Database } from '../../database/database.module';
import { CODE_FACTS_VERSION } from '../../database/schema';
import { NO_LOT } from '../costs/open-needs-cost';
import {
  factsKept,
  keepCodeFacts,
  lockCodes,
  MOST_CODES_LOCKED,
  workedOutFacts,
  workedOutPools,
} from './code-facts';

/**
 * What keeps the codes' kept facts (code-facts.ts) whole outside the saves
 * (ADR-095): the fill, the renewal of rows past their day and the
 * comparison, as plain functions over a database, which the hourly timer
 * (CodeFactsUpkeepService) and the command (`npm run code-facts:fill`)
 * both call. Every row is written by keepCodeFacts under lockCodes, in
 * batches of at most MOST_CODES_LOCKED codes, each a short transaction
 * that takes the organization lock shared (E7, E12): never the
 * organization lock alone, so a save waits on a batch at most.
 */

/** A fill begun: its organization, and when it began, to the microsecond. */
export type FillClaim = { organizationId: string; startedAt: string };

/** A kept fact that differed from the worked-out one, as reported. */
export type Difference = {
  variantId: string;
  /** A column of code_facts; `row` for a row missing, `waiting` for a pool. */
  part: string;
  kept: string;
  workedOut: string;
};

/** The codes a comparison reads in one statement. */
const COMPARED_AT_ONCE = 500;

/**
 * A kept row's parts, its columns but the code, compared one by one, each
 * as text: the one list the comparison and the tests read (review 5).
 */
export const PARTS = [
  'listed',
  'usable',
  'coming',
  'still_needed',
  'position',
  'status',
  'expires_on_hand',
  'waits_for_cost',
  'true_through',
] as const;

/** A kept row's part. */
export type Part = (typeof PARTS)[number];

/** The parts that are quantities, compared at the table's scale. */
export const QUANTITY_PARTS: ReadonlySet<Part> = new Set([
  'usable',
  'coming',
  'still_needed',
  'position',
]);

/** Each part as text, a quantity at the table's scale, for row `alias`. */
function partsAsText(alias: string, prefix: string): SQL {
  return sql.join(
    PARTS.map((part) =>
      sql.raw(
        QUANTITY_PARTS.has(part)
          ? `${alias}.${part}::numeric(18, 4)::text as ${prefix}${part}`
          : `${alias}.${part}::text as ${prefix}${part}`,
      ),
    ),
    sql`, `,
  );
}

/** The organization's today, as keepCodeFacts reads it. */
function todayFor(db: Database, organizationId: string): Promise<string> {
  return db.transaction((tx) => todayOf(tx, organizationId));
}

/** Every code of the organization's, in id order. */
async function codesOf(db: Database, organizationId: string) {
  const { rows } = await db.execute<{ id: string }>(sql`
    select v.id from product_variants v
    where v.organization_id = ${organizationId}::uuid
    order by v.id
  `);
  return rows.map((row) => row.id);
}

/**
 * These codes' facts kept again by the one function, in batches of at most
 * MOST_CODES_LOCKED, each a short transaction under lockCodes (E7, E12).
 */
export async function keepInBatches(
  db: Database,
  organizationId: string,
  variantIds: readonly string[],
): Promise<void> {
  for (let at = 0; at < variantIds.length; at += MOST_CODES_LOCKED) {
    const batch = variantIds.slice(at, at + MOST_CODES_LOCKED);
    await db.transaction(async (tx) => {
      await lockCodes(tx, organizationId, batch);
      await keepCodeFacts(tx, organizationId, batch);
    });
  }
}

/**
 * Begins a fill (E5, E7): for the organizations named, or else every one
 * not filled at CODE_FACTS_VERSION (no fill, an older one, or one never
 * finished), in one statement, so each shows a fill begun at once (E3).
 * Its row then holds this version, its start, and no `filled_at`, so every
 * count works its codes out until fillClaimed marks it.
 */
export async function claimFills(
  db: Database,
  organizationIds?: readonly string[],
): Promise<FillClaim[]> {
  const which = organizationIds
    ? sql`o.id = any(${sql.param([...organizationIds])}::uuid[])`
    : sql`(ff.organization_id is null
        or ff.rule_version <> ${CODE_FACTS_VERSION}::int
        or ff.filled_at is null)`;
  const { rows } = await db.execute<{
    organization_id: string;
    started_at: string;
  }>(sql`
    insert into code_fact_fills (organization_id, rule_version, started_at)
    select o.id, ${CODE_FACTS_VERSION}::int, now()
    from organizations o
    left join code_fact_fills ff on ff.organization_id = o.id
    where ${which}
    on conflict (organization_id) do update set
      rule_version = excluded.rule_version,
      started_at = excluded.started_at,
      filled_at = null
    returning organization_id, started_at::text as started_at
  `);

  return rows
    .map((row) => ({
      organizationId: row.organization_id,
      startedAt: row.started_at,
    }))
    .sort((a, b) => a.organizationId.localeCompare(b.organizationId));
}

/**
 * Fills a claimed organization (E7): every code's facts kept, in batches,
 * then the fill marked done, only while it is still this claim's. A change
 * of time zone (S11a), or another fill begun since, moves the start, so a
 * fill whose batches read another today never marks it filled. A code made
 * during the fill keeps its own row, as its save does. Returns whether it
 * was marked, and the codes it kept.
 */
export async function fillClaimed(
  db: Database,
  { organizationId, startedAt }: FillClaim,
): Promise<{ filled: boolean; codes: number }> {
  const codes = await codesOf(db, organizationId);
  await keepInBatches(db, organizationId, codes);
  const { rows } = await db.execute(sql`
    update code_fact_fills ff set filled_at = now()
    where ff.organization_id = ${organizationId}::uuid
      and ff.rule_version = ${CODE_FACTS_VERSION}::int
      and ff.started_at = ${startedAt}::timestamptz
      and ff.filled_at is null
    returning ff.organization_id
  `);

  return { filled: rows.length > 0, codes: codes.length };
}

/** Claims an organization's fill and fills it: the command's, and E13's. */
export async function fillOrganization(
  db: Database,
  organizationId: string,
): Promise<{ filled: boolean; codes: number }> {
  const [claim] = await claimFills(db, [organizationId]);
  if (!claim) return { filled: false, codes: 0 };

  return fillClaimed(db, claim);
}

/** The organizations filled at CODE_FACTS_VERSION, whose kept rows are read. */
export async function filledOrganizations(db: Database): Promise<string[]> {
  const { rows } = await db.execute<{ id: string }>(sql`
    select ff.organization_id as id from code_fact_fills ff
    where ff.rule_version = ${CODE_FACTS_VERSION}::int
      and ff.filled_at is not null
    order by ff.organization_id
  `);
  return rows.map((row) => row.id);
}

/**
 * Renews the rows past their day (12a): a code whose soonest usable lot
 * has expired since its row was kept is worked out at every read until
 * then, right and slower. Returns how many were renewed.
 */
export async function renewPast(
  db: Database,
  organizationId: string,
): Promise<number> {
  const today = await todayFor(db, organizationId);
  const { rows } = await db.execute<{ variant_id: string }>(sql`
    select k.variant_id from code_facts k
    where k.organization_id = ${organizationId}::uuid
      and k.rule_version = ${CODE_FACTS_VERSION}::int
      and k.true_through < ${today}::date
    order by k.variant_id
  `);
  await keepInBatches(
    db,
    organizationId,
    rows.map((row) => row.variant_id),
  );
  return rows.length;
}

/**
 * The comparison (R8, 5a): every kept row an organization's counts read
 * against the one rule's (workedOutFacts), each in one statement with it,
 * so a save is seen whole or not at all; and each kept pool against
 * workedOutPools. A code with no row of this version is a difference too.
 * A row past its day is renewPast's, not one. Each code that differs is
 * mended at once, by keepCodeFacts; the differences are returned for the
 * report. Nothing for an organization not filled, whose rows no count reads.
 */
export async function compareFacts(
  db: Database,
  organizationId: string,
): Promise<Difference[]> {
  const {
    rows: [filled],
  } = await db.execute<{ kept: boolean }>(
    sql`select ${factsKept(organizationId)} as kept`,
  );
  if (!filled.kept) return [];

  const today = await todayFor(db, organizationId);
  const codes = await codesOf(db, organizationId);
  const differences: Difference[] = [];
  for (let at = 0; at < codes.length; at += COMPARED_AT_ONCE) {
    const batch = codes.slice(at, at + COMPARED_AT_ONCE);
    differences.push(
      ...(await rowsDiffering(db, organizationId, today, batch)),
      ...(await poolsDiffering(db, organizationId, batch)),
    );
  }

  await keepInBatches(db, organizationId, [
    ...new Set(differences.map((difference) => difference.variantId)),
  ]);
  return differences;
}

/** The kept rows of these codes that differ from the rule's, part by part. */
async function rowsDiffering(
  db: Database,
  organizationId: string,
  today: string,
  variantIds: readonly string[],
): Promise<Difference[]> {
  const org = sql`${organizationId}::uuid`;
  const kept = (alias: string) =>
    sql.join(
      PARTS.map((part) => sql.raw(`${alias}.${part}`)),
      sql`, `,
    );
  const { rows } = await db.execute<Record<string, string | null>>(sql`
    with cf_batch as materialized (
      select unnest(${sql.param([...variantIds])}::uuid[]) as id
    ),
    cf_truth as materialized (
      ${workedOutFacts(organizationId, today, sql`(select b.id from cf_batch b)`)}
    )
    select t.variant_id, k.variant_id is null as missing,
      ${partsAsText('k', 'k_')},
      ${partsAsText('t', 't_')}
    from cf_truth t
    left join code_facts k
      on k.organization_id = ${org}
      and k.variant_id = t.variant_id
      and k.rule_version = ${CODE_FACTS_VERSION}::int
    where k.variant_id is null
      or ((k.true_through is null or k.true_through >= ${today}::date)
        and (${kept('k')}) is distinct from (${kept('t')}))
    order by t.variant_id
  `);

  return rows.flatMap((row): Difference[] => {
    const variantId = row.variant_id as string;
    if (row.missing) {
      return [{ variantId, part: 'row', kept: 'none', workedOut: 'present' }];
    }
    return PARTS.filter((part) => row[`k_${part}`] !== row[`t_${part}`]).map(
      (part) => ({
        variantId,
        part,
        kept: row[`k_${part}`] ?? 'none',
        workedOut: row[`t_${part}`] ?? 'none',
      }),
    );
  });
}

/**
 * The waiting pools of these codes, of those whose row is of this version,
 * that differ from the rule's: a pool kept and not waiting, waiting and not
 * kept, or kept with another count.
 */
async function poolsDiffering(
  db: Database,
  organizationId: string,
  variantIds: readonly string[],
): Promise<Difference[]> {
  const org = sql`${organizationId}::uuid`;
  // No lot as NO_LOT, a key a full join can match: a code without lots has
  // one pool.
  const { rows } = await db.execute<{
    variant_id: string;
    kept: string | null;
    worked_out: string | null;
  }>(sql`
    with cf_batch as materialized (
      select unnest(${sql.param([...variantIds])}::uuid[]) as id
    ),
    cf_compared as materialized (
      select k.variant_id from code_facts k
      where k.organization_id = ${org}
        and k.variant_id in (select b.id from cf_batch b)
        and k.rule_version = ${CODE_FACTS_VERSION}::int
    ),
    cf_truth as materialized (
      ${workedOutPools(organizationId, sql`(select c.variant_id from cf_compared c)`)}
    ),
    cf_kept as materialized (
      select wp.variant_id, wp.lot_id, wp.waiting from waiting_pools wp
      where wp.organization_id = ${org}
        and wp.variant_id in (select c.variant_id from cf_compared c)
        and wp.rule_version = ${CODE_FACTS_VERSION}::int
    )
    select coalesce(t.variant_id, k.variant_id) as variant_id,
      k.waiting::text as kept, t.waiting::text as worked_out
    from cf_truth t
    full join cf_kept k
      on k.variant_id = t.variant_id
      and coalesce(k.lot_id, ${NO_LOT}) = coalesce(t.lot_id, ${NO_LOT})
    where k.waiting is distinct from t.waiting
    order by 1
  `);

  return rows.map((row) => ({
    variantId: row.variant_id,
    part: 'waiting',
    kept: row.kept ?? 'none',
    workedOut: row.worked_out ?? 'none',
  }));
}

/** At most one report an hour that counts fall back (E3), in this process. */
const FALLBACK_REPORTED_EVERY_MS = 60 * 60 * 1000;
let fallbackReportedAt = Number.NEGATIVE_INFINITY;

/**
 * Reports an organization whose counts were worked out whole with no fill
 * begun in the last hour (E3, factsFallingBack), so a fill that never
 * finished does not hide behind a slow page: once an hour at most, by its
 * id. Returns whether it reported.
 */
export function reportFallback(
  organizationId: string,
  now: number = Date.now(),
): boolean {
  if (now - fallbackReportedAt < FALLBACK_REPORTED_EVERY_MS) return false;
  fallbackReportedAt = now;
  reportFault(
    new Error(
      'Counts worked out whole, with no fill of the kept facts begun in the last hour (ADR-095, E3)',
    ),
    { failed: "the kept facts' fill", organization: organizationId },
  );
  return true;
}
