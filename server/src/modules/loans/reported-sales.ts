import { sql } from 'drizzle-orm';

import type { Transaction } from '../../database/database.module';
import type { LentRecordStatus } from '../../database/schema';
import { setStatus } from './record-piles';

/**
 * The one exception a reported sale makes to the guard on a holder's place
 * (ADR-099, amended, R4, R5), said here and read by Report sold and by Void
 * shipment alone:
 *
 * - Report sold's shipment leaves from the record's own place and lots,
 *   never from a place a request names, as `byRecord` moves: the stock
 *   module's refusal of a holder's place and its "not for sending" rule
 *   both let a record's own move through, and Ship's pick of available
 *   places is never asked, since the lots are the record's
 *   (`ReportSoldService`).
 * - Its void puts each lot back where it left, the store's place, as
 *   `byRecord` too, the record's row locked first; every other void,
 *   Ship, Ship's preview and every route that takes a place still refuse
 *   such a place.
 */

/** A consignment record a shipment's sale was reported from, locked. */
export type ReportedFrom = {
  id: string;
  status: LentRecordStatus;
};

/**
 * The record a shipment's sale was reported from, its row locked (E7);
 * null for every other shipment, whose void reads no record.
 */
export async function reportedFrom(
  tx: Transaction,
  organizationId: string,
  shipmentId: string,
): Promise<ReportedFrom | null> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<ReportedFrom>(sql`
    select r.id, r.status
    from lent_record_sales s
    join lent_records r
      on r.id = s.lent_record_id
      and r.organization_id = ${org}
    where s.organization_id = ${org}
      and s.shipment_id = ${shipmentId}::uuid
    for update of r
  `);
  return rows[0] ?? null;
}

/**
 * After a reported sale's void (R5): its goods are with the store again,
 * so a record the report had closed reads On consignment again.
 */
export async function afterVoid(
  tx: Transaction,
  organizationId: string,
  record: ReportedFrom,
): Promise<void> {
  if (record.status === 'closed') {
    await setStatus(tx, organizationId, record.id, 'lent');
  }
}
