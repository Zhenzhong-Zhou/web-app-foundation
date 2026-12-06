import {
  Dialog,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material';
import { type FormEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import type { SupplierReturnDetail } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { api } from '../lib/api';
import { useSubmit } from '../lib/use-submit';

/**
 * Edit shipment details of a ship back (ADR-098, R3), as a shipment's
 * (ADR-097, S15a): the carrier, the tracking number and who collected,
 * given or corrected once the goods have left, since a number often comes
 * after. An emptied field clears it; the paper printed again shows what is
 * saved. For whoever may ship back.
 *
 * Keyed by the page on opening, so its fields start from the return.
 */
export function ShipBackDetailsDialog({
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
  const [carrier, setCarrier] = useState(supplierReturn.carrier ?? '');
  const [tracking, setTracking] = useState(supplierReturn.trackingNumber ?? '');
  const [collectedBy, setCollectedBy] = useState(
    supplierReturn.collectedBy ?? '',
  );

  const { submitting, error, reset, submit } = useSubmit(
    async () => {
      close();
      await onSaved();
    },
    {
      success: intl.formatMessage({
        id: 'orders.shipmentDetails.saved',
        defaultMessage: 'Shipment details saved',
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
      api(`/supplier-returns/${supplierReturn.id}/shipment`, {
        method: 'PATCH',
        // Empty strings rather than undefined, so clearing a field clears
        // it.
        body: JSON.stringify({
          carrier: carrier.trim(),
          trackingNumber: tracking.trim(),
          collectedBy: collectedBy.trim(),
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
      <form onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage({
            id: 'orders.shipmentDetails.title',
            defaultMessage: 'Edit shipment details',
          })}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <FormError message={error} />}

            <TextField
              id="ship-back-details-carrier"
              label={intl.formatMessage({
                id: 'orders.ship.carrier',
                defaultMessage: 'Carrier',
              })}
              fullWidth
              autoFocus
              value={carrier}
              onChange={(event) => setCarrier(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 100 } }}
            />
            <TextField
              id="ship-back-details-tracking"
              label={intl.formatMessage({
                id: 'orders.ship.tracking',
                defaultMessage: 'Tracking number',
              })}
              fullWidth
              value={tracking}
              onChange={(event) => setTracking(event.target.value)}
              helperText={intl.formatMessage({
                id: 'supplierReturns.shipmentDetails.help',
                defaultMessage:
                  'The paper prints the carrier and tracking number from now on. Empty a field to clear it.',
              })}
              slotProps={{ htmlInput: { maxLength: 100 } }}
            />
            <TextField
              id="ship-back-details-collected-by"
              label={intl.formatMessage({
                id: 'supplierReturns.collectedBy',
                defaultMessage: 'Collected by',
              })}
              fullWidth
              value={collectedBy}
              onChange={(event) => setCollectedBy(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 100 } }}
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
