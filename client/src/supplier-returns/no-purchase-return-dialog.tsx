import {
  Dialog,
  DialogContent,
  DialogContentText,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { type FormEvent, useState } from 'react';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';

import type { SupplierReturnEnvelope } from '../api/types.gen';
import { CurrencyField } from '../components/currency-field';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { PartnerPicker } from '../components/partner-picker';
import { Reference } from '../components/reference';
import { VariantPicker } from '../components/variant-picker';
import { useItemLots } from '../inventory/lot-input';
import { api } from '../lib/api';
import { toApiDecimal } from '../lib/format';
import { useFormCheck } from '../lib/use-form-check';
import { usePartners } from '../lib/use-partners';
import { useSubmit } from '../lib/use-submit';
import { useVariants } from '../lib/use-variants';
import {
  FIRST_TERMS,
  type LineTerms,
  noteHelp,
  otherNeedsNote,
  type RaiseBody,
  readQuantity,
  termsOf,
} from './raise-body';
import { CreditExpected, ItemNameCode, TermsFields } from './raise-parts';
import { useCreditPreview } from './use-credit-preview';

/** The item a way in brings, and its lot where it tracks lots. */
export interface ReturnedItem {
  variantId: string;
  sku: string;
  name: string;
  tracksLots: boolean;
  lot?: { id: string; code: string };
}

type Field =
  | 'supplier'
  | 'item'
  | 'lot'
  | 'quantity'
  | 'price'
  | 'currency'
  | 'reason'
  | 'answer'
  | 'note';

/**
 * Each field's id, in the dialog's order: the first refused takes focus,
 * the picker's input by the picker's id (useFormCheck).
 */
const FIELD_ID: Record<Field, string> = {
  supplier: 'no-purchase-supplier',
  item: 'no-purchase-item',
  lot: 'no-purchase-lot',
  quantity: 'no-purchase-quantity',
  price: 'no-purchase-price',
  currency: 'no-purchase-currency',
  reason: 'no-purchase-reason',
  answer: 'no-purchase-answer',
  note: 'no-purchase-note',
};

/**
 * Return to supplier… with no purchase (ADR-098, 2b; the second board,
 * right): for stock that came with no order here, goods received by hand
 * beyond an order, or loaded from an older system. The supplier is chosen,
 * whoever the stock's receipt names first where there is one (ADR-094),
 * then the suppliers, the rest folded (ADR-026, amended for #818, R7);
 * the limit is what is on hand, which the server holds it to; and the
 * price for the credit expected is typed, or left empty. It checks itself
 * through useFormCheck, a missing supplier marked on the picker (R10).
 * Drawn only while it is open, by whoever opens it.
 */
export function NoPurchaseReturnDialog({
  item,
  suggestedPartnerId,
  canSeePrices,
  onClose,
}: {
  /** The item a lot's page or a Stock row brings; none from Returns. */
  item?: ReturnedItem;
  /** Whom the stock's receipt names, offered first. */
  suggestedPartnerId?: string | null;
  canSeePrices: boolean;
  onClose: () => void;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const { partners, answered } = usePartners(true);
  const { variants, answered: variantsAnswered, failed } = useVariants(!item);

  const [partnerId, setPartnerId] = useState(suggestedPartnerId ?? '');
  const [variantId, setVariantId] = useState(item?.variantId ?? '');
  const [lotId, setLotId] = useState(item?.lot?.id ?? '');
  const [quantity, setQuantity] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [currency, setCurrency] = useState('');
  const [terms, setTerms] = useState<LineTerms>(FIRST_TERMS);
  const [supplierNumber, setSupplierNumber] = useState('');
  const [note, setNote] = useState('');
  const fields = useFormCheck(FIELD_ID);
  const errors = fields.messages;

  const chosen = variants.find((variant) => variant.id === variantId);
  const tracksLots = item ? item.tracksLots : (chosen?.tracksLots ?? false);
  const { lots } = useItemLots(
    tracksLots && !item?.lot ? variantId || null : null,
  );

  // Retired partners left out, but for whoever the receipt names, which
  // the picker puts above the suppliers.
  const suppliers = partners.filter(
    (partner) => partner.isActive || partner.id === suggestedPartnerId,
  );

  const {
    submitting,
    error: refusal,
    reset,
    submit,
  } = useSubmit<string>(
    (id) => {
      onClose();
      void navigate(`/supplier-returns/${id}`, { state: { raised: true } });
    },
    {
      success: intl.formatMessage({
        id: 'supplierReturns.raised',
        defaultMessage: 'Return raised. Ship it back when the goods leave.',
      }),
    },
  );

  const read = readQuantity(quantity);
  const asked = termsOf(terms, 'no-purchase');
  const price = unitPrice.trim() === '' ? null : toApiDecimal(unitPrice);
  const body: RaiseBody | null =
    partnerId &&
    variantId &&
    read.value &&
    (!tracksLots || lotId) &&
    asked.chosen
      ? {
          partnerId,
          ...(supplierNumber.trim() && {
            supplierReturnNumber: supplierNumber.trim(),
          }),
          ...(note.trim() && { note: note.trim() }),
          lines: [
            {
              variantId,
              ...(tracksLots
                ? { lots: [{ lotId, quantity: read.value }] }
                : { quantity: read.value }),
              ...asked.chosen,
              ...(price && currency && { unitPrice: price, currency }),
            },
          ],
        }
      : null;
  const credit = useCreditPreview(canSeePrices ? body : null);

  function close() {
    if (submitting) return;
    reset();
    onClose();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found: Partial<Record<Field, string>> = {};
    if (!partnerId) {
      found.supplier = intl.formatMessage({
        id: 'supplierReturns.noPurchase.supplierMissing',
        defaultMessage: 'Choose the supplier the goods go back to.',
      });
    }
    if (!variantId) {
      found.item = intl.formatMessage({
        id: 'supplierReturns.noPurchase.itemMissing',
        defaultMessage: 'Choose the item that goes back.',
      });
    }
    if (variantId && tracksLots && !lotId) {
      found.lot = intl.formatMessage({
        id: 'supplierReturns.noPurchase.lotMissing',
        defaultMessage: 'Choose the lot that goes back.',
      });
    }
    if (read.error) found.quantity = read.error;
    else if (!read.value) {
      found.quantity = intl.formatMessage({
        id: 'inventory.receive.quantityMissing',
        defaultMessage: 'Type a quantity.',
      });
    }
    if (unitPrice.trim() !== '' && price === null) {
      found.price = intl.formatMessage({
        id: 'supplierReturns.noPurchase.priceInvalid',
        defaultMessage:
          'Type the price as a number, such as 5.00, or leave it empty.',
      });
    }
    if (price && !currency) {
      found.currency = intl.formatMessage({
        id: 'supplierReturns.noPurchase.currencyMissing',
        defaultMessage: 'Give the price’s currency, such as CAD.',
      });
    }
    if (asked.errors[FIELD_ID.reason]) {
      found.reason = asked.errors[FIELD_ID.reason];
    }
    if (asked.errors[FIELD_ID.answer]) {
      found.answer = asked.errors[FIELD_ID.answer];
    }
    const noteNeeded = otherNeedsNote([terms.reason], note);
    if (noteNeeded) found.note = noteNeeded;
    if (!fields.check(found)) return;
    void submit(async () => {
      const { supplierReturn } = await api<SupplierReturnEnvelope>(
        '/supplier-returns',
        { method: 'POST', body: JSON.stringify(body) },
      );
      return supplierReturn.id;
    });
  }

  return (
    <Dialog
      open
      // Every way out held while it saves (finding 21).
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="sm"
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage({
            id: 'supplierReturns.noPurchase.title',
            defaultMessage: 'Return to supplier · no purchase order',
          })}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2.5}>
            <DialogContentText>
              {intl.formatMessage({
                id: 'supplierReturns.noPurchase.intro',
                defaultMessage:
                  'For stock that came with no order here. Nothing leaves stock yet.',
              })}
            </DialogContentText>

            {refusal && <FormError message={refusal} />}

            <PartnerPicker
              id={FIELD_ID.supplier}
              label={intl.formatMessage({
                id: 'supplierReturns.supplier',
                defaultMessage: 'Supplier',
              })}
              options={suppliers}
              loading={!answered}
              first="supplier"
              suggested={suggestedPartnerId ?? undefined}
              value={partnerId}
              onChange={(next) => {
                setPartnerId(next);
                fields.clear('supplier');
              }}
              required
              error={!!errors.supplier}
              helperText={
                errors.supplier ??
                (suggestedPartnerId
                  ? intl.formatMessage({
                      id: 'supplierReturns.noPurchase.supplierFirst',
                      defaultMessage:
                        'First in the list: whoever this stock was received from.',
                    })
                  : undefined)
              }
            />

            {item ? (
              <Stack spacing={0.5}>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {intl.formatMessage({
                    id: 'inventory.item',
                    defaultMessage: 'Item',
                  })}
                </Typography>
                <Typography>
                  <ItemNameCode name={item.name} code={item.sku} />
                </Typography>
                {item.lot && (
                  <Typography variant="body2">
                    {intl.formatMessage(
                      {
                        id: 'inventory.lot.title',
                        defaultMessage: 'Lot {code}',
                      },
                      { code: <Reference>{item.lot.code}</Reference> },
                    )}
                  </Typography>
                )}
              </Stack>
            ) : (
              <VariantPicker
                id={FIELD_ID.item}
                label={intl.formatMessage({
                  id: 'inventory.item',
                  defaultMessage: 'Item',
                })}
                options={variants}
                loading={!variantsAnswered}
                failed={failed}
                value={variantId}
                onChange={(next) => {
                  setVariantId(next);
                  setLotId('');
                  fields.clear('item');
                }}
                required
                autoFocus
                error={!!errors.item}
                helperText={errors.item}
              />
            )}

            {tracksLots && !item?.lot && variantId && (
              <TextField
                id={FIELD_ID.lot}
                select
                label={intl.formatMessage({
                  id: 'inventory.lot',
                  defaultMessage: 'Lot',
                })}
                value={lotId}
                onChange={(event) => {
                  setLotId(event.target.value);
                  fields.clear('lot');
                }}
                error={!!errors.lot}
                helperText={errors.lot}
              >
                {lots.map((lot) => (
                  <MenuItem key={lot.id} value={lot.id}>
                    {lot.code}
                  </MenuItem>
                ))}
              </TextField>
            )}

            <TextField
              id={FIELD_ID.quantity}
              label={intl.formatMessage({
                id: 'inventory.quantity',
                defaultMessage: 'Quantity',
              })}
              autoFocus={!!item}
              value={quantity}
              onChange={(event) => {
                setQuantity(event.target.value);
                fields.clear('quantity');
              }}
              error={!!errors.quantity}
              helperText={
                errors.quantity ??
                intl.formatMessage({
                  id: 'supplierReturns.noPurchase.quantity.help',
                  defaultMessage: 'Up to what is on hand.',
                })
              }
              slotProps={{ htmlInput: { inputMode: 'decimal' } }}
            />

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                id={FIELD_ID.price}
                fullWidth
                label={intl.formatMessage({
                  id: 'supplierReturns.noPurchase.unitPrice',
                  defaultMessage: 'Unit price',
                })}
                value={unitPrice}
                onChange={(event) => {
                  setUnitPrice(event.target.value);
                  fields.clear('price');
                }}
                error={!!errors.price}
                helperText={
                  errors.price ??
                  intl.formatMessage({
                    id: 'supplierReturns.noPurchase.unitPrice.help',
                    defaultMessage:
                      'For the credit expected. Empty if none was agreed.',
                  })
                }
                slotProps={{ htmlInput: { inputMode: 'decimal' } }}
              />
              <CurrencyField
                id={FIELD_ID.currency}
                fullWidth
                value={currency}
                onChange={(next) => {
                  setCurrency(next);
                  fields.clear('currency');
                }}
                error={!!errors.currency}
                helperText={errors.currency}
              />
            </Stack>

            <TermsFields
              idPrefix="no-purchase"
              label={item?.sku ?? chosen?.sku ?? ''}
              terms={terms}
              errors={{
                ...(errors.reason && { [FIELD_ID.reason]: errors.reason }),
                ...(errors.answer && { [FIELD_ID.answer]: errors.answer }),
              }}
              onChange={(next) => {
                setTerms(next);
                fields.clear('reason', 'answer');
              }}
            />

            {canSeePrices && <CreditExpected {...credit} />}

            <TextField
              id="no-purchase-supplier-number"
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
              id={FIELD_ID.note}
              label={intl.formatMessage({
                id: 'inventory.note',
                defaultMessage: 'Note',
              })}
              multiline
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                fields.clear('note');
              }}
              error={!!errors.note}
              helperText={errors.note ?? noteHelp()}
              slotProps={{ htmlInput: { maxLength: 1000 } }}
            />
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={close}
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
