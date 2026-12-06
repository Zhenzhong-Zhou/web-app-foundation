---
status: accepted
date: 2026-12-04
areas: [orders, return-authorizations, supplier-returns]
amends: [ADR-027, ADR-043, ADR-047, ADR-048, ADR-071, ADR-073, ADR-080, ADR-091, ADR-094, ADR-097]
---

# ADR-098 — Returns to a supplier: raised against what was received, shipped back, and the supplier's answer recorded (amends ADR-027, ADR-043, ADR-047, ADR-048, ADR-071, ADR-073, ADR-080, ADR-091, ADR-094, ADR-097)

## Context

Goods that go back to a supplier have no document (#262). A delivery
that is damaged, the wrong item, more than was ordered, expired or
recalled leaves today by Ship out on Inventory: the stock goes, and
nothing ties it to the supplier, the purchase or its lots, says why, or
records what the supplier owes for it. ADR-043 wrote that down as a
rule, "goods sent back to a supplier are an adjustment", and deferred
the document; ADR-047 deferred it again. ADR-097 then refused an
expired lot on every shipment and release, and had to take "send it
back to its supplier" out of what its refusal tells a person to do,
since no screen did it (its review's finding 46).

The same screens carry an older fault. On a sale, Authorize a return
and Take a return sit side by side with nothing saying which comes
first, an authorization raised from the order is not listed on the
order, and the menu's Returns means the authorizations while the
order's Returns tab means the goods that came back (#671).

December's plan (1 and 2 December 2026) builds both as its second
branch, `adr-098-supplier-returns`, planned on 3 and 4 December.

### Requirements, as confirmed

The maintainer confirmed these on 3 December 2026, before drafting,
with the assumptions and what is not included, answered the questions
1a to 9a with 2b, then 10a to 14a on what practice does better, 15a on
the riders the check found, 17a, and confirmed the canvas row "订单
第九版 · Orders v9" as drawn (16a). Each choice was checked against
what production systems do with a return to a vendor: the vendor's
authorization number, a reason for each line, goods set apart until
they leave, the return made against what was received, and the credit
followed until it comes. A step is the brief's.

| R | What | Done when | Step |
| --- | --- | --- | --- |
| R1 | A supplier return is raised from a purchase's page: lines chosen from what was received, by lot, each with a reason and the answer wanted, the supplier's own return number, and a number of its own. It may also be raised with no purchase, naming the supplier (2b, firm by 12a) | A server test raises one on a confirmed and on a closed purchase, and one with no purchase; a sale, a draft and a cancelled order are refused, saying the status; stock and every count are unchanged | 5, 10 |
| R2 | Only what came can go back: never more of a line than was received less what is already on returns, and only lots that purchase received | Tests refuse more, a lot from elsewhere and an item twice, each saying how much may still go; nothing is saved | 5 |
| R3 | Ship back writes the stock out, each lot from the shelves named, as a movement of its own kind that names the return and the supplier; carrier, tracking number and who collected are optional and can be corrected later. An expired lot and stock at a place marked not available may go; stock held for a sale may not | Server and browser tests: Stock falls, the purchase line's Returned rises and Received stays, Movements reads Returned to supplier | 6, 11 |
| R4 | A ship back recorded by mistake is undone: each lot back on the shelf it left, at the value that left with it, late costs included; refused once the supplier's answer is recorded | A test to the cent, in each order of a late cost, a ship back and its undo: the pool's value after the undo is what it would be had nothing left | 6, 11 |
| R5 | Each line says Credit, Replace or Nothing. The return shows the credit expected, from the price the line was bought at; then the supplier's answer is recorded: a credit note, a refund or an amount taken off their invoice, with its reference, date and amount, and the difference with room for why (13a) | Tests for each status; a reader without `orders.view_prices` is sent no amount, expected figure or difference | 7, 12 |
| R6 | A Replace line's quantity is received again on the same purchase, a closed one reopening at Ship back (3a). May drop, last of all (12a) | Test: 10 ordered, 10 received, 4 shipped back to be replaced; Receive takes 4 and refuses 5, saying why | 24 |
| R7 | A paper travels with the goods: a Supplier return PDF with both numbers, the purchase and the supplier's reference, From and To, each item, lot, supplier's lot, expiry, quantity and reason, the carrier, and a signing block for whoever collects (14a); no prices; in the supplier's document languages, a value printed once | A document test of each field; Print on the return's page for whoever may see it; a refused link answers with the readable page | 9, 10 |
| R8 | It reads right everywhere its need arises: the purchase's page (a Returns tab, Returned on each line, how much has come, History); Returns' list, To suppliers, with its filters, sort, count, days waiting and CSV; the return's own page; Movements (its words, the Reason filter, the find box, the export); a lot's trace; Stock value; the top bar's search by either number, and Recently opened; the Activity log; Numbering; the organization's export and its deletion | Each place is a row of the inventory step's list, with its test or its manual check | 4, 8, 13, 15 |
| R9 | An expired lot's words offer "send it back to its supplier" again, as a link, beside the write-off (ADR-097's review, finding 46) | The messages' tests in three languages, on Ship, Release and a lot chosen by hand; the 21 files 43bbd2c5 changed are read again | 10 |
| R10 | #671 whole: its points 1 to 3 and 5 to 10, and point 4 as its comment rewrote it, the order's Returns tab in two groups with one count | Each point has its test; the pull request says `Closes #671` | 14 |
| R11 | Help, the rules, the manual checks, three languages, the demo and volume seeds, the timed reads, and a walkthrough journey for goods going back | The full verify passes; the reviews walk the journey | 16, 17 |
| R12 | The docs: this ADR and its seven amendments, the handoff with #784 named and December's dates, three docs lines the triage of 3 December found, and the lessons | The docs' verify passes; the index lists ADR-098 | 1, 2 |
| R13 | The riders that must ride (15a): #784's findings 14, 17 and 28, and 20's part for a return; #712's lines to receive in the demo seed; the lot link in Take a return, and Returns' Filters button, cards and day range (#631, #505's 59, #649's 47); a refused receipt's quantities as the page writes them (#160); the movement reason typed from its list (#669's 88) | Each named in the pull request with the commit that did it | 5, 13, 14, 16, 18 |
| R14 | What may drop, built in this order after everything else: the switch "Ship back needs the supplier's return number" (10a); two points of #706, #296 for an authorization's lines, and #25; #669's 56; a rules file for returns; a Home tile; and R6 | Each is built whole or left whole; one left is marked deferred in the as-built, with its issue | 19 to 24 |

Assumptions, confirmed with them:

- **A1.** Stock leaves at its pool's cost, as ADR-048 already says of a
  return to a supplier; the credit expected is the line's price.
- **A2.** A cost set late follows returned stock as it follows any
  stock that left.
- **A3.** One ship back a return. Its lines can be changed until it is
  shipped, and it can be cancelled before.
- **A4.** Reasons are a fixed six with a note: Damaged, Wrong item, Too
  many delivered, Expired or quality, Recalled by the supplier, Other.
- **A5.** Received is never lowered; Returned rises beside it, as
  ADR-043 decided for a sale.
- **A6.** Planned on 4 December, built on 5 and 6, its reviews and
  merge on 7 December; 8 and 9 December are slack.

One assumption of the playback is corrected here. It said the
migrations add only: two checks are widened as well, the movement
reasons' and the document types', and R6 widens a third, on a purchase
line. Each lets through more than the running release writes, so each
is safe beside it (conventions.md, "Migrations against the running
release").

Not included:

- **N1.** Supplier bills, payments, refunds as payments, and tax on a
  credit: the application has no payables.
- **N2.** A return shipped in several parts.
- **N3.** Inspection as a recorded step, and a hold on a lot.
- **N4.** Stock since moved into another lot: Ship out stays for it.
- **N5.** Emailing the paper to the supplier, and a pick list for it.
- **N6.** Reports of returns by supplier or by reason.
- **N7.** Goods going back to their owner, borrowed or on consignment:
  December's branches 3 and 4.
- **N8.** #674, #786, #787 and #800; and a setting that refuses a
  customer's return with no authorization.

### Checked before drafting

Read: the file `scripts/adr-check.mjs` wrote in
`tmp/adr-098-supplier-returns/`, for the areas orders,
return-authorizations, stock, costs, documents and numbering (101 open
issues, 60 with their text and comments); the Deferred lines of those
areas' ADRs; ADR-051's Watch; and Open decisions. The file was searched
for this branch, #262, #671 and this ADR as a trigger.

- **Fired, and taken here:**
  - **ADR-043's and ADR-047's Deferred line,** "returns to suppliers as
    a document": R1 to R8.
  - **#671,** `when-touched`, left by ADR-097 for this branch: R10.
  - **#262's comment of 3 December 2026,** the clause 43bbd2c5 took
    out: R9.
  - **#784's findings 14, 17 and 28, and 20's part for a return,**
    each on a line this branch writes; 28, that a closed order takes no
    receipt, is a rule no ADR states, written down here beside its one
    new exception (R6).
  - **#712, #631's lines for Take a return and Returns, #505's 59,
    #649's 47, #160's refusal and #669's 88:** R13.
  - **#706's two points, #296, #25 and #669's 56:** R14.
- **Not fired, and left:**
  - **ADR-046's Deferred line** on supplier bills and three-way
    matching, and **ADR-047's** on inspection as a recorded step: N1
    and N3.
  - **ADR-094's Deferred line** on a lot's status, quarantined,
    approved or rejected: goods wait at a place marked not available
    (ADR-042), as below.
  - **Open decisions, "Reopening a closed order":** it is about a
    close made by mistake, and stays as it is.
  - **#674,** `later` since the triage of 3 December, a feature of its
    own.
  - **#693,** `later`: a customer's return after a late cost comes back
    at the cost its shipment first had. The undo here must not repeat
    it (R4); whether its fix reaches a customer's return is decided at
    the step, since both read one piece.
  - **The rest of #784 and #706, and #159, #458, #479, #582, #621,
    #795, #796, #798, #802 and #803:** none names a line this branch
    writes. What is new is built to the design language from the
    start: cards below 600 px, a list its filters emptied naming them,
    quantities as the page writes them.
- **Found while checking:**
  - **A purchase line cannot hold more received than ordered,** by a
    check on the table (`order_lines_fulfilled_within_ordered_check`),
    so a replacement cannot be received on the line until that check
    counts what was shipped back to be replaced (R6).
  - **A return authorization already has a field "Send back to",**
    where the customer sends goods. The action here is named Ship back,
    not Send back as the playback had it.
  - **Warehouse is a template, not a built-in role** (ADR-080): #671's
    point 8 changes what the template ticks, and no role already made.
  - **A voided shipment comes back at the cost its movements first
    had** (`shippedAt` in `server/src/modules/stock/valuation.ts`
    reads the movements' own value rows): right until a cost is set
    late, which is #693.
  - **The kept facts' rule (ADR-095) reads a purchase line's ordered
    and received** for what is coming: R6 changes that figure, so its
    step raises `CODE_FACTS_VERSION`. Whether a movement's new kind is
    read by the rule is the inventory step's to say.

## Decision — a supplier return is a document of its own, raised before anything moves (R1, 1a)

A return to a supplier has two moments, as a customer's return has:
it is raised, and nothing moves; then it is shipped back, and stock
falls. The document is a header with lines, in a module of its own,
`supplier-returns`, beside `return-authorizations`: the supplier, the
purchase where there is one, the supplier's own return number, a note,
and for each line the item, its lots, the quantity, a reason, the
answer wanted and the price it was bought at, kept as a snapshot.

Its statuses are four: Open, raised and editable; Sent, waiting for the
supplier, once shipped back; Closed, once every line has its answer;
and Cancelled, only from Open. A waiting return says how many days it
has waited, counted in the organization's days (ADR-072).

It takes its number from a series of its own, `SR-` and six digits by
default, dated the day it is raised (ADR-073, amended). It is raised on
a confirmed or a closed purchase, since most faults are found after an
order is done; a draft, a cancelled order and any sale are refused,
saying the status.

## Decision — only what came can go back (R2)

On a purchase, a line returns at most what it received, less what
returns not cancelled already hold, whether shipped or not; and a
tracked line names lots that this purchase received, read from the
purchase's own receipt movements, as ADR-043 reads a sale's shipments.
A lot from elsewhere is refused, saying to choose one this purchase
received or to raise a return with no purchase. An item is on a return
once. Each refusal says how much may still go back and saves nothing.

## Decision — a return with no purchase (2b, 12a)

Stock that came with no order here can go back too: goods delivered
beyond an order are received by hand on Inventory, and stock loaded
from an older system has no purchase at all. Such a return names its
supplier, offering first whoever the stock's receipt names (ADR-094);
its limit is what is on hand; and the price for the credit expected is
typed, or left empty. It is firm, not a rider that may drop: the reason
Too many delivered has no other door.

## Decision — Ship back writes the stock out, as a movement of its own kind (R3)

Ship back takes each lot from the shelves the person names, proposed
first, and writes one movement for each lot on each shelf. The movement
has a reason of its own, so Movements, the exports and a lot's trace
say Returned to supplier and never Shipped; it names the return, and
the supplier as its partner, as a receipt with no order names whom it
came from.

- **Any lot and any place may go,** an expired lot and stock at a
  place marked not available included: this is their way out. Stock
  held for a confirmed sale or issued to a run is refused, by the rule
  Ship out already follows (ADR-045), naming the lot, the gap and what
  to do.
- **A return is shipped back once and whole.** Where less leaves than
  was raised, the return is edited to what leaves first; the dialog
  says so and links to Edit.
- **Carrier, tracking number and Collected by are optional,** and are
  corrected afterwards as a shipment's are (ADR-097, S15a).
- **A missing supplier's return number is one amber line,** never a
  refusal (10a). An organization may make it one, by a switch beside
  Ship needs a pick list, off by default; the switch is a step that may
  drop.
- **An open return holds no stock** (5a). While any of its goods sit
  at a place marked available, its page says how many can still be
  picked, with Move…, which opens Inventory's own Move for that lot
  (11a). Rejected goods are set apart at a place marked not available
  (ADR-042), which is the application's quarantine.

## Decision — the cost: what leaves at its pool's cost, and the undo brings back what left (R4, A1, A2)

ADR-048 already values a return to a supplier as every outbound: at its
pool's unit cost. A tracked lot is its own pool, so it leaves at its
own cost; an item without lots leaves at its average. The credit
expected is not the cost: it is the price the line was bought at, in
the line's currency. The return's page shows both, and their
difference where both are in the organization's currency.

Tried to the cent before it was written, with 10 received at 5.00 and
10 more at 6.00, an item without lots:

| Event | Units | Stock value |
| --- | --- | --- |
| Both receipts | 20 | 110.00 |
| 4 shipped back, at 5.50 | 16 | 88.00 |
| The undo | 20 | 110.00 |
| Or: 10 more received at 7.00 before the undo | 26 | 158.00 |
| Then the undo | 30 | 180.00 |

The value that left is 22.00 and the credit expected 20.00. The last
two rows are why the undo brings back the value that left, not the
average of the day: 180.00 is what the pool holds had nothing gone,
where the day's average would give 182.31.

The undo is a correction that names the return, as a voided shipment's
reversal names its shipment, each lot back on the shelf it left. It
brings back the value of the ship back's own movements with every
correction a late cost has since posted against them, so that in each
order of the three events, a late cost, a ship back and its undo, the
pool ends where it would be had nothing left. With 10 received at no
price, 4 shipped back and the cost then set at 5.00, the 4 take 20.00
of the 50.00 and the pool keeps 30.00; the undo brings back 20.00, not
the nothing the movement first left at. It is refused once the
supplier's answer is recorded: the answer is removed first.

## Decision — Received is never lowered, and a replacement comes on the same purchase (A5, R6, 3a)

A purchase line's Returned rises at Ship back and falls at its undo,
beside Received, which never falls: what arrived, arrived, and a
recall reads it. The line's `quantity_returned` is the column ADR-043
gave a sale's line.

Where a line's answer is Replace, what was shipped back may be received
again on the same line. The table's check on what a line may receive
becomes ordered plus what was shipped back to be replaced; what is
coming, the label that says how much has come, and Receive's refusal
read the same figure, and the kept facts' version rises with it
(ADR-095). A closed purchase reopens at that Ship back, as a voided
shipment reopens a closed sale (ADR-046): it is closed on what
arrived, and some of that is now to come again. No ADR had said that a
closed order takes no receipt (#784's 28); it does not, and these two
are the only ways one reopens.

This is the step that drops first if the branch is late (12a). Without
it the answer Replace is still recorded, and the replacement is
received by hand on Inventory, naming the supplier.

## Decision — the supplier's answer is a record, not payables (R5, 4a, 13a)

The application keeps no supplier bills, so what a supplier owes is a
record on the return: the credit expected, worked out from each line's
price for one currency at a time, before tax; then the answer, one of
a credit note, a refund or an amount taken off their invoice, with
their reference, its date and its amount, and a note where the amount
differs, a restocking fee or freight. A return whose every line says
Nothing closes at Ship back. An answer recorded wrongly is removed,
and the return waits again.

Every amount is sent only to a reader who may see an order's prices
(ADR-080): the server leaves them out, on the page, the list, its
export and the Activity log.

## Decision — a paper to travel with the goods (R7, 14a)

The Supplier return is the eighth document the renderer draws, and the
seventh a customer or a supplier is given (ADR-071, amended). It
carries the return's number and date, the supplier's return number,
the purchase and the supplier's reference, From and To with their
addresses, and for each line the item, the lot, the supplier's lot, the
expiry, the quantity with its unit and the reason; then the carrier
and tracking number once shipped, the note, and the signing block the
packing slip has, three fields for whoever collects the goods. It has
no prices, so whoever may see the return may print it.

It prints in the supplier's document languages, as the purchase order
does, a label in each and its value once (ADR-054, amended by
ADR-097). It prints while the return is open, since goods are packed
before they are recorded as gone; after an undo it prints as void.

## Decision — Returns in the menu holds both, and #671 whole (R10, 6a)

The menu's Returns opens one page with two tabs: From customers, the
return authorizations as they are listed today, and To suppliers. That
settles #671's point 10, one word with two meanings. To suppliers
lists each return with its supplier, purchase, status, days waiting,
goods and credit expected, the longest wait first, with the quick
filters, search, day range, count and CSV every list has.

On a sale, #671's points are built as the board of "Orders v1" drew
them: Take a return chooses the one open authorization that expects
goods, asks where there are several, and warns with one amber line
where none is chosen; the order's Returns tab holds two groups,
Authorized and Came back, under one count, and offers both actions
where it has neither; an authorization's page offers Take a return…;
each dialog's first line says its moment; and the message after the
last box links back. The rules stay ADR-047's: a return with no
authorization is still taken.

## Decision — no new permission (8a)

Seeing a supplier return is `orders.view`. Raising, changing and
cancelling one, and recording or removing the supplier's answer, are
`orders.update`, whoever raises purchases. Ship back, its undo and its
shipment details are `orders.ship`, whoever packs boxes, which already
brings seeing places. Amounts need `orders.view_prices`. The Warehouse
template gains `return_authorizations.view`, so the person who takes a
customer's return sees its authorization (#671's point 8); a role
already made is not changed.

## Decision — an expired lot's way out is said again (R9)

The refusals ADR-097 wrote for an expired lot, at Ship, at Release and
for a lot chosen by hand, and the item's Where it stands, say again to
send it back to its supplier or to write it off. The first is a link
to the lot's page, where Return to supplier… waits.

## Decision — what may drop, and when (R14, D4a)

The steps of R14 are built after everything else and before the
reviews, in the order given, R6 last. Any not reached when the
branch's last planned day comes, 7 December 2026, is left whole, and
the as-built marks it deferred with its issue. R6 amends ADR-027, and
that amendment is written in the step that builds it, not before.

## Decision — how it behaves

Its boards are the canvas's row "订单 第九版 · Orders v9", seven of
them: the whole path, raising a return, shipping back, the supplier's
answer, Returns in two tabs with #671, the paper and everywhere else,
and the flow with the five states. The returns board of "Orders v1"
stays as #671's first drawing.

| Where | You do | What happens | You land | Back |
| --- | --- | --- | --- | --- |
| A purchase's page | More, then Return to supplier… | The dialog opens with what was received and its lots | The dialog, focus on the first quantity | Cancel or Escape: the page, focus on More |
| Return to supplier | Press Raise return | The return is raised with its number; stock is unchanged; the message says to ship it back when the goods leave | The return's page, focus on its title | The browser's Back: the purchase's Returns tab |
| Return to supplier | Ask for more than can still go | Refused, nothing saved; the line says how much may still go | The same dialog, focus on that quantity | — |
| A lot's page, or a Stock row's Actions | Return to supplier… | From one purchase: its dialog, the lot chosen; otherwise the dialog with no purchase | The dialog | Cancel: the page and its row |
| The return's page, open | Move…, in the amber line | Inventory's Move opens with the lot and quantity filled | The Move dialog | Save or Cancel: the return's page, its line read again |
| The return's page, open | Ship back… | The dialog opens, each lot's shelves proposed | The dialog, focus on Carrier | Cancel or Escape: the page, focus on Ship back… |
| Ship back | Press Ship back | Stock falls; the purchase's Returned rises; the message says whom it now waits for | The return's page, waiting | The browser's Back: Returns, To suppliers |
| Ship back | Press Ship back after the shelf changed, or with stock held | Refused, nothing moved; the line names the lot, the gap and what to do | The same dialog, focus on Choose shelves | — |
| The return's page, waiting | Print | The PDF opens in a new tab | The PDF | Close the tab |
| The return's page, waiting | More, then Undo ship back | Asks why; each lot goes back on its shelf | The return's page, open again | — |
| The return's page, waiting | Record the supplier's answer… | The dialog opens with each line's answer | The dialog, focus on the first answer | Cancel or Escape: the page |
| The answer's dialog | Save the answer | Recorded; the return closes once every line has one | The return's page, closed | The browser's Back |
| A purchase's page, a replacement to come | Receive | Received as usual, up to what is to be replaced | The purchase's page | — |
| Returns, To suppliers | Open a row | The return's page | The return's page | Back: the list as it was, its scroll and focus on that row |
| A sale's Returns tab | Take a return | The dialog opens, its one open authorization chosen | The dialog | Cancel: the tab |
| An authorization's page | Take a return… | The order's dialog opens with this authorization chosen | The dialog | Cancel: the authorization's page |

Each row is a browser test. The five states of the return's page and
of the Ship back dialog are drawn on the seventh board, only where
they differ from the design language's States section.

## Considered and not done

- **One moment, a single action that writes the stock out (1b).** It
  loses the days between agreeing a return and the carrier coming,
  when the supplier's number is still awaited and the goods must not
  be sold.
- **Purchases only (2a).** Goods delivered beyond an order, and all
  stock from before the application, would have no return.
- **A replacement on a new purchase.** Some systems raise one; here a
  second order for goods already paid for would count them twice in
  what was bought, with no payables to net it.
- **Nothing about money (4b), or a supplier credit document with its
  tax (4c).** The first loses what is owed; the second needs payables.
- **An open return holding its lots (5b).** A second kind of hold, to
  keep damaged goods from being picked, which a place marked not
  available already does.
- **A filter on Orders, or a menu entry of its own (6b, 6c).** Returns
  is where a person looks, and it had one meaning too few.
- **New permissions for supplier returns (8b).** A fourth and fifth
  permission for acts the same people already do.
- **The undo at the day's average.** It reads simpler and puts a wrong
  value back whenever anything was received in between, as the table
  above shows.

## Deferred — each with what brings it in

- **A return shipped in parts.** Trigger: the first return whose goods
  leave on two days.
- **An approval before Ship back.** Trigger: an organization where the
  person who buys may not agree a return alone.
- **Reasons each organization edits.** Trigger: the first one that
  asks for a seventh.
- **Photos of the damage.** Trigger: files that attach to a record.
- **Supplier bills, a debit note and tax on a credit.** Trigger:
  payables, with ADR-046's three-way matching.
- **A permission of its own for the money.** Trigger: an organization
  whose finance may not raise orders.
- **A supplier's return window,** a number of days on the partner and
  one amber line when a return is raised later (17a). Trigger: the
  first return a supplier refuses as late.
- **Inspection as a recorded step, and a lot's status** (ADR-047,
  ADR-094). Trigger: theirs, unchanged.
- **Stock moved into another lot since it was received.** Trigger: the
  first such return that Ship out does not serve.
- **Emailing the paper.** Trigger: an invoice emailed to a customer,
  which settles how mail to a typed address is sent.
- **A count of returns by supplier or reason.** Trigger: Reports (Open
  decisions).

## Consequences

- **A new module and two tables at least,** the returns and their
  lines, with the answer's money a row a currency; each carries the
  organization, so each is in its export and goes with its deletion.
  The module's area label is made with its first step.
- **Two checks are widened, and R6 widens a third:** the movement
  reasons' and the numbering's document types; then the purchase
  line's. Each migration is followed by `npm run migrate:all`.
- **`npm run api` adds routes and one value to the movement reasons.**
  The inventory step says whether the revision rises, by ADR-081's
  rule: an open tab that cannot name a movement's kind is the likely
  reason it does.
- **Every write is audited,** a reason and a note out of the payload.
- **The seeds grow:** the demo gains a purchase with lot-tracked lines
  still to receive (#712), a return open, one waiting and one closed;
  the volume seed gains returns and their movements. Returns' list,
  the return's page and Ship back are timed at large beside two
  controls, on a quiet Mac, and Movements' reads are timed again.
- **Returns gains its rules file** where that step is built; until
  then `docs/rules/orders.md` and `docs/rules/stock.md` take each new
  rule.
- **The reviews walk the journeys that buy, receive and return,** and
  a new one for goods going back, named in the brief from the
  walkthrough skill's list.
- **The build order,** each a commit or a few, the brief's steps: (1)
  this ADR, its seven amendments, the handoff and three docs lines;
  (2) the lessons; (3) the dependencies; (4) the inventory of every
  reader of a movement's reason, of a purchase line's received and
  returned, and of the word Returns; (5) the tables, the series, and
  raising, changing and cancelling a return; (6) Ship back, its
  refusals and its undo, with the cost's tests; (7) the supplier's
  answer; (8) the reads: Returns' list and export, the purchase's
  page, Movements, a lot's trace, search and the Activity log, with
  `npm run api`; (9) the Supplier return PDF; (10) the return's page,
  the two ways of raising one, the ways in and the expired lot's
  words; (11) the Ship back dialog, its amber lines and the undo; (12)
  the answer's dialog; (13) Returns in two tabs, its list, cards and
  filters, and the purchase's Returns tab; (14) #671; (15) Movements,
  the trace, search and Numbering on the client; (16) the seeds and
  the timed step; (17) Help, the rules, the manual checks and the
  journey; (18) the firm riders not yet done, with two code comments
  the triage found; (19) to (24) what may drop, in R14's order; (25)
  the reviews; (26) the as-built.

## Amendment (December 2026) — as built (#817)

Built on 4 to 6 December 2026 (Vancouver) on `adr-098-supplier-returns`,
from `main` at 7ff630cd, with `main` merged in on 4 December at 07075195
for that day's six small fixes (#804, #806, #808, #809, #810 and #811),
by its brief, versions 1 to 5, in the ignored
`tmp/adr-098-supplier-returns/`: 97 commits and this as-built, pull
request #817. Five migrations, 0095 to 0099, and the API revision from 7
to 8. Every decision above stands except where this amendment says
otherwise; a choice made while building has a letter of its own, S1a to
S21a, and a choice made on a review's finding has that finding's number.

### The requirements

| R | Outcome | What differs from the table above |
| --- | --- | --- |
| R1 | Met, and changed | A new line starts with no reason and no answer chosen, each refused at its field (review 66): Damaged and Credit chosen in advance made a wrong record by clicking through. The credit expected in the raise dialog is a preview read from the server, asked again as quantities change (S3b) |
| R2 | Met, and added to | No more of a lot than came on that purchase, less what other returns hold of it; the raise dialog shows what can still go for each lot (review 28) |
| R3 | Met, and changed | Ship back refuses only stock issued to a run and usable stock a sale holds (S2a), since Ship's own check would refuse the expired and set-apart goods a return exists for. The supplier's return number may be added or changed after Ship back, from the return's page, by whoever may change orders (review 72) |
| R4 | Met, and widened | One rule now brings stock back at the value that left, for a voided shipment, a customer's return and the undo (S1a, #693). The undo is refused once a replacement has been received on the purchase |
| R5 | Met, and changed | The answer is recorded for every line at once, and the return closes with it. The value that left and its difference need `costs.view` as well as `orders.view_prices` and read "at cost" (reviews 4 and 60). A closed row in the list shows the credit received (review 5) |
| R6 | Met | Built whole, not dropped. A line answered Credit or Nothing while its purchase still expects the replacement says so in amber (S19a) |
| R7 | Met, and changed | The paper also prints the supplier's address under To, each line's answer wanted, the typed Collected by, a line when no supplier's return number was given, and the return's note (review 13). Print is offered on the page after shipping, never inside Ship back's dialog, and an open return is never stamped VOID (review 3) |
| R8 | Met | With S4a: the menu's Returns shows to whoever may see either tab, each tab by its own permission. A purchase's History holds its returns' entries |
| R9 | Met | Offered only to whoever may change orders (review 69) |
| R10 | Met | #671 whole |
| R11 | Met | Manual checks MC-4401 to MC-4419; the journey `send-back`. Timed at large on the 22 November volume, topped up (S14a) |
| R12 | Met | With this amendment |
| R13 | Met | #296 and #669 are "Part of": #296's costs, runs and recipes, and #669's type on a value row's kind, stay in their issues |
| R14 | Met, none dropped | The switch, #706's two points, #296 for an authorization's lines, #25, #669's 56, the two rules files, Home's tiles as two (S11a), and R6 |

### Choices made while building

| Choice | What was chosen |
| --- | --- |
| S1a | A voided shipment, a customer's return and an undone ship back come back by one rule: the value that left, with every late cost since. No row stores the share, so `walkOf` in `server/src/modules/stock/valuation.ts` works it out again |
| S2a | Ship back refuses only stock issued to a run, and usable stock a sale holds |
| S3b | The raise dialog's credit expected is a preview read from the server, the same SQL as the return's page |
| S4a | The menu's Returns shows with `return_authorizations.view` or `orders.view`; each tab by its own |
| S5a | The pull request closes #693; its two side cases with no test are #814 |
| S6a | A lot's cost panel names the cost that comes back "Cost back with stock that returned" |
| S7a, S8a | The words for the three answers, the three ways a credit came and the six reasons, as the glossary holds them; Damaged is 损坏 |
| S9a | "Can still be picked for a sale" on an open return is the smallest of what it holds, what all open returns of that lot hold less what is set apart, and the usable stock (review 64) |
| S10a | The answer's dialog says less or more and shows the expected figure; the closed page shows the difference from the server |
| S11a, S12a, S13a | Home gains two tiles, To ship back and Waiting for the supplier, hidden until shown and seen with `orders.view`; the customers' tile is named Returns from customers · Open (ADR-091's amendment) |
| S14a | The large timings stand as taken on a topped-up volume |
| S15a, S17a, S18a | Help's Movements and trace guides gain the new words; the orders rules file keeps a link where it held the supplier return's rules; a test holds that every movement reason has its word in Help's Movements guide |
| S16a | What the two rules files found is #815 and #816 |
| S19a | A supplier who answers Credit or Nothing on a line shipped back to be replaced: the figure stays, and an amber line names the purchase that still expects it, where Close short ends the wait. The other way round, the return says to receive the replacement with Receive stock, not on an order |
| S20a, S21a | eslint 10.16.0 on the client, with the lint test's one-line chore; the low minimatch advisory waits for its fix to pass the 7-day rule |
| Reviews 5, 8, 13, 18, 60, 64, 66 | Each as the requirements' table and the lines below say |
| Review 75 | Migration 0095 writes the series `SR-` for every organization without Numbering's own check, as 0083 did for lots; left as built |
| Review 80 | Migration 0099 adds its index beside `order_lines_open_idx`, which the release before reads; the old one is dropped a release later (#822) |

### Where it differs from the decisions and the boards

- **The status words are the list's, everywhere** (review 8): To ship
  back, Waiting for the supplier, Closed and Cancelled. This ADR and the
  row "Orders v9" say Open and "Sent, waiting for the supplier"; the
  shorter words say what to do next and fit a phone.
- **The canvas rows "Orders v10", "Orders v12", "Orders v13" and "Orders
  v14"** draw what building and the reviews settled, each beside what
  "Orders v9" drew: S1a to S4a, Home's two tiles, the answer that
  differs, and what the reviews changed on the screens. A green note
  beside a board holds the words as built where the board's were an
  example.
- **A purchase's Returns tab names the first item and "and N more",**
  not a quantity for each answer; a tracked line's total is not drawn;
  the board's line on a closed return, how many are still to be
  replaced, is S19a's amber line instead.
- **A return with no purchase takes one item and one lot,** and Edit
  changes only the lines a return already has: to add an item, cancel
  and raise again.
- **A page's header keeps a button's height with no button in it**
  (review 18), so Returns' row of tabs does not move between its two;
  every page with no header button is 8 px taller there.
- **Days waiting come from the server on the page as on the list**
  (reviews 37 and 58): the list no longer uses `at time zone`, which
  ADR-072 forbids outside a migration.
- **Take a return shows on a tab that already has an authorization**
  (the interaction table's row 15), above the groups; this ADR's text
  showed the two buttons on an empty tab only.

### Known limits, each with its home

- **What comes back after many late costs is worked out again each
  time** (#813): about 90 ms for a void, a customer's return or an
  undone ship back on a pool with 24 late costs, 3.7 ms for each; a
  return's page on that pool reads 121 ms at p95 against 29 ms with
  none. Inside the budgets today.
- **Two side cases of S1a have no test** (#814): a void whose shipment
  had no value rows, and a customer's return from before lot tracking
  with no shipped cost. Two such writes at once on one pool are
  reasoned, not tried.
- **Two returns wanting Replace on one purchase line** can each show the
  same goods still to come; Close short ends the wait for both. The grey
  line for a replacement the purchase does not expect stays on the
  return's page for good, since the return cannot know a hand receipt
  took it.
- **An item with no lots** cannot say whose stock a place not available
  holds; S9a takes it as set apart for the returns.
- **A return with no purchase is limited by what is on hand,** not less
  what other open returns hold; Ship back refuses the second (review 77,
  left).
- **A custom role with `partners.view` and not `orders.view`** sees the
  supplier in an undone ship back's For, against the stock rules' "never
  the supplier"; no template has that pair.
- **The no-purchase dialog's buttons sit below the fold at 1,440 × 900**
  since its Note gained a hint; form dialogs that do not pin their
  buttons are #564.
- **The lookup finds a return by its two numbers only** (#826); the
  customers' side of Returns has no word of its own (#830); From
  customers is not To suppliers' twin, and has no Export (#831).
- **`.claude/rules/stock.md` is at its 3,000 characters,** so the rule
  that a partner's end is `endOf`'s lives in that function's comment.
- **Left by choice,** each said in the pull request: reviews 12, 14, 46,
  50, 77, 82, 84 and 85 to 87.

### The reviews

Five reviews on 5 December found 93: two Must fix (the list's `at time
zone`, and Ship back's dialog adding quantities in the browser), eleven
majors from the panel, five of them on this branch's screens. 59 were
taken, each fix a commit of its own. What was left is filed, one issue
for each screen (ADR-090): the four of 5 December, from 813 to 816, and
the fifteen of 6 December, from 819 to 833, with comments on three older
issues, the nine new foreign keys on issue 277 among them. New order's
Partner field, which lists customers and suppliers alike, is issue 818;
its design is the canvas row "Orders v11", proposed and not confirmed.

### Checked

- **The full verify passed on afa49049:** 685 server unit tests and
  1,848 end-to-end; 2,094 client unit tests and 966 in Playwright;
  Firefox 225 and Linux WebKit 225; the cut-text spec 66. oasdiff passes
  with the revision raised, and squawk finds nothing in the five
  migrations.
- **After it, one commit, 868b4533,** the Note's hint: the quick verify
  passed, and CI ran every browser on it, run 47681317415.
- **The panel walked** `buy`, `receive`, `return` and `send-back`, eight
  walkers, every task finished at every size. A return with no purchase
  was added to `send-back` after the walk, and walked by hand on 6
  December, from New supplier return to the supplier's answer, in
  English and 简体中文.
- **Timed at large** on the 22 November volume, topped up: To suppliers'
  list 19 ms at p95, a return's page 27 ms, Ship back 72 ms against 500,
  beside controls of 11 and 65 ms. A fresh large seed, about five hours,
  is owed before the next branch's timed step.
- **The fixes were verified a group of commits at a time,** not before
  each commit: each commit had its lint, types and tests, and the full
  verify judged the end state.

### How it was built

The building steps, 3 to 24 with 27 and 29, ran about 655 minutes
against about 950 guessed, on Opus and Sonnet by the table in
`docs/engineering.md`. Step 6 ran twice, the second time for S1a; steps
12 and 29 ran again, for S19a and S18a. The reviews' fixes ran in two
sittings, the plan's usage limit met at midnight on 6 December, the
first on Opus and the second on Fable 5.2. Migration 0099 was edited
before release (review 80): the test and e2e databases were made again,
and the dev and volume databases set level by hand. The lessons are in
`docs/engineering.md` and the planning skill.
