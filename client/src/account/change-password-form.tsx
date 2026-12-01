import { Alert, Button, Stack, Typography } from '@mui/material';
import { type SubmitEvent, useState } from 'react';
import { useIntl } from 'react-intl';

import { ForgottenPasswordHint } from '../components/forgotten-password-hint';
import { FormError } from '../components/form-error';
import { PasswordField } from '../components/password-field';
import { api, hasCode } from '../lib/api';
import { useSubmit } from '../lib/use-submit';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../lib/validation';

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

/** A blank helper line, so the field does not jump when the warning appears. */
const RESERVED_LINE = ' ';

export function ChangePasswordForm() {
  const intl = useIntl();
  const [form, setForm] = useState(EMPTY);
  const [result, setResult] = useState<string | null>(null);
  // Cleared on success only. A failed attempt should not make the user
  // retype the two they got right.
  const { submitting, error, errorCode, submit } = useSubmit(() =>
    setForm(EMPTY),
  );

  function update(field: keyof typeof form) {
    return (event: { target: { value: string } }) =>
      setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  const mismatch =
    form.confirmPassword.length > 0 &&
    form.newPassword !== form.confirmPassword;

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    setResult(null);

    void submit(async () => {
      const { otherSessionsRevoked } = await api<{
        otherSessionsRevoked: number;
      }>('/account/password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: form.currentPassword,
          newPassword: form.newPassword,
        }),
      });

      // Reported rather than hidden: "two other devices were signed out" is
      // how someone notices a session they did not create.
      setResult(
        intl.formatMessage(
          {
            id: 'account.password.changed',
            defaultMessage:
              'Password changed.{count, plural, =0 {} one { # other device was signed out.} other { # other devices were signed out.}}',
          },
          { count: otherSessionsRevoked },
        ),
      );
    });
  }

  // The current password was refused (#120): marked on its field.
  const wrongPassword = hasCode(errorCode, 'password_incorrect');
  // The new one, refused as leaked or too easy to guess (ADR-096): marked
  // on its own field.
  const newPasswordRefused = hasCode(errorCode, 'password_refused');

  const changePassword = intl.formatMessage({
    id: 'account.password.title',
    defaultMessage: 'Change password',
  });

  return (
    <Stack component="form" onSubmit={handleSubmit} spacing={2}>
      <Typography variant="h6" component="h2">
        {changePassword}
      </Typography>

      {/* FormError, as the two deletion dialogs: the field points at the
          refusal's words alone, and the way on goes on its own line under
          them (conventions.md, "Error codes"). */}
      {error && (
        <FormError id="change-password-error" message={error}>
          {wrongPassword && <ForgottenPasswordHint />}
        </FormError>
      )}
      {result && <Alert severity="success">{result}</Alert>}

      {/* Required even though the caller is signed in: without it a stolen
          session converts into a permanent takeover. The session proves
          someone is using this browser; this proves someone knows the
          secret. */}
      <PasswordField
        id="currentPassword"
        label={intl.formatMessage({
          id: 'account.password.current',
          defaultMessage: 'Current password',
        })}
        autoComplete="current-password"
        required
        fullWidth
        value={form.currentPassword}
        onChange={update('currentPassword')}
        error={wrongPassword}
        slotProps={{
          htmlInput: {
            maxLength: PASSWORD_MAX_LENGTH,
            'aria-describedby': wrongPassword
              ? 'change-password-error'
              : undefined,
          },
        }}
      />

      <PasswordField
        id="newPassword"
        label={intl.formatMessage({
          id: 'auth.reset.newPassword',
          defaultMessage: 'New password',
        })}
        autoComplete="new-password"
        required
        fullWidth
        value={form.newPassword}
        onChange={update('newPassword')}
        error={newPasswordRefused}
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
            ...(newPasswordRefused && {
              'aria-describedby':
                'change-password-error newPassword-helper-text',
            }),
          },
        }}
      />

      {/* Client-side only, and worth having: a typo in a field you cannot
          read locks you out of an account you are currently inside. */}
      <PasswordField
        id="confirmPassword"
        label={intl.formatMessage({
          id: 'account.password.confirm',
          defaultMessage: 'Confirm new password',
        })}
        autoComplete="new-password"
        required
        fullWidth
        value={form.confirmPassword}
        onChange={update('confirmPassword')}
        error={mismatch}
        helperText={
          mismatch
            ? intl.formatMessage({
                id: 'account.password.mismatch',
                defaultMessage: 'These do not match.',
              })
            : RESERVED_LINE
        }
        slotProps={{ htmlInput: { maxLength: PASSWORD_MAX_LENGTH } }}
      />

      <Button
        type="submit"
        disabled={submitting || mismatch || form.confirmPassword.length === 0}
        sx={{ alignSelf: 'flex-start' }}
      >
        {submitting
          ? intl.formatMessage({
              id: 'account.password.changing',
              defaultMessage: 'Changing…',
            })
          : changePassword}
      </Button>
    </Stack>
  );
}
