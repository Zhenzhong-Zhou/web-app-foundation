import { Box, Typography } from '@mui/material';
import { useIntl } from 'react-intl';

import { StatusChip } from '../components/status-chip';

/**
 * "3 days late" beside the day expected back or to give back (ADR-099,
 * R6; #479), as the server counts it in the organization's days: the
 * words Orders' late chip says, so late reads one way. Nothing on a
 * record that is not late.
 */
export function LateChip({ days }: { days: number | null }) {
  const intl = useIntl();
  if (days === null || days <= 0) return null;
  return (
    <Box component="span" sx={{ display: 'inline-flex', ml: 1 }}>
      <StatusChip
        tone="critical"
        label={intl.formatMessage(
          {
            id: 'orders.chip.late',
            defaultMessage:
              '{days, plural, one {# day late} other {# days late}}',
          },
          { days },
        )}
      />
    </Box>
  );
}

/** How often the day expected back was moved (ADR-099, E8), under it. */
export function Moved({ times }: { times: number }) {
  const intl = useIntl();
  if (times === 0) return null;
  return (
    <Typography
      component="span"
      variant="body2"
      sx={{ display: 'block', color: 'text.secondary' }}
    >
      {intl.formatMessage(
        {
          id: 'loans.list.moved',
          defaultMessage:
            '{times, plural, one {moved once} =2 {moved twice} other {moved # times}}',
        },
        { times },
      )}
    </Typography>
  );
}
