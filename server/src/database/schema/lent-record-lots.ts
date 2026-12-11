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
import { lentRecordLines } from './lent-record-lines';
import { lots } from './lots';
import { organizations } from './organizations';
import { stockMovements } from './stock-movements';

/**
 * What left on a lent record's line at Hand over (ADR-099, R3, D7a): one
 * row for each lot from each shelf, the movement that carried it to the
 * holder's place, and how many. Undo hand-over reverses those movements by
 * their ids (#825's 31), never matched by the order of their times, and
 * removes the rows; the record's page reads its lots from here, and the
 * test that walks every record holds the stock at each holder's place to
 * them (E10).
 *
 * The lot is null for an item without lots; Start tracking lots writes its
 * start lot onto such a row while the goods are still with the holder
 * (S2a).
 */
export const lentRecordLots = pgTable(
  'lent_record_lots',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: what left goes with its line. */
    lentRecordLineId: uuid('lent_record_line_id')
      .notNull()
      .references(() => lentRecordLines.id, { onDelete: 'cascade' }),

    lotId: uuid('lot_id').references(() => lots.id, { onDelete: 'restrict' }),

    /** The hand-over's own transfer, from the shelf to the holder's place. */
    movementId: uuid('movement_id')
      .notNull()
      .references(() => stockMovements.id, { onDelete: 'restrict' }),

    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
  },
  (t) => [
    check('lent_record_lots_quantity_positive_check', sql`${t.quantity} > 0`),

    // A movement carries one row.
    uniqueIndex('lent_record_lots_movement_key').on(t.movementId),

    // A line's lots, for the record's page and the undo.
    index('lent_record_lots_line_idx').on(t.lentRecordLineId),

    // A lot's lent goods: Start tracking lots and a lot's trace.
    index('lent_record_lots_org_lot_idx')
      .on(t.organizationId, t.lotId)
      .where(sql`${t.lotId} is not null`),
  ],
);
