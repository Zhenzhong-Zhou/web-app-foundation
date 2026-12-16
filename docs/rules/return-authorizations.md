# Return authorizations

What the app allows, refuses and works out for return authorizations
(RMAs), the promise made to a customer, before anything moves, that goods
may come back and what happens to each item, as the code does it today.
Each rule links the ADR that decided it, the test that proves it, the Help
section where a person meets it, and the manual check that walks it by
hand. Why a rule is so is in its ADR; how to do a task is in the
[Help guide](../../client/src/help/guides/en/returns.md). How this file is
kept is in the [README](README.md).

What is written elsewhere is linked, not written twice. The goods that
arrive, a return's lots and where it is received into, what a voided
shipment and a customer's return cost, and the sale's own Returns tab with
the dialog Take a return are in [Orders'](orders.md#taking-a-return)
and [Stock's](stock.md#taking-stock) rules; the credit note an RMA's line
settles, with its caps by value and by tax, is in
[Invoices'](invoices.md#crediting-goods-that-came-back). A return to a
supplier is not an RMA: it is the supplier return, in
[Supplier returns'](supplier-returns.md) rules.

## Authorizing a return

- **An RMA is raised on a sale that has shipped something, a confirmed
  one or a closed one.** A draft or a cancelled sale has shipped nothing
  to return, and the refusal says its status; a purchase is refused too,
  saying that goods go back to a supplier with Return to supplier… on the
  purchase. It is raised authorized: there is no request step, since the
  person entering what the customer asked for is the person deciding.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--authorized-when-raised-no-request-step) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses a draft sale, which has shipped nothing" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses a purchase, which is never returned against" ·
  [test](../../client/e2e/returns.spec.ts) "authorizes a return from the sale, and closes it" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#authorize-a-return-authorize) ·
  MC-4410
- **Can an RMA be raised for more than the customer holds? No: no line
  may authorize more than was shipped less what has already come back.**
  The refusal names the first item short and how many the customer holds.
  The ceiling is not reduced by other open RMAs for the same goods: two
  can be raised, and the goods and the credit are held to their own
  limits when they arrive and when they are credited. Compared in SQL,
  and nothing is saved or numbered.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--an-rma-is-its-own-document) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses more than the customer holds" ·
  [Help](../../client/src/help/guides/en/returns.md#if-something-is-refused-refused) ·
  partly tested
- **Each line is an item of this sale, how many may come back, and what
  happens to it.** A line of another order or organization is not found; a
  line sent twice is refused, saying to send its total once; a quantity is
  positive. At least one line is needed.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--an-rma-is-its-own-document) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses a line twice, and a line from another order" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses a line sent twice" ·
  [Help](../../client/src/help/guides/en/returns.md#authorize-a-return-authorize) ·
  partly tested
- **Each line says what happens to it: Credit, Replace, or No credit or
  replacement,** since one box often holds a damaged unit to credit and a
  wrong one to replace. The dialog starts a line on Credit.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--a-resolution-per-line) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "numbers it and records a resolution per line" ·
  [test](../../client/e2e/returns.spec.ts) "authorizes a return from the sale, and closes it" ·
  [Help](../../client/src/help/guides/en/returns.md#authorize-a-return-authorize) ·
  MC-705
- **A sample is never credited:** nothing on it was billed, so its lines
  are replaced or taken back with no credit. The dialog offers a sample
  no Credit and starts it on Replace.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--samples-and-uninvoiced-goods) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses credit on a sample, and allows a replacement" ·
  [Help](../../client/src/help/guides/en/returns.md#if-something-is-refused-refused) ·
  partly tested
- **A reason is required, and a note is optional.** The reason is the
  customer's words, up to 500 characters, and the note up to 1,000; both
  stay on the document and out of its History.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--an-rma-is-its-own-document) ·
  [Help](../../client/src/help/guides/en/returns.md#authorize-a-return-authorize) ·
  no test
- **The customer may be told to keep or destroy the goods.** With
  "The customer is sending the goods back" unticked, nothing is received
  against the RMA, it has no Send back to and prints no label, and its
  credit follows what was authorized, since no box will arrive to be
  received.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--goods-expected-or-not) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses one that is closed, or told the customer to keep the goods" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses a site where nothing comes back, and one that is not a site in use" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "sends no sum where its lines count in different units, nor where nothing comes back" ·
  [Help](../../client/src/help/guides/en/returns.md#authorize-a-return-authorize) ·
  MC-2508
- **The invoice the customer quoted is optional, and must be an issued
  invoice of this sale.** A draft is refused, since nothing on it is owed
  yet; a voided one, since it was credited in full already; another
  order's invoice, naming it; another organization's, as no such invoice.
  The credit then starts on it. The dialog offers it only to whoever may
  see invoices, and never on a sample.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--a-credit-note-credits-one-invoice) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "records an issued invoice for this order" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses a draft invoice, and another organization’s" ·
  partly tested
- **An RMA takes the next number of its own series,** RMA- and six digits
  by default, dated the day it is raised in the organization's zone and
  set on Organization → Documents. The number is taken after every
  refusal, in the save, so a refused RMA leaves no gap.
  [ADR-073](../adr/0073-each-organizations-document-numbering.md#decision--five-series-todays-numbers-as-their-defaults) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "numbers it and records a resolution per line" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses more than the customer holds" ·
  [test](../../server/test/numbering.e2e-spec.ts) "start as today’s numbers, a row per series from registration" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/organization.md#numbering-numbering) ·
  MC-2701
- **What was agreed does not change: a wrong RMA is cancelled and raised
  again.** After it is raised, only where its goods come back to changes;
  its lines, their quantities, resolutions and its reason are as the
  customer was told.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--an-rma-is-its-own-document) ·
  no test

## Where the goods come back to

- **Send back to starts at the site the goods shipped from.** It is the
  site above the place the sale's latest shipment still standing left from,
  a bin or a zone walking up to its site, when that site is in use;
  failing that, the organization's one site in use; with several and no
  choice, none, and the RMA prints the registered address until someone
  chooses. The person may choose another site when raising it. A place
  that stands for whoever holds goods lent is no site of ours: never
  offered, nor counted as a second site.
  [ADR-071](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-october-2026--where-goods-go-and-what-every-page-says) ·
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "is the site the goods shipped from, and changes while open" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "walks up from the bin the goods left to its site" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "keeps the one site of our own as New order’s Deliver to, a new RMA’s Send back to and a supplier return paper’s, once goods are lent (S3a)" ·
  [test](../../client/src/rmas/send-back-to-dialog.test.tsx) "offers our own sites alone, never a place that stands for whoever holds goods lent" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#authorize-a-return-authorize) ·
  MC-2508
- **It must be one of the organization's sites in use, and only where
  goods are coming back.** A bin, another organization's place or a retired
  site is refused, saying so; an RMA that expects nothing takes none, on
  raising and on changing, and the database holds it.
  [ADR-071](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-october-2026--where-goods-go-and-what-every-page-says) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses a site where nothing comes back, and one that is not a site in use" ·
  partly tested ·
  MC-2508
- **Send back to changes while the RMA is open, and nothing else does.**
  Choosing none prints the registered address. A closed or cancelled RMA
  is refused, and History keeps the site from and to, by name. The page's
  Change is offered to whoever may update RMAs, and choosing a site needs
  seeing places.
  [ADR-071](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-october-2026--where-goods-go-and-what-every-page-says) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "is the site the goods shipped from, and changes while open" ·
  partly tested ·
  MC-2508 ·
  MC-3319

## What comes back against it

- **A return that names an RMA is held to it:** only its items, and at
  most what it authorized for each less what earlier boxes against it
  brought. Refused before any movement, naming the item or how many are
  left. The sale's other limits stay on top: only what shipped, never more
  of a lot than went.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--a-return-may-name-an-rma-and-is-held-to-it) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses more than it authorized, and moves nothing" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses an item not on it" ·
  [test](../../client/e2e/returns.spec.ts) "receives a return against an RMA from the order" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#receive-the-goods-receive) ·
  MC-4410
- **One RMA takes several boxes.** Each line's Received is the sum of the
  goods of every return that names the RMA, for its own item: another
  RMA's boxes, and other items, are not counted.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--a-return-may-name-an-rma-and-is-held-to-it) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "counts a return that names it, across more than one box" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "counts only its own returns, for its own item" ·
  [Help](../../client/src/help/guides/en/returns.md#receive-the-goods-receive) ·
  MC-1535
- **Only an open RMA that expects goods takes a return.** A closed or
  cancelled one, or one that told the customer to keep the goods, refuses
  the box, saying to receive it without the RMA and link it if it should
  count; an RMA of another order is refused, and nothing is received.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--a-return-may-name-an-rma-and-is-held-to-it) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses one that is closed, or told the customer to keep the goods" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#receive-the-goods-receive)
- **A return with no RMA is still received.** Goods on the dock are a
  fact; the return earns no credit by itself, and the sale counts it as
  not settled until an RMA is raised and the return is linked.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--a-return-may-name-an-rma-and-is-held-to-it) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "still receives a return that names no RMA" ·
  MC-1514
- **A return on a sale a store reported may go back to the store,**
  while the consignment record it came from is open, by the record, not
  a place; its rules are
  [Lent and borrowed's](loans.md#a-consignment-record-reported-sold).
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--returned-after-a-sale-cq5a-ce6-ce13) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "takes a customer’s return on a reported sale back to the store’s place, sent as the record: the record’s Sold falls and Still with them rises, the books as the ADR’s example has them, the walk agreeing; the return names the record in its row" ·
  MC-4722
- **A return received before its RMA is linked to it, once.** Link a
  return counts it as if it had named the RMA at the dock: every item it
  brought must be on the RMA, within what is left, or the link is refused
  before anything changes. A return already counted against an RMA, this
  one or another, is not moved; one of another order, or when the RMA is
  not open, is refused. History names the return by its order's number.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--a-return-may-name-an-rma-and-is-held-to-it) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "counts it, once" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses a return that brought more than it has left" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses a return that brought an item not on it" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "records the link on the RMA" ·
  [test](../../client/e2e/returns.spec.ts) "links a return that arrived before the RMA" ·
  [test](../../client/src/rmas/link-return-dialog.test.tsx) "offers the returns once they arrive, without a warning" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#receive-the-goods-receive) ·
  MC-R58
- **An RMA's goods read as one line: expected, back, still to come.** The
  server adds them where goods are expected and every line counts in one
  unit; with two units, or where nothing comes back, there is no sum.
  "All back" is true only when goods are expected and every line is back
  in full. The list, the order's Returns tab and the RMA's page read the
  same figures.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--returns-in-the-menu-holds-both-and-671-whole-r10-6a) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "sums its goods expected, back and still to come, and says when all are back" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "sends no sum where its lines count in different units, nor where nothing comes back" ·
  [test](../../client/src/rmas/rma-detail-page.test.tsx) "says its goods expected, back and still to come, and opens Take a return… with it chosen" ·
  [Help](../../client/src/help/guides/en/returns.md#on-the-sale-on-the-sale) ·
  MC-4410
- **The RMA's own page offers Take a return… while goods are still to
  come,** to whoever may receive and see places, the sale's dialog opening
  with this RMA chosen. Whoever may not is told the goods come back
  through Take a return on the order, naming the RMA; once everything is
  back, neither is shown. What Take a return chooses and warns is in
  [Orders'](orders.md#taking-a-return) rules.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--returns-in-the-menu-holds-both-and-671-whole-r10-6a) ·
  [test](../../client/src/rmas/rma-detail-page.test.tsx) "says its goods expected, back and still to come, and opens Take a return… with it chosen" ·
  [test](../../client/src/rmas/rma-detail-page.test.tsx) "tells a reader who may not take a return where the goods come back" ·
  [test](../../client/src/rmas/rma-detail-page.test.tsx) "offers no Take a return… once everything is back" ·
  [test](../../client/e2e/returns.spec.ts) "row 16: Take a return… on an authorization’s page opens the order’s dialog with it chosen; Cancel, its page" ·
  [Help](../../client/src/help/guides/en/returns.md#receive-the-goods-receive) ·
  MC-4410
- **An RMA's page names each line's item in the reader's language,** its
  code after, as the server sends it; the code stays in the reader's
  hands, not translated.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--returns-in-the-menu-holds-both-and-671-whole-r10-6a) ·
  [test](../../client/src/rmas/rma-detail-page.test.tsx) "names each line’s item as the server sends it, its code after" ·
  partly tested

## Crediting and replacing

- **A line is credited by a credit note against an issued invoice,** and
  the RMA shows how much of each Credit line has been credited. What a
  credit may take, its caps by value and tax, and that only an open RMA's
  Credit line of the same item can be settled, are in
  [Invoices'](invoices.md#crediting-goods-that-came-back) rules.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--a-credit-note-credits-one-invoice) ·
  [test](../../server/test/credit-notes.e2e-spec.ts) "settles the RMA line, and shows it as credited" ·
  [Help](../../client/src/help/guides/en/returns.md#credit-or-replace-resolve) ·
  MC-705 ·
  MC-710
- **Credit on appears on an open RMA with a Credit line,** one button for
  each issued invoice of the sale, or for the one the RMA names, to
  whoever may issue invoices: crediting is the finance act, not customer
  service's.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--permissions-follow-the-people) ·
  [test](../../client/e2e/invoicing.spec.ts) "credits from an RMA, prefilled with what it authorized" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#credit-or-replace-resolve)
- **Raise replacement makes a draft sale at zero for the Replace lines
  only,** for the same customer and ship-to, each line at price zero in
  the original line's currency, linked to the RMA with the note
  "Replacement for" and its number, and numbered from the sale series. It
  confirms, ships and traces as any sale, since zero is a price. A
  sample's replacement is a sample, unpriced.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--replacement-is-a-sale-at-zero) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "raises a draft sale at zero for the replace lines only" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "replaces a sample with a sample" ·
  [test](../../client/e2e/returns.spec.ts) "raises a replacement as a sale at zero" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#credit-or-replace-resolve) ·
  MC-706
- **An RMA has one standing replacement:** a second is refused until the
  first is cancelled, so the same goods are not sent twice. An RMA with no
  Replace line, one that is not open, and a customer who is retired are
  refused too, each saying why.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--replacement-is-a-sale-at-zero) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "raises one at a time, and another once the first is cancelled" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "refuses an RMA with nothing to replace" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#if-something-is-refused-refused)
- **A replacement needs the right to raise an order as well:** Raise
  replacement is refused to a role holding only the RMA's update, since it
  makes a sale. The button is not offered to it.
  [ADR-080](../adr/0080-job-roles.md#amendment-october-2026--as-built-176) ·
  [test](../../server/test/roles.e2e-spec.ts) "needs orders.create beside the return’s own update" ·
  MC-3319

## Cancelling and closing

- **An RMA is closed by a person, when nothing more will happen under
  it,** goods all back and resolved or the customer never sent the rest.
  Nothing closes it by arithmetic, as nothing closes an order. What was
  received and credited stays as it is.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--lifecycle-open-closed-cancelled) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "closes an open one" ·
  [test](../../client/e2e/returns.spec.ts) "authorizes a return from the sale, and closes it" ·
  [Help](../../client/src/help/guides/en/returns.md#credit-or-replace-resolve)
- **Can an RMA be cancelled after goods came back? No: it is closed
  instead.** It is cancelled only while nothing has come back against it
  and nothing has been credited, since cancelling says it never happened,
  as a shipped order cannot be cancelled. The page offers Cancel RMA only
  while every line shows nothing received and nothing credited.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--lifecycle-open-closed-cancelled) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "cancels one nothing has happened under" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "is no longer cancelled once goods are back" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#if-something-is-refused-refused)
- **Closed and cancelled are final.** Neither is cancelled, closed,
  changed, linked or given a replacement again, each refusal saying what
  it already is. Both keep who and when, and a closed or cancelled RMA
  prints without its label.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--lifecycle-open-closed-cancelled) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "cancels one nothing has happened under" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "is the site the goods shipped from, and changes while open" ·
  partly tested

## Printing it

- **An RMA prints as a PDF** with its number, date, the sale and the
  invoice quoted, the seller and the customer, each line with what
  happens to it and a key beneath, the reason, where to send it and who
  raised it. It opens for whoever may see RMAs, and another organization's
  is not found. Its text is in the customer's document languages, each
  item named in them.
  [ADR-071](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-october-2026--where-goods-go-and-what-every-page-says) ·
  [test](../../server/test/documents.e2e-spec.ts) "draws one, and another organization’s not at all" ·
  [test](../../server/test/documents.e2e-spec.ts) "names only its own lines, so one not returned refuses nothing" ·
  [test](../../server/test/documents.e2e-spec.ts) "prints the pro forma and the RMA in a required language the items are named in, by their own names" ·
  [test](../../server/test/documents.e2e-spec.ts) "punctuates who raised it as each language does" ·
  [Help](../../client/src/help/guides/en/returns.md#authorize-a-return-authorize) ·
  MC-2511 ·
  MC-2512
- **While it is open and goods are expected, the RMA says to write its
  number on every box and ends with a label to cut out and tape to the
  box,** its number large, where it goes and who it is from. Closed or
  cancelled, there is no label to point at; with no goods expected it says
  nothing needs to be sent back; a cancelled one is stamped cancelled.
  [ADR-071](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-october-2026--where-goods-go-and-what-every-page-says) ·
  [test](../../server/test/documents.e2e-spec.ts) "says to send the goods to the label only while it is open" ·
  partly tested ·
  MC-2511

## Finding RMAs

- **Returns, From customers, lists the RMAs, the open ones by default,** by
  status, by the days raised and by a search of the RMA's number or the
  customer's name, newest first, in pages, its filters kept in the
  address. An empty list names its filters with Clear filters, and below
  600 px each RMA is a card with the filters behind one Filters button.
  The list is read by `return_authorizations.view`, an order's RMAs by the
  order, and another organization's are never listed.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--returns-in-the-menu-holds-both-and-671-whole-r10-6a) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "lists an order’s RMAs, filtered by status" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "keeps each organization to its own" ·
  [test](../../client/src/rmas/returns-page.test.tsx) "draws each authorization as a card, its filters behind one Filters button" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md) ·
  MC-1534 ·
  MC-1535
- **Returns shows its tabs by permission:** From customers to whoever may
  see RMAs, To suppliers to whoever may see orders, the page opening on
  the first the reader may see; the menu's Returns is in
  [Orders'](orders.md#who-may-do-what) rules.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--returns-in-the-menu-holds-both-and-671-whole-r10-6a) ·
  [test](../../client/src/rmas/returns-page.test.tsx) "opens on From customers for whoever may see both, and To suppliers by its tab, leaving the other’s filters behind" ·
  [test](../../client/src/rmas/returns-page.test.tsx) "shows a holder of return_authorizations.view alone From customers and no second tab, from an address naming To suppliers too" ·
  MC-4409
- **Home's tile Returns from customers · Open counts the open RMAs** for
  whoever may see them, leading for whoever may update them, and opens
  the list with Open chosen; its name says they are customers' returns,
  beside the two tiles of returns to suppliers.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--what-may-drop-and-when-r14-d4a) ·
  [test](../../server/test/home.e2e-spec.ts) "opens, from each tile, as many rows as it counts, the late among them" ·
  [test](../../client/src/home/home-cards.test.ts) "names each returns tile by its list and its filter, and says when it is quiet, in each language" ·
  [Help](../../client/src/help/guides/en/home.md#where-each-tile-leads-tiles) ·
  MC-4416

## Who may do what, and what History keeps

- **Seeing RMAs is `return_authorizations.view`; raising one is
  `.create`; cancelling, closing, changing Send back to, linking a return
  and raising a replacement are `.update`.** Raising and updating each
  need the view and seeing orders. Receiving against an RMA stays
  `orders.receive`, the dock's, and a credit note stays `invoices.issue`,
  the finance permission. A page shows each button only to whoever may.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md#decision--permissions-follow-the-people) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "lets Admin raise and a Viewer only read" ·
  [test](../../client/src/rmas/rma-detail-page.test.tsx) "tells a reader who may not take a return where the goods come back" ·
  partly tested ·
  MC-3319
- **The built-in roles hold them as follows.** Owner and Admin hold all
  three; a Viewer holds the view; the Warehouse template holds the view,
  so whoever takes a customer's return sees the RMA it is counted
  against, and a role already made from it is not changed; Sales holds
  the view and raising; Finance the view and updating; Production none.
  [ADR-080](../adr/0080-job-roles.md#amendment-december-2026--the-warehouse-template-sees-return-authorizations-adr-098) ·
  [test](../../server/src/core/authorization/permissions.spec.ts) "lets the Warehouse template see return authorizations, so Take a return can offer one (#671’s 8)" ·
  [test](../../server/src/core/authorization/permissions.spec.ts) "leaves Admin and Viewer granting what they did" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "lets Admin raise and a Viewer only read" ·
  partly tested
- **Another organization's RMA is never found,** on the read, the list,
  the PDF or any action.
  [ADR-003](../adr/0003-multi-tenancy.md) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "keeps each organization to its own" ·
  [test](../../server/test/documents.e2e-spec.ts) "draws one, and another organization’s not at all"
- **History records each write,** by customer and number, "Northside
  Pharmacy · RMA-000001": the RMA raised with its sale, invoice, whether
  goods are expected, Send back to and lines; Send back to changed, from
  and to; closed; cancelled; a return linked, named by its order's number;
  and a replacement raised. The reason and the note stay on the document
  and out of the entry.
  [ADR-018](../adr/0018-audit-log.md#decision--never-record-the-request-body) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "records who raised it, and names it by customer and number" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "is the site the goods shipped from, and changes while open" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "records the link on the RMA" ·
  partly tested
