import { sql } from 'drizzle-orm';
import {
  check,
  index,
  numeric,
  pgTable,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { primaryKey } from './columns';
import { lots } from './lots';
import { organizations } from './organizations';
import { supplierReturnLines } from './supplier-return-lines';

/**
 * The lots of a tracked item going back, and how much of each (ADR-098,
 * R2): on a purchase, only lots that purchase received. Which shelves each
 * leaves from is Ship back's, chosen when the goods go.
 */
export const supplierReturnLots = pgTable(
  'supplier_return_lots',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: a line's lots go with it. */
    supplierReturnLineId: uuid('supplier_return_line_id')
      .notNull()
      .references(() => supplierReturnLines.id, { onDelete: 'cascade' }),

    lotId: uuid('lot_id')
      .notNull()
      .references(() => lots.id, { onDelete: 'restrict' }),

    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
  },
  (t) => [
    check(
      'supplier_return_lots_quantity_positive_check',
      sql`${t.quantity} > 0`,
    ),

    // A lot is on a line once.
    uniqueIndex('supplier_return_lots_line_lot_key').on(
      t.supplierReturnLineId,
      t.lotId,
    ),

    // A lot's returns: what of it is already on one.
    index('supplier_return_lots_org_lot_idx').on(t.organizationId, t.lotId),
  ],
);
