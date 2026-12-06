import { Dialog, DialogContent, DialogTitle, TextField } from '@mui/material';
import { type FormEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import type { SupplierReturnDetail } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { api } from '../lib/api';
import { useSubmit } from '../lib/use-submit';

/**
 * The supplier's return number given or changed once the goods have left
 * (ADR-098, R3): it comes as often as not after, and a return shipped back
 * without it would otherwise never get one. For whoever may change orders,
 * on a return waiting for its supplier or closed; the server takes it
 * alone then, and nothing else of the return. An emptied field clears it.
 *
 * Keyed by the page on opening, so its field starts from the return.
 */
export function SupplierNumberDialog({
  open,
  supplierReturn,
  onClose,
  onSaved,
}: {
  open: boolean;
  supplierReturn: SupplierReturnDetail;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const intl = useIntl();
  const [number, setNumber] = useState(
    supplierReturn.supplierReturnNumber ?? '',
  );

  const { submitting, error, reset, submit } = useSubmit(
    async () => {
      close();
      await onSaved();
    },
    {
      success: intl.formatMessage({
        id: 'supplierReturns.supplierNumber.saved',
        defaultMessage: 'Supplier’s return number saved',
      }),
    },
  );

  function close() {
    reset();
    onClose();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submit(() =>
      api(`/supplier-returns/${supplierReturn.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ supplierReturnNumber: number.trim() }),
      }),
    );
  }

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="xs"
    >
      <form onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage(
            {
              id: 'supplierReturns.supplierNumber.title',
              defaultMessage: 'Supplier’s return number · {number}',
            },
            { number: supplierReturn.number },
          )}
        </DialogTitle>

        <DialogContent>
          {error && <FormError message={error} />}
          <TextField
            id="supplier-number"
            label={intl.formatMessage({
              id: 'supplierReturns.supplierReturnNumber',
              defaultMessage: 'Supplier’s return number',
            })}
            fullWidth
            autoFocus
            value={number}
            onChange={(event) => setNumber(event.target.value)}
            helperText={intl.formatMessage({
              id: 'supplierReturns.supplierNumber.help',
              defaultMessage:
                'The paper prints it from now on. Empty the field to clear it.',
            })}
            slotProps={{ htmlInput: { maxLength: 100 } }}
            sx={{ mt: 1 }}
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
