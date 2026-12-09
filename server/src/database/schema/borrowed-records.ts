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

import { primaryKey, timestamps, trigramIndex } from './columns';
import { locations } from './locations';
import { organizations } from './organizations';
import { partners } from './partners';
import { productVariants } from './product-variants';
import { users } from './users';

/**
 * A borrowed record's two statuses (ADR-099, R7): Borrowed, while any of
 * it is still here; Closed, once nothing is, each part given back or lost
 * or damaged here. It closes itself.
 */
export const BORROWED_RECORD_STATUSES = ['borrowed', 'closed'] as const;

export type BorrowedRecordStatus = (typeof BORROWED_RECORD_STATUSES)[number];

/**
 * Why another party's goods are here (ADR-099, R7, E12): a fixed four,
 * Other with a note, as a lent record's why. Named apart from a lent
 * record's, so the Activity log reads each in its own words.
 */
export const BORROWED_PURPOSES = [
  'to_use',
  'repair_or_test',
  'to_show',
  'other',
] as const;

export type BorrowedPurpose = (typeof BORROWED_PURPOSES)[number];

/** How a part of a borrowed record ended (R7, E6). */
export const BORROWED_OUTCOMES = ['given_back', 'lost_or_damaged'] as const;

export type BorrowedOutcome = (typeof BORROWED_OUTCOMES)[number];

/**
 * Another party's goods kept here (ADR-099, R7, Q2a): a record outside
 * stock, never a movement, On hand or value, as ADR-042 keeps what was
 * never the organization's out of the ledger. From a partner, why, the
 * day to give them back, and how they arrived, as ISO 9001's clause 8.5.3
 * asks for property that belongs to others. Its lines are in
 * borrowed_record_lines; each part given back, or lost or damaged here,
 * in borrowed_record_settlements.
 */
export const borrowedRecords = pgTable(
  'borrowed_records',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** From the borrowed_record series: BW-000001. Given when recorded. */
    number: text('number').notNull(),

    /** Whose goods they are. */
    partnerId: uuid('partner_id')
      .notNull()
      .references(() => partners.id, { onDelete: 'restrict' }),

    purpose: text('purpose').$type<BorrowedPurpose>().notNull(),

    /** Whom to call about the goods: a name and a number, as typed. */
    contact: text('contact'),

    /** The one day to give them back (A2), YYYY-MM-DD. */
    giveBackBy: date('give_back_by', { mode: 'string' }).notNull(),

    /** The owner's own number for the loan. */
    theirReference: text('their_reference'),

    /** How the goods were when they arrived (E6), as typed. */
    conditionOnArrival: text('condition_on_arrival'),

    note: text('note'),

    status: text('status')
      .$type<BorrowedRecordStatus>()
      .notNull()
      .default('borrowed'),

    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    // Its status changes, so it needs updated_at, and the trigger with it.
    ...timestamps,
  },
  (t) => [
    check(
      'borrowed_records_status_check',
      sql`${t.status} in ('borrowed', 'closed')`,
    ),

    check(
      'borrowed_records_purpose_check',
      sql`${t.purpose} in ('to_use', 'repair_or_test', 'to_show', 'other')`,
    ),

    check(
      'borrowed_records_their_reference_not_blank_check',
      sql`${t.theirReference} is null or length(btrim(${t.theirReference})) > 0`,
    ),

    check(
      'borrowed_records_condition_not_blank_check',
      sql`${t.conditionOnArrival} is null
          or length(btrim(${t.conditionOnArrival})) > 0`,
    ),

    uniqueIndex('borrowed_records_org_number_key').on(
      t.organizationId,
      t.number,
    ),

    // Search by number (ADR-056), as trigramIndex builds it.
    trigramIndex(
      'borrowed_records_number_trgm_idx',
      t.organizationId,
      t.number,
    ),

    // What is still here, by status: the list's filters and Home's tile.
    index('borrowed_records_org_status_idx').on(t.organizationId, t.status),

    // A partner's records.
    index('borrowed_records_org_partner_idx').on(t.organizationId, t.partnerId),
  ],
);

/**
 * One thing borrowed, and how many (ADR-099, R7, A6): an item of ours, or
 * a few words where it is none; its lot or serial as printed on it; and
 * the place it is kept, so a count does not take it for ours. The same
 * item may be on two lines, two serials of one machine.
 */
export const borrowedRecordLines = pgTable(
  'borrowed_record_lines',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: lines have no meaning without their record. */
    borrowedRecordId: uuid('borrowed_record_id')
      .notNull()
      .references(() => borrowedRecords.id, { onDelete: 'cascade' }),

    /** The item, where it is one of ours; null for words. */
    variantId: uuid('variant_id').references(() => productVariants.id, {
      onDelete: 'restrict',
    }),

    /** Snapshot of the item's code, as a movement keeps it; with the item. */
    sku: text('sku'),

    /** What it is in a few words, where it is no item of ours. */
    description: text('description'),

    /** Its lot or serial, as printed on it, in words. */
    lotOrSerial: text('lot_or_serial'),

    /** Where it is kept: a place of our own, never a holder's. */
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'restrict' }),

    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
  },
  (t) => [
    check(
      'borrowed_record_lines_quantity_positive_check',
      sql`${t.quantity} > 0`,
    ),

    // An item with its code, or words: one of the two (A6).
    check(
      'borrowed_record_lines_what_check',
      sql`(${t.variantId} is null) = (${t.sku} is null)
          and (${t.variantId} is null) = (${t.description} is not null)
          and (${t.description} is null or length(btrim(${t.description})) > 0)`,
    ),

    check(
      'borrowed_record_lines_lot_or_serial_not_blank_check',
      sql`${t.lotOrSerial} is null or length(btrim(${t.lotOrSerial})) > 0`,
    ),

    index('borrowed_record_lines_record_idx').on(t.borrowedRecordId),
  ],
);

/**
 * A part of a borrowed record settled (ADR-099, R7, E6): given back to its
 * owner, on several days, or lost or damaged here, with what happened and
 * the day the owner was told. Who recorded it and when; what, line by
 * line, in borrowed_record_settlement_lines. Still here is borrowed less
 * both. Written once: no updated_at.
 */
export const borrowedRecordSettlements = pgTable(
  'borrowed_record_settlements',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: its parts go with the record. */
    borrowedRecordId: uuid('borrowed_record_id')
      .notNull()
      .references(() => borrowedRecords.id, { onDelete: 'cascade' }),

    outcome: text('outcome').$type<BorrowedOutcome>().notNull(),

    /**
     * What happened, for lost or damaged: free text, kept here, never in
     * the audit payload (ADR-018).
     */
    whatHappened: text('what_happened'),

    /** The day the owner was told, for lost or damaged, YYYY-MM-DD. */
    ownerToldOn: date('owner_told_on', { mode: 'string' }),

    recordedBy: uuid('recorded_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check(
      'borrowed_record_settlements_outcome_check',
      sql`${t.outcome} in ('given_back', 'lost_or_damaged')`,
    ),

    // Lost or damaged says what happened and when the owner was told (E6);
    // a give-back says neither.
    check(
      'borrowed_record_settlements_lost_shape_check',
      sql`(${t.outcome} = 'lost_or_damaged') = (${t.whatHappened} is not null)
          and (${t.outcome} = 'lost_or_damaged') = (${t.ownerToldOn} is not null)
          and (${t.whatHappened} is null or length(btrim(${t.whatHappened})) > 0)`,
    ),

    // A record's parts, for its page and its figures.
    index('borrowed_record_settlements_record_idx').on(t.borrowedRecordId),
  ],
);

/** How many of a line one settlement gave back, or lost (R7). */
export const borrowedRecordSettlementLines = pgTable(
  'borrowed_record_settlement_lines',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: what it settled goes with it. */
    settlementId: uuid('settlement_id')
      .notNull()
      .references(() => borrowedRecordSettlements.id, { onDelete: 'cascade' }),

    /** CASCADE: and with its line. */
    borrowedRecordLineId: uuid('borrowed_record_line_id')
      .notNull()
      .references(() => borrowedRecordLines.id, { onDelete: 'cascade' }),

    quantity: numeric('quantity', { precision: 18, scale: 4 }).notNull(),
  },
  (t) => [
    check(
      'borrowed_record_settlement_lines_quantity_positive_check',
      sql`${t.quantity} > 0`,
    ),

    // A line once in a settlement.
    uniqueIndex('borrowed_record_settlement_lines_settlement_line_key').on(
      t.settlementId,
      t.borrowedRecordLineId,
    ),

    // A line's parts settled, for the record's figures.
    index('borrowed_record_settlement_lines_line_idx').on(
      t.borrowedRecordLineId,
    ),
  ],
);
