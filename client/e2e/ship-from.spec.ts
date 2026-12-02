import type { APIRequestContext, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import {
  created,
  createLocation,
  createPartner,
  createProduct,
  daysFromNow,
  signInAs,
} from './support/api';
import { orderOf, receive } from './support/stock';

/**
 * The Ship dialog as ADR-097 draws it, rows 2 to 5 of its interaction
 * table, each a test: Ship opens with Ship from chosen and what can ship
 * filled; changing Ship from reads again; Choose lots and its way back;
 * Ship lands on the Shipments tab, focus on the new shipment.
 *
 * The demo sale of 500 (SO-DEMO-2 on the boards), set up through the API
 * in an organization of the test's own: Main warehouse › Aisle 1 › Shelf
 * 1-A and Shelf 1-B; Focus 60ct's F-2609, 200 on 1-A beside F-2410's 38,
 * expired, and F-2611, 300 on 1-B; 6 boxes on 1-B; a sale of 162
 * confirmed first, then this one, of 500 and 6. So 338 can ship, 162 is
 * held for the first sale and 38 have expired.
 */
async function demoSale(api: APIRequestContext) {
  const site = await createLocation(api, { name: 'Main warehouse' });
  const aisle = await createLocation(api, {
    name: 'Aisle 1',
    type: 'zone',
    parentId: site.id,
  });
  const [shelfA, shelfB] = [
    await createLocation(api, {
      name: 'Shelf 1-A',
      type: 'shelf',
      parentId: aisle.id,
    }),
    await createLocation(api, {
      name: 'Shelf 1-B',
      type: 'shelf',
      parentId: aisle.id,
    }),
  ];
  const focus = await createProduct(api, {
    name: 'Focus 60ct',
    sku: 'E2E-FOCUS',
    tracksLots: true,
  });
  const box = await createProduct(api, {
    name: 'Shipping box, small',
    sku: 'E2E-BOX-S',
  });

  await receive(api, focus, shelfA, '200', {
    code: 'F-2609',
    expiresAt: daysFromNow(300),
  });
  await receive(api, focus, shelfA, '38', {
    code: 'F-2410',
    expiresAt: daysFromNow(-35),
  });
  await receive(api, focus, shelfB, '300', {
    code: 'F-2611',
    expiresAt: daysFromNow(360),
  });
  await receive(api, box, shelfB, '6');

  await orderOf(
    api,
    await createPartner(api, { name: 'Northside Pharmacy' }),
    'sale',
    focus,
    '162',
  );
  const harbour = await createPartner(api, { name: 'Harbour Health' });
  const { order } = await created<{ order: { id: string } }>(
    await api.post('/v1/orders', {
      data: {
        partnerId: harbour.id,
        direction: 'sale',
        lines: [focus, box].map((item, index) => ({
          variantId: item.variantId,
          quantityOrdered: index === 0 ? '500' : '6',
          unitPrice: '10',
          currency: 'CAD',
        })),
      },
    }),
  );
  const confirmed = await api.patch(`/v1/orders/${order.id}`, {
    data: { status: 'confirmed' },
  });
  expect(confirmed.ok(), await confirmed.text()).toBeTruthy();

  return { orderId: order.id };
}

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
    '338 of Focus 60ct can ship now. 162 is held for other orders. 38 here have expired. The rest stays on the order for a later shipment.',
  );
  // Each lot from its own shelf, the expired one never.
  await expect(ship).toContainText(
    /F-2609 \(expires [^)]+\): 200 from Shelf 1-A/,
  );
  await expect(ship).toContainText(
    /F-2611 \(expires [^)]+\): 138 from Shelf 1-B/,
  );
  await expect(ship).not.toContainText('F-2410');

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
    'Shelf 1-A holds 200 of the 338. Choose Main warehouse to take the rest from Shelf 1-B. 38 here have expired.',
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
    'Shipped. 3 lines from 2 shelves.',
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
