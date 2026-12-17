import { Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  lt,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';

import { calendarRange } from '../../common/date-range';
import { pageOf } from '../../common/keyset';
import type { Locale } from '../../common/locales';
import { minorUnits } from '../../common/money';
import { codeMatches, searchTerms } from '../../common/search';
import { pagedBy } from '../../common/sorted-page';
import type { Permission } from '../../core/authorization/permissions';
import { todayOf } from '../../core/organizations/time-zone';
import {
  creditNoteLines,
  creditNotes,
  invoiceLines,
  invoices,
  type LentRecordKind,
  locations,
  orderLines,
  orderReturns,
  orders,
  partners,
  priceLists,
  products,
  productVariants,
  returnAuthorizations,
  shipments,
  stockMovements,
  supplierReturns,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import type { ReturnToStore } from '../loans/dto/report-sold-response.dto';
import { returnToStoreOf } from '../loans/reported-sales';
import { partnerMatches } from '../partners/partner-search';
import { itemName, namesIn } from '../stock/item-name';
import type { Tx } from '../stock/stock.service';
import { ListOrdersDto } from './dto/list-orders.dto';
import type {
  OrderDetail,
  OrderPage,
  OrderQuantities,
  OrderReportedFrom,
} from './dto/order-response.dto';
import type { OrderFulfillment } from './order-fulfillment';
import { latestPrint, pickListOf } from './pick-lists';

const DEFAULT_LIMIT = 25;

/**
 * What of an order's money a reader may see (ADR-080): its line prices,
 * totals and tax with orders.view_prices; what it has billed and given
 * back, and the invoices and credit notes themselves, with invoices.view,
 * as the invoices are. The server sends none of what they may not, rather
 * than the screen hiding it.
 */
export interface OrderSight {
  prices: boolean;
  invoices: boolean;
  /**
   * A sale's pick lists, for whoever may ship and see the places they
   * name (ADR-097, R6; S13a).
   */
  pickLists: boolean;
  /**
   * A sale's return authorizations, counted on its Returns tab beside
   * what came back for whoever may see them (#671's 4).
   */
  authorizations: boolean;
}

export function sightOf(held: ReadonlySet<Permission>): OrderSight {
  return {
    prices: held.has('orders.view_prices'),
    invoices: held.has('invoices.view'),
    pickLists: held.has('orders.ship') && held.has('locations.view'),
    authorizations: held.has('return_authorizations.view'),
  };
}

/** Draft and confirmed: the documents somebody still has to do something about. */
const OPEN_STATUSES = ['draft', 'confirmed'] as const;

/**
 * Confirmed, with something still to ship or still to come (ADR-058,
 * #163): a line not closed short whose quantity is above what has shipped
 * or been received. The list's `outstanding`, and Home's To ship and To
 * receive counts, so the card, its rows and the page it opens agree. The
 * lines are read through their order's index, the organization beside the
 * order (conventions.md, TenantDb).
 */
export function outstandingOrder(): SQL {
  return sql`(${orders.status} = 'confirmed' and exists (
    select 1 from ${orderLines}
    where ${orderLines.orderId} = ${orders.id}
      and ${orderLines.organizationId} = ${orders.organizationId}
      and ${lineStillDue()}
  ))`;
}

/**
 * A line not closed short whose quantity is above what has shipped or
 * been received: what outstandingOrder() and fulfillmentOf() both ask of
 * a line, so Still to receive and the label beside Status cannot disagree.
 */
function lineStillDue(): SQL {
  return sql`(not ${orderLines.isClosedShort}
    and ${lineExpects()} > ${orderLines.quantityFulfilled})`;
}

/**
 * What a line expects to receive or ship: what was ordered, and on a
 * purchase what was shipped back to be replaced, which comes again on the
 * same line (ADR-098, R6); zero on a sale. The one figure Still to
 * receive, the label beside Status, what is outstanding and whether a
 * line is complete read, as the table's check bounds Received by it.
 * Reads `order_lines` by its own name. availability.ts keeps its own text,
 * which its index's condition must match word for word.
 */
export function lineExpects(): SQL {
  return sql`(${orderLines.quantityOrdered} + ${orderLines.quantityReturnedToReplace})`;
}

/**
 * Of what a purchase line still expects, what comes to replace goods
 * shipped back (ADR-098, R6): what was shipped back to be replaced, less
 * what has come beyond what was ordered, never more than is outstanding.
 * Zero on a line closed short, and on a sale. The line's Replacement to
 * come, and what a supplier return's line says its purchase still expects
 * (S19a), read this one figure. Reads `order_lines` by its own name.
 */
export function replacementToCome(): SQL {
  return sql`case
    when ${orderLines.isClosedShort} then 0::numeric(18,4)
    else least(
      ${orderLines.quantityReturnedToReplace},
      greatest(${lineExpects()} - ${orderLines.quantityFulfilled}, 0)
    )
  end`;
}

/**
 * How much of a confirmed order has come or gone (#605; ADR-093's R25):
 * `all` once no line is still due, a line closed short counting as done,
 * as outstandingOrder() counts it, and something has come or gone; else
 * `part` once anything has, a voided shipment's taken back; else `none`,
 * an order whose every line was closed short with nothing in too, never
 * All received (113a). Null on any other status: a
 * draft expects nothing yet, and a closed or cancelled order's status says
 * it all. Status stays a person's decision (ADR-027): this is the
 * arithmetic beside it, the label beside Status on the list and the page,
 * and the list's filter by it.
 *
 * One aggregate over the order's lines, read through its order's index,
 * as the list's sums are: an `exists` here let the planner hash every
 * line of the organization once instead, a full scan of order_lines.
 */
export function fulfillmentOf(): SQL<OrderFulfillment | null> {
  return sql<OrderFulfillment | null>`(case when ${orders.status} = 'confirmed'
    then (
      select case
        when bool_or(${orderLines.quantityFulfilled} > 0)
          then case when bool_or(${lineStillDue()}) then 'part' else 'all' end
        else 'none'
      end
      from ${orderLines}
      where ${orderLines.orderId} = ${orders.id}
        and ${orderLines.organizationId} = ${orders.organizationId}
    )
  end)`;
}

/**
 * Received or shipped in full (#698): confirmed, and `all` as
 * fulfillmentOf() reads it, so the row's label and the list's filters
 * agree. Open leaves it out and Fulfilled holds it, beside the orders a
 * person closed: nothing more is to come or go, though nobody pressed
 * Close order, and status stays that person's decision (ADR-027).
 *
 * A boolean, never `= 'all'` alone: the planner then guessed one row in
 * 200, summed the lines of every confirmed order and sorted them, 280 ms
 * at large, where as a boolean it walks the list's order and stops at a
 * page, a few milliseconds.
 */
function inFull(): SQL {
  return sql`coalesce(${fulfillmentOf()} = 'all', false)`;
}

/**
 * Late (ADR-091): expected before the organization's today, among the
 * outstanding (outstandingOrder()). The list's `late`, and Home's late
 * count on To ship and To receive, so the filter a late button opens and
 * the count beside it cannot drift. An order with no expected date is
 * never late.
 */
export function lateOrder(today: string): SQL {
  return lt(orders.expectedAt, today);
}

/**
 * A line's currency's minor units (`minorUnits`, ADR-046), for the
 * currencies an order's lines are priced in: what the order page rounds
 * each line to before summing, as the purchase order and an invoice do,
 * so the page and its documents agree (ADR-035's amendment, #125). Null
 * on an unpriced line, whose amount is null anyway.
 */
async function linePlaces(
  tx: Tx,
  organizationId: string,
  orderId: string,
): Promise<SQL> {
  const priced = await tx
    .selectDistinct({ currency: orderLines.currency })
    .from(orderLines)
    .where(
      and(
        eq(orderLines.orderId, orderId),
        eq(orderLines.organizationId, organizationId),
        isNotNull(orderLines.currency),
      ),
    );
  const places = priced.flatMap(({ currency }) =>
    currency ? [sql`when ${currency} then ${minorUnits(currency)}::int`] : [],
  );
  if (places.length === 0) return sql`null::int`;
  return sql`(case ${orderLines.currency} ${sql.join(places, sql` `)} end)`;
}

/**
 * Reading orders: the paged list and one order's detail.
 *
 * Creating, duplicating and changing an order is OrderLifecycleService; its
 * lines are OrderLinesService, and receiving against it
 * OrderReceiptsService. This keeps the reads, as InvoicesService and
 * ShipmentsService do.
 */
@Injectable()
export class OrdersService {
  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * Newest first unless asked, paged by keyset, filtered to open orders by
   * default.
   *
   * Three things this does that the partners list does not, all because
   * orders accumulate forever where partners do not:
   *
   * The partner's name is joined in. A list showing partner_id is a list
   * nobody can read, and the alternative — the client fetching every partner
   * and joining in JS — is a second request plus a lookup that goes stale
   * between them.
   *
   * Ordered and fulfilled totals come from two correlated subqueries rather
   * than the detail read. "What is still outstanding" is the question this
   * screen exists to answer, and opening each order to find out is the
   * annoyance the column removes. They are cheap here only because the page
   * is bounded: unpaginated, these would aggregate over every line ever
   * written.
   *
   * The sums stay strings. numeric(18,4) through JS is how a quantity loses
   * its last decimal place (ADR-025) — the client renders what Postgres
   * computed and does no arithmetic on it.
   */
  async list(query: ListOrdersDto): Promise<OrderPage> {
    const limit = query.limit ?? DEFAULT_LIMIT;

    return this.tenantDb.transaction(async (tx, organizationId) => {
      const scope = [eq(orders.organizationId, organizationId)];

      // Newest first, oldest first with `order=asc` alone (ADR-057's
      // amendment), or sorted (ADR-057), paged after the cursor either way.
      const paging = await pagedBy({
        id: orders.id,
        before: query.before,
        byId: query.order,
        sorted: query.sort
          ? {
              value: { expectedAt: orders.expectedAt }[query.sort],
              order: query.order ?? 'asc',
            }
          : undefined,
        readCursor: async (before) => {
          const column = query.sort
            ? { expectedAt: orders.expectedAt }[query.sort]
            : orders.id;
          const [row] = await tx
            .select({
              value: sql<string | null>`${column}::text`,
              id: orders.id,
            })
            .from(orders)
            .where(
              and(
                eq(orders.organizationId, organizationId),
                eq(orders.id, before),
              ),
            );
          return row;
        },
      });
      if (paging.where) scope.push(paging.where);
      if (query.partnerId) scope.push(eq(orders.partnerId, query.partnerId));
      if (query.direction) scope.push(eq(orders.direction, query.direction));
      // Late is among the outstanding, so it brings them with it.
      if (query.outstanding === 'true' || query.late === 'true') {
        scope.push(outstandingOrder());
      }
      // Against the organization's today, in its own zone (ADR-072).
      if (query.late === 'true') {
        scope.push(lateOrder(await todayOf(tx, organizationId)));
      }
      // What a supplier return may be raised from (ADR-098, R1): a
      // purchase confirmed or closed with something received on it.
      if (query.returnable === 'true') {
        scope.push(sql`${orders.direction} = 'purchase'
          and ${orders.status} in ('confirmed', 'fulfilled')
          and exists (
            select 1 from order_lines ol
            where ol.organization_id = ${orders.organizationId}
              and ol.order_id = ${orders.id}
              and ol.quantity_fulfilled > 0
          )`);
      }
      // How much has come or gone, as each row's label reads (#605).
      if (query.fulfillment) {
        scope.push(sql`${fulfillmentOf()} = ${query.fulfillment}`);
      }
      // By expected date (ADR-057); an order without one is left out.
      scope.push(...calendarRange(orders.expectedAt, query));
      // Its number, its reference or its partner's name (ADR-056, ADR-071).
      if (query.search) {
        const terms = searchTerms(query.search);
        const match = or(
          codeMatches(orders.number, terms),
          codeMatches(orders.reference, terms),
          partnerMatches(orders.partnerId, terms, organizationId),
        );
        if (match) scope.push(match);
      }

      // Open is what someone still has to do something about, Fulfilled
      // what is done, an order received or shipped in full among it
      // (#698); a status a link names is that status alone. A fulfillment
      // chosen already says whether in full, so neither asks it of the
      // lines again: none and part are open, all is done, and the other
      // asks for nothing. A second test of the lines halved the planner's
      // guess and Partly received's page took 224 ms at large, not 2.
      if (!query.status || query.status === 'open') {
        scope.push(inArray(orders.status, [...OPEN_STATUSES]));
        if (!query.fulfillment) scope.push(sql`not ${inFull()}`);
        else if (query.fulfillment === 'all') scope.push(sql`false`);
      } else if (query.status === 'fulfilled') {
        if (!query.fulfillment) {
          scope.push(sql`(${orders.status} = 'fulfilled' or ${inFull()})`);
        } else if (query.fulfillment !== 'all') {
          scope.push(sql`false`);
        }
      } else if (query.status !== 'all') {
        scope.push(eq(orders.status, query.status));
      }

      const rows = await tx
        .select({
          id: orders.id,
          number: orders.number,
          partnerId: orders.partnerId,
          partnerName: partners.name,
          direction: orders.direction,
          isSample: orders.isSample,
          status: orders.status,
          reference: orders.reference,
          expectedAt: orders.expectedAt,
          createdAt: orders.createdAt,

          lineCount: sql<number>`(
            select count(*)::int from ${orderLines}
            where ${orderLines.orderId} = ${orders.id}
          )`,
          quantityOrdered: sql<string>`(
            select coalesce(sum(${orderLines.quantityOrdered}), 0)::text
            from ${orderLines} where ${orderLines.orderId} = ${orders.id}
          )`,
          quantityFulfilled: sql<string>`(
            select coalesce(sum(${orderLines.quantityFulfilled}), 0)::text
            from ${orderLines} where ${orderLines.orderId} = ${orders.id}
          )`,
          fulfillment: fulfillmentOf(),
          // The kind of record a report made this sale from, so its
          // chip says sold there (review 18); null for any other order.
          reportedKind: sql<LentRecordKind | null>`(
            select r.kind
            from lent_record_sales s
            join lent_records r
              on r.id = s.lent_record_id
              and r.organization_id = ${organizationId}::uuid
            where s.organization_id = ${organizationId}::uuid
              and s.order_id = ${orders.id}
          )`,
        })
        .from(orders)
        // Inner, not left: partner_id is not null and the foreign key
        // restricts deletion, so an order with no partner cannot exist.
        .innerJoin(partners, eq(partners.id, orders.partnerId))
        .where(and(...scope))
        // By id, newest or oldest first, unless sorted: UUIDv7 sorts
        // chronologically (ADR-010), so one column is the cursor. A sort
        // pages by (value, id).
        .orderBy(...paging.orderBy)
        // One extra row, to know whether there is another page without
        // counting the table.
        .limit(limit + 1);

      return pageOf(rows, limit);
    });
  }

  /**
   * The order, its lines, and the partner's name.
   *
   * The name is joined for the same reason the list joins it: a detail page
   * headed by a UUID is a page nobody can read. `fullyReceived` is computed
   * here rather than in the client because comparing two numeric(18,4) values
   * means parsing them into doubles (ADR-025) — Postgres knows the answer and
   * a boolean survives the trip intact.
   *
   * Its lines name their items in the reader's language (ADR-056).
   */
  async findById(
    orderId: string,
    sight: OrderSight,
    locale: Locale,
  ): Promise<OrderDetail> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const places = await linePlaces(tx, organizationId, orderId);
      const [order] = await tx
        .select({
          id: orders.id,
          number: orders.number,
          partnerId: orders.partnerId,
          partnerName: partners.name,
          direction: orders.direction,
          isSample: orders.isSample,
          status: orders.status,
          reference: orders.reference,
          expectedAt: orders.expectedAt,
          note: orders.note,
          pickingNote: orders.pickingNote,
          duplicatedFromId: orders.duplicatedFromId,
          /**
           * The record a report made this sale from (ADR-099, amended, R9,
           * CQ6a), its number, id and kind; null for any other order. One
           * row at most: a sale is reported once.
           */
          reportedFrom: sql<OrderReportedFrom | null>`(
            select json_build_object(
              'lentRecordId', r.id, 'number', r.number, 'kind', r.kind
            )
            from lent_record_sales s
            join lent_records r
              on r.id = s.lent_record_id
              and r.organization_id = ${organizationId}::uuid
            where s.organization_id = ${organizationId}::uuid
              and s.order_id = ${orders.id}
          )`,
          // Where Take a return may put the goods back (CE6, CE13).
          returnToStore: sql<ReturnToStore | null>`${returnToStoreOf(
            organizationId,
            sql`${orders.id}`,
          )}`,
          deliverToId: orders.deliverToId,
          deliverToName: locations.name,

          /**
           * True when no line is short. `bool_and` over zero lines returns
           * null, but an order always has at least one (ADR-027), so the
           * coalesce is belt and braces rather than a real case.
           */
          fullyFulfilled: sql<boolean>`coalesce((
            select bool_and(
              ${orderLines.quantityFulfilled} >= ${lineExpects()}
              or ${orderLines.isClosedShort}
            )
            from ${orderLines} where ${orderLines.orderId} = ${orders.id}
          ), false)`,
          fulfillment: fulfillmentOf(),

          /**
           * One row per currency on the order, not a single total. With a
           * currency per line there is no meaningful sum unless every line
           * agrees, and converting at display time would change the number every
           * day the page is opened (ADR-035).
           *
           * An order in one currency yields one row, which is the common case
           * and reads as a total. A mixed one yields two, which is the truth.
           *
           * Each line rounded to its currency's minor units, then summed, as
           * the purchase order and an invoice do (ADR-035's amendment, #125).
           */
          totals: sql<{ currency: string; amount: string }[]>`coalesce((
          select json_agg(
            json_build_object('currency', t.currency, 'amount', t.amount::text)
            order by t.currency
          )
          from (
            select ${orderLines.currency} as currency,
                   sum(round(
                     ${orderLines.unitPrice} * ${orderLines.quantityOrdered},
                     ${places}
                   )) as amount
            from ${orderLines}
            where ${orderLines.orderId} = ${orders.id}
              and ${orderLines.unitPrice} is not null
            group by ${orderLines.currency}
          ) t
        ), '[]'::json)`,

          /**
           * False when any line is unpriced. The subtotals above then exclude it
           * silently, and a number that quietly omits a line is the one somebody
           * reconciles against.
           */
          totalsComplete: sql<boolean>`not exists (
          select 1 from ${orderLines}
          where ${orderLines.orderId} = ${orders.id}
            and ${orderLines.unitPrice} is null
        )`,

          /**
           * What a sale has billed and given back (ADR-055), summed here so
           * the browser never adds up money. Including tax, from issued
           * documents only: a draft bills nothing yet.
           *
           * A voided invoice counts in both, through the full credit note
           * voiding issued for it (ADR-046), so it nets to nothing and the
           * shipment's new invoice is not counted twice.
           */
          invoiced: sql<string>`coalesce((
            select sum(${invoices.total}) from ${invoices}
            where ${invoices.orderId} = ${orders.id}
              and ${invoices.status} in ('issued', 'voided')
          ), 0)::numeric(18,4)::text`,
          credited: sql<string>`coalesce((
            select sum(${creditNotes.total})
            from ${creditNotes}
            join ${invoices} on ${invoices.id} = ${creditNotes.invoiceId}
            where ${invoices.orderId} = ${orders.id}
          ), 0)::numeric(18,4)::text`,

          // The two above, subtracted here: in JavaScript it would mean
          // parsing both into doubles (ADR-025).
          netInvoiced: sql<string>`(
            coalesce((
              select sum(${invoices.total}) from ${invoices}
              where ${invoices.orderId} = ${orders.id}
                and ${invoices.status} in ('issued', 'voided')
            ), 0)
            - coalesce((
              select sum(${creditNotes.total})
              from ${creditNotes}
              join ${invoices} on ${invoices.id} = ${creditNotes.invoiceId}
              where ${invoices.orderId} = ${orders.id}
            ), 0)
          )::numeric(18,4)::text`,

          /**
           * What is still to be invoiced, before tax: each priced line's
           * price times what will be billed and is on no standing invoice.
           * What will be billed is the ordered quantity, or what shipped on
           * a line closed short (ADR-034). A credit note does not add to
           * it: those goods were billed, and the credit is their own figure.
           *
           * Each line rounded to its currency's minor units, then summed,
           * as `totals` are, so a sale nothing has invoiced has its total
           * still to invoice.
           */
          notInvoiced: sql<string>`coalesce((
            select sum(round(${orderLines.unitPrice} * greatest(
              case when ${orderLines.isClosedShort}
                then ${orderLines.quantityFulfilled}
                else ${orderLines.quantityOrdered}
              end - coalesce((
                select sum(${invoiceLines.quantity})
                from ${invoiceLines}
                join ${invoices} on ${invoices.id} = ${invoiceLines.invoiceId}
                where ${invoiceLines.orderLineId} = ${orderLines.id}
                  and ${invoices.status} = 'issued'
              ), 0),
              0
            ), ${places}))
            from ${orderLines}
            where ${orderLines.orderId} = ${orders.id}
              and ${orderLines.unitPrice} is not null
          ), 0)::text`,

          /**
           * Returns received with no RMA (ADR-047): nobody has yet decided
           * on a credit, a replacement or nothing for them, so they are the
           * loose end an accountant looks for.
           */
          unsettledReturns: sql<number>`(
            select count(*)::int from ${orderReturns}
            where ${orderReturns.orderId} = ${orders.id}
              and ${orderReturns.returnAuthorizationId} is null
          )`,

          /**
           * How many records each of the order's tabs holds (ADR-055), for
           * the counts beside their names. Voided shipments are counted:
           * they stay on the record, struck through.
           */
          shipmentCount: sql<number>`(
            select count(*)::int from ${shipments}
            where ${shipments.orderId} = ${orders.id}
          )`,
          voidedShipmentCount: sql<number>`(
            select count(*)::int from ${shipments}
            where ${shipments.orderId} = ${orders.id}
              and ${shipments.voidedAt} is not null
          )`,
          // A sale's goods that came back, and its return authorizations
          // for whoever may see them, every status, as its Returns tab
          // lists both under one count (#671's 4); a purchase's returns to
          // its supplier, cancelled ones too (ADR-098, R8).
          returnCount: sql<number>`case ${orders.direction}
            when 'purchase' then (
              select count(*)::int from ${supplierReturns}
              where ${supplierReturns.organizationId} = ${orders.organizationId}
                and ${supplierReturns.orderId} = ${orders.id}
            )
            else (
              select count(*)::int from ${orderReturns}
              where ${orderReturns.orderId} = ${orders.id}
            ) + ${
              sight.authorizations
                ? sql`(
                    select count(*)::int from ${returnAuthorizations}
                    where ${returnAuthorizations.organizationId} = ${orders.organizationId}
                      and ${returnAuthorizations.orderId} = ${orders.id}
                  )`
                : sql`0`
            }
          end`,

          /**
           * The order's quantities summed, when every line counts in the same
           * unit (ADR-055): 600 bottles ordered reads as one figure. Null when
           * the units differ, since 600 bottles and 15 kg add up to nothing.
           * Summed here, as everything quantity is (ADR-025).
           */
          quantities: sql<OrderQuantities | null>`(
            select case when count(distinct ${productVariants.unitOfMeasure}) = 1
              then json_build_object(
                'unit', min(${productVariants.unitOfMeasure}),
                'ordered', sum(${orderLines.quantityOrdered})::text,
                'fulfilled', sum(${orderLines.quantityFulfilled})::text,
                'returned', sum(${orderLines.quantityReturned})::text,
                'outstanding', sum(case
                  when ${orderLines.isClosedShort} then 0
                  else greatest(
                    ${lineExpects()} - ${orderLines.quantityFulfilled},
                    0
                  )
                end)::numeric(18,4)::text
              )
            end
            from ${orderLines}
            join ${productVariants}
              on ${productVariants.id} = ${orderLines.variantId}
            where ${orderLines.orderId} = ${orders.id}
          )`,
        })
        .from(orders)
        .innerJoin(partners, eq(partners.id, orders.partnerId))
        // Left: a sale, and a purchase nobody chose a site for, have none.
        .leftJoin(locations, eq(locations.id, orders.deliverToId))
        .where(
          and(
            eq(orders.id, orderId),
            eq(orders.organizationId, organizationId),
          ),
        );

      if (!order)
        throw new NotFoundException(
          t({ id: 'orders.suchOrder', defaultMessage: 'No such order' }),
        );

      const shown = namesIn(locale, organizationId);
      const lines = await tx
        .select({
          id: orderLines.id,
          variantId: orderLines.variantId,
          productId: productVariants.productId,
          sku: orderLines.sku,
          productName: shown.productName,
          variantName: shown.variantName,
          // Live, not snapshotted: a receipt follows the item as it is now.
          tracksLots: productVariants.tracksLots,
          unitOfMeasure: productVariants.unitOfMeasure,
          quantityOrdered: orderLines.quantityOrdered,
          quantityFulfilled: orderLines.quantityFulfilled,
          quantityReturned: orderLines.quantityReturned,

          unitPrice: orderLines.unitPrice,
          currency: orderLines.currency,

          /**
           * Where the price came from (ADR-049): a list, typed by hand, or
           * nothing yet. The list's name is read live — renaming a list is a
           * label change, and the line keeps its own price regardless.
           */
          priceSource: orderLines.priceSource,
          priceListId: orderLines.priceListId,
          priceListName: priceLists.name,

          /**
           * Rounded to its currency's minor units — none for JPY — as the
           * purchase order and an invoice round a line, so the lines add up
           * to the order's totals (ADR-035's amendment, #125).
           */
          lineTotal: sql<string | null>`round(
            ${orderLines.unitPrice} * ${orderLines.quantityOrdered}, ${places}
          )::text`,

          /**
           * No more is coming, and why (ADR-034). The quantities above stay as
           * they are — reducing the ordered amount to what arrived would erase
           * the shortfall, and with it any way to tell a short shipment from an
           * accurate one.
           */
          isClosedShort: orderLines.isClosedShort,
          closedReason: orderLines.closedReason,

          /**
           * What is still to come. Computed here because subtracting two
           * numeric(18,4) values in JS means parsing both into doubles
           * (ADR-025). greatest(…, 0) because an over-receipt is recorded as
           * an unreferenced movement rather than on the line — a negative
           * would be nonsense if that ever changed.
           *
           * Zero on a closed line: outstanding means still expected, and
           * nothing is.
           */
          quantityOutstanding: sql<string>`case
          when ${orderLines.isClosedShort} then 0::numeric(18,4)
          else greatest(
            ${lineExpects()} - ${orderLines.quantityFulfilled}, 0
          )
        end::text`,

          /** Of what is outstanding, what comes to replace goods shipped back. */
          quantityReplacementToCome: sql<string>`(${replacementToCome()})::text`,

          /**
           * What was kept (#25): shipped less returned on a sale, received
           * less shipped back on a purchase. Subtracted here
           * for the reason outstanding is (ADR-025); never below zero, since
           * order_lines_returned_within_fulfilled_check holds Returned to
           * what came or went.
           */
          quantityKept: sql<string>`(
          ${orderLines.quantityFulfilled} - ${orderLines.quantityReturned}
        )::numeric(18,4)::text`,

          /**
           * For hiding the Receive control, which the server refuses with a
           * 409 once a line is full or closed. A boolean rather than leaving
           * the client to compare: it could only do so by parsing, and matching
           * the outstanding string against '0.0000' would break the day the
           * scale changes.
           */
          isComplete: sql<boolean>`
          ${orderLines.quantityFulfilled} >= ${lineExpects()}
          or ${orderLines.isClosedShort}
        `,

          /**
           * Credited on a credit note against this line's invoices (ADR-047),
           * beside Returned: 7 returned and 2 credited shows the 5 nobody
           * has settled. Voiding's full credit notes are left out; they
           * reverse an invoice, not goods that came back.
           */
          quantityCredited: sql<string>`coalesce((
            select sum(${creditNoteLines.quantity})
            from ${creditNoteLines}
            join ${creditNotes}
              on ${creditNotes.id} = ${creditNoteLines.creditNoteId}
            join ${invoiceLines}
              on ${invoiceLines.id} = ${creditNoteLines.invoiceLineId}
            where ${invoiceLines.orderLineId} = ${orderLines.id}
              and not ${creditNotes.isVoid}
          ), 0)::numeric(18,4)::text`,

          /**
           * This line's goods on returns with no RMA, matched by variant: an
           * order holds one line per variant.
           */
          quantityUnsettled: sql<string>`coalesce((
            select sum(${stockMovements.quantity})
            from ${stockMovements}
            join ${orderReturns}
              on ${orderReturns.id} = ${stockMovements.referenceId}
            where ${stockMovements.referenceType} = 'order_return'
              and ${orderReturns.orderId} = ${orderLines.orderId}
              and ${orderReturns.returnAuthorizationId} is null
              and ${stockMovements.variantId} = ${orderLines.variantId}
          ), 0)::numeric(18,4)::text`,
        })
        .from(orderLines)
        .innerJoin(
          productVariants,
          eq(productVariants.id, orderLines.variantId),
        )
        .innerJoin(
          products,
          and(
            eq(products.id, productVariants.productId),
            eq(products.organizationId, organizationId),
          ),
        )
        .leftJoin(priceLists, eq(priceLists.id, orderLines.priceListId))
        .where(
          and(
            eq(orderLines.orderId, orderId),
            eq(orderLines.organizationId, organizationId),
          ),
        )
        .orderBy(desc(orderLines.createdAt));

      /**
       * A sale's invoices and credit notes (ADR-055), for its "Invoices and
       * credits" tab: what was billed and given back, as documents, each
       * with what it covered. Drafts included, marked as such; a credit
       * note is always issued. Read only for whoever is sent them.
       */
      const documented =
        sight.invoices && order.direction === 'sale' && !order.isSample;
      const invoiceRows = documented
        ? await tx
            .select({
              id: invoices.id,
              number: invoices.number,
              status: invoices.status,
              date: invoices.invoiceDate,
              total: invoices.total,
              currency: invoices.currency,
              shippedAt: shipments.createdAt,
              quantity: sql<string>`coalesce((
                  select sum(${invoiceLines.quantity})
                  from ${invoiceLines}
                  where ${invoiceLines.invoiceId} = ${invoices.id}
                ), 0)::numeric(18,4)::text`,
            })
            .from(invoices)
            .innerJoin(shipments, eq(shipments.id, invoices.shipmentId))
            .where(
              and(
                eq(invoices.orderId, orderId),
                eq(invoices.organizationId, organizationId),
              ),
            )
            .orderBy(invoices.createdAt)
        : [];

      const creditRows = documented
        ? await tx
            .select({
              id: creditNotes.id,
              number: creditNotes.number,
              date: creditNotes.creditDate,
              total: creditNotes.total,
              currency: creditNotes.currency,
              reason: creditNotes.reason,
              isVoid: creditNotes.isVoid,
              invoiceNumber: invoices.number,
              quantity: sql<string>`coalesce((
                  select sum(${creditNoteLines.quantity})
                  from ${creditNoteLines}
                  where ${creditNoteLines.creditNoteId} = ${creditNotes.id}
                ), 0)::numeric(18,4)::text`,
            })
            .from(creditNotes)
            .innerJoin(invoices, eq(invoices.id, creditNotes.invoiceId))
            .where(
              and(
                eq(invoices.orderId, orderId),
                eq(creditNotes.organizationId, organizationId),
              ),
            )
            .orderBy(creditNotes.createdAt)
        : [];

      /**
       * Money and settling are a sale's (ADR-055). A purchase records no
       * supplier invoices and a sample is never invoiced, so for them the
       * summary is null rather than a row of zeros that would read as
       * "nothing owed".
       */
      const {
        invoiced,
        credited,
        netInvoiced,
        notInvoiced,
        unsettledReturns,
        shipmentCount,
        voidedShipmentCount,
        returnCount,
        deliverToId,
        deliverToName,
        totals,
        totalsComplete,
        ...rest
      } = order;
      const sale = order.direction === 'sale' && !order.isSample;
      // A sample is picked and shipped as a sale is (ADR-042).
      const print =
        sight.pickLists && order.direction === 'sale'
          ? await latestPrint(tx, organizationId, orderId)
          : null;

      // Named from the catalogue beside the snapshot SKU, as the packing slip
      // does: read by a person, not kept as a record.
      return {
        ...rest,
        deliverTo:
          deliverToId && deliverToName
            ? { id: deliverToId, name: deliverToName }
            : null,
        ...(sight.prices ? { totals, totalsComplete } : {}),
        ...(sight.pickLists
          ? {
              pickList: print
                ? await pickListOf(tx, organizationId, print)
                : null,
            }
          : {}),
        ...(sight.invoices
          ? {
              money: sale
                ? {
                    // One currency per sale (ADR-046 amendment): the
                    // totals' one.
                    currency: totals[0]?.currency ?? null,
                    invoiced,
                    credited,
                    netInvoiced,
                    // The lines' prices, not yet billed.
                    ...(sight.prices ? { notInvoiced } : {}),
                  }
                : null,
              documents: sale
                ? { invoices: invoiceRows, creditNotes: creditRows }
                : null,
            }
          : {}),
        unsettledReturns: sale ? unsettledReturns : 0,
        counts: {
          shipments: shipmentCount,
          voidedShipments: voidedShipmentCount,
          returns: returnCount,
          ...(sight.invoices
            ? { documents: invoiceRows.length + creditRows.length }
            : {}),
        },
        lines: lines.map(
          ({
            productName,
            variantName,
            quantityUnsettled,
            unitPrice,
            currency,
            priceSource,
            priceListId,
            priceListName,
            lineTotal,
            ...line
          }) => ({
            ...line,
            ...(sight.prices
              ? {
                  unitPrice,
                  currency,
                  priceSource,
                  priceListId,
                  priceListName,
                  lineTotal,
                }
              : {}),
            quantityUnsettled: sale ? quantityUnsettled : '0.0000',
            description: itemName(productName, variantName),
          }),
        ),
      };
    });
  }
}
