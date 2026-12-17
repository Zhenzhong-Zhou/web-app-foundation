import {
  Dialog,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  FormHelperText,
  Radio,
  RadioGroup,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { type FormEvent, useMemo, useState } from 'react';
import { defineMessages, useIntl } from 'react-intl';

import type { LentRecordDetail } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { api, messageFor } from '../lib/api';
import type { CloseOutcome } from '../lib/api-names';
import { displayQuantity } from '../lib/format';
import { type FieldMessages, useFormCheck } from '../lib/use-form-check';
import { useSubmit } from '../lib/use-submit';
import { isMore, readQuantity } from '../supplier-returns/raise-body';
import { rem } from '../theme/rem';
import { RowHeading } from './row-heading';
import { rowRefused, rowsWithThem, type WithThemRow } from './with-them';

/** The three ends, in the board's order: written off, then handed out. */
const OUTCOMES: CloseOutcome[] = ['lost', 'damaged', 'handed_out'];

const OUTCOME = defineMessages({
  lost: { id: 'loans.close.lost', defaultMessage: 'Lost, written off' },
  damaged: {
    id: 'loans.close.damaged',
    defaultMessage: 'Damaged, written off',
  },
  handed_out: {
    id: 'loans.close.handedOut',
    defaultMessage: 'Handed out, as a sample',
  },
});

interface Typed {
  quantity: string;
  outcome: CloseOutcome | null;
  note: string;
}

const EMPTY: Typed = { quantity: '', outcome: null, note: '' };

const fieldId = (row: WithThemRow, field: 'quantity' | 'outcome' | 'note') =>
  `close-${row.index}-${field}`;

/**
 * Close what will not come back… (ADR-099, R5; v1's record board, the
 * right): for each lot still with the holder, how many will not come
 * back and what happened to them, lost or damaged and written off, a
 * correction whose note says what happened, or handed out as a sample to
 * the holder; each leaves stock at its cost, naming the record. A row
 * left empty stays lent. `stock.adjust`, the right that corrects a count.
 *
 * It checks itself (useFormCheck): more than is still with them, no
 * choice of what happened, and lost or damaged with nothing said, each at
 * its field, nothing sent. Focus on the first quantity as it opens.
 */
export function CloseDialog({
  record,
  onClose,
  onClosed,
}: {
  record: LentRecordDetail;
  onClose: () => void;
  onClosed: () => Promise<void>;
}) {
  const intl = useIntl();
  const rows = useMemo(() => rowsWithThem(record), [record]);
  const [typed, setTyped] = useState<Record<number, Typed>>({});
  const [atRow, setAtRow] = useState(false);

  const fieldIds = useMemo(
    () =>
      Object.fromEntries(
        rows.flatMap((row) =>
          (['quantity', 'outcome', 'note'] as const).map((field) => [
            fieldId(row, field),
            fieldId(row, field),
          ]),
        ),
      ),
    [rows],
  );
  const fields = useFormCheck<string>(fieldIds);
  const errors = fields.messages;

  const {
    submitting,
    error: refusal,
    reset,
    submit,
  } = useSubmit(onClosed, {
    success: intl.formatMessage(
      {
        id: 'loans.close.done',
        defaultMessage:
          'What will not come back on {number} is closed, at its cost.',
      },
      { number: record.number },
    ),
  });

  function close() {
    if (submitting) return;
    reset();
    fields.reset();
    onClose();
  }

  const valueOf = (row: WithThemRow): Typed => typed[row.index] ?? EMPTY;

  function change(row: WithThemRow, part: Partial<Typed>) {
    setTyped((current) => ({
      ...current,
      [row.index]: { ...valueOf(row), ...part },
    }));
    if ('quantity' in part) fields.clear(fieldId(row, 'quantity'));
    if ('outcome' in part) fields.clear(fieldId(row, 'outcome'));
    if ('note' in part || 'outcome' in part) {
      fields.clear(fieldId(row, 'note'));
    }
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setAtRow(false);
    const found: FieldMessages<string> = {};
    const piles: {
      lineId: string;
      lotId?: string;
      quantity: string;
      outcome: CloseOutcome;
      note?: string;
    }[] = [];
    for (const row of rows) {
      const value = valueOf(row);
      const read = readQuantity(value.quantity);
      if (read.error) {
        found[fieldId(row, 'quantity')] = read.error;
        continue;
      }
      if (!read.value) continue;
      if (isMore(read.value, row.lot.stillWithThem)) {
        found[fieldId(row, 'quantity')] = intl.formatMessage(
          {
            id: 'loans.close.onlyWithThem',
            defaultMessage:
              'Only {count} {count, select, 1 {is} other {are}} still with them. Close no more than that.',
          },
          { count: displayQuantity(row.lot.stillWithThem) },
        );
        continue;
      }
      if (!value.outcome) {
        found[fieldId(row, 'outcome')] = intl.formatMessage({
          id: 'loans.close.outcomeMissing',
          defaultMessage: 'Choose what happened to it.',
        });
        continue;
      }
      const note = value.note.trim();
      if (value.outcome !== 'handed_out' && !note) {
        found[fieldId(row, 'note')] = intl.formatMessage({
          id: 'loans.close.noteMissing',
          defaultMessage: 'Say what happened, such as “Lost in transit”.',
        });
      }
      piles.push({
        lineId: row.line.id,
        ...(row.lot.lotId && { lotId: row.lot.lotId }),
        quantity: read.value,
        outcome: value.outcome,
        ...(note && { note }),
      });
    }
    if (!piles.length && rows[0] && !Object.keys(found).length) {
      found[fieldId(rows[0], 'quantity')] = intl.formatMessage({
        id: 'loans.close.nothingTyped',
        defaultMessage:
          'Type how many will not come back, on one row at least.',
      });
    }
    if (!fields.check(found)) return;

    // The rows' save and their refusal at a row are a copy of Take back and
    // Settle's, kept so (review 52): each row holds different fields, so a
    // shared hook would take each dialog's shape as options. Extracted with the
    // loans' other copies, filed for branch 4.
    void submit(async () => {
      try {
        await api(`/lent-records/${record.id}/close`, {
          method: 'POST',
          body: JSON.stringify({ piles }),
        });
      } catch (caught) {
        // Nothing moved: the refusal at the row it names, else above.
        const row = rowRefused(rows, caught);
        if (row) {
          fields.refuse(fieldId(row, 'quantity'), messageFor(caught));
          setAtRow(true);
        }
        throw caught;
      }
    });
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
              id: 'loans.close.title',
              defaultMessage: 'Close what will not come back · {number}',
            },
            { number: record.number },
          )}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ pt: 1 }}>
            {refusal && !atRow && <FormError message={refusal} />}
            {rows.map((row, position) => {
              const value = valueOf(row);
              const outcomeError = errors[fieldId(row, 'outcome')];
              return (
                <Stack key={row.index} spacing={1.5}>
                  <RowHeading row={row} />
                  <TextField
                    id={fieldId(row, 'quantity')}
                    autoFocus={position === 0}
                    label={intl.formatMessage({
                      id: 'loans.close.quantity',
                      defaultMessage: 'How many will not come back',
                    })}
                    value={value.quantity}
                    onChange={(event) =>
                      change(row, { quantity: event.target.value })
                    }
                    error={!!errors[fieldId(row, 'quantity')]}
                    helperText={
                      errors[fieldId(row, 'quantity')] ??
                      intl.formatMessage({
                        id: 'loans.close.quantity.help',
                        defaultMessage:
                          'Leave it empty for what may still be taken back.',
                      })
                    }
                    slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                    sx={{ maxWidth: rem(288) }}
                  />
                  <FormControl error={!!outcomeError}>
                    <RadioGroup
                      aria-label={intl.formatMessage({
                        id: 'loans.close.outcome',
                        defaultMessage: 'What happened to it',
                      })}
                      value={value.outcome ?? ''}
                      onChange={(event) =>
                        change(row, {
                          outcome: event.target.value as CloseOutcome,
                        })
                      }
                    >
                      {OUTCOMES.map((outcome, index) => (
                        <FormControlLabel
                          key={outcome}
                          value={outcome}
                          control={
                            <Radio
                              {...(index === 0 && {
                                id: fieldId(row, 'outcome'),
                              })}
                            />
                          }
                          label={intl.formatMessage(OUTCOME[outcome])}
                        />
                      ))}
                    </RadioGroup>
                    {outcomeError && (
                      <FormHelperText>{outcomeError}</FormHelperText>
                    )}
                  </FormControl>
                  <TextField
                    id={fieldId(row, 'note')}
                    required={value.outcome !== 'handed_out'}
                    fullWidth
                    multiline
                    minRows={2}
                    label={intl.formatMessage({
                      id: 'loans.close.note',
                      defaultMessage: 'What happened',
                    })}
                    value={value.note}
                    onChange={(event) =>
                      change(row, { note: event.target.value })
                    }
                    error={!!errors[fieldId(row, 'note')]}
                    helperText={errors[fieldId(row, 'note')]}
                    slotProps={{ htmlInput: { maxLength: 500 } }}
                  />
                </Stack>
              );
            })}
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {intl.formatMessage(
                {
                  id: 'loans.close.notice',
                  defaultMessage:
                    'What is closed leaves stock at its cost, and Movements names {number}. A close can be undone.',
                },
                { number: <Reference>{record.number}</Reference> },
              )}
            </Typography>
            {/* Goods a store pays for are goods sold to it (ADR-099,
                amended, CE5): reported sold, never closed. */}
            {record.kind === 'consignment' && (
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {intl.formatMessage({
                  id: 'loans.close.storePays',
                  defaultMessage:
                    'If the store pays for goods lost in its care, use Report sold instead.',
                })}
              </Typography>
            )}
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={intl.formatMessage({
            id: 'loans.close.action',
            defaultMessage: 'Close',
          })}
          pendingLabel={intl.formatMessage({
            id: 'loans.close.pending',
            defaultMessage: 'Closing…',
          })}
        />
      </form>
    </Dialog>
  );
}
