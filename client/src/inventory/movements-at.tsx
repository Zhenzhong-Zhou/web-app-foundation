import { Link, Tooltip } from '@mui/material';
import { type ReactNode, useId } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import { OFFER_BACK } from '../lib/offer-back';
import { movementsAtName, movementsPath } from './movements-path';

/**
 * A place's name as a link to Movements at that place, everything that
 * moved there, which offers Back (#853): where a name is drawn whole, as
 * a lot's Where it is now and Locations draw it; `PlacePath` is the same
 * link for a path that may be cut. Named by the words it shows, and
 * described "Movements at …", which is its tooltip too (K28, WCAG 2.5.3).
 * Its caller gives it only to a reader who may see stock, and only for a
 * place stock can sit at, the places Movements' filter takes.
 */
export function MovementsAt({
  locationId,
  place,
  children,
}: {
  locationId: string;
  /** The place's whole path, which its description names. */
  place: string;
  children: ReactNode;
}) {
  const intl = useIntl();
  const described = useId();
  const where = movementsAtName(place, intl);

  return (
    <>
      <Tooltip title={where} describeChild>
        <Link
          component={RouterLink}
          to={movementsPath({ locationId })}
          state={OFFER_BACK}
          aria-describedby={described}
        >
          {children}
        </Link>
      </Tooltip>
      {/* Hidden, so a cell's name leaves it out; a description still
          reads it. */}
      <span id={described} hidden>
        {where}
      </span>
    </>
  );
}
