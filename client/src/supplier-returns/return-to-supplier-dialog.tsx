import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogContentText,
  DialogTitle,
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
import { type FormEvent, useState } from 'react';
import { useIntl } from 'react-intl';
import { useLocation, useNavigate } from 'react-router-dom';

import type {
  SupplierReturnableLine,
  SupplierReturnableLot,
  SupplierReturnablePurchase,
  SupplierReturnEnvelope,
} from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { ExpiryChip } from '../components/expiry-chip';
import { FormError } from '../components/form-error';
import { LotLink } from '../components/lot-link';
import { Reference } from '../components/reference';
import { intl as appIntl } from '../i18n/intl';
import { PlacePath } from '../inventory/place-path';
import { api } from '../lib/api';
import { isZero, sumDecimals, toScaled } from '../lib/decimal';
import {
  displayQuantity,
  formatMoney,
  NO_VALUE,
  SEPARATOR,
} from '../lib/format';
import { useResource } from '../lib/use-resource';
import { useSubmit } from '../lib/use-submit';
import {
  FIRST_TERMS,
  isMore,
  type LineTerms,
  noteHelp,
  otherNeedsNote,
  type RaiseBody,
  type RaiseLine,
  readQuantity,
  termsOf,
  without,
} from './raise-body';
import { CreditExpected, ItemNameCode, TermsFields } from './raise-parts';
import { useCreditPreview } from './use-credit-preview';

/** A line's own quantity field, or one lot's of a tracked line. */
const lineField = (line: SupplierReturnableLine) =>
  `return-quantity-${line.orderLineId}`;
const lotField = (line: SupplierReturnableLine, lotId: string) =>
  `return-quantity-${line.orderLineId}-${lotId}`;

/** What the dialog sends, and the fields that refused what was typed. */
interface Checked {
  body: RaiseBody | null;
  errors: Record<string, string>;
  /** The items with a quantity typed, whose terms are asked. */
  typed: Set<string>;
}

/**
 * Return to supplier… from a purchase (ADR-098, R1, R2; the second board,
 * left): only what the purchase received, each tracked line's lots with
 * how much came on this order, how much is on hand and where, and the
 * most that can still go, as the server sent it. Nothing leaves stock:
 * raising says what will go back, and why; Ship back moves it later.
 *
 * The dialog checks what is typed against the server's figures before
 * asking, each refusal at its field (ADR-025's exact sums, as Release's;
 * the server still decides), and the credit expected is the server's
 * preview (S3b), never a sum drawn here (ADR-055).
 */
export function ReturnToSupplierDialog({
  open,
  orderId,
  focusLotId,
  backTo,
  canSeePrices,
  onClose,
}: {
  open: boolean;
  orderId: string;
  /** From a lot's page: its field takes focus, the lot chosen. */
  focusLotId?: string;
  /**
   * Where the browser's Back lands once the return is raised, written in
   * place of the page's own address first: the purchase's Returns tab
   * (ADR-098's interaction table, row 2).
   */
  backTo?: string;
  /** orders.view_prices: the credit expected is asked and drawn. */
  canSeePrices: boolean;
  onClose: () => void;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const { state } = useLocation();
  const { data, error, reload } = useResource<{
    purchase: SupplierReturnablePurchase;
  }>(open ? `/supplier-returns/returnable/${orderId}` : null);
  const purchase = data?.purchase ?? null;

  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [terms, setTerms] = useState<Record<string, LineTerms>>({});
  const [supplierNumber, setSupplierNumber] = useState('');
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const {
    submitting,
    error: refusal,
    reset,
    submit,
  } = useSubmit<string>(
    (id) => {
      onClose();
      const opened = () =>
        navigate(`/supplier-returns/${id}`, { state: { raised: true } });
      // The page's own entry first, its Back kept (#341), then the return.
      void (backTo
        ? Promise.resolve(navigate(backTo, { replace: true, state })).then(
            opened,
          )
        : opened());
    },
    {
      success: intl.formatMessage({
        id: 'supplierReturns.raised',
        defaultMessage: 'Return raised. Ship it back when the goods leave.',
      }),
    },
  );

  const checked = purchase
    ? check(purchase, quantities, terms, supplierNumber, note)
    : null;
  // Asked only once what is typed reads as quantities (S3b).
  const credit = useCreditPreview(
    open && canSeePrices && checked?.body && !hasQuantityErrors(checked)
      ? checked.body
      : null,
  );

  function close() {
    if (submitting) return;
    reset();
    onClose();
  }

  function change(field: string, value: string) {
    setQuantities((current) => ({ ...current, [field]: value }));
    setErrors((current) => without(current, field));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!purchase || !checked) return;
    setErrors(checked.errors);
    const first = Object.keys(checked.errors)[0];
    if (first) {
      // The first refused field, in the dialog's order (#310).
      document.getElementById(first)?.focus();
      return;
    }
    void submit(async () => {
      const { supplierReturn } = await api<SupplierReturnEnvelope>(
        '/supplier-returns',
        { method: 'POST', body: JSON.stringify(checked.body) },
      );
      return supplierReturn.id;
    });
  }

  const lines = purchase?.lines ?? [];
  // Nothing on the purchase can go back: nothing received, or all of it on
  // returns already. Said, and Raise return stays off.
  const nothingCanGo =
    purchase !== null &&
    purchase !== undefined &&
    lines.every((line) => isZero(line.canStillGo));
  const firstField = focusLotId
    ? lines
        .filter((line) => line.lots.some((lot) => lot.lotId === focusLotId))
        .map((line) => lotField(line, focusLotId))[0]
    : lines.filter((line) => !isZero(line.canStillGo)).map(firstFieldOf)[0];

  return (
    <Dialog
      open={open}
      // Every way out held while it saves (finding 21).
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="md"
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage(
            {
              id: 'supplierReturns.raise.title',
              defaultMessage: 'Return to supplier · {order}',
            },
            {
              order: <Reference>{purchase?.orderNumber ?? ''}</Reference>,
            },
          )}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={3}>
            <DialogContentText>
              {intl.formatMessage(
                {
                  id: 'supplierReturns.raise.intro',
                  defaultMessage:
                    '{supplier}. Nothing leaves stock yet: this says what will go back, and why.',
                },
                { supplier: purchase?.partnerName ?? '' },
              )}
            </DialogContentText>

            {refusal && <FormError message={refusal} />}

            {nothingCanGo && (
              <Alert severity="info">
                {intl.formatMessage(
                  {
                    id: 'supplierReturns.raise.nothingCanGo',
                    defaultMessage:
                      'Nothing on {order} can go back now: nothing was received on it, or all of it is already on returns.',
                  },
                  { order: purchase!.orderNumber },
                )}
              </Alert>
            )}

            {!purchase && error && (
              <Alert
                severity="error"
                action={
                  <Button color="inherit" onClick={() => void reload()}>
                    {intl.formatMessage({
                      id: 'common.tryAgain',
                      defaultMessage: 'Try again',
                    })}
                  </Button>
                }
              >
                {error}
              </Alert>
            )}
            {!purchase && !error && <Skeleton height={160} />}

            {lines.map((line) => (
              <ReturnableLine
                key={line.orderLineId}
                line={line}
                quantities={quantities}
                errors={errors}
                terms={terms[line.orderLineId] ?? FIRST_TERMS}
                chosen={chosenLines(checked).has(line.variantId)}
                preview={credit.preview}
                canSeePrices={canSeePrices}
                firstField={firstField}
                onQuantity={change}
                onTerms={(next) => {
                  setTerms((current) => ({
                    ...current,
                    [line.orderLineId]: next,
                  }));
                  setErrors((current) =>
                    without(
                      without(current, `return-${line.orderLineId}-reason`),
                      `return-${line.orderLineId}-answer`,
                    ),
                  );
                }}
              />
            ))}

            {purchase && (
              <>
                <TextField
                  id="return-supplier-number"
                  label={intl.formatMessage({
                    id: 'supplierReturns.supplierReturnNumber',
                    defaultMessage: 'Supplier’s return number',
                  })}
                  value={supplierNumber}
                  onChange={(event) => setSupplierNumber(event.target.value)}
                  helperText={intl.formatMessage({
                    id: 'supplierReturns.supplierReturnNumber.help',
                    defaultMessage:
                      'Their own number for this return. Leave it empty and add it later.',
                  })}
                  slotProps={{ htmlInput: { maxLength: 100 } }}
                />
                <TextField
                  id="return-note"
                  label={intl.formatMessage({
                    id: 'inventory.note',
                    defaultMessage: 'Note',
                  })}
                  multiline
                  value={note}
                  onChange={(event) => {
                    setNote(event.target.value);
                    setErrors((current) => without(current, 'return-note'));
                  }}
                  error={!!errors['return-note']}
                  helperText={errors['return-note'] ?? noteHelp()}
                  slotProps={{ htmlInput: { maxLength: 1000 } }}
                />
                {canSeePrices && <CreditExpected {...credit} />}
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={close}
          disabled={!purchase || nothingCanGo}
          label={intl.formatMessage({
            id: 'supplierReturns.raise.action',
            defaultMessage: 'Raise return',
          })}
          pendingLabel={intl.formatMessage({
            id: 'orders.create.raising',
            defaultMessage: 'Raising…',
          })}
        />
      </form>
    </Dialog>
  );
}

/**
 * The lot stays in view while the table scrolls sideways on a phone, so
 * the field beside it says whose it is (review 7).
 */
const PINNED = {
  position: 'sticky',
  left: 0,
  zIndex: 1,
  bgcolor: 'background.paper',
} as const;

/** One received line: what came, what can still go, and how much goes. */
function ReturnableLine({
  line,
  quantities,
  errors,
  terms,
  chosen,
  preview,
  canSeePrices,
  firstField,
  onQuantity,
  onTerms,
}: {
  line: SupplierReturnableLine;
  quantities: Record<string, string>;
  errors: Record<string, string>;
  terms: LineTerms;
  chosen: boolean;
  preview: ReturnType<typeof useCreditPreview>['preview'];
  canSeePrices: boolean;
  firstField: string | undefined;
  onQuantity: (field: string, value: string) => void;
  onTerms: (terms: LineTerms) => void;
}) {
  const intl = useIntl();
  const allGone = isZero(line.canStillGo);
  const seesPlaces = line.lots.some((lot) =>
    lot.places.some((place) => place.locationName !== null),
  );
  const amount = preview?.lines.find((row) => row.variantId === line.variantId);

  return (
    <Box component="section" aria-label={line.sku}>
      <Typography sx={{ fontWeight: 600 }}>
        <ItemNameCode name={line.description} code={line.sku} />
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
        {allGone
          ? intl.formatMessage(
              {
                id: 'supplierReturns.raise.allReturned',
                defaultMessage: '{received} received. All returned.',
              },
              { received: displayQuantity(line.received) },
            )
          : intl.formatMessage(
              {
                id: 'supplierReturns.raise.lineFigures',
                defaultMessage:
                  '{received} received, {onReturns} already on returns, {canStillGo} can still go',
              },
              {
                received: displayQuantity(line.received),
                onReturns: displayQuantity(line.onReturns),
                canStillGo: displayQuantity(line.canStillGo),
              },
            )}
      </Typography>

      {!allGone && !line.tracksLots && (
        <TextField
          id={lineField(line)}
          label={intl.formatMessage(
            {
              id: 'supplierReturns.raise.return',
              defaultMessage: 'Return {sku}',
            },
            { sku: line.sku },
          )}
          autoFocus={firstField === lineField(line)}
          value={quantities[lineField(line)] ?? ''}
          onChange={(event) => onQuantity(lineField(line), event.target.value)}
          error={!!errors[lineField(line)]}
          helperText={errors[lineField(line)]}
          slotProps={{ htmlInput: { inputMode: 'decimal' } }}
          sx={{ maxWidth: { sm: '50%' } }}
        />
      )}

      {!allGone && line.tracksLots && (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={PINNED}>
                  {intl.formatMessage({
                    id: 'inventory.lot',
                    defaultMessage: 'Lot',
                  })}
                </TableCell>
                <TableCell>
                  {intl.formatMessage({
                    id: 'supplierReturns.raise.returnColumn',
                    defaultMessage: 'Return',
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
                    id: 'supplierReturns.raise.came',
                    defaultMessage: 'Came on this order',
                  })}
                </TableCell>
                <TableCell align="right">
                  {intl.formatMessage({
                    id: 'supplierReturns.raise.onHand',
                    defaultMessage: 'On hand now',
                  })}
                </TableCell>
                {seesPlaces && (
                  <TableCell>
                    {intl.formatMessage({
                      id: 'supplierReturns.raise.where',
                      defaultMessage: 'Where',
                    })}
                  </TableCell>
                )}
              </TableRow>
            </TableHead>
            <TableBody>
              {line.lots.map((lot) => {
                const field = lotField(line, lot.lotId);
                return (
                  <TableRow key={lot.lotId}>
                    <TableCell sx={PINNED}>
                      <LotLink id={lot.lotId} code={lot.code} />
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
                    </TableCell>
                    <TableCell sx={{ minWidth: '13rem' }}>
                      <TextField
                        id={field}
                        label={intl.formatMessage(
                          {
                            id: 'supplierReturns.raise.returnLot',
                            defaultMessage: 'Return from lot {code}',
                          },
                          { code: lot.code },
                        )}
                        autoFocus={firstField === field}
                        value={quantities[field] ?? ''}
                        onChange={(event) =>
                          onQuantity(field, event.target.value)
                        }
                        error={!!errors[field]}
                        helperText={errors[field]}
                        slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                      />
                    </TableCell>
                    <TableCell>
                      {/* An expired lot marked as everywhere else, since
                          it goes back first (review 44). */}
                      {lot.expiresAt ? (
                        <ExpiryChip expiresAt={lot.expiresAt} expiry="date" />
                      ) : (
                        NO_VALUE
                      )}
                    </TableCell>
                    <TableCell align="right">
                      {displayQuantity(lot.came)}
                    </TableCell>
                    <TableCell align="right">
                      {displayQuantity(lot.onHand)}
                    </TableCell>
                    {seesPlaces && (
                      <TableCell>
                        {lot.places.map((place) => (
                          <Typography
                            key={place.locationId}
                            variant="body2"
                            component="div"
                          >
                            <PlacePath place={place} />
                            {SEPARATOR}
                            {displayQuantity(place.quantity)}
                            {!place.isAvailable && (
                              <Typography
                                component="span"
                                variant="caption"
                                sx={{ color: 'text.secondary', ml: 0.5 }}
                              >
                                {intl.formatMessage({
                                  id: 'supplierReturns.raise.notAvailable',
                                  defaultMessage: 'Not available',
                                })}
                              </Typography>
                            )}
                          </Typography>
                        ))}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {chosen && (
        <Stack spacing={1} sx={{ mt: 2 }}>
          <TermsFields
            idPrefix={`return-${line.orderLineId}`}
            label={line.sku}
            terms={terms}
            errors={errors}
            onChange={onTerms}
          />
          {canSeePrices && amount && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {amount.amount === null
                ? intl.formatMessage({
                    id: 'supplierReturns.raise.unpriced',
                    defaultMessage:
                      'No price on the line, so no credit expected.',
                  })
                : intl.formatMessage(
                    {
                      id: 'supplierReturns.raise.lineAmount',
                      defaultMessage:
                        '{amount}, at {price} each, the line’s price',
                    },
                    {
                      amount: formatMoney(amount.amount, amount.currency),
                      price: formatMoney(amount.unitPrice, amount.currency),
                    },
                  )}
            </Typography>
          )}
        </Stack>
      )}
    </Box>
  );
}

function hasQuantityErrors(checked: Checked): boolean {
  return Object.keys(checked.errors).some((field) =>
    field.startsWith('return-quantity-'),
  );
}

/**
 * A line's first field, its first lot's or its own: where the dialog opens
 * and where "nothing typed" is said, the two never apart.
 */
function firstFieldOf(line: SupplierReturnableLine): string {
  return line.tracksLots && line.lots[0]
    ? lotField(line, line.lots[0].lotId)
    : lineField(line);
}

function chosenLines(checked: Checked | null): Set<string> {
  return checked?.typed ?? new Set();
}

/**
 * What is typed, read as raising takes it, and each field that cannot be
 * sent: a quantity that is not one, more than can still go, more of a lot
 * of a lot than can still go of it; nothing at all; Other with no note.
 */
function check(
  purchase: SupplierReturnablePurchase,
  quantities: Record<string, string>,
  terms: Record<string, LineTerms>,
  supplierNumber: string,
  note: string,
): Checked {
  const errors: Record<string, string> = {};
  const lines: RaiseLine[] = [];
  const typed = new Set<string>();
  const words = intlWords();

  for (const line of purchase.lines) {
    // Asked of a line once a quantity is typed for it; until both are
    // chosen it is left out of what is sent, refused at each field.
    const asked = termsOf(
      terms[line.orderLineId] ?? FIRST_TERMS,
      `return-${line.orderLineId}`,
    );
    if (!line.tracksLots) {
      const field = lineField(line);
      const { value, error } = readQuantity(quantities[field] ?? '');
      if (error) errors[field] = error;
      else if (value && isMore(value, line.canStillGo)) {
        errors[field] = words.moreThanCanGo(line, purchase.orderNumber);
      }
      if (value) {
        typed.add(line.variantId);
        Object.assign(errors, asked.errors);
        if (asked.chosen) {
          lines.push({
            variantId: line.variantId,
            quantity: value,
            ...asked.chosen,
          });
        }
      }
      continue;
    }
    const lots: { lotId: string; quantity: string }[] = [];
    for (const lot of line.lots) {
      const field = lotField(line, lot.lotId);
      const { value, error } = readQuantity(quantities[field] ?? '');
      if (error) errors[field] = error;
      else if (value && isMore(value, lot.canStillGo)) {
        errors[field] = words.moreOfLotThanCanGo(lot, purchase.orderNumber);
      }
      if (value) lots.push({ lotId: lot.lotId, quantity: value });
    }
    if (lots.length === 0) continue;
    // Only a check before asking, never shown (ADR-025's exact sum).
    const total = sumDecimals(lots.map((lot) => lot.quantity));
    const limit = toScaled(line.canStillGo);
    if (total !== null && limit !== null && total > limit) {
      errors[lotField(line, lots[0]!.lotId)] ??= words.moreThanCanGo(
        line,
        purchase.orderNumber,
      );
    }
    typed.add(line.variantId);
    Object.assign(errors, asked.errors);
    if (asked.chosen) {
      lines.push({ variantId: line.variantId, lots, ...asked.chosen });
    }
  }

  if (typed.size === 0 && Object.keys(errors).length === 0) {
    const first = purchase.lines.find((line) => !isZero(line.canStillGo));
    if (first) errors[firstFieldOf(first)] = words.nothing();
  }
  const noteNeeded = otherNeedsNote(
    lines.map((line) => line.reason),
    note,
  );
  if (noteNeeded) errors['return-note'] = noteNeeded;

  return {
    body:
      lines.length === 0
        ? null
        : {
            orderId: purchase.orderId,
            ...(supplierNumber.trim() && {
              supplierReturnNumber: supplierNumber.trim(),
            }),
            ...(note.trim() && { note: note.trim() }),
            lines,
          },
    errors,
    typed,
  };
}

/** The refusals the dialog says before asking, the server's own words. */
function intlWords() {
  const intl = appIntl();
  return {
    moreThanCanGo: (line: SupplierReturnableLine, order: string) =>
      intl.formatMessage(
        {
          id: 'supplierReturns.raise.moreThanCanGo',
          defaultMessage:
            '{left, select, 0 {No more of {sku} can go back on {order}.} other {Only {left} more of {sku} can go back on {order}.}} {received} {received, select, 1 {was} other {were}} received and {onReturns} {onReturns, select, 1 {is} other {are}} already on returns.',
        },
        {
          sku: line.sku,
          order,
          left: displayQuantity(line.canStillGo),
          received: displayQuantity(line.received),
          onReturns: displayQuantity(line.onReturns),
        },
      ),
    moreOfLotThanCanGo: (lot: SupplierReturnableLot, order: string) =>
      intl.formatMessage(
        {
          id: 'supplierReturns.raise.moreOfLotThanCanGo',
          defaultMessage:
            '{left, select, 0 {No more of lot {lot} can go back on {order}.} other {Only {left} more of lot {lot} can go back on {order}.}} {came} came on it and {onReturns} {onReturns, select, 1 {is} other {are}} already on returns.',
        },
        {
          lot: lot.code,
          order,
          left: displayQuantity(lot.canStillGo),
          came: displayQuantity(lot.came),
          onReturns: displayQuantity(lot.onReturns),
        },
      ),
    nothing: () =>
      intl.formatMessage({
        id: 'supplierReturns.raise.nothing',
        defaultMessage: 'Say how much of at least one item goes back.',
      }),
  };
}
