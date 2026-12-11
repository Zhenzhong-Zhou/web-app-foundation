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
