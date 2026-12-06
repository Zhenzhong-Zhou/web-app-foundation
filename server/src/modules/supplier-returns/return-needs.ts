import { type SQL, sql } from 'drizzle-orm';

/** An id as SQL, cast to uuid: the module's queries' one spelling. */
export const uuid = (id: string): SQL => sql`${id}::uuid`;

/**
 * What returns send back, need by need (ADR-098, R3): each untracked line
 * whole and each lot of a tracked one, with its line, item, code, purchase
 * line, answer wanted, lot and quantity. Of the returns `returns` names, a
 * subquery of their ids; aliased `srl`, `lo` and `l` inside, so a caller
 * names its own tables as it likes. Ship back's needs and what an open
 * return could still lose to a sale both read it.
 */
export function needSql(org: SQL, returns: SQL): SQL {
  return sql`
    select srl.id as line_id, srl.supplier_return_id, srl.variant_id,
      srl.sku, srl.order_line_id, srl.answer_wanted, lo.lot_id,
      l.code as lot_code, coalesce(lo.quantity, srl.quantity) as quantity
    from supplier_return_lines srl
    left join supplier_return_lots lo
      on lo.supplier_return_line_id = srl.id
      and lo.organization_id = ${org}
    left join lots l
      on l.id = lo.lot_id
      and l.organization_id = ${org}
    where srl.organization_id = ${org}
      and srl.supplier_return_id in (${returns})
  `;
}

/**
 * On hand of an item, or of one of its lots, every place together, usable
 * or not: a scalar, `numeric(18, 4)`. What a return with no purchase is
 * held to, what Ship back says is short, and what the raise dialog shows
 * of a lot (ADR-098, R2, R3). `lotId` null for an item without lots.
 */
export function onHandOf(org: SQL, variantId: SQL, lotId: SQL): SQL {
  return sql`(
    select coalesce(sum(sl.quantity), 0)::numeric(18, 4)
    from stock_levels sl
    where sl.organization_id = ${org}
      and sl.variant_id = ${variantId}
      and sl.lot_id is not distinct from ${lotId}
  )`;
}
