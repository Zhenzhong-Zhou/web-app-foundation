import {
  Dialog,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { type SubmitEvent, useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';

import type { Lot, RunDetail } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { useFocusRefused } from '../components/use-focus-refused';
import { lotExpiryPart } from '../inventory/lot-expiry';
import { useFormerCodeRefusal } from '../inventory/lot-input';
import { api, hasCode } from '../lib/api';
import {
  displayQuantity,
  formatDay,
  groupedNumberMessage,
  toApiDecimal,
} from '../lib/format';
import { useSubmit } from '../lib/use-submit';

/**
 * Output: repeatable, and defaulting to the lot already open on this run.
 *
 * Joining is the default because of how recalls fail. One batch split across
 * two lots means recalling the second leaves the first — the same material —
 * on shelves; two batches merged means recalling one pulls both, which is
 * wasteful and safe (ADR-032).
 */
export function RecordOutputDialog({
  open,
  run,
  onClose,
  onRecorded,
}: {
  open: boolean;
  run: RunDetail;
  onClose: () => void;
  onRecorded: () => Promise<void> | void;
}) {
  const intl = useIntl();
  const [quantity, setQuantity] = useState('');
  // Set when the quantity is typed with a thousands separator (ADR-054).
  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [lotChoice, setLotChoice] = useState('');
  const [newCode, setNewCode] = useState('');
  // Null until typed: filled with the latest day the run's lots allow.
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [lots, setLots] = useState<Lot[]>([]);
  const codeRef = useRef<HTMLInputElement>(null);

  const { submitting, error, errorCode, errorDetails, reset, submit } =
    useSubmit(
      async () => {
        close();
        await onRecorded();
      },
      {
        success: intl.formatMessage({
          id: 'production.output.recorded',
          defaultMessage: 'Output recorded',
        }),
      },
    );

  /**
   * The run knows its batches only by id. Their codes live on the lots,
   * which are listed per variant — so fetched on open and matched up, rather
   * than widening the run response for one dialog.
   */
  useEffect(() => {
    if (!open || run.outputLots.length === 0) return;

    let ignore = false;

    void api<Lot[]>(`/stock/lots?variantId=${run.outputVariantId}`)
      .then((rows) => {
        if (!ignore) setLots(rows);
      })
      // Silent: without codes the options still work, they just say less.
      .catch(() => undefined);

    return () => {
      ignore = true;
    };
  }, [open, run.outputVariantId, run.outputLots.length]);

  /**
   * "Batch 24-118, expires 10 Oct 2026". Every option used to read "Add to
   * the batch already open", which was fine for one batch and meaningless
   * for two — the choice this field exists for.
   */
  function describeLot(lotId: string): string {
    const lot = lots.find((row) => row.id === lotId);
    if (!lot) {
      return intl.formatMessage({
        id: 'production.output.existingBatch',
        defaultMessage: 'An existing batch',
      });
    }

    const expiry = lotExpiryPart(lot, intl);
    return expiry
      ? intl.formatMessage(
          {
            id: 'production.output.batchWith',
            defaultMessage: 'Batch {code}, {expiry}',
          },
          { code: lot.code, expiry },
        )
      : intl.formatMessage(
          { id: 'production.output.batch', defaultMessage: 'Batch {code}' },
          { code: lot.code },
        );
  }

  /**
   * Another lot's former code typed for a new batch (ADR-094 amended, R11,
   * 8a): said under its field, naming the lot that had it, focus there,
   * what else was typed kept. No Use {code}: this field is not the shared
   * one (Deferred).
   */
  const former = useFormerCodeRefusal(
    { error, errorCode, errorDetails, reset },
    codeRef,
  );

  /**
   * Expires refused by Record output's rules (ADR-032 amended, #331):
   * said under the field, focus there, as the former code is.
   */
  const expiryRefused = hasCode(errorCode, 'output_expiry_refused');
  useFocusRefused('output-expires', expiryRefused);

  // The latest day a new batch may expire, and the lot that gives it.
  const latest = run.outputExpiry;
  const expires = expiresAt ?? latest?.expiresBy ?? '';

  const openLot = run.outputLots[run.outputLots.length - 1] ?? '';
  const effective = lotChoice || openLot;

  function close() {
    setQuantity('');
    setLotChoice('');
    setNewCode('');
    setExpiresAt(null);
    setQuantityError(null);
    reset();
    onClose();
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();

    const amount = toApiDecimal(quantity);
    if (amount === null) {
      setQuantityError(groupedNumberMessage());
      return;
    }
    setQuantityError(null);

    void submit(() =>
      api(`/production-orders/${run.id}/output`, {
        method: 'POST',
        body: JSON.stringify({
          quantity: amount,
          lotId: effective === 'new' ? undefined : effective || undefined,
          lot:
            effective === 'new' || !openLot
              ? {
                  code: newCode,
                  // As typed, YYYY-MM-DD (ADR-052).
                  expiresAt: expires || undefined,
                }
              : undefined,
        }),
      }),
    );
  }

  const makingNew = effective === 'new' || !openLot;

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="sm"
    >
      <form onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage({
            id: 'production.output.title',
            defaultMessage: 'Record output',
          })}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && !former.refused && !expiryRefused && (
              <FormError message={error} />
            )}

            <TextField
              id="output-quantity"
              label={intl.formatMessage({
                id: 'production.output.quantity',
                defaultMessage: 'Finished this time',
              })}
              required
              fullWidth
              value={quantity}
              onChange={(event) => {
                setQuantityError(null);
                setQuantity(event.target.value);
              }}
              error={!!quantityError}
              helperText={
                quantityError ??
                intl.formatMessage(
                  {
                    id: 'production.output.soFar',
                    defaultMessage:
                      '{produced} recorded so far against a plan of {planned}.',
                  },
                  {
                    produced: displayQuantity(run.quantityProduced),
                    planned: displayQuantity(run.quantityPlanned),
                  },
                )
              }
              slotProps={{ htmlInput: { inputMode: 'decimal', maxLength: 19 } }}
            />

            {openLot && (
              <TextField
                id="output-lot"
                label={intl.formatMessage({
                  id: 'production.batchNumber',
                  defaultMessage: 'Batch number',
                })}
                select
                fullWidth
                value={effective}
                onChange={(event) => setLotChoice(event.target.value)}
                helperText={intl.formatMessage({
                  id: 'production.output.sameBatch',
                  defaultMessage:
                    'Same batch unless this part was genuinely separate.',
                })}
              >
                {run.outputLots.map((lotId) => (
                  <MenuItem key={lotId} value={lotId}>
                    {intl.formatMessage(
                      {
                        id: 'production.output.addTo',
                        defaultMessage: 'Add to {batch}',
                      },
                      { batch: describeLot(lotId) },
                    )}
                  </MenuItem>
                ))}
                <MenuItem value="new">
                  {intl.formatMessage({
                    id: 'production.output.newBatch',
                    defaultMessage: 'Start a new batch',
                  })}
                </MenuItem>
              </TextField>
            )}

            {makingNew && (
              <>
                <TextField
                  id="output-lot-code"
                  label={intl.formatMessage({
                    id: 'production.batchNumber',
                    defaultMessage: 'Batch number',
                  })}
                  required
                  fullWidth
                  value={newCode}
                  onChange={(event) => {
                    // The refusal was of the code sent.
                    former.clear();
                    setNewCode(event.target.value);
                  }}
                  inputRef={codeRef}
                  error={former.refused}
                  helperText={former.error}
                  slotProps={{ htmlInput: { maxLength: 64 } }}
                />

                <TextField
                  id="output-expires"
                  label={intl.formatMessage({
                    id: 'inventory.lot.expires',
                    defaultMessage: 'Expires',
                  })}
                  type="date"
                  fullWidth
                  value={expires}
                  onChange={(event) => {
                    // The refusal was of the day sent.
                    if (expiryRefused) reset();
                    setExpiresAt(event.target.value);
                  }}
                  error={expiryRefused}
                  helperText={
                    expiryRefused
                      ? error
                      : latest &&
                        (latest.expiredAsMade
                          ? intl.formatMessage(
                              {
                                id: 'production.output.expiredAsMade',
                                defaultMessage:
                                  'Lot {code}’s expiry, {day}, has come: this batch is expired as it is made, so it can’t ship or go into a run. Record it, then write it off on Inventory with Correct the count.',
                              },
                              {
                                code: latest.code,
                                day: formatDay(latest.expiresBy),
                              },
                            )
                          : intl.formatMessage(
                              {
                                id: 'production.output.expiresBy',
                                defaultMessage:
                                  'Lot {code} expires on {day}, so this batch can’t expire later.',
                              },
                              {
                                code: latest.code,
                                day: formatDay(latest.expiresBy),
                              },
                            ))
                  }
                  slotProps={{
                    inputLabel: { shrink: true },
                    formHelperText: {
                      sx:
                        !expiryRefused && latest?.expiredAsMade
                          ? { color: 'warning.main' }
                          : {},
                    },
                  }}
                />
              </>
            )}

            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {intl.formatMessage({
                id: 'production.output.staysOpen',
                defaultMessage:
                  'The run stays open until you close it, so a batch made over several days is recorded a bit at a time.',
              })}
            </Typography>
          </Stack>
        </DialogContent>

        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={intl.formatMessage({
            id: 'production.output.action',
            defaultMessage: 'Record',
          })}
          pendingLabel={intl.formatMessage({
            id: 'production.output.pending',
            defaultMessage: 'Recording…',
          })}
        />
      </form>
    </Dialog>
  );
}
