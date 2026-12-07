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
import { unreadableEntry, useFormCheck } from '../lib/use-form-check';
import { useSubmit } from '../lib/use-submit';
import { PartnerMarks } from './partner-marks';

const DAYS_LEFT_ID = 'edit-partner-min-days-left';
/** The server's bound on Days left (ADR-097, 2a): ten years. */
const MAX_DAYS_LEFT = 3650;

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

  // The form checks itself, no browser bubble (#310, review 55): a name
  // emptied is said under Name, focus there, as Add item says it; and Days
  // left, whose bounds the browser checked before noValidate, a whole
  // number from 1 to 3650, an entry it cannot read refused, never sent as
  // none (second review's B).
  const fields = useFormCheck<'name' | 'minDaysLeft'>({
    name: 'edit-partner-name',
    minDaysLeft: DAYS_LEFT_ID,
  });
  const needsName = intl.formatMessage({
    id: 'partners.needsName',
    defaultMessage: 'Give it a name.',
  });
  const daysLeftWrong = intl.formatMessage({
    id: 'partners.minDaysLeft.wrong',
    defaultMessage: 'Type a whole number from 1 to 3650, or leave it empty.',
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
    fields.reset();
    reset();
    onClose();
  }

  function update(field: 'name' | 'code' | 'taxId' | 'notes' | 'minDaysLeft') {
    return (event: { target: { value: string } }) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
      if (field === 'name' || field === 'minDaysLeft') fields.clear(field);
    };
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!partner) return;
    const days = form.minDaysLeft.trim();
    const daysRead = days === '' ? null : Number(days);
    const daysWrong =
      unreadableEntry(DAYS_LEFT_ID) ||
      (daysRead !== null &&
        !(
          Number.isInteger(daysRead) &&
          daysRead >= 1 &&
          daysRead <= MAX_DAYS_LEFT
        ));
    if (
      !fields.check({
        name: form.name.trim() ? undefined : needsName,
        minDaysLeft: daysWrong ? daysLeftWrong : undefined,
      })
    )
      return;

    void submit(() =>
      api(`/partners/${partner.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name,
          /**
           * Emptied, each clears (#307's 2): sent as null, never '', which
           * would store a blank the unique index still treats as a code.
           * UpdatePartnerDto's @IsOptional() takes null for these three,
           * nullable columns, as minDaysLeft clears with it below.
           */
          code: form.code.trim() || null,
          taxId: form.taxId.trim() || null,
          notes: form.notes.trim() || null,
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
      <form onSubmit={handleSubmit} noValidate>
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
              error={!!fields.messages.name}
              helperText={fields.messages.name}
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
              id={DAYS_LEFT_ID}
              label={intl.formatMessage({
                id: 'partners.minDaysLeft',
                defaultMessage: 'Days left needed on a lot',
              })}
              error={!!fields.messages.minDaysLeft}
              helperText={
                fields.messages.minDaysLeft ??
                intl.formatMessage({
                  id: 'partners.minDaysLeft.help',
                  defaultMessage:
                    'For a customer who refuses stock near its expiry: a lot with fewer days left is not picked for its orders. Leave empty for none.',
                })
              }
              type="number"
              fullWidth
              value={form.minDaysLeft}
              onChange={update('minDaysLeft')}
              slotProps={{
                htmlInput: { min: 1, max: MAX_DAYS_LEFT, step: 1 },
              }}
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
