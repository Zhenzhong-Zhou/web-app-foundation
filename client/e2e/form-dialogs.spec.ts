import type { Locator, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { createPartner, createProduct, signInAs } from './support/api';
import { orderOf } from './support/stock';

/**
 * A form dialog (ADR-090, amended December 2026, R5), by the theme's one
 * rule, with no dialog edited by hand: its form a column, so its body
 * scrolls and its buttons stay at its foot at every height (#564); below
 * 600 px the whole screen, by CSS, with a Close at its top (D2a, #567); a
 * dialog with no form, a confirmation, still a card. Rows 6 and 7 of the
 * amendment's interaction table, and Receive at the Duo's open size, where
 * #828 met its buttons below the fold. Row 8, the keyboard, no browser
 * opens: it is MC-1577's, by hand.
 *
 * Each test makes its own organization and the records it opens; the
 * dialogs are opened, never saved.
 */

/** Items' own Add item, the header's, which an empty list also offers. */
const addItem = (page: Page) =>
  page.getByRole('button', { name: 'Add item', exact: true }).first();

/** Whether an element scrolls inside itself: more than it shows. */
const scrolls = (element: Locator) =>
  element.evaluate((node) => node.scrollHeight > node.clientHeight);

test('Add item at 1366 × 768: its button in view without scrolling, its body scrolling beneath', async ({
  page,
  freshOrg,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await signInAs(page, freshOrg.api);
  await page.goto('/items');
  await addItem(page).click();

  const dialog = page.getByRole('dialog', { name: 'Add an item' });
  await expect(
    dialog.getByRole('button', { name: 'Add item', exact: true }),
  ).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeInViewport({
    ratio: 1,
  });
  // The body scrolls, not the dialog with its buttons in it.
  expect(await scrolls(dialog.locator('.MuiDialogContent-root'))).toBe(true);
  expect(await scrolls(dialog)).toBe(false);
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 466, height: 678 },
]) {
  test(`Add item at ${viewport.width} × ${viewport.height}: the whole screen, a Close at its top that closes it, focus back on Add item`, async ({
    page,
    freshOrg,
  }) => {
    await page.setViewportSize(viewport);
    await signInAs(page, freshOrg.api);
    await page.goto('/items');
    const opener = addItem(page);
    await opener.click();

    const dialog = page.getByRole('dialog', { name: 'Add an item' });
    await expect(dialog).toBeVisible();
    // Settled: the paper fades in, its size already its own.
    const box = await dialog.boundingBox();
    expect(box).toEqual({ x: 0, y: 0, ...viewport });

    // Before the title, on its line, a fingertip each way.
    const close = dialog.getByRole('button', { name: 'Close' });
    const closeBox = await close.boundingBox();
    const title = dialog.getByRole('heading', { name: 'Add an item' });
    const titleBox = await title.boundingBox();
    const words = await title.evaluate((node) =>
      parseFloat(getComputedStyle(node).paddingLeft),
    );
    expect(closeBox!.width).toBe(44);
    expect(closeBox!.height).toBe(44);
    expect(closeBox!.y).toBeGreaterThanOrEqual(titleBox!.y);
    expect(closeBox!.y + closeBox!.height).toBeLessThanOrEqual(
      titleBox!.y + titleBox!.height,
    );
    expect(closeBox!.x + closeBox!.width).toBeLessThanOrEqual(
      titleBox!.x + words,
    );
    // Its buttons at its foot, in view.
    await expect(
      dialog.getByRole('button', { name: 'Add item', exact: true }),
    ).toBeInViewport({ ratio: 1 });

    await close.click();
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  });
}

test('a purchase line’s Receive at 890 × 626: Cancel and Receive in view, its body scrolling', async ({
  page,
  freshOrg,
}) => {
  const product = await createProduct(freshOrg.api, { tracksLots: true });
  const supplier = await createPartner(freshOrg.api, { isSupplier: true });
  const purchase = await orderOf(
    freshOrg.api,
    supplier,
    'purchase',
    product,
    '50',
  );
  await page.setViewportSize({ width: 890, height: 626 });
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${purchase.id}`);
  await page
    .getByRole('button', { name: `Receive ${product.sku}`, exact: true })
    .click();

  const dialog = page.getByRole('dialog', { name: `Receive ${product.sku}` });
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeInViewport({
    ratio: 1,
  });
  await expect(
    dialog.getByRole('button', { name: 'Receive', exact: true }),
  ).toBeInViewport({ ratio: 1 });
  expect(await scrolls(dialog.locator('.MuiDialogContent-root'))).toBe(true);
});

test('a confirmation at 390 × 844: still a card, with no Close at its top', async ({
  page,
  freshOrg,
}) => {
  const product = await createProduct(freshOrg.api);
  const supplier = await createPartner(freshOrg.api, { isSupplier: true });
  const purchase = await orderOf(
    freshOrg.api,
    supplier,
    'purchase',
    product,
    '5',
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${purchase.id}`);
  await page.getByRole('button', { name: 'Cancel order' }).click();

  const dialog = page.getByRole('dialog', {
    name: `Cancel ${purchase.number}?`,
  });
  await expect(
    dialog.getByRole('button', { name: 'Keep the order' }),
  ).toBeVisible();
  const box = await dialog.boundingBox();
  expect(box!.x).toBeGreaterThan(0);
  expect(box!.width).toBeLessThan(390);
  expect(box!.height).toBeLessThan(844);
  await expect(dialog.getByRole('button', { name: 'Close' })).toHaveCount(0);
});
