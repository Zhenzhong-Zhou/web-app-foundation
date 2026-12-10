import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { primaryKey } from './columns';
import { lentRecords } from './lent-records';
import { organizations } from './organizations';
import { users } from './users';

/**
 * A hand-over undone and since handed over again (ADR-099, E11; S29a):
 * when it was handed over, by whom and to whom, and when it was undone,
 * by whom and why. The record keeps its last hand-over, undone or not;
 * Hand over copies an undone one here before writing its own, so the
 * record's History keeps every one. Why is free text, kept here and never
 * in the audit payload (ADR-018). Written once: no updated_at.
 */
export const lentRecordUndoneHandOvers = pgTable(
  'lent_record_undone_hand_overs',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    /** CASCADE: its hand-overs go with the record. */
    lentRecordId: uuid('lent_record_id')
      .notNull()
      .references(() => lentRecords.id, { onDelete: 'cascade' }),

    handedOverAt: timestamp('handed_over_at', {
      withTimezone: true,
    }).notNull(),
    handedOverBy: uuid('handed_over_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    /** The name signed on the paper (E4), as it stood when undone. */
    receivedBy: text('received_by'),

    undoneAt: timestamp('undone_at', { withTimezone: true }).notNull(),
    undoneBy: uuid('undone_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    /** Why it was undone: free text, kept here, never in the audit payload. */
    undoReason: text('undo_reason').notNull(),
  },
  (t) => [
    check(
      'lent_record_undone_hand_overs_reason_not_blank_check',
      sql`length(btrim(${t.undoReason})) > 0`,
    ),

    // A record's hand-overs undone, for its read.
    index('lent_record_undone_hand_overs_org_record_idx').on(
      t.organizationId,
      t.lentRecordId,
    ),
  ],
);
