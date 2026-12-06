import { sql } from 'drizzle-orm';
import {
  char,
  check,
  index,
  numeric,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { isCurrencyCode, primaryKey } from './columns';
import { orderLines } from './order-lines';
import { organizations } from './organizations';
import { productVariants } from './product-variants';
import { supplierReturns } from './supplier-returns';

/**
 * Why a line goes back (ADR-098, A4): a fixed six. Other needs the
 * return's note to say why.
 */
export const SUPPLIER_RETURN_REASONS = [
  'damaged',
  'wrong_item',
  'too_many',
  'expired_or_quality',
  'recalled',
  'other',
] as const;

export type SupplierReturnReason = (typeof SUPPLIER_RETURN_REASONS)[number];

/** What a line asks of the supplier, and what they answered (R5). */
export const SUPPLIER_RETURN_ANSWERS = ['credit', 'replace', 'none'] as const;

export type SupplierReturnAnswer = (typeof SUPPLIER_RETURN_ANSWERS)[number];

/**
 * One item going back to a supplier, how much, why, and what is asked for
 * it (ADR-098). An item is on a return once, as on an order; a tracked
 * item's lots, with how much of each, are in supplier_return_lots, and add
 * up to the line's quantity.
 */
export const supplierReturnLines = pgTable(
  'supplier_return_lines',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: lines have no meaning without their return. */
    supplierReturnId: uuid('supplier_return_id')
      .notNull()
      .references(() => supplierReturns.id, { onDelete: 'cascade' }),

    /**
     * The purchase line it goes back against, which held it to what that
     * line received (R2); null on a return with no purchase.
     */
    orderLineId: uuid('order_line_id').references(() => orderLines.id, {
      onDelete: 'restrict',
    }),

    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),

    /** Snapshot, as a movement keeps it: what the label said that day. */
    sku: text('sku').notNull(),

    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),

    reason: text('reason').$type<SupplierReturnReason>().notNull(),

    /** Credit, Replace or Nothing: what the line asks for when raised. */
    answerWanted: text('answer_wanted').$type<SupplierReturnAnswer>().notNull(),

    /** What the supplier answered, once recorded (R5); null until then. */
    answer: text('answer').$type<SupplierReturnAnswer>(),

    /**
     * The price for the credit expected, before tax, kept as raised: the
     * purchase line's, or typed on a return with no purchase, where it may
     * be left empty. Never the cost it leaves at (ADR-098, A1).
     */
    unitPrice: numeric('unit_price', { precision: 18, scale: 4 }),
    currency: char('currency', { length: 3 }),
  },
  (t) => [
    check(
      'supplier_return_lines_quantity_positive_check',
      sql`${t.quantity} > 0`,
    ),

    check(
      'supplier_return_lines_reason_check',
      sql`${t.reason} in ('damaged', 'wrong_item', 'too_many', 'expired_or_quality', 'recalled', 'other')`,
    ),

    check(
      'supplier_return_lines_answer_wanted_check',
      sql`${t.answerWanted} in ('credit', 'replace', 'none')`,
    ),

    check(
      'supplier_return_lines_answer_check',
      sql`${t.answer} is null or ${t.answer} in ('credit', 'replace', 'none')`,
    ),

    check(
      'supplier_return_lines_unit_price_check',
      sql`${t.unitPrice} is null or ${t.unitPrice} >= 0`,
    ),

    // A price is in a currency, and a currency prices something.
    check(
      'supplier_return_lines_price_currency_check',
      sql`(${t.unitPrice} is null) = (${t.currency} is null)
          and (${t.currency} is null or ${isCurrencyCode(t.currency)})`,
    ),

    // An item is on a return once (R2).
    uniqueIndex('supplier_return_lines_return_variant_key').on(
      t.supplierReturnId,
      t.variantId,
    ),

    // "What is already on returns" for a purchase line.
    index('supplier_return_lines_org_order_line_idx')
      .on(t.organizationId, t.orderLineId)
      .where(sql`${t.orderLineId} is not null`),
  ],
);
