import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { primaryKey, timestamps, trigramIndex } from './columns';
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

    /** The partner who holds the goods; null for our own people. */
    partnerId: uuid('partner_id').references(() => partners.id, {
      onDelete: 'restrict',
    }),

    /**
     * Who of our own people holds the goods, and where, in words: "Maria,
     * sales car". Only, and always, where no partner does.
     */
    whoAndWhere: text('who_and_where'),

    purpose: text('purpose').$type<LentPurpose>().notNull(),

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
