import { csvMoment } from '../../common/csv';
import {
  asQuantity,
  type ExportColumn,
  inWords,
  inYesNo,
} from '../../common/export';
import { HEADERS } from '../../common/export-headers';
import { UNIT_WORDS } from '../../common/units';
import type { CountSheetWhy } from '../../database/schema';
import { t, type Translatable } from '../../i18n/translate';
import type {
  CountSheetDetail,
  CountSheetLine,
  CountSheetResult,
} from './dto/count-sheet-response.dto';
import { expiryColumn, pathInWords } from './stock-exports';

/** How a line came out, in the record's own words (ADR-101). */
export const RESULT_WORDS: Record<CountSheetResult, Translatable> = {
  matches: t({ id: 'countSheets.result.matches', defaultMessage: 'Matches' }),
  over: t({ id: 'countSheets.result.over', defaultMessage: 'Over' }),
  short: t({ id: 'countSheets.result.short', defaultMessage: 'Short' }),
  not_counted: t({
    id: 'countSheets.result.notCounted',
    defaultMessage: 'Not counted',
  }),
};

/** Why a line differs, each standing alone, as the record has it (R16). */
export const WHY_WORDS: Record<CountSheetWhy, Translatable> = {
  miscount: t({ id: 'countSheets.why.miscount', defaultMessage: 'Miscount' }),
  damaged: t({ id: 'countSheets.why.damaged', defaultMessage: 'Damaged' }),
  expired: t({ id: 'countSheets.why.expired', defaultMessage: 'Expired' }),
  lost: t({ id: 'countSheets.why.lost', defaultMessage: 'Lost' }),
  found: t({ id: 'countSheets.why.found', defaultMessage: 'Found' }),
};

/** A line of the sheet, beside the sheet it is on. */
interface ExportRow {
  sheet: CountSheetDetail;
  line: CountSheetLine;
}

/**
 * A submitted sheet's file (ADR-101, R8; ADR-057), a row a line in the
 * record's order: the sheet's number and place on each, so files of
 * several sheets can be put together. Its two places by their whole path,
 * only for a reader who may see places, as Movements' (ADR-080; 96a). A
 * line not counted has no count, difference, person or time (R4). Moments
 * in UTC, their headers saying so (ADR-072).
 */
export function countSheetColumns(places: boolean): ExportColumn<ExportRow>[] {
  return [
    { header: HEADERS.number, value: ({ sheet }) => sheet.number },
    ...(places
      ? [
          placeColumn(
            t({
              id: 'exports.column.placeCounted',
              defaultMessage: 'Place counted',
            }),
            ({ sheet }) => sheet,
          ),
          placeColumn(
            t({ id: 'exports.column.shelf', defaultMessage: 'Shelf' }),
            ({ line }) => line,
          ),
        ]
      : []),
    { header: HEADERS.sku, value: ({ line }) => line.sku },
    { header: HEADERS.item, value: ({ line }) => line.description },
    { header: HEADERS.lot, value: ({ line }) => line.lotCode },
    expiryColumn(({ line }) => ({
      lotExpiry: line.expiry,
      lotExpiresAt: line.expiresAt,
    })),
    inWords(HEADERS.unit, UNIT_WORDS, ({ line }) => line.unitOfMeasure),
    asQuantity(
      t({
        id: 'exports.column.bookQuantity',
        defaultMessage: 'Book quantity',
      }),
      ({ line }) => line.bookQuantity,
    ),
    {
      header: t({
        id: 'exports.column.bookReadAt',
        defaultMessage: 'Book read at (UTC)',
      }),
      value: ({ line }) => line.bookReadAt && csvMoment(line.bookReadAt),
    },
    asQuantity(
      t({
        id: 'exports.column.countedQuantity',
        defaultMessage: 'Counted quantity',
      }),
      ({ line }) => line.countedQuantity,
    ),
    // Empty where the count beside it is the only one (R18).
    asQuantity(
      t({
        id: 'exports.column.firstCountedQuantity',
        defaultMessage: 'First count',
      }),
      ({ line }) => line.firstCountedQuantity,
    ),
    asQuantity(
      t({ id: 'exports.column.difference', defaultMessage: 'Difference' }),
      ({ line }) => line.difference,
    ),
    inWords(
      t({ id: 'exports.column.result', defaultMessage: 'Result' }),
      RESULT_WORDS,
      ({ line }) => line.result ?? null,
    ),
    // Empty on a line with no difference, which has no correction (R16).
    inWords(
      t({ id: 'exports.column.why', defaultMessage: 'Why' }),
      WHY_WORDS,
      ({ line }) => line.why ?? null,
    ),
    {
      header: t({ id: 'exports.column.note', defaultMessage: 'Note' }),
      value: ({ line }) => line.whyNote,
    },
    inYesNo(
      t({ id: 'exports.column.countedAgain', defaultMessage: 'Counted again' }),
      ({ line }) => line.countedAgain,
    ),
    {
      header: t({
        id: 'exports.column.countedBy',
        defaultMessage: 'Counted by',
      }),
      value: ({ line }) => line.countedByName,
    },
    {
      header: t({
        id: 'exports.column.countedAt',
        defaultMessage: 'Counted at (UTC)',
      }),
      value: ({ line }) => line.countedAt && csvMoment(line.countedAt),
    },
    {
      header: t({
        id: 'exports.column.submittedBy',
        defaultMessage: 'Submitted by',
      }),
      value: ({ sheet }) => sheet.submittedByName,
    },
    {
      header: t({
        id: 'exports.column.submittedAt',
        defaultMessage: 'Submitted at (UTC)',
      }),
      value: ({ sheet }) => sheet.submittedAt && csvMoment(sheet.submittedAt),
    },
  ];
}

/** A place by its whole path, the sheet's own or a line's shelf. */
function placeColumn(
  header: Translatable,
  placeOf: (
    row: ExportRow,
  ) => Pick<CountSheetLine, 'locationPath' | 'locationName' | 'locationCode'>,
): ExportColumn<ExportRow> {
  return {
    header,
    value: (row) => {
      const { locationPath, locationName, locationCode } = placeOf(row);
      return pathInWords(locationPath, locationName, locationCode);
    },
  };
}
