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

/**
 * A customer's minimum shelf life (ADR-097, 2a), on the lot aliased `lt`:
 * a lot not expired with fewer than `days` days left on `today`, the day
 * it ships, so picking for that customer's sales leaves it out. Days left
 * are its printed day less today, so a lot with exactly `days` left is
 * not short. An expired lot is never short-dated, but expired, by the one
 * test (notExpired), held here so no caller counts it as both. A lot with
 * no day, or with its expiry still to add, never is, as it never expires.
 * Written once, for the lots a pick takes (lot-allocation.ts), a print's
 * lots (pick-lists.ts) and what Ship from says can ship (ship-from.ts).
 */
export const shortDated = (today: string, days: number): SQL =>
  sql`(${notExpired(today)} and lt.expires_at is not null and lt.expires_at < ${today}::date + ${days}::int)`;
