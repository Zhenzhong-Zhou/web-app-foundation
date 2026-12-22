import { sql } from 'drizzle-orm';
import {
  AnyPgColumn,
  boolean,
  char,
  check,
  date,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import type { Locale } from '../../common/locales';
import {
  isCurrencyCode,
  languagesDiffer,
  primaryKey,
  timestamps,
} from './columns';
import { files } from './files';
import { priceLists } from './price-lists';

/**
 * What release does with a licence in a given state (ADR-050): refuse it,
 * refuse it unless someone holding production.override_licence gives a
 * reason, or let it through. Named here, beside the check constraints that
 * hold the same list, as every status vocabulary is.
 */
export const LICENCE_POLICIES = ['block', 'override', 'allow'] as const;

export type LicencePolicy = (typeof LICENCE_POLICIES)[number];

/**
 * The tenant root (ADR-003). Every tenant-scoped table points here.
 *
 * Deliberately has no created_by: organizations and users would then
 * reference each other, and the Owner membership already records who
 * created it.
 */
/** The side rail's two shades (ADR-055); dark unless chosen (ADR-060). */
export const ORGANIZATION_RAILS = ['dark', 'light'] as const;
export type OrganizationRail = (typeof ORGANIZATION_RAILS)[number];

/**
 * The paper every document is drawn on (ADR-071). Null on the row is
 * automatic: Letter in Canada and the United States, A4 elsewhere, from the
 * registered address.
 */
export const PAPER_SIZES = ['letter', 'a4'] as const;
export type PaperSize = (typeof PAPER_SIZES)[number];

/** Whom an idle sign-out applies to (ADR-065). */
export const IDLE_SIGN_OUT_SCOPES = ['unticked', 'everyone'] as const;
export type IdleSignOutScope = (typeof IDLE_SIGN_OUT_SCOPES)[number];
/** The idle limits an organization may choose, in minutes; null is Off. */
export const IDLE_SIGN_OUT_MINUTES = [15, 30, 60, 240] as const;

export const organizations = pgTable(
  'organizations',
  {
    id: primaryKey(),
    name: text('name').notNull(),
    // URL-safe identifier: /orgs/acme rather than /orgs/<uuid>
    slug: text('slug').notNull(),

    /**
     * GST/HST, VAT, ABN — whatever the country issues. Printed on every
     * invoice (ADR-046) and copied onto it at issue, so a change here never
     * rewrites a sent invoice. Nullable: not every organization is
     * registered, and none were before invoicing.
     */
    taxRegistrationNumber: text('tax_registration_number'),

    /**
     * What we do (ADR-091): one line in the organization's own words, which
     * Home shows every member under the date, and a newcomer's welcome
     * too. Null until written; at most 200 characters, never blank. Free
     * text, so its change is audited without it (ADR-018).
     */
    whatWeDo: text('what_we_do'),

    /**
     * ISO 4217: what this organization's stock is valued in (ADR-048).
     * Nullable and never defaulted — a default would assert a currency
     * nobody chose (ADR-035). Fixed once any valuation carries a value or a
     * rate; the service enforces that, since a check cannot see another
     * table.
     */
    baseCurrency: char('base_currency', { length: 3 }),

    /**
     * The sale list for customers with none of their own (ADR-049). No
     * purchase default: a supplier's price is specific to the supplier.
     */
    defaultSalePriceListId: uuid('default_sale_price_list_id').references(
      (): AnyPgColumn => priceLists.id,
      { onDelete: 'restrict' },
    ),

    /**
     * What release does with the licence on a run's recipe (ADR-050). A
     * policy per organization because no one rule fits: an NPN never
     * expires, an export certificate does, and whether work may go on while
     * a renewal is pending depends on the regime.
     *
     * Each is block (refused), override (refused unless someone holding
     * production.override_licence gives a reason) or allow. Withdrawn has no
     * column: it is always refused, because withdrawal is a decision
     * somebody made and an override would undo it without saying so.
     *
     * The defaults are the cautious reading of a regime nobody has
     * configured: a licence not yet in force is not a licence yet, and an
     * expired one usually means a renewal filed but not yet granted.
     */
    licenceNotInForcePolicy: text('licence_not_in_force_policy')
      .$type<LicencePolicy>()
      .notNull()
      .default('block'),
    licenceExpiredPolicy: text('licence_expired_policy')
      .$type<LicencePolicy>()
      .notNull()
      .default('override'),

    /**
     * Whether a recipe must carry a licence to be released. Off by default,
     * so a business making nothing regulated never meets any of this. When
     * on, a recipe with none is refused outright, with no override: making
     * an unregistered product is not a lapse someone can sign off.
     */
    licenceRequired: boolean('licence_required').notNull().default(false),

    /**
     * Whether Ship needs a pick list (ADR-097, R14): while on, Ship
     * refuses a line the latest list printed from the place chosen does
     * not cover, so the lot taken from the shelf is the lot recorded. Off
     * by default, which is shipping as before: a list may be printed or
     * not.
     */
    shipNeedsPickList: boolean('ship_needs_pick_list').notNull().default(false),

    /**
     * Whether a second person checks each shipment (ADR-097, R16, S33a):
     * while on, a shipment that follows a list needs Checked by too, a
     * different name from Picked by. Only beside Ship needs a pick list,
     * which the check below holds; off by default, as today.
     */
    shipNeedsSecondCheck: boolean('ship_needs_second_check')
      .notNull()
      .default(false),

    /**
     * Whether Ship back needs the supplier's return number (ADR-098, 10a):
     * while on, a return to a supplier with none is refused at Ship back,
     * nothing moved. Off by default, where a missing number is one amber
     * line and the goods go all the same.
     */
    shipBackNeedsSupplierReturnNumber: boolean(
      'ship_back_needs_supplier_return_number',
    )
      .notNull()
      .default(false),

    /**
     * Whether a count sheet is submitted by someone who did not count it
     * (ADR-101, R19): while on, whoever counted a line that stands on it is
     * refused at Submit, nothing written. Off by default, where the record
     * only says that one person did both.
     */
    countSheetNeedsSecondPerson: boolean('count_sheet_needs_second_person')
      .notNull()
      .default(false),

    /**
     * How far a line's count may be from its book, in percent of the book,
     * before it must be counted again once to be submitted (ADR-101, R18).
     * Null, the default, asks for no recount; zero asks for one on every
     * difference.
     */
    countSheetTolerancePercent: numeric('count_sheet_tolerance_percent', {
      precision: 5,
      scale: 2,
    }),

    /**
     * What this organization's documents print in, for partners with no
     * choice of their own (ADR-054): one language, or two for a bilingual
     * sheet — French with English, Chinese with English. English until
     * someone chooses, since every document before ADR-054 was English.
     */
    documentLanguage: text('document_language')
      .$type<Locale>()
      .notNull()
      .default('en'),
    documentSecondLanguage: text('document_second_language').$type<Locale>(),

    /**
     * The languages every product must also be named in (ADR-054): issuing
     * an invoice in one of them with an untranslated product is refused.
     * Empty requires nothing, which is where an organization starts.
     */
    requiredNameLanguages: text('required_name_languages')
      .array()
      .$type<Locale[]>()
      .notNull()
      .default(sql`'{}'::text[]`),

    /**
     * The language the items are named in (ADR-054, amended for #531): in
     * it, an item's own name is its name. Null for not set, where an
     * organization from before stays until its Owner chooses, since no
     * guess is made about names already typed; once set, never null again.
     */
    productNameLanguage: text('product_name_language').$type<Locale>(),

    /**
     * Home's Getting started (ADR-058), the organization's and not one
     * person's: when it was dismissed (null: shown), and when its team step
     * was skipped (null: not), each set by a member who may change these
     * settings. The other steps are ticked by what exists, never stored.
     */
    gettingStartedDismissedAt: timestamp('getting_started_dismissed_at', {
      withTimezone: true,
    }),
    teamStepSkippedAt: timestamp('team_step_skipped_at', {
      withTimezone: true,
    }),

    /**
     * Branding (ADR-060). The logo is a file (ADR-059), attached when saved
     * and released when replaced; null shows the name in text. The accent
     * is stored as the shade that passes the contrast check, never the one
     * typed, so every stored colour is readable; null is ADR-055's default.
     */
    logoFileId: uuid('logo_file_id').references((): AnyPgColumn => files.id, {
      onDelete: 'set null',
    }),
    /**
     * The square logo (ADR-060, amended), a file as the logo is: first on
     * the folded rail's plate, and beside the name when there is no logo.
     * Null: a logo about square on the plate, or the initials.
     */
    squareLogoFileId: uuid('square_logo_file_id').references(
      (): AnyPgColumn => files.id,
      { onDelete: 'set null' },
    ),
    accentColor: text('accent_color'),
    rail: text('rail').$type<OrganizationRail>().notNull().default('dark'),
    /** Whether invoices, credit notes and packing slips print the logo. */
    logoOnDocuments: boolean('logo_on_documents').notNull().default(true),
    /** Letter or A4, or null for automatic from the country (ADR-071). */
    paperSize: text('paper_size').$type<PaperSize>(),

    /**
     * The organization's time zone, an IANA name (ADR-072): what decides its
     * day, from whether a licence has expired to the date a packing slip
     * prints. Never an offset, which is wrong half the year. A new
     * organization takes its registering person's browser zone; UTC, the
     * zone every organization used before, is the default.
     */
    timeZone: text('time_zone').notNull().default('UTC'),

    /**
     * Whether an invoice or credit note may be dated before the latest one
     * already given in its series and period (ADR-073). On, it may not:
     * France's continuous, chronological numbering. Off by default.
     */
    documentsInDateOrder: boolean('documents_in_date_order')
      .notNull()
      .default(false),

    /**
     * Sign out after inactivity (ADR-065): null for Off, else minutes. It
     * only ever shortens a session's own limit, and applies to sign-ins
     * without Keep me signed in, or to everyone.
     */
    idleSignOutMinutes: integer('idle_sign_out_minutes'),
    idleSignOutScope: text('idle_sign_out_scope')
      .$type<IdleSignOutScope>()
      .notNull()
      .default('unticked'),

    /**
     * When a lot counts as expiring (ADR-060): warning within this many
     * days, critical within the second. The organization's, since a bakery
     * and a supplement maker cannot share 90 and 30.
     */
    expiryWarningDays: integer('expiry_warning_days').notNull().default(90),
    expiryCriticalDays: integer('expiry_critical_days').notNull().default(30),

    /**
     * The deletion day while one is pending (ADR-070): a calendar day
     * (ADR-052), cancellable until it has ended in every time zone, and
     * completed after.
     */
    deletionScheduledAt: date('deletion_scheduled_at', { mode: 'string' }),
    /**
     * When the members were reminded, 7 days before the day (ADR-070,
     * amended): so it goes once. Cleared with the schedule.
     */
    deletionRemindedAt: timestamp('deletion_reminded_at', {
      withTimezone: true,
    }),
    /**
     * When the timer began completing the deletion (ADR-070, amended):
     * set under this row's lock before any file is erased, and never
     * cleared, so no cancel or upload can come after it.
     */
    deletionStartedAt: timestamp('deletion_started_at', {
      withTimezone: true,
    }),

    ...timestamps,
  },
  (t) => [
    uniqueIndex('organizations_slug_key').on(t.slug),

    check(
      'organizations_slug_format',
      sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`,
    ),
    check(
      'organizations_tax_registration_number_not_blank_check',
      sql`${t.taxRegistrationNumber} is null or length(btrim(${t.taxRegistrationNumber})) > 0`,
    ),
    check(
      'organizations_what_we_do_check',
      sql`${t.whatWeDo} is null or (length(btrim(${t.whatWeDo})) > 0 and char_length(${t.whatWeDo}) <= 200)`,
    ),
    check(
      'organizations_base_currency_format_check',
      sql`${t.baseCurrency} is null or ${isCurrencyCode(t.baseCurrency)}`,
    ),
    check(
      'organizations_licence_not_in_force_policy_check',
      sql`${t.licenceNotInForcePolicy} in ('block', 'override', 'allow')`,
    ),
    check(
      'organizations_licence_expired_policy_check',
      sql`${t.licenceExpiredPolicy} in ('block', 'override', 'allow')`,
    ),
    check(
      'organizations_time_zone_not_blank_check',
      sql`length(btrim(${t.timeZone})) > 0`,
    ),
    check(
      'organizations_paper_size_check',
      sql`${t.paperSize} is null or ${t.paperSize} in ('letter', 'a4')`,
    ),
    // No needs-first check: the first language is never null here.
    check(
      'organizations_document_languages_differ_check',
      languagesDiffer(t.documentLanguage, t.documentSecondLanguage),
    ),
    check(
      'organizations_accent_color_format_check',
      sql`${t.accentColor} is null or ${t.accentColor} ~ '^#[0-9A-F]{6}$'`,
    ),
    check('organizations_rail_check', sql`${t.rail} in ('dark', 'light')`),
    check(
      'organizations_idle_sign_out_minutes_check',
      sql`${t.idleSignOutMinutes} is null or ${t.idleSignOutMinutes} in (15, 30, 60, 240)`,
    ),
    check(
      'organizations_idle_sign_out_scope_check',
      sql`${t.idleSignOutScope} in ('unticked', 'everyone')`,
    ),
    // A second person's check is of a shipment picked from a printed
    // list, so it is never on while the list is not needed (R16, S33a).
    check(
      'organizations_second_check_needs_list_check',
      sql`not ${t.shipNeedsSecondCheck} or ${t.shipNeedsPickList}`,
    ),
    check(
      'organizations_count_sheet_tolerance_percent_check',
      sql`${t.countSheetTolerancePercent} between 0 and 100`,
    ),
    check(
      'organizations_expiry_days_check',
      sql`${t.expiryCriticalDays} between 1 and 365 and ${t.expiryWarningDays} between 1 and 365 and ${t.expiryCriticalDays} < ${t.expiryWarningDays}`,
    ),
  ],
);
