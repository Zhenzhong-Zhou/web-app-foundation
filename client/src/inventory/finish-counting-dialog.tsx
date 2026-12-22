import {
  Dialog,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import { type FormEvent } from 'react';
import { useIntl } from 'react-intl';

import type {
  CountSheetDetail,
  CountSheetEnvelope,
  CountSheetLine,
} from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { api } from '../lib/api';
import { SEPARATOR } from '../lib/format';
import { useSubmit } from '../lib/use-submit';
import { placeName } from './stock-places';

/** Lines not counted are named, ten at most, then "and 12 more". */
const MOST_NAMED = 10;

/**
 * Finish counting (ADR-101, E1a, R4): it says how many lines are counted
 * and names those that are not, which keep their recorded quantity, since
 * nothing can be typed afterwards. A form, so on a phone it fills the
 * screen (the design language's Screen sizes).
 *
 * A count still on its way is waited for first. One that fails is handed
 * to `onNotSaved` and the counts stay open, so none is lost by closing
 * them.
 */
export function FinishCountingDialog({
  sheet,
  lines,
  hasShelves,
  settled,
  onNotSaved,
  onFinished,
  onClose,
}: {
  sheet: CountSheetDetail;
  /** The sheet's lines as counted now. */
  lines: CountSheetLine[];
  /** The place has shelves, so a line is named with its own. */
  hasShelves: boolean;
  settled: () => Promise<string[]>;
  onNotSaved: (lineIds: string[]) => void;
  onFinished: () => Promise<void>;
  /** Keep counting; `refused` where the sheet may have changed since. */
  onClose: (refused: boolean) => void;
}) {
  const intl = useIntl();
  const { submitting, error, submit } = useSubmit<string[]>((notSaved) =>
    notSaved.length ? onNotSaved(notSaved) : onFinished(),
  );
  const notCounted = lines.filter((line) => line.countedQuantity === null);
  const close = () => onClose(error !== null);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submit(async () => {
      const notSaved = await settled();
      if (notSaved.length === 0) {
        await api<CountSheetEnvelope>(
          `/count-sheets/${sheet.id}/finish-counting`,
          { method: 'POST' },
        );
      }
      return notSaved;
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
          {intl.formatMessage({
            id: 'countSheets.finish.title',
            defaultMessage: 'Finish counting?',
          })}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            {error && <FormError message={error} />}
            <Typography>
              {intl.formatMessage(
                {
                  id: 'countSheets.finish.body',
                  defaultMessage:
                    '{counted} of {lines} lines are counted. After this the counts are closed and the sheet goes to review.',
                },
                {
                  counted: lines.length - notCounted.length,
                  lines: lines.length,
                },
              )}
            </Typography>
            {notCounted.length > 0 && (
              <div>
                <Typography>
                  {intl.formatMessage(
                    {
                      id: 'countSheets.finish.notCounted',
                      defaultMessage:
                        '{count, plural, one {# line is not counted and keeps its recorded quantity:} other {# lines are not counted and keep their recorded quantity:}}',
                    },
                    { count: notCounted.length },
                  )}
                </Typography>
                <Stack component="ul" sx={{ m: 0, mt: 1, pl: 3 }}>
                  {notCounted.slice(0, MOST_NAMED).map((line) => (
                    <li key={line.id}>
                      {line.description}
                      {SEPARATOR}
                      <Reference>{line.sku}</Reference>
                      {line.lotCode && (
                        <>
                          {SEPARATOR}
                          <Reference>{line.lotCode}</Reference>
                        </>
                      )}
                      {hasShelves && (
                        <>
                          {SEPARATOR}
                          {placeName(line)}
                        </>
                      )}
                    </li>
                  ))}
                </Stack>
                {notCounted.length > MOST_NAMED && (
                  <Typography sx={{ mt: 1 }}>
                    {intl.formatMessage(
                      {
                        id: 'countSheets.finish.more',
                        defaultMessage: 'and {count} more',
                      },
                      { count: notCounted.length - MOST_NAMED },
                    )}
                  </Typography>
                )}
              </div>
            )}
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={close}
          cancelLabel={intl.formatMessage({
            id: 'countSheets.finish.keep',
            defaultMessage: 'Keep counting',
          })}
          label={intl.formatMessage({
            id: 'countSheets.finish',
            defaultMessage: 'Finish counting',
          })}
          pendingLabel={intl.formatMessage({
            id: 'countSheets.finish.pending',
            defaultMessage: 'Finishing…',
          })}
        />
      </form>
    </Dialog>
  );
}
