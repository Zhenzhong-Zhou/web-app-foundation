import { type SQL, sql } from 'drizzle-orm';

import { ofKind } from './loans-only';
import { recordLots } from './record-lots';

/**
 * What open consignment records still have with their stores, per item
 * (ADR-099, amended, CS6a): rows `variant_id, consignment`, for the items
 * in `variants` with any, from the records' lots (recordLots), never from
 * the place. A store has one place for both kinds of record, so the place
 * cannot tell a loan's goods from a consignment record's; the records
 * can. onHandByUse reads it, the one place the part on consignment is
 * taken out of what sits at holders' places, so lent is the rest and the
 * two add up to the stock there, as the walk of every record holds it.
 */
export function onConsignmentByItem(
  organizationId: string,
  variants: SQL,
): SQL {
  const org = sql`${organizationId}::uuid`;
  // Open records alone, inside each arm: a closed record has nothing
  // with its store (R7), and a code's history grows with every one
  // (review 39).
  const open = sql`select r.id from lent_records r
    where r.organization_id = ${org}
      and ${ofKind('consignment')}
      and r.status = 'lent'`;
  return sql`
    select f.variant_id, sum(f.still) as consignment
    from (${recordLots(organizationId, undefined, variants, open)}) f
    where f.still <> 0
    group by f.variant_id
  `;
}
