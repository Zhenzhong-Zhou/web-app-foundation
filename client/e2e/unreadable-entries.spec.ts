import type { Locator } from '@playwright/test';

import { expect, test } from './fixtures';
import { createPartner, signInAs } from './support/api';
import { saidOn } from './support/said';

/**
 * An entry the browser holds but cannot read, in a form that checks itself
 * (`noValidate`; the design language's "Refusals at their field"): its
 * value reads as empty, so the form refuses it under its field and sends
 * nothing, never saving it as none (#818's second review, B and C).
 *
 * In every engine, since each reads a typed entry its own way: Chromium,
 * WebKit and Firefox each hold "3e" in a number field, and a date typed in
 * part, as `validity.badInput`, before the field loses focus and after.
 * Each test makes its own organization, so it runs beside the others.
 */

/** What a person who cannot see the field is told with it. */
const saidWith = (field: Locator) =>
  field.evaluate(
    (element) =>
      document.getElementById(element.getAttribute('aria-describedby') ?? '')
        ?.textContent ?? '',
  );

test('Edit a partner › Type 3e in Days left, then Save: refused under the field, nothing sent; type 30, Save: saved', async ({
  page,
  freshOrg,
}) => {
  const partner = await createPartner(freshOrg.api, { name: 'E2E Days Left' });
  await signInAs(page, freshOrg.api);
  await page.goto(`/partners/${partner.id}`);
  await page.getByRole('button', { name: /^Edit/ }).first().click();
  const dialog = page.getByRole('dialog');
  const days = dialog.getByLabel('Days left needed on a lot');

  let sent = 0;
  page.on('request', (request) => {
    if (request.method() === 'PATCH') sent += 1;
  });

  await days.focus();
  await page.keyboard.type('3e');
  await dialog.getByRole('button', { name: 'Save' }).click();

  const wrong = saidOn('en', 'partners.minDaysLeft.wrong');
  await expect.poll(() => saidWith(days)).toBe(wrong);
  await expect(days).toBeFocused();
  await expect(days).toHaveAttribute('aria-invalid', 'true');
  expect(sent).toBe(0);

  await days.fill('30');
  expect(await saidWith(days)).not.toBe(wrong);
  const saved = page.waitForResponse(
    (response) => response.request().method() === 'PATCH',
  );
  await dialog.getByRole('button', { name: 'Save' }).click();
  expect((await saved).status()).toBe(204);
  await expect(dialog).toBeHidden();
});
