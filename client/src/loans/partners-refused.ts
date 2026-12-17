import type { IntlShape } from 'react-intl';

import { ApiError } from '../lib/api';

/**
 * What the holder's picker says where the partners' read was refused, a
 * reader who may not see them (the Warehouse role), in place of "No
 * matching partners" (review 36; the v11 board): who can raise it, and in
 * Lend, Our own people, which stays to choose. Nothing where the read was
 * not refused.
 */
export function partnersRefused(
  failure: unknown,
  intl: IntlShape,
  ownPeople: boolean,
): string | undefined {
  if (!(failure instanceof ApiError) || failure.status !== 403) {
    return undefined;
  }
  return intl.formatMessage(
    {
      id: 'loans.partnersRefused',
      defaultMessage:
        'You can’t see customers and suppliers. Someone who can see them can raise this{ownPeople, select, yes {, or choose Our own people.} other {.}}',
    },
    { ownPeople: ownPeople ? 'yes' : 'no' },
  );
}

/**
 * The same for Consign…'s Held by, which has no Our own people: a store
 * is a partner, so a reader who may not see them cannot choose one (review
 * 49; words ㊱).
 */
export function storesRefused(
  failure: unknown,
  intl: IntlShape,
): string | undefined {
  if (!(failure instanceof ApiError) || failure.status !== 403) {
    return undefined;
  }
  return intl.formatMessage({
    id: 'loans.storesRefused',
    defaultMessage:
      'You can’t see customers and suppliers, so you can’t choose a store. Someone who can see them can raise this.',
  });
}
