import { and, eq, type SQL, sql } from 'drizzle-orm';

import { addDays, dayIn, daysBetween } from '../../common/today';
import type { Transaction } from '../../database/database.module';
import {
  type BorrowedRecordStatus,
  type LentRecordKind,
  type LentRecordStatus,
  partners,
} from '../../database/schema';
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
 * What a record's lots are held to: a loan's day expected back (S6a,
 * S11a); a consignment record's store's minimum days left (ADR-099,
 * amended, CE9), the test a sale's Ship applies to the same customer,
 * none where the store asks none. Its day, the next report's, is kept to
 * answer with. Hand over, Take from and the record's page read it alike
 * (review 36).
 */
export interface HeldTo {
  kind: LentRecordKind;
  expectedBack: string;
  /** The store's, for a consignment record; null for a loan or none. */
  minDaysLeft: number | null;
}

/** A loan, held to its day: Raise and hand over now's, always a loan's. */
export function aLoan(expectedBack: string): HeldTo {
  return { kind: 'loan', expectedBack, minDaysLeft: null };
}

/** The record's own, a consignment record's store read for its days. */
export async function heldToOf(
  tx: Transaction,
  organizationId: string,
  record: {
    kind: LentRecordKind;
    partnerId: string | null;
    expectedBack: string;
  },
): Promise<HeldTo> {
  if (record.kind === 'loan' || !record.partnerId) {
    return aLoan(record.expectedBack);
  }
  const [store] = await tx
    .select({ minDaysLeft: partners.minDaysLeft })
    .from(partners)
    .where(
      and(
        eq(partners.organizationId, organizationId),
        eq(partners.id, record.partnerId),
      ),
    );
  return {
    kind: 'consignment',
    expectedBack: record.expectedBack,
    minDaysLeft: store?.minDaysLeft ?? null,
  };
}

/**
 * The days a record's lots must have left (ADR-099, S6a, S11a; amended,
 * CE9, CS3a): a loan's to its day expected back (daysToDue); a
 * consignment record's its store's minimum days left, 0, none, where the
 * store asks none. Hand over's proposal, Take from's figures and the
 * record's lot flag read this one rule.
 */
export async function daysHeldTo(
  tx: Transaction,
  today: string,
  record: HeldTo,
): Promise<number> {
  return record.kind === 'consignment'
    ? (record.minDaysLeft ?? 0)
    : daysToDue(tx, today, record.expectedBack);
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
 * A consignment record's hand-over held to its store's minimum days left
 * in force that day (ADR-099, amended, CS29a): the hand-over's day, in the
 * organization's zone, and the days kept with it.
 */
export interface HandOverMinimum {
  day: string;
  days: number;
}

/**
 * The minimum a hand-over kept, from the record's own columns: null for a
 * loan, where the store asked none, and while nothing is handed over, an
 * undone hand-over taking it away with it.
 */
export function handOverMinimum(
  timeZone: string,
  record: { handedOverAt: Date | string | null; days: number | null },
): HandOverMinimum | null {
  return record.handedOverAt && record.days
    ? { day: dayIn(timeZone, record.handedOverAt), days: record.days }
    : null;
}

/**
 * A lot handed over under the store's minimum (CS29a), on the lot aliased
 * `lt`: by shortDated from the hand-over's day, the one test Ship and Hand
 * over apply, so a later change of the store's rule, or the days passing
 * since, changes nothing; false where no minimum was kept. History, the
 * paper and the hand-over's audit row read it.
 */
export function underStoreMinimum(minimum: HandOverMinimum | null): SQL {
  return minimum ? shortDated(minimum.day, minimum.days) : sql`false`;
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
 * While lent or borrowed, the days since its day, expected back or to
 * give back, as its tab's Late reads it: null on the day itself and
 * before it, and for any other status. By the server's one reading of a
 * day (today.ts).
 */
export function daysLateOf(
  status: LentRecordStatus | BorrowedRecordStatus,
  day: string,
  today: string,
): number | null {
  if ((status !== 'lent' && status !== 'borrowed') || day >= today) {
    return null;
  }
  return daysBetween(day, today);
}

/**
 * Late to give back (ADR-099, R7, as R6): borrowed, and its day to give
 * back before the organization's today, on the record aliased `b`; so late
 * the day after its day, never on it. The Borrowed tab's Late, its counts
 * and Home's Borrowed read this one condition.
 */
export function lateBorrowed(today: string): SQL {
  return sql`(b.status = 'borrowed' and b.give_back_by < ${today}::date)`;
}

/**
 * Due to give back within 7 days (ADR-099, R7, E2): borrowed, its day to
 * give back today or in the 7 days after, on the record aliased `b`.
 */
export function dueSoonBorrowed(today: string): SQL {
  return sql`(b.status = 'borrowed'
    and b.give_back_by between ${today}::date and ${addDays(today, 7)}::date)`;
}
