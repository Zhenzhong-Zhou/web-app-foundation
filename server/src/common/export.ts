import { BadRequestException, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';

import { requestTimeZone } from '../database/tenant-context';
import { t, type Translatable, translate } from '../i18n/translate';
import { type CsvValue, toCsv } from './csv';
import type { KeysetPage } from './keyset';
import type { Locale } from './locales';
import { readableMoney } from './money';
import { readableQuantity } from './readable-quantity';
import { todayIn } from './today';

/**
 * Exports (ADR-057): every row a list's filters match, as CSV, through the
 * list's own query, so the export and the list can never disagree.
 */

/** Past this, an export is refused: a request holds a connection until done. */
export const EXPORT_LIMIT = 50_000;

/** Rows read per query while collecting an export. */
const BATCH = 1_000;

/**
 * One column of an export: its header, and its value for a row, given the
 * reader's language for a value written in words (inWords).
 */
export interface ExportColumn<T> {
  header: Translatable;
  value: (row: T, locale: Locale) => CsvValue;
}

/**
 * A column whose value the app keeps as a code, `out`, `bought` or
 * `each`, written as the screen's word for it in the reader's language
 * (ADR-057, amended for ADR-093; #473's 29): Out, Rupture, 缺货. A code
 * with no word is written as it is stored, as History reads one.
 * Quantities, days and moments stay data, as csv.ts writes them.
 */
export function inWords<T>(
  header: Translatable,
  words: Readonly<Record<string, Translatable>>,
  code: (row: T) => string | null,
): ExportColumn<T> {
  return {
    header,
    value: (row, locale) => {
      const kept = code(row);
      return kept !== null && Object.hasOwn(words, kept)
        ? translate(words[kept], locale)
        : kept;
    },
  };
}

const YES_NO = {
  yes: t({ id: 'exports.value.yes', defaultMessage: 'Yes' }),
  no: t({ id: 'exports.value.no', defaultMessage: 'No' }),
};

/** A column that says Yes or No in the file's language. */
export function inYesNo<T>(
  header: Translatable,
  holds: (row: T) => boolean,
): ExportColumn<T> {
  return inWords(header, YES_NO, (row) => (holds(row) ? 'yes' : 'no'));
}

/**
 * A quantity column, its figures as data without their padding zeros:
 * `600`, not `600.0000`, then `12.5` and `0.0001`, a point and no
 * grouping, so a spreadsheet reads a number as the screens show it
 * (ADR-057, amended for ADR-093's R30; #473's 29). Trimmed as text by
 * readableQuantity, never through a Number (ADR-025), a minus kept.
 * Quantities only: money is asMoney's.
 */
export function asQuantity<T>(
  header: Translatable,
  quantity: (row: T) => string | null | undefined,
): ExportColumn<T> {
  return {
    header,
    value: (row) => {
      const kept = quantity(row);
      return kept === null || kept === undefined
        ? null
        : readableQuantity(kept);
    },
  };
}

/**
 * A money column, its figures as data at their currency's places, never
 * fewer and never rounded: `12.50` for `12.5000` CAD, `0.0125` as it is,
 * `1250` for yen (ADR-057, amended for ADR-093's 99a). Trimmed as text by
 * readableMoney (ADR-025), a minus kept. With no currency, as stored, since
 * nothing says how many places it holds.
 */
export function asMoney<T>(
  header: Translatable,
  amount: (row: T) => string | null | undefined,
  currency: (row: T) => string | null,
): ExportColumn<T> {
  return {
    header,
    value: (row) => {
      const kept = amount(row);
      if (kept === null || kept === undefined) return null;
      const code = currency(row);
      return code ? readableMoney(kept, code) : kept;
    },
  };
}

/**
 * Every row of a list, page after page through its own service method,
 * with the list's filters, search, range and sort. Refused past
 * EXPORT_LIMIT with a message to narrow it.
 */
export async function everyRow<T>(
  page: (before: string | undefined, limit: number) => Promise<KeysetPage<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  let before: string | undefined;

  for (;;) {
    const { entries, nextCursor } = await page(before, BATCH);
    rows.push(...entries);

    withinLimit(rows);
    if (!nextCursor) return rows;
    before = nextCursor;
  }
}

/**
 * The rows as they are, or a refusal past EXPORT_LIMIT with a message to
 * narrow them: the list's own, naming what narrows it, where it has no
 * dates. An export read in one query asks for EXPORT_LIMIT + 1 rows and
 * passes them here.
 */
export function withinLimit<T>(rows: T[], refusal?: Translatable): T[] {
  if (rows.length > EXPORT_LIMIT) {
    throw new BadRequestException(
      refusal ??
        t(
          {
            id: 'exports.tooMany',
            defaultMessage:
              'More than {limit, number} rows match. Narrow the dates or filters, and export again.',
          },
          { limit: EXPORT_LIMIT },
        ),
    );
  }
  return rows;
}

/**
 * The file: headers and words in the reader's language, then a row per
 * record, sent as an attachment named for the list and today,
 * `invoices-2026-10-07.csv`: the organization's today (ADR-072). Times
 * inside stay UTC and say so (ADR-057, amended), but for Movements' When,
 * on the organization's clocks, its header naming the place (review 54).
 *
 * The text leaves as bytes TextEncoder writes, never as a string for Express
 * to encode: Node 26 can abort the process while Buffer measures a large
 * string the BOM was joined to (#602).
 */
export function csvFile<T>(
  res: Response,
  name: string,
  columns: ExportColumn<T>[],
  rows: T[],
  locale: Locale,
): StreamableFile {
  const today = todayIn(requestTimeZone());
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${name}-${today}.csv"`,
  );

  const csv = toCsv(
    columns.map((column) => translate(column.header, locale)),
    rows.map((row) => columns.map((column) => column.value(row, locale))),
  );
  const bytes = new TextEncoder().encode(csv);
  return new StreamableFile(bytes, { length: bytes.length });
}

/**
 * What the audit entry keeps of an export's query: its filters, without
 * the paging, which an export ignores.
 */
export function exportFilters(query: object): Record<string, unknown> {
  const filters: Record<string, unknown> = { ...query };
  delete filters.before;
  delete filters.limit;
  return filters;
}
