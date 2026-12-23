import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { primaryKey, timestamps } from './columns';
import { locations } from './locations';
import { organizations } from './organizations';
import { users } from './users';

/**
 * A count sheet's four statuses (ADR-101): Counting, its counts typed line
 * by line; To review, the counts closed and the book shown; Submitted,
 * every difference written in one save, nothing changed afterwards;
 * Cancelled, from either of the first two, nothing written.
 */
export const COUNT_SHEET_STATUSES = [
  'counting',
  'to_review',
  'submitted',
  'cancelled',
] as const;

export type CountSheetStatus = (typeof COUNT_SHEET_STATUSES)[number];

/**
 * One place counted (ADR-101): its stock listed when the sheet starts,
 * counted blind line by line, reviewed, and submitted once. Its lines are
 * in count_sheet_lines.
 *
 * A place takes one open sheet at a time, itself and the places above and
 * under it (I3). No index can hold that, since it follows the tree of
 * places, so the service does, inside the transaction that starts a sheet.
 */
export const countSheets = pgTable(
  'count_sheets',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** From the count_sheet series: CNT-000001. Given when started. */
    number: text('number').notNull(),

    /** The place counted: a shelf, or one whose shelves are all counted. */
    locationId: uuid('location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'restrict' }),

    status: text('status')
      .$type<CountSheetStatus>()
      .notNull()
      .default('counting'),

    /** Who started it; when is created_at. */
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    /**
     * Who finished counting last, and when. Cleared by Count again, which
     * puts the sheet back to Counting: the audit log keeps the earlier one.
     */
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    finishedBy: uuid('finished_by').references(() => users.id, {
      onDelete: 'restrict',
    }),

    /** Set together, once, by Submit. */
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    submittedBy: uuid('submitted_by').references(() => users.id, {
      onDelete: 'restrict',
    }),

    /** Set together, once, when cancelled before Submit. */
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledBy: uuid('cancelled_by').references(() => users.id, {
      onDelete: 'restrict',
    }),

    // Its status changes, so it needs updated_at, and the trigger with it.
    ...timestamps,
  },
  (t) => [
    check(
      'count_sheets_status_check',
      sql`${t.status} in ('counting', 'to_review', 'submitted', 'cancelled')`,
    ),

    // Counting has no finish standing, and To review and Submitted have
    // one; a cancelled sheet was either.
    check(
      'count_sheets_finished_shape_check',
      sql`(${t.finishedAt} is null) = (${t.finishedBy} is null)
          and (${t.status} <> 'counting' or ${t.finishedAt} is null)
          and (${t.status} not in ('to_review', 'submitted') or ${t.finishedAt} is not null)`,
    ),

    check(
      'count_sheets_submitted_shape_check',
      sql`(${t.status} = 'submitted') = (${t.submittedAt} is not null)
          and (${t.submittedAt} is null) = (${t.submittedBy} is null)`,
    ),

    check(
      'count_sheets_cancelled_shape_check',
      sql`(${t.status} = 'cancelled') = (${t.cancelledAt} is not null)
          and (${t.cancelledAt} is null) = (${t.cancelledBy} is null)`,
    ),

    uniqueIndex('count_sheets_org_number_key').on(t.organizationId, t.number),

    // The list's filter, and the open sheets a new one is checked against.
    index('count_sheets_org_status_idx').on(t.organizationId, t.status),
  ],
);
