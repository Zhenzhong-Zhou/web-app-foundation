import {
  Dialog,
  DialogContent,
  DialogContentText,
  DialogTitle,
  TextField,
} from '@mui/material';
import { type FormEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import type { LentRecordDetail } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { api } from '../lib/api';
import { useSubmit } from '../lib/use-submit';

/**
 * Cancel a record still to hand over (ADR-099, R2): nothing has moved, so
 * nothing moves back; it stays on record, marked cancelled.
 */
export function CancelLentRecordDialog({
  record,
  onClose,
  onCancelled,
}: {
  record: LentRecordDetail;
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
        { id: 'loans.cancelled', defaultMessage: '{number} cancelled' },
        { number: record.number },
      ),
    },
  );

  function close() {
    reset();
    onClose();
  }

  return (
    <Dialog
      open
      onClose={submitting ? undefined : close}
      maxWidth="xs"
      fullWidth
    >
      <DialogTitle>
        {intl.formatMessage(
          { id: 'loans.cancel.title', defaultMessage: 'Cancel {number}?' },
          { number: <Reference>{record.number}</Reference> },
        )}
      </DialogTitle>
      <DialogContent>
        {error && <FormError message={error} />}
        <DialogContentText>
          {intl.formatMessage({
            id: 'loans.cancel.notice',
            defaultMessage:
              'Nothing has moved, so nothing moves back. It stays on record, marked cancelled.',
          })}
        </DialogContentText>
      </DialogContent>
      <DialogFooter
        submitting={submitting}
        onCancel={close}
        cancelLabel={intl.formatMessage({
          id: 'loans.cancel.keep',
          defaultMessage: 'Keep the record',
        })}
        destructive
        onConfirm={() =>
          void submit(() =>
            api(`/lent-records/${record.id}/cancel`, { method: 'POST' }),
          )
        }
        label={intl.formatMessage({
          id: 'loans.cancel.action',
          defaultMessage: 'Cancel record',
        })}
        pendingLabel={intl.formatMessage({
          id: 'loans.cancel.pending',
          defaultMessage: 'Cancelling…',
        })}
      />
    </Dialog>
  );
}

/**
 * Received by corrected once handed over (ADR-099, E4): the name signed
 * on the paper, as Picked by is corrected (ADR-097). Empty clears it.
 */
export function ReceivedByDialog({
  record,
  onClose,
  onSaved,
}: {
  record: LentRecordDetail;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const intl = useIntl();
  const [receivedBy, setReceivedBy] = useState(record.receivedBy ?? '');
  const { submitting, error, reset, submit } = useSubmit(
    async () => {
      close();
      await onSaved();
    },
    {
      success: intl.formatMessage({
        id: 'loans.receivedBy.saved',
        defaultMessage: 'Received by saved.',
      }),
    },
  );

  function close() {
    if (submitting) return;
    reset();
    onClose();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submit(() =>
      api(`/lent-records/${record.id}/hand-over`, {
        method: 'PATCH',
        body: JSON.stringify({ receivedBy: receivedBy.trim() }),
      }),
    );
  }

  return (
    <Dialog
      open
      onClose={submitting ? undefined : close}
      maxWidth="xs"
      fullWidth
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage({
            id: 'loans.receivedBy',
            defaultMessage: 'Received by',
          })}
        </DialogTitle>
        <DialogContent>
          {error && <FormError message={error} />}
          <TextField
            id="received-by"
            fullWidth
            autoFocus
            sx={{ mt: 1 }}
            label={intl.formatMessage({
              id: 'loans.receivedBy',
              defaultMessage: 'Received by',
            })}
            value={receivedBy}
            onChange={(event) => setReceivedBy(event.target.value)}
            helperText={intl.formatMessage({
              id: 'loans.handOver.receivedBy.help',
              defaultMessage: 'The name signed on the paper',
            })}
            slotProps={{ htmlInput: { maxLength: 100 } }}
          />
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
