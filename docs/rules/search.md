# Search

What the app allows, refuses and works out when a person searches: the
top bar's Search everything, the Search box on a list, and the pickers
that find an item or a partner in a form, as the code does it today. All
of them match one way, on the server, so a record the top bar finds, its
list finds too. Each rule links the ADR that decided it, the test that
proves it, the Help section where a person meets it, and the manual check
that walks it by hand. Why a rule is so is in its ADR, above all
[ADR-056](../adr/0056-search.md) and its amendments; the Products and
Partners rules files each state their own list's search in one rule and
leave how it matches to this file. How this file is kept is in the
[README](README.md).

## How every search matches

- **A search finds what is typed anywhere in the text, capitals aside.**
  "2609" finds BF-2609 and FOC-2609-01; "po-100" finds PO-1001.
  [ADR-056](../adr/0056-search.md#decision--matching) ·
  [test](../../server/test/lookup.e2e-spec.ts) "groups what it finds by kind, the exact match first" ·
  [test](../../server/test/list-search.e2e-spec.ts) "finds orders by part of their reference or their partner, in any script" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds a product by part of a SKU or a name, case and accents ignored" ·
  MC-1556 · MC-1557
- **A name matches with its accents, capitals and punctuation set aside; a
  code only with its capitals set aside.** "saint laurent" finds Pharmacie
  Saint-Laurent and "eleuthero" finds Éleuthéro. A code, that is an order's
  or a document's number, a reference, a SKU, a lot's code or its
  supplier's lot, or a partner's code or tax ID, is matched as typed apart
  from capitals, so "FOC2609" does not find FOC-2609-01.
  [ADR-056](../adr/0056-search.md#decision--matching) ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "ignores accents and punctuation in a name" ·
  [test](../../server/test/stock.e2e-spec.ts) "finds names without accents, Chinese by pinyin, and % as itself" ·
  [test](../../server/test/list-search.e2e-spec.ts) "finds orders by part of their reference or their partner, in any script" ·
  partly tested ·
  MC-3902
- **A product's and a variant's name are found in every language they
  have, whatever language the reader uses.** A reader in Chinese who types
  the French name finds the product, as a reader in English does.
  [ADR-056](../adr/0056-search.md#decision--matching) ·
  [ADR-054](../adr/0054-languages.md#decision--a-products-name-and-description-may-be-kept-in-other-languages-which-are-required-is-the-organizations-setting) ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds a product by its name in another language, shown in the reader’s" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds an item by SKU, name, another language, pinyin or one character" ·
  [Help](../../client/src/help/guides/en/items.md#items) ·
  MC-3901
- **A Chinese name is found by its characters, one being enough, and by
  its pinyin, in full or by its initials, its tone marks and spaces set
  aside.** "鱼", "yuyou", "yúyóu", "shenhaiyuyou" and "shyy" all find
  深海鱼油. The server
  writes a name's pinyin whenever the name is saved: a product's, a
  variant's, a translation's or a partner's. A character with two readings
  takes the reading of the word it is in, and a wrong one is a search that
  misses, not an error. A name with no Chinese has no pinyin.
  [ADR-056](../adr/0056-search.md#decision--pinyin-written-when-a-name-is-saved) ·
  [test](../../server/src/common/pinyin.spec.ts) "writes the full pinyin and the initials, without tones or spaces" ·
  [test](../../server/src/common/pinyin.spec.ts) "reads a character by the word it is in" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds a Chinese name by characters, pinyin, initials or one character" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds a Chinese name by its pinyin, its initials or one character" ·
  [test](../../server/test/list-search.e2e-spec.ts) "finds orders by part of their reference or their partner, in any script" ·
  [test](../../server/src/common/search.spec.ts) "folds pinyin’s tone marks, keeping ü out as the stored pinyin does" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds pinyin typed with tone marks, and a SKU or pinyin typed full width" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/partners.md#partners) ·
  MC-3901 · MC-3902
- **Spaces around a search are dropped and a run of spaces inside reads
  as one; % and _ match themselves,** never anything else. Letters,
  digits, punctuation and spaces typed full width (全角) read as their
  usual forms: "ＦＯＣ" finds FOC-2609-01.
  [ADR-056](../adr/0056-search.md#decision--matching) ·
  [test](../../server/src/common/search.spec.ts) "reads full-width letters, digits, punctuation and spaces as their usual forms" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds pinyin typed with tone marks, and a SKU or pinyin typed full width" ·
  [test](../../server/src/common/search.spec.ts) "trims, reads inner spaces as one, and builds the patterns" ·
  [test](../../server/src/common/search.spec.ts) "escapes LIKE wildcards, so % and _ match themselves" ·
  [test](../../server/test/stock.e2e-spec.ts) "searches the SKU, the product name and the lot code" ·
  [test](../../server/test/stock.e2e-spec.ts) "finds names without accents, Chinese by pinyin, and % as itself"
- **A search of punctuation alone finds no name,** only a code that holds
  it: "--" finds no partner by name.
  [ADR-056](../adr/0056-search.md#decision--matching) ·
  [test](../../server/src/common/search.spec.ts) "knows a query of punctuation alone has nothing to match a name with" ·
  partly tested

## What each kind of record is found by

- **An item: any part of its SKU, of its product's or its variant's name
  in any language, or of their pinyin.** Items finds an item through any of
  its variants, discontinued ones only when asked for them; Inventory
  finds a row by its item or by a lot's code or supplier's lot. The top
  bar finds discontinued items too.
  [ADR-056](../adr/0056-search.md#decision--what-is-searched-by-what) ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds a product by part of a SKU or a name, case and accents ignored" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds a discontinued product when asked to include them, as the top bar does" ·
  [test](../../server/test/lookup.e2e-spec.ts) "finds an item by SKU or name, and a Chinese partner by pinyin" ·
  [test](../../server/test/stock.e2e-spec.ts) "searches the SKU, the product name and the lot code" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/items.md#items) ·
  MC-3901 · MC-308
- **A partner: any part of its name or its pinyin, its code or its tax
  ID.** Retired partners are found too.
  [ADR-056](../adr/0056-search.md#decision--what-is-searched-by-what) ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds a partner by part of its name, its code or its tax ID" ·
  [test](../../server/test/lookup.e2e-spec.ts) "finds an item by SKU or name, and a Chinese partner by pinyin" ·
  [Help](../../client/src/help/guides/en/partners.md#partners) ·
  MC-3902 · MC-1547
- **An order: its number, the partner's reference, or its partner's
  name,** the name matched as a partner's is.
  [ADR-056](../adr/0056-search.md#decision--what-is-searched-by-what) ·
  [ADR-071, amended](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-october-2026--orders-get-numbers-of-their-own) ·
  [test](../../server/test/orders.e2e-spec.ts) "numbers each order as it is created, a series per direction (ADR-071)" ·
  [test](../../server/test/list-search.e2e-spec.ts) "finds orders by part of their reference or their partner, in any script" ·
  [test](../../server/test/lookup.e2e-spec.ts) "finds its own records through each join, none of a twin organization's" ·
  [test](../../server/test/lookup.e2e-spec.ts) "finds an order by its number when no partner matches, exactly or by a typo" ·
  MC-1557 · MC-2503
- **An invoice, a credit note or a return: its number in the top bar; on
  its own list, its number or its partner's name.** A draft invoice has no
  number until it is issued, so the top bar does not find it, and Invoices
  finds it by its partner.
  [ADR-056](../adr/0056-search.md#decision--what-is-searched-by-what) ·
  [test](../../server/test/numbering.e2e-spec.ts) "puts the kind a query’s prefix names first in the lookup" ·
  [test](../../server/test/credit-notes.e2e-spec.ts) "lists credit notes, by number, partner and credit date (ADR-057)" ·
  partly tested ·
  MC-1557
- **A production run: its reference,** in the top bar and on Production;
  on Production, also by what it makes, its item's code or any of its
  names, as an item is found everywhere. The top bar does not find a run
  by its item.
  [ADR-056](../adr/0056-search.md#decision--what-is-searched-by-what) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "names each run’s item, and finds a run by its item’s code or name as well as by its reference" ·
  partly tested ·
  MC-1557 · MC-516
- **A lot: any part of its own code, of its supplier's lot or of a
  code it had before its code was corrected,** the supplier's own lot
  kept beside a code made here, in the top bar, Movements' find box,
  Trace a lot, on Inventory's two views and in Stock value's find; the
  top bar and Trace a lot rank an exact match, then the start of either
  code, before the rest, a former code typed whole after the lot whose
  code it is today and before the start of any code. Each lot found
  names its supplier's lot, or that a code made here has none yet, in
  the top bar and in Trace a lot's results, so one found by it says
  why; and the former code it was found by, where its code today does
  not match. A typo's close match reads the code today alone.
  [ADR-056](../adr/0056-search.md#decision--what-is-searched-by-what) ·
  [ADR-056, amended](../adr/0056-search.md#amendment-november-2026--a-lot-found-by-its-suppliers-lot-adr-094) ·
  [ADR-056, amended again](../adr/0056-search.md#amendment-november-2026--the-top-bars-close-matches-only-when-nothing-matches-and-a-lots-former-code-adr-094s-amendment-654-665) ·
  [test](../../server/test/lookup.e2e-spec.ts) "finds a lot by a former code, whole or in part, saying which, after a lot whose code it is today (R10)" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "lists every former code on the lot’s page, newest first, with until when, who and why, and finds the lot by any of them (R9, R10)" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "finds a code and a lot by a former code at the place chosen alone, each pile saying the latest (ADR-094 amended, R9, R10)" ·
  [test](../../server/test/costs.e2e-spec.ts) "finds a pool by its lot’s former code, the pool saying the latest, and counts it (R9, R10)" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "offers a lot whose whole former code is typed alone, though another lot’s code starts with it" ·
  [test](../../client/e2e/lots-at-receipt.spec.ts) "Stock, the Lot view, the top bar, Movements’ find box, Trace a lot; type a former code: the lot, saying “was” (R9, R10)" ·
  [test](../../client/e2e/costs.spec.ts) "Stock value, Find an item or a lot, type: the pools that match and how many, a lot found by its former code saying “was”; the total as it was; the find in the address; Clear the search" ·
  [Help](../../client/src/help/guides/en/lots.md#trace-a-lot-trace) ·
  [test](../../server/test/lookup.e2e-spec.ts) "groups what it finds by kind, the exact match first" ·
  [test](../../server/test/lookup.e2e-spec.ts) "finds a lot by its supplier’s lot as by its code, exactly either putting lots first, with its expiry and its marks (ADR-094, R6)" ·
  [test](../../server/test/stock.e2e-spec.ts) "searches the SKU, the product name and the lot code" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "finds a code by any part of a lot’s supplier’s lot, capitals aside, at the place chosen alone (ADR-094, R6)" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "lists a lot by any part of its supplier’s lot, beside the lots its own code finds (ADR-094, R6)" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "finds a lot by any part of its code or its supplier’s lot, the start of either first (ADR-094, R6)" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "names each match’s supplier’s lot, or that a code made here has none yet, and asks for either code" ·
  [Help](../../client/src/help/guides/en/lots.md#trace-a-lot-trace) ·
  MC-1556 · MC-308 · MC-909 · MC-911
- **Locations, people and settings are not in the top bar's search.**
  Each is found from its own page, and People has a box of its own.
  [ADR-056](../adr/0056-search.md#decision--what-is-searched-by-what) ·
  no test

## Searching everything from the top bar

- **Search everything, in the top bar of every page, finds records of
  every kind and opens one.** It does not search the page's text, which the
  browser's Find does. The kinds come in a fixed order, Orders, Invoices,
  Credit notes, Lots, Items, Partners, Production runs, Returns, Supplier
  returns, Lent records and Borrowed records, at most five of each, under
  each kind's name.
  [ADR-056](../adr/0056-search.md#decision--order-of-results) ·
  [test](../../server/test/lookup.e2e-spec.ts) "groups what it finds by kind, the exact match first" ·
  [test](../../server/test/lookup.e2e-spec.ts) "brings five of each kind that matches more, in each kind's order" ·
  [test](../../client/src/search/lookup-box.test.tsx) "asks after two characters, and shows results by kind" ·
  MC-1556
- **A page opened before a deploy leaves out a kind of record it does not
  know,** in its results and in Recently opened, rather than fail; Home's
  Recently opened does the same, and Movements gives a document of such
  a kind as its number, with no link. So a kind added later needs no new
  API revision for these three places; a lent record's did, since pages
  already open ran the code from before.
  [ADR-081](../adr/0081-old-tabs-after-a-deploy.md#decision--when-the-revision-rises) ·
  [test](../../client/src/search/lookup-box.test.tsx) "leaves out a group of a kind this build does not know, and a recently opened record of one" ·
  [test](../../client/src/home/recent-card.test.tsx) "leaves out a record of a kind this build does not know" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says the number of a document of a kind this tab does not know, with no link" ·
  MC-4606
- **It asks for at least two characters, or one Chinese character,**
  spaces around them aside. One letter, digit or punctuation mark alone,
  Chinese punctuation included, says "Type at least two characters, or
  one Chinese character." and asks nothing; the server refuses the same,
  and a search over 100 characters.
  [ADR-056, amended](../adr/0056-search.md#decision--the-lookups-ranking-and-one-minimum-everywhere) ·
  [test](../../server/test/lookup.e2e-spec.ts) "asks for at least two characters, or one Chinese character, after trimming" ·
  [test](../../server/test/lookup.e2e-spec.ts) "finds an item by one Chinese character of its name" ·
  [test](../../server/src/common/search.spec.ts) "takes one Chinese character alone, and no other one character" ·
  [test](../../client/src/search/lookup-minimum.test.ts) "takes one Chinese character alone, and no other one character" ·
  [test](../../client/src/search/lookup-box.test.tsx) "asks for one Chinese character alone" ·
  MC-1556
- **It asks a moment after typing stops, and never shows the answer to an
  older search:** one that comes after a newer search is dropped.
  [ADR-056](../adr/0056-search.md#decision--in-the-browser) ·
  [test](../../client/src/search/lookup-box.test.tsx) "asks after two characters, and shows results by kind" ·
  partly tested
- **In each kind, an exact match comes first, then one that starts with
  the search, then one anywhere; the newest first among equals.** An item
  ranks by its SKU, its product's name as the reader sees it and as
  stored, and their pinyin, so 专注胶囊 or zhuanzhujiaonang puts the product
  of that name before 安神专注胶囊.
  [ADR-056](../adr/0056-search.md#decision--order-of-results) ·
  [test](../../server/test/lookup.e2e-spec.ts) "groups what it finds by kind, the exact match first" ·
  [test](../../server/test/lookup.e2e-spec.ts) "ranks an exact match on the reader's name for an item first" ·
  partly tested
- **A search that starts with one of the organization's number prefixes
  puts that kind first,** the longest prefix that fits: with invoices
  numbered QX-, QX-000001 lists Invoices before Orders, and SO- or PO-
  lists Orders first; the lot series' L- lists Lots first. A count sheet's
  prefix, CNT-, puts no kind first, since search does not find count
  sheets (ADR-101, N5). A search that is exactly a lot's code or its
  supplier's lot puts Lots first. With one kind found, there is nothing
  to reorder.
  [ADR-056, amended](../adr/0056-search.md#amendment-october-2026--the-organizations-prefixes-adr-073) ·
  [ADR-073](../adr/0073-each-organizations-document-numbering.md#decision--what-else-reads-the-prefixes) ·
  [ADR-073, amended](../adr/0073-each-organizations-document-numbering.md#amendment-november-2026--a-series-for-lot-codes-adr-094) ·
  [test](../../server/test/numbering.e2e-spec.ts) "puts the kind a query’s prefix names first in the lookup" ·
  [test](../../server/test/numbering.e2e-spec.ts) "puts lots first for a query starting with the lot series’ prefix (ADR-094)" ·
  [test](../../server/test/lookup.e2e-spec.ts) "groups what it finds by kind, the exact match first" ·
  [test](../../server/test/lookup.e2e-spec.ts) "finds a lot by its supplier’s lot as by its code, exactly either putting lots first, with its expiry and its marks (ADR-094, R6)" ·
  MC-2713 · MC-1556
- **A typo is forgiven only in the top bar, and shown only when nothing
  matches as typed.** Its close matches then come under one heading,
  Close matches, best first within each kind, each row saying its kind,
  "Focus 60ct · Item", none marked on its own and none with Show all;
  while anything matches as typed, that comes alone, as in Movements'
  find box. "fokus" finds Focus 60ct, "nortside" Northside Pharmacy.
  Records that share a code, as the demo's lot and production run
  FOC-2609-01 do, are a row each, each saying its kind. The
  server looks for close matches only while the whole search has found
  fewer than five records, so a search that fills the lookup asks for
  none, and none when it has found any numbered record by its whole
  number, its case aside, such as an order's, a lot's or a lent
  record's of either kind: a number typed whole is what was meant
  (#884). A close match is looked for in an order's number, reference
  and partner's name, an item's SKU and its product's own name, a
  partner's name, and the other kinds' number, reference or code; not in
  a translation, a variant's name, a pinyin, a lot's supplier's lot, or
  a partner's code or tax ID. A list or a picker never adds close
  matches.
  [ADR-056](../adr/0056-search.md#decision--matching) ·
  [ADR-056, amended again](../adr/0056-search.md#amendment-november-2026--the-top-bars-close-matches-only-when-nothing-matches-and-a-lots-former-code-adr-094s-amendment-654-665) ·
  [test](../../server/test/lookup.e2e-spec.ts) "forgives a typo with a close match, after any exact one" ·
  [test](../../server/test/lookup.e2e-spec.ts) "adds no close match once five records match as typed (#308’s 12)" ·
  [test](../../server/test/lookup.e2e-spec.ts) "sends no close pass when a record of a series is found by its whole number, its case aside, an order, a lot, a loan or a consignment record; a near miss still finds its close match (#884)" ·
  [test](../../client/src/search/lookup-box.test.tsx) "shows only what matches as typed when anything does" ·
  [test](../../client/src/search/lookup-box.test.tsx) "shows the close matches under one heading only when nothing matches as typed, each saying its kind, with no Show all" ·
  [test](../../client/src/search/lookup-box.test.tsx) "shows a lot and a production run with one code under Close matches, each saying its kind, keyed apart" ·
  [test](../../client/e2e/search.spec.ts) "The top bar, a whole code that matches: only what matches, no close match" ·
  [test](../../client/e2e/search.spec.ts) "The top bar, text nothing matches as typed: the close matches, under their heading, each saying its kind" ·
  [Help](../../client/src/help/guides/en/home.md#search-everything-search) ·
  partly tested ·
  MC-1556 · MC-R77
- **Each result shows its record's number or name, and a second line:**
  an order, an invoice, a credit note or a return its partner; a lot its
  SKU, then its expiry with its label, "Expires Nov 19, 2028", the chip
  that says how near it is, or "Expiry to add", then its supplier's lot,
  or "Supplier's lot to add" for a code made here with none, each part
  dotted apart, a lot that does not expire saying nothing of it; an item
  its SKU and its product's cover, and its name in the reader's
  language; a run its item's SKU; a partner its code.
  An order carries its direction and, while confirmed, how much of it has
  come or gone, which Movements' find box says in words ("Partly
  received"); every other kind carries neither. A lot found by a code it
  had before its code was corrected says so beside its code today,
  "ASH-0601 · was ASH-06O1".
  [ADR-056](../adr/0056-search.md#decision--in-the-browser) ·
  [ADR-066](../adr/0066-covers-in-the-lookup.md#decision--an-items-result-shows-its-products-cover) ·
  [ADR-056, amended](../adr/0056-search.md#decision--an-items-name-in-the-readers-language-on-every-screen) ·
  [ADR-056, amended again](../adr/0056-search.md#amendment-november-2026--the-top-bars-close-matches-only-when-nothing-matches-and-a-lots-former-code-adr-094s-amendment-654-665) ·
  [test](../../server/test/lookup.e2e-spec.ts) "shows an item's cover, and none for other kinds" ·
  [test](../../server/test/lookup.e2e-spec.ts) "finds its own records through each join, none of a twin organization's" ·
  [test](../../server/test/lookup.e2e-spec.ts) "ranks an exact match on the reader's name for an item first" ·
  [test](../../server/test/lookup.e2e-spec.ts) "says an order's direction and how much of it has come, and neither for other kinds" ·
  [test](../../client/src/search/lookup-box.test.tsx) "reads a lot’s item code, then its expiry or its mark, each labelled, and its supplier’s lot" ·
  [test](../../client/src/search/lookup-box.test.tsx) "says the former code a lot was found by beside its code" ·
  MC-2201 · MC-1556 · MC-320 · MC-909 · MC-911
- **A result opens its record:** an item opens its page under Items, a
  lot its trace.
  [ADR-056](../adr/0056-search.md#decision--what-is-searched-by-what) ·
  [test](../../client/e2e/search.spec.ts) "finds a lot from the top bar and opens its trace" ·
  [Help](../../client/src/help/guides/en/lots.md#trace-a-lot-trace) ·
  MC-1556
- **Each kind ends with Show all in its list, which opens that list with
  the same search:** Orders, Invoices, Credit notes, Inventory for lots,
  Items for items, Partners, Production and Returns, and Lent and
  borrowed for a lent record, on its Borrowed tab for a borrowed one.
  Lent records found of both kinds end with a Show all each: a loan's
  opens the Lent tab, a consignment record's On consignment.
  Close matches offer none, since the list finds only what matches as
  typed.
  [ADR-056](../adr/0056-search.md#decision--order-of-results) ·
  [test](../../client/src/search/lookup-kinds.test.ts) "opens its own page, and Show all in Lent and borrowed, Lent, with the search (ADR-099, R8)" ·
  [test](../../client/src/search/lookup-kinds.test.ts) "opens Show all in On consignment for a consignment record, by its kind (ADR-099, amended, R9)" ·
  [test](../../client/src/search/lookup-box.test.tsx) "words a consignment record by its kind, On consignment, a Show all for each kind found, each opening its own tab (ADR-099, amended, R9)" ·
  [test](../../client/src/search/lookup-kinds.test.ts) "opens its own page, and Show all in Lent and borrowed, Borrowed, with the search (ADR-099, R7, R8)" ·
  [test](../../client/src/products/products-page.test.tsx) "follows the address while open, and writes what is typed there without adding to the history" ·
  [test](../../client/src/products/products-page.test.tsx) "asks with the address’s search, and lists the answer in its order" ·
  partly tested ·
  MC-1557 · MC-3901 · MC-3902
- **Show all keeps the list's own filters.** Orders and Returns open on
  Open, and Inventory without emptied stock, so a fulfilled or cancelled
  order, a closed return or a used-up lot the top bar found shows there
  only once All, or Show emptied, is pressed.
  [ADR-056](../adr/0056-search.md#decision--two-kinds-of-search-one-way-of-matching) ·
  no test
- **Show all in Items opens it on All, discontinued items included,**
  so every item the top bar found is on the list, whatever its type
  (`/items?tab=all&discontinued=include&search=…`).
  [ADR-092](../adr/0092-items.md#decision--the-types-as-tabs-opening-on-products) ·
  [test](../../client/src/search/lookup-kinds.test.ts) "opens Show all in Items on All, discontinued included, with the search (ADR-092)" ·
  [test](../../client/src/products/products-page.test.tsx) "opens Show all’s address on All with discontinued items, a chip removing them" ·
  [test](../../client/e2e/items.spec.ts) "the top bar, Show all in Items: the list opens on All with the search, discontinued included, a chip saying so" ·
  MC-1557 · MC-207
- **Nothing found says "Nothing found."** and offers no list to open.
  [ADR-056](../adr/0056-search.md#decision--in-the-browser) ·
  [test](../../client/src/search/lookup-box.test.tsx) "says when nothing is found" ·
  MC-1556
- **A list cut at the box's edge ends with a line saying how many rows
  are below,** "6 more below · scroll, or keep typing to narrow", a
  group's Show all counted as a row. It counts again as the list
  scrolls, by the arrow keys too, and goes once the last row is in view;
  in the full-screen search it sits at the screen's foot. The arrow keys
  reach every row, as before.
  [ADR-056, amended again](../adr/0056-search.md#amendment-november-2026--the-top-bars-close-matches-only-when-nothing-matches-and-a-lots-former-code-adr-094s-amendment-654-665) ·
  [test](../../client/src/search/lookup-box.test.tsx) "says how many rows are below a list cut at its edge, counting again as it scrolls" ·
  MC-1576
- **Before anything is typed, it offers the five records last opened,**
  so / then Enter reopens the last one.
  [ADR-058](../adr/0058-home.md#decision--recently-opened-for-picking-up-where-one-left-off) ·
  [test](../../client/e2e/recent.spec.ts) "a partner once opened is on Home and in the empty search"
- **/ opens it from anywhere but a field being typed in, and ⌘K or
  Ctrl+K from anywhere.** Arrow keys move, Enter opens, Escape closes. From
  900 pixels wide it sits in the top bar; narrower, a search button opens
  it over the whole screen.
  [ADR-056](../adr/0056-search.md#decision--in-the-browser) ·
  [test](../../client/e2e/search.spec.ts) "opens the lookup with / from anywhere on the page" ·
  [test](../../client/src/search/lookup-box.test.tsx) "opens on ⌘K, and ignores a key event with no key" ·
  [test](../../client/e2e/search.spec.ts) "finds a lot from the top bar and opens its trace" ·
  partly tested ·
  MC-1556

## Searching a list

- **Items, Partners, Orders, Invoices, Credit notes, Returns,
  Production and Inventory search on the server:** the whole list, not
  only the rows on screen, together with the list's other filters.
  [ADR-056, amended](../adr/0056-search.md#decision--products-partners-and-the-item-pickers-searched-on-the-server) ·
  [ADR-056](../adr/0056-search.md#decision--one-lookup-endpoint-each-lists-own) ·
  [test](../../server/test/list-search.e2e-spec.ts) "finds orders by part of their reference or their partner, in any script" ·
  [test](../../server/test/date-range.e2e-spec.ts) "narrows orders to an expected-date range, both days included" ·
  [test](../../server/test/stock.e2e-spec.ts) "searches the SKU, the product name and the lot code" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds a product by part of a SKU or a name, case and accents ignored" ·
  MC-1557 · MC-308 · MC-301
- **A list takes a search of any length, one character included, up to
  100 characters.** Only the top bar asks for two.
  [ADR-056, amended](../adr/0056-search.md#decision--the-lookups-ranking-and-one-minimum-everywhere) ·
  [test](../../server/test/stock.e2e-spec.ts) "finds names without accents, Chinese by pinyin, and % as itself" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds a Chinese name by its pinyin, its initials or one character" ·
  partly tested
- **Items and Partners put the closest match first:** exact, then at
  the start, then anywhere, then by name, an item by the name the reader
  sees. An item ranks by its closest variant, and the list of items then
  by its sort, whichever way it runs.
  [ADR-056, amended](../adr/0056-search.md#decision--the-lookups-ranking-and-one-minimum-everywhere) ·
  [test](../../server/test/items-list.e2e-spec.ts) "ranks a search before the sort, the closest first either way, and pages on the rank" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "ranks exact, then at the start, then anywhere, before the name’s order" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "ranks exact, then at the start, then anywhere, then by name" ·
  MC-3902
- **The paged lists keep their own order when searched:** Orders,
  Invoices, Credit notes, Returns, Production and Inventory are narrowed by
  a search, not ranked by it, so Load more carries on where it was. The
  list of items is ranked, and its next page carries on from the rank.
  [ADR-056, amended](../adr/0056-search.md#decision--the-lookups-ranking-and-one-minimum-everywhere) ·
  [test](../../server/test/items-list.e2e-spec.ts) "ranks a search before the sort, the closest first either way, and pages on the rank" ·
  partly tested
- **Orders, Invoices, Credit notes, Returns, Production, Items,
  Partners and Inventory keep their search in the page's address.** Show
  all from the top bar opens the list narrowed. What is typed is written
  there a moment after typing stops, in place of the page in the history,
  so Back leaves the list; Show all on the list already open, Back and
  Forward change the box and the list together; a reload, or Back from a
  record, keeps it. Inventory's two tabs, Stock and Reorder, share the
  one search.
  [ADR-056, amended](../adr/0056-search.md#decision--products-partners-and-the-item-pickers-searched-on-the-server) ·
  [test](../../client/src/products/products-page.test.tsx) "follows the address while open, and writes what is typed there without adding to the history" ·
  [test](../../client/src/partners/partners-page.test.tsx) "asks with the address’s search, and lists the answer in its order" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "follows the address while open, as Show all in the lookup changes it" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "is one search on Stock and Reorder, either way" ·
  [test](../../client/e2e/items.spec.ts) "Items, a search then a pause: the list and every tab’s count follow; with none on this tab, it says where the matches are, with a button there; Back, the page before; Forward, as it was" ·
  partly tested ·
  MC-3901 · MC-3902 · MC-R67
- **A list asks a moment after typing stops, waits for the answer
  without showing the last search's rows, and drops an answer that comes
  after a newer one.**
  [ADR-056, amended](../adr/0056-search.md#decision--products-partners-and-the-item-pickers-searched-on-the-server) ·
  [test](../../client/src/products/products-page.test.tsx) "asks again once typing stops, and drops an answer that comes after a newer one" ·
  [test](../../client/src/partners/partners-page.test.tsx) "asks again once typing stops, and drops an answer that comes after a newer one" ·
  [test](../../client/src/products/products-page.test.tsx) "waits for a new search’s answer, rather than showing the last one’s rows" ·
  [test](../../client/src/lib/use-resource.test.ts) "reports loading for a new path, with none of the last one’s data, until it answers" ·
  MC-3901
- **A search that finds nothing says "Nothing matches that search.",**
  not the empty list's first-time message.
  [ADR-056](../adr/0056-search.md#decision--matching) ·
  [test](../../client/src/products/products-page.test.tsx) "says no items yet for an empty catalogue, and nothing matches for an empty search" ·
  [test](../../client/src/partners/partners-page.test.tsx) "says nothing matches for an empty answer to a search" ·
  MC-1546
- **An export holds what the search found on Orders, Invoices, Credit
  notes, Inventory, Items and Partners.**
  [ADR-057](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md#decision--csv-export-of-what-the-list-shows) ·
  [ADR-092](../adr/0092-items.md#decision--fifty-at-a-time-the-counts-from-the-server) ·
  [test](../../server/test/exports.e2e-spec.ts) "writes the items the list shows, by its own query and in its order" ·
  [test](../../server/test/exports.e2e-spec.ts) "writes the partners the list shows: its search and Retired, as History names them" ·
  [test](../../client/src/products/products-page.test.tsx) "exports what the list shows, its tab, search, Discontinued and sort" ·
  partly tested ·
  MC-1558
- **People narrows what it has loaded, in the browser,** by part of a
  name, job title, department or email, capitals aside but not accents,
  and never by pinyin.
  [ADR-063](../adr/0063-people.md#decision--a-people-page-for-finding-someone-a-page-per-person-for-everything-else) ·
  no test ·
  [Help](../../client/src/help/guides/en/people.md#find-someone-find) ·
  MC-1901
- **Trace a lot finds a lot by any part of its code or of its supplier's
  lot, across products,** each with its SKU, an exact match first, then
  the start of either code, at most 20. An empty box is refused.
  [ADR-044](../adr/0044-lot-trace.md#decision--search-by-any-part-of-a-code-across-products) ·
  [ADR-044, amended](../adr/0044-lot-trace.md#amendment-november-2026--the-trace-follows-a-move-between-lots-and-one-rule-for-the-lot-search-adr-094) ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "finds a lot by the start of its code" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "finds a lot by any part of its code" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "finds a lot by any part of its code or its supplier’s lot, the start of either first (ADR-094, R6)" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/lots.md#trace-a-lot-trace) ·
  MC-901

## Picking an item or a partner

- **Every item picker and every partner picker searches the server, as
  Items and Partners do.** The item pickers are in Receive, Add an
  item, New order, Set price, a recipe's component, Plan run and the
  Movements filter; the partner pickers are New order's Customer or
  Supplier, the return with no purchase's Supplier, a sample's Given to,
  Receive stock's From and Plan run's Contract manufacturer. A SKU typed
  whole comes first, in an item picker first in its type's group.
  [ADR-056, amended](../adr/0056-search.md#decision--products-partners-and-the-item-pickers-searched-on-the-server) ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "finds an item by SKU, name, another language, pinyin or one character" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "puts a SKU typed whole first, and a translation’s exact name" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "finds a partner by its pinyin" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "finds a partner by its name without accents" ·
  MC-3903 · MC-3904
- **Before anything is typed, a picker lists what its form offers and
  asks nothing; from the first character, it asks a moment after typing
  stops, lists the server's order, and drops an answer that comes after a
  newer one.** An item picker keeps that order within each type's group,
  as the products rules file says.
  [ADR-056, amended](../adr/0056-search.md#decision--products-partners-and-the-item-pickers-searched-on-the-server) ·
  [ADR-092](../adr/0092-items.md#decision--pickers-put-the-tasks-types-first) ·
  [test](../../client/src/components/variant-picker.test.tsx) "lists what it is given before anything is typed, and asks nothing" ·
  [test](../../client/src/components/variant-picker.test.tsx) "asks once typing stops, and lists the answer in its order, within what it was given" ·
  [test](../../client/src/components/variant-picker.test.tsx) "keeps the server’s order within each group while a search is typed" ·
  [test](../../client/src/components/variant-picker.test.tsx) "drops an answer that comes after a newer one" ·
  [test](../../client/src/components/partner-picker.test.tsx) "lists what it is given before anything is typed, and asks nothing" ·
  MC-3903
- **A picker offers only what its form offers, typed or not:** a
  discontinued item, a retired partner, or an item already on the order,
  the price list or the recipe stays out.
  [ADR-056, amended](../adr/0056-search.md#decision--products-partners-and-the-item-pickers-searched-on-the-server) ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "leaves out a discontinued item, as it does without a search" ·
  [test](../../client/src/components/variant-picker.test.tsx) "asks once typing stops, and lists the answer in its order, within what it was given" ·
  [test](../../client/src/components/partner-picker.test.tsx) "asks once typing stops, and lists the answer in its order, within what it was given" ·
  MC-3903 · MC-3904
- **A picker says it is loading while it asks, or while its list has not
  come, and says No matching items, or No matching partners, only from an
  answer.** A search that fails says the list could not be loaded.
  [ADR-056, amended](../adr/0056-search.md#decision--products-partners-and-the-item-pickers-searched-on-the-server) ·
  [test](../../client/src/components/variant-picker.test.tsx) "says it is loading while it asks, and that nothing matches only from an answer" ·
  [test](../../client/src/components/variant-picker.test.tsx) "says it is loading while the catalogue has not come" ·
  [test](../../client/src/components/partner-picker.test.tsx) "says it is loading while it asks, and that nothing matches only from an answer" ·
  partly tested ·
  MC-3903 · MC-3904

## Who finds what, and what History keeps

- **The top bar searches only the kinds a person may see:** orders with
  See purchase and sales orders, and returns to suppliers; invoices and
  credit notes with See invoices and credit notes; lots with See what is
  on hand and where; items with See the product catalogue; partners with
  See customers and suppliers; runs with See production runs and what
  they consumed; returns with See return authorizations; supplier
  returns with See purchase and sales orders, and returns to suppliers,
  found by their number or the supplier's own, the supplier and where it
  stands on their second line, "Pacific Extracts · Waiting for the
  supplier"; lent records with See what is on hand and where, found by
  their number, LN- or CSG-, or the holder's own, such as a repair
  shop's ticket, the holder and where it stands on their second line,
  "Acme Retail · Lent", a partner or our own people's words, and a
  consignment record "Kerrisdale Natural Health · On consignment"; and borrowed records with See
  what is on hand and where, found by their number or the owner's own,
  the owner and where it stands on their second line, a status this
  build does not know saying nothing. A
  kind not held is not searched, so
  nothing says a record exists that its list would hide. The Owner, an
  Admin and a Viewer hold them all, and anyone holds those their roles
  grant, as the Stock look-up template finds lots and items only. A list
  or a picker needs its list's own permission.
  [ADR-056](../adr/0056-search.md#decision--permissions-and-tenancy-decide-what-is-found) ·
  [ADR-080](../adr/0080-job-roles.md#decision--roles-an-organization-makes-from-a-template-or-a-copy) ·
  [test](../../server/test/lookup.e2e-spec.ts) "leaves out every kind the member may not view" ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "finds a return by either number with its status and supplier, only for a reader with orders.view" ·
  [test](../../client/src/search/lookup-box.test.tsx) "reads a supplier return with its supplier and where it stands, opening its page" ·
  [test](../../client/e2e/search.spec.ts) "finds a supplier return from the top bar by the supplier’s number, with its supplier and where it stands, and opens its page (ADR-098, R8)" ·
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "finds a lent record by ours or the holder’s number, its holder beside it, a partner or our own people’s words, only with stock.view and never across organizations (A3)" ·
  [test](../../server/test/borrowed-records.e2e-spec.ts) "finds a borrowed record by ours or the owner’s number, its owner beside it, only with stock.view and never across organizations (A3)" ·
  [test](../../client/src/search/lookup-box.test.tsx) "reads a lent record by its holder and opens its page, Show all opening Lent and borrowed (ADR-099, R8, R10)" ·
  [test](../../client/src/loans/lent-on.test.ts) "says a record’s status in the top bar’s words, nothing for one this build does not know" ·
  partly tested ·
  MC-4411 · MC-4606
- **Another organization's records are never found,** by the top bar, a
  list or a picker, whatever their names and codes.
  [ADR-056](../adr/0056-search.md#decision--permissions-and-tenancy-decide-what-is-found) ·
  [ADR-003](../adr/0003-multi-tenancy.md#decision) ·
  [test](../../server/test/lookup.e2e-spec.ts) "never finds another organization's records" ·
  [test](../../server/test/lookup.e2e-spec.ts) "finds its own records through each join, none of a twin organization's" ·
  [test](../../server/test/list-search.e2e-spec.ts) "never finds another organization's orders" ·
  [test](../../server/test/whole-list-search.e2e-spec.ts) "never finds another organization's products, items or partners"
- **A search changes nothing, and History records none; an export
  records what was typed, among its filters.**
  [ADR-056](../adr/0056-search.md#decision--permissions-and-tenancy-decide-what-is-found) ·
  [ADR-057](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md#decision--csv-export-of-what-the-list-shows) ·
  [test](../../server/test/audit-words.e2e-spec.ts) "names every field of the entries written outside @Audited" ·
  [test](../../server/test/exports.e2e-spec.ts) "writes the partners the list shows: its search and Retired, as History names them" ·
  partly tested ·
  MC-1558
