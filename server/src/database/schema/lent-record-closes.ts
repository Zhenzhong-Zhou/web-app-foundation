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
 * What became of goods that will not come back (ADR-099, R5): lost or
 * damaged, a correction out of the holder's place, or handed out, a
 * sample out of it.
 */
export const CLOSE_OUTCOMES = ['lost', 'damaged', 'handed_out'] as const;

export type CloseOutcome = (typeof CLOSE_OUTCOMES)[number];

/**
 * One close on a lent record (ADR-099, R5): what will not come back,
 * written off or handed out, who recorded it and when. What it closed, by
 * lot, is in lent_record_close_lots.
 *
 * Its undo keeps the row, with who undid it, when and why, as an undone
 * take-back is kept; what an undone close took no longer counts as
 * closed. Written once, then undone at most once: no updated_at.
 */
export const lentRecordCloses = pgTable(
  'lent_record_closes',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: its closes go with the record. */
    lentRecordId: uuid('lent_record_id')
      .notNull()
      .references(() => lentRecords.id, { onDelete: 'cascade' }),

    closedBy: uuid('closed_by')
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
      'lent_record_closes_undone_shape_check',
      sql`(${t.undoneAt} is null) = (${t.undoneBy} is null)
          and (${t.undoneAt} is null) = (${t.undoReason} is null)`,
    ),

    // A record's closes: its page, the figures and the undo.
    index('lent_record_closes_record_idx').on(t.lentRecordId),
  ],
);

/**
 * What a close took (ADR-099, R5): one row for each lot of each line, how
 * it ended, what was said of it, the movement that took it out of the
 * holder's place, and how many. Still with them is what left
 * (lent_record_lots) less what is back less what is closed here, the
 * undone closes left out; the undo names each of these movements as the
 * one it reverses (S13a).
 *
 * The lot is null for an item without lots; Start tracking lots writes its
 * start lot onto such a row, as onto what left, so a lot's figures on the
 * record add up (S2a).
 */
export const lentRecordCloseLots = pgTable(
  'lent_record_close_lots',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: what a close took goes with it. */
    closeId: uuid('close_id')
      .notNull()
      .references(() => lentRecordCloses.id, { onDelete: 'cascade' }),

    /**
     * RESTRICT: a line a past part names stays, so an undone part never
     * leaves History with it; Edit refuses to remove it (review 2).
     */
    lentRecordLineId: uuid('lent_record_line_id')
      .notNull()
      .references(() => lentRecordLines.id, { onDelete: 'restrict' }),

    lotId: uuid('lot_id').references(() => lots.id, { onDelete: 'restrict' }),

    outcome: text('outcome').$type<CloseOutcome>().notNull(),

    /**
     * What happened: required for lost or damaged, as a correction's note
     * is; also the movement's note.
     */
    note: text('note'),

    /** The close's own movement out of the holder's place. */
    movementId: uuid('movement_id')
      .notNull()
      .references(() => stockMovements.id, { onDelete: 'restrict' }),

    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
  },
  (t) => [
    check(
      'lent_record_close_lots_quantity_positive_check',
      sql`${t.quantity} > 0`,
    ),

    check(
      'lent_record_close_lots_outcome_check',
      sql`${t.outcome} in ('lost', 'damaged', 'handed_out')`,
    ),

    // Lost or damaged says what happened, as Correct the count does.
    check(
      'lent_record_close_lots_note_check',
      sql`${t.outcome} = 'handed_out'
          or (${t.note} is not null and length(btrim(${t.note})) > 0)`,
    ),

    // A movement carries one row.
    uniqueIndex('lent_record_close_lots_movement_key').on(t.movementId),

    // A close's lots, for its undo.
    index('lent_record_close_lots_close_idx').on(t.closeId),

    // A line's lots closed, for the record's figures.
    index('lent_record_close_lots_line_idx').on(t.lentRecordLineId),
  ],
);
