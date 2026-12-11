# Supplier returns

What the app allows, refuses and works out for goods that go back to a
supplier: a return raised from a purchase or with none, shipped back,
undone, and the supplier's answer recorded, as the code does it today.
Each rule links the ADR that decided it, the test that proves it, the
Help section where a person meets it, and the manual check that walks it
by hand. Why a rule is so is in its ADR; how to do a task is in the
[Help guide](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier).
How this file is kept is in the [README](README.md).

A supplier return is raised before anything moves: nothing in stock, its
value or any count changes until it is shipped back. A return has four
statuses, and says in words what it waits for, the same words on its
page, its list and export, the purchase's tab, the lookup and every
refusal:

| Status | It reads | Means |
| --- | --- | --- |
| `open` | To ship back | Raised, editable, holding no stock. |
| `sent` | Waiting for the supplier | Shipped back, its answer not yet recorded. |
| `closed` | Closed | Every line has its answer, or Ship back closed it on Nothing. |
| `cancelled` | Cancelled | Cancelled while open; its quantities are free again. |

A customer's return, the authorization it is taken against and the
credit note for it are [Return authorizations'](return-authorizations.md),
and the Returns page holds both areas' lists. The two-language rule every
document follows, a label in each language and a value once, is
[Orders'](orders.md#the-packing-slip-the-purchase-order-and-the-supplier-return).

## Raising a return

- **A supplier return is raised from a purchase that received something,**
  a confirmed one or a closed one, since most faults are found after an
  order is done; a sale, a draft and a cancelled purchase are refused,
  each saying which. It takes the next number of its own series, SR- and
  six digits by default, set on Organization → Documents as any
  document's, its row after Return authorizations; dated the day it is
  raised, and a refused one gives its number back. It reads Open.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--a-supplier-return-is-a-document-of-its-own-raised-before-anything-moves-r1-1a) ·
  [ADR-073, amended](../adr/0073-each-organizations-document-numbering.md#amendment-december-2026--a-series-for-supplier-returns-adr-098) ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "raises one on a confirmed purchase, numbered, priced as bought, and moves nothing" ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "raises one on a closed purchase" ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "refuses a sale, a draft and a cancelled order, saying which" ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "takes the number in the save and gives it back when refused" ·
  [test](../../client/src/settings/numbering-section.test.tsx) "numbers supplier returns in a row of their own beside return authorizations, refusing a prefix another series prints" ·
  [test](../../client/e2e/lots-at-receipt.spec.ts) "Organization › Documents, Supplier returns: its row after SR-000001; change the prefix and Save: the next return takes it (ADR-098, R8)" ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier) ·
  MC-4401 ·
  MC-4411
- **A return with no purchase names its supplier** and is held to what is
  on hand, of an item at every place or of each lot, usable or not; its
  price is typed, with its currency, or left empty. Another
  organization's supplier, item or lot is refused as not found. Raised
  with no supplier, the dialog says so under Supplier, the field marked,
  and sends nothing; each field's words go once it changes.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--a-return-with-no-purchase-2b-12a) ·
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--the-form-checks-itself-through-one-shared-hook-q5a-d5a) ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "names the supplier, takes a typed price, and is held to what is on hand" ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "refuses another organization’s supplier, item or lot as a 400" ·
  [test](../../client/src/supplier-returns/no-purchase-return-dialog.test.tsx) "marks a missing supplier on the picker, its words read with it, gone once one is chosen" ·
  [test](../../client/src/supplier-returns/no-purchase-return-dialog.test.tsx) "takes a field’s words away once it changes, the others staying" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "Return to supplier, no purchase order › Open Supplier: the receipt’s supplier first, then Suppliers, then Other partners; a missing supplier said and the field marked; Cancel" ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier) ·
  MC-4401 · MC-4505
- **A return goes against one source: a purchase, or a supplier named
  with no purchase, never both and never neither.** Sending both is
  refused, saying to send the purchase or the supplier; sending neither
  is refused too, and nothing is saved.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--a-return-with-no-purchase-2b-12a) ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "names the supplier, takes a typed price, and is held to what is on hand" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier)
- **Each line says why, from a fixed six,** Damaged, Wrong item, Too many
  delivered, Expired or quality, Recalled by the supplier and Other, and
  what is asked, Credit, Replace or Nothing, neither chosen on a new line
  and each refused at its field until it is, since the reason prints on
  the supplier's paper and the answer decides whether the purchase
  expects a replacement; a line whose reason is Other needs the return's
  note.
  [test](../../client/src/supplier-returns/return-to-supplier-dialog.test.tsx) "starts a line with no reason and no answer chosen, and refuses each at its field, sending nothing" · A tracked item names its lots and an item
  without lots its quantity, a line's quantity its lots' sum, worked out
  on the server.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--a-supplier-return-is-a-document-of-its-own-raised-before-anything-moves-r1-1a) ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "refuses more than can still go, a lot it did not receive, an item twice, a lot twice, and more of a lot than came" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier)
- **A line from a purchase keeps the price it was bought at,** the credit
  expected's, never the cost it leaves at; a price sent for it is
  refused.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--the-cost-what-leaves-at-its-pools-cost-and-the-undo-brings-back-what-left-r4-a1-a2) ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "raises one on a confirmed purchase, numbered, priced as bought, and moves nothing" ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "refuses more than can still go, a lot it did not receive, an item twice, a lot twice, and more of a lot than came" ·
  partly tested
- **Only what came can go back:** never more of a line than it received
  less what returns not cancelled already hold, shipped back or not; and
  a tracked line names lots that purchase received, never more of a lot
  than came on it less what returns hold of it. An item is on a return
  once, and a lot on its line once. Each refusal says how much may still go back, and nothing is
  saved.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--only-what-came-can-go-back-r2) ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "refuses more than can still go, a lot it did not receive, an item twice, a lot twice, and more of a lot than came" ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "says what may still go back, by lot and place, and counts a return already raised, of each lot too" ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier) ·
  [Help](../../client/src/help/guides/en/returns.md#if-something-is-refused-refused) ·
  MC-4401
- **What may still go back is one read of the server's,** for a
  purchase: each line it received, with what returns not cancelled
  already hold and what can still go, and for a tracked line the lots
  that purchase received, each with how much came on it, how much of it
  returns already hold and can still go, and how much is on hand, by
  place. A place's name comes only with `locations.view` and
  a price only with `orders.view_prices`; whoever may see orders reads it.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--only-what-came-can-go-back-r2) ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "says what may still go back, by lot and place, and counts a return already raised, of each lot too" ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "sends no price without orders.view_prices, and no place’s name without locations.view" ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "lets a Viewer read and refuses each write" ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier) ·
  MC-4401
- **Changing an open return replaces its lines,** held to the same limits
  with its own left out of what returns already hold; its supplier's
  return number may be added, changed or cleared.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--a-supplier-return-is-a-document-of-its-own-raised-before-anything-moves-r1-1a) ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "changes an open return, its lines held to the limits without its own" ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier)
- **A cancelled return holds nothing,** so its quantities may go back on
  another; a return is changed or cancelled only while it is open, but
  for its supplier's return number below.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--a-supplier-return-is-a-document-of-its-own-raised-before-anything-moves-r1-1a) ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "gives a cancelled return’s quantities back, and refuses changing it after" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier) ·
  MC-4401
- **The supplier's return number alone may be added or changed once
  shipped back,** waiting for the supplier or closed, by whoever may
  change orders, from Add or Change beside it on the return's page: it
  comes as often as not after the goods have left. Nothing else of the
  return changes then, and a cancelled one takes nothing.
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "takes the supplier’s return number alone once shipped back, waiting or closed, and nothing else; never once cancelled" ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "adds the supplier’s return number once shipped back, for whoever may change orders, and reads the return again" ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "offers no Add for the supplier’s return number to a role that may not change orders, nor while open" ·
  MC-4407

## The ways in, on the screen

- **Return to supplier… is offered five ways, to whoever may change
  orders:** under a purchase's More once it is confirmed or closed with
  something received, and on its Returns tab, which says to receive
  first while nothing has been, and to a role that may not raise one
  whom to ask; on a lot's page and in a Stock row's Actions,
  where a lot received on one purchase opens that purchase's dialog with
  the lot chosen, and any other stock the dialog with no purchase,
  offering first whoever its receipt names; and To suppliers' New
  supplier return, which asks for the purchase first, offering only those
  the server says something was received on, or No purchase order. A
  purchase nothing on which can still go says so, Raise return off.
  [test](../../server/test/supplier-returns.e2e-spec.ts) "lists, for New supplier return, only purchases confirmed or closed with something received" ·
  [test](../../client/src/supplier-returns/new-supplier-return-dialog.test.tsx) "offers the purchases the server says goods may go back from, asking for them by that rule" ·
  [test](../../client/src/supplier-returns/return-to-supplier-dialog.test.tsx) "says nothing can go back where nothing on the purchase can, and keeps Raise return off" ·
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--how-it-behaves) ·
  [test](../../client/e2e/supplier-returns.spec.ts) "a purchase’s More, then Return to supplier…: what was received and its lots, focus on the first quantity; Escape, focus on More (row 1)" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "offers Return to supplier… on its Returns tab, and before anything is received says to receive first" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "a lot’s page, Return to supplier…: its purchase’s dialog, the lot chosen; Cancel, back on the page (row 4)" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "a Stock row’s Actions, Return to supplier…: a lot received by hand opens the dialog with no purchase, its supplier first; Cancel, its row (row 4)" ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier) ·
  MC-4406
- **Raising says at its field what cannot go,** before the server is
  asked: more of a line than can still go, and more of a lot than can
  still go of it, each in the server's own words; the server still decides, and
  a refusal of its own is said above the form.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--only-what-came-can-go-back-r2) ·
  [test](../../client/e2e/supplier-returns.spec.ts) "more than can still go is refused at its field, focus on it, nothing saved (row 3)" ·
  [test](../../client/src/supplier-returns/return-to-supplier-dialog.test.tsx) "says at the field how much may still go, and sends nothing" ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier) ·
  MC-4406
- **The credit expected while raising is the server's preview,** asked a
  moment after the quantities stop changing, the answer to what is
  entered now alone drawn, greyed while the next is worked out, and a
  failed one said beside the figure without holding back Raise return;
  without orders.view_prices it is neither asked nor drawn.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--the-suppliers-answer-is-a-record-not-payables-r5-4a-13a) ·
  [test](../../client/src/supplier-returns/return-to-supplier-dialog.test.tsx) "shows the credit expected as the preview sent it, and never an answer for earlier quantities over a later one" ·
  [test](../../client/src/supplier-returns/return-to-supplier-dialog.test.tsx) "says a failed preview beside the figure, and still raises" ·
  [test](../../client/src/supplier-returns/return-to-supplier-dialog.test.tsx) "neither asks nor draws the credit expected for a reader without prices" ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier) ·
  MC-4406
- **A return's page offers Edit and Cancel return while it is open,** to
  whoever may change orders, Cancel asking first; a reader who may not
  reads it with one line saying whom to ask, and its money only with
  orders.view_prices. Print is there for whoever may see it, but on a
  cancelled return.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--no-new-permission-8a) ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "draws no money and no change for a reader with orders.view alone, and says whom to ask" ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "asks before cancelling, and reads the return again after" ·
  [Help](../../client/src/help/guides/en/returns.md#return-goods-to-a-supplier-supplier) ·
  MC-4406

## Shipping the goods back

- **Ship back sends an open return once and whole,** each lot from the
  shelves named, a shelf for each lot, or from those the server
  proposes, places marked not available first, where goods set apart
  wait, then the fullest. The purchase line's Returned rises and its
  Received stays; the return waits for its supplier, Sent, or closes
  there where every line wants Nothing, each line's answer Nothing.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--received-is-never-lowered-and-a-replacement-comes-on-the-same-purchase-a5-r6-3a) ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "ships back from the shelves proposed, places not available first, stock falling, Returned rising and Received staying" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "takes the shelves named, a shelf for each lot" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "closes at Ship back where every line wants Nothing" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4402
- **Ship back is refused, nothing moved,** for a return not open; for a
  line or lot with less on hand than the return sends, saying to edit
  the return to what leaves first; for shelves that do not add up to
  the return, or name a line or lot not on it; and for a shelf holding
  less than asked, naming the place by its path. Held and issued stock
  are Stock's rules ([Taking stock](stock.md#taking-stock)).
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "refuses a return not open, and one with less on hand than it sends, saying to edit it first" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "refuses a shelf that holds less than asked, and shelves that do not cover the return, moving nothing" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  [Help](../../client/src/help/guides/en/returns.md#if-something-is-refused-refused) ·
  MC-4402
- **Returned never goes above Received.** A ship back that would raise a
  purchase line's Returned past what it received is refused, nothing
  moved, saying to edit the return to what came and ship it back; the
  database's check on the line is what refuses it, behind the limits
  raising and changing already hold.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--received-is-never-lowered-and-a-replacement-comes-on-the-same-purchase-a5-r6-3a) ·
  no test
- **A supplier return's ship back may take any lot from any place of
  ours,** an expired lot and a place marked not available among them,
  since that is their way out; never usable stock a confirmed sale
  holds, by the figures a hand-out reads, nor stock a released run was
  issued at its place, at any place. Each refusal names the item or its
  lots, how many can go and the orders or the run in the way, and
  nothing moves. Goods lent, at the place that stands for their holder,
  are not ours to send: Ship back neither lists nor proposes them, a
  lot's places on Return to supplier leave them out, and what is on
  hand to send counts without them.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "lets an expired lot and a place not available go, and refuses usable stock a confirmed sale holds, naming the order" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "never proposes or lists a holder’s pile for a ship back to a supplier, so one sent with no places leaves from our own shelf (review 1)" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "refuses stock a released run was issued at its place" ·
  MC-4402
- **Carrier, tracking number and Collected by are optional,** up to the
  lengths a shipment's take, given at Ship back or corrected afterwards
  while the return is not cancelled; one sent empty is cleared.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "corrects the shipment details while not cancelled" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4402
- **Ship back sends the shelves it shows:** the server's proposal, or
  those Choose shelves names, Ship's lot table with an expired lot
  taking a quantity, so a shelf changed since the dialog read it, or
  stock held meanwhile, is refused with nothing moved, the shelves read
  again and focus on Choose shelves. A typed quantity that is not one, or none typed at all, is
  refused at its own shelf's field, focus on it, nothing sent. Where less
  of a lot or item is on hand than the return sends, by the server's on
  hand and its comparison,
  never the shelves added up in the browser, the dialog says so before
  the press, with Edit, and Ship back stays off: a return goes back
  whole.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [test](../../client/src/supplier-returns/ship-back-dialog.test.tsx) "sends the shelves shown and the details typed, an empty one clearing" ·
  [test](../../client/src/supplier-returns/ship-back-dialog.test.tsx) "chooses shelves through Ship’s lot table, an expired lot taking a quantity, and sends what is typed" ·
  [test](../../client/src/supplier-returns/ship-back-dialog.test.tsx) "refuses a typed quantity that is not one at its own field, focus on it, and sends nothing" ·
  [test](../../client/src/supplier-returns/ship-back-dialog.test.tsx) "says where less is on hand than it sends, by the server’s figures, links to Edit or the lot, and keeps Ship back off" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "Ship back after the shelf changed, or with stock held: refused, nothing moved, the lot and the gap named, focus on Choose shelves (row 8)" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4407
- **Ship back… is offered on an open return to whoever may ship,** and
  in its place a reader who may not reads one line saying whom to ask;
  Undo ship back sits under More while the return waits, and Edit
  shipment details beside its Shipped back, for whoever may ship.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--no-new-permission-8a) ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "offers Ship back… to whoever may ship, and a buyer without orders.ship reads whom to ask" ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "edits a waiting return’s shipment details, for whoever may ship" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4407
- **A missing supplier's return number is one amber line at Ship back,
  never a refusal, unless the organization chooses otherwise,** its Add
  it opening Edit at that field for whoever may change the return, the
  shelves read again once it is saved.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [test](../../client/src/supplier-returns/ship-back-dialog.test.tsx) "says in amber that the supplier’s return number is missing, never refusing, and Add it opens Edit at it" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4407
- **An organization may choose that Ship back needs the supplier's
  return number,** off by default. Whoever may change the organization's
  settings switches it, on its Stock tab under Shipping, beside Ship
  needs a pick list; each change is in the Activity log with what it was
  before, a role that may ship and not change settings is refused, and
  another organization's choice changes nothing here.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "is changed by whoever may change the organization’s settings, each change in the Activity log, and read for its own organization alone" ·
  [test](../../client/src/settings/organization-page.test.tsx) "turns on Ship back needs the supplier’s return number on Stock, saying what on means, and saves it" ·
  [Help](../../client/src/help/guides/en/organization.md#shipping-shipping) ·
  MC-4414
- **While it is on, Ship back refuses a return with no supplier's
  return number,** nothing moved, saying to add it first, with the code
  `supplier_return_number_needed`. The shelves' read says the choice, so
  the dialog draws its line red before the press, in the amber line's
  place, and keeps Ship back off; refused all the same, the choice turned
  on since the read, the red line shows once and focus goes to its Add
  it, or to the line for a role that may not change the return.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "is off by default, and while on refuses a return with none, with its code and nothing moved, until the number is added" ·
  [test](../../client/src/supplier-returns/ship-back-dialog.test.tsx) "says so in red in place of the amber line, keeps Ship back off, and Add it opens Edit at the field" ·
  [test](../../client/src/supplier-returns/ship-back-dialog.test.tsx) "refused with its code, the switch turned on since the read: the red line once, focus on Add it, nothing shipped" ·
  [test](../../client/src/supplier-returns/ship-back-dialog.test.tsx) "puts focus on the red line itself for a role that may not change the return" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4414
- **An open return's page says in amber how much of its goods can still
  be picked for a sale, and where,** a line for each lot at each place
  marked available as the server sends it, with Move…, Inventory's own,
  its lot and quantity filled, the line read again once it is saved.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "ships back from the shelves proposed, places not available first, stock falling, Returned rising and Received staying" ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "says in amber what can still be picked, and Move… opens Inventory’s Move with the lot and quantity filled, the line read again after" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "an open return’s goods at a place marked available: Move…, Inventory’s Move with the lot and quantity filled; saved, the line read again (row 5)" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4407
- **What can still be picked counts only what this return could still
  lose to a sale,** so the line goes once its goods are set apart. For
  each lot, or the item where it has no lots, it is the smallest of what
  this return holds; what all the open returns hold of it together, less
  what is set apart at places not available, never below zero, goods
  lent to another party at the place that stands for them not counted
  as set apart; and what is
  usable at places marked available, by the usable rule: not expired,
  and none of what a released run at that place was issued. The open
  returns are
  counted together, so two never each count the same stock set apart as
  their own. An item without lots cannot say whose stock a place where
  goods are set apart holds, so all of it counts as set apart for its
  open returns.
  Each place's line says what could go from there, at most that figure.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "says the smallest of what it holds, what the open returns hold less what is set apart, and what sits available and not expired, lot by lot" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "never takes goods lent, at the place that stands for their holder, as set apart for a return (2nd 11; ADR-099, review 47)" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "takes all of an item without lots at places not available as set apart for its open returns" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "counts none of what a released run was issued at a place as could still be picked, by the usable rule" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "ships back from the shelves proposed, places not available first, stock falling, Returned rising and Received staying" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "an open return’s goods at a place marked available: Move…, Inventory’s Move with the lot and quantity filled; saved, the line read again (row 5)" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4407

## Undoing a ship back, and what it costs

- **Undo ship back puts each lot back on the shelf it left,** a reason
  required: the purchase line's Returned falls, and the return is open
  again, its ship back kept with who undid it, when and why, and may be
  shipped back again. It is refused once the supplier's answer is
  recorded, saying to remove the answer first, and where there is no
  ship back to undo.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--the-cost-what-leaves-at-its-pools-cost-and-the-undo-brings-back-what-left-r4-a1-a2) ·
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--the-suppliers-answer-is-a-record-not-payables-r5-4a-13a) ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "puts each lot back on the shelf it left, Returned falling, the return open again with its ship back kept" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "closes at Ship back where every line wants Nothing" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4402
- **A ship back undone stays on the return's page, struck through,**
  with who shipped it back and when, then who undid it, when and why.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--the-cost-what-leaves-at-its-pools-cost-and-the-undo-brings-back-what-left-r4-a1-a2) ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "undoes a ship back under More, asking why, and reads it open again with its ship back struck through" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "a waiting return’s More, then Undo ship back: asks why, each lot back on its shelf, open again, its ship back struck through (row 10)" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4407
- **A ship back leaves at its pool's cost, as every outbound, and its
  undo brings back the value that left,** never the day's average: of
  10 at 5.00 and 10 at 6.00 with no lots, 4 shipped back leave at
  22.00, the pool 88.00, and the undo makes it 110.00 again; with 10
  more at 7.00 between, 180.00, not 182.31. A cost given late before
  the ship back leaves with it and comes back with it; one given after
  the undo follows the units the undo brought back; one given while the
  goods are away is issued for them, 20.00 of 50.00 for 4 of 10, and the
  undo brings it back with them: in each order the 10 end at 50.00, as
  a voided shipment and an order's return do (#693).
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--the-cost-what-leaves-at-its-pools-cost-and-the-undo-brings-back-what-left-r4-a1-a2) ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "leaves at its pool’s average and the undo brings back what left: 110.00, 88.00, 110.00" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "brings back what left when more came in between, not the day’s average: 180.00, not 182.31" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "a late cost, then the ship back, then its undo: the 4 leave at 20.00 and come back at it" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "the ship back, then its undo, then a late cost: the cost follows the units the undo brought back" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "the ship back, then a late cost: the 4 away carry 20.00 and the pool keeps 30.00" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "the ship back, a late cost while the 4 are away, then its undo: they come back with their 20.00, 50.00 for 10 as in the other two orders, and a second late cost of 6.00 after the undo makes each 60.00 (#693)" ·
  [test](../../server/test/cost-follows.e2e-spec.ts) "holds the four checks after a receipt is costed late, over generated receipts, shipments, sales returned or voided, ship backs undone, moves between three lots, and lot tracking started part way" ·
  partly tested

## The supplier's answer

- **The credit expected is worked out from each line's price,** as it
  was bought or typed, never the cost it left at: a line's quantity at
  its price, rounded to its currency's smallest unit, then the lines
  that say Credit added up, one currency at a time and before tax. A
  line's answer once recorded decides, its answer wanted until then; an
  unpriced line counts for nothing. Return to supplier… asks the server
  for the same figure before raising, checked by raising's own rules and
  writing nothing, so what the dialog shows is what the page shows after.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--the-suppliers-answer-is-a-record-not-payables-r5-4a-13a) ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "works it out from each line’s price, the lines saying Credit alone, and shows the value that left beside it once shipped back" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "expects a credit in each currency apart, a typed price among them, and no difference outside the organization’s currency" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "answers what a line asks differently, the credit expected following the answer given" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "answers what the return’s read sends after raising, to the cent, from a purchase and with typed prices in two currencies" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "is refused by raising’s own rules, and without orders.view_prices, writing nothing either way" ·
  [Help](../../client/src/help/guides/en/returns.md#record-the-suppliers-answer-answer) ·
  MC-4403
- **Beside it, the value that left stock** with the ship back, in the
  organization's currency, with every late cost given since while the
  goods are away: what Undo ship back would bring back. None while the
  return is open or once its ship back is undone. Their difference is
  shown only where both cover the same goods in the organization's
  currency, every line saying Credit at a price in it. Both are costs,
  read from the valuation, so both need `costs.view` beside
  `orders.view_prices` (ADR-048), and the page words them as such:
  Value that left stock, at cost, and Credit expected less cost, not
  owed.
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "sends the value that left and the difference, costs both, only to a reader who may see costs as well as prices" ·
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--the-cost-what-leaves-at-its-pools-cost-and-the-undo-brings-back-what-left-r4-a1-a2) ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "sets the value that left beside the credit expected, the difference where every line says Credit in the organization’s currency: 22.00 left, 20.00 expected" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "counts a late cost given while the goods are away in the value that left, as the undo would bring it back: 20.00" ·
  [Help](../../client/src/help/guides/en/returns.md#record-the-suppliers-answer-answer) ·
  MC-4403
- **The supplier's answer is recorded on a sent return, every line's at
  once,** Credit, Replace or Nothing, and for the lines that say Credit
  how the credit came, one for each currency: a credit note, a refund or
  an amount taken off their invoice, with their reference, its date and
  its amount before tax, and why it differs from what was expected. The
  return closes. It is refused, nothing saved, on a return not sent,
  saying to ship it back or remove the answer first; for a line left
  out, named twice or not on the return; for a currency given twice; for
  a credit where no line says Credit, or in a currency no Credit line is
  in, unless one has no price; and where a line says Credit with no
  credit given in its currency, or none at all.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--the-suppliers-answer-is-a-record-not-payables-r5-4a-13a) ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "records each line’s answer and how the credit came, closes, and its removal makes the return wait again" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "records a credit in each of two currencies, and closes a return whose every answer is Replace or Nothing with none" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "refuses a line missing, twice or another return’s, a currency twice, a credit no line asks for, and a Credit line’s currency left out, saving nothing" ·
  [Help](../../client/src/help/guides/en/returns.md#record-the-suppliers-answer-answer) ·
  MC-4403
- **An answer recorded wrongly is removed:** every line's answer and the
  credits go, and the return waits for its supplier again, when its ship
  back may be undone. Only a closed return has one to remove, a return
  closed at Ship back by Nothing included.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--the-suppliers-answer-is-a-record-not-payables-r5-4a-13a) ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "records each line’s answer and how the credit came, closes, and its removal makes the return wait again" ·
  [Help](../../client/src/help/guides/en/returns.md#record-the-suppliers-answer-answer) ·
  MC-4403
- **Record the supplier's answer… is offered on a waiting return to
  whoever may change orders,** and in its place a reader who may not
  reads one line saying whom to ask; once closed, Remove the answer sits
  under More for them, asking first, and the return waits again.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--no-new-permission-8a) ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "offers Record the supplier’s answer… on a waiting return to whoever may change orders, and a reader who may not reads whom to ask" ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "records the answer and reads it closed, the credit with what was expected, how much less and why; Remove the answer asks first and it waits again" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "a waiting return’s Record the supplier’s answer…: each line’s answer, focus on the first; Escape or Cancel, the page (row 11)" ·
  [Help](../../client/src/help/guides/en/returns.md#record-the-suppliers-answer-answer) ·
  MC-4408
- **The answer's dialog proposes each line's answer as it was asked,**
  and asks how the credit came for each currency a line saying Credit
  is priced in, the line's own, or one whose currency is typed where no
  such line has a price; none where no line says Credit. What was
  expected is the server's figure, a line's amount, or the return's
  credit expected while the answers are those it counted, never added
  up on the screen: the amount typed is compared with it exactly, and a
  different one is said in amber as less or more than expected, how much
  being the page's once saved. A date and an amount are said at their
  field before the server is asked.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--the-suppliers-answer-is-a-record-not-payables-r5-4a-13a) ·
  [test](../../client/src/supplier-returns/supplier-answer-dialog.test.tsx) "opens with each line’s answer as it was asked, focus on the first, and what each expects as the server sent it" ·
  [test](../../client/src/supplier-returns/supplier-answer-dialog.test.tsx) "says in amber where less came than expected, never drawing how much less, and sends why" ·
  [test](../../client/src/supplier-returns/supplier-answer-dialog.test.tsx) "asks no credit where no line says Credit, and a credit in each currency a line says Credit in" ·
  [test](../../client/src/supplier-returns/supplier-answer-dialog.test.tsx) "says at its field what the credit needs, focus on it, and sends nothing" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "Save the answer: recorded, the return closed at its title, the credit and how much less came; Back, where it was opened from (row 12)" ·
  [Help](../../client/src/help/guides/en/returns.md#record-the-suppliers-answer-answer) ·
  MC-4408
- **A closed return reads each credit:** how it came, their reference
  and its date to every reader; its amount, what was expected and how
  much less or more came, with why, only with orders.view_prices, as the
  server sent them.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--the-suppliers-answer-is-a-record-not-payables-r5-4a-13a) ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "reads a closed return’s credit by how it came, its reference and its date alone for a reader without prices" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "sends a reader without orders.view_prices no amount, expected figure or difference, the reference and date kept" ·
  [Help](../../client/src/help/guides/en/returns.md#record-the-suppliers-answer-answer) ·
  MC-4408

## A replacement on the same purchase

- **A line that wants Replace comes again on its purchase.** At Ship
  back, what such a line sends back is added to what its purchase line
  expects, beside Returned, and its undo takes it away again; the
  replacement's receipt never lowers it, Received counting it. Until it
  comes, the line reads it as Replacement to come, its Outstanding and
  what is coming count it, the purchase reads Partly received and Home
  counts it to receive. A line wanting Credit or Nothing adds nothing,
  and a return with no purchase has no line: its replacement is
  received by hand, naming the supplier.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--received-is-never-lowered-and-a-replacement-comes-on-the-same-purchase-a5-r6-3a) ·
  [ADR-027, amended](../adr/0027-orders-are-purchase-and-sale-and-nothing-else.md#amendment-december-2026--a-replacement-comes-on-the-same-line-adr-098) ·
  [test](../../server/test/supplier-return-replacement.e2e-spec.ts) "10 ordered, 10 received, 4 shipped back to be replaced: every reader of what is coming reads 4, Receive refuses 5 saying why and takes 4" ·
  [test](../../server/test/supplier-return-replacement.e2e-spec.ts) "raises nothing to be replaced for a line that wants Credit, so Receive still refuses more than was ordered" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "reads Replacement to come as the server sends it, and offers Receive for it" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "a purchase’s page, a replacement to come: Receive takes up to what is to be replaced, refusing more and saying why; the purchase’s page (row 13)" ·
  [Help](../../client/src/help/guides/en/returns.md#record-the-suppliers-answer-answer) ·
  MC-4417
- **A closed purchase reopens at a ship back with a line to be
  replaced,** as a voided shipment reopens a closed sale, the ship back's
  row in its History saying Purchase reopened; the undo leaves it open,
  and a person closes it again. A ship back with no such line leaves a
  closed purchase closed.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--received-is-never-lowered-and-a-replacement-comes-on-the-same-purchase-a5-r6-3a) ·
  [test](../../server/test/supplier-return-replacement.e2e-spec.ts) "reopens a closed purchase at a ship back with a line to be replaced, says so in its History, and the undo leaves it open; a Credit line does not reopen it" ·
  [Help](../../client/src/help/guides/en/orders.md#send-goods-back-to-a-supplier-return) ·
  MC-4417
- **Undo ship back is refused once a replacement for its goods has been
  received on the purchase,** nothing moved, saying to record the
  supplier's answer instead: the goods did go back, and the line would
  hold more received than it then expects.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--received-is-never-lowered-and-a-replacement-comes-on-the-same-purchase-a5-r6-3a) ·
  [test](../../server/test/supplier-return-replacement.e2e-spec.ts) "the undo takes the 4 away again; once the replacement has come it is refused, nothing moved" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4417
- **A line whose replacement the supplier will not send is closed short
  on the purchase,** which a line still expecting a replacement allows;
  nothing is then coming. The supplier's answer recorded on the return
  does not change what the line expects.
  [ADR-034](../adr/0034-a-short-line-is-closed-not-shrunk.md#decision--a-flag-on-the-line-and-the-quantities-stay-true) ·
  [test](../../server/test/supplier-return-replacement.e2e-spec.ts) "closes short a line whose replacement is still to come, and nothing is then coming" ·
  [Help](../../client/src/help/guides/en/returns.md#record-the-suppliers-answer-answer) ·
  partly tested
- **A line shipped back to be replaced and answered Credit or Nothing
  says in amber that its purchase still expects the replacement,** in the
  answer's dialog once that answer is chosen, and on the return's page,
  to every reader, for as long as the purchase line expects it: the
  purchase, a link, where Close short on its line ends the wait, and how
  many, the server's figure, the line's Replacement to come at most this
  line's quantity. It goes once the line is closed short or the
  replacement has come, and never holds back the save. The read sends the
  figure for a line wanting Replace once shipped back, whatever its
  answer, and none for a line wanting Credit or Nothing.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--received-is-never-lowered-and-a-replacement-comes-on-the-same-purchase-a5-r6-3a) ·
  [test](../../server/test/supplier-return-replacement.e2e-spec.ts) "sends it once shipped back wanting Replace, whatever the answer, and none once the line is closed short" ·
  [test](../../server/test/supplier-return-replacement.e2e-spec.ts) "sends what is still to come as the replacement is received, and none once it has all come; none on a line wanting Credit" ·
  [test](../../client/src/supplier-returns/supplier-answer-dialog.test.tsx) "says in amber under a line shipped back to be replaced, answered otherwise, how many its purchase still expects, a link to it, never holding back the save (S19a)" ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "says in amber, while the server sends what is to come, how many the purchase still expects, with a link to it, to a reader without orders.update too" ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "draws no amber line once the server sends none, the line closed short or its replacement received" ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "draws none where the answer is Replace, as asked" ·
  [Help](../../client/src/help/guides/en/returns.md#record-the-suppliers-answer-answer) ·
  MC-4418
- **A line that asked for Credit or Nothing and is answered Replace adds
  nothing to its purchase,** whose ship back raised nothing to be
  replaced: the purchase does not expect that replacement, and Receive
  refuses it beyond what was ordered. The return's page says under the
  line that the purchase does not expect it, and to receive it with
  Receive stock on Inventory, Not on an order, from the supplier, as a
  return with no purchase's replacement is received.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--received-is-never-lowered-and-a-replacement-comes-on-the-same-purchase-a5-r6-3a) ·
  [ADR-094](../adr/0094-lots-at-receipt.md) ·
  [test](../../server/test/supplier-return-replacement.e2e-spec.ts) "raises nothing to be replaced for a line that wants Credit, so Receive still refuses more than was ordered" ·
  [test](../../server/test/supplier-return-replacement.e2e-spec.ts) "sends what is still to come as the replacement is received, and none once it has all come; none on a line wanting Credit" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "names who it came from, a partner of this organization alone, on the movement and as its export’s From, For staying the document’s (D3)" ·
  [test](../../client/src/supplier-returns/supplier-return-page.test.tsx) "says how a replacement its purchase does not expect is received, a line that asked for Credit answered Replace" ·
  [Help](../../client/src/help/guides/en/returns.md#record-the-suppliers-answer-answer) ·
  MC-4419

## What a return shows, and where

What a ship back and its undo read as in Movements and its export, what
a lot's trace says of what went back, and what the late costs do to a
ship back's value are Stock's rules, in
[Movements](stock.md#movements), [A lot's trace](stock.md#a-lots-trace)
and [Taking stock](stock.md#taking-stock); Returned beside Received on a
purchase's line is below.

- **Returns, To suppliers lists the longest wait first:** waiting for
  the supplier, the earliest shipped back first, with the days it has
  waited in the organization's days; then to ship back, the earliest
  raised first; then closed and cancelled, the latest first. Each row
  names its supplier, purchase, status, its first item with how many
  lines it has, and its credit one currency at a time: once closed what
  the supplier gave, said received, else the credit expected by the
  return's own figure, said expected; each quick filter says how many it
  holds.
  [test](../../client/src/rmas/returns-page.test.tsx) "shows a closed row’s credit as received, the others’ as expected, each as the server sends it" ·
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--returns-in-the-menu-holds-both-and-671-whole-r10-6a) ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "lists the longest wait first, its days waiting in the organization’s days, its goods by their first item, and counts each quick filter" ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "pages by its cursor, never repeating or skipping a row, and refuses a cursor of another list" ·
  [test](../../client/src/rmas/returns-page.test.tsx) "lists each return with its supplier, purchase, status, days waiting, goods and credit expected, its quick filters counting returns" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "Returns, To suppliers: open a row, the return’s page; Back, the list as it was, focus on that row (row 14)" ·
  MC-4404 ·
  MC-4409
- **Its filters are a status, a supplier, a purchase, the day raised and
  a search** over either number, the supplier, an item's names and code
  and a lot's codes, as every search matches each; the counts follow all
  but the status. The day raised and the days waiting are the
  organization's days as the server reads a day, on the list and on the
  return's page alike, never Postgres's. Its export is every return the filters keep, in the
  list's words, a line for each currency its credit is expected in.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--returns-in-the-menu-holds-both-and-671-whole-r10-6a) ·
  [ADR-057](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md#decision--csv-export-of-what-the-list-shows) ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "filters by status, supplier, purchase, the day raised and a search over either number, the supplier, an item and a lot, the counts following all but the status" ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "says the day raised and the days waiting in the organization’s days near midnight, on the list, in its day filter and on the return’s page, as the server reads a day (ADR-072)" ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "exports every return the filters keep, in the list’s words, a line for each currency its credit is expected in" ·
  MC-4404
- **A return is seen with the orders,** its list, export, lookup and
  Recently opened with orders.view; its credit expected only with
  orders.view_prices, on the list and in its export.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--no-new-permission-8a) ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "sends no credit expected to a reader without orders.view_prices, on the list or in its export, and refuses one without orders.view" ·
  [test](../../server/test/roles.e2e-spec.ts) "sends whoever may not see prices exactly these fields, and no more" ·
  MC-4404
- **Home has two tiles for returns to suppliers, each one status:**
  To ship back counts the open returns and Waiting for the supplier the
  sent ones, each every row Returns, To suppliers lists with that quick
  filter chosen, the oldest first, never late. Both are seen with
  `orders.view`, hidden until shown in Customise Home; To ship back
  leads for whoever may ship (`orders.ship`), Waiting for the supplier
  for whoever may update orders (`orders.update`). One part of Home's
  statement counts both; a reader without `orders.view` is sent neither,
  and Home reads no return for them.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--what-may-drop-and-when-r14-d4a) ·
  [ADR-091](../adr/0091-home-redesigned.md#decision--home-is-a-few-large-tiles-each-opening-its-list) ·
  [test](../../server/test/home.e2e-spec.ts) "opens, from each tile, as many rows as it counts, the late among them" ·
  [test](../../server/test/home.e2e-spec.ts) "sends the two tiles of returns to suppliers only to a reader with orders.view, reading none for one without" ·
  [test](../../server/test/home.e2e-spec.ts) "leads with the tiles whose work the member may do" ·
  [test](../../client/src/home/home-page.test.tsx) "lists the two tiles of returns to suppliers in Customise Home, hidden until shown" ·
  [Help](../../client/src/help/guides/en/home.md#where-each-tile-leads-tiles) ·
  MC-4416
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
- **A purchase's line reads Returned beside Received:** Returned rises at
  Ship back and falls at its undo; Received and how much has come stay,
  but for a line shipped back to be replaced ([a replacement](#a-replacement-on-the-same-purchase)).
  A sale's note, "To send replacements, raise a new sale.", never shows
  on a purchase.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--received-is-never-lowered-and-a-replacement-comes-on-the-same-purchase-a5-r6-3a) ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "raises Returned on its line at Ship back and lowers it at the undo, Received and how much has come unchanged" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "reads Returned on its lines and its Returns tab by the server’s count, each return with its wait and goods, never the sale’s note" ·
  [Help](../../client/src/help/guides/en/orders.md#send-goods-back-to-a-supplier-return) ·
  MC-4402 ·
  MC-4409
- **A purchase's Returns tab lists its returns to the supplier,**
  cancelled ones too, the longest wait first, each with its status, days
  waiting, goods and the day it was shipped back, or raised; its count
  is the server's, of the same returns. Raising one from the purchase,
  the browser's Back lands on that tab.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--how-it-behaves) ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "counts its returns to the supplier for its Returns tab, a cancelled one too, and none of another purchase" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "Raise return: the return’s page with its number, focus on its title, stock unchanged; Back, the purchase’s Returns tab (row 2)" ·
  [Help](../../client/src/help/guides/en/orders.md#send-goods-back-to-a-supplier-return) ·
  MC-4409
- **A purchase's History holds its supplier returns' writes** beside its
  own, each in words, a changed line's quantities as the page writes
  them, and never an undo's reason, a note or why a credit differs.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--a-supplier-return-is-a-document-of-its-own-raised-before-anything-moves-r1-1a) ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "words each write, its quantities as the page writes them and no reason or note in the payload, and holds them in the purchase’s History" ·
  MC-4404

## The paper to travel with the goods

- **A supplier return prints a paper to travel with the goods:** its
  number and the day it was raised, the supplier's return number, the
  purchase and the supplier's reference for it; From, the organization
  at the site the goods leave from, the one site above every shelf its
  ship back left from, else the organization's one site, else its
  registered address, a place that stands for whoever holds goods lent
  never one of them; To, the supplier at its address; a row for each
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
  [ADR-071, amended](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-december-2026--an-eighth-document-the-supplier-return-adr-098) ·
  [test](../../server/test/documents.e2e-spec.ts) "draws one for whoever may see the return, prices or not, and another organization’s not at all" ·
  [test](../../server/test/documents.e2e-spec.ts) "prints each field and no price, while open, once shipped back from its site, and as open again after an undo, from no site it left before" ·
  [test](../../server/test/documents.e2e-spec.ts) "prints in the supplier’s two languages, its items named in each, and refuses one a required name is missing for" ·
  [test](../../server/src/modules/supplier-returns/supplier-return-document.spec.ts) "keeps a tracking number and a carrier of 100 characters on the paper (#785)" ·
  [test](../../server/src/modules/supplier-returns/supplier-return-document.spec.ts) "keeps them on the paper in two languages too (#785)" ·
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/holder-places.e2e-spec.ts) "keeps the one site of our own as New order’s Deliver to, a new RMA’s Send back to and a supplier return paper’s, once goods are lent (S3a)" ·
  [Help](../../client/src/help/guides/en/returns.md#ship-the-goods-back-ship-back) ·
  MC-4405

## Who may do what, and what is kept

- **Seeing a supplier return is `orders.view`; raising, changing and
  cancelling one, and recording or removing the supplier's answer, are
  `orders.update`; Ship back, its undo, its shelves and its shipment
  details are `orders.ship`.** No permission of its own: every amount,
  a line's price and amount, the credit expected, a credit's amount,
  what was expected of it, a difference and why it differs, needs
  `orders.view_prices`; the value that left and its difference from the
  credit expected, costs, need `costs.view` too; and a place's name
  `locations.view`, and the server sends none of them without; how a
  credit came, its reference and its date reach every reader. The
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
  permission, so they raise, change, cancel, ship back, undo and answer;
  a Viewer holds `orders.view` and `orders.view_prices`, so it reads a
  return with its money and changes none. The Warehouse template holds
  view, receive and ship, so it ships a return back and undoes it but
  does not raise, change or answer one; Sales holds view, prices, create
  and update, so it raises, changes, cancels and answers but does not
  ship back; Finance holds view and prices.
  [ADR-080](../adr/0080-job-roles.md#decision--prices-on-orders-a-permission-of-their-own) ·
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--no-new-permission-8a) ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "lets a Viewer read and refuses each write" ·
  partly tested ·
  MC-3302
- **Another organization's supplier return is never found,** by any
  route; a supplier, item, lot or Ship back's shelf of another
  organization sent in the body is refused as not found, as a 400.
  [ADR-003](../adr/0003-multi-tenancy.md#decision) ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "finds no other organization’s return" ·
  [test](../../server/test/supplier-returns.e2e-spec.ts) "refuses another organization’s supplier, item or lot as a 400" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "refuses a Viewer each ship back write and the shelves, and finds no other organization’s return or place" ·
  [test](../../server/test/supplier-return-answers.e2e-spec.ts) "refuses a Viewer the answer and its removal, and finds no other organization’s return"
- **Every write is in the Activity log, and no free text is.** Raising
  keeps the purchase, the supplier, the supplier's return number and
  the lines; a change the number and the lines; Ship back and Edit
  shipment details the carrier, tracking number and Collected by; the
  answer each line's answer and each credit's currency, kind, reference,
  date and amount. Never a note, an undo's reason, or why a credit
  differs. Cancelling, an undo and Remove the answer have a row of their
  own, and an export of Returns is a list export. The credit expected's
  preview writes nothing and is listed as not audited, with its reason.
  A line's reason and answer wanted read in words in the reader's
  language; a field sent empty is left out; and a change says only what
  moved, a line kept as it was not listed whatever order or decimals it
  was sent in.
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "words a line’s reason and answer wanted in the reader’s language, leaves a field sent empty out, and holds only the supplier’s number where only it changed" ·
  [ADR-018](../adr/0018-audit-log.md#decision--never-record-the-request-body) ·
  [ADR-098](../adr/0098-returns-to-a-supplier.md#consequences) ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "words each write, its quantities as the page writes them and no reason or note in the payload, and holds them in the purchase’s History" ·
  [test](../../server/test/audit-coverage.e2e-spec.ts) "audits every write route, or says why not" ·
  partly tested ·
  MC-4404
- **A return's four tables are in the organization's export and go with
  its deletion:** the returns, their lines, their lots and the
  supplier's credits, each carrying the organization, with the export's
  README giving each column in words.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#consequences) ·
  [test](../../server/test/organization-deletion.e2e-spec.ts) "covers every table with an organization_id, or says why not" ·
  partly tested
- **The database holds the shape behind these rules.** A return is open,
  sent, closed or cancelled, and a closed or cancelled one has who and
  when; a ship back's columns agree with the status, so a sent or closed
  return has one standing and an open one has none or one undone; an
  item is on a return once, and a lot on a line once; a quantity is
  above zero, a price is not negative and comes with its currency; a
  credit is one for each currency, of an amount not below zero; and a
  return's number is its organization's alone. A reason, an answer and a
  kind of credit outside their lists are refused.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--a-supplier-return-is-a-document-of-its-own-raised-before-anything-moves-r1-1a) ·
  [test](../../server/test/schema.e2e-spec.ts) "accepts every value the code can write" ·
  [test](../../server/test/schema.e2e-spec.ts) "accepts nothing the code has forgotten" ·
  partly tested
