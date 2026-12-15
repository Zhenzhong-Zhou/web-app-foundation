---
status: accepted
date: 2026-12-02
areas: [orders, stock, documents]
amends: [ADR-032, ADR-039, ADR-041, ADR-052, ADR-054, ADR-071]
amended-by: [ADR-098, ADR-099]
---

# ADR-097 — Expired lots and the pick list: picking never takes an expired lot, Ship takes from a whole site, and a list goes to the shelf (amends ADR-032, ADR-039, ADR-041, ADR-052, ADR-054, ADR-071)

## Context

On 30 November 2026 a sale shipped 6 units from a lot that had expired
35 days before, beside 44 from a lot still good, and nothing warned or
refused (#333). The cause is one query: `lotCandidates` in
`server/src/modules/stock/lot-allocation.ts` orders a code's lots by
their expiry, soonest first, and never compares a lot's day with today,
so an expired lot is the first one taken. The counts, Reorder and Free
already leave expired stock out, by the one rule in
`server/src/modules/stock/usable-stock.ts` (ADR-085, ADR-093); picking
does not read it. The same query serves a sale's Ship and its preview, a
run's release and its preview, a top-up, and a run's close.

Three more faults sit on the same screen. Ship takes every line from one
exact place (`fromLocationId`, one leaf), so an order whose goods sit on
two shelves needs two shipments or a transfer first. Ship from lists
every place by name alone, fills the quantity still outstanding though
less may be taken, and refuses only after Ship is pressed (#156). And
nothing can be printed and carried to the shelf, so a picking mistake is
found by the customer (#670).

The December plan (1 and 2 December 2026) builds these as one branch,
`adr-097-expired-lots-pick-list`, the first of the month's five. It is
the widest of them, so its requirements are in two groups: what the
branch is not done without, and what may drop (below).

### Requirements, as confirmed

The maintainer confirmed these on 2 December 2026, before drafting, with
the assumptions and what is not included, answered the questions 1a to
8a, and confirmed the canvas row "订单 第三版 · Orders v3" with its four
assumptions (D6a). Each rule was checked against what production
warehouse systems do: first expired first out with expired stock
blocked, a minimum remaining shelf life per customer, and a second
person checking a pick. A step is the brief's.

| R | What | Done when | Step |
| --- | --- | --- | --- |
| R1 | Automatic picking never takes an expired lot: a sale's Ship and its preview, a run's release and its preview, and a top-up | A server test of the 30 November case, 6 expired beside 60 good and 50 asked, takes all 50 from the good lot; with too little left, the refusal says how many are expired | 5 |
| R2 | "Expired" is the usable-stock test, written once: a lot's day is before the organization's today; a lot with no day, or with its expiry still to add, is not expired | Picking reads the same SQL piece as usable stock; one test holds the two equal on the day itself, the day before and the day after | 5 |
| R3 | Both dialogs say it: in Ship's and Release's lot tables an expired lot reads "Expired N days ago" and takes no quantity, and the line under the table says what to do; a shortfall says how many are expired; the automatic pick's line no longer reads "(expires …)" for a day already past | A browser test on each dialog; the catalogues' check in three languages | 5, 8, 9 |
| R4 | Ship takes from a whole site, or any place with places inside it: each lot leaves its own shelf, and each movement records that shelf; the shipment keeps the place chosen | A shipment across three shelves writes three movements, read with their shelves on Movements, the lot's trace and the order's Shipments tab; its void puts each lot back on its own shelf; the packing slip's Shipped from is the site | 6, 8 |
| R5 | Ship from offers only places that hold what this order still has to ship, each by its path and with how much the order may take there, the one that ships the most first and chosen already; the quantity is filled with what can ship, with the reason beside it; a shortfall is said before Ship (#156) | A browser test on the demo sale of 500: the dialog fills 338 and says 162 is held for other orders and 38 have expired; nothing is refused after Ship | 7, 8 |
| R6 | A pick list as a PDF from a confirmed sale with something still to ship: the order, the customer, the place picked from, which print it is and when, the picking note, a line for each lot on each shelf in shelf order with the item's code and name, the lot, its expiry and the quantity with its unit, a blank for the quantity picked, a box to tick, a blank for another lot taken, the rule that chose the lots, Picked by and Checked by | A PDF test of each field; the button on the order's page and in Ship, for whoever may ship; the list is never among the customer's documents | 10, 11 |
| R7 | A picking note on the order, internal: at the top of the pick list and in Ship; never on the packing slip, the invoice or the pro forma | A field on the order's form and page; a test that no customer document prints it | 10, 11 |
| R8 | Ship starts from the lots of the latest print; where the shelf has changed since, it names the lot and the gap and asks for Choose lots, and never swaps a lot silently | A browser test: print, move 10 units away, open Ship; the amber line names the lot and 10, and Ship is refused until the line is settled | 10, 11 |
| R9 | Every place the change shows: the order's Shipments tab, Movements, a lot's trace, the Activity log (a list printed, a shipment's shelves), the orders' and Movements' exports, Help's Orders and Production guides, the rules files and the manual checks | The inventory step lists each reader of a shipment's place and each caller of the picking rule; each has its test or its manual check | 4, 13 |
| R10 | The seeds and the timing: the demo gains a confirmed sale across three shelves with an expired lot beside a good one; the volume seed gains pick lists; Ship's preview and Ship are timed at large beside two controls | `npm run seed:demo` and `npm run seed:volume` pass; the plan check and the budgets pass | 12 |
| R11 | The docs: this ADR and its three amendments, the handoff with December's plan, and the lessons of 1 and 2 December | The docs' verify passes; the index lists ADR-097 | 1, 2 |
| R12 | The riders that must ride: Ship's quantities as the page writes them (#160's Ship half); the organization's time zone required by the document text (#278); one lot table for Ship and Release (#282's pick table); round 1's time limit on the weekly Performance run raised, with its reason (#751's first half) | Each named in the pull request with the commit that did it | 8, 9, 10, 14 |
| R13 | What may drop, in this order, each a step of its own: #698; a customer's minimum shelf life (2a); #696; the orders rules file (#652); Record output's two expiry rules (#331, #442's first point; 7a); a value printed once on a two-language document (#747; 6a) | Each is built whole or left whole; one left is marked deferred in the as-built, with its issue | 15 to 20 |

Assumptions, confirmed with them:

- **A1.** The printed day is the last usable day (ADR-052), so a lot
  expiring today still ships today.
- **A2.** A run's close still consumes the lots the run was issued,
  expired or not (ADR-039): the stock has already left the shelf.
- **A3.** Samples, moves and adjustments on Inventory still take any lot
  by hand. That is how expired stock is written off.
- **A4.** From a site, only places marked available are drawn on
  (ADR-042). An exact place can still be chosen, and then stock comes
  from there alone, as today.
- **A5.** One lot on several shelves, and stock with no lot, is taken in
  path order, which is the order of the walk and of the list.
- **A6.** Whoever may ship may print the list (`orders.ship`), and a
  role that may not see places gets no shelf column on it.
- **A7.** The API only gains fields, so the revision stays 7.
- **A8.** A lot under a customer's minimum can still be chosen by hand,
  with one amber line, since a customer sometimes agrees to it.

Not included:

- **N1.** Picked and Packed as stages (#670's second part).
- **N2.** A hold on a lot for one customer (ADR-045, Deferred).
- **N3.** A lot asked for on an order line (3a): without a hold it is a
  note, which the picking note carries.
- **N4.** A run's release from a whole site (#667).
- **N5.** Several orders picked in one walk, scanning, and lot labels
  (#441).
- **N6.** A setting to choose between oldest first and earliest expiry
  first: the one rule gives both (decided on 23 November 2026, on #670).

### Checked before drafting

Read: the two files `scripts/adr-check.mjs` wrote in
`tmp/adr-097-expired-lots-pick-list/`, the first for the areas orders,
stock, documents and locations (94 open issues, 63 with their text and
comments), the second for production-orders and partners, which R1 and
the answer 2a brought in (21 open issues, 13 with their text); the
Deferred lines of those areas' ADRs; ADR-051's Watch; and Open
decisions. Both files were searched for this branch, #333, #670 and
this ADR as a trigger.

- **Fired, and taken here:**
  - **#333,** with ADR-093's Deferred line "Which lot a shipment
    takes", ADR-094's "among lots with no date" and the line ADR-045's
    amendment left: decided here (R1 to R3).
  - **#670's first part,** fired on 23 November 2026: R6 to R8.
  - **#156,** `fix-now`: R5, with the limit its comment of 23 November
    names, a whole site as the source (R4).
  - **#160's Ship half,** "built when Receive and Ship are next
    changed": R12.
  - **#278,** "the next new document": R12.
  - **#631's lines** for one rule of usable stock in lot allocation, a
    place written as its path in Ship's list, and the lot link in the
    pick tables, with **#282's** one pick table for Ship and Release:
    R2, R5 and R12.
  - **ADR-041's and ADR-052's Deferred line** on a minimum remaining
    shelf life per customer: taken as a step that may drop (2a).
  - **#652,** its trigger met five times already, and **#698, #696,
    #747, #331 and #442's first point:** steps that may drop (R13).
  - **#751's first half,** the weekly run judging again: R12.
- **Not fired, and left:**
  - **#667,** a run's release from a whole site: production's next
    branch, which reuses the piece R4 writes in the stock module.
  - **#671:** left for the branch after this one, returns to a
    supplier, which works on the same screens (#262 shares its area).
  - **#674,** a feature of its own size, and **#409, #668, #441, #157
    and #262,** each `later`.
  - **#161,** `fix-now`: the packing slip's file name, item names and
    Ship to stay its own. Its point on a two-language slip's date is
    settled by #747's step, where that step is built.
  - **ADR-094's Deferred line** on a past expiry at receipt asking for
    a reason (#442): its trigger, this batch, has fired, and it stays
    deferred, since 7a takes Record output alone. Its trigger becomes
    the first receipt of stock already past its day that someone
    questions.
  - **#426, #307, #164, #261, #581, #714, #649 and #296,** the two new
    areas' `when-touched` issues: none names a line this branch
    writes.
  - **Open decisions' "Reservation", "Shortfall warning at release"
    and "What a site is for":** a site as a source asks nothing of a
    site's purpose, and the other two wait for their own triggers.
    "Counting a shelf" fires with the count sheet, December's fifth
    branch.
- **Found while checking:**
  - A void already puts each lot back where its movement left
    (`shipment-voids.service.ts`), so R4 changes nothing there.
  - The packing slip prints the shipment's note, so the picking note is
    a field of its own (R7).
  - Orders has no rules file; `docs/rules/stock.md` holds every rule an
    order's Ship follows today.
  - Round 1 of the weekly Performance run is cut off at 90 minutes
    (`.github/workflows/perf.yml`), which is #751.

## Decision — picking never takes an expired lot, by the one test of usable stock (R1, R2)

`lotCandidates` leaves out a lot whose day is before the organization's
today (ADR-072), by the same SQL piece `usable-stock.ts` holds, moved to
where both read it. A lot with no day never expires, and a lot whose
expiry is still to add stays pickable and is marked amber, as ADR-094's
5a left it. The order among the lots that remain is unchanged: earliest
expiry first, then oldest first (ADR-039).

The filter applies to a sale's Ship and its preview, a run's release and
its preview, and a top-up. It does not apply to a run's close, which
consumes what the run was issued (A2): that stock left its shelf at
release, and refusing to record its use would not put it back.

Where too little is left, the refusal says how much of the gap is
expired stock: "Only 44 of Calm 90ct bottle can ship: 6 here have
expired." It joins the refusal `assertTakeable` already makes when
another order's hold would need expired stock (ADR-045's amendment).

## Decision — not by hand either, on a shipment or a release (1a)

A lot chosen by hand for a shipment or a release is refused when it has
expired, by the server as well as the dialog. The lot stays in the
dialog's table so it is seen, takes no quantity, and the line under the
table says what to do: write it off with Adjust, or send it back to its
supplier once that exists. Production systems block an expired batch
from delivery picking, and lifting the block is a manager's act, not
the picker's. Inventory's own actions are unchanged (A3).

## Decision — a site as the source: each lot from its own shelf (R4)

Ship's From takes any place: an exact one, as today, or one with places
inside it, a site or a zone. For the second, the candidates are the
lots at every place inside it that is marked available (A4), in the one
order above, and where a lot sits on two shelves, in path order (A5).
Each movement records the shelf it left, so Movements, a lot's trace
and a void read as they do today. The shipment keeps the place that was
chosen, and the packing slip's Shipped from is that site, as #686 made
it. Stock still sits only at exact places (ADR-024, unchanged).

The piece that walks a place's leaves lives in the stock module, beside
the picking rule, so a run's release can use it later (#667).

## Decision — Ship from lists what holds the goods, and the quantity is what can ship (R5, #156)

One read answers the dialog before anything is chosen: for the lines
still to ship, each place that holds some of them, by its path, with
how much this order may take there, and for each line what can ship now
and why the rest cannot (held for other orders, expired, not there).
The place that ships the most comes first and is chosen already; a
place that holds none of it is not offered. The quantity is filled with
what can ship, written as the page writes quantities (#160). Each
sentence says the next step, and with nothing able to ship, Ship is off
with a link to the item.

## Decision — the pick list: a seventh document, internal, in one language (R6, 5a)

The pick list is drawn by the documents' own renderer (ADR-071) and is
not a customer's document: it follows neither the organization's
document languages nor the customer's, prints in the language of
whoever prints it, with item names in that language or else the item's
own, and is never listed with an order's invoices and slips. Each print
says which print it is, when, and which print it replaces, so two
papers on the floor can be told apart. Its lines are one lot on one
shelf, in shelf order; it holds only what can be picked now and says at
its top what cannot.

## Decision — the latest print is stored, and Ship follows it (R8, 4a)

A print is a row with its lines (the place, the lot, the shelf and the
quantity), numbered within its order; every print is kept, and Ship
reads the latest. Where a line's lot no longer holds its quantity on
its shelf, Ship names the lot and the gap and asks for Choose lots or a
new print. The list is not a hold: another order may take its lots,
which is exactly what the amber line then says. The lot recorded on a
shipment is so the lot that left, which a recall depends on.

## Decision — a picking note on the order (R7)

One text field on a sale, for the organization's own people: printed at
the top of the pick list and shown in Ship. It is free text, so it
stays out of the audit payload (ADR-018), and no customer document
reads it.

## Decision — what may drop, and when (R13, D4a)

The steps of R13 are built after everything else and before the
reviews, in the order given. Any not reached when the branch's last
planned day comes, 6 December 2026, is left whole, and the as-built
marks it deferred with its issue. Three of them amend an ADR, and each
amendment is written in the step that builds it, not before: a
customer's minimum shelf life (ADR-052), a value printed once on a
two-language document (ADR-054), and Record output's expiry rules
(ADR-032).

## Decision — how it behaves

Its boards are the canvas's row "订单 第三版 · Orders v3": Ship from a
whole site, expired lots, the pick list as confirmed, and the flow with
each screen's five states. The pick list's first drawing, "Orders v1",
stays as its history.

| Where | You do | What happens | You land | Back |
| --- | --- | --- | --- | --- |
| A sale's page | Press Pick list | The list is made and stored; its PDF opens in a new tab; the page gains a line saying when it was printed and which print | The PDF | Close the tab: the page as it was |
| A sale's page | Press Ship | The dialog opens with From chosen, quantities that can ship, and lots as on the latest print, or proposed afresh with none | The dialog, focus on Ship from | Cancel or Escape: the page, focus on Ship |
| Ship | Change Ship from | Figures and lots are read again; one line says what changed | The same dialog | — |
| Ship | Press Choose lots | That line's lot table opens; an expired lot takes no quantity | The table, focus on its first quantity | Use these lots or Cancel: the dialog, focus on Choose lots |
| Ship | Press Ship | One shipment; the message says how many lines left from how many shelves | The Shipments tab, focus on the new shipment | The browser's Back: Orders |
| Ship | Press Ship after the shelf changed | Refused, nothing moved; the amber line names the lot and the gap | The same dialog, focus on that line's Choose lots | — |
| The order's form | Type a picking note | Saved with the order | The order's page | The browser's Back |
| Release this run | Open Choose lots | An expired lot takes no quantity, and the line under the table says why | The same dialog | As today |

Each row is a browser test. The five states of the Ship dialog and of
the Pick list button are drawn on the fourth board, only where they
differ from the design language's States section.

## Considered and not done

- **An expired lot by hand, with a typed reason and a permission of its
  own (1b).** More flexible, and more to build and to explain; the
  write-off already has its door.
- **A list that is only printed (4b).** Ship would propose afresh and
  could differ from the paper without a word.
- **A list in the organization's two document languages (5b).** It is
  read at a shelf by one person, not by a customer.
- **A lot on the order line (3b).** With no hold behind it, it promises
  what the shelf may not keep.
- **Refusing an expired lot on Inventory's own actions.** They are how
  such stock leaves.

## Deferred — each with what brings it in

- **An override for an expired lot, with a reason and a permission.**
  Trigger: an organization that sells goods past a best-before day, or
  the first refusal someone has good cause to lift.
- **Picked and Packed as stages (#670).** Trigger: the person who picks
  is not the person who records Ship, several orders are picked in one
  walk, or a customer reports a picking error.
- **A lot asked for on a line, and a hold on it.** Trigger: the first
  customer who asks, with ADR-045's hold on a specific lot.
- **A run's release from a whole site (#667).** Trigger: production's
  next branch.
- **A past expiry at receipt asking for a reason (#442).** Trigger: the
  first receipt of stock already past its day that someone questions.
- **A shelf life per product, and a batch code that is another run's
  number (#442).** Trigger: the next change to Record output after this
  branch.

## Consequences

- **Lot allocation and usable stock read one test,** so a change to
  what "expired" means is made once.
- **Two migrations,** the picking note on orders and the pick lists
  with their lines, and a third where the minimum shelf life is built.
  None changes what the counts' rule reads, so the kept facts' version
  stays. Both new tables carry the organization, so they are in its
  export.
- **`npm run api` adds fields** to Ship's preview and request, and the
  new reads; the revision stays 7.
- **Printing a list is a write,** audited, its lines out of the
  payload.
- **Orders gains its rules file** where that step is built (#652);
  until then `docs/rules/stock.md` takes each new rule.
- **The seeds grow:** the demo sale across three shelves, and pick
  lists at volume. Ship's preview and Ship are timed at large beside
  two controls, on a quiet Mac.
- **The reviews walk the journeys that ship and release,** named in the
  brief from the walkthrough skill's list.
- **The build order,** each a commit or a few, the brief's steps: (1)
  this ADR, the three amendments and the handoff; (2) the lessons; (3)
  the dependencies; (4) the inventory of every reader of a shipment's
  place and every caller of the picking rule; (5) the one test, picking
  without expired lots, the refusals; (6) a site as the source, with
  `npm run api`; (7) Ship from's read; (8) the Ship dialog; (9)
  Release's lot table, the one pick table; (10) the picking note, the
  stored list and its PDF, with the migrations; (11) the Pick list
  button, the printed line and Ship following the list; (12) the seeds
  and the timed step; (13) Help, the stock rules file and the manual
  checks; (14) the weekly run's limit; (15) to (20) what may drop, in
  R13's order; (21) the dependencies again; (22) the reviews; (23)
  every browser and the pull request; (24) the as-built.

## Amendment (December 2026) — as built (#801)

The branch, `adr-097-expired-lots-pick-list`, built on 2 and 3 December
2026 (Vancouver) by its brief, versions 1 to 16, in the ignored
`tmp/adr-097-expired-lots-pick-list/`, from `main` at f906c9d0: 64
commits at its last push (77c42c57), `main` brought in twice, the last
at bcd2ec06 (4f72d1a8), then this as-built, pull request #801. Three
requirements were added while it was built, R14 to R16, each with its
decision below, and no step that might drop was dropped. Where building
settled or changed the decisions above:

### The requirements, each marked

| R | Now |
| --- | --- |
| R1 | Met (49635bee): the 30 November case takes all 50 from the good lot, on Ship and its preview, a release and its preview, and a top-up. A run made where its components sit never takes an expired lot at its close either (S1a, below) |
| R2 | Met (49635bee, ed3be861, 93e84d50): one SQL piece, `notExpired`, read by picking and by usable stock and held equal on the day itself, the day before and the day after. Two older comparisons stay written by hand: `usableLotsOf` in `server/src/modules/stock/code-lines.ts`, and Inventory's Expired filter |
| R3 | Met, and more (49635bee, dd65032e, 9280baca, 47e916ae, fa8d1520, 43bbd2c5): one lot table, `LotPickTable`, for Ship and Release. Release's shortfall says how much has expired (S16), and Ship's warning names the expired lot. What to do reads "write it off with Correct the count", Inventory's own action; "send it back to its supplier" waits for the branch that builds that (review 46) |
| R4 | Met (ec532d59): each lot from its own shelf, in path order, the shipment keeping the place chosen; a lot picked by hand may name its shelf (S3), and the Shipments tab shows each lot's shelf (S6). A site with no place inside it marked available is refused, 409 |
| R5 | Changed (aae6c37d, dd65032e, aec22919, 12ae6f5b, fa8d1520): the read is `GET /v1/orders/:id/shipments/places`. Its figures are what can ship, what is held for other orders and what is not there, adding up to what is still to ship, with what has expired beside them. Where Ship follows a print the quantity is the print's, not what can ship (S17a, below). Ship is off while nothing can ship, unless a lot is chosen by hand |
| R6 | Met, drawn another way (28283f09, 24fd2a82, 64d4769c, 77c42c57): each pick line reads its shelf, then the item's code and name on a line of their own, then the lot, its expiry, the quantity and the blanks, and never splits across two pages. A code of up to 20 characters prints whole; a longer one wraps inside the page. Every page names its order, its print and its page of pages. Printing needs `orders.ship` and `locations.view`, which shipping already brings (S13a) |
| R7 | Met (28283f09, 24fd2a82), migration 0089: on the pick list and in Ship, on no customer's document. A duplicate copies it |
| R8 | Changed (28283f09, 24fd2a82, aec22919, c2a72061, 12c2e639, 584907b2): how Ship follows the print is under Decided while it was built. Its refusal is one code, `pick_list_changed`, naming the line |
| R9 | Met (7fed95fc, and each step's own commit): every reader the inventory listed has a test or a manual check, MC-615 to MC-623 among the new ones. An authorized return's Send back to, from a site, rests on MC-2508 and the packing slip's test, with none of its own |
| R10 | Changed (7d084940, f0988693, c191568d): the demo sale, SO-DEMO-2, sits on two places of Main, not three shelves, with an expired batch beside it, its picking note and Print 1; a third shelf would have changed the board's figures, 338, 162 and 38. The volume seed prints a list for every second sale still to ship, a fifth of them twice. Timed below |
| R11 | Met (8793d930, 85712d69, bb7156d9, this as-built): six ADRs amended, not three, ADR-032, ADR-052 and ADR-054 by the steps that built their rules |
| R12 | Met: #160's Ship half (dd65032e), #278 (28283f09), #282's pick table (9280baca) and #751's first half (04bc80e3) |
| R13 | Met, all six built whole: #698 (25021292), a customer's minimum shelf life (bb06e15a, migration 0091), #696 (3812c3ae), the orders rules file (b58335e4, #652), Record output's two expiry rules (fb821e0a, 9fbb8e27; #331, #442's first point) and a value printed once (35f165af, #747). #783 rode with them (e85f50fc, S24a) |
| R14 | Added, met (bed61a5a): Ship needs a pick list, an organization's choice. Its decision is below |
| R15 | Added, met (8f8119a1, c2a72061, a534a455, c59deca6): a shipment keeps the list it followed, and says what differed and why. Its decision is below |
| R16 | Added, met (cd0a448e, 305dd47a): the names signed on the list, and a second person's check as the organization's choice. Its decision is below |

### Decision — Ship needs a pick list, a choice for each organization (R14, S30b)

As first built a list was offered and never needed, so anyone could
ship without one. Production systems let each warehouse choose whether
a pick comes before a shipment, so it is a switch for each
organization, off by default: `organizations.ship_needs_pick_list`
(migration 0092), on Organization, Stock, Shipping, saved by `PATCH
/v1/organization`, held by `organizations.update`, and each change
recorded.

- **While it is on, Ship refuses a line the latest list does not
  cover.** The list that counts is the order's latest print, where it
  was made from the place chosen, which is the print Ship follows (R8):
  an earlier print from that place covers nothing once a later one was
  made elsewhere. Stock with no lot is covered as a lot is.
- **One code, `pick_list_needed`,** for no list from here and for a
  line the list does not cover, naming the first line refused.
- **Fewer than the list stays allowed,** by choosing lots, with a
  reason (R15). A line a standing shipment has carried since the print
  needs a new list.
- **No dead end:** where a list is missing, Print pick list is the
  dialog's main button and takes the focus. It stays under Ship from,
  where it was, and is not moved beside Ship as the board draws it.

### Decision — a shipment keeps the list it followed, and says what differed and why (R15, S31a)

A print is stored and never edited, and Movements says who changed a
shelf, but nothing set a shipment beside the list it followed. A
shipment now keeps that list and a reason, `shipments.pick_list_id` and
`differs_reason` (migration 0093), both written once, at Ship.

- **The Shipments tab says "As Print 1" or "Differs from Print 1",**
  each a link to the stored list, and where it differs names each
  difference, who shipped and when, and why.
- **What differs is worked out on each read, never stored,** by the
  lot's and the place's ids, so a code corrected later or a shelf
  renamed changes nothing; it is shown by today's code and name. It
  judges the lines a shipment ships: a line left out is no difference
  of that shipment. A line a standing shipment carried since the print
  is not compared with its printed rows, and a voided shipment carried
  nothing (review 38).
- **The reason is asked only where the shipment differs,** up to 500
  characters, and must be given while R14's switch is on:
  `pick_list_reason_needed`. It is free text, so it stays out of the
  Activity log, as the picking note does. The dialog shows its field by
  three signs, lots chosen by hand, a quantity that is not the print's
  and a shelf changed since the print, and always after the server's
  refusal, since the preview is never sent the lots chosen by hand.
- **The Activity log names the list by its reference, with no link:**
  a new kind of link is a breaking change by the API's own check. The
  same entry counts the lots that left with fewer days than the
  customer's minimum, a count and never a code (S37a).
- **Who sees it:** whoever may ship and see places, as the order's
  lists. Who shipped is sent only where a list or a name is shown
  (review 37, ADR-063).

### Decision — the names signed on the list, and a check by a second person (R16, S32a, S33a)

The signatures were on paper only, and a lost paper took them with it.
Where a shipment follows a list, Ship takes two typed names, Picked by
and Checked by, each up to 100 characters, kept on the shipment
(`shipments.picked_by` and `checked_by`, migration 0094) and shown on
the Shipments tab. They are typed and not chosen from the members,
since a picker may have no account, and none is filled in beforehand:
a button, Use my name, gives the person's own.

A second switch, "A second person checks each shipment"
(`organizations.ship_needs_second_check`), off by default, is offered
only while "Ship needs a pick list" is on; turned on alone it is
refused, 400. Production systems leave verification to a setting too.

| Switches | Picked by | Checked by |
| --- | --- | --- |
| Both off, the default | may be empty | may be empty |
| Only "Ship needs a pick list" on | needed | may be empty |
| Both on | needed | needed, a different name |

- **Three codes:** `picked_by_needed`, `checked_by_needed` and
  `checked_by_same_person`. The names are checked before anything
  moves, the reason after, so a Ship that lacks both is refused at
  Picked by first.
- **A name is corrected in Edit shipment details,** and the Activity
  log keeps the name before and after. The names are in the audit
  payload on purpose: a value that can be changed needs its first entry
  kept. ADR-018's amendment of the same month says so.
- **The tab says who shipped and when, once,** and never "entered by":
  for a name first given in a later correction, the Activity log says
  who gave it (review 36).
- **The signed paper is the original and is kept,** as Help says; the
  typed names are its copy.
- **A third name, Packed by, is not built:** the paper has two
  signature lines, and packing is the Packed stage of #670.

### Decision — the carrier and tracking number of a shipment can be corrected (S15a)

Ship took both as optional and nothing changed them afterwards, though
a tracking number often comes after the goods are packed. They stay
optional at Ship, and a shipment that is not voided gains Edit shipment
details: `PATCH /v1/orders/:id/shipments/:shipmentId`, held by
`orders.ship`, each value up to 100 characters, an empty one clearing
it (50e74fd8, e6a0e252). It is offered at any order status and on an
invoiced shipment, since no invoice prints either value. The Activity
log keeps both values of each field, as it keeps an order's reference,
and a save that changes nothing writes no entry. ADR-041's "immutable
apart from a void" is amended there; a shipment still has no
`updated_at`, the log keeping when.

### Decided while it was built

- **A run made where its components sit never takes an expired lot at
  its close (S1a).** Its release moves nothing, so its close is the
  first pick from the shelf, and the release's preview says the
  shortfall before production starts. A close of lots the run was
  issued is left alone. This corrects A2 and the first decision.
- **Whoever may ship sees places (S13a, replacing S9a).** `orders.ship`
  already needs `locations.view` (ADR-080), so no role ships without
  seeing places, and a pick list is never printed without its shelves.
  A6 loses its last clause.
- **Which places Ship from shows (S14):** every exact place the read
  gives; a place with places inside only where it ships more than any
  one exact place inside it; and of nested places that ship the same,
  the highest alone. The read still gives them all, and the print's own
  place stays offered so Ship can follow the print.
- **How Ship follows the print (R8):** only from the print's own
  place. A line sent without lots ships the print's quantity exactly.
  A line a standing shipment has carried since the print is picked
  afresh. Stock with no lot is printed with its shelves and still taken
  shelf by shelf. A printed lot that has expired since is refused, and
  one that became short of the customer's days since still ships, with
  one amber line (A8).
- **Ship is filled from the print (S17a, S20a).** Step 11 filled what
  can ship, so stock received after a print was refused after Ship,
  against R5. Where a print is followed the quantity is the print's;
  more that can ship now is said before Ship, with printing a new list
  named first. Ship from's read gives the print's total and how much
  more can ship. The interaction table's second row reads "the print's
  quantities, or what can ship with none".
- **Another quantity than the print's asks for its lots (review 3,
  changing S17a).** The line reads "Choose lots for 200." where the
  printed lots were, and Choose lots opens with the lots the plan takes
  for that quantity, not with the printed ones.
- **A customer's minimum shelf life reaches Ship from's read too**
  (step 16), or Ship would fill a quantity the pick then refuses. The
  pick list reads the customer's days as they are when it is opened.
  Only Edit a partner has the field; Create and the partners' CSV have
  none.
- **Record output's amber line waits for the day to pass (review 35).**
  A lot's printed day is its last usable day (A1), so a batch dated by
  a lot expiring today is not "expired as it is made" until tomorrow.
- **#698 without an API change:** `status=open` and `status=fulfilled`
  return other rows than before, and no field changed. Written as a
  boolean the filter keeps its plan; as an equality it sorted every
  confirmed order, 280 ms at large.
- **On a two-language document (#747, S21a, S22a)** the labels beyond
  the board follow the same rule; the void banners and the two "quote
  this number" sentences stay one sentence a language, as ADR-054's
  amendment records.
- **A long item code on the pick list (77c42c57):** found in the pull
  request's own picture, where "FOCUS-60CT" broke inside the word. No
  column width holds 20 bold characters beside the other columns, so
  the code and the name took a line of their own.

### Where the build differs in small things

- The server's refusals name an item by its code, as those beside them
  do, where the board names it by its name.
- The place holding only expired stock is still offered, last, so the
  dialog can say why nothing ships from it.
- "Ships the most" sums each line's share, so 500 grams never outweigh
  6 boxes; ties go in path order, and path order sorts names as text,
  "Shelf 10" before "Shelf 2".
- The reasons in Ship's warning are separate sentences, each count with
  the verb that agrees with it, and the client never subtracts.
- "Use earliest expiry" stays beside Choose lots, and reads "Use the
  lots as printed" where a print is followed.
- A blank tab opens when Pick list is pressed and shows the PDF once
  the list is made; with a pop-up blocker the print is still made, and
  the printed line opens it again.
- What cannot be picked is stored as lines of the print with no shelf
  and no lot.
- Production's list shows an item's name over its code, and a run's
  code as a reference: the shared name-and-code cell needs the item's
  type and cover, which a run's list entry does not carry (review 49).
- Plan a run's groups read "With a recipe" and "No recipe yet", and
  Production's date filter reads Created, as its column does.
- `ProductionRun` is no longer a named schema of the API document; the
  responses only gain fields.
- The message after Ship counts order lines and shelves from Ship's own
  answer (review 39), and reads "Shipped" alone with none.
- The refusal that says what other orders hold is shared with Move
  stock and with confirming an order, so its readable figures changed
  there too (review 5).
- One figure is written in two forms, in SQL for Ship from's read and
  as a sum for the refusal; a test holds them equal, 338 shipping and
  339 refused.
- Stock issued to a run released at a place is left out of usable
  stock and still taken by Ship's pick, as before the branch.
- Three rules files for the code are full, at 3,000 characters:
  `.claude/rules/stock.md` has no line for the walk of a site.
- The dependency steps took what `npm outdated` lists and what each
  owns (834aef1b, 2ee2c7a4); `docs/conventions.md` still says "then
  `npm update`", and the indirect packages wait for #770.
- The French and the Chinese of the new screens, the guides and the
  pick list were written with no reviewer, and wait for the fluent
  review (MC-1405).

### The API, the data and the timing

- **No breaking change; the revision stays 7.** New routes: Ship
  from's places, the pick lists and their PDF, and Edit shipment
  details' PATCH. Seven error codes, each for a refusal whose screen
  offers a way out: `pick_list_changed`, `pick_list_needed`,
  `pick_list_reason_needed`, `picked_by_needed`, `checked_by_needed`,
  `checked_by_same_person` and `output_expiry_refused`.
- **Six migrations, each adding only,** where the Consequences foresaw
  three: 0089 the picking note, 0090 the pick lists, 0091 a customer's
  minimum days left, 0092 Ship needs a pick list, 0093 a shipment's
  list and reason, 0094 the two names and the second switch. None
  changes what the counts' rule reads.
- **Timed at large on 3 December,** 10 connections, beside two
  controls that read as they did the night before (11 ms and 67 ms):

  | Read or write | p95 | Budget |
  | --- | --- | --- |
  | Ship of 5 lines from the whole site | 157 ms | 500 ms |
  | The Shipments tab of that sale, 35 shipments | 23 ms | 300 ms |
  | Ship from's places, with no print and with one | 24 and 35 ms | 300 ms |
  | Ship's preview, with no print and with one | 42 and 61 ms | 300 ms |
  | A print, from the whole site | 71 ms | 500 ms |

- **The plan check at large:** Ship on the largest sale, 6 lines, 81
  statements and 14.6 ms in all; the Shipments tab 5 statements; no
  sequential scan of a large table. Ship's count of reads grows with
  its lines, their lots and the depth of the places, which #799 keeps.
- **The weekly Performance run's round 1 has 150 minutes at small**
  (04bc80e3), a guess, the run of 30 November having been cut off at
  90; ADR-051's "about 60 minutes" is a dated record. The run on `main`
  after the merge says whether it judges again.

### The reviews

Five reviews, 59 findings, none a must: 31 mended, 5 of them in part,
in 30 commits (9fbb8e27 to c191568d); 19 filed as the 12 issues #788
to #799; 8 left, each with its reason in the pull request; one by
hand, the weekly Performance run watched after the merge. The worst three
were Record output's amber line a day early (35), one print's rows
counted against two shipments (38) and Ship's refusals out of sight of
its button (1). The panel walked `ship`, as the warehouse worker and as
customer service, and `make`, as the first-week buyer who reads Chinese
and as the operations lead: every task was finished at every size, with
no blocker. Its majors in Production were older than the branch and
are filed, #788 and #792 as `fix-now`.

- **Left, one figure for what is held:** Ship's warning says what
  other orders hold of this line at this place, and the shared refusal
  what they hold across the organization. One figure means changing one
  of the two; with Ship off while nothing can ship, the two no longer
  meet.
- **The full verify first ran at the end,** so a browser test #698 had
  broken at step 15 stayed hidden until then (54d48dd2). It passed
  whole at 54d48dd2; `help.spec.ts`, "Help above a dialog's dimming",
  failed once under that run's load and passed alone five times of
  five, a flake to watch. 77c42c57 came after it, so its gate is the
  pull request's own checks and every browser, run by hand on that
  commit.
- **Two tests failed between steps,** the demo seed's end check
  (c0a7e359) and the item-names list (c1c67dfc), each because a step
  had not run the whole server suite after changing what a list means
  or adding a route. Steps 29 to 31 ran it, once before each commit.
- **Filed beside the build:** #777, Release ignoring lots chosen by
  hand where a run is made in place; #785, a long tracking number off
  the packing slip's edge; #786, a pick list printed with lots chosen
  by hand; #787, a number of its own for a run, a shipment and a pick
  list; and #800, one shipment without the second check, by an
  override with a reason.

### Deferred, added — each with what brings it in

- **A pick list printed with lots chosen by hand (#786).** Trigger: the
  first picker who needs a lot the rule would not take, before the
  paper is printed.
- **A number of its own for a run, a shipment and a pick list (#787).**
  Trigger: the first paper that has to be found by its number alone.
- **One shipment without the second check, by a permission and a
  reason (#800),** as ADR-050's override is. Trigger: the first
  organization of one person with the second switch on.
- **One list of every shipment that differed, across orders.** Trigger:
  the first time someone asks to review them without opening each
  order.
- **A kept list of pickers to choose from.** Trigger: the first person
  who appears under two spellings.
- **A sign-off under each person's own login, and what was picked
  recorded in the application** (the Picked stage of #670). Trigger:
  the day the paper's signature is not enough.
- **A photo of the signed paper on its shipment.** Trigger: the first
  time someone asks to see the signed copy.
- **Typed names after an account is deleted** (ADR-069): nothing ties
  them to an account, so they stay. Trigger: the first deletion request
  that names them.
- **Ship needs a pick list chosen for each site.** Trigger: the first
  organization with one site that picks by paper and one that does not.
- **A lot short of a customer's days refused, as the organization's
  choice,** where today it warns and ships (A8). Trigger: the first
  customer whose contract refuses such a lot.
- **Several parcels on one shipment, each with its tracking number.**
  Trigger: the first shipment that leaves in more than one parcel with
  numbers to keep apart.
- **A release refused when usable stock does not cover a run made
  where its components sit (S1c).** Trigger: the first such run closed
  short because of expired stock.
- **"Shipped as" on the Returns tab,** which still shows a returned
  lot's code of today. Trigger: the first return read beside a recall
  list.
- **A place emptied before it is retired, or left out of the walk:** a
  retired shelf that still holds stock is offered, and Ship from it is
  refused. Trigger: the first shipment refused by a retired shelf.
- **Tests that date a lot by a calendar day** (`stock`, `movements`,
  `lots-at-receipt` and `code-figures`, from 2027-01-01 on). Trigger:
  the first of them to fail as its day passes, or the next change to
  one of those files.

## Amendment (December 2026) — an expired lot's way out is said again (ADR-098)

The as-built above left "send it back to its supplier" out of what an
expired lot's refusal tells a person to do, since no screen did it
(review 46). ADR-098 builds that screen, so the refusals at Ship, at
Release and for a lot chosen by hand, and the item's Where it stands,
offer it again beside the write-off, as a link to the lot's page.

## Amendment (December 2026) — a sale reported from a store asks for no pick list (ADR-099)

An organization may choose that Ship needs a pick list. A sale that
ADR-099's Report sold makes is shipped by that save, out of a store's
place, where nothing is picked from a shelf of the organization's own:
it asks for no pick list, whatever the choice. A lot that has expired
is recorded as sold there all the same, under one amber line, since
the store sold it; Ship's own rule, that picking never takes an
expired lot, is unchanged for every other sale. For a consignment
record, Hand over leaves a lot out by the customer's minimum days
left, the test this ADR gave Ship.
