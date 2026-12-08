import type { IntlShape } from 'react-intl';

import type { Partner } from '../api/types.gen';

/**
 * The labels a partner shows, Customer and Supplier, by what it counts
 * as (countsAsCustomer, countsAsSupplier): the server's one rule, its
 * mark or its orders and runs, never worked out here (R4, R5). On its
 * page beside its name, and in the Partners list's column.
 */
export function partnerLabels(
  partner: Pick<Partner, 'countsAsCustomer' | 'countsAsSupplier'>,
  intl: IntlShape,
): string[] {
  const labels: string[] = [];
  if (partner.countsAsCustomer) {
    labels.push(
      intl.formatMessage({
        id: 'partners.label.customer',
        defaultMessage: 'Customer',
      }),
    );
  }
  if (partner.countsAsSupplier) {
    labels.push(
      intl.formatMessage({
        id: 'partners.label.supplier',
        defaultMessage: 'Supplier',
      }),
    );
  }
  return labels;
}
