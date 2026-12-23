---
paths:
  - "server/src/modules/stock/**"
  - "server/src/database/schema/{stock-levels,stock-movements,stock-valuations,valuation-pools,lots,reorder-points,code-facts,count-sheets,count-sheet-lines}.ts"
  - "client/src/inventory/**"
  - "client/src/settings/count-sheets-form.tsx"
  - "server/test/{stock,movements,lot-trace,valuation,reservations,samples,reorder-points,reorder-position,low-stock-notices,code-figures,code-facts,count-sheets,count-sheet-tables}.e2e-spec.ts"
  - "server/test/utils/{valuation,reorder-world}.ts"
  - "client/e2e/{inventory,movements,count-sheets}.spec.ts"
---

# Stock: the code rules, for Claude

It loads when Claude reads, writes or edits a file its `paths` match.

What to keep true when changing stock's code. What stock allows,
refuses and works out is [`docs/rules/stock.md`](../../docs/rules/stock.md),
updated with the rule it states (ADR-087).

- **Quantity is a ledger.** Every change is a movement, written through
  `StockService.recordWithin` in the same transaction as its
  `stock_levels` row; nothing else writes a quantity (ADR-023).
- **The `stock_levels` row is the lock,** taken first by an insert that
  makes it if missing; `CHECK (quantity >= 0)` is the backstop, not the
  check (ADR-025).
- **Quantities are `numeric(18, 4)`,** worked out in Postgres; the
  client formats with `displayQuantity`, adding nothing up (ADR-025).
- **Rules across tables live in the service,** asserted in e2e, never in
  a trigger: a lot exactly when the variant tracks lots, and a movement's
  locations leaves (ADR-023 to ADR-025, ADR-094).
- **Holds are computed, never stored.** What spends unheld stock takes
  `lockProduct`, several in `inVariantOrder`; adjustments and transfers
  are not checked (ADR-045).
- **Usable stock is one rule,** `usable-stock.ts`: its readers take
  `usableByLocation`, `usableByItem`, `onHandByUse` or `usableInLot`,
  never a copy (ADR-045, ADR-085, ADR-093).
- **A code's figures are one read,** `codeFigures`, shaped as its
  header says; never a screen's own sum; held is `holdsSql`'s (ADR-093).
- **Kept facts are `keepCodeFacts`' alone** (`code-facts.ts`, ADR-095),
  a save's or fill's (`code-facts-upkeep.ts`) last statement,
  `lockCodes` its first; the rest `workedOutFacts`, the same rule; read
  behind `factsRead` (`code-facts-readers.spec.ts`).
- **Inventory's grouped read is `stock-grouped.service.ts`:** a row per
  code from `codeFigures`, a figure sort `sortedFigure` unioned with
  the codes, never joined; the Lot view of `stockRowsOf`'s rows.
- **A place's name, code and path only with `locations.view`,** its
  id always (96a): Stock, a lot's trace, Movements; the path by
  `place-paths.ts`.
- **Movements is `movementPage` (`movement-view.ts`):** page, then
  joins; `created_at desc nulls last`, id; `cardOf`, `changeOf` and
  `onHandByItem` give In, Out, `change`, balance and period;
  `orderId` 403 without `orders.view`.
- **The lines behind a code's figures are `code-lines.ts`:** Coming's
  documents, Held's sales and the usable lots without places, each by
  its figure's rule; Where it stands reads them, each part gated by its
  permission (ADR-080).
- **Undo close names each movement it reverses** in
  `reverses_movement_id`; `comesBack` and `movementsReversed`
  (`valuation.ts`) bring its value back by it (ADR-099 S13a).
- **A movement keeps its SKU as text,** its reference the server's,
  never the client's; an adjustment needs a note, every movement its
  actor (ADR-023, ADR-042).
- **Lot allocation is worked out in SQL,** earliest expiry first by
  default (ADR-039).
