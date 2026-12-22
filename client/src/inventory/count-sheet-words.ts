import { defineMessages, type IntlShape } from 'react-intl';

import type { CountSheetLine } from '../api/types.gen';
import type { CountSheetStatus } from '../lib/api-names';
import { formatWhen } from '../lib/format';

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
