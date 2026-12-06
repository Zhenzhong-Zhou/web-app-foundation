import { Box, FormControlLabel, Switch, Typography } from '@mui/material';
import { type SubmitEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import { SettingsSection } from '../components/settings-section';
import { api } from '../lib/api';
import { useSubmit } from '../lib/use-submit';

/**
 * Whether Ship needs a pick list (ADR-097, R14), the organization's
 * choice, off by default: while on, Ship refuses a line the latest list
 * printed from the place chosen does not cover, so the lot taken from the
 * shelf is the lot recorded, and Picked by must be given. The server
 * holds the rule; the Activity log keeps each change.
 *
 * Under it, shown only while it is on, "A second person checks each
 * shipment" (R16, S33a), off by default: while on, Checked by must be
 * given too, another name than Picked by. Turning the first off turns
 * this one off in the same save, which the server does as well.
 *
 * Beside them, in the same section and the same pattern, "Ship back needs
 * the supplier's return number" (ADR-098, 10a), off by default: while on,
 * a return to a supplier with none is refused at Ship back, where off
 * leaves one amber line.
 */
export function ShipNeedsPickListForm({
  value,
  secondCheck,
  supplierNumber,
  readOnly,
  onSaved,
}: {
  value: boolean;
  secondCheck: boolean;
  /** Ship back needs the supplier's return number (10a). */
  supplierNumber: boolean;
  readOnly: boolean;
  onSaved: () => Promise<void>;
}) {
  const intl = useIntl();
  const [needsList, setNeedsList] = useState(value);
  const [checks, setChecks] = useState(secondCheck);
  const [needsNumber, setNeedsNumber] = useState(supplierNumber);
  // Off with the first, as the server keeps it.
  const checksNow = needsList && checks;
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
        body: JSON.stringify({
          shipNeedsPickList: needsList,
          shipNeedsSecondCheck: checksNow,
          shipBackNeedsSupplierReturnNumber: needsNumber,
        }),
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
      saveDisabled={
        needsList === value &&
        checksNow === secondCheck &&
        needsNumber === supplierNumber
      }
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
                'On: every line must be on the latest pick list printed from the place it ships from, and Picked by must be given. The lot taken from the shelf is then the lot recorded.',
            })
          : intl.formatMessage({
              id: 'settings.org.shipping.off',
              defaultMessage:
                'Off: a pick list may be printed or not before Ship.',
            })}
      </Typography>
      {needsList && (
        <Box sx={{ pl: { xs: 2, sm: 6 } }}>
          <FormControlLabel
            control={
              <Switch
                checked={checks}
                onChange={(event) => setChecks(event.target.checked)}
                disabled={readOnly}
              />
            }
            label={intl.formatMessage({
              id: 'settings.org.shipping.secondCheck',
              defaultMessage: 'A second person checks each shipment',
            })}
          />
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {checks
              ? intl.formatMessage({
                  id: 'settings.org.shipping.secondCheckOn',
                  defaultMessage:
                    'On: Checked by must be given too, and must be a different name from Picked by.',
                })
              : intl.formatMessage({
                  id: 'settings.org.shipping.secondCheckOff',
                  defaultMessage:
                    'Off: Checked by may be left empty, as in a warehouse of one.',
                })}
          </Typography>
        </Box>
      )}
      <FormControlLabel
        control={
          <Switch
            checked={needsNumber}
            onChange={(event) => setNeedsNumber(event.target.checked)}
            disabled={readOnly}
          />
        }
        label={intl.formatMessage({
          id: 'settings.org.shipping.shipBackNeedsNumber',
          defaultMessage: 'Ship back needs the supplier’s return number',
        })}
      />
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {needsNumber
          ? intl.formatMessage({
              id: 'settings.org.shipping.shipBackNeedsNumberOn',
              defaultMessage:
                'On: a return to a supplier cannot be shipped back until it has the supplier’s own return number.',
            })
          : intl.formatMessage({
              id: 'settings.org.shipping.shipBackNeedsNumberOff',
              defaultMessage:
                'Off: Ship back warns when the supplier’s return number is missing, and the goods go all the same.',
            })}
      </Typography>
    </SettingsSection>
  );
}
