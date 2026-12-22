# Performance runs (ADR-051)

Three commands, run against a database of their own:

- `npm run seed:volume` writes a year of data for several organizations;
- `npm run perf` measures a running server against the budgets;
- `npm run perf:plans` runs `EXPLAIN` on the main list and ledger queries;
- `npm run perf:judge` judges the three rounds of a run on CI by their
  median.

None of them is part of `npm test`. The **Performance** workflow
(`.github/workflows/perf.yml`) runs them in one of three modes and keeps the
reports as an artifact for 30 days:

- **plans**, the seed and the plan check: on every pull request that
  changes `server/src/` or `perf/`. It loads the last small volume seeded on
  `main` when the seed's own code is unchanged, and migrates it forward, so
  it takes minutes, not a quarter of an hour.
- **budgets**, plans plus the budgets and the concurrency check: by hand on
  a branch whose speed is in question (Actions → Performance → Run
  workflow).
- **full**, budgets plus the 100-connection stress pass: weekly on `main`,
  on each release candidate tag (`v*-rc.*`), and by hand. Timed runs always
  seed fresh.

A timed run, budgets or full, is three rounds and a fourth job that judges
them (ADR-051, amended November 2026; #342). Shared runners vary by about
30% from run to run, so one run cannot tell a 10% change from the machine:

- **Each round is a job of its own,** "Performance, full, round 1 of 3" and
  so on, one after another, each seeding fresh on its own runner. Each
  times the budgets and the concurrency check at 10 connections. The first
  round alone adds the stress pass, in a full run, and the plan check.
- **"Performance, the median of 3 rounds"** takes, for each endpoint,
  the median of the three rounds' 95th percentiles, and judges it against
  the budget and the known miss's ceiling, below. One slow round no longer
  fails the run; two slow rounds do, and that is a finding.

## Running it locally

Everything below runs from `server/`. Use a fresh database for each scale,
so a large run is not measured against small-scale leftovers and the other
way round.

```bash
# Once per scale: an empty database next to the dev one.
docker exec foundation-postgres createdb -U app foundation_perf
export PERF_DB=postgresql://app:<password>@localhost:5432/foundation_perf

# Schema, the permission vocabulary, then the volume.
DATABASE_URL=$PERF_DB npm run migrate
NODE_ENV=test DATABASE_URL_TEST=$PERF_DB npm run seed
NODE_ENV=test DATABASE_URL_TEST=$PERF_DB npm run seed:volume -- --scale small

# The server, built, in a second terminal. Stop the dev server first, or add
# PORT=3200 here and --url http://localhost:3200 to npm run perf.
npm run build
NODE_ENV=test DATABASE_URL_TEST=$PERF_DB RATE_LIMIT_MAX=1000000 node dist/main

# Back in the first terminal.
npm run perf
NODE_ENV=test DATABASE_URL_TEST=$PERF_DB npm run perf:plans
```

Why each setting is there:

- **`NODE_ENV=test`** makes the server log nothing. In development it writes
  every request through pino-pretty at debug level, which costs more than
  some of the queries being measured. In test mode the server and the
  scripts read `DATABASE_URL_TEST`, which is why that variable carries the
  perf database; values given on the command line win over `.env`.
- **`RATE_LIMIT_MAX`** is raised because ten connections with no pause pass
  the default 100 requests a minute in well under a second. `npm run perf`
  stops at the first 429 rather than report the limiter's numbers.
- **`node dist/main`** rather than `start:dev`: the watcher and on-the-fly
  compilation are not what production runs.

`seed:volume` takes `--scale small|large`, `--organizations n` (default 5)
and `--seed n` (default 51; the same seed writes the same data). Small took
16.0 minutes on 7 December 2026, 18.5 on 5 December; a large one fresh
took 167.6 minutes that day, where about 5 hours had been guessed from
29 service calls a second for each organization, since every service call
is its own transaction. It writes `perf/volume-<scale>.json`, which `perf` and
`perf:plans` read to sign in and find their way, by their own `--scale`
(small when not given). Seeding one scale leaves the other's in place.
The manifest names the database it was written for, and the seed, before
it writes a row, refuses to replace one written for another database, or
one naming none, as those written before 2 December 2026 do (#731):
`--replace-manifest` replaces it, first moving the old one beside it with
its `seededAt` day added (`volume-large-2026-11-20.json`), ignored by git
as the manifest is.
It ends by filling each organization's kept facts (ADR-095, R14), as
`npm run code-facts:fill` does, so the counts read them as they will in
production, then with `VACUUM ANALYZE`, so the planner has fresh statistics
and the pages are marked all-visible. A database kept for weeks is never
vacuumed again, its tables staying under autovacuum's threshold: before
trusting a figure over budget, run `vacuum analyze` on it (Home at large
read 337 ms before, 190–225 ms after).

One receipt in six is put away in two bins, a third of it in a second one,
so a code reaches several places over the year and a lot sits in two (ADR-093):
what Inventory's rows open to and its Lot view groups. The seed's sales,
runs and counts draw on the first bin alone, so none is refused, and the
reorder points are set on the whole stock. By position, not from the random
source: the rest of the year is the year it was.

Movements for one shelf and the lists beside it (ADR-093) need no rows of
their own: every receipt, put-away, sale, run and count is a movement at a
bin, so a shelf holds about 1,400 of them at small (50 to 2,000 a bin) and
about 3,000 at large (200 to 6,800), the dock apart, which every receipt
passes through. A lot-tracked sale line draws on two lots or more about one
time in eight (1,240 of 9,635 at small, 11,133 of 86,820 at large), each
movement with its own lot, so an order's movements of one quantity are told
apart by it; the lot changes below split lots, which is why it was one in
ten. Counted on the busiest organization of each volume, as seeded on 22
November, when the lots of ADR-094 were added.

One lot in five expires within the year after the seed's day, spread
evenly over it, and one in a hundred has expired already, also by position
(ADR-093): so Inventory's Expiring soon and Expired, and the sorts by
Expires first, have rows whenever the volume is read that year, GitHub's
cached one included. The expired are never drawn on by the seed's sales,
since no sale may hold them.

Count sheets (ADR-101, R13): one for each bin that holds stock, the
largest first, submitted but for one in ten cancelled, one line in ten
counted a unit over or short of its book. The first organization alone
keeps one to review and one counting, so that in the others New count
sheet reads the whole site, past the cap, line by line. `perf` times
Start and Submit with 10, 50 and 200 differences at 10 connections alone,
each at a bin of its own, with 30 requests each, since a request is set up
by a request a line; a size no bin holds, as 200 at small, is left out.
Submit's budget is 5 seconds.

Lots as ADR-094 makes them, each by position and never from the random
source, so the rest of the year is the year it was: one lot received in
20, from its third, has a code the lot series made (`L-2026-11-22-1`), and
every second of those carries a supplier's lot (`SUP-000123`), since the
app lets only a code made here carry one, so about one lot in 40; the
others read "Supplier's lot to add". One lot in 50 has its expiry not
known yet, "Expiry to add", so Details to add lists about one lot in 22.
One purchase line of a tracked good in 60 is bought with no price, so its
lot waits for a cost (never a material's, which a run draws on: a pool
with stock waiting gives no average, #650), and part of every second such
lot is moved into another lot, which leaves a lot waiting that came from
it: about one lot in 50 waits in all, and Stock value's Waiting for a cost
lists lot changes. Part of about one other tracked receipt in 13 is moved
too, a quarter of what is at its home bin, into a new lot (`LM-…`) or the
item's previous one by turns, and in week 27 every tenth untracked good
starts tracking lots, so its later receipts carry one: about one movement
in 200 is a lot change. Its lot codes, `LV-…` and `LM-…`, are typed as
printed.

Partners' marks (ADR-026, amended for #818, R13): one customer in three
and one supplier in three is ticked as what it is, by position and never
from the random source, so the year before it is the year it was; the rest
are known by the year's orders, a confirmed sale or purchase naming them.
One partner in twenty of the directory, 15 at small and 150 at large, is
made last with no mark and no order naming it, so some count as neither
(`Q0001`…). One production run in ten, by its position and never from the
random source, names a contract manufacturer, the partners seeded as
suppliers in turn (`contractManufacturerFor`), so the run's part of what
a partner counts as reads real rows: 9 of the 98 runs made at small (two of
the 100 planned find no recipe to make), about 100 at large. A volume seeded before 6 December 2026 has no marks,
no such partners and no run naming one; reseed it for
`GET /partners?kind=…` to read as a first year of ticking would.

Pick lists (ADR-097, R10): at the year's end, every second sale still to
ship, in the order they were made, has its list printed from the whole
site, and every fifth of those a second time, each print walking every
shelf of the site as a picker's does. By position, no draw from the random
source, so the year before it is the year it was; a sale with nothing left
to pick is counted and left, as a person's print would be refused. At
small an organization ends the year with about 217 sales still to ship, 108
of them with a list (131 prints); at large about 2,150, 1,075 with a list
(1,300 prints). A volume seeded before 2 December 2026 has none: perf names
it and stops.

Supplier returns (ADR-098, R11): at the year's end, after the pick lists,
one purchase received in full in 25 has goods sent back to its supplier, by
position and never from the random source, so the year before it is the
year it was: one or two of its lines, a twentieth of what came, a lot named
for a tracked item. Of every ten returns, one is left open, two are shipped
back and wait for the supplier, six are answered (credit, a credit note, a
refund or an amount off an invoice by turns, every third for nine tenths of
what was expected, and every twentieth with Nothing on every line, so it
closes at Ship back) and one is cancelled. A return the server refuses, as
Ship back does for stock a confirmed sale holds or for a lot with less on
hand than it asked, is counted and left open, as a person's would be: about
one in three at small and one in four at large, so more are left open than
the tenth the position says. At small an organization ends the year with
about 53 returns (about 26 shipped back, 18 of them answered), at large
about 530.

Goods with another party (ADR-099, R11): at the year's end, after the
supplier returns, 80 lent records at small (800 at large) and 16 borrowed
(160), by position and never from the random source, so the year before
it is the year it was. A lent record has one to four lines of goods that
are free and not expired, 2 to 12 of each, never more than a quarter of
what an item has free in all; a holder is a customer, one in six a
supplier for repair with its ticket, one in six our own people. Of every
ten, one is left to hand over, two are lent, one lent with its day moved,
one partly back, three closed by taking everything back, one closed with a
part lost, damaged or handed out, and one cancelled; the first to hand over
has 8 lines, for Hand over's proposal, and the first partly back 6, for the
record's page, named in the manifest's `loans` with the site and a borrowed
record partly given back. Of every ten borrowed records, three are
borrowed, one has its day moved, one is partly given back, three are given
back whole, one is given back but for a part lost or damaged here and one
is cancelled. Written all today, since no route takes a day past, they are
dated afterwards (`dateLoans`): every third record with a holder is late by
1 to 45 days (10 of 32 lent, 2 of 7 borrowed at small), and records are
raised across the year, the open ones in the last two months. A step the
server refuses is counted and left, as a person's would be: none at small.
A volume seeded before 9 December 2026 has no loans and no `loans` in its
manifest; reseed it.

Goods on consignment (ADR-099, amended, R12), right after the loans: 80
consignment records at small (800 at large), by position and never from
the random source, each raised to a customer, of what the loans left free
(a quarter of an item's, as theirs). Of every ten, one is left to hand
over, two are on consignment with nothing reported, one is partly sold, one
partly sold with its day moved at the report, two sold out by a report that
closed them, one taken back whole, one with part reported sold and the rest
taken back, and one cancelled. Each report is a sale at the item's price,
its shipment out of the store's place and a draft invoice, with its rows in
`lent_record_sales` and `lent_record_sale_lots`: five records in ten, 40 at
small. The first to hand over and the first on consignment have 8 lines,
for Hand over's proposal and Report sold's read, and the first partly sold
6, for the record's page; the manifest's `consignment` names them, with a
record closed by a report and a take-back and a record cancelled. The
records are dated with the loans by `dateLoans`, each kind numbered apart
so the loans are dated as before, and each report three days after its
record was handed over. A step the server refuses is counted and left. A
volume seeded before 15 December 2026 has no consignment records and no
`consignment` in its manifest; reseed it.

A pool that has had many late costs (ADR-098, R4; #693), last of all: the
good `LATE-0001`, 600 received with no price, so its stock waits for a cost;
a shipment of 5 that a void could reverse, a shipment of 5 with a return
authorized and not received, and a supplier return of 4 shipped back and
waiting; then the cost set 24 times, the 5.00 and the 6.00 by turns, all
after that stock left. A void, a customer's return and an undone ship back
each work the share of every later late cost out again from the walk, so
each reads and walks once for each of the 24. The manifest names the three
for the plan check, which runs each and rolls it back, so none is used up.

Former codes (ADR-094 amended, R8): the code made here of every second
made-code lot, two in a row of each four, is corrected as the lot is
received, to `LC-…`, saying why, so about one lot in 40 has a former code,
with a supplier's lot as often as without; by position, no draw from the
random source. The seed writes them as it goes, so a volume seeded before
25 November has none until it is seeded again.

Each organization also gets a team (ADR-081): 15 members at small and 150
at large, the Owner and the newcomer among them, holding one to three roles
of the 4 or 12 its Owner made, and a few invitations pending. The manifest
names one member holding three made roles, for the access query's plan.
At the year's end, a fifth of each organization's items get a reorder
point, about a third of them set above what is free, so low unless enough
is on its way (ADR-085).

Items (ADR-092): each organization gets 30 categories, three levels deep,
and its catalogue is written with all six types and a category on four in
five. By position, never from the random source, so the year is the data
it was and the budgets still compare: a fifth of the packaging is
supplies, a twentieth of the goods samples and a fiftieth equipment, all
still bought, made and sold as before, since the type forks nothing but
stock value.

For large, give it a database of its own and skip the commit flush while
seeding. It is safe for a throwaway database and several times faster, but
must be undone before measuring, or writes would look faster than
production:

```bash
export PERF_DB_LARGE=${PERF_DB}_large
docker exec foundation-postgres createdb -U app foundation_perf_large
docker exec foundation-postgres psql -U app -d foundation_perf_large \
  -c 'alter database foundation_perf_large set synchronous_commit = off'
DATABASE_URL=$PERF_DB_LARGE npm run migrate
NODE_ENV=test DATABASE_URL_TEST=$PERF_DB_LARGE npm run seed
NODE_ENV=test DATABASE_URL_TEST=$PERF_DB_LARGE caffeinate -is npm run seed:volume -- --scale large
docker exec foundation-postgres psql -U app -d foundation_perf_large \
  -c 'alter database foundation_perf_large reset synchronous_commit'
```

Then measure it as above, with `$PERF_DB_LARGE` for the database and
`--scale large` on both commands:

```bash
npm run perf -- --scale large
NODE_ENV=test DATABASE_URL_TEST=$PERF_DB_LARGE npm run perf:plans -- --scale large
```

`caffeinate` keeps the Mac awake but cannot stop a closed lid from sleeping
it. A sleep pauses the seed, which carries on when the Mac wakes.

`npm run perf` takes `--scale small|large` (default small), `--url`
(default `PERF_URL`, then `http://localhost:3000`) and `--skip-stress` for a
quicker run. `--round <n>` marks the run as one of CI's rounds: its budgets
then fail nothing, since the median judges them, and its report says which
round it was.

## What a run measures

At 10 connections, each sending its next request as soon as the last one
answers:

- **Reads, p95 under 300 ms:**
  - the order list (open, all, a deep page), an order, Inventory's reads
    (ADR-093: a row per code, searched, Low stock, sorted by On hand and
    by Expires first, its counts, each also with Include empty and with
    Low stock on, and a code's places; the Lot view, a deep page of it,
    Expiring soon and its counts, the same two ways) and an item's Where it
    stands, the movement list (first page, a deep page, one product, one
    product oldest first with each row's balance, one product's month
    with its period, and one shelf, the place of the Lot view's first
    row: ADR-093), Stock value (ADR-094's amendment, R6: its first page
    by the item, Show 50 more's next page, a find by part of a lot's
    code, the sort by value and the totals beside them), the invoice
    list, and a lot trace;
  - search (ADR-056): the lookup for a code in part, a name and a typo; the
    order list searched; Products by one Chinese character and the item
    pickers by pinyin, both asked in Chinese; and Partners by part of a
    name; and Products unsearched, asked in Chinese, which sorts and names
    every product by the name shown; and Partners as it opens and its
    filter for customers (ADR-026's amendment for #818, R13), each partner
    with what it counts as, from its mark and the orders and runs naming it;
  - Items' categories (ADR-092): the category tree with its counts, and
    the list filtered by a category, at the top-level one with the most
    items beneath it, which reads its whole branch, and at the
    bottom-level one under it with the most items, both asked in Chinese;
  - Ship (ADR-097, R10): its two reads on the largest sale still to ship,
    which perf finds and does not assume, the one with the most lines,
    from the organization's whole site: Ship from's places and the
    shipment's preview (a POST that writes nothing), each on a sale with
    no pick list and on one with a list to follow, the preview asked for
    what the list prints; and the Shipments tab (review 56) of the sale
    the write below ships many lines of, read after that write, when it
    holds every shipment its connection made;
  - Returns, To suppliers (ADR-098, R11): the list with its counts, the
    quick filter that waits for the supplier, a closed return's page, the
    shelves Ship back proposes for an open one, and what may still go back
    for the purchase with the most lines, of the latest 250 received in
    full, which perf finds and does not assume;
  - Lent and borrowed (ADR-099, R11), from the manifest's `loans`: the
    lent list (all, late, lent, searched and a second page), a lent
    record and one still to hand over, Hand over's read and Take from's
    places (#882), a partner's page's three short lists, every item's
    on hand for Lend (`lend: every item's on hand`), and the borrowed
    list (all, late, searched) with one borrowed record;
  - On consignment (ADR-099, amended, R12), from the manifest's
    `consignment`: the list by kind with its counts, the tab counts, the
    record partly sold, Report sold's read for the record of eight lines,
    and the lookup by a record's number;
  - Home (ADR-058), an owner's and a newcomer's, and Recently opened;
  - dates and sorting (ADR-057): the first page of the invoices by total
    and the orders by expected date, and the invoices and movements of the
    last thirty days.
- **One invoice's PDF, p95 under 1,200 ms** (ADR-071), each request the
  next of the first page of issued invoices. It stands for the six PDF
  routes, which share the renderer. Drawing is the server's own work, one
  at a time, so ten connections queue behind each other: its budget is
  its first median on GitHub's runners, 931 ms, divided by 0.8 and rounded
  up to the next 100 ms (ADR-051, amended for #547).
- **Writes, p95 under 500 ms:** shipping an open supplier return back
  (ADR-098, R3; run first, since the lot it takes from is one perf made
  for it, a purchase and a return of one unit for each request), receiving
  into a new lot, printing a pick
  list from the whole site for a sale of the organization's hot items,
  six lines, shipping with lots chosen earliest expiry first, shipping one
  unit of each line of a sale of many lines from the whole site (review
  56: up to six, the organization's hot items shared out so no two
  connections ship one product), issuing an invoice, issuing a credit.
  Perf makes its own orders and invoices for these before timing, so it
  reruns on the same seed.

A budget passes only within its time and with no errors. Budgets fail the
run at small scale; at large they are shown but do not fail, since they
were set for the small scale. A known miss, below, is the one exception.
On CI, the time is the median of the three rounds' 95th percentiles, and an
error in any round fails the budget.

The **concurrency check** ships one product 200 times from 10 connections
across four orders, then checks that no request failed (a deadlock is a
500), that stock went down by exactly what shipped, and that each order
shipped what its shipments say. It fails the run at either scale; on CI,
it fails its own round's job, since it is no timing.

The **stress run** repeats everything at 100 connections. It never fails:
it shows where response time starts to climb. The server's database pool
holds 10 connections, so at 100 the queue for those is part of what it
shows.

## Known misses

A budget missed for a reason already filed may carry a known miss
(ADR-082): its issue, an end date and a ceiling. Through the end date, a
95th percentile over the budget, at or under the ceiling and with no errors,
reads "over budget, known: #225" and does not fail the run. Past the
ceiling, with an error, or from the day after the end date, it fails as any
miss does. The date is the run's, in UTC, on CI its first round's; the
weekly run is set for 11:53 UTC, the same day in Vancouver. The summary lists
each known miss under the budgets, with its issue, its date and its ceiling,
whether this run met it or not. On CI, the median is what meets it or not.

None today.

The lent records' lists, #920, the fourth, ended with each figure read
once (ADR-099's amendment for #920). `GET /lent-records` worked a row's
figures out through `recordLots` once for each line and once more for
each row, and the value lent once for each lent record, and read 295,
299.7 and 295 ms at p95 for the list, `?kind=consignment` and
`?status=lent` at large on 17 December 2026, against a budget of 300, and
295.6, 296.9 and 295.5 on its first timing, one round on 20 December.
The page's figures now come from one read of `recordLots` through its
`records` bound, and the value from one read over the lent records given,
each figure held to its record's page by a generated test: the figures'
statement fell from 22.9 to 5.3 ms and from 23.6 to 5.5, the value's from
82.7 to 63.1 and from 76.6 to 63.1, in the plan check at large. It counts
as fixed at 150 ms or less at p95 at large, half the budget, and measured
111.2, 115.9 and 112.7 ms, medians of three rounds on the maintainer's Mac,
whose rounds read 107.0 to 112.1, 113.1 to 204.2 and 110.5 to 129.7;
`?due=late` 54.7 ms (53.8 to 58.4) and a next page 27.0 (26.2 to 28.2),
where they read 160 and 102. One control read level and one did not:
`GET /orders (open)` 16.5 ms (15.3 to 21.8) against 15.7, and `GET
/products` 118.7 (90.6 to 126.1) against 97.1, which the lists do not
touch, on a Mac that read the 109 reads of the rounds 1.045 times slower
at their median, the second and third rounds started at a load of 8 to 9;
the maintainer accepted the rounds as met. The value's statement then
joined the open pools by a loop over them for each held row, about 20 ms,
planned from row guesses; a hashed lookup took it to 45.0 and 39.1 ms
(LS4a), and one more round, on 21 December, read the three lists at 95.8,
103.6 and 96.4 ms, `?due=late` 52.3 and a next page 25.7, the controls
15.3 and 92.9. Four triggers keep it so: the first page of each list with
its counts, at 11 ms for each, and with the value lent, at 91 ms for the
loans' and 77 for consignment's, twice the slowest of five runs at large
on 21 December, the plan check's own comments giving the figures. It had
no known miss.

Take from's places, #882, the third, ended with one set-based read
(ADR-099's amendment for #882). `GET /lent-records/:id/hand-over/places`
ran Hand over's whole proposal again at each place that holds some of the
record, 261 statements for the eight-line record at large, and measured 508
ms on its first timing, one round at large on 11 December 2026 (ADR-099's
S42a), then 518 and 521 ms before the change. Every place's figures now
come from one statement, in `loans/take-from.ts` as Ship from's are in
`orders/ship-from.ts`, each rule the piece that already holds it and every
figure held to the proposal at each place by a generated test: 9
statements for the eight-line record whether its goods sit at two places
or twelve, and the plan check's probe fell from 147.5 to 20.5 ms. It
counts as fixed at a median of 240 ms or less at large on the maintainer's
Mac, and measured 49 ms, from rounds of 48, 49 and 55, the two controls
level at their medians. It had missed from its first timing, with a known
miss to 12 December 2026 at a ceiling of 600 ms.

Home's, #276, the second, ended with Home's redesign, ADR-091: Home reads
each tile's count and no rows, its own reads in one transaction, where it
read eight cards' rows in transactions of their own (ADR-051's amendment
for ADR-091). It counts as fixed at a median of 240 ms or less on
GitHub's runners, and measured 177 ms on the branch's timed run, from
rounds of 133, 191 and 177, on runners as fast as the typo lookup's
second run, where Home measured 314. It had missed from 1 November 2026:
249 ms the night before, then 329, 321 and 308 in three runs on ADR-085's
branch, on runners about 1.35× slower on every other budget too, with
the same plans.

The typo lookup's, #225, the first, ended with the three changes that
brought its budget back, each an amendment of ADR-051: the lookup sends
each pass as one statement, where it sent one statement a kind; every
trigram index leads with the organization (migration 0077); and an
order's partner is matched through an array of the matching partners'
ids, which the orders' indexes join. It counts as fixed at a median of
240 ms or less on GitHub's runners, and measured 231 ms on the branch's
second timed run. It had gone once before, when
weekly run 114 measured 207 ms on 26 October 2026, too soon: on 29
October, on runners about 1.45× slower than the day before, `main`
measured 340 ms and #260's branch 333, 358 and 363.

To add one, give the scenario in `perf/scenarios.ts` a `knownMiss`:

```ts
{
  ...read('GET /lookup?q=typo', () => '/lookup?q=fokus%20dialy'),
  knownMiss: { issue: '#225', until: '2026-11-30', ceilingMs: 450 },
},
```

with a comment saying since when it has missed. A known miss is never added
without an issue and a date: it says the budget is owed, the date turns the
run red again if it is not paid, and the ceiling keeps a miss that grows
from passing as known. Its type requires both, and `perf/report.spec.ts`
checks their form. Raising the budget instead would forget it. The known miss goes with the
fix that brings the budget back.

## The plan check

`npm run perf:plans` calls the real list and ledger services, and the
access query (ADR-080), in the first seeded organization of its `--scale`
(small by default), records the SQL they send, and runs
`EXPLAIN (ANALYZE, BUFFERS)` on each statement in a transaction it rolls
back, after the settings the service had in force there, as the lookup's
close-match threshold: without them the lookup's close pass was explained
at the default 0.6, not 0.3, and read 38 ms where it took 152 (#872).
Each probe runs with the organization's time zone in its context, as a
request carries it from the membership it reads, so its statements are
the ones a request sends: without it, each today and each time zone read
the organization's row, two more on a record's page (ADR-099's review
41, 16 December 2026). It
fails on a sequential scan of a table the planner estimates at
10,000 rows or more (`--min-rows` to change). It warns when the manifest
lists one organization: every row is then that organization's, so a full
scan is the right plan and says nothing about a busier database. A scan
that is the decision rather than an accident goes in the allow-list in
`perf/plans.ts`, with the reason, as Stock value's and its export's are. An
`exists` that a scan answers at its first match is not a reason: for an
organization with no such row, the scan reads every organization's
(#187). It fails, too, when a probe with a trigger takes longer than it:
a plan kept on purpose though it grows with the data, such as Orders'
drafts oldest first at 10 ms, says there what to do then. Every plan goes
to `perf/reports/<time>-<scale>-plans.json`.

Two probes, `the counts: not filled` and `the counts: rows past their day`,
explain what Stock's counts, the Lot view's and Home send while the
organization's kept facts are not read (ADR-095, E15, E16). The first sets
its fill back; the second sets a little over `MOST_PAST_SHARE` (1 in 100) of
its code rows past their day; each only for that read, then put back as it
was. Their statements are the ones the counts ran before the facts were
kept, so the check holds their plans to the rule it holds every other
plan's to. They are the only probes that write outside the transaction the
check rolls back: a run stopped between a set and its put-back leaves the
fill or the rows' last days as the probe set them, and `npm run
code-facts:fill -- --all` in `server/` writes them again.

One probe, `pick list: a print of the largest sale from its site`, prints
a list for real, as a person's press of Pick list does, and removes it,
its lines with it, so the sale has no list after, as before. The sale
is the one with the most lines still to ship that has none, and the
probes beside it, the shipment's preview and Ship from's places, are
explained on it with no list and on a sale that has one (ADR-097, R10).
A run stopped between the print and its removal leaves one list on one
sale: delete it from `pick_lists`.

Two more read what Ship and the Shipments tab send (ADR-097, review
56). `ship: the largest sale from its site` ships that sale's lines, each
at what Ship from says can ship from its site, in Ship's own transaction,
rolled back once Ship is done, so nothing ships and nothing is kept.
`shipments tab: the order with the most shipments` reads the tab of the
order with the most shipments that followed a list, its differences
worked out, as a reader who sees places and pick lists reads it.

Returns to suppliers (ADR-098, R11) have their reads explained, each on a
volume that has them: the list's first page with its counts, waiting for
the supplier, a find by a lot's code and a next page; a closed return's
page and an open one's; the shelves Ship back proposes; what may still go
back for the purchase with the most lines; and Movements' new reason. Ship
back itself runs in its own transaction, rolled back, on the first open
return the server would ship, each tried in turn since stock a confirmed
sale holds is refused as it is for a person. A volume seeded before the
returns names none and the check stops.

Two probes, `partners: all` and `partners: customers`, explain Partners'
list as an Owner reads it (ADR-026's amendment for #818, R13): every
partner of the organization with what it counts as, and the customers
alone, each by the one rule `partner-kinds` writes, from the marks and
from the confirmed orders and runs that name a partner. `partners:
search` beside them is the same read with a search. Each reads the
orders once for all the partners, not once for each.

Two probes, `consignment record: Report sold's save, every line, one unit
each` and `… one line` (ADR-099, amended, CS19a), run Report sold's save for
the record on consignment with eight lines, as the Owner saves it, who may
create invoices, so its draft is made: one unit of each line, or of the
first alone, at the price the read proposes. Each runs in the save's own
transaction, rolled back once the save is done, so no unit is used and the
record keeps what it holds. The save's reads are explained as any probe's,
and every statement it sends, a write too, is counted and printed beside
the table, the transaction's own `begin` and `commit` apart: the service's
own, without the audit rows the route writes after it. A record the timed
saves of a step have sold out is refused with its reason.

Three probes, `late costs: a voided shipment`, `a customer's return` and
`an undone ship back`, each run on the pool the seed gave 24 late costs
(ADR-098, R4; #693) and rolled back, so none is used up. Each is also timed
whole, five runs, and the median and the slowest printed beside the
report. Each statement takes a few milliseconds and the cost is how many
there are, about 1.5 for each late cost, so the slowest statement says
nothing and the check stops instead when the median passes 250 ms, half
the write budget: past it, the walk that works each later late cost's
share out again for every return, void and undo is worth storing as the
pool's own row when the cost is given.

One probe, `one save: the code with the most lots`, explains a save's last
statement, `keepCodeFacts`, for the code holding the most lots, written in
a transaction it rolls back itself (ADR-095, S19a). Its trigger, 9 ms,
twice the slowest of five runs at large and under the 16.7 ms of the plan
before, says what to read when the code's soonest expiry on hand finds its
lots' stock by the code again, every stock row of the code for each lot.
On 16 December 2026 it read 14.26 ms at large and 9.28 on the volume of
10 December, past it on both: the part on consignment, which every save
reads, went through every lent record of the organization. Bounded to the
saved codes' lines, by `lent_record_lines_org_variant_idx`, it read 2.94
and 4.67 ms, a median of five runs on each volume in turn (ADR-099's
amendment, CS23a). The code with the most lots holds 25 at large today and
392 on the volume of 10 December, so only that volume tries the
lot-heavy plan the trigger watches.

## Reports

Each run writes `perf/reports/<time>-<scale>.json` and prints a markdown
summary. When a report of the other scale exists, the summary adds the p95
at that scale and the growth from small to large. Over 3× is flagged: the
endpoint reads in proportion to the data rather than to a page, which is
fine today and a problem by the time a customer reaches that size.

A CI run starts with an empty reports folder, so its summary has no growth
column. Compare scales locally, or download both artifacts into
`perf/reports/` and rerun `npm run perf` at either scale.

## Reading a timed run on CI

The run's summary page shows each job's summary in turn, the three rounds'
and then the median's:

1. **Read the median job's summary first.** For each endpoint it gives the
   median 95th percentile, each round's figure beside it, the errors of
   all three, the budget and the result; then each known miss judged on the
   median, each round's concurrency check, and each probe's plan time from
   the first round's plan check: its statements' planning and execution,
   explained once with no load beside them.
2. **A median over its budget is the finding.** One round far from the
   other two is its machine, which the median leaves out. When a median
   misses, compare the probe's plan time with the last run's: slower, and
   the query is where to look; as before, and it is the runners or what
   only load shows, which a run by hand on the same commit tells apart.
3. **Each round's own summary** has its full table (p50, p95, p99, requests
   a second), and in the first round the stress pass and the plan check's
   own table. A round's budget marked "over budget" there fails nothing.

What fails a run:

- **A median over its budget**, or past its known miss's ceiling or date,
  or an error in any round: the median job.
- **A round with no report**, most often because its job failed before
  writing one, or because GitHub's store for a job's files lost it: the
  median job refuses to judge two rounds, so its message names the round
  to open.
- **A concurrency check that failed:** that round's job.
- **The plan check:** the first round's job, as in the plans mode.

To start a timed run from the terminal and follow it:

```bash
gh workflow run perf.yml --ref <branch> -f mode=budgets
gh run watch <run id> --exit-status
```

`gh workflow run` prints the new run's URL, and the number it ends in is
the run id that `gh run watch` takes.

A round that failed on its runner, or whose report GitHub's store lost, can
be run again alone: "Re-run failed jobs" on the run's page, or

```bash
gh run rerun <run id> --failed
```

It repeats that round, then the median job after it. The round's artifact
is overwritten, so the run is judged without timing all three again. The
repeated round runs on another runner at another time, and the median takes
its figure as it would have taken the first.

Each round keeps its reports and the server's log as an artifact,
`perf-<mode>-<scale>-<run>-round-<n>`, for 30 days. To read the medians
from the rounds' reports, or to judge a run again locally, from `server/`:

```bash
gh run download <run id> --dir ../tmp/perf-<run id>
npm run perf:judge -- ../tmp/perf-<run id>
```

Read the figures there, never from a job's log by a step's name. A step's
name changes with the mode and the round (a full run's first round alone
adds ", stress" to the budgets step's), so a search of the logs by name
finds one round and misses the others. The reports hold the same figures
whatever the job was called.
