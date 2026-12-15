import { sql } from 'drizzle-orm';

import { readableQuantity } from '../../common/readable-quantity';
import { AUDIT_ACTIONS } from '../../core/audit/audit-actions';
import type { FieldValues } from '../../core/audit/audit-context';
import type { Transaction } from '../../database/database.module';
import { auditLog } from '../../database/schema';
import { recordLots } from './record-lots';

/**
 * Start tracking lots for an item lent with no lot (ADR-099, S2a), in the
 * start's own transaction, under its code's lock, after it has put the
 * stock at every place, a holder's among them, into the start lot.
 *
 * The lot is written onto what each record handed over says left with no
 * lot of the code, onto what its take-backs say is back, onto what its
 * closes say will not come back, and onto what a store reported sold
 * (ADR-099, amended), so each lot's figures on the record
 * still add up and Take back, Close, their undos and the walk over every
 * holder's place read that lot, as the stock now is. A record handed over
 * and closed takes it too, since its last take-back, or a close, may be
 * undone; a close undone after this comes back into the lot (R5). Each record that still has some of it with the holder
 * gains a line in its History, in the words of v3's third board: the lot,
 * and how many are still with them.
 *
 * Takes no record's lock: Take back takes the record's, then the code's,
 * so it waits for the start here, or the start for it, and reads the lot
 * either way.
 */
export async function lentGoodsIntoLot(
  tx: Transaction,
  organizationId: string,
  variantId: string,
  lot: { id: string; code: string },
  actorId: string,
): Promise<void> {
  const org = sql`${organizationId}::uuid`;
  const { rows: changed } = await tx.execute<{ lent_record_id: string }>(sql`
    with handed_over as (
      update lent_record_lots rl
      set lot_id = ${lot.id}::uuid
      from lent_record_lines l
      join lent_records r
        on r.id = l.lent_record_id
        and r.organization_id = ${org}
        and r.status in ('lent', 'closed')
      where rl.organization_id = ${org}
        and rl.lot_id is null
        and l.id = rl.lent_record_line_id
        and l.organization_id = ${org}
        and l.variant_id = ${variantId}::uuid
      returning l.lent_record_id
    ),
    back as (
      update lent_record_take_back_lots tl
      set lot_id = ${lot.id}::uuid
      from lent_record_lines l
      join lent_records r
        on r.id = l.lent_record_id
        and r.organization_id = ${org}
        and r.status in ('lent', 'closed')
      where tl.organization_id = ${org}
        and tl.lot_id is null
        and l.id = tl.lent_record_line_id
        and l.organization_id = ${org}
        and l.variant_id = ${variantId}::uuid
      returning l.lent_record_id
    ),
    closed as (
      update lent_record_close_lots cl
      set lot_id = ${lot.id}::uuid
      from lent_record_lines l
      join lent_records r
        on r.id = l.lent_record_id
        and r.organization_id = ${org}
        and r.status in ('lent', 'closed')
      where cl.organization_id = ${org}
        and cl.lot_id is null
        and l.id = cl.lent_record_line_id
        and l.organization_id = ${org}
        and l.variant_id = ${variantId}::uuid
      returning l.lent_record_id
    ),
    sold as (
      update lent_record_sale_lots sl
      set lot_id = ${lot.id}::uuid
      from lent_record_lines l
      join lent_records r
        on r.id = l.lent_record_id
        and r.organization_id = ${org}
        and r.status in ('lent', 'closed')
      where sl.organization_id = ${org}
        and sl.lot_id is null
        and l.id = sl.lent_record_line_id
        and l.organization_id = ${org}
        and l.variant_id = ${variantId}::uuid
      returning l.lent_record_id
    )
    select lent_record_id from handed_over
    union
    select lent_record_id from back
    union
    select lent_record_id from closed
    union
    select lent_record_id from sold
    -- The records in the order they were raised, so their History lines
    -- are too (UUIDv7, ADR-010).
    order by lent_record_id
  `);

  for (const { lent_record_id: lentRecordId } of changed) {
    const { rows } = await tx.execute<{
      number: string;
      sku: string;
      still: string;
    }>(sql`
      select r.number, l.sku, sum(f.still)::numeric(18, 4)::text as still
      from (${recordLots(organizationId, lentRecordId)}) f
      join lent_record_lines l
        on l.id = f.line_id
        and l.organization_id = ${org}
      join lent_records r
        on r.id = f.lent_record_id
        and r.organization_id = ${org}
      where f.variant_id = ${variantId}::uuid
      group by r.number, l.sku
      having sum(f.still) > 0
    `);
    const [record] = rows;
    if (!record) continue;

    // Here, not by @Audited: the route's own entry is the item's; this is
    // the record's, in the same transaction as the lot it names.
    const payload: FieldValues = {
      sku: record.sku,
      stillWithThem: readableQuantity(record.still),
      lotId: { id: lot.id, label: lot.code },
    };
    await tx.insert(auditLog).values({
      organizationId,
      actorId,
      action: AUDIT_ACTIONS.LENT_RECORD_LOTS_STARTED,
      resourceType: 'lent_record',
      resourceId: lentRecordId,
      resourceLabel: record.number,
      payload,
    });
  }
}
