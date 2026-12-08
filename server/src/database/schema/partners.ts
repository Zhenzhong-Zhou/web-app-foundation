import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import type { Locale } from '../../common/locales';
import {
  languagesDiffer,
  primaryKey,
  secondLanguageNeedsFirst,
  timestamps,
  trigramIndex,
} from './columns';
import { organizations } from './organizations';
import { priceLists } from './price-lists';

/**
 * Anyone the organization trades with (ADR-026).
 *
 * One table rather than customers and suppliers, because one company is often
 * both — you buy packaging from a firm and sell them finished goods — and
 * merging two rows that already have orders pointing at them is the expensive
 * migration. Splitting later is a SELECT into a new table; merging is not.
 *
 * Two marks, is_customer and is_supplier, which put a partner first where
 * one is chosen and refuse nothing (ADR-026's amendment for #818): no list
 * leaves a partner out for a mark, so one that goes stale excludes nobody.
 * What a partner counts as also follows from what has been traded with it,
 * a join over orders and runs.
 */
export const partners = pgTable(
  'partners',
  {
    id: primaryKey(),

    organizationId: uuid('organization_id')
      .notNull()
      // ADR-012: the org owns its contacts.
      .references(() => organizations.id, { onDelete: 'cascade' }),

    name: text('name').notNull(),

    /**
     * The organization's own reference — "ACME-01", a supplier number from an
     * accounting package. Typed, not generated, for the same reason a SKU is
     * (ADR-023): they already have one, and a second machine-made identifier
     * means every partner has two names and staff use the wrong one.
     */
    code: text('code'),

    /**
     * VAT, GST, EIN — whatever the jurisdiction calls it. One free-text column
     * rather than a type and a value, because nothing validates it and a
     * two-column split invites a validator nobody can write for every country.
     */
    taxId: text('tax_id'),

    notes: text('notes'),

    /**
     * Retired rather than deleted: a partner referenced by an order cannot be
     * removed without inventing gaps in the history the order exists to record.
     * Same reasoning as products and locations.
     */
    isActive: boolean('is_active').notNull().default(true),

    /**
     * Ticked as a customer, a supplier, both or neither (ADR-026's
     * amendment for #818): each puts the partner first in the lists that
     * choose one that way, and nothing reads either to refuse. False until
     * ticked; existing partners are left unmarked, known by their orders.
     */
    isCustomer: boolean('is_customer').notNull().default(false),
    isSupplier: boolean('is_supplier').notNull().default(false),

    /**
     * The lists a sale to this partner, or a purchase from it, takes its
     * default prices from (ADR-049). One partner may be both a customer and
     * a supplier (ADR-026), so it may have one of each. Each list's
     * direction is checked by the service.
     */
    salePriceListId: uuid('sale_price_list_id').references(
      () => priceLists.id,
      { onDelete: 'restrict' },
    ),
    purchasePriceListId: uuid('purchase_price_list_id').references(
      () => priceLists.id,
      { onDelete: 'restrict' },
    ),

    /**
     * The languages this partner's documents print in (ADR-054), when they
     * differ from the organization's. A whole pair or nothing: with the
     * first null the partner takes the organization's pair, never half of
     * each.
     */
    documentLanguage: text('document_language').$type<Locale>(),
    documentSecondLanguage: text('document_second_language').$type<Locale>(),

    /**
     * The days a lot must have left on the day it ships, for a customer
     * who refuses stock nearer its expiry (ADR-097, 2a; ADR-052): picking
     * for its sales leaves out a lot with fewer, though one can still be
     * chosen by hand (A8). Null for none, as before.
     */
    minDaysLeft: integer('min_days_left'),

    ...timestamps,

    /**
     * The name's pinyin, full and initials, for search (ADR-056): written by
     * the server whenever the name is saved, null when the name has no
     * Chinese. "深海鱼油" holds "shenhaiyuyou shyy".
     */
    namePinyin: text('name_pinyin'),
  },
  (t) => [
    // Search (ADR-056): trigram indexes, as trigramIndex builds them.
    trigramIndex(
      'partners_name_trgm_idx',
      t.organizationId,
      sql`search_text(${t.name})`,
    ),
    trigramIndex('partners_code_trgm_idx', t.organizationId, t.code),
    trigramIndex('partners_tax_id_trgm_idx', t.organizationId, t.taxId),
    trigramIndex(
      'partners_name_pinyin_trgm_idx',
      t.organizationId,
      t.namePinyin,
    ),
    // Per organization, never globally: two customers using the same supplier
    // number is normal, and rejecting it would reveal the other tenant exists.
    uniqueIndex('partners_org_code_key')
      .on(t.organizationId, t.code)
      .where(sql`${t.code} is not null`),

    // The list screen, ordered by name within an organization.
    index('partners_org_name_idx').on(t.organizationId, t.name),

    check('partners_name_not_blank_check', sql`length(btrim(${t.name})) > 0`),

    check(
      'partners_document_second_language_needs_first_check',
      secondLanguageNeedsFirst(t.documentLanguage, t.documentSecondLanguage),
    ),
    check(
      'partners_document_languages_differ_check',
      languagesDiffer(t.documentLanguage, t.documentSecondLanguage),
    ),
    check('partners_min_days_left_check', sql`${t.minDaysLeft} > 0`),
  ],
);
