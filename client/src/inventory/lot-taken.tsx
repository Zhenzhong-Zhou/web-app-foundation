import { useIntl } from 'react-intl';

import type { ShipmentPlanLot } from '../api/types.gen';
import { Reference } from '../components/reference';
import { displayQuantity, formatDay } from '../lib/format';
import { lotExpiryPart } from './lot-expiry';

/**
 * One lot a plan takes and how much, as Ship and Release list the lots
 * they will take: "L-0412 (expires Oct 1, 2026): 40", one whose expiry
 * is not known yet "(expiry to add)", one that does not expire its code
 * alone (ADR-094, D2). Its quantity as the page writes quantities, 40,
 * not 40.0000 (#160). A lot the server says has expired never reads
 * "expires" of a day already past, but "(expired Oct 26, 2026)" (ADR-097,
 * R3), though no plan takes one.
 */
export function LotTaken({
  lot,
}: {
  lot: Pick<
    ShipmentPlanLot,
    'code' | 'expiresAt' | 'expiry' | 'take' | 'expired'
  >;
}) {
  const intl = useIntl();
  const expiry =
    lot.expired && lot.expiresAt
      ? intl.formatMessage(
          { id: 'inventory.lot.expiredPart', defaultMessage: 'expired {day}' },
          { day: formatDay(lot.expiresAt) },
        )
      : lotExpiryPart(lot, intl);
  const code = <Reference>{lot.code}</Reference>;
  const quantity = displayQuantity(lot.take);

  return expiry
    ? intl.formatMessage(
        {
          id: 'orders.ship.lotTakeWith',
          defaultMessage: '{code} ({expiry}): {quantity}',
        },
        { code, expiry, quantity },
      )
    : intl.formatMessage(
        { id: 'orders.ship.lotTake', defaultMessage: '{code}: {quantity}' },
        { code, quantity },
      );
}
