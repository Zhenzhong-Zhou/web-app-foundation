import type {
  BorrowedPurpose,
  LentPurpose,
  LentRecordKind,
} from '../database/schema';
import { t, type Translatable } from '../i18n/translate';

/**
 * Why goods are lent, the four of ADR-099's R2, in words: the record's
 * read, its paper and the Activity log say them alike.
 */
export const LENT_PURPOSE_WORDS: Record<LentPurpose, Translatable> = {
  try_or_use: t({
    id: 'loans.purpose.tryOrUse',
    defaultMessage: 'To try or use',
  }),
  show: t({ id: 'loans.purpose.show', defaultMessage: 'For a show' }),
  repair: t({ id: 'loans.purpose.repair', defaultMessage: 'For repair' }),
  other: t({ id: 'loans.purpose.other', defaultMessage: 'Other' }),
};

/**
 * A lent record's two kinds (ADR-099, amended, CQ1a), in words: the
 * Activity log says them, since a series' prefix may change and a number
 * alone does not say the kind.
 */
export const LENT_RECORD_KIND_WORDS: Record<LentRecordKind, Translatable> = {
  loan: t({ id: 'loans.kind.loan', defaultMessage: 'Loan' }),
  consignment: t({
    id: 'loans.kind.consignment',
    defaultMessage: 'Consignment',
  }),
};

/**
 * Why another party's goods are here, the four of ADR-099's R7 (E12), in
 * words: the record's read, its export and the Activity log say them
 * alike.
 */
export const BORROWED_PURPOSE_WORDS: Record<BorrowedPurpose, Translatable> = {
  to_use: t({ id: 'loans.borrowedPurpose.toUse', defaultMessage: 'To use' }),
  repair_or_test: t({
    id: 'loans.borrowedPurpose.repairOrTest',
    defaultMessage: 'To repair or test',
  }),
  to_show: t({ id: 'loans.borrowedPurpose.toShow', defaultMessage: 'To show' }),
  other: LENT_PURPOSE_WORDS.other,
};
