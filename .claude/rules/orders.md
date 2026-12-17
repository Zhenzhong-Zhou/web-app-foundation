---
paths:
  - "server/src/modules/orders/**"
  - "server/src/database/schema/{orders,order-lines,order-returns,shipments,pick-lists}.ts"
  - "client/src/orders/**"
  - "server/test/{orders,shipments,returns,pick-lists}.e2e-spec.ts"
  - "client/e2e/{orders,shipping,returns,pick-list,ship-from}.spec.ts"
---

# Orders: the code rules, for Claude

It loads when Claude reads, writes or edits a file its `paths` match.

What orders allow, refuse and work out is in
[`docs/rules/orders.md`](../../docs/rules/orders.md), for people; a commit
that changes one of those rules updates it (ADR-087). Picking, expiry and
places are [`stock.md`](../../docs/rules/stock.md)'s.

- **An order moves by `ALLOWED_FROM` alone** (`order-lifecycle.service.ts`),
  `update` built field by field, never spread; the DTO has no direction
  or partner (ADR-027, ADR-023).
- **`loadOrder` first, locked,** and a line through its order too
  (`loadLine`, `requestedLines`): another order's line, or another
  organization's anything, reads as not found (ADR-003; #26).
- **A save that changes a code's figures takes `lockCodes` before it
  reads and `keepCodeFacts` last:** `lockOrderCodes` for a status
  change or a void, in `inVariantOrder` where several codes move
  (ADR-095, 11a; ADR-023).
- **Stock moves only through `StockService.recordWithin`,** each movement
  naming its order, shipment or return; a void adds an `adjustment` and
  deletes nothing (ADR-023, ADR-041).
- **A counter is arithmetic in SQL,** its check constraint translated to a
  refusal that names its own limit; ship's and a return's stay apart on
  purpose (ADR-025, ADR-043).
- **Prices, billing and pick lists reach a reader only through
  `OrderSight`:** the server sends none rather than the screen hiding it
  (`sightOf`, ADR-080); a response is a DTO class (ADR-068).
- **The list's rules are one set:** `outstandingOrder`, `lateOrder`,
  `fulfillmentOf` and `inFull` serve the list, its row label and Home's
  counts, each kept a boolean the planner can walk (ADR-058; ADR-051).
- **A write is `@Audited` under `resourceType: 'order'` with its `fields`
  named;** free text, a note or a reason, never in the payload, a change
  naming both sides by `recordPrevious` (ADR-018, ADR-076). The void
  writes its own rows, awaited in order: a reported sale's cancel, by
  the order's own rule, after its own (CS12a, CS15a).
- **A notice is sent after the transaction,** to `TOLD.closedShort` (ADR-036).
- **Picking is `stock/lot-allocation.ts`'s,** the expired test
  `stock/not-expired.ts`'s: no second copy, on either side (ADR-097).
- **What a pick list covers is `coveredLines`, its "since the print"
  `sinceThePrint`,** in `pick-lists.ts`, which Ship's `assertOnList`
  and Ship from's `covered` read: no second copy (ADR-097, R14).
- **What a shipment differs from its list is `differencesOf`,** by ids,
  for Ship and the tab alike (R15); its names' rule, `assertSignedNames`
  (R16).
- **A refusal names what to do next,** and the status or the quantity it
  stands on, in the reader's language
  ([conventions.md, Adding text](../../docs/conventions.md#adding-text)).
