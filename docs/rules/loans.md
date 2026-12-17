# Lent and borrowed

What the app allows, refuses and works out for goods with another
party, as the code does it today: a lent record raised, changed and
cancelled, handed over, taken back in parts, closed where what will not
come back is written off, its day expected back moved, its late and
Lent and borrowed's list with its filters, count and export, the paper
that travels with the goods, a borrowed record kept outside stock with
its give-backs, its corrections and its own paper, and a partner's page
listing its records, as ADR-099's branch built them; and a consignment
record, a lent record's second kind, as its second amendment builds it.
The place that stands for whoever holds the goods, and how Stock,
Movements and a lot's trace read goods lent, stay in
[Stock's file](stock.md#a-place-that-stands-for-whoever-holds-goods).
Each rule links the ADR that decided it, the test that proves it, the
Help section where a person meets it, and the manual check that walks
it by hand. Why a rule is so is in its ADR; how to do a task is in the
[Help guide](../../client/src/help/guides/en/loans.md). How this file is
kept is in the [README](README.md).

## A lent record, raised

- **A lent record names who holds the goods, why, and items with how
  many, and moves nothing.** Held by a partner, or by the
  organization's own people, named in a few words of who and where;
  why is one of To try or use, For a show, For repair or Other, and
  Other needs the note to say why; a contact, the day expected back,
  their reference and a note beside. Each line is an item and a
  quantity, no lot and no shelf, and an item is on a record once.
  It takes the next number of its own series, LN- and six digits by
  default, and a refused one gives its number back; a borrowed record
  has a series of its own, BW-. It reads To hand over, and stock, its
  value and every count stay as they were.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [ADR-073, amended](../adr/0073-each-organizations-document-numbering.md#amendment-december-2026--two-series-for-lent-and-borrowed-records-adr-099) ·
  [test](../../server/test/lent-records.e2e-spec.ts) "raises a record to hand over, numbered LN-, each line with what is free now, and moves nothing (R2)" ·
  [test](../../server/test/numbering.e2e-spec.ts) "reads both series, and refuses a prefix another series could print the same as" ·
  [test](../../server/test/numbering.e2e-spec.ts) "reads the last lent record, and refuses a number one carries" ·
  [Help](../../client/src/help/guides/en/loans.md#lend-goods-lend)
- **More than is free is lent all the same.** The record says beside
  each line what is free of the item now, Stock's Free, usable less
  what confirmed sales hold, while it is to hand over; what is on the
  shelf at hand-over decides. Lend says the same under the item, and
  where confirmed orders hold some, how many, so they are not free.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-records.e2e-spec.ts) "raises a record to hand over, numbered LN-, each line with what is free now, and moves nothing (R2)" ·
  [test](../../client/src/loans/lend-dialog.test.tsx) "says under the item how many confirmed orders hold, so they are not free (review 43’s 15, K31)"
- **Lend's item list says what is on hand of each item,** at places of
  the organization's own, usable or not, and never what is with a
  holder, in place of the type its group already names. In each group
  the items with some come first, then those with none, in grey that
  still reads clearly and can still be chosen; typing still finds any
  item. Once an item is chosen, where some of it is not usable, one
  grey line says how many more are on hand and why: expired, or at a
  place not available. Every other item list stays as it was.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over-places.e2e-spec.ts) "reads what is on hand of each item at places of our own for Lend, usable or not, never at a holder’s place nor another organization’s (S33a)" ·
  [test](../../client/src/loans/lend-dialog.test.tsx) "says in its item list what is on hand of each item, those with none after the rest and still there to choose, and once one is chosen how much of it is not usable (S33a)" ·
  [test](../../client/src/orders/add-order-line-dialog.test.tsx) "says each item’s type at the end of its row, never what is on hand" ·
  [test](../../client/e2e/lent-records.spec.ts) "goods kept for display, their only lot expired: Lend says what is on hand and that none is usable, Raise, then Hand over chooses no place and they leave by hand from their place under By hand only, with the expired lot’s warning (S32a, S33a)" ·
  [Help](../../client/src/help/guides/en/loans.md#lend-goods-lend)
- **Refused, each saying what to do:** a retired partner; an item
  twice, naming its code; a day expected back before today, in the
  organization's days; a partner and our own people both, or our own
  people with no words; Other with no note. Nothing is saved.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-records.e2e-spec.ts) "refuses a retired partner, an item twice, a day already past, the holder both ways or neither, and Other with no note, each saying what to do, saving nothing (R2)"
- **It is changed or cancelled only while it is to hand over.** A
  change replaces what it sends, the lines whole, by the raise's rules;
  a day kept as it was, already past, is not refused. Once handed over,
  a change and a cancel are refused, saying what to do instead. History
  keeps a change of what a person sees: a Save that changes nothing, or
  only the note, adds no line to it, the lines compared on their items,
  how many and the lot asked for, never on their ids. A line sent with an
  id the record no longer has, removed in another tab, is refused, "This
  line is no longer on {number}. Open the record again to see it as it is
  now.", as borrowed Edit refuses one.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-records.e2e-spec.ts) "changes a record to hand over, its lines replaced whole, and moves nothing; a day kept as it was is not refused (R2)" ·
  [test](../../server/test/lent-records.e2e-spec.ts) "writes no Lines change for a Save that changes nothing, nor for a note alone, the lines compared on what a person sees and never their ids (C1)" ·
  [test](../../server/test/lent-records.e2e-spec.ts) "refuses a line id the record no longer has, as borrowed Edit does, saving nothing (S61a, 2nd 17)" ·
  [test](../../server/test/lent-records.e2e-spec.ts) "cancels a record to hand over, and refuses a change or a cancel once handed over or cancelled, saying what to do instead (R2)"
- **Lend… raises one from Lent and borrowed, a Stock row's Actions or a
  lot's page,** the last two with the item filled in, and a role without
  stock.move sees none of them and is told whom to ask. The dialog
  checks itself: a holder or why missing, a day already past and an
  item twice are refused at their fields before anything is sent, more
  than is free is one amber line, and a retired partner is never
  offered. Where a reader may not see partners, the partner picker says
  "You can’t see customers and suppliers. Someone who can see them can
  raise this, or choose Our own people." in place of "No matching
  partners", Our own people still there to choose; Record borrowed's
  ends after "raise this", having no Our own people, and Consign…'s Held
  by says "You can’t see customers and suppliers, so you can’t choose a
  store. Someone who can see them can raise this.", a store being a
  partner.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../client/src/loans/lend-dialog.test.tsx) "refuses a missing holder, a day already past and an item twice at their fields, nothing sent (R2)" ·
  [test](../../client/src/loans/lend-dialog.test.tsx) "says who can raise it where the partners are refused, Our own people still there to choose (review 36)" ·
  [test](../../client/src/loans/lend-dialog.test.tsx) "says on Consign…’s Held by, where the partners are refused, that no store can be chosen and who can raise it, never Our own people" ·
  [test](../../client/src/loans/record-borrowed-dialog.test.tsx) "says who can record it where the partners are refused (review 36)" ·
  [test](../../client/src/loans/lend-dialog.test.tsx) "raises items and quantities with the holder, why and the day, more than is free one amber line that does not stop it, and opens the record (R2)" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "offers none of them to a role without stock.move, and says whom to ask (#851)"
- **From a lot's page, the record's line keeps that lot as asked for.**
  It holds nothing: no stock moves, and other orders may still take
  that lot. It must be one of the line's item's lots in the
  organization; Edit can remove it, and a change that leaves it out of
  a line removes it.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "keeps the lot asked for through Edit, removes it where Edit leaves it out, and refuses another organization’s lot or another item’s (S18a; ADR-003)" ·
  [test](../../client/src/loans/lend-dialog.test.tsx) "from a lot’s page, keeps the lot as asked for and sends it with the line (D7a, S18a)" ·
  [test](../../client/src/loans/lend-dialog.test.tsx) "removes the lot asked for in Edit, the line sent without it (S18a)"
- **From a place's row in Inventory, the record keeps that place as
  asked for,** a place's row or a lot's row under one, and Raise and
  hand over now keeps it too. It holds nothing. It must be one of the
  organization's own places, a place not available among them, never a
  holder's place, which is refused before the record is read; Edit can
  change or remove it while the record is to hand over.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over-places.e2e-spec.ts) "keeps the place asked for, removes it in Edit while to hand over, and refuses one not of our own before the record is read (S30a)" ·
  [test](../../server/test/lent-hand-over-places.e2e-spec.ts) "keeps the place asked for on Raise and hand over now, the goods taken from where Take from says" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "names every route that takes a place, and each refuses a holder’s place in words that send the person to the record (F57)" ·
  [test](../../client/src/loans/lend-dialog.test.tsx) "from a Stock row, keeps its place as asked for, shown with Remove, and sends it; removed, sends none (S30a)"
- **Raise and hand over now saves a raise and its hand-over as one.**
  Once the Lend dialog's fields check, Hand over's step follows in the
  same dialog: its proposal for the lines held there, each line named
  by its item, and Choose the lots by hand. One save raises the record
  and hands it over in one transaction, each with its own refusals, so
  a refused hand-over keeps no record, takes no number and moves
  nothing. There is no paper to print until the record exists, and
  Cancel goes back to the record's fields as they were.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over-now.e2e-spec.ts) "proposes before the record exists what Hand over proposes once it does, each line by its item, and writes nothing (Q4b, R3)" ·
  [test](../../server/test/lent-hand-over-now.e2e-spec.ts) "raises and hands over in one save: the record Lent with its number and Received by, each lot at the holder’s place as a transfer naming it, a line chosen by hand by its item, one entry in the log (Q4b, R2, R3)" ·
  [test](../../server/test/lent-hand-over-now.e2e-spec.ts) "keeps nothing where the hand-over is refused: no record, no number taken, no stock moved (Q4b)" ·
  [test](../../server/test/lent-hand-over-now.e2e-spec.ts) "refuses as a raise refuses, a day already past, before anything is handed over (Q4b, R2)" ·
  [test](../../client/src/loans/lend-dialog.test.tsx) "raises and hands over in one save: the fields checked first, Hand over’s proposal for the lines held, Cancel back to the fields as they were, then one POST and the record (Q4b)" ·
  [test](../../client/e2e/lent-records.spec.ts) "Lend, Raise and hand over now: the fields checked first; Hand over’s step for the lines held, focus on Take from; Cancel, the Lend dialog with every field kept; Hand over, the record Lent (Q4b)" ·
  [test](../../client/e2e/lent-records.spec.ts) "Raise and hand over now, the hand-over refused at its line: no record kept, no number taken, no stock moved (Q4b)" ·
  [Help](../../client/src/help/guides/en/loans.md#lend-goods-lend) ·
  MC-4633
- **Before the record exists, a line is named by its item,** in Hand
  over's proposal and in a lot chosen by hand, since an item is on a
  record once: an item twice is refused in the proposal and in the save,
  as a raise refuses it, and nothing is kept.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over-now.e2e-spec.ts) "refuses an item twice, in the proposal and in the save, as a raise refuses: a record holds an item on one line, so its item names the line before the record exists (Q4b, R2)"
- **Seeing a record is stock.view; raising, changing and cancelling
  one, stock.move.** No permission of its own.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/lent-records.e2e-spec.ts) "is read with stock.view and raised, changed and cancelled with stock.move, and never across organizations (A3)"

## A consignment record, raised and handed over

- **A consignment record is a second kind of lent record, given at the
  raise and never changed:** goods at a store that stay the
  organization's until the store reports them sold. It is held by a
  partner, the store, never by our own people, and asks no why; its
  day is the store's next report. It takes the next number of a series
  of its own, CSG- and six digits by default, never starting again, and
  a loan raised beside it keeps LN-. It moves nothing, and is changed
  and cancelled as a lent record is, while it is to hand over. Every
  message it shows, its screens' and the server's refusals, takes its
  word from its kind: 寄售单 and 交出 in 中文, never 借出单 or 借出, and
  never "lend" in English; a loan keeps its words. Outside a record's
  own screens, where a message may name records of either kind, such
  as Inventory's lots button, a lot's trace, Start tracking lots, Move
  to another lot and Report sold's same-number line, a record is named
  by its number alone, CSG-000002 or LN-000012, never 寄售单 or 借出单
  before it, and 单据 where no number is shown; a record that does not
  exist is "No such record", 没有这张单据 (second review 2-4 and 2-15).
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--a-consignment-record-is-a-second-kind-of-lent-record-cq1a-cd5a-cd6a) ·
  [ADR-073, amended](../adr/0073-each-organizations-document-numbering.md#amendment-december-2026--a-series-for-consignment-records-adr-099) ·
  [test](../../server/test/consignment-records.e2e-spec.ts) "raises a consignment record numbered CSG-, held by a store, with no why, nothing moved; changes and cancels it; a loan keeps LN- (R2)" ·
  [test](../../server/test/consignment-records.e2e-spec.ts) "words its refusals in 中文 by its kind, never 借出: an item twice, a hand-over and a change of a cancelled record, and Move to another lot at the store’s place by the record’s number alone; a loan keeps 借出单 (the board’s part ⑨; second review 2-15)" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "never says 借出 in 中文 on a consignment record’s page, its Hand over or its Cancel" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "names a consignment record’s lots by its number alone in 中文, never 借出" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "names a consignment record’s holder and contact in Chinese by its number alone, never 借出" ·
  [test](../../server/test/lent-records.e2e-spec.ts) "is read with stock.view and raised, changed and cancelled with stock.move, and never across organizations (A3)" ·
  [Help](../../client/src/help/guides/en/loans.md#goods-on-consignment-consignment) ·
  MC-4701
- **Refused, each saying what to do:** a consignment record held by our
  own people, at the raise or by a change; a retired partner, "nothing
  new can go to them on consignment"; an item twice; a day already
  past; a why sent for it. A loan sent with no why is refused, "Choose
  why the goods go." Nothing is saved, and no number is taken.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--a-consignment-record-is-a-second-kind-of-lent-record-cq1a-cd5a-cd6a) ·
  [test](../../server/test/consignment-records.e2e-spec.ts) "refuses a consignment record with no store, a retired one, an item twice, a day already past or a why, each saying what to do, and takes no number (R2)" ·
  [test](../../server/test/consignment-records.e2e-spec.ts) "asks a loan its why, and keeps Raise and hand over now a loan’s (R2, G3)"
- **Raise and hand over now stays a loan's.** A consignment record is
  raised, then handed over from its page; one sent to Raise and hand
  over now is refused before anything is read, saying so.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--a-consignment-record-is-a-second-kind-of-lent-record-cq1a-cd5a-cd6a) ·
  [test](../../server/test/consignment-records.e2e-spec.ts) "asks a loan its why, and keeps Raise and hand over now a loan’s (R2, G3)"
- **Hand over is the lent record's, its lots held to the store's
  minimum days left, never to the record's day.** For a consignment
  record the proposal and Take from's places leave out a lot with fewer
  days left than the store asks, the test a sale's Ship applies to the
  same customer, and an expired lot always; where the store asks none,
  only the expired. Such a lot goes by hand only; a line it leaves short
  is refused, "{sku}: only {count} of {quantity} have the {days} days
  left the store needs. Choose the other {rest} by hand if the store
  agrees." Hand over names each lot left out for the store above the
  proposal, "Not proposed: {lot} has {left} days left, fewer than the
  {days} the store needs.", marks it in the table by hand as soon as it
  is listed, and once one is chosen says "… Check with the store, or
  with whoever deals with it, before you hand it over. History and the
  paper will say so." A loan to the same store is held to its own day. On hand and
  Stock value stay to the cent, Usable falls by what left, and Undo
  hand-over puts it back, as for a loan.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--lots-by-the-stores-minimum-days-left-ce9) ·
  [test](../../server/test/consignment-records.e2e-spec.ts) "hands a consignment record over by the store’s minimum days left, not by its day: a lot with fewer is by hand only, an expired lot always left out; a loan to the same store by its day (R3, CE9)" ·
  [test](../../server/test/consignment-records.e2e-spec.ts) "leaves out only the expired lot where the store asks no minimum (R3, CE9)" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "says under Take from what the store needs, never “due back”, the line short in its days, and above the proposal the lot left out with its days (words ⑤ and ㉞)" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "marks a lot with too few days left for the store as soon as it is listed by hand, and once chosen says to check with the store first (words ㉟; review 48)" ·
  [test](../../server/test/consignment-records.e2e-spec.ts) "keeps goods handed over to a store the organization’s: On hand and Stock value unchanged to the cent, Usable lower by what left; Undo hand-over puts them back (R1, R3)" ·
  [test](../../server/test/lent-hand-over-places-generated.e2e-spec.ts) "gives at each place what the proposal there hands over, what it lists by hand and whether any of it is within reach, and lists every place of our own that holds some, over generated places, lots, holds and lines asked for (R3)" ·
  [Help](../../client/src/help/guides/en/loans.md#goods-on-consignment-consignment)
- **A hand-over under the store's minimum is kept by the application,
  nothing typed.** A consignment record's hand-over keeps the store's
  minimum days left in force that day, none where it asks none; the
  lots under it follow from their expiry and the hand-over's day. Its
  History line names them, "D3-C07 under the store's 120 days", the
  paper prints "Under your 120 days" under such a lot's expiry, so the
  store's signature under Received by covers it, and the audit row
  carries the lots and the days, never a sentence. A later change of the
  store's minimum changes none of it; Undo hand-over takes it away with
  the hand-over.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--lots-by-the-stores-minimum-days-left-ce9) ·
  [test](../../server/test/consignment-records.e2e-spec.ts) "keeps the store’s minimum days left in force at the hand-over, and which lots left under it, for History, the paper and the audit row: a lot under it and one above; the minimum changed after, nothing changes; a store with none keeps none; Undo hand-over takes it away (CS29a)" ·
  [test](../../server/src/core/documents/two-languages.spec.ts) "prints the days beside that lot alone, in each language" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "names in History the lots handed over under the store’s days, by the days kept with the hand-over; none where no lot was under them (CS29a; words.md’s ⑪)" ·
  MC-4727
- **Every read of Lent keeps to loans,** by one condition: the Lent
  tab, its counts, its quick filters and its export, a partner's Lent
  to them, Home's Lent tile and its late, the bell's late notice and
  Reorder's first day back. A consignment record in any state, late
  too, changes none of them. The walk of every record and the refusal
  to retire a partner that holds goods count both kinds.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--a-consignment-record-is-a-second-kind-of-lent-record-cq1a-cd5a-cd6a) ·
  [test](../../server/test/consignment-records.e2e-spec.ts) "keeps every read of Lent to loans: a consignment record in each state, late too, beside a late loan, changes none of them (CS2a)"

## A consignment record, reported sold

- **Report sold is a consignment record's, and a loan's a partner
  holds,** while it is on consignment or lent: what the store says it
  sold, or what the partner kept and pays for, line by line, with a
  report number and the day the report sold through. One save makes a
  confirmed sale to the partner at the prices given, its one shipment,
  whole, out of the partner's place, its draft invoice, and the record's
  Sold; at none still with the partner the record closes itself. No pick
  list is asked for, whatever the organization's choice. A loan our own
  people hold, a record to hand over, a closed and a cancelled one are
  refused, saying why.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--report-sold-makes-a-sale-its-shipment-and-a-draft-invoice-cq2a-cq3a-ce1-ce4-ce10-ce11) ·
  [ADR-097, amended](../adr/0097-expired-lots-and-the-pick-list.md#amendment-december-2026--a-sale-reported-from-a-store-asks-for-no-pick-list-adr-099) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "makes the ADR’s example to the cent: 8 handed over, 6 reported sold at 5.50, a confirmed sale shipped whole from the store’s place; the void puts the 6 back at their cost; the rest taken back closes the record (R1, R4, R5)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "closes the record when the report takes all that is still with the store, and its void, refused while an invoice stands, opens it again, On consignment (R4, R5)" ·
  [Help](../../client/src/help/guides/en/loans.md#report-what-the-store-sold-report-sold)
- **On a loan a partner holds, Report sold is under More,** for whoever
  may report sold, with no line saying whom to ask; the same dialog
  without Next report due: a report never moves the day a loan
  is expected back, and one that sends it is refused, "A loan’s day back
  is not moved by a report. Leave Next report due out, and use Move the
  day… instead.", nothing written. Its lines read Sold once any is, its
  sales are listed under Sales reported, its paper prints Sold beside
  Back, and the sale's page names the lent record. Its audit rows carry
  no kind, as a loan's never do. A customer's return on such a sale
  comes back to a shelf of ours: the partner's place is offered only on
  a consignment record.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--what-may-drop-and-when-r15-cd1a-cd2a) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "makes the same sale, shipment and draft invoice as a store’s report, from the partner’s place: Sold rises and Still with them falls on the loan, the books to the cent, the walk agreeing; the sale names the loan by its kind; its void puts the goods back and opens a loan it closed, Lent" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "refuses a next report due sent for a loan, whose day a report never moves, nothing written" ·
  [test](../../server/test/documents.e2e-spec.ts) "prints each field and no price: items alone before hand-over, their lots after, Back and Still with you once anything is back or closed, Sold beside them once the partner buys some (CQ6a), and a cancelled one as cancelled (R9, E5)" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "offers Report sold… under More, after Close, never as a button; its dialog has no Next report due, the save sends no day, and the page lands at its title" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "offers no Report sold… on a loan our own people hold, nor to a role that may not make and ship a sale, and no line about it" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "reads Sold beside Lent once the partner bought some, and lists the sale under Sales reported; a loan with none sold has no Sold" ·
  [Help](../../client/src/help/guides/en/loans.md#report-what-the-store-sold-report-sold)
- **Still with them is what left less what is back, closed and sold,**
  worked out by the server in one place; a sale whose shipment is
  voided counts as none sold. Each line's price is proposed from the
  store's list, as New order proposes it, an item not on it left blank;
  the read says whether a list applies to the store, its own or the
  organization's default, so the dialog says prices come from "the
  price list that applies to this store" (to "this holder" on a loan)
  or "No price list applies to {store}, so type each price.", and the
  record's lots at the
  store are taken earliest expiry first, or as chosen by hand; a lot
  that has expired is taken all the same, and the answer names it.
  Start tracking lots writes its start lot onto what was sold with no
  lot, as onto what left, so the figures still add up.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--a-consignment-record-is-a-second-kind-of-lent-record-cq1a-cd5a-cd6a) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "writes the start lot onto what a store reported sold when an item’s lot tracking starts, so the walk still agrees, and a void after it comes back into the lot (S2a)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "takes the record’s lots at the store earliest expiry first, an expired one all the same, and says so; lots chosen by hand are taken as chosen (R4, CE4)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "proposes each line’s price from the store’s list, as New order does, in its currency (R4, CQ3a)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "says a price list applies when the store has its own, even one with none of the record’s items (review 51; second review 2-8)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "says a price list applies when only the organization’s default list does (second review 2-8)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "says no price list applies when the store has none and the organization no default (review 51; second review 2-8)" ·
  [test](../../client/src/loans/report-sold-dialog.test.tsx) "says that no price list applies to the store, so each price is typed"
- **Refused at its line, nothing written:** a line sent twice; a line
  with no price, "Give {sku} a price: a sale is priced before it is
  confirmed. Zero is a price."; a price with no currency; lots by hand
  that do not add up to the line, or are not the record's at the store;
  and more than is with the store, of a line or a lot, "Only {count}
  of {sku} are with {store}." A line not on the record is refused
  above the lines. A record with nothing to report, to hand over,
  closed or cancelled, is refused, "{number} has not been handed over
  yet, so the store has nothing of it to sell. Hand it over first.",
  where a loan's says the holder. Sales up to later than today is
  refused, "Choose the last day the store's report covers: today or an
  earlier day.", on a loan "the holder's report", and so are the field's
  label, Holder's report no., and its hint there (second review 2-9).
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--report-sold-makes-a-sale-its-shipment-and-a-draft-invoice-cq2a-cq3a-ce1-ce4-ce10-ce11) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "refuses, each saying what to do and nothing written: a loan our own people hold, a record to hand over, a line not on it or twice, no price, no currency, lots not adding up or not its own, and more than is with the store, at its line (R4)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "refuses lots by hand that do not add up to the line, or that are more of a lot than is with the store, at its line (R4)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "says “the holder”, never “the store”, when a loan has nothing to report sold: one to hand over, one closed (review 19)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "says “the holder” when a loan’s Sales up to is later than today, and the Activity log names the report number Report no. on either kind (second review 2-9; words Ⓔ, Ⓕ)" ·
  [test](../../client/src/loans/report-sold-dialog.test.tsx) "says “the holder” on a loan: the report number’s label, the hint under Sales up to, and its two refusals"
- **The draft invoice is made only for a member who may create
  invoices,** of exactly what was reported, at the prices given, with no
  tax code; nothing is issued. Anyone else who may report sold gets the
  sale and its shipment alone: Report sold's read and its answer name
  up to three members who may, those who joined first first, and Sales
  reported reads Still to make where the invoice is. Whatever the draft
  refuses refuses the whole report, in the invoice's words, and nothing
  of it is kept.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--report-sold-makes-a-sale-its-shipment-and-a-draft-invoice-cq2a-cq3a-ce1-ce4-ce10-ce11) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "drafts an invoice of exactly what was reported, at the prices given, in the same save: no tax code, nothing issued" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "makes the sale and its shipment alone for a member who may not create invoices, naming who may, before the save and after; the invoice is drafted later from the shipment" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "refuses the whole report in the invoice’s words when the draft refuses: no sale, no shipment, no invoice, the stock as it was" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "says Still to make for a reported sale with no invoice yet, and — for a voided one"
- **A report number recorded before for the store is said, never
  refused:** Report sold's read names the day it was recorded, its sale
  and its record, on any of the store's records, while that sale's
  shipment stands; one voided is not said. Numbers match whatever their
  case and outer spaces, and each is kept as typed. Up to three earlier
  sales are named, this record's own first however many of the store's
  other records came before, then how many more; one on another record
  says that is expected, since one report may cover several records
  (CS25a). An
  earlier sale on this same record, whatever else has the number, is
  said alone, with this record's sales: "{reference} was already
  recorded on this record: {sales}. Check that this is not the same
  report typed twice."; "expected" only when every one is on another
  record.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--report-sold-makes-a-sale-its-shipment-and-a-draft-invoice-cq2a-cq3a-ce1-ce4-ce10-ce11) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "says a report number already recorded for this store, with its day and its sale, never refusing it; a voided one is not said (CE10)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "names each earlier sale of a report number with its record, this one or another of the store’s, whatever the number’s case and outer spaces, kept as typed; up to three, this record’s own first, then how many more; a voided one not counted (CE10, CS25a)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "names this record’s own earlier sale of a number first, however many of the store’s other records came before it, so the dialog warns of the same report typed twice (second review 2-3)" ·
  [test](../../client/src/loans/report-sold-dialog.test.tsx) "says a report number recorded before on this record in one amber line, to check it is not the same report typed twice, asked of the read as it is typed, and still saves (CE10; the table’s row 10; review 52)" ·
  [test](../../client/e2e/consignment.spec.ts) "Report sold, a report number already recorded on this record: one amber line naming the day and the sale, saying to check it is not the same report typed twice, and Report sold still works (row 10; review 52)"
- **A wrong report is undone by voiding its shipment,** on the sale:
  the goods are at the store's place again at the value that left, the
  record's Sold falls, and a record the report had closed reads On
  consignment again. Its draft invoice is deleted first, since a void
  is refused while an invoice stands, as every void is. Undo hand-over
  is refused while anything is reported sold, on a loan whose partner
  bought some too (CQ6a), and Edit keeps a line a voided sale names.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--a-wrong-report-is-undone-by-voiding-its-shipment-r5) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "makes the ADR’s example to the cent: 8 handed over, 6 reported sold at 5.50, a confirmed sale shipped whole from the store’s place; the void puts the 6 back at their cost; the rest taken back closes the record (R1, R4, R5)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "the cost, then the report, then its void" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "the report, then the cost, then its void" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "the report, then its void, then the cost" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "refuses Undo hand-over once anything is reported sold, and allows it once that sale is voided; Edit then keeps the line the voided sale names (R3, review 2)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "refuses Undo hand-over on a loan once its partner bought some, as on a consignment record, though the partner holds the item on a consignment record too; allows it once that sale is voided (CQ6a, review 2)" ·
  [Help](../../client/src/help/guides/en/loans.md#report-what-the-store-sold-report-sold)
- **A customer's return on a reported sale may go back to the store**
  while its record is open: Take a return's Put it in offers the store
  last, "With {store} (consignment record {number})", on the sale's page
  and its RMA's. The return names the record, never the store's place,
  which every route that takes a place still refuses; the goods land
  there, the record's Sold falls and Still with them rises, and the
  credit note is made as usual. Once the record is closed the store is
  not offered and is refused, "{number} is closed, so goods sent back on
  this sale come back to us. Choose a place of ours to put them in.":
  the record is not opened again. A record the sale was not reported
  from, or a place and the record both, is refused too, nothing written.
  The sale's page never says "To send replacements, raise a new sale."
  once something comes back: a new sale would ship from our shelves.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--returned-after-a-sale-cq5a-ce6-ce13) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "takes a customer’s return on a reported sale back to the store’s place, sent as the record: the record’s Sold falls and Still with them rises, the books as the ADR’s example has them, the walk agreeing; the return names the record in its row" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "offers no store once the record is closed, and refuses one sent then, nothing written; the goods then land on a shelf of ours (CE13)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "refuses, each saying what to do and nothing written: a place and the record both, a record the sale was not reported from, a sale reported from none, and the store’s place by its id" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "takes a lot back to the store by its lot, the record’s lot rising, and keeps the walk agreeing when an item returned with no lot starts tracking lots (S2a)" ·
  [test](../../client/src/orders/return-order-dialog.test.tsx) "offers the store on its record as the last place to put it in, and sends the record, never a place" ·
  [test](../../client/src/orders/return-order-dialog.test.tsx) "offers no store for any other sale, nor once its record is closed" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "says nothing of replacements on a reported sale whose goods came back to the store" ·
  [Help](../../client/src/help/guides/en/loans.md#report-what-the-store-sold-report-sold) ·
  MC-4722
- **The shipment is the one way a sale leaves a holder's place,** from
  the record's own place and lots alone. Ship, Ship's preview, Ship
  out, a sample and a Move from such a place are still refused, and a
  void of any other shipment goes back to its own shelf. A report and
  a take-back sent at once wait for each other, the second held to
  what is left.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--report-sold-makes-a-sale-its-shipment-and-a-draft-invoice-cq2a-cq3a-ce1-ce4-ce10-ce11) ·
  [ADR-042, amended](../adr/0042-samples-and-stock-that-is-not-for-sending.md#amendment-december-2026--a-second-exception-for-a-place-not-available-a-sale-reported-from-a-store-adr-099) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "keeps every other way out of the store’s place refused once a sale is reported: Ship, Ship’s preview, Ship out, a sample and a Move; a void of any other shipment goes back to its own shelf (R4)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "leaves the figures right when a report and a take-back are sent at once: one waits for the other, and the second is held to what is left (R7, E7)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "takes the same report sent twice at once one after the other: two sales while the goods allow, the second refused once they do not, Sold never past what was handed over, the walk agreeing (review 21)" ·
  [test](../../client/src/loans/report-sold-dialog.test.tsx) "sends one report for a double click on Report sold, its buttons waiting while it saves (review 21)"
- **Report sold needs stock.move with orders.create and orders.ship,**
  since it raises and ships a sale; its read needs the same, and a role
  without them sees no Report sold…, the nearest line saying whom to
  ask. Its
  Activity log row says the record's kind and names the sale and its
  draft invoice, and the report number as typed, named Report no. for
  a store's and a loan holder's alike, as an order's reference is
  kept; an Edit of the sale's Reference keeps it before and after, as
  any order's row does. A consignment
  record's raise, change, cancel, Hand over, Take back, Close, their
  undos and Move the day say its kind too; a loan's rows say none. So
  the Activity log names a consignment record's raise, change, cancel,
  hand-over and day by its kind, "Consignment record raised", "Next
  report due moved", its kind of record Consignment record, where a
  loan's read Lent record. The
  draft's own row, as the invoice route writes it, starts the invoice's
  History. The organization's export's README says what
  lent_record_sales.csv and lent_record_sale_lots.csv hold.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#requirements-as-confirmed-2) ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "offers no Report sold… where the role lacks a right it needs, the nearest line saying whom to ask (A2)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "carries the kind in a consignment record’s audit rows, and Report sold names its sale and the store’s report number, as an order’s reference is kept (ADR-018; CS37b)" ·
  [test](../../server/src/core/audit/audit-words.spec.ts) "names the report number Report no., one name for a store’s and a loan holder’s, in each language, as typed (CS37b; second review 2-9)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "keeps a reported sale’s report number with the report when the sale’s Reference is edited, in the same save: Sales reported, the invoice and the same-number line read the new one; cleared, none (review 8)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "writes the draft’s own Invoice created row as the invoice route writes it, so the invoice’s History starts with it; the record’s row names the sale and the invoice (ADR-018)" ·
  [test](../../server/test/consignment-back-and-day.e2e-spec.ts) "carries the kind on the audit rows of Hand over, Take back, Close, their undos and Move the day, as a raise and Report sold do; a loan’s carry none (step 7’s leftovers)" ·
  [test](../../server/src/core/audit/audit-words.spec.ts) "names a consignment record’s raise, change, cancel, hand-over and day by its kind, a loan’s as Lent record" ·
  [test](../../server/src/core/audit/audit-words.spec.ts) "names it in each language" ·
  [test](../../server/test/organization-deletion.e2e-spec.ts) "writes its README in the language the app shows, with a glossary (ADR-071)" ·
  MC-4716
- **Sales up to is today or an earlier day,** in the organization's
  days: a later one is refused, "Choose the last day the store's report
  covers: today or an earlier day.", nothing written. The field and
  Sales reported's column read Sales up to, "The last day the store’s
  report covers." under the field, where they read Sold through, which
  was taken for a quantity. The hint under Next report due once moved
  is brought into view, never left under the buttons at Larger text. A line sent at
  the price the read proposed, the store's list's in its currency, is
  saved as the list's, as New order saves one; any other price as
  typed. The store's report number is the sale's reference too, so the
  invoice prints it as it prints a customer's order reference, and
  Report sold's audit row keeps it. An Edit of the sale's Reference changes
  the report's number in the same save, so Sales reported and the
  same-number line read what the sale prints; cleared, the report has
  none. Edit says so under Reference: "The store’s report number.
  Changing it here changes it on {record} too.", "The holder’s…" on a
  loan.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--report-sold-makes-a-sale-its-shipment-and-a-draft-invoice-cq2a-cq3a-ce1-ce4-ce10-ce11) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "saves a price the read proposed as the list’s and any other as typed; keeps the store’s report number as the sale’s reference, which its invoice prints, and in Report sold’s audit row; refuses a Sales up to after today, nothing written (step 7’s leftovers; CS37b)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "keeps a reported sale’s report number with the report when the sale’s Reference is edited, in the same save: Sales reported, the invoice and the same-number line read the new one; cleared, none (review 8)" ·
  [test](../../client/src/orders/edit-order-dialog.test.tsx) "says a sale reported from a consignment record keeps its Reference on the record too" ·
  [test](../../client/src/orders/edit-order-dialog.test.tsx) "says a sale a loan’s holder bought keeps its Reference on the record too, naming the holder" ·
  [test](../../client/src/loans/report-sold-dialog.test.tsx) "names its day Sales up to, the last day the store’s report covers" ·
  [test](../../client/src/loans/report-sold-dialog.test.tsx) "brings the hint under Next report due into view once the day is moved"
- **The sale's History starts as a sale made by hand starts:** Order
  created, its confirmation as Order updated, and Shipped, each as its
  route writes it and each naming the record, Reported from; then the
  draft's Invoice created, then the record's own row. Every row of one
  report carries the request's actor, IP and user agent, and is written
  only once the save commits, so a refused report writes none. Void
  shipment on a reported sale names the record in its row.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#requirements-as-confirmed-2) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "writes the sale’s own rows as a sale made by hand has them, each as its route writes it and naming the record, once the save commits, every row of the report with the request’s actor, IP and user agent; a refused report writes none; the void’s row names the record (CS9a)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "reads a reported sale’s History oldest first as created, confirmed and shipped, and its draft invoice’s as created (CS15a)"

## A consignment record, taken back, closed and late

- **Take back and Close what will not come back are the lent
  record's,** held to what is still with the store, what it reported
  sold counted: of 10 handed over and 6 sold, 5 taken back is refused,
  "Only 4 of SOAP are still with them". The record closes itself when
  handed over equals sold, back and closed together.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--a-consignment-record-is-a-second-kind-of-lent-record-cq1a-cd5a-cd6a) ·
  [test](../../server/test/consignment-back-and-day.e2e-spec.ts) "closes itself at 10 handed over, 6 sold, 3 back and 1 lost; a take-back or a close of more than is still with the store is refused, saying how many, what it sold counted (R7)" ·
  [Help](../../client/src/help/guides/en/loans.md#goods-on-consignment-consignment)
- **Close says that goods the store pays for are reported sold
  instead:** goods a store pays for are goods sold to it, so Close
  what will not come back… on a consignment record reads "If the store
  pays for goods lost in its care, use Report sold instead."; a loan's
  says nothing of it.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--how-it-behaves) ·
  [test](../../client/src/loans/close-dialog.test.tsx) "tells a consignment record’s Close that goods the store pays for are reported sold instead, and a loan’s nothing of it" ·
  MC-4712
- **Its day is the next report due,** required at the raise, and late
  the day after it, never on it, by the lent record's rule; one to hand
  over is never late. Move the report day… moves it with why, kept in
  History as "Next report due moved from … to …", and its dialog and
  refusals name the next report due; a loan's keep Move the day… and
  Expected back. Its preview warns of no
  lot, where a loan's warns of a lot that expires before the new day:
  the day is a report's, not the goods' return, and its lots are held
  to the store's minimum days left at Hand over.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--the-day-is-the-next-reports-cq4a-ce2-ce12) ·
  [test](../../server/test/consignment-back-and-day.e2e-spec.ts) "is late the day after its next report due, never on it, nor while to hand over; Move the day moves it with why and clears it, warning of no lot that expires before the new day, where a loan’s warns; its refusals say the next report (R8, CE2, CS3a)" ·
  [test](../../client/src/loans/move-day-dialog.test.tsx) "words a consignment record’s day as its next report’s: the title, the field, its help, each refusal and the message after the save" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "offers Move the report day… on a consignment record, and words a day moved by hand there as its next report’s in History"
- **Report sold may carry the next report due,** moved in the same
  save and kept in History as a move at that report, its sale in place
  of why, a link for a reader who may view orders, worded in the
  reader's language. The day is held to Move
  the day's own check: a day before today is refused, "Choose today or a
  later day.", nothing written. The day the record already has moves
  nothing and is no error while it has not passed; a report that closes
  the record moves no day; the report's void leaves the day where it is,
  History keeping the move.
  A move at a report is not counted as moved, on the list, its export or
  the record's page, and Report sold's audit row carries the day's from
  and to.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--the-day-is-the-next-reports-cq4a-ce2-ce12) ·
  [test](../../server/test/consignment-back-and-day.e2e-spec.ts) "moves its next report due at a report, in the same save, kept as a move at that report with its sale and left out of the moved count; a day before today refused by Move the day’s check, nothing written; the day it has, once past, refused for want of the next (CS31a), and a report that closes it moves none; the void leaves the day where it is; the audit row carries the day from and to (CS8a)" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "words a day moved at a report in History with its sale a link, and counts it not as moved (CS8a)" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "names a day moved at a report’s sale without a link for a reader who may not view orders"
- **Once the next report due has passed, Report sold asks for the next
  one,** unless the report sells all that is with the store, which
  closes the record. The read before the dialog says the day has passed;
  the field starts empty, under it "{day} has passed. Choose the next
  report's day."; saved empty, the report is refused at that field,
  nothing written, the server refusing it in the same words. Saved with
  a day, held to Move the day's check, the record is late no more on the
  list, Home and the bell. A day not yet passed may stay as it is.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--the-day-is-the-next-reports-cq4a-ce2-ce12) ·
  [test](../../server/test/consignment-back-and-day.e2e-spec.ts) "asks for the next report’s day once its day has passed: refused without one, nothing written; saved with one, late no more on the list, Home and the bell; a report that closes the record asks for none; a day not yet passed may stay (CS31a)" ·
  [test](../../client/src/loans/report-sold-dialog.test.tsx) "asks for the next report’s day once the day has passed, the field empty and saying so; saved empty, it stops there, nothing sent; a report of all that is with the store asks for none (CS31a; words.md’s ⑮)" ·
  [test](../../client/src/loans/report-sold-dialog.test.tsx) "sends the next report’s day chosen once the day has passed (CS31a)" ·
  MC-4728

## A consignment record, read

- **On consignment lists consignment records alone,** as Lent lists
  loans, by the kind it asks for; a list that asks for none keeps to
  loans. Each row says the day it was sent, in the organization's days,
  and by unit what was sent, sold, back and is still with the store;
  its quick filters, Late and Due within 7 days, and their counts are
  its own. Its export has its own columns: no why, the day sent, the
  next report due, sent, sold and back, the status On consignment where
  a loan's reads Lent.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--the-day-is-the-next-reports-cq4a-ce2-ce12) ·
  [test](../../server/test/consignment-reads.e2e-spec.ts) "lists On consignment by its kind, with what was sent, sold and back and the day sent, its counts and quick filters its own, and Lent unchanged (R9, CS2a, CS8a)"
- **The list sorts by the day sent,** the longest at the store first or
  the latest, those not yet handed over after, a page at a time; a
  cursor of another order is refused.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--the-day-is-the-next-reports-cq4a-ce2-ce12) ·
  [test](../../server/test/consignment-reads.e2e-spec.ts) "sorts by the day sent either way, a page at a time, those not handed over after, and refuses another order’s cursor (CE12)"
- **Each tab says how many open records it holds,** in one read: Lent's
  and On consignment's to hand over or out, Borrowed's still here;
  closed and cancelled ones are left out.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#requirements-as-confirmed-2) ·
  [test](../../server/test/consignment-reads.e2e-spec.ts) "counts the open records each tab holds in one read, closed and cancelled left out (#873’s 17)" ·
  [Help](../../client/src/help/guides/en/loans.md#read-the-list-list) ·
  MC-4721
- **The record says each line's and lot's Sold, and the sales
  reported,** the last first: each with its sale, the store's report
  number, the day sold through, how many and its invoice still
  standing. A report whose shipment was voided stays, with who voided
  it, when and why, its quantity no longer sold. A lot is flagged by the
  store's minimum days left, where a loan's is flagged by its day
  expected back; none where the store asks no minimum. The sale's own
  page names the record it was reported from.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--report-sold-makes-a-sale-its-shipment-and-a-draft-invoice-cq2a-cq3a-ce1-ce4-ce10-ce11) ·
  [test](../../server/test/consignment-reads.e2e-spec.ts) "reads each line’s Sold and the sales reported with their invoices, a voided one kept with who, when and why; a lot flagged by the store’s minimum days left, a loan’s by its day (R9, CS3a, CS9a)" ·
  [test](../../server/test/consignment-reads.e2e-spec.ts) "names the record a sale was reported from on the sale’s read, and the lookup says a record’s kind (R9)"
- **Home's tile Lent and borrowed · On consignment** counts the
  consignment records On consignment lists with On consignment chosen,
  and their late by that tab's own Late, by the one condition the list
  counts by, in the same read as Lent's, whose figures are unchanged
  beside it. It waits hidden beside Lent, seen with the stock and
  leading for whoever moves it; its late records are a line of their
  own in Home's panel, hidden or not, which opens On consignment with
  Late chosen. A Home saved before the tile came keeps its tiles, their
  order and what was hidden, the new tile hidden after Lent.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--the-day-is-the-next-reports-cq4a-ce2-ce12) ·
  [test](../../server/test/home.e2e-spec.ts) "opens, from each tile, as many rows as it counts, the late among them" ·
  [test](../../server/test/home.e2e-spec.ts) "keeps a Home saved before On consignment as it was, the new tile hidden after Lent (CS10a)" ·
  [test](../../client/src/home/home-cards.test.ts) "opens each tab with its status chosen, and its late line with Late chosen" ·
  MC-4706
- **Movements, the stock card and the stock export word a hand-over
  to a store Moved: on consignment,** from the record's kind, where a
  loan's reads Moved: lent; nothing new is stored. A shipment Report
  sold made names its record beside its sale, For SO-… · CSG-…, each a
  link on the screen.
  [ADR-099](../adr/0099-goods-with-another-party.md#amendment-december-2026--consignment-out-its-second-branch) ·
  [test](../../server/test/consignment-reads.e2e-spec.ts) "words a hand-over to a store On consignment in Movements and its export, from the record’s kind, a loan’s Lent; a reported sale’s shipment names its record beside the sale (CS4a, R11)" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "names a reported sale’s consignment record beside the sale, each a link" ·
  MC-4709

## A consignment record's paper, Goods on consignment

- **A consignment record prints Goods on consignment,** a lent record's
  paper in its own words: From, the organization sending the goods; no
  why; Next report due where a loan's says Expected back; Sent where it
  says Lent; and the line that the goods remain the organization's
  property until sold. To hand over, it lists each item and how many;
  once handed over, each lot that left. Once anything is sold, back or
  closed it is the store's statement: Sold, Back and Still with you
  beside each lot, as of the day printed in the organization's days,
  and a third block under Handed over by and Received by, Confirmed by
  the store, a name in print, a signature and a date. Cancelled, it
  prints CANCELLED, nothing on consignment, with neither the line nor
  the blocks.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--the-paper-is-also-the-statement-ce3) ·
  [ADR-071, amended](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-december-2026--an-eleventh-document-goods-on-consignment-adr-099) ·
  [test](../../server/test/documents.e2e-spec.ts) "prints each field and no price: no why and the next report due, items before hand-over, their lots Sent after, and once anything is sold or back the store’s statement as of today, Sold beside Back, with a third block for the store; a cancelled one as cancelled (R10, CE3)" ·
  [test](../../server/src/core/documents/two-languages.spec.ts) "prints each value of the ten once, its dates as YYYY-MM-DD" ·
  [Help](../../client/src/help/guides/en/loans.md#goods-on-consignment-consignment) ·
  MC-4702
- **It has no price and prints as a loan's does:** for whoever may see
  the record, in the store's document languages, a label in each and
  its value once, an item missing a required name refused. A refused
  link answers with a page whose way back is the record.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--the-paper-is-also-the-statement-ce3) ·
  [test](../../server/test/documents.e2e-spec.ts) "prints in the store’s two languages, and answers a refused link with the readable page back to the record (R10, ADR-054)" ·
  MC-4702

## A lent record, handed over

- **Hand over proposes each line's lots and shelves from the place
  chosen,** and the places inside it marked available, earliest expiry
  first, as an order's Ship proposes them. It never proposes an expired
  lot, nor a lot that expires before the day expected back: the test a
  customer's minimum shelf life uses, with the days from the
  organization's today to that day, so a lot whose printed day is the day
  expected back is proposed. Each lot left out is named with why. Once
  the day expected back has passed, only the expired are left out.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "proposes each line’s lots from a site, earliest expiry first, naming the expired lot and the one that expires before the day expected back, the lot whose day is that day proposed (R3, S6a, S11a)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "leaves no lot out but the expired once the day expected back has passed, and works the line’s warning out again from the day (S11a)" ·
  [Help](../../client/src/help/guides/en/loans.md#hand-over-hand-over)
- **Where too few lots last until the day expected back, the line is
  proposed short** and says how many last; Hand over is refused, "only
  {count} of {quantity} last until {due}", until the rest is chosen by
  hand. The application never chooses a lot that expires while lent.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "proposes a line short where too few lots last, says how many do, and refuses Hand over until the rest is chosen by hand, that lot then warned of on the record’s line (S8a)"
- **The proposal takes no more of an item than confirmed sales leave
  free,** by the hold's own rule: a sale holds stock by item, not by
  shelf, so what can go is the item's usable stock less every hold, at
  every place. The rest of the line is short for that reason, beside
  expired and expiring before the day back, with how many can go, how
  many are held and the orders that would go short; a place's figure in
  Take from is the proposal's, so it falls with it, to 0 where sales
  hold the item in full, the place still one the lots are proposed from:
  holds never make a place By hand only. Where the place itself holds
  less than the holds leave free, the line says the place's own
  shortfall, as any short place, and not the holds'. An expired lot
  asked for is no stock a sale may be promised, so it goes past the
  holds, the line's other lots within them. Otherwise Hand over is
  refused in the words the shared check uses after the button, "Only
  {takeable} of {sku} can go: {held} are held for {orders}. Ship that
  order first, or edit the record to what can go.", Raise and hand over
  now's ending "or lend what can go". The dialog says it before the
  button, under the line, and Hand over stays off while it shows, with
  Edit the record beside Cancel; each order is a link for a reader who
  may open orders, opening it in a new tab, as Ship's does, so what is
  typed in the dialog stays. To a reader who may not, the server sends no order's
  number or id, and the line and the refusal say "held for confirmed
  orders". By hand, an expired lot or a lot
  at a place not available is no stock a sale may be promised, so no
  hold stops it: the shared check counts only usable stock at places
  marked available. Raise still warns, never refuses.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "proposes no more of an item than confirmed sales leave free, the rest short for that reason; the place’s figure falls with it, and the refusal before and after the button is one, ending as Raise and hand over now needs (K31, S39a)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "lets goods no sale may be promised leave by hand though sales hold every usable one: an expired lot, and a lot at a place not available (K31, S39a)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "keeps a shelf whose item sales hold in full a place the lots are proposed from, its figure 0, the held line said before the button, never By hand only (2nd 1)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "says a place’s own shortfall, not the holds’, where the place holds less than sales leave free (2nd 2)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "proposes an expired lot asked for past the holds, though sales hold every usable unit, and hands it over (2nd 3)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "names the orders that hold stock only to a reader who may open orders; to others the line and the refusal say confirmed orders (2nd 19, S55a)" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "says confirmed orders, naming none, for a reader who may not open orders, to whom the server sends none (2nd 19, S55a)" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "says before the button what the holds leave, the order a link, with Hand over off and Edit the record beside Cancel" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "lists the places of an item sales hold in full as any, each 0 of the line, chooses the first and says why before the button, never By hand only (2nd 1)"
- **A lot asked for is proposed first, as a lot chosen by hand,** for
  as much as it holds at the place chosen and the places inside it
  marked available, expired or expiring before the day back or not,
  with the warning a lot chosen by hand gets; the rest of the line comes
  from the other lots by the usual proposal. Where it holds less than
  the line there, or nothing, one grey line says so. Stock held for a
  confirmed sale is refused for it as for any lot.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "proposes the lot asked for first, for as much as it holds there; where it holds less, the rest from the other lots by the usual pick, saying what it held (D7a, S18a)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "proposes as usual where the lot asked for is no longer at the place chosen, saying it holds none there (S18a)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "proposes the lot asked for expired or expiring before the day back, as a lot chosen by hand, each pile saying so, and hands it over (S18a, S6a)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "refuses the lot asked for where a confirmed sale holds it, as any lot (S18a, R3)" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "proposes the lot asked for first, “asked for” beside it, with the amber line of a lot chosen by hand, and says in grey that it holds only 5 there; Hand over sends the proposal (S18a)" ·
  [test](../../client/e2e/lend-from-a-lot.spec.ts) "a lot’s page, Lend…: the lot asked for, then Hand over proposes it first, the rest from another lot, and hands both over (S18a)"
- **Take from lists only the places of our own that hold some of the
  record,** as Ship from lists a sale's, in three kinds. First the
  places the lots are proposed from, each figure the proposal's own
  total there, so the list and the proposal never disagree: the one
  that hands over the most first, of places that hand over the same
  the more exact first; a zone only where it hands over more than any
  one exact place inside it, of nested places that hand over the same
  the highest alone. In that same run, a site as "whole site" where two
  or more places inside it hold some, by the proposal or by hand, so a
  line can be split by hand across its shelves. Last, under By hand
  only, each place that holds some but nothing the proposal may take,
  its lots expired or not lasting until the day back, or the place not
  available, for those three reasons alone and never for what confirmed
  sales hold, its figure what Choose the lots by hand lists there; the
  dialog never chooses one, and choosing one opens Choose the lots by
  hand at once, every field empty, nothing filled in for the person.
  Never a holder's place. The first place the lots are
  proposed from is chosen as the dialog opens; with places by hand
  alone none is, and one grey line says no lot can be proposed. Only
  where no place of our own holds any of the record does the dialog
  say nothing can be handed over, with Hand over off. One grey line
  says first that only places holding these goods are listed, then how
  many others hold none. The figures are the proposal's, so what
  confirmed sales hold is left out of them as it is of the proposal.
  One hand-over takes from one site: where a line is short at the place
  chosen and another site holds the rest, one grey line under it says
  "One hand-over takes from one site. {site} holds the rest: move it
  here first, or lend what is here and raise a second record.", and
  Help's Hand over says the same; an item with nothing at the place
  chosen reads "None of {sku} is at {place}." in place of an empty
  table.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over-places.e2e-spec.ts) "lists only the places that hold some of the record, the one that hands over the most first, of equals the more exact, then those by hand only, and never one that holds none (S27a, S32a)" ·
  [test](../../server/test/lent-hand-over-places.e2e-spec.ts) "gives at each place marked available what the proposal read there hands over, a site, a shelf and a short one alike (S27a)" ·
  [test](../../server/test/lent-hand-over-places.e2e-spec.ts) "gives at a place not available, by hand only, every pile Choose the lots by hand lists there, expired or not (S32a)" ·
  [test](../../server/test/lent-hand-over-places.e2e-spec.ts) "lists a place by hand only for an expired lot alone, a lot that does not last until the day back, and a place not available; with those alone, no place the lots are proposed from (S32a)" ·
  [test](../../server/test/lent-hand-over-places.e2e-spec.ts) "lists a site as a whole where two or more places inside it hold some, of equals after them, and none where one does; from it every pile is there to choose by hand (S32a)" ·
  [test](../../server/test/lent-hand-over-places.e2e-spec.ts) "lists no place where none of our own holds any of the record, for the dialog’s alert (S32a)" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "never lists a holder’s place in Take from, for a record or for lines typed, though it holds the goods (S27a)" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "says under a line short here that another site holds the rest, and what to do" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "says an item has none at the place chosen, in place of an empty table" ·
  [test](../../server/test/lent-hand-over-places.e2e-spec.ts) "marks as listed every exact place, a place above only where it hands over more of some line, and of nested places handing over the same the highest alone, dropping no row (#882, R7)" ·
  [test](../../server/test/lent-hand-over-places.e2e-spec.ts) "marks as listed a site the read gives as a whole, though it hands over no more than one place inside it, and a zone only where it hands over more (#882, R7, S32a)" ·
  [test](../../client/src/loans/take-from.test.ts) "starts at the first listed, never at one the goods leave by hand only, and with those alone at none" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "opens with the place that hands over the most chosen and its lots proposed, lists only places holding some, the whole site, then By hand only, and says first what is listed" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "opens Choose the lots by hand at once for a place by hand only, every pile there with its warnings, and sends what is typed (S32a)" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "opens every Take field empty at a place by hand only, though the proposal would take some there: nothing is filled in for the person (review 30, K27)" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "with places by hand only alone, chooses none, says why in grey, with no grey bars and Hand over off (S32a)" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "with no place holding any, says so, with no list, no grey bars and Hand over off, though there are two sites (K2)" ·
  [test](../../client/e2e/lent-records.spec.ts) "Take from lists what holds the goods: from Lent and borrowed, Hand over opens with the place that hands over the most chosen and its lots proposed, each place with its figures (S27a)" ·
  [test](../../client/e2e/lent-records.spec.ts) "goods kept for display, their only lot expired: Lend says what is on hand and that none is usable, Raise, then Hand over chooses no place and they leave by hand from their place under By hand only, with the expired lot’s warning (S32a, S33a)" ·
  [test](../../client/e2e/lent-records.spec.ts) "a line of 50 split 30 and 20 across two shelves by hand, through Take from’s whole site, listed after the shelves that each hand over as much (S32a)" ·
  [Help](../../client/src/help/guides/en/loans.md#hand-over-hand-over)
- **The place asked for is chosen where it hands over the whole
  record,** marked "asked for" in Take from; otherwise the place that
  hands over the most is, and one grey line says why: the place asked
  for can hand over only part of the record, its goods leave it by hand
  only, which the line says with how to choose it, or holds nothing of
  it now.
  Take from stays a choice.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../client/src/loans/take-from.test.ts) "says why the place asked for is not chosen: it hands over only part, or nothing now" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "says the place asked for can be taken from by hand only, where it is so, and what to do (review 33)" ·
  [test](../../client/src/loans/take-from.test.ts) "starts at the place asked for where it hands over every line in full, never where the goods leave by hand only" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "chooses the place asked for where it hands over every line, marked so in the list" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "chooses the best place where the one asked for hands over only part, and says why in grey" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "chooses the best place where the one asked for holds nothing now, and says why in grey" ·
  [test](../../client/e2e/lent-records.spec.ts) "Lend… from a place’s row in Inventory keeps that place: Raise, then Hand over has it chosen and marked asked for, though another hands over as much (S30a)"
- **By hand, any lot and any place may go,** an expired lot or a place
  not available among them, such as a broken unit out for repair. A lot
  that expires before the day expected back is a warning, never a
  refusal: the proposal says so of each lot, and once handed over the
  record's line says so, worked out from the lot's expiry and the day
  expected back each time it is read, never kept, so a new day changes
  it; only while some of the lot is still with the holder, a lot back,
  closed or sold whole needing no warning, as a consignment record's
  Fewer than {days} days left (#873's 28). An expired lot with a figure
  typed on it is one amber line too, that it has expired and goes only
  if that is intended (K25).
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "says in one amber line that an expired lot chosen by hand has expired, once a figure is typed on it (review 28, K25)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "lets an expired lot leave a place not available when chosen by hand, a broken unit out for repair (R3)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "leaves no lot out but the expired once the day expected back has passed, and works the line’s warning out again from the day (S11a)" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "flags a loan’s lot that expires before the day back only while the holder still has some of it" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "flags a consignment record’s lot short of the store’s days only while the store still holds some of it" ·
  MC-4731
- **Hand over is once and whole.** Each lot moves from its shelf to the
  place that stands for the holder, made the first time goods go to
  them, as a move that names the record; On hand and Stock value stay to
  the cent, and Usable and Free fall by what left. The record reads Lent,
  with Received by, the name signed on the paper, which can be corrected
  after.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "hands over once and whole: the shelf falls and the holder’s place rises, On hand and Stock value stay to the cent, Usable and Free fall by what left, each lot a transfer naming the record; Received by kept and corrected (R3, E4)"
- **Refused before anything moves,** each saying how much can go and
  what is in the way: less at the place chosen than the record lends,
  saying to edit the record first; a shelf holding less than chosen;
  stock held for a confirmed sale, naming the orders, or issued to a run
  at that place, by the figures a ship back reads; lots chosen by hand
  that are not the item's, or that do not add up to the line. Each such
  refusal, and Take back's, Close's, Give back's and Lost or damaged's
  at a row, names its line, and its lot where one is refused, by their
  ids, so the dialog says it at that row whatever the words say:
  VITC-1000's refusal is never placed at VITC-100; where the line it
  names is not one the dialog shows, at the dialog's top. Raise and hand over
  now has no record yet, so its refusals name none: lots that do not add
  up read "What you chose for {sku} adds up to {sum}, not {quantity}.
  Choose the other {rest}, or lend {sum}.", and a lot of another item
  "Lot {lot} belongs to {otherSku}, not {sku}. Choose a lot of {sku} for
  this line.", and lots for an item none of its lines lends "{sku} is not
  one of the items you are lending. Remove its lots, or add a line for
  it." Choose the lots by hand says under each line "{sum} of
  {quantity} chosen" as figures are typed, and Hand over stays off until
  every line adds up, so these refusals are rarely met. A line that does
  not add up says by how many, "{sum} of {quantity} chosen: {over} too
  many" or "…: {under} more to choose", in the error colour with its
  mark, the words carrying it, and Hand over is described by those lines,
  so a screen reader hears why it is off; for a loan and a consignment
  record alike. Report sold's lots chosen by hand say the same under
  each line, by Sold.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "refuses at the line, nothing moved: stock held for a confirmed sale, naming it and how many can go; less than the record lends; a shelf holding less; lots chosen by hand that are not the item’s or do not add up (R3)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "refuses in Raise and hand over now, in words that name no record, lots chosen by hand that do not add up and a lot of another item, saving nothing (2nd 4)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "refuses in Raise and hand over now lots chosen for an item not among the lines, naming the item and no record (S61a)" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "says under each line chosen by hand how many of it are chosen, and keeps Hand over off until every line adds up, a line that does not saying by how many, too many or more to choose, in the error colour, the button described by it (2nd 4, CS32a)" ·
  [test](../../client/src/loans/report-sold-dialog.test.tsx) "says by how many the lots chosen by hand are too many or too few, as Hand over does" ·
  MC-4730 ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "names the line it refuses by its id, never by its code in the words: VITC-1000 beside VITC-100, at Hand over, Raise and hand over now and Take back (review 11)" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "says a refusal under the line its code names, VITC-1000 beside VITC-100, never by finding a code in its words (review 11)" ·
  [test](../../client/src/loans/hand-over-dialog.test.tsx) "says a refusal at the dialog’s top where the line it names is not one shown, never nowhere (2nd 20)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "names the line and the lot it refuses by their ids at Take back and Close, and the line at Give back and Lost or damaged here (review 11, 2nd 14)" ·
  [test](../../client/src/loans/close-dialog.test.tsx) "says a refusal at the row its line and lot name, never above, as Hand over and Take back do (review 11, 2nd 14)" ·
  [test](../../client/src/loans/settle-dialog.test.tsx) "says a refusal at the row its line names, never above, as Hand over and Take back do (review 11, 2nd 14)"
- **Undo hand-over puts each lot back on the shelf it left,** by the
  movements the hand-over wrote, named by their ids, never matched by
  their times; the record is to hand over again, with no hand-over of its
  own, and the one undone is kept in History with who undid it, when and
  why. It needs a reason, and is refused where
  nothing is handed over; once anything is back, saying to take the rest
  back or undo each take-back first; once anything is closed, saying to
  take the rest back or undo the close first; and once lot tracking has started
  for an item that left with no lot, saying to take the goods back.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--take-back-in-parts-and-every-posting-can-be-undone-r4-e1-e7-e11) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "undoes a hand-over by the movements it wrote, each lot back on the shelf it left, the record to hand over again; refused where nothing stands to undo (E11; #825’s 31)" ·
  [test](../../server/test/lent-take-back.e2e-spec.ts) "undoes the last take-back by the movements it wrote, its goods to the holder’s place again and a record it closed lent again; refuses one not the last, none, a shelf holding less, and Undo hand-over while anything is back (E11; #825’s 31)" ·
  [test](../../server/test/lent-take-back.e2e-spec.ts) "takes back an item lent before its lot tracking started in its start lot, each record naming the lot with a line in its History; Undo hand-over refused after that, the last take-back still undone (S2a, F62)" ·
  [test](../../server/test/lent-close.e2e-spec.ts) "refuses a record not handed over, a line not on it, lost or damaged with nothing said, a lot for an item without lots and more than is still with them, nothing moved; closes the rest and the record with it, its undo lending it again; Undo hand-over refused once anything is closed (R5, F62)"
- **What each holder's place holds is what its records say is still with
  that holder,** what left less what is back, closed and sold, walked
  over every record of both kinds by a test and by the demo's
  read-back. What such a place is, and how
  Stock reads it, are
  [Stock's rules](stock.md#a-place-that-stands-for-whoever-holds-goods).
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "walks every record: the stock at each holder’s place is what its records say is still with them (R1, E10)" ·
  [test](../../server/test/lent-take-back.e2e-spec.ts) "takes back in parts: of 10 lent, 6 good to Shelf A and 2 damaged to Quarantine leave 2 still with them, each a transfer naming the record, On hand and Stock value to the cent; 3 more refused; the last 2 close it (R4, E1)"
- **Proposing, handing over, correcting Received by and undoing are
  stock.move.**
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "is proposed, handed over, corrected and undone with stock.move alone, and never across organizations (A3)"

## A lent record, taken back

- **Goods come back in parts, a take-back each time:** for each line,
  or each lot of it, how many, Good or Damaged, and the shelf, any place
  of our own, a place not available among them. Each lot moves from the
  place that stands for the holder to that shelf, as a move that names
  the record; On hand and Stock value stay to the cent, and Usable rises
  by what is back on a shelf marked available. Damaged needs what is
  wrong, kept on the take-back and the move, never in History.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--take-back-in-parts-and-every-posting-can-be-undone-r4-e1-e7-e11) ·
  [test](../../server/test/lent-take-back.e2e-spec.ts) "takes back in parts: of 10 lent, 6 good to Shelf A and 2 damaged to Quarantine leave 2 still with them, each a transfer naming the record, On hand and Stock value to the cent; 3 more refused; the last 2 close it (R4, E1)" ·
  [Help](../../client/src/help/guides/en/loans.md#take-goods-back-take-back)
- **Still with them is what left less what is back,** worked out each
  time, by lot and by line; the record closes itself when nothing is
  still with them.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--take-back-in-parts-and-every-posting-can-be-undone-r4-e1-e7-e11) ·
  [test](../../server/test/lent-take-back.e2e-spec.ts) "takes back in parts: of 10 lent, 6 good to Shelf A and 2 damaged to Quarantine leave 2 still with them, each a transfer naming the record, On hand and Stock value to the cent; 3 more refused; the last 2 close it (R4, E1)"
- **Refused at its line, nothing moved:** more of a lot, or of an item
  without lots, than is still with them, saying how many are; a lot the
  record did not lend of that item, or one for an item without lots; a
  line not on the record; Damaged with nothing said of what is wrong;
  a shelf of another organization, or that stands for a holder; and a
  record not lent, saying why.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--take-back-in-parts-and-every-posting-can-be-undone-r4-e1-e7-e11) ·
  [test](../../server/test/lent-take-back.e2e-spec.ts) "refuses a line not on the record, Damaged with nothing said, a lot it did not lend, a lot for an item without lots, more of a lot than is with them, another organization’s place and a record not handed over, nothing moved (R4)"
- **Take back… checks itself before anything is sent,** a row for each
  lot still with the holder: more than is still with them is refused at
  its quantity, saying how many are, as are a place not chosen and
  Damaged with nothing said of what is wrong. Damaged proposes the first
  place not available at the site the goods were taken from, never
  another warehouse's, so it cannot be shipped by mistake; Good the place
  the goods were taken from, or the one place available. A row left
  empty stays with them.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--take-back-in-parts-and-every-posting-can-be-undone-r4-e1-e7-e11) ·
  [test](../../client/src/loans/take-back-dialog.test.tsx) "opens on the first quantity, a row for each lot still with them; more than is with them refused at its field, and Damaged with nothing said, nothing sent (R4; the table’s rows 10 and 12)" ·
  [test](../../client/src/loans/take-back-dialog.test.tsx) "proposes the shelf for Good and the place not available for Damaged, and sends each row typed, the rest left with them (R4, E1; the table’s row 11)" ·
  [test](../../client/src/loans/take-back-dialog.test.tsx) "proposes for Damaged a place not available at the site the goods left from, never another warehouse’s (review 43’s 11)"
- **The record is locked before each save,** so two take-backs sent at
  once never take back the same unit twice: the second reads what the
  first left.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--take-back-in-parts-and-every-posting-can-be-undone-r4-e1-e7-e11) ·
  [test](../../server/test/lent-take-back.e2e-spec.ts) "locks the record first, so two take-backs sent at once leave the figures right (E7)"
- **Undo the last take-back sends its goods to the holder's place
  again,** by the movements it wrote, named by their ids, each from the
  shelf it reached, in the lot the record names; a record it closed is
  lent again, and the take-back is kept with who undid it, when and
  why. It needs a reason, and names the take-back the page showed as
  the last: one not the last is refused, so one recorded meanwhile is
  never undone by mistake. Refused where none stands, and where the
  shelf no longer holds what it put there.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--take-back-in-parts-and-every-posting-can-be-undone-r4-e1-e7-e11) ·
  [test](../../server/test/lent-take-back.e2e-spec.ts) "undoes the last take-back by the movements it wrote, its goods to the holder’s place again and a record it closed lent again; refuses one not the last, none, a shelf holding less, and Undo hand-over while anything is back (E11; #825’s 31)"
- **Each undo asks why first,** refused at its field without one: Undo
  hand-over, greyed under More with its reason once anything is back or
  closed; Undo the last take-back and Undo the last close, each naming
  what it moved, a closed record's too. An undo can itself be done again,
  so none asks "are you sure".
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--take-back-in-parts-and-every-posting-can-be-undone-r4-e1-e7-e11) ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "offers Take back… and, under More, Move the day…, Close what will not come back…, Undo the last take-back naming it and Undo hand-over greyed once anything is back; an undo asks why first and lands at the title (R4, R5; the table’s rows 9 and 13)"
- **Nothing undone leaves History:** a hand-over, a take-back or a close
  that was undone stays where it was, greyed with "undone" after it, and
  its undo is a line of its own with what it moved, why and who, as a
  borrowed record's give-back undone is; a hand-over undone and then
  handed over again keeps its line, with who received it. A cancel names
  who cancelled. Nothing that counts take-backs or closes counts an
  undone one: Back, Closed and Still with them, the status, the paper,
  Value lent, the list, the partner's page, Home's tile and late read as
  before it. Edit keeps each line it is sent by its id, so what was
  undone on it stays; removing a line a step undone names, or giving it
  another item or other words, is refused, "{item} can’t be removed:
  History holds a step for it that was undone. Change its quantity, or
  cancel this record and start a new one.", on a lent record and a
  borrowed one alike, so History never names another item. Edit shows
  such a line's item read-only and its Remove off, still reached by the
  keyboard, with that sentence beside the line.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--take-back-in-parts-and-every-posting-can-be-undone-r4-e1-e7-e11) ·
  [test](../../server/test/lent-undone.e2e-spec.ts) "keeps a take-back undone and a close undone with when, who and why, and every figure that counts them reads as before each, the record closed by each and open again (S29a, K8)" ·
  [test](../../server/test/lent-undone.e2e-spec.ts) "keeps a lent line an undone take-back names at Edit: changed in place by its id, and refused when removed or given another item (review 2, 2nd 5)" ·
  [test](../../server/test/lent-undone.e2e-spec.ts) "keeps a lent line an undone close names at Edit, refused when removed (review 2’s close half, 2nd 28)" ·
  [test](../../server/test/lent-undone.e2e-spec.ts) "keeps a borrowed line an undone give-back names at Edit: refused when removed or given another item, kept by its id (review 2, 2nd 5, C3)" ·
  [test](../../client/src/loans/lend-dialog.test.tsx) "keeps a line History names in Edit: its item read-only, Remove off yet reached by the keyboard, and why beside the line (2nd 5, S46a, S47a)" ·
  [test](../../client/src/loans/record-borrowed-dialog.test.tsx) "keeps a line History names in Edit: what it is read-only, Remove off yet reached by the keyboard, and why beside the line (2nd 5, C3, S46a, S47a)" ·
  [test](../../client/e2e/lent-records.spec.ts) "Edit keeps a line History names: its item read-only, Remove off yet reached by the keyboard, and why beside the line (2nd 5, S46a, S47a)" ·
  [test](../../server/test/lent-undone.e2e-spec.ts) "keeps each hand-over undone, the last first, once handed over again and once cancelled, with who received it and why; a cancel names who (S29a)" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "keeps in History a hand-over, a take-back and a close undone, each greyed with “undone” after it, its undo a line of its own with what, why and who (S29a)" ·
  [test](../../client/e2e/lent-records.spec.ts) "a take-back undone with a why stays in History, greyed with undone after it, its undo a line of its own with what, why and who (S29a)" ·
  [Help](../../client/src/help/guides/en/loans.md#undo-undo) ·
  MC-4643
- **The Activity log writes each quantity as the page writes one,** 6
  and never 6.0000, for every action on a lent or a borrowed record,
  what a change to a record's lines replaced included.
  [test](../../server/test/lent-undone.e2e-spec.ts) "writes every loans action’s quantities in the Activity log as the page writes them, 6 and never 6.0000, lent and borrowed (K22, #160)"
- **An item lent with no lot whose lot tracking starts** goes into the
  start lot at the holder's place, as at every place, and each record
  handed over names that lot for what left, what is back and what is
  closed; one with
  some of it still with the holder gains a line in its History, Lot
  tracking started, with the code, how many are still with them and
  the lot. Take back then asks for that lot, and the last take-back
  before the start is undone in it.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/lent-take-back.e2e-spec.ts) "takes back an item lent before its lot tracking started in its start lot, each record naming the lot with a line in its History; Undo hand-over refused after that, the last take-back still undone (S2a, F62)"
- **Taking back and undoing are stock.move.**
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/lent-take-back.e2e-spec.ts) "is taken back and undone with stock.move alone, and never across organizations (A3)"

## A lent record, closed

- **What will not come back is closed, never left open:** for each line,
  or each lot of it, how many and how it ended. Lost or damaged is a
  correction out of the place that stands for the holder, its detail
  lost or damaged and what happened required; handed out is a sample out
  of it, what happened optional. Each names the record, never the
  partner, and leaves at its pool's average, as any stock that leaves.
  What happened is kept on the close and the move, never in History.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-will-not-come-back-is-closed-at-the-value-that-left-r5) ·
  [test](../../server/test/lent-close.e2e-spec.ts) "closes 1 of 4 lent as lost at its pool’s average, 104.50 of 110.00, and its undo brings back what left, 110.00: the undo’s movement the mirror of the close’s, naming it (R5, S13a)" ·
  [test](../../server/test/lent-close.e2e-spec.ts) "brings back what left when 10 more came in at 7.00 between: 180.00, not the day’s average; 3 then taken back leave it there (R5)" ·
  [Help](../../client/src/help/guides/en/loans.md#close-what-will-not-come-back-close)
- **A sample may leave a holder's place, which is not available,** the
  one exception to "a place not available is never the source of a
  sample": the goods already left the building on the record. No other
  move reaches it.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-will-not-come-back-is-closed-at-the-value-that-left-r5) ·
  [ADR-042](../adr/0042-samples-and-stock-that-is-not-for-sending.md#decision--unavailable-locations-hold-stock-that-is-not-for-sending) ·
  [test](../../server/test/lent-close.e2e-spec.ts) "hands out a sample from the holder’s place, which is not available, naming the record and never the partner: a lot’s trace and Movements name the holder, Where it is now the holder’s place; once undone the trace names no one (F54)" ·
  [test](../../server/test/lent-close.e2e-spec.ts) "names our own people and their words as whoever received goods they handed out, in the reader’s language, so a recall reaches them (2nd 26)" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "names our own people by their words where goods they held were handed out, as text, never as no recipient (2nd 26)"
- **Still with them is what left less what is back less what is
  closed,** less what a store reported sold on a consignment record, or
  a partner bought of a loan;
  the record closes itself when nothing is still with them.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-will-not-come-back-is-closed-at-the-value-that-left-r5) ·
  [test](../../server/test/lent-close.e2e-spec.ts) "refuses a record not handed over, a line not on it, lost or damaged with nothing said, a lot for an item without lots and more than is still with them, nothing moved; closes the rest and the record with it, its undo lending it again; Undo hand-over refused once anything is closed (R5, F62)"
- **Refused at its line, nothing moved:** more of a lot, or of an item
  without lots, than is still with them, saying how many are; a lot the
  record did not lend of that item, or one for an item without lots; a
  line not on the record; lost or damaged with nothing said of what
  happened; and a record not lent, saying why. The record is locked
  before each save, as for a take-back.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-will-not-come-back-is-closed-at-the-value-that-left-r5) ·
  [test](../../server/test/lent-close.e2e-spec.ts) "refuses a record not handed over, a line not on it, lost or damaged with nothing said, a lot for an item without lots and more than is still with them, nothing moved; closes the rest and the record with it, its undo lending it again; Undo hand-over refused once anything is closed (R5, F62)"
- **Close what will not come back… checks itself before anything is
  sent,** a row for each lot still with the holder: more than is still
  with them, what happened not chosen, and lost or damaged with nothing
  said, each at its field. It and its undo are shown only to a role
  with stock.adjust; one with stock.move alone is told whom to ask.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-will-not-come-back-is-closed-at-the-value-that-left-r5) ·
  [test](../../client/src/loans/close-dialog.test.tsx) "refuses more than is still with them, no choice of what happened and lost with nothing said, each at its field; then sends lost and handed out (R5; the table’s rows 14 and 15)" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "shows no Close to a role without stock.adjust, and no Take back… or More without stock.move, each saying whom to ask (A3, #851)"
- **Undo a close brings back what it took to the holder's place,** one
  movement for each the close made, the same item, lot and quantity, the
  places swapped, each naming the one it reverses by its id, never
  matched by their times; so it comes back at the value that left, with
  every late cost given since, whichever came first, the cost, the close
  or the undo. A record the close closed is lent again, and the close is
  kept with who undid it, when and why. It needs a reason, and names the
  close: one undone already, or another record's, is refused. A movement
  is reversed at most once and never by itself, held by the database,
  two undos sent at once included.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-will-not-come-back-is-closed-at-the-value-that-left-r5) ·
  [test](../../server/test/lent-close.e2e-spec.ts) "closes 1 of 4 lent as lost at its pool’s average, 104.50 of 110.00, and its undo brings back what left, 110.00: the undo’s movement the mirror of the close’s, naming it (R5, S13a)" ·
  [test](../../server/test/lent-close.e2e-spec.ts) "the cost, then the close, then its undo: the 1 leaves at 5.00 and comes back at it" ·
  [test](../../server/test/lent-close.e2e-spec.ts) "the close, then the cost, then its undo: the 1 away carries 5.00 of the 50.00 and its undo brings 5.00 back" ·
  [test](../../server/test/lent-close.e2e-spec.ts) "the close, then its undo, then the cost: the cost follows the unit the undo brought back" ·
  [test](../../server/test/lent-close.e2e-spec.ts) "closes, undoes and closes again, each undo reversing its own close; the database takes a movement reversed once and never by itself (S13a)" ·
  [test](../../server/test/lent-close.e2e-spec.ts) "undoes a close once when two undos are sent at once, refusing the other, the pool where it was (S13a, E7)"
- **A close made before the item's lot tracking started** names the
  start lot from the start on, as what left does, and its undo brings
  the goods back into that lot at the holder's place.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-will-not-come-back-is-closed-at-the-value-that-left-r5) ·
  [test](../../server/test/lent-close.e2e-spec.ts) "undoes a close made before the item’s lot tracking started back into the start lot at the holder’s place, the close naming that lot (S2a, R5)"
- **A recall reaches the holder of goods handed out,** through the
  record the sample names: a lot's trace lists them among whoever
  received it, and Movements names them as the sample's recipient; a
  close undone is no longer a recipient. Our own people are named
  "Our own people · {their words}", in the reader's language, as text,
  never "No recipient recorded". Goods still lent are at the holder's
  place, which Where it is now names.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/lent-close.e2e-spec.ts) "hands out a sample from the holder’s place, which is not available, naming the record and never the partner: a lot’s trace and Movements name the holder, Where it is now the holder’s place; once undone the trace names no one (F54)"
- **Closing and its undo are stock.adjust,** the right that corrects a
  count, never stock.move alone.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/lent-close.e2e-spec.ts) "is closed and undone with stock.adjust, never with stock.move alone, and never across organizations (A3)"

## Lent records, listed and late

- **Late is a lent record past its day expected back,** in the
  organization's days: late the day after that day, never on it, and
  the days late counted from it. Only a lent record is late: one to hand
  over, closed or cancelled never is. Due back within 7 days is a lent
  record due today or in the 7 days after.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--expected-back-moved-with-a-reason-and-late-r6-e2-e8) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "lists the longest late first, then the soonest due, then to hand over and the ended; Late and Due back within 7 days by the organization’s days, late the day after its day and never on it, each quick filter counted with the others kept (R6, R8, E2)" ·
  [Help](../../client/src/help/guides/en/loans.md#read-the-list-list)
- **The list puts the longest late first,** then the rest lent, the
  soonest due first, then those to hand over, by their day, then the
  closed and cancelled, the latest raised first. Each quick filter, Late,
  Due back within 7 days and each status, counts with why, the day
  raised and the search kept. The one for goods out reads Out now, With
  a store now on On consignment, so its count is not read as the tab's
  open records; a record's status keeps its word. Partly back is a lent record with
  something back, worked out, never kept.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--expected-back-moved-with-a-reason-and-late-r6-e2-e8) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "lists the longest late first, then the soonest due, then to hand over and the ended; Late and Due back within 7 days by the organization’s days, late the day after its day and never on it, each quick filter counted with the others kept (R6, R8, E2)" ·
  [test](../../client/src/loans/lent-and-borrowed-page.test.tsx) "names the quick filter for goods out With a store now on On consignment, Out now on Lent, the status still On consignment"
- **The list keeps one partner who holds the goods,** a partner's
  page's See all, in its rows, its counts and its export; its chip,
  Held by: and the partner, sits under the filters and its × removes
  it, and the address keeps it, so Back returns to it. Our own people
  are no partner, so no page and no chip.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-may-drop-and-when-r14-d4a) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "keeps the records a partner holds, in the list, its counts and its export, as its page reads them: the first five of seven lent to it, late first, the heading’s count the rows See all shows; never another holder’s nor another organization’s (S22a)" ·
  [test](../../client/src/loans/lent-and-borrowed-page.test.tsx) "keeps the partner a partner’s page’s See all sets: its chip names who holds the goods, the read and Export take it, and its × removes it (S22a)" ·
  [test](../../client/src/loans/lent-and-borrowed-page.test.tsx) "names the partner that emptied it, by its own read, and Clear filters clears it (S22a)" ·
  MC-4635
- **The search finds a record** by its number or the holder's reference
  for it, as the top bar's lookup finds it, its holder, a partner by
  name or our own people by their words, an item on it, and a lot that
  left on it; each tab finds only its own kind.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--expected-back-moved-with-a-reason-and-late-r6-e2-e8) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "finds a record by its number, its holder, an item on it and a lot that left on it (R8, ADR-056)" ·
  [test](../../server/test/consignment-reads.e2e-spec.ts) "finds a record by the holder’s reference, for both kinds, each on its own tab (#873’s 16)"
- **The export is the list's records,** a line for each unit its lines
  lend in, since quantities in two units are not added.
  [ADR-057](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "exports what the filters keep as CSV, a line for each unit, its status as the list says it (R8, ADR-057)"
- **Move the day moves a lent record's day expected back,** with why,
  each move kept in its History with the days before and after, and the
  list says how often it moved. A record not lent, a day before today
  and the day it already has are refused, nothing written. Why stays on
  the record, never in the Activity log.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--expected-back-moved-with-a-reason-and-late-r6-e2-e8) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "moves the day with its reason, kept in History and counted, late cleared, the day before in the audit and the reason out of it; a record not lent, a day before today and the same day refused, nothing written (R6, E8)"
- **Move the day warns, never refuses,** for each lot still with the
  holder that is not expired and expires before the new day, by the
  test Hand over's proposal reads, in its preview, as the new day is
  chosen; the save keeps the day and answers nothing, the page reading
  the record again. A lot already expired, and one whose day is the new
  day, get none.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "warns, in the preview, of each lot still with the holder that is not expired and expires before the new day, by the test Hand over reads, and the save answers nothing; an expired lot and a lot whose day is the new day get none (S12a, review 58)"
- **Move the day… shows the warning as one amber line a lot** as soon
  as the new day is chosen, and still saves; a day already past, the day
  it has and why missing are refused at their fields, nothing sent.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--expected-back-moved-with-a-reason-and-late-r6-e2-e8) ·
  [test](../../client/src/loans/move-day-dialog.test.tsx) "shows one amber line for each lot that expires before the new day as soon as it is chosen, and still saves with why (S12a; the table’s row 16)" ·
  [test](../../client/src/loans/move-day-dialog.test.tsx) "refuses a day already past, the day it has and no why at their fields, nothing sent (R6)"
- **Home's tile Lent and borrowed · Lent** counts the lent records the
  list shows with Lent chosen, the one filter it opens, and their late
  by the list's own Late; a record to hand over is not counted, since
  the list has a filter of its own for it. Hidden until shown; its late
  records still a line in Home's panel, which opens the list with Late
  chosen, as the Borrowed tile's do its tab.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--expected-back-moved-with-a-reason-and-late-r6-e2-e8) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "counts Home’s Lent by the one filter it opens, the list with Lent chosen, and its late by the list’s Late; hidden until shown (S16a)" ·
  [test](../../client/src/home/home-cards.test.ts) "opens each tab with its status chosen, and its late line with Late chosen" ·
  MC-4610
- **Movements words a record's moves by what they did,** Moved: lent,
  Moved: taken back, and each undo's, and filters by the record: opened
  from a record, it lists every move of the record's own, its hand-over,
  take-backs, closes and each undo, each sale reported from it, that
  sale's void, and a return on it back to the holder's place, so each
  lot's rows at the holder's place add up to Still with them; its
  export carries the same rows; the record's page opens it by All
  movements of its number, under its items, for a reader who may see
  stock, as an order's page does. A lot's
  Where it is now names, at the holder's place, each record its goods
  are on, with the holder, the contact, the day expected back and how
  many.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "reads a record’s moves in Movements by the record, in its words, and its holder and contact at the holder’s place on a lot’s page; the Activity log names the record (R10)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "lists every move of the record in its Movements and their export, and no other record’s: the hand-over, each reported sale’s moves out of the store’s place, a void’s back, a return back to the store and a take-back; for each lot, the rows at the store’s place add up to Still with them (CS28a)" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "links All movements of the record to Movements filtered to it, for a reader who may see stock" ·
  [Help](../../client/src/help/guides/en/movements.md) ·
  MC-4726
- **Movements names a record's move For the record,** a link to its
  page, for every reader of Movements; the top bar's search finds a
  record by its number or the holder's own, and Recently opened
  remembers one, named by its holder. Recently opened says a
  consignment record's kind, "CSG-000003 · Consignment record", and
  Movements' chip for one reads "Consignment record: CSG-000003", where
  a loan's say Lent record (ADR-099, amended), also over days that list
  only its reported sales' rows.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "names the lent record as the document of each of its moves, and its export’s For, for a reader of Movements with stock.view alone" ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "remembers a lent record opened, named by its number and its holder, for whoever may still see it (A3)" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "reads a lent record’s move For the record, a link to its page (ADR-099)" ·
  [test](../../client/src/home/recent-card.test.tsx) "holds a lent record opened, its holder first, its number and kind after" ·
  [test](../../client/src/home/recent-card.test.tsx) "names a consignment record opened by its kind, a loan’s as Lent record" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "names a consignment record’s chip by its kind" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "names a consignment record’s chip by its kind from a reported sale’s rows alone" ·
  [test](../../server/test/consignment-reads.e2e-spec.ts) "says a record’s kind in Recently opened, a consignment record’s and a loan’s; other kinds none (R11)" ·
  MC-4606 · MC-4717
- **The list, its search in the top bar and Recently opened are
  stock.view; Move the day is stock.move.**
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "is listed with stock.view, the day moved with stock.move alone, and never across organizations (A3)" ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "finds a lent record by ours or the holder’s number, its holder beside it, a partner or our own people’s words, only with stock.view and never across organizations (A3)"

## A record turned late, in the bell

- **The day a lent record turns late back, or a borrowed one late to
  give back, the hourly check tells it once:** late by the list's own
  Late, in the organization's days, so the day after its day and never
  on it. Each record is claimed on its row before anyone is told, so two
  checks never tell it twice, and its claim clears once it is no longer
  late, its day moved, taken or given back, closed or its hand-over
  undone, so a later day passing is told again.
  [ADR-085](../adr/0085-low-stock.md#decision--the-bell-once-each-time-an-item-falls-below-grouped) ·
  [test](../../server/test/late-notices.e2e-spec.ts) "tells a lent record late the day after its day, never on it, once, and again once its moved day passes too (R14, R6)" ·
  [test](../../server/test/late-notices.e2e-spec.ts) "tells a borrowed record late to give back, in the reader’s language, and opens it (R14, R7)" ·
  [Help](../../client/src/help/guides/en/loans.md#move-the-day-and-late-move-day) ·
  MC-4641
- **One notice a kind per person per check:** one record by its number
  and who holds it, or whose it is, opening its page; several by how
  many and their first two numbers, opening the tab with Late chosen.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-may-drop-and-when-r14-d4a) ·
  [test](../../server/test/late-notices.e2e-spec.ts) "groups several turned late in one check into one notice a kind, naming the first numbers, opening the tab (R14)" ·
  [test](../../client/src/layout/notification-bell.test.tsx) "opens each late notice where it leads: one record its page, several their tab with Late chosen (ADR-099, R14)" ·
  MC-4641
- **A consignment record past its Next report due is told in a notice
  of its own,** one for each record, never grouped and never as late
  back: by its number and the store, opening its page, the longest late
  at the top. It is told by the same check and claim as a loan, the day
  after its day and only once handed over, and again once a moved day
  passes; a loan's notice keeps to loans.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--what-may-drop-and-when-r15-cd1a-cd2a) ·
  [test](../../server/test/late-notices.e2e-spec.ts) "tells a consignment record the day after its next report is due, never on it nor while still to hand over, once, and again once its moved day passes too (R15, R8)" ·
  [test](../../server/test/late-notices.e2e-spec.ts) "tells each consignment record past its day in a notice of its own, never grouped nor as late back, the longest late at the top, in the reader’s language (R15)" ·
  [Help](../../client/src/help/guides/en/loans.md#goods-on-consignment-consignment) ·
  MC-4725
- **It goes to whoever may take back, give back or move the day,**
  stock.move, never to one who only sees stock, nor to another
  organization; the role editor says so beside that permission, the
  consignment record's notice included.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/late-notices.e2e-spec.ts) "tells whoever may take back or move the day, never one who only sees stock, nor another organization (R14, A3)" ·
  MC-4641 · MC-4725

## The value lent, at cost

- **The value lent is what is still with the holder, at cost,** each
  lot at its pool's cost now, the cost Stock value reads, equipment
  included, which Stock value leaves out (ADR-092): summed, then rounded
  once to the base currency's places. A record to hand over, closed or cancelled has nothing with a
  holder, so has none; nor has an organization with no base currency.
  It is Provisional while any of those pools waits for a cost, by the
  one rule Stock value reads. A consignment record names it Value on
  consignment, at cost, and On consignment's total says "of what is
  still with the stores".
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-may-drop-and-when-r14-d4a) ·
  [test](../../server/test/lent-value.e2e-spec.ts) "is what is still with the holder at its pool’s cost, 4 of 20 at 5.50 to the cent, falling as goods come back and nothing before hand-over or once closed (R14, E9)" ·
  [test](../../server/test/lent-value.e2e-spec.ts) "counts equipment lent at its cost too, which Stock value leaves out (R14, E9; ADR-092)" ·
  [test](../../server/test/lent-value.e2e-spec.ts) "says it is provisional while the lent stock waits for a cost, and is absent without a base currency (R14, ADR-048)" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "names a consignment record’s value Value on consignment, at cost, for whoever may see costs" ·
  [test](../../client/src/loans/lent-and-borrowed-page.test.tsx) "shows the tab’s total as Value on consignment, at cost, of what is still with the stores" ·
  [Help](../../client/src/help/guides/en/loans.md#read-the-list-list) ·
  MC-4640
- **Lent's total is the value lent of every record the filters keep,**
  never the page's alone, read with the first page as its counts are,
  and it follows each filter, the partner and the search.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-may-drop-and-when-r14-d4a) ·
  [test](../../server/test/lent-value.e2e-spec.ts) "totals every record the list’s filters keep, never the page’s alone, and follows a filter (R14, E9)" ·
  [test](../../client/src/loans/lent-and-borrowed-page.test.tsx) "shows the list’s total value lent, at cost, as the server sends it for every record kept, Provisional while some waits for a cost, and none where the read leaves it out (R14, E9)" ·
  MC-4640
- **Only whoever may see costs reads it,** on the record, as the list's
  total, and in Raise and hand over now's answer; for anyone else the
  read leaves it out, and the export never has it.
  [ADR-048](../adr/0048-cost.md) ·
  [test](../../server/test/lent-value.e2e-spec.ts) "is left out for a reader without costs.view, on the record, the list and Raise and hand over now’s answer (R14, ADR-048)" ·
  [test](../../client/src/loans/lent-record-page.test.tsx) "shows the value lent, at cost, as the server sends it to a reader with costs.view, Provisional while some waits for a cost, and nothing where the read leaves it out (R14, E9)" ·
  MC-4640

## A lent record's paper, Goods on loan

- **A lent record prints a paper to travel with the goods and be
  signed:** its number and the day it was raised, the holder's own
  reference, From, the organization at the site the goods leave from,
  Held by, the partner at its address or our own people in their words,
  and the contact; why and the day expected back; the note; a line
  that the goods remain the organization's, lent and not sold, to be
  given back by that day; and Handed over by and Received by, each a
  name in print, a signature and a date, the name typed at Hand over on
  Received by's line. To hand over, it lists each item and how many,
  From the organization's one site; once handed over, each lot that
  left, its expiry and how many, From the site Take from is in, and no
  warning of a lot that expires before the day expected back; once
  anything is back or closed, Back and Still with you beside each lot,
  a lot closed being neither, and Sold before them once the partner
  bought any (CQ6a). Cancelled, it prints CANCELLED, with
  neither the line nor the signing block.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-paper-that-says-the-goods-are-still-ours-r9-e5) ·
  [ADR-071, amended](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-december-2026--a-ninth-document-goods-on-loan-adr-099) ·
  [test](../../server/test/documents.e2e-spec.ts) "prints each field and no price: items alone before hand-over, their lots after, Back and Still with you once anything is back or closed, Sold beside them once the partner buys some (CQ6a), and a cancelled one as cancelled (R9, E5)" ·
  [test](../../server/src/core/documents/two-languages.spec.ts) "prints each value of the ten once, its dates as YYYY-MM-DD" ·
  [Help](../../client/src/help/guides/en/loans.md#hand-over-hand-over) ·
  MC-4608
- **It has no price, so whoever may see the record may print it,** with
  `stock.view`; another organization's is not found. It prints in the
  holder's document languages, a label in each and its value once, or
  the organization's for our own people, an item missing a required name
  refused as on a purchase order. A refused link answers with a page
  whose way back is the record.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-paper-that-says-the-goods-are-still-ours-r9-e5) ·
  [test](../../server/test/documents.e2e-spec.ts) "draws one for whoever may see the record, and another organization’s not at all (R9, A3)" ·
  [test](../../server/test/documents.e2e-spec.ts) "prints in the holder’s two languages, its items named in each, our own people’s in the organization’s, and refuses one a required name is missing for (R9, ADR-054)" ·
  [test](../../server/test/document-refusals.e2e-spec.ts) "answers an unknown id with a 404 page back to its own document, on each of the nine routes" ·
  [test](../../server/src/core/documents/refusal-page.spec.ts) "names a return authorization and a supplier return apart, and a lent and a borrowed record" ·
  MC-4608

## Borrowed records

- **Another party's goods kept here are a record outside stock.** It
  names whose they are, a partner in use, why, To use, To repair or test,
  To show or Other with a note, the day to give them back, today or
  later, their reference, their condition on arrival and a contact; and
  each thing, an item of ours or a few words, how many, its lot or
  serial as printed, and the place it is kept, a place of our own. No
  movement, On hand, value or count changes as it is recorded, given
  back, or lost or damaged here. It is numbered from its own series,
  BW-.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../server/test/borrowed-records.e2e-spec.ts) "records another party’s goods numbered BW-, an item or words with its lot or serial and its place, and no stock row, count or value changes as it is recorded, given back in parts and lost or damaged here, closed at none still here (R7, E6, Q2a)" ·
  [Help](../../client/src/help/guides/en/loans.md#borrowed-goods-borrowed)
- **Recording one is refused, saving nothing,** for Other with no note,
  a line with an item and words or neither, a day to give back already
  past, a partner retired or of another organization, an item or a place
  of another organization, and a holder's place to keep them at.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../server/test/borrowed-records.e2e-spec.ts) "refuses Other with no note, an item and words or neither, a day already past, a retired partner, another organization’s partner, item or place, and a line twice or not on the record, each saying what to do, saving nothing (R7)" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "names every route that takes a place, and each refuses a holder’s place in words that send the person to the record (F57)"
- **Give back and Lost or damaged here take a part of each line,** no
  more than is still here, each line once; Lost or damaged here says
  what happened and the day the owner was told, today or before. Still
  here is borrowed less both, and the record closes itself at none,
  after which both are refused. What happened stays on the record,
  never in the Activity log.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../server/test/borrowed-records.e2e-spec.ts) "records another party’s goods numbered BW-, an item or words with its lot or serial and its place, and no stock row, count or value changes as it is recorded, given back in parts and lost or damaged here, closed at none still here (R7, E6, Q2a)"
- **Record borrowed goods… checks itself before anything is sent:** no
  owner, no why, no day to give back or one already past, Other with no
  note, and a line with nothing said of what it is, no quantity or no
  place it is kept, each refused at its field. A line is a few words or
  an item of ours; Kept at offers our own places, the one place chosen
  where there is one; a retired partner is never offered. After Record,
  the record's page opens at its number. It is on the Borrowed tab, in
  its header and its empty state, for whoever moves stock; a role
  without that right is told whom to ask.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../client/src/loans/record-borrowed-dialog.test.tsx) "opens on From, and refuses no owner, no why, no day to give back, a line with nothing said and no quantity, each at its field, nothing sent (R7; ADR-099’s table)" ·
  [test](../../client/src/loans/record-borrowed-dialog.test.tsx) "records a thing in words and an item of yours, each with how many, its lot or serial and the one place, and opens the record (R7, A6, E6; the table’s Record row)" ·
  [test](../../client/src/loans/lent-and-borrowed-page.test.tsx) "says whom to ask in its place, while nothing is borrowed, to a role without stock.move (#851)"
- **Give back… and Lost or damaged here… check themselves,** a row for
  each line still here: more than is still here is refused at its
  quantity, saying how many are, and a row left empty stays here; Lost
  or damaged here also needs what happened and the day the owner was
  told, today or before. Give back… is for whoever moves stock, Lost or
  damaged here…, under More, for whoever corrects counts; a role without
  either is told whom to ask. After each, the page reads the record again
  at its number.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../client/src/loans/borrowed-record-page.test.tsx) "gives back part of a line, more than is still here refused at its quantity and nothing sent, then reads the record again at its title (R7; the table’s Give back row)" ·
  [test](../../client/src/loans/borrowed-record-page.test.tsx) "records goods lost or damaged here under More, asking what happened and the day the owner was told, each refused at its field first (R7, E6; the table’s Lost or damaged row)" ·
  [test](../../client/src/loans/borrowed-record-page.test.tsx) "offers no Give back… without stock.move and no Lost or damaged here without stock.adjust, each saying whom to ask (A3, #851)"
- **Edit… changes a borrowed record while it is borrowed.** While
  nothing stands given back or lost, whose, why, the condition on
  arrival, their reference, the contact, the note and the lines, held to
  Record's rules; a line kept keeps its id, so its undone parts still
  name it. Once something stands given back or lost, the contact, their
  reference and the note alone, the rest refused saying to undo it
  first; closed or cancelled, nothing. The day to give back changes by
  Move the day… alone. The condition, the contact and the note stay out
  of the Activity log, the lines named as items; a Save that changes
  nothing, or only the note, adds no line to History, an empty reference
  and none being the same.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../server/test/borrowed-corrections.e2e-spec.ts) "changes every field and the lines while nothing stands given back or lost, a line kept by its id; after a give-back, the contact, their reference and the note alone; closed, nothing; and no stock row, count or value changes (S19a)" ·
  [test](../../server/test/borrowed-corrections.e2e-spec.ts) "writes no History line for a Save that changes nothing, nor for a note alone, a record with no reference among them (S62a)" ·
  [test](../../server/test/borrowed-corrections.e2e-spec.ts) "refuses a line changed after a part is lost or damaged, in its own words (S19a)"
- **Move the day… moves the day to give back** to today or later, never
  the day it has, with why kept in History and how often it moved on the
  list; refused once the record is closed or cancelled. Late, Home's
  Borrowed tile and the tab's Late follow the new day.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../server/test/borrowed-corrections.e2e-spec.ts) "moves the day to give back with why, counted on the list and kept in History; a day past, the same day, or a record closed or cancelled refused; late, Home’s tile and the tab’s Late follow the new day (R7 as R6, E8; S19a)"
- **Cancel record… asks why, and only while nothing stands given back
  or lost:** after a give-back it is refused with "Something has been
  given back on {record}. Undo it first.", after lost or damaged in its
  own words. A cancelled record stays on record with who, when and why,
  leaves the Borrowed tile and the Borrowed filter for Cancelled, and
  refuses Give back, Lost or damaged here, Edit, Move the day and a
  second cancel. Why stays out of the Activity log.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../server/test/borrowed-corrections.e2e-spec.ts) "cancels with why while nothing stands given back or lost: refused after a give-back in the board’s words, allowed once it is undone; a cancelled record is out of the tile and the tab’s Borrowed, and refuses a give-back, a move and a second cancel (S19a)" ·
  [test](../../server/test/borrowed-corrections.e2e-spec.ts) "refuses a cancel after a part lost or damaged here, in its own words (S19a)"
- **Undo the last give-back and Undo lost or damaged each ask why.** A
  give-back is undone only while it is the last standing, the one the
  page showed; lost or damaged, the part the page showed, while it
  stands. Each puts its goods back in Still here and a closed record
  back to Borrowed, keeps the part with who undid it, when and why, and
  is refused once undone; two undos sent at once undo it once. Why stays
  out of the Activity log.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../server/test/borrowed-corrections.e2e-spec.ts) "undoes the last give-back only, with why, Still here and the status as before it, a closed record borrowed again and back on the tile; an earlier one, one undone and none refused (S19a)" ·
  [test](../../server/test/borrowed-corrections.e2e-spec.ts) "undoes lost or damaged with why, its goods here again and a closed record borrowed again; a give-back after it does not stop it; one undone refused (S19a)" ·
  [test](../../server/test/borrowed-corrections.e2e-spec.ts) "undoes one give-back once when two undos are sent at once (S19a)"
- **A borrowed record's More holds its corrections,** as the v5 board
  draws it: Edit… and Move the day… while borrowed; Undo the last
  give-back and Undo lost or damaged, each naming the day and what it
  undoes, on a closed record too; and Cancel record…, greyed with "Not
  after anything is given back" once something stands given back or
  lost. Each undo and Cancel record… ask why at its field before
  anything is sent; Move the day… refuses no day, a day past or the day
  it has, and no why, at their fields. Edit… opens filled in, without
  Give back by, and once something stands given back or lost offers the
  contact, their reference and the note alone, saying why. After each,
  the page reads the record again at its number, History naming the
  move, the undo or the cancel with why. Undo lost or damaged is for
  whoever corrects counts, the rest for whoever moves stock.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../client/src/loans/borrowed-record-page.test.tsx) "offers under More Edit…, Move the day…, Undo the last give-back naming what it undoes and Cancel record… greyed with its reason; Undo lost or damaged only with stock.adjust (S19a; the v5 board)" ·
  [test](../../client/src/loans/borrowed-record-page.test.tsx) "moves the day to give back, the day and why refused at their fields first, nothing sent, then reads the record again with the move in History (R7 as R6; S19a)" ·
  [test](../../client/src/loans/borrowed-record-page.test.tsx) "undoes the last give-back asking why first, naming it, then reads the record again with the undo in History (S19a)" ·
  [test](../../client/src/loans/borrowed-record-page.test.tsx) "cancels a record with nothing given back or lost, asking why first, then reads it again, Cancelled with why in History and nothing more to do (S19a)" ·
  [test](../../client/src/loans/borrowed-record-page.test.tsx) "edits only the contact, their reference and the note once something is given back, saying why, the rest left out of what is sent (S19a)" ·
  [test](../../client/src/loans/record-borrowed-dialog.test.tsx) "edits a record with nothing given back, its fields filled in and no day to give back, each line sent with its id and a new one without (S19a)" ·
  [test](../../client/e2e/borrowed-corrections.spec.ts) "a borrowed record’s More: the last give-back undone with why, the day moved, then the record cancelled with why (S19a)" ·
  MC-4629 · MC-4630 · MC-4631
- **Late is a borrowed record past its day to give back,** as a lent
  record is: late the day after, never on it, and only while something
  is still here. The Borrowed tab's list puts the longest late first,
  then the soonest due, then the closed and the cancelled; Late, Due to give back within 7
  days and each status count with why, the day recorded and the search
  kept. The search finds a record by its number or the owner's, the
  owner, an item on it, a line's words and its lot or serial; the export
  is a line for each unit, lines of words with none.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../server/test/borrowed-records.e2e-spec.ts) "lists the longest late first, then the soonest due, then the closed; Late and Due to give back within 7 days by the organization’s days, late the day after its day and never on it, each quick filter counted with the others kept (R7, R8, E2)" ·
  [test](../../server/test/borrowed-records.e2e-spec.ts) "finds a record by its number or the owner’s, its owner, an item on it, a line’s words and its lot or serial, and exports what the filters keep as CSV, a line for each unit (R8, ADR-056, ADR-057)"
- **The Borrowed tab keeps one partner borrowed from** as the Lent tab
  keeps its holder, its chip From: and the partner.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-may-drop-and-when-r14-d4a) ·
  [test](../../server/test/borrowed-records.e2e-spec.ts) "keeps the records borrowed from a partner, in the list, its counts and its export, as its page reads them: the first five of seven, late first, the heading’s count the rows See all shows; never another owner’s (S22a)" ·
  [test](../../client/src/loans/lent-and-borrowed-page.test.tsx) "keeps the partner borrowed from, as a partner’s page’s See all sets it, its chip naming them (S22a)" ·
  MC-4635
- **Home's tile Lent and borrowed · Borrowed** counts the borrowed
  records the tab shows with Borrowed chosen, the one filter it opens,
  and their late by the tab's own Late. Hidden until shown.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../server/test/borrowed-records.e2e-spec.ts) "counts Home’s Borrowed by the one filter it opens, the Borrowed tab with Borrowed chosen, and its late by the tab’s Late; hidden until shown (S16a)"
- **The top bar's search finds one by its number or the owner's,**
  Recently opened remembers one, and the Activity log names one, each by
  its owner and its number.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/borrowed-records.e2e-spec.ts) "finds a borrowed record by ours or the owner’s number, its owner beside it, only with stock.view and never across organizations (A3)" ·
  [test](../../server/test/borrowed-records.e2e-spec.ts) "remembers a borrowed record opened, named by its number and its owner, for whoever may still see it; the Activity log names it the same way (A3)" ·
  [test](../../client/src/home/recent-card.test.tsx) "holds a borrowed record opened, its owner first, its number and kind after" ·
  MC-4607
- **Seeing them is stock.view; recording, giving back, Edit…, Move the
  day…, Cancel record… and Undo the last give-back, stock.move; Lost or
  damaged here and its undo, stock.adjust,** as a lent record's close.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/borrowed-records.e2e-spec.ts) "is read with stock.view, recorded and given back with stock.move, lost or damaged with stock.adjust, and never across organizations (A3)" ·
  [test](../../server/test/borrowed-corrections.e2e-spec.ts) "is changed, moved, cancelled and a give-back undone with stock.move; lost or damaged undone with stock.adjust; never across organizations (A3)"

## A borrowed record's paper, Borrowed goods

- **A borrowed record prints a paper to go back with the goods and be
  signed:** its number and the day it was recorded, the owner's own
  reference, From, the owner at its address, and the contact; Held by,
  the organization at the site its goods are kept at, the one site above
  every line's place, else the organization's one site, else the
  registered address; why and the day to give back; the condition on
  arrival, as typed; each line, an item by its names and code or a line
  in words as typed, its lot or serial and how many were borrowed, with
  no unit for words; the note; a line that the goods remain the owner's,
  lent to the organization and not sold, to be given back by that day;
  and Given back by and Received by, each a name in print, a signature
  and a date, both written by hand. Once anything is given back, or lost
  or damaged here, Given back and Still with us stand beside each line,
  what is lost or damaged being neither, and what happened is never on
  it. Cancelled, it prints CANCELLED, with neither the line nor the
  signing block, and its page offers no Print.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-may-drop-and-when-r14-d4a) ·
  [test](../../server/test/documents.e2e-spec.ts) "prints each field and no price, Given back and Still with us once anything is given back or lost, and a cancelled one as cancelled (R14)" ·
  [test](../../server/src/core/documents/two-languages.spec.ts) "prints each value of the ten once, its dates as YYYY-MM-DD" ·
  [test](../../client/e2e/lent-and-borrowed.spec.ts) "a borrowed record’s Print opens its paper in a new tab (review 14, K12)" ·
  [test](../../client/src/loans/borrowed-record-page.test.tsx) "cancels a record with nothing given back or lost, asking why first, then reads it again, Cancelled with why in History and nothing more to do (S19a)" ·
  [Help](../../client/src/help/guides/en/loans.md#borrowed-goods-borrowed) ·
  MC-4636
- **It has no price, so whoever may see the record may print it,** with
  `stock.view`; another organization's is not found. It prints in the
  owner's document languages, a label in each and its value once, an
  item missing a required name refused as on a purchase order, a line in
  words never. A refused link answers with a page whose way back is the
  record.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-may-drop-and-when-r14-d4a) ·
  [test](../../server/test/documents.e2e-spec.ts) "draws one for whoever may see the record, and another organization’s not at all (R14, A3)" ·
  [test](../../server/test/documents.e2e-spec.ts) "prints in the owner’s two languages, its items named in each and a line in words as typed, and refuses one a required name is missing for (R14, ADR-054)" ·
  [test](../../server/test/document-refusals.e2e-spec.ts) "answers an unknown id with a 404 page back to its own document, on each of the nine routes" ·
  [test](../../client/src/loans/borrowed-record-page.test.tsx) "reads a borrowed record: late in its header, whose and why, its condition on arrival, each line with Borrowed, Given back, Lost or damaged and Still here, where it is kept, none of it ours, History, and its paper to print with stock.view alone (R7, E6, R14; v1’s fifth board)" ·
  MC-4636

## A partner's page

- **A partner's page lists what it holds of ours and what of theirs is
  here,** in a section Lent and borrowed before Price lists, for
  whoever may see stock. Lent to them, the records Lent held by this
  partner, then those raised for it and still To hand over, each with
  its chip, and Borrowed from them, the records Borrowed from it, each
  shown only with a record, and with neither, no section. Each lists
  its first five in the list's order, the longest late first, each row
  the list's own card; its heading counts them all, by the list's own
  count, so See all in Lent and borrowed, which opens that tab filtered
  to this partner and that status, shows as many rows, and Back returns
  to the page. With records To hand over, See all opens the partner's
  records whatever their status. A read that fails is said where its
  records would be, with Try again, those To hand over's under the
  records lent. Consigned to them, beside Lent to them, lists its
  consignment records the same way, by On consignment's own read, its
  See all opening that tab (ADR-099, amended).
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-may-drop-and-when-r14-d4a) ·
  [test](../../client/src/partners/partner-detail-page.test.tsx) "lists the consignment records held by this partner as Consigned to them, beside Lent to them, by the tab’s own read of its kind (R11)" ·
  [test](../../client/src/partners/partner-detail-page.test.tsx) "says a failed read of the records still To hand over, with Try again, under those lent (2nd 8)" ·
  [test](../../client/src/partners/partner-detail-page.test.tsx) "lists the first five of seven lent to them in the list’s order, late first, the heading counting all seven, each row the list’s own card, and See all opening that tab filtered (S22a)" ·
  [test](../../client/src/partners/partner-detail-page.test.tsx) "shows a group only with a record, and no section with neither (S22a)" ·
  [test](../../client/src/partners/partner-detail-page.test.tsx) "lists a record still To hand over after those lent, with its chip, counted in the heading (review 22, K19)" ·
  [test](../../client/src/partners/partner-detail-page.test.tsx) "shows the section for a record still To hand over alone (review 22)" ·
  [test](../../client/src/partners/partner-detail-page.test.tsx) "shows no section while the partner holds nothing of ours and nothing of theirs is here (S22a)" ·
  [test](../../client/src/partners/partner-detail-page.test.tsx) "shows no section, and asks for none, without stock.view (S22a)" ·
  [test](../../client/e2e/lent-and-borrowed.spec.ts) "a partner’s page, Lent and borrowed: a record’s page from its row and Back; See all, the tab filtered to that partner and status, and Back (S22a)" ·
  [Help](../../client/src/help/guides/en/loans.md#what-other-screens-say-elsewhere) ·
  MC-4634 · MC-4714
