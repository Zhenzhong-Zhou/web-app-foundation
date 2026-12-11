import {
  Alert,
  Dialog,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Radio,
  RadioGroup,
  Stack,
  TextField,
} from '@mui/material';
import { type FormEvent, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';

import type { LentRecordDetail, Location } from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { placePaths } from '../inventory/stock-places';
import { api, messageFor } from '../lib/api';
import type { TakeBackCondition } from '../lib/api-names';
import { displayQuantity } from '../lib/format';
import { type FieldMessages, useFormCheck } from '../lib/use-form-check';
import { useLocations } from '../lib/use-locations';
import { useSubmit } from '../lib/use-submit';
import { placesAbove } from '../locations/places-shown';
import { leavesOf } from '../locations/tree';
import { isMore, readQuantity } from '../supplier-returns/raise-body';
import { rem } from '../theme/rem';
import { RowHeading } from './row-heading';
import { rowRefused, rowsWithThem, type WithThemRow } from './with-them';

interface Typed {
  quantity: string;
  condition: TakeBackCondition;
  /** Chosen by hand; null follows the proposal for its condition. */
  place: string | null;
  note: string;
}

const EMPTY: Typed = {
  quantity: '',
  condition: 'good',
  place: null,
  note: '',
};

const fieldId = (row: WithThemRow, field: 'quantity' | 'place' | 'note') =>
  `take-back-${row.index}-${field}`;

/**
 * Where a row's goods are proposed to go (v1's record board): Damaged to
 * the first place not available, so it cannot be shipped by mistake, at
 * the site the goods were taken from, never another warehouse's (review
 * 43's 11); Good to the place the goods were taken from where stock can
 * sit there, else the one place available. None where neither is plain.
 */
function proposedPlace(
  condition: TakeBackCondition,
  places: Location[],
  from: string | null,
  above: (id: string) => string[],
): string {
  if (condition === 'damaged') {
    const siteOf = (id: string) => above(id).at(-1) ?? id;
    const site = from && siteOf(from);
    return (
      places.find(
        (place) => !place.isAvailable && (!site || siteOf(place.id) === site),
      )?.id ?? ''
    );
  }
  const available = places.filter((place) => place.isAvailable);
  if (from && available.some((place) => place.id === from)) return from;
  return available.length === 1 ? available[0]!.id : '';
}

/**
 * Take back… (ADR-099, R4, E1; v1's record board, the middle): for each
 * lot still with the holder, how many are back, Good or Damaged with what
 * is wrong, and where it goes, any place of our own where stock sits,
 * Damaged proposing one not available. A row left empty stays with them.
 *
 * It checks itself (useFormCheck): more than is still with them is
 * refused at its quantity, saying how many are (the table's twelfth row),
 * as are a place not chosen and Damaged with nothing said, nothing sent.
 * A refusal from the server is said at the row it names. Focus on the
 * first quantity as it opens (the table's tenth row).
 */
export function TakeBackDialog({
  record,
  onClose,
  onTakenBack,
}: {
  record: LentRecordDetail;
  onClose: () => void;
  onTakenBack: () => Promise<void>;
}) {
  const intl = useIntl();
  const can = useCan();
  const seesPlaces = can('locations.view');
  const { locations } = useLocations(seesPlaces);
  const places = useMemo(
    () => leavesOf(locations).filter((place) => place.isActive),
    [locations],
  );
  const pathOf = useMemo(() => placePaths(locations), [locations]);
  const above = useMemo(() => placesAbove(locations), [locations]);
  const rows = useMemo(() => rowsWithThem(record), [record]);
  const [typed, setTyped] = useState<Record<number, Typed>>({});

  const fieldIds = useMemo(
    () =>
      Object.fromEntries(
        rows.flatMap((row) =>
          (['quantity', 'place', 'note'] as const).map((field) => [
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
  } = useSubmit(onTakenBack, {
    success: intl.formatMessage(
      { id: 'loans.takeBack.done', defaultMessage: 'Taken back on {number}.' },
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

  const valueOf = (row: WithThemRow): Typed => typed[row.index] ?? EMPTY;
  const placeOf = (row: WithThemRow): string => {
    const value = valueOf(row);
    return (
      value.place ??
      proposedPlace(value.condition, places, record.fromLocationId, above)
    );
  };

  function change(row: WithThemRow, part: Partial<Typed>) {
    setTyped((current) => ({
      ...current,
      [row.index]: { ...valueOf(row), ...part },
    }));
    if ('quantity' in part) fields.clear(fieldId(row, 'quantity'));
    if ('place' in part || 'condition' in part) {
      fields.clear(fieldId(row, 'place'));
    }
    if ('note' in part || 'condition' in part) {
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
      condition: TakeBackCondition;
      note?: string;
      toLocationId: string;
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
            id: 'loans.takeBack.onlyWithThem',
            defaultMessage:
              'Only {count} {count, select, 1 {is} other {are}} still with them. Take back no more than that.',
          },
          { count: displayQuantity(row.lot.stillWithThem) },
        );
        continue;
      }
      const place = placeOf(row);
      if (!place) {
        found[fieldId(row, 'place')] = intl.formatMessage({
          id: 'loans.takeBack.placeMissing',
          defaultMessage: 'Choose where it goes.',
        });
      }
      const note = value.note.trim();
      if (value.condition === 'damaged' && !note) {
        found[fieldId(row, 'note')] = intl.formatMessage({
          id: 'loans.takeBack.noteMissing',
          defaultMessage: 'Say what is wrong with it.',
        });
      }
      piles.push({
        lineId: row.line.id,
        ...(row.lot.lotId && { lotId: row.lot.lotId }),
        quantity: read.value,
        condition: value.condition,
        ...(note && { note }),
        toLocationId: place,
      });
    }
    if (!piles.length && rows[0] && !Object.keys(found).length) {
      found[fieldId(rows[0], 'quantity')] = intl.formatMessage({
        id: 'loans.takeBack.nothingTyped',
        defaultMessage: 'Type how many are back, on one row at least.',
      });
    }
    if (!fields.check(found)) return;

    // The rows' save and their refusal at a row are a copy of Close and
    // Settle's, kept so (review 52): each row holds different fields, so a
    // shared hook would take each dialog's shape as options. Extracted with the
    // loans' other copies, filed for branch 4.
    void submit(async () => {
      try {
        await api(`/lent-records/${record.id}/take-back`, {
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
              id: 'loans.takeBack.title',
              defaultMessage: 'Take back · {number}',
            },
            { number: record.number },
          )}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={3} sx={{ pt: 1 }}>
            {refusal && !atRow && <FormError message={refusal} />}
            {!seesPlaces && (
              <Alert severity="info">
                {intl.formatMessage({
                  id: 'locations.site.unreadable',
                  defaultMessage:
                    'You can’t see the organization’s locations, so you can’t choose one here.',
                })}
              </Alert>
            )}
            {rows.map((row, position) => {
              const value = valueOf(row);
              const place = placeOf(row);
              const notAvailable = places.find(
                (one) => one.id === place && !one.isAvailable,
              );
              return (
                <Stack key={row.index} spacing={1.5}>
                  <RowHeading row={row} />
                  <TextField
                    id={fieldId(row, 'quantity')}
                    autoFocus={position === 0}
                    label={intl.formatMessage({
                      id: 'loans.takeBack.quantity',
                      defaultMessage: 'How many are back',
                    })}
                    value={value.quantity}
                    onChange={(event) =>
                      change(row, { quantity: event.target.value })
                    }
                    error={!!errors[fieldId(row, 'quantity')]}
                    helperText={
                      errors[fieldId(row, 'quantity')] ??
                      intl.formatMessage({
                        id: 'loans.takeBack.quantity.help',
                        defaultMessage:
                          'Leave it empty for what is not back yet.',
                      })
                    }
                    slotProps={{ htmlInput: { inputMode: 'decimal' } }}
                    sx={{ maxWidth: rem(224) }}
                  />
                  <RadioGroup
                    row
                    aria-label={intl.formatMessage({
                      id: 'loans.takeBack.condition',
                      defaultMessage: 'Condition',
                    })}
                    value={value.condition}
                    onChange={(event) =>
                      change(row, {
                        condition: event.target.value as TakeBackCondition,
                      })
                    }
                  >
                    <FormControlLabel
                      value="good"
                      control={<Radio />}
                      label={intl.formatMessage({
                        id: 'loans.takeBack.good',
                        defaultMessage: 'Good',
                      })}
                    />
                    <FormControlLabel
                      value="damaged"
                      control={<Radio />}
                      label={intl.formatMessage({
                        id: 'loans.takeBack.damaged',
                        defaultMessage: 'Damaged',
                      })}
                    />
                  </RadioGroup>
                  {seesPlaces && (
                    <TextField
                      id={fieldId(row, 'place')}
                      select
                      fullWidth
                      label={intl.formatMessage({
                        id: 'loans.takeBack.place',
                        defaultMessage: 'Put it',
                      })}
                      value={place}
                      onChange={(event) =>
                        change(row, { place: event.target.value })
                      }
                      error={!!errors[fieldId(row, 'place')]}
                      helperText={
                        errors[fieldId(row, 'place')] ??
                        (notAvailable
                          ? intl.formatMessage({
                              id: 'loans.takeBack.place.notAvailable',
                              defaultMessage:
                                'Not available, so it cannot be shipped by mistake.',
                            })
                          : intl.formatMessage({
                              id: 'inventory.leavesOnly',
                              defaultMessage:
                                'Only locations that hold stock directly are listed.',
                            }))
                      }
                    >
                      {places.map((one) => (
                        <MenuItem key={one.id} value={one.id}>
                          <span translate="no">
                            {one.isAvailable
                              ? pathOf(one.id)
                              : intl.formatMessage(
                                  {
                                    id: 'orders.return.notAvailable',
                                    defaultMessage: '{name} (not available)',
                                  },
                                  { name: pathOf(one.id) },
                                )}
                          </span>
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                  {value.condition === 'damaged' && (
                    <TextField
                      id={fieldId(row, 'note')}
                      required
                      fullWidth
                      multiline
                      minRows={2}
                      label={intl.formatMessage({
                        id: 'loans.takeBack.note',
                        defaultMessage: 'What is wrong',
                      })}
                      value={value.note}
                      onChange={(event) =>
                        change(row, { note: event.target.value })
                      }
                      error={!!errors[fieldId(row, 'note')]}
                      helperText={errors[fieldId(row, 'note')]}
                      slotProps={{ htmlInput: { maxLength: 500 } }}
                    />
                  )}
                </Stack>
              );
            })}
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={close}
          disabled={!seesPlaces}
          label={intl.formatMessage({
            id: 'loans.takeBack.action',
            defaultMessage: 'Take back',
          })}
          pendingLabel={intl.formatMessage({
            id: 'loans.takeBack.pending',
            defaultMessage: 'Taking back…',
          })}
        />
      </form>
    </Dialog>
  );
}
