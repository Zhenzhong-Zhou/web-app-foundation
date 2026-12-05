import { expect, test } from './fixtures';
import { createPartner, signInAs } from './support/api';
import { shippedBack } from './support/supplier-returns';

/**
 * Recently opened (ADR-058): a record page, once opened, is on Home and in
 * the search before anything is typed, so `/` then Enter reopens it.
 */
test('a partner once opened is on Home and in the empty search', async ({
  page,
  freshOrg,
}) => {
  const partner = await createPartner(freshOrg.api, {
    name: 'E2E Recently Opened Pharmacy',
  });
  await signInAs(page, freshOrg.api);

  // The page reports its opening once the record has loaded, without
  // waiting for the answer. Leaving the moment the heading shows can
  // cancel that request in flight, and then nothing is remembered.
  const remembered = page.waitForResponse(
    (res) => res.url().endsWith('/recent') && res.request().method() === 'POST',
  );
  await page.goto(`/partners/${partner.id}`);
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'E2E Recently Opened Pharmacy',
    }),
  ).toBeVisible();
  expect((await remembered).status()).toBe(204);

  await page.goto('/');
  const recent = page.getByRole('region', { name: 'Recently opened' });
  await expect(
    recent.getByRole('link', { name: 'E2E Recently Opened Pharmacy' }),
  ).toBeVisible();

  // The search, focused before typing, offers it first.
  await page.keyboard.press('/');
  await expect(
    page.getByRole('option', { name: /E2E Recently Opened Pharmacy/ }),
  ).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/partners/${partner.id}$`));
});

test('a supplier return once opened is on Home, its supplier first, its number and kind after (ADR-098, R8)', async ({
  page,
  freshOrg,
}) => {
  const { supplierReturn } = await shippedBack(freshOrg.api);
  await signInAs(page, freshOrg.api);

  // Once its record has loaded, as a partner's page above.
  const remembered = page.waitForResponse(
    (res) => res.url().endsWith('/recent') && res.request().method() === 'POST',
  );
  await page.goto(`/supplier-returns/${supplierReturn.id}`);
  await expect(
    page.getByRole('heading', { level: 1, name: supplierReturn.number }),
  ).toBeVisible();
  expect((await remembered).status()).toBe(204);

  await page.goto('/');
  const opened = page
    .getByRole('region', { name: 'Recently opened' })
    .getByRole('link', { name: /^Pacific Extracts/ });
  await expect(opened).toContainText(
    `${supplierReturn.number} · Supplier return`,
  );
  await opened.click();
  await expect(page).toHaveURL(
    new RegExp(`/supplier-returns/${supplierReturn.id}$`),
  );
});
