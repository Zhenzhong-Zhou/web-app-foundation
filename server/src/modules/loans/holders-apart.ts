import { type SQL, sql } from 'drizzle-orm';

import { recordLots } from './record-lots';

/**
 * Where the stock at a holder's place and what its records say is still
 * with that holder differ (ADR-099, R1, E10), by place, item and lot: a
 * select of `location_id`, `variant_id`, `lot_id`, `said` and `there`,
 * none where the two figures agree, as they always should.
 *
 * What a record says is still with its holder is what left at Hand over
 * less what its standing take-backs brought back (recordLots), its
 * holder's place found by the record's holder. Read by the test that
 * walks every record and by the demo's read-back, which refuses a demo
 * where they drift.
 */
export function holdersApart(organizationId: string): SQL {
  const org = sql`${organizationId}::uuid`;
  return sql`
    select x.location_id, x.variant_id, x.lot_id,
      sum(x.said)::numeric(18, 4)::text as said,
      sum(x.there)::numeric(18, 4)::text as there
    from (
      select loc.id as location_id, f.variant_id, f.lot_id,
        f.still as said, 0::numeric as there
      from (${recordLots(organizationId)}) f
      join lent_records r
        on r.id = f.lent_record_id
        and r.organization_id = ${org}
      join locations loc
        on loc.organization_id = ${org}
        and loc.holder = case when r.partner_id is null
          then 'own_people' else 'partner' end
        and loc.partner_id is not distinct from r.partner_id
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
