import {
  Dialog,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Stack,
  Switch,
  TextField,
} from '@mui/material';
import { type SubmitEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import type { Partner } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { api } from '../lib/api';
import { useSubmit } from '../lib/use-submit';
import { PartnerMarks } from './partner-marks';

export function EditPartnerDialog({
  partner,
  onClose,
  onSaved,
}: {
  partner: Partner | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const intl = useIntl();
  const [form, setForm] = useState({
    name: partner?.name ?? '',
    code: partner?.code ?? '',
    taxId: partner?.taxId ?? '',
    notes: partner?.notes ?? '',
    minDaysLeft: partner?.minDaysLeft?.toString() ?? '',
    isActive: partner?.isActive ?? true,
    isCustomer: partner?.isCustomer ?? false,
    isSupplier: partner?.isSupplier ?? false,
  });

  const { submitting, error, reset, submit } = useSubmit(
    async () => {
      close();
      await onSaved();
    },
    {
      success: intl.formatMessage({
        id: 'partners.saved',
        defaultMessage: 'Partner saved',
      }),
    },
  );

  function close() {
    reset();
    onClose();
  }

  function update(field: 'name' | 'code' | 'taxId' | 'notes' | 'minDaysLeft') {
    return (event: { target: { value: string } }) =>
      setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!partner) return;

    void submit(() =>
      api(`/partners/${partner.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name,
          /**
           * Emptying a field leaves the stored value alone rather than
           * clearing it, since '' would store a blank the unique index still
           * treats as a value. Null is not refused: UpdatePartnerDto's
           * @IsOptional() lets it through, as minDaysLeft clears with it
           * below. Whether Edit should clear a code, a tax ID or notes is
           * #307's to decide.
           */
          code: form.code || undefined,
          taxId: form.taxId || undefined,
          notes: form.notes || undefined,
          // Emptied, it clears: no minimum, as before (ADR-097, 2a).
          minDaysLeft:
            form.minDaysLeft.trim() === '' ? null : Number(form.minDaysLeft),
          isActive: form.isActive,
          isCustomer: form.isCustomer,
          isSupplier: form.isSupplier,
        }),
      }),
    );
  }

  /**
   * Remounted per partner by the key on the caller, so the form is seeded from
   * props at mount and never needs an effect to resync.
   */
  return (
    <Dialog
      open={!!partner}
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="sm"
    >
      <form onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage(
            { id: 'partners.edit.title', defaultMessage: 'Edit {name}' },
            { name: partner?.name },
          )}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <FormError message={error} />}

            <TextField
              id="edit-partner-name"
              label={intl.formatMessage({
                id: 'common.name',
                defaultMessage: 'Name',
              })}
              required
              fullWidth
              value={form.name}
              onChange={update('name')}
              slotProps={{ htmlInput: { maxLength: 200 } }}
            />

            <TextField
              id="edit-partner-code"
              label={intl.formatMessage({
                id: 'partners.code',
                defaultMessage: 'Code',
              })}
              fullWidth
              value={form.code}
              onChange={update('code')}
              slotProps={{ htmlInput: { maxLength: 64 } }}
            />

            <TextField
              id="edit-partner-tax-id"
              label={intl.formatMessage({
                id: 'partners.taxId',
                defaultMessage: 'Tax ID',
              })}
              fullWidth
              value={form.taxId}
              onChange={update('taxId')}
              slotProps={{ htmlInput: { maxLength: 64 } }}
            />

            {/* What it counts as by its orders or runs alone, its mark
                off as saved, says why its label shows (R11). */}
            <PartnerMarks
              value={{
                isCustomer: form.isCustomer,
                isSupplier: form.isSupplier,
              }}
              onChange={(marks) =>
                setForm((current) => ({ ...current, ...marks }))
              }
              counted={{
                customer: !!partner?.countsAsCustomer && !partner.isCustomer,
                supplier: !!partner?.countsAsSupplier && !partner.isSupplier,
              }}
            />

            <TextField
              id="edit-partner-notes"
              label={intl.formatMessage({
                id: 'common.notes',
                defaultMessage: 'Notes',
              })}
              fullWidth
              multiline
              minRows={3}
              value={form.notes}
              onChange={update('notes')}
              slotProps={{ htmlInput: { maxLength: 1000 } }}
            />

            <TextField
              id="edit-partner-min-days-left"
              label={intl.formatMessage({
                id: 'partners.minDaysLeft',
                defaultMessage: 'Days left needed on a lot',
              })}
              helperText={intl.formatMessage({
                id: 'partners.minDaysLeft.help',
                defaultMessage:
                  'For a customer who refuses stock near its expiry: a lot with fewer days left is not picked for its orders. Leave empty for none.',
              })}
              type="number"
              fullWidth
              value={form.minDaysLeft}
              onChange={update('minDaysLeft')}
              slotProps={{ htmlInput: { min: 1, max: 3650, step: 1 } }}
            />

            <FormControlLabel
              control={
                <Switch
                  checked={form.isActive}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      isActive: event.target.checked,
                    }))
                  }
                />
              }
              // Retired rather than deleted, and there is no partners.delete
              // permission for the same reason: an order pointing at this row
              // is history that cannot be given a hole in it. Turning this off
              // keeps the partner readable everywhere it is already referenced
              // and takes it out of the order form's picker.
              label={intl.formatMessage({
                id: 'partners.inUse',
                defaultMessage: 'In use',
              })}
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
