import { type SQL, sql } from 'drizzle-orm';

import type { FieldValues } from '../../core/audit/audit-context';
import type { LentRecordKind } from '../../database/schema';

/**
 * A loan, never a consignment record (ADR-099, amended, CS2a), on the
 * record aliased `r`: the one condition every read of Lent keeps to. The
 * Lent tab, its counts and export, Home's Lent tile and its late line,
 * the bell's late notice, a partner's Lent to them (the list's, by its
 * partner) and Reorder's lent line read it, so a consignment record never
 * shows where a tab opened before it knows only loans. The walk of every
 * record and the refusal to retire a partner holding goods read both
 * kinds, and leave it out.
 */
export const LOANS_ONLY = sql`r.kind = 'loan'`;

/**
 * The records of the kind a list asks for, on the record aliased `r`: a
 * loan's by LOANS_ONLY, so a list that names no kind, as a tab opened
 * before the kind did, keeps to loans; consignment records only when
 * asked for, by On consignment's tab (ADR-099, amended, R9) and the
 * bell's notice of one past its day (R15).
 */
export function ofKind(kind: LentRecordKind | undefined): SQL {
  return kind === 'consignment' ? sql`r.kind = 'consignment'` : LOANS_ONLY;
}

/**
 * A consignment record's kind on each of its audit rows (ADR-099,
 * amended), since a series' prefix may change and a number alone does
 * not say it; a loan's rows carry none, as before.
 */
export function kindOnRow(row: { kind: LentRecordKind }): FieldValues {
  return row.kind === 'consignment' ? { recordKind: 'consignment' } : {};
}
