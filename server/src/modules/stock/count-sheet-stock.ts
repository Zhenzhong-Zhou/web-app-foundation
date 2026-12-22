import { type SQL, sql } from 'drizzle-orm';

import type { CountSheetWhy } from '../../database/schema';
import { TRACKING_STARTED } from './start-lot';

/**
 * The stock behind each line of a count sheet, for a query whose lines are
 * `csl`: `line_stock.lot_id`, and `line_stock.quantity`, zero where the
 * shelf holds none.
 *
 * A line listed with no lot whose item has started tracking lots since is
 * the start lot's, at the same shelf: the stock went into it where it was
 * (ADR-094; ADR-101, S3a). Where the start had nothing on hand there is no
 * start lot, and the line keeps none.
 */
export function joinLineStock(organizationId: string): SQL {
  const org = sql`${organizationId}::uuid`;
  return sql`
    left join lateral (
      select coalesce(csl.lot_id, (
        select sl.id from lots sl
        where sl.organization_id = ${org}
          and sl.variant_id = csl.variant_id
          and sl.note = ${sql.raw(`'${TRACKING_STARTED}'`)}
      )) as lot_id
    ) line_lot on true
    left join lateral (
      select line_lot.lot_id, coalesce((
        select sl.quantity from stock_levels sl
        where sl.organization_id = ${org}
          and sl.location_id = csl.location_id
          and sl.variant_id = csl.variant_id
          and sl.lot_id is not distinct from line_lot.lot_id
      ), 0)::numeric(18, 4) as quantity
    ) line_stock on true
  `;
}

/**
 * Whether a line's stock is no longer what its book says (ADR-101, I1,
 * K7a): another quantity, or in the start lot now. Such a line is counted
 * again before Submit. Beside joinLineStock.
 */
export const LINE_MOVED = sql`(
  line_stock.quantity <> csl.book_quantity
  or line_stock.lot_id is distinct from csl.lot_id
)`;

/**
 * Whether a line's count is past the organization's tolerance and is the
 * only one it has had (ADR-101, R18): such a line is counted again before
 * Submit. One condition, for the read and for Submit. The difference is
 * against the book as last read, so any count above a book of zero is
 * past it, and a line sent back with no count has still been counted once.
 */
export function pastTolerance(organizationId: string): SQL {
  return sql`coalesce(
    csl.first_counted_quantity is null
    and abs(csl.counted_quantity - csl.book_quantity) * 100 > (
      select o.count_sheet_tolerance_percent from organizations o
      where o.id = ${organizationId}::uuid
    ) * csl.book_quantity,
    false
  )`;
}

/**
 * Why a difference is corrected (ADR-101, R16): what was chosen at review,
 * or Miscount for a shortage and Found for an overage. One rule, for the
 * read and for Submit.
 */
export function whyOf(
  chosen: CountSheetWhy | null,
  short: boolean,
): CountSheetWhy {
  return chosen ?? (short ? 'miscount' : 'found');
}
