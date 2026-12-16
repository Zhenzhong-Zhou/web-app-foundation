# Partners

What the app allows, refuses and works out for partners, the customers and
suppliers an organization trades with, with their addresses, contacts,
price lists and document languages, as the code does it today. Each rule
links the ADR that decided it, the test that proves it, the Help section
where a person meets it, and the manual check that walks it by hand. Why a
rule is so is in its ADR; how to do a task is in the
[Help guide](../../client/src/help/guides/en/partners.md); how a search
matches, in full, is in the search area's rules file. How this file is
kept is in the [README](README.md).

## Adding a partner

- **A partner is anyone the organization buys from or sells to, in one
  list:** one firm may be both, and an order says which way the goods go.
  [ADR-026](../adr/0026-customers-and-suppliers-are-one-table.md#decision--one-partners-table-and-direction-lives-on-the-order) ·
  [test](../../client/e2e/partners.spec.ts) "Partners, Add a partner › Tick A customer, then Add partner: added with its label, among New order’s Customers at once; the partner’s page; Back, Partners" ·
  [Help](../../client/src/help/guides/en/partners.md#add-a-partner-add)
- **A partner may be marked a customer, a supplier, both or neither.**
  Add a partner and Edit ask They are, a tick for A customer and one for
  A supplier, each with what it means, and say a mark is optional. Each
  mark is off until set, so a partner added without them has neither;
  another field saved leaves them as they are. Nothing is hidden and
  nothing refused for a mark, or for its absence. A mark sent as anything
  but on or off is refused. A mark is one way a partner counts as a
  customer or a supplier, below.
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--two-marks-which-put-a-partner-first-and-refuse-nothing-q10a) ·
  [test](../../server/test/partners.e2e-spec.ts) "creates a partner marked a customer, a supplier, both or neither" ·
  [test](../../server/test/partners.e2e-spec.ts) "sets and clears a mark, and History says which, from and to" ·
  [test](../../server/test/partners.e2e-spec.ts) "refuses a mark sent as null, or as anything but true or false, with a 400" ·
  [test](../../client/src/partners/create-partner-dialog.test.tsx) "asks They are, each mark with what it means, and says a mark is optional" ·
  [test](../../client/src/partners/create-partner-dialog.test.tsx) "adds a partner with the marks ticked, both, one or neither" ·
  [test](../../client/src/partners/edit-partner-dialog.test.tsx) "starts from the marks as saved, and sends one set and one cleared" ·
  [test](../../client/e2e/partners.spec.ts) "Partners, Add a partner › Tick A customer, then Add partner: added with its label, among New order’s Customers at once; the partner’s page; Back, Partners" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#add-a-partner-add) ·
  MC-4509
- **A partner needs a name, and names need not be unique:** two branches
  of one company are two partners. A blank name is refused, and so is a
  name, or In use, sent as nothing on editing, the refusal naming the
  field. Add a partner and Edit check it themselves, with no browser
  bubble: "Give it a name." under Name, focus there, nothing sent.
  [ADR-026](../adr/0026-customers-and-suppliers-are-one-table.md#decision--one-partners-table-and-direction-lives-on-the-order) ·
  [test](../../server/test/partners.e2e-spec.ts) "allows two partners to share a name" ·
  [test](../../server/test/partners.e2e-spec.ts) "rejects a blank name" ·
  [test](../../server/test/partners.e2e-spec.ts) "refuses a null name or in use with a 400 naming it, changing nothing" ·
  [test](../../client/src/partners/create-partner-dialog.test.tsx) "says Give it a name. under an empty Name, focus there, nothing sent" ·
  [test](../../client/src/partners/edit-partner-dialog.test.tsx) "says Give it a name. under an emptied Name, focus there, nothing sent" ·
  [Help](../../client/src/help/guides/en/partners.md#add-a-partner-add)
- **A code is optional, and unique within the organization.** A code
  another partner already uses is refused, the refusal naming it, whether
  on adding or on editing. Any number of partners may have no code, and
  another organization may use the same one. Add a partner sends a Code,
  a Tax ID or Notes of spaces alone as none, as Edit does.
  [ADR-026](../adr/0026-customers-and-suppliers-are-one-table.md#decision--one-partners-table-and-direction-lives-on-the-order) ·
  [test](../../server/test/partners.e2e-spec.ts) "rejects a duplicate code and names it" ·
  [test](../../server/test/partners.e2e-spec.ts) "refuses a code already used by another partner" ·
  [test](../../server/test/partners.e2e-spec.ts) "creates a partner with no code at all" ·
  [test](../../server/test/partners.e2e-spec.ts) "allows the same code in another organization" ·
  [test](../../client/src/partners/create-partner-dialog.test.tsx) "sends a Code, Tax ID or Notes of spaces alone as none" ·
  [test](../../client/e2e/partners.spec.ts) "refuses a duplicate code" ·
  [Help](../../client/src/help/guides/en/partners.md#if-something-is-refused-refused)
- **A tax ID is stored as typed:** nothing checks its form, for any
  country.
  [ADR-028](../adr/0028-addresses-and-contacts-are-shared-tables-with-an-exclusive-arc.md#consequence) ·
  no test ·
  [Help](../../client/src/help/guides/en/partners.md#add-a-partner-add)

## What a partner counts as

- **A partner counts as a customer when marked Customer, or when a sale
  with it is confirmed or fulfilled now, a sample among them; as a
  supplier when marked Supplier, when a purchase with it is confirmed or
  fulfilled now, or when a run not cancelled names it as its contract
  manufacturer, a planned run among them.** A draft order counts for
  nothing, and an order cancelled since stops counting; a return to or
  from it counts for nothing either. One partner may count as both.
  Counting sets no mark, and nothing is hidden or refused for what a
  partner counts as. Another organization's orders never count.
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--what-counts-is-a-mark-an-order-or-a-run-one-rule-on-the-server-r5) ·
  [test](../../server/test/partners.e2e-spec.ts) "counts a customer by its mark, or by a sale confirmed or fulfilled now, a sample among them" ·
  [test](../../server/test/partners.e2e-spec.ts) "stops counting an order once it is cancelled" ·
  [test](../../server/test/partners.e2e-spec.ts) "counts a supplier by its mark, or by a purchase confirmed or fulfilled now" ·
  [test](../../server/test/partners.e2e-spec.ts) "counts a supplier named by a run not cancelled, a planned one among them" ·
  [test](../../server/test/partners.e2e-spec.ts) "counts a partner both ways when it is both, and the detail says as the list does" ·
  [test](../../server/test/partners.e2e-spec.ts) "never counts another organization’s orders" ·
  [test](../../client/e2e/partner-detail.spec.ts) "A partner’s page, Edit › Open it for a partner that counts from its orders and is not ticked: the line under the ticks says it counts already, and why; Edit; Cancel" ·
  [test](../../client/e2e/production.spec.ts) "Plan a run › Open Contract manufacturer: We make it ourselves, then Suppliers, then Other partners; Cancel" ·
  partly tested
- **What a partner counts as is told only from what its reader may see:**
  its orders only to whoever holds See orders, and its runs only to
  whoever holds See production. To anyone else a partner counts by its
  marks alone, in the list, on its page, in the filter and in the
  export, so none of them tells of an order or a run its reader may not
  see. Of the templates, Sales and Finance see orders but not runs, so a
  contract manufacturer known by its runs alone counts for nothing to
  them.
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--what-counts-is-a-mark-an-order-or-a-run-one-rule-on-the-server-r5) ·
  [test](../../server/test/partners.e2e-spec.ts) "sends the marks alone to a reader without orders.view, and no run’s part without production.view" ·
  partly tested
- **A partner shows what it counts as, Customer and Supplier, as labels
  beside its name on its page and in a column of Partners,** a dash in
  the column for neither. A label shows for a mark or for an order or a
  run alike, so Edit says why under the ticks while a tick is off for a
  partner that counts all the same: "Counts as a customer already: a
  confirmed sale names them.", or "Counts as a supplier already: a
  confirmed purchase or a run names them."; ticking it, or a mark already
  saved, says nothing more. Unticking a mark takes away the mark, not
  what the orders say.
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--what-counts-is-a-mark-an-order-or-a-run-one-rule-on-the-server-r5) ·
  [test](../../client/src/partners/partner-detail-page.test.tsx) "shows Customer and Supplier beside the name by what it counts as" ·
  [test](../../client/src/partners/partners-page.test.tsx) "shows each partner’s labels, Customer and Supplier, in a column of their own" ·
  [test](../../client/src/partners/edit-partner-dialog.test.tsx) "says why a label shows while its tick is off: a sale names them, a purchase or a run" ·
  [test](../../client/src/partners/edit-partner-dialog.test.tsx) "says nothing of orders for a partner counting by its mark alone, or not at all" ·
  [test](../../client/e2e/partner-detail.spec.ts) "A partner’s page, Edit › Open it for a partner that counts from its orders and is not ticked: the line under the ticks says it counts already, and why; Edit; Cancel" ·
  [Help](../../client/src/help/guides/en/partners.md#words-youll-meet-words) ·
  MC-4510

## Changing or retiring a partner

- **Edit changes a partner's name, code, tax ID and notes, and an
  emptied Code, Tax ID or Notes is cleared,** one of spaces alone with
  it; a field left as it was stays.
  [ADR-026](../adr/0026-customers-and-suppliers-are-one-table.md#decision--one-partners-table-and-direction-lives-on-the-order) ·
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--what-rides-along) ·
  [test](../../client/src/partners/edit-partner-dialog.test.tsx) "empties a code, a tax ID or notes, each cleared sent as none" ·
  [test](../../client/src/partners/edit-partner-dialog.test.tsx) "sends a code, a tax ID and notes left alone as they were" ·
  [test](../../server/test/partners.e2e-spec.ts) "empties a code, a tax ID or notes sent as null" ·
  MC-R130
- **A partner is retired, never deleted.** Turning off In use keeps them in
  Partners, marked Retired, and readable on every record that names them;
  turning it on again brings them back. Nobody may delete a partner.
  [ADR-026](../adr/0026-customers-and-suppliers-are-one-table.md#decision--one-partners-table-and-direction-lives-on-the-order) ·
  [ADR-028](../adr/0028-addresses-and-contacts-are-shared-tables-with-an-exclusive-arc.md#consequence) ·
  [test](../../server/test/partners.e2e-spec.ts) "retires without deleting" ·
  [test](../../server/test/partners.e2e-spec.ts) "includes retired partners" ·
  [test](../../client/e2e/partners.spec.ts) "keeps a retired partner in the list" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#retire-a-partner-retire) ·
  MC-1547
- **A retired partner takes no new order.** Raising one, duplicating one,
  or a replacement from an RMA is refused, naming them. New order's
  Partner, a sample's Given to and Plan run's Contract manufacturer do not
  offer them.
  [ADR-026](../adr/0026-customers-and-suppliers-are-one-table.md#decision--one-partners-table-and-direction-lives-on-the-order) ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses a retired partner" ·
  [test](../../server/test/orders.e2e-spec.ts) "refuses to duplicate onto a retired partner" ·
  [test](../../client/src/components/partner-picker.test.tsx) "asks once typing stops, and lists the answer in its order, within what it was given" ·
  [test](../../client/src/production/create-run-dialog.test.tsx) "does not offer a retired partner as contract manufacturer" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#retire-a-partner-retire) ·
  MC-3904
- **A partner still holding goods of ours, or whose goods are still
  here, is not retired.** Turning off In use is refused, naming each lent
  record whose goods are still with them, each consignment record apart
  from the loans, and each borrowed record whose goods are still here,
  and what settles each: take the goods back or close what will not
  come back, report them sold too for goods on consignment, give theirs
  back or record them lost or damaged here; then it retires. A record still to hand over holds
  nothing yet and stops nothing, as a draft order does not, and it can
  still be handed over afterwards.
  [ADR-099](../adr/0099-goods-with-another-party.md) ·
  [test](../../server/test/lent-stock-reads.e2e-spec.ts) "refuses to retire a partner still holding goods lent, or whose goods are still here, naming each record; retires it once each is settled (R10; #307’s 21)" ·
  [test](../../server/test/lent-stock-reads.e2e-spec.ts) "retires a partner whose record is still To hand over, as a draft order does not stop it, and the record still hands over (review 13, K11)" ·
  [test](../../server/test/consignment-reads.e2e-spec.ts) "refuses to retire a store holding goods on consignment and on a loan, naming each record by its kind; a record reported sold whole is named no more (R11)" ·
  MC-4627 · MC-4714
- **A partner's page lists those records** in a section Lent and
  borrowed, for whoever may see stock, as
  [Lent and borrowed's rules](loans.md#a-partners-page) say.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-may-drop-and-when-r14-d4a) ·
  [test](../../client/src/partners/partner-detail-page.test.tsx) "lists the first five of seven lent to them in the list’s order, late first, the heading counting all seven, each row the list’s own card, and See all opening that tab filtered (S22a)" ·
  MC-4634

## Addresses

- **A partner may have any number of addresses, each marked for
  invoices, for deliveries, or both.** An address needs a street line and
  a two-letter country, stored in capitals ("ca" becomes CA); nothing
  checks a postal code, a city or a region. What it is for or the default
  sent as nothing is refused, naming the field, on adding one as on
  editing it; left out on adding, each is no. Editing one, its street line
  or its country sent as nothing is refused the same way.
  [ADR-028](../adr/0028-addresses-and-contacts-are-shared-tables-with-an-exclusive-arc.md#consequence) ·
  [test](../../server/test/partners.e2e-spec.ts) "stores the country uppercased" ·
  [test](../../server/test/partners.e2e-spec.ts) "refuses a null street line, country or flag with a 400 naming it, changing nothing" ·
  [test](../../server/test/partners.e2e-spec.ts) "refuses a yes/no sent as null with a 400 naming it, adding nothing, and one left out takes its default" ·
  [test](../../client/e2e/partner-detail.spec.ts) "adds an address and shows it on the partner" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#addresses-and-contacts-addresses)
- **One address at most is the default; making another the default takes
  it from the first.** A partner may also have none.
  [ADR-028](../adr/0028-addresses-and-contacts-are-shared-tables-with-an-exclusive-arc.md#consequence) ·
  [test](../../server/test/partners.e2e-spec.ts) "demotes the previous default when a second one is set" ·
  [test](../../client/e2e/partner-detail.spec.ts) "moves the default when a second address claims it" ·
  [Help](../../client/src/help/guides/en/partners.md#words-youll-meet-words) ·
  MC-206
- **The default address cannot be retired: make another address the
  default first.** The refusal shows at the top of the partner's page.
  [ADR-028](../adr/0028-addresses-and-contacts-are-shared-tables-with-an-exclusive-arc.md#consequence) ·
  [test](../../server/test/partners.e2e-spec.ts) "refuses to retire the default while it is the only one" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#if-something-is-refused-refused)
- **A retired address stays on the partner's page, greyed and marked
  Retired, and is no longer the default.** The page offers no Edit for it,
  and nothing brings it back.
  [ADR-028](../adr/0028-addresses-and-contacts-are-shared-tables-with-an-exclusive-arc.md#consequence) ·
  [test](../../server/test/partners.e2e-spec.ts) "retires rather than deletes, and clears the default flag" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#retire-a-partner-retire)
- **An invoice bills the customer's default address when invoices go
  there, else their oldest address in use where invoices go.** With none,
  issuing is refused, with a link to the customer for whoever may change
  them.
  [ADR-046](../adr/0046-invoicing.md#decision--snapshots-as-orders-and-movements-already-do) ·
  [test](../../server/test/invoices.e2e-spec.ts) "refuses when the customer has no billing address, with its code" ·
  [test](../../client/src/invoices/issue-invoice-dialog.test.tsx) "links a customer with no billing address to the customer" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#addresses-and-contacts-addresses) ·
  MC-702
- **Deliveries go here changes nothing yet:** no order takes a ship-to
  address from the partner, so no packing slip or invoice prints one.
  [ADR-028](../adr/0028-addresses-and-contacts-are-shared-tables-with-an-exclusive-arc.md#consequence) ·
  no test

## Contacts

- **A contact needs a name, and an email or a phone; the refusal says so
  in the reader's language.** An email must look like one; a phone is
  free text. Main contact or In use sent as nothing is refused, naming
  the field, on adding one as on editing it; left out on adding, the
  contact is not the main one and is in use. Editing one, its name sent
  as nothing is refused the same way.
  [ADR-028](../adr/0028-addresses-and-contacts-are-shared-tables-with-an-exclusive-arc.md#decision) ·
  [test](../../server/test/partners.e2e-spec.ts) "requires an email or a phone, and says so in the reader’s language" ·
  [test](../../server/test/partners.e2e-spec.ts) "refuses a null name, main contact or in use with a 400 naming it, changing nothing" ·
  [test](../../server/test/partners.e2e-spec.ts) "refuses a yes/no sent as null with a 400 naming it, adding nothing, and one left out takes its default" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#addresses-and-contacts-addresses) ·
  MC-R51
- **One contact at most is the Main contact; marking another takes it from
  the first.** Retiring the main contact is allowed and leaves none, since
  nothing picks a contact by itself.
  [ADR-028](../adr/0028-addresses-and-contacts-are-shared-tables-with-an-exclusive-arc.md#consequence) ·
  [test](../../server/test/partners.e2e-spec.ts) "demotes the previous primary when a second one is set" ·
  [test](../../server/test/partners.e2e-spec.ts) "retires rather than deletes" ·
  [Help](../../client/src/help/guides/en/partners.md#addresses-and-contacts-addresses) ·
  MC-206
- **The same person may be a contact at two partners.**
  [ADR-028](../adr/0028-addresses-and-contacts-are-shared-tables-with-an-exclusive-arc.md#decision) ·
  [test](../../server/test/partners.e2e-spec.ts) "allows one person at two partners"
- **A retired contact stays on the partner's page, greyed and marked
  Retired, without Edit or Retire.** Nothing on the screen brings them
  back.
  [ADR-028](../adr/0028-addresses-and-contacts-are-shared-tables-with-an-exclusive-arc.md#consequence) ·
  [test](../../server/test/partners.e2e-spec.ts) "retires rather than deletes" ·
  [test](../../client/e2e/partner-detail.spec.ts) "keeps a retired contact on the page" ·
  [Help](../../client/src/help/guides/en/partners.md#retire-a-partner-retire)

## Finding a partner

- **Partners' Search finds a partner by part of its name, its code or its
  tax ID, the closest first, retired partners included.** A name matches
  with accents, case and punctuation aside, and a Chinese name by its
  characters, its pinyin or its initials, one character being enough.
  The search is kept in the page's address, so Show all in Partners from
  the top bar opens Partners narrowed; Retired then narrows what was
  found, and counts within it. A search that finds nothing says so.
  [ADR-056, amended](../adr/0056-search.md#decision--products-partners-and-the-item-pickers-searched-on-the-server) ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds a partner by part of its name, its code or its tax ID" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "ignores accents and punctuation in a name" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds a Chinese name by characters, pinyin, initials or one character" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "ranks exact, then at the start, then anywhere, then by name" ·
  [test](../../client/src/partners/partners-page.test.tsx) "asks with the address’s search, and lists the answer in its order" ·
  [test](../../client/src/partners/partners-page.test.tsx) "asks again once typing stops, and drops an answer that comes after a newer one" ·
  [test](../../client/src/partners/partners-page.test.tsx) "says nothing matches for an empty answer to a search" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#partners) ·
  MC-3902 · MC-1547
- **Partners lists by name: a Chinese name by its pinyin among the
  others, a name without its accents, and numbers in a name as numbers,**
  "Store 2" before "Store 10"; two of one name in the order they were
  added. A search lists the closest first, and by name within each.
  Every partner picker lists in the same order before anything is typed.
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--what-rides-along) ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "lists by name without a search: a Chinese name by its pinyin among the rest, accents aside, numbers as numbers" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "ranks exact, then at the start, then anywhere, then by name" ·
  partly tested ·
  MC-1547
- **Partners can be narrowed to the customers or the suppliers,** those
  who count as one by the rule above, a search finding among them; any
  other kind is refused. Without it, everyone is listed, marked or not.
  On Partners it is Customers or Suppliers, one at a time, pressed again
  for everyone, kept in the page's address beside the search; Retired
  then narrows what it lists. The kind on shows as a chip under the row,
  its × taking it off; a filter that leaves nobody names the filters and
  the search on, with Show all partners, which clears them.
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--one-rule-in-the-five-places-q12a) ·
  [test](../../server/test/partners.e2e-spec.ts) "narrows the list to the customers or the suppliers by the same rule, hiding no one without it" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "narrows a search to the customers or the suppliers, both holding, the closest first" ·
  [test](../../client/src/partners/partners-page.test.tsx) "narrows to the customers or the suppliers, asked of the server and kept in the address" ·
  [test](../../client/src/partners/partners-page.test.tsx) "says no partner matches for a filter that leaves nobody" ·
  [test](../../client/src/partners/partners-page.test.tsx) "shows Customers or Suppliers as a chip under the row, its × taking it off" ·
  [test](../../client/e2e/exports.spec.ts) "Partners › Choose the Customers filter, then Export: the list narrows, the file holds the same rows with the two columns; the list; Clear the filter" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#partners) ·
  MC-1547
- **Every partner picker finds a partner as Partners does, from the first
  character typed:** New order's Customer or Supplier, the return with no
  purchase's Supplier, a sample's Given to, Receive stock's From and Plan
  run's Contract manufacturer. Before anything is typed it
  lists the partners the form offers, and what a search finds stays
  within them; it says Loading… while it asks, and No matching partners
  only once the answer comes, and what is found is drawn in the two
  groups the next rule describes. Plan run's We make it ourselves stays
  the first row.
  [ADR-056, amended](../adr/0056-search.md#decision--products-partners-and-the-item-pickers-searched-on-the-server) ·
  [test](../../client/src/components/partner-picker.test.tsx) "lists what it is given before anything is typed, and asks nothing" ·
  [test](../../client/src/components/partner-picker.test.tsx) "asks once typing stops, and lists the answer in its order, within what it was given" ·
  [test](../../client/src/components/partner-picker.test.tsx) "says it is loading while it asks, and that nothing matches only from an answer" ·
  [test](../../client/src/components/partner-picker.test.tsx) "names the empty choice in words, as the value and as the first row" ·
  [test](../../client/src/components/partner-picker.test.tsx) "draws what is typed in the two groups, the server’s order kept in each, nothing folded" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "finds a partner by its pinyin" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "finds a partner by its name without accents" ·
  [test](../../client/e2e/orders.spec.ts) "New order › Type “cas”: both groups searched, each under its heading, the closest first; Loading… while it waits, No matching partners for none; Delete the typing" ·
  [Help](../../client/src/help/guides/en/orders.md#raise-an-order-raise) ·
  MC-3904
- **A picker that knows whom to expect puts them first: those who count
  as customers, or as suppliers, under that heading in the list's order,
  everyone else folded into one last row, Other partners with its
  count,** which a tap or Enter opens in place while the list is open;
  with the list closed, Enter sends the form. One other partner alone
  is listed under its heading, not folded, and the others are listed
  opened while the partner chosen is among them. Typing finds anyone, drawn
  in the two groups with nothing folded; when nobody the form offers is in
  the first group, the list is one run with no heading. Nobody is left out
  for what they count as. New order puts the customers first selling and
  the suppliers first buying; the return with no purchase, whoever the
  stock's receipt names, then the suppliers; a sample's Given to, the
  customers; Receive stock's From, the customers for goods Returned and
  the suppliers for any other reason, nobody before Why is chosen; Plan
  run's Contract manufacturer, the suppliers, under We make it ourselves.
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--the-picker-lists-the-likely-first-and-folds-the-rest-q11a-p3a-d2a) ·
  [test](../../client/src/components/partner-picker.test.tsx) "opens the others in place by a tap, under their heading, choosing nothing and staying open" ·
  [test](../../client/src/components/partner-picker.test.tsx) "opens the others by Enter, the keyboard on the first of them, sending nothing" ·
  [test](../../client/src/components/partner-picker.test.tsx) "sends the form on Enter once the list has closed, the folded row last under the pointer" ·
  [test](../../client/src/components/partner-picker.test.tsx) "lists one other partner under its heading rather than folding it" ·
  [test](../../client/src/components/partner-picker.test.tsx) "lists the others opened when the partner chosen is among them" ·
  [test](../../client/src/components/partner-picker.test.tsx) "lists everyone in one run with no heading when nobody it is given is in the first group" ·
  [test](../../client/src/components/partner-picker.test.tsx) "draws what is typed in the two groups, the server’s order kept in each, nothing folded" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "lists one run before a direction, then customers first selling and suppliers first buying" ·
  [test](../../client/src/supplier-returns/no-purchase-return-dialog.test.tsx) "puts whoever the stock was received from above the suppliers, the others folded" ·
  [test](../../client/src/inventory/move-stock-dialog.test.tsx) "puts the customers first under Given to, the others folded" ·
  [test](../../client/src/inventory/receive-stock-dialog.test.tsx) "puts the customers first under From for goods Returned, the suppliers for any other reason, nobody before a Why" ·
  [test](../../client/src/production/create-run-dialog.test.tsx) "lists We make it ourselves, then the suppliers, the others folded" ·
  [test](../../client/e2e/orders.spec.ts) "New order › Choose Selling: the field reads Customer, its list the Customers, then Other partners with its count; Buying switches it" ·
  [test](../../client/e2e/orders.spec.ts) "New order › Open Other partners by Enter, and choose one: the rest listed by name, then the quiet line says it would be a first; Choose another" ·
  [test](../../client/e2e/supplier-returns.spec.ts) "Return to supplier, no purchase order › Open Supplier: the receipt’s supplier first, then Suppliers, then Other partners; a missing supplier said and the field marked; Cancel" ·
  [test](../../client/e2e/inventory.spec.ts) "Send a sample › Open Given to: the customers first, the rest folded, opened by a tap; Cancel" ·
  [test](../../client/e2e/inventory.spec.ts) "Receive stock, Not on an order › Choose Returned, then open From: the customers first; with any other reason, the suppliers first; Cancel" ·
  [test](../../client/e2e/production.spec.ts) "Plan a run › Open Contract manufacturer: We make it ourselves, then Suppliers, then Other partners; Cancel" ·
  partly tested ·
  MC-4502 · MC-4505 · MC-4506 · MC-4507 · MC-4508

## A partner's price lists and document languages

- **A partner may name one list for sales to them and one for purchases
  from them; a line added without a price takes its price from it.** Each
  must be the organization's own, of the right direction and in use. A
  sale to a partner with no list, or a retired one, takes the
  organization's default list.
  [ADR-049](../adr/0049-price-lists.md#decision--which-list-applies) ·
  [test](../../server/test/price-lists.e2e-spec.ts) "refuses a list of the wrong direction, or another organization’s" ·
  [test](../../server/test/price-lists.e2e-spec.ts) "refuses a retired list, and clears one with null" ·
  [test](../../server/test/price-lists.e2e-spec.ts) "falls back to the organization default, and past a retired list" ·
  [test](../../client/e2e/price-lists.spec.ts) "prices an added item from the customer’s list" ·
  [Help](../../client/src/help/guides/en/price-lists.md#give-a-partner-a-list-partner) ·
  MC-601
- **A price list's export writes each price at the list's currency's
  places, never fewer and never rounded:** `12.50` for a CAD price of
  12.50, `0.0125` as it is, and `1250` for yen.
  [ADR-057, amended](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md#amendment-november-2026--inventorys-and-movements-sorts-adr-093) ·
  [test](../../server/test/exports.e2e-spec.ts) "writes every quantity without its padding zeros, 600, 12.5 and 0.0001, and money at its currency’s places" ·
  [test](../../server/src/common/export.spec.ts) "drops the padding zeros of a quantity, and money’s down to its currency’s places" ·
  MC-1558
- **A partner's documents print in its own pair of languages, or else
  wholly in the organization's: never half of each.** A second language
  needs a first, and never the same one; the screen clears the second
  with the first. A change reaches the next packing slip or invoice and
  none already made, and a credit note keeps its invoice's.
  [ADR-054](../adr/0054-languages.md#decision--a-document-prints-in-one-language-or-two-the-partners-choice-else-the-organizations-stored-on-the-document) ·
  [test](../../server/test/languages.e2e-spec.ts) "keeps a partner pair whole, and clears it as a whole" ·
  [test](../../server/test/languages.e2e-spec.ts) "keeps a partner pair whole and never the same language twice" ·
  [test](../../server/test/languages.e2e-spec.ts) "prints a packing slip in the partner pair, else the organization pair, fixed as the box leaves" ·
  [test](../../server/test/languages.e2e-spec.ts) "issues an invoice in the partner pair on the day it is issued, not the day it was drafted" ·
  [test](../../server/test/languages.e2e-spec.ts) "credits in the invoice languages, even after the partner changed" ·
  [test](../../client/src/components/document-language-fields.test.tsx) "shows the default and Nothing else when neither is chosen" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#prices-and-document-languages-settings) ·
  MC-1409
- **A customer may need a number of days left on each lot it is sent,**
  from 1 to 3650, set under Edit and said on its page; emptied, it is
  none, as before. Edit checks it itself: a number outside 1 to 3650, a
  fraction, or an entry the browser cannot read is refused under the
  field, "Type a whole number from 1 to 3650, or leave it empty.", and
  nothing is sent. Picking for its sales then leaves out a lot with
  fewer, as the stock rules say; another field saved leaves it as it is.
  [ADR-052, amended](../adr/0052-calendar-days-are-date-sent-as-yyyy-mm-dd.md#amendment-december-2026--a-customers-minimum-shelf-life-built-adr-097) ·
  [test](../../server/test/shipments.e2e-spec.ts) "keeps the days on a customer, clears them, and refuses none or a fraction" ·
  [test](../../client/src/partners/edit-partner-dialog.test.tsx) "starts from the customer’s days, sends another, and an emptied one as none" ·
  [test](../../client/src/partners/edit-partner-dialog.test.tsx) "refuses Days left outside 1 to 3650, a fraction, or an entry the browser cannot read, under the field, nothing sent" ·
  [test](../../client/e2e/unreadable-entries.spec.ts) "Edit a partner › Type 3e in Days left, then Save: refused under the field, nothing sent; type 30, Save: saved" ·
  [Help](../../client/src/help/guides/en/partners.md#prices-and-document-languages-settings) ·
  MC-620 · MC-4512

## Exporting partners

- **Export writes the partners the list shows, in its order, each with
  one billing address: the default if invoices go there, else the oldest
  in use where invoices go.** It follows the list's search, its customers
  or suppliers, and holds only the retired partners while Retired is
  pressed; History records each export with its filters and its search,
  as the other lists' exports do, its filters after Only: Only Customers,
  Only Suppliers, Only Retired. Retired is recorded only while pressed.
  [ADR-057](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md#decision--csv-export-of-what-the-list-shows) ·
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--one-rule-in-the-five-places-q12a) ·
  [test](../../server/test/exports.e2e-spec.ts) "writes partners with their billing address on one line" ·
  [test](../../server/test/exports.e2e-spec.ts) "writes the partners the list shows: its search and Retired, as History names them" ·
  [test](../../server/test/exports.e2e-spec.ts) "writes whether each partner counts as a customer and a supplier, and follows Customers or Suppliers" ·
  [test](../../client/src/partners/partners-page.test.tsx) "exports what the list shows, its search, Customers or Suppliers and Retired" ·
  [test](../../client/e2e/exports.spec.ts) "Partners › Choose the Customers filter, then Export: the list narrows, the file holds the same rows with the two columns; the list; Clear the filter" ·
  [test](../../server/src/core/audit/audit-words.spec.ts) "reads each of Partners’ filters after Only, in each language" ·
  [test](../../server/src/core/audit/audit-words.spec.ts) "reads a search beside Customers, in each language" ·
  partly tested ·
  MC-1558
- **The file says of each partner whether it counts as a customer and
  as a supplier, Yes or No in the reader's language,** by the rule above
  and what its reader may see.
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--what-counts-is-a-mark-an-order-or-a-run-one-rule-on-the-server-r5) ·
  [test](../../server/test/exports.e2e-spec.ts) "writes whether each partner counts as a customer and a supplier, and follows Customers or Suppliers" ·
  [test](../../server/test/partners.e2e-spec.ts) "sends the marks alone to a reader without orders.view, and no run’s part without production.view" ·
  MC-1558

## Who may do what, and what History keeps

- **Seeing partners takes See customers and suppliers; adding one, Add a
  customer or supplier; and everything else, Edit or retire a customer or
  supplier,** which covers retiring, the two marks, addresses, contacts,
  price lists and document languages. The Owner and an Admin hold all three and a Viewer
  sees; of the templates, Sales holds all three and Finance sees; and
  anyone holds what their roles grant. Controls a person may not use are
  hidden, or greyed as Document languages is, and Price lists shows only
  to whoever may see price lists.
  Another organization's partners are never found.
  [ADR-026](../adr/0026-customers-and-suppliers-are-one-table.md#consequence) ·
  [ADR-080](../adr/0080-job-roles.md#decision--roles-an-organization-makes-from-a-template-or-a-copy) ·
  [ADR-003](../adr/0003-multi-tenancy.md#decision) ·
  [test](../../server/test/partners.e2e-spec.ts) "is readable by a Viewer, which holds partners.view" ·
  [test](../../server/test/partners.e2e-spec.ts) "refuses a Viewer, which lacks partners.create" ·
  [test](../../server/test/partners.e2e-spec.ts) "refuses a Viewer, which lacks partners.update" ·
  [test](../../server/test/roles.e2e-spec.ts) "adds roles together, and takes one away" ·
  [test](../../server/test/partners.e2e-spec.ts) "does not show another organization partners" ·
  [test](../../server/test/partners.e2e-spec.ts) "refuses a partner in another organization" ·
  [test](../../server/test/partners.e2e-spec.ts) "does not reach a partner in another organization" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "never finds another organization's products, items or partners" ·
  [test](../../client/e2e/partners.spec.ts) "hides the create and edit controls from a viewer" ·
  [test](../../client/e2e/partner-detail.spec.ts) "hides every write control from a viewer" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#prices-and-document-languages-settings)
- **An address or a contact is changed only through its own partner:**
  reached through another partner of the same organization, it is not
  found.
  [ADR-028](../adr/0028-addresses-and-contacts-are-shared-tables-with-an-exclusive-arc.md#decision) ·
  [test](../../server/test/partners.e2e-spec.ts) "refuses an address reached through the wrong partner" ·
  partly tested
- **History keeps who added or changed a partner, and who added, changed
  or retired one of its addresses or contacts, and when, all on the
  partner's own History; and each export of the list, with how many rows,
  its filters and its search. Never what was typed into a partner, an
  address or a contact.** A partner's adding keeps both marks as added,
  Customer and Supplier, Yes or No; a change of a mark says which, from
  and to; a mark saved as it was says nothing.
  [ADR-018](../adr/0018-audit-log.md#decision--never-record-the-request-body) ·
  [ADR-026, amended](../adr/0026-customers-and-suppliers-are-one-table.md#decision--two-marks-which-put-a-partner-first-and-refuse-nothing-q10a) ·
  [test](../../server/test/audit-coverage.e2e-spec.ts) "audits every write route, or says why not" ·
  [test](../../server/test/partners.e2e-spec.ts) "sets and clears a mark, and History says which, from and to" ·
  [test](../../server/test/partners.e2e-spec.ts) "keeps both marks as added in the created entry, Customer Yes and Supplier No" ·
  partly tested
