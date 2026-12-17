import {
  Alert,
  Dialog,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { type SubmitEvent, useState } from 'react';
import { defineMessages, useIntl } from 'react-intl';

import type { OrderReportedFrom, Shipment } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { api } from '../lib/api';
import type { LentRecordKind } from '../lib/api-names';
import { formatDay, SEPARATOR } from '../lib/format';
import { organizationDayOf } from '../lib/time-zone';
import { useSubmit } from '../lib/use-submit';

/**
 * The warning for a reported sale (CS14a; review 46, words ㉜): a store's
 * report on a consignment record, or what a loan's partner bought (CQ6a).
 * It says the report is undone on the record and that no goods move.
 */
const REPORTED_WARNING = defineMessages<LentRecordKind>({
  consignment: {
    id: 'orders.void.warningReported',
    defaultMessage:
      'Only for a report that was wrong. Voiding undoes it on {record}: Sold goes down, the goods count as still with {store}, and this sale is cancelled. No goods move. If the store sent goods back, take a return instead.',
  },
  loan: {
    id: 'orders.void.warningReportedLoan',
    defaultMessage:
      'Only for a report that was wrong. Voiding undoes it on {record}: Sold goes down, the goods count as still with {store}, and this sale is cancelled. No goods move. If {store} sent goods back, take a return instead.',
  },
});

/** The hint under Why for a reported sale (review 46, words ㉝). */
const REPORTED_WHY = defineMessages<LentRecordKind>({
  consignment: {
    id: 'orders.void.why.helpReported',
    defaultMessage:
      'The store counted wrong, the report was typed twice, or it was typed on the wrong record.',
  },
  loan: {
    id: 'orders.void.why.helpReportedLoan',
    defaultMessage:
      'The holder counted wrong, the report was typed twice, or it was typed on the wrong record.',
  },
});

/**
 * Undoes a shipment recorded before the box left (ADR-041).
 *
 * The reason is required: a struck-through shipment with no explanation is
 * the first thing somebody asks about when they open the order later. The
 * warning says what this is not for — a box that did leave and came back is
 * a return, and the server refuses a void once anything has.
 *
 * On a closed order it says what else happens: the order reopens, because
 * it was closed on the understanding that its goods had left (ADR-046). A
 * reported sale is cancelled instead, so it never says that there.
 *
 * A sale a store's report made from a consignment record (ADR-099, amended,
 * R5) is cancelled by its void and its goods count as with the store on
 * that record again, so its warning says that instead of "the order can
 * ship again", and its hint under Why names a wrong report's causes
 * (review 46, words ㉜ and ㉝).
 */
export function VoidShipmentDialog({
  open,
  orderId,
  shipment,
  orderClosed,
  reportedFrom = null,
  storeName = '',
  onClose,
  onVoided,
}: {
  open: boolean;
  orderId: string;
  shipment: Shipment | null;
  orderClosed: boolean;
  /** The record this sale was reported from, if it was: either kind. */
  reportedFrom?: OrderReportedFrom | null;
  /** The store, the sale's partner: where a reported sale's goods go back. */
  storeName?: string;
  onClose: () => void;
  onVoided: () => Promise<void> | void;
}) {
  const intl = useIntl();
  const [reason, setReason] = useState('');

  const { submitting, error, reset, submit } = useSubmit(
    async () => {
      close();
      await onVoided();
    },
    {
      success: intl.formatMessage({
        id: 'orders.void.done',
        defaultMessage: 'Shipment voided',
      }),
    },
  );

  function close() {
    setReason('');
    reset();
    onClose();
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    if (!shipment) return;

    void submit(() =>
      api(`/orders/${orderId}/shipments/${shipment.id}/void`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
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
            id: 'orders.void.title',
            defaultMessage: 'Void this shipment',
          })}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <FormError message={error} />}

            {shipment && (
              <Typography variant="body2">
                {[
                  intl.formatMessage(
                    {
                      id: 'orders.void.recorded',
                      defaultMessage: 'Recorded {date}',
                    },
                    // The organization's day, as the Shipments tab heads
                    // it and its packing slip prints it (ADR-072).
                    { date: formatDay(organizationDayOf(shipment.createdAt)) },
                  ),
                  shipment.carrier,
                  shipment.trackingNumber,
                ]
                  .filter(Boolean)
                  .join(SEPARATOR)}
              </Typography>
            )}

            <Alert severity="warning">
              {reportedFrom
                ? intl.formatMessage(REPORTED_WARNING[reportedFrom.kind], {
                    store: storeName,
                    // Kept whole, never CSG- above 000001 (review 54).
                    record: <Reference>{reportedFrom.number}</Reference>,
                  })
                : intl.formatMessage({
                    id: 'orders.void.warning',
                    defaultMessage:
                      'Only for a box that has not left. Everything on it goes back where it came from and the order can ship again. The shipment stays on the order, struck through, with your reason. If the box did leave and came back, take a return instead.',
                  })}
            </Alert>

            {/* A reported sale's void cancels it, so a closed one never
                reopens: its own warning says so alone (review 5). */}
            {orderClosed && !reportedFrom && (
              <Alert severity="info">
                {intl.formatMessage({
                  id: 'orders.void.reopens',
                  defaultMessage:
                    'This order is closed. Voiding reopens it, since what it was closed on never left.',
                })}
              </Alert>
            )}

            <TextField
              id="void-shipment-reason"
              label={intl.formatMessage({
                id: 'inventory.why',
                defaultMessage: 'Why',
              })}
              required
              fullWidth
              multiline
              minRows={2}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              helperText={
                reportedFrom
                  ? intl.formatMessage(REPORTED_WHY[reportedFrom.kind])
                  : intl.formatMessage({
                      id: 'orders.void.why.help',
                      defaultMessage:
                        'Customer cancelled before pickup, recorded on the wrong order, clicked too early.',
                    })
              }
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          </Stack>
        </DialogContent>

        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={intl.formatMessage({
            id: 'orders.void.action',
            defaultMessage: 'Void shipment',
          })}
          pendingLabel={intl.formatMessage({
            id: 'orders.void.pending',
            defaultMessage: 'Voiding…',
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
