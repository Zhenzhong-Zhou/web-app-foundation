import { type ExportColumn, inWords } from '../../common/export';
import { HEADERS } from '../../common/export-headers';
import { t } from '../../i18n/translate';
import type { PartnersService } from './partners.service';

type PartnerRow = Awaited<ReturnType<PartnersService['exportRows']>>[number];

/**
 * Yes or No in the file's language, for what a partner counts as: words a
 * person reads, as the Partners list labels them.
 */
const YES_NO = {
  yes: t({ id: 'exports.value.yes', defaultMessage: 'Yes' }),
  no: t({ id: 'exports.value.no', defaultMessage: 'No' }),
};

const yesOrNo = (counts: boolean) => (counts ? 'yes' : 'no');

/**
 * The partners export (ADR-057): a contact list with billing addresses,
 * and whether each counts as a customer and as a supplier, by the rule
 * the list asks (partner-kinds).
 */
export const PARTNER_COLUMNS: ExportColumn<PartnerRow>[] = [
  { header: HEADERS.name, value: (row) => row.name },
  { header: HEADERS.code, value: (row) => row.code },
  {
    header: t({ id: 'exports.column.taxId', defaultMessage: 'Tax ID' }),
    value: (row) => row.taxId,
  },
  inWords(
    t({ id: 'exports.column.customer', defaultMessage: 'Customer' }),
    YES_NO,
    (row) => yesOrNo(row.countsAsCustomer),
  ),
  inWords(
    t({ id: 'exports.column.supplier', defaultMessage: 'Supplier' }),
    YES_NO,
    (row) => yesOrNo(row.countsAsSupplier),
  ),
  {
    header: t({
      id: 'exports.column.documentLanguage',
      defaultMessage: 'Document language',
    }),
    value: (row) => row.documentLanguage,
  },
  {
    header: t({ id: 'exports.column.retired', defaultMessage: 'Retired' }),
    value: (row) => row.retired,
  },
  {
    header: t({
      id: 'exports.column.billingAddress',
      defaultMessage: 'Billing address',
    }),
    value: (row) => row.billingAddress,
  },
];
