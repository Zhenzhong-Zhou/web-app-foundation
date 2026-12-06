---
paths:
  - "server/src/modules/return-authorizations/**"
  - "server/src/database/schema/return-authorization*.ts"
  - "client/src/rmas/**"
  - "server/test/return-authorizations.e2e-spec.ts"
  - "client/e2e/returns.spec.ts"
---

# Return authorizations: the code rules, for Claude

It loads when Claude reads, writes or edits a file its `paths` match.

What an RMA allows, refuses and works out is in
[`docs/rules/return-authorizations.md`](../../docs/rules/return-authorizations.md),
for people; a commit that changes one of those rules updates it (ADR-087).

- **Every write after raising starts at `lockOpen`,** which locks the row
  and refuses anything not open; a return that names an RMA is locked by
  `lockForReceipt` inside the returns transaction, so two boxes queue
  (ADR-047).
- **Limits are compared in SQL, in one statement,** and refuse before any
  write: what the customer holds, what an RMA has left (ADR-025, ADR-047).
- **A line's Received and the RMA's goods are `receivedOn`'s:** the one
  rule, summed by `goodsOf` where every line has one unit, null otherwise;
  no screen adds quantities (ADR-055; ADR-098, R10).
- **The ceiling at raising is shipped less returned,** not less other open
  RMAs; the dock and the credit hold their own limits (ADR-047).
- **The number is taken after every refusal,** in the same transaction, so
  a refused RMA leaves no gap (`takeNumber`; ADR-073).
- **Send back to** is `assertSite`, then `siteShippedFrom`, then
  `onlySite`, and the table's check holds that nothing comes back means no
  site (ADR-071, amended).
- **A replacement is a draft sale at zero** with `priceSource` manual,
  numbered from the sale series; it returns only the order's id, since
  orders depends on this module (ADR-047).
- **A response is its declared class,** projected field by field, an
  item named in the reader's language by `namesIn` (ADR-068, ADR-056).
- **Every write is `@Audited`,** a reason and a note out of the payload
  (ADR-018, ADR-076).
- **Each button asks `useCan`** for its own permission; none is shown to a
  role that would be refused (ADR-080).
- **The PDF is a `Printable`** sent beside its read under
  `return_authorizations.view`
  ([conventions.md, A new printed document](../../docs/conventions.md#a-new-printed-document)).
- **A refusal's text is a message id** in all three languages, saying what
  to do next ([CLAUDE.md](../../CLAUDE.md#rules-of-this-repository)).
