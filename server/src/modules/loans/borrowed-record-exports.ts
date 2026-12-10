import { asQuantity, type ExportColumn, inWords } from '../../common/export';
import { HEADERS } from '../../common/export-headers';
import { BORROWED_PURPOSE_WORDS } from '../../common/lent-record-words';
import { UNIT_WORDS } from '../../common/units';
import type { BorrowedRecordStatus } from '../../database/schema';
import { t, type Translatable } from '../../i18n/translate';
import type {
  BorrowedRecordQuantity,
  BorrowedRecordSummary,
} from './dto/borrowed-record-response.dto';
import { LENT_RECORD_STATUS_WORDS } from './lent-record-exports';

/**
 * A borrowed record's status in the words of its tab's quick filters
 * (ADR-099, D6, the v4 board), so its export reads as its list.
 */
export const BORROWED_RECORD_STATUS_WORDS: Record<
  BorrowedRecordStatus,
  Translatable
> = {
  borrowed: t({ id: 'loans.status.borrowed', defaultMessage: 'Borrowed' }),
  closed: LENT_RECORD_STATUS_WORDS.closed,
  cancelled: LENT_RECORD_STATUS_WORDS.cancelled,
};

/** A row a unit: a record borrowing in two is two rows' worth. */
type ExportRow = BorrowedRecordSummary & {
  unit: BorrowedRecordQuantity | null;
};

/**
 * Lent and borrowed, Borrowed's export (ADR-057, ADR-099, R7, R8): every
 * record its filters keep, a line for each unit its lines borrow in, lines
 * of words with none, so no quantities are added across units; no
 * prices, as the goods are not ours.
 */
export function borrowedRecordColumns(): ExportColumn<ExportRow>[] {
  return [
    { header: HEADERS.number, value: (row) => row.number },
    inWords(HEADERS.status, BORROWED_RECORD_STATUS_WORDS, (row) => row.status),
    { header: HEADERS.partner, value: (row) => row.partnerName },
    inWords(
      t({ id: 'exports.column.why', defaultMessage: 'Why' }),
      BORROWED_PURPOSE_WORDS,
      (row) => row.purpose,
    ),
    {
      header: t({
        id: 'exports.column.giveBackBy',
        defaultMessage: 'Give back by',
      }),
      value: (row) => row.giveBackBy,
    },
    {
      header: t({ id: 'exports.column.daysLate', defaultMessage: 'Days late' }),
      value: (row) => row.daysLate,
    },
    asQuantity(HEADERS.quantity, (row) => row.unit?.quantity),
    asQuantity(
      t({ id: 'exports.column.stillHere', defaultMessage: 'Still here' }),
      (row) => row.unit?.stillHere,
    ),
    // In the reader's words, "each", « unité », 个 (#473's 29).
    inWords(HEADERS.unit, UNIT_WORDS, (row) => row.unit?.unitOfMeasure ?? null),
    {
      header: t({ id: 'exports.column.lines', defaultMessage: 'Lines' }),
      value: (row) => row.lineCount,
    },
    {
      header: t({ id: 'exports.column.recorded', defaultMessage: 'Recorded' }),
      value: (row) => row.recordedOn,
    },
  ];
}

/** Each record as its lines in the file: one a unit, at least one. */
export function borrowedRecordLines(
  rows: BorrowedRecordSummary[],
): ExportRow[] {
  return rows.flatMap((row): ExportRow[] =>
    row.quantities.length
      ? row.quantities.map((unit) => ({ ...row, unit }))
      : [{ ...row, unit: null }],
  );
}
