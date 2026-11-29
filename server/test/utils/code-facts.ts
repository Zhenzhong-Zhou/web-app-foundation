import { and, eq, isNull, sql } from 'drizzle-orm';

import { todayOf } from '../../src/core/organizations/time-zone';
import type { Database } from '../../src/database/database.module';
import { codeFactFills } from '../../src/database/schema';
import {
  workedOutFacts,
  workedOutPools,
} from '../../src/modules/stock/code-facts';

/**
 * The kept facts against the worked-out read (ADR-095): the truth every
 * test compares with is the worked-out read, never a figure worked out
 * by hand (R11).
 */

/**
 * Each code's kept row beside the one the rule works out at the
 * organization's today, as text, and each waiting pool likewise, every
 * code of the organization's.
 */
export async function keptAndWorkedOut(db: Database, organizationId: string) {
  const today = await db.transaction((tx) => todayOf(tx, organizationId));
  const codes = sql`(select v.id from product_variants v
    where v.organization_id = ${organizationId}::uuid)`;
  const asText = (alias: string) =>
    sql.raw(`${alias}.variant_id, ${alias}.listed,
      ${alias}.usable::numeric(18, 4)::text as usable,
      ${alias}.coming::numeric(18, 4)::text as coming,
      ${alias}.still_needed::numeric(18, 4)::text as still_needed,
      ${alias}.position::numeric(18, 4)::text as position,
      ${alias}.status, ${alias}.expires_on_hand::text as expires_on_hand,
      ${alias}.waits_for_cost, ${alias}.true_through::text as true_through`);

  const kept = await db.execute(sql`
    select ${asText('k')} from code_facts k
    where k.organization_id = ${organizationId}::uuid
    order by k.variant_id
  `);
  const workedOut = await db.execute(sql`
    select ${asText('w')}
    from (${workedOutFacts(organizationId, today, codes)}) w
    order by w.variant_id
  `);
  const keptPools = await db.execute(sql`
    select wp.variant_id, wp.lot_id, wp.waiting from waiting_pools wp
    where wp.organization_id = ${organizationId}::uuid
    order by wp.variant_id, wp.lot_id nulls first
  `);
  const workedOutPoolRows = await db.execute(sql`
    select p.variant_id, p.lot_id, p.waiting
    from (${workedOutPools(organizationId, codes)}) p
    order by p.variant_id, p.lot_id nulls first
  `);

  return {
    kept: kept.rows,
    workedOut: workedOut.rows,
    keptPools: keptPools.rows,
    workedOutPools: workedOutPoolRows.rows,
  };
}

/** Kept equals worked out, rows and pools, every code with a row. */
export async function expectFactsKept(db: Database, organizationId: string) {
  const facts = await keptAndWorkedOut(db, organizationId);
  expect(facts.kept).toEqual(facts.workedOut);
  expect(facts.keptPools).toEqual(facts.workedOutPools);
  return facts;
}

/**
 * A read made twice (4a): first as the organization stands, its kept
 * rows read while it is filled; then with its fill set back, so every
 * code is worked out, today's read, the truth; the fill then put back as
 * it was. An organization not filled is read twice as it stands.
 */
export async function bothWays<T>(
  db: Database,
  organizationId: string,
  read: () => Promise<T>,
): Promise<{ kept: T; workedOut: T }> {
  const ours = eq(codeFactFills.organizationId, organizationId);
  const [fill] = await db
    .select({ filledAt: codeFactFills.filledAt })
    .from(codeFactFills)
    .where(ours);
  const kept = await read();
  if (!fill?.filledAt) return { kept, workedOut: await read() };

  await db.update(codeFactFills).set({ filledAt: null }).where(ours);
  try {
    return { kept, workedOut: await read() };
  } finally {
    await db
      .update(codeFactFills)
      .set({ filledAt: fill.filledAt })
      .where(and(ours, isNull(codeFactFills.filledAt)));
  }
}
