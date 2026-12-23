import type { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  ACCOUNT_EVENT_ACTIONS,
  AUTH_TOKEN_PURPOSES,
  codeFacts,
  COUNT_SHEET_STATUSES,
  DOCUMENT_TYPES,
  FILE_KINDS,
  IDLE_SIGN_OUT_SCOPES,
  INVITATION_LINKS,
  INVOICE_STATUSES,
  LENT_PURPOSES,
  LENT_RECORD_STATUSES,
  LOT_EXPIRIES,
  LOT_NOTES,
  MOVEMENT_REASONS,
  NUMBERING_RESETS,
  ORDER_DIRECTIONS,
  ORDER_LINE_PRICE_SOURCES,
  ORDER_STATUSES,
  ORGANIZATION_RAILS,
  PRICE_LIST_DIRECTIONS,
  REORDER_RULES,
  REORDER_SOURCES,
  RETURN_AUTHORIZATION_STATUSES,
  RETURN_RESOLUTIONS,
  SUPPLIER_CREDIT_KINDS,
  SUPPLIER_RETURN_ANSWERS,
  SUPPLIER_RETURN_REASONS,
  SUPPLIER_RETURN_STATUSES,
  VALUATION_KINDS,
} from '../src/database/schema';
import {
  REORDER_STATUSES,
  type ReorderStatus,
} from '../src/modules/stock/reorder-status';
import { createTestApp } from './utils/create-test-app';

/**
 * Invariants about the schema itself, not about any module's behaviour.
 *
 * What these have in common is that the code and the database hold the same
 * fact in two places, with nothing keeping them in step, and the drift is
 * silent in both directions.
 *
 * updated_at is maintained by a trigger, and drizzle-kit does not model
 * triggers: a new table needs a hand-written CREATE TRIGGER that nothing
 * generates and nothing warns about. Eight tables missed it between 0002 and
 * 0008, and the symptom — a timestamp that never moves — looks exactly like a
 * row nobody edited.
 *
 * A vocabulary is a TypeScript array and a check constraint. Adding to the
 * array without the migration produces an insert the database refuses, and
 * where the caller swallows that failure by design — as AccountEventService
 * does, so a login is never failed by its own logging — the result is a log
 * line nobody reads and an event that quietly does not exist. That is how
 * account.registered arrived.
 *
 * The Postgres-native fix for the first is an event trigger on
 * ddl_command_end, which needs superuser and is unavailable on a managed
 * host. A test runs everywhere the migrations do.
 */
describe('schema invariants', () => {
  let app: INestApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createTestApp();
    db = app.get<Database>(UNSAFE_GLOBAL_DB);
  });

  afterAll(async () => {
    await app.close();
  });

  it('gives every table with updated_at a trigger to maintain it', async () => {
    const missing = await db.execute(sql`
      select c.relname
      from pg_class c
      where c.relkind = 'r'
        and exists (
          select 1 from pg_attribute a
          where a.attrelid = c.oid and a.attname = 'updated_at' and a.attnum > 0
        )
        and not exists (
          select 1 from pg_trigger t
          where t.tgrelid = c.oid and not t.tgisinternal
        )
        order by c.relname`);

    // Named rather than counted: a failure should say which table to fix.
    expect(missing.rows.map((row) => row.relname)).toEqual([]);
  });

  it('types code_facts.status by the statuses’ list, which lives with the rule, not the schema (review 19)', () => {
    type Kept = NonNullable<(typeof codeFacts.$inferSelect)['status']>;
    // Each assignment fails the typecheck if the two drift either way.
    const kept: Kept[] = [...REORDER_STATUSES];
    const listed: ReorderStatus[] = kept;
    expect(listed).toEqual(REORDER_STATUSES);
  });

  /**
   * Every closed vocabulary the code owns, against the constraint that
   * enforces it.
   *
   * A table rather than four near-identical tests, because a fifth is a line
   * here and the rule is the same for all of them. The constraint names come
   * from the migrations; `\d <table>` in psql shows them if one is renamed.
   */
  describe.each([
    ['account_events_action_check', ACCOUNT_EVENT_ACTIONS],
    ['auth_tokens_purpose_check', AUTH_TOKEN_PURPOSES],
    ['invitations_link_check', INVITATION_LINKS],
    ['orders_status_check', ORDER_STATUSES],
    ['orders_direction_check', ORDER_DIRECTIONS],
    ['stock_movements_reason_check', MOVEMENT_REASONS],
    ['lots_note_check', LOT_NOTES],
    ['lots_expiry_check', LOT_EXPIRIES],
    ['document_sequences_document_type_check', DOCUMENT_TYPES],
    ['document_numbering_document_type_check', DOCUMENT_TYPES],
    ['document_numbering_reset_check', NUMBERING_RESETS],
    ['invoices_status_check', INVOICE_STATUSES],
    ['return_authorizations_status_check', RETURN_AUTHORIZATION_STATUSES],
    ['return_authorization_lines_resolution_check', RETURN_RESOLUTIONS],
    ['supplier_returns_status_check', SUPPLIER_RETURN_STATUSES],
    ['lent_records_status_check', LENT_RECORD_STATUSES],
    ['lent_records_purpose_check', LENT_PURPOSES],
    ['count_sheets_status_check', COUNT_SHEET_STATUSES],
    ['supplier_return_lines_reason_check', SUPPLIER_RETURN_REASONS],
    ['supplier_return_lines_answer_wanted_check', SUPPLIER_RETURN_ANSWERS],
    ['supplier_return_lines_answer_check', SUPPLIER_RETURN_ANSWERS],
    ['supplier_return_credits_kind_check', SUPPLIER_CREDIT_KINDS],
    ['stock_valuations_kind_check', VALUATION_KINDS],
    ['price_lists_direction_check', PRICE_LIST_DIRECTIONS],
    ['order_lines_price_source_check', ORDER_LINE_PRICE_SOURCES],
    ['files_kind_check', FILE_KINDS],
    ['organizations_rail_check', ORGANIZATION_RAILS],
    ['organizations_idle_sign_out_scope_check', IDLE_SIGN_OUT_SCOPES],
    ['reorder_points_source_check', REORDER_SOURCES],
    ['reorder_points_rule_check', REORDER_RULES],
    ['code_facts_status_check', REORDER_STATUSES],
  ])('%s', (constraintName, values) => {
    it('accepts every value the code can write', async () => {
      const result = await db.execute(sql`
        select pg_get_constraintdef(oid) as definition
        from pg_constraint
        where conname = ${constraintName}
      `);

      // A missing constraint is itself the failure: the vocabulary would be
      // unenforced rather than merely out of step, and a typo would reach the
      // column.
      expect(result.rows).toHaveLength(1);

      /**
       * String matching on the constraint definition, which is crude and
       * catches the thing that actually happens — a value added to the array
       * with no migration behind it. Parsing the expression properly would be
       * more machinery than the failure warrants.
       */
      const definition = String(result.rows[0].definition);
      const missing = values.filter(
        (value) => !definition.includes(`'${value}'`),
      );

      expect(missing).toEqual([]);
    });

    /**
     * The other direction, and the quieter one. A value the database still
     * accepts but the code has forgotten is dead vocabulary — it will not be
     * written again, and it makes the constraint lie about what the column
     * holds.
     */
    it('accepts nothing the code has forgotten', async () => {
      const result = await db.execute(sql`
        select pg_get_constraintdef(oid) as definition
        from pg_constraint
        where conname = ${constraintName}
      `);

      const definition = String(result.rows[0].definition);

      // match returns RegExpMatchArray | null, and the empty fallback widens
      // to any[] without this.
      const quoted: string[] = definition.match(/'[^']+'/g) ?? [];

      const stale = quoted
        .map((token) => token.slice(1, -1))
        .filter((value) => !(values as readonly string[]).includes(value));

      expect(stale).toEqual([]);
    });
  });
});
