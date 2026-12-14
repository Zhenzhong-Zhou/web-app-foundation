import eslint from '@eslint/js';
import checkFile from 'eslint-plugin-check-file';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import simpleImportSort from 'eslint-plugin-simple-import-sort';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * What a member may do is decided in one place (ADR-080): the tables that
 * say it are refused anywhere else, by name in code and in raw SQL, so a
 * second answer cannot grow beside it.
 */
const MEMBER_TABLES = [
  'ImportSpecifier[imported.name=/^(membershipRoles|invitationRoles|rolePermissions)$/]',
  'MemberExpression[property.name=/^(membershipRoles|invitationRoles|rolePermissions)$/]',
  'Literal[value=/\\b(membership_roles|invitation_roles|role_permissions)\\b/]',
  'TemplateElement[value.raw=/\\b(membership_roles|invitation_roles|role_permissions)\\b/]',
].map((selector) => ({
  selector,
  message:
    'Who holds which roles, and what they grant, is read only in ' +
    'core/authorization (ADR-080): ask PermissionsService, or use ' +
    'member-roles.ts and owner.ts. The files with a reason to ' +
    'touch these tables are exempted in eslint.config.mjs.',
}));

/**
 * MEMBER_TABLES' exceptions, each with why; a new one adds its line here,
 * and nothing else lists them.
 */
const MEMBER_TABLES_EXEMPT = [
  // The one place: core/authorization reads and writes them, and offers
  // the rest of the app its answers and helpers.
  'src/core/authorization/**',
  // The tables' own definitions.
  'src/database/schema/**',
  // The seed, adding any grant missing from a built-in role on every
  // deploy, which is how a new permission reaches every Owner.
  'src/database/seed.ts',
  // Provisioning, a new organization's built-in roles and their grants.
  'src/core/organizations/provision-organization.ts',
  // The export, writing what each role may do and each member's role.
  'src/core/organizations/organization-export.service.ts',
  'src/core/organizations/organization-tables.ts',
  // The table diagrams, naming each table to give it its area; they read
  // no row (ADR-086).
  'src/cli/table-diagrams.ts',
];

/**
 * A list a person reads goes to t() as an array, and joinList
 * (src/i18n/translate.ts) joins it in the reader's language: "CAD and
 * USD", "CAD et USD", and in Chinese "CAD 和 USD", a Latin name spaced
 * from 和 and 或 (ADR-090, #501), as the screens' intl.formatList does.
 * A list in an audit payload is an array too, which History joins the
 * same way. Refused: JavaScript's own list join, and a list joined by
 * hand, which reads "CAD, USD" in every language.
 */
const LISTS = [
  {
    selector:
      "MemberExpression[object.name='Intl'][property.name='ListFormat']",
    message:
      "A list a person reads goes to t() as an array, which joinList (src/i18n/translate.ts) joins in the reader's language, spacing a Latin name from 和 and 或 in Chinese (ADR-090, #501); Intl.ListFormat skips it.",
  },
  {
    selector:
      "CallExpression[callee.property.name='join'][arguments.0.value=/^\\s*(,|、|，|and|or|et|ou|和|或)\\s*$/]",
    message:
      "A list a person reads goes to t() as an array, or into an audit payload as one, and joinList joins it in the reader's language, with a space between a Latin name and 和 or 或 in Chinese (ADR-090, #501), never by hand.",
  },
];

/**
 * LISTS' exceptions, each with why: a file that joins no list a person
 * reads. A line that does, in a file that may, says why in its own
 * eslint-disable comment.
 */
const LISTS_EXEMPT = [
  // Tests, which write the sentence they expect.
  '**/*.spec.ts',
  // The one join.
  'src/i18n/translate.ts',
  // The seeds and their checks, whose words are English for whoever runs
  // them, never read in the app.
  'src/database/**',
  // Commands run in a terminal, in English for whoever runs them.
  'src/cli/**',
  // A CSV row's commas, the format's own, not a list's.
  'src/common/csv.ts',
];

/**
 * Refused across src/, so a new folder is covered from its first file,
 * except where there is no tenant to scope to. Each exception says why
 * (ADR-016); a new one adds its line here, and nothing else lists them.
 */
const TENANT_DB_EXEMPT = [
  // The handle's own definition, TenantDb built on it, and the seeds,
  // which run outside any request.
  'src/database/**',
  // A ping of the pool.
  'src/health/health.controller.ts',
  // Resolves a user by email before any organization is known.
  'src/core/auth/**',
  // Joins the permission catalogue, which has no organization_id.
  'src/core/authorization/**',
  // Scoped by recipient: an account notification, "somebody signed in to
  // your account", may belong to a person in no organization (ADR-036).
  'src/core/notifications/**',
  // Every organization's expired files, in one hourly pass with no
  // request (ADR-059); the rest of core/files goes through TenantDb.
  'src/core/files/files-purge.service.ts',
  // Every organization's licences, hourly, the same way (ADR-064).
  'src/modules/product-licences/licence-reminders.service.ts',
  // Every organization's reorder points, hourly, the same way (ADR-085).
  'src/modules/stock/low-stock-notices.service.ts',
  // Every organization's lent and borrowed records, hourly, the same
  // way (ADR-099, R14).
  'src/modules/loans/late-notices.service.ts',
  // Every organization's kept facts, filled and compared hourly, the
  // same way (ADR-095).
  'src/modules/stock/code-facts-upkeep.service.ts',
  // An invitation read and accepted by its link, before any
  // organization is known; and every organization's ended ones, swept
  // hourly (ADR-077). The rest of core/invitations goes through TenantDb.
  'src/core/invitations/invitation-acceptance.service.ts',
  'src/core/invitations/invitations-sweep.service.ts',
  // An organization invitation read and accepted by its link, before
  // the organization it starts exists (ADR-078).
  'src/core/invitations/organization-invitation-acceptance.service.ts',
];

const TENANT_DB = {
  group: ['**/database/database.module', '**/database/database.tokens'],
  importNames: ['UNSAFE_GLOBAL_DB', 'PG_POOL'],
  message:
    'Services must use TenantDb — it applies organization_id (ADR-003/ADR-009). ' +
    'The files with no tenant to scope to are exempted in ' +
    'eslint.config.mjs, each with its reason; anywhere else, ' +
    'this is a scoping mistake.',
};

/**
 * Core may not import a module (docs/conventions.md, Module boundaries):
 * a module registers in a core registry instead, as ExportContributions,
 * TimeZoneChanges and PriceListChecks have it (#730). A test may import
 * what it tests, so specs are left out.
 */
const CORE_NO_MODULE = {
  group: ['**/modules/**'],
  message:
    'Core may not import a module (docs/conventions.md, Module boundaries): ' +
    'register the module in a core registry from its onModuleInit, as ' +
    'ExportContributions and TimeZoneChanges have it; a type both use goes ' +
    'in src/shared/.',
};

export default tseslint.config(
  {
    // scripts/ holds plain CommonJS build helpers and a shell script. There is
    // no tsconfig they belong to, and projectService errors on any file it
    // cannot place.
    ignores: [
      'eslint.config.mjs',
      'dist/**',
      'dist-openapi/**',
      'coverage/**',
      'scripts/**',
      'tmp/**',
    ],
  },

  eslint.configs.recommended,

  // Scoped to .ts: type-aware rules need a tsconfig, and applying them to a
  // .mjs config file is what produces "not found by the project service".
  ...tseslint.configs.recommendedTypeChecked.map((config) => ({
    ...config,
    files: ['**/*.ts'],
  })),

  eslintPluginPrettierRecommended,

  {
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.vitest,
      },
      sourceType: 'commonjs',
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  {
    files: ['**/*.ts'],
    plugins: {
      'simple-import-sort': simpleImportSort,
      'check-file': checkFile,
    },
    rules: {
      'simple-import-sort/imports': 'error',
      'simple-import-sort/exports': 'error',
      'check-file/filename-naming-convention': [
        'error',
        { '**/*.ts': 'KEBAB_CASE' },
        { ignoreMiddleExtensions: true },
      ],
      'check-file/folder-naming-convention': [
        'error',
        { 'src/**/': 'KEBAB_CASE' },
      ],
    },
  },

  {
    // The TenantDb rule (TENANT_DB_EXEMPT, above). ESLint keeps one
    // no-restricted-imports setting a file, so core's files get theirs
    // below, holding CORE_NO_MODULE beside it.
    files: ['src/**/*.ts'],
    ignores: TENANT_DB_EXEMPT,
    rules: {
      'no-restricted-imports': ['error', { patterns: [TENANT_DB] }],
    },
  },
  {
    files: ['src/core/**/*.ts'],
    ignores: [...TENANT_DB_EXEMPT, '**/*.spec.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [TENANT_DB, CORE_NO_MODULE] },
      ],
    },
  },
  {
    // A file matches an inner array by matching all of it: in core, and
    // exempt from the TenantDb rule.
    files: TENANT_DB_EXEMPT.map((pattern) => ['src/core/**/*.ts', pattern]),
    ignores: ['**/*.spec.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [CORE_NO_MODULE] }],
    },
  },

  /**
   * MEMBER_TABLES and LISTS, both no-restricted-syntax rather than
   * no-restricted-imports, which the rule above already sets for most of
   * these files, and a second setting would replace it. For the same
   * reason each file gets one setting holding every list that applies to
   * it: both, MEMBER_TABLES alone, or LISTS alone.
   */
  {
    files: ['src/**/*.ts'],
    ignores: [...MEMBER_TABLES_EXEMPT, ...LISTS_EXEMPT],
    rules: {
      'no-restricted-syntax': ['error', ...MEMBER_TABLES, ...LISTS],
    },
  },
  {
    // A file matches an inner array by matching all of it: in src/, and
    // exempt.
    files: LISTS_EXEMPT.map((pattern) => ['src/**/*.ts', pattern]),
    ignores: MEMBER_TABLES_EXEMPT,
    rules: { 'no-restricted-syntax': ['error', ...MEMBER_TABLES] },
  },
  {
    files: MEMBER_TABLES_EXEMPT.map((pattern) => ['src/**/*.ts', pattern]),
    ignores: LISTS_EXEMPT,
    rules: { 'no-restricted-syntax': ['error', ...LISTS] },
  },

  {
    // The client's address is worked out in one place (ADR-011, amended for
    // #316): on Render req.ip is one of Render's own proxies, so a new read
    // of it would record the proxy again. no-restricted-properties rather
    // than no-restricted-syntax, which the rule above sets for most of these
    // files, and a second setting would replace it.
    files: ['src/**/*.ts'],
    ignores: ['src/common/client-address.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        ...['req', 'request'].map((object) => ({
          object,
          property: 'ip',
          message:
            "The client's address is clientAddress(req), from " +
            'common/client-address.ts (ADR-011): req.ip is the proxy in ' +
            'front, never the person. Signed in, context.ip already holds it.',
        })),
      ],
    },
  },

  {
    files: ['**/*.ts'],
    rules: {
      // An explicit any is refused (ADR-095, R18): a type is written, or
      // unknown is narrowed.
      '@typescript-eslint/no-explicit-any': 'error',
      // Errors, not warnings, as lint:ci fails on a warning (ADR-095, R17)
      // and ESLint's suppressions record an error alone: a case that cannot
      // be fixed yet is recorded, never left at "warn".
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-unsafe-argument': 'error',

      // The underscore prefix is already used for deliberately-unused
      // parameters (@Audited's extractors take a response they ignore).
      // Without varsIgnorePattern the same convention fails for destructured
      // variables, which is inconsistent enough to be surprising.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],

      'prettier/prettier': ['error', { endOfLine: 'auto' }],
    },
  },
);
