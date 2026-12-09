import { type SQL, sql } from 'drizzle-orm';

/**
 * Where the stock at a holder's place and what its records say is still
 * with that holder differ (ADR-099, R1, E10), by place, item and lot: a
 * select of `location_id`, `variant_id`, `lot_id`, `said` and `there`,
 * none where the two figures agree, as they always should.
 *
 * What a record says is still with its holder is what left at Hand over
 * (lent_record_lots), its holder's place found by the record's holder.
 * Read by the test that walks every record and by the demo's read-back,
 * which refuses a demo where they drift.
 */
export function holdersApart(organizationId: string): SQL {
  const org = sql`${organizationId}::uuid`;
  return sql`
    select x.location_id, x.variant_id, x.lot_id,
      sum(x.said)::numeric(18, 4)::text as said,
      sum(x.there)::numeric(18, 4)::text as there
    from (
      select loc.id as location_id, l.variant_id, rl.lot_id,
        rl.quantity as said, 0::numeric as there
      from lent_record_lots rl
      join lent_record_lines l
        on l.id = rl.lent_record_line_id
        and l.organization_id = ${org}
      join lent_records r
        on r.id = l.lent_record_id
        and r.organization_id = ${org}
      join locations loc
        on loc.organization_id = ${org}
        and loc.holder = case when r.partner_id is null
          then 'own_people' else 'partner' end
        and loc.partner_id is not distinct from r.partner_id
      where rl.organization_id = ${org}
      union all
      select sl.location_id, sl.variant_id, sl.lot_id,
        0::numeric as said, sl.quantity as there
      from stock_levels sl
      join locations loc
        on loc.id = sl.location_id
        and loc.organization_id = ${org}
        and loc.holder is not null
      where sl.organization_id = ${org}
    ) x
    group by x.location_id, x.variant_id, x.lot_id
    having sum(x.said) <> sum(x.there)
  `;
}
