import { type SQL, sql } from 'drizzle-orm';

import { addDays, daysBetween } from '../../common/today';
import type { Transaction } from '../../database/database.module';
import type { LentRecordStatus } from '../../database/schema';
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

/**
 * Late (ADR-099, R6): lent, and its day expected back before the
 * organization's today, on the record aliased `r`; so late the day after
 * its day, never on it. The list's Late, its counts and Home's late lent
 * records read this one condition, so the filter a late line opens and
 * the count beside it cannot drift.
 */
export function lateLent(today: string): SQL {
  return sql`(r.status = 'lent' and r.expected_back < ${today}::date)`;
}

/**
 * Due back within 7 days (ADR-099, E2): lent, its day expected back today
 * or in the 7 days after, on the record aliased `r`.
 */
export function dueSoon(today: string): SQL {
  return sql`(r.status = 'lent'
    and r.expected_back between ${today}::date and ${addDays(today, 7)}::date)`;
}

/**
 * While lent, the days since the day expected back, as the list's Late
 * reads it: null on the day itself and before it, and for any other
 * status. By the server's one reading of a day (today.ts).
 */
export function daysLateOf(
  status: LentRecordStatus,
  expectedBack: string,
  today: string,
): number | null {
  if (status !== 'lent' || expectedBack >= today) return null;
  return daysBetween(expectedBack, today);
}
