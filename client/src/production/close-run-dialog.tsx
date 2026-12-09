import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { type SubmitEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import type { LineVariance, OutputVariance, RunDetail } from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { Reference } from '../components/reference';
import { api } from '../lib/api';
import { isZero } from '../lib/decimal';
import {
  formatQuantity,
  groupedNumberMessage,
  toApiDecimal,
} from '../lib/format';
import { useSubmit } from '../lib/use-submit';
import { displayWithUnit } from '../products/units';

/** What close reports back: lines off plan, and the yield if it was too. */
export interface CloseResult {
  variances: LineVariance[];
  outputVariance: OutputVariance | null;
}

/**
 * Close: actual quantities per line, then consumption is written.
 *
 * Every line is pre-filled with what was planned, so the only thing to type is
 * what differed. Leaving one alone means "this went as planned", which is what
 * the operator is asserting by closing.
 *
 * A run with no output recorded is said first, and closing it now would say
 * it made nothing, for good: Record output… leads, Close anyway second (#788).
 */
export function CloseRunDialog({
  open,
  run,
  onClose,
  onClosed,
  onRecordOutput,
}: {
  open: boolean;
  run: RunDetail;
  onClose: () => void;
  onClosed: (result: CloseResult) => Promise<void> | void;
  /** Closes this dialog and opens Record output. */
  onRecordOutput: () => void;
}) {
  const intl = useIntl();
  const nothingMade = isZero(run.quantityProduced);
  const stocked = run.lines.filter((line) => line.supplyType === 'stocked');

  // Pre-filled the reader's way, 2,5000 in French, and read back the same.
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      stocked.map((line) => [line.id, formatQuantity(line.quantityPlanned)]),
    ),
  );
  // Set when an amount is typed with a thousands separator (ADR-054).
  const [numberError, setNumberError] = useState<string | null>(null);

  const { submitting, error, reset, submit } = useSubmit(
    async () => {
      close();
    },
    {
      success: intl.formatMessage({
        id: 'production.closed',
        defaultMessage: 'Run closed',
      }),
    },
  );

  function close() {
    setNumberError(null);
    reset();
    onClose();
  }

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    // Enter in a field does not close a run with nothing recorded: only
    // Close anyway does, once the warning has been read.
    if (!nothingMade) closeRun();
  }

  function closeRun() {
    // Each amount in the API's form; a line still at its plan is not sent.
    const used = stocked.map((line) => ({
      line,
      quantity: toApiDecimal(amounts[line.id] ?? ''),
    }));
    if (used.some(({ quantity }) => quantity === null)) {
      setNumberError(groupedNumberMessage());
      return;
    }
    setNumberError(null);

    void submit(async () => {
      const result = await api<CloseResult>(
        `/production-orders/${run.id}/close`,
        {
          method: 'POST',
          body: JSON.stringify({
            lines: used
              .filter(({ line, quantity }) => quantity !== line.quantityPlanned)
              .map(({ line, quantity }) => ({
                lineId: line.id,
                quantityConsumed: quantity,
              })),
          }),
        },
      );

      close();
      await onClosed(result);
    });
  }

  return (
    <Dialog
      open={open}
      onClose={submitting ? undefined : close}
      fullWidth
      maxWidth="md"
    >
      <form onSubmit={handleSubmit}>
        <DialogTitle>
          {intl.formatMessage({
            id: 'production.close.title',
            defaultMessage: 'Close this run',
          })}
        </DialogTitle>

        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {(numberError ?? error) && (
              <FormError message={(numberError ?? error)!} />
            )}

            {nothingMade && (
              <Alert severity="warning">
                {intl.formatMessage({
                  id: 'production.close.noOutput',
                  defaultMessage:
                    'No output is recorded for this run. Closing it now says the run made nothing, and a closed run cannot be opened again.',
                })}
              </Alert>
            )}

            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {intl.formatMessage({
                id: 'production.close.intro',
                defaultMessage:
                  'Enter what was actually used. Anything left as planned is recorded as planned.',
              })}
            </Typography>

            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>
                      {intl.formatMessage({
                        id: 'production.component',
                        defaultMessage: 'Component',
                      })}
                    </TableCell>
                    <TableCell align="right">
                      {intl.formatMessage({
                        id: 'production.status.draft',
                        defaultMessage: 'Planned',
                      })}
                    </TableCell>
                    <TableCell align="right">
                      {intl.formatMessage({
                        id: 'production.close.used',
                        defaultMessage: 'Actually used',
                      })}
                    </TableCell>
                  </TableRow>
                </TableHead>

                <TableBody>
                  {stocked.map((line) => (
                    <TableRow key={line.id}>
                      <TableCell>
                        <Reference>{line.sku}</Reference>
                      </TableCell>
                      <TableCell align="right">
                        {displayWithUnit(
                          line.quantityPlanned,
                          line.unitOfMeasure,
                          intl,
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <TextField
                          id={`close-line-${line.id}`}
                          size="small"
                          value={amounts[line.id] ?? ''}
                          onChange={(event) =>
                            setAmounts((current) => ({
                              ...current,
                              [line.id]: event.target.value,
                            }))
                          }
                          slotProps={{
                            htmlInput: {
                              inputMode: 'decimal',
                              maxLength: 19,
                              style: { textAlign: 'right' },
                            },
                          }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>

            {/* Over plan is normal and is never refused — the material was
                already used. Anything short stays where it was issued, for a
                person to put away (ADR-032). */}
            <Alert severity="info">
              {intl.formatMessage({
                id: 'production.close.overPlan',
                defaultMessage:
                  'Using more than planned is fine — the extra is taken from the same place the rest came from. Anything left over stays where the run is and needs putting away by hand.',
              })}
            </Alert>
          </Stack>
        </DialogContent>

        {nothingMade ? (
          <DialogActions>
            <Button variant="text" onClick={close} disabled={submitting}>
              {intl.formatMessage({
                id: 'common.cancel',
                defaultMessage: 'Cancel',
              })}
            </Button>
            <Button variant="outlined" onClick={closeRun} disabled={submitting}>
              {submitting
                ? intl.formatMessage({
                    id: 'orders.closeLine.pending',
                    defaultMessage: 'Closing…',
                  })
                : intl.formatMessage({
                    id: 'production.close.anyway',
                    defaultMessage: 'Close anyway',
                  })}
            </Button>
            <Button
              disabled={submitting}
              onClick={() => {
                close();
                onRecordOutput();
              }}
            >
              {intl.formatMessage({
                id: 'production.close.recordOutput',
                defaultMessage: 'Record output…',
              })}
            </Button>
          </DialogActions>
        ) : (
          <DialogFooter
            submitting={submitting}
            onCancel={close}
            label={intl.formatMessage({
              id: 'production.close.action',
              defaultMessage: 'Close run',
            })}
            pendingLabel={intl.formatMessage({
              id: 'orders.closeLine.pending',
              defaultMessage: 'Closing…',
            })}
          />
        )}
      </form>
    </Dialog>
  );
}
