import { and, eq, isNull, type SQL, sql } from 'drizzle-orm';

import { todayOf } from '../../src/core/organizations/time-zone';
import type { Database } from '../../src/database/database.module';
import { codeFactFills } from '../../src/database/schema';
import {
  factsKept,
  workedOutFacts,
  workedOutPools,
} from '../../src/modules/stock/code-facts';
import {
  type Part,
  PARTS,
  QUANTITY_PARTS,
} from '../../src/modules/stock/code-facts-upkeep';

/**
 * The kept facts against the worked-out read (ADR-095): the truth every
 * test compares with is the worked-out read, never a figure worked out
 * by hand (R11).
 */

/** The parts a reader gives of each code (codeFactsOf), beside its id. */
export const READ_PARTS = [
  'listed',
  'position',
  'status',
  'expires_on_hand',
  'waits_for_cost',
] as const satisfies readonly Part[];

/** The parts that are days, read as text. */
const DAY_PARTS: ReadonlySet<Part> = new Set([
  'expires_on_hand',
  'true_through',
]);

/**
 * Row `alias`'s code and these parts, every part when none are named
 * (PARTS, the comparison's list): a quantity as text at the table's scale,
 * a day as text, the rest as they are.
 */
export function factColumns(
  alias: string,
  parts: readonly Part[] = PARTS,
): SQL {
  return sql.raw(
    [
      `${alias}.variant_id`,
      ...parts.map((part) =>
        QUANTITY_PARTS.has(part)
          ? `${alias}.${part}::numeric(18, 4)::text as ${part}`
          : DAY_PARTS.has(part)
            ? `${alias}.${part}::text as ${part}`
            : `${alias}.${part}`,
      ),
    ].join(', '),
  );
}

/** Every code of the organization's, as a parenthesised subquery of ids. */
export function everyCode(organizationId: string): SQL {
  return sql`(select v.id from product_variants v
    where v.organization_id = ${organizationId}::uuid)`;
}

/** The organization's today, as keepCodeFacts reads it. */
export function todayFor(db: Database, organizationId: string) {
  return db.transaction((tx) => todayOf(tx, organizationId));
}

/** Whether the organization's kept rows are read (factsKept). */
export async function isFilled(
  db: Database,
  organizationId: string,
): Promise<boolean> {
  const { rows } = await db.execute<{ kept: boolean }>(
    sql`select ${factsKept(organizationId)} as kept`,
  );
  return rows[0].kept;
}

/**
 * Each code's kept row beside the one the rule works out at the
 * organization's today, and each waiting pool likewise, every code of the
 * organization's (factColumns).
 */
export async function keptAndWorkedOut(db: Database, organizationId: string) {
  const today = await todayFor(db, organizationId);
  const codes = everyCode(organizationId);

  const kept = await db.execute(sql`
    select ${factColumns('k')} from code_facts k
    where k.organization_id = ${organizationId}::uuid
    order by k.variant_id
  `);
  const workedOut = await db.execute(sql`
    select ${factColumns('w')}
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
