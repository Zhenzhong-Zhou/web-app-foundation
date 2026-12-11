import { sql } from 'drizzle-orm';
import {
  check,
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
import { organizations } from './organizations';
import { stockMovements } from './stock-movements';
import { users } from './users';

/**
 * How goods came back (ADR-099, R4, E1): as they left, or damaged, with
 * what is wrong.
 */
export const TAKE_BACK_CONDITIONS = ['good', 'damaged'] as const;

export type TakeBackCondition = (typeof TAKE_BACK_CONDITIONS)[number];

/**
 * One take-back on a lent record (ADR-099, R4): goods come back on several
 * days, each day's a row, who recorded it and when. What came back, by lot
 * and shelf, is in lent_record_take_back_lots.
 *
 * Undo the last take-back (E11) keeps the row, with who undid it, when and
 * why, as a hand-over undone is kept; what an undone take-back brought
 * back no longer counts as back. Written once, then undone at most once:
 * no updated_at.
 */
export const lentRecordTakeBacks = pgTable(
  'lent_record_take_backs',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: its take-backs go with the record. */
    lentRecordId: uuid('lent_record_id')
      .notNull()
      .references(() => lentRecords.id, { onDelete: 'cascade' }),

    takenBy: uuid('taken_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),

    undoneAt: timestamp('undone_at', { withTimezone: true }),
    undoneBy: uuid('undone_by').references(() => users.id, {
      onDelete: 'restrict',
    }),
    /** Why it was undone: free text, kept here, never in the audit payload. */
    undoReason: text('undo_reason'),
  },
  (t) => [
    check(
      'lent_record_take_backs_undone_shape_check',
      sql`(${t.undoneAt} is null) = (${t.undoneBy} is null)
          and (${t.undoneAt} is null) = (${t.undoReason} is null)`,
    ),

    // A record's take-backs, the last standing one first: its page, the
    // figures and Undo the last take-back.
    index('lent_record_take_backs_record_idx').on(t.lentRecordId),
  ],
);

/**
 * What came back on a take-back (ADR-099, R4, E1): one row for each lot
 * onto each shelf in each condition, the movement that carried it from the
 * holder's place, and how many. Still with them is what left
 * (lent_record_lots) less what is back here, the undone take-backs left
 * out; its undo reverses these movements by their ids (#825's 31).
 *
 * The lot is null for an item without lots; Start tracking lots writes its
 * start lot onto such a row, as onto what left, so a lot's figures on the
 * record add up (S2a).
 */
export const lentRecordTakeBackLots = pgTable(
  'lent_record_take_back_lots',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: what came back goes with its take-back. */
    takeBackId: uuid('take_back_id')
      .notNull()
      .references(() => lentRecordTakeBacks.id, { onDelete: 'cascade' }),

    /**
     * RESTRICT: a line a past part names stays, so an undone part never
     * leaves History with it; Edit refuses to remove it (review 2).
     */
    lentRecordLineId: uuid('lent_record_line_id')
      .notNull()
      .references(() => lentRecordLines.id, { onDelete: 'restrict' }),

    lotId: uuid('lot_id').references(() => lots.id, { onDelete: 'restrict' }),

    condition: text('condition').$type<TakeBackCondition>().notNull(),

    /** What is wrong, required for Damaged; also the movement's note. */
    note: text('note'),

    /** The take-back's own transfer, from the holder's place to the shelf. */
    movementId: uuid('movement_id')
      .notNull()
      .references(() => stockMovements.id, { onDelete: 'restrict' }),

    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
  },
  (t) => [
    check(
      'lent_record_take_back_lots_quantity_positive_check',
      sql`${t.quantity} > 0`,
    ),

    check(
      'lent_record_take_back_lots_condition_check',
      sql`${t.condition} in ('good', 'damaged')`,
    ),

    // Damaged says what is wrong (E1).
    check(
      'lent_record_take_back_lots_damaged_note_check',
      sql`${t.condition} <> 'damaged'
          or (${t.note} is not null and length(btrim(${t.note})) > 0)`,
    ),

    // A movement carries one row.
    uniqueIndex('lent_record_take_back_lots_movement_key').on(t.movementId),

    // A take-back's lots, for its undo.
    index('lent_record_take_back_lots_take_back_idx').on(t.takeBackId),

    // A line's lots back, for the record's figures.
    index('lent_record_take_back_lots_line_idx').on(t.lentRecordLineId),
  ],
);
