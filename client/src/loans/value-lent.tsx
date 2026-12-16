import { Box, Typography } from '@mui/material';
import { FormattedMessage, useIntl } from 'react-intl';

import type { LentRecordValue } from '../api/types.gen';
import { StatusChip } from '../components/status-chip';
import type { LentRecordKind } from '../lib/api-names';
import { formatMoney } from '../lib/format';

/**
 * The value lent, at cost (ADR-099, R14, E9), as the server works it out:
 * the amount, and Provisional while some of it waits for a cost, as Stock
 * value says it (ADR-048). Shown only where the read sends it, which is
 * to a reader with costs.view.
 */
export function ValueLentAmount({ value }: { value: LentRecordValue }) {
  const intl = useIntl();
  return (
    <>
      {formatMoney(value.amount, value.currency)}
      {value.provisional && (
        <Box component="span" sx={{ display: 'inline-flex', ml: 1 }}>
          <StatusChip
            tone="warning"
            label={intl.formatMessage({
              id: 'costs.provisional',
              defaultMessage: 'Provisional',
            })}
          />
        </Box>
      )}
    </>
  );
}

/**
 * Lent's total under its list (R14, E9): what is still with the holders
 * of every record the filters keep, at cost, saying so, since the rows
 * shown may be a page of them.
 */
export function ValueLentTotal({
  value,
  kind = 'loan',
}: {
  value: LentRecordValue;
  /** On consignment's says so, in words.md's name for it. */
  kind?: LentRecordKind;
}) {
  const amount = <ValueLentAmount value={value} />;
  return (
    <Typography variant="body2" component="div">
      {kind === 'consignment' ? (
        <FormattedMessage
          id="loans.valueOnConsignment.total"
          defaultMessage="Value on consignment, at cost, of what is still with the stores on every record listed: {amount}"
          values={{ amount }}
        />
      ) : (
        <FormattedMessage
          id="loans.valueLent.total"
          defaultMessage="Value lent, at cost, of what is still with them on every record listed: {amount}"
          values={{ amount }}
        />
      )}
    </Typography>
  );
}
