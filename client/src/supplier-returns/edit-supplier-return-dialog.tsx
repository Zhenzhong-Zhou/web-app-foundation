import {
  Box,
  Dialog,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { type FormEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import type {
  SupplierReturnDetail,
  SupplierReturnLine,
} from '../api/types.gen';
import { CurrencyField } from '../components/currency-field';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { api } from '../lib/api';
import { formatQuantity, toApiDecimal } from '../lib/format';
import { useSubmit } from '../lib/use-submit';
import {
  type ChosenTerms,
  noteHelp,
  otherNeedsNote,
  type RaiseLine,
  readQuantity,
} from './raise-body';
import { ItemNameCode, TermsFields } from './raise-parts';

const lineField = (line: SupplierReturnLine) => `edit-quantity-${line.id}`;
const lotField = (line: SupplierReturnLine, lotId: string) =>
  `edit-quantity-${line.id}-${lotId}`;

/**
 * Edit, while a return is open (ADR-098, A3): its supplier's number, its
 * note, and each line's quantities, reason and answer wanted, a typed
 * price where it has no purchase. A line emptied leaves the return; its
 * purchase or supplier never changes, a different one being a different
 * return. The server holds the lines to what may still go back, as when
 * raised, and its refusal is said above the form.
 */
export function EditSupplierReturnDialog({
  open,
  supplierReturn,
  onClose,
  onSaved,
  focusOn = 'quantity',
}: {
  open: boolean;
  supplierReturn: SupplierReturnDetail;
  onClose: () => void;
  onSaved: () => Promise<void>;
  /**
   * Where it opens: the first quantity, or the supplier's return number,
   * which Ship back's amber line asks for (ADR-098, 10a).
   */
  focusOn?: 'quantity' | 'supplierNumber';
}) {
  const intl = useIntl();
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      supplierReturn.lines.flatMap((line) =>
        line.lots.length > 0
          ? line.lots.map((lot) => [
              lotField(line, lot.lotId),
              formatQuantity(lot.quantity),
            ])
          : [[lineField(line), formatQuantity(line.quantity)]],
      ),
    ),
  );
  // A line on the return has both chosen already, and keeps them.
  const [terms, setTerms] = useState<Record<string, ChosenTerms>>(() =>
    Object.fromEntries(
      supplierReturn.lines.map((line) => [
        line.id,
        { reason: line.reason, answerWanted: line.answerWanted },
      ]),
    ),
  );
  const [prices, setPrices] = useState<
    Record<string, { unitPrice: string; currency: string }>
  >(() =>
    Object.fromEntries(
      supplierReturn.lines.map((line) => [
        line.id,
        {
          unitPrice: line.unitPrice ? formatQuantity(line.unitPrice) : '',
          currency: line.currency ?? '',
        },
      ]),
    ),
  );
  const [supplierNumber, setSupplierNumber] = useState(
    supplierReturn.supplierReturnNumber ?? '',
  );
  const [note, setNote] = useState(supplierReturn.note ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});

  // A typed price is a return with no purchase's, and only shown to
  // whoever may see prices (ADR-080).
  const typesPrices = supplierReturn.orderId === null;

  const { submitting, error, reset, submit } = useSubmit(
    async () => {
      close();
      await onSaved();
    },
    {
      success: intl.formatMessage(
        { id: 'supplierReturns.saved', defaultMessage: '{number} saved' },
        { number: supplierReturn.number },
      ),
    },
  );

  function close() {
    reset();
    onClose();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    const lines: RaiseLine[] = [];

    for (const line of supplierReturn.lines) {
      const price = prices[line.id]!;
      const priced =
        typesPrices && line.unitPrice !== undefined && price.unitPrice.trim()
          ? toApiDecimal(price.unitPrice)
          : null;
      const pricing =
        typesPrices && priced && price.currency
          ? { unitPrice: priced, currency: price.currency }
          : {};
      const lineTerms = terms[line.id]!;
      if (line.lots.length > 0) {
        const lots: { lotId: string; quantity: string }[] = [];
        for (const lot of line.lots) {
          const field = lotField(line, lot.lotId);
          const { value, error: wrong } = readQuantity(quantities[field] ?? '');
          if (wrong) found[field] = wrong;
          if (value) lots.push({ lotId: lot.lotId, quantity: value });
        }
        if (lots.length > 0) {
          lines.push({
            variantId: line.variantId,
            lots,
            ...lineTerms,
            ...pricing,
          });
        }
        continue;
      }
      const field = lineField(line);
      const { value, error: wrong } = readQuantity(quantities[field] ?? '');
      if (wrong) found[field] = wrong;
      if (value) {
        lines.push({
          variantId: line.variantId,
          quantity: value,
          ...lineTerms,
          ...pricing,
        });
      }
    }

    const firstLine = supplierReturn.lines[0]!;
    const firstField =
      firstLine.lots.length > 0
        ? lotField(firstLine, firstLine.lots[0]!.lotId)
        : lineField(firstLine);
    if (lines.length === 0 && Object.keys(found).length === 0) {
      found[firstField] = intl.formatMessage({
        id: 'supplierReturns.edit.keepOne',
        defaultMessage:
          'Keep at least one line on the return, or cancel the return.',
      });
    }
    const noteNeeded = otherNeedsNote(
      lines.map((line) => line.reason),
      note,
    );
    if (noteNeeded) found['edit-note'] = noteNeeded;
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }

    void submit(() =>
      api(`/supplier-returns/${supplierReturn.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          supplierReturnNumber: supplierNumber.trim(),
          note: note.trim(),
          lines,
        }),
      }),
    );
  }

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="sm"
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage(
            {
              id: 'supplierReturns.edit.title',
              defaultMessage: 'Edit {number}',
            },
            { number: <Reference>{supplierReturn.number}</Reference> },
          )}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={3}>
            {error && <FormError message={error} />}

            {supplierReturn.lines.map((line, index) => (
              <Box key={line.id} component="section" aria-label={line.sku}>
                <Typography sx={{ fontWeight: 600, mb: 1 }}>
                  <ItemNameCode name={line.description} code={line.sku} />
                </Typography>
                <Stack spacing={2}>
                  {(line.lots.length > 0
                    ? line.lots.map((lot) => ({
                        field: lotField(line, lot.lotId),
                        label: intl.formatMessage(
                          {
                            id: 'supplierReturns.raise.returnLot',
                            defaultMessage: 'Return from lot {code}',
                          },
                          { code: lot.code },
                        ),
                      }))
                    : [
                        {
                          field: lineField(line),
                          label: intl.formatMessage(
                            {
                              id: 'supplierReturns.raise.return',
                              defaultMessage: 'Return {sku}',
                            },
                            { sku: line.sku },
                          ),
                        },
                      ]
                  ).map(({ field, label }, fieldIndex) => (
                    <TextField
                      key={field}
                      id={field}
                      label={label}
                      autoFocus={
                        focusOn === 'quantity' &&
                        index === 0 &&
                        fieldIndex === 0
                      }
                      value={quantities[field] ?? ''}
                      onChange={(event) =>
                        setQuantities((current) => ({
                          ...current,
                          [field]: event.target.value,
                        }))
                      }
                      error={!!errors[field]}
                      helperText={
                        errors[field] ??
                        intl.formatMessage({
                          id: 'supplierReturns.edit.quantity.help',
                          defaultMessage: 'Empty takes it off the return.',
                        })
                      }
                      slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                    />
                  ))}
                  <TermsFields
                    idPrefix={`edit-${line.id}`}
                    label={line.sku}
                    terms={terms[line.id]!}
                    onChange={({ reason, answerWanted }) => {
                      if (!reason || !answerWanted) return;
                      setTerms((current) => ({
                        ...current,
                        [line.id]: { reason, answerWanted },
                      }));
                    }}
                  />
                  {typesPrices && line.unitPrice !== undefined && (
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <TextField
                        id={`edit-price-${line.id}`}
                        fullWidth
                        label={intl.formatMessage({
                          id: 'supplierReturns.noPurchase.unitPrice',
                          defaultMessage: 'Unit price',
                        })}
                        value={prices[line.id]!.unitPrice}
                        onChange={(event) =>
                          setPrices((current) => ({
                            ...current,
                            [line.id]: {
                              ...current[line.id]!,
                              unitPrice: event.target.value,
                            },
                          }))
                        }
                        slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                      />
                      <CurrencyField
                        id={`edit-currency-${line.id}`}
                        fullWidth
                        value={prices[line.id]!.currency}
                        onChange={(currency) =>
                          setPrices((current) => ({
                            ...current,
                            [line.id]: { ...current[line.id]!, currency },
                          }))
                        }
                      />
                    </Stack>
                  )}
                </Stack>
              </Box>
            ))}

            <TextField
              id="edit-supplier-number"
              label={intl.formatMessage({
                id: 'supplierReturns.supplierReturnNumber',
                defaultMessage: 'Supplier’s return number',
              })}
              autoFocus={focusOn === 'supplierNumber'}
              value={supplierNumber}
              onChange={(event) => setSupplierNumber(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 100 } }}
            />
            <TextField
              id="edit-note"
              label={intl.formatMessage({
                id: 'inventory.note',
                defaultMessage: 'Note',
              })}
              multiline
              value={note}
              onChange={(event) => setNote(event.target.value)}
              error={!!errors['edit-note']}
              helperText={errors['edit-note'] ?? noteHelp()}
              slotProps={{ htmlInput: { maxLength: 1000 } }}
            />
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={intl.formatMessage({
            id: 'common.save',
            defaultMessage: 'Save',
          })}
          pendingLabel={intl.formatMessage({
            id: 'common.saving',
            defaultMessage: 'Saving…',
          })}
        />
      </form>
    </Dialog>
  );
}
