---
status: accepted
date: 2026-12-02
areas: [orders, stock, documents]
amends: [ADR-032, ADR-039, ADR-041, ADR-052, ADR-054, ADR-071]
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
