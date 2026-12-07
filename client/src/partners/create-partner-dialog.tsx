import {
  Dialog,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material';
import { type SubmitEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import type { Partner, PartnerEnvelope } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { api } from '../lib/api';
import { useFormCheck } from '../lib/use-form-check';
import { useSubmit } from '../lib/use-submit';
import { type Marks, PartnerMarks } from './partner-marks';

const EMPTY = { name: '', code: '', taxId: '', notes: '' };
const NO_MARKS: Marks = { isCustomer: false, isSupplier: false };

/**
 * Add a partner (ADR-026). Once added, `onCreated` takes the new
 * partner's id, so its page opens in the list's place, where its
 * addresses and contacts are added (the amendment for #818's interaction
 * table; design-language.md, "After saving").
 */
export function CreatePartnerDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (partnerId: string) => void;
}) {
  const intl = useIntl();
  const [form, setForm] = useState(EMPTY);
  const [marks, setMarks] = useState(NO_MARKS);
  // The form checks itself, no browser bubble (#310, review 55): a name
  // missing is said under Name, focus there, as Add item says it.
  const fields = useFormCheck<'name'>({ name: 'partner-name' });

  const needsName = intl.formatMessage({
    id: 'partners.needsName',
    defaultMessage: 'Give it a name.',
  });

  const { submitting, error, reset, submit } = useSubmit<Partner>(
    (partner) => {
      close();
      onCreated(partner.id);
    },
    {
      // What was added, by name, as Add item says it (design language,
      // "After saving"; review 63).
      success: (partner) =>
        intl.formatMessage(
          { id: 'partners.added', defaultMessage: 'Added “{name}”.' },
          { name: partner.name },
        ),
    },
  );

  function close() {
    setForm(EMPTY);
    setMarks(NO_MARKS);
    fields.reset();
    reset();
    onClose();
  }

  function update(field: keyof typeof EMPTY) {
    return (event: { target: { value: string } }) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
      if (field === 'name') fields.clear('name');
    };
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!fields.check(form.name.trim() ? {} : { name: needsName })) return;

    void submit(async () => {
      const { partner } = await api<PartnerEnvelope>('/partners', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          // undefined rather than '': the columns are nullable and the DTO
          // treats the field as absent, so an untouched field stores null
          // instead of an empty string nothing will ever match on. One of
          // spaces alone is none too, as Edit sends it (e02c640f): the
          // server would trim it to '', which the code's unique index
          // counts (second review's D).
          code: form.code.trim() || undefined,
          taxId: form.taxId.trim() || undefined,
          notes: form.notes.trim() || undefined,
          ...marks,
        }),
      });
      return partner;
    });
  }

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="sm"
    >
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle>
          {intl.formatMessage({
            id: 'partners.create.title',
            defaultMessage: 'Add a partner',
          })}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <FormError message={error} />}

            <TextField
              id="partner-name"
              label={intl.formatMessage({
                id: 'common.name',
                defaultMessage: 'Name',
              })}
              required
              fullWidth
              value={form.name}
              onChange={update('name')}
              error={!!fields.messages.name}
              helperText={
                fields.messages.name ??
                intl.formatMessage({
                  id: 'partners.name.help',
                  defaultMessage:
                    'Names are not unique — two branches of one company are two partners.',
                })
              }
              slotProps={{ htmlInput: { maxLength: 200 } }}
            />

            <TextField
              id="partner-code"
              label={intl.formatMessage({
                id: 'partners.code',
                defaultMessage: 'Code',
              })}
              fullWidth
              value={form.code}
              onChange={update('code')}
              helperText={intl.formatMessage({
                id: 'partners.code.help',
                defaultMessage:
                  'Your own reference — a supplier number, a customer code. Unique within your organization if you use one.',
              })}
              slotProps={{ htmlInput: { maxLength: 64 } }}
            />

            <TextField
              id="partner-tax-id"
              label={intl.formatMessage({
                id: 'partners.taxId',
                defaultMessage: 'Tax ID',
              })}
              fullWidth
              value={form.taxId}
              onChange={update('taxId')}
              helperText={intl.formatMessage({
                id: 'partners.taxId.help',
                defaultMessage:
                  'VAT, GST, EIN — whatever applies. Stored as typed, never validated.',
              })}
              slotProps={{ htmlInput: { maxLength: 64 } }}
            />

            <PartnerMarks value={marks} onChange={setMarks} />

            <TextField
              id="partner-notes"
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
          </Stack>
        </DialogContent>

        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={intl.formatMessage({
            id: 'partners.add',
            defaultMessage: 'Add partner',
          })}
          pendingLabel={intl.formatMessage({
            id: 'common.adding',
            defaultMessage: 'Adding…',
          })}
        />
      </form>
    </Dialog>
  );
}
