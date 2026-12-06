import { csvMoment } from '../../common/csv';
import {
  asMoney,
  asQuantity,
  type ExportColumn,
  inWords,
} from '../../common/export';
import { HEADERS } from '../../common/export-headers';
import { UNIT_WORDS } from '../../common/units';
import type { SupplierReturnStatus } from '../../database/schema';
import { t, type Translatable } from '../../i18n/translate';
import type {
  SupplierReturnMoney,
  SupplierReturnSummary,
} from './dto/supplier-return-response.dto';

/**
 * A supplier return's status in the words of Returns, To suppliers'
 * quick filters (ADR-098, R8), so its export reads as its list.
 */
export const SUPPLIER_RETURN_STATUS_WORDS: Record<
  SupplierReturnStatus,
  Translatable
> = {
  open: t({
    id: 'supplierReturns.status.open',
    defaultMessage: 'To ship back',
  }),
  sent: t({
    id: 'supplierReturns.status.sent',
    defaultMessage: 'Waiting for the supplier',
  }),
  closed: t({ id: 'supplierReturns.status.closed', defaultMessage: 'Closed' }),
  cancelled: t({
    id: 'supplierReturns.status.cancelled',
    defaultMessage: 'Cancelled',
  }),
};

/** A row a currency: the credit expected of a return in two is two rows' worth. */
type ExportRow = SupplierReturnSummary & {
  credit: SupplierReturnMoney | null;
};

/**
 * Returns, To suppliers' export (ADR-057, ADR-098, R8): every return its
 * filters keep, a line for each currency its credit expected is in, so no
 * amount is added across currencies; a return expecting none is one line.
 * The credit's columns only for a reader who may see prices, as the list.
 */
export function supplierReturnColumns(
  seesPrices: boolean,
): ExportColumn<ExportRow>[] {
  return [
    { header: HEADERS.number, value: (row) => row.number },
    {
      header: t({
        id: 'exports.column.supplierReturnNumber',
        defaultMessage: 'Supplier’s return number',
      }),
      value: (row) => row.supplierReturnNumber,
    },
    inWords(HEADERS.status, SUPPLIER_RETURN_STATUS_WORDS, (row) => row.status),
    { header: HEADERS.partner, value: (row) => row.partnerName },
    {
      header: t({ id: 'exports.column.purchase', defaultMessage: 'Purchase' }),
      value: (row) => row.orderNumber,
    },
    {
      header: t({
        id: 'exports.column.daysWaiting',
        defaultMessage: 'Days waiting',
      }),
      value: (row) => row.daysWaiting,
    },
    { header: HEADERS.sku, value: (row) => row.goods?.sku ?? null },
    { header: HEADERS.item, value: (row) => row.goods?.description ?? null },
    asQuantity(HEADERS.quantity, (row) => row.goods?.quantity),
    // In the reader's words, "each", « unité », 个 (#473's 29).
    inWords(
      HEADERS.unit,
      UNIT_WORDS,
      (row) => row.goods?.unitOfMeasure ?? null,
    ),
    {
      header: t({ id: 'exports.column.lines', defaultMessage: 'Lines' }),
      value: (row) => row.lineCount,
    },
    ...(seesPrices
      ? [
          {
            header: HEADERS.currency,
            value: (row: ExportRow) => row.credit?.currency ?? null,
          },
          asMoney<ExportRow>(
            t({
              id: 'exports.column.creditExpected',
              defaultMessage: 'Credit expected',
            }),
            (row) => row.credit?.amount,
            (row) => row.credit?.currency ?? null,
          ),
        ]
      : []),
    {
      header: t({ id: 'exports.column.raised', defaultMessage: 'Raised' }),
      value: (row) => row.raisedOn,
    },
    {
      header: t({
        id: 'exports.column.shippedBack',
        defaultMessage: 'Shipped back',
      }),
      value: (row) => row.shippedAt && csvMoment(row.shippedAt),
    },
  ];
}

/** Each return as its lines in the file: one a currency, at least one. */
export function supplierReturnLines(
  rows: SupplierReturnSummary[],
): ExportRow[] {
  return rows.flatMap((row): ExportRow[] =>
    row.creditExpected?.length
      ? row.creditExpected.map((credit) => ({ ...row, credit }))
      : [{ ...row, credit: null }],
  );
}
