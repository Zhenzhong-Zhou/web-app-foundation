# Conventions

Only things ESLint and Prettier **cannot** enforce. Formatting, quote style, semicolons,
and import order are the linter's job — run `npm run lint`, don't argue about them here.

If a rule in this file could be a lint rule instead, it should be. Documentation rots;
tooling doesn't.

---

## File names

kebab-case, with a dot-separated type suffix:

```text
users.controller.ts        UsersController
users.service.ts           UsersService
users.module.ts            UsersModule
create-user.dto.ts         CreateUserDto
session.guard.ts           SessionGuard
http-exception.filter.ts   HttpExceptionFilter
current-user.decorator.ts  CurrentUser
users.service.spec.ts      unit test, beside the source
health.e2e-spec.ts         integration test, in test/
```

One exported class per file, named to match the file. A file whose name doesn't
predict its export is a file nobody can find.

Scratch files, a timing script or a probe, live under `tmp/<branch>/`,
which git ignores, never under `server/` or `client/`. A script there runs
by `ts-node --project`, and nothing is compiled beside its source.
ADR-094's timing left twelve compiled files in `server/perf/` and a folder
of its own under `server/`, which stopped `scripts/verify.sh --docs` on the
next branch (24 November 2026).

---

## Identifiers

| Thing                     | Style             | Example                                   |
|---------------------------|-------------------|-------------------------------------------|
| Classes, DTOs, interfaces | PascalCase        | `UsersService`, `CreateUserDto`           |
| Methods, variables        | camelCase         | `findByEmail`                             |
| Module-level constants    | UPPER_SNAKE       | `SESSION_COOKIE_NAME`                     |
| Database columns          | snake_case        | `organization_id`                         |
| Drizzle schema fields     | camelCase         | `organizationId: uuid('organization_id')` |
| Permission strings        | `resource.action` | `users.create`, `reports.view`            |

The snake_case/camelCase split is deliberate: SQL stays idiomatic SQL, TypeScript stays
idiomatic TypeScript, and Drizzle's column definition is the one place they meet.

---

## Functions

**Class methods are regular methods, never arrow properties.**

```ts
// correct
@Get()
check() { ... }

// broken — @Get() is a method decorator; an arrow property is an
// instance field, so the route is never registered
@Get()
check = () => { ... };
```

This is not a style preference. Nest's decorators and DI read prototype metadata, and
an arrow class property doesn't live on the prototype.

- **Standalone module functions** — `export function name()`. Hoisted, and named in
  stack traces.
- **Callbacks, `.map()`, inline** — arrow.

---

## A new table and the organization's export

- **A table with an `organization_id` is in the organization's export**
  (ADR-070), every column, with nothing to add: unless it belongs to each
  member rather than the organization, and is listed in `NOT_EXPORTED`
  (`core/organizations/organization-tables.ts`) with its reason. A table
  owned through a parent, with no `organization_id` of its own, goes in
  `OWNED_THROUGH_PARENT` beside it, exported by hand or with its reason.
  The export's coverage tests fail on a table that is neither.
- **A file beyond the tables** comes from the module that owns it,
  through `ExportContributions` (`core/organizations/export-contributions.ts`,
  ADR-071): core may not import a module, so the module registers an
  `ExportContributor` in its `onModuleInit`. It lists its entries in the
  export's own transaction, so they are the records the CSVs hold, and
  makes each one only when the archive reaches it, in the request's
  tenant: `invoices/invoice-documents-export.ts`, the invoices' and credit
  notes' PDFs, is the one there is.
- **A table with `updated_at` gets its own trigger** in the migration that
  creates it, written by hand after a `--> statement-breakpoint`: a
  `BEFORE UPDATE` trigger calling `set_updated_at()`, as 0010's do.
  drizzle-kit does not model triggers, so nothing generates it and nothing
  warns: `updated_at` stays at the insert, and every row looks as if nobody
  edited it. Eight tables made in 0003 to 0008 went without one until 0010
  added theirs (`server/src/database/schema/columns.ts`, beside
  `timestamps`). `server/test/schema.e2e-spec.ts` names each table with
  `updated_at` and no trigger.
- **A new table gets its area** in `TABLE_AREAS`
  (`server/src/cli/table-diagrams.ts`); then `npm run diagrams` in
  `server/` writes its area's page in `docs/tables/` (ADR-086). The check
  `scripts/verify.sh` runs fails on a table in no area, or a page that
  is not what the schema gives.

## A new printed document

Every document is a PDF the server draws (ADR-071), in the same few pieces.

- **A `Printable`** (`core/documents/documents.service.ts`) says what the
  document is: its customer's languages, the seller's country it copied
  at issue or null for the organization's as now, its file's name, its
  `which` for every page's foot ("Purchase order · PO-000045") and its
  `draw`, the pdfmake definition in the document's words. A
  `printableThing(detail)` beside the builder, in `thing-document.ts`,
  makes one from the data its own page reads.
- **Its route** sits beside the document's read, under the same
  permission, with `@PdfResponse('/things/:id')` for the API document and
  `@DownloadAsked()` for `?download=1`, and is one call:
  `documents.send(res, download, read.then(printableThing))`. `send` reads
  the letterhead beside the document, puts the logo above the drawing and
  the foot on every page, and answers inline for Print or as an attachment
  for Download PDF. A builder draws neither the logo nor the foot.
  `PdfResponse`'s argument is the document's own page in the app, filled
  from the route's parameters: a refusal opened from the link answers
  with a page whose way back it is (*Status pages*).
- **Its parts** come from `core/documents/sheet.ts`: `masthead`, `banner`,
  `notice`, `party` and `sellerParty`, `linesTable` or `linesOf` with
  `head`, `cell` and `itemNames`, `totals`, `paragraph`, `signingBlock`
  for whoever takes the goods, `codeAndName`, `underItem` and `writtenBy`
  for a paper used on the floor, and `run` for any text, which gives each
  character a font that has it. Who and where it
  names as they are today, the seller, a partner's address, a site, who
  raised it, come from `core/documents/parties.ts`, read in the
  document's own transaction.
- **Its words** are server messages in all three catalogues, through
  `doc.label` and `doc.lines`; a label holding a value, "Shipped
  {date}", goes through `doc.labelled`, the phrase for one language and
  the label alone for two, drawn by `said`, so the value prints once
  (ADR-054, amended for #747). Its figures go through `format.ts`, money
  and unit prices from their strings. A calendar day, an invoice's date,
  goes through `doc.day`; a moment's day, when a slip shipped, through
  `doc.dayOf`, in the organization's time zone (ADR-072); both write
  YYYY-MM-DD on a document in two languages.

## A new email

Every email is written on one layout, from blocks (ADR-083).

- **Its blocks** are a `MailContent`
  (`server/src/shared/mail/mail-layout.ts`), in the reader's language: a
  greeting by name, paragraphs, at most one button, details, a quote,
  small print, a written-out link and a footer. `writeMail` writes the
  HTML and the text part from the same blocks and escapes every value, so
  a builder never writes HTML. A block whose text part reads otherwise
  gives those words as `plain`, or null for the HTML alone.
- **How it is sent.** The product's emails go through `MailBrand.send`,
  which opens each with the header and its subject as its heading. The
  organization's, the invitation today, are written with `writeMail`
  and sent through `MailService`, with no header, and only they set
  `replyTo`, to the member they come from while still one. One sent to an
  address a member typed needs the sender's own address confirmed first
  (ADR-077).
- **Its words** are server messages in all three catalogues. A link
  inside a sentence is a placeholder the language places, rendered with
  `translateParts`; a button only where the action already has words.
- **Its proof.** A sample in `server/src/cli/mail/mail-samples.ts`, in
  each language it is sent in, and its text part's files under
  `__text__/`, read before they are committed with it (Tests). The first
  run of `npm run mail:text` in `server/` writes them from the new email,
  and says a file is missing; the second is green. `npm run mail:preview`
  then shows it beside the rest, and `-- --send` puts it in Mailpit.

## Module boundaries

- One folder per module under `core/`, each with its own `*.module.ts`.
- **`common/` must never import from `core/`.** The dependency runs one way. Reversing
  it is how a "shared" folder becomes a second copy of the application.
- **`core/` must never import from `modules/`** (#730). A module registers
  in a core registry from its `onModuleInit`, as `ExportContributions`,
  `TimeZoneChanges` and `PriceListChecks` have it, and a type both use
  goes in `src/shared/`. A lint rule refuses the import, specs left out,
  since a test imports what it tests.
- **Services must never import `db` directly** (ADR-009). All queries go through
  `TenantDb`, which applies `organization_id`. `UNSAFE_GLOBAL_DB` is refused by a
  lint rule except in the files `server/eslint.config.mjs` lists, each with its
  reason — direct use elsewhere is a review-blocking defect.
- **The organization goes in every join's ON clause**, though the base
  table is already scoped. It changes no result; without it, Postgres may
  read every organization's rows of the joined table, a cost that grows
  with the whole database rather than with one customer's data (#186,
  #187). For the same reason, an `exists` that a scan answers at its
  first match is no reason to allow that scan in the plan check: for an
  organization with no such row, it reads every organization's. Order the
  subquery as an index is and take one row instead (ADR-058).
- **The role tables stay in `core/authorization`** (ADR-080).
  `membership_roles`, `invitation_roles` and `role_permissions` are refused
  by a lint rule outside it, except the files `server/eslint.config.mjs`
  lists, each with its reason. What a member may do, and who may do
  something, is asked of `PermissionsService`.

### What a complete module looks like

```text
core/auth/
├── dto/
│   ├── login.dto.ts          request shapes, validated by class-validator
│   └── register.dto.ts
├── auth.controller.ts        HTTP only — parse, delegate, respond
├── auth.module.ts            wiring; `exports` declares what leaves the module
├── auth.service.ts           the actual work
├── session.service.ts        a second service is fine when the concern differs
├── session-cookie.ts         plain constants/functions take no dot suffix
└── password.service.spec.ts  unit test, beside its source
```

DTOs live in `dto/` **inside** the module that uses them, never in a global folder.
A DTO is part of one module's contract; a shared `dto/` directory becomes a place
where unrelated modules quietly start depending on each other's shapes.

**Controllers parse and respond; services decide.** A controller containing an `if`
about business rules is a service method that hasn't been written yet — and it is
untestable without booting HTTP.

Files that export plain functions or constants (`slug.ts`, `permissions.ts`,
`session-cookie.ts`) take no dot suffix. The suffix marks a Nest type, so a file
named `*.service.ts` should be an `@Injectable()` class and nothing else.

---

## Duplication

Two near-identical shapes are fine; three is a signal. Extracting at two usually
costs more than it saves — the abstraction has to guess which parts are shared,
and one of the two then needs an escape hatch.

- A copied block of 20 lines or more is extracted at its second copy, or kept
  with a comment saying why.
- Each branch's new clones are checked by `/code-review`; the whole
  repository's report stays a by-hand `npx jscpd`.

Pairs currently being watched rather than extracted:

- `AuthenticatedUser` and `CurrentSession.user` share four fields and differ in
  the fifth. Extract the shared fields at the third response shape.
- The kept notice in `DeletionBanner` and `OrganizationDeletionBanner`: the
  status that says what a keep or a cancel kept, focused once it shows.
  Extract at a third banner that keeps something.

Extracted at three: a name's, a new password's and an organization's name's
limits, which every DTO taking them reads from `common/dto/account-rules.ts` as
constants (not a shared DTO, which the rule above forbids).

Test helpers follow the same rule with one addition: extract *knowledge* (a
library's interface shape, a stub that must match a real service) and leave
*structure* alone. `unlimitedThrottler` and `RecordingMailService` are in
`test/utils/` because they mirror interfaces that drift; the `beforeAll` /
`afterAll` / `beforeEach` block is repeated in every suite deliberately, because
hiding it makes the `app.close()` rule above unenforceable by reading.

`registerOrg`, `addViewer`, and `roleIdNamed` were the awkward middle: knowledge
rather than structure, once copied into every e2e suite, and past the rule of
three. They now live in `test/utils/fixtures.ts`, `registerOrg` as
`registerOrganization`, with the rest of the server's test helpers under
[Shared pieces on the server](#shared-pieces-on-the-server).

### Shared pieces on the server

Use these rather than writing the thing again. The client's are under
[Shared pieces for screens](#shared-pieces-for-screens-adr-055).

- **`common/`:** `dto/currency.ts` (`IsCurrencyCode`, with
  `isCurrencyCode` in `database/schema/columns.ts` for checks),
  `dto/decimal.ts` (`IsPositiveDecimal`, `IsNonNegativeDecimal`),
  `dto/calendar-day.ts` (`IsCalendarDay`, which reads
  `CALENDAR_DAY_INPUT`), `today.ts` (`todayIn`, `dayIn`, `momentIn`
  for a moment on a zone's clocks, `cityOf` for the place it is named for),
  `dto/keyset-query.dto.ts` and `keyset.ts` (`pageOf`). A DTO never
  restates a rule's message; `$property` names the field. A list sorted
  pages through `sorted-page.ts`: `pagedBy` for a kept column, the cursor
  a row's id; `orderOf`, `afterKeys`, `cursorOf` and `readKeys` for a
  worked-out figure, the cursor its values; `notInThisList`, every list's
  refusal of a cursor. An export through `export.ts`: `everyRow`,
  `csvFile`, `inWords` for a code it writes as the screen's word,
  `asQuantity` for a quantity, written without its padding zeros, and
  `asMoney` for money, at its currency's places, never fewer
  (`money.ts`'s `readableMoney`, beside `minorUnits`).
- **`core/documents/`:** `sheet.ts` (`masthead`, `party`, `linesTable`,
  `totals`, `banner`, `notice`) for every document's parts, `parties.ts`
  for who and where it names, and `DocumentsService.send` with a
  `Printable` for its route.
- **The lookups every action starts from,** under `modules/`, each
  scoped to the organization in its where clause: `orders/load-order.ts`,
  `invoices/lock-draft.ts`, `production-orders/run-guards.ts`,
  `return-authorizations/lock-open.ts`. Also `stock/rates.ts`
  (`baseCurrency`, `rateOnOrBefore`), `stock/availability.ts`
  (`inVariantOrder`, the one order product locks are taken in),
  `stock/usable-stock.ts` (`usableByLocation`, the one rule for usable
  stock), `stock/code-figures.ts` (`codeFigures`, the one read for a
  code's figures, which Inventory, Where it stands and Reorder share),
  `stock/code-lines.ts` (the lines behind them: Coming's documents,
  Held's sales, the usable lots),
  `stock/shelves-taken.ts` (what a document takes from named shelves,
  read against a shelf holding less, a run's issue and what sales hold:
  `shelfShort`, `issuedInTheWay`, `heldInTheWay`, and `freeOfHolds`, what
  can go past the holds, which Ship back and Hand over share),
  `locations/holder-places.ts` (a holder's place found or made by
  `holderPlace`, and refused by `refuseHolderPlaces` before any other
  rule about a place; named by `placeNameSql` in `stock/place-paths.ts`),
  `stock/reorder-status.ts` (`statusOf`, the one rule for a code's
  status), `orders/order-line-pricing.ts` (`pricedCurrencies`,
  `assertOneSaleCurrency`), `orders/lot-items.ts` (what a shipment or
  return moved), `return-authorizations/lines-with-progress.ts`,
  `invoices/issued-invoice.ts` (`partiesOf`, `stored`) and
  `invoices/credit-amounts.ts` (`computeCredit`).
- **A route that writes more than one audit row** writes them all
  itself, each awaited, in the order they happened, and is listed in
  `NOT_AUDITED` with its reason (`server/test/audit-coverage.e2e-spec.ts`),
  as Void shipment and Move role are; never one row by the interceptor
  beside one by hand, whose order then rests on timing: the
  interceptor writes after the handler, so a row the handler wrote reads
  as older (ADR-099, amended, CS15a; #914).
- **Services split by job:** orders → `OrdersService` (reads),
  `OrderLifecycleService`, `OrderLinesService`, `OrderReceiptsService`;
  invoices → `InvoicesService` (reads), `InvoiceDraftsService`,
  `InvoiceIssuingService`; production → `ProductionOrdersService`,
  `ProductionExecutionService`, `ProductionCloseService`; shipments →
  `ShipmentsService` (reads), `ShippingService`, `ShipmentVoidsService`;
  RMAs → `ReturnAuthorizationsService`,
  `ReturnAuthorizationReceiptsService`,
  `ReturnAuthorizationReplacementsService`; stock → `StockService` (the
  one write path, kept whole), `StockReadsService`, `LotsService`.
- **The server's tests, `test/utils/`:** `fixtures.ts` (`createE2eApp`,
  `body`, `PASSWORD`, `registerOrganization`, `createPartner`,
  `createLocation`, `createVariant`, `roleIdNamed`, `addMember`,
  `addViewer`), `sales.ts` (`shippedSale`), `valuation.ts` (buy, move,
  pool reads, `expectBooksToReconcile`) and `routes.ts` (the coverage
  walk).

### Reviewed and kept

jscpd still reports these (`.jscpd.json` holds its paths, so a plain
`npx jscpd` gives the report); each was read in the maintainability
rounds of October 2026 and kept on purpose. Re-review one only when the
code around it changes.

- Create and update DTO pairs (address, contact, partner, variant,
  licence, location): required against optional; each DTO states its own
  shape.
- Controller import headers and schema column blocks: declarations, not
  rules.
- The e2e specs' own response interfaces against the generated types:
  separate packages, and the specs describe what a test reads, not the
  whole response.
- Login, register and reset: their form-state and submit blocks skip
  `useSubmit` because they navigate away on success. Forgot-password keeps
  its own message: it must not repeat the server's words.
- The login and forgot-password email field, the two order-line price
  fields, and the "Into" location select in the receive dialogs: two
  copies each, with different help text.
- List pages' empty frames: they vary in wording; a component would need
  a prop for each difference. A sorted list's loading rows are
  `PlaceholderRows`, in its table's body.
- Dialog plumbing (imports, `useSubmit`, `close`, `handleSubmit`, the
  `update(field)` helper): sharing it would mean a form framework.
- `products/variant-row.tsx` keeps its own `Detail` (label beside value,
  a spec sheet); `LabelledValue` is caption above value.
- The cost panels' top (the `useResource` guard and a six-line heading)
  and the run cost panel's two tables (different columns).
- The multi-read pages (order detail, members, inventory, exchange rates)
  stay off `useResource`: each reads several things under one banner.
- Two order lookups stay outside `loadOrder`: one joins the partner for
  its columns, one runs outside a transaction through `TenantDb`.
- Repeats inside a single spec: each test should read on its own.
- `stock.e2e-spec.ts` keeps its own `createLocation` (its own defaults;
  the name also clashes with the fixture).
- `lockOpen` against `lockForReceipt`, and `lockDraft` against void's
  lock: the same lock query, different rules. A path id answers 404, a
  body id 400; the allowed statuses differ; the receipt adds order and
  goods checks.
- Ship's and receive's counter updates on the order line: two limits and
  two constraints (ordered against shipped). Each says so in a comment.
- Closing and reopening a line: the same "confirmed only" skeleton, each
  with its own message.
- The order list against order detail, and the two invoice-line reads in
  issuing and in `InvoicesService`: different columns.
- `users.e2e-spec.ts` keeps its own `addMember` (it returns more than an
  agent).
- `boms/boms.service.ts` stays one service: a separate lines service would
  first need `insertLines`, `assertNoCycle`, `assertDraft` and
  `loadWithin` shared across two files. Revisit if it gains a second job,
  such as costing a recipe.
- The recipe panel's version header stays in the panel (about eight props
  and handlers to pull it out).

---

## Comments

Comment the **why**, never the what. Code already says what it does; it cannot say
what you rejected, or what breaks if someone changes it back.

```ts
// useless — restates the line below it
// set the updated_at column
updatedAt: timestamp('updated_at')

// useful — records a decision, and the failure it prevents
// RESTRICT, not CASCADE: deleting a role must not silently strip access
// from everyone holding it.
roleId: uuid('role_id').references(() => roles.id, { onDelete: 'restrict' })
```

- **File header** — only when the file's purpose isn't predictable from its name.
  `users.ts` exporting a `users` table needs none; the fact that it deliberately has
  no `organization_id` does.
- **Function docstring** — only for non-obvious contracts, side effects, or "why does
  this exist at all". `findByEmail(email)` needs nothing.
- **Reference the ADR** when a line exists because of a decision: `(ADR-011)` is
  shorter than re-arguing it and points at the full reasoning.
- **No section separator banners.** A file that needs `// ===== HELPERS =====` is a
  file that needs splitting.

A comment that repeats the code is worse than no comment: it doubles the edit cost
and silently goes stale.

---

## Adding text

Every word a person reads comes from a catalogue, in English, French and
Chinese (ADR-054). The rules, so a new screen or refusal arrives in all
three:

- **On a screen**, `intl.formatMessage({ id, defaultMessage })` or
  `<FormattedMessage>`, the English beside the code that shows it. A
  helper outside a component uses `intl()` from `src/i18n/intl`. A label
  the lint rule finds typed straight into JSX fails CI.
- **On the server**, throw `t({ id, defaultMessage }, values)` from
  `src/i18n/translate`, never a finished sentence; a DTO rule's own
  message is `rule(defineMessage({ id, defaultMessage }))`, with
  `{property}` for the field. Something written where no browser asks,
  an email or a notification, is rendered with `recipientLocale`.
- **The id** is named by feature folder, dotted, camelCase:
  `orders.ship.title`, `stock.lots.runShort`. Never a hash, never the
  English: a copy edit must not orphan a translation. Reuse an id only
  where the meaning is the same, not merely the words.
- **Values, not sentences.** Data goes in as a value, `{sku}`, `{number}`;
  a count as an ICU plural, never "has"/"have" chosen in code; a status
  or kind as an ICU select over its stored value; a list as a list,
  joined per language by the server's `joinList` or the screens'
  `intl.formatList`, which in Chinese space a Latin name from 和 and 或
  (ADR-090): on the server an array passed to `t()`, or put in an audit
  payload, which History joins; lint refuses any other join on both
  sides, and on the screens names given as elements, which
  `listNameParts` draws instead; a nested sentence as a message of its
  own. A number for a person is formatted for them
  (`formatQuantity`, `formatMoney`), a calendar day stays YYYY-MM-DD in
  a server message.
- **Then** `npm run i18n:extract` in that package, and add the same id to
  `fr-CA.json` and `zh-Hans.json`, using `docs/glossary.md`'s words and a
  typographic apostrophe (’), which ICU leaves alone where ' starts a
  quote; English too, where `npm run i18n:check` refuses a straight one
  except where it quotes a brace (#184). It fails until all three agree,
  placeholders included. `scripts/i18n-rules.mjs`, which
  `scripts/verify.sh` runs, fails on a word the glossary's Words not to
  use names and on its punctuation broken, in the catalogues and the
  guides. Written by whoever adds the English, reviewed by
  someone fluent before a release (MC-1405, `scripts/i18n-review.mjs`):
  `export` the first time, then `export --since` the commit the last round
  was exported at, which gives the reviewer only what changed.
- **A printed document** speaks its customer's languages, not the
  reader's: the server draws it, its words through `doc.label` and
  `doc.lines` (`core/documents/document-text.ts`), its figures through
  the document's locale.

## The API contract

The server describes its API in `server/openapi.json`, and the client's
types in `client/src/api/` are generated from it (ADR-068). Both are
committed, and neither is edited by hand.

- **After changing the API** (a route, a DTO, or one of the shared lists:
  permissions, languages, audit actions, error codes), run `npm run api` in
  `server/`, which writes the document and regenerates the client's types,
  and commit both with the change. CI fails if either is out of date.
- **The shared lists are the server's.** The client imports `Permission`,
  `Locale`, `AuditAction` and `ErrorCode` from the generated types and keeps
  no copy of its own.
- **A module's responses** (ADR-068, phase 2; tax codes were the pilot,
  then every module in turn, straight through):
  - Declare each response as a class in the module's
    `dto/*-response.dto.ts`, named as the client knows it (`TaxCode`), with
    an envelope class for the body (`TaxCodeList`, `CreatedTaxCode`). The
    CLI plugin describes them from their types. Names are global in the
    document, so name a class by what it is.
  - Give the controller's methods those return types.
  - Project in the service: return exactly the declared fields, never a
    spread table row, which would also send `organizationId` and
    timestamps the client never reads.
  - A paged list returns a page class per item type, `InvoicePage` with
    `entries` and `nextCursor`, since the document cannot describe a
    generic.
  - A write returns the detail its read returns, or as its list shows it
    where there is no read, such as a return's; or 204 when the screen
    reads again anyway (a delete, a state change, a settings section).
    A write over many rows whose message counts what it did returns
    those counts, as `PUT /v1/organization/product-name-language` does.
    CLAUDE.md and `/code-review` say the same. The detail is fetched after
    the write, never the row from `INSERT` or `UPDATE`: one shape per
    resource, whichever call the client made.
  - A list read with `select()` sends every column; select the declared
    fields instead.
  - A raw query's rows get a type of their own (`interface PoolRow`), as
    Postgres returns them, never `Record<string, unknown>`: a response
    built from unknowns cannot be checked against its declaration.
- **The reader's language** comes from Accept-Language, read through
  `@AcceptLanguage()`, which also documents it as optional; never
  `@Headers('accept-language')`, which documents it as required (ADR-056,
  as built). A service that names something takes the locale as an
  argument, null meaning the base name.
- **The API revision** (ADR-081). One number,
  `server/src/common/api-revision.ts`, carried as the document's
  `info.version` (`1.<revision>`) and written by `npm run api` into
  `client/src/api/revision.gen.ts`. The client sends it as
  `X-Api-Revision`; the server refuses a lower one (`client_outdated`) and a
  higher one (`api_updating`) before anything else, and serves a request
  without it. An additive change keeps it. A breaking change raises it by
  one in the commit that makes it, or keeps the old shape working for a
  while instead. CI's "Against main" job holds the rule with oasdiff; a
  change reviewed and accepted as harmless goes in
  `server/openapi-breaking-accepted.txt`, with its reason.
- **A value from a list the server may add to** (ADR-094, D4): a kind, a
  reason or a status. Where the client words one, its default says
  nothing it cannot know, "Other change" or "Waiting for a cost" and no
  stored key, never one of the known cases' words, and offers no action
  built for a known case; a test gives it an invented value, as
  `lot-cost-panel.test.tsx` and `stock-value-page.test.tsx` do. A tab
  opened before the deploy then never misreads the next new value, and
  the revision is raised only when a known value changes its meaning.
- **A paged list answers its rows alone** (24 November 2026): `entries`
  and `nextCursor`. Its counts and totals are a read of their own, as
  `GET /v1/stock/by-code/counts` and `GET /v1/costs/valuation/totals` are,
  asked once for a search and never for a next page or a sort. Stock
  value's pages first carried their totals: a next page took 413 ms at
  large, and 120 once the totals moved (ADR-094's amendment, "Settled at
  the stop"). A total that is the same for every search is read once,
  and a search asks its count alone, `GET /v1/costs/valuation/count`:
  the whole organization's sums were 180 ms of the 213 a find took at
  large (review 61).
- **The e2e suite checks every response against the document** (ADR-068,
  amended): each object schema is closed, so a field the contract does
  not declare fails the test that made the request, as does a declared
  one missing or mistyped. The failure names the route and the field. Fix
  the projection; if the API changed on purpose, run `npm run api` first,
  since the check reads the committed `openapi.json`.
  - `npm run api`, then import the generated types where the client
    reads them, from `client/src/api/types.gen`. A name a screen switches
    on goes in `client/src/lib/api-names.ts`, read from a generated type
    (`OrderSummary['status']`), never written out again.

## Migrations against the running release (ADR-081)

A migration runs while the previous release still serves, so it leaves
working everything that release reads.

- **Expand, then contract.** In one deploy, add; never take away. Dropping
  or renaming a column or a table, changing a type, making a column
  required without a default, or replacing or dropping a key or unique
  index that a released `ON CONFLICT` names waits for a later migration,
  once no released code reads the old shape.
- **squawk** checks each new migration in CI and in `scripts/verify.sh`
  (`server/.squawk.toml` says which rules are off, and why). A statement
  the running release truly does not read takes squawk's ignore comment
  directly above it, with the reason on the line before.
- **squawk cannot see a key a query names,** so `/code-review` checks that
  by reading, as ADR-080's 0073 and ADR-073's 0067 show it must.
- **A snapshot copied by hand gets a fresh `id`, and the previous
  snapshot's as its `prevId`.** Each snapshot in
  `server/src/database/migrations/meta/` names itself and the one before,
  and drizzle-kit generates against that chain. Copying one, the obvious
  fix for a numbering mistake, copies both: two snapshots claim one
  identity, and drizzle-kit refuses to generate, with a collision that
  names the files without saying what is wrong.
  `server/scripts/check-snapshots.js` walks the chain before every
  `migrate:new`, in `npm run checks` and in CI, and says which `prevId` to
  repoint.

## Error codes

A refusal's message is for a person: it changes with the language
(ADR-054) and with the copy. Where a screen can offer the way out, such as
a link to the setting that is missing, the server adds a `code` beside the
message, and the screen keys on the code, never on the words.

- **Opt in, one at a time.** `withCode(t(...), ERROR_CODES.x)` on the
  thrown response. Most refusals carry none, and need none.
- **One list, on the server:** `server/src/common/error-codes.ts`. The
  client's `ErrorCode` type is generated from it (ADR-068), and a screen
  checks a refusal with `hasCode(errorCode, '…')`, so a code the server no
  longer sends fails to compile. The exception filter sends only the codes
  on the list.
- **snake_case, named for what is wrong**, not for the screen that offers
  the fix: `organization_address_missing`.
- **Never renamed or removed once released:** a browser still running the
  previous client may be keying on it.
- **A code may also mark the field a refusal is about,** as
  `password_incorrect` does (#120). The field takes `error`, and its
  `aria-describedby` points at the refusal's words through `FormError`'s
  `id`, which sits on the words rather than the alert, whose own label,
  "Error", would be read instead.
- **Details, when the way out needs a value.** `withCode(t(...), code,
  details)` adds what the screen acts on beside the code: which series a
  numbering refusal is about, in the API's names (`creditNote`), and the
  least next number it accepts (ADR-073). Declared in `ErrorDetails`
  (`server/src/openapi/error-body.ts`), so the client's type is generated;
  read on the client as `errorDetails` from `useSubmit`, and only behind
  `hasCode`. Values only, never words, and the filter passes them only
  beside a code on the list.
- **Two codes are the client's, whatever the screen:** `client_outdated`
  and `api_updating` (ADR-081). `send()` marks the tab, reads the version
  file and lets `messageFor` word them as they render; a screen does
  nothing of its own for either.

## Faults reported

The error tracker hears of real faults only (ADR-084).

- **A failure caught so the request or the job goes on,** and only
  logged, also goes to `reportFault` from `server/src/common/faults/`,
  with the error itself, never `String(error)`, beside its log line,
  which stays. The seeds and `src/cli/` are left out.
- **Never reported:** a refusal (any 4xx, a body the parser refuses
  among them), a dropped connection, a newer build.
- **In the browser,** a fault goes to `reportFault` from
  `client/src/errors/report-fault.ts`; an `ApiError` never does, since
  the server reported its own 500s and the rest are refusals.
- **Ids only.** `server/src/common/faults/scrub.ts` is the one list of
  what a report may carry; a field not on it is dropped, on the server
  and on what the browser sends.
- **With a code, the message still says what to do next, but names no
  control on the screen.** The screen, keyed on the code, adds the link or
  the words naming its own control, from the client's catalogue, so
  renaming the control renames them too (#120).

## Tests

- Both sides test with Vitest (ADR-067). On the server, unit tests sit
  beside their source (`users.service.spec.ts`, `npm test`), and
  integration tests live in `test/` and end in `.e2e-spec.ts` (`npm run
  test:e2e`, one file at a time). CI's server job runs both.
- The repository's own scripts test with Node's runner:
  `scripts/*.test.mjs` and `scripts/fix-issue/run.test.mjs`, run by
  `node --test scripts/` from `scripts/verify.sh` and CI's server job
  (ADR-082).
- A suite run by hand waits for another working folder's: `npm run test:e2e`
  and the browser runs go through `scripts/one-at-a-time.mjs`, one at a
  time across the folders.
- Vitest does not type-check. A type error in a spec fails `npm run
  typecheck`, which CI and `scripts/verify.sh` run, not the test run.
- Every integration test calls `await app.close()` in `afterAll`, or the
  `pg` pool stays open and the run hangs without explaining why.
- One integration test per feature as it's built (ADR-008).
- **Every email's text part has a proof** (ADR-083).
  `server/src/cli/mail/mail-samples.spec.ts` builds each email in each
  language it is sent in and compares its text part with its file under
  `__text__/`. A change of layout or code never rewrites one, ADR-083's
  layout included: a difference is the change's bug. A branch that changes
  an email's words on purpose, as #255 or a translation corrected, runs
  `npm run mail:text -- --update` in `server/` and commits the files with
  the words, in a commit that changes nothing else and names them.
- **A test checks which message was sent, by its id** (13 November
  2026): a refusal or a line in French or Chinese, and its English beside
  them, is read through the catalogue (`said()` in
  `server/test/utils/said.ts`; `saidOn()` for a screen's and `saidBy()`
  for the server's in `client/e2e/support/said.ts`), never a typed copy
  of its words, so a review's import changes no test; five server tests
  and a browser test broke on fix-ups-i18n's imports. Only a test whose point is the exact
  words keeps them, as a mail's text part does. Whether the words are
  right stays the catalogue checks' job (`npm run i18n:check`,
  `scripts/i18n-rules.mjs`).
- **The client's unit tests run in Tokyo**, `TZ` set in
  `vitest.config.ts`, so a test that assumes the computer is in UTC, or in
  the organization's zone, fails everywhere, not only on someone else's
  machine. A test about days sets the organization's zone itself
  (`setOrganizationTimeZone`). Server tests pass the zone and the clock
  (ADR-072). A test about a clock change uses one that has already
  happened: a law can drop one to come, as British Columbia did with
  1 November 2026's, and machines with older time-zone data still expect
  it.
- **A client unit test whose result depends on today sets the clock
  itself**, `vi.useFakeTimers({ toFake: ['Date'] })` and
  `vi.setSystemTime`, faking the date alone where the test also types and
  clicks. It never leans on a day written far enough ahead: the calendar
  catches up, as it did with a lot expiring 1 March 2027, whose chip came
  on 90 days before (#740).
- **`docs/manual-checks.md` moves with the code.** A commit that changes what a
  person sees, or a rule they work under, updates its checks in the same
  commit. A fixed bug that a person could have noticed adds a check under
  *Regressions*. The walkthrough before each release runs that list.
- `server/scripts/smoke-auth.sh` checks a **running dev server** over HTTP. No database
  access, no setup — if it needs `psql`, it is an e2e test wearing a shell script.
  Localhost only: it registers real accounts, and pointed at a deployment it
  fills production with them.
- e2e tests own the database: they reset between tests and assert on rows,
  including the negative cases smoke cannot reach.
- Component tests sit beside their source: `receive-stock-dialog.test.tsx`, run
  by Vitest against jsdom with the network mocked by MSW.
- **Write one when you fix a bug, not as a sweep.** They exist so a branch that
  is expensive in the browser — a 409, an empty list, a field that appears only
  sometimes — costs milliseconds. The value is somewhere to put a test at the
  moment one is needed, not coverage of every dialog on principle.
- Nothing is mocked in a Playwright spec. A mocked API there only proves the UI
  agrees with our assumptions about the server, which is the class of bug that
  layer exists to catch. The API is never replaced; a spec may replace the
  static host's own file, `/version.json`, to stand for a deploy, or abort a
  chunk to stand for a dropped connection (ADR-081).
- `toBeVisible` passes while a popover or a menu is still fading in, so axe
  run on one just opened measures it halfway: wait until it has settled.
- **A keyboard drag in a browser test goes through `dragByKeyboard`**
  (`client/e2e/support/drag.ts`, ADR-089's amendment), which presses each
  key only once the screen has answered the one before: the pick-up
  marked, each move said in the live region, the drop finished. The drag
  library starts a drag a render after Space and ignores an arrow before
  then, and Linux WebKit, as CI runs it, started it a render later than
  the Mac's WebKit, so an arrow pressed at once moved nothing (5631d0d8).
- **A spec that switches the browser's session clears its cookies first:**
  `clearCookies`, then `addCookies`, as `signInAs` does
  (`client/e2e/support/api.ts`). The page arrives with the shared owner's
  `sid` from storageState, and a second cookie of the same name for the
  same host leaves it unspecified which one the browser sends, a coin flip
  that shows up as an unrelated test failing now and then.
- **The browser suite runs on the built client** (ADR-008's amendment for
  #530). Each Playwright call, whether `npm run test:e2e`, a bare `npx
  playwright test`, CI's or the full verify's, builds the client in the
  tests' own mode into `client/dist-e2e/`, which git ignores and which
  leaves `dist/` as it was, and serves it with Vite's preview server on
  5273, passing `/api` on to the API on 3100 as the dev server did. The
  tests' build is the production build but for `en-XA`, source maps, the
  build's manifest and the © holder and site address the dev server had;
  it takes about a second. The dev server's Node abort (#530) and its
  requests left unanswered in Linux WebKit (#643) are why. A server
  already on 5273 is never reused, since it would serve an earlier run's
  files: the run stops, saying the port is taken. A spec names one of the
  client's own files, to hold it back or refuse it, by its source to the
  `clientFiles` fixture (`client/e2e/support/client-files.ts`), never by
  a `/src/` path, which only the dev server serves and which lint
  refuses.
- **One spec at a time keeps the dev server,** for writing or mending a
  spec, where an edit to the client shows at once: in `client/`,
  `E2E_DEV_SERVER=1 npm run test:e2e -- e2e/<spec>.spec.ts --project=chromium`,
  or `npm run test:e2e:ui`, which sets it. CI and `scripts/verify.sh`
  never do, so what passes there has loaded built files, and a spec
  passes against the built client before its push. A built trace names
  only the built file's position, not the source's line, so a failure is
  read by running its spec on the dev server.
- **The dev server, where a suite starts one, runs without hot reload**
  (#183): the browser suite's under `E2E_DEV_SERVER`, and the screenshots
  suite's, which stays on the dev server. `client/playwright.config.ts`
  and `client/playwright.screenshots.config.ts` start theirs with
  `VITE_HMR=off`, so a file saved during a run cannot reload a page in the
  middle of a form. A client server already running on port 5273, or 5373
  for the screenshots, is reused as it is, with hot reload, so stop it
  before a run.
- **A page that throws on purpose** (ADR-008's amendment for #530):
  `/throws-on-purpose`, drawn by
  `client/src/errors/throws-on-purpose-page.tsx` inside the boundary of
  the screens before sign-in (`SignedOut` in `client/src/App.tsx`), for
  `accessibility.spec.ts`'s crash page before sign-in, since that screen
  is part of the built entry and a test cannot swap its file to break it.
  It is in `npm run dev` and the tests' build alone, behind
  `__DEV_AND_TESTS__`, the setting `en-XA` has too
  (`client/src/dev-and-tests.d.ts`); a production build has neither the
  page nor its address, where a visitor meets Page not found, and
  `withoutDevAndTests` in `client/vite.config.ts` stops a build whose
  chunks carry it, as it stops `en-XA`.
- **A limit the browser suite reaches is `limit(n)` in `@Throttle`**
  (`server/src/core/auth/throttle-limits.ts`), multiplied by
  `THROTTLE_FACTOR`. A decorator's arguments are evaluated when its class
  is defined, before Nest builds its injector, so `ConfigService` cannot
  serve them and `limit()` reads `process.env` itself. The suite registers
  an organization for every worker and every `freshOrg`, and sign-up's 5 a
  minute would fail it rather than the feature, so
  `client/playwright.config.ts` sets 1000. Absent, the factor is 1: a
  multiplier rather than an override, so a missing variable leaves the
  real limits in place. Production never sets it above 1, which nothing
  enforces.
- **A limit counts per person, or per the client's own address** (ADR-011,
  amended): `user:<id>` for a signed-in request, else
  `clientAddress(req)` (`server/src/common/client-address.ts`), IPv6 by
  its /64. Never `req.ip`, which on Render is a proxy's address and which
  lint refuses outside that file. The real limiter runs in one spec,
  `server/test/rate-limits.e2e-spec.ts`; every other spec swaps in
  `unlimitedThrottler`, so a new limit's test goes there.
- **The account spec's password tests under `--repeat-each`** meet
  ADR-011's limit by design: the password change allows five tries in
  five minutes, a limit `THROTTLE_FACTOR` does not raise
  (`server/src/core/auth/account.controller.ts`). Repeat only the display
  name's test, or wait five minutes between runs.
- `getByRole`, never `getByLabelText`, in a component test: it finds a
  control as assistive technology does, by its role and accessible name,
  so a test also fails when the role is wrong, which a label match alone
  would miss. The one exception is a password field, which has no ARIA role
  for `getByRole` to find: there, `getByLabelText`.
- **A test waits for what an effect does.** Focus moved, an element marked
  or scrolled, a timer set, a request sent: each comes a moment after the
  render a `findBy…` or an event waits for, and later still on a slow
  runner. Check it with `await waitFor(…)` or a `findBy…`, never on the
  next line; act on it (Esc in a panel, a click in a dialog) only once it
  has happened; and move a fake clock only once the timer it should fire
  exists, by `vi.getTimerCount()` or the effect's first visible result
  (#206, #210). A test that passes on a fast machine and fails on CI is
  most often this.
- **A CI failure in code the PR did not touch** is re-run once. If it
  passes, it is filed as a "Flaky:" issue the same day, naming the test,
  the run and the line; it is never retried automatically, skipped or
  bypassed to get a pull request green. On CI the browser suite retries a
  failed test twice, so its report tells a test that fails every time from
  one that passes on a retry; a test that passes only on a retry still
  fails the run, named flaky (`failOnFlakyTests`, ADR-008's amendment), and
  is filed as above. Locally nothing is retried.
- **The flake hunt** (`.github/workflows/flake-hunt.yml`) looks for those
  failures before a pull request meets them. On main, Sundays at 09:00
  UTC and by hand (Actions → Flake hunt → Run workflow), it runs the
  client's unit tests five times and the server's end-to-end suite three
  times (`server/scripts/e2e-flake-hunt.sh`). A test that fails in any run
  turns the run red, and the run's summary names it and how often it
  failed. The hunt files nothing and retries nothing: each test it names is
  filed by hand as a "Flaky:" issue, as above.
- **A new or changed test runs before its commit** (ADR-089's amendment),
  repeatedly, so a flake shows before CI finds it: a client unit test five times
  (`npx vitest run <file>` in `client/`, five runs); a browser test five
  times (`node ../scripts/one-at-a-time.mjs browser-suite -- npx playwright
  test <spec> --repeat-each=5` in `client/`, under the lock, so it waits
  for another folder's browser run rather than test that folder's
  servers; the account spec's password tests as the bullet above says);
  a server end-to-end test three times (`server/scripts/e2e-flake-hunt.sh 3
  <suite>`). A test that fails in any of them is not committed, and the
  commit's step gives the command and the result in its summary.
- **A browser test makes what it reads** (24 November 2026): its own
  organization (`freshOrg`), and each record it opens, added through the
  API in the test, never one another test left behind. #679's keyboard
  test opened an item an earlier test had added, and failed on `main` the
  day a shard's split put it first.
- **A generated test is shown failing first** (24 November 2026): a
  property test, as `server/test/cost-follows.e2e-spec.ts` is with
  fast-check, runs once against the code before the fix and fails there,
  its shrunk case named in the commit. That spec's first generator passed
  on the old code too, most of its events falling on empty lots; one price
  a run, and stock taken only from a lot that holds some, made it fail on
  #677's shape. A case such a test finds is kept as a written test beside
  it (25 November 2026): a seed stops reaching its case once the generator
  or the library changes, as seed 678's did when the generator gained an
  item that starts lot tracking with stock on hand.
- **CI burns in the browser specs a pull request changes** (ADR-089's
  amendments): after the browser job's run, the tests of the specs it
  changes and of those importing a file it changes run in Chromium, with
  retries off (`--only-changed`, `.github/workflows/ci.yml`), each shard
  taking a third of the runs, within 20 minutes. They share a budget of
  750 runs: each test runs `floor(750 / tests)` times, at least once and
  at most five, so a change to a file every spec imports still burns in
  every test, fewer times each (#516). The job's summary says the tests ×
  repeats, the runs on each shard and the minutes they took. Its list,
  beforehand: `npx playwright test --list --only-changed=origin/main
  --project=chromium` in `client/`.

---

### What is worth a component test

Pure functions first — no rendering, most logic per test:
`lib/validation.ts`, `lib/format.ts`, `lib/tree.ts` including the
orphan case, `edit-location-dialog`'s `eligibleParents` (a real graph walk,
currently covered only by one expensive e2e test), and `lib/api.ts` —
`ApiError` construction, the 204 path, the array-message flattening.

Then components with real branching: `move-stock-dialog` (three modes, the
adjust direction flip — most branches of anything here),
`change-password-form` (the mismatch logic, and a security path),
`variant-row` (inline SKU edit and its blur commit),
`movement-history-dialog` (the direction reconstruction in `describe`).

Not worth it: pages, which are mostly loading and dialog state that e2e
already covers; the simple create dialogs, which fill fields and POST; and
`error-boundary`, `color-mode-select`, `form-error`, `auth-layout`.

---

## The repository's own lint rules (ADR-095)

Seven rules turn what reviews kept finding into lint. Each has an id, a lint
test of its own, and the cases that were there when it came, if any,
recorded, not fixed. The client's own rules are in `client/eslint-plugin/`, wired in
`client/eslint.config.js`.

| Requirement | Rule id | Refuses | Its lint test |
| --- | --- | --- | --- |
| R16 | `foundation/no-effect-in-component` | `useEffect` and `useLayoutEffect` in a component (`src/**/*.tsx`); a hook file (`use-*.ts`) and `src/lib/` keep them. A read goes to `useResource` or `useKeysetList`, anything else to a hook of its own (#720). | `client/src/effect-lint.test.ts` |
| R17 | `--max-warnings 0`, in `lint:ci` on both sides | A warning (#720). | `scripts/lint-ci.test.mjs` |
| R18 | `@typescript-eslint/no-explicit-any`, on the server | An explicit `any`. | `server/src/any-lint.spec.ts` |
| R19 | `foundation/no-numeric-corner` | A number in `borderRadius`, which multiplies the theme's corner; `0` and `999` stay. A corner is `RADIUS` in `client/src/theme/tokens.ts`, in pixels (#505). | `client/src/theme/corner-lint.test.ts` |
| R20 | `foundation/no-written-font-size` | A number, or a px, rem or em value, in `fontSize` outside `client/src/theme/`. A size is a variant or `rem(TYPE.…)`. | `client/src/theme/font-size-lint.test.ts` |
| R21 | `foundation/no-blind-wait` | In `client/e2e/`, `waitForTimeout` and `networkidle`. A test waits on an expect that retries or on a request it names; a time that is itself the check moves with `page.clock` (#445). | `client/src/e2e-wait-lint.test.ts` |
| R22 | `foundation/no-subtitle2` | The name `subtitle2` written as a string in the app's code. A type size is h5, h6, body1, body2 or caption (#593). | `client/src/theme/subtitle2-lint.test.ts` |

A new rule of this kind keeps to three things:

- **An id of its own,** never a selector under `no-restricted-syntax`. The
  suppressions file counts a file's cases by rule id, so two rules under
  one id could trade a case fixed for a new one.
- **A lint test beside the others,** run through the real config, which
  fails on a planted case and passes on a clean one.
- **It turns on with no change to application code.** A rule whose cases
  need a decision or a fix waits until they are made.

### Suppressions, which only shrink

- **`client/eslint-suppressions.json`** is ESLint's own file, counting each
  file's cases by rule. `npm run lint:ci` applies it: a recorded case
  passes, and any other fails like any error. The server has none, since
  R17 and R18 found no case; if a server rule needs one, it takes a file
  of its own in `server/`, the same way.
- **It only shrinks.** An entry that counts more cases than its file still
  has fails lint (exit 2, "There are suppressions left that do not occur
  anymore"). Fixing a case lowers the count in the same commit. A count is
  never raised by hand, and a new case of a recorded rule is fixed, never
  recorded.
- **Two commands,** run in `client/` or `server/`:
  - record, in the commit that adds a rule:
    `npx eslint . --suppress-rule <rule id>`;
  - prune, after fixing cases: `npx eslint . --prune-suppressions`.
- **An entry for a file deleted or renamed** is not seen by ESLint, which
  reads only the files it lints, and a new file at that path would inherit
  it. `client/src/lint-suppressions.test.ts` fails on one, and
  `--prune-suppressions` takes it out.
- **Only an error is recorded.** A rule at `warn` with a case that cannot
  be fixed yet is raised to `error` first, then recorded, as the server's
  `no-floating-promises` and `no-unsafe-argument` were. Four client rules
  from plugin presets are at `warn` with no case today
  (`react-hooks/exhaustive-deps`, `react-hooks/incompatible-library`,
  `react-hooks/unsupported-syntax` and, in tests,
  `testing-library/no-debugging-utils`). An unused `eslint-disable` is
  also a warning in ESLint 10, so it fails lint too.
- **ESLint writes the file with no newline at its end,** so
  `client/.prettierignore` leaves it alone; Prettier would add one back
  after every record or prune.
- **An editor may mark the recorded cases as errors.** ESLint's Node API
  does not apply the suppressions file, only its command line does, so
  `npm run lint:ci` is the verdict.

---

## Seeds

Two seeds grow with the app, and every feature adds what it needs to both
(ADR-081). Its build brief has a step for them; a feature with nothing to
add says so in its PR.

- **`npm run seed:demo`** fills a dev database with a demo organization
  whose screens, manual checks and walkthroughs work without setup: a
  feature's new screens open on real-looking records, in every state its
  checks name. CI runs it on an empty database, so a service it calls that
  changes shape fails there; run it locally after changing one ([engineering.md,
  *Moving code*](engineering.md#moving-code)). Each seeded step writes the
  audit row its route would, built with the interceptor's own
  `auditPayload`, but names the route's action, resource type and fields
  by hand, copied from its `@Audited` (`seed-demo-audit.ts`; the Owner's
  order steps in `seed-demo-orders.ts`): change a route's `@Audited`,
  change the seed.
- **`npm run seed:volume`** fills a database of its own with a year at
  realistic scale (`server/perf/README.md`). A new table gets rows in the
  proportions a customer would have, and a new hot query, one run on every
  request or every list, is added to `npm run perf:plans` and timed
  against ADR-051's budgets at both scales.

---

## Keys that rebuild a component

A component keyed by a value, so it starts again when the value changes,
gets a prefix naming what it is: `currency-${baseCurrency ?? ''}`,
`issue-closed`. Two siblings keyed by bare values collide as soon as both
are empty or closed, and React warns that it may drop one (#127).

A dialog's key goes on the component the page renders, as Ship's does
(`<ShipOrderDialog key={…}>`), never on MUI's `Dialog` inside it. The
fields are that component's state, and a key on the `Dialog` it returns
rebuilds only what is below it: the fields would open with what was typed
the last time. Lint refuses a key on `Dialog` (`client/eslint.config.js`).

## Loading states

Block only on what cannot be rendered around.

- **Whole-app** — the boot check alone. Until `/v1/auth/me` answers, the app
  does not know whether to draw itself or the login page (ADR-020).
- **Inline** — form submits. The page is already correct; only the button
  changes. Never replace a form with a spinner: the user loses sight of what
  they typed, and a failure leaves them re-orienting.
- **Progressive** — data inside a rendered page. Shell, nav, and headings draw
  immediately; the table area holds its space and fills in. A full-page spinner
  here discards structure already known to be correct, and flashes on every
  navigation.

Indicators are delayed ~250ms (`useDelayedFlag`). A response in 80ms should
never flash one — the flash reads as jank, no indicator reads as instant. The
delay is not optional in the other direction either: a spun-down free instance
takes about a minute to wake, and a blank page for that long reads as broken.

---

## Unsaved changes

A form that builds something a person would be sorry to lose (an order, a
product, a run, an RMA, a recipe) asks before it is thrown away (issue #54):

- `useUnsavedChanges(dirty)` with `UnsavedChangesDialog`, its message saying
  what would be lost in the page's words. Inside the app it holds the
  navigation (React Router's `useBlocker`, which is why the app uses a data
  router); closing the tab or reloading gets the browser's own prompt.
- `dirty` is anything typed or chosen; an untouched form leaves without a
  word. Stay is the default button; Leave is red.
- Call `release()` just before navigating away on purpose, after a save or
  on Cancel: a state change arrives a tick too late. A dialog that saves
  and closes needs none of this; its own Cancel already asks nothing.

## Back from a link inside the app

A detail page always offers Back (`PageHeader`); a top-level page,
reached from the menu, offers none, unless a link inside the app brought
the person there (#341). Such a link passes `OFFER_BACK`
(`client/src/lib/offer-back.ts`) as its router state, `state={OFFER_BACK}`
on a link or `navigate(to, { state: OFFER_BACK })` in code, so the page
knows from the link, not from a guess.

- **Passes none:** the menu, the trail above a record, an "up" link, and
  a move after an action, such as a delete. A new tab and a bookmark
  carry no state, so no Back, as before.
- **Kept while the page writes its own address:** a list's search, a tab,
  its filters and its sort replace the address with the location's state,
  through `useAddressWrite`, which `useListSearch`, `useTab`,
  `useListFilters` and `useListSort` share (#505's 58), so Back stays
  after the first letter typed, the first tab or the first filter chosen.
- MC-R69 checks each such link by hand.

## Status pages

When a page cannot show what was asked for, it says so in one shape, not a
bare heading or the server's raw error. `client/src/errors/` holds it:
`StatusPage` (an icon, a short title as the page's one heading, one sentence
of what to do, one or two actions, three on a crash, a reference where a
failure needs reporting) and the cases built on it.

- **An unknown address:** "Page not found", Go home and Search everything.
  Signed in, inside the app with the rail and the lookup; signed out,
  centred on its own with Sign in (`NotFoundRoute`).
- **A record that did not load:** `LoadFailure` with the error itself
  (`useResource` returns it as `failure`). A 404 is "This order doesn’t
  exist", in the page's words, with its list and the lookup; a 403 is "You
  don’t have access to this", naming who can change the role; no answer at
  all is "Can’t reach the server" with Try again. Anything else keeps the
  server's own message, since it says something particular.
- **A page whose code will not load** (ADR-081): every lazy import goes
  through `loadChunkOrReload`, which tries once more, then reads the
  version file. Unreadable is the offline page, which tries again by itself
  on the browser's `online` event, as `LoadFailure`'s does; a newer build
  loads the page in full once, then "A new version is ready"; the same build
  is a crash.
- **A tab outdated by the API** (ADR-081): "A new version is ready" with
  Reload, or, while the new build is still on its way, "A new version is
  being installed", which tries again by itself every minute while in
  front.
- **A crash:** the error boundary's "Something went wrong", with Reload, Go
  back when there is a page to go back to, and Go home, and a reference to
  quote (the server's request id, or one made and logged). Three, since a
  broken page is left most often for the one before it, and it clears when
  the address's path changes. Before sign-in, and around every page (the
  session's read, the new-version check, the frame), the page stands alone
  with Reload only, since Go home could lead back to what broke (#244).
  Every crash is reported with its reference (ADR-084).
- **A refused PDF opened from a link** (ADR-071, amended for #526):
  Print and Download PDF are plain links, so the app is not there to
  word the refusal. The PDF routes answer a page visit,
  `Sec-Fetch-Mode: navigate` or else an Accept preferring HTML, with a
  page of the same shape drawn by the server
  (`core/documents/refusal-page.ts`, bound by `PdfResponse`): its kind's
  icon, a title, the refusal's message, the way out where its code has
  one (`item_name_missing` opens the item) and the way back to the
  document's page, which reads Sign in after a 401; a failure says what
  to do and gives its reference. In the language `?locale=` asks for,
  which the app's links carry with its own (`usePdfLinks`), else the
  browser's; never cached, no script, styled from ADR-055's tokens, light
  or dark as the browser is. The app's own requests keep the JSON.
- Tones: calm (info) for what is not there, amber for what is not yours,
  red only for a real failure.

A new record page passes its load error to `LoadFailure` rather than
rendering it in an Alert.

## Responsive layout

MUI's breakpoint props (`sx={{ py: { xs: 3, sm: 8 } }}`), applied where a
layout actually breaks — not pre-emptively. A rule added for a width nobody
checked is a rule nobody can safely remove later.

Navigation is a rail beside the page from `lg` up (ADR-055), in three groups
defined once in `layout/navigation.ts`: the work, the records and places to look
something up, and the organization's settings. It folds to its icons, each named
in a tooltip, and each device remembers that. Below `lg` the same groups open in
a left drawer behind Menu: narrowing the window moves the links and
never hides one. Below `lg` the top bar's icons each have a word under them
(ADR-091), where the bar is wide enough for all of them (`layout/bar.ts`). The person's own things (profile, language, colour
mode, text size, sign out) stay behind the avatar at every width; Your
devices is on Your account (ADR-091). The top bar is slim and
sticky and never hides on scroll: the organization's name, where its logo will
go, then the bell and the avatar. Which elements show is CSS `display` at the
breakpoint, not a `useMediaQuery` branch, so the first paint is right; the hook
is used only to close an open drawer when the window widens past `lg`. A new
destination goes into a group in `navigation.ts`, never into the bar.

A screen's layout follows the same rule: CSS `display` at the breakpoint decides
what shows. The exception is a list whose table and cards would each draw every
row: CSS `display` would draw every row twice, one copy hidden, so it switches
with `useMediaQuery` and `noSsr: true`, which gives the first draw the width:
`TableOrCards` draws one or the other, as Items does, and `useCards` is the
same question for the rest of its page; Members asks it by hand until it is
next changed
([ADR-090, The width switch](adr/0090-the-design-language.md#decision--the-width-switch)).
Help's switch is a fix (#505); the other screens that branch on the width wait
in #567, each judged when next touched.

Rows that mix a label with actions (page headers, the recipe status row) are two
flex groups that wrap as wholes: the text group takes the remaining space down
to a floor, and below it the action group drops to its own line, right-aligned,
and wraps among itself if it is still too wide. A button never shrinks, so its
label does not wrap beside other buttons; it breaks onto a second line only when
it alone is wider than all its space, as on a phone at Larger text (set once on
`MuiButton`). A row of buttons wraps (`flexWrap: 'wrap'` with `useFlexGap`). One
filled button per group at most — the action the current state is waiting for;
the rest are text weight.

---

## The look (ADR-055)

Colours, sizes and corners come from `client/src/theme/tokens.ts` through the
theme. A component asks the palette by name (`color: 'text.secondary'`,
`bgcolor: 'background.paper'`, `<Chip color="warning">`) and never writes a hex
value. A value the design needs and the tokens lack becomes a token first. A
corner is `RADIUS` and a size one of the five below: lint refuses the rest
([the repository's own rules](#the-repositorys-own-lint-rules-adr-095), R19,
R20 and R22).

- **A colour given as a path goes in `sx`:**
  `sx={{ color: 'text.secondary' }}`. A `color` prop takes only a name
  (`primary`, `error`, `inherit`): MUI 9 ignores a path in Typography's
  prop and draws primary text (#196), and lint refuses one on any
  component. Lint cannot follow a path kept in a variable, returned by a
  function or spread in, so write it where the colour is used.
- **Muted text on a highlighted row** (a focused or selected option, a
  menu entry the keyboard is on) draws in the main text colour, set once
  in the theme: muted on MUI's state tints falls under 4.5 : 1.
- **A menu holds only its entries.** A title or an action beside them goes
  in a Popover above a MenuList, a dialog named by its title, its trigger
  with `aria-haspopup` and `aria-expanded`: in a menu, Tab closes it and
  the arrows skip anything but an entry.
- **Focus, when a control removes itself** (Mark all read once nothing is
  unread), moves to the next useful place, not to the page. A key pressed
  while a list loads stops the list taking focus when it arrives.
- **Two layers.** Brand (the accent, the radius) is what a rebrand, and later an
  organization, changes. Semantic (surfaces, text, borders, the five status
  tones) never takes the brand's colour.
- **Status is a tone, not a colour.** A chip's colour prop names one: default
  neutral, primary info, success positive, warning warning, error critical. The
  words on the chip carry the meaning, so nothing is told by colour alone.
- **Five type sizes, and one figure:** `h5` for a page title, `h6` for a
  section, `body1`, `body2` and `caption`; and `TYPE.figure`, a count read
  across a room, Home's tile's today (#505's 55). No capitals: `overline`
  is sentence case.
- **Text that grows** (ADR-075). A font size is rem, through the theme's
  variants: px ignores the person's text size. A width beside or around
  text (a field, a label column, a panel, a flex basis) is `rem(px)` from
  `theme/rem.ts`, so it grows with the text and cuts or wraps where it
  does at Standard. Spacing, borders, icon-only boxes and images stay px.
- **Links** take the accent and underline on hover; a link drawn in the
  colour of the text around it is always underlined. **Buttons**: one filled per
  group, as above; the rest text weight.
- **Density** is the theme's: compact with a mouse, 44px targets under a finger
  (`pointer: coarse`, `TOUCH` in `theme/media.ts`), a button, an icon button and
  a chip that does something today. Don't set a control's height on the page.
- **Focus** is one ring, 2 px in the accent, drawn by the theme on everything
  that takes focus (`MuiButtonBase`). Never remove an outline.
- **Contrast.** `tokens.test.ts` checks WCAG AA for every pair a reader reads,
  in both modes; a new token adds its pair there.
- **Paper** is a PDF the server draws (ADR-071), from its own sheet in
  `core/documents/sheet.ts`, and never the screen's theme or tokens. A
  printed document changes only on purpose.

### Shared pieces for screens (ADR-055)

Use these rather than writing the thing again on a page:

- **`StatusChip`** with a tone from `STATUS_TONES` (`theme/status.ts`). A new
  status adds its row to that table.
- **`ExpiryChip`** for any lot's expiry: days left within 90 days (amber, red
  within 30 or past) with the date beside it; the date alone further off. The
  thresholds are `EXPIRY_DAYS` in `lib/expiry.ts`. **`useExpiryStatus`**
  (`lib/use-expiry-status.ts`) is the same words and tone for a lot's own
  page: "Expired 4 days ago" beside its title (#479).
- **`displayQuantity`** for a quantity people read: no padding zeros, grouped.
  **`formatQuantity`** for a quantity in a field, which must stay what
  `toApiDecimal` accepts; **`fieldQuantity`** for one the app fills into a
  field for a person to change, without padding zeros and never grouped
  (ADR-099, review 43's 26).
- **`SelectHeading`** (`theme/select-heading.tsx`) for a heading among a
  Select's choices, never an option, as an Autocomplete's group heading
  is; each choice under it names the heading's `id` in
  `aria-describedby`, so it is read with its heading (ADR-099, K26,
  second review 9).
- **`useTab`** and **`DetailLayout`** for a record with three or more sections
  of different kinds: tabs kept in the address, a summary beside them. Fewer
  sections stay one page.
- **`FilterRow`** above a list: search, the list's selects, quick filters with
  counts. Never a column of full-width fields.
- **`FiltersButton`** inside `FilterRow` on a phone, for the fields a phone
  hides: one button, "Filters · 2", opening a sheet named by its heading
  with those fields, Clear and Show 12 (ADR-093, #481). Items' first.
- **`FilterChips`** under it: what a link narrowed or ordered that no button
  shows, each chip's × undoing it, focus then on the chip left or the page's
  heading (#505's 57).
- **`QuickAndDaysFilters`** for a list filtered by one quick filter at a
  time and a range of days, as Returns' tabs and Lent and borrowed's: the
  filter row, a phone's Filters button, the days' chip and what a link
  narrowed, each list giving its filters, its default and its words
  (ADR-099, R8).
- **`SelectField`** for a select with an empty choice: the choice named in
  words ("Everywhere", "All categories") and shown in the box, never a blank
  box (#274). The other selects move to it as their screens are next changed.
- **`useKeysetList`** with **`LoadMoreButton`** for a list read a page at a
  time: one hook for every list's Load more (#33), the cursor's name and what
  the first page carries beside its rows, such as Items' counts, its options.
  The button says "Show 50 more" given its page's size, and a next page that
  failed, "The next 50 could not be loaded." with Try again, given `failed`
  (#544): Items and Stock pass it, the other lists as they are next changed.
- **`ListTable`** for a list page's own table (ADR-090, amended November
  2026, #632), named by its `label`: its header stays under the top bar
  while it fits, and too wide for its box it scrolls sideways as a named
  region, its name pinned at the start. A record's lines, a dialog's table
  and one opened inside a row keep their own `TableContainer`. Within it,
  **`NUMBER_COLUMN`** (or `SortHeader`'s `number`) on a number column's
  header, as wide as its figures; **`ActionsHeader`** for the row actions'
  header, pinned at the end beside the name, which
  `actions-header.test.ts` holds for every list; and **`SPANNING_ROW`** on
  a row whose cells do not stand under the columns, an opened row's detail
  or a line across the row, which pins nothing.
- **`PlaceholderRows`** in a list's table body while it reads, its head kept on
  the page, so a header pressed to sort keeps its focus (#505's 54).
- **`EmptyState`** inside the list's panel when it is empty: the first-time
  message with no filter, "nothing matches" with one.
- **`ListError`** above a list whose read failed. When the first page failed
  (`useKeysetList`'s `failed`), it carries Try again and the panel is not
  drawn, so the page never says both that it failed and that there is
  nothing (#195); a failed Load more keeps its rows, without Try again.
- **`Reference`** around a document's number, a SKU or a lot code placed in a
  message (`{ sku: <Reference>{sku}</Reference> }`), so it never breaks at its
  hyphen; **`ReferencesWhole`** for text the server wrote, which keeps every
  hyphenated word whole (ADR-081). A code over 16 characters may still
  break, rather than run off a phone's screen; a page heading is left alone.
- **`LotLink`** for a lot's code wherever it appears: kept whole, a link to
  its trace, which offers Back (ADR-093; the design language's Rows).
- **`LotPickTable`** (`inventory/lot-pick-table.tsx`) for a line's Choose
  lots, in Ship's dialog and in Release's: each lot a link to its trace
  with its expiry, what is on hand and a field for how much to take, a
  Shelf column from a whole site. An expired lot is listed, "Expired N
  days ago", and takes no quantity, the line under the table saying why,
  by the server's `expired` and never a day count of the screen's own
  (ADR-097, #282).
- **`IconBadge`** for an icon on a tinted square or circle, a tile's, a
  card's, a way in's or a row's mark: square with the control's corner, or
  round, its colours the caller's (#505's 52). Never a box drawn by hand.
- **`FootSnackbar`** for a message at the foot of the screen (ADR-090,
  amended December 2026; #700, #545): its timer
  waits while focus or the pointer is on it, and runs again only once both
  have left (WCAG 2.2.1); MUI's runs again when either does. Under the
  toast provider it is drawn in the provider's one stack, which places
  every message above what is pinned at the foot and says their room, so
  two shown at once stack.
- **`UndoSnackbar`** for the message after something that can be undone, a
  `FootSnackbar` that goes by itself after `UNDO_MS`, since its change
  settles then. It draws the Undo itself, text in the message's colours
  with its ring in them, from the caller's `undoLabel`, `onUndo` and
  `undoRef`, and the Close every message has, which settles at once
  (#545).
- **`usePinnedFoot`** (`layout/foot-room.ts`) for anything pinned at the
  screen's foot, a list's bar or a dialog's buttons: it says how much of
  the foot it takes, by its size, never on a scroll, so a message sits
  above it; a bar measures by `fromItsHeight`.
- **`SavedWord`** (`account/saved-word.tsx`) for what a save on a page
  that stays says, beside the button or under the field it saved: a status
  region there before the save, brought into view (ADR-090, amended
  December 2026, R4).
- **`MoreMenu`** for a record page's acts it offers less often than its
  buttons, under one outlined More: a choice's `detail` says beneath it
  what it acts on, "Dec 8, 3 of VC-0402", and its `unavailable` why it
  cannot be done here, greyed and still reached by the keyboard, as a
  row's Actions says it (ADR-098, ADR-099). Nothing to offer, no button.
- **`ActionsMenu`** for a row's actions: a button reading Actions with a
  small down arrow after it, named for its row, "Actions for VITC-100", opening a menu of what the reader
  may do there, each choice run once the menu has closed; nothing to
  offer, no button (ADR-093; the design language's Rows). Stock's and
  Reorder's rows first; the others move as their screens are next changed.
- **`NameAndCode`** (`products/name-and-code.tsx`) for an item in a list's
  row or card: the cover or the type's icon, the name first in bold and the
  code grey under it, the name the row's one link (ADR-093; the design
  language's Rows). Items' rows first; the others move as their screens are
  next changed.
- **`OpeningButton`** with **`useOpenRows`** for a row that opens to the
  rows under it, a code's places or a place's lots: a disclosure button
  with its words and count, "2 places", its rows read each time it opens,
  "Reading…" past 250 ms, focus kept on it (ADR-093), read again while
  open whenever its `again` changes, as after stock moved. Its name holds
  its words first, "2 places: show where … is" (WCAG 2.5.3). Never a
  chevron alone.
- **`TableOrCards`** for a list's rows as a table from 600 px and as cards
  below, two grey cards while the cards are read; `useCards` asks the same
  width for the rest of the page (ADR-090's width switch). On a card,
  **`CardLine`** for a label and its value at the right.
- **`BIG_FIGURE`** (`theme/figure.ts`) for a figure read across a room:
  Home's tiles, Where it stands' figures, Movements' period.
- **`useLocations`** for the locations a filter or a form offers, read when
  it opens and only for a reader with `locations.view`, on `useResource`,
  with `retry` for Try again.
- **`useResource(path | null)`** for any read a page makes, a null path
  asking nothing: a quiet read, such as the counts beside a filter or a
  picker's marks, ignores its `error` rather than writing its own effect
  (ADR-093's review, 28).
- **`useFormCheck`** (`lib/use-form-check.ts`) for a form that checks itself
  (`noValidate`): given its fields in screen order, each with how focus
  reaches it, it holds each field's message, clears one when its field
  changes, and on a check that finds something says them all and focuses
  the first field's visible control. A field the server refuses is
  `useFocusRefused`'s until #310 brings it here. Receive stock, the return
  with no purchase, New order, Add a partner and Edit a partner use it; the
  other dialogs move to it as they are next changed (the design language's
  "Refusals at their field"; #310).
- **`treeOf`** (`lib/tree.ts`) for a tree the server sends flat, the
  locations' and the categories': each row's children mapped once, a row
  whose parent is missing at the top, never dropped (#551's 64).

The whole app asks a browser not to translate it: `translate="no"` on the
html element and Google's `notranslate` meta tag in client/index.html (#245).
The app speaks English, French and Chinese itself, and a browser's translation
also rewrites the page React draws, data with the words, so a code typed as m2
reads 平方米 (ADR-054 rejects it). Data (codes, numbers, names, addresses,
typed values) still carries `translate="no"` of its own, as `Reference` does,
for the day this is revisited: a customer whose staff read a language the app
does not offer.

A new screen gets a line in SCREENS in client/e2e/accessibility.spec.ts, which
runs axe for WCAG 2.2 AA in light and dark mode (ADR-055). A violation is
fixed, not excluded: no rule is turned off. Each line is its own test in each
mode, so one slow screen or browser cannot time out the rest (#230), and the
spec runs with reduced motion, so axe measures what has finished appearing,
never a dialog still fading in.

A link inside a sentence (a FormattedMessage `<link>` chunk) is
underline="always": colour alone does not tell it from the words around it.
Links standing alone, in a table cell or a list, keep the theme's underline on
hover. A control without visible text of its own, such as a switch in a table
row, gets an aria-label naming what it acts on.

A password is typed into PasswordField, never a TextField with
type="password": it adds the show and hide button, starts hidden, and keeps
autoComplete for password managers. A new one is chosen in NewPasswordField,
which adds its bounds, the hint, and the server's refusal at the field
(ADR-096).

## Supported browsers

What the build targets (Vite 8's default, "baseline widely available"):
Chrome and Edge 111 and later, Firefox 114 and later, Safari 16.4 and
later, on desktop and phone (iOS 16.4). In China that includes Edge, the
Chromium engines of 360, QQ and Sogou (index.html asks for them, never
their old IE engine) and WeChat's in-app browser on a recent phone.
Internet Explorer, and any browser's IE mode, is not supported.

- Code holds to that floor, not to the browser in hand. An API newer than
  the floor is used only where the browser has it, with a fallback
  elsewhere: `lib/person-initials.ts` builds an `Intl.Segmenter`, which
  Firefox has only from 125, when there is one, and otherwise splits text
  into letters with their combining marks. Built unguarded as the module
  loads, it would stop the whole app in those browsers. ESLint now holds
  the floor: `eslint-plugin-compat`, set to these browsers in
  `client/eslint.config.js`, fails such an API unless an `if` guards it,
  though its data stops near ES2022 and it cannot see a method called on
  a variable (`list.toSorted()`) or check CSS (#197).
- Nothing loads from another site: the font is bundled, Chinese uses the
  system's, and no analytics, CDN or Google service is called. A page that
  needs one would fail in mainland China; keep it that way, or make it
  optional.
- Playwright runs every spec in Chromium, and those `EVERY_ENGINE` in
  `playwright.config.ts` names in WebKit and Firefox too:
  accessibility, document-refusals, foot-message, form-dialogs,
  page-frame, save-says-so, sign-in-return and unreadable-entries; and
  mobile.spec on an iPhone's screen and engine. A spec that shares the owner's organization runs in Chromium
  only. Firefox runs in CI and with E2E_FIREFOX=1; Playwright's build of
  it cannot start on some macOS versions. In CI a pull request runs
  Chromium only, in three shards; every browser runs on main, nightly,
  and in a run by hand,
  `gh workflow run ci.yml --ref <branch>` (Actions → CI → Run workflow),
  for a branch that changes layout, mobile or sign-in. A label starts no
  run (#334).
- **Firefox on such a Mac,** and Linux WebKit as CI has it, run from
  Playwright's Linux image as a remote browser, the tests still on the
  Mac and no file changed (#231, #232). The image's version and the
  `playwright` it runs are the client's, as `npx playwright --version`
  in `client/` prints it:

  ```bash
  docker run -d --rm --init --name pw-browsers -p 127.0.0.1:3333:3333 --ipc=host \
    mcr.microsoft.com/playwright:v1.66.0-noble \
    /bin/sh -c "cd /tmp && npx -y playwright@1.66.0 run-server --port 3333 --host 0.0.0.0"

  # in client/
  E2E_FIREFOX=1 PW_TEST_CONNECT_WS_ENDPOINT=ws://127.0.0.1:3333/ \
  PW_TEST_CONNECT_EXPOSE_NETWORK='<loopback>' \
  node ../scripts/one-at-a-time.mjs browser-suite -- \
  npx playwright test e2e/accessibility.spec.ts --project=firefox
  ```

  `<loopback>` lets the container's browser reach the Mac's
  `localhost:5273` and `:3100`, so the session cookies stay on
  `localhost`. Without `E2E_FIREFOX` and with `--project=webkit`, it is
  Linux WebKit, which showed a flake macOS WebKit never did (#232) and
  times a keyboard drag apart from it ([Tests](#tests), 5631d0d8).
  `scripts/verify.sh` in full runs both itself, after the client's
  Playwright suite: the spec in Firefox, then in Linux WebKit, then
  `e2e/cut-text.spec.ts` in Linux Chromium, whose measures depend on the
  fonts, CI's being Linux's (ADR-054's as-built), from one
  container of its own on a free port, stopped whatever the result; the
  commands above are for a run by hand, and each builds the client and
  serves it on 5273 first, as any run does (Tests). A whole Linux WebKit
  run, as the full verify makes it, is the same call with `--project=webkit
  --workers=2 --trace=retain-on-failure` and no spec named. Linux WebKit
  runs there on two workers, CI's number, where Playwright's own on a
  12-core Mac is six (#715), so a local run and CI's differ in the
  machine alone. On the built client both pass (November 2026, #530, on a
  Mac not fully quiet): five runs of 181 tests at six workers took 2.5
  to 2.6 minutes each with none stopping on the start screen, and two
  runs at two workers 4.7 minutes, where the dev server's took 6.0 and
  one run in three stalled (#643). A failed run's
  `client/e2e/.output/` is kept in `tmp/linux-browsers/`, and Linux
  WebKit's holds the failed test's trace, opened with
  `npx playwright show-trace` (#521).
- The product's name is VITE_APP_NAME in the repository's .env, with one
  per language as `VITE_APP_NAME_<TAG>` (`VITE_APP_NAME_ZH_HANS`,
  `VITE_APP_NAME_FR_CA`), each falling back to it. A tab's title comes
  from `lib/tab-title.ts`, in the reader's language (ADR-082). The
  browser suite builds under the default name whatever .env holds, so a
  run on the Mac lays out as CI's (#883); a new language adds its own
  name there too, in `client/playwright.config.ts`.

## Versions

What each version in the project means, where it lives, and who moves it.

| Version | Where | Moves when | Read it live |
| --- | --- | --- | --- |
| Release | `server/package.json`, `client/package.json`, git tags, `docs/releases/` | Bob tags a release | `/api/health`'s `version`; Help's foot |
| API, major | the URL, `/v1` (ADR-013) | a break an outside program would meet | the URL |
| API revision | `server/src/common/api-revision.ts`; `info.version` `1.<n>` | a breaking change for the app's own client (ADR-081) | `/api/health`'s `apiRevision`; `version.json` |
| Build | the deployed commit | every deploy | `/api/health`'s `commit`; `version.json`'s `build`; Help's foot |
| Database schema | `server/src/database/migrations/` | each migration | `drizzle.__drizzle_migrations`, one row per file |
| Runtime | `engines`, `.node-version` (Node); ADR-002 (Postgres) | an upgrade, by its own PR | `node -v`; `select version()` |

`/api/health` and `/version.json` must name the same commit once a deploy
has finished; `deploy.yml` waits for the first before starting the second.

A report of a problem names the line in Help's foot (the release, the
build and its date), which finds the exact code the person ran. A
document that leaves the app, such as a PDF manual or a written
specification, names the release and the date it describes; the guides
inside the app need nothing, since they ship with the build Help's foot
names.

## Dependencies

- **Every branch** takes the in-range updates as a commit of its own at its
  start, and again before the reviews (`npm outdated` in `server/` and
  `client/`, then each package it names taken by name at the version the
  next rule allows, never a bare `npm update`). No overrides, except a
  patched release of the same major under a package that pins the
  vulnerable one exactly, as
  js-yaml's is, or a development tool's copy taken across a major where
  every command that uses it is shown working, as esbuild's under
  drizzle-kit is (ADR-019, amended); each named in its commit with what
  takes it out. A major version of a package itself is a change of its
  own.
- **Only versions at least 7 days old** (ADR-081): a freshly published
  version is where a hijacked package hides, and most are caught within
  days. Package by package: for each one `npm outdated` lists in range,
  `npm view <package> time --json` gives every version's publish time;
  take the newest in range published at least 7 × 24 hours ago, the
  Wanted version when it is that old, keeping `package.json`'s range as
  it is, and say on which day each of the rest comes of age. A package
  that publishes daily never lets its Wanted version come of age, so its
  newest version of age is the one to take. Never move back a version already locked: the rule keeps new
  releases out, it does not undo what is installed (#196's steps 1 and
  8). A package an update pulls in under another, under 7 days old, stays
  at its locked version when every range asking for it still accepts that
  one (`fix-ups-ci`'s step 15, 3 November 2026). Not `npm update --before`: it resolves every package to its
  cutoff, so it moves back whatever is newer, or fails where nothing in a
  range is that old, and a date alone cuts off at midnight UTC, about 8
  days (the square logo's step 2, 25 October 2026). A security fix is
  taken at once, its publisher and diff looked at first; any other
  exception is Bob's, named in its commit message.
- **The Dependabot alerts too:** the same step reads the Dependabot
  alerts page for every lock file, those of `server/`, `client/` and
  `scripts/fix-issue/`, since `npm audit` lags behind it and named none
  of Dependabot alerts 19, 21 and 22 when they opened (2 December 2026,
  [engineering.md](engineering.md#how-code-is-delivered)).
- **The indirect packages, by a refresh between two branches** (#770, 7
  December 2026): the packages no `package.json` names move in a pull
  request of their own on `main`, after a merge and before the next
  branch starts, at most once a week; never at a branch's step, which
  keeps its package-by-package rule above. In order:
  1. `npm --version` is 11.10 or later, or the refresh stops: an npm that
     does not know `min-release-age` refreshes with no gate at all.
  2. `npm update --min-release-age=7 --prefer-dedupe` in `server/`,
     `client/` and `scripts/fix-issue/`, the three lock files alone
     changing. npm's own gate takes the newest version in range published
     at least 7 × 24 hours before, to the second. `--prefer-dedupe` keeps
     one copy where a range allows it: without it the first refresh added
     a second `playwright-core`, 1.65.1, under `@axe-core/playwright`'s
     peer range, beside the pinned `@playwright/test`'s 1.64.1. The ranges
     in `package.json`, the pinned packages and the overrides stay as they
     are. An error naming a package stops the refresh and is reported.
  3. Nothing moved back: the gate is `--before` underneath, which can move
     a locked version back, as the rule above says. This prints each one,
     path by path, to put back and name in the commit:

     ```bash
     q='.packages | to_entries[] | select(.key != "") | "\(.key) \(.value.version)"'
     for d in server client scripts/fix-issue; do
       LC_ALL=C join <(git show origin/main:$d/package-lock.json | jq -r "$q" | LC_ALL=C sort) \
         <(jq -r "$q" $d/package-lock.json | LC_ALL=C sort) |
         while read -r pkg from to; do
           [ "$from" = "$to" ] || [ "$(printf '%s\n' "$from" "$to" | sort -V | tail -1)" = "$to" ] ||
             echo "went down in $d: $pkg $from -> $to"
         done
     done
     ```

     A package that moved place in the tree is not compared path by path;
     the list by name in step 5 shows it. `sort -V` puts a prerelease
     after its release, so a move from `1.0.0-rc.1` to `1.0.0` prints as
     gone down: such a line is read by hand.
  4. `npm ci` in each folder, so each lock file installs as written, then
     `npm audit` in each, and `scripts/verify.sh` in full, since any
     package may move.
  5. The pull request lists every package that moved, by name, from and
     to, with the counts by folder, the direct packages that moved inside
     their range among them.

  A package under 7 days old is held by the gate itself; a security fix
  younger than that is taken by name with `--min-release-age=0`, its
  advisory named in the commit. The gate is not set in a project
  `.npmrc`, for every install: it would change each branch's step.
- **A raise of `@playwright/test`,** which is pinned exactly, is read in
  every browser before it merges (#521, 19 December 2026): a pull
  request's CI runs Chromium alone, and would pass a release whose
  Firefox or WebKit build breaks, as 1.65.0's Firefox crashed on the
  accessibility spec's pages in the Linux image and nowhere else. In
  order:
  1. `npx playwright install --dry-run` in `client/` names the builds the
     release brings; one that carries a build already seen failing is
     not tried.
  2. Before any commit, the Linux browsers' part of the full verify,
     three runs in a row, since a page that crashes can pass on a retry:
     `node scripts/one-at-a-time.mjs linux-browsers -- bash scripts/verify.sh --linux-browsers`.
  3. `npx playwright install --no-remove chromium webkit` in `client/`,
     once on the Mac: nothing else installs a release's browsers
     there, and the suite stops at its first test without them. They
     are kept in the user's own cache, which every working folder
     shares, so a second folder needs none; `--no-remove` keeps the
     builds a folder still on the release before runs with.
  4. `scripts/verify.sh` in full, then every browser on CI by hand on
     the branch's last commit ([Supported browsers](#supported-browsers)).

  A release that fails keeps the pin where it is, and is skipped by its
  version in `.github/dependabot.yml`, with its issue. The way back
  after a merge is one revert of the pin: nothing the application ships
  depends on it.
- **A new tool or package** is pinned to a release at least 14 days old.
- **A high advisory in what ships, with no fixed release yet,** fails
  CI's audit (#268, ADR-084), and with it every deploy, a hotfix's too,
  since the deploy follows CI on `main` (ADR-081). `npm audit` has no
  list of findings to ignore, so: an override to a release that fixes
  it, as above, where one exists; where none does, the audit's level
  lowered to `critical` in `ci.yml`, in a commit of its own that names
  the advisory, and raised back once a fixed release is taken.

## Production readiness

`/production-readiness` (ADR-081) reports on what real users need. It runs:

- **in every feature's review step,** after `/code-review`, on the sections
  the change touches (deploys for CI or deploy changes, performance for a
  new hot query, security for anything near sign-in or permissions);
- **on the whole app once before real users,** with its device pass
  (tablets, foldables, a phone held sideways), and again **before each
  release tag**;
- **on the sections a change of host or plan touches,** such as a paid
  database or a new region.
