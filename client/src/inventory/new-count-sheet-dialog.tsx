import {
  Dialog,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  Typography,
} from '@mui/material';
import { type FormEvent, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { useNavigate } from 'react-router-dom';

import type {
  CountSheetEnvelope,
  CountSheetPreview,
  ErrorCode,
  Location,
} from '../api/types.gen';
import { DialogFooter } from '../components/dialog-footer';
import { FormError } from '../components/form-error';
import { ListError } from '../components/list-error';
import { SelectField } from '../components/select-field';
import { useFocusRefused } from '../components/use-focus-refused';
import { api, ApiError, hasCode, messageFor, withQuery } from '../lib/api';
import { treeOf } from '../lib/tree';
import { useDebouncedRead } from '../lib/use-debounced-read';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useFormCheck } from '../lib/use-form-check';
import { useLocations } from '../lib/use-locations';
import { useSubmit } from '../lib/use-submit';
import { COUNT_SHEETS_PATH } from './count-sheet-words';
import { placePaths } from './stock-places';

const FIELD = 'count-sheet-place';

/** Start's refusals of the place itself, said at its field (ADR-101, R2). */
const PLACE_REFUSALS: readonly ErrorCode[] = [
  'count_sheet_place_holder',
  'count_sheet_place_retired',
  'count_sheet_place_covered',
  'count_sheet_retired_place_inside',
  'count_sheet_nothing_on_hand',
  'count_sheet_too_many_lines',
];

const refusesPlace = (code: string | null) =>
  PLACE_REFUSALS.some((each) => hasCode(code, each));

/**
 * Every place in use, each before the places inside it, as the tree reads;
 * and the one the dialog opened for, in use or not, so a retired one is
 * shown with why it is refused.
 */
function placesToCount(locations: Location[], placeId: string): Location[] {
  const childrenOf = treeOf(locations);
  const walk = (parentId: string | null): Location[] =>
    childrenOf(parentId).flatMap((place) => [place, ...walk(place.id)]);
  return walk(null).filter((place) => place.isActive || place.id === placeId);
}

/**
 * New count sheet… (ADR-101, R2): one place of our own in use, a shelf or a
 * place with places inside, then Start counting, which opens the sheet.
 *
 * As a place is chosen it asks what Start would answer (S5a): how many
 * lines are on hand there, or the refusal, at the field before Start is
 * pressed. Start is never held back by it, since a sheet in the way may
 * have been submitted since: the server checks again.
 */
export function NewCountSheetDialog({
  placeId = '',
  onClose,
}: {
  /** Count this place…'s, filled in (R15); empty from the list. */
  placeId?: string;
  onClose: () => void;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const { locations, answered, failure: unread, retry } = useLocations(true);
  const places = useMemo(
    () => placesToCount(locations, placeId),
    [locations, placeId],
  );
  const pathOf = useMemo(() => placePaths(locations), [locations]);
  const [chosen, setChosen] = useState(placeId);
  // Filled in once the places are read, never sent unseen.
  const locationId = places.some((place) => place.id === chosen) ? chosen : '';
  const fields = useFormCheck({ locationId: FIELD });
  const { submitting, error, errorCode, reset, submit } =
    useSubmit<CountSheetEnvelope>(({ countSheet }) =>
      // Focus on the sheet's title, where its page begins.
      navigate(`${COUNT_SHEETS_PATH}/${countSheet.id}`, {
        state: { started: true },
      }),
    );

  const asked = locationId
    ? withQuery('/count-sheets/preview', { locationId })
    : null;
  const read = useDebouncedRead<CountSheetPreview>(
    asked ? { path: asked } : null,
  );
  // The last answer is kept while another place is asked about.
  const answer = read?.question.path === asked ? read : null;
  const checking = useDelayedFlag(asked !== null && answer === null);

  const startRefused = refusesPlace(errorCode);
  const previewCode =
    answer?.failure instanceof ApiError ? (answer.failure.code ?? null) : null;
  const refusal =
    fields.messages.locationId ??
    (startRefused ? error : null) ??
    (refusesPlace(previewCode) ? messageFor(answer?.failure) : null);
  // Anything else, as no connection, is not the place's.
  const otherError =
    (startRefused ? null : error) ??
    (answer?.failure && !refusesPlace(previewCode)
      ? messageFor(answer.failure)
      : null);
  useFocusRefused(FIELD, startRefused);

  const noPlaces = answered && unread === null && places.length === 0;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const ready = fields.check(
      locationId
        ? {}
        : {
            locationId: intl.formatMessage({
              id: 'countSheets.new.placeMissing',
              defaultMessage: 'Choose the place to count.',
            }),
          },
    );
    if (!ready) return;
    void submit(() =>
      api<CountSheetEnvelope>('/count-sheets', {
        method: 'POST',
        body: JSON.stringify({ locationId }),
      }),
    );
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
            id: 'countSheets.new.title',
            defaultMessage: 'New count sheet',
          })}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {unread !== null && (
              <ListError error={messageFor(unread)} onRetry={retry} />
            )}
            {otherError && <FormError message={otherError} />}

            <SelectField
              id={FIELD}
              autoFocus
              fullWidth
              label={intl.formatMessage({
                id: 'countSheets.placeToCount',
                defaultMessage: 'Place to count',
              })}
              emptyLabel={intl.formatMessage({
                id: 'countSheets.new.choosePlace',
                defaultMessage: 'Choose a place',
              })}
              value={locationId}
              onChange={(event) => {
                setChosen(event.target.value);
                fields.clear('locationId');
                reset();
              }}
              error={!!refusal}
              // Said as it changes: the refusal comes after the choice.
              helperText={
                <span aria-live="polite">
                  {refusal ??
                    (noPlaces
                      ? intl.formatMessage({
                          id: 'countSheets.new.noPlaces',
                          defaultMessage:
                            'No place is in use yet. Add one in Locations first.',
                        })
                      : intl.formatMessage({
                          id: 'countSheets.new.help',
                          defaultMessage:
                            'Our own active places only. A place with places inside takes every shelf under it.',
                        }))}
                </span>
              }
              // A long path wraps, so its shelf is never cut off (#702);
              // the class twice, over the library's own rule.
              sx={{
                '& .MuiSelect-select.MuiSelect-select': {
                  whiteSpace: 'normal',
                },
              }}
            >
              {places.map((place) => (
                <MenuItem
                  key={place.id}
                  value={place.id}
                  sx={{ whiteSpace: 'normal' }}
                >
                  {pathOf(place.id)}
                </MenuItem>
              ))}
            </SelectField>

            <Typography
              role="status"
              variant="body2"
              sx={{ color: 'text.secondary' }}
            >
              {answer?.value && !refusal
                ? intl.formatMessage(
                    {
                      id: 'countSheets.new.lines',
                      defaultMessage:
                        '{count, plural, one {# line} other {# lines}} on hand here.',
                    },
                    { count: answer.value.lines },
                  )
                : checking &&
                  intl.formatMessage({
                    id: 'countSheets.new.checking',
                    defaultMessage: 'Checking what is on hand here…',
                  })}
            </Typography>
          </Stack>
        </DialogContent>
        <DialogFooter
          submitting={submitting}
          onCancel={onClose}
          label={intl.formatMessage({
            id: 'countSheets.new.start',
            defaultMessage: 'Start counting',
          })}
          pendingLabel={intl.formatMessage({
            id: 'countSheets.new.starting',
            defaultMessage: 'Starting…',
          })}
        />
      </form>
    </Dialog>
  );
}
