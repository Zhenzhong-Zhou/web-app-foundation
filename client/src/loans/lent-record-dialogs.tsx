import {
  Dialog,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material';
import { type FormEvent, type ReactNode, useState } from 'react';
import { useIntl } from 'react-intl';

import type { LentRecordDetail } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { api } from '../lib/api';
import { useFormCheck } from '../lib/use-form-check';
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

const UNDO_FIELD = { reason: 'undo-reason' };

/**
 * An undo of a lent record (ADR-099, R3, R4, R5; E11): Undo hand-over,
 * Undo the last take-back, Undo the last close; and of a borrowed record
 * (S19a), Undo the last give-back, Undo lost or damaged, and Cancel
 * record…, which asks why the same way in its own words. Each asks why
 * first, kept on what it undoes and out of the Activity log's payload
 * (ADR-018); the design language's "Actions that cannot be undone" does
 * not apply, since each can be done again. Why is checked at its field
 * (useFormCheck), nothing sent without it; a refusal from the server is
 * said above it.
 */
export function UndoDialog({
  title,
  notice,
  label,
  path,
  body = {},
  success,
  words,
  onClose,
  onUndone,
}: {
  title: ReactNode;
  /** What happens, in one sentence. */
  notice: ReactNode;
  /** The button, the menu's own words. */
  label: string;
  /** The route, under the record. */
  path: string;
  /** What else it names: the take-back or the close the page showed. */
  body?: Record<string, string>;
  success: string;
  /** Cancel record…'s own words, where they are not an undo's. */
  words?: { missing: string; pending: string; keep: string };
  onClose: () => void;
  onUndone: () => Promise<void>;
}) {
  const intl = useIntl();
  const [reason, setReason] = useState('');
  const fields = useFormCheck(UNDO_FIELD);
  const { submitting, error, reset, submit } = useSubmit(onUndone, {
    success,
  });

  function close() {
    if (submitting) return;
    reset();
    fields.reset();
    onClose();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = reason.trim()
      ? {}
      : {
          reason:
            words?.missing ??
            intl.formatMessage({
              id: 'loans.undo.reasonMissing',
              defaultMessage: 'Say why it is undone.',
            }),
        };
    if (!fields.check(found)) return;
    void submit(() =>
      api(path, {
        method: 'POST',
        body: JSON.stringify({ ...body, reason: reason.trim() }),
      }),
    );
  }

  return (
    <Dialog
      open
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="sm"
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            {error && <FormError message={error} />}
            <DialogContentText>{notice}</DialogContentText>
            <TextField
              id={UNDO_FIELD.reason}
              required
              fullWidth
              multiline
              minRows={2}
              autoFocus
              label={intl.formatMessage({
                id: 'inventory.why',
                defaultMessage: 'Why',
              })}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                fields.clear('reason');
              }}
              error={!!fields.messages.reason}
              helperText={
                fields.messages.reason ??
                intl.formatMessage({
                  id: 'loans.undo.why.help',
                  defaultMessage:
                    'Recorded by mistake, the wrong number, the wrong record.',
                })
              }
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={label}
          pendingLabel={
            words?.pending ??
            intl.formatMessage({
              id: 'supplierReturns.undo.pending',
              defaultMessage: 'Undoing…',
            })
          }
          destructive
          cancelLabel={
            words?.keep ??
            intl.formatMessage({
              id: 'orders.void.keep',
              defaultMessage: 'Keep it',
            })
          }
        />
      </form>
    </Dialog>
  );
}
