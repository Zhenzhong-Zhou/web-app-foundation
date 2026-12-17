# Orders

What the app allows, refuses and works out for orders, as the code does it
today: raising a purchase or a sale, duplicating it, its lines and prices,
confirming, closing and cancelling it, closing a line short, how much has
come, receiving a purchase, shipping a sale, voiding a shipment, taking a
return, the packing slip, the purchase order and the supplier return's
paper, Orders' list and who may do what. Each rule links the ADR that
decided it, the test that proves it, the Help section where a person
meets it, and the manual check that walks it by hand. Why a rule is so is
in its ADR; how to do a task is in the
[Help guide](../../client/src/help/guides/en/orders.md). How this file is
kept is in the [README](README.md).

What is written elsewhere is linked, not written twice. Which lots Ship
takes, from which places, never an expired lot, a customer's minimum shelf
life, the pick list and the picking note, a shipment's carrier and
tracking number, a new lot at receipt, a purchase's Receipts tab and what
comes back from before lot tracking are in
[Stock's rules](stock.md). An invoice's rules, the pro forma and the
credit note are in [Invoices'](invoices.md); the document languages of a
partner are in [Partners'](partners.md). A customer's return, its
authorization and its credit note are in
[Return authorizations'](return-authorizations.md).

## Raising an order

- **An order is a purchase or a sale to one partner, made as a draft with
  at least one line; its direction and its partner are fixed from then
  on.** Orders have a direction, not two tables, and a line is made with
  its order.
  [ADR-027](../adr/0027-orders-are-purchase-and-sale-and-nothing-else.md#direction-is-a-column-not-a-table) ·
  [test](../../server/test/orders.e2e-spec.ts) "creates the order and its lines together, snapshotting the SKU" ·
  [test](../../server/test/orders.e2e-spec.ts) "rejects an order with no lines" ·
  [test](../../client/src/orders/edit-order-dialog.test.tsx) "says a sale’s customer, under Reference and in what cannot change" ·
  [test](../../client/src/orders/edit-order-dialog.test.tsx) "says a purchase’s supplier, under Reference and in what cannot change" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/orders.md#raise-an-order-raise) ·
  MC-401 · MC-4501
- **New order names its partner by the direction: Customer when selling,
  Supplier when buying, Customer or supplier until one is chosen,** never
  Partner, and its leave warning, and the note on a form filled from
  Reorder, say the same word. Its list puts the
  customers first selling and the suppliers first buying, everyone else
  folded under Other partners and still there to choose, as Partners'
  rules say who counts as which; before a direction, one run by name.
  Changing the direction keeps the partner chosen. A partner outside the
  first group is raised all the same, a grey line under the field saying
  this would be a first sale or purchase, and what the partner already is
  the other way.
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--new-order-names-its-field-by-the-direction-and-says-a-first-q8a-q7a) ·
  [test](../../client/src/orders/create-order-page.test.tsx) "names the field Customer or supplier, then Customer selling and Supplier buying" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "says Choose the customer once switched to Selling, the supplier again on Buying" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "lists one run before a direction, then customers first selling and suppliers first buying" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "keeps the partner chosen when the direction changes, its line worked out again" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "says a first sale under a partner from Other partners, and raises it all the same" ·
  [test](../../client/src/components/partner-picker.test.tsx) "says nothing of a partner in the first group, one that is both among them" ·
  [test](../../client/e2e/orders.spec.ts) "New order › Choose Selling: the field reads Customer, its list the Customers, then Other partners with its count; Buying switches it" ·
  [test](../../client/e2e/orders.spec.ts) "New order, no direction chosen › Open the field: it reads Customer or supplier, one run by name with no heading" ·
  [test](../../client/e2e/orders.spec.ts) "New order › Choose a partner of the first group: the field shows its name and code, no line under it, focus on it; Clear the field" ·
  [test](../../client/e2e/orders.spec.ts) "New order › Open Other partners by Enter, and choose one: the rest listed by name, then the quiet line says it would be a first; Choose another" ·
  [test](../../client/e2e/orders.spec.ts) "New order › Change the direction after choosing: the partner stays, the field renamed, the line worked out again; Change it back" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/orders.md#raise-an-order-raise) ·
  MC-4501 · MC-4502 · MC-4503
- **New order checks itself, and Raise as draft is greyed only while it
  saves, reading Raising….** Pressed with something missing, nothing is
  sent, and each field says under it what it needs, in the field's word:
  "Choose Selling or Buying.", "Choose a customer.", "Choose a
  supplier." or "Choose a customer or supplier.", and "Add an item and
  its quantity." at the first line's Item, or at its Quantity when its
  item is chosen and only the quantity is missing; a date typed in part
  under Expected, "Type the whole date, or leave it empty.", never raised
  without it; focus goes to the first, and a field's words go once it
  changes. A line is sent only with its item and
  its quantity, one with either alone left out where another is whole. A
  number written with a thousands separator is refused above the form.
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--the-form-checks-itself-through-one-shared-hook-q5a-d5a) ·
  [test](../../client/src/orders/create-order-page.test.tsx) "says under each field what is missing, focus on the first, nothing sent" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "takes a field’s words away once it changes, the others staying, the partner’s in its new word" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "focuses the supplier when it alone is missing, in a purchase’s word" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "focuses the first line’s item when no line has an item and its quantity" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "focuses the first line’s quantity when its item is chosen and only the quantity is missing" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "refuses a date typed in part under Expected, nothing raised, and raises once it is cleared" ·
  [test](../../client/e2e/unreadable-entries.spec.ts) "New order › Type only the month of Expected, then Raise as draft: refused under Expected, nothing raised; clear it, Raise as draft: raised" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "raises nothing until Selling or Buying is chosen, said at the field" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "reads Raising… and cannot be pressed again while it saves" ·
  [test](../../client/e2e/orders.spec.ts) "New order › Press Raise as draft with nothing filled: each missing field says what it needs, nothing saved; focus on Direction" ·
  [test](../../client/e2e/orders.spec.ts) "New order › Fill one of the missing fields: its message goes, the others stay" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/orders.md#raise-an-order-raise) ·
  MC-4504 · MC-R92 · MC-4513
- **The order and its lines are made together or not at all, and the same
  item twice is refused,** saying to amend the quantity instead.
  [ADR-027](../adr/0027-orders-are-purchase-and-sale-and-nothing-else.md#decision--orders-and-order_lines-covering-purchase-and-sale) ·
  [test](../../server/test/orders.e2e-spec.ts) "rejects the same variant twice and leaves no order behind" ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses the same item twice"
- **A retired partner takes no new order, and a partner or an item from
  another organization is refused,** saying to choose one from the list.
  [ADR-026](../adr/0026-customers-and-suppliers-are-one-table.md#decision--one-partners-table-and-direction-lives-on-the-order) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a retired partner" ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a partner or an item from another organization, saying to choose one from the list" ·
  [Help](../../client/src/help/guides/en/orders.md#raise-an-order-raise)
- **Only a sale can be a sample.** A sample is picked and shipped as a
  sale is, takes no price from a list, and is never invoiced.
  [ADR-042](../adr/0042-samples-and-stock-that-is-not-for-sending.md#decision--a-posted-sample-is-a-sale) ·
  [test](../../server/test/price-lists.e2e-spec.ts) "never prices a sample from a list" ·
  [test](../../server/test/invoices.e2e-spec.ts) "refuses a sample" ·
  partly tested
- **Each order has a number of its own, taken when the draft is made,**
  from the series of its direction by the organization's day; a duplicate
  takes its own. The partner's reference is another thing.
  [ADR-071](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-october-2026--orders-get-numbers-of-their-own) ·
  [ADR-073](../adr/0073-each-organizations-document-numbering.md#decision--five-series-todays-numbers-as-their-defaults) ·
  [test](../../server/test/orders.e2e-spec.ts) "numbers each order as it is created, a series per direction (ADR-071)" ·
  [test](../../server/test/numbering.e2e-spec.ts) "gives an order its series’ number, by the day it is made" ·
  MC-2505
- **The partner's reference, up to 100 characters and not unique, changes
  until the order is fulfilled and not after: it is what an invoice is
  matched against.** The expected date, the note and the picking note
  change at any status.
  [ADR-033](../adr/0033-a-line-is-editable-until-something-depends-on-it.md#decision--the-same-rule-that-froze-the-order-reference) ·
  no test
- **An expected date is a calendar day, `2026-11-15`, never a moment.**
  [ADR-052](../adr/0052-calendar-days-are-date-sent-as-yyyy-mm-dd.md#decision--one-format-on-the-wire-yyyy-mm-dd) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses an expected date that is not a calendar day" ·
  partly tested
- **A note holds up to 1,000 characters and, being free text, stays out
  of the Activity log:** an order's change records which of its status,
  reference, expected date and delivery site changed, never the note.
  [ADR-018](../adr/0018-audit-log.md#decision--never-record-the-request-body) ·
  [test](../../server/test/orders.e2e-spec.ts) "records only the fields a route named"

## Duplicating an order

- **A duplicate is a new draft for the same partner with the same lines,
  sample mark and notes, and a number of its own,** linked back to the
  order it came from. A line with a price keeps it as it was, from a list
  or typed, never worked out again; one with none is priced as a new line
  would be. A purchase keeps its delivery site while that site is in use.
  The original is not touched.
  [ADR-031](../adr/0031-a-duplicate-re-resolves-snapshots.md#decision) ·
  [ADR-049](../adr/0049-price-lists.md#decision--a-price-list-proposes-the-line-decides) ·
  [test](../../server/test/orders.e2e-spec.ts) "copies the lines into a fresh draft and links back" ·
  [test](../../server/test/orders.e2e-spec.ts) "leaves the original untouched" ·
  [test](../../server/test/orders.e2e-spec.ts) "carries prices into a duplicate" ·
  [test](../../server/test/price-lists.e2e-spec.ts) "duplicates an order without re-pricing it" ·
  [test](../../server/test/orders.e2e-spec.ts) "is the only site when there is one, and chosen among several" ·
  partly tested ·
  MC-403 ·
  MC-613
- **A duplicate's reference and expected date are its own,** typed in the
  dialog or empty, never the original's: the reference was the customer's
  or the supplier's number for that order, as the dialog says in the
  order's word, and last month's date is wrong every time.
  [ADR-031](../adr/0031-a-duplicate-re-resolves-snapshots.md#decision) ·
  [test](../../server/test/orders.e2e-spec.ts) "gives the copy the reference and expected date it is sent" ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses an expected date that is not a calendar day" ·
  [test](../../client/src/orders/duplicate-order-dialog.test.tsx) "says a sale’s customer’s PO number is not copied" ·
  [test](../../client/src/orders/duplicate-order-dialog.test.tsx) "says a purchase’s supplier’s PO number is not copied" ·
  MC-403 · MC-4501
- **An order partly received or shipped is not duplicated, nor onto a
  retired partner,** since the copy would order again what already
  arrived, or go to a partner who takes no new orders.
  [ADR-031](../adr/0031-a-duplicate-re-resolves-snapshots.md#rejected-duplicating-a-partially-received-order) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses an order that has already been partly received" ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses to duplicate onto a retired partner"

## Where a purchase is delivered

- **A purchase says which of our sites it is delivered to:** the one
  site when there is only one, none when someone chose none, and with
  several none until one is chosen. A place that stands for whoever holds
  goods lent is no site of ours, so it is never offered nor counted. The
  purchase order prints the site's address, or the registered address
  while there is none.
  [ADR-071](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-october-2026--where-goods-go-and-what-every-page-says) ·
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/orders.e2e-spec.ts) "is the only site when there is one, and chosen among several" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "keeps the one site of our own as New order’s Deliver to, a new RMA’s Send back to and a supplier return paper’s, once goods are lent (S3a)" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "starts at the one site of our own once goods are lent, offering no place that stands for whoever holds them" ·
  MC-2507 ·
  MC-2509
- **Only a purchase has one, and only a site of this organization still
  in use:** a sale, a place inside a site, another organization's site
  and a retired one are each refused, the retired one saying what to do.
  [ADR-071](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-october-2026--where-goods-go-and-what-every-page-says) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a sale, a place inside a site, and another organization’s or a retired site" ·
  MC-2507
- **It changes until the goods are in:** a fulfilled order's have
  arrived and a cancelled one's never will. Each change is in the
  Activity log, the site named as it was called then.
  [ADR-071](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-october-2026--where-goods-go-and-what-every-page-says) ·
  [test](../../server/test/orders.e2e-spec.ts) "changes until the goods are in, and the change is audited" ·
  partly tested ·
  MC-2507

## An order's lines

- **An item is added or removed only on a draft; a confirmed order's
  quantity or price can still be amended.** Adding to an order already
  sent is a new agreement, so the refusal says to raise a new one; and
  removing one is a partial cancellation, so it says to cancel the order.
  Editing a line of a confirmed order says the change amends what was
  agreed, with the customer on a sale and with the supplier on a purchase.
  [ADR-033](../adr/0033-a-line-is-editable-until-something-depends-on-it.md#decision--the-same-rule-that-froze-the-order-reference) ·
  [test](../../server/test/orders.e2e-spec.ts) "adds, amends, and removes on a draft" ·
  [test](../../server/test/orders.e2e-spec.ts) "amends a confirmed order but will not remove from one" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "does not offer add or remove" ·
  [test](../../client/src/orders/edit-order-line-dialog.test.tsx) "says a change to a confirmed sale amends what was agreed with the customer" ·
  [test](../../client/src/orders/edit-order-line-dialog.test.tsx) "says a change to a confirmed purchase amends what was agreed with the supplier" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/orders.md#if-something-is-refused-refused) ·
  MC-401 · MC-R131
- **The last item of an order cannot be removed:** an order with no lines
  orders nothing, so cancel the order instead.
  [ADR-033](../adr/0033-a-line-is-editable-until-something-depends-on-it.md#decision--the-last-line-cannot-be-removed) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses to remove the only item" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "hides remove when there is only one line"
- **A line freezes once anything has been received or shipped against
  it:** its quantity, its price and its list price no longer change, and
  it cannot be removed. The refusal says how much, with its unit,
  "received" on a purchase and "shipped" on a sale, and to close the line
  short and raise a new order for anything more.
  [ADR-033](../adr/0033-a-line-is-editable-until-something-depends-on-it.md#decision--anything-received-freezes-the-line) ·
  [test](../../server/test/orders.e2e-spec.ts) "freezes a line once anything has been received against it" ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a price change once anything has been received" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "offers no edit or list price once anything is received" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/orders.md#if-something-is-refused-refused) ·
  MC-1518
- **A line is reached only through its own order:** another order's line
  is not found, on a change and on a receipt alike.
  [ADR-033](../adr/0033-a-line-is-editable-until-something-depends-on-it.md#decision--the-same-rule-that-froze-the-order-reference) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a line belonging to another order"

## Prices and totals

- **A price and its currency go together, and zero is a price.** A line
  with only one of them is refused; a free line is real, and is not the
  same as one nobody has priced.
  [ADR-035](../adr/0035-a-price-and-its-currency-belong-to-the-line.md#decision--both-nullable-and-no-default-currency) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a price without a currency, or the reverse" ·
  [test](../../server/test/orders.e2e-spec.ts) "allows a free line at zero" ·
  [Help](../../client/src/help/guides/en/orders.md#if-something-is-refused-refused)
- **A line added without a price takes its partner's price list's:** a
  customer's list for a sale, else the organization's default sale list,
  and a supplier's list for a purchase, never a sale default. A line the
  list has no price for, or prices in another currency than the sale,
  stays unpriced and the answer says why in the reader's language. A
  sample is never priced from a list.
  [ADR-049](../adr/0049-price-lists.md#decision--currency-conflicts-leave-the-line-unpriced-not-refused) ·
  [test](../../server/test/price-lists.e2e-spec.ts) "copies the customer’s list price onto a line added without one" ·
  [test](../../server/test/price-lists.e2e-spec.ts) "falls back to the organization default, and past a retired list" ·
  [test](../../server/test/price-lists.e2e-spec.ts) "prices a purchase from the supplier’s list, never a sale default" ·
  [test](../../server/test/price-lists.e2e-spec.ts) "leaves a line unpriced rather than mix currencies on a sale" ·
  [test](../../server/test/price-lists.e2e-spec.ts) "says why a line is unpriced in the reader’s language" ·
  [Help](../../client/src/help/guides/en/orders.md#raise-an-order-raise) ·
  MC-601 ·
  MC-604
- **A price already on a line never moves when its list changes;** only
  Use list price does, and a price typed over a list's is the person's
  own. Use list price is refused where no list applies, where the list
  lacks the item, on a sample, and once anything has come.
  [ADR-049](../adr/0049-price-lists.md#decision--a-price-list-proposes-the-line-decides) ·
  [test](../../server/test/price-lists.e2e-spec.ts) "keeps the line’s price when the list changes" ·
  [test](../../server/test/price-lists.e2e-spec.ts) "marks a price typed over a list price as the person’s own" ·
  [test](../../server/test/price-lists.e2e-spec.ts) "prices a line from the list after the list changed" ·
  [test](../../server/test/price-lists.e2e-spec.ts) "refuses when no list applies, or the list lacks the item" ·
  [test](../../server/test/price-lists.e2e-spec.ts) "never prices a sample from a list" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "prices a line from its list on request, and shows a refusal" ·
  partly tested ·
  MC-602
- **A sale is in one currency from its first priced line,** on a draft as
  much as once confirmed, whichever way the price arrives: typed, from a
  list or copied. A line in another currency is refused, naming the
  currency the sale is in; a purchase may mix.
  [ADR-046](../adr/0046-invoicing.md#amendment--one-currency-from-the-first-priced-line-not-only-at-confirm) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a sale in two currencies when it is drafted" ·
  [test](../../server/test/orders.e2e-spec.ts) "keeps a confirmed sale in one currency when a line is repriced" ·
  [test](../../server/test/orders.e2e-spec.ts) "keeps a draft sale in one currency too, however a line is priced" ·
  MC-605
- **A sale is confirmed only once every line is priced,** zero being a
  price, and the refusal names the lines without one. A sample is exempt,
  since it is never invoiced. A purchase may be confirmed before its
  prices are known.
  [ADR-046](../adr/0046-invoicing.md#decision--a-sale-is-priced-before-it-is-confirmed) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses to confirm a sale with an unpriced line, and changes nothing" ·
  [test](../../server/test/orders.e2e-spec.ts) "confirms a sale priced at zero" ·
  [test](../../server/test/orders.e2e-spec.ts) "confirms an unpriced sample" ·
  [Help](../../client/src/help/guides/en/orders.md#if-something-is-refused-refused) ·
  MC-606
- **An order's totals are one for each currency, each line rounded to its
  currency's places before they are added,** as its purchase order and
  its invoices round, so the page and its paper agree. A line's total is
  worked out, never stored.
  [ADR-035](../adr/0035-a-price-and-its-currency-belong-to-the-line.md#amendment-november-2026--each-line-rounded-then-summed-125) ·
  [test](../../server/test/orders.e2e-spec.ts) "records a price and its currency, and totals by currency" ·
  [test](../../server/test/orders.e2e-spec.ts) "subtotals a mixed-currency order rather than summing it" ·
  [test](../../server/test/orders.e2e-spec.ts) "rounds each line to its currency, then sums, as its documents do" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "shows a price in its own currency and a total per currency"
- **While any line is unpriced the totals are withheld, and the page says
  so,** since a sum that leaves a line out is the one somebody reconciles
  against.
  [ADR-035](../adr/0035-a-price-and-its-currency-belong-to-the-line.md#decision--the-subtotals-are-absent-when-any-line-is-unpriced) ·
  [test](../../server/test/orders.e2e-spec.ts) "withholds totals when any line is unpriced" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "says so rather than showing a partial total"
- **A sale's page says what it has billed and given back, and what is
  still to invoice,** summed on the server from issued documents, a
  voided invoice netting to nothing through its credit note. A purchase
  and a sample have none.
  [ADR-055](../adr/0055-the-look.md#decision--detail-pages-tabs-and-a-summary-beside-them) ·
  [test](../../server/test/credit-notes.e2e-spec.ts) "sums what was invoiced and credited, and what is still to invoice" ·
  [test](../../server/test/credit-notes.e2e-spec.ts) "has no money summary on a sample, which is never invoiced" ·
  MC-1513

## Confirming, closing and cancelling

- **An order is a draft, then confirmed, then closed, or it is
  cancelled; nothing moves back.** Draft goes to confirmed or cancelled,
  confirmed to closed or cancelled, and closed and cancelled go nowhere.
  The closed status is `fulfilled` in the API and reads Received on a
  purchase and Shipped on a sale. It is a person's decision, never worked
  out from the lines; a voided shipment alone reopens a closed sale.
  [ADR-027](../adr/0027-orders-are-purchase-and-sale-and-nothing-else.md#decision--status-is-the-documents-lifecycle-never-fulfilment-progress) ·
  [test](../../server/test/orders.e2e-spec.ts) "confirms a draft" ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a transition that skips confirmation" ·
  [test](../../server/test/orders.e2e-spec.ts) "treats cancelled as terminal" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/orders.md#words-youll-meet-words) ·
  MC-401
- **An order is cancelled, never deleted:** a cancelled order is the
  record of something intended and then not done, and one received
  against could not go without orphaning the movements that name it.
  [ADR-027](../adr/0027-orders-are-purchase-and-sale-and-nothing-else.md#decision--status-is-the-documents-lifecycle-never-fulfilment-progress) ·
  no test
- **Confirming a sale puts it in line for stock, once:** its place is the
  moment it was first confirmed, and saving it again keeps it.
  [ADR-045](../adr/0045-reservations.md#decision--first-confirmed-first-held) ·
  [test](../../server/test/orders.e2e-spec.ts) "keeps a confirmed sale’s place in line when it is saved again" ·
  MC-607
- **An order is cancelled only while nothing has moved against it.** Once
  anything is received or shipped, cancelling would say it never
  happened, so it is closed instead; a cancel and a receipt at once never
  both land.
  [ADR-027](../adr/0027-orders-are-purchase-and-sale-and-nothing-else.md#decision--status-is-the-documents-lifecycle-never-fulfilment-progress) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses to cancel once anything has been received, and changes nothing" ·
  [test](../../server/test/orders.e2e-spec.ts) "never cancels an order a receipt lands on at once" ·
  [Help](../../client/src/help/guides/en/orders.md#finish-an-order-finish) ·
  MC-R112
- **Cancel order asks first, in one sentence,** since a cancelled order
  goes nowhere and there is no Undo to offer.
  [test](../../client/src/orders/order-detail-page.test.tsx) "asks before cancelling, and keeps the order when told to" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "cancels once the question is answered" ·
  MC-R112
- **Close order is a person's act, and a partly received or shipped
  order closes:** nothing more is coming, whether everything came or not.
  It asks first only when something is still outstanding, and receiving
  or shipping the last unit never closes the order by itself.
  [ADR-046](../adr/0046-invoicing.md#decision--mark-shipped-becomes-close-order-24) ·
  [ADR-034](../adr/0034-a-short-line-is-closed-not-shrunk.md#decision--completeness-is-derived-and-the-orders-status-is-not) ·
  [test](../../server/test/orders.e2e-spec.ts) "still closes a partly received order" ·
  [test](../../server/test/orders.e2e-spec.ts) "does not advance the status on a full receipt" ·
  [test](../../client/e2e/orders.spec.ts) "asks before closing an order that is short" ·
  [test](../../client/e2e/shipping.spec.ts) "ships a sale in two parts, by lot, and closes the order" ·
  [Help](../../client/src/help/guides/en/orders.md#finish-an-order-finish) ·
  MC-R61
- **A closed order takes no receipt and no shipment:** closing says
  nothing more is coming. What still arrives after a purchase is closed
  is received on Inventory with no order, and what still leaves after a
  sale is closed is shipped with no order. Two ways reopen one: a voided
  shipment reopens a closed sale, and a ship back with a line to be
  replaced reopens a closed purchase.
  [ADR-027](../adr/0027-orders-are-purchase-and-sale-and-nothing-else.md#decision--status-is-the-documents-lifecycle-never-fulfilment-progress) ·
  [ADR-027, amended](../adr/0027-orders-are-purchase-and-sale-and-nothing-else.md#amendment-december-2026--a-replacement-comes-on-the-same-line-adr-098) ·
  [ADR-046](../adr/0046-invoicing.md#decision--void-shipment-is-refused-while-an-invoice-stands-not-while-the-order-is-closed) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a closed purchase and a cancelled one, saying its status, and moves nothing" ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses a closed sale, saying its status, and moves nothing" ·
  [test](../../server/test/shipments.e2e-spec.ts) "reopens a closed order" ·
  [test](../../server/test/supplier-return-replacement.e2e-spec.ts) "reopens a closed purchase at a ship back with a line to be replaced, says so in its History, and the undo leaves it open; a Credit line does not reopen it"

## Closing a line short

- **A line that will never be filled is closed short, with a reason, and
  its quantities stay as they were.** Reducing what was ordered would
  erase the shortfall, and with it any way to tell a short delivery from
  an accurate one. Nothing is outstanding on it, and it counts as done.
  [ADR-034](../adr/0034-a-short-line-is-closed-not-shrunk.md#decision--a-flag-on-the-line-and-the-quantities-stay-true) ·
  [test](../../server/test/orders.e2e-spec.ts) "leaves the quantities alone and settles what is outstanding" ·
  [test](../../server/test/orders.e2e-spec.ts) "requires a reason" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "keeps the ordered and received quantities visible" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "shows that it is closed instead of an outstanding quantity" ·
  [Help](../../client/src/help/guides/en/orders.md#receive-a-purchase-receive) ·
  MC-1518
- **A line is closed short only on a confirmed order, one with nothing
  received too, and not when it is already complete.** A draft has
  promised nothing, so its line is removed instead; a closed line is not
  closed again.
  [ADR-034](../adr/0034-a-short-line-is-closed-not-shrunk.md#decision--closing-is-allowed-with-nothing-received-which-settles-the-rest-of-the-deferral) ·
  [test](../../server/test/orders.e2e-spec.ts) "closes a line nothing ever arrived against" ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a line that is already complete" ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses on a draft" ·
  partly tested
- **A closed line takes no more received or shipped until it is
  reopened,** which costs nothing and is only on a confirmed order.
  [ADR-034](../adr/0034-a-short-line-is-closed-not-shrunk.md#decision--reversible-while-the-order-is-open) ·
  [ADR-034](../adr/0034-a-short-line-is-closed-not-shrunk.md#consequence) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a receipt against a closed line until it is reopened" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "offers reopen, and no longer receive" ·
  partly tested
- **Whoever may change orders is told when a line is closed short,**
  with how much came and the reason.
  [ADR-036](../adr/0036-a-notification-belongs-to-a-person-not-a-tenant.md#decision--targeting-by-permission-for-organization-events) ·
  [test](../../server/test/orders.e2e-spec.ts) "tells everyone who maintains orders about a short close"

## How much has come

- **A confirmed order says how much has come or gone:** Not received,
  Partly received or All received on a purchase, Not shipped, Partly
  shipped or All shipped on a sale. It is worked out from the lines and
  nobody sets it; a line closed short counts as done, an order whose
  every line was closed short with nothing in reads Not received, and
  any other status shows none. A sale reported from a record, shipped
  whole though nothing was sent, reads Sold at the store in place of All
  shipped, Sold by the holder where a loan's, on its page and in the
  list, which says the record's kind for it.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../server/test/orders.e2e-spec.ts) "reads a purchase as nothing, part and all received, and none before confirming or once closed" ·
  [test](../../server/test/orders.e2e-spec.ts) "counts a line closed short as done, as Still to receive does" ·
  [test](../../server/test/orders.e2e-spec.ts) "reads an order whose every line was closed short with nothing in as Not received" ·
  [test](../../server/test/orders.e2e-spec.ts) "reads a sale by what has shipped" ·
  [test](../../client/src/orders/orders-page.test.tsx) "says beside Status how much of each confirmed order has come or gone" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "names a reported sale’s record kind in the orders list, so its chip says sold at the store, and none for any other order (review 18)" ·
  [test](../../client/src/orders/orders-page.test.tsx) "says a reported sale shipped whole was sold at the store, or by the holder, never All shipped" ·
  [Help](../../client/src/help/guides/en/orders.md#receive-a-purchase-receive) ·
  MC-409
- **Once nothing more is due, the page offers to close the order, once,**
  in its own words for a purchase ("Everything has arrived"), a sale
  ("Everything has shipped") and an order with a line closed short
  ("Nothing more is expected"), to whoever may change orders; any other
  reader sees the label alone. A reported sale says "Everything was sold
  at the store", or "… by the holder" where a loan's.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "offers to close a purchase all received, once, closing it at once" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "offers to close an order every line of which was closed short, Not received, nothing more expected" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "says a sale all shipped in its own words" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "says a sale reported from a consignment record was sold at the store, never shipped" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "says a sale a loan’s holder bought was sold by the holder, never shipped" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "shows a reader who cannot close it the label alone" ·
  [test](../../client/e2e/orders.spec.ts) "An order’s page, Confirmed: received in part, Partly received; the rest received, All received beside Confirmed, with “Everything has arrived. Close the order?”; Close order closes it" ·
  [Help](../../client/src/help/guides/en/orders.md#finish-an-order-finish) ·
  MC-409
- **What is outstanding on a line is worked out on the server:** what
  was ordered, and on a purchase what was shipped back to be replaced,
  less what has come, never below zero and zero on a line closed short;
  a line is complete when all of it has come or it is closed short.
  [ADR-034](../adr/0034-a-short-line-is-closed-not-shrunk.md#decision--completeness-is-derived-and-the-orders-status-is-not) ·
  [test](../../server/test/orders.e2e-spec.ts) "reports what is outstanding and when a line is done" ·
  [test](../../server/test/supplier-return-replacement.e2e-spec.ts) "closes short a line whose replacement is still to come, and nothing is then coming" ·
  MC-1521
- **What a line kept is worked out on the server:** on a sale what the
  customer kept, shipped less returned; on a purchase what stayed,
  received less shipped back. Returned never passes what came or went, so
  it is never below zero. The items show it as Kept after returns, each
  figure with its unit; on a purchase, Returned and Kept after returns
  only once something went back to its supplier.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--what-may-drop-and-when-r14-d4a) ·
  [ADR-043](../adr/0043-customer-returns.md#decision--shipped-is-never-reduced) ·
  [test](../../server/test/returns.e2e-spec.ts) "sends what the customer kept on each line, shipped less returned, by the server (#25)" ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "sends what was kept on its line, received less shipped back, by the server, and the undo gives it back (#25)" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "writes each line’s figures with its unit, Kept as the server sends it" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "draws no Returned or Kept on a purchase nothing went back from" ·
  [Help](../../client/src/help/guides/en/returns.md#on-the-sale-on-the-sale) ·
  MC-4415
- **The summary adds an order's quantities only where every line is
  counted in one unit;** 600 bottles and 15 kg add up to nothing, so it
  then shows none.
  [ADR-055](../adr/0055-the-look.md#decision--quantities-and-money) ·
  no test ·
  MC-1521

## Receiving a purchase

- **Only a confirmed purchase is received against.** A sale is shipped;
  a draft, a closed or a cancelled order takes no receipt, saying its
  status. Stock that arrives with no order is received on Inventory
  instead, with a reason.
  [ADR-027](../adr/0027-orders-are-purchase-and-sale-and-nothing-else.md#decision--fulfilment-is-a-quantity-on-the-line-and-the-movement-carries-the-reference) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a draft order" ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a sale, saying a sale is shipped, and moves nothing" ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a closed purchase and a cancelled one, saying its status, and moves nothing" ·
  [Help](../../client/src/help/guides/en/orders.md#receive-a-purchase-receive) ·
  MC-402
- **A receipt is one movement that names the order, written with the
  line's received quantity in one transaction,** for the line's own item
  at the line's price, so the quantity can never be a different item's.
  A line with no price takes the cost later.
  [ADR-027](../adr/0027-orders-are-purchase-and-sale-and-nothing-else.md#decision--fulfilment-is-a-quantity-on-the-line-and-the-movement-carries-the-reference) ·
  [test](../../server/test/orders.e2e-spec.ts) "writes a referenced movement and raises the fulfilment together" ·
  [test](../../client/e2e/orders.spec.ts) "raises an order, receives against it, and moves the stock" ·
  [Help](../../client/src/help/guides/en/orders.md#receive-a-purchase-receive) ·
  MC-402 ·
  MC-404
- **More than was ordered is refused, saying how much was ordered and
  how much has come, and nothing moves,** each quantity as the page
  writes it, 40 and not 40.0000.
  [ADR-027](../adr/0027-orders-are-purchase-and-sale-and-nothing-else.md#decision--fulfilment-is-a-quantity-on-the-line-and-the-movement-carries-the-reference) ·
  [ADR-090](../adr/0090-the-design-language.md#decision--the-patterns) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses more than was ordered, saying both as the page writes them, and moves nothing" ·
  MC-325
- **A line expects what was ordered and what was shipped back to be
  replaced,** so a replacement is received on the same line: Receive
  takes up to that much, and refuses more saying what was ordered,
  received and shipped back to be replaced, how many more can come, and
  that any more is received through Inventory's Receive stock.
  What is outstanding, whether a line is complete, the label beside
  Status, Home's purchases to receive and what is coming read the one
  figure ([Supplier returns](supplier-returns.md#a-replacement-on-the-same-purchase)).
  [ADR-027, amended](../adr/0027-orders-are-purchase-and-sale-and-nothing-else.md#amendment-december-2026--a-replacement-comes-on-the-same-line-adr-098) ·
  [test](../../server/test/supplier-return-replacement.e2e-spec.ts) "10 ordered, 10 received, 4 shipped back to be replaced: every reader of what is coming reads 4, Receive refuses 5 saying why and takes 4" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "a purchase’s page, a replacement to come: Receive takes up to what is to be replaced, refusing more and saying why; the purchase’s page (row 13)" ·
  [Help](../../client/src/help/guides/en/orders.md#send-goods-back-to-a-supplier-return) ·
  MC-4417
- **A receipt goes to one of this organization's places,** another's
  being refused, saying to choose one from the list, with nothing moved.
  [ADR-003](../adr/0003-multi-tenancy.md#decision) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a location from another organization, saying to choose one from the list, and moves nothing"
- **A receipt asks for no more than the line tells it:** whether the item
  tracks lots and its unit come from the line, so a role that receives
  and may not see items still receives a lot. Which lot, and the code
  made for us, are Stock's rules.
  [ADR-080](../adr/0080-job-roles.md#decision--the-first-week-for-any-role) ·
  [test](../../server/test/roles.e2e-spec.ts) "reads from the line whether it tracks lots, and its unit, and receives a lot without products.view" ·
  [test](../../client/src/orders/receive-line-dialog.test.tsx) "asks for a lot, and counts in the unit, as the line says, reading nothing else" ·
  MC-3322

## Shipping a sale

Which lots leave, from which places, and what the pick list and the
picking note do are in [Stock's rules](stock.md#taking-stock). What
follows is what the order itself allows.

- **Only a confirmed sale ships.** A purchase is received; a draft, a
  closed or a cancelled sale takes no shipment, saying its status.
  [ADR-041](../adr/0041-shipping.md#decision--one-lifecycle-labelled-by-direction) ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses to ship against a purchase" ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses a closed sale, saying its status, and moves nothing" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/orders.md#ship-a-sale-ship)
- **A shipment is one record from one place carrying every line sent,
  and it moves everything or nothing.** A line that cannot be covered
  refuses the whole shipment, nothing moved; a line sent twice is
  refused.
  [ADR-041](../adr/0041-shipping.md#decision--all-or-nothing-in-one-transaction) ·
  [test](../../server/test/shipments.e2e-spec.ts) "moves nothing when any line cannot be covered" ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses a line sent twice, and moves nothing" ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses a line sent twice in one shipment" ·
  [Help](../../client/src/help/guides/en/orders.md#ship-a-sale-ship) ·
  MC-608
- **A sale ships in parts:** a line may ship less than was ordered and a
  later shipment continues it. More than was ordered, counting what has
  shipped, is refused, saying both figures as the page writes them, 10
  and not 10.0000, and nothing moves.
  [ADR-041](../adr/0041-shipping.md#decision--partial-by-default) ·
  [ADR-090](../adr/0090-the-design-language.md#decision--quantities-in-a-dialogs-words) ·
  [test](../../server/test/shipments.e2e-spec.ts) "ships a line in parts, and a second shipment continues it" ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses more than was ordered, saying both as the page writes them, and moves nothing" ·
  [test](../../client/e2e/shipping.spec.ts) "ships a sale in two parts, by lot, and closes the order" ·
  MC-608
- **A line closed short ships nothing more, saying so.**
  [ADR-034](../adr/0034-a-short-line-is-closed-not-shrunk.md#decision--reversible-while-the-order-is-open) ·
  no test
- **A shipment leaves from one of this organization's places,** another's
  being refused, saying to choose one from the list, with nothing moved.
  [ADR-003](../adr/0003-multi-tenancy.md#decision) ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses a source from another organization, saying to choose one from the list, and moves nothing" ·
  [test](../../server/test/shipments.e2e-spec.ts) "does not find another organization order"
- **Ship's preview shows the pick without moving anything,** and flags a
  quantity beyond what is outstanding.
  [ADR-041](../adr/0041-shipping.md#decision--lots-leave-by-the-adr-039-rule) ·
  [test](../../server/test/shipments.e2e-spec.ts) "shows the same pick without moving anything" ·
  [test](../../server/test/shipments.e2e-spec.ts) "flags a quantity beyond what is outstanding" ·
  [Help](../../client/src/help/guides/en/orders.md#ship-a-sale-ship) ·
  MC-611

## Shipping from a printed list

- **An organization may choose that Ship needs a pick list,** off by
  default, which ships as before. Whoever may change the organization's
  settings switches it, on its Stock tab, for every site alike; each
  change is in the Activity log with what it was before, and a role
  that may ship and not change settings is refused.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--ship-needs-a-pick-list-a-choice-for-each-organization-r14-s30b) ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "is changed only by whoever may change the organization’s settings, each change in the Activity log" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "reads its own organization’s switch alone" ·
  [test](../../client/src/settings/organization-page.test.tsx) "turns on Ship needs a pick list on Stock, saying what on means, and saves it" ·
  [Help](../../client/src/help/guides/en/organization.md#shipping-shipping) ·
  MC-621
- **While it is on, Ship refuses a line the latest list printed from
  the place chosen does not cover,** nothing moved, naming the first
  such line and what to do, with the code `pick_list_needed` and the
  line: with no list from there, print one first; else print again, or
  leave the line out. A list covers a line where it has a picked row
  for it, a lot or stock with no lot on its shelf, and no shipment
  standing since the print has carried it; so a line it could not pick,
  or partly shipped since, needs a new list, and a list from another
  place covers nothing here. Lots chosen by hand ship once a list covers
  the line, so fewer than the list is chosen lots, with a reason (below).
  With it off, nothing is checked.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--ship-needs-a-pick-list-a-choice-for-each-organization-r14-s30b) ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "off, the default: ships with no list as before, and the read says no list is needed and covers nothing" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "on: refuses a line of each kind with no list, nothing moved, saying to print first, with its line" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "on: refuses a list printed from another place, which covers its own place alone" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "on: ships a covered line as printed, and stock with no lot the list prints by its shelf" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "on: ships fewer than the list by chosen lots" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "on: refuses a line partly shipped since the print until printed again, the other lines shipping meanwhile" ·
  [Help](../../client/src/help/guides/en/orders.md#when-ship-needs-a-pick-list-needs-list) ·
  MC-621
- **Ship says it before it is pressed,** from Ship from's read, which
  gives the organization's choice and, at the latest print's place
  alone, whether the list covers each line; the dialog compares nothing
  itself. With no list from the place chosen, a plain line says so,
  Print pick list is the main button and has the focus, and Ship is off
  until the list is printed, when the dialog follows it. A line the
  list does not cover is named in amber under it, with both ways on,
  print again or clear its quantity, and Ship is off while it has one.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--ship-needs-a-pick-list-a-choice-for-each-organization-r14-s30b) ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "with the flag off, needs no list: Print pick list stays a quiet button and Ship is on" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "with no list from the place chosen, says so, Print pick list is the main button with the focus and Ship is off; printed, Ship is on" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "names a line the list does not cover in amber, Ship off while it has a quantity; cleared, the other line ships" ·
  [test](../../client/e2e/pick-list.spec.ts) "with Ship needs a pick list turned on, Ship opens with Print pick list as its main button and Ship off, printing turns Ship on, and Ship lands on the Shipments tab" ·
  [test](../../client/e2e/pick-list.spec.ts) "with Ship needs a pick list turned on, a line not on the list is named in amber, and clearing it ships the other" ·
  [Help](../../client/src/help/guides/en/orders.md#when-ship-needs-a-pick-list-needs-list) ·
  MC-621
- **A shipment keeps the pick list it followed,** set at Ship and never
  changed: the latest list printed from the place chosen, where it
  covers at least one of the lines shipped, by the rule above; otherwise
  none. A voided shipment keeps it. The order's Shipments tab says who
  shipped it and when, and "As Print 1" or "Differs from Print 1", a
  link to the stored list; a shipment that followed none says nothing
  more. The list reaches only whoever may ship and see places, as the
  order's pick lists do; who shipped is sent only with the list or a
  name signed, where the tab says it.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--a-shipment-keeps-the-list-it-followed-and-says-what-differed-and-why-r15-s31a) ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "keeps no list for a shipment that follows none, nor a reason sent with it, and sends no one as who shipped" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "keeps the list a shipment followed as printed, what could not be picked no difference, and no reason sent with it" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "still reads its list and what differed once voided" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "gives the list followed only to whoever may ship and see places, and reads no other organization’s list or shipment" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "says nothing more for a shipment that followed no list" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "says who shipped a shipment that left as printed, As Print 1 a link to the stored list in a new tab" ·
  [test](../../client/e2e/pick-list.spec.ts) "an order shipped as printed reads As Print 1 on the Shipments tab, and asks no reason" ·
  [Help](../../client/src/help/guides/en/orders.md#when-a-shipment-differs-from-its-list-differs) ·
  MC-622
- **What differs is worked out by the server on each read,** from the
  shipment's movements and the list's lines, by the lot's and the
  place's ids, never stored a third time: for the lines the shipment
  ships, fewer or more of a lot at a place than printed, a lot at a place
  the list does not have, and a printed lot at a place it did not leave.
  Stock with no lot is compared by its place alone. What the list could
  not pick, and a line the shipment leaves out, are no difference; so is
  a line another shipment standing since the print carried before it,
  which was done with the list and picked afresh. A lot's code corrected
  or a place renamed later changes nothing.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--a-shipment-keeps-the-list-it-followed-and-says-what-differed-and-why-r15-s31a) ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "reads a line the shipment leaves out as no difference" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "judges no line a shipment standing since the print carried before, so a second shipment beside a covered line reads as it left, while the switch is off" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "reads stock with no lot taken from another shelf than printed as its difference, by its place, shipped without a reason while the switch is off" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "reads fewer of a printed lot, a lot not on the list and a printed lot left behind, each as its difference, with the reason given" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "leaves the differences as they were when a lot’s code is corrected and a place renamed after Ship, by their ids" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "names each way a shipment differs from its list in amber, and why" ·
  [test](../../client/e2e/pick-list.spec.ts) "a lot swapped by hand asks why it differs, and Ship lands on the Shipments tab reading Differs from Print 1 with its difference and its reason, the link opening the list" ·
  [Help](../../client/src/help/guides/en/orders.md#when-a-shipment-differs-from-its-list-differs) ·
  MC-622
- **A shipment that differs is asked why,** up to 500 characters, kept
  only where the server finds a difference and never changed after.
  While Ship needs a pick list, one that differs with no reason is
  refused at the field, nothing moved, with the code
  `pick_list_reason_needed`; with it off, the reason may be empty. Ship
  asks before it is pressed where the shipment may differ, the server
  alone deciding: a covered line not at the print's quantity or with
  lots chosen by hand, or, while no list is needed, a line the list does
  not cover. The Activity log names the list, by reference, whether it
  left as printed, how many differences it had and whether a reason was
  given, never the reason's words.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--a-shipment-keeps-the-list-it-followed-and-says-what-differed-and-why-r15-s31a) ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "on: refuses a Ship that differs with no reason, at its field and nothing moved, and ships it with one" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "names in the Activity log the list followed, whether it left as printed, how many differences and that a reason was given, never its words" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "asks why only where it may differ: not as printed, but for another quantity, lots chosen by hand, or a line the list does not cover" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "asks why for a line the list does not cover, while no list is needed" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "does not ask why for a line Ship refuses while a list is needed (R14)" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "says the refusal for a missing reason at Why it differs, with the focus there, and sends the reason typed" ·
  [Help](../../client/src/help/guides/en/orders.md#when-a-shipment-differs-from-its-list-differs) ·
  MC-621 · MC-622
- **A shipment's Activity log entry counts its lots with fewer days
  left than the customer needs** on the day it left, chosen by hand or
  printed before they became so: a count, never a lot's code, and
  nothing where the customer has no minimum.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--a-shipment-keeps-the-list-it-followed-and-says-what-differed-and-why-r15-s31a) ·
  [test](../../server/test/shipments.e2e-spec.ts) "counts in the shipment’s Activity log entry the lots that left with fewer days than the customer needs, and says nothing without a minimum (S37a)"
- **A printed lot short on its shelf links to its movements there since
  the print,** "See what moved" at the end of its amber line in Ship, in
  a new tab, so what is typed in Ship stays.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--a-shipment-keeps-the-list-it-followed-and-says-what-differed-and-why-r15-s31a) ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "links a printed lot short on its shelf to its movements there since the print, in a new tab, from the organization’s day (R15)" ·
  [test](../../client/e2e/pick-list.spec.ts) "the amber line for a lot short on its shelf links to its movements there since the print, in a new tab, and what was typed stays" ·
  [Help](../../client/src/help/guides/en/orders.md#when-a-shipment-differs-from-its-list-differs) ·
  MC-622

- **A shipment that follows a list takes the names signed on it,
  Picked by and Checked by,** typed as signed, never chosen from the
  members, trimmed, up to 100 characters each; names sent with a
  shipment that follows no list are not kept. Ship shows both under one
  heading, each empty, a button beside each filling in the signed-in
  person's own name, "(optional)" only beside one that may be empty.
  The order's Shipments tab says them to whoever may see the order, with
  who shipped it and when, never who entered them, since a name may be
  typed later, by someone else, in Edit shipment details; no
  document a customer or supplier gets prints them. The shipment's
  Activity log entry holds both as given.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--the-names-signed-on-the-list-and-a-check-by-a-second-person-r16-s32a-s33a) ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "keeps both names as typed, trimmed, read back on the order’s shipments and held as given in the Activity log" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "refuses a name over 100 characters, at Ship and at a correction" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "keeps no names sent with a shipment that follows no list, at Ship or at a correction" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "prints on none of the six documents a customer or supplier gets, nor do the names signed on a list (R16)" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "shows the two fields only where Ship follows a list, each empty, (optional) beside each the organization lets be empty" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "shows neither field where Ship follows no list, and sends no names" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "fills in the signed-in person’s own name with the button beside each, and sends both names" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "says both names signed on the list, and who shipped it and when once, beside the list" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "says who shipped it and when under the names, for a reader who sees no list" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "says the one name given, and nothing where neither was" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "says no names for a shipment with neither" ·
  [test](../../client/e2e/pick-list.spec.ts) "names typed at Ship read on the Shipments tab, and a name changed in Edit shipment details reads changed there" ·
  [Help](../../client/src/help/guides/en/orders.md#the-names-signed-on-the-list-signed) ·
  MC-623
- **Which names a shipment that follows a list needs is the
  organization's two switches:** both off, the default, either may be
  empty; with Ship needs a pick list on, Picked by must be given; with "A
  second person checks each shipment" on too, Checked by must be given
  and be another name than Picked by, whatever the capitals and the
  spaces around it. Each is refused at its field, nothing moved, with the
  code `picked_by_needed`, `checked_by_needed` or
  `checked_by_same_person`; Ship from's read gives which names are
  needed, so the dialog decides nothing. The second switch shows only
  while the first is on and is changed by the same permission; turned
  on alone it is refused, saying to turn the first on, and the table
  refuses it too; turning the first off turns it off in the same save,
  the Activity log keeping both changes.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--the-names-signed-on-the-list-and-a-check-by-a-second-person-r16-s32a-s33a) ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "both switches off, the default: ships a list followed with neither name" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "the first on: refuses no Picked by at its field, nothing moved, and ships with Picked by alone" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "both on: refuses no Checked by and the same name in other capitals, nothing moved, and ships with two names" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "the second switch: refused on while the first is off, held off by the table too, and turned off with the first, both in the log" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "the second switch is changed only by whoever may change the organization’s settings" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "reads its own organization’s switches alone" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "writes (optional) by the read’s flags: none with both names required" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "says a refused name under its field, with the focus there, the dialog staying" ·
  [test](../../client/src/settings/organization-page.test.tsx) "shows A second person checks each shipment only while Ship needs a pick list is on, and saves it" ·
  [test](../../client/src/settings/organization-page.test.tsx) "turns A second person checks each shipment off with Ship needs a pick list, hiding it" ·
  [test](../../client/e2e/pick-list.spec.ts) "with Ship needs a pick list on, an empty Picked by is refused at its field and the dialog stays, and typed it ships" ·
  [test](../../client/e2e/pick-list.spec.ts) "with a second person’s check on too, the same name twice is refused at Checked by, and a second name ships" ·
  [Help](../../client/src/help/guides/en/orders.md#the-names-signed-on-the-list-signed) · [Help](../../client/src/help/guides/en/organization.md#shipping-shipping) ·
  MC-621 · MC-623
- **The names are corrected in Edit shipment details,** for a shipment
  that followed a list, by whoever may ship, beside its carrier and
  tracking number; a voided one stays as it was. A correction that
  touches a name holds the rule again by the switches as they are now:
  a required name cannot be emptied, and with both on the two cannot be
  made the same; a shipment made before a switch was turned on stays as
  it is until its names are corrected. Its log entry holds each name
  changed, from and to, so the first one entered outlives it.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--the-names-signed-on-the-list-and-a-check-by-a-second-person-r16-s32a-s33a) ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "corrects one name in Edit shipment details, its entry holding the name before and after, the first entry kept" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "refuses a required name emptied at a correction, and the two made the same while a second person checks, leaving a shipment from before the switches as it is" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "refuses a correction to a role that may not edit shipment details" ·
  [test](../../client/src/orders/edit-shipment-dialog.test.tsx) "offers no names for a shipment that followed no list, and sends none" ·
  [test](../../client/src/orders/edit-shipment-dialog.test.tsx) "corrects a name on a shipment that followed a list, and says a refusal under its field" ·
  [test](../../client/src/orders/edit-shipment-dialog.test.tsx) "writes (optional) beside a name the organization lets be empty" ·
  [test](../../client/e2e/pick-list.spec.ts) "names typed at Ship read on the Shipments tab, and a name changed in Edit shipment details reads changed there" ·
  [Help](../../client/src/help/guides/en/orders.md#the-names-signed-on-the-list-signed) ·
  MC-623

## Voiding a shipment

- **Voiding a shipment recorded too early puts each lot back where it
  left and takes its quantities off the lines.** Nothing is deleted: the
  shipment stays on the order struck through, with who voided it, when and
  why, and the ledger shows the shipment and its reversal. A reason is
  required. The order can then ship again.
  [ADR-041](../adr/0041-shipping.md#amendment-v03--voiding-a-shipment-recorded-too-early) ·
  [test](../../server/test/shipments.e2e-spec.ts) "puts every lot back where it left and reopens the lines" ·
  [test](../../server/test/shipments.e2e-spec.ts) "still lists what the voided shipment carried, once" ·
  [test](../../server/test/shipments.e2e-spec.ts) "requires a reason" ·
  [test](../../server/test/shipments.e2e-spec.ts) "lets the order ship again" ·
  [test](../../client/src/orders/void-shipment-dialog.test.tsx) "sends the reason to the void route and reports back" ·
  MC-610 ·
  MC-R105
- **A shipment is voided once, and a voided shipment no longer counts:**
  not as shipped for a return, and not in its lots' trace.
  [ADR-041](../adr/0041-shipping.md#amendment-v03--voiding-a-shipment-recorded-too-early) ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses to void the same shipment twice" ·
  [test](../../server/test/shipments.e2e-spec.ts) "no longer counts as shipped for returns" ·
  [test](../../server/test/shipments.e2e-spec.ts) "drops the customer from the lot trace"
- **A void is refused once any of what the shipment carried has come
  back,** of a lot or of an untracked item: the goods did leave, and
  voiding would leave the order saying more came back than went out.
  [ADR-041](../adr/0041-shipping.md#amendment-v03--voiding-a-shipment-recorded-too-early) ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses once a lot from it has been returned, and moves nothing" ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses once an untracked item from it has been returned"
- **A void is refused while an invoice stands on the shipment,** a draft
  or an issued one: delete the draft, or void the invoice, first. The
  shipment's card then offers no Void and says why, to a person who may
  void, in the refusal's words: "This shipment has a draft invoice.
  Delete it first to void the shipment." or "This shipment is billed on
  {number}. Void the invoice first to void the shipment."; a voided
  shipment says nothing.
  [ADR-046](../adr/0046-invoicing.md#decision--void-shipment-is-refused-while-an-invoice-stands-not-while-the-order-is-closed) ·
  [test](../../server/test/invoices.e2e-spec.ts) "is refused while an issued invoice stands, and allowed once it is voided" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "says a draft invoice is deleted first, to a person who may void" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "says an issued invoice is voided first, naming it" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "offers Void and says nothing with no invoice standing" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "says nothing to a person who may not void" ·
  MC-4732
- **Voiding a shipment of a closed order reopens it,** since it was closed
  on the understanding that the goods had left. A draft or a cancelled
  order has no shipments to void.
  [ADR-046](../adr/0046-invoicing.md#decision--void-shipment-is-refused-while-an-invoice-stands-not-while-the-order-is-closed) ·
  [test](../../server/test/shipments.e2e-spec.ts) "reopens a closed order" ·
  [test](../../client/src/orders/void-shipment-dialog.test.tsx) "warns that voiding reopens a closed order" ·
  partly tested
- **A sale a store reported from a consignment record is voided the
  same way,** its draft invoice deleted first, as for any sale, and its
  goods back at the store's place, the one place a void may put them
  that stands for a holder; the record's Sold falls, and a record the
  report had closed reads On consignment again. Every other void goes
  back to its own shelf. What Report sold makes is
  [Lent and borrowed's](loans.md#a-consignment-record-reported-sold).
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--a-wrong-report-is-undone-by-voiding-its-shipment-r5) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "makes the ADR’s example to the cent: 8 handed over, 6 reported sold at 5.50, a confirmed sale shipped whole from the store’s place; the void puts the 6 back at their cost; the rest taken back closes the record (R1, R4, R5)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "closes the record when the report takes all that is still with the store, and its void, refused while an invoice stands, opens it again, On consignment (R4, R5)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "keeps every other way out of the store’s place refused once a sale is reported: Ship, Ship’s preview, Ship out, a sample and a Move; a void of any other shipment goes back to its own shelf (R4)"
- **A sale reported from a record was never sent,** so its shipment has
  no carrier, tracking number or packing slip: Edit shipment details and
  the packing slip, its read and its PDF, are refused, "This sale was
  reported from a consignment record. Nothing was sent, so it has no
  carrier, tracking number or packing slip.", a lent record's naming the
  lent record. The shipment's read says it is one, and its card reads
  "Sold at the store, nothing sent" where the carrier would stand,
  "Sold by the holder, nothing sent" where a loan's holder bought it,
  voided or not. Void shipment, Take a return and the draft invoice are
  as for any shipment; an ordinary shipment is unchanged.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--report-sold-makes-a-sale-its-shipment-and-a-draft-invoice-cq2a-cq3a-ce1-ce4-ce10-ce11) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "refuses Edit shipment details and the packing slip, its read and its PDF, for a reported sale’s shipment, saying nothing was sent, voided too; its read says it is one; an ordinary sale’s shipment is unchanged (CS30a)" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "reads a reported sale’s shipment as sold at the store, nothing sent, with no carrier, no Edit shipment details and no packing slip" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "reads a voided reported sale’s shipment the same, struck through" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "reads a sale a loan’s holder bought as sold by the holder, nothing sent" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "keeps an ordinary shipment’s carrier, Edit shipment details and packing slip" ·
  MC-4729
- **A reported sale's void also cancels the sale,** in the same save and
  by the order's own rule, since the store's report is undone: nothing
  on it waits to ship, it holds no stock, and its number stays used.
  Its History says so in a row of its own, Status Cancelled, naming the
  record and the shipment voided, never the reason; written after the
  void's row, it stands just above it. Every other void leaves its order
  confirmed, to ship again.
  Reported again, the record makes a new sale with a new number. The
  dialog says so, in place of "the order can ship again": "Voiding
  undoes it on {record}: Sold goes down, the goods count as still with
  {store}, and this sale is cancelled. No goods move."; its hint under
  Why names a wrong report's causes, the store or the holder counting
  wrong, a report typed twice or on the wrong record. A closed
  one is cancelled too, never reopened, so its dialog says nothing of
  reopening. Once cancelled, its summary's Still to ship and its lines'
  Outstanding read —, since it will never ship; any other cancelled
  order still reads what its lines left, as before.
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--a-wrong-report-is-undone-by-voiding-its-shipment-r5) ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "cancels a reported sale’s order when its shipment is voided, by the order’s own rule, its number kept: nothing waits to ship, so Free, Home’s orders to ship and Reorder read as before the report; the order’s History says so in its own row, naming the record, with the void’s actor, IP and user agent and never its reason; reported again, a new sale with a new number, the voided one not said (CS12a)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "leaves any other sale’s order confirmed when its shipment is voided, to ship again, with no row of its own (CS12a)" ·
  [test](../../server/test/consignment-report-sold.e2e-spec.ts) "writes a reported sale’s void, then its cancel, one after the other: each of 20 orders’ History reads the void, then the cancel above it, naming the shipment voided and never the reason (CS15a)" ·
  [test](../../client/e2e/consignment.spec.ts) "a reported sale’s page, its shipment: no Void while its invoice stands; with the draft deleted, Void asks why, and the goods are with the store again, Sold back down, the sale cancelled and Free as before the report (row 14)" ·
  [test](../../client/src/orders/void-shipment-dialog.test.tsx) "warns that a reported sale is undone on the record and cancelled, no goods moving, with a wrong report’s causes under Why, and never that the order can ship again" ·
  [test](../../client/src/orders/void-shipment-dialog.test.tsx) "warns that an ordinary shipment's order can ship again" ·
  [test](../../client/src/orders/void-shipment-dialog.test.tsx) "says nothing of reopening on a closed reported sale, only that it is cancelled" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "shows nothing still to ship on a reported sale its void cancelled" ·
  [test](../../client/src/orders/shipments-list.test.tsx) "words Void's warning for a sale a store's report made, naming the store and the record" ·
  MC-4719 ·
  MC-4720
- **A sale a store reported names its consignment record** on its page,
  "reported sold from consignment record CSG-000003", a link back to
  it; one a loan's partner bought names its lent record, "reported sold
  from lent record LN-000004". Shipped whole by the report, it asks no
  pick list. Its void's warning names the record and, for a loan, the
  partner where a store's says "the store".
  [ADR-099, amended](../adr/0099-goods-with-another-party.md#decision--report-sold-makes-a-sale-its-shipment-and-a-draft-invoice-cq2a-cq3a-ce1-ce4-ce10-ce11) ·
  [test](../../server/test/consignment-reads.e2e-spec.ts) "names the record a sale was reported from on the sale’s read, and the lookup says a record’s kind (R9)" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "names the consignment record a sale was reported from, a link to it" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "names the lent record a sale a loan’s partner bought was reported from" ·
  [test](../../client/src/orders/void-shipment-dialog.test.tsx) "warns of a sale a loan’s partner bought in its own words, naming the partner, never “the store” (CQ6a)" ·
  MC-4711 · MC-4724
- **Another organization's shipment is not found.**
  [ADR-003](../adr/0003-multi-tenancy.md#decision) ·
  [test](../../server/test/shipments.e2e-spec.ts) "does not find another organization shipment"

## Taking a return

What comes back from before lot tracking began, and the cost a return
comes back at, are in [Stock's rules](stock.md#taking-stock). A return
against a return authorization is held to what it authorized, which is
that area's.

- **A return is taken against a sale that shipped,** a confirmed one or
  a closed one, since most arrive after the order is done. A purchase
  takes none: goods go back to a supplier on a supplier return
  ([Supplier returns'](supplier-returns.md)). A draft or a cancelled
  order has shipped nothing to return, said by its status, on the return
  and on the read of what can come back alike.
  [ADR-043](../adr/0043-customer-returns.md#decision--a-return-is-a-document-against-a-sales-order) ·
  [test](../../server/test/returns.e2e-spec.ts) "refuses a return against a purchase" ·
  [test](../../server/test/returns.e2e-spec.ts) "accepts a return against a fulfilled order" ·
  [test](../../server/test/returns.e2e-spec.ts) "refuses a return on a draft and on a cancelled sale, saying the status, and moves nothing" ·
  [Help](../../client/src/help/guides/en/returns.md#receive-the-goods-receive) ·
  MC-612
- **Only what shipped on this order comes back, lot by lot:** never a lot
  that did not leave on it, and never more of a lot or of an untracked
  item than shipped, counting earlier returns. A line sent twice is
  refused, and nothing is received.
  [ADR-043](../adr/0043-customer-returns.md#decision--only-what-went-can-come-back) ·
  [test](../../server/test/returns.e2e-spec.ts) "refuses a lot that never shipped on this order" ·
  [test](../../server/test/returns.e2e-spec.ts) "refuses more of a lot than shipped, counting earlier returns" ·
  [test](../../server/test/returns.e2e-spec.ts) "refuses more untracked stock than shipped" ·
  [test](../../server/test/returns.e2e-spec.ts) "refuses a line sent twice, and receives nothing" ·
  [test](../../server/test/returns.e2e-spec.ts) "offers only the lots that shipped on this order" ·
  MC-612
- **A tracked line comes back by lot and an untracked one by quantity,**
  summed in SQL; asking for the other way is refused, saying which.
  [ADR-043](../adr/0043-customer-returns.md#decision--tracked-lines-by-lot-summed-in-sql) ·
  [test](../../server/test/returns.e2e-spec.ts) "asks for lots on a tracked line, and a quantity on an untracked one" ·
  [test](../../client/src/orders/return-order-dialog.test.tsx) "sends lots for tracked lines and a quantity for the rest"
- **Shipped is never reduced: a return raises Returned beside it,** so
  the history a recall reads stays true, and each lot shows how much of
  it has come back.
  [ADR-043](../adr/0043-customer-returns.md#decision--shipped-is-never-reduced) ·
  [test](../../server/test/returns.e2e-spec.ts) "shows what has come back of each lot after a return" ·
  MC-612
- **Returned goods are received into the place the person chooses,**
  usually one marked not available, so nobody ships them before looking;
  nothing is restocked until it is moved. Another organization's place is
  refused, saying to choose one from the list, and nothing is received.
  [ADR-043](../adr/0043-customer-returns.md#decision--receive-then-decide) ·
  [test](../../server/test/returns.e2e-spec.ts) "takes back shipped lots and untracked stock, into an unavailable bin" ·
  [test](../../server/test/returns.e2e-spec.ts) "refuses a location from another organization, saying to choose one from the list, and receives nothing" ·
  [Help](../../client/src/help/guides/en/returns.md#receive-the-goods-receive)
- **A sale's page counts the returns nobody has settled:** goods received
  with no RMA, and each line's share of them, until a return
  authorization is linked.
  [ADR-047](../adr/0047-return-authorizations-and-credit-notes-for-what-comes-back.md) ·
  [test](../../server/test/credit-notes.e2e-spec.ts) "sums what was invoiced and credited, and what is still to invoice" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "still receives a return that names no RMA" ·
  MC-1514
- **Another organization's order has no returns,** and a Viewer is refused
  the route and the read of what can come back, which are receiving; the
  list of what came back is seeing the order.
  [ADR-043](../adr/0043-customer-returns.md#decision--ordersreceive) ·
  [test](../../server/test/returns.e2e-spec.ts) "does not find another organization order" ·
  [test](../../server/test/returns.e2e-spec.ts) "refuses a Viewer the return and the read of what can come back"
- **Take a return chooses the sale's one open authorization that expects
  goods by itself;** with several it chooses none, and the person picks
  one or No authorization before saving. No authorization while one is
  open says, in one amber line, that the return earns no credit until it
  is linked, and is never refused: a return with no authorization is
  still taken (ADR-047). The Warehouse template sees authorizations, so
  whoever takes a return can choose one; a role already made is not
  changed.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--returns-in-the-menu-holds-both-and-671-whole-r10-6a) ·
  [test](../../client/src/orders/return-order-dialog.test.tsx) "chooses the one open authorization that expects goods by itself, and sends it" ·
  [test](../../client/src/orders/return-order-dialog.test.tsx) "chooses none among several, holds the save until one is chosen, and saves No authorization after one amber line" ·
  [test](../../server/src/core/authorization/permissions.spec.ts) "lets the Warehouse template see return authorizations, so Take a return can offer one (#671’s 8)" ·
  [test](../../client/e2e/returns.spec.ts) "row 15: Take a return from a sale’s Returns tab opens with its one open authorization chosen; Cancel, the tab" ·
  [Help](../../client/src/help/guides/en/returns.md#receive-the-goods-receive) ·
  MC-4410
- **A sale's Returns tab holds Authorized and Came back under one count:**
  each authorization with its status and its goods expected, back and
  still to come, summed by the server where its lines share a unit; then
  what came back. Authorizations, cancelled ones too, are listed and
  counted only for whoever may see them. With neither, it says so and
  offers Authorize a return and Take a return to whoever may.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--returns-in-the-menu-holds-both-and-671-whole-r10-6a) ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "counts a sale’s RMAs beside its returns, for whoever may see them" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "sums its goods expected, back and still to come, and says when all are back" ·
  [test](../../server/test/return-authorizations.e2e-spec.ts) "sends no sum where its lines count in different units, nor where nothing comes back" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "holds Authorized and Came back under one count, each authorization with its goods and a link to its page" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "says nothing was authorized and nothing came back, offering Authorize a return and Take a return to whoever may" ·
  [Help](../../client/src/help/guides/en/returns.md#on-the-sale-on-the-sale) ·
  MC-4410 · MC-R108
- **An authorization's page offers Take a return…** while goods are still
  to come, the sale's dialog with that authorization chosen, for whoever
  may receive; whoever may not is told the goods come back through the
  order. After the box that brings the last of an authorization's goods
  back, the message says so, with the way to it.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--returns-in-the-menu-holds-both-and-671-whole-r10-6a) ·
  [test](../../client/src/rmas/rma-detail-page.test.tsx) "says its goods expected, back and still to come, and opens Take a return… with it chosen" ·
  [test](../../client/src/orders/return-order-dialog.test.tsx) "starts on the authorization it was opened from, and after the last box says everything is back, with Open" ·
  [test](../../client/e2e/returns.spec.ts) "row 16: Take a return… on an authorization’s page opens the order’s dialog with it chosen; Cancel, its page" ·
  MC-4410

## Sending goods back to a supplier

A supplier return, from raising one through Ship back and its undo to the
supplier's answer, and what a purchase and its Returns tab show of it,
follow [Supplier returns'](supplier-returns.md) rules, each with its ADR,
its test and its manual check.

## The packing slip, the purchase order and the supplier return

- **A purchase prints as a purchase order and a sale as a pro forma
  invoice.** The purchase order has the order's number, its date, the day
  it is wanted by, the supplier's reference, From, To and Deliver to; a
  line not yet priced prints blank and the total counts the priced lines,
  one per currency. A sale asked for a purchase order is refused, saying
  its document is its pro forma.
  [ADR-071](../adr/0071-documents-as-pdf-drawn-on-the-server.md#decision--six-documents) ·
  [test](../../server/test/documents.e2e-spec.ts) "draws one with a line not yet priced, to print or download" ·
  [test](../../server/test/documents.e2e-spec.ts) "refuses a sale, whose document is its pro forma" ·
  MC-2509 ·
  MC-2510
- **A shipment has a packing slip, drawn from the shipment as it stands:**
  what it carried by lot, the order's number and the partner's reference,
  the customer, the site it left (never the shelf), dated and named by the
  organization's day, with one signing block whose labels read in each
  language. Another organization's shipment is not printed. A carrier or
  a tracking number of up to 100 characters, the most Edit shipment
  details takes, wraps inside its own block, and the row's blocks keep
  their widths on the paper (#785).
  [ADR-071](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-october-2026--where-goods-go-and-what-every-page-says) ·
  [test](../../server/test/shipments.e2e-spec.ts) "draws the packing slip as a PDF, to download (ADR-071)" ·
  [test](../../server/test/shipments.e2e-spec.ts) "dates and names the packing slip by the organization's day" ·
  [test](../../server/test/shipments.e2e-spec.ts) "returns everything a packing slip prints" ·
  [test](../../server/test/shipments.e2e-spec.ts) "prints the site the goods left from, never the shelf" ·
  [test](../../server/test/shipments.e2e-spec.ts) "prints one signing block, its labels in each language" ·
  [test](../../server/test/shipments.e2e-spec.ts) "does not print another organization shipment" ·
  [test](../../server/src/modules/orders/packing-slip-document.spec.ts) "keeps a tracking number and a carrier of 100 characters on the paper (#785)" ·
  [test](../../server/src/modules/orders/packing-slip-document.spec.ts) "keeps them on the paper in two languages too (#785)" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "links each shipment to its packing slip, to print and to download, saying the app’s language" ·
  MC-R106 ·
  MC-R111
- **A supplier return prints a paper to travel with the goods:** its
  number and the day it was raised, the supplier's return number, the
  purchase and the supplier's reference for it; From, the organization
  at the site the goods leave from, the one site above every shelf its
  ship back left from, else the organization's one site, else its
  registered address; To, the supplier at its address; a row for each
  lot, or for an item without lots, with the item's names and its code,
  the lot, the supplier's lot, the expiry, the quantity with its unit,
  the reason and the answer wanted; the carrier and tracking number once
  given; the note; and Collected by, a signing block of a name in print,
  the name typed at Ship back already on its line, a signature and a
  date. With no supplier's return number, a line says none was given. No price and no amount, so whoever may see the return may print
  it, with `orders.view`, from the return's page, never from inside Ship
  back, since it prints what is saved. It prints while open, with no
  carrier yet, its ship back undone or not, From no site an undone ship
  back left from; cancelled it prints CANCELLED, with no signing block. It is in
  the supplier's document languages as the purchase order is, an item
  missing a required name refused as there, and a carrier or tracking
  number of up to 100 characters stays on the paper (#785).
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--a-paper-to-travel-with-the-goods-r7-14a) ·
  [test](../../server/test/documents.e2e-spec.ts) "draws one for whoever may see the return, prices or not, and another organization’s not at all" ·
  [test](../../server/test/documents.e2e-spec.ts) "prints each field and no price, while open, once shipped back from its site, and as open again after an undo, from no site it left before" ·
  [test](../../server/test/documents.e2e-spec.ts) "prints in the supplier’s two languages, its items named in each, and refuses one a required name is missing for" ·
  [test](../../server/src/modules/supplier-returns/supplier-return-document.spec.ts) "keeps a tracking number and a carrier of 100 characters on the paper (#785)" ·
  [test](../../server/src/modules/supplier-returns/supplier-return-document.spec.ts) "keeps them on the paper in two languages too (#785)" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4405
- **The packing slip's languages are fixed as the box leaves:** the
  partner's pair, else the organization's, so a slip printed again says
  what the first said.
  [ADR-054](../adr/0054-languages.md) ·
  [test](../../server/test/languages.e2e-spec.ts) "prints a packing slip in the partner pair, else the organization pair, fixed as the box leaves"
- **In two languages, a label prints in each and its value once, and
  every date reads YYYY-MM-DD,** on the packing slip, the purchase order,
  the return authorization, the supplier return, Goods on loan and
  Borrowed goods: "Shipped / 发货日期 2026-11-30", "Carrier
  / 承运商: UPS", "Raised by / 经办人" and the name once, the lots'
  Expires as "2028-07-17". A colon stays only where the first language's
  phrase has one, the first language's way, "承运商 / Carrier：UPS" with
  Chinese first, and a tracking number too long for its line moves to the
  next whole. In one language each prints as before.
  [ADR-054, amended](../adr/0054-languages.md#amendment-december-2026--a-value-printed-once-on-a-document-in-two-languages-747-adr-097) ·
  [test](../../server/src/core/documents/two-languages.spec.ts) "prints each value of the ten once, its dates as YYYY-MM-DD" ·
  [test](../../server/src/core/documents/two-languages.spec.ts) "keeps a colon once where the phrase has one, the first language’s way, and none where it has none" ·
  [test](../../server/src/core/documents/two-languages.spec.ts) "prints a sentence as a label and its values, Credits and Voids staying with the label" ·
  [test](../../server/src/core/documents/two-languages.spec.ts) "says the shared parts once: the tax number, a tax, the total and the page, Page once in French and English" ·
  [test](../../server/src/core/documents/two-languages.spec.ts) "draws the label quieter than its value, and keeps a value whole but what was typed" ·
  [test](../../server/src/core/documents/two-languages.spec.ts) "prints each of the ten as before, in English and in Chinese" ·
  MC-R124

## Orders' list

- **The list opens on what is still to do, and the rest is a choice.**
  Open is a draft and a confirmed order not yet received or shipped in
  full; Fulfilled is an order closed and one confirmed and received or
  shipped in full, though nobody pressed Close order; Cancelled, Draft
  and Confirmed are each that status alone, and All holds everything. An
  empty list names the filters it is on and offers to show every order.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--what-may-drop-and-when-r13-d4a) ·
  [test](../../server/test/orders.e2e-spec.ts) "hides received and cancelled orders by default" ·
  [test](../../server/test/orders.e2e-spec.ts) "returns the archive when asked" ·
  [test](../../server/test/orders.e2e-spec.ts) "lists an order received or shipped in full under Fulfilled, not Open" ·
  [test](../../client/src/orders/orders-page.test.tsx) "names the filters an empty list has on, and shows all orders from there" ·
  [Help](../../client/src/help/guides/en/orders.md#words-youll-meet-words) ·
  MC-1525 ·
  MC-1527
- **Still to ship and Still to receive are confirmed orders with a line
  not closed short whose quantity is above what has come; Late is those
  expected before the organization's today,** and an order with no
  expected date is never late. Home counts them by the same rule, so a
  card, its rows and the page it opens agree.
  [ADR-058](../adr/0058-home.md#decision--the-lists-open-where-home-points) ·
  [ADR-091](../adr/0091-home-redesigned.md#decision--the-lists-keep-what-a-tile-chose-in-the-address) ·
  [test](../../server/test/home.e2e-spec.ts) "counts only orders with something still to ship or to come" ·
  [test](../../server/test/home.e2e-spec.ts) "counts confirmed purchases to receive as their list does, the overdue late" ·
  [test](../../client/src/orders/orders-page.test.tsx) "lists what is still to ship when the address asks, until cleared" ·
  [test](../../client/src/orders/orders-page.test.tsx) "lists the late when the address asks, soonest first, until cleared" ·
  [test](../../client/src/orders/orders-page.test.tsx) "says nothing of late where the list is not of what is outstanding" ·
  [Help](../../client/src/help/guides/en/orders.md#what-a-link-chose-chips) ·
  MC-405
- **The list narrows by partner, direction, how much has come and a
  range of expected days, and each choice is in the address,** so a link
  or Back restores it. How much has come matches confirmed orders alone;
  a status that is not confirmed matches none.
  [ADR-057](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md#decision--a-date-range-on-the-lists-that-have-a-date-people-ask-by) ·
  [test](../../server/test/orders.e2e-spec.ts) "filters the list by it, confirmed orders alone" ·
  [test](../../server/test/date-range.e2e-spec.ts) "narrows orders to an expected-date range, both days included" ·
  [test](../../client/src/orders/orders-page.test.tsx) "filters by how much has come, in the address" ·
  [test](../../client/e2e/orders.spec.ts) "Orders, Receiving › Partly received: the list narrows to orders partly received; ?fulfillment=part; Back leaves Orders" ·
  partly tested ·
  MC-409
- **The list is newest first, oldest first when asked, or sorted by
  expected date with the orders that have none last,** and pages by a
  cursor, so an order made while reading never repeats or hides a row.
  [ADR-057](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md#amendment-november-2026--oldest-first-with-no-sort-adr-091) ·
  [test](../../server/test/orders.e2e-spec.ts) "pages without repeating or skipping a row" ·
  [test](../../server/test/sorting.e2e-spec.ts) "pages orders by expected date, ties by id, blanks last, either way" ·
  [test](../../server/test/sorting.e2e-spec.ts) "lists drafts oldest first with order=asc and no sort, newest first without" ·
  [test](../../client/src/orders/orders-page.test.tsx) "lists oldest first when the address asks with no sort, until its chip is removed" ·
  [test](../../client/src/orders/orders-page.test.tsx) "leaves oldest first for a sort chosen" ·
  [Help](../../client/src/help/guides/en/orders.md#what-a-link-chose-chips) ·
  MC-408
- **A search finds an order by its number, the partner's reference or its
  partner's name,** matching as every list's search does.
  [ADR-056](../adr/0056-search.md) ·
  [test](../../server/test/list-search.e2e-spec.ts) "finds orders by part of their reference or their partner, in any script" ·
  [test](../../server/test/lookup.e2e-spec.ts) "finds an order by its number when no partner matches, exactly or by a typo" ·
  MC-1557
- **Another organization's orders are never listed,** and a role that may
  see orders may read the list.
  [ADR-003](../adr/0003-multi-tenancy.md#decision) ·
  [test](../../server/test/orders.e2e-spec.ts) "does not show another organization orders" ·
  [test](../../server/test/orders.e2e-spec.ts) "is readable by a Viewer, which holds orders.view"
- **The export is the list as filtered, every page, as a CSV:** its
  headers in the reader's language, quantities and no money, since one
  order may hold two currencies. What left is in the Activity log.
  [ADR-057](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md#decision--csv-export-of-what-the-list-shows) ·
  [test](../../server/test/exports.e2e-spec.ts) "writes every matching order as a CSV a spreadsheet opens" ·
  [test](../../server/test/exports.e2e-spec.ts) "writes its headers in the language asked for" ·
  [test](../../server/test/exports.e2e-spec.ts) "keeps to the list's filters, and audits what left"

## What an order's page shows

- **A line names its item in the reader's language and keeps the SKU it
  was made with,** so an order printed last March still shows what was on
  the label.
  [ADR-023](../adr/0023-stock-lives-on-variants-and-quantity-is-a-ledger.md#decision--products-group-variants-carry-stock) ·
  [test](../../server/test/orders.e2e-spec.ts) "creates the order and its lines together, snapshotting the SKU" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "names the item beside its SKU"
- **A sale's invoices and credit notes are listed with it,** drafts
  included, only for a reader who may see invoices; a purchase and a
  sample list none. Its Shipments tab offers Create invoice for a
  shipment with no standing invoice, a voided one not counting, and none
  on a sample.
  [ADR-055](../adr/0055-the-look.md#decision--detail-pages-tabs-and-a-summary-beside-them) ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "offers an invoice for a shipment that has none" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "ignores a voided invoice" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "offers no invoice on a sample" ·
  partly tested ·
  MC-1516
- **Whoever may see the order may read its History,** each write under the
  order: made, changed, a line added, amended, removed, closed short,
  reopened or priced from its list, a receipt with its quantity, a
  shipment with the items and the place, a void, a return. A change that
  changes nothing writes nothing, and free text stays out.
  [ADR-018](../adr/0018-audit-log.md#decision--never-record-the-request-body) ·
  [test](../../server/test/orders.e2e-spec.ts) "files the receipt under the order" ·
  [test](../../server/test/orders.e2e-spec.ts) "records no audit row for an update that changed nothing" ·
  [test](../../server/test/audit-words.e2e-spec.ts) "lists what a shipment carried as each language lists, in History" ·
  partly tested ·
  MC-1524

## Who may do what

- **A permission brings what it cannot work without.** Receive and Ship
  bring `orders.view` and `locations.view`; Raise an order brings prices,
  partners and items; Edit brings prices and items. A role is refused
  without them, and every order route is guarded by a permission or is
  listed with its reason.
  [ADR-080](../adr/0080-job-roles.md#decision--one-place-decides) ·
  [test](../../server/test/roles.e2e-spec.ts) "refuses what stays the Owners’, a permission without its needs, and a name that cannot be used" ·
  [test](../../server/src/core/authorization/permissions.spec.ts) "gives every change and every act a need, a view needing nothing" ·
  [test](../../server/test/permission-coverage.e2e-spec.ts) "guards every route, or says why it is self-service" ·
  MC-3321
- **Seeing orders is `orders.view`, and their prices, totals and tax are
  `orders.view_prices`.** Without the second, an order reads with no
  price, line total or total, its purchase order and pro forma are
  refused, and the page shows none; the server sends none rather than the
  screen hiding it.
  [ADR-080](../adr/0080-job-roles.md#decision--prices-on-orders-a-permission-of-their-own) ·
  [test](../../server/test/roles.e2e-spec.ts) "reads an order without its prices, totals or tax, and refuses its priced documents" ·
  [test](../../server/test/roles.e2e-spec.ts) "sends whoever may not see prices exactly these fields, and no more" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "shows the items without their prices, totals or the purchase order" ·
  [Help](../../client/src/help/guides/en/orders.md#orders) ·
  MC-3305 ·
  MC-3318
- **Raising and duplicating an order is `orders.create`; changing it,
  confirming it, closing it, cancelling it and every line change is
  `orders.update`.** A Viewer is refused each, and its page offers none
  of them.
  [ADR-080](../adr/0080-job-roles.md#decision--the-built-in-three-stay-as-they-are) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a Viewer, which lacks orders.create" ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a Viewer, which lacks orders.update" ·
  [test](../../client/e2e/orders.spec.ts) "hides every write control from a viewer" ·
  [Help](../../client/src/help/guides/en/orders.md#raise-an-order-raise) ·
  MC-407
- **Receiving against a purchase, and taking a return, are
  `orders.receive`,** which is not `orders.update`: the person on the
  dock is not usually the one who raises orders.
  [ADR-043](../adr/0043-customer-returns.md#decision--ordersreceive) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a Viewer, which lacks orders.receive" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "can receive without being able to amend" ·
  partly tested ·
  MC-3321
- **Shipping, voiding a shipment, a shipment's details and a pick list are
  `orders.ship`,** its own permission, so the person packing boxes need
  not raise orders; reading a shipment and its packing slip needs only
  `orders.view`.
  [ADR-041](../adr/0041-shipping.md#decision--ordersship-is-its-own-permission) ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses a Viewer, who may not ship, and finds no other organization’s shipment" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "says, in Ship’s place, that the role does not include shipping, and whom to ask" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/orders.md#ship-a-sale-ship)
- **The menu's Returns shows to whoever may see either of its tabs:**
  From customers, the return authorizations, with
  `return_authorizations.view`, and To suppliers with `orders.view`. A
  tab the reader may not see is not drawn, and an address naming it
  opens the one they may.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--returns-in-the-menu-holds-both-and-671-whole-r10-6a) ·
  [test](../../client/src/layout/side-nav.test.tsx) "offers Returns to a buyer with orders.view alone, and to a holder of return_authorizations.view alone" ·
  [test](../../client/src/rmas/returns-page.test.tsx) "shows a buyer with orders.view alone To suppliers and no other tab, from an address naming From customers too" ·
  [test](../../client/src/rmas/returns-page.test.tsx) "shows a holder of return_authorizations.view alone From customers and no second tab, from an address naming To suppliers too" ·
  MC-4409
- **Seeing a supplier return is `orders.view`; raising, changing and
  cancelling one, and recording or removing the supplier's answer, are
  `orders.update`; Ship back, its undo, its shelves and its shipment
  details are `orders.ship`.** No permission of its own: every amount,
  a line's price and amount, the credit expected, a credit's amount,
  what was expected of it, a difference and why it differs, needs
  `orders.view_prices`; the value that left stock and the credit
  expected less that cost are costs, and need `costs.view` as well
  (ADR-048); a place's name needs `locations.view`; and the server
  sends none of them without. How a credit came, its reference and its
  date reach every reader. The
  credit expected's preview needs `orders.update` and
  `orders.view_prices`. The Activity log, which keeps a typed price and
  a credit's amount, is read only with `orders.view_prices` (ADR-080). A
  Viewer reads one and is refused each write. The three permissions say
  so in their words: See purchase and sales orders, and returns to
  suppliers; Edit, confirm or cancel an order, and manage returns to
  suppliers; Ship stock against a sales order, and ship goods back to a
  supplier. Your access says it as manage returns to suppliers and ship
  goods back to a supplier, in Français and 中文 too.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--no-new-permission-8a) ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "lets a Viewer read and refuses each write" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "refuses a Viewer each ship back write and the shelves, and finds no other organization’s return or place" ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "sends no price without orders.view_prices, and no place’s name without locations.view" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "sends a reader without orders.view_prices no amount, expected figure or difference, the reference and date kept" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "sends the value that left and the difference, costs both, only to a reader who may see costs as well as prices" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "keeps the Activity log, which holds a typed price and a credit’s amount, from every reader without orders.view_prices" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "refuses a Viewer the answer and its removal, and finds no other organization’s return" ·
  [test](../../server/test/roles.e2e-spec.ts) "sends whoever may not see prices exactly these fields, and no more" ·
  [test](../../server/test/roles.e2e-spec.ts) "refuses what stays the Owners’, a permission without its needs, and a name that cannot be used" ·
  [test](../../server/test/roles.e2e-spec.ts) "changes a made role, logging what moved, and refuses a save made after someone else’s, naming them" ·
  [test](../../client/src/account/access-phrases.test.ts) "says what a Viewer may see, area by area" ·
  [test](../../client/src/account/access-phrases.test.ts) "says the verbs done to one thing once, and only those held, each phrase apart" ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier) ·
  MC-4401 ·
  MC-4403 ·
  MC-4413
- **The built-in roles:** an Owner and an Admin hold every order
  permission, a Viewer holds `orders.view` and `orders.view_prices`; the
  Warehouse template holds view, receive and ship, Sales holds view,
  prices, create and update, and Finance holds view and prices.
  [ADR-080](../adr/0080-job-roles.md#decision--prices-on-orders-a-permission-of-their-own) ·
  [test](../../server/test/roles.e2e-spec.ts) "reads an order without its prices, totals or tax, and refuses its priced documents" ·
  partly tested ·
  MC-3302
- **Another organization's order, line, shipment, return or supplier
  return is never found,** whatever the route.
  [ADR-003](../adr/0003-multi-tenancy.md#decision) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses an order in another organization" ·
  [test](../../server/test/orders.e2e-spec.ts) "does not duplicate another organization order" ·
  [test](../../server/test/shipments.e2e-spec.ts) "does not find another organization order" ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "finds no other organization’s return"
