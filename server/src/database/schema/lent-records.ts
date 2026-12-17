import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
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
import { users } from './users';

/**
 * A lent record's four statuses (ADR-099): To hand over, raised and
 * editable, nothing moved; Lent, handed over; Closed, once nothing is still
 * with the holder; Cancelled, only from To hand over. Partly back is worked
 * out, a lent record with something back, never stored.
 */
export const LENT_RECORD_STATUSES = [
  'to_hand_over',
  'lent',
  'closed',
  'cancelled',
] as const;

export type LentRecordStatus = (typeof LENT_RECORD_STATUSES)[number];

/**
 * Why the goods go (ADR-099, R2): a fixed four, an organization's own list
 * deferred (A7). Other needs the record's note to say why.
 */
export const LENT_PURPOSES = ['try_or_use', 'show', 'repair', 'other'] as const;

export type LentPurpose = (typeof LENT_PURPOSES)[number];

/**
 * A lent record's two kinds (ADR-099, amended, CQ1a): a loan, owed back;
 * or a consignment record, goods at a store that stay the organization's
 * until the store reports them sold. Given at the raise, never changed.
 */
export const LENT_RECORD_KINDS = ['loan', 'consignment'] as const;

export type LentRecordKind = (typeof LENT_RECORD_KINDS)[number];

/**
 * Goods lent for a while and owed back (ADR-099): raised first, naming
 * items and quantities, when nothing moves; then handed over, when each lot
 * moves to the place that stands for whoever holds it.
 *
 * Held by a partner, or by the organization's own people (Q3a), whose name
 * and place are a few words, as a show or a sales car needs no partner.
 * Its lines are in lent_record_lines.
 */
export const lentRecords = pgTable(
  'lent_records',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** From the lent_record series: LN-000001. Given when raised. */
    number: text('number').notNull(),

    /**
     * A loan, or a consignment record (ADR-099, amended): LN- or CSG-,
     * given at the raise and never changed. Every read of Lent keeps to
     * loans (CS2a, `LOANS_ONLY`).
     */
    kind: text('kind').$type<LentRecordKind>().notNull().default('loan'),

    /**
     * The partner who holds the goods; null for our own people. Always
     * set on a consignment record: a store is a partner.
     */
    partnerId: uuid('partner_id').references(() => partners.id, {
      onDelete: 'restrict',
    }),

    /**
     * Who of our own people holds the goods, and where, in words: "Maria,
     * sales car". Only, and always, where no partner does.
     */
    whoAndWhere: text('who_and_where'),

    /** Why the goods go: a loan's alone, null on a consignment record. */
    purpose: text('purpose').$type<LentPurpose>(),

    /** Whom to call about the goods: a name and a number, as typed. */
    contact: text('contact'),

    /** The one day the goods are expected back (A2), YYYY-MM-DD. */
    expectedBack: date('expected_back', { mode: 'string' }).notNull(),

    /** The holder's own number for it, a repair shop's ticket. */
    theirReference: text('their_reference'),

    note: text('note'),

    status: text('status')
      .$type<LentRecordStatus>()
      .notNull()
      .default('to_hand_over'),

    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    /** Set together, once, when cancelled while still to hand over. */
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledBy: uuid('cancelled_by').references(() => users.id, {
      onDelete: 'restrict',
    }),

    /**
     * Its hand-over (R3): the place chosen to take from, as Take from
     * names it, when and by whom. Set at Hand over and cleared by its
     * undo, which writes it, with who undid it, when and why, to
     * lent_record_undone_hand_overs (S29a, S41a), the one home of a
     * hand-over undone. What left, by lot and shelf, is in
     * lent_record_lots.
     */
    fromLocationId: uuid('from_location_id').references(() => locations.id, {
      onDelete: 'restrict',
    }),
    handedOverAt: timestamp('handed_over_at', { withTimezone: true }),
    handedOverBy: uuid('handed_over_by').references(() => users.id, {
      onDelete: 'restrict',
    }),

    /**
     * The name signed on the paper (E4), typed at Hand over and corrected
     * after, as Picked by is (ADR-097, R16).
     */
    receivedBy: text('received_by'),

    /**
     * A consignment record's store's minimum days left in force at its
     * hand-over (ADR-099, amended, CS29a), kept so a later change of the
     * store's rule changes nothing said of it; null for a loan, and where
     * the store asked none. The lots under it follow from their expiry and
     * the hand-over's day, never kept. Set at Hand over, cleared by its
     * undo with the rest of the hand-over.
     */
    handOverMinDaysLeft: integer('hand_over_min_days_left'),

    /**
     * The place asked for (ADR-099, S30a): where Lend… was opened from, a
     * place's row in Inventory or a lot's row under one, which Hand over
     * chooses where it can hand over every line in full. One of the
     * organization's own places, never a holder's; it holds nothing, and
     * Edit can remove it while the record is to hand over.
     */
    askedLocationId: uuid('asked_location_id').references(() => locations.id),

    /**
     * The hourly check's claim (ADR-085's pattern; ADR-099, R14): set when
     * the record is told as late, cleared once it is not, so each time it
     * turns late is told once.
     */
    lateNotifiedAt: timestamp('late_notified_at', { withTimezone: true }),

    // Its status and fields change, so it needs updated_at, and the
    // trigger with it.
    ...timestamps,
  },
  (t) => [
    check(
      'lent_records_status_check',
      sql`${t.status} in ('to_hand_over', 'lent', 'closed', 'cancelled')`,
    ),

    check(
      'lent_records_purpose_check',
      sql`${t.purpose} in ('try_or_use', 'show', 'repair', 'other')`,
    ),

    check('lent_records_kind_check', sql`${t.kind} in ('loan', 'consignment')`),

    // Why is asked of a loan alone; a consignment record is held by a
    // partner, the store, never by our own people (ADR-099, amended, R2).
    check(
      'lent_records_kind_shape_check',
      sql`(${t.kind} = 'loan') = (${t.purpose} is not null)
          and (${t.kind} = 'loan' or ${t.partnerId} is not null)`,
    ),

    // A partner holds the goods, or our own people, named in words.
    check(
      'lent_records_holder_check',
      sql`(${t.partnerId} is null) = (${t.whoAndWhere} is not null)
          and (${t.whoAndWhere} is null or length(btrim(${t.whoAndWhere})) > 0)`,
    ),

    check(
      'lent_records_their_reference_not_blank_check',
      sql`${t.theirReference} is null or length(btrim(${t.theirReference})) > 0`,
    ),

    check(
      'lent_records_cancelled_shape_check',
      sql`(${t.status} = 'cancelled') = (${t.cancelledAt} is not null)
          and (${t.cancelledAt} is null) = (${t.cancelledBy} is null)`,
    ),

    check(
      'lent_records_received_by_not_blank_check',
      sql`${t.receivedBy} is null or length(btrim(${t.receivedBy})) > 0`,
    ),

    // Lent and closed have handed over; one to hand over or cancelled has
    // no hand-over standing, an undone one being in
    // lent_record_undone_hand_overs (S41a).
    check(
      'lent_records_handed_over_shape_check',
      sql`(${t.handedOverAt} is null) = (${t.handedOverBy} is null)
          and (${t.handedOverAt} is null) = (${t.fromLocationId} is null)
          and (${t.status} in ('lent', 'closed')) = (${t.handedOverAt} is not null)`,
    ),

    uniqueIndex('lent_records_org_number_key').on(t.organizationId, t.number),

    // Search by number (ADR-056), as trigramIndex builds it.
    trigramIndex('lent_records_number_trgm_idx', t.organizationId, t.number),

    // What waits, by status: the list's filters.
    index('lent_records_org_status_idx').on(t.organizationId, t.status),

    // A partner's records. Partial: our own people's name none.
    index('lent_records_org_partner_idx')
      .on(t.organizationId, t.partnerId)
      .where(sql`${t.partnerId} is not null`),
  ],
);
