import { FormControlLabel, Switch, Typography } from '@mui/material';
import { type SubmitEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import { SettingsSection } from '../components/settings-section';
import { api } from '../lib/api';
import { useSubmit } from '../lib/use-submit';

/**
 * Whether Ship needs a pick list (ADR-097, R14), the organization's
 * choice, off by default: while on, Ship refuses a line the latest list
 * printed from the place chosen does not cover, so the lot taken from the
 * shelf is the lot recorded. The server holds the rule; the Activity log
 * keeps each change.
 */
export function ShipNeedsPickListForm({
  value,
  readOnly,
  onSaved,
}: {
  value: boolean;
  readOnly: boolean;
  onSaved: () => Promise<void>;
}) {
  const intl = useIntl();
  const [needsList, setNeedsList] = useState(value);
  const { submitting, error, submit } = useSubmit(onSaved, {
    success: intl.formatMessage({
      id: 'settings.org.shipping.saved',
      defaultMessage: 'Shipping saved',
    }),
  });

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    void submit(() =>
      api('/organization', {
        method: 'PATCH',
        body: JSON.stringify({ shipNeedsPickList: needsList }),
      }),
    );
  }

  return (
    <SettingsSection
      title={intl.formatMessage({
        id: 'settings.org.shipping.title',
        defaultMessage: 'Shipping',
      })}
      learnMore={{ guide: 'organization', section: 'shipping' }}
      onSubmit={handleSubmit}
      error={error}
      submitting={submitting}
      readOnly={readOnly}
      saveLabel={intl.formatMessage({
        id: 'settings.org.shipping.save',
        defaultMessage: 'Save shipping',
      })}
      saveDisabled={needsList === value}
    >
      <FormControlLabel
        control={
          <Switch
            checked={needsList}
            onChange={(event) => setNeedsList(event.target.checked)}
            disabled={readOnly}
          />
        }
        label={intl.formatMessage({
          id: 'settings.org.shipping.needsPickList',
          defaultMessage: 'Ship needs a pick list',
        })}
      />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {needsList
          ? intl.formatMessage({
              id: 'settings.org.shipping.on',
              defaultMessage:
                'On: every line must be on the latest pick list printed from the place it ships from. The lot taken from the shelf is then the lot recorded.',
            })
          : intl.formatMessage({
              id: 'settings.org.shipping.off',
              defaultMessage:
                'Off: a pick list may be printed or not before Ship.',
            })}
      </Typography>
    </SettingsSection>
  );
}
