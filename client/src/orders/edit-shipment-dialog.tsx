import {
  Dialog,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material';
import { type SubmitEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import type { PackingSlip, Shipment } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { api } from '../lib/api';
import { useSubmit } from '../lib/use-submit';

/**
 * Edit shipment details (ADR-097, S15a): the carrier and the tracking
 * number after Ship, since a number often comes once the goods are
 * packed. An emptied field clears it; the packing slip printed again shows
 * what is saved. Offered on a shipment that stands, for whoever may ship;
 * the server refuses a voided one.
 *
 * Keyed on the shipment by the caller, so the fields start from it each
 * time it opens.
 */
export function EditShipmentDialog({
  open,
  orderId,
  shipment,
  onClose,
  onSaved,
}: {
  open: boolean;
  orderId: string;
  shipment: Shipment | null;
  onClose: () => void;
  /** The shipment as its packing slip now reads. */
  onSaved: (saved: PackingSlip) => void;
}) {
  const intl = useIntl();
  const [carrier, setCarrier] = useState(shipment?.carrier ?? '');
  const [trackingNumber, setTracking] = useState(
    shipment?.trackingNumber ?? '',
  );

  const { submitting, error, reset, submit } = useSubmit(
    ({ shipment: saved }: { shipment: PackingSlip }) => {
      close();
      onSaved(saved);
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

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!shipment) return;

    void submit(() =>
      api<{ shipment: PackingSlip }>(
        `/orders/${orderId}/shipments/${shipment.id}`,
        {
          method: 'PATCH',
          // Empty strings rather than undefined, so clearing a field
          // clears it.
          body: JSON.stringify({
            carrier: carrier.trim(),
            trackingNumber: trackingNumber.trim(),
          }),
        },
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
          {intl.formatMessage({
            id: 'orders.shipmentDetails.title',
            defaultMessage: 'Edit shipment details',
          })}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <FormError message={error} />}

            <TextField
              id="shipment-carrier"
              label={intl.formatMessage({
                id: 'orders.ship.carrier',
                defaultMessage: 'Carrier',
              })}
              fullWidth
              value={carrier}
              onChange={(event) => setCarrier(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 100 } }}
            />
            <TextField
              id="shipment-tracking"
              label={intl.formatMessage({
                id: 'orders.ship.tracking',
                defaultMessage: 'Tracking number',
              })}
              fullWidth
              value={trackingNumber}
              onChange={(event) => setTracking(event.target.value)}
              helperText={intl.formatMessage({
                id: 'orders.shipmentDetails.slip',
                defaultMessage:
                  'The packing slip prints them from now on. Empty a field to clear it.',
              })}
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
