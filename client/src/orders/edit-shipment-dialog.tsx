import {
  Dialog,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material';
import { type SubmitEvent, useRef, useState } from 'react';
import { useIntl } from 'react-intl';

import type { PackingSlip, Shipment } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { api, ApiError } from '../lib/api';
import { useSubmit } from '../lib/use-submit';
import {
  refusedName,
  type SignedNameField,
  type SignedNames,
} from './signed-names';
import { SignedNamesFields } from './signed-names-fields';

/**
 * Edit shipment details (ADR-097, S15a): the carrier and the tracking
 * number after Ship, since a number often comes once the goods are
 * packed. An emptied field clears it; the packing slip printed again shows
 * what is saved. Offered on a shipment that stands, for whoever may ship;
 * the server refuses a voided one.
 *
 * For a shipment that followed a pick list, the names signed on it join
 * them (R16), "(optional)" by the organization's switches as the
 * shipment's read gives them, and the server's rule said under its field:
 * a required name is never emptied, and two that must differ stay apart.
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
  /**
   * The shipment as its packing slip now reads, and, for one that
   * followed a list, the names as saved, which no document prints (R16).
   */
  onSaved: (
    saved: PackingSlip,
    names: Pick<Shipment, 'pickedBy' | 'checkedBy'> | null,
  ) => void;
}) {
  const intl = useIntl();
  const [carrier, setCarrier] = useState(shipment?.carrier ?? '');
  const [trackingNumber, setTracking] = useState(
    shipment?.trackingNumber ?? '',
  );
  // The names signed on its list, for a shipment that followed one (R16).
  const list = shipment?.pickList ?? null;
  const [names, setNames] = useState<SignedNames>({
    pickedBy: shipment?.pickedBy ?? '',
    checkedBy: shipment?.checkedBy ?? '',
  });
  /** Set by a refusal of a name: that field takes the focus once shown. */
  const focusName = useRef<SignedNameField | null>(null);

  const { submitting, error, errorCode, reset, submit } = useSubmit(
    ({ shipment: saved }: { shipment: PackingSlip }) => {
      close();
      // As the server keeps them: trimmed, and empty as none.
      onSaved(
        saved,
        list
          ? {
              pickedBy: names.pickedBy.trim() || null,
              checkedBy: names.checkedBy.trim() || null,
            }
          : null,
      );
    },
    {
      success: intl.formatMessage({
        id: 'orders.shipmentDetails.saved',
        defaultMessage: 'Shipment details saved',
      }),
    },
  );

  // A name the organization requires, or the same name twice (R16).
  const nameRefused = refusedName(errorCode);

  function close() {
    reset();
    onClose();
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!shipment) return;

    void submit(async () => {
      try {
        return await api<{ shipment: PackingSlip }>(
          `/orders/${orderId}/shipments/${shipment.id}`,
          {
            method: 'PATCH',
            // Empty strings rather than undefined, so clearing a field
            // clears it.
            body: JSON.stringify({
              carrier: carrier.trim(),
              trackingNumber: trackingNumber.trim(),
              ...(list
                ? {
                    pickedBy: names.pickedBy.trim(),
                    checkedBy: names.checkedBy.trim(),
                  }
                : {}),
            }),
          },
        );
      } catch (caught) {
        // A name refused (R16): said at its field, which takes the focus.
        if (caught instanceof ApiError) {
          focusName.current = refusedName(caught.code ?? null);
        }
        throw caught;
      }
    });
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
            {error && !nameRefused && <FormError message={error} />}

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

            {list && (
              <SignedNamesFields
                idPrefix="shipment"
                names={names}
                onChange={setNames}
                required={{
                  pickedBy: list.pickedByRequired,
                  checkedBy: list.checkedByRequired,
                }}
                refused={
                  nameRefused && error
                    ? { field: nameRefused, message: error }
                    : null
                }
                focus={focusName}
              />
            )}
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
