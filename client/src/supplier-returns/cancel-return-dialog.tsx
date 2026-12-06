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
 * Cancel return (ADR-098, A3), on an open return: said plainly first, that
 * nothing has moved and nothing will, and that it stays on record. In the
 * shape of Remove the answer, the page's other question before an action
 * that is not undone.
 */
export function CancelReturnDialog({
  open,
  supplierReturn,
  onClose,
  onCancelled,
}: {
  open: boolean;
  supplierReturn: SupplierReturnDetail;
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
        {
          id: 'supplierReturns.cancelled',
          defaultMessage: '{number} cancelled',
        },
        { number: supplierReturn.number },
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
            id: 'supplierReturns.cancel.title',
            defaultMessage: 'Cancel {number}?',
          },
          { number: <Reference>{supplierReturn.number}</Reference> },
        )}
      </DialogTitle>
      <DialogContent>
        {error && <FormError message={error} />}
        <DialogContentText>
          {intl.formatMessage({
            id: 'supplierReturns.cancel.notice',
            defaultMessage:
              'Nothing goes back to the supplier, and what it holds can go on another return. It stays on record, marked cancelled.',
          })}
        </DialogContentText>
      </DialogContent>
      <DialogFooter
        submitting={submitting}
        onCancel={close}
        cancelLabel={intl.formatMessage({
          id: 'supplierReturns.cancel.keep',
          defaultMessage: 'Keep the return',
        })}
        label={intl.formatMessage({
          id: 'rmas.cancel.confirm',
          defaultMessage: 'Cancel it',
        })}
        pendingLabel={intl.formatMessage({
          id: 'production.cancel.pending',
          defaultMessage: 'Cancelling…',
        })}
        destructive
        onConfirm={() =>
          void submit(() =>
            api(`/supplier-returns/${supplierReturn.id}/cancel`, {
              method: 'POST',
            }),
          )
        }
      />
    </Dialog>
  );
}
