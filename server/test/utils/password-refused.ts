import type { Locale } from '../../src/common/locales';
import { body } from './fixtures';
import { said } from './said';

/**
 * A new password refused (ADR-096, R6): the reason's sentence in the
 * language asked, and the one code each form marks its password field by.
 */
export function expectPasswordRefused(
  res: { body: unknown },
  reason: 'leaked' | 'obvious' | 'sameAsCurrent',
  language: Locale = 'en',
): void {
  expect(body<{ message: string; code?: string }>(res)).toMatchObject({
    message: said(language, `auth.password.${reason}`),
    code: 'password_refused',
  });
}
