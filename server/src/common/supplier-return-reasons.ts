import type { SupplierReturnReason } from '../database/schema';
import { t, type Translatable } from '../i18n/translate';

/**
 * Why a supplier return's line goes back, the six of ADR-098's A4, in
 * words: the paper prints them and the Activity log reads a line's reason
 * by them, so both say the same.
 */
export const SUPPLIER_RETURN_REASON_WORDS: Record<
  SupplierReturnReason,
  Translatable
> = {
  damaged: t({
    id: 'documents.supplierReturn.reason.damaged',
    defaultMessage: 'Damaged',
  }),
  wrong_item: t({
    id: 'documents.supplierReturn.reason.wrongItem',
    defaultMessage: 'Wrong item',
  }),
  too_many: t({
    id: 'documents.supplierReturn.reason.tooMany',
    defaultMessage: 'Too many delivered',
  }),
  expired_or_quality: t({
    id: 'documents.supplierReturn.reason.expiredOrQuality',
    defaultMessage: 'Expired or quality',
  }),
  recalled: t({
    id: 'documents.supplierReturn.reason.recalled',
    defaultMessage: 'Recalled by the supplier',
  }),
  other: t({
    id: 'documents.supplierReturn.reason.other',
    defaultMessage: 'Other',
  }),
};
