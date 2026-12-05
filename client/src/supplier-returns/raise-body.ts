import type { SupplierReturnMoney } from '../api/types.gen';
import { intl as appIntl } from '../i18n/intl';
import type {
  SupplierReturnAnswer,
  SupplierReturnReason,
} from '../lib/api-names';
import { toScaled } from '../lib/decimal';
import {
  formatMoney,
  groupedNumberMessage,
  NO_VALUE,
  SEPARATOR,
  toApiDecimal,
} from '../lib/format';

/** What raising takes, and the preview with it (S3b). */
export interface RaiseBody {
  orderId?: string;
  partnerId?: string;
  supplierReturnNumber?: string;
  note?: string;
  lines: RaiseLine[];
}

export interface RaiseLine {
  variantId: string;
  quantity?: string;
  lots?: { lotId: string; quantity: string }[];
  reason: SupplierReturnReason;
  answerWanted: SupplierReturnAnswer;
  unitPrice?: string;
  currency?: string;
}

/** A line's reason and answer wanted, as each line of the dialogs has them. */
export interface LineTerms {
  reason: SupplierReturnReason;
  answerWanted: SupplierReturnAnswer;
}

export const FIRST_TERMS: LineTerms = {
  reason: 'damaged',
  answerWanted: 'credit',
};

/**
 * A typed quantity, as the API takes it, or why not: empty is nothing, a
 * grouped number is refused with an example, anything not a plain number
 * says so. Only a check, before the server is asked (ADR-025).
 */
export function readQuantity(text: string): {
  value: string | null;
  error: string | null;
} {
  if (text.trim() === '') return { value: null, error: null };
  const value = toApiDecimal(text);
  if (value === null) return { value: null, error: groupedNumberMessage() };
  if (toScaled(value) === null) {
    return {
      value: null,
      error: appIntl().formatMessage({
        id: 'supplierReturns.raise.quantityInvalid',
        defaultMessage: 'Type a quantity, such as 12.',
      }),
    };
  }
  return { value: toScaled(value) === 0n ? null : value, error: null };
}

/** Whether a quantity the API takes is more than another (ADR-025). */
export function isMore(value: string, than: string): boolean {
  const a = toScaled(value);
  const b = toScaled(than);
  return a !== null && b !== null && a > b;
}

/** Each currency's figure, "CA$50.40", or a dash where nothing is priced. */
export function moneyList(amounts: SupplierReturnMoney[]): string {
  return amounts.length === 0
    ? NO_VALUE
    : amounts
        .map((money) => formatMoney(money.amount, money.currency))
        .join(SEPARATOR);
}

/** A record without one key: a field's refusal taken away as it changes. */
export function without<T>(record: Record<string, T>, key: string) {
  return Object.fromEntries(
    Object.entries(record).filter(([field]) => field !== key),
  );
}
