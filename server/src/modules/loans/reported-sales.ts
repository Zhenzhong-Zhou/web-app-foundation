import { BadRequestException, ConflictException } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';

import type { Transaction } from '../../database/database.module';
import type { LentRecordStatus } from '../../database/schema';
import { t } from '../../i18n/translate';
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
 * - A customer return on it may land at the store's place while the
 *   record is open (CE6, CE13), as `byRecord` too: the return names the
 *   record, never the place, which `toLocationId` still refuses
 *   (`ReturnsService`), and `recordLots` counts what came back there as
 *   sold no more.
 */

/**
 * The record a shipment's sale was reported from, locked: a consignment
 * record, or a loan a partner holds (CQ6a).
 */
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
 * Where a return on the sale `orderId` names may go back to (CE6, CE13):
 * the consignment record it was reported from, while that record is open,
 * with its number and its store's name; null for any other sale, a loan's
 * among them (CQ6a), and once the record is closed or cancelled, when the
 * goods come back to a shelf of ours. A subquery for a read's select, read
 * from `ReturnToStore`'s fields.
 */
export function returnToStoreOf(organizationId: string, orderId: SQL): SQL {
  const org = sql`${organizationId}::uuid`;
  return sql`(
    select json_build_object(
      'lentRecordId', r.id, 'number', r.number, 'storeName', p.name
    )
    from lent_record_sales s
    join lent_records r
      on r.id = s.lent_record_id
      and r.organization_id = ${org}
      and r.kind = 'consignment'
      and r.status = 'lent'
    join partners p
      on p.id = r.partner_id
      and p.organization_id = ${org}
    where s.organization_id = ${org}
      and s.order_id = ${orderId}
  )`;
}

/**
 * The record a return names, for goods sent back to its store's place
 * (CE6), its row locked before the codes, as a void locks it (E7); and the
 * partner whose place that is. Refused unless the record is the one the
 * sale `orderId` was reported from, a consignment record, and still open:
 * a closed record is not opened again by a return, whose goods then land
 * on a shelf of ours (CE13), as a loan's always do (CQ6a).
 */
export async function storeOfReturn(
  tx: Transaction,
  organizationId: string,
  orderId: string,
  lentRecordId: string,
): Promise<{ id: string; partnerId: string }> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    id: string;
    number: string;
    status: LentRecordStatus;
    partner_id: string;
  }>(sql`
    select r.id, r.number, r.status, r.partner_id
    from lent_record_sales s
    join lent_records r
      on r.id = s.lent_record_id
      and r.organization_id = ${org}
      and r.kind = 'consignment'
    where s.organization_id = ${org}
      and s.order_id = ${orderId}::uuid
      and s.lent_record_id = ${lentRecordId}::uuid
    for update of r
  `);
  const record = rows[0];
  if (!record) {
    throw new BadRequestException(
      t({
        id: 'orders.return.notReportedFrom',
        defaultMessage:
          'This sale was not reported from that consignment record. Choose a place of ours to put the goods in.',
      }),
    );
  }
  if (record.status !== 'lent') {
    throw new ConflictException(
      t(
        {
          id: 'orders.return.recordClosed',
          defaultMessage:
            '{number} is closed, so goods sent back on this sale come back to us. Choose a place of ours to put them in.',
        },
        { number: record.number },
      ),
    );
  }
  return { id: record.id, partnerId: record.partner_id };
}

/**
 * After a reported sale's void (R5): its goods are with the store again,
 * or with the partner a loan's are, so a record the report had closed
 * reads On consignment, or Lent, again.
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
