---
status: accepted
date: 2026-11-27
areas: [home, stock, database]
amends: [ADR-045, ADR-051, ADR-093]
---

# ADR-095 — The counts kept ready: facts for each code, written with the save (amends ADR-045, ADR-051 and ADR-093)

## Context

Four reads are past 300 ms at large: Stock's counts, the Lot view's
counts, Home, and Home for a newcomer. ADR-051's Watch on Inventory's
by-code counts fired on 22 November 2026 and again on 24 November, and
names the remedy: the figures kept ready rather than worked out at each
read, an ADR of its own. Issue #716 holds the figures:

| Read, p95 in ms at large | 22 Nov | 24 Nov, before | 24 Nov, after the costs half | 25 Nov, a machine left alone |
| --- | ---: | ---: | ---: | ---: |
| Stock's counts | 371 | 353 | 387 | not timed |
| The Lot view's counts | 368 | 330 | 391 | 321 |
| Home | 384 | 384 | 437 | not timed |
| Home, a newcomer | 303 | 312 | 366 | not timed |

The branch after ADR-094 made the waiting set cheaper first (#664) and
moved none of the four. Each is one or two statements that read the
organization's stock whole, every time. From the plan check of 24
November, at large:

- **Stock's counts,** one statement of about 200 ms: the codes the list
  holds, with their three row filters (47 ms), and the figures of the
  1,000 codes with a reorder point (125 ms).
- **The Lot view's counts,** one statement of about 177 ms: 13,245 lots
  at their places, the waiting set (35 ms) and what waits among them
  (78 ms).
- **Home,** two statements: its ten counts, of which three take 23, 49
  and 41 ms, and Low stock's count over every point's position (86 ms).

Two things in the code decide what can be kept:

- **A count here is not one number.** Each quick filter's count is the
  rows its list shows with the other filters on (ADR-093, R3): the
  item's type, its category, one place, one item, the search, Include
  empty and the other quick filters. It is also counted against the
  organization's today (ADR-072): a lot that expires tonight changes
  Expiring soon, Expired and, since it stops being usable, Low stock,
  with no write at all.
- **A code's status reads eight tables:** stock levels, lots, places,
  production runs and their lines, sale lines, purchase lines, reorder
  points and items (`code-figures.ts`, `usable-stock.ts`,
  `availability.ts`). So a save in Orders or Production changes a
  count on Stock and Home.

Only one of the four has a figure from a quiet machine: the others were
timed beside a container of another project restarting in a loop, and
their controls said so. The folder `out-after/` of 24 November holds
that first batch (528, 494, 681 and 524 ms), not a result.

The branch is `adr-095-counts-kept-ready`, from `main` at 463a15e1,
planned in the chat on 27 November 2026. With it rides #720's rule for
effects and the first rules of the clean-up's read of `main` against
five layers (design, static checks, verification, prose, review), each
a commit of its own.

### Requirements, as confirmed

The maintainer confirmed these on 27 November 2026, before drafting,
with the assumptions and what is not included, and answered the
questions 1a to 8a; then the check's 9a to 15a. Each set of answers was
checked against production practice, which added the guards E1 to E8,
written into the rows they change. A step is the brief's.

| R | What | Done when | Step |
| --- | --- | --- | --- |
| R1 | A fresh "before" on a quiet machine, before any server change | The four reads, Include empty's counts and each quick filter alone are timed at both sizes, with two controls | 12 |
| R2 | The four reads are fast at large (1a): Stock's counts, the Lot view's counts, Home, Home for a newcomer | Each p95 is under 200 ms, the median of three rounds at ten connections, the controls at their "before"; the as-built gives each read's growth from small to large beside today's seven times, and ADR-051 gains a Watch line that fires at 240 ms (E1) | 21 |
| R3 | A count is its list's rows, everywhere it shows: Stock's five quick filters and its total, the Lot view's, Home's Low stock, Expiring soon and Waiting for a cost tiles with their late counts, Reorder's counts, Items' stock figure, the bell's low stock notice | A generated test compares each kept figure with the worked-out one after every kind of write; today's tests of the counts pass unchanged | 16, 17, 18 |
| R4 | Right with every filter: the type, the category, one place, one item, the search (a name, a code, a lot, a supplier's lot, a former code), Include empty, and another quick filter on. Fast as well for the page as it opens, each quick filter alone and Include empty (2a) | A test for each filter; the other forms are timed once, and one past 300 ms goes on ADR-051's Watch | 16, 17, 21 |
| R5 | Right when the day changes, with no write: Expiring soon, Expired, Low stock and Home's late counts, by the organization's today; and when its warning days change | A test moves today past a lot's expiry and past the organization's midnight, and the counts follow | 16 |
| R6 | Right after every write that can change them (3a): any movement; a lot's expiry edited, lot tracking started, stock moved to another lot; a sale or a purchase confirmed, changed, shipped or received, cancelled or closed; a run released, issued or closed; a reorder point set or removed; a place marked available or not; an item made inactive or removed; a cost given | The build's inventory lists every write route; a test fails when a route that changes a figure does not write it; each is in the generated test or has its own | 13, 15, 16 |
| R7 | Saves stay fast | The two timed writes that move stock pass their budgets at small and are timed at large before and after; the concurrency check passes; two saves on one code from two routes, a shipment and a sale confirmed, neither deadlock nor lose a count (E2); a save with many lines writes its rows in one statement (E6) | 15, 21 |
| R8 | Drift is found and mended (5a): a kept figure that no longer matches the worked-out one | A test plants a wrong figure; the hourly comparison mends it and reports it to the error tracker, with ids and the two figures and no name; it takes its organizations from the Activity log, not from the kept rows, under a cap each hour, and its first passes after a start cover every organization (E4, E8); a command rebuilds one organization or all | 19 |
| R9 | No wrong or empty count while figures are rebuilt (4a) | An organization whose rows are missing, or were written under an older rule (E5), gets the worked-out answer; one answered that way outside a rebuild is reported (E3); a test for each | 14, 19 |
| R10 | The deploy needs no step by hand | The migration adds an empty table and passes the check against the running release; the rows are filled after the application listens, one organization at a time, in short transactions (E7); a read-only check on the live database before the merge lists what it counts | 14, 19, 25 |
| R11 | One definition of each rule: a kept figure is written from the code the lists read, never a copy | The stock rules file says so; the comparison test's truth is the worked-out read; a change to the rule raises the rows' version (E5) | 14, 22 |
| R12 | Kept rows belong to an organization, are read through `TenantDb`, go when it is deleted, and count as worked-out data in its export | The tenancy, deletion and export tests cover the new table | 14 |
| R13 | Only the speed changes: no API change, the revision stays 7, no screen changes | `server/openapi.json` is unchanged; the pictures compare with no difference | 17, 18, 24 |
| R14 | Both seeds leave the figures right; the timed reads gain what R1 adds | Every budget passes at small; the plan check passes at both sizes | 20 |
| R15 | The docs: this ADR; ADR-051 amended, its Watch on the counts closed with the figures; the handoff; the lessons of 26 and 27 November | The docs' verify passes; the index lists ADR-095 | 1, 2, 22, 26 |
| R16 | Effects only in hook files (#720): lint refuses `useEffect` and `useLayoutEffect` in a component | Its lint test fails a planted case; 101 cases in 67 files are recorded; lint fails on an entry no longer needed | 4 |
| R17 | Lint fails on a warning, client and server | `lint:ci` runs with `--max-warnings 0` on both; today's warnings are counted by the step, their rules raised to errors and their cases recorded, none fixed here | 5 |
| R18 | No explicit `any` on the server | The rule is on and lint finds none | 6 |
| R19 | No numeric corner in `sx` (#505's 51) | Its lint test; 29 cases in 16 files recorded | 7 |
| R20 | No font size written in a component | Its lint test; 4 cases recorded | 8 |
| R21 | Browser tests wait for what they check: no `waitForTimeout`, no `networkidle` | Its lint test; today's cases recorded, the count taken from the step's own lint run | 9 |
| R22 | No `variant="subtitle2"` (#593, 15a) | Its lint test; 14 cases in 11 files recorded | 10 |
| R23 | The seven rules and the suppressions file named in the conventions | The section is there | 11 |

Assumptions:

- **A1.** "At large" is the large volume database as it stands, not
  seeded again, so before and after read the same data.
- **A2.** The kept figures are a table in Postgres that the application
  writes: no new service, since ADR-005 has no job queue.
- **A3.** No count changes its meaning: ADR-093's and ADR-094's rules
  stand, Low stock holding the out among them.
- **A4.** The rider changes no application code. Each rule has an id of
  its own, in a small lint plugin of the repository's own, since
  ESLint's suppressions file counts by rule and file, and two rules
  under one id could trade a fixed case for a new one.
- **A5.** The hourly comparison rides the hourly timer the application
  has, which runs only while Render's free service is awake. No count
  depends on it being awake (12a).

Not included:

- **N1.** Stock value's totals, 193 ms at large (6a): their Watch has
  not fired.
- **N2.** The lists' own pages and sorts, which stay on the Watch.
- **N3.** #626's exports, #630's sort and #605's stored label.
- **N4.** The later rules of the clean-up's list, L1 to L15, each with
  its place: a rules pull request after this one and before #553 (L2,
  L3, L5, L7, L8, L10, L12 to L15); with its area's branch, the sweep
  at the latest (L1 and L4 with #310's dialogs, L6 by area, L11 with
  #170); and #553's planning (L9).
- **N5.** A quiet read on `useResource` (7a): #720 filed it as riding
  here, and it waits for its first caller, since an option nobody calls
  has no proof.

### Checked before drafting

Read: `tmp/adr-095-counts-kept-ready/check.txt` (the areas costs,
home, stock, database and ui; 133 open issues, 90 with their text and
comments), the Deferred lines of those areas' ADRs, ADR-051's Watch,
ADR-025 and Open decisions. The `ui` issues that only change a screen
were searched for this branch's issues, lint, effects, counts and
budgets, not read whole.

- **Fired, and taken here:**
  - **ADR-051's Watch on Inventory's by-code counts,** fired twice: #716.
  - **ADR-051's Watch on Home with the data,** whose remedy is the counts
    kept ready: 384 to 437 ms at large.
  - **ADR-051's Watch on Home's Expiring-soon count,** two plans of
    nearly equal cost: its trigger, Home past 240 ms at large, is met,
    and a count over kept facts no longer hangs on fresh statistics.
  - **#720:** its rule for effects and lint failing on a warning (R16,
    R17).
  - **#505's 51,** a lint rule against numeric corners (R19).
  - **#352's last line, in part:** Home's Low stock count no longer reads
    every open line.
- **Not fired, and left:**
  - **ADR-051's Watch** on Stock value's totals (193 ms), on Reorder's
    positions (173 to 176 ms) and on a late cost's walk (#714's 98).
  - **#226,** the plan check's rule: it is L2 of the later rules. Every
    join this branch adds names the organization.
  - **#609, #611, #640, #701, #708's first line and #669's 4:** each
    changes what a person sees (14a). The kept row is where each will
    read from.
  - **#314, #712 and #714's fifth check:** not this branch's files.
  - **#631, #649 and #551's copies:** the lines they name are not the
    lines this branch changes.
  - **ADR-093's Deferred and Open decisions:** nothing fired.
- **Found while checking:**
  - **ADR-025 already says how a kept figure is written:** by the
    application, in the save's own transaction, and never by a trigger.
    10a follows it.
  - **ADR-025 keeps its comparison in the tests,** not on a schedule,
    while the data is small. 5a goes one step further, because these
    rows depend on the date and on eight tables, where a stock level
    depends on its movements alone.
  - **#593** asks for a lint rule the list missed (R22).
  - **#625,** Items' first page working out the Low set on every read,
    lies outside the five areas, so its text was not read. It is read
    before the brief's step 18, which decides whether it rides.
  - **The item's lock (ADR-045) is taken in one file today,** so 11a
    adds it to each write route in R6's list.
  - **About 3 December the live database is replaced.** A new database
    starts with no kept rows, which 13a answers with no step by hand.

## Decision — facts for each code, and a flag for each lot at a place (9a)

- **Nothing is kept for an organization as a whole.** A row of numbers
  would serve only the page with no filter, and be wrong at midnight.
- **A row for each code** holds what the counts read of it: whether the
  lists hold it, its usable stock, what is coming and what sales still
  need, its position and status against its reorder point, the soonest
  expiry of what it has on hand, and whether any of its stock waits for
  a cost. Holds stay worked out, never stored (ADR-045): the row keeps
  none.
- **A flag for each lot at a place** says whether it waits for a cost,
  as the Lot view's counts read it.
- **Every count is still counted at each read,** over these rows, with
  the filters asked and the organization's today. So each filter's
  count stays the rows it shows (ADR-093, R3), and a filter the kept
  row cannot answer, one place among them, is worked out as today.
- **Only what costs time is kept.** The list above is from the plans of
  24 November; R1's "before" confirms it. A fact whose part of a count
  takes under 10 ms at large is not kept, and where the "before"
  disagrees with this list the step stops for a choice.

## Decision — written by the application, in the save's own transaction (10a, 3a)

- **One function writes a code's row,** called by each write route that
  can change it, inside that route's transaction. A count is never
  behind a save: a person who has just received stock sees it counted.
- **No trigger.** ADR-025 rejected one for stock levels: rules in two
  languages, out of sight of the tests.
- **A test lists the write routes,** as the permissions test lists
  every route, and fails when a route that changes one of the eight
  tables neither writes the rows nor is listed with its reason.
- **What goes round the routes** is named too: the seeds rebuild at
  their end (R14), and a later migration that changes one of the eight
  tables raises the rows' version (E5), so every row is worked out
  again.

## Decision — a row is worked out again, under the item's lock (11a)

- **The save works the code's row out again from the one rule,** the
  same code the lists read (R11), and stores the answer. It adds and
  subtracts nothing, so a return, a void or a reversal, and two events
  in either order, give the row the rule gives.
- **The item's lock first, the rows last** (E6). Each such save takes
  ADR-045's lock on its items, in item order, before it reads, and
  writes the rows as its last statement. Under Postgres's read
  committed, that statement sees every save that held the lock before
  it. Without the lock, two saves on one code could each store a row
  that lacks the other's change.
- **One statement for all the codes of a save,** so an order of thirty
  lines writes thirty rows at once.

## Decision — a row carries the last day it is true (12a)

- **A code's figures change with the date only when one of its lots
  expires.** So each row holds the last day it is true: the day before
  the soonest expiry among its usable lots, or none.
- **A read uses the rows still true today** and works out the others,
  with the same rule, in the same statement. A lot expires on 3
  December: its code's row is true through 2 December, and from 3
  December that one code is worked out until its row is renewed.
- **The hourly timer renews rows past their day.** No count waits for
  it: with the service asleep for a week, the first read is slower and
  still right.
- **Expiring soon and Expired** are read from the kept expiry against
  today and the organization's warning days, so neither a new day nor
  a change of the days needs a write.

## Decision — the table starts empty, and the worked-out read stands behind it (13a, 4a)

- **The migration adds the table and fills nothing.** Filling it in SQL
  would be a second copy of the rule.
- **An organization with no rows, or with rows of an older version,
  gets the worked-out answer,** today's read, slower and right. The
  same read stands behind a rebuild.
- **The rows are filled after the application listens** (E7): at
  start-up and at each hour, one organization at a time, its codes in
  batches, each batch a short transaction. The command fills one
  organization or all.
- **A fallback is seen** (E3): an organization answered by the
  worked-out read outside a rebuild is reported to the error tracker,
  so a fill that never finished does not hide behind a slow page.

## Decision — drift found each hour, mended and reported (5a)

- **The hourly timer compares** kept rows with the worked-out ones,
  mends a difference at once, and reports it to the error tracker with
  the organization's and the code's ids and the two figures, never a
  name (ADR-084).
- **It reads its organizations from the Activity log** (E8): those with
  a write since its last pass. The kept rows cannot say this
  themselves, since the fault it looks for is a write that did not
  reach them.
- **Under a cap each hour** (E4), and after a start its first passes
  cover every organization: the release before this one wrote no rows,
  and may have saved while this one filled them.

## Decision — what fast means, and for which reads (1a, 2a)

- **Under 200 ms at large,** p95, the median of three rounds at ten
  connections, for the four reads; a third below the 300 ms the Watch
  fired at.
- **Fast as well as right:** the page as it opens, each quick filter
  alone, and Include empty. Every other form stays right and is timed
  once.
- **A new Watch line replaces the one that fired** (E1): the counts
  past 240 ms at large in two runs; then its plan first.

## Decision — the rider: seven lint rules, recorded, first on the branch (8a, 15a)

- **Seven rules,** R16 to R22, and their section in the conventions,
  R23: each rule an id, a lint test and a commit of its own, before
  the first commit of the counts, so any one can be dropped without
  touching them.
- **Today's cases are recorded, not fixed,** in ESLint's own
  suppressions file, which only shrinks: lint fails on an entry that is
  no longer needed.
- **A rule rides only if it turns on with no change to application
  code.** A rule that needs a decision or a fix is one of the later
  rules (N4).
- **Past a third of the branch's time, the rider is split off.** The
  clean-up's guess for it is 1 to 1.5 hours.

## Decision — how it behaves

No screen, flow or state changes, so this ADR has no interaction table
and no board: each screen keeps the five states its own ADR drew. What
a person may notice is the counts beside the quick filters, and Home's
tiles, arriving sooner.

## Considered and not done

- **One row of numbers for each organization (9b).** The fastest read,
  but right only with no filter, and wrong at midnight until rebuilt.
- **A materialized view (9c).** No code in the saves, but Postgres
  refreshes it whole, so each refresh works everything out again.
- **A database trigger (10b).** It cannot be forgotten; ADR-025 says
  why not, and the routes' test answers the forgetting.
- **Adding and subtracting (11b).** A few milliseconds faster a save,
  but a second copy of each rule, and the usable stock's rule is no
  plain sum.
- **The timer renewing every row after midnight (12b).** Wrong until
  it runs, on a service that sleeps.
- **The migration filling the table (13b).** A second copy of the
  rule, in SQL.
- **A count a few seconds behind, from a short cache (3b).** A much
  smaller build, but the first read after it lapses is as slow as
  today, and a person sees the old count after their own save.
- **Riders that change a screen (14b):** #611's lot and place, #640's
  "in a draft" on Home. With none, the pictures and the API file prove
  that only the speed changed.

## Deferred — each with what brings it in

- **Stock value's totals kept ready (N1).** Trigger: past 300 ms at
  large.
- **A kept fact for one place,** so a count with a place chosen is fast
  too. Trigger: that form past 300 ms at large, or #409's summary by
  place.
- **The lot and place Expires first means (#611), and Home's Low stock
  saying what a draft covers (#640).** Trigger: the next change to
  Stock's or Home's screens; each reads from the kept row.
- **A chip counting what it would show alone (#701).** Trigger: its
  decision; the kept facts serve either answer.
- **A queue, and a worker that fills and compares outside the web
  process.** Trigger: ADR-005's, or a fill that slows requests on the
  paid plan.
- **The later rules, L1 to L15 (N4).** Trigger: this branch's merge,
  for the rules pull request; each area's branch for the rest.

## Consequences

- **Every write route that changes one of the eight tables** now takes
  the item's lock and writes the rows, and the test of the routes
  holds the next one to it.
- **A second place holds a code's figures,** written from the one
  rule. The stock rules file says a list never adds up its own, and a
  kept row is never written but by the one function.
- **A change to the rule raises the rows' version,** and so does a
  migration that changes what the rule reads; "Adding a migration"
  gains the line.
- **Migration 0087** adds the table and the flag; `npm run
  migrate:all`, then each volume database.
- **The reviews walk no journey:** nothing a person sees changes, so
  the panel has nothing to walk, and the review step says so.
- **The build order,** each a commit or a few, the brief's steps: (1)
  this ADR and the handoff; (2) the lessons; (3) the dependencies; (4
  to 10) the seven rules; (11) their section in the conventions; (12)
  the "before", then a stop; (13) the inventory of the writes and the
  reads, then a stop; (14) the migration, the table, the one function
  and the worked-out read behind it; (15) each write route, the lock
  and the routes' test; (16) the generated test and the day's tests;
  (17) Stock's and the Lot view's counts; (18) Home, Reorder, Items
  and the bell; (19) the comparison, the fill and the command; (20)
  the seeds and the timed reads; (21) the "after", then a stop; (22)
  the docs; (23) the dependencies again; (24) the reviews; (25) every
  browser, the live check and the pull request; (26) the as-built.

## Amendment (November 2026) — as built (#726)

The branch, `adr-095-counts-kept-ready`, built from 27 to 29 November
2026 by its brief, versions 1 to 6, in the ignored
`tmp/adr-095-counts-kept-ready/`, from `main` at 463a15e1: 47 commits
at its push (3cfbeaba), then this as-built, pull request #726. Where
building settled or changed the decisions above:

### The requirements, each marked

| R | Now |
| --- | --- |
| R1 | Met, with no commit: timed on 28 November. At large Stock's counts 398 ms, the Lot view's 355, Home 421, Home for a newcomer 300; the controls 25 and 12 |
| R2 | Met: 42, 116, 144 and 137 ms at large, the controls 26 and 12; from small to large 1.6 to 3.1 times, where it was 6.0 to 9.5. ADR-051's amendment for #726 has every figure and the Watch line at 240 ms (E1) |
| R3 | Met (0ac51fc1, 629280dd, 59bbe736): the generated test, seed 716, 25 runs, each kind of write served; a fact planted wrong moves each count, its rows and its export alike. "Items' stock figure" is Items' Low set, which counts items where a kept row is a code's (E9) |
| R4 | Met, one form on the Watch (S14a): 27 filter forms read both ways. At large each quick filter alone 40 to 44 ms on Stock and 110 to 111 on the Lot view; Include empty 37 and 195. Stock's counts with one place chosen read 242 ms against 221: under 300, and on ADR-051's Watch |
| R5 | Met (0ac51fc1): today moved past a lot's expiry day and past the organization's own midnight with no write, the warning days changed, and the time zone changed on and back |
| R6 | Met, and wider than written (92950c2b to d4ab09b4, c827c769, 8126cdff): 27 of 134 write routes keep facts, each named in the routes' test with what it changes, the other 107 with their reason. A fact reads eleven tables, not eight. Two edits sent at once, of a place or of an item, could leave a kept row wrong: the reviews' 17 and 18, mended, each with its test |
| R7 | Met: at large the receipt 26 to 49 ms and the shipment 41 to 63, under a budget of 500 (68 and 87 before migration 0088). Two saves on one code from two routes neither deadlock nor lose a count (E2); one statement writes all a save's rows (E6) |
| R8 | Met (0fde39f7, 8433dd08, 36266877, 1606627a, 6f21cf33): a pass sends one report with its count, and a lasting failure one until it clears (review 21); each stage of a pass runs on its own (review 20); `npm run code-facts:fill` for one organization or all |
| R9 | Changed (73053afe, ad21de72): an organization whose kept facts are not read runs the statements of before this branch, not the reader with every row worked out, which took 2.4 s at large (S13a, E15). "Not read" is not filled, filled under an older version, or more than 1 % of its code rows past their day |
| R10 | Met (26c0faff, 0fde39f7, b59c17dc): two migrations, 0087 and 0088, each adding only; the fill after the application listens, 5,000 codes in about 2 s. The live check of 29 November listed 87 migrations, 6 stock rows, none whose lot is another code's, and 4 organizations, the largest of 37 codes |
| R11 | Met, with one shape apart (26c0faff, 557a5b23, b59c17dc, e3d36351): the lists' builders moved into the one file, their SQL the same text. A save's soonest expiry joins by the lot alone (S19a); a test holds the two shapes to the same rows |
| R12 | Met (26c0faff): three tables, each in `NOT_EXPORTED` with its reason (S9a), cascading from the organization |
| R13 | Changed (0fde39f7, 557a5b23): `npm run api` writes one enum, `fulfillment`, with its values in another order in three places of the two generated files; the values and the revision, 7, are as they were (S12a). Of 1,002 pictures against `main`'s, 981 are identical, 17 differ by 1 in 255 on a few pixels, and 4 of Home by the order of Recently opened, a race between the workers that a rerun of Home alone clears |
| R14 | Met (ac00c0b7): both seeds end by the fill the command runs; four timed reads and four probes more |
| R15 | Met (714e32b7, 216da2bb, 557a5b23, this as-built) |
| R16 | Met (ce893b14): `foundation/no-effect-in-component`, 101 cases in 67 files recorded, in a component file (`.tsx`) alone. ESLint does not see an entry for a file deleted or renamed, so a test does |
| R17 | Met (eaea386c): no warning on either side today; the server's two rules at `warn` raised to `error`, since only an error can be recorded |
| R18 | Met (3824a327): lint finds none |
| R19 | Changed (86211ea1): 30 cases in 17 files, the script having missed a breakpoint's; `borderRadius: 1` is refused, 0 and 999 alone staying |
| R20 | Met (fd2f38bb): 4 cases in 4 files, three of them icons |
| R21 | Met (d55c051d): 9 cases in 7 files; `networkidle` refused in every form |
| R22 | Changed (d7143f06): the name is refused in any form, a prop passed on and a type that offers it among them, which is what gives 14 in 11 |
| R23 | Met (30c955d0, b6fa3181, e148affa): the section; then the lint tests' one setup and the rules' one file of helpers (reviews 6 and 7) |

### Decided while it was built

- **#625 rides (16a):** Items' Low set reads the kept status, 167 to 55
  ms at large, and its first page 180 to 68.
- **The row keeps what is coming and what sales still need (S2a),**
  each under 10 ms to work out: no count reads them, only the
  comparison, so its report can say which part was missed.
- **Where the waiting flag lives (S3a, S5a):** `waiting_pools`, a row
  for a code and its lot, or for no lot, while any of its value rows
  waits, with how many. Home's tile adds them up. 9a's "a lot at a
  place" is corrected: the rule reads a code and its lot, never its
  place.
- **Home's Expiring soon reads no kept fact (S4a, E14):** it counts
  lots at their places, so its read starts from the lots' own expiry
  index, 31 to 11 ms at large by its plan, and takes one plan.
- **A filter's rows, its count and its export read one condition
  (S6a).** A page's rows, figures and sorts stay worked out.
- **With a place chosen (S7a),** Low and Out read the kept status, and
  the rest is worked out from that place's stock, in the same
  statement.
- **A row is true through the expiry day itself (S8a),** as the rule
  counts a lot usable on that day. 12a's "the day before" is corrected.
- **An organization lock in two modes (S10a, E12):** every save takes
  it shared, then its codes' locks; a write over a place, over many
  items or over more than 64 codes takes it alone and writes every row
  in one statement. Its key has a space of its own; the fill takes it
  shared; no save holds a lock across a mail or a notice, the run
  close's notice having moved after its commit (92950c2b).
- **A change of time zone sets the fill back (S11a, E13),** and the
  fill starts once the change commits, outside the request's context.
- **One save's cost (S15a, S18a, S19a):** its soonest expiry read every
  stock row of a code again for each of its lots, a cost growing with
  the square of a code's lots. Migration 0088 indexes stock rows by
  their lot, and the join leaves out the code's term when asked
  (`byLot`), which only `workedOutFacts` does: 71,524 to 3,325 buffers
  for a code of 264 lots. The lists' statement is the same text. The
  term repeated the service's rule that a stock row's lot is its
  code's; #732 asks for a constraint.
- **Every reader takes the switch (S16a, E17):** Items' Low set and the
  bell, and Stock's first page with Low on, which took 840 ms not
  filled against 79. A test lists each module that reads the kept
  tables with the number of its reads, so another reader fails it
  (review 1).
- **The widest write (S17a):** the place with the most codes on hand,
  430, turned available and back takes 76 and 74 ms through its route;
  a write over every code, 5,000, about 500 ms by its plan, under the
  organization lock alone. On ADR-051's Watch. E12's first timing, in
  the "after", had taken a place with 2 codes on hand.
- **One lock taken two ways (review 14, S20a):** `assertTakeable` still
  takes the code's lock itself, and a test fails for a module that
  calls it without `lockCodes` first. A route that forgets is still
  locked.
- **The rules' prose on corners, font sizes and `subtitle2` is one
  line (S1a),** naming the three lint rules.

### Where the build differs in small things

- `CODE_FACTS_VERSION` sits beside the tables, in the schema, since
  core may not import a module; `rule_version` is an integer, by
  squawk's rule; `waiting_pools` has an `id` key beside its unique
  one, kept `NULLS NOT DISTINCT` (E11).
- The organization lock's key is a 32-bit hash: two organizations may
  share one, which can make one wait for the other's widest write and
  never gives a wrong count.
- `code_fact_fills.started_at` is when the fill began, or was set back
  to begin again; a fill is marked done only while it is still its own
  claim.
- The share of rows past their day, `MOST_PAST_SHARE`, is 1 %: one
  share for every count.
- A statement that reads the kept facts plans 3 to 5 ms longer.
- The tracker carries five tags beyond ADR-084's list, `organization`,
  `code`, `part`, `kept` and `worked_out`; the scrub lets a figure
  through as a number, a day, a status, true, false or present, never
  a name.
- None of the ten test files that write the tables directly reads a
  count afterwards, so no helper was written for them.
- The "after" read 1,050 lots more than the "before", from the
  "before"'s own writes; Chrome was open and idle in the last timed
  step, the controls unmoved.
- Part of the reviews ran on another model than the brief's row names.

### The reviews

Four reviews, 30 findings, none a must: 16 mended in 19 commits
(c827c769 to 3cfbeaba), with two parts of 9, 14 and 1 each as a
test, and one of the chat's, the save probe's trigger at 9 ms. Left, each with its reason
in the pull request: 10, 11, 16, 23, 26, 29 and 30. No journey was
walked: nothing a person sees changes.

### Deferred, added — each with what brings it in

- **One home for the readers' switch** (review 1): five readers write
  it themselves. Trigger: the next reader of the kept facts.
- **Lock first and keep last as one function** (review 3). Trigger:
  the next write route that changes a fact.
- **The hourly pass's small questions in one statement** (review 12).
  Trigger: a few hundred organizations.
- **The last pass's time kept in the database,** so a start compares
  only what changed since (review 25). Trigger: ADR-051's Watch line
  on it.
- **A constraint that a stock row's lot is its code's** (#732).
  Trigger: the next migration on those two tables, or one row found.
- **The 101 effects moved into hooks** (#720), and the later rules
  (#724), which gain three notes: an enum's order pinned, `subtitle1`,
  and the help icon's size with no token.

### Found on the way, each filed

- **#727:** a confirmed order saved again loses its place in line for
  stock.
- **#728:** stock recorded by hand as production, or made on a run
  cancelled later, waits for a cost forever.
- **#729:** a run's row is never locked, so two saves on one run can
  both pass.
- **#730:** core imports a module.
- **#731:** the volume seed overwrites the real manifest when run on a
  spare database.
- **#725:** a new password is checked for its length alone; not this
  branch's.

### By hand, after the deploy

1. `npm run migrate:all` on each working folder that pulls `main`.
2. Render's log says `Kept facts: N organizations filled` within a
   minute of the start, N the number of organizations.
3. An hour later the error tracker holds no report of the kept facts.
4. One invoice's PDF opens, pdfmake having moved to 0.3.15.
