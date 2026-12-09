import { Alert, Button, Stack, TextField, Typography } from '@mui/material';
import { type SubmitEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import { useAuth } from '../auth/use-auth';
import { LanguageSelect } from '../components/language-select';
import { api, messageFor } from '../lib/api';
import { NAME_MAX_LENGTH } from '../lib/validation';
import { SavedWord } from './saved-word';

export function ProfileForm() {
  const intl = useIntl();
  const { session, refresh } = useAuth();

  const [name, setName] = useState(session?.user.name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [languageSaved, setLanguageSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const languageNotChosen = !session?.user.locale;

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    setSaved(false);

    try {
      await api('/account/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      });

      // The header renders the name from session, so it would otherwise stay
      // stale until the next page load.
      await refresh();
      setSaved(true);
    } catch (caught) {
      setError(messageFor(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Stack component="form" onSubmit={handleSubmit} spacing={2}>
      <Typography variant="h6" component="h2">
        {intl.formatMessage({
          id: 'account.profile.title',
          defaultMessage: 'Profile',
        })}
      </Typography>

      {/* The same picker as the account menu's (ADR-054): it saves itself
          the moment it changes, so it sits first, above the fields Save
          submits, as the board "A save says so" draws it, and says so
          twice: under it, and once saved, in the language just chosen
          until the next choice (ADR-090, amended December 2026). Here it
          shows the account's own choice, and says what none means (#119). */}
      <Stack spacing={0.5} sx={{ alignItems: 'flex-start' }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intl.formatMessage({
            id: 'language.label',
            defaultMessage: 'Language',
          })}
        </Typography>
        <LanguageSelect
          account
          describedBy={
            languageNotChosen
              ? 'language-saves language-not-chosen'
              : 'language-saves'
          }
          onSave={(saving) => {
            setLanguageSaved(false);
            void saving.then(setLanguageSaved);
          }}
        />
        <Typography
          id="language-saves"
          variant="body2"
          sx={{ color: 'text.secondary' }}
        >
          {intl.formatMessage({
            id: 'account.profile.languageSaves',
            defaultMessage: 'Saves as soon as you choose.',
          })}
        </Typography>
        {languageNotChosen && (
          <Typography
            id="language-not-chosen"
            variant="body2"
            sx={{ color: 'text.secondary' }}
          >
            {intl.formatMessage({
              id: 'account.profile.languageNotChosen',
              defaultMessage:
                'Not chosen yet: the screens follow this device. Choose one so emails reach you in it too.',
            })}
          </Typography>
        )}
        <SavedWord
          said={
            languageSaved
              ? intl.formatMessage({
                  id: 'account.profile.languageSaved',
                  defaultMessage: 'Language saved.',
                })
              : null
          }
        />
      </Stack>

      {/* Save's refusal, just above the name it sent, not above Language,
          which saves itself (ADR-090's second review, finding 5). */}
      {error && <Alert severity="error">{error}</Alert>}

      <TextField
        id="name"
        label={intl.formatMessage({
          id: 'auth.register.yourName',
          defaultMessage: 'Your name',
        })}
        autoComplete="name"
        required
        fullWidth
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          setSaved(false);
        }}
        slotProps={{ htmlInput: { maxLength: NAME_MAX_LENGTH } }}
      />

      {/* Read-only. Changing an address is a flow, not a field: the new one
          has to be verified before it takes effect, or a typo locks the
          account out. The endpoint rejects an email in this body. */}
      <TextField
        label={intl.formatMessage({
          id: 'auth.field.email',
          defaultMessage: 'Email',
        })}
        value={session?.user.email ?? ''}
        disabled
        fullWidth
        helperText={intl.formatMessage({
          id: 'account.profile.emailFixed',
          defaultMessage: 'Changing your email address isn’t available yet.',
        })}
      />

      {/* What Save saved, beside it rather than above the fields
          (ADR-090, amended December 2026, R4). */}
      <Stack
        direction="row"
        sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 2, rowGap: 1 }}
      >
        <Button
          type="submit"
          disabled={submitting || name === session?.user.name}
        >
          {submitting
            ? intl.formatMessage({
                id: 'common.saving',
                defaultMessage: 'Saving…',
              })
            : intl.formatMessage({ id: 'common.save', defaultMessage: 'Save' })}
        </Button>
        <SavedWord
          said={
            saved
              ? intl.formatMessage({
                  id: 'account.profile.nameSaved',
                  defaultMessage: 'Your name is saved.',
                })
              : null
          }
        />
      </Stack>
    </Stack>
  );
}
