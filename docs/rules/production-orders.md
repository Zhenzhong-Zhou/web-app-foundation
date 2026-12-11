# Production orders

What the app allows, refuses and works out for production runs, from
planning one to closing or cancelling it, with the licence checked at
release, as the code does it today. Each rule links the ADR that decided
it, the test that proves it, the Help section where a person meets it,
and the manual check that walks it by hand. Why a rule is so is in its
ADR; how to do a task is in the
[Help guide](../../client/src/help/guides/en/production.md). How this
file is kept is in the [README](README.md).

## Planning a run

- **A run makes one item, at one place, in a quantity above zero.** The
  item and Made at are required; components are issued to Made at and the
  output is received there. The quantity takes up to four decimal places.
  Nothing moves until the run is released. Made at offers only an active
  place that can hold stock, each written as its path. A place that
  stands for whoever holds goods lent is never offered, and is refused
  in words that send the person to the lent record.
  [ADR-030](../adr/0030-who-supplies-a-component-is-a-property-of-the-run.md#decision--the-manufacturers-facility-is-a-site-in-the-locations-tree-with-locationspartner_id-marking-it-as-theirs) ·
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "creates a draft" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "names every route that takes a place, and each refuses a holder’s place in words that send the person to the record (F57)" ·
  [test](../../client/src/production/create-run-dialog.test.tsx) "offers only active places of our own that hold stock, each as its path" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses what planning refuses, and another organization’s recipe" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/production.md#plan-a-run-plan) ·
  MC-502
- **The recipe must make the item the run makes.** A recipe for another
  item is refused. A run may be planned with no recipe, but it cannot be
  released until it has one.
  [ADR-029](../adr/0029-a-bill-of-materials-is-a-header-plus-lines-and-nesting-is-data.md#decision--a-header-table-and-versioning-by-snapshot-at-consumption) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses a BOM that makes a different variant" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses to release a run with no BOM" ·
  [Help](../../client/src/help/guides/en/production.md#if-something-is-refused-refused)
- **Plan a run offers the item's active recipe, selected, and its
  archived versions, never a draft; the run is planned with the recipe
  the select shows.** An archived version is for repeating an old batch.
  With no active or archived recipe, the dialog says the run can be
  planned but not released.
  [ADR-029](../adr/0029-a-bill-of-materials-is-a-header-plus-lines-and-nesting-is-data.md#decision--a-header-table-and-versioning-by-snapshot-at-consumption) ·
  [test](../../client/src/production/create-run-dialog.test.tsx) "plans with the recipe the select is showing" ·
  [test](../../client/e2e/production.spec.ts) "plans, releases by lot, records output and closes a run" ·
  [Help](../../client/src/help/guides/en/production.md#plan-a-run-plan)
- **Making lists the items with a promoted recipe first, under With a
  recipe, then every other under No recipe yet,** each still to be chosen,
  its type at the end of its row, since a run may be planned before its
  recipe is promoted. Not by type: a blend made in house is a raw
  material, and a run makes it too. An item has a promoted recipe only
  for one that is active; a draft or an archived one alone is none. Each
  group keeps the catalogue's order, or a search's. The catalogue's read
  says it for every item at once.
  [ADR-092](../adr/0092-items.md#decision--pickers-put-the-tasks-types-first) ·
  [ADR-029](../adr/0029-a-bill-of-materials-is-a-header-plus-lines-and-nesting-is-data.md#decision--a-header-table-and-versioning-by-snapshot-at-consumption) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "says an item has a promoted recipe for an active one alone: not a draft, not an archived one, not another organization’s" ·
  [test](../../client/src/components/variant-picker.test.tsx) "lists what a run makes with a recipe first, then the rest under No recipe yet, each type at the end of its row" ·
  [test](../../client/src/components/variant-picker.test.tsx) "keeps the server’s order within a run’s groups while a search is typed" ·
  [test](../../client/e2e/production.spec.ts) "Plan a run lists what has a recipe first, and the Production list names the item of a run planned with no reference" ·
  [Help](../../client/src/help/guides/en/production.md#plan-a-run-plan) ·
  MC-516
- **Plan run waits for the item's recipes: it stays off until they have
  answered.** If they cannot be read, the dialog says "Could not load the
  item's recipes." with Try again beside it, which reads them again, and
  Plan run stays off, so a run is never planned without the recipe it
  would have had.
  [ADR-008, amended](../adr/0008-testing-scaffolding-lands-in-v1.md#decision--the-batchs-rules-files-production-orders-alone) ·
  [test](../../client/src/production/create-run-dialog.test.tsx) "waits for the item’s recipes before Plan run, then plans with the active one" ·
  [test](../../client/src/production/create-run-dialog.test.tsx) "says the item’s recipes could not be loaded, and plans nothing" ·
  [test](../../client/src/production/create-run-dialog.test.tsx) "reads the item’s recipes again on Try again, then plans with the active one" ·
  [test](../../client/e2e/production.spec.ts) "plans, releases by lot, records output and closes a run" ·
  MC-R82
- **Uses shows what the run will take of each component at the quantity
  typed, worked out as release will issue it,** to four decimal places. A
  component the maker supplies says so.
  [ADR-085, amended](../adr/0085-low-stock.md#amendment-november-2026--as-built-361) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "shows what release then issues, to the fourth place" ·
  [test](../../client/src/production/create-run-dialog.test.tsx) "opens filled in, and shows what the run would use for the quantity as it is" ·
  MC-4216
- **Make from Reorder opens Plan a run filled in:** the item, the
  quantity that brings it back to its point, and a note saying so; Made at
  is left to choose.
  [ADR-085](../adr/0085-low-stock.md#decision--from-the-list-to-a-purchase-order-or-a-run) ·
  [test](../../client/src/production/create-run-dialog.test.tsx) "opens filled in, and shows what the run would use for the quantity as it is" ·
  MC-4216
- **A contract manufacturer is set only when we supply some of the
  components; none means we make it ourselves.** A maker who buys
  everything and delivers finished goods is a purchase order, not a run.
  Plan a run does not offer a retired partner. Whoever may not see
  customers and suppliers plans the run as made by us, and is told why.
  [ADR-030](../adr/0030-who-supplies-a-component-is-a-property-of-the-run.md#decision--partner_id-on-the-production-order-null-meaning-in-house) ·
  [ADR-080](../adr/0080-job-roles.md#decision--roles-an-organization-makes-from-a-template-or-a-copy) ·
  [test](../../client/src/production/create-run-dialog.test.tsx) "does not offer a retired partner as contract manufacturer" ·
  [test](../../client/src/production/create-run-dialog.test.tsx) "plans without asking for partners the reader may not see" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/production.md#plan-a-run-plan) ·
  MC-3319
- **A run has no number of its own.** Its reference, a batch number or
  the maker's works order, is optional, up to 100 characters and not
  unique; the run's page is titled by it, or else by the quantity planned.
  [ADR-074](../adr/0074-run-numbers-and-batch-codes-from-them.md#status) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "keeps the reference a run is planned with" ·
  [test](../../client/e2e/production.spec.ts) "plans, releases by lot, records output and closes a run"
- **Only a planned run changes:** its recipe, place, maker, quantity,
  reference and notes. Once released it is refused. The screen changes a
  planned run only by attaching a recipe at release.
  [ADR-032](../adr/0032-production-runs.md#decision--output-is-a-repeatable-event-closing-is-explicit) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses to edit a released run"

## Releasing a run

- **Releasing copies the recipe onto the run, scaled to the quantity
  planned, and moves the components to where the run is made. Nothing is
  consumed yet.** Each component takes the recipe's quantity times the
  run's share of the recipe's batch, to four places. From then on the run
  reads its own copy, so editing or archiving the recipe cannot change
  it.
  [ADR-029](../adr/0029-a-bill-of-materials-is-a-header-plus-lines-and-nesting-is-data.md#decision--a-header-table-and-versioning-by-snapshot-at-consumption) ·
  [ADR-032](../adr/0032-production-runs.md#decision--consumption-is-written-once-at-close-with-actual-quantities) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "scales the recipe, issues stocked lines, and consumes nothing" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "shows what release then issues, to the fourth place" ·
  [Help](../../client/src/help/guides/en/production.md#release-a-run-release) ·
  MC-502
- **Only a planned run is released, and only once.**
  [ADR-032](../adr/0032-production-runs.md#decision--output-is-a-repeatable-event-closing-is-explicit) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses to release twice" ·
  [test](../../client/src/production/production-order-detail-page.test.tsx) "offers only release while the run is planned" ·
  [test](../../client/src/production/production-order-detail-page.test.tsx) "offers output and close once released, and not release again"
- **Release needs a recipe with at least one line.** A run planned
  without one is given one in the release dialog, by whoever may plan
  runs; anyone else is told who can. A recipe with no lines is refused.
  The dialog reads the item's recipes as Plan a run does: nothing says
  there is none while they come, and a failed read says so, with Try
  again beside the words.
  [ADR-029](../adr/0029-a-bill-of-materials-is-a-header-plus-lines-and-nesting-is-data.md#decision--a-header-table-and-versioning-by-snapshot-at-consumption) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses to release a run with no BOM" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "tells someone who may not plan runs who attaches one, and asks for no recipes" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "says nothing of there being no recipe while the item’s recipes come" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "says the item’s recipes could not be loaded, and offers them again on Try again" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/production.md#if-something-is-refused-refused) ·
  MC-3319 · MC-R87 · MC-R107
- **Components come from one place for the whole run, and any line can
  name its own.** A place marked not for use, such as retention or
  quarantine, is refused, and the dialog does not offer one; it offers
  only an active place that can hold stock, each written as its path.
  A place that stands for whoever holds goods lent is never offered, and
  is refused in its own words, before the rule for a place not for use.
  [ADR-032](../adr/0032-production-runs.md#decision--the-picking-source-is-on-the-line-not-the-run) ·
  [ADR-042](../adr/0042-samples-and-stock-that-is-not-for-sending.md#decision--unavailable-locations-hold-stock-that-is-not-for-sending) ·
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "honours a per-line source override" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "names every route that takes a place, and each refuses a holder’s place in words that send the person to the record (F57)" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "offers only active, available places of our own that hold stock, each as its path" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/production.md#release-a-run-release) ·
  MC-205 · MC-R107
- **A component the maker supplies is recorded on the run but never
  moves, and is never consumed.** It has no source.
  [ADR-030](../adr/0030-who-supplies-a-component-is-a-property-of-the-run.md#decision--supply_type-on-the-line-defaulted-by-the-bom-actual-on-the-run) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "scales the recipe, issues stocked lines, and consumes nothing" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "writes no consumption movement for an external line"
- **Components already where the run is made do not move.** Nothing is
  issued for them, and close consumes them straight from that place,
  earliest expiry first, never an expired lot, so the issue plan gives
  the shortfall there before release, expired lots left out, and close
  is refused when too few good lots are left, saying how many expired.
  The release dialog says that shortfall, how much there has expired,
  and that the run is made there, so Release moves nothing and close
  takes the components from that place.
  [ADR-032](../adr/0032-production-runs.md#decision--close-tops-up-from-source-when-wip-is-short) ·
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--picking-never-takes-an-expired-lot-by-the-one-test-of-usable-stock-r1-r2) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "issues nothing when the source is the run location, and still consumes" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "takes no expired lot at the close of a run made where its components sit (S1a)" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "says the shortfall of a run made where its components sit before release, and refuses its close, saying how many have expired (S1a)" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "gives how much at the source has expired, beside a good lot and where the run is made (R3, S16)" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "says the shortfall before release, how much there has expired, and where the run is made, that close takes them from there (S1a, S16)" ·
  [Help](../../client/src/help/guides/en/production.md#if-something-is-refused-refused) ·
  MC-514
- **A lot-tracked component is taken earliest expiry first,** lots that
  never expire last, split across lots when one is not enough, each lot
  its own move, and never a lot expired by the organization's today,
  which the dialog's pick lists last, taking nothing. The dialog shows
  the pick before Release is pressed; release picks again against stock
  as it is then. Its Choose lots is the table Ship draws, each lot's code
  a link to its trace: an expired lot reads "Expired N days ago", takes
  no quantity, and the line under the table says to write it off or send
  it back to its supplier, the second a link to the lot's page. Where the place is short, the dialog says by
  how much across its lots still in date, and how much there has
  expired, the issue plan's own figure, "0.0000" when none, written as
  Ship from's read writes it, and then said nowhere, as Ship says it.
  [ADR-039](../adr/0039-component-lots.md#decision--the-default-is-earliest-expiry-first-fefo) ·
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--picking-never-takes-an-expired-lot-by-the-one-test-of-usable-stock-r1-r2) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "issues earliest expiry first, splitting across lots" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "previews the same pick without moving anything" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "issues no expired lot, the preview listing it last and taking nothing (R1)" ·
  [test](../../client/e2e/production.spec.ts) "plans, releases by lot, records output and closes a run" ·
  [test](../../client/e2e/production.spec.ts) "Choose lots at release lists an expired lot taking no quantity, the line under the table saying why" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "lists an expired lot in Choose lots with no quantity, the line under the table saying why, and releases the lots used" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "gives how much at the source has expired, beside a good lot and where the run is made (R3, S16)" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "says the shortfall across all its lots where none there has expired" ·
  [Help](../../client/src/help/guides/en/production.md#release-a-run-release) ·
  MC-502
- **Lots chosen by hand must add up to exactly what the line needs,
  and none may have expired.** Lots chosen for a component the maker
  supplies, or for one that does not track lots, are refused; so is an
  expired lot, the refusal naming it and saying to write it off or send
  it back to its supplier. So are
  lots chosen for a component already where the run is made, saying that
  close takes its lots: Release moves none of it. The dialog offers no
  Choose lots there; the component reads "Already here", and a line
  under the table says that nothing moves now and that close takes these
  lots then, earliest expiry first and never an expired one.
  [ADR-039](../adr/0039-component-lots.md#decision--a-person-can-replace-the-pick-for-a-line) ·
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--not-by-hand-either-on-a-shipment-or-a-release-1a) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "takes hand-picked lots instead of the default" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses hand-picked lots that do not add up" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses an expired lot chosen by hand at release, naming it, and moves nothing (1a)" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses lots chosen for a component already where the run is made, and releases nothing (#777)" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "offers no Choose lots where the run is made, saying close takes the lots then, and sends none (S1a, #777)" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/production.md#release-a-run-release) ·
  MC-R128
- **A place short of a component cannot release the run, and nothing
  moves.** For a lot-tracked component the refusal names it and how
  short it is, as the page writes it, 4000 and not 4000.0000, or, where
  expired lots there are part of the gap, how many can go into the run
  and how many there have expired.
  [ADR-039](../adr/0039-component-lots.md#decision--the-default-is-earliest-expiry-first-fefo) ·
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--picking-never-takes-an-expired-lot-by-the-one-test-of-usable-stock-r1-r2) ·
  [ADR-090](../adr/0090-the-design-language.md#decision--quantities-in-a-dialogs-words) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses a release the lots cannot cover, naming the component and how short as the page writes them" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses a release too little can cover, saying how many there have expired" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/production.md#if-something-is-refused-refused)
- **Release, and a top-up at close, take only usable stock no confirmed
  sale holds.** Stock expired, or issued to another run, holds nothing,
  so taking it from an order that needs the usable is refused too.
  [ADR-045](../adr/0045-reservations.md#decision--enforced-where-stock-leaves-or-is-committed) ·
  [ADR-045, amended](../adr/0045-reservations.md#amendment-november-2026--free-from-usable-stock-adr-093) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses a top-up of stock a confirmed sale holds" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/production.md#if-something-is-refused-refused)

## The licence at release

- **A licence's state is worked out on the organization's own day:**
  withdrawn first, then not yet in force, then expired, else current. A
  licence whose last day is today is current.
  [ADR-050](../adr/0050-licence-status-at-release.md#decision--the-server-derives-the-status-by-the-clients-rules) ·
  [ADR-072](../adr/0072-each-organizations-time-zone.md#decision--today-is-the-organizations) ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "treats a licence expiring today as current" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "releases on the last day where the organization is, and not after" ·
  MC-511 · MC-2605
- **A withdrawn licence is always refused,** whatever the organization's
  policy, with no override.
  [ADR-050](../adr/0050-licence-status-at-release.md#decision--a-policy-per-organization-with-three-outcomes) ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "is refused whatever the policy, override or not" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "refuses a withdrawn licence with no way round it" ·
  [Help](../../client/src/help/guides/en/production.md#if-something-is-refused-refused) ·
  MC-509
- **A licence not yet in force is refused unless the organization says
  otherwise;** the refusal names the day it takes effect. The policy can
  ask for an override instead, or allow it.
  [ADR-050](../adr/0050-licence-status-at-release.md#decision--a-policy-per-organization-with-three-outcomes) ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "is refused by default, with the day it takes effect" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "needs an override with a reason when the policy says so" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "is released and recorded when the policy allows it"
- **An expired licence needs an override unless the organization says
  otherwise;** the refusal names who can give one. The policy can refuse
  it outright, even with an override, or allow it.
  [ADR-050](../adr/0050-licence-status-at-release.md#decision--a-policy-per-organization-with-three-outcomes) ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "needs an override by default, and says who can give one" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "is refused outright when the policy blocks, even with an override" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "is released when the policy allows, and an override sent anyway is ignored" ·
  [test](../../client/e2e/licence-at-release.spec.ts) "refuses the same licence once the policy says so" ·
  [Help](../../client/src/help/guides/en/production.md#if-something-is-refused-refused) ·
  MC-508 · MC-510
- **A recipe with no licence is released, unless the organization
  requires one; then it is refused outright,** with no override.
  [ADR-050, amended](../adr/0050-licence-status-at-release.md#amendment--settled-while-building) ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "releases and records none, by default" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "refuses when the organization requires a licence, override or not" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "says nothing about licences for a recipe that needs none" ·
  MC-510
- **An override takes Release a run under an expired or not-yet-in-force
  licence, and a reason that is not blank, up to 500 characters.** The
  reason is kept on the run. Sending one without the permission is
  refused, even for a current licence; sent when none is needed, it is
  ignored and nothing is recorded.
  [ADR-050](../adr/0050-licence-status-at-release.md#decision--an-override-is-a-permission-a-reason-and-a-record) ·
  [ADR-050, amended](../adr/0050-licence-status-at-release.md#amendment--settled-while-building) ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "is refused to someone without production.override_licence" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "is refused to them even when the licence is current" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "needs a reason that is not blank" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "ignores an override sent for a current licence" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "asks the person who may override for a reason, and sends it" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "does not offer Release to someone who cannot override" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "sends no override for a current licence" ·
  [test](../../client/e2e/licence-at-release.spec.ts) "releases under an expired licence with a reason, and the run says so" ·
  MC-508
- **The release dialog shows what release will do with the licence
  before Release is pressed,** worked out the same way release does.
  [ADR-050](../adr/0050-licence-status-at-release.md#decision--checked-at-release-with-the-licence-row-locked) ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "previews in the issue plan what release would do" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "previews a recipe with no licence as none" ·
  MC-508
- **A run keeps the licence it was made under, as it read on the day,
  with its state then and any override: who and why.** Correcting the
  licence later does not change the run. A run released before the state
  was kept reads "not recorded", never current.
  [ADR-050](../adr/0050-licence-status-at-release.md#decision--the-status-is-shown-where-it-is-acted-on) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "snapshots the licence at release" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "records the override: the state, who, and why" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "shows the state and the override on the lot the run made" ·
  [test](../../client/src/production/production-order-detail-page.test.tsx) "says the licence was expired at release, and who overrode it and why" ·
  [test](../../client/src/production/production-order-detail-page.test.tsx) "says the state was not recorded for an older run" ·
  [test](../../client/src/production/production-order-detail-page.test.tsx) "links the licence for whoever can read the register" ·
  MC-506

## Recording output

- **Output is recorded while the run is in progress, as often as
  needed.** Each adds to what the run has produced, and the run stays in
  progress until someone closes it. A planned run takes none.
  [ADR-032](../adr/0032-production-runs.md#decision--output-is-a-repeatable-event-closing-is-explicit) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "accumulates across several output events and stays released" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses output against a draft" ·
  [Help](../../client/src/help/guides/en/production.md#record-output-and-close-close)
- **Output goes into a batch this run already made, its latest by
  default, or a new one.** Record output offers only this run's own
  batches, by their codes. A new batch's code is required, up to 64
  characters, with an optional expiry; a code another lot of the item
  had before its code was corrected is refused under the batch number,
  naming that lot, with no button (stock's rules).
  [ADR-032](../adr/0032-production-runs.md#decision--output-joins-the-runs-open-lot-by-default) ·
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#an-old-code-is-never-given-to-another-lot) ·
  [ADR-030](../adr/0030-who-supplies-a-component-is-a-property-of-the-run.md#decision--a-runs-output-lots-are-read-from-the-ledger-not-stored-on-it) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "offers the run own lots so a second day can join the first" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "creates a second lot when the batch genuinely divides" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "refuses another lot’s former code for a run’s Record output, naming that lot, and records nothing (R11)" ·
  [test](../../client/src/production/record-output-dialog.test.tsx) "says the server’s refusal of another lot’s former code under the batch number, focus there, with no button, what was typed kept" ·
  [test](../../client/e2e/production.spec.ts) "plans, releases by lot, records output and closes a run" ·
  [Help](../../client/src/help/guides/en/production.md#record-output-and-close-close) ·
  MC-503
- **A new batch expires no later than the lots it is made from.** Its
  latest day is the earliest among the lots release moved to the run,
  expired or not, and, for a run made where its components sit, the
  first lot its close would take now, a forecast until the close; a lot
  with no day, or with its day still to add, counts for nothing. Record
  output fills Expires with it and says which lot gives it. Refused under
  Expires: a later day, naming the lot and its day; no day where there
  is a latest day; and today or before, unless the latest day is itself
  today or before, when a day on or before it is taken. Where that day
  has passed, an issued lot expired since, the dialog says in amber that
  the batch is expired as made; a lot whose last day is today is still
  usable today, so a batch it gives that day is not. A batch joined, by its id or a code the item has, keeps its own
  day.
  [ADR-032, amended](../adr/0032-production-runs.md#amendment-december-2026--a-new-batch-expires-no-later-than-its-lots-331-adr-097) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "gives the earliest day of the lots release moved, and refuses a later one, naming the lot" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses no day where a lot is dated, and allows it where none is (S27a)" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "takes, for a run made where its components sit, the first lot its close would take (S26a)" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "takes the day of an issued lot expired since, on or before it, and refuses a later one (S28a)" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "does not call a batch expired as made on its lot’s last day, and takes that day" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses today or before otherwise, with or without a dated lot" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "counts a lot with no day, and one with its day to add, for nothing" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "leaves a batch joined with its own day, by its id or its code" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "is not found from another organization" ·
  [test](../../client/src/production/record-output-dialog.test.tsx) "fills Expires with the day the run’s lots allow, saying which lot gives it, and sends it" ·
  [test](../../client/src/production/record-output-dialog.test.tsx) "says in amber before Record that a batch dated by an expired lot is expired as made" ·
  [test](../../client/src/production/record-output-dialog.test.tsx) "says the server’s refusal of a later day under Expires, focus there, once, and clears it when the day changes" ·
  [test](../../client/src/production/record-output-dialog.test.tsx) "leaves Expires empty, with no line, where the run’s lots have no day" ·
  [test](../../client/e2e/production.spec.ts) "Record output fills Expires with the day of the run’s earliest lot and refuses a later one at its field" ·
  [Help](../../client/src/help/guides/en/production.md#record-output-and-close-close) ·
  MC-515
- **Output is never capped by the plan.** A run that makes more or less
  than planned is ordinary; only the flag at close says so.
  [ADR-032](../adr/0032-production-runs.md#decision--output-is-a-repeatable-event-closing-is-explicit) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "flags output that came out far off plan" ·
  partly tested

## Closing a run

- **Closing consumes what each component actually used, and finishes
  the run for good.** Only a run in progress closes. A line left as
  planned consumes what was planned; a line of another run is refused.
  [ADR-032](../adr/0032-production-runs.md#decision--consumption-is-written-once-at-close-with-actual-quantities) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "consumes what was planned when a line is left out" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses to close twice" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses a line belonging to another run" ·
  [Help](../../client/src/help/guides/en/production.md#record-output-and-close-close)
- **Each line's actual use must be above zero.** A component the run did
  not use at all cannot be recorded as zero.
  [ADR-032](../adr/0032-production-runs.md#decision--consumption-is-written-once-at-close-with-actual-quantities) ·
  no test
- **Using more than planned is fine: the extra is moved from where the
  line's components came from, then consumed.** It continues the lots
  release issued, then the next to expire, passing over a lot expired
  since, even one release took.
  [ADR-032](../adr/0032-production-runs.md#decision--close-tops-up-from-source-when-wip-is-short) ·
  [ADR-039](../adr/0039-component-lots.md#decision--close-consumes-the-lots-the-run-was-given) ·
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--picking-never-takes-an-expired-lot-by-the-one-test-of-usable-stock-r1-r2) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "tops up from the source when consumption runs over plan" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "tops up over plan from the next lot to expire" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "tops up first from the lots picked at release" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "tops up over plan past a lot expired since release, even one the run was issued" ·
  [Help](../../client/src/help/guides/en/production.md#record-output-and-close-close) ·
  MC-504
- **Using less leaves the rest where the run is made,** for a person to
  put away by hand.
  [ADR-032](../adr/0032-production-runs.md#decision--close-tops-up-from-source-when-wip-is-short) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "leaves the remainder at the run location when consumption is under plan" ·
  [Help](../../client/src/help/guides/en/production.md#record-output-and-close-close)
- **A lot-tracked component is consumed from the lots this run was
  given,** not from whatever else shares the place, so the recall trail
  stays exact, expired since or not: that stock left its shelf at
  release. A run released before its component started tracking lots
  was given that stock with no lot, so it is given the lot that took it
  at the run's place, and closes against it at that lot's cost.
  [ADR-039](../adr/0039-component-lots.md#decision--close-consumes-the-lots-the-run-was-given) ·
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--the-cost-goes-with-the-stock-and-what-waits-still-waits) ·
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--picking-never-takes-an-expired-lot-by-the-one-test-of-usable-stock-r1-r2) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "consumes the lots the run was given, and shows them" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "closes a run released before its component started against the start lot at its place, at the lot’s cost, no other lot there taken (Q2a)" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "still consumes at close a lot the run was issued and that has expired since (A2)" ·
  MC-513
- **A line, or the output, 10% or more off plan either way is flagged,
  never refused.** Close answers with each, the run's page shows them
  once, and whoever may finish runs is told in the bell, the output
  first.
  [ADR-032](../adr/0032-production-runs.md#decision--variance-warns-it-never-blocks) ·
  [ADR-036](../adr/0036-a-notification-belongs-to-a-person-not-a-tenant.md#decision--targeting-by-permission-for-organization-events) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "records the variance without refusing a large one" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "flags output that came out far off plan" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "tells everyone who can close a run about a variance" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "says nothing when everything went to plan" ·
  MC-504
- **A run with no output recorded is said before it closes, and closed
  only on purpose.** Close says no output is recorded, that closing now
  says the run made nothing and cannot be undone, and offers Record
  output… first, Close anyway second; Enter in an amount closes nothing.
  The page's note after it says the run closed with no output recorded
  and its components' cost is a loss on the run, not a yield to check.
  [ADR-032](../adr/0032-production-runs.md#decision--variance-warns-it-never-blocks) ·
  [ADR-048](../adr/0048-cost.md#decision--a-batch-is-valued-at-close-from-what-its-run-consumed) ·
  [test](../../client/src/production/production-order-detail-page.test.tsx) "says no output is recorded before Close, and Record output… opens Record output" ·
  [test](../../client/src/production/production-order-detail-page.test.tsx) "closes a run with no output by Close anyway, and calls it a loss rather than a yield to check" ·
  [test](../../client/e2e/production.spec.ts) "Close says a run has no output recorded, and Close anyway closes it as a loss" ·
  [Help](../../client/src/help/guides/en/production.md#record-output-and-close-close) ·
  MC-R127
- **Closing values the batch at what its run consumed:** the material
  cost of our own components, its unit cost per unit made, carried to
  what already left, and to what moved to another lot before the close,
  in that lot; what left and comes back after the close, a shipment
  voided or returned, brings its part back, the run's cost reading as
  posted (#693); a run that made nothing records the cost as a loss,
  with no unit cost. Whoever may see costs sees it on the finished run.
  [ADR-048](../adr/0048-cost.md#decision--a-batch-is-valued-at-close-from-what-its-run-consumed) ·
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--the-cost-goes-with-the-stock-and-what-waits-still-waits) ·
  [test](../../server/test/costs.e2e-spec.ts) "posts a batch its material cost at close" ·
  [test](../../server/test/costs.e2e-spec.ts) "splits the cost between what is left and what already went" ·
  [test](../../server/test/costs.e2e-spec.ts) "brings back with a shipment voided after the close what the close put to issued for it: the 980 hold 1240.00 again, and the run’s cost reads as posted (#693)" ·
  [test](../../server/test/costs.e2e-spec.ts) "carries a batch’s cost at close to its output moved to another lot before it" ·
  [test](../../server/test/costs.e2e-spec.ts) "has a material cost and no unit cost when nothing was made" ·
  [test](../../client/e2e/costs.spec.ts) "shows what a batch cost, and clears a receipt waiting for one" ·
  MC-505

## Cancelling a run

- **A planned or in-progress run can be cancelled, with a reason; a
  finished or cancelled one cannot.** The reason is added to the run's
  notes and shown on its page.
  [ADR-032](../adr/0032-production-runs.md#decision--close-tops-up-from-source-when-wip-is-short) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "cancels a draft with nothing stranded" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses to cancel a completed run" ·
  partly tested
- **Two saves on one run at once go one after the other:** the second
  waits for the first and is checked against what it left, so a close or
  an output sent while the run is being cancelled is refused.
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses a close sent while a cancel on the run is under way" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses an output sent while a cancel on the run is under way" ·
  partly tested
- **Cancelling carries nothing back.** What was issued stays where the
  run is made; the answer lists the components left there, and the dialog
  warns of it for a run in progress.
  [ADR-032](../adr/0032-production-runs.md#decision--close-tops-up-from-source-when-wip-is-short) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "leaves issued material where it is and says what is stranded" ·
  [test](../../client/src/production/production-order-detail-page.test.tsx) "warns that issued material stays put when cancelling a released run" ·
  [test](../../client/src/production/production-order-detail-page.test.tsx) "does not warn about material when cancelling a plan" ·
  [Help](../../client/src/help/guides/en/production.md#if-something-is-refused-refused)

## Finding a run, and what its page shows

- **A run is Planned, In progress, Finished or Cancelled:** before
  release, after it, once closed, or stopped.
  [ADR-032](../adr/0032-production-runs.md#decision--output-is-a-repeatable-event-closing-is-explicit) ·
  no test ·
  [Help](../../client/src/help/guides/en/production.md#words-youll-meet-words) ·
  MC-1536
- **Production lists runs newest first, 25 at a time, each named by its
  item first: its name in the reader's language, its code under it.**
  Then its reference, a dash where it has none, its status, quantity,
  what it produced and who makes it, and last, headed Created, the day it
  was made: a run has no number or planned day of its own. The item stays
  in view while the table scrolls sideways.
  [ADR-092](../adr/0092-items.md#decision--a-row-the-name-first-its-stock-read-from-inventory) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "names each run’s item, and finds a run by its item’s code or name as well as by its reference" ·
  [test](../../server/test/item-names.e2e-spec.ts) "lists every operation that names an item, each reading the language or keeping the base" ·
  [test](../../client/src/production/production-orders-page.test.tsx) "heads its columns Item, Reference, Status, Quantity, Produced, Made by and Created, the row’s Open last" ·
  [test](../../client/e2e/production.spec.ts) "Plan a run lists what has a recipe first, and the Production list names the item of a run planned with no reference" ·
  [Help](../../client/src/help/guides/en/production.md#find-a-run-find) ·
  MC-516
- **It is narrowed by status, by the day made, and by a search that finds
  part of the reference, or the item's code or any of its names,** as
  every search finds an item. A list its filters leave empty names them,
  with Show all runs, which clears them and the search.
  [ADR-057](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md#decision--a-date-range-on-the-lists-that-have-a-date-people-ask-by) ·
  [ADR-056](../adr/0056-search.md#decision--what-is-searched-by-what) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "pages with a cursor and stops when there is nothing left" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "names each run’s item, and finds a run by its item’s code or name as well as by its reference" ·
  [test](../../client/src/production/production-orders-page.test.tsx) "names the filters a list left empty, and Show all runs clears them" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/production.md#find-a-run-find) ·
  MC-1536 · MC-1557 · MC-516
- **A run's page lists its components only once it is released,** each
  with what was planned and used, and the lots that went in. A component
  the maker supplied shows a dash for used.
  [ADR-039](../adr/0039-component-lots.md#consequences) ·
  [test](../../client/src/production/production-order-detail-page.test.tsx) "explains that components arrive at release, not before" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "consumes the lots the run was given, and shows them" ·
  [test](../../client/src/production/production-order-detail-page.test.tsx) "shows a dash rather than zero for a component we never held" ·
  MC-502 · MC-1537

## Who may do what, and what History keeps

- **Each step takes its own permission: See production runs; Plan a run,
  which also changes a planned one; Release a run, or cancel one; and
  Record output and consume components, which also closes.** Overriding a
  licence takes a fifth. The Owner holds all five; an Admin, and the
  Production template, the four without the override; a Viewer only sees;
  and anyone holds those their roles grant. A screen offers only the steps
  its reader may take. Another organization's runs are never found.
  [ADR-080](../adr/0080-job-roles.md#decision--roles-an-organization-makes-from-a-template-or-a-copy) ·
  [ADR-050](../adr/0050-licence-status-at-release.md#decision--an-override-is-a-permission-a-reason-and-a-record) ·
  [ADR-003](../adr/0003-multi-tenancy.md#decision) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "is planning’s to ask" ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "is refused to someone without production.override_licence" ·
  [test](../../client/src/production/production-order-detail-page.test.tsx) "hides every action from someone who can only look" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "does not find another organization run" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "does not act on another organization run" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/production.md#release-a-run-release)
- **An item, a place or a partner of another organization is refused as
  unknown,** on a new run, a change or a release's sources, and nothing is
  written; a recipe never reads another organization's items.
  [ADR-003](../adr/0003-multi-tenancy.md#decision) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses another organization’s partner, location and variant on a new run, and writes nothing" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses another organization’s partner and location on a run’s change, and leaves it as it was" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses another organization’s location as a release’s source, its own or a line’s, and writes nothing" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "never reads or issues another organization’s item through a recipe’s line"
- **History keeps who planned, changed, released, recorded output for,
  closed and cancelled a run, and when, with no values; an overridden
  release records the licence's state and that it was overridden. Never a
  reason or a note,** which stay on the run.
  [ADR-018](../adr/0018-audit-log.md#decision--never-record-the-request-body) ·
  [ADR-050, amended](../adr/0050-licence-status-at-release.md#amendment--settled-while-building) ·
  [test](../../server/test/licence-at-release.e2e-spec.ts) "is in the audit log as a fact, without the reason" ·
  partly tested
