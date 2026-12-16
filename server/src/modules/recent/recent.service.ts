import { Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, notInArray, sql } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import type { Permission } from '../../core/authorization/permissions';
import type { Transaction } from '../../database/database.module';
import {
  borrowedRecords,
  invoices,
  type LentRecordKind,
  lentRecords,
  lots,
  orders,
  partners,
  priceLists,
  productionOrders,
  products,
  productVariants,
  RECENT_KINDS,
  type RecentKind,
  recentRecords,
  returnAuthorizations,
  supplierReturns,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { namesIn } from '../stock/item-name';

/** A person's history is kept to this many (ADR-058). */
export const RECENT_KEPT = 30;

/** Who may see each kind: the same view permission as its page. */
export const RECENT_PERMISSION: Record<RecentKind, Permission> = {
  order: 'orders.view',
  invoice: 'invoices.view',
  lot: 'stock.view',
  product: 'products.view',
  partner: 'partners.view',
  run: 'production.view',
  return: 'return_authorizations.view',
  priceList: 'price_lists.view',
  // A supplier return is seen with the orders (ADR-098, 8a).
  supplierReturn: 'orders.view',
  // A lent record is seen with the stock (ADR-099, A3).
  lentRecord: 'stock.view',
  // A borrowed record too (ADR-099, A3).
  borrowedRecord: 'stock.view',
};

/** The kinds someone holding these may see. */
export function kindsVisibleWith(held: ReadonlySet<Permission>): RecentKind[] {
  return RECENT_KINDS.filter((kind) => held.has(RECENT_PERMISSION[kind]));
}

export interface RecentEntry {
  kind: RecentKind;
  id: string;
  /** The record's name now; null where it has none yet (a draft invoice). */
  title: string | null;
  detail: string | null;
  /** A lent record's kind (ADR-099, amended, R11); null for other kinds. */
  lentKind: LentRecordKind | null;
  openedAt: Date;
}

interface Named {
  id: string;
  title: string | null;
  detail: string | null;
  lentKind?: LentRecordKind;
}

/**
 * Recently opened (ADR-058): what a person opened, newest first, named as
 * each record is now. Deleted records drop out because nothing names
 * them; kinds the member may no longer view are never read.
 */
@Injectable()
export class RecentService {
  constructor(private readonly tenantDb: TenantDb) {}

  /** Remember an opening: one row per record, its time moved on. */
  async record(userId: string, kind: RecentKind, recordId: string) {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      await tx
        .insert(recentRecords)
        .values({ organizationId, userId, kind, recordId })
        .onConflictDoUpdate({
          target: [
            recentRecords.organizationId,
            recentRecords.userId,
            recentRecords.kind,
            recentRecords.recordId,
          ],
          set: { openedAt: sql`now()` },
        });

      // Past RECENT_KEPT, the oldest go.
      const kept = tx
        .select({ id: recentRecords.id })
        .from(recentRecords)
        .where(
          and(
            eq(recentRecords.organizationId, organizationId),
            eq(recentRecords.userId, userId),
          ),
        )
        .orderBy(desc(recentRecords.openedAt))
        .limit(RECENT_KEPT);
      await tx
        .delete(recentRecords)
        .where(
          and(
            eq(recentRecords.organizationId, organizationId),
            eq(recentRecords.userId, userId),
            notInArray(recentRecords.id, kept),
          ),
        );
    });
  }

  /** The latest openings of these kinds, named as each record is now. */
  async list(
    userId: string,
    kinds: readonly RecentKind[],
    limit: number,
    locale: Locale,
  ): Promise<RecentEntry[]> {
    if (kinds.length === 0) return [];

    return this.tenantDb.transaction(async (tx, organizationId) => {
      // Read a few more than asked, since deleted records drop out.
      const rows = await tx
        .select({
          kind: recentRecords.kind,
          recordId: recentRecords.recordId,
          openedAt: recentRecords.openedAt,
        })
        .from(recentRecords)
        .where(
          and(
            eq(recentRecords.organizationId, organizationId),
            eq(recentRecords.userId, userId),
            inArray(recentRecords.kind, kinds),
          ),
        )
        .orderBy(desc(recentRecords.openedAt))
        .limit(Math.min(limit * 2, RECENT_KEPT));

      const byKind = new Map<RecentKind, string[]>();
      for (const row of rows) {
        const kind = row.kind as RecentKind;
        byKind.set(kind, [...(byKind.get(kind) ?? []), row.recordId]);
      }

      const names = new Map<string, Named>();
      for (const [kind, ids] of byKind) {
        for (const named of await this.named(
          tx,
          organizationId,
          kind,
          ids,
          locale,
        )) {
          names.set(`${kind}:${named.id}`, named);
        }
      }

      const entries: RecentEntry[] = [];
      for (const row of rows) {
        const named = names.get(`${row.kind}:${row.recordId}`);
        if (!named) continue;
        entries.push({
          kind: row.kind as RecentKind,
          id: row.recordId,
          title: named.title,
          detail: named.detail,
          lentKind: named.lentKind ?? null,
          openedAt: row.openedAt,
        });
        if (entries.length === limit) break;
      }
      return entries;
    });
  }

  async clear(userId: string) {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      await tx
        .delete(recentRecords)
        .where(
          and(
            eq(recentRecords.organizationId, organizationId),
            eq(recentRecords.userId, userId),
          ),
        );
    });
  }

  /**
   * Each kind's records as they are named now, in this organization: also
   * how the welcome's first week names what was done (ADR-079). A product
   * in the reader's language (ADR-056).
   */
  named(
    tx: Transaction,
    organizationId: string,
    kind: RecentKind,
    ids: string[],
    locale: Locale,
  ): Promise<Named[]> {
    switch (kind) {
      case 'order':
        return tx
          .select({
            id: orders.id,
            // Ours, which every order has (ADR-071).
            title: orders.number,
            detail: partners.name,
          })
          .from(orders)
          .innerJoin(
            partners,
            and(
              eq(partners.id, orders.partnerId),
              eq(partners.organizationId, orders.organizationId),
            ),
          )
          .where(
            and(
              eq(orders.organizationId, organizationId),
              inArray(orders.id, ids),
            ),
          );
      case 'invoice':
        return tx
          .select({
            id: invoices.id,
            title: invoices.number,
            detail: partners.name,
          })
          .from(invoices)
          .innerJoin(
            partners,
            and(
              eq(partners.id, invoices.partnerId),
              eq(partners.organizationId, invoices.organizationId),
            ),
          )
          .where(
            and(
              eq(invoices.organizationId, organizationId),
              inArray(invoices.id, ids),
            ),
          );
      case 'lot':
        return tx
          .select({
            id: lots.id,
            title: lots.code,
            detail: productVariants.sku,
          })
          .from(lots)
          .innerJoin(
            productVariants,
            and(
              eq(productVariants.id, lots.variantId),
              eq(productVariants.organizationId, lots.organizationId),
            ),
          )
          .where(
            and(eq(lots.organizationId, organizationId), inArray(lots.id, ids)),
          );
      case 'product':
        return tx
          .select({
            id: products.id,
            title: namesIn(locale, organizationId).productName,
            detail: sql<string | null>`null`,
          })
          .from(products)
          .where(
            and(
              eq(products.organizationId, organizationId),
              inArray(products.id, ids),
            ),
          );
      case 'partner':
        return tx
          .select({
            id: partners.id,
            title: partners.name,
            detail: partners.code,
          })
          .from(partners)
          .where(
            and(
              eq(partners.organizationId, organizationId),
              inArray(partners.id, ids),
            ),
          );
      case 'run':
        return tx
          .select({
            id: productionOrders.id,
            title: productionOrders.reference,
            detail: sql<string | null>`null`,
          })
          .from(productionOrders)
          .where(
            and(
              eq(productionOrders.organizationId, organizationId),
              inArray(productionOrders.id, ids),
            ),
          );
      case 'return':
        return tx
          .select({
            id: returnAuthorizations.id,
            title: returnAuthorizations.number,
            detail: partners.name,
          })
          .from(returnAuthorizations)
          .innerJoin(
            partners,
            and(
              eq(partners.id, returnAuthorizations.partnerId),
              eq(partners.organizationId, returnAuthorizations.organizationId),
            ),
          )
          .where(
            and(
              eq(returnAuthorizations.organizationId, organizationId),
              inArray(returnAuthorizations.id, ids),
            ),
          );
      case 'supplierReturn':
        return tx
          .select({
            id: supplierReturns.id,
            title: supplierReturns.number,
            detail: partners.name,
          })
          .from(supplierReturns)
          .innerJoin(
            partners,
            and(
              eq(partners.id, supplierReturns.partnerId),
              eq(partners.organizationId, supplierReturns.organizationId),
            ),
          )
          .where(
            and(
              eq(supplierReturns.organizationId, organizationId),
              inArray(supplierReturns.id, ids),
            ),
          );
      // The number, and the holder: a partner, or our own people's words
      // (ADR-099, Q3a); its kind, to name it (amended, R11).
      case 'lentRecord':
        return tx
          .select({
            id: lentRecords.id,
            title: lentRecords.number,
            lentKind: lentRecords.kind,
            detail: sql<
              string | null
            >`coalesce(${partners.name}, ${lentRecords.whoAndWhere})`,
          })
          .from(lentRecords)
          .leftJoin(
            partners,
            and(
              eq(partners.id, lentRecords.partnerId),
              eq(partners.organizationId, lentRecords.organizationId),
            ),
          )
          .where(
            and(
              eq(lentRecords.organizationId, organizationId),
              inArray(lentRecords.id, ids),
            ),
          );
      // The number, and the owner (ADR-099, R7).
      case 'borrowedRecord':
        return tx
          .select({
            id: borrowedRecords.id,
            title: borrowedRecords.number,
            detail: partners.name,
          })
          .from(borrowedRecords)
          .innerJoin(
            partners,
            and(
              eq(partners.id, borrowedRecords.partnerId),
              eq(partners.organizationId, borrowedRecords.organizationId),
            ),
          )
          .where(
            and(
              eq(borrowedRecords.organizationId, organizationId),
              inArray(borrowedRecords.id, ids),
            ),
          );
      case 'priceList':
        return tx
          .select({
            id: priceLists.id,
            title: priceLists.name,
            detail: sql<string | null>`${priceLists.currency}`,
          })
          .from(priceLists)
          .where(
            and(
              eq(priceLists.organizationId, organizationId),
              inArray(priceLists.id, ids),
            ),
          );
    }
  }
}
