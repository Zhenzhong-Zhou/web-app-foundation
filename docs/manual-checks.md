# Manual checks

What a person checks by hand before a release, after a feature lands, and in
the end-of-milestone walkthrough. The automated suites prove the rules hold;
this list proves the app makes sense to someone using it, which no test can.

Each check has an id (`MC-…`) so a commit, an issue or a release note can
point at one. Tick them in a copy of this file or in the release issue, not
here: this file is the list, not a record of one run.

## Keeping it current

The rule, also in `docs/conventions.md`: **a commit that changes what a
person sees or a rule they work under updates this file in the same
commit.**

- **A new feature** adds its checks to the section it belongs in, or a new
  section.
- **A fixed bug that a person could have noticed** adds a check under
  *Regressions* with the issue number, so the walkthrough looks at it again.
- **A changed rule or policy** (a refusal, a limit, a permission, a default)
  rewrites its check. Delete what no longer holds rather than marking it
  old; git keeps the history.
- **A known limitation** goes in the release notes, not here. Check what the
  app should do, not what it can't yet.

## Before you start

From `server/`, on a fresh dev database:

```bash
npm run migrate && npm run seed && npm run seed:demo
```

Then `npm run start:dev` in `server/` and `npm run dev` in `client/`. Sign in
as the demo Owner the seed prints.

The demo leaves known numbers to check against:

- **BF-2609**, the ingredient lot, valued at **1900.00 CAD**.
- **FOC-2609-01**, the batch made from it, costed at **1292.00** over **980**
  bottles: **1.318367** each.
- **SO-DEMO-2**, priced from the **Wholesale CAD** list, the organization's
  default; its 500 on two places of Main, 338 able to ship, 162 held for
  **SO-DEMO-1** and 38 of **FOC-2510-01** expired, costed at **1.2000**
  each, with a **picking note** and **Print 1** of its pick list, from Main,
  whole site, listing the 338 and saying the 162 could not be picked
  (ADR-097).
- **SO-DEMO-1**, with an RMA received and credited.
- A voided shipment.
- **PO-DEMO-2**, bought in USD at a rate of **1.37**.

Around those, for the screens rather than the figures: a dozen more items,
lot **ELD-24A** expiring in 20 days and **PRB-0731** in 60 (red and amber
expiry chips), **THE-0915** waiting for a cost (PO-DEMO-5), **PO-DEMO-4**
partly received and mixing kilograms with bottles, run **CALM-RUN-01**
released and **CALM-RUN-02** planned, **SO-DEMO-3** a draft started six
days ago, **SO-DEMO-4** cancelled, **SO-DEMO-5** shipped with its invoice
in draft and a closed RMA, its vitamin D 30 from each of two lots,
**SO-DEMO-6** with a voided invoice and its full
credit note, **PO-DEMO-6** with a line closed short, a discontinued product
and a retired partner. Every state the redesigned screens draw (ADR-055) has
one example among them.

For what a partner counts as (ADR-026, amended for #818), nobody ticked
the demo's older partners, so each counts from its orders; around them,
**Granville Island Apothecary** is ticked a customer and **Fraser Valley
Labels** a supplier, no order naming either, **Okanagan Capsule Works** is
a supplier by its one planned run, **OKANAGAN-WO-1**, alone,
**Kitsilano Wellness Studio** a customer by its confirmed sample,
**SO-DEMO-14**, alone, and **Burnaby Herbal Exchange** both, by
**SO-DEMO-16**, a confirmed sale, and **PO-DEMO-19**, a confirmed
purchase. **Prospect Health Foods**, the **Coopérative des pharmacies
indépendantes du Bas-Saint-Laurent**, whose only order is the draft
SO-DEMO-3, **Davie Village Pharmacy**, whose sale **SO-DEMO-15** was
confirmed and then cancelled, and **Abbotsford Contract Packaging**, whose
run **ABBOTSFORD-WO-1** was cancelled, count as neither (MC-4510,
MC-4511).

Around those, a team of nine, whose addresses the seed prints; each signs in
with the demo password. **Anika Sharma** is a second Owner; **Daniel
Okafor**, **李静**, **Marc-André Gagnon**, **王建国** and **Sarah Chen** are
Admins, Sarah promoted from Viewer; **Chloé Tremblay** is a Viewer; **Tom
Becker** holds **Warehouse** and **Fatima Haddad** **Sales**, two roles the
Owner made from templates (ADR-080), and Fatima has never signed in. Each record
above has its creation in History, by the Owner, and what the team did is in
History as theirs: the **Richmond warehouse**, with zones, an aisle,
shelves, a fridge and a **Quarantine**; **MAGCAP** in three sizes;
**PO-DEMO-7** bought in euros, and **PO-DEMO-9** three days late, priced
from **Lakeshore Packaging 2026**; **PO-DEMO-11** confirmed and waiting to
be received, melatonin in lots; lot **VC-0301** expired and quarantined;
**SLEEP-BLEND-01** issued from hand-picked lot **CHA-0522**, and
**SLEEP-60-01** made in two outputs, 970 of 1000; a draft second version of
the Calm recipe; **CALM-RUN-03** cancelled; a licence expiring in 6 days and
one lapsed; **SO-DEMO-7** priced from **Co-op members CAD**, with an RMA to
replace two bottles; **SO-DEMO-8** invoiced in US dollars; and **Retail CAD
2025** retired. Exchange rates, price lists and issuing invoices are the
Owner's, as the roles allow.

Last, eleven reorder points, set by the Owner, which Reorder counts
**All 11 · Low stock 8 · Out 2** (ADR-085): **VITC-100** out, lot **VC-0402**
past its date too and left on the shelf; **MAGCAP-SAMPLE**, sample bags
made twelve from a bottle by **MCS-RUN-01** at the **Office**, 12 of 36;
**ELDER-250**, 58 of 96 up to 192, with **PO-DEMO-12** five days late and
**SO-DEMO-9** and **SO-DEMO-10** needing it; **OMEGA3-90** drafted by
**PO-DEMO-13**; **D3-1000-120**, bought 48 at a time, suggesting 2 × 48;
**SLEEP-60CT**, made, 970 of 1,200; **CARTON-24** under its point on the
shelf, kept above it by what is on its way; **BOTTLE-90** enough, half of
it issued to CALM-RUN-01 and left out; **ZINC-60** discontinued; and two
of **MAGCAP**'s three sizes, **MAGCAP-120** low, 60 of 100, bought 24 at a
time, and **MAGCAP-240** out, its 48 moved by 王建国 into Richmond's
**Quarantine**, cartons crushed in delivery, so one item has a code low
and one out (ADR-093, R23). Each of the eleven is named in English,
French and Chinese, so the list reads whole in every language.

Then the items sorted for Items (ADR-092), by Daniel, after everything
above: **14 categories**, two levels deep (Vitamins and minerals, Mind and
sleep, Immunity and digestion, Bottling and shipping, and Plant and
cleaning, which holds its two items directly), named in the language the
organization writes its documents in, since a category has one name. Of
the 25 items, 21 sit in one; **BLEND-FOCUS**, **BOTTLE-60**,
**MAGCAP-SAMPLE** and **CALM-SAMPLE** sit in none. **CALM-SAMPLE** is the
Samples tab's one item and holds no stock, and every type has an item.
Among the products, **VITC-100** and **Magnesium bisglycinate capsules**
are Out, the second "Out · 1 of 3 codes", and the rest of the eleven
reorder points leave several Low. Equipment is **EQ-CAPFILL-01**, received at
18,500.00 CAD and left out of stock value (MC-802).

For Inventory's screens (ADR-093), nothing is set up by hand; the seed reads
each of these back and stops if one is gone. **D3-B02** is in two places, 80
on Main's **Shelf** and 40 on Richmond's **Shelf 1-B**, as are **THE-0812**,
**ASH-0601** and **MAG-0703**, and **FOC-2609-01** is in four. **VC-0301**
is expired in Richmond's **Quarantine**, and **VC-0402** past its date on its
shelf, so **VITC-100** has 72 on hand and none usable. **BOTTLE-90**,
**ASH-EXT-5**, **THEANINE** and **MAG-GLY** have stock issued to
**CALM-RUN-01**, 1,000, 15, 5 and 20, which Free leaves out. **FOCUS-60CT**
has 538 held for its confirmed sales, **SO-DEMO-1** and **SO-DEMO-2**, Free 0
and 162 short, and 49 more not usable, 11 in Retention and Returns and 38
of **FOC-2510-01**, past its date in the Blending room; **ELDER-250**
holds 60 of its 70, Free 10, not short. Coming reads **ELDER-250**'s 48
(**PO-DEMO-12**) and **CARTON-24**'s 240 with their days, both late, and
**CALM-90CT**'s 1,000 from the released run, with none. **SLEEP-60CT** and
**MAGCAP-SAMPLE** are made and have a reorder point. **VITC-100** was
**VITC-90**: its first order, **PO-DEMO-8**, and its two receipts say
VITC-90, and the rest of its ledger VITC-100, since 王建国 corrected the
code once its first lots arrived. **D3-1000-120**'s **D3-C07**, 20 on Main's
**Shelf**, has no expiry, so it lists after **D3-A11** (70 received) and
**D3-B02** there. **MAGCAP**'s page lists **MAGCAP-240** first, out with 48
not usable at a place not available, then **MAGCAP-120**, low; the seed reads
both back.

For Movements' screens (ADR-093), the same: the seed reads each back and
stops if one is gone. **SO-DEMO-5**'s 60 vitamin D left as 30 from
**D3-A11** and 30 from **D3-B02**, two movements of one order and one
quantity that only their lot tells apart (R13); the 48 of **VC-0301** and
the 48 of **MAGCAP-240** were moved into Richmond's **Quarantine**;
**THE-0915** is the lot waiting for a cost; and a confirmed order stands in
each state of what has come or gone, #605's label: purchase orders
**PO-DEMO-11** not received, **PO-DEMO-4** partly received, and
**PO-DEMO-5** all received (**PO-DEMO-6** too, its short line counting as
done), and sales **SO-DEMO-9** not shipped, **SO-DEMO-1** partly shipped and
**SO-DEMO-6** all shipped.

For lots (ADR-094), the same again: the seed reads each back and stops if
one is gone. **BOTTLE-A60**, the amber bottle, tracks no lots and holds 1,500
at two places, 900 on Main's **Shelf** and 600 in the **Blending room**, so
its page offers Start tracking lots… with both places in its question.
**K2-60CT**, vitamin K2, holds lots of every kind: **K2-2609**, 200 bought,
20 shipped to **Northside Pharmacy**, with 80 moved into **K2-2609B**, 30 of
which went to **Harbour Health**, who never received K2-2609 (MC-908); the
first two codes the lot series made, ending -1 and -2: the first received
as opening stock, its expiry not known yet and no supplier's lot, so
Details to add lists it with both marks, and the second a sample from the
supplier carrying its supplier's lot **Hx-2609** (MC-909); and a receipt of
each other reason with no order, **K2-2601** returned by Northside Pharmacy
and **K2-2610** under other, with its note.

**B12-60CT**, vitamin B12, holds a lot whose code was corrected and two
returns (ADR-094 amended, R8, R16): **B12-2609**, 150 bought on
**PO-DEMO-16** into a code the lot series made, ending -3, 40 of it
shipped to **Northside Pharmacy** on **SO-DEMO-13** under that code, then
the code corrected to B12-2609, saying why, and 20 more shipped under the
new one, so its page reads "was L-2026-…-3", its recall list names
Northside twice, one row "shipped as" the old code, and Stock finds it by
either code; 5 "Returned" into B12-2609 with no order, which landed at
its lot's average, 4.20, and reads "Received, at the lot's average" in its
cost history (MC-806); and **B12-2610**, 20 opening stock with no price
and 2 of them "Returned" by Harbour Health, both waiting for a cost on
Stock value, the return taking one (MC-806).

For goods sent back to a supplier (ADR-098, R11) and for Receive (#712),
the seed reads each back and stops if one is gone. **PO-DEMO-17** bought
four tracked items of their own, **ZN-25MG** 120, **SE-200MCG** 80,
**IOD-150MCG** 60 and **CU-2MG** 90, received whole, ZN and IOD on Main's
**Shelf**, SE and CU in the **Blending room**, each into a lot of its own
(**ZN-2609**, **SE-2609**, **IOD-2609**, **CU-2609**). Three returns stand
on it: **SR-000001** open, 12 of ZN-2609 damaged, its goods on a shelf
marked available, so its page says how many a sale could still pick and
offers Move…; **SR-000002** waiting for the supplier, 20 of SE-2609, the
supplier's number **RMA-48213**, Purolator, **PUR-7301-2288**, collected by
Marcus Webb, shipped back nine days ago, so To suppliers lists it with its
wait; and **SR-000003** closed, 15 of IOD-2609 wrong item, answered with
credit note **CN-20418** for 64.80 of the 72.00 expected, "Restocking fee of
10%". **PO-DEMO-18** is the same four items again, 200, 150, 100 and 120,
confirmed and not received, so Receive has four tracked lines to take, each
item already kept in the place its stock sits in (MC-4412).

For goods with another party (ADR-099, R11), the seed reads each back and
stops if one is gone. **PO-DEMO-20** bought four items of their own, all on
Main's **Shelf**: the elderberry gummies **GUM-ELD-30**, 300, lot
**GE-2609**; the vitamin C gummies **GUM-VC-60**, 200, in **GV-2609**, 80,
expiring in 100 days, and **GV-2611**, 120; and the equipment
**DISPLAY-STAND**, 6, and **EQ-SEALER-01**, 2. Every lot expires after the
90 days Expiring soon counts, so its figures stay as they were. Seven lent
records stand on them: **LN-000001**, 40 gummies and 2 stands with
**Northside Pharmacy**, due 3 days ago after its day moved once, 25
gummies back Good and 3 Damaged into Returns, so Partly back, and the only
lent record late; **LN-000002**, the sealer for repair at **Okanagan
Capsule Works**, their number **REP-4471**; **LN-000003**, 24 gummies and 2
stands with Priya, our own people at a trade show booth; **LN-000004**, 24
of vitamin C for **Harbour Health**, still to hand over, the lot GV-2611
asked for; **LN-000005**, 20 of GV-2609 with **Granville Island
Apothecary**, due in 130 days, the lot's day in 100, so Hand over did not
propose it; **LN-000006**, closed, 10 gummies for **Kitsilano Wellness
Studio**, 6 back, 3 handed out as samples and 1 lost; and **LN-000007**,
cancelled, for **Davie Village Pharmacy**. Three borrowed records, in
words, kept in the Blending room: **BW-000001**, a moisture analyser and
calibration weights from **Pacific Extracts**, their number **Loan 7731**,
due 5 days ago, the only borrowed record late; **BW-000002**, a label
printer and rolls of labels from **Burnaby Herbal Exchange**, its day moved
once, 2 rolls given back in two parts and 1 lost; and **BW-000003**,
cancelled, from **Fraser Valley Labels**. Home's two tiles, shown, read
"4 · 1 late" and "2 · 1 late".

For goods on consignment (ADR-099, amended, R12), the seed reads each
back and stops if one is gone. **PO-DEMO-21** bought two items of their
own, all on Main's **Shelf**: the ashwagandha gummies **GUM-ASH-60**,
200, in **AG-2609**, 80, expiring in 100 days, and **AG-2611**, 120; and
the elderberry syrup **SYR-ELD-250**, 150, lot **ES-2611**. Every lot
expires after the 90 days Expiring soon counts, so its figures stay as
they were. **Kerrisdale Natural Health**, a customer who asks 120 days
left on a lot, with the sale list **Retail stores CAD** and a billing
address, holds three consignment records: **CSG-000001**, 80 gummies, 60
of AG-2611 and 20 of AG-2609 chosen by hand, which the store's minimum
would leave out, and 24 syrups, with its next report due 6 days ago, the
only consignment record late, 30 gummies and 10 syrups reported sold on
the store's report **KNH-0412**, the sale shipped and its invoice in
draft; **CSG-000002**, 30 gummies still to hand over, so Hand over
proposes AG-2611 and leaves AG-2609 to be chosen by hand; and
**CSG-000003**, closed, 12 syrups, 9 reported sold on **KNH-0388** and 3
taken back. **Granville Island Apothecary**, which holds the loan
LN-000005 too, holds **CSG-000004**, 20 syrups, its next report due in 5
days. The tab reads "3 open" and Home's late line "1 consignment record
past its report day"; Home's two tiles for loans are as they were.

Keep a second browser profile, or a private window, for one of the team or
a second organization.

---

## 1. Accounts and access

- **MC-101** Register a new account and organization. The verification email
  arrives (Mailpit locally), and its link verifies the account.
- **MC-102** Sign out, sign in. A wrong password is refused with the same
  message as an unknown email: the form never says which one was wrong.
- **MC-103** Forgot password: the email arrives, the link sets a new password,
  and the old one stops working.
- **MC-104** Account → Devices lists this session. Signing out another
  session from here ends it in the other browser on its next request.
- **MC-105** Change password from Account. Other sessions end.
- **MC-106** Members: invite a second user as a viewer. The viewer can see
  stock and orders, but has no buttons for what it may not do, and a direct
  URL to a settings page shows "not allowed" rather than an empty page.
- **MC-107** The last Owner cannot be removed or demoted; the app says why.
- **MC-109** Invite an Admin, accept in a private window, and sign in as
  them. They can manage members and invite, but changing or removing the
  Owner is refused.
- **MC-108** A second organization, in the second profile, sees none of the
  first's products, partners, orders, lots or audit entries, even by pasting
  a URL from the first.

## 2. Catalogue and places

- **MC-201** Items, at `/items` (`/products` and its pages send there, with
  their query): Add item asks What is it? first, the six types each with
  a line in everyday words, each named for one item (Raw material,
  Matière première; #548). From the Raw materials tab Raw material is
  chosen; from All none is, and Add item then says "Choose what it is."
  under the types and adds nothing. Under Code a line says it is the
  organization's own code, unique in it, not a barcode, its example the
  chosen type's: VITC-100, RM-VITC, PK-BTL90, SUP-GLV100, VITC-S10 or
  EQ-CAP-01. Add a product, a raw material in a
  category, and packaging in kg: each time the new item's page opens in
  the form's place, the message says Added "…", and Back returns to Items
  as it was. A code already in use is refused under Code, naming the item
  that has it and asking for another, with a link that opens that item,
  in English, French and Chinese.
- **MC-202** A variant's code can be edited inline; leaving the field saves
  it (Escape does not cancel), and a code in use is refused, naming the
  item that has it.
- **MC-203** Add item offers Track lot numbers and expiry for every type
  but Equipment, a line under it saying each delivery and run then
  records its lot and expiry, and that it can be started later, from the
  item's page, but never turned off; Add variant says the same under its
  switch. Choosing Equipment takes it away and says instead that
  equipment is not tracked by lot and is not stock value. Once added, the
  item's page turns lot tracking on only by Start tracking lots… (MC-327),
  and no screen turns it off.
- **MC-204** Locations: a site with bins under it. Stock goes only into a
  place with nothing under it; a place holding stock cannot take children,
  so moving a location under one that holds stock is refused.
- **MC-205** Mark a bin unavailable (returns, retention). Its stock still
  shows on Inventory, but it is not counted as available and nothing ships
  or is picked for production from it.
- **MC-206** Partners: a partner with two addresses. Setting one as the
  default billing address unsets the other; the primary contact behaves the
  same way.
- **MC-207** Items from the menu opens on Products, its tabs in order
  with their counts: Products, Raw materials, Packaging, Supplies,
  Samples, Equipment, All. A tab reads that type, keeping the search, the
  category and the sort, and the address says which (`?tab=material`);
  Back from an item returns to the same tab. In an organization with no
  products but raw materials, Items opens on Raw materials, and a type
  with no items has no tab. At 820 px the first three show, with the open
  one, and the rest are under More with their counts, never a sideways
  scroll; at 390 px the tabs are one select, "Type", reading "Products
  (…)". Show all in Items from the top bar opens All with a chip,
  Discontinued included, whose × hides them again.
- **MC-208** Items' rows: the cover, or the type's icon with no image;
  the name in bold with its code in grey under it, "3 variants · …"
  where there are several, and the code alone where there is one, in
  Chinese too; the category's path (Vitamins and minerals ›
  …), or Uncategorised for BOTTLE-60; the stock on hand, right-aligned
  and underlined as a link,
  VITC-100 reading Out and another product Low in Reorder's words and
  colours, MAGCAP "Low · 1 of 3 codes"; and Last changed. On All, each row's type is a word at the
  end of its grey line, "VITC-100 · Product", beside its icon (#548). The name alone opens the item; a click elsewhere on the row opens nothing, the row tinted under an arrow pointer;
  clicking its stock opens Inventory for that item alone, every variant
  in every location (on a touch screen its link is a fingertip tall, so
  a near miss does not open the item), with a chip "Item: …" whose × shows all stock again,
  and Back returns to Items as it was; for an item with no stock, it says
  "… has no stock yet." by the item's name. At 390 px each row is a card: the
  name, its code and category on one line, then the stock and its status;
  the stock and its status open Inventory for the item alone, as the
  wider row's number does, and the name, a fingertip tall, opens the
  item; nothing else on the card does.
- **MC-209** Items sorts by Name (A to Z first), Category, On hand
  (least first) and the date: a header again reverses it, and focus
  stays on the header pressed from the keyboard. The date column's menu
  switches it to Date added, newest first, and the column shows the date
  sorted by. The sort stays in the address. At 390 px Filters opens a
  sheet from the bottom, which a screen reader names Filters and sort,
  with the category, Sort (On hand, least first;
  Last changed, newest first; Date added, newest first) and Discontinued
  with its count; Clear resets them and Show closes it. Clear and Show
  sit in a footer, a line above it, that stays at the sheet's foot as
  its fields scroll; at Larger text, in 中文 too, on Movements' sheet,
  Done is whole on the screen, and Location follows the find box with
  the sheet's usual gap, no blank band (review 9).
- **MC-210** Items' category filter reads All categories, then the tree
  with each category's count on the open tab, Uncategorised with its own
  count (BOTTLE-60 among them on Packaging), and Manage
  categories at its foot; once one is chosen, its box shows the name
  alone, without the count. With a screen reader, each category is read
  by its path and count ("Packaging › Bottles, 2 items"), as each form's
  Category reads it by its path. Choosing Vitamins and minerals lists its items
  and those of the categories under it, a chip names it, and its × shows
  every category again. Once the last uncategorised item is moved,
  Uncategorised says every item of the open tab's type has a category
  (on All, every item), with Show all items. A search reads each tab's count again; with none
  on the open tab, the list says how many match on another tab, with
  "See in …" opening it and Clear search.
- **MC-211** Items' list, past fifty (the volume database's): Showing 50
  of …, then Show 50 more adds the next fifty below with focus on the
  first new row. With the network turned off in the browser's tools, Show
  50 more keeps the rows shown and says the next 50 could not be loaded,
  with Try again; a reload with the network off shows only the list's
  part failing, with Try again, the tabs' counts reading "—". Signed in
  as a Viewer, a line in Add item's place says whom to ask, and in an
  organization with no items the list says only "No items yet.", never
  to add some.
- **MC-212** Items, as the demo Owner: a check box leads each row, and
  the header's ticks every row loaded; clicking a box does not open the
  item. Ticking shows a bar, "3 selected", with Set category, Discontinue
  and Clear. Set category asks which, from the whole tree or None
  (Uncategorised), with nothing chosen at first; choosing the category
  they are all in says so, and Move waits for another; Move reads
  the list again and says "Moved 3 items to …" with Undo, focus on Undo.
  Undo puts each back as it was, and each item's History shows its
  category from and to. Discontinue runs at once, "Discontinued 3
  items", with Undo; on the Discontinued chip it is not offered. The
  message goes about 10 seconds after neither focus nor the pointer is
  on it. Another tab, a search, a filter or a sort clears the ticks. At
  390 px each card has its box before it, and once one is ticked the bar
  offers Select all shown, which ticks every card loaded. As a Viewer there are no boxes.
- **MC-213** Settings › Categories (`/settings/categories`), as the demo
  Owner, from Items' category filter, Manage categories; the rail's
  Settings group has no Categories link: the tree, each category under
  its parent with its items, those under it counted ("12 items"), and
  Actions on each row. Add category asks its name and Under, None (at the
  top) or any category; a name already used beside it is refused, saying
  to choose another. Actions › Rename renames it; Actions › Move lists
  every category but itself and those under it, and Move waits until
  another place is chosen; a category added or moved more than 10
  levels deep is refused, saying to choose a place higher up. Actions › Delete on a category holding items
  or categories says under its row how many of each and to move them
  first, and deletes nothing; on an empty one it asks first, then the
  row goes and focus is on the page's title. History records each
  change by the category's name. Back returns to Items as it was. As a
  Viewer the tree has no Actions and no Add category, and a
  line says whom to ask. In French and Chinese every word is translated.
- **MC-214** An item's page, as the demo Owner: under its name, its type
  in the singular and its category's path ("Packaging · Bottles › Caps",
  "Raw material · Herbs", in Français « Matière première · … »; #548), or
  Uncategorised. Edit item (Modifier l’article, 编辑物品; #594), named
  apart from a variant's Edit, which a screen reader hears as "Edit
  variant MAGCAP-60", opens with its base name, description, category
  and type; each type is named in the singular with Add item's line
  under it, and the type says
  the item then shows under its new type, its stock, lots and History as
  they are. Change the
  type and the category and save: "Moved to Packaging." (a save that
  keeps the type says "Item saved"), the line under the name
  follows, Items shows it on its new tab, and History records the type
  and the category from and to. Emptying the name is refused under it.
  As a Viewer there is no Edit. Its Names in other languages table's
  item row reads Item and the name it was added with, and nothing more.
- **MC-215** The item pickers, as the demo Owner, put the task's types
  first, each under its name, and every other item after them under
  Other items, each item's type at the end of its row. Raise an order,
  Selling: `focus` in Item lists FOCUS-60CT under Products and
  BLEND-FOCUS under Other items, still there to choose, and `calm` lists
  CALM-SAMPLE under Samples, after Products; a draft sale's Add an item
  and a sale's price list's Add a price do the same. A recipe's Add
  component lists Raw materials, then Packaging, first; Plan a run's
  Making, Products first. Buying, Receive, a reorder point's Item and
  Movements' Item put none first: Products, Raw materials, Packaging,
  Supplies, Samples, Equipment, each under its name. Each option and
  the field once one is chosen read the name first, then the code, grey
  in the list: Focus 60ct · FOCUS-60CT; `FOCUS-60` typed still finds it
  (#563). At 390 px, on Raise an order's line, an item's type sits under
  it. In French and Chinese
  the headings are the tabs' names, with Autres articles and 其他物品.
- **MC-216** The Items guide, as the demo Owner, on Items: Help opens
  Items' guide, its sections The types, Find items, What a row shows,
  Where it stands, Categories, Add an item, Change several at once, Variants, images and
  names, Write its recipe, One product for two markets, Words you'll
  meet and If something is refused. One product for two markets says one
  item with a variant per market, each with its own code, recipe,
  licence and names; a formula changed over time is a new recipe version
  on the same code; barcodes come later.
  Its first paragraph says once that Code is what other systems call a
  SKU. The six types are named as the tabs are, and Supplies says Chinese
  accounts call them 低值易耗品. Each button it names is on the screen
  under that name: Add item, What is it?, Set category, Discontinue,
  Undo, Manage categories, Add category, Edit names. Settings › Categories
  and an item's page open the same guide, and the empty list's Learn more
  opens Add an item. In Français the title is Articles, the first
  paragraph says UGS ou SKU and Supplies is Fournitures; in 中文 the title
  is 物品, the first paragraph says SKU and 耗材 is 账上的低值易耗品.
  Variants, images and names says, with the items named in a language
  (MC-1425), that its column comes first in Names in other languages,
  each row's own name in it marked Item's own name, never Missing, with
  no field for it in Edit names, and that a screen or a picker names an
  item in the language its reader uses; before a language is set, the own
  name shows in every language with none of its own. Add an item's third
  step says the name's field names the language, Words you'll meet has
  Own name, and its link to Organization opens Documents. In Français the
  column says Propre nom de l'article; in 中文, 物品本身的名称.
  Home's Getting started, Inventory's and Orders' lot steps, Licences' and
  Production's guides say item, article and 物品, never product, produit
  or 产品.
- **MC-217** One product for two markets, as the demo Owner: Items
  lists Focus with two variants, FOCUS-60-CA and FOCUS-60-CN. Its page
  names FOCUS-60-CN 专注胶囊 60 粒 in Chinese, and each variant has its
  own recipe: FOCUS-60-CA under Health Canada's 80045678, FOCUS-60-CN
  under SAMR's 国食健注G20260123. Vitamin D3 1000 IU, 30 softgels has
  VITD-30-CA and VITD-30-EXP, each with a recipe under the one licence
  80076543, both using BOTTLE-30, the first LABEL-VITD-CA and the second
  LABEL-VITD-EXP.
- **MC-218** *(ADR-093, #590, #570)* Items' stock, as the demo Owner.
  VITC-100's row reads 72 each with "72 not usable" under it and Out;
  Magnesium bisglycinate capsules reads its on hand, "48 not usable" and
  "Out · 1 of 3 codes" (« Épuisé · 1 sur 3 codes », 缺货 · 3 个编码中
  1 个). The number still opens Inventory for the item alone; the status
  opens the item's page at Where it stands, focus on its heading, with
  Back to Items as it was. A Low stock chip sits before Discontinued with
  its count in items, "Low stock · 2 items" (« Stock bas · 2 articles »,
  库存不足 · 2 个物品; 108a), the items low or out, ?low=1 in the address, kept by a
  reload and Back; its count is the number of items among Reorder's Low
  stock rows, MAGCAP counted once for its two codes. At 390 px the chip
  is in Filters, each card's status opens Where it stands, and with
  touch the number, the status and, on an item's page, a variant's code
  are each at least 44 px tall.
- **MC-219** *(ADR-093, R8)* Where it stands, as the demo Owner, first
  under the item's title; arrived at from a link, focus is on the title
  (Back or a reload leaves it to the browser). An item with one code
  holds the title inside its card, Change reorder point and Buy on its
  line, the status under it; one with several, such as MAGCAP, has the
  title above the cards, each titled by its code. The five figures are
  tiles, five in a row at 1366 px, two at 820 px, a list at 390 px; Left
  below zero in red. ELDER-250's page: Low, "58 left · reorder at
  96"; On hand with what is not usable and why, or "all usable"; Free
  with "what you can still promise"; Held 60 "for 2 confirmed orders",
  SO-DEMO-9 and SO-DEMO-10 listed oldest first, each a link; Coming with
  PO-DEMO-12, its day and "late"; Left with "70 usable + 48 coming − 60
  for orders"; By place and lot, each lot's code a link to its trace,
  its expiry as Stock's chip, each lot's Actions the lot's menu as on
  Stock (Move…, Ship out…, Send sample…, Correct the count…, Edit lot
  details…, Trace lot, Movements), whose Move… lists every other place
  under To (the places are read as Move… first opens, not on arrival),
  and whose Movements opens Movements for that lot, Back returning to the
  page. Under it, Latest movements: the code's five newest, When, In,
  Out, Balance, Reason, From → to, Lot, For and By, the newest's Balance
  its On hand, and All movements of ELDER-250, which opens Movements for
  the code, Back returning to the page; CALM-SAMPLE, never received, has
  none. Change reorder point opens the point's dialog filled in,
  and Escape returns focus to it; Save closes it, and Low with its "left
  · reorder at" line shows the point saved; Buy 134 each, its number with
  its unit (#640), opens New order, a purchase,
  with ELDER-250 and 134 filled in, nothing saved. SLEEP-60CT's page
  has Make 230 each instead, which opens Plan a run filled in. OMEGA3-90 says
  it is in a draft already. MAGCAP's page lists MAGCAP-240 first, out,
  "48 not usable: at a place not available", its lot in Quarantine
  marked "Not usable: a place not available", then MAGCAP-120, low, Buy
  48. From Stock, FOCUS-60CT's "162 short" opens its page with focus on
  Held, "162 short: orders want …" under Free, its last order the one
  short; "… left · reorder at …" opens it at Where it stands. An item
  with nothing on hand and no point, such as CALM-SAMPLE, says "None on
  hand, nothing coming." with Set a reorder point and Receive stock. In
  French the section is État du stock, in 中文 库存情况, and 现有不可用
  names its reasons 已过期, 已领用 and 不可发货; Free reads 可分配, never
  可用 alone, and the line and its sum 预计剩余, where Reorder's box and
  Today read 预计剩余 too, never 剩 or 预计可用.
- **MC-220** *(ADR-093, ADR-080; review 3, 115)* Where it stands by permission. As
  Fatima Haddad (Sales), with no `locations.view`: ELDER-250's page
  lists "Usable lots", each with how many places hold it, and any not
  usable as one line, no place named, then, once a page, "Warehouses,
  zones and bins are hidden: your role can't see them. An Owner or
  Admin can change that."; with no Actions and no Change
  reorder point; Held's orders are listed, and Buy 134 each is there.
  SLEEP-60CT's page lists no run under Coming, and in Make's place a
  line says her role does not include planning runs, and whom to ask. As
  Tom Becker (Warehouse): By place and lot with each lot's Actions, and in Buy's place
  the line for buying. A role made with `products.view` alone sees no
  Where it stands section, and nothing says it is missing.

## 3. Stock

- **MC-301** *(ADR-093)* Inventory's Stock shows one row per code, 50 at a
  time, by the item's name. Show 50 more continues with no row repeated or
  skipped, and the filters and the search apply to the whole list, not
  only the rows on screen (ADR-051). The Location filter reads Everywhere
  in its box until a place is chosen, never a blank box (#274), and lists
  the places stock sits in under their warehouse; Partout in Français,
  全部存放地点 in 中文. With the places' read failing (DevTools → Network,
  block `locations`), Stock says it could not read them, with Try again,
  never "Add a location", and keeps `?locationId=` in the address. At
  820 px, Held and Coming leave the table, and a row opened to its places
  and lots keeps each cell under its header: a lot's expiry under Expires
  first, its Actions under Actions, nothing scrolling sideways; Reorder's
  opened row too. At 320 px, in Français and at Larger text, an expiry
  chip's words wrap rather than end in "…", its date under it, and « Il en
  reste … · point de commande … » wraps beside its chip on Stock's and
  Reorder's cards; on a card,
  a lot's quantity and Actions go under the lot; the item's page puts Add
  variant under Variants; nothing scrolls sideways. Beside Help at 1280 × 800,
  Tab along Stock's headers and rows: each control reached that was half
  past the table's edge scrolls whole into view, Expires first among them;
  the Lot view, Reorder and Where it stands the same. At 390 px the item's
  Variants and Names in other languages tables, cut, each take Tab, named
  for its heading, and scroll by the arrow keys.
- **MC-318** *(ADR-093)* Stock's first use and done. Register a new
  organization and add a location: Stock says "No stock yet. Receive what
  you have, …" with Receive stock. Invite a Viewer to it: in Receive
  stock's place, "Your role does not include receiving stock. To do more,
  ask …", naming the Owner. Receive one item and press Low stock: "Nothing
  is low. An item with no reorder point is never low: set one on Reorder."
- **MC-308** Inventory search finds a code by any part of its code, its
  item's name or a lot's code; a search with no match says no items match
  these filters, with Show all stock.
- **MC-309** *(ADR-093)* As the demo Owner, Stock's FOCUS-60CT row reads On
  hand with "49 not usable" under it, Free 0 each with "162 short" in red
  under it, Held, and Low with "… left · reorder at …" under its chip.
  "162 short" opens FOCUS-60CT's page at Held, focus on it, and the line
  at Where it stands (MC-219); the item's name opens it too, and nothing
  else on the row does: the row tints under the pointer, an arrow. There
  is no
  "Promised to customers" table below the list.
- **MC-312** *(ADR-093; review 3, 115)* D3-1000-120's "2 places" button opens its places
  under the row, the button pressed in the accent and read as "Hide where
  … is"; Main's Shelf's "3 lots" opens D3-A11, D3-B02 and D3-C07, the
  undated D3-C07 last, each lot's code a link to its trace. VITC-100's
  Quarantine reads "Not usable: a place not available" in red. As Fatima
  Haddad (Sales), with no `locations.view`, the button reads "… lots" and
  opens the lots alone, no place named; a code not tracked by lot in
  several places reads "… places" and opens to one line, "Warehouses,
  zones and bins are hidden: your role can't see them. An Owner or
  Admin can change that.", never a row of "—" for each place. Opened, the address gains
  `open=` with its code; follow the item's name and come Back: the row is
  still open and focus is on its name. Show 50 more puts focus on the
  first new row; on the volume database it reads "Showing 50 of …
  codes" beside it, the total changing with each filter, "… lots" on the
  Lot view, in French « 50 sur … codes affichés », in 中文 已显示 50 个，共
  … 个编码. Each place reads as its path, the warehouse first:
  D3-1000-120's "Richmond warehouse › Ambient › Aisle 1 › Shelf 1-B", on
  its row, on the Lot view and on its page's By place and lot. At 1920
  and 1366 px it shows whole, starting under the item's name, and the
  Item header is whole. Where it does not fit, as at 390 px, it is cut
  in its middle, "Richmond warehouse › … › Shelf 1-B", the warehouse and
  the place's own name and code always whole, the places nearest the
  shelf kept while they fit; the pointer on it, Tab to it, or a tap on a
  tablet or phone shows the whole path. "Richmond warehouse › Quarantine
  (QUAR)", with nothing between, is never cut (#639). Receive stock's
  Into, Move's To, Count it in's Location and an order's Receive list
  each place by its path too, and Move, Ship out and Send a sample name
  the place they take from by it (#631).
- **MC-313** *(ADR-093)* Group by Lot: one row per lot at each place,
  soonest first, the expired on top, Expires' arrow solid and "Soonest
  first, the expired on top." above the list; Item, Location and
  Quantity sort it each way instead, the line gone, each kept in the
  address, a second press reversing it; each row's Actions is the lot's
  own menu; each code with its type as a word,
  "D3-1000-120 · Product"; D3-B02's two rows read "1 of 2
  places" and "2 of 2 places". Its quick filters are Low stock, Expiring
  soon, Expired and Waiting for a cost, each count the rows it shows and
  says lots, "Expiring soon · 4 lots", "Expired · 1 lot" (108a).
  `/inventory?group=lot&out=1` says items that are out have no lots, with
  Group by Item, which lists the out. As Fatima Haddad (Sales), with no
  `locations.view`, VC-0301's row reads "Not usable: a place not
  available" under its lot, no place named.
- **MC-314** *(ADR-093)* Choose Main's Shelf under Location: a chip names
  it, the line above the list says Free and Held count every place, and
  the headers read Lots here, On hand here, Free, every place, Held, every
  place and Expires first here. Search D3-B02 at Richmond's Shelf 1-B:
  D3-1000-120 is listed; search D3-A11 there: nothing.
- **MC-315** *(ADR-093)* Each header that sorts shows a faint up-and-down
  arrow at rest, Item's solid and VoiceOver saying it sorted ascending
  when nothing else is chosen. Sort by On hand and Expires first from
  their headers, the arrow solid for the way it runs, each turned round
  by a second press, Free's header words
  alone (35a); a code with nothing to expire last either way; each kept
  in the address and after a reload.
  At 390 px, Stock is cards, each with On hand and Free, and under them
  why Free is less: VITC-100's "… not usable: expired", and "… held" on a
  code a confirmed sale holds (#612); Filters holding
  Type, Category, Location, the sort and the quick filters; from 600 to 899 px Held and
  Coming leave the table.
- **MC-316** *(ADR-093, R19)* Help's Inventory, Items and Trace a lot
  guides. As the demo Owner, on Inventory, Help opens its guide with Read
  the stock, Find stock, Group by lot, Receive stock, Move, ship or
  correct, What each count counts, Reorder points, Where an item stands,
  How much to order, Order or make what is low, Words you'll meet and If
  something is refused, and no Promised to customers. Each header it names
  (Where, On hand, Free, Held, Coming, Status, Expires first) is on the
  screen under that name, and "12 not usable" and "20 short" read as in
  the list. What each count counts says each number names its kind beside
  it, "Low stock · 4 codes", and that Stock by item counts codes, by lot
  counts lots at each place, Reorder and Home's Low stock count codes,
  Home's Expiring soon counts lots at each place, and Items counts items;
  the demo's MAGCAP, with three codes, shows it: Items' Low stock counts
  it once, "Low · 1 of 3 codes" in the row. On an item's page, Help
  has Where it stands after What a row shows, ending with Latest movements,
  and on Trace a lot's page it says Where it is now names each place by
  its whole path, and the recall list's Export has its headings in your
  language, its day year-month-day and its quantities plain, 600 and not
  600.0000. On Stock, Help's Read the stock says how many rows the list
  shows, "31 codes" or "Showing 50 of 312 codes". In Français the title is Inventaire and the guide reads
  Lire le stock, Trouver du stock and Regrouper par lot; in 中文,
  读懂库存, 查找库存 and 按批次分组.
- **MC-317** *(ADR-093, R15)* Stock's Export. As the demo Owner, with Low
  stock pressed and a search typed, Export saves a CSV of the rows the
  list shows, in its order, headers in the screen's words (On hand, Not
  usable, Free, Held, Short, Expires first, Status) and a status as Low,
  Out or Enough and a unit as "each", never a stored code; the audit log's
  line for it reads the filters. Group by Lot, Export saves one row per
  lot at each place, the same rows the list shows, Supplier's lot and
  Expiry beside Lot (ADR-094): a lot whose code was made here and whose
  supplier's lot is still to add reads "Supplier's lot to add" there, one
  whose expiry is not known yet "Expiry to add", and a printed code's
  Supplier's lot and a lot that does not expire are empty. In 中文 the headers and
  the words read in Chinese. With Main's Shelf chosen under Location, the
  file's headers read On hand here, Free, every place, Held, every place
  and Expires first here, with no Not usable, and D3-1000-120's On hand is
  the shelf's, as its row says.
- **MC-302** Move stock: a transfer between bins, an adjustment in, an
  adjustment out (a note is required), and a sample to a customer. Each one
  appears under Movements with who, when and why.
- **MC-303** A lot-tracked move asks for the lot; an untracked one does not.
- **MC-304** An adjustment out cannot take more than is on the shelf.
- **MC-305** *(ADR-093, R11)* Stock's ways into Movements, as the demo
  Owner; there is no history dialog. VITC-100's Actions › Movements
  opens Movements for it, `?variantId=` with an id, In, Out and Balance;
  open D3-1000-120's places, then a place's Movements link: that code at
  that place, `&locationId=`, "In, Out and Balance count … alone."; open
  a place's lots, then a lot's Actions › Movements: that lot, `&lotId=`,
  the chip "Lot: D3-…", no When chosen and no `from` or `until`, its
  receipt the last row (132b). Each offers Back, which returns Stock as it was:
  the item's row open, the place's lots open with it, focus on the
  item's name. A role made with `stock.view` alone sees the same rows,
  no order or run named under For.
- **MC-322** *(ADR-093, R26; ADR-094, R22; #628, #650)* Stock found
  where it has never been, as the demo Owner. Open VITC-100's places:
  they end with "Found some where it has never been?" and Count it in…,
  which a screen reader names "Count it in VITC-100…" (105a), and which
  opens Correct the count with Location and Which lot, neither lot
  chosen; Escape returns focus to Count it in…. Choose a place VITC-100
  has never been, Main's Shelf, and Save with no lot: "Choose one of its
  lots, or a new lot." at Which lot, focus on it. Choose A new lot and
  type VC-0301, a code it has: under it "Already one of its lots.
  Choose One of its lots for it, or type another code."; choose Doesn't
  expire and Save: refused at Lot number, naming VC-0301, nothing saved.
  Type VC-0310: "A new lot.", Expires starting as VITC-100's newest lot
  had it; give a day, 12 and a note: "Counted in 12 each of VITC-100 at
  Shelf, new lot VC-0310. It waits for a cost." with Open the lot and
  Waiting for a cost, which opens Stock value's list holding it; Stock
  shows the shelf open under VITC-100 with its lot VC-0310. Count one of
  its lots, VC-0402, into the same shelf: "…, lot VC-0402." with
  Movements. Receive stock… 10 of VITC-100 with no order, as opening
  stock, into a new lot VC-0500: it waits for a cost. Count 2 of
  VC-0500, one of its lots, into another place: "…, lot VC-0500. It waits for a cost." with
  Waiting for a cost, whose list holds both, the receipt and the count
  (#650); give the receipt its cost, and the count still waits for its
  own. A role without `stock.adjust` sees no Count it in…. Count it in
  once more with A new lot and Make a code for us: "…, new lot L-….
  Write this code on the stock." with Copy code and Open the lot.
- **MC-325** *(ADR-094, R3, R5, R8, R10; #160)* A new lot's fields, the
  same in Receive stock, an order's Receive and Count it in's A new lot.
  As the demo Owner, on Stock with K2-60CT's row closed, Receive
  stock… for K2-60CT, as opening stock. Lot number reads "As printed
  on the box." with Make a code for us under it, and Expires offers On
  a date, Not known yet and Doesn't expire, the one K2-60CT's last lot
  had chosen; for an item with no lots yet none is chosen, and Receive
  says "Choose when the lot expires." there. Type `k2-2609`: under it "An existing lot. This adds
  to it." and its expiry and where it is, "… each at Main › Shelf …",
  and Expires is gone, the lot's own kept. Type `K2-9999`: "A new
  lot.", Expires back; On a date asks The day it expires. Press Make a
  code for us: Lot number reads "Made when you save, like
  L-2026-…-4", today's next code from Settings' lot series, "Our own
  code. Add the supplier's lot when you have it." under it, Supplier's
  lot shows, and Expires moves to Not known yet, saying the lot is
  marked "Expiry to add" and still usable; a choice you made first
  stays, and so does a day typed under On a date as it started. Type
  one instead: the field empties, focus in it, Supplier's
  lot gone. Make a code again, type `Hx-2701` as the supplier's lot and
  receive 5: "Received 5 each of K2-60CT with no order, new lot
  L-…. Write this code on the delivery. It waits for a cost." with Copy
  code and Open the lot, underlined words in the message's own white,
  never a grey box. Copy code says "Lot code L-… copied." and the
  code pastes. Stock, behind the message, has opened K2-60CT's row at
  its place, the new lot shown, though the row was closed before; Open
  the lot opens its page, Back returning to Stock as it was. On an
  order's Receive, the same fields, the message "Received … on PO-…, new lot
  L-…. Write this code on the delivery." with Copy code, Open the lot
  and, over Stock, Open the order; its lines read "60 of 100 received so
  far." and "Up to 40 each still outstanding.", as the order's page
  does (#160); receive 41 there: refused, "That is more than was
  ordered. 100 ordered, 60 already received.", never 100.0000. In Français Créer un code pour nous, Pas encore connue,
  N'expire pas; in 中文 生成批次编码, 尚不清楚, 不过期 and 保存时生成，例如 …,
  the field then named 批次编码, never the printed 批号.
- **MC-326** *(ADR-094, R11, R12)* Why there is no order, and from whom.
  As the demo Owner, Receive stock… for an item with nothing ordered:
  after Item comes "Why is there no order?", nothing chosen, offering
  Opening stock, Returned, A sample, Other and Found in a count, saying
  under it "… Found in a count is not a receipt: it opens Count it
  in…", the four alone for a role without `stock.adjust`; Receive
  without one says "Choose why there is no order." there, focus on it.
  Other shows a Note; From lists the partners, optional, the customers
  first for Returned and the suppliers for any other reason (MC-4507).
  Receive as Returned from Northside Pharmacy: Movements reads
  "Received: returned".
  Choose Found in a count before an item: "Choose the item first, then
  Found in a count." under Item, focus there, nothing opened. With an
  item, choose Found in a count: Correct the count opens over Receive stock
  with Count it in's fields, the item's place kept; Escape returns to
  Receive stock, focus on Why is there no order?, still unanswered;
  counting it in instead closes both and Stock opens the item's row at
  the place, its lots shown, though the row was closed before; Receive
  stock opened again then starts empty, no item, place or answer kept. A
  role without `stock.adjust` is offered no Found in a count, and one
  without `partners.view` no From. In Français « Pourquoi n'y a-t-il
  pas de commande? »; in 中文 为什么没有订单？ and 盘盈.
- **MC-327** *(ADR-094, R13 to R18, T2, T3)* Start tracking lots. As
  the demo Owner, **BOTTLE-A60** offers Start tracking lots… at three
  doors: on Stock, last in its row's Actions, after a divider, and in no
  place's or lot's Actions; on its item page, under By place and lot, at
  the end of the line "BOTTLE-A60 doesn't track lots, so its stock has no
  lot numbers. Start tracking lots…", a line that stays for a code with
  nothing on hand; and in its Variants row's Lots column. A role without
  both Change items and Correct a count, and every equipment item, is
  offered none of the three, and reads no such line. Each opens "Start
  tracking lots for BOTTLE-A60": while the places are read, grey lines;
  had they failed to read (the API stopped), why, with Try again, which
  asks again;
  then "1,500 each on hand goes into one lot, its code made for us when
  you start, like L-…:", 900 on Main's Shelf and 600 in the Blending room,
  then "Its cost goes with it. What still waits for a cost keeps
  waiting, on this lot." and "Split it into real lots later with Move
  to another lot…"; where runs in
  progress use or make it, those runs, "Each will close against this
  lot."; and "This cannot be undone", in amber. Supplier's lot is empty and Expires
  is on Not known yet, shown chosen, never an unseen Doesn't expire, "Listed
  on Stock, by lot, under Details to add until someone gives the day or
  says it doesn't expire. The stock can still be used." under it. Choose On a date with a
  day already past: an amber line says the stock will read as expired;
  one more than 10 years away, "This date is more than 10 years away.
  Check the year."; neither stops it. Receive stock, an order's Receive,
  Count it in, Move to another lot and Edit lot details warn the same.
  Escape, or Cancel, closes it with nothing changed, focus back on what
  opened it: Stock's Actions, the line's Start tracking lots…, or the
  Variants row's button. Receive stock… for BOTTLE-A60, and an order's
  Receive for a line of it, read under the item "BOTTLE-A60 doesn't
  track lots, so no lot is asked. Start tracking lots…", the line alone
  for a role without both permissions; type a quantity, then Start
  tracking lots… opens the same question over the dialog, Escape or
  Cancel giving focus back to it; started, the dialog asks Lot number
  and Expires, the quantity still there. Start it as it opened: the message names the
  lot, with Open the lot. From Stock, Stock stays, BOTTLE-A60's row open
  at both places, the lot shown at each; from the item's page, the line
  is gone, the row reads Tracked, Where it stands lists the lot, "Expiry to
  add" in its Expires, and the Lot view's Details to add lists it, its
  stock still counted usable. Movements shows one row a place, "Lot
  tracking started", "put 900 each into a lot, counted in neither", its
  place once in From → to with no arrow, its Lot
  "L-…" alone, with no dash for a first; the item's History names who started it. Stock value, By item
  and lot: BOTTLE-A60's total and Unit cost are what they were, now on the
  lot; had 10 been received first as opening stock, they still wait,
  listed under Waiting for a cost with the lot's code, and Set cost
  values the lot. Nothing turns it off: no door offers Start tracking
  lots… again, and no screen unsets Tracked. A Receive stock left
  open on the item since before the start is told "Lot tracking has
  started for BOTTLE-A60. Reload to give its lot." An item with nothing
  on hand starts too: "Nothing is on hand, so no lot is made now.", and
  its next receipt asks for a lot. In 中文 开始按批次跟踪…, and the
  line BOTTLE-A60 未按批次跟踪，因此库存没有批号。
- **MC-328** *(ADR-094, R20)* Move to another lot. As the demo Owner, on
  Stock, open K2-60CT at its place and a lot's Actions: Move to another
  lot… opens "Move to another lot", "Moves part of this lot into another
  lot of the item, one it has or a new one. The stock stays where it
  is.", the lot, place and what is on hand under its title, Quantity,
  Lot number with Make a code for us, Expires as this lot's, "Starts as
  the lot it leaves has it." under it, Note, and "Its cost moves with it,
  at this lot's average. Stock value stays the same." Quantity says "At
  most …", what the lot holds there. More than that, a move without a
  note, or into the lot it is in: each says why at its field, focus on
  the first. Move 10 into a
  new typed code: the message reads "Moved 10 each from lot … to lot
  …", with Open the lot; Stock opens the code's row at the place, both
  lots there. The Activity log's entry names both, "Lot: K2-2609 · To
  lot: …", each a link to its lot, its reason "Moved to another lot". Typing a code the item has says "An existing lot. This
  adds to it.", asking no expiry. A lot some of whose stock waits for a
  cost says the moved stock waits there too, with Waiting for a cost,
  which opens Stock value there, for whoever may see costs. On a phone
  it fills the screen, as Start tracking lots does, its buttons pinned. Escape closes it, focus back
  on Actions. A role without `stock.adjust` is offered none. A lot
  issued to a released run, at the run's place, greys Move to another
  lot… with "Issued to run …, still open"; the same lot elsewhere
  moves. In 中文 转入其他批次….
- **MC-329** *(ADR-094, R5, R7 and R8)* Edit lot details. As the demo
  Owner, a lot's Edit lot details… starts Expires on the lot's own, one
  of On a date (its day under it), Not known yet or Doesn't expire; move
  it between the three and save: Stock reads the new one, "Expiry to
  add" for Not known yet. A lot made here offers its code and Supplier's
  lot; emptied, it reads "Supplier's lot to add" again. In 中文 the code
  of a lot made here reads 批次编码, a printed one 批号. A printed code
  is greyed, and the Owner reads under it to tick "We made this code up;
  nothing printed it", whose tick lets the code be corrected and the
  supplier's lot added in the same save; the Activity log then reads
  "Lot's code marked as made up here", and the lot offers no tick again.
  An Admin, without the permission, sees no tick and the code's line
  says only to move the stock to the correct lot. A lot's own page,
  from Open the lot or Trace a lot, has Edit lot details… beside its
  title, saying "This changes the lot everywhere it is."; saved, the
  page reads the lot again. A Viewer sees no such button. Correct a code
  made here: "Why is the code changing?" shows under it, and only once
  the code differs; put the code back and it goes. Save with it empty:
  "Say why the code is changing." at it, focus there, nothing saved.
  Saved with a reason, the message reads "Lot NEW saved. It was OLD.",
  with Open the lot, which the lot's own page does not offer. Then open
  its Lot updated entry in the Activity log: it names the item's code
  and the lot, and reads "Lot code: OLD → NEW", both codes, and not the
  reason; a save of the expiry alone reads the expiry alone and asks no
  reason. In 中文 为什么改编码？
- **MC-330** *(ADR-094, R5, R9)* A lot's marks and Details to add. On
  Stock, a lot whose expiry is not known yet reads "Expiry to add" where
  its expiry shows, and a lot made here with no supplier's lot reads
  "Supplier's lot to add" under its code, one with it "Supplier's lot
  Hx-2609"; the same on the Lot view and in Where it stands, by place and
  in the usable lots. Group by Lot: Details to add, its count of lots
  after it, lists those lots alone, in the address; Back returns the Lot view as it
  was; once no lot lacks its details it reads "Every lot has its
  details." with Show all stock. Group by Item offers no Details to add. With Main's Shelf chosen
  and Include empty, an item that started tracking lots and whose only
  stock there was before it is not listed.
- **MC-331** *(ADR-094, R16, R20, U1)* A lot change on Movements, read
  as its action. Choose Lot changes in the Reason filter, its chip
  "Reason: Lot changes": every kind of lot change is listed, and no row
  reads "Lot changed". The move's row reads its two lots, "K2-2609 →
  K2-2609B", each a link to its lot, its reason "Moved to another lot"
  and its note, and its place once in From → to, with no arrow; across
  every item, "moved 80 each to another lot". For K2-60CT alone it is
  counted in neither, "moved 80 each to another lot, counted in
  neither"; with lot K2-2609 chosen it is Out, with K2-2609B In. A
  start's row reads "Lot tracking started", "put … into a lot", and
  stock back from before "Back from before lot tracking", each naming
  the lot it entered alone. The Export has To lot after Lot: K2-2609B on
  that row, empty on every other, its Reason "Moved to another lot", its
  Reason code lot_change, and both From and To. In 中文 转入其他批次, the
  filter 批次变更.
- **MC-332** *(ADR-094, R9, D2)* An expiry still to add, worded alike
  everywhere. Take K2-60CT's first lot made here, its expiry not known
  yet, and read it where a lot's expiry shows: Stock and the Lot view,
  Where it stands, Movements' Lot cell, the top bar's search and
  Movements' Find an item, lot or order, Trace a lot's list and the
  lot's own page under its title, Count it in…'s One of its lots and
  the lot fields' line under a typed code, a sale's Ship and Return, a
  run's Release, and the shipped lots on the order: each reads "Expiry
  to add" (in a line, "expiry to add"), never "No expiry" or "Does not
  expire"; a lot that does not expire reads "—" in a column and nothing
  in a line. Ship that lot on a sale: one amber line reads "Lot …'s
  expiry has not been entered. The packing slip will show none until it
  is.", the lots line "… (expiry to add): …", and Ship still ships; the
  packing slip's Expires reads "—" until the date is added in Edit lot
  details, and then prints it. In 中文 待补有效期.
- **MC-333** *(ADR-094, R11, D3; amends ADR-093's 82a)* A receipt's From
  end. On Movements, Reason Received: K2-2601, returned by Northside
  Pharmacy, starts its From → to at "Northside Pharmacy", a link to the
  partner, and its For reads "—"; a receipt of opening stock starts at
  "opening stock", one returned with no partner at "customer", one under
  other at "other", and a sample or one with no reason at "supplier", as
  a receipt on an order does, whose For stays its order. A role without
  `partners.view` reads the words by why instead of the partner. The
  Export writes the same in its From column, and For only the document.
  A role with `partners.view` and without `locations.view` has no From →
  to: the partner follows the reason, "Received: returned · from
  Northside Pharmacy", the name a link; a partner is not a place. In 中文
  期初库存, 客户, 其他, 收货：退回 · 来自 Northside Pharmacy.
- **MC-334** *(ADR-094 amended, R8, R11)* A lot's former code is never
  another lot's. As the demo Owner, correct the code of a lot made here
  in Edit lot details, saying why: it reads the new code, and the old
  one is its former code. For the same item, type the old code in
  Receive stock's Lot number: as it is typed the field turns red and
  says "… was the code of lot …. A code is never given to a second
  lot. Type another code.", naming the lot by its code now, with Use
  …; Receive anyway is
  refused at the field, focus there, nothing received. Use … puts that
  lot's code in the field, "An existing lot. This adds to it.", the
  quantity and place kept. The same in an order's Receive and Move to
  another lot…, whose Use moves the stock into that lot, and in Count it
  in…'s new lot, whose Use chooses One of its lots with that lot. Where
  the dialog was opened before the correction, Receive is refused by
  the server at the field, "… until …", the day it was corrected, with
  Use … all the same. A run's Record output says it under Batch number,
  and Edit lot details renaming another lot of the item to it under Lot
  number, each with no button; renamed to another lot's code now, it
  says "… already exists for this item. Type another code." The lot
  itself takes its old code back.
  Another item receives a lot of that code. Make a code for us never
  makes a former code again, and Organization › Documents › Lot codes
  refuses setting Next back to give one. In 中文 … 是批次 … 的原编码，
  …起不再使用。…请填写其他编码。, 使用 ….
- **MC-323** *(ADR-093, R28; #638, #473)* A list's count, and Back after
  Show more. As the demo Owner, Stock by item ends with "… codes" under
  its rows and no Show 50 more; the Lot view says "… lots", Reorder
  "… codes" and Items "… items", in French « … codes », in 中文 共 … 个编码,
  and no column numbers the rows. On the volume database Stock reads
  "Showing 50 of … codes" beside Show 50 more: press it, follow the name
  of a code in the second fifty, and Back: the hundred rows are there
  without pressing it again, focus on that name. The same on Items and
  Reorder, and on Movements after Show 25 more, focus on the link
  followed from its row, its lot or its For. On Movements, Show 25 more
  itself puts focus on the 26th row's first link, as Items' Show 50
  more does on the 51st (106a).
- **MC-324** *(ADR-093, R19; #605, #628)* Help's Movements and Orders
  guides. As the demo Owner, on Movements, Help opens its guide with Find
  a movement, Read one code like a stock card, Where a link leads, Export
  the list, Correct a mistake and Words you'll meet. Every word in bold is
  on the screen under that name: Item, Location, Reason, When, Period,
  Show 25 more, Try again, Show all movements, From → to, In, Out,
  Balance, Filters, Everywhere, For. It says "Show 25 more", not Load
  more, and that a lot or an order a link names is a chip with its ×. On
  Orders, Help's Receive a purchase says a confirmed order says how much
  has come, Not received, Partly received or All received (on a sale Not
  shipped, Partly shipped, All shipped), names the Receiving filter and
  Receipts, and Finish an order quotes "Everything has arrived. Close the
  order?". In Français the guides are Mouvements and Commandes, with a
  no-break space inside « » and before a colon; in 中文 库存变动 and 订单,
  naming 未收货, 部分收货 and 已全部收货. Press a link in the guide to
  Inventory and Movements: each opens its page.
- **MC-306** Movements pages back through the history: the next page follows
  on with no gap and no repeat.
- **MC-319** *(ADR-093, 87a, 88a, 98a and 116; review 54; 138b)* As the demo
  Owner, export Movements with VITC-100 chosen and a date range that
  ends today: the file runs oldest first, its columns When (Vancouver
  time), Code, Recorded as, Item, In, Out, Moved, Balance, Unit, Reason,
  Reason code, From, To, Lot, Supplier's lot, Expiry, For, By, Email and
  Note, one value
  to each, Moved filled on a move between two places alone; its first
  line Opening balance with the balance at the range's start, its last
  Closing balance with the range's In and Out and Stock's On hand for
  VITC-100, each of the two by its day; each movement's When its day and
  time to the second on Vancouver's clocks, as the screen shows it to
  the minute; Recorded as VITC-90 on the rows recorded before the code
  changed, as the screen's "was VITC-90", and empty on the rest; By's
  email beside By; each place by its whole path. A move between two places has neither In nor Out. Reason reads
  as on the screen: Received, Shipped, Moved; Reason code after it reads
  receipt, shipment, transfer, the same in 中文 and Français, under its
  header 原因代码 and Code du motif. With no item chosen,
  Change stands for In, Out and Balance, a shipment's with its minus;
  OMEGA3-90's correction reads Corrected: miscount, its To counted out,
  its Note the note as typed, and no From or To outside the warehouse is
  blank: a receipt's From supplier, a shipment's To customer. In 中文 the
  first and last lines read 期初结存 and 期末结存, that correction
  调整：计数错误, and the first column 时间（温哥华时间）, the city in
  Chinese (134b), where English and French keep Vancouver. As
  Fatima Haddad (Sales), the same file has no From or To column, and its
  For names an order but never a run.
- **MC-320** *(ADR-093, R9, R10, R21, R24, R34; 95a, 96a, 101a, 114, 115, 118a and 125; reviews 1, 2, 3, 4, 11 and 22; 126, 135a and 137a)* Movements,
  as the demo Owner at 1920. Every row reads When to the minute, the
  item's name first with its code and type grey under it ("VITC-100 ·
  Product"), "was VITC-90" under VITC-100's rows recorded before its code
  changed, the change with its unit, the reason in words (Received,
  Shipped, Moved, Corrected: miscount, Made, Used in a run, Sampled,
  Returned, the Reason filter offering the same), From → to on two lines,
  each place by its path and an end outside the warehouse in grey words
  (supplier, customer, run, sample, counted in, counted out), the lot
  linked with its expiry under it, For linked to its order or run, and
  By. Choose Reason › Sampled: MCS-001's 12 end "→ sample" in grey,
  never "—", and For reads Northside Pharmacy, a link to its page; the
  export writes To sample and For Northside Pharmacy. As Tom Becker
  (Warehouse), without `partners.view`, the same row's For reads "—" and
  the export's For is empty.
  SO-DEMO-5's two vitamin D rows of 30 differ by their lot alone. With
  no Location chosen, a move between two places reads "moved" and its
  quantity in grey, never a bare number; choose a
  Location: a move off it reads with its minus and one onto it with its
  plus, and the export's Change writes the same; "Choose one item to see
  In, Out and Balance." shows above the list. An order's All movements
  of PO-… reads In and Out with no such line, a Location chosen too.
  Type "VC" in Find an item, lot or order: Items, Lots and Orders
  offered in words ("Lot VC-0302 · Vitamin C 500 mg · expires …",
  "PO-… · … · Partly received"), never a run or a return, and nothing
  filtered until one is chosen; arrows move, Enter chooses, Escape
  closes. Type MCS-001: Lot MCS-001 alone, no close match beside it;
  type VC-0310, a typo for VC-0301: VC-0301 among what comes close,
  under Close matches (Résultats proches, 相近结果), and no Close
  matches once a match is exact. Choose a lot: its item and the lot as two chips, a stock card
  of that lot, the box empty again and still reading Find an item, lot
  or order; choose an order: its chip. Type "VITC" and choose
  VITC-100: the Item column goes, In, Out and Balance replace
  Change, the newest row's Balance is Stock's On hand for it, a move
  between two places reads "moved 20 each, counted in neither" once
  across In and Out, in grey, its Balance unchanged and the period's In
  and Out without it, the export's Moved column, between Out and
  Balance, filled on that row alone, and the
  address reads `?variantId=` with an id. When is one menu: Today, This
  week, This month, Last 30 days, Last month and This year, each with
  its days beside it ("This week · 16 – 20 Nov" on Friday 20 November, a
  period that holds today ending today, a space either side of the
  dot), a thin line, Choose dates…, another, and Any time at its foot;
  Escape closes it, focus back on When. On a Sunday, This week runs
  from the Monday before, in Français and 中文 too; with the computer's
  time zone set to Shanghai while Vancouver's day is not yet over,
  every period still ends on Vancouver's today (135a, 137a). Choose This month: Opening, In,
  Out and Closing above the table, Closing the Opening plus In less Out,
  and the field and a chip, "When: Nov 1 – 20, 2026", the year once,
  show the days, the chip's × clearing them; in Français « 1–20 nov.
  2026 », in 中文 "2026年11月1日至20日", the year once as a single day
  reads, never "2026/11/1 – 2026/11/20", the menu's 本周 · 11月16日至20日
  (130b), and Choose dates…'s
  two fields 起始日 and 结束日, never 自 … 起. Choose Last month:
  no row, "No movements match: …" with Show all movements. Choose
  dates… opens a panel titled Choose dates: From and To, typed or
  picked, "Both days are included. Leave From empty for from the start,
  To empty for until today." under them, and Clear and Apply on a row
  below; From alone reads "From 1 Nov 2026" in the field, To alone
  "Until 15 Nov 2026". Dates to 30 November, on the 20th: "Closing, 20 Nov 2026",
  today's, never the range's end, Opening still its first day, as the
  export's closing row. On the item's page, Where it stands' All
  movements of VITC-100 opens on this month, its four figures at once.
  Choose Reason › Shipped: Balance, Opening and Closing go, "Balance
  counts every reason. Clear Reason to see it." with Clear Reason, which
  brings them back. Press When: oldest first, `?sort=when&order=asc`.
  Show all movements clears every filter at once, and Back then leaves
  Movements. Every filter set is a chip under the row, "Item: …",
  "Location: …", "Lot: …", "Order: …", "Reason: Shipped" and "When:
  …", at 390 px too: from a lot's Actions › Movements on Stock, choose
  its shelf under Location, then × Lot and × Item: the shelf's
  movements alone, its chip the one left. At 320 px, in Français and
  at Larger text, VITC-100's chip « Article : … · VITC-100 » wraps onto
  a second line, never ending in "…", its × beside it, and a chip of
  one line keeps its height. With nothing matching, the line names the filters on, the
  days in words: a When with From alone reads "from" and its day, To
  alone "until" and its day, never a dash at either end; a
  lot's Movements with a When range it has no movement in keeps "Lot:"
  and its code on the chip and names the code in the line. An archived
  code's Movements, opened from its item's Where it stands, names it on
  its Item chip, and with Reason › Sampled leaving none, in the line
  too. ZINC-60, discontinued and never stocked, chosen in the find box:
  "Item: Zinc lozenges, 60 count · ZINC-60 (discontinued)" on its chip
  and "No movements match: Zinc lozenges, 60 count (discontinued)." in
  the line, « (abandonné) » in Français and （已停用） in 中文 (133b). At
  390 px each movement is a card, a move counted in neither in its row's
  words, the filters behind one Filters button
  with the sort, When the same list there, Choose dates… opening the two
  dates full width; on the item's page at 390 px, Latest movements'
  "Richmond warehouse › Quarantine (QUAR)" wraps on its card, never
  clipped at its edge; a lot's Movements with Reason and a When range chosen
  there: the sheet's Clear empties Reason and When and keeps the Lot
  chip. As Fatima Haddad (Sales), there is no From → to column
  and no Location filter, one line above the list saying "Warehouses,
  zones and bins are hidden: your role can't see them. An Owner or
  Admin can change that.", in Français and 中文 too
  (仓库、区域和货位已隐藏), and a link with `?locationId=` reads every
  place; as a role without `orders.view`, a link with `?orderId=` lists
  every movement with no chip.
- **MC-307** Editing a lot's expiry saves, and the new date shows on
  Inventory and in earliest-expiry-first order. Reopening the edit dialog
  shows the same day that was typed.
- **MC-310** *(ADR-093, v3)* Each row's Actions, a button in words, by
  permission: the word grey with a small down arrow after it and no
  border, tinted in the accent only
  under the pointer or the keyboard's focus; VoiceOver names it "Actions
  for" the item, or "Actions for lot …" at its place. As the demo Owner,
  an item's menu has three groups: Move…, Ship out…, Send sample…,
  Correct the count…; Receive stock…, which opens with the item filled
  in; Movements and Change reorder point… (Set a reorder point… with
  none). D3-1000-120's menu begins "… lots in … places: you choose the lot
  next"; its Move… opens the row to its lots under "Choose the lot to
  move", focus on the first lot's Actions; an item that is one lot at one
  place moves straight. A lot's menu: Move…, Ship out…, Send sample…,
  Correct the count…; Edit lot details…, Move to another lot…, Trace lot;
  Movements, Move to another lot… only with `stock.adjust`. A place's
  row has Movements and Count this place… (MC-4822), and with no
  `stock.adjust` a Movements link, not a menu. With Include empty, an emptied
  lot reads "Emptied" and its day, and its Move…, Ship out… and Send
  sample… are greyed, "Nothing in this lot" beneath, still reached by the
  arrow keys. An item with nothing on hand greys the same three, "Nothing
  on hand to move" and the rest; Correct the count… opens its emptied
  places and lots, "Choose the lot to correct"; an item with a point and
  never stocked greys it, "Never stocked here: receive it first". As a
  Viewer: Movements, a lot's Trace lot, and nothing that changes stock.
  Receiving what is ordered: ELDER-250's Receive stock…, with PO-DEMO-12
  still to come, first asks "Which delivery is this?", PO-DEMO-12 from its
  supplier with what is still to come and when, chosen already, and Not
  on an order; Continue opens "Receive ELDER-250 on PO-DEMO-12", "From …:
  … still to come", the quantity filled with it; Receive, and the row's
  Coming falls by it and PO-DEMO-12's line shows it received; the
  confirmation says "Received … each of ELDER-250 on PO-DEMO-12" with
  Open the order, which opens it, Back returning to Stock. The page's
  Receive stock asks the same once ELDER-250 is chosen, nothing chosen
  for you; Not on an order carries on in the dialog and receives as
  before, the confirmation ending "with no order". An item with nothing
  ordered asks nothing. In Français « … de ELDER-250 reçus sur … » and
  Ouvrir la commande; in 中文 已按 … 收货 and 打开订单.
- **MC-311** *(ADR-091, amended by ADR-093; 108a)* Inventory's Expired. As the
  demo Owner, Home's Expiring soon, its figure saying lots beside it
  (个批次 in 中文, lots in French), opens the Lot view at
  `/inventory?group=lot&expiring=1`, and its late button adds
  `&expired=1`: Expiring soon and Expired are pressed, and the list holds
  only the lots past their day, VC-0301 first. Unpress Expired: every lot
  expiring soon, the expired still first. In Français the button reads
  Périmés; in 中文, 已过期.

## 4. Buying

- **MC-401** A purchase order: draft, add lines, confirm. A confirmed order's
  quantity and price can be amended, no line added or removed (ADR-033).
- **MC-402** Receive part of a line into a new lot with an expiry, then the
  rest into a second lot. The order shows each receipt, and Inventory shows
  both lots, each with the expiry typed — the same day on the lot trace.
- **MC-403** Duplicate a confirmed order, typing a new reference and an
  expected date in the dialog. The copy is a draft with that reference and
  date (none if the fields were left blank), no quantities received, and
  the partner's current address. The original is untouched until it is
  cancelled separately (ADR-031).
- **MC-404** A purchase in USD, with no rate entered for today: the receipt
  appears under Stock value as needing a cost. Enter the rate under Exchange
  rates; a later receipt is valued, and the earlier one stays as it was
  until corrected (ADR-048).
- **MC-405** *(ADR-091)* Orders' Late. As the demo Owner, open
  `/orders?direction=purchase&outstanding=1&late=1`: chips read Purchases
  only, Still to receive and Late, and the list holds only purchases
  expected before today, PO-DEMO-9 among them, the earliest first, with
  Expected marked as the sort. Remove Late: every purchase still to
  receive, the late ones still first, each with its chip beside Expected,
  in red, saying how late (2 days late), a later one with none. Press
  Expected: the latest first. Remove Still to receive too: the open
  orders, newest first, with no row saying late. In Français the chip
  reads En retard and a row 2 jours de retard; in 中文, 逾期 and 逾期 2 天,
  and a partner with no contacts says 订单逾期时, never 延误.
- **MC-406** *(ADR-091)* The lists keep what is chosen in the address. On
  Orders press All, set Expected from to the 1st of this month, then Tab to
  Expected's header and press Enter: the address gains `status=all`,
  `from=…`, `sort=expectedAt&order=asc`; while the list reads again its
  table's head stays, grey bars under it past a moment, and the focus ring
  never leaves Expected. Open an order and press Back: All
  pressed, the day and the sort as they were. Press Orders in the menu:
  the plain list, Open pressed, the address `/orders`. Do the same on
  Invoices (To issue, a day, Total), Credit notes (a day, Amount), Returns (Closed, a day), Production (a
  status, a day), Inventory (Expiring soon, Waiting for a cost, Show emptied, a
  Location, Expires) and Reorder (Low stock): each choice is in the
  address, and Back from a page opened from there keeps it. Type
  `?status=nonsense` after `/orders`: Open is pressed, as with none.
  From a late button's Orders, Tab to the Late chip and press Delete:
  focus moves to Still to ship, the chip now beside it; press Enter on
  it, then Space on Sales only, and each goes the same way, a screen
  reader naming each "Remove filter: …" (#578); remove the last chip
  and focus is on the page's title, never lost to the page.
- **MC-407** *(ADR-091)* Orders for a role that cannot raise one. Give a
  member a role made with only Orders' view (Settings → Roles) and sign
  in as them: on Orders, where Raise an order would be, one grey line
  says their role does not include raising orders, and whom to ask
  (the Owners first, at most three). As the demo Owner, Raise an order,
  and no such line.
- **MC-408** *(ADR-091; ADR-057)* Orders oldest first. As the demo Owner,
  open `/orders?status=draft&order=asc`, where Home's Orders · Draft
  goes: chips read Draft and Oldest first, and the list holds the drafts,
  the one started longest ago first (SO-DEMO-3 under Reference), with
  Expected not marked as the sort. Open a draft and press Back: still
  oldest first, both chips there. Tab to Oldest first and press Delete:
  the drafts newest first, `order=asc` gone from the address, focus on
  Draft; open a draft and press Back: still newest first, with no chip.
  Open the first address again and press Expected instead: the chip goes,
  and Expected is the sort, soonest first. In Français the chip reads
  Les plus anciennes d’abord; in 中文, 最早的在前. Open Help there:
  Orders' guide, under What a link chose (Ce qu’un lien a choisi,
  链接带来的筛选), names each chip as the list shows it, Sales only and
  Purchases only, Draft and Confirmed, Still to ship, Still to receive,
  Late and Oldest first, and says its × removes it.
- **MC-409** *(ADR-093, R25; #605)* How much of an order has come. As
  the demo Owner, on Orders, beside Confirmed: PO-DEMO-11 reads Not
  received in grey, PO-DEMO-4 Partly received in blue, PO-DEMO-5 and
  PO-DEMO-6 All received in green (PO-DEMO-6's short line counting as
  done), SO-DEMO-9 Not shipped, SO-DEMO-1 Partly shipped and SO-DEMO-6 All
  shipped; a draft reads Draft alone, and the Fulfilled column stays.
  Choose Receiving or shipping › Partly received or shipped: PO-DEMO-4 and
  SO-DEMO-1 among the rows, none of another state, `fulfillment=part` in
  the address; open one and press Back: still chosen. Open
  `/orders?direction=purchase`: the filter reads Receiving, its choices
  Not received, Partly received and All received. On PO-DEMO-4, Partly
  received beside Confirmed and no line about closing; receive the rest
  on its Items tab: All received beside Confirmed, and a green line
  "Everything has arrived. Close the order?" with Close order, which
  closes it at once: Received, the label and the line gone, and focus
  on the title PO-DEMO-4 (103a). SO-DEMO-6's line reads "Everything
  has shipped. Close the order?"; PO-DEMO-6's, with its short line,
  "Nothing more is expected. Close the order?" (113a). Close every
  line of a confirmed purchase short with nothing received: Not
  received, and the same line with Close order. A role made with
  only Orders' view sees the labels and no line. In Français: Reçue en
  partie, Entièrement reçue, « Tout est arrivé. Clore la commande? »; in
  中文: 部分收货, 已全部收货, 未发货, and 货物已全部到达。关闭订单？
- **MC-321** *(ADR-093, R25)* An order's movements. As the demo Owner,
  PO-DEMO-4, received in part: its Receipts tab lists what was received,
  newest first, When, Item, Received with its unit, Where by its path,
  Lot with its expiry, and By; receive more on the Items tab and open
  Receipts again: the new receipt first. All movements of PO-DEMO-4
  opens Movements with the chip "Order: PO-DEMO-4", `?orderId=` with an
  id, In and Out with no Balance; Back returns to the order. SO-DEMO-1's
  Shipments tab ends with All movements of SO-DEMO-1, its shipments and
  returns there. PO-DEMO-11, nothing received, says so on Receipts. A
  role made with `orders.view` alone sees PO-DEMO-4's Receipts tab with
  When, Item, Received, Lot and By, no Where and no All movements link
  (102a); Fatima Haddad, Sales, sees the same. In 中文 the tab reads
  收货记录.

## 5. Making

- **MC-501** A recipe (BOM): draft, add lines, promote. A promoted recipe
  cannot be edited; a new version is a duplicate.
- **MC-502** Plan a run from the recipe. Release: the dialog previews which
  lots it will take, earliest expiry first, before anything moves. With a
  lot of a component expired on the source shelf *(ADR-097, R1)*, it is
  listed last and takes nothing, and the run is released from the good
  lots. In Choose lots, the table Ship draws too *(#282)*, each lot's
  code is a link to its trace, and the expired lot reads "Expired N days
  ago" with no field, the line under the table saying to write it off on
  Inventory with Correct the count or send it back to its supplier, the
  second a link to the lot's page with focus on Return to supplier…; Use
  earliest expiry closes the table. Sent by hand anyway, Release is
  refused, naming the lot and saying the same. With too few good lots
  there, the dialog says before Release how short the place is across
  its lots still in date and how much there has expired, as Ship says
  it *(S16)*, and the refusal says how many there have expired.
- **MC-503** Record output into a new batch number. A second recording
  offers the batch by its code.
- **MC-504** Close over plan: the top-up comes from the shelf, and the
  variance is flagged and notified. A lot that expired after release is
  passed over by the top-up, even one release took *(ADR-097)*, and
  still consumed where the run was issued it.
- **MC-505** The run's cost panel shows the material cost posted to the
  batch, and its unit cost.
- **MC-506** A licence on the recipe shows on the run as it stood at
  release: *Made under 80012345 (Health Canada), current at release*, the
  number linking to Licences. A run released before migration 0037 reads
  *state at release not recorded*, never current.
- **MC-507** Items → a variant → Recipe: duplicate the active version to a
  draft, then add, edit and remove a line. The active version is untouched.
- **MC-508** Licences → Edit the licence on a recipe: set *Valid until* to
  yesterday. Plan a run from that recipe and open Release, then pick a
  source. The dialog says the licence expired and on which day, and asks
  for a reason; Release stays disabled until one is typed. Release: the run
  page and the batch's lot trace both read *expired at release, released
  by* you, with the reason. Signed in as an Admin instead, the dialog says
  an override is needed and Release stays disabled (ADR-050).
- **MC-509** Switch the same licence's *Current* off (withdrawn). The release
  dialog refuses it, with no reason field, whatever the organization's
  licence policy.
- **MC-510** Settings → Organization → *Licences at release*: set *Expired*
  to Refuse and save. The release dialog now refuses the expired licence
  outright. Turn on *A recipe must carry a licence*: a run whose recipe has
  none is refused at release. An Admin or a Viewer sees the section without
  a Save button.
- **MC-511** Items → a variant → Recipe: the licence the recipe is made
  under carries its status (Current, Expires in N days, Expired, Withdrawn),
  so a lapse is seen before a run is planned. With *Valid until* set to
  today it reads *Expires today*, and release treats it as current.
- **MC-512** *(ADR-091, #460)* Licences in the menu, and its filters. As
  the demo Owner, Licences is under Records, before Items, in the rail
  and in the drawer; for a role that may not view licences it is not
  there. Open it from the menu: Licences expiring is not pressed, and every
  licence is listed. Press it: the address gains `expiring=1`, and the
  list holds the licences within 60 days of their day or past it, 300456
  first, then EXP-2026-0619; 80091234, which never expires, is gone. Open
  `/licences?expiring=1&expired=1`: a chip reads Expired, and only 300456
  is listed. Remove it: the expiring ones again. Home's Licences expiring
  tile opens Licences with Licences expiring pressed, one name for both.
  In Français they read Licences qui expirent and Expirées; in 中文,
  即将到期的许可证 and 已过期.
- **MC-513** *(ADR-094, R19; Q2a)* A run released before its component
  tracked lots. Release a run whose component does not track lots, from
  another place than the run's, then on the component's item page start
  tracking its lots. Close the run: it closes, its component consumed
  from the lot made at the start, at the run's place, and from no other
  lot there; the run's cost panel shows the component at that lot's
  cost.
- **MC-514** *(ADR-097, S1a)* A run made where its components sit, with
  an expired lot of a component on that shelf beside good ones. Release
  from the run's own place, then close: the good lots are consumed, the
  expired one is left on the shelf. With fewer good lots there than the
  run needs, the release dialog says the shortfall before release,
  with how much there has expired, and that the run is made here, so
  Release moves nothing and close takes the components from there;
  close is then refused, saying how many there have expired, and nothing
  is consumed.
- **MC-515** *(ADR-032 amended, #331; ADR-097, 7a)* A new batch expires no
  later than its lots. As the demo Owner, open CALM-RUN-01, in progress,
  and press Record output: Expires is filled with THE-0812's day, 500
  days from today, the earliest of the lots release moved to the run,
  and the line under it reads "Lot THE-0812 expires on …, so this batch
  can't expire later." Type 10 and a batch number, then a day after it,
  and press Record: refused under Expires, focus there, "Lot THE-0812
  expires on …, so a batch made from it can't expire later. Give a day
  on or before …", nothing recorded. Empty Expires and Record: "A batch
  made from lots that expire expires too: give a day on or before …".
  Today's day: "A batch made today can't already be expired: give a day
  after today." Cancel. On THE-0812's page, Edit lot details and set its
  day to yesterday: Record output fills yesterday, and the line under
  Expires reads in amber "Lot THE-0812's expiry, …, has come: this batch
  is expired as it is made, …"; a day after yesterday is refused, and
  yesterday or before would be taken. Cancel, set its day to today, and
  open Record output again: today is filled, with no amber line, since a
  lot is usable on its last day. Cancel, and set THE-0812's day back. On FOC-2609-01's trace, the batch expires on BF-2609's day, a
  year off. In Français the line reads « Le lot THE-0812 se périme le
  … », in 中文 "批次 THE-0812 的有效期至 …".
- **MC-516** *(#783; ADR-097, S24a)* Making says which items have a
  recipe, and Production names each run's item. As the demo Owner on
  Production, press Plan a run and open Making: With a recipe comes first,
  CALM-90CT, FOCUS-60CT, MAGCAP-SAMPLE, SLEEP-60CT and SLEEP-BLEND among
  its items, SLEEP-BLEND though it is a raw material; No recipe yet
  follows with the rest, K2-60CT and BOTTLE-60 among them, every item
  still there to choose and its type at the end of its row. Type "sleep":
  SLEEP-60CT and SLEEP-BLEND under With a recipe, nothing under No recipe
  yet. Choose K2-60CT: "No promoted recipe for this item." under Making.
  Quantity to make 10, Made at Main › Blending room (BLENDING), no
  reference, Plan run. The columns read Item, Reference, Status, Quantity,
  Produced, Made by, Created, then Open; the first row names "Vitamin K2
  100 mcg, 60 capsules" with K2-60CT grey under it, Reference "—",
  Planned, and today under Created. Search "k2": that run alone; "90ct":
  the CALM-90CT runs, OKANAGAN-WO-1 and ABBOTSFORD-WO-1 among them, found
  by their item, since no reference holds it; "CALM-RUN-03": that run alone. Press Finished
  with "k2" typed: "Nothing matches “k2” with Finished on.", with Show all
  runs, which clears both and lists every run. Narrow the window until the
  table scrolls sideways: Item stays where it is while the other columns
  pass under it. In Français the groups read Avec une recette and Pas
  encore de recette, the columns Article … Créé; in 中文 有配方 and 暂无配方,
  物品 … 创建日期.

## 6. Selling

- **MC-601** A sale to a customer with a default price list: lines added
  without a price take the list's price and show which list it came from.
- **MC-602** Change the list's price. The existing order does not change.
  "Use list price" on a line applies the new one.
- **MC-603** A sample line never takes a list price.
- **MC-604** A line whose list prices it in another currency than the sale is
  added unpriced, with the reason shown.
- **MC-605** One currency per sale: the first priced line sets it, and a
  line in another currency is refused (ADR-046).
- **MC-606** Confirming an unpriced sale is refused, with which line is
  unpriced.
- **MC-607** Two confirmed sales for more than is in stock: the first holds
  what is usable, the second shows the rest as backordered, and Inventory's
  availability agrees (ADR-045). Receive a lot already expired, or release
  a run made where the item is kept: on hand grows, but nothing more is
  held and Free stays as it was (ADR-093).
- **MC-608** Ship part of a sale without choosing lots: earliest expiry goes
  first, and an expired lot never *(ADR-097, R1)*: with 6 expired beside 60
  good and 50 to ship, all 50 leave the good lot. Ship the rest choosing a
  lot by hand; an expired lot chosen is refused, naming it and saying to
  write it off on Inventory with Correct the count or send it back to its
  supplier, and nothing moves. With 6 expired beside 44 good and 50 to
  ship, Ship is refused: only 44 can ship, 6 here have expired.
- **MC-609** Shipping cannot take stock held for an earlier order. With an
  expired lot on the shelf, shipping the later order more than it holds is
  refused, saying how many are expired or issued and that the item's Where
  it stands shows which (ADR-093).
- **MC-610** Void a shipment: each lot returns to the shelf it left, the
  order's shipped quantity goes back down, and the shipment shows as
  voided.
- **MC-611** The shipment dialog previews the lots before anything moves,
  earliest expiry first, an expired lot last and taking nothing (ADR-097).
  The shipments list and the packing slip name each code and lot (demo:
  SO-DEMO-1); the shipments list names, under From, the shelf each lot
  left by its path, one row for each shelf (ADR-097, S6). The order's Activity log entry for the shipment names the
  place it shipped from (ADR-097, S8). Ship SO-DEMO-2 from Main, then
  open Movements for the order, and a lot's trace through its All
  movements: each lists one shipment movement for each shelf the lot
  left, by its path, never Main alone (ADR-097, R4, R9); void the
  shipment afterwards.
- **MC-615** *(ADR-097, R3 to R5, S14)* As the demo Owner, open Ship on
  SO-DEMO-2: focus is on Ship from, chosen already as Main · whole site.
  Its list holds Main first, "ships the most", Focus 60ct 338 of 500,
  then Main › Shelf (SHELF) 300 of 500 and Main › Blending room
  (BLENDING) 238 of 500, each place by its path; under it, a line says
  how many other places hold none of the order. A note reads "Lots as on
  Print 1", the demo's own print from Main (ADR-097, R10). Focus 60ct's
  Ship reads 338.0000, and the amber line under it, before Ship, reads "338 of
  Focus 60ct can ship now. 162 are held for other orders. 38 of lot
  FOC-2510-01 here have expired. The rest stays on the order for a later
  shipment." Its lots
  read FOC-2609-01 from Blending room (BLENDING), 238, then from Shelf
  (SHELF), 100, and never FOC-2510-01. Choose lots: focus on the first
  quantity; FOC-2609-01 is listed once for each shelf, its code a link
  to its trace, with a Shelf column, and FOC-2510-01 reads "Expired 35 days ago" with no field, the
  line under the table saying to write it off on Inventory with Correct
  the count or send it back to its supplier, the second a link to
  FOC-2510-01's page with focus on Return to supplier… (as a role with
  Ship and no Orders' change, the line says to ask whoever may change
  orders, with no link), and the one
  under the quantities reads "Must add up to
  338." On a phone, 390 px wide, the table scrolls sideways and its Lot
  column stays in view, as in Release's Choose lots. Cancel, and Use
  these lots
  after changing the quantities, each brings focus back to Choose lots,
  the line then naming the lots chosen. Choose Shelf (SHELF) as Ship
  from: Ship reads 300.0000, a line says it was read again for Shelf
  (SHELF), and the amber line reads "Shelf (SHELF) can ship 300 of the 338.
  Choose Main to take the rest from Blending room (BLENDING)." Choose
  Main again and Ship: the Shipments tab opens with focus on the new
  shipment, the message reads "Shipped. 1 line from 2 shelves.", and
  its rows name Main › Blending room and Main › Shelf under From. The
  browser's Back goes to the page before the order. Void the shipment
  afterwards, so the demo stays as described. Escape, on a fresh Ship,
  gives focus back to Ship. As Fatima Haddad (Sales), who may not ship,
  SO-DEMO-2 shows in Ship's place "Your role does not include shipping.
  To do more, ask …", naming who can grant it.
- **MC-616** *(ADR-097, R6 and R8)* As the demo Owner, on SO-DEMO-2,
  Pick list sits beside Ship, outlined, and under the two buttons a line
  already reads "Pick list printed … · Print 1 · from Main", the demo's
  own print, with Open it again: it opens the PDF in English, the
  picking note at its top, Focus 60ct 338 of 500 with FOC-2609-01 from
  Blending room 238 and from Shelf 100 and never FOC-2510-01, and a line
  saying 162 could not be picked. Each line has its shelf first, then
  FOCUS-60CT whole in bold and Focus 60ct on a line of their own, and
  under them its lot, expiry and quantity, each under its heading.
  Close the tab: the page is as it was.
  Press Pick list: it reads "Making the list…" and cannot be pressed
  twice, and a new tab opens the pick list's PDF in English, from Main,
  whole site. Close the tab: focus is on Pick list, and the line reads
  "… · Print 2 · from Main", with Open it again, which opens the same
  PDF. Switch the app to 中文 and press Pick list again: the PDF is in
  Chinese, and the line says 第 3 次打印. Open
  Ship: Ship from is Main, a note reads "Lots as on Print 3, …", and
  Focus 60ct's lots are those the list printed, its Ship 338.0000, what
  the list prints. Type 300 there: an amber line under it reads "Print
  3 lists 338. For another quantity, choose the lots it leaves from.",
  the line below it reads "Choose lots for 300." where the printed lots
  were, and Tab reaches its Choose lots, which opens with the lots for
  300, earliest expiry first, each field named with its shelf ("Ship
  from lot FOC-2609-01, …"); Use these lots: the line goes.
  Use the lots as printed, type 300 again and press Ship at the
  dialog's foot: the refusal "Print 3 lists 338 of FOCUS-60CT, not 300.
  …" is said under the line, in view, and focus is on its Choose lots.
  Close Ship, receive 10 more Focus 60ct into Main on Inventory, and
  open Ship again: its Ship still reads 338.0000, and a plain line, not
  amber, reads "Print 3 lists 338. 10 more can ship now: print the list
  again to pick them, or choose lots."; correct those 10 away again.
  Close it, correct the
  count of FOC-2609-01 in Blending room down by 10 on Inventory, and
  open Ship again: an amber line under Focus 60ct names FOC-2609-01,
  what Blending room holds now, what the list says, and 10 short.
  Press Ship: it is refused and nothing moves, the message, said under
  Focus 60ct's line and not above the form, says the same, and focus is
  on Focus 60ct's Choose lots, which starts from what
  each shelf holds; make the lots add up and Use these lots, and Ship
  goes. Void that shipment and correct the count back up, so the demo
  stays as described. Print pick list in Ship prints from the place
  chosen there, and the lines then follow the new print. A draft, a
  cancelled or a fully shipped sale has no Pick list, and Fatima Haddad
  (Sales) sees neither it nor Ship.
- **MC-617** *(ADR-097, R7)* Raise an order as Selling: a Picking note
  field sits under Note, saying it is printed on the pick list and shown
  in Ship, never on a customer's document; as Buying there is none.
  SO-DEMO-2 has one already ("Pallet jack by the Shelf. The Blending
  room is locked after 4 pm: ask the shift lead for the key."): the page
  shows it under "Picking note", Ship shows it at its top, and Print 1's
  PDF prints it at its top. Change it with Edit: Ship and every print's
  PDF, Print 1's among them, show the new words, since a print draws the
  note as the order has it when opened. The packing slip,
  the invoice and the pro forma never show it, and the Activity log's
  entry for the change does not hold its words.
- **MC-618** *(ADR-097, S15a)* As the demo Owner, open Ship on
  SO-DEMO-2: under Carrier and Tracking number a line reads "No carrier
  or tracking yet? You can add them after shipping."; close it. On
  SO-DEMO-1's Shipments, its shipment has Edit shipment details. Press
  it: Carrier reads Canada Post and Tracking number DEMO123456789CA.
  Change the number to DEMO987654321CA and Save: "Shipment details
  saved", focus back on Edit shipment details, the shipment's heading
  reads the new number, and its Packing slip prints it. Empty Carrier and
  Save: the heading and the slip show no carrier. The order's Activity
  log shows "Shipment details changed" with each field from and to. Put
  both back as they were. A voided shipment has no Edit shipment
  details, and Fatima Haddad (Sales), who may not ship, sees it on none.
- **MC-619** *(ADR-097, R9)* As the demo Owner, Help on Orders opens
  Orders' guide. Ship a sale says Ship from offers only the places that
  hold what the order still has to ship, the one that ships the most
  first and chosen already, and that from a site each lot leaves its own
  shelf; Why a quantity is less than ordered, An expired lot, Print a
  pick list and When the paper and the shelf differ follow it, saying
  what Ship does when more can ship than the list says, when another
  quantity is typed and when a printed lot has left its shelf, and
  Words you'll meet names the Pick list and the Picking note. Every word
  in bold is on the screen under that name, among them Ship from, Choose
  lots, Print pick list, Open it again, Use the lots as printed, Use
  these lots and Correct the count. On Production, Release a run says an
  expired lot is listed and takes nothing, and If something is refused
  says what the dialog says before Release, and that a run made where its
  components sit moves nothing at Release. In Français the new sections
  are Pourquoi une quantité est inférieure à la commande, Un lot périmé,
  Imprimer une liste de prélèvement and Quand le papier et la tablette
  diffèrent; in 中文 为什么数量比订单少, 已过期的批次, 打印拣货单 and
  纸和货架不一致时, the pick list reading Liste de prélèvement and 拣货单,
  the picking note Note de prélèvement and 拣货说明, as the glossary has
  them, a no-break space inside « » and before a colon.
- **MC-620** *(ADR-097, 2a and A8)* As the demo Owner, open Harbour
  Health, SO-DEMO-2's customer: its page says nothing of days left. Edit:
  Days left needed on a lot is empty, its line under it saying a lot with
  fewer days left is not picked for its orders. Type 800 and Save: the
  page reads "Customer needs 800 days left on each lot it is sent. A lot
  with fewer is not picked for its orders." Open Ship on SO-DEMO-2 and
  choose Shelf (SHELF) as Ship from: Focus 60ct's Ship reads 0.0000 and
  the amber line reads "Nothing of Focus 60ct can ship from here. 200 are
  not in stock here. Customer needs 800 days left: 300 here have fewer."
  Type 100: Ship stays off, as nothing can ship from here. Press Choose
  lots: FOC-2609-01 reads "Fewer than 800 days left" under its expiry
  and has a field, and a line under the table
  reads "Customer needs 800 days left: a lot with fewer is not taken
  unless you choose it." Type 100 into its field: an amber line reads
  "FOC-2609-01 has fewer than 800 days left, which the customer needs.
  Ship it only if the customer agrees.", and stays after Use these lots,
  Ship then on.
  Choose Main again, the print's place: FOC-2609-01, as printed, is said
  once in the same amber line. Ship: the order's History, under Order
  shipped, reads "Lots with fewer days left than the customer needs" 1,
  and names no lot. Void the shipment, so the demo stays as described.
  Back on Harbour Health, Edit, empty the field and Save: the page's line is
  gone, and Ship on SO-DEMO-2 reads as MC-615 says. Typed as 1, the page
  reads "Customer needs 1 day left", never "1 days". In Français the field
  reads Jours restants exigés sur un lot, in 中文 批次所需剩余天数, and the
  partner's History names the change "Days left needed on a lot".
- **MC-621** *(ADR-097, R14)* As the demo Owner, on Organization's
  Stock tab, Shipping has "Ship needs a pick list", off, the line under
  it reading "Off: a pick list may be printed or not before Ship." Turn
  it on: the line reads "On: every line must be on the latest pick list
  printed from the place it ships from, and Picked by must be given.
  …", and "A second person checks each shipment" shows under it, off
  (MC-623); Save shipping: "Shipping
  saved", and the organization's History shows Ship needs a pick list
  from No to Yes. Open Ship on SO-DEMO-2: Ship from is Main, "Lots as on
  Print 1", and Ship is on, as before. Choose Shelf (SHELF): a note reads
  "This organization ships from a printed pick list. Print one for Shelf
  (SHELF) first.", Print pick list is the filled button, and Ship is
  off; choose Main again: the note goes and Ship is on. Type 100 in
  Focus 60ct's Ship, Choose lots, put the 100 on Shelf and nothing on
  Blending room, Use these lots, and Ship: it is refused at Picked by,
  "Enter who picked this shipment, as signed on the list.", with the
  focus there (R16); type "Sam Wu" in it and Ship: it is refused at "Why
  it differs from Print 1", which reads "Say why this shipment differs
  from Print 1." with the focus there, and nothing moves (R15); type
  "Part now" and Ship. Open Ship again: under Focus
  60ct an amber line reads "Focus 60ct is not on Print 1. Print the list
  again, or clear its quantity to ship the other lines now.", and Ship
  is off; clear the quantity: the amber line goes. Cancel, void that
  shipment, and Ship opens as at first. Back on Stock, turn it off and
  Save shipping: History shows both changes. In Français the switch
  reads Expédier exige une liste de prélèvement under Expédition, in
  中文 发货前要先有拣货单 under 发货.
- **MC-622** *(ADR-097, R15)* As the demo Owner, open Ship on
  SO-DEMO-2: "Lots as on Print 1", Focus 60ct's Ship 338.0000, and no
  "Why it differs" field. Ship: on the Shipments tab, under the new
  shipment's heading, "Shipped by Demo Owner", today's date and time,
  and "As Print 1", the link
  opening Print 1's PDF in a new tab, and no amber block; the order's
  Activity log entry for it reads Pick list 1, As printed Yes,
  Differences 0 and Reason given No. Void it. Receive 10 Focus 60ct into
  Shelf on Inventory as lot FOC-TEST, expiring a year from today, then
  open Ship: a plain line says
  10 more can ship. Choose lots: put 228 on FOC-2609-01 at Blending room,
  100 at Shelf and 10 on FOC-TEST, and Use these lots: "Why it differs
  from Print 1" appears under the lines, reading "Optional. Kept on the
  shipment, beside what differs."; type "10 bottles had crushed caps."
  and Ship. The shipment reads "Differs from Print 1", and an amber block
  under its lots reads "Differs from Print 1", "FOC-2609-01, Blending
  room (BLENDING): 228 shipped, 238 printed.", "FOC-TEST, Shelf (SHELF):
  10 shipped, not on the list." and "Why: 10 bottles had crushed caps.",
  each lot code kept whole on a phone, never broken at its hyphen;
  its Activity log entry reads As printed No, Differences 2 and Reason
  given Yes, and never the reason's words. Void it and correct FOC-TEST's
  10 away, so the demo stays as described. Correct the count of
  FOC-2609-01 in Blending room down by 10 and open Ship: the amber line
  naming it ends with "See what moved", which opens Movements in a new
  tab for FOC-2609-01 at Blending room since Print 1's day, the
  correction among its rows, while Ship keeps what was typed; correct the
  count back up. On a sale of two lines printed together, ship part of
  one by Choose lots, then the rest of it beside the other: the second
  shipment reads "As Print 1", the first's lots never counted against
  it. In Français the field reads "Pourquoi elle diffère de
  l’impression 1" and the link "Diffère de l’impression 1", in 中文
  "为什么与第 1 次打印不同" and "与第 1 次打印不同".
- **MC-623** *(ADR-097, R16)* As the demo Owner, open Ship on
  SO-DEMO-2: under the lines, "From the signed pick list" heads Picked by
  (optional) and Checked by (optional), each empty, each reading "Name
  as signed on the list", a "Use my name" button beside each. Type
  "Sam Wu" in Picked by and press Use my name beside Checked by: it
  reads Demo Owner. Ship: the new shipment reads "Shipped by Demo Owner ·"
  with today's date and time, then "As Print 1", and under it "Picked by
  Sam Wu · Checked by Demo Owner", with no "entered by". Edit shipment details: Picked
  by reads Sam Wu, Use my name beside each field; make it "Sam Wong" and Save: the tab reads "Picked by
  Sam Wong". The order's Activity log has two entries: Order shipped,
  Picked by Sam Wu and Checked by Demo Owner; and the details changed,
  Picked by from Sam Wu to Sam Wong. Void the shipment. On
  Organization's Stock tab, turn on Ship needs a pick list: "A second
  person checks each shipment" shows under it, off; turn it on, the line
  under it reading "On: Checked by must be given too, …", and Save
  shipping. Open Ship on SO-DEMO-2: neither field says (optional). Type
  "Demo Owner" in Picked by and " demo owner" in Checked by, and Ship:
  refused at Checked by, "Checked by must be a different person from
  Picked by. …", with the focus there, what was typed kept, and nothing
  moved. Make Checked by "Sam Wu" and Ship: it ships. Void it. Back on
  Stock, turn Ship needs a pick list off: the second switch goes; Save
  shipping, and History shows both turned from Yes to No in one entry.
  The demo is as it was. In Français the heading reads "Selon la liste
  de prélèvement signée", the fields Prélevé par and Vérifié par, and
  the switch Une deuxième personne vérifie chaque expédition; in 中文
  "照签过字的拣货单填写", 拣货人, 复核人 and 每次发货由第二个人复核.
- **MC-612** Returns on a sale list each returned unit with its lot (demo: the
  5 units back on SO-DEMO-1).
- **MC-613** Duplicate a sale: a new draft with the same lines and the same
  prices, whatever the price list says now (ADR-049).
- **MC-614** *(ADR-094, R19; Q3a, Q4a)* What comes back from before lot
  tracking. Ship part of a sale of an item that does not track lots, ship
  another part, then start tracking the item's lots. Return some of the
  first part: the return offers it by quantity, naming the lot it goes
  into; once received, Movements shows the return with no lot, then a lot
  change from before lot tracking into that lot, and Stock value is up by
  what it shipped at. Void the second shipment: its goods come back the
  same way. With an item started with nothing on hand, the first return
  makes the lot, made for us, its note the stock on hand when lot
  tracking started; a second return goes into the same lot.

## 7. Invoicing, returns and credit

- **MC-701** Invoice a shipment: the draft shows every amount before issuing.
  Issuing gives the next number with no gap, and copies the seller, bill-to
  and ship-to as they are now.
- **MC-702** Issuing to a customer with no billing address is refused, and
  says to add one; under it, "Open {customer} to add one" opens the
  customer's page. Add a billing address there, go Back and issue: it goes
  through.
- **MC-703** The invoice's PDF: amounts rounded to the currency, tax per
  component, the registered address and tax number.
- **MC-704** Void an issued invoice: a full credit note is issued, and the
  shipment can be invoiced again.
- **MC-705** An RMA with one line to credit and one to replace. Receive the
  goods into the returns bin, then credit. The credit is capped at what was
  returned and invoiced, by value and by tax component.
- **MC-706** The replacement is a draft sale at zero for the replaced line.
- **MC-707** A partial credit with no goods back (a price adjustment). A
  second credit cannot take the total past the invoice.
- **MC-708** Samples never appear on an invoice.
- **MC-709** A credit's preview shows each tax component (GST and PST in the
  demo, on INV-000001), and the issued credit note's totals equal the
  preview exactly.
- **MC-710** Crediting more than is left on an invoice, or on an RMA line, is
  refused with a message that says what is left, not a server error.
- **MC-711** A taxed invoice needs the seller's tax number (ADR-046,
  amended). Clear the tax number on Organization → Profile and issue a draft
  with GST: it is refused, saying to set the tax number, and "Set it on
  Organization → Profile" opens Profile. Set the number, go Back and issue:
  it goes through and prints the number. A draft whose lines are all
  exempt issues without a number. In 中文 the link reads 前往“组织 → 概况”设置.

## 8. Cost

- **MC-801** Settings → Organization: the base currency can be set, and is
  fixed once anything carries a value.
- **MC-802** Stock value: the total, each pool's quantity, value and unit
  cost, and the needs-cost list. The demo's BF-2609 shows 1900.00 CAD. A
  pool with a receipt still needing a cost is marked provisional, and the
  mark goes once the cost is set. Equipment is not stock value: the
  capsule filler, EQ-CAPFILL-01, received on PO-DEMO-10 at 18,500.00 CAD,
  is on Inventory in the Equipment cage but not in Stock value's list, its
  total or its export. Receive it again by hand on Inventory, with no
  price: Waiting for a cost, on Stock value, on Home and in Inventory,
  keeps its count. Its row names the item first, a link to its page,
  with its icon and its code grey under it, and in 中文 by its Chinese
  name where it has one; a lot's code opens its trace (#296). With more
  than 50 pools, as on the large volume seed, By item and lot lists the
  first 50 by the item, "Showing 50 of … items and lots" under them, and
  the total and Provisional are still every pool's: the total is the
  export's Value column summed (R6). In the browser's tools, Network:
  the totals, `valuation/totals`, are read as the page opens and again
  after Set cost, never for a find, Show 50 more or a sort (R6, settled
  at the stop); a find reads its count alone, `valuation/count` (review
  61). With the totals' read blocked in the browser's tools, the page
  says it could not be read with Try again, which reads it again; the
  same for the list's first page (review 79).
- **MC-803** *(ADR-094 amended, R1, R17; ADR-098, R4; #693)* Correct a needs-cost receipt:
  each of its units carries its share once. Receive 40 by hand with no
  price into a lot holding 60 at 2.00, ship 90 of the lot on a sale,
  then Set cost 2.00 on the 40: the lot's 10 read 20.00 on Stock value,
  2.00 each, the rest gone with the 90, and the receipt leaves the
  needs-cost list. Done again with 9 of the 90 returned on the sale
  before the cost: the lot's 19 read 38.00 once costed, 2.00 each, the
  9's share back with them. On an item not tracked by lot, receive 10
  with no price, ship 6 on a sale, Start tracking lots on the 4 left,
  return 3 on the sale, then Set cost 10.00: the start lot's 7 read
  70.00, 10.00 each (review 74). The cost given while stock is away:
  receive 10 with no price into a new lot, ship 6 on a sale, Set cost
  10.00 (the lot reads 40.00 for 4), then return 3 on the sale: the lot
  reads 70.00 for 7, and its Cost history reads the return at 30.00 and
  "Cost of stock already gone" at −30.00 beside the 60.00 the cost put
  there. Void the shipment instead: all 6 come back, the lot 100.00
  for 10.
- **MC-804** Costs and price lists are hidden from a viewer and from any role
  without the permission.
- **MC-805** *(ADR-094, R20, D4, D5)* A cost that follows a move. On
  K2-2609B's page, Cost's history reads its move "Moved in from lot
  K2-2609" with its quantity, and K2-2609's "Moved to lot K2-2609B"; a
  start lot's stock back from before reads "Back from before lot
  tracking". On Stock value, stock moved in from a lot still waiting
  reads "Moved in from lot …. Its cost follows that lot's.", the lot a
  link to its page, and offers no Set cost. Set the first lot's
  delivery's cost: the message reads "Cost set. … of it followed the
  stock moved to lot …", each lot named where several took a part; the
  moved row leaves the list, both lots are valued, and their histories
  read "Cost carried to lot …" and "Cost from lot …", the other lot a
  link to its page, Back returning here. Of 10 received with no price,
  6 shipped and the 4 left moved to another lot, back, then on to a
  third, a cost of 10.00 names the third lot alone, 40.00, and the
  first two hold nothing (#678). A row of a kind
  the tab does not know, in an old tab after a deploy, reads "Other
  change" and "Waiting for a cost", never a stored key, and offers no
  Set cost.
- **MC-806** *(ADR-094 amended, R16; #661)* A return with no cost it
  shipped at. On Inventory, receive 5 of BF-2609's item into BF-2609 by
  hand, why there is no order "Returned": no Waiting for a cost, and
  BF-2609's Cost history reads the row "Received, at the lot's
  average", at the lot's unit cost. Receive 1 "Returned" into a lot
  still waiting for a cost: it is on Stock value's Waiting for a cost
  with Set cost, and Set cost takes one, "Cost set.". A batch's output
  still offers Open run, never Set cost.
- **MC-807** *(ADR-094 amended, R6)* Stock value by the page, on the
  large volume seed. Show 50 more under By item and lot: the next 50
  come below, focus on the first new row's item, the line reads
  "Showing 100 of …", and the total does not change. Open a lot from a
  row after Show 50 more, then Back: the rows shown are there again,
  focus on that lot's link. Find an item or a lot: part of an item's
  name, its code or a lot's code lists the pools that match and how
  many, "… of … match" beside the find box, the second number every
  pool, the find in the address, the total as it was; text nothing
  matches reads "Nothing matches “…”." and "0 of … match", with Clear
  the search, which brings every pool back and takes the line away. The Value header puts the largest first;
  again, the smallest; the Item header puts the item's order back; each
  kept in the address on a reload. With the network turned off in the
  browser's tools, Show 50 more keeps the rows and reads "The next 50
  could not be loaded." with Try again, which reads them once it is back
  on. In 中文 the find reads 查找物品或批次, beside it
  匹配 … 个，共 … 个物品和批次, and the line 已显示 50 个，共 … 个物品和批次.
- **MC-808** *(ADR-094 amended, R6)* A pool worth nothing waits for a
  cost. On Stock value, By item and lot, THE-0915 and B12-2610, every
  unit of each waiting, read "Waits for a cost" under Unit cost, never
  0.00, each with its Value 0.00 and Provisional. Under Waiting for a
  cost, Set cost on B12-2610's 2 returned alone: its row now reads a
  unit cost, still Provisional, its opening 20 still waiting. Export:
  THE-0915's Unit cost cell is empty, its Value 0.00 and Provisional
  true; B12-2610's has its figure. Set THE-0915's cost: its row reads
  its unit cost, and its Provisional goes. In 中文 the cell reads 等待成本,
  in French En attente d’un coût.

## 9. Recall drill (timed)

A recall arrives as part of a code off a label. Time it from the first
search to having the list of customers; the target is **under two minutes**.

- **MC-901** Lot search: type `2609`. Both BF-2609 and FOC-2609-01 appear,
  each with its code; codes starting with the text come first.
- **MC-902** Trace BF-2609: its supplier receipt, the batch it went into
  (FOC-2609-01), and every customer who received that batch, including
  samples and returns. Under its code, its item's name is a link to the
  item's page, and All movements of this lot opens Movements with the
  item's and the lot's chips, a stock card of that lot, Back returning
  to the trace (review 6), with no When chosen, the lot's whole life
  down to its receipt (132b). As a role without `products.view`, the name
  reads as text.
- **MC-903** Trace FOC-2609-01 back: the run, and the ingredient lots it was
  made from.
- **MC-904** *(ADR-093, amended; #639; review 3, 115)* Balances: where every unit of
  the batch is now, each place by its whole path, its warehouse first,
  "Main warehouse › Zone A › Shelf A2 (A2)", where it said "Shelf A2"
  alone. Signed in with the Sales template, which has no
  `locations.view`: Where it is now has no Location column and names no
  place, reading Usable and Not usable, the two adding up to every unit
  of the lot, its quantity at a place not available, or all of it once
  the lot has expired, under Not usable, and under them, once,
  "Warehouses, zones and bins are hidden: your role can't see them. An
  Owner or Admin can change that." (review 3, 115).
- **MC-905** Record the time here and in the release notes.
- **MC-906** *(ADR-044, amended; ADR-094)* On BF-2609's trace, Who received it's
  Export saves the recall list: each row as the table shows it, who, the
  order, the lot and its code, shipped, sampled and returned, and the
  day it first left, also a column on the table. After the lot, its
  Supplier's lot: empty for a code printed by the supplier, "Supplier's
  lot to add" for a code made here with none yet. In 中文 the headers read
  收货方 to 日期, 供应商批号 after 批次, and a row with nobody on record
  未记录收货方. The audit log's line for it names a lot's recall list.
- **MC-907** *(ADR-044, amended)* Open VC-0301's trace, a lot past its
  expiry: beside its title a red chip reads "Expired 4 days ago", with
  as many days as it is, its date in the line under the title; in 中文
  已过期 4 天. Every quantity on the page reads as Inventory's do, "48 kg"
  and "48", never "48.0000". On a lot bought in another currency than the
  organization's, Cost's Paid names its currency's code, "USD 4.20 at
  1.37"; one bought in the organization's own currency reads as the
  panel's other money.
- **MC-908** *(ADR-094, R21)* A recall through a move between lots. On
  a lot, move part of it into another lot of the item, then ship from
  the second lot to a customer who never received the first. On the
  first lot's trace, Who received it lists that customer, its Through
  lot the second lot's code, which opens the second lot's page, Back
  returning to the first lot's page with focus on that link; a row of
  the lot itself reads "—" there. The Export lists them the same. The
  second lot's Where it came from reads "Moved in from lot …", a link
  to the first lot, and its Who received it lists only its own
  customers. Back on the first lot's page, under Where it is now, "Moved
  on to" lists the second lot, its code a link to its page, with all it
  holds now by place, stock it held before the move too, and a lot moved
  on to and emptied since reading "—" and 0; move part of the second lot
  on to a third, and the first lot's page lists the third too. A role
  without `locations.view` reads each lot's Usable and Not usable, no
  place named. Trace the ingredient the first lot was made from: its
  Went into lists both lots, through the same run, its Moved on to none,
  and its recall list reaches the same customer. In 中文 已转至.
- **MC-909** *(ADR-094, R6; #618)* A lot found by its supplier's lot.
  Take a lot made here that carries a supplier's lot, say `Hx-2609`.
  Type part of it, `hx-26`, in the top bar's search: Lots lists the lot,
  its own code above, and under it its item's code, then "Expires" and
  the date, the chip where it is near, or "Expiry to add", then
  "Supplier's lot Hx-2609", each part apart, never run together as
  "FOCUS-60CTNov 19, 2028"; a code made here with none reads "Supplier's
  lot to add", and a lot that does not expire shows its item's code
  alone. Typed whole, `Hx-2609` puts Lots first. The same text finds
  the lot in Trace a lot, its field reading "Lot code or supplier's lot",
  its hint saying a code the lot had before works too, whose result names "Supplier's lot Hx-2609" under the code, or
  "Supplier's lot to add" for a code made here with none; in
  Inventory's search by item and by lot, and
  in Movements' Find an item, lot or order, where, typed whole, the lot
  is offered alone, "Lot … · supplier's lot Hx-2609 · …". In 中文 the
  top bar's line reads 有效期至 … or 待补有效期, then 供应商批号 Hx-2609 or
  待补供应商批号.
- **MC-910** *(ADR-094, R6, R11, R21; #617, #620)* A lot's page says
  how many and where from. On K2-2609's trace, under its title and All
  movements of this lot, "Received by 2 partners" (with "and some with
  no recipient recorded" where something left with no one on record);
  pressing it moves to Who received it, its heading focused. A lot made
  here reads "Supplier's lot Hx-2609" or "Supplier's lot to add" under
  its title, beside its expiry or "expiry to add". Where it came from
  reads K2-2601 "Received from Northside Pharmacy with no order:
  returned", a link to the partner for a role with `partners.view`, a
  receipt of opening stock with no partner "Received with no order:
  opening stock", and BOTTLE-A60's start lot, after Start tracking
  lots…, "Stock on hand when lot tracking started". At 390 px Who
  received it is a card a recipient: who, its order, Through lot where
  it is not this lot, only what it shipped, sampled or returned, and
  the date, nothing cut off at the edge. In 中文 … 个合作伙伴已收货,
  开始按批次跟踪时的现有库存.
- **MC-911** *(ADR-094 amended, R9, R10, E3a)* A lot found by a former
  code, and a recall by the code on the boxes. As the demo Owner, take
  a lot made here, ship part of it on a sale, then correct its code in
  Edit lot details, saying why (MC-334), and ship more on the same
  order. Type the old code, whole, in the top bar's search: Lots lists
  the lot by its code now, "… · was …" beside it, after a lot of another
  item whose code it is today, where there is one; part of the old code finds it too. At
  320 px, a former code of 64 characters ends in "…" and the lot's code
  stays whole (review 86). The
  same text finds it in Trace a lot, in Inventory's search by item and
  by lot, at its place alone when one is chosen, in Stock value's Find
  an item or a lot, and in Movements' Find an item, lot or order, where,
  typed whole, the lot is offered alone, "Lot … · was …". Trace a lot's
  list says "was …" under its code. The lot's own page reads "Lot …"
  with "was …" beside it, and Former codes under the title lists each
  code it had, newest first, with Used until, Changed by and Why. One
  grey line, "was …", sits under its code on Stock's lots, the Lot view
  (on a phone's card too) and Stock value's rows; a lot never corrected
  shows none. On Movements, a row from before the correction says "was
  …" under the lot, one after it nothing, and its Export keeps today's
  code. On the lot's trace, Who received it lists the customer twice,
  what left before the correction and what left after, adding up to
  what was shipped, the first row's Through lot reading "shipped as
  …", the second "—"; at 390 px the first card has a Through lot line
  with the same words. The Export's Lot cell reads "ASH-0601 (shipped
  as ASH-06O1)" on the first row and today's code alone on the second.
  On the order's Shipments tab, the shipment from before the correction
  reads "shipped as …" under the lot's code, the one after it nothing
  more (#696; demo: SO-DEMO-13's B12-2609).
  Return part of what left before the correction on its order: it is
  counted in the first row's Returned, never in a row of today's code.
  In French « anciennement … », « expédié sous … » and « (expédié sous
  ASH-06O1) », in 中文 原编码 …, 发货时为 … and（发货时为 ASH-06O1）.

## 10. Audit

- **MC-1001** Audit log: the changes from the walkthrough appear with who,
  what and when, in words a person can read.
- **MC-1002** A viewer cannot open the audit log.

## 11. Real week by hand (end of milestone)

Not a script: use the app for a week's worth of an imaginary business, then
note what was awkward, slow or confusing. At least:

- **MC-1101** An invoice, an RMA, a partial credit and a replacement.
- **MC-1102** A foreign-currency purchase, with its rate entered.
- **MC-1103** A costed batch.
- **MC-1104** A list-priced sale.
- **MC-1105** Anything that felt wrong becomes an issue, or a fix before the
  tag; the fixes are listed in the release notes.

## 12. Performance (ADR-051)

Before a release, or after a change to a list, a ledger query or an index.
The recipe is in `server/perf/README.md`.

- **MC-1201** `seed:volume --scale small` finishes with no refusal and no
  "sales skipped" warning. At large scale a handful of skipped sales is
  expected: now and then no aisle has two goods free to sell.
- **MC-1202** `npm run perf` passes: every budget, and the concurrency check.
- **MC-1203** `npm run perf:plans` passes, or each scan it reports is fixed or
  allowed with its reason.
- **MC-1204** If a large-scale report exists, nothing grows more than 3×
  without an issue explaining why.

## 13. Backups (ADR-053)

Monthly, after the restore drill has run, and after any change to the
backup scripts or workflows, or to the bucket's rules. The steps are in
`docs/runbooks/restore.md`.

- **MC-1301** Actions → Backup: last night's run is green, and the backup
  it made is in the destination (an artifact, or the bucket), with its
  `.sha256`. The run's summary gives the dump's size and the database's,
  each readable (`2115 kB`, `30 MB`), never `not read`.
- **MC-1302** Actions → Restore drill: the last run is green, and its
  summary shows the organizations restored and how long it took, under 4
  hours (ADR-053's RTO); with `s3`, its step "Check every file has
  its copy" passed too.
- **MC-1303** On a Mac, following the runbook's section 3, the newest
  backup restores into the local database and `restore.sh` reports the
  organizations it found.
- **MC-1304** The private key is in the password manager and on paper, and
  nowhere in the repository, an issue or a chat.
- **MC-1305** The bucket's rules, read by the two commands of the runbook's
  section 7, are its baseline's: three lifecycle rules and three lock
  rules, each enabled, each with the prefix and the days its line gives.
  The monthly copies' lock is 365 days.

## 14. Languages (ADR-054)

Most screens stay in English until their words move into the catalogue,
folder by folder; these check what is already in place.

- **MC-1401** The account menu and the sign-in page each offer English,
  Français (Canada) and 简体中文, every language in its own name. Choosing
  French turns the picker's own label to « Langue » and MUI's own text
  (a table's "Rows per page") to French, at once, with no reload.
- **MC-1402** Signed in, choose 简体中文, sign out: the sign-in page is
  still in it. Sign in on another browser: it opens in 简体中文 too.
- **MC-1403** Signed out, choose Français on the register page and create
  an account: after signing in, and on another browser, it is in French.
- **MC-1404** In English, nothing has changed: dates read as the browser's
  English writes them (10 Oct 2026 with a British browser, Oct 10, 2026 with
  an American one), and quantities and money as before.
- **MC-1407** On a product with a named variant, Edit names: give it a
  name and description in 简体中文 and its variant a name, and leave
  Français blank. The page lists the Chinese name; reopening the dialog
  shows all three as saved. Clear the Chinese name and save: it is gone.
  A description typed with no name in that language is refused before
  saving, saying which language. Then, with the items named in English
  (MC-1425): the names table's first column is English, each row's own
  name in it with Item's own name, or Variant's own name, under it in
  grey, never Missing; Edit names has no English field, a blue line
  saying the item's own name, named, is its English name, changed with
  Edit. Add item's Name and Size or variation, Edit's Name, and Add
  variant's and a variant's Edit's Size or variation each say In English
  under them, in 中文 用英文填写; before English is chosen, none says a
  language, and the table has no own column. Before it is chosen, too,
  each row's own name has Item's own name, or Variant's own name, under
  it in grey, and a grey line above the table says the language items
  are named in isn't chosen yet, which a screen reader reads with the
  table as its description. As the demo Owner it ends Choose it in
  Organization → Documents, the link opening the Documents tab at Item
  names, in view under the bar, its heading focused; as a Viewer it says
  someone who can change the organization's settings can choose it
  there, with no link. In 中文 and Français the line reads in each.
- **MC-1408** With 简体中文 ticked under Item names, Names documents
  require, on the Organization page's Documents tab, in an organization
  whose items are not named in 中文, and a customer set to Chinese,
  issuing an invoice for an item with no Chinese name is refused naming
  the item and its code; once it has one, a variant with a name of its
  own and none in Chinese is refused naming the variant by its code and
  its name ("The variant …"). On the item's page, Names in other
  languages is one table, the item's row and each named variant's
  ("Variant FOC-30"), with 简体中文 marked Required on
  documents: the missing name reads Missing with Add, and a line at the
  top names it and says orders and invoices holding the item cannot
  print. Add opens Edit names with that field focused, 简体中文 marked
  required, and its intro no longer says a blank prints the item’s own
  name there. The line, the intro and the refusal name the language in the
  reader's language, alike: the Chinese name and has no Chinese name, le
  nom en chinois and n’a pas de nom en chinois, 物品的中文名称 and
  没有中文名称; never 简体中文 inside an English or French sentence. With
  English checked too and the app in 中文, the line says 物品的英文名称 and
  Edit names' fields 名称（英文）, as the exports' columns say, never 英语
  or 法语. Once added, the invoice issues, and its printed lines show the
  Chinese names. In an organization registered with the app in 中文, so
  its items are named in 中文, the Documents tab shows Items are named in
  简体中文 with no Not set to choose, and 简体中文 under Names documents
  require ticked and greyed, Met by each item’s own name in green; the
  same invoice issues with no Chinese name kept, its lines printing each
  item's own name.
- **MC-1409** On a partner, Document languages: left alone, the first
  reads The organization's default and the second Nothing else, never a
  blank box. The first offers the
  organization's default and each language; the second is greyed out
  until a first is chosen and never offers the first again. Set Français
  then English and save; ship to that partner: the shipment carries
  fr-CA and en. Set the first back to the default: the second clears with
  it, and the next shipment takes the organization's pair. The earlier
  shipment keeps its own. A role without partners.update sees the section
  but cannot save it.
- **MC-1410** In Français, receive 2,5 of an item: it is recorded as 2.5
  (the API's form) and shown as 2,5000 everywhere it appears — the stock
  list, the movements page, the history. Typing 1 234 or 1.234,5 is refused
  on the field itself, before anything is sent, with an example written
  1234,5. In English, 2.5 behaves exactly as before, and 1,234 is refused
  the same way. The same holds for an order's quantities and prices: raising
  one, adding a line, editing a line, which also opens showing its numbers
  the reader's way; receiving a line; shipping, whose quantities and lot
  picks open the reader's way and whose stock preview still works with a
  French 2,5; and taking a return. An invoice line's price, and a credit's
  quantities and prices, likewise: the credit's figures wait, and say why,
  while a number holds a thousands separator. Authorizing a return's
  quantities, likewise; and a run's planned quantity, its output, the
  amounts used at close, and the lot amounts chosen at release, which open
  the reader's way and must still add up exactly. A recipe's batch size and
  its components' quantities per batch, likewise; and a cost's unit price
  and exchange rate; a price on a price list; and a tax rate and an
  exchange rate in settings, which open the reader's way.
- **MC-1411** On the Organization page, Document languages: the first
  has no "default" option and Save stays off without one; the second
  behaves as on a partner. Set Français then English and save; ship to a
  partner with no languages of its own: the shipment carries fr-CA and en.
  A partner with its own pair is unaffected. Item names, above it:
  ticking and unticking back a language under Names documents require
  leaves Save item names off; ticking 简体中文 and saving survives a
  reload. A role without organizations.update sees both sections but
  cannot save them.
- **MC-1412** Documents follow the customer, not the reader. With the
  screens in English, a partner set to Français then English: ship, open
  the shipment's Packing slip — every heading in the PDF reads "French /
  English" at the same size, figures once with a decimal comma, the unit
  named in both. Invoice it: the draft's PDF is already French and
  English, with no item names in French yet; issue it with a French name
  on one product, and its line shows the French name and the English
  under it at the same weight, the other product's name once. Credit it,
  change the partner to 简体中文 alone, and print the credit note: still
  French and English, as its invoice was. A partner in 简体中文 alone
  prints Chinese only, glyphs Chinese rather than Japanese forms. A PDF
  holds the document only, nothing of the app, in any language.
- **MC-1413** Signed out, in 简体中文, sign in with a wrong password: the
  banner reads 电子邮箱或密码错误。请检查后重试。, not English; in Français,
  L’adresse courriel ou le mot de passe est invalide. Vérifiez les deux et
  réessayez. Signed
  in as the demo Owner, in Français, Move everyone to… on Owner's page,
  to Admin: the refusal, that ownership is transferred first, is French. In 简体中文, ship more than an order has outstanding, cancel an
  order goods have moved against, and release a run under an expired
  licence: each refusal is Chinese, the statuses in it too (已确认, not
  "confirmed"). A request with a field the server refuses, such as a
  quantity of -1 sent with curl and `Accept-Language: fr-CA`, is refused
  in a French sentence saying what to fix, naming no field (Saisissez un
  nombre supérieur à zéro, d’au plus 4 décimales.), once however many
  lines it refuses; a field the API does not know is named as the API
  names it. The same
  requests with no Accept-Language answer in English word for word.
- **MC-1414** With the account's language set to Français, request a
  password reset: the email (Mailpit) is French, subject included. Sign
  out, switch the page to 简体中文, and request one for an account with
  no language chosen: Chinese. Sign in from a new browser: the security
  email and the bell's notification are in the account's language. Close
  an order line short: a member set to English reads "will not be
  delivered in full" while a member set to Français reads it in French.
  Signed in to an account with no language chosen
  (`update users set locale = null`), the browser's language set to
  Français: change the password, then delete the account and keep it.
  The three emails are in French.
- **MC-1415** *(ADR-054's November 2026 amendment, R12)* A guide's bold
  words are the screen's. In English, Français and 中文, open Help on
  Home, Items and People: every word in bold is a button, heading, tab,
  column, filter or status the page shows, as the page words it, such as
  Customise Home, Show all in Items and Active this week (Actif cette
  semaine, 本周活跃). Home's three moments (every day, the first two weeks,
  a new organization), Items' example paths such as Packaging › Bottles,
  and a row's stock on hand read as plain words, not bold.
  `client/src/help/guides.test.ts` holds that each bold phrase is the
  text of a message in the guide's language, and lists with why the few
  kept on purpose: a chip's ×, Numbering's {YYYY}, the permissions' and
  templates' names the server sends, and the glossary's words that Words
  you’ll meet explains; by hand, that each is on the page the guide names.
- **MC-1416** *(ADR-054's November 2026 amendment, R4 and R8)* The
  glossary's Words not to use and Quebec typography. In 中文, the Account
  page's button for a person's picture reads 添加头像, and Help on Account
  and on People says 头像 for it, never 照片; an item's photos still say
  照片. A PDF chosen as your own photo is refused with 头像必须是 PNG、JPEG
  或 WebP 图片, and one added to an item's images with 照片必须是…. Help on Items says 一个商品，两个市场, not 产品. In Français, Add
  item asks « Qu’est-ce que c’est? » with no space before the ?, and on a
  phone (390 px) no line of Help on Home or Items starts with a colon.
  `node scripts/i18n-rules.mjs` holds each, in both packages'
  catalogues and every guide; by hand, that 头像 reads as the person's
  picture where it stands. It refuses too a translation the same as its
  English, ignoring case, spaces and punctuation, unless the English has
  no word outside its placeholders or the script's `SAME_AS_ENGLISH`
  lists the message with why, so Inventory → Movements in Français names
  a deleted member Utilisateur supprimé, never Deleted User. In 中文, a
  word the app fills in itself meets the Chinese around it with no space:
  the top bar's lookup ends 在物品中查看全部, a built-in role's page
  says 如需调整管理员, and in Mailpit an invitation sent as Admin reads
  邀请您以管理员的身份加入, while one as Warehouse, a role made here,
  keeps a space each side, 以 Warehouse 的身份加入. The inviter's
  notification, once it is accepted, says the role the same way,
  并以管理员的身份加入了, and Members → Invite, given a member's address or
  after a link is copied, says 角色为管理员 for a built-in role and
  角色为 Warehouse for a made one; the check refuses a
  space between Chinese and each placeholder the glossary's Placeholders
  filled with Chinese words lists, where its row holds. A person's or an item's name keeps its
  message's spacing (#573). In 中文, Items → tick one item → Set category
  → its own category: the field's help reads 它已经在这个分类里了。, and
  with two ticked, 这些物品已经都在这个分类里了。: a plural says exactly
  one with =1, since the check refuses its one, a category Chinese never
  uses (Intl.PluralRules), so never shown.
- **MC-1417** *(ADR-054's November 2026 amendment, R10 and R11; #149)*
  The words settled for the reviewer who reads only Chinese. In 中文: a
  shipment's Create invoice reads 创建发票, and the draft's Issue still
  开具; issuing for a customer with no billing address is refused naming
  its 开票地址; a location's Not available chip reads 不可发货; a retired
  partner, address, location, price list or tax code reads 已归档 and its
  button 归档, while a discontinued item keeps 已停用; Inventory → a row's
  Ship out opens 出库 (Sortie de stock in Français), and an order's Ship
  still reads 发货 (Expédier); the Organization page's tax field and an
  invoice's PDF both say 税号. `node scripts/i18n-rules.mjs` refuses
  账单地址 and 税务登记号 in any message or guide, by the glossary's Words
  not to use, so a later round cannot bring them back. The glossary's
  Settled messages hold four whole texts in 中文: the Account page's
  title 我的账户, the refused page's 您尚未登录, the refusal's
  没有{language}名称 and the invitation email's 有效期到 {date}结束. The rules check fails where a catalogue's text for
  one differs from its row, the decide step keeps today's for each, its
  Reason Settled, and import refuses a correction to one, naming it. In
  every language, the top bar's lookup
  for a lot ends with Show all in Inventory (Tout afficher dans
  Inventaire, 在库存中查看全部), the page it opens, and for a production
  run with Show all in Production (Tout afficher dans Production,
  在生产中查看全部), as the menu names it; Help's list of
  guides names the page at `/lots` Trace a lot (Tracer un lot, 追溯批次),
  as the menu does. That guide's own title says it too, and so do the
  links to it at the foot of the Inventory, Movements and Production
  guides, in each language. Help in 中文 on Inventory, Locations, Trace a
  lot, Partners, Price lists, Tax codes, Invoices, Returns and
  Organization uses the same words.
- **MC-1418** *(ADR-054's November 2026 amendment, R11; #148)* A refusal
  says what to do next, in words the screens use, in English, Français
  and 中文. Locations → a shelf that holds stock → Add inside: the dialog
  says anything already there has to move to another location first,
  and adding one anyway is refused with "Move its stock to another
  location first" (Déplacez d’abord son stock vers un autre emplacement,
  请先将其库存移至另一个存放地点), as Help on Locations says; never a child
  location. Settings → Exchange rates → Set a rate of 0, or 1.123456789:
  "Enter a rate greater than zero, with up to 8 decimal places.", with
  no field name and nothing about strings; the same for an exchange rate
  of 0 in Set cost. Release a run whose item has no recipe: the dialog
  says to create one and promote it (mettez-la en vigueur, 启用), the
  recipe's own button. Settings → Tax codes → a rate of 5.12345: "Enter
  a rate as a percentage from 0 to 100, with up to 4 decimal places.",
  never components.0.rate; Settings → Organization → a base currency of
  C4D: "Enter the currency as three letters, such as CAD or USD."; an
  address's Country of C: "Enter the country as two letters, such as CA
  or US.". Account → Your details → a Work phone of 604-555-0100 ext 12:
  "Enter the work phone in digits, such as +1 604-555-0100, and put an
  extension in Extension."; an Extension of ext 12: "Enter the extension
  in digits only, such as 214.", and neither is saved. Each in Français
  and 中文 too, with no field name, index or "sent as a string" in any.
- **MC-1419** *(ADR-054's November 2026 amendment, R11; #501)* Latin
  names in a Chinese list keep a space from 和 and 或 (ADR-090). On a
  freshly seeded demo, in 中文, as Chloé Tremblay (Viewer): Account → 权限
  ends 需要做更多，请联系 Demo Owner、Anika Sharma 或 Daniel Okafor。, a
  space each side of 或 and none beside 、; Home's line where its main
  action would be, and Orders' where a new order would be, name them the
  same way. As the demo Owner, invite someone as Warehouse and Sales:
  Members' Invited lists the invitation's roles as Warehouse 和 Sales,
  while one as Admin and Viewer reads 管理员和查看者, with no space; the
  invitation's email in Mailpit, sent in 中文, names them Warehouse 和
  Sales too, since the server's lists join the same way. Every other
  list joins so: Roles → Delete on a made role two members hold names
  them with a space each side of 和. So do the server's refusals and
  History: a new sale of two items with no price, confirmed in 中文, is
  refused naming the two codes with a space each side of 和, and in
  English with "and" between them, never a comma alone; ship two lines
  of a confirmed sale together, and its History's 物品 joins each code
  and quantity by 和 the same way. Close a run with two components used
  well over plan: in Français, the bell lists them as BLEND-D3 : 50 % et
  CAPS-D3 : 50 %, a no-break space before each colon and each %; in
  English and 中文, BLEND-D3: 50%.
- **MC-1420** *(ADR-054's November 2026 amendment, R11; #486)* What a
  file may be, in plain words first, its size never broken from its
  unit. On the Account page, under your photo: A photo or picture, up to
  5 MB (PNG, JPEG or WebP). In Branding, each logo's line starts A
  picture …, and an item's Images, while it has room, Up to 8 photos,
  each up to 20 MB (…). In 中文 the photo's line reads
  一张图片，最大 5 MB（PNG、JPEG 或 WebP）。 In each language, on a phone
  (390 px) and on the laptop at Larger text, 5 MB, 2 MB and 20 MB (5 Mo
  in Français) each stay on one line. The rail's foot in 中文 is MC-3511.
- **MC-1421** *(ADR-054's November 2026 amendment, R11; #512)* An empty
  date field shows no format the reader cannot read. In 中文, in a
  browser set to English (Canada), Orders' 预计日期（起） and 预计日期（止）
  are empty boxes with their calendar icon, with no yyyy-mm-dd. Click
  one: the browser's own format appears, to type into; choose a day and
  it shows; clear it and leave the field: the box is empty again. The
  same for every date field left empty, such as Invoices', the audit
  log's and a new licence's; in Safari, an empty one shows no grey date
  of today.
- **MC-1422** *(ADR-054's November 2026 amendment, R11; #505)* The
  welcome's trade words, said in plain words where they are first met.
  On a freshly seeded demo, as Chloé Tremblay (Viewer), Account → What
  you can do here: Stock and locations ends the history of each lot (one
  batch of an item, with its own code); Items and licences names recipes
  (what goes into each item made here); Production, production runs
  (each makes one batch from a recipe); Invoices and returns, credit
  notes (each gives back part or all of an invoice) and return
  authorizations (agreeing what a customer may send back). Each is
  explained once: an Admin's Production goes on to plan and release
  runs, plainly. Home's welcome card (MC-3207) and a role's page say the
  same, in Français and 中文 alike, such as
  每个批次（一个物品的一批货，有自己的编码）的历史记录.
- **MC-1423** *(ADR-054's November 2026 amendment, R11; #511)* Help on
  Home starts with its words. As the demo Owner on Home, open Help: under
  the three moments, Words you’ll meet comes first, ahead of Every day.
  It says a Lot is one batch of an item, with its own code and expiry,
  and Out is an item with none left to sell, with no reorder point or
  usable and coming in it; Late, Expiring soon and Licences expiring
  follow. Where each tile leads gives each tile one short line, and each
  still opens the page it names. At 390 px the first screen of Help on
  Home reaches the words before any tile. In Français (Les mots que
  vous verrez: Lot, Épuisé) and 中文 (常见词: 批次, 缺货) the same.
- **MC-1424** *(ADR-054's November 2026 amendment, R9)* The
  pseudo-language. With `npm run dev`, the sign-in page's and the account
  menu's language picker offer en-XA last, by its tag. Choosing it turns
  every screen into longer, accented English, each text bracketed, as
  `[Šíğñ íñ one]`, on the same page: a word in plain English is one the
  catalogue lacks, and a text missing a bracket is cut by its box. A
  server message, such as a wrong password's refusal, stays plain
  English; signed in, the account is saved as English, and en-XA stays on
  the screens. Choosing another language puts it back. On a phone the
  top bar's words give way by en-XA's own width, as each language's do
  (MC-1561): at 390 px its icons stand alone, and nothing scrolls
  sideways; from about 529 px wide its words are back under them. The
  deployed app, or `npm run build` then `npm run preview` in client/,
  offers no en-XA, and the build stops if a change would ship it.
- **MC-1425** *(ADR-054's amendment for #531, R3, R4 and R8)* Choosing
  the language items are named in. As the demo Owner of a demo made by
  `npm run seed:demo` with no email (one seeded into an account that has
  its language set already keeps no English names to choose between),
  Settings → Organization → Documents: Item names comes first, above
  Document languages. Items are named in reads Not set; ticking English
  under Names documents require brings a blue line, never an amber one,
  saying to choose the language; Save item names stays off until
  something changes. Choose English and Save, through each of the
  confirmation's cases:
  - **Loading:** with the network slowed (the browser's Slow 3G), Name
    items in English? opens with placeholders, its Name items in English
    greyed; never Confirm.
  - **Failed:** offline, it says it could not read, with Try again, which
    reads it once back online.
  - **Rows to choose:** it says the own names of so many items will count
    as English names and that nothing is translated, then that 1 copy
    goes (Vitamin D3's English name, the same as its own), and lists
    Calm 90ct beside Calm, 90 capsules, with 0 of 1 chosen under it.
    Press Name items in English with the row left: nothing is saved, the
    row says Choose one to keep, a line above names it as a link, and
    focus is on its first choice. The Own name heading chooses it on
    every row shown; All and Only those left show the rows and those
    still to choose, each with its count.
  - **A list changed meanwhile:** in a second tab, change Calm 90ct's
    English name in Edit names; back in the first, press Name items in
    English: the refusal, focused, says nothing was saved, and the row,
    read again, is marked New with no choice.
  - **Saved:** choose its English name and press the button: "Items are
    named in English. 1 copy removed and 1 item renamed.", each part only
    when it is not zero. Not set is offered no more; English shows ticked,
    greyed, Met by each item’s own name. History on the organization
    lists Items named in, from nothing to English, with the copies
    removed and the items renamed; Calm 90ct's own History, its new name
    from and to, by the demo Owner, with Renamed by choosing the items’
    language: English, so it never reads as an edit made on the item.
  - **Nothing to choose:** register a new organization, add an item, and
    choose 简体中文: the dialog says its own name will count as Chinese
    names, no longer as English names, lists no rows, and saves at once.
  - **More than 500:** in `foundation_perf_large`'s largest organization,
    choosing Français is refused under Items are named in, saying how
    many differ and that at most 500 can be chosen at once, focus on the
    field and no dialog.

  On a phone (390 px) the dialog is a card, as a confirmation is, its
  two buttons pinned at its foot while the list scrolls, each row a card
  under Every own name and Every English name. In Français the title reads Nommer les
  articles en anglais?, in 中文 以英文命名物品？. A Viewer sees the
  section greyed, with no Save.
- **MC-1426** *(ADR-054's amendment for #837, R2 and R4)* A Location
  reads 存放地点 at every depth, and a Site 场所. As the demo Owner in
  中文: the menu reads 存放地点. Inventory's Stock heads its column
  存放地点, and its filter reads 全部存放地点 until a place is chosen.
  Movements' filter by place reads 存放地点, and Main chosen shows as
  the chip 存放地点：Main. SO-DEMO-2's Ship names its field 发货地点,
  starting at Main · 整个场所. In a newly registered organization,
  Locations' empty page reads 暂无存放地点。请先添加一个场所——一栋建筑或一个地址。,
  and Add location's types read 场所, 区域, 通道, 货架 and 货位. Help on
  Locations is titled 存放地点, and in Help a 此处 or 该处 has its place
  in the same sentence or the one before, as Production's Release step
  reads 若生产订单就在该存放地点生产. Beside 存放地点 the verb is 放, as
  Help on Inventory opens: 库存显示您有什么、放在哪里, and Home's Getting
  started reads 添加存放地点 over 放库存的地方：仓库、货架. None of these
  reads 库位 or 站点, and in
  English and Français each reads as before.
- **MC-1405** *Skipped for now (6 October 2026), and still owed (13
  November 2026): no fluent reader yet. In its place, as ADR-054's
  November 2026 amendment decided, ChatGPT's review rounds went in, round
  2 and an extra round in each language and the guides, each text
  through the decide step's two checks, the rules check and the meaning
  check, before import; round 1's glossary findings went in, in each
  language, only on a message no later round changed, where each still
  held against today's text, and its findings on a message that still
  broke the glossary, whichever round had read it, since the glossary
  wins over any round; its other suggestions are overtaken; French and
  Chinese stay beta, and release notes say so.
  `client/src/i18n/label-groups.test.ts` holds that the labels a
  screen shows together, a status set, a filter's choices or a select's
  options, by their messages' ids, are worded apart in every language.*
  When one is: someone fluent in each language reads every
  message, screens and server both, Help's guides, and `docs/glossary.md`,
  and their corrections are in the catalogues and the guides:
  `node scripts/i18n-review.mjs export` writes `review/fr-CA.xlsx` and
  `review/zh-Hans.xlsx`, and the guides' `review/fr-CA.guides.xlsx` and
  `review/zh-Hans.guides.xlsx`; each reviewer fills in the Correction column;
  `node scripts/i18n-review.mjs import review/fr-CA.xlsx` writes them
  back, refusing the whole file if any correction loses a placeholder;
  then `npm run i18n:check` in client/ and server/ and
  `node scripts/i18n-rules.mjs`, as import's last line says, and one
  commit. A
  later round reads only what changed: `node scripts/i18n-review.mjs
  export --since <commit>`, the commit the last round was exported at,
  writes `review/fr-CA.since-<commit>.xlsx` and its Chinese pair beside
  the full export, not over it. Its rows are the messages new since, or
  whose English or translation changed, the last column saying which;
  English changed only in its apostrophes or quotation marks is left out,
  and the count printed. A commit git cannot find is refused. Import reads
  either file, and names a corrected row whose message was removed since,
  or whose English or translation changed since, English changed only in
  its apostrophes or quotation marks aside, writing nothing until that
  row's Correction is cleared; the next round reads that message at its
  new text. A workbook without the English or Translation title is
  refused, naming it; one whose tags carry a namespace prefix (`x:row`,
  `x:c`), as some of ChatGPT's do, is read as any other. The guides'
  workbook (#150) has a row per section, Id `home#today`, and the guide's
  title and opening as `home`, each the
  Markdown as written, its heading line included, its id and links listed
  as what to keep; with `--since`, the sections new or changed since, in
  `review/fr-CA.guides.since-<commit>.xlsx`. `export --only catalogues` or
  `--only guides` writes one kind alone. Import writes a corrected section
  over its own in the guide and nothing else, refused as a message is when
  its English or translation changed since, and when its first line is
  not its heading with the same id (the opening's, the guide's title),
  another line is a heading, or it links elsewhere than the English; then
  `npx vitest run src/help/guides.test.ts` in client/, as import says.
  With no fluent reader, `node scripts/i18n-decide.mjs --chatgpt <file>
  [--claude <file>] --out <file> --meaning` decides each row from
  ChatGPT's review and Claude's, ChatGPT leading, and writes a workbook
  import takes whole: a row a review changed whose English or translation
  changed since the export is set aside, its Correction cleared; each text
  must pass `scripts/i18n-rules.mjs`, which refuses one left the same as
  its English, and import's own checks, and, with `--meaning`, Claude's
  meaning check through the API, or it falls back to the other review's
  text, else today's, but a text whose only problems are a space beside
  a placeholder the glossary's Placeholders filled with Chinese words
  lists, or a plural's branch for a category its language never uses
  (one in Chinese), has that space taken out and that branch dropped
  instead, and is today's where they were all a review changed; Reason
  and Fallback say why beside each
  row, and the counts are printed. A message the glossary's Settled messages hold
  keeps today's text whatever a review says, its Reason Settled, and
  import refuses a correction to one. Where only Claude changed a
  message, today's stays unless it fails the rules check or, with
  `--meaning`, the meaning check; then Claude's goes in where it passes
  both, and the counts say in how many today's was found wrong. The
  meaning check rejects only a serious change: the meaning reversed or
  contradicted; a number, date, amount, name, role, screen label or tax
  wording changed; information the reader needs dropped; a claim the
  English and the message's id do not support. It passes a text that
  states what the context implies, uses the glossary's word, or says it
  more plainly; each request gives the message's id and the glossary's
  Terms, and each answer its reason before its verdict. Without
  `ANTHROPIC_API_KEY`, `--meaning` is refused, naming `read -s
  ANTHROPIC_API_KEY && export ANTHROPIC_API_KEY`; its answers are kept in
  `review/<language>.meaning.json` by the model and the check's version,
  so a second run asks only what is new, and another model or version
  asks every text again. Before the first run, `node
  scripts/i18n-decide.mjs --calibrate` asks the meaning check about 20
  texts copied from the catalogues, each with one error planted (a "not"
  dropped or added, a number, a clause, before tax for including tax, a
  name) and again unchanged, and about 20 of ChatGPT's correct rewrites,
  read by their ids from round 2's `review/zh-Hans.chatgpt.xlsx` and
  `review/fr-CA.chatgpt.xlsx`, never one message twice in a request; it
  prints each caught or missed and passed or flagged, with the three
  scores, and exits 1 under 18 of 20 caught, or over 2 of 20 unchanged or
  over 2 of 20 rewrites flagged, a text it leaves unanswered counted as
  flagged, keeping nothing; a workbook or a rewrite not there is refused
  before anything is asked. On a failure, run no decide step with
  `--meaning` until the calibration passes.
- **MC-1406** In Français and in 简体中文, every area converted so far
  reads entirely in that language, with no English left on it:
  - signed out: sign-in, register, forgot-password, reset and verify,
      including the rate-limit message after too many sign-ins;
  - the frame: the navigation bar, the drawer on a narrow window, the
      account menu, the notification bell, the email-confirmation banner,
      the page-not-found screen and the could-not-reach-the-server screen.
  - shared pieces: the colour-mode choices, Cancel and Saving… in every
      dialog and settings section, Load more, the Back button, a picker's
      "no matching items", and the page shown when a screen breaks;
  - the account: the Account page with its language picker, the
      password form and its devices-signed-out message, Your devices
      and Recent activity;
  - products: the list, the detail page with its variants, and the
      add-product, add-variant and edit-variant dialogs, including each
      product type and unit of measure by name;
  - partners: the list, the detail page with its addresses and contacts,
      and the partner, address and contact dialogs;
  - locations: the tree with its chips, and the add and edit dialogs,
      each location type by name;
  - inventory: the stock list in each grouping, the action menu, the
      receive, move, sample, correct and lot dialogs, a pile's history,
      the movements page with its reasons, and tracing a lot;
  - orders: the list with its filter and statuses, raising an order,
      the order page with its lines, and the edit, duplicate, close, add,
      edit and close-short dialogs; receiving a line, shipping with its lot
      preview, the shipments and returns on an order, voiding a shipment,
      taking a return with its reasons, and linking a return to an RMA. The
      packing slip is a PDF in the customer's languages, not the
      reader's (MC-2501);
  - invoices: the list with its status tabs, an invoice with its lines,
      totals, parties and credit notes, the draft's details and tax code,
      the line, issue, void, credit and delete dialogs, and a credit note's
      page. The invoice's and the credit note's PDFs are in the customer's
      languages instead (MC-2501);
  - returns: the RMA list with its status tabs, raising an RMA with each
      line's resolution by name, an RMA's page with closing, cancelling,
      linking a return and raising a replacement;
  - production: the runs list with its statuses, planning a run, a run's
      page with its components, lots and variances, and the release (with
      its licence warnings), record-output, close and cancel dialogs;
  - recipes: the recipe panel on a product with its versions and statuses,
      the new-recipe, add-component and edit-component dialogs, archiving,
      new version and promote with their tooltips, and the licence on a
      version;
  - costs: the stock value page with what waits for a cost and why, a
      lot's and a run's cost panels, and setting a cost;
  - licences: the register with each licence's status (Current, Expires
      in N days, Expired, In force from, Withdrawn), adding and editing one,
      and what a batch was made under on a run and a lot trace;
  - price lists: the lists, a list with its prices, creating and editing
      one, setting a price, the picker (a retired list marked so), a
      partner's lists and the organization's default;
  - settings: the Organization page's sections and licence policy, tax
      codes with their rates (9,975 % in French), and exchange rates;
  - members: the list, changing a role and inviting a member, with the
      built-in roles (Owner, Admin, Viewer) named in the language and a
      role the organization named itself shown as named;
  - audit: the audit log with its filters and the History panel on a
      record, timestamps, action names, field names and their values in
      the language ("Commande expédiée", not "Order shipped"), and no id
      anywhere (ADR-076, section 29).

  A refusal from the server (a wrong password, a rule broken) stays in
  English until the server translates (ADR-054, step 6), and so do
  notifications written before that.

## 15. The look (ADR-055)

The screens are being redesigned in steps; these check what is in place.
Paper is checked first because it must not change at all.

- **MC-1501** Open the demo's INV-000001 and press Print, in light mode
  and again in dark: the PDF opens in a new tab, black on white with
  nothing of the app, the same in both modes, with the layout ADR-055
  approved (ADR-071). The packing slip and the credit note the same.
- **MC-1502** In light and in dark, walk Inventory, SO-DEMO-1 and INV-000001.
  Every word is readable; the page is tinted and its panels white (dark grey in
  dark), with borders rather than shadows; table heads are tinted and quieter
  than the rows; figures line up down their columns.
- **MC-1503** The orders list with Show set to All: Confirmed is a quiet blue
  tint, Draft and Cancelled grey, Shipped and Received green, each chip with
  dark text in light mode and light text in dark.
- **MC-1504** Press Tab through a page: every button, link, field and menu shows
  the same ring as it takes focus, in both modes.
- **MC-1505** In 简体中文 the text is the system's Chinese font (PingFang on a Mac,
  Microsoft YaHei on Windows), never a serif fallback, with more room between
  lines than in English.
- **MC-1506** On a phone or tablet, buttons, icon buttons and table rows are at
  least a fingertip tall; with a mouse they are compact.
- **MC-1507** From 1200px wide the navigation is a dark rail beside the page:
  the daily work first (Inventory to Production), then Records (Licences,
  Items, Partners, Locations, Trace a lot, Stock value, Audit log), then
  Settings (Organization, Members, Tax codes, Exchange rates, Price lists).
  The current page is highlighted, and the rail stays put while the page
  scrolls.
- **MC-1508** Fold the rail with the arrows at its top: only icons remain,
  each naming itself when pointed at, and following one still works. Reload:
  it stays folded. Unfold it again.
- **MC-1509** Below 1200px the rail is gone and Menu, its word under ☰,
  opens the same three groups in a drawer; choosing a page closes it. Widen the window past
  1200px with the drawer open: it closes and the rail appears.
- **MC-1510** As a Viewer, groups with nothing the role may see are left out
  entirely, heading and all; nothing in the rail leads to a refusal.
- **MC-1511** The account menu holds the email, Your account, Colour
  mode, Language and Text size, and no Your devices, which Your account
  and the sign-in emails still open (ADR-091), each named in words above its select
  (ADR-091), and Sign out, and no settings. In Français and 简体中文 the
  rail's headings and Collapse/Expand read in that language.
- **MC-1512** Open SO-DEMO-1: its title is SO-DEMO-1, Confirmed beside it in a
  quiet blue, and "Selling · Northside Pharmacy" under it. The sections are
  tabs (Items, Shipments, Returns) beside a summary that stays in view while
  the page scrolls.
- **MC-1513** The summary holds the order's actions (Close order, Edit,
  Duplicate, History), then Complete 0 of 1, then Money (CAD): order value
  14,994.00 before tax, invoiced 10,495.80 and credited 52.48 including tax,
  net invoiced 10,443.32, not yet invoiced 4,998.00 before tax. Each label
  says whether tax is in it.
- **MC-1514** "1 return not yet settled" is amber under the items figures;
  choosing it opens the Returns tab, where the crushed carton offers Link to
  RMA.
- **MC-1515** Choose Shipments, then refresh: still on Shipments, and the
  address ends ?tab=shipments. Go to INV-000001 from there and press Back:
  Shipments again. Press Back once more: the page before the order, not the
  Items tab. Type ?tab=nonsense on the address: Items opens and the address
  loses it.
- **MC-1516** A purchase (PO-DEMO-4) has no Shipments or documents tab
  and no money group: Items, Receipts (MC-321), Returns, its returns to
  the supplier (MC-4409), and History.
  Below 900px the summary sits above the tabs.
- **MC-1517** On SO-DEMO-1's Items tab, quantities read without padding zeros
  (600, 400, 7, 200), and Credited shows 2 in amber, since 5 of the 7 returned
  are not settled. In Français, 1 234,5 reads with the French separators.
- **MC-1518** A line's corrections are in its ⋮ menu (Edit and Use list price
  until anything is received or shipped against it, Close short; Reopen on a line closed short; Remove on a draft with more than
  one line), and each opens or does what its button did. On a purchase,
  Receive stays on the row. With a keyboard, Tab reaches ⋮, Enter opens it and
  the arrow keys move through it.
- **MC-1519** On the Shipments and Returns tabs, a lot's quantity reads "400
  each", and a lot within 90 days of expiry shows its days left beside the
  date (FOC-2609-01 is a year off, so the date alone).
- **MC-1520** On SO-DEMO-1, Ship is the one filled button, full width at the
  top of the summary, with Close order outlined under it and Edit and
  Duplicate side by side. On an order with nothing left to ship, Close order
  is the filled one.
- **MC-1521** The summary's Quantities read 600 each ordered, 400 shipped, 200
  still to ship in bold, and 7 returned with "does not add to still to ship"  
  under it. Void a shipment on another order: "not counting 1 voided shipment"
  appears under its shipped figure. An order mixing units (a blend in kg with
  bottles) shows "Complete 0 of 2" instead.
- **MC-1522** The tabs carry counts: Shipments 2, Returns 2, Invoices and
  credits 2. That tab lists INV-000001 (Issued, 400, Shipment of its date,
  10,495.80) and CN-000001 (2, its reason, −52.48), net invoiced in bold under
  them, and the not yet invoiced amount below. Both numbers open their
  documents.
- **MC-1523** Credited reads −CA$52.48 in the summary, and "See invoices and
  credits" opens that tab. A member without invoices.view has neither the tab
  nor the link.
- **MC-1524** History is a tab, listing the order's changes with Load more and
  Open in audit log; a member without audit.view has no History tab. The
  History button no longer appears on the order. On SO-DEMO-1 it reads,
  newest first: Shipment voided, Order shipped, Return received twice
  (the newer with Return: RMA-000001), Order shipped (Items: FOCUS-60CT
  400), Order updated (Status: Confirmed), and Order created last, each by
  the demo's Owner. Every demo order starts so, from Order created.
- **MC-1525** On Orders, Open, Fulfilled, Cancelled and All are a row of
  buttons above the list, Open pressed. Pressing Cancelled shows SO-DEMO-4
  and SO-DEMO-15, the two there are, and presses only Cancelled; pressing it again keeps it. Open lists
  PO-DEMO-4, Partly received, and not PO-DEMO-14, All received; Fulfilled
  lists PO-DEMO-14 beside PO-DEMO-3, which was closed (#698).
- **MC-1526** Statuses are tinted by the one table: Draft grey, Confirmed
  quiet blue, Fulfilled green, Cancelled grey, in every language, with no CSS
  capitals. Fulfilled reads "400 / 600", right-aligned, without padding zeros.
- **MC-1527** In an organization with no open orders, the list shows the empty
  message, and Raise an order stays where it always is, in the page header;
  with Fulfilled pressed and none fulfilled, "No orders match:
  Fulfilled." with Show all orders, which presses All and clears every
  chip, the Expected days and the search (#698). A search on Open that
  finds nothing reads "Nothing matches “zzz” with Open on.", with the same
  button. In Français « Aucune commande ne correspond à : Exécutées. »,
  in 中文 没有符合筛选条件的订单：已完成。
- **MC-1528** *(108a)* Inventory's quick filters are a row of their own, Low
  stock, Out, Expiring soon, Expired, Waiting for a cost and Show emptied,
  each with its count and what it counts after a dot, codes, "Low stock ·
  8 codes", "Out · 1 code" (« Stock bas · 8 codes », 库存不足 · 8 个编码),
  above the row of Search, Type, Category, Location
  and Group by; at 390 px they are in the Filters sheet, its button
  counting those on. Pressing
  Expiring soon keeps the codes with a lot within 90 days, ELD-24A's
  among them, the expired VC-0301's too. Each count is the number of rows
  it shows with the others on; with a search that matches none of them,
  the counts drop to 0. In Français Show emptied reads « Afficher le stock
  vidé », in 中文 显示已清空的库存: stock, not places.
- **MC-1529** Expires first shows days left within 90 days, amber, and
  within 30 days red (ELD-24A: "20 days left"), the date beside each; a
  lot two years off shows only its date. Quantities read "400 each".
  A code whose every unit on hand has expired reads "all expired" in
  red, 全部已过期 in 中文, never "—", though some of it sits at a place
  not available, as Vitamin C's 48 in Quarantine; one with nothing to
  expire keeps "—" (#611).
- **MC-1530** Receive stock, Ship out or Correct the count on a lot within
  90 days: the list, its opened row and the counts all update without a
  reload. With Expiring soon pressed and none due, the list says no items
  match these filters, with Show all stock.
- **MC-1531** Invoices has a page title with its one-line explanation under
  it, then All, To issue, Issued and Voided as a row of buttons where the
  tabs were, All pressed; To issue, the word of Home's Invoices · To
  issue tile, lists the drafts,
  in Français À émettre, in 中文 待开具. Draft reads grey, Issued quiet blue, Voided red, on the
  list and on each invoice's header.
- **MC-1532** On INV-000001 the quantity reads 400, and Credit notes is a
  table: CN-000001 linked, its date, its reason wrapping when long, and
  −CA$52.48 right-aligned. Void an invoice: its full credit note shows a red
  "Voids invoice" chip beside its number. CN-000001's own page reads
  "Credits invoice" there, « Crédite la facture » in Français and 冲减发票
  in 中文, never the Credit button's 开具贷项.
- **MC-1533** CN-000001's lines read 2, not 2.0000. With Voided pressed and
  nothing voided, the list says only "Nothing here."
- **MC-1534** Returns has a page title with its explanation under it, its
  two tabs, From customers and To suppliers (MC-4409), then on From
  customers its statuses as a row of buttons, Open pressed. Open reads
  quiet blue, Closed and Cancelled grey, on the list and on RMA-000001's
  header. In Français the button and the status read En cours, in 中文 未结,
  as Home's Retours des clients · En cours and 客户退回 · 未结 do; Orders'
  Open stays Ouvertes and 未完成.
- **MC-1535** On RMA-000001, Authorized, Received and Credited read 2, not
  2.0000. With a filter that matches nothing, the list names it, "No
  return authorizations match: Closed.", with Clear filters, in the
  shared empty state.
- **MC-1536** Production's statuses are a row of buttons (All, Planned, In
  progress, Finished, Cancelled) where the Show select was, All pressed.
  Planned reads grey, In progress quiet blue, Finished green, on the list and
  on a run's header; CALM-RUN-01 shows In progress.
- **MC-1537** Quantity and Produced read 1,000 and 980, not 1000.0000; on a
  run, Produced so far, each component's planned and consumed ("30 kg"), and
  the lots used ("EARLY-LOT: 20") read the same way. With a status that has no
  runs, the list shows the empty message in its panel.
- **MC-1538** Dark mode, through the account menu: on Inventory, Orders, an
  order (each tab), Invoices, Returns and Production, every status chip,
  expiry chip and quick filter is readable, no panel shows a white edge, and
  the rail and top bar stay distinct from the page. accessibility.spec checks
  contrast in both modes; this is for what it cannot see.
- **MC-1539** Dark mode, then Print INV-000001: the PDF is black on white,
  as in light mode; the app's theme never reaches a document.
- **MC-1540** At 375px wide (a phone, or the browser's device toolbar): ☰
  opens the navigation, and choosing a page closes it. Inventory's filter row
  wraps onto two lines without scrolling sideways; its table scrolls inside
  its panel.
- **MC-1541** At 375px, an order: the summary sits above the tabs, Ship is
  full width, and the tabs scroll sideways when they do not fit, the open one
  still visible. A line's ⋮ menu opens fully on screen.
- **MC-1542** On a touch screen (or with touch emulation), buttons, filters,
  icon buttons (Home's Refresh among them), a chip that does something
  and its × (Orders' Late, from Home's late button), a quick filter
  (Inventory's Expiring soon, Stock's Lot as wide as it is tall), a
  check box and a radio (Reorder's ticks), table actions, a table's
  row, a field and a select (Items' Search and Category, Your account's
  Language), a switch (Add item's Track lot numbers, and an item's
  Variants table's Active, small with a mouse, its thumb on its track
  each way it is set), a menu's entry
  (a lot row's Actions) and every picker's options on a tablet as on a
  phone (New order's Supplier, open, a long name's option taller over
  two lines), are at least 44px tall, set once in the theme, a menu's
  entry and a picker's option 48px on a phone, as before; with a
  mouse, 36px, each as it was (#170).
  No text a person reads to decide by is under 14 px (DevTools): the top
  bar's words, a field's hint, a status chip, a quick filter and its
  count (#566), the avatar's initials at every text size; Settings'
  section headings are 20 px, Branding's Logo 16, the account menu's
  Colour mode, Language and Text size 16, a quiet tile's words 16.
- **MC-1543** With the keyboard alone, on an order: Tab reaches the tabs, the
  arrow keys move between them and Enter opens one; the address changes and
  Back leaves the page. Focus is always visible.
- **MC-1544** In the summary, Ship, then Close order, each full width, then
  Edit and Duplicate as two equal halves; nothing reaches past the panel's
  edge, at 1440px and at 375px. A member who may edit but not duplicate sees
  Edit full width.
- **MC-1545** In English and French at 1440px, SO-DEMO-1's ⋮ is visible at the
  right of its row without scrolling; scroll the table sideways and it stays
  put, the columns passing under it. A tab with nothing in it (SO-DEMO-QC's
  Returns) shows no 0, and Returned 0 carries no note.
- **MC-1546** Items has a page header (Export, Licences, Add item) under
  its title's line, then the type tabs, then Search by name or code, the
  category and a Discontinued quick filter with the open tab's count.
  Typing part of a name narrows the list a moment after typing stops;
  discontinued items are hidden until Discontinued is pressed, which
  shows only those (ZINC-60's product), each reading Discontinued as a
  grey chip. A search that matches nothing says so, with Clear search,
  and an organization with no items says what to add first, with Add
  item.
- **MC-1547** Partners has Search, Customers, Suppliers and a Retired
  quick filter with its count. The search finds a partner by part of its
  name, its code or its tax ID.
  Pressing Retired shows only Old Mill Herbs. Retired reads as a grey chip.
  With nothing typed, Partners lists by name, 明德药房 by its pinyin
  between Lakeshore Packaging and Northside Pharmacy, not after every
  Latin name; New order's Customer or supplier, opened before anything is
  typed, lists them in the same order.
- **MC-1548** On Locations, Holds stock is a quiet blue chip rather than a
  filled accent one, and Not available amber; an organization with no
  locations shows the empty message in the shared empty state.
- **MC-1549** On SO-DEMO-1, the summary reads Ship, then Edit and Duplicate,
  then Close order. INV-000001 is linked under Invoiced and CN-000001 under
  Credited; the subtitle's Northside Pharmacy opens the partner. The Invoices
  and credits tab ends with "1 return not yet settled" and its note, as the
  summary does. On SO-DEMO-2, with nothing invoiced or returned, no links and
  no warning appear.
- **MC-1550** On Sign in, Register, Reset password, Account's Change password
  and the invitation page (ADR-077), each password field has an eye button
  at its end. It starts hidden; pressing it shows the text and the button's
  name becomes "Hide password" (显示密码 / 隐藏密码 in Chinese); pressing again hides
  it. On Change password, showing the new password leaves the current one
  hidden. Leave the page and come back: hidden again. A password manager still
  fills the sign-in fields. Each field's label sits above it from the start,
  empty or not, never inside it under the eye: on a 320 px phone at Larger
  text, in Français, the invitation's « Choisissez un mot de passe » shows
  whole, with its asterisk.
- **MC-1551** On Sign in, show the password, then sign in with a wrong one:
  the error appears and the password is dots again. The same on Change
  password when the current password is wrong: every field shown goes back to
  dots.
- **MC-1552** A code alone in a table's cell stays on one line on a
  computer, never broken at its hyphen (MAGCAP-SAMPLE on Inventory,
  SO-DEMO-8 on Orders), so rows keep one height. Inventory's quick filters read Expiring soon, Waiting for a
  cost (the name Home's tile and Stock value give it; 等待成本, En attente
  d’un coût) and Show emptied, each with its count. Pressing Waiting for a cost shows THE-0915's
  L-theanine, received with no price (PO-DEMO-5), and the count matches the
  rows; set its cost on Stock value, come back, and it is gone and the count
  is one lower. Stock value has a page header with its explanation under it,
  Provisional is an amber chip, and quantities read without padding zeros.
- **MC-1553** A quantity with its unit takes the unit's form for that quantity
  in each language: in English 1 box and 600 boxes, 2 cases, 1 litre and 3
  litres, while each, kg, g and ml stay as they are; in Français 1 unité, 600
  unités, 1,5 litre (singular below two); in 中文 one form, 600 个. Check
  SO-DEMO-1's summary (600 unités in French) and a shipment's lot table.
- **MC-1554** Organization, Tax codes, Exchange rates and Price lists open
  with the same page header as every list: the title, its explanation under
  it, and the page's action at the right (History on Organization). An empty
  list shows the shared empty state rather than a blue notice. Tax codes read
  In use in quiet blue and Retired in grey; a retired price list is grey.
- **MC-1555** On SO-DEMO-2 in 中文 at 1440px, the 未完成 column reads 500 with 短缺
  162 in amber under it, not beside it; the Total column is in view without
  scrolling sideways, held beside the pinned ⋮, which covers nothing (MC-R96).
  Hovering the chip still says how much is held.
- **MC-1556** From any page, `/` or ⌘K focuses the top bar's search. Typing
  `2609` lists BF-2609 and FOC-2609-01 under Lots, each with its code and
  expiry chip, and nothing that only comes close; arrow keys move, Enter
  opens the lot's trace, Escape closes. `fokus`, which nothing matches as
  typed, shows Focus 60ct under one heading, Close matches, as "Focus
  60ct · Item", no row marked on its own and no Show all (Résultats
  proches and « · Article » in Français, 相近结果 and “· 物品” in 中文);
  `mdyf` or 明德 finds 明德药房; `INV-`
  puts Invoices first. One letter alone asks for more, but one Chinese
  character is enough: in 中文, 专 lists 专注胶囊 60 粒 under 物品. In 中文
  and Français the headings and messages are translated. At 375px the
  search is a button that opens it full screen.
- **MC-1557** Orders, Invoices, Returns and Production each have a Search box
  in their filter row: part of a number or reference, or a partner's name
  (without accents, or a Chinese name by pinyin), narrows the list as you
  type, with the status buttons still applying; on Production, a run's
  item by its code or name too (MC-516). "Show all in Orders" from the
  top bar opens Orders already narrowed, as do the Items, Lots and Partners
  links.
- **MC-1558** Invoices → Period → Last month → Export: the file opens in Excel
  and in Numbers with every invoice of that month, totals as numbers that sum,
  dates as dates. Switch to 中文 and export again: the headers are Chinese and
  the Chinese names read correctly, not as garbled characters. Sort Invoices
  by Total, then export: the file is in the same order. Inventory sorted by
  Expires lists the soonest first; Movements, Production and Returns narrow by
  their date range; Items, Partners, a price list, Stock value and the
  Audit log each export, and the Audit log shows the export as an entry.
  Items with `focus` typed and Discontinued pressed exports only what
  the list shows, each item's type in the screen's language, its
  category's path, and its names in English, French and Chinese where it
  has them, the columns of the language its items are named in holding
  their own names; and so does Partners with `mill` and Retired; the Audit
  log's entry names the filter in words, not what was typed, but for
  Partners, whose entry reads `Search mill, Only Retired`, and with
  Customers pressed `Only Customers` (`仅 客户` in 中文). Partners'
  file has Customer and Supplier after Tax ID, Yes or No (是 or 否 in
  中文): Northside Pharmacy a customer by its confirmed sales, Lakeshore
  Packaging a supplier by its purchases, Old Mill Herbs neither.
  Orders' Created and the Audit log's When read like
  `2026-10-15 18:54:11`, in UTC, and Movements' When the same on the
  organization's clocks, its header When (Vancouver time); each opens as
  a date. In the exports of
  Stock, the Lot view, Reorder, Movements, Orders, Stock value and a
  lot's recall list, every quantity reads as the screen's figure without
  its padding zeros, `600` and `12.5`, never `600.0000`, with a point
  and no grouping, and sums as a number. Money, in the exports of
  Invoices, Credit notes, a price list and Stock value, reads at its
  currency's places, never fewer and never rounded: a CAD price of 12.50
  as `12.50`, not `12.5000`, one of 0.0125 as `0.0125`, an invoice's
  total `144.38`, nothing credited `0.00`, and a price list in JPY with
  1250 as `1250`.
- **MC-1559** *(ADR-058; ADR-091)* Sign in as the demo owner: Home opens,
  greeting by the time of day on the organization's clock, Vancouver's
  for the demo, then the organization's day and time to
  the minute, never seconds, which moves on at the next minute by itself,
  and What we do under it, in plain text, no card. Three tiles name their
  page first, their word after it the filter's: Stock value · Waiting for
  a cost, Invoices · To issue and Production · In progress (库存价值 ·
  等待成本, 发票 · 待开具, 生产 · 进行中; Factures · À émettre). What is late is a pale
  red panel headed by how many ("3 things need you now", in 中文
  目前有 3 件事需要您立即处理) over "Choose one to see just those." (no tap with a
  mouse, nothing to act on for a Viewer), with a button per kind saying late, expired or
  out, such as "1 late order to receive": each opens its list with just the
  late ones, Late (Expired for lots and licences, Out for low stock)
  chosen, and Back to Home. Under What needs you today, a tile per kind,
  its icon red while anything in it is late, its count, its name and its
  pill ("2 late"): the whole tile opens its list with as many rows as the
  count, the late first, the filter in the address. Stock value · Waiting
  for a cost opens Stock value at its list of what waits, not at the
  page's top: on a phone, or a window too short to show it, the list's
  heading sits just under the bar, focused, `#costs` in the address, and
  Help opened there shows Give stock its cost. A tile with nothing
  to do stays in its place, grey, its words in place of the count (No
  returns open), still a link. Under a mouse a tile's edge turns the
  accent and it lifts a little, its shadow seen in dark mode too; Tab
  shows the accent ring; a phone or a tablet shows no hover. Refresh is
  an icon beside the greeting, named in a tooltip. At the right of the
  greeting's row, Raise an order, the one filled button, and More beside
  it, grey: its menu holds Receive stock,
  Plan a run and Trace a lot, each opening its page with Back to Home;
  from the keyboard, Enter opens it on its first item, the arrows move,
  Escape closes it with focus back on More. Below 900 px (a phone, the
  Duo open) the two run the page's width under the date and What we do;
  nothing is below the tiles but Recently opened. As Tom Becker
  (Warehouse) the button reads Receive stock, More holding Trace a lot;
  in a role made from the Production template, Plan a run, the same; as
  Sarah Chen (Viewer), no button: the grey line says her role does not
  include raising orders, receiving stock or planning runs, and whom to
  ask, Trace a lot staying in the menu. The tiles lead with the work the
  member may do, the rest after them, each part in the working day's
  order: the demo owner's run To ship, To receive, Low stock, Expiring
  soon and on, as before; as Fatima Haddad (Sales), who raises orders,
  Low stock comes first, then To ship and To receive; in a role made from
  the Finance template, Stock value · Waiting for a cost, Invoices · To
  issue and Returns from customers · Open, then To ship and To receive.
  Orders · Draft is
  on no one's Home until they show it (Customise Home, Show); shown, it
  sits after To receive, reads Orders · Draft (订单 · 草稿, Commandes ·
  Brouillon), the page first and the filter's word after, and counts as
  many drafts as Orders lists with Draft chosen, three on the demo, never
  late, so the red panel never counts it; with none it stays quiet, No
  drafts (没有草稿, Aucun brouillon). It opens Orders oldest first, with
  Draft and Oldest first as chips, `?status=draft&order=asc` in the
  address, with Back to Home (MC-408). With
  Recently opened switched off, Home neither shows it nor reads it
  (DevTools → Network: no `recent`). In 中文 More
  reads 更多, in Français Plus; a screen reader names its menu More. Recently opened lists
  each record by its name, its code and kind under it, and when, the
  whole row a link. Its Clear empties it, and a line in its place, focused,
  says Cleared. It fills again as you open things; turn it off in
  Customise Home. (in 中文 已清除。…可以在“调整首页”中关闭。). Leave Home's tab for another for a minute or more and
  come back: Home reads again (DevTools → Network, `home`); back after a
  few seconds, it does not. Switch to 中文 and to a phone (or a narrow
  window): the tiles two by two, three from a window about 648 px wide
  (Home's page 600 px, DevTools), nothing scrolls
  sideways, and the wording reads naturally. Register a
  new organization: the welcome first, then Getting started's seven
  steps, both above what is late and the tiles, at 0 of 7 done over a bar in the accent, with Seven steps get
  your organization ready to work… inside the card. The next step is
  shaded, its ring in the accent, its button the only filled one on Home
  with Learn more beside it (44 px tall on touch), and no main action at
  the top: Raise an order and More come back once Getting started is done
  or dismissed.
  On a tablet, tap a step and come Back: its row is not left tinted.
  Every other step is one link, its whole row, at least 44 px tall (on a
  phone too), opening its page with Back; a done one is ticked, grey, and
  reads … · Done. Nothing needs you today. in one line and the tiles quiet
  in their places; add a location and see its step ticked on Refresh.
  The last step reads Invite your team: its row opens Members with the
  Invite dialog, and closing it takes `?invite` off the address, so Back
  and a reload leave it shut (ADR-077). Once it is the next step, Skip
  sits beside its button: skip it; Dismiss the card (focus moves to the
  greeting at the top of Home) and bring it back with Show Getting
  started. Sign in as a viewer: no Skip or Dismiss, the team step plain,
  not a link, and only the tiles that role may see. Give a member a role made
  with only Orders' view (Settings → Roles) and sign in as them: in place
  of Home's actions one grey line says their role does not include
  raising orders, receiving stock or planning runs, and whom to ask, the
  names there from the first, never the line without them first.
- **MC-1563** *(ADR-091, amended November 2026)* Customise Home by
  buttons, as the demo owner, at 1366 px with a mouse, then from the
  keyboard alone, then on a phone by touch (390 px; DevTools' touch is
  enough). Customise Home sits at the right of What needs you today, at
  every width. In a production build (`npm run build`, `npm run
  preview`), DevTools → Network shows no `customise-home` file as Home
  opens, and one as Customise Home is pressed; press it: the tiles become
  cards, the panel's heading
  Customise Home focused, and the greeting with Raise an order and More,
  and the panel of what needs you now, stay in view, faded, the date
  under the greeting still easy to read in light and in dark, each with a
  yellow lock reading Fixed, cannot move, and do nothing meanwhile; a
  screen reader reads each lock with its part, Greeting: Fixed, cannot
  move, and What is late: (问候语：, 逾期的事： in 中文). Each
  card has its handle, its icon, its name, its count (4 · 1 late; a quiet
  one its words, No open returns from customers), its icon red while
  late and grey while
  quiet, as its tile on Home, and Up, Down and Hide: Up on the
  first and Down on the last are grey and do nothing. A screen reader
  names each with its tile, Move To receive up, Move To receive down,
  Hide To receive, and Show To ship below (上移“待收货”, 隐藏“待收货”;
  Monter À recevoir, Masquer À recevoir). Press Up on To
  receive: it is first, focus still on its Up, and the line under Done
  says To receive, 1 of 9, as a screen reader (VoiceOver, ⌘F5) does;
  press Down, To receive, 2 of 9. Hide To ship: it goes to Hidden tiles
  below, the line saying To ship hidden: under Hidden tiles, below, focus
  on the next tile's handle, its late orders still in the red panel, and a
  red line under the panel says To ship is hidden, and that its late
  orders still show here (in 中文 “待发货”已隐藏，但其 … 个逾期订单仍会显示在这里),
  one late order as its 1 late order still shows here (La tuile À
  expédier est masquée; 1 commande en retard reste ici; 但其 1 个逾期订单);
  the line is Customise Home's alone, gone from Home after Done. Show
  Orders · Draft: it comes back in its place, after To receive, the line
  saying Orders · Draft shown, 2 of 9, focus on its handle. Under the switch a
  line says what it shows, Under the tiles, what you opened last: orders,
  items, lots and more (磁贴下方列出您最近打开的订单、物品、批次等记录。;
  Sous les tuiles, ce que vous avez ouvert en dernier…), and below, faded,
  the demo owner's Recently opened holds SO-DEMO-1 and Focus 60ct from the
  seed, nothing opened first. Turn off Show
  Recently opened on Home: Recently opened, faded below, goes, and the
  switch's track, off, is a grey as clear as a table's cut edge, in light
  and in dark, as every switch's in the app is. Scroll
  down: Reset to default, Done and the line under them stay at the top
  under the bar (not on
  a window under 700 px tall, where they scroll away). Press Orders in
  the menu: Leave without saving? says Your changes to Home aren’t saved
  yet.; Stay keeps the cards as they were. With DevTools' network at
  Slow 3G, press Done from the keyboard: it reads Saving… (正在保存…,
  Enregistrement…), grey and still focused; before Home comes back try
  Up, Hide, a handle and the switch: none does anything. (Offline instead, Done leaves the
  cards as they were moved, an error line above them saying what
  failed.) Home reads again
  in the new order, To ship gone, Orders · Draft second, no Recently
  opened, focus on Customise Home; reload, and sign in on a phone or a
  second browser: the same. Leave Home open in that second browser,
  move a tile on the first and press Done, then press Customise Home in
  the second: its cards start in the first's new order, and Done there
  keeps it. Customise Home → Reset to default, the line saying Back to
  the default order, not saved yet → Done:
  the order is the owner's again, drafts hidden, Recently opened back.
  As Fatima Haddad (Sales), whose role raises orders, Customise Home opens
  on Low stock first, then To ship and To receive; Up on To ship, then
  Reset to default, puts Low stock first again, and Done saves no layout
  (DevTools → Network: a `DELETE` of `home/layout`). On a phone every button
  here, the switch's row too, is 44 px tall or more, the cards one
  across; scroll to Stock value · Waiting for a cost and tap its Up twice
  in the same place: it moves up two places, the page following it, its
  card never under the row at the top; in 中文 the button reads 调整首页, its words 只改您自己的首页 and
  leaving asks 您对首页的调整还没有保存。, 您 as everywhere, the buttons 上移、下移、隐藏、显示,
  恢复默认 and 完成, the list 已隐藏的磁贴, the line and a screen reader say
  待收货，第 1 个，共 9 个 and 已隐藏“待发货”：在下方“已隐藏的磁贴”中; in Français Personnaliser l’accueil, Monter, Descendre,
  Masquer, Afficher, Rétablir l’ordre par défaut, Terminé and Tuiles
  masquées. Another member's Home, and the owner's in another
  organization, do not change. As a newcomer whose welcome shows, Dismiss
  it and press Customise Home at once: Undo, at the foot of the screen,
  still brings the card back, faded with the greeting. Last, Customise
  Home, Up on any tile,
  then Orders in the menu and Leave: Orders opens, and Home, back, is as
  it was, nothing saved.
- **MC-1564** *(ADR-091, amended November 2026)* Customise Home by
  dragging, as the demo owner: at 1366 px with a mouse, then from the
  keyboard alone, then by touch on a phone and on a tablet (a real one
  each, since DevTools' touch does not hold a press). Press Customise
  Home: its words start Drag a tile by its handle, or use Up and Down
  (用手柄拖动磁贴, Faites glisser une tuile par sa poignée), and a line
  under them gives the keyboard's keys; on a phone and a tablet that line
  is not there. Drag Expiring soon by its handle,
  the six dots, onto To ship: while it moves it lifts, with a shadow and
  a purple edge, a dashed purple box shows where it will drop, and the
  other cards make room; let go and it is first. A press on a handle
  without moving changes nothing. With the window 768 px tall, scroll so
  a handle sits about 100 px above the window's foot, press it and wobble
  a little: the page stays still; held right at the foot, or at the top
  over the bar, it scrolls, steadily. Up, Down and Hide still work beside
  it. Reset to default, then the keyboard: Tab to To receive's handle
  (VoiceOver, ⌘F5, says Drag To receive, draggable, and how to pick it
  up); Space says Picked up To receive, 2 of 9; the left arrow moves it
  a place, To receive, 1 of 9; Space drops it, To receive dropped, 1 of
  9, the keyboard still on its handle. Space, the right arrow, then
  Escape puts it back: Move cancelled: To receive back at 1 of 9. With
  less motion asked for (macOS: Accessibility → Display → Reduce
  motion), nothing slides: the tile jumps to its place. On the phone
  (390 px) and the tablet: a swipe that starts on a handle scrolls the
  page; a press held on it for about a quarter of a second picks the
  tile up, which then follows the finger while the page stays still,
  and lifting the finger drops it. Every handle is 44 px each way. Done
  saves a dragged order as it saves one made with the buttons. In 中文
  the handle is 拖动“待收货” and a screen reader says 已拿起“待收货”，第 2
  个，共 9 个 and 已放下“待收货”，第 1 个，共 9 个; in Français Faire glisser
  À recevoir, Tuile À recevoir prise, 2 sur 9, and Tuile À recevoir
  déposée, 1 sur 9.
- **MC-1560** *(ADR-091)* The type scale and the corners. On Inventory,
  SO-DEMO-1 and INV-000001, in light and in dark, at 1440 px and on a
  phone: buttons, fields, menus and the text under a heading read at 16
  px, a table's rows and heads at 14; a section's heading, 20 px, stands
  above its text by its size, not only its weight, and the page's title
  is 25 px. In 中文 the lines of a paragraph are 28 px apart, a small
  text's 24, more open than in English. Panels have 12 px corners, buttons and fields 10 and a dialog
  (Receive stock) 16. On Members a made role's chip stays square beside a
  built-in one's pill (MC-3312). The icons beside Register's ways in (with
  REGISTRATION=invitation) and on Home for an account in no organization,
  and the dashed tile on an organization invitation's page (`npm run
  org:invite`), are rounded squares, not circles. The confirmation email's
  button in Mailpit has the buttons' corners, and the invitation's note the
  panels'. At Larger text (account menu → Text size) the 16 px text is 20, and
  nothing scrolls sideways (MC-2803). In 中文 a table's
  rows, the account menu's items, the rail's links and Home's late buttons
  have Chinese's taller lines (16 on 28, 14 on 24), as its paragraphs do.

- **MC-1561** *(ADR-091)* The top bar's words. Below 1200 px wide each of
  the bar's icons has its word under it, the app's own names: Menu,
  Search (below 900 px, where it is a button), Help, Notifications and
  Account; in Français Menu, Rechercher, Aide, Notifications, Compte; in
  中文 菜单、搜索、帮助、通知、账户. At 360 px in English the
  organization's name is what shortens, to a few letters, so
  Notifications fits under the bell; at 390 px in 中文 everything fits.
  The five words sit on one line, Account's under its taller avatar too.
  The bell's count shows whole, its round top inside the bar, never cut
  flat at the screen's edge. Each word is a fingertip tall with its icon (44 px or more, DevTools),
  and a screen reader reads the account button as Account, your initials,
  signed in as …. The words give way by language, the icons standing
  alone, as before, with nothing scrolling sideways, in a window narrower
  than about 348 px in English (388 at Large text, 427 at Larger), 372 in
  Français (415, 457) and 294 in 中文 (327, 360): at Larger on a 390 px
  phone 中文 keeps its words. The words are 14 px, the small size. From 1200 px the bar is as it was: the search box in
  the middle between the rail and Help, at 1366 and at 2560 px too, Help
  with its word beside its icon, the bell and your face alone.
- **MC-1562** *(ADR-091, #431)* The loading bar. In Chrome, DevTools →
  Network → Slow 4G, on Home press Plan a run: at once a thin bar in the
  accent runs along the top bar's foot, Home staying until Production's
  form is in, and the bar goes once the form has read what it needs. On
  Orders press an order, then Back: the bar each time, until the screen
  is in. Pressing a filter or a tab on a list shows no bar, only the
  list's own placeholder. With Reduce motion on (the system's
  accessibility settings), the bar stands still while shown.
- **MC-1565** *(ADR-090, amended November 2026, #632)* One height under
  the top bar. At Larger text in a window about 1024 × 768, the bar has a
  word under each icon and is taller than at 1440. Roles → New role, open
  every area and scroll: the summary beside the boxes stays about 32 px
  under the bar's line, never under it. On Home, Customise Home and
  scroll: Reset to default and Done stay right under the bar. On
  Inventory, scroll down, then Shift+Tab back up through the rows: each
  control that takes focus shows whole below the bar, with a little room
  above it, never half under it (Firefox brings it to the middle of the
  window instead). The same at Standard text and 1440 × 900, where the
  bar is shorter; there, open Help: it starts right under the bar at
  each text size. On a phone, Home's Stock value · Waiting for a cost
  still lands its list's heading just under the bar.
- **MC-1566** *(ADR-090, amended November 2026, #632)* One page frame.
  In a window 1920 px wide with Help closed, Inventory fills about
  1,600 px, with a little room on each side beside the rail, and Orders
  and an order's page the same. Home, Your account and Organization stay
  narrower, as before, centred in the same room: going from Inventory to
  Home, the title moves right and nothing else jumps. At 2560 px the
  frame stops at 1,600, centred; at 1366 every page looks as it did, each
  title in the same place. Home's tiles stay in even rows of three at
  1366, 1920 and 2560. At Larger text the frame does not grow.
- **MC-1567** *(ADR-090, amended November 2026, #632)* A list's header
  that stays. In a window 1920 × 1080 with Help closed, on Inventory,
  scroll down Stock: its header row stays right under the top bar, solid,
  with a line and a soft shadow under it only once it sticks; scroll back
  up and they go. Shift+Tab back up through the rows: each control shows
  whole below the header, never under it. The same in dark mode, the
  header's words still clear. In a window 1180 × 820, a tablet held
  sideways, it stays too; in one 1920 px wide but under 500 px tall, or
  1100 px wide and under 700 px tall, the header scrolls away with the
  page and only the top bar stays. On a phone, cards and no header. Each
  number column, On hand and Free among them, is as wide as its figures
  need at 1920, the item's name taking the room. Printed (⌘P), the header
  is a plain row with no shadow.
- **MC-1568** *(ADR-090, amended November 2026, #632)* A table too wide
  for its box. In a window 1366 × 768, on Inventory's Stock with Help
  closed, or Reorder with Help beside the page: the table scrolls
  sideways inside its panel, and its header scrolls away with the page.
  Tab to the table's box: it takes focus, a screen reader names it
  "Stock, scrolls sideways", and the arrow keys scroll it. Scrolled
  sideways, the item's name stays at the left, Reorder's tick box with
  it, with a line and a fade where the other columns pass under. The
  name keeps its width: Ashwagandha root extract, standardised to 5%
  withanolides takes two lines, not five, and Actions still stays at the
  right on Stock (MC-1575). Give an item a name of three lines or more
  at that width: pinned, it stops at two, ending in "…"; the pointer on
  it, or Tab to it, shows the whole name in a tooltip, the pointer can
  move onto the tooltip without it closing, and Escape closes it. A
  screen reader reads the whole name. At Larger text the name's column
  grows with the text and still takes two lines; with the table fitting,
  as at 1920, the name wraps whole with no "…" (83a). A row
  tinted under the pointer is tinted under the name too. Close Help on
  Reorder: the table fits again, and its header stays as the page
  scrolls (MC-1567). In French and Chinese the box's name is in that
  language. On any list too wide, Orders or Members on a tablet among
  them, Tab along a row: a link or button left half past the box's edge
  scrolls wholly into view, clear of the pinned name and Actions (#642).
- **MC-1569** *(ADR-090, amended November 2026, #632)* Sorting from a
  header that stays. In a window 1920 × 1080, on Inventory's Stock,
  scroll down until the header stays under the top bar, then press On
  hand: the list is sorted, the page moves up so the list's first row
  sits right under the header, and focus stays on On hand. Press it
  again: the order is reversed and the page does not move. The same
  pressed from the keyboard: Tab and Shift+Tab along the header that
  stays leave the page where it is, then Enter. With the header at rest,
  near the page's top, a sort leaves the page where it is.
- **MC-1570** *(ADR-090, amended November 2026, #632)* Inventory's and
  Items' other lists on the one table. In a window 1280 × 720 with Help
  closed, scroll down Stock's By lot view, Reorder, Items, Movements and
  Trace a lot's matches for a code that finds several: each header stays
  under the top bar as in MC-1567. Their figures, On hand, Quantity,
  Suggested order and Change, sit in columns as wide as they need, the
  names taking the rest. A screen reader names each table: Stock,
  Reorder, Items, Movements and Trace a lot.
- **MC-1571** *(ADR-090, amended November 2026, #632)* Orders,
  Invoices, Credit notes and Returns on the one table. In a window
  1280 × 720 with Help closed, scroll down each list: its header stays
  under the top bar as in MC-1567, and a sort pressed there, Expected,
  Date, Total or Amount, brings the list's first row under it
  (MC-1569). At 1920, Fulfilled, Total and Amount are as wide as their
  figures need, the partner's and customer's names taking the room. A
  screen reader names each table by its page: Orders, Invoices, Credit
  notes and Returns.
- **MC-1572** *(ADR-090, amended November 2026, #632)* Production,
  Partners, Price lists, Licences and Stock value on the one table. In a
  window 1280 × 720 with Help closed, scroll down each list: its header
  stays under the top bar as in MC-1567. On Stock value, each of its two
  tables keeps its own header: Waiting for a cost's goes with its table
  as By item and lot's comes up to the bar. Quantity, Produced, Items,
  Unit cost and Value are as wide as their figures need at 1920, and By
  item and lot's Provisional chip as wide as itself, the item's code
  and its lot taking the room, no empty third at the right. On a
  phone, Production's table, which had no box of its own, scrolls
  sideways inside its panel, Planned pinned at its left (MC-1568).
  A screen reader names each table: Production, Partners, Price lists,
  Licences, Waiting for a cost and By item and lot.
- **MC-1573** *(ADR-090, amended November 2026, #632)* Members,
  Roles, the audit log and the settings lists on the one table. In a
  window 1280 × 720 with Help closed, scroll down Members, with an
  invitation waiting, Roles, Audit log, Your activity, Tax codes and
  Exchange rates: each header stays under the top bar as in MC-1567,
  and on Members and Roles each of the two tables keeps its own header.
  Rate is as wide as its figures need at 1920. A screen reader names
  each table: Invited, Members, Built in and Made here with their
  counts, Audit log, Your activity, Tax codes and Exchange rates.
- **MC-1574** *(ADR-090, amended November 2026, #632)* Your devices'
  Recent activity on the one table. In a window 1280 × 720 with Help
  closed, on Your devices, scroll down to Recent activity: its header
  stays under the top bar as in MC-1567, and a screen reader names the
  table Recent activity.
- **MC-1575** *(ADR-090, amended November 2026, #632)* A row's Actions
  pinned at the end of a table too wide (E12a). In a window 1366 × 768
  with Help closed, on Inventory's Stock in English: each row's Actions
  stays at the table's right while the item's name stays at its left,
  each with its own background, so every row's Actions shows whole
  without scrolling. A line and a fade show on the side of Actions only
  while more columns lie past it, and on the name's side only once the
  table is scrolled. Scroll the table to its end: the line beside
  Actions goes, the one beside the name shows. Tab and Shift+Tab along a
  row: each control comes whole into view, never under the name or
  under Actions. Tinted under the pointer, both pinned cells take the
  row's tint, in light and dark, and so does the fade beside each edge:
  no band of the panel's colour beside the line. A row opened across the table, Stock's
  "Choose the lot to …" line or its "Its places could not be read.",
  pins nothing: scrolled, the whole line moves with the columns and no
  empty cell covers its end. Open Help on Reorder: where the tick
  box, the name and Actions together would take more than half the
  table's width, Actions scrolls with the row and only the tick box and
  the name stay; widen the window and Actions is pinned again. Members,
  Licences, Partners, Tax codes, Exchange rates and Stock value's
  Waiting for a cost pin their actions too: in a window narrow enough
  that one scrolls sideways, its actions stay at the right while they
  and the name take no more than half the table's width. In a window
  narrow enough that Reorder scrolls sideways with its Actions pinned,
  open a row's Where it stands: the detail shows whole across the row,
  nothing pinned over its right or its left.
- **MC-1576** *(ADR-056, amended November 2026, #618)* A list cut at the
  top bar's edge. As the demo Owner in a window 1366 × 768, type `DEMO`
  in Search everything: the list stops at its edge with a line under it,
  "… more below · scroll, or keep typing to narrow". Press ↓ past the
  last row in view: the list scrolls, the count falls, and once the last
  row shows the line goes; ↑ back up and it returns. A click on the line
  leaves the list open. Type more until the list fits: no line. At 375
  px the full-screen search ends with the same line at the screen's
  foot, every row above it reachable by scrolling. In Français
  « … autres plus bas · faites défiler, ou continuez à taper pour
  affiner », in 中文 “下面还有 … 条 · 滚动查看，或继续输入以缩小范围”.
- **MC-1577** *(ADR-090, amended December 2026, R5; #564, #567)* A form
  dialog on a phone with the keyboard open, on an iPhone, or in the Mac's
  iOS Simulator with its software keyboard on (I/O › Keyboard › Toggle
  Software Keyboard), as the demo Owner in Safari:
  - **Add item,** from Items: the dialog fills the screen, no margin and
    no rounded corners, with × before Add an item at its top and Cancel
    and Add item at its foot. Tap Code: the keyboard lies over the foot,
    Code and its label stay above the keyboard with room around them,
    and × stays in view. × closes the dialog, as Cancel does, and leaves
    Items as it was.
  - **A purchase line's Receive,** on PO-DEMO-4: tap Quantity, the
    number pad lies over the foot, Quantity and × stay in view; tap Done
    above the keys, the keyboard closes and Cancel and Receive are back
    at the foot.
  - **A confirmation,** Delete draft on SO-DEMO-5's draft invoice: still
    a card with a margin around it, and no × at its top.
  - **Held while it saves:** in Members' Invite, with the network slowed
    (Safari's Develop › Network Conditions), Send invitation: while it
    is on its way × and Cancel are grey, and neither Escape nor a tap
    outside closes the dialog; it shows what came of the send. Then an
    address already invited, and its Resend instead: × and Cancel grey
    again while it is on its way.
  - At 1366 × 768 in a browser, Add item's Cancel and Add item show at
    its foot without scrolling, the fields scrolling above them, as a
    tall Receive's do at 890 × 626.
- **MC-1578** *(ADR-090, amended December 2026, R3; #700, #545)* The
  message at the foot of the screen, on a phone, as the demo Owner:
  - **With a button, it stays.** On PO-DEMO-4, receive 2 of a line with
    Make a code for us: "Received … new lot L-…" with Copy code, Open the
    lot and ×. A minute later it is still there; Copy code copies the
    code and the message goes; × alone closes it too. Copy code, Open the
    lot and × are each a fingertip wide and tall.
  - **Above a dialog's buttons.** Receive again, then open the next
    line's Receive while the message shows: the dialog fills the screen
    and the message sits above its Cancel and Receive, never over them.
    Cancel: the message is back at the foot.
  - **Room at the page's foot.** With the message showing, scroll to the
    order's end: its last line scrolls clear above the message, its
    Receive in reach.
  - **Above the bar.** On Inventory › Reorder, tick an item, then Make
    1,000 of another and Plan run: "Run planned" sits above the bar of
    chosen items, and at the list's end the last card scrolls clear of
    both.
  - **A plain one goes after 4 seconds,** "Run planned" among them, and
    an export refused; in a browser, the pointer over it or focus in it
    holds it there until both have left.
  - **Undo's message,** Items' Set category, sits in the same place,
    above a bar and a dialog's buttons. It goes by itself after 10
    seconds, as Home's and the gallery's do, since the change settles as
    it goes; its ×, a fingertip each way, ends it at once. In an item's
    gallery, Remove an image, then ×: the image is gone after a reload.
  - **Two at once stack.** On an item's page with images, Remove one,
    then at once Set a reorder point and save it, inside Undo's 10
    seconds: the confirmation stands above Undo's message, neither over
    the other, and Undo still undoes.
- **MC-1579** *(ADR-090, amended December 2026, R4; #543, #486)* A save
  says so, on a phone, as the demo Owner on Your account: Language comes
  first, above your name, and under it "Saves as soon as you choose.",
  with no Save near it; choose 简体中文 and 语言已保存。 shows
  under it, in view, until the next choice; change your name and press
  保存: 您的姓名已保存。 beside the button; offline (Safari's Develop ›
  Network Conditions), change it and press 保存 again: why it did not
  save shows just above your name, under Language; add a job title, scroll until
  保存信息 is at the screen's foot and press it: 您的资料已保存。同事会在“同事”页面看到。
  beside it, the page scrolling it into view; change your password: its
  words, with how many other devices were signed out, beside Change
  password, in view; with VoiceOver on, each is read out as it shows.

## 16. Files (ADR-059)

Once after `FILE_STORAGE=s3` first reaches production, and after any change
to the storage drivers. Until a screen uploads, the upload is made from the
browser's console while signed in as an owner:

```js
const api = '/api'; // the API's address as the Network tab shows the app calling it
const canvas = Object.assign(document.createElement('canvas'), { width: 1600, height: 1200 });
canvas.getContext('2d').fillRect(0, 0, 800, 600);
const form = new FormData();
form.append('file', await new Promise((r) => canvas.toBlob(r, 'image/png')), 'test.png');
await fetch(`${api}/v1/files/product-image`, {
  method: 'POST', body: form, credentials: 'include',
  headers: { 'X-Requested-With': 'fetch' },
}).then((r) => r.json());
```

- **MC-1601** The upload answers 201 with three sizes. In Cloudflare, R2 →
  `waf-files` → Objects holds `<organization id>/<file id>/thumb`, `display`
  and `full`, and the bucket has no public URL. Opening
  `<api>/v1/files/<file id>?size=thumb` in the same browser shows the image;
  in a private window, signed in to another organization, the same address
  is a 404.
- **MC-1602** The next morning, after the nightly backup, `waf-backups` →
  Objects → `files/` holds the same three objects. The day after the upload,
  the file (never attached) is released; 30 days later its three objects are
  gone from `waf-files`.
- **MC-1603** *(#249; on any storage)* A file past its limit is refused
  as it arrives, in the reader's language, naming the limit and what to
  do, never "File too large". On a phone in 中文, Settings →
  Organization → Branding → Square logo, choose a 2.6 MB photo: the row
  says 方形标志最大 2 MB。请选择更小的文件，或先压缩后再上传。, the
  button still reads 上传方形标志 and no logo shows. In Français, the
  main logo past 2 MB reads « Un logo peut faire jusqu’à 2 Mo. »; an
  item's photo past 20 MB, « Une photo peut faire jusqu’à 20 Mo. ». In
  English, your own photo on the Account page past 5 MB reads "A photo
  can be up to 5 MB. Choose a smaller file, or save it smaller first."

## 17. Organization settings (ADR-061)

- **MC-1701** Settings → Organization opens on Profile; Money, Documents and
  Stock each change the address (`?tab=money` and so on), and pasting that
  address in a new tab opens the same tab. Type in Profile's tax number, open
  Stock and come back: the typing is still there. On a phone the tabs scroll
  sideways. Rename the organization: the rail's top, and below 1200 px the
  top bar, show the new name after Save, the History button lists the
  change, and an invoice issued before still prints the old name. On
  Documents every Save is greyed until its section changes, and again
  once changed back: Save item names, Save document languages, Save logo
  on documents, Save paper size and Save numbering. In 中文 the tabs read
  概况, 财务, 单据 and 库存.

- **MC-1702** Branding (ADR-060). As an owner, Settings → Organization →
  Branding: upload a PNG logo and an SVG one in turn; each previews on both
  sidebar shades. An SVG that declares itself large, `width="2000"
  height="2000"`, is kept too, as sharp as a small one, never refused as
  unreadable. After Save the logo replaces the name at the rail's
  top, and below 1200 px in the top bar (on a white plate on the dark rail,
  and in dark mode). Under Colour, Buttons will look like this: and under
  it a sample reading Example, in the chosen colour; it is not a button,
  a tap does nothing and Tab passes over it, and the only Save branding
  is the button at the foot (in 中文 按钮将显示为： and 示例). Choose Teal
  and Save: buttons, links and
  the selected tab turn teal at once, in light and dark mode. Choose your
  own colour `#5BB8F0`: the tab says `#127EB3` will be saved; `#D93A2B`
  warns it is close to the error red. On Stock set expiry to 180 and 60:
  a lot 150 days out shows amber in Inventory and on Home. Print an invoice
  and a packing slip: the logo at the top left; turn "Print the logo" off on
  Documents and print again: no logo. Before any logo is uploaded,
  Documents' Logo on documents says No logo yet. Add one on Branding.,
  the link opening Branding with focus on its tab; a viewer, who has no
  Branding tab, reads no such line. A viewer sees no Branding tab. In 中文
  the tab reads 品牌.

- **MC-1703** The refusal to issue links to Profile. Register a new
  organization (it has no registered address; the demo's has one), ship a
  sale and issue its invoice: the refusal says to set the address and,
  under it, "Set it on Organization → Profile" opens Profile. Set the
  address, go Back and issue: it goes through. In 中文 the link reads
  前往“组织 → 概况”设置. The customer's billing address does the same
  (MC-702).

- **MC-1704** *(ADR-091)* What we do. As the demo Owner, Settings →
  Organization → Profile: What we do, under Name, reads "We import and
  distribute natural health products.", and its Save is greyed until the
  words change. Change them and Save, then clear them and Save: the
  History button lists What we do as Changed, then Cleared, and never the
  words. The field is one line, Enter saving rather than starting
  another, and takes no more than 200 characters. As a Viewer, the
  words show greyed, with no Save. In Français the section reads Ce que
  nous faisons; in 中文, 业务简介. On Home, a newcomer whose welcome is
  open reads the words once, under the date, not again in the welcome.

## 18. Product images (ADR-062)

- **MC-1801** On a product with no images, the drop area invites one. Add
  three photos at once from a computer: each shows its progress, then
  "Making sizes…", then joins the gallery; add a PDF with them and only it
  is refused, with the reason. Paste a screenshot (⌘V): it is added. Add
  the same photo again: "already on this product". Open an image: Esc
  closes, ← → move, double-click zooms; on a phone, swipe and double-tap.
  Use a thumbnail's menu to Make cover and Move left; drag one to the end.
  Remove one by its menu: focus is on Undo, and the message stays while
  focus or the pointer is on it, well past five seconds, and still once
  the pointer has passed over it and gone; Enter: it is back. Remove one, Tab away and wait: after a reload it is gone. The Items list and Inventory show each cover; an
  item without one shows its type's icon on Items, in Inventory and in
  the lookup (#546). At eight, Add images is
  disabled with the reason. A viewer sees the gallery without the menus.
  In 中文 on a phone, the buttons and the hint read naturally.

## 19. People (ADR-063)

- **MC-1901** On Account, add a photo (a phone's camera works too): the
  circle shows it cropped square, and so does the top bar at once; hover
  it for your name and email. Replace it, then Remove it: your initials
  come back on your colour. Fill in your details at work and save. On
  People, your card shows your title and extension; another member's
  card, with nothing filled in, shows only initials, name and role.
  Search finds a person by title. Open a colleague's page: only what they
  filled in, "Active today" or similar; as an owner, the exact time and
  their recent work, with "See all" opening the audit log filtered to
  them. Your own page lists no work; "See all your work" on Account opens
  Your activity, whose export holds only your actions. Members and a
  record's History show faces. Leave a tab open and hidden for a few
  minutes, then look at People from another account: you are not shown
  as active then. In 中文 on a phone, People reads 同事 and the cards fit.
- **MC-1902** Without a photo, rename yourself on Account to 周振中: your
  circle shows 振中, inside the circle in the top bar, History, People and
  your page; as 王芳 it shows 王芳, as 张伟 David it shows DA, as Élodie
  Dupré ÉD, and as محمد علي only م. With VoiceOver on and the app in
  English, read your card on People: 振中 is read in a Chinese voice. Tab
  to your circle in the top bar: its label follows the page's language,
  English here, as ADR-063's amendment says. Put your own name back.
- **MC-1903** *(seed:demo)* Members lists ten people, each with a face and a
  role, Sarah Chen an Admin, Tom Becker Warehouse and Fatima Haddad Sales,
  and the audit log filtered to Member’s roles changed has one entry, by the
  Owner, Sarah from Viewer to Admin; filtered to Role made, two, Warehouse
  and Sales, each with what it grants in words. On People, Fatima Haddad's
  card shows only her name and role. Open each colleague's page: as the Owner,
  last active is today for Daniel Okafor, 李静, Marc-André Gagnon, 王建国 and
  Sarah Chen, three days ago for Anika Sharma, twelve for Tom Becker and
  forty for Chloé Tremblay, and Fatima has never signed in. SO-DEMO-7's
  History reads Sarah creating and confirming it, 王建国 shipping it and
  Sarah closing it; its invoice's History reads 李静 drafting it and the
  Owner issuing it. Any record the Owner made, such as Focus 60ct, has its
  creation in History. Sign in as 王建国: the top bar's circle shows 建国.
  Sign in as Fatima: a colleague's page gives only Active today, this week
  for Anika, this month for Tom, and over a month ago for Chloé.

## 20. Licence reminders (ADR-064)

- **MC-2001** Give a licence an expiry 60 days from today and restart the
  server (it checks at start, then hourly): the owner and anyone who
  releases production get one notice in the bell, in their language,
  opening Licences; a viewer gets none. Restart again: no second notice.
  Change the date to 5 days from today: the 7-day notice arrives, alone.
  Change it to today: "expires today". Renew it a year out: nothing more
  until 60 days before the new date. In 中文 the notice reads naturally.

## 21. Staying signed in (ADR-065)

- **MC-2101** Sign in with Keep me signed in unticked: close the browser
  entirely and reopen it: signed out. Sign in again on that browser: the
  box starts unticked. On a personal laptop it stays ticked. As an owner,
  Organization → Security: 15 minutes, for sign-ins without Keep me
  signed in. On the unticked computer, leave the app alone 14 minutes:
  the warning shows with a countdown, also in the tab's title, before the
  page's name and the product's; switch to 中文 from the account menu while
  it runs and the title's name turns 品桥 with the countdown still first.
  Enter keeps you in, and the title is the page's again, in 中文. Start editing an order and leave it: the warning adds that
  unsaved changes will be lost. Let it run out: the sign-in page says
  why, and signing in returns you to the page. With two tabs open, use
  one and the other does not warn; sign out from the warning in one and
  the other signs out too. A ticked laptop is not signed out. Set
  Everyone: it is. In 中文 the sign-in page reads 保持登录 and the
  warning's button 继续使用; in Français, Garder ma session ouverte and
  Rester connecté, two names for two controls.

## 22. Covers in the lookup (ADR-066)

- **MC-2201** Press / and type part of a product's name: its items show
  the product's cover beside the title; an item with no photo shows its
  type's icon, as Items does, and under the title its code and its type
  as a word, "BLEND-FOCUS · Raw material" (#546, #548); the rows line
  up. Lots, orders and partners look as
  before. On a phone the cover fits the row.

## 23. Leaving and deleting (ADR-069)

- **MC-2301** As a Viewer in an organization with an Owner, Account → Your
  data and your account → Leave: the dialog says what happens; Leave signs
  you out of the organization and Home shows no organization, and you can
  still sign in. As the Owner, Audit lists "Left the organization". As
  the only Owner of an organization with other members, Leave is refused
  with a Go to Members link; on your own in a new organization, Leave is
  refused as its only member, with the same link.
- **MC-2302** As that Viewer, Download your data: a JSON file with your
  profile, memberships, devices and account history, and nothing of the
  organization's records; each membership holds how you arranged Home
  there, null until Done saves an order other than your role's default
  (Done on the default saves none). Delete my account: a wrong
  password is refused;
  the right one closes the dialog, the banner names the day 30 days
  ahead on every page, your other browser is signed out, and an email
  (Mailpit) says the account will be deleted after that same day, and
  that Keep my account, in the banner at the top of every page, keeps it. With
  the computer's time zone set to Vancouver, asked for after 17:00, the
  banner and the email still name the same day. With the server stopped,
  Keep my account says it could not reach the server and the banner
  stays; with it running, the banner gives way to "Your account will not
  be deleted.", which a screen reader reads, and a second email says so.
  Delete it again from Account without reloading: the banner is back, with
  its Keep my account, in place of that line.
  In 中文 the dialog, the banner and the emails are in Chinese.
- **MC-2303** Request deletion again, then set its day two days back in
  the database (`update users set deletion_scheduled_at = current_date - 2`)
  and restart the server, which runs the deletions at startup: the
  account is gone, signing in fails, Audit shows Deleted User against
  its old entries and "Account deleted", and the email can register a
  new account.

## 24. Closing an organization (ADR-070)

- **MC-2401** As an Owner, Organization → Profile ends with Download
  everything and Close this organization; as an Admin or a Viewer, the tab
  ends at the registered address. Download everything saves
  `<organization>-export-<day>.zip` straight to disk. Opened: a README in
  the language the app shows; `organization.csv`, `members.csv`,
  `role_permissions.csv` and a CSV per kind of record, each opening in
  Excel or Numbers with Chinese and French names readable; invoices and
  credit notes with their lines and tax; `files/` with the logo and
  product images. Back on the page, the section says "Last downloaded …
  by you", and History shows "Everything exported". Have a colleague with
  your name download it too: the section names them, not "you". In 中文,
  with the browser left in English, the README reads in Chinese.
- **MC-2402** Close this organization…: Close organization is off, and
  the line under it says what is still needed, the download with its
  alternative in brackets, then the name and the password; in 中文
  还需要：下载全部数据（或勾选“我不需要下载全部数据”）、组织名称和您的密码。 It stays off until the
  export is fresh or "I don't need a copy" is ticked, the name is
  typed exactly, and the password is typed. With the last export moved
  two days back (`update audit_log set created_at = now() - interval
  '2 days' where action = 'organization.exported'`), the dialog names it
  and asks to download again. A wrong password is refused. Confirmed: the
  banner names the day 30 days ahead "(in 30 days)" on every page, with
  Download everything and Cancel deletion; Mailpit has an email for every
  member in their own language, the Owners' telling them to download
  again, everyone else's that their account stays.
- **MC-2403** As a member, the banner says an Owner asked, with nothing
  to press but ×. × hides it until tomorrow in this browser only: a reload
  keeps it hidden, another browser shows it. With the day 7 days ahead
  (`update organizations set deletion_scheduled_at = current_date + 7`),
  the banner has no ×, and after a server restart Mailpit has "Reminder:
  … will be deleted after" for every member, once. As a second Owner,
  Cancel deletion: the banner goes for everyone, and every member is
  emailed that it will not be deleted.
- **MC-2404** Schedule it again, without reloading after MC-2403's
  cancel: the banner is back, with Cancel deletion, in place of "… will
  not be deleted.". Then move the day two days back
  (`update organizations set deletion_scheduled_at = current_date - 2`):
  the banner turns red, says it is being deleted, and offers nothing;
  Profile says it can no longer be cancelled. Restart the server, which
  completes deletions at startup: the organization is gone, its folder
  under `server/storage/` is gone, every member got "has been deleted",
  and a member who belonged to it alone is still signed in, to no
  organization, and can download their own data.
- **MC-2405** Register a new organization. Account → Delete my account
  opens "Delete your account and … ?", ending in Delete both. Confirmed:
  one banner says both will go, with Keep both, and your other browser is
  signed out. Keep both, from the banner or from the Account page, keeps
  both. Delete both again, add a colleague as Owner, and have them cancel:
  you are emailed that your account will not be deleted either. Delete
  both once more, move both days two days back (`update organizations set
  deletion_scheduled_at = current_date - 2` and the same on `users`), and
  restart: the organization goes, then your account; signing in fails,
  and the email can register again. Then the unlinking: Delete both, add a
  colleague as Owner, and leave the organization (or have them remove
  you, or make you a Viewer and then press Keep my account). Your
  account's own deletion stands on its day, the organization's deletion
  stands too, and nobody else's cancel touches your account.
- **MC-2406** In 中文, on a phone: the Profile sections, the dialog with
  its three steps, the banner and every email read in Chinese, and the
  dialog fits the screen with its buttons reachable. Show it to someone
  who reads only Chinese, and ask them to find how to cancel.

## 25. Documents as PDF (ADR-071)

- **MC-2501** Open an issued invoice and press Print: a new tab opens the
  PDF in the browser's own viewer, and printing it from there gives the
  same page on Chrome, Safari and Firefox. Back on the invoice, Download
  PDF saves `INV-000001.pdf`. A credit note does the same, saving
  `CN-000001.pdf`. On an order, a shipment's Packing slip opens its PDF in
  a new tab, and Download PDF beside it saves
  `packing-slip-<the day it shipped>-<id>.pdf`; the slip ends with one
  signing block, a ruled line each for Received by (print name),
  Signature and Date, each label once, and, for a customer in two
  languages, each label's second language on the line under it (#739). A
  voided slip has none. A draft invoice's PDF says
  DRAFT across every page, and its file is named `DRAFT …`. A line priced
  at 0.0125 prints its unit price as $0.0125, not $0.01, on the invoice,
  the credit note, the pro forma and the purchase order alike.
- **MC-2502** *(#118)* With an invoice issued, another voided, a credit
  note and a draft, use Download everything (Settings → Organization →
  Profile). The ZIP has `documents/invoices/` with both issued invoices
  and `documents/credit-notes/` with the credit note, each named by its
  number and the same as Download PDF gives it; the draft is not there.
  README.txt ends with a glossary, a line per column, in the language
  the app shows (its `sku` line calling it the variant's Code, the
  organization's own, not a barcode, and a line saying a shipment's
  `from_location_id` may be a whole site, each lot's shelf in
  `stock_movements.csv`), even on an English browser: switch the app to 简体中文 and
  download again, and the README is Chinese. Open
  `organization.csv` in Excel or Numbers: `created_at` reads like
  `2026-10-16 03:31:59` and is taken as a date.
- **MC-2503** *(ADR-071)* On a database that already had orders, after
  `npm run migrate:all`: every order has a number, SO- for sales and PO-
  for purchases, counting up from 000001 in the order they were made. A
  new order takes the next one, a draft included, and a duplicated
  order, or an RMA's replacement, takes its own. Type an order's number
  in the lookup: it is found, titled by it. Home's Recently opened names
  an order by its partner, its number under it, and the orders CSV starts with a Number column.
  Orders lists the number first, as the link; an order's page is headed
  by it, with the partner, linked, and their reference beneath.
- **MC-2505** *(ADR-071)* Every place that names an order names it by its
  number: Home's Recently opened, under the partner's name; an invoice's and an RMA's link to its order; a lot's trace,
  where it came in and where it went; the audit log's entries for an
  order, as `SO-000001 · Northside Pharmacy`; and the invoices CSV, whose
  Order column holds the number, the reference beside it. A packing
  slip's PDF says `Order SO-…` and, when they gave one, `Your order …`.
- **MC-2506** *(ADR-071)* Locations: a site has an Address button, a zone
  or a bin has none. Give the site an address: it shows on one line under
  the site's name, and the audit log has the change. Open it again, clear
  the city and save: the city is gone, as the dialog says it is sent
  whole. Remove the address: the line goes. In 中文 the dialog reads
  naturally.
- **MC-2507** *(ADR-071)* Deliver to. With one site, raise a purchase:
  Deliver to shows that site, with its address underneath, and the order's
  summary says it. Raise another with Not chosen picked: its summary says
  Registered address, not the site. Add a second site and raise another: Deliver to starts
  at Not chosen and the summary says Registered address; choose a site and
  its address shows, or that it has none and the document prints the
  registered address. Edit order changes it on a draft or a confirmed
  purchase, and the order's history shows the change; once the purchase
  is received or cancelled, Edit order no longer offers it. A sale has
  no Deliver to.
- **MC-2508** *(ADR-071)* Send back to. Ship a sale from a bin inside a
  site, from a zone of it or from the whole site *(ADR-097, R4)*, then
  Authorize a return: Send back to starts at Where the goods
  shipped from, and the new RMA says that site. Change it on the RMA:
  the page and its history show the new site; choose Not chosen and it
  says Registered address. Raise one with The customer is sending the
  goods back unticked: there is no Send back to, on the dialog or the RMA.
  Once the RMA is closed, Change is gone. In 中文 both read naturally.
- **MC-2509** *(ADR-071)* The purchase order. On a purchase with one line
  priced and one not, press Print: the PDF shows its number, Date, Deliver
  by and Your reference, then From, To and Deliver to with the site's
  address (or the registered address when the site has none). The unpriced
  line is blank, a line asks for its price, and Total of priced lines says
  Before tax. The box asks the supplier to quote the PO number, and Raised
  by shows your name, job title and work phone, never your email; for a
  supplier whose documents are in 中文, it reads 经办人：your name，job
  title · phone, punctuated in Chinese. Download PDF saves `PO-….pdf`.
  Cancel the order and print again: CANCELLED heads it.
- **MC-2510** *(ADR-071)* The pro forma. On a priced sale, press Pro forma
  invoice and choose a tax code: the PDF says Not a tax invoice where a
  number would be, the order's number and Made today, its lines and tax as
  the invoice would charge them, and the boxed note that nothing is owed.
  The order's History shows Pro forma invoice made, with its total. Add a
  line without a price: the dialog says which item to price and offers no
  Print. As someone who cannot see tax codes, open it: it says so, rather
  than quietly offering only No tax. A sample and a cancelled sale have no
  Pro forma invoice button.
  For a customer whose documents are in 中文 and English, every label and
  item name is in both.
- **MC-2511** *(ADR-071)* The RMA. Print an open RMA whose goods are
  coming back: the box says to write its number on every box, the lines
  say what happens to each with the key beneath, Raised by is there, and
  the dashed label at the end shows Return to, the site and its address,
  the number large, and From the customer. Print one where the customer
  keeps the goods: the box says nothing needs to be sent back, and there
  is no label. Close or cancel one whose goods were coming back and print
  it again: no box points to a label, and there is none.
- **MC-2512** *(ADR-071)* Every page's foot. On each of the eight
  documents, the supplier return's (ADR-098) and Goods on loan
  (ADR-099) among them, the foot of
  every page says what it is and its number, as Purchase
  order · PO-000045, and Page 1 of 2; for a customer in two languages,
  Page / 页码 1 / 2 (#747). Add lines to an order until its
  purchase order runs to a second page: both pages say so.
- **MC-2504** *(ADR-071)* Settings → Organization → Documents has Paper
  size, set to Automatic. With a Canadian registered address, an invoice's
  PDF is Letter. Choose A4 and save: the invoice, a credit note, a packing
  slip and the export's PDFs are all A4, an invoice issued before the
  change included. Back to Automatic: Letter again. The audit log shows
  each change. A member without organizations.update sees it read only.
- **MC-2513** *(ADR-071, amended for #526)* A refused PDF opened from a
  link. With the app in 中文 and the browser's language set to English,
  check English under Item names required on invoices, on the
  Organization page, and raise a purchase from a supplier whose
  documents are in English, for an item named in English whose named
  variant has no English name. Press Print: a new tab shows a page, not
  the API's words, and in Chinese as the app is, not in the browser's
  English: 无法生成此 PDF, a sentence naming the variant by its code and
  its name and the language in Chinese, 没有英文名称, never 没有English名称,
  打开物品, which opens the item where its names are, and
  返回订单, which opens the order. It is light or dark as the browser is,
  and on a phone its links are easy to tap. Download PDF shows the same
  page in place of the app, and 返回订单 brings the order back. Sign out
  in another tab, then press Print on the order: the page says 您尚未登录
  with 登录, which signs you in and opens the order.

## 26. Each organization's time zone (ADR-072)

Set the computer's own zone in System Settings → General → Date & Time, or
in Chrome with DevTools → More tools → Sensors → Location → Timezone
override, then reload.

A zone reads as its name, then a dash and its city. The name comes from
the time zone data and can change with the season: Vancouver reads
Pacific Time (Canada) — Vancouver from November to March, and Pacific
Time — Vancouver while Los Angeles is on UTC−7 too (#343).

- **MC-2601** *(ADR-072)* Register a new organization with the computer
  in Shanghai. Settings → Organization → Profile → Time zone shows China
  Standard Time — Shanghai, UTC+8 now · Asia/Shanghai, and what time it is
  there. Its help says the zone decides what Home counts as late, never
  overdue.
- **MC-2602** *(ADR-072)* An organization from before ADR-072 is on UTC:
  Time zone shows an amber note, Still on UTC. In Français it ends « le
  soir, dans les Amériques, il est déjà demain en UTC. » With the computer in
  Vancouver, press Use this device's: Pacific Time (Canada) — Vancouver: the box
  fills, the line below says what time it is in Vancouver, and Save time
  zone saves it, saying Time zone saved. The audit log's entry reads Time
  zone: Coordinated Universal Time — UTC → Pacific Time (Canada) —
  Vancouver. Save again unchanged: Save is greyed out, and no entry is
  added. Back on Home with the computer in Vancouver, the note under the
  date reads Dates follow the organization’s time zone: Coordinated
  Universal Time — UTC, never GMT+00:00, and the greeting goes by UTC's
  hour, the time beside it: "Good morning" at 4:20 a.m., whatever the
  computer's clock says.
- **MC-2603** *(ADR-072)* Finding a zone: type pacific t, then +8: each
  finds its zones, each named with its city, its offset and its standard
  name, and This device's zone comes first; on a phone in 中文 the group
  reads 本设备. After 5 pm in Vancouver, with the organization in
  Vancouver, choose Shanghai: The organization's today becomes Saturday …
  appears above Save; choose Vancouver again and it goes. Do not save.
- **MC-2604** *(ADR-072)* As an Admin or a Viewer, Time zone is read only,
  with the time there and An Owner can change it; no amber note, no Save.
- **MC-2605** *(ADR-072)* The organization's day, after 5 pm in Vancouver
  with the organization in Vancouver: Home's date is today, not tomorrow; a
  licence whose last day is today reads Expires today, and a run releases
  under it without an override; a packing slip made now prints today's
  date, and its file name carries it; a receipt in USD takes today's rate
  when tomorrow's is also entered; This month on a list's date range is
  this month; a CSV export's file name carries today's date. Void an
  issued invoice now: its page and its PDF say Voided with today's date,
  and the order's Documents tab names its shipment by today's, as its
  Shipments tab heads it and its Void dialog says Recorded. Issue,
  Void and Credit open on today's date, and a new exchange rate on today.
- **MC-2606** *(ADR-072)* Another clock: with the organization in
  Vancouver and the computer set to Shanghai, Home shows Vancouver's date
  and, under it, Dates follow the organization's time zone: Pacific Time
  (Canada) — Vancouver, then, for an Owner, Change the time zone, which opens
  Organization → Profile; an Admin or a Viewer has no link. Times on
  screens, a stock movement's say, are Shanghai's.
  At 9 am on the 1st in Shanghai, still the last evening of the month in
  Vancouver, Stock movements with This month holds the movements made
  this afternoon in Vancouver, though their times read the 1st. Set the
  computer back to Vancouver: the note goes.
- **MC-2607** *(ADR-072)* In 简体中文 on a phone: 概况 → 时区 reads as
  the canvas does; typing 中国 finds 中国标准时间——Shanghai; the time
  there, the note before saving and Home's note read in Chinese.
- **MC-2608** *(ADR-072)* With VoiceOver on, choose a zone: it reads It is
  … there once. Leave the page open three minutes: nothing more is read,
  though the time on screen moves on.
- **MC-2609** *(ADR-072)* Zone names: in Safari, with the computer in
  Kolkata, register a new organization. Profile → Time zone shows India
  Standard Time — Kolkata in the box, and Save time zone is greyed out.
  Open the same organization in Chrome, which lists the zone as Calcutta:
  the box shows India Standard Time — Kolkata too, typing kolkata finds
  it, and Save stays greyed out. Safari's list has no Etc/GMT zones.
- **MC-2610** *(ADR-072)* A computer on a zone the server does not take:
  in Chrome, override the timezone to Etc/GMT-3 (DevTools → Sensors) and
  register. The account is created, and Profile's Time zone is
  Coordinated Universal Time (UTC), with no This device group in the
  list and no Use this device's button.

## 27. Each organization's numbering (ADR-073)

Settings → Organization → Documents, as an Owner, in an organization with a
few invoices and orders.

- **MC-2701** *(ADR-073; ADR-094)* The Numbering section lists Invoices,
  Credit notes, Return authorizations, Sale orders, Purchase orders and
  Lot codes, each with its prefix, digits, Starts again, next number and
  Prints as. An organization from before ADR-073 shows INV-, CN-, RMA-,
  SO- and PO-, six digits, Never, the next number its documents reached,
  and Last: under it; Lot codes reads L-{YYYY}-{MM}-{DD}-, one digit,
  Each day, Prints as today's L-…-1 or the next after the last made
  today, and under it "For the codes we make: up to 20 characters of A
  to Z, 0 to 9 and hyphens, so a barcode can carry them. A code typed
  from a box stays as printed.", on a phone too. Save numbering is
  greyed out until something changes.
- **MC-2702** *(ADR-073)* Click into the invoice prefix: Start from a
  common format offers INV-000001, INV-2026-0001, each year, and
  INV20261017-001, each day, with today's date; none uses /. Pick the
  yearly one: the prefix reads INV-{YYYY}-, 4 digits, Each year, Prints as
  INV-2026-0001, and From Jan 1, 2027: INV-2027-0001 beneath it. The date
  buttons put {YYYY}, {YY}, {MM} or {DD} where the cursor is.
- **MC-2703** *(ADR-073)* Type inv- in a prefix: it turns to INV- as
  typed. Set Starts again to Each year on INV-: Starting again each year
  needs the year in the prefix shows in red and Save stays greyed out; Add
  the date makes it INV-{YYYY}-. A prefix ending in a digit, or in the date,
  is refused the same way. Digits of 12, or a next number left empty, say
  why under the row, and a screen reader reads it on the field.
- **MC-2704** *(ADR-073)* Give purchase orders the prefix SO-: Sale orders
  and purchase orders would print the same numbers shows, both prefixes in
  red, and Save stays greyed out.
- **MC-2705** *(ADR-073)* Change a prefix and Save numbering: Change the
  numbering? lists each changed series with its next number and the last
  given, which stays. Cancel changes nothing; Change numbering saves, says
  Numbering saved, and the next document made prints the new prefix.
  Turning Keep invoices and credit notes in date order on or off alone
  saves with no dialog.
- **MC-2706** *(ADR-073)* Set the invoices' next number below the last
  given and save: the dialog shows the refusal, naming the invoice that
  carries that number, with Use and the lowest number accepted. Use puts it
  in the next number, and saving again goes through. Moving to a new prefix
  no document carries, such as F-, may start again at 1.
- **MC-2707** *(ADR-073)* With invoices on INV-{YYYY}-, Each year, open
  a draft's Issue dialog and date it 31 December last year: Dated in
  2025, so it takes 2025's next number, not 2026's shows under the date,
  and goes when the date is this year's. Issue it: the toast says Invoice
  issued as INV-2025-…, the next number of last year's series. The Credit
  and Void dialogs show the same line for a credit note's date.
- **MC-2708** *(ADR-073)* Turn on Keep invoices and credit notes in date
  order, issue an invoice dated today, then try to issue another dated
  yesterday: refused, naming the first and its date, with Change it on
  Organization → Documents, which opens the Documents tab; the Void and
  Credit dialogs offer the same for a credit note. An Admin sees the
  refusal without the link. Issued for today, it takes the next number,
  with no gap.
- **MC-2709** *(ADR-073; ADR-094)* As an Admin or a Viewer, Numbering is a
  table of each document and Lot codes, Starts again and Next to be given,
  says whether invoices and credit notes are kept in date order, and An
  Owner can change it, with no fields and no Save.
- **MC-2710** *(ADR-073)* On a phone (DevTools device toolbar, 390 px),
  each document is a row with its next number; tapping one opens its
  formats, date buttons and fields, each labelled on its box: Prefix,
  Digits, Starts again and Next number. In Chinese, the section reads
  编号, with 常用格式, 重新编号 and 打印为.
- **MC-2711** *(ADR-073)* Set purchase orders to PO/{YYYY}/ and make one:
  it is PO/2026/0001, and its PDF downloads as PO_2026_0001.pdf.
- **MC-2712** *(ADR-073)* History on the Organization page shows Numbering
  changed, with each changed series as it was and as it is.
- **MC-2713** *(ADR-073)* The lookup follows the organization's prefixes:
  set the invoices' prefix to QX-, issue one (QX-000001), and give an order
  the reference QX-000001. Typing QX-000001 in the top bar lists Invoices
  before Orders. With today's prefixes, typing SO- or PO- lists Orders
  first.
- **MC-2714** *(ADR-094, R1, R2, D1)* Lot codes, the codes made for a new
  lot at receipt. Under its Prints as, L-2026-…-1 and From the next day's
  date: L-…-1, the row says "Room for 9,999,999 codes a day within 20
  characters" in grey. The section's first line says it numbers each lot
  code made for us too, and its date note that a lot code's date is the
  day it is made. Click into its prefix: Start from a common format
  offers L-000001, L-2026-0001, each year, and L-2026-…-1, each day, the
  default, pressed. Pick L-000001: "Room for 999,999,999,999,999,999 codes
  in all within 20 characters". Type ABCDEFGHIJKLMNO- as its prefix, 16
  characters printed, the most a prefix may: "Room for 9,999 codes in all
  within 20 characters" turns amber, and Save still works. Each year,
  with the year in a prefix of 16, ABCDEFGHIJ-{YYYY}-, stays amber, "…
  a year"; each day, ABCD-{YYYY}-{MM}-{DD}-, 16 too, reads "Room for
  9,999 codes a day within 20 characters" in grey, as 9,999 a day or a
  month is no real risk. Type `L_` in the prefix: "Capital letters,
  digits and - only, and the date from the buttons, so a barcode can carry
  the code." shows in red, and an invoice prefix may still hold `_`. Back on
  the default, give it 8 digits: "The prefix and its digits print at most
  20 characters." and Save stays greyed out. Give sale orders the prefix
  L-{YYYY}-{MM}-{DD}-: Sale orders and lot codes would print the same
  numbers. Change the lot prefix to LOT-{YYYY}-{MM}-{DD}- and save: Change
  the numbering? lists Lot codes with Next: LOT-…-1; History shows
  Numbering changed with Lot codes; Receive stock's Make a code for us
  then reads "Made when you save, like LOT-…-1", and receiving makes it.
  Put the default back. In Français the row reads Codes de lot, « De la
  place pour 9 999 999 codes par jour en 20 caractères au plus »; in 中文
  批次编码，每天可生成 9,999,999 个编码而不超过 20 个字符.

## 28. Text size (ADR-075)

Any page, signed in, in a browser at its default font size.

- **MC-2801** *(ADR-075; ADR-091)* Open the avatar menu: Text size sits
  under Colour mode and Language, its name in words above its select,
  reading Standard text. Open it: Standard
  text, Large text and Larger text, each drawn at the size it gives.
- **MC-2802** *(ADR-075)* Choose Larger text: every word on the page grows
  at once, the rail and the summary panel widen with it, and nothing else
  moves. Reload: it opens at Larger, with no flash of the smaller size.
  Open a second tab of the app: it is at Larger too, and changing it there
  changes the first tab.
- **MC-2803** *(ADR-075)* At Larger, walk Home, Inventory, SO-DEMO-1 and
  INV-000001 at 1280px wide: no label in the rail is cut sooner than at
  Standard, no page scrolls sideways (a table may, inside its own box),
  and quantities fit in the ship and receive dialogs' fields. A person's
  page keeps its labels on one line, and a record's History drawer and the
  People search widen with the text. In 简体中文 the captions under
  figures read comfortably.
- **MC-2804** *(ADR-075)* Set the browser's own font size to Large (Chrome:
  Settings → Appearance), then choose Large text: the text is larger than
  either alone, since the choice multiplies the browser's. Back to
  Standard text, the browser's size alone stands. Set the browser back.
- **MC-2805** *(ADR-075)* Sign out: the sign-in page shows the language,
  then Text size, above the card. Choose Large text: the page grows before
  signing in, and stays so after.
- **MC-2806** *(ADR-075)* With VoiceOver on (⌘ F5), open a product with a
  weight and Tab to its variant's chevron: it is read as Details of its
  code, collapsed; pressing it reads expanded.
- **MC-2807** *(ADR-075)* Turn on Reduce motion (macOS: System Settings →
  Accessibility → Display). The drawer below 1200px, menus and dialogs
  appear without sliding or fading, and the gallery's zoom jumps rather
  than eases. A loading spinner still turns.

## 29. The audit log in words (ADR-076)

Signed in as the demo Owner the seed prints.

- **MC-2901** *(ADR-076)* Records → Audit log, in English, then 中文 and
  Français: the intro says a field with an arrow changed from the first
  value to the second, as Help does, and each entry's action, record type
  and details read in the language, with no id anywhere. An invoice drafted reads Tax code: GST
  and Shipment: SO-…, the shipment opening its order; an RMA, its lines
  by code, quantity and resolution, and its order and invoice by number;
  Sarah Chen's role change, Viewer → Admin, the role names in the
  language; a price set on a price list, its unit price and then the item
  by code, as FOCUS-60CT, and the same when an item is taken off a list;
  a movement recorded on Inventory, its Reason in Movements' words,
  Received, Shipped or Corrected, never Receipt or Shipment, Reçu and
  Corrigé in Français (136a). The order's number opens the order, and the role opens
  Members. The last column, where a change came from, is headed 来源 in
  中文 and Provenance in Français, words of its own rather than the date
  filter's 起始 and Depuis.
- **MC-2902** *(ADR-076)* On Tax codes, rename GST to GST 5%. The audit
  log's earlier entries still say GST: a reference keeps the name it had
  when the entry was written.
- **MC-2903** *(ADR-076)* Sign in to an organization seeded before
  ADR-076. Its entries name no reference ("a tax code", "an order"), never
  showing an id, and each still opens its record where there is one.
- **MC-2904** *(ADR-076)* Export the audit log in 中文 and open the file:
  By holds the person's name then their email, Action and Record type are
  in Chinese, in the screens' words (合作伙伴, 库存变动, 生产订单, and
  电子邮箱 heading the email), Record is the record's name, and Details is
  one line in words. There is no id column and no id anywhere in the file; a moment in
  the details reads like When, `2026-10-15 18:54:11`.
- **MC-2905** *(ADR-076, ADR-072)* Set the organization's time zone to
  China Standard Time — Shanghai. On the audit log, set From to 1 October
  and To to 7 October, and export: the export's entry reads From
  2026-10-01, To 2026-10-07, the days chosen, not the 8th that To is sent
  as. Export Your activity: its entry reads Person you. Signed in as Anika
  Sharma, the same entry reads Person one person.
- **MC-2906** *(ADR-076)* The audit log's Action filter names each action
  in the language, never by its code.
- **MC-2907** *(ADR-076 amended; ADR-094, R23)* An entry's changes, one a
  line. In Edit lot details, correct a made lot's code, give it a
  supplier's lot and set Expires to Not known yet, in one save. On the
  audit log its Lot updated entry reads Code and Lot on the first line,
  joined by a dot, then one line each for Lot code, Supplier's lot and
  Expires, each before → after. An entry with one change, a member's role
  changed, still reads on one line with the rest. In Settings →
  Organization → Documents, change the digits of all six series of
  Numbering and Documents in date order, and save: Numbering changed
  shows its first five changes and Show all 7 changes; pressed, all
  seven show in place, the button reads Show fewer and keeps focus, and
  a screen reader says it is expanded and counts a list of seven. The
  Organization page's History draws it the same. At
  320 px wide the page has no sideways scroll: a long change reads as two
  lines, its old value, then "→" and the new one together on the next.
  Nothing is cut with "…", and nothing shows only on hover. In light and
  dark, in Français "Afficher les 7 modifications" and "Afficher moins",
  in 中文 "显示全部 7 项更改" and "收起".

## 30. Invitations (ADR-077)

Signed in as the demo Owner the seed prints, on Settings → Members, with
Mailpit open.

- **MC-3001** *(ADR-077)* Invite: the dialog asks for Email, then the
  roles as cards to tick, each with its line saying what it lets a person
  do (the Admin's ends Can invite and remove members), none ticked, since
  the demo has made roles of its own (MC-3316); Write to them in, starting
  at your own language; and A note from you, counting to 500. Invite
  `newcomer@example.com` with Admin ticked alone, writing to them in 简体中文, with the note `<b>Dock 3</b>`, a line
  break, then `bring boots`, and Send invitation. A notice says it was
  sent, and Invited lists it: Admin, Invited by you, today, Emailed ·
  until the seventh day from now. Mailpit has one email, in Chinese,
  subject included. It opens 加入 and the organization's name, in words
  with no image. It names the demo Owner by name and by address, the
  role as 管理员 with its line saying what an Admin does, and the note
  under 来自 … 的留言 as typed (the tags shown as text, the line break
  kept). The link works until the end of its seventh day, named with the
  organization's time zone, written 有效期到 2026年…日结束 with a space
  before the date (ADR-090), and opens `/invitation?token=…` on the app's
  address, never the API's; the same address is written out for when the
  button does not open, under 接受邀请 with no colon (the plain text, in
  Mailpit's Text tab). It ends 由 … 代 … 发送, naming the app as
  MAIL_FROM does.
- **MC-3002** *(ADR-077)* With the account's language set to Français,
  open Invite: Write to them in starts at Français, and an invitation
  sent so is French, its role line too.
- **MC-3003** *(ADR-077)* Invite another address with Copy link instead:
  the dialog becomes Link copied, the link is on the clipboard and in a
  field with Copy again, it says the link works once until its last day
  and who joins by it, as what, and No email was sent. Mailpit has
  nothing for that address, and Invited reads Link copied · until ….
  Where the browser does not let the page copy (Safari, until you allow
  it), the dialog reads Your invitation link instead and asks you to copy
  the field, which is selected; it never says Link copied.
- **MC-3004** *(ADR-077)* On an emailed row, Resend: a notice, and a
  second email. Copy link on it: Link copied says the link in the email no
  longer works, and opening the first email's link says the invitation
  has ended. Copy link again: it says the link copied before no longer
  works. Revoke asks first, then the row goes with a notice; with
  nobody left, Invited is gone, heading and all.
- **MC-3005** *(ADR-077)* Invite your own address: Email says you are
  already a member here, as an Owner. Invite an address already on
  Invited: Email says when and by whom it was invited and until when its
  link works, with Resend instead; for one whose link has ended it says
  it ended, and Resend starts it again. With Members open in a second
  tab, invite an address there, then the same address here, with no
  reload: Email says it was already invited, with Resend instead.
- **MC-3006** *(ADR-077, ADR-076)* With Mailpit stopped, Send invitation:
  the dialog says Couldn't send the email, with Close, Try again and Copy
  link. Invited reads Email not sent, in the warning tone, and the audit
  log's Invitation sent entry reads Email not sent, in 中文 and Français
  too. Try again with Mailpit still stopped: it says it tried again, and
  at the next try how many more times.
- **MC-3007** *(ADR-077)* Sign in as Sarah Chen, an Admin: on Invite the
  Owner card is disabled and says only an Owner can invite an Owner, and
  an Owner's invitation on Invited has no Resend, Copy link or Revoke.
  Inviting that invitation's address says it was already invited, and
  that only an Owner can resend it, with no Resend instead. As Tom
  Becker, who holds Warehouse, Members has no Invite and no Invited, and
  its line says a member can hold several roles, with Roles linked.
- **MC-3008** *(ADR-077)* Register a fresh organization and, without
  confirming its email, Send invitation from Members: the dialog asks you
  to confirm your own email first, naming it, with Resend confirmation,
  which sends it again.
- **MC-3009** *(ADR-077)* At 390 px wide in 中文: Invited's rows are cards,
  each with 重新发送, 复制链接 and 收回, its line ending 有效至 and the last
  day, and 邀请 opens the dialog full screen,
  a close button before its title and 发送邀请 and 复制链接 at its foot.
  At Larger text (ADR-075), neither Members nor the dialog scrolls
  sideways.

The invitation page, in a private window unless a check says otherwise:

- **MC-3010** *(ADR-077)* Open MC-3001's link: the page is in 中文, the
  invitation's language, with the language and text size choices above
  it. It shows the organization's logo and name, 加入 …, who invited you,
  by name and by address as the email does, as 管理员 with what an Admin
  does, the note under 来自 … 的留言, and the address, read-only; at its
  foot, 此邀请有效期至 …, the same last day as the email's. The
  logo is sharp, and the Network tab shows no
  request to `/api/v1/files`. Type a name, then change the page's
  language: the name stays, and the page reads in the new one. Change it
  back and forth a dozen times inside a minute: once the reads are
  refused, the page stays in its language with the name kept, and says
  under the language choice that it couldn't change language just now.
  Give a name and a password, which its button shows as typed, and join:
  Home opens, as a member, in Chinese.
- **MC-3011** *(ADR-077)* Leave an organization from Account with a
  colleague's account, then invite its address: its link says you already
  have an account, with the address read-only, Password, Forgot your
  password?, Keep me signed in and Sign in and join, which signs in and
  joins.
- **MC-3012** *(ADR-077)* Signed in as someone else, open a link: This
  invitation is for … names it and you, with Sign out, after which the
  form shows. Signed in as the address, in no organization: You're signed
  in as …, with Not you? Sign out, and Join, in the account's own
  language, never switched to the invitation's.
- **MC-3013** *(ADR-077)* Signed in as a member of another organization,
  open a link to that address: You can't join with this account yet,
  saying why and until when, with Go to your account. In 中文 it says to
  离开该组织 on the “我的账户”页面, as the Account page's button says, never
  退出, which reads as signing out. `node scripts/i18n-rules.mjs` refuses
  退出该组织 and 退出组织 in any message or guide, by the glossary's Words
  not to use, so a later round cannot bring them back.
- **MC-3014** *(ADR-077, ADR-069)* With that account's deletion set on
  Account, open a link to it: Keep your account to join, naming the
  deletion day; Keep my account, and Join appears.
- **MC-3015** *(ADR-077, ADR-070)* A revoked or used link reads This
  invitation has ended, with Go to sign in. With the organization's
  deletion scheduled, a link reads … isn't taking new members, naming the
  day, and shows no form. With the API stopped, a link reads This
  invitation could not be opened, with Try again, which opens it once the
  API is back.
- **MC-3016** *(ADR-077, ADR-075)* At 320 px and Larger text, the page
  wraps without scrolling sideways.
- **MC-3017** *(ADR-077)* Signed in as Sarah Chen, an Admin, invite
  `gone@example.com` with a note, then leave the organization from
  Account. As the demo Owner, Resend it from Invited: the new email says
  the organization invited you, in its subject and its first line, with
  no name or address of Sarah's, and the note comes from the
  organization. Its link's page says the same.

## 31. Registration by invitation (ADR-078)

Locally, with the API restarted after each change to the root `.env`.

- **MC-3101** *(ADR-078)* With `REGISTRATION=open`, open `/register`
  and fill in the form; set `REGISTRATION=invitation`, restart the API,
  and press Create account: the page turns into Accounts here start from
  an invitation, with Joining where you work and Starting a new
  organization, and a screen reader reads that heading out; no account is
  made (signing in with that address is refused). An address that already has an account is refused the same
  way, never told it is taken. Set `REGISTRATION=open` again and register:
  it works as before. With the line removed and `NODE_ENV=development`, it
  is open.

The command, in `server/`, against the local database, with Mailpit open.
Neither `CLIENT_URL` nor `DATABASE_URL` is set in the shell: it never reads
`.env`, so it asks for both.

- **MC-3102** *(ADR-078)* `npm run org:invite`: it asks for the email of
  the person who sets it up, the organization name, the language (1, 2
  or 3, English when left empty), the app address (`http://localhost:5173`)
  and the database (your local `DATABASE_URL`, not shown as you type or
  paste it). A wrong answer, a mistyped database address too, is said and
  asked again. Ctrl-D or Ctrl-C at any question ends it: Cancelled.
  Nothing was written. It shows the
  database's host and name, Connection not encrypted (a database on this
  machine, #733), the app, the address, the name and the
  language, and asks before writing: N writes nothing. Y prints
  Invitation made, the last day (seven days on), Nothing was emailed, the
  link, and a message to send in the language chosen (in 简体中文 for 3),
  with the link under it. Mailpit has nothing new.
- **MC-3103** *(ADR-078)* Run it again for the same address on one line:
  `CLIENT_URL=http://localhost:5173 npm run org:invite -- --email … --name
  "… Ltd."`. It asks for the database only, shows the language as
  English, then says the address already has an invitation until its last
  day and asks to replace it. Y prints Invitation replaced, with a new
  link and the message in English.
- **MC-3104** *(ADR-078)* For the demo Owner's address it refuses, saying
  the address already belongs to an organization, and writes nothing. A
  misspelt flag (`--emial`) is refused, pointing at `--help`, which prints
  each way to run it.
- **MC-3105** *(ADR-078)* `npm run org:invite -- --list` shows MC-3103's
  invitation under Waiting with its last day, and Ended, not accepted and
  Accepted as none. `npm run org:invite -- --revoke --email …` shows the
  invitation and asks; Y prints Revoked, and `--list` no longer shows it.

The pages, in a private window unless a check says otherwise.

- **MC-3106** *(ADR-078)* Open a link from MC-3102 signed out: the page is
  in the invitation's language, headed Set up …, with a dashed tile of the
  organization's initials (HH for Harbour Herbs, 海港 for 海港草本有限公司)
  and A new organization; You'll be its Owner: everything, …, in lower
  case after the colon (in Français, Vous en serez Propriétaire : tout,
  …); You can change the name later; the address
  read-only, with the line about a confirmation email and Not your
  address?. Give a name and a password and Set up: Home opens in the new
  organization with its welcome, whose first week starts with Confirm
  your email address (ADR-079), and Getting started at 0 of 7. Mailpit
  has the confirmation email; Settings → Organization → Profile shows
  this computer's time zone. Members → Invite asks you to confirm your
  own email first (MC-3008).
- **MC-3107** *(ADR-078)* With `OPERATOR_EMAIL=you@example.com` in `.env`
  and the API restarted, accept another organization invitation: Mailpit
  has "… was set up" to that address, naming who set it up, by name and
  address, and that their address isn't confirmed yet. With the line
  empty, no such email.
- **MC-3108** *(ADR-078)* With a colleague's demo account, Account →
  Leave, so it belongs to no organization. Issue an organization
  invitation to its address and open the link signed out: You already have
  an account…, with Sign in and set it up, which signs in and lands on the
  new organization's Home as its Owner; Account's recent activity lists
  Left an organization and Started an organization, in words. Signed in as
  the invited address while it belongs to an organization, the link reads
  You can't start an organization with this account yet, with Go to your
  account; signed in as another address, This invitation is for …, with
  Sign out. A revoked or replaced link reads This invitation has ended.
- **MC-3109** *(ADR-078)* As an account with no organization (MC-3108's,
  before accepting), Home shows Join an organization and Start an
  organization side by side, and Go to your account: no error. With
  `REGISTRATION=open`, the Start an organization card asks for the name;
  its Start an organization button lands on the new organization's Home
  with Getting started. With `REGISTRATION=invitation`, it says new
  organizations start from an invitation, with no form; set that while
  the form is open, and Start an organization turns the card into that
  sentence, a screen reader reading the card's heading out. With Home
  open in two tabs, schedule the account's deletion in one; in the other,
  Start an organization is refused and the deletion banner, with Keep my
  account, appears. In 中文 the first card reads 加入组织, the
  sentence 创建新组织需要邀请, and the line before 前往您的账户
  您的资料、设备和个人数据都在“我的账户”页面。; in Français it reads
  « Les nouvelles organisations se créent sur invitation », and the
  card's line ends « aucune donnée d’une organisation précédente ne sera
  transférée »
  (#380).
- **MC-3110** *(ADR-078)* With `REGISTRATION=invitation`, sign-in has no
  Create an account: New here? Accounts start from an invitation, with
  How to get one, which opens Accounts here start from an invitation, with
  Joining where you work, Starting a new organization and Sign in; in
  Français « Ici, on ouvre un compte sur invitation », in 中文
  创建账户需要邀请, never a word-for-word « commencent par » or
  从邀请开始 (#380). On a phone, an invitation's page names the invited
  address in full under its locked Email field, the domain too, however
  the field cuts it. `/register` typed in the address bar shows the same page; on a slow
  connection (DevTools, Slow 4G) it shows the language and text size at
  once, and a spinner until the page is known. In 中文 at 390 px wide and
  at Larger text (ADR-075), the organization kind of the invitation page,
  Accounts here start from an invitation and Home with no organization
  wrap without scrolling sideways, as on the canvas.

## 32. A newcomer's first sign-in (ADR-079)

- **MC-3201** *(ADR-079)* As the demo Owner, invite an address from
  Members → Invite, and accept it from Mailpit in a private window. Back as
  the Owner, within a minute the bell has … joined, reading … accepted your
  invitation and joined Demo … as a Viewer; Mailpit has no email about it.
  With Account's language set to 中文, the same entry reads …加入了 and
  …接受了您的邀请，并以查看者的身份加入了 Demo …。 Choosing the entry opens
  the newcomer's page on People. As an Admin of the demo team, such as
  Daniel Okafor, invite another address, then leave the organization
  before it is accepted, and accept it: neither the Admin's bell, signed
  in with no organization now, nor the Owner's says so. (Whoever leaves
  is gone from this demo: walk MC-1903 first, or seed again.)
- **MC-3202** *(ADR-079)* Help on a computer, about 1280 to 1440 px wide,
  the rail open: the top bar has Help, its icon and the word, between
  Search and the bell. On Orders, press it: the rail folds to its icons,
  Help comes in at the right, under the bar, with nothing dimmed, and the
  page takes the width left beside it; the button shows pressed. Nothing
  of the page is under Help: Raise an order, at the top right, is in view,
  nothing scrolls sideways, and Tab through the page reaches every
  control in view, none of them under Help. The guide is Orders, its
  title and sections, steps numbered and the permission notes set apart.
  At its foot, All guides lists Work, Records, Settings and You, only the
  pages you can open (as a Viewer: no Stock value, Audit log, Exchange
  rates or Price lists), then What you can do here is on Your account.
  Choose Inventory in the rail: Help now shows Inventory's guide. Choose
  Home in All guides: Home's guide shows and the page stays on Inventory.
  Follow See also in a guide: that page opens, with its own guide. Esc
  inside Help, or Close, shuts it, focus is back on Help, and the rail
  opens again with the page at its width. With the rail folded before
  Help opened, it stays folded after; unfolded while Help is open, it
  stays as you left it. A guide downloads only when Help shows it
  (DevTools, Network: the guide's file, `orders.md` locally, arrives as
  Help opens, and none before). With Help open on Locations, press Add
  location: the dialog sits in the room beside Help, the page behind it
  dimmed and Help not; Help scrolls under the mouse or a finger, pressing
  its links or Close does nothing, and Tab stays in the dialog. With
  VoiceOver on, Help is not read while the dialog is open. Cancel: Help
  works again.
- **MC-3203** *(ADR-079; ADR-091)* Help on a wide screen, about 1900 px:
  opening Help folds the rail as on a laptop, the page keeps its full
  width beside Help, and closing Help opens the rail again. In a window
  under about 1140 px wide, such as the Duo open (890 × 626) or a tablet
  (1024 × 768), or under about 1265 px at Large text and 1325 px at
  Larger, where the page would keep less than 720 px beside Help, Help is
  a sheet from the right over the whole window instead, headed Help ·
  Orders, the page and the top bar dimmed behind it (#272), in light and
  in dark. Tab and Shift+Tab stay inside Help, and a click on the dimmed
  page closes Help rather than pressing what is under it. Closed by Esc,
  Close or that click, focus is back on Help in the top bar, with no
  Blocked aria-hidden warning in Chrome's console. With VoiceOver on,
  only Help is read while it is open.
- **MC-3204** *(ADR-079; ADR-091)* Help on a phone, about 390 px: the bar
  shows Help as its icon with the word Help under it. It opens full screen, headed Help · Orders, with
  Close, which returns to the page. Closed by Close, and again by Esc,
  focus is back on Help, which a screen reader names, with no Blocked
  aria-hidden warning in Chrome's console (#294). On a real phone at
  320 px wide (or DevTools) with Larger text (ADR-075), the organization
  shows its logo, or its initials, alone (VoiceOver reads the initials,
  then the name), and nothing scrolls sideways. At Standard and at
  Larger, on the phone and on a computer, every control in the bar,
  the organization and the search box among them, is a full fingertip
  wide and tall (44 px, DevTools' box model).
- **MC-3205** *(ADR-079)* Learn more: on a new organization's Home, the
  next Getting started step has Learn more beside its button, which opens
  Help at that step's section, scrolled to it and marked for a moment; with the
  system's Reduce motion on, it jumps there and the mark comes and goes
  without fading. An empty list, such as Production with no runs, has
  Learn more beside its words. Organization's Numbering (Documents) and
  Licences at release (Stock) have it beside their headings, Sign out
  after inactivity (Security) at the end of After's help, and Exchange
  rates, Stock value and Price lists at the end of their introductions.
  Closing Help puts focus back on the Learn more that opened it; in
  Safari, which focuses nothing pressed by mouse, on Help.
- **MC-3206** *(ADR-079)* Reading a guide in 中文: with Account's language
  set to 中文, open 订单, whose list heads its columns 编号 and 参考号, two
  words for two things, then 帮助, on a computer and on a phone (帮助 ·
  订单).
  The guide reads in Chinese, 创建订单 and the other sections, bold and
  links in place, with no space added between Chinese words; All guides
  reads 所有指南, grouped 工作, 资料, 设置 and 我, then
  “您在这里可以做什么”可在我的账户页面查看。, 我的账户 a link to the page
  headed 我的账户. Learn more reads 了解更多, right after the words it
  follows, with no space before it.
- **MC-3207** *(ADR-079)* The welcome as a Viewer, on a computer: as the
  demo Owner, invite an address as a Viewer with a note of two lines, and
  accept it from Mailpit in a private window, at 900 px wide or more.
  Home's card, above the tiles, is open (each of its areas a link named
  as the menu names the page it opens, Inventory, Items, Orders, not
  Stock and locations; an area whose first page is closed to the reader
  links its next, Tax codes for costs): its head, at the size of Home's
  other headings, reads Welcome to Demo …,
  your name, and Your first week · 0 of 3 done, with Fold. Under it the
  demo's What we do, as under Home's date; You joined today as a Viewer,
  and the card stays for your first two weeks, until the day fourteen
  days on; and the note as typed, its line break kept, under the Owner's
  photo or initials, their name opening their page on People. Then the
  first week: Say who you are, Look up an item or a lot and Open an
  order, each one link, its whole row, with its hint. Then What you can do
  here, a line per area, each area's name a link to its page (Orders opens
  Orders), ending To do more, ask … with each name opening People. Fold:
  the card is its head alone; Open brings the rest back in place. The
  foot says Help is at the top, beside the bell, its
  Help a link with the ? icon before it: pressing the word or the icon
  opens Help on Home's guide, as the bar's Help does, and the bar's
  button shows pressed; pressed again, Help stays open on Home's guide;
  Esc puts focus back on it. VoiceOver reads it as one button, Help.
  Open a product and come back: Look up is ticked, grey, and reads You
  opened …, its row opening it. Dismiss, under the foot: the card goes,
  and a message says What you can do here stays on Your account, with
  Undo and ×, focus on Undo. The message stays while focus is on Undo,
  or while the pointer is on the message, well past its ten seconds, and
  still once the pointer has passed over it and gone. Undo brings the
  card back, focus on its title (Tab moves on from there), and a reload
  keeps it. Dismiss again and press ×: the message goes, focus on the
  greeting at the top of Home; reload: Home as usual. As an Admin of the demo team, invite
  an address with a note and leave the organization before it is
  accepted; once accepted, the card's note reads From Demo … with no
  name. (Whoever leaves is gone from this demo, as in MC-3201.)
- **MC-3208** *(ADR-079)* The welcome as an Admin joined by a copied
  link: invite as an Admin with Copy link, and open the link in a private
  window. The first week starts with Confirm your email address: We sent
  a link to … Inviting colleagues waits until you confirm, with Resend the
  link, which then reads Sent, with focus on it (with the server stopped,
  it says Could not reach the server. and stays). What you can do here
  says each thing once with all its verbs, a semicolon between phrases:
  Orders reads See purchase and sales orders, returns to suppliers and
  their prices; raise, change, confirm and cancel orders; manage returns
  to suppliers; …, and Invoices and returns … change and delete drafts;
  authorize, cancel and close returns. With VoiceOver, each phrase is
  heard apart. It has no To do more, ask … line. The yellow banner asking to
  confirm is not on Home, not even for a moment as Home opens, and is on
  Orders and every other page. Confirm from Mailpit: Home ticks
  Confirmed, and the banner is gone everywhere. Add a photo on Your
  account: Say who
  you are reads Photo added, opening Account. Receive stock or raise an
  order: it is ticked, naming what you did, its row opening it.
- **MC-3209** *(ADR-079)* The welcome for a founder: set up an
  organization from `npm run org:invite`'s link. Home's card reads You
  started this organization today, then in one line You may do everything
  here, including settings and closing the organization, and Setting up
  the organization is in Getting started, below. Getting started comes
  straight after the card, both above what is late, no main action at the
  top, and the card's first
  week has only Confirm your email address
  and Say who you are, Your first week · 0 of 2 done in its head, and
  Getting started's bar is empty on a grey track at 0 of 7.
  Dismiss Getting started, as its Owner, and reload: the first week grows
  to the founder's work, Look up, Receive stock and Raise an order.
- **MC-3210** *(ADR-079)* The welcome in 中文 on a phone, about 390 px,
  with Account's language set to 中文: as MC-3207's Viewer, the card is
  folded to one line above the tiles: 欢迎来到 Demo …，your name, 您的第一周 · 已完成
  0/3, and 展开, a full fingertip tall. 展开 opens it in place and reads
  收起: 您今天以查看者身份加入。在您加入后的前两周，这张卡片会显示在首页，直到
  the day, the note,
  the first week's items, each a row to tap, then 您在这里可以做什么, each
  area's name a link, then the foot about 帮助, and 隐藏. Nothing scrolls
  sideways at Larger text either. 收起 folds it back to its one line.
  隐藏 shows 欢迎卡片已隐藏。您仍可在“我的账户”页面查看“您在这里可以做什么”。 with
  撤销. As MC-3209's founder, 您可以在这里进行所有操作，包括更改设置和关闭组织。 in one line. What you can do here lists 查看采购订单、销售订单和订单价格, one 和, and
  我的账户 in the account menu opens a page headed 我的账户. So in English
  Your account opens a page headed Your account, and in Français Votre
  compte one headed Votre compte, as their menus name it.
- **MC-3211** *(ADR-079)* The demo's newcomer, and People's New. On a
  freshly seeded demo, the Owner's Home has no welcome, nor has any of the
  team's but Fatima Haddad's: she joined three days ago by the Owner's
  invitation. Sign in as her (after MC-1903, which counts on her never
  having signed in): her Home leads with the welcome, You joined on the
  day as Sales, with no article, the Owner's note about Chloé under the
  Owner's initials, and her first week at 0 of 4: say who you are, look
  something up, raise an order and draft an invoice. As the demo Owner, People marks
  Fatima alone New · joined and her day, and the line under the title
  adds 1 joined in the last two weeks; after MC-3207, the newcomer too,
  New · joined today, and 2 joined; the faces in a row stay level. In
  中文, 新加入 · 今天; in Français, Nouveau · depuis aujourd’hui.
- **MC-3212** *(ADR-079)* Your access on Account: as MC-3207's Viewer,
  Account has Your access at Demo …, below your details: Viewer, the line
  Looks at orders, stock and invoices, and changes nothing, then What you
  can do here as on the card, with To do more, ask … opening People. It is
  there with the card dismissed. As the demo Owner, it reads Owner, its
  line, and You may do everything here, in one line.
- **MC-3213** *(ADR-091)* Home's guide. As the demo Owner on Home, open
  Help: Home's guide names Home's three moments (every day, the first two
  weeks, a new organization), then Words you’ll meet, Every day, Where
  each tile leads, What is late, Customise Home, Your first two weeks,
  Getting started, The top bar and With no organization. Every word it
  puts in bold reads
  the same on the screen: What needs you today, 2 late, Raise an order,
  Recently opened, Refresh; each tile's name, and where the guide says it
  leads is where the tile opens; 2 late orders to ship, and Late, Out and
  Expired on the lists the late buttons open; the welcome's Open and Fold;
  Getting started's seven steps, Learn more and Skip; and, at 390 px, the
  top bar's Menu, Search, Help, Notifications and Account. Nowhere does it
  say overdue, See all or cards. In Français (Accueil) and 中文 (首页) the
  same: 2 en retard, Ce qui vous attend aujourd’hui, Déployer and Réduire,
  Inviter votre équipe; 2 项逾期, 今天要处理的事, 展开 and 收起, 库存下限;
  a tile is 磁贴, and 卡片 only the welcome card (欢迎卡片). Where it says
  the welcome starts folded, it says below 900 px, as it does on a
  tablet upright too.
  Its Inventory link opens Inventory, its guide at Reorder points.
  Under Where each tile leads, Orders · Draft opens Orders with Draft and
  Oldest first chosen, and says it is hidden until shown. Customise Home's
  section reads as the panel does, open beside it: Customise Home, Up,
  Down, Hide, Hidden tiles, Show, Show Recently opened on Home, Reset to
  default and Done; Fixed, cannot move on the parts that stay; its
  keyboard keys those of the panel's keyboard line, and the arrows moving
  a tile as the guide says, to the next tile that way: at 1366 px Left on
  a row's first tile leaves it there, and at 390 px only Up and Down move
  it; leaving before Done offers Stay and Leave as
  it says. It says the change is the reader's own Home alone. In Français, Personnaliser
  l’accueil, Monter, Descendre, Masquer, Tuiles masquées, Afficher,
  Rétablir l’ordre par défaut, Terminé, Rester and Quitter; in 中文,
  调整首页, 上移, 下移, 隐藏, 已隐藏的磁贴, 显示, 恢复默认, 完成, 留下 and
  离开, with a space beside Tab and Esc.

## 33. Job roles (ADR-080)

- **MC-3301** *(ADR-080)* Every member keeps the role they held. On a
  database seeded before migration 0073, note each member's role on
  Members, then run `npm run migrate:all`: Members shows the same roles,
  Invited the same, and each member can still do what their role allows (a
  Viewer opens Orders and has no Raise an order; an Admin invites). As the
  demo Owner, Download everything: `members.csv` names each member's role
  as Members does; `invitations.csv` has no `role_id`, and
  `invitation_roles.csv` names each invitation's role by `invitation_id`
  and `role_id`, and `membership_roles.csv` each member's by `user_id` and
  `role_id`, as the README's glossary says, in English, Français and
  中文.
- **MC-3302** *(ADR-080)* Prices on orders, a permission of their own now,
  change nothing for the built-in roles. Run `npm run seed` in `server/`,
  which gives them to every Admin and Viewer. Signed in as a Viewer of the
  demo team, Account → Your access reads, under Orders, See purchase and
  sales orders and their prices; as an Admin, … and their prices; raise,
  change, confirm and cancel orders; …; in Français … et leurs prix, in
  中文 …和订单价格. Both still see every price on an order and in the
  orders list. As the demo Owner, Download everything with the app in
  Français: `roles.csv` gives Owner, Admin and Viewer the lines Invite
  shows them in French, and the README's glossary says so;
  `role_permissions.csv` lists `orders.view_prices` under all three, and
  `roles.create`, `roles.update` and `roles.delete` under Owner alone.
- **MC-3303** *(ADR-080)* Giving only what you hold. On a freshly seeded
  demo, sign in as Daniel Okafor, an Admin, and on Members change Chloé
  Tremblay's role to Sales: refused, Your roles don’t include everything
  Sales can do, so you can’t give it (Sales sees price lists, which Admin
  does not), and Chloé stays a Viewer. Change Fatima Haddad's to Viewer:
  Your roles don’t include everything Fatima Haddad’s roles can do, so you
  can’t change their roles. Change Tom Becker's to Owner: Only an Owner can
  assign the Owner role, as before. In Français, Vos rôles n’incluent pas
  toutes les permissions de Sales; vous ne pouvez donc pas l’attribuer.,
  attribuer as the screens and the Roles guide say it; in 中文,
  您的角色不包含Sales的全部权限，….
  As the demo Owner the same changes are made, each one entry under
  Member’s roles changed, from and to.
- **MC-3304** *(ADR-080, #148)* A refusal says, in your words, what your
  roles don't include and who could give it. Signed in as Tom Becker
  (Warehouse), with the Network tab open, go to `/costs`: the page says
  you don't have access, and the refused request's message reads Your
  role, Warehouse, doesn’t include “See what stock, lots and batches cost,
  and exchange rates”. Demo Owner and Anika Sharma can change your roles.,
  never Missing permission: costs.view. Up to three are named, the Owners
  first, then whoever may change roles and holds both what you lack and
  everything your roles do, those who joined first first; no Admin here,
  since Admin lacks costs. As Daniel Okafor (Admin), who may change roles
  but not give costs, the same address names the same two. With the app
  in Français, « … », … peut / peuvent modifier vos rôles; in 中文,
  您的角色（Warehouse）不包含“…”。… 可以更改您的角色。 Correcting a count
  is refused the same way: as Daniel,
  open Correct the count on an Inventory row and fill it in, then, as the
  demo Owner in another browser, change Daniel's role to Warehouse on
  Members. Save correction is refused with Your role, Warehouse, doesn’t
  include “Correct a count when the system is wrong”. Demo Owner, Anika
  Sharma and 李静 can change your roles. (an Admin holds all Warehouse
  does, and the reader is never named), never Correcting a count needs
  stock.adjust. Change Daniel back to Admin. A release sent with a
  licence override by a role without it is refused in the same words. As
  the demo Owner, open Release on a planned run whose recipe's licence is
  current and pick a source, then, in another tab, set that licence's
  Valid until to yesterday, and press Release: refused, … without an
  override — someone whose roles include “Release a run under an expired
  or not-yet-in-force licence, with a reason” can release it, never
  production.override_licence.
- **MC-3305** *(ADR-080)* Prices on orders stay with whoever may see
  them. Signed in as Tom Becker (Warehouse), with the Network tab open,
  open SO-DEMO-1: its order response has no `unitPrice`, `lineTotal`,
  `totals`, `money` or `documents`, and the page leaves the prices out
  (MC-3318). Its pro forma is refused, and PO-DEMO-1's Print and Download
  PDF are refused, while a shipment's packing slip still prints. As
  Fatima Haddad (Sales), SO-DEMO-1 shows its prices, totals and its
  invoices and credits, as it does for a Viewer.
- **MC-3306** *(ADR-080)* A made role reads without an article. As the
  demo Owner, Invite someone at an address you can read with the Warehouse
  card: the email says … invited you to join as Warehouse., with
  Warehouse's line beneath, and the invitation's page … invited you as
  Warehouse.; in Français … en tant que Warehouse. Join, and the Owner's
  bell reads … joined … as Warehouse. An Admin or a Viewer invitation still
  reads as an Admin, as a Viewer. On a database where someone joined before
  this branch, that Owner's bell entry still opens in Français and 中文, the
  bell's list loading rather than failing.
- **MC-3307** *(ADR-080, #169)* Settings → Roles. On a freshly seeded
  demo, as the demo Owner, the menu's Settings has Roles beside Members.
  Roles lists Built in first, Owner, Admin and Viewer, each with its line
  and how many hold it (Nobody where none does), then Made here, Warehouse
  and Sales, each with its line and 1 member; Make a role is at the top.
  At 390 px each role is a card whose name opens it. As Tom Becker
  (Warehouse) the same lists show, with no Make a role. In Français the
  built-in three read Propriétaire, Administrateur and Lecteur, while
  Warehouse and Sales read as named; in 中文 所有者, 管理员 and 查看者. An
  account with no organization (Leave on Account) has neither Members nor
  Roles in the menu.
- **MC-3308** *(ADR-080)* A role's page. As the demo Owner open
  Warehouse: What Warehouse can do in Your access's sentences, Also told
  with nothing from this role, and Held by with Tom Becker, the email and
  every role held side by side, the name opening the page on People; History,
  Edit, Make a copy, Move everyone to… and Delete above. Open Viewer: Built
  in beside its name, its line beneath, the note that a built-in role
  stays as it is and is varied by a copy, and only History, Make a copy
  and Move everyone to…. As Tom Becker, Warehouse's page has none of
  these buttons: Warehouse changes no role and reads no audit log. In
  the audit log, a role named in Member's roles changed opens its page.
- **MC-3309** *(ADR-080)* Making a role. As the demo Owner, Make a role:
  Start from offers Warehouse, Sales, Finance, Production and Stock look-up,
  each with its few words, then A copy of a role and Nothing ticked; nothing
  is ticked but the three every role holds. Choose Warehouse: its boxes
  tick, Name reads Warehouse, and What Warehouse can do beside the boxes
  says what they allow; at 390 px it is below them. Open Orders and tick
  Raise an order: See prices on orders and See customers and suppliers tick
  with it (Warehouse already sees the catalogue), and the line above the
  areas says so; untick See purchase and sales orders, and returns to
  suppliers and everything that needs it unticks, said the same way. See
  prices on orders says what leaving it out does; Edit, confirm or cancel
  an order, and manage returns to suppliers says it is also told
  when a line closes short, and Raise an order when a bought item falls
  below its reorder point, if the role can see stock too. Tick Read the
  audit log under People and the organization: See prices on orders and
  See purchase and sales orders, and returns to suppliers tick
  with it, since the log keeps what orders were priced at. People and the
  organization shows its first three ticked and greyed, with why, and no
  Make a role or Close the organization. Tick all and Clear on Stock and
  locations each change that area's boxes, and anything elsewhere that needs
  them. Name it sales: refused under Name, There’s already a role called
  sales.; admin: Admin is a built-in role. Choose another name. Name it Dock
  crew, Save role: Dock crew's page, Nobody holds Dock crew. Give it to
  someone on Members., Members a link to Members; in Français Attribuez-le à
  quelqu’un dans Membres., in 中文 可以在成员页面把它授予某人。 As Tom Becker, who changes
  no roles, the page says Nobody holds … alone. Make a copy on Viewer's
  page: Start from is A copy of a role, Viewer, its boxes Viewer's, Name
  Viewer (copy). In Français and 中文 the boxes read in that language, and the
  summary as Your access would. A role named toString, given to someone,
  reads toString on Roles, Members, Invite and People, and every one of
  those pages opens.
- **MC-3310** *(ADR-080)* Changing a role, and two at once. Edit Dock
  crew, tick Correct a count, then go to Roles in the menu: Leave without
  saving? asks first; Stay keeps the change. In another browser, as a
  second Owner, edit Dock crew and save. Back in the first, Save role:
  Dock crew was changed, naming who saved it, with Keep editing and
  Reload; Reload shows theirs, with yours gone. As Tom Becker, the
  editor's address (`/settings/roles/new`) says Only Owners make and
  change roles, with Go home.
- **MC-3311** *(ADR-080)* Move everyone and Delete. On Dock crew's page
  after giving it to Chloé Tremblay on Members, Delete says Chloé Tremblay
  holds Dock crew. Move them to another role first., with Close and Move
  everyone to…; that opens Move everyone from Dock crew, naming Chloé, with
  only the roles you may give. Move to Viewer: 1 member moved to
  Viewer, Held by is empty, and focus is on the page's heading, since
  Move everyone has gone with its dialog. Delete, then Delete role: Roles
  again, Dock crew gone, and focus on its heading. As Daniel Okafor
  (Admin), Move everyone on Viewer offers no Owner and no Sales, saying
  roles that can do more than yours aren’t offered; Sales's own page has no
  Move everyone to…, since Admin cannot give Sales. As the demo Owner, open
  a made role nobody holds, give it to someone in another tab, then press
  Delete and Delete role: the dialog names who holds it, with Move
  everyone to…, and the page behind lists them.
- **MC-3312** *(ADR-080)* Members with several roles. As the demo Owner,
  Settings → Members: its line says a member can hold several roles, and
  Roles opens Settings → Roles. Each member's roles stand side by side, a
  built-in one a plain pill and one made here on the accent's tint with
  square corners (Tom Becker: Warehouse; Fatima Haddad: Sales), told apart
  by their shape with the colours off too (the system's greyscale or colour
  filters). Each row has More for … with Change roles, and Remove from the
  organization on every row but your own. As Chloé Tremblay (Viewer), no row
  has a menu. At 390 px in 中文 each member is a card, with the face, the
  name, the address, the roles and 「… 的更多操作」, and nothing scrolls sideways
  at Larger text.
- **MC-3313** *(ADR-080)* Change roles. As Daniel Okafor (Admin), More for
  Chloé Tremblay, then Change roles: the dialog lists every role with its
  line; Owner is off with Only an Owner can make someone an Owner., and
  Sales off with Your roles don’t include everything Sales can do, so you
  can’t give it. An Owner can.; in Français … Un propriétaire le peut.,
  in 中文 …所有者可以。 Tick Warehouse: With these roles, Chloé Tremblay can
  gains, under Orders, … receive what was ordered; ship what was sold, and
  untick Viewer: it loses what Viewer alone gave. Untick everything: Choose
  at least one role., and Save roles is off. Tick Viewer and Warehouse and
  Save roles: Chloé Tremblay’s roles changed, the row shows both, and focus
  is back on More for Chloé Tremblay. As the demo Owner, tick Owner for
  anyone: every other box clears, and the summary reads Everything,
  including settings and closing the organization.; tick another and
  Owner clears. In Français and 中文 the same, names of made roles as
  written.
- **MC-3314** *(ADR-080)* What you cannot change, said before anything is
  sent. As Daniel Okafor, More for Fatima Haddad (Sales), then Change roles
  or Remove from the organization: a dialog says You can’t change Fatima
  Haddad’s roles (or You can’t remove Fatima Haddad), Your roles don’t
  include everything Fatima Haddad’s roles can do, so you can’t change
  their roles or remove them. An Owner can., with Close only; Close gives
  focus back to More for Fatima Haddad. For Anika Sharma: Anika Sharma is
  an Owner. Only an Owner can change or remove an Owner.
- **MC-3315** *(ADR-080, #147)* Remove from the organization. As the demo
  Owner, More for Sarah Chen, then Remove from the organization: Remove
  Sarah Chen from … ? says the account stays theirs, their work here keeps
  their name, they lose access on their next click, and coming back needs a
  new invitation. Cancel gives focus back to More for Sarah Chen. Remove: a
  notice says Sarah Chen was removed, the row goes, and focus is on the
  page's heading, Members, as Home's after a card is dismissed. Signed in
  as Sarah Chen in another browser, the next click finds no organization.
  The audit log has Member removed. In Français, Retirer … de …?; in 中文,
  将 … 从 … 移除？.
- **MC-3316** *(ADR-080)* Invite with several roles. On the demo, whose
  Owner has made Warehouse and Sales, Invite starts with no role ticked;
  Send invitation with none says Choose at least one role. on Roles and
  sends nothing. Tick Warehouse and Sales and send: Invited reads Warehouse
  and Sales, and the email … as Warehouse and Sales. Tick Owner: the
  others clear. On a fresh organization with no role of its own, Invite
  starts on Viewer as before. As Daniel Okafor, Owner's card is off with
  Only an Owner can invite an Owner., and Sales's with Your roles don’t
  include everything Sales can do, so you can’t give it. An Owner can.
- **MC-3317** *(ADR-080)* An invitation's buttons follow the rule too. As
  the demo Owner, invite an address as Sales; as Daniel Okafor, its row on
  Invited has no Resend, Copy link or Revoke, and inviting the same address
  again says Your roles don’t include everything Sales can do, so you
  can’t resend this invitation. An Owner can., with no Resend instead. An
  Owner's invitation still says only an Owner can resend it.
- **MC-3318** *(ADR-080)* Orders show no prices to whoever may not see
  them. Signed in as Tom Becker (Warehouse), open PO-DEMO-1: its Items
  have no Unit price or Total column and no totals beneath them, nothing
  reads —, and its summary has no Print or Download PDF. Open SO-DEMO-1:
  no Pro forma invoice, and Invoices and credits is not among its tabs. As
  Fatima Haddad (Sales), SO-DEMO-1 shows its prices, totals, Pro forma
  invoice and its invoices and credits, as for a Viewer. At 390 px the
  same, the Items table no wider than its columns. As Tom Becker, Help on
  PO-DEMO-1: the Orders guide's note under its first lines says an order
  shows no prices, totals or PDFs to someone whose roles don’t include See
  prices on orders, and whom to ask; in Français, Voir les prix des
  commandes; in 中文, 查看订单价格.
- **MC-3319** *(ADR-080)* A screen asks only for what its reader may
  read, and says why where a field cannot be filled. With the Network tab
  open, as Fatima Haddad (Sales): Inventory and Movements open without a
  refused request and with no Location filter, and Movements has no
  From → to column, a receipt still signed + and a move between two
  places unsigned; PO-DEMO-1 opens, and its
  Edit's Deliver to keeps its site, greyed, with You can’t see the
  organization’s locations, so you can’t choose one here.; Authorize a
  return on SO-DEMO-2 says the same under Send back to, with where the
  goods go instead; Pro forma invoice on SO-DEMO-1 offers No tax alone,
  with You can’t see tax codes, so this pro forma can only be made without
  tax., and its Print still opens. As Tom Becker, Send sample from an
  Inventory row's menu: Given to is greyed, with You can’t see customers
  and suppliers, so the sample is recorded without whom it went to. As the
  demo Owner, make a role from the Finance template and give it to a
  member: as them, on an open RMA, Change under Send back to says it
  cannot be chosen and Save is greyed, and Raise replacement is not
  offered (it raises a sale, which Finance may not). Make one from
  Production and give it: as them, Plan a run lists the items and the
  places, and Contract manufacturer reads We make it ourselves, greyed,
  with You can’t see customers and suppliers, so a contract manufacturer
  can’t be chosen here. Make a role with Release a run but not Plan a run
  (Production, Plan a run unticked), plan a run with no recipe as the
  Owner, and as its holder press Release: … attaching one is for whoever
  may plan runs, which your roles don’t include …, no recipe offered and
  Release greyed. In Français and 中文 each line reads in that language.
- **MC-3320** *(ADR-080, #148)* A page you may not open says why in the
  server's words. As Tom Becker, open a sale's invoice by its address
  (`/invoices/<id>`, copied as the demo Owner): You don’t have access to
  this, then Your role, Warehouse, doesn’t include “See invoices and
  credit notes”. … can change your roles., never Your role does not
  include this. In Français and 中文 the same, in that language.
- **MC-3321** *(ADR-080)* The first week's Receive for whoever receives
  only against orders. As the demo Owner, make a role from the Warehouse
  template with Receive, ship or transfer stock unticked, and invite
  someone at an address you can read with it alone. As them, on Home's
  welcome, Receive stock reads Record goods as they arrive, against the
  purchase order they came on., and its button, Orders, opens the
  confirmed purchases (Buying, Confirmed). As Tom Becker, who may move
  stock, it opens Inventory as before.
- **MC-3322** *(ADR-080)* Receiving a lot-tracked line without the
  catalogue. As the demo Owner, edit Warehouse on Settings → Roles: untick
  See the items, which unticks Receive, ship or transfer stock
  with it, and save. As Tom Becker, with the Network tab open, press
  Receive on PO-DEMO-11's MELATONIN line: Lot number and Expires are asked
  for, Up to 5 kg still outstanding. names the unit, nothing says the
  dialog cannot tell whether a lot is needed, and no request is refused.
  Receive 5 with a lot number: it is recorded, and Trace a lot finds the
  lot. As the demo Owner, tick both again on Warehouse.
- **MC-3323** *(ADR-080)* The trace and an order lead only where their
  reader may go. As Tom Becker (Warehouse), trace BF-2609: its receipt's
  order and each customer's order are links, while the run under Went into
  and each customer under Who received it read as text: nothing links to a
  page that would refuse the reader. Open PO-DEMO-1: the supplier under its
  number reads as text too. As the demo Owner, every one is a link.
- **MC-3324** *(ADR-080)* The Roles and Members guides. As the demo Owner,
  open Settings → Roles and press Help: the guide is Roles, from What a
  role is to If something is refused, and Make a role, a role's page and
  its Edit open the same guide. All guides lists Members and Roles apart
  under Settings. Members' guide has Invite someone, Change roles and
  Remove someone, and Words you’ll meet names Made role and Permission;
  its links open Roles and Your account. Your account's guide says Your
  access shows your roles, each with its line. In Français, Rôles reads
  Partir de, Entrepôt and Ventes, a no-break space before each colon; in
  中文, 角色 reads 从哪里开始, 仓库 and 销售, with Warehouse as a name that
  stays as written.
- **MC-3325** *(ADR-080)* Whom to ask names only who could help. On a
  freshly seeded demo, as Chloé Tremblay (Viewer), Account → Your access
  ends To do more, ask Demo Owner, Anika Sharma or Daniel Okafor. As the
  demo Owner, give Tom Becker Sales as well as Warehouse; as Tom, Your
  access asks Demo Owner or Anika Sharma alone, with no Admin, since
  Admin cannot change Sales (it lacks price lists), and a refused page
  (MC-3320) names the same two. Home's welcome card says the same to a
  newcomer.
- **MC-3326** *(ADR-080)* A member's roles are plural wherever they are
  named. As Daniel Okafor (Admin), with the app in Français, Account →
  Your access reads … changer les rôles des membres. Invite an address
  already a member: … change their roles instead.; in Français … changez
  plutôt ses rôles. As Tom Becker, open the audit log by its address
  (`/audit`): Your roles don’t include the audit log.; in Français Vos
  rôles ne donnent pas accès au journal d’audit. On a new organization,
  Getting started's Invite your team says each with their roles.
- **MC-3327** *(ADR-080)* People shows roles as Members does. As the demo
  Owner, give Tom Becker Sales as well as Warehouse, then open People: his
  card has Warehouse and Sales side by side, square-cornered on the accent's
  tint as made roles are on Members, and Chloé Tremblay's Viewer a plain
  pill; at 390 px they wrap under his name rather than widen the card. Tom's
  own page shows the same two, a little apart.
- **MC-3328** *(ADR-094, R7)* Marking a lot's code as made here is the
  Owner's alone at first. Daniel Okafor (Admin), Tom Becker (Warehouse) and
  Chloé Tremblay (Viewer) do not hold it: their Your access says nothing of
  it. As the demo Owner, Make a role, Nothing ticked: under Stock and
  locations, Mark a lot’s code as made up here, so it can be corrected,
  says under it "It lets the code be renamed, so a recall may no longer
  match the boxes."; tick it, and Receive, ship or transfer stock ticks
  with it, with what
  that needs, the line above the areas saying so; the summary beside the
  boxes says the role can mark a lot’s code as made up here, in 中文
  将批次编码标记为本公司自编, in Français indiquer qu’un code de lot a été
  inventé ici.

## 34. Old tabs after a deploy (ADR-081)

A deploy, by hand, is either a real one with a tab left open across it, or
DevTools → Sources → Overrides on `/version.json`, saved with another
`build` than the tab's (`dev` on the dev server, which never counts as
newer): the same `apiRevision` for a new version, one higher for one whose
saves would be refused. Then switch to another tab and back, which reads
the file, or wait ten minutes.

- **MC-3401** *(ADR-081)* A new version on a computer. Signed in, on
  Orders, deploy: New version appears just before Help, a pill in the
  info tone, and the top bar keeps its height, so nothing on the page
  moves. A screen reader says once, politely, A new version is ready. It
  loads by itself when you open another page. Everything you’ve saved is
  kept; you don’t need to do anything.; with a dialog open, such as
  Receive on a purchase order, it says so in the dialog, and nothing more
  once the dialog closes. New version opens that note
  with Reload now, which loads the page. On an order, switching from Items
  to History, or on Orders a filter, loads nothing; Inventory in the rail
  loads in full (the Network tab shows the document again). Deploy once
  more with another `build`, since a tab loads in full once per new
  version (MC-3411): on New order with a line added, Inventory asks Leave
  without saving? first: Stay keeps everything; Leave loads Inventory in
  full, with no browser Leave site? after the app's.
- **MC-3402** *(ADR-081)* A new version on a phone. At 390 px, and at 320
  px with Larger text, deploy: no new button, a dot on the account button,
  whose name a screen reader reads as Account, …, signed in as …, a new
  version is ready, and the bar still fits its six targets. The account menu's first
  item reads A new version is ready · Reload now, It also loads by itself
  when you open another page. Everything you’ve saved is kept; you don’t
  need to do anything., and loads the page. In 中文, 新版本已就绪 ·
  立即重新加载, 您打开其他页面时也会自动加载。已保存的内容不会丢失，您无需任何操作。
- **MC-3403** *(ADR-081)* Signed out. On sign-in, register, forgot
  password and an invitation's link, deploy: under the language and text
  size, an info banner says A new version is ready. It loads when you open
  another page., with Reload and no close. In Français, Une nouvelle
  version est prête. Elle se charge quand vous ouvrez une autre page.; in
  中文, 新版本已就绪。打开其他页面时即会加载。
- **MC-3404** *(ADR-081)* Amber, once saves would be refused. Signed in,
  deploy with `apiRevision` one higher: an amber banner tops the page,
  above any other, A new version is ready, and this tab can no longer save
  changes. Copy anything you’ve typed, then reload., its first sentence in
  bold, with Reload; New version and the phone's dot are gone. A screen
  reader says those words once, politely, in a dialog if one is open, and
  says them again when a tab that had the info note turns amber. Receive on
  a purchase order opens with the same line at its very top, above its
  title; a dialog already open gains it as the file is read; on a phone in
  中文 Invite, full screen, shows 新版本已就绪，此标签页已无法保存更改。 at
  its top. A product's image opened at full size, Help, and the lookup on
  a phone show no line. The signed-out pages' banner turns amber too.
- **MC-3405** *(ADR-081)* Help names the version the tab runs. Open Help
  and scroll to its foot: under a thin line, in small grey text, Version
  0.7.0 · build 983c1d8 · 22 Oct 2026, the release, the build's first
  seven characters and the day it was built, in the reader's own date
  format (Oct 22, 2026 in a US browser). In 中文 版本 0.7.0 · 构建 983c1d8
  · 2026年10月22日; in Français Version 0.7.0 · compilation 983c1d8 · 22
  oct. 2026. On the dev server it reads build dev. After a deploy, the
  build is the commit `/api/health` names, and an old tab's Help still
  names its own.
- **MC-3406** *(ADR-081)* The version file. `npm run build` in `client/`
  writes `dist/version.json` with `build` (the commit checked out),
  `builtAt`, `version` (as `client/package.json` says) and `apiRevision`;
  `npm run dev` answers `/version.json` with the build `dev`, and
  `/version.json?123` the same.

A page that won't load is made by hand in DevTools → Network: Offline for
a dropped connection, or Network request blocking with a pattern for one
chunk (`*inventory-page*` for Inventory's on the dev server). Each way
waits a second and tries once more before it says anything.

- **MC-3407** *(ADR-081)* Offline. Signed in, on Orders, go Offline and
  open Inventory from the rail: in its place, with the rail still there,
  Can’t reach the server, the line about the connection, in smaller grey
  text under it This page tries again by itself when your connection
  comes back., and Try again. Go back
  online (No throttling): Inventory loads by itself, in full. Reload on
  Orders, block `*inventory-page*` and `*version.json*`, and open
  Inventory: the same page; unblock both, and Try again loads Inventory.
  In 中文 无法连接服务器 and
  网络恢复后，此页面会自动重试。
- **MC-3408** *(ADR-081)* After a deploy. On Orders, deploy without
  switching tabs, so the tab has not read the file yet, and block
  Inventory's chunk. Inventory from the rail loads in full by itself (the
  Network tab shows the document again); with the chunk still blocked, it
  then says A new version is ready, A new version came out while this tab
  was open. Reload to use it; nothing is lost., with Reload, and loads
  nothing more by itself. Unblock it and Reload: Inventory.
- **MC-3409** *(ADR-081)* This build, broken. Nothing deployed, block
  Inventory's chunk alone: Something went wrong, with Reload, Go back, Go
  home and a reference, never a new version.
- **MC-3410** *(ADR-081)* Help's guide. Deploy, block `*guides*`, and open
  Help on a page whose guide this tab has not shown yet: This guide has a
  new version. Reload to read it., with Reload, and the page beside it
  stays as it is. In 中文 这份指南有新版本。请重新加载后阅读。 Offline instead,
  This guide could not be opened. Check your connection, then try again.,
  with Try again.
- **MC-3411** *(ADR-081)* Once per new version. On the dev server the
  load in full comes back on the same build, as a tab does while Render's
  edge still serves the old `index.html`. Deploy, open Inventory: it loads
  in full once. Then Orders, Movements and Inventory again load nothing
  more (no new document in the Network tab), and New version stays beside
  Help, or the amber banner on the page with `apiRevision` one higher,
  each still reloading when pressed. Deploy again with another `build`:
  the next page loads in full once more.

An outdated tab is made by hand on the server: raise `API_REVISION` by one
in `server/src/common/api-revision.ts` alone and restart it, without `npm
run api`, so the client still sends the revision before. On the dev
server the version file names `dev`, the tab's own build, so the new
version is still on its way, as when the API deploys first; an override
of `/version.json` with another `build` stands for it being out. Put the
revision back afterwards: `git status` shows nothing changed.

- **MC-3412** *(ADR-081)* Outdated, the new version on its way. Signed in
  on a purchase order, then raise the revision. In Receive, fill the
  fields and press Receive: under them, A new version is being installed.
  Try again in a minute; nothing was saved., with no Reload, and
  everything typed stays. In 中文 新版本正在安装。请一分钟后再试；没有保存任何内容。
  Close it and open Items from the rail: in its place, with the rail
  still there, A new version is being installed, This page tries again by
  itself in a minute., and no button; the Network tab shows Items read
  again each minute, and `version.json` every 30 seconds. Switch to another
  tab for a few minutes and back: nothing was asked meanwhile, and
  Items and `version.json` are read again at once. Orders → New
  order says the same in the form's place, never Could not load partners
  and items. In a private window, Sign in says A new version is being
  installed. Try again in a minute; nothing was saved.; so do Forgot your
  password there, and a photo added on a product, in its row. Nothing signs
  out, and no page says Could not reach the server. The bell asks
  `unread-count` once more, is refused, and then asks nothing; put the
  revision back and reload, and it asks again each minute. Open the bell:
  it asks for the list once, and says A new version is being installed.
  Try again in a minute; nothing was saved., with no button, never
  Nothing yet. Signed in
  without Keep me signed in, typing on a page asks `auth/me` nothing more
  either.
- **MC-3413** *(ADR-081)* Then the new version is out. Still outdated, add
  the override of `/version.json`: within 30 seconds Items becomes A
  new version is ready, A new version came out while this tab was open.
  Reload to use it; nothing is lost., with Reload, under the amber banner.
  Open Receive again and press Receive: the amber line tops the dialog,
  and the refusal reads This tab is running an older version of the app,
  so nothing was saved. Copy anything you typed, then reload., with Reload
  beside it; what was typed stays. A dialog already showing the 503's
  words gains the same, and its Reload, as the file is read, and so does
  the private window's Sign in, its line now This tab is running an older
  version of the app…, without pressing anything, and so does the
  photo's row. Adding another photo says the same refusal in its row.
  The bell's menu, opened, says the same refusal, with Reload.
- **MC-3414** *(ADR-081)* Opening an outdated tab. Outdated, with no
  override, reload the page: no app, and on its own A new version is being
  installed, which tries again by itself in a minute; with the override,
  A new version is ready, with Reload. Never Can’t reach the server.
- **MC-3415** *(ADR-081)* Sign-out still works. Outdated, switch to
  another tab and back, which reads the session: the page stays as it
  was. Sign out from the account menu: the sign-in page, and the session
  ended (its row gone from another device's Sessions); the Network tab
  goes on reading `version.json` every 30 seconds there, since the tab is
  still outdated. The same for Not you? Sign out on an invitation's link
  opened signed in.
- **MC-3416** *(ADR-081)* The API not yet deployed. Revision put back, set
  `API_REVISION` in `client/src/api/revision.gen.ts` to one higher instead,
  which the dev server picks up: a save in a dialog says A new version is
  being installed. Try again in a minute; nothing was saved., with no
  Reload and nothing amber; a page opened says it is being installed and
  tries again by itself. Put it back: within a minute the page loads by
  itself.
- **MC-3417** *(ADR-081)* A record that won't load, offline. Open an order,
  then go back to Orders, go Offline (DevTools → Network) and open another
  order: Can’t reach the server, the line about the connection, This page
  tries again by itself when your connection comes back., and Try again.
  Back online, the order loads by itself, without a load in full (no new
  document in the Network tab), as a page that won't load does (MC-3407).

A language that won't load is made by hand in DevTools → Network request
blocking with `*compiled/zh-Hans*`, the Chinese catalogue on the dev
server (`*assets/zh-Hans-*` in a build), which leaves Help's Chinese
guides alone. Each try waits a second and tries once more first.

- **MC-3418** *(ADR-081)* Switching. Signed in, in English, block the
  catalogue and choose 简体中文 in the account menu: the screens stay in
  English, and at the foot of the screen, in the language chosen,
  无法加载简体中文。请检查网络连接，然后重试。, with 重试 and 关闭; a minute
  later it is still there. Save something meanwhile, a partner's name:
  its confirmation shows above the message, never over it, and goes; the
  message stays. Reload: still English, and Your account's Language still
  reads what it did, since nothing was saved. Choose 简体中文 again,
  unblock, and press 重试 in the message: the app is in 中文, and a reload
  and Your account keep it. From Français the same, in Chinese. Block
  `*compiled/fr-CA*` and choose Français: Impossible de charger Français
  (Canada). Vérifiez votre connexion et réessayez., with Réessayer and
  Fermer;
  Fermer puts it away and changes nothing. On the sign-in page the same.
- **MC-3419** *(ADR-081)* At start. In 中文, signed in, block the
  catalogue and reload: the app in English rather than a blank page, an
  amber banner topping the page, in Chinese,
  无法加载简体中文，应用暂时以英文显示。, with 重试 and no close, and no message
  at the foot of the screen. A screen reader reads the banner in Chinese.
  Signed out, the same banner under the language and text size. Press 重试
  still blocked: 正在重新加载简体中文… for a second or two, 重试 greyed, then
  the banner as it was, a screen reader saying each. Unblock and 重试: the app in 中文, the banner gone.
  Blocked and reloaded again, Your
  account's Language reads 简体中文; choosing English there puts the banner
  away, and the next reload starts in English.
- **MC-3420** *(ADR-081)* After a deploy. In English, deploy without
  switching tabs, block the catalogue and choose 简体中文: the page loads in
  full by itself (a new document in the Network tab), still in English,
  since nothing was saved. Choose 简体中文 again within a minute, still
  blocked: at the foot of the screen
  无法加载简体中文：您打开此标签页期间有新版本发布。重新加载即可使用该语言，内容不会丢失。,
  with 重新加载 and 关闭, never
  the connection's words, and nothing loads by itself; 重新加载 loads the
  page.

The status tones are looked at in both colour modes, chosen in the account
menu's Colour mode.

- **MC-3421** *(ADR-081)* The status pages' discs and Home's empty line.
  An unknown address (`/no-such-page`): the search icon dark blue on a
  pale blue disc. MC-3409's Something went wrong: the warning sign dark
  red on a pale red disc. MC-3407's Can’t reach the server: the cloud dark
  grey on a pale grey disc. In dark mode each the other way round, a light
  icon on a dark tint, and each icon stands clear of its disc; each
  title is the page title's 25 px, as Home with no organization's greeting
  is, not 34. Then, in an
  organization of your own (registered locally, `REGISTRATION=open`) with
  Getting started dismissed, Home says Nothing needs you today. beside a
  green tick, and every tile is quiet, grey on the page's grey, its words
  such as No runs in production as easy to read as the words around them,
  in light and in dark. With something late, the panel of what is late is
  dark red on pale red, and in dark mode light red on a dark tint, its
  buttons as easy to read.

A reference (a document's number, a code, a lot code) is kept whole where
words sit beside it; one alone, or first in its line, needs nothing.

- **MC-3422** *(ADR-081)* References kept whole. At 390 px, then at 320
  px with Larger text, in English and in 中文: on SO-DEMO-1's order, the
  line under its number moves their reference's SO-DEMO-1 to the next
  line whole when it must, never inside it (no SO- at a line's end with
  DEMO-1 below). Copy SO-DEMO-1 from the order and paste it into the
  lookup: it finds the order. A refusal the same: edit Harbour
  Health, give it the code COOP-BSL and Save: Code COOP-BSL is already
  used by another partner, wrapping between words, never inside COOP-BSL;
  Cancel, and its code is still HARBOUR. Inventory → a row's Ship out, for
  more than can be taken while some is held for an order, the same: never
  inside the code or the order's number.

Home's tiles sit two across on a phone and three from a page 600 px wide,
a window of about 648, never more (ADR-091), as few rows as that takes,
shared evenly across them.

- **MC-3423** *(ADR-081; ADR-091)* Home's tiles in even rows. As the
  Owner, at 1440 px, at 1366 px with Help open beside the page and at
  768 px: three across, every tile as wide as the others; at 390 px and
  on the Duo closed (466 px), two across. As Daniel Okafor, an Admin, who
  has no Waiting for a cost, the same: never four or more across. Then
  Larger text (account menu → Text size): at 1440 px still three across;
  at 390 px a tile no longer fits twice across, and each has the row to
  itself. At no width does the page scroll sideways (MC-R39).

A real deploy is a push to `main` that passes CI, with Render's settings
as [`docs/runbooks/render.md`, "Deploys"](runbooks/render.md#deploys-adr-081), has them.

- **MC-3424** *(ADR-081)* A tab kept open across a real deploy. Before the
  push, sign in on the live app and leave one tab on Orders and one in a
  purchase order's Receive with a quantity typed. Actions → Deploy, for
  that commit, deploys the API, waits until The API names it, and only
  then deploys the static site; Check the live site ends naming that
  commit, the database up and `/favicon.svg` as `image/svg+xml`, and
  `/api/health`'s `commit` and `/version.json`'s `build` name the same
  commit. Back in the tabs, Receive saves and Orders still works. A tab
  opened before ADR-081 went live stops there: its build has no version
  check and sends no revision, which the API serves as today. From the
  next deploy on, coming back to the Orders tab shows New version beside
  Help (MC-3401), Inventory from the rail loads in full, and Help's foot
  names the commit `/api/health` names (MC-3405). A deploy that raises the
  API revision, as ADR-099's lent records do from 8 to 9, the top
  bar's search, Recently opened and Movements' document gaining a kind:
  leave a third tab on Home with Recently opened showing before the
  push. Back in it once the static site is out, the amber banner asks
  it to reload (MC-3404); Reload, once: Home, its Recently opened, and
  the top bar's search finding a lent record by its number, and no
  banner, and switching away and back asks nothing more.
- **MC-3425** *(ADR-081)* Deploy by hand. Once merged, since GitHub offers
  Run workflow only for a workflow on the default branch: Actions → Deploy
  → Run workflow, on `main`. Its first step names the commit already live
  and the CI run that passed it; the API deploys, the wait ends at once,
  saying The API names that commit, and the static site deploys. Check
  the live site passes at its first look, the commit being live already.
  `/api/health`'s `commit` and `/version.json`'s `build` still name it.
  The run shows the `production` environment. Run workflow again, Use
  workflow from: any other branch: the job is skipped and nothing
  deploys. Once `render.md`'s step 6 is done, GitHub → Settings →
  Environments → `production` lists `main` alone under Deployment
  branches, and holds both hooks; the first run by hand passes as above.

## 35. The product's name and icon

The name is a setting, `VITE_APP_NAME=Panivo`: in the repository's `.env`
locally (restart `npm run dev` after changing it), and in the static
site's environment on Render, read when it builds. ADR-082's three beside
it, `VITE_APP_NAME_ZH_HANS=品桥`, `VITE_COPYRIGHT_HOLDER` and
`VITE_SITE_URL`, are read the same way (`.env.example`). The icon's masters are
in `docs/brand/`, and `scripts/brand-assets.mjs` makes the files browsers
load from them. Browsers keep an icon long after it changes, so check in a
private window.

- **MC-3501** The icon. On a computer, open the app in Chrome, Edge,
  Firefox and Safari: the tab shows the P on a small rounded navy plate, a
  white stem and a purple bowl, sharp at the tab's size. It never switches:
  with a light tab strip and a dark one (the browser's theme), and the
  system in light mode and in dark, reload each time; the plate is the
  same, and clear on every strip, a light Chrome theme with the system
  dark included. On Windows in dark mode, pin the app to the taskbar: the
  plate, not a navy P on the dark bar. Bookmark the page: the bookmark
  shows the same plate. On an iPhone, from Inventory, Safari → Share → Add
  to Home Screen: the P on navy filling the iPhone's rounded square, not a
  picture of the page, and the name it offers is Panivo, not Inventory ·
  Panivo. On Android, from Inventory, Chrome → ⋮ → Add to home screen: the
  P on navy filling the shape the phone cuts, the P whole and well inside
  it, named Panivo, not a letter Chrome made up. Opened from either home
  screen, the app still shows the browser's bar and its back button.
- **MC-3502** The name in the tab. The sign-in page's tab reads Panivo,
  and so does Home's. Inventory's reads Inventory · Panivo, and every other
  page in the rail ends the same way, Settings → Organization too; an order,
  SO-DEMO-1 · Orders. From Inventory, go Home: its tab is Panivo again.
  Bookmark Inventory: the bookmark says Inventory · Panivo. With
  `VITE_APP_NAME_ZH_HANS=品桥` in `.env` and `npm run dev` restarted, in
  中文 the page's name is Chinese and every tab ends 品桥: 库存 · 品桥, Home
  and the sign-in page 品桥 alone, and an order SO-DEMO-1 · 订单. On the
  sign-in page, switch between English and 中文: the tab turns Panivo and
  品桥 with the page. Reload in 中文: for a moment while it loads the tab
  may read Panivo, index.html's one name, then 品桥. Empty
  `VITE_APP_NAME_ZH_HANS` and restart: in 中文 every tab ends Panivo, as
  in English. Empty `VITE_APP_NAME` too and restart: every tab ends
  web-app-foundation, none Foundation.
- **MC-3503** The product's emails. In the repository's `.env`, set
  `MAIL_FROM="Panivo <no-reply@localhost>"`, as `.env.example` has it.
  Start `npm run dev` in `client/`, which serves the mark, then restart
  the API: it asks for the mark as it starts, and its log says The mail
  mark answers. With Mailpit open, ask for a reset on Forgot your
  password: the email opens with the P on its small navy plate and
  Panivo in bold beside it, a thin line under both, then the subject,
  Reset your password, as its heading, larger, then Hi and the name; the
  rest is section 37's layout (MC-3701). In Mailpit's Text tab, Panivo is
  the first line, with a blank line under it, then Hi and the name: no
  heading. The same header and heading open the confirm-your-email email
  (MC-101), the new sign-in email (sign in from a private window), the
  deletion emails (MC-2302, MC-2402) and the operator's (MC-3107), each
  under its own subject. An invitation (MC-3001) has none: it still opens
  with Join and the organization's name, and names Panivo only in its last
  line. Stop the client and restart the API: the log says the mark does
  not answer, and the next reset email opens with Panivo alone, no image
  and no empty box beside it, the heading under it as before. Start the
  client again: within ten minutes the log says the mark answers, and the
  next email shows it. Mail apps, light and dark, images on and off:
  MC-3705 and MC-3706.
- **MC-3504** A link pasted into a chat. On the live site, once Render
  has `VITE_SITE_URL` (`render.md`), paste the site's address into a chat
  that shows previews (Slack, Teams, Discord, iMessage; WeChat makes its
  own): a card reads Panivo and Inventory, orders, production and
  invoices., with the picture of the P on navy beside Panivo and 品桥,
  sharp, the names not boxes or a fallback font. Paste an invitation link:
  the same card, never the organization's name. Locally, with
  `VITE_SITE_URL` empty, View Source on any page shows og:title and no
  og:image.
- **MC-3505** A phone's bar in each mode. On an Android phone in Chrome
  (or an iPhone's Safari, where it tints its bar): with the phone in light
  mode, the bar above the sign-in page is the page's pale grey, not white;
  in dark mode, the page's near-black, not white over a dark page. Sign
  in, and in the account menu choose Dark with the phone light: the bar
  turns dark with the page, and stays dark on a reload, from its first
  moment. Light with the phone dark: the bar light. System: it follows
  the phone again.
- **MC-3506** The loading mark, in Dark, on a slow connection. In Chrome
  on a computer with the system light, choose Dark in the account menu,
  then sign out. DevTools → Network: Disable cache, Slow 4G; reload: the
  page is dark from the first moment, never a white flash; after a moment
  the P appears in the middle, a white stem and a lighter purple bowl,
  still, not spinning or fading, and a moment later a thin purple bar
  under it, a short stripe sliding left to right along it, with no
  words. The P never shifts as the bar comes. They stay, with no spinner
  beside or after them, until the sign-in page takes their place, still
  dark. With VoiceOver on, the mark reads Panivo, image, and the bar is
  not read. In 中文 too they stay while 中文's words load, then the page.
  In Safari the same, and as the page comes, none of its text is ever
  black on the dark page, not even for a moment.
  Sign in and reload, still on Slow 4G: the mark covers the whole window
  until Home has drawn, and the rail and Home appear together, never the
  rail beside an empty page or a grey block. Choose Light with the system
  dark: the same, light, the bar purple on a pale track. Turn on Reduce
  motion (macOS: System Settings → Accessibility → Display) and reload:
  the bar shows with its stripe standing still in the middle. Stop the API
  and reload: Can’t reach the server, as a page whose connection dropped
  says it, with Try again, and no mark or bar left over it; start the API
  and press Try again: the sign-in page. With VoiceOver on while the mark
  is up, it reads Panivo and nothing of the page under it. DevTools → Network, right-click the app's own script
  (`main.tsx` locally, `index-….js` under `/assets/` on the live site) →
  Block request URL, and reload: the mark and bar give way to one line,
  The app could not load. Check the connection, then reload., with Reload
  under it, focused, in the system's font, and VoiceOver reads the line;
  in 中文, 应用未能加载。请检查网络连接，然后重新加载。 with 重新加载.
  Unblock it and press Reload: the page. Turn throttling off and reload: the page's colour,
  then the page, the mark seldom and the bar more seldom still. On the
  live site, after the API has slept (15 minutes with no visit), the first
  visit shows the mark and its sliding bar for up to a minute, never
  still as if frozen, with no spinner, then the page.
- **MC-3507** The pages before sign-in. With `VITE_COPYRIGHT_HOLDER` set
  in `.env` and `npm run dev` restarted, open Sign in, Create an account
  (where registration is open), Forgot your password, a reset link, a
  confirm-email link while signed out, and a page that does not exist,
  signed out. Each has the P and Panivo above it, centred, Panivo bold
  text that a double-click selects, and © 2026 and the holder at the foot,
  in small grey text; every sentence is as before. Stop the API and
  reload: Can’t reach the server with Try again, the same name above and
  line below. It and the page that does not exist have the language and
  text size at the top, as Sign in has: choose 中文 there and the page,
  its name and the tab change to it. In Dark (the account menu, then sign out) the P is the
  white stem and lighter bowl, clear on the dark page. VoiceOver reads
  Panivo once, with no image before it, and the footer as the page's
  footer. Empty `VITE_COPYRIGHT_HOLDER` and restart: no line, and no empty
  space where it was. At 125% text the P grows with the name.
- **MC-3508** The same in 中文, on a phone. With `VITE_APP_NAME_ZH_HANS=品桥`
  in `.env` and restarted, open Sign in on a phone (or DevTools at 390 px)
  and choose 简体中文: 品桥 above the form, the © line at the foot still
  in its holder's words; switch to English and back: Panivo, then 品桥.
  Empty the setting: in 中文 the name above is Panivo.
- **MC-3509** The invitation page's footer. Open an invitation link signed
  out (MC-3001): the organization's logo or name and Join … head it as
  before, with no Panivo above; at the foot, a small P, Panivo and the ©
  line, in grey. The same footer on an ended link, a malformed one, an
  organization invitation and Already in this organization. While the
  link is read, only the spinner, with no name or footer.
- **MC-3510** The rail's top. On a computer at 1200 px or wider: the
  organization's logo at the top of the rail, on a white plate on the
  dark rail, or its name in white where it has none, with « beside it on
  one row; the top bar holds search, Help, the bell and you, with no logo.
  From any page, click the logo or the name: Home, as the top bar's was.
  Tab from the skip link: the logo or name first, then «, each on its own,
  each ring white on the dark rail.
  Narrow the window below 1200 px: the logo or name is back in the top
  bar, and the menu drawer opens as before; Tab in it, and its Close takes
  the same white ring. Press «: the rail folds to one
  44 px plate at its top. With neither logo, the organization's initials on its
  accent, white on it in Light and dark on the lighter accent in Dark:
  WIDE Naturals Inc. reads WN, and 清禾药业有限公司 reads 清禾, in the
  same type as the links under it; at Larger text the plate grows with
  them, and they still fit it. With a
  square main logo and no square logo (Settings → Organization →
  Branding), the logo on a white plate; with a wide wordmark, the
  initials. Reload folded, DevTools'
  Network on Slow 4G: while the logo loads the plate shows » alone, never
  initials that then give way to the logo. Hover the plate, or Tab to
  it: » takes its place and a tooltip says Expand navigation; VoiceOver
  reads WN, Expand navigation (WIDE Naturals Inc.), or with a logo
  Expand navigation and the name. Click or tap it: the rail opens.
- **MC-3511** The rail's foot. At the bottom of the rail, pinned: a
  line, then Powered by, the P and Panivo, small, Panivo brighter than the
  words. At 1440 × 900, a MacBook's window, every link is above the line,
  Licences in Records among them, Price lists the last, with nothing
  fading into it; so too under the
  build's own name, web-app-foundation, where VITE_APP_NAME is not set,
  which takes the foot to two lines. At 1280 × 800 the
  foot is in view without scrolling, open and folded, and the links run on
  under it, the last in view fading into the rail just above the line;
  scroll the rail to its end and the fade goes. Make the window shorter,
  to about 500 px: the links scroll on their own above the line, fading
  into it, and the foot stays put. On the dark rail the P
  is white-stemmed in Light and Dark alike; choose the light rail
  (Branding): in Light the navy P, in Dark the white one, clear on each.
  Folded: the P alone; hover it, or Tab to it, and a tooltip says Powered
  by Panivo, which VoiceOver reads. Below 1200 px, the menu drawer ends
  the same way, its foot pinned too: on a phone it is in view as the
  drawer opens, with the links scrolling above it. Hold the phone
  sideways (or DevTools at 844 × 340): the drawer scrolls as one, Home at
  its top and the foot after the last link, with no fade. In Français, Propulsé par; in 中文 with its setting, 由, the
  P, then 品桥提供支持 with no gap after 品桥, on one line (#486); with
  no Chinese name set, 由, the P, Panivo and 提供支持, a gap each side
  of Panivo.
- **MC-3512** Help's foot. Open Help and scroll to its end: Panivo ·
  Version 0.7.0 · build … · the day, and under it the © line, small and
  grey. In 中文 with its setting, 品桥 · 版本 … ; with no holder set, the
  version line alone.

## 36. The organization's square logo

ADR-060, amended: a small square logo of the organization's own, beside
its main logo on Branding, for the folded rail's plate and, with no main
logo, beside the name. The demo organization has one, a white leaf on an
indigo circle, and no main logo. For the uploads, make these in any
editor: PNGs of 512 × 512, 500 × 400, 600 × 400 and 100 × 100, an SVG
drawn at 16 × 16 (`width="16" height="16"`) and a wide one at 60 × 40.
Each check holds in English and 中文, in Light and Dark, and on the dark
and the light rail (Branding → Sidebar); MC-3609 walks them.

- **MC-3601** The two rows. As the demo Owner on a computer, Settings →
  Organization → Branding: Logo on the left and Square logo on the right,
  Optional in grey beside its heading, a thin line between them. Each row
  in the same order: its heading, its line, the logo on a white square
  (the square logo's 56 px), Upload or Replace and Remove, then its hint.
  The Logo's line reads Wide or square, at the top of the sidebar.
  Narrow the window below 900 px, or open it on a phone: Square logo
  follows Logo, a line above it, nothing cut off. With VoiceOver, moving
  into each row names it Logo or Square logo, so each Replace says which
  logo it acts on; after the Square logo row it goes on to Colour,
  passing over How it looks in the sidebar and its picture, which the
  square logo's line already says in words.
- **MC-3602** The line under the square logo. With the demo's square
  logo, one sentence: For small spaces, such as the folded sidebar. Press
  Remove: a second line under it, Without one, the initials … show there,
  the initials on a small chip, white on the organization's colour, the
  same letters the folded plate shows; VoiceOver reads them in the
  sentence. Upload the 512 × 512 PNG as the Logo, still with no square
  logo: the second line becomes Your logo is about square, so it already
  shows there; upload one only for a different mark. Replace the Logo with
  the 600 × 400 one: the initials line again. Put the 512 × 512 back, with
  no square logo, Save, and reload with DevTools' Network on Slow 4G:
  while the main logo loads, the first sentence alone, then the
  about-square line, never the initials first. In 中文, 未设置时，那里会显示首字母缩写 …
  and 您的标志接近正方形…, each on a line of its own under
  用于小空间，例如折叠的侧栏。, with no space where the sentences meet.
- **MC-3603** Uploading, heard. VoiceOver on, DevTools' Network on Slow
  4G. Under Square logo, press Upload a square logo, or Replace, and
  choose the 512 × 512 PNG: the button greys, a small spinner and
  Uploading… stand beside it, and
  VoiceOver says Uploading… with focus where it was; Save branding is
  greyed until it is done. Then the new logo in its white square, and
  beside Replace, Uploaded. Press Save branding to use it., which
  VoiceOver says too; Remove, Save branding or a refusal takes it away.
  Under Logo, the same: Uploading… beside its button, heard, then
  Uploaded…. Start one in each row: Save waits for both. In 中文, 正在上传…
  and 已上传。点击“保存品牌设置”后生效。. Reload before saving: the logos
  saved before are back; nothing changes until Save branding.
- **MC-3604** Refusals. Under Square logo, upload each in turn. Refused in
  red in the Square logo row, the Logo row untouched and the square logo
  shown before still there: the 600 × 400 PNG and the wide SVG, A square
  logo must be about square, at most 5 : 4 either way. Use a wide image
  as the main logo.; the 100 × 100 PNG, A square logo must be at least
  128 pixels on each side. Kept: the 500 × 400 PNG, and the same turned
  to 400 × 500, 5 : 4 either way; and the SVG drawn at 16 × 16, since an
  SVG of any size is drawn afresh at each size, sharp on the plate and
  beside the name after Save. Upload again after a refusal: the refusal
  goes. In 中文, 方形标志应接近正方形，最长边与最短边的比例不得超过 5:4。宽幅图片请用作主标志。
  and 方形标志每边至少需要 128 像素。 On a phone, in each language, 5 : 4
  stays on one line, in the refusal and in Help's line for it, however
  the sentence wraps.
- **MC-3605** The folded plate. With a square logo saved, at 1200 px or
  wider, press «: the plate shows the square logo on white at once,
  reloaded on Slow 4G too, with no » first. Hover it, or Tab to it: »
  takes its place; VoiceOver reads Expand navigation (Demo …). Remove the
  square logo, put the 512 × 512 PNG as the Logo and Save: the main logo
  on the plate, after » alone while it loads (MC-3510). Replace the Logo
  with the 600 × 400: the initials. Neither logo: the initials. With a
  square logo again, at Larger text (the avatar menu's Text size) the
  plate grows and its image with it, filling as much of it as at
  Standard; a square main logo grows with it too. DevTools → Network,
  cache disabled, reload folded: the plate's file ends `?size=thumb` and
  is 128 × 128 (its Preview), and on Branding the row's thumbnail and the
  preview ask for that same file, so the page fetches it once.
- **MC-3606** Beside the name. With a square logo and no main logo, as the
  demo has them: at the rail's top the square logo on a small white
  plate, then the name in white, then «. Choose the light rail on
  Branding and Save: in Light the square logo stands on the rail with no
  plate, in Dark on its white plate. Narrow the window below 1200 px: the
  top bar has it beside the name, on a white plate in Dark only; open the
  menu: the drawer's header has it beside the name, as the rail does.
  VoiceOver reads each as a link named for the organization alone, the
  image not read. Upload a main logo and Save: the main logo alone in all
  three, no square logo beside it.
- **MC-3607** The tight bar. With a square logo, on a phone at 320 px wide
  (or DevTools) at Larger text: the bar shows the square logo alone where
  the name was, on a white plate in Dark, and VoiceOver reads the
  organization's name; nothing scrolls sideways, and its link is a full
  44 px (DevTools' box model). With a main logo too, still the square
  logo. Remove the square logo and Save: the main logo alone, or with
  none the initials, as MC-3204. At Standard text, or at 390 px: with no
  main logo, the square logo beside the name again.
- **MC-3608** Remove and Save. With a square logo saved, press Remove:
  its logo, Replace and Remove give way to Upload a square logo, the line
  gains its second sentence, and the preview's plates change at once;
  the rail waits for Save. From the keyboard, Tab to Remove and press
  Enter: focus is on Upload a square logo, ringed, and VoiceOver reads
  it; never back at the page's top. The same under Logo, onto Upload a
  logo. Save branding: Branding saved, and with no
  reload the rail's top and the folded plate drop the square logo, as
  MC-3605 and MC-3606 order them. History, at the Organization page's
  top, has the change as Square logo, in words, never an id. Upload one
  again and Save: the rail shows it at once.
- **MC-3609** Both languages, both modes, both rails. Walk MC-3601 to
  MC-3608 again in 中文 and in Dark, each on the dark and the light rail:
  in 中文 the headings read 标志 and 方形标志 with 可选, the button
  上传方形标志, the hint 一张接近正方形的图片，每边至少 128 像素，…, and none
  cut short.
  The preview's two tiles each show the rail open and folded as the rail
  draws them after Save, side by side on a computer and stacked on a
  phone; the chip's initials clear on the organization's colour in both
  modes.
- **MC-3610** Help's Branding. On Settings → Organization, press Help: the
  Organization guide has Branding between Licences at release and Sign
  out after inactivity, in three steps: Logo and Upload a logo, Square
  logo and Upload a square logo, then Colour, Sidebar and Save branding,
  each bold word as the tab says it. Under If something is refused, a
  line: A square logo must be about square, at most 5 : 4 either way, and
  at least 128 pixels on each side. Use a wide image as the main logo. In
  中文, 品牌, with 标志, 方形标志 and 保存品牌设置 in bold, and the line
  方形标志必须接近正方形，长宽比不超过 5 : 4，且每边至少需要 128 像素。较宽的图片请用作主标志。
- **MC-3611** *(ADR-054's amendment for #531, R8)* Help's Documents. On
  Settings → Organization → Documents, press Help: the Organization guide
  has Documents between Money and Numbering, in five steps: Item names
  with Items are named in (Not set until chosen, then changed but never
  cleared), Names documents require (the items' language ticked and Met
  by each item's own name, a line when a language is ticked and none is
  chosen), Save item names, Document languages with Documents print in,
  Then also in and Save document languages, and Logo on documents with
  Save logo on documents and the line to add one on Branding; then a
  paragraph on the confirmation: the copies removed, a name that differs
  chosen on its row or by a column's heading, Only those left, and that
  it cannot be undone. Each bold word is on the screen under that name.
  Under If something is refused, three lines: Choose one to keep, a name
  that changed while the confirmation was open, and at most 500 names at
  once, with Edit names. The foot's Items link opens Items' Variants,
  images and names. In Français the section is Documents, with Noms
  d'articles, Les articles sont nommés en and Non défini; in 中文, 单据,
  with 物品名称, 物品名称的语言 and 未设置.

## 37. The emails (ADR-083)

One layout for every email, from blocks (`server/src/shared/mail/`). The
product's emails open with the header (MC-3503) and their subject as a
heading; the invitation with Join and the organization's name, and no
header. Confirm your email address, Reset your password and Accept the
invitation are buttons, with the address to copy last, in small print.
No word changes, and each email's text part is as it was, character for
character (`mail-samples.spec.ts` holds every one). With Mailpit open and
`npm run dev` running in `client/`, which serves the mark,
`npm run mail:preview -- --send` in `server/` puts every email into
Mailpit at once, in each language it is sent in, to
`mei.lin@example.com`; the checks in Mailpit start there. On the live
site, a handful of emails, not all of them: Resend's free plan sends 100
a day.

- **MC-3701** Each product email in Mailpit, in English: the header, the
  subject as its heading, Hi Mei Lin, then the email's sentences. Confirm
  your email address and Reset your password each have one purple button,
  white words on it, under Hi, then the sentence on when the link expires,
  and last, in smaller grey type, If the button doesn't open, copy this
  address into your browser: and the address, underlined in purple, a
  link to the page the button opens. No other product email has a
  button; the invitation's is MC-3710. The security emails keep their two
  links inside If it was not, …, underlined in purple; their When,
  Browser and IP address in two columns, the labels grey; and We will
  never ask for your password by email. last, in grey. A deletion email
  ends with the app's address, written out as its link. The operator's,
  Northside Naturals was set up, has no Hi. In 中文 and Français the
  same, in their words, the Chinese in the system's Chinese font, never
  boxes.
- **MC-3702** The preview line. In Mailpit's list, under each subject, the
  email's first paragraph after Hi, whole: You asked for your account to
  be deleted. It will be deleted after November 25, 2026, … for the
  account's deletion, Your account was signed in to from a browser it has
  not used before. for a new sign-in, the button's words for confirm and
  reset, and the operator's first paragraph; nothing after it. Never
  Panivo Hi Mei Lin,.
- **MC-3703** Mailpit's HTML Check. On the reset email's HTML Check tab,
  about 92 % supported. The rows only partly supported are the extras an
  email does without, each with an inline style that holds where it is
  dropped: `@media` (a phone's button and a dark mail app's colours),
  `<style>`, `word-break`, `border-radius`, `<body>`. A new row, or the
  score under 90 %, is a change to look at.
- **MC-3704** On a phone. In Mailpit's HTML tab at its phone size, or
  `tmp/mail-preview/` in a browser 375 px wide: the column fills the
  width, 16 px in from each side; the button the column's full width; the
  address in the last line, a link, breaking within the column, nothing
  scrolling sideways. Wider than 600 px, the column stops growing,
  centred, and the button keeps its own width.
- **MC-3705** Apple Mail, light and dark. First in Mailpit, with the
  Mac's system in Dark: in every email, the invitation's too, every line
  readable, the page near-black and the words light, never white on
  white; the invitation's heading, its lead, the role line and the note
  included. From the live site, ask for a reset for your own address, and
  sign in from a new browser for a security email. In Apple Mail on a Mac
  with the system in Dark, and on an iPhone in dark mode: the page
  near-black and the words light, the app's own dark colours; the plate
  clear on the dark background and Panivo light, not navy; the button
  light purple with dark words; the security email's two
  links, and the address under the reset email's button, light purple;
  the small print a lighter grey, readable; the line under the header
  dark grey, not glaring. In light mode, purple and grey on white. With
  remote images blocked (Mail's Privacy settings, or Load Remote Images
  off on the iPhone): no mark, or an empty box where it was, and Panivo
  still heads the email.
- **MC-3706** Gmail and Outlook.com. The same two emails to a Gmail
  address and an Outlook.com one: in Gmail on the web, Gmail's phone app
  and Outlook.com, the header, heading, button and address line in that
  order, at the column's width, and the inbox's preview line as MC-3702.
  In Gmail's phone app, the reset's address wraps inside the column, at
  any character or after a /, ? or =, nothing scrolling sideways; copied,
  it is the address whole. In each one's dark mode, every line readable,
  the button and the links too, as in Mailpit with the system in Dark
  (MC-3705; Gmail's app turns colours its own way: look at what it does).
  Images off: Panivo still heads the email.
- **MC-3707** VoiceOver in Gmail on the web. In Safari, open one email:
  moving into it, VoiceOver names it an email, by its subject, and reads
  it as one, not run into Gmail's page around it; inside it, the rotor's
  Headings has its subject first; the mark is passed over in silence.
- **MC-3708** The Text tab. In Mailpit's Text tab, each product email as
  before the layout: Panivo, a blank line, Hi and the name; Confirm your
  email address: with its colon and the address on the line under it; no
  heading, no If the button doesn't open line, and no preview line.
- **MC-3709** QQ Mail. Where a QQ Mail address is to hand, with the
  account's language 中文 on the live site, ask for a reset to it and open
  it in QQ Mail's web view: the header, heading, button and address line
  in order, the Chinese in the system's Chinese font, the button
  readable, the address wrapping inside the column as in MC-3706.
- **MC-3710** The invitation. In Mailpit, the invitation to Northside
  Naturals, in English: no header, and no Panivo above it; Join Northside
  Naturals as its heading; Chen Jie (`chen.jie@example.com`) invited you
  to join as an Admin., then what an Admin does; the note in a thin grey box,
  From Chen Jie in bold over its two lines; the purple button, Accept the
  invitation; the sentence on when the link works until, then Not
  expecting this? …; in smaller grey type, If the button doesn't open,
  copy this address into your browser: and the address, underlined in
  purple, a link to the invitation page; and last, under a thin line, Sent
  for Northside Naturals by Panivo., small and grey. In Mailpit's list, its
  preview line is Chen Jie's sentence, nothing after it. In 中文 the same,
  加入 Northside Naturals, the box headed 来自 Chen Jie 的留言, the button
  接受邀请. On a phone, as MC-3704: the button the column's width, the box
  within the column, the address breaking inside it. In the Text tab, as
  before: Join Northside Naturals first, Accept the invitation with the
  address on the line under it and no colon, and no If the button doesn't
  open line.
- **MC-3711** A reply reaches the inviter. In Mailpit, MC-3001's
  invitation names the demo Owner's address as its Reply-To, and so does a
  Resend of it from Invited; MC-3017's, resent once Sarah Chen has left,
  names none. On the live site, invite an address of your own that is not
  your account's, open the invitation in its mail app and Reply: the reply
  is addressed to your account's address, never `no-reply@`, and arrives
  there. Revoke the invitation on Invited afterwards.

## 38. Names in the reader's language (ADR-056, amended)

An item is named on every screen as the lookup names it: the product's
and the variant's name in the screen's language where it has one, else
the base name. The demo's Focus 60ct is 专注胶囊 60 粒 in Chinese and
Focus, 60 capsules in French. Documents, CSV exports, the audit log and
refusals keep the base name.

- **MC-3801** In 中文, Items (物品) lists 专注胶囊 60 粒 where Focus 60ct was,
  sorted among the others by its pinyin (zhuanzhu…), and the names with
  no Chinese among them by their letters, accents and case aside. In
  English it is Focus 60ct again, in the same alphabetical order. Switch
  the language while Items, the item's page or Inventory is open:
  the names change with the screen's words, without leaving it.
- **MC-3802** In 中文, open 专注胶囊 60 粒: the heading and the gallery's
  images are named 专注胶囊 60 粒, and 其他语言名称's table starts with the
  物品 row, Focus 60ct, the name documents print. Edit a variant's unit and save: in
  English the page still reads Focus 60ct and the variant keeps the name
  it had. Edit names shows Focus 60ct as the name being translated.
- **MC-3803** In 中文, Inventory names FOCUS-60CT's rows 专注胶囊 60 粒, as
  does the trace of lot FOC-2609-01. On SO-DEMO-1 the line, the shipments
  and the return name it so too; its packing slip, invoice and CSV
  exports print Focus 60ct as before.
- **MC-3804** In 中文, Receive: the item picker lists 专注胶囊 60 粒 ·
  FOCUS-60CT. So do Set price on a price list and its Item column;
  Home's Recently opened, after opening the product, names it 专注胶囊 60
  粒 too.

## 39. Items, Partners and the pickers searched on the server (ADR-056, amended)

Items, Partners, every item picker and every partner picker search as
the top bar's lookup does: a name in any language, accents, case and punctuation aside, a
Chinese name by its pinyin or by one character, the closest match first.
The list narrows a moment after typing stops.

- **MC-3901** On Items, `zzjn`, `zhuanzhu` or `zhuānzhù` lists
  专注胶囊 60 粒 in 中文, and Focus 60ct in English; so does `ＦＯＣＵＳ`,
  typed full width with a Chinese input method. `bisglycinate de magnesium`, without
  its accent, finds Magnesium bisglycinate capsules by its French name.
  镁 alone lists the magnesium capsules and their sample bag, nothing
  else. Discontinued counts only what the search found. From the top bar, `zzjn`, then Show
  all in Items: Items opens at `/items` with zzjn in its box, listing
  the same, discontinued items among them. Do it again on Items showing
  `calm`: the box and the list change to
  zzjn, Back brings calm back, and Forward zzjn. What is typed is in the
  address: reload, or open a product and come Back, and the list is
  still narrowed. With DevTools' network set to Slow 4G, type `calm`:
  the rows go, the list waits, and Calm 90ct comes; Partners does the
  same with `mingde`.
- **MC-3902** On Partners, `mdyf` or `mingde` lists 明德药房, and so does
  药 alone. `cooperative`, without its accent, finds the Coopérative des
  pharmacies indépendantes du Bas-Saint-Laurent; `pharmacie` lists
  Pharmacie Saint-Laurent before it, the name that starts with the word
  first. From the top bar, `saint laurent`, then Show all in Partners:
  Partners opens with saint laurent in its box, listing both, and so it
  does from Partners already showing `药`, which Back brings back.
- **MC-3903** In 中文, Receive: type `zzjn` in 物品, and the list says
  正在加载… until FOCUS-60CT — 专注胶囊 60 粒 comes, first; pick it, and
  Quantity names its unit. 专 alone lists it and nothing else; `zzzz`
  says 没有匹配的项目 only once the wait is over, never while it loads.
  On a draft order's Add an item, an item already on the order is not
  offered, typed or not. New order's Item names the variant too:
  MAGCAP-60 — Magnesium bisglycinate capsules (60 capsules) in English.
- **MC-3904** New order's Customer or supplier, no direction chosen
  yet: `mdyf` lists 明德药房, saying
  Loading… until it comes; `cooperative`, without its accent, finds the
  Coopérative des pharmacies indépendantes du Bas-Saint-Laurent; `zzzz`
  says No matching partners only once the wait is over. A retired
  partner is not offered, typed or not. Send a sample from an Inventory
  row: Given to finds 明德药房 by `mdyf` as well. Plan a run: Contract
  manufacturer reads We make it ourselves before anything is chosen;
  opened, it lists We make it ourselves first, then Suppliers and Other
  partners, and typing `mdyf` keeps it first, above 明德药房. Choose it back after a
  partner, and the field reads We make it ourselves again.

## 40. Rate limits (ADR-011, amended)

Every limit counts for one signed-in person, or signed out, for one
client address: on Render the address Cloudflare saw, which it sends as
`CF-Connecting-IP`. Checked on the live site after a deploy, once the web
service has `CLIENT_IP_HEADER=cf-connecting-ip`, from a terminal. Each
request that reaches the API is answered 401, since it signs nobody in,
after the limiter has counted it in `X-RateLimit-Remaining`, as #316's
probe read it. First:

```bash
site=https://web-app-foundation-client.onrender.com
api=https://web-app-foundation.onrender.com
remaining() { curl -s -o /dev/null -D - "$@" | grep -i '^x-ratelimit-remaining'; }
```

- **MC-4001** *(#316)* Two addresses, two counters. First, what
  Cloudflare saw of each path:
  `for v in -4 -6; do curl -s $v "$site/cdn-cgi/trace" | grep '^ip='; done`.
  An IPv4 address, then an IPv6 one: through the site's `/api/*`
  rewrite,
  `for v in -4 -6; do for i in 1 2 3; do remaining $v "$site/api/v1/auth/me"; done; done`.
  IPv4's three lines count down by one, and IPv6's three start again,
  never one below IPv4's last: two counters, your two addresses'. The
  same address twice, or no answer to `-6`, as on a network without
  IPv6 (an office's, on 29 October 2026, connected `curl -6` as IPv4):
  `for i in 1 2 3; do remaining -4 "$site/api/v1/auth/me"; done` on one
  network, then on another, such as a phone's hotspot, whose `ip=`
  differs, within a minute of the first run's first line; a count that
  starts again after that minute proves nothing. The second network's
  three start again. A count shared with everyone else at the same
  Cloudflare edge, as before #316, continues from one to the next.
- **MC-4002** *(#316)* A caller cannot choose its address by sending
  `CF-Connecting-IP`. On each path, the rewrite and the API's own
  address:
  `for url in "$site/api/v1/auth/me" "$api/v1/auth/me"; do curl -s -4 -H 'CF-Connecting-IP: 203.0.113.7' -D - "$url" | grep -iE '^HTTP/|^x-ratelimit-remaining|error code'; done`.
  Each path prints `HTTP/2 403` and `error code: 1000`, and no
  `X-RateLimit-Remaining` line: Cloudflare refused the request before it
  reached the API, so the header sent was never believed. An
  `X-RateLimit-Remaining` line means the request reached the API with the
  address it chose.
- **MC-4003** *(#316)* The address recorded is your own. In a private
  window, open `$site/cdn-cgi/trace`: its `ip=` line is the address
  Cloudflare saw. Sign in from that window. The new-sign-in email's IP
  address, and that window's row in Account, Your devices, are that
  address, IPv4 or IPv6 as the trace shows it. An address not yours, the
  same for every sign-in, is one of Render's proxies: the setting is
  missing. A session from before the deploy keeps the proxy's address;
  nothing is rewritten.

## 41. The error tracker (ADR-084)

The operator's checks: whether a report reaches the tracker, and what it
carries. Locally, with a development project's address as
`ERROR_TRACKER_DSN` in the root `.env` and the API restarted; on the live
site, after a deploy that changes the setting, the route or the relay.

- **MC-4101** *(ADR-084)* A test report goes through the site to the
  tracker. With `npm run start:dev` in `server/` and `npm run dev` in
  `client/`, the API's log says early on `Error tracker on: environment
  development, release <version>+dev`, with no address in it. From
  `server/`: `npm run error-tracker:test -- http://localhost:5173`. It
  prints `204 No Content` and the report's id. Within a minute, the id
  pasted in the project's Issues search opens the event, "A test report,
  sent by npm run error-tracker:test", under environment `development`,
  with no user and no IP address. With `ERROR_TRACKER_DSN` empty and the
  API restarted, the log says `Error tracker off`, the command still
  prints 204, and no new event arrives.
- **MC-4102** *(ADR-084)* A page that crashes is reported once, with the
  reference it shows. Signed in, with the browser's developer tools open
  on Network, crash a page as MC-R12 does, or, with no code changed and on
  the live site too, block its script: the tools' Command Menu
  (Cmd+Shift+P) → "Enable request blocking and throttling" → Request
  conditions → `+` → the whole address as a pattern,
  `http://localhost:5173/*orders-page*` or
  `https://web-app-foundation-client.onrender.com/*orders-page*` → Block;
  untick it afterwards. Open the page with `?search=Jane` added to its
  address: it shows Something went wrong and a reference. Network shows
  one `POST /api/errors`, answered 204, and nothing before the page first
  drew. Within a minute, `reference:<the reference>` in Sentry's Issues
  search (Issues in the side bar, not the project's overview) opens one
  event: the error, tagged `side` `browser`, release `<version>+dev`
  (live, `<version>+<commit>`, as the server's log names it), its
  language, the browser, the page's address without `?search=Jane`, the
  user by id alone and an `organization` tag holding the organization's
  id; no name, email address or IP address anywhere in it. A Geography,
  if shown, is the web service's, which relayed it.
- **MC-4103** *(ADR-084)* A refusal is not reported. Signed out, sign in
  with a wrong password: the refusal shows, Network shows no `POST
  /api/errors`, and no new event arrives.
- **MC-4104** *(ADR-084)* A dropped connection is not reported. Signed
  in, set Network to Offline, then open a page not opened yet in this
  tab: Can’t reach the server shows. Set it back online: the page loads
  by itself. Network shows no `POST /api/errors` at any point, and no new
  event arrives.
- **MC-4105** *(ADR-084)* A live report's trace is readable, and the
  site serves no source map. After a deploy of the static site with
  `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and `SENTRY_PROJECT` set, its build
  log has no line `Source maps not uploaded to Sentry`. Crash a page on
  the live site as MC-4102 does: the event's stack names the app's own
  files under `src/`, with their lines, not only `assets/index-*.js`.
  Then `curl -s <the site>/assets/<the main chunk's name>.map | head -c
  15` prints `<!doctype html>`, the `/*` rewrite's page, never a map's
  `{"version":3`.

## 42. Low stock (ADR-085)

- **MC-4201** *(ADR-085)* The bell, once each time an item falls below
  its reorder point. On a fresh demo, the server's first start tells the
  eight low items in one notice: "8 items are low on stock", the tile's Low stock (库存不足, Stock bas),
  then "MAGCAP-240, VITC-100 and 6 more. Buy or make them from
  Reorder.". As the demo Owner, on Reorder, give a bought
  item with stock a point above what it has, and restart the server (it
  checks at start, then hourly): the bell gets one notice, "… is low
  on stock" with the item's code, then its name and "Buy it from
  Reorder.", with no quantity anywhere.
  Restart again: no second notice. Give two more items points above what
  they have, one of them made, and restart: one notice, "2 items fell
  below their reorder point", naming both codes, then "Buy or make them
  from Reorder.". Daniel Okafor (Admin) has the same; Tom Becker
  (Warehouse) and Chloé Tremblay (Viewer), neither. Receive enough of the
  first item to pass its point and restart: nothing. Confirm a sale that
  needs it back below, and restart: told again. With the Owner's account
  in 中文, a notice reads naturally, the item under its Chinese name
  where it has one.
- **MC-4202** *(ADR-085; ADR-093, R7)* The list. As the demo Owner,
  Inventory → Reorder: the address gains `?tab=reorder`, the switch reads
  All · 11 codes, Low stock · 8 codes and Out · 2 codes (108a), and "Buy or make what is short. Tick
  several to buy them on one purchase order." sits above the list, with
  Learn more. The list opens with the most to order first, Suggested
  order's arrow solid, Status's faint up-and-down arrow at rest; Status puts the low first instead,
  `?sort=low&order=asc`: MAGCAP-240 and VITC-100 at the top, every low
  row before every other, and the rest by code. Each row names its item first, in
  bold, a link to its page, with its cover or its type's icon, and under
  it in grey its code and how it is got: "Bought · in multiples of 48"
  for D3-1000-120, "Made · makes what is short" for SLEEP-60CT, "Bought ·
  up to 192" for ELDER-250, never a case or a pack. Out is red, Low
  amber, Enough green, each with an icon. Where it stands reads "… left ·
  reorder at …", a link to the item's page at Where it stands, with the
  bar under it: VITC-100's empty and outlined red, a low one filled amber
  short of its mark in the middle, an enough one green; under the list a
  legend names Low, Enough, Out and the mark, the reorder point, always in
  the middle. D3-1000-120 suggests 96 each with "2 × 48" under it;
  OMEGA3-90's In draft reads "Drafted in PO-DEMO-13" with its quantity,
  the order a link. ZINC-60 is grey, "Discontinued · never low, its point
  kept", with no chevron. A click on a row's status or empty space opens
  nothing; its name opens its item's page, and its links and buttons do
  their own. Press Suggested
  order: the least first, `?sort=suggested&order=asc`; again, the most
  first; Back undoes each. The digits line up down each
  column. At 820 px the In draft column leaves, the draft under the
  suggestion; at 390 px each row is a card, its box, the name and code,
  the status with where it stands, Suggested, the draft, and Buy or Make
  with Actions, the sort behind Filters and the three views under the
  search; nothing is cut off at either width.
  From Home's Low stock tile and Back, focus is on the tile again.
  On the volume database, past fifty points, "Showing 50 of … codes"
  sits beside Show 50 more, which adds the next fifty; with the network turned off in the browser's tools, it keeps the
  rows shown and says the next 50 could not be loaded, with Try again.
- **MC-4203** *(ADR-085)* Low stock, Out, the search and Export. Low stock
  shows the eight, VITC-100 among them; Out, MAGCAP-240 and VITC-100; All, the eleven.
  Type ELDER: the counts follow the search, All · 1 code, Low stock · 1
  code and Out · 0 codes.
  With Low stock on and the search cleared, Export saves a CSV of the eight, its
  Status, Bought or made, How much to order and Unit in words, such as
  Low, Bought, A fixed quantity and each, in 中文 不足, 采购, 固定订货量
  and 个, never `low` or `fixed`, and the audit
  log's line for it reads its filter as Status Low, in 中文 不足. Open
  `/inventory?tab=reorder&status=low` in a new tab: it opens on Low
  stock; `/inventory?tab=reorder-points&status=low`, an address from
  before, opens the same, corrected to `tab=reorder`. Sorted by Suggested
  order, Export writes the rows in that order. In French the three read
  Tous, Stock bas and Épuisé; in 中文
  全部, 库存不足 and 缺货.
- **MC-4204** *(ADR-085; 107a)* An opened row. ELDER-250's "Who waits ·
  2 orders", in words beside its arrow, never an icon alone (« Qui attend
  · 2 commandes », 谁在等 · 2 个订单; a row no sale waits for, "Who waits ·
  no orders"), opens four boxes: Usable by location; + Coming, PO-DEMO-12 with its supplier and
  Late; − Still needed, SO-DEMO-9 and SO-DEMO-10 with their customers;
  = Left, 58 against its point of 96, "Up to 192 · suggested order"
  and its quantity. Each number opens its order. VITC-100's Usable says
  how much was left out as expired; BOTTLE-90's, how much was left out as
  issued to a run. Who waits again closes it. On a fast connection no
  grey placeholder flashes before the boxes, nor before Edit's fields;
  with the network throttled to Slow 4G, one shows while it reads. As
  Fatima Haddad (Sales), with no `locations.view`, ELDER-250's Usable
  names no place: its total alone, with what was left out.
- **MC-4205** *(ADR-085; ADR-093)* Buying and choosing. As the Owner,
  only bought low rows with something to suggest have a box and Buy with
  their suggestion: VITC-100, ELDER-250 and D3-1000-120's Buy 96 among
  them; MAGCAP-SAMPLE and SLEEP-60CT, which are made, have Make with
  theirs instead, and the rows with enough have neither. OMEGA3-90's box
  is greyed, with "In a draft already" beside it, on a phone too, where
  nothing hovers. Choose two: a dark bar floats at the foot of the list,
  "2 chosen", each item's name with its suggestion, and Buy 2 items on one
  purchase order; Clear empties it. The header's box chooses every row
  with a box, and unticked, none. Choose one, search for another item
  and choose it too: the bar holds both; press All instead: none stays
  ticked, as a new filter clears them. With VoiceOver on, ticking a box
  says "1 chosen", then "2 chosen", as the bar appears and grows; Buy 96
  reads "Buy 96 of" the item's name. Tab to Clear and Buy 2 items on one
  purchase order: each one's focus ring is drawn in the bar's own text
  colour, plain on the dark bar, in both modes. Press Buy 2 items on one
  purchase order, then Back and Leave: both are still ticked. Raise it as
  a draft instead: "Draft saved. Confirm it to send.", and Back finds none
  ticked.
- **MC-4206** *(ADR-085)* Read only, and in 中文. As Chloé Tremblay
  (Viewer): the same list, with no boxes, no Buy or Make, no header box
  and no bar, the line above it "Buy or make what is short." alone; the
  chevron still opens a row. In 中文: the tab reads 补货, the
  statuses 缺货, 不足 and 充足, the line 缺什么就采购或生产。, a row's
  "预计剩余 … · 下限 …", the legend's 库存下限，永远在中间, and an Owner's
  buttons 采购 96 and 生产 24; SLEEP-60CT's opened row says 建议生产, D3-1000-120's 建议订货,
  and each item shows its Chinese name.
- **MC-4207** *(ADR-085)* Add reorder point. As the demo Owner, on
  Reorder, Add reorder point sits beside Export. It opens a dialog
  with the item picker, focus in it; its list marks each item that has a
  point already, "Has a reorder point" under D3-1000-120 among them. Choose
  GLOVES-100 and Bought is chosen; choose FOCUS-60CT and Made is, since it
  has an active recipe, the switch named "Bought or made" above it, the
  chosen one in the accent, and "Made, since it has a recipe." under it,
  gone once Bought or Made is pressed. For a made item, A fixed
  quantity's line talks of runs, "In whole runs, as it is made: a batch, a
  minimum", never a supplier.
  The point's unit sits inside its field at the right. How much to order has three cards,
  Just enough, A fixed quantity and Up to a maximum, each with its line;
  the chosen one drawn as Invite's roles are, a thicker accent border and
  a light tint, in both modes; choosing the fixed or the maximum card
  shows its field inside it. Once
  the typing pauses, Today shows Left now, and a second bar only when
  something would change it: Left after the suggested order, "with …
  in draft" where a draft adds to it, or Left with … in draft where
  only a draft does; each number on one line with its unit, and one
  sentence, such as "Below 500 now, so
  it would suggest 600, 3 of 200.". Typing on changes it once more, never
  one answer per key. Add: the item shows in the list at once, and All
  counts one more.
- **MC-4208** *(ADR-085)* The dialog's refusals, each at its field. A point
  of 0 says "Type a number above zero." under it, and Today goes until it
  is fixed; so does a quantity of 0. One with five decimal places, such
  as 1.23456, says "Type a number with up to 4 decimal places." instead.
  "1,000" in English gets the message about separators between thousands.
  Up to a maximum of 150 on a point of 200 says, while typing, "The maximum
  must be above the reorder point, 200." under the maximum, and it goes
  as soon as the maximum is typed above 200, even after a Save. Add a point
  for D3-1000-120, which has one: under the item, "D3-1000-120 already has
  a reorder point. Edit it", the last two words a link, in 中文 "去编辑",
  never "请修改现有的库存下限" before it, with focus
  back in the item, where a screen reader reads the refusal with it; Edit
  it opens Edit with what is kept, 240, A fixed quantity of 48, focus in
  the reorder point, as Edit from a row's Actions opens.
- **MC-4209** *(ADR-085)* A row's menu, Edit and Remove. Each row's
  Actions, a button in words, holds Edit reorder point, Stock of the item
  and Remove reorder point, in red; VoiceOver reads it as "Actions for"
  the item, a menu button, collapsed, then expanded once open.
  ZINC-60's row has Actions and no chevron. Edit on ELDER-250 opens
  with Bought, 96 and Up to a maximum of 192; make it 150 and Save: the
  row's line and suggestion change, and the dialog closes. Edit's foot has
  Remove reorder point at the left, in red, which asks first: "Remove
  ELDER-250’s reorder point? It will no longer show as low, on Home or in
  the bell. Its stock and its orders do not change." Keep it changes
  nothing; Remove reorder point takes the row off the list and the counts
  down by one. The menu's Remove asks the same. Stock of the item opens
  the item's page at Where it stands, with Back to Reorder. Edit ELDER-250 again, choose A fixed
  quantity of 48 and Save: the audit log's newest line, Reorder point
  changed, reads How much to order from Up to a maximum to A fixed
  quantity, Maximum from 150 to none and Fixed quantity from none to 48,
  and names nothing that did not move.
- **MC-4210** *(ADR-085)* From a Stock row, and who sees what. On
  Inventory's Stock tab, an item's Actions end with Change reorder point: on a
  D3-1000-120 row it opens Edit with its point, and once saved above its
  stock the row reads Low with its new line, the Low stock count with it; on a GLOVES-100 row, Add
  with GLOVES-100 named and no picker, from Set a reorder point. Daniel Okafor (Admin), Tom Becker
  (Warehouse) and Chloé Tremblay (Viewer) hold no `stock.reorder`: no
  Change reorder point on Stock, and no Add reorder point and no Actions on Reorder,
  while the chevron still opens a row. Make a role, Nothing
  ticked: under Stock and locations, tick Set, change or remove an item’s
  reorder point, and See what is on hand and where and See the product
  catalogue tick with it, the line above the areas saying so; the summary
  beside the boxes says the role can set reorder points. Save it as
  Reorder clerk and give it to Tom Becker: his Your access says he can
  set reorder points, in 中文 设置库存下限, in Français définir les points
  de commande, and Reorder now shows him Add reorder point and
  each row's Actions.
- **MC-4211** *(ADR-085)* The empty states. Register a new organization:
  Reorder shows an icon, "No reorder points yet.", a sentence on
  what a point does, Add reorder point, and Learn more, which opens Help
  at Reorder points; no All, Low stock and Out, no line above the list and no
  Export, so Learn more is the only one. Receive 50 of an item, give
  it a point of 10, and press Low stock: a tick in green, "Nothing is low. 1 item
  has a reorder point.", and Show all, which shows All with the row.
- **MC-4212** *(ADR-085)* The dialog in 中文. The Owner's account in 中文:
  the button reads 添加库存下限, the switch 采购 and 自制 under its name
  采购或自制, FOCUS-60CT's 已选自制，因为它有配方。, the cards
  补足到库存下限, 固定订货量 and 补到最高库存, Today's bars 现在的预计剩余
  and 按建议订货后的预计剩余, and its sentence reads naturally, such as "目前低于 500，因此建议订货
  600，按每组 200 计算，共 3 组。". Edit FOCUS-60CT, made: the bar reads 按建议生产后的预计剩余,
  and the sentence 建议生产, never 订. Remove asks 删除 D3-1000-120 的库存下限？
- **MC-4213** *(ADR-085; ADR-091; 108a)* Home's Low stock. On a fresh demo, as
  the Owner: the tile after To receive reads 8 codes, the 8 large,
  Low stock and "2 out",
  its icon red. The tile opens Reorder on Low stock, its own name, at
  `/inventory?tab=reorder&status=low`,
  eight rows, MAGCAP-240 and VITC-100
  first, with Back to Home; What is late's "2 items out of stock" opens it
  on Out, those two rows. Receive 100 of VITC-100 and Refresh: Low stock
  reads 7 codes, with "1 out", and What is late says "1 item out of stock". In
  中文: 8 个编码, 库存不足, "2 项缺货" and "2 个缺货物品"; in French: 8 codes, Stock bas,
  "2 épuisés" and "2 articles épuisés". In a new organization, with no
  reorder point, the tile is quiet, Low stock and "No reorder points set
  yet" (尚未设置库存下限), not Nothing low, and opens Reorder with
  no filter, where one is set.
- **MC-4214** *(ADR-085)* The bell's notice, opened, and its words by
  the items. On a fresh demo, as the Owner, the bell's "8 items fell
  below their reorder point" opens Inventory's Reorder on Low stock,
  with Back to where the bell was. Sign in as Fatima Haddad (Sales), who
  raises orders but plans no runs: her notice names only the six bought
  items, "MAGCAP-240, VITC-100 and 4 more. Buy them from Reorder.". As
  the Owner, give two bought items with stock points above what they have,
  and restart the server: one notice, both codes, then "Buy them from
  Reorder.", though the Owner may plan runs too. Two made items: "Make
  them from Reorder."; one of each: "Buy or make them from Reorder.". In
  Français, « … depuis Réapprovisionner »; in 中文, 请在“补货”中采购. A
  run or a purchase order filled from Reorder reads « Prérempli à partir
  de Réapprovisionner » and « Commande préparée à partir de
  Réapprovisionner » in Français.
- **MC-4215** *(ADR-085; ADR-093)* Buy, filled in from the list. On a
  fresh demo, as the Owner, Reorder on Low stock: D3-1000-120's Buy 96
  opens New order with Buying chosen and one line, D3-1000-120 at 96,
  nothing saved; Back returns to Reorder as it was. Choose
  D3-1000-120 and ELDER-250, and press Buy 2 items on one purchase order in the
  dark bar. New order opens with Buying chosen, Supplier empty, with a
  note: "Filled from Reorder: 2 lines at their suggested
  quantities. Choose the supplier, check the quantities and prices, then
  raise it as a draft.", in 中文 请选择供应商, and two lines, D3-1000-120 at 96 and ELDER-250
  at 134; choose Selling and the note says "Choose the customer", in 中文
  请选择客户, then Buying again. Nothing is saved yet: Cancel goes back to Reorder, on
  Low stock, as it was. Raise it again, choose Prairie and Raise as
  draft: the order opens as a draft, and Back returns to Reorder,
  not to New order filled in again; there, both rows' In draft reads Drafted in
  the order's number with its quantity, and neither has a box to choose. Edit D3-1000-120:
  Today says what is in draft covers it, and its second bar, "Left
  with 96 in draft", reads 276, above its point of 240.
  Fatima Haddad (Sales) has the boxes and the bar; Chloé Tremblay
  (Viewer), neither.
- **MC-4216** *(ADR-085; ADR-093)* Make, filled in from the list. On a
  fresh demo, as the Owner, Reorder on Low stock: MAGCAP-SAMPLE's row has
  Make 24, and no bought row has one. It opens Plan a run with Making
  MAGCAP-SAMPLE, the recipe "v1 (current) — makes 12", Quantity to make
  24, Made at empty, and a note: "Filled from Reorder: 24 brings
  it back to its reorder point, 36.". Under the quantity, Uses reads
  "2 each · MAGCAP-60 …"; type 120 and, once typing pauses, it reads 10.
  Cancel saves nothing. Plan it again at 24, Made at Office, Plan run:
  "Run planned", and the row's In draft reads Drafted in the run, without
  reloading the page, and focus is on the run's link, not the page's
  start; at 820 px too, the draft under Suggested. Production's own Plan a run shows Uses too, once an
  item with a recipe and a quantity are in. Fatima Haddad (Sales) and
  Chloé Tremblay (Viewer), who plan no runs, see no Make. In 中文:
  计划生产, the note 已按库存下限填写, and 用料.
- **MC-4217** *(ADR-085)* Help's Inventory and Home guides. As the demo
  Owner, Inventory → Reorder: the line above the list, "Buy or make what
  is short. …", ends with Learn more, which opens Help at Where an item
  stands.
  The Inventory guide has Reorder points, Where an item stands, How much
  to order and Order or make what is low after What each count counts
  (MC-316), and its refusals; every button it names reads the same on the
  screen, Add reorder point ending Add's steps, with Save when editing.
  Its Reorder part says that on a phone, where each item is a card, the
  line saying how many are left opens the item's stock.
  Home's guide has Low stock under Where each tile leads, opening Reorder,
  and Out among its words. In 中文: 了解更多 follows 待发 with no space and opens
  物品的库存情况, and Home's guide has 库存不足; in French, En savoir plus
  opens Où en est un article.

## 43. A new password (ADR-096)

- **MC-4301** *(ADR-096)* The least length is 15. On Register, Reset
  password and Account's Change password, the hint under the new password
  reads "At least 15 characters. Try several unrelated words." (至少 15
  个字符。建议用几个互不相关的词组成。 in 中文); on an invitation's page it
  ends "Only you will know it." Type 14 characters and press the button:
  nothing is sent, and the browser points at the field. A tab opened
  before the deploy still checks 12: in the browser's developer tools,
  take the field's `minlength` away and send 13 characters. The form's
  error reads "Use at least 15 characters for the password." (in 中文,
  密码请至少使用 15 个字符。), and nothing is made or changed.
- **MC-4302** *(ADR-096)* An obvious new password is refused, and nothing
  is used up. On Register, type `123456789101112` as the password and press
  the button: the form's error reads "This password is too easy to guess.
  Choose a different one rather than changing this one a little." (in 中文,
  此密码太容易被猜到。请换一个不同的密码，不要只在这个密码上稍作改动。), and no
  account is made. The organization's name with digits and marks after it,
  `Acme Co 2026!!!` for Acme Co, is refused alike, while a phrase that holds
  it, `acme co ships green kettles`, is taken. A name written in Chinese is
  compared in pinyin too: on Register, as 王秀兰, `wangxiulan19580312` is
  refused alike. The same refusal on an invitation's page, which stays
  open; on Reset password, where another password then works with the same
  link and no new email; and on Account's Change password, the current
  password right, where nothing changes and no other device is signed out.
  A leaked one, on a server whose leak check is
  on, as a dev server's and the live site's are: on Account's Change
  password, `ilovecoffee12345` is refused with "This password has appeared
  in a known data leak. Choose a different one rather than changing this one
  a little." (in 中文,
  此密码曾出现在已知的数据泄露中。请换一个不同的密码，不要只在这个密码上稍作改动。),
  and nothing changes.
- **MC-4303** *(ADR-096)* A refused password is marked on its own field,
  and the rest stays as typed. On Register, an invitation's page, Reset
  password and Account's Change password, have the password refused as in
  MC-4302: the password field turns red, its hint under it keeping its own
  colour, focus moves to the password field, scrolled into view on a phone,
  and every other field keeps what was typed, Change password's current
  password too, not marked. With VoiceOver on, the password field reads the
  refusal's words, then the hint, as focus arrives. Type another password
  and press the button again: the red goes. The same in 简体中文. On
  Account, Help's "If something is refused" says a new password too easy to
  guess, or found in a leak, is refused, and to choose a different one.

## 44. Returns to a supplier (ADR-098)

- **MC-4401** *(ADR-098, R1, R2)* Only what came can go back. On a
  confirmed purchase that received 100 of an item and 30 and 18 of a
  tracked one's two lots, raise a supplier return for 60 of the first and
  10 of the first lot: it takes the next SR- number, reads To ship back, and
  Inventory, Stock value and Reorder are as they were. Raise a second for
  41 of the first item: refused, "Only 40 more of … can go back on PO-…
  100 were received and 60 are already on returns.", and nothing is
  saved, the next one raised taking the number the refused one did not.
  Name a lot counted in by hand: refused, "Lot … did not come on PO-…",
  saying to choose a lot it received or to raise a return with no
  purchase order. Cancel the first return, and all 100 may go again. A
  draft, a cancelled purchase and a sale are refused, each saying which.
  Raised with no purchase, naming a supplier and a typed price, it is
  held to what is on hand instead. A role with Orders' view alone reads a
  return and raises none; one without See prices reads no price. In
  Français and 中文 each refusal reads in its language, quantities as the
  page writes them, 40 not 40.0000.
- **MC-4402** *(ADR-098, R3, R4)* Ship back and its undo, as the server
  takes them; MC-4407 walks the dialog. With 8 of a lot moved to a place
  marked not available and the rest on a shelf, raise a return for 12
  of an item and 10 of that lot, and ship it back with no shelves named:
  the 8 leave the place not available first, then 2 from the shelf; the
  purchase's Received stays and Returned reads 12 and 10; Movements has
  three rows, Returned to supplier; the Activity log reads "Supplier
  return shipped back" with what left; it reads Waiting for the
  supplier. With a confirmed sale holding all but 5 of the item, a
  return of 12 from the shelf is refused, "Only 5 of … can go: … are
  held for SO-…"; moved to the place not available first, it goes. An
  expired lot goes. Undo ship back with a reason: each lot is back on
  the shelf it left, Returned falls, it reads To ship back again, and Stock
  value is what it was before, 110.00 for 20 bought at 5.00 and 6.00
  with 4 shipped back and undone. Of 10 received with no price, 4
  shipped back, then Set cost 5.00 on the receipt: Stock value reads
  30.00 for 6; the undo brings the 4 back with their 20.00, 50.00 for
  10 (#693). A return whose every line wants
  Nothing closes at Ship back, and its undo is refused until the answer
  is removed. In Français and 中文 each refusal reads in its language.
- **MC-4403** *(ADR-098, R5)* The supplier's answer and the credit
  expected, as the server takes them; MC-4406 walks raising's figure and
  MC-4408 the answer's dialog. On a
  purchase of 100 at 4.20 and lots at 2.00, raise a return for 12 for a
  credit and 4 of a lot to be replaced: its read sends 50.40 expected,
  the 4 counting for nothing, and the preview asked first with the same
  lines sends the same, saving nothing and taking no number. Ship it
  back: the value that left reads 58.40 and no difference, a Replace
  line being among them. Record the answer, the 12 Credit with a credit
  note of 45.40 and "Restocking fee, 10%", the 4 Replace: it reads
  Closed, the credit 5.00 less than the 50.40 expected; Undo ship back
  is refused; Remove the answer and it reads Waiting for the
  supplier again, and the undo goes. Of 10 at 5.00 and 10 at 6.00, 4
  returned from the first purchase for a credit: 20.00 expected, 22.00
  left, a difference of -2.00, read as "Value that left stock, at cost"
  and "Credit expected less cost, not owed". A role with prices and no
  Costs, a buyer, reads the credit expected and neither of those two. A
  role with Orders' view alone reads the
  credit note's reference and date and no amount; the Activity log
  reads "Supplier’s answer recorded" with each line's answer and the
  credit, never why it differs. In Français and 中文 each refusal reads
  in its language.
- **MC-4404** *(ADR-098, R8)* Where a supplier return is read, before its
  screens come (steps 13 and 15). With a return waiting since it was
  shipped back, one to ship back with no purchase and one cancelled:
  `/api/v1/supplier-returns` lists the waiting one first, its days
  waiting in the organization's days, then the open one, then the
  cancelled, with each quick filter's count; `?status=sent`,
  `?search=` with either number, the supplier, an item's name or a lot
  each keep what they name, the counts following all but the status.
  Its export, `/api/v1/supplier-returns/export`, reads Waiting for the
  supplier and To ship back in words, a line a currency of the credit
  expected; a role with Orders' view alone has no Credit expected column.
  On Returns, To suppliers a closed return's row reads the credit the
  supplier gave, "received", and the others the credit expected,
  "expected".
  The top bar's search finds the return by its number or the supplier's,
  under Supplier returns; a role without Orders' view finds none. On
  Movements, Reason Returned to supplier lists the ship back, its For
  linking to `/supplier-returns/<id>`; the export's To names the
  supplier, For the return's number, and an undone ship back's row reads
  "Corrected: ship back undone". The purchase's History lists the
  return's raise, change, ship back, undo and answer beside its own
  receipts, a change's quantities as the page writes them, 12 not
  12.0000, and no reason or note. `/api/v1/stock/lots/<id>/trace` of a
  lot shipped back has it under `sentBack`, never under `recipients`,
  and the recall list does not name the supplier. In Français and 中文
  the export's words read in its language.
- **MC-4405** *(ADR-098, R7)* The Supplier return PDF, opened by Print
  on the return's page, or by its address. On a return
  raised from a purchase with the supplier's return number and a note,
  one item without lots and two lots of another, one lot's code made
  here with the supplier's lot beside it, open
  `/api/v1/supplier-returns/<id>/pdf` while it is open: Supplier return
  and its SR- number, the day it was raised, the supplier's return
  number, the purchase and the supplier's reference for it; From, the
  organization with its tax registration; To, the supplier at its
  address; a row for each lot and one for the item without, each with
  the item's name and its code in grey under it, the lot, the supplier's
  lot, the expiry, the quantity with its unit, the reason, Damaged or
  Wrong item, and the answer wanted, Credit or Replace; the note;
  Collected by, with Name in print, Signature and Date to fill in; no
  carrier line, and no price or amount anywhere. One with no supplier's
  return number reads "No supplier's return number given"; on the demo,
  Cascade Botanicals' address prints under To.
  Ship it back with a carrier and a tracking number and open it again:
  From names the site the goods left from, at its address, Carrier and
  Tracking print under the lines, and the name typed as Collected by sits
  on Name in print's line. Undo the ship back: it prints as
  open again, with no stamp, the signing block, and From not naming the
  site it left from. Ship back has no Print of its own. A cancelled one
  reads CANCELLED. Set the supplier's documents to 中文 then English:
  each label in both, each value once, every date like 2026-12-05. A
  role with Orders' view alone opens it; a role without gets a page
  saying so, with Back to the supplier return. An unknown id's page
  reads "This supplier return doesn't exist", its Go to Returns opening
  To suppliers; an unknown return
  authorization's PDF reads "This return authorization doesn't exist",
  as the authorization's own page does in the app. In Français and 中文
  the paper's words read in its language.
- **MC-4406** *(ADR-098, R1, R2, R7, R9)* The return's page and raising
  one. On a confirmed purchase that received 100 of a tracked item as
  lots of 60 and 40, one place marked not available holding 8 of the
  first, and 50 of an untracked one, open More, then Return to
  supplier…: "Return to supplier · PO-…", the supplier and "Nothing
  leaves stock yet"; each item its name, its code grey after, "100
  received, 0 already on returns, 100 can still go"; the tracked one's
  lots each a link, its Return beside it, then the supplier's lot, the
  expiry, Came on this order, On hand now and Where, "Not available"
  beside that place; focus on the first lot's Return. At 390 wide the
  lot stays in view as the table scrolls, and Return's label is whole.
  Under Note, "The paper prints it, so the supplier reads it.", as under
  Edit's Note and the no-purchase dialog's; a line whose reason is Other
  with no note puts "A line whose reason is Other needs a note saying
  why it goes back." in its place. Escape: focus back on More. Type 51 of the
  untracked one and press Raise return: under it, "Only 50 more of … can
  go back on PO-… 50 were received and 0 are already on returns.", focus
  on it, nothing raised. With another return holding 12 of the first lot,
  type 49 of it: "Only 48 more of lot … can go back on PO-… 60 came on
  it and 12 are already on returns." at its field. Type 12 of the first
  lot: Reason and Answer
  wanted show for it, neither chosen; Raise return says "Choose why it
  goes back." and "Choose what you ask of the supplier." at them, focus
  on Reason. Choose Damaged and Credit and, as a role that sees prices,
  "Credit expected, before tax" reads CA$50.40 a moment after, greyed
  while it is worked out, the line's "CA$50.40, at CA$4.20 each, the
  line's price" beside it; a role without See prices sees neither. Raise
  return: the return's page, SR-…, focus on its title, "Return raised.
  Ship it back when the goods leave.", To ship back, the supplier and the
  purchase as links, raised on the day by whom, the supplier's return
  number, the lines with their lots as links, the reason and Credit, and
  the credit expected; Print opens the paper; Inventory is as it was;
  the browser's Back is the purchase. Edit: change the quantity and the
  supplier's return number, save, and the page reads them. Cancel
  return asks first, "Cancel SR-…?", and the page reads Cancelled with
  no Edit. On a lot's page, Return to supplier… opens its purchase's
  dialog with that lot's field focused; on a lot received by hand from a
  supplier, a Stock row's Actions › Return to supplier… opens "Return to
  supplier · no purchase order", that supplier first ("First in the
  list: whoever this stock was received from."), the item and the lot
  named, a typed price and currency giving the credit expected; Cancel,
  focus back on Actions. The purchase's Returns tab, with no return yet,
  reads "Nothing has been returned to the supplier." with Return to
  supplier…; on a confirmed purchase nothing was received on, "Nothing
  has been received on this purchase yet, so nothing can go back. Receive
  the goods first."; a role without Orders' change reads whom to ask.
  Returns' New supplier return asks From a purchase or No purchase
  order, neither chosen at first, and Continue with neither says to
  choose; then which purchase, found by its number or supplier, offering
  none with nothing received; a purchase whose every line is already
  on returns says "Nothing on PO-… can go back now", Raise return off. A
  role with Orders' view alone reads the page with no Edit or Cancel and
  "Your role does not include changing supplier returns. To do more,
  ask …". Once shipped back, the status reads "Waiting for the
  supplier · N days", counted in the organization's days. An item's
  Where it stands, with expired stock not usable, says to send it back
  to its supplier from its lot's page or write it off. In Français and
  中文 every word reads in its language.
- **MC-4407** *(ADR-098, R3, R4)* Ship back and its undo on the return's
  page. On an open return of a whole lot, with no supplier's return
  number, all of the lot on a shelf marked available: the page says in
  amber "60 of lot … can still be picked for a sale. They sit at …, a
  place marked available.", with Move…; it opens Move to another
  location with the lot and 60 filled; change it to 20 and move them to a
  place marked not available: the line reads 40, since the 20 set apart
  count for the return, and Move… fills 40; move those too, and the line
  goes. A return of an expired lot on a shelf marked available has no
  such line, since no sale can pick it. Ship back…: "Ship back · SR-…", "The
  goods are leaving now. This takes them out of stock.", focus on
  Carrier; the lot and the shelf it leaves from, Not available beside
  that place, an expired lot marked Expired and taken; "No supplier's
  return number yet." in amber, never refused, its Add it opening Edit
  at Supplier's return number, and once saved the line goes and what was
  typed stays. Escape: focus back on Ship back…. Choose shelves draws the
  lot at each shelf with a field, an expired one too, and "Lot … must
  add up to 60."; Use the shelves proposed goes back. Move some of the
  lot off the shelf proposed while the dialog is open and press Ship
  back: refused, "… holds … of lot …, not 60. Choose shelves again;
  nothing moved.", focus on Choose shelves, the shelves read again. A
  confirmed sale holding the stock: refused, "Only … of … can go: … are
  held for SO-…". With less on hand than the return sends: "Only … of
  the 60 of lot … are on hand. A return goes back whole: edit it to …
  first, then ship it back.", with Edit the return, and Ship back off;
  with none, "None of lot … is on hand.", with See the lot. Ship back
  with a carrier and Collected by: "Shipped back. SR-… now waits for
  …", focus on its title, "Waiting for the supplier · since
  today", Shipped back with the day and the carrier, Collected by;
  Inventory falls and the purchase's Returned rises. Edit shipment
  details: add the tracking number, and the page and the paper read it.
  On one shipped back with no supplier's return number, Add beside it
  (named "Add the supplier's return number"): "Supplier's return number
  · SR-…", type one and Save: "Supplier's return number saved", the page
  reads it with Change, and the paper prints it; a role without Orders'
  change sees neither.
  Print, on the page and never in the dialog, opens the PDF
  in a new tab. More, then Undo ship back: "Undo ship back · SR-…", Why
  required; undone, "Ship back undone. SR-… is open again.", focus on its
  title, To ship back, the ship back struck through with who and when, "Undone …
  by …: the reason given. Each lot went back on the shelf it left.", and
  Inventory as it was. Ship back… again: Carrier, Tracking number and
  Collected by start from the undone ship back's. Choose shelves, then
  "1,000.5" in a shelf's box and Ship back: refused under that box, focus
  on it, nothing shipped. At 390 wide, once
  shipped, the title reads whole on its line, the status under it. A
  role without Ship (a
  buyer) has no Ship back…
  and reads "Your role does not include shipping goods back to a
  supplier. To do more, ask …"; one with Orders' view alone reads "…
  changing supplier returns or shipping them back …". In Français and 中文
  every word reads in its language.
- **MC-4408** *(ADR-098, R5)* The supplier's answer on the return's
  page. On a return of 12 of a lot bought at 4.20, wanting Credit, and
  4 of another item wanting Replace, shipped back: as a role that may
  change orders, the page offers Record the supplier’s answer…. It opens
  "Record the supplier’s answer · SR-…", "… What they agreed, for each
  line.", each line its name with its code grey after, how many were
  shipped back, its answer as asked and what it expects, CA$50.40 and
  "4 to come again"; focus on the first answer. Escape, or Cancel: focus
  back on the button. Under the lines, the credit in CAD: How the credit
  came, Credit note; Their reference; Date, today; Amount, before tax,
  "Expected CA$50.40"; Currency CAD, "The line’s own", not to be
  changed; Why it differs, Optional. Type 45.40: in amber "Less than
  expected. Expected CA$50.40.", and no CA$5.00 anywhere in the dialog;
  type 60: "More than expected.". Empty the amount and press Save the
  answer: under it "Type the amount they credited, before tax, as a
  number such as 45.40.", focus on it, nothing saved. Answer the
  vitamin Replace: the credit's fields go; Credit again, and they come
  back as typed. Type CN-5531, 2026-12-17, 45.40 and "Restocking fee,
  10%", and Save the answer: "Answer recorded. SR-… is closed.", focus
  on its title, Closed; Credit "Credit note CN-5531 · Dec 17, 2026 ·
  CA$45.40"; Expected "CA$50.40 · CA$5.00 less: Restocking fee, 10%";
  the lines' Answer column; the browser's Back is the page it was opened
  from. More, then Remove the answer: "Remove the answer to SR-…?",
  saying each line's answer and how the credit came are removed; Remove
  the answer: "Answer removed. SR-… waits for … again.", Sent, waiting
  for the supplier, with Record the supplier’s answer… again, and Undo
  ship back under More for a role that may ship. On a return with a line
  in CAD and one in USD, both wanting Credit, the dialog asks "Credit in
  CAD" and "Credit in USD"; on a return with no purchase and no price
  typed, the credit's currency is asked, and refused empty with "Give
  the credit’s currency, such as CAD.". A role with Orders' view alone
  reads, on a waiting return, "Your role does not include recording the
  supplier’s answer. To do more, ask …" and no button; on the closed
  one, "Credit note CN-5531 · Dec 17, 2026", no amount, no Expected and
  no More. In Français and 中文 every word reads in its language.
- **MC-4409** *(ADR-098, R8; #631, #505's 59, #649's 47)* Returns in
  two tabs, and a purchase's Returns tab. With a return waiting for its
  supplier since 21 days ago, one to ship back with no purchase and one
  closed: as the Owner, the menu's Returns opens From customers, and To
  suppliers beside it, kept in the address as `?tab=suppliers`; going
  from one to the other on a wide screen, the row of tabs does not move.
  To
  suppliers lists the waiting one first: its number, the supplier, its
  purchase as a link, or No purchase order, Waiting for the supplier, 21
  days, its first item with how many and "and 1 more" for a second
  line, and its credit expected; then To ship back, then Closed. The
  quick filters read "To ship back · 1 return" and "Waiting for the
  supplier · 1 return", then Closed and All, All pressed; Raised opens
  the When menu; Export downloads what the filters keep; New supplier
  return asks for the purchase first. Press To ship back and open the
  row: the return's page; the browser's Back is the list as it was, To
  ship back pressed and focus on that row's number. A search for a lot
  that matches none reads "No returns to suppliers match: “…”." with
  Clear filters, which clears it. With no return at all, "No returns to
  suppliers yet. …" with New supplier return, or, for a role that may
  not change orders, whom to ask. Choosing the other tab leaves the
  first's filters behind. A role with Orders' view alone sees Returns in
  the menu, To suppliers and no other tab, even from
  `?tab=customers`, and no Credit expected column; a role with Return
  authorizations' view alone sees From customers and no second tab. At
  390 px both tabs are cards, their filters behind one Filters button,
  a status chosen there a chip; at 320 px no word is cut. On a purchase
  with the waiting return, Items has Returned beside Received, 12, and
  no line "To send replacements, raise a new sale."; its Returns tab,
  counting 1 in its name, lists the return with its status, days waiting,
  goods and the day it was shipped back. Raising a return from the
  purchase, then the browser's Back, lands on that tab. The top bar's
  search for the return's number offers Show all, which opens To
  suppliers with the number searched. In Français and 中文 every word
  reads in its language.
- **MC-4410** *(ADR-098, R10; #671, #631's lot link)* Authorize a return
  and Take a return, each its moment. On a shipped sale with no return
  and no RMA, its Returns tab reads No returns yet, "Nothing was
  authorized and nothing has come back.", Authorize a return and Take a
  return; a role with Orders' view alone reads "Nothing has come back
  on this order." and no button. Authorize a return's first line reads
  "Before the goods come back. Stock does not change."; raise one for 2
  of an item. Back on the sale, the tab counts 1 and holds Authorized,
  the RMA's number as a link, Open and "2 expected, 0 back, 2 still to
  come", and Came back, "Nothing has come back yet.". Take a return,
  from the tab or Items: its first line reads "The goods are here. This
  records them coming back, at the place you put them in.", and its last
  "They are not ready to sell from there: …", the two agreeing; opened
  from the RMA, its lines come first. Return authorization reads the RMA's
  number · 2 still expected, chosen by itself, and each lot is a link to
  its page. Choose No authorization: one amber line, "RMA-… is open for
  this order. A return with no authorization earns no credit until it
  is linked."; choose the RMA again. Take 1 back: the tab counts 2,
  Authorized reads 1 back, 1 still to come. Raise a second RMA: Take a
  return chooses nothing, says "Choose an authorization, or No
  authorization, before saving." and Receive return stays off until one
  is chosen; No authorization then names both RMAs. On the first RMA's
  page, "2 expected, 1 back, 1 still to come" and Take a return… open
  the sale's dialog with that RMA chosen, where a sentence once sent you
  to the order; Cancel puts focus back on Take a return…. Take the last
  1: the message reads "Return recorded. Everything on RMA-… is back."
  with no Open on the RMA's own page; taken from the sale, the same
  message offers Open RMA-…, which opens it. A role with Orders' view
  and Return authorizations' view, without Receive, reads on the RMA's
  page "Goods come back through Take a return on the order, naming
  RMA-…" and no button. A role made from the Warehouse template now
  ticks Return authorizations' view; one made before keeps what it had.
  In Français and 中文 every word reads in its language.
- **MC-4411** *(ADR-098, R8, S1a)* Where a supplier return is read, on
  the screens; MC-4404 is the server's half. Ship back 12 of a lot on a
  return whose supplier's number is PX-RMA-8821; on a second, set the
  receipt's cost again on Stock value while its goods are away, then
  undo its ship back. On Movements, Reason offers Returned to supplier
  after Returned; the ship back reads Returned to supplier, From → to
  its shelf → the supplier, a link, and For the return's number, a link
  to its page; the undo reads "Corrected: ship back undone", its reason
  under it, For the return, never the supplier. Find an item, lot or
  order, typing PX-RMA-8821, offers "SR-… · the supplier · Waiting for
  the supplier" under Supplier returns; chosen, a chip "Supplier return:
  SR-…", its movements with In and Out and no Balance. A role without
  Locations' view reads "Returned to supplier · to" the supplier. The
  first lot's page lists "Back to its supplier · the supplier · SR-… —
  12 each, the day" under Who received it, never in its table nor in
  its export; with no customer, it and the line under the title read
  "Nothing from this lot has reached a customer: what left went back to
  its supplier.". The second lot's Cost reads Returned to supplier and
  Corrected: ship back undone, never Other change nor Counted in (a
  voided shipment's row reads Corrected: shipment voided there too, as
  Movements says it), and
  "Cost back with stock that returned" with no minus beside "Cost of
  stock already gone". The top bar's search, by either number, reads
  the supplier and Waiting for the supplier; once its page is opened,
  Home's Recently opened holds it, the supplier first, "SR-… · Supplier
  return" after. Organization › Documents › Numbering has Supplier
  returns after Return authorizations, its next number and Last; a
  prefix changed and saved is the next return's. In Français and 中文
  every word reads in its language.
- **MC-4412** *(ADR-098, R11; #712)* The demo's supplier returns and its
  purchase to receive, as the Owner, on a freshly seeded demo. Returns ›
  To suppliers lists **SR-000002** first, Waiting for the supplier, 9
  days, then **SR-000001**, To ship back, and **SR-000003**, Closed.
  Open SR-000001: To ship back, 12 of ZN-2609 damaged, the amber line saying how
  many of them a sale could still pick, 12, with Move…, which opens
  Inventory's own Move for that lot, whose To reads "Quarantine (not
  available)" for each place marked so; Move… waits while it reads the
  pile, and with the server stopped says under the line "Move could not
  open: … Try Move… again.". Open SR-000002: Waiting for the
  supplier, RMA-48213, Purolator, PUR-7301-2288, Collected by Marcus Webb,
  Print opening the paper with them, and Undo ship back under More. Open
  SR-000003: Closed; Credit "Credit note CN-20418 · … · CA$64.80"; Expected
  "CA$72.00 · CA$7.20 less: Restocking fee of 10%"; Remove the answer under
  More. PO-DEMO-17's Returns tab counts 3, and Returned shows beside
  Received on its lines. Receive on **PO-DEMO-18** offers four lines,
  ZN-25MG, SE-200MCG, IOD-150MCG and CU-2MG, each asking for a lot and its
  expiry; Stock lists each of the four where its stock sits, ZN and IOD on
  Main's Shelf, SE and CU in the Blending room. In Français and 中文 every
  word reads in its language.
- **MC-4413** *(ADR-098, R11)* Help for goods going back to a supplier, and
  the three order permissions' words. As the demo Owner, on Returns, To
  suppliers, open Help: Returns' guide begins by saying Returns has two
  tabs, From customers and To suppliers, and after Credit or replace
  holds Return goods to a supplier, Ship the goods back and Record the
  supplier's answer; Words you'll meet and If something is refused name
  the supplier return's words and refusals. Every word in bold is on the
  screen under that name: Return to supplier…, Raise return, Reason,
  Answer wanted, Supplier's return number, Ship back…, Choose shelves,
  Carrier, Tracking number, Collected by, Print, Undo ship
  back, Edit shipment details, Record the supplier's answer…, How the
  credit came, Save the answer, Remove the answer. Ship the goods back
  says the amber line counts only what this return could still lose to a
  sale and goes once those goods are set apart at a place marked not
  available (MC-4407 walks the line), and Record the supplier's answer
  says Difference is the gap between a price and a cost, never money
  owed. With no returns to suppliers, as a new organization, the empty
  state has Learn more beside New supplier return, which opens Help at
  Return goods to a supplier. On Orders, on PO-DEMO-17, Help has Send
  goods back to a supplier after Receive a purchase, saying Returned
  shows beside Received and linking to Returns; on Inventory, Move, ship
  or correct lists Return to supplier… and says an open return does not
  hold its goods. Press each link: Returns' guide opens at its section.
  On Movements, Help's Words you'll meet has Returned to supplier and
  Ship back undone after Returned, the second read in the list as
  "Corrected: ship back undone"; on a lot's trace, Help's Who received it
  says stock sent back to a supplier has no customer to recall, and is a
  line apart, "Back to its supplier", never in that list or its export.
  In Français the guides are Retours, Commandes and Inventaire, with a
  no-break space before each colon, and Movements' words Retourné au
  fournisseur and Renvoi annulé; in 中文 退货, 订单 and 库存, and 已退回供应商
  and 已撤回发回. Your
  access, as an Admin: Orders reads See purchase and sales orders,
  returns to suppliers and their prices; raise, change, confirm and
  cancel orders; manage returns to suppliers; receive what was ordered;
  ship what was sold; ship goods back to a supplier. As a Viewer it
  reads See purchase and sales orders, returns to suppliers and their
  prices. On Roles, Make a role, Orders' three boxes read See purchase
  and sales orders, and returns to suppliers; Edit, confirm or cancel an
  order, and manage returns to suppliers; Ship stock against a sales
  order, and ship goods back to a supplier. In Français they read Voir
  les bons de commande et les commandes client, et les retours aux
  fournisseurs and its two, in 中文 查看采购订单和销售订单，以及供应商退货
  and its two.
- **MC-4414** *(ADR-098, 10a)* Ship back needs the supplier's return
  number, the organization's choice. As the demo Owner, on
  Organization's Stock tab, Shipping has "Ship back needs the supplier's
  return number" below Ship needs a pick list, off, the line under it
  reading "Off: Ship back warns when the supplier's return number is
  missing, and the goods go all the same." Open SR-000001, which has
  none, and Ship back… in a second tab: the amber line "No supplier's
  return number yet.", and Ship back on. In the first tab, turn the
  switch on: "On: a return to a supplier cannot be shipped back until it
  has the supplier's own return number."; Save shipping: "Shipping
  saved", and the organization's History shows Ship back needs the
  supplier's return number from No to Yes. In the second tab press Ship
  back: refused, nothing moved, the line now red, "Add the supplier's
  return number first. This organization ships nothing back without
  one.", said once, focus on its Add it, and Ship back off. Close it and
  open Ship back… again: the red line from the start, Ship back off. Add
  it: Edit opens at Supplier's return number; type RMA-1 and save: the
  red line goes, and Ship back is on. Cancel, Edit, clear the number and
  save. Sign in as Tom Becker (Warehouse): Ship back… on SR-000001 shows
  the red line with no Add it, and Ship back off. Back as the Owner, turn
  the switch off and Save shipping: History shows the change, and Ship
  back… shows the amber line again, Ship back on. In Français the switch
  reads Renvoyer exige le numéro de retour du fournisseur under
  Expédition, and the red line Ajoutez d'abord le numéro de retour du
  fournisseur.; in 中文 发回前要先有供应商退货编号 under 发货, and
  请先填写供应商退货编号。.
- **MC-4415** *(ADR-098, R14; #706, #296, #25)* An order's items with
  their units and Kept, each line's Receive named apart, and an
  authorization's lines by name. As the demo Owner, open **PO-DEMO-17**:
  every figure on Items reads with its unit, and Kept after returns
  comes after Returned: SE-200MCG Received 80 each, Returned 20 each,
  Kept 60 each;
  IOD-150MCG 60 each, 15 each, 45 each; ZN-25MG 120 each, 0 each, 120
  each, its return not shipped back yet. On **PO-DEMO-4** the kilogram
  lines read kg and the bottles and cartons each, with no Returned or
  Kept column, nothing having gone back. Open **PO-DEMO-18**
  with VoiceOver, or the browser's accessibility panel: its four row
  buttons, each showing Receive, are named Receive ZN-25MG, Receive
  SE-200MCG, Receive IOD-150MCG and Receive CU-2MG, and each opens
  Receive for its own line. On **SO-DEMO-1**, Kept is Shipped less
  Returned, after Credited. Open its RMA from the Returns tab: the line
  reads Focus 60ct · FOCUS-60CT, the code grey after the name. On Orders,
  Help's Send goods back to a supplier says Kept is received less shipped
  back, and Returns' On the sale says it is shipped less returned. In
  Français the column reads Gardé après retours, the RMA's line Focus, 60 capsules ·
  FOCUS-60CT and the buttons Recevoir ZN-25MG; in 中文 留下, 专注胶囊 60 粒 ·
  FOCUS-60CT and 收货 ZN-25MG.

- **MC-4416** *(ADR-098, R14; S11a, S12a, S13a)* Home's tiles for returns.
  As the demo Owner, on Home: the customers' tile reads Returns from
  customers · Open, opening Returns, From customers, with Open chosen, as
  before; with none open it reads No open returns from customers. Neither
  tile of returns to suppliers is on Home. Customise Home lists both under
  Hidden tiles: Returns to suppliers · To ship back and Returns to
  suppliers · Waiting for the supplier. Show both and press Done: they sit
  after the customers' tile, To ship back counting 1, SR-000001, and
  Waiting for the supplier 1, SR-000002, never late. To ship back opens
  Returns, To suppliers, with To ship back chosen
  (`?tab=suppliers&status=open` in the address), the oldest raised first,
  as many rows as the tile counts, with Back to Home; Waiting for the
  supplier opens it with Waiting for the supplier chosen (`&status=sent`),
  the longest waiting first. Each tile's figure equals its quick filter's
  count there. Ship SR-000001 back: on Home again, To ship back is quiet,
  No returns to ship back, and Waiting for the supplier counts 2; record
  the supplier's answer on both and it is quiet too, No returns waiting
  for a supplier. As Sarah Chen (Viewer), who may see orders, Customise
  Home lists both too; give a member a role with Returns' view and no
  Orders' view: Customise Home lists neither, and Returns from customers ·
  Open stays. Shown, To ship back sits with the work of a role made from
  the Warehouse template, after To ship and To receive; Waiting for the
  supplier with Fatima Haddad's (Sales), after Low stock. In Français:
  Retours des clients · En cours, Retours aux fournisseurs · À renvoyer,
  Retours aux fournisseurs · En attente du fournisseur, and Aucun retour
  de client en cours, Aucun retour à renvoyer, Aucun retour en attente
  d’un fournisseur; in 中文: 客户退回 · 未结, 退给供应商 · 待发回, 退给供应商 · 等供应商答复, and
  没有未结的客户退回, 没有待发回的退货, 没有等供应商答复的退货. On a phone (390 px) the longer names
  wrap inside their tiles, nothing cut.
- **MC-4417** *(ADR-098, R6; ADR-027's amendment)* A replacement
  received on the same purchase. As the demo Owner, open **PO-DEMO-17**,
  all received, and press Close order. On Home, note To receive's count.
  Back on PO-DEMO-17, More, Return to supplier…: 4 of CU-2MG's lot,
  Reason Damaged, Answer wanted Replace; Raise return, then Ship back…
  and Ship back. Open PO-DEMO-17 again: Confirmed, Partly received, and
  Items has a column Replacement to come after Returned, CU-2MG reading
  4 each there, in Returned and in Outstanding, the other lines a dash;
  CU-2MG's Receive is back. History shows the ship back with Purchase
  reopened: Yes, and Home's To receive counts one more. Receive CU-2MG,
  5 into the Blending room as a new lot, CU-R1: refused at the dialog,
  Only 4 more of CU-2MG can
  come on PO-…: 90 ordered, 90 received and 4 shipped back to be
  replaced. Receive 4 here, and any more through Inventory’s Receive
  stock., nothing received. Receive 4: Received reads 94 each, Kept 90
  each, the column is gone, the order reads All received with Everything
  has arrived. Close the order?, and To receive counts as it did. On the
  return's page, More, Undo ship back: refused, A replacement for these
  goods has already been received on PO-…, so they did go back and the
  ship back stands. Record the supplier’s answer instead. Raise a second
  return of 2 CU-2MG wanting Credit and ship it back: Replacement to come
  does not come back, and Receive CU-2MG with 1 is refused as more than
  was ordered. In Français the column reads Remplacement à venir and the
  refusal Il ne peut plus arriver que 4 de CU-2MG sur PO-…; in 中文 待收换货
  and PO-… 上的 CU-2MG 最多还能收 4.
- **MC-4418** *(ADR-098, R6; S19a)* A replacement still expected after
  another answer. As the demo Owner, on **PO-DEMO-17**, More, Return to
  supplier…: 4 of CU-2MG's lot, Reason Damaged, Answer wanted Replace;
  Raise return, then Ship back… and Ship back. Record the supplier’s
  answer…: CU-2MG reads Replace, and nothing in amber. Choose Credit:
  under CU-2MG, in amber, "PO-DEMO-17 still expects 4 to replace these.
  If none will come, Close short on the purchase’s line ends the wait.",
  PO-DEMO-17 a link; Replace again and it goes; Nothing and it is back.
  Save the answer: the closed page reads the same amber line under
  CU-2MG. Sign in as Sarah Chen (Viewer): the line and its link are
  there, and the link opens PO-DEMO-17. Back as the Owner, on PO-DEMO-17,
  Close short on CU-2MG's line, with a reason, then Back: the return's
  page has no amber line. Reopen CU-2MG's line on PO-DEMO-17: the line is
  back on the return; Receive CU-2MG, 4 into the Blending room as a new
  lot: the line is gone again. In Français: "PO-DEMO-17 attend encore 4
  pour les remplacer. Si rien ne doit venir, Clore incomplète sur la
  ligne de l’achat met fin à l’attente."; in 中文: "PO-DEMO-17 仍有 4
  待收换货。如果不会再发来，在采购订单的这一行选择“短缺关闭”，就不再等待。".
- **MC-4419** *(ADR-098, R6; S19a)* A replacement the purchase does not
  expect. As the demo Owner, on **PO-DEMO-17**, More, Return to
  supplier…: 2 of SE-200MCG's lot, Reason Damaged, Answer wanted Credit;
  Raise return, Ship back… and Ship back. Record the supplier’s answer…:
  choose Replace for SE-200MCG, nothing in amber; Save the answer. Under
  SE-200MCG the page reads, grey, "PO-DEMO-17 doesn’t expect this
  replacement. Receive it with Receive stock on Inventory, Not on an
  order, from …", the supplier's name, to Sarah Chen (Viewer) too.
  PO-DEMO-17 has no Replacement to come for SE-200MCG. On Inventory,
  Receive stock…, SE-200MCG, 2 into the Blending room as a new lot, Which
  delivery is this? Not on an order, Why Other, From that supplier:
  received, and the lot's page names the supplier. In Français: "PO-DEMO-17
  n’attend pas ce remplacement. Recevez-le avec Recevoir du stock dans
  Inventaire, Hors commande, reçu de …"; in 中文: "PO-DEMO-17
  没有在等这批换货。请在库存用“收货入库”收下，选“不属于任何订单”，来自 …".

## 45. Customers and suppliers wherever a partner is chosen (ADR-026, amended for #818)

- **MC-4501** *(ADR-026, amended for #818, R2, R3, R8)* New order names
  its partner by the direction. As the demo Owner, Raise an order: the
  field under Direction reads Customer or supplier. Choose Selling: it
  reads Customer; Buying: Supplier, never Partner. Choose Northside
  Pharmacy under Buying, then Selling: Northside stays chosen, nothing is
  cleared and no dialog opens. Press the rail's Inventory: "The order you
  started has not been raised. Leaving loses its customer and lines.";
  Stay, choose Buying and press it again: "…its supplier and lines.".
  In Français the field reads Client ou fournisseur, Client and
  Fournisseur; in 中文, 客户或供应商, 客户 and 供应商. On SO-DEMO-3, Edit
  says under Reference "The customer’s PO number, or your own." and at
  its foot "The customer and direction cannot change — every line and
  every shipment is recorded against them."; Duplicate says "A
  customer’s PO number belongs to the order it was issued against.". On
  PO-DEMO-11 the three say supplier, and receipt.
- **MC-4502** *(R6, R7)* New order's two lists. As the demo Owner, Raise
  an order and open Customer or supplier: every partner in use in one run
  by name, no heading, 明德药房 between Lakeshore Packaging and Northside
  Pharmacy by its pinyin. Choose
  Selling and open Customer: Customers, Northside Pharmacy, Harbour Health
  and 明德药房 among them, by name; then one last row, Other partners with
  its count. Tap it: the rest are listed under Other partners, Cascade
  Botanicals and Lakeshore Packaging among them, and the list stays open.
  Close it, reach the row by the arrow keys and press Enter: the same,
  the keyboard on the first of them, nothing chosen. Choose Buying and
  open Supplier: Suppliers, Cascade Botanicals and Lakeshore Packaging
  among them, Northside in Other partners. Type `cas`: Cascade Botanicals
  under Suppliers, Cascadia Natural Grocers under Other partners, nothing
  folded. Old Mill Herbs, retired, is never listed. With VoiceOver each
  group is read by its heading, and the folded row as Other partners, its
  count, collapsed. In Français: Clients, Fournisseurs, Autres
  partenaires; in 中文: 客户, 供应商, 其他合作伙伴.
- **MC-4503** *(R9)* The quiet line. As the demo Owner, Raise an order,
  Selling: open Other partners and choose Prospect Health Foods: under the
  field, grey, "Not one of your customers yet. This would be a first sale
  to them."; choose Lakeshore Packaging: "A supplier, not one of your
  customers yet. This would be a first sale to them.". Raise it with an
  item and a quantity: the draft is saved. Raise another, Buying, with
  Northside Pharmacy: "A customer, not one of your suppliers yet. This
  would be a first purchase from them."; with Prospect: "Not one of your
  suppliers yet. This would be a first purchase from them."; with Cascade
  Botanicals: no line. Change the direction with Cascade chosen: the line
  comes and goes with it. In Français: "Un fournisseur, pas encore l’un de
  vos clients. Ce serait une première vente à ce partenaire."; in 中文:
  "对方是供应商，但还不是您的客户。这将是首次卖给对方。".
- **MC-4504** *(R10; #458's 31, #607)* New order says what is missing.
  As the demo Owner, Raise an order and press Raise as draft at once: it
  is never greyed, and nothing is saved. Under Direction, "Choose Selling
  or Buying."; under Customer or supplier, outlined in red, "Choose a
  customer or supplier."; under the first line's Item, "Add an item and
  its quantity."; focus on Selling. Choose Buying: Direction's words go,
  and the field, now Supplier, reads "Choose a supplier."; the item's
  stay. Choose a supplier: its words go. Choose an item and press it
  again: the words move under the first line's Quantity, outlined in red,
  and focus goes there. Type a
  quantity of 1,000 and press it: refused above the form, as before;
  type 1000: the button reads Raising… while it saves, and the order
  opens. A screen reader hears each field's words with it and the field
  as invalid. In Français: "Choisissez un client ou un fournisseur.",
  "Ajoutez un article et sa quantité."; in 中文: "请选择客户或供应商。",
  "请添加物品及其数量。".
- **MC-4505** *(R7, R10)* The return with no purchase. As the demo
  Owner, on Inventory, Receive stock… 5 of SE-200MCG as a new lot, Which
  delivery is this? Not on an order, Why Other, From Prospect Health
  Foods; then that lot's Stock row's Actions › Return to supplier…:
  Supplier reads Prospect Health Foods, "First in the list: whoever this
  stock was received from."; opened, Prospect Health Foods first with no
  heading, then Suppliers, Cascade Botanicals, Lakeshore Packaging and
  Precision Encapsulation Ltd. among them, by name, then the row Other
  partners with its count, Northside Pharmacy behind it. Clear Supplier
  and press Raise return: under it, outlined in red, "Choose the supplier
  the goods go back to.", focus on it, nothing raised; choose one and its
  words go, the quantity's staying. Type a quantity: its words go. A
  screen reader hears Supplier as invalid, its words with it. In
  Français: Fournisseurs, Autres partenaires; in 中文: 供应商,
  其他合作伙伴.
- **MC-4506** *(R7)* Send a sample. As the demo Owner, on Inventory, a
  row's Actions › Send sample…, open Given to: Customers, Northside
  Pharmacy, Harbour Health and 明德药房 among them, by name, then the row
  Other partners with its count, Cascade Botanicals behind it; Old Mill
  Herbs, retired, is never listed. "Optional. Recorded so a recall can
  find it." stays under it, and Send works with nobody chosen. In
  Français: Clients; in 中文: 客户.
- **MC-4507** *(R7)* Receive stock's From. As the demo Owner, on
  Inventory, Receive stock…, choose an item with nothing ordered and open
  From before Why: every partner in use in one run by name, no heading.
  Choose Why Returned and open From: Customers, Northside Pharmacy and
  Harbour Health among them, then the row Other partners with its count,
  Cascade Botanicals behind it. Choose Opening stock, A sample or Other:
  Suppliers first, Cascade Botanicals and Lakeshore Packaging among them,
  Northside Pharmacy behind Other partners. A partner chosen stays chosen
  when Why changes. "Optional. Who it came from, so the lot traces to
  them." stays under it. In Français: Clients, Fournisseurs; in 中文: 客户,
  供应商.
- **MC-4508** *(R7)* Plan a run's Contract manufacturer. As the demo
  Owner, on Production, Plan a run and open Contract manufacturer: We
  make it ourselves first, then Suppliers, Precision Encapsulation Ltd.
  and Cascade Botanicals among them, by name, then the row Other partners
  with its count, Northside Pharmacy behind it. Type `pre`: Precision
  Encapsulation Ltd. under Suppliers, We make it ourselves still first.
  A reader without `partners.view` finds it greyed on We make it
  ourselves, as before. In Français: Fournisseurs; in 中文: 供应商.
- **MC-4509** *(R4)* A partner's marks. As the demo Owner, on Partners,
  Add partner and press it at once: "Give it a name." under Name, in
  red, focus there, no browser bubble (Donnez-lui un nom.; 请填写名称。);
  Edit a partner, empty Name and Save: the same. Then under Tax ID, They are, with two ticks, A customer, "We
  sell to them.", and A supplier, "We buy from them, or they make goods
  for us.", then "Optional. A mark only puts them first in the lists;
  anyone can still be chosen.", which a screen reader reads with They
  are; nothing else says there is nothing to pick. Add Westside
  Apothecary with A customer ticked: "Added “Westside Apothecary”."
  (« Westside Apothecary » ajouté.; 已添加“Westside Apothecary”。), and
  its page opens, Customer beside its name; Back returns to Partners, its row reading
  Customer. Raise an order, Selling, and open Customer: Westside
  Apothecary is among Customers at once. On its page, Edit shows A
  customer ticked; untick it and Save: the label goes, and its History
  says Customer, from Yes to No, below Partner created with Customer Yes
  and Supplier No. In Français: Ce
  partenaire est, Un client, "Nous lui vendons.", Un fournisseur; in 中文:
  这个合作伙伴是, 客户, "我们卖给对方。", 供应商.
- **MC-4510** *(R4, R11)* A label an order gives. As the demo Owner,
  open Northside Pharmacy, which nobody ticked: Customer beside its name,
  from its confirmed sales. Edit: A customer is not ticked, and under the
  ticks "Counts as a customer already: a confirmed sale names them.",
  read with A customer by a screen reader; tick it and the line goes;
  Cancel. Precision Encapsulation Ltd.'s page reads Supplier, from its
  purchases, and its Edit says "Counts as a supplier already: a confirmed
  purchase or a run names them."; so does Okanagan Capsule Works', which
  only the planned run OKANAGAN-WO-1 names, no order and no tick.
  Kitsilano Wellness Studio's page reads Customer, which only its
  confirmed sample SO-DEMO-14 gives, and its Edit says the customer line
  with the tick off. Burnaby Herbal Exchange's reads Customer and
  Supplier, from SO-DEMO-16 and PO-DEMO-19, and its Edit says both lines,
  each under its tick. Prospect Health Foods' page reads neither, and nor
  do the Coopérative des pharmacies indépendantes du Bas-Saint-Laurent's,
  whose only order is a draft, Davie Village Pharmacy's, whose sale was
  confirmed and then cancelled, and Abbotsford Contract Packaging's, whose
  run was cancelled: their Edit says neither line, and Help's Partners
  guide, in each language, says an order still a draft, or an order or a
  run cancelled since, counts for nothing. Granville Island
  Apothecary reads Customer and Fraser Valley Labels Supplier, each ticked
  by hand with no order naming it: their Edit shows the tick on and says
  neither line. In Français: "Compte déjà comme
  client : une vente confirmée est à son nom."; in 中文:
  "已算作客户：有已确认的销售订单卖给对方。".
- **MC-4511** *(R12)* Partners' labels and filter. As the demo Owner, on
  Partners, the column Counts as reads Customer for Northside
  Pharmacy, Granville Island Apothecary and Kitsilano Wellness Studio,
  Supplier for Lakeshore Packaging, Fraser Valley Labels and Okanagan
  Capsule Works, both, Customer and Supplier, for Burnaby Herbal Exchange,
  and a dash for Prospect Health Foods, Davie Village Pharmacy and
  Abbotsford Contract Packaging. Press Customers: only the customers,
  Granville Island Apothecary, Kitsilano Wellness Studio and Burnaby Herbal
  Exchange among them, and Lakeshore, Davie Village Pharmacy and
  Abbotsford Contract Packaging gone, and
  the address ends `?kind=customer`; reload: still Customers. Press
  Suppliers: only the suppliers, Burnaby Herbal Exchange among them as it
  was among the customers, Customers no longer pressed; press it again:
  everyone. With Customers pressed and `north` typed, Export: the
  file holds the rows the list shows, Customer Yes on each. Pressed, a
  chip "Customers ×" shows under the row, and its × takes it off. Pressed
  with Retired too, a filter leaving nobody says "No partners match:
  Customers and Retired." with Show all partners, which clears both and
  lists everyone. In Français: Clients, Fournisseurs, Compte comme;
  in 中文: 客户, 供应商, 算作.
- **MC-4512** *(#818's second review, B)* Days left refused at its
  field, in each browser: Chrome, Safari and Firefox, at least. As the
  demo Owner, open Harbour Health, Edit, and type 3e in Days left needed
  on a lot, then Save: "Type a whole number from 1 to 3650, or leave it
  empty." under the field, outlined in red, focus there, the dialog open
  and nothing saved. The same for 0, 3651 and 1.5. Type 30 and Save:
  saved, the page reading 30 days; Edit, empty it and Save: none again.
  In Français « Saisissez un nombre entier de 1 à 3650, ou laissez-le
  vide. »; in 中文 请输入 1 到 3650 之间的整数，或留空。
- **MC-4513** *(#818's second review, C)* A date typed in part refused at
  Expected, in each browser: Chrome, Safari and Firefox, at least. As the
  demo Owner, Raise an order: Buying, a supplier, an item and a quantity;
  in Expected type the month alone and press Tab, then Raise as draft:
  "Type the whole date, or leave it empty." under Expected, outlined in
  red, focus there, nothing raised. Clear the date, Backspace on each
  part (Safari keeps a part otherwise), and Raise as draft: the draft
  opens with no Expected date; typed whole instead, it opens with it. In
  Français « Saisissez la date en entier, ou laissez-la vide. »; in
  中文 请填写完整的日期，或留空。

## 46. Goods with another party (ADR-099)

The demo's lent records hold goods at a place made for whoever holds
them: one for each of five partners, and one for our own people.

- **MC-4601** *(ADR-099, R1)* Locations lists the places made for goods
  lent apart. As the demo Owner, open Locations: below the tree, a
  heading With others, the line "A lent record or a consignment record
  makes these places the first time goods go to whoever holds them.
  Their goods move only on such a record, in Lent and borrowed.", and a
  row for each, "With" its
  partner's name, and With our own people. None has Edit, Address or Add
  inside, and none is in the tree above. Edit Main and open Inside:
  neither is offered. In Français: Chez des tiers, Chez
  {partner}, Chez notre personnel; in 中文: 在对方处, 在 {partner} 处,
  在本公司人员处.
- **MC-4602** *(R1, #631)* No picker offers them; the two filters do,
  apart. As the demo Owner, open each place picker and find neither
  "With" place, nor the partner's name alone: Receive stock's Into, a
  Stock row's Move… To and Count it in, an order's Receive, Ship from,
  Take a return's Put it in (on the order and on an RMA), New order's
  and Edit's Deliver to, Raise RMA's and an RMA's Send back to, Plan a
  run's Made at, Release's Pick components from. Open Stock's Location
  filter: our places under each warehouse, then With others last, with
  both. Choose the partner's: the address keeps it, the chip reads "With
  {partner}", and the line above the list "Showing what is with
  {partner}. Free and Held count every place, since a sale is not held
  on a shelf."; Receive stock then opens with Into empty. Movements'
  Location filter has the same group, its chip "Location: With our own
  people" once that is chosen.
- **MC-4603** *(S3a)* A place made for goods lent is no site of our
  own. Register a new organization, add one site, Main, and lend goods
  from it to a partner: Raise an order, Buying, and Deliver to still
  starts at Main, with Not chosen and Main the only choices.
- **MC-4604** *(S16a)* Home's Lent and borrowed · Lent waits hidden. As
  the demo Owner, open Customise Home: Lent and borrowed · Lent is listed
  after Waiting for the supplier, hidden. Show it and press Done: the
  tile's figure is the list's with Lent chosen, "4 · 1 late" in the demo,
  LN-000004, still to hand over, not counted; in an organization with
  nothing lent it reads "Nothing lent". In Français: Prêts et emprunts · Prêté, « Rien de
  prêté »; in 中文: 借出与借入 · 借出中, 没有借出中的货. Hide it again.
- **MC-4605** *(R10)* Movements says what a lent record's moves did.
  With a record handed over, taken back in part, and that take-back
  undone, open Movements: the hand-over reads Moved: lent, the
  take-back Moved: taken back, its undo Moved: take-back undone, each
  From → to naming the holder's place; a close undone reads Corrected:
  close undone. Export: the Reason column says the same. In 中文: 借出,
  已取回, 已撤回取回, 已撤回结清.
- **MC-4606** *(R10, S14a)* The top bar's search, Recently opened and
  Movements know a lent record. With the demo's LN-000002, lent to
  Okanagan Capsule Works, the holder's own number REP-4471 kept on it,
  and LN-000003, lent to our own people: type the first's LN- number in the top bar's search. Under
  Lent records, the number, Okanagan Capsule Works on its second line, and Show all
  in Lent and borrowed, which opens the list with the number searched;
  REP-4471 finds it too, and the second's number has the words
  saying who of our people holds it. Open the first, then Home:
  Recently opened's first row reads Okanagan Capsule Works, "LN-… · Lent record",
  and opens the record. On Movements, the hand-over's For is the
  record's number, a link to its page. A role without See what is on
  hand and where finds no lent record. In Français: Bons de prêt, Bon de
  prêt; in 中文: 借出单.
- **MC-4607** *(R7, R10, S16a)* The top bar's search, Recently opened
  and Home know a borrowed record. With the demo's BW-000001, borrowed
  from Pacific Extracts, its own number Loan 7731 kept on it: type its BW- number in the top
  bar's search. Under Borrowed records, the number, Pacific Extracts on its
  second line, and Show all in Lent and borrowed, which opens its
  Borrowed tab with the number searched; Loan 7731 finds it too. Open it, then
  Home: Recently opened's first row reads Pacific Extracts, "BW-… · Borrowed
  record". Open Customise Home: Lent and
  borrowed · Borrowed is listed after Lent and borrowed · Lent, hidden;
  shown, its figure is the Borrowed tab's with Borrowed chosen, "2 · 1
  late" in the demo; in an organization with nothing borrowed it reads
  "Nothing borrowed". A role
  without See what is on hand and where finds no borrowed record. In
  Français: Bons d’emprunt, Bon d’emprunt, Emprunté, « Rien
  d’emprunté »; in 中文: 借入单, 借入中, 没有借入的货.
- **MC-4608** *(R9, E5)* Goods on loan, the paper that travels with lent
  goods, opened by Print on the record's page. As
  the demo Owner, raise a record for a partner with an address, For a
  show, with their reference, a contact and a note, an item by lot and
  one without, and press Print: a new tab opens Goods on loan
  and its LN- number, the day it was raised and Your reference; From,
  the organization; Held by, the partner at its address and the
  contact; Why, For a show; Expected back, the day; each item with its
  code in grey under it and how many, with its unit, and no lot yet;
  the note; the boxed line "These goods remain the property of …
  They are lent, not sold, and are to be given back by the day above.";
  Handed over by and Received by, each with Name in print, Signature and
  Date; no price anywhere. Hand it over with Received by typed, and open
  it again: From names the site the goods left from, at its address, a
  row for each lot with its expiry and Lent, and the name typed on
  Received by's line. Take part back, and open it again: Back and Still
  with you beside each row. A cancelled record reads CANCELLED, with no
  boxed line and no signing block. Set the partner's documents to 中文
  then English: each label in both, 借出单 / Goods on loan, 持有方 /
  Held by, 仍在贵处 / Still with you, each value once, every date like
  2026-12-05; a record held by our own people prints their words under
  Held by, in the organization's document language. A role with See
  what is on hand and where alone opens it; a role without gets a page
  saying so, with Back to the record; an unknown id's page reads "This
  record doesn't exist", 该单据不存在, never naming a kind (CS47a). In Français: Marchandises prêtées,
  Prêteur, Détenu par, Retour prévu, Repris, Encore chez vous.
- **MC-4609** *(R6, R8)* Lent and borrowed lists the records, the
  longest late first. As the demo Owner, the side menu's Lent and
  borrowed sits after Returns; a role without See what is on hand and
  where has none. It opens on Lent: Number, Held by, Why, Still with
  them, Expected back and Status, a late record's day with "3 days late"
  in red and, once its day moved, "moved twice" under it; a record part
  back reads Partly back; one with our own people, "Our own people ·"
  and their words; one to hand over, "8 each to hand over"; units never
  added, "5 each, 2 items". The quick filters All, Late, Due back within
  7 days, To hand over, Lent, Closed and Cancelled each say how many
  records; press Late: the late ones alone, the address `?status=late`,
  kept after opening a row and pressing Back, the row in view. Search an
  item's code, a lot or the holder; choose Raised's days: a chip
  "Raised: …", its × clears it. Export downloads what the filters keep.
  Under the list, "2 records", or "Showing 25 of 40 records" with Show
  25 more. Choose Borrowed: the filters are left behind; From, Why,
  Still here, Give back by and Status, its quick filters Late and Due to
  give back within 7 days. With nothing lent: "Nothing is lent yet.
  When goods go to a customer, a show or a repair shop, record them
  here, and you will see what is late."; a filter with none, "No lent
  records match: Late." and Clear filters. At 390 px each record is a
  card, the filters behind Filters. In Français: Prêts et emprunts,
  Prêtés, Empruntés, Détenu par, Encore chez eux, « 3 jours de
  retard »; in 中文: 借出与借入, 借出, 借入, 持有方, 仍在对方处, 逾期
  3 天, 已改期 2 次, 7 天内应取回.
- **MC-4610** *(R6, S16a)* Home's panel of what is late counts late
  lent and borrowed records. With a lent record late and a borrowed
  record late, open Home: the red panel reads "1 lent record late back"
  and "1 borrowed record late to give back", each its own line; the
  first opens Lent and borrowed with Late chosen, the second its
  Borrowed tab with Late chosen, and Back returns Home. Show both tiles
  in Customise Home: they read "4 · 1 late" and "2 · 1 late" in the demo,
  and each opens its tab with its status chosen. Hide them again: under the panel, "Lent and borrowed ·
  Lent is hidden; its 1 late record still shows here", and the same for
  Borrowed. In 中文: 1 张逾期未取回的借出单, 1 张逾期未归还的借入单.
- **MC-4611** *(R2; ADR-099's table, rows 1 to 5)* Lend raises a record
  of items and quantities, and nothing moves. As the demo Owner, open
  Lent and borrowed and press Lend…: the dialog opens with focus on Held
  by's first choice, A customer or supplier; Escape returns focus to
  Lend…. Choose a customer, For a show, a day ten days ahead ("In 10
  days" under it), a contact and an item: Free now beside it reads
  Stock's Free for that item. Type more than that: one amber line, "Only
  … are free now. It can still be raised: what is on the shelf at
  hand-over decides." Press Raise: the record's page opens with focus on
  its LN- number, the message "Raised LN-…. Nothing has moved yet.",
  and Stock's figures for the item are unchanged. Press Lend… again and
  press Raise with nothing chosen, a day already past and the same item
  on two lines: "Choose who holds the goods." under the customer, with
  focus there; "Choose today or a later day." under Expected back; "… is
  on this record already. Put all of it on one line." under the second
  item; nothing raised. A retired partner is not offered. Choose "Our
  own people, at a show or on the road": Who and where, required, in
  its place. In Stock, a code opened, a row's Actions offers Lend…
  after Move…, and a lot's page has Lend…: each opens the dialog with
  the item filled in, Cancel returning to the row or the button. A role
  without Move stock sees no Lend…; the list's empty state says "Your
  role does not include lending goods." and whom to ask. In Français:
  Prêter…, Un client ou un fournisseur, Libre maintenant, Établir; in
  中文: 借出…, 客户或供应商, 当前可分配, 开借出单.
- **MC-4612** *(R2, R3, R8)* A lent record's page. To hand over: its
  number with To hand over, the holder as a link to the partner, why and
  who raised it when; Held by, Why, Expected back, Contact and Their
  reference; each item with how many and Free now, "More than is free
  now" where it is; History, "Raised · …"; History, Print, Cancel
  record, Edit and Hand over…. Edit opens the Lend dialog with the
  record's fields, "Edit LN-…", and saves them. Cancel record asks
  "Cancel LN-…?", Keep the record or Cancel record; cancelled, the page
  reads Cancelled with no Print. Handed over: Lent, and once past its
  day "3 days late" beside the number as on the list; Handed over with
  the day and who, Received by with Change, which corrects it; each lot
  a row with its expiry, Lent, Back, Closed and Still with them, a lot
  that expires before the day back with the amber chip "Expires before
  it is due back"; History newest first, each day moved with its
  reason, each take-back and close. A role with See what is on hand and
  where alone sees no Edit, Cancel or Hand over…, and "Your role does
  not include lending goods or handing them over." with whom to ask. An
  unknown id reads "This record doesn't exist" (该单据不存在, « Ce bon
  n'existe pas ») with a link to Lent and borrowed. In 中文: 待交出, 持有方, 预计取回日, 接收人, 历史.
- **MC-4613** *(R3, S6a, S8a, S11a, S27a, S32a, S34a, E3, E4; the
  table's rows 6 to 8)* Hand over chooses the lots and shelves. On a
  record to hand over, press Hand over…: focus on Take from, the place
  that hands over the most chosen already, its lots proposed, with no
  grey bars once it has opened; open Take from: only the places that
  hold some of the record, each with "{item} {count} of {quantity}" for
  what it can hand over, the first "· hands over the most"; of two that
  hand over as much, the shelf before its site; a site read "… · whole
  site" where two or more shelves inside it hold some; then under By
  hand only a place holding only expired lots, or lots that do not last
  until the day back, and a place not available as "… (not available)",
  each "{item} {count}, by hand only"; and under the list "Only places
  that hold these goods are listed. {count} others hold none."; Escape
  returns focus to Hand over…. Lend an item no place
  holds and press Hand over…: "Nothing on this record can be handed
  over: no place holds any of it.", no list and Hand over off. Take
  from's label shows whole, not cut at the dialog's top. Each line
  lists the lots proposed, earliest expiry first, with their shelf, On
  the shelf and Take; a lot that expires before the day expected back
  reads "Not proposed: … expires …, before it is due back on ….", an
  expired lot "Not proposed: … has expired. …". Where too few last:
  "Only 5 of 12 last until …. Choose the other 7 by hand.", and Hand
  over is refused at that line, focus on it, nothing moved. Press Choose
  the lots by hand: Ship's lot table, every lot there, expired ones
  too; type a quantity for a lot that expires before the day back: one
  amber line, "… expires on …, before it is due back on …. It can still
  go." Type Received by and press Hand over: the page reads Lent, focus
  on its number, "Handed over LN-…. The goods are now with …."; Stock
  shows the shelf lower and the holder's place higher, On hand
  unchanged. With stock held for a confirmed sale, Hand over is refused
  under the line it names, saying how many can go and the order in the
  way, nothing moved. Print the paper opens Goods on loan in a new tab.
  In 中文: 交出…, 从哪里取货, · 可交出最多, 可交出 …，共 …, （不可发货）,
  手动选择批次, 未建议：… 有效期至 …，早于预计取回日 …。, 取回前过期.
- **MC-4614** *(R4, E1; the table's rows 10 to 12)* Take back records
  what is back. On a lent record, press Take back…: a row for each lot
  still with the holder, "… · lot … · 4 still with them", focus on the
  first "How many are back"; Escape returns focus to Take back…. Type
  more than is still with them and press Take back: "Only 4 are still
  with them. Take back no more than that." under it, with focus there,
  nothing moved. Type 3 and choose Damaged: Put it changes to the place
  marked not available, "Not available, so it cannot be shipped by
  mistake.", and What is wrong is required. Leave another row empty and
  press Take back: the page reads Partly back with focus on its number,
  "Taken back on LN-….", Back and Still with them changed, History
  "Took back 3 of …, damaged"; Stock shows the 3 at that place and the
  holder's place lower, On hand unchanged. Take back the rest: the
  record reads Closed. In 中文: 取回…, 这次取回多少, 完好, 损坏, 放到.
- **MC-4615** *(R3, R4, E11; the table's rows 9 and 13)* The undos,
  under More. On a lent record partly back, press More: Move the day…,
  Close what will not come back…, Undo the last take-back with its day
  and what it moved beneath it, and Undo hand-over greyed, "Not once
  goods are back", still reached by the arrow keys. Choose Undo the last
  take-back: it asks Why first; Undo with nothing typed says "Say why it
  is undone." under it. Type a reason and undo: the page's figures read
  as before the take-back, focus on its number, "Take-back undone. The
  goods are with … again." On a record lent with nothing back, Undo
  hand-over asks Why, and the record reads To hand over with each lot on
  its shelf again. In 中文: 更多, 撤回上次取回, 撤回交出,
  已有货取回后不能撤回.
- **MC-4616** *(R5; the table's rows 14 and 15)* Close what will not
  come back. As the demo Owner, on a lent record, More, then Close what
  will not come back…: a row for each lot still with the holder, focus
  on the first quantity; Escape returns focus to More. Type 1 and press
  Close: "Choose what happened to it."; choose Lost, written off: "Say
  what happened, such as “Lost in transit”." under What happened.
  Type it and close: the page reads Closed 1 on that lot, focus on its
  number; Stock's On hand and Stock value fall by 1 at its cost;
  Movements names the record. More, then Undo the last close, with a
  reason: the 1 is with the holder again and Stock value as before.
  Handed out, as a sample needs no note. A role with Move stock but not
  Correct counts sees no Close and no Undo the last close, and "Your
  role does not include closing goods that will not come back." with
  whom to ask; one with See what is on hand alone sees neither Take
  back… nor More, and "Your role does not include taking goods back or
  moving their day." In 中文: 结清未取回的…, 丢失，核销, 已送出，作为样品,
  撤回上次结清.
- **MC-4617** *(R6, S12a; the table's row 16)* Move the day. On a lent
  record with a lot that expires in a few weeks, More, then Move the
  day…: focus on New day expected back, "Expected back on … until now."
  under it. Choose a day after the lot's expiry: at once one amber line,
  "… expires on …, before the new day back, ….", and nothing refused.
  Press Move the day with no Why: "Say why the day moves, …" under it;
  type one and save: the page's Expected back reads the new day, "moved
  once" under it, the late chip read again, History "Expected back
  moved from … to …: “…”". A day already past or the day it has is
  refused under the day. In 中文: 改期…, 新的预计取回日, 有效期至 …，早于新的预计取回日 ….
- **MC-4618** *(R7, A6, E6; the table's rows 21 and 22)* Record
  borrowed goods. On Lent and borrowed's Borrowed tab, press Record
  borrowed goods…: focus on From; Escape returns focus to the button.
  Press Record with nothing typed: "Choose whose goods they are.", "Choose
  why the goods are here." and "Choose the day to give the goods back."
  each under its field, focus on From, nothing saved. A retired partner
  is not offered. Choose a supplier, To use, a day next month; type
  "Moisture analyser, model MA-50" under What, 1, and "SN 48-2231" under
  Lot or serial; Kept at offers our own places, none made for goods lent.
  Add another line, choose An item of yours and an item, and 2. Record:
  the record's page opens at its BW- number, "Recorded BW-…. Nothing has
  entered stock."; Stock's On hand and Stock value for that item are as
  before. The browser's Back returns to the list. A role with See what is
  on hand alone sees no Record borrowed goods…, and, while nothing is
  borrowed, "Your role does not include recording borrowed goods." with
  whom to ask. In 中文: 登记借入…, 出借方, 存放位置, 批次或序列号, 到货时的状况.
- **MC-4619** *(R7; the table's row 23)* A borrowed record's page and
  Give back. Open the record from MC-4618: its number, Borrowed, the
  owner as a link, why and who recorded it; Give back by, Condition on
  arrival, Their reference and Contact; the table "What, Borrowed, Given
  back, Lost or damaged, Still here", "SN 48-2231 · kept at Main › …"
  under the analyser, and "Not yours: not in Stock, On hand or Stock
  value." Press Give back…: a row for each line still here, focus on the
  first "How many go back". Type 3 on the item's row and press Give back:
  "Only 2 are still here. Choose no more than that." under it, nothing
  saved. Type 1: the page reads Given back 1, focus on its number,
  History "Gave back 1 of …". Give back the rest: the record reads
  Closed, and Give back… is gone. A record past its day reads "… days
  late" in its header. In 中文: 归还…, 这次归还多少, 已归还, 仍在我方.
- **MC-4620** *(R7, E6, A3; the table's row 24)* Lost or damaged here.
  As the demo Owner, on a borrowed record, More, then Lost or damaged
  here…: a row for each line still here, focus on the first How many.
  Type 1 and press Save: "Say what happened, …" under What happened and
  "Choose the day … was told." under Owner told on, nothing saved; a day
  after today is refused too. Type what happened and today: the page
  reads Lost or damaged 1, History "Lost or damaged here, 1 of …: “…”;
  owner told …". A role with Move stock but not Correct counts sees no
  Lost or damaged here… under More, and "Your role does not include
  recording borrowed goods lost or damaged here." with whom to ask; one with See what is on hand alone
  sees no Give back… either, and "Your role does not include giving
  borrowed goods back." In 中文: 在我方丢失或损坏…, 发生了什么, 告知物主的日期.
- **MC-4621** *(R10, D3a, S5a, F61; #646)* Stock reads lent goods as
  with the holder. As the demo Owner, with a record lent to a partner,
  open Stock and the lent item's row: under On hand on a phone, and on
  its Where it stands, "… not usable: …, … lent", each part with its
  quantity. Open its places: the holder's reads "With {partner}", "Lent
  on LN-…" beneath it as a link to the record, never "Not usable: a
  place not available"; its lots' button reads "… show the lots with
  {partner} on LN-…", and each lot's row has no Actions but "Take
  it back on LN-… first", the number a link to the record unless the
  row's own "Lent on LN-…" links it already: one link to a record a row.
  The Lot view and the item's By place and lot read the
  same; our own people's place reads "With our own people" and "LN-… ·
  {who and where}". Edit lot details on that lot, from another place's
  row: "… with {partner}, lent on LN-…", never "at With …". In 中文: 在
  {partner} 处, 借出单 LN-…, 请先在 LN-… 上取回, 借出中.
- **MC-4622** *(R10)* A recall finds who holds a lent lot. Open a lent
  lot's page: Where it is now reads "With {partner}", "Lent on LN-…" as a
  link, and "Contact on LN-…: {contact}" where the record keeps one.
- **MC-4623** *(S4a, S7a)* Reorder names lent stock it leaves out. The
  demo has no reorder point on a lent item: on Inventory's Reorder press
  Add reorder point for GUM-VC-60, lent on LN-000005, and save any point.
  Open Reorder and the item's row: beside "… left out as expired", "… left out as lent, the first due
  back {day}"; with that day past, "… left out as lent, late back since
  {day}". Its Usable and Position are as before the loan's day changed.
  In 中文: 已排除借出库存 …，最早预计 … 取回; 已排除借出库存 …，自 … 起逾期未取回.
- **MC-4624** *(S5a)* A lot that expires while lent is still expired
  stock. With the demo's record whose lot expires before its day back,
  once that lot has expired: Home's Expiring soon counts it among the
  expired, Stock's Expired lists the item, and its lot's row, With
  {partner}, says "Take it back on LN-… first", the number a link to
  the record, with no Actions (review 37).
- **MC-4625** *(S2a, F61)* Start tracking lots names goods lent. On an
  item not tracked by lot with some lent, open Start tracking lots…:
  each place "… at {place}", the holder's "… with {partner}, lent on
  LN-…", and "The goods on LN-… go into it too, and each record will
  name the lot." Cancel. In 中文: LN-… 上的货也放进这个批次，单上记为该批次。
- **MC-4626** *(R10)* Movements and the top bar find a lent record. In
  Movements' Find an item, lot or order, type a lent record's number:
  under Lent records, "LN-… · {holder} · Lent"; choose it: the chip
  "Lent record: LN-…", only its moves, In and Out. Choose the holder's
  place in Location with one item chosen: "In, Out and Balance count
  what is with {partner} alone." The top bar's search says a lent or
  borrowed record's status after its holder. Settings, Numbering lists
  Lent records (LN-) and Borrowed records (BW-) after Supplier returns.
- **MC-4627** *(R10; #307's 21)* A partner holding goods is not retired.
  On a partner with a record lent to it, Edit, turn off In use and Save:
  "{partner} still holds goods lent on LN-…: take them back, or close
  what will not come back, on each record. Then retire {partner}.", the
  partner still in use; with a borrowed record from it too, the message
  names that record as well. Take the goods back and give theirs back:
  it retires.
- **MC-4628** *(D7a, S18a)* Lend… from a lot's page asks for that lot,
  and Hand over proposes it first. As the demo Owner, open a lot that
  holds 5 at a site while another lot of the same item expires sooner,
  and press Lend…: the item is filled in and "Asked for: lot …" stands
  under its line. Choose a customer, why, a day and 8, and Raise: the
  record's line says "Asked for: lot …" and the lot still holds its 5.
  Press Hand over…: that lot is first, "· asked for" beside it, taking
  5, the other lot 3, and one grey line "…, asked for, has only 5 at ….
  The other 3 are proposed from other lots."; Hand over moves both. With
  a lot whose day is before the day back, it is proposed all the same
  with the amber line "… expires on …, before it is due back on …. It
  can still go."; choosing Take from where the lot is not, the usual
  proposal and "…, asked for, is no longer at …. The lots above are
  proposed in its place." Edit a record to hand over and press Remove
  beside the lot asked for, then Save: the line no longer asks for it.
  In Français: Lot demandé, · demandé, Retirer; in 中文: 指定批次,
  · 指定, 移除.
- **MC-4629** *(R7; S19a; the v5 board's part ③)* A borrowed record's
  Edit…. As the demo Owner, on a borrowed record with nothing given
  back, More: Edit…, Move the day…, Lost or damaged here… and Cancel
  record…. Choose Edit…: "Edit BW-…", every field filled in but Give
  back by, which is not there. Change the owner, a line's How many and
  add a line, and Save: "Borrowed record saved.", the page reads the
  change, focus on its number. Give back 1, then Edit… again: one line
  says only the contact, their reference and the note can change, and
  only those three are there, focus on Their reference; change the note
  and Save. Give back the rest: More offers no Edit…. In 中文: 修改…,
  借入单已保存。
- **MC-4630** *(R7, E8; S19a)* Move the day… and Cancel record… on a
  borrowed record. On a borrowed record late to give back, More, then
  Move the day…: focus on New day to give back, "To give back by …
  until now." under it. Press Move the day with nothing: "Choose the
  new day to give back." and "Say why the day moves, …", nothing saved;
  choose a day next week and a why, and save: the late chip goes, "moved
  once" under Give back by, History "Give back by moved from … to …:
  “…”", and Home's Borrowed tile and the tab's Late each count one less.
  With something given back, More shows Cancel record… greyed, "Not
  after anything is given back", and pressing it does nothing. Undo
  that give-back (MC-4631), then Cancel record…: "Cancel BW-…?"; press
  Cancel record with no Why: "Say why it is cancelled.", nothing saved;
  type one: the record reads Cancelled, History "Cancelled: “…”", no
  Give back… and no More, and the Borrowed tab lists it under Cancelled.
  In 中文: 改期…, 新的应归还日, 取消借入单…, 已有归还后不能取消.
- **MC-4631** *(R7; S19a)* The borrowed record's two undos. On a
  borrowed record with two give-backs and one part lost or damaged,
  More: "Undo the last give-back" with the last give-back's day and what
  under it, and "Undo lost or damaged" with its own. Choose Undo the last
  give-back and press it with no Why: "Say why it is undone.", nothing
  saved; type one: Given back and Still here read as before it, History
  "Give-back undone, …: “…”", focus on the record's number, and More now
  names the give-back before it. On a record closed by its last
  give-back, the undo reads it Borrowed again and it is back on Home's
  Borrowed tile. Undo lost or damaged reads Lost or damaged as before
  it. A role with Move stock but not Correct counts sees no Undo lost or
  damaged. In 中文: 撤回上次归还, 撤回丢失或损坏, 已撤回归还.
- **MC-4632** *(ADR-099, R11)* Help for Lent and borrowed, and the
  lines in Inventory's guide. As the demo Owner, open Lent and borrowed
  and press Help: its own guide, Lent and borrowed, opens, naming Lent
  and Borrowed in its first paragraph, with Lend goods, Hand over, Take
  goods back, Close what will not come back, Move the day, and late,
  Undo, Borrowed goods, Read the list, What other screens say, Words
  you'll meet and If something is refused. Every word in bold is on the
  screen under that name: Lend…, Held by, Customer or supplier, Who and
  where, To try or use, Expected back, Free now, Raise, Hand over…, Take
  from, Choose the lots by hand, Received by, Take back…, Condition,
  Close what will not come back…, Lost, written off, Move the day…,
  Undo hand-over, Record borrowed goods…, Give back…, Lost or damaged
  here…, Owner told on, Late. Press its links:
  Inventory, Locations, Trace a lot and Partners open at their guides.
  With nothing lent, and then with nothing borrowed, as a new
  organization, each empty state has Learn more beside its button: the
  first opens Help at Lend goods, the second at Borrowed goods. On
  Inventory, Help's Read the stock says goods lent read With the holder
  and their row has no actions, only a line naming the record to take
  them back on, a link to it; Move, ship or correct
  lists Lend… in a place's and a lot's row and what it does; Reorder
  points says an item may turn low while its goods are out and the row
  says how many it left out as lent; If something is refused says goods
  lent move only on their record. In Français the guides are Prêts et
  emprunts and Inventaire, with a no-break space before each colon; in
  中文 借出与借入 and 库存. Read the glossary's Lent and borrowed section
  against each language's page: 借出单 and 借入单, 取回 for lent goods
  and 归还 for borrowed, never 收回, and 预计取回日 and 应归还日 for the
  days, never 到期.
- **MC-4633** *(ADR-099, Q4b, R14)* Raise and hand over now, one save.
  As the demo Owner, open Lent and borrowed and press Lend…; press Raise
  and hand over now with nothing chosen: "Choose who holds the goods."
  under the customer, as Raise says it, and nothing else happens.
  Choose a customer, For a show, a day ten days ahead and an item with
  stock at the one site, and press Raise and hand over now again: the
  dialog reads Raise and hand over now, with focus on Take from, the
  site already chosen, each line named by its item with the lots
  proposed earliest expiry first, Choose the lots by hand, Received by,
  and no Print the paper. Press Cancel: the Lend dialog is back with
  every field as typed. Press Raise and hand over now, type Received
  by and press Hand over: the record's page opens reading Lent, its
  lots and Received by on it, the message "Handed over LN-…. The goods
  are now with …", and Stock reads the item With the customer. In the
  Activity log the record has one line, "Lent record raised and handed
  over". Lend again with more than the site holds and press Hand over:
  it is refused at the line, and the Lent tab shows no new record; the
  next record raised takes the number the refused one would have. In
  Français: Établir et remettre maintenant; in 中文: 开单并立即交出.
- **MC-4634** *(ADR-099, R14; S22a)* A partner's page lists what it
  holds of ours and what of theirs is here. As the demo Owner, open
  Partners, then Northside Pharmacy: after Contacts and before Price
  lists, a section Lent and borrowed, with Lent to them · 1 and
  LN-000001 as the list's card draws it, its number, Northside
  Pharmacy, Partly back, To try or use, what is still with them, and
  the day expected back, 3 days late, moved once; no Borrowed from them.
  Press LN-000001: its page; press the browser's Back: Northside's page,
  focus on LN-000001. Press See all in Lent and borrowed: the Lent tab,
  Lent chosen, the chip "Held by: Northside Pharmacy" under the filters
  and one record, as many as the heading counted; press Back at the
  top: Northside's page again. Open Pacific Extracts: Borrowed from them
  · 1, BW-000001 with 5 days late, and its See all opens the Borrowed
  tab with Borrowed chosen and the chip "From: Pacific Extracts". Open
  Harbour Health, whose record is still to hand over: Lent to them · 1,
  its card with its To hand over chip, and See all opens the list for
  Harbour Health with All chosen (review 22). Open Kitsilano Wellness
  Studio, whose record is closed: no section. At 1440 px a card is at
  most about 480 px wide, each value near its label (K19). As a
  member whose role sees partners and not stock: no section on any. In
  Français: Prêts et emprunts, Prêtés à ce partenaire, Empruntés à ce
  partenaire, Tout voir dans Prêts et emprunts; in 中文: 借出与借入,
  借给对方, 向对方借入, 在“借出与借入”中查看全部.
- **MC-4635** *(S22a)* The list kept to one partner. From MC-4634's See
  all, on the Lent tab with "Held by: Northside Pharmacy": choose All:
  Northside's records alone, each quick filter counting them; press
  Export: the file holds Northside's records alone. Choose Closed:
  "No lent records match: Held by: Northside Pharmacy and Closed.";
  press Clear filters: every record, and the address has no partnerId.
  From See all again, remove the chip by its ×: every lent record, Lent
  still chosen, and focus on the page's heading. On the Borrowed tab
  the chip reads "From: Pacific Extracts" the same way. In Français:
  « Détenu par : Northside Pharmacy », « Prêteur : … »; in 中文:
  持有方：…, 出借方：….
- **MC-4636** *(ADR-099, R14)* Borrowed goods, the paper that goes back
  with borrowed goods, opened by Print on the record's page. As the demo
  Owner, open Lent and borrowed, Borrowed, then BW-000001 from Pacific
  Extracts, and press Print: a new tab opens Borrowed goods and
  BW-000001, the day it was recorded and Your reference Loan 7731; From,
  Pacific Extracts at its address and the contact, Sam Okafor; Held by,
  the organization at the Blending room's site; Why, To use; Give back
  by, the day; Condition on arrival, as typed; a row for the moisture
  analyser with SN 48-2231 under Lot or serial and one for the
  calibration weights, each with Borrowed 1 and no unit; the boxed line
  "These goods remain the property of Pacific Extracts. They are lent to
  …, not sold, and are to be given back by the day above."; Given back
  by and Received by, each with Name in print, Signature and Date; no
  price anywhere. Download PDF saves BW-000001.pdf. Open BW-000002 from
  Burnaby Herbal Exchange and print it: Given back and Still with us
  beside each row, the labels 4 borrowed, 2 given back, 1 still with us,
  the lost roll neither, and nothing of what happened to it. BW-000003,
  cancelled, offers no Print, and its address /api/v1/borrowed-records/…
  /pdf reads CANCELLED, with no boxed line and no signing block. Set
  Pacific Extracts' documents to 中文 then English: each label in both,
  借入单 / Borrowed goods, 借出方 / From, 仍在我方 / Still with us, 归还人
  / Given back by, each value once, every date like 2026-12-05. A role
  with See what is on hand and where alone opens it; a role without gets
  a page saying so, with Back to the borrowed record.
- **MC-4637** *(ADR-099, R14; S16a)* Home's Help for the two tiles of
  Lent and borrowed. As the demo Owner, on Home press Help: Where each
  tile leads lists Lent and borrowed · Lent, the Lent tab, and Lent and
  borrowed · Borrowed, the Borrowed tab, both hidden until shown in
  Customise Home, and its link opens Lent and borrowed. Show both in
  Customise Home and press each: the tab and status the guide names.
  What is late names Late on each tab, with the two buttons as Home
  writes them, "1 lent record late back" and "1 borrowed record late to
  give back". In Français: Prêts et emprunts · Prêté and · Emprunté, a
  no-break space before each colon; in 中文: 借出与借入 · 借出中 and ·
  借入中, and 逾期 on each tab.
- **MC-4638** *(ADR-099, R14; #853)* A place's name, a link to what
  moved there. As the demo Owner, on Inventory open an item held at
  Richmond warehouse › Ambient › Aisle 1 › Shelf 1-A (1A): the place's
  name is a link beside its Movements link. Press the name: Movements
  opens with the Location chip for Shelf 1-A and no item chip, every
  item that moved there, and Back returns to Inventory with the item
  still open. The same from the item's page, under By place and lot,
  and from one of its lots' page, under Where it is now. On Locations,
  Shelf 1-A's name is a link to the same, while Richmond warehouse,
  Ambient and Aisle 1, which hold places, not stock, are text. With a
  screen reader each link reads by the words it shows, "Richmond
  warehouse › Ambient › Aisle 1 › Shelf 1-A (1A)" (on Locations "Shelf
  1-A"), then its description, "Movements at Richmond warehouse ›
  Ambient › Aisle 1 › Shelf 1-A (1A)", which is also its tooltip on
  hover and on focus (K28); a goods-with-another-party place,
  "With …", stays as its records name it. A role without See what is on
  hand and where sees Locations' names as text. In Français « Mouvements
  à … »; in 中文 "… 的库存变动".
- **MC-4639** *(ADR-099, R14; #855)* Edit location names the place
  chosen for Inside when it holds stock. As the demo Owner, on Locations
  press Edit on Shelf 1-B, choose Inside: Shelf 1-A (1A), which holds
  stock, and press Save: refused under Inside, in red, with focus on
  Inside, "Shelf 1-A (1A) holds stock, so no location can go inside it.
  Choose another for Inside, or move its stock to another location
  first.", nothing above the fields, and nothing changed; choose another
  for Inside: the refusal goes (K10). Add inside on
  Shelf 1-A still says the place on the screen holds stock. In
  Français: « Shelf 1-A (1A) contient du stock, donc aucun emplacement
  ne peut y être placé. … »; in 中文: "Shelf 1-A (1A) 存有库存，其中不能再
  放入存放地点。请为“上级存放地点”另选一处，或先将其库存移至另一个存放地
  点。".
- **MC-4640** *(ADR-099, R14; E9)* The value lent, at cost. As the
  demo Owner, open Lent and borrowed, Lent: under the list, "Value lent,
  at cost, of what is still with them on every record listed:" and an
  amount in CA$. Press Late: the amount changes to the late records'
  alone. Open the late record held by Northside Pharmacy: Value lent, at
  cost, under Received by, is the 12 gummies still with them at their
  lot's unit cost on Stock value, plus the 2 display stands at theirs,
  equipment, which Stock value leaves out, to the cent. Take one gummy
  back, and it falls by one gummy's cost. A record to hand over, closed or cancelled
  shows none. A role without See costs, such as Warehouse, sees neither
  the field nor the total. In Français « Valeur prêtée, au coût »; in
  中文 "借出货物价值（按成本）", and 暂估 beside it while a lot waits
  for a cost.
- **MC-4641** *(ADR-099, R14)* A record turned late, in the bell. As
  the demo Owner, start the server and wait a minute: the bell holds
  "LN-… is late back", Northside Pharmacy, "Take it back, or move the
  day.", and "BW-… is late to give back", Pacific Extracts, "Give it
  back, or move the day."; each opens its record. Restart the server:
  no second notice. On the lent record, Move the day… to a day ahead,
  and nothing more is told until that day has passed. A member whose
  role only sees stock is told nothing; one with Warehouse is. In Roles,
  Receive, ship or transfer stock says "Also told when a lent record is
  late back, a borrowed one late to give back, or a consignment record
  past its report day." In Français
  « LN-… : en retard de retour »; in 中文 "LN-… 逾期未取回" and
  "BW-… 逾期未归还".
- **MC-4642** *(ADR-099, S30a)* Lend… from a place's row keeps that
  place. As the demo Owner, in Inventory open an item held at two
  places, and from the second place's row choose Actions, Lend…: under
  the lines "Asked for: from {place}" with Remove. Choose a customer,
  why, a day and a quantity that place holds, and Raise; press Hand
  over…: Take from has that place chosen, "· asked for" beside it in
  the list, though the other place holds as much. Edit the record: the
  same line stands, and Remove then Save asks for no place. Lend again
  from that row with more than it holds: at Hand over the place that
  hands over the most is chosen, and one grey line reads "…, asked for,
  can hand over only part of this record. … is chosen instead."; once
  that place is empty, "…, asked for, holds nothing on this record now.
  … is chosen instead." Lend from a row at a place not available: "…,
  asked for, can be taken from by hand only. … is chosen instead;
  choose … in the list to pick its lots yourself." (review 33). Take
  from can still be changed. In the Activity
  log the record's line names "Place asked for". In Français
  « Demandé : depuis … », « · demandé »; in 中文 指定取货地点：…, · 指定.
- **MC-4643** *(ADR-099, S29a; K8, K22)* A lent record's History keeps
  what was undone. As the demo Owner, on a lent record take back part,
  then More, Undo the last take-back with a why: History keeps "Took back
  … · {name} · undone" in grey where it was, and above it "Take-back
  undone, {what}: “{why}” · {name}"; Back, Still with them, the status
  and Value lent read as before the take-back, and so do the list's row,
  the partner's page and Home's tile. Close part, undo it with a why:
  "Closed … · undone" in grey, "Close undone, …: “…” · …" above it.
  Raise a record, hand it over, Undo hand-over with a why, then hand it
  over again: History keeps "Handed over … · undone" in grey with
  "Hand-over undone: “…” · …" above it, and the second "Handed over"
  newest, in black. Cancel a record to hand over: "Cancelled · {name}".
  On a borrowed record, a give-back undone reads "Gave back … · undone"
  in grey the same way. In the Activity log each loans action's
  quantity reads as the page writes it, "BOTTLE-A60 20", never
  "20.0000". In Français « · annulé », « Reprise annulée, … », « Clôture
  annulée, … », « Annulé · … »; in 中文 · 已撤回, 已撤回取回，…, 已撤回结清，…,
  已取消 · ….
- **MC-4644** *(ADR-099, S32a)* Goods kept for display leave by hand,
  and a line splits across two shelves. As the demo Owner, receive 3 of
  a lot-tracked item at a place with a lot already expired, and nothing
  else of it anywhere. Lend 2 of it and Raise, then Hand over…: Take
  from reads "Choose where the goods leave from", one grey line "No lot
  can be proposed for this record. Choose a place and pick the lots by
  hand.", no grey bars, Hand over off. Open Take from: under By hand
  only, the place with "{item} 3, by hand only"; choose it: Choose the
  lots by hand opens at once, every Take field empty (K27), the lot with
  its Expired chip; type 2: one
  amber line, "{lot} has expired. Hand it over only if that is
  intended, such as for display." (Français « {lot} est expiré. Ne le
  remettez que si c’est voulu, par exemple pour l’exposition. »; 中文
  "{lot} 已过期。只有确实要借出它（例如用于展示）时才交出。"); Hand over:
  the record reads Lent, the lot with the holder. Now put 50
  of an item on each of two shelves of one site, lend 50, and press
  Hand over…: the first shelf chosen, the second after it, then "… ·
  whole site", each "50 of 50"; choose the whole site, Choose the lots
  by hand, type 30 on one shelf and 20 on the other, and Hand over: 20
  and 30 are left on them. On a sale, Ship from's line reads "Only
  places that hold what this order still has to ship are listed.
  {count} others hold none." In Français « À la main seulement », « …,
  à la main seulement »; in 中文 仅可手动选择, "这里只列出有货的存放地点；另外 …
  处没有这张单上的物品。".
- **MC-4645** *(ADR-099, S33a)* Lend's item list says what is on hand.
  As the demo Owner, press Lend… and open Item: each row ends with
  "{count} on hand", what is at places of our own, usable or not, and
  never what is with a holder; the type is only each group's heading;
  in each group the items with none come after the rest, in grey that
  still reads clearly, never dimmed, and can still be chosen. Choose an
  item whose stock is all expired or at a place not available: Free now
  reads 0, and one grey line under the line "{count} more on hand but
  not usable: expired, or at a place not available." A screen reader
  reads the figure with the item's name. Typing still finds any item.
  On a sale's Add line, Item still ends each row with its type. In
  Français « … en stock »; in 中文 现有 ….
- **MC-4646** *(ADR-099, R1; review 1)* Ship back never takes goods
  lent. As the demo Owner, receive 10 of a lot-tracked item on a
  purchase at one shelf, lend 3 of that lot and hand them over, then
  open Return to supplier… on the purchase: the lot lists our shelf
  alone, never the holder. Raise a return of 5 of the lot and press
  Ship back…: one shelf proposed, ours, with 5, and on hand 7; press
  Ship back: 2 are left on the shelf, and the record still has 3 with
  the holder.
- **MC-4647** *(ADR-099, S29a; review 2)* Edit never takes a step undone
  out of History. As the demo Owner, Lend 6 of an item, Hand over, Take
  back 2, Undo the last take-back, then Undo hand-over. Edit, change the
  quantity to 5 and Save: History still shows the take-back, greyed with
  "undone". Edit again, remove the line, add another item and Save:
  refused, "{item} can’t be removed: History holds a step for it that
  was undone. Change its quantity, or cancel this record and start a new
  one.", nothing changed. On a borrowed record, Give back… 1, undo it,
  then Edit and remove the line: the same refusal. In Français « … ne
  peut pas être retiré : l’historique garde une étape annulée pour cet
  article. … »; in 中文 "… 不能移除：历史里有它已撤回的步骤。…".
- **MC-4648** *(ADR-099, R3; review 11)* A refusal at the right line,
  whatever the codes. As the demo Owner, make two items, VITC-100 with
  10 on a shelf and VITC-1000 with 2, and Lend 5 of the first and 6 of
  the second. Hand over…: the refusal "Only 2 of VITC-1000 can go from
  …" shows under VITC-1000's line, focus there, never under VITC-100's.
  Edit to 2, Hand over, then Take back… 3 of VITC-1000 with the dialog's
  check passed by a second tab's take-back: the refusal shows at
  VITC-1000's row.
- **MC-4649** *(ADR-099, K31, S39a)* Stock held for a confirmed sale
  is said before Hand over, not after. As the demo Owner, receive 50 of
  an item on one shelf, confirm a sale of 40, then Lend 20 of it and
  press Hand over…: Take from reads "… 10 of 20", the proposal takes 10,
  and before the button, in amber under the line, "Only 10 of {item} can
  go: 40 are held for {order}. Ship that order first, or edit the record
  to what can go.", the order a link that opens it in a new tab, the
  dialog left as it was, Hand over off and
  Edit the record beside Cancel, which opens Edit. As a role that moves
  stock but may not open orders, the line names no order: "… 40 are held
  for confirmed orders. Ship those orders first, …", and the refusal
  after the button says the same. Raise and
  hand over now with 20: the same, ending "or lend what can go", with no
  Edit the record. Edit the record to 10: it hands over. With every usable one held,
  an expired lot, or one on a shelf not available, still leaves by
  hand. In Français « … ou modifiez le bon pour ce qui peut partir. »,
  « … ou prêtez ce qui peut partir. »; in 中文 "… 或把借出单改为能交出的数量。",
  "… 或只借出能交出的数量。".
- **MC-4650** *(ADR-099, R1; review 57)* A holder's place by its
  holder's name, in the reader's language. As the demo Owner, lend
  something to our own people and something to a partner, then rename
  that partner. In Français, open Movements for the item: To reads
  "Notre personnel" and the partner's new name; Export: the CSV says the
  same. In 中文, To reads 本公司人员. Still in Français, Stock's rows by
  place, the Lot view and its Export, the lot's Trace and an item's
  Start tracking lots question name the two places the same way.
- **MC-4651** *(ADR-099, review 43's 15, K31)* Lend says why less is
  free than is on hand. As the demo Owner, Lend… and choose an item a
  confirmed sale holds some of (the demo's item with 538 held): under
  it, in grey, "538 are held for confirmed orders, so they are not
  free." An item no sale holds shows no such line. In Français « 538 sont
  réservés pour des commandes confirmées, donc ils ne sont pas libres. »;
  in 中文 "538 已为已确认的订单预留，所以不可分配。".
- **MC-4652** *(ADR-099, review 36)* A reader who may not see partners
  is told who can raise a record. As the demo Warehouse role, Lend… and
  open Customer or supplier: in place of "No matching partners", "You
  can’t see customers and suppliers. Someone who can see them can raise
  this, or choose Our own people."; Our own people can still be chosen.
  Record borrowed's From says the same, without "or choose Our own
  people". On On consignment, Consign… and open Held by: "You can’t see
  customers and suppliers, so you can’t choose a store. Someone who can
  see them can raise this.", never Our own people; in 中文
  "你看不到客户和供应商，所以选不了对方。请让能看到的同事来开这张寄售单。". As the
  Owner, all three list the partners as before. In Français
  « Vous ne pouvez pas voir les clients et les fournisseurs. Quelqu’un
  qui peut les voir peut établir ce bon, ou choisissez Notre personnel. »;
  in 中文 "你看不到客户和供应商。请让能看到的同事来开这张单，或者选择“本公司人员”。".
- **MC-4654** *(ADR-099, review 35)* A record's items on a phone. At
  390 px, open a lent record that is Lent: each item is a card, its
  name, then each lot with its chips and Lent, Back, Closed and Still
  with them, each beside its label; nothing scrolls sideways, at Larger
  text too. A screen reader names the cards' list "What is lent", as the
  table. A record To hand over raised from a lot's page says "Asked for:
  lot …" on its card, as the table does. A borrowed record: each line a
  card with Borrowed, Given
  back, Lost or damaged and Still here. From 600 px both are tables as
  before. In 中文 the labels read 借出, 已取回, 已结清, 仍在对方处.
- **MC-4655** *(ADR-099, review 40)* A record's card under a finger. On
  a phone or a tablet (touch), open Lent and borrowed: each record's
  number is a fingertip tall, easy to tap, and its card's grey labels
  (Why, Still with them, Expected back) read at the size of its values;
  the same on Borrowed and on a partner's page. With a mouse, the list
  is as before.
- **MC-4656** *(ADR-099, review 5, K3)* A record's number kept whole.
  At 1440 px with Help open, Lent and borrowed's Number column reads
  "LN-000001" on one line, never "LN-" over "000001"; the same on
  Borrowed, on the cards and on a partner's page. Undo hand-over…'s
  line "… and LN-000001 is to hand over again." never breaks the number.
- **MC-4657** *(ADR-099, review 6, K4)* A late record's header. Open a
  late lent record and a late borrowed record: "3 days late" is a red
  chip beside the status chip, under the title, as an order's "Partly
  received" sits; on a record that is not late, nothing is drawn there.
  The browser’s console shows no warning of a `<div>` inside a `<p>`.
- **MC-4658** *(ADR-099, review 7, K5)* A holder's place's Movements
  link, by its holder. As the demo Owner, open Inventory, a lot-tracked
  item lent to Acme Retail, and its places: with a screen reader the
  holder's row's Movements link reads "Movements of {item} with Acme
  Retail", and for goods with our own people "Movements of {item} with
  our own people", never "at …"; a place of our own still reads
  "Movements of {item} at {place}". In 中文 "{item} 在 Acme Retail 处的库存变动"
  and "{item} 在本公司人员处的库存变动"; in Français « Mouvements de {item}
  chez Acme Retail ».
- **MC-4659** *(ADR-099, review 9, K7)* Raise and hand over now on a
  short shelf. As the demo Owner, put 10 of an item on one shelf, Lend
  12 of it and press Raise and hand over now: under the line, "{item} is
  2 short here. Lend less, choose another place, or wait for stock.";
  sent anyway after a second tab took some, the refusal reads "Only … of
  {item} can go from {place}. Lend … instead, or wait for stock.", never
  "Edit the record". A record raised first keeps "Edit the record first".
  In 中文 "这里的 {item} 还差 2。请减少数量、换一个地点，或等到货。"; in
  Français « Il manque 2 de {item} ici. Prêtez moins, choisissez un autre
  lieu, ou attendez du stock. »
- **MC-4660** *(ADR-099, review 27, K24)* An item list that opens
  upward. In a window about 640 px tall, Lend… and open Item: the list
  opens upward where there is no room below, and stops above Item's
  label, which stays whole; with room below it opens below, as before.
  The same in Record borrowed and in any other dialog's item list.
- **MC-4661** *(ADR-099, review 29, K26)* A heading in a list of
  choices. With a screen reader, open Hand over's Take from where a
  place is by hand only, then Stock's and Movements' Location filter:
  "By hand only", each warehouse's name and "With others" are never read
  as a choice, the arrow keys pass them by, and each choice under one is
  read with it, a shelf with its warehouse's name.
- **MC-4662** *(ADR-099, review 61)* A closed borrowed record says what
  to do next. As the demo Owner, give back the rest of a borrowed
  record, then in a second tab still open on it press Give back…: it is
  refused "BW-… is closed: nothing of it is still here. Undo its last
  step to change it." In 中文 "BW-… 已结清，没有仍在我方的货。要改动，请先撤回它的最后一步。";
  in Français « … Annulez sa dernière étape pour le modifier. »
- **MC-4663** *(ADR-099, review 43's 11)* Damaged stays in its warehouse.
  As the demo Owner, with two warehouses each holding a place not
  available, Take back… on a record lent from Main and choose Damaged:
  Put it proposes Main's place not available, never the other
  warehouse's; where Main has none, nothing is proposed and the place
  must be chosen.
- **MC-4664** *(ADR-099, review 43's 26)* Choose the lots by hand fills
  in what a person would type. On Hand over… press Choose the lots by
  hand: each Take box the proposal fills reads "24", as the table read,
  never "24.0000"; in Français a part reads "2,5".
- **MC-4665** *(ADR-099, review 54)* Free now for an item of a large
  product. On a volume database, Lend… and choose a variant of a
  product with more than 100 codes, one far down its list: Free now
  reads Stock's Free for it, never "0" where Stock says more; while it
  cannot be read it reads "—".
- **MC-4666** *(ADR-099, second review 1 to 3)* Holds never make a
  place By hand only. As the demo Owner, receive 20 of an item on one
  shelf, confirm a sale of 20, Lend 5 and press Hand over…: the shelf is
  chosen, its row reads "{item} 0 of 5", not under By hand only and not
  "hands over the most", and before the button the amber line "Only 0
  of {item} can go: 20 are held for {order}. …", Hand over off. Then put
  4 of a second item on a shelf of Main and 46 at another site, confirm
  a sale of 40 and Lend 20 from Main's shelf: the line reads "{item} is
  16 short here. …" with the other site named under it, not the held
  sentence. Last, with every usable lot of a lot-tracked item held, Lend
  3 of its expired lot from the lot's page: Hand over proposes the
  expired lot, with its amber line, and hands it over.
- **MC-4667** *(ADR-099, cloud review 1)* A Save that changes nothing
  leaves History as it was. As the demo Owner, open a lent record To
  hand over with no reference, press Edit and Save with nothing changed:
  History gains no line. Edit again and change only the note: still none.
  Change a line's quantity: one line, "Lines: … → …", each side as the
  page writes it. The same on a borrowed record with no reference: Edit…
  and Save with nothing changed, then with only the note, add no line
  (S62a).
- **MC-4668** *(ADR-099, second review 4)* Choose the lots by hand says
  how many are chosen. As the demo Owner, Lend 4 of a lot-tracked item,
  press Raise and hand over now, then Choose the lots by hand: under the
  line, in grey, "4 of 4 chosen"; type 3 in place of 4: "3 of 4 chosen"
  and Hand over is off; type 5: "5 of 4 chosen", still off; back to 4:
  on, and it hands over. The same on a record's Hand over. In Français
  « 3 sur 4 choisis »; in 中文 "已选 3，共 4".
- **MC-4669** *(ADR-099, second review 5, cloud review 3)* A line History
  names keeps its item. As the demo Owner, lend two items, hand over,
  take some of the first back, undo that take-back, then undo the
  hand-over, and press Edit: the first line's Item is read-only, its
  Remove greyed yet reached by Tab, and beside the line "{item} can’t be
  removed: History holds a step for it that was undone. Change its
  quantity, or cancel this record and start a new one."; its quantity
  still changes. The same on a borrowed record whose give-back was
  undone, the line's words read-only too. In Français « … ne peut pas
  être retiré : … »; in 中文 "… 不能移除：…".
- **MC-4670** *(ADR-099, second review 26)* A recall reaches our own
  people. As the demo Owner, lend a lot-tracked item to our own people,
  "Maria, sales car", hand it over, then Close what will not come back
  with 1 handed out, as a sample. Open the lot's Trace: Who received it
  lists "Our own people · Maria, sales car" as text, never "No recipient
  recorded", and its Export names the same. In Français « Notre
  personnel · Maria, sales car ».
- **MC-4671** *(ADR-099, S61a)* Edit in two tabs. As the demo Owner,
  open a lent record To hand over with two lines in two tabs; in the
  first, Edit, remove the second line and Save; in the second, Edit and
  Save: it is refused, "This line is no longer on LN-…. Open the record
  again to see it as it is now.", and nothing is added back. In Français
  « Cette ligne n’est plus sur LN-…. … »; in 中文 "这一行已不在 LN-… 上。…".
- **MC-4653** *(ADR-099, review 38, K30)* Hand over says where the rest
  is when the record's goods sit at two sites. As the demo Owner, put 5
  of an item at Main and 7 at another site, Lend 12 and press Hand
  over…: under the line's "… is 7 short here." one grey line, "One
  hand-over takes from one site. {the other site} holds the rest: move
  it here first, or lend what is here and raise a second record." A
  second item with none at the place chosen reads "None of {item} is at
  {place}." in place of an empty table, also after Choose the lots by
  hand. Help's Hand over section ends its first step with the same
  advice, in English, Français and 中文.

## 47. Goods on consignment (ADR-099, amended)

A consignment record is a second kind of lent record: goods at a store,
a partner, that stay the organization's until the store reports them
sold, numbered by a series of their own.

- **MC-4701** *(ADR-099 amended, R2; ADR-073 amended)* Numbering has a
  row for consignment records. As the demo Owner, open Settings,
  Organization, Numbering: Consignment records follows Borrowed records,
  CSG-, 6 digits, Never, Prints as CSG-000001. Type LN- as its prefix
  and Save numbering: refused, "Lent records and consignment records
  would print the same numbers. Give each its own prefix.", nothing
  saved. In Français: Bons de consignation; in 中文: 寄售单.
- **MC-4702** *(ADR-099 amended, R10, CE3; ADR-071 amended)* Goods on
  consignment, a consignment record's paper, opened by Print on the
  record's page. As the demo Owner, raise a consignment record for a
  store with an address, with their reference, a contact and a note, an
  item by lot and one without, and press Print: a new tab opens Goods on
  consignment and its CSG- number, the day it was raised and Your
  reference; From, the organization; Held by, the store at its address
  and the contact; no Why; Next report due, the day; each item and how
  many, no lot yet; the boxed line "These goods remain the property of …
  until sold."; Handed over by and Received by; no price anywhere. Hand
  it over and open it again: a row for each lot with its expiry and
  Sent, and no Sold, no As of. Report part of it sold and open it again:
  Sold, Back and Still with you beside each row, As of today's date
  under Your reference, and a third block, Confirmed by the store, under
  Received by, the three stacked, each with Name in print, Signature and
  Date. A cancelled record reads "CANCELLED — nothing is on consignment
  on this record", with no boxed line and no signing block. Set the
  store's documents to 中文 then English: 寄售单 / Goods on consignment,
  发货方 / From, 下次对账日 / Next report due, 截至 / As of, 交出 / Sent,
  已售出 / Sold, 仍在您处 / Still with you, 对方确认以上数量 / Confirmed by
  the store, each value once, every date like 2026-12-05. In Français:
  Marchandises en consignation, Expéditeur, Prochain relevé prévu, En
  date du, Remis, Vendu, Encore chez vous, Confirmé par le magasin.
- **MC-4703** *(ADR-099 amended, R9, CE12; #873's 17; CS11a)* On
  consignment, the third tab of Lent and borrowed, and Consign…. As the
  demo Owner, open Lent and borrowed: three tabs, Lent, Borrowed and On
  consignment, each with its number of open records in grey beside it;
  a screen reader reads "On consignment, 3 open". In a second
  organization, with no consignment record, On consignment says "Goods
  at a store stay yours until the store reports them sold. Start with
  Consign…." with Consign…. Press
  it: the dialog Consign opens on Held by, with no Our own people, no
  Why and no Raise and hand over now; the day reads Next report due.
  Press Raise with nothing chosen: Held by and Next report due each say
  what is missing, nothing saved. Raise one for a store: its page opens
  at its title, "Raised CSG-… Nothing has moved yet.". Back on the tab,
  its number has grown by one with no reload; the row reads its number,
  Held by, Sent on —, Sent "12 each to hand over", Sold, Back and Still
  with them —, its Next report due and To hand over. Hand it over and
  come back: Sent on is today, Sent the figure, Still with them the
  same, the status On consignment; for a role that may see costs, the
  tab's total reads "Value on consignment, at cost, of what is still
  with the stores on every record listed: …". Press Sent on: the
  longest at a store
  first, the address keeping sort=sentOn; again, the latest first. Late
  and Due within 7 days each count their records; the chip for goods out
  reads "With a store now · 2 records" (Lent's "Out now · …"), the rows'
  status still On consignment; in 中文 货在对方处 · 2 张单据, 已交出未取回. Export downloads
  consignment-records.csv. At 390 px each record is a card: its number
  and store, its status, Sent on, Still with them and Next report due.
  A role without stock.move sees no Consign…, and the empty tab says
  whom to ask. In 中文 the tab reads 寄售, the status 寄售中, the
  columns 交出日, 交出, 已售出, 已取回, 仍在对方处, 下次对账日; in
  Français, En consignation, Remis le, Remis, Vendu, Repris, Prochain
  relevé prévu.
- **MC-4704** *(ADR-099 amended, R3, R9; CS3a, CS9a)* A consignment
  record's page. As the demo Owner, open CSG-000001, handed over to
  Kerrisdale Natural Health, which asks 120 days left: its header reads
  On consignment, and late, how many days; Next report due in place of
  Expected back, and no Why; the trail Lent and borrowed opens On
  consignment. Each lot reads Sent, Sold, Back, Closed and Still with
  them; AG-2609, which has fewer days left than the store asks, reads
  "Fewer than 120 days left", never "Expires before it is due back".
  In 中文, CSG-000002, still to hand over: no 借出 on its page but the
  trail's 借出与借入; Cancel reads 取消寄售单 and its dialog 保留寄售单;
  Hand over… reads 寄售单上签的名字 and 打印寄售单, and its lines' notes
  say 交出 and 寄售单, never 借出; a loan's keep 借出单. Cancel CSG-000002,
  then Hand over… it from its address: the refusal reads "…请用“寄售…”开
  一张新的寄售单。", and in Français "… « Mettre en consignation… »
  établit un nouveau bon.", never « Prêter… ». Where every place
  holding its items is By hand only, Hand over… in Français says under
  Take from « Aucun lot ne peut être proposé pour ce bon. … », never
  « ce prêt ».
  Hand over… on CSG-000002: under Take from, "The store needs 120 days
  left: a lot with fewer is not taken unless you choose it."; above the
  proposal, once for AG-2609, "Not proposed: AG-2609 has {n} days left,
  fewer than the 120 the store needs.". Choose the lots by hand:
  AG-2609 reads "Fewer than 120 days left" under its expiry before
  anything is typed; type a figure on it: "AG-2609 has fewer than 120
  days left, which the store needs. Check with the store, or with
  whoever deals with it, before you hand it over. History and the paper
  will say so.". In 中文: "未建议：AG-2609 剩余 … 天，不足对方要求的 120
  天。", "… 交出前请先向对方或负责对接的同事确认。历史和寄售单上会注明。".
  After a report, Sales reported lists it, the newest first:
  its sale a link, the store's report number, Sales up to, the
  quantity with its unit and the invoice, Draft a link; History reads
  "Reported sold 3 each, SO-… · name". Void that sale's shipment and come back: the report is
  greyed with "· undone", its line in History too, and a line "Report
  sold undone, SO-…: “why” · name". Under More, Undo hand-over is greyed,
  "Not once goods are sold". As the Owner, Value on consignment, at
  cost, under its fields; a sale reported by a role that may not create
  invoices reads Still to make under Invoice. Before handing over
  CSG-000002, Edit it and Save: "Consignment record saved.". At 390 px each sale is
  a card. Under More,
  Move the report day…, never Move the day…: the dialog "Move the report
  day · CSG-000001", its field New day the next report is due, "Next
  report due on {day} until now." under it; press Move the day with
  nothing: "Choose the new day the next report is due." and "Say why the
  day moves, such as “The store reports at month end”."; the day it has:
  "The next report is already due on {day}. Choose another day."; a
  later day and why: "CSG-000001: the next report is now due on {day}.",
  and History "Next report due moved from … to …: “why” · name", never
  Expected back. A loan's More keeps Move the day…. In 中文:
  登记过的销售, 对方销售清单编号, 销售截至日, 已撤回登记售出, 改对账日…,
  新的下次对账日, 下次对账日由 … 改为 …; in Français: Ventes déclarées, No
  de relevé du magasin, Ventes jusqu’au, Déplacer la date du relevé…, its
  title at 390 px keeping CSG-000001 whole, never CSG- above 000001.
- **MC-4705** *(ADR-099 amended, R9)* The top bar's search finds a
  consignment record. Type a CSG- number: its row reads the store and
  On consignment, and Show all in Lent and borrowed · On consignment
  opens that tab with the search kept. Type a number both a loan and a
  consignment record share part of, such as 000003: each row says its
  own status, and each kind has its own Show all, the loan's opening
  Lent.
- **MC-4706** *(ADR-099 amended, CS10a; ADR-091)* Home's Lent and
  borrowed · On consignment waits hidden. As the demo Owner, open
  Customise Home: Lent and borrowed · On consignment is listed after
  Lent and borrowed · Lent, hidden; every other tile is where it was.
  With a consignment record past its next report due, Home's panel of
  what is late has a line of its own, "1 consignment record past its
  report day", beside the lent records' line, whose figure is
  unchanged, and a line saying the hidden tile's late record still
  shows there; it opens On consignment with Late chosen, the same
  number of rows. Show the tile and press Done: its figure is the tab's
  with On consignment chosen, and it opens that tab; with none, it reads
  "Nothing on consignment". Move that record's day to a later one with
  Move the report day… and go back to Home: the line is gone, with no
  reload. In 中文: 借出与借入 · 寄售中, 1 张逾期未对账的寄售单, worded as its neighbours, the count first, 没有寄售中的货; in
  Français: Prêts et emprunts · En consignation, 1 bon de consignation en
  retard de relevé, Rien en consignation. Hide it again.
- **MC-4707** *(ADR-099 amended, R4, CE4, CE10, CE11; CS8a)* Report
  sold…. As the demo Owner, open CSG-000001, at Kerrisdale Natural
  Health, whose list Retail stores CAD prices both items: Report sold…
  is the main button, Take back… beside it. Press it: the dialog Report
  sold · CSG-… · the store opens on Store's report no.; Sales up to is
  today, "The last day the store’s report covers." under it; each line, in the record's order, reads Still with them, an
  empty Sold and its Unit price from the store's list; under them,
  "Prices come from the price list that applies to this store and can
  be changed; an item not on it is left blank. Lots are taken earliest
  expiry first." and Choose the lots by hand (the same when only the
  organization's Default sale price list applies; where none applies,
  "No price list applies to … so type each price. …"); Next
  report due is the record's day; above the buttons, "Saving makes a
  confirmed sale, ships it from {the store}, and makes a draft
  invoice.". Type KNH-0412, already reported on this record: one amber
  line, "KNH-0412 was already recorded on this record: on {day} as SO-….
  Check that this is not the same report typed twice.", and Report sold
  still works. Type more than Still with them on
  a line and press Report sold: refused under that Sold, "Only 6 of …
  are with {the store}…", the focus there; empty a price: refused under
  it, the focus there; a Sales up to after today, and a Next report
  due before today, each refused at its field; nothing saved. On a
  record with a lot that has expired at the store, which the demo has
  none of, a figure on that lot's line shows one amber line, "Lot …
  expired on …. It is recorded as sold all the same.". Move Next report
  due later: "It was {day}. The change is kept in History.". Choose the
  lots by hand: each lot starts as the save would take it, "6 of 6
  chosen"; empty one and press Report sold: "The lots chosen add up to
  …, not the … sold.", nothing saved. At 390 px at Larger text, move
  Next report due: its hint, "It was {day}. …", scrolls into view above
  the buttons. Put it back and press Report
  sold: the record's page, focus on its title, the message "CSG-…: 4 of
  … reported sold. Sale SO-… is shipped, and a draft invoice is made.";
  Sales reported lists the sale with its Draft, History says the day
  moved at the report, its sale a link, and Still with them is lower.
  As the demo Warehouse, which may not view orders, that History line
  names the sale with no link. As a role with
  stock.move but not orders.create: no Report sold…, and the line "Your
  role does not include reporting goods sold, which makes a sale and
  ships it. To do that, ask …". As a role that may not create invoices:
  "Saving makes a confirmed sale and ships it from …", then "Your role
  does not create invoices. The sale will say an invoice is still to
  make; ask …", and after the save "… An invoice is still to make: ask
  …". In 中文: 登记售出…, 对方销售清单编号, 销售截至日, 下次对账日,
  原来是 …。改了会记在历史里。; in Français: Déclarer les ventes…, No de
  relevé du magasin, Ventes jusqu’au, Prochain relevé prévu.
- **MC-4708** *(ADR-099 amended, R11; CS6a)* The not-usable line's
  part on consignment. As the demo Owner, with a store holding the same
  item on a loan and on a consignment record, open Stock and the item's
  code: below 600 px its card reads "… not usable: … lent and … on
  consignment", each part to the unit, and the two add up to what the
  store's place holds; Where it stands says the same line. Report some
  of the consignment record sold, then reload: on consignment falls by
  what was sold and lent stays. Export Stock: On consignment sits beside
  Not usable. Open Reorder and the item's row: "… on consignment, left
  out" on a line of its own, never in "… left out as lent", with no day.
  In 中文: 寄售中 …, … 寄售在外，不算可用; in Français: en consignation
  (…), … en consignation, exclus.
- **MC-4709** *(ADR-099 amended, R11; CS4a)* Movements of goods on
  consignment. As the demo Owner, open Movements for an item handed
  over on a consignment record and on a loan: the consignment record's
  hand-over reads "Moved: on consignment", For its CSG- number, and the
  loan's "Moved: lent". Report some of the record sold: its shipment
  reads "Shipped", from the store's place, For "SO-… · CSG-…", each a
  link to its page. Open the item's stock card and export Movements:
  the same words, and For "SO-… · CSG-…". In 中文: 移库：寄售; in
  Français: Déplacé : mis en consignation.
- **MC-4710** *(ADR-099 amended, R11)* A pile at a store. As the demo
  Owner, open Stock and an item a store holds on a loan and on a
  consignment record, then its row: the store's place reads "With
  {store}", then "Lent on LN-…" and, on a line of its own, "On
  consignment on CSG-…", each number a link. The Lot view and the lot's
  page say the same; on Stock, Start tracking lots reads "… with
  {store}, lent on LN-… and on consignment on CSG-…", and the lots'
  button "… show the lots with {store} on LN-… and CSG-…", each record
  by its number alone. In 中文: 寄售单 CSG-…, … 在 {store} 处，借出单
  LN-…，寄售单 CSG-…, and the lots' button "…显示在 {store} 处的批次，
  LN-… 和 CSG-…", never 借出单 before CSG-…; in Français: En
  consignation sur CSG-…, « … afficher les lots chez {store} sur LN-… et
  CSG-… », never « prêtés ».
- **MC-4711** *(ADR-099 amended, R9, R11)* The sale a report made. As
  the demo Owner, on a consignment record's page, open a sale under
  Sales reported: the sale's page says, under its title, "reported sold
  from consignment record CSG-…", the number a link back to the record;
  it is shipped, so no Ship and no Pick list. Beside Confirmed it reads
  Sold at the store, never All shipped, and "Everything was sold at the
  store. Close the order?"; on Orders its row reads the same chip. A
  sale a loan's holder bought (MC-4724) reads Sold by the holder and "…
  sold by the holder.". Back returns to the record's page. In 中文: 由寄售单
  CSG-… 登记售出, 在对方处售出, 货物已全部在对方处售出。关闭订单？; in
  Français: déclarée vendue sur le bon de consignation CSG-…, Vendu chez
  le magasin.
- **MC-4712** *(ADR-099 amended, CE5)* Close on a consignment record.
  As the demo Owner, on a consignment record with goods at the store,
  More, then Close what will not come back…: under the rows, "If the
  store pays for goods lost in its care, use Report sold instead."; on a
  loan's Close, no such line. In 中文: 如果由对方赔付，请改用“登记售出”。;
  in Français: Si le magasin paie les marchandises perdues pendant
  qu’il les avait, déclarez-les plutôt vendues.
- **MC-4713** *(ADR-099 amended, R11, R14; #881)* A lot at a store,
  then sold to it. As the demo Owner, open the page of a lot a
  consignment record handed over: its places list the store's place,
  "On consignment on CSG-…", with the record's contact, if it has one,
  "Contact on CSG-…: …" (中文 "CSG-… 的联系人：…", never 借出单), and
  above Who received it, "Nothing from this lot has left the business." Report some of it sold: the store's
  place holds the rest, and Who received it names the store with the
  sale, "Received by 1 partner". On a lot only our own people received,
  as in MC-4670, two of them under different words: "Received by 2 of
  our own people", never "partner", each its own row; Back from a row's
  link puts focus on that row. A lot a partner and our own people
  received reads "Received by 1 partner and 1 of our own people". In
  中文: 2 位本公司人员已收货; in Français: Reçu par 2 membres de notre
  personnel.
- **MC-4714** *(ADR-099 amended, R11)* A store's page. As the demo
  Owner, open the page of a store that holds goods on a loan and on a
  consignment record: Lent and borrowed lists "Lent to them · 1" with
  the LN- record alone, and beside it "Consigned to them · 1" with the
  CSG- record, its card saying Sent on; its See all opens On
  consignment filtered to the store, and Back returns. Turn off In use:
  refused, "{store} still holds goods lent on LN-…: take them back, or
  close what will not come back, on each record. {store} still holds
  goods on consignment on CSG-…: report them sold, take them back, or
  close what will not come back, on each record. Then retire {store}."
  In 中文: 寄售给对方, 仍持有寄售单 CSG-… 上的货; in Français: En
  consignation chez ce partenaire.
- **MC-4715** *(ADR-099 amended, R11)* A store's place. As the demo
  Owner, open Locations: With others' line says "A lent record or a
  consignment record makes these places…", and a store a consignment
  record handed goods to is a row, "With {store}". Choose that place as
  Move's To, or edit it by its id in an old tab: refused, "That place
  stands for goods with {store}, which move only on their record, in
  Lent and borrowed.", and "… is kept by their lent and consignment
  records". In 中文: 借出单或寄售单; in Français: un bon de prêt ou un bon
  de consignation.
- **MC-4716** *(ADR-099 amended, R11)* The Activity log and the
  export. As the demo Owner, raise a consignment record, hand it over
  and move its day, then open Settings, Activity log: the rows read
  "Consignment record raised", "Consignment record handed over" and
  "Next report due moved", each for a Consignment record CSG-…; a
  loan's rows still read "Lent record raised". Report 1 sold with
  KNH-0412: its "Reported sold" row reads Report no. KNH-0412 (No de
  relevé; 对方销售清单编号), and so does a loan's (MC-4724). Numbering lists
  Consignment records, CSG-. Export the organization's data: README.txt
  says what lent_record_sales.csv and lent_record_sale_lots.csv hold,
  and both files are in the zip. In 中文: 寄售单已开, 下次对账日已改期; in
  Français: Bon de consignation établi.
- **MC-4717** *(ADR-099 amended, R11)* Recently opened and Movements'
  chip. As the demo Owner, open a consignment record, then a loan, then
  Home: Recently opened reads "CSG-… · Consignment record" under the
  store's name, and "LN-… · Lent record"; the top bar's Recently opened
  says the same. On Movements, find the record by its CSG- number: its
  option reads "CSG-… · {store} · On consignment", never Lent; choose
  it: the chip reads "Consignment record: CSG-…". In 中文: 寄售单,
  寄售单：CSG-…, its option 寄售中, never 借出中; in Français: Bon de
  consignation.
- **MC-4718** *(ADR-099 amended, R14; #878)* Help on goods held. Open
  Help, Lent and borrowed, If something is refused: the line on goods
  held for a confirmed sale says to ship that order first, or edit the
  record to what can go, and that another lot does not help; goods
  issued to a run, to choose another place or close the run first.
  Never "choose another lot". The same in Français and 中文.
- **MC-4719** *(ADR-099 amended, R5; CS12a, CS15a)* A reported sale's void
  cancels the sale. As the demo Owner, note an item's Free on Stock and
  Home's To ship, then on a consignment record with that item at the
  store, Report sold 2 of it. On the sale, delete its draft invoice,
  then Void its shipment with a reason: the sale reads Cancelled, with
  nothing left to ship and no Ship, its summary's Still to ship and its
  line's Outstanding both —; Free and To ship read as before the
  report. The sale's History has, just above Shipment voided, a row
  Order updated, Status Cancelled, Reported from the record, Shipment
  the sale's own number, as a shipment is named, and no reason. Report
  sold again with the same report number: no amber line, and a new sale
  with a new number. In Français: Commande modifiée, Statut, Annulée,
  Expédition; in 中文: 订单已更新, 状态, 已取消, 发货.
- **MC-4720** *(ADR-099 amended, R5; CS14a; review 46)* The void
  dialog's warning. As the demo Owner, open the sale a report made (from
  MC-4707's) and, on its Shipments tab, press Void on the shipment: the
  warning reads "Only for a report that was wrong. Voiding undoes it on
  CSG-…: Sold goes down, the goods count as still with {the store}, and
  this sale is cancelled. No goods move. If the store sent goods back,
  take a return instead.", and never "the order can ship again"; under
  Why, "The store counted wrong, the report was typed twice, or it was
  typed on the wrong record.". On a loan's reported sale (MC-4724) the
  partner's name in place of the store and "The holder counted
  wrong…". Close the sale first, from its "Close the order?" line, and
  press Void again: the same warning alone, never "This order is
  closed. Voiding reopens it". In 中文 at 390 px, the record's number,
  CSG-…, stays on one line. Cancel, then press Void on an ordinary
  sale's shipment: it reads "Only for a box that has not left…", as
  before. In Français: "… L’annulation les retire de CSG-… : Vendu
  diminue…"; in 中文: "仅用于登记有误的情况。作废会撤回 CSG-…
  上的这次登记：已售数量减少，货物仍算在…处，这笔销售同时取消。货物不会移动。…",
  and 对方数错了、同一份清单登记了两次，或登记到了别的单上。.
- **MC-4721** *(ADR-099 amended, R12, R13; CS11a)* Help on goods on
  consignment. On On consignment's empty state (a new organization, or
  one with no record), Learn more opens Help at "Goods on consignment";
  open Lent and borrowed's guide: it says what the tab is, how to
  Consign…, Hand over, Report sold, what Take back and Close do and that
  a tab's number counts its open records, closed ones being under All. In
  Orders' guide, the line on a reported sale's Void; in Invoices', the
  line on the draft invoice a report makes. In Inventory's guide, goods
  on consignment in the not-usable line, Reorder's line and a holder's
  place; in Home's, the Lent and borrowed · On consignment tile and its
  late line; in Returns', the store offered last under Put it in. The
  same in Français and 中文, where the guides say 显示为 for a word the
  screen shows and 算作 for how goods count, never 读作.
- **MC-4722** *(ADR-099 amended, CE6, CE13)* A return after a reported
  sale, back with the store. As the demo Owner, open CSG-000001 and
  note its Sold and Still with them; open the sale a report made on it
  (Sales reported), and press Take a return: Put it in lists our places,
  then last "With Kerrisdale Natural Health (consignment record
  CSG-000001)". Choose it, return 1 of a line, and Receive return: back
  on CSG-000001, that line's Sold is 1 lower and Still with them 1
  higher, and the store's place on Stock holds 1 more on consignment;
  the order's History row names the record, and its Lines tab has no
  line "To send replacements, raise a new sale.". Report the rest of the
  record sold, so it closes, then open Take a return on that sale
  again: the store is not offered, and the goods go to a place of ours.
  In Français: "Chez Kerrisdale Natural Health (bon de consignation
  CSG-000001)"; in 中文: "在 Kerrisdale Natural Health 处（寄售单
  CSG-000001）".
- **MC-4723** *(ADR-099 amended, CE10; CS25a)* A report number on another
  record. As the demo Owner, open CSG-000001 at Kerrisdale Natural
  Health and press Report sold…. Type knh-0412, in small letters: the
  line of MC-4707, "knh-0412 was already recorded on this record: …",
  the number as typed. Type KNH-0388, reported on the
  closed CSG-000003: "KNH-0388 was already recorded for this store on
  {day}, as SO-… on CSG-000003. That is expected when one report covers
  several records."; report 1 sold with it, and the save works. Press
  Report sold… again and type KNH-0388: now on this record too, the
  line names this record's sale alone, "KNH-0388 was already recorded
  on this record: on {day} as SO-…. Check that this is not the same
  report typed twice.", never "expected"; in 中文 "KNH-0388 已在本单登记过：
  …（SO-…）。请确认不是同一份清单重复登记。". The line stays so
  however many of the store's other records have the number: with
  KNH-0388 reported on three more of Kerrisdale's records, it still
  names this record's sale, never "expected". Open the new sale and press Edit: under Reference, "The
  store’s report number. Changing it here changes it on CSG-000001
  too."; on a loan's reported sale, "The holder’s…". Edit its Reference
  to KNH-0389 and save:
  the record's Sales reported reads KNH-0389, and Report sold… with
  KNH-0389 names that sale. Edit it back to KNH-0388. Delete the new
  sale's draft invoice and void its shipment:
  KNH-0388 names CSG-000003 alone again. In 中文: "这家的 KNH-0388 已在 … 登记过（SO-…，
  CSG-000003）。一份清单包含几张单据时，这是正常的。", the record by its
  number alone; in Français: "… sous SO-…, sur CSG-000003. C’est normal
  quand un même relevé couvre plusieurs bons." On the late loan with
  Northside Pharmacy (MC-4724), Report sold… with a number already
  reported on it says 本单 and « ce bon » too, never 寄售单.
- **MC-4724** *(ADR-099 amended, R15; CQ6a)* Report sold on a loan a
  partner holds. As the demo Owner, open the late loan with Northside
  Pharmacy: no Report sold… button beside Take back…; under More, Report
  sold… comes after Close what will not come back…. Open it: the same
  dialog as a consignment record's, with no Next report due; its first
  field reads Holder's report no., "The last day the holder's report
  covers." under Sales up to, and a later day than today is refused,
  "Choose the last day the holder's report covers: today or an earlier
  day."; never "the store". Report 2
  gummies sold at any price: the page lands at its title, the lines show
  Sold 2 beside Lent and Still with them 2 lower, Sales reported lists
  the sale, and Print shows Sold beside Back. Open the sale: "reported
  sold from lent record LN-…", a link back; Take a return's Put it in
  offers no "With Northside Pharmacy" (cancel it); Void shipment's
  warning says "If Northside Pharmacy sent goods back", not "the
  store"; its Shipments tab reads "{date} · Sold by the holder, nothing
  sent". Delete the draft invoice and void the shipment: the loan
  reads as before, Sold gone, the sale greyed and undone. Open the loan
  with Priya, our own people: More has no Report sold…. Help's Lent and
  borrowed guide says the same: Report sold… is for a record On
  consignment or a loan a partner holds, a loan our own people hold
  refused. In 中文: 更多 里有
  “登记售出…”，销售单上 “由借出单 LN-… 登记售出”; in Français: « déclarée
  vendue sur le bon de prêt LN-… ».
- **MC-4725** *(ADR-099 amended, R15)* A consignment record past its
  day, in the bell. As the demo Owner, start the server and wait a
  minute: beside MC-4641's notices, the bell holds "CSG-000001 is past
  its report day", "Kerrisdale Natural Health. Report what the store
  sold, or move the day.", a notice of its own; it opens CSG-000001.
  CSG-000004, due in 5 days, and CSG-000002, still to hand over, are
  not told. Restart the server: no second notice. On CSG-000001, Move
  the day… to a day ahead, and nothing more is told until that day has
  passed. A member whose role only sees stock is told nothing; one with
  Warehouse is. In Roles, Receive, ship or transfer stock says "Also
  told when a lent record is late back, a borrowed one late to give
  back, or a consignment record past its report day." In 中文
  "CSG-000001 已过对账日" and "Kerrisdale Natural Health。请登记售出，或改期。";
  in Français « CSG-000001 : en retard de relevé ».
- **MC-4726** *(ADR-099 amended, CS28a)* A record's Movements, whole. As
  the demo Owner, open CSG-000001, report 1 of a line sold, and take a
  return of it back with the store (MC-4722). Open Movements from the
  record's page, by "All movements of CSG-000001" under its items, which
  a role that may not see stock is not offered: beside the hand-over's rows, Moved: on consignment,
  each reported sale's rows Shipped out of Kerrisdale Natural Health
  with its sale and the record, a voided report's rows back, and the
  return's row into Kerrisdale Natural Health; no row of CSG-000003,
  the same store's other record. For a lot, its rows into the store less
  its rows out of it are the lot's Still with them on the record's page.
  Export: the same rows. Set From to the day after the hand-over: the
  chip still reads "Consignment record: CSG-000001", never "Lent
  record". Open the sale's own All movements: its shipment and the
  return alone, as before.
- **MC-4727** *(ADR-099 amended, CS29a)* A lot under the store's
  minimum, kept. As the demo Owner, give Kerrisdale Natural Health 120
  days left needed on a lot, raise a consignment record to it of an item
  by lot, and in Hand over choose by hand one lot with fewer than 120
  days left and one with more. After Hand over, History reads "Handed
  over, received by … · {lot} under the store’s 120 days · Demo Owner",
  naming the short lot alone; Print shows "Under your 120 days" under
  that lot's expiry and nothing under the other's. Change the store's
  days to 30: the line and the paper are unchanged. Undo hand-over: the
  line is gone with the hand-over. A store with no days needed: no such
  line. In 中文: "{lot} 剩余不足对方要求的 120 天", and on the paper in the
  store's 中文 "不足贵方要求的 120 天"; in Français: "{lot} sous les 120
  jours restants qu’exige le magasin", « Sous vos 120 jours restants ».
- **MC-4728** *(ADR-099 amended, CS31a)* Report sold on a record whose
  day has passed. As the demo Owner, open CSG-000001, late, and press
  Report sold…: Next report due is empty, required, and reads under it
  "{day} has passed. Choose the next report’s day." Type 1 sold of a
  line and press Report sold: the dialog stops at Next report due,
  nothing saved. Choose a day two weeks ahead and save: the record is
  late no more on On consignment, its Late filter and Home's tile, and
  the bell tells it not again. Open CSG-000004, due in 5 days: Report
  sold… keeps its day, which may stay. On a late record, report all
  that is with the store sold: no day is asked, and the record closes.
  In 中文: "{day} 已过。请选择下一次对账日。"; in Français: « Le {day}
  est passé. Choisissez la date du prochain relevé. »
- **MC-4729** *(ADR-099 amended, CS30a)* A reported sale's shipment. As
  the demo Owner, open a sale a report made on CSG-000001 (Sales
  reported) and its Shipments tab: the card reads "{date} · Sold at the
  store, nothing sent", with no Edit shipment details, no Packing slip
  and no Download PDF; its draft invoice's link and Void, once the draft
  is deleted, are as on any shipment. A voided one reads the same,
  struck through. Open any ordinary sale's shipment: its carrier, Edit
  shipment details and Packing slip are as before. In 中文: "{date} · 在对方处售出，没有发货"; in Français:
  « {date} · Vendu chez le magasin, rien n’a été expédié ».
- **MC-4730** *(ADR-099 amended, CS32a)* Hand over's count. As the demo
  Owner, open CSG-000002, still to hand over, press Hand over… and
  Choose the lots by hand. On a line, type more than its quantity: under
  it, in red with a mark, "{sum} of {quantity} chosen: {over} too many";
  type less: "…: {under} more to choose"; Hand over is off. With a
  screen reader on Hand over, it reads those lines as its description.
  Make each line add up: the line reads grey, "{quantity} of {quantity}
  chosen", and Hand over is on. The same on a loan's Hand over, and in
  Report sold… on CSG-000001: type 3 Sold on a line, Choose the lots by
  hand, and make its lots 6, then 1: "6 of 3 chosen: 3 too many", "1 of
  3 chosen: 2 more to choose". In 中文:
  "已选 70，应为 50：多了 20", "已选 0，应为 20：还差 20"; in Français:
  « 70 sur 50 choisis : 20 de trop », « 0 sur 20 choisis : encore 20 à
  choisir ».
- **MC-4731** *(ADR-099 amended; #873's 28)* A lot's flag, and the late
  chip. As the demo Owner, open a consignment record with a lot flagged
  "Fewer than {days} days left" and report all of that lot sold, or a
  loan with a lot flagged "Expires before it is due back" and take all
  of it back: the flag is gone from that lot's row, and stays on a lot
  the holder still has some of. Open CSG-000001, late, with the
  browser's console open: no warning "`<div>` cannot be a descendant of
  `<p>`" beside Next report due's late chip; the same on a late loan.
- **MC-4732** *(ADR-099 amended, CS34a)* Why a shipment offers no Void.
  As the demo Owner, open a sale a report made on CSG-000001, with its
  draft invoice: under the shipment's heading, "This shipment has a
  draft invoice. Delete it first to void the shipment.", and no Void.
  Issue an ordinary sale's draft invoice: its shipment reads "This
  shipment is billed on INV-…. Void the invoice first to void the
  shipment." Delete the draft, or void the invoice: Void is back and the
  line gone. As a member who may not ship: no such line. A voided
  shipment: none. In 中文: "这次发货有一张发票草稿。要作废发货，请先删除草稿。", "这次发货已开具发票 INV-…。要作废发货，请先作废发票。";
  in Français: « Cette expédition a un brouillon de facture. Supprimez-le
  d’abord pour annuler l’expédition. »

## 48. Count sheets (ADR-101)

A place's stock listed, counted line by line and submitted once, on a
count sheet numbered by a series of its own.

- **MC-4801** *(ADR-101, R2, CW2a)* Numbering has a row for count sheets.
  As the demo Owner, open Settings, Organization, Documents, Numbering:
  Count sheets follows Purchase orders, before Lot codes, CNT-, 6 digits,
  Never, Prints as CNT-000004 after `npm run seed:demo`'s three sheets,
  CNT-000001 where no sheet has been started. Type CN-
  as its prefix: "Credit notes and count sheets would print the same
  numbers. Give each its own prefix.", and Save numbering stays greyed
  out. In Français: Feuilles de comptage; in 中文: 盘点单.
- **MC-4802** *(ADR-101, R9)* A submitted sheet's corrections in
  Movements. Submit a sheet with one line short and one over, and open
  Movements: both corrections are at the top, "Corrected: miscount" and
  "Corrected: found", each For the sheet's number, a link to the sheet.
  From the sheet, follow its movements: only those two are listed, under
  the chip "Count sheet: CNT-…", with In and Out and no Balance. Export:
  For holds the sheet's number on both rows. × on the chip lists every
  movement again. In Français: « Feuille de comptage : CNT-… »; in 中文:
  盘点单：CNT-….
- **MC-4803** *(ADR-101, R8)* A submitted sheet's CSV. Download it: a row
  for each line, with its number, the place counted and the shelf by
  their whole paths, the book, the count, the difference with its minus,
  and Matches, Over, Short or Not counted; the line not counted has no
  count, difference, person or time. The times are in UTC, as their
  headers say. The Activity log says a count sheet was exported.
- **MC-4804** *(ADR-101, R1, R11)* Inventory's third tab, Count sheets.
  From Stock with Low stock on, press it: the address is
  /inventory/count-sheets, Inventory stays lit in the menu, which gains no
  link, and the browser's Back returns to Stock with Low stock still on.
  In an organization with no sheet yet: "No count sheets yet.", what one is for and New count
  sheet…; as a member who may not correct counts, "Whoever may correct
  counts can start a count sheet." where the button would be, with sheets
  listed too, and no button. With sheets: the open
  ones first, then the newest; each its number, its place by its path, its
  status and "3 of 5 counted". Differences reads Shown once submitted
  until then, "3 lines differ · Accuracy 92%" after, and a dash on a
  cancelled sheet. Press Open, Submitted or Cancelled: only those, and
  pressed again, all; one with none names itself, with Clear filters. At
  390 px: a card each, its place never cut before its shelf. In Français:
  Feuilles de comptage; in 中文: 盘点单, 盘点中, 待复核, 已提交, 已取消.
- **MC-4805** *(ADR-101, R2, S5a)* New count sheet…. Place to count offers
  every place of our own in use by its path, one with places inside before
  them; no retired place and none that stands for whoever holds goods.
  Choose a shelf with stock: "5 lines on hand here.". Before Start
  counting is pressed, the field itself refuses a place an open sheet
  covers, itself or one above or under it, naming the sheet; one with
  nothing on hand; one with more than 500 lines, saying how many; and one
  with a retired place inside that still holds stock, naming that place.
  Another place chosen clears it. Start counting with no place: "Choose
  the place to count.", focus on the field. Cancel or Escape: the list,
  focus on New count sheet…. Start counting on a place with stock: the
  sheet is made, its number the next one, and nothing moves in Movements.
  A long path wraps in the field at 390 px, its shelf whole.
- **MC-4806** *(ADR-101, R3, R4)* A count sheet, Counting. Start one at a
  place with shelves: its page opens, focus on its number, with its place,
  "0 of 5 counted" and who started it. Every line has a field, its shelf
  first and each shelf's lines together; a sheet of one shelf has no Shelf
  column. No book quantity is anywhere on the page, for an Owner too. Type
  a count and press Tab: "Saved 09:20" and your name, and the progress
  moves on. Type 0: it is counted. Empty a field: Not counted. Type -3 or
  abc: refused under the field, what was typed kept. Offline, type a count
  and leave the field: why, "Not saved. Try again.", the figure kept;
  Finish counting goes to that field, and leaving the page asks first; back
  online, Try again saves it. As a member who may not move stock: the
  counts greyed, whom to ask, and no Finish counting.
- **MC-4807** *(ADR-101, E1a)* Finish counting. Leave two lines empty and
  press it: how many are counted, and the two by name, ten at most, then
  "and 12 more". Keep counting or Escape: the page, focus on Finish
  counting. Finish counting: To review, focus on the number and the counts
  as text; as a member who may not correct counts, "Counting is finished
  and waits for review.", whom to ask to review it, and no book quantity.
  On a slow connection, type a
  count, press Finish counting at once, go offline, and press Finish
  counting in the confirm: it closes, the sheet still Counting, and focus
  is on that field, its figure kept. In a second tab
  left open from before, type a count: it says counting is finished, and
  Show the sheet as it is now does so.
- **MC-4808** *(ADR-101, R3, J4)* Counting on a phone, at 390 px. Each line
  is a card; its field opens the number pad and names the unit. Finish
  counting stays at the foot of the screen, 44 px tall at least, and the
  last card scrolls clear above it; its confirm fills the screen, with a
  Close. Turn the phone while a count is half typed: it is kept. After a
  Count again: "1 line was sent back to be counted again.", which names no
  one; the lines sent back come first, empty, reading Count again,
  the earlier count nowhere; the others follow as text, after "The other 4
  lines do not need counting again: 3 saved, 1 not counted."
- **MC-4809** *(ADR-101, R5, R7, I1)* A count sheet, To review, as whoever
  may correct counts. Count one line short, one over, one as its book, and
  leave one empty; finish counting, then receive some of a fifth line's
  item at its shelf and reload. The totals: Matches, Over, Short, Moved
  since listed, Not counted. The line that moved is first, ticked, "Now
  470 each" under its book and no difference; then the largest difference;
  the line not counted last. No count can be typed. Submit count is greyed
  and the amber line says why; See what moved opens Movements at that item
  and shelf, and Back returns. Count 1 line again…: its confirm names the
  line; Count again: Counting, focus on the number, the line sent back
  first.
- **MC-4810** *(ADR-101, R6, R7)* Submit count. Its confirm says the sheet
  cannot be changed or undone afterwards, then lists each correction with
  its sign and each line not counted; on a phone it fills the screen, with
  a Close. Submit count: "Submitted CNT-000008: 2 corrections.", the
  record, focus on the number. With the confirm open, move stock of one
  line in a second tab, then submit: nothing is written, the reason names
  the line with focus on it, and the line is marked and ticked. Submit one
  sheet in two tabs: the second reads who submitted it, and when, over the
  record.
- **MC-4811** *(ADR-101, S7a)* A shelf retired after Start. At review,
  retire in Locations a shelf where a line differs and reload: that
  shelf's lines read Shelf retired, and Submit count is greyed with "… is
  retired and still holds stock. Put it back in use in Locations first, or
  count the other places one by one." Put it back in use and reload: it
  can be submitted. Where the retired shelf's lines all match or are not
  counted, nothing holds it.
- **MC-4812** *(ADR-101, R8, R9)* The record of a submitted sheet: how many
  lines were counted, its accuracy, who counted it, who submitted it and
  when; "Counted and submitted by the same person." only where one person
  did both. A line counted again says so. Download CSV gives the file. Its
  2 movements opens Movements under the chip Count sheet: CNT-000008, a
  line's own Corrected −2 each opens that correction alone, and Back
  returns to the sheet. Nothing on it can be changed. As a member who only
  sees stock: the same record.
- **MC-4813** *(ADR-101, R10)* More, Cancel count sheet, on a sheet Counting
  or To review: its confirm says nothing is written and the number is not
  used again. Keep it or Escape: the page, focus on More. Cancel count
  sheet: the list, "CNT-000008 cancelled", nothing in Movements; the sheet
  itself says who cancelled it and when. As a member who may not correct
  counts: no More.
- **MC-4814** *(ADR-101, R13)* The demo's count sheets. As the Owner of a
  demo made by `npm run seed:demo`, open Inventory, Count sheets: CNT-000002,
  Count shelf 2, To review, 2 of 2 counted; CNT-000003, Count shelf 3,
  Counting, 1 of 2 counted; then CNT-000001, Count shelf 1, Submitted, 3 of
  4 counted, "2 lines differ". CNT-000001 reads CNT-CAP 19 for a book of
  20, Damaged with "One cap cracked", CNT-JAR 32 for 30, Found, with
  "First count 34 each" under its count, CNT-LID matching at 50 and
  CNT-BAG Not counted.
- **MC-4815** *(ADR-101, R9)* A count sheet in the Audit log. Start one,
  finish counting, send a line back, finish again and submit; start
  another and cancel it. As the Owner, open the Audit log: Count sheet
  started, Counting finished, Sent back to be counted again, Count sheet
  submitted and Count sheet cancelled, each by its number, with how many
  lines and no quantity. A count typed adds no row. In Français and 中文
  each reads in that language.
- **MC-4816** *(ADR-101, R12)* Help's Count a place. In Help, open the
  Inventory guide: Count a place says to count when nothing is being
  received or shipped there, what an empty line means, what review can
  and cannot do, and what accuracy counts; the guide's first paragraph
  links to it. The same in Français and in 中文, where the record is
  盘点单 and never 盘点表.
- **MC-4817** *(ADR-101, S8a)* The full export's README. Download
  everything with at least one count sheet: count_sheets.csv and
  count_sheet_lines.csv are there, and the README's glossary says what
  their columns hold, in the language the app shows.
- **MC-4818** *(ADR-101, R19)* A second person submits. As the Owner, on
  Organization's Stock tab, Count sheets has "A count sheet is submitted by
  someone who did not count it", off, the line under it reading "Off:
  whoever counted a sheet may also submit it, as in a warehouse of one.
  The sheet then says one person did both." Turn it on: the line reads
  "On: whoever counted a line on a sheet cannot submit it. Someone else
  who may correct counts must." Save count sheets: "Count sheets saved",
  and the organization's History shows it from No to Yes. Count one line
  of a sheet and finish counting: Submit count is greyed, and the amber
  line says "You counted on this sheet, and someone who did not count it
  must submit it. Ask a colleague who may correct counts to submit it."
  Count again… and Cancel count sheet still work. As an Admin who counted
  none of it: Submit count works. Learn more opens Help's Count sheets.
  Turn it off again: the counter submits. As a member who may not change
  the organization: the switch is greyed, with no Save. In Français and
  中文 each reads in that language.
- **MC-4819** *(ADR-101, R18)* A tolerance, and both counts. On
  Organization's Stock tab, Count sheets has Tolerance (%), empty. Type 2
  and Save count sheets: "Count sheets saved", 2 kept, and the
  organization's History shows it; "2,5" in English, abc or 101 is refused
  with what to type. Count a line of 100 as 98 and one of 20 as 23, and
  finish counting: only the second reads Past the tolerance, first and
  ticked, and Submit count is greyed with "1 line differs by more than your
  organization’s tolerance. Count it again before you submit." Count 1 line
  again…: while Counting, the 23 is nowhere, for an Owner too. Count it 24
  and finish: "First count 23 each" under 24 each, Counted again, and
  Submit count works. The record shows both, and its CSV has 23 under First
  count. Empty the tolerance and save: any difference can be submitted. At
  390 px the card shows both counts. In Français and 中文 each reads in
  that language.
- **MC-4820** *(ADR-101, R16)* Why each line differs. At review of a sheet
  with one line short, one over, one matching and one not counted: Why
  reads Miscount on the short line, Found on the one over and a dash on
  the others. Change why… on the short line: the dialog names it with its
  difference, focus on Why, with Miscount, Damaged, Expired, Lost and
  Found. Choose Damaged, type a note and Save why: "Why saved", both on
  the line, focus back on Change why…, and lines ticked before still
  ticked. Reload: both are kept. Submit count's confirm says "−2 each ·
  Damaged". Once submitted, the record has both and no Change why…, its CSV
  has them under Why and Note, and Movements reads "Corrected: damaged"
  with "Count sheet CNT-…: " and the note. On another sheet, send a line
  with a note back and count it again: its why is Miscount or Found again,
  with no note. At 390 px the card has Why, the dialog fills the screen,
  and nothing scrolls sideways. In Français and 中文 each reads in that
  language.
- **MC-4821** *(ADR-101, R17)* A line added while Counting. On a sheet of a
  place with two shelves, press Add a line: something else is here… under
  the last line: the dialog, focus on Item. Press Add line at once: what is
  missing, at each field. Choose an item that tracks lots: Lot lists its
  own lots, and says a new one goes in by Count it in…; an item without
  lots has no Lot. Shelf lists the place's shelves in use, by path. Add
  line: the dialog closes, the line is at its shelf, focus in its field,
  and the progress counts one line more; a count half typed on another
  line is kept. Count it, finish and submit: over by all of it, Found, and
  in Movements. Add the same again on a sheet Counting: "… is already
  listed at that shelf, so no line was added. Count the listed line.", the
  line named. On a sheet of one shelf there is no Shelf. At review, and as
  a member who may not move stock, there is no Add a line. At 390 px the
  button is above Finish counting, the dialog fills the screen, and nothing
  scrolls sideways. In Français and 中文 each reads in that language.
- **MC-4822** *(ADR-101, R15)* Count this place… on Stock. As the demo
  Owner, open an item that tracks lots to its places: each place's row has
  Actions, with Movements and Count this place…. Choose it: New count
  sheet, the place in Place to count by its path, and how many lines are on
  hand there, every item's. Escape: focus is back on that row's Actions.
  Start counting: the sheet; the browser's Back: Stock, the item still
  open. On a place an open sheet covers, the refusal is at the field at
  once. An item without lots has it in its place's own menu, after
  Movements; a lot's row has none, nor a place with whoever holds goods. As
  a Viewer, a place's row has its Movements link and no Actions. At 390 px
  the place's Actions are beside its quantity, and nothing scrolls
  sideways. In Français and 中文 each reads in that language.
- **MC-4823** *(ADR-101, R14)* A count sheet on paper. On a sheet Counting,
  of a place with two shelves, one line counted: Print opens a PDF in a new
  tab, Count sheet and its number, the place, who started it and when it
  was printed; each line has its shelf, code, name, lot, expiry and unit,
  the count typed, and a line to write on for the others, long enough for a
  pen; no book quantity anywhere; Counted by and Date at its end. Print it
  on paper: nothing is cut off, a line is never split over two pages, and
  each page's foot has the number. At review, as the Owner, Print still has
  no book. Submit it: Print is now the record, with how many lines were
  counted, the accuracy, who counted and who submitted, Book, Counted,
  Difference and Result, and under a line why it differs, Counted again and
  its first count. Download PDF saves CNT-….pdf. A cancelled sheet has
  neither button. At 390 px the buttons wrap and nothing scrolls sideways.
  In Français and 中文 the app's language is the paper's.

## Regressions

Bugs a person could have noticed, checked again on every walkthrough. Newest
first.

- **MC-R136** *(A removed item image came back after a reload, #948)* As
  the demo Owner, on an item with two images, Remove one and, while its
  Undo shows, reload the page: it stays removed, 1 of 8. Remove the last
  one and, while Undo shows, choose the same photo again: it is added,
  not refused as already on the item. Remove an image and, while Undo
  shows, Make cover on another: the order changes and the removed image
  stays gone. Choose a file that is not added (with DevTools' network
  Offline until its tries are spent): its Not added row has a ×, which
  closes it. Each in Chrome, Safari and Firefox, and on an iPhone, by
  closing the tab after a Remove too.

- **MC-R135** *(Several images chosen at once took the API down, #917)*
  As the demo Owner, open an item with no images and choose four photos
  at once under Images: one row reads Uploading, the other three
  Waiting, and they are added one after another in the order chosen.
  Paste a screenshot while they go: its row joins the end. With
  DevTools' network set to Offline while a row uploads, it reads Trying
  again, 1 of 3; back Online, it is added after a few seconds and the
  rest follow. In français and 简体中文 the rows read En attente and
  Nouvel essai, 正在重试.

- **MC-R134** *(A reset or a change kept the current password, #904)* On
  Account, before typing anything, Change password shows Forgotten it?
  Email me a reset link under Current password: press it, and it says a
  link is on its way and you are still signed in. Type the right current
  password and the same again as the new one: the refusal says This is the
  password you use now. Choose a different one., on New password, and
  nothing changes. A wrong current password shows the refusal with the
  link still under the field, once. On Forgot your password, a reset link
  given the current password refuses it the same way, the link kept; in
  français and 简体中文 too.

- **MC-R133** *(A name typed in Received by while Take from's places were
  read lost its end, #900)* As the demo Owner, with the browser's network
  slowed (DevTools, Slow 3G), open a lent record to hand over and press
  Hand over…; while the grey bars show, click Received by and type
  "Dana Ruiz": when Take from is drawn, the focus stays in Received by
  and the whole name is kept. Hand over: Received by reads "Dana Ruiz"
  on the record. Opened without typing, the focus is on Take from, as
  MC-4613 says.

- **MC-R132** *(Quantities in dialogs at four places, "24.0000" beside
  the page's "24", #160)* As the demo Owner, read each dialog's words for
  a quantity with padding zeros: there are none, and only a field typed
  into keeps its four places. On Inventory, a lot's Move… and Move to
  another lot each name the place by its path, "Main › …", then "24 each
  on hand" as the row writes it; in 中文 "，现有 24 个", no "——".
  CALM-RUN-02's Release: what a
  line needs, a shortfall, and "Chosen … of …" once Choose lots is open.
  PO-DEMO-4's Close short: "… of … received.". SO-DEMO-1's Authorize a
  return, Shipped and Returned, and its invoice's Credit lines. Record
  output, Close a run, Set cost and an invoice line's "as shipped" too.
  Two refusals the server words, each sent past the dialog's amber line,
  write their numbers as the page does too, never with four places:
  a confirmed sale's Ship with a line past what is outstanding, "That is
  more … than was ordered. … ordered, … already shipped."; a run's
  Release from a place short of a lot-tracked component, none of it
  expired, "Not enough … in lots at that location: … needed, …
  short.". So do Ship's "Not enough … at that location" and "Not enough
  of lot …: … chosen, … short.", a return past what shipped, "… shipped,
  … already returned.", a run's Close short of what it was issued,
  "… to consume …: … short.", and a return past what an RMA has left,
  "RMA-… has … of … left to come back", at Receive and at Link a return.
  Also a lot returned past what shipped, "More of lot … than was
  shipped.", a return past what shipped before lot tracking, an RMA past
  what the customer holds, and Release's lots chosen by hand that do not
  add up, "add up to …, but … is needed".

- **MC-R131** *(Edit a line's notice said "agreed with the supplier" on a
  sale too, S6a)* As the demo Owner, raise a sale with one item and
  confirm it; on the line's ⋮ menu, Edit: the notice reads "This order
  has been confirmed. Changing the quantity or price amends what was
  agreed with the customer.". The same on a confirmed purchase ends "with
  the supplier.". In Français, on the sale: "… change ce qui a été
  convenu avec le client."; in 中文: "此订单已确认。修改数量或价格将变更与客户的约定。".

- **MC-R130** *(Edit could not empty a partner's code, tax ID or notes,
  #307's 2)* As the demo Owner, on Partners, add Emptied Co with a Code,
  a Tax ID and Notes. On its page, Edit: empty all three and Save: the
  line under its name reads "No code or tax ID", and Notes is gone. Edit
  again: the three are empty.

- **MC-R129** *(Back after Raise as draft opened New order again, empty,
  #458's 30)* As the demo Owner, press Raise an order on Home, choose
  Selling, a customer, an item and a quantity, and press Raise as draft:
  the order opens. Press Back: Home, not an empty New order. The same from
  Orders' Raise an order: Back returns to Orders. Reorder's Buy, raised,
  still returns to Reorder (MC-4215).

- **MC-R128** *(Release offered Choose lots where the run is made, took
  the lots chosen and never used them, #777)* With a lot-tracked
  component in two lots on one shelf, plan a run Made at that shelf and
  press Release; Pick components from that shelf: the component reads
  Already here, with no Choose lots, and a line under the lots says
  nothing moves now and close takes these lots then, earliest expiry
  first and never an expired one. Pick another shelf: Choose lots is
  back and the line is gone. Do it in Français and 简体中文 too.

- **MC-R127** *(Close finished a run with no output recorded, with no
  warning, then blamed the yield, #788)* Release a run and, recording no
  output, press Close run: an amber block above the fields says no output
  is recorded, that closing now says the run made nothing, and that a
  closed run cannot be opened again; Record output… is the main button,
  Close anyway beside it. Press Enter in an amount: nothing closes. Press
  Record output…: Close shuts and Record output opens. Cancel it, press
  Close run again, then Close anyway: the run is Finished and the note
  says it was closed with no output recorded and its components' cost is
  a loss, with no word of the yield or of output recorded twice. Close a
  run with output recorded: no block, and Close run as before. Do it in
  Français and 简体中文 too.

- **MC-R126** *(After Release, Close opened with empty amounts until the
  page was reloaded, #792)* Plan a run, open it and Release it, then,
  without reloading, press Close run: each stocked component's Actually
  used is filled with its planned amount, and Close run closes the run
  with no error.
- **MC-R125** *(A long tracking number ran off the packing slip's right
  edge, #785)* Ship a sale, then in Edit shipment details type 100
  letters W as the tracking number and 100 letters M as the carrier.
  Print its packing slip on A4: the number and the carrier each wrap
  inside the Shipment block, nothing passes the page's right edge, and
  Ship to, Shipped from and Shipment keep their equal widths. Do the
  same for a customer whose Document languages are two.

- **MC-R124** *(A document in two languages printed each value once for
  each language, its dates the first language's way, #747)* Set a
  customer's Document languages to English then 简体中文. Ship one of its
  sales with Carrier UPS and tracking number 1Z999AA10123456784,
  invoice it and issue, credit part of it with a reason, make its pro
  forma, and authorize a return with a reason; print a purchase order
  for a supplier set the same way, with Deliver by, a reference and a
  note. On each of the six PDFs a label reads in both languages, in grey,
  and its value once, in black: Shipped / 发货日期, Order / 订单, Carrier /
  承运商: UPS with one colon, the tracking number on a line of its own,
  whole, Credits invoice / 冲减发票 INV-… · its day, Reason / 原因: as
  typed, Raised by / 经办人 and your name once, Tax registration / 税号,
  Total / 合计 (CAD), and Page / 页码 1 / 2 at every page's foot. Every
  date, the lots' Expires and a due day included, reads like 2026-12-03.
  Printed in black and white, a label with a colon still reads apart from
  its value. Set the customer to 简体中文 then English and ship again:
  承运商 / Carrier：UPS, with the Chinese colon and no space after it.
  French then English: the foot reads Page 1 / 2, Page once. A customer
  in English alone: Shipped Dec 3, 2026, Carrier: UPS and Page 1 of 2,
  as before.

- **MC-R123** *(Open listed purchases already received in full, and
  Fulfilled pressed was empty with no way on, #698)* On Orders, Open does
  not list PO-DEMO-14, which reads All received; press Fulfilled and it is
  there, beside PO-DEMO-3. With Fulfilled pressed, choose Partly received
  or shipped: the list reads "No orders match: Fulfilled and Partly
  received or shipped.", with Show all orders. Press it: All is pressed,
  the select reads Any, and every order shows. The same in Français and
  简体中文.

- **MC-R122** *(The gallery's and Home's Undo were the theme's filled
  button, their focus ring the accent, under 3 : 1 on the message, #545)*
  On an item's page, remove an image; on Home, as a newcomer, dismiss the
  welcome card. In each message, Undo is plain words in the message's own
  colour, as Items' Undo after Set category is, and Tab to it shows a ring
  in those words, plain to see. The same in light and dark.

- **MC-R121** *(A search finding nothing with a category on offered Clear
  search, which left the category on and the list still empty, #569)* On
  Items, choose a category, then search for zzz: the list reads "Nothing
  matches “zzz” with", the category's name, then "on.", with Show all
  items and no Clear search. Press it: the search box empties, the
  category chip goes, and every item of the tab shows. The same in
  Français and 简体中文.

- **MC-R120** *(History's side panel had no name, so a screen reader said
  "dialog" and nothing more, #549)* With VoiceOver on, open an item's page
  and press History: the panel is announced as "History, dialog". The same
  in Français and 简体中文, by their word for History.

- **MC-R119** *(On a type's tab, Uncategorised emptied said "Every item has
  a category." while other types still held items with none, #591)* On
  Items' Raw materials tab, with every raw material in a category and a
  product without one, choose Uncategorised: the list reads "Every raw
  material has a category.", with Show all items. On All, with the
  product still uncategorised, it lists the product; once the product has
  a category, it reads "Every item has a category." The same in Français
  and 简体中文.

- **MC-R118** *(seed:volume, run against a spare database, replaced the
  real volume database's manifest, so perf read another database's
  organizations, #731)* With `server/perf/volume-small.json` written for
  one database, run `npm run seed:volume -- --scale small` against
  another: it stops before writing a row, naming the database the
  manifest was written for and `--replace-manifest`. Run again with
  `--replace-manifest`: it seeds, and the old manifest is kept as
  `volume-small-<its seededAt day>.json` beside the new one.

- **MC-R117** *(Show more refused with "That cursor is not in this list",
  a developer's words with no next step, when the last row shown had been
  removed since, #648)* On Reorder points with more rows than one page
  shows, open it in two tabs; in the second, remove the last reorder point
  the first tab shows. In the first, press Show 50 more: the rows stay, and
  the line beside Try again reads "This list changed since it was shown.
  Refresh the list to read it again from the top." The same in Français
  and 简体中文.

- **MC-R116** *(Choosing an item on Plan a run moved the fields below it
  when its Recipe field came, so a place clicked in Made at's open list
  could be left unchosen, #750)* In the browser's developer tools, set the
  network to Slow 4G. Open Production, Plan a run, choose an item with a
  recipe and, at once, open Made at: an empty space the height of a field
  stands under Making, "Loading…" shows in it after a moment, then the
  recipe, and neither Quantity to make nor Made at nor its open list moves.
  A place clicked in the list is chosen.

- **MC-R115** *(A new account took `123456789101112` as its password,
  which met the length and nothing else, #725)* On Register, type
  `123456789101112` as the password and press Create account: it is refused
  as too easy to guess, the password field marked, and no account is made.
  On Account's Change password, `password1234567` is refused the same way,
  and the old password still signs in.

- **MC-R114** *(An order line's menu offered Edit after goods were
  received, then refused with "1.0000" and no next step, #241)* On a
  confirmed purchase of an item in kg, receive 1 kg against a line of 5:
  its ⋮ menu offers Close short but neither Edit nor Use list price. On a
  line with nothing received, both are still there. Where the refusal is
  still reached, it reads "1 kg has already been received against this
  item, so it cannot be amended. Close the line short, and raise a new
  order for anything more."; on a sale, "shipped". The same in Français
  and 简体中文.

- **MC-R113** *(The item's Names in other languages could not be read on a
  phone, its name one character a line, #589)* At 390 px, open an item
  with a variant of its own name and a missing required name: under Names
  in other languages, a card for the item and one for the variant, each
  naming it at its top, then each language under it, Required on
  documents under a required one, Missing with Add where a name is
  missing; nothing scrolls sideways. Add opens Edit names at that name.
  From 600 px it is a table again.

- **MC-R112** *(Cancel order cancelled at once, with no question and no
  Undo, #539)* On a draft purchase order, Tab to Cancel order and press
  Enter: a dialog asks "Cancel PO-…? It can’t be reopened.", focus inside
  it. Keep the order closes it and the order stays Draft; Cancel it
  cancels the order, its badge Cancelled. The same in Français and 简体中文.

- **MC-R111** *(The packing slip's signing line was printed once for each
  language, joined by a slash, and wrapped, #739)* Ship to a customer
  whose document languages are English and 简体中文 and open the
  packing slip on A4: under the lines, one row of three ruled lines,
  Received by (print name) with 签收人（正楷姓名） under it, Signature
  with 签名, Date with 日期; no slash between them, nothing wrapped, and
  no blank of underscores. On Letter the same. A customer in English
  alone gets the same row with one line of label each.

- **MC-R110** *(`org:invite` hid why it could not connect, and never
  checked the server, #733)* In `server/`, run `DATABASE_URL=<your local
  DATABASE_URL with a wrong password> npm run org:invite -- --list`: it
  says Could not connect to localhost / foundation, then `28P01 password
  authentication failed for user "app"`, Copy the External URL again
  from the database's Connect panel on Render, and Nothing was written;
  no Failed query, and nothing of the address. With the right password
  the list shows Connection not encrypted under Database. With
  `@no-such-host.invalid` as the host it says `ENOTFOUND` and the same
  next step.

- **MC-R109** *(Lot updated kept no values, so a corrected lot code was
  kept nowhere, #687)* Correct the code of a lot made here in Edit lot
  details, then open the Activity log: Lot updated names the item's Code
  and the Lot, and reads "Lot code: OLD → NEW". Change only its expiry
  to Not known yet: the entry reads "Expires: On a date → Not known yet"
  and the day it had, and no code. In Français "Code de lot"; in 中文
  "批次编码".
- **MC-R108** *(A sale's Returns tab was a blank panel with no return,
  #675)* Open a confirmed sale with no return and no RMA and choose its
  Returns tab: under the heading Returns, one line reads No returns yet,
  then "Nothing was authorized and nothing has come back." (#671's 9,
  MC-4410). Take a return and the lines give way to it. In Français the
  line reads "Aucun retour pour l’instant"; in 中文, "暂无退货".
- **MC-R107** *(Release's Pick components from and Plan a run's Made at
  listed every place by its bare name, parents and retired places among
  them, #666)* With Headquarters Office › Back Area › CA Product, open
  Plan a run's Made at, then a draft run's Release, Pick components from:
  each lists "Headquarters Office › Back Area › CA Product", never "Back
  Area" or "Headquarters Office" alone, and no retired place. Pick
  components from also leaves out a place marked not for use, such as
  quarantine. Two sites each with a "Shelf A" read apart.

- **MC-R106** *(A packing slip's From printed the shelf the goods left,
  not where they came from, #672)* Ship an order from a shelf inside a
  site, then open its packing slip: Shipped from reads the site's name and
  the site's address, or the registered address while the site has none,
  and the shelf's name is nowhere on the slip. The order's shipment and
  Movements still name the shelf. In Français the heading reads "Expédié
  de"; in 中文, "发货地".

- **MC-R105** *(A voided shipment's goods back read "Adjustment: shipment
  voided", in English in every language, #647)* Void a shipment, then open
  Movements with Reason Corrected: its goods back read "Corrected:
  shipment voided"; in Français, "Corrigé : expédition annulée"; in 中文,
  "调整：发货已作废", the Why column and the export alike. On a database
  with a shipment voided before November 2026, that row reads the same.

- **MC-R104** *(A search written a moment after a filter put the filter
  back, #636)* In Chrome's DevTools, Performance, slow the CPU 20 times.
  On Orders with Fulfilled chosen, type "acme" in the search and at once
  press All: once the list settles, the address reads
  `?status=all&search=acme` and All stays chosen, never Fulfilled again.

- **MC-R103** *(A main button under the pointer fell to about 3.7 : 1 in
  dark mode, #557)* In dark mode, on Items, rest the pointer on Add item
  without pressing: the button turns lighter, not darker, and its dark
  text reads at 4.5 : 1 or more with a contrast picker. In light mode it
  still turns darker under the pointer. The same with another accent
  chosen on Settings' Branding tab.

- **MC-R102** *(Home's Receive stock and Plan a run opened their lists,
  not their dialogs, #502)* Signed in as a role that may move stock, on
  Home, press Receive stock: Inventory opens with Receive stock's dialog
  already open. Cancel: the list stays as it was and the address has no
  `?receive`; Back returns to Home. The same with Plan a run, under More
  or as the main action: Production opens with Plan a run's dialog, and
  Cancel then Back return to Home.

- **MC-R101** *(Search below 900 px opened a full-screen sheet with no
  way to close it, #480)* On a tablet held upright, or the browser's
  device view at 820 × 1180 with touch, open Home, tap Search: Close sits
  beside the field, a fingertip tall. Tap it: the sheet shuts and Home is
  still there, not the page before. The same at 390 × 844, and in
  Français and 中文.

- **MC-R100** *(too many requests shown as "ThrottlerException: Too Many
  Requests", #483)* Start the API with `RATE_LIMIT_MAX=5 npm run
  start:dev` in `server/`, sign in, and reload Orders until it is refused:
  "Too many requests just now. Try again in N seconds." in English, and in
  Français and 中文 its own words, never the throttler's class name. Start
  the API again without it afterwards.

- **MC-R99** *(Back pressed right after Leave held on the next screen,
  #514)* In Chromium, DevTools → Network on Slow 4G. Open Customise Home,
  press Up on a tile, choose Orders in the menu, choose Leave, and press
  Back at once, before Orders draws: back on Home, with no "Leave without
  saving?". The same from the order form: Raise an order, type a
  reference, choose Inventory in the menu, Leave, then Back at once: back
  on the form.

- **MC-R98** *(a control focused under Help in a window under about
  1140 px, #272)* At 1024 px on Orders, open Help and press Tab twenty
  times: every stop is in Help, none on the page under it, and Raise an
  order is reached again only once Help is closed.
- **MC-R97** *(a list keeping the filter pressed when a link to it is
  followed while it is open, #302)* On Inventory → Reorder press
  Out, then follow a low-stock notice from the bell, or type
  `?tab=reorder&status=low` in its place (the old `?tab=reorder-points`
  too): Low is pressed and the
  list shows the low items, not Out's.
- **MC-R96** *(the order's Total cut under its actions on a computer, #221)*
  Open SO-DEMO-1 at 1440 px, in English, Français and 中文, at Standard and
  at Larger text (account menu → Text size), in light and in dark: each
  line's Total is in view beside its ⋮ without scrolling sideways. Scroll
  the Items table sideways: the columns before the Total pass under it, a
  grey line on its left edge while they do, the column cut there fading
  into it, so "200" cut to "20" never reads as a number, in light and in
  dark; gone at the table's right end. At 390 px only the ⋮ stays at the
  right, the same line and fade on its edge; the Total scrolls with the
  rest (#159). Any other table that scrolls sideways on a phone (an
  invoice's credit notes, Stock value) shows a grey shade at the side
  with more, gone once that side is reached.

- **MC-R95** *(focus falling to the page as an invoice was issued, #462)*
  With the keyboard alone at 1440 px, as the demo Owner. Open SO-DEMO-5's
  draft invoice, press Enter on Issue, then on the dialog's Issue: once the
  notice shows, focus is on the page's heading, which reads the number
  issuing gave it, and Tab goes on from there to History. A screen reader
  reads the number as focus lands.

- **MC-R94** *(focus falling to the page as Resend worked, #466)* With the
  keyboard alone at 1440 px, as the demo Owner on Members. Invite an
  address and send it, so it shows under Invited, then press Enter on its
  row's Resend: the row's three buttons grey while it sends, focus and its
  ring staying on Resend, and once the notice shows, Tab goes on from it
  to Copy link. With Mailpit stopped, Enter on Resend again: Couldn’t send
  the email opens; Close it, and focus is back on Resend. A screen reader
  names a greyed button as dimmed.

- **MC-R93** *(focus falling to the page as a section saved, the rail
  folded or Copy link's dialog closed, #155)* With the keyboard alone at
  1440 px, as the demo Owner. On Organization, choose another time zone and
  press Enter on Save time zone: it reads Saving…, then greys, keeping
  focus and its ring; Enter on it again does nothing, and Tab goes on from
  it. Press Enter on the rail's Collapse navigation: the rail folds with
  focus on its plate, showing »; Enter there opens it with focus on
  Collapse navigation. On Members, Invite an address with Copy link, and
  Done; then Enter on its row's Copy link under Invited, and Done: focus is
  back on Copy link. A screen reader names each, a greyed Save as dimmed.

- **MC-R92** *(A sale raised from Home saved as a purchase, #454)* As the
  demo Owner, press Raise an order on Home: Direction comes first, Selling
  and Buying as two cards, neither chosen. Choose Northside Pharmacy under
  Customer or supplier, an item and a quantity, and press Raise as draft: nothing is
  saved, "Choose Selling or Buying." shows under Direction, and focus is
  on Selling. Choose Selling and raise it: the order opens as a sale.
  Reorder's Buy 2 items on one purchase order opens it with Buying chosen.
  
- **MC-R91** *(A voided shipment's items faded below contrast, #214)* As
  the demo Owner on SO-DEMO-1's Shipments tab, in light and then dark
  mode: the voided shipment carries Voided beside its heading, and its
  items are struck through in the same grey as the "Voided …: Picked
  against the wrong order." line above them, no paler; its column
  headings read in the normal text colour.

- **MC-R90** *(On a phone, the lookup's list hiding its last Show all,
  #312)* As the demo Owner in Français at 390 × 844 (DevTools' iPhone 14),
  press the top bar's search button and type `pharm`: the list goes on
  past the middle of the screen, down to Tout afficher dans Partenaires in
  full, its last row, with nothing cut under the list's edge.

- **MC-R89** *(Plan run greyed with nothing saying why while the item's
  recipes load, then the fields jumping, #430)* As the demo Owner on
  Production, with DevTools' Network on Slow 4G, Plan a run and choose
  CALM-90CT in Making: Recipe reads Loading…, greyed, while Plan run is
  greyed; then, in the same place, "v1 (current) — makes 1,000", with
  Reference and the fields below it not moving. With No throttling,
  choose another item: no Loading… flashes. In 中文 正在加载….

- **MC-R88** *(The previews that ask once typing pauses, one read for the
  four, #355)* As the demo Owner on SO-DEMO-1, press Ship and choose where
  it ships from: each line's lots show a moment after. With `*preview*`
  blocked (DevTools → Network request blocking), change a quantity: Could
  not check stock., with no lots or Choose lots left from before. Unblock
  it and change the quantity again: its lots show, and the error goes.
  Type 120 in Plan a run's Quantity to make, a reorder point's Reorder
  point, or a quantity in Credit: each asks once typing pauses, and shows
  what the server works out.

- **MC-R87** *(Release saying an item has no recipe when the read of its
  recipes failed, found by the fix-ups' review)* As the demo Owner, Plan
  a run of BLEND-FOCUS, which has no recipe: 10, Made at Office, Plan run.
  Open the run and, with `*boms*` blocked (DevTools → Network request
  blocking), press Release: Could not load the item’s recipes. with Try
  again beside it, no "There is no recipe for this item yet", and Release
  greyed. Unblock `*boms*` and press Try again: There is no recipe for
  this item yet. In 中文 无法加载此物品的配方。, with 重试 beside it.

- **MC-R86** *(Plan a run reading a recipe's yield with its padding
  zeros, found by the fix-ups' walkthrough)* As the demo Owner on
  Production, Plan a run and choose CALM-90CT in Making: Recipe reads
  "v1 (current) — makes 1,000", not 1000.0000, and under Quantity to make
  "The recipe makes 1,000 per batch — …". In Français both read 1 000.

- **MC-R85** *(The time-zone picker finding nothing for Montréal, #165)*
  As the demo Owner in Français on a phone, Paramètres → Organisation →
  Profil → Fuseau horaire: type « Montréal », then « montreal »: each
  offers heure de l’Est — Toronto. Type « Calcutta »: heure de l’Inde —
  Kolkata. Type « Atlantis »: the list says « Aucun résultat. », as the
  lookup does, never « Pas de résultats ». Leave without saving.

- **MC-R84** *(An order's total a cent from its purchase order's, #125)*
  As the demo Owner, raise a purchase from Lakeshore Packaging with two
  lines, each 3 at 1.2345 CAD: each line's Total reads 3.70 and the
  order's total 7.40, never 7.41; Print shows the same three amounts. A
  sale with the same two lines reads 7.40 as its total and as Not yet
  invoiced, before tax.

- **MC-R83** *(Plan run offering a retired partner as contract
  manufacturer, #304)* As the demo Owner, Partners with Retired pressed
  shows Old Mill Herbs. On Production, Plan a run and open Contract
  manufacturer: We make it ourselves, then Suppliers and Other partners,
  opened, with no Old Mill Herbs. Type `mill`: We make it ourselves alone, and still no
  Old Mill Herbs.

- **MC-R82** *(Plan run planning a run without its recipe when the item's
  recipes came late, #290)* As the demo Owner on Production, in Chrome,
  DevTools → Network: Disable cache and Slow 4G. Plan a run and choose
  MAGCAP-SAMPLE in Making: Plan run stays off until Recipe shows "v1
  (current) — makes 12". Then Quantity to make 24, Made at Office, Plan
  run: the run's Release asks where to pick components from, and for no
  recipe. With `*boms*` blocked (DevTools → Network request blocking),
  Plan a run again and choose MAGCAP-SAMPLE: Could not load the item’s
  recipes. under Making, no "No promoted recipe", and Plan run stays off
  with every field filled. In 中文 无法加载此物品的配方。, with 重试 beside it.
  Unblock `*boms*` and press Try again beside the words: they go, Recipe
  shows "v1 (current) — makes 12", and Plan run plans the run.

- **MC-R81** *(Move everyone saying nothing of what its holders gain and
  lose, #179)* As the demo Owner, on Viewer's page in Settings → Roles,
  Move everyone to…, then Warehouse under Move them to. Beneath it, With
  Warehouse, they can also lists Stock and locations, Receive, ship and
  move stock., and Orders, Receive what was ordered; ship what was sold.
  They can no longer lists six areas, among them Orders, See their
  prices., and Invoices and returns, See invoices, credit notes, and
  return authorizations. Choose Sales instead: both lists change with it.
  Cancel.

- **MC-R80** *(A short toast stacking its tick, words and close into a
  square, #242)* As the demo Owner on a computer, in dark mode, Receive
  on PO-DEMO-11's MELATONIN line with a lot number: the Received toast at
  the bottom left is one row, its tick, Received and its close side by
  side. On a phone it spans the screen, one row, as before.

- **MC-R79** *(Edit names labelling every language's fields only 名称 or
  描述, #315)* As the demo Owner in 中文, on 专注胶囊 60 粒, 添加规格
  FOCUS-120CT named 120ct, then 编辑名称. With VoiceOver on (⌘ F5), Tab
  through the dialog: each field is read with its language in Chinese,
  名称（英文）, 描述（英文） and FOCUS-120CT：120ct（英文）, then the same for
  法文 and 中文, no two alike, under headings that keep each language's
  own name. In English they read Name in English, Description in English
  and FOCUS-120CT: 120ct, in English; in Français, Nom en anglais.

- **MC-R78** *(Grey placeholders flashing before a quick read, and a ⋯
  heard as a plain button, #358)* As the demo Owner on a fast connection:
  Home, Your access on Account, and Movements from a Stock row's Actions show no
  grey placeholder before their content; with the network throttled to
  Slow 4G (DevTools → Network), each shows one while it reads. With
  VoiceOver on, a Stock row's Actions and the ⋯ on PO-DEMO-12's line read as a
  menu button, collapsed, then expanded once open.

- **MC-R77** *(Show all after a close match alone opening an empty list,
  #311)* As the demo Owner, in the top bar's lookup, type a word that
  only nearly matches a partner and matches nothing as typed, for
  example nortside: Close matches shows Northside Pharmacy · Partner,
  with no Show all.

- **MC-R76** *(Esc before the guide had loaded closing nothing, then
  focus moving into Help, #212)* As the demo Owner on Orders, in Chrome on
  a computer, with the page loaded: DevTools → Network, Disable cache and
  a custom throttling profile of 5000 ms latency, so a guide takes seconds
  to come. Tab to Help in the bar, press Enter, then Esc at once, before
  the guide shows: Help closes, its button no longer pressed, and focus
  stays on it. Once the guide's file has arrived (Network), focus is
  still on Help and Help stays closed. Open Help again and wait: the
  guide's title takes focus, and Esc there closes Help, focus back on
  Help.

- **MC-R75** *(New order from Reorder points left unfilled after a failed
  catalogue read, yet its note counting the lines, #357)* On a fresh demo,
  as the Owner, Reorder on Low: tick D3-1000-120 and ELDER-250.
  Raise the revision as section 34 says, then press Buy 2 items on one
  purchase order: A new version is being installed, in the form's place. Put the
  revision back and restart the server: within a minute New order reads
  again by itself and has two lines, D3-1000-120 at 96 and ELDER-250 at
  134, under the note "Filled from Reorder: 2 lines at their
  suggested quantities. …". With `*products/variants*` blocked
  (DevTools → Network request blocking), raise it again: Could not load
  partners and items., one empty line, and no note.

- **MC-R74** *(a full IPv6 address pushing Recent activity's time off
  screen on a phone, #323)* On an iPhone SE, signed in on the deployed
  app over the phone's mobile data, which often gives a full IPv6 address
  such as 2607:fea8:1b2c:3d00:a1b2:c3d4:e5f6:7890: Account, Your devices,
  Recent activity shows that address under its event, wrapped, with no
  From column, and When shows the time, with nothing scrolling sideways.
  The same in English, Français and 中文.

- **MC-R73** *(Enter in Receive stock with no location focusing a hidden
  input, #310)* As the demo Owner, on Inventory with no location chosen,
  open Receive stock, choose an item and why there is no order, type 5
  in Quantity and press Enter:
  Into says Choose a location. under it, in red, and focus is on Into's
  own box, where Space opens its list; nothing is received, and Chrome's
  console shows no "Blocked aria-hidden". Press Receive with every field
  empty: Item, Why is there no order?, Into and Quantity each say what
  they need, focus in Item. A lot-tracked item with no lot number says
  Type the lot number as printed, or make a code for us. there, with
  focus on it. In 中文, Into reads 请选择存放地点。

- **MC-R72** *(codes changed by a browser's translation, m2 read as 平方米,
  #245)* As the demo Owner in English, in Chrome, give a location the code
  m2 on Locations and reload: the address bar offers no translation. Ask
  Chrome to translate the page anyway (right-click, Translate to 中文, if
  it is offered): the page stays as written, the location's line reading
  m2 and every word in English. On Home, the tiles' words and Recently
  opened's SO-DEMO-1 stay as written the same way. Switch the app to 简体中文
  and reload: Chrome offers no translation, and asked to translate into
  English, the page stays in Chinese.

- **MC-R71** *(a stock table naming an item by its SKU alone, #296)*
  As the demo Owner in 中文, on Inventory, ELDER-250's row names the item
  接骨木莓糖浆… in bold with the code grey under it, as Items does, and
  on its page Where it stands' Held lists SO-DEMO-9 and SO-DEMO-10 under
  the same name. In English the row reads its base name.

- **MC-R70** *(Movements naming an item by its SKU alone, with padding
  zeros, and who by email alone, #256)* As the demo Owner in 中文, on
  库存变动: D3-1000-120's move of 40 to Richmond reads 维生素 D3 1000
  IU，120 粒软胶囊 in bold, D3-1000-120 grey under it, and its lot; its
  change reads 40 个, not 40.0000; 操作人 reads 王建国 with their email beneath,
  whole on hover. Open D3-1000-120's Movements on an Inventory row: its
  title names the item beside the code (and the lot, for a lot's row),
  and its rows read their changes and who the same way. A member who has
  since deleted their account shows as 已删除的用户, with no email. In
  English the names are the base names.

- **MC-R69** *(a top-level page opened by a link with no way back, such
  as Trace a lot, #341)* As the demo Owner, on Inventory press Trace a
  lot: Back shows beside its title and returns to Inventory. From Home's
  More → Trace a lot, Back returns to Home. Type `2609` and press
  Enter: Back is still there, and steps back to before the search, then
  to where you came from, as the browser's Back does. A lot opened from
  the list keeps its trail and its Back. Then the other links inside the
  app to a top-level page, each showing Back to where you were: Home's
  Receive stock and Plan a run; a tile, and a button of what is late; a
  step of Getting started; Look up in a newcomer's first week (a Viewer
  just invited, as MC-3207 sets up); the top bar's Show all in Orders; a licence's notice in the
  bell; Licences from Items, now under the header every list has;
  Stock of the item from a Reorder row; a page linked from a Help
  guide, and Your account at Help's foot. Any of these pages opened from the menu, from the trail above a
  record, or by its address in a new tab, shows no Back. Opened by a
  link, a list keeps its Back through a search typed, a tab or a filter
  chosen: Reorder from the Low stock tile, after a letter in its
  search and a move to Stock; Orders from the To ship tile, after a
  search; the audit log from a record's History, Open in audit log, after
  an action chosen; Members from Getting started, after Invite is closed.

- **MC-R68** *(Receive leaving focus on the dialog, not its first field,
  #313)* On Inventory, press Receive stock with the keyboard: the cursor
  is in Item, and typing a code there needs no Tab first.

- **MC-R67** *(Inventory's search not following the address, #301)* As
  the demo Owner, on Inventory's Stock tab, type `2609` in the top bar and
  choose Show all in Inventory: the search box reads 2609 and the list narrows
  to BF-2609 and FOC-2609-01, with no reload. Type `D3` in the search
  instead and open Reorder: the same search is in its box and its
  list is narrowed by it. Change it there to `ELDER` and go back to Stock:
  Stock is searched for ELDER. Reload: the tab and the search stay.

- **MC-R66** *(a zone's city in brackets after a name with brackets of its
  own, #343)* Between November and March, with the organization in
  Vancouver: the box in Profile → Time zone, Home's note with the
  computer in Shanghai, the audit log's entry for a change of time zone,
  and an invitation's email, where it says until when the link works,
  name the zone Pacific Time (Canada) — Vancouver, never with two pairs of
  brackets; in 简体中文 北美太平洋时间（加拿大）——Vancouver, in Français
  heure du Pacifique — Vancouver.

- **MC-R65** *(the crash page before sign-in, #244)* Signed out, make Sign
  in crash (for a developer: throw in `LoginPage`'s render), then open
  Create an account and follow its Sign in link. Something went wrong
  shows on its own, as Sign in would: the product's name above it, the
  language and text size at the top, the © line below, with Reload and a
  reference to quote; never React Router's Unexpected Application Error!
  or the code's stack. It says whom to give the reference: Try again
  later, and if it keeps happening, the person who invited you. In 简体中文
  it reads 出错了, 请稍后再试…告诉邀请您的人, with 重新加载. Reload
  shows it again, the page still broken. The browser's Back shows Create
  an account, not the message. With the tracker set up as section 41
  says, one `POST /api/errors`, answered 204, and its event holds the
  reference shown, with no user. The same, in the language chosen, for
  the parts around every page: for a developer, throw in `AuthProvider`'s
  render, then, with that undone and signed in, in `AppLayout`'s. Each
  shows Something went wrong on its own, in the same words, with Reload
  and a reference, never React Router's page, and sends one `POST
  /api/errors`; on the
  first, the language select still switches the page's language.

- **MC-R64** *(a role deleted while it is being given, refused in words,
  #179)* Giving a role and deleting it at the same moment is too narrow to
  aim for by hand; the server's e2e tests hold it open, and the delete
  waits, then says who holds the role or that an invitation names it. By
  hand, the invitation such a race used to leave: as the demo Owner,
  invite an address as Warehouse with Copy link, then take its roles away
  in the database (`delete from invitation_roles where invitation_id =
  (select id from invitations where email = '…')`). Open the link in a
  private window, give a name and a password and join: the page reads
  This invitation has ended, never Internal server error, and the address
  has no account. On Invited, Resend says the roles it named have been
  deleted. Found by `/code-review` on #176.
- **MC-R63** *(no English inside a French or Chinese message, #129)* In
  Français, then in 简体中文: with 简体中文 checked under Item names
  required on invoices and a customer set to Chinese, issue an invoice for
  a product with no Chinese name. The refusal names the language 简体中文,
  as the product page lists it, never Simplified Chinese, and says to add
  its 简体中文 name on its item's page. On a sale to a customer with a
  default price list, add a line for an item not on the list: why it is
  unpriced reads in the app's language, the list's name and the code as
  typed. Inventory → a row's Ship out, for more than can be taken while
  some is held: the refusal ends in the app's language, des commandes
  confirmées or 已确认的订单, and shipping an order more than it holds
  ends with d’autres commandes or 其他订单. Found reading the source.

- **MC-R62** *(the credit note's sentence a note, a shipment's header an
  h3, #171)* With VoiceOver on, open CN-000001: the sentence that says
  what it credits, Credits against INV-000001, is not announced as the
  page arrives, and is read where it stands, as a note. In Chrome's
  DevTools, Accessibility, its role is note, not alert. On SO-DEMO-1's
  Shipments tab, each shipment's header, its day, carrier and tracking
  number, is a heading level 3 under Shipments, level 2; VoiceOver's
  rotor lists them so under Headings. Both look as before. Found by the
  walkthroughs on `walkthroughs-older`.

- **MC-R60** *(a return and an RMA by the organization's day, #174)* With
  the organization in Vancouver and the computer set to Shanghai, as
  MC-2606 does, after 5 pm in Vancouver: take a return on a shipped sale.
  The order's Returns tab heads it with Vancouver's today, the same day
  as the Shipments tab heads a shipment made now, and its Link to an RMA
  dialog says Received with that day. Raise an RMA on the same order: its
  page says raised today, the Returns list's date is today, and its Link
  a return dialog lists the return by today. Not tomorrow, Shanghai's
  day, in any of them. Found by the reviews of #172.

- **MC-R61** *(Close order filled only once nothing is left, #158)* As
  the demo Owner, PO-DEMO-4, with cartons still due: Close order in the
  summary is outlined, not filled. A purchase received in full but not
  yet closed shows Close order filled. On SO-DEMO-1, part shipped, Ship
  is the filled button and Close order outlined under it; on SO-DEMO-QC,
  shipped in full, there is no Ship and Close order is filled. Found by
  the walkthroughs on `walkthroughs-older`.

- **MC-R59** *(To ship and To receive, only what is still to come, #163)*
  As the demo Owner, on Home: To ship leaves out SO-DEMO-QC and
  SO-DEMO-ZH, shipped in full though still confirmed until closed. Its
  tile opens Orders with Sales only and Still to ship, as many orders as
  its count, the soonest first; clear Still to ship and the two are back.
  To receive the same for purchases: one received in full leaves it, one
  received in part stays, and its tile's list reads Still to receive. In Français the filter reads Reste à expédier;
  in 中文, 待发货. Found by the walkthroughs on `walkthroughs-older`.

- **MC-R58** *(Link a return waits for the returns, #126)* On SO-DEMO-7's
  open RMA, in DevTools, Network, Slow 4G, press Link a return: while the
  order's returns load there is no empty Return field, and then the dialog
  says every return on this order already counts against an RMA. The
  console shows no MUI warning about `children`. Found by the e2e test
  "links a return that arrived before the RMA".

- **MC-R57** *(Recently opened's kinds in sentence case, #223)* Open
  SO-DEMO-1 and an item, then Home: in Recently opened, SO-DEMO-1's row
  is named by its partner, SO-DEMO-1 · Order in grey under it, and the
  item's by its name, Item under it: Order and Item, not ORDER
  and ITEM, each with its icon. In Français, Commande and Article; in
  中文, 订单 and 物品.
  Found by `/simplify` on #196.

- **MC-R55** *(quantities read without padding zeros, #213)* Items →
  Calm 90ct → Recipe: Makes 1,000 per batch, not 1000.0000. On SO-DEMO-7,
  Take a return: MAGCAP-60 reads 48 shipped, 0 already back, and its lot
  MC60-0815 reads 48 under Shipped and 0 under Already back. Return
  authorization, its one open RMA chosen by itself (#671's 1): authorizes
  2, 0 back against it so far. In Français the
  batch reads 1 000. Found by #196's comparison.

- **MC-R54** *(the bell's Mark all read reached by the keyboard, #196)*
  Tab to the bell and press Enter: the first entry takes the focus once
  the list has loaded. Shift+Tab reaches Mark all read, and Tab from it
  goes back to the entries; Escape closes the bell's menu and puts the
  focus back on the bell. With the list failed to load, as MC-R43 does it,
  Tab reaches Try again. It looks as before. Found by #196's axe pass.
  With something unread, Shift+Tab to Mark all read and press Enter: the
  entries turn read, Mark all read goes, and the first entry has the
  focus, not the panel around it. In DevTools, Network, Slow 4G: open the
  bell and, while it says Loading…, Shift+Tab to Mark all read; when the
  entries arrive the focus stays on it. In Chrome's DevTools,
  Accessibility, the bell has a popup, dialog, and is not expanded; open
  it: expanded, and the panel is a dialog named Notifications, holding
  Mark all read and the menu. VoiceOver on Mark all read says it is in
  Notifications. All found by `/code-review` on #196.

- **MC-R53** *(options under a heading, a group of their list, #196)* In
  the search box type DEMO; in Chrome's DevTools, Accessibility, the list
  holds a group named Orders with its results in it as options, and one
  group for each other heading. Settings → Organization's time zone list
  holds This device and All time zones the same way. Both look as before.
  Found by #196's axe pass.

- **MC-R52** *(money too long for a JavaScript number, #130)* On draft
  SO-DEMO-3, Add item: any item, quantity 1, priced 98765432109876.5432
  CAD, the most digits a price holds. The line's price and total, and the
  order's total, each read $98,765,432,109,876.54, never .55: the amount
  is written from its digits, not through a JavaScript number (ADR-025).

- **MC-R51** *(a contact with neither an email nor a phone, #138)* On a
  partner, add a contact with a name and nothing in Email or Phone, and
  save: the dialog stays open and says Give an email or a phone, so the
  contact can be reached, never Something went wrong. The same with Primary
  ticked. In Français Indiquez une adresse courriel ou un numéro de
  téléphone pour qu’on puisse joindre cette personne; in 中文 请填写电子邮箱或电话，以便联系到对方.
  Fill in either and save: the contact is added. Found while running the
  full suite for ADR-075.

- **MC-R50** *(each member's roles in the export, #180)* As the demo
  Owner, make a role named Sales, North in Settings → Roles, give it to a
  member beside the role they hold, then Download everything:
  `members.csv` names both in that member's `role` column, and
  `membership_roles.csv` has a row for each, by `user_id` and `role_id`,
  one of them the id `roles.csv` names Sales, North: two roles, where the
  column alone could as well be three. The README's glossary says to count
  and join by `membership_roles.csv`, in English, Français and 中文. Found
  by `/code-review` on #176.

- **MC-R49** *(colours given as a path, #196)* In light and in dark:
  Home's detail lines, SO-DEMO-1's notes under its figures (not counting 1
  voided shipment) and the bell's times are grey, not the main text
  colour, and the order's crumb, SO-DEMO-1, is darker than Orders before
  it. Take a return's Not on … line, Close this organization's download
  again line, for an export more than a day old, and a draft invoice's
  None yet under Tax are amber. In the search box, type DEMO and press ↓:
  the highlighted result's grey line turns the main text colour, and back
  to grey once the highlight moves on; Settings → Organization's time
  zone list does the same, and its chosen zone keeps the main text
  colour. Open the bell's menu and press ↓: the entry the keyboard is on
  has its time in the main text colour, the others' stay grey. Found
  while building ADR-081.

- **MC-R48** *(typographic apostrophes in English, #184)* In English, as
  Tom Becker open a sale's invoice by its address, as MC-3320 does: You
  don’t have access to this. Open
  `/orders/00000000-0000-7000-8000-000000000000`: This order doesn’t
  exist. Offline, open Inventory: Can’t reach the server. Your account's
  Email field says Changing your email address isn’t available yet., and
  SO-DEMO-1, with its RMA, says Returns don’t reopen an item. Each with ’,
  never a straight apostrophe. Found by the usability walkthrough on #176.

- **MC-R47** *(`npm run api` beside the dev server, #194)* With
  `npm run start:dev` running in `server/`, change any file in `src/`
  and run `npm run api` in another terminal: it writes `openapi.json` and
  the client's types on its first run, and the dev server restarts and
  keeps answering, `curl localhost:3000/health` 200, with no Cannot find
  module in its log. Run it twice more, changing a file each time: the
  same. `dist/` is left as the dev server built it; the document's build
  is in `dist-openapi/`. Found while building ADR-081.

- **MC-R46** *(a list that failed to load, #195)* With the API stopped,
  or `/api/v1/orders` blocked in the browser's Network tab, open Orders:
  the red line, with Try again, and nothing under it, never Nothing open.
  nor an empty table. Unblock it and press Try again: the orders. The same
  on Inventory, Movements, Invoices, Credit notes, Returns, Production,
  the audit log, a record's History, and an inventory row's Movements
  dialog. A Load more that fails keeps the rows, with the red line above
  them and no Try again; on Items and Inventory, "The next 50 could not
  be loaded." beside Try again under the rows (#544). In Français
  Réessayer, in 中文 重试. Found while building ADR-081.

- **MC-R45** *(a request's fields on its own log line only, #193)* With
  `npm run start:dev` in `server/`, ask
  `curl -H 'X-Api-Revision: 2' -H 'X-Request-Id: mc-r45' 'localhost:3000/v1/orders?search=Wang'`:
  the server's log has two lines with `reqId` `mc-r45`. Refused a client
  newer than the API carries no `req`, and neither `Wang` nor the
  headers; request completed carries `req`, its URL with
  `?search=Wang` and its headers. On Render, searching the log for a
  request id a person quotes finds both. Found while building ADR-081.

- **MC-R44** *(Resend on the confirm-your-email banner, #190)* Signed in
  unconfirmed, on any page but Home, block
  `/api/v1/auth/verify-email/resend` in the browser's Network tab and
  press Resend on the banner: under its line, Could not reach the server.,
  and Resend still there, never Sent nor nothing at all. Unblock it, then
  press Resend and reload three times over: the fourth within five
  minutes says the server's own words about too many requests, in the
  same place. Found by ADR-081's inventory.

- **MC-R43** *(the bell's list that failed to load, #189)* With the API
  stopped, or `/api/v1/notifications` blocked in the browser's Network
  tab, open the bell: it says Could not load notifications., with Try
  again, never Nothing yet. Unblock it and press Try again: the list, or
  Nothing yet. if there is none. In Français Impossible de charger les
  notifications., in 中文 无法加载通知。. Found by ADR-081's inventory.

- **MC-R42** *(a language that won't load, in its own words)* In 中文,
  with the Chinese catalogue blocked, the banner the app starts with, and
  the message when switching to it, are in Chinese, never in English alone
  (MC-3418, MC-3419). Found by ADR-081's walkthrough, the novice
  bookkeeper starting the app in 中文.

- **MC-R41** *(a new version, read aloud)* With VoiceOver and a dialog
  open, a new version coming out is said in the dialog, never lost behind
  it; once saves would be refused, what is said is that this tab can no
  longer save, never only that it loads at the next page (MC-3401,
  MC-3404). Found by the walkthroughs of ADR-081, the warehouse worker
  receiving on a phone and the novice bookkeeper drafting an invoice.

- **MC-R40** *(a page waiting in the background)* A page saying A new
  version is being installed, in a tab left behind another, asks nothing
  until it is looked at again: no read each minute in the Network tab, and
  a person's page never loads in full by itself while hidden (MC-3412).

- **MC-R39** *(Home's tiles)* On a computer, the Owner's tiles on Home
  read as rows of three, never more across (MC-3423).

- **MC-R37** *(the status tones, #172's review)* In dark mode and in
  light, Something went wrong's warning sign stands out from its disc,
  never a faint red on red, and on Home the calm line's tick is green and
  a quiet tile's words grey, each easy to read on the dark page (MC-3421).

- **MC-R36** *(a language that won't load)* In 中文, block
  `*compiled/zh-Hans*` (DevTools → Network request blocking) and reload:
  the app in English with a banner saying why, never a blank page. In
  English, choosing 简体中文 while it is blocked says so at the foot of the
  screen, and a reload is still in English.
- **MC-R35** *(Home's failure line)* Offline (DevTools → Network), open
  Home: it says Could not reach the server., as every other page does,
  never the browser's Failed to fetch; in 中文 无法连接服务器。
- **MC-R34** *(the menu on a phone)* At 390 px with VoiceOver, Open
  navigation: the menu is read as a dialog named Navigation (导航 in
  中文), and Close navigation closes it.
- **MC-R33** *(a step done, to a screen reader)* With VoiceOver, on Home,
  a ticked item in Your first week reads its title, then done, as two
  words: Say who you are (done), never you are(done); in Français …
  (fait). A done step in Getting started says so on the screen too: Your
  organization · Done, in Français … · Fait, in 中文 … · 已完成.
- **MC-R32** *(Home's date line)* In English, Home's line under the
  greeting reads the day and the time as the browser's region writes
  them, such as Thursday, November 5, 7:42 AM, a calendar before it and
  no organization's name after; in Français jeudi 5 novembre, 07 h 42,
  and in 中文 the day, a space, then the time.
- **MC-R31** *(your own row on Members)* With VoiceOver, on Members at
  1280 px and at 390 px, your own row reads your name, then you, as two
  words (Anika Sharma you, in Français Anika Sharma vous, in 中文 李静 您,
  addressing you as every Chinese screen does), never run together; the
  mark sits a little apart from the name, as before.
- **MC-R30** *(lists in British English)* With the browser's language set
  to English (United States) and the app in English, a list of three reads
  with no comma before its "and", while dates keep the American order. As
  the demo Owner, Organization → Profile, Close this organization…: Still
  needed: the download (or “I don’t need a copy”), the name and your
  password. MC-3304's correction refused to Daniel Okafor names Demo Owner,
  Anika Sharma and 李静. In Français … et …, in 中文 …、…和…, as before.
- **MC-R29** *(the account menu from the keyboard, #151)* With the keyboard
  alone, open the account menu and arrow down to Colour mode: Enter opens
  its choices, the arrow keys move through them and Enter chooses; the
  menu stays open and focus is back on the row, which a screen reader reads
  with its new choice. Space on Text size opens it, Escape closes it back
  to the row, and the arrow keys go on to the next row. Language the same.
  The console has no :focus-visible warning.
- **MC-R28** *(an order's summary first on a phone, #155)* At 390 px, open
  SO-DEMO-2, choose Skip to content and Tab on: Ship and the order's own
  actions come before the Items tab and the lines' actions, in the order
  they are seen. At 1280 px the tabs and lines come first and the summary
  at the right after them, as before.
- **MC-R27** *(focus back from a dialog, #155)* With the keyboard alone, at
  1280 px and at 390 px: on Items, Add item, then Escape; on
  SO-DEMO-2, Ship, then Cancel; on PO-DEMO-9, a line's Receive, then
  Escape; on Account, Delete my account, then Cancel; on a product, History,
  then Escape; on a role made here, Delete, then Cancel, and Move everyone
  to…, then Escape; at 390 px, Menu, then Escape, with no
  Blocked aria-hidden warning in Chrome's console. Each time focus is back
  on the button that opened it, with its ring, and Enter opens it again; a
  screen reader names that button, not the page from the top.
- **MC-R26** *(French guillemets)* In Français on a phone (390 px), read
  the note under Numbering, « Imprimé ainsi », and Security's « Rester
  connecté »: a « never ends a line with its words on the next. Profile's
  Utiliser celui de cet appareil : … never starts a line with its colon.
- **MC-R25** *(shipping on a phone)* At 320 px and 390 px with Larger
  text, open Ship on SO-DEMO-2, Ship from chosen already, and Choose
  lots: the line's Ship field sits under its words at the right, showing
  338.0000 whole; each lot reads on one line, and its own Ship field is
  wide enough for 338.0000, the table scrolling inside its box to reach
  it; Ship from's list wraps a long path rather than cutting it; Carrier and Tracking number sit one under
  the other, each label whole. At 1280 px each pair sits side by side as
  before.
- **MC-R24** *(late on Home)* With something late, such as PO-DEMO-9, Home's
  To receive tile (and To ship, Expiring soon or Licences expiring,
  whichever has a late one) has its icon on the pale red of a red chip
  and its pill, "1 late", dark red, easy to read; in dark mode a dark tint
  with light red words. A tile with nothing late has its icon in the
  accent's light tint, and never says overdue.
- **MC-R23** *(links under a page's title)* Open an order with an expected
  day, such as PO-DEMO-9, a duplicated order, INV-000001 and an RMA: under
  the number, every link (the partner's name, "duplicated from a previous
  order", Order SO-…, the invoice's number) is underlined before any hover,
  so each is told from the words beside it without its colour. Learn more
  under Exchange rates, Stock value and Price lists keeps its icon and
  underlines only on hover, as Learn more does everywhere.
- **MC-R22** *(#144)* Locally, with `REGISTRATION=open`, sign in as one
  of the demo's team who is not the last Owner, such as Tom Becker (who
  is then gone from this demo: walk MC-1903 first), in two
  browsers side by side, A and B (or a normal and a private window), both
  on Home. In A: Account → Leave … (the button names the organization):
  A's Home offers Join an organization and Start an organization. Click
  into B: with no reload, it shows the same Home with no organization. In
  A: Start an organization, named Reid Supply Co.: A lands on its Home
  with Getting started. Click into B: with no reload, it shows Reid Supply
  Co.'s Home, as A does, and Start an organization is gone; a reload
  still shows Reid Supply Co.'s Home. The same when A accepts an
  invitation, or an
  organization invitation from `npm run org:invite`, instead of starting
  one. Then on a phone signed in as B, with the app's tab in the
  background while A changes organization: bring the tab back, and it
  catches up without a reload, as a clicked window does.
- **MC-R21** *(links in an audit entry)* On Records → Audit log, an
  entry whose detail names something you may open, such as Invitation
  sent's role: the name is underlined as well as in the accent, before any
  hover, so it is told from the words beside it without its colour. It
  opens its page, Members for a role.
- **MC-R20** *(dialogs on a phone)* In Français, at 320 px with Larger
  text, open Emplacements → Ajouter un emplacement: Ajouter un emplacement
  sits under Annuler at the right, inside the dialog, and the dialog does
  not scroll sideways. In English, Cancel and Add location fit side by
  side. At 1280 px they sit side by side in both.
- **MC-R19** *(Home on a phone)* In an organization whose Getting started
  is done or dismissed, open Home at 320 px: To ship, To receive and
  Expiring soon each fill the width, one under another, and the page does
  not scroll sideways. At 1280 px they sit side by side as before.
- **MC-R18** *(buttons on a phone)* At 320 px with Larger text, open
  Inventory, Orders and Account. Inventory's Export, Trace a lot and Refresh
  wrap onto a second line at the right; Account's Change password and Your
  devices wrap; on Organization → Profile, Download everything (ZIP) breaks
  onto two lines inside its button. On Orders, Invoices and Movements the
  two dates and Period wrap under the search. On a sale that has shipped,
  such as SO-DEMO-1, Authorize a return and Take a return drop under Items
  at the right. No page scrolls sideways. At 1280 px, at Standard, every
  button reads on one line as before.
- **MC-R17** *(audit log on a phone)* On a phone (DevTools, 390 px), open
  Records → Audit log with a few Numbering changed entries: the action, from
  and to filters wrap onto lines of their own, the page does not scroll
  sideways, and each entry reads as sentences in a column wide enough for
  them, the table scrolling inside its box to show By, When and From. Your
  activity on Account the same.
- **MC-R16** *(banner on a phone)* As an Owner, schedule the organization's
  deletion, then view any page at 390 px and at 320 px: the banner's words
  sit beside its icon, and Download everything, Cancel deletion and × move
  under them, wrapping if they must; nothing runs off the screen. On a
  desktop they stay to the right of the words. Cancel the deletion.
- **MC-R15** *(organization page)* At 1280 px, Settings → Organization →
  Profile does not scroll sideways. Change the time zone with VoiceOver on:
  the new zone is still announced.
- **MC-R14** *(audit dates)* In Records → Audit log, change something,
  then set both dates to today: the change is listed. Before, To left out
  its own day. Do the same on Your activity, and export each: the file
  holds the same entries.
- **MC-R13** *(address log)* On Organization → Profile, change the
  registered address's first line and save. The audit log's entry shows
  the line it had before and the new one, not only the new one. Save again
  without changing anything: no new entry appears. Then empty the second
  line alone and save: an entry shows it going, Suite 200 → —.
- **MC-R12** *(error page)* Make a page crash while you are on it (for
  a developer: throw in a page's render), so it shows Something went
  wrong. Press Go back: the page before shows. Crash it again, then choose
  another page from the menu: that page shows, not the message. Go home
  the same. Reload on the broken page still shows the message.
- **MC-R11** *(#120)* On Account, Change password with a wrong current
  password: the refusal says to check it and try again, and the Current
  password field turns red; with VoiceOver, Tab back to it: it reads as
  invalid, followed by the refusal. Under it, Forgotten it? Email me a reset
  link: press it, and it says a link is on its way to your address, and you
  are still signed in; the email arrives (Mailpit), and finishing the reset
  signs you out everywhere. The same in Delete my account and in closing an
  organization, in 简体中文 too (密码不正确。请检查后重试。, then
  忘记了？给我发送重置链接). Signed out, a wrong password marks both Email
  and Password, never just one.
- **MC-R10** *(#122)* As the only member of an organization, on Account,
  choose Delete my account: the dialog closes the organization too.
  Download everything, then cancel: "Your recent work" lists Everything
  downloaded at once. Open it again and confirm: Organization deletion
  scheduled is listed too, with no reload.
- **MC-R09** *(#119)* As a member whose account has no language chosen
  (`update users set locale = null`), with the browser in 简体中文, open
  Account: Language reads 未选择, with a line saying emails follow it once
  chosen, though the screens are Chinese. Choose 简体中文: the line goes,
  and a reload still shows it. As the Owner, schedule the organization's
  closing and cancel it (MC-2401): this member's two emails are Chinese.
  A language chosen from the account menu instead shows on Account at
  once.
- **MC-R08** *(#121)* On any signed-in page, press Tab once: "Skip to
  content" appears at the top left. Press Enter: the next Tab reaches the
  page's own first control, not the rail or the bar. A screen reader's
  landmarks list a main region.
- **MC-R07** *(axe-core 4.14)* With VoiceOver on, Tab to your circle at the
  right of the top bar: it reads your initials first, then "signed in as"
  and your email, in English, French and Chinese. With Voice Control on,
  saying "Click" and the initials the circle shows opens the menu. With a
  photo instead of initials, it reads the same.
- **MC-R05** *(found building ADR-052)* Duplicating an order keeps the
  reference and expected date typed in its dialog; they were silently
  dropped. See MC-403.
- **MC-R04** *(#20)* With the computer's time zone set west of UTC
  (America/Vancouver), in the evening: receive a lot expiring 10 Oct, set an
  order's expected date, and give a licence an issue and an expiry date.
  Each shows as the day typed on every screen and in its edit dialog, and
  the audit log shows days, not timestamps — including entries recorded
  before migration 0038. On a dev database that had dates before 0038, the
  dates read the same after `npm run migrate:all` as before (ADR-052).

- **MC-R01** *(seed:volume)* Issuing an invoice to a customer created
  without a billing address is refused with the reason, not a server error.
  See MC-702.
- **MC-R02** *(v0.5 round 2)* On a variant's Recipe panel, switching variant
  right after an action keeps the right recipe on screen: a reload that
  answers late never shows the previous variant's recipe.
- **MC-R03** *(v0.5 round 2)* The credit calculation was moved into
  `credit-amounts.ts`: MC-709 and MC-710 are its check.
- **MC-R06** *(ADR-055)* Signed in with an unconfirmed email, Print an
  invoice: the "Confirm your email address" banner is on screen and not in
  the PDF, which the server draws from the invoice alone (ADR-071). The
  demo's own accounts start confirmed, so register one, leave it
  unconfirmed, and give its address to `npm run seed:demo -- <email>`,
  which fills it and leaves its address as it is.

---

## Changes to this list

- 2026-10-01: first version, covering v0.4 (money) and ADR-051 (performance).
- 2026-10-02: ADR-051 part 2: MC-301 rewritten for the paged list, MC-308
  and MC-309 added, MC-802 and MC-1201 extended.
- 2026-10-01: the v0.5 round-2 walkthrough folded in: MC-109, MC-306,
  MC-307, MC-507, MC-611 to MC-613, MC-709, MC-710, MC-R02, MC-R03; MC-204
  and MC-610 made explicit.
- 2026-10-02: ADR-050, the check at release: MC-508 and MC-509 added.
- 2026-10-02: ADR-050 screens: MC-506, MC-508 and MC-509 rewritten for the
  release dialog and the run page; MC-510 and MC-511 added.
- 2026-10-02: ADR-052 (#20), calendar days as `date`: MC-307, MC-402 and
  MC-511 extended; MC-R04 added.
- 2026-10-03: ADR-053, backups: section 13, MC-1301 to MC-1304.
- 2026-10-02: the Duplicate order fix: MC-403 rewritten, MC-R05 added.
- 2026-10-04: ADR-054, client foundations: section 14, MC-1401 to MC-1404.
- 2026-10-04: ADR-054, the signed-out pages: MC-1405 and MC-1406.
- 2026-10-04: ADR-054, the frame: MC-1406 extended.
- 2026-10-04: ADR-054, the shared components: MC-1406 extended.
- 2026-10-04: ADR-054, the account: MC-1406 extended.
- 2026-10-04: ADR-054, products: MC-1406 extended.
- 2026-10-04: ADR-054, product names in other languages: MC-1407, MC-1408.
- 2026-10-04: ADR-054, partners: MC-1406 extended.
- 2026-10-04: ADR-054, a partner's document languages: MC-1409.
- 2026-10-05: ADR-054, locations: MC-1406 extended.
- 2026-10-05: ADR-054, inventory: MC-1406 extended, MC-1410.
- 2026-10-05: ADR-054, orders and their lines: MC-1406, MC-1410 extended.
- 2026-10-05: ADR-054, receiving, shipping and returns: MC-1406, MC-1410 extended.
- 2026-10-05: ADR-054, invoices and credit notes: MC-1406, MC-1410 extended.
- 2026-10-05: ADR-054, returns (RMAs): MC-1406, MC-1410 extended.
- 2026-10-05: ADR-054, production: MC-1406, MC-1410 extended.
- 2026-10-05: ADR-054, recipes: MC-1406, MC-1410 extended.
- 2026-10-05: ADR-054, costs: MC-1406, MC-1410 extended.
- 2026-10-05: ADR-054, licences: MC-1406 extended.
- 2026-10-05: ADR-054, price lists: MC-1406, MC-1410 extended.
- 2026-10-05: ADR-054, settings: MC-1406, MC-1410 extended.
- 2026-10-05: ADR-054, the organization's languages: MC-1411, MC-1408 reworded.
- 2026-10-06: ADR-054, members: MC-1406 extended.
- 2026-10-06: ADR-054, audit: MC-1406 extended; step 3 complete.
- 2026-10-06: ADR-054, printed documents: MC-1412; step 5 complete.
- 2026-10-06: ADR-054 step 6 begins: the server answers in the request's
  language, sign-in and account first: MC-1413.
- 2026-10-06: ADR-054, emails and notifications in the recipient's
  language: MC-1414.
- 2026-10-06: ADR-054, MC-1405 (the fluent review) skipped for now,
  recorded as such.
- 2026-10-06: ADR-054, `e2e/languages.spec.ts` covers a bilingual printed
  invoice and a French screen with a French refusal; MC-1412 and MC-1413
  remain for what a browser test cannot judge (glyphs, layout on paper).
- 2026-10-06: ADR-054, `seed:demo` sets up a French-and-English and a
  Chinese customer with an issued invoice each, so MC-1407 to MC-1412
  start from a fresh database.
- 2026-10-06: `seed:demo` adds a range around the first product for the
  screens (`seed-demo-variety.ts`); the figures listed under *Before you
  start* are unchanged.
- 2026-10-07: ADR-055 step 1 begins: printed documents on their own
  theme, section 15, MC-1501.
- 2026-10-07: ADR-055 step 1, the tokens and the theme built from them:
  MC-1502 to MC-1506. Covers dark mode and narrow screens, which the
  list lacked.
- 2026-10-07: the email banner no longer prints: MC-R06.
- 2026-10-07: ADR-055 step 2, the rail, the drawer and the slim top bar:
  MC-1507 to MC-1511.
- 2026-10-07: ADR-055 step 5, the order page: tabs, the summary and its
  money: MC-1512 to MC-1516.
- 2026-10-07: ADR-055 step 5, the order page's items and lots: quantities
  to read, Credited, the line menu, expiry: MC-1517 to MC-1519.
- 2026-10-07: ADR-055 step 5, orders part 3: Ship in the summary, its
  quantities, the Invoices and credits and History tabs: MC-1520 to MC-1524.
- 2026-10-07: ADR-055 step 5, the orders list: MC-1525 to MC-1527.
- 2026-10-07: ADR-055 step 5, inventory: MC-1528 to MC-1530.
- 2026-10-07: ADR-055 step 5, invoices: MC-1531 to MC-1533.
- 2026-10-07: ADR-055 step 5, returns and RMAs: MC-1534 and MC-1535.
- 2026-10-07: ADR-055 step 5, production: MC-1536 and MC-1537.
- 2026-10-07: ADR-055 step 6, dark mode, narrow screens, touch and keyboard:
  MC-1538 to MC-1543. Contrast and names are checked by accessibility.spec.
- 2026-10-07: ADR-055 step 5, orders polish from the first screenshots:
  MC-1544 and MC-1545.
- 2026-10-07: ADR-055 step 5, products: MC-1546.
- 2026-10-07: ADR-055 step 5, partners: MC-1547.
- 2026-10-07: ADR-055 step 5, locations: MC-1548.
- 2026-10-07: ADR-055 step 5, the order closer to the mockup: MC-1549.
- 2026-10-07: show and hide on password fields: MC-1550.
- 2026-10-07: a password shown hides again on submit: MC-1551.
- 2026-10-07: ADR-055 step 5, needs a cost and Stock value: MC-1552.
- 2026-10-07: units take their plural in every language: MC-1553.
- 2026-10-07: ADR-055 step 5, the settings pages: MC-1554.
- 2026-10-07: the short chip under the outstanding figure: MC-1555.
- 2026-10-07: ADR-056 step 6, the lookup in the top bar: MC-1556.
- 2026-10-07: ADR-056 step 6, search on the lists: MC-1557.
- 2026-10-07: ADR-057 step 6, dates, sorting and exports on every list: MC-1558.
- 2026-10-08: ADR-058, Home, what needs attention first: MC-1559.
- 2026-10-08: ADR-059, files on R2, served through the app: MC-1601, MC-1602.
- 2026-10-09: ADR-061, the Organization page in tabs and its name: MC-1701.
- 2026-10-09: ADR-060, branding and the organization's expiry days: MC-1702.
- 2026-10-09: ADR-062, product images: MC-1801.
- 2026-10-09: ADR-063, people: MC-1901.
- 2026-10-09: ADR-064, licence expiry reminders: MC-2001.
- 2026-10-09: ADR-065, staying signed in: MC-2101.
- 2026-10-12: ADR-066, covers in the lookup: MC-2201.
- 2026-10-12: ADR-061's links from the invoice refusals, to Profile and to
  the customer: MC-1703 added, MC-702 rewritten.
- 2026-10-13: ADR-046 amended, a taxed invoice needs the tax number: MC-711.
- 2026-10-14: ADR-069, leaving an organization and deleting your account:
  section 23, MC-2301 to MC-2303.
- 2026-10-14: ADR-054, the password change and the deletion emails in the
  language of the request for an account with none chosen: MC-1414
  extended.
- 2026-10-15: ADR-070, closing an organization: section 24, MC-2401 to
  MC-2406.
- 2026-10-15: MC-2401 says "by you" and checks the README's language;
  MC-2405 adds an only member who leaves, is removed or is demoted.
- 2026-10-15: section 24 reads "I don't need a copy", after the
  walkthrough in Chinese.
- 2026-10-15: the top bar's account button is named from the initials it
  shows (WCAG 2.5.3): MC-R07.
- 2026-10-15: a skip link and a main landmark on signed-in pages (#121):
  MC-R08.
- 2026-10-15: the Account page shows and saves the account's own language
  (#119): MC-R09.
- 2026-10-15: the Account page's recent work reads again after its
  dialogs close (#122): MC-R10.
- 2026-10-15: the password refusals say what to do next (#120): MC-1413
  updated.
- 2026-10-15: a refused password is marked on its field (#120): MC-R11.
- 2026-10-15: the password refusals leave the way on to the screen
  (#120): MC-1413 updated.
- 2026-10-15: the way on from a refused password is on the screen, beside
  the refusal (#120): MC-R11 rewritten.
- 2026-10-15: Reset your password beside a refused password, one press
  to the reset page (#120): MC-R11 rewritten.
- 2026-10-15: Email me a reset link replaces the sign-out and reset page
  beside a refused password (#120): MC-R11 rewritten.
- 2026-10-16: section 25, documents as PDF: Print and Download PDF
  (ADR-071): MC-2501.
- 2026-10-16: the export's documents, glossary and plainer times (#118,
  ADR-071): MC-2502.
- 2026-10-16: the export's README follows the app's language (#118):
  MC-2502 extended.
- 2026-10-16: orders numbered SO- and PO- (ADR-071, amended): MC-2503.
- 2026-10-16: the order's number heads its page and leads the list
  (ADR-071): MC-2503 extended.
- 2026-10-16: each organization's paper size (ADR-071): MC-2504.
- 2026-10-16: every CSV writes its times as a spreadsheet opens them
  (ADR-057, amended): MC-1558 extended.
- 2026-10-16: an order named by its number wherever it appears (ADR-071):
  MC-2505.
- 2026-10-16: a site's address, for deliveries and returns (ADR-071):
  MC-2506.
- 2026-10-16: a purchase order's Deliver to and an RMA's Send back to,
  each a site (ADR-071): MC-2507, MC-2508.
- 2026-10-16: the purchase order, pro forma and RMA as PDFs, and a foot
  on every document's pages (ADR-071): MC-2509 to MC-2512.
- 2026-10-16: the print pages retire, so printing is always the PDF
  (ADR-071): MC-703, MC-1412, MC-1501, MC-1539 and MC-R06 rewritten.
- 2026-10-16: a broken page can be left by the menu, Back or Go home,
  and its message offers Go back: MC-R12.
- 2026-10-16: after ADR-071's review: MC-2501, MC-2507, MC-2509, MC-2510
  and MC-2511 extended; MC-2401, MC-1406 and MC-R08 rewritten, and MC-R12
  moved to its place, newest first.
- 2026-10-16: a registered address change keeps what it replaced in the
  audit log: MC-R13.
- 2026-10-17: section 26, each organization's time zone (ADR-072):
  MC-2601 to MC-2608.
- 2026-10-17: zone names under the database's current spelling, and a
  computer's zone the server does not take: MC-2609 and MC-2610.
- 2026-10-17: the days still read in UTC or the computer's zone, a void
  date, a shipment's, the dialogs' and a list's date range: MC-2605 and
  MC-2606 extended.
- 2026-10-17: the audit log's To keeps its last day: MC-R14.
- 2026-10-17: Chrome's picker names zones as the server stores them:
  MC-2609 rewritten.
- 2026-10-17: a registered address line cleared on its own is logged:
  MC-R13 extended.
- 2026-10-18: ADR-073, each organization's numbering: section 27, MC-2701
  to MC-2712.
- 2026-10-18: a date-order refusal links to Organization → Documents:
  MC-2708 extended.
- 2026-10-18: a bad digits or next number says why: MC-2703 extended.
- 2026-10-18: ADR-073, the lookup by the organization's prefixes: MC-2713.
- 2026-10-18: ADR-075, the text size: section 28, MC-2801 to MC-2805.
- 2026-10-18: a variant's chevron is named: MC-2806.
- 2026-10-18: ADR-075, less motion when asked: MC-2807.
- 2026-10-18: the time zone's announcer widened the page: MC-R15.
- 2026-10-18: a banner's buttons on a phone: MC-R16.
- 2026-10-18: the audit log on a phone: MC-R17.
- 2026-10-18: rows of buttons and long labels on a phone: MC-R18.
- 2026-10-18: the date range on a phone: MC-R18 extended.
- 2026-10-18: Home's cards on a phone: MC-R19.
- 2026-10-18: widths that hold text on a person's page, in History and on
  People: MC-2803 extended.
- 2026-10-18: a dialog's buttons on a phone: MC-R20.
- 2026-10-18: initials by the name's script: MC-1902.
- 2026-10-18: the top bar's label follows the page's language: MC-1902
  extended.
- 2026-10-18: a mixed name takes its Latin words wherever they sit:
  MC-1902 extended.
- 2026-10-18: the demo's team and their work: Before you start, MC-1903.
- 2026-10-18: the audit log in words (ADR-076): section 29, and section
  14's audit item.
- 2026-10-19: invitations (ADR-077), the email: section 30.
- 2026-10-19: a link in an audit entry is underlined: MC-R21.
- 2026-10-19: the demo's own accounts start confirmed: MC-R06 rewritten.
- 2026-10-19: invitations (ADR-077), Members: section 30 rewritten for
  Invite and Invited.
- 2026-10-19: invitations (ADR-077), the invitation page: MC-3004 extended,
  MC-3010 to MC-3016.
- 2026-10-19: Add member gone (ADR-077): MC-1550 names the invitation
  page instead.
- 2026-10-19: Getting started's Invite your team (ADR-077): MC-1559
  extended.
- 2026-10-20: ADR-078, the server: section 31, MC-3101.
- 2026-10-20: ADR-078, the command: MC-3102 to MC-3105.
- 2026-10-20: ADR-078, the client: MC-3101 rewritten for the By invitation
  page; MC-3106 to MC-3110 added.
- 2026-10-20: another device's session finds its organization again
  (#144, ADR-079): MC-R22.
- 2026-10-20: ADR-079, the server: section 32, MC-3201.
- 2026-10-20: Inventory's row actions for whoever may see stock: MC-310.
- 2026-10-20: ADR-079, Help: MC-3202 to MC-3206.
- 2026-10-20: a dialog opened with Help open sits beside it, Help above
  its dimming: MC-3202 extended.
- 2026-10-20: every target in the top bar is 44 px at any text size:
  MC-3204 extended.
- 2026-10-20: ADR-079, the welcome, your access, the bell and People:
  MC-3201 extended, MC-3207 to MC-3212.
- 2026-10-20: the first week's Resend the link keeps focus and says why it
  failed: MC-3208 extended.
- 2026-10-20: Undo puts focus on the welcome it brings back: MC-3207
  extended.
- 2026-10-20: closing Help in Safari puts focus on Help: MC-3205 extended.
- 2026-10-20: the banner never shows for a moment on Home: MC-3208
  extended.
- 2026-10-20: the organization's initials are read with its name: MC-3204
  extended.
- 2026-10-20: section 32 read as walked: MC-3201, MC-3207 to MC-3209 and
  MC-R22 reworded, and MC-3106 names the welcome.
- 2026-10-20: the demo's team joined months ago, Fatima Haddad three days
  ago by an invitation with a note: MC-3211 rewritten.
- 2026-10-20: dismissing the welcome or Getting started puts focus on
  Home's greeting: MC-1559 and MC-3207 extended.
- 2026-10-20: what you can do here says a thing once with its verbs:
  MC-3208 extended.
- 2026-10-20: what you can do here sets its phrases apart by semicolons:
  MC-3208 extended.
- 2026-10-20: the Chinese invitation and Invited say a link works through
  its last day: MC-3009 and MC-3010 extended.
- 2026-10-20: an order's reference reads 参考号 in Chinese: MC-3206 extended.
- 2026-10-20: the invitation email's link sits under its action with no
  colon: MC-3001 extended.
- 2026-10-20: while Getting started shows, the quick actions are outlined:
  MC-1559 extended.
- 2026-10-20: the welcome's foot opens Help from its word and icon:
  MC-3207 extended.
- 2026-10-20: Help beside the page on a computer, the rail folded while it
  is open: MC-3202 and MC-3203 rewritten.
- 2026-10-20: progress bars read empty with nothing done: MC-3209 extended.
- 2026-10-20: Undo stays while focus or the pointer is on it, the welcome's
  and the gallery's: MC-1801 and MC-3207 extended.
- 2026-10-20: the Admin's line says invite, not add: MC-3001 extended.
- 2026-10-20: the Owner's line goes on in lower case after its colon:
  MC-3106 extended.
- 2026-10-20: while Getting started shows it follows the welcome, before the
  quick actions: MC-1559 and MC-3209 extended.
- 2026-10-20: #144 on a phone, a tab brought back from the background:
  MC-R22 extended.
- 2026-10-20: Undo stays while it has focus once the pointer has passed
  over it and gone: MC-1801 and MC-3207 extended.
- 2026-10-20: where Help slides over at Large text: MC-3203 extended.
- 2026-10-20: an order's links under its number are underlined: MC-R23.
- 2026-10-20: Home's late tiles in the critical tone, readable: MC-R24.
- 2026-10-20: the Shipments tab heads a shipment with the organization's
  day: MC-2605 extended.
- 2026-10-20: a partner's document languages show the default and Nothing
  else when left alone: MC-1409 extended.
- 2026-10-20: the numbering's fields labelled on a phone: MC-2710 extended.
- 2026-10-20: the Ship dialog's fields on a phone: MC-R25.
- 2026-10-20: an order's Items actions wrap on a phone: MC-R18 extended.
- 2026-10-20: Keep my account says the account is kept: MC-2302 extended.
- 2026-10-20: the audit log's From column has its own word in 中文 and
  Français: MC-2901 extended.
- 2026-10-20: the audit log's intro says what an arrow means: MC-2901
  extended.
- 2026-10-20: a credit note's chip says what it does, as Voids invoice
  does: MC-1532 extended.
- 2026-10-20: Home's time-zone note leads an Owner to the setting: MC-2606
  extended.
- 2026-10-20: the zone picker says this device, as Account does: MC-2602,
  MC-2603 and MC-2610 reworded.
- 2026-10-20: French guillemets hold their words: MC-R26.
- 2026-10-20: the French Still on UTC note reads plainly: MC-2602 extended.
- 2026-10-20: a price list's price names its item in the audit log:
  MC-2901 extended.
- 2026-10-20: the Chinese audit log and exports in the glossary's words:
  MC-2904 extended.
- 2026-10-20: the deletion email names Keep my account and where it is:
  MC-2302 extended.
- 2026-10-20: what closing still needs reads the download's alternative as
  one item: MC-2402 extended.
- 2026-10-20: every link in a page's subtitle is underlined, on an invoice
  and an RMA too: MC-R23 rewritten.
- 2026-10-20: a deletion asked for again shows its banner over the kept line:
  MC-2302 extended.
- 2026-10-20: a closing asked for again shows its banner over the kept line:
  MC-2404 extended.
- 2026-10-21: Learn more under a page's title keeps its own look: MC-R23
  extended.
- 2026-10-21: a shipment's Void dialog names the organization's day:
  MC-2605 extended.
- 2026-10-21: a dialog gives focus back to the button that opened it, and
  an order's summary comes first in a phone's Tab order (#155): MC-R27 and
  MC-R28.
- 2026-10-21: ADR-080, each member's and invitation's roles in rows of their
  own: section 33, MC-3301.
- 2026-10-21: ADR-080, the permissions and their words, prices on orders
  for the built-in roles and their lines in the export: MC-3302.
- 2026-10-21: ADR-080, the server: the demo's Tom Becker and Fatima Haddad
  hold the made roles Warehouse and Sales, giving only what you hold, the
  refusal in words, prices on orders, and a made role without an article:
  MC-1903, MC-3007 and MC-3211 changed, MC-3303 to MC-3306.
- 2026-10-21: ADR-080, correcting a count and a licence override refused
  in words: MC-3304 extended.
- 2026-10-21: ADR-080, a refusal names who could give what is missing, the
  Owners first, and a release that needs an override names the permission
  in words: MC-3304 rewritten.
- 2026-10-21: ADR-080, the client: Settings → Roles, a role's page and the
  editor; Members with several roles, Change roles and Remove (#147);
  Invite with several roles; orders without their prices; each screen
  reading only what its reader may; the refusal's own words on the 403
  page; the first week's Receive for receiving alone; Members and Roles
  out of the menu with no organization (#169): MC-3307 to MC-3321, and
  MC-1413, MC-3001, MC-3305 and MC-3007 changed. The account menu's
  preferences from the keyboard (#151): MC-R29.
- 2026-10-21: ADR-080, a lot-tracked line received without seeing products,
  and a trace's partners, orders and runs as text where its reader may not
  open them: MC-3322 and MC-3323.
- 2026-10-21: ADR-080, an order's partner as text where its reader may not
  open it: MC-3323 extended.
- 2026-10-21: ADR-080, the demo's PO-DEMO-11 waiting to be received, so
  receiving a lot-tracked line without the catalogue is walked as Tom
  Becker: MC-3322 rewritten.
- 2026-10-21: ADR-080, the guides: Roles, new, and Members and Your
  account changed, in three languages; the glossary's permission, made
  role, Move everyone to… and Remove from the organization: MC-3324.
- 2026-10-21: English lists are British, with no comma before the "and",
  on the server and the client: MC-R30, and MC-3304 changed.
- 2026-10-21: French gives a role with attribuer everywhere, the server's
  refusal and the Roles guide as the screens: MC-3303 changed.
- 2026-10-21: the Orders guide says why an order may show no prices:
  MC-3318 extended.
- 2026-10-21: whom to ask, on Home and Your access, names only who could
  change the reader's roles, as a refusal does: MC-3325.
- 2026-10-21: a role you cannot give says an Owner can: MC-3313 and
  MC-3316 changed.
- 2026-10-21: a role nobody holds says where to give it: MC-3309
  extended.
- 2026-10-21: the words that still gave a member one role: MC-3326.
- 2026-10-21: your own row on Members reads your name and you apart:
  MC-R31.
- 2026-10-21: Members marks your row 您 in Chinese: MC-R31 extended.
- 2026-10-21: Home's date line keeps its space before the organization in
  English: MC-R32.
- 2026-10-21: a step done reads after a space, in English too: MC-R33.
- 2026-10-21: the time zone's French colon held to its words: MC-R26
  extended.
- 2026-10-21: the menu on a phone is a dialog with a name: MC-R34.
- 2026-10-21: People's roles drawn as Members' are: MC-3327.
- 2026-10-21: a joined notification stored before several roles still
  reads in every language: MC-3306 extended.
- 2026-10-21: the audit log needs prices on orders: MC-3309 extended.
- 2026-10-21: focus comes back from a dialog keyed by whether it is open,
  as Ship's and Receive's are: MC-R27 extended.
- 2026-10-21: a role named like an object's own key reads as named:
  MC-3309 extended.
- 2026-10-21: Move everyone only on a role the reader may give, and Delete
  reading the role again once someone holds it: MC-3311 extended.
- 2026-10-21: MC-3309's Raise an order ticks what the editor says it does.
- 2026-10-21: an invitation you cannot resend, and a role with nowhere to
  move its holders, say an Owner can: MC-3317 changed.
- 2026-10-21: a made role's chip told from a built-in one by its shape,
  not by colour alone (WCAG 1.4.1): MC-3312 and MC-3327 changed.
- 2026-10-22: ADR-081, a new version noticed: section 34, MC-3401 to
  MC-3406.
- 2026-10-22: ADR-081, a page that won't load says why: MC-3407 to
  MC-3410, and MC-R35 for Home's failure line.
- 2026-10-22: ADR-081, the reload at the next page once per new version:
  MC-3411 added, MC-3401 changed.
- 2026-10-22: ADR-081, the API revision sent, and an outdated tab's
  refusals on screen: MC-3412 to MC-3417.
- 2026-10-22: ADR-081, the bell rests in an outdated tab: MC-3412
  extended.
- 2026-10-22: ADR-081, a language that won't load says so: MC-3418 to
  MC-3420, and MC-R36.
- 2026-10-22: ADR-081, the status tones' contrast: MC-3421, and MC-R37
  for #172's review.
- 2026-10-22: ADR-081, references kept whole: MC-3422, and MC-R38 for
  Home's rows read aloud.
- 2026-10-22: ADR-081, references kept whole in refusals: MC-3422
  extended.
- 2026-10-22: ADR-081, Home's tiles in even rows: MC-3423, and MC-R39.
- 2026-10-22: ADR-081, the client deployed after the API: MC-3424.
- 2026-10-23: ADR-081's reviews, reads only while the tab is in front
  (S8, S9): MC-3412 extended, and MC-R40.
- 2026-10-23: ADR-081's reviews, one place for an outdated refusal (S1,
  S2, S5): MC-3412 and MC-3413 extended.
- 2026-10-23: ADR-081's reviews, the image upload refused as api() refuses
  (S3): MC-3412 and MC-3413 extended.
- 2026-10-23: ADR-081's reviews, refusals in words on Forgot your password
  and in Move stock (R3, R5): MC-3412 and MC-3422 extended.
- 2026-10-23: ADR-081's reviews, an outdated tab through sign-out and
  idle pings (R4, R8): MC-3412 and MC-3415 extended.
- 2026-10-23: ADR-081's walkthroughs, the new version read aloud in a
  dialog and urgent when urgent (W1, W2): MC-3401 and MC-3404 extended,
  and MC-R41.
- 2026-10-23: ADR-081's walkthroughs and review, a language that won't
  load says so in its own words (W4, W5, U1, U2): MC-3418 to MC-3420
  rewritten, and MC-R42.
- 2026-10-23: ADR-081's review, secondary text drawn grey where this
  branch added it (R6): MC-3407 extended; MC-3405 now holds.
- 2026-10-23: the product's icon in the tab, and its masters in
  `docs/brand/`: section 35, MC-3501.
- 2026-10-23: a list page's tab ends with the product's name, the
  setting index.html's title reads: MC-3502.
- 2026-10-23: #189, the bell's list that failed to load says so:
  MC-3412 and MC-3413 extended, and MC-R43.
- 2026-10-23: #190, Resend on the confirm-your-email banner says why it
  failed: MC-R44.
- 2026-10-23: #193, a request's URL and headers on its own log line only:
  MC-R45.
- 2026-10-23: #195, a list that failed to load shows only the failure,
  with Try again: MC-R46.
- 2026-10-23: #194, `npm run api` builds apart from the dev server:
  MC-R47.
- 2026-10-23: #184, typographic apostrophes in English, and the
  catalogues' check holding them: MC-R48.
- 2026-10-23: #138, a contact with neither an email nor a phone is
  refused in words, not a 500: MC-R51.
- 2026-10-23: #130, money on screen written from its digits, never a
  JavaScript number: MC-R52.
- 2026-10-23: #180, each member's roles in `membership_roles.csv`:
  MC-3301 extended, and MC-R50.
- 2026-10-23: #196, colours given as a path drawn again, grey and amber:
  MC-R49.
- 2026-10-23: #196's comparison, options under a heading as a group of
  their list: MC-R53.
- 2026-10-23: #196's comparison, the bell's Mark all read and Try again
  reached by the keyboard: MC-R54.
- 2026-10-23: #196's ride-along, Deploy run by hand: MC-3425.
- 2026-10-23: the live site checked after each deploy: MC-3424 and
  MC-3425 extended.
- 2026-10-23: #196's ride-along, the review export of only what changed
  since a commit: MC-1405 extended.
- 2026-10-23: #196's review, Deploy by hand only from `main`, in the
  `production` environment: MC-3425 extended.
- 2026-10-23: #196's review, the bell's focus after Mark all read and
  while its list loads: MC-R54 extended.
- 2026-10-23: #196's review, the bell's panel a dialog named
  Notifications, the bell saying it opens one: MC-R54 extended.
- 2026-10-23: #196's review, Home's Change the days always underlined:
  MC-R49 extended.
- 2026-10-24: #213, the recipe's batch size and Take a return's
  quantities read without padding zeros: MC-R55.
- 2026-10-24: #223, Recently opened's kinds in sentence case: MC-R57.
- 2026-10-24: ADR-082, one icon on a navy plate for the tab, the ICO,
  the taskbar and an iPhone's home screen, made by
  `scripts/brand-assets.mjs`: MC-3501 rewritten.
- 2026-10-24: ADR-082, the product's emails open with its mark and
  name, an invitation's still with the organization's: MC-3503.
- 2026-10-24: ADR-082, the emails' mark shown only once the static site
  serves it, the name alone until then: MC-3503 extended.
- 2026-10-24: ADR-082, the names and the © holder as settings, and
  index.html's manifest, theme-color, card and loading mark: MC-3501 and
  MC-3502 extended (the home screens' name, the tab in 中文 by its
  setting); MC-3504 to MC-3506.
- 2026-10-24: ADR-082, the loading mark kept until the first screen is
  on view, with no spinner under it: MC-3506 rewritten.
- 2026-10-24: ADR-082, a thin bar under the loading mark once it has
  been up a moment, still under reduced motion: MC-3506 extended.
- 2026-10-24: ADR-082, Panivo on every page before sign-in and in an
  invitation's footer, the organization at the rail's top and Panivo at
  its foot, Help's foot naming the product: MC-3507 to MC-3512; MC-1102's
  rename and MC-1702's logo now at the rail's top.
- 2026-10-25: ADR-082, the rail's foot and the drawer's pinned, in view at
  any window height: MC-3511 extended.
- 2026-10-25: ADR-082's review, the app's own files not loading: one line
  and Reload in the loading mark's place, in the reader's language:
  MC-3506 extended.
- 2026-10-25: ADR-082's review, the start-up screen with no answer from
  the server now the Can’t reach the server page, and nothing under the
  loading mark read aloud: MC-3414, MC-3506 and MC-3507 changed.
- 2026-10-25: ADR-082's review, the language and text size on the status
  pages before sign-in and the start-up screens, as on Sign in: MC-3507
  extended.
- 2026-10-25: ADR-082's review, the folded plate » alone while a logo is
  read: MC-3510 extended.
- 2026-10-25: ADR-082's review, the folded plate's initials in the app's
  type, the plate growing with the text size: MC-3510 extended.
- 2026-10-25: ADR-082's review, the rail's top a link to Home again, as
  the corner was before it moved: MC-3510 extended.
- 2026-10-25: ADR-082's review, every link above the rail's foot at
  1440 × 900, and the links fading into the foot while more run on under
  it: MC-3511 extended.
- 2026-10-25: ADR-082's review, the foot pinned only on a window taller
  than about 500 px, the drawer scrolling as one on a phone held
  sideways: MC-3511 extended.
- 2026-10-25: ADR-082's review, the sign-out countdown in the tab's title
  worked out with the rest, never put back: MC-2101 extended.
- 2026-10-25: #126, Link a return's select drawn once the returns arrive:
  MC-R58.
- 2026-10-25: #163, To ship and To receive count only orders with something
  still to ship or to come, as the Orders list they open: MC-R59.
- 2026-10-25: #158, Close order outlined while goods are due, filled once
  nothing is left: MC-R61.
- 2026-10-25: #174, a return and an RMA dated by the organization's day, as a
  shipment is: MC-R60.
- 2026-10-25: #171, the credit note's sentence a note, not an alert, and a
  shipment's header an h3 under the Shipments tab's h2: MC-R62.
- 2026-10-25: #179's second half, a role deleted while it is being given
  refused in words, and an invitation left naming no role ended when
  accepted: MC-R64.
- 2026-10-25: #129, the missing-name refusal, a line's price notice and the
  held-stock refusal wholly in the reader's language: MC-R63.
- 2026-10-25: ADR-082's pull request, nothing fading into the rail's foot
  while every link is above it, under a name that takes the foot to two
  lines: MC-3511 extended.
- 2026-10-25: ADR-082's pull request, the browser's own defaults dark from
  the first moment in Dark, so no text is ever black on the dark page as
  it starts: MC-3506 extended.
- 2026-10-25: #246, the fold button's and the menu drawer's Close rings in
  the rail's own colour, white on the dark rail: MC-3510 extended.
- 2026-10-25: ADR-060, amended, the organization's square logo on
  Branding, on the folded plate and beside the name: section 36,
  MC-3601 to MC-3609.
- 2026-10-25: ADR-060, amended, the folded plate's square logo now a
  square main logo with no square logo of its own: MC-3510 changed.
- 2026-10-25: the Organization guide's Branding section and its refusal
  line: MC-3610.
- 2026-10-26: the square logo's pull request, Branding's sidebar preview
  hidden from screen readers, its heading too: MC-3601 extended.
- 2026-10-26: the square logo's pull request, Remove leaving focus on its
  row's upload button, for both logos: MC-3608 extended.
- 2026-10-26: the square logo's pull request, each logo's row saying
  when its upload is done and that Save branding keeps it: MC-3603
  extended.
- 2026-10-26: the square logo's pull request, 5 : 4 held on one line by
  no-break spaces, in the refusal and in Help: MC-3604 extended.
- 2026-10-26: the square logo's pull request, Branding's colour sample
  captioned and reading Example, never a second Save branding: MC-1702
  extended.
- 2026-10-26: the square logo's pull request, an SVG logo declared 1700 px
  or wider kept, drawn at the size kept rather than refused as unreadable:
  MC-1702 extended.
- 2026-10-26: the square logo's pull request, Branding's thumbnail of the
  square logo from the 128 px file, as the preview's: MC-3605 changed.
- 2026-10-26: ADR-083, the product's emails on one layout, their subject
  as a heading: section 37, MC-3701 to MC-3709, and MC-3503 rewritten.
- 2026-10-26: ADR-083, the invitation on the layout, its replies going to
  its inviter: MC-3710 and MC-3711.
- 2026-10-26: ADR-083, the preview line its source whole, never its first
  sentence: MC-3702 rewritten.
- 2026-10-26: ADR-083's reviews, the address under a button a link that
  breaks after / ? = and &: MC-3701, MC-3704, MC-3706, MC-3709 and
  MC-3710 changed.
- 2026-10-27: ADR-083, a dark mail app gets the email's own dark page
  under its light text, never white on white: MC-3705 and MC-3706
  changed.
- 2026-10-28: the navigation drawer opens as every dialog does, so the
  page behind it is hidden from a screen reader: MC-R27 extended.
- 2026-10-28: ADR-056, amended, an item's name in the reader's language:
  section 38, MC-3801 to MC-3804.
- 2026-10-28: ADR-056, amended, one Chinese character a search in the top
  bar: MC-1556 extended.
- 2026-10-28: ADR-056, amended, Products and Partners searched on the
  server: section 39, MC-3901 and MC-3902.
- 2026-10-28: #260, Show all on the list already open, Back and Forward
  following, and the search typed kept in the address: MC-3901 and
  MC-3902 extended.
- 2026-10-28: ADR-056, amended, every item picker searched on the server
  and saying when it loads: section 39 renamed for them, MC-3903 added.
- 2026-10-28: #260, the three partner pickers searched on the server, and
  Plan run's We make it ourselves a row of its own and the field's value
  (#274): section 39 renamed for them, MC-3904 added.
- 2026-10-28: #260's reviews, the product page saying its base name first
  among its names in other languages: MC-3802 extended.
- 2026-10-28: #260's reviews, Products and Partners waiting for a new
  search's answer rather than showing the last one's rows: MC-3901
  extended.
- 2026-10-28: #297, a screen already open reading its names again when
  the language changes: section 38's workaround gone, MC-3801 extended.
- 2026-10-28: #260's reviews, pinyin typed with tone marks and a search
  typed full width found as typed without them: MC-3901 extended.
- 2026-10-28: Products searched on the server, the list narrowing once
  typing stops rather than as each letter is typed: MC-1546 reworded.
- 2026-10-28: Products' and Partners' exports following the list's search
  and its quick filter, as ADR-057 says: MC-1558 extended.
- 2026-10-29: ADR-011, amended, every limit per person or per client
  address (#316): section 40, MC-4001 and MC-4002.
- 2026-10-29: ADR-011, amended, the client's own address recorded on
  sessions, account events and the audit log (#316): MC-4003.
- 2026-10-29: #316's reviews, Cloudflare refusing a request that sends
  its own `CF-Connecting-IP` rather than replacing the header: MC-4002
  reworded.
- 2026-10-29: #316's deploy, MC-4001 reading first what Cloudflare saw,
  and running across two networks where it saw one address: MC-4001
  rewritten.
- 2026-10-30: ADR-084, the error tracker: section 41, MC-4101, a test
  report through the site.
- 2026-10-30: ADR-084, the browser reporting its faults: MC-4102, a page
  crashed, MC-4103, a refusal, and MC-4104, a dropped connection.
- 2026-10-30: ADR-084, a browser's report naming the person signed in
  and the organization by id: MC-4102 extended.
- 2026-10-30: #244, the crash page before sign-in, in the product's
  frame with Reload and a reference: MC-R65.
- 2026-10-30: #244's crash page also for a fault in the session read, the
  new-version check, the start-up screens or the signed-in layout's
  frame, through the app's route: MC-R65 extended.
- 2026-10-30: ADR-084, the browser's traces readable from source maps
  uploaded at the build and never published: MC-4105.
- 2026-10-30: #269, the backup run's summary giving the dump's size and
  the database's: MC-1301 extended.
- 2026-10-30: ADR-084's reviews, the crash page on its own saying whom to
  give the reference, the person who invited you: MC-R65 extended.
- 2026-10-30: ADR-084's setup, a page crashed with no code changed by
  blocking its script, and where Sentry's search is: MC-4102 reworded.
- 2026-10-31: ADR-085, the bell once each time an item falls below its
  reorder point: section 42, MC-4201; the role editor's line under Raise
  an order: MC-3309 extended.
- 2026-10-31: ADR-085, Home's ninth card raising the API revision to 2:
  MC-3424 extended, a tab left on Home across the deploy asked to reload
  once, then Home.
- 2026-10-31: ADR-085, the demo's nine reorder points: the demo's list
  gains them; MC-4201 opens with the notice the seeded points give.
- 2026-10-31: ADR-085, the nine named in all three languages: the
  demo's list says so; MC-3901's 镁 finds the sample bag too.
- 2026-10-31: #222, each step on the demo's own orders in their History:
  MC-1524 extended.
- 2026-11-01: #343, a zone's city after a dash, never in brackets, on the
  server: section 26's note on zone names added, MC-2602 reworded, MC-R66
  added.
- 2026-11-01: #343 on the client, the picker and Home's note: MC-2601,
  MC-2602, MC-2606, MC-2607, MC-2609 and MC-2905 reworded, MC-R66
  extended.
- 2026-11-01: ADR-085, Reorder points in the client, the list: its tab
  in Inventory, All, Low and Out, an opened row, choosing and a Viewer's
  read-only list: MC-4202 to MC-4206.
- 2026-11-01: ADR-085, Reorder points in the client, the dialog: Add
  and Edit with Today, the refusals at their fields, Remove, a row's menu,
  the Stock row's Reorder point… and the empty states: MC-4207 to MC-4212.
- 2026-11-01: #301, Inventory's search in the address: Show all in Lots
  narrows Stock while it is open, and Stock and Reorder points share one
  search: MC-R67.
- 2026-11-01: #313, Receive opening in its first field, Item: MC-R68.
- 2026-11-01: #341, Back on Trace a lot opened from Inventory's button or
  Home's quick action, none from the menu or a new tab: MC-R69.
- 2026-11-01: #341 finished, Back from every link inside the app to a
  top-level page, and Licences under the shared header: MC-R69 extended.
- 2026-11-01: #294, Help on a phone giving focus back to Help once the
  page is no longer hidden from a screen reader: MC-3204 extended.
- 2026-11-01: ADR-085, Home's Low stock card and the bell's link: its
  tile, red with its out count, and its five rows against their points:
  MC-4213; the notice opening Reorder points on Low, its several items'
  words following them, Order, Plan, or both: MC-4214.
- 2026-11-01: ADR-085, a purchase order and a run filled in from Reorder
  points: Raise a purchase order opening New order with the chosen lines
  and a note, MC-4215; Plan a run on a made low row, with the run
  dialog's Uses scaled by the server, MC-4216.
- 2026-11-01: #256, Movements and an inventory row's history naming the
  item beside its SKU, its change without padding zeros, and who by name
  with their email beneath: MC-R70. #296, Inventory's Promised to
  customers naming each item beside its SKU: MC-R71.
- 2026-11-01: ADR-085, Help's Inventory and Home guides: Reorder points'
  four sections, Home's Low stock, and Learn more beside the position's
  line and on the list with no point yet: MC-4217; MC-4211 extended.
- 2026-11-01: ADR-085's review, Back after raising a filled purchase
  order returning to Reorder points, not to the lines filled in again:
  MC-4215 extended.
- 2026-11-01: ADR-085's review, Home's Low stock with no reorder point
  saying so, not "Nothing is low.", with the way to set one: MC-4213
  extended.
- 2026-11-01: ADR-085's review, Today's words for a made item in 中文,
  建议生产, not 建议订: MC-4212 extended.
- 2026-11-01: ADR-085's review, focus in the reorder point dialog's
  first field, the 409 at the item read with it, and focus on a planned
  run's link: MC-4207, MC-4208 and MC-4216 extended.
- 2026-11-01: ADR-085's review, Back kept through a list's search, a tab,
  History's filters and Members' Invite closed: MC-R69 extended.
- 2026-11-01: ADR-085's review, Back from Your account at Help's foot:
  MC-R69 extended.
- 2026-11-01: ADR-085's review, a changed reorder point logged from what
  was saved, a change of rule naming both quantities: MC-4209 extended.
- 2026-11-01: ADR-085's review, the reorder point permission's box in
  Make a role, what ticks with it, and its Your access phrase: MC-4210
  extended.
- 2026-11-01: ADR-085's review, the Inventory guide's Add steps ending
  with Add reorder point, as its button reads: MC-4217 extended.
- 2026-11-01: ADR-085's review, Reorder points' All in French, Tous, not
  Invoices' Toutes: MC-4203 extended.
- 2026-11-01: ADR-085's review, a reorder point's quantity past four
  decimal places refused in words of its own: MC-4208 reworded.
- 2026-11-01: ADR-085's review, Home's Low stock rows in 中文 naming the
  point, "12（再订货点 36）": MC-4213 reworded.
- 2026-11-01: ADR-085's review, Today's bars named as the position,
  Position now and 现在的预计可用: MC-4207 and MC-4212 reworded.
- 2026-11-01: ADR-085's review, Today's second bar counting what is in
  draft: MC-4215 extended.
- 2026-11-01: ADR-085's review, Cancel on a filled New order going back
  to Reorder points, not to Orders: MC-4215 reworded.
- 2026-11-01: ADR-085's review, the filled order's note and the Inventory
  guide naming Partner, where the supplier is chosen: MC-4215 reworded.
- 2026-11-01: ADR-085's review, how many are chosen said to a screen
  reader: MC-4205 extended.
- 2026-11-01: ADR-085's review, Reorder points with no point hiding its
  views, the position's line and Export: MC-4211 extended.
- 2026-11-01: ADR-085's review, the 409 at the item said once, with Edit
  it: MC-4208 reworded.
- 2026-11-01: ADR-085's review, the chosen rule card drawn as every
  chosen card is: MC-4207 extended.
- 2026-11-01: ADR-085's review, an export of Reorder points read in the
  audit log by its filter's words: MC-4203 extended.
- 2026-11-01: ADR-085's review, the dark bar's focus ring in its own text
  colour: MC-4205 extended.
- 2026-11-01: ADR-085's review, an opened row's and Edit's placeholders
  only for a read that takes a while: MC-4204 extended.
- 2026-11-01: ADR-085's review, a refusal from Save cleared once its
  field changes: MC-4208 extended.
- 2026-11-01: ADR-085's review, a Reorder points row's ⋯ said as a menu
  button: MC-4209 extended.
- 2026-11-02: #245, codes kept as typed under a browser's translation:
  MC-R72 added.
- 2026-11-02: #245, a person's and a partner's name kept as typed under a
  browser's translation: MC-R72 extended.
- 2026-11-02: #323, on an iPhone SE, Recent activity with a full IPv6
  address shows the time, with nothing scrolling sideways: MC-R74 added.
- 2026-11-02: #310, in Receive stock, Enter with no location names the
  field and focuses it, as every empty field there does: MC-R73.
- 2026-11-02: #357, New order from Reorder points filled once the
  catalogue answers, after a Retry too, its note counting the lines
  filled: MC-R75 added.
- 2026-11-02: #212, Esc closing Help from its button before the guide has
  loaded, and the guide that comes after moving no focus: MC-R76 added.
- 2026-11-02: #311, the lookup offering Show all only for a group with a
  match that is not a close one: MC-R77 added.
- 2026-11-02: #358, Home, Your access and a Stock row's History drawing
  their placeholder only for a slow read, and the ⋯ on a Stock row and an
  order's line read as a menu button: MC-R78 added.
- 2026-11-02: #315, Edit names labelling each field with its language,
  each variant's name too: MC-R79 added.
- 2026-11-02: #242, a short toast keeping one row, its tick, words and
  close side by side: MC-R80 added.
- 2026-11-03: #179, Move everyone saying, once a role is chosen, what its
  holders gain and lose: MC-R81 added.
- 2026-11-03: #290, Plan run waits for the item's recipes, and a failed
  read of them says so, with Try again beside the words: MC-R82 added.
- 2026-11-03: #304, Plan run's Contract manufacturer leaving a retired
  partner out, as New order's Partner and a sample's Given to do: MC-R83
  added.
- 2026-11-03: #125, the order page rounding each line to its currency's
  minor units, then summing, as its purchase order does: MC-R84 added.
- 2026-11-03: #165, the time-zone picker finding a zone with accents and
  capitals aside and by a city the time-zone database links to it, and
  saying « Aucun résultat. » when nothing matches: MC-R85 added.
- 2026-11-03: #245, the whole app asking a browser not to translate it:
  MC-R72 rewritten, the page staying as written when Chrome is asked to
  translate it.
- 2026-11-03: Plan a run reading a recipe's yield as 1000.0000 beside a
  list reading 1,000, found by the fix-ups' walkthrough: MC-R86 added.
- 2026-11-03: Release saying an item has no recipe when the read of its
  recipes failed, #290's sibling, found by the fix-ups' review: MC-R87
  added.
- 2026-11-03: #355, the four previews that ask once typing pauses made one
  read: MC-R88 added, a failed stock check in Ship leaving no lots from
  before.
- 2026-11-03: #430, Plan run greyed with nothing saying why while the
  item's recipes load: MC-R89 added, Recipe reading Loading… in its place.
- 2026-11-04: #312, on a phone the lookup's list hiding its last Show all:
  MC-R90 added, the list filling the full-screen search.
- 2026-11-04: #214, a voided shipment's items faded below contrast: MC-R91
  added, the items muted instead, and axe on an order with one.
- 2026-11-04: #454, a sale raised from Home saved as a purchase: MC-R92
  added, Selling or Buying asked first with neither chosen, and MC-4215's
  New order opening with Buying chosen.
- 2026-11-04: #155, focus falling to the page as a section saved, the rail
  folded or Copy link's dialog closed: MC-R93 added, a greyed Save keeping
  focus.
- 2026-11-04: #466, focus falling to the page as Resend worked: MC-R94
  added, a greyed Resend keeping focus and its not-sent dialog giving it
  back.
- 2026-11-04: #462, focus falling to the page as an invoice was issued:
  MC-R95 added, focus going to the heading with its new number.
- 2026-11-05: ADR-091, Home's cards counted with no rows, Costs waiting's
  See all opening Stock value, and the API revision raised to 3: MC-4213
  and MC-3422 rewritten, MC-R38 removed, MC-3424's raise now 2 to 3.
- 2026-11-05: ADR-091, Orders' Late, and Expiring soon and what is still
  to ship or receive listed soonest first: MC-405 added, MC-1528
  rewritten.
- 2026-11-05: ADR-091, What we do on the organization's Profile, its
  change logged without its words: MC-1704 added.
- 2026-11-05: ADR-091, the type scale of 16 px text and the corners grown
  to 10, 12 and 16 px on every screen: MC-1560 added.
- 2026-11-05: #221, the order's Total held beside its actions on a
  computer: MC-R96 added, MC-1555 rewritten.
- 2026-11-05: ADR-091, the icons on Register, on Home in no organization
  and on an organization invitation kept rounded squares: MC-1560
  rewritten.
- 2026-11-05: ADR-091, Chinese text on lines of 28 and 24 px: MC-1560
  rewritten.
- 2026-11-05: ADR-091 and #302, the lists' filters and sort kept in the
  address while they are open, and a keyboard sort keeping its header's
  focus: MC-406 and MC-R97 added.
- 2026-11-05: ADR-091 and #460, Licences in the menu's Records with its
  Expiring soon, and Expired on Inventory and Licences: MC-311 and MC-512
  added, MC-1507 rewritten.
- 2026-11-05: ADR-091, Home's fourth look: the date and the time, What
  we do, what is late with a button per kind, the tiles each one link,
  quiet when empty, three across at most, the main action and the line in
  its place, Recently opened as rows, and the read on return: MC-1559,
  MC-3421, MC-3423, MC-4213, MC-2505, MC-R24, MC-R32, MC-R37, MC-R39,
  MC-R49, MC-R57, MC-R59, MC-R69 and MC-R72 rewritten.
- 2026-11-05: ADR-091, Getting started and the welcome: the next step the
  page's main action with Learn more beside it and every other step one
  link; the welcome folded below 900 px with Open, open from it with
  Fold, What we do in it, each first-week item and each area a link:
  MC-1559, MC-3205, MC-3207, MC-3208, MC-3209, MC-3210 and MC-R33
  rewritten.
- 2026-11-05: ADR-091 and #431, the frame: a word under each of the top
  bar's icons below 1200 px, the search's place, the account menu's
  selects named in words, the top loading bar, and on Orders the late
  chip and the line in Raise an order's place: MC-407, MC-1561 and
  MC-1562 added, MC-405, MC-1509, MC-1511, MC-2801, MC-3204, MC-3402 and
  MC-R27 rewritten.
- 2026-11-05: ADR-091 and #272, Help a modal side sheet where the window
  leaves the page less than 720 px beside it: MC-R98 added, MC-3203
  rewritten.
- 2026-11-05: ADR-091, 库存下限 for a reorder point in 中文, on
  Inventory's tab, its dialog and rules, the bell's notices, History, the
  export and the guides: MC-4206, MC-4210, MC-4212 and MC-4216 reworded.
- 2026-11-05: ADR-091, late in place of overdue in the time zone's help:
  MC-2601 extended.
- 2026-11-05: #380, Home in no organization in 中文 and Français, the
  last of its suggestions: MC-3109 extended.
- 2026-11-05: ADR-091, Home's guide rewritten for the new Home in three
  languages: its three moments, where each tile leads, what is late, the
  welcome folded, Getting started and the top bar's words: MC-3213 added,
  MC-4217 reworded.
- 2026-11-05: ADR-091, the rail's links 32 px tall under a mouse, so every
  link stays above its foot at 1440 × 900 with Licences in the menu:
  MC-3511 extended.
- 2026-11-05: ADR-091, each tile and the filter it opens one name: Low
  stock, To issue, In progress and Licences expiring, and Returns' Open
  « En cours » and 未结: the demo's reorder points, MC-406, MC-512,
  MC-4202, MC-4203, MC-4211, MC-4213, MC-4214, MC-4215 and MC-4216
  reworded, MC-1531 and MC-1534 extended.
- 2026-11-05: ADR-091, Home's main action at the right of the greeting's
  row, by role, the others under More, Refresh an icon beside the
  greeting; Your devices out of the account menu: MC-1559 and MC-1511
  extended, MC-3209 and MC-R69 reworded.
- 2026-11-05: ADR-091's review, Low stock with no reorder point set
  saying so again, not Nothing low, and opening the whole list: MC-4213
  reworded.
- 2026-11-05: ADR-091's review, every icon button 44 px tall on touch,
  Home's Refresh among them: MC-1542 extended.
- 2026-11-05: ADR-091's review, Learn more beside a heading or a step 44
  px tall on touch: MC-1559 extended.
- 2026-11-05: ADR-091's review, a held column's edge and a sideways
  table's cut side seen in both modes, from the edge token: MC-R96
  extended.
- 2026-11-05: ADR-091's review, the top bar's words give way by each
  language's own width, so 中文 keeps them at Larger on a 390 px phone:
  MC-1561 reworded.
- 2026-11-05: ADR-091's review, text people read at 14 px at least and
  headings told by size, chips and their × 44 px on touch: MC-1542
  extended, MC-1561's words 14 px.
- 2026-11-05: ADR-091's review, a tile is 磁贴 in Chinese, 卡片 left to
  the welcome card: MC-3213 extended.
- 2026-11-05: ADR-091's review, Back from a list opened by a tile, not
  by See all, which Home no longer has: MC-R69 reworded.
- 2026-11-05: ADR-091's review, three tiles from Home's page 600 px wide,
  a window of about 648: MC-1559 and MC-3423's lead reworded.
- 2026-11-05: ADR-091's review, Home's guide saying the welcome folds
  below 900 px, not only on a phone: MC-3213 extended.
- 2026-11-05: ADR-091's review, decision 2A, what is late headed "things
  need you now", since it counts the expired and the out too, each
  button saying late, expired or out: MC-1559 and MC-3213 reworded.
- 2026-11-05: ADR-091's review, no main action while Getting started
  shows, its next step the page's one: MC-1559 reworded.
- 2026-11-05: ADR-091's review, decision 4A, a role whose only action is
  Trace a lot has the quiet line and whom to ask, not the button: MC-1559
  reworded.
- 2026-11-05: ADR-091's review, decision 5A, the welcome and Getting
  started above what is late, as the boards draw them: MC-1559 and
  MC-3209 reworded.
- 2026-11-05: ADR-091's review, Home greeting by the organization's
  clock, UTC named in words, the demo on Vancouver's: MC-1559 and MC-2602
  extended.
- 2026-11-05: ADR-091's review, what is late's line the same for a mouse,
  a finger and a Viewer: MC-1559 extended.
- 2026-11-05: ADR-091's review, in 中文 a Viewer's Orders line reads
  查看采购订单、销售订单和订单价格, and the account page is 我的账户, as
  the menu and the guides call it: MC-3210 extended.
- 2026-11-05: ADR-091's review, the sign-in pages' by-invitation line
  without #380's calque, in Français and 中文: MC-3110 extended.
- 2026-11-05: ADR-091's review, a partner with no contacts says 订单逾期
  in 中文, the glossary's word for late, not 延误: MC-405 extended.
- 2026-11-05: ADR-091's review, decision 47a, three tiles with their
  page's name first: MC-1559 extended, MC-1531 reworded.
- 2026-11-05: ADR-091's review, Waiting for a cost one name on Inventory,
  the trace, Stock value and Home: MC-1552 reworded.
- 2026-11-05: ADR-091's review, What we do once on Home, the welcome
  leaving it to the header: MC-1704 extended.
- 2026-11-05: ADR-091's review, the welcome's heading at the section
  size: MC-3207 extended.
- 2026-11-05: ADR-091's review, the bell's notice says low on stock, the
  tile's Low stock: MC-4201 reworded.
- 2026-11-05: ADR-091's review, the status pages' titles and Home with
  no organization's greeting at the page title's size: MC-3421 extended.
- 2026-11-05: ADR-091's review, More's menu named by its button and
  checked by axe: MC-1559 extended.
- 2026-11-05: ADR-091's review, a code alone in a table cell kept whole,
  as a Reference is: MC-1552 extended.
- 2026-11-05: ADR-091's review, Credit notes' days in the address with
  its sort: MC-406 extended.
- 2026-11-05: ADR-091's review, the bell's count inside the bar below
  1200 px: MC-1561 extended.
- 2026-11-05: ADR-091's review, the top bar's words on one line below
  1200 px, Account's too: MC-1561 extended.
- 2026-11-05: ADR-091's review, the invitation page's help naming the
  invited address in full under its field: MC-3110 extended.
- 2026-11-05: ADR-091's review, Chinese line heights in tables, menus and
  Home's late buttons too: MC-1560 extended.
- 2026-11-05: ADR-091's review, focus after a removed chip on the chip in
  its place, then the title: MC-406 extended.
- 2026-11-05: ADR-091's review, whom to ask on Home read beside Home and
  shown once with its names: MC-1559 extended.
- 2026-11-05: ADR-091's review, Home's row links tinted only under a
  mouse, never left tinted after a tap: MC-1559 extended.
- 2026-11-05: ADR-091's review, the welcome's areas named and linked as
  the menu has them: MC-3207 extended.
- 2026-11-06: Customise Home, the tiles leading with the work a member
  may do, and Orders · Draft hidden by default: MC-1559 extended.
- 2026-11-06: Customise Home, Orders oldest first with its chip, as the
  drafts tile opens it: MC-408 added, MC-1559 extended.
- 2026-11-06: Customise Home by buttons: Up, Down, Hide, Show, Reset to
  default, Done, leaving asks first, Recently opened's switch: MC-1563
  added.
- 2026-11-06: Customise Home by dragging, by a mouse, the keyboard and
  touch, each move said in three languages: MC-1564 added.
- 2026-11-06: Customise Home in Home's guide, in three languages, with
  Orders · Draft among the tiles: MC-3213 extended.
- 2026-11-07: Customise Home's reviews, Customise Home reading Home again
  as it opens, so a tab left open starts from the order saved last:
  MC-1563 extended.
- 2026-11-07: Customise Home's reviews, nothing in Customise Home usable
  while Done saves: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, focus after Hide on the next
  tile's handle, after Show on the shown tile's: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, what each change did shown under
  Done as well as heard, Show saying the tile's new place: MC-1563
  extended.
- 2026-11-07: Customise Home's reviews, the page following a tile moved
  by Up or Down, never under the row at the top: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, the page scrolling by itself only
  in the window's outer tenth while a tile is held, more slowly: MC-1564
  extended.
- 2026-11-07: Customise Home's reviews, each lock naming its part for a
  screen reader: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, a line under what is late for each
  hidden tile whose late items it holds: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, Recently opened's Clear saying
  what it did and where the section is turned off: MC-1559 extended.
- 2026-11-07: Customise Home's reviews, its two Chinese messages saying 您
  as the rest do: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, a role whose default differs
  walked as Fatima Haddad (Sales), not Tom Becker, whose default is the
  Owner's: MC-1563 corrected.
- 2026-11-07: Customise Home's reviews, the export's layout null while
  Done saves only the default, and leaving Customise Home by Leave:
  MC-2302 corrected, MC-1563 extended.
- 2026-11-07: Customise Home's reviews, a card's icon in its tile's
  colours, grey while quiet: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, Done refused keeping the cards
  with the form's error line: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, Done reading Saving… and keeping
  focus while it saves: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, the welcome's Undo still pressed
  once Customise Home opens: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, the line under what is late shown
  only while Customise Home is open, one late item in the singular with
  its number: MC-1563 corrected.
- 2026-11-07: Customise Home's reviews, Up, Down, Hide and Show naming
  their tile for a screen reader: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, its words saying a tile drags by
  its handle: MC-1564 corrected.
- 2026-11-07: Customise Home's reviews, the keyboard's keys not given on
  a touch screen: MC-1564 extended.
- 2026-11-07: Customise Home's reviews, the fixed parts faded less, their
  date still easy to read: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, every switch's track while off at
  3:1 on a panel: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, a line under Recently opened's
  switch saying what it shows, and the demo owner's Recently opened
  seeded with SO-DEMO-1 and its product: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, its code loaded only once its
  button is pressed: MC-1563 extended.
- 2026-11-07: Customise Home's reviews, Home's guide saying the arrows
  move a tile to the next tile that way: MC-3213 extended.
- 2026-11-07: Customise Home's reviews, Orders' guide naming the chips a
  link chooses, Oldest first among them: MC-408 extended.
- 2026-11-08: #514, Back pressed right after Leave, before the next
  screen draws, returning to the screen left: MC-R99 added.
- 2026-11-08: #483, too many requests worded on every screen, with the
  wait the server states: MC-R100 added.
- 2026-11-09: #480, Close on the full-screen search below 900 px:
  MC-R101 added.
- 2026-11-09: #502, Home's Receive stock and Plan a run opening their
  dialogs: MC-R102 added.
- 2026-11-09: ADR-092 step 6, a code in use naming the item that has it,
  and the catalogue export by the list's query, with each type, category
  and language's names: MC-201 and MC-1558 extended.
- 2026-11-09: ADR-092 step 7, equipment left out of stock value and of
  Waiting for a cost: MC-802 extended.
- 2026-11-09: ADR-092 step 8, the demo gains a category tree, a sample
  and its items sorted, and the volume seed categories and every type:
  the demo's introduction extended.
- 2026-11-09: ADR-092 step 10, Products renamed Items at `/items`, the
  old addresses sending there, Show all in Items opening on All with
  discontinued items, the welcome's Look up an item, and SKU named Code:
  MC-201, MC-1546, MC-3801 and MC-3901 rewritten for the name; MC-202,
  MC-301, MC-308, MC-507, MC-511, MC-512, MC-611, MC-901, MC-1408,
  MC-1411, MC-1507, MC-1556, MC-1558, MC-1563, MC-1801, MC-2806, MC-2901,
  MC-3207, MC-3322, MC-3412, MC-3413, MC-3422, MC-4201, MC-4202,
  MC-4205, MC-4209, MC-4214, MC-R27, MC-R55, MC-R57, MC-R63, MC-R68,
  MC-R69, MC-R70 and MC-R71 reworded.
- 2026-11-09: ADR-092 step 11, the shared pieces: a select's empty
  choice named in words, Inventory's Location the first, and a sorted
  list keeping its table's head while it reads: MC-301 and MC-406
  extended.
- 2026-11-09: ADR-092 step 12, Items' list: the type tabs with their
  counts and More, the category tree, the rows with their stock and
  status, the sorts and the date column, Show 50 more, the phone's cards
  and sheet, the five states, and a row's stock opening Inventory for the
  item alone: MC-207 to MC-211 added, MC-1546 rewritten.
- 2026-11-09: ADR-092 step 13, several at once: check boxes for whoever
  may change items, the bar with Set category, Discontinue and Clear, and
  Undo for each: MC-212 added.
- 2026-11-09: ADR-092 step 14, Settings › Categories: the tree with each
  category's items, add, rename and move, delete refused at its row with
  how many and what to move, read-only for a Viewer, and Manage
  categories opening it with Back: MC-213 added.
- 2026-11-09: ADR-092 step 15, adding and changing an item by its type:
  Add item asking what it is first, lot tracking never offered for
  equipment, a code in use refused under Code with its item, the new
  item's page in the form's place, and Edit on the item's page: MC-201,
  MC-202 and MC-203 rewritten, MC-214 added.
- 2026-11-09: ADR-092 step 15, each variation's names on the item's page:
  one table with the required languages marked and what is missing, Add
  opening Edit names at it, and the refusal naming the item's or the
  variation's name: MC-1408 and MC-3802 rewritten.
- 2026-11-09: ADR-092 step 16, the pickers by type: the task's types
  first, each under its name, the rest under Other items, and each item's
  type beside it: MC-215 added.
- 2026-11-09: ADR-092 step 18, the Items guide caught up in three
  languages (the types, finding items, a row, categories, Add an item,
  several at once, each variation's names, Code beside SKU), and the
  Home, Inventory, Orders, Licences and Production guides saying item:
  MC-216 added.
- 2026-11-09: ADR-092's reviews, 75: a row of one variant reads its code
  alone in Chinese, not "1 个规格": MC-208 extended.
- 2026-11-09: ADR-092's reviews, 2: on a phone a card's stock and status
  open Inventory for the item alone, beside the item's link: MC-208
  extended.
- 2026-11-09: ADR-092's reviews, 3: on a touch screen a row's stock is a
  link 44 px tall: MC-208 extended.
- 2026-11-09: ADR-092's reviews, 5: a line under Add item's lot switch
  says what it records and that it cannot be changed later, in three
  languages: MC-203 extended.
- 2026-11-09: ADR-092's reviews, 6: Inventory for one item lists only
  that item under Promised to customers: MC-208 extended.
- 2026-11-09: ADR-092's reviews, 7: Items with filters matching nothing
  offers Show all items, and Uncategorised once emptied says every item
  has a category: MC-210 extended.
- 2026-11-09: ADR-092's reviews, 8 with 79: Items' category filter shows
  the chosen name alone, and every category select names each option by
  its path for a screen reader: MC-210 extended.
- 2026-11-09: ADR-092's reviews, 9: Edit's types each carry Add item's
  line, and the type's hint says the item then shows under its new type:
  MC-214 extended.
- 2026-11-09: ADR-092's reviews, 12: on a phone the bar offers Select
  all shown once a card is ticked: MC-212 extended.
- 2026-11-09: ADR-092's reviews, 13: Set category opens with nothing
  chosen, and says they are in it already only of the category chosen:
  MC-212 rewritten.
- 2026-11-09: ADR-092's reviews, 16: Uncategorised has its count in
  Items' category filter, as each category: MC-210 extended.
- 2026-11-09: ADR-092's reviews, 17: on All a screen reader says each
  row's type after its name: MC-208 extended.
- 2026-11-09: ADR-092's reviews, 23: a row's stock is underlined as a
  link: MC-208 extended.
- 2026-11-09: ADR-092's reviews, 24: saving a new type says "Moved to …"
  with the type: MC-214 extended.
- 2026-11-09: ADR-092's reviews, 90: Inventory opened for an item with
  no stock says so by the item's name: MC-208 extended.
- 2026-11-09: ADR-092's reviews, 80: the phone's sheet of filters and
  sort is a dialog named by its heading: MC-209 extended.
- 2026-11-09: ADR-092's reviews, 81: a Viewer in an organization with no
  items is told only that there are none yet: MC-211 extended.
- 2026-11-09: ADR-092's reviews, 82: the names table and its refusal say
  Variant, as the glossary does, not Variation: MC-1408 extended.
- 2026-11-09: ADR-092's reviews, 85 (a): a category added or moved more
  than 10 levels deep is refused, saying to choose a place higher up:
  MC-213 extended.
- 2026-11-09: ADR-092's reviews: Add item's Code says it is the
  organization's own code, unique in it, not a barcode, with the chosen
  type's example: MC-201 extended.
- 2026-11-09: ADR-092's reviews: the names table's item row says its
  name is the one it was added with, used in any language without its
  own, and the Items guide that a name in its own language is only for
  printing something different: MC-214 extended.
- 2026-11-09: ADR-092's reviews: the organization export's README calls
  its sku column the variant's Code, the organization's own, not a
  barcode: MC-2502 extended.
- 2026-11-09: ADR-092's reviews, the chat's 33a: the demo holds one
  product for two markets, Focus, and two recipes under one licence,
  Vitamin D3: MC-217 added.
- 2026-11-09: ADR-092's reviews, the chat's 32a: the Items guide gains
  One product for two markets, in three languages: MC-216 extended.
- 2026-11-09: ADR-092's reviews, 84: MC-R75 quotes "Could not load
  partners and items." as the screen says it: MC-R75 corrected.
- 2026-11-10: ADR-092's reviews, the chat's 37a: Settings › Categories
  leaves the rail, opened from Items' category filter, Manage
  categories, so every Settings link stays above the rail's foot at
  1440 × 900 under CI's two-line foot: MC-213 rewritten.
- 2026-11-10: #306's comment of 10 November: an item with no photo shows
  its type's icon on Items and the plain tile in Inventory: MC-1801
  corrected.
- 2026-11-11: #557, a dark main button under the pointer turns lighter,
  away from its dark text: MC-R103 added.
- 2026-11-12: ADR-054's November amendment, R3: the review's import
  refuses a correction whose English or translation changed since its
  export: MC-1405 extended.
- 2026-11-12: ADR-054's November amendment, R6 (#150): the review
  exports Help's guides to a workbook of their own, a row per section,
  and its import writes a corrected section back: MC-1405 extended.
- 2026-11-12: ADR-054's November amendment, R12: a guide's bold words
  are the screen's; Home's three moments, Items' example paths and stock,
  and People's Active this week and this month, in each language that
  had them bold or cut short: MC-1415 added.
- 2026-11-12: ADR-054's November amendment, R12: the guides' check
  holds that each bold phrase is a message's text: MC-1415 extended.
- 2026-11-12: ADR-054's November amendment, R4 and R8: 头像 for a
  person's picture in Account and People, 商品 in Items' guide, and
  Quebec spacing in two French messages and Help on Home and Items, by
  the glossary's new Words not to use: MC-1416 added.
- 2026-11-12: ADR-054's November amendment, R4: scripts/i18n-rules.mjs
  holds the glossary's words and punctuation, the French guillemets and
  colons among them, moved from the catalogue checks: MC-1416 extended.
- 2026-11-12: ADR-054's November amendment, R11 (#148): a location that
  holds stock sends its stock to another location, an exchange rate is
  refused in words, and a run with no recipe says to promote one:
  MC-1418 added.
- 2026-11-12: ADR-054's November amendment, R11 (#249): a file past its
  limit on any upload route is refused in the reader's language, naming
  the limit and what to do: MC-1603 added.
- 2026-11-12: ADR-054's November amendment, R11 (#501): Latin names in a
  Chinese list keep a space from 和 and 或: MC-1419 added.
- 2026-11-12: ADR-054's November amendment, R11 (#486): a file's help
  in plain words first, its size kept whole by a no-break space, and no
  gap after a Chinese name in the rail's foot: MC-1420 added, MC-3511
  extended.
- 2026-11-12: ADR-054's November amendment, R11 (#512): an empty date
  field shows none of the browser's format until it is typed in:
  MC-1421 added.
- 2026-11-12: ADR-054's November amendment, R11 (#505): What you can do
  here explains a lot, recipes, production runs, credit notes and return
  authorizations the first time it names them: MC-1422 added.
- 2026-11-12: ADR-054's November amendment, R11 (#511): Help on Home
  starts with Words you’ll meet, which now explains a lot and Out, and
  keeps each tile to a short line: MC-1423 added, MC-3213 updated.
- 2026-11-12: ADR-054's November amendment, R11 (#149): the page at
  `/lots` is Trace a lot in its guide's title and in the links to it
  from the Inventory, Movements and Production guides: MC-1417 extended.
- 2026-11-12: ADR-054's November amendment, R2 and R5: the decide step
  writes one text for each row from ChatGPT's and Claude's reviews, set
  aside where the text changed since the export, each checked by the
  rules check and the meaning check before it goes in: MC-1405 extended.
- 2026-11-12: ADR-054's November amendment, R11: the item's page and
  Edit names name a language inside a sentence in the reader's language,
  by Intl's names as the server's refusal now does too, 没有英语名称 for
  没有英文名称: MC-1408 extended, MC-2513 and MC-R79 updated.
- 2026-11-12: ADR-054's November amendment, R8: the glossary's Words not
  to use gains 账单地址 and 税务登记号, which the rules check refuses in
  every message and guide: MC-1417 extended.
- 2026-11-12: ADR-054's November amendment, R11 (#148): every refusal
  the server's own validation rules write says what to fix in words,
  with no field path, index, type or "sent as a string": the tax rate,
  a quantity or price, a date, a currency, a country, a time zone, the
  lookup and Home's layout: MC-1418 extended.
- 2026-11-12: ADR-054's November amendment, R11 (#501): every list the
  screens join, and the server's, keeps the space between a Latin name
  and 和 or 或, not only Whom to ask and a member's roles: MC-1419
  extended.
- 2026-11-12: ADR-054's November amendment, R2 and R5: where only Claude
  changed a message, the decide step asks the meaning check about
  today's text too, and `--calibrate` tries the meaning check on 20
  planted errors before a run spends on it: MC-1405 extended.
- 2026-11-12: ADR-054's November amendment, R11: where Chinese names the
  language a name or a text is written in, on the item's page, in Edit
  names and in the refusal, it says 英文, 法文 and 中文, as the exports'
  columns do, not Intl's 英语 and 法语: MC-1408 extended, MC-2513 and
  MC-R79 updated.
- 2026-11-12: ADR-054's November amendment, R11 (#148): Work details'
  Work phone and Extension refuse letters in words naming the field, not
  class-validator's "is not in the expected form": MC-1418 extended.
- 2026-11-12: ADR-054's November amendment, R11 (#501): the server's
  own lists, in refusals, History, a voided invoice's credit notes and a
  run's variances, join as each language joins one, not with a comma:
  MC-1419 extended.
- 2026-11-12: ADR-054's November amendment, R5: `--calibrate` also asks
  the meaning check about its 20 texts unchanged, and stops over 2 of
  them flagged as well as under 18 of the planted errors caught, so a
  check that flags too much never drops a correction: MC-1405 extended.
- 2026-11-13: ADR-054's November amendment, R5: the meaning check
  rejects only a serious change, and passes a text that states what the
  context implies, uses the glossary's word or says it more plainly; each
  request gives the message's id and the glossary's Terms, each answer
  its reason before its verdict, and the answers are kept by the model
  and the check's version, so every text is asked again. `--calibrate`
  also asks about 20 of ChatGPT's correct rewrites, and stops over 2 of
  them flagged; the workbook reader takes tags with a namespace prefix:
  MC-1405 extended.
- 2026-11-13: ADR-054's November amendment, R4 and R5: the rules check
  refuses a translation the same as its English, ignoring case, spaces
  and punctuation, but those its list names with why, and the decide
  step falls back from one as from any rule: MC-1416 and MC-1405
  extended.
- 2026-11-13: ADR-054's November amendment, R8 and R10: the glossary's
  Settled messages hold the three Chinese texts settled here; the rules
  check fails where a catalogue differs from one, the decide step keeps
  today's for each and import refuses a correction to one: MC-1417 and
  MC-1405 extended.
- 2026-11-13: ADR-054's November amendment, R4 and R5: the glossary's
  Placeholders filled with Chinese words lists those Chinese fills with
  its own words; the rules check refuses a space between one and
  Chinese, and the decide step takes that space out where it is a text's
  only problem: MC-1416 and MC-1405 extended.
- 2026-11-13: ADR-054's November amendment, R2, R6 and R14: ChatGPT's
  rounds are in, with no fluent reader yet; French and Chinese stay beta,
  and the labels shown together are held apart in every language: MC-1405
  extended.
- 2026-11-13: ADR-054's November amendment, R4 and R5: a Chinese plural
  has its other branch alone, or =1 where one reads otherwise; the rules
  check refuses a plural's category its language never uses, by
  Intl.PluralRules, and the decide step drops one where it is a text's
  only problem: MC-1416 and MC-1405 extended.
- 2026-11-13: ADR-054's November amendment, R2: in 中文 the Account page
  is headed 我的账户 again, as its menu item and the guides name it, after
  round 2 had made it 账户: MC-3210 as it was.
- 2026-11-13: ADR-054's November amendment, R11: in 中文 the invitation
  email names a built-in role with no space beside the Chinese,
  以管理员的身份加入, and a role made here with one each side: MC-1416
  extended.
- 2026-11-13: ADR-054's November amendment, R11: in 中文 the inviter's
  notification that an invitation was accepted, and the Invite dialog's
  lines for a member already here and a copied link, name a built-in role
  with no space beside the Chinese, as the invitation email does, and a
  role made here with one: MC-1416 extended.
- 2026-11-13: ADR-054's November amendment, R2 and R8: the glossary's
  Settled messages hold the Account page's title in 中文, 我的账户, so no
  later round renames it again: MC-1417 extended.
- 2026-11-13: ADR-054's November amendment, R2: in 中文 the eight
  messages that send a person to the Account page, the welcome's hidden
  note, two deletion emails, two refusals to delete an organization and
  three lines of an invitation's page, name it by its title in quotes,
  “我的账户”页面, where they said “账户”页面: MC-3210's quote follows.
- 2026-11-13: ADR-054's November amendment, R2: in 中文 Help's foot names
  the Account page 我的账户, its link's text, and Home with no organization
  sends a person to the “我的账户”页面, where both said 账户: MC-3206 and
  MC-3109 extended.
- 2026-11-13: ADR-054's November amendment, R7: in Français round 1's
  glossary findings went in on the six messages no later round changed,
  where each still held, such as Compte corrigé for a corrected count
  and Date de péremption for a lot's expiry: MC-1405 extended.
- 2026-11-13: ADR-054's November amendment, R7: in 中文 round 1's
  glossary findings went in on the nine messages and the one guide
  sentence no later round changed, where each still held, such as
  离开了组织 in the account's activity, 库存变动 for a movement and
  例外批准 in Production's guide: MC-1405 extended.
- 2026-11-13: ADR-054's November amendment, R9: en-XA, English with
  accents, about 40 % longer and bracketed, offered by the language
  picker in development and the browser tests only: MC-1424.
- 2026-11-13: ADR-054's November amendment, R7 and A2: in Français the
  production orders' Produced column reads Quantité produite, where
  Produit read as the glossary's Product, round 1's finding that no
  later round took: MC-1405 extended.
- 2026-11-13: ADR-054's November amendment, R7 and A2: in 中文 the
  invitation's page tells a member of another organization to 离开该组织,
  as the Account page's button says, where 退出该组织 read as signing out,
  and Invoices with none says to 创建发票 from a shipment, where 开具 is
  the glossary's Issue: round 1's findings, the glossary over any round.
  MC-3013 and MC-1405 extended.
- 2026-11-13: ADR-054's November amendment, R8: the glossary's Words not
  to use gains 退出该组织 and 退出组织, which the rules check refuses in
  every message and guide; 退出 alone is no row, since 退出登录 is Sign
  out: MC-3013 extended.
- 2026-11-13: ADR-054's November amendment, R9: the top bar's words give
  way in en-XA by its own width, where English's let them run past a
  390 px phone: MC-1424 extended.
- 2026-11-13: ADR-054's November amendment, R9: a password field's label
  sits above the field from the start, where at rest inside it a long one
  ran under the eye button on a 320 px phone: MC-1550 extended.
- 2026-11-13: ADR-054's November amendment, R11: the variance bell writes
  each line off plan as its reader's language writes a label and a
  percentage, CODE : 50 % in French: MC-1419 extended.
- 2026-11-13: ADR-054's November amendment, R11 (#149): the top bar's
  lookup names a production run's Show all after the page it opens,
  Production, as the menu does: MC-1417 extended.
- 2026-11-13: ADR-054's November amendment, R11: the Account page is
  headed Your account in English and Votre compte in French, as the
  account menu names it, as 我的账户 already was in Chinese: MC-3210
  extended.
- 2026-11-13: ADR-054's November amendment, R8 and R11: French says
  Numéro de taxe for a partner's tax number and its export column, the
  glossary's word; Délivrée le for a licence's date in History; 120
  unités in a variation's examples; and dans Paramètres, the page's
  name, on Home with no organization. No check quoted the old words.
- 2026-11-13: ADR-054's November amendment, R11: Chinese says an
  invitation's page works 到 {date}结束, to the end of that day, as round
  2 had dropped; a credit note dated too early names 其冲减的发票; and a
  language that failed for a new version says 重新加载, as its button
  does. No check quoted the old words.
- 2026-11-13: ADR-054's November amendment, R8: the Chinese Movements
  guide says 库存变动, the glossary's word, where three of its lines said
  变动 alone, and the Organization guide's idle section says 退出登录,
  its heading 闲置后自动退出登录 as the screen's title.
- 2026-11-13: step 16's review, finding 3: the checks that quoted words
  the imports of steps 12 and 13 replaced quote today's, in French and
  Chinese: MC-1413, MC-1559, MC-1564, MC-3109, MC-3201, MC-3210,
  MC-3420, MC-3604, MC-3609, MC-4212 and MC-R51 updated; MC-1413 also
  says a DTO rule's refusal names no field (#148). Finding 21: import's
  last line, and MC-1405 with it, names the rules check, and MC-1405
  says a failed calibration stops the decide step's `--meaning` runs.
- 2026-11-14: ADR-054's amendment for #531, R5 and R7: a required
  language the items are named in is met by their own names, on
  invoices and the other documents, and the items export's columns for
  it hold them: MC-1408 and MC-1558 extended.
- 2026-11-14: ADR-054's amendment for #531, R3, R4 and R8: the Documents
  tab's Item names section, in place of Item names required on invoices,
  chooses the language items are named in through its confirmation:
  MC-1425 added; MC-1408 and MC-1411 rewritten for it.
- 2026-11-14: #487, the logo on documents: Documents' Logo on documents
  says there is no logo yet and links to Branding: MC-1702 extended.
- 2026-11-14: #487, the Documents tab's Saves: each is off until its
  section changes, Logo on documents and Paper size as the others
  already were: MC-1701 extended.
- 2026-11-14: #505's 91, What we do on one line, as Home shows it:
  MC-1704 extended.
- 2026-11-14: ADR-054's amendment for #531, R5 and R6: the item's page
  shows the own names in the column of the language items are named in,
  first, never Missing, what is missing read from the server; Edit names
  asks for no name in it; Add item, Edit and the variant dialogs say the
  language a name is typed in; and #306's 12: MC-1407 rewritten, MC-214
  reworded.
- 2026-11-14: ADR-054's amendment for #531, R8 and #306's 37: the Items
  guide's names paragraph says the own name is the name in the language
  items are named in, and that screens and pickers name an item in the
  reader's language; the Organization guide gains Documents: MC-216
  extended, MC-3611 added.
- 2026-11-14: ADR-054's amendment for #531, R9: `seed:demo` starts the
  demo's items named in no language, with Vitamin D3's English name the
  same as its own and Calm 90ct's one that differs: MC-1425 starts from
  it.
- 2026-11-16: ADR-093's Stock, a row per code opening to its places and
  lots, the Lot view, the five quick filters with their counts, one place,
  the figure sorts and cards; Promised to customers no longer drawn:
  MC-301, MC-308 to MC-311 and MC-1528 to MC-1530 rewritten, MC-312 to
  MC-315 added, MC-208's promised line taken out.
- 2026-11-16: ADR-093's item's page, Where it stands, and Items' stock
  from the one count: MC-218 to MC-220 added; MC-214 names Edit item
  (#594); MC-309's "162 short" opens Held; the demo's two MAGCAP points
  move Reorder's counts to All 11 · Low stock 8 · Out 2 in the setup,
  MC-4201 to MC-4203, MC-4213 and MC-4214.
- 2026-11-16: ADR-093's Reorder, its read: the export's status, Bought or
  made, How much to order and unit in words (#473's 29), and an opened
  row's places only with `locations.view`: MC-4203 and MC-4204 extended.
- 2026-11-16: ADR-093's Reorder: the tab renamed, its old address still
  read; each row's name first with its code and how it is got in words,
  "… left · reorder at …" opening Where it stands, the bar's legend, the
  draft in its own cell, a greyed box's reason beside it, Buy and Make
  with how many, Buy 2 items on one purchase order, the sort by the suggested
  order and cards on a phone; Stock of the item opening Where it stands:
  MC-4202 and MC-4205 rewritten, MC-4203, MC-4206, MC-4209 to MC-4211 and
  MC-4213 to MC-4217 reworded, the setup's and MC-406's words.
- 2026-11-16: ADR-093's Reorder, Add reorder point's dialog: the items
  with a point marked in the picker (#538), the second bar only when
  something would change it, its drafts named (#540), and the Bought or
  made switch named on screen, with why Made was chosen and a made
  item's words for a fixed quantity (#542): MC-4207, MC-4212 and MC-4215
  reworded.
- 2026-11-16: ADR-093's riders: the item pickers name first, the code
  after it (#563), and a filter's chip removed by Enter and Space,
  named "Remove filter: …" (#578): MC-215, MC-406 and MC-3804.
- 2026-11-16: ADR-093's riders: an item's type by its icon in the
  lookup (#546), and as a word beside it there and on Items' All
  (#548): MC-208, MC-1801 and MC-2201.
- 2026-11-16: ADR-093's riders: Stock value's Waiting for a cost names
  each item in the reader's language, its lot a link (#296's costs
  part): MC-802.
- 2026-11-16: ADR-093's riders: a quick filter at 14 px and, with a check
  box and a radio, 44 px tall on touch (#566, #170); an opened row and a
  pressed filter's count readable in dark mode (#561): MC-1542.
- 2026-11-16: ADR-093's old stock reads removed, the list of piles and
  the promised table's, the API revision raised to 5: MC-3424's raise
  now 4 to 5, a tab left on Inventory.
- 2026-11-16: ADR-093's Help: the Inventory guide reads the stock, finds
  it, groups it by lot and says what each count counts, without
  Promised to customers; the Items guide gains Where it stands and names
  Edit item, Low stock and "72 not usable"; Trace a lot's guide says the
  recall list's Export and the lot's link; Home's and Orders' guides say
  Reorder: MC-316 added, MC-216 and MC-4217 reworded, MC-R71 rewritten
  for Stock, the language walkthrough's list; MC-317 added for Stock's
  Export, which had none.
- 2026-11-17: ADR-093's review, 50 and 51: Where it stands' reorder point
  dialog closes once saved (MC-219); Stock's failed read of the places says
  so, with Try again (MC-301).
- 2026-11-17: ADR-093's review, 53: MC-4201's setup, MC-4207, MC-R97,
  MC-R92, MC-R75, MC-R69 and MC-R67 name the tab Reorder and its Buy
  button, not Reorder points and Raise a purchase order.
- 2026-11-17: ADR-093's review, 69: Stock's and Reorder's rows say Actions
  in words, one shared button and menu, the header named on screen: MC-4202,
  MC-4208, MC-4209, MC-4210 and MC-R78 reworded.
- 2026-11-17: ADR-093's review, 49 and the chat's Actions: an item's
  Actions move, ship, sample and correct its one lot at one place, or open
  its lots to choose one; a place's give its Movements there; a lot's no
  longer the reorder point; "None on hand" only at none: MC-310 rewritten,
  MC-4210 reworded; Help's Inventory guide says each row's Actions.
- 2026-11-17: ADR-093's review, 54: at 600–899 px every row under a code,
  and Reorder's opened row, has a cell for each header shown: MC-301.
- 2026-11-17: ADR-093's review, 52 and 1: the cut-text test on Inventory's
  screens switched on and passing; an expiry chip wraps, a card's lot line
  wraps, Add variant wraps: MC-301.
- 2026-11-17: ADR-093's review, 56: Stock's Export at one place writes
  that place's On hand and Expires first, its headers as the screen's:
  MC-317.
- 2026-11-17: ADR-093's review, 59: a point saved from Stock's Actions
  reads the row and the counts again: MC-4210.
- 2026-11-17: ADR-093's review, 60: after Make at 600–899 px, focus on
  the run's link under Suggested: MC-4216.
- 2026-11-17: ADR-093's review, 61: the Lot view says a lot is not usable
  to a reader without places: MC-313.
- 2026-11-17: ADR-093's review, 62: Stock's first use names whom to ask
  for a role that cannot receive, and its done state the items with no
  reorder point: MC-318 added.
- 2026-11-17: ADR-093's review, 63: the Lot view says each code's type
  as a word, one shape with Stock's and the lookup's: MC-313.
- 2026-11-17: ADR-093's review, 64: Help's Inventory guide names Make, the
  row's button, where it said Plan a run, in three languages: MC-4217.
- 2026-11-17: ADR-093's review, 65: the bell's low-stock words name
  Reorder and its Buy and Make, in three languages; the French notes of a
  run or an order filled from it, and the audit log's list, say Reorder:
  MC-4201 and MC-4214 reworded.
- 2026-11-17: ADR-093's review, 52: a Stock row's opening kept in the
  address, Back returning focus to it, and Show 50 more's focus on the
  first new row: MC-312.
- 2026-11-17: ADR-093's review, 52: the item's page puts focus on its
  title when a link brings a person there: MC-219.
- 2026-11-17: ADR-093's review, 52: Back from a Home tile's list puts
  focus on that tile again: MC-4202.
- 2026-11-17: ADR-093's review, 52: Reorder's ticks kept through Back from
  the purchase order they fill, cleared once it is raised, which says
  "Draft saved. Confirm it to send.": MC-4205.
- 2026-11-17: ADR-093's review, the chat's: Reorder's ticks cleared by a
  new filter, kept through the search: MC-4205.
- 2026-11-17: ADR-093 v3, its first change: on Stock, Reorder and Items,
  their cards and the Lot view, the name is the one way into an item; a
  click elsewhere on a row or card opens nothing: MC-208, MC-309 and
  MC-4202 reworded; the design language's Rows says so.
- 2026-11-17: ADR-093 v3, its second change: the Actions button as v2's
  board draws it, grey, no border, tinted under the pointer or focus,
  named for the item or the lot at its place, its column's header for a
  screen reader alone: MC-310 and MC-4209.
- 2026-11-17: ADR-093 v3, its other changes: an item's and a lot's menus in
  three groups, Receive stock… with the item filled, a line on the lot to
  choose next, what needs stock greyed with why, an emptied lot's day, and
  a place's Movements a plain link: MC-310 rewritten; Help's Inventory
  guide says so in three languages.
- 2026-11-17: ADR-093's review, 47: MC-219, Where it stands reads the
  places as Move first opens, and Move's dialog lists them.
- 2026-11-17: ADR-093's review, 12: Help's Reorder part says how a phone
  card shows what makes up Left, in three languages: MC-4217.
- 2026-11-17: ADR-093's review, 16: Reorder's bar says "Buy 2 items on one
  purchase order" (fr "Acheter les 2 articles…", zh "采购 2 种物品"), so the
  count reads as items, not units: MC-4205, MC-4215 and MC-R92.
- 2026-11-17: ADR-093's review, 71: Reorder's Show 50 more, and a next
  page that fails said beneath the rows kept: MC-4202.
- 2026-11-17: ADR-093's review, 3: On hand, Free, Held, Left and Short in
  the glossary's words in three languages, Help included: Items' column
  and its sort say On hand (现有, En stock); None on hand is 现有为零 and
  Rien en stock; an order line's short is 缺 and « manquants »; Left's sum
  says 待发, not 订单待发; Stock value and a lot’s trace say 现有库存:
  MC-209.
- 2026-11-17: ADR-093's review, A5 from the chat: Reorder opens sorted by
  the suggested order, most first, and Status puts the low first; Help
  says so in three languages: MC-4202.
- 2026-11-17: ADR-093's review, from the chat: Items' badge says the
  status's own word, "Low · 1 of 3 codes" (Bas, 不足), as Reorder's chip
  does, not the filter's Low stock; Help in three languages: MC-208 and
  MC-316.
- 2026-11-17: ADR-093's review, Bob's second message (1): the Actions
  button keeps its small down arrow after the word: MC-310.
- 2026-11-17: ADR-093's review, Bob's third message (2): receiving an item
  still to come asks which delivery it is, from an item's Receive stock…
  and from the page's; an order opens its line's own Receive: MC-310.
- 2026-11-17: ADR-093's review, Bob's third message (4): every header
  that sorts on Stock and Reorder shows a faint up-and-down arrow at rest,
  the sorted one solid, the default marked: MC-315 and MC-4202.
- 2026-11-17: ADR-093's review, Bob's third message (5): Stock by item,
  the Lot view and Reorder say "Showing 50 of … codes" (lots) beside Show
  50 more, the total from the counts, following every filter: MC-312 and
  MC-4202.
- 2026-11-17: ADR-093's review, Bob's third message (6): Stock's quick
  filters on a row of their own above the search and the rest; at a
  phone's width in the Filters sheet: MC-1528 and MC-315.
- 2026-11-17: ADR-093's review, Bob's third message (7): the Lot view's
  headers sort it by Expires, Item, Location and Quantity, each way, its
  order line only while Expires sorts it: MC-313.
- 2026-11-17: ADR-093's review, 57a from the chat: a place reads as its
  path, the warehouse first, on Stock, the Lot view and Where it stands;
  cut from the left at a phone's width, whole on hover and on focus:
  MC-312.
- 2026-11-17: ADR-093's review, Bob's fourth message (2): Where it stands
  as v2's board, the title inside its card with its actions, the status
  under it, the figures as tiles, Left below zero in red, each lot's
  Actions menu: MC-219 and MC-220.
- 2026-11-17: ADR-093's review, from the chat: at 390 px the item's
  Variants table, and Names in other languages until its cards (#589),
  take keyboard focus, named for their headings, so the keyboard scrolls
  them: MC-301.
- 2026-11-17: ADR-093's review, from the chat: Show emptied names stock,
  not places, in French « Afficher le stock vidé » and in 中文
  显示已清空的库存, Help's Inventory guide with them: MC-1528.
- 2026-11-17: ADR-093's review, 55a from the chat: a receipt's
  confirmation says what was received and on which order, with Open the
  order over Stock, or "with no order"; the history dialog's Why names
  each movement's order or run, linked, for a reader who may see it:
  MC-305 and MC-310.
- 2026-11-17: ADR-093's review, Bob's message on 57a at 1920 × 1080: a
  place's path is cut only where it does not fit, from the left with
  "…", the place whole, starting under the item's name: MC-312.
- 2026-11-17: ADR-093's review, the full verify: on a phone, Stock's and
  Reorder's "… left · reorder at …" wraps, as French at Larger text is
  wider than 320 px beside its chip: MC-301.
- 2026-11-17: ADR-093's review, Bob's row after PR #635: a control in
  Stock's, the Lot view's, Reorder's or Where it stands' table, reached
  half past the table's edge, scrolls whole into view: MC-301.
- 2026-11-18: ADR-090's amendment (#632), one height under the top bar:
  the bar's measure set once on the root, read by what stays under it,
  and one scroll margin that keeps a focused control below it: MC-1565.
- 2026-11-18: ADR-090's amendment (#632), one page frame: every
  signed-in page in 1,600 px, centred beside the rail; Home, Your account
  and Organization, named narrower in their routes, in today's 1,200,
  centred the same way: MC-1566.
- 2026-11-18: ADR-090's amendment (#632), the shared list table: a
  list's header stays under the top bar on a window tall enough, a number
  column is as wide as its figures, and a table too wide scrolls sideways
  in a named box with its name pinned: MC-1567 and MC-1568 added.
- 2026-11-18: ADR-090's amendment (#632), Inventory's and Items' lists
  on the shared table, and a sort pressed from a header that stays
  bringing the list's first row under it: MC-1569 and MC-1570 added.
- 2026-11-18: ADR-090's amendment (#632), Orders, Invoices, Credit notes
  and Returns on the shared table: MC-1571 added.
- 2026-11-18: ADR-090's amendment (#632), Production, Partners, Price
  lists, Licences and Stock value on the shared table: MC-1572 added.
- 2026-11-18: ADR-090's amendment (#632), Members, Roles, the audit log,
  Your activity, Tax codes and Exchange rates on the shared table:
  MC-1573 added.
- 2026-11-18: ADR-090's amendment (#632), Your devices' Recent activity
  on the shared table: MC-1574 added.
- 2026-11-18: ADR-090's amendment (#632), a control in a header that
  stays, reached by Tab, leaves the page where it is: MC-1569.
- 2026-11-18: ADR-090's amendment (#632), E12a: a row's Actions pinned at
  the end of a table too wide while it and the name take no more than
  half the box, an edge on each side only while columns lie under it:
  MC-1575 added.
- 2026-11-20: ADR-093's Movements branch, #642: every list too wide for
  its box brings a control focused wholly into view, as Stock and Reorder
  did: MC-1568.
- 2026-11-20: ADR-093's Movements branch, #636: a list's address written
  from the address as it is when the write runs, so a search a moment
  after a filter keeps the filter's change: MC-R104 added.
- 2026-11-20: ADR-093's Movements branch, #639 and 96a: a lot's Where it
  is now names each place by its whole path, and for a reader without
  `locations.view` no place, its Usable and Not usable instead: MC-904.
- 2026-11-20: ADR-093's Movements branch, 93a and #639: a place's path
  that does not fit is cut in its middle, its warehouse and the place
  whole, the whole path on a tap too: MC-312.
- 2026-11-20: ADR-093's Movements branch, 83a: a name pinned in a table
  too wide stops at two lines with "…", the whole name in a tooltip on
  hover and on focus: MC-1568.
- 2026-11-20: ADR-093's Movements branch, 96a: Movements names a place
  only to a reader with `locations.view`, each row still signed by its
  places' ids: MC-3319.
- 2026-11-20: ADR-093's Movements branch, 87a and 88a: Movements' export
  as a stock card, oldest first in the screen's columns, one code's
  range opening and closing it, From and To only for a reader who may
  see places: MC-319 added.
- 2026-11-20: ADR-093's Movements branch, R30 (77a): every export writes
  a quantity without its padding zeros, `600` and not `600.0000`, money
  as stored: MC-1558 extended.
- 2026-11-20: ADR-093's Movements branch, step 11: Movements as a log
  in the address that reads as a stock card for one code, its rows the
  name first, From → to by path, the lot and For linked, cards on a
  phone: MC-320 added, MC-3319 and MC-R70 reworded.
- 2026-11-20: ADR-093's Movements branch, step 12: the history dialog
  gone, Stock's item, place and lot open Movements filtered, Back
  returning Stock with a place's opened lots; Where it stands' Latest
  movements; an order's Receipts and All movements: MC-305 rewritten,
  MC-219 and MC-1516 extended, MC-321 added.
- 2026-11-20: ADR-093's Movements branch, step 13 (#605): a confirmed
  order's label beside its status, Not received, Partly received and All
  received, on a sale shipped, on Orders and the order's page, a filter
  by it in the address, and the line offering to close it once
  everything is in: MC-409 added.
- 2026-11-20: ADR-093's Movements branch, step 14 (#628): stock found
  where an item has never been, counted in from the end of its opened
  places into any place and one of its lots or a new one, the new lot
  waiting for a cost: MC-322 added.
- 2026-11-20: ADR-093's Movements branch, step 15 (#638, #473): Items,
  Stock and Reorder show their count always, "31 codes" once every row
  is shown; Back after Show more on Items, Stock, Reorder and Movements
  reads the rows shown again, focus on the row left from: MC-323 added.
- 2026-11-20: ADR-093's Movements branch, step 16 (94a, R32): Free is
  可分配 in Chinese, and the projected figure one name, Left, Il en reste
  and 预计剩余, where Position, 剩 and 预计可用 stood: MC-219, MC-4204,
  MC-4206, MC-4207, MC-4212 and MC-4215 reworded.
- 2026-11-20: ADR-093's Movements branch, step 16 (#612): Stock's phone
  card says why Free is less than On hand, what is not usable and why,
  and what is held: MC-315's 390 px line reworded.
- 2026-11-20: ADR-093's Movements branch, step 16 (#631): the receive,
  move and count-in dialogs list each place by its path, and Move, Ship
  out and Send a sample name the place they take from by it: MC-312
  extended.
- 2026-11-20: ADR-093's Movements branch, step 16 (#640): Where it
  stands' Buy and Make say their number with its unit, Buy 134 each:
  MC-219 and MC-220 reworded.
- 2026-11-20: ADR-093's Movements branch, step 16 (#611): Stock's Expires
  first says "all expired" where every unit on hand has expired:
  MC-1529 extended.
- 2026-11-20: ADR-093's Movements branch, step 18 (R19): Help's Movements
  guide rewritten for the stock card, its period line, the links in and
  the export by the reader's sight, and Orders', Items', Inventory's and
  Trace a lot's guides gain the order's label and Receipts, Latest
  movements, the count and Back after Show more, and the recall list's
  true export: MC-324 added, MC-316 extended.
- 2026-11-20: ADR-093's Movements branch, review 24: with a place
  chosen, a move off it reads with its minus on the screen, as its
  export already wrote it, both from the server's one sign: MC-320
  extended.
- 2026-11-20: ADR-093's Movements branch, review 26 (100a): a
  movement's reason in the boards' words, Received to Returned, the same
  in the row, the Reason filter and the export, a correction's detail
  after a colon in the export too, and the export's From or To outside
  the warehouse in the screen's words: MC-319 and MC-320 extended.
- 2026-11-20: ADR-093's Movements branch, review 54 (98a, 116):
  Movements' export gains back what main's had, When to the second on
  the organization's clocks with its place in the header, "When
  (Vancouver time)", Recorded as beside Code, Email beside By, and the
  note last: MC-319 extended, MC-1558 reworded.
- 2026-11-20: ADR-093's Movements branch, 99a: every export writes money
  at its currency's places, never fewer and never rounded, `12.50` and
  not `12.5000`, `0.0125` as it is, yen's `1250`: MC-1558 reworded.
- 2026-11-20: ADR-093's Movements branch, 125: a sample's row ends
  "→ sample" in grey and For names its recipient, a link with
  `partners.view` and "—" without; the export's To and For the same:
  MC-320 extended.
- 2026-11-20: ADR-093's Movements branch, review 13: Expires first's
  "all expired" counts an expired lot at a place not available too, as
  the server says it: MC-1529 extended.
- 2026-11-20: ADR-093's Movements branch, review 31: a lot chosen with
  no movement listed keeps its code on its chip and in the no-result
  line: MC-320 extended.
- 2026-11-20: ADR-093's Movements branch, review 32: an archived code
  opened from Where it stands is named in the Item field from its
  movements, and in the no-result line: MC-320 extended.
- 2026-11-20: ADR-093's Movements branch, 126: Movements' Item field
  becomes one find box, Find an item, lot or order, reading the top
  bar's lookup: items, lots and orders offered in words, each choice a
  filter and its chip, typed text alone never a filter: MC-320
  extended.
- 2026-11-20: ADR-093's Movements branch, review 6: a lot's page links
  its item's name to the item's page with `products.view`, and All
  movements of this lot to Movements on its item and that lot: MC-902
  extended.
- 2026-11-20: ADR-093's Movements branch, review 9: a phone's Filters
  sheet keeps Clear and Done in a footer that stays as its fields
  scroll, and a field that grows across a row no longer leaves a blank
  band in the sheet: MC-209 extended.
- 2026-11-20: ADR-093's Movements branch, review 22 (S16, S19): a
  long path in the item's Latest movements wraps on a phone's card,
  and Choose dates…'s fields read 起始日 and 结束日 in 中文, each now
  held by a test: MC-320 extended.
- 2026-11-20: ADR-093's Movements branch, 108a (#609): each quick
  filter's count says what it counts, "Low stock · 8 codes", "Expiring
  soon · 4 lots", "Low stock · 2 items", and Home's Low stock and
  Expiring soon tiles "8 codes" and "4 lots": MC-1528, MC-313, MC-218,
  MC-316, MC-4202, MC-4203, MC-4213 and MC-311 extended.
- 2026-11-20: ADR-093's Movements branch, 126's polish: the find box
  offers the exact matches alone while any match, a whole lot code its
  lot alone, and the close ones under Close matches only when none
  does: MC-320 extended.
- 2026-11-20: ADR-093's Movements branch, 130b: a range of days in
  中文 is written the Chinese way, the year once, 2026年11月1日至20日,
  in When, its chip and its menu's periods: MC-320 extended.
- 2026-11-20: ADR-093's Movements branch, 132b: a lot's All movements
  of this lot and its Actions › Movements on Stock open Movements with
  no days, the lot's whole life: MC-305 and MC-902 extended.
- 2026-11-20: ADR-093's Movements branch, 133b: a code that neither
  the item list nor a movement names is named by its own read, under
  `stock.view`, its chip and the no-result line saying "(discontinued)"
  when it is: MC-320 extended.
- 2026-11-20: ADR-093's Movements branch, 134b: the export's When
  header in 中文 names the city in Chinese, 时间（温哥华时间）, by ICU's
  short generic name; English and French keep Vancouver: MC-319
  extended.
- 2026-11-20: ADR-093's Movements branch, 136a: a reason and a
  correction's detail start with a capital wherever they stand alone,
  the Reason filter and its chip, the Why column, the item's Latest
  movements and Correct the count's Why, in English and Français, and
  the Audit log names a movement's reason in Movements' words: MC-320
  and MC-2901 extended.
- 2026-11-21: ADR-094's schema, R7: marking a lot's code as made here,
  a permission of its own, the Owner's alone at first and offered in the
  role editor: MC-3328 added.
- 2026-11-22: ADR-094's expiry not known, R9: the Lot view's export and
  Movements' write Supplier's lot and Expiry beside Lot, "Supplier's lot
  to add" and "Expiry to add" where each is still to add: MC-317 and
  MC-319 extended.
- 2026-11-22: ADR-094's #650, R22: stock counted into a lot, or an item
  with no lots, any of whose stock still waits for a cost waits for a
  cost too, where it took an average worked out over units at nothing:
  MC-322 extended.
- 2026-11-22: ADR-094's move to another lot, R20: the API revision
  raised to 6, since Stock value's Waiting for a cost and a lot's Cost
  now list a lot change, which a tab opened before would misread:
  MC-3424's raise now 5 to 6, a tab left on Stock value.
- 2026-11-22: ADR-094's what comes back from before, R19: a return, an
  RMA's receipt and a voided shipment of stock that left before its item
  tracked lots come back with no lot, then into the lot that took the
  item's stock, made with the first back where the item started with
  nothing on hand; a run released before its component tracked lots
  closes against that lot: MC-513 and MC-614 added. #647, a voided
  shipment's goods back in the reader's language: MC-R105 added.
- 2026-11-22: ADR-094's trace follows a lot change, R21: a lot's recall
  list, on the page and in its export, reaches whoever received a lot
  its stock moved into, each row under the lot they received, and the
  export writes each lot's Supplier's lot after its code: MC-906
  extended, MC-908 added.
- 2026-11-22: ADR-094's both codes found, R6, and #618: a lot is found
  by any part of its supplier's lot as by its code, in the top bar,
  Movements' find box, Trace a lot and Inventory's search; the top
  bar's lot row reads its item's code, then its expiry with its label or
  Expiry to add, then its supplier's lot or Supplier's lot to add, each
  part apart: MC-909 added.
- 2026-11-22: ADR-094's seeds, R23: the demo gains BOTTLE-A60's stock at two
  places, to start tracking lots for, and K2-60CT's lots, one made here with
  both details to add, one carrying its supplier's lot, a receipt of each
  reason and a lot part of which moved to another, where one customer
  received only the second; the volume seed gains lots made here, a
  supplier's lot, an expiry not known yet, lots waiting for a cost, lot
  changes and codes that start tracking lots: the demo's setup names the
  lots MC-908 and MC-909 walk.
- 2026-11-22: ADR-094's lot fields and receiving dialogs, R3, R5, R8, R10
  to R12, and #160's Receive half: Make a code for us and Type one
  instead, the line under a typed code, the supplier's lot, Expires' three
  choices, the message with Copy code and Open the lot, Receive stock's
  why and From, and Found in a count opening Count it in…: MC-325 and
  MC-326 added; MC-322, MC-3322 and MC-R73 rewritten.
- 2026-11-22: ADR-094's Lot codes in Settings, R1, R2 and D1: the Lot
  codes row in Numbering, its narrower characters, its own common formats
  and the room for codes within 20 characters: MC-2714 added; MC-2701 and
  MC-2709 rewritten.
- 2026-11-22: ADR-094's lot actions on screen, R5, R7, R9, R13 to R16 and
  R20: Start tracking lots, Move to another lot, Edit lot details with
  the mark, the marks and Details to add, a lot change on Movements and
  the export's To lot: MC-327 to MC-331 added; MC-203 and MC-310
  rewritten.
- 2026-11-22: ADR-094's lot's page and what each screen reads, R6, R9,
  R11, R20, R21 and D2 to D5, with #617 and #620: Through lot, the count
  above, cards on a phone and where it came from; a lot change and a
  cost carried in Cost and on Stock value; an expiry to add worded
  alike, with Ship's amber line; a receipt's From end: MC-332, MC-333,
  MC-805 and MC-910 added; MC-908 rewritten.
- 2026-11-22: ADR-094's follow-ups, S5 to S10: a lot's page lists the
  lots its stock moved on to, with all each holds; Trace a lot's results
  name the supplier's lot; the room line's amber for a year's or a
  series' that never starts again; Start tracking lots starting Expires
  on Not known yet; a receipt's partner after its reason where there is
  no From → to; "Cost set."; Numbering's words for lot codes: MC-327,
  MC-333, MC-805, MC-908, MC-909 and MC-2714 rewritten.
- 2026-11-22: ADR-094's Help, rules and words, R17, R18 and R23: Help in
  three languages for Start tracking lots, Move to another lot, Edit lot
  details, Expiry to add and Ship's amber line, a return of a sale shipped
  before tracking, a recall's Moved on to and a cost that follows a move; the
  glossary's lot words; and French's "en stock" for what was on hand: MC-327
  extended with Stock value after the start and its one way.
- 2026-11-23: ADR-094's lot change read as its action, U1: Lot tracking
  started, Moved to another lot and Back from before lot tracking on
  Movements and in its export, the place once, "put … into a lot" and
  "moved … to another lot", the filter's one option Lot changes, and a
  move's Activity log entry naming both lots: MC-327, MC-328 and MC-331
  rewritten.
- 2026-11-24: A packing slip's Shipped from, the site above the shelf the
  goods left, at its address or the registered one, #672: MC-R106 added.
- 2026-11-24: A sale's Returns tab says No returns yet when it has none,
  #675: MC-R108 added.
- 2026-11-24: Release's Pick components from and Plan a run's Made at, only
  active places that can hold stock, each as its path, #666: MC-R107 added.
- 2026-11-24: Lot updated keeps what Edit lot details changed, from and
  to, #687: MC-329 extended, MC-R109 added.
- 2026-11-24: ADR-094's amendment, a late cost follows each unit once,
  in proportion, a return bringing back its share, #678 and #677:
  MC-803 rewritten, MC-805 extended.
- 2026-11-24: ADR-094's amendment, a return with no shipped cost lands
  at its lot's average or waits and takes a cost on its own row, which
  rows take one the server's to say, #661: MC-806 added.
- 2026-11-24: ADR-094's amendment, Stock value read by the page, R6:
  the API revision raised to 7, since a tab opened before would take the
  first page for every pool: MC-3424's raise now 6 to 7, MC-802
  extended.
- 2026-11-24: ADR-094's amendment, Stock value by the page on the
  screen, R6: the find, the sort by Value, Show 50 more with its failed
  page, and Back to the row left: MC-807 added, MC-802 extended.
- 2026-11-24: ADR-094's amendment, settled at the stop, R6: Stock
  value's totals a read of their own, read for a find and after a cost
  is set, never for a next page or a sort, with "… of … match" beside
  the find box: MC-802 and MC-807 extended.
- 2026-11-24: ADR-094's amendment, a lot's former codes, R8 and R11: a
  corrected code kept with until when, who and why, and refused to any
  other lot of the item wherever a code is typed: MC-334 added.
- 2026-11-25: ADR-094's amendment, a lot's former codes read, R9 and
  R10: every lot search finds a lot by a former code, and a recall's
  rows split by the code on the boxes, the export saying "shipped as":
  MC-911 added.
- 2026-11-25: ADR-094's amendment, a lot's former codes on the screens,
  R9 and R11: "was …" beside a lot's title and under its code in the
  lists, Former codes on its page, "shipped as …" in Who received it;
  Edit lot details asking why a code changes; another lot's former code
  refused as it is typed, with Use …: MC-329, MC-334 and MC-911
  extended.
- 2026-11-25: ADR-094's amendment, the top bar's close matches, R19
  (#654, #618): what matches as typed alone when anything does, the
  close ones under Close matches only when nothing does, each saying its
  kind; a list cut at its edge says how many rows are below; a lot found
  by a former code says "was …": MC-1556 and MC-R77 rewritten, MC-911
  extended, MC-1576 added.
- 2026-11-25: ADR-094's amendment, an entry's changes one a line, R23
  (ADR-076 amended): two changes or more a line each on the audit log
  and in History, from seven the first five with Show all … changes:
  MC-2907 added.
- 2026-11-25: ADR-094's amendment, the seeds, R14: the demo gains
  B12-60CT, a lot whose code was corrected with a shipment before it, a
  return at its lot's average and a return that waits for a cost; the
  volume seed corrects the code of one lot in 40, its former code each:
  the demo's setup names B12-2609 and B12-2610 for MC-334 and MC-806, and
  MC-325's next made code now ends -4.
- 2026-11-25: The review's 74, a return from before lot tracking brings
  back its share of a cost given later, where the delivery's history
  went into the start lot: MC-803 extended.
- 2026-11-25: The review's 3 and 78, Edit lot details names a code made
  here 批次编码 in Chinese, as Receive does, a printed one 批号: MC-329
  extended.
- 2026-11-25: The review's 19, Trace a lot's hint says a code the lot had
  before finds it too, in three languages: MC-909 extended.
- 2026-11-25: The review's 61, Stock value's totals read once and after
  Set cost, a find asking its count alone: MC-802 extended.
- 2026-11-25: The review's 75 and 89, a code refused as another lot's,
  former or now, says "Type another code.", on the server and the
  screen, in three languages: MC-334 extended.
- 2026-11-25: The review's 76, a recall counts a return under the code
  its boxes left under: MC-911 extended.
- 2026-11-25: The review's 79, Stock value's totals that could not be
  read say so with Try again: MC-802 extended.
- 2026-11-25: The review's 86, a long former code in the top bar's
  search ends in an ellipsis at 320 px: MC-911 extended.
- 2026-11-30: #733, `org:invite` says how it connects and why it could
  not: MC-3102 extended, MC-R110 added.
- 2026-11-30: #739, the packing slip's signing block, each field once and
  each language on its own line: MC-2501 extended, MC-R111 added.
- 2026-11-30: #539, Cancel order asks first, in one sentence: MC-R112
  added.
- 2026-12-01: ADR-096, a new password's least length, 15, and an open
  tab's 12 to 14 characters refused in words: section 43, MC-4301 added.
- 2026-12-01: ADR-096, an obvious or leaked new password refused on the
  five routes that set one, nothing used up: MC-4302 added.
- 2026-12-01: ADR-096, the hint suggests several unrelated words, and a
  refused password is marked on its field on the four forms: MC-4301
  rewritten, MC-4303 and MC-R115 added.
- 2026-12-01: ADR-096's review, focus goes to a refused new password:
  MC-4303 extended.
- 2026-12-01: ADR-096's review, a refused new password's hint keeps its
  colour: MC-4303 changed.
- 2026-12-01: ADR-096's review, a leaked password that is not obvious,
  refused where the leak check is on: MC-4302 extended.
- 2026-12-01: ADR-096's review, Account's Help names a refused new
  password: MC-4303 extended.
- 2026-12-01: ADR-096's review, a name in Chinese compared in pinyin too:
  MC-4302 extended.
- 2026-12-01: #589, the item's names a card a row on a phone: MC-R113
  added.
- 2026-12-01: #241, a line's menu offers no Edit once anything is received,
  and the refusal gives the quantity and what to do: MC-1518 extended,
  MC-R114 added.
- 2026-12-01: #750, Plan a run holds the Recipe field's place from the
  moment an item is chosen: MC-R116 added.
- 2026-12-01: #648, a list's Show more, refused when the list changed
  under it, says to refresh it: MC-R117 added.
- 2026-12-02: #731, seed:volume refuses to replace another database's
  manifest unless told to, and keeps the one it replaces: MC-R118 added.
- 2026-12-02: ADR-097, picking never takes an expired lot, nor by hand,
  and a shortfall says how many have expired: MC-502, MC-504, MC-608 and
  MC-611 extended, MC-514 added.
- 2026-12-02: ADR-097, Ship takes from a whole site, each lot from its
  own shelf; the Activity log names the place shipped from, and the
  export's README a shipment's place: MC-610, MC-611 and MC-2502
  extended.
- 2026-12-02: ADR-097, the Ship dialog: Ship from lists the places that
  hold the order, the one that ships the most chosen already, each line
  filled with what can ship and why the rest cannot, an expired lot in
  Choose lots taking nothing, and Ship landing on the Shipments tab, each
  lot with its shelf; the demo's SO-DEMO-2 on two places of Main beside
  an expired batch: MC-615 added, MC-309, MC-611 and MC-R25 extended,
  the demo's figures for FOCUS-60CT.
- 2026-12-02: ADR-097 and #282, Release's Choose lots is the table Ship
  draws, an expired lot taking no quantity with the line under it saying
  why, and the shortfall said before release, for a run made where its
  components sit too: MC-502, MC-514 and MC-615 extended.
- 2026-12-02: ADR-097, the pick list on a sale's page and in Ship, its
  line saying when and which print, Ship following the latest print
  with a changed shelf named in amber, and the picking note on the
  order's form, its page and Ship: MC-616 and MC-617 added.
- 2026-12-02: ADR-097, S15a, a shipment's carrier and tracking number
  given or corrected after Ship by Edit shipment details on the Shipments
  tab, and Ship saying they can come later: MC-618 added.
- 2026-12-02: ADR-097, S16, Release's shortfall says how much there has
  expired, as Ship's does, where it named the expired lots: MC-502 and
  MC-514 changed.
- 2026-12-02: ADR-097, S17a, Ship filled from the print: a line the
  latest print covers is filled with what it lists, more that can ship
  since is said in a plain line before Ship, another quantity typed is
  said at its line, and Choose lots names each field with its shelf from
  a whole site: MC-616 extended.
- 2026-12-02: #549, History's side panel is named by its heading for a
  screen reader: MC-R120 added.
- 2026-12-02: #591, Uncategorised emptied on a type's tab names that
  type, and only All says every item has a category: MC-R119 added.
- 2026-12-02: #569, a search finding nothing with filters on names them,
  and Show all items clears the search with them: MC-R121 added.
- 2026-12-02: #545, one Undo for every message that offers it, the
  gallery's and Home's now with Items' colours and ring: MC-R122 added.
- 2026-12-02: ADR-097, R10, the demo's SO-DEMO-2 comes with its picking
  note and Print 1 of its pick list, and its older batch FOC-2510-01 with
  a cost, so Stock value does not list it as waiting for one: MC-615,
  MC-616 and MC-617 extended, and the demo's figures for SO-DEMO-2.
- 2026-12-02: ADR-097, R9, Help's Orders and Production guides in three
  languages say Ship from a whole site, why a quantity is less than
  ordered, an expired lot and what to do with it, the pick list and the
  picking note, and what Ship does when the paper and the shelf differ;
  Release's shortfall and the expired count. The glossary gains the pick
  list and the picking note. A site shipment's shelves on Movements and
  a lot's trace, and an RMA's Send back to for a site: MC-619 added,
  MC-611 and MC-2508 extended.
- 2026-12-02: #698, a confirmed order received or shipped in full is
  under Fulfilled, not Open, and a list the filters leave empty names
  them, with Show all orders: MC-1525 and MC-1527 changed, MC-R123 added.
- 2026-12-02: ADR-097, 2a, a customer's minimum shelf life: Days left
  needed on a lot on a partner's Edit and page, Ship and the pick list
  leaving out a lot with fewer, Ship from saying how many, and a lot with
  fewer chosen by hand or followed from a print said in amber: MC-620
  added.
- 2026-12-02: #696, a shipment made before its lot's code was corrected
  says "shipped as …" under the lot on the order's Shipments tab, as Who
  received it does: MC-911 extended.
- 2026-12-03: #331 and #442's first point, Record output fills a new
  batch's Expires with the earliest day of the lots it is made from and
  refuses a later day, none where those lots have one, and today or
  before, but for a lot already expired: MC-515 added. The demo's
  FOC-2609-01 and SLP-001 are dated by the rule, a year off: MC-1519
  changed.
- 2026-12-03: #747, a document in two languages prints a label in each
  language and its value once, every date YYYY-MM-DD, a colon only where
  the first language's phrase has one; a document in one language prints
  as before: MC-R124 added, MC-2512 extended.
- 2026-12-03: #783, Plan a run's Making lists the items with a promoted
  recipe first and the rest under No recipe yet, and Production names
  each run's item first, finds a run by it, heads the day it was made
  Created, at the end, and names the filters that leave it empty, with
  Show all runs: MC-516 added, MC-1557 extended.
- 2026-12-03: ADR-097, R14, an organization's choice that Ship needs a
  pick list, on its Stock tab, off by default: while on, Ship refuses a
  line the latest list from the place chosen does not cover, says so
  before Ship with Print pick list as its main button, and names such a
  line in amber: MC-621 added.
- 2026-12-03: ADR-097, R15, a shipment keeps the pick list it followed:
  its Shipments tab says who shipped it and "As Print 1" or "Differs
  from Print 1", a link to the list, with each difference and why in
  amber; Ship asks why where it may differ, needed while Ship needs a
  pick list, and a printed lot short on its shelf links to its
  movements: MC-622 added, MC-621 extended.
- 2026-12-03: ADR-097, R16 and S33a, the names signed on the list: Ship
  takes Picked by and Checked by where it follows a list, each empty
  with a button for one's own name, shown on the Shipments tab with who
  entered them and when, and corrected in Edit shipment details, the
  Activity log keeping both; Picked by is needed while Ship needs a pick
  list, and Checked by, another name, while the organization's second
  switch, "A second person checks each shipment", is on: MC-623 added,
  MC-621 extended.
- 2026-12-04: #792, Close filled after Release without a reload: MC-R126
  added.
- 2026-12-04: #785, a long tracking number or carrier on the packing
  slip wraps inside its block and stays on the paper: MC-R125 added.
- 2026-12-04: #788, Close says a run has no output recorded first and
  offers Record output…: MC-R127 added.
- 2026-12-04: #777, Release offers no Choose lots where the run is made,
  and the server refuses lots sent there: MC-R128 added.
- 2026-12-04: ADR-098, supplier returns raised, changed and cancelled on
  the server: section 44, MC-4401.
- 2026-12-04: ADR-098, Ship back and its undo on the server: MC-4402
  added.
- 2026-12-04: ADR-098, R4 and #693, stock back after a late cost brings
  back its share of it: MC-803 and MC-4402 extended.
- 2026-12-04: ADR-098, the supplier's answer and the credit expected on
  the server: MC-4403 added.
- 2026-12-04: ADR-098, where a supplier return is read, on the server:
  MC-4404 added; MC-3424's raise is now 7 to 8.
- 2026-12-04: ADR-098, the Supplier return PDF: MC-4405 added; MC-2512
  counts seven documents.
- 2026-12-04: ADR-098, the return's page, raising one from a purchase
  and with none, its four ways in, and an expired lot's "send it back to
  its supplier" again (R9): MC-4406 added; MC-4405 opened by Print; two
  Choose lots checks name the link again.
- 2026-12-04: ADR-098, the Ship back dialog, its amber lines, Move…, the
  undo and the shipment's details on the return's page: MC-4407 added;
  MC-4402 is the server's half.
- 2026-12-04: ADR-098, the supplier's answer on the return's page, its
  dialog, the closed page's credit and Remove the answer: MC-4408
  added; MC-4403 is the server's half.
- 2026-12-04: ADR-098, Returns in two tabs, To suppliers' list and a
  purchase's Returns tab: MC-4409 added; MC-1516, MC-1534 and MC-1535
  read the tabs and the empty state's words.
- 2026-12-04: ADR-098, #671 whole: Take a return's authorization, its
  amber line, its first line and its lot links; a sale's Returns tab in
  two groups under one count, with both actions; an authorization's
  page with its goods and Take a return…; the message after the last
  box; the Warehouse template: MC-4410 added; MC-R108 and MC-R55 read
  the new words.
- 2026-12-04: ADR-098, a supplier return read on the screens: Movements'
  row, Reason and find box, a lot's trace and its cost, the top bar's
  search, Recently opened and Numbering: MC-4411 added.
- 2026-12-05: ADR-098, the demo's supplier returns and PO-DEMO-18 to
  receive (#712): MC-4412 added, and the demo's preamble names them.
- 2026-12-05: ADR-098, Help's Returns, Orders and Inventory guides for
  sending goods back to a supplier, Learn more on To suppliers' empty
  state, and the three order permissions' words with Your access:
  MC-4413 added; MC-3208 and MC-3309 read the new words.
- 2026-12-05: ADR-098, an open return's amber line counts only what it
  could still lose to a sale, the goods set apart counting for it (S9a):
  MC-4407 walks a part set apart and an expired lot.
- 2026-12-05: #160, Receive's refusal of more than was ordered writes
  its quantities as the page does: MC-325 receives one too many.
- 2026-12-05: ADR-098, Ship back needs the supplier's return number, the
  organization's choice beside Ship needs a pick list, off by default
  (10a): MC-4414 added.
- 2026-12-05: ADR-098, R14: an order's figures with their units and
  Kept, shipped or received less returned (#706, #25), each line's
  Receive named for it (#706), and an authorization's lines by name
  (#296): MC-4415 added.
- 2026-12-05: ADR-098, R14: Home's two tiles of returns to suppliers,
  To ship back and Waiting for the supplier, hidden until shown, and the
  customers' tile named Returns from customers · Open (S11a, S12a,
  S13a): MC-4416 added; MC-1534, MC-1563 and Home's order of tiles read
  the new name.
- 2026-12-05: ADR-098, R6: a replacement received on the same purchase,
  Replacement to come on its items, a closed purchase reopened at the
  ship back, and Receive's refusal naming what was shipped back to be
  replaced: MC-4417 added.
- 2026-12-05: ADR-098, S15a: Help's Movements guide names Returned to
  supplier and Ship back undone beside Returned, and Trace a lot's says
  where stock sent back to a supplier is read: MC-4413 reads the new
  words.
- 2026-12-05: ADR-098, S19a: a line shipped back to be replaced and
  answered Credit or Nothing says in amber, in the answer's dialog and on
  the return's page, how many its purchase still expects, with a link to
  it, until Close short or the replacement: MC-4418 added.
- 2026-12-05: ADR-098, S19a: a line that asked for Credit or Nothing and
  is answered Replace says on the return's page that its purchase does
  not expect the replacement, and how to receive it: MC-4419 added.
- 2026-12-06: ADR-026, amended for #818 (R5, R12, D2a): partners listed
  by the name's sort key, a Chinese name by its pinyin, in Partners and
  the pickers; the Partners export's Customer and Supplier, by what each
  counts as: MC-1547 and MC-1558 extended.
- 2026-12-06: ADR-026, amended for #818 (R2, R3, R6 to R10): New order's
  field named Customer, Supplier or Customer or supplier by the direction,
  its customers or suppliers first, the quiet line, and the form saying
  what is missing with Raise as draft never greyed; Edit order's and
  Duplicate's lines in the order's word: section 45, MC-4501 to MC-4504
  added; MC-3904, MC-4215 and MC-R92 read the field's new name.
- 2026-12-06: #458's 30 (ADR-026, amended for #818, D4a): once raised, the
  order takes New order's place in the history however the form was
  opened, so Back never opens an empty form: MC-R129 added.
- 2026-12-06: ADR-026, amended for #818 (R7, R10): the return with no
  purchase puts its receipt's supplier, then the suppliers, first, and
  marks a missing supplier at its field, each field's words going once it
  changes: section 45 named for every place a partner is chosen, MC-4505
  added.
- 2026-12-06: ADR-026, amended for #818 (R7): Send a sample's Given to
  puts the customers first: MC-4506 added.
- 2026-12-06: ADR-026, amended for #818 (R7): Receive stock's From puts
  the customers first for goods Returned and the suppliers for any other
  Why, nobody before one is chosen: MC-4507 added.
- 2026-12-06: ADR-026, amended for #818 (R7): Plan a run's Contract
  manufacturer puts the suppliers first, under We make it ourselves:
  MC-4508 added; MC-3904 and MC-R83 read the suppliers and Other
  partners where they read the partners.
- 2026-12-06: ADR-026, amended for #818 (R4, R11, R12): Add a partner and
  Edit tick a partner's marks under They are, Edit saying why a label
  shows while its tick is off; a partner's page and Partners show the
  labels Customer and Supplier; Partners narrows to the customers or the
  suppliers, kept in the address, and its export follows: MC-4509 to
  MC-4511 added; MC-1547 names the two filters and New order's field.
- 2026-12-06: #307's 2 (ADR-026, amended for #818, D3a): Edit empties a
  partner's code, tax ID or notes, where an emptied one kept its old
  value: MC-R130 added.
- 2026-12-06: ADR-026, amended for #818 (its interaction table): Add a
  partner opens the new partner's page, Back returning to Partners, where
  the list stayed: MC-4509 walks it.
- 2026-12-06: ADR-026, amended for #818 (S3a): History names an export of
  Partners by its search and its filters after Only, Only Customers, Only
  Retired, where it read Detail customer: MC-1558 extended.
- 2026-12-06: ADR-026, amended for #818 (S6a): Edit a line's notice on a
  confirmed sale says "agreed with the customer", where it said the
  supplier: MC-R131 added.
- 2026-12-06: ADR-026, amended for #818 (R13): the demo gains Granville
  Island Apothecary and Fraser Valley Labels ticked a customer and a
  supplier with no order, and Okanagan Capsule Works known by its planned
  run alone; MC-4510 no longer says Precision Encapsulation Ltd. has a
  run, which it never had, and MC-4510 and MC-4511 name the new partners.
- 2026-12-06: ADR-026, amended for #818 (R13, review point 5): the demo
  gains Kitsilano Wellness Studio (a confirmed sample), Davie Village
  Pharmacy (a sale confirmed and then cancelled), Abbotsford Contract
  Packaging (a cancelled run) and Burnaby Herbal Exchange (a confirmed
  sale and a confirmed purchase), so each turn of the rule is seen in a
  partner of its own; MC-1525 names SO-DEMO-15 beside SO-DEMO-4, MC-4510
  and MC-4511 name the four, and the production search's "90ct" no longer
  counts the CALM-90CT runs as three, which OKANAGAN-WO-1 had already made
  untrue.
- 2026-12-07: ADR-026, amended for #818 (R3, R14): Help's Orders,
  Partners, Inventory, Production and Returns guides, in three languages,
  say what New order's field is called by its direction, the first group
  and Other partners, the quiet line, and that a mark refuses nothing;
  MC-326 says whom From lists first.
- 2026-12-08: ADR-054, amended for #837: in 中文 a Location reads
  存放地点 and a Site 场所, the screens and Help alike: MC-1426 added;
  MC-301, MC-1418 and MC-R73 quote the new words.
- 2026-12-08: ADR-090, amended for #170 (R6): on touch a table's row, a
  picker's option, a menu's entry, a field, a select and a switch are at
  least 44 px, in the theme, the partner picker's own line gone, and a
  quick filter 44 px wide: MC-1542 extended.
- 2026-12-08: ADR-090, amended for #564 and #567 (R5): a form dialog
  keeps its buttons at its foot at every height, fills a phone's screen
  by the theme's CSS with a Close before its title, and a confirmation
  stays a card; Invite's own Close and its stacked phone buttons go, and
  Name items in …? is a card on a phone: MC-1577 added, MC-1425
  reworded.
- 2026-12-08: ADR-090, amended for #700 and #545 (R3): a message with a
  button at the foot stays until the button is used or it is closed, a
  plain one goes after 4 seconds, an export's refusal among them, each
  held while the pointer or focus is on it; every message sits above a
  pinned bar and a full dialog's buttons, the page making room at its
  foot: MC-1578 added.
- 2026-12-08: ADR-090, amended for #543 and #486 (R4): Your account's
  Language says it saves as soon as you choose, then "Language saved." in
  the language chosen; Save and Save details say what they saved beside
  their button, brought into view, each announced; Help's Your account
  says the language saves on choice: MC-1579 added.
- 2026-12-08: ADR-090, amended for #160 (R8): a dialog's words write a
  quantity as the page does, Release, Move, Close short, the two Link a
  return dialogs, Authorize a return, Credit and four more among them,
  the field alone keeping its four places; Move and Move to another lot
  name the place by its path, and in 中文 join it with "，": MC-R132
  added.
- 2026-12-08: ADR-090, amended for #160 and #798 (R8): Ship's refusal of
  more than was ordered and Release's shortage in a place's lots write
  their quantities as the page does: MC-R132 walks both.
- 2026-12-08: ADR-090's review (S6a), a menu's entry and a picker's
  option keep 48 px on a phone, 44 on a tablet: MC-1542 extended.
- 2026-12-08: ADR-090's review (S5a), Undo's message gains every
  message's × and one length, 10 seconds, on Home, in Items and in the
  gallery: MC-1578 extended, Home's welcome check reworded.
- 2026-12-08: ADR-090's review (S4a), four more refusals write their
  quantities as the page does: Ship's two shortages at a place, a
  return past what shipped and a run's close short: MC-R132 extended.
- 2026-12-08: ADR-090's review (finding 14), an RMA's two refusals of a
  return past what it has left write it as the page does: MC-R132
  extended.
- 2026-12-08: ADR-090's review (S4a), four more refusals found by the
  guard's scan write their quantities as the page does: MC-R132
  extended.
- 2026-12-08: ADR-090's review (finding 1), Language first on Your
  account, above the name its grey Save submits: MC-1579 extended.
- 2026-12-08: ADR-090's review (finding 9), messages shown at once stack
  in the provider's one place: MC-1578 extended.
- 2026-12-08: ADR-090's review (finding 15), Change password says what
  it changed beside its button: MC-1579 extended.
- 2026-12-08: ADR-090's review (finding 21), a dialog that saves holds
  its ×, Escape and a click outside while the save is on its way:
  MC-1577 extended.
- 2026-12-08: ADR-090's second review (finding 1), Dismiss on Home's
  welcome puts focus on Undo, and Undo's × or its time sends it to the
  greeting: MC-3207 reworded.
- 2026-12-08: ADR-090's second review (finding 2), an item's Variants
  table's small Active switch is any switch's size on touch, its thumb
  on its track: MC-1542 extended.
- 2026-12-08: ADR-090's second review (finding 4), Invite's Cancel is
  held while any of its saves is on its way, Resend instead's among
  them: MC-1577 extended.
- 2026-12-08: ADR-090's second review (finding 5), Save's refusal on
  Your account shows just above the name, under Language: MC-1579
  extended.
- 2026-12-09: ADR-099, goods with another party: one read of places for
  every picker, the two Location filters' With others, Locations' With
  others, and a site of our own: section 46, MC-4601 to MC-4603.
- 2026-12-09: ADR-099's reads: Home's Lent and borrowed, and Movements'
  words for a lent record's moves: section 46, MC-4604 and MC-4605.
- 2026-12-09: ADR-099, a lent record in the top bar's search, Recently
  opened and Movements' For: MC-4606 added; MC-4604 is now Home's tile
  Lent and borrowed · Lent; MC-3424's raise is now 8 to 9.
- 2026-12-09: ADR-099, borrowed records in the top bar's search,
  Recently opened and Home's tile Lent and borrowed · Borrowed: MC-4607
  added.
- 2026-12-09: ADR-099, Goods on loan, a lent record's paper: MC-4608
  added; MC-2512 counts eight documents.
- 2026-12-09: ADR-099, Lent and borrowed's list and Home's late lines:
  MC-4609 and MC-4610 added; MC-4606 and MC-4607 now offer Show all.
- 2026-12-09: ADR-099, Lend, a lent record's page and Hand over:
  MC-4611 to MC-4613 added; MC-4608 now opens the paper by Print.
- 2026-12-09: ADR-099, Take back, Close, Move the day and the undos:
  MC-4614 to MC-4617 added.
- 2026-12-09: ADR-099, Record borrowed goods, a borrowed record's page,
  Give back and Lost or damaged here: MC-4618 to MC-4620 added.
- 2026-12-09: ADR-099, lent goods where stock reads them: Stock, the Lot
  view, Where it stands, a lot's page, Reorder, Start tracking lots,
  Movements, Numbering and retiring a partner: MC-4621 to MC-4627
  added.
- 2026-12-09: ADR-099, Lend… from a lot's page, the lot asked for
  proposed first at Hand over (S18a): MC-4628 added.
- 2026-12-09: ADR-099, a borrowed record's corrections, Edit…, Move
  the day…, Cancel record… and the two undos (S19a): MC-4629 to MC-4631
  added; MC-4620 now finds More with the corrections in it.
- 2026-12-09: ADR-099's seeds: the demo's seven lent records and three
  borrowed ones, in the header and named by MC-4601, MC-4604, MC-4606,
  MC-4607 and MC-4610.
- 2026-12-10: ADR-099, Help for Lent and borrowed and its lines in
  Inventory's guide, the glossary's words and the rules file for the
  records: MC-4632 added. MC-4610 moved to its place after MC-4609, and
  MC-4623 names the demo item to give a reorder point, since no lent item
  has one.
- 2026-12-10: ADR-099, Raise and hand over now, one save (Q4b, R14):
  MC-4633 added.
- 2026-12-10: ADR-099, a partner's page listing its lent and borrowed
  records, and Lent and borrowed kept to one partner by See all (R14;
  S22a): MC-4634 and MC-4635 added.
- 2026-12-10: ADR-099, Borrowed goods, a borrowed record's paper, and
  Home's Help for the two tiles of Lent and borrowed (R14): MC-4636 and
  MC-4637 added.
- 2026-12-10: ADR-099, a place's name a link to Movements at it on
  Inventory, an item's page, a lot's page and Locations (R14; #853), and
  Edit location's refusal naming the place chosen for Inside (R14;
  #855): MC-4638 and MC-4639 added.
- 2026-12-10: ADR-099, the value lent, at cost, on a lent record and as
  Lent's total, for whoever may see costs (R14; E9): MC-4640 added.
- 2026-12-10: ADR-099, a lent or borrowed record turned late told in the
  bell, by ADR-085's hourly check (R14): MC-4641 added.
- 2026-12-10: ADR-099, Take from lists what holds the goods, and the
  place Lend… was opened from asked for (S27a, S30a): MC-4613 reworded,
  MC-4642 added.
- 2026-12-10: ADR-099, a lent record's History keeps a step undone, and
  the Activity log's quantities as the page writes them (S29a; K8,
  K22): MC-4643 added.
- 2026-12-10: ADR-099, Take from's three kinds of row, Lend's item list
  saying what is on hand, and the sentence under Take from's and Ship
  from's lists (S32a, S33a, S34a): MC-4613 reworded, MC-4644 and
  MC-4645 added.
- 2026-12-10: ADR-099, Ship back to a supplier neither lists nor
  proposes goods lent, and counts what is on hand to send without them
  (review 1): MC-4646 added.
- 2026-12-10: ADR-099, Edit keeps a lent or borrowed line by its id, and
  refuses to remove one a step undone names (review 2): MC-4647 added.
- 2026-12-10: ADR-099, a loans refusal at a row names that row by its
  ids, never by a code in its words (review 11): MC-4648 added.
- 2026-12-10: ADR-099, Hand over's proposal stops at what confirmed
  sales leave free, and says why the rest is short (K31, S39a): MC-4649
  added.
- 2026-12-10: ADR-099, a holder's place named by its holder in
  Movements, its export and the refusals (review 57): MC-4650 added.
- 2026-12-10: ADR-099, stock held for a confirmed sale said before Hand
  over's button, which stays off, with Edit the record beside Cancel
  (K31's dialog half): MC-4649 changed. Lend says how many confirmed
  orders hold (review 43's 15): MC-4651 added.
- 2026-12-10: ADR-099, the holder's picker says who can raise a record
  where the partners are refused (review 36): MC-4652 added.
- 2026-12-10: ADR-099, Hand over names the site that holds the rest,
  and says an item has none at the place chosen (review 38, K30):
  MC-4653 added.
- 2026-12-10: ADR-099, a place's link named by the words it shows, and
  described "Movements at …" (review 31, K28): MC-4638 changed.
- 2026-12-10: ADR-099, a partner's page lists a record still To hand
  over, and its cards are at most 480 px wide (review 22, K19): MC-4634
  changed.
- 2026-12-10: ADR-099, an expired lot chosen by hand has one amber line
  (review 28, K25): MC-4644 changed.
- 2026-12-10: ADR-099, a record's items as cards on a phone (review
  35): MC-4654 added.
- 2026-12-10: ADR-099, a record's link 44 px tall and its card's labels
  16 px on touch (review 40): MC-4655 added.
- 2026-12-10: ADR-099, a record's number kept whole in the lists and in
  Undo hand-over (review 5, K3): MC-4656 added.
- 2026-12-10: ADR-099, the late chip beside the status in a record's
  header (review 6, K4): MC-4657 added.
- 2026-12-10: ADR-099, a holder's place's Movements link named by its
  holder (review 7, K5): MC-4658 added.
- 2026-12-10: ADR-099, Raise and hand over now's short shelf says to
  lend less (review 9, K7): MC-4659 added.
- 2026-12-10: ADR-099, Edit location says #855's refusal at Inside
  (review 12, K10): MC-4639 changed.
- 2026-12-10: ADR-099, an item list opened upward stops above its
  field's label (review 27, K24): MC-4660 added.
- 2026-12-10: ADR-099, a heading in Take from and the Location filters
  is never an option (review 29, K26): MC-4661 added.
- 2026-12-10: ADR-099, a place by hand only opens every Take field empty
  (review 30, K27): MC-4644 changed.
- 2026-12-10: ADR-099, a place asked for that is by hand only says so
  (review 33): the place asked for's check changed.
- 2026-12-10: ADR-099, a lent row says which record to take it back on,
  a link (review 37): Stock's lent rows' checks changed.
- 2026-12-10: ADR-099, a closed borrowed record's refusal says to undo
  its last step (review 61): MC-4662 added.
- 2026-12-10: ADR-099, Take back's Damaged proposes a place in the
  goods' own warehouse (review 43's 11): MC-4663 added.
- 2026-12-10: ADR-099, Choose the lots by hand fills in "24", not
  "24.0000" (review 43's 26): MC-4664 added.
- 2026-12-10: ADR-099, Lend's Free now asks by the code, never "0" past
  100 codes (review 54): MC-4665 added.
- 2026-12-11: ADR-099, holds never make a place By hand only, a place
  short of what holds leave says its own shortfall, and an expired lot
  asked for goes past the holds (second review 1 to 3): MC-4666 added.
- 2026-12-11: ADR-099, an Edit that changes nothing writes no History
  line (cloud review 1): MC-4667 added.
- 2026-12-11: ADR-099, Choose the lots by hand says how many of each
  line are chosen, Hand over off until each adds up, and Raise and hand
  over now's refusals name no record (second review 4): MC-4668 added.
- 2026-12-11: ADR-099, a line History names keeps its item on both sides,
  Edit showing it read-only with Remove off (second review 5, cloud
  review 3): MC-4669 added.
- 2026-12-11: ADR-099, held orders are named only to a reader who may
  open orders, others reading "confirmed orders" (second review 19,
  S55a): MC-4649 changed.
- 2026-12-11: ADR-099, a holder's place named by whom it stands for in
  Stock's places, the Lot view and its export, a lot's trace and Start
  tracking lots (second review 6 and 27): MC-4650 changed.
- 2026-12-11: ADR-099, a held order's link opens in a new tab (second
  review 7): MC-4649 changed.
- 2026-12-11: ADR-099, each choice under a list's heading is read with it
  (second review 9): MC-4661 changed.
- 2026-12-11: ADR-099, a lent row's "Take it back on {number} first" in
  every check that names it (second review 12): MC-4621 and MC-4632
  changed.
- 2026-12-11: ADR-099, a lent record's phone cards are named and say the
  lot asked for (second review 18): MC-4654 changed.
- 2026-12-11: ADR-099, a lent row holds one link to its record (second
  review 22): MC-4621 changed.
- 2026-12-11: ADR-099, a recall names our own people where they handed
  goods out (second review 26): MC-4670 added.
- 2026-12-11: ADR-099, lent Edit refuses a line the record no longer has
  (S61a): MC-4671 added.
- 2026-12-11: ADR-099, a borrowed Edit that changes nothing writes no
  History line (S62a): MC-4667 changed.
- 2026-12-12: ADR-053, the bucket's rules read by command (#869): MC-1305
  added.
- 2026-12-14: ADR-099, Take from leaves the focus in Received by where a
  name is being typed (#900): MC-R133 added.
- 2026-12-14: ADR-096, a reset or a change refuses the current password,
  and Change password offers the reset link from the start (#904): MC-R134
  added.
- 2026-12-15: ADR-099 amended, consignment out: section 47 and MC-4701
  added, Numbering's series for consignment records.
- 2026-12-15: ADR-099 amended, Goods on consignment, a consignment
  record's paper and the store's statement: MC-4702 added.
- 2026-12-15: ADR-099 amended, On consignment's tab with each tab's
  count, Consign…, a consignment record's page and the lookup's row:
  MC-4703 to MC-4705 added.
- 2026-12-15: ADR-099 amended, Home's Lent and borrowed · On
  consignment, hidden until shown, and its late line: MC-4706 added.
- 2026-12-15: ADR-099 amended, the Report sold dialog, its amber lines
  and whom to ask: MC-4707 added.
- 2026-12-15: ADR-099 amended, the not-usable line's part on
  consignment, on Stock, Where it stands, its export and Reorder:
  MC-4708 added.
- 2026-12-15: ADR-099 amended, Movements, the stock card and the stock
  export word a hand-over to a store on consignment, and a reported
  sale's shipment names its record: MC-4709 added.
- 2026-12-15: ADR-099 amended, a pile at a store reads on consignment
  on its record, beside a loan's: MC-4710 added.
- 2026-12-15: ADR-099 amended, a sale a store reported names its
  consignment record: MC-4711 added.
- 2026-12-15: ADR-099 amended, Close on a consignment record says goods
  the store pays for are reported sold: MC-4712 added.
- 2026-12-15: ADR-099 amended, a lot's trace at a store then sold to
  it, and our own people counted apart from partners (#881): MC-4713
  added.
- 2026-12-15: ADR-099 amended, a partner's page lists Consigned to
  them, and retiring a store names its consignment records apart:
  MC-4714 added.
- 2026-12-15: ADR-099 amended, Locations' With others and a holder's
  place's refusals say a consignment record makes and moves such a
  place too: MC-4601 changed, MC-4715 added.
- 2026-12-15: ADR-099 amended, the Activity log names a consignment
  record's rows by its kind, and the export's README its reported
  sales: MC-4716 added.
- 2026-12-15: ADR-099 amended, Recently opened and Movements' chip name
  a consignment record by its kind: MC-4717 added.
- 2026-12-15: ADR-099 amended, Help's line on goods held for a sale no
  longer says to choose another lot (#878): MC-4718 added.
- 2026-12-15: ADR-099 amended, the demo's goods on consignment (R12): the
  header's new paragraph, and MC-4703, MC-4704 and MC-4707 name the demo's
  records, CSG-000001 to CSG-000004.
- 2026-12-15: ADR-099 amended, a reported sale's void cancels the sale
  (CS12a): MC-4719 added.
- 2026-12-15: ADR-099 amended, the cancel's row above the void's (CS15a):
  MC-4719 says where it stands and that it names the shipment.
- 2026-12-16: ADR-099 amended, the void dialog's warning for a reported sale
  (CS14a) and Help's consignment section (R12, R13): MC-4720 and MC-4721
  added.
- 2026-12-16: ADR-099 amended, a return after a reported sale back with the
  store while its record is open (CE6, CE13): MC-4722 added.
- 2026-12-16: ADR-099 amended, the amber line for a report number recorded
  on another record of the store names that record (CS25a): MC-4723
  added.
- 2026-12-16: ADR-099 amended, Report sold on a loan a partner holds,
  under More, without the day (CQ6a): MC-4724 added.
- 2026-12-16: ADR-099 amended, a consignment record past its next
  report's day told in the bell, one notice for each record (R15):
  MC-4725 added, and MC-4641's line in Roles names it.
- 2026-12-16: ADR-099 amended, a record's Movements lists its reported
  sales' moves, their voids and the returns back to the store (CS28a):
  MC-4726 added.
- 2026-12-16: ADR-099 amended, a hand-over of a lot under the store's
  minimum days left kept in History and on the paper (CS29a): MC-4727
  added.
- 2026-12-16: ADR-099 amended, Report sold on a record whose day has
  passed asks for the next report's day (CS31a): MC-4728 added.
- 2026-12-16: ADR-099 amended, a reported sale's shipment has no
  carrier, tracking number or packing slip (CS30a): MC-4729 added.
- 2026-12-16: ADR-099 amended, Hand over's count says how many too many
  or too few (CS32a): MC-4730 added.
- 2026-12-16: ADR-099 amended, a lot's flag only while the holder still
  has some, and the late chip in a record's day no longer inside a
  paragraph as a div (#873's 28): MC-4731 added.
- 2026-12-16: ADR-099 amended, a shipment's card says why it offers no
  Void while an invoice stands (CS34a): MC-4732 added.
- 2026-12-16: ADR-099 amended, an Edit of a reported sale's Reference
  changes the report's number too (review 8): MC-4723 changed.
- 2026-12-16: ADR-099 amended, Report sold's Activity log row keeps the
  store's report number (CS37b): MC-4716 changed.
- 2026-12-16: ADR-099 amended, Help and the glossary no longer say a
  loan is never sold (review 11): MC-4724 changed.
- 2026-12-16: ADR-099 amended, Help's Inventory, Home and Returns guides
  name goods on consignment (review 12): MC-4721 changed.
- 2026-12-16: ADR-099 amended, Help in 中文 says 显示为 and 算作 where it
  said 读作 (review 13): MC-4721 changed.
- 2026-12-16: ADR-099 amended, Void on a closed reported sale says only
  that the sale is cancelled, never that the order reopens (review 5):
  MC-4720 changed.
- 2026-12-16: ADR-099 amended, Movements' chip names a consignment
  record by its kind over days that list only its reported sales (review
  6): MC-4726 changed.
- 2026-12-16: ADR-099 amended, a reported sale with a return no longer
  says to raise a new sale for replacements (review 7): MC-4722 changed.
- 2026-12-17: ADR-099 amended, Edit on a reported sale says under
  Reference that the number changes on the record too (review 8):
  MC-4723 changed.
- 2026-12-17: ADR-099 amended, History's day moved at a report links its
  sale only for a reader who may view orders (review 9): MC-4707
  changed.
- 2026-12-17: ADR-099 amended, a record's page links All movements of
  its number, as an order's page does, and Help's Movements guide says
  so (review 14): MC-4726 changed.
- 2026-12-17: ADR-099 amended, Move the day on a consignment record
  names the next report's day throughout, Move the report day… (review
  17): MC-4704 and MC-4706 changed.
- 2026-12-17: ADR-099 amended, a reported sale shipped whole reads Sold
  at the store, or Sold by the holder, never All shipped, and offers to
  close in those words (review 18): MC-4711 changed.
- 2026-12-17: ADR-099 amended, a sale a loan's holder bought reads Sold
  by the holder, nothing sent, and Report sold's refusal on a loan names
  the holder (review 19): MC-4724 changed.
- 2026-12-17: ADR-099 amended, a consignment record's value, a sale
  still to invoice and Edit's saved message each checked (review 23):
  MC-4703 and MC-4704 changed.
- 2026-12-17: ADR-099 amended, Report sold's lots chosen by hand say by
  how many they are too many or too few, as Hand over's do (review 29):
  MC-4730 changed.
- 2026-12-17: ADR-099 amended, Void on a reported sale says the report
  is undone on its record and no goods move, with a wrong report's
  causes under Why (review 46): MC-4720 changed.
- 2026-12-17: ADR-099 amended, Void on a reported sale says the report
  is undone on its record and no goods move, with a wrong report's
  causes under Why (review 46): MC-4720 changed.
- 2026-12-17: ADR-099 amended, Hand over names each lot left out for the
  store's minimum, marks it by hand at once, and says to check with the
  store before handing one over (review 48): MC-4704 changed.
- 2026-12-17: ADR-099 amended, Consign…'s Held by tells a reader who may
  not see partners that no store can be chosen, never Our own people
  (review 49): MC-4652 changed.
- 2026-12-17: ADR-099 amended, the quick filter for goods out reads With
  a store now on On consignment and Out now on Lent (review 50): MC-4703
  changed.
- 2026-12-17: ADR-099 amended, Report sold says where its prices come
  from, or that a store with no price list has each price typed (review
  51): MC-4707 changed.
- 2026-12-17: ADR-099 amended, a report number already recorded on the
  same record says to check that it is not the same report typed twice
  (review 52): MC-4707 and MC-4723 changed.
- 2026-12-17: ADR-099 amended, Report sold's day and Sales reported's
  column read Sales up to, with the day it covers said under the field
  (review 53): MC-4704 and MC-4707 changed.
- 2026-12-17: ADR-099 amended, Home's late chip in 中文 puts the count
  first, a record's number stays whole in the void's warning, Report
  sold's moved-day hint comes into view, and a cancelled reported sale
  shows nothing still to ship (review 54): MC-4706, MC-4707, MC-4719 and
  MC-4720 changed.
- 2026-12-17: ADR-099 amended, a consignment record's page, Hand over,
  Cancel and Edit take their words from the record's kind, never 借出 in
  中文 nor lend in English (the board's part ⑨): MC-4704 changed.
- 2026-12-17: ADR-099 amended, the server's refusals on a consignment
  record take their words from its kind, never 借出 in 中文 (the board's
  part ⑨): MC-4704 changed.
- 2026-12-17: ADR-099 amended, in French a consignment record's refusals
  name « Mettre en consignation… » and « Déplacer la date du relevé… »,
  never a loan's actions (second review 2-2): MC-4704 changed.
- 2026-12-17: ADR-099 amended, Report sold's same-number line names this
  record's own sale however many of the store's other records came
  before (second review 2-3): MC-4723 changed.
- 2026-12-17: ADR-099 amended, Report sold's same-number lines name a
  record by its number alone, this one as 本单, since a loan reports
  sales too (second review 2-4): MC-4723 changed.
- 2026-12-17: ADR-099 amended, Report sold says its prices come from the
  price list that applies to the store, its own or the organization's
  default, or that none applies (second review 2-8): MC-4707 changed.
- 2026-12-17: ADR-099 amended, Report sold on a loan says the holder's
  report, at its field, its hint and its refusals, and the Activity log
  names the number Report no. for either kind (second review 2-9):
  MC-4716 and MC-4724 changed.
- 2026-12-17: ADR-099 amended, Movements' find box says a consignment
  record is On consignment, never Lent (second review 2-14): MC-4717
  changed.
- 2026-12-17: ADR-099 amended, outside a record's own screens a record
  is named by its number alone, never 借出单 in 中文 nor "lent on" in
  English, and a record that does not exist is No such record (second
  review 2-15): MC-4621, MC-4625, MC-4710 and MC-4713 changed.
- 2026-12-17: ADR-099 amended, in French Hand over on a consignment
  record says no lot can be proposed for « ce bon », never « ce prêt »
  (second review 2-16): MC-4704 changed.
- 2026-12-17: ADR-099 amended, a lent record that does not exist, of
  either kind, reads "This record doesn't exist" on its page and its
  PDF's refusal page, whose way back names the record's kind only once
  it is known (CS47a): MC-4608 and MC-4612 changed.
- 2026-12-17: ADR-099 amended, Move the report day's title keeps the
  record's number whole, which French broke at its hyphen at 390 px
  (CS46a's pictures): MC-4704 changed.
- 2026-12-21: ADR-101, Numbering's series for count sheets: section 48 and
  MC-4801 added.
- 2026-12-21: ADR-101, Inventory's Count sheets tab and New count sheet…:
  MC-4804 and MC-4805 added.
- 2026-12-21: ADR-101, a count sheet's page, Counting: MC-4806 to MC-4808
  added.
- 2026-12-22: ADR-101, a count sheet's review, Submit, record and Cancel:
  MC-4809 to MC-4813 added; MC-4807 and MC-4808 say who sees the wait for
  review, and that lines were sent back.
- 2026-12-22: ADR-101, the demo's three count sheets: MC-4814 added;
  MC-4801 and MC-4804 say where the demo's sheets change what shows.
- 2026-12-22: ADR-101, Help's Count a place, the Audit log's rows and
  the full export's README: MC-4815 to MC-4817 added; MC-4805 says a
  retired place inside refuses the place.
- 2026-12-22: ADR-101, a second person submits a count sheet where the
  organization chose so: MC-4818 added.
- 2026-12-22: ADR-101, a line's first count kept and a tolerance past which
  it is counted again: MC-4819 added.
- 2026-12-22: ADR-101, why each line differs, chosen at review: MC-4820
  added, and MC-4814's CNT-CAP is Damaged.
- 2026-12-22: ADR-101, a line added for stock found while counting: MC-4821
  added.
- 2026-12-22: ADR-101, Count this place… on Stock: MC-4822 added, and
  MC-310's place row has a menu for whoever may correct counts.
- 2026-12-22: ADR-101, a count sheet as a PDF, to count on and as the record:
  MC-4823 added.
- 2026-12-22: ADR-062 amended, several images chosen at once are sent
  one after another and tried again while the API is away (#917):
  MC-R135 added.
- 2026-12-22: ADR-101, a count refused while Finish counting's confirm is
  open: MC-4807 changed.
- 2026-12-22: ADR-101, who can start a count sheet said with sheets listed
  too, and whom to ask to review one: MC-4804 and MC-4807 changed.
- 2026-12-23: #948, a removed image sent when the page ends or before an
  add or a move, and Not added rows closed: MC-R136 added.
