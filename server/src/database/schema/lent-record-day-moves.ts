import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { primaryKey } from './columns';
import { lentRecordSales } from './lent-record-sales';
import { lentRecords } from './lent-records';
import { organizations } from './organizations';
import { users } from './users';

/**
 * Each Move the day… on a lent record (ADR-099, R6, E8): the day it was
 * expected back, the day it is now, why, who and when. Its History, and
 * how often the day moved, as the list says it. Why is free text, kept
 * here and never in the audit payload (ADR-018). Written once: no
 * updated_at.
 */
export const lentRecordDayMoves = pgTable(
  'lent_record_day_moves',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: its moves go with the record. */
    lentRecordId: uuid('lent_record_id')
      .notNull()
      .references(() => lentRecords.id, { onDelete: 'cascade' }),

    /** The day expected back before the move, YYYY-MM-DD. */
    fromDay: date('from_day', { mode: 'string' }).notNull(),

    /** The day expected back after it, YYYY-MM-DD. */
    toDay: date('to_day', { mode: 'string' }).notNull(),

    /** Why, as typed; null for a move made at a report, which names its sale. */
    reason: text('reason'),

    /**
     * The reported sale whose save moved the day (CS8a); null for Move the
     * day…. CASCADE: a sale goes only with its record, as its moves do.
     */
    saleId: uuid('sale_id').references(() => lentRecordSales.id, {
      onDelete: 'cascade',
    }),

    movedBy: uuid('moved_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check('lent_record_day_moves_moved_check', sql`${t.fromDay} <> ${t.toDay}`),

    check(
      'lent_record_day_moves_reason_not_blank_check',
      sql`${t.reason} is null or length(btrim(${t.reason})) > 0`,
    ),

    // A reason, or the sale it moved at (CS8a): exactly one of the two.
    check(
      'lent_record_day_moves_reason_or_sale_check',
      sql`num_nonnulls(${t.reason}, ${t.saleId}) = 1`,
    ),

    // A record's moves, for its read and the list's count.
    index('lent_record_day_moves_org_record_idx').on(
      t.organizationId,
      t.lentRecordId,
    ),

    // A sale's move, for the cascade from its sale.
    index('lent_record_day_moves_sale_idx')
      .on(t.saleId)
      .where(sql`${t.saleId} is not null`),
  ],
);
