import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { primaryKey } from './columns';
import { lentRecordLines } from './lent-record-lines';
import { lentRecords } from './lent-records';
import { lots } from './lots';
import { orders } from './orders';
import { organizations } from './organizations';
import { shipments } from './shipments';
import { stockMovements } from './stock-movements';
import { users } from './users';

/**
 * A sale a store reported on a consignment record (ADR-099, amended, R4,
 * CE1): the confirmed sale Report sold made, its one shipment out of the
 * store's place, the store's own report number and the day it sold
 * through, who recorded it and when. What it took, by line and lot, is in
 * lent_record_sale_lots.
 *
 * Never undone here: a wrong report is undone by voiding its shipment
 * (R5), and a sale whose shipment is voided counts as nothing sold. Written
 * once: no updated_at.
 */
export const lentRecordSales = pgTable(
  'lent_record_sales',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: its sales go with the record. */
    lentRecordId: uuid('lent_record_id')
      .notNull()
      .references(() => lentRecords.id, { onDelete: 'cascade' }),

    /** The sale order Report sold made, to the store. */
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),

    /** Its one shipment, out of the store's place. */
    shipmentId: uuid('shipment_id')
      .notNull()
      .references(() => shipments.id, { onDelete: 'restrict' }),

    /**
     * The store's own number for its report, as typed; never refused when
     * recorded before for the store, only said (CE10). Out of the audit
     * payload (ADR-018).
     */
    reportNumber: text('report_number'),

    /** The last day the store's report covers, YYYY-MM-DD (ADR-052). */
    soldThrough: date('sold_through', { mode: 'string' }).notNull(),

    reportedBy: uuid('reported_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      'lent_record_sales_report_number_not_blank_check',
      sql`${t.reportNumber} is null or length(btrim(${t.reportNumber})) > 0`,
    ),

    // A sale is reported once, and its shipment is its own.
    uniqueIndex('lent_record_sales_order_key').on(t.orderId),
    uniqueIndex('lent_record_sales_shipment_key').on(t.shipmentId),

    // A record's sales: its figures and its page.
    index('lent_record_sales_record_idx').on(t.lentRecordId),

    // A report number recorded before for the store (CE10).
    index('lent_record_sales_org_report_number_idx')
      .on(t.organizationId, t.reportNumber)
      .where(sql`${t.reportNumber} is not null`),
  ],
);

/**
 * What a reported sale took (ADR-099, amended, R4): one row for each lot of
 * each of the record's lines, the shipment's movement that carried it out
 * of the store's place, and how many. Sold is these rows, a voided
 * shipment's left out; still with them is what left less back, closed and
 * sold (recordLots).
 *
 * The lot is null for an item without lots, as on what left.
 */
export const lentRecordSaleLots = pgTable(
  'lent_record_sale_lots',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: what a sale took goes with it. */
    saleId: uuid('sale_id')
      .notNull()
      .references(() => lentRecordSales.id, { onDelete: 'cascade' }),

    /**
     * RESTRICT: a line a past part names stays, so a voided sale never
     * leaves History with it; Edit refuses to remove it (review 2).
     */
    lentRecordLineId: uuid('lent_record_line_id')
      .notNull()
      .references(() => lentRecordLines.id, { onDelete: 'restrict' }),

    lotId: uuid('lot_id').references(() => lots.id, { onDelete: 'restrict' }),

    /** The shipment's own movement out of the store's place. */
    movementId: uuid('movement_id')
      .notNull()
      .references(() => stockMovements.id, { onDelete: 'restrict' }),

    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
  },
  (t) => [
    check(
      'lent_record_sale_lots_quantity_positive_check',
      sql`${t.quantity} > 0`,
    ),

    // A movement carries one row.
    uniqueIndex('lent_record_sale_lots_movement_key').on(t.movementId),

    // A sale's lots.
    index('lent_record_sale_lots_sale_idx').on(t.saleId),

    // A line's lots sold, for the record's figures.
    index('lent_record_sale_lots_line_idx').on(t.lentRecordLineId),
  ],
);
