import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  numeric,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { primaryKey } from './columns';
import { locations } from './locations';
import { lots } from './lots';
import { orderLines } from './order-lines';
import { orders } from './orders';
import { organizations } from './organizations';
import { users } from './users';

/**
 * A pick list as printed for a sale (ADR-097, R6, R8): the place it was
 * picked from, which print of the order it is, who printed it and when.
 * Every print is kept, numbered within its order, and Ship follows the
 * latest; its lines are pick_list_lines.
 *
 * Immutable, like a shipment: created_at and no updated_at. Printing again
 * is a new row, never a change to this one.
 */
export const pickLists = pgTable(
  'pick_lists',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** RESTRICT, as a shipment's order: orders are cancelled, never deleted. */
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),

    /**
     * The place chosen to pick from: a shelf, or a site or zone whose
     * shelves the lines name. RESTRICT, as a shipment's: places are
     * retired, never deleted.
     */
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'restrict' }),

    /** Which print of its order: 1, 2, and so on, never reused. */
    number: integer('number').notNull(),

    /** RESTRICT, as orders and movements: ADR-012 anonymises, never deletes. */
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    // One number once per order, and the latest print read by it.
    uniqueIndex('pick_lists_order_number_key').on(t.orderId, t.number),
    check('pick_lists_number_check', sql`${t.number} > 0`),
  ],
);

/**
 * One line of a print (ADR-097, R6): what to take of an order line, from
 * one shelf, of one lot or of stock with no lot, in the printed order
 * (`position`, the shelves' path order).
 *
 * A row with no shelf is what of the line could not be picked when the
 * list was printed, which the list says at its top: no lot either. Read
 * by the list again later as it was printed, and never by Ship.
 */
export const pickListLines = pgTable(
  'pick_list_lines',
  {
    id: primaryKey(),

    // Denormalised from the print, as lots has it from the variant:
    // TenantDb scopes this table, and the export reads it (ADR-070).
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: a print's lines are kept as long as the print. */
    pickListId: uuid('pick_list_id')
      .notNull()
      .references(() => pickLists.id, { onDelete: 'cascade' }),

    /** The line of the order, and through it the item. */
    orderLineId: uuid('order_line_id')
      .notNull()
      .references(() => orderLines.id, { onDelete: 'restrict' }),

    /** Null for stock with no lot, and for what could not be picked. */
    lotId: uuid('lot_id').references(() => lots.id, { onDelete: 'restrict' }),

    /** The shelf it is taken from; null for what could not be picked. */
    locationId: uuid('location_id').references(() => locations.id, {
      onDelete: 'restrict',
    }),

    /** numeric(18,4), as every quantity (ADR-025). */
    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),

    /** Its place in the printed list, from 1. */
    position: integer('position').notNull(),
  },
  (t) => [
    // A print's lines, read in order.
    index('pick_list_lines_pick_list_idx').on(t.pickListId, t.position),
    // The lookup the RESTRICT key runs when a draft's line is removed.
    index('pick_list_lines_order_line_idx').on(t.orderLineId),
    check('pick_list_lines_quantity_check', sql`${t.quantity} > 0`),
    // A lot is always taken from a shelf.
    check(
      'pick_list_lines_lot_has_shelf_check',
      sql`${t.lotId} is null or ${t.locationId} is not null`,
    ),
  ],
);
