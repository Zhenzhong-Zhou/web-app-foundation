---
status: accepted
date: 2026-10-01
areas: [database, ops]
amends: [ADR-071]
amended-by: [ADR-081, ADR-082, ADR-091, ADR-092, ADR-093, ADR-095, ADR-101]
---

# ADR-051 — Performance: a volume seed, response-time budgets, plan checks

> **Amended by [ADR-081](0081-old-tabs-after-a-deploy.md).**
> Each organization in `seed:volume` has a team holding made roles, `npm run perf:plans` times the access query, and each scale writes a manifest of its own, read by `--scale`.
>
> **Amended by [ADR-082](0082-the-products-brand.md).**
> A budget may carry a known miss: its issue, an end date and a ceiling. Until the date, a result over the budget and under the ceiling is reported and does not fail the run. The typo lookup's is the first (#225).

## Context

Nothing measures how the app behaves with a year of data.
Every test and both seeds work on a handful of rows, where any query is
fast. The places that will slow down are known in kind but not in size:
list pages that sum per row, the ledger reads behind stock and valuation,
choosing lots earliest-expiry first across many lots, and the tenant
filter on every table of a shared database. Optimizing before measuring
trades readability for guesses.

## Decision — a volume seed, separate from the demo

`npm run
seed:volume -- --scale small|large` writes several organizations of
similar size. Small, minutes to run: about 500 products, 5,000 orders,
50,000 stock movements, 2,000 lots and 2,000 invoices per organization.
Large: about ten times that, for a local overnight run. Through the same
services the API calls, as `seed:demo` is, so stock levels, valuations and
the ledger always agree; a bulk-SQL path is added only if the services
prove too slow to seed with. It refuses a production database, as
`seed:demo` does, and is never part of `seed`.

## Decision — budgets per endpoint, measured over HTTP

`npm run perf`
drives a running server with a small load runner written on Node's own
`fetch`: no new dependency, and the numbers it reports (median, 95th and
99th percentile, errors) are the ones the budgets need. Budgets, at 10
connections, against the small scale:

- Reads under 300 ms at the 95th percentile: the order, inventory,
  movement and invoice lists, an order's detail, lot trace.
- Writes under 500 ms at the 95th percentile: shipping (lots chosen
  earliest-expiry first), receiving, issuing an invoice, issuing a credit.
- Concurrency: shipments of one product from several connections at once
  finish without a deadlock, and stock adds up afterwards.

## Decision — a stress run that reports, not fails

The same endpoints
at 100 connections, to find where response time starts climbing. Ten
connections with no pause between requests is already more load than
dozens of people clicking; 100 shows the headroom. Its result is a number
to watch between runs, not a gate.

## Decision — query plans checked

A script runs `EXPLAIN` on the main
list and ledger queries against the volume seed and fails on a sequential
scan of a large table: a missing index shows up here before anyone feels
it.

## Decision — where it runs

Locally, and in CI as a manually triggered
job, never on every PR: it needs minutes of seeding, and timing on shared
runners is too noisy to block a merge. Each run writes a short report, so
runs can be compared.

## Consequences

- Three commits after this one: the volume seed, the load runner with its
  budgets, the plan check. Then a CI job to run them on demand.
- Budgets and volumes are starting points. They follow the customers the
  app is sold to; a manufacturer with a few hundred orders a month sits
  well inside the small scale.

## Deferred

- **A dedicated load tool** (k6, autocannon) for scripted user journeys,
  ramps and soak tests. Trigger: a scenario the small runner cannot
  express.
- **Production monitoring** of response times. Trigger: the first
  customer in production.
- **Optimizations themselves.** Only where a budget or a plan check fails.

## Results (2 October 2026)

Measured locally: a MacBook (ARM64), Postgres
18 in Docker, the server built and run with `NODE_ENV=test`. Five
organizations, seed 51. Per organization, small is 5,000 orders, 2,051 lots
and 40,471 stock movements; large is 49,999, 20,410 and 410,277. Figures
are p95 at 10 connections unless marked.

|                                         | Small before | Small after | Large before | Large after |
|-----------------------------------------|--------------|-------------|--------------|-------------|
| `GET /stock`                            | 67 ms        | 17 ms       | **520 ms**   | 79 ms       |
| `GET /stock` at 100 connections         | 515 ms       | 149 ms      | 4.5 s        | 581 ms      |
| `GET /stock/availability`               | 27 ms        | 26 ms       | 293 ms       | 200 ms      |
| `GET /stock/availability?promised=true` | —            | 25 ms       | —            | 196 ms      |
| Valuation query (plan check)            | 57 ms        | 5 ms        | 497 ms       | 40 ms       |
| Plan check                              | 3 failures   | passed      | 7 failures   | passed      |

Orders, an order, the movement lists, invoices, lot trace and the four
writes were flat from small to large (about 1×) before any change: they
read a page through an index. The concurrency check passed every run.

What was changed, each because a budget, a plan or the growth column said
so:

- **Holds carry the organization on the join to orders.** Without it the
  hold calculation read every tenant's confirmed sales (250,223 orders at
  large) to join one tenant's open lines.
- **The stock list is a keyset page** of 50, ordered by location name, SKU,
  lot code and id, with a search on SKU, product name and lot code, and the
  organization on every joined table. The Inventory page loads more.
- **Availability can be asked for promised products only**, which is all
  the Inventory page shows.
- **A valuation marks provisional pools in one join** instead of a subquery
  per pool. Its whole-organization reads are allowed in the plan check,
  with that reason.
- **Open order lines have their own partial index** (`order_lines_open_idx`,
  migration 0036), on the same predicate the hold calculation filters on.
  The plan check passed without it, since reading all of history through
  an index is not a sequential scan; the growth column caught it. Keep the
  two predicates identical, or Postgres stops using the index.
  *December 2026:* that index is `order_lines_still_due_idx` since
  migration 0099 (ADR-098, R6), its predicate also counting what was
  shipped back to be replaced; migration 0101 dropped the old one, a
  release later (#822).

## Re-run after ADR-054 (6 October 2026)

Small scale, five
organizations, seed 51, on `seed:volume` with customers whose documents
print in French and English or in Chinese, and finished goods named in
French or Chinese. Issuing an invoice, which now looks up product and
variant names in the customer's languages: 25 ms p95 at 10 connections
(budget 500 ms), 251 ms at 100, in line with the run above. Every
budget passed with no errors, the concurrency check passed, and the
plan check found no new sequential scan; it has no probe for issuing,
so the timing is the evidence for the name lookup.

## Watch, each with its trigger

- **`GET /stock` sorts by names**, which no single index serves, so each
  page sorts the organization's matching rows: 4.6× from small to large, a
  36 ms query at large. Trigger: p95 over budget at small scale, or the
  plan check flags it. Then order by an indexed key and lead with the
  location filter.
  *Closed on 17 November 2026 (ADR-093, #635):* `GET /stock` is gone.
  Its successor, `GET /v1/stock/by-code`, works out only the page's
  codes when sorted by name: 162 and 184 ms at large.
- **Availability** still grows 7.9×: a 66 ms query at large, now bounded by
  stock on hand and open demand rather than history. Trigger: p95 over
  budget at small scale. First step then: in the promised list, sum supply
  only for products with open demand.
  *Closed on 17 November 2026 (ADR-093, #635):* the route and its
  promised list are gone; each code's Free and Held are read by
  `codeFigures`, in the by-code reads below.
- **Movements for one shelf** went from 2 ms to 21 ms. No screen in the
  budgets reads it yet. Trigger: it joins the budgets, or passes 100 ms.
  Then indexes on the source and destination location with the id.
  *Closed on 20 November 2026 (ADR-093, #655):* migration 0082's
  indexes; 68 to 25 ms p95 at large, in the budgets.
- **Movements' place indexes carry the id** (ADR-093, step 5): it lets a
  page's cursor join the index lookup, 1.1 ms against 2.1, but makes
  each index about 8 times bigger, 132 and 125 MB at large against about
  15. Movements now orders by time, then id, so the cursor no longer
  uses it. Trigger: the indexes' size mattering on a live database. Then
  the id dropped from both, timed again.
- **Lot search** reads through `lots_code_trgm_idx`, the pg_trgm this
  line waited for, since migration 0042 (ADR-056), and joins only the
  organization's variants (#187). Until migration 0077 the index knew no
  organization, so other organizations' matching lots were read and
  filtered out: 79% of the candidates for `LV-0001` at large. Since then
  it leads with the organization (the amendment for #225 and #276,
  below): at small, lot search finds 341 candidates in its own
  organization, and its plan went from 6.0 to 0.7 ms on the Mac.
  *Joined by the supplier's lot on 22 November 2026 (ADR-094, R6):* a
  lot is found by any part of its code or of its supplier's lot,
  `lots_supplier_lot_trgm_idx` led by the organization (migration 0083),
  which the planner reads with the code's index in one bitmap OR, in
  Trace a lot, Stock's search, the Lot view and the top bar's lookup.
  At large, with a third of the lots given a supplier's lot for the
  timing, the plans 3.9 ms for the lot search (3.6 before) and 16.2 for
  the lookup's code (15.4), and at p95: the lookup with a lot's whole
  code 246 ms (247 on 21 November, before the branch), with a whole
  supplier's lot 211, the lot search 10 to 12. The lookup's close pass
  reads the lot's code alone.
  *Joined by former codes on 25 November 2026 (ADR-094's branch after,
  R10):* a lot is found by any part of a former code too,
  `lot_former_codes_code_trgm_idx` led by the organization (migration
  0086), the former codes found once, as an array, beside the two lot
  indexes. At large, at p95: by a former code the lot search 9 ms and
  the lookup 96, and the lookup with a lot's whole code 238.
  Trigger: the lookup with a lot's whole code past 300 ms at large. Then
  its close pass first, the costliest query in it.
- **One Chinese character on a large catalogue.** `GET /products?search=专`
  in `zh-Hans`, at large, in its largest organization: 40 ms (4 November
  2026, #449), after 63.5 (29 October, #317) and 77.0 (1 November). Since
  migration 0077 its plan rechecks only the organization's 3,750
  translations, where it rechecked every organization's 18,750. Trigger:
  a large organization's search past 100 ms. Then its plans first.
  *Fired on 9 November 2026 (ADR-092):* 128 ms p95, inside 300, once
  Items' list counted every tab and read each row's stock beside the
  search; 3.7 times its small figure, where a plain read grows 1.6. Its
  plans are next: a search reads the variants about three times on a
  first page, the match, the rank and the counts (ADR-092's review,
  finding 67).
  *On GitHub's runners, 10 November 2026* (run 42877776346, on
  3d2eb4a6, small, the median of three rounds): 174 ms, from rounds of
  174, 173 and 208, where it was 71 ms on 9 November, before Items
  (42701373112, on 9021ba0a); `GET /products` went from 62 to 93 ms. The
  reads Items did not touch ran about 22% faster in the same run, so the
  runners do not explain it. On the Mac at large the same day, on a
  fresh seed: 141 ms; plain 41, by type 28, by stock 63 and the
  categories 10. Taken by the amendment for #547, below: the matching
  variants read once.
  *Closed on 11 November 2026 (#558):* 58 ms at large on the Mac, one
  run, the variants read once; 111 ms, the median at small on GitHub's
  runners (run 43089449940, on 075ab8bf).
- **The low list** (ADR-085) works out every point's position on each
  page: 6.3× from small to large, 22 to 138 ms at p95 (1 November 2026,
  #361). Trigger: p95 over budget at small scale. Then the open lines
  read once, with three filtered sums, and drafts read only for the
  items asked (#276's comment of 1 November, carried to #352).
  *17 November 2026 (ADR-093):* through `codeFigures`, 27 ms at small
  and 173 and 176 at large. Not fired.
  *29 November 2026 (ADR-095, #726):* its counts read the kept status,
  157 to 31 ms at large; the list's page is worked out as before.
- **Home after ADR-085:** closed by ADR-091's redesign (#477, 6 November
  2026): GitHub's median 177 ms at small, a newcomer's 165 ms, and Home's
  known miss gone.
- **Home with the data** (ADR-091): 5.0× from small to large, 6.1× for a
  newcomer, 41 to 205 ms at p95 on the Mac, past perf's 3× line, since
  each count reads every row it counts. Trigger: `GET /home` over its
  300 ms budget at large in a weekly run. Then the counts kept ready
  rather than counted each time, which needs an ADR.
  *10 November 2026:* 146 ms median p95 at small on GitHub's runners
  (137 for a newcomer), and 215 and 210 at large on the Mac. Not fired.
  *11 November 2026:* 147 and 135 ms at small on GitHub's runners, and
  196 and 191 at large on the Mac. Not fired.
  *16 and 17 November 2026 (ADR-093):* 142 ms at small on GitHub's
  runners (the weekly run 199); at large on the Mac, on the volume
  seeded again, 270 and 280, a newcomer 276 and 277, then 278 to 308 in
  three runs with the load average at 7 to 11, its plan 79 ms as
  before. Not fired: the trigger is a weekly run.
  *Closed on 29 November 2026 (ADR-095, #726):* 421 to 144 ms at large
  and a newcomer's 300 to 137, 2.8 and 3.0 times their time at small.
  The kept counts' line, below, replaces it.
- **Home's Expiring-soon count has two plans of nearly equal cost at
  large** (ADR-071's as-built, 10 November 2026): 0.03 ms or about 24
  ms, and a fresh `ANALYZE` picks one, so the same rows can take either.
  Inside the budget either way. Trigger: the plan check's `home` probe at
  small taking the slower plan, or Home's p95 at large past 240 ms. Then
  a count whose plan does not hang on fresh statistics, its plans before
  and after.
  *Closed on 29 November 2026 (ADR-095, #726):* the count starts from
  the lots' own expiry index at both sizes, 31 to 11 ms at large by its
  plan and 2.8 to 1.1 at small: one plan.
- **Shipping on GitHub's runners,** `POST shipments (FEFO)`, the median
  p95 at small: 113 ms on 9 November (rounds of 112 to 120,
  42701373112), 180 ms on 10 November (rounds of 194, 180 and 144,
  42877776346), across Items' merge and inside its 500 ms budget.
  Trigger: the weekly run of 16 November, or a later timed run, still
  over 150 ms. Then its plans, `shipping preview (FEFO)`, and its
  writes, read before anything changes.
  *Closed on 11 November 2026:* 99 ms, the median at small (rounds of
  99, 135 and 86, run 43089449940), under its trigger: the 180 ms of 10
  November read as the runners'.
- **An invoice's PDF is drawn on the server's one thread** (the
  amendment for #547, its review 13): 43 to 48 ms alone at large on the
  Mac, while every other request waits. Ten at once queue: 438 ms p95 at
  large on the Mac, and 931 ms, the median at small on GitHub's runners,
  inside its 1,200 ms budget. The API runs on Render's Free web service,
  with a part of one processor. Trigger: a person reports the app slow
  while documents print or an export runs; one PDF on its own past 100
  ms on the Mac; or, before the move to Render's paid plan, a read timed
  while PDFs draw (`render.md`'s "Before real customers' data"). Then
  drawing off the event loop, in a worker thread, and the reads timed
  beside it.
  *16 November 2026:* 966 ms, the median at small on GitHub's runners
  (rounds of 973, 966 and 801, the weekly run 199 on `main` at
  c0fa8432), inside 1,200 ms: the first weekly run judging the budget.
- **Inventory's by-code counts** (ADR-093): the five quick filters and
  the total in one statement, 282 and 294 ms at large on the Mac, its
  plan 110 ms; 47 at small. Trigger: past 300 ms at large in two runs,
  or past 240 at small on GitHub's runners. Then the figures kept ready
  rather than worked out at each read, an ADR of its own. Stock's Low
  stock list (242 to 251 ms at large) and the Lot view's counts (248)
  share the trigger and the remedy.
  *Fired on 22 November 2026 (ADR-094, #676):* at large, Stock's counts
  371 ms and the Lot view's counts 368, with Home at 384, once ten
  times more rows waited for a cost; on the same data the branch reads
  them faster than `main` does. All 57 budgets pass at small. The
  waiting set is made cheaper first (#664, the amendment for #676,
  below), before the figures are kept ready.
  *Fired again on 24 November 2026 (ADR-094's branch after, #717):* at
  large, Stock's counts 387 ms, the Lot view's counts 391 and Home 437,
  on a machine that was not left alone; the Lot view's counts 321 the
  next day on one that was. The cheaper waiting set saved a few
  milliseconds of each. The figures kept ready are #716.
  *Closed on 29 November 2026 (ADR-095, #726):* Stock's counts 398 to
  42 ms at large and the Lot view's 355 to 116, each count read from
  facts kept for each code. The kept counts' line, next, replaces it.
- **The kept counts** (ADR-095, #726): Stock's counts 42 ms at large,
  the Lot view's 116, Home 144 and a newcomer's 137, 1.6 to 3.1 times
  their time at small. The nearest to the line is the Lot view's counts
  with Include empty, 195 ms. Trigger: one of them past 240 ms at large
  in two runs. Then its plan, part by part, beside ADR-095's as-built.
- **Stock's counts with one place chosen** (ADR-095, S14a): 242 ms at
  large, against 221 before, the codes at the place worked out from its
  stock. Trigger: past 300 ms at large, or #409's summary by place.
  Then a kept fact for a place, ADR-095's Deferred.
- **A write over many codes** (ADR-095, S17a): the place with the most
  codes on hand, 430, turned available and back takes 76 and 74 ms; an
  item's type, or many items turned in or out of use, about 500 ms by
  its plan for 5,000 codes, under the organization lock alone, each
  other save of that organization waiting. Trigger: an organization
  past 10,000 codes. Then the rows written in batches, or after the
  commit.
- **What a save costs** (ADR-095, R7): 49 and 63 ms at large, 26 and 41
  before; its soonest expiry reads each lot of its code once. Trigger:
  a code past 1,000 lots, or either save past 150 ms at large. Then the
  soonest expiry read from the stock on hand first.
- **Each start compares every organization's kept facts** (ADR-095,
  review 25), and on the Free web service each wake is a start: about
  0.5 s of the database for 5,000 codes. Trigger: the first
  organization of that size while the service still sleeps. Then the
  last pass's time kept in the database.
- **The share of rows past their day** (ADR-095, `MOST_PAST_SHARE`, 1
  %): since migration 0088 the mixed read at 1 % takes 133 ms for
  Stock's counts, against 172 worked out. Trigger: the next change to
  the reader. Then the share timed again at 1, 5 and 20 %.
- **JIT off for the app's connections** (ADR-093's as-built, below).
  Trigger: a report or an export that runs for seconds, which can then
  turn it on for its own transaction alone.
- **Valuation** reads every pool by definition. Trigger: an organization
  whose valuation no longer fits a screen. Then an export.
  *Closed on 25 November 2026 (ADR-094's branch after, #717):* Stock
  value reads 50 pools a page, 109 ms at large for the first and 120
  for a next one; the export still reads every pool.
- **Stock value's totals** read every pool at each opening, as its
  counts did: 193 ms at large (ADR-094's branch after). Trigger: past
  300 ms at large. Then kept ready, with the counts (#716).
- **A late cost's walk** reads every value row of its pool after the
  receipt costed: 43 ms at large with five moves out of the pool, 38
  at 8,000 rows of history, a long pool with no lots not timed (#714).
  Trigger: a cost given past 300 ms at large. Then its plan first.
- **Orders by how much has come** (#605; review 57, 109a): Receiving's
  filter works out each confirmed order's label from its lines, so
  `orders: purchases partly received`, the rarest, sums every confirmed
  purchase's lines, and only the confirmed's, to fill its page: 87 to
  128 ms at large on the Mac, the partners walked in full (15,000, under
  1 ms), allowed in the plan check with its reason. Trigger: past 150 ms at large. Then the label
  stored on the order, kept with its lines, an ADR of its own.
- **Partners' list, with what each counts as** (ADR-026's amendment for
  #818, R13): `GET /partners` reads every partner of the organization,
  unpaged, each sent with its two answers worked out from its marks and,
  for an Owner, the confirmed orders and runs that name it. At large,
  in one organization's 3,150 partners (15,750 on the volume, over five
  organizations), 210 ms at p95 (Chrome open), 7.5 times its 28 ms at
  small (Chrome open), and 181 ms for the customers alone (Chrome open),
  25 at small (Chrome open). Its plan reads the orders once for all the
  partners, not once for each: 29 ms alone at large, 38 for the
  customers; at 59 requests a second the server spends about 17 ms on
  each, so most of the 210 is the rows built and sent, not the plan, not
  timed apart. The search by part of a name went from 29 to 32 ms before
  the branch to 58 (Chrome open), its plan from 4.6 to 23 ms, since the
  two order reads cover the whole organization however few partners
  match. Trigger: an organization on the live site past 3,000 partners,
  read by a line of the Render runbook's "Before real customers' data";
  or the read past 250 ms at large. Then fewer rows first, the Partners
  list paged and the pickers no longer reading the whole directory to
  open (ADR-056's Deferred), since the rows are the cost; and the two
  answers kept on the partner and written with the order, as ADR-095
  keeps its counts (ADR-026's Deferred), only where the plan is the
  cost; each timed before and after. By the line through the two sizes
  the budget is crossed at about 4,500 partners in one organization, not
  at the 15,000 the amendment names; not timed there.
  *7 December 2026 (#818's branch, at its timed step, on 7188c79d with
  the step's two scenarios and probes):* the median of three rounds at
  ten connections, rounds of 213, 210 and 206
  for the list and 180, 181 and 196 for the customers, 28 (27, 28, 30)
  and 25 (26, 25, 25) at small, all with Chrome open and idle, the
  Mac on power, Playwright's processes stopped. Two controls the branch
  does not touch stood beside it: `GET /orders (open)` at 11 ms at both
  sizes and `GET /products` at 64 ms at large and 49 at small (Chrome
  open), each within 1 ms from round to round, as on 5 December. All 82
  budgets pass at small.
  *7 December 2026 (the same branch's reviews, 58):* the trigger first
  written, the read past its budget, 300 ms, at large, could not fire:
  the large volume always holds 3,150 partners in an organization, and
  the read grows with the partners of one. It is now the two above, the
  first counted on the live site, the second at large, where only more
  orders can move it.
- **The lent records' lists** (ADR-099, #942): `GET /lent-records` 95.8
  ms at large, `?kind=consignment` 103.6 and `?status=lent` 96.4 (21
  December 2026), from 295 to 300 on 17 December, once a page's figures
  and the value lent were each read once. Four small tables are read
  whole or planned so, 400 to 2,329 rows, each with an index the planner
  takes as it grows; and the value grows with an organization's lent
  records and its pools waiting for a cost. The weekly run seeds the
  small volume and cannot raise this line, so it is read at large by
  hand, after a change to these reads or to `recordLots`. Trigger: a
  list past 150 ms at large, or one of the plan check's four triggers
  there, 11 ms with the counts and 91 and 77 with the value lent. Then
  the value read apart from the list, or the return's link kept when it
  is written (ADR-099's Deferred, #919).
- **Migrations on large live tables.** 0036 builds its index inside the
  migration's transaction, which blocks writes to `order_lines` briefly:
  fine at today's sizes. On a production table with millions of rows and
  traffic, use `CREATE INDEX CONCURRENTLY`, outside a transaction.

## Production, beyond these measurements

Not done; each waits for its
trigger.

| What                              | When                                                                                                                                                                                                                          | Cost                                                  |
|-----------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-------------------------------------------------------|
| Response compression              | **Done, by Render.** Its edge (Cloudflare) answers API responses with `content-encoding: br`, checked on 2 October 2026 in the browser's Network tab. Nothing to add to the app; check again if the hosting changes.          | None.                                                 |
| Measure where it runs             | The Performance workflow ran on main on 2 October 2026 at small scale and passed; its plan check matched the local run within a few milliseconds. A staging copy on Render still waits for the first paying customer or v1.0. | CI is free; staging is a second service and database. |
| `pg_stat_statements`              | From the first day real people use Render: it records only from when it is on. Check the Render plan allows it.                                                                                                               | Near zero.                                            |
| Configurable pool, then PgBouncer | Configurable with a second server instance, or when production shows requests waiting for a connection. PgBouncer when instances × pool size nears the database's connection limit.                                           | Small, then a service to run.                         |
| Caching                           | Only when a read is still over budget once bounded and indexed, or the same answer goes to many users.                                                                                                                        | Ongoing: stale data is its own class of bug.          |

## When to run perf

The Performance workflow once after this merges;
before every release (MC-1201 to MC-1204 in `docs/manual-checks.md`); and
after any change to a list, a ledger query or an index. Small and large
each in a database of their own, as `server/perf/README.md` describes.

*Amended (CI speed-up, October 2026):* the workflow runs itself. A small
run took 23 minutes: 12 seeding the volume, 10 for the budgets and the
stress pass, 9 seconds for the plan check, which caught both real problems
so far (the stock list's tenant joins, then Home's ledger scan). So the plan
check now runs on every pull request that changes the server's code, as a
gate: unlike timings on a shared runner it is deterministic. It loads the
last small volume seeded on `main` from the Actions cache, keyed on the
seed's own code, and migrates it forward, as production data is. The
budgets run by hand on a branch; the full run, stress included, weekly on
`main` and on each release candidate tag, so before every release. Timed
runs always seed fresh, so their numbers stay comparable.

## Amendment (November 2026) — budgets judged by the median of three rounds (#342)

On 1 November 2026, two budget runs on GitHub's machines with no change
to the code between them read the low list at 95 and 137 ms at the 95th
percentile, and Home at 249 and 329 ms: shared runners vary by about 30%
from run to run. One run cannot tell a 10% change from the machine, and
a slow machine can turn the weekly run red with nothing wrong. Since
that day, timings on GitHub's runners have been judged by the median of
three runs made by hand. This amendment makes the workflow do it (the
maintainer, 2 November 2026, as recommended). Its check before drafting
is ADR-008's amendment of the same day, the Fix-ups' first batch.

### Decision — three rounds on three runners, judged by their median

- **Every timed run is three jobs,** budgets and full alike, weekly, on
  a release candidate's tag and by hand: each round seeds fresh on its
  own runner, as timed runs do, and runs the budgets and the
  concurrency check at 10 connections. The stress pass, which reports
  and never fails, runs in the first round only.
- **A fourth job judges the median:** for each endpoint the median of
  the three rounds' 95th percentiles, against its budget and its known
  miss's ceiling, so the known-miss rule applies to the median. Its
  summary shows the median, each round's figure, and each probe's plan
  time from the plan check, which load does not change.
- **The plan check runs once,** in the first round; the plans mode on a
  pull request is unchanged.
- **The run fails only when a median misses.** One slow runner no longer
  turns a weekly run red; two do, which is a finding.

### Considered and not done

- **Three rounds in one job:** the variance is between machines, and a
  slow machine slows all three of its rounds alike.
- **One run, with the ceilings 30% higher:** a real slowdown of 20%
  would pass unseen.

### Consequences

- `perf.yml` gains the rounds and the job that judges them; the perf
  report gains the median, with a spec; `server/perf/README.md` says how
  a run is read.
- The Watch's "Home after ADR-085" is read off every timed run, its
  trigger being the median of three over budget.
- Three runners per timed run, free while the repository is public
  (Open decisions, "A public or a private repository").

### As built (#435, 3 November 2026)

- **The rounds run one after another** (`max-parallel: 1`), keeping "one
  timed run at a time, so two runs never measure each other": about 60
  minutes for a full run at small scale, against about 23 side by side.
  Only round 1 runs the stress pass, the plan check and the volume dump on
  `main`.
- **What fails what:** in a round, a missed budget fails nothing, and the
  median job judges; the concurrency check fails its own round's job, since
  it is not a timing; an error in any round fails that budget, since an
  error is never noise.
- **A round can be re-run alone:** its artifact's upload overwrites the
  one its first attempt left. Tried on GitHub in November 2026:
  `gh run rerun <id> --failed` repeats the round and the median.
- **The first timed run, on #435's branch** (budgets, 41695025704), passed.
  Home's median was 237 ms of its 300 (rounds of 204, 237 and 318 ms), the
  typo lookup's 248 (203, 248 and 357) and Home for a newcomer's 191. Round
  3 alone had Home and the lookup over their budgets, within their known
  misses' ceilings: the median doing what it is for. The Watch's "Home
  after ADR-085" did not fire.

## Amendment (November 2026) — the typo lookup in one query per pass, Home's miss given to its redesign (#225, #276)

Both known misses were to end on 30 November 2026 (ADR-082). The first
timed run judged by its median (#435, 3 November 2026) passed both: Home
at 237 ms, from rounds of 204, 237 and 318, and the typo lookup at 248,
from 203, 248 and 357. One round in three missed each budget, and the
runners vary by about 30% from one day to the next, so one passing
median says the misses could end, not that they should: #225 was closed
once on one run, on 28 October, and reopened the next day. This amendment
decides each (the maintainer, 3 November 2026, as recommended).

Checked before drafting, as the working agreements ask, for the areas
home, search, database, docs, help and i18n, beside the translations'
batch planned the same day:

- **Fired, and taken here.** The step the handoff gave the typo lookup
  in October, "one query per pass if it ever fails": it has failed since
  29 October.
- **Not fired, and left.** ADR-056's index per organization, whose
  trigger is a missed budget: the median is under budget, so the index
  waits for one query per pass to fall short (Deferred, below). The
  Watch's "Home after ADR-085", whose trigger is the median over budget:
  237 ms. The low list, whose trigger is its own budget missed at small.
  The `when-touched` issues of these areas, none in the code this
  changes: #226 and #314 (database), #154, #261, #299, #308 and #312
  (search), #292 (docs) and #170 (help). The translations' riders are
  ADR-054's.
- **Found while checking.** Commit 54a0aea's message said "closed #225",
  and GitHub closed the issue again when that commit reached `main` on 29
  October, after its reopen; it was reopened on 3 November, and the
  working agreements' Commits gain a line against a closing word before
  an issue's number. #276's two findings from ADR-085's review are in the
  reorder points' code, not Home's, so they move to #352. #165, fixed by
  #436 without a closing word, is closed.

### Decision — the typo lookup in one query per pass

The lookup sends each kind's exact matches as a statement of its own,
then, when the whole lookup found fewer than five, each kind's close
matches the same way, one after another in one transaction: up to 18
statements for an owner who sees all eight kinds. Each pass becomes one
statement, its kinds joined by `union all`, each kind with its own order
and limit as now. The lookup then sends the threshold setting, the exact
pass, the close pass when the exact one found fewer than five, and the
organization's prefixes when two kinds or more were found: four at most.
What it finds, in which order, and for whom, does not change; the
lookup's tests prove it, with one that counts the statements.

### Decision — fixed means with headroom

The typo lookup counts as fixed at a median of 240 ms or less, 80% of
its 300 ms budget, on one timed run on GitHub's runners, with the Mac's
figures before and after in the commit. A median just under 300 turns red
again on a runner 30% slower. #225's known miss goes in the commit that
fixes it, as `server/perf/README.md` asks.

### Decision — the index per organization, once one query per pass fell short

The timed run on the branch with one query per pass (run 41764305996, 3
November 2026, at 4bb4e0a) passed every budget but not the bar above. Its
medians: the typo lookup 259 ms, from rounds of 259, 265 and 246; the
code lookup 107 and the name lookup 100; Home 241, beside 237 on 3
November, so the runners were as fast as then. On the Mac the typo
lookup went from 60 to 49 ms, its statements from 17 to 3: the round
trips went, but on a busy runner the time is the close matches' own work.
Each trigram index holds every organization's rows, so a close match
reads and rechecks the others' before keeping its own: 1,469 of lot
search's 1,852 matches at large (above).

So ADR-056's index per organization, as its Deferred and this
amendment's gave it (the maintainer, 4 November 2026, as recommended):

- **Every trigram index on a table with `organization_id`** becomes one
  over the organization and the trigram, `(organization_id, … gin_trgm_ops)`,
  in one migration that replaces the old: the release still serving
  names the organization in every read these indexes serve, so the new
  ones serve it too.
- **`btree_gin`,** which lets a GIN index hold the organization's id,
  created first in the same migration, as 0042 created `pg_trgm`. Render
  offers it on PostgreSQL 13 and later.
- **The proof:** the plans first, the close pass reading only the
  organization's rows; then the Mac's three runs; then one more timed run
  on the branch, against the same 240 ms. #225 closes only then.
- **Unchanged:** what each search finds and in which order, and #226's
  plan-check rule, which stays for its own batch: the index changes no
  join and no rule in `server/perf/plans.ts`.

### Decision — the orders' partner arm as an array, past the index

The index per organization (migration 0077, step 9 of the build, 3
November 2026) sped up lot search, from 6.0 to 0.7 ms, and the code
lookup, from 10.8 to 5.7, but left the typo lookup on the Mac at 51 ms
against 49. Its close pass takes 14.7 ms, 11.7 of them in the orders
branch: an order is found by its partner's name through `partner_id in
(select …)` inside an OR, which no index serves. So Postgres reads every
one of the organization's 5,344 orders and measures each one's
similarity. Written as `partner_id = any(array(select …))`, the partners'
ids are found first, once, and the orders' partner index joins the
number's and the reference's trigram indexes in one bitmap OR: in psql
the branch went from 18.0 to 0.6 ms, with the same rows.

So `partnerMatches`, in `server/src/modules/partners/partner-search.ts`,
sends its subquery as an array (the maintainer, 3 November 2026, as
recommended): for the lookup's two passes, and for the order, invoice,
credit note and return lists, which find a document by its partner the
same way. Each table it serves keeps an index on its partner, which the
build checks, and what each search finds does not change. The plans
prove it before the second timed run.

### Decision — Home's known miss given to its redesign

Home's statements take about 26 ms at small; its time over budget comes
from ten connections at once on a shared runner, which no one reading
Home meets. Home is to be redesigned (#335, ADR-091) after the fix-ups
before it, so a change to today's reads would be rewritten soon after.
Home's known miss moves from 30 November 2026 to 31 January 2027, with
its 400 ms ceiling, and ADR-091 must bring `GET /home` within its
budget, with the same headroom, and remove the miss. A known miss with an
owner and a date stays a debt; a raised budget would forget it
(ADR-082).

### Considered and not done

- **Ending both misses now,** on one passing median: one round in three
  missed each budget, and the next slow day would turn the weekly run red
  with nothing changed.
- **Home's reads in one transaction now,** where it opens 14 one after
  another, or prepared statements: the redesign decides what Home reads,
  so ADR-091 weighs both.
- **ADR-056's index per organization first:** a migration and the
  `btree_gin` extension, for a lookup whose statements ran one after
  another. Fewer statements came first; the index came second, when they
  were not enough (above).
- **Counting 259 ms as fixed:** within the budget, but a runner 30%
  slower puts it near 340, and the bar above exists for that day.

### Deferred — each with what brings it in

- **Past the partner arm,** if the typo lookup's median misses 240 ms
  again: decided from that run's plans. Trigger: the typo lookup's median
  over 240 ms in a weekly run on `main`.
- **Home's reads in one transaction, or prepared statements.** Trigger:
  ADR-091, or 31 January 2027, whichever comes first.

### Consequences

- `server/src/modules/search/lookup.service.ts` sends each pass as one
  statement. `server/perf/scenarios.ts` drops #225's known miss and dates
  Home's 31 January 2027, and `server/perf/README.md`'s "Known misses"
  says so.
- A migration creates `btree_gin` and replaces each trigram index on a
  table with `organization_id` by one that leads with it; the schema's
  index definitions say the same.
- `partnerMatches` sends its subquery as an array, so a document found by
  its partner's name is read through indexes, in the lookup and in four
  lists.
- The Watch's lot search and "Home after ADR-085" say where each stands.
- The build, in this order: the dependencies; the Mac's figures before;
  one query per pass, with its test, and #225's known miss gone; Home's
  new date; one timed run by hand on the branch, judged against 240 ms;
  then the index per organization, with the Mac's plans and figures;
  then the partner arm as an array, with its plans; a second timed run
  against the same 240 ms; the dependencies again and the reviews; the
  pull request, which closes #225 and refers to #276.

### As built (#449, 4 November 2026)

- **Three changes, each proved before the next:**
  - **One statement per pass** (a9cc918): the typo lookup's statements
    went from 17 to 3, 18 to 4 with the prefixes, and the code and name
    lookups' from 9 to 2. On the Mac the typo lookup went from 60 to 49
    ms; on GitHub's runners it did not move, a median of 259 ms (run
    41764305996).
  - **The index per organization** (6a8c3587, migration 0077): all 20
    trigram indexes, on 11 tables, under their old names, with
    `btree_gin` 1.3 created first. Lot search went from 6.0 to 0.7 ms and
    the code lookup from 10.8 to 5.7; the typo lookup stayed at 51 ms on
    the Mac.
  - **The partner arm as an array** (507f22af): the close pass went from
    14.7 to 3.8 ms, its orders branch from 11.7 to 0.3, and the typo
    lookup to 34 ms on the Mac. The second timed run (41781367000): the
    typo lookup 231 ms, from rounds of 149, 231 and 372; the code lookup
    105, the name lookup 108, and Home 314, within its known miss.
- **At large,** one run after the fixes against 1 November's: the typo
  lookup 313.5 to 66 ms, the code lookup 87.4 to 35, the name lookup
  102.5 to 42. Home took 290 ms there, not measured before: a baseline
  for ADR-091.
- **A union's nulls are typed:** a kind with nothing in a column sends
  `null::text` or `null::uuid`, since Postgres types an untyped null in a
  union as text and refuses to match it with a uuid.
- **From the reviews:** each branch numbers its rows by its own order,
  and the lookup sorts each kind by that number, so the order no longer
  rests on how Postgres appends a union's branches. The number costs a
  sort of each branch's matches, not only its first five, within the
  noise at small and in the run at large. A `trigramIndex`
  helper in `server/src/database/schema/columns.ts` builds all 20
  indexes, and `.claude/rules/database.md` holds both patterns: a
  trigram index through it, and an `in (select …)` inside an OR written
  `= any(array(…))`. Those rules load for the schema, the migrations and
  `server/perf/`, not for the modules' queries; #448, an order's lot
  balances, is the one place left with that shape.
- **0077's lock:** each index is dropped before it is rebuilt, in the
  migrations' one transaction, so reads on the 11 tables wait for the
  build: 1.6 s on `foundation_perf_large`, and production holds no
  customer's data yet, which the Watch on large live tables accepts. A
  later swap of this kind creates the new indexes under new names first,
  and drops the old ones in the next release (ADR-081).
- **The perf database drifts:** each `npm run perf` adds lots through its
  write scenarios, so the plan check that passed after one query per pass
  failed before 0077, on 19,846 lots. A reused perf database's plans can
  differ from a fresh seed's.
- **Little room at 231 ms:** one round in three missed 300 (372 ms), so a
  slower week shows first in the weekly run's median (the Deferred
  above).
- **Left, each with its issue:** one statement-capture helper for five
  specs (#447); the lot balances' in-subquery (#448); the orders list's
  search walking the orders by id, 23,106 rows read for 26 kept (#226,
  comment of 4 November); and Dependabot's alerts 8, 9 and 10, held back
  by eslint, the Nest CLI and Sentry (#446).

## Amendment (November 2026) — Home's reads, by its redesign (ADR-091)

The Deferred "Home's reads in one transaction, or prepared statements",
above, whose trigger was ADR-091, is taken in part. Home's redesign reads
counts only, no rows, and its own reads in one transaction, held by a test
that counts its statements; that drops eight of its fourteen reads. It is
met as the typo lookup was: the plans and the Mac's figures before and
after, then one timed run with a median of 240 ms or less, and Home's
known miss removed in the commit that meets it. Prepared statements stay
deferred, now until Home's median is over 240 ms in a weekly run on
`main`. The Watch's "Home after ADR-085" is closed by ADR-091's as-built,
with its figures.

## Amendment (November 2026) — Items' search in one read, the category filter and an invoice's PDF timed (#547)

The Watch's "one Chinese character on a large catalogue" fired on 9
November 2026 at 128 ms (ADR-092's reviews, finding 67), and read 141
ms on 10 November on a large seed made again from `main`. On GitHub's
runners at small it went from 71 ms before Items to 174 ms after, while
the reads Items did not touch ran about 22% faster in the same run. A
search's first page reads the organization's matching variants more
than once: for the match (`foundBy`), for the rank (`itemOrder`'s
subquery) and for the counts (`countsOf`); Items' export reads the
match and the rank the same way (#547).

Three things owed to the budgets ride with it: the category filter,
timed so far only by a script outside the repository (#547's comment of
10 November); one invoice's PDF, whose budget ADR-071 deferred until a
trigger that fired in October and was missed (ADR-071's amendment for
issue #526, "Found while checking"); and two lines for the Watch from
the last two branches, Home's Expiring-soon count (ADR-071's as-built) and
shipping on GitHub's runners (the triage of 10 November). The
maintainer confirmed the requirements and chose the decisions below on
10 November 2026, as recommended.

### Requirements, as confirmed

The maintainer confirmed these on 10 November 2026, before drafting,
with the assumptions, what is not included and the questions' answers.
Each names its step in the brief, and the as-built marks each met,
changed or deferred.

| R | What | Done when | Step |
| --- | --- | --- | --- |
| R1 | A search reads the organization's matching variants once, for the match, the rank and the counts | `npm run perf:plans` at large shows the variants read once for "products: search" and "products: one character"; the list's, the counts' and the export's tests pass unchanged; the p95 at large and on GitHub's runners in the Watch, whose line closes only when the search is under 100 ms at large | 4, 7, 8 |
| R2 | A timed read for the category filter, at a top-level and at a bottom-level category | Both in `npm run perf` at both scales, each under 300 ms, their figures here | 5, 7, 8 |
| R3 | ADR-071's missed budget: one invoice's PDF, timed | Timed at both scales, its budget set as *Decision — an invoice's PDF timed* says; ADR-071 amended, the export keeping a trigger of its own | 1, 6, 7, 8, 9 |
| R4 | GitHub's medians of 10 November, run 42877776346 | Judged again from the rounds' reports, and written into the Watch beside the Mac's figures of the same day | 1 |
| R5 | The two rules lines out of date: the products file's plain tile and the search file's Partners export | Each says what `main` does, with its tests; `scripts/check-docs.mjs` passes | 2 |
| R6 | Home's Expiring-soon count in the Watch | A line with both plans' costs at large, and its trigger | 1 |
| R7 | The handoff: #556 merged, what is still owed after it, and the triage applied | `scripts/verify.sh --docs` passes, and the handoff says each | 1, 12 |

- **Assumptions:**
  - A1: this amendment is the first commit of `fix-547-search-plans`,
    with ADR-071's amendment, a line in `render.md` and the handoff.
  - A2: no API change and no migration; should the plans ask for an
    index, the step stops for the maintainer.
  - A3: the new reads find their ids at the run's start, as the orders'
    are found, so nothing is seeded again: the top-level category with
    the most items beneath it, as the plan check's "products: one
    category" picks it; the bottom-level category under it with the
    most items; and the organization's issued invoices.
  - A4: the two category reads take the reads' budget, 300 ms, and the
    plan check gains the bottom-level probe.
  - A5: Items' export uses the same match and order, so it reads the
    variants once too.
  - A6: the dependencies taken are those 7 days old on the day; the
    pins on Playwright 1.64.1 and jsdom 30.1.3 are kept.
  - A7: `foundation_perf_large` is current, seeded on 10 November and
    migrated through 0080; #554 and #556 added no migration.
- **Not included:**
  - N1: #533, #546 and #551's 68, 69 and 72 (Q1).
  - N2: the other five PDF routes: they share the renderer, so one
    invoice stands for them.
  - N3: the search under 100 ms by other means, should one read not be
    enough: the Watch's line stays open, its next step its plans again.
  - N4: shipping and Expiring-soon changed: each is watched (Q5, Q6).
  - N5: #226 and #551's new item, the stock list's joins: stock's, best
    in one pull request with #226.
- **The questions' answers:** Q1a, none of the neighbours rides: each
  changes the API or a screen, and a change made for speed is proven by
  nothing else changing. This corrects ADR-071's as-built, whose N7
  called #533 and #546 "#547's own riders". Q2a, the small figures from
  a timed run on GitHub, started by hand on the branch, and the large
  from the Mac. Q3a to Q6a, as the decisions below say.

Checked before drafting, for the areas products, search, home,
invoices, documents, database and ops, on 10 November 2026, from
`scripts/adr-check.mjs` and github.com's issue pages:

- **Fired, and taken here:**
  - the Watch's "one Chinese character on a large catalogue" (#547);
  - ADR-071's Deferred "budgets for the PDF routes and the export": the
    routes' part, the export's given a trigger of its own;
  - the two rules lines that #306's and #308's comments of 10 November
    leave to this branch;
  - #547's comment of 10 November: the category filter, timed outside
    the repository at large, 38 ms at a top category with 2,925 items
    beneath it and 28 at a bottom one with 429.
- **Not fired, and left:**
  - #533, #546 and #551's 68, 69 and 72, each `when-touched`: each
    changes the API (Q1).
  - #551's 60, the second keyset engine: its trigger is the next list
    sorted by a worked-out key, and this adds none.
  - #226 and #551's new item: the plan check's rule, and the stock
    list's joins; this adds probes only.
  - #306's and #308's other findings, #154, #261 and #299 (search) and
    #167 (products): their files are not changed.
  - Home's `when-touched` issues, #482, #485, #489, #504, #505, #507,
    #510, #511, #512 and #545: Home's code is not changed.
  - #164, #264, #278, #282, #487 and #555 (invoices and documents): a
    PDF is timed, not changed; #278 waits for a new document.
  - #253 and #314 (ops and database): their files are not changed.
  - The `later` issues of these areas, #553 among them, and the
    `fix-now` ones, the translations' batch among them: their triggers
    are not met, or they have branches of their own.
  - This ADR's other Watch lines and Deferred, ADR-092's Deferred, and
    Open decisions' "Performance budgets", which is about the bundle:
    none bears on this.
- **Found while checking:**
  - MC-1801 says an item with no photo shows the plain tile on Items
    too: corrected with R5.
  - The medians of 10 November could not be read from the median job's
    log by its step's name; the rounds' reports, downloaded and judged
    again with `npm run perf:judge`, give the same table.

### Decision — the matching variants read once

- A search's page works out the organization's matching variants once,
  each with its product and its rank, in one `with … as materialized`:
  a named result Postgres works out once and reuses. The match, the rank
  and the counts read it, and so does Items' export.
- What a search finds, its order, its counts and its export do not
  change: no API change and no migration, and the tests pass as they
  are.
- Met when the plan check at large shows the variants read once. The
  Watch's line takes the figures after, at large and on GitHub's
  runners, and closes only when the search is under 100 ms at large.

### Decision — the category filter timed

- Two reads, `GET /products?category` at a top-level and at a
  bottom-level category, in `zh-Hans` as Items' other reads, each
  organization's found at the run's start from `GET /products/categories`:
  the top-level one with the most items beneath it, as the plan check
  picks it, and the bottom-level one under it with the most items.
- The reads' budget, 300 ms. The plan check gains the bottom-level probe
  beside "products: one category".

### Decision — an invoice's PDF timed, its budget from its first median

- A read, `GET /invoices/:id/pdf`, each request the next of the
  organization's issued invoices on the list's first page, found at the
  run's start. Drawing is the processor's work (ADR-071), so ten at once
  is the load to see.
- Its budget is 300 ms, the reads', when its first median at small on
  GitHub's runners is 240 ms or less, the headroom the typo lookup was
  held to (*Decision — fixed means with headroom*, above); otherwise that
  median ÷ 0.8, rounded up to the next 100 ms, so a median of 310 ms
  gives 400.
- One invoice stands for the six PDF routes, which share the renderer.
  The export keeps a line of its own in ADR-071's Deferred, its trigger
  rewritten in ADR-071's amendment of November 2026.

### Decision — three lines for the Watch

- GitHub's medians of 10 November beside the Mac's (R4), on the
  search's line and on Home's.
- Home's Expiring-soon count (R6), and shipping on GitHub's runners
  (Q5): each a line of its own, with its trigger.

### Considered and not done

- **Items' counts asked only when they change (#551's 68), or the
  category list's counts following the search (#533):** each changes the
  API, and a change made for speed is proven by nothing else changing
  (Q1).
- **The Mac's small volume seeded again for the small figures:** GitHub's
  runners seed fresh, and the budgets are enforced there (Q2).
- **The PDF's budget at twice its first median, or 500 ms as a write:**
  either would hide a slowdown of a half or more; the headroom rule is
  the one the typo lookup was held to (Q3).
- **The export timed now at large,** outside the ten connections: a
  figure for a path no customer uses yet (Q4).
- **Shipping and Expiring-soon changed now:** each rests on one run
  inside its budget, which shared runners cannot tell from the machine
  (the amendment for #342; Q5, Q6).

### Deferred — each with what brings it in

- **The export's budget** (ADR-071): a person reports an export slow,
  or `render.md`'s "Before real customers' data" times one at large
  first.
- **The search under 100 ms by another means,** should one read fall
  short: its plans again, the Watch's line keeping its trigger.

### Consequences

- **Server:** `item-search.ts`, `item-list.ts` and `products.service.ts`
  read the matching variants once.
- **Perf:** `perf/scenarios.ts` gains three reads and what `discover`
  finds for them, and `perf/plans.ts` the bottom-level probe.
- **Docs:** the two rules lines and MC-1801; ADR-071's amendment;
  `render.md`'s "Before real customers' data"; the handoff.
- No API change, no migration and no seed: the volume seed already holds
  thirty categories three levels deep and issued invoices. Nothing a
  person sees changes, so no walkthrough, no pictures and no manual
  check beyond MC-1801's words.
- Built on `fix-547-search-plans`, in this order: this amendment, with
  the handoff; the rules lines; dependencies; the one read; the category
  filter's reads; the PDF's read; the timings at large; a timed run on
  GitHub; the PDF's budget; dependencies again; the reviews; the
  as-built.

### As built

Built on 10 and 11 November 2026 on `fix-547-search-plans`, 19 commits
with this as-built, pull request #558.

- **The requirements,** each marked:

  | R | Now |
  | --- | --- |
  | R1 | Met: the variants read once for the match in both search probes, at large (76 buffers) and at small (10), from 5 reads; the probe 85.3 to 19.6 ms at large, one character 83.9 to 25.4; the search 141 to 58 ms at large on the Mac and 174 to 111 ms at small on GitHub's runners; the tests unchanged, three new (c9e63b03, f5ec407a, b4826188); the Watch's line closed |
  | R2 | Met: the top category 39 ms at large on the Mac and 106 at small on GitHub's runners, the bottom 29 and 97 (dbd229bb) |
  | R3 | Met: 1,200 ms, from a first median of 931 ms (04fb0371, 8662ed7a); ADR-071 amended (1d12181d). The first weekly run on `main` after the merge judges it |
  | R4 | Met, 1d12181d |
  | R5 | Met, 9333ef8c, with MC-1801 |
  | R6 | Met, 1d12181d |
  | R7 | Met, 1d12181d and this as-built |

- **Measured against the brief's guesses,** minutes and the tokens the
  Agent tool counted:

  | Step | Model | Minutes (guess) | Tokens |
  | --- | --- | --- | --- |
  | 3 | sonnet | 2 (5), no commit | 55,718 |
  | 4 | opus | 12 (40) | 155,100 |
  | 5 | sonnet | 8 (20) | 101,643 |
  | 6 | sonnet | 6 (15) | 92,307 |
  | 7 | sonnet | 19 (45), no commit | 96,339 |
  | 9 | sonnet | 5 (5) | 82,894 |
  | 10 | sonnet | 1 (10), no commit | 67,276 |
  | 11, findings | opus | 15 (60, both prompts) | not shown |
  | 11, fixes | opus | 40 | not shown |

  The run took about half its guess, 108 minutes against 200, as on the
  router's branch; step 4 a third of its own.
- **Built differently:**
  - `matching` holds one row per item, its rank the lowest of its
    matching variants', where the decision said each matching variant.
    The rank means what it did: only the code differs between variants,
    and a variant whose code ranks also matches.
  - One builder, `itemSearch` in `item-search.ts`, gives the result and
    everything that reads it, the match, the rank and its join (6c56080e,
    review 2), where each caller first wrote `withMatching` by hand.
  - A first page's places are a result of their own, aggregated beside
    its counts, so the statement answers one row whatever is found and
    whatever a sort joins (f5ec407a, review 1). As first built, the
    places were left-joined to the counts, and a sort's inner join would
    have made a search that finds nothing a 500.
  - The code rule's line is in `.claude/rules/search.md`, citing this
    amendment, since `products.md` is at its 40-line limit.
  - A bottom-level category is one with no category beneath it, at any
    depth: the third level in the volume seed. `pickCategories`
    (`server/perf/categories.ts`) is the one rule for the timed reads
    and the plan check, with its spec, and the plan check stops when
    there is none (a9d06c58).
  - The PDF read sends no language: a document is drawn in its
    customer's.
  - The timed run on GitHub lost round 2's report to GitHub's store for
    a job's files. Round 2 ran again two hours later, on a runner 30 to
    40% slower, and the median took it, as the amendment for #342 meant.
- **Riders, each its own commit:**
  - Linux WebKit's run in the full verify keeps a failed test's trace
    (7a5a7f35, part of #521). The chat's first patch missed
    `scripts/verify.test.mjs`, which holds the run's exact command, and
    the commit was amended with it before the push.
  - Postgres in Docker gets 256 MB of shared memory, on the Mac
    (075ab8bf) and on GitHub's runners (fedf5347): at the large seed's
    stress pass, its parallel workers outgrew Docker's 64 MB and
    answered 500s on `/stock/availability`, 349 and 330.
  - `/review-step` runs `/simplify` with no argument, which it read as
    what to review (360f5869, review 16). ADR-089's account of its own
    reviews keeps the old words, as history.
  - `server/perf/README.md` lists the category reads and the PDF's
    budget (1d870f1b, review 10).
- **The reviews:** no walkthrough panel, since nothing a person sees
  changes; `/simplify`, `/code-review`, `/production-readiness` on
  performance and `/doctor prompt-audit`, 17 findings. Fixed: 1, 2, 4, 5,
  6, 9, 10, 11, 12, 15 and 16. Left: 3, the result hashed twice a
  statement, about 0.03 ms; 7, the category pick's setup, once a run; 8,
  the PDF's budget given beside `read()` until a third budget of its
  own; 14, the 1,200 ms judged by the weekly run; and 17, `brief-step`'s
  ten to fifteen lines, which ADR-089 chose. 13 is the Watch's line on
  the PDF's thread.
- **Found:**
  - The full verify's one miss, in the Mac's WebKit, dark mode, "items,
    Add item": axe measured the page's Add item button, hovered after its
    click, before WebKit drew the dialog's backdrop. A main button's
    hover in dark mode is about 3.7 : 1 under its dark text: #557,
    `fix-now`, the theme's and not this branch's. Alone, the test passed
    10 times in 10.
  - Shipping's 180 ms of 10 November read as the runners': 99 ms here.
  - Two releases newer than the handoff's Dates, prettier 3.10.0 and
    `@aws-sdk/client-s3` 3.1167.0; the last now comes of age on 18
    November, 13:10.

## Amendment (November 2026) — Inventory's grouped read and Movements in the budgets (ADR-093)

- **The grouped read joins the budgets** in ADR-093's Inventory branch:
  a row per code, its counts, a code's places and the Lot view, and the
  item's Where it stands, each timed at small and large and each in the
  plan check. The Watch's lines on `GET /stock`'s sort by names and on
  Availability's promised list move to them, since `GET /stock` and the
  promised table go.
- **Movements for one shelf joins the budgets** in its Movements branch,
  so its trigger fires: the indexes on the source and the destination
  location, each with the organization and the id, come with it.

### As built (#635, 17 November 2026)

- **JIT off for the app's connections (36a).** At large, Postgres
  compiled Inventory's counts to machine code before running them, once
  their estimated cost passed `jit_above_cost`: 90 to 145 ms each time,
  against 84 to 95 ms of work. The pool opens each connection with
  `options: '-c jit=off'` (`database.module.ts`), so production, the
  tests, the timed runs and the plan check, which uses the same pool,
  read alike; `database-connection.e2e-spec.ts` holds three connections
  to it. The database's own setting stays on, for `psql`. With it, at
  large: the by-code counts 410 to 216 ms, the Lot view's 309 to 185,
  Items by stock 287 to 183.
  - A `DATABASE_URL` that carries its own `options` replaces the
    setting, since pg lets the address win; and a pooler such as
    PgBouncer refuses `options` when a connection starts. With either,
    the setting goes on the database's role instead.
- **At large the bar is the budget, 300 ms (41a);** the 240 ms headroom
  stays for the small volume, which GitHub's runners judge. Home was
  accepted under it at large (37a).
- **A changed shape:** ADR-093's seeds put one receipt in six in two
  bins, give about one lot in five an expiry within the year after the
  seed, and one in a hundred an expiry already past (32a).
  `foundation_perf_small` was seeded again on 16 November and
  `foundation_perf_large` on the night of 16 November, so each after
  column reads the new shape and each before column the old.
- **p95 at ten connections on the Mac, in ms:** small before on 16
  November and after on 17 November; large before on 11 November and
  after in two runs on 17 November, with what the review's fixes
  changed beside them.

| Read | Small before | Small after | Large before | Large after |
| --- | --- | --- | --- | --- |
| `GET /stock`, now `by-code` | 19 | 41 | 71 | 184, 162 |
| `GET /stock`, now `by-lot` | 19 | 25 | 71 | 89, 89; 84 with a place's path |
| `GET /stock?sort=expiry`, now `by-code?sort=expires` | 19 | 44 | 70 | 210, 212 |
| `by-code?sort=onHand` | — | 43 | — | 184, 183 |
| `by-code/counts` | — | 47 | — | 367, 356; 294, 282 after review 39 |
| `by-code?low` | — | 43 | — | 251, 244; 251, 242 after review 39 |
| `by-lot/counts` | — | 31 | — | 204, 199; 248 with its total |
| `by-lot?expiringWithin` | — | 24 | — | 82, 86 |
| The Lot view by item, place, quantity, Expires the other way | — | — | — | 137, 133, 143, 90 |
| `GET /products/:id/stock` | — | 35 | — | 44, 44; 47 with a place's path |
| `GET /products?low` | — | 39 | — | 143, 147 |
| `GET /products` | 26 | 50 | 40 | 159, 169 |
| `GET /stock/reorder-points?status=low` | 30 | 27 | 125 | 176, 173 |
| `GET /home` | 53 | 49 | 196 | 270, 280 |
| `GET /home`, a newcomer | 41 | 52 | 191 | 276, 277 |
| `GET /stock/availability` | 24 | removed | 208 | removed |
| A lot's trace | 15 | 16 | 16 | 16, 17 |

- **Items' list grew at large,** 40 to about 160 ms, since its first page
  works out the Low set for its count (#625); inside the budget.
- **On GitHub's runners,** the weekly run 199 on `main` at c0fa8432, 16
  November, the median of three rounds, held all 41 budgets. The reads
  Inventory changes, before it: `GET /stock` 67 ms, availability 105,
  Reorder's low 101, Items by stock 118, Home 142. The branch's own
  budgets run on GitHub, at small, is the maintainer's before the merge.
- **The plan check** holds every new query, Waiting for a cost among
  them (review 74); none scans a large table at either size. Once, after
  a timed run, small needed `vacuum analyze lots` first.
- **The Watch,** above: `GET /stock`'s sort by names and Availability
  closed, the routes gone; Inventory's by-code counts and JIT added;
  Home's and the PDF's lines dated.

### As built (#655, 20 November 2026)

- **Migration 0082,** the from and to place's indexes, each with the
  organization and the id: 2.78 s on the large volume's 2.1 million
  movements. The movements list takes its page from the ledger before
  joining places, lots and people; ordered "desc nulls last", the time
  indexes serve the newest first, and read backward, the oldest.
- **p95 at ten connections on the Mac, in ms:** before on 19 November
  (step 4), with the indexes (step 5), and after the branch's last step
  (step 19), each scale on its volume database migrated and vacuumed.

| Read | Small | Large | Plan at large |
| --- | --- | --- | --- |
| Movements for one shelf | 23, 19, 23 | 68, 22, 25 | 36.2 to 6.8 ms |
| Movements, the first page | 19, 17, 21 | 21, 18, 21 | 0.98 to 0.4 ms |
| Movements, one item | 21, 18, 24 | 20, 18, 24 | 0.91 to 1.1 ms |
| The stock card, oldest first | 24 | 23 | 0.9 ms |
| The stock card, a month | 25 | 25 | 0.4 ms |
| Orders' list, open | 11, 11, 11 | 11, 12, 11 | 0.43 to 0.6 ms |
| `GET /orders?fulfillment=part` | 33 | 11 | 1.3 ms |
| `GET /home`, a newcomer | 52, 45, 46 | 306, 275, 277 | 57 ms |

- **Where the figures rose,** each far inside 300 ms: the movement row,
  one item 18 to 24 ms; Where it stands' Latest movements,
  `GET /products/:id/stock` 47 to 54 ms at large, about six statements
  a code.
- **The plan check** holds every new query at both sizes. Receiving's
  rarest filter, `orders: purchases partly received`, sums every
  confirmed purchase's lines, 87 to 128 ms at large, and is allowed with
  its reason, on the Watch above (109a). Each timed run adds lots to the
  small volume, and after a third the planner read
  `stock by code: search` by a scan; a `vacuum analyze` put it back.
- **On GitHub's runners,** Performance's `budgets` at small, dispatched
  on the branch (run 44874797517, the median of three rounds), held
  every budget. The weekly run after the merge reads Movements on
  `main`.

## Amendment (November 2026) — lots at receipt's reads, and the counts' Watch fired (#676)

ADR-094's branch, timed on the Mac at ten connections, p95 in ms, the
median of three rounds, before on 21 November and after on 22
November 2026. Both volume databases were seeded again on 22 November
with ADR-094's shape: a lot in 20 made here, 1 in 43 with a supplier's
lot, 1 in 50 with its expiry not known, 1 in 50 waiting for a cost,
and a lot change in every 190 movements.

- **Every search holds its budget at large (ADR-094's R6):** the
  lookup with a lot's whole code 246 (247 before), the lot search 8 to
  13, the Lot view's Details to add 120, a trace that follows lot
  changes 25 to 29.
- **All 57 budgets pass at small,** the size that can fail a run.
- **Four read past 300 at large:** Stock's counts 371, the Lot view's
  counts 368, Home 384 and Home for a newcomer 303. So the Watch's
  trigger on Inventory's by-code counts, "past 300 ms at large in two
  runs", has fired.
- **The branch's code did not slow them.** On the same data `main`
  reads the Lot view's counts in 549 and the branch in 422, and Stock
  value's pools in 627 against 482: `main` hashes every movement of
  the organization to find the waiting rows' movements, where the
  branch looks each up by its key. They grew because ten times more
  rows wait for a cost: #650's rule makes a count into such a pool
  wait too, and the seed never sets a cost.
- **The waiting list is slower,** 161 against 44, from working out
  when a moved row stops waiting; inside its budget.
- **A cost given:** 26 with five moves out of its pool, 7.5 with none,
  5 before. Start tracking's relabel of 162 rows: 38 cold, 3 warm.
- **Not timed at large:** the run read added to every pile Stock
  lists (ADR-094's review 73) and Include empty's rewritten condition
  (review 54).
- **The plan check** holds every new query at both sizes; the two lot
  indexes are read in one bitmap OR.

The remedy is the next branch's (#664): the waiting set made cheaper
and Stock value's pools read by the page; then the four are timed
again.

## Amendment (November 2026) — the branch after lots at receipt: Stock value by the page, a lot's former codes searched, and the counts still past 300 (#717)

ADR-094's branch after, timed on the Mac at ten connections, 1,000
requests after 50, p95 in ms, the median of three rounds: before on
24 November 2026 with none of its server code, after its costs half
that evening, after Stock value's totals moved that night, and after
its lots half on 25 November. The volume databases were not seeded
again: the lots half's former codes, 2,667 at large and 282 at small,
1 lot in 44, were written into them, so every run reads the data of
the first.

- **Stock value reads by the page.** The whole list took 424 at
  large. Built first with the totals in each page's answer, the first
  page read 299 and a next page 413; with the totals a read of their
  own and each item's sort key worked out once, 109 and 120, a find 52
  to 62, the sort by value 54 to 58, and the totals 193, or 213 with a
  find. A find has since asked its count alone (ADR-094's review 61):
  13 at small, not timed at large.
- **Every read of the lots half holds 300 at large:** the lookup with
  a lot's whole code 238 (245 before), the lot search 11, a trace 21
  to 23, Movements' first page 24 and one item's 27, the Lot view's
  first page 92 (99).
- **By a former code, at large:** the lookup 96, or 108 by a part of
  one; the lot search 9; Stock's search 144 and the Lot view's 125;
  Stock value's find 46. A row of Movements that says "was" costs
  nothing seen: 27 for an item whose lots were corrected, as before.
- **The four counts are still past 300 at large,** and the branch
  moved none: Stock's counts 387, the Lot view's counts 391, Home 437
  and Home for a newcomer 366 after its costs half, from 353, 330, 384
  and 312 before, in a run where two reads it never touches rose by 12
  and 18 %. On a machine left alone the next day the Lot view's counts
  read 321. Each is one or two statements of 80 to 200 ms that read
  the organization's stock levels and lots whole; the cheaper waiting
  set saved a few milliseconds of each. Their Watch has fired twice:
  the counts kept ready are #716.
- **Timed at large for the first time (ADR-094's reviews 73, 54, 60
  and 65):** the open-run read on every pile, the Lot view's first
  page 99 and its page 21 97; Include empty, its list 61 and its
  counts 243; a cost given, 43 with five moves out of its pool and 10
  with none, where the walk before read 25 and 6, growing in a
  straight line, 15 at 2,000 rows of history and 38 at 8,000; a trace
  through a chain of three moves 11.
- **#626's exports** read about 0.9 to 1.2 s at large, 5,000 and
  13,000 rows, against a trigger of 2 s. **#630's sort by Coming's
  date** does its own work in 163 to 192, but the seed holds no
  expected day, so it is not proven as a page.
- **63 budgets pass at small,** Stock value's first page, next page,
  find, sort, totals and count among them, and Stock's search by a
  code both sizes hold. **The plan check** holds at both sizes with
  former codes in the data, its probes joined by Stock value's pages,
  totals and export and by a lot search and a lookup by a former code.
  After a budgets run it passes at small only once the database is
  vacuumed and analyzed again: the run's 350 new lots had turned
  Stock's search to a scan of `lots`.
- **A machine that is not left alone reads 30 to 60 % high:** the
  costs half's first batch ran beside another project's container
  restarting in a loop, and its controls said so. A timed step now
  carries two controls, reads the branch never touches
  ([engineering.md](../engineering.md)).

## Amendment (November 2026) — the counts kept ready, decided (ADR-095)

The remedy the Watch names for Inventory's by-code counts, for the Lot
view's counts and for Home with the data is decided in
[ADR-095](0095-the-counts-kept-ready.md): facts for each code and a
flag for each lot at a place, written in the save's own transaction,
each count still counted at every read.

- **What done is:** Stock's counts, the Lot view's counts, Home and
  Home for a newcomer each under 200 ms at large, p95, the median of
  three rounds at ten connections, with two controls; the page as it
  opens, each quick filter alone and Include empty.
- **Its "before" is timed again first,** on a quiet machine: of the
  four, only the Lot view's counts has such a figure, 321 ms on 25
  November.
- **Its figures, the closed Watch lines and the line that replaces
  them,** the counts past 240 ms at large in two runs, come with its
  as-built.

## Amendment (November 2026) — the counts kept ready, as built (#726)

[ADR-095](0095-the-counts-kept-ready.md)'s figures, timed on the Mac
left alone, at ten connections, p95, the median of three rounds: the
"before" on 28 November at 30c955d0, the "after" on 28 and 29 November,
the last of it at b59c17dc, after migration 0088. Two controls, reads
the branch never touches, stood beside each run: Movements' first page
at 25 to 26 ms and the lot search by a whole code at 12 to 13.

| Read | Small, before | Small, after | Large, before | Large, after | Growth, before | Growth, after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Stock's counts | 42 ms | 26 ms | 398 ms | 42 ms | 9.5× | 1.6× |
| The Lot view's counts | 44 ms | 37 ms | 355 ms | 116 ms | 8.1× | 3.1× |
| Home | 61 ms | 51 ms | 421 ms | 144 ms | 6.9× | 2.8× |
| Home for a newcomer | 50 ms | 46 ms | 300 ms | 137 ms | 6.0× | 3.0× |

- **The other forms at large:** each quick filter alone, 394 to 399 ms
  to 40 to 44 on Stock and 357 to 362 to 110 to 111 on the Lot view;
  Include empty, 287 to 37 and 435 to 195; Reorder's counts, 157 to 31;
  Items' first page, 180 to 68, and its Low set, 167 to 55; the Lot
  view's counts at one place, 323 to 73. Each list's first page with a
  quick filter on reads 29 to 100 ms.
- **One form did not fall:** Stock's counts with one place chosen, 221
  to 242 ms, four rounds at 240 to 243. With a place the codes there
  are worked out from its stock.
- **An organization whose kept facts are not read** (not filled, or
  more than 1 % of its code rows past their day) reads by the
  statements of before: 407, 368 and 380 ms for Stock's counts, the Lot
  view's and Home, within 4 % of their "before". Through the reader
  with every row worked out, Stock's counts had taken 2.4 s.
- **The saves:** the receipt with a new lot, 26 to 49 ms, and the
  shipment, 41 to 63, under their 500 ms budgets; 68 and 87 before
  migration 0088, whose index lets a save read each lot of its code
  once. The fill writes 5,000 codes in about 2 s.
- **The budgets gain four reads,** each at 300 ms: Stock's and the Lot
  view's counts with Include empty and with Low stock on. All 67 pass
  at small.
- **The plan check gains seven probes:** those four; the counts for an
  organization not filled and for one with rows past their day, the
  only probes that write, each putting back what it set; and one save
  for the code with the most lots, 4.0 to 4.5 ms in five runs at large,
  its trigger 9 ms.
- **Noticed, not this branch's:** the weekly run took 1 h 30 min on 23
  November, against 36 min on 2 November.

The Watch lines above are closed or dated with these figures, and six
are added below Inventory's by-code counts.

## Amendment (December 2026) — the count sheet, timed at large (ADR-101)

ADR-101's reads and saves on the Mac, p95 in ms at ten connections,
taken on 22 December 2026, and taken again that evening on the
finished code, after the parts built since had changed the sheet's
reads and Submit. The Mac ran on power, its 1-minute load under 3 at
the start of each size's timing.

- **Large:** the median of three rounds, on the volume seeded that
  morning, migrated to 0126, which holds 1,086 count sheets with
  244,473 lines, the timed saves' own among them. One whole
  `npm run perf -- --scale large` beside it: every budget passed.
- **Small:** one `npm run perf -- --skip-stress`, every budget
  passed, on a volume seeded that day; its seed took 20.1 minutes.
  No bin there holds 200 lines.
- **The plan check** passes at both, with nothing allowed for a
  count sheet probe.

| Read or save | Large | Small |
| --- | ---: | ---: |
| `GET /count-sheets` | 20 | 14 |
| `GET /count-sheets/:id`, submitted (222 to 228 lines at large) | 38 | 25 |
| `GET /count-sheets/:id`, to review (219 lines at large) | 44 | 31 |
| New count sheet's read, the largest bin under the cap | 22 | 12 |
| New count sheet's read, the site, past the cap | 23 | 12 |
| `POST /count-sheets`, the two largest bins | 89 | 54 |
| Submit with 10 differences | 199 | 166 |
| Submit with 50 differences | 701 | 581 |
| Submit with 200 differences | 2,509 | — |
| `GET /stock/movements?countSheetId` | 25 | 20 |

- **Controls, at large:** Movements' first page 31 and the lot search
  by a whole code 11, against 30 to 32 and 13 in the morning.
  Movements' read is not untouched by this branch: each row's
  document may now be a count sheet, by one more left join.
- **500 lines holds as the cap.** The largest bin has 393 lines. In
  the morning a sheet of 374 lines, every line differing, submitted
  alone, took 1.6 to 2.3 s, so 500 lines would take about 3 s, under
  Submit's 5 s; that one was not taken again.
- **Submit holds the organization's stock lock for the whole of it.**
  A Receive takes 36 to 40 ms alone; started 0.1 s into a Submit of
  200 differences, it took 848 to 1,450 ms, while that Submit took
  927 to 1,531 ms.
