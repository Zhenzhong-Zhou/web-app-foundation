import type { IntlShape } from 'react-intl';

import { isZero } from '../lib/decimal';
import { displayQuantity } from '../lib/format';

/** A code's not-usable parts, as `codeFigures` gives them (ADR-093). */
type NotUsableParts = {
  notUsable: string;
  expired: string;
  issued: string;
  unavailable: string;
  lent: string;
  consignment: string;
};

/**
 * "37 not usable: 24 expired, 1 at a place not available, 12 lent": why
 * some of On hand is not usable, each part with its quantity (#646), lent
 * a part of its own (ADR-099, D3a) and on consignment another, goods a
 * store holds until it reports them sold (amended, CS6a), a part with
 * none left out. Where it stands and Stock's phone card say it in these
 * words (#612).
 */
export function notUsableWhy(parts: NotUsableParts, intl: IntlShape): string {
  const reasons = [
    !isZero(parts.expired) &&
      intl.formatMessage(
        {
          id: 'products.stock.part.expired',
          defaultMessage: '{quantity} expired',
        },
        { quantity: displayQuantity(parts.expired) },
      ),
    !isZero(parts.issued) &&
      intl.formatMessage(
        {
          id: 'products.stock.part.issued',
          defaultMessage: '{quantity} issued to a run',
        },
        { quantity: displayQuantity(parts.issued) },
      ),
    !isZero(parts.unavailable) &&
      intl.formatMessage(
        {
          id: 'products.stock.part.unavailable',
          defaultMessage: '{quantity} at a place not available',
        },
        { quantity: displayQuantity(parts.unavailable) },
      ),
    !isZero(parts.lent) &&
      intl.formatMessage(
        {
          id: 'products.stock.part.lent',
          defaultMessage: '{quantity} lent',
        },
        { quantity: displayQuantity(parts.lent) },
      ),
    !isZero(parts.consignment) &&
      intl.formatMessage(
        {
          id: 'products.stock.part.consignment',
          defaultMessage: '{quantity} on consignment',
        },
        { quantity: displayQuantity(parts.consignment) },
      ),
  ].filter((reason): reason is string => !!reason);

  return intl.formatMessage(
    {
      id: 'products.stock.notUsableWhy',
      defaultMessage: '{quantity} not usable: {reasons}',
    },
    {
      quantity: displayQuantity(parts.notUsable),
      reasons: intl.formatList(reasons, { type: 'conjunction' }),
    },
  );
}
