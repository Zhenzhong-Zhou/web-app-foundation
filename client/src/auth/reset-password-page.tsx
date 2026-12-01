import { Alert, Button, Link } from '@mui/material';
import { type SubmitEvent, useState } from 'react';
import { useIntl } from 'react-intl';
import {
  Link as RouterLink,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';

import { PasswordField } from '../components/password-field';
import { api, ApiError, hasCode } from '../lib/api';
import { useFailureWords } from '../lib/use-failure-words';
import {
  looksLikeToken,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../lib/validation';
import { AuthLayout } from './auth-layout';
import { useAuth } from './use-auth';

/**
 * Public by necessity (ADR-020): opened while signed out by definition — the
 * user is here because they lost access.
 *
 * Unlike verification, the token is spent on submit rather than on mount, so
 * there is no StrictMode hazard: nothing fires until a person clicks.
 */
export function ResetPasswordPage() {
  const intl = useIntl();
  const [params] = useSearchParams();
  const { refresh } = useAuth();
  const navigate = useNavigate();

  const token = params.get('token');

  const [password, setPassword] = useState('');
  // A refusal as it came, worded as the page renders (ADR-081).
  const [error, setError] = useState<unknown>(null);
  const errorWords = useFailureWords(error);
  // Refused as leaked or too easy to guess (ADR-096): marked on its field,
  // the link still good for another.
  const passwordRefused =
    error instanceof ApiError &&
    hasCode(error.code ?? null, 'password_refused');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await api('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      });

      // The reset revoked every session (ADR-017), so any cookie this browser
      // still holds is dead. Without this the app would believe it is signed
      // in and 401 on the next request it makes.
      await refresh();

      // No session is issued in exchange, deliberately: signing in with the
      // password just chosen is when a manager reliably captures it.
      navigate('/login', { replace: true });
    } catch (caught) {
      setError(caught);
      setSubmitting(false);
    }
  }

  if (!looksLikeToken(token)) {
    return (
      <AuthLayout
        title={intl.formatMessage({
          id: 'auth.badLink',
          defaultMessage: 'That link did not work',
        })}
      >
        <Alert severity="error">
          {intl.formatMessage({
            id: 'auth.reset.badLink',
            defaultMessage: 'The link is incomplete or has expired.',
          })}
        </Alert>
        <Link component={RouterLink} to="/forgot-password" variant="body2">
          {intl.formatMessage({
            id: 'auth.reset.requestNew',
            defaultMessage: 'Request a new one',
          })}
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={intl.formatMessage({
        id: 'auth.reset.title',
        defaultMessage: 'Choose a new password',
      })}
      onSubmit={handleSubmit}
    >
      {errorWords && (
        <Alert id="reset-password-error" severity="error">
          {errorWords}
        </Alert>
      )}

      <PasswordField
        id="password"
        label={intl.formatMessage({
          id: 'auth.reset.newPassword',
          defaultMessage: 'New password',
        })}
        autoComplete="new-password"
        required
        fullWidth
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={passwordRefused}
        helperText={intl.formatMessage(
          {
            id: 'auth.passwordHint',
            defaultMessage:
              'At least {count} characters. Try several unrelated words.',
          },
          { count: PASSWORD_MIN_LENGTH },
        )}
        slotProps={{
          htmlInput: {
            minLength: PASSWORD_MIN_LENGTH,
            maxLength: PASSWORD_MAX_LENGTH,
            // Refused, the refusal's words, then the hint by MUI's own id
            // for it, which a value set here replaces.
            ...(passwordRefused && {
              'aria-describedby': 'reset-password-error password-helper-text',
            }),
          },
        }}
      />

      <Button type="submit" variant="contained" disabled={submitting}>
        {submitting
          ? intl.formatMessage({
              id: 'auth.reset.saving',
              defaultMessage: 'Saving…',
            })
          : intl.formatMessage({
              id: 'auth.reset.save',
              defaultMessage: 'Set new password',
            })}
      </Button>
    </AuthLayout>
  );
}
