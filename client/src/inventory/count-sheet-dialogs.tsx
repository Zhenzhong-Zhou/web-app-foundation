import {
  Dialog,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import type { FormEvent } from 'react';
import { useIntl } from 'react-intl';

import type {
  CountSheetDetail,
  CountSheetEnvelope,
  CountSheetLine,
} from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { useToast } from '../components/use-toast';
import { SEPARATOR } from '../lib/format';
import { differs, signedWords } from './count-sheet-words';
import { LineNames, MOST_NAMED } from './line-names';
import { reasonDetailLabel } from './movement-reasons';
import { type SheetRefusal, useSheetAction } from './use-sheet-action';

interface ActionProps {
  sheet: CountSheetDetail;
  onDone: () => void | Promise<void>;
  /** The sheet or its stock changed since it was read: the page says so. */
  onRefused: (refusal: SheetRefusal) => void | Promise<void>;
  onClose: () => void;
}

/**
 * Submit count's confirm (ADR-101, R6): that it cannot be undone, first,
 * so a long sheet never hides it, then every correction it will write,
 * with its why (R16), and every line not counted. A form, so on a phone it fills the screen.
 */
export function SubmitCountDialog({
  sheet,
  hasShelves,
  onDone,
  onRefused,
  onClose,
}: ActionProps & { hasShelves: boolean }) {
  const intl = useIntl();
  const toast = useToast();
  const { submitting, error, post } = useSheetAction<CountSheetEnvelope>(
    ({ countSheet }) => {
      toast(
        intl.formatMessage(
          {
            id: 'countSheets.submit.done',
            defaultMessage:
              'Submitted {number}: {count, plural, =0 {no corrections} one {# correction} other {# corrections}}.',
          },
          {
            number: countSheet.number,
            count: countSheet.lines.filter(differs).length,
          },
        ),
      );
      return onDone();
    },
    onRefused,
  );
  const corrections = sheet.lines.filter(differs);
  const notCounted = sheet.lines.filter(
    (line) => line.countedQuantity === null,
  );

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void post(`/count-sheets/${sheet.id}/submit`);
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
          {intl.formatMessage(
            {
              id: 'countSheets.submit.title',
              defaultMessage: 'Submit {number}?',
            },
            { number: <Reference key="number">{sheet.number}</Reference> },
          )}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            {error && <FormError message={error} />}
            <Typography>
              {intl.formatMessage({
                id: 'countSheets.submit.final',
                defaultMessage:
                  'After this the sheet cannot be changed or undone.',
              })}
            </Typography>
            <div>
              <Typography>
                {intl.formatMessage(
                  {
                    id: 'countSheets.submit.corrections',
                    defaultMessage:
                      '{count, plural, =0 {No line counted differs, so no correction will be written.} one {# correction will be written:} other {# corrections will be written:}}',
                  },
                  { count: corrections.length },
                )}
              </Typography>
              {corrections.length > 0 && (
                <LineNames
                  lines={corrections}
                  hasShelves={hasShelves}
                  detail={(line) =>
                    [
                      signedWords(
                        line.difference ?? '0',
                        line.unitOfMeasure,
                        intl,
                      ),
                      reasonDetailLabel(line.why ?? '', intl),
                    ].join(SEPARATOR)
                  }
                />
              )}
            </div>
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
                <LineNames lines={notCounted} hasShelves={hasShelves} />
              </div>
            )}
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={onClose}
          label={intl.formatMessage({
            id: 'countSheets.submit',
            defaultMessage: 'Submit count',
          })}
          pendingLabel={intl.formatMessage({
            id: 'countSheets.submit.pending',
            defaultMessage: 'Submitting…',
          })}
        />
      </form>
    </Dialog>
  );
}

/** Count again's confirm (ADR-101, J1, J2): the lines chosen, sent back. */
export function CountAgainDialog({
  sheet,
  lines,
  hasShelves,
  onDone,
  onRefused,
  onClose,
}: ActionProps & { lines: CountSheetLine[]; hasShelves: boolean }) {
  const intl = useIntl();
  const { submitting, error, post } = useSheetAction<CountSheetEnvelope>(
    onDone,
    onRefused,
  );
  const count = lines.length;

  return (
    <Dialog
      open
      onClose={submitting ? undefined : onClose}
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle>
        {intl.formatMessage(
          {
            id: 'countSheets.again.title',
            defaultMessage:
              '{count, plural, one {Count # line again?} other {Count # lines again?}}',
          },
          { count },
        )}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {error && <FormError message={error} />}
          <DialogContentText>
            {intl.formatMessage(
              {
                id: 'countSheets.again.body',
                defaultMessage:
                  '{count, plural, one {It goes back to Not counted and its book is read again.} other {They go back to Not counted and their book is read again.}} The sheet is Counting again, and the counter does not see the earlier count.',
              },
              { count },
            )}
          </DialogContentText>
          <div>
            <LineNames
              lines={lines}
              hasShelves={hasShelves}
              most={MOST_NAMED}
            />
          </div>
        </Stack>
      </DialogContent>
      <DialogFooter
        submitting={submitting}
        onCancel={onClose}
        onConfirm={() =>
          void post(`/count-sheets/${sheet.id}/count-again`, {
            lineIds: lines.map((line) => line.id),
          })
        }
        label={intl.formatMessage({
          id: 'countSheets.line.countAgain',
          defaultMessage: 'Count again',
        })}
        pendingLabel={intl.formatMessage({
          id: 'countSheets.again.pending',
          defaultMessage: 'Sending back…',
        })}
      />
    </Dialog>
  );
}

/** Cancel count sheet's confirm (ADR-101, R10). */
export function CancelCountSheetDialog({
  sheet,
  onDone,
  onRefused,
  onClose,
}: ActionProps) {
  const intl = useIntl();
  const toast = useToast();
  const { submitting, error, post } = useSheetAction<void>(() => {
    toast(
      intl.formatMessage(
        {
          id: 'countSheets.cancel.done',
          defaultMessage: '{number} cancelled',
        },
        { number: sheet.number },
      ),
    );
    return onDone();
  }, onRefused);

  return (
    <Dialog
      open
      onClose={submitting ? undefined : onClose}
      fullWidth
      maxWidth="xs"
    >
      <DialogTitle>
        {intl.formatMessage(
          {
            id: 'countSheets.cancel.title',
            defaultMessage: 'Cancel {number}?',
          },
          { number: <Reference key="number">{sheet.number}</Reference> },
        )}
      </DialogTitle>
      <DialogContent>
        {error && <FormError message={error} />}
        <DialogContentText>
          {intl.formatMessage({
            id: 'countSheets.cancel.body',
            defaultMessage:
              'Nothing is written, and the number is not used again.',
          })}
        </DialogContentText>
      </DialogContent>
      <DialogFooter
        submitting={submitting}
        onCancel={onClose}
        destructive
        cancelLabel={intl.formatMessage({
          id: 'orders.void.keep',
          defaultMessage: 'Keep it',
        })}
        onConfirm={() => void post(`/count-sheets/${sheet.id}/cancel`)}
        label={intl.formatMessage({
          id: 'countSheets.cancel',
          defaultMessage: 'Cancel count sheet',
        })}
        pendingLabel={intl.formatMessage({
          id: 'loans.cancel.pending',
          defaultMessage: 'Cancelling…',
        })}
      />
    </Dialog>
  );
}
