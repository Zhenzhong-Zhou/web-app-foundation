import { type ExportColumn, inYesNo } from '../../common/export';
import { HEADERS } from '../../common/export-headers';
import { t } from '../../i18n/translate';
import type { PartnersService } from './partners.service';

type PartnerRow = Awaited<ReturnType<PartnersService['exportRows']>>[number];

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
  // What a partner counts as, as the Partners list labels it.
  inYesNo(
    t({ id: 'exports.column.customer', defaultMessage: 'Customer' }),
    (row) => row.countsAsCustomer,
  ),
  inYesNo(
    t({ id: 'exports.column.supplier', defaultMessage: 'Supplier' }),
    (row) => row.countsAsSupplier,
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
