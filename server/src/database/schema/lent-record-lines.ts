import { sql } from 'drizzle-orm';
import {
  check,
  index,
  numeric,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { primaryKey } from './columns';
import { lentRecords } from './lent-records';
import { lots } from './lots';
import { organizations } from './organizations';
import { productVariants } from './product-variants';

/**
 * One item lent, and how many (ADR-099, R2): an item and a quantity, no
 * lot and no shelf, which Hand over chooses (D7a). An item is on a record
 * once, as on a supplier return.
 */
export const lentRecordLines = pgTable(
  'lent_record_lines',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: lines have no meaning without their record. */
    lentRecordId: uuid('lent_record_id')
      .notNull()
      .references(() => lentRecords.id, { onDelete: 'cascade' }),

    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),

    /** Snapshot, as a movement keeps it: what the label said that day. */
    sku: text('sku').notNull(),

    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),

    /**
     * The lot asked for, where Lend… started from a lot's page (ADR-099,
     * D7a, S18a): Hand over proposes it first, as a lot chosen by hand. It
     * holds nothing; other orders may still take that lot. One of the
     * line's item's lots in the same organization, which the service
     * checks; null for every other line. NO ACTION, as a lot is never
     * deleted but with its organization, in the one statement that deletes
     * the line too.
     */
    askedLotId: uuid('asked_lot_id').references(() => lots.id),
  },
  (t) => [
    check('lent_record_lines_quantity_positive_check', sql`${t.quantity} > 0`),

    // An item is on a record once (R2).
    uniqueIndex('lent_record_lines_record_variant_key').on(
      t.lentRecordId,
      t.variantId,
    ),

    // An item's lines, every record's: a save's last statement reads
    // what its codes have on consignment (onConsignmentByItem; #874).
    index('lent_record_lines_org_variant_idx').on(
      t.organizationId,
      t.variantId,
    ),
  ],
);
