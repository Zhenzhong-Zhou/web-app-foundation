import {
  Dialog,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material';
import { type FormEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import type { BorrowedRecordDetail } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { api } from '../lib/api';
import { formatDay } from '../lib/format';
import { organizationToday } from '../lib/time-zone';
import {
  type FieldMessages,
  unreadableEntry,
  useFormCheck,
} from '../lib/use-form-check';
import { useSubmit } from '../lib/use-submit';
import { rem } from '../theme/rem';

type Field = 'day' | 'reason';

const FIELD_ID: Record<Field, string> = {
  day: 'borrowed-move-day-day',
  reason: 'borrowed-move-day-reason',
};

/**
 * Move the day… on a borrowed record (ADR-099, R7 as R6, E8; S19a): the
 * new day to give back and why, kept in History, the list counting how
 * often it moved, in the lent record's Move the day…'s words where they
 * fit. Borrowed goods hold no lot of ours, so no line warns of one.
 *
 * It checks itself (useFormCheck): a day missing, typed in part, already
 * past or the one it has, and why missing, each at its field, nothing
 * sent. Focus on the day as it opens; Cancel returns to the page.
 *
 * A copy of MoveDayDialog's shape, kept so (review 52): the two differ in their
 * day's name, their words and the lots' warning, which only a lent record has.
 * Extract at a third dialog that moves a day.
 */
export function BorrowedMoveDayDialog({
  record,
  onClose,
  onMoved,
}: {
  record: BorrowedRecordDetail;
  onClose: () => void;
  onMoved: () => Promise<void>;
}) {
  const intl = useIntl();
  const [day, setDay] = useState('');
  const [reason, setReason] = useState('');
  const fields = useFormCheck(FIELD_ID);
  const errors = fields.messages;
  const today = organizationToday();

  const {
    submitting,
    error: refusal,
    reset,
    submit,
  } = useSubmit(onMoved, {
    // The day chosen, once saved.
    success: () =>
      intl.formatMessage(
        {
          id: 'loans.borrowed.moveDay.done',
          defaultMessage: '{number} is now to give back by {day}.',
        },
        { number: record.number, day: formatDay(day) },
      ),
  });

  function close() {
    if (submitting) return;
    reset();
    fields.reset();
    onClose();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found: FieldMessages<Field> = {};
    if (unreadableEntry(FIELD_ID.day)) {
      found.day = intl.formatMessage({
        id: 'loans.lend.dayUnreadable',
        defaultMessage: 'Type the whole date.',
      });
    } else if (!day) {
      found.day = intl.formatMessage({
        id: 'loans.borrowed.moveDay.dayMissing',
        defaultMessage: 'Choose the new day to give back.',
      });
    } else if (day < today) {
      found.day = intl.formatMessage({
        id: 'loans.lend.dayPast',
        defaultMessage: 'Choose today or a later day.',
      });
    } else if (day === record.giveBackBy) {
      found.day = intl.formatMessage(
        {
          id: 'loans.borrowed.moveDay.sameDay',
          defaultMessage:
            'It is already to give back by {day}. Choose another day.',
        },
        { day: formatDay(day) },
      );
    }
    if (!reason.trim()) {
      found.reason = intl.formatMessage({
        id: 'loans.moveDay.reasonMissing',
        defaultMessage:
          'Say why the day moves, such as “The show runs longer”.',
      });
    }
    if (!fields.check(found)) return;

    void submit(() =>
      api(`/borrowed-records/${record.id}/move-day`, {
        method: 'POST',
        body: JSON.stringify({ giveBackBy: day, reason: reason.trim() }),
      }),
    );
  }

  return (
    <Dialog
      open
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="sm"
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage(
            {
              id: 'loans.moveDay.title',
              defaultMessage: 'Move the day · {number}',
            },
            { number: record.number },
          )}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {refusal && <FormError message={refusal} />}
            <TextField
              id={FIELD_ID.day}
              type="date"
              autoFocus
              required
              label={intl.formatMessage({
                id: 'loans.borrowed.moveDay.day',
                defaultMessage: 'New day to give back',
              })}
              value={day}
              onChange={(event) => {
                setDay(event.target.value);
                fields.clear('day');
              }}
              error={!!errors.day}
              helperText={
                errors.day ??
                intl.formatMessage(
                  {
                    id: 'loans.borrowed.moveDay.day.help',
                    defaultMessage: 'To give back by {day} until now.',
                  },
                  { day: formatDay(record.giveBackBy) },
                )
              }
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { min: today },
              }}
              sx={{ maxWidth: rem(288) }}
            />
            <TextField
              id={FIELD_ID.reason}
              required
              fullWidth
              multiline
              minRows={2}
              label={intl.formatMessage({
                id: 'inventory.why',
                defaultMessage: 'Why',
              })}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                fields.clear('reason');
              }}
              error={!!errors.reason}
              helperText={
                errors.reason ??
                intl.formatMessage({
                  id: 'loans.moveDay.reason.help',
                  defaultMessage:
                    'Kept in History, beside the day it moved from.',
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
            id: 'loans.moveDay.action',
            defaultMessage: 'Move the day',
          })}
          pendingLabel={intl.formatMessage({
            id: 'loans.moveDay.pending',
            defaultMessage: 'Moving…',
          })}
        />
      </form>
    </Dialog>
  );
}
