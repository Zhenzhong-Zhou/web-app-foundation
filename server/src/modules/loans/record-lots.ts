import { type SQL, sql } from 'drizzle-orm';

import { TRACKING_STARTED } from '../stock/start-lot';

/**
 * Each lot on each line of a lent record, with how many left at Hand over,
 * how many are back, how many are closed, how many a store reported sold,
 * and how many are still with the holder (ADR-099, R4, R5; amended, R4):
 * a select of `lent_record_id`, `line_id`, `variant_id`, `lot_id`,
 * `lent`, `back`, `closed`, `sold` and `still`, numerics, one row for
 * each lot of each line that left, the lot null for an item without lots.
 *
 * Lent is what left (lent_record_lots); back is what the take-backs still
 * standing brought back, closed what the closes still standing took, an
 * undone one left out of each; sold is what Report sold's shipments took,
 * a voided shipment's left out (R5), less what a customer return on such
 * a sale brought back to the store's place (CE6): the only return that
 * lands at a holder's place, by the record (`storeOfReturn`), each line
 * found by its item, which a record holds once; none on a loan. Still with them
 * is lent less back less closed less sold, worked out here and never
 * kept. Every record of the
 * organization, or the one named, by its id or a column a query reads it
 * from, or those `records` selects, the way to read many; and of every
 * item, or only the lines of the items in `variants`,
 * a parenthesised list or subquery of ids, inside each arm, never after
 * the grouping, so a save's last statement reads its codes' lines alone
 * (onConsignmentByItem; #874). The record's page, Take back, Close,
 * Report sold, the record closing at none, the walk over every holder's
 * place, the lists' pages and the value lent read this one figure.
 */
export function recordLots(
  organizationId: string,
  lentRecordId?: string | SQL,
  variants?: SQL,
  /**
   * Those records alone, a select of their ids, in every arm: the way to
   * read many records, once for them all. A list's page reads its rows'
   * records (#920), valueLent the lent ones of the records given, and
   * onConsignmentByItem the open consignment records, so a code's closed
   * and cancelled records and its loans are not read at all (review 39).
   */
  records?: SQL,
): SQL {
  const org = sql`${organizationId}::uuid`;
  // One record's read names it by its id, or by the column a query reads
  // it from, its outer row's `r.id`, so no arm names a table `r`, or the
  // filter binds to it instead (review 1). Many records go through
  // `records`, not an outer row read once each (#920).
  const one = sql`${
    lentRecordId ? sql`and l.lent_record_id = ${lentRecordId}::uuid` : sql``
  } ${variants ? sql`and l.variant_id in ${variants}` : sql``} ${
    records ? sql`and l.lent_record_id in (${records})` : sql``
  }`;
  // What left, bounded to some items: their lines by
  // lent_record_lines_org_variant_idx, then each line's lots by
  // lent_record_lots_line_idx. `offset 0` keeps the planner from
  // flattening the lateral read into a hash join over every lot of the
  // organization, which it plans when it cannot tell how few items a
  // subquery names (Stock by code's codes not yet kept; ADR-099 amended,
  // CS20a). Unbounded, every lot of the organization's is read at once.
  const lent = variants
    ? sql`lent_record_lines l
      cross join lateral (
        select rl.lent_record_line_id, rl.lot_id, rl.quantity
        from lent_record_lots rl
        where rl.lent_record_line_id = l.id
          and rl.organization_id = ${org}
        offset 0
      ) rl
      where l.organization_id = ${org}`
    : sql`lent_record_lots rl
      join lent_record_lines l
        on l.id = rl.lent_record_line_id
        and l.organization_id = ${org}
      where rl.organization_id = ${org}`;
  return sql`
    select x.lent_record_id, x.line_id, x.variant_id, x.lot_id,
      sum(x.lent) as lent, sum(x.back) as back, sum(x.closed) as closed,
      sum(x.sold) as sold,
      sum(x.lent) - sum(x.back) - sum(x.closed) - sum(x.sold) as still
    from (
      select l.lent_record_id, rl.lent_record_line_id as line_id,
        l.variant_id, rl.lot_id, rl.quantity as lent, 0::numeric as back,
        0::numeric as closed, 0::numeric as sold
      from ${lent}
        ${one}
      union all
      select l.lent_record_id, tl.lent_record_line_id as line_id,
        l.variant_id, tl.lot_id, 0::numeric as lent, tl.quantity as back,
        0::numeric as closed, 0::numeric as sold
      from lent_record_take_back_lots tl
      join lent_record_take_backs tb
        on tb.id = tl.take_back_id
        and tb.organization_id = ${org}
        and tb.undone_at is null
      join lent_record_lines l
        on l.id = tl.lent_record_line_id
        and l.organization_id = ${org}
      where tl.organization_id = ${org}
        ${one}
      union all
      select l.lent_record_id, cl.lent_record_line_id as line_id,
        l.variant_id, cl.lot_id, 0::numeric as lent, 0::numeric as back,
        cl.quantity as closed, 0::numeric as sold
      from lent_record_close_lots cl
      join lent_record_closes c
        on c.id = cl.close_id
        and c.organization_id = ${org}
        and c.undone_at is null
      join lent_record_lines l
        on l.id = cl.lent_record_line_id
        and l.organization_id = ${org}
      where cl.organization_id = ${org}
        ${one}
      union all
      select l.lent_record_id, sl.lent_record_line_id as line_id,
        l.variant_id, sl.lot_id, 0::numeric as lent, 0::numeric as back,
        0::numeric as closed, sl.quantity as sold
      from lent_record_sale_lots sl
      join lent_record_sales s
        on s.id = sl.sale_id
        and s.organization_id = ${org}
      join shipments sh
        on sh.id = s.shipment_id
        and sh.organization_id = ${org}
        and sh.voided_at is null
      join lent_record_lines l
        on l.id = sl.lent_record_line_id
        and l.organization_id = ${org}
      where sl.organization_id = ${org}
        ${one}
      union all
      -- Back with no lot, before the item's lot tracking started: in its
      -- start lot now, as the store's place and the record's lots are
      -- (lentGoodsIntoLot), since the ledger's row stays as it was.
      select l.lent_record_id, l.id as line_id, l.variant_id,
        coalesce(sm.lot_id, (
          select st.id from lots st
          where st.organization_id = ${org}
            and st.variant_id = sm.variant_id
            and st.note = ${TRACKING_STARTED}
        )) as lot_id,
        0::numeric as lent, 0::numeric as back, 0::numeric as closed,
        -sm.quantity as sold
      from lent_record_sales s
      join lent_record_lines l
        on l.lent_record_id = s.lent_record_id
        and l.organization_id = ${org}
      join order_returns ret
        on ret.order_id = s.order_id
        and ret.organization_id = ${org}
      join locations rp
        on rp.id = ret.to_location_id
        and rp.organization_id = ${org}
        and rp.holder is not null
      join stock_movements sm
        on sm.organization_id = ${org}
        and sm.reference_type = 'order_return'
        and sm.reference_id = ret.id
        and sm.reason = 'return'
        and sm.variant_id = l.variant_id
      where s.organization_id = ${org}
        ${one}
    ) x
    group by x.lent_record_id, x.line_id, x.variant_id, x.lot_id
  `;
}
