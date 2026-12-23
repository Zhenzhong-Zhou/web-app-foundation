import { Injectable } from '@nestjs/common';
import {
  and,
  desc,
  eq,
  notInArray,
  or,
  type SQL,
  sql,
  type SQLWrapper,
} from 'drizzle-orm';
import { type PgSetOperatorWithResult, unionAll } from 'drizzle-orm/pg-core';

import type { Locale } from '../../common/locales';
import {
  closeMatches,
  closeMatchSetting,
  closeness,
  codeMatches,
  matchRank,
  type SearchTerms,
  searchTerms,
} from '../../common/search';
import type { Permission } from '../../core/authorization/permissions';
import {
  borrowedRecords,
  creditNotes,
  documentNumbering,
  type DocumentType,
  invoices,
  type LentRecordKind,
  lentRecords,
  type LotExpiry,
  lots,
  type OrderDirection,
  orders,
  partners,
  productionOrders,
  products,
  type ProductType,
  productVariants,
  returnAuthorizations,
  supplierReturns,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { literalStart } from '../numbering/numbering-format';
import type { OrderFulfillment } from '../orders/order-fulfillment';
import { fulfillmentOf } from '../orders/orders.service';
import {
  partnerMatches,
  partnerRank,
  partnerRecordMatches,
} from '../partners/partner-search';
import { itemMatches, itemRank } from '../products/item-search';
import { coverOf } from '../products/product-images';
import { itemName, namesIn } from '../stock/item-name';
import { formerCodeFound, lotMatches, lotRank } from '../stock/lot-search';

/** At most this many of each kind (ADR-056). */
export const LOOKUP_LIMIT = 5;

export type LookupKind =
  | 'order'
  | 'invoice'
  | 'creditNote'
  | 'lot'
  | 'item'
  | 'partner'
  | 'productionRun'
  | 'returnAuthorization'
  | 'supplierReturn'
  | 'lentRecord'
  | 'borrowedRecord';

/** One record found. The client builds its address from kind and id. */
export interface LookupResult {
  id: string;
  /** The number, reference, code or name the person would recognise. */
  title: string;
  /** A short second line: a partner, a SKU. */
  detail: string | null;
  status: string | null;
  /** An order's direction, for its status's words; null for other kinds. */
  direction: OrderDirection | null;
  /** How much of a confirmed order has come or gone (#605), as Orders shows it; null for other kinds. */
  fulfillment: OrderFulfillment | null;
  /** A lot's, for its expiry chip. */
  expiresAt: string | null;
  /**
   * A lot's expiry, a date, not known yet or none (ADR-094, R9), so its
   * row reads "Expiry to add" (#618); null for other kinds.
   */
  expiry: LotExpiry | null;
  /**
   * A lot's supplier's lot, which finds it as its code does (ADR-094,
   * R6), so a lot found by it says so; null for other kinds and for a lot
   * with none.
   */
  supplierLot: string | null;
  /**
   * Whether a lot's code was made here, so one with no supplier's lot
   * reads "Supplier's lot to add" (ADR-094, R5); null for other kinds.
   */
  isAssigned: boolean | null;
  /**
   * The former code a lot was found by, so its row reads "was {code}"
   * (ADR-094 amended, R9); null where its code today matches too, for a
   * lot found by neither, and for other kinds.
   */
  formerCode: string | null;
  /** An item's product, which is the page it opens. */
  productId: string | null;
  /** An item's product's cover (ADR-066); null for every other kind. */
  coverFileId: string | null;
  /** An item's type, for its icon (#546); null for every other kind. */
  type: ProductType | null;
  /**
   * A lent record's kind, a loan or a consignment record, so its row is
   * worded by it (ADR-099, amended); null for every other kind.
   */
  lentKind: LentRecordKind | null;
  /** Found by similarity, after the exact matches (a typo). */
  close: boolean;
}

export interface LookupGroup {
  kind: LookupKind;
  results: LookupResult[];
}

/** Each kind, and the permission that lets a member see it at all. */
const KINDS: { kind: LookupKind; permission: Permission }[] = [
  { kind: 'order', permission: 'orders.view' },
  { kind: 'invoice', permission: 'invoices.view' },
  { kind: 'creditNote', permission: 'invoices.view' },
  { kind: 'lot', permission: 'stock.view' },
  { kind: 'item', permission: 'products.view' },
  { kind: 'partner', permission: 'partners.view' },
  { kind: 'productionRun', permission: 'production.view' },
  { kind: 'returnAuthorization', permission: 'return_authorizations.view' },
  // Seen with the orders, no permission of its own (ADR-098, 8a).
  { kind: 'supplierReturn', permission: 'orders.view' },
  // Seen with the stock, no permission of its own (ADR-099, A3).
  { kind: 'lentRecord', permission: 'stock.view' },
  { kind: 'borrowedRecord', permission: 'stock.view' },
];

/**
 * Which kind a series' numbers open (ADR-073): a query starting with a
 * series' prefix, as the organization set it, puts that kind first. Every
 * series' records are searched now, the loans' since ADR-099, so a new
 * series fails to compile until it names its kind here, or null for one
 * whose records are not searched: a count sheet's (ADR-101, N5).
 */
const KIND_OF_SERIES: Record<DocumentType, LookupKind | null> = {
  invoice: 'invoice',
  credit_note: 'creditNote',
  return_authorization: 'returnAuthorization',
  sale_order: 'order',
  purchase_order: 'order',
  lot: 'lot',
  supplier_return: 'supplierReturn',
  lent_record: 'lentRecord',
  borrowed_record: 'borrowedRecord',
  // A consignment record is a lent record's kind (ADR-099, amended).
  consignment_record: 'lentRecord',
  count_sheet: null,
};

/** The kinds a series numbers, whose number a query may name whole. */
const NUMBERED: ReadonlySet<LookupKind> = new Set(
  Object.values(KIND_OF_SERIES).filter((kind) => kind !== null),
);

/** A prefix's text before its date, and the kind it names. */
type Shaped = { start: string; kind: LookupKind };

type Row = Omit<LookupResult, 'close'>;
type Tx = Parameters<Parameters<TenantDb['transaction']>[0]>[0];

/**
 * A row of either pass, tagged by its kind and its place in that kind's
 * order. An item's title is its product's name and variantName its
 * variant's, joined by itemName once read; every other kind's variantName
 * is null.
 */
type Tagged = Row & {
  kind: LookupKind;
  position: number;
  variantName: string | null;
};

/** One kind's query in a pass, not yet sent: a branch of its union all. */
type Branch = PgSetOperatorWithResult<Tagged[]> &
  SQLWrapper &
  PromiseLike<Tagged[]>;

/** Which kind a branch's rows are. */
const tag = (kind: LookupKind) => sql<LookupKind>`${kind}::text`;

/**
 * What a kind has none of, typed: a union all resolves an untyped null as
 * text, which a later branch's uuid then cannot match.
 */
const NONE = {
  variantName: sql<string | null>`null::text`,
  status: sql<string | null>`null::text`,
  direction: sql<OrderDirection | null>`null::text`,
  fulfillment: sql<OrderFulfillment | null>`null::text`,
  expiresAt: sql<string | null>`null::text`,
  expiry: sql<LotExpiry | null>`null::text`,
  supplierLot: sql<string | null>`null::text`,
  isAssigned: sql<boolean | null>`null::boolean`,
  formerCode: sql<string | null>`null::text`,
  productId: sql<string | null>`null::uuid`,
  coverFileId: sql<string | null>`null::uuid`,
  type: sql<ProductType | null>`null::text`,
  lentKind: sql<LentRecordKind | null>`null::text`,
};

/**
 * A row's place in its kind's order, ranked as the branch ranks. SQL
 * promises no order for a union all's rows, so each row carries its place:
 * the branch's limit keeps the first by it, and together sorts on it.
 */
const positionBy = (...order: SQL[]) =>
  sql<number>`row_number() over (order by ${sql.join(order, sql`, `)})`
    .mapWith(Number)
    .as('position');

/** A branch's rows by their place, so its limit keeps the best. */
const byPosition = sql`"position"`;

/**
 * The top bar's lookup (ADR-056): every kind of record a member may see,
 * found by what they have in hand, in one request.
 *
 * For each kind, the exact matches first, ranked exact, then at the start,
 * then anywhere, most recent first among equals. Then, only when the
 * whole lookup found fewer than LOOKUP_LIMIT records, close matches for a
 * typo in each kind, best first, after its exact ones and marked as such: a
 * typo is a search that finds (almost) nothing, and a lot code that finds
 * five lots is not one; nor is a number found whole (#884). Skipping the close pass then is what keeps a code's
 * lookup inside its budget (ADR-051): word similarity across every kind's
 * numbers is the costliest query here, and was all noise. Each pass is one
 * statement, every kind a branch of its union all with its own order and
 * limit, so an owner's typo sends four statements at most where it sent
 * eighteen one after another (ADR-051's amendment for #225). A kind the
 * member may not view is never queried, so nothing says a record exists
 * that its list would hide. Every query is scoped to the
 * organization in context, and so is every table it joins: without that,
 * Postgres joins this organization's orders and items to every
 * organization's partners and products, a cost that grows with the whole
 * database rather than with one customer's data (ADR-051's plan check, #186).
 */
@Injectable()
export class LookupService {
  constructor(private readonly tenantDb: TenantDb) {}

  lookup(query: string, held: ReadonlySet<Permission>, locale: Locale) {
    const terms = searchTerms(query);
    const visible = KINDS.filter(({ permission }) => held.has(permission));

    return this.tenantDb.transaction(async (tx, organizationId) => {
      await tx.execute(closeMatchSetting);

      const queries = visible.map(({ kind }) => ({
        kind,
        query: this.find(tx, kind, terms, organizationId, locale),
      }));

      // Exact matches first, every kind, in one statement.
      const exact = await together(
        queries.map(({ query }) => query([], false, LOOKUP_LIMIT)),
      );

      // Close matches only when the lookup as a whole found next to nothing,
      // in one statement too. Every kind is then short of the limit, so
      // each is a branch, limited to what it lacks.
      const found = [...exact.values()].reduce(
        (sum, rows) => sum + rows.length,
        0,
      );
      // A number typed whole is what was meant: a record of a series
      // found by it exactly, its case aside, sends no close pass, whatever
      // the series (#884).
      const typed = terms.text.toLowerCase();
      const wholeNumber = [...exact.entries()].some(
        ([kind, rows]) =>
          NUMBERED.has(kind) &&
          rows.some((row) => row.title.toLowerCase() === typed),
      );
      const near =
        found < LOOKUP_LIMIT && !wholeNumber
          ? await together(
              queries.map(({ kind, query }) => {
                const ids = (exact.get(kind) ?? []).map((row) => row.id);
                return query(ids, true, LOOKUP_LIMIT - ids.length);
              }),
            )
          : new Map<LookupKind, Row[]>();

      const groups: LookupGroup[] = [];
      for (const { kind } of queries) {
        const results = [
          ...(exact.get(kind) ?? []).map((row) => ({ ...row, close: false })),
          ...(near.get(kind) ?? []).map((row) => ({ ...row, close: true })),
        ];
        if (results.length > 0) groups.push({ kind, results });
      }

      // With one kind found or none, there is no order to choose.
      if (groups.length < 2) return { groups };

      const prefixes = await tx
        .select({
          documentType: documentNumbering.documentType,
          prefix: documentNumbering.prefix,
        })
        .from(documentNumbering)
        .where(eq(documentNumbering.organizationId, organizationId));
      const shaped = prefixes.flatMap(({ documentType, prefix }): Shaped[] => {
        const kind = KIND_OF_SERIES[documentType];
        const start = literalStart(prefix).toLowerCase();
        return kind && start.length > 0 ? [{ start, kind }] : [];
      });

      return { groups: ordered(groups, terms, shaped) };
    });
  }

  private find(
    tx: Tx,
    kind: LookupKind,
    terms: SearchTerms,
    organizationId: string,
    locale: Locale,
  ): KindQuery {
    switch (kind) {
      case 'order':
        return (exclude, close, limit) =>
          tx
            .select({
              kind: tag(kind),
              position: positionBy(
                close
                  ? desc(
                      sql`greatest(${closeness(orders.number, terms)}, ${closeness(orders.reference, terms)}, ${closeness(partners.name, terms, 'name')})`,
                    )
                  : sql`least(${matchRank(orders.number, terms)}, ${matchRank(orders.reference, terms)}, ${matchRank(partners.name, terms, 'name')})`,
                desc(orders.id),
              ),
              id: orders.id,
              // Ours, which every order has (ADR-071).
              title: orders.number,
              variantName: NONE.variantName,
              detail: partners.name,
              status: orders.status,
              direction: orders.direction,
              fulfillment: fulfillmentOf(),
              expiresAt: NONE.expiresAt,
              expiry: NONE.expiry,
              supplierLot: NONE.supplierLot,
              isAssigned: NONE.isAssigned,
              formerCode: NONE.formerCode,
              productId: NONE.productId,
              coverFileId: NONE.coverFileId,
              type: NONE.type,
              lentKind: NONE.lentKind,
            })
            .from(orders)
            .innerJoin(
              partners,
              and(
                eq(partners.id, orders.partnerId),
                eq(partners.organizationId, organizationId),
              ),
            )
            .where(
              and(
                eq(orders.organizationId, organizationId),
                excluding(orders.id, exclude),
                // The partner through a subquery on orders.partner_id, so
                // both halves stay on orders and indexed (partner-search).
                close
                  ? or(
                      closeMatches(orders.number, terms),
                      closeMatches(orders.reference, terms),
                      partnerMatches(
                        orders.partnerId,
                        terms,
                        organizationId,
                        'close',
                      ),
                    )
                  : or(
                      codeMatches(orders.number, terms),
                      codeMatches(orders.reference, terms),
                      partnerMatches(orders.partnerId, terms, organizationId),
                    ),
              ),
            )
            .orderBy(byPosition)
            .limit(limit);

      case 'invoice':
        return (exclude, close, limit) =>
          tx
            .select({
              kind: tag(kind),
              position: positionBy(
                close
                  ? desc(closeness(invoices.number, terms))
                  : matchRank(invoices.number, terms),
                desc(invoices.id),
              ),
              id: invoices.id,
              title: sql<string>`${invoices.number}`,
              variantName: NONE.variantName,
              detail: partners.name,
              status: invoices.status,
              direction: NONE.direction,
              fulfillment: NONE.fulfillment,
              expiresAt: NONE.expiresAt,
              expiry: NONE.expiry,
              supplierLot: NONE.supplierLot,
              isAssigned: NONE.isAssigned,
              formerCode: NONE.formerCode,
              productId: NONE.productId,
              coverFileId: NONE.coverFileId,
              type: NONE.type,
              lentKind: NONE.lentKind,
            })
            .from(invoices)
            .innerJoin(
              partners,
              and(
                eq(partners.id, invoices.partnerId),
                eq(partners.organizationId, organizationId),
              ),
            )
            .where(
              and(
                eq(invoices.organizationId, organizationId),
                excluding(invoices.id, exclude),
                // A draft has no number yet; the lookup finds by number.
                close
                  ? closeMatches(invoices.number, terms)
                  : codeMatches(invoices.number, terms),
              ),
            )
            .orderBy(byPosition)
            .limit(limit);

      case 'creditNote':
        return (exclude, close, limit) =>
          tx
            .select({
              kind: tag(kind),
              position: positionBy(
                close
                  ? desc(closeness(creditNotes.number, terms))
                  : matchRank(creditNotes.number, terms),
                desc(creditNotes.id),
              ),
              id: creditNotes.id,
              title: creditNotes.number,
              variantName: NONE.variantName,
              detail: partners.name,
              status: NONE.status,
              direction: NONE.direction,
              fulfillment: NONE.fulfillment,
              expiresAt: NONE.expiresAt,
              expiry: NONE.expiry,
              supplierLot: NONE.supplierLot,
              isAssigned: NONE.isAssigned,
              formerCode: NONE.formerCode,
              productId: NONE.productId,
              coverFileId: NONE.coverFileId,
              type: NONE.type,
              lentKind: NONE.lentKind,
            })
            .from(creditNotes)
            .innerJoin(
              partners,
              and(
                eq(partners.id, creditNotes.partnerId),
                eq(partners.organizationId, organizationId),
              ),
            )
            .where(
              and(
                eq(creditNotes.organizationId, organizationId),
                excluding(creditNotes.id, exclude),
                close
                  ? closeMatches(creditNotes.number, terms)
                  : codeMatches(creditNotes.number, terms),
              ),
            )
            .orderBy(byPosition)
            .limit(limit);

      case 'lot':
        return (exclude, close, limit) =>
          tx
            .select({
              kind: tag(kind),
              position: positionBy(
                close
                  ? desc(closeness(lots.code, terms))
                  : lotRank(lots, terms, organizationId),
                desc(lots.id),
              ),
              id: lots.id,
              title: lots.code,
              variantName: NONE.variantName,
              detail: productVariants.sku,
              status: NONE.status,
              direction: NONE.direction,
              fulfillment: NONE.fulfillment,
              expiresAt: sql<string | null>`${lots.expiresAt}::text`,
              expiry: sql<LotExpiry | null>`${lots.expiry}`,
              supplierLot: sql<string | null>`${lots.supplierLot}`,
              isAssigned: sql<boolean | null>`${lots.isAssigned}`,
              // Never for a close match, which reads today's code alone.
              formerCode: close
                ? NONE.formerCode
                : formerCodeFound(
                    { id: sql`lots.id`, code: sql`lots.code` },
                    terms,
                    organizationId,
                  ),
              productId: NONE.productId,
              coverFileId: NONE.coverFileId,
              type: NONE.type,
              lentKind: NONE.lentKind,
            })
            .from(lots)
            .innerJoin(
              productVariants,
              and(
                eq(productVariants.id, lots.variantId),
                eq(productVariants.organizationId, organizationId),
              ),
            )
            .where(
              and(
                eq(lots.organizationId, organizationId),
                excluding(lots.id, exclude),
                // Its code, its supplier's lot (ADR-094, R6) or a former
                // code (amended, R10); a typo's close match in its own code
                // today alone, as an item's is looked for in its SKU and
                // base name alone, since the close pass is the costliest
                // query here (ADR-051).
                close
                  ? closeMatches(lots.code, terms)
                  : lotMatches(lots, terms, organizationId),
              ),
            )
            .orderBy(byPosition)
            .limit(limit);

      case 'item': {
        const shown = namesIn(locale, organizationId);
        return (exclude, close, limit) =>
          tx
            .select({
              kind: tag(kind),
              position: positionBy(
                close
                  ? desc(
                      sql`greatest(${closeness(productVariants.sku, terms)}, ${closeness(products.name, terms, 'name')})`,
                    )
                  : itemRank(terms, locale, organizationId),
                desc(productVariants.id),
              ),
              id: productVariants.id,
              // In the reader's language, as every screen names it
              // (ADR-056), joined by itemName once read.
              title: shown.productName,
              variantName: shown.variantName,
              detail: productVariants.sku,
              status: NONE.status,
              direction: NONE.direction,
              fulfillment: NONE.fulfillment,
              expiresAt: NONE.expiresAt,
              expiry: NONE.expiry,
              supplierLot: NONE.supplierLot,
              isAssigned: NONE.isAssigned,
              formerCode: NONE.formerCode,
              productId: products.id,
              // Its product's cover, as Products shows it (ADR-066).
              coverFileId: coverOf(),
              // Its type, for its icon where it has no cover (#546).
              type: sql<ProductType>`${products.type}`,
              lentKind: NONE.lentKind,
            })
            .from(productVariants)
            .innerJoin(
              products,
              and(
                eq(products.id, productVariants.productId),
                eq(products.organizationId, organizationId),
              ),
            )
            .where(
              and(
                eq(productVariants.organizationId, organizationId),
                excluding(productVariants.id, exclude),
                close
                  ? or(
                      closeMatches(productVariants.sku, terms),
                      closeMatches(products.name, terms, 'name'),
                    )
                  : itemMatches(terms, organizationId),
              ),
            )
            .orderBy(byPosition)
            .limit(limit);
      }

      case 'partner':
        return (exclude, close, limit) =>
          tx
            .select({
              kind: tag(kind),
              position: positionBy(
                close
                  ? desc(closeness(partners.name, terms, 'name'))
                  : partnerRank(terms),
                desc(partners.id),
              ),
              id: partners.id,
              title: partners.name,
              variantName: NONE.variantName,
              detail: partners.code,
              status: NONE.status,
              direction: NONE.direction,
              fulfillment: NONE.fulfillment,
              expiresAt: NONE.expiresAt,
              expiry: NONE.expiry,
              supplierLot: NONE.supplierLot,
              isAssigned: NONE.isAssigned,
              formerCode: NONE.formerCode,
              productId: NONE.productId,
              coverFileId: NONE.coverFileId,
              type: NONE.type,
              lentKind: NONE.lentKind,
            })
            .from(partners)
            .where(
              and(
                eq(partners.organizationId, organizationId),
                excluding(partners.id, exclude),
                close
                  ? closeMatches(partners.name, terms, 'name')
                  : partnerRecordMatches(terms),
              ),
            )
            .orderBy(byPosition)
            .limit(limit);

      case 'productionRun':
        return (exclude, close, limit) =>
          tx
            .select({
              kind: tag(kind),
              position: positionBy(
                close
                  ? desc(closeness(productionOrders.reference, terms))
                  : matchRank(productionOrders.reference, terms),
                desc(productionOrders.id),
              ),
              id: productionOrders.id,
              title: sql<string>`${productionOrders.reference}`,
              variantName: NONE.variantName,
              detail: productVariants.sku,
              status: productionOrders.status,
              direction: NONE.direction,
              fulfillment: NONE.fulfillment,
              expiresAt: NONE.expiresAt,
              expiry: NONE.expiry,
              supplierLot: NONE.supplierLot,
              isAssigned: NONE.isAssigned,
              formerCode: NONE.formerCode,
              productId: NONE.productId,
              coverFileId: NONE.coverFileId,
              type: NONE.type,
              lentKind: NONE.lentKind,
            })
            .from(productionOrders)
            .innerJoin(
              productVariants,
              and(
                eq(productVariants.id, productionOrders.outputVariantId),
                eq(productVariants.organizationId, organizationId),
              ),
            )
            .where(
              and(
                eq(productionOrders.organizationId, organizationId),
                excluding(productionOrders.id, exclude),
                close
                  ? closeMatches(productionOrders.reference, terms)
                  : codeMatches(productionOrders.reference, terms),
              ),
            )
            .orderBy(byPosition)
            .limit(limit);

      case 'returnAuthorization':
        return (exclude, close, limit) =>
          tx
            .select({
              kind: tag(kind),
              position: positionBy(
                close
                  ? desc(closeness(returnAuthorizations.number, terms))
                  : matchRank(returnAuthorizations.number, terms),
                desc(returnAuthorizations.id),
              ),
              id: returnAuthorizations.id,
              title: returnAuthorizations.number,
              variantName: NONE.variantName,
              detail: partners.name,
              status: returnAuthorizations.status,
              direction: NONE.direction,
              fulfillment: NONE.fulfillment,
              expiresAt: NONE.expiresAt,
              expiry: NONE.expiry,
              supplierLot: NONE.supplierLot,
              isAssigned: NONE.isAssigned,
              formerCode: NONE.formerCode,
              productId: NONE.productId,
              coverFileId: NONE.coverFileId,
              type: NONE.type,
              lentKind: NONE.lentKind,
            })
            .from(returnAuthorizations)
            .innerJoin(
              partners,
              and(
                eq(partners.id, returnAuthorizations.partnerId),
                eq(partners.organizationId, organizationId),
              ),
            )
            .where(
              and(
                eq(returnAuthorizations.organizationId, organizationId),
                excluding(returnAuthorizations.id, exclude),
                close
                  ? closeMatches(returnAuthorizations.number, terms)
                  : codeMatches(returnAuthorizations.number, terms),
              ),
            )
            .orderBy(byPosition)
            .limit(limit);

      // Ours or the supplier's own number for it, their RMA (ADR-098, R8),
      // the supplier on the second line, as an authorization reads.
      case 'supplierReturn':
        return (exclude, close, limit) =>
          tx
            .select({
              kind: tag(kind),
              position: positionBy(
                close
                  ? desc(
                      sql`greatest(${closeness(supplierReturns.number, terms)}, ${closeness(supplierReturns.supplierReturnNumber, terms)})`,
                    )
                  : sql`least(${matchRank(supplierReturns.number, terms)}, ${matchRank(supplierReturns.supplierReturnNumber, terms)})`,
                desc(supplierReturns.id),
              ),
              id: supplierReturns.id,
              title: supplierReturns.number,
              variantName: NONE.variantName,
              detail: partners.name,
              status: supplierReturns.status,
              direction: NONE.direction,
              fulfillment: NONE.fulfillment,
              expiresAt: NONE.expiresAt,
              expiry: NONE.expiry,
              supplierLot: NONE.supplierLot,
              isAssigned: NONE.isAssigned,
              formerCode: NONE.formerCode,
              productId: NONE.productId,
              coverFileId: NONE.coverFileId,
              type: NONE.type,
              lentKind: NONE.lentKind,
            })
            .from(supplierReturns)
            .innerJoin(
              partners,
              and(
                eq(partners.id, supplierReturns.partnerId),
                eq(partners.organizationId, organizationId),
              ),
            )
            .where(
              and(
                eq(supplierReturns.organizationId, organizationId),
                excluding(supplierReturns.id, exclude),
                close
                  ? or(
                      closeMatches(supplierReturns.number, terms),
                      closeMatches(supplierReturns.supplierReturnNumber, terms),
                    )
                  : or(
                      codeMatches(supplierReturns.number, terms),
                      codeMatches(supplierReturns.supplierReturnNumber, terms),
                    ),
              ),
            )
            .orderBy(byPosition)
            .limit(limit);

      // Ours or the holder's own number for it, a repair shop's ticket
      // (ADR-099, R2), the holder on the second line: a partner, or our
      // own people's words (Q3a).
      case 'lentRecord':
        return (exclude, close, limit) =>
          tx
            .select({
              kind: tag(kind),
              position: positionBy(
                close
                  ? desc(
                      sql`greatest(${closeness(lentRecords.number, terms)}, ${closeness(lentRecords.theirReference, terms)})`,
                    )
                  : sql`least(${matchRank(lentRecords.number, terms)}, ${matchRank(lentRecords.theirReference, terms)})`,
                desc(lentRecords.id),
              ),
              id: lentRecords.id,
              title: lentRecords.number,
              variantName: NONE.variantName,
              detail: sql<
                string | null
              >`coalesce(${partners.name}, ${lentRecords.whoAndWhere})`,
              status: lentRecords.status,
              direction: NONE.direction,
              fulfillment: NONE.fulfillment,
              expiresAt: NONE.expiresAt,
              expiry: NONE.expiry,
              supplierLot: NONE.supplierLot,
              isAssigned: NONE.isAssigned,
              formerCode: NONE.formerCode,
              productId: NONE.productId,
              coverFileId: NONE.coverFileId,
              type: NONE.type,
              lentKind: lentRecords.kind,
            })
            .from(lentRecords)
            .leftJoin(
              partners,
              and(
                eq(partners.id, lentRecords.partnerId),
                eq(partners.organizationId, organizationId),
              ),
            )
            .where(
              and(
                eq(lentRecords.organizationId, organizationId),
                excluding(lentRecords.id, exclude),
                close
                  ? or(
                      closeMatches(lentRecords.number, terms),
                      closeMatches(lentRecords.theirReference, terms),
                    )
                  : or(
                      codeMatches(lentRecords.number, terms),
                      codeMatches(lentRecords.theirReference, terms),
                    ),
              ),
            )
            .orderBy(byPosition)
            .limit(limit);

      // Ours or the owner's own number for the loan (ADR-099, R7), the
      // owner on the second line.
      case 'borrowedRecord':
        return (exclude, close, limit) =>
          tx
            .select({
              kind: tag(kind),
              position: positionBy(
                close
                  ? desc(
                      sql`greatest(${closeness(borrowedRecords.number, terms)}, ${closeness(borrowedRecords.theirReference, terms)})`,
                    )
                  : sql`least(${matchRank(borrowedRecords.number, terms)}, ${matchRank(borrowedRecords.theirReference, terms)})`,
                desc(borrowedRecords.id),
              ),
              id: borrowedRecords.id,
              title: borrowedRecords.number,
              variantName: NONE.variantName,
              detail: partners.name,
              status: borrowedRecords.status,
              direction: NONE.direction,
              fulfillment: NONE.fulfillment,
              expiresAt: NONE.expiresAt,
              expiry: NONE.expiry,
              supplierLot: NONE.supplierLot,
              isAssigned: NONE.isAssigned,
              formerCode: NONE.formerCode,
              productId: NONE.productId,
              coverFileId: NONE.coverFileId,
              type: NONE.type,
              lentKind: NONE.lentKind,
            })
            .from(borrowedRecords)
            .innerJoin(
              partners,
              and(
                eq(partners.id, borrowedRecords.partnerId),
                eq(partners.organizationId, organizationId),
              ),
            )
            .where(
              and(
                eq(borrowedRecords.organizationId, organizationId),
                excluding(borrowedRecords.id, exclude),
                close
                  ? or(
                      closeMatches(borrowedRecords.number, terms),
                      closeMatches(borrowedRecords.theirReference, terms),
                    )
                  : or(
                      codeMatches(borrowedRecords.number, terms),
                      codeMatches(borrowedRecords.theirReference, terms),
                    ),
              ),
            )
            .orderBy(byPosition)
            .limit(limit);
    }
  }
}

/** Leaves out the rows the exact pass already found. */
function excluding(column: Parameters<typeof notInArray>[0], ids: string[]) {
  return ids.length > 0 ? notInArray(column, ids) : undefined;
}

/**
 * One kind's query, exact (close false) or for close matches, leaving out
 * the ids already found, so a typo's results never repeat a real match.
 */
type KindQuery = (exclude: string[], close: boolean, limit: number) => Branch;

/**
 * A pass's branches sent as one statement, joined by union all, and its
 * rows sorted back by their kind. Every branch selects the same columns in
 * the same order, which Drizzle checks.
 */
async function together(branches: Branch[]): Promise<Map<LookupKind, Row[]>> {
  if (branches.length === 0) return new Map();

  // Drizzle's unionAll takes two selects or more.
  const [first, second, ...rest] = branches;
  const rows =
    branches.length > 1 ? await unionAll(first, second, ...rest) : await first;
  return byKind(rows);
}

/**
 * A pass's rows by their kind, each kind's in its branch's order by the
 * place each row carries, in whatever order the union all returned them;
 * an item's title joined by itemName.
 */
export function byKind(rows: Tagged[]): Map<LookupKind, Row[]> {
  const grouped = new Map<LookupKind, Row[]>();
  const inPlace = [...rows].sort((a, b) => a.position - b.position);
  for (const { kind, position: _position, variantName, ...row } of inPlace) {
    const title =
      kind === 'item' ? itemName(row.title, variantName) : row.title;
    const kindRows = grouped.get(kind) ?? [];
    kindRows.push({ ...row, title });
    grouped.set(kind, kindRows);
  }
  return grouped;
}

/**
 * The fixed order of kinds, with one exception: a query shaped like a
 * known number, starting with one of the organization's prefixes (the
 * longest that fits, ADR-073), or exactly a lot's code or its supplier's
 * lot (ADR-094, R6), puts that kind first.
 */
function ordered(
  groups: LookupGroup[],
  terms: SearchTerms,
  shaped: Shaped[],
): LookupGroup[] {
  const query = terms.text.toLowerCase();
  const first =
    shaped
      .filter(({ start }) => query.startsWith(start))
      .sort((a, b) => b.start.length - a.start.length)[0]?.kind ??
    (groups
      .find((group) => group.kind === 'lot')
      ?.results.some(
        (result) =>
          !result.close &&
          [result.title, result.supplierLot].some(
            (code) => code?.toLowerCase() === query,
          ),
      )
      ? 'lot'
      : undefined);

  if (!first) return groups;
  return [
    ...groups.filter((group) => group.kind === first),
    ...groups.filter((group) => group.kind !== first),
  ];
}
