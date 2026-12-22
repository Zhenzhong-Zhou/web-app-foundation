import {
  Dialog,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
} from '@mui/material';
import { type FormEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import type {
  CountSheetDetail,
  CountSheetLine,
  CountSheetLineEnvelope,
} from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { useToast } from '../components/use-toast';
import { signedWords } from './count-sheet-words';
import { LineNames } from './line-names';
import { REASON_DETAILS, reasonDetailLabel } from './movement-reasons';
import { type SheetRefusal, useSheetAction } from './use-sheet-action';

/**
 * Change why… (ADR-101, R16): why one line differs, from Correct the
 * count's own reasons, and a note its correction keeps after the sheet's
 * number. Saved on the sheet; nothing is written to stock before Submit.
 */
export function CountWhyDialog({
  sheet,
  line,
  hasShelves,
  onSaved,
  onRefused,
  onClose,
}: {
  sheet: CountSheetDetail;
  line: CountSheetLine;
  hasShelves: boolean;
  onSaved: () => void | Promise<void>;
  /** The sheet changed since it was read: the page says so. */
  onRefused: (refusal: SheetRefusal) => void | Promise<void>;
  onClose: () => void;
}) {
  const intl = useIntl();
  const toast = useToast();
  const [why, setWhy] = useState<string>(line.why ?? 'miscount');
  const [note, setNote] = useState(line.whyNote ?? '');
  const { submitting, error, put } = useSheetAction<CountSheetLineEnvelope>(
    () => {
      toast(
        intl.formatMessage({
          id: 'countSheets.why.done',
          defaultMessage: 'Why saved',
        }),
      );
      return onSaved();
    },
    onRefused,
  );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void put(`/count-sheets/${sheet.id}/lines/${line.id}/why`, {
      why,
      note: note.trim() || null,
    });
  }

  return (
    <Dialog
      open
      onClose={submitting ? undefined : onClose}
      fullWidth
      maxWidth="sm"
    >
      <form noValidate onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage({
            id: 'countSheets.why.title',
            defaultMessage: 'Why does this line differ?',
          })}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            {error && <FormError message={error} />}
            <div>
              <LineNames
                lines={[line]}
                hasShelves={hasShelves}
                detail={(one) =>
                  signedWords(one.difference ?? '0', one.unitOfMeasure, intl)
                }
              />
            </div>
            <TextField
              id="count-why"
              label={intl.formatMessage({
                id: 'inventory.why',
                defaultMessage: 'Why',
              })}
              select
              required
              fullWidth
              autoFocus
              value={why}
              onChange={(event) => setWhy(event.target.value)}
            >
              {REASON_DETAILS.map((detail) => (
                <MenuItem key={detail} value={detail}>
                  {reasonDetailLabel(detail, intl)}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              id="count-why-note"
              label={intl.formatMessage({
                id: 'inventory.note',
                defaultMessage: 'Note',
              })}
              fullWidth
              value={note}
              onChange={(event) => setNote(event.target.value)}
              helperText={intl.formatMessage(
                {
                  id: 'countSheets.why.note.help',
                  defaultMessage:
                    'Optional. The correction keeps it, after “Count sheet {number}”.',
                },
                { number: sheet.number },
              )}
              slotProps={{ htmlInput: { maxLength: 500 } }}
            />
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={onClose}
          label={intl.formatMessage({
            id: 'countSheets.why.save',
            defaultMessage: 'Save why',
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
