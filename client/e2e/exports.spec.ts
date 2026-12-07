import { readFile } from 'node:fs/promises';

import { expect, test } from './fixtures';
import { created, createPartner, createProduct, signInAs } from './support/api';
import { saidBy } from './support/said';

/**
 * Exports (ADR-057), end to end: a list narrowed to a period, exported, and
 * the file the browser saves is the server's CSV, named for the list and
 * the day. Its own organization, so it can run beside the rest.
 */
test('exports this month’s orders as a CSV the browser saves', async ({
  page,
  freshOrg,
}) => {
  await signInAs(page, freshOrg.api);
  await page.goto('/orders');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Orders' }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Period' }).click();
  await page.getByRole('menuitem', { name: 'This month' }).click();
  await expect(page.getByLabel('Expected from')).not.toHaveValue('');

  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  const download = await saved;

  expect(download.suggestedFilename()).toMatch(
    /^orders-\d{4}-\d{2}-\d{2}\.csv$/,
  );
  const text = await readFile(await download.path(), 'utf8');
  // The byte-order mark for Excel, then the headers in English.
  expect(
    text.startsWith('\uFEFFNumber,Reference,Direction,Status,Partner'),
  ).toBe(true);
});

/**
 * Partners narrowed to its customers, then exported (ADR-026, amended for
 * #818, R12; its interaction table's row; ADR-057): the file holds the
 * rows the list shows, with whether each counts as a customer and as a
 * supplier. A customer by its mark, one by its mark and as a supplier
 * too, one by a sale confirmed to it and no mark; a supplier, left out.
 */
test('Partners › Choose the Customers filter, then Export: the list narrows, the file holds the same rows with the two columns; the list; Clear the filter', async ({
  page,
  freshOrg,
}) => {
  await createPartner(freshOrg.api, {
    name: 'E2E Corner Pharmacy',
    isCustomer: true,
  });
  await createPartner(freshOrg.api, {
    name: 'E2E Both Ways',
    isCustomer: true,
    isSupplier: true,
  });
  await createPartner(freshOrg.api, {
    name: 'E2E Bottle Works',
    isSupplier: true,
  });
  const soldTo = await createPartner(freshOrg.api, { name: 'E2E Sold To' });
  const product = await createProduct(freshOrg.api, { sku: 'E2E-EXP-818' });
  const { order } = await created<{ order: { id: string } }>(
    await freshOrg.api.post('/v1/orders', {
      data: {
        partnerId: soldTo.id,
        direction: 'sale',
        // A sale is confirmed with its prices.
        lines: [
          {
            variantId: product.variantId,
            quantityOrdered: '5',
            unitPrice: '10.00',
            currency: 'CAD',
          },
        ],
      },
    }),
  );
  const confirmed = await freshOrg.api.patch(`/v1/orders/${order.id}`, {
    data: { status: 'confirmed' },
  });
  expect(confirmed.ok(), await confirmed.text()).toBeTruthy();

  await signInAs(page, freshOrg.api);
  await page.goto('/partners');
  const names = page.getByRole('row').getByRole('cell').filter({
    hasText: /^E2E /,
  });
  const everyone = [
    'E2E Both Ways',
    'E2E Bottle Works',
    'E2E Corner Pharmacy',
    'E2E Sold To',
  ];
  await expect(names).toHaveText(everyone);

  const customers = page.getByRole('button', {
    name: 'Customers',
    exact: true,
  });
  await customers.click();
  await expect(customers).toHaveAttribute('aria-pressed', 'true');
  await expect(page).toHaveURL(/[?&]kind=customer(&|$)/);
  const shown = ['E2E Both Ways', 'E2E Corner Pharmacy', 'E2E Sold To'];
  await expect(names).toHaveText(shown);

  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toMatch(
    /^partners-\d{4}-\d{2}-\d{2}\.csv$/,
  );
  const [header, ...rows] = (await readFile(await download.path(), 'utf8'))
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(','));
  const column = (id: string) => header!.indexOf(saidBy('en', id));
  const [name, customer, supplier] = [
    column('exports.column.name'),
    column('exports.column.customer'),
    column('exports.column.supplier'),
  ];
  expect(customer).toBeGreaterThan(-1);
  expect(supplier).toBeGreaterThan(-1);
  const yes = saidBy('en', 'exports.value.yes');
  const no = saidBy('en', 'exports.value.no');
  expect(rows.map((row) => [row[name], row[customer], row[supplier]])).toEqual([
    ['E2E Both Ways', yes, yes],
    ['E2E Corner Pharmacy', yes, no],
    ['E2E Sold To', yes, no],
  ]);

  // Pressed again, the filter is cleared: everyone, and none in the address.
  await customers.click();
  await expect(customers).toHaveAttribute('aria-pressed', 'false');
  await expect(page).not.toHaveURL(/kind=/);
  await expect(names).toHaveText(everyone);
});
