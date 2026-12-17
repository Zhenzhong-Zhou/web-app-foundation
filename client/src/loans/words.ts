import { defineMessages, type IntlShape } from 'react-intl';

import type { LentRecordDetail } from '../api/types.gen';
import { intl } from '../i18n/intl';
import type {
  BorrowedPurpose,
  BorrowedRecordStatus,
  LentPurpose,
  LentRecordKind,
  LentRecordStatus,
} from '../lib/api-names';
import { displayQuantity, SEPARATOR } from '../lib/format';

/**
 * A lent record's statuses in one set of words everywhere (ADR-099, D6):
 * the list's chips and quick filters, Home's tile, and the record's page;
 * the server's export says the same under the same ids. Partly back is
 * Lent with something back (the list's `partlyBack`).
 */
const LENT_STATUS = defineMessages({
  to_hand_over: {
    id: 'loans.status.toHandOver',
    defaultMessage: 'To hand over',
  },
  lent: { id: 'loans.status.lent', defaultMessage: 'Lent' },
  onConsignment: {
    id: 'loans.status.onConsignment',
    defaultMessage: 'On consignment',
  },
  partlyBack: { id: 'loans.status.partlyBack', defaultMessage: 'Partly back' },
  closed: { id: 'loans.status.closed', defaultMessage: 'Closed' },
  cancelled: { id: 'loans.status.cancelled', defaultMessage: 'Cancelled' },
});

const BORROWED_STATUS = defineMessages({
  borrowed: { id: 'loans.status.borrowed', defaultMessage: 'Borrowed' },
  closed: { id: 'loans.status.closed', defaultMessage: 'Closed' },
  cancelled: { id: 'loans.status.cancelled', defaultMessage: 'Cancelled' },
});

/** Why goods are lent, the fixed four (ADR-099, A7), as the server words them. */
const LENT_PURPOSE = defineMessages({
  try_or_use: { id: 'loans.purpose.tryOrUse', defaultMessage: 'To try or use' },
  show: { id: 'loans.purpose.show', defaultMessage: 'For a show' },
  repair: { id: 'loans.purpose.repair', defaultMessage: 'For repair' },
  other: { id: 'loans.purpose.other', defaultMessage: 'Other' },
});

/** Why another party's goods are here, the fixed four (ADR-099, E12). */
const BORROWED_PURPOSE = defineMessages({
  to_use: { id: 'loans.borrowedPurpose.toUse', defaultMessage: 'To use' },
  repair_or_test: {
    id: 'loans.borrowedPurpose.repairOrTest',
    defaultMessage: 'To repair or test',
  },
  to_show: { id: 'loans.borrowedPurpose.toShow', defaultMessage: 'To show' },
  other: { id: 'loans.purpose.other', defaultMessage: 'Other' },
});

/**
 * A lent record's status as its chip says it, Lent with something back as
 * Partly back; a consignment record's Lent reads On consignment (ADR-099,
 * amended, R9), as the server's export words it.
 */
export function lentStatusWord(
  status: LentRecordStatus,
  partlyBack = false,
  kind: LentRecordKind = 'loan',
): string {
  return intl().formatMessage(
    status === 'lent' && partlyBack
      ? LENT_STATUS.partlyBack
      : status === 'lent' && kind === 'consignment'
        ? LENT_STATUS.onConsignment
        : LENT_STATUS[status],
  );
}

export function borrowedStatusWord(status: BorrowedRecordStatus): string {
  return intl().formatMessage(BORROWED_STATUS[status]);
}

/**
 * A record's status as the top bar's search says it, from the lookup's
 * free text (ADR-099, R10): its words for a lent or a borrowed record, or
 * null for a status this build does not know, which says nothing (S14a).
 */
export function recordStatusWord(
  kind: 'lentRecord' | 'borrowedRecord',
  status: string | null | undefined,
  /** A lent record's kind, the lookup's `lentKind` (ADR-099, amended). */
  lentKind?: LentRecordKind | null,
): string | null {
  if (!status) return null;
  if (kind === 'lentRecord') {
    return Object.hasOwn(LENT_STATUS, status) &&
      status !== 'partlyBack' &&
      status !== 'onConsignment'
      ? lentStatusWord(status as LentRecordStatus, false, lentKind ?? 'loan')
      : null;
  }
  return Object.hasOwn(BORROWED_STATUS, status)
    ? borrowedStatusWord(status as BorrowedRecordStatus)
    : null;
}

export function lentPurposeWord(purpose: LentPurpose): string {
  return intl().formatMessage(LENT_PURPOSE[purpose]);
}

export function borrowedPurposeWord(purpose: BorrowedPurpose): string {
  return intl().formatMessage(BORROWED_PURPOSE[purpose]);
}

/**
 * Lend…, the button that raises a lent record (ADR-099, D7a): on the
 * list, in a Stock row's Actions and on a lot's page.
 */
export function lendWord(): string {
  return intl().formatMessage({
    id: 'loans.lend.open',
    defaultMessage: 'Lend…',
  });
}

/**
 * Consign…, the button that raises a consignment record (ADR-099,
 * amended, R9): on On consignment's list and its empty state.
 */
export function consignWord(): string {
  return intl().formatMessage({
    id: 'loans.consign.open',
    defaultMessage: 'Consign…',
  });
}

/**
 * Record borrowed goods…, the button that records another party's goods
 * kept here (ADR-099, R7; v1's fifth board): on the Borrowed tab.
 */
export function recordBorrowedWord(): string {
  return intl().formatMessage({
    id: 'loans.recordBorrowed.open',
    defaultMessage: 'Record borrowed goods…',
  });
}

/**
 * A record's holder as the list names it: the partner, or "Our own people
 * · Maria, sales car".
 */
export function holderName(
  record: Pick<LentRecordDetail, 'partnerName' | 'whoAndWhere'>,
  intl: IntlShape,
): string {
  if (record.partnerName) return record.partnerName;
  const own = intl.formatMessage({
    id: 'loans.ownPeople',
    defaultMessage: 'Our own people',
  });
  return record.whoAndWhere ? `${own}${SEPARATOR}${record.whoAndWhere}` : own;
}

/**
 * What moved, or was reported, a quantity of each: "3 of VC-0402 and 1 of
 * STAND-01", as an undo, History and Report sold's message name it
 * (review 36).
 */
export function quantitiesOf(
  items: { quantity: string; what: string }[],
  intl: IntlShape,
): string {
  return intl.formatList(
    items.map(({ quantity, what }) =>
      intl.formatMessage(
        { id: 'loans.undo.pile', defaultMessage: '{quantity} of {what}' },
        { quantity: displayQuantity(quantity), what },
      ),
    ),
  );
}

/**
 * Words a consignment record's screens share with a loan's, each one whole
 * message chosen by the record's kind, so 中文 never calls a consignment
 * record 借出单 (the board's part ⑨, words ㊻ and ㊼).
 */
export const RECORD_WORDS = {
  cancel: defineMessages<LentRecordKind>({
    loan: { id: 'loans.cancel.action', defaultMessage: 'Cancel record' },
    consignment: {
      id: 'loans.cancel.action.consignment',
      defaultMessage: 'Cancel record',
    },
  }),
  keep: defineMessages<LentRecordKind>({
    loan: { id: 'loans.cancel.keep', defaultMessage: 'Keep the record' },
    consignment: {
      id: 'loans.cancel.keep.consignment',
      defaultMessage: 'Keep the record',
    },
  }),
  // The partner's report number, Report sold's field and Sales
  // reported's column: a store's, or a loan's holder's (second review
  // 2-9; words Ⓔ).
  reportNumber: defineMessages<LentRecordKind>({
    consignment: {
      id: 'loans.sales.reportNumber',
      defaultMessage: 'Store’s report no.',
    },
    loan: {
      id: 'loans.sales.reportNumberLoan',
      defaultMessage: 'Holder’s report no.',
    },
  }),
  receivedByHelp: defineMessages<LentRecordKind>({
    loan: {
      id: 'loans.handOver.receivedBy.help',
      defaultMessage: 'The name signed on the paper',
    },
    consignment: {
      id: 'loans.handOver.receivedBy.help.consignment',
      defaultMessage: 'The name signed on the paper',
    },
  }),
};
