import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { primaryKey, timestamps, trigramIndex } from './columns';
import { orders } from './orders';
import { organizations } from './organizations';
import { partners } from './partners';
import { users } from './users';

/**
 * A supplier return's four statuses (ADR-098): Open, raised and editable;
 * Sent, shipped back and waiting for the supplier; Closed, once every line
 * has its answer; Cancelled, only from Open.
 */
export const SUPPLIER_RETURN_STATUSES = [
  'open',
  'sent',
  'closed',
  'cancelled',
] as const;

export type SupplierReturnStatus = (typeof SUPPLIER_RETURN_STATUSES)[number];

/**
 * Goods going back to a supplier (ADR-098): raised first, when nothing
 * moves, then shipped back, when stock falls, then answered.
 *
 * Its own document, beside a customer's return authorization rather than a
 * kind of it: what it is raised against (what a purchase received), who it
 * goes to and what is owed back all differ. Its lines are in
 * supplier_return_lines, their lots in supplier_return_lots, and the
 * supplier's answer in money in supplier_return_credits.
 */
export const supplierReturns = pgTable(
  'supplier_returns',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** From the supplier_return series: SR-000001. Given when raised. */
    number: text('number').notNull(),

    /** Who the goods go back to: the purchase's partner, or one chosen. */
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => partners.id, { onDelete: 'restrict' }),

    /**
     * The purchase it is raised against; null for stock that came with no
     * order here (ADR-098, 2b), received by hand or loaded from before.
     */
    orderId: uuid('order_id').references(() => orders.id, {
      onDelete: 'restrict',
    }),

    /**
     * The supplier's own number for this return, their RMA, when they gave
     * one. Optional, and added later as often as not (10a).
     */
    supplierReturnNumber: text('supplier_return_number'),

    status: text('status')
      .$type<SupplierReturnStatus>()
      .notNull()
      .default('open'),

    note: text('note'),

    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    /** Set together, once every line has its answer (R5). */
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedBy: uuid('closed_by').references(() => users.id, {
      onDelete: 'restrict',
    }),

    /** Set together, once, when cancelled while still open. */
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledBy: uuid('cancelled_by').references(() => users.id, {
      onDelete: 'restrict',
    }),

    /**
     * The ship back's details, free text as a shipment's are, each optional
     * (R3): given at Ship back and corrected afterwards while the return is
     * not cancelled, as Edit shipment details does a shipment's (ADR-097,
     * S15a). Collected by is the name on the signed paper.
     */
    carrier: text('carrier'),
    trackingNumber: text('tracking_number'),
    collectedBy: text('collected_by'),

    /**
     * Its ship back, when and by whom (R3): set at Ship back, and kept
     * when it is undone, so the record stays, struck through, with who
     * undid it, when and why (R4), as a voided shipment's does. A second
     * ship back after an undo writes both again, the undo cleared.
     */
    shippedAt: timestamp('shipped_at', { withTimezone: true }),
    shippedBy: uuid('shipped_by').references(() => users.id, {
      onDelete: 'restrict',
    }),

    undoneAt: timestamp('undone_at', { withTimezone: true }),
    undoneBy: uuid('undone_by').references(() => users.id, {
      onDelete: 'restrict',
    }),
    /** Why it was undone: free text, kept here, never in the audit payload. */
    undoReason: text('undo_reason'),

    // Its status and fields change, so it needs updated_at, and the
    // trigger with it.
    ...timestamps,
  },
  (t) => [
    check(
      'supplier_returns_status_check',
      sql`${t.status} in ('open', 'sent', 'closed', 'cancelled')`,
    ),

    check(
      'supplier_returns_supplier_return_number_not_blank_check',
      sql`${t.supplierReturnNumber} is null or length(btrim(${t.supplierReturnNumber})) > 0`,
    ),

    check(
      'supplier_returns_closed_shape_check',
      sql`(${t.status} = 'closed') = (${t.closedAt} is not null)
          and (${t.closedAt} is null) = (${t.closedBy} is null)`,
    ),

    check(
      'supplier_returns_cancelled_shape_check',
      sql`(${t.status} = 'cancelled') = (${t.cancelledAt} is not null)
          and (${t.cancelledAt} is null) = (${t.cancelledBy} is null)`,
    ),

    // Sent and closed have shipped back, and their ship back stands; an
    // open return has none, or one undone.
    check(
      'supplier_returns_shipped_shape_check',
      sql`(${t.shippedAt} is null) = (${t.shippedBy} is null)
          and (${t.undoneAt} is null) = (${t.undoneBy} is null)
          and (${t.undoneAt} is null) = (${t.undoReason} is null)
          and (${t.undoneAt} is null or ${t.shippedAt} is not null)
          and (${t.status} not in ('sent', 'closed')
               or (${t.shippedAt} is not null and ${t.undoneAt} is null))
          and (${t.status} <> 'open'
               or ${t.shippedAt} is null or ${t.undoneAt} is not null)`,
    ),

    uniqueIndex('supplier_returns_org_number_key').on(
      t.organizationId,
      t.number,
    ),

    // Search by either number (ADR-056), as trigramIndex builds them.
    trigramIndex(
      'supplier_returns_number_trgm_idx',
      t.organizationId,
      t.number,
    ),
    trigramIndex(
      'supplier_returns_supplier_return_number_trgm_idx',
      t.organizationId,
      t.supplierReturnNumber,
    ),

    // A purchase's returns, on its page. Partial: most have one, some none.
    index('supplier_returns_org_order_idx')
      .on(t.organizationId, t.orderId)
      .where(sql`${t.orderId} is not null`),

    // What waits, by status: the list's quick filters.
    index('supplier_returns_org_status_idx').on(t.organizationId, t.status),

    // A supplier's returns.
    index('supplier_returns_org_partner_idx').on(t.organizationId, t.partnerId),
  ],
);
