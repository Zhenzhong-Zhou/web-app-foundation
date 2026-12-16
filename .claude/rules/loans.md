---
paths:
  - "server/src/modules/loans/**"
  - "server/src/database/schema/{lent-records,lent-record-lines,lent-record-lots,lent-record-sales,lent-record-take-backs,lent-record-closes,lent-record-day-moves,lent-record-undone-hand-overs,borrowed-records}.ts"
  - "client/src/loans/**"
  - "server/test/{lent-records,lent-hand-over,lent-hand-over-now,lent-hand-over-places,lent-hand-over-places-generated,lent-take-back,lent-close,lent-undone,lent-value,lent-reads,lent-stock-reads,holder-places,late-notices,borrowed-records,borrowed-corrections,consignment-records,consignment-report-sold,consignment-reads,consignment-back-and-day}.e2e-spec.ts"
  - "client/e2e/{lent-records,lent-and-borrowed,lent-reads,lend-from-a-lot,borrowed-corrections,consignment}.spec.ts"
---

# Lent and borrowed: the code rules, for Claude

It loads when Claude reads, writes or edits a file its `paths` match.

What goods with another party allow, refuse and work out is in
[`docs/rules/loans.md`](../../docs/rules/loans.md), for people; a commit
that changes one of those rules updates it (ADR-087).

- **Raising moves nothing.** Stock moves at Hand over, Take back, Close
  and Report sold alone, each the record's own move (`byRecord`), never
  with `recipientPartnerId` (ADR-099, F54).
- **Each save locks the record first, then the codes,** `lockRecord` and
  `lockCodes`, before what is with the holder is read, so two takes
  sent at once leave the figures right (ADR-099 E7, ADR-095).
- **What is with a holder is `recordLots`' alone,** lent less back,
  closed and sold, in SQL, never kept; each save and `holdersApart`
  read it (ADR-099 R4, R5, E10).
- **Take from's figures are Hand over's proposal,** every place's in one
  statement (`takeFromFigures`) from the pieces `proposalOf` reads; its
  `asked` and `rest` steps copy `askedPiles`', so change both, the
  generated test holding them; a holder's place in neither (ADR-099
  S27a, K21; #882).
- **Take-backs and closes count only what stands:** one undone is kept
  for History, and `recordLots` and every sum leave it out (S29a, K8).
- **Undo close writes one movement for each it reverses,** naming it in
  `reverses_movement_id` (unique: the backstop for two at once); the
  value comes back with `valueAway` (ADR-099 S13a, ADR-098). Undo
  hand-over and take-back are transfers back, naming none.
- **A lot "expires before the day back" is `shortDated`** with the days
  to that day (`due-back.ts`), the one test a customer's minimum shelf
  life uses (ADR-099 S6a, S11a, ADR-097).
- **A holder's place is the application's,** made inside the caller's
  transaction by `holder-places.ts`; no route that takes a place accepts
  it, refused at the edge by `place-fields.ts`' names; a site of our own
  is the one whose holder is empty; only Report sold ships from it
  (`reported-sales.ts`) (ADR-099 R1, S3a).
- **The number is `takeNumber` inside the saving transaction,** LN-,
  CSG- and BW-, so a refused raise hands it back (ADR-073's amendment).
- **A borrowed record writes no stock row, count or value;** it is the
  only thing that holds the goods (ADR-099 R7).
- **Reads that count or list lent records by status keep to loans** by
  `LOANS_ONLY`; one test holds them all (ADR-099 CS2a).
- **A late day is worked out by Postgres from the organization's today,**
  never the browser's clock; Home's tiles count the list's filters
  (ADR-052, ADR-099 R6, S16a).
- **Writes are `@Audited`, every reason and note out of the payload;**
  a preview writes nothing (ADR-018).
- **Each table carries `organization_id`,** so the export and a deletion
  reach it; the export's glossary words its columns (ADR-070;
  [conventions.md](../../docs/conventions.md#a-new-table-and-the-organizations-export)).
