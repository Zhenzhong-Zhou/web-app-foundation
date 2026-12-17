import {
  Alert,
  Dialog,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { type SubmitEvent, useEffect, useState } from 'react';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';

import type {
  Location,
  ReturnableFromBefore,
  ReturnableLine,
  ReturnAuthorizationDetail,
  ReturnAuthorizationLine,
  ReturnAuthorizationPage,
  ReturnAuthorizationSummary,
  ReturnToStore,
} from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { ExpiryChip } from '../components/expiry-chip';
import { FormError } from '../components/form-error';
import { LotLink } from '../components/lot-link';
import { Reference } from '../components/reference';
import { useToast } from '../components/use-toast';
import { api, ApiError } from '../lib/api';
import {
  displayQuantity,
  groupedNumberMessage,
  NO_VALUE,
  SEPARATOR,
  toApiDecimal,
} from '../lib/format';
import { useSubmit } from '../lib/use-submit';
import { unitLabel } from '../products/units';
import { rem } from '../theme/rem';
import { RETURN_REASONS, returnReasonLabel } from './return-reasons';

/**
 * A quantity of nothing, recognised as text rather than parsed: "", "0",
 * "0.00". Quantities stay strings end to end (ADR-025).
 */
function isNothing(quantity: string | undefined): boolean {
  return /^\s*0*([.,]0*)?\s*$/.test(quantity ?? '');
}

/**
 * "No authorization", chosen: a return with none is still taken (ADR-047),
 * apart from nothing chosen yet, which several open ones leave (#671's 2).
 */
const NO_RMA = 'none';

/**
 * Put it in's choice for the store's place (ADR-099, amended, CE6): never
 * a place's id, since the return names the record and the server finds
 * the place from it.
 */
const TO_STORE = 'store';

/**
 * A line's part of the return: an untracked line's quantity (ADR-043); a
 * tracked line's lots, and beside them or alone a quantity, what shipped
 * with no lot before its lot tracking started (ADR-094, Q3a). A quantity
 * is null where it was typed with a thousands separator (ADR-054).
 */
type ReturnLinePayload = {
  lineId: string;
  lots?: { lotId: string; quantity: string | null }[];
  quantity?: string | null;
};

/**
 * Takes a customer return against a sales order (ADR-043).
 *
 * Built from what the server says can still come back, so it offers exactly
 * what it will accept: each line that shipped, and for tracked stock each
 * lot that shipped on this order, with how much of it has already returned.
 * A lot that never went to this customer is not offered, because it cannot
 * come back from them.
 *
 * Tracked lines are entered per lot and untracked lines as a quantity. The
 * dialog never adds lots up — the server sums them in SQL.
 *
 * A return may be received against an open RMA that expects goods
 * (ADR-047). Each line then shows what that RMA authorized and what has
 * already come back against it, and the server holds the return to it.
 * Which RMA is #671's 1 to 3: exactly one open is chosen by itself; with
 * several the person chooses one or No authorization before saving; and
 * No authorization while one is open says, in one amber line, that the
 * return earns no credit until it is linked, and never refuses: goods on
 * the dock are recorded either way.
 *
 * The RMA's own page opens it with that RMA chosen (#671's 5, `rmaId`).
 * After the box that brings the last of an RMA's goods back, the message
 * says so and links to it, where crediting or closing waits (#671's 7),
 * with no link where the RMA's own page is already open (`onRmaPage`).
 *
 * A sale a store reported from a consignment record still open offers the
 * store as Put it in's last choice (ADR-099, amended, CE6, CE13): chosen,
 * the return names the record, never the store's place, and the record's
 * Sold falls as Still with them rises.
 */
export function ReturnOrderDialog({
  open,
  orderId,
  locations,
  returnToStore = null,
  canSeeRmas,
  rmaId: chosenFirst,
  onRmaPage = false,
  onClose,
  onReturned,
}: {
  open: boolean;
  orderId: string;
  /** All leaves, unavailable ones included: that is where returns belong. */
  locations: Location[];
  /** The store, on its record still open, as the sale's read has it (CE6). */
  returnToStore?: ReturnToStore | null;
  /** return_authorizations.view: whether to offer the RMA picker at all. */
  canSeeRmas: boolean;
  /** The RMA chosen from the start, its own page's (#671's 5). */
  rmaId?: string;
  /** Opened from that RMA's page: the last box's message links nowhere. */
  onRmaPage?: boolean;
  onClose: () => void;
  onReturned: () => Promise<void> | void;
}) {
  const intl = useIntl();
  const toast = useToast();
  const navigate = useNavigate();
  const [numberError, setNumberError] = useState<string | null>(null);
  const [lines, setLines] = useState<ReturnableLine[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  /** Open RMAs on this order that expect goods: the ones a box can meet. */
  const [rmas, setRmas] = useState<ReturnAuthorizationSummary[]>([]);
  /**
   * An RMA's id, NO_RMA, or '' while nothing is chosen: set once the open
   * RMAs arrive, to the one there is, or left for the person (#671's 1, 2).
   */
  const [rmaId, setRmaId] = useState(chosenFirst ?? '');

  /**
   * The lines of the RMA last loaded, keyed by its id, so a change of RMA
   * shows nothing until its own lines arrive — derived below rather than
   * cleared in an effect.
   */
  const [loaded, setLoaded] = useState<{
    id: string;
    lines: ReturnAuthorizationLine[];
  } | null>(null);

  const [toLocationId, setTo] = useState('');
  const [reason, setReason] = useState('damaged');
  const [note, setNote] = useState('');

  /** Untracked lines: one quantity each, keyed by line. */
  const [quantities, setQuantities] = useState<Record<string, string>>({});

  /** Tracked lines: a quantity per lot, keyed by line then lot. */
  const [byLot, setByLot] = useState<Record<string, Record<string, string>>>(
    {},
  );

  const { submitting, error, reset, submit } = useSubmit(
    async (rma: ReturnAuthorizationDetail | null) => {
      close();
      if (rma?.allBack) {
        // The last box (#671's 7): the RMA's next step waits on its page.
        toast(
          intl.formatMessage(
            {
              id: 'orders.return.allBack',
              defaultMessage: 'Return recorded. Everything on {rma} is back.',
            },
            { rma: rma.number },
          ),
          onRmaPage
            ? undefined
            : {
                label: intl.formatMessage(
                  { id: 'orders.return.openRma', defaultMessage: 'Open {rma}' },
                  { rma: rma.number },
                ),
                onClick: () => navigate(`/return-authorizations/${rma.id}`),
              },
        );
      } else {
        toast(
          intl.formatMessage({
            id: 'orders.return.done',
            defaultMessage: 'Return received',
          }),
        );
      }
      await onReturned();
    },
  );

  useEffect(() => {
    if (!open) return;

    let ignore = false;

    void api<ReturnableLine[]>(`/orders/${orderId}/returns/returnable`)
      .then((rows) => {
        if (!ignore) setLines(rows);
      })
      .catch((caught: unknown) => {
        if (!ignore) {
          setLoadError(
            caught instanceof ApiError
              ? caught.message
              : intl.formatMessage({
                  id: 'orders.return.loadFailed',
                  defaultMessage: 'Could not load what shipped.',
                }),
          );
        }
      });

    return () => {
      ignore = true;
    };
  }, [open, orderId, intl]);

  useEffect(() => {
    if (!open || !canSeeRmas) return;

    let ignore = false;

    void api<ReturnAuthorizationPage>(
      `/return-authorizations?orderId=${orderId}&status=open&limit=100`,
    )
      .then((page) => {
        if (ignore) return;
        const open = page.entries.filter((rma) => rma.expectsGoods);
        setRmas(open);
        // Exactly one is chosen by itself; several wait for the person
        // (#671's 1, 2). One already chosen, its page's, stays.
        if (open.length === 1) {
          setRmaId((current) => current || open[0].id);
        }
      })
      .catch(() => {
        // The picker stays empty; a return needs no RMA.
      });

    return () => {
      ignore = true;
    };
  }, [open, orderId, canSeeRmas]);

  /** The chosen RMA's lines, so each item can say what it allows. */
  useEffect(() => {
    if (!rmaId || rmaId === NO_RMA) return;

    let ignore = false;

    void api<{ returnAuthorization: ReturnAuthorizationDetail }>(
      `/return-authorizations/${rmaId}`,
    )
      .then((response) => {
        if (!ignore) {
          setLoaded({ id: rmaId, lines: response.returnAuthorization.lines });
        }
      })
      .catch(() => {
        // Without its lines the dialog simply says nothing per item; the
        // server still holds the return to the RMA.
      });

    return () => {
      ignore = true;
    };
  }, [rmaId]);

  const chosenRma = rmas.find((rma) => rma.id === rmaId);
  const rmaLines = rmaId && loaded?.id === rmaId ? loaded.lines : null;

  function close() {
    setNumberError(null);
    reset();
    onClose();
  }

  /** What would be sent: only lines with something coming back. */
  function payloadLines(): ReturnLinePayload[] {
    return (lines ?? []).flatMap((line): ReturnLinePayload[] => {
      if (line.tracksLots) {
        const lots = Object.entries(byLot[line.lineId] ?? {})
          .filter(([, quantity]) => !isNothing(quantity))
          .map(([lotId, quantity]) => ({
            lotId,
            quantity: toApiDecimal(quantity),
          }));
        const before = line.fromBefore ? quantities[line.lineId] : undefined;
        const part: ReturnLinePayload = {
          lineId: line.lineId,
          ...(lots.length > 0 ? { lots } : {}),
          ...(isNothing(before) ? {} : { quantity: toApiDecimal(before!) }),
        };
        return part.lots || part.quantity !== undefined ? [part] : [];
      }

      const quantity = quantities[line.lineId];
      return isNothing(quantity)
        ? []
        : [{ lineId: line.lineId, quantity: toApiDecimal(quantity!) }];
    });
  }

  const sending = payloadLines();
  /** Several open and none chosen: the person picks before saving (#671's 2). */
  const mustChoose = rmas.length > 0 && rmaId === '';

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();

    // A thousands separator anywhere is refused rather than guessed.
    const grouped = sending.some(
      (line) =>
        line.lots?.some((lot) => lot.quantity === null) ||
        line.quantity === null,
    );
    if (grouped) {
      setNumberError(groupedNumberMessage());
      return;
    }
    setNumberError(null);

    const against = chosenRma?.id;

    void submit(async () => {
      await api(`/orders/${orderId}/returns`, {
        method: 'POST',
        body: JSON.stringify({
          ...(toLocationId === TO_STORE && returnToStore
            ? { lentRecordId: returnToStore.lentRecordId }
            : { toLocationId }),
          returnAuthorizationId: against,
          reason,
          note: note.trim() || undefined,
          lines: sending,
        }),
      });
      if (!against) return null;

      // Whether this box was the last, as the server now counts it (#671's
      // 7). Saved either way: without the answer the message is the usual.
      return api<{ returnAuthorization: ReturnAuthorizationDetail }>(
        `/return-authorizations/${against}`,
      )
        .then((response) => response.returnAuthorization)
        .catch(() => null);
    });
  }

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="md"
    >
      <form onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage({
            id: 'orders.lines.takeReturn',
            defaultMessage: 'Take a return',
          })}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {/* Its moment, said first (#671's 6): Authorize a return is
                the promise before the goods come back. */}
            <Typography>
              {intl.formatMessage({
                id: 'orders.return.moment',
                defaultMessage:
                  'The goods are here. This records them coming back, at the place you put them in.',
              })}
            </Typography>

            {(numberError ?? error) && (
              <FormError message={(numberError ?? error)!} />
            )}
            {loadError && <Alert severity="error">{loadError}</Alert>}

            <Stack direction="row" spacing={2}>
              <TextField
                id="return-to"
                label={intl.formatMessage({
                  id: 'orders.return.putIn',
                  defaultMessage: 'Put it in',
                })}
                select
                required
                fullWidth
                value={toLocationId}
                onChange={(event) => setTo(event.target.value)}
                helperText={intl.formatMessage({
                  id: 'orders.return.putIn.help',
                  defaultMessage:
                    'Usually a bin marked not available, so nothing ships it again before it is checked.',
                })}
              >
                {locations.map((location) => (
                  <MenuItem key={location.id} value={location.id}>
                    {location.isAvailable
                      ? location.name
                      : intl.formatMessage(
                          {
                            id: 'orders.return.notAvailable',
                            defaultMessage: '{name} (not available)',
                          },
                          { name: location.name },
                        )}
                  </MenuItem>
                ))}
                {returnToStore && (
                  <MenuItem value={TO_STORE}>
                    {intl.formatMessage(
                      {
                        id: 'orders.return.withStore',
                        defaultMessage:
                          'With {store} (consignment record {number})',
                      },
                      {
                        store: returnToStore.storeName,
                        number: returnToStore.number,
                      },
                    )}
                  </MenuItem>
                )}
              </TextField>

              <TextField
                id="return-reason"
                label={intl.formatMessage({
                  id: 'inventory.why',
                  defaultMessage: 'Why',
                })}
                select
                fullWidth
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              >
                {RETURN_REASONS.map((option) => (
                  <MenuItem key={option} value={option}>
                    {returnReasonLabel(option, intl)}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>

            {rmas.length > 0 && (
              <TextField
                id="return-rma"
                label={intl.formatMessage({
                  id: 'orders.return.authorization',
                  defaultMessage: 'Return authorization',
                })}
                select
                required
                fullWidth
                value={rmaId}
                onChange={(event) => setRmaId(event.target.value)}
                helperText={
                  mustChoose
                    ? intl.formatMessage({
                        id: 'orders.return.chooseRma',
                        defaultMessage:
                          'Choose an authorization, or No authorization, before saving.',
                      })
                    : intl.formatMessage({
                        id: 'orders.return.againstRma.help',
                        defaultMessage:
                          'If the customer was authorized to send this back. It is then held to what the RMA allows.',
                      })
                }
              >
                {rmas.map((rma) => (
                  <MenuItem key={rma.id} value={rma.id}>
                    {rma.quantities
                      ? intl.formatMessage(
                          {
                            id: 'orders.return.rmaStillExpected',
                            defaultMessage: '{rma} · {quantity} still expected',
                          },
                          {
                            rma: rma.number,
                            quantity: displayQuantity(rma.quantities.toCome),
                          },
                        )
                      : [rma.number, rma.reason].join(SEPARATOR)}
                  </MenuItem>
                ))}
                <MenuItem value={NO_RMA}>
                  {intl.formatMessage({
                    id: 'orders.return.noAuthorization',
                    defaultMessage: 'No authorization',
                  })}
                </MenuItem>
              </TextField>
            )}

            {/* None while one is open: said once, never refused (#671's 3). */}
            {rmaId === NO_RMA && rmas.length > 0 && (
              <Alert severity="warning">
                {intl.formatMessage(
                  {
                    id: 'orders.return.noRmaWarning',
                    defaultMessage:
                      '{count, plural, one {{rmas} is} other {{rmas} are}} open for this order. A return with no authorization earns no credit until it is linked.',
                  },
                  {
                    count: rmas.length,
                    rmas: intl.formatList(rmas.map((rma) => rma.number)),
                  },
                )}
              </Alert>
            )}

            {/* An RMA's own lines first, the order's others after
                (review 17), as it is opened from that RMA. */}
            {(rmaLines
              ? [...(lines ?? [])].sort(
                  (a, b) =>
                    Number(
                      rmaLines.some((rma) => rma.orderLineId === b.lineId),
                    ) -
                    Number(
                      rmaLines.some((rma) => rma.orderLineId === a.lineId),
                    ),
                )
              : lines
            )?.map((line) => {
              const authorized = rmaLines?.find(
                (rmaLine) => rmaLine.orderLineId === line.lineId,
              );

              return (
                <Stack key={line.lineId} spacing={1}>
                  <Typography>
                    {line.sku}
                    <Typography
                      component="span"
                      variant="body2"
                      sx={{ color: 'text.secondary', ml: 0.5 }}
                    >
                      {intl.formatMessage(
                        {
                          id: 'orders.return.lineSummary',
                          defaultMessage:
                            '— {shipped} shipped, {returned} already back',
                        },
                        {
                          shipped: displayQuantity(line.quantityFulfilled),
                          returned: displayQuantity(line.quantityReturned),
                        },
                      )}
                    </Typography>
                  </Typography>

                  {/* What the chosen RMA allows, as figures from the server;
                    the dialog does not subtract them (ADR-025). */}
                  {chosenRma &&
                    rmaLines &&
                    (authorized ? (
                      <Typography
                        variant="body2"
                        sx={{ color: 'text.secondary' }}
                      >
                        {intl.formatMessage(
                          {
                            id: 'orders.return.rmaAllows',
                            defaultMessage:
                              '{rma} authorizes {quantity}, {received} back against it so far',
                          },
                          {
                            rma: <Reference>{chosenRma.number}</Reference>,
                            quantity: displayQuantity(authorized.quantity),
                            received: displayQuantity(
                              authorized.quantityReceived,
                            ),
                          },
                        )}
                      </Typography>
                    ) : (
                      <Typography
                        variant="body2"
                        sx={{ color: 'warning.main' }}
                      >
                        {intl.formatMessage(
                          {
                            id: 'orders.return.notOnRma',
                            defaultMessage:
                              'Not on {rma} — leave it empty, or receive it without the RMA',
                          },
                          { rma: <Reference>{chosenRma.number}</Reference> },
                        )}
                      </Typography>
                    ))}

                  {line.tracksLots ? (
                    <TableContainer>
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>
                              {intl.formatMessage({
                                id: 'inventory.lot',
                                defaultMessage: 'Lot',
                              })}
                            </TableCell>
                            <TableCell>
                              {intl.formatMessage({
                                id: 'inventory.lot.expires',
                                defaultMessage: 'Expires',
                              })}
                            </TableCell>
                            <TableCell align="right">
                              {intl.formatMessage({
                                id: 'inventory.trace.shipped',
                                defaultMessage: 'Shipped',
                              })}
                            </TableCell>
                            <TableCell align="right">
                              {intl.formatMessage({
                                id: 'orders.return.alreadyBack',
                                defaultMessage: 'Already back',
                              })}
                            </TableCell>
                            <TableCell align="right">
                              {intl.formatMessage({
                                id: 'orders.return.comingBack',
                                defaultMessage: 'Coming back',
                              })}
                            </TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {line.lots.map((lot) => (
                            <TableRow key={lot.lotId}>
                              <TableCell>
                                <LotLink id={lot.lotId} code={lot.code} />
                              </TableCell>
                              <TableCell>
                                <ExpiryChip
                                  expiresAt={lot.expiresAt}
                                  expiry={lot.expiry}
                                />
                              </TableCell>
                              <TableCell align="right">
                                {displayQuantity(lot.shipped)}
                              </TableCell>
                              <TableCell align="right">
                                {displayQuantity(lot.returned)}
                              </TableCell>
                              <TableCell align="right" sx={{ width: rem(140) }}>
                                <TextField
                                  size="small"
                                  value={byLot[line.lineId]?.[lot.lotId] ?? ''}
                                  onChange={(event) =>
                                    setByLot((current) => ({
                                      ...current,
                                      [line.lineId]: {
                                        ...current[line.lineId],
                                        [lot.lotId]: event.target.value,
                                      },
                                    }))
                                  }
                                  slotProps={{
                                    htmlInput: {
                                      inputMode: 'decimal',
                                      maxLength: 19,
                                      'aria-label': intl.formatMessage(
                                        {
                                          id: 'orders.return.fromLot',
                                          defaultMessage:
                                            'Return from lot {code}',
                                        },
                                        { code: lot.code },
                                      ),
                                    },
                                  }}
                                />
                              </TableCell>
                            </TableRow>
                          ))}
                          {line.fromBefore && (
                            <FromBeforeRow
                              sku={line.sku}
                              fromBefore={line.fromBefore}
                              value={quantities[line.lineId] ?? ''}
                              onChange={(value) =>
                                setQuantities((current) => ({
                                  ...current,
                                  [line.lineId]: value,
                                }))
                              }
                            />
                          )}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  ) : (
                    <TextField
                      size="small"
                      label={intl.formatMessage({
                        id: 'orders.return.comingBack',
                        defaultMessage: 'Coming back',
                      })}
                      value={quantities[line.lineId] ?? ''}
                      onChange={(event) =>
                        setQuantities((current) => ({
                          ...current,
                          [line.lineId]: event.target.value,
                        }))
                      }
                      slotProps={{
                        htmlInput: {
                          inputMode: 'decimal',
                          maxLength: 19,
                          'aria-label': intl.formatMessage(
                            {
                              id: 'orders.return.lineLabel',
                              defaultMessage: 'Return {sku}',
                            },
                            { sku: line.sku },
                          ),
                        },
                      }}
                      helperText={unitLabel(line.unitOfMeasure, intl)}
                      sx={{ width: rem(180) }}
                    />
                  )}
                </Stack>
              );
            })}

            {lines?.length === 0 && (
              <Typography sx={{ color: 'text.secondary' }}>
                {intl.formatMessage({
                  id: 'orders.return.nothingShipped',
                  defaultMessage:
                    'Nothing has shipped on this order, so nothing can come back.',
                })}
              </Typography>
            )}

            <TextField
              id="return-note"
              label={intl.formatMessage({
                id: 'inventory.note',
                defaultMessage: 'Note',
              })}
              fullWidth
              multiline
              minRows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              helperText={intl.formatMessage({
                id: 'orders.return.note.help',
                defaultMessage:
                  'What the customer said, or what you found in the box.',
              })}
              slotProps={{ htmlInput: { maxLength: 1000 } }}
            />

            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {intl.formatMessage({
                id: 'orders.return.notRestocked',
                defaultMessage:
                  'They are not ready to sell from there: once checked, move them to a shelf, or correct the count if they are being written off.',
              })}
            </Typography>
          </Stack>
        </DialogContent>

        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={intl.formatMessage({
            id: 'orders.return.action',
            defaultMessage: 'Receive return',
          })}
          pendingLabel={intl.formatMessage({
            id: 'inventory.receive.pending',
            defaultMessage: 'Receiving…',
          })}
          disabled={!toLocationId || sending.length === 0 || mustChoose}
        />
      </form>
    </Dialog>
  );
}

/**
 * What of a tracked line shipped with no lot before its lot tracking
 * started (ADR-094, Q3a): it comes back by quantity, and the row says
 * which lot it goes into, the one that took the code's stock as tracking
 * started, or one made for us as the first of it comes back (Q4a).
 */
function FromBeforeRow({
  sku,
  fromBefore,
  value,
  onChange,
}: {
  sku: string;
  fromBefore: ReturnableFromBefore;
  value: string;
  onChange: (value: string) => void;
}) {
  const intl = useIntl();

  return (
    <TableRow>
      <TableCell>
        {intl.formatMessage({
          id: 'orders.return.fromBefore',
          defaultMessage: 'Shipped before lot tracking',
        })}
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {fromBefore.lotCode
            ? intl.formatMessage(
                {
                  id: 'orders.return.fromBeforeInto',
                  defaultMessage: 'Goes into lot {code}',
                },
                { code: <Reference>{fromBefore.lotCode}</Reference> },
              )
            : intl.formatMessage({
                id: 'orders.return.fromBeforeIntoNew',
                defaultMessage: 'Goes into a lot made for us as it comes back',
              })}
        </Typography>
      </TableCell>
      <TableCell>{NO_VALUE}</TableCell>
      <TableCell align="right">{displayQuantity(fromBefore.shipped)}</TableCell>
      <TableCell align="right">
        {displayQuantity(fromBefore.returned)}
      </TableCell>
      <TableCell align="right" sx={{ width: rem(140) }}>
        <TextField
          size="small"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          slotProps={{
            htmlInput: {
              inputMode: 'decimal',
              maxLength: 19,
              'aria-label': intl.formatMessage(
                {
                  id: 'orders.return.fromBeforeLabel',
                  defaultMessage: 'Return {sku} shipped before lot tracking',
                },
                { sku },
              ),
            },
          }}
        />
      </TableCell>
    </TableRow>
  );
}
