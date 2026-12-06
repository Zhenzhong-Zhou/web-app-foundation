import {
  Alert,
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
import { Fragment, type ReactNode, useRef, useState } from 'react';
import { defineMessages, useIntl } from 'react-intl';
import { Link as RouterLink, useLocation, useParams } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type {
  StockCodePlaces,
  StockPile,
  SupplierReturnCredit,
  SupplierReturnDetail,
  SupplierReturnEnvelope,
  SupplierReturnLine,
  SupplierReturnPickablePlace,
} from '../api/types.gen';
import { HistoryButton } from '../audit/history-button';
import { useCan } from '../auth/permissions';
import { FormError } from '../components/form-error';
import { LabelledValue } from '../components/labelled-value';
import { LotLink } from '../components/lot-link';
import { MoreMenu } from '../components/more-menu';
import { PageHeader } from '../components/page-header';
import { PdfActions } from '../components/pdf-actions';
import { Reference } from '../components/reference';
import { LoadFailure } from '../errors/load-failure';
import { MoveStockDialog } from '../inventory/move-stock-dialog';
import { placeName } from '../inventory/stock-places';
import { api, withQuery } from '../lib/api';
import { isZero, toScaled } from '../lib/decimal';
import {
  displayQuantity,
  formatDate,
  formatDay,
  formatMoney,
  formatQuantity,
  NO_VALUE,
  SEPARATOR,
} from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { useRecordOpened } from '../lib/recent';
import { organizationDayOf } from '../lib/time-zone';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useFocusWhen } from '../lib/use-focus-when';
import { useLocations } from '../lib/use-locations';
import { useResource } from '../lib/use-resource';
import { useSubmit } from '../lib/use-submit';
import { leavesOf } from '../locations/tree';
import { EditSupplierReturnDialog } from './edit-supplier-return-dialog';
import { moneyList } from './raise-body';
import { ItemNameCode } from './raise-parts';
import { RemoveAnswerDialog } from './remove-answer-dialog';
import { NotExpectedLine, StillExpectedLine } from './replacement-lines';
import { ShipBackDetailsDialog } from './ship-back-details-dialog';
import { ShipBackDialog } from './ship-back-dialog';
import { SupplierAnswerDialog } from './supplier-answer-dialog';
import { SupplierNumberDialog } from './supplier-number-dialog';
import { UndoShipBackDialog } from './undo-ship-back-dialog';
import {
  answerLabel,
  creditKindLabel,
  NO_UPDATE,
  reasonLabel,
  supplierReturnStatus,
} from './words';

/** The same where Ship back… would be (the seventh board's Not allowed). */
const NO_SHIP = defineMessages({
  ask: {
    id: 'supplierReturns.noShip.ask',
    defaultMessage:
      'Your role does not include shipping goods back to a supplier. To do more, ask {names}.',
  },
  none: {
    id: 'supplierReturns.noShip.none',
    defaultMessage:
      'Your role does not include shipping goods back to a supplier.',
  },
});

/**
 * The same where Record the supplier's answer… would be, on a return
 * waiting for its supplier (the seventh board's Not allowed).
 */
const NO_ANSWER = defineMessages({
  ask: {
    id: 'supplierReturns.noAnswer.ask',
    defaultMessage:
      'Your role does not include recording the supplier’s answer. To do more, ask {names}.',
  },
  none: {
    id: 'supplierReturns.noAnswer.none',
    defaultMessage:
      'Your role does not include recording the supplier’s answer.',
  },
});

/** Neither: one line for both. */
const NO_CHANGE_OR_SHIP = defineMessages({
  ask: {
    id: 'supplierReturns.noChangeOrShip.ask',
    defaultMessage:
      'Your role does not include changing supplier returns or shipping them back. To do more, ask {names}.',
  },
  none: {
    id: 'supplierReturns.noChangeOrShip.none',
    defaultMessage:
      'Your role does not include changing supplier returns or shipping them back.',
  },
});

/** Which verb a quantity takes, "1 sits", "4 sit": one read as text. */
function countOf(quantity: string): 'one' | 'other' {
  return toScaled(quantity) === 10_000n ? 'one' : 'other';
}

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
  const [editFocus, setEditFocus] = useState<'quantity' | 'supplierNumber'>(
    'quantity',
  );
  // Ship back's, where Edit was opened over it: its shelves read again.
  const [afterEdit, setAfterEdit] = useState<(() => void) | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [shipping, setShipping] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);
  const [editingNumber, setEditingNumber] = useState(false);
  // Inventory's own Move, for goods still at a place marked available
  // (11a): the pile as Stock reads it, and how much of it to move.
  const [moving, setMoving] = useState<{
    row: StockPile;
    filled: string;
  } | null>(null);
  // The places, read once a Move… is first pressed, for Move's To.
  const [movedOnce, setMovedOnce] = useState(false);
  const { locations, answered: placesAnswered } = useLocations(movedOnce);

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
  const sent = supplierReturn.status === 'sent';
  const closed = supplierReturn.status === 'closed';
  const canUpdate = can('orders.update');
  const canShip = can('orders.ship');
  // Move…, Inventory's own: moving stock, reading its piles and places.
  const canMove =
    can('stock.move') && can('stock.view') && can('locations.view');
  const status = supplierReturnStatus(supplierReturn.status);
  const seesPrices = supplierReturn.creditExpected !== undefined;

  /** Edit, from the page or over Ship back, at the field it names. */
  function edit(focusOn: 'quantity' | 'supplierNumber', edited?: () => void) {
    setAfterEdit(() => edited ?? null);
    setEditFocus(focusOn);
    setEditing(true);
  }

  /**
   * Move… (11a): the pile read as Stock reads it, then Inventory's Move,
   * its quantity filled; focus back on Move… as it closes.
   */
  async function startMoving(
    button: HTMLElement,
    line: SupplierReturnLine,
    place: SupplierReturnPickablePlace,
  ) {
    setMovedOnce(true);
    const { places } = await api<StockCodePlaces>(
      withQuery(`/stock/by-code/${line.variantId}/places`, {
        locationId: place.locationId,
      }),
    );
    const row = places
      .flatMap((each) => each.lots)
      .find(
        (pile) =>
          pile.locationId === place.locationId && pile.lotId === place.lotId,
      );
    // Moved meanwhile: the line read again says where they are now.
    if (!row) {
      await reload();
      return;
    }
    openDialog(() =>
      setMoving({
        row,
        filled: formatQuantity(place.quantity),
      }),
    )({ currentTarget: button });
  }

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[
          {
            label: intl.formatMessage({
              id: 'layout.nav.returns',
              defaultMessage: 'Returns',
            }),
            // Its own tab, To suppliers (ADR-098, R8).
            to: '/return-authorizations?tab=suppliers',
          },
        ]}
        title={supplierReturn.number}
        headingRef={title}
        status={{
          label:
            supplierReturn.daysWaiting !== null
              ? `${status.label}${SEPARATOR}${intl.formatMessage(
                  {
                    id: 'supplierReturns.daysWaiting',
                    defaultMessage:
                      '{days, plural, =0 {since today} one {# day} other {# days}}',
                  },
                  // The server's count, in the organization's days
                  // (ADR-072), as the list's.
                  { days: supplierReturn.daysWaiting },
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
                onClick={openDialog(() => edit('quantity'))}
              >
                {intl.formatMessage({
                  id: 'common.edit',
                  defaultMessage: 'Edit',
                })}
              </Button>
            )}
            {/* The goods leave (R3), whoever packs boxes. */}
            {open && canShip && (
              <Button onClick={openDialog(() => setShipping(true))}>
                {intl.formatMessage({
                  id: 'supplierReturns.shipBack.open',
                  defaultMessage: 'Ship back…',
                })}
              </Button>
            )}
            {/* Recorded by mistake, under More (the first board): a ship
                back (R4) while it waits, an answer (R5) once closed. */}
            <MoreMenu
              actions={[
                ...(sent && canShip
                  ? [
                      {
                        label: intl.formatMessage({
                          id: 'supplierReturns.undo.action',
                          defaultMessage: 'Undo ship back',
                        }),
                        onSelect: () => setUndoing(true),
                      },
                    ]
                  : []),
                ...(closed && canUpdate
                  ? [
                      {
                        label: intl.formatMessage({
                          id: 'supplierReturns.removeAnswer.action',
                          defaultMessage: 'Remove the answer',
                        }),
                        onSelect: () => setRemoving(true),
                      },
                    ]
                  : []),
              ]}
            />
            {/* What the supplier agreed (R5), whoever raises purchases. */}
            {sent && canUpdate && (
              <Button onClick={openDialog(() => setAnswering(true))}>
                {intl.formatMessage({
                  id: 'supplierReturns.answer.open',
                  defaultMessage: 'Record the supplier’s answer…',
                })}
              </Button>
            )}
          </>
        }
      />

      {open && !canUpdate && !canShip && (
        <WhomToAskRead {...NO_CHANGE_OR_SHIP} />
      )}
      {open && !canUpdate && canShip && <WhomToAskRead {...NO_UPDATE} />}
      {open && canUpdate && !canShip && <WhomToAskRead {...NO_SHIP} />}
      {sent && !canUpdate && <WhomToAskRead {...NO_ANSWER} />}

      {/* An open return holds no stock (5a): what of it can still be
          picked for a sale, and Move… to set it apart (11a). */}
      {open &&
        supplierReturn.lines.flatMap((line) =>
          line.pickableAt.map((place) => (
            <PickableLine
              key={`${line.id} ${place.lotId ?? ''} ${place.locationId}`}
              line={line}
              place={place}
              onMove={
                canMove
                  ? (button) => void startMoving(button, line, place)
                  : undefined
              }
            />
          )),
        )}

      <Fields
        supplierReturn={supplierReturn}
        onEditDetails={
          canShip ? openDialog(() => setEditingDetails(true)) : undefined
        }
        onEditNumber={
          (sent || closed) && canUpdate
            ? openDialog(() => setEditingNumber(true))
            : undefined
        }
      />

      {open && supplierReturn.shippedAt && supplierReturn.undoneAt && (
        <UndoneShipBack supplierReturn={supplierReturn} />
      )}

      {supplierReturn.credits.length > 0 && (
        <Credits credits={supplierReturn.credits} />
      )}

      <Lines supplierReturn={supplierReturn} seesPrices={seesPrices} />

      {seesPrices && <Money supplierReturn={supplierReturn} />}

      <ShipBackDialog
        key={shipping ? `ship-${supplierReturn.id}` : 'ship-closed'}
        open={shipping}
        supplierReturn={supplierReturn}
        canUpdate={canUpdate}
        onClose={() => setShipping(false)}
        onEdit={edit}
        onShipped={async () => {
          await reload();
          // The return's page, now waiting, at its title (the third
          // board).
          title.current?.focus();
        }}
      />

      {/* After Ship back, so Edit opened from it stands over it. */}
      <EditSupplierReturnDialog
        key={editing ? `edit-${supplierReturn.id}` : 'edit-closed'}
        open={editing}
        supplierReturn={supplierReturn}
        focusOn={editFocus}
        onClose={() => setEditing(false)}
        onSaved={async () => {
          await reload();
          afterEdit?.();
        }}
      />

      <UndoShipBackDialog
        key={undoing ? `undo-${supplierReturn.id}` : 'undo-closed'}
        open={undoing}
        supplierReturn={supplierReturn}
        onClose={() => setUndoing(false)}
        onUndone={async () => {
          await reload();
          // Open again, at its title: More has gone with the ship back.
          title.current?.focus();
        }}
      />

      <SupplierAnswerDialog
        key={answering ? `answer-${supplierReturn.id}` : 'answer-closed'}
        open={answering}
        supplierReturn={supplierReturn}
        onClose={() => setAnswering(false)}
        onAnswered={async () => {
          await reload();
          // The return's page, closed, at its title (row 12).
          title.current?.focus();
        }}
      />

      <RemoveAnswerDialog
        open={removing}
        supplierReturn={supplierReturn}
        onClose={() => setRemoving(false)}
        onRemoved={async () => {
          await reload();
          // Waiting again, at its title: More has changed with it.
          title.current?.focus();
        }}
      />

      <SupplierNumberDialog
        key={editingNumber ? `number-${supplierReturn.id}` : 'number-closed'}
        open={editingNumber}
        supplierReturn={supplierReturn}
        onClose={() => setEditingNumber(false)}
        onSaved={reload}
      />

      <ShipBackDetailsDialog
        key={editingDetails ? `details-${supplierReturn.id}` : 'details-closed'}
        open={editingDetails}
        supplierReturn={supplierReturn}
        onClose={() => setEditingDetails(false)}
        onSaved={reload}
      />

      {moving && placesAnswered && (
        <MoveStockDialog
          mode="transfer"
          row={moving.row}
          filled={moving.filled}
          locations={leavesOf(locations).filter((each) => each.isActive)}
          tree={locations}
          canSeePartners={can('partners.view')}
          onClose={() => setMoving(null)}
          // The line read again: gone once they sit apart (11a).
          onMoved={reload}
        />
      )}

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

/**
 * The supplier's number, with Add or Change once shipped back for whoever
 * may change orders; the ship back's details once it left with Edit
 * shipment details for whoever may ship back (the first board); the note.
 */
function Fields({
  supplierReturn,
  onEditDetails,
  onEditNumber,
}: {
  supplierReturn: SupplierReturnDetail;
  onEditDetails?: (event: { currentTarget: HTMLElement }) => void;
  onEditNumber?: (event: { currentTarget: HTMLElement }) => void;
}) {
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
          <>
            {supplierReturn.supplierReturnNumber ? (
              <Reference>{supplierReturn.supplierReturnNumber}</Reference>
            ) : (
              NO_VALUE
            )}
            {onEditNumber && (
              <Button
                variant="text"
                size="small"
                onClick={onEditNumber}
                aria-label={
                  supplierReturn.supplierReturnNumber
                    ? intl.formatMessage({
                        id: 'supplierReturns.supplierNumber.changeLabel',
                        defaultMessage: 'Change the supplier’s return number',
                      })
                    : intl.formatMessage({
                        id: 'supplierReturns.supplierNumber.addLabel',
                        defaultMessage: 'Add the supplier’s return number',
                      })
                }
                sx={{ ml: 1 }}
              >
                {supplierReturn.supplierReturnNumber
                  ? intl.formatMessage({
                      id: 'supplierReturns.supplierNumber.change',
                      defaultMessage: 'Change',
                    })
                  : intl.formatMessage({
                      id: 'supplierReturns.supplierNumber.add',
                      defaultMessage: 'Add',
                    })}
              </Button>
            )}
          </>
        }
      />
      {shipped && (
        <LabelledValue
          label={intl.formatMessage({
            id: 'supplierReturns.shippedBack',
            defaultMessage: 'Shipped back',
          })}
          value={
            <>
              {[
                formatDay(organizationDayOf(supplierReturn.shippedAt!)),
                supplierReturn.carrier,
              ]
                .filter(Boolean)
                .join(SEPARATOR)}
              {/* Kept whole: a tracking number cut at its hyphen is copied
                  wrong (review 19). */}
              {supplierReturn.trackingNumber && (
                <>
                  {SEPARATOR}
                  <Reference>{supplierReturn.trackingNumber}</Reference>
                </>
              )}
              {onEditDetails && (
                <Button
                  variant="text"
                  size="small"
                  onClick={onEditDetails}
                  sx={{ ml: 1 }}
                >
                  {intl.formatMessage({
                    id: 'orders.shipmentDetails.title',
                    defaultMessage: 'Edit shipment details',
                  })}
                </Button>
              )}
            </>
          }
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
 * Goods of an open return still at a place marked available (11a): how
 * many can still be picked for a sale and where, in one amber line, as
 * the server worked it out (S9a), with Move…, Inventory's own, to set
 * them apart.
 */
function PickableLine({
  line,
  place,
  onMove,
}: {
  line: SupplierReturnLine;
  place: SupplierReturnPickablePlace;
  /** Move…, for whoever may move stock; none otherwise. */
  onMove?: (button: HTMLElement) => void;
}) {
  const intl = useIntl();
  const quantity = place.quantity;
  return (
    <Alert
      severity="warning"
      action={
        onMove && (
          <Button
            variant="outlined"
            color="inherit"
            size="small"
            onClick={(event) => onMove(event.currentTarget)}
          >
            {intl.formatMessage({
              id: 'inventory.menu.move',
              defaultMessage: 'Move…',
            })}
          </Button>
        )
      }
    >
      {intl.formatMessage(
        {
          id: 'supplierReturns.pickable.line',
          defaultMessage:
            '<b>{quantity} of {tracked, select, yes {lot {lot}} other {{sku}}} can still be picked for a sale.</b> {count, select, one {It sits} other {They sit}} at {seen, select, yes {{place}, a place} other {a place}} marked available.',
        },
        {
          b: (chunks: ReactNode[]) => <strong>{chunks}</strong>,
          quantity: displayQuantity(quantity),
          tracked: place.lotCode ? 'yes' : 'no',
          lot: place.lotCode ?? '',
          sku: line.sku,
          count: countOf(quantity),
          seen: place.locationName === null ? 'no' : 'yes',
          place: placeName(place),
        },
      )}
    </Alert>
  );
}

/**
 * The supplier's answer in money once recorded (R5; the fourth board),
 * one currency at a time: how it came, their reference and its date; and
 * for whoever may see prices its amount, what was expected and how much
 * less or more came, with why, each as the server sent it (ADR-055,
 * ADR-080). The difference is read from its sign, nothing worked out.
 */
function Credits({ credits }: { credits: SupplierReturnCredit[] }) {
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
      {credits.map((credit) => (
        <CreditRecorded key={credit.currency} credit={credit} />
      ))}
    </Box>
  );
}

/** One currency's credit, and what was expected of it. */
function CreditRecorded({ credit }: { credit: SupplierReturnCredit }) {
  const intl = useIntl();
  const size = credit.difference?.replace(/^-/, '') ?? null;
  const differs =
    credit.difference && size && !isZero(size)
      ? intl.formatMessage(
          {
            id: 'supplierReturns.credit.differs',
            defaultMessage:
              '{way, select, less {{difference} less} other {{difference} more}}',
          },
          {
            way: credit.difference.startsWith('-') ? 'less' : 'more',
            difference: formatMoney(size, credit.currency),
          },
        )
      : null;
  const why =
    differs && credit.note
      ? intl.formatMessage(
          {
            id: 'supplierReturns.credit.why',
            defaultMessage: '{differs}: {note}',
          },
          { differs, note: credit.note },
        )
      : (differs ?? credit.note ?? null);

  return (
    <>
      <LabelledValue
        label={intl.formatMessage({
          id: 'supplierReturns.credit.label',
          defaultMessage: 'Credit',
        })}
        value={
          <>
            {credit.reference
              ? intl.formatMessage(
                  {
                    id: 'supplierReturns.credit.kindReference',
                    defaultMessage: '{kind} {reference}',
                  },
                  {
                    kind: creditKindLabel(credit.kind),
                    reference: <Reference>{credit.reference}</Reference>,
                  },
                )
              : creditKindLabel(credit.kind)}
            {SEPARATOR}
            {formatDay(credit.creditDate)}
            {credit.amount !== undefined && (
              <>
                {SEPARATOR}
                <strong>{formatMoney(credit.amount, credit.currency)}</strong>
              </>
            )}
          </>
        }
      />
      {credit.expected ? (
        <LabelledValue
          label={intl.formatMessage({
            id: 'supplierReturns.answer.expected',
            defaultMessage: 'Expected',
          })}
          value={[formatMoney(credit.expected, credit.currency), why]
            .filter(Boolean)
            .join(SEPARATOR)}
        />
      ) : (
        why && (
          <LabelledValue
            label={intl.formatMessage({
              id: 'supplierReturns.answer.why',
              defaultMessage: 'Why it differs',
            })}
            value={why}
          />
        )
      )}
    </>
  );
}

/**
 * A ship back undone (R4), kept as a voided shipment is: struck through,
 * with who shipped it and when, then who undid it, when and why.
 */
function UndoneShipBack({
  supplierReturn,
}: {
  supplierReturn: SupplierReturnDetail;
}) {
  const intl = useIntl();
  return (
    <Box>
      <Typography
        variant="body2"
        sx={{ color: 'text.secondary', textDecoration: 'line-through' }}
      >
        {[
          intl.formatMessage(
            {
              id: 'supplierReturns.undone.shipped',
              defaultMessage: 'Shipped back {date} by {name}',
            },
            {
              date: formatDay(organizationDayOf(supplierReturn.shippedAt!)),
              name: supplierReturn.shippedByName ?? NO_VALUE,
            },
          ),
          supplierReturn.carrier,
          supplierReturn.trackingNumber,
        ]
          .filter(Boolean)
          .join(SEPARATOR)}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {intl.formatMessage(
          {
            id: 'supplierReturns.undone.note',
            defaultMessage:
              'Undone {date} by {name}: {reason}. Each lot went back on the shelf it left.',
          },
          {
            date: formatDate(supplierReturn.undoneAt!),
            name: supplierReturn.undoneByName ?? NO_VALUE,
            reason: supplierReturn.undoReason,
          },
        )}
      </Typography>
    </Box>
  );
}

/**
 * Each line: the item, its name first and code grey after; each lot a
 * link to its trace with the supplier's lot; why; how much; what is asked,
 * or what the supplier answered; and its credit expected where it shows.
 * Under a line answered otherwise than its purchase expects, one line
 * (S19a): in amber while the purchase still waits for its replacement, to
 * every reader; or, answered Replace where Credit or Nothing was asked,
 * how that replacement is received.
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
            {supplierReturn.lines.map((line) => {
              const waiting = line.replacement === 'waiting';
              const byHand = line.replacement === 'unexpected';
              return (
                <Fragment key={line.id}>
                  <TableRow
                    sx={
                      waiting || byHand
                        ? { '& > td': { borderBottom: 0 } }
                        : undefined
                    }
                  >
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
                  {/* Answered otherwise than its purchase expects (S19a):
                      it still waits, in amber while the server says so; or
                      it waits for nothing, the replacement coming by hand. */}
                  {(waiting || byHand) && (
                    <TableRow>
                      <TableCell colSpan={seesPrices ? 6 : 5}>
                        {waiting ? (
                          <StillExpectedLine
                            supplierReturn={supplierReturn}
                            line={line}
                          />
                        ) : (
                          <NotExpectedLine supplierReturn={supplierReturn} />
                        )}
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}

/**
 * The credit expected, the value that left stock and their difference, as
 * the server sent them (ADR-055): the first to whoever may see prices, the
 * two at cost to whoever may see costs too, each worded as a cost, never
 * an amount the supplier owes.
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
              defaultMessage: 'Value that left stock, at cost',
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
              defaultMessage: 'Credit expected less cost, not owed',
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
