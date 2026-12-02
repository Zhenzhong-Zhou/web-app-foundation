import { type SQL, sql } from 'drizzle-orm';

/**
 * The one test of "expired" (ADR-097, R2), on the lot aliased `lt`: a
 * lot not expired by the organization's today (ADR-072), one with no day
 * never. The printed day is the last usable day (ADR-052), so a lot whose
 * day is today is not expired. A lot whose expiry is not known yet has no
 * day (lots_expiry_date_check), so it stays usable, never expired, as one
 * that does not expire (ADR-094, Q5a).
 *
 * Usable stock (usable-stock.ts) and picking (lot-allocation.ts) both read
 * it, never a copy, so the counts and what a shipment or a release takes
 * cannot disagree about a lot.
 */
export const notExpired = (today: string): SQL =>
  sql`(lt.expires_at is null or lt.expires_at >= ${today}::date)`;
