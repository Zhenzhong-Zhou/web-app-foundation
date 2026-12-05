---
status: accepted
date: 2026-12-04
areas: [orders, return-authorizations, stock]
amends: [ADR-027, ADR-043, ADR-047, ADR-048, ADR-071, ADR-073, ADR-080, ADR-097]
---

# ADR-098 — Returns to a supplier: raised against what was received, shipped back, and the supplier's answer recorded (amends ADR-027, ADR-043, ADR-047, ADR-048, ADR-071, ADR-073, ADR-080, ADR-097)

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
