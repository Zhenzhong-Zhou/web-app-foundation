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
