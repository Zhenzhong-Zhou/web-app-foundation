import type { IntlShape } from 'react-intl';

import type { Location } from '../api/types.gen';
import { nameAndCode } from '../lib/format';

/**
 * A place of our own (ADR-099, S3a): one no holder stands for. The one
 * check, the location's holder empty, as the server's `ofOurOwn`: a place
 * that stands for whoever holds goods lent is made by a lent record, and
 * only that record moves its goods, so no picker offers it and no "the one
 * site" default counts it. Never `partner_id`, which ADR-030 meant also
 * for a contract manufacturer's building, a site of our own.
 */
export function ofOurOwn(location: Location): boolean {
  return location.holder === null;
}

/**
 * A holder's place as a list names it, "With Acme Retail" or "With our
 * own people" (ADR-099's words): the place is stored with the partner's
 * name, or our own people's in English, and read in the reader's language.
 */
export function holderPlaceName(location: Location, intl: IntlShape): string {
  return intl.formatMessage(
    {
      id: 'locations.holder.placeName',
      defaultMessage:
        '{holder, select, own_people {With our own people} other {With {name}}}',
    },
    { holder: location.holder ?? 'partner', name: location.name },
  );
}

/**
 * A place as a filter's chip names it: a holder's its own way, any other
 * by its name and its code.
 */
export function placeLabel(location: Location, intl: IntlShape): string {
  return ofOurOwn(location)
    ? nameAndCode(location.name, location.code)
    : holderPlaceName(location, intl);
}

/**
 * A place as a sentence names it, after a verb: a holder's "what is with
 * Acme Retail", never "With Acme Retail" mid-sentence; any other by its
 * name and its code (ADR-099, R10).
 */
export function placeInSentence(location: Location, intl: IntlShape): string {
  return ofOurOwn(location)
    ? nameAndCode(location.name, location.code)
    : intl.formatMessage(
        {
          id: 'locations.holder.inSentence',
          defaultMessage:
            '{holder, select, own_people {what is with our own people} other {what is with {name}}}',
        },
        { holder: location.holder ?? 'partner', name: location.name },
      );
}
