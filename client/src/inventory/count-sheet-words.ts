import { defineMessages, type IntlShape } from 'react-intl';

import type { CountSheetLine } from '../api/types.gen';
import type { CountSheetResult, CountSheetStatus } from '../lib/api-names';
import { isZero } from '../lib/decimal';
import { formatWhen, SEPARATOR } from '../lib/format';
import { displayWithUnit } from '../products/units';
import { placeName } from './stock-places';

/** Inventory's third tab, its own address (ADR-101); a sheet's is under it. */
export const COUNT_SHEETS_PATH = '/inventory/count-sheets';

/** A count sheet's four statuses, one set of words everywhere (ADR-101). */
export const COUNT_SHEET_STATUS = defineMessages<CountSheetStatus>({
  counting: { id: 'countSheets.status.counting', defaultMessage: 'Counting' },
  to_review: { id: 'countSheets.status.toReview', defaultMessage: 'To review' },
  submitted: {
    id: 'countSheets.status.submitted',
    defaultMessage: 'Submitted',
  },
  cancelled: {
    id: 'countSheets.status.cancelled',
    defaultMessage: 'Cancelled',
  },
});

/** How a line came out, its chip and the review's totals (ADR-101). */
export const COUNT_SHEET_RESULT = defineMessages<CountSheetResult | 'moved'>({
  matches: { id: 'countSheets.result.matches', defaultMessage: 'Matches' },
  over: { id: 'countSheets.result.over', defaultMessage: 'Over' },
  short: { id: 'countSheets.result.short', defaultMessage: 'Short' },
  not_counted: {
    id: 'countSheets.line.notCounted',
    defaultMessage: 'Not counted',
  },
  moved: {
    id: 'countSheets.result.moved',
    defaultMessage: 'Moved since listed',
  },
});

/** A line's count differs from its book, so Submit writes a correction. */
export function differs(line: CountSheetLine): boolean {
  return line.result === 'over' || line.result === 'short';
}

/**
 * A difference no correction can be written for, its shelf retired since
 * (S7a). One whose stock moved is counted again first, so it is not one.
 */
export function heldByShelf(line: CountSheetLine): boolean {
  return !!line.shelfRetired && !line.moved && differs(line);
}

/**
 * Counted once only, and further from its book than the organization's
 * tolerance, so it is counted again before Submit (R18). One whose stock
 * moved is counted again for that, so it is not one.
 */
export function heldByTolerance(line: CountSheetLine): boolean {
  return !!line.pastTolerance && !line.moved;
}

/** A difference its correction gives a why for, its count to be used (R16). */
export function hasWhy(line: CountSheetLine): boolean {
  return differs(line) && !line.moved && line.why != null;
}

/** "−2 each", "+3 each", "0": a difference, signed as Movements signs one. */
export function signedWords(
  difference: string,
  unit: string,
  intl: IntlShape,
): string {
  const short = difference.startsWith('-');
  const size = short ? difference.slice(1) : difference;
  if (isZero(size)) return '0';
  return `${short ? '−' : '+'}${displayWithUnit(size, unit, intl)}`;
}

/** "VITC-60 · VC-0310 · Main warehouse › Shelf A2": one line, in a name. */
export function lineWords(line: CountSheetLine, hasShelves: boolean): string {
  return [line.sku, line.lotCode, hasShelves ? placeName(line) : null]
    .filter((part) => part !== null)
    .join(SEPARATOR);
}

/** "38 of 40 counted" (I4): a line left out is seen, zero being a count. */
export function countedWords(
  sheet: { countedCount: number; lineCount: number },
  intl: IntlShape,
): string {
  return intl.formatMessage(
    {
      id: 'countSheets.counted',
      defaultMessage: '{counted} of {lines} counted',
    },
    { counted: sheet.countedCount, lines: sheet.lineCount },
  );
}

/**
 * A submitted sheet's accuracy (I5): the lines that match out of the lines
 * counted, in whole percent, rounded down so that 100% means every one.
 * Null with no line counted, which says nothing of the stock.
 */
export function accuracyOf(
  sheet: { countedCount: number; differences: number },
  intl: IntlShape,
): string | null {
  if (sheet.countedCount === 0) return null;
  const matches = sheet.countedCount - sheet.differences;
  return intl.formatNumber(
    Math.floor((matches * 100) / sheet.countedCount) / 100,
    { style: 'percent' },
  );
}

/**
 * "Saved 09:20", in the reader's own time, with its day once that is not
 * today; or "Not counted", never a zero (R4).
 */
export function savedWords(
  line: Pick<CountSheetLine, 'countedQuantity' | 'countedAt'>,
  intl: IntlShape,
): string {
  if (line.countedQuantity === null || line.countedAt === null) {
    return intl.formatMessage({
      id: 'countSheets.line.notCounted',
      defaultMessage: 'Not counted',
    });
  }
  const at = new Date(line.countedAt);
  return intl.formatMessage(
    { id: 'countSheets.line.saved', defaultMessage: 'Saved {time}' },
    {
      time:
        at.toDateString() === new Date().toDateString()
          ? intl.formatTime(at, { timeStyle: 'short' })
          : formatWhen(at),
    },
  );
}
