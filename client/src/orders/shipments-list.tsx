import {
  Alert,
  AlertTitle,
  Box,
  Button,
  Chip,
  Link,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { defineMessages, useIntl } from 'react-intl';
import { Link as RouterLink, useNavigate } from 'react-router-dom';

import type {
  InvoicePage,
  InvoiceSummary,
  OrderReportedFrom,
  Shipment,
  ShipmentDifference,
  ShipmentPickList,
} from '../api/types.gen';
import { usePdfLinks } from '../components/pdf-links';
import { Reference } from '../components/reference';
import { api, ApiError, messageFor } from '../lib/api';
import type { LentRecordKind } from '../lib/api-names';
import {
  displayQuantity,
  formatDate,
  formatDay,
  formatWhen,
  nameAndCode,
  SEPARATOR,
} from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { organizationDayOf } from '../lib/time-zone';
import { EditShipmentDialog } from './edit-shipment-dialog';
import { LotItemsTable } from './lot-items-table';
import { type Arrived, useArrivedShipment } from './use-arrived-shipment';
import { VoidShipmentDialog } from './void-shipment-dialog';

/**
 * A reported sale's shipment, where nothing was sent (CS30a): sold at the
 * store from a consignment record, by the holder from a loan (review 19).
 */
const SOLD_THERE = defineMessages<LentRecordKind>({
  consignment: {
    id: 'orders.shipments.soldAtStore',
    defaultMessage: '{date} · Sold at the store, nothing sent',
  },
  loan: {
    id: 'orders.shipments.soldByHolder',
    defaultMessage: '{date} · Sold by the holder, nothing sent',
  },
});

/**
 * What has left against this order, newest first, lot by lot (ADR-041).
 *
 * The lot column is the point: it is the packing-slip line a customer asks
 * about and the forward half of a recall — which lots went to whom. An
 * untracked item shows no lot, because it never had one.
 *
 * Fetched on its own rather than folded into the order read, and refetched
 * when `refreshKey` changes after a shipment, so the order's own query stays
 * the size it was.
 *
 * A voided shipment stays in the list, struck through with its reason
 * (ADR-041): it was recorded, and hiding it would make its packing slip —
 * possibly printed already — impossible to explain.
 *
 * A shipment just made (`arrived`) is said once the list has read it, how
 * many order lines left from how many shelves, as Ship counted them, and
 * focused, as Ship's last row
 * in ADR-097's interaction table lands; each lot names the shelf it left
 * (S6).
 *
 * A shipment that stands takes its carrier and tracking number after Ship,
 * by Edit shipment details, for whoever may ship (ADR-097, S15a): a
 * number often comes once the goods are packed. A voided one keeps them as
 * they were. A sale reported from a record was never sent: its card reads
 * "Sold at the store, nothing sent" where the carrier would stand, with no
 * Edit shipment details and no packing slip (ADR-099, amended, CS30a).
 *
 * A shipment that followed a pick list says who shipped it and "As Print
 * 1" or "Differs from Print 1", a link to the stored list's PDF in a new
 * tab; where it differs, an amber block names each difference the server
 * worked out and the reason given (ADR-097, R15). One that followed none
 * says nothing more.
 *
 * Where names were signed on its list, "Picked by … · Checked by …", and
 * who entered them and when, which is who shipped it and when (R16); a
 * shipment with neither name says nothing.
 *
 * Each standing shipment is where its invoice starts (ADR-046): an invoice
 * bills exactly what one shipment carried. Once one stands, the shipment
 * links to it instead, and offers no Void — the server refuses a void while
 * an invoice stands, so the invoice is voided first, or a draft deleted;
 * to a person who may void, the card says so in the server's own words
 * (ADR-099, amended, CS34a).
 */
export function ShipmentsList({
  orderId,
  refreshKey,
  arrived = null,
  onArrived,
  canVoid,
  canEditDetails,
  orderClosed,
  reportedFrom = null,
  storeName = '',
  canViewInvoices,
  canInvoice,
  onVoided,
}: {
  orderId: string;
  refreshKey: number;
  /** The shipment just made, said and focused once read. */
  arrived?: Arrived | null;
  /** Once it has been, so a later read says nothing. */
  onArrived?: () => void;
  /** orders.ship on a confirmed or closed order; the server refuses anything else. */
  canVoid: boolean;
  /** orders.ship: Edit shipment details on each shipment that stands. */
  canEditDetails: boolean;
  /** Voiding a closed order's shipment reopens it, and the dialog says so. */
  orderClosed: boolean;
  /** A sale a store's report made: its void is worded for that (CS14a). */
  reportedFrom?: OrderReportedFrom | null;
  /** The store a reported sale's void names, its goods still with it (㉜). */
  storeName?: string;
  /** invoices.view: whether to look up which shipments are billed. */
  canViewInvoices: boolean;
  /** invoices.create, on a sale that is not a sample — samples are never invoiced. */
  canInvoice: boolean;
  /** The order changes too — fulfilled quantities and holds — so the page reloads both. */
  onVoided: () => Promise<void> | void;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const pdfLinks = usePdfLinks();
  const [shipments, setShipments] = useState<Shipment[] | null>(null);
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [voiding, setVoiding] = useState<Shipment | null>(null);
  const [editing, setEditing] = useState<Shipment | null>(null);
  const [invoicing, setInvoicing] = useState<string | null>(null);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);
  /** Which refreshKey the list was last read for, answered or failed. */
  const [answered, setAnswered] = useState<number | null>(null);
  /** Each shipment's heading, for focus on the one just made. */
  const headings = useRef(new Map<string, HTMLHeadingElement>());

  useEffect(() => {
    let ignore = false;

    /**
     * The order's invoices beside its shipments, in one round trip, so a
     * shipment never shows "Create invoice" for a moment before its invoice
     * arrives. A hundred is the page cap and far above the shipments one
     * order has.
     */
    void Promise.all([
      api<Shipment[]>(`/orders/${orderId}/shipments`),
      canViewInvoices
        ? api<InvoicePage>(`/invoices?orderId=${orderId}&limit=100`)
        : Promise.resolve(null),
    ])
      .then(([rows, page]) => {
        if (!ignore) {
          setShipments(rows);
          setInvoices(page?.entries ?? []);
          setError(null);
          setAnswered(refreshKey);
        }
      })
      .catch((caught: unknown) => {
        if (!ignore) {
          setError(
            caught instanceof ApiError
              ? caught.message
              : intl.formatMessage({
                  id: 'orders.shipments.loadFailed',
                  defaultMessage: 'Could not load shipments.',
                }),
          );
          setAnswered(refreshKey);
        }
      });

    return () => {
      ignore = true;
    };
  }, [orderId, refreshKey, canViewInvoices, intl]);

  // The shipment just made, said and focused once a read after it lands.
  const afterIt = useMemo(
    () => (answered === refreshKey ? { rows: error ? null : shipments } : null),
    [answered, refreshKey, error, shipments],
  );
  const focusOn = useCallback(
    (shipmentId: string) => headings.current.get(shipmentId)?.focus(),
    [],
  );
  useArrivedShipment({
    arrived,
    read: afterIt,
    focus: focusOn,
    onArrived,
  });

  /**
   * A draft for exactly what this shipment carried, then straight to it:
   * pricing and tax are set on the invoice, not here. A refusal — an item
   * with no price on the order, say — is shown above the list.
   */
  async function createInvoice(shipmentId: string) {
    setInvoicing(shipmentId);
    setInvoiceError(null);

    try {
      const { invoice } = await api<{ invoice: { id: string } }>('/invoices', {
        method: 'POST',
        body: JSON.stringify({ shipmentId }),
      });
      navigate(`/invoices/${invoice.id}`);
    } catch (caught) {
      setInvoiceError(messageFor(caught));
      setInvoicing(null);
    }
  }

  if (error) return <Alert severity="error">{error}</Alert>;
  if (!shipments) return null;

  return (
    <Stack spacing={1}>
      <Typography variant="h6" component="h2">
        {intl.formatMessage({
          id: 'orders.shipments.title',
          defaultMessage: 'Shipments',
        })}
      </Typography>

      {invoiceError && <Alert severity="error">{invoiceError}</Alert>}

      {shipments.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intl.formatMessage({
            id: 'orders.shipments.empty',
            defaultMessage: 'Nothing has shipped against this order yet.',
          })}
        </Typography>
      )}

      {shipments.map((shipment) => {
        const voided = shipment.voidedAt !== null;

        // A voided invoice stays on record but no longer bills the shipment.
        const invoice = invoices.find(
          (row) => row.shipmentId === shipment.id && row.status !== 'voided',
        );
        const slip = pdfLinks(
          `/orders/${orderId}/shipments/${shipment.id}/pdf`,
        );

        return (
          <Paper key={shipment.id} variant="outlined" sx={{ p: 2 }}>
            {/* Wrapping, so on a phone its actions go under the heading
                rather than past the page's edge. */}
            <Stack
              direction="row"
              spacing={2}
              useFlexGap
              sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}
            >
              <Typography
                variant="subtitle2"
                component="h3"
                // Focused when it has just been made.
                tabIndex={-1}
                ref={(heading: HTMLHeadingElement | null) => {
                  if (heading) headings.current.set(shipment.id, heading);
                  else headings.current.delete(shipment.id);
                }}
                sx={{ flexGrow: 1 }}
              >
                {shipment.reportedSale
                  ? // A report: nothing was sent (CS30a), in the words of
                    // the record's kind (review 19; words ㉛).
                    intl.formatMessage(
                      SOLD_THERE[reportedFrom?.kind ?? 'consignment'],
                      {
                        date: formatDay(organizationDayOf(shipment.createdAt)),
                      },
                    )
                  : [
                      // The organization's day, as its packing slip prints
                      // it (ADR-072), not the day it already is where the
                      // reader is.
                      formatDay(organizationDayOf(shipment.createdAt)),
                      shipment.carrier,
                      shipment.trackingNumber,
                    ]
                      .filter(Boolean)
                      .join(SEPARATOR)}
              </Typography>

              {/* Beside the heading, not inside it: a chip is a div, and a
                  div inside the heading's h3 is invalid markup. */}
              {voided && (
                <Chip
                  label={intl.formatMessage({
                    id: 'orders.shipments.voided',
                    defaultMessage: 'Voided',
                  })}
                  size="small"
                />
              )}

              {canEditDetails && !voided && !shipment.reportedSale && (
                <Button
                  variant="text"
                  size="small"
                  onClick={openDialog(() => setEditing(shipment))}
                >
                  {intl.formatMessage({
                    id: 'orders.shipments.editDetails',
                    defaultMessage: 'Edit shipment details',
                  })}
                </Button>
              )}

              {/* Before the slip link, so the destructive action is not
                  where the eye lands first. */}
              {canVoid && !voided && !invoice && (
                <Button
                  variant="text"
                  size="small"
                  color="error"
                  onClick={openDialog(() => setVoiding(shipment))}
                >
                  {intl.formatMessage({
                    id: 'orders.shipments.void',
                    defaultMessage: 'Void',
                  })}
                </Button>
              )}

              {invoice && (
                <Link
                  component={RouterLink}
                  to={`/invoices/${invoice.id}`}
                  variant="body2"
                >
                  {invoice.number
                    ? intl.formatMessage(
                        {
                          id: 'orders.shipments.invoice',
                          defaultMessage: 'Invoice {number}',
                        },
                        { number: <Reference>{invoice.number}</Reference> },
                      )
                    : intl.formatMessage({
                        id: 'orders.shipments.draftInvoice',
                        defaultMessage: 'Draft invoice',
                      })}
                </Link>
              )}

              {canInvoice && !voided && !invoice && (
                <Button
                  variant="text"
                  size="small"
                  disabled={invoicing !== null}
                  onClick={() => void createInvoice(shipment.id)}
                >
                  {invoicing === shipment.id
                    ? intl.formatMessage({
                        id: 'orders.shipments.creatingInvoice',
                        defaultMessage: 'Creating…',
                      })
                    : intl.formatMessage({
                        id: 'orders.shipments.createInvoice',
                        defaultMessage: 'Create invoice',
                      })}
                </Button>
              )}

              {/* The slip as a PDF (ADR-071), opened in a new tab to print:
                  printing is a detour from the order, not a step away from
                  it. Download PDF saves the same file. A reported sale's
                  shipment has none: nothing was sent (CS30a). */}
              {!shipment.reportedSale && (
                <>
                  <Link
                    href={slip.print}
                    target="_blank"
                    rel="noopener"
                    variant="body2"
                  >
                    {intl.formatMessage({
                      id: 'orders.shipments.packingSlip',
                      defaultMessage: 'Packing slip',
                    })}
                  </Link>
                  <Link href={slip.download} variant="body2">
                    {intl.formatMessage({
                      id: 'documents.downloadPdf',
                      defaultMessage: 'Download PDF',
                    })}
                  </Link>
                </>
              )}
            </Stack>

            {/* Why it offers no Void, in the server's own refusal, to a
                person who may void (CS34a): the invoice first. */}
            {canVoid && !voided && invoice && (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {invoice.number
                  ? intl.formatMessage(
                      {
                        id: 'orders.shipments.voidBilled',
                        defaultMessage:
                          'This shipment is billed on {number}. Void the invoice first to void the shipment.',
                      },
                      { number: invoice.number },
                    )
                  : intl.formatMessage({
                      id: 'orders.shipments.voidDraftInvoice',
                      defaultMessage:
                        'This shipment has a draft invoice. Delete it first to void the shipment.',
                    })}
              </Typography>
            )}

            {shipment.pickList && (
              <ListFollowed
                orderId={orderId}
                shipment={shipment}
                list={shipment.pickList}
              />
            )}

            {(shipment.pickedBy ?? shipment.checkedBy) !== null && (
              <SignedNamesLine shipment={shipment} />
            )}

            {shipment.voidedAt && (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {intl.formatMessage(
                  {
                    id: 'orders.shipments.voidedNote',
                    defaultMessage:
                      'Voided {date}: {reason}. Everything on it went back where it came from.',
                  },
                  {
                    date: formatDate(shipment.voidedAt),
                    reason: shipment.voidReason,
                  },
                )}
              </Typography>
            )}

            {shipment.note && (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {shipment.note}
              </Typography>
            )}

            {/* Struck through rather than hidden: what it carried is what
                the voided slip says, and someone may be holding that slip.
                Muted rather than faded, which fell below 4.5 : 1 (#214). */}
            <Box
              sx={
                voided
                  ? {
                      '& td': {
                        color: 'text.secondary',
                        textDecoration: 'line-through',
                      },
                    }
                  : undefined
              }
            >
              <LotItemsTable items={shipment.items} />
            </Box>

            {shipment.pickList && !shipment.pickList.asPrinted && (
              <WhatDiffered list={shipment.pickList} />
            )}
          </Paper>
        );
      })}

      {/* Keyed on the shipment, so its fields start from it each time.
          What was saved is what its packing slip reads now. */}
      <EditShipmentDialog
        key={`edit-${editing?.id ?? 'none'}`}
        open={editing !== null}
        orderId={orderId}
        shipment={editing}
        onClose={() => setEditing(null)}
        // As the server answered, read as this tab reads it (ADR-068).
        onSaved={(saved) =>
          setShipments(
            (rows) =>
              rows?.map((row) => (row.id === saved.id ? saved : row)) ?? rows,
          )
        }
      />

      {/* Keyed on the shipment, so the reason starts empty each time. */}
      <VoidShipmentDialog
        key={voiding?.id ?? 'none'}
        open={voiding !== null}
        orderId={orderId}
        shipment={voiding}
        orderClosed={orderClosed}
        reportedFrom={reportedFrom}
        storeName={storeName}
        onClose={() => setVoiding(null)}
        onVoided={onVoided}
      />
    </Stack>
  );
}

/**
 * Who shipped and when, the server sending the name only where the tab
 * says it (ADR-063): beside the list followed, or under the names signed
 * where the reader sees no list.
 */
function ShippedBy({ shipment }: { shipment: Shipment }) {
  const intl = useIntl();
  if (shipment.shippedByName === null) return null;
  return (
    <>
      {intl.formatMessage(
        {
          id: 'orders.shipments.shippedBy',
          defaultMessage: 'Shipped by {name}',
        },
        { name: shipment.shippedByName },
      )}
      {SEPARATOR}
      {formatWhen(shipment.createdAt)}
    </>
  );
}

/**
 * Who shipped and when, and the list it followed: "As Print 1" or
 * "Differs from Print 1", a link to the stored list's PDF in a new tab
 * (ADR-097, R15).
 */
function ListFollowed({
  orderId,
  shipment,
  list,
}: {
  orderId: string;
  shipment: Shipment;
  list: ShipmentPickList;
}) {
  const intl = useIntl();
  const links = usePdfLinks()(`/orders/${orderId}/pick-lists/${list.id}/pdf`);

  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      <ShippedBy shipment={shipment} />
      {shipment.shippedByName !== null && SEPARATOR}
      <Link
        href={links.print}
        target="_blank"
        rel="noopener"
        underline="always"
      >
        {list.asPrinted
          ? intl.formatMessage(
              {
                id: 'orders.shipments.asPrint',
                defaultMessage: 'As Print {number}',
              },
              { number: list.number },
            )
          : intl.formatMessage(
              {
                id: 'orders.shipments.differsFromPrint',
                defaultMessage: 'Differs from Print {number}',
              },
              { number: list.number },
            )}
      </Link>
    </Typography>
  );
}

/**
 * What differed from the list, each as the server worked it out by its
 * ids, and why, as typed at Ship (ADR-097, R15).
 */
function WhatDiffered({ list }: { list: ShipmentPickList }) {
  const intl = useIntl();

  function said(difference: ShipmentDifference): ReactNode {
    return intl.formatMessage(
      {
        id: 'orders.shipments.difference',
        defaultMessage:
          '{what}, {place}: {kind, select, notOnList {{shipped} shipped, not on the list.} notShipped {{printed} printed, none shipped.} other {{shipped} shipped, {printed} printed.}}',
      },
      {
        what: <Reference>{difference.lotCode ?? difference.sku}</Reference>,
        place: nameAndCode(
          difference.locationName ?? '',
          difference.locationCode,
        ),
        kind:
          difference.printed === null
            ? 'notOnList'
            : difference.shipped === null
              ? 'notShipped'
              : 'both',
        shipped: displayQuantity(difference.shipped ?? '0'),
        printed: displayQuantity(difference.printed ?? '0'),
      },
    );
  }

  return (
    <Alert severity="warning" sx={{ mt: 1 }}>
      <AlertTitle>
        {intl.formatMessage(
          {
            id: 'orders.shipments.differsFromPrint',
            defaultMessage: 'Differs from Print {number}',
          },
          { number: list.number },
        )}
      </AlertTitle>
      {list.differences.map((difference) => (
        <Typography
          key={`${difference.lineId} ${difference.lotId ?? ''} ${difference.locationId}`}
          variant="body2"
        >
          {said(difference)}
        </Typography>
      ))}
      {list.differsReason && (
        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
          {intl.formatMessage(
            {
              id: 'orders.shipments.differsWhy',
              defaultMessage: 'Why: {reason}',
            },
            { reason: list.differsReason },
          )}
        </Typography>
      )}
    </Alert>
  );
}

/**
 * The names signed on the list a shipment followed, as typed at Ship or
 * corrected since (ADR-097, R16), then who shipped it and when where no
 * list is shown above them. A name may have been typed later, by someone
 * else, in Edit shipment details; the Activity log says who. The signed
 * paper stays the original.
 */
function SignedNamesLine({ shipment }: { shipment: Shipment }) {
  const intl = useIntl();
  const said = [
    shipment.pickedBy &&
      intl.formatMessage(
        {
          id: 'orders.shipments.pickedBy',
          defaultMessage: 'Picked by {name}',
        },
        { name: shipment.pickedBy },
      ),
    shipment.checkedBy &&
      intl.formatMessage(
        {
          id: 'orders.shipments.checkedBy',
          defaultMessage: 'Checked by {name}',
        },
        { name: shipment.checkedBy },
      ),
  ].filter(Boolean);

  return (
    <Box>
      <Typography variant="body2">{said.join(SEPARATOR)}</Typography>
      {shipment.pickList === null && shipment.shippedByName !== null && (
        <Typography
          variant="caption"
          component="p"
          sx={{ color: 'text.secondary' }}
        >
          <ShippedBy shipment={shipment} />
        </Typography>
      )}
    </Box>
  );
}
