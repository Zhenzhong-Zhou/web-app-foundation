import { Box, Divider, Link, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type { OrderDetail } from '../api/types.gen';
import { Reference } from '../components/reference';
import { StatusChip } from '../components/status-chip';
import {
  displayQuantity,
  formatCredit,
  formatMoney,
  NO_VALUE,
  SEPARATOR,
} from '../lib/format';
import { displayWithUnit } from '../products/units';
import { showsPrices } from './prices';
import { doneLabel } from './status';

/** A label and its figure on one line, the figure right-aligned. */
function Fact({
  label,
  note,
  children,
}: {
  label: string;
  /** A word on what the figure leaves out, or where it comes from. */
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Box
      sx={{
        py: 0.75,
        borderBottom: 1,
        borderColor: 'surface.line',
        '&:last-of-type': { borderBottom: 0 },
      }}
    >
      <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {label}
        </Typography>
        <Typography variant="body2" sx={{ textAlign: 'right' }}>
          {children}
        </Typography>
      </Stack>
      {note && (
        <Typography
          variant="caption"
          component="p"
          sx={{ color: 'text.secondary', textAlign: 'right' }}
        >
          {note}
        </Typography>
      )}
    </Box>
  );
}

/**
 * The documents a figure comes from, for under it (ADR-055), each a link:
 * an accountant checking a total goes to the document next. Up to three;
 * past that, the Invoices and credits tab lists them all. Nothing when
 * there are none, so no empty line is drawn.
 */
function documentLinks(
  documents: { id: string; number: string | null }[],
  to: (id: string) => string,
): ReactNode {
  const shown = documents.filter((document) => document.number).slice(0, 3);
  if (shown.length === 0) return undefined;

  return shown.map((document, index) => (
    <span key={document.id}>
      {index > 0 && SEPARATOR}
      <Link component={RouterLink} to={to(document.id)}>
        <Reference>{document.number}</Reference>
      </Link>
    </span>
  ));
}

function Heading({ children }: { children: ReactNode }) {
  return (
    <Typography
      variant="caption"
      component="h3"
      sx={{ fontWeight: 700, color: 'text.secondary', mt: 1.5, mb: 0.25 }}
    >
      {children}
    </Typography>
  );
}

/**
 * The order's summary beside its tabs (ADR-055): the next act and the
 * order's own actions, then its quantities, then, on a sale, its money,
 * every figure saying whether tax is in it. An accountant asked which
 * figure "Total" was; each one here says.
 *
 * Quantities are summed by the server, and only when every item counts in
 * one unit: 600 bottles and 15 kg add up to nothing. A mixed order says how
 * many of its items are complete instead, and its quantities stay in the
 * Items tab.
 *
 * Every amount comes from the server (step 4): nothing is added up here.
 * What it does not send is not shown (ADR-080): without the order's prices
 * its value and what is not yet invoiced are left out, and without the
 * invoices the money is.
 */
export function OrderSummary({
  order,
  primary,
  actions,
  onShowReturns,
  onShowDocuments,
}: {
  order: OrderDetail;
  /** The one thing to do next, full width at the top: Ship. */
  primary?: ReactNode;
  /** The order's own actions: confirm or close, edit, duplicate. */
  actions: ReactNode;
  /** Opens the Returns tab, where an unsettled return is linked to an RMA. */
  onShowReturns: () => void;
  /** Opens the Invoices and credits tab, or nothing without it. */
  onShowDocuments?: () => void;
}) {
  const intl = useIntl();

  const done = order.lines.filter((line) => line.isComplete).length;
  const money = order.money;
  const priced = showsPrices(order);
  const total = order.totals?.[0];

  const quantities = order.quantities;
  const sale = order.direction === 'sale';
  const inUnit = (quantity: string) =>
    quantities
      ? displayWithUnit(quantity, quantities.unit, intl)
      : displayQuantity(quantity);

  return (
    <Stack>
      <Stack spacing={1} sx={{ mb: 1.5 }}>
        {primary}
        {actions}
      </Stack>

      <Divider />

      {/* Where a purchase is delivered (ADR-071, amended). */}
      {!sale && (
        <Fact
          label={intl.formatMessage({
            id: 'orders.deliverTo',
            defaultMessage: 'Deliver to',
          })}
        >
          {order.deliverTo?.name ??
            intl.formatMessage({
              id: 'orders.deliverTo.registered',
              defaultMessage: 'Registered address',
            })}
        </Fact>
      )}

      {quantities ? (
        <>
          <Heading>
            {intl.formatMessage({
              id: 'orders.summary.quantities',
              defaultMessage: 'Quantities',
            })}
          </Heading>
          <Fact
            label={intl.formatMessage({
              id: 'orders.lines.ordered',
              defaultMessage: 'Ordered',
            })}
          >
            {inUnit(quantities.ordered)}
          </Fact>
          <Fact
            label={doneLabel(order.direction)}
            note={
              order.counts.voidedShipments > 0
                ? intl.formatMessage(
                    {
                      id: 'orders.summary.voidedNote',
                      defaultMessage:
                        '{count, plural, one {not counting # voided shipment} other {not counting # voided shipments}}',
                    },
                    { count: order.counts.voidedShipments },
                  )
                : undefined
            }
          >
            {inUnit(quantities.fulfilled)}
          </Fact>
          <Fact
            label={
              sale
                ? intl.formatMessage({
                    id: 'orders.summary.toShip',
                    defaultMessage: 'Still to ship',
                  })
                : intl.formatMessage({
                    id: 'orders.summary.toReceive',
                    defaultMessage: 'Still to receive',
                  })
            }
          >
            {/* A reported sale cancelled by its void will never ship:
                nothing is still to ship (review 54). */}
            <strong>
              {order.status === 'cancelled' && order.reportedFrom
                ? NO_VALUE
                : inUnit(quantities.outstanding)}
            </strong>
          </Fact>
          {sale && (
            <Fact
              label={intl.formatMessage({
                id: 'inventory.trace.returned',
                defaultMessage: 'Returned',
              })}
              note={
                // Said only when there is something it could be added to.
                quantities.returned === '0.0000'
                  ? undefined
                  : intl.formatMessage({
                      id: 'orders.summary.returnedNote',
                      defaultMessage: 'does not add to still to ship',
                    })
              }
            >
              {inUnit(quantities.returned)}
            </Fact>
          )}
        </>
      ) : (
        <>
          <Heading>
            {intl.formatMessage({
              id: 'orders.items',
              defaultMessage: 'Items',
            })}
          </Heading>
          <Fact
            label={intl.formatMessage({
              id: 'orders.summary.complete',
              defaultMessage: 'Complete',
            })}
          >
            {intl.formatMessage(
              {
                id: 'orders.summary.completeOf',
                defaultMessage: '{done} of {total}',
              },
              { done, total: order.lines.length },
            )}
          </Fact>
        </>
      )}

      {order.unsettledReturns > 0 && (
        <Box sx={{ mt: 1 }}>
          <Link component="button" type="button" onClick={onShowReturns}>
            <StatusChip
              tone="warning"
              label={intl.formatMessage(
                {
                  id: 'orders.summary.unsettled',
                  defaultMessage:
                    '{count, plural, one {# return not yet settled} other {# returns not yet settled}}',
                },
                { count: order.unsettledReturns },
              )}
            />
          </Link>
          <Typography
            variant="caption"
            component="p"
            sx={{ color: 'text.secondary', mt: 0.5 }}
          >
            {intl.formatMessage({
              id: 'orders.summary.unsettled.help',
              defaultMessage:
                'No RMA yet: decide on a credit, a replacement or no action.',
            })}
          </Typography>
        </Box>
      )}

      {money && (
        <>
          <Heading>
            {intl.formatMessage(
              {
                id: 'orders.summary.money',
                defaultMessage: 'Money ({currency})',
              },
              { currency: money.currency ?? '' },
            )}
          </Heading>
          {priced && (
            <Fact
              label={intl.formatMessage({
                id: 'orders.summary.orderValue',
                defaultMessage: 'Order value, before tax',
              })}
            >
              {total ? formatMoney(total.amount, total.currency) : NO_VALUE}
            </Fact>
          )}
          <Fact
            label={intl.formatMessage({
              id: 'orders.summary.invoiced',
              defaultMessage: 'Invoiced, incl. tax',
            })}
            // Issued and voided: the figure counts both (step 4).
            note={documentLinks(
              (order.documents?.invoices ?? []).filter(
                (invoice) => invoice.status !== 'draft',
              ),
              (id) => `/invoices/${id}`,
            )}
          >
            {formatMoney(money.invoiced, money.currency)}
          </Fact>
          <Fact
            label={intl.formatMessage({
              id: 'orders.summary.credited',
              defaultMessage: 'Credited, incl. tax',
            })}
            note={documentLinks(
              order.documents?.creditNotes ?? [],
              (id) => `/credit-notes/${id}`,
            )}
          >
            {money.credited === '0.0000'
              ? formatMoney(money.credited, money.currency)
              : formatCredit(money.credited, money.currency)}
          </Fact>
          <Fact
            label={intl.formatMessage({
              id: 'orders.summary.net',
              defaultMessage: 'Net invoiced, incl. tax',
            })}
          >
            <strong>{formatMoney(money.netInvoiced, money.currency)}</strong>
          </Fact>
          {money.notInvoiced !== undefined && (
            <Fact
              label={intl.formatMessage({
                id: 'orders.summary.notInvoiced',
                defaultMessage: 'Not yet invoiced, before tax',
              })}
            >
              {formatMoney(money.notInvoiced, money.currency)}
            </Fact>
          )}
          {onShowDocuments && (
            <Link
              component="button"
              type="button"
              variant="body2"
              onClick={onShowDocuments}
              sx={{ alignSelf: 'flex-start', mt: 1 }}
            >
              {intl.formatMessage({
                id: 'orders.summary.seeDocuments',
                defaultMessage: 'See invoices and credits',
              })}
            </Link>
          )}
          {priced && !order.totalsComplete && (
            <Typography
              variant="caption"
              component="p"
              sx={{ color: 'text.secondary' }}
            >
              {intl.formatMessage({
                id: 'orders.summary.unpriced',
                defaultMessage: 'Not every item is priced yet.',
              })}
            </Typography>
          )}
        </>
      )}
    </Stack>
  );
}
