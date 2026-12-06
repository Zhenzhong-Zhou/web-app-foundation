import type { APIRequestContext } from '@playwright/test';

import { expect, test } from './fixtures';
import { created, signInAs } from './support/api';

/**
 * Return authorizations through the browser (ADR-047): raised from the
 * sale, read on their own page, closed; a replacement raised as a sale at
 * zero; a return that arrived first linked afterwards.
 *
 * Seeded through the API up to a shipped sale: shipping has its own
 * journey. freshOrg, because numbers are asserted from RMA-000001.
 */

/** A confirmed sale that shipped 6 capsules, untracked, from one shelf. */
async function seedShipped(api: APIRequestContext) {
  const { partner } = await created<{ partner: { id: string } }>(
    await api.post('/v1/partners', {
      data: { name: 'Northside Pharmacy', code: 'NORTH' },
    }),
  );

  const { product } = await created<{
    product: { variants: { id: string }[] };
  }>(
    await api.post('/v1/products', {
      data: { type: 'good', name: 'Focus', variant: { sku: 'FOCUS-60CT' } },
    }),
  );
  const variantId = product.variants[0].id;

  const { location } = await created<{ location: { id: string } }>(
    await api.post('/v1/locations', { data: { type: 'site', name: 'Shelf' } }),
  );

  await created(
    await api.post('/v1/stock/movements', {
      data: {
        variantId,
        toLocationId: location.id,
        quantity: '100',
        reason: 'receipt',
      },
    }),
  );

  const { order } = await created<{
    order: { id: string; lines: { id: string }[] };
  }>(
    await api.post('/v1/orders', {
      data: {
        partnerId: partner.id,
        direction: 'sale',
        lines: [
          {
            variantId,
            quantityOrdered: '10',
            unitPrice: '12.50',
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

  await created(
    await api.post(`/v1/orders/${order.id}/shipments`, {
      data: {
        fromLocationId: location.id,
        lines: [{ lineId: order.lines[0].id, quantity: '6' }],
      },
    }),
  );

  return { orderId: order.id, lineId: order.lines[0].id, shelf: location.id };
}

async function seedRma(
  api: APIRequestContext,
  seeded: Awaited<ReturnType<typeof seedShipped>>,
  resolution: 'credit' | 'replace',
) {
  const { returnAuthorization } = await created<{
    returnAuthorization: { id: string };
  }>(
    await api.post('/v1/return-authorizations', {
      data: {
        orderId: seeded.orderId,
        reason: 'Cracked in transit',
        lines: [{ lineId: seeded.lineId, quantity: '2', resolution }],
      },
    }),
  );
  return returnAuthorization.id;
}

test('authorizes a return from the sale, and closes it', async ({
  page,
  freshOrg,
}) => {
  const { orderId } = await seedShipped(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${orderId}`);

  await page.getByRole('button', { name: 'Authorize a return' }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Why is it coming back').fill('Cracked in transit');
  await dialog.getByLabel('Authorize FOCUS-60CT').fill('2');
  await dialog.getByRole('button', { name: 'Authorize' }).click();

  // Opens the new RMA: authorized, nothing back yet.
  await expect(page.getByRole('heading', { name: 'RMA-000001' })).toBeVisible();
  const row = page.getByRole('row', { name: /FOCUS-60CT/ });
  await expect(row).toContainText('Credit');
  // Authorized, read without padding zeros (ADR-055).
  await expect(row.getByRole('cell').nth(2)).toHaveText('2');

  await page.getByRole('button', { name: 'Close RMA' }).click();
  await page.getByRole('button', { name: 'Close it' }).click();

  // Closed, so nothing more is offered under it.
  await expect(page.getByRole('button', { name: 'Close RMA' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Link a return' })).toHaveCount(
    0,
  );
});

test('raises a replacement as a sale at zero', async ({ page, freshOrg }) => {
  const seeded = await seedShipped(freshOrg.api);
  const rmaId = await seedRma(freshOrg.api, seeded, 'replace');

  await signInAs(page, freshOrg.api);
  await page.goto(`/return-authorizations/${rmaId}`);

  await page.getByRole('button', { name: 'Raise replacement' }).click();

  // Straight to the new order, which says what it replaces.
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]+$/);
  await expect(page.getByText('Replacement for RMA-000001')).toBeVisible();
});

test('links a return that arrived before the RMA', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedShipped(freshOrg.api);

  // The box came first, unannounced.
  await created(
    await freshOrg.api.post(`/v1/orders/${seeded.orderId}/returns`, {
      data: {
        toLocationId: seeded.shelf,
        lines: [{ lineId: seeded.lineId, quantity: '2' }],
      },
    }),
  );

  const rmaId = await seedRma(freshOrg.api, seeded, 'credit');

  await signInAs(page, freshOrg.api);
  await page.goto(`/return-authorizations/${rmaId}`);

  await page.getByRole('button', { name: 'Link a return' }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Return' }).click();
  await page.getByRole('option', { name: /FOCUS-60CT/ }).click();
  await dialog.getByRole('button', { name: 'Link' }).click();
  await expect(dialog).toBeHidden();

  // Now counted as received against this RMA.
  const row = page.getByRole('row', { name: /FOCUS-60CT/ });
  await expect(row.getByRole('cell').nth(3)).toHaveText('2');
});

test('receives a return against an RMA from the order', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedShipped(freshOrg.api);
  const rmaId = await seedRma(freshOrg.api, seeded, 'credit');

  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${seeded.orderId}`);

  await page.getByRole('button', { name: 'Take a return' }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Put it in').click();
  await page.getByRole('option', { name: /Shelf/ }).click();

  // Its one open RMA chosen by itself (#671's 1), saying what it allows
  // for each item.
  await expect(
    dialog.getByRole('combobox', { name: /Return authorization/ }),
  ).toHaveText('RMA-000001 · 2 still expected');
  await expect(dialog).toContainText(
    'RMA-000001 authorizes 2, 0 back against it so far',
  );

  await dialog.getByLabel('Return FOCUS-60CT').fill('2');
  await dialog.getByRole('button', { name: 'Receive return' }).click();
  await expect(dialog).toBeHidden();

  // The last box (#671's 7): the message says so, and leads to the RMA.
  await expect(
    page.getByText('Return recorded. Everything on RMA-000001 is back.'),
  ).toBeVisible();

  // The order's returns say which RMA the box counted against, the RMA
  // in its own group above, one count for both (#671's 4).
  await page.getByRole('tab', { name: /Returns/ }).click();
  await expect(page.getByRole('tab', { name: /Returns.*2/ })).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Against RMA-000001' }),
  ).toBeVisible();
  await expect(
    page.getByText('2 expected, 2 back, 0 still to come'),
  ).toBeVisible();

  // … and the RMA counts it as received, reached from the message.
  await page.getByRole('button', { name: 'Open RMA-000001' }).click();
  await expect(page).toHaveURL(new RegExp(`/return-authorizations/${rmaId}$`));
  const row = page.getByRole('row', { name: /FOCUS-60CT/ });
  await expect(row.getByRole('cell').nth(3)).toHaveText('2');
});

/**
 * The ADR-098 table's row 15 (#671's 1): a sale's Returns tab offers Take a
 * return, which opens with the order's one open authorization chosen;
 * Cancel lands back on the tab, on the button that opened it.
 */
test('row 15: Take a return from a sale’s Returns tab opens with its one open authorization chosen; Cancel, the tab', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedShipped(freshOrg.api);
  await seedRma(freshOrg.api, seeded, 'credit');

  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${seeded.orderId}?tab=returns`);

  // Authorized, the RMA with its goods, though nothing came back yet.
  await expect(page.getByRole('heading', { name: 'Authorized' })).toBeVisible();
  await expect(
    page.getByText('2 expected, 0 back, 2 still to come'),
  ).toBeVisible();

  const panel = page.getByRole('tabpanel');
  const take = panel.getByRole('button', { name: 'Take a return' });
  await take.click();

  const dialog = page.getByRole('dialog', { name: 'Take a return' });
  await expect(
    dialog.getByText(
      'The goods are here. This records them coming back, at the place you put them in.',
    ),
  ).toBeVisible();
  await expect(
    dialog.getByRole('combobox', { name: /Return authorization/ }),
  ).toHaveText('RMA-000001 · 2 still expected');

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/tab=returns/);
  await expect(take).toBeFocused();
});

/**
 * The ADR-098 table's row 16 (#671's 5): an authorization's page offers
 * Take a return…, the order's dialog with this authorization chosen,
 * among two open; Cancel lands back on the page, on the button.
 */
test('row 16: Take a return… on an authorization’s page opens the order’s dialog with it chosen; Cancel, its page', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedShipped(freshOrg.api);
  await seedRma(freshOrg.api, seeded, 'credit');
  const second = await seedRma(freshOrg.api, seeded, 'credit');

  await signInAs(page, freshOrg.api);
  await page.goto(`/return-authorizations/${second}`);

  await expect(
    page.getByText('2 expected, 0 back, 2 still to come'),
  ).toBeVisible();
  // The sentence that sent the person to the order gives way to the button.
  await expect(
    page.getByText(/Goods come back through Take a return/),
  ).toHaveCount(0);

  const take = page.getByRole('button', { name: 'Take a return…' });
  await take.click();

  const dialog = page.getByRole('dialog', { name: 'Take a return' });
  await expect(
    dialog.getByRole('combobox', { name: /Return authorization/ }),
  ).toHaveText('RMA-000002 · 2 still expected');

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/return-authorizations/${second}$`));
  await expect(take).toBeFocused();
});
