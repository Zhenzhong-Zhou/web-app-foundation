import {
  Alert,
  Dialog,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material';
import { type FormEvent, useState } from 'react';
import { defineMessages, type MessageDescriptor, useIntl } from 'react-intl';

import type {
  LentRecordDetail,
  LentRecordMoveDayEnvelope,
} from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { api, withQuery } from '../lib/api';
import type { LentRecordKind } from '../lib/api-names';
import { formatDay } from '../lib/format';
import { organizationToday } from '../lib/time-zone';
import {
  type FieldMessages,
  unreadableEntry,
  useFormCheck,
} from '../lib/use-form-check';
import { useResource } from '../lib/use-resource';
import { useSubmit } from '../lib/use-submit';
import { rem } from '../theme/rem';

type Field = 'day' | 'reason';

const FIELD_ID: Record<Field, string> = {
  day: 'move-day-day',
  reason: 'move-day-reason',
};

/**
 * The words that name the day, by the record's kind (review 17; words ⑳
 * to ㉗): a loan's day expected back, a consignment record's next report
 * due. Each is one whole message.
 */
const DAY_WORDS: Record<
  LentRecordKind,
  Record<
    | 'title'
    | 'day'
    | 'dayHelp'
    | 'dayMissing'
    | 'sameDay'
    | 'reasonMissing'
    | 'done',
    MessageDescriptor
  >
> = {
  loan: defineMessages({
    title: {
      id: 'loans.moveDay.title',
      defaultMessage: 'Move the day · {number}',
    },
    day: { id: 'loans.moveDay.day', defaultMessage: 'New day expected back' },
    dayHelp: {
      id: 'loans.moveDay.day.help',
      defaultMessage: 'Expected back on {day} until now.',
    },
    dayMissing: {
      id: 'loans.moveDay.dayMissing',
      defaultMessage: 'Choose the new day expected back.',
    },
    sameDay: {
      id: 'loans.moveDay.sameDay',
      defaultMessage:
        'It is already expected back on {day}. Choose another day.',
    },
    reasonMissing: {
      id: 'loans.moveDay.reasonMissing',
      defaultMessage: 'Say why the day moves, such as “The show runs longer”.',
    },
    done: {
      id: 'loans.moveDay.done',
      defaultMessage: '{number} is now expected back on {day}.',
    },
  }),
  consignment: defineMessages({
    title: {
      id: 'loans.moveDay.report.title',
      defaultMessage: 'Move the report day · {number}',
    },
    day: {
      id: 'loans.moveDay.report.day',
      defaultMessage: 'New day the next report is due',
    },
    dayHelp: {
      id: 'loans.moveDay.report.day.help',
      defaultMessage: 'Next report due on {day} until now.',
    },
    dayMissing: {
      id: 'loans.moveDay.report.dayMissing',
      defaultMessage: 'Choose the new day the next report is due.',
    },
    sameDay: {
      id: 'loans.moveDay.report.sameDay',
      defaultMessage:
        'The next report is already due on {day}. Choose another day.',
    },
    reasonMissing: {
      id: 'loans.moveDay.report.reasonMissing',
      defaultMessage:
        'Say why the day moves, such as “The store reports at month end”.',
    },
    done: {
      id: 'loans.moveDay.report.done',
      defaultMessage: '{number}: the next report is now due on {day}.',
    },
  }),
};

/**
 * Move the day… (ADR-099, R6, E8; S12a): the new day expected back and
 * why, kept in History, the list counting how often it moved. As soon as a
 * day is chosen, one amber line for each lot still with the holder that is
 * not expired and expires before it, the server's own test (S6a, S11a);
 * never a refusal, since the goods are already out, so it still saves.
 *
 * It checks itself (useFormCheck): a day missing, typed in part, already
 * past or the one it has, and why missing, each at its field, nothing
 * sent. Focus on the day as it opens; Cancel returns to the page. On a
 * consignment record the day is the next report's, in its words.
 *
 * A copy of BorrowedMoveDayDialog's shape, kept so (review 52): the two differ
 * in their day's name, their words and the lots' warning, which only a lent
 * record has, so a shared dialog would guess at its parts. Extract at a third
 * dialog that moves a day.
 */
export function MoveDayDialog({
  record,
  onClose,
  onMoved,
}: {
  record: LentRecordDetail;
  onClose: () => void;
  onMoved: () => Promise<void>;
}) {
  const intl = useIntl();
  const words = DAY_WORDS[record.kind];
  const [day, setDay] = useState('');
  const [reason, setReason] = useState('');
  const fields = useFormCheck(FIELD_ID);
  const errors = fields.messages;
  const today = organizationToday();

  // A day it could move to: the preview's warnings for it (S12a).
  const movable = /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= today;
  const changed = movable && day !== record.expectedBack;
  const { data } = useResource<LentRecordMoveDayEnvelope>(
    changed
      ? withQuery(`/lent-records/${record.id}/move-day`, { expectedBack: day })
      : null,
  );
  const warnings =
    changed && data?.moveDay.expectedBack === day ? data.moveDay.warnings : [];

  const {
    submitting,
    error: refusal,
    reset,
    submit,
  } = useSubmit(onMoved, {
    // The day saved; the page reads the record again (review 58).
    success: () =>
      intl.formatMessage(words.done, {
        number: record.number,
        day: formatDay(day),
      }),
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
      found.day = intl.formatMessage(words.dayMissing);
    } else if (day < today) {
      found.day = intl.formatMessage({
        id: 'loans.lend.dayPast',
        defaultMessage: 'Choose today or a later day.',
      });
    } else if (day === record.expectedBack) {
      found.day = intl.formatMessage(words.sameDay, { day: formatDay(day) });
    }
    if (!reason.trim()) {
      found.reason = intl.formatMessage(words.reasonMissing);
    }
    if (!fields.check(found)) return;

    void submit(() =>
      api(`/lent-records/${record.id}/move-day`, {
        method: 'POST',
        body: JSON.stringify({ expectedBack: day, reason: reason.trim() }),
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
          {intl.formatMessage(words.title, {
            // Kept whole, never CSG- above 000001 (review 54; CS46a).
            number: <Reference>{record.number}</Reference>,
          })}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {refusal && <FormError message={refusal} />}
            <TextField
              id={FIELD_ID.day}
              type="date"
              autoFocus
              required
              label={intl.formatMessage(words.day)}
              value={day}
              onChange={(event) => {
                setDay(event.target.value);
                fields.clear('day');
              }}
              error={!!errors.day}
              helperText={
                errors.day ??
                intl.formatMessage(words.dayHelp, {
                  day: formatDay(record.expectedBack),
                })
              }
              slotProps={{
                inputLabel: { shrink: true },
                htmlInput: { min: today },
              }}
              sx={{ maxWidth: rem(288) }}
            />
            {warnings.length > 0 && (
              <Stack spacing={1}>
                {warnings.map((warning) => (
                  <Alert key={warning.lotId} severity="warning">
                    {intl.formatMessage(
                      {
                        id: 'loans.moveDay.expiresBefore',
                        defaultMessage:
                          '{lot} expires on {date}, before the new day back, {due}.',
                      },
                      {
                        lot: <Reference>{warning.lotCode}</Reference>,
                        date: formatDay(warning.expiresAt),
                        due: formatDay(day),
                      },
                    )}
                  </Alert>
                ))}
              </Stack>
            )}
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
