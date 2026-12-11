import type {
  LentRecordDetail,
  LentRecordLine,
  LentRecordLot,
} from '../api/types.gen';
import { isZero } from '../lib/decimal';
import { lineRefused } from './line-refused';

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
 * The row a server's refusal is about, by the line and lot its code
 * carries (lineRefused, review 11): that lot of that line, else the line's
 * first row. Null when it names none.
 */
export function rowRefused(
  rows: WithThemRow[],
  caught: unknown,
): WithThemRow | null {
  const at = lineRefused(caught);
  if (!at) return null;
  const ofLine = rows.filter((row) => row.line.id === at.lineId);
  return ofLine.find((row) => row.lot.lotId === at.lotId) ?? ofLine[0] ?? null;
}
