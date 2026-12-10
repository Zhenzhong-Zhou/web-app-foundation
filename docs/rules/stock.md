# Stock

What the app allows, refuses and works out for stock, as the code does
it today: usable stock, a code's figures, Inventory's list and Lot view,
Movements, a lot's trace, Where it stands, Reorder, what confirmed sales
hold, what may be taken, stock found where it never was, a new lot at
receipt, a lot's details corrected, lot tracking started, stock moved
to another lot and Stock value's list, as ADR-093's Inventory branch
completed it, its Movements branch grows it and ADR-094's lots at
receipt grow it again; ADR-097 adds to what may be taken: expired lots
never picked, Ship from a whole site, the pick list and a shipment's
details after Ship. Each
rule links the ADR that decided it, the test that proves it, the Help
section where a person meets it, and the manual check that walks it by
hand. Why a rule is so is in its ADR; how to do a task is in the
[Help guide](../../client/src/help/guides/en/inventory.md). How this
file is kept is in the [README](README.md).

## Usable stock

- **Usable stock is what is at places marked available, less lots
  expired by the organization's today and what released runs were
  issued and have not used.** One rule, read by what confirmed sales
  hold and by Reorder's Left alike, so an item's Free and its status
  cannot disagree.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--one-rule-for-usable-stock-and-figures-that-add-up) ·
  [ADR-085](../adr/0085-low-stock.md#decision--low-when-usable-stock-and-what-is-on-its-way-fall-below-the-point) ·
  [test](../../server/test/reservations.e2e-spec.ts) "leaves an expired lot, an issued quantity and a place not available out of Free, each said beside On hand" ·
  [test](../../server/test/reorder-points.e2e-spec.ts) "lists usable stock by location marked available, with what was left out" ·
  [Help](../../client/src/help/guides/en/inventory.md#read-the-stock-stock) ·
  MC-607 · MC-309
- **On hand is every unit at every place, usable or not;** what is not
  usable is said beside it, by why: expired, issued to a run, at a
  place not available, such as quarantine, or lent, at a place that
  stands for whoever holds it, never counted as at a place not
  available. Usable and not usable add up to on hand, and the four
  parts to not usable.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--one-rule-for-usable-stock-and-figures-that-add-up) ·
  [ADR-042](../adr/0042-samples-and-stock-that-is-not-for-sending.md#decision--unavailable-locations-hold-stock-that-is-not-for-sending) ·
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--lent-is-a-part-of-not-usable-each-part-with-its-quantity-d3a-646) ·
  [test](../../server/test/reservations.e2e-spec.ts) "leaves an expired lot, an issued quantity and a place not available out of Free, each said beside On hand" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "counts its stock as lent, a part of not usable of its own, never at a place not available (D3a)" ·
  [test](../../server/test/code-figures.e2e-spec.ts) "walks every code of an organization: on hand is the ledger’s, held the holds’ total, and every sum holds" ·
  [Help](../../client/src/help/guides/en/inventory.md#read-the-stock-stock) ·
  MC-309 · MC-312
- **A lot whose expiry is not known yet stays usable:** it is never
  expired, in no Expired or Expiring soon, and never what expires first,
  even on a day far ahead; earliest expiry first takes it as a lot with
  no expiry, after the dated ones, by when it arrived. Every screen
  reads it "Expiry to add", never "No expiry"; Ship names each such lot
  it will take in an amber line and still ships, the packing slip
  reading the lot's expiry as it is when printed (D2).
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--an-expiry-is-a-date-not-known-yet-or-none) ·
  [test](../../server/test/code-figures.e2e-spec.ts) "reads a lot whose expiry is not known yet as usable, never expired nor first to expire, taken as a lot with no day (ADR-094, R9)" ·
  [test](../../client/src/inventory/lot-expiry.test.ts) "says beside a code its day, Expiry to add while it is not known, and No expiry for one that does not expire" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "warns of a lot it will take whose expiry is still to add, naming it, and still ships" ·
  MC-332

## A place that stands for whoever holds goods

- **Goods lent sit at a place that stands for whoever holds them,**
  made by the application, never typed: one for each partner, the
  first time goods go to them, and one for the organization's own
  people. It is a site of its own, with no code, not available, named
  for the partner as the partner is named when goods next go there.
  Its stock is the organization's: On hand, and never usable.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/holder-places.e2e-spec.ts) "is made once for each partner and once for our own people: a site at the top, with no code, not available, named for the partner" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "is held by the table: a site, not available, a partner’s naming the partner, one each"
- **Only a lent record moves stock into or out of such a place.** Every
  route that takes a place refuses it, saying the goods move only on
  their lent record: Move, Receive stock, Count it in, Correct the
  count, Ship out, Send a sample, an order's Receive, Ship, its preview
  and pick list, Take a return, Deliver to, Send back to, a run's place,
  its issue plan and Release, Ship back, and a lent record's Hand over,
  its proposal and Take back's shelf. The refusal comes before
  any other rule about the place, so Ship never says to move the goods
  to an available location first. Move to another lot there is refused
  too, until the goods are taken back; Start tracking lots puts the
  goods there into the start lot, where they are, as at every place.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/holder-places.e2e-spec.ts) "names every route that takes a place, and each refuses a holder’s place in words that send the person to the record (F57)" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "refuses Ship, Ship out and a sample from it in its own words, never “Move it to an available location first” (F55)" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "says so for our own people’s place, and in the reader’s language" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "lets Start tracking lots put the goods there into the start lot, where they are (S2a)"
- **Locations keeps such a place as its records made it:** it cannot be
  renamed, given a code, retired, marked available, given an address,
  or hold other places.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/holder-places.e2e-spec.ts) "keeps such a place in Locations as its records made it: not renamed, given a code, retired or marked available" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "names every route that takes a place, and each refuses a holder’s place in words that send the person to the record (F57)"
- **No place picker offers such a place; Stock's and Movements'
  Location filters offer it apart.** Every screen reads places by one
  read, which leaves them out of what Receive stock, Count it in, Move,
  an order's Receive, Ship from, Take a return, Deliver to, Send back to,
  a run's place, Release and Edit location's Inside offer. The two
  filters list them last, under With others, each "With" its partner or
  "With our own people"; chosen, Stock says what is with them.
  Locations lists them apart, under With others, with a line saying a
  lent record makes them, and no Edit, Address or Add inside.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../client/src/lib/use-locations.test.ts) "leaves the places that stand for whoever holds goods lent out of its places, and gives them apart" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "offers the places that stand for whoever holds goods lent in the Location filter alone, under With others" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "offers the places that stand for whoever holds goods lent in the Location filter, under With others" ·
  [test](../../client/src/locations/locations-page.test.tsx) "lists the places that stand for whoever holds goods lent apart, under With others, with nothing to change" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "offers Edit’s Deliver to our own sites alone, never a place that stands for whoever holds goods lent" ·
  [test](../../client/src/rmas/rma-detail-page.test.tsx) "offers Take a return… no place that stands for whoever holds goods lent" ·
  [test](../../client/src/rmas/send-back-to-dialog.test.tsx) "offers our own sites alone, never a place that stands for whoever holds goods lent" ·
  [test](../../client/src/production/create-run-dialog.test.tsx) "offers only active places of our own that hold stock, each as its path" ·
  [test](../../client/src/production/release-run-dialog.test.tsx) "offers only active, available places of our own that hold stock, each as its path" ·
  MC-4601 · MC-4602
- **Such a place is no site of our own.** "The one site" a document
  takes when nobody chose, New order's Deliver to, a new RMA's Send back
  to and a supplier return paper's From, counts our own sites alone, and
  the site above a place is never a holder's; so an organization with
  one site keeps it as the default once goods are lent. Getting
  started's location step is ticked by a place of our own, never by a
  holder's place alone. The one check is the place's holder empty, never
  its partner, since a contract manufacturer's building may be a site of
  our own.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/holder-places.e2e-spec.ts) "keeps the one site of our own as New order’s Deliver to, a new RMA’s Send back to and a supplier return paper’s, once goods are lent (S3a)" ·
  [test](../../server/test/holder-places.e2e-spec.ts) "ticks Getting started’s location step for a place of our own, never for a holder’s place alone (S3a, F4)" ·
  [test](../../client/src/orders/create-order-page.test.tsx) "starts at the one site of our own once goods are lent, offering no place that stands for whoever holds them" ·
  MC-4603
- **Wherever stock is listed by place, goods at such a place read as
  with the holder, on their records.** Stock's opened code, the Lot
  view, Where it stands' By place and lot and a lot's Where it is now
  name the place "With {partner}" or "With our own people", each lent
  record its goods are on a link beneath, "Lent on LN-000012", in place
  of "Not usable: a place not available"; a lot's page adds whom to call
  on each record. Such a row has no Actions, but "Take it back first":
  only its record moves the goods. Every message that puts a place after
  "at" names it its own way, "4 each with Acme Retail, lent on
  LN-000012": the lots' button on Stock, Edit lot details and Start
  tracking lots; and Movements says what such a place counts as "what is
  with Acme Retail". Move to another lot there, from an old tab or the
  API, names the record the goods are on.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/lent-stock-reads.e2e-spec.ts) "names the lent records on each pile at a holder’s place, with how many are still with the holder, on Stock’s opened code, the Lot view and Where it stands; every pile of ours names none (R10, S5a)" ·
  [test](../../server/test/lent-stock-reads.e2e-spec.ts) "refuses Move to another lot at a holder’s place, naming the record the goods are on (S2a)" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "reads a holder’s place as with the holder, each record a link, its lots behind a button named its own way, with no actions but Take it back first" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "reads a Lot view row at a holder’s place, an expired lot among them, as with the holder on its record, with no actions but Take it back first" ·
  [test](../../client/src/products/where-it-stands.test.tsx) "says each part of not usable with its quantity, lent its own, and reads a pile with a holder as with them on its record, with no actions but Take it back first" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "names a holder’s place as with the holder, each record it is lent on a link, and whom to call on each" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says what a holder’s place counts in words a sentence takes" ·
  [test](../../client/src/loans/lent-on.test.ts) "names a holder’s place, and what is there on its records, in each language" ·
  MC-4621 · MC-4622
- **A lot that expires while lent is still the organization's expired
  stock:** Home's Expiring soon counts it among the expired, Stock's
  Expired lists its code, and the code reads all expired when every lot
  it holds has expired, lent or not; its row says with whom and on which
  record, so whoever acts takes it back first.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--lent-is-a-part-of-not-usable-each-part-with-its-quantity-d3a-646) ·
  [test](../../server/test/lent-stock-reads.e2e-spec.ts) "counts a lot that expires while lent in Home’s Expiring soon, Stock’s Expired and the row’s all expired, its pile still naming the record (S5a)" ·
  MC-4624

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
  [test](../../server/test/numbering.e2e-spec.ts) "reads the last lent record, and refuses a number one carries"
- **More than is free is lent all the same.** The record says beside
  each line what is free of the item now, Stock's Free, usable less
  what confirmed sales hold, while it is to hand over; what is on the
  shelf at hand-over decides.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-records.e2e-spec.ts) "raises a record to hand over, numbered LN-, each line with what is free now, and moves nothing (R2)"
- **Refused, each saying what to do:** a retired partner; an item
  twice, naming its code; a day expected back before today, in the
  organization's days; a partner and our own people both, or our own
  people with no words; Other with no note. Nothing is saved.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-records.e2e-spec.ts) "refuses a retired partner, an item twice, a day already past, the holder both ways or neither, and Other with no note, each saying what to do, saving nothing (R2)"
- **It is changed or cancelled only while it is to hand over.** A
  change replaces what it sends, the lines whole, by the raise's rules;
  a day kept as it was, already past, is not refused. Once handed over,
  a change and a cancel are refused, saying what to do instead.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-records.e2e-spec.ts) "changes a record to hand over, its lines replaced whole, and moves nothing; a day kept as it was is not refused (R2)" ·
  [test](../../server/test/lent-records.e2e-spec.ts) "cancels a record to hand over, and refuses a change or a cancel once handed over or cancelled, saying what to do instead (R2)"
- **Lend… raises one from Lent and borrowed, a Stock row's Actions or a
  lot's page,** the last two with the item filled in, and a role without
  stock.move sees none of them and is told whom to ask. The dialog
  checks itself: a holder or why missing, a day already past and an
  item twice are refused at their fields before anything is sent, more
  than is free is one amber line, and a retired partner is never
  offered.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../client/src/loans/lend-dialog.test.tsx) "refuses a missing holder, a day already past and an item twice at their fields, nothing sent (R2)" ·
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
- **Seeing a record is stock.view; raising, changing and cancelling
  one, stock.move.** No permission of its own.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/lent-records.e2e-spec.ts) "is read with stock.view and raised, changed and cancelled with stock.move, and never across organizations (A3)"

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
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "leaves no lot out but the expired once the day expected back has passed, and works the line’s warning out again from the day (S11a)"
- **Where too few lots last until the day expected back, the line is
  proposed short** and says how many last; Hand over is refused, "only
  {count} of {quantity} last until {due}", until the rest is chosen by
  hand. The application never chooses a lot that expires while lent.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "proposes a line short where too few lots last, says how many do, and refuses Hand over until the rest is chosen by hand, that lot then warned of on the record’s line (S8a)"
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
- **By hand, any lot and any place may go,** an expired lot or a place
  not available among them, such as a broken unit out for repair. A lot
  that expires before the day expected back is a warning, never a
  refusal: the proposal says so of each lot, and once handed over the
  record's line says so, worked out from the lot's expiry and the day
  expected back each time it is read, never kept, so a new day changes
  it.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "lets an expired lot leave a place not available when chosen by hand, a broken unit out for repair (R3)" ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "leaves no lot out but the expired once the day expected back has passed, and works the line’s warning out again from the day (S11a)"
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
  that are not the item's, or that do not add up to the line.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-hand-over.e2e-spec.ts) "refuses at the line, nothing moved: stock held for a confirmed sale, naming it and how many can go; less than the record lends; a shelf holding less; lots chosen by hand that are not the item’s or do not add up (R3)"
- **Undo hand-over puts each lot back on the shelf it left,** by the
  movements the hand-over wrote, named by their ids, never matched by
  their times; the record is to hand over again, its hand-over kept with
  who undid it, when and why. It needs a reason, and is refused where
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
  that holder,** what left less what is back less what is closed, walked over every record
  by a test and by the demo's read-back.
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
  [test](../../server/test/lent-take-back.e2e-spec.ts) "takes back in parts: of 10 lent, 6 good to Shelf A and 2 damaged to Quarantine leave 2 still with them, each a transfer naming the record, On hand and Stock value to the cent; 3 more refused; the last 2 close it (R4, E1)"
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
  place not available, so it cannot be shipped by mistake; Good the place
  the goods were taken from, or the one place available. A row left
  empty stays with them.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--take-back-in-parts-and-every-posting-can-be-undone-r4-e1-e7-e11) ·
  [test](../../client/src/loans/take-back-dialog.test.tsx) "opens on the first quantity, a row for each lot still with them; more than is with them refused at its field, and Damaged with nothing said, nothing sent (R4; the table’s rows 10 and 12)" ·
  [test](../../client/src/loans/take-back-dialog.test.tsx) "proposes the shelf for Good and the place not available for Damaged, and sends each row typed, the rest left with them (R4, E1; the table’s row 11)"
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
  [test](../../server/test/lent-close.e2e-spec.ts) "brings back what left when 10 more came in at 7.00 between: 180.00, not the day’s average; 3 then taken back leave it there (R5)"
- **A sample may leave a holder's place, which is not available,** the
  one exception to "a place not available is never the source of a
  sample": the goods already left the building on the record. No other
  move reaches it.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--what-will-not-come-back-is-closed-at-the-value-that-left-r5) ·
  [ADR-042](../adr/0042-samples-and-stock-that-is-not-for-sending.md#decision--unavailable-locations-hold-stock-that-is-not-for-sending) ·
  [test](../../server/test/lent-close.e2e-spec.ts) "hands out a sample from the holder’s place, which is not available, naming the record and never the partner: a lot’s trace and Movements name the holder, Where it is now the holder’s place; once undone the trace names no one (F54)"
- **Still with them is what left less what is back less what is
  closed;** the record closes itself when nothing is still with them.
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
  close undone is no longer a recipient. Goods still lent are at the
  holder's place, which Where it is now names.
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
  [test](../../server/test/lent-reads.e2e-spec.ts) "lists the longest late first, then the soonest due, then to hand over and the ended; Late and Due back within 7 days by the organization’s days, late the day after its day and never on it, each quick filter counted with the others kept (R6, R8, E2)"
- **The list puts the longest late first,** then the rest lent, the
  soonest due first, then those to hand over, by their day, then the
  closed and cancelled, the latest raised first. Each quick filter, Late,
  Due back within 7 days and each status, counts with why, the day
  raised and the search kept. Partly back is a lent record with
  something back, worked out, never kept.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--expected-back-moved-with-a-reason-and-late-r6-e2-e8) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "lists the longest late first, then the soonest due, then to hand over and the ended; Late and Due back within 7 days by the organization’s days, late the day after its day and never on it, each quick filter counted with the others kept (R6, R8, E2)"
- **The search finds a record** by its number, its holder, a partner by
  name or our own people by their words, an item on it, and a lot that
  left on it.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--expected-back-moved-with-a-reason-and-late-r6-e2-e8) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "finds a record by its number, its holder, an item on it and a lot that left on it (R8, ADR-056)"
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
  test Hand over's proposal reads, in its preview and its save. A lot
  already expired, and one whose day is the new day, get none.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-lent-record-names-items-the-lot-is-chosen-when-the-goods-leave-r2-r3-d7a-q4b) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "warns, in the preview and the save, of each lot still with the holder that is not expired and expires before the new day, by the test Hand over reads; an expired lot and a lot whose day is the new day get none (S12a)"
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
  Moved: taken back, and each undo's, and filters by the record. A lot's
  Where it is now names, at the holder's place, each record its goods
  are on, with the holder, the contact, the day expected back and how
  many.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "reads a record’s moves in Movements by the record, in its words, and its holder and contact at the holder’s place on a lot’s page; the Activity log names the record (R10)"
- **Movements names a record's move For the record,** a link to its
  page, for every reader of Movements; the top bar's search finds a
  record by its number or the holder's own, and Recently opened
  remembers one, named by its holder.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "names the lent record as the document of each of its moves, and its export’s For, for a reader of Movements with stock.view alone" ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "remembers a lent record opened, named by its number and its holder, for whoever may still see it (A3)" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "reads a lent record’s move For the record, a link to its page (ADR-099)" ·
  [test](../../client/src/home/recent-card.test.tsx) "holds a lent record opened, its holder first, its number and kind after" ·
  MC-4606
- **The list, its search in the top bar and Recently opened are
  stock.view; Move the day is stock.move.**
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--no-new-permission-a3) ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "is listed with stock.view, the day moved with stock.move alone, and never across organizations (A3)" ·
  [test](../../server/test/lent-reads.e2e-spec.ts) "finds a lent record by ours or the holder’s number, its holder beside it, a partner or our own people’s words, only with stock.view and never across organizations (A3)"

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
  a lot closed being neither. Cancelled, it prints CANCELLED, with
  neither the line nor the signing block.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-paper-that-says-the-goods-are-still-ours-r9-e5) ·
  [ADR-071, amended](../adr/0071-documents-as-pdf-drawn-on-the-server.md#amendment-december-2026--a-ninth-document-goods-on-loan-adr-099) ·
  [test](../../server/test/documents.e2e-spec.ts) "prints each field and no price: items alone before hand-over, their lots after, Back and Still with you once anything is back or closed, and a cancelled one as cancelled (R9, E5)" ·
  [test](../../server/src/core/documents/two-languages.spec.ts) "prints each value of the eight once, its dates as YYYY-MM-DD" ·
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
  [test](../../server/test/document-refusals.e2e-spec.ts) "answers an unknown id with a 404 page back to its own document, on each of the eight routes" ·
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
  [test](../../server/test/borrowed-records.e2e-spec.ts) "records another party’s goods numbered BW-, an item or words with its lot or serial and its place, and no stock row, count or value changes as it is recorded, given back in parts and lost or damaged here, closed at none still here (R7, E6, Q2a)"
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
  of the Activity log, the lines named as items.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--borrowed-goods-are-a-record-outside-stock-r7-q2a-e6-e12) ·
  [test](../../server/test/borrowed-corrections.e2e-spec.ts) "changes every field and the lines while nothing stands given back or lost, a line kept by its id; after a give-back, the contact, their reference and the note alone; closed, nothing; and no stock row, count or value changes (S19a)" ·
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

## A code's figures

- **Each code's figures are worked out by one read,** so Inventory,
  the item's Where it stands and Reorder cannot disagree: on hand and
  what of it is not usable, why; held; free; short; coming; Left; what
  expires first; and the status.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--where-it-stands-on-the-items-page) ·
  [test](../../server/test/code-figures.e2e-spec.ts) "gives Inventory’s and Reorder’s routes the same figures for one code" ·
  [Help](../../client/src/help/guides/en/items.md#where-it-stands-stands) ·
  [Help](../../client/src/help/guides/en/inventory.md#read-the-stock-stock) ·
  MC-309 · MC-219
- **The figures add up, for every code:** on hand is the ledger's,
  usable and not usable; held is the least of usable and what confirmed
  sales still want, the sum of every line's hold; free is usable less
  held, never below 0; short is what confirmed sales still want beyond
  what they hold.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--one-rule-for-usable-stock-and-figures-that-add-up) ·
  [test](../../server/test/code-figures.e2e-spec.ts) "walks every code of an organization: on hand is the ledger’s, held the holds’ total, and every sum holds" ·
  [Help](../../client/src/help/guides/en/items.md#where-it-stands-stands) ·
  MC-219
- **What of on hand is not usable says each part with its quantity,**
  lent a part of its own: "28 not usable: 8 expired, 4 at a place not
  available and 16 lent", a part with none left out, on Where it stands
  and on Stock's card below 600 px.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--lent-is-a-part-of-not-usable-each-part-with-its-quantity-d3a-646) ·
  [test](../../client/src/products/where-it-stands.test.tsx) "says each part of not usable with its quantity, lent its own, and reads a pile with a holder as with them on its record, with no actions but Take it back first" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "says on a card why Free is less than On hand" ·
  MC-4621
- **Coming is what confirmed purchases still have to receive and what
  released runs still have to make,** its day the soonest a purchase is
  expected; a run has no day. **Left is usable, plus coming, less what
  confirmed sales still want,** one name wherever it shows, Reorder's
  once Position (94a).
  [ADR-085](../adr/0085-low-stock.md#decision--low-when-usable-stock-and-what-is-on-its-way-fall-below-the-point) ·
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--where-it-stands-on-the-items-page) ·
  [test](../../server/test/code-figures.e2e-spec.ts) "works out each figure of a code from the movements recorded, each sum holding" ·
  [Help](../../client/src/help/guides/en/inventory.md#where-an-item-stands-position) ·
  MC-219 · MC-4204
- **What expires first is the usable stock's soonest expiry:** a lot
  already expired, or at a place not available, is not it, and a code
  with no lots has none. Where every unit on hand has expired, wherever
  it sits, a place not available too, it reads "all expired", never "—".
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--a-row-per-code-opening-to-its-places-and-lots) ·
  [test](../../server/test/code-figures.e2e-spec.ts) "works out each figure of a code from the movements recorded, each sum holding" ·
  [test](../../server/test/code-figures.e2e-spec.ts) "says every unit on hand has expired, an expired lot at a place not available among them" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "says all expired where every unit on hand has, and — where nothing expires" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "says all expired where an expired lot sits at a place not available too" ·
  [Help](../../client/src/help/guides/en/inventory.md#read-the-stock-stock) ·
  MC-309 · MC-315
- **A code's facts kept ready are written by one function alone,** from
  the same read as its figures, never added to or taken from: whether
  Stock lists it, its usable stock, what is coming and what sales still
  need, its Left and status, the soonest expiry it has on hand, whether
  any of it waits for a cost, and each pool of it that waits. A kept row
  is read while its organization is filled at the rule's version and
  today is not past the row's last day, the expiry day of the code's
  soonest usable lot; every other code is worked out at the read, so a
  count never waits for a fill or a write. Every save that changes one
  writes its codes' rows in its own transaction, their locks taken first,
  so a person sees their save counted at once; one over a place's
  availability, many items or an item's type locks the organization
  alone. A new organization starts filled; another time zone sets its
  fill back, every code worked out until it is filled again. While an
  organization's rows are not read, or more than 1 in 100 of them are
  past their day, Stock's and the Lot view's counts and lists, Home's
  Low stock and Waiting for a cost, Reorder's counts, Items' Low stock
  and the bell's low stock notice are counted as they were before the
  rows were kept, and as fast; a new reader of the rows is listed with
  where it falls back, or why it is not a count. Stock's
  and the Lot view's quick filters read them, each filter's rows, count
  and export by one condition; so do Home's Low stock and Waiting for a
  cost, Reorder's counts, Items' Low stock and the bell's low stock
  notice. A page's rows and figures are worked out, as are Expiring
  soon, Expired and Waiting for a cost at one place, and Home's Expiring
  soon, which counts the Lot view's rows.
  The organization's export leaves them out, since its other files hold
  what they are worked out from.
  [ADR-095](../adr/0095-the-counts-kept-ready.md#decision--written-by-the-application-in-the-saves-own-transaction-10a-3a) ·
  [ADR-095](../adr/0095-the-counts-kept-ready.md#decision--the-table-starts-empty-and-the-worked-out-read-stands-behind-it-13a-4a) ·
  [test](../../server/test/code-facts.e2e-spec.ts) "keeps each code’s facts as the one rule works them out, with its waiting pools, in one statement" ·
  [test](../../server/test/code-facts.e2e-spec.ts) "reads each kept row while its organization is filled, and works out every code when it is not, or under an older rule" ·
  [test](../../server/test/code-facts.e2e-spec.ts) "reads a row through its last true day, the expiry day itself, and works its code out the day after" ·
  [test](../../server/test/code-facts.e2e-spec.ts) "starts a new organization filled at the rule’s version, having no code to work out" ·
  [test](../../server/test/code-facts-saves.e2e-spec.ts) "keeps every code’s facts as the one rule works them out, after the routes that change them" ·
  [test](../../server/test/code-facts-saves.e2e-spec.ts) "keeps a code’s count when a shipment and a sale confirmed save on it at once, neither waiting on the other for ever (E2)" ·
  [test](../../server/test/code-facts-counts.e2e-spec.ts) "reads the kept facts while filled: a fact planted wrong moves a quick filter’s count, its rows and its export alike (R3, S6a)" ·
  [test](../../server/test/code-facts-counts.e2e-spec.ts) "reads the kept facts while filled: a status or a pool planted wrong moves Home’s Low stock and Waiting for a cost, Reorder’s counts, Items’ Low set and the bell (R3, S3a, 16a)" ·
  [test](../../server/test/code-facts-counts.e2e-spec.ts) "reads an organization not filled, or with its rows past their day past the share, by the statements the counts ran before (E15)" ·
  [test](../../server/src/modules/stock/code-facts-readers.spec.ts) "names every module that reads the kept facts: a count, or why not" ·
  [test](../../server/test/code-facts-routes.e2e-spec.ts) "names every write route: the facts it keeps, or why it has none"
- **The kept facts are filled, renewed and compared each hour, beside
  the saves.** Once the server listens and then each hour, every
  organization not filled at the rule's version is filled, its codes in
  short batches under their locks; it is marked filled only if nothing
  set it back while it ran, and after a change of time zone the fill
  starts once the change is saved. Rows past their last day are renewed.
  The hourly comparison works out again the kept rows of the
  organizations with an Activity log entry since its last pass, every
  organization after a start, at most 50 a pass: a row that differs, or a
  code with none, is written again at once and reported to the error
  tracker, one report a pass: how many differed, in how many
  organizations, and the first by the organization's and the code's ids,
  the part and its two figures, never a name. An organization whose fill,
  renewal or comparison fails is reported once, until that stage passes
  for it. An organization whose counts are worked out whole with no fill
  begun in the last hour is reported too, once an hour at most. `npm run code-facts:fill -- <organization id>` or `-- --all`
  in `server/` fills one organization or every one.
  [ADR-095](../adr/0095-the-counts-kept-ready.md#decision--the-table-starts-empty-and-the-worked-out-read-stands-behind-it-13a-4a) ·
  [ADR-095](../adr/0095-the-counts-kept-ready.md#decision--drift-found-each-hour-mended-and-reported-5a) ·
  [test](../../server/test/code-facts-upkeep.e2e-spec.ts) "fills an organization from empty: every code kept by the one rule, and marked filled at this version (R10, E7)" ·
  [test](../../server/test/code-facts-upkeep.e2e-spec.ts) "never marks a fill done once a change of time zone set it back while it ran, and the hourly pass fills it should the process stop (S11a, E13)" ·
  [test](../../server/test/code-facts-upkeep.e2e-spec.ts) "fills an organization again once its time zone change commits, on the new zone’s today (E13)" ·
  [test](../../server/test/code-facts-upkeep.e2e-spec.ts) "mends a planted wrong row and pool and reports them once, the first by ids and its two figures, never a name (R8)" ·
  [test](../../server/test/code-facts-upkeep.e2e-spec.ts) "reports an organization’s failing comparison once, and again once it has passed between (review 21)" ·
  [test](../../server/test/code-facts-upkeep.e2e-spec.ts) "writes a code with no row, and leaves a row past its day to the renewal (R8, 12a)" ·
  [test](../../server/test/code-facts-upkeep.e2e-spec.ts) "compares every organization after a start, then only those with an Activity log entry since (E4, E8)" ·
  [test](../../server/test/code-facts-upkeep.e2e-spec.ts) "reports an organization worked out whole with no fill begun in the last hour, once an hour at most (E3)" ·
  [test](../../server/test/code-facts-upkeep.e2e-spec.ts) "the command fills one organization or all, and refuses anything else (R8)"

## Inventory's list

- **A row per code lists every code with stock on hand, wanted by a
  confirmed sale, coming, or watched by a reorder point,** so Out lists
  a code at 0; Include empty lists the rest. At one place chosen, what is
  there, its On hand and Expires first there, Free and Held the whole
  item's.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--group-by-item-or-lot-one-place-now) ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "lists a row per code with its figures, and Include empty the rest" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "keeps what is at one place, its figures there, Free and Held the whole item’s" ·
  [Help](../../client/src/help/guides/en/inventory.md#read-the-stock-stock) ·
  MC-301
- **A lot's code, its supplier's lot or a former code searched with a
  place chosen finds that lot at that place alone,** never a code whose
  matching lot is held elsewhere; each finds the lot, any part of it,
  capitals aside, on Stock and on the Lot view (ADR-094, R6; amended,
  R10).
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--group-by-item-or-lot-one-place-now) ·
  [ADR-056, amended](../adr/0056-search.md#amendment-november-2026--a-lot-found-by-its-suppliers-lot-adr-094) ·
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#a-lots-former-codes) ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "finds a code and a lot by a former code at the place chosen alone, each pile saying the latest (ADR-094 amended, R9, R10)" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "finds a lot by its code at the place chosen alone, never one held elsewhere" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "finds a code by any part of a lot’s supplier’s lot, capitals aside, at the place chosen alone (ADR-094, R6)" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "lists a lot by any part of its supplier’s lot, beside the lots its own code finds (ADR-094, R6)" ·
  [Help](../../client/src/help/guides/en/inventory.md#find-stock-find) ·
  MC-314 · MC-909 · MC-911
- **A lot corrected under a new code says so under it,** one grey "was
  {code}" line, its newest former code, on Stock's lots and on the Lot
  view, a phone's card too; a lot never corrected shows none. The
  item's page, Where it stands, draws none.
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#a-lots-former-codes) ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "says it under the lot’s code on Stock’s lots" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "says it under the lot’s code on the Lot view, on its table and on a phone’s card" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "finds a code and a lot by a former code at the place chosen alone, each pile saying the latest (ADR-094 amended, R9, R10)" ·
  [test](../../client/e2e/lots-at-receipt.spec.ts) "Stock, the Lot view, the top bar, Movements’ find box, Trace a lot; type a former code: the lot, saying “was” (R9, R10)" ·
  partly tested ·
  MC-911
- **Sorted by On hand or Expires first, each page follows the figure
  its rows show, either way,** a code with nothing to expire last both
  ways; at one place chosen, On hand and Expires first are what is
  there. Free is not a sort: worked out for every code it took 335 ms
  at the large volume, past ADR-051's 240 ms headroom (35a), and the
  route refuses it.
  [ADR-057, amended](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md#amendment-november-2026--inventorys-and-movements-sorts-adr-093) ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "reads each figure sort’s pages in the order of the figures they show, either way" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "sorts by name, On hand and Expires first, and pages without skipping or repeating" ·
  [Help](../../client/src/help/guides/en/inventory.md#find-stock-find) ·
  MC-315
- **Each quick filter's count is the rows it shows,** with the other
  filters on and its own off: Low stock holds the out, and Expiring soon
  the expired, as Home's tiles do. Beside Show 50 more, "Showing 50 of
  128 codes" (lots on the Lot view) counts the rows the list shows, every
  filter on, from the same statement; once every row is shown, the list
  says how many, "31 codes", as Reorder does.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--group-by-item-or-lot-one-place-now) ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "counts each quick filter as the rows it shows, with the other filters on" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "says how many codes it shows once every one is shown" ·
  [Help](../../client/src/help/guides/en/inventory.md#what-each-count-counts-counts) ·
  [test](../../client/e2e/stock.spec.ts) "Stock, its count always: “2 codes” when everything fits; Low stock, “1 code”" ·
  MC-1528 · MC-311 · MC-323
- **Each count says what it counts, beside its number:** a quick
  filter's after a dot, "Low stock · 8 codes" on Stock by item and on
  Reorder, "Expiring soon · 4 lots" on the Lot view, "Low stock · 2
  items" on Items, by each language's plural; Home's Low stock and
  Expiring soon tiles beside the figure, "8 codes" and "4 lots" (108a).
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../client/src/components/filter-row.test.tsx) "says what it counts beside the number, by the plural" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "lists a row per lot with its own counts, Out not among its filters" ·
  [test](../../client/src/inventory/reorder-points-tab.test.tsx) "opens on Low from the address, with the counts beside each view" ·
  [test](../../client/src/products/products-page.test.tsx) "narrows to the items low or out by Low stock, its count beside it, in the address" ·
  [test](../../client/src/home/home-cards.test.ts) "says what Low stock and Expiring soon count, in each language" ·
  [Help](../../client/src/help/guides/en/inventory.md#what-each-count-counts-counts) ·
  MC-1528 · MC-313 · MC-4202 · MC-4213 · MC-311
- **Back to Stock returns it as it was:** the rows shown after Show 50
  more are read again, page by page, before they show; the codes opened,
  with the places and lots opened in them, stay open in the address; and
  focus returns to the row the person left from. A page failing on the
  way keeps the pages before it, with Try again.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "finds the codes shown and the one left from on Back after Show 50 more" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "gives a lot its Movements, and Back finds its place’s lots open" ·
  [test](../../client/src/lib/use-keyset-list.test.ts) "reads as many rows again as were shown, before they show" ·
  [test](../../client/e2e/stock.spec.ts) "Stock, Back after Show 50 more: the codes shown read again, focus on the row left from" ·
  [test](../../client/e2e/stock.spec.ts) "Stock, a lot’s Actions › Movements: Movements, one lot, a chip; Back, Stock as it was, the rows open and the place’s lots with them" ·
  [Help](../../client/src/help/guides/en/inventory.md#read-the-stock-stock) ·
  MC-323
- **The Lot view is a row per lot at each place, soonest first, the
  expired on top,** a lot's places together, each saying how many there
  are: the rows Home's Expiring soon counts. Its headers sort it by the
  item, the place or the quantity instead, or Expires the other way,
  each paged without skipping or repeating, a lot with no expiry last
  either way.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--group-by-item-or-lot-one-place-now) ·
  [ADR-091, amended](../adr/0091-home-redesigned.md#amendment-november-2026--the-tiles-lists-after-inventorys-redesign-adr-093) ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "lists a row per lot at each place, soonest first, the expired on top, a lot’s places together" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "sorts the Lot view by Expires, the item, the place or the quantity, either way, and pages without skipping or repeating" ·
  [test](../../server/test/home.e2e-spec.ts) "opens, from each tile, as many rows as it counts, the late among them" ·
  [Help](../../client/src/help/guides/en/inventory.md#group-by-lot-lots) ·
  MC-313 · MC-311
- **The Lot view's counts are its rows, lots at each place, never
  codes:** Low stock, Expiring soon, Expired, Waiting for a cost and
  Details to add, each with the other filters on and its own off; no
  Out, since a code that is out keeps no lot. Its export is the same
  rows.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--group-by-item-or-lot-one-place-now) ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "counts each of the Lot view’s quick filters as the lots it shows, with the other filters on, and exports those rows" ·
  [Help](../../client/src/help/guides/en/inventory.md#what-each-count-counts-counts) ·
  MC-313
- **Details to add lists the lots not yet finished:** one whose expiry
  is not known yet, and one whose code was made here and whose
  supplier's lot is still to add, each pile at every place a row. Every
  read of a pile, a lot or a movement sends the lot's expiry and its
  supplier's lot.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--an-expiry-is-a-date-not-known-yet-or-none) ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "lists and counts Details to add as the lots it shows, each read and export with the lot’s expiry and supplier’s lot (ADR-094, R9)"
- **A code's opened row lists, with Include empty, its emptied piles
  too,** but not the emptied pile with no lot of a code that now tracks
  lots: its stock from before is in a lot. At one place chosen, a code
  whose only pile there is that one is not listed either. Each row says
  whether its code tracks lots, its own, never told by its piles.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "says whether a code was ever stocked here, and the day each emptied pile was emptied" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "leaves out, with Include empty, the emptied pile with no lot of a code that now tracks lots (ADR-094)" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "lists at one place, with Include empty, no code whose only pile there is the emptied one with no lot of a code that now tracks lots, and says each code’s own tracking (ADR-094)"
- **A place's name goes only to a reader who may see places;** the rest
  read the lots and their figures without it. Stock and Where it stands
  write it as its path, the places above it by name, its warehouse
  first, read for the page's rows alone (57a).
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--where-it-stands-on-the-items-page) ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "opens a code to its places and their lots, soonest first, a place’s name only for a reader who may see places" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "sends the places above each place, its warehouse first, on Stock and Where it stands" ·
  [Help](../../client/src/help/guides/en/inventory.md#read-the-stock-stock) ·
  MC-312
- **An export is the rows its list shows, with its filters, in the
  screen's words and the reader's language:** a status as Low, Out or
  Enough, a unit as "each", never a stored code; quantities and days
  stay data.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--how-it-behaves) ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "exports the rows the screen lists, with its filters, in the screen’s words and the reader’s language" ·
  [Help](../../client/src/help/guides/en/inventory.md#find-stock-find) ·
  MC-317
- **The Lot view's and Movements' exports write each lot's supplier's
  lot and its expiry beside its code,** each marked where it is still
  to add: Supplier's lot, the supplier's own for a code made here, or
  "Supplier's lot to add", empty for a printed code; Expiry, its day, or
  "Expiry to add", empty for a lot that does not expire.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--an-expiry-is-a-date-not-known-yet-or-none) ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "lists and counts Details to add as the lots it shows, each read and export with the lot’s expiry and supplier’s lot (ADR-094, R9)" ·
  [Help](../../client/src/help/guides/en/movements.md#export-the-list-export) ·
  MC-317 · MC-319
- **Every stock export writes a quantity as data without its padding
  zeros, never rounded:** `600`, not `600.0000`; `12.5` and `0.0001` as
  they are; a minus kept, `-5`; no grouping. Stock's, the Lot view's,
  Movements', Reorder's, Stock value's and the recall list's; the
  organization's full export keeps each as stored.
  [ADR-057, amended](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md#amendment-november-2026--inventorys-and-movements-sorts-adr-093) ·
  [test](../../server/test/exports.e2e-spec.ts) "writes every quantity without its padding zeros, 600, 12.5 and 0.0001, and money at its currency’s places" ·
  [test](../../server/src/common/export.spec.ts) "drops the padding zeros of a quantity, and money’s down to its currency’s places" ·
  MC-1558
- **Stock value's export writes each unit cost and value at the base
  currency's places, never fewer and never rounded:** a value stored
  `20.000000` as `20.00`, a unit cost of `0.012345` as it is.
  [ADR-057, amended](../adr/0057-lists-by-date-range-sorted-where-it-helps-exported-as-csv.md#amendment-november-2026--inventorys-and-movements-sorts-adr-093) ·
  [test](../../server/test/costs.e2e-spec.ts) "leaves equipment out of stock value and of what waits for a cost, though Inventory holds it" ·
  [test](../../server/src/common/export.spec.ts) "drops the padding zeros of a quantity, and money’s down to its currency’s places" ·
  MC-1558
- **Receiving an item still to come on a confirmed purchase asks which
  delivery it is first,** each order with what is still to come and when,
  and Not on an order; an order is received on its own line, so the order
  closes and Coming falls, never off it beside the order. The deliveries
  are Coming's purchases line by line (`GET /v1/orders/deliveries`, for
  whoever may see orders and receive on them); a reader without both
  receives as before.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--how-it-behaves) ·
  [test](../../server/test/deliveries.e2e-spec.ts) "lists each confirmed purchase still to come, the day expected first, and receiving on it lowers Coming" ·
  [test](../../server/test/deliveries.e2e-spec.ts) "lists none of another organization’s, and asks orders.view and orders.receive" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "asks which delivery it is from the page’s Receive stock, once such an item is chosen" ·
  [Help](../../client/src/help/guides/en/inventory.md#receive-stock-receive) ·
  MC-310

## Movements

- **Movements list newest first by when each was recorded, then by
  id,** or oldest first when asked, each page following on with no gap
  and no repeat; movements recorded together, as a shipment from two
  lots, keep one order on every page.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--movements-a-log-filtered-in-the-address-a-stock-card-for-one-code) ·
  [test](../../server/test/movements.e2e-spec.ts) "lists newest first by when each was recorded, then by id, and pages without repeating or skipping a row" ·
  [test](../../server/test/movements.e2e-spec.ts) "lists one order’s two movements of one quantity from two lots, each with its own lot, in one order on every page" ·
  [test](../../server/test/movements.e2e-spec.ts) "works each row’s balance back from today’s on hand, across every place and at one, the same on every page and either way" ·
  MC-306
- **Movements' filters are in the address, each by its id,** never a
  code, which can change: the item, place, lot, order and supplier
  return, the reason,
  and the days from and until, `until` the last day included, in the
  organization's days. A reload, a link and Back keep them; every filter
  that is set shows as a chip under the row, on a phone too: the item,
  the place, the lot, the order, the supplier return, the reason and the
  days, each chip's × clearing its own filter alone; a lot, an order and
  a supplier return each by its code or number though no movement listed
  carries it. The item, a lot, an order and a supplier return are chosen
  in one find box, Find an item, lot or order, which reads the top bar's
  lookup, its kinds by the reader's permissions, and offers items, lots,
  orders, supplier returns and lent records alone, a supplier return by
  ours or the supplier's number with its supplier and where it stands, a
  lent record by ours or the holder's number with its holder and where
  it stands (ADR-099, R10), never a run or a customer's return, the
  exact matches alone while any match, a lot by its code, its
  supplier's lot or a former code, the supplier's lot named on its
  option, a whole lot code, supplier's lot or former code its lot alone,
  and the close ones, a typo's, under Close matches only when none does:
  an item sets the item, a lot its item and the lot, an order the order,
  a supplier return the return, a lent record the record, "Lent record:
  LN-000012", In and Out kept as for an order, each
  then a chip, the box emptied; what is typed alone never filters. An archived code,
  which the item list does not hold, is named on its chip from its
  movements, and kept once a
  filter leaves none; one that neither the list nor a movement names,
  a discontinued code with nothing in the days chosen, by its own read
  under stock.view in the reader's organization, its chip and the
  no-result line saying "(discontinued)" when it is (133b); Show all movements clears every one in a single
  write and keeps the sort. On a phone the Filters sheet's Clear clears
  the sheet's own fields alone, the lot's and the order's chips kept.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../client/src/inventory/movements-page.test.tsx) "asks the list by the address’s keys, the lot and the order as chips" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "shows a chip for every filter set, each × clearing its own key" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "offers items, lots and orders in words, grouped, never a run or a return" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "sets a lot’s item and the lot by the keyboard, each a chip, the box emptied" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "sets an order by its option, its chip under the row; Escape closes the list" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "offers only the exact matches while any match exactly" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "offers the close matches under Close matches only when nothing matches exactly" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "offers a whole lot code alone; chosen, the box empties and the lot stays as its chip" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "offers a lot whose whole supplier’s lot is typed alone, naming it" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "offers a lot whose whole former code is typed alone, though another lot’s code starts with it" ·
  [test](../../client/e2e/movements-page.spec.ts) "Movements, Find an item, lot or order › a lot by the keyboard: its item and the lot, each a chip, a stock card; › an order: its chip" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "finds a supplier return, its supplier and where it stands; chosen, its chip, In and Out kept" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "finds a lent record, its holder and where it stands; chosen, its chip, In and Out kept" ·
  [test](../../client/e2e/movements-page.spec.ts) "Movements, Find an item, lot or order › a supplier return by the supplier’s number: its chip, In and Out; the ship back to its supplier, its undo a correction, each For the return; Reason › Returned to supplier (ADR-098, R8)" ·
  [test](../../server/test/lookup.e2e-spec.ts) "says an order's direction and how much of it has come, and neither for other kinds" ·
  [test](../../client/e2e/stock.spec.ts) "Stock, a lot’s Actions › Movements, Location › its shelf, then × Lot and × Item: Movements of the shelf alone, its chip left" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "names a lot no row carries, on its chip and in what no result names" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "names an order no row carries, on its chip and in what no result names" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "names a code the picker does not list from its rows, and keeps it when none match" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "names a discontinued code no row and no option names by its own read, said discontinued" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "names a code in use by its own read for a reader whose picker is empty, nothing added" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "never reads a code a row or the picker names" ·
  [test](../../server/test/movements.e2e-spec.ts) "reads one code by its id, its name, code, unit and whether in use, in its organization alone" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "clears every filter and chip in one write with Show all movements, the sort kept" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "clears the sheet’s own fields with its Clear, the lot and order chips kept" ·
  [test](../../client/e2e/movements-page.spec.ts) "Movements, every filter in the address: a reload keeps each, and the rows" ·
  [test](../../client/e2e/movements-page.spec.ts) "Movements, a filter on, Show all movements: every filter and chip cleared in one address write; Back leaves Movements" ·
  [Help](../../client/src/help/guides/en/movements.md#find-a-movement-find) ·
  MC-320 · MC-909
- **A movement is one row on every screen that lists one:** the item's
  name with today's code and type, "was" the code it was recorded under
  where that differs, the change with its unit, the reason, the lot with
  its expiry, the document it was for and who did it, the same cells on
  Movements, the item's Latest movements and an order's Receipts. The
  reason reads in the same words in the row, the Reason filter and its
  chip, the export and the Activity log, each with its capital where it
  stands alone (136a): Received, Shipped, Moved, Corrected, Made, Used in
  a run, Sampled and Returned, never the Activity log's old Receipt or
  Shipment; a correction's detail, Miscount, Damaged, Expired, Lost or
  Found in Correct the count's Why, after a colon in lower case,
  "Corrected: found", as a reason is inside the no-result line. A voided
  shipment's goods back read "Corrected: shipment voided" in the
  reader's language, the rows stored in English before November 2026
  too (#647).
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../server/test/movements.e2e-spec.ts) "lists each movement as one row: today’s code and the one it was recorded under, the lot, each place by its path" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "names the item first, its code and type grey under it, and reads the change with its unit" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "keeps a changed code’s old one under today’s" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says a reason in the boards’ words, a correction’s detail after it" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "offers each reason in the boards’ words" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says a reason with its capital in French, its detail in lower case" ·
  [test](../../client/src/inventory/move-stock-dialog.test.tsx) "offers each Why with its capital" ·
  [test](../../client/src/products/where-it-stands.test.tsx) "lists the code’s latest movements as a stock card, with All movements of the code" ·
  [test](../../server/test/movements.e2e-spec.ts) "exports each reason in the screen’s words with its detail, and an end outside the warehouse in words" ·
  [test](../../server/test/movements.e2e-spec.ts) "reads a voided shipment’s goods back by their key, one stored as English text too, in each language’s words (#647)" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says a voided shipment’s goods back in Chinese, never in English" ·
  [test](../../server/src/core/audit/audit-words.spec.ts) "reads the reason in Movements’ words, in each language" ·
  [Help](../../client/src/help/guides/en/movements.md#find-a-movement-find) ·
  MC-320 · MC-R105
- **A row from before a lot's code was corrected says the code the lot
  had then,** "was {code}" under the lot, each lot of a lot change its
  own, as a changed item code reads; a row after the correction, or of a
  lot never corrected, says nothing more. The code then is read for the
  page's rows alone, and the export keeps today's code.
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#a-lots-former-codes) ·
  [test](../../server/test/movements.e2e-spec.ts) "says the code each lot had when a row was made, where a correction changed it since, an older row the older code (ADR-094 amended, M1a)" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says under a lot the code it had when the row was made, where it was corrected since" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says it under each lot of a lot change that had another code then" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says nothing more under a lot whose code is as it was" ·
  [test](../../client/e2e/movements-page.spec.ts) "Movements, a lot whose code was corrected: its row from before says “was {code}” under the lot, the row after does not" ·
  [Help](../../client/src/help/guides/en/movements.md#find-a-movement-find) ·
  MC-911
- **Show 25 more adds the next movements below, and failing keeps the
  rows, with Try again;** Back from a row past the first page reads those
  pages again before they show, its row in focus.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../client/src/inventory/movements-page.test.tsx) "finds the rows shown and the link left by on Back after Show 25 more" ·
  [test](../../client/e2e/movements-page.spec.ts) "Movements, Show 25 more: the next movements below; failing, the rows kept with Try again; Back from a row past the first page, those pages read again, focus on its row" ·
  [Help](../../client/src/help/guides/en/movements.md#find-a-movement-find) ·
  MC-323
- **One code reads as a stock card: In, Out and the balance after each
  movement.** Across every place, what arrived is In and what left is
  Out, and a move between two of its places is neither, so the balance
  holds: its row says how many moved once, across In and Out, in grey,
  "moved 20 each, counted in neither", on a phone's card too, and the
  sums leave it out; with a place chosen, that place alone, a move out of it Out;
  with a lot chosen, that lot alone, and with a place too, that lot
  there. A lot change is neither for the code, at its place too; with a
  lot chosen, it is Out of the lot it leaves and In to the lot it
  enters. The balance is today's on hand, less what moved after the
  row. With a reason or an order chosen, rows keep In and Out but no
  balance, since they leave movements out. Several items at a place
  alone ask for one item to see the balance; with an order chosen they
  never do, since one item would bring no balance.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#decided-before-building) ·
  [test](../../server/test/movements.e2e-spec.ts) "works each row’s balance back from today’s on hand, across every place and at one, the same on every page and either way" ·
  [test](../../server/test/movements.e2e-spec.ts) "counts a lot’s balance alone, and that lot at one place" ·
  [test](../../server/test/movements.e2e-spec.ts) "gives one code’s date range its opening, In, Out and closing; a reason or an order keeps In and Out alone" ·
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "keeps the stock card’s balance, a lot change in neither In nor Out, and counts it In for the lot (R16)" ·
  [test](../../client/e2e/movements-page.spec.ts) "Movements, Item › E2E Vitamin C: In · Out · Balance replace Change; ?variantId=; Back leaves Movements" ·
  [test](../../client/e2e/movements-page.spec.ts) "Movements, one item, Reason › Shipped: Balance, Opening and Closing go; In and Out stay, with “Balance counts every reason” and Clear Reason" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says a move counted in neither once across In and Out, Balance as it was" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says a move counted in neither on its card in its row’s words" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says to choose one item while every item is listed at a place" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says nothing of Balance with an order chosen, at a place or not" ·
  [Help](../../client/src/help/guides/en/movements.md#read-one-code-like-a-stock-card-card) ·
  MC-319
- **Several items read each row's Change, signed as the list counts
  it:** what came in with its plus, what went out with its minus; with a
  place chosen, a move onto it In and a move off it Out; across every
  place, a move between two places neither, which the screen says in
  words, "moved 20 each", never a bare number, and the export writes
  unsigned. The screen and the export read the one sign the server works
  out, so they never differ.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#decided-before-building) ·
  [test](../../server/test/movements.e2e-spec.ts) "signs a move off the place chosen with its minus, the same on the list and in its export" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "signs a move off the place chosen with its minus, as its export does" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says how many a move between two places moved across every place, never a bare number" ·
  [Help](../../client/src/help/guides/en/movements.md#find-a-movement-find) ·
  MC-320
- **A date range for one code opens and closes: Opening, In, Out,
  Closing,** Closing the Opening plus In less Out, and a range ending
  today, or after it, closing at today's on hand, dated today, on the
  screen as in the export. With a reason chosen, In and Out
  alone. Never for several items, whose units differ.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#decided-before-building) ·
  [test](../../server/test/movements.e2e-spec.ts) "gives one code’s date range its opening, In, Out and closing; a reason or an order keeps In and Out alone" ·
  [test](../../client/e2e/movements-page.spec.ts) "Movements, one item, When › This month: ?from= and ?until= in the organization’s days; the period line, Opening, In, Out and Closing; Back leaves Movements" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "dates Closing today while the range runs past it, Opening as it was" ·
  [Help](../../client/src/help/guides/en/movements.md#read-one-code-like-a-stock-card-card) ·
  MC-319
- **When's periods are the organization's days, both included:** Today;
  This week from Monday, This month, Last 30 days and This year, each
  ending today; Last month whole. Today is the organization's, by its
  time zone, never the browser's (135a); the days are counted on the
  calendar, never by taking hours away, so Last 30 days on 20 November
  starts at midnight on 22 October whatever the clocks did between; a
  week starts on Monday for every reader and language, as ISO 8601 has
  it (137a). Choose dates… takes either end alone.
  A code's All movements of…, under Where it stands, opens on this
  month, so its four figures show at once.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#decided-before-building) ·
  [test](../../client/src/inventory/when-menu.test.tsx) "offers each period with its own days, a period that holds today ending today, then Choose dates… and Any time at its foot" ·
  [test](../../client/src/inventory/when-menu.test.tsx) "WhenMenu, in the organization’s days wherever the browser is" ·
  [test](../../client/src/lib/date-range.test.ts) "starts a week on Monday, a Sunday’s on the Monday before, across a month and a year" ·
  [test](../../client/src/lib/date-range.test.ts) "counts calendar days across a change of clocks, each beginning at midnight in the organization’s zone" ·
  [test](../../client/src/products/where-it-stands.test.tsx) "lists the code’s latest movements as a stock card, with All movements of the code" ·
  [test](../../client/e2e/movements-page.spec.ts) "The item’s page, Latest movements, All movements of E2E-VITC: ?variantId=, Movements, one item; Back, the item’s page" ·
  [Help](../../client/src/help/guides/en/movements.md#find-a-movement-find) ·
  MC-320
- **Movements' export is the screen's columns, oldest first, one value
  to each, then what a row keeps beyond them:** When to the second on
  the organization's clocks, its header naming the place its time zone
  is named for, "When (Vancouver time)", in Chinese by ICU's short
  generic name, the city in Chinese and the same in every season,
  "时间（温哥华时间）" (134b); Code; Recorded as, the code a
  row was recorded under where it differs from today's; Item; In, Out
  and Balance where the list has them, else Change, and the stock card's
  Moved between Out and Balance, filled on a move counted in neither
  alone, a lot change's too; Unit, Reason; Reason code, the reason's
  stable code (receipt, shipment, transfer, adjustment, production,
  consumption, sample, return or lot_change), never translated, so
  exports in two languages can be put together (138b); From,
  To, Lot, To lot, the lot a lot change puts the stock into, empty on
  every other movement, Supplier's lot, Expiry, For and By; Email, the
  person's; and the note last, as typed. One code's range starts with its opening balance and ends
  with its closing, each by its day, beside the range's In and Out.
  Reason in the screen's words with its detail, "Corrected: found", a
  lot change as its action, "Moved to another lot" (ADR-094, U1). From
  and To, each place by its whole path, or an end outside the warehouse
  in the screen's words, supplier, customer, run, sample, counted in or
  counted out, only for a reader who may see places, else no such
  columns; a receipt's From its partner by name, as the reader may see
  it, or with none by why it came, opening stock, customer for stock
  brought back, other, else supplier, as Movements' From → to reads it
  (ADR-094, D3, amending 82a), where a why that a tab opened before a
  deploy does not know yet reads —, never supplier (D4); For, the document or a sample's
  recipient, as the reader may see it, never a receipt's partner.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#decided-before-building) ·
  [test](../../server/test/movements.e2e-spec.ts) "exports one code’s stock card oldest first, its opening first and its closing last" ·
  [test](../../server/test/movements.e2e-spec.ts) "exports when to the second in the organization’s zone, the code a row was recorded under, By’s email and the note" ·
  [test](../../server/src/common/today.spec.ts) "names the city in Chinese by ICU, and from the id in English and French" ·
  [test](../../server/test/movements.e2e-spec.ts) "exports each reason in the screen’s words with its detail, and an end outside the warehouse in words" ·
  [test](../../server/test/movements.e2e-spec.ts) "exports each reason’s code after its words, the same in every language" ·
  [test](../../server/test/movements.e2e-spec.ts) "exports what the reader may see: no From or To for Sales, a run’s For empty" ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "lists and counts Details to add as the lots it shows, each read and export with the lot’s expiry and supplier’s lot (ADR-094, R9)" ·
  [test](../../server/test/lot-changes.e2e-spec.ts) "reads a lot change’s second lot back on Movements, Out of the first and In to the second, and the other lot in each lot’s cost history (R20)" ·
  [test](../../client/e2e/movements-page.spec.ts) "a Sales reader: no From → to and no place named; a link with ?locationId= reads Everywhere; the export without From and To; a lot’s page with no shelf" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "starts a receipt with a detail this tab does not know at —, never supplier (D4)" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "names who it came from, a partner of this organization alone, on the movement and as its export’s From, For staying the document’s (D3)" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "starts a receipt at the partner it came from, a link, For reading — (D3)" ·
  [Help](../../client/src/help/guides/en/movements.md#export-the-list-export) ·
  MC-319 · MC-331 · MC-333
- **A movement names its places only to a reader who may see places,**
  each by its path, its warehouse first; the rest get each place's id
  alone, so a row still reads as in, out or between.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../server/test/movements.e2e-spec.ts) "lists each movement as one row: today’s code and the one it was recorded under, the lot, each place by its path" ·
  [test](../../server/test/movements.e2e-spec.ts) "names no place to a reader without locations.view, each place’s id kept" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "has no From → to for a reader without locations.view (96a)" ·
  [test](../../client/e2e/movements-page.spec.ts) "a Sales reader: no From → to and no place named; a link with ?locationId= reads Everywhere; the export without From and To; a lot’s page with no shelf" ·
  [Help](../../client/src/help/guides/en/movements.md#correct-a-mistake-correct) ·
  MC-3319
- **A reader without locations.view is told why no place is named,
  once a page, where the places would be:** "Warehouses, zones and bins
  are hidden: your role can't see them. An Owner or Admin can change
  that.", in the role editor's words for the permission. On Movements
  above the list; on a lot's page under Where it is now; on the item's
  page in Where it stands' first card with stock; on Stock, where a
  code not tracked by lot opens to it in place of a row of "—" for each
  place.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says once why places are hidden for a reader without locations.view, never for one with it" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "names each place where it is now by its whole path, or sums it for a reader without places" ·
  [test](../../client/src/products/where-it-stands.test.tsx) "says once why places are hidden, for a reader without locations.view" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "opens a code not tracked by lot to why its places are hidden, for a reader without places" ·
  [test](../../client/e2e/movements-page.spec.ts) "a Sales reader: no From → to and no place named; a link with ?locationId= reads Everywhere; the export without From and To; a lot’s page with no shelf" ·
  MC-220 ·
  MC-312 ·
  MC-320 ·
  MC-904
- **A movement names the document it was for only to a reader who may
  see it:** the order it was received, shipped or returned on with
  orders.view, the run with production.view (55a).
  [ADR-093](../adr/0093-inventory-and-movements.md) ·
  [test](../../server/test/stock-grouped.e2e-spec.ts) "names the order each movement was received or shipped on, for a reader who may see orders" ·
  MC-305
- **A sample reads like a shipment:** its From → to ends "sample" in
  grey, never "—", and its For names the recipient Send sample
  recorded, a link to the partner, only to a reader who may see
  partners; "—" for anyone else, and when none was recorded. Its
  export's To writes "sample", and its For the recipient's name by the
  same permission.
  [ADR-093](../adr/0093-inventory-and-movements.md) ·
  [test](../../server/test/movements.e2e-spec.ts) "ends a sample at “sample” and names its recipient for a reader who may see partners, on the list and in its export" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "ends a sample at “sample” and links the recipient it was for (125)" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "says — for a sample whose recipient was not recorded, or is not the reader’s to see (125)" ·
  MC-320
- **An order's movements are what was received, shipped and returned on
  it,** a voided shipment's reversal among them, and only for a reader
  who may see orders: the rest are refused, in their words, before
  anything is read, since the answer alone would say which movements
  belong to it.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../server/test/movements.e2e-spec.ts) "lists an order’s movements alone: a purchase’s receipts, a sale’s shipments, their voids and its returns" ·
  [test](../../server/test/movements.e2e-spec.ts) "refuses an order’s movements to a reader without orders.view, on the list and its export" ·
  MC-321
- **A purchase's Receipts are for whoever may see the order,** its own
  read under orders.view, stock.view or not (102a): When, Item,
  Received, Lot and By, read as Movements lists the order's receipts;
  Where only with locations.view (96a); All movements of the order only
  with stock.view, as Movements needs.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../server/test/movements.e2e-spec.ts) "lists a purchase’s receipts under orders.view alone, Where only with locations.view" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "lists a purchase’s receipts by its order, with All movements of it" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "lists a purchase’s receipts without stock.view, with no Where and no All movements" ·
  [test](../../client/e2e/movements-page.spec.ts) "The order’s page, Receipts, All movements of PO-…: ?orderId=, a chip; In and Out, no balance; Back, the order’s page" ·
  [Help](../../client/src/help/guides/en/orders.md#receive-a-purchase-receive) ·
  MC-321
- **A lot's page leads to its item and to its movements, each only for
  a reader who may open that page:** the item's name links to the
  item's page with products.view, and reads as text without it; All
  movements of this lot, with stock.view, opens Movements on its item
  and that lot, so the stock card counts the lot, and with no days, so
  it reads the lot's whole life from its receipt, as a lot's Actions ›
  Movements on Stock does (132b).
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "links its item and All movements of this lot, each for whoever may open it" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "opens a Lot view row’s Movements on the lot’s whole life, no days" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "carries its item’s variant and product, for the links to them" ·
  [Help](../../client/src/help/guides/en/lots.md#read-a-trace-read) ·
  MC-902
- **A link's place or order that its reader may not use is ignored on
  Movements,** as Stock's address is: a place without locations.view,
  or one no stock can sit at, reads every place; an order without
  orders.view, every movement, with no chip, so it is never asked.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../client/src/inventory/movements-page.test.tsx) "reads a place a reader may not see as Everywhere, never asking it" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "reads an order a reader may not see as every movement, with no chip" ·
  [test](../../client/e2e/movements-page.spec.ts) "a reader without orders.view: a link with ?orderId= reads every movement, with no chip" ·
  [test](../../client/e2e/movements-page.spec.ts) "a Sales reader: no From → to and no place named; a link with ?locationId= reads Everywhere; the export without From and To; a lot’s page with no shelf" ·
  [Help](../../client/src/help/guides/en/movements.md#correct-a-mistake-correct) ·
  MC-320
- **A ship back reads Returned to supplier, under a Reason of its own,**
  its For the supplier return and its partner the supplier, for a reader
  who may see orders and partners; its undo is a correction, "Corrected:
  ship back undone", naming the same return. A return's movements, its
  ship back and the undo, are found by the return, and a purchase's
  movements hold its returns'; a reader without orders.view is refused
  either, as an order's. On the page and in the export alike the ship
  back's To is the supplier by name, "supplier" where the reader may
  not see partners, and its For the return's number; the undo's For is
  the return too, never the supplier. With no From → to, for a reader
  without locations.view, the supplier follows the reason, "Returned to
  supplier · to Pacific Extracts", as a receipt's partner does. A lot's
  cost history names the two in the same words, never Other change or
  Counted in.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "lists a ship back under its own reason and its return, names the return and its supplier, and finds both rows by the return or the purchase" ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "exports a ship back to its supplier, For its return, and its undo in words" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "reads a ship back as Returned to supplier, to its supplier, For its return; its undo as Corrected: ship back undone, For the return (ADR-098)" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "reads a ship back undone as a correction For its return, never its supplier (ADR-098)" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "names a ship back’s supplier after its reason for a reader with no From → to (S7; ADR-098)" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "puts each lot back on the shelf it left, Returned falling, the return open again with its ship back kept" ·
  [test](../../client/src/costs/lot-cost-panel.test.tsx) "names a ship back and its undo as Movements does, and a late cost back with its stock as coming in" ·
  MC-4404 ·
  MC-4411

## A lot's trace

- **A lot's recall list is everyone who received it, anything made
  from it, or any lot its stock moved into,** through as many runs and
  moves as lead there, each row under the lot they received, with how
  much was shipped, sampled and returned and the day it first left; its
  export is the same rows, each lot's supplier's lot after its code, in
  the reader's language, for a reader with stock.view. A row is also
  the code its lot had when each movement was recorded, the code on
  the boxes: stock that left before the lot's code was corrected is a
  row of its own, its Through lot cell on the page "shipped as …",
  after the link where it came through another lot, and its export's
  Lot cell today's code then "(shipped as …)"; an order shipped before
  and after is two rows adding up to what one said; a return is counted
  under the code its boxes left under, the latest shipment of the lot
  on its order before it, never the code on the day it came back; a lot
  never corrected reads as before.
  [ADR-044, amended](../adr/0044-lot-trace.md#amendment-november-2026--the-recall-lists-export-and-a-lots-expired-days-adr-093) ·
  [ADR-044, amended again](../adr/0044-lot-trace.md#amendment-november-2026--the-trace-follows-a-move-between-lots-and-one-rule-for-the-lot-search-adr-094) ·
  [ADR-044, amended for a former code](../adr/0044-lot-trace.md#amendment-november-2026--a-lot-found-by-its-former-code-and-a-recall-that-names-the-code-on-the-boxes-adr-094s-amendment-665) ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "splits a recipient’s row by the code the stock left under, saying it on the page and after today’s code in the export (E3a, F1)" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "counts a return under the code its shipment left under, not the code on the day it came back (review 76)" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "says “shipped as” in Through lot for what left before a correction, a row a code" ·
  [test](../../client/e2e/lots-at-receipt.spec.ts) "Edit lot details, Save, the code changed: one write; the message names both codes, with Open the lot; Stock, the lot reading “was”; its page, “was” by its title, Former codes and “shipped as” in Who received it (R9)" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "follows an ingredient through the batch to everyone who received it" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "exports the recall list as Who received it lists it, in the reader’s words" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "lists on the first lot’s recall list a customer who received only the second lot, with the lot it came through, on the page and in the export (R21)" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "follows a chain of three moves and a move back, each lot once, the recall list naming each lot’s supplier’s lot (R21)" ·
  [Help](../../client/src/help/guides/en/lots.md#read-a-trace-read) ·
  MC-906 · MC-908 · MC-911
- **A corrected lot says so on its page:** "was {code}", its newest
  former code, beside its title, and Former codes under it lists every
  one, newest first, with Used until, Changed by and Why; a lot never
  corrected shows neither. Trace a lot's list says "was {code}" under
  the code of a lot found by a former code.
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#a-lots-former-codes) ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "lists every former code on the lot’s page, newest first, with until when, who and why, and finds the lot by any of them (R9, R10)" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "says the latest beside its title and lists every one under Former codes: until when, who and why" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "says nothing of former codes for a lot never corrected" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "says the former code a match was found by under its code" ·
  [test](../../client/e2e/lots-at-receipt.spec.ts) "Edit lot details, Save, the code changed: one write; the message names both codes, with Open the lot; Stock, the lot reading “was”; its page, “was” by its title, Former codes and “shipped as” in Who received it (R9)" ·
  [Help](../../client/src/help/guides/en/lots.md#read-a-trace-read) ·
  MC-911
- **A move between lots is followed as the same stock:** Made from and
  Went into list a lot its stock moved from or into as many runs away
  as the lot it moved with, through the same run; a move alone is no
  step, and each lot is listed once, a move back included.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "lists on the first lot’s recall list a customer who received only the second lot, with the lot it came through, on the page and in the export (R21)" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "follows a chain of three moves and a move back, each lot once, the recall list naming each lot’s supplier’s lot (R21)" ·
  MC-908
- **Where a lot came from is each way stock came into it:** a receipt,
  with its order and supplier, or with none, why it came and from whom;
  a run that made it, with its licence; a move from another lot, naming
  that lot; and for the lot that took an item's stock, the stock on
  hand when lot tracking started and stock back from before it, which
  name none.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "lists on the first lot’s recall list a customer who received only the second lot, with the lot it came through, on the page and in the export (R21)" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "says where a start lot came from: the stock on hand when lot tracking started, and stock back from before it (R21, Q4a)" ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "names who a receipt with no order came from and why, and an order’s supplier by its partner (ADR-094, E2)" ·
  [Help](../../client/src/help/guides/en/lots.md#read-a-trace-read)
- **Where it is now names each place by its whole path, its warehouse
  first, only to a reader with locations.view;** the rest read the
  lot's usable and not usable, two sums from the server, and no place's
  name, code or path. Usable is at a place available while the lot has
  not expired by the organization's today; what runs were issued is
  counted by item, never by lot.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "names each place where it is now by its path, only to a reader with locations.view" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "names each place where it is now by its whole path, or sums it for a reader without places" ·
  [test](../../client/e2e/movements-page.spec.ts) "a Sales reader: no From → to and no place named; a link with ?locationId= reads Everywhere; the export without From and To; a lot’s page with no shelf" ·
  [Help](../../client/src/help/guides/en/lots.md#read-a-trace-read) ·
  MC-904
- **Where it is now lists the lots its stock moved on to,** by moves
  alone, any number of hops, each with all it holds now, read as Where
  it is now reads the lot itself, stock it held before the move too: a
  recall reaches more, never fewer. A lot reached through a run is in
  Went into instead, and one emptied since is listed holding nothing.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lot-trace.e2e-spec.ts) "lists the lots its stock moved on to, by moves alone and any number of hops, with all each holds now, a place named only with locations.view (S9)" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "lists the lots its stock moved on to under Where it is now, each a link with all it holds, by place or summed for a reader without places (S9)" ·
  MC-908
- **What went back to its supplier is a line of its own on the trace,**
  of the lot and of every lot its stock moved on to: the supplier
  return, its supplier, the lot and how much left, less what an undo
  brought back, with the day it left. It is never among the recipients
  a recall reaches, nor in the recall list; a ship back undone whole
  leaves no line. The page writes it under Who received it, "Back to its
  supplier · Pacific Extracts · SR-000007 — 12 each", the lot it went
  through where not this one; with no recipient, the section says
  nothing reached a customer, what left went back to its supplier.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [test](../../server/test/supplier-return-reads.e2e-spec.ts) "shows what went back to its supplier on a line of its own, never among the recipients nor in the recall list, and none once undone" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "says what went back to its supplier on a line of its own under Who received it, never counted among them (ADR-098)" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "says none reached a customer where all that left went back to its supplier, the return and supplier as text for whoever may not open them (ADR-098)" ·
  [test](../../client/e2e/lots-at-receipt.spec.ts) "A lot’s page, 12 of it shipped back to its supplier: Back to its supplier on a line of its own under Who received it, never among it; its return a link to its page; Back, the lot’s page (ADR-098, R8)" ·
  MC-4404 ·
  MC-4411

## Where it stands

- **Where it stands lists an item's codes, the out first, then the low,
  each with its figures from the one read and the lines behind them:**
  Held's confirmed sales, the earliest confirmed first, each with what it
  wants, holds and is short; Coming's purchases, the sooner first, and
  its runs; and each place with its lots, soonest first. The lines add
  up to the figures.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--where-it-stands-on-the-items-page) ·
  [test](../../server/test/code-figures.e2e-spec.ts) "stands an item’s codes the low first, each figure with the lines behind it" ·
  [test](../../server/test/code-figures.e2e-spec.ts) "gives Inventory’s and Reorder’s routes the same figures for one code" ·
  [Help](../../client/src/help/guides/en/items.md#where-it-stands-stands) ·
  MC-219
- **Buy or Make on Where it stands orders what Reorder suggests for the
  code:** bought or made as its reorder point says, the quantity
  Reorder's own row reads; none for a code with no point, and 0 when it
  is not low or a draft covers it already.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--where-it-stands-on-the-items-page) ·
  [ADR-085](../adr/0085-low-stock.md#decision--a-reorder-point-per-item-bought-or-made-with-a-rule-for-how-much) ·
  [test](../../server/test/code-figures.e2e-spec.ts) "stands an item’s codes the low first, each figure with the lines behind it" ·
  [Help](../../client/src/help/guides/en/items.md#where-it-stands-stands) ·
  MC-219
- **Where it stands is sent only to a reader with stock.view,** and the
  others are refused in their own words, naming whom to ask.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--where-it-stands-on-the-items-page) ·
  [test](../../server/test/code-figures.e2e-spec.ts) "sends Where it stands only to a reader with stock.view, refused in their words" ·
  [Help](../../client/src/help/guides/en/items.md#where-it-stands-stands) ·
  MC-220
- **Each part beyond the figures goes only to a reader who may see it,
  the number kept:** places by name with locations.view, else the usable
  lots alone, adding up to usable, the not usable one line; Held's sales
  and Coming's purchases with orders.view, else how many orders wait;
  Coming's runs with production.view.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--where-it-stands-on-the-items-page) ·
  [test](../../server/test/code-figures.e2e-spec.ts) "leaves out places without locations.view: the usable lots alone, adding up to usable" ·
  [test](../../server/test/code-figures.e2e-spec.ts) "leaves out the sales and purchases without orders.view, the number of orders kept" ·
  [test](../../server/test/code-figures.e2e-spec.ts) "leaves out the runs without production.view" ·
  [test](../../client/src/products/where-it-stands.test.tsx) "names whom to ask for Buy, and lists the usable lots without places" ·
  [Help](../../client/src/help/guides/en/items.md#where-it-stands-stands) ·
  MC-219 · MC-220
- **Latest movements are each code's five newest, as Movements lists the
  code:** the same rows, In, Out and the balance after each, the newest's
  balance its on hand, each part by the reader's sight as there.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../server/test/code-figures.e2e-spec.ts) "lists each code’s five newest movements as Movements lists the code, the newest’s balance on hand" ·
  [test](../../client/src/products/where-it-stands.test.tsx) "lists the code’s latest movements as a stock card, with All movements of the code" ·
  [test](../../client/e2e/movements-page.spec.ts) "The item’s page, Latest movements, All movements of E2E-VITC: ?variantId=, Movements, one item; Back, the item’s page" ·
  [Help](../../client/src/help/guides/en/items.md#where-it-stands-stands) ·
  MC-219
- **Items counts items, Reorder and Home count codes:** Items' Low stock
  is the items among Reorder's low and out codes, and Home's Low stock is
  Reorder's count.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--items-stock-from-the-same-count-21a) ·
  [test](../../server/test/code-figures.e2e-spec.ts) "counts Low stock as items on Items and as codes on Reorder and Home, one number each" ·
  [test](../../server/test/code-facts-counts.e2e-spec.ts) "counts an item once in Items’ Low stock however many of its codes are low, where a kept row is a code’s (16a, E9)" ·
  [Help](../../client/src/help/guides/en/inventory.md#what-each-count-counts-counts) ·
  [Help](../../client/src/help/guides/en/items.md#what-a-row-shows-rows) ·
  MC-218 · MC-316

## Reorder

- **Reorder lists every code with a reorder point, the low first,** the
  furthest below its point as a share of it first, then the rest by
  code; sorted by the suggested order when asked, most first unless
  asked otherwise, the list's own order breaking its ties, page after
  page. The screen asks for the suggested order, most first, unless
  Status, Low first, is chosen. Its export is the same rows, in that order, its status, Bought
  or made, How much to order and unit in the screen's words in the
  reader's language.
  [ADR-085](../adr/0085-low-stock.md#decision--a-reorder-point-per-item-bought-or-made-with-a-rule-for-how-much) ·
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--reorder-buying-and-making-what-is-short) ·
  [test](../../server/test/reorder-points.e2e-spec.ts) "puts the low first, the furthest below its point as a share of it first, then the rest by code" ·
  [test](../../server/test/reorder-points.e2e-spec.ts) "sorts by the suggested order, most first unless asked, the list’s own order breaking ties, page after page" ·
  [test](../../server/test/reorder-points.e2e-spec.ts) "writes the list as CSV, filtered as asked, with headers in the reader’s language, and records it" ·
  [test](../../client/src/inventory/reorder-points-tab.test.tsx) "opens sorted by the suggested order, most first; its header turns it, and Status puts Low first" ·
  [Help](../../client/src/help/guides/en/inventory.md#order-or-make-what-is-low-order) ·
  MC-4202 · MC-4203
- **Reorder says how many codes it lists, always:** "4 codes" once every
  one is shown, and beside Show 50 more how many of how many; no row
  number; Back after Show 50 more reads the codes shown again, focus on
  the row left from.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../client/src/inventory/reorder-points-tab.test.tsx) "counts its codes once every one is shown, and Back after Show 50 more finds them" ·
  [Help](../../client/src/help/guides/en/inventory.md#where-an-item-stands-position) ·
  MC-323
- **A row opens by Who waits, which counts the orders waiting:** the
  confirmed sales whose lines its Still needed sums, "Who waits · 2
  orders", by each language's plural; a sale shipped in full or closed
  short waits no more. Still needed and Held keep their names (107a).
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#amendment-november-2026--movements-branch-before-building) ·
  [test](../../server/test/reorder-points.e2e-spec.ts) "counts on each row the confirmed sales still needing it" ·
  [test](../../client/src/inventory/reorder-points-tab.test.tsx) "says on each row who waits, in words, by the plural" ·
  [Help](../../client/src/help/guides/en/inventory.md#where-an-item-stands-position) ·
  MC-4204
- **An opened row names its places only to a reader who may see
  places;** the rest read its usable as one total, with what was left
  out as expired or issued in all.
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--where-it-stands-on-the-items-page) ·
  [test](../../server/test/reorder-points.e2e-spec.ts) "names no place to a reader without locations.view: the row’s usable stands alone" ·
  [Help](../../client/src/help/guides/en/inventory.md#where-an-item-stands-position) ·
  MC-4204
- **An opened row names what is lent beside what is expired or issued,
  never counting it toward reorder:** "12 left out as lent, the first
  due back Dec 14", the first day expected back among the records still
  holding it; once that day has passed, "late back since Dec 14", so a
  buyer never reads a past day as goods already back. Its usable, its
  position and Stock's export are as they were.
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--lent-is-a-part-of-not-usable-each-part-with-its-quantity-d3a-646) ·
  [test](../../server/test/lent-stock-reads.e2e-spec.ts) "names lent stock left out on Reorder’s opened row with the first day it is due back, late once that day has passed; the row’s usable and position as before (S4a, S7a)" ·
  [test](../../client/src/inventory/reorder-points-tab.test.tsx) "names lent stock left out beside expired, with the first day it is due back, and late back since that day once it has passed (ADR-099, S4a, S7a)" ·
  MC-4623

## What confirmed sales hold

- **A confirmed sale holds usable stock, the earliest confirmed first;
  the last goes short.** Each line holds what is left after every
  earlier-confirmed line, up to what it still needs to ship; what it
  needs beyond that is backordered. Holds are worked out on every read,
  never stored.
  [ADR-045](../adr/0045-reservations.md#decision--first-confirmed-first-held) ·
  [ADR-045, amended](../adr/0045-reservations.md#amendment-november-2026--free-from-usable-stock-adr-093) ·
  [test](../../server/test/reservations.e2e-spec.ts) "holds for the earliest confirmed first, and backorders the rest" ·
  [test](../../server/test/reservations.e2e-spec.ts) "holds for the earliest confirmed first from usable stock, and the last goes short" ·
  [Help](../../client/src/help/guides/en/inventory.md#words-youll-meet-words) ·
  MC-607
- **Free is usable less held, never below 0.**
  [ADR-045, amended](../adr/0045-reservations.md#amendment-november-2026--free-from-usable-stock-adr-093) ·
  [test](../../server/test/reservations.e2e-spec.ts) "leaves an expired lot, an issued quantity and a place not available out of Free, each said beside On hand" ·
  [Help](../../client/src/help/guides/en/inventory.md#words-youll-meet-words) ·
  MC-607
- **Stock at a place not available holds nothing.** Moving held stock
  into quarantine leaves the orders after it short.
  [ADR-042](../adr/0042-samples-and-stock-that-is-not-for-sending.md#decision--unavailable-locations-hold-stock-that-is-not-for-sending) ·
  [test](../../server/test/reservations.e2e-spec.ts) "does not count stock at an unavailable location" ·
  [Help](../../client/src/help/guides/en/inventory.md#words-youll-meet-words) ·
  MC-312
- **Confirming a sale never refuses for lack of stock:** the line holds
  what there is, and the rest is backordered.
  [ADR-045](../adr/0045-reservations.md#decision--confirm-anyway-when-short) ·
  [test](../../server/test/reservations.e2e-spec.ts) "confirms an order there is no stock for" ·
  [Help](../../client/src/help/guides/en/inventory.md#words-youll-meet-words) ·
  MC-607
- **A hold ends when its line ships, is closed short, or its order is
  cancelled,** and the orders after it hold what it leaves.
  [ADR-045](../adr/0045-reservations.md#decision--computed-never-stored) ·
  [test](../../server/test/reservations.e2e-spec.ts) "releases a hold when its order is cancelled" ·
  [test](../../server/test/reservations.e2e-spec.ts) "frees stock for others once an order ships"

## Taking stock

- **A sale's shipment may take its own hold and the usable stock nobody
  holds, never another order's hold.**
  [ADR-045](../adr/0045-reservations.md#decision--enforced-where-stock-leaves-or-is-committed) ·
  [test](../../server/test/reservations.e2e-spec.ts) "lets an order ship its own hold, but not another order" ·
  [Help](../../client/src/help/guides/en/inventory.md#if-something-is-refused-refused) ·
  MC-609
- **A hand-out, a one-off shipment, a run's release and its top-up at
  close take only usable stock nobody holds.**
  [ADR-045](../adr/0045-reservations.md#decision--enforced-where-stock-leaves-or-is-committed) ·
  [test](../../server/test/reservations.e2e-spec.ts) "refuses a sample or one-off shipment of held stock" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses a top-up of stock a confirmed sale holds" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/inventory.md#if-something-is-refused-refused) ·
  MC-609
- **Taking stock that is expired or issued to a run, when another order
  needs the usable, is refused,** saying how many are expired or issued,
  and with the item, whose Where it stands shows which (the code
  `stock_not_usable`). Expired and issued stock is on the shelf, but
  holds nothing for anyone.
  [ADR-045, amended](../adr/0045-reservations.md#amendment-november-2026--free-from-usable-stock-adr-093) ·
  [ADR-093](../adr/0093-inventory-and-movements.md#decision--one-rule-for-usable-stock-and-figures-that-add-up) ·
  [test](../../server/test/reservations.e2e-spec.ts) "refuses a shipment that would take expired stock another order needs, saying how many, with the item" ·
  [test](../../server/test/reservations.e2e-spec.ts) "refuses a shipment that would take stock issued to a run another order needs" ·
  [Help](../../client/src/help/guides/en/inventory.md#if-something-is-refused-refused) ·
  MC-609
- **A supplier return's ship back may take any lot from any place,** an
  expired lot and a place marked not available among them, since that
  is their way out; never usable stock a confirmed sale holds, by the
  figures a hand-out reads, nor stock a released run was issued at its
  place, at any place. Each refusal names the item or its lots, how
  many can go and the orders or the run in the way, and nothing moves.
  [ADR-098](../adr/0098-returns-to-a-supplier.md#decision--ship-back-writes-the-stock-out-as-a-movement-of-its-own-kind-r3) ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "lets an expired lot and a place not available go, and refuses usable stock a confirmed sale holds, naming the order" ·
  [test](../../server/test/supplier-return-ship-back.e2e-spec.ts) "refuses stock a released run was issued at its place" ·
  MC-4402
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
- **With nothing held for anyone else, holds refuse nothing:** a place
  short of stock is the stock check's refusal, naming the place.
  [ADR-045](../adr/0045-reservations.md#decision--enforced-where-stock-leaves-or-is-committed) ·
  no test
- **Picking never takes an expired lot,** by usable stock's own test: a
  lot whose day is before the organization's today. A sale's Ship and
  its preview, a run's release and its preview, a top-up, and the close
  of a run made where its components sit take earliest expiry first
  among the rest; a lot on its day still ships, and one with no day or
  its expiry still to add is never expired. The preview lists an
  expired lot last, taking nothing. A run's close of the lots it was
  issued still consumes them, expired or not: they left the shelf at
  release.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--picking-never-takes-an-expired-lot-by-the-one-test-of-usable-stock-r1-r2) ·
  [test](../../server/test/shipments.e2e-spec.ts) "ships all 50 from the good lot, the expired lot listed and left on the shelf (R1)" ·
  [test](../../server/test/shipments.e2e-spec.ts) "takes a lot on its last day, never the day after, as usable stock counts it (R2)" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "issues no expired lot, the preview listing it last and taking nothing (R1)" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "tops up over plan past a lot expired since release, even one the run was issued" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "still consumes at close a lot the run was issued and that has expired since (A2)" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "takes no expired lot at the close of a run made where its components sit (S1a)" ·
  [Help](../../client/src/help/guides/en/orders.md#an-expired-lot-expired) ·
  [Help](../../client/src/help/guides/en/production.md#release-a-run-release) ·
  MC-608 · MC-611 · MC-502 · MC-504 · MC-514
- **An expired lot chosen by hand, for a shipment or a release, is
  refused,** naming the lot and saying to write it off on Inventory with
  Correct the count, or send it back to its supplier; nothing moves. On
  the screen, under Choose lots, the second is a link to the lot's page,
  focus on Return to supplier…, for whoever may change orders; a role
  that may not is told to ask one who may, with no link, as Where it
  stands tells it of a code's expired stock.
  Inventory's own Move, Ship out, Send sample and Correct the count still
  take any lot, which is how expired stock leaves.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--not-by-hand-either-on-a-shipment-or-a-release-1a) ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses an expired lot chosen by hand, naming it and what to do, and moves nothing (1a)" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses an expired lot chosen by hand at release, naming it, and moves nothing (1a)" ·
  partly tested ·
  [Help](../../client/src/help/guides/en/orders.md#if-something-is-refused-refused) ·
  MC-608 · MC-502
- **Where expired lots are part of a place's shortfall, the refusal says
  how many:** "Only 44 of CALM-90 can ship: 6 here have expired.", and
  the same for a run's release, top-up and close, saying what to do next.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--picking-never-takes-an-expired-lot-by-the-one-test-of-usable-stock-r1-r2) ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses too little, saying how many here have expired, and moves nothing" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "refuses a release too little can cover, saying how many there have expired" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "says the shortfall of a run made where its components sit before release, and refuses its close, saying how many have expired (S1a)" ·
  [Help](../../client/src/help/guides/en/orders.md#an-expired-lot-expired) ·
  MC-608 · MC-514
- **A customer's minimum shelf life leaves out a lot with fewer days
  left,** for that customer's sales alone: a number of days on the
  partner, empty for none. Days left are a lot's printed day less the
  organization's today, so a lot with exactly that many still ships, and
  one with no day or its expiry still to add is always taken. Ship's own
  pick, its preview and the pick list take earliest expiry first among
  the lots with days enough, listing a lot with fewer after them, taking
  nothing; Ship from says how much of a line such lots would have
  covered, beside what can ship; a shortfall says the customer's days and
  how many here have fewer; the pick list says the days at its top. A lot
  with fewer chosen by hand still ships, with one amber line, and so does
  one Ship follows from the latest print. A release, a top-up and a run's
  close read no customer.
  [ADR-052, amended](../adr/0052-calendar-days-are-date-sent-as-yyyy-mm-dd.md#amendment-december-2026--a-customers-minimum-shelf-life-built-adr-097) ·
  [test](../../server/test/shipments.e2e-spec.ts) "leaves out a lot with 103 days left for a customer who needs 180, takes the one with 668, and says what it leaves out" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "takes a lot with exactly the customer’s days left, and leaves out one with a day fewer (2a)" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "never counts an expired lot, nor one with no day; counts one with fewer days left than the minimum" ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses more than the lots with days enough, saying the customer’s days and how many have fewer, and moves nothing" ·
  [test](../../server/test/shipments.e2e-spec.ts) "ships a lot under the minimum chosen by hand (A8)" ·
  [test](../../server/test/shipments.e2e-spec.ts) "picks earliest expiry first with no minimum, as before" ·
  [test](../../server/test/shipments.e2e-spec.ts) "always takes a lot with no day, or with its expiry still to add" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "lists no lot with fewer days left than the customer needs, and says their days at its top (2a)" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "marks a printed lot with fewer days left than the customer now needs, and still ships it as printed (2a, A8)" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "says the customer’s days before Ship, marks a lot with fewer in Choose lots, and says in amber when one is chosen by hand" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "says in amber a printed lot that now has fewer days left than the customer needs, and still ships it as printed" ·
  [Help](../../client/src/help/guides/en/orders.md#a-customer-who-needs-days-left-days-left) ·
  MC-620
- **Ship takes from an exact place, or from one with places inside it,**
  a site or a zone. From an exact place, only its own stock, as before.
  From a site or zone, every place inside it marked available, by usable
  stock's own test: earliest expiry first across them, one lot on two
  shelves and stock with no lot taken shelf by shelf in path order. Each
  movement records the shelf it left, so Movements and a lot's
  movements name it, and a void puts each lot back on its own shelf; the
  shipment keeps the place chosen, which its packing slip prints as
  Shipped from. A place with nothing inside it marked available is
  refused, saying so and what to do.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--a-site-as-the-source-each-lot-from-its-own-shelf-r4) ·
  [test](../../server/test/shipments.e2e-spec.ts) "ships from a whole site, each lot from its own shelf in path order, the shipment keeping the site (R4)" ·
  [test](../../server/test/shipments.e2e-spec.ts) "ships from an exact shelf as before, nothing from the shelves beside it" ·
  [test](../../server/test/shipments.e2e-spec.ts) "leaves out a place inside marked not available, and refuses a place with nothing inside available, in plain words (A4)" ·
  [test](../../server/test/shipments.e2e-spec.ts) "puts each lot back on its own shelf when the shipment is voided" ·
  [test](../../server/test/shipments.e2e-spec.ts) "prints the site chosen as Shipped from, and as the place it left (S5)" ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses another organization’s place, at the preview and as a lot’s shelf" ·
  [Help](../../client/src/help/guides/en/orders.md#ship-a-sale-ship) ·
  MC-610 · MC-611
- **A lot chosen by hand may name its shelf;** without one it leaves its
  shelves inside the place chosen in path order. A shelf outside that
  place, or one not marked available, is refused, and so is more of the
  lot than its shelves there hold, each naming the lot; nothing moves.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--a-site-as-the-source-each-lot-from-its-own-shelf-r4) ·
  [test](../../server/test/shipments.e2e-spec.ts) "takes a lot chosen by hand from the shelf it names, or from its shelves in path order (S3)"
- **An order's shipments name each lot's shelves, and how much left
  each,** in the order they were picked; a place's name, code and path
  only to a reader who may see places, its id always. The shipment's
  Activity log entry names the place chosen.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--a-site-as-the-source-each-lot-from-its-own-shelf-r4) ·
  [test](../../server/test/shipments.e2e-spec.ts) "ships from a whole site, each lot from its own shelf in path order, the shipment keeping the site (R4)" ·
  [test](../../server/test/shipments.e2e-spec.ts) "names each shelf only to a reader who may see places, its id kept (ADR-093, 96a)" ·
  [Help](../../client/src/help/guides/en/orders.md#ship-a-sale-ship) ·
  MC-611
- **A shipment made before its lot's code was corrected says the code
  on its boxes:** "shipped as …" under the lot on the order's
  Shipments tab, the code the lot had when the shipment left, as its
  recall list says it. A shipment made after the correction, a lot never
  corrected and an item with no lot say nothing more.
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#a-lots-former-codes) ·
  [test](../../server/test/shipments.e2e-spec.ts) "says the code a lot shipped as where its code was corrected since, and none after, for a lot never corrected or with no lot (#696)" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "says “shipped as” under a lot whose code was corrected after the shipment, and nothing on one after" ·
  [Help](../../client/src/help/guides/en/orders.md#ship-a-sale-ship) ·
  MC-911
- **Ship from offers only the places that hold what the order still has
  to ship:** each exact place holding some of it, usable or expired,
  and each place above one, a site or zone counting its places marked
  available. A place holding none of it, or one not marked available,
  is not offered. For each line it says what can ship from there now,
  the least of what the line still needs, the usable stock there and
  what the order may take, so Ship takes it as it is; then what of the
  rest other orders hold, what is not there, and how many there have
  expired, naming their lots. The place that ships the most comes first, by each line's
  share of what it still needs, then in path order, a site before the
  places inside it. Where nothing can ship from the place chosen, Ship
  is off until a lot is chosen by hand.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--ship-from-lists-what-holds-the-goods-and-the-quantity-is-what-can-ship-r5-156) ·
  [test](../../server/test/shipments.e2e-spec.ts) "answers the demo sale of 500: 338 can ship, 162 is held for other orders and 38 have expired, the site first, and Ship takes the 338 (R5)" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "says 1 is held in the singular, names the expired lot, and keeps Ship off while nothing can ship from here" ·
  [test](../../server/test/shipments.e2e-spec.ts) "leaves out a place holding none of the order, and a place not marked available with all it holds (A4)" ·
  [test](../../server/test/shipments.e2e-spec.ts) "answers another organization’s order as not found" ·
  [Help](../../client/src/help/guides/en/orders.md#ship-a-sale-ship) ·
  [Help](../../client/src/help/guides/en/orders.md#why-a-quantity-is-less-than-ordered-less) ·
  MC-615
- **Ship from shows every exact place the read gives, and a place with
  places inside only where it ships more than any one place inside
  it;** of nested places that ship the same, the highest alone, so a
  zone that ships what its site ships, or a site that adds nothing to
  its one shelf, is not shown beside it. The first is chosen already,
  each line filled with what can ship from it, and an amber line says,
  before Ship, why the rest cannot: held for other orders, not in stock
  there, or expired there; or, where a place above ships more, which
  place to choose and the shelves that hold the rest. Choosing another
  place fills each line again. In Choose lots an expired lot is listed,
  with "Expired N days ago", and takes no quantity, the line under the
  table saying to write it off or send it back; each lot is sent with
  its shelf.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--ship-from-lists-what-holds-the-goods-and-the-quantity-is-what-can-ship-r5-156) ·
  [test](../../client/src/orders/ship-from.test.ts) "shows a site that ships more than any one shelf inside it, and not its zone that ships the same" ·
  [test](../../client/src/orders/ship-from.test.ts) "leaves out a site that adds nothing to its one shelf, and shows every exact place" ·
  [test](../../client/e2e/ship-from.spec.ts) "Ship opens with Ship from chosen, what can ship filled and why the rest cannot, and Escape gives focus back to Ship" ·
  [test](../../client/e2e/ship-from.spec.ts) "changing Ship from reads again, fills what that place can ship, and says what changed" ·
  [test](../../client/e2e/ship-from.spec.ts) "Choose lots opens the line’s lots, an expired lot taking no quantity, and Cancel or Use these lots goes back to Choose lots" ·
  [Help](../../client/src/help/guides/en/orders.md#why-a-quantity-is-less-than-ordered-less) ·
  [Help](../../client/src/help/guides/en/orders.md#an-expired-lot-expired) ·
  MC-615
- **Seeing where an order can ship from needs Locations as well as
  Ship,** since it names places: a reader without Locations is refused,
  told that shipping needs it and whom to ask.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--ship-from-lists-what-holds-the-goods-and-the-quantity-is-what-can-ship-r5-156) ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses a reader who may ship and may not see places, saying shipping needs Locations as well and whom to ask (S9a)"
- **A pick list is printed from one place for a confirmed sale with
  something still to ship,** worked out as Ship works it: what the order
  may take there of each line, its lots earliest expiry first, the
  expired never, one lot on one shelf a line, then stock with no lot
  shelf by shelf, all in shelf order; what cannot be picked is said at
  its top. Every print is kept, numbered within its order, and a later
  one names the print it replaces. A draft, a cancelled or a fully
  shipped order, a purchase, and a place holding none of the order are
  refused, saying why. Only whoever may ship, and so see places, prints
  or opens one; it prints in the language of whoever opens it, its
  items named in that language or else their own, and the Activity log
  keeps its number and place, never its lines.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--the-pick-list-a-seventh-document-internal-in-one-language-r6-5a) ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "prints what can ship now from a whole site, one lot on one shelf a line in shelf order, and says at its top what cannot (R6)" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "numbers a second print 2 and names the first it replaces, every print kept" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "prints in the language of whoever opens it, never the customer’s (5a)" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "refuses a draft, a cancelled, a fully shipped order and a purchase, saying why" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "refuses a place holding none of the order, and another organization’s order and print" ·
  [Help](../../client/src/help/guides/en/orders.md#print-a-pick-list-pick-list) ·
  MC-616
- **Ship follows the latest pick list printed from the place it takes
  from:** a line the print lists, sent with no lots chosen, takes the
  printed lots exactly, each from its shelf, never another lot, even one
  received since that expires sooner. Where a printed lot has left its
  shelf or expired since, or the quantity sent is not the print's, Ship
  is refused and nothing moves, the refusal naming the lot and the gap
  and the line (the code `pick_list_changed`); lots chosen by hand
  settle the line. A line a shipment has carried since the print, a
  print from another place, and an order with none are picked afresh.
  Stock with no lot is taken shelf by shelf as before, as the print
  listed it.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--the-latest-print-is-stored-and-ship-follows-it-r8-4a) ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "ships the printed lots exactly, never a lot received since that expires sooner" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "names the lot and the gap after 10 units are moved away, and refuses Ship, nothing moved, until its lots are chosen" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "marks a printed lot that has expired since the print, and refuses Ship, nothing moved, naming it (R8)" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "follows no print made from another place, picking afresh" ·
  [Help](../../client/src/help/guides/en/orders.md#when-the-paper-and-the-shelf-differ-paper) ·
  MC-616
- **At the latest print's place, Ship from gives what the print lists
  and how much more can ship now,** for each line Ship follows it on,
  the printed lots summed and "0.0000" where nothing more can; at every
  other place, for stock with no lot and with no print, neither. The
  preview says whether the quantity asked is the print's, so Ship knows
  before it is pressed what it would refuse. Both are worked out by the
  server, by the one rule of which lines a print covers.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--the-latest-print-is-stored-and-ship-follows-it-r8-4a) ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "gives at the print’s place what it lists and how much more can ship, after a receipt and with none, and neither at another place (S20a)" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "flags whether the quantity asked is the print’s, and gives no flag where the print does not cover the line (S20a)" ·
  [Help](../../client/src/help/guides/en/orders.md#when-the-paper-and-the-shelf-differ-paper) ·
  MC-616
- **Pick list sits beside Ship on a confirmed sale with something
  still to ship, for whoever may ship,** and prints from the place Ship
  from would start at; Print pick list in Ship prints from the place
  chosen there. The list's PDF opens in a new tab, in the app's
  language, and the page then says when the latest was printed, which
  print and from where, with Open it again. A draft, a cancelled or a
  fully shipped sale has no Pick list, nor has a role that may not ship;
  a print refused or failed stores nothing and says why.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--the-pick-list-a-seventh-document-internal-in-one-language-r6-5a) ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "offers Pick list beside Ship on a confirmed sale, for whoever may ship, and none on a draft or without shipping" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "says why a list could not be made, nothing stored, and closes the tab it opened" ·
  [test](../../client/e2e/pick-list.spec.ts) "Pick list makes the list and opens its PDF in a new tab, and the page says when it was printed and which print" ·
  [Help](../../client/src/help/guides/en/orders.md#print-a-pick-list-pick-list) ·
  MC-616
- **Ship from starts at the place the latest pick list was printed
  from,** while it still holds some of the order, offered there even
  where a place above it ships the same; else at the place that ships
  the most. Each line the print lists then reads "Lots as on Print N"
  with the printed lots, filled with what the print lists, even where
  less can ship there now; a printed lot that has left its shelf or
  expired since is named in amber with the gap before Ship, and a Ship
  refused for it gives focus to that line's Choose lots, which starts
  from what each shelf still holds.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--the-latest-print-is-stored-and-ship-follows-it-r8-4a) ·
  [test](../../client/src/orders/ship-from.test.ts) "offers the place the latest list was printed from, where S14 would leave it out, and starts there" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "starts at the print’s place, fills what it lists and takes its lots as printed, names a lot short on its shelf, and shows the picking note" ·
  [test](../../client/e2e/pick-list.spec.ts) "Ship after the shelf changed since the print is refused, nothing moved, the amber line naming the lot and the gap, focus on its Choose lots" ·
  [Help](../../client/src/help/guides/en/orders.md#when-the-paper-and-the-shelf-differ-paper) ·
  MC-616
- **Where Ship follows a print, a quantity is never refused after Ship
  without being said before it:** more that can ship than the print
  lists is said in a plain line, printing the list again first, since
  nobody has picked it; another quantity typed is said at its line,
  asking for the lots it leaves from, and the printed lots are no
  longer shown under it; Choose lots then opens with the lots the plan
  takes for that quantity, earliest expiry first, and lots chosen
  settle the line. Each Choose lots field
  from a whole site is named with its shelf, so one lot on two shelves
  is two names.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--the-latest-print-is-stored-and-ship-follows-it-r8-4a) ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "says before Ship that more can ship than the print lists, and that another quantity needs its lots, which open as the plan takes them" ·
  [test](../../client/src/orders/ship-order-dialog.test.tsx) "names each field of a lot on two shelves by its shelf" ·
  [test](../../client/e2e/pick-list.spec.ts) "Ship after stock received since the print fills what the print lists, says before Ship that 10 more can ship, and ships the print with nothing refused" ·
  [test](../../client/e2e/pick-list.spec.ts) "Ship with fewer typed than the print says so at its line, Choose lots opens with the lots for that quantity, and they ship" ·
  [Help](../../client/src/help/guides/en/orders.md#when-the-paper-and-the-shelf-differ-paper) ·
  MC-616
- **A sale's picking note is for its own people:** on its pick list,
  never on the packing slip, the invoice, the credit note, the pro
  forma, the RMA or the purchase order, and kept out of the Activity log
  as free text; shown on the order's page and at the top of Ship. A
  purchase is refused one, and its form offers none.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--a-picking-note-on-the-order-r7) ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "keeps a note on a sale, changes and clears it, out of the audit payload, and refuses one on a purchase" ·
  [test](../../server/test/pick-lists.e2e-spec.ts) "prints on none of the six documents a customer or supplier gets, nor do the names signed on a list (R16)" ·
  [test](../../client/e2e/pick-list.spec.ts) "a picking note typed on the order’s form is saved with it and shown on its page" ·
  [Help](../../client/src/help/guides/en/orders.md#print-a-pick-list-pick-list) ·
  MC-617
- **A shipment's carrier and tracking number are optional at Ship and
  can be given or changed after it,** by whoever may ship: each is
  trimmed, at most 100 characters, one left out stays as it was and an
  empty one clears it. Nothing moves, and the packing slip printed again
  shows what was saved. A voided shipment is refused, saying why, and
  another organization's is not found. The Activity log keeps each field
  that changed, from and to, as typed, and a save that changes nothing
  writes no entry.
  [ADR-097](../adr/0097-expired-lots-and-the-pick-list.md#decision--the-pick-list-a-seventh-document-internal-in-one-language-r6-5a) ·
  [test](../../server/test/shipments.e2e-spec.ts) "adds the carrier and tracking number after Ship, trimmed, the packing slip printed again showing them, the Activity log keeping each from and to" ·
  [test](../../server/test/shipments.e2e-spec.ts) "clears a value sent empty, leaves one left out as it was, and refuses one over 100 characters" ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses a voided shipment, saying why, and changes nothing" ·
  [test](../../server/test/shipments.e2e-spec.ts) "refuses a Viewer, who may not ship, and finds no other organization’s shipment" ·
  [test](../../client/src/orders/edit-shipment-dialog.test.tsx) "starts from the shipment, sends both, an emptied one to clear it, and hands back what was saved" ·
  [test](../../client/src/orders/order-detail-page.test.tsx) "offers Edit shipment details on a shipment that stands, for whoever may ship, and none on a voided one" ·
  [test](../../client/e2e/shipping.spec.ts) "ships with neither carrier nor tracking, adds both afterwards, and reads them on the Shipments tab" ·
  [Help](../../client/src/help/guides/en/orders.md#ship-a-sale-ship) ·
  MC-618
- **Transfers and corrections are never refused for holds:** they
  record what happened on the shelf.
  [ADR-045](../adr/0045-reservations.md#decision--enforced-where-stock-leaves-or-is-committed) ·
  [test](../../server/test/reservations.e2e-spec.ts) "still allows transfers and corrections of held stock" ·
  [Help](../../client/src/help/guides/en/inventory.md#move-ship-or-correct-move) ·
  MC-302
- **A refusal for holds is in the reader's language,** and says whose
  hold it is: other orders' for a shipment, confirmed orders' for
  anything else.
  [ADR-054](../adr/0054-languages.md) ·
  [test](../../server/test/reservations.e2e-spec.ts) "says who holds the stock in the reader’s language" ·
  MC-609

## Receiving a new lot

- **A new lot's code is typed as printed, or made for us when the write
  is saved,** in Receive stock, an order's Receive and Count it in…. A
  made code comes from the organization's lot series by its today,
  `L-2026-11-21-1` and then `-2` by default; two writes at once never
  share one, and a write refused uses none. The write answers with the
  lot's code, for its message to name, and whether it waits for a cost.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--our-own-lot-codes-by-a-format-beside-document-numbering) ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "makes a code for us when saved, stored as made here with the supplier’s lot as printed, one after another" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "makes two codes at once without sharing one" ·
  [Help](../../client/src/help/guides/en/inventory.md#receive-stock-receive) ·
  MC-325
- **The lot series prints capitals, digits, hyphens and the date, in 20
  characters with its digits,** what a barcode's lot field holds, set in
  Organization › Documents › Lot codes, which says so under its row,
  and that a code typed from a box stays as printed: a prefix holding
  anything else,
  or printing more than 20 with its digits, is refused there, and one a
  document's series could print the same as. Under the next code the row
  says how many codes fit within 20 characters, a day, a month, a year or
  in all, in amber where fewer than 10,000 fit in a year or in all, never
  for a day's or a month's. A code grows past 20 once its counter
  outgrows its digits, as a document's number does, and no receipt is
  refused for it.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--our-own-lot-codes-by-a-format-beside-document-numbering) ·
  [test](../../server/src/modules/numbering/numbering-format.spec.ts) "prints at most 20 characters with its digits" ·
  [test](../../server/test/numbering.e2e-spec.ts) "refuses a lot code prefix past 20 characters with its digits, or holding _ or / (ADR-094)" ·
  [test](../../server/test/numbering.e2e-spec.ts) "refuses a lot code prefix a document’s could print the same as (ADR-094)" ·
  [test](../../client/src/settings/numbering-section.test.tsx) "shows the next code made today, with the room for codes a day within 20 characters" ·
  [test](../../client/src/settings/numbering-section.test.tsx) "warns in amber with room for 9,999 in all, and Save still works; as many a day stay grey" ·
  [test](../../server/test/numbering.e2e-spec.ts) "makes a code past 20 characters once its counter outgrows its digits, and refuses no receipt for it" ·
  [test](../../client/src/settings/numbering-section.test.tsx) "says under the lot codes that the 20 characters bind the codes we make, not one typed from a box" ·
  [Help](../../client/src/help/guides/en/organization.md#numbering-numbering) ·
  MC-2701
- **A made code is stored as made here, a typed one as printed,** never
  as made here, whatever the movement's reason; a made code can be
  corrected later, a printed one cannot.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--our-own-lot-codes-by-a-format-beside-document-numbering) ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "stores a typed code as printed, never as made here" ·
  [test](../../server/test/stock.e2e-spec.ts) "renames a code this organization invented" ·
  [test](../../server/test/stock.e2e-spec.ts) "refuses to rename a supplier-printed code"
- **The supplier's lot goes with a made code alone,** as printed, its
  case kept; a typed code is the supplier's own, so a write giving both
  is refused, saying to leave the supplier's lot empty.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--the-suppliers-lot-beside-our-code) ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "makes a code for us when saved, stored as made here with the supplier’s lot as printed, one after another" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "refuses a new lot it cannot read, saying what to do, and writes nothing"
- **A new lot's expiry is a date, not known yet, or none,** with a day
  exactly for a date, a write that contradicts it refused. The
  database's own check holds the two together for every write to a lot,
  whatever makes it; nothing sets the kind from the day any more. A write
  naming no kind, as a tab opened before sends it, reads a date with a
  day and none without. A lot that exists keeps its expiry when more of
  its code arrives. A day already past, or more than 10 years away, is
  warned of in amber at the field, wherever an expiry is asked, and
  never refused.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--an-expiry-is-a-date-not-known-yet-or-none) ·
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#amendment-november-2026--the-branch-after-a-late-cost-follows-each-unit-once-stock-value-by-the-page-a-lots-former-code-678-664-665) ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "refuses a lot written straight to the table with a day and the kind none, on insert and on update (ADR-094 amended, R3)" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "stores each of the three expiries, and a day alone or none as a tab opened before sends them" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "refuses a new lot it cannot read, saying what to do, and writes nothing" ·
  [test](../../client/src/inventory/lot-fields.test.tsx) "warns at the day of one already past, or more than 10 years away, and refuses neither"
- **A receipt with no order says why: opening stock, returned, a sample
  or other,** other with a note or without, or nothing, as a tab opened
  before sends it; anything else is refused, naming the four. Movements'
  export reads "Received: opening stock".
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-receipt-with-no-order-says-why-and-from-whom) ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "a receipt with no order (R11)" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "refuses a why that is not one of them, saying the four, and writes nothing"
- **A new lot's Expires starts as the item's newest lot had it,** none
  chosen for an item's first lot, and on Not known yet for a code made
  for us, until the person chooses; a typed code the item has asks no
  expiry, its own kept. Nothing is received until a new lot's expiry is
  chosen, with its day for a date.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--an-expiry-is-a-date-not-known-yet-or-none) ·
  [test](../../client/src/inventory/lot-fields.test.tsx) "starts Expires as the item’s last lot had it, each of the three" ·
  [test](../../client/src/inventory/lot-fields.test.tsx) "has none chosen for a first lot" ·
  [test](../../client/src/inventory/lot-fields.test.tsx) "makes a code for us when saved, offering the supplier’s lot and starting Expires on Not known yet; Type one instead empties the field, focus in it" ·
  [test](../../client/src/inventory/lot-fields.test.tsx) "says a typed code is a lot the item has, which this adds to, with its expiry and what is where, and asks no expiry"
- **Receive stock asks why there is no order of every receipt it
  makes,** and receives nothing until it is answered. Found in a count
  is no receipt: it opens Count it in… with the item and the place, for
  whoever may correct counts; chosen before an item, it says under Item
  to choose the item first, and focus goes there.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-receipt-with-no-order-says-why-and-from-whom) ·
  [test](../../client/src/inventory/receive-stock-dialog.test.tsx) "says what each empty field needs, focusing the first" ·
  [test](../../client/src/inventory/receive-stock-dialog.test.tsx) "opens Count it in… for Found in a count with the item and place, then gives focus back to the question" ·
  [test](../../client/src/inventory/receive-stock-dialog.test.tsx) "says to choose the item first, focus on Item, for Found in a count with no item"
- **A receipt with no order may name whom it came from,** a partner of
  this organization, kept as a sample's recipient is and read as the
  From end of its From → to on Movements and in its export's From, For
  staying the document's (D3); without From → to, for a reader without
  locations.view, it follows the reason, "Received: returned · from …",
  as a partner is not a place (S7); the lot's Where it came from names
  it too. Another organization's partner is refused, and so is a partner
  on a count or on an order's receipt.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-receipt-with-no-order-says-why-and-from-whom) ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "names who it came from, a partner of this organization alone, on the movement and as its export’s From, For staying the document’s (D3)" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "says where it came from: the lot it moved from, tracking started, back from before, and a receipt with no order from whom and why" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "names a receipt’s partner after its reason for a reader with no From → to, a link with partners.view (S7)" ·
  MC-333 · MC-910
- **A write with no lot for a code that tracks lots is refused,** saying
  lot tracking has started for that code and to reload to give its lot:
  a tab that sends none read the code before its tracking started.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "says lot tracking has started, to reload, where a write sends no lot"
- **A run's new batch takes a day no later than the lots it is made
  from,** none where they have one, and never today or before unless
  that day has itself come; a batch joined keeps its own day
  ([production orders' rules](production-orders.md#recording-output)).
  [ADR-032, amended](../adr/0032-production-runs.md#amendment-december-2026--a-new-batch-expires-no-later-than-its-lots-331-adr-097) ·
  [test](../../server/test/production-orders.e2e-spec.ts) "gives the earliest day of the lots release moved, and refuses a later one, naming the lot" ·
  [test](../../server/test/production-orders.e2e-spec.ts) "takes the day of an issued lot expired since, on or before it, and refuses a later one (S28a)" ·
  MC-515

## Correcting a lot's details

- **Edit lot details moves any lot between the three expiries:** a
  date, not known yet, or none, so a day can be taken away and given
  again; a day exactly for a date, a correction that contradicts it
  refused, nothing changed. A day alone, as a tab opened before sends
  it, reads a date; an expiry not named stays as it is. Correcting a
  lot needs stock.move, from a pile's Actions or the lot's own page.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--an-expiry-is-a-date-not-known-yet-or-none) ·
  [test](../../server/test/stock.e2e-spec.ts) "moves a lot between the three expiries, a day taken away and given again (ADR-094, R8)" ·
  [test](../../server/test/stock.e2e-spec.ts) "refuses an expiry it cannot read, saying what to do, and changes nothing (ADR-094, R8)" ·
  [test](../../server/test/stock.e2e-spec.ts) "corrects the expiry on any lot" ·
  [test](../../server/test/stock.e2e-spec.ts) "refuses a Viewer, which lacks stock.move" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "edits the lot’s details from its own page for whoever may move stock, reading it again after" ·
  [test](../../client/src/inventory/lot-trace-page.test.tsx) "offers no Edit lot details to whoever may not move stock" ·
  [Help](../../client/src/help/guides/en/inventory.md#move-ship-or-correct-move) ·
  MC-329
- **A lot made here takes its supplier's lot when it is known,** as
  printed, its case kept; emptied, it is to add again. A code typed from
  the box is the supplier's own, so a supplier's lot for it is refused,
  saying to leave it empty or say we made the code up, and nothing is
  changed.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--the-suppliers-lot-beside-our-code) ·
  [test](../../server/test/stock.e2e-spec.ts) "adds the supplier’s lot to a lot made here, as printed, and takes it away again (ADR-094, R5)" ·
  [test](../../server/test/stock.e2e-spec.ts) "refuses a supplier’s lot for a code typed from the box, saying what to do, and changes nothing (ADR-094, R5)"
- **An older code typed up here is marked as made here by
  stock.lot_made_here alone,** the Owner's at first: one way, never
  unmarked, a second mark changing nothing. Marked, in the same save or
  later, its code may be corrected and it takes a supplier's lot.
  Without the permission the whole save is refused, in the reader's
  words, and nothing is changed.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--the-suppliers-lot-beside-our-code) ·
  [test](../../server/test/stock.e2e-spec.ts) "marks an older code as made here once, its own entry in the Activity log, and then it may be corrected (ADR-094, R7)" ·
  [test](../../server/test/stock.e2e-spec.ts) "never unmarks a code made here, saying it stays marked (ADR-094, R7)" ·
  [test](../../server/test/stock.e2e-spec.ts) "refuses the mark without stock.lot_made_here, in the reader’s words, and changes nothing (ADR-094, R7)" ·
  MC-3328
- **The mark is its own entry in the Activity log,** "Lot’s code marked
  as made up here", beside Lot updated where the same save changed
  more; a save that changed nothing, or only marked, writes no Lot
  updated.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--the-suppliers-lot-beside-our-code) ·
  [test](../../server/test/stock.e2e-spec.ts) "marks an older code as made here once, its own entry in the Activity log, and then it may be corrected (ADR-094, R7)" ·
  [test](../../server/test/stock.e2e-spec.ts) "marks and corrects in one save, an entry for each (ADR-094, R7)"
- **Lot updated keeps what the save changed, from and to,** each of the
  lot code, the supplier's lot, the expiry and its day that moved, and
  names the item's code and the lot, as a lot change does; so a
  corrected code is kept, the old and the new. An entry with two changes
  or more reads one change a line on the Activity log and in a record's
  History, the details that are not changes first, from seven changes
  the first five with Show all {count} changes, which opens the rest in
  place and reads Show fewer, nothing cut.
  [ADR-076, amended](../adr/0076-the-audit-log-in-words.md#amendment-november-2026--an-entrys-changes-one-a-line-adr-094s-amendment) ·
  [test](../../server/test/stock.e2e-spec.ts) "keeps a corrected code in Lot updated, the old and the new, naming the lot and its item (#687)" ·
  [test](../../server/test/stock.e2e-spec.ts) "keeps only what a save changed in Lot updated: the expiry alone (#687)" ·
  [test](../../client/src/audit/audit-details.test.tsx) "puts each of three changes on its own line, the details that are not changes together on the first" ·
  [test](../../client/src/audit/audit-details.test.tsx) "shows the first five of seven, and Show all 7 changes opens the rest in place, focus staying on it, then Show fewer" ·
  [test](../../client/e2e/audit.spec.ts) "an entry with seven changes or more, Show all changes: the rest open in place, focus staying on the button, which reads Show fewer; Show fewer; at 320 px, nothing scrolls sideways" ·
  [Help](../../client/src/help/guides/en/audit-log.md#a-lots-entry-lot) ·
  MC-329 · MC-2907
- **A corrected code is kept as one of the lot's former codes,** with
  until when, who corrected it and why, in the same save; a lot
  corrected twice keeps both. Why is asked only when the code changes,
  and a changed code with none is refused, saying so, nothing changed;
  Edit lot details asks it only once the code differs, trimmed and in
  capitals, and says both codes after the save. The why is free text,
  so it is never in the Activity log. A lot may take its own former
  code back.
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#a-lots-former-codes) ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "keeps each code a lot is corrected from, with when, who and why, the why never in the Activity log (R8)" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "refuses a changed code with no why, saying so, and changes nothing; a save that keeps the code asks none (R8, E2a)" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "lets a lot take its own former code back, and refuses the code it leaves to any other lot (R11)" ·
  [test](../../client/src/inventory/edit-lot-dialog.test.tsx) "asks why only when the code changes, the question gone when it is put back; required, at its field" ·
  [test](../../client/e2e/lots-at-receipt.spec.ts) "Edit lot details, Lot number, change the code: “Why is the code changing?” shows, and is required; put the code back, the question goes" ·
  [test](../../client/e2e/lots-at-receipt.spec.ts) "Edit lot details, Save, the code changed: one write; the message names both codes, with Open the lot; Stock, the lot reading “was”; its page, “was” by its title, Former codes and “shipped as” in Who received it (R9)" ·
  [Help](../../client/src/help/guides/en/lots.md#correct-a-lots-code-code) ·
  MC-329 ·
  MC-334
- **A former code is never given to another lot of the item:** typed in
  Receive stock, an order's Receive, Count it in…, Move to another lot or
  a run's Record output, for a new lot or one to add to, or in Edit lot
  details for another lot, it is refused, naming the lot that had it and
  until when, and nothing is written. The four dialogs that share the
  lot field say so as the code is typed, from the former codes of the
  item's lots, and offer Use …, which takes that lot, what else was
  typed kept; Record output and Edit lot details say the server's
  refusal at the field, with no button. Another item may carry the
  code, as a code is unique within an item. A made code passes over a
  former code of the item, and Numbering refuses a next number one
  carries.
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#an-old-code-is-never-given-to-another-lot) ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "refuses another lot’s former code for a new lot or to add to, naming that lot, and writes nothing (R11)" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "refuses another lot’s former code in Edit lot details, naming that lot, and changes nothing; another item takes the code (R11)" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "refuses another lot’s former code for a run’s Record output, naming that lot, and records nothing (R11)" ·
  [test](../../server/test/lot-changes.e2e-spec.ts) "refuses another lot’s former code for the new lot, naming that lot, and moves nothing (R11)" ·
  [test](../../server/test/numbering.e2e-spec.ts) "passes over a code a lot of the item had before its code was corrected, and not another item’s (ADR-094 amended, R11)" ·
  [test](../../server/test/numbering.e2e-spec.ts) "refuses a next number a lot’s former code carries (ADR-094 amended, R11)" ·
  [test](../../client/src/inventory/lot-fields.test.tsx) "refuses it while it is typed, naming the lot that had it; Use {code} takes that lot, focus in the field" ·
  [test](../../client/src/inventory/count-in-dialog.test.tsx) "refuses another lot’s former code for the new lot as it is typed; Use {code} chooses that lot among its lots, the rest kept" ·
  [test](../../client/src/production/record-output-dialog.test.tsx) "says the server’s refusal of another lot’s former code under the batch number, focus there, with no button, what was typed kept" ·
  [test](../../client/e2e/lots-at-receipt.spec.ts) "Receive stock, an order’s Receive, Count it in…, Move to another lot; Lot number, another lot’s former code: refused at the field, naming that lot, with Use; Use, the field takes it, what else was typed kept" ·
  [test](../../client/e2e/lots-at-receipt.spec.ts) "A run’s Record output, Batch number, another lot’s former code, Record: refused at the field, naming that lot, with no button; another code, recorded" ·
  [Help](../../client/src/help/guides/en/lots.md#correct-a-lots-code-code) ·
  MC-334

## Starting lot tracking

- **A code not tracked by lot may start, once, by whoever may change
  items and correct counts,** products.update and stock.adjust both;
  never equipment, which is counted where it stands, and never a code
  that tracks lots already, each refused saying what to do, nothing
  written. Nothing turns it off: an item's update takes no lot tracking.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "refuses equipment, a code that tracks lots, another organization’s code, and anyone without both permissions, writing nothing (R13, R18)" ·
  [Help](../../client/src/help/guides/en/items.md#start-tracking-lots-tracking) ·
  MC-327
- **Receiving an item not tracked says no lot is asked,** in Receive
  stock and an order's Receive, one grey line under the item; for
  whoever may start tracking it ends with Start tracking lots…, whose
  question opens over the dialog, and once started the dialog asks the
  lot, what was typed kept.
  [test](../../client/src/inventory/receive-stock-dialog.test.tsx) "says under an item not tracked that no lot is asked, offering no start to whoever may not" ·
  [test](../../client/src/inventory/receive-stock-dialog.test.tsx) "starts lot tracking from the line over the dialog, then asks the lot, the quantity kept; Cancel gives focus back to the line" ·
  [test](../../client/src/orders/receive-line-dialog.test.tsx) "says under a line not tracked that no lot is asked, and asks the lot once tracking starts from it" ·
  [Help](../../client/src/help/guides/en/inventory.md#receive-stock-receive) ·
  MC-327
- **Before it starts, the question reads where the code's stock is,**
  each place and how much, and the runs in progress that make the code
  or use it from a place, each to close against the lot; a reader who
  may not see runs reads how many alone. A run still a draft is not in
  progress.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "asks where the stock is, then puts all of it into one lot made for us, noted, every figure as before (R14, R15)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "lists a run only for a reader who may see runs, its count for all (ADR-080)"
- **Started with stock, one lot made for us takes all of it,** at every
  place, a retired one too, which the stock never leaves, its code from
  the lot series, noted as the stock on hand when lot tracking started,
  with the supplier's lot and the expiry when given: one lot change a
  place, Lot tracking started, counted in neither In nor Out. With no expiry
  given, the lot's is not known yet, never Doesn't expire, so it is
  listed under Details to add and stays usable; the question starts on
  Not known yet, shown chosen. On hand, usable, Held,
  Free, Short and Coming read as before, with an expiry not in the past;
  who and when are in the item's History. With nothing on hand, tracking
  turns on alone and no lot is made; from then on, every movement of the
  code takes a lot.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "asks where the stock is, then puts all of it into one lot made for us, noted, every figure as before (R14, R15)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "stores the expiry as not known yet where the question gives none, every figure as before (S6, R15)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "starts for stock at a retired place too, which it never leaves, while a receipt there is still refused (review 74)" ·
  [test](../../client/src/products/product-detail-page.test.tsx) "asks with the places and what each holds, the code it will make, the runs that close against it and that it is one way; Cancel changes nothing (R14)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "turns tracking on alone for a code with nothing on hand: no lot, no movement, and a receipt then asks for one (R13)"
- **The code's whole cost history goes into the lot:** Stock value and
  the average are the same after, what waited for a cost still waits,
  now the lot's, and its cost given later lands on the lot. A batch whose
  run closes after its product started takes its cost on the lot, and a
  run that drew on stock still waiting stays provisional.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--the-cost-goes-with-the-stock-and-what-waits-still-waits) ·
  [ADR-048, amended](../adr/0048-cost.md#amendment-november-2026--the-cost-on-a-lot-change-and-no-average-while-stock-waits-adr-094) ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "moves the code’s whole cost history into the lot: Stock value unchanged, what waited still waits, its cost landing on the lot (R17)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "puts a batch’s cost on the lot, its run closing after its product started (Q2a)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "keeps a run provisional that drew on stock still waiting, once its component started (Q2a)"
- **Goods lent with no lot go into the lot where they are,** at the
  place that stands for their holder, and each lent record names the lot
  from then on, with a line in its History where some are still with
  the holder. The question says so before it starts: each such place
  "4 each with Acme Retail, lent on LN-000012", and "The goods lent on
  LN-000012 go into it too, and each record will name the lot."
  [ADR-099](../adr/0099-goods-with-another-party.md#decision--a-place-that-stands-for-whoever-holds-the-goods-r1-q3a) ·
  [test](../../server/test/holder-places.e2e-spec.ts) "lets Start tracking lots put the goods there into the start lot, where they are (S2a)" ·
  [test](../../server/test/lent-stock-reads.e2e-spec.ts) "lists in Start tracking lots the records whose lent goods go into the lot too, at the holder’s place (S2a, F61)" ·
  [test](../../client/src/products/product-detail-page.test.tsx) "names goods lent as with their holder, on their records, and says they go into the lot too, each record naming it (ADR-099, S2a, F61)" ·
  [test](../../server/test/lent-take-back.e2e-spec.ts) "takes back an item lent before its lot tracking started in its start lot, each record naming the lot with a line in its History; Undo hand-over refused after that, the last take-back still undone (S2a, F62)"
- **A movement of the code begun before the start finishes first,** and
  its stock goes into the lot with the rest; one begun after asks for a
  lot.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "waits for a receipt begun before it, and puts that stock in the lot too (two at once)"
- **Stock that left before the start comes back as it left, then into
  the lot:** a return, an RMA's receipt and a voided shipment's goods
  come back with no lot, then one lot change, from before lot tracking,
  puts them into the lot that took the code's stock, at the cost they
  left at. A return takes that part of a line by quantity, beside the
  lots that shipped after, never more than shipped with no lot, each
  refused saying what to do; the list of what may come back offers it
  apart, with the lot it goes into. So what each lot shipped and what came back of it
  still match. Where the code started with nothing on hand, the first of
  it back makes that lot, made for us, noted the same, its expiry not
  known yet. A code has one such lot, never two, two returns at once
  included, and the database refuses a second whatever writes it.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--the-cost-goes-with-the-stock-and-what-waits-still-waits) ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "takes back a sale shipped before the start by quantity, with no lot as it left, then into the start lot, at the cost it left at (Q3a)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "receives an RMA’s goods shipped before the start the same way, held to what it authorized (Q3a)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "voids a shipment made before the start: its goods back with no lot, as they left, then into the start lot, at the cost they left at (Q3a, #647)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "makes the start lot with the first stock back where the code started with nothing on hand, and puts the rest back in it, at the cost it left at (Q4a)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "makes one start lot for two returns at once, each the first of its code back from before (ADR-094 amended, R12)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "refuses a second start lot for a code, two written at once straight to the table (ADR-094 amended, R12)" ·
  MC-614
- **Stock back from before takes no cost of its own:** where what it
  came from still waits for a cost, it waits too, and the cost given to
  that delivery later follows it into the lot; one given to it is
  refused, saying to cost the delivery it came from.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--the-cost-goes-with-the-stock-and-what-waits-still-waits) ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "carries a cost given later to stock back from before into its lot, which takes none by hand (Q3a, D5)"

## Moving stock to another lot

- **Part of a lot at one place moves into another lot of the same item,
  by whoever may correct counts,** stock.adjust, with a note saying
  why: one of the item's lots, or a new one, its code typed as printed
  or made for us. The stock stays at its place: one lot change, between
  lots, counted in neither In nor Out for the code, its On hand, Held
  and Free as before; with a lot chosen, Out of the first lot and In to
  the second. More than the lot holds there, the lot itself, another
  item's lot or another organization's, no lot and no note are each
  refused, saying what to do, and nothing is written, a code made for
  us using no number.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lot-changes.e2e-spec.ts) "moves part of a lot at one place into another of its lots, its value carried at the first lot’s average, both pools summing, the code’s figures as before (R20, Q1a)" ·
  [test](../../server/test/lot-changes.e2e-spec.ts) "reads a lot change’s second lot back on Movements, Out of the first and In to the second, and the other lot in each lot’s cost history (R20)" ·
  [test](../../server/test/lot-changes.e2e-spec.ts) "refuses more than is there, the same lot, another item’s lot, another organization’s lot or place, no lot, no note, and anyone without stock.adjust, writing nothing (R20, #314)" ·
  [Help](../../client/src/help/guides/en/inventory.md#move-ship-or-correct-move) ·
  MC-328
- **A lot issued to a run still open stays in its lot at the run's
  place,** since the run's close takes from the lots it was issued
  there: a move is refused, naming the run by its reference, or by what
  it plans when it has none, until the run is closed or cancelled; the
  same lot elsewhere moves. Its Actions grey Move to another lot…,
  saying "Issued to run …, still open".
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lot-changes.e2e-spec.ts) "refuses a move out of a lot issued to a run still open, naming the run, until it is cancelled, and its pile says why (review 73)" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "greys Move to another lot… for a lot issued to a run still open, naming the run" ·
  MC-328
- **A new lot starts as the first lot is:** its expiry, and for a code
  made for us its supplier's lot, unless the move gives either; a code
  typed from the box takes no supplier's lot, being the supplier's own,
  and one given for it is refused. A code the item has is chosen among
  its lots, never typed again (the code `lot_code_in_use`).
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lot-changes.e2e-spec.ts) "makes the new lot, typed or made for us, starting with the first lot’s expiry and supplier’s lot unless given (R20, E7)"
- **The value goes with the stock:** the first lot's share at its
  average, out of its pool and into the other lot's, so Stock value is
  the same. Where any of the first lot's stock still waits for a cost,
  the stock moved waits too, listed in Waiting for a cost with the lot
  it came from, until nothing that waited in the first lot before the
  move still does, and its lot gives no average meanwhile. It takes no
  cost of its own, waiting or not: one given to it is refused, naming
  the first lot to give it to.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--the-cost-goes-with-the-stock-and-what-waits-still-waits) ·
  [ADR-048, amended](../adr/0048-cost.md#amendment-november-2026--the-cost-on-a-lot-change-and-no-average-while-stock-waits-adr-094) ·
  [test](../../server/test/lot-changes.e2e-spec.ts) "moves part of a lot at one place into another of its lots, its value carried at the first lot’s average, both pools summing, the code’s figures as before (R20, Q1a)" ·
  [test](../../server/test/lot-changes.e2e-spec.ts) "marks the stock moved as waiting for a cost where some of the first lot’s waits, listed with the lot it came from (R20, 3a)" ·
  [test](../../server/test/costs.e2e-spec.ts) "keeps the stock moved waiting while anything the first lot waited for still does, its pool taking no average, and not after" ·
  [test](../../server/test/costs.e2e-spec.ts) "follows a chain of two moves, each lot waiting until the first receipt is costed" ·
  [test](../../server/test/costs.e2e-spec.ts) "refuses a cost by hand on the stock moved in, naming the lot to cost"
- **A cost given later follows each unit once, in proportion,** a
  delivery's cost set or corrected, or a batch's at its run's close.
  From the stock's arrival on, each row out of the lot takes the
  delivery's units in proportion: the quantity out times the delivery's
  units still in the lot just before, over what the lot held then. What
  a shipment took is gone; what a move took takes its share of the cost
  to the lot it went to, and on from there to any lot it moved to next;
  what the lot still holds keeps its share, and never more: of 60 at
  2.00 and 40 with no price, 90 shipped and the 40 costed at 2.00, the
  10 left hold 20.00. Stock back by a later move arrives again, carrying
  only its own units' share, so a unit is counted once: of 10 received,
  6 shipped and the 4 left moved A → B → A → C, C holds the 4's share
  and the 6's is gone. A return on the order, or a shipment voided,
  brings back its part of what its shipment took, held again rather
  than gone, stock back from before lot tracking too, into the start
  lot that holds the delivery's history: of 10 with no price, 6
  shipped, tracking started on the 4 left and 3 returned, the 10
  costed at 10.00, 70.00 is held and 30.00 issued; a "Returned"
  receipt with no order brings back none. Stock that comes back after
  the cost was given, an order's return, a voided shipment or a supplier
  return's ship back undone, brings back its share of what that cost put
  to issued, on its own row, with a row against issued for each cost
  given since: in the example the 3 returned after the cost come back at
  30.00, and the lot ends at 70.00 held and 30.00 issued, as in the
  other order (#693). A lot's cost history reads that row as "Cost back
  with stock that returned", an amount coming in, beside "Cost of stock
  already gone" (S1a). Nothing already recorded changes: a return
  recorded before this rule keeps its value. None of the stock moved is
  recorded as gone, and each lot's cost history shows the part carried
  on, or the part that came, naming the other lot. The answer to a cost
  given names each lot it followed stock to, with its amount.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--the-cost-goes-with-the-stock-and-what-waits-still-waits) ·
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#a-late-cost-follows-each-unit-once-in-proportion) ·
  [test](../../server/test/costs.e2e-spec.ts) "carries 40.00 of 80.00 to the 50 moved, 20 of them the receipt’s by what the lot held: each lot 100.00 for 50, nothing issued, Stock value 200.00" ·
  [test](../../server/test/costs.e2e-spec.ts) "splits what stays after the move as ADR-048 does: 10 received, 5 shipped, 2 of the 5 left moved, costed at 10.00, 20.00 follows, 30.00 held, 50.00 issued" ·
  [test](../../server/test/costs.e2e-spec.ts) "values both lots of one receipt part moved and costed once, nothing issued" ·
  [test](../../server/test/costs.e2e-spec.ts) "gives the second lot the same share whatever the first ships after the move" ·
  [test](../../server/test/costs.e2e-spec.ts) "follows stock moved and moved back, the part back held in the first lot" ·
  [test](../../server/test/costs.e2e-spec.ts) "holds no more than the stock back in the first lot: 10 received, 6 shipped, the 4 left moved away and back, costed at 10.00, 40.00 held and 60.00 issued" ·
  [test](../../server/test/costs.e2e-spec.ts) "carries each unit once, through a lot it left and came back to: 10 received, 6 shipped, the 4 left moved A → B → A → C, costed at 10.00, C holds 40.00 and 60.00 is issued (#678)" ·
  [test](../../server/test/costs.e2e-spec.ts) "keeps a lot’s share of a late cost and no more: 60 at 2.00 and 40 with no price, 90 shipped, the 40 costed at 2.00, 8.00 held, 72.00 issued, the 10 left holding 20.00 (#677)" ·
  [test](../../server/test/costs.e2e-spec.ts) "issues nothing for a shipment voided before the cost came: 10 with no price, 6 shipped and voided, costed at 10.00, 100.00 held" ·
  [test](../../server/test/costs.e2e-spec.ts) "brings back the share of what a return brings back: 10 with no price, 6 shipped, 3 of them returned on the order, costed at 10.00, 70.00 held and 30.00 issued" ·
  [test](../../server/test/costs.e2e-spec.ts) "brings back a return’s part of what its shipment took from a mixed lot: 9 of the 90 back at 1.20 before the cost, 64.80 issued, the 19 on hand holding 38.00" ·
  [test](../../server/test/costs.e2e-spec.ts) "brings back on a return the late cost given while its goods were away, as in the other two orders: 10 with no price in each of three lots, 6 shipped, 3 returned, costed at 10.00 before the shipment, while away or after the return, each lot’s 7 holding 70.00; costed again at 12.00, 84.00 (#693)" ·
  [test](../../server/test/costs.e2e-spec.ts) "brings back on a voided shipment the late cost given while its goods were away, as in the other two orders: 10 with no price in each of three lots, 6 shipped and voided, costed at 10.00 before the shipment, while away or after the void, each lot’s 10 holding 100.00, nothing left issued; costed again at 12.00, 120.00 (#693)" ·
  [test](../../client/src/costs/lot-cost-panel.test.tsx) "names a ship back and its undo as Movements does, and a late cost back with its stock as coming in" ·
  [test](../../client/e2e/costs.spec.ts) "a lot’s cost, a ship back, a cost corrected while its 12 were away, then its undo: each row in Movements’ words, the cost back with them coming in (ADR-098, R8, S1a)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "brings back a return’s share of a cost given later where stock was on hand at the start, its history in the start lot (F9, review 74)" ·
  [test](../../server/test/costs.e2e-spec.ts) "carries a correction after the move, upward and then downward, by what the lot held when it moved" ·
  [test](../../server/test/costs.e2e-spec.ts) "carries a batch’s cost at close to its output moved to another lot before it" ·
  [test](../../server/test/costs.e2e-spec.ts) "gives a cost and a move at once, neither waiting on the other (two at once)" ·
  [test](../../server/test/cost-follows.e2e-spec.ts) "holds the four checks after a receipt is costed late, over generated receipts, shipments, sales returned or voided, ship backs undone, moves between three lots, and lot tracking started part way"
- **Movements names both lots of a lot change,** the lot it leaves and
  the lot it enters, and each lot's cost history names the other. Lot
  tracking started, and stock back from before, name the lot entered
  alone, there being no first.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../server/test/lot-changes.e2e-spec.ts) "reads a lot change’s second lot back on Movements, Out of the first and In to the second, and the other lot in each lot’s cost history (R20)" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "counts a lot change in neither In nor Out for its code, and Out of the lot it left, a lot started with none before it"
- **A lot change reads as the action that made it,** never "Lot
  changed": its reason Lot tracking started, Moved to another lot or Back
  from before lot tracking, on Movements, an item's Latest movements and
  the export's Reason, its Reason code still lot_change; its change "put
  900 each into a lot" for the first and the last, "moved 80 each to
  another lot" between two, with ", counted in neither" for one code;
  its place written once in From → to, with no arrow, since the stock
  did not move, the export keeping both From and To. The Reason filter
  keeps one option for the three, Lot changes, which no row says. A
  move's entry in the Activity log names both lots, To lot after the
  lot it left, each a link, its reason Moved to another lot.
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--a-lot-change-is-one-movement-counted-in-neither-in-nor-out) ·
  [test](../../client/src/inventory/movements-page.test.tsx) "reads a move between lots as Moved to another lot, its place once, both its lots each a link, and why" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "reads lot tracking started and stock back from before as their actions, each put into a lot at its place, written once" ·
  [test](../../client/src/inventory/movements-page.test.tsx) "offers the three kinds of lot change as one Reason, Lot changes, its chip saying so" ·
  [test](../../server/test/lot-changes.e2e-spec.ts) "moves part of a lot at one place into another of its lots, its value carried at the first lot’s average, both pools summing, the code’s figures as before (R20, Q1a)" ·
  [test](../../server/test/lot-tracking.e2e-spec.ts) "takes back a sale shipped before the start by quantity, with no lot as it left, then into the start lot, at the cost it left at (Q3a)" ·
  [test](../../server/src/core/audit/audit-words.spec.ts) "reads a move between lots as Moved to another lot, naming the lot it went to after the lot it left" ·
  [test](../../server/src/core/audit/audit-words.spec.ts) "names a filter on lot changes as the filter does, Lot changes" ·
  [Help](../../client/src/help/guides/en/movements.md#words-youll-meet-words) ·
  MC-331

## Counting in found stock

- **Stock found where an item has never been is counted in by Correct
  the count,** its reason found: into any place that holds stock
  directly, and for an item tracked by lot, one of its lots or a new lot
  made with the count, in the same write, its code typed or made for us. It needs stock.adjust, as
  every correction does, and a note. A place with places inside it is
  refused, as for every movement, and nothing is written.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#decided-before-building) ·
  [test](../../server/test/stock.e2e-spec.ts) "makes a new lot with the count, at a place the item never was, and says it waits for a cost" ·
  [test](../../server/test/stock.e2e-spec.ts) "refuses a place that is not a leaf, as every movement, and makes no lot" ·
  [test](../../client/src/inventory/inventory-page.test.tsx) "ends a code’s opened places with Count it in…, and Escape returns to it" ·
  [Help](../../client/src/help/guides/en/inventory.md#move-ship-or-correct-move) ·
  [test](../../client/e2e/stock.spec.ts) "Count it in…, Save correction: a found correction into the place, a new lot made, “Counted in 12 each of E2E-VITC at E2E Shelf C3, new lot VC-0310. It waits for a cost.”; Stock, the row open at its new place" ·
  [test](../../client/e2e/stock.spec.ts) "Count it in…, Save correction, no lot chosen: “Choose one of its lots, or a new lot.” at its field, focus on it" ·
  MC-322
- **A new lot's code must be one the item does not have yet:** a code
  it has is refused, naming that lot, at the new lot's code (the code
  `lot_code_in_use`), before anything is written; one of its lots is
  chosen as such. Count it in says its lot must be new, which the write
  says and its reason never does (#649's 46). Receiving the same code
  again still adds to that lot.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#decided-before-building) ·
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--our-own-lot-codes-by-a-format-beside-document-numbering) ·
  [test](../../server/test/stock.e2e-spec.ts) "refuses a new lot whose code the item has, naming it at its field, and writes nothing" ·
  [test](../../server/test/lots-at-receipt.e2e-spec.ts) "tells a new lot by what the write says, never by the movement’s reason" ·
  [test](../../client/src/inventory/count-in-dialog.test.tsx) "says a code the item has at the lot number, focused there" ·
  MC-322
- **Found stock waits for a cost in a new lot, for an item with no cost
  yet, and wherever any of the stock it joins still waits for one,** the
  lot's, or the item's for one with no lots, even a part of it (#650).
  Its message says so, linked to Stock value's Waiting for a cost for a
  reader who may see costs, where it is given its cost on its own line.
  Otherwise found stock rides at its lot's average, or the item's for
  one with no lots.
  [ADR-093, amended](../adr/0093-inventory-and-movements.md#decided-before-building) ·
  [ADR-094](../adr/0094-lots-at-receipt.md#decision--the-cost-goes-with-the-stock-and-what-waits-still-waits) ·
  [ADR-048, amended](../adr/0048-cost.md#amendment-november-2026--the-cost-on-a-lot-change-and-no-average-while-stock-waits-adr-094) ·
  [test](../../server/test/stock.e2e-spec.ts) "makes a new lot with the count, at a place the item never was, and says it waits for a cost" ·
  [test](../../server/test/stock.e2e-spec.ts) "counts into a lot the item has at its average, not waiting for a cost" ·
  [test](../../server/test/costs.e2e-spec.ts) "counts found stock into a lot whose receipt waits for a cost as waiting too, listed, and costed on its own line" ·
  [test](../../server/test/costs.e2e-spec.ts) "takes no average from a pool only part of whose stock waits, and takes one again once none does (2a)" ·
  [test](../../client/src/inventory/count-in-dialog.test.tsx) "makes a new lot with the count, saying it waits for a cost, linked to Waiting for a cost" ·
  [Help](../../client/src/help/guides/en/inventory.md#move-ship-or-correct-move) ·
  MC-322
- **A return with no cost it shipped at lands at its lot's average,**
  or the item's for one with no lots, where that lot has stock on hand
  and none of it waits for a cost; its row in the lot's cost history
  says "at the lot's average", and Set cost may correct it. Otherwise
  it waits, and Set cost takes a cost on its own row, as for a receipt
  with no price. Two returns have none: an order's return whose
  shipment left before costs were kept, and a "Returned" receipt with
  no order. A return with a shipped cost comes back at it, with what
  a cost given late since put to issued for it (#693), and Set cost
  refuses it, saying so. Which rows take a cost is the server's
  to say on each row, so Stock value offers Set cost on those alone.
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#a-return-with-no-shipped-cost) ·
  [ADR-048, amended](../adr/0048-cost.md#amendment-november-2026--a-late-cost-follows-each-unit-once-in-proportion-a-return-with-no-shipped-cost-adr-094s-amendment-678-677-661) ·
  [test](../../server/test/valuation.e2e-spec.ts) "lands an order’s return at its pool’s average, marked so, and Set cost corrects it" ·
  [test](../../server/test/valuation.e2e-spec.ts) "lets an order’s return that waits, its pool empty, take a cost on its own row" ·
  [test](../../server/test/valuation.e2e-spec.ts) "lands a “Returned” receipt with no order at its lot’s average, and its lot’s history says so" ·
  [test](../../server/test/valuation.e2e-spec.ts) "lets a “Returned” receipt wait where its pool waits, and take a cost" ·
  [test](../../server/test/valuation.e2e-spec.ts) "takes a return back at the cost it shipped at" ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "offers Set cost on the rows the server says take one, and on no other" ·
  [test](../../client/src/costs/lot-cost-panel.test.tsx) "says a return came back at the lot’s average where the server marks it so" ·
  [test](../../client/e2e/costs.spec.ts) "Stock value, a return with no shipped cost that waits, Set cost: saved, “Cost set”; nothing left waiting (R16)" ·
  [Help](../../client/src/help/guides/en/stock-value.md#give-stock-its-cost-costs) ·
  MC-806

## Stock value

- **Stock value lists its pools fifty at a time,** a pool being an item
  without lots or one lot of an item: by the item unless asked, its name
  as the reader sees it, then its code, its stock with no lot first and
  then its lots by code; or by the value, the largest first or the
  smallest, the item's order breaking ties. The next fifty follow the
  last one shown, never repeating or skipping one; a place in the list
  it did not give, or one given for another sort, is refused. Each pool
  names its item in the reader's language, with its code.
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#the-waiting-set-and-stock-value-by-the-page) ·
  [test](../../server/test/costs.e2e-spec.ts) "reads every pool once over its pages, a page holding its rows and its cursor alone, and the export every pool (R6)" ·
  [test](../../server/test/costs.e2e-spec.ts) "sorts by the item, and by the value either way, the item breaking ties, over its pages (R6)" ·
  [test](../../server/test/costs.e2e-spec.ts) "refuses a cursor not in the list, one made for another sort among them, and a sort or a page size it does not know (R6)" ·
  [test](../../server/test/item-names.e2e-spec.ts) "lists every operation that names an item, each reading the language or keeping the base" ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "shows fifty more below with focus on the first new row, keeping the rows when that fails, the total the whole’s and read once" ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "sorts by value, the largest first and again the smallest, and back by the item" ·
  [test](../../client/e2e/costs.spec.ts) "Stock value, the Value header, press: largest first; again, smallest first; the sort in the address; the Item header, the order before; Back, the page before, as every list’s sort" ·
  [Help](../../client/src/help/guides/en/stock-value.md#read-the-value-read) ·
  MC-802 · MC-807
- **Stock value's total and Provisional are every pool's, whatever is
  read or found,** never the sum of the rows shown: a read of their own
  beside the list, as Stock's counts are, asked as the page opens and
  after a cost is set, never for a find, the next fifty or a sort. With
  them, how many pools there are; a find asks how many it matches
  alone (review 61): "Showing 50 of … items and lots" under the list,
  and beside the find box, while one is typed, "… of … match". Its
  export still writes every pool, the way to read them all at once.
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#settled-at-the-stop) ·
  [test](../../server/test/costs.e2e-spec.ts) "totals every pool, and counts alone the pools a find matches, as many as its pages hold (R6, review 61)" ·
  [test](../../server/test/costs.e2e-spec.ts) "reads every pool once over its pages, a page holding its rows and its cursor alone, and the export every pool (R6)" ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "finds what is typed, how many match beside it, says when nothing matches with Clear the search, the total as it was" ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "shows fifty more below with focus on the first new row, keeping the rows when that fails, the total the whole’s and read once" ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "sorts by value, the largest first and again the smallest, and back by the item" ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "reads the totals again with the first page after Set cost" ·
  [test](../../client/e2e/costs.spec.ts) "Stock value, Find an item or a lot, type: the pools that match and how many, a lot found by its former code saying “was”; the total as it was; the find in the address; Clear the search" ·
  MC-802 · MC-807
- **A provisional pool worth nothing says “Waits for a cost” in place of
  its unit cost,** every unit of it waiting, where 0.00 would read as a
  price; its value and its Provisional mark stay, and Set cost clears
  it. A provisional pool worth more than nothing keeps its figure, and a
  pool not provisional is untouched, one received free still at 0.00.
  Its export says the same: that pool's Unit cost cell is empty, its
  Value and Provisional as ever.
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#the-waiting-set-and-stock-value-by-the-page) ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "says “Waits for a cost” in place of the unit cost of a provisional pool worth nothing, a pool of which a part waits keeping its figure" ·
  [test](../../server/test/costs.e2e-spec.ts) "exports no unit cost for a provisional pool worth nothing, one of which a part waits and one received free keeping theirs" ·
  [Help](../../client/src/help/guides/en/stock-value.md#read-the-value-read) ·
  MC-808
- **Stock value's screen keeps what a list keeps (#544, #473, #296):**
  Show 50 more puts focus on the first new row; a next page that fails
  keeps the rows, says so and offers Try again; Back from a lot or an
  item returns to the row left, the pages read again; a find nothing
  matches says "Nothing matches “…”." with Clear the search; the Value
  header puts the largest first and again the smallest, and the Item
  header puts the item's order back, each in the address; each row
  names its item by the shared name and code cell, and a lot corrected
  under a new code shows its newest former code in grey under its code.
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#the-waiting-set-and-stock-value-by-the-page) ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "shows fifty more below with focus on the first new row, keeping the rows when that fails, the total the whole’s and read once" ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "finds the rows shown and the row left from on Back from a lot after Show 50 more" ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "finds what is typed, how many match beside it, says when nothing matches with Clear the search, the total as it was" ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "names each pool by its item, a link, with its code, and its lot a link" ·
  [test](../../client/src/costs/stock-value-page.test.tsx) "says a corrected lot’s latest former code under its code, and nothing for a lot never corrected" ·
  [test](../../client/e2e/costs.spec.ts) "Stock value, Show 50 more: the next page, focus on its first new row; a failed page says so, with Try again; Back from a lot, the row left" ·
  [test](../../client/e2e/costs.spec.ts) "Stock value, Find an item or a lot, type: the pools that match and how many, a lot found by its former code saying “was”; the total as it was; the find in the address; Clear the search" ·
  [test](../../client/e2e/costs.spec.ts) "Stock value, the Value header, press: largest first; again, smallest first; the sort in the address; the Item header, the order before; Back, the page before, as every list’s sort" ·
  [Help](../../client/src/help/guides/en/stock-value.md#read-the-value-read) ·
  MC-807
- **Stock value finds a pool by its item, as every search matches an
  item, or by its lot's code, supplier's lot or a former code,** any
  part of each.
  [ADR-094, amended](../adr/0094-lots-at-receipt.md#the-waiting-set-and-stock-value-by-the-page) ·
  [test](../../server/test/costs.e2e-spec.ts) "finds a pool by its item’s name or code or by its lot’s code (R6)" ·
  [test](../../server/test/costs.e2e-spec.ts) "finds a pool by its lot’s former code, the pool saying the latest, and counts it (R9, R10)" ·
  partly tested
