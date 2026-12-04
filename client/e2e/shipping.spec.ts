import type { APIRequestContext } from '@playwright/test';

import { expect, test } from './fixtures';
import { created, daysFromNow, signInAs } from './support/api';

/**
 * Shipping a sales order through the browser (ADR-041): one dialog for the
 * whole order, a line left behind for a later shipment, lots taken earliest
 * expiry first and shown before anything moves, then the rest shipped and
 * the order closed.
 *
 * Seeded through the API, acted on through the UI. What only a browser can
 * check is that the dialog asks for the preview and renders it, sends only
 * the lines with something to ship, and that the page reads the one stored
 * status as "Shipped" on a sale.
 */

async function seedSale(api: APIRequestContext) {
  const { partner } = await created<{ partner: { id: string } }>(
    await api.post('/v1/partners', {
      data: { name: 'E2E Pharmacy', code: 'E2E-PH' },
    }),
  );

  const { location: shelf } = await created<{ location: { id: string } }>(
    await api.post('/v1/locations', {
      data: { type: 'site', name: 'E2E Shelf' },
    }),
  );

  const variantOf = async (sku: string, tracksLots: boolean) =>
    (
      await created<{ product: { variants: { id: string }[] } }>(
        await api.post('/v1/products', {
          data: { type: 'good', name: sku, variant: { sku, tracksLots } },
        }),
      )
    ).product.variants[0].id;

  const focus = await variantOf('E2E-SHIP-FOCUS', true);
  const scoop = await variantOf('E2E-SHIP-SCOOP', false);

  // Two lots with different expiries, so the preview has a choice to make.
  for (const [code, days] of [
    ['LATE-SHIP', 400],
    ['EARLY-SHIP', 100],
  ] as const) {
    await created(
      await api.post('/v1/stock/movements', {
        data: {
          variantId: focus,
          toLocationId: shelf.id,
          quantity: '20',
          reason: 'receipt',
          lot: { code, expiresAt: daysFromNow(days) },
        },
      }),
    );
  }

  await created(
    await api.post('/v1/stock/movements', {
      data: {
        variantId: scoop,
        toLocationId: shelf.id,
        quantity: '50',
        reason: 'receipt',
      },
    }),
  );

  const { order } = await created<{ order: { id: string } }>(
    await api.post('/v1/orders', {
      data: {
        partnerId: partner.id,
        direction: 'sale',
        reference: 'E2E-SO-1',
        lines: [
          {
            variantId: focus,
            quantityOrdered: '25',
            unitPrice: '10',
            currency: 'CAD',
          },
          {
            variantId: scoop,
            quantityOrdered: '10',
            unitPrice: '10',
            currency: 'CAD',
          },
        ],
      },
    }),
  );

  const confirmed = await api.patch(`/v1/orders/${order.id}`, {
    data: { status: 'confirmed' },
  });
  expect(confirmed.ok(), await confirmed.text()).toBeTruthy();

  return { orderId: order.id };
}

test('ships a sale in two parts, by lot, and closes the order', async ({
  page,
  freshOrg,
}) => {
  const { orderId } = await seedSale(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${orderId}`);

  // --- First shipment: the supplement only ----------------------------------
  await page.getByRole('button', { name: 'Ship', exact: true }).click();

  const ship = page.getByRole('dialog');

  // Every outstanding line is offered, prefilled with what is outstanding.
  await expect(ship.getByLabel('Ship E2E-SHIP-FOCUS')).toHaveValue('25.0000');

  // The one place that holds it, chosen already (ADR-097, R5).
  await expect(ship.getByRole('combobox', { name: /Ship from/ })).toHaveText(
    'E2E Shelf',
  );

  // Zero leaves a line for later: partial is the normal case.
  await ship.getByLabel('Ship E2E-SHIP-SCOOP').fill('0');

  /**
   * 25 needed, 20 in each lot: all of the one expiring sooner, then 5 of the
   * later one, as the page writes quantities (#160). Seeing it here means
   * the dialog asked for the preview and rendered what came back.
   */
  await expect(ship).toContainText(/EARLY-SHIP \(expires [^)]+\): 20 · /);
  await expect(ship).toContainText(/LATE-SHIP \(expires [^)]+\): 5(?![\d.])/);

  await ship.getByRole('button', { name: 'Ship', exact: true }).click();
  await expect(ship).toBeHidden();
  await expect(page.getByRole('status')).toContainText('Shipped');

  // A short toast keeps one row, its tick, words and close side by side,
  // not each part on a line of its own in a box as narrow as "Shipped"
  // (#242).
  const toast = page.getByRole('status');
  const [tick, words, close] = await Promise.all([
    toast.locator('.MuiAlert-icon').boundingBox(),
    toast.locator('.MuiAlert-message').boundingBox(),
    toast.getByRole('button', { name: 'Close' }).boundingBox(),
  ]);
  expect(words!.y).toBeLessThan(tick!.y + tick!.height);
  expect(close!.y).toBeLessThan(words!.y + words!.height);

  // The shipment is listed with its lots, on the Shipments tab, where Ship
  // lands (ADR-055; ADR-097): the packing-slip view.
  await expect(page.getByRole('tab', { name: /Shipments/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const shipments = page.getByRole('tabpanel');
  await expect(shipments).toContainText('EARLY-SHIP');
  await expect(shipments).toContainText('LATE-SHIP');

  // --- Second shipment: what was left behind --------------------------------
  // Ship is with the items it ships.
  await page.getByRole('tab', { name: /Items/ }).click();
  await page.getByRole('button', { name: 'Ship', exact: true }).click();

  const rest = page.getByRole('dialog');
  await expect(rest.getByLabel('Ship E2E-SHIP-SCOOP')).toHaveValue('10.0000');
  await rest.getByRole('button', { name: 'Ship', exact: true }).click();
  await expect(rest).toBeHidden();

  // --- Done: closed, and the stored status reads as Shipped on a sale -----
  // "Close order", not "Mark shipped": shipping is the button above (#24).
  await page.getByRole('button', { name: 'Close order' }).click();

  // Nothing was outstanding, so no close-short confirmation stands between,
  // and a fulfilled order is terminal: neither button that ran remains.
  await expect(page.getByRole('button', { name: 'Close order' })).toBeHidden();
  await expect(
    page.getByRole('button', { name: 'Ship', exact: true }),
  ).toBeHidden();
});

/**
 * Edit shipment details (ADR-097, S15a): Ship takes the carrier and the
 * tracking number as optional and says they can come later; the Shipments
 * tab takes them afterwards, focus back on the button that opened the
 * dialog, and the shipment's heading reads them.
 */
test('ships with neither carrier nor tracking, adds both afterwards, and reads them on the Shipments tab', async ({
  page,
  freshOrg,
}) => {
  const { orderId } = await seedSale(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${orderId}`);

  await page.getByRole('button', { name: 'Ship', exact: true }).click();
  const ship = page.getByRole('dialog');
  await expect(ship.getByLabel('Ship E2E-SHIP-SCOOP')).toHaveValue('10.0000');
  await expect(ship).toContainText(
    'No carrier or tracking yet? You can add them after shipping.',
  );
  await ship.getByLabel('Ship E2E-SHIP-FOCUS').fill('0');
  await ship.getByRole('button', { name: 'Ship', exact: true }).click();
  await expect(ship).toBeHidden();

  const shipments = page.getByRole('tabpanel');
  const heading = shipments.getByRole('heading', { level: 3 });
  await expect(heading).toHaveCount(1);
  await expect(heading).not.toContainText('Canada Post');

  const edit = shipments.getByRole('button', { name: 'Edit shipment details' });
  await edit.click();
  const details = page.getByRole('dialog', { name: 'Edit shipment details' });
  await details.getByLabel('Carrier').fill('Canada Post');
  await details.getByLabel('Tracking number').fill('7023 4455 01');
  await details.getByRole('button', { name: 'Save' }).click();

  await expect(details).toBeHidden();
  await expect(page.getByRole('status')).toContainText(
    'Shipment details saved',
  );
  await expect(edit).toBeFocused();
  await expect(heading).toContainText('Canada Post · 7023 4455 01');

  // The order read again, as a reload does: the shipment keeps them.
  await page.reload();
  await page.getByRole('tab', { name: /Shipments/ }).click();
  await expect(
    page.getByRole('tabpanel').getByRole('heading', { level: 3 }),
  ).toContainText('Canada Post · 7023 4455 01');
});
