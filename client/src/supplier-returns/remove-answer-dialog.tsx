import {
  Dialog,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';
import { useIntl } from 'react-intl';

import type { SupplierReturnDetail } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { api } from '../lib/api';
import { useSubmit } from '../lib/use-submit';

/**
 * Remove the answer (ADR-098, R5; the fourth board), under More on a
 * closed return: an answer recorded wrongly. It cannot be taken back but
 * by recording it again, so it asks first, in one sentence that says what
 * happens (the design language's "Actions that cannot be undone"): each
 * line's answer and how the credit came go, the return waits for its
 * supplier again, and its ship back may then be undone (R4).
 */
export function RemoveAnswerDialog({
  open,
  supplierReturn,
  onClose,
  onRemoved,
}: {
  open: boolean;
  supplierReturn: SupplierReturnDetail;
  onClose: () => void;
  onRemoved: () => Promise<void>;
}) {
  const intl = useIntl();
  const { submitting, error, reset, submit } = useSubmit(
    async () => {
      close();
      await onRemoved();
    },
    {
      success: intl.formatMessage(
        {
          id: 'supplierReturns.removeAnswer.done',
          defaultMessage:
            'Answer removed. {number} waits for {supplier} again.',
        },
        {
          number: supplierReturn.number,
          supplier: supplierReturn.partnerName,
        },
      ),
    },
  );

  function close() {
    reset();
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : close}
      maxWidth="xs"
      fullWidth
    >
      <DialogTitle>
        {intl.formatMessage(
          {
            id: 'supplierReturns.removeAnswer.title',
            defaultMessage: 'Remove the answer to {number}?',
          },
          { number: <Reference>{supplierReturn.number}</Reference> },
        )}
      </DialogTitle>
      <DialogContent>
        {error && <FormError message={error} />}
        <DialogContentText>
          {intl.formatMessage(
            {
              id: 'supplierReturns.removeAnswer.notice',
              defaultMessage:
                'Each line’s answer and how the credit came are removed. It waits for {supplier} again, and its ship back can be undone.',
            },
            { supplier: supplierReturn.partnerName },
          )}
        </DialogContentText>
      </DialogContent>
      <DialogFooter
        submitting={submitting}
        onCancel={close}
        cancelLabel={intl.formatMessage({
          id: 'orders.void.keep',
          defaultMessage: 'Keep it',
        })}
        label={intl.formatMessage({
          id: 'supplierReturns.removeAnswer.action',
          defaultMessage: 'Remove the answer',
        })}
        pendingLabel={intl.formatMessage({
          id: 'supplierReturns.removeAnswer.pending',
          defaultMessage: 'Removing…',
        })}
        destructive
        onConfirm={() =>
          void submit(() =>
            api(`/supplier-returns/${supplierReturn.id}/remove-answer`, {
              method: 'POST',
            }),
          )
        }
      />
    </Dialog>
  );
}
