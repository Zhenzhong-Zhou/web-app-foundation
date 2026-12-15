import { sql } from 'drizzle-orm';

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
