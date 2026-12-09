import type { Locator, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { createApiContext, E2E_PASSWORD, signInAs } from './support/api';
import { saidBy, saidOn } from './support/said';

/**
 * Every test here provisions its own organisation, because these change the
 * account they run as. The shared owner from global-setup backs every other
 * spec's storageState — renaming it or rotating its password would fail tests
 * in files that never touched it, and the failure would point at the wrong
 * screen entirely.
 */

/** Whether these credentials still open a session. */
async function canSignIn(email: string, password: string): Promise<boolean> {
  const api = await createApiContext();

  try {
    const response = await api.post('/v1/auth/login', {
      data: { email, password },
    });
    return response.ok();
  } finally {
    await api.dispose();
  }
}

/**
 * Opens Change password's dialog from Your account, once the page is still.
 *
 * Your access fills in when its read returns, moving the cards below it down
 * by its role's lines. A click as it does pressed the button and released
 * beside it: the button had focus, no click reached it and no dialog opened
 * (#596). The role shown means nothing above the button is still to move.
 */
async function openChangePassword(page: Page): Promise<Locator> {
  await page.goto('/account');
  await expect(page.getByText('Owner', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Change password' }).click();
  return page.getByRole('dialog');
}

test('saves a new display name', async ({ page, freshOrg }) => {
  await signInAs(page, freshOrg.api);

  await page.goto('/account');
  await page.getByLabel('Your name').fill('Renamed Owner');
  await page.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(
    page.getByText(saidOn('en', 'account.profile.nameSaved')),
  ).toBeVisible();

  // Reloaded rather than trusting the form to echo what was typed: this is the
  // only thing proving the value round-tripped.
  await page.reload();
  await expect(page.getByLabel('Your name')).toHaveValue('Renamed Owner');
});

test('changes the password and keeps this session', async ({
  page,
  freshOrg,
}) => {
  const newPassword = 'e2e-changed-password-1';

  await signInAs(page, freshOrg.api);

  // The form opens in a dialog from Sign-in and security, whose own submit
  // is also Change password, so everything after is within the dialog.
  const dialog = await openChangePassword(page);
  await dialog.getByLabel('Current password').fill(E2E_PASSWORD);
  await dialog.locator('#newPassword').fill(newPassword);
  await dialog.getByLabel('Confirm new password').fill(newPassword);

  // Asserted on the status, not on an alert: getByRole('alert') matches the
  // error one too, so a failed change passed here and blew up two lines later
  // with nothing saying why.
  const response = page.waitForResponse(
    (res) =>
      res.url().includes('/account/password') &&
      res.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Change password' }).click();
  expect((await response).status()).toBe(200);

  // The old one is dead and the new one works. Asserted against the API rather
  // than the success message, because a handler that reported success without
  // writing the hash would look identical from the screen.
  expect(await canSignIn(freshOrg.email, E2E_PASSWORD)).toBe(false);
  expect(await canSignIn(freshOrg.email, newPassword)).toBe(true);

  /**
   * Still signed in here afterwards. A password change revokes other sessions
   * but rotates this one rather than clearing it (ADR-011).
   */
  await page.goto('/items');
  await expect(page).not.toHaveURL(/\/login/);
});

test('refuses a wrong current password and changes nothing', async ({
  page,
  freshOrg,
}) => {
  await signInAs(page, freshOrg.api);

  const dialog = await openChangePassword(page);
  await dialog.getByLabel('Current password').fill('not-the-right-one');
  await dialog.locator('#newPassword').fill('e2e-other-password-1');
  await dialog.getByLabel('Confirm new password').fill('e2e-other-password-1');

  const response = page.waitForResponse(
    (res) =>
      res.url().includes('/account/password') &&
      res.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Change password' }).click();
  expect((await response).status()).toBe(401);

  // Marked on its field, and tied to the refusal's way on (#120).
  const current = dialog.getByLabel('Current password');
  await expect(current).toHaveAttribute('aria-invalid', 'true');
  await expect(current).toHaveAccessibleDescription(
    'That password is not correct. Check it and try again.',
  );

  // A 401 that wrote the new hash anyway would be invisible from the screen,
  // so this checks both directions rather than the message.
  expect(await canSignIn(freshOrg.email, E2E_PASSWORD)).toBe(true);
  expect(await canSignIn(freshOrg.email, 'e2e-other-password-1')).toBe(false);
});

test('refuses an obvious new password, changes nothing and signs no device out (ADR-096)', async ({
  page,
  freshOrg,
}) => {
  // Another device, signed in before the change is tried.
  const other = await createApiContext();
  const signedIn = await other.post('/v1/auth/login', {
    data: { email: freshOrg.email, password: E2E_PASSWORD },
  });
  expect(signedIn.ok()).toBe(true);
  // The person's own name, digits and marks after it.
  const obvious = `${freshOrg.name} 2026!!`;

  await signInAs(page, freshOrg.api);
  const dialog = await openChangePassword(page);
  await dialog.getByLabel('Current password').fill(E2E_PASSWORD);
  const newPassword = dialog.locator('#newPassword');
  await newPassword.fill(obvious);
  await dialog.getByLabel('Confirm new password').fill(obvious);

  const response = page.waitForResponse(
    (res) =>
      res.url().includes('/account/password') &&
      res.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Change password' }).click();
  expect((await response).status()).toBe(400);

  // The new password marked, pointing at why and at the hint; the current
  // one, right, kept and not marked.
  await expect(newPassword).toHaveAttribute('aria-invalid', 'true');
  await expect(newPassword).toHaveAccessibleDescription(
    `${saidBy('en', 'auth.password.obvious')} ${saidOn('en', 'auth.passwordHint', { count: 15 })}`,
  );
  const current = dialog.getByLabel('Current password');
  await expect(current).toHaveValue(E2E_PASSWORD);
  await expect(current).not.toHaveAttribute('aria-invalid', 'true');

  expect(await canSignIn(freshOrg.email, E2E_PASSWORD)).toBe(true);
  expect(await canSignIn(freshOrg.email, obvious)).toBe(false);
  expect((await other.get('/v1/auth/me')).ok()).toBe(true);
  await other.dispose();
});

test('emails a reset link after a refused password, still signed in', async ({
  page,
  freshOrg,
}) => {
  await signInAs(page, freshOrg.api);

  const dialog = await openChangePassword(page);
  await dialog.getByLabel('Current password').fill('not-the-right-one');
  await dialog.locator('#newPassword').fill('e2e-other-password-1');
  await dialog.getByLabel('Confirm new password').fill('e2e-other-password-1');
  await dialog.getByRole('button', { name: 'Change password' }).click();

  const sent = page.waitForResponse(
    (res) =>
      res.url().includes('/auth/forgot-password') &&
      res.request().method() === 'POST',
  );
  await dialog.getByRole('button', { name: 'Email me a reset link' }).click();
  expect((await sent).status()).toBe(202);
  await expect(
    dialog.getByText(`A reset link is on its way to ${freshOrg.email}.`),
  ).toBeVisible();

  // Still signed in: finishing the reset is what signs every device out.
  await page.reload();
  await expect(page).toHaveURL(/\/account$/);
});

test('lists the current device and will not sign it out', async ({
  page,
  freshOrg,
}) => {
  await signInAs(page, freshOrg.api);

  await page.goto('/account/sessions');

  /**
   * The caller's own session is always in this list, so an empty one means
   * something went wrong rather than that there is nothing to show.
   *
   * The current row is disabled rather than hidden — the person needs to see
   * the device they are on, and ending it is sign-out, which clears the cookie
   * in the right order.
   */
  const rows = page.getByRole('listitem');
  await expect(rows.filter({ hasText: 'This device' })).toBeVisible();
  await expect(
    rows
      .filter({ hasText: 'This device' })
      .getByRole('button', { name: 'Sign out' }),
  ).toHaveCount(0);
});

/**
 * The account menu's preferences are selects in rows the arrow keys reach.
 * A MUI select that loses focus while closed rewrites its blur's target, and
 * that once bubbled on to its row's ButtonBase, which MUI then reported in
 * the console as a browser without :focus-visible.
 */
test('moves between the account menu’s preferences with no warning', async ({
  page,
  freshOrg,
}) => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await signInAs(page, freshOrg.api);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.getByRole('button', { name: /signed in as/ }).click();
  const menu = page.getByRole('menu');
  for (const name of ['Colour mode', 'Language', 'Text size']) {
    await menu.getByRole('combobox', { name, exact: true }).click();
    await expect(page.getByRole('listbox')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toBeHidden();
  }
  // Out of the last one, and out of the menu.
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();

  expect(warnings.filter((text) => text.includes(':focus-visible'))).toEqual(
    [],
  );
});
