import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, ne, sql } from 'drizzle-orm';

import { SHIPMENT_VOIDED } from '../../common/movement-reasons';
import { recordContext } from '../../core/audit/audit-context';
import { isCheckViolation } from '../../database/errors';
import {
  invoices,
  orders,
  type OrderStatus,
  shipments,
  stockMovements,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { afterVoid, reportedFrom } from '../loans/reported-sales';
import { keepCodeFacts } from '../stock/code-facts';
import { StockService } from '../stock/stock.service';
import type { VoidShipmentDto } from './dto/void-shipment.dto';
import { loadOrder, lockOrderCodes } from './load-order';
import { assertMayGo, assertNothingMoved } from './order-lifecycle.service';

/**
 * A reported sale's order its void cancelled, and the record the sale was
 * reported from, for the order's own row (ADR-099, amended, CS12a); null
 * for every other void, whose order stays confirmed.
 */
export interface CancelledByVoid {
  lentRecordId: string;
}

/**
 * Voiding a shipment recorded before the box left (ADR-041, ADR-046).
 *
 * Its own service because voiding shares nothing with shipping but the
 * ledger and the order lookup: it reverses the shipment's own movements
 * rather than choosing lots, and answers to invoices and returns, which
 * shipping never checks.
 */
@Injectable()
export class ShipmentVoidsService {
  private readonly logger = new Logger(ShipmentVoidsService.name);

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly stock: StockService,
  ) {}

  /**
   * Undoes a shipment recorded before the box left (ADR-041).
   *
   * Nothing is deleted. Each `shipment` movement gets a matching `adjustment`
   * back into the bin it left, referencing the same shipment and carrying the
   * reason, so the ledger shows both what was recorded and its correction.
   * Stock shipped with no lot before its code's lot tracking started comes
   * back with no lot, as it left, then into the lot that took the code's
   * stock (ADR-094, Q3a; StockService.recordWithin's `fromBefore`), at
   * the cost it left at.
   * The lines' fulfilled quantities drop by the same amounts, which is also
   * what gives the order its holds back — they are computed from what is
   * outstanding (ADR-045). The shipment row is marked voided and kept.
   *
   * An adjustment rather than a new reason: it is exactly "a person saying the
   * system is wrong", and a new reason would widen a check constraint every
   * reader of the ledger would then have to learn.
   *
   * Refused once anything on it has come back. Goods that were returned did
   * leave, so the shipment is true, and voiding it would leave the order
   * saying more came back than went out.
   *
   * Refused while an invoice stands on the shipment; allowed on a closed
   * order, which it reopens (ADR-046).
   *
   * A sale a store reported from a consignment record (ADR-099, amended,
   * R5) is voided the same way: its goods go back to the store's place as
   * the record's own move (reported-sales.ts), the record's row locked
   * before the codes, as its own saves lock it; its Sold falls and a
   * record the report had closed reads On consignment again; its order is
   * cancelled (CS12a).
   */
  async void(
    orderId: string,
    shipmentId: string,
    input: VoidShipmentDto,
    actorId: string,
  ): Promise<CancelledByVoid | null> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const order = await loadOrder(tx, organizationId, orderId);
      // The consignment record a reported sale came from, locked before
      // the codes, as Report sold and Take back lock it; null for any
      // other shipment.
      const reported = await reportedFrom(tx, organizationId, shipmentId);
      // Every code on the order (ADR-095, 11a): what the shipment carried
      // comes back, and a closed order reopens, so each open line is still
      // needed again.
      const codes = await lockOrderCodes(tx, organizationId, orderId);

      /**
       * Locked, so two people voiding the same shipment at once cannot both
       * pass the check below and reverse it twice.
       */
      const [shipment] = await tx
        .select()
        .from(shipments)
        .where(
          and(
            eq(shipments.organizationId, organizationId),
            eq(shipments.orderId, orderId),
            eq(shipments.id, shipmentId),
          ),
        )
        .for('update');

      if (!shipment) {
        throw new NotFoundException(
          t({
            id: 'orders.suchShipmentOrder',
            defaultMessage: 'No such shipment on this order',
          }),
        );
      }

      /**
       * Refused while an invoice stands on it (ADR-046, amending ADR-041).
       * Read after the shipment's lock: drafting an invoice holds a share
       * lock on the shipment, so this waits for it and then sees it. A draft
       * is deleted first and an issued invoice voided first, so what is
       * billed and what left never disagree.
       */
      const [standing] = await tx
        .select({ number: invoices.number })
        .from(invoices)
        .where(
          and(
            eq(invoices.organizationId, organizationId),
            eq(invoices.shipmentId, shipmentId),
            ne(invoices.status, 'voided'),
          ),
        );

      if (standing) {
        throw new ConflictException(
          standing.number
            ? t(
                {
                  id: 'orders.void.billed',
                  defaultMessage:
                    'This shipment is billed on {number} — void the invoice first',
                },
                { number: standing.number },
              )
            : t({
                id: 'orders.void.draftInvoice',
                defaultMessage:
                  'This shipment has a draft invoice — delete it first',
              }),
        );
      }

      /**
       * Confirmed or closed. A closed order is reopened below: it was closed
       * on the understanding that its goods had left, and they had not.
       */
      if (order.status !== 'confirmed' && order.status !== 'fulfilled') {
        throw new ConflictException(
          t(
            {
              id: 'orders.statusOrderShipmentsVoid',
              defaultMessage: 'A {status} order has no shipments to void',
            },
            { status: order.status },
          ),
        );
      }

      if (shipment.voidedAt) {
        throw new ConflictException(
          t({
            id: 'orders.shipmentVoided',
            defaultMessage: 'That shipment has already been voided',
          }),
        );
      }

      /**
       * Per lot, for what this shipment carried: everything returned on the
       * order must still be covered by what its other standing shipments
       * sent. Untracked items have no lot to compare, and are held to the
       * same rule by order_lines_returned_within_fulfilled_check below.
       */
      const [returned] = (
        await tx.execute(sql`
          with carried as (
            select distinct variant_id, lot_id, sku
            from stock_movements
            where organization_id = ${organizationId}::uuid
              and reference_type = 'shipment'
              and reference_id = ${shipmentId}::uuid
              and reason = 'shipment'
              and lot_id is not null
          ),
          still_shipped as (
            select variant_id, lot_id, sum(quantity) as quantity
            from stock_movements
            where organization_id = ${organizationId}::uuid
              and reason = 'shipment'
              and reference_type = 'shipment'
              and reference_id in (
                select id from shipments
                where organization_id = ${organizationId}::uuid
                  and order_id = ${orderId}::uuid
                  and id <> ${shipmentId}::uuid
                  and voided_at is null
              )
            group by variant_id, lot_id
          ),
          came_back as (
            select variant_id, lot_id, sum(quantity) as quantity
            from stock_movements
            where organization_id = ${organizationId}::uuid
              and reason = 'return'
              and reference_type = 'order_return'
              and reference_id in (
                select id from order_returns
                where organization_id = ${organizationId}::uuid
                  and order_id = ${orderId}::uuid
              )
            group by variant_id, lot_id
          )
          select c.sku, l.code
          from carried c
          join came_back r using (variant_id, lot_id)
          left join still_shipped o using (variant_id, lot_id)
          join lots l on l.id = c.lot_id
          where r.quantity > coalesce(o.quantity, 0)
          limit 1
        `)
      ).rows as { sku: string; code: string }[];

      if (returned) {
        throw new ConflictException(
          t(
            {
              id: 'orders.skuLotCodeShipment',
              defaultMessage:
                '{sku} lot {code} from this shipment has already been returned — it did leave, so the shipment cannot be voided',
            },
            { sku: returned.sku, code: returned.code },
          ),
        );
      }

      /**
       * In variant order, the rule ship follows, so a void and a shipment
       * touching the same products cannot take their locks in opposite
       * orders and deadlock.
       */
      const moved = await tx
        .select()
        .from(stockMovements)
        .where(
          and(
            eq(stockMovements.organizationId, organizationId),
            eq(stockMovements.referenceType, 'shipment'),
            eq(stockMovements.referenceId, shipmentId),
            eq(stockMovements.reason, 'shipment'),
          ),
        )
        .orderBy(asc(stockMovements.variantId), asc(stockMovements.id));

      for (const movement of moved) {
        await this.stock.recordWithin(
          tx,
          organizationId,
          {
            variantId: movement.variantId,
            lotId: movement.lotId,
            // Shipped with no lot before the code's lot tracking started,
            // it comes back so, then into the lot (ADR-094, Q3a).
            fromBefore: movement.lotId === null,
            toLocationId: movement.fromLocationId ?? shipment.fromLocationId,
            quantity: movement.quantity,
            reason: 'adjustment',
            reasonDetail: SHIPMENT_VOIDED,
            referenceType: 'shipment',
            referenceId: shipmentId,
            note: input.reason,
            // Back to the store's place, a reported sale's alone.
            byRecord: reported !== null,
          },
          actorId,
        );
      }

      try {
        // Summed in SQL per item, never in JS (ADR-025). An order has one
        // line per variant, so the variant finds the line.
        await tx.execute(sql`
          update order_lines ol
          set quantity_fulfilled = ol.quantity_fulfilled - s.quantity
          from (
            select variant_id, sum(quantity) as quantity
            from stock_movements
            where organization_id = ${organizationId}::uuid
              and reference_type = 'shipment'
              and reference_id = ${shipmentId}::uuid
              and reason = 'shipment'
            group by variant_id
          ) s
          where ol.organization_id = ${organizationId}::uuid
            and ol.order_id = ${orderId}::uuid
            and ol.variant_id = s.variant_id
        `);
      } catch (error) {
        if (
          isCheckViolation(error, 'order_lines_returned_within_fulfilled_check')
        ) {
          throw new ConflictException(
            t({
              id: 'orders.partShipmentReturnedDid',
              defaultMessage:
                'Part of this shipment has already been returned — it did leave, so the shipment cannot be voided',
            }),
          );
        }
        throw error;
      }

      await tx
        .update(shipments)
        .set({
          voidedAt: new Date(),
          voidedBy: actorId,
          voidReason: input.reason,
        })
        .where(eq(shipments.id, shipmentId));

      if (reported) await afterVoid(tx, organizationId, reported);

      /**
       * Part of the same transaction as the void. Its goods back, the order
       * is confirmed, a closed one reopened, to ship again. A reported
       * sale's is then cancelled (ADR-099, amended, CS12a): the store's
       * report is undone, so the sale never happened, and left confirmed
       * it would hold the goods and wait to ship them from a shelf of ours.
       * By the order's own rule, from confirmed, nothing moved against it;
       * cancelled stays terminal, and its number used.
       */
      let status: OrderStatus = 'confirmed';
      if (reported) {
        assertMayGo(status, 'cancelled');
        await assertNothingMoved(tx, organizationId, orderId);
        status = 'cancelled';
      }
      const reopened = order.status === 'fulfilled' && status === 'confirmed';

      if (status !== order.status) {
        await tx
          .update(orders)
          .set({ status })
          .where(
            and(
              eq(orders.organizationId, organizationId),
              eq(orders.id, orderId),
            ),
          );
      }

      await keepCodeFacts(tx, organizationId, codes);

      // What was put back, for History, as a list its reader's language
      // joins. The reason stays on the shipment row rather than in the audit
      // payload: free text is kept out of a two-year table (ADR-018).
      recordContext({
        items: moved.map((movement) => `${movement.sku} ${movement.quantity}`),
        ...(reopened ? { reopened: true } : {}),
        // A reported sale's void names the record it was reported from
        // (ADR-099, amended, CS9a).
        ...(reported ? { lentRecordId: reported.id } : {}),
      });

      this.logger.log(`Order ${orderId} shipment ${shipmentId} voided`);

      return reported ? { lentRecordId: reported.id } : null;
    });
  }
}
