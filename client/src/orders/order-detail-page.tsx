import {
  Alert,
  Box,
  Button,
  Link,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import { useCallback, useEffect, useRef, useState } from 'react';
import { defineMessages, useIntl } from 'react-intl';
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type {
  LineHold,
  OrderDetail,
  OrderLine,
  ShipFromPlaces,
} from '../api/types.gen';
import { HistoryEntries } from '../audit/history-entries';
import { useCan } from '../auth/permissions';
import { DetailLayout } from '../components/detail-layout';
import { MoreMenu } from '../components/more-menu';
import { PageHeader } from '../components/page-header';
import { PdfActions } from '../components/pdf-actions';
import { Reference } from '../components/reference';
import { LoadFailure } from '../errors/load-failure';
import { AllMovementsOf } from '../inventory/all-movements-of';
import { api, messageFor } from '../lib/api';
import type { LentRecordKind, OrderStatus } from '../lib/api-names';
import { isZero } from '../lib/decimal';
import { formatDay, SEPARATOR } from '../lib/format';
import { OFFER_BACK } from '../lib/offer-back';
import { openDialog } from '../lib/open-dialog';
import { useRecordOpened } from '../lib/recent';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useLocations } from '../lib/use-locations';
import { useTab } from '../lib/use-tab';
import { leavesOf } from '../locations/tree';
import { RaiseRmaDialog } from '../rmas/raise-rma-dialog';
import { PurchaseReturns } from '../supplier-returns/purchase-returns';
import { ReturnToSupplierDialog } from '../supplier-returns/return-to-supplier-dialog';
import { rem } from '../theme/rem';
import { COLOR_OF_TONE, STATUS_TONES } from '../theme/status';
import { AddOrderLineDialog } from './add-order-line-dialog';
import { CloseLineDialog } from './close-line-dialog';
import { CloseOrderDialog } from './close-order-dialog';
import { DuplicateOrderDialog } from './duplicate-order-dialog';
import { EditOrderDialog } from './edit-order-dialog';
import { EditOrderLineDialog } from './edit-order-line-dialog';
import { OrderDocuments } from './order-documents';
import { OrderLinesSection } from './order-lines-section';
import { OrderReceipts } from './order-receipts';
import { OrderStatusActions } from './order-status-actions';
import { OrderSummary } from './order-summary';
import { PickingNote, PrintedPickList } from './pick-list';
import { showsPrices } from './prices';
import { ProFormaDialog } from './pro-forma-dialog';
import { ReceiveLineDialog } from './receive-line-dialog';
import { ReturnOrderDialog } from './return-order-dialog';
import { ReturnsList } from './returns-list';
import { placesAbove, placesOffered, startingPlace } from './ship-from';
import { ShipOrderDialog } from './ship-order-dialog';
import { ShipmentsList } from './shipments-list';
import {
  fulfillmentChipLabel,
  orderStatusLabel,
  transitionLabel,
} from './status';
import type { Arrived } from './use-arrived-shipment';
import { usePrintPickList } from './use-print-pick-list';

/**
 * The order's sections, in the order they happen (ADR-055). Receipts are
 * a purchase's, for whoever sees the order (ADR-093, R25; 102a), and its
 * returns to the supplier (ADR-098, R8); shipments, returns and documents
 * are a sale's; History
 * needs audit.view. The page passes the ones this order and member have.
 */
type OrderTab =
  'items' | 'receipts' | 'shipments' | 'returns' | 'documents' | 'history';

/**
 * The line that offers Close on a reported sale shipped whole: nothing was
 * sent, so sold there (review 18; words ㉚), by the record's kind.
 */
const CLOSE_SOLD_THERE = defineMessages<LentRecordKind>({
  consignment: {
    id: 'orders.fulfillment.closeSoldAtStore',
    defaultMessage: 'Everything was sold at the store. Close the order?',
  },
  loan: {
    id: 'orders.fulfillment.closeSoldByHolder',
    defaultMessage: 'Everything was sold by the holder. Close the order?',
  },
});

/**
 * Where Ship would be, on a confirmed sale with something to ship, for a
 * role that may not ship: one quiet line saying so, and whom to ask
 * (ADR-097's states; the design language's "A main action the role
 * cannot use").
 */
const NO_SHIP = defineMessages({
  ask: {
    id: 'orders.ship.ask',
    defaultMessage:
      'Your role does not include shipping. To do more, ask {names}.',
  },
  none: {
    id: 'orders.ship.none',
    defaultMessage: 'Your role does not include shipping.',
  },
});

export function OrderDetailPage() {
  const intl = useIntl();
  const { id } = useParams<{ id: string }>();
  const can = useCan();
  const navigate = useNavigate();

  const [order, setOrder] = useState<OrderDetail | null>(null);
  // Remembered as recently opened, once loaded (ADR-058).
  useRecordOpened('order', id, order !== null);
  const [error, setError] = useState<string | null>(null);
  // The load's error itself, to tell a missing order from a refused one.
  const [failure, setFailure] = useState<unknown>(null);
  // Why an item just added has no price, when its list could not give one
  // (ADR-049). Dismissed by the person, or replaced by the next notice.
  const [priceNotice, setPriceNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [receiving, setReceiving] = useState<OrderLine | null>(null);
  const [working, setWorking] = useState(false);
  const [closing, setClosing] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [makingProForma, setMakingProForma] = useState(false);
  const [addingLine, setAddingLine] = useState(false);
  const [editingLine, setEditingLine] = useState<OrderLine | null>(null);
  const [closingLine, setClosingLine] = useState<OrderLine | null>(null);
  const [shipping, setShipping] = useState(false);

  const [returning, setReturning] = useState(false);
  /** Return to supplier…, a purchase's (ADR-098). */
  const [returningToSupplier, setReturningToSupplier] = useState(false);
  /** The order's title, focused once Close order closes it (103a). */
  const title = useRef<HTMLHeadingElement>(null);

  /** Bumped after a shipment so the list below refetches alongside the order. */
  const [shipments, setShipments] = useState(0);
  /**
   * The shipment just made, which the Shipments tab says and focuses once
   * it has read it (ADR-097's interaction table).
   */
  const [arrived, setArrived] = useState<Arrived | null>(null);

  /** The same, for returns. */
  const [returns, setReturns] = useState(0);

  /**
   * What each line holds and lacks, for a confirmed sale (ADR-045). Keyed by
   * line. Refetched whenever the order reloads, since shipping, closing short
   * or a change to another order all move it.
   */
  const [holds, setHolds] = useState<Record<string, LineHold>>({});

  const [authorizing, setAuthorizing] = useState(false);

  /**
   * Every tab this member could see, before the order has loaded: a hook
   * must run before any early return. Which of them this order has is
   * settled once it arrives, below.
   */
  const canHistory = can('audit.view');
  const possibleTabs: OrderTab[] = [
    'items',
    'receipts',
    'shipments',
    'returns',
    'documents',
    ...(canHistory ? (['history'] as const) : []),
  ];
  const [tab, setTab] = useTab<OrderTab>(possibleTabs);

  const canUpdate = can('orders.update');
  const canReceive = can('orders.receive');
  const canShip = can('orders.ship');
  const canCreate = can('orders.create');
  const canViewInvoices = can('invoices.view');
  const canInvoice = can('invoices.create');
  const canAuthorize = can('return_authorizations.create');
  // Asked for only by whoever may read them (ADR-080): Sales and Finance
  // may not, and Deliver to and Send back to then say so.
  const canSeeLocations = can('locations.view');
  // Apart from the order, so a reader who may not see locations still
  // opens it, and by the one read of places, which leaves out those that
  // stand for whoever holds goods lent (ADR-099, R1). Silent: a failure
  // here is one the order's own read shows.
  const { locations } = useLocations(canSeeLocations);
  const loading = order === null && error === null;
  const showSkeleton = useDelayedFlag(loading);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setOrder(await api<OrderDetail>(`/orders/${id}`));
      setError(null);
      setFailure(null);
    } catch (caught) {
      setError(messageFor(caught));
      setFailure(caught);
    }
  }, [id]);

  useEffect(() => {
    let ignore = false;

    void api<OrderDetail>(`/orders/${id}`)
      .then((detail) => {
        if (!ignore) setOrder(detail);
      })
      .catch((caught: unknown) => {
        if (ignore) return;
        setError(messageFor(caught));
        setFailure(caught);
      });

    return () => {
      ignore = true;
    };
  }, [id]);

  // A sale's pick list (ADR-097, R6): made, its PDF opened, and the page
  // read again for its line; focus back on Pick list once it is made,
  // when the button can take it again.
  const refocusPickList = useRef(false);
  const pickList = usePrintPickList(id ?? '', () => load());

  useEffect(() => {
    if (!order || order.direction !== 'sale' || order.status !== 'confirmed') {
      return;
    }

    let ignore = false;

    void api<LineHold[]>(`/orders/${order.id}/holds`)
      .then((rows) => {
        if (!ignore) {
          setHolds(Object.fromEntries(rows.map((row) => [row.lineId, row])));
        }
      })
      // Silent: without holds the page reads as it did before them.
      .catch(() => undefined);

    return () => {
      ignore = true;
    };
  }, [order]);

  async function moveTo(status: OrderStatus): Promise<boolean> {
    setWorking(true);
    try {
      await api(`/orders/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await load();
      return true;
    } catch (caught: unknown) {
      // At the page, not in a dialog: these come from buttons with no form
      // behind them, and the refusal is about the document rather than a
      // field somebody typed.
      setError(messageFor(caught));
      return false;
    } finally {
      setWorking(false);
    }
  }

  /**
   * Close order at All received, at once (#605), then focus on the
   * order's title, where the page begins, since the button that had it
   * is gone (103a).
   */
  async function closeNow() {
    if (await moveTo('fulfilled')) title.current?.focus();
  }

  /**
   * A line action with no form behind it — remove and reopen. Both are a
   * single request and a reload, so a dialog would only add a click.
   */
  async function lineAction(path: string, method: string) {
    setWorking(true);
    setError(null);

    try {
      await api(path, { method });
      await load();
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setWorking(false);
    }
  }

  if (loading) {
    return showSkeleton ? (
      <Stack spacing={2}>
        <Skeleton height={48} />
        <Skeleton height={220} />
      </Stack>
    ) : null;
  }

  if (error && !order) {
    return (
      <LoadFailure
        failure={failure}
        message={error}
        missingTitle={intl.formatMessage({
          id: 'status.missing.order',
          defaultMessage: 'This order doesn’t exist',
        })}
        list={{
          to: '/orders',
          label: intl.formatMessage({
            id: 'layout.nav.orders',
            defaultMessage: 'Orders',
          }),
        }}
        onRetry={() => void load()}
      />
    );
  }
  if (!order) return null;

  // Stock sits only at leaves (ADR-024), so a receipt has nowhere else to go.
  const leaves = leavesOf(locations);

  /**
   * Inbound is per line — a supplier's delivery is checked in line by line.
   * Outbound is a document: one Ship for the whole order, because what
   * leaves together is one box, one packing slip, one tracking number
   * (ADR-041).
   */
  const receivable =
    canReceive &&
    order.direction === 'purchase' &&
    order.status === 'confirmed';

  const shippable =
    canShip &&
    order.direction === 'sale' &&
    order.status === 'confirmed' &&
    order.lines.some((line) => !line.isComplete);

  /**
   * Confirmed or closed, with something shipped or received on it: the
   * moment a return, an authorization or a return to its supplier begins.
   * By isZero, never the quantity's text compared (ADR-025).
   */
  const somethingMoved =
    (order.status === 'confirmed' || order.status === 'fulfilled') &&
    order.lines.some((line) => !isZero(line.quantityFulfilled));

  /**
   * Returns come back to the dock, so they sit under orders.receive, and are
   * possible once anything has shipped — most often after the order is done
   * (ADR-043).
   */
  const returnable = canReceive && order.direction === 'sale' && somethingMoved;

  /**
   * An RMA is customer service's, not the dock's (ADR-047), so it has its
   * own permission, but the same moment as a return: once anything shipped.
   */
  const authorizable =
    canAuthorize && order.direction === 'sale' && somethingMoved;

  /**
   * Return to supplier…, under More (ADR-098, R1): a confirmed or closed
   * purchase with something received, for whoever raises purchases.
   */
  const supplierReturnable =
    canUpdate && order.direction === 'purchase' && somethingMoved;

  /** Lines are editable on a draft, and amendable while confirmed (ADR-033). */
  const isDraft = order.status === 'draft';
  const amendable = canUpdate && (isDraft || order.status === 'confirmed');

  const sale = order.direction === 'sale';
  const hasDocuments = sale && !!order.documents && canViewInvoices;
  const tabs: OrderTab[] = [
    'items',
    ...(!sale ? (['receipts', 'returns'] as const) : []),
    ...(sale ? (['shipments', 'returns'] as const) : []),
    ...(hasDocuments ? (['documents'] as const) : []),
    ...(canHistory ? (['history'] as const) : []),
  ];
  // A tab this order lacks (a purchase's ?tab=shipments) opens Items.
  const open: OrderTab = tabs.includes(tab) ? tab : 'items';

  /**
   * Nothing still due and the order still confirmed (#605): closing it
   * stays a person's decision (ADR-027), offered as the page's main act
   * once nothing is due, every line closed short with nothing in too,
   * which reads Not received (113a). Nothing is outstanding, so it closes
   * at once, with no question about what is still to come.
   */
  const closeOffered =
    canUpdate && order.status === 'confirmed' && order.fullyFulfilled;
  /** A line closed short: nothing more is expected, not everything came. */
  const closedShort = order.lines.some((line) => line.isClosedShort);

  /**
   * Pick list beside Ship, for whoever may ship, who sees the places it
   * names (ADR-097, R6; S13a): printed from where Ship from would start,
   * the latest print's place while it holds some of the order, else the
   * place that ships the most.
   */
  const printable = shippable && canSeeLocations;
  const latest = order.pickList ?? null;

  function printPickList() {
    refocusPickList.current = true;
    void pickList.print(async () => {
      const { places } = await api<ShipFromPlaces>(
        `/orders/${order!.id}/shipments/places`,
      );
      const printedFrom = latest?.locationId ?? null;
      return (
        startingPlace(
          placesOffered(places, placesAbove(locations), printedFrom),
          printedFrom,
        )?.locationId ?? null
      );
    });
  }

  /**
   * The page's main act (ADR-055): Ship, when anything can, with Pick list
   * beside it, or Close order, once everything is in.
   */
  const primary = shippable ? (
    <Stack spacing={1}>
      {/* Side by side, or one above the other where both do not fit. */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${rem(128)}), 1fr))`,
          gap: 1,
        }}
      >
        {printable && (
          <Button
            ref={(button) => {
              // Quiet while the list is made, which takes its focus;
              // back on it once it can take it again.
              if (button && !button.disabled && refocusPickList.current) {
                refocusPickList.current = false;
                button.focus();
              }
            }}
            variant="outlined"
            fullWidth
            disabled={working || pickList.printing}
            onClick={printPickList}
          >
            {pickList.printing
              ? intl.formatMessage({
                  id: 'orders.pickList.making',
                  defaultMessage: 'Making the list…',
                })
              : intl.formatMessage({
                  id: 'orders.pickList.action',
                  defaultMessage: 'Pick list',
                })}
          </Button>
        )}
        <Button
          fullWidth
          disabled={working}
          onClick={openDialog(() => setShipping(true))}
        >
          {intl.formatMessage({
            id: 'orders.lines.ship',
            defaultMessage: 'Ship',
          })}
        </Button>
      </Box>
      {pickList.error && <Alert severity="error">{pickList.error}</Alert>}
      {printable && latest && (
        <PrintedPickList orderId={order.id} pickList={latest} />
      )}
    </Stack>
  ) : closeOffered ? (
    <Stack spacing={1}>
      <Typography id="order-close-line" variant="body2">
        {closedShort
          ? intl.formatMessage({
              id: 'orders.fulfillment.closeShort',
              defaultMessage: 'Nothing more is expected. Close the order?',
            })
          : order.reportedFrom
            ? // Nothing was sent: sold there (review 18; words ㉚).
              intl.formatMessage(CLOSE_SOLD_THERE[order.reportedFrom.kind])
            : intl.formatMessage(
                {
                  id: 'orders.fulfillment.close',
                  defaultMessage:
                    '{direction, select, sale {Everything has shipped. Close the order?} other {Everything has arrived. Close the order?}}',
                },
                { direction: order.direction },
              )}
      </Typography>
      <Button
        fullWidth
        disabled={working}
        aria-describedby="order-close-line"
        onClick={() => void closeNow()}
      >
        {transitionLabel('fulfilled')}
      </Button>
    </Stack>
  ) : !canShip &&
    order.direction === 'sale' &&
    order.status === 'confirmed' &&
    order.lines.some((line) => !line.isComplete) ? (
    <WhomToAskRead {...NO_SHIP} />
  ) : undefined;

  /**
   * The order's own actions, under Ship in its summary: Edit and Duplicate,
   * then the status moves (Close order, Cancel order), as the reviewed
   * mockup had them, the one that ends the order last.
   */
  const actions = (
    <>
      {/* Two equal halves, or one full width. A grid rather than a row of
          full-width buttons, which overflowed the panel. */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(0, 1fr))',
          gap: 1,
        }}
      >
        {canUpdate && (
          <Button
            variant="outlined"
            fullWidth
            disabled={working}
            onClick={openDialog(() => setEditing(true))}
          >
            {intl.formatMessage({
              id: 'common.edit',
              defaultMessage: 'Edit',
            })}
          </Button>
        )}
        {canCreate && (
          <Button
            variant="outlined"
            fullWidth
            disabled={working}
            onClick={openDialog(() => setDuplicating(true))}
          >
            {intl.formatMessage({
              id: 'orders.duplicate.action',
              defaultMessage: 'Duplicate',
            })}
          </Button>
        )}
      </Box>
      {/* The order's own document (ADR-071): a purchase order to send the
          supplier, or a sale's pro forma. A sample has no prices and a
          cancelled sale nothing to value, so neither is offered one; nor is
          a reader the order's prices were not sent to (ADR-080). */}
      {!showsPrices(order) ? null : order.direction === 'purchase' ? (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(0, 1fr))',
            gap: 1,
          }}
        >
          <PdfActions path={`/orders/${order.id}/pdf`} />
        </Box>
      ) : (
        !order.isSample &&
        order.status !== 'cancelled' && (
          <Button
            variant="outlined"
            fullWidth
            onClick={openDialog(() => setMakingProForma(true))}
          >
            {intl.formatMessage({
              id: 'orders.proForma.action',
              defaultMessage: 'Pro forma invoice',
            })}
          </Button>
        )
      )}
      {supplierReturnable && (
        <MoreMenu
          fullWidth
          actions={[
            {
              label: intl.formatMessage({
                id: 'supplierReturns.returnToSupplier',
                defaultMessage: 'Return to supplier…',
              }),
              onSelect: () => setReturningToSupplier(true),
            },
          ]}
        />
      )}
      {canUpdate && (
        <OrderStatusActions
          order={order}
          working={working}
          quiet={!!primary}
          withoutClose={closeOffered}
          stacked
          onMove={async (next) => {
            await moveTo(next);
          }}
          onCloseOrder={() => setClosing(true)}
        />
      )}
    </>
  );

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[
          {
            label: intl.formatMessage({
              id: 'layout.nav.orders',
              defaultMessage: 'Orders',
            }),
            to: '/orders',
          },
        ]}
        // Ours, which every order has and people quote (ADR-071).
        title={order.number}
        headingRef={title}
        status={[
          // What the order is, by name, rather than relying on CSS
          // capitalisation of the stored status; its tone from the one
          // table (ADR-055).
          {
            label: orderStatusLabel(order.status, order.direction),
            color: COLOR_OF_TONE[STATUS_TONES.order[order.status]],
          },
          // And, while confirmed, how much has come or gone (#605).
          ...(order.fulfillment
            ? [
                {
                  label: fulfillmentChipLabel(
                    order.fulfillment,
                    order.direction,
                    order.reportedFrom?.kind ?? null,
                  ),
                  color:
                    COLOR_OF_TONE[
                      STATUS_TONES.orderFulfillment[order.fulfillment]
                    ],
                },
              ]
            : []),
        ]}
        subtitle={
          <>
            {[
              order.direction === 'purchase'
                ? intl.formatMessage({
                    id: 'orders.direction.buying',
                    defaultMessage: 'Buying',
                  })
                : intl.formatMessage({
                    id: 'orders.direction.selling',
                    defaultMessage: 'Selling',
                  }),
              order.isSample &&
                intl.formatMessage({
                  id: 'orders.subtitle.sample',
                  defaultMessage: 'sample',
                }),
              order.expectedAt &&
                intl.formatMessage(
                  {
                    id: 'orders.subtitle.expected',
                    defaultMessage: 'expected {day}',
                  },
                  { day: formatDay(order.expectedAt) },
                ),
            ]
              .filter(Boolean)
              .join(SEPARATOR)}
            {/* The partner, linked: the one name on the page that leads to
                its other orders, and text for whoever may not open it
                (ADR-080). Then their reference, when they gave one. */}
            {SEPARATOR}
            {can('partners.view') ? (
              <Link component={RouterLink} to={`/partners/${order.partnerId}`}>
                {order.partnerName}
              </Link>
            ) : (
              order.partnerName
            )}
            {order.reference && (
              <>
                {SEPARATOR}
                {intl.formatMessage(
                  {
                    id: 'orders.subtitle.reference',
                    defaultMessage: 'their reference {reference}',
                  },
                  { reference: <Reference>{order.reference}</Reference> },
                )}
              </>
            )}
            {order.duplicatedFromId && (
              <>
                {SEPARATOR}
                <Link
                  component={RouterLink}
                  to={`/orders/${order.duplicatedFromId}`}
                  color="inherit"
                >
                  {intl.formatMessage({
                    id: 'orders.subtitle.duplicatedFrom',
                    defaultMessage: 'duplicated from a previous order',
                  })}
                </Link>
              </>
            )}
            {/* A sale a store's report made names its consignment record,
                a link back to it (ADR-099, amended, R9, R11); a sale a
                loan's partner bought, its lent record (CQ6a). */}
            {order.reportedFrom && (
              <>
                {SEPARATOR}
                {intl.formatMessage(
                  {
                    id: 'orders.subtitle.reportedFrom',
                    defaultMessage:
                      'reported sold from {kind, select, loan {lent record} other {consignment record}} {number}',
                  },
                  {
                    kind: order.reportedFrom.kind,
                    number: (
                      <Link
                        component={RouterLink}
                        to={`/lent-records/${order.reportedFrom.lentRecordId}`}
                        state={OFFER_BACK}
                        underline="always"
                      >
                        <Reference>{order.reportedFrom.number}</Reference>
                      </Link>
                    ),
                  },
                )}
              </>
            )}
          </>
        }
      />

      {error && <Alert severity="error">{error}</Alert>}

      {priceNotice && (
        <Alert severity="info" onClose={() => setPriceNotice(null)}>
          {priceNotice}
        </Alert>
      )}

      {order.note && (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
            {order.note}
          </Typography>
        </Paper>
      )}

      {/* For whoever picks it, never on a customer's document (ADR-097,
          R7). */}
      {order.direction === 'sale' && order.pickingNote && (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <PickingNote note={order.pickingNote} />
        </Paper>
      )}

      <DetailLayout<OrderTab>
        label={intl.formatMessage({
          id: 'orders.sections',
          defaultMessage: 'Order sections',
        })}
        summaryLabel={intl.formatMessage({
          id: 'orders.summary.label',
          defaultMessage: 'Summary',
        })}
        current={open}
        onChange={setTab}
        summary={
          <OrderSummary
            order={order}
            primary={primary}
            actions={actions}
            onShowReturns={() => setTab('returns')}
            onShowDocuments={
              hasDocuments ? () => setTab('documents') : undefined
            }
          />
        }
        tabs={[
          {
            id: 'items',
            label: intl.formatMessage({
              id: 'orders.items',
              defaultMessage: 'Items',
            }),
            content: (
              <Box sx={{ p: 2 }}>
                <OrderLinesSection
                  order={order}
                  holds={holds}
                  working={working}
                  canUpdate={canUpdate}
                  receivable={receivable}
                  amendable={amendable}
                  returnable={returnable}
                  authorizable={authorizable}
                  onAddLine={() => setAddingLine(true)}
                  onAuthorize={() => setAuthorizing(true)}
                  onTakeReturn={() => setReturning(true)}
                  onReceive={setReceiving}
                  onEditLine={setEditingLine}
                  onCloseLine={setClosingLine}
                  onLineAction={lineAction}
                />
              </Box>
            ),
          },
          ...(!sale
            ? [
                {
                  id: 'receipts' as const,
                  label: intl.formatMessage({
                    id: 'orders.receipts.title',
                    defaultMessage: 'Receipts',
                  }),
                  // Mounted only while open, so it reads what was received
                  // since.
                  content: (
                    <Box sx={{ p: 2 }}>
                      <OrderReceipts orderId={order.id} number={order.number} />
                    </Box>
                  ),
                },
                // Its returns to the supplier (ADR-098, R8), counted by
                // the server; mounted only while open.
                {
                  id: 'returns' as const,
                  label: intl.formatMessage({
                    id: 'layout.nav.returns',
                    defaultMessage: 'Returns',
                  }),
                  count: order.counts.returns || undefined,
                  content: (
                    <Box sx={{ p: 2 }}>
                      <PurchaseReturns
                        orderId={order.id}
                        received={order.lines.some(
                          (line) => !isZero(line.quantityFulfilled),
                        )}
                        canUpdate={canUpdate}
                        onReturnToSupplier={
                          supplierReturnable
                            ? () => setReturningToSupplier(true)
                            : undefined
                        }
                      />
                    </Box>
                  ),
                },
              ]
            : []),
          ...(sale
            ? [
                {
                  id: 'shipments' as const,
                  label: intl.formatMessage({
                    id: 'orders.shipments.title',
                    defaultMessage: 'Shipments',
                  }),
                  // None reads better as no number than as a 0.
                  count: order.counts.shipments || undefined,
                  content: (
                    <Stack spacing={2} sx={{ p: 2 }}>
                      <ShipmentsList
                        orderId={order.id}
                        refreshKey={shipments}
                        arrived={arrived}
                        onArrived={() => setArrived(null)}
                        // Closed too: voiding a shipment that never left
                        // reopens the order.
                        canVoid={
                          canShip &&
                          (order.status === 'confirmed' ||
                            order.status === 'fulfilled')
                        }
                        // A shipment's carrier and tracking number, at any
                        // status: the server refuses only a voided one.
                        canEditDetails={canShip}
                        orderClosed={order.status === 'fulfilled'}
                        reportedFrom={order.reportedFrom}
                        storeName={order.partnerName}
                        canViewInvoices={canViewInvoices}
                        canInvoice={canInvoice && !order.isSample}
                        onVoided={async () => {
                          // The order changed too: fulfilled quantities,
                          // outstanding and holds.
                          await load();
                          setShipments((count) => count + 1);
                        }}
                      />
                      {/* Its shipments, voids and returns on Movements
                          (ADR-093, R25). */}
                      <AllMovementsOf
                        of={{ orderId: order.id }}
                        number={order.number}
                      />
                    </Stack>
                  ),
                },
                {
                  id: 'returns' as const,
                  label: intl.formatMessage({
                    id: 'layout.nav.returns',
                    defaultMessage: 'Returns',
                  }),
                  count: order.counts.returns || undefined,
                  content: (
                    <Box sx={{ p: 2 }}>
                      <ReturnsList
                        orderId={order.id}
                        refreshKey={returns}
                        onAuthorize={
                          authorizable ? () => setAuthorizing(true) : undefined
                        }
                        onTakeReturn={
                          returnable ? () => setReturning(true) : undefined
                        }
                      />
                    </Box>
                  ),
                },
              ]
            : []),
          ...(hasDocuments
            ? [
                {
                  id: 'documents' as const,
                  label: intl.formatMessage({
                    id: 'orders.tab.documents',
                    defaultMessage: 'Invoices and credits',
                  }),
                  count: order.counts.documents || undefined,
                  content: (
                    <Box sx={{ p: 2 }}>
                      <OrderDocuments order={order} />
                    </Box>
                  ),
                },
              ]
            : []),
          ...(canHistory
            ? [
                {
                  id: 'history' as const,
                  label: intl.formatMessage({
                    id: 'inventory.actions.history',
                    defaultMessage: 'History',
                  }),
                  // Mounted only while open, so it fetches fresh each time.
                  content: <HistoryEntries resourceId={order.id} />,
                },
              ]
            : []),
        ]}
      />

      {/* Keyed on the line, so the form is seeded at mount and never needs an
          effect to resync. */}
      <EditOrderDialog
        key={`${order.id}-${order.reference ?? ''}-${order.expectedAt ?? ''}-${order.deliverTo?.id ?? ''}`}
        open={editing}
        order={order}
        locations={locations}
        canSeeLocations={canSeeLocations}
        onClose={() => setEditing(false)}
        onSaved={load}
      />

      <ReceiveLineDialog
        key={receiving?.id ?? 'closed'}
        orderId={order.id}
        orderNumber={order.number}
        line={receiving}
        locations={leaves}
        tree={locations}
        canSeeLots={can('stock.view')}
        canStartTracking={can('products.update') && can('stock.adjust')}
        onClose={() => setReceiving(null)}
        onReceived={load}
      />

      <CloseOrderDialog
        open={closing}
        direction={order.direction}
        onClose={() => setClosing(false)}
        onConfirm={() => {
          setClosing(false);
          void moveTo('fulfilled');
        }}
      />

      <ProFormaDialog
        key={makingProForma ? `pro-forma-${order.id}` : 'pro-forma-closed'}
        open={makingProForma}
        order={order}
        canSeeTaxCodes={can('tax_codes.view')}
        onClose={() => setMakingProForma(false)}
      />

      <DuplicateOrderDialog
        open={duplicating}
        order={order}
        onClose={() => setDuplicating(false)}
        onDuplicated={(newOrderId) => navigate(`/orders/${newOrderId}`)}
      />

      <AddOrderLineDialog
        open={addingLine}
        order={order}
        onClose={() => setAddingLine(false)}
        onAdded={async (notice) => {
          setPriceNotice(notice);
          await load();
        }}
      />

      <EditOrderLineDialog
        key={editingLine?.id ?? 'no-line'}
        open={editingLine !== null}
        orderId={order.id}
        orderDirection={order.direction}
        orderStatus={order.status}
        line={editingLine}
        defaultCurrency={
          order.lines.find((row) => row.currency)?.currency ?? ''
        }
        onClose={() => setEditingLine(null)}
        onSaved={load}
      />

      <ShipOrderDialog
        key={shipping ? `ship-${order.id}` : 'ship-closed'}
        open={shipping}
        order={order}
        // The whole tree: which place is inside which (ADR-097, S14).
        locations={locations}
        onClose={() => setShipping(false)}
        // Printed from Ship: the page's line says it too.
        onPrinted={load}
        onShipped={async (shipmentId, counts) => {
          await load();
          // Lands on the Shipments tab, which says what left and focuses
          // the new shipment.
          setArrived({ id: shipmentId, counts });
          setTab('shipments');
          setShipments((count) => count + 1);
        }}
      />

      {/* Every location, unavailable ones included: returned stock usually
          belongs in exactly such a bin until someone has checked it. */}
      <ReturnOrderDialog
        key={returning ? `return-${order.id}` : 'return-closed'}
        open={returning}
        orderId={order.id}
        locations={leaves}
        returnToStore={order.returnToStore}
        canSeeRmas={can('return_authorizations.view')}
        onClose={() => setReturning(false)}
        onReturned={async () => {
          await load();
          setReturns((count) => count + 1);
        }}
      />

      <ReturnToSupplierDialog
        key={
          returningToSupplier
            ? `supplier-return-${order.id}`
            : 'supplier-closed'
        }
        open={returningToSupplier}
        orderId={order.id}
        backTo={`/orders/${order.id}?tab=returns`}
        canSeePrices={can('orders.view_prices')}
        onClose={() => setReturningToSupplier(false)}
      />

      <RaiseRmaDialog
        key={authorizing ? `rma-${order.id}` : 'rma-closed'}
        open={authorizing}
        orderId={order.id}
        isSample={order.isSample}
        lines={order.lines}
        locations={locations}
        canSeeLocations={canSeeLocations}
        canViewInvoices={canViewInvoices}
        onClose={() => setAuthorizing(false)}
      />

      <CloseLineDialog
        open={closingLine !== null}
        orderId={order.id}
        line={closingLine}
        onClose={() => setClosingLine(null)}
        onClosed={load}
      />
    </Stack>
  );
}
