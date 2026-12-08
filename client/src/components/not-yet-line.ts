import { defineMessages, type IntlShape } from 'react-intl';

import type { Partner } from '../api/types.gen';
import type { OrderDirection } from '../lib/api-names';
import { FIRST_FOR, standingOf } from '../lib/partner-kinds';

const WORDS = defineMessages({
  purchase: {
    id: 'components.notYetLine.purchase',
    defaultMessage:
      'Not one of your suppliers yet. This would be a first purchase from them.',
  },
  purchaseFromCustomer: {
    id: 'components.notYetLine.purchaseFromCustomer',
    defaultMessage:
      'A customer, not one of your suppliers yet. This would be a first purchase from them.',
  },
  sale: {
    id: 'components.notYetLine.sale',
    defaultMessage:
      'Not one of your customers yet. This would be a first sale to them.',
  },
  saleToSupplier: {
    id: 'components.notYetLine.saleToSupplier',
    defaultMessage:
      'A supplier, not one of your customers yet. This would be a first sale to them.',
  },
});

/**
 * The quiet line under an order's partner (ADR-026, amended for #818, R9):
 * once the partner chosen is not in the first group its picker drew, it
 * says this would be a first sale or purchase, and what the partner has
 * been the other way. It stops nobody. Undefined for a partner in the
 * first group, so a form gives it as the picker's `helperText` as it is,
 * and a screen reader hears it with the field; whether a partner is in the
 * first group is `standingOf`'s alone.
 *
 * New order's, and any later form that raises an order with a direction.
 */
export function notYetLine(
  intl: IntlShape,
  direction: OrderDirection,
  partner: Partner,
): string | undefined {
  const standing = standingOf(partner, FIRST_FOR[direction]);
  if (standing === 'first') return undefined;
  const otherWay = standing === 'otherWay';
  return intl.formatMessage(
    direction === 'purchase'
      ? otherWay
        ? WORDS.purchaseFromCustomer
        : WORDS.purchase
      : otherWay
        ? WORDS.saleToSupplier
        : WORDS.sale,
  );
}
