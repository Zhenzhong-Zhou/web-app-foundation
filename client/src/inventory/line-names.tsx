import { Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';

import type { CountSheetLine } from '../api/types.gen';
import { Reference } from '../components/reference';
import { SEPARATOR } from '../lib/format';
import { placeName } from './stock-places';

/** Lines are named, ten at most, then "and 12 more". */
export const MOST_NAMED = 10;

/**
 * Lines of a count sheet by name, in a dialog or a message (ADR-101): the
 * item, its code, its lot, and its shelf where the place has shelves.
 */
export function LineNames({
  lines,
  hasShelves,
  most = lines.length,
  detail,
}: {
  lines: CountSheetLine[];
  hasShelves: boolean;
  /** Every one, unless given. */
  most?: number;
  /** What follows a line's name: the correction it needs. */
  detail?: (line: CountSheetLine) => ReactNode;
}) {
  const intl = useIntl();
  return (
    <>
      <Stack component="ul" sx={{ m: 0, mt: 1, pl: 3 }}>
        {lines.slice(0, most).map((line) => (
          <li key={line.id}>
            {line.description}
            {SEPARATOR}
            <Reference>{line.sku}</Reference>
            {line.lotCode && (
              <>
                {SEPARATOR}
                <Reference>{line.lotCode}</Reference>
              </>
            )}
            {hasShelves && (
              <>
                {SEPARATOR}
                {placeName(line)}
              </>
            )}
            {detail && (
              <>
                {SEPARATOR}
                <strong>{detail(line)}</strong>
              </>
            )}
          </li>
        ))}
      </Stack>
      {lines.length > most && (
        <Typography sx={{ mt: 1 }}>
          {intl.formatMessage(
            {
              id: 'countSheets.finish.more',
              defaultMessage: 'and {count} more',
            },
            { count: lines.length - most },
          )}
        </Typography>
      )}
    </>
  );
}
