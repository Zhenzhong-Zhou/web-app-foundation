---
status: accepted
date: 2026-09-10
areas: [orders, partners]
---

# ADR-026 — Customers and suppliers are one table

## Context

Orders need a counterparty. The obvious modelling question is
whether a customer and a supplier are two kinds of thing or one thing seen from
two directions, and it has to be answered before `orders.partner_id` exists —
a foreign key is not something to re-point later.

The question is not hypothetical. Large systems disagree: Odoo uses one
`res.partner` for customers, suppliers, employees, and companies; NetSuite and
SAP keep customer and vendor masters apart. Both are defensible, and the reason
for the split is specific enough to say whether it applies here.

## Decision — one `partners` table, and direction lives on the order

```text
partners  id, organization_id, name, code, tax_id, notes, is_active
          unique (organization_id, code) where code is not null
```

They share almost everything that makes a row: a name, addresses, contact
people, a tax id, notes, an active flag. What differs is what they *connect*
to — purchase orders and lead times, or sales orders and credit limits. That is
relationships and a few nullable columns, not a second table. The same argument
ADR-023 made for `products.type`.

## The forcing case is that one company is often both

You buy packaging from
a firm and sell them finished goods; a supplier accepting a return is a
customer for that transaction. Two tables make that two rows, two addresses to
keep in step, and no way to see the whole relationship — and merging them
afterwards means reconciling records that already have orders pointing at each.

## No `is_customer` / `is_supplier` flags

They go stale, because nobody unsets
them, and a stale flag is worse than no flag — it is a filter that quietly
excludes the right answer. What a partner is follows from what has been traded
with them, which is a join over `orders`. If a label is wanted for filtering it
is a label, enforced by nothing.

## Decision — the split, if it comes, is accounting's and not the partner's

Receivables and payables are where customers and suppliers genuinely stop
resembling each other: different aging, different reconciliation, different
statutory reporting. That is the reason NetSuite and SAP separate them, and it
is a real reason.

It does not apply yet, because this system moves goods rather than money. When
invoicing arrives the answer is separate accounting tables keyed by
`partner_id`, not a fork of `partners` — a company can owe you and be owed by
you at once, and one identity with two ledgers describes that better than two
identities do.

## Decision — one table now because the migration runs the right way

Splitting later is `INSERT INTO suppliers SELECT … FROM partners WHERE …`:
mechanical, reversible, and nothing that references a partner has to change if
the ids are kept. Merging later is not — it means choosing between two names,
two addresses, and two histories for rows that are already referenced.

Under uncertainty, prefer the shape whose migration is the cheap direction.

## Consequence

A partner list shows customers and suppliers together, and a
name search returns suppliers when someone wanted customers. Filtering by kind
is a join against orders rather than a column, which is slower to write and
slower to run. That friction is the price, and it is paid on a screen rather
than in the schema.

Permissions do not fork either. An operation where different teams manage
customers and suppliers wants different permission scopes — `partners.view`
against a filter — and the role system already expresses that without a second
table.

## Rejected: separate `customers` and `suppliers` tables

Cleaner to describe
and wrong the first time a company is both. Every field they share would be
duplicated, every "who do we trade with" screen would be a union, and the
correction is the expensive migration rather than the cheap one.

## Deferred, and recorded as open decisions

Payment terms, lead times, and
credit limits, because each arrives with the module that reads it and a
nullable column added later costs nothing. Addresses, which are their own shape
and are also wanted by locations (ADR-024). Contact people, which are a second
table and not needed until someone has more than one.

## Amendment (December 2026) — a customer's and a supplier's mark, and one rule wherever a partner is chosen (#818)

New order asks for a "Partner" whichever way the goods go, and lists
every partner in one run by name: a packaging supplier sits beside a
pharmacy, and nothing says whom to choose (#818; met again as #607
and #581, as #458's 29, 31 and 43, and as #669's 15, the reviews
rating it major for a buyer). The other four forms that choose a partner list the same
run.

This amendment keeps what this ADR decided, one table and the direction
on the order, and changes one section of it, *No `is_customer` /
`is_supplier` flags*: a partner gains two marks, Customer and Supplier,
which put it first in the lists and refuse nothing. A partner also
counts as a customer or a supplier from its orders, as that section
said, so a mark nobody set loses nobody. The five forms follow one
rule, New order names its field by the direction, and its form says
what is missing instead of greying its button.

Planned on 6 December 2026 on `fix-818-customer-or-supplier`, from
`main` at 8152e62. The design was drawn three times on the canvas: the
row "Orders v11" (4 December, proposed), "Orders v15" (the groups
worked out from orders alone, confirmed and replaced the same day) and
"Orders v16", which this amendment builds. The maintainer confirmed the
requirements before drafting.

### Requirements, as confirmed

Confirmed by the maintainer on 6 December 2026, with the assumptions,
what is not included and the answers below. Each names its step in the
brief, and the as-built marks each met, changed or deferred.

| R | What | Done when | Step |
| --- | --- | --- | --- |
| R1 | This amendment, as the branch's first commit, with the handoff's tidy; then two lines of the orders rules file that review 60 of ADR-098 left wrong: the value that left needs `costs.view` too | The amendment with its requirements, its check and its decisions; `scripts/verify.sh --docs` passes | 1 |
| R2 | New order's field reads Customer when selling, Supplier when buying, and Customer or supplier while no direction is chosen, in three languages by the glossary's words | A browser test switches the direction and reads each name | 10, 13 |
| R3 | The same words wherever New order speaks of it: Reorder's banner, the leave warning, Edit order's and Duplicate's lines, the Orders guide and the glossary. The lists that mix both directions keep Partner: Orders' column, the exports, the lookup | A test for each message by direction; `client/src/help/guides.test.ts` passes | 10, 17 |
| R4 | Two marks on a partner, Customer and Supplier: ticked in Add a partner and in Edit, both, one or neither; shown as labels on the partner's page and in the Partners list; in a partner's History when one changes | Server tests save, read and audit them; client tests for the two dialogs and the labels | 5, 12 |
| R5 | What counts: a customer is a partner marked Customer, or with a sale that is confirmed or fulfilled now, a sample included; a supplier is one marked Supplier, or with a purchase that is confirmed or fulfilled now, or named by a run not cancelled as its contract manufacturer. One rule, in one place on the server, read by the pickers, the labels, the list's filter and the export. The part worked out from orders or runs reaches only a reader who may see them | A server test for each case, a draft alone, a cancelled order, another organization's orders and a reader without `orders.view` among them | 6 |
| R6 | The picker: the likely group first under its heading, Customers or Suppliers, by name; everyone else folded into a last row, "Other partners" with its count, opened by a tap or by Enter and said to a screen reader with its name, its count and that it is collapsed; typing searches both groups, the closest first in each; one run with no heading when the first group is empty; a retired partner not listed, as before | Unit tests for each form of the list; browser tests, the keyboard among them | 9, 13 |
| R7 | The five places follow the rule: New order (Customers selling, Suppliers buying); a supplier return with no purchase (the receipt's supplier, then Suppliers); Send a sample's Given to (Customers); Receive stock's From (Customers when Why is Returned, Suppliers for any other reason); Plan a run's Contract manufacturer ("We make it ourselves", then Suppliers) | A browser test for each place | 10, 11, 13 |
| R8 | Changing the direction after choosing keeps the partner and renames the field; nothing is cleared and no dialog opens | A browser test | 10, 13 |
| R9 | A quiet line under the field when the partner chosen is not in the first group, saying it would be a first sale or purchase, and what the partner has been the other way; it stops nobody | Unit tests for each wording; a browser test | 9, 10, 13 |
| R10 | New order checks itself: Raise as draft stays enabled; pressed, each missing field says under it what it needs, in the reader's language, focus on the first, nothing saved; a field's message goes when the field is filled. Through one shared hook, which is Receive stock's own check moved out, used by Receive stock, New order and the return with no purchase; the picker can be marked refused | The hook's unit tests; Receive stock's tests unchanged; a browser test with nothing filled | 8, 10, 11, 13 |
| R11 | Edit says why a label shows while its tick is off: "Counts as a customer already: a confirmed sale names them.", and the same for a supplier | A client test | 12 |
| R12 | The Partners list gains a column of labels and a filter, Customers or Suppliers; its export gains two columns and follows the filter, as ADR-057 asks | Server tests for the filter and the file; a client test | 6, 12 |
| R13 | Seeds: `seed:demo` marks some partners and leaves others known by their orders alone, one with only a draft; `seed:volume` marks a share of its partners; `GET /partners` joins the timed reads, at small and at large, with a budget | The seeds run in CI; the timed step's figures in the as-built | 14, 15, 16 |
| R14 | Docs: the Orders and Partners guides in three languages; the glossary; the orders and partners rules files and each manual check in its step's commit | `scripts/check-docs.mjs` and the guides' test pass | 5 to 12, 17 |
| R15 | The riders in *Decision — what rides along* | Each closed, or its part said, in the pull request | 5, 6, 7, 10, 12, 17 |
| R16 | The canvas row "订单 第十六版 · Orders v16"; each row of the interaction table a browser test | The boards drawn; each row's test passes | 2, 13 |
| R17 | The reviews, the as-built and the pull request, closing #818 | The pull request open, its `Closes` lines checked against its commits and this amendment | 19, 20 |

- **Assumptions:**
  - A1: an amendment, with no number of its own; the branch's working
    files in `tmp/fix-818-customer-or-supplier/`.
  - A2: two migrations, each adding or dropping without touching a row:
    0100 for the two marks, 0101 for the old index (#822). The API
    gains fields and one filter and loses nothing, so its revision
    stays 8.
  - A3: "confirmed" means an order whose status is confirmed or
    fulfilled now; one cancelled since stops counting.
  - A4: a sample counts as a sale.
  - A5: no index is promised for the rule's read; the timed step
    decides, and ADR-051's Watch gains its line.
  - A6: the pull request closes #818; it is part of #607 and #581,
    whose other halves stay, and of #310, whose other dialogs stay.
- **Not included:**
  - N1: hiding or refusing anyone: every partner can still be chosen in
    every place.
  - N2: who sells an item (#836), and the Chinese word for a Location
    (#837), the next pull request.
  - N3: the currency's default, the order form on a phone and Confirm's
    message, which stay with #458, #607 and #608.
  - N4: the summary at a long form's top, and the other dialogs of
    #310.
  - N5: paging the partners directory; a person told from a company; a
    partner's page saying what it has bought and sold (#300).
- **The answers:** P3a (by name inside a group), Q5a (the whole form,
  one shared hook), Q6a (#836 filed), Q7a (the quiet line), Q8a
  (Customer or supplier), Q10a (marks with orders), Q11a (the others
  folded), Q12a (all five places), Q13a (#837 after this branch), E1a
  (adding a customer from inside New order is an issue of its own), and
  D1a to D5a, the riders. P1a, P2a and P4a, given for "Orders v15",
  were replaced by Q10a to Q12a.

### Checked before drafting

On 6 December 2026, from `scripts/adr-check.mjs 026`: the areas
`orders`, `partners`, `supplier-returns`, `stock`, `production-orders`
and `ui`, 172 open issues, and the issues 818, 607, 581, 458, 669, 310,
822 and 836, each `when-touched` issue in them searched for every file
and field this branch touches and read where it named one, 113 in all;
with them, the Deferred lines of the 43 ADRs of those areas, ADR-051's
watch list and Open decisions.

- **Fired, and taken here:**
  - #818 itself. Its "Needs", a design drawn first, is the canvas row
    "Orders v16". Its text asked for the groups from orders alone and
    the most recent first; *Considered and not done* says why neither.
  - The same finding in #607 (the partner list, the greyed button),
    #581 (its partner half), #458's 29, 31 and 43, and #669's 15.
  - #822: its trigger has fired, revision 8 being live, so the old
    index is dropped (D1a).
  - #764: its trigger is a change to the design language's "Refusals at
    their field", which the shared hook makes (D5a).
  - #310's plan of 4 November, in part: the shared hook is Receive
    stock's check moved out, and each dialog moves to it when it is
    next changed. Receive stock, New order and the return with no
    purchase use it here.
  - #307's 34: partners sorted by the name as stored, a Chinese name
    after every Latin one, where Items sort by pinyin (D2a); its 2 and
    the rest of its 29, Edit's fields that cannot be emptied and a name
    sent as nothing (D3a).
  - #458's 30: Back after raising an order opens the empty form again
    (D4a).
- **Not fired, and left:**
  - "A preferred supplier per item" (ADR-085 and ADR-093, Deferred; Open
    decisions, "Catalogue attributes deferred with their modules" and
    "Purchase pack versus stock unit"): #836 holds it.
  - "The pickers' whole catalogue" (ADR-056, Deferred): the partner
    pickers read the whole directory too, and the timed step says
    whether its trigger, a first read over its budget, has fired.
  - ADR-026's own Deferred lines, payment terms, lead times, credit
    limits and contact people; ADR-098's return window on a partner;
    ADR-092's market limiting a picker.
  - The `fix-now` issues of these areas, #608, #161 and #782 among
    them: the Fix-ups'.
  - #791, #541, #170, #426's 4 and #631's lot link in the return with
    no purchase: this branch passes by their files and changes none of
    what they name. #282's partner DTO pair is `/simplify`'s to meet,
    since both gain the marks.
- **Found while checking:**
  - The partner picker cannot be marked refused: a missing supplier
    shows its words under the field, and the field itself is not marked
    (R10).
  - #541's comment says Receive stock still shows the browser's own
    bubble though it checks itself; the step that moves its check out
    looks first.
  - The board "Orders v11" drew the browser's bubble on New order. The
    code greys Raise as draft until a partner and one whole line are
    there, and says nothing of why.

### Decision — two marks, which put a partner first and refuse nothing (Q10a)

`partners.is_customer` and `partners.is_supplier`, each false until
ticked. The section this replaces feared a stale flag, "a filter that
quietly excludes the right answer". These exclude nothing: no list
leaves a partner out for a mark, no route reads one to refuse, and a
partner with neither is chosen as easily as today, one row lower. The
section's own last sentence allowed it: "If a label is wanted for
filtering it is a label, enforced by nothing."

The marks are wanted because orders alone say too little, too late. A
customer added today has no order, so a list worked out from orders
puts it among the suppliers until its first sale is confirmed: the row
"Orders v15" drew exactly that, and it read wrong. Xero works that way,
a contact counting as a customer only once it is invoiced, and its
users ask for a tick; Odoo keeps both, a rank set when a contact is
made from its sales or purchase screens and raised by each invoice.

Both are ticks on Add a partner and on Edit, under "They are": "A
customer: we sell to them." and "A supplier: we buy from them, or they
make goods for us." One firm is often both, which is why this ADR keeps
one table, so both may be ticked.

### Decision — what counts is a mark, an order or a run: one rule, on the server (R5)

A partner counts as a customer when it is marked, or when a sale with
it is confirmed or fulfilled now. It counts as a supplier when it is
marked, when a purchase is confirmed or fulfilled now, or when a run
that is not cancelled names it as its contract manufacturer. A draft
counts for nothing, and an order cancelled since stops counting, so an
order raised to the wrong partner by mistake leaves no trace once it is
cancelled.

The rule is written once, in the partners module, and every reader
asks it: the list the pickers read, the labels, the Partners list's
filter and the export. Each partner is sent with its two marks,
`isCustomer` and `isSupplier`, and with `countsAsCustomer` and
`countsAsSupplier`. The part of the last two that comes from orders is
sent only to a reader who holds `orders.view`, and the part from runs
only to one who may see runs: to anyone else they are the marks alone,
so a list of partners tells nothing about orders its reader may not
see.

A partner that counts from its orders and is not marked shows its label
all the same, and Edit says why under the ticks: "Counts as a customer
already: a confirmed sale names them." Unticking removes the mark and
not what the orders say.

Nothing is stored beyond the two marks. Should the read run past its
budget at 15,000 partners, the answer is the two worked-out answers
kept on the partner and written with the order, as ADR-095 keeps its
counts; that is Deferred, with ADR-051's Watch line as its trigger.

### Decision — the picker lists the likely first and folds the rest (Q11a, P3a, D2a)

The first group has a heading, Customers or Suppliers, and its partners
by name. Everyone else is behind one last row, "Other partners (5)",
which a tap or Enter opens in place, the rest then listed by name under
that heading. Typing searches every partner as before, each group under
its heading and the closest match first inside it, so a partner in the
folded group is one word away. When nobody is in the first group, a new
organization's case, the list is one run with no heading, as today.

"By name" is by the name's pinyin for a Chinese name and without
accents for the others, the sort key Items already use (ADR-056's
amendment): sorted as stored, a Chinese name came after every Latin one
(#307's 34).

The folded row is an option of the list, so the arrow keys reach it. A
screen reader hears each group's name, and for the row its name, its
count and that it is collapsed, as the W3C's pattern for a list of
grouped options asks.

### Decision — one rule in the five places (Q12a)

The five forms draw one shared picker, which gains one setting: whom to
put first.

| Where | The field | First | Then |
| --- | --- | --- | --- |
| New order, selling | Customer | Customers | Other partners |
| New order, buying | Supplier | Suppliers | Other partners |
| New order, no direction yet | Customer or supplier | one run, no groups | — |
| Return to supplier, no purchase order | Supplier | the receipt's supplier, then Suppliers | Other partners |
| Send a sample | Given to | Customers | Other partners |
| Receive stock, Not on an order | From | Customers when Why is Returned; Suppliers for any other reason | Other partners |
| Plan a run | Contract manufacturer | "We make it ourselves", then Suppliers | Other partners |

Receive stock's From follows its Why because goods that come back were
sent by a customer. A contract manufacturer is a supplier here, as Odoo
treats a subcontractor as a vendor; a third mark waits for its trigger
(*Deferred*).

The Partners list, Orders' Partner column, the exports and the lookup
show partners of both kinds together and keep the word Partner. The
Partners list gains the labels as a column and a filter by Customers or
Suppliers, which its export follows (ADR-057).

### Decision — New order names its field by the direction, and says a first (Q8a, Q7a)

Customer when selling, Supplier when buying, and "Customer or supplier"
while no direction is chosen, so the form never says Partner. The words
are the glossary's: Client and Fournisseur, 客户 and 供应商. Reorder's
banner, the leave warning and Edit order's and Duplicate's lines say
the same word; Edit order said "the supplier" of a sale too.

Changing the direction keeps the partner chosen and renames the field.
One firm can be both, so nothing is cleared.

When the partner chosen is not in the first group, one grey line under
the field says so and stops nobody: "Not one of your suppliers yet.
This would be a first purchase from them.", and, where the partner
counts the other way, "A customer, not one of your suppliers yet. This
would be a first purchase from them." A purchase raised to a customer
saved until now with no word (#458's 29).

### Decision — the form checks itself, through one shared hook (Q5a, D5a)

Raise as draft stays enabled and New order is `noValidate`. Pressed
with something missing, each field says under it what it needs,
"Choose Selling or Buying.", "Choose a customer.", "Choose a
supplier.", "Choose a customer or supplier.", "Add an item and its
quantity.", focus goes to the first, and nothing is saved. A field's
message goes when that field is filled, and the others stay; nothing is
checked while a person types. While it saves, the button reads
"Raising…" and cannot be pressed again.

The hook is Receive stock's own check, moved into one shared hook, as
the plan of #310 has it, with no change to what Receive stock does. New order and
the return with no purchase use it; every other dialog moves when it is
next changed, and a long form's summary at its top stays #310's.

The design language's "Refusals at their field" gains what #764 asked
it to settle: a field's refusal goes once that field is changed, and a
form's main button is not greyed for a missing field, only while it
saves.

### Decision — what rides along

- **#822 (D1a):** `order_lines_open_idx` is dropped by a migration of
  its own, 0101, nothing reading it since revision 8;
  `npm run perf:plans` shows holds and Coming on
  `order_lines_still_due_idx`.
- **#307's 34 (D2a):** partners listed by the sort key Items use.
- **#307's 2 and 29 (D3a, may drop):** Edit can empty a code, a tax ID
  or notes; a name sent as nothing is refused in words, a 400, where it
  reached the column and failed.
- **#458's 30 (D4a, may drop):** after Raise as draft the order takes
  the form's place in the history, whichever way the form was opened,
  so Back does not open an empty form.
- **#764 (D5a):** the two lines of the design language above.
- **The orders rules file:** the value that left stock and the credit
  expected less that cost need `costs.view` as well as
  `orders.view_prices`; the file said `orders.view_prices` alone.

A rider marked "may drop" is left whole when the branch has not reached
its review step by its last planned day, 9 December (the plan's guard
rail of 2 December).

### Interaction table

Its wireflow is the canvas row "订单 第十六版 · Orders v16", two
boards: the marks, the two lists and the small cases; then each of the
five places today and as built, the other screens the marks change and
the table. A green note beside the row holds what was added at
confirmation. Each screen's five states follow the States section of
`docs/design-language.md`; the boards draw only what differs: the
picker's list in its three forms (two groups, the rest opened, one
run), and the refused save.

| Where | You do | What happens | You land | Back |
| --- | --- | --- | --- | --- |
| New order | Choose Selling | The field reads Customer; its list holds Customers, then the row "Other partners" with its count | The same form | Buying switches it |
| New order, no direction chosen | Open the field | It reads Customer or supplier; one run by name, no heading | The same form | — |
| New order | Choose a partner of the first group | The field shows the name and code, with no line under it | The form, focus on the field | Clear the field |
| New order | Open "Other partners" by a tap or Enter, and choose one | The rest are listed by name; once chosen, the quiet line says it would be a first | The form | Choose another |
| New order | Type "cas" | Both groups are searched, each under its heading, the closest first; "Loading…" while it waits, "No matching partners" for none | The list open | Delete the typing |
| New order | Change the direction after choosing | The partner stays, the field is renamed, the line is worked out again | The same form | Change it back |
| New order | Press Raise as draft with nothing filled | Each missing field says what it needs; nothing is saved | Focus on Direction | — |
| New order | Fill one of the missing fields | Its message goes; the others stay | The same form | — |
| New order | Raise the draft, then Back | The order opens; Back goes where New order was opened from, not to an empty form | The page before New order | — |
| Return to supplier, no purchase order | Open Supplier | The receipt's supplier first, then Suppliers, then "Other partners"; a missing supplier is said and the field marked | The same dialog | Cancel |
| Send a sample | Open Given to | Customers first | The same dialog | Cancel |
| Receive stock, Not on an order | Choose Returned, then open From | Customers first; with any other reason, Suppliers first | The same dialog | Cancel |
| Plan a run | Open Contract manufacturer | "We make it ourselves", then Suppliers, then "Other partners" | The same dialog | Cancel |
| Partners, Add a partner | Tick A customer, then Add partner | The partner is added with its label, and is among New order's Customers at once | The partner's page | — |
| A partner's page, Edit | Open it for a partner that counts from its orders and is not ticked | The line under the ticks says it counts already, and why | Edit | Cancel |
| Partners | Choose the Customers filter, then Export | The list narrows; the file holds the same rows, with the two columns | The list | Clear the filter |

### Considered and not done

- **The groups from orders alone,** with no mark, as #818 asked and
  "Orders v15" drew. A new customer sat among the suppliers until its
  first confirmed sale, and the headings had to say "Not sold to yet".
- **Two tables, or a kind that hides the others.** A firm that is both
  becomes two records, which this ADR set out to avoid, and a first
  sale to a supplier would need the record changed first.
- **Most recent first inside a group,** as #818's text said. A list
  people scan for a name keeps each name in one place; typing finds the
  rest.
- **The second group always listed.** With the marks the first group is
  the answer nearly every time; the rest are one tap or one word away.
- **A third mark for contract manufacturers.** A run names few of them,
  and the Suppliers group holds them today.
- **A hook written new.** Receive stock already had the check; a second
  one would be the copy #310 exists to remove.
- **The mark set by the app** when an order is confirmed. The rule
  already counts the order; a mark the app sets is one nobody chose,
  and it would outlive a cancelled order.

### Deferred — each with what brings it in

- **Adding a customer from inside New order** (E1a), a name nobody has
  offering "Add … as a customer". Trigger: its issue, filed with this
  branch; the first person who leaves a half-filled order to add one.
- **The worked-out answers kept on the partner,** written with the
  order. Trigger: ADR-051's Watch line for `GET /partners`.
- **A third mark, Contract manufacturer.** Trigger: Plan a run's
  Suppliers group longer than a person scans.
- **Marks for many partners at once,** and in the import's file.
  Trigger: #552.
- **A partner's page saying what it has bought and sold.** Trigger:
  #300.
- **A person told from a company.** Trigger: the first rule on an order
  or a document that depends on it.

### Consequences

- **Migrations 0100 and 0101:** two columns on `partners`, false by
  default, with no backfill; then `order_lines_open_idx` dropped.
  `npm run migrate:all`, and each volume database migrated as
  `server/perf/README.md` says. The counts' rule reads neither, so
  `CODE_FACTS_VERSION` stays.
- **API:** four fields on a partner, the marks on its create and
  update, a `kind` filter on the list and the export; `npm run api`;
  the revision stays 8.
- **Rules files:** `docs/rules/partners.md` for the marks and what
  counts, `docs/rules/orders.md` for New order's field, its refusals
  and the quiet line, each in its step's commit.
- **Performance:** `GET /partners` with no search becomes a timed read
  at small and at large, with a plan probe for the rule's read; the
  large volume database is seeded afresh before it.
- **Built in this order,** each step one commit or more: this amendment
  with the handoff, then the rules lines; the canvas rows; dependencies;
  an inventory of the picker's uses and of Receive stock's check; the
  marks, in the table and the API; the rule, the list's read, its
  filter and the export; the old index dropped; the shared hook; the
  picker; New order; the four other places; the partners' screens; the
  browser tests; the seeds; the large database seeded afresh, by hand;
  the timed step; the guides, the glossary and the design language;
  dependencies again; the reviews, with the `buy` and `home` journeys;
  the as-built; after the merge, `/triage`, and then #837.
