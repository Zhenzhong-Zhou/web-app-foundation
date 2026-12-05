---
paths:
  - "server/src/modules/supplier-returns/**"
  - "server/src/database/schema/supplier-return*.ts"
  - "client/src/supplier-returns/**"
  - "server/test/supplier-return*.e2e-spec.ts"
  - "client/e2e/supplier-returns.spec.ts"
---

# Supplier returns: the code rules, for Claude

It loads when Claude reads, writes or edits a file its `paths` match.

What goods going back to a supplier allow, refuse and work out is in
[`docs/rules/supplier-returns.md`](../../docs/rules/supplier-returns.md),
for people; a commit that changes one of those rules updates it
(ADR-087).

- **Raising moves nothing.** Stock, its value and every count change at
  Ship back alone; a change, a cancel, a ship back and an undo each take
  `lockReturn` or `lockOpen` first and refuse by status (ADR-098).
- **How much of a line may still go back is `return-limits.ts`'s,**
  worked out once and sent; no screen adds or subtracts a quantity or a
  sum (ADR-025, ADR-055, ADR-098 R2).
- **The credit expected is one piece of SQL,** `credit-expected.ts`: the
  read, the list and the preview all ask it, so the dialog shows what the
  page shows after (ADR-098 R5).
- **A ship back is `StockService.recordWithin` for each lot on each
  shelf,** the code's lock before its stock is read; its cost and its
  undo's are `valuation.ts`'s, with no second copy (ADR-048's amendment,
  ADR-095, ADR-098 R3 and R4).
- **A purchase line's Returned moves in the ship back's transaction,**
  and Received never falls; the database's check is the backstop
  (ADR-043's amendment, ADR-098).
- **The number is `takeNumber` inside the saving transaction,** so a
  refused raise hands it back (ADR-073's amendment).
- **Every amount is left out of a response without
  `orders.view_prices`,** and a place's name without `locations.view`:
  the DTO projects, the page never hides (ADR-068, ADR-080).
- **Writes are `@Audited` with the note and every reason out of the
  payload;** the preview is listed `NOT_AUDITED` with its reason
  (ADR-018).
- **A refusal the dialog offers a way out of carries its code** through
  `withCode` (`supplier_return_number_needed`;
  [conventions.md, Error codes](../../docs/conventions.md#error-codes)).
- **The paper is a `Printable`** sent beside its read, no price, under
  `orders.view` (ADR-071's amendment;
  [conventions.md, A new printed document](../../docs/conventions.md#a-new-printed-document)).
- **Each table carries `organization_id`,** so it is in the export and
  goes with a deletion; the export's glossary gives its columns in words
  (ADR-070;
  [conventions.md, A new table and the organization's export](../../docs/conventions.md#a-new-table-and-the-organizations-export)).
