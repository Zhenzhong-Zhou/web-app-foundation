import { type SQL, sql } from 'drizzle-orm';

import type { Transaction } from '../../database/database.module';
import { shortDated } from '../stock/not-expired';

/**
 * The days from the organization's today to a record's day expected back,
 * worked out by Postgres from the two days (ADR-052): negative once the
 * day has passed.
 */
export async function daysToDue(
  tx: Transaction,
  today: string,
  expectedBack: string,
): Promise<number> {
  const { rows } = await tx.execute<{ days: number }>(sql`
    select (${expectedBack}::date - ${today}::date)::int as days
  `);
  return rows[0].days;
}

/**
 * A lot that expires before the day expected back (ADR-099, S6a, S11a), on
 * the lot aliased `lt`: by shortDated, the one test a customer's minimum
 * shelf life uses, with the days from today to that day, never a copy. So
 * a lot whose printed day is the day expected back does not, an expired
 * lot never does, being expired, and once the day has passed none does.
 * Hand over's proposal leaves such a lot out; chosen by hand, and on the
 * record's line after, it is one warning, never a refusal.
 */
export function expiresBeforeDue(today: string, days: number): SQL {
  return days > 0 ? shortDated(today, days) : sql`false`;
}
