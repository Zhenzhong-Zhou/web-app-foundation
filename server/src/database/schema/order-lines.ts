import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  index,
  numeric,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { isCurrencyCode, primaryKey, timestamps } from './columns';
import { orders } from './orders';
import { organizations } from './organizations';
import { priceLists } from './price-lists';
import { productVariants } from './product-variants';

/** Where a line's price came from (ADR-049). Null while it has none. */
export const ORDER_LINE_PRICE_SOURCES = ['list', 'manual'] as const;

/**
 * What was ordered, and how much of it has arrived.
 *
 * Fulfilment is a quantity here rather than a status on the order (ADR-027):
 * receiving against a line writes an ordinary movement with reference_type and
 * reference_id set, and increments this in the same transaction. There is no
 * second ledger and no receipts table — a movement raised by an order is the
 * same row as one entered by hand, with a reference attached.
 */
export const orderLines = pgTable(
  'order_lines',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /**
     * CASCADE, unlike every other foreign key here. A line has no meaning
     * without its order — it is not a record of anything that happened, only
     * of what was asked for. What happened is in the ledger, and those
     * movements survive.
     */
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),

    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),

    /**
     * Snapshot, as movements do (ADR-023). A SKU stays editable, and an order
     * printed last March must keep showing what was on the label at the time
     * while variant_id still resolves to the current row.
     */
    sku: text('sku').notNull(),

    /**
     * numeric, never float, never integer — the same decision quantities got
     * in ADR-025, for the same reason. Ordering 2.75 kg of raw material is
     * ordinary, and node-postgres returns these as strings so no quantity
     * passes through a JS double.
     */
    quantityOrdered: numeric('quantity_ordered', {
      precision: 18,
      scale: 4,
    }).notNull(),

    /**
     * Starts at zero and only ever rises, written by the same transaction that
     * writes the movement. Never edited directly — a correction is another
     * movement, which is what keeps this and the ledger agreeing.
     */
    quantityFulfilled: numeric('quantity_fulfilled', {
      precision: 18,
      scale: 4,
    })
      .notNull()
      .default('0'),

    /**
     * How much came back as customer returns (ADR-043). Beside fulfilled
     * rather than subtracted from it: lowering "shipped" would erase that it
     * shipped, which is the history a recall reads. Written only in the same
     * transaction as the return movements.
     */
    quantityReturned: numeric('quantity_returned', {
      precision: 18,
      scale: 4,
    })
      .notNull()
      .default('0'),

    /**
     * Of Returned, what went back to a purchase's supplier to be replaced
     * (ADR-098, R6, 3a): raised at Ship back for a line that wants
     * Replace, lowered at its undo, in the same transaction as the
     * movements, and never at the replacement's receipt, which Received
     * counts. What the line expects is what was ordered and this, so the
     * replacement comes on the same line. Zero on a sale.
     */
    quantityReturnedToReplace: numeric('quantity_returned_to_replace', {
      precision: 18,
      scale: 4,
    })
      .notNull()
      .default('0'),

    /**
     * What was agreed per unit (ADR-035).
     *
     * Nullable because existing lines have none and one cannot be invented.
     * The line total is computed rather than stored: a third number is free to
     * disagree with the two it came from.
     */
    unitPrice: numeric('unit_price', { precision: 18, scale: 4 }),

    /**
     * ISO 4217, per line rather than per order.
     *
     * A supplier relationship here spans currencies — the previous system
     * carried one per row on both its supplier links and its batches — so an
     * order header currency would force a genuinely mixed order to be split
     * into two documents that are really one. The cost is that an order has
     * subtotals rather than a total (ADR-035).
     */
    currency: char('currency', { length: 3 }),

    /**
     * Where the price came from: a list, when the line was added without
     * one, or typed (ADR-049). Stored, so how a line was priced survives the
     * list changing afterwards.
     */
    priceSource: text('price_source').$type<'list' | 'manual'>(),

    /** The list, when priceSource is 'list'. */
    priceListId: uuid('price_list_id').references(() => priceLists.id, {
      onDelete: 'restrict',
    }),

    /**
     * No more is coming: treat the shortfall as final (ADR-034).
     *
     * The quantities stay as they are. Reducing quantity_ordered to what
     * arrived is the tempting shortcut and it erases the fact that 100 was
     * ordered, so a short shipment stops being distinguishable from an
     * accurate one — the same reason a production run keeps quantity_planned
     * beside quantity_consumed (ADR-032).
     */
    isClosedShort: boolean('is_closed_short').notNull().default(false),

    /**
     * Why. Required by the service when closing, and the thing that makes
     * this different from deleting the line: "supplier discontinued it" is
     * information, a missing row is not.
     */
    closedReason: text('closed_reason'),

    ...timestamps,
  },
  (t) => [
    /**
     * One line per variant per order. Two lines for the same item is a data
     * entry mistake that makes "how much of this did we order" ambiguous, and
     * amending a quantity is what editing the line is for.
     */
    uniqueIndex('order_lines_order_variant_key').on(t.orderId, t.variantId),

    index('order_lines_org_variant_idx').on(t.organizationId, t.variantId),

    /**
     * Open lines only: what holds stock (ADR-045). The hold calculation
     * filters on exactly this predicate, so it reads the lines still open
     * instead of every line the organization ever had and discarding the
     * finished ones, which ADR-051 measured growing with order history:
     * 19,953 lines read for 1,874 open at the small scale. History only
     * grows; open demand does not. Keep the predicate identical to
     * holdsSql's and comingOf's, or Postgres cannot use this index. A line
     * expects what was ordered and what was shipped back to be replaced
     * (ADR-098, R6), the second zero on a sale.
     */
    index('order_lines_still_due_idx')
      .on(t.organizationId, t.variantId)
      .where(
        sql`not ${t.isClosedShort} and ${t.quantityOrdered} + ${t.quantityReturnedToReplace} > ${t.quantityFulfilled}`,
      ),

    /**
     * The same, as the release before ADR-098 reads it, with no
     * replacement in the predicate: kept beside the one above while that
     * release may still serve, so its holds and Coming keep their index
     * through the deploy (ADR-081, review 80). Dropped by the next
     * release's migration.
     */
    index('order_lines_open_idx')
      .on(t.organizationId, t.variantId)
      .where(
        sql`not ${t.isClosedShort} and ${t.quantityOrdered} > ${t.quantityFulfilled}`,
      ),

    check(
      'order_lines_quantity_ordered_positive_check',
      sql`${t.quantityOrdered} > 0`,
    ),

    /**
     * Fulfilment cannot go negative, and cannot exceed what was ordered.
     *
     * The upper bound is a real decision: an over-receipt happens — a supplier
     * ships a full case against a partial order — and this refuses it. The
     * alternative is a line that quietly reports 110% fulfilled, which no
     * screen renders sensibly. Receiving the excess as a movement with no
     * reference keeps the stock honest and the order truthful, and revisiting
     * this is a check constraint change if that proves too strict.
     *
     * What was shipped back to be replaced comes again on the same line
     * (ADR-098, R6): the bound is what was ordered and that.
     */
    check(
      'order_lines_fulfilled_within_ordered_check',
      sql`${t.quantityFulfilled} >= 0 and ${t.quantityFulfilled} <= ${t.quantityOrdered} + ${t.quantityReturnedToReplace}`,
    ),

    // Nothing comes back that did not go out.
    check(
      'order_lines_returned_within_fulfilled_check',
      sql`${t.quantityReturned} >= 0 and ${t.quantityReturned} <= ${t.quantityFulfilled}`,
    ),

    // What goes back to be replaced is part of what went back.
    check(
      'order_lines_replace_within_returned_check',
      sql`${t.quantityReturnedToReplace} >= 0 and ${t.quantityReturnedToReplace} <= ${t.quantityReturned}`,
    ),

    // Zero rather than positive: a free-of-charge line is real — a
    // replacement, a sample — and recording it at zero is more honest than
    // leaving the price blank.
    check(
      'order_lines_unit_price_not_negative_check',
      sql`${t.unitPrice} >= 0`,
    ),

    check(
      'order_lines_currency_format_check',
      sql`${t.currency} is null or ${isCurrencyCode(t.currency)}`,
    ),

    /**
     * A price with no currency is a number with no unit, and a currency with
     * no price says nothing. Neither half is useful alone.
     */
    check(
      'order_lines_price_currency_together_check',
      sql`(${t.unitPrice} is null) = (${t.currency} is null)`,
    ),

    check(
      'order_lines_closed_reason_check',
      sql`${t.isClosedShort} = (${t.closedReason} is not null)`,
    ),

    check(
      'order_lines_price_source_check',
      sql`${t.priceSource} is null or ${t.priceSource} in ('list', 'manual')`,
    ),

    // A list id exactly when the price came from a list. coalesce, because
    // a bare comparison with a null source is null, which a check passes.
    check(
      'order_lines_price_list_shape_check',
      sql`coalesce(${t.priceSource} = 'list', false) = (${t.priceListId} is not null)`,
    ),
  ],
);
