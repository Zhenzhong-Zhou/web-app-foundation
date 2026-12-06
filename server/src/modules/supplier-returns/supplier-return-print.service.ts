import { Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, gt } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import {
  partnerAddress,
  type PrintedAddress,
  type PrintedSite,
  type Seller,
  sellerOf,
  siteOf,
} from '../../core/documents/parties';
import { documentLanguages } from '../../core/organizations/document-languages';
import {
  lots,
  orders,
  partners,
  productVariants,
  stockMovements,
  type SupplierReturnAnswer,
  supplierReturnLines,
  supplierReturnLots,
  type SupplierReturnReason,
  supplierReturns,
  type SupplierReturnStatus,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { namedLines } from '../invoices/line-names';
import { onlySite, siteAbove } from '../locations/sites';
import type { Tx } from '../stock/stock.service';
import { NO_SUCH_RETURN } from './lock-open';

/**
 * One row of the paper: an item, or one of its lots, going back. A
 * tracked line prints a row for each of its lots, an untracked one a row
 * with no lot.
 */
export interface SupplierReturnPrintLine {
  sku: string;
  description: string;
  secondDescription: string | null;
  unitOfMeasure: string;
  reason: SupplierReturnReason;
  /** What the line asks of the supplier: Credit, Replace or Nothing. */
  answerWanted: SupplierReturnAnswer;
  /** Null for an item that moves without lots. */
  lotCode: string | null;
  /** The supplier's own lot, where the code was made here (ADR-094). */
  supplierLot: string | null;
  /** A calendar day (ADR-052); null where the lot has none. */
  expiresAt: string | null;
  quantity: string;
}

/**
 * A supplier return as its paper draws it (ADR-098, R7), read as it stands
 * today. No price, no amount: the paper travels with the goods, and
 * whoever may see the return may print it.
 */
export interface SupplierReturnPrint {
  number: string;
  status: SupplierReturnStatus;
  createdAt: Date;
  /** The supplier's own number for it, their RMA, once they gave one. */
  supplierReturnNumber: string | null;
  /** The purchase it goes back against; null for a return with none. */
  orderNumber: string | null;
  /** The supplier's reference for that purchase, when they gave one. */
  reference: string | null;
  note: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  /** The name typed at Ship back, printed in the signing block. */
  collectedBy: string | null;
  language: Locale;
  secondLanguage: Locale | null;
  seller: Seller;
  /**
   * The site the goods leave from, at its address; null prints the
   * registered address alone.
   */
  shipFrom: PrintedSite | null;
  supplierName: string;
  supplierAddress: PrintedAddress | null;
  lines: SupplierReturnPrintLine[];
}

/**
 * Reads a supplier return for its paper (ADR-098, R7): both numbers, the
 * purchase and its reference, where the goods leave from and where they
 * go, each item and lot with its reason, and the ship back's carrier.
 * Items named in the supplier's document languages, as the purchase order
 * names them (ADR-054), refused by the same rule where a required name is
 * missing.
 */
@Injectable()
export class SupplierReturnPrintService {
  constructor(private readonly tenantDb: TenantDb) {}

  read(supplierReturnId: string): Promise<SupplierReturnPrint> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const [row] = await tx
        .select({
          sr: supplierReturns,
          orderNumber: orders.number,
          reference: orders.reference,
          supplierName: partners.name,
        })
        .from(supplierReturns)
        .innerJoin(
          partners,
          and(
            eq(partners.organizationId, supplierReturns.organizationId),
            eq(partners.id, supplierReturns.partnerId),
          ),
        )
        .leftJoin(
          orders,
          and(
            eq(orders.organizationId, supplierReturns.organizationId),
            eq(orders.id, supplierReturns.orderId),
          ),
        )
        .where(
          and(
            eq(supplierReturns.organizationId, organizationId),
            eq(supplierReturns.id, supplierReturnId),
          ),
        );
      if (!row) throw new NotFoundException(NO_SUCH_RETURN());
      const { sr } = row;

      const rows = await tx
        .select({
          lineId: supplierReturnLines.id,
          sku: supplierReturnLines.sku,
          reason: supplierReturnLines.reason,
          answerWanted: supplierReturnLines.answerWanted,
          lineQuantity: supplierReturnLines.quantity,
          unitOfMeasure: productVariants.unitOfMeasure,
          lotCode: lots.code,
          supplierLot: lots.supplierLot,
          expiresAt: lots.expiresAt,
          lotQuantity: supplierReturnLots.quantity,
        })
        .from(supplierReturnLines)
        .innerJoin(
          productVariants,
          and(
            eq(productVariants.organizationId, organizationId),
            eq(productVariants.id, supplierReturnLines.variantId),
          ),
        )
        .leftJoin(
          supplierReturnLots,
          and(
            eq(supplierReturnLots.organizationId, organizationId),
            eq(supplierReturnLots.supplierReturnLineId, supplierReturnLines.id),
          ),
        )
        .leftJoin(
          lots,
          and(
            eq(lots.organizationId, organizationId),
            eq(lots.id, supplierReturnLots.lotId),
          ),
        )
        .where(
          and(
            eq(supplierReturnLines.organizationId, organizationId),
            eq(supplierReturnLines.supplierReturnId, sr.id),
          ),
        )
        .orderBy(asc(supplierReturnLines.sku), asc(lots.code));

      const languages = await documentLanguages(
        tx,
        organizationId,
        sr.partnerId,
      );
      const names = await namedLines(
        tx,
        organizationId,
        sr.id,
        languages,
        'supplier_return',
      );
      const seller = await sellerOf(tx, organizationId);

      return {
        number: sr.number,
        status: sr.status,
        createdAt: sr.createdAt,
        supplierReturnNumber: sr.supplierReturnNumber,
        orderNumber: row.orderNumber,
        reference: row.reference,
        note: sr.note,
        carrier: sr.carrier,
        trackingNumber: sr.trackingNumber,
        collectedBy: sr.collectedBy,
        language: languages.language,
        secondLanguage: languages.secondLanguage,
        seller,
        shipFrom: await siteOf(
          tx,
          organizationId,
          await leavesFrom(tx, organizationId, sr),
        ),
        supplierName: row.supplierName,
        supplierAddress: await partnerAddress(
          tx,
          organizationId,
          sr.partnerId,
          false,
        ),
        lines: rows.map((line) => ({
          sku: line.sku,
          description: names.get(line.lineId)?.description ?? line.sku,
          secondDescription: names.get(line.lineId)?.secondDescription ?? null,
          unitOfMeasure: line.unitOfMeasure,
          reason: line.reason,
          answerWanted: line.answerWanted,
          lotCode: line.lotCode,
          supplierLot: line.supplierLot,
          expiresAt: line.expiresAt,
          quantity: line.lotQuantity ?? line.lineQuantity,
        })),
      };
    });
  }
}

/**
 * The site the goods leave from, as a packing slip names where a shipment
 * left (ADR-071, amended, #672): once shipped back, the one site above
 * every shelf its standing ship back left from, never one undone since;
 * before, open again after an undo, or where they left from several, the
 * organization's one site. Null where neither says, for the registered
 * address.
 */
async function leavesFrom(
  tx: Tx,
  organizationId: string,
  sr: { id: string; status: SupplierReturnStatus; undoneAt: Date | null },
): Promise<string | null> {
  const standing = sr.status === 'sent' || sr.status === 'closed';
  const shelves = standing
    ? await tx
        .selectDistinct({ id: stockMovements.fromLocationId })
        .from(stockMovements)
        .where(
          and(
            eq(stockMovements.organizationId, organizationId),
            eq(stockMovements.referenceType, 'supplier_return'),
            eq(stockMovements.referenceId, sr.id),
            eq(stockMovements.reason, 'supplier_return'),
            sr.undoneAt ? gt(stockMovements.createdAt, sr.undoneAt) : undefined,
          ),
        )
    : [];

  const sites = new Set<string>();
  for (const shelf of shelves) {
    if (!shelf.id) continue;
    const site = await siteAbove(tx, organizationId, shelf.id);
    if (site) sites.add(site.id);
  }
  if (sites.size === 1) return [...sites][0];

  return onlySite(tx, organizationId);
}
