import type { APIRequestContext, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { signInAs } from './support/api';
import { demoSale } from './support/demo-sale';

/**
 * The Ship dialog as ADR-097 draws it, rows 2 to 5 of its interaction
 * table, each a test: Ship opens with Ship from chosen and what can ship
 * filled; changing Ship from reads again; Choose lots and its way back;
 * Ship lands on the Shipments tab, focus on the new shipment, on the demo
 * sale of 500 (demoSale).
 */

/** The sale's page, and its Ship dialog opened. */
async function openShip(page: Page, api: APIRequestContext) {
  const { orderId } = await demoSale(api);
  await signInAs(page, api);
  // From Orders, so the browser's Back has a page to go to.
  await page.goto('/orders');
  await page.goto(`/orders/${orderId}`);
  await page.getByRole('button', { name: 'Ship', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Ship E2E-FOCUS')).toBeVisible();
  return dialog;
}

test('Ship opens with Ship from chosen, what can ship filled and why the rest cannot, and Escape gives focus back to Ship', async ({
  page,
  freshOrg,
}) => {
  const ship = await openShip(page, freshOrg.api);

  // The place that ships the most, chosen already, and focus on it.
  const from = ship.getByRole('combobox', { name: /Ship from/ });
  await expect(from).toHaveText('Main warehouse · whole site');
  await expect(from).toBeFocused();
  await expect(ship.getByLabel('Ship E2E-FOCUS')).toHaveValue('338.0000');
  await expect(ship.getByLabel('Ship E2E-BOX-S')).toHaveValue('6.0000');
  await expect(ship.getByRole('alert')).toHaveText(
    '338 of Focus 60ct can ship now. 162 are held for other orders. 38 of lot F-2410 here have expired. The rest stays on the order for a later shipment.',
  );
  // Each lot from its own shelf, the expired one never: named in the
  // amber line alone.
  const lots = ship.getByText(/^F-2609 \(expires /);
  await expect(lots).toHaveText(
    /^F-2609 \(expires [^)]+\): 200 from Shelf 1-A · F-2611 \(expires [^)]+\): 138 from Shelf 1-B$/,
  );

  // Only the places that hold the goods; Aisle 1 ships what its site does.
  await from.click();
  await expect(page.getByRole('option')).toHaveText([
    /^Main warehouse · whole site · ships the most.*338 of 500/,
    /^Main warehouse › Aisle 1 › Shelf 1-B.*300 of 500/,
    /^Main warehouse › Aisle 1 › Shelf 1-A.*200 of 500/,
  ]);
  await page.keyboard.press('Escape');

  await page.keyboard.press('Escape');
  await expect(ship).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Ship', exact: true }),
  ).toBeFocused();
});

test('changing Ship from reads again, fills what that place can ship, and says what changed', async ({
  page,
  freshOrg,
}) => {
  const ship = await openShip(page, freshOrg.api);

  await ship.getByRole('combobox', { name: /Ship from/ }).click();
  await page.getByRole('option', { name: /Shelf 1-A/ }).click();

  await expect(ship.getByLabel('Ship E2E-FOCUS')).toHaveValue('200.0000');
  await expect(ship.getByLabel('Ship E2E-BOX-S')).toHaveValue('0.0000');
  await expect(ship.getByRole('status')).toHaveText(
    'Read again for Shelf 1-A: each quantity is now what can ship from there.',
  );
  // Each line its own: the box's says Shelf 1-A holds none of it.
  await expect(
    ship.getByRole('alert').filter({ hasText: 'of the 338' }),
  ).toHaveText(
    'Shelf 1-A can ship 200 of the 338. Choose Main warehouse to take the rest from Shelf 1-B. 38 of lot F-2410 here have expired.',
  );
  // An exact shelf: its lots, read again, with no shelf beside them.
  await expect(ship).toContainText(/F-2609 \(expires [^)]+\): 200(?! from)/);
});

test('Choose lots opens the line’s lots, an expired lot taking no quantity, and Cancel or Use these lots goes back to Choose lots', async ({
  page,
  freshOrg,
}) => {
  const ship = await openShip(page, freshOrg.api);
  const choose = ship.getByRole('button', { name: 'Choose lots' });

  await choose.click();
  // Focus on the table's first quantity; the expired lot is listed, with
  // no field, and the line under the table says what to do.
  await expect(ship.getByLabel('Ship from lot F-2609')).toBeFocused();
  await expect(ship.getByRole('row', { name: /F-2410/ })).toContainText(
    /Expired \d+ days ago/,
  );
  await expect(ship.getByLabel('Ship from lot F-2410')).toHaveCount(0);
  await expect(ship).toContainText(
    'F-2410 has expired, so it cannot ship or go into a run. Write it off on Inventory with Correct the count, or send it back to its supplier.',
  );
  // Its way back to the supplier, the lot's page (ADR-098, R9).
  await expect(
    ship.getByRole('link', { name: 'send it back to its supplier' }),
  ).toHaveAttribute('href', /^\/lots\/[\w-]+$/);

  await ship.getByRole('button', { name: 'Cancel' }).first().click();
  await expect(choose).toBeFocused();

  await choose.click();
  await ship.getByLabel('Ship from lot F-2609').fill('100');
  await ship.getByLabel('Ship from lot F-2611').fill('238');
  await ship.getByRole('button', { name: 'Use these lots' }).click();
  await expect(choose).toBeFocused();
  await expect(ship).toContainText(
    /F-2609 \(expires [^)]+\): 100 from Shelf 1-A/,
  );
  await expect(ship).toContainText(
    /F-2611 \(expires [^)]+\): 238 from Shelf 1-B/,
  );
});

// Review 2: on a phone the table is wider than the dialog and scrolls;
// the Lot column stays in view, so two rows never look alike while a
// quantity is typed. Release's lot table is the same component.
test('Choose lots on a phone keeps the Lot column in view as the table scrolls', async ({
  page,
  freshOrg,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const ship = await openShip(page, freshOrg.api);
  await ship.getByRole('button', { name: 'Choose lots' }).click();
  await expect(ship.getByLabel('Ship from lot F-2609')).toBeFocused();

  const frame = ship.getByRole('table').locator('xpath=..');
  const scrolled = await frame.evaluate((box) => {
    box.scrollLeft = box.scrollWidth;
    return box.scrollLeft;
  });
  expect(scrolled).toBeGreaterThan(0);

  const lot = ship.getByRole('cell', { name: 'F-2609', exact: true });
  const [cell, box] = await Promise.all([
    lot.boundingBox(),
    frame.boundingBox(),
  ]);
  expect(Math.round(cell?.x ?? -1)).toBe(Math.round(box?.x ?? 0));
  await expect(ship.getByLabel('Ship from lot F-2609')).toBeInViewport();
});

test('Ship lands on the Shipments tab, focus on the new shipment, saying how many lines left from how many shelves', async ({
  page,
  freshOrg,
}) => {
  const ship = await openShip(page, freshOrg.api);
  const send = ship.getByRole('button', { name: 'Ship', exact: true });
  await expect(send).toBeEnabled();
  await send.click();
  await expect(ship).toBeHidden();

  await expect(page.getByRole('status')).toContainText(
    // Its two order lines, three lots from two shelves.
    'Shipped. 2 lines from 2 shelves.',
  );
  await expect(page.getByRole('tab', { name: /Shipments/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const shipments = page.getByRole('tabpanel');
  await expect(shipments.getByRole('heading', { level: 3 })).toBeFocused();
  // Each lot with the shelf it left (S6).
  await expect(shipments.getByRole('row', { name: /F-2609/ })).toContainText(
    'Shelf 1-A',
  );
  await expect(shipments.getByRole('row', { name: /F-2611/ })).toContainText(
    'Shelf 1-B',
  );

  await page.goBack();
  await expect(page).toHaveURL(/\/orders(\?.*)?$/);
});
