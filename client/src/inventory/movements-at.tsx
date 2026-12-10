import { Link } from '@mui/material';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import { OFFER_BACK } from '../lib/offer-back';
import { movementsAtName, movementsPath } from './movements-path';

/**
 * A place's name as a link to Movements at that place, everything that
 * moved there, which offers Back (#853): where a name is drawn whole, as
 * a lot's Where it is now and Locations draw it; `PlacePath` is the same
 * link for a path that may be cut. Its caller gives it only to a reader
 * who may see stock, and only for a place stock can sit at, the places
 * Movements' filter takes.
 */
export function MovementsAt({
  locationId,
  place,
  children,
}: {
  locationId: string;
  /** The place's whole path, which names the link. */
  place: string;
  children: ReactNode;
}) {
  const intl = useIntl();

  return (
    <Link
      component={RouterLink}
      to={movementsPath({ locationId })}
      state={OFFER_BACK}
      aria-label={movementsAtName(place, intl)}
    >
      {children}
    </Link>
  );
}
