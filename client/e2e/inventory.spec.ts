import type { APIRequestContext } from '@playwright/test';

import { expect, test } from './fixtures';
import {
  createLocation,
  createPartner,
  createProduct,
  signInAs,
} from './support/api';
import { folded, inGroup, listed } from './support/partner-picker';
import { saidOn } from './support/said';

/**
 * The end-to-end claim the whole stock layer was built to make: a person types
 * a quantity into a form and the number appears in a table, having crossed the
 * DTO, the ledger, the cache, and back out through a three-table join.
 *
 * Server e2e already proves each piece. What only a browser can prove is that
 * the pieces agree about field names — the class of bug a mocked API cannot
 * catch, because a mock is built from the same assumptions the client is.
 *
 * Setup goes through the API. The variant and the location are not what is
 * under test here, and driving their forms would make this slow and couple it
 * to screens it has no opinion about.
 */

test('receives stock and shows it in the inventory table', async ({
  page,
  api,
}) => {
  const product = await createProduct(api, { name: 'E2E Receivable Widget' });
  // A place named for this run: the shared organization keeps every run's
  // places, so a fixed name is two options by the second (--repeat-each).
  const location = await createLocation(api);

  await page.goto('/inventory');

  // The header's; a first use's empty list offers it too (ADR-093).
  await page.getByRole('button', { name: 'Receive stock' }).first().click();

  const dialog = page.getByRole('dialog');

  // MUI renders a select as a button that opens a listbox, so each choice is
  // two steps rather than a fill.
  await dialog.getByLabel('Item').click();
  await page.getByRole('option', { name: new RegExp(product.sku) }).click();

  // Asked of every receipt with no order (ADR-094, R11).
  await dialog.getByLabel('Why is there no order?').click();
  await page.getByRole('option', { name: 'Opening stock' }).click();

  await dialog.getByLabel('Into').click();
  await page.getByRole('option', { name: location.name }).click();

  await dialog.getByLabel('Quantity').fill('40.5');
  await dialog.getByRole('button', { name: 'Receive' }).click();

  /**
   * The server's 40.5000, read without padding zeros (displayQuantity,
   * ADR-055): trimmed as text, never parsed, so a column turned float would
   * still show here as its digits changed. Matched as the whole cell, since
   * "40.5 each" is inside "140.5 each"; On hand is the first, Free the
   * same beside it. A row per code (ADR-093) opens to where it is, and
   * the receipt lands with it open there (ADR-094's table).
   */
  const row = page.getByRole('row', { name: new RegExp(product.sku) }).first();

  await expect(row).toBeVisible();
  await expect(
    row.getByRole('cell', { name: '40.5 each', exact: true }).first(),
  ).toBeVisible();
  await expect(
    row.getByRole('button', { name: /^1 place: hide where/ }),
  ).toHaveAttribute('aria-expanded', 'true');
  await expect(
    page.getByRole('row', { name: new RegExp(location.name) }),
  ).toBeVisible();
});

test('requires a lot for a lot-tracked variant', async ({ page, api }) => {
  const product = await createProduct(api, {
    name: 'E2E Tracked Widget',
    tracksLots: true,
  });
  const location = await createLocation(api);

  await page.goto('/inventory');
  await page.getByRole('button', { name: 'Receive stock' }).first().click();

  const dialog = page.getByRole('dialog');

  // Hidden until a lot-tracked item is chosen, because the server refuses a lot
  // on a variant that does not track them and refuses a movement without one on
  // a variant that does (ADR-023).
  await expect(dialog.getByLabel('Lot number')).toBeHidden();

  await dialog.getByLabel('Item').click();
  await page.getByRole('option', { name: new RegExp(product.sku) }).click();

  await expect(dialog.getByLabel('Lot number')).toBeVisible();

  await dialog.getByLabel('Why is there no order?').click();
  await page.getByRole('option', { name: 'Opening stock' }).click();

  await dialog.getByLabel('Into').click();
  await page.getByRole('option', { name: location.name }).click();

  await dialog.getByLabel('Quantity').fill('12');
  await dialog.getByLabel('Lot number').fill('L2024-A');
  // A first lot: none chosen, so its expiry is asked (ADR-094, R8).
  await dialog.getByRole('radio', { name: 'Doesn’t expire' }).check();
  await dialog.getByRole('button', { name: 'Receive' }).click();

  const row = page.getByRole('row', { name: new RegExp(product.sku) }).first();

  await expect(row).toBeVisible();
  await expect(
    row.getByRole('cell', { name: '12 each', exact: true }).first(),
  ).toBeVisible();
  // Landed open at its place and the place's lots, the lot a link to its
  // trace (ADR-093, R2; ADR-094's table).
  await expect(
    page.getByRole('button', {
      name: `1 lot: hide the lots at ${location.name}`,
    }),
  ).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('link', { name: 'L2024-A' })).toBeVisible();
});

test('refuses to ship more than the shelf holds', async ({ page, api }) => {
  const product = await createProduct(api, { name: 'E2E Oversell Widget' });
  const location = await createLocation(api, { name: 'E2E Oversell Bay' });

  await api.post('/v1/stock/movements', {
    data: {
      variantId: product.variantId,
      toLocationId: location.id,
      quantity: '5',
      reason: 'receipt',
    },
  });

  /**
   * There is no shipping screen yet, so this drives the API and asserts the
   * table rather than a form. It is here because the 409 is the one server
   * behaviour the receiving screen will eventually have to render, and a test
   * that watches the number stay at 5 is the cheapest way to notice if the
   * constraint is ever removed.
   */
  const oversell = await api.post('/v1/stock/movements', {
    data: {
      variantId: product.variantId,
      fromLocationId: location.id,
      quantity: '6',
      reason: 'shipment',
    },
  });

  expect(oversell.status()).toBe(409);

  await page.goto('/inventory');
  const row = page.getByRole('row', { name: new RegExp(product.sku) });
  await expect(
    row.getByRole('cell', { name: '5 each', exact: true }).first(),
  ).toBeVisible();
});

// Out has no lots to list (ADR-093, 31a): said, with the way back.
test('says items that are out have no lots, with Group by Item', async ({
  page,
}) => {
  await page.goto('/inventory?out=1');
  await page.getByRole('button', { name: 'Lot', exact: true }).click();

  await expect(page).toHaveURL(/group=lot/);
  await expect(
    page.getByText('Items that are out have no lots.'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Group by Item' }).click();
  await expect(page).not.toHaveURL(/group=lot/);
  await expect(page.getByRole('button', { name: /^Out/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

/**
 * A customer and a supplier by their marks, and one that is neither: so
 * either group comes first with the other two folded behind it (ADR-026,
 * amended for #818, R7).
 */
async function threePartners(api: APIRequestContext) {
  await createPartner(api, { name: 'E2E Corner Pharmacy', isCustomer: true });
  await createPartner(api, { name: 'E2E Bottle Works', isSupplier: true });
  await createPartner(api, { name: 'E2E Quiet Co' });
}

test('Send a sample › Open Given to: the customers first, the rest folded, opened by a tap; Cancel', async ({
  page,
  freshOrg,
}) => {
  await threePartners(freshOrg.api);
  const product = await createProduct(freshOrg.api, {
    name: 'E2E Sample Tea',
  });
  const location = await createLocation(freshOrg.api);
  const received = await freshOrg.api.post('/v1/stock/movements', {
    data: {
      variantId: product.variantId,
      toLocationId: location.id,
      quantity: '10',
      reason: 'receipt',
    },
  });
  expect(received.ok(), await received.text()).toBeTruthy();
  await signInAs(page, freshOrg.api);

  await page.goto('/inventory');
  await page
    .getByRole('button', { name: 'Actions for E2E Sample Tea', exact: true })
    .click();
  await page
    .getByRole('menuitem', { name: 'Send sample…', exact: true })
    .click();
  const dialog = page.getByRole('dialog', { name: /Send a sample/ });

  await dialog.getByRole('combobox', { name: 'Given to' }).click();
  await expect(listed(page)).toHaveText([
    'E2E Corner Pharmacy',
    'Other partners (2)',
  ]);
  await expect(inGroup(page, 'Customers')).toHaveText(['E2E Corner Pharmacy']);

  // A tap opens the rest in place, by name; the list stays open.
  await folded(page, 2).click();
  await expect(inGroup(page, 'Other partners')).toHaveText([
    'E2E Bottle Works',
    'E2E Quiet Co',
  ]);
  await expect(page.getByRole('listbox')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
});

test('Receive stock, Not on an order › Choose Returned, then open From: the customers first; with any other reason, the suppliers first; Cancel', async ({
  page,
  freshOrg,
}) => {
  await threePartners(freshOrg.api);
  // Something to receive, and somewhere to put it, or Receive stock waits.
  await createProduct(freshOrg.api, { name: 'E2E Returned Tea' });
  await createLocation(freshOrg.api);
  await signInAs(page, freshOrg.api);

  await page.goto('/inventory');
  await page.getByRole('button', { name: 'Receive stock' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Receive stock' });
  const from = dialog.getByRole('combobox', { name: 'From' });

  // Goods that came back were sent by a customer.
  await dialog.getByLabel('Why is there no order?').click();
  await page.getByRole('option', { name: 'Returned', exact: true }).click();
  await from.click();
  await expect(listed(page)).toHaveText([
    'E2E Corner Pharmacy',
    'Other partners (2)',
  ]);
  await expect(inGroup(page, 'Customers')).toHaveText(['E2E Corner Pharmacy']);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);

  await dialog.getByLabel('Why is there no order?').click();
  await page
    .getByRole('option', { name: 'Opening stock', exact: true })
    .click();
  await from.click();
  await expect(listed(page)).toHaveText([
    'E2E Bottle Works',
    'Other partners (2)',
  ]);
  await expect(inGroup(page, 'Suppliers')).toHaveText(['E2E Bottle Works']);
  await page.keyboard.press('Escape');

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
});

// A quick filter is read to decide by, so 14 px, not MUI's small 13
// (#566), and a fingertip tall on touch (#170), on every list's FilterRow.
test.describe('on a touch tablet', () => {
  test.use({ viewport: { width: 820, height: 1180 }, hasTouch: true });

  test('a quick filter is 14 px and 44 px tall', async ({ page }) => {
    await page.goto('/inventory');
    const filter = page.getByRole('button', { name: /^Expiring soon/ });
    await expect(filter).toBeVisible();

    expect((await filter.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    expect(await filter.evaluate((el) => getComputedStyle(el).fontSize)).toBe(
      '14px',
    );
  });
});

// Three tabs are wider than a narrow screen in French, so the last is cut
// at the row's edge until the row is scrolled (#955): reached by the row's
// arrow, and by the keyboard.
test.describe('on a narrow phone, in French', () => {
  test.use({ viewport: { width: 320, height: 640 }, hasTouch: true });

  test('Inventory, the tab Count sheets, past the row’s edge: the row’s arrow brings it whole into view and a tap opens it; the arrow keys reach it and Enter opens it', async ({
    page,
    freshOrg,
  }) => {
    const { api } = freshOrg;
    const french = await api.patch('/v1/account/profile', {
      data: { locale: 'fr-CA' },
    });
    expect(french.ok(), await french.text()).toBeTruthy();
    await signInAs(page, api);

    const row = page.getByRole('tablist', {
      name: saidOn('fr-CA', 'layout.nav.inventory'),
    });
    const tab = (id: string) =>
      row.getByRole('tab', { name: saidOn('fr-CA', id), exact: true });
    const stock = tab('inventory.tab.stock');
    const countSheets = tab('inventory.tab.countSheets');
    // The row's own arrow to its end: no role, since the keyboard and a
    // screen reader go by the tabs themselves.
    const onward = page
      .getByRole('main')
      .locator('.MuiTabScrollButton-root')
      .last();

    // In view from edge to edge, but for a part of a pixel.
    const WHOLE = { ratio: 0.99 };

    await page.goto('/inventory');
    await expect(stock).toHaveAttribute('aria-selected', 'true');
    await expect(countSheets).not.toBeInViewport(WHOLE);

    // Each tap moves the row on by a tab or so, sliding, so it takes a few.
    await expect(async () => {
      await onward.tap({ timeout: 1_000 });
      await expect(countSheets).toBeInViewport({ ...WHOLE, timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await countSheets.tap();
    await expect(page).toHaveURL(/\/inventory\/count-sheets$/);
    await expect(countSheets).toHaveAttribute('aria-selected', 'true');

    await page.goto('/inventory');
    await expect(stock).toHaveAttribute('aria-selected', 'true');
    await expect(countSheets).not.toBeInViewport(WHOLE);
    await stock.focus();
    await page.keyboard.press('ArrowRight');
    await expect(tab('inventory.tab.reorder')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await expect(countSheets).toBeFocused();
    await expect(countSheets).toBeInViewport(WHOLE);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/inventory\/count-sheets$/);
    await expect(countSheets).toHaveAttribute('aria-selected', 'true');
  });
});
