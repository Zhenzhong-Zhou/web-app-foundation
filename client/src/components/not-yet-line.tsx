import { useIntl } from 'react-intl';

import type { Partner } from '../api/types.gen';
import type { OrderDirection } from '../lib/api-names';
import { FIRST_FOR, standingOf } from '../lib/partner-kinds';

/**
 * The quiet line under an order's partner (ADR-026, amended for #818, R9):
 * once the partner chosen is not in the first group its picker drew, it
 * says this would be a first sale or purchase, and what the partner has
 * been the other way. It stops nobody. Nothing for a partner in the first
 * group, so a form gives it as the picker's `helperText` only where
 * `standingOf` says otherwise, and a screen reader hears it with the field.
 *
 * New order's, and any later form that raises an order with a direction.
 */
export function NotYetLine({
  direction,
  partner,
}: {
  direction: OrderDirection;
  partner: Partner;
}) {
  const intl = useIntl();
  const standing = standingOf(partner, FIRST_FOR[direction]);

  if (standing === 'first') return null;
  if (direction === 'purchase') {
    return standing === 'otherWay'
      ? intl.formatMessage({
          id: 'components.notYetLine.purchaseFromCustomer',
          defaultMessage:
            'A customer, not one of your suppliers yet. This would be a first purchase from them.',
        })
      : intl.formatMessage({
          id: 'components.notYetLine.purchase',
          defaultMessage:
            'Not one of your suppliers yet. This would be a first purchase from them.',
        });
  }
  return standing === 'otherWay'
    ? intl.formatMessage({
        id: 'components.notYetLine.saleToSupplier',
        defaultMessage:
          'A supplier, not one of your customers yet. This would be a first sale to them.',
      })
    : intl.formatMessage({
        id: 'components.notYetLine.sale',
        defaultMessage:
          'Not one of your customers yet. This would be a first sale to them.',
      });
}
