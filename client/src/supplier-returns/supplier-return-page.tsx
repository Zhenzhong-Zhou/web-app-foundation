import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Link,
  Paper,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { useRef, useState } from 'react';
import { defineMessages, useIntl } from 'react-intl';
import { Link as RouterLink, useLocation, useParams } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type {
  SupplierReturnDetail,
  SupplierReturnEnvelope,
} from '../api/types.gen';
import { HistoryButton } from '../audit/history-button';
import { useCan } from '../auth/permissions';
import { FormError } from '../components/form-error';
import { LabelledValue } from '../components/labelled-value';
import { LotLink } from '../components/lot-link';
import { PageHeader } from '../components/page-header';
import { PdfActions } from '../components/pdf-actions';
import { Reference } from '../components/reference';
import { LoadFailure } from '../errors/load-failure';
import { api } from '../lib/api';
import { daysUntil } from '../lib/expiry';
import {
  displayQuantity,
  formatDay,
  formatMoney,
  NO_VALUE,
  SEPARATOR,
} from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { useRecordOpened } from '../lib/recent';
import { organizationDayOf } from '../lib/time-zone';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useFocusWhen } from '../lib/use-focus-when';
import { useResource } from '../lib/use-resource';
import { useSubmit } from '../lib/use-submit';
import { EditSupplierReturnDialog } from './edit-supplier-return-dialog';
import { moneyList } from './raise-body';
import { ItemNameCode } from './raise-parts';
import { answerLabel, reasonLabel, supplierReturnStatus } from './words';

/**
 * Where Edit and Cancel return would be, on an open return, for a role
 * that may not change it (the design language's "A main action the role
 * cannot use"): one quiet line, and whom to ask.
 */
const NO_UPDATE = defineMessages({
  ask: {
    id: 'supplierReturns.noUpdate.ask',
    defaultMessage:
      'Your role does not include changing supplier returns. To do more, ask {names}.',
  },
  none: {
    id: 'supplierReturns.noUpdate.none',
    defaultMessage: 'Your role does not include changing supplier returns.',
  },
});

/**
 * One return to a supplier (ADR-098; the first board): its status and,
 * while it waits, how many of the organization's days it has waited; the
 * supplier, the purchase and the supplier's own number; each line with
 * its lots, reason and answer; the money for whoever may see prices, as
 * the server sent it (ADR-080); Print, its paper (R7); and its actions by
 * status and permission. Ship back and the supplier's answer are their
 * own dialogs.
 */
export function SupplierReturnPage() {
  const intl = useIntl();
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const can = useCan();

  const { data, error, failure, loading, reload } =
    useResource<SupplierReturnEnvelope>(`/supplier-returns/${id}`);
  const supplierReturn = data?.supplierReturn ?? null;
  // Remembered as recently opened, once loaded (ADR-058).
  useRecordOpened('supplierReturn', id, supplierReturn !== null);
  const showSkeleton = useDelayedFlag(loading);
  const [editing, setEditing] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  // Just raised: focus on its title, where the page begins (ADR-098's
  // table, row 2).
  const title = useRef<HTMLHeadingElement>(null);
  const raised =
    typeof location.state === 'object' &&
    location.state !== null &&
    'raised' in location.state;
  useFocusWhen(title, raised && supplierReturn !== null);

  if (!supplierReturn) {
    if (error) {
      return (
        <LoadFailure
          failure={failure}
          message={error}
          missingTitle={intl.formatMessage({
            id: 'status.missing.supplierReturn',
            defaultMessage: 'This supplier return doesn’t exist',
          })}
          list={{
            to: '/return-authorizations',
            label: intl.formatMessage({
              id: 'layout.nav.returns',
              defaultMessage: 'Returns',
            }),
          }}
          onRetry={() => void reload()}
        />
      );
    }
    // The title's and the buttons' room kept (the seventh board).
    return showSkeleton ? <Skeleton height={240} /> : null;
  }

  const open = supplierReturn.status === 'open';
  const canUpdate = can('orders.update');
  const status = supplierReturnStatus(supplierReturn.status);
  const seesPrices = supplierReturn.creditExpected !== undefined;

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[
          {
            label: intl.formatMessage({
              id: 'layout.nav.returns',
              defaultMessage: 'Returns',
            }),
            to: '/return-authorizations',
          },
        ]}
        title={supplierReturn.number}
        headingRef={title}
        status={{
          label:
            supplierReturn.status === 'sent' && supplierReturn.shippedAt
              ? `${status.label}${SEPARATOR}${intl.formatMessage(
                  {
                    id: 'supplierReturns.daysWaiting',
                    defaultMessage:
                      '{days, plural, =0 {since today} one {# day} other {# days}}',
                  },
                  {
                    // The organization's days (ADR-072), as the list counts.
                    days: -daysUntil(
                      organizationDayOf(supplierReturn.shippedAt),
                    ),
                  },
                )}`
              : status.label,
          color: status.color,
        }}
        subtitle={<Subtitle supplierReturn={supplierReturn} />}
        actions={
          <>
            <HistoryButton resourceId={supplierReturn.id} />
            {/* Its paper, no prices, for whoever may see it (R7). */}
            {supplierReturn.status !== 'cancelled' && (
              <PdfActions path={`/supplier-returns/${supplierReturn.id}/pdf`} />
            )}
            {open && canUpdate && (
              <Button
                variant="text"
                color="error"
                onClick={openDialog(() => setCancelling(true))}
              >
                {intl.formatMessage({
                  id: 'supplierReturns.cancel',
                  defaultMessage: 'Cancel return',
                })}
              </Button>
            )}
            {open && canUpdate && (
              <Button
                variant="outlined"
                onClick={openDialog(() => setEditing(true))}
              >
                {intl.formatMessage({
                  id: 'common.edit',
                  defaultMessage: 'Edit',
                })}
              </Button>
            )}
          </>
        }
      />

      {open && !canUpdate && <WhomToAskRead {...NO_UPDATE} />}

      <Fields supplierReturn={supplierReturn} />

      <Lines supplierReturn={supplierReturn} seesPrices={seesPrices} />

      {seesPrices && <Money supplierReturn={supplierReturn} />}

      <EditSupplierReturnDialog
        key={editing ? `edit-${supplierReturn.id}` : 'edit-closed'}
        open={editing}
        supplierReturn={supplierReturn}
        onClose={() => setEditing(false)}
        onSaved={reload}
      />

      <CancelDialog
        open={cancelling}
        supplierReturn={supplierReturn}
        onClose={() => setCancelling(false)}
        onCancelled={reload}
      />
    </Stack>
  );
}

/** The supplier, the purchase or none, and who raised it when. */
function Subtitle({
  supplierReturn,
}: {
  supplierReturn: SupplierReturnDetail;
}) {
  const intl = useIntl();
  const can = useCan();
  return (
    <>
      {can('partners.view') ? (
        <Link
          component={RouterLink}
          to={`/partners/${supplierReturn.partnerId}`}
        >
          {supplierReturn.partnerName}
        </Link>
      ) : (
        supplierReturn.partnerName
      )}
      {SEPARATOR}
      {supplierReturn.orderId ? (
        <Link component={RouterLink} to={`/orders/${supplierReturn.orderId}`}>
          {intl.formatMessage(
            { id: 'invoices.orderNumber', defaultMessage: 'Order {number}' },
            { number: <Reference>{supplierReturn.orderNumber}</Reference> },
          )}
        </Link>
      ) : (
        intl.formatMessage({
          id: 'supplierReturns.noPurchaseOrder',
          defaultMessage: 'No purchase order',
        })
      )}
      {SEPARATOR}
      {intl.formatMessage(
        {
          id: 'supplierReturns.raisedOnBy',
          defaultMessage: 'raised {date} by {name}',
        },
        {
          date: formatDay(organizationDayOf(supplierReturn.createdAt)),
          name: supplierReturn.raisedByName,
        },
      )}
    </>
  );
}

/** The supplier's number, the ship back's details once it left, the note. */
function Fields({ supplierReturn }: { supplierReturn: SupplierReturnDetail }) {
  const intl = useIntl();
  const shipped = supplierReturn.shippedAt && !supplierReturn.undoneAt;
  return (
    <Box
      sx={{
        display: 'grid',
        gridTemplateColumns: {
          xs: '1fr',
          sm: 'repeat(auto-fill, minmax(14rem, 1fr))',
        },
        gap: 2,
      }}
    >
      <LabelledValue
        label={intl.formatMessage({
          id: 'supplierReturns.supplierReturnNumber',
          defaultMessage: 'Supplier’s return number',
        })}
        value={
          supplierReturn.supplierReturnNumber ? (
            <Reference>{supplierReturn.supplierReturnNumber}</Reference>
          ) : (
            NO_VALUE
          )
        }
      />
      {shipped && (
        <LabelledValue
          label={intl.formatMessage({
            id: 'supplierReturns.shippedBack',
            defaultMessage: 'Shipped back',
          })}
          value={[
            formatDay(organizationDayOf(supplierReturn.shippedAt!)),
            supplierReturn.carrier,
            supplierReturn.trackingNumber,
          ]
            .filter(Boolean)
            .join(SEPARATOR)}
        />
      )}
      {shipped && (
        <LabelledValue
          label={intl.formatMessage({
            id: 'supplierReturns.collectedBy',
            defaultMessage: 'Collected by',
          })}
          value={supplierReturn.collectedBy ?? NO_VALUE}
        />
      )}
      {supplierReturn.note && (
        <LabelledValue
          label={intl.formatMessage({
            id: 'inventory.note',
            defaultMessage: 'Note',
          })}
          value={
            <Box component="span" sx={{ whiteSpace: 'pre-wrap' }}>
              {supplierReturn.note}
            </Box>
          }
        />
      )}
    </Box>
  );
}

/**
 * Each line: the item, its name first and code grey after; each lot a
 * link to its trace with the supplier's lot; why; how much; what is asked,
 * or what the supplier answered; and its credit expected where it shows.
 */
function Lines({
  supplierReturn,
  seesPrices,
}: {
  supplierReturn: SupplierReturnDetail;
  seesPrices: boolean;
}) {
  const intl = useIntl();
  const answered = supplierReturn.lines.some((line) => line.answer !== null);
  return (
    <Paper variant="outlined">
      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>
                {intl.formatMessage({
                  id: 'inventory.item',
                  defaultMessage: 'Item',
                })}
              </TableCell>
              <TableCell>
                {intl.formatMessage({
                  id: 'inventory.lot',
                  defaultMessage: 'Lot',
                })}
              </TableCell>
              <TableCell>
                {intl.formatMessage({
                  id: 'supplierReturns.reasonColumn',
                  defaultMessage: 'Reason',
                })}
              </TableCell>
              <TableCell align="right">
                {intl.formatMessage({
                  id: 'inventory.quantity',
                  defaultMessage: 'Quantity',
                })}
              </TableCell>
              <TableCell>
                {answered
                  ? intl.formatMessage({
                      id: 'supplierReturns.answerColumn',
                      defaultMessage: 'Answer',
                    })
                  : intl.formatMessage({
                      id: 'supplierReturns.answerWantedColumn',
                      defaultMessage: 'Answer wanted',
                    })}
              </TableCell>
              {seesPrices && (
                <TableCell align="right">
                  {intl.formatMessage({
                    id: 'supplierReturns.creditExpectedColumn',
                    defaultMessage: 'Credit expected',
                  })}
                </TableCell>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {supplierReturn.lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell>
                  <ItemNameCode name={line.description} code={line.sku} />
                </TableCell>
                <TableCell>
                  {line.lots.length === 0
                    ? NO_VALUE
                    : line.lots.map((lot) => (
                        <Box key={lot.lotId}>
                          <LotLink id={lot.lotId} code={lot.code} />
                          {line.lots.length > 1 && SEPARATOR}
                          {line.lots.length > 1 &&
                            displayQuantity(lot.quantity)}
                          {lot.supplierLot && (
                            <Typography
                              variant="caption"
                              component="div"
                              sx={{ color: 'text.secondary' }}
                            >
                              {intl.formatMessage(
                                {
                                  id: 'inventory.lot.supplierLotIs',
                                  defaultMessage: 'Supplier’s lot {code}',
                                },
                                { code: lot.supplierLot },
                              )}
                            </Typography>
                          )}
                        </Box>
                      ))}
                </TableCell>
                <TableCell>{reasonLabel(line.reason)}</TableCell>
                <TableCell align="right">
                  {displayQuantity(line.quantity)}
                </TableCell>
                <TableCell>
                  {answerLabel(line.answer ?? line.answerWanted)}
                </TableCell>
                {seesPrices && (
                  <TableCell align="right">
                    {(line.answer ?? line.answerWanted) === 'credit' &&
                    line.amount
                      ? formatMoney(line.amount, line.currency ?? null)
                      : NO_VALUE}
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

/**
 * The credit expected, the value that left stock and their difference, as
 * the server sent them (ADR-055): sent only to whoever may see prices.
 */
function Money({ supplierReturn }: { supplierReturn: SupplierReturnDetail }) {
  const intl = useIntl();
  const rows = [
    {
      label: intl.formatMessage({
        id: 'supplierReturns.creditExpected',
        defaultMessage: 'Credit expected, before tax',
      }),
      value: moneyList(supplierReturn.creditExpected ?? []),
    },
    ...(supplierReturn.valueLeft
      ? [
          {
            label: intl.formatMessage({
              id: 'supplierReturns.valueLeft',
              defaultMessage: 'Value that left stock',
            }),
            value: formatMoney(
              supplierReturn.valueLeft.amount,
              supplierReturn.valueLeft.currency,
            ),
          },
        ]
      : []),
    ...(supplierReturn.difference
      ? [
          {
            label: intl.formatMessage({
              id: 'supplierReturns.difference',
              defaultMessage: 'Difference',
            }),
            value: formatMoney(
              supplierReturn.difference.amount,
              supplierReturn.difference.currency,
            ),
          },
        ]
      : []),
  ];
  return (
    <Stack sx={{ alignSelf: { sm: 'flex-end' }, minWidth: { sm: '20rem' } }}>
      {rows.map((row) => (
        <Stack
          key={row.label}
          direction="row"
          sx={{ justifyContent: 'space-between', gap: 2, py: 0.5 }}
        >
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {row.label}
          </Typography>
          <Typography variant="body2">{row.value}</Typography>
        </Stack>
      ))}
    </Stack>
  );
}

/** Cancel return, said plainly first: nothing has moved, nothing will. */
function CancelDialog({
  open,
  supplierReturn,
  onClose,
  onCancelled,
}: {
  open: boolean;
  supplierReturn: SupplierReturnDetail;
  onClose: () => void;
  onCancelled: () => Promise<void>;
}) {
  const intl = useIntl();
  const { submitting, error, reset, submit } = useSubmit(
    async () => {
      close();
      await onCancelled();
    },
    {
      success: intl.formatMessage(
        {
          id: 'supplierReturns.cancelled',
          defaultMessage: '{number} cancelled',
        },
        { number: supplierReturn.number },
      ),
    },
  );

  function close() {
    reset();
    onClose();
  }

  return (
    <Dialog open={open} onClose={submitting ? undefined : close} maxWidth="xs">
      <DialogTitle>
        {intl.formatMessage(
          {
            id: 'supplierReturns.cancel.title',
            defaultMessage: 'Cancel {number}?',
          },
          { number: <Reference>{supplierReturn.number}</Reference> },
        )}
      </DialogTitle>
      <DialogContent>
        {error && <FormError message={error} />}
        <DialogContentText>
          {intl.formatMessage({
            id: 'supplierReturns.cancel.notice',
            defaultMessage:
              'Nothing goes back to the supplier, and what it holds can go on another return. It stays on record, marked cancelled.',
          })}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={close} disabled={submitting}>
          {intl.formatMessage({
            id: 'supplierReturns.cancel.keep',
            defaultMessage: 'Keep the return',
          })}
        </Button>
        <Button
          color="error"
          disabled={submitting}
          onClick={() =>
            void submit(() =>
              api(`/supplier-returns/${supplierReturn.id}/cancel`, {
                method: 'POST',
              }),
            )
          }
        >
          {intl.formatMessage({
            id: 'rmas.cancel.confirm',
            defaultMessage: 'Cancel it',
          })}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
