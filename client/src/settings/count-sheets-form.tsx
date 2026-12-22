import { FormControlLabel, Switch, TextField, Typography } from '@mui/material';
import { type SubmitEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import { SettingsSection } from '../components/settings-section';
import { api } from '../lib/api';
import { toScaled } from '../lib/decimal';
import {
  fieldQuantity,
  groupedNumberMessage,
  toApiDecimal,
} from '../lib/format';
import { useSubmit } from '../lib/use-submit';
import { rem } from '../theme/rem';

/**
 * Whether a count sheet is submitted by someone who did not count it
 * (ADR-101, R19), the organization's choice, off by default as Ship's
 * second check is: while on, whoever counted a line is refused at Submit.
 * And its tolerance (R18), empty by default: a line further off its book
 * is counted again once before Submit. The server holds the rule; the
 * Activity log keeps each change.
 */
export function CountSheetsForm({
  secondPerson,
  tolerance,
  readOnly,
  onSaved,
}: {
  secondPerson: boolean;
  /** A percent as the API sends it, "2" or "0.5"; null for none. */
  tolerance: string | null;
  readOnly: boolean;
  onSaved: () => Promise<void>;
}) {
  const intl = useIntl();
  const [needsSecond, setNeedsSecond] = useState(secondPerson);
  const [percent, setPercent] = useState(
    tolerance === null ? '' : fieldQuantity(tolerance),
  );
  const [numberError, setNumberError] = useState<string | null>(null);
  const { submitting, error, submit } = useSubmit(onSaved, {
    success: intl.formatMessage({
      id: 'settings.org.countSheets.saved',
      defaultMessage: 'Count sheets saved',
    }),
  });

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const typed = toApiDecimal(percent);
    setNumberError(typed === null ? groupedNumberMessage() : null);
    if (typed === null) return;
    // Only what changed, so the log has no change that is none.
    void submit(() =>
      api('/organization', {
        method: 'PATCH',
        body: JSON.stringify({
          ...(needsSecond === secondPerson
            ? {}
            : { countSheetNeedsSecondPerson: needsSecond }),
          ...(sameTolerance(typed, tolerance)
            ? {}
            : { countSheetTolerancePercent: typed || null }),
        }),
      }),
    );
  }

  return (
    <SettingsSection
      title={intl.formatMessage({
        id: 'inventory.tab.countSheets',
        defaultMessage: 'Count sheets',
      })}
      learnMore={{ guide: 'organization', section: 'count-sheets' }}
      onSubmit={handleSubmit}
      error={numberError ?? error}
      submitting={submitting}
      readOnly={readOnly}
      saveLabel={intl.formatMessage({
        id: 'settings.org.countSheets.save',
        defaultMessage: 'Save count sheets',
      })}
      saveDisabled={
        needsSecond === secondPerson &&
        sameTolerance(toApiDecimal(percent) ?? percent, tolerance)
      }
    >
      <FormControlLabel
        control={
          <Switch
            checked={needsSecond}
            onChange={(event) => setNeedsSecond(event.target.checked)}
            disabled={readOnly}
          />
        }
        label={intl.formatMessage({
          id: 'settings.org.countSheets.secondPerson',
          defaultMessage:
            'A count sheet is submitted by someone who did not count it',
        })}
      />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {needsSecond
          ? intl.formatMessage({
              id: 'settings.org.countSheets.secondPersonOn',
              defaultMessage:
                'On: whoever counted a line on a sheet cannot submit it. Someone else who may correct counts must.',
            })
          : intl.formatMessage({
              id: 'settings.org.countSheets.secondPersonOff',
              defaultMessage:
                'Off: whoever counted a sheet may also submit it, as in a warehouse of one. The sheet then says one person did both.',
            })}
      </Typography>
      <TextField
        id="count-sheet-tolerance"
        label={intl.formatMessage({
          id: 'settings.org.countSheets.tolerance',
          defaultMessage: 'Tolerance (%)',
        })}
        value={percent}
        onChange={(event) => setPercent(event.target.value)}
        disabled={readOnly}
        helperText={intl.formatMessage({
          id: 'settings.org.countSheets.toleranceHelp',
          defaultMessage:
            'A line whose count differs from its book by more than this must be counted again once before the sheet is submitted. Empty: no line has to be.',
        })}
        slotProps={{ htmlInput: { inputMode: 'decimal', maxLength: 6 } }}
        sx={{ maxWidth: rem(480) }}
      />
    </SettingsSection>
  );
}

/** Whether what is typed is the tolerance kept: "2.0" is 2, empty is none. */
function sameTolerance(typed: string, kept: string | null): boolean {
  if (typed.trim() === '' || kept === null) {
    return typed.trim() === '' && kept === null;
  }
  return toScaled(typed) === toScaled(kept);
}
