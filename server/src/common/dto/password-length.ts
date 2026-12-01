import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { ValidateBy } from 'class-validator';

import { defineMessage, rule } from '../../i18n/validation';
import { PASSWORD_MIN_LENGTH } from './account-rules';

/**
 * The sentence a new password too short is refused with: what to do, in
 * the reader's language, naming no field (#148). A tab opened before the
 * least length was 15 still checks 12, so 12 to 14 characters reach the
 * server from it; this is what the person reads there (ADR-096).
 */
export const PASSWORD_TOO_SHORT = defineMessage({
  id: 'validation.passwordLength',
  defaultMessage: 'Use at least 15 characters for the password.',
});

/**
 * A new password of at least PASSWORD_MIN_LENGTH characters, one for each
 * Unicode code point, as NIST counts them (ADR-096). class-validator's
 * `MinLength` counts an emoji's variation selector as nothing ("✔️" is
 * 1), so it would refuse a password of 15 code points; this one does not.
 *
 * The API document's `minLength` is said here, since the document reads it
 * from `MinLength` alone.
 */
export const IsLongEnoughPassword = () =>
  applyDecorators(
    ApiProperty({ minLength: PASSWORD_MIN_LENGTH }),
    ValidateBy({
      name: 'isLongEnoughPassword',
      constraints: [PASSWORD_MIN_LENGTH],
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' && [...value].length >= PASSWORD_MIN_LENGTH,
        defaultMessage: rule(PASSWORD_TOO_SHORT),
      },
    }),
  );
