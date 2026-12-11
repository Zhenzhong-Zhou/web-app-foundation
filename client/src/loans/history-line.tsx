import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';

import { formatDay, SEPARATOR } from '../lib/format';
import { organizationDayOf } from '../lib/time-zone';

/** A line of a record's History, lent or borrowed (ADR-099, S29a). */
export interface HistoryEntry {
  key: string;
  at: Date | string;
  text: ReactNode;
  /** A step undone: it stays where it was, greyed, "undone" after it. */
  undone?: boolean;
}

/**
 * One line of History, its day first: a step undone is greyed with the
 * word "undone" after it, never a line through it alone (S29a), its undo
 * being a line of its own.
 */
export function HistoryLine({ entry }: { entry: HistoryEntry }) {
  const intl = useIntl();
  return (
    <Typography
      component="li"
      variant="body2"
      sx={entry.undone ? { color: 'text.secondary' } : undefined}
    >
      {formatDay(organizationDayOf(entry.at))}
      {SEPARATOR}
      {entry.text}
      {entry.undone && (
        <>
          {' '}
          {intl.formatMessage({
            id: 'loans.history.undoneMark',
            defaultMessage: '· undone',
          })}
        </>
      )}
    </Typography>
  );
}
