import { MenuItem } from '@mui/material';
import { useIntl } from 'react-intl';

import type { Location } from '../api/types.gen';
import { SelectField } from '../components/select-field';
import { nameAndCode } from '../lib/format';
import { holderPlaceName } from '../locations/holders';
import { rem } from '../theme/rem';
import { SelectHeading } from '../theme/select-heading';
import { byWarehouse } from './stock-places';

/**
 * Stock's and Movements' Location filter (review 28): only places stock
 * can sit in, grouped by their warehouse (20a), Everywhere for none. Its
 * page hides it from a reader without locations.view (ADR-080).
 *
 * The places that stand for whoever holds goods lent come last, in a group
 * of their own, With others, each "With" its holder (ADR-099, R1): a list
 * may show what is with them, though no picker offers them.
 */
export function PlaceFilter({
  id,
  locations,
  leaves,
  holderPlaces,
  value,
  onChange,
}: {
  id: string;
  /** The whole tree of our own, for each place's warehouse. */
  locations: Location[];
  /** The places of our own stock can sit in, which it offers. */
  leaves: Location[];
  /** The places that stand for whoever holds goods lent. */
  holderPlaces: Location[];
  value: string;
  onChange: (locationId: string) => void;
}) {
  const intl = useIntl();
  // Each choice read with its heading (2nd 9).
  const headingId = (key: string) => `${id}-heading-${key}`;
  const withOthers = holderPlaces.length
    ? [
        <SelectHeading key="with-others" id={headingId('with-others')}>
          {intl.formatMessage({
            id: 'locations.withOthers',
            defaultMessage: 'With others',
          })}
        </SelectHeading>,
        ...holderPlaces.map((location) => (
          <MenuItem
            key={location.id}
            value={location.id}
            aria-describedby={headingId('with-others')}
            sx={{ pl: 4 }}
          >
            {holderPlaceName(location, intl)}
          </MenuItem>
        )),
      ]
    : [];

  return (
    <SelectField
      id={id}
      size="small"
      label={intl.formatMessage({
        id: 'inventory.location',
        defaultMessage: 'Location',
      })}
      emptyLabel={intl.formatMessage({
        id: 'inventory.everywhere',
        defaultMessage: 'Everywhere',
      })}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      sx={{ minWidth: rem(200) }}
    >
      {byWarehouse(locations, leaves).flatMap(([top, inIt]) => [
        <SelectHeading key={`top-${top.id}`} id={headingId(top.id)}>
          {top.name}
        </SelectHeading>,
        ...inIt.map((location) => (
          <MenuItem
            key={location.id}
            value={location.id}
            aria-describedby={headingId(top.id)}
            sx={{ pl: 4 }}
          >
            {nameAndCode(location.name, location.code)}
          </MenuItem>
        )),
      ])}
      {withOthers}
    </SelectField>
  );
}
