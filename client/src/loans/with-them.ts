import type {
  LentRecordDetail,
  LentRecordLine,
  LentRecordLot,
} from '../api/types.gen';
import { isZero } from '../lib/decimal';

/**
 * One lot of a line still with the holder, or an item without lots: what
 * Take back and Close offer, a row each (ADR-099, R4, R5; v1's record
 * board), Still with them the server's (lent less back less closed).
 */
export interface WithThemRow {
  /** Its place in the dialog, for its fields' ids. */
  index: number;
  line: LentRecordLine;
  lot: LentRecordLot;
}

/** Every lot still with the holder, in the record's order. */
export function rowsWithThem(record: LentRecordDetail): WithThemRow[] {
  return record.lines
    .flatMap((line) =>
      line.lots
        .filter((lot) => !isZero(lot.stillWithThem))
        .map((lot) => ({ line, lot })),
    )
    .map((row, index) => ({ ...row, index }));
}

/**
 * The row a server's refusal names, by its lot's code or else its item's,
 * as Hand over places one: the refusals carry no line id. Null when none.
 */
export function rowNamed(
  rows: WithThemRow[],
  message: string,
): WithThemRow | null {
  return (
    rows.find((row) => row.lot.lotCode && message.includes(row.lot.lotCode)) ??
    rows.find((row) => message.includes(row.line.sku)) ??
    null
  );
}
