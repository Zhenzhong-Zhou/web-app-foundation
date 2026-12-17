import { BadRequestException, ConflictException } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';

import type { Transaction } from '../../database/database.module';
import {
  type LentRecordKind,
  type LentRecordStatus,
  stockMovements,
} from '../../database/schema';
import { t } from '../../i18n/translate';
import { ofKind } from './loans-only';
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
 * Refused for the shipment of a sale reported from a record (ADR-099,
 * amended, CS30a): Edit shipment details and the packing slip, its read
 * and its PDF, since nothing was sent, the goods being at the store, or
 * with the partner holding a loan. Void shipment, Take a return and the
 * draft invoice are as for any shipment.
 */
export async function assertSent(
  tx: Transaction,
  organizationId: string,
  shipmentId: string,
): Promise<void> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{ kind: LentRecordKind }>(sql`
    select r.kind
    from lent_record_sales s
    join lent_records r
      on r.id = s.lent_record_id
      and r.organization_id = ${org}
    where s.organization_id = ${org}
      and s.shipment_id = ${shipmentId}::uuid
  `);
  const reported = rows[0];
  if (reported) {
    throw new ConflictException(
      t(
        {
          id: 'orders.shipment.nothingSent',
          defaultMessage:
            'This sale was reported from {kind, select, loan {a lent record} other {a consignment record}}. Nothing was sent, so it has no carrier, tracking number or packing slip.',
        },
        { kind: reported.kind },
      ),
    );
  }
}

/**
 * Whether a shipment was a reported sale's (CS30a), for a read's select:
 * by the shipment's id, an outer column or a parameter.
 */
export function isReportedSale(organizationId: string, shipmentId: SQL): SQL {
  return sql`exists (
    select 1 from lent_record_sales s
    where s.organization_id = ${organizationId}::uuid
      and s.shipment_id = ${shipmentId}
  )`;
}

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
      and ${ofKind('consignment')}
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
      and ${ofKind('consignment')}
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
 * A movement that is the record `lentRecordId`'s own (ADR-099, amended,
 * CS28a), as a condition on the ledger's own columns, for its Movements
 * and their export: the moves naming the record, its hand-over,
 * take-backs, closes and each undo; each sale reported from it, moved out
 * of the holder's place, and that shipment's void, both naming the
 * shipment; and a return on such a sale back to the holder's place (CE6),
 * the only return that lands at one, as `recordLots` counts it. Each arm
 * an index condition of the movements' reference index, its ids read once
 * before the ledger, so a record's Movements never reads the ledger whole.
 * A sale's own All movements names its order, and is not this.
 */
export function recordsOwnMove(
  organizationId: string,
  lentRecordId: string,
): SQL {
  const org = sql`${organizationId}::uuid`;
  const record = sql`${lentRecordId}::uuid`;
  const type = stockMovements.referenceType;
  const id = stockMovements.referenceId;
  return sql`((${type} = 'lent_record' and ${id} = ${record})
    or (${type} = 'shipment' and ${id} = any(array(
      select s.shipment_id from lent_record_sales s
      where s.organization_id = ${org}
        and s.lent_record_id = ${record}
    )))
    or (${type} = 'order_return' and ${stockMovements.reason} = 'return'
      and ${id} = any(array(
        select r.id
        from lent_record_sales s
        join order_returns r
          on r.order_id = s.order_id
          and r.organization_id = ${org}
        join locations p
          on p.id = r.to_location_id
          and p.organization_id = ${org}
          and p.holder is not null
        where s.organization_id = ${org}
          and s.lent_record_id = ${record}
      ))))`;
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
