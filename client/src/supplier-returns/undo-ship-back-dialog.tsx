import {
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
  SupplierReturnEnvelope,
} from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { api } from '../lib/api';
import { useSubmit } from '../lib/use-submit';

/**
 * Undo ship back (ADR-098, R4; the third board): a ship back recorded by
 * mistake. Why is required, kept on the return and out of the Activity
 * log's payload (ADR-018); each lot goes back on the shelf it left, at
 * the cost it left with, and the return is open again, its ship back kept
 * struck through. Refused once the supplier's answer is recorded, the
 * server saying to remove it first.
 *
 * Keyed by the page on opening, so the reason starts empty each time.
 */
export function UndoShipBackDialog({
  open,
  supplierReturn,
  onClose,
  onUndone,
}: {
  open: boolean;
  supplierReturn: SupplierReturnDetail;
  onClose: () => void;
  onUndone: () => Promise<void>;
}) {
  const intl = useIntl();
  const [reason, setReason] = useState('');

  const { submitting, error, reset, submit } = useSubmit(
    async () => {
      close();
      await onUndone();
    },
    {
      success: intl.formatMessage(
        {
          id: 'supplierReturns.undo.done',
          defaultMessage: 'Ship back undone. {number} is open again.',
        },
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
    void submit(() =>
      api<SupplierReturnEnvelope>(
        `/supplier-returns/${supplierReturn.id}/undo-ship-back`,
        { method: 'POST', body: JSON.stringify({ reason }) },
      ),
    );
  }

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="sm"
    >
      <form onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage(
            {
              id: 'supplierReturns.undo.title',
              defaultMessage: 'Undo ship back · {number}',
            },
            { number: <Reference>{supplierReturn.number}</Reference> },
          )}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <FormError message={error} />}

            <Typography variant="body2">
              {intl.formatMessage({
                id: 'supplierReturns.undo.notice',
                defaultMessage:
                  'Each lot goes back on the shelf it left, at the cost it left with. The return is open again.',
              })}
            </Typography>

            <TextField
              id="undo-ship-back-reason"
              label={intl.formatMessage({
                id: 'inventory.why',
                defaultMessage: 'Why',
              })}
              required
              fullWidth
              multiline
              minRows={2}
              autoFocus
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              helperText={intl.formatMessage({
                id: 'supplierReturns.undo.why.help',
                defaultMessage:
                  'Recorded a day early, the wrong return, the carrier never came.',
              })}
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          </Stack>
        </DialogContent>

        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={intl.formatMessage({
            id: 'supplierReturns.undo.action',
            defaultMessage: 'Undo ship back',
          })}
          pendingLabel={intl.formatMessage({
            id: 'supplierReturns.undo.pending',
            defaultMessage: 'Undoing…',
          })}
          destructive
          cancelLabel={intl.formatMessage({
            id: 'orders.void.keep',
            defaultMessage: 'Keep it',
          })}
        />
      </form>
    </Dialog>
  );
}
