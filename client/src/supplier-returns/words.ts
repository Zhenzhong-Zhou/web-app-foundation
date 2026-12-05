import type { ChipProps } from '@mui/material';
import { defineMessages } from 'react-intl';

import { intl } from '../i18n/intl';
import type {
  SupplierCreditKind,
  SupplierReturnAnswer,
  SupplierReturnReason,
  SupplierReturnStatus,
} from '../lib/api-names';
import { COLOR_OF_TONE, STATUS_TONES } from '../theme/status';

/** A supplier return's status as its page names it, the first board's words. */
const STATUS = defineMessages({
  open: { id: 'supplierReturns.status.open', defaultMessage: 'Open' },
  sent: {
    id: 'supplierReturns.status.sent',
    defaultMessage: 'Sent, waiting for the supplier',
  },
  closed: { id: 'supplierReturns.status.closed', defaultMessage: 'Closed' },
  cancelled: {
    id: 'supplierReturns.status.cancelled',
    defaultMessage: 'Cancelled',
  },
});

/**
 * The same four as Returns, To suppliers lists them (ADR-098, R8): Open
 * and Sent as its quick filters and its export name them (glossary).
 */
const LIST_STATUS = defineMessages({
  open: {
    id: 'supplierReturns.list.status.open',
    defaultMessage: 'To ship back',
  },
  sent: {
    id: 'supplierReturns.list.status.sent',
    defaultMessage: 'Waiting for the supplier',
  },
  closed: STATUS.closed,
  cancelled: STATUS.cancelled,
});

/**
 * Where Edit and Cancel return, or New supplier return, would be, for a
 * role that may not change supplier returns (the design language's "A
 * main action the role cannot use"): one quiet line, and whom to ask.
 */
export const NO_UPDATE = defineMessages({
  ask: {
    id: 'supplierReturns.noUpdate.ask',
    defaultMessage:
      'Your role does not include changing supplier returns. To do more, ask {names}.',
  },
  none: {
    id: 'supplierReturns.noUpdate.none',
    defaultMessage: 'Your role does not include changing supplier returns.',
  },
});

/** The fixed six (ADR-098, A4), the paper's words (glossary). */
const REASON = defineMessages({
  damaged: { id: 'supplierReturns.reason.damaged', defaultMessage: 'Damaged' },
  wrong_item: {
    id: 'supplierReturns.reason.wrongItem',
    defaultMessage: 'Wrong item',
  },
  too_many: {
    id: 'supplierReturns.reason.tooMany',
    defaultMessage: 'Too many delivered',
  },
  expired_or_quality: {
    id: 'supplierReturns.reason.expiredOrQuality',
    defaultMessage: 'Expired or quality',
  },
  recalled: {
    id: 'supplierReturns.reason.recalled',
    defaultMessage: 'Recalled by the supplier',
  },
  other: { id: 'supplierReturns.reason.other', defaultMessage: 'Other' },
});

/** Credit, Replace or Nothing (R5; glossary). */
const ANSWER = defineMessages({
  credit: { id: 'supplierReturns.answer.credit', defaultMessage: 'Credit' },
  replace: { id: 'supplierReturns.answer.replace', defaultMessage: 'Replace' },
  none: { id: 'supplierReturns.answer.none', defaultMessage: 'Nothing' },
});

/** How the credit came (R5, 13a; glossary): a record, not payables. */
const CREDIT_KIND = defineMessages({
  credit_note: {
    id: 'supplierReturns.creditKind.creditNote',
    defaultMessage: 'Credit note',
  },
  refund: { id: 'supplierReturns.creditKind.refund', defaultMessage: 'Refund' },
  off_invoice: {
    id: 'supplierReturns.creditKind.offInvoice',
    defaultMessage: 'Taken off their invoice',
  },
});

/** The reasons in the order a select offers them, Other last. */
export const REASONS: SupplierReturnReason[] = [
  'damaged',
  'wrong_item',
  'too_many',
  'expired_or_quality',
  'recalled',
  'other',
];

/** The answers in the order a select offers them. */
export const ANSWERS: SupplierReturnAnswer[] = ['credit', 'replace', 'none'];

/** How the credit came, in the order a select offers them (the fourth board). */
export const CREDIT_KINDS: SupplierCreditKind[] = [
  'credit_note',
  'refund',
  'off_invoice',
];

/** How a supplier return's status reads on its chip, its tone from the table. */
export function supplierReturnStatus(status: SupplierReturnStatus): {
  label: string;
  color: ChipProps['color'];
} {
  return {
    label: intl().formatMessage(STATUS[status]),
    color: COLOR_OF_TONE[STATUS_TONES.supplierReturn[status]],
  };
}

/** A status as Returns, To suppliers names it: To ship back for Open. */
export function supplierReturnListStatus(status: SupplierReturnStatus): string {
  return intl().formatMessage(LIST_STATUS[status]);
}

export function reasonLabel(reason: SupplierReturnReason): string {
  return intl().formatMessage(REASON[reason]);
}

export function answerLabel(answer: SupplierReturnAnswer): string {
  return intl().formatMessage(ANSWER[answer]);
}

export function creditKindLabel(kind: SupplierCreditKind): string {
  return intl().formatMessage(CREDIT_KIND[kind]);
}
