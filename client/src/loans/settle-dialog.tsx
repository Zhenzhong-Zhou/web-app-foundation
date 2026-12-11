import {
  Dialog,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { type FormEvent, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';

import type {
  BorrowedRecordDetail,
  BorrowedRecordLine,
} from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { api, messageFor } from '../lib/api';
import { isZero } from '../lib/decimal';
import { displayQuantity } from '../lib/format';
import { organizationToday } from '../lib/time-zone';
import {
  type FieldMessages,
  unreadableEntry,
  useFormCheck,
} from '../lib/use-form-check';
import { useSubmit } from '../lib/use-submit';
import { isMore, readQuantity } from '../supplier-returns/raise-body';
import { rem } from '../theme/rem';
import { lineRefused } from './line-refused';

/** What the dialog records: goods going home, or lost or damaged here. */
export type Settling = 'giveBack' | 'lostOrDamaged';

const quantityId = (index: number) => `settle-${index}-quantity`;
const WHAT_HAPPENED = 'settle-what-happened';
const OWNER_TOLD_ON = 'settle-owner-told-on';

/**
 * Give back… and Lost or damaged here (ADR-099, R7, E6; v1's fifth
 * board, the middle): for each line still here, how many; a row left
 * empty stays here. Lost or damaged here also asks what happened and the
 * day the owner was told, today or before. Nothing moves in stock: the
 * goods were never ours (Q2a). The record closes itself at none still
 * here.
 *
 * It checks itself (useFormCheck): more than is still here is refused at
 * its quantity, saying how many are, as are nothing typed, nothing said
 * of what happened and no day the owner was told, nothing sent. A
 * refusal from the server is said at the row it names. Focus on the
 * first quantity as it opens.
 */
export function SettleDialog({
  settling,
  record,
  onClose,
  onSettled,
}: {
  settling: Settling;
  record: BorrowedRecordDetail;
  onClose: () => void;
  onSettled: () => Promise<void>;
}) {
  const intl = useIntl();
  const lost = settling === 'lostOrDamaged';
  const rows = useMemo(
    () => record.lines.filter((line) => !isZero(line.stillHere)),
    [record],
  );
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [whatHappened, setWhatHappened] = useState('');
  const [ownerToldOn, setOwnerToldOn] = useState('');
  const today = organizationToday();

  const fieldIds = useMemo(
    () => ({
      ...Object.fromEntries(
        rows.map((_, index) => [quantityId(index), quantityId(index)]),
      ),
      [WHAT_HAPPENED]: WHAT_HAPPENED,
      [OWNER_TOLD_ON]: OWNER_TOLD_ON,
    }),
    [rows],
  );
  const fields = useFormCheck<string>(fieldIds);
  const errors = fields.messages;

  const {
    submitting,
    error: refusal,
    reset,
    submit,
  } = useSubmit(onSettled, {
    success: lost
      ? intl.formatMessage(
          {
            id: 'loans.lostOrDamaged.done',
            defaultMessage: 'Recorded as lost or damaged here on {number}.',
          },
          { number: record.number },
        )
      : intl.formatMessage(
          {
            id: 'loans.giveBack.done',
            defaultMessage: 'Given back on {number}.',
          },
          { number: record.number },
        ),
  });
  // A refusal said at its row is not said again above the rows.
  const [atRow, setAtRow] = useState(false);

  function close() {
    if (submitting) return;
    reset();
    fields.reset();
    onClose();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setAtRow(false);
    const found: FieldMessages<string> = {};
    const parts: { lineId: string; quantity: string }[] = [];
    rows.forEach((line, index) => {
      const read = readQuantity(typed[line.id] ?? '');
      if (read.error) {
        found[quantityId(index)] = read.error;
      } else if (read.value && isMore(read.value, line.stillHere)) {
        found[quantityId(index)] = intl.formatMessage(
          {
            id: 'loans.settle.onlyHere',
            defaultMessage:
              'Only {count} {count, select, 1 {is} other {are}} still here. Choose no more than that.',
          },
          { count: displayQuantity(line.stillHere) },
        );
      } else if (read.value) {
        parts.push({ lineId: line.id, quantity: read.value });
      }
    });
    if (!parts.length && rows.length && !Object.keys(found).length) {
      found[quantityId(0)] = intl.formatMessage({
        id: 'loans.settle.nothingTyped',
        defaultMessage: 'Type how many, on one row at least.',
      });
    }
    if (lost && !whatHappened.trim()) {
      found[WHAT_HAPPENED] = intl.formatMessage({
        id: 'loans.lostOrDamaged.whatHappenedMissing',
        defaultMessage:
          'Say what happened, such as “Dropped; the display is cracked”.',
      });
    }
    if (lost) {
      if (unreadableEntry(OWNER_TOLD_ON)) {
        found[OWNER_TOLD_ON] = intl.formatMessage({
          id: 'loans.lend.dayUnreadable',
          defaultMessage: 'Type the whole date.',
        });
      } else if (!ownerToldOn) {
        found[OWNER_TOLD_ON] = intl.formatMessage(
          {
            id: 'loans.lostOrDamaged.toldMissing',
            defaultMessage: 'Choose the day {owner} was told.',
          },
          { owner: record.partnerName },
        );
      } else if (ownerToldOn > today) {
        found[OWNER_TOLD_ON] = intl.formatMessage({
          id: 'loans.lostOrDamaged.toldLater',
          defaultMessage: 'Choose today or an earlier day.',
        });
      }
    }
    if (!fields.check(found)) return;

    // The rows' save and their refusal at a row are a copy of Take back and
    // Close's, kept so (review 52): each row holds different fields, so a
    // shared hook would take each dialog's shape as options. Extracted with the
    // loans' other copies, filed for branch 4.
    void submit(async () => {
      try {
        await api(
          `/borrowed-records/${record.id}/${lost ? 'lost-or-damaged' : 'give-back'}`,
          {
            method: 'POST',
            body: JSON.stringify(
              lost
                ? {
                    lines: parts,
                    whatHappened: whatHappened.trim(),
                    ownerToldOn,
                  }
                : { lines: parts },
            ),
          },
        );
      } catch (caught) {
        // Nothing saved: the refusal at the row it names, else above.
        const at = lineRefused(caught);
        const index = rows.findIndex((line) => line.id === at?.lineId);
        if (index !== -1) {
          fields.refuse(quantityId(index), messageFor(caught));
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
          {lost
            ? intl.formatMessage(
                {
                  id: 'loans.lostOrDamaged.title',
                  defaultMessage: 'Lost or damaged here · {number}',
                },
                { number: record.number },
              )
            : intl.formatMessage(
                {
                  id: 'loans.giveBack.title',
                  defaultMessage: 'Give back · {number}',
                },
                { number: record.number },
              )}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ pt: 1 }}>
            <DialogContentText>
              {lost
                ? intl.formatMessage(
                    {
                      id: 'loans.lostOrDamaged.intro',
                      defaultMessage:
                        'What is lost or damaged is no longer here. Tell {owner}, then record the day you did.',
                    },
                    { owner: record.partnerName },
                  )
                : intl.formatMessage(
                    {
                      id: 'loans.giveBack.intro',
                      defaultMessage:
                        'What goes back to {owner} today. What you leave empty stays here.',
                    },
                    { owner: record.partnerName },
                  )}
            </DialogContentText>
            {refusal && !atRow && <FormError message={refusal} />}
            {rows.map((line, index) => (
              <Stack key={line.id} spacing={1.5}>
                <RowHeading line={line} />
                <TextField
                  id={quantityId(index)}
                  autoFocus={index === 0}
                  label={
                    lost
                      ? intl.formatMessage({
                          id: 'loans.borrowed.howMany',
                          defaultMessage: 'How many',
                        })
                      : intl.formatMessage({
                          id: 'loans.giveBack.quantity',
                          defaultMessage: 'How many go back',
                        })
                  }
                  value={typed[line.id] ?? ''}
                  onChange={(event) => {
                    setTyped((current) => ({
                      ...current,
                      [line.id]: event.target.value,
                    }));
                    fields.clear(quantityId(index));
                  }}
                  error={!!errors[quantityId(index)]}
                  helperText={
                    errors[quantityId(index)] ??
                    intl.formatMessage({
                      id: 'loans.settle.quantity.help',
                      defaultMessage: 'Leave it empty for what stays here.',
                    })
                  }
                  slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                  sx={{ maxWidth: rem(224) }}
                />
              </Stack>
            ))}
            {lost && (
              <TextField
                id={WHAT_HAPPENED}
                required
                fullWidth
                multiline
                minRows={2}
                label={intl.formatMessage({
                  id: 'loans.close.note',
                  defaultMessage: 'What happened',
                })}
                value={whatHappened}
                onChange={(event) => {
                  setWhatHappened(event.target.value);
                  fields.clear(WHAT_HAPPENED);
                }}
                error={!!errors[WHAT_HAPPENED]}
                helperText={errors[WHAT_HAPPENED]}
                slotProps={{ htmlInput: { maxLength: 1000 } }}
              />
            )}
            {lost && (
              <TextField
                id={OWNER_TOLD_ON}
                type="date"
                required
                label={intl.formatMessage({
                  id: 'loans.ownerToldOn',
                  defaultMessage: 'Owner told on',
                })}
                value={ownerToldOn}
                onChange={(event) => {
                  setOwnerToldOn(event.target.value);
                  fields.clear(OWNER_TOLD_ON);
                }}
                error={!!errors[OWNER_TOLD_ON]}
                helperText={
                  errors[OWNER_TOLD_ON] ??
                  intl.formatMessage(
                    {
                      id: 'loans.lostOrDamaged.told.help',
                      defaultMessage: 'The day {owner} was told',
                    },
                    { owner: record.partnerName },
                  )
                }
                slotProps={{
                  inputLabel: { shrink: true },
                  htmlInput: { max: today },
                }}
                sx={{ maxWidth: rem(280) }}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={close}
          label={
            lost
              ? intl.formatMessage({
                  id: 'common.save',
                  defaultMessage: 'Save',
                })
              : intl.formatMessage({
                  id: 'loans.giveBack.action',
                  defaultMessage: 'Give back',
                })
          }
          pendingLabel={
            lost
              ? intl.formatMessage({
                  id: 'common.saving',
                  defaultMessage: 'Saving…',
                })
              : intl.formatMessage({
                  id: 'loans.giveBack.pending',
                  defaultMessage: 'Giving back…',
                })
          }
        />
      </form>
    </Dialog>
  );
}

/** "Moisture analyser, model MA-50 · SN 48-2231 · 1 still here". */
function RowHeading({ line }: { line: BorrowedRecordLine }) {
  const intl = useIntl();
  return (
    <Typography variant="h6" component="h3">
      {intl.formatMessage(
        {
          id: 'loans.settle.row',
          defaultMessage:
            '{what}{item, select, yes { {sku}} other {}}{marked, select, yes { · {lot}} other {}} · {count} still here',
        },
        {
          what: line.description,
          item: line.sku ? 'yes' : 'no',
          sku: <Reference>{line.sku ?? ''}</Reference>,
          marked: line.lotOrSerial ? 'yes' : 'no',
          lot: line.lotOrSerial ?? '',
          count: displayQuantity(line.stillHere),
        },
      )}
    </Typography>
  );
}
