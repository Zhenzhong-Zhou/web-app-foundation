import { type SQL, sql } from 'drizzle-orm';

import type { Transaction } from '../../database/database.module';
import { NO_LOT, openNeedsCost } from '../costs/open-needs-cost';
import { baseCurrency } from '../stock/rates';
import { placesOf } from '../supplier-returns/credit-expected';
import type { LentRecordValue } from './dto/lent-record-response.dto';
import { recordLots } from './record-lots';

/**
 * The value lent, at cost (ADR-099, R14, E9): what is still with the
 * holders of the lent records given, each lot at its pool's cost now, as
 * Stock value counts the same units at the holder's place (ADR-048: value
 * is kept by item or lot, never by place). A record to hand over, closed
 * or cancelled has nothing with a holder, so adds nothing. Provisional
 * while any of those pools waits for a cost, by the one definition Stock
 * value reads (openNeedsCost). Summed, then rounded once to the base
 * currency's places, in SQL (ADR-025); null until the organization has a
 * base currency.
 *
 * `records` is a select of lent records' ids: the one a page reads, or
 * every record a list's filters keep. Still with them is recordLots', each
 * record's own read, so the figure never drifts from the record's lines.
 */
export async function valueLent(
  tx: Transaction,
  organizationId: string,
  records: SQL,
): Promise<LentRecordValue | null> {
  const base = await baseCurrency(tx, organizationId);
  if (base === null) return null;

  const org = sql`${organizationId}::uuid`;
  const {
    rows: [row],
  } = await tx.execute<{ amount: string; provisional: boolean }>(sql`
    with held as materialized (
      select x.variant_id, x.lot_id, x.still
      from lent_records r
      cross join lateral (${recordLots(organizationId, sql`r.id`)}) x
      where r.organization_id = ${org}
        and r.status = 'lent'
        and r.id in (${records})
        and x.still > 0
    ),
    open as materialized (
      ${openNeedsCost(organizationId, sql`(select h.variant_id from held h)`)}
    ),
    open_pools as (
      select distinct o.variant_id, coalesce(o.lot_id, ${NO_LOT}) as lot_key
      from open o
    )
    select round(
             coalesce(sum(h.still * p.value / p.quantity), 0),
             ${placesOf(sql`${base}::text`)}
           )::text as amount,
           coalesce(bool_or(op.variant_id is not null), false) as provisional
    from held h
    join valuation_pools p
      on p.organization_id = ${org}
      and p.variant_id = h.variant_id
      and coalesce(p.lot_id, ${NO_LOT}) = coalesce(h.lot_id, ${NO_LOT})
      and p.quantity > 0
    left join open_pools op
      on op.variant_id = p.variant_id
      and op.lot_key = coalesce(p.lot_id, ${NO_LOT})
  `);

  return {
    currency: base,
    amount: row.amount,
    provisional: row.provisional,
  };
}
