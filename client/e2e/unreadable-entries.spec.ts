import type { Locator } from '@playwright/test';

import { expect, test } from './fixtures';
import { createPartner, createProduct, signInAs } from './support/api';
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

test('New order › Type only the month of Expected, then Raise as draft: refused under Expected, nothing raised; clear it, Raise as draft: raised', async ({
  page,
  freshOrg,
}) => {
  await createPartner(freshOrg.api, { name: 'E2E Supplier', isSupplier: true });
  const product = await createProduct(freshOrg.api, { sku: 'E2E-EXPECTED' });
  await signInAs(page, freshOrg.api);
  const partners = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/v1/partners' &&
      response.request().method() === 'GET',
  );
  await page.goto('/orders/new');
  expect((await partners).ok()).toBe(true);

  await page.getByRole('radio', { name: /^Buying/ }).check();
  await page.getByRole('combobox', { name: 'Supplier', exact: true }).click();
  await page.getByRole('option', { name: /E2E Supplier/ }).click();
  await page.getByRole('combobox', { name: 'Item' }).click();
  await page.getByRole('option', { name: new RegExp(product.sku) }).click();
  await page.getByRole('textbox', { name: 'Quantity' }).fill('5');

  let raised = 0;
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      new URL(request.url()).pathname === '/api/v1/orders'
    )
      raised += 1;
  });

  // The month alone, then away from the field: each engine holds it as an
  // entry it cannot read, its value empty.
  const expected = page.getByLabel(/^Expected/);
  await expected.focus();
  await page.keyboard.type('12');
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: 'Raise as draft' }).click();

  const unreadable = saidOn('en', 'orders.create.expectedUnreadable');
  await expect.poll(() => saidWith(expected)).toBe(unreadable);
  await expect(expected).toBeFocused();
  await expect(expected).toHaveAttribute('aria-invalid', 'true');
  await expect(page).toHaveURL(/\/orders\/new$/);
  expect(raised).toBe(0);

  // Cleared as a person clears it, Backspace on each part: WebKit keeps a
  // part typed through a fill with nothing.
  await expected.focus();
  for (let part = 0; part < 3; part += 1)
    await page.keyboard.press('Backspace');
  await page.getByRole('button', { name: 'Raise as draft' }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);
  expect(raised).toBe(1);
});
