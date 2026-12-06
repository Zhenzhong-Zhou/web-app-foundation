import { Box, Button, Link, Stack, Typography } from '@mui/material';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type { SupplierReturnPage } from '../api/types.gen';
import { EmptyState } from '../components/empty-state';
import { ListError } from '../components/list-error';
import { StatusChip } from '../components/status-chip';
import { formatDay } from '../lib/format';
import { organizationDayOf } from '../lib/time-zone';
import { useResource } from '../lib/use-resource';
import { STATUS_TONES } from '../theme/status';
import { Goods, Waiting } from './supplier-returns-tab';
import { NO_UPDATE, supplierReturnStatusWord } from './words';

/**
 * A purchase's Returns tab (ADR-098, R8; the first board): each return
 * to its supplier raised from it, the longest wait first, as To
 * suppliers lists them, with its status and days waiting, its goods, and
 * the day it was shipped back, or raised while it has not been. With
 * none, one line says so, since a blank panel reads as a fault (#675).
 * Return to supplier…, the More item's own, is offered here too, where
 * people look for it first (review 1): to whoever may raise one, once
 * something was received; before that, the tab says to receive first;
 * to a role that may not, whom to ask.
 *
 * One read of To suppliers' list for this purchase, a hundred at most:
 * a purchase with more is not a case to page for. Mounted only while
 * open, so it reads what was raised since.
 */
export function PurchaseReturns({
  orderId,
  received,
  canUpdate,
  onReturnToSupplier,
}: {
  orderId: string;
  /** Whether anything has been received on the purchase. */
  received: boolean;
  canUpdate: boolean;
  /** Opens Return to supplier…; absent where it cannot be raised now. */
  onReturnToSupplier?: () => void;
}) {
  const intl = useIntl();
  const action = onReturnToSupplier && (
    <Button variant="outlined" onClick={onReturnToSupplier}>
      {intl.formatMessage({
        id: 'supplierReturns.returnToSupplier',
        defaultMessage: 'Return to supplier…',
      })}
    </Button>
  );
  const { data, error, reload } = useResource<SupplierReturnPage>(
    `/supplier-returns?orderId=${orderId}&limit=100`,
  );

  if (error) return <ListError error={error} onRetry={reload} />;
  if (!data) return null;

  return (
    <Stack spacing={1}>
      <Typography variant="h6" component="h2">
        {intl.formatMessage({
          id: 'supplierReturns.purchase.title',
          defaultMessage: 'Returns to the supplier',
        })}
      </Typography>

      {data.entries.length === 0 ? (
        <EmptyState
          action={
            !received ? undefined : canUpdate ? (
              action
            ) : (
              <WhomToAskRead {...NO_UPDATE} />
            )
          }
          learnMore={{ guide: 'returns', section: 'supplier' }}
        >
          {received
            ? intl.formatMessage({
                id: 'supplierReturns.purchase.empty',
                defaultMessage: 'Nothing has been returned to the supplier.',
              })
            : intl.formatMessage({
                id: 'supplierReturns.purchase.receiveFirst',
                defaultMessage:
                  'Nothing has been received on this purchase yet, so nothing can go back. Receive the goods first.',
              })}
        </EmptyState>
      ) : (
        <>
          {action && <Box>{action}</Box>}
          <Stack component="ul" sx={{ m: 0, p: 0 }}>
            {data.entries.map((row) => (
              <Box
                component="li"
                key={row.id}
                sx={{
                  listStyle: 'none',
                  py: 1.5,
                  '& + &': { borderTop: 1, borderColor: 'divider' },
                }}
              >
                <Stack
                  direction="row"
                  useFlexGap
                  spacing={1}
                  sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}
                >
                  <Link
                    component={RouterLink}
                    to={`/supplier-returns/${row.id}`}
                  >
                    {row.number}
                  </Link>
                  <StatusChip
                    tone={STATUS_TONES.supplierReturn[row.status]}
                    label={supplierReturnStatusWord(row.status)}
                  />
                  {row.daysWaiting !== null && (
                    <Typography variant="body2">
                      <Waiting row={row} />
                    </Typography>
                  )}
                  <Typography
                    variant="body2"
                    sx={{ color: 'text.secondary', ml: 'auto' }}
                  >
                    {formatDay(
                      row.shippedAt
                        ? organizationDayOf(row.shippedAt)
                        : row.raisedOn,
                    )}
                  </Typography>
                </Stack>
                <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
                  <Goods row={row} />
                </Typography>
              </Box>
            ))}
          </Stack>
        </>
      )}
    </Stack>
  );
}
