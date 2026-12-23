import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { primaryKey } from './columns';
import { countSheets } from './count-sheets';
import { locations } from './locations';
import { lots } from './lots';
import { organizations } from './organizations';
import { productVariants } from './product-variants';
import { stockMovements } from './stock-movements';
import { users } from './users';

/**
 * Why a count differs from its book (ADR-101, R16): Correct the count's
 * own reasons, which a correction keeps as its reason_detail.
 */
export const COUNT_SHEET_WHYS = [
  'miscount',
  'damaged',
  'expired',
  'lost',
  'found',
] as const;

export type CountSheetWhy = (typeof COUNT_SHEET_WHYS)[number];

/**
 * One item, and its lot, at one shelf of a count sheet's place (ADR-101):
 * the book quantity it was listed with, and what was counted. Quantities
 * are numeric and travel as strings, as stock_levels' does (ADR-025).
 */
export const countSheetLines = pgTable(
  'count_sheet_lines',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: lines have no meaning without their sheet. */
    countSheetId: uuid('count_sheet_id')
      .notNull()
      .references(() => countSheets.id, { onDelete: 'cascade' }),

    /** The shelf: the sheet's own place, or one under it. */
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'restrict' }),

    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'restrict' }),

    /** Null for an item without lots. */
    lotId: uuid('lot_id').references(() => lots.id, { onDelete: 'restrict' }),

    /** Snapshot: the unit both quantities were in when it was listed. */
    unitOfMeasure: text('unit_of_measure').notNull(),

    /**
     * What the stock said, and when it was read: at the start, and again
     * at each Count again (J2). Zero, as of the start, on a line added for
     * stock found that the sheet did not list (R17). Never in a read of a
     * sheet being counted (R3).
     */
    bookQuantity: numeric('book_quantity', {
      precision: 18,
      scale: 4,
    }).notNull(),
    bookReadAt: timestamp('book_read_at', { withTimezone: true }).notNull(),

    /**
     * Whether a count may be typed while the sheet is Counting (J4): every
     * line at first, and after a Count again only those it sent back. Its
     * own column, since a line counted again in an earlier round is not to
     * be typed in this one.
     */
    toCount: boolean('to_count').notNull().default(true),

    /** Null is Not counted, never zero (R4); zero is a count. */
    countedQuantity: numeric('counted_quantity', { precision: 18, scale: 4 }),
    countedBy: uuid('counted_by').references(() => users.id, {
      onDelete: 'restrict',
    }),
    countedAt: timestamp('counted_at', { withTimezone: true }),

    /** Sent back once or more by Count again (J3). */
    countedAgain: boolean('counted_again').notNull().default(false),

    /**
     * The line's first count, kept as it is sent back (R18) and beside the
     * one that stands from then on, however often it is sent back; null
     * where it was never sent back with a count. Never in a read of a sheet
     * being counted (J1).
     */
    firstCountedQuantity: numeric('first_counted_quantity', {
      precision: 18,
      scale: 4,
    }),

    /**
     * Why it differs, chosen at review, and a note with it (R16). Null
     * where nobody chose: Submit then writes Miscount for a shortage and
     * Found for an overage. Cleared as the line is sent back, since the
     * difference it was about is gone.
     */
    why: text('why').$type<CountSheetWhy>(),
    whyNote: text('why_note'),

    /** The correction Submit wrote; null where the count met the book. */
    movementId: uuid('movement_id').references(() => stockMovements.id, {
      onDelete: 'restrict',
    }),
  },
  (t) => [
    check(
      'count_sheet_lines_book_non_negative_check',
      sql`${t.bookQuantity} >= 0`,
    ),

    check(
      'count_sheet_lines_counted_non_negative_check',
      sql`${t.countedQuantity} >= 0`,
    ),

    // Kept only as a line is sent back.
    check(
      'count_sheet_lines_first_counted_check',
      sql`${t.firstCountedQuantity} is null
          or (${t.firstCountedQuantity} >= 0 and ${t.countedAgain})`,
    ),

    // A count carries who and when; a line not counted carries neither.
    check(
      'count_sheet_lines_counted_shape_check',
      sql`(${t.countedQuantity} is null) = (${t.countedBy} is null)
          and (${t.countedQuantity} is null) = (${t.countedAt} is null)`,
    ),

    // Only a count that differs from its book is corrected. A comparison
    // with null is null, which a check lets through, so null is named.
    check(
      'count_sheet_lines_movement_check',
      sql`${t.movementId} is null
          or (${t.countedQuantity} is not null and ${t.countedQuantity} <> ${t.bookQuantity})`,
    ),

    check(
      'count_sheet_lines_why_check',
      sql`${t.why} in ('miscount', 'damaged', 'expired', 'lost', 'found')`,
    ),

    // Only a difference has a why, and only a why a note. A comparison
    // with null is null, which a check lets through, so null is named.
    check(
      'count_sheet_lines_why_shape_check',
      sql`(${t.why} is null and ${t.whyNote} is null)
          or (${t.why} is not null and ${t.countedQuantity} is not null
            and ${t.countedQuantity} <> ${t.bookQuantity})`,
    ),

    // One line for a shelf, item and lot, no lot being one of them, as
    // stock_levels has one row for each. The sheet leads, so its lines
    // are read by it too.
    unique('count_sheet_lines_sheet_location_variant_lot_key')
      .on(t.countSheetId, t.locationId, t.variantId, t.lotId)
      .nullsNotDistinct(),

    // A movement corrects one line.
    uniqueIndex('count_sheet_lines_movement_key').on(t.movementId),
  ],
);
