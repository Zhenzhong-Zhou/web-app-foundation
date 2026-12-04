import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import {
  languagesDiffer,
  primaryKey,
  secondLanguageNeedsFirst,
} from './columns';
import { locations } from './locations';
import { orders } from './orders';
import { organizations } from './organizations';
import { pickLists } from './pick-lists';
import { requiredLanguageSnapshot } from './snapshots';
import { users } from './users';

/**
 * One box, pallet or parcel leaving against a sales order (ADR-041).
 *
 * A document rather than a line action, because outbound goods travel
 * together: five lines in one box, on one day, with one packing slip and one
 * tracking number. Receiving stays per line — a supplier's delivery is
 * checked in line by line — but a shipment is what a customer, a carrier and
 * a recall all ask about as a unit.
 *
 * What was shipped is not stored here. It is the `shipment` movements that
 * reference this row, one per lot per line, so the ledger stays the single
 * record of stock leaving (ADR-023) and a recall — which customers received
 * lot X — reads straight from it.
 *
 * Immutable, like a movement, with two exceptions. A shipment recorded before
 * the box actually left can be voided (ADR-041). Voiding writes the three
 * void columns once and never deletes the row — the shipment, its packing
 * slip and its movements stay, and reversing movements reference it. And
 * while it stands, Edit shipment details may give or correct its carrier
 * and tracking number, since a number often comes once the goods are packed
 * (ADR-097, S15a), and the names signed on the pick list it followed,
 * picked_by and checked_by (R16). Why it differs from that list,
 * differs_reason, is written once, at Ship (R15). There is still no
 * updated_at: the void columns say when they were written themselves, and
 * the Activity log keeps when a carrier, a tracking number or a name
 * changed, from what to what.
 */
export const shipments = pgTable(
  'shipments',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'restrict' }),

    fromLocationId: uuid('from_location_id')
      .notNull()
      .references(() => locations.id, { onDelete: 'restrict' }),

    /** Free text: "Canada Post", "customer pickup". No carrier integration yet. */
    carrier: text('carrier'),
    trackingNumber: text('tracking_number'),
    note: text('note'),

    /**
     * The pick list it followed, set by the server at Ship and never
     * changed after (ADR-097, R15): the latest list printed from the place
     * chosen, where it covered at least one of the lines shipped; null
     * otherwise. A voided shipment keeps it. What differed is worked out
     * on each read from this list's lines and the shipment's movements,
     * never stored. RESTRICT, as every print is kept.
     */
    pickListId: uuid('pick_list_id').references(() => pickLists.id, {
      onDelete: 'restrict',
    }),

    /**
     * Why it differs from that list, as typed at Ship: kept only where the
     * server found a difference, and never changed after (R15). Free text,
     * so out of the Activity log's payload (ADR-018).
     */
    differsReason: text('differs_reason'),

    /**
     * The names signed on the list it followed, Picked by and Checked by,
     * as typed at Ship or corrected in Edit shipment details (ADR-097,
     * R16): typed, not chosen from the members, since a picker may have no
     * account. The signed paper stays the original. Kept only beside a
     * list; which must be given is the organization's two switches.
     */
    pickedBy: text('picked_by'),
    checkedBy: text('checked_by'),

    /** What the packing slip prints in, resolved at ship (ADR-054). */
    ...requiredLanguageSnapshot(),

    /** RESTRICT, as orders and movements: ADR-012 anonymises, never deletes. */
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),

    /**
     * Set together when a shipment recorded too early is voided, and never
     * cleared. Null on every shipment that stands.
     */
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    voidedBy: uuid('voided_by').references(() => users.id, {
      onDelete: 'restrict',
    }),
    /** Why: the first thing anyone reading the order afterwards will ask. */
    voidReason: text('void_reason'),
  },
  (t) => [
    // An order's shipments are read together, newest first, on its page.
    index('shipments_org_order_idx').on(t.organizationId, t.orderId),
    // The lookup the RESTRICT key runs, and a list's shipments.
    index('shipments_pick_list_idx').on(t.pickListId),

    // A reason is for a list followed: one with none is not kept.
    check(
      'shipments_differs_reason_needs_list_check',
      sql`${t.differsReason} is null or ${t.pickListId} is not null`,
    ),
    // The names signed on a list are for a list followed, as the reason is.
    check(
      'shipments_signed_names_need_list_check',
      sql`(${t.pickedBy} is null and ${t.checkedBy} is null) or ${t.pickListId} is not null`,
    ),

    // All three or none: a void with no reason, or a reason with no void,
    // is a half-written record that no screen can explain.
    check(
      'shipments_void_complete_check',
      sql`(${t.voidedAt} is null) = (${t.voidedBy} is null) and (${t.voidedAt} is null) = (${t.voidReason} is null)`,
    ),

    check(
      'shipments_second_language_needs_first_check',
      secondLanguageNeedsFirst(t.language, t.secondLanguage),
    ),
    check(
      'shipments_languages_differ_check',
      languagesDiffer(t.language, t.secondLanguage),
    ),
  ],
);
