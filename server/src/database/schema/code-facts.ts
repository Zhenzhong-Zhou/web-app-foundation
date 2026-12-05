import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  integer,
  numeric,
  pgTable,
  primaryKey as compositeKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

import { primaryKey } from './columns';
import { lots } from './lots';
import { organizations } from './organizations';
import { productVariants } from './product-variants';

/**
 * The version of the rule a code's kept facts are worked out by (ADR-095,
 * E5), written on each row and on the organization's fill. A change to the
 * rule (modules/stock/code-facts.ts and what it reads), or a migration
 * that changes a table the rule reads, raises it: every kept row then
 * reads as older, and each organization is worked out until it is filled
 * again. Here, beside the tables, rather than beside the rule, since a new
 * organization starts filled at it (provision-organization.ts), and core
 * may not import a module.
 *
 * 2: a purchase line's coming counts what was shipped back to be
 * replaced (ADR-098, R6).
 */
export const CODE_FACTS_VERSION = 2;

/**
 * A code's facts kept ready (ADR-095, 9a): what the counts read of it,
 * worked out by the one rule and stored in the save that changes them,
 * never written but by keepCodeFacts (modules/stock/code-facts.ts), and
 * never added to or subtracted from (11a). A count still counts these rows
 * at each read, with its filters and the organization's today, so each is
 * the rows its list shows. A cache, as stock_levels is, never the source:
 * the worked-out read stands behind it (4a), for a row missing, past its
 * last true day or of an older rule, and for an organization not filled.
 *
 * No updated_at: a row is rewritten whole by each save, and when is the
 * save's own.
 */
export const codeFacts = pgTable(
  'code_facts',
  {
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    // CASCADE, unlike the ledger's RESTRICT: a kept row is worked out from
    // the code, and has no meaning without it. No route removes a code.
    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),

    /**
     * Whether Stock's list holds the code with no place chosen and Include
     * empty off (ADR-093, A2): stock on hand, a confirmed sale wanting it,
     * something coming, or a reorder point.
     */
    listed: boolean('listed').notNull(),

    /** Usable stock, the one rule (usable-stock.ts). The comparison's. */
    usable: numeric('usable', { precision: 18, scale: 4 }).notNull(),

    /** What is coming. Read by the comparison alone (S2a). */
    coming: numeric('coming', { precision: 18, scale: 4 }).notNull(),

    /** What confirmed sales still need. Read by the comparison alone (S2a). */
    stillNeeded: numeric('still_needed', { precision: 18, scale: 4 }).notNull(),

    /** Left: usable plus coming less still needed (ADR-085). */
    position: numeric('position', { precision: 18, scale: 4 }).notNull(),

    /**
     * Out, low, enough or discontinued (reorder-status.ts); none without a
     * point. In the API's order: TypeScript orders a union by the literals
     * it meets first, and it meets these before reorder-status.ts, so
     * another order here reorders the API's status enums (ADR-095, R13).
     */
    status: text('status').$type<'out' | 'low' | 'discontinued' | 'enough'>(),

    /**
     * The soonest expiry of a lot with stock on hand, at any place, expired
     * or not: Expiring soon and Expired, read against today and the
     * warning days, so neither a new day nor a change of the days needs a
     * write (12a).
     */
    expiresOnHand: date('expires_on_hand', { mode: 'string' }),

    /** Whether any of its stock on hand is in a pool that waits for a cost. */
    waitsForCost: boolean('waits_for_cost').notNull(),

    /**
     * The last day the row is true (12a, S8a): the expiry day itself of the
     * soonest-expiring usable lot, which the rule counts usable through
     * that day; none when no usable lot expires.
     */
    trueThrough: date('true_through', { mode: 'string' }),

    /** CODE_FACTS_VERSION when it was written (E5). */
    ruleVersion: integer('rule_version').notNull(),
  },
  (t) => [
    // One row a code, and the index every read of an organization's takes.
    compositeKey({
      name: 'code_facts_pkey',
      columns: [t.organizationId, t.variantId],
    }),
    check(
      'code_facts_status_check',
      sql`${t.status} in ('out', 'low', 'enough', 'discontinued')`,
    ),
  ],
);

/**
 * A pool that waits for a cost (ADR-095, S5a): a code and its lot, or no
 * lot for a code without lots, as ADR-048's pools are, while any of its
 * value rows waits. Kept with its code's facts, by the same function in
 * the same statement; a pool that stops waiting loses its row. The rule
 * matches stock to a pool by its code and lot, never its place, so a row
 * a place would repeat one fact.
 */
export const waitingPools = pgTable(
  'waiting_pools',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),

    variantId: uuid('variant_id')
      .notNull()
      .references(() => productVariants.id, { onDelete: 'cascade' }),

    lotId: uuid('lot_id').references(() => lots.id, { onDelete: 'cascade' }),

    /** How many of its value rows wait: Home's tile adds them up (S3a). */
    waiting: integer('waiting').notNull(),

    /** CODE_FACTS_VERSION when it was written (E5). */
    ruleVersion: integer('rule_version').notNull(),
  },
  (t) => [
    /**
     * NULLS NOT DISTINCT, as on valuation_pools: a code without lots has
     * one pool, its lot null. Check the generated SQL carries it (E11).
     */
    unique('waiting_pools_org_variant_lot_key')
      .on(t.organizationId, t.variantId, t.lotId)
      .nullsNotDistinct(),
    check('waiting_pools_waiting_positive_check', sql`${t.waiting} > 0`),
  ],
);

/**
 * Whether an organization's kept facts are read (ADR-095, E5): filled at
 * CODE_FACTS_VERSION, its last batch committed. Without the row, under an
 * older version, or with filled_at not set, every code is worked out at
 * each read (4a). A new organization starts filled, having no code.
 */
export const codeFactFills = pgTable('code_fact_fills', {
  organizationId: uuid('organization_id')
    .primaryKey()
    .references(() => organizations.id, { onDelete: 'cascade' }),

  /** The version it is filled, or being filled, under. */
  ruleVersion: integer('rule_version').notNull(),

  /** When the fill began: the fallback is reported outside one (E3). */
  startedAt: timestamp('started_at', { withTimezone: true })
    .notNull()
    .defaultNow(),

  /** When its last batch committed; none while it fills. */
  filledAt: timestamp('filled_at', { withTimezone: true }),
});
