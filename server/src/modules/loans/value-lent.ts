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
 * record's own lines', so the figure never drifts from the record's page.
 */
export async function valueLent(
  tx: Transaction,
  organizationId: string,
  records: SQL,
): Promise<LentRecordValue | null> {
  const base = await baseCurrency(tx, organizationId);
  if (base === null) return null;

  const org = sql`${organizationId}::uuid`;
  // The lent ones of the records given, read once; then recordLots once
  // over them, through its `records` bound, where it was read once for
  // each record (ADR-099, amended, R3; #920). Not at the head of the SQL:
  // the plan check keeps only a statement that opens with select or with
  // (`server/perf/capture.ts`).
  const {
    rows: [row],
  } = await tx.execute<{ amount: string; provisional: boolean }>(sql`
    with given as materialized (
      select r.id from lent_records r
      where r.organization_id = ${org}
        and r.status = 'lent'
        and r.id in (${records})
    ),
    held as materialized (
      select x.variant_id, x.lot_id, x.still
      from (${recordLots(
        organizationId,
        undefined,
        undefined,
        sql`select g.id from given g`,
      )}) x
      where x.still > 0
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
           -- A pool waiting for a cost, found by a hashed lookup: a join
           -- here was planned from row guesses, held's 10 for 731 read,
           -- as a loop over the open pools for each held row (#920).
           coalesce(bool_or(
             (p.variant_id, coalesce(p.lot_id, ${NO_LOT})) in (
               select op.variant_id, op.lot_key from open_pools op
             )
           ), false) as provisional
    from held h
    join valuation_pools p
      on p.organization_id = ${org}
      and p.variant_id = h.variant_id
      and coalesce(p.lot_id, ${NO_LOT}) = coalesce(h.lot_id, ${NO_LOT})
      and p.quantity > 0
  `);

  return {
    currency: base,
    amount: row.amount,
    provisional: row.provisional,
  };
}
