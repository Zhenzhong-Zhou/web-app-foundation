---
status: accepted
date: 2026-12-09
areas: [loans, locations, partners, stock]
amends: [ADR-027, ADR-030, ADR-042, ADR-046, ADR-071, ADR-073, ADR-091, ADR-093, ADR-097]
amended-by: [ADR-101]
---

# ADR-099 — Goods with another party: lent on a record and taken back, at a place that stands for whoever holds them, and borrowed goods kept outside stock (amends ADR-027, ADR-030, ADR-042, ADR-046, ADR-071, ADR-073, ADR-091, ADR-093, ADR-097)

## Context

Goods that leave for a while and are owed back have no record. A unit
lent to a customer to try, a case taken to a show, a machine sent for
repair: each leaves today by Move to a place someone made for it, or
by Ship out, which takes it out of stock for good. Nothing says who
holds it, when it is due, or that it is late. Goods borrowed from
someone else have no record either, and a count would take them for
the organization's own.

December's plan (1 and 2 December 2026) builds this as its third
branch, `adr-099-out-and-back`, and consignment at a retail store as
its fourth, under one ADR and one canvas row (D2b): both are stock at
another party's place, which stays the organization's own. This ADR
decides the model and branch 3 whole. Branch 4 is outlined at its
end, and has its own playback before it is built, as Movements had
under ADR-093.

ADR-030 gave `locations` a `partner_id` for a contract manufacturer's
site, and D2b named it as the model. Nothing has ever written or read
that column: no route, screen or seed sets it. So the place this ADR
needs is built here, not found.

### Requirements, as confirmed

The maintainer confirmed these on 9 December 2026, before drafting,
with the assumptions and what is not included; answered Q1a, Q2a, Q3a
and Q4b; took the improvements E1 to E12 (D1a, D2a), each checked
against what production systems do with goods at a customer's and
against ISO 9001's clause on property that belongs to others; then
D3a to D5a on what the check found, the canvas row's words (D6), and
D7a, raised by the maintainer from the second board: whoever asks for
goods knows the item, not the lot. A step is the brief's.

| R | What | Done when | Step |
| --- | --- | --- | --- |
| R1 | Another party's place: made by the application the first time goods go to a partner, never typed; with no partner, one place for the organization's own people (Q3a). Its stock stays the organization's, On hand and in Stock value at the same cost; never usable, held or promised; no place picker offers it, and no route but a record's own moves stock into or out of it | A server test: after a hand-over On hand and Stock value are unchanged to the cent, Usable and Free lower by the quantity. One test names every route that takes a place and shows each refusing this one. A test walks every record: the stock at each such place is what its records say is still with them (E10) | 5, 6, 8 |
| R2 | A lent record is raised from the side menu's page, or from a Stock row or a lot's page with the item filled in (D7a): who holds it, why (to try or use, for a show, for repair, other), a contact, the day expected back, their reference, a note; lines of an item and a quantity, with what is free now beside each. No lot and no shelf. Nothing moves; it can be edited or cancelled; it has a number from its own series. Raise and hand over now does both (Q4b, may drop) | Server tests raise, edit and cancel one; a retired partner, an item twice and a day already past are refused, each saying what to do; more than is free is a warning, never a refusal; stock and every count are unchanged | 7, 15, 23 |
| R3 | Hand over is where lots and shelves are chosen (D7a): proposed earliest expiry first from a site, an expired lot never proposed, changed by hand where needed; then each lot moves from its shelf to the other party's place, once and whole, as a move that names the record. Stock held for a confirmed sale or issued to a run is refused; by hand, an expired lot or a place not available may go; a lot that expires before the day expected back is one amber line (E3). Received by is typed as signed (E4). Undo hand-over puts each lot back, while nothing is back or closed (E11) | Server and browser tests: the shelf falls, the other party's place rises, On hand and value stay; held stock is refused with how much may go; the undo leaves stock as it was | 8, 15 |
| R4 | Take back, in parts: how many of each line, each with its condition, Good or Damaged with a note (E1), onto which shelf, a place not available proposed for Damaged. The record says how many are still with them and closes itself at none. Undo the last take-back (E11). The record is locked before each save (E7) | Tests: 10 lent, 6 back to Main, 2 back to Quarantine, 2 still with them; taking back 3 is refused; two take-backs sent at once leave the figures right | 9, 16 |
| R5 | What will not come back is closed, never left open: lost or damaged, a correction at the pool's cost, or handed out, a sample; each names the record. Its undo brings back the value that left | Tried to the cent below; tests in each order of a late cost, a close and its undo: the pool ends where it would be had nothing left | 10, 16 |
| R6 | Expected back, and late: days late in the organization's days; the day is moved with a reason, each change in History and counted (E8); the list's Late and Due back within 7 days (E2), the longest late first; Home's panel of what is late counts them | A test with a set clock: late the day after its day, not on it; a moved day clears it; Home's count is the list's | 11, 14, 16 |
| R7 | Borrowed (Q2a): another party's goods here, a record outside stock: from whom, why (E12), what, how many, lot or serial in words, where kept, its condition on arrival (E6), the day to give back; Give back in parts; Lost or damaged here, with the day the owner was told (E6); late as R6 | Tests: no stock row, count or value changes; late and closed as a lent record is | 12, 17 |
| R8 | The list and the record's page: tabs Lent and Borrowed; number, who, why, quantities, expected back, days late, status; quick filters that say what they count, search, day range, count and CSV; cards below 600 px; the page's lines with lent, back, closed and still with them, and History | Each row of the interaction table is a browser test; the five states drawn where they differ | 11, 14, 19 |
| R9 | A paper to travel with the goods and be signed, Goods on loan: number, dates, From and Held by, why, each item, lot, expiry and quantity, the day expected back, a line that the goods stay the organization's property, Handed over by and Received by; no prices; in the holder's document languages. Printed again later it also says what is back and what is still with them (E5) | A document test of each field; Print on the page before and after hand-over; a refused link answers with the readable page | 13 |
| R10 | It reads right everywhere its need arises: Stock's rows, its place filter and its not-usable line, with lent a part of its own (D3a, #646); the Lot view; Where it stands; Movements (its words, the Reason filter, the find box, the export, the stock card); a lot's page and trace; Stock value; the partner's page and retiring a partner who holds goods; Locations; every place picker; Home; the top bar's search and Recently opened; the Activity log; Numbering; roles; the organization's export and deletion | Each place is a row of the inventory step's list, with its test or its manual check | 4, 11, 18 |
| R11 | Help, a rules file, the manual checks, three languages, the demo and volume seeds, the timed reads, and a walkthrough journey for goods lent | The full verify passes; the reviews walk the journey | 20, 21, 22, 30 |
| R12 | The docs: this ADR and its seven amendments, the handoff, the restore runbook's line on how far apart two backups have been (#723, D5a), the glossary's words | The docs' verify passes; the index lists ADR-099 | 1, 22 |
| R13 | The riders that must ride (D4a): one reader of places for the five screens that read them by hand (#631, #282, #714's 90); the two unchecked places for a record kind in search and Recently opened, and an undo that names what it reverses (#825's 54 and 31); the not-usable line with each part's quantity (#646); what retiring a partner stops, written down (#307's 21) | Each named in the pull request with the commit that did it | 6, 10, 11, 18 |
| R14 | What may drop, built in this order after everything else, the last the first to drop: Raise and hand over now; the partner's page saying what it holds; the borrowed record's paper; a Home tile, hidden until shown; Edit location's message (#855); place names as links on the screens this branch changes (#853); the value lent, at cost (E9); the bell's notice when a record turns late | Each is built whole or left whole; one left is marked deferred in the as-built, with its issue | 23 to 26 |

Assumptions, confirmed with them:

- **A1.** Ownership never changes in branch 3, so a lent record has
  no price and no invoice.
- **A2.** One day expected back a record, not one a line.
- **A3.** No new permission (below).
- **A4, as D3a changed it.** Stock with another party is On hand and
  not usable, under a reason of its own, lent, beside expired, issued
  to a run and at a place not available. An item may turn Low when
  lent: it is not there to sell.
- **A5.** The migrations add tables and a column, and widen the two
  document-type checks; no movement reason is added.
- **A6.** A borrowed line names an item, or a few words where it is
  none.
- **A7.** The four reasons are fixed; an organization's own list is
  deferred.
- **A8.** Planned on 9 December, built on 10 and 11, its reviews and
  merge on 12 December, the branch's last planned day.
- **A9.** Branch 4 has its own playback before its build.

Not included:

- **N1.** Sold while lent, a holder who keeps and buys: branch 4, by
  the piece consignment's "reported sold" uses. Until then, take
  back, then sell.
- **N2.** Consignment in, and borrowed goods as stock of another
  owner.
- **N3.** Serial numbers: a lent machine is followed by lot or by
  count.
- **N4.** Money on a loan: a deposit, a fee, a repair's cost.
- **N5.** Emails to the holder, and emailing the paper.
- **N6.** Lent stock counted as Coming.
- **N7.** A pick list for a hand-over, and a hand-over in parts.
- **N8.** Reports and a calendar.
- **N9.** A repair that comes back as another unit.
- **N10.** The count sheet's list of another party's place: branch 5.
- **N11.** Marking a site typed by hand as a partner's, such as a
  contract manufacturer's plant.

### Checked before drafting

Read: the file `scripts/adr-check.mjs` wrote in
`tmp/adr-099-out-and-back/`, for the areas stock, locations, partners,
costs, documents, numbering and home (103 open issues, 64 with their
text and comments); the Deferred lines of those areas' ADRs; ADR-051's
Watch; and Open decisions. The file was searched for this branch,
this ADR and its subjects as a trigger, and for the files the branch
changes. It was not read whole: 21 issues were, the rest by their
opening and by search, which the as-built says again.

- **Fired, and taken here:**
  - **ADR-030's site of a partner,** a column nothing used: R1.
  - **ADR-027's deferred consignment, and ADR-098's N7:** this ADR,
    branch 4 for consignment itself.
  - **ADR-036's "events that are absences":** a late record is one,
    and ADR-085's timer exists to notice it. R14's bell notice.
  - **#646, #631 with #282 and #714's 90, #825's 54 and 31, and
    #307's 21:** R13.
  - **#855 and #853:** R14.
- **Built right from the start, with no rider:** the Late chip on a
  record's page as on its list (#479); counts that say what they
  count (#609); who may, and whom to ask (#510, #851); forms that
  check themselves (#541); names beside codes (#296); cards below
  600 px (#159).
- **Not fired, and left:**
  - **ADR-093's whole site as a place (#409), its count by place and
    its filters by who and by partner; ADR-094's lot status;
    ADR-085's point per location; ADR-073's series per site; ADR-026's
    partner's page of what was bought and sold (#300).**
  - **Open decisions, "Counting a shelf":** branch 5.
  - **Open decisions, "Partner sites collide with our own":** the
    place made here has no code, so the index it names is not met.
  - **#702, #703, #704, #707, #709, #711, #697, #852, #504, #164,
    #705, #828, #699, #641, #640, #611 and #649's 37 and 38:** screens
    and lines this branch does not change.
- **Found while checking:**
  - **Out is taken twice:** Reorder's status and Home's count for out
    of stock, and the stock card's Out. Returned and Came back are a
    customer's goods, Send back to a return authorization's site,
    Ship back a supplier return's, Ship out Inventory's. The plan's
    title, out and expected back, is no screen's word.
  - **Value is kept by item or lot, never by place**
    (`valuation_pools`), so a move to another party's place changes
    no money.
  - **A place marked not available cannot be the source of a shipment
    or a sample** (ADR-042, in the stock service): a close as handed
    out leaves from such a place, so the rule gains one exception.
  - **No ISO standard sets a lending workflow.** The references are
    production systems' practice, ISO 9001's clause 8.5.3 for
    borrowed goods, and the accounting rule that goods at another
    party's stay in the owner's inventory until sold.

## Decision — a place that stands for whoever holds the goods (R1, Q3a)

Goods with another party sit at a place of their own in the locations
tree: a site the application makes, one for each partner the first
time goods go to them, and one for the organization's own people,
used when a record names no partner (a show, a sales car). A new
column on `locations` says which of the two a place is, null for
every ordinary place, and a partner's place carries `partner_id`,
ADR-030's column, used for the first time. The place has no code, is
marked not available, and reads "With" and the partner's name, or
With our own people.

- **Its stock is the organization's own:** On hand, in Stock value at
  the same cost, in a lot's trace and in a recall.
- **It is never usable,** by ADR-042's rule for a place not
  available: not held for a sale, not offered by Ship from, a pick
  list or a release, and not counted in Left.
- **Only a record moves stock in or out of it.** Move, Receive,
  Correct the count, Count it in, Ship out, Send sample, a run's
  place, Deliver to and Send back to each refuse it on the server,
  and no picker offers it. Locations lists these places apart, with
  no Edit, Retire or Add inside.
- **The two figures cannot drift:** what the records say is still
  with a holder, and the stock at that holder's place, are held equal
  by a test that walks every record (E10).

Open decisions' "What a site is for" warned against a label a query
filters on. This column is that label for one purpose, decided here:
the pickers leave such a place out, and the not-usable line reads it.

## Decision — a lent record names items; the lot is chosen when the goods leave (R2, R3, D7a, Q4b)

A lent record has two moments, as a supplier return has. It is
raised, and nothing moves; then it is handed over, and stock moves to
the holder's place. The first board drew the lot at the raise. The
maintainer's reading of it was right: whoever asks for goods knows
the item, and the warehouse chooses the lot. So:

- **Raising names items and quantities,** with who holds them, why, a
  contact, the day expected back, their reference and a note. Beside
  each item it says what is free now. More than that is one amber
  line, never a refusal, since what is on the shelf on the day of
  hand-over decides. A raised record holds no stock.
- **The main way in is the side menu's Lent and borrowed** and its
  Lend… button. Lend… in a Stock row's Actions and on a lot's page
  fills the item in; from a lot's page, that lot is proposed first.
- **Hand over chooses lots and shelves.** From the site chosen, the
  application proposes each line's lots earliest expiry first, as an
  order's Ship does (ADR-097), never an expired one. The person may
  choose by hand, and then an expired lot or a place not available
  may go: a broken unit leaves quarantine for repair this way.
- **Hand over is once and whole.** Where less is there than was
  raised, it is refused at that line, saying how much can go; the
  record is edited first.
- **Stock held for a confirmed sale or issued to a run is refused,**
  by the figures a hand-out and a ship back read (ADR-045, ADR-098):
  a plain Move into quarantine leaves the orders after it short, and
  a hand-over must not. The refusal names the item, how many can go
  and the orders or the run in the way.
- **Received by** is the name signed on the paper, typed at
  hand-over and corrected after, as Picked by is (ADR-097).
- **Raise and hand over now** adds the lot step to the raise dialog
  and saves both in one transaction. It may drop.

Its statuses are four: To hand over; Lent; Closed, once nothing is
still with the holder; and Cancelled, only from To hand over. Partly
back is worked out, a lent record with something back, as an order's
Partly received is. The record is numbered by a series of its own.

## Decision — take back in parts, and every posting can be undone (R4, E1, E7, E11)

Goods come back on several days, so Take back records each return: for
each line how many, their condition, Good or Damaged with what is
wrong, and the shelf, a place not available proposed for Damaged.
Each lot moves back from the holder's place as a move that names the
record. Still with them is lent less back less closed, worked out by
the server.

- **Undo hand-over** puts each lot back on the shelf it left and the
  record back to To hand over, while nothing is back or closed.
- **Undo the last take-back** sends that take-back's goods to the
  holder's place again, so a wrong number is recorded again.
- **Each undo names the movements it reverses** (#825's 31), never
  matched by the order of their times.
- **A save takes the record's row locked first,** so two take-backs
  sent at once, or a take-back and a close, cannot count the same
  unit twice.

Both undos are moves between places, so neither changes a value.

## Decision — what will not come back is closed, at the value that left (R5)

A record never stays open on goods that are gone. Close what will not
come back… asks, for each line's rest, which of two it is:

- **Lost or damaged:** a correction out of the holder's place, its
  detail Lost or Damaged and its note required, as Correct the count
  writes one.
- **Handed out:** a sample out of the holder's place, as Send a
  sample writes one, its recipient the holder. A show's giveaways are
  this.

Each names the record, and leaves at its pool's cost (ADR-048).
Closing needs `stock.adjust`, the right that corrects a count.
ADR-042 refuses a place not available as the source of a sample; a
record's close is its one exception, since the goods already left the
building on a record.

Tried to the cent before it was written, an item without lots, 10
received at 5.00 and 10 more at 6.00, 4 of them lent:

| Event | Units | Stock value |
| --- | --- | --- |
| Both receipts | 20 | 110.00 |
| 4 handed over | 20 | 110.00 |
| 1 of them closed as lost, at 5.50 | 19 | 104.50 |
| The undo | 20 | 110.00 |
| Or: 10 more received at 7.00 before the undo | 29 | 174.50 |
| Then the undo | 30 | 180.00 |
| 3 taken back | 30 | 180.00 |

The undo brings back the value that left, 5.50, not the day's
average, which would give 180.52 in the last case: 180.00 is what the
pool holds had nothing gone. A cost set late follows a closed unit as
it follows any stock that left, and the undo brings back what the
close took with every correction since, by the rule ADR-098 wrote for
Undo ship back: with 10 received at no price, 1 closed as lost and
the cost then set at 5.00, the 1 takes 5.00 of the 50.00, and its
undo brings 5.00 back.

## Decision — lent is a part of Not usable, each part with its quantity (D3a, #646)

A code's on hand splits into usable and four reasons it is not:
expired, issued to a run, at a place not available, and lent. Stock
at a holder's place counts under lent and never under the third. The
line gives each part's quantity, "37 not usable: 24 expired, 1 at a
place not available, 12 lent", which #646 asked of it before this
ADR. The split is worked out when a page reads it, and usable is
unchanged, so the kept counts' rule keeps its version (ADR-095).

## Decision — expected back, moved with a reason, and late (R6, E2, E8)

A lent record has one day expected back. It is late from the day
after, counted in the organization's days (ADR-072), and says "3 days
late" on its list, its card and its own page (#479). Move the day…
asks for a reason; each change is in History, and the list says how
often it moved. The list's quick filters are Late and Due back within
7 days, each saying what it counts, the longest late first. Home's
panel of what is late counts late records, lent and borrowed, by the
same read as the list's filter.

## Decision — borrowed goods are a record outside stock (R7, Q2a, E6, E12)

Another party's goods kept here never enter stock: no movement, no On
hand, no value. ADR-042 decided that what was never the
organization's stays out of the ledger, and a zero-cost receipt would
pull an item's average down. A borrowed record says from whom, why
(to use, to repair or test, to show, other), what, as an item or a
few words, how many, a lot or serial in words, where it is kept, its
condition on arrival and the day to give it back. Give back records
each part going home. Lost or damaged here records what happened and
the day the owner was told.

That is what ISO 9001's clause 8.5.3 asks for property that belongs
to a customer or a supplier: it is identified, its condition
verified, it is kept safe, and its owner is told of a loss or
damage. Large systems go further and keep such goods as stock of
another owner at no value; that is deferred with consignment in,
which has the same shape.

## Decision — a paper that says the goods are still ours (R9, E5)

Goods on loan is the ninth document the renderer draws (ADR-071,
amended). It carries the record's number and date, From and Held by
with their addresses and the contact, why, the day expected back,
each item with its lot, expiry and quantity, one line saying that the
goods remain the organization's property and are lent, not sold, and
a signing block for Handed over by and Received by. It has no prices,
so whoever may see the record may print it. It prints in the holder's
document languages, a label in each and its value once. Before
hand-over it lists items alone; after, their lots; and once anything
is back, Back and Still with you beside each line, so one paper is
also the holder's statement.

## Decision — two series, and the words (Q1a, D6)

A lent record takes `LN-` and six digits, a borrowed one `BW-` and
six digits, each a series of its own with no reset (ADR-073,
amended).

The words are the canvas rows': Lent and borrowed for the page, Lent
and Borrowed its tabs; Lend…, Raise, Hand over, Take back…, Close
what will not come back…, Move the day…, and the two undos; To hand
over, Lent, Partly back, Closed, Cancelled; Held by, Expected back,
Still with them, Received by; Record borrowed goods… and Give back….
In Chinese, 借出 and 借入, 交出, 取回, 归还 for what the organization
gives back, 结清, 改期. Each was chosen against a word the application
already has: never Out, Returned, Came back, Send back or Ship out;
never 收回, which revokes an invitation, nor 到期, which is a lot's
expiry. The glossary takes them with the step that writes the
messages.

## Decision — no new permission (A3)

Seeing the records is `stock.view`. Raising, changing, cancelling,
handing over, taking back, moving the day and their undos are
`stock.move`, whoever moves stock. Closing what will not come back,
and its undo, are `stock.adjust`. A borrowed record follows the same
three. A role without a right does not see its control, and the
nearest line says whom to ask (#851).

## Decision — what may drop, and when (R14, D4a)

R14's parts are built after everything else and before the reviews,
in the order given. Any not reached when the branch's last planned
day comes, 12 December 2026, is left whole, and the as-built marks it
deferred with its issue.

## Decision — branch 4, consignment, on the same model (D2b)

Goods at a retail store are stock at that partner's place, the
organization's own until sold. Its four moves are the ones production
systems name: sent to the store with no invoice; reported sold, a
sale shipped from the store's place and invoiced; returned after a
sale, credited; and taken back unsold. A lent unit its holder keeps
and buys is the second move. Branch 4's playback decides the rest and
amends this ADR.

## Decision — how it behaves

Its boards are the canvas's rows "借出与借入 第一版 · Lent and
borrowed v1", five of them: the flow and its words, the Lend dialog,
the record's page with Take back and Close, the list with Home, Stock,
Movements and a lot's page, and Borrowed with the paper; and "第二版 ·
v2", one board that corrects v1's second for D7a: the side menu
first, items at the raise, lots at Hand over.

| Where | You do | What happens | You land | Back |
| --- | --- | --- | --- | --- |
| Lent and borrowed, Lent | Press Lend… | The dialog opens, empty | The dialog, focus on Held by | Cancel or Escape: the list, focus on Lend… |
| A Stock row's Actions, or a lot's page | Lend… | The dialog opens with the item filled in | The dialog, focus on Held by | Cancel: the page and its row |
| Lend | Press Raise | The record is raised with its number; stock is unchanged; the message says nothing has moved yet | The record's page, focus on its title | The browser's Back: the list |
| Lend | Ask for more than is free now | One amber line under the quantity; Raise still works | The same dialog | — |
| Lend | Choose a day already past, a retired partner or an item twice | Refused at its field, nothing saved | The same dialog, focus on that field | — |
| The record's page, To hand over | Hand over… | The dialog opens, each line's lots and shelves proposed | The dialog, focus on Take from | Cancel or Escape: the page, focus on Hand over… |
| Hand over | Press Hand over | Each lot moves to the holder's place; the record reads Lent | The record's page | The browser's Back: the list |
| Hand over | Press Hand over with less on the shelf, or with stock held | Refused at that line, nothing moved; it says how much can go and what to do | The same dialog, focus on that line | — |
| The record's page, Lent | More, then Undo hand-over | Asks why; each lot goes back on its shelf | The record's page, To hand over | — |
| The record's page, Lent | Take back… | The dialog opens with each line still with them | The dialog, focus on the first quantity | Cancel or Escape: the page, focus on Take back… |
| Take back | Press Take back | The goods move to the shelves named; the figures change; at none still with them the record closes | The record's page | — |
| Take back | Ask for more than is still with them | Refused at its field, saying how many are | The same dialog, focus on that quantity | — |
| The record's page | More, then Undo the last take-back | Asks why; its goods go back to the holder's place | The record's page, its figures as before | — |
| The record's page | More, then Close what will not come back… | The dialog asks lost or damaged, or handed out, with a note | The dialog | Cancel or Escape: the page |
| Close what will not come back | Press Close | The rest leaves stock at its cost; at none still with them the record closes | The record's page | — |
| The record's page | More, then Move the day… | Asks the new day and why; History gains a line | The record's page, its late chip read again | Cancel: the page |
| The record's page | Print | The PDF opens in a new tab | The PDF | Close the tab |
| Lent and borrowed | Press Late | The list shows the late records, the longest first; the address keeps the filter | The list | Back: the list as it was |
| Lent and borrowed | Open a row | The record's page | The record's page | Back: the list as it was, its scroll and focus on that row |
| Home's panel of what is late | Open its line for lent records | The list, Late chosen | The list | Back: Home |
| Lent and borrowed, Borrowed | Press Record borrowed goods… | The dialog opens | The dialog, focus on From | Cancel or Escape: the list |
| Record borrowed goods | Press Record | The record is saved with its number; stock is unchanged | The borrowed record's page | The browser's Back: the list |
| A borrowed record's page | Give back… | Asks how many of each line | The dialog | Cancel: the page |
| A borrowed record's page | More, then Lost or damaged here | Asks how many, what happened and the day the owner was told | The dialog | Cancel: the page |
| Stock, a code opened | Open a place that reads With… | The record that holds those goods | The record's page | Back: Stock, the row still open |

Each row is a browser test. The five states of the list, the record's
page and the Hand over dialog are drawn only where they differ from
the design language's States section; the list's empty state says
what the page is for and offers Lend….

## Considered and not done

- **Stock that leaves and comes back, a movement out and one in.** It
  reads simply and is wrong twice: the goods are still owned, so
  Stock value would fall while they are away, and what comes back
  would land at another day's cost.
- **One place for everything lent,** the holders read from the
  records alone. No picker to guard, but "what does Acme hold" would
  be a sum over records with nothing in stock to check it against,
  and a count sheet could not list one holder's goods.
- **The lot chosen at the raise (D7b).** The first board drew it; it
  asks the person who knows least about lots to choose one.
- **One moment only (Q4c).** It loses the paper printed before the
  goods leave, and the request made before the warehouse acts.
- **Borrowed goods in stock at no value (Q2b).** It touches value,
  usable stock and the kept counts, about two more days, and is
  consignment in's foundation, which December leaves out.
- **Every record names a partner (Q3b).** A show's organizer would
  become a partner nobody buys from or sells to.
- **A new movement reason for lent goods.** A reason's facts sit in
  about twelve places (#825's 52). A move that names its record says
  the same, and Movements words it by its action.
- **Lent inside "at a place not available" (D3b).** A reader would
  take goods at a customer's for quarantine.
- **A scheduler outside GitHub for the backups (D5b).** It needs a
  token kept at a third party, and nobody looks after it from
  January.

## Deferred — each with what brings it in

- **Sold while lent, and consignment out.** Trigger: branch 4.
- **Consignment in, and borrowed goods as stock of another owner.**
  Trigger: borrowed goods that must be moved between shelves, used in
  a run or counted on a sheet; or the first supplier's goods held and
  paid for when sold.
- **Serial numbers.** Trigger: the first lent equipment that must be
  told apart unit by unit.
- **An approval before a hand-over, or before a close above a
  value.** Trigger: an auditor, or a paying customer, asking, as for
  ADR-093's second person on a large correction.
- **A right to ask for goods without the right to move stock.**
  Trigger: the first person without `stock.move` who must raise a
  record.
- **Photos of the goods' condition.** Trigger: files that attach to a
  record.
- **An organization's own reasons, a default period, and its own
  terms on the paper.** Trigger: the first one that asks.
- **Reminders by email, and emailing the paper.** Trigger: an invoice
  emailed to a customer, which settles mail to a typed address.
- **Lent stock due back counted as Coming.** Trigger: a buyer who
  reorders while enough is due back.
- **A hand-over in parts, and a pick list for it.** Trigger: the
  first record whose goods leave on two days.
- **Money on a loan:** a deposit, a fee, a repair's cost added to the
  item's. Trigger: payables.
- **A site typed by hand marked as a partner's.** Trigger: the first
  contract manufacturer whose stock must be told from the
  organization's own sites.
- **The holder's statement confirmed at a count.** Trigger: branch
  5's count sheet.
- **A scheduler outside GitHub for the scheduled runs (#723).**
  Trigger: the first real customer's data.

## Consequences

- **A new module, `loans`,** with tables for lent and borrowed
  records and their lines, take-backs and closes; each carries the
  organization, so each is in its export and goes with its deletion.
  Its area label is made with its first step, and this ADR's `areas`
  gains it in the as-built.
- **One column on `locations`, and two checks widened,** the
  numbering's document types in two tables. Each migration is
  followed by `npm run migrate:all`, then each volume database.
- **`npm run api` adds routes, a part to a code's figures, a field to
  a location and two record kinds** to search and Recently opened.
  The as-built says whether the API revision rises.
- **The stock service's rule for a place not available gains one
  exception,** a record's close, and every route that takes a place
  refuses another party's. `docs/rules/stock.md` takes both, and the
  new module gets a rules file of its own.
- **Every write is audited,** a reason and a note out of the payload.
- **The seeds grow:** the demo gains a lent record late, one partly
  back, one for repair at a supplier, one with our own people, and a
  borrowed record; the volume seed gains records and their moves. The
  list, the record's page and Hand over are timed at large beside two
  controls, on a quiet Mac, and Stock's and Movements' reads are
  timed again.
- **The reviews walk the journey that reads stock, and a new one for
  goods lent,** named in the brief from the walkthrough skill's list;
  the cloud review is run once on this branch, for its stock logic.
- **The build order,** each a commit or a few, the brief's steps: (1)
  this ADR, its seven amendments, the handoff and the runbook's line;
  (2) the dependencies; (3) the pictures before; (4) the inventory of
  every route and picker that takes a place, every reader of the
  not-usable split, and every place a record kind is listed; (5)
  another party's place on the server; (6) one reader of places on
  the client, the pickers and Locations; (7) the tables, the two
  series, and raising, changing and cancelling; (8) Hand over, its
  undo and the test that walks every record; (9) Take back and its
  undo; (10) the close, its undo and the cost's tests; (11) the
  reads, with `npm run api`; (12) Borrowed on the server; (13) the
  paper; (14) the list on the client, and Home's panel; (15) Lend,
  the record's page and Hand over; (16) Take back, Close, Move the
  day and the undos; (17) Borrowed on the client; (18) everywhere
  else it reads; (19) the browser tests; (20) the seeds; (21) the
  timed step; (22) Help, the rules, the glossary, the manual checks
  and the journey; (23) to (26) what may drop; (27) the pictures
  after; (28) the maintainer's look; (29) the dependencies again;
  (30) the reviews; (31) the as-built; (32) the merge and what
  follows it.

## Amendment (December 2026) — as built (#883)

Built on 9 to 11 December 2026 (Vancouver) on `adr-099-out-and-back`,
from `main` at 88597ce5, by its brief, versions 1 to 22, in the ignored
`tmp/adr-099-out-and-back/`: 122 commits and this as-built, pull
request #883, the last two after CI's burn-in on it. Fifteen migrations, 0102 to 0116, and the API revision
from 8 to 9 (S14a). The new module `loans` joins this ADR's areas.
Every decision above stands except where this amendment says
otherwise. A choice made while building has a letter of its own, S1a
to S68a; a finding of the first reviews is "review N", of the second
review "second review N", of the cloud review "cloud review CN"; K1 to
K34 are what the steps left for the reviews.

### The requirements

| R | Outcome | What differs from the table above |
| --- | --- | --- |
| R1 | Met, and changed | Locations lists the holders' places under With others (S26a). A holder's place is named by its holder in the reader's language wherever the server reads it, Movements, its export, the Lot view's CSV and the refusals among them (review 57, second review 6). "Set apart" and "with a holder" are named once in `usable-stock.ts`, since a reader that meant the first read both and Ship back proposed a holder's pile (reviews 1 and 47) |
| R2 | Met, and added to | Lend… sits on a place's or a lot's row, never the item's, and keeps that place and that lot as asked for, holding nothing (S18a, S30a). Lend's item list says what is on hand on each row (S33a). A line that History names keeps its item and cannot be removed (S46a, S47a) |
| R3 | Met, and changed | Take from lists only places that hold the goods, with how much each can hand over, the best chosen (S27a), in three kinds of row (S32a). Stock held for a confirmed sale is said before the button, which stays off (S39a), with order numbers only for a reader who may open orders (S55a). By hand, each line says how much is chosen, and Hand over waits until each adds up (second review 4). A refusal names its line and lot by code, not by its words (review 11). One hand-over takes from one site (S35a) |
| R4 | Met | Edit can no longer erase an undone step: the parts' keys to their line are `restrict` (0115, review 2) |
| R5 | Met, and changed | Close offers Lost, Damaged and Handed out. Only Undo close names the movements it reverses, in `reverses_movement_id` (S13a); Undo hand-over and Undo the last take-back are moves back between the same places, which name their record (review 46) |
| R6 | Met, and added to | Home's panel of what is late counts late lent and borrowed records in two lines; two tiles, Lent and borrowed · Lent and · Borrowed, each opening one filter, are hidden until shown (S1a, S16a) |
| R7 | Met, and added to | A borrowed record's Edit, Cancel, Move the day, Undo the last give-back and Undo lost or damaged, each asking why (S19a); its list has a Lost or damaged column |
| R8 | Met, and added to | The list filters by partner; a lent record's History keeps every step that was undone, marked undone, with its undo and why beside it (S29a; 0114, 0116). Edit that changes nothing writes no History (cloud review C1, S62a) |
| R9 | Met, and changed | The two signing blocks are stacked, as #739's shared piece prints them, where the first board drew them side by side (S44a). A borrowed record has its paper too, Borrowed goods (ADR-071, amended) |
| R10 | Met | A partner's page lists its open records (S22a). Place names are links where this branch changed a screen (#853) |
| R11 | Met | Manual checks MC-4601 to MC-4671; the journey `lend`. Timed at large on `foundation_perf_large_099` (S21a), seeded with loans in 173.2 minutes; one read is a known miss, below |
| R12 | Met | With this amendment |
| R13 | Met | Each in the pull request: #631, #282, #714, #825, #646 and #307 are "Part of", with #479 and #851 |
| R14 | Met, none dropped | Raise and hand over now, the partner's page, the borrowed paper, Home's tiles, #855, #853, the value lent at cost and the bell's notice |

### Choices made while building

| Choice | What was chosen |
| --- | --- |
| S1a, S15a, S16a | Home: two tiles, Lent and borrowed · Lent and · Borrowed, each opening one filter, hidden until shown, and the late records as two lines of the panel of what is late; a third tile, for To hand over, deferred |
| S2a | Move to another lot is refused at a holder's place; Start tracking lots puts lent goods in the start lot and writes it onto what the record says left |
| S3a | One check for a site of the organization's own, on the new column, for every one-site default and Getting started |
| S4a, S7a | Reorder's opened row names lent stock left out and the first day it is due back, or late back since |
| S5a | A lot that expires while lent counts as expired, its row linking the record |
| S6a, S11a | Hand over leaves out a lot that expires before the day expected back, by `shortDated`, ADR-097's one test; a lot whose printed day is that day is proposed |
| S8a | Where too few lots last, the line is proposed short and the rest chosen by hand |
| S9a, S26a, S45a, S57a, S61a | The words of the canvas rows v3 to v12 and their notes |
| S10a, S20a | Each timed round recorded the busiest processes; the editor's Playwright test server was stopped first |
| S12a | Move the day… shows one amber line for each lot still with the holder that expires before the new day, and never refuses |
| S13a | `stock_movements.reverses_movement_id`: nullable, never the movement itself, unique where set, written by Undo close alone |
| S14a | The API revision 9; a record kind a reader does not know is left out of the lookup and Recently opened, and Movements prints its document as text |
| S17a | The two coverage tests fixed before the steps went on |
| S18a, S30a | The lot and the place a record was raised from are kept as asked for, hold nothing, and are proposed first at Hand over |
| S19a | The borrowed record's corrections, each asking why and in History |
| S21a, S42a | The fresh large volume in a database of its own; one timed round at large after the last fixes |
| S22a | A partner's page lists its open records, Lent to them and Borrowed from them, up to five each, the late first |
| S23a, S24a | A holder's place's rules stay in `docs/rules/stock.md`; the export's README names the loans tables |
| S27a, S32a, S34a | Take from as Ship from: places that hold the goods, a site whole where two places inside it hold some, and By hand only for stock the proposal may not take; the sentence under it, and under Ship from, says first what is listed |
| S29a, S41a | Nothing undone leaves a lent record's History; an undone hand-over is kept in one table |
| S33a | Lend's item list shows what is on hand, the empty items last and still chosen |
| S39a, S55a | Held stock said before Hand over's button, a third reason a line is short; held orders named only to a reader with `orders.view` |
| S40a | A role that may not see partners keeps its permissions; the picker says so and who can |
| S44a | The papers' signing blocks stacked |
| S46a, S47a | A line History names keeps its item; its Remove is off, with the reason beside it |
| S59a, S64a | Take from's places read ships as a known miss, #882 |
| S60a | A partner's See all opens All |
| S62a | A borrowed Edit that changes nothing writes no History |
| S65a | One person in two organizations stays as ADR-077 deferred it |
| S67a | The rail's links stand 1 px apart and its headings 4 px under the group above, so every link stays above its foot at 1440 × 900 with Lent and borrowed; a unit test counts the links, 22 at most |
| S68a | The browser suite builds under the default product name on the Mac as on CI |
| S25a, S31a, S36a, S37a, S43a, S49a, S53a, S54a | How the work was checked, reviewed and fixed, below |
| S28a, S35a, S48a, S50a, S52a, S63a, S66a | Left, each with its issue, below |

### Where it differs from the decisions and the boards

- **Each undo naming what it reverses** is Undo close's alone (review
  46). The two moves back name their record and need no link to a
  movement; a link for every undo is not built.
- **Home** has two tiles (S16a), where the board drew one tile with
  two lines, since a tile opens one filter whose rows are its count.
- **Close what will not come back…** offers three answers, Lost,
  Damaged and Handed out, where the board drew two.
- **Take from** is not the first boards' choice of a site: the rows
  "借出与借入 第八版 · Lent and borrowed v8" and "第九版 · v9" draw it
  as built, and "第十版 · v10" stock held for a confirmed sale.
- **The value lent** is what is still with the holder at today's pool
  cost, equipment counted, for a reader with `costs.view`.
- **The bell** tells whoever may move stock, one notice for each kind;
  the first check after a deploy tells every record already late, once.
- **A place's link** is named by the place it shows; "Movements at
  {place}" is its description (review 31).
- **The canvas rows "借出与借入 第三版 · v3" to "第十二版 · v12"** draw
  what building and the reviews settled, each beside what came before.
  A green note beside a board holds its words as built.

### Known limits, each with its home

- **Take from's places read** read 508 ms at p95 at large, against
  300, working the proposal out once for each place, 261 statements. It
  was a known miss (ADR-082), #882, and ended on 11 December 2026 with
  one read for every place, 49 ms: the two amendments below (#885).
- **The lookup by a lent record's number** reads 230 ms at p95 at
  large, against 300. The time is the close-match pass over orders,
  lots and items, not the lent records (review 17); a trigram index was
  tried and gave nothing. Watch: past 250 ms, skip the close pass when
  the exact pass finds an exact match. It read 251 on 11 December:
  #884.
- **The plan check explains a close-match probe at 0.6,** not the 0.3
  the service sets, and so under-reports it (#872).
- **Lend's on-hand read** reads 162 ms at p95 at large, from stock
  levels, since the kept counts hold no on-hand figure; the list with
  the value lent 90 ms. Both inside their budgets.
- **One hand-over takes from one site** (S35a); goods at two sites need
  a Move first, or two records. Help says so.
- **Our own people** is one typed field, a name and a place (#871).
- **A typed description on a line History names** cannot be corrected;
  the record is cancelled and raised again.
- **A partner's See all** opens every status: the list's filter holds
  one (S60a; #873).
- **Locations' With others rows** are plain text, with no figure and
  no link, and a holder with nothing now stays listed (S66a; #873).
- **The rail has room for no more links** at 1440 × 900 under a foot
  of two lines, 12 px to spare: a 23rd waits for one Settings page
  (#513), and `client/src/layout/side-nav.test.tsx` counts them.
- **Hand over's table by hand on a phone** runs off the screen (#880).
- **A lot's trace** reads "Received by 1 partner" where only the
  organization's own people received it (#881).
- **Ship back's held refusal** says to choose another lot, which helps
  only where it is set apart (#878).
- **An export's audit record keeps the words typed in its search**
  (#879).
- **Migration 0106** checks its key and index on `stock_movements` in
  the migration itself: harmless at production's size, a `NOT VALID`
  first at real volume.
- **The late notices wait while the free web service sleeps,** as every
  hourly job does.
- **37 of the branch's 56 foreign keys have no index,** all on small
  tables: listed on #277.

### The reviews

Five reviews on 10 December, at 1bbe8ba7, found 76, with K1 to K29
checked: two bugs (Ship back proposing a holder's pile, and Edit
erasing undone steps), and four majors from the panel on this branch's
screens. They were fixed in two runs, 48 commits, each with a test that
failed first. The second review and the cloud review, on 11 December,
read those fixes: the second found 1 must fix (an item held in full
read as By hand only), 14 should fix and 14 worth considering, the
cloud review 6, two of them new (C1 and C4). The last prompt fixed
them, 36 commits. Filed: #871 to #882. Comments went on seven older
issues: #277, #308, #622, #697, #706, #851 and #873.

### Checked

- **The full verify passed** after the last commit, on its one retry,
  in 37.6 minutes: the first run stopped at two Linux WebKit specs
  whose page never passed the app's logo, and which had passed an hour
  before on the same code. Server 2,026 end-to-end tests, Chromium 852,
  the coverage specs 52.
- **The panel walked** `stock` and `lend`, six walkers, every task
  finished.
- **Timed at large,** the Mac quiet and both controls level with step
  21's: step 21's 99 reads within their budgets; after the last fixes,
  Hand over's proposal 65 ms, Lend's on-hand list 162, the list 90, a
  partner's page 15, the lookup 230, and Take from's places 508, the
  known miss.
- **The cloud review** takes at most 500 files and 8,000 lines, so it
  read the fixes' range, 145 files, in a throwaway worktree with the
  generated files as at the review's commit.
- **CI's burn-in** on the pull request failed the rail at 1440 × 900 in
  both colour schemes: Settings' last link 17 px under the foot, which
  CI's default name takes to two lines. The Mac's runs had passed under
  the maintainer's shorter name, and failed the same way with the name
  left empty. The two commits after it (S67a, S68a) were checked on the
  Mac by the rail's test in both schemes, the layout's unit tests and
  `scripts/verify.sh --quick`, then by CI.

### How it was built

The building steps, 2 to 29 and 33 to 41, ran about 15 hours by the
loop's clock, on Opus and Sonnet by the table in `docs/engineering.md`;
the large seed, 173.2 minutes, was the maintainer's. Steps 37 to 41
were added while building: 37 to run the whole suites before the
reviews, 38, 39 and 41 for what the maintainer's two walks of the built
screens found (S27a to S34a), and 40 for nine browser tests left behind
the product since steps 11, 15, 23 and 25, which no step's own checks
ran. The reviews' fixes ran in three prompts. Twice a
commit went in before its verify passed, each mended at once; a check
that refuses it waits for the pull request of S38a.

## Amendment (December 2026) — Take from's places in one read (#882)

Take from's places, `GET /lent-records/:id/hand-over/places`, read 508
ms at p95 at large against their 300 on the branch's last timed round
(S42a), and shipped as a known miss (S59a): #882, ceiling 600 ms, to 12
December 2026. The date is judged by the run's day in UTC, so the miss
holds until 5 pm on 12 December in Vancouver.

The read runs Hand over's whole proposal once at each place that holds
some of the record (`placesFor` in
`server/src/modules/loans/hand-over.service.ts`): 261 statements for the
eight-line record at large. The plan check of 11 December summed those
statements' execution at 98 ms with no load beside them, so most of the
508 ms under ten connections is the round trips and the work around
each. The cost grows with the number of places.

The maintainer confirmed the requirements on 11 December 2026, before
drafting, and chose each decision below as recommended (Q1a, Q2a, Ea
and S1a).

### Requirements, as confirmed

Each names its step in the brief, and the as-built marks each met,
changed or deferred.

| R | What | Done when | Step |
| --- | --- | --- | --- |
| R1 | The read's time is measured first, at large | The step says how much is round trips and how much the slowest statement, from the plan check's probe and one timed round beside two controls | 3 |
| R2 | Take from's places come from one read for every place, built from the stock rules already written once, as Ship from's are | The read no longer runs the proposal once for each place | 5 |
| R3 | Every figure stays the proposal's own | A generated test compares each place's figures with the proposal read at that place, the held, expired, not-lasting, asked-for, set-apart and nested cases among them; the eleven written tests pass with no expectation changed | 4, 5 |
| R4 | The loop cannot come back | A test counts the read's statements with the goods at two places and at twelve: the same number | 5 |
| R5 | The read is inside its budget, with headroom | The median of three rounds' p95 at large is 240 ms or less, the Mac quiet, the two controls level | 7 |
| R6 | The known miss goes with the fix | Gone from `server/perf/scenarios.ts`, its test and the perf README in the commit that holds the figures; from this ADR's known limits and the handoff's Dates in the as-built | 7, 10 |
| R7 | Which places are listed is said once, by the server (may drop) | Each place says whether it is listed; `client/src/loans/take-from.ts` keeps no copy of the rule; the browser tests pass unchanged | 6 |
| R8 | Nothing a person sees changes | No new words and no migration; the API's document gains one field and loses none, the revision still 9; the whole server suite and the browser suite pass | 5, 6, 8, 9 |

- **Assumptions:**
  - A1: this amendment is the first commit of `fix-882-places-read`,
    from `main` at 51d08372, with the handoff.
  - A2: before and after are timed on the same day, on the same
    volume, `foundation_perf_large` (seeded with loans on ADR-099's
    branch as `foundation_perf_large_099`, renamed on 11 December),
    beside the two controls of 10 December, `GET /orders (open)` at 11
    ms and `GET /products` at 63 to 64. A "before" round run from 5 pm
    on 12 December in Vancouver reads this one read as failed, as
    expected, and gates nothing.
  - A3: the lines typed before a record exists
    (`POST /lent-records/hand-over-now/places`) use the same read, so
    the same tests hold them.
  - A4: no migration, no seed, no new words, no manual check, no
    pictures and no walkthrough panel, since no screen changes.
  - A5: the dependencies taken are those 7 days old on the day; the
    pins are kept.
- **Not included:**
  - N1: Ship from's own listing rule, which its client still holds: an
    issue of its own, filed with the as-built.
  - N2: #874's other items and the other open issues of `loans`:
    #874's own trigger is branch 4.
  - N3: an index, unless a step has tried it on the large volume first.
  - N4: #873's "By hand only never says why": words, for the canvas.
  - N5: the lookup by a lent record's number, 230 ms of 300, which
    keeps its Watch.
  - N6: a cloud review: the two free runs left stay for branches 4 and
    5.
- **The questions' answers:** Q1a, the listing rule rides, marked "may
  drop". Q2a, the reviews by what can break, below. Ea, six
  enhancements, each written into a decision below; the first is
  changed in one point, said there. S1a, the read marks each place and
  drops none.

Checked before drafting, for the areas stock and loans, on 11 December
2026, from `scripts/adr-check.mjs` (79 open issues, 44 read whole):

- **Fired, and taken here:**
  - #882 whole, and #874's item 50, which is the same read, counted
    there at 297 statements before its cheap half was done;
  - #798's first bullet, as a rule for the new read: usable and expired
    are never written by hand again;
  - #649's 37 and its comment of 20 November, as rules for it: a
    place's name through the one shared gate, and the organization in
    every join.
- **Not fired, and left:**
  - #874's other items, the dead export in `take-from.ts` among them:
    its trigger is branch 4;
  - #873's row 20, which needs words;
  - #881, #870, #751, #695 and #310, `fix-now`, in other files; #875,
    #876 and #880, still to triage;
  - this ADR's Deferred, ADR-051's Watch and Open decisions: none
    names this read.
- **Found while checking:**
  - no volume database was still before migration 0106, so its lock was
    timed another way (Consequences);
  - #751 is open: the weekly Performance run judges nothing, so the
    Mac's rounds are this read's only proof;
  - the read for typed lines is not sent the place asked for, which
    decided S1.

### Decision — every place's figures by one read (R2, R4)

- `placesFor` finds its candidate places as it does today, then reads
  each one's figures for each line in a fixed number of statements,
  whatever the number of places: what the place can hand over, what is
  there to choose by hand, and whether any of it is within the
  proposal's reach.
- It is new code beside the proposal, in a file of its own, as
  `orders/ship-from.ts` stands beside Ship. The proposal
  (`proposalOf`), Hand over and the stock module's pick are not
  changed. So a mistake in the read shows a wrong figure in a list and
  cannot move stock wrongly: Hand over still proposes, checks and
  writes by the code it has.
- Each figure follows the proposal's rules, each taken from the piece
  that already holds it and none written a second time: the walk, a
  place with the places inside it marked available; a lot not expired,
  and lasting until the day back; what confirmed sales leave free; and
  a place available or set apart.
  - An untracked line hands over what its walk holds, up to what the
    line may take.
  - A tracked line counts the lots not expired that last until the day
    back; the others are there by hand only.
  - A lot asked for counts first, for as much as the walk holds of it,
    expired or not; the rest of the line comes from the other lots.
  - No more of an item's usable stock goes than confirmed sales leave
    free; an expired lot asked for goes past them.
  - A place not available hands over nothing, and lists every pile for
    a choice by hand.
- All arithmetic in SQL (ADR-025); every join names the organization
  (ADR-058); a place's name through `placesSeen`.
- A test counts the read's statements, for goods at two places and at
  twelve, and holds the two counts equal.

### Decision — the proposal is the referee (R3, E5)

- A generated test makes a record and its stock, reads Take from's
  places, then reads the proposal at each place returned
  (`GET /lent-records/:id/hand-over?fromLocationId=`): what a place
  hands over of a line is the line less the proposal's shortfall
  there; what is there by hand is the proposal's piles added up; and a
  place is by hand only where none of them is within reach. Every
  exact place of the organization's own that holds some of the record
  is in the list.
- Its cases reach stock held by confirmed sales in part and in full,
  an expired lot, a lot that does not last until the day back, a lot
  asked for, expired and not, a place set apart, a zone and a site
  over several shelves, an untracked item, and a line with nothing
  anywhere.
- It is written and committed on the read as it stands, where it must
  pass: that proves the test itself. The new read then has to pass it
  unchanged.
- It is shown able to fail: each of five rules, the walk, expiry, the
  day back, the lot asked for and the holds, is taken out of the new
  read once, and the test goes red each time. That is shown in the
  step's summary and not committed.
- A case it finds is kept as a written test beside it, since a seed
  stops reaching its case once the generator changes (#714).
- The eleven tests of `server/test/lent-hand-over-places.e2e-spec.ts`
  pass with no expectation changed.

### Decision — fixed means with headroom (R1, R5, R6)

- Before any change, the plan check's probe "lent record: Take from's
  places, eight lines" and one timed round at large say where the time
  goes. If one statement holds most of it, the step stops for the
  maintainer, since one read would then not be the cure.
- After, three rounds at large at ten connections, the Mac quiet,
  judged by their median. The read counts as fixed at 240 ms or less,
  the headroom the typo lookup and Home were held to (ADR-051). Between
  240 and 300 the step stops for a decision; past 300 it is not fixed.
- The known miss leaves `server/perf/scenarios.ts`, its test and the
  perf README in the commit that holds the figures.

### Decision — which places are listed, said once by the server (R7, S1a; may drop)

- Today the read drops a place above the shelves where the proposal
  takes nothing, and keeps a site only where two or more places inside
  it hold some. The client then applies the rule for nested places
  again (`placesListed`, over `places-shown.ts`), and keeps the place
  asked for.
- Each place of the read gains `listed`: true for an exact place; for
  a place with places inside, by that nested rule, a place above only
  where it hands over more than any one exact place inside it, and of
  nested places handing over the same the highest alone; and true for
  a site the read gives. No row is dropped.
- The client shows a place that is listed, or the one asked for. That
  last part stays there: it is the person's own choice, not a fact of
  the stock, and the read for typed lines is not sent it.
- The client's cases for the listing become server tests first; then
  its copy of the rule and those tests go, in the same commit, with
  the rules file's two lines that cite them.
- A tab left open across the deploy ignores the new field and applies
  its own copy of the same rule to the same rows, so it shows the same
  list: no revision, and no reload.
- It is a commit of its own, before the timed step, so the three
  rounds time the code that merges. This changes Ea's first point,
  which put it after them. Not started by 3 pm on 12 December in
  Vancouver, it is left whole, and the pull request says "Part of".

### Decision — the reviews, by what can break (Q2a, E6)

- `/simplify`, `/code-review` and the performance section of
  `/production-readiness`. No walkthrough panel, since no screen
  changes, and no audit of the instruction files, since none changes.
- The second review, in a fresh session, reads the new read's file,
  `hand-over.service.ts` and `take-from.ts`: the new statement's plan
  at large, and the organization in each of its joins.

### Considered and not done

- **The stock module's pick taking many places at once,** so one piece
  of code serves the list and the proposal: it changes the code Ship,
  Release and Hand over move stock by, for the sake of a list's
  figures.
- **The proposal's rows read once and shared out in the server's own
  code:** quantities added up outside SQL (ADR-025).
- **Only the places the list shows worked out** (S59's third option):
  which are shown depends on the figures.
- **A later date, or a wider budget:** the read is a person waiting in
  a dialog.
- **Both reads run on the live site behind a switch, compared there:**
  nobody uses the live site yet, so the generated test stands in.
- **The rows dropped by the server, the read for typed lines sent the
  place asked for** (S1b): a request changes, and an old tab could say
  the place asked for holds nothing.
- **A timed run at large on every pull request:** the large seed takes
  173 minutes.

### Deferred — each with what brings it in

- **Ship from's listing rule said by its server too.** Trigger: the
  next change to Ship from's places.
- **A timed run at large on a schedule.** Trigger: #751's weekly run
  judging again, or the first real customer's data.

### Consequences

- **Server:** a new file in `server/src/modules/loans/` for the read;
  `hand-over.service.ts` calls it; `dto/lent-record-response.dto.ts`
  gains `listed`; two new test files and more cases in
  `server/test/lent-hand-over-places.e2e-spec.ts`.
- **Client:** `client/src/loans/take-from.ts` and its test,
  `hand-over-dialog.tsx`, and the generated API types.
- **Perf:** `server/perf/scenarios.ts`, `report.spec.ts` and the
  README lose the known miss.
- **Docs:** `docs/rules/loans.md`, the two lines that cite the client's
  tests; the handoff.
- No migration, no seed, no new words, no manual check. The API's
  document gains one field; the revision stays 9. No interaction table
  and no board: no screen changes.
- **With it, migration 0106's lock timed** on 11 December 2026, on a
  large volume of 2,122,123 movements: its locks on `stock_movements`
  were held 0.94 s, the key's check of the table 656 ms, the index 125
  and the check 154. No volume database was still before 0106, so the
  column was taken off and put back, timed, inside one transaction
  that was rolled back. The known limit above stands: harmless at
  production's size, `NOT VALID` first at real volume.
- Built on `fix-882-places-read`, in this order: this amendment, with
  the handoff; dependencies; the measure; the generated test; the
  read; the listing; the timed rounds; the suites whole; the reviews;
  the as-built.

## Amendment (December 2026) — as built (#885)

Built on 11 December 2026 (Vancouver) on `fix-882-places-read`, from
`main` at 51d08372, by its brief, versions 1 to 3, in the ignored
`tmp/fix-882-places-read/`: 13 commits and this as-built, pull
request #885. No migration, no seed and no new words; nothing a person
sees changes; the API's document gains one field. Every decision of the
amendment above stands except where this one says otherwise. This
branch's choices are lettered from S1a again, apart from #883's: in
this amendment S1a to S7a are #882's. A finding of its reviews is
"review N", of its second review "second review N".

### The requirements

| R | Outcome | What differs from the table above |
| --- | --- | --- |
| R1 | Met, and added to | Before, at large: 261 statements, 147.5 ms of the statements' own work (54.7 planning, 92.7 execution), the slowest 2.3 ms; p95 521 ms at ten connections. The round was run twice, since the first read a control 62% over while the Mac synced contacts. One request alone took 327 ms at its median, so no statement was slow: there were 261 |
| R2 | Met | The figures are one piece of SQL, `takeFromFigures` in `server/src/modules/loans/take-from.ts`, inside the last statement of `placesFor`. The whole read is 9 statements, whatever the number of places |
| R3 | Met, and added to | The generated test, seed 882 and 30 runs, counts eleven cases and fails where one is never reached. It also holds the typed lines' route to the record's, every exact place that holds some listed, and no holder's place listed. The eleven written tests pass unchanged; four more stand beside them |
| R4 | Met | The read's statements for eight lines: 101 before and 9 after with the goods at two places, 331 and 9 at twelve. The test failed first, with the read set aside |
| R5 | Met | Three rounds at large read 48, 49 and 55 ms at p95: a median of 49, against 240. The controls were level at their medians, 13 and 65 ms |
| R6 | Met | The known miss left `server/perf/scenarios.ts`, its test and the perf README with the figures (0a0a8006), the probe's comment in `server/perf/plans.ts` with them; this ADR's known limit and the handoff's date, with this amendment |
| R7 | Met, not dropped | Built on 11 December, before its hour. Each place says `listed`; `client/src/loans/take-from.ts` keeps only the place asked for. Two server tests took the place of the client's, and a third holds the typed lines' route (second review 3) |
| R8 | Met | The API's document gained `listed`, a required field of a response, and lost nothing; the revision did not move. The whole server suite, 2,030 tests, and the browser suite on Chromium, 852, passed before the reviews |

### Choices made while building

- **S2a:** step 3 stopped at the maintainer's dev server on port 3000.
  It was stopped, not the round timed on another port, so the figures
  compare with 10 and 11 December's.
- **S3a:** step 7 stopped at an editor's Playwright test server, which
  its extension starts again by itself. The extension was turned off
  for the workspace until the push.
- **S4a (review 1):** how the rules add up for a lot asked for stays a
  copy of `askedPiles`' arithmetic, and is said to be one. Sharing it
  would change the referee, and let one mistake pass in both. Each
  copy names the other and the test that holds them (E7).
- **S5a (review 3):** `proposalOf` lost a parameter only the removed
  loop passed, and `lot-allocation.ts` a comment about that loop.
- **S6a:** the lookup past its Watch is an issue of its own, #884
  (review 12); the lent list's time is a comment on #874, beside its
  item 54 (review 13).
- **E2a:** #884 says one quiet round confirms it before any work (E8);
  both specs ran three times after reviews 2 and 3's changes (E9); the
  comment on #874 gives the plan check's probe to start from (E10).
- **S7a:** second review 1 and 3 fixed; 2 and 4 are said below.

### Where it differs from the decisions

- **"None written a second time"** holds for the rules: the walk,
  expiry, the day back and the holds are each the piece that held
  them. How they add up does not come from one piece: the
  `asked` and `rest` steps copy `askedPiles`' arithmetic (review 1),
  and the piles and the shortfall restate the lot pick's (review 7).
  The generated test holds both to the proposal.
- **"The proposal is not changed"** holds for what it works out. Its
  text changed in three places, none changing a figure: the parameter
  of S5a, a comment in `askedPiles` naming its copy, and the comment in
  `lot-allocation.ts` (second review 4).
- **The Context's first reading of where the time went was wrong in
  one point,** corrected above: no request waited for the pool, which
  has a connection for each of the ten. Under ten connections the
  median rose from 327 ms to 443 by waiting for the database and the
  server's one thread.
- **A place's `isAvailable`** in this read is the proposal's walk: true
  for a site or a zone above a shelf marked available, whatever its own
  mark. The read keeps it.
- **`listed` carries no `@ApiProperty`:** the file's fields are written
  into the document by the Swagger plugin, the decorator kept for
  lists of values.
- **Round 3 was not quiet at its end:** `GET /products` read 85 ms
  against 65. A round is set aside only for errors, so it stays, and
  the median is the other two's.
- **Taking the walk out of the read** turned the generated test red
  by its count of cases, not by a figure: with no walk, no site or
  zone is listed, and the test compares only the places listed. A
  second cut, the walk without its mark, was caught by a figure.

### Known limits, each with its home

- **The statement's text grows with the places:** one walk for each
  candidate, about 8 parameters a place, 100 at twelve places and 400
  at fifty. The number of statements is fixed, and tested; the size is
  not (review 6). Watch: a record whose goods sit at fifty places or
  more; then the walk from many places at once, in `pick-places.ts`.
- **"Has places inside" is asked once for each place and line,** 96
  times for the probe, about 6 of the last statement's 13.5 ms (review
  5). It is older than this branch, which made it the read's largest
  cost. Watch: the read past 120 ms at p95 at large; then once a
  place.
- **The generated test compares the proposal only at the places the
  read returns,** and does not check `listed`, which three written
  tests hold (review 9). Its seed is fixed.
- **Whether a lot asked for is expired** is read from that lot's piles
  in the copy and from the lot itself in `askedPiles`: the same
  figure today, since a lot has one expiry (second review 2).
- **The listing rule has two homes:** the server's for Take from, and
  `client/src/locations/places-shown.ts` for Ship from, with no cases
  run against both (review 8). Its home is #797's item 19, which
  already asked for Ship from's place rules on the server; #886, filed
  for it before #797 was read, is closed as its duplicate.
- **The lookup by a lent record's number** read 231, 251 and 311 ms at
  p95 at large, a median of 251, past its Watch of 250 by 1 ms on
  rounds whose third was loud: #884.
- **The lent records' list** reads about 90 ms at p95 at large where
  it read 20 on 10 December, before this branch and inside its budget;
  the cause is not measured (review 13, on #874).
- **The timings are the maintainer's Mac's alone:** the weekly
  Performance run judges nothing (#751).

### The reviews

Three reviews on 11 December, at 1022de73, found 14, none a must fix,
with K1 to K4 confirmed on the code: four were fixed, each a commit of
its own. The second review, in a fresh session at 9ffa9080, found no
must fix and no should fix, three worth considering and a note: two
were fixed. It compared the shortfall before and after review 2's
change over 6,048 combinations in Postgres, and none differed.
Filed: #884. Two comments went on #874, and one on #797.

### Checked

- **The full verify passed** after the last code commit, d8ed38ff, in
  38 minutes, with no retry.
- **Timed at large,** on `foundation_perf_large`, the Mac quiet:

  | | Before | After |
  | --- | --- | --- |
  | Statements, the eight-line record | 261 | 9 |
  | The statements' own work, by the plan check | 147.5 ms | 18.7 ms |
  | p95 at ten connections | 521 ms | 49 ms |

  All 104 reads passed their budgets at their medians.
- **Each of five rules taken out of the read once** turned the
  generated test red: the walk, expiry, the day back, the lot asked
  for and the holds.
- **Every browser** was run by hand on the last code commit, run
  48941084746, since the client changed; the merge reads it.

### How it was built

Steps 2 to 8 ran 3 hours 4 minutes by the loop's clock, against 4
hours 20 guessed; the reviews' three prompts 76 minutes, the second
review beside them. Two steps stopped at their quiet check (S2a,
S3a), and what they taught waits for the pull request of S38a: a
quiet check stops the dev server's watcher, not only what listens on
its port; an editor's test server comes back unless its extension is
off; and the Mac's load sits near 3 with nothing of the repository's
running. The dependencies came twice (c7ca42f6, 1022de73). Where a
package needed newer ranges of its siblings than the lock held, one
install took `--before` at the day's cutoff, the ranges put back
after, and each moved version's day was read: none was under 7 days
old.

## Amendment (December 2026) — consignment out, its second branch

Goods at a retail store, the organization's own until the store
reports them sold, have no record. A lent record carries them to the
store's place and back, and has no way to say that some were sold
there: its N1 left that to this branch. This amendment decides
consignment out on the model above, as the decision "branch 4,
consignment, on the same model" promised, and is the first commit of
`adr-099-consignment`, from `main` at 4842c1c4, with the handoff.

The maintainer confirmed the requirements on 15 December 2026, before
drafting, and chose each decision as recommended: CQ1a to CQ6a at the
playback; CD1a and CD3a, the improvements CE1 to CE14 from two passes
against what production systems do; CD2a, the riders; and CD4a to
CD7a, the words and the boards. This branch's letters are CQ, CD, CE
and, for a choice made while building, CS: none that #883 or #885
used.

### Requirements, as confirmed

Each names its step in the brief, and the as-built marks each met,
changed or deferred.

| R | What | Done when | Step |
| --- | --- | --- | --- |
| R1 | Goods on consignment sit at the store's place, the one this ADR makes for a partner, and stay the organization's own: On hand, in Stock value at the same cost, never usable | A server test: after a hand-over On hand and Stock value are unchanged to the cent, Usable lower by the quantity. The test that walks every record holds the stock at each holder's place to what its records, of both kinds, say is still with them | 6, 7 |
| R2 | A consignment record is raised for a partner, always: items and quantities, a contact, their reference, a note and its day, the next report due (CQ4a, CE2). Nothing moves; it can be edited or cancelled; it has a number from a series of its own (CD6a) | Server tests raise, edit and cancel one; no partner, a retired partner, an item twice and a day already past are refused, each saying what to do | 6 |
| R3 | Hand over is the lent record's, lots and shelves chosen then (CD5a), with one rule changed: a lot is left out by the store's minimum days left, as a sale's Ship leaves it out, not by the day (CE9). Undo hand-over while nothing is sold, back or closed | Hand over's tests pass for a consignment record; a lot with fewer days left than the store asks is by hand only | 6 |
| R4 | Report sold: how many of each line the store sold, the store's report number and the day sold through (CE1). One save makes a confirmed sale at the prices given, proposed as New order proposes them (CQ3a), its shipment out of the store's place, the record's lots earliest expiry first or chosen by hand, and a draft invoice (CQ2a, CE11). An expired lot is recorded as sold all the same (CE4); the same report number twice is one amber line (CE10) | 10 handed over and 6 reported: the store's place holds 4, Stock value falls by 6 units' cost to the cent, the sale is confirmed and shipped whole, a draft invoice bills 6. More than is still with them is refused at its line. Every other shipment from a holder's place is still refused | 7, 8, 13 |
| R5 | A wrong report is undone by voiding its shipment: the goods are at the store's place again and the record's figures are as before; refused while an invoice stands, as any void is | Tests in each order of a report, a late cost and the void: the pool ends where it would be had nothing been reported | 7 |
| R6 | Returned after a sale: the customer return the application has, on the sale Report sold made, onto a shelf of the organization's own, credited by a credit note (CQ5a) | A browser test walks the return and its credit from a reported sale | 15 |
| R7 | Take back in parts, Good or Damaged, and Close what will not come back are the lent record's. The record closes itself once handed over equals sold, back and closed together | 10 handed over, 6 sold, 3 back, 1 lost: Closed. Two saves sent at once, a report and a take-back, leave the figures right | 9 |
| R8 | The day, and late after it: on the list, the record's page, Home's panel of what is late and, where built, the bell. Report sold offers to move the day forward, the change kept in History (CE2) | A test with a set clock: late the day after its day, not on it; a moved day clears it | 9, 10 |
| R9 | The list's third tab, On consignment, each tab saying how many it holds: number, held by, sent on (CE12), handed over, sold, back, still with them, the day and its status, each figure with its unit; quick filters, search, the partner's chip, count and CSV; cards below 600 px. The record's page: its lines with Sold beside the lent record's figures, the sales reported, each linked with its invoice, and History | Each row of the interaction table is a browser test; the five states drawn where they differ | 10, 12, 15 |
| R10 | A paper, Goods on consignment: the lent record's paper with one line changed, that the goods stay the organization's until sold. Printed again once anything is sold or back, it is the store's statement: handed over, sold, back and still with them, as of a day, with a line for the store to confirm (CE3). No prices | A document test of each field, before hand-over, after it, and as a statement | 11 |
| R11 | It reads right everywhere its need arises: Stock's not-usable line, on consignment a part of its own; the Lot view; Where it stands; Movements, its export and the stock card; a lot's page and trace; Stock value; the partner's page and retiring a partner that holds goods; Locations; Reorder; Home's panel; the top bar's search and Recently opened; the Activity log; Numbering; roles; the sale's own page, Invoices and Returns; the organization's export and deletion | Each place is a row of the inventory step's list, with its test or its manual check | 4, 14 |
| R12 | Help, the rules files of loans, orders and invoices, the manual checks, three languages, the demo and volume seeds, the timed reads, and a walkthrough journey for goods on consignment | The full verify passes; the reviews walk the journey | 16, 17, 18, 28 |
| R13 | The docs: this amendment, five short ones beside it, the handoff, the glossary's words | The docs' verify passes; the index lists the two ADRs this amendment adds to `amends` | 1, 18 |
| R14 | The riders that must ride (CD2a): one home for the guard on a holder's place, and one helper for a record's holder place (#874's 54 and 48); a lot's trace that counts the organization's own people apart, each such row with a key of its own (#881); the list's search reading the holder's reference, and a count on each tab (#873's 16 and 17); Help's line on stock held, in three languages (#878) | Each named in the pull request with the commit that did it | 5, 10, 14, 18 |
| R15 | What may drop, built in this order after everything else, the last the first to drop: a return after a sale landing back at the store's place (CE6, CE13); Report sold for a store (CE7); Report sold on a lent record a partner holds (CQ6a); a Home tile, hidden until shown; the bell's notice when a record's day passes; then the riders that may drop, the lookup's close pass skipped on an exact match (#884, after #872), Locations' With others rows saying what each holder has (#873), and #874's 49 and 56 | Each is built whole or left whole; one left is marked deferred in the as-built, with its issue | 19 to 24 |

- **Assumptions:**
  - A1: no new module and no link in the rail, which is full: the
    records live in `loans`, in a third tab of Lent and borrowed.
  - A2: no new permission. Seeing is `stock.view`; raising, handing
    over, taking back and moving the day are `stock.move`; closing is
    `stock.adjust`. Report sold needs `stock.move` with `orders.create`
    and `orders.ship`, since it raises and ships a sale; the draft
    invoice is made only for whoever holds `invoices.create` (CE11).
  - A3: no movement reason is added. A reported sale leaves as a
    shipment that names its order, and the record is found through
    the sale.
  - A4: the migrations add only: a kind on a lent record, with the
    checks that follow from it; a table that ties a reported sale to
    its record's lines; and one number series, in the two tables that
    name document types.
  - A5: planned on 15 December, built on 16 and 17, its reviews and
    merge on 18 December, the branch's last planned day.
  - A6: one cloud review, after the fixes, of the fixes' range (S36a).
  - A7: the brief's time guesses come from the summaries of #883 and
    #885, kept on the maintainer's Mac.
- **Not included:**
  - N1: consignment in, a supplier's goods held and paid for when
    sold.
  - N2: payments, and a store's commission or fee.
  - N3: a store reporting by itself, by a portal or a file.
  - N4: goods moved from one store to another.
  - N5: a hand-over in parts, and a pick list for it.
  - N6: the count sheet at a store: branch 5.
  - N7: reports, sell-through by store among them: Open decisions,
    "Reports".
  - N8: a simpler menu, December's row 8, where this tab moves under
    Orders with the page it sits in.
  - N9: a price agreed at the hand-over and printed (CQ3b).

Checked before drafting, for the areas loans, stock, orders, invoices,
partners, documents, numbering and home, on 15 December 2026, from
`scripts/adr-check.mjs` (132 open issues, 83 with their text). The
file was not read whole. Its 132 titles were, and so were 15 issues:
seven older ones (#159, #164, #177, #713, #814, #820 and #832) and
the eight nearest this branch (#872, #873, #874, #876, #878, #881,
with #884 and #890). The rest was searched for this branch, this ADR
and its subjects as a trigger, and for the files the branch changes.
Read beside it: this ADR whole; the Deferred lines of
ADR-026, ADR-045, ADR-046, ADR-071, ADR-073, ADR-097 and ADR-098; and
Open decisions.

- **Fired, and taken here:**
  - this ADR's deferred "sold while lent, and consignment out";
  - #874, whose trigger is this branch: its 48 and the guard of its
    54 must ride, its 49 and 56 may drop; its 52, 53 and 66 are left,
    since each extraction changes the proposal the generated test
    referees;
  - #884, whose trigger is this branch's change to the lookup, after
    #872: one quiet round at large in the timed step confirms it
    first, and its cure may drop;
  - #881, `fix-now`, since a store that sold joins the same rows;
  - #873's 16 and 17, since the new tab reads the same list, and its
    With others rows, which may drop;
  - #878's line of Help.
- **Not fired, and left:**
  - #814, unless a step changes `server/src/modules/stock/valuation.ts`,
    when its two tests ride;
  - #264's first item, unless a step changes `createDraft`;
  - #784's 3 and 28, #797, #820, #871, #674, #832, #795, #796, #890
    and #646's rest: screens and lines this branch does not change;
  - #713, which would cover #884's cure and needs ADR-056 amended;
  - ADR-046's deferred invoice over several shipments: one report
    makes one invoice;
  - Open decisions, "Reports" and "Counting a shelf".
- **Found while checking:**
  - **Ship refuses a holder's place** (`refuseHolderPlaces` in
    `server/src/modules/orders/shipping.service.ts`), so Report sold
    is the rule's one exception for a shipment, as a record's close
    is for a sample.
  - **A voided shipment's stock goes back to the place each movement
    left** (`shipment-voids.service.ts`), so a report undone lands at
    the store's place by the code there is; a test holds it.
  - **An invoice bills one shipment of a sale** (ADR-046), so a
    reported sale has to be a sale order.
  - **A partner has one holder's place,** whatever the number and
    kind of its records. So lent and on consignment are told apart by
    the records, never by the place.
  - **Four client tests use `consignment` and `CS-000001` as the kind
    a reader does not know.** The kind stays a lent record's and the
    series is not `CS-`, so they stand.
  - **"Settle" names the borrowed record's give-back dialog in code,
    and 结清 is Close,** so the day is no settlement day.

Checked against practice, on 15 December 2026, each source read and
none quoted:

| Our way | What practice does | Verdict |
| --- | --- | --- |
| Four moves: hand over, report sold, return after a sale, take back | SAP's consignment process has the same four: fill-up, issue, returns and pick-up | Holds |
| No price and no invoice at the hand-over | SAP prices and bills nothing at fill-up, the goods being the sender's still | Holds |
| A sale when the store reports it | IFRS 15 asks when control passes, which delivery to a store does not settle | Holds |
| One required day, late after it | Agreements say how often a store reports its sales and stock; no standard sets the days | Holds, the day meaning the next report (CE2) |
| A return after a sale lands on a shelf of our own | In SAP it lands back in the store's consignment stock, with a credit after it | Differs: CE6, which may drop |
| Take back never above what is still with them | SAP's public cloud does not check a pick-up against its fill-up by default, as its own knowledge base says | Stricter |
| The figures agreed with the store | Inventory vendors' guides ask for a count agreed at set times | The statement here (CE3); the count sheet in branch 5 |
| Who pays for loss or damage | The agreement says; goods a store pays for are goods sold to it | One line in Close (CE5) |

### Decision — a consignment record is a second kind of lent record (CQ1a, CD5a, CD6a)

A lent record gains a kind, a loan or a consignment. A consignment
record uses the lent record's tables, its two moments, its Hand over
with Take from, its Take back, its close and its History, and adds
what the store sold.

- **It always names a partner,** and asks no reason: why is the kind.
- **Its statuses are the lent record's,** kept as they are; Lent
  reads On consignment for this kind, and Partly back is worked out
  as before.
- **It is numbered by a series of its own,** `CSG-` and six digits,
  with no reset (ADR-073, amended).
- **It lives in the third tab of Lent and borrowed.** The Lent tab's
  read keeps to loans, so a tab left open across the deploy shows
  nothing it does not know.
- **Hand over keeps its word and its dialog** (CD5a): one act, one
  name, whichever kind.
- **Still with them is handed over less sold, less back, less
  closed,** worked out by the server, and the record closes itself at
  none.
- **The store's place is the partner's one place.** A partner that
  holds a loan and a consignment has both there, so the not-usable
  line's two parts, lent and on consignment, are read from the
  records' lots, and the walk of every record (E10) holds the place
  to both kinds together.

The code's names keep "lent": a rename is #874's kind of work, not
this branch's.

### Decision — Report sold makes a sale, its shipment and a draft invoice (CQ2a, CQ3a, CE1, CE4, CE10, CE11)

The store says what it sold; a person records it on the record's
page. One save, in one transaction, with the record's row locked
first (E7):

- **A sale order, confirmed,** to the store, each line at the price
  given. The price is proposed from the store's price list as New
  order proposes it, and may be changed; a line without one is
  refused at its field, since a sale is priced before it is confirmed
  (ADR-046). The store counts as a customer by this sale (ADR-026).
- **Its shipment, whole, out of the store's place,** taking the
  record's lots there earliest expiry first, or as chosen by hand.
  It is the one shipment the guard on a holder's place lets through,
  and only from the record's own place and lots. It asks for no pick
  list, whatever the organization's choice (ADR-097, amended): the
  goods are not on a shelf of ours.
- **A lot that has expired is recorded as sold all the same,** under
  one amber line (CE4): the store sold it, and a record that refuses
  the fact would be wrong from then on.
- **A draft invoice for that shipment,** by the code that drafts one
  from any shipment (ADR-046, amended), for a person who may create
  invoices. For anyone else the sale and its shipment are made, the
  message says an invoice is still to make, and who can (CE11).
- **The store's report number and the day sold through** are kept
  with the sale (CE1). A number already recorded for this store
  shows one amber line naming the day and the sale, and never
  refuses (CE10).
- **More than is still with them is refused** at its line, saying
  how many are.

The record's page lists its sales, each with its report number, its
quantity and its invoice; the sale's page says which record it was
reported from.

### Decision — a wrong report is undone by voiding its shipment (R5)

No new undo is built. Void shipment, on the sale Report sold made,
sends each lot back to the place it left, the store's, at the value
that left (ADR-098's rule); the record's Sold falls and Still with
them rises by the same save. It is refused while an invoice stands,
as every void is (ADR-046): the draft is deleted, or the issued
invoice voided, first. A record that the report had closed reads On
consignment again.

### Decision — no new rule for money

Tried to the cent before it was written, an item without lots, 10
received at 5.00 and 10 more at 6.00, 8 of them handed over:

| Event | Units | Stock value | At the store |
| --- | --- | --- | --- |
| Both receipts | 20 | 110.00 | 0 |
| 8 handed over | 20 | 110.00 | 8 |
| 6 reported sold, at 5.50 each | 14 | 77.00 | 2 |
| That report voided | 20 | 110.00 | 8 |
| Or: 2 of the 6 returned and credited | 16 | 88.00 | 2, or 4 with CE6 |
| The 2 unsold taken back | 16 | 88.00 | 0 |

Each line is a rule there is: a shipment leaves at its pool's cost
(ADR-048); a void and a customer's return come back at the value that
left, with every correction since (ADR-098). A hand-over and a
take-back are moves between places, which change no value.

### Decision — the day is the next report's (CQ4a, CE2, CE12)

A consignment record has one day, required: the day the store's next
report is due. It is late from the day after, in the organization's
days, on its list, its card, its page and Home's panel, by the read
the lent record has. Report sold offers to move it forward, and Move
the day… stays, each change in History with its reason. No standard
sets the number of days, so none is proposed; a default for each
organization is deferred. The list has a Sent on column, sortable, so
the goods that have sat longest show first (CE12).

### Decision — lots by the store's minimum days left (CE9)

A lent record's Hand over leaves out a lot that expires before the day
expected back (S6a, S11a). That rule does not fit: the day is now the
next report's, and the goods are meant to be sold where they go. For
a consignment record Hand over leaves out a lot by the store's own
minimum days left, the test a sale's Ship applies to the same
customer (ADR-097), and an expired lot always. Such a lot is by hand
only, under the sentence Ship has for it.

### Decision — returned after a sale (CQ5a, CE6, CE13)

Goods a store sends back after it reported them sold come back by a
customer return on that sale, onto a shelf of the organization's own,
and are credited by a credit note: nothing new is built for it.

Production systems put such goods back into the store's consignment
stock. That is CE6, which may drop: Take a return's place offers the
store's place, for a sale reported from a consignment record that is
still open; the goods land there, the record's Sold falls and Still
with them rises, and the credit note is made as usual. A record
already closed is not opened again by a return: its goods land on a
shelf of ours (CE13).

### Decision — the paper is also the statement (CE3)

Goods on consignment is the eleventh document (ADR-071, amended): the
Goods on loan paper with its ownership line changed, that the goods
remain the organization's property until sold. Before hand-over it
lists items; after, their lots; and once anything is sold or back it
gives Handed over, Sold, Back and Still with you for each line, as of
the day it is printed, with a third signing line for the store to
confirm the figures. It has no prices and prints in the holder's
document languages.

### Decision — what may drop, and when (R15, CD1a, CD2a)

R15's parts are built after everything else and before the reviews,
in the order given. Any not reached when the branch's last planned
day comes, 18 December 2026, is left whole, and the as-built marks it
deferred with its issue.

- **Report sold for a store (CE7)** takes quantities by item for all
  of a store's open records and spreads each over them, the record
  handed over first taking first. Since a partner has one place, it
  makes one sale and one draft invoice, and each record's Sold rises
  by its part; the dialog lists the spread before it saves.
- **Report sold on a lent record (CQ6a)** is the same dialog without
  the day, under More, only where a partner holds the goods.

### Decision — how it behaves

Its boards are the canvas's row "借出与借入 第十三版 · Lent and
borrowed v13：寄售 · Consignment", three of them: the flow and its
words, which is also its wireflow; the list's third tab, the record's
page and Report sold, with how it reads elsewhere; and the choices set
against practice, the paper, and the three parts that may drop, each
drawn. Hand over, Take back, Close and Move the day are as the rows
v1 to v12 drew them.

| Where | You do | What happens | You land | Back |
| --- | --- | --- | --- | --- |
| Lent and borrowed, On consignment | Press Consign… | The dialog opens, empty | The dialog, focus on Held by | Cancel or Escape: the list, focus on Consign… |
| Consign | Press Raise | The record is raised with its number; stock is unchanged; the message says nothing has moved yet | The record's page, focus on its title | The browser's Back: the list |
| Consign | Leave Held by empty, or choose a day already past | Refused at its field, nothing saved | The same dialog, focus on that field | — |
| The record's page, To hand over | Hand over… | The lent record's dialog, each line's lots proposed by the store's minimum days left | The dialog, focus on Take from | Cancel or Escape: the page, focus on Hand over… |
| Hand over | Press Hand over | Each lot moves to the store's place; the record reads On consignment | The record's page | The browser's Back: the list |
| The record's page, On consignment | Report sold… | The dialog opens, each line with what is still with them and its price proposed | The dialog, focus on the store's report number | Cancel or Escape: the page, focus on Report sold… |
| Report sold | Press Report sold | A confirmed sale, its shipment out of the store's place and a draft invoice are made; the figures change; at none still with them the record closes | The record's page, focus on its title; the message names the sale | — |
| Report sold | Type more than is still with them | Refused at its field, saying how many are | The same dialog, focus on that quantity | — |
| Report sold | Leave a price empty | Refused at its field | The same dialog, focus on that price | — |
| Report sold | Type a report number already recorded for this store | One amber line naming the day and the sale; Report sold still works | The same dialog | — |
| Report sold | Report a lot that has expired | One amber line; the sale is recorded | The same dialog | — |
| Report sold, as a role that may not create invoices | Press Report sold | The sale and its shipment are made, no invoice; the message says who can make one | The record's page | — |
| The record's page | Open a sale under Sales reported | The sale's page, its line naming this record | The sale's page | Back: the record's page |
| The sale's page | Void its shipment | Asks why; the goods are at the store's place again and the record's Sold falls. With an invoice standing it is refused, saying so | The sale's page | — |
| The record's page | Take back… | The lent record's dialog, each line with what is still with them | The dialog, focus on the first quantity | Cancel or Escape: the page, focus on Take back… |
| The record's page | More, then Close what will not come back… | The lent record's dialog, with one line more: goods the store pays for are reported sold | The dialog | Cancel or Escape: the page |
| The record's page | Print | The PDF opens in a new tab: the paper, or the statement once anything is sold or back | The PDF | Close the tab |
| Lent and borrowed, On consignment | Press Late | The list shows the records past their day, the longest first; the address keeps the filter | The list | Back: the list as it was |
| Lent and borrowed, On consignment | Open a row | The record's page | The record's page | Back: the list as it was, its scroll and focus on that row |
| Home's panel of what is late | Open its line for consignment records | The list, On consignment, Late chosen | The list | Back: Home |

Each row is a browser test. The five states of the tab, the record's
page and the Report sold dialog are drawn only where they differ from
the design language's States section; the tab's empty state says what
consignment is and offers Consign….

### Considered and not done

- **A fifth reason on a lent record (CQ1b).** A store's goods would
  read Lent, under a day expected back.
- **A module and tables of its own (CQ1c).** The cleanest names, and
  a second copy of Hand over, Take from and the close; about two days
  the branch does not have.
- **An invoice with no order (CQ2c).** An invoice bills one shipment
  of a sale (ADR-046), and every credit, return and total rests on
  it.
- **The stock leaving by a movement of the record's own, the invoice
  made from it.** The same change to invoices, and a reason more in
  the twelve places a reason's facts sit (#825's 52).
- **A price agreed at the hand-over (CQ3b).** A second place a price
  is typed; the store's price list is the agreed price.
- **An undo of a report on the record's own page.** Void shipment is
  that undo, with its reason, its refusal while an invoice stands and
  its cost rule.
- **Send to the store as the hand-over's word (CD5b).** A second word
  for one act and one dialog.
- **One running record for a store, topped up.** Hand over is once
  and whole (this ADR's N7); a top-up is a new record, and CE7 reports
  over them together.

### Deferred — each with what brings it in

- **A limit on the value at one store.** Trigger: the first store
  that may hold only so much.
- **A store's sales read from a file, or sent by the store itself.**
  Trigger: the first store that sends one each month.
- **A default number of days for the day, by organization.** Trigger:
  the first one that asks, or one whose law sets an outer limit:
  China's tax rules have counted goods sent for sale by another as
  sold after 180 days with no sales list and no payment, which is not
  checked against the law in force since 2026.
- **One invoice over several reports.** Trigger: ADR-046's
  consolidated invoices.
- **Sell-through by store, and goods that sit unsold.** Trigger:
  Reports (Open decisions).
- **A store's own count on a count sheet.** Trigger: branch 5.
- **Whether ownership of goods at a store must be registered** is
  outside the application, differs by place and is not checked; the
  handover guide says so in a line.

### Consequences

- **`loans` gains the kind and Report sold;** `orders` gains the one
  shipment the guard lets through and the sale's line naming its
  record; `invoices` is called, not changed. The guard on a holder's
  place moves into the shared place checks (#874's 54), so a new
  route cannot forget it.
- **Migrations add only:** the kind and its checks on lent records;
  a table of reported sales by record line; the series in the two
  tables that name document types. Each is followed by `npm run
  migrate:all`, then each volume database. Each new table carries the
  organization, so it is in the export and goes with a deletion.
- **`npm run api` adds** the kind, the sold figures, the reported
  sales and Report sold's routes. The as-built says whether the API
  revision rises.
- **Rules files:** `docs/rules/loans.md`, `docs/rules/orders.md`,
  `docs/rules/invoices.md` and `docs/rules/stock.md` each take what
  changes in their area.
- **Every write is audited,** a report number and a note out of the
  payload.
- **The seeds grow:** the demo gains a store with a record partly
  sold and late, one to hand over and one closed; the volume seed
  gains consignment records with their sales. The tab, the record's
  page and Report sold are timed at large beside two controls, on a
  quiet Mac, and the lookup by a record's number is timed quiet for
  #884.
- **The reviews walk a new journey for goods on consignment,** named
  in the brief from the walkthrough skill's list, with the journey
  for goods lent; the cloud review reads the fixes' range once.
- **The build order,** each a commit or a few, the brief's steps: (1)
  this amendment, with ADR-042's, ADR-046's, ADR-071's, ADR-073's and
  ADR-097's, and the handoff; (2) the dependencies; (3) the pictures
  before; (4) the inventory of every reader of a lent record, every
  caller of the guard and every place a record's kind or status is
  worded; (5) the guard's one home and the holder's place by one
  helper; (6) the kind, the series, raising, changing and cancelling,
  and Hand over's rule for this kind; (7) Report sold on the server,
  its undo by a void, and the walk of every record; (8) the draft
  invoice, and who may make it; (9) Take back, Close and the day for
  this kind; (10) the reads, with `npm run api`; (11) the paper and
  the statement; (12) the tab, Consign… and the record's page; (13)
  the Report sold dialog; (14) everywhere else it reads; (15) the
  browser tests; (16) the seeds; (17) the timed step; (18) Help, the
  rules, the glossary, the manual checks and the journey; (19) to
  (24) what may drop; (25) the pictures after; (26) the maintainer's
  look; (27) the dependencies again and the suites whole; (28) the
  reviews; (29) the as-built; (30) the merge and what follows it.

## Amendment (December 2026) — consignment out, as built (#918)

Built from 15 to 17 December 2026 (Vancouver) on
`adr-099-consignment`, from `main` at 4842c1c4, by its brief, versions
1 to 27, in the ignored `tmp/adr-099-consignment/`: 124 commits and
this as-built, pull request #918. Six migrations, 0117 to 0122; the
API's revision rises from 9 to 10; words in three languages; the
canvas rows "Lent and borrowed" v13, v14 and v15. Every decision of
the amendment above stands except where this one says otherwise. A
choice made while building is CS1a to CS55a. A finding of its reviews
is "review N", of its second review "second review N".

### The requirements

| R | Outcome | What differs from the table above |
| --- | --- | --- |
| R1 | Met, and added to | The walk of every record held each holder's place to its records, but it reads no single record, so it passed while five readers were wrong (review 1, below). A second walk now holds every record's figures on the list, its CSV, the value, Stock's pile line and a lot's trace to its page's |
| R2 | Met | A loan raised with no why is refused in words, where the validator answered before |
| R3 | Met, and added to | A lot under the store's minimum, chosen by hand, is recorded by the hand-over itself: the store's minimum of that day is kept (migration 0121), and History and the paper name the lots (CS29a). The count line says how many too many or too few (CS32a), and a lot left out for the store's minimum is named above the proposal (review 48) |
| R4 | Met, and changed | The draft invoice is made inside the save, by a drafting function that takes the transaction (CS7a), #264's first item riding. The same report number has three lines, not one: on another record of the store, expected (CS25a); on this record, to check (review 52); and both. A reported sale's shipment has no carrier, tracking number or packing slip (CS30a). Report sold writes the sale's own History rows, created, confirmed and shipped (CS9a) |
| R5 | Met, and added to | The void also cancels the sale's order, in the same save (CS12a), and its dialog says what is undone (CS14a, review 46). The money table above passed to the cent, in each order of a report, a late cost and the void |
| R6 | Met | With CE6 built, the store's place is offered too, while the record is open |
| R7 | Met | As written |
| R8 | Met, and changed | Once the day has passed, Report sold asks for the next one, unless the report closes the record (CS31a). A day moved at a report is kept as a link to its sale, worded in each reader's language (CS8a, migration 0119). On a consignment record the action reads Move the report day (review 17) |
| R9 | Met, and added to | Each tab's number counts its open records (CS11a), and the quick filter's chip says what it counts (review 50). The page links All movements of its number (review 14); a record's Movements list its reported sales' moves, their voids and the returns to the store (CS28a) |
| R10 | Met | The paper prints Next report due and keeps Date beside As of; a lot under the store's minimum is marked on it (CS29a) |
| R11 | Met, and added to | Review 1 found five readers wrong after a return to the store; second review 14 and 15 found the kind unnamed in Movements' find box and outside the record's own screens. Each is mended. Where a record's kind is not the point, it is named by its number alone (CS48a) |
| R12 | Met | The journey is `consign`; `lend` was walked again beside it |
| R13 | Met | `docs/rules/search.md` changed too, with the lookup |
| R14 | Met | #874's 48 and the guard of its 54, #881, #873's 16 and 17, and #878's line of Help. #878 stays open for its main point, Ship back's refusal |
| R15 | Met in part | Built: a return back to the store's place (CE6, CE13); Report sold on a lent record a partner holds (CQ6a); Home's tile, moved into the tab's step (CS10a); the bell's notice; #872, then #884's cure (CS39a); #874's 49 and 56. Left whole: Report sold for a store (CE7, CS24c, #915) and Locations' With others rows (CS27c, #873) |

### Choices made while building

- **CS1a to CS4a, at the inventory:** the API's revision rises to 10,
  since a consignment record has no purpose; from step 6 every reader
  that counts lent records by status keeps to loans; a lot is flagged
  by the store's minimum in Ship's words; Movements words a hand-over
  to a store from the record's kind, nothing new stored.
- **CS5a:** the guard on a holder's place is one interceptor where a
  request arrives, keyed on the names of the place fields
  (`server/src/modules/locations/holder-places.interceptor.ts`); a
  route that checks for itself says so. A request that is invalid and
  names a holder's place is now refused 409 before validation's 400.
- **CS6a:** lent and on consignment were split in one step, server
  and screens together.
- **CS12a to CS15a:** a reported sale's void cancels its order; the
  cancel's audit row carries the voided shipment and no typed reason
  (ADR-018); the order's History shows the void, then the cancel, the
  void's route writing its own rows in order.
- **CS16a:** Edit lot details writes its two audit rows in the wrong
  order, found beside CS15a: #914. `docs/conventions.md` gained the
  rule: a route that writes more than one audit row writes them all
  itself, in order.
- **CS19a to CS23a, the timed step:** Report sold's saves timed one
  at a time, each with its statements; the plan check's scans allowed
  for no probe; the 9 ms trigger kept, and judged on two volumes. The
  cause was the branch's own: the read of what is on consignment
  walked every lent record of the organization at every stock save.
  It is bounded to the saved codes, with an index (migration 0120).
- **CS26a:** Lend's item list kept as the timed step left it, then
  made faster by review 38.
- **CS28a to CS34a, from the maintainer's look at the built
  screens:** a record's Movements whole; the short-dated hand-over
  recorded; a reported sale's shipment without carrier or slip; the
  next day asked once the day has passed; Hand over's count line; a
  shipment's card saying why it offers no Void while an invoice
  stands (CS34a). CS33a, a permission of its own for samples, is
  #916, not this branch's.
- **CS35a, CS36a:** semver 7.8.6 under `@hey-api/shared`, for
  GHSA-rfgr-cjwv-66j6 (ADR-019's amendment); a browser test left
  stale by the return to the store, mended in a step of its own.
- **CS37b:** the store's report number is kept in the audit's
  payload, as an order's reference is. ADR-018's amendment keeps
  short typed values that are no note and name no person; the note
  stays out. An Edit of the sale's reference writes both copies of
  the number in one update (review 8).
- **CS38a:** an undone hand-over's History line no longer shows the
  lots under the store's minimum; the audit row keeps them.
- **CS39a:** #884's cure built here: the lookup skips its close pass
  when a number is typed whole, for every numbered record.
- **CS40a:** the build step's "10 to 15 lines" for its summary to the
  chat stays, with its reason beside it.
- **CS41a to CS45a:** which of the 60 findings were fixed, in two
  runs; the maintainer's own settings left; the words as the canvas
  row v15 draws them; a hand-over dialog test that failed once under
  load, mended.
- **CS46a, CS47a:** the longer lines pictured at 390 px and at Larger
  text in three languages, one cut line mended; a record that does
  not exist names no kind.
- **CS48a to CS51a, the second review's sixteen:** a record named by
  its number alone outside its own screens; the price line says "the
  price list that applies to this store"; Report sold on a lent
  record says "the holder"; all sixteen fixed.
- **CS52a:** a search test that expected the server to send a close
  match the cure no longer sends; what a person sees did not change.
- **CS53a:** the lists' speed at large is merged as it is, with #920
  (below).
- **CS54a, after the pull request opened:** CI's server job failed
  twice on one test this branch did not change, the stock counts read
  with each filter, about 160 requests under the runner's default of
  5 seconds. The cause is CI's machines at that default, not this
  branch's cost: the test took 4,854 ms on `main`'s CI the same day
  and 4,640 ms on the branch's last run, each just under the limit,
  and 4.0 seconds on the Mac, so the full verify passed it. This entry
  first named a likely cause in the branch, the little more each stock
  read and save does for goods on consignment; corrected on 17
  December 2026, in the docs' pull request after the merge. The test
  has a limit of its own, 20 seconds, its reason beside it.
- **CS55a:** the Performance run started by hand on the branch for
  #884 waited over two hours in CI's queue and was cancelled. The
  weekly run on `main` after the merge, on 21 December, reads the
  lookup instead, with every budget at the small volume.
- **Not this branch's:** CS17 and CS18a are the release's, in the
  handoff. An upload fault met on the live site on 16 December is
  #917.

### Where it differs from the decisions

- **"A report number and a note out of the payload"** holds for the
  note alone (CS37b).
- **"Migrations add only"** holds for five of six. 0122 drops an
  index that 0118 added on this branch and no query read once the
  same-number read ignored case (review 33); no release has it. A4
  counted three migrations: 0119 (a day moved at a report), 0120 (an
  index for the save's bound) and 0121 (the store's minimum kept)
  came with choices above.
- **"The same report number twice is one amber line"** became three
  cases, each its own sentence (R4). The read names the first three
  earlier sales, this record's first (second review 3).
- **"No new undo is built"** holds, and the void does more than the
  decision said: it cancels the sale's order (CS12a). A void needs
  `orders.ship`, so whoever may ship cancels a reported sale's order
  through it, as a void that reopens a closed order already changes
  its status.
- **"Report sold offers to move it forward"** became a rule once the
  day has passed (CS31a).
- **A return after a sale** lands at the store's place when chosen
  (CE6). The tie from that return to its record is worked out at each
  read, not stored: a return at a holder's place, on a sale reported
  from a record. Review 1 lived in that read.
- **Report sold ships by its own rows,** not through Ship: the same
  facts, written a second time (review 24, #919). It does not call
  Ship's check of holds, since goods at a store are not usable and no
  order holds them. Every reported line is saved with the price
  source "manual", and the draft carries no tax code, as any draft
  made without one.
- **The paper** has a third block headed "Confirmed by the store",
  with a name in print, a signature and a date.
- **The words changed after the boards:** Move the report day on a
  consignment record; "Sales up to" for the day a report covers;
  "Sold at the store" on a reported sale's page; "the holder" where a
  lent record's goods were sold; and a record named by its number
  alone outside its own screens. `docs/rules/loans.md` and the
  glossary hold each.
- **The audit rows are written after the save,** by one helper in
  order (`AuditService`'s `recordAll`, review 25); a fault between
  the two can lose a row, as for every route of the application.
  ADR-018 accepts that, its row being outside the action's
  transaction, until tamper-evidence has to be a guarantee, so no
  issue was filed for it.
- **A5's days:** planned on 15 December, built on 15 and 16, its
  reviews and fixes on 16 and 17.

### Known limits, each with its home

- **The lent records' lists read 295 to 300 ms at p95 at large,**
  against 88 to 96 the day before and a budget of 300; one round of
  three read past it. Review 1's fix made a return to the store
  count again, and the statement that works each row's figures out
  doubled. Merged by choice (CS53a), the slower read being the price
  of the right figure: #920, `fix-now`, due before the release's
  first tag, about 22 December. Its likely cure is review 34's, the
  return's link kept when it is written. Ended on 21 December, at 96
  to 104 ms, by each figure read once and without that link: the two
  amendments below (#942).
- **The lookup by a record's number** fell from 237 to 41 ms at p95
  at large. #884 stays open until the weekly Performance run on
  `main`, on 21 December, says the same (CS55a).
- **One report over several records of a store (CE7)** is not built:
  #915. Its board is the third of the canvas row v13.
- **Locations' With others rows** do not say what each holder has:
  #873.
- **What the reviews left on purpose** is #919: Report sold's own
  shipment rows (review 24), words by kind in sixteen places (27),
  the tab's two tables (28), a reported sale joined in nine readers
  (31), the return's link (34), the save's figures worked out three
  times (40), smaller reads (42), one currency for a report, a way
  back to the proposed lots in Hand over, and the Activity log, which
  names a consignment record's actions as a lent record's.
- **Larger reshapes, not filed** (review 37): a reference kind of its
  own for a consignment record in the lookup; the stock module's
  `byRecord` as a record's id; a holder's place for each partner and
  kind, which would undo "a partner has one place". Trigger for the
  last: a timed read over its budget at large that #920 does not
  cure.
- **The French** is written from the glossary and held by a test of
  its words; no French reader has read it. Second review 2 found two
  refusals worded for a loan.
- **An undone hand-over's History line** does not show its short-dated
  lots (CS38a).
- **Report sold's saves** were timed on a busy Mac at the timed step
  (median 182 ms, 154 to 156 statements, eight lines) and on a quiet
  one at the last round, on four-line records, the eight-line ones
  being used up (median 158 ms, 93 to 96 statements). Both are under
  half of 500 ms.
- **The trigger for one save rests on two volumes:** the volume
  seeded on 16 December holds 25 lots under its heaviest code, the
  one of 10 December 392. The older volume is kept for it, and the
  seed's lots for each code are a line for the next triage.
- **The bell's first check** on a volume writes one notice for each
  late record to every member who may move stock. In production the
  kind is new, so nothing is late already.
- **A tab left open across the deploy** shows Movements' new detail
  as `on_consignment` until it reloads.
- **The demo's CSG-000003** has a report row dated 40 days ago whose
  sale, shipment and invoice are dated the day it was seeded, since a
  ledger row is never edited.
- **Whether ownership of goods at a store must be registered** stays
  outside the application, as Deferred says.

### The reviews

Five reviews on 16 December, at 74b3d732, found 60: the walkthrough
panel on `consign` and `lend`, six walkers, none blocked;
`/simplify`; `/code-review`; `/production-readiness`; and the prompt
audit. Three were bugs, none on `main`:

- **Review 1:** in `server/src/modules/loans/record-lots.ts` the arm
  for a return to the store named its table by the letter its
  callers give the outer record, so every list-shaped read lost such
  a return: the tab's Sold and Still with them, its CSV, the value on
  consignment, Stock's pile line and a lot's trace. One record read
  Still with them 0 on its page and -1 on the list.
- **Review 2:** Undo hand-over was let through on a loan with a
  reported sale.
- **Review 3:** Report sold took a price of null and confirmed a
  sale with no price. The same hole was looked for in every request
  the branch changed, and one more was found and closed.

Forty-six were fixed and one said clear, in two runs and 49 commits,
with the words of the canvas row v15 and one more part the chat found
while drawing it: in 中文 the shared dialogs called a consignment record a
lent record. The second review, in a fresh session at 37e8670b,
found 16, two of them must fix: a browser test the fixes had left
stale, and second review 2's French. All sixteen were fixed. The
cloud review read the fixes' range once and found 4: the same two
real ones, and two that were only the files left out of its copy, a
migration's snapshot and the generated API files.

Filed: #914, #915, #916, #919 and #920. Comments went on #873, #159
and #914.

### Checked

- **The full verify passed** on 03e2b7f5, the last commit to change
  the application, in 42 minutes, on its first run: 730 unit and 2,121
  end-to-end tests on the server, 2,490 unit tests and 1,191 browser
  tests on the client, 296 each in Firefox and Linux WebKit.
- **Timed at large,** on the volume seeded on 16 December, 800 lent
  and 800 consignment records an organization, the Mac quiet, three
  rounds at ten connections, median p95:

  | Read | 16 December | 17 December |
  | --- | --- | --- |
  | The list by kind, with its counts | 96 ms | 299.7 ms |
  | The tab counts | 7 ms | 8 ms |
  | A record's read | 35 ms | 40 ms |
  | Report sold's read, eight lines | 16 ms | 18 ms |
  | The lookup by a lent record's number | 237 ms | 41 ms |
  | Lend's item list | 250 ms | 159 ms |
  | Controls: open orders, and items | 14 and 74 ms | 14 and 93 ms |

  The plan check at large exits 0, with no sequential scan of a large
  table.
- **One stock save,** the trigger's probe, medians of five runs taken
  in turn on the two volumes: 14.26 and 9.28 ms before CS23a, 2.94
  and 4.67 ms after.
- **Report sold's save** sends 93 to 96 statements for four lines;
  the service's own for eight lines fell from 136 to 107 between the
  timed step and the last round.
- **The longer lines,** 55 pictures at 390 px and at Larger text in
  English, French and 中文, each looked at: one cut, mended.
- **The whole browser suite on Chromium** ran after the last fixes:
  886 of 887, the one red the test of CS52a.

### How it was built

Steps 2 to 35 ran 14 hours 17 minutes by the loop's clock; the
review step's four prompts 9 hours 36 minutes more, the second review
13 minutes, and the last prompt about two hours. What the building taught, for the pull request that
follows the merge:

- **A browser spec went stale twice,** at the step that built the
  return to the store and in the fixes' second run, each time
  because a step ran only the specs it named. A fixes run now ends
  with the whole browser suite on Chromium.
- **A step that commits and then meets a red test** cannot be run
  again on the stronger model: the loop reruns only a step that
  committed nothing. A step that runs the suites does not also
  commit.
- **The cloud review's limit is 8,000 changed lines.** A migration's
  snapshot alone was 16,734; it is left out of the copy with the
  generated API files, and each file left out comes back as a false
  finding.
- **The quiet line prints its last figure even when the load never
  fell,** so the figure is read, not the line's end.
- **The Mac's clock was on Mountain time,** so the hours in the
  summaries are an hour ahead of Vancouver's; the days are right.
- **The dependencies came twice,** with one security fix between
  them (CS35a).

## Amendment (December 2026) — the lent records' lists, each figure in one read (#920)

The lent records' lists read 295 to 300 ms at p95 at large on 17
December 2026, against 88 to 96 the day before and a budget of 300,
one round of three past it: #920, `fix-now`, merged by choice with the
branch above (CS53a), the slower read being the price of the right
figure. Its day is 22 December, before the release's first tag.

The list's second statement works each row's figures out, handed
over, sold, back and still with the holder, by `recordLots`
(`server/src/modules/loans/record-lots.ts`), once for each line of
each record and once more for each row, 50 rows a page
(`lent-record-list.service.ts`). The plan check read that statement at
3.5 ms before the branch above, 11.7 ms after its save's bound and
23.7 ms once a return to the store counted again (its review 1).

Found while planning, from that branch's own timings: the lists are
timed as an Owner reads them, and an Owner's first page sends one
statement more, the value lent's (`value-lent.ts`), which reads
`recordLots` once for each lent record the filters keep. It was 57.7
of that probe's 61 ms on 12 December, before a consignment record
existed and before a return counted. A next page, which sends neither
the value nor the counts, read 102 ms on 17 December where the first
page read 295. So the time is likely in both statements, and is
measured before either changes.

The maintainer confirmed the requirements on 20 December 2026, before
drafting, and chose the cure's order as recommended (LQ1a).

### Requirements, as confirmed

Each names its step in the brief, and the as-built marks each met,
changed or deferred.

| R | What | Done when | Step |
| --- | --- | --- | --- |
| R1 | The time is placed before any change, at large | The plan check gives each statement's time for both lists' probes, the first page with the value lent among them for each kind; one timed round beside two controls agrees with 17 December's | 4 |
| R2 | A page's figures come from one read of the page's records | The list's second statement reads `recordLots` once a page, not once a line and once more a row (#874's 54, the list's part) | 6 |
| R3 | The value lent comes from one read of the records the filters keep | `valueLent` reads `recordLots` once, for a list and for a record's page alike | 7 |
| R4 | No figure changes, wherever it is shown: Lent and On consignment, each quick filter, the search, the sort by the day sent, a next page, the CSV, the value lent, a record's page, Stock's pile line and a lot's trace | A generated test holds each row of the list and each line of its CSV to its record's own page, committed first on the code as it stands; the written tests pass with no expectation changed | 5, 6, 7, 9 |
| R5 | Neither statement can grow unseen | The plan check has a trigger on each list's first page, with its counts and with the value lent, twice the slowest of five runs at large and never under 10 ms | 8 |
| R6 | The lists are well inside their budget | Three rounds at large, the Mac quiet, by their median p95: `GET /lent-records`, `?kind=consignment` and `?status=lent` at 150 ms or less, `?due=late` and a next page under 17 December's 160 and 102, the two controls level | 8 |
| R7 | The return's link is kept only on a measured need | Where R6 is missed after R2 and R3, the step stops with its figures for the maintainer's choice; no migration before it | 8 |
| R8 | The record follows the build | This amendment with the handoff first; the as-built, its figures also a line of ADR-051's Watch; the pull request closes #920 | 1, 14 |
| R9 | Two comments in code read true | The long test's comment in `server/test/code-facts-counts.e2e-spec.ts` names CI's machines, and the one beside the chunk warning's limit in `client/vite.config.ts` no longer waits for a step that never came | 3 |

- **Assumptions:**
  - A1: this amendment is the first commit of `fix-920-lent-lists`,
    from `main` at d4f1035, with the handoff. Its questions are LQ and
    a step's stops LS, letters no branch of this ADR has used.
  - A2: the dependencies are Dependabot's five pull requests, merged
    before this commit (DP1a): the Agent SDK 0.3.346 in the fix
    runner, `@formatjs/cli` 6.23.4 on both sides, rimraf 6.1.5 and
    argon2 0.45.3 in `server/`, `@dnd-kit` 0.5.4 in the client, each
    7 days old that day. The branch asks `npm outdated` at its start
    and again before the reviews.
  - A3: before and after are timed on the same day, on the volume the
    branch above timed, `foundation_perf_s31_large`, beside its two
    controls, `GET /orders (open)` and `GET /products`. Whether that
    volume holds a return to a store is read at R1, and the as-built
    says so.
  - A4: no migration, no seed, no API change, no new words, no manual
    check, no pictures and no walkthrough panel, since no screen
    changes; the revision stays 10.
- **Not included:**
  - N1: the return's link kept when it is written (#919's 34), unless
    R7 brings it in.
  - N2: a record's page, which reads `recordLots` three times (#874's
    54, its rest): 40 ms of 300 at large.
  - N3: Lend's list of every item's stock, 159 ms of 300, and the
    lookup by a record's number (#884), which the weekly Performance
    run of 21 December decides.
  - N4: a new large volume, about three hours to seed.
  - N5: every other item of #874 and #919, and the other open issues
    of `loans` and `orders`.
- **The question's answer:** LQ1a, both reads made one each first,
  with no migration, and the return's link only if the bar is missed.

Checked before drafting, for the areas loans and orders, on 20
December 2026, from `scripts/adr-check.mjs` (58 open issues, 35 of
them written whole into the check): #920, #919 and #874 read whole,
the rest searched for this branch's files, its reads and this ADR.

- **Fired, and taken here:**
  - #920 whole;
  - #874's item 54, its first point: a list page runs `recordLots`
    once a line and again for the row.
- **Not fired, and left:**
  - #919's item 34, the return's link: R7 decides;
  - #874's other items, and 54's other points;
  - #884, #873, #878, #890, #915 and #871, in other files or waiting
    on their own triggers;
  - this ADR's Deferred and its larger reshapes, whose trigger is a
    timed read over its budget at large that #920 does not cure;
    ADR-051's Watch, which holds no line for these lists yet; and
    Open decisions, which name none of these reads.
- **Found while checking:**
  - the value lent's statement, above;
  - the consignment list has no probe for its first page with the
    value lent, where the loans' has, and neither list one for a
    page of 100: R1 adds both;
  - `server/package.json` approves argon2's install script by its
    version, 0.45.2, and Dependabot's raise to 0.45.3 left the line
    behind, so `npm ci` warns: mended with the branch's dependency
    step.

### Decision — the time is placed first (R1)

- Before any change, the plan check at large gives each statement of
  the two lists' probes its time: the page's keys, its figures, its
  counts and the value lent. One timed round at ten connections,
  beside the two controls, says whether the Mac reads as it did on 17
  December.
- If neither the figures' statement nor the value's holds most of a
  first page's time, the step stops for the maintainer, since two
  reads made one each would then not be the cure.

### Decision — a record's own page is the referee (R4)

- A record's page reads `recordLots` for that record alone, and is
  not changed. A generated test makes several records of both kinds
  in one organization, sharing items and lots, and takes each through
  some of Hand over, Take back and its undo, Close and its undo,
  Report sold, its shipment's void and a return to the store. Then
  each row of the list, by unit, with whether any is back, and each
  line of the CSV equals what the record's own page gives.
- Records that share an item and a lot are the case that matters: a
  read of many records that binds a filter to the wrong row gives one
  record another's figures, as review 1 of the branch above found.
- It is written and committed on the list as it stands, where it must
  pass: that proves the test. The new reads then pass it unchanged.
- It is shown able to fail: the take-backs' bound, the return's arm
  and a line's own join are each taken out of the new read once, and
  the test goes red each time. Shown in the step's summary, not
  committed.
- The value lent keeps its written tests, the six of
  `server/test/lent-value.e2e-spec.ts` and the one of
  `server/test/consignment-reads.e2e-spec.ts` that holds every figure
  to its record's page, with no expectation changed: a total rounded
  once is not the sum of rounded parts, so the pages cannot referee
  it to the cent.

### Decision — each list's figures in one read (R2)

- The page's records are chosen as today, by their keys. Their
  figures then come from `recordLots` read once for those records,
  through the bound it already takes for some records alone, grouped
  by record and line and joined to the lines; whether any is back
  comes from the same rows.
- `recordLots` itself is not changed, so every other reader, the
  record's page, Take back, Close, Report sold, the kept facts and
  Stock's piles, reads as before.
- The plan is tried at large before it is kept, by the plan check,
  for a page of 50 and one of 100, which gains a probe: every lent
  table by an index, none read whole.

### Decision — the value lent in one read (R3)

- `valueLent` reads `recordLots` once over the lent records it is
  given, in place of once for each. A record's page passes its one
  record and a list every record its filters keep, through the one
  function, as today.
- A list may pass hundreds of records, where the planner may rightly
  read the organization's lots whole. So nothing is promised of its
  plan: it is measured at R6, and left as it is if R1 reads it under
  10 ms at large for both kinds.

### Decision — well inside means half the budget, held by a trigger (R5, R6)

- After, three rounds at large at ten connections, the Mac quiet,
  judged by their median. The lists count as cured at 150 ms or less
  for the three reads #920 names, half their budget; between 150 and
  300 the step stops for the choice below.
- The plan check gains a trigger on four probes, each list's first
  page with its counts and with the value lent, on its slowest
  statement: twice the slowest of five runs at large after the
  change, as the one save's trigger is set (ADR-095), and never under
  10 ms, so a slower runner does not trip it. A read that doubles
  then fails the plan check, where this one tripled unseen between
  two timed rounds.

### Decision — the return's link only on a measured need (R7, LQ1a)

- A read repeated for each row is cured by one read over the rows. A
  link kept on the return is a second copy of a fact, with a rule for
  the write, a migration, a backfill and a raise of the kept facts'
  version, since `recordLots` feeds them: taken only where the
  rounds show the two reads were not enough, and by the maintainer's
  choice at that stop.

### Decision — the reviews, by what can break

- `/simplify`, `/code-review` and the performance section of
  `/production-readiness`. No walkthrough panel, since no screen
  changes, and no audit of the instruction files, since none changes.
- The second review, in a fresh session, reads
  `lent-record-list.service.ts`, `value-lent.ts` and `record-lots.ts`:
  each new statement's plan at large, the organization in each of its
  joins, and no arm bound to another record's row.

### Considered and not done

- **The link first** (LQ1b), or all three at once (LQ1c): a migration
  three days before the freeze, before a measurement asks for it.
- **The value read apart from the list,** by a second request, so the
  list paints first: the list already takes a request for no value,
  but a screen's loading would change, and R6 may be met without it.
- **The figures kept ready,** a row for each record, as a code's
  facts are (ADR-095): a write in every hand-over, take-back, close,
  report and return, for a list of 50 rows.
- **A wider budget, or the miss left to after the release:** the list
  is the tab's first screen.
- **A new volume holding returns to stores:** about three hours to
  seed, for one arm of one read.

### Deferred — each with what brings it in

- **The return's link kept when it is written** (#919's 34). Trigger:
  R6 missed after both reads, or a third reader working the link out.
- **A record's page reading its figures once** (#874's 54, its rest).
  Trigger: the page past 150 ms at large.
- **A large volume with returns to stores.** Trigger: the next large
  seed.

### Consequences

- **Server:** `lent-record-list.service.ts` and `value-lent.ts` in
  `server/src/modules/loans/`; a new generated test beside
  `server/test/lent-hand-over-places-generated.e2e-spec.ts`; and
  `server/package.json`, argon2's approval at its version.
- **Perf:** `server/perf/plans.ts`, two probes and four triggers;
  the perf README's figures.
- **Comments:** `server/test/code-facts-counts.e2e-spec.ts` and
  `client/vite.config.ts`.
- **Docs:** the handoff; with the as-built, a line of ADR-051's
  Watch.
- No migration, no seed, no API change, no new words, no manual
  check. No interaction table and no board: no screen changes.
- Built on `fix-920-lent-lists`, in this order: this amendment, with
  the handoff; dependencies; the two comments; the measure; the
  generated test; the list's read; the value's read; the triggers and
  the timed rounds; the suites whole; dependencies again; the
  reviews; the as-built.

## Amendment (December 2026) — the lent records' lists, as built (#942)

Built on 20 and 21 December 2026 (Vancouver) on
`fix-920-lent-lists`, from `main` at d4f1035, by its brief, version 1,
in the ignored `tmp/fix-920-lent-lists/`: 23 commits, the amendment
above the first of them, and this as-built, pull request #942. No
migration, no seed, no API change and no new words; nothing a person
sees changes but the time. Every decision of the amendment above
stands except where this one says otherwise. A choice made while
building is LS1a to LS4a. A finding of its reviews is "review N", of
its second review "second review N", the numbers running on.

### The requirements

| R | Outcome | What differs from the table above |
| --- | --- | --- |
| R1 | Met | Of a first page with the value lent, 105.6 ms of statements, the value took 82.7 and the figures 22.2: 99% together, for each kind. One timed round read within 3 ms of 17 December's. Two probes joined the plan check, consignment's first page with the value lent and a page of 100 (fa7b039e) |
| R2 | Met | `recordLots` is read once a page, through its `records` bound (b150d371, cdd20bdd): the figures' statement 22.9 to 5.4 ms, a page of 100 from 44.8 to 6.7 |
| R3 | Met, and added to | Once over the lent records given (1df99606), 82.7 to 63.1 ms. That change turned the join to the pools waiting for a cost into a loop, so it became a hashed lookup (LS4a, 9cbf50fd): 45.0 ms for the loans and 39.1 for consignment, from 82.7 and 76.6 |
| R4 | Met, and added to | The generated test, seed 920 and 20 runs, was committed first and passed on the list as it stood (beede59e). It counts 14 cases and fails where one is reached fewer than 5 times. No written test's expectation changed. The value's new read gave the old one's answer in 30 cases at large, compared as text |
| R5 | Met, and changed | 11 and 91 ms for the loans' first page, with its counts and with the value lent, 11 and 77 for consignment's: set again after LS4a. They hold where the plan check is run at large, by hand (Known limits) |
| R6 | Met | Three rounds on 20 December, medians of 111.2, 115.9 and 112.7 ms; one more after LS4a, 95.8, 103.6 and 96.4. One control did not read level in the three rounds (LS2a), and both did in the last |
| R7 | Met | The bar was met without the return's link, so no migration: it stays #919's 34 and this ADR's Deferred |
| R8 | Met | With this amendment, ADR-051's Watch and the handoff |
| R9 | Met | 9e2cb849 |

### Choices made while building

- **LS1a:** the list's read is kept as the planner runs it, with no
  fence. At large it reads `lent_record_closes` (400 rows),
  `lent_record_close_lots` (817) and `lent_record_sales` (2,034)
  whole, and plans the same for `order_returns` (2,329) on a page of
  100. Each has an index on the column its join uses, which the
  planner takes by itself once the table is worth it, and the plan
  check fails a scan past 10,000 rows. The step had stopped on the
  amendment's "none read whole", which was too strict.
- **LS2a:** the three rounds stand, though `GET /products` read 118.7
  ms against 97.1. A control that reads slower after a change makes
  the gain look smaller, never larger. The second and third rounds
  had started at a load of 8 to 9, left by the round before each.
- **LS3a:** a trigger is twice the slowest typical run. One run of
  five read 99.8 ms where the others read 63.7 to 70.1; it is named
  beside the trigger and does not set it. Commit a1f4fa4a's message
  still says 200, which 6a2ca76b changed to 141, before the final
  figures.
- **LS4a:** the value's lookup of a pool waiting for a cost is mended
  on this branch, not filed (review 6). The planner guesses 10 rows
  for what is with the holders, where it reads 731, and a hashed
  lookup does not hang on that guess.

### Where it differs from the decisions

- **"The test goes red each time"** holds for two of the three. With
  the return's arm out, or a line joined by its record alone, it goes
  red. With the take-backs' bound out it stays green: the join to the
  page's own lines already drops every other record's rows, so the
  bound keeps the read fast and changes no figure. The same holds in
  the value for `status = 'lent'`, since only a lent record has goods
  with a holder.
- **"In one organization"** is one organization a run, so 20 in all,
  each list holding that run's records alone.
- **"`recordLots` itself is not changed"** holds for its code. Its
  comments now name the `records` bound as the way to read many
  records (review 8, second review 31).
- **"No audit of the instruction files, since none changes":** the
  audit was run all the same, and two of its findings were fixed. A
  commit refused in a review step takes one honest retry, as in a
  build step (review 24, second review 32), and `CLAUDE.md` names the
  two exceptions ADR-089 gives `/fix-issue` (review 26).
- **The dependencies:** the branch took nodemailer 10.6.7, a security
  fix in how an address is read (GHSA-7j7x-qp4q-rwj3), and prettier
  3.10.3 on both sides, each 7 days old, beside argon2's approval at
  0.45.3.

### Known limits, each with its home

- **The triggers bite only at large.** CI's plan check runs at small,
  where these statements take a fraction of the time and could double
  unseen (review 21). ADR-051's Watch holds the lists' line.
- **The large volume does not hold every case.** None of its 2,329
  returns goes back to a store, so that arm is timed finding nothing;
  and every value compared there was provisional, so a written test
  alone holds the other side. Deferred, above: the next large seed.
- **Three other reads still call `recordLots` once a record:** the
  reorder row's first day due back, Stock's pile line with the pages
  that share it, and a lot's trace: #934 (review 7). A record's own
  page stays #874's 54.
- **The plan check passes a probe that captured no statement,** and a
  comment at the head of a statement hides it: #940 (second review
  33). It happened on this branch: a comment moved there took the
  value's statement, and its two triggers, out of the check. It was
  mended before the push, and the comment in `value-lent.ts` says so.
- **What is left of the value's time** is mostly the read of the pools
  waiting for a cost: about 31 ms, timed apart before LS4a.
- **The generated test's seed is fixed,** so a change to its weights
  moves how often every case is reached. fast-check stops 20 seconds
  before the test's own limit and fails there, so a red run names its
  case.

### The reviews

`/simplify`, `/code-review`, `/production-readiness` on performance
and the audit of the instruction files, on 20 December at 3e22c635,
found 28; the second review, in a fresh session at 971fb2f9, found 5
more. None was a must fix. Sixteen were fixed, in twelve commits: 1,
2, 5, 6, 8 to 12, 17, 24, 26 and 29 to 32. Filed: #934 and #940. Three
were notes for the pull request and this as-built, 18, 20 and 21, and
twelve were left, each with its reason in the review. The review on
the pull request found nothing. Comments went on #643, #874 and #919.

### Checked

- **Timed at large,** on `foundation_perf_s31_large`, at ten
  connections, p95 in ms. Before is one round and After the median of
  three, both on 20 December; Final is one round on 21 December, after
  LS4a:

  | Read | Before | After | Final | The bar |
  | --- | --- | --- | --- | --- |
  | `GET /lent-records` | 295.6 | 111.2 | 95.8 | 150 |
  | `?kind=consignment` | 296.9 | 115.9 | 103.6 | 150 |
  | `?status=lent` | 295.5 | 112.7 | 96.4 | 150 |
  | `?due=late` | 160.5 | 54.7 | 52.3 | 160 |
  | A next page | 102.3 | 27.0 | 25.7 | 102 |
  | Control: `GET /orders (open)` | 15.7 | 16.5 | 15.3 | level |
  | Control: `GET /products` | 97.1 | 118.7 | 92.9 | level |

- **The suites:** 730 unit and 2,122 end-to-end tests on the server,
  and 887 browser tests on Chromium, run again whole after the
  reviews' fixes.
- **The full verify ran twice on 5b43759f, and each run stopped in
  Linux WebKit,** one test of 296 on the application's start screen, a
  different screen each time and neither one this branch changes. The
  traces show a few of the screen's files taking 5 or 10 seconds to
  arrive in the container, where the rest took milliseconds: both are
  on #643. The Linux browsers' part, run once alone on a quiet Mac,
  then passed: 296 in Firefox, 296 in WebKit and 66 for the cut-text
  spec.
- **CI on 5b43759f,** the last commit before this as-built: every
  check green, the plan check among them, and every browser by hand,
  run 50875785940.

### How it was built

Steps 2 to 10 ran 3 hours 26 minutes by the loop's clock, steps 6 and
8 twice, against 3 hours 51 guessed. The reviews' prompts took 1 hour
50, the second review 7 minutes, and the last prompt 2 hours 2, most
of it two full verifies. What the building taught, for the next pull
request of lessons:

- **The quiet line comes before each timed round,** not only the
  first: a round leaves the load the next one starts at.
- **A control stops a step when it reads faster,** which could make a
  gain that is not there. Slower only hides some of it.
- **A brief's rule for a plan names the plan check's floor,** 10,000
  rows, not "every table by an index".
- **A failed full verify is read from its kept trace before anything
  runs again.** Here it was run a second time first, 43 minutes more.
- **A pull request's text never puts a closing word before an issue it
  leaves open.** "Not fixed", a colon and the number would have closed
  #933 at the merge. What GitHub will close is read once the pull
  request is open.
- **A package named in `allowScripts` has its approval moved with its
  raise.**
- **A long choice goes in a file the command names:** the question
  form cut one short.

## Amendment (December 2026) — a count at a holder's place waits on (ADR-101)

Branch 5, the count sheet, is [ADR-101](0101-the-count-sheet.md). It
counts the organization's own places, a partner-owned site among
them, and refuses a place that stands for whoever holds goods, since
a correction there is refused by this ADR's own rule (K8a).

- **N10 and two Deferred lines,** "The holder's statement confirmed
  at a count" and "A store's own count on a count sheet", no longer
  wait for branch 5. Their trigger is now someone asking to count at
  a store, or a statement and a count disagreeing.
- **Until then** goods lent or on consignment are checked on their
  record: its lines, its paper, and for a store its statement.
