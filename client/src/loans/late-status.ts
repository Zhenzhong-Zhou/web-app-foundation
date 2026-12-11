import type { IntlShape } from 'react-intl';

import type { HeaderStatus } from '../components/page-header';
import { COLOR_OF_TONE } from '../theme/status';

/** "3 days late", the words Orders' late chip says (ADR-099, R6). */
export function lateWords(days: number, intl: IntlShape): string {
  return intl.formatMessage(
    {
      id: 'orders.chip.late',
      defaultMessage: '{days, plural, one {# day late} other {# days late}}',
    },
    { days },
  );
}

/**
 * A record's late chip in its page's header, beside its status, as a
 * confirmed order's "Partly received" reads (#605; K4): none where it is
 * not late.
 */
export function lateStatus(
  days: number | null,
  intl: IntlShape,
): HeaderStatus[] {
  return days === null || days <= 0
    ? []
    : [{ label: lateWords(days, intl), color: COLOR_OF_TONE.critical }];
}
