import { type SQL, sql } from 'drizzle-orm';

/**
 * Each lot on each line of a lent record, with how many left at Hand over,
 * how many are back, how many are closed, and how many are still with the
 * holder (ADR-099, R4, R5): a select of `lent_record_id`, `line_id`,
 * `variant_id`, `lot_id`, `lent`, `back`, `closed` and `still`, numerics,
 * one row for each lot of each line that left, the lot null for an item
 * without lots.
 *
 * Lent is what left (lent_record_lots); back is what the take-backs still
 * standing brought back, closed what the closes still standing took, an
 * undone one left out of each; still with them is lent less back less
 * closed, worked out here and never kept. Every record of the
 * organization, or the one named, by its id or a column a query reads it
 * from. The record's page, Take back, Close,
 * the record closing at none, and the walk over every holder's place read
 * this one figure.
 */
export function recordLots(
  organizationId: string,
  lentRecordId?: string | SQL,
): SQL {
  const org = sql`${organizationId}::uuid`;
  const one = lentRecordId
    ? sql`and l.lent_record_id = ${lentRecordId}::uuid`
    : sql``;
  return sql`
    select x.lent_record_id, x.line_id, x.variant_id, x.lot_id,
      sum(x.lent) as lent, sum(x.back) as back, sum(x.closed) as closed,
      sum(x.lent) - sum(x.back) - sum(x.closed) as still
    from (
      select l.lent_record_id, rl.lent_record_line_id as line_id,
        l.variant_id, rl.lot_id, rl.quantity as lent, 0::numeric as back,
        0::numeric as closed
      from lent_record_lots rl
      join lent_record_lines l
        on l.id = rl.lent_record_line_id
        and l.organization_id = ${org}
      where rl.organization_id = ${org}
        ${one}
      union all
      select l.lent_record_id, tl.lent_record_line_id as line_id,
        l.variant_id, tl.lot_id, 0::numeric as lent, tl.quantity as back,
        0::numeric as closed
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
        cl.quantity as closed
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
    ) x
    group by x.lent_record_id, x.line_id, x.variant_id, x.lot_id
  `;
}
