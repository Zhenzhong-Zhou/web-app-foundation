import { asQuantity, type ExportColumn, inWords } from '../../common/export';
import { HEADERS } from '../../common/export-headers';
import { LENT_PURPOSE_WORDS } from '../../common/lent-record-words';
import { UNIT_WORDS } from '../../common/units';
import type { LentRecordStatus } from '../../database/schema';
import { t, type Translatable } from '../../i18n/translate';
import type {
  LentRecordQuantity,
  LentRecordSummary,
} from './dto/lent-record-response.dto';

/**
 * A lent record's status in the words of its list's quick filters
 * (ADR-099, D6), so its export reads as its list. Partly back is worked
 * out, never stored: the export says it as the list does.
 */
export const LENT_RECORD_STATUS_WORDS: Record<
  LentRecordStatus | 'partly_back',
  Translatable
> = {
  to_hand_over: t({
    id: 'loans.status.toHandOver',
    defaultMessage: 'To hand over',
  }),
  lent: t({ id: 'loans.status.lent', defaultMessage: 'Lent' }),
  partly_back: t({
    id: 'loans.status.partlyBack',
    defaultMessage: 'Partly back',
  }),
  closed: t({ id: 'loans.status.closed', defaultMessage: 'Closed' }),
  cancelled: t({ id: 'loans.status.cancelled', defaultMessage: 'Cancelled' }),
};

/** A row a unit: a record lending in two is two rows' worth. */
type ExportRow = LentRecordSummary & {
  unit: LentRecordQuantity | null;
};

/**
 * Lent and borrowed, Lent's export (ADR-057, ADR-099, R8): every record
 * its filters keep, a line for each unit its lines lend in, so no
 * quantities are added across units; no prices, as the list has none.
 */
export function lentRecordColumns(): ExportColumn<ExportRow>[] {
  return [
    { header: HEADERS.number, value: (row) => row.number },
    inWords(HEADERS.status, LENT_RECORD_STATUS_WORDS, (row) =>
      row.partlyBack ? 'partly_back' : row.status,
    ),
    {
      header: t({ id: 'exports.column.heldBy', defaultMessage: 'Held by' }),
      value: (row) => row.partnerName ?? row.whoAndWhere,
    },
    inWords(
      t({ id: 'exports.column.why', defaultMessage: 'Why' }),
      LENT_PURPOSE_WORDS,
      (row) => row.purpose,
    ),
    {
      header: t({
        id: 'exports.column.expectedBack',
        defaultMessage: 'Expected back',
      }),
      value: (row) => row.expectedBack,
    },
    {
      header: t({ id: 'exports.column.daysLate', defaultMessage: 'Days late' }),
      value: (row) => row.daysLate,
    },
    {
      header: t({
        id: 'exports.column.timesMoved',
        defaultMessage: 'Times moved',
      }),
      value: (row) => row.dayMoves,
    },
    asQuantity(HEADERS.quantity, (row) => row.unit?.quantity),
    asQuantity(
      t({
        id: 'exports.column.stillWithThem',
        defaultMessage: 'Still with them',
      }),
      (row) => row.unit?.stillWithThem,
    ),
    // In the reader's words, "each", « unité », 个 (#473's 29).
    inWords(HEADERS.unit, UNIT_WORDS, (row) => row.unit?.unitOfMeasure ?? null),
    {
      header: t({ id: 'exports.column.lines', defaultMessage: 'Lines' }),
      value: (row) => row.lineCount,
    },
    {
      header: t({ id: 'exports.column.raised', defaultMessage: 'Raised' }),
      value: (row) => row.raisedOn,
    },
  ];
}

/** Each record as its lines in the file: one a unit, at least one. */
export function lentRecordLines(rows: LentRecordSummary[]): ExportRow[] {
  return rows.flatMap((row): ExportRow[] =>
    row.quantities.length
      ? row.quantities.map((unit) => ({ ...row, unit }))
      : [{ ...row, unit: null }],
  );
}
