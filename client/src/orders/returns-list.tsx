import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Link,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Fragment, type SubmitEvent, useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type {
  OrderReturn,
  ReturnAuthorizationPage,
  ReturnAuthorizationSummary,
} from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { StatusChip } from '../components/status-chip';
import { listNameParts } from '../i18n/list-names';
import { api, ApiError } from '../lib/api';
import {
  displayQuantity,
  formatDay,
  formatQuantity,
  SEPARATOR,
} from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { organizationDayOf } from '../lib/time-zone';
import { useSubmit } from '../lib/use-submit';
import { rmaStatus } from '../rmas/rma-labels';
import { STATUS_TONES } from '../theme/status';
import { LotItemsTable } from './lot-items-table';
import { returnReasonLabel } from './return-reasons';

/**
 * A sale's Returns tab (#671's 4): two groups under the one count the
 * server sends. Authorized, the order's return authorizations for whoever
 * may see them, each with its status and its goods expected, back and
 * still to come, linking to its page; then Came back, what came back
 * against this order, newest first, lot by lot (ADR-043). An
 * authorization is no longer found only from the menu.
 *
 * With neither, one line says so (#675). Authorize a return and Take a
 * return are offered to whoever may, as `onAuthorize` and `onTakeReturn`
 * are given, under that line (#671's 9) or above the groups. Refetched
 * when `refreshKey` changes after a return is taken.
 *
 * Each return names the RMA it counted against, if any (ADR-047). One that
 * counts against none offers Link to RMA while an RMA on this order is
 * open — the same act as on the RMA's own page, from the side where the
 * unannounced box is seen.
 */
export function ReturnsList({
  orderId,
  refreshKey,
  onAuthorize,
  onTakeReturn,
}: {
  orderId: string;
  refreshKey: number;
  /** Authorize a return, for whoever may raise one on this order. */
  onAuthorize?: () => void;
  /** Take a return, for whoever may take one on this order. */
  onTakeReturn?: () => void;
}) {
  const intl = useIntl();
  const can = useCan();
  const canSeeRmas = can('return_authorizations.view');
  const canLink = can('return_authorizations.update');

  const [returns, setReturns] = useState<OrderReturn[] | null>(null);
  const [rmas, setRmas] = useState<ReturnAuthorizationSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [linking, setLinking] = useState<OrderReturn | null>(null);

  /** Bumped after a link, so the list reads the new state. */
  const [linked, setLinked] = useState(0);

  useEffect(() => {
    let ignore = false;

    /**
     * The order's RMAs beside its returns, every status: a closed one still
     * names the returns counted against it. One round trip, so a return
     * never shows "Link to RMA" before its RMA's number arrives.
     */
    void Promise.all([
      api<OrderReturn[]>(`/orders/${orderId}/returns`),
      canSeeRmas
        ? api<ReturnAuthorizationPage>(
            `/return-authorizations?orderId=${orderId}&limit=100`,
          )
        : Promise.resolve(null),
    ])
      .then(([rows, page]) => {
        if (!ignore) {
          setReturns(rows);
          setRmas(page?.entries ?? []);
          setError(null);
        }
      })
      .catch((caught: unknown) => {
        if (!ignore) {
          setError(
            caught instanceof ApiError
              ? caught.message
              : intl.formatMessage({
                  id: 'orders.returns.loadFailed',
                  defaultMessage: 'Could not load returns.',
                }),
          );
        }
      });

    return () => {
      ignore = true;
    };
  }, [orderId, refreshKey, linked, canSeeRmas, intl]);

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!returns) return null;

  const openRmas = rmas.filter((rma) => rma.status === 'open');
  const heading = (
    <Typography variant="h6" component="h2">
      {intl.formatMessage({
        id: 'layout.nav.returns',
        defaultMessage: 'Returns',
      })}
    </Typography>
  );

  /**
   * Both acts, for whoever may press each: where the tab has neither, under
   * its line (#671's 9), and above its groups where it has either, so a
   * box at the door is taken from here, its open RMA chosen (the ADR's
   * row 15).
   */
  const actions = (onAuthorize || onTakeReturn) && (
    <Stack
      direction="row"
      useFlexGap
      spacing={1}
      sx={{ flexWrap: 'wrap', pt: 1 }}
    >
      {onAuthorize && (
        <Button variant="outlined" onClick={openDialog(onAuthorize)}>
          {intl.formatMessage({
            id: 'orders.lines.authorizeReturn',
            defaultMessage: 'Authorize a return',
          })}
        </Button>
      )}
      {onTakeReturn && (
        <Button variant="outlined" onClick={openDialog(onTakeReturn)}>
          {intl.formatMessage({
            id: 'orders.lines.takeReturn',
            defaultMessage: 'Take a return',
          })}
        </Button>
      )}
    </Stack>
  );

  if (returns.length === 0 && rmas.length === 0) {
    return (
      <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
        {heading}
        <Typography>
          {intl.formatMessage({
            id: 'orders.returns.empty',
            defaultMessage: 'No returns yet',
          })}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {canSeeRmas
            ? intl.formatMessage({
                id: 'orders.returns.emptyBoth',
                defaultMessage:
                  'Nothing was authorized and nothing has come back.',
              })
            : intl.formatMessage({
                id: 'orders.returns.emptyCameBack',
                defaultMessage: 'Nothing has come back on this order.',
              })}
        </Typography>
        {actions}
      </Stack>
    );
  }

  return (
    <Stack spacing={2}>
      {heading}
      {actions}

      {rmas.length > 0 && (
        <Stack
          spacing={0.5}
          component="section"
          aria-labelledby="returns-authorized"
        >
          <Typography
            variant="subtitle1"
            component="h3"
            id="returns-authorized"
          >
            {intl.formatMessage({
              id: 'orders.returns.authorized',
              defaultMessage: 'Authorized',
            })}
          </Typography>
          <Stack component="ul" sx={{ m: 0, p: 0 }}>
            {rmas.map((rma) => (
              <Box
                component="li"
                key={rma.id}
                sx={{
                  listStyle: 'none',
                  py: 1,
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
                    to={`/return-authorizations/${rma.id}`}
                  >
                    <Reference>{rma.number}</Reference>
                  </Link>
                  <StatusChip
                    tone={STATUS_TONES.returnAuthorization[rma.status]}
                    label={rmaStatus(rma.status).label}
                  />
                  <Typography variant="body2">
                    <RmaGoods rma={rma} />
                  </Typography>
                </Stack>
              </Box>
            ))}
          </Stack>
        </Stack>
      )}

      <Stack
        spacing={1}
        component="section"
        aria-labelledby="returns-came-back"
      >
        {/* Named as a group only beside the other. */}
        {rmas.length > 0 && (
          <Typography variant="subtitle1" component="h3" id="returns-came-back">
            {intl.formatMessage({
              id: 'orders.returns.cameBack',
              defaultMessage: 'Came back',
            })}
          </Typography>
        )}

        {returns.length === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {intl.formatMessage({
              id: 'orders.returns.nothingBackYet',
              defaultMessage: 'Nothing has come back yet.',
            })}
          </Typography>
        )}

        {returns.map((entry) => {
          const rma = rmas.find(
            (row) => row.id === entry.returnAuthorizationId,
          );

          return (
            <Paper key={entry.id} variant="outlined" sx={{ p: 2 }}>
              <Stack
                direction="row"
                spacing={2}
                sx={{ alignItems: 'baseline' }}
              >
                <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>
                  {[
                    // The organization's day, as the Shipments tab beside it
                    // heads a shipment (ADR-072), not the reader's.
                    formatDay(organizationDayOf(entry.createdAt)),
                    entry.reason && returnReasonLabel(entry.reason, intl),
                  ]
                    .filter(Boolean)
                    .join(SEPARATOR)}
                </Typography>

                {rma && (
                  <Link
                    component={RouterLink}
                    to={`/return-authorizations/${rma.id}`}
                    variant="body2"
                  >
                    {intl.formatMessage(
                      {
                        id: 'orders.returns.against',
                        defaultMessage: 'Against {rma}',
                      },
                      { rma: <Reference>{rma.number}</Reference> },
                    )}
                  </Link>
                )}

                {!entry.returnAuthorizationId &&
                  canLink &&
                  openRmas.length > 0 && (
                    <Button
                      variant="text"
                      size="small"
                      onClick={openDialog(() => setLinking(entry))}
                    >
                      {intl.formatMessage({
                        id: 'orders.returns.linkToRma',
                        defaultMessage: 'Link to RMA',
                      })}
                    </Button>
                  )}
              </Stack>

              {entry.note && (
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {entry.note}
                </Typography>
              )}

              <LotItemsTable items={entry.items} />
            </Paper>
          );
        })}
      </Stack>

      <LinkToRmaDialog
        key={linking?.id ?? 'none'}
        entry={linking}
        rmas={openRmas}
        onClose={() => setLinking(null)}
        onLinked={() => setLinked((count) => count + 1)}
      />
    </Stack>
  );
}

/**
 * An authorization's goods in words, as the server sums them (#671's 4):
 * "5 expected, 2 back, 3 still to come". Lines in different units have no
 * sum, so it says only whether all are back; one whose customer keeps the
 * goods says nothing comes back.
 */
export function RmaGoods({
  rma,
}: {
  rma: Pick<
    ReturnAuthorizationSummary,
    'expectsGoods' | 'quantities' | 'allBack'
  >;
}) {
  const intl = useIntl();

  if (!rma.expectsGoods) {
    return intl.formatMessage({
      id: 'orders.returns.rmaKeeps',
      defaultMessage: 'Nothing comes back',
    });
  }
  if (rma.quantities) {
    return intl.formatMessage(
      {
        id: 'orders.returns.rmaGoods',
        defaultMessage:
          '{expected} expected, {back} back, {toCome} still to come',
      },
      {
        expected: displayQuantity(rma.quantities.expected),
        back: displayQuantity(rma.quantities.back),
        toCome: displayQuantity(rma.quantities.toCome),
      },
    );
  }
  return rma.allBack
    ? intl.formatMessage({
        id: 'orders.returns.rmaAllBack',
        defaultMessage: 'Everything is back',
      })
    : intl.formatMessage({
        id: 'orders.returns.rmaToCome',
        defaultMessage: 'Goods still to come',
      });
}

/**
 * Counts one return against an open RMA on the order. The server holds it
 * to what that RMA has left to receive, and says so if it does not fit.
 */
function LinkToRmaDialog({
  entry,
  rmas,
  onClose,
  onLinked,
}: {
  entry: OrderReturn | null;
  rmas: ReturnAuthorizationSummary[];
  onClose: () => void;
  onLinked: () => void;
}) {
  const intl = useIntl();
  const [rmaId, setRmaId] = useState(rmas.length === 1 ? rmas[0].id : '');
  const chosen = rmas.find((rma) => rma.id === rmaId);

  const { submitting, error, reset, submit } = useSubmit(
    () => {
      close();
      onLinked();
    },
    {
      success: chosen
        ? intl.formatMessage(
            {
              id: 'orders.returns.counted',
              defaultMessage: 'Return counted against {rma}',
            },
            { rma: chosen.number },
          )
        : undefined,
    },
  );

  function close() {
    reset();
    onClose();
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!entry) return;

    void submit(() =>
      api(`/return-authorizations/${rmaId}/returns`, {
        method: 'POST',
        body: JSON.stringify({ returnId: entry.id }),
      }),
    );
  }

  return (
    <Dialog
      open={entry !== null}
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="sm"
    >
      <form onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage({
            id: 'orders.returns.linkTitle',
            defaultMessage: 'Link this return to an RMA',
          })}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2}>
            {error && <FormError message={error} />}

            <DialogContentText>
              {entry
                ? intl.formatMessage(
                    {
                      id: 'orders.returns.linkIntro',
                      defaultMessage:
                        'Received {date}: {items}. A return is counted against one RMA, once.',
                    },
                    {
                      date: formatDay(organizationDayOf(entry.createdAt)),
                      // "A, B, C" in English and French, "A、B、C" in Chinese.
                      items: listNameParts(
                        intl,
                        entry.items.map(
                          (item) =>
                            `${item.sku} ${formatQuantity(item.quantity)}`,
                        ),
                        { type: 'conjunction', style: 'narrow' },
                        // By place: a return's items have no id of their own,
                        // and never move.
                        (_, index) => {
                          const { sku, quantity } = entry.items[index];
                          const amount = formatQuantity(quantity);
                          return (
                            <Fragment key={index}>
                              <Reference>{sku}</Reference> {amount}
                            </Fragment>
                          );
                        },
                      ),
                    },
                  )
                : intl.formatMessage({
                    id: 'orders.returns.onceOnly',
                    defaultMessage:
                      'A return is counted against one RMA, once.',
                  })}
            </DialogContentText>

            <TextField
              id="link-to-rma"
              select
              label={intl.formatMessage({
                id: 'orders.returns.rma',
                defaultMessage: 'RMA',
              })}
              required
              fullWidth
              value={rmaId}
              onChange={(event) => setRmaId(event.target.value)}
            >
              {rmas.map((rma) => (
                <MenuItem key={rma.id} value={rma.id}>
                  {[rma.number, rma.reason].join(' — ')}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        </DialogContent>

        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={intl.formatMessage({
            id: 'orders.returns.link',
            defaultMessage: 'Link',
          })}
          pendingLabel={intl.formatMessage({
            id: 'orders.returns.linking',
            defaultMessage: 'Linking…',
          })}
          disabled={!rmaId}
        />
      </form>
    </Dialog>
  );
}
