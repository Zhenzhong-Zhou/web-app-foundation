import { FormControlLabel, Switch, Typography } from '@mui/material';
import { type SubmitEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import { SettingsSection } from '../components/settings-section';
import { api } from '../lib/api';
import { useSubmit } from '../lib/use-submit';

/**
 * Whether a count sheet is submitted by someone who did not count it
 * (ADR-101, R19), the organization's choice, off by default as Ship's
 * second check is: while on, whoever counted a line is refused at Submit.
 * The server holds the rule; the Activity log keeps each change.
 */
export function CountSheetsForm({
  secondPerson,
  readOnly,
  onSaved,
}: {
  secondPerson: boolean;
  readOnly: boolean;
  onSaved: () => Promise<void>;
}) {
  const intl = useIntl();
  const [needsSecond, setNeedsSecond] = useState(secondPerson);
  const { submitting, error, submit } = useSubmit(onSaved, {
    success: intl.formatMessage({
      id: 'settings.org.countSheets.saved',
      defaultMessage: 'Count sheets saved',
    }),
  });

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    void submit(() =>
      api('/organization', {
        method: 'PATCH',
        body: JSON.stringify({ countSheetNeedsSecondPerson: needsSecond }),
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
      error={error}
      submitting={submitting}
      readOnly={readOnly}
      saveLabel={intl.formatMessage({
        id: 'settings.org.countSheets.save',
        defaultMessage: 'Save count sheets',
      })}
      saveDisabled={needsSecond === secondPerson}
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
    </SettingsSection>
  );
}
