import type { SupplierReturnMoney } from '../api/types.gen';
import { intl as appIntl } from '../i18n/intl';
import type {
  SupplierReturnAnswer,
  SupplierReturnReason,
} from '../lib/api-names';
import { isZero, toScaled } from '../lib/decimal';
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

/**
 * A line's reason and answer wanted, as each line of the dialogs has them:
 * none chosen on a new line (review 66), since the reason prints on the
 * supplier's paper and the answer decides whether the purchase expects a
 * replacement.
 */
export interface LineTerms {
  reason: SupplierReturnReason | null;
  answerWanted: SupplierReturnAnswer | null;
}

/** A line's terms once both are chosen, as raising takes them. */
export type ChosenTerms = {
  reason: SupplierReturnReason;
  answerWanted: SupplierReturnAnswer;
};

/**
 * The terms as raising takes them, or each field's refusal where one is not
 * chosen, keyed by the field's id (`${idPrefix}-reason`, `-answer`).
 */
export function termsOf(
  terms: LineTerms,
  idPrefix: string,
): { chosen: ChosenTerms | null; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (!terms.reason) {
    errors[`${idPrefix}-reason`] = appIntl().formatMessage({
      id: 'supplierReturns.raise.reasonMissing',
      defaultMessage: 'Choose why it goes back.',
    });
  }
  if (!terms.answerWanted) {
    errors[`${idPrefix}-answer`] = appIntl().formatMessage({
      id: 'supplierReturns.raise.answerMissing',
      defaultMessage: 'Choose what you ask of the supplier.',
    });
  }
  return {
    chosen:
      terms.reason && terms.answerWanted
        ? { reason: terms.reason, answerWanted: terms.answerWanted }
        : null,
    errors,
  };
}

/**
 * Why the note is needed, or null (ADR-098, A4): a line whose reason is
 * Other says why in the return's note. The three dialogs that raise or
 * change a return ask this one rule.
 */
export function otherNeedsNote(
  reasons: (SupplierReturnReason | null)[],
  note: string,
): string | null {
  return reasons.includes('other') && note.trim() === ''
    ? appIntl().formatMessage({
        id: 'supplierReturns.raise.otherNeedsNote',
        defaultMessage:
          'A line whose reason is Other needs a note saying why it goes back.',
      })
    : null;
}

/**
 * The hint under the Note of the same three dialogs (ADR-098, R7; review
 * 13a): the supplier's paper prints the note, so whoever types it knows
 * the supplier reads it. A refusal at the field takes its place.
 */
export function noteHelp(): string {
  return appIntl().formatMessage({
    id: 'supplierReturns.note.help',
    defaultMessage: 'The paper prints it, so the supplier reads it.',
  });
}

export const FIRST_TERMS: LineTerms = {
  reason: null,
  answerWanted: null,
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
  return { value: isZero(value) ? null : value, error: null };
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
