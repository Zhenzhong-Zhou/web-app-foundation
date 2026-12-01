import { readFile } from 'node:fs/promises';

import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { OWNER_CREDENTIALS_PATH } from './global-setup';
import { registerOrganization, uniqueEmail } from './support/api';
import { latestEmailTo, tokenIn } from './support/mail';
import { saidBy, saidOn } from './support/said';

/**
 * ROUTES AND SELECTORS ARE ASSUMPTIONS. `/login` and the accessible names below
 * are a first guess at the markup in src/auth. Adjust them once, here, and the
 * rest of the suite keeps working — no other spec touches the login screen.
 *
 * Prefer getByRole and getByLabel over CSS. MUI generates class names that
 * change between builds, and a selector like `.MuiButton-root:nth-child(2)`
 * breaks the first time someone reorders a form. Roles do not.
 */

// Global setup signs everyone in. This one file has to start signed out.
test.use({ storageState: { cookies: [], origins: [] } });

test('signs in with valid credentials and lands in the app', async ({
  page,
}) => {
  const credentials = JSON.parse(
    await readFile(OWNER_CREDENTIALS_PATH, 'utf8'),
  ) as { email: string; password: string; organizationName: string };

  await page.goto('/login');

  // The field's label starts with Password (a required field adds " *");
  // its Show password button's name does not, so this finds the field alone.
  await page.getByLabel(/email/i).fill(credentials.email);
  await page.getByLabel(/^password/i).fill(credentials.password);
  await page.getByRole('button', { name: /sign in|log in/i }).click();

  await expect(page).not.toHaveURL(/\/login/);

  /**
   * The organisation name comes from GET /v1/auth/me, so asserting on it proves
   * the session is usable — not merely that a redirect fired. A URL check alone
   * would pass against a shell still waiting on that request.
   *
   * Scoped to the banner so this keeps testing the header specifically: an
   * unscoped locator would start matching page content the moment a screen
   * happens to render the org name or an Account link of its own.
   */
  const banner = page.getByRole('banner');
  await expect(banner).toContainText(credentials.organizationName);

  /**
   * A nav destination rather than Account, which lives behind the account
   * menu. The organisation name above already proves the session resolved;
   * this proves the signed-in chrome rendered with it. Since ADR-055 the
   * links are in the rail beside the page, a navigation landmark named
   * Main, not in the banner.
   */
  await expect(
    page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Inventory' }),
  ).toBeVisible();
});

test('rejects a wrong password without revealing whether the account exists', async ({
  page,
}) => {
  const credentials = JSON.parse(
    await readFile(OWNER_CREDENTIALS_PATH, 'utf8'),
  ) as { email: string };

  await page.goto('/login');

  await page.getByLabel(/email/i).fill(credentials.email);
  await page.getByLabel(/^password/i).fill('definitely-the-wrong-password');
  await page.getByRole('button', { name: /sign in|log in/i }).click();

  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
  // Both fields marked, since which one is wrong must not be said (#120).
  await expect(page.getByLabel(/email/i)).toHaveAttribute(
    'aria-invalid',
    'true',
  );
  await expect(page.getByLabel(/^password/i)).toHaveAttribute(
    'aria-invalid',
    'true',
  );

  /**
   * The server returns an identical response for a wrong password and an
   * unknown address, down to the timing (ADR-011). If the UI ever surfaces
   * "no account found", that server-side care is wasted — so assert the
   * message stays generic.
   */
  await expect(page.getByRole('alert')).not.toContainText(
    /not found|no account/i,
  );
});

/** The hint under a new password (ADR-096). */
const HINT = saidOn('en', 'auth.passwordHint', { count: 15 });

/** A refusal's words, then the hint: what a refused field points at. */
const REFUSED = `${saidBy('en', 'auth.password.obvious')} ${HINT}`;

/** A password of several unrelated words, as the hint suggests. */
const PASSPHRASE = 'kettle orbit lantern moss';

/** Register's form filled but for the password, which it returns. */
async function registerAs(page: Page, email: string) {
  await page.goto('/register');
  await page.getByLabel('Your name').fill('Mei Lin');
  await page.getByLabel('Company name').fill('Northside Herbs');
  await page.getByLabel('Email').fill(email);
  return page.getByLabel(/^Password/);
}

const posted = (page: Page, path: string) =>
  page.waitForResponse(
    (res) =>
      new URL(res.url()).pathname.endsWith(path) &&
      res.request().method() === 'POST',
  );

test('Register refuses an obvious password, makes nothing, and keeps what was typed (ADR-096)', async ({
  page,
}) => {
  const email = uniqueEmail('obvious');
  const password = await registerAs(page, email);
  // The password #725 found taken.
  await password.fill('123456789101112');

  const refused = posted(page, '/auth/register');
  await page.getByRole('button', { name: 'Create account' }).click();
  expect((await refused).status()).toBe(400);

  // Marked, and pointing at why and at the hint.
  await expect(password).toHaveAttribute('aria-invalid', 'true');
  await expect(password).toHaveAccessibleDescription(REFUSED);
  await expect(page.getByLabel('Your name')).toHaveValue('Mei Lin');
  await expect(page.getByLabel('Company name')).toHaveValue('Northside Herbs');
  await expect(page.getByLabel('Email')).toHaveValue(email);

  // Nothing was made: the same address takes another password.
  await password.fill(PASSPHRASE);
  const made = posted(page, '/auth/register');
  await page.getByRole('button', { name: 'Create account' }).click();
  expect((await made).status()).toBe(201);
  await expect(page).not.toHaveURL(/\/register/);
});

test('Register sends nothing for 14 characters, and points at the field (ADR-096)', async ({
  page,
}) => {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      new URL(request.url()).pathname.endsWith('/auth/register')
    ) {
      sent.push(request.url());
    }
  });
  const password = await registerAs(page, uniqueEmail('short'));
  await password.fill('fourteen chars');

  await page.getByRole('button', { name: 'Create account' }).click();

  // The browser's own check: the focus on the field, the hint its
  // description, and nothing sent.
  await expect(password).toBeFocused();
  expect(
    await password.evaluate(
      (input: HTMLInputElement) => input.validity.tooShort,
    ),
  ).toBe(true);
  await expect(password).toHaveAccessibleDescription(HINT);
  await expect(page).toHaveURL(/\/register$/);
  expect(sent).toEqual([]);
});

test('Reset password refuses an obvious password, and its link then takes another (ADR-096)', async ({
  page,
}) => {
  const owner = await registerOrganization('reset');
  const asked = await owner.api.post('/v1/auth/forgot-password', {
    data: { email: owner.email },
  });
  expect(asked.status()).toBe(202);
  await owner.api.dispose();
  const token = tokenIn(
    await latestEmailTo(owner.email, { subject: /^Reset your password$/ }),
    '/reset-password',
  );

  await page.goto(`/reset-password?token=${token}`);
  const password = page.getByLabel(/^New password/);
  await password.fill('password1234567');
  const refused = posted(page, '/auth/reset-password');
  await page.getByRole('button', { name: 'Set new password' }).click();
  expect((await refused).status()).toBe(400);

  await expect(password).toHaveAttribute('aria-invalid', 'true');
  await expect(password).toHaveAccessibleDescription(REFUSED);

  // The link was not used up: another password with it, then Sign in.
  await password.fill(PASSPHRASE);
  await page.getByRole('button', { name: 'Set new password' }).click();
  await page.waitForURL('/login');
  await page.getByLabel(/email/i).fill(owner.email);
  await page.getByLabel(/^password/i).fill(PASSPHRASE);
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.getByRole('banner')).toContainText(owner.organizationName);
});
