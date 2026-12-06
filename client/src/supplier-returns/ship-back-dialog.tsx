import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogContent,
  DialogTitle,
  Link,
  Skeleton,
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
import { type FormEvent, type ReactNode, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type {
  SupplierReturnDetail,
  SupplierReturnEnvelope,
  SupplierReturnLine,
  SupplierReturnShipBackEnvelope,
  SupplierReturnShipBackNeed,
  SupplierReturnShipBackPlace,
} from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { ExpiryChip } from '../components/expiry-chip';
import { FormError } from '../components/form-error';
import { LotLink } from '../components/lot-link';
import { Reference } from '../components/reference';
import { LotPickTable } from '../inventory/lot-pick-table';
import { PlacePath } from '../inventory/place-path';
import { placeName } from '../inventory/stock-places';
import { api, hasCode } from '../lib/api';
import { countOf, isZero } from '../lib/decimal';
import {
  displayQuantity,
  formatQuantity,
  groupedNumberMessage,
  toApiDecimal,
} from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useFocusWhen } from '../lib/use-focus-when';
import { useResource } from '../lib/use-resource';
import { useSubmit } from '../lib/use-submit';
import { without } from './raise-body';
import { ItemNameCode } from './raise-parts';
import { useFocusOnRefusal } from './use-focus-on-refusal';

/** What one line sends back: a tracked line's one lot, or the line whole. */
interface Need {
  key: string;
  line: SupplierReturnLine;
  lotId: string | null;
  lotCode: string | null;
  quantity: string;
}

const needKey = (lineId: string, lotId: string | null) =>
  `${lineId} ${lotId ?? ''}`;

/** A pile as Choose shelves keys what is typed for it. */
const pileKey = (place: SupplierReturnShipBackPlace) =>
  `${needKey(place.lineId, place.lotId)} ${place.locationId}`;

/** A pile's field by its id, for the focus a refusal takes. */
const pileFieldId = (place: SupplierReturnShipBackPlace) =>
  `ship-back-${pileKey(place).replace(/\s+/g, '-')}`;

function needsOf(supplierReturn: SupplierReturnDetail): Need[] {
  return supplierReturn.lines.flatMap((line): Need[] =>
    line.lots.length > 0
      ? line.lots.map((lot) => ({
          key: needKey(line.id, lot.lotId),
          line,
          lotId: lot.lotId,
          lotCode: lot.code,
          quantity: lot.quantity,
        }))
      : [
          {
            key: needKey(line.id, null),
            line,
            lotId: null,
            lotCode: null,
            quantity: line.quantity,
          },
        ],
  );
}

/**
 * Where a need cannot leave whole, said before Ship back is pressed: none
 * of it on hand, or less than the return sends (the seventh board's Empty
 * and Partial). The server's on hand and its comparison, the same it
 * refuses Ship back by: the browser adds up nothing (ADR-025, ADR-055).
 */
function shortOf(need: Need, needs: SupplierReturnShipBackNeed[]) {
  const read = needs.find(
    (one) => one.lineId === need.line.id && one.lotId === need.lotId,
  );
  return read?.short ? { onHand: read.onHand } : null;
}

/**
 * Ship back (ADR-098, R3; the third board): the goods leave now. Each lot
 * from the shelves the server proposed, places marked not available first,
 * an expired lot and a place not available marked and taken, since this is
 * their way out; Choose shelves draws Ship's lot table to name others.
 * Carrier, tracking number and Collected by, each optional; Print the
 * paper; and one amber line, never a refusal, where the supplier's return
 * number is missing (10a), its Add it opening Edit at that field. Where the
 * organization ships nothing back without it, as the shelves' read says,
 * the line is red, the board's refusal, and Ship back stays off; refused
 * all the same, the switch turned on since the read, the red line shows
 * and focus goes to its Add it, the way to the field.
 *
 * What the dialog shows is what it sends: the shelves proposed go as the
 * shelves named, so a shelf changed since, or stock held meanwhile, is
 * refused with nothing moved (row 8), the shelves read again and focus on
 * Choose shelves. A return goes back once and whole (A3): where less is on
 * hand than it sends, it says so and links to Edit, and Ship back stays
 * off. Focus on Carrier as it opens (row 6).
 *
 * Keyed by the page on opening, so each opening starts afresh; what was
 * typed stays through a failed read and its Try again.
 */
export function ShipBackDialog({
  open,
  supplierReturn,
  canUpdate,
  onClose,
  onEdit,
  onShipped,
}: {
  open: boolean;
  supplierReturn: SupplierReturnDetail;
  /** orders.update: Add it and Edit open the return's Edit. */
  canUpdate: boolean;
  onClose: () => void;
  /**
   * Edit, over this dialog, at the field it names; `edited` once it is
   * saved and the return read again, for the shelves to be read again.
   */
  onEdit: (focusOn: 'quantity' | 'supplierNumber', edited: () => void) => void;
  /** The return as the server now holds it, waiting or closed. */
  onShipped: (shipped: SupplierReturnEnvelope) => Promise<void>;
}) {
  const intl = useIntl();
  const {
    data,
    error: readError,
    loading,
    reload,
  } = useResource<SupplierReturnShipBackEnvelope>(
    open ? `/supplier-returns/${supplierReturn.id}/ship-back` : null,
  );
  const places = data?.shipBack.places ?? null;
  const showSkeleton = useDelayedFlag(loading);

  // Shipped again after an undo, the details start from the undone ship
  // back's, kept on the return, to change or keep (review 15).
  const [carrier, setCarrier] = useState(supplierReturn.carrier ?? '');
  const [tracking, setTracking] = useState(supplierReturn.trackingNumber ?? '');
  const [collectedBy, setCollectedBy] = useState(
    supplierReturn.collectedBy ?? '',
  );
  /** What is typed for each pile once Choose shelves is pressed. */
  const [chosen, setChosen] = useState<Record<string, string> | null>(null);
  // A typed quantity's refusal, by its shelf's key, said at its field.
  const [typedErrors, setTypedErrors] = useState<Record<string, string>>({});
  const chooseButton = useRef<HTMLButtonElement>(null);
  const shelvesBox = useRef<HTMLDivElement>(null);
  const numberLine = useRef<HTMLDivElement>(null);
  const addIt = useRef<HTMLButtonElement>(null);

  const { submitting, error, errorCode, reset, submit } = useSubmit(
    async (shipped: SupplierReturnEnvelope) => {
      close();
      await onShipped(shipped);
    },
    {
      success: (shipped: SupplierReturnEnvelope) =>
        intl.formatMessage(
          {
            id: 'supplierReturns.shipBack.done',
            defaultMessage:
              '{status, select, closed {Shipped back. {number} is closed: every line asked for nothing.} other {Shipped back. {number} now waits for {supplier}.}}',
          },
          {
            status: shipped.supplierReturn.status,
            number: shipped.supplierReturn.number,
            supplier: shipped.supplierReturn.partnerName,
          },
        ),
    },
  );

  // Refused for the supplier's return number (10a): its line says so, not
  // a second one above the form, and focus goes to the way to the field.
  const numberRefused = hasCode(errorCode, 'supplier_return_number_needed');
  const numberNeeded =
    !supplierReturn.supplierReturnNumber &&
    ((data?.shipBack.shipBackNeedsSupplierReturnNumber ?? false) ||
      numberRefused);

  useFocusOnRefusal(
    error !== null && !submitting && !numberRefused,
    chosen !== null,
    chooseButton,
    shelvesBox,
  );
  useFocusWhen(canUpdate ? addIt : numberLine, numberRefused && !submitting);

  /** Edit over the dialog; the shelves read again for what it now sends. */
  const edit =
    (focusOn: 'quantity' | 'supplierNumber') =>
    (event: { currentTarget: HTMLElement }) =>
      openDialog(() => onEdit(focusOn, () => void reload()))(event);

  function close() {
    reset();
    onClose();
  }

  const needs = needsOf(supplierReturn);
  const pilesOf = (need: Need) =>
    (places ?? []).filter(
      (place) => place.lineId === need.line.id && place.lotId === need.lotId,
    );
  const shorts = places
    ? needs.flatMap((need) => {
        const short = shortOf(need, data?.shipBack.needs ?? []);
        return short ? [{ need, ...short }] : [];
      })
    : [];

  function startChoosing() {
    setTypedErrors({});
    setChosen(
      Object.fromEntries(
        (places ?? []).map((place) => [
          pileKey(place),
          isZero(place.quantity) ? '' : formatQuantity(place.quantity),
        ]),
      ),
    );
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!places) return;

    // The shelves as shown: chosen, else as proposed (row 8).
    const named = chosen
      ? Object.entries(chosen)
          .filter(([, typed]) => typed.trim() !== '')
          .flatMap(([key, typed]) => {
            // A shelf emptied since, gone from the shelves read again: the
            // server's sum says what is short.
            const place = places.find((pile) => pileKey(pile) === key);
            return place ? [{ place, quantity: toApiDecimal(typed) }] : [];
          })
      : places
          .filter((place) => !isZero(place.quantity))
          .map((place) => ({ place, quantity: place.quantity }));

    // Refused at its field, focus on the first (the design language's
    // "Refusals at their field"): a quantity that is not one; or, with
    // none typed, the first shelf's.
    const refused: Record<string, string> = Object.fromEntries(
      named
        .filter((one) => one.quantity === null)
        .map((one) => [pileKey(one.place), groupedNumberMessage()]),
    );
    if (named.length === 0 && places[0]) {
      refused[pileKey(places[0])] = intl.formatMessage({
        id: 'supplierReturns.shipBack.noneChosen',
        defaultMessage: 'Say how much leaves from at least one shelf.',
      });
    }
    setTypedErrors(refused);
    const first = places.find((place) => refused[pileKey(place)]);
    if (first) {
      document.getElementById(pileFieldId(first))?.focus();
      return;
    }

    void submit(async () => {
      try {
        return await api<SupplierReturnEnvelope>(
          `/supplier-returns/${supplierReturn.id}/ship-back`,
          {
            method: 'POST',
            body: JSON.stringify({
              places: named.map(({ place, quantity }) => ({
                lineId: place.lineId,
                lotId: place.lotId ?? undefined,
                locationId: place.locationId,
                quantity,
              })),
              // Each sent, an empty one clearing what an earlier ship
              // back, since undone, left.
              carrier: carrier.trim(),
              trackingNumber: tracking.trim(),
              collectedBy: collectedBy.trim(),
            }),
          },
        );
      } catch (caught) {
        // Nothing moved: the shelves as they now are.
        void reload();
        throw caught;
      }
    });
  }

  const shelf = (place: SupplierReturnShipBackPlace) => (
    <>
      <PlacePath place={place} />
      {!place.isAvailable && (
        <Chip
          label={intl.formatMessage({
            id: 'locations.notAvailable',
            defaultMessage: 'Not available',
          })}
          size="small"
          variant="outlined"
          sx={{ ml: 1 }}
        />
      )}
    </>
  );

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="md"
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage(
            {
              id: 'supplierReturns.shipBack.title',
              defaultMessage: 'Ship back · {number}',
            },
            { number: <Reference>{supplierReturn.number}</Reference> },
          )}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2}>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {intl.formatMessage({
                id: 'supplierReturns.shipBack.intro',
                defaultMessage:
                  'The goods are leaving now. This takes them out of stock.',
              })}
            </Typography>

            {error && !numberRefused && <FormError message={error} />}

            {readError && !places && (
              <Alert
                severity="error"
                action={
                  <Button
                    variant="text"
                    color="inherit"
                    onClick={() => void reload()}
                  >
                    {intl.formatMessage({
                      id: 'common.tryAgain',
                      defaultMessage: 'Try again',
                    })}
                  </Button>
                }
              >
                {intl.formatMessage(
                  {
                    id: 'supplierReturns.shipBack.readFailed',
                    defaultMessage:
                      'The shelves could not be read: {reason} Nothing was shipped back.',
                  },
                  { reason: readError },
                )}
              </Alert>
            )}

            {!places && !readError && showSkeleton && (
              <Stack spacing={1} aria-hidden>
                <Skeleton variant="text" />
                <Skeleton variant="text" />
                <Skeleton variant="text" width="60%" />
              </Stack>
            )}

            {places && !chosen && (
              <Proposed needs={needs} pilesOf={pilesOf} shelf={shelf} />
            )}

            {places && chosen && (
              <Stack ref={shelvesBox} spacing={3}>
                {supplierReturn.lines.map((line, index) => {
                  const lineNeeds = needs.filter((need) => need.line === line);
                  const piles = places.filter(
                    (place) => place.lineId === line.id,
                  );
                  return (
                    <Box
                      key={line.id}
                      component="section"
                      aria-label={line.sku}
                    >
                      <Typography sx={{ fontWeight: 600, mb: 1 }}>
                        <ItemNameCode name={line.description} code={line.sku} />
                      </Typography>
                      <LotPickTable
                        lots={piles.map((place) => ({
                          ...place,
                          code: place.lotCode,
                          expiry: place.expiresAt ? ('date' as const) : null,
                        }))}
                        keyOf={pileKey}
                        shelf={shelf}
                        values={chosen}
                        errors={typedErrors}
                        idOf={pileFieldId}
                        onChange={(key, value) => {
                          setChosen({ ...chosen, [key]: value });
                          setTypedErrors((current) => without(current, key));
                        }}
                        column={intl.formatMessage({
                          id: 'supplierReturns.shipBack.action',
                          defaultMessage: 'Ship back',
                        })}
                        fieldLabel={(place) =>
                          intl.formatMessage(
                            {
                              id: 'supplierReturns.shipBack.fieldLabel',
                              defaultMessage:
                                '{tracked, select, yes {Ship back lot {lot} from {shelf}} other {Ship back {sku} from {shelf}}}',
                            },
                            {
                              tracked: place.lotId ? 'yes' : 'no',
                              lot: place.code ?? '',
                              sku: line.sku,
                              shelf: placeName(place),
                            },
                          )
                        }
                        focusFirst={index === 0}
                        takesExpired
                      />
                      {lineNeeds.map((need) => (
                        <Typography
                          key={need.key}
                          variant="caption"
                          component="p"
                          sx={{ color: 'text.secondary', mt: 1 }}
                        >
                          {need.lotCode
                            ? intl.formatMessage(
                                {
                                  id: 'supplierReturns.shipBack.lotAddsUp',
                                  defaultMessage:
                                    'Lot {lot} must add up to {quantity}.',
                                },
                                {
                                  lot: need.lotCode,
                                  quantity: displayQuantity(need.quantity),
                                },
                              )
                            : intl.formatMessage(
                                {
                                  id: 'orders.ship.mustAddUp',
                                  defaultMessage: 'Must add up to {quantity}.',
                                },
                                { quantity: displayQuantity(need.quantity) },
                              )}
                        </Typography>
                      ))}
                    </Box>
                  );
                })}
              </Stack>
            )}

            {/* One button, Choose shelves and its way back, so focus
                stays on it as it turns. */}
            {places && (
              <Box>
                <Button
                  ref={chooseButton}
                  variant={chosen ? 'text' : 'outlined'}
                  size="small"
                  onClick={() => {
                    if (!chosen) return startChoosing();
                    setChosen(null);
                    setTypedErrors({});
                  }}
                >
                  {chosen
                    ? intl.formatMessage({
                        id: 'supplierReturns.shipBack.useProposed',
                        defaultMessage: 'Use the shelves proposed',
                      })
                    : intl.formatMessage({
                        id: 'supplierReturns.shipBack.chooseShelves',
                        defaultMessage: 'Choose shelves',
                      })}
                </Button>
              </Box>
            )}

            {shorts.map(({ need, onHand }) => (
              <Alert key={need.key} severity="warning">
                <Short
                  need={need}
                  onHand={onHand}
                  canUpdate={canUpdate}
                  onEdit={edit('quantity')}
                />
              </Alert>
            ))}

            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
                gap: 2,
              }}
            >
              <TextField
                id="ship-back-carrier"
                label={intl.formatMessage({
                  id: 'orders.ship.carrier',
                  defaultMessage: 'Carrier',
                })}
                autoFocus
                value={carrier}
                onChange={(event) => setCarrier(event.target.value)}
                helperText={intl.formatMessage({
                  id: 'supplierReturns.shipBack.optional',
                  defaultMessage: 'Optional',
                })}
                slotProps={{ htmlInput: { maxLength: 100 } }}
              />
              <TextField
                id="ship-back-tracking"
                label={intl.formatMessage({
                  id: 'orders.ship.tracking',
                  defaultMessage: 'Tracking number',
                })}
                value={tracking}
                onChange={(event) => setTracking(event.target.value)}
                helperText={intl.formatMessage({
                  id: 'supplierReturns.shipBack.tracking.help',
                  defaultMessage: 'Optional. Can be added later.',
                })}
                slotProps={{ htmlInput: { maxLength: 100 } }}
              />
              <TextField
                id="ship-back-collected-by"
                label={intl.formatMessage({
                  id: 'supplierReturns.collectedBy',
                  defaultMessage: 'Collected by',
                })}
                value={collectedBy}
                onChange={(event) => setCollectedBy(event.target.value)}
                helperText={intl.formatMessage({
                  id: 'supplierReturns.shipBack.collectedBy.help',
                  defaultMessage: 'Optional: the name on the signed paper.',
                })}
                slotProps={{ htmlInput: { maxLength: 100 } }}
              />
            </Box>

            {/* One amber line, never a refusal (10a); red where the
                organization ships nothing back without the number. */}
            {!supplierReturn.supplierReturnNumber && (
              <Alert
                ref={numberLine}
                tabIndex={-1}
                severity={numberNeeded ? 'error' : 'warning'}
              >
                {numberNeeded
                  ? intl.formatMessage(
                      {
                        id: 'supplierReturns.shipBack.numberNeeded',
                        defaultMessage:
                          '<b>Add the supplier’s return number first.</b> This organization ships nothing back without one.',
                      },
                      { b: (chunks: ReactNode[]) => <strong>{chunks}</strong> },
                    )
                  : intl.formatMessage(
                      {
                        id: 'supplierReturns.shipBack.noSupplierNumber',
                        defaultMessage:
                          '<b>No supplier’s return number yet.</b> Many suppliers refuse goods that arrive without one.',
                      },
                      { b: (chunks: ReactNode[]) => <strong>{chunks}</strong> },
                    )}
                {canUpdate && (
                  <Link
                    ref={addIt}
                    component="button"
                    type="button"
                    underline="always"
                    sx={{ ml: 0.5, verticalAlign: 'baseline' }}
                    // Edit over this dialog, focus back here as it closes.
                    onClick={edit('supplierNumber')}
                  >
                    {intl.formatMessage({
                      id: 'supplierReturns.shipBack.addIt',
                      defaultMessage: 'Add it',
                    })}
                  </Link>
                )}
              </Alert>
            )}
          </Stack>
        </DialogContent>

        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={intl.formatMessage({
            id: 'supplierReturns.shipBack.action',
            defaultMessage: 'Ship back',
          })}
          pendingLabel={intl.formatMessage({
            id: 'supplierReturns.shipBack.pending',
            defaultMessage: 'Shipping back…',
          })}
          // Off until the shelves are read, and where it can only fail.
          disabled={!places || shorts.length > 0 || numberNeeded}
        />
      </form>
    </Dialog>
  );
}

/**
 * The shelves proposed (the third board's table): each lot, or each item
 * without lots, and each shelf it leaves from, an expired lot and a place
 * marked not available said beside it.
 */
function Proposed({
  needs,
  pilesOf,
  shelf,
}: {
  needs: Need[];
  pilesOf: (need: Need) => SupplierReturnShipBackPlace[];
  shelf: (place: SupplierReturnShipBackPlace) => ReactNode;
}) {
  const intl = useIntl();
  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>
              {intl.formatMessage({
                id: 'supplierReturns.shipBack.itemAndLot',
                defaultMessage: 'Item and lot',
              })}
            </TableCell>
            <TableCell>
              {intl.formatMessage({
                id: 'supplierReturns.shipBack.from',
                defaultMessage: 'From',
              })}
            </TableCell>
            <TableCell align="right">
              {intl.formatMessage({
                id: 'inventory.quantity',
                defaultMessage: 'Quantity',
              })}
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {needs.flatMap((need) => {
            const piles = pilesOf(need);
            const leaving = piles.filter((pile) => !isZero(pile.quantity));
            const expired = piles.find((pile) => pile.expired);
            const item = (
              <TableCell rowSpan={Math.max(leaving.length, 1)}>
                <ItemNameCode
                  name={need.line.description}
                  code={need.line.sku}
                />
                {need.lotId && need.lotCode && (
                  <Box
                    sx={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      columnGap: 1,
                    }}
                  >
                    <LotLink id={need.lotId} code={need.lotCode} />
                    {expired && (
                      <ExpiryChip expiresAt={expired.expiresAt} expiry="date" />
                    )}
                  </Box>
                )}
              </TableCell>
            );
            if (leaving.length === 0) {
              return [
                <TableRow key={need.key}>
                  {item}
                  <TableCell />
                  <TableCell />
                </TableRow>,
              ];
            }
            return leaving.map((pile, index) => (
              <TableRow key={pileKey(pile)}>
                {index === 0 && item}
                <TableCell>{shelf(pile)}</TableCell>
                <TableCell align="right">
                  {displayQuantity(pile.quantity)}
                </TableCell>
              </TableRow>
            ));
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/**
 * A lot, or an item without lots, with less on hand than the return sends
 * (the seventh board's Empty and Partial): none, with the way to the lot;
 * or part, with Edit, since a return goes back whole (A3).
 */
function Short({
  need,
  onHand,
  canUpdate,
  onEdit,
}: {
  need: Need;
  onHand: string;
  canUpdate: boolean;
  onEdit: (event: { currentTarget: HTMLElement }) => void;
}) {
  const intl = useIntl();
  const what = {
    tracked: need.lotCode ? 'yes' : 'no',
    lot: need.lotCode ?? '',
    sku: need.line.sku,
  };
  if (isZero(onHand)) {
    return (
      <>
        {intl.formatMessage(
          {
            id: 'supplierReturns.shipBack.noneOnHand',
            defaultMessage:
              'None of {tracked, select, yes {lot {lot}} other {{sku}}} is on hand. It may have been shipped or written off since this return was raised.',
          },
          what,
        )}{' '}
        <Link
          component={RouterLink}
          to={
            need.lotId
              ? `/lots/${need.lotId}`
              : `/products/${need.line.productId}`
          }
          underline="always"
        >
          {need.lotId
            ? intl.formatMessage({
                id: 'supplierReturns.shipBack.seeLot',
                defaultMessage: 'See the lot',
              })
            : intl.formatMessage({
                id: 'supplierReturns.shipBack.seeItem',
                defaultMessage: 'See the item',
              })}
        </Link>
      </>
    );
  }
  return (
    <>
      {intl.formatMessage(
        {
          id: 'supplierReturns.shipBack.partOnHand',
          defaultMessage:
            'Only {onHand} of the {quantity} of {tracked, select, yes {lot {lot}} other {{sku}}} {count, select, one {is} other {are}} on hand. A return goes back whole: edit it to {onHand} first, then ship it back.',
        },
        {
          ...what,
          onHand: displayQuantity(onHand),
          quantity: displayQuantity(need.quantity),
          count: countOf(onHand),
        },
      )}
      {canUpdate && (
        <Link
          component="button"
          type="button"
          underline="always"
          sx={{ ml: 0.5, verticalAlign: 'baseline' }}
          onClick={onEdit}
        >
          {intl.formatMessage({
            id: 'supplierReturns.shipBack.editReturn',
            defaultMessage: 'Edit the return',
          })}
        </Link>
      )}
    </>
  );
}
