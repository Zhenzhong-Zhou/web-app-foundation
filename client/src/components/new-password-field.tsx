import type { TextFieldProps } from '@mui/material';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '../lib/validation';
import { PasswordField } from './password-field';
import { useFocusRefused } from './use-focus-refused';

type NewPasswordFieldProps = Omit<
  TextFieldProps,
  'type' | 'inputRef' | 'autoComplete' | 'error' | 'slotProps' | 'helperText'
> & {
  id: string;
  /**
   * The id of the refusal's words when the server refused this password
   * as leaked or too easy to guess (ADR-096), undefined otherwise.
   */
  refusedBy?: string;
  /** In place of the hint, where a page says a little more. */
  helperText?: ReactNode;
};

/**
 * The field a new password is chosen in, on Register, an invitation,
 * Reset password and Change password (ADR-096): its bounds, its hint, and
 * the server's refusal at it.
 *
 * new-password, not current-password: this is what prompts a manager to
 * offer a generated one (ADR-017). The bounds are stated, never the
 * authority: anything the browser checks is bypassed by curl, and the 400
 * is the real control. Several unrelated words are the easy way to the
 * length.
 *
 * Refused, the field is marked and reads the refusal's words, then the
 * hint by MUI's own id for it, which a value set here replaces. The hint
 * keeps its own colour: red under a password long enough, it read as
 * length the fault (#725's walkthrough panel). Focus goes to the field,
 * not left on the page above Email, far from it on a phone.
 */
export function NewPasswordField({
  id,
  refusedBy,
  helperText,
  ...props
}: NewPasswordFieldProps) {
  const intl = useIntl();

  // PasswordField keeps its input's ref; the input carries the id.
  useFocusRefused(id, refusedBy !== undefined);

  return (
    <PasswordField
      {...props}
      id={id}
      autoComplete="new-password"
      error={refusedBy !== undefined}
      helperText={
        helperText ??
        intl.formatMessage(
          {
            id: 'auth.passwordHint',
            defaultMessage:
              'At least {count} characters. Try several unrelated words.',
          },
          { count: PASSWORD_MIN_LENGTH },
        )
      }
      slotProps={{
        htmlInput: {
          minLength: PASSWORD_MIN_LENGTH,
          maxLength: PASSWORD_MAX_LENGTH,
          ...(refusedBy !== undefined && {
            'aria-describedby': `${refusedBy} ${id}-helper-text`,
          }),
        },
        formHelperText: { error: false },
      }}
    />
  );
}
