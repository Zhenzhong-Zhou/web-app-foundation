import { sql } from 'drizzle-orm';
import {
  char,
  check,
  date,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { isCurrencyCode, primaryKey } from './columns';
import { organizations } from './organizations';
import { supplierReturns } from './supplier-returns';

/** How the supplier's money came back (ADR-098, 13a). */
export const SUPPLIER_CREDIT_KINDS = [
  'credit_note',
  'refund',
  'off_invoice',
] as const;

export type SupplierCreditKind = (typeof SUPPLIER_CREDIT_KINDS)[number];

/**
 * The supplier's answer in money (ADR-098, R5): one row a currency for the
 * lines that say Credit, with how it came, their reference, its date and
 * its amount before tax, and why it differs from what was expected. A
 * record, not payables (N1): nothing is owed or paid here.
 */
export const supplierReturnCredits = pgTable(
  'supplier_return_credits',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: the answer goes with its return. */
    supplierReturnId: uuid('supplier_return_id')
      .notNull()
      .references(() => supplierReturns.id, { onDelete: 'cascade' }),

    currency: char('currency', { length: 3 }).notNull(),

    kind: text('kind').$type<SupplierCreditKind>().notNull(),

    /** The number on their credit note, refund or invoice. */
    reference: text('reference'),

    /** The day it is dated, YYYY-MM-DD (ADR-052). */
    creditDate: date('credit_date', { mode: 'string' }).notNull(),

    /** Before tax, in the lines' own currency. */
    amount: numeric('amount', { precision: 18, scale: 4 }).notNull(),

    /** Why it differs from what was expected: a restocking fee, freight. */
    note: text('note'),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      'supplier_return_credits_kind_check',
      sql`${t.kind} in ('credit_note', 'refund', 'off_invoice')`,
    ),

    check('supplier_return_credits_currency_check', isCurrencyCode(t.currency)),

    check('supplier_return_credits_amount_check', sql`${t.amount} >= 0`),

    // One row a currency.
    uniqueIndex('supplier_return_credits_return_currency_key').on(
      t.supplierReturnId,
      t.currency,
    ),
  ],
);
