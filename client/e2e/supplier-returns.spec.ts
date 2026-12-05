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

/**
 * Raising a return to a supplier through the browser (ADR-098, R1, R2):
 * rows 1 to 4 of the ADR's interaction table. Seeded through the API up to
 * a confirmed purchase received in part: receiving has its own journey.
 * freshOrg, because numbers are asserted from SR-000001.
 */

/**
 * A purchase of vitamin C, tracked by lot, received as two lots, and of
 * bottle caps, not tracked, received whole; and a lot of the vitamin
 * received by hand from the same supplier, on no purchase.
 */
async function seedReceived(api: APIRequestContext) {
  const partner = await createPartner(api, { name: 'Pacific Extracts' });
  const vitamin = await createProduct(api, {
    name: 'E2E Vitamin C',
    sku: 'E2E-VITC',
    tracksLots: true,
  });
  const caps = await createProduct(api, {
    name: 'E2E Bottle caps',
    sku: 'E2E-CAP',
  });
  const shelf = await createLocation(api, { name: 'Main' });

  const { order } = await created<{
    order: {
      id: string;
      number: string;
      lines: { id: string; variantId: string }[];
    };
  }>(
    await api.post('/v1/orders', {
      data: {
        partnerId: partner.id,
        direction: 'purchase',
        lines: [
          {
            variantId: vitamin.variantId,
            quantityOrdered: '100',
            unitPrice: '4.20',
            currency: 'CAD',
          },
          {
            variantId: caps.variantId,
            quantityOrdered: '50',
            unitPrice: '1.00',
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

  const lineOf = (variantId: string) =>
    order.lines.find((line) => line.variantId === variantId)!.id;
  for (const [line, quantity, lot] of [
    [lineOf(vitamin.variantId), '60', 'VC-0402'],
    [lineOf(vitamin.variantId), '40', 'VC-0403'],
    [lineOf(caps.variantId), '50', null],
  ] as const) {
    await created(
      await api.post(`/v1/orders/${order.id}/lines/${line}/receipts`, {
        data: {
          toLocationId: shelf.id,
          quantity,
          ...(lot && { lot: { code: lot, expiresAt: daysFromNow(300) } }),
        },
      }),
    );
  }

  // Delivered beyond the order, received by hand (ADR-094): its receipt
  // names the supplier.
  await created(
    await api.post('/v1/stock/movements', {
      data: {
        variantId: vitamin.variantId,
        toLocationId: shelf.id,
        quantity: '6',
        reason: 'receipt',
        recipientPartnerId: partner.id,
        lot: { code: 'VC-EXTRA', expiresAt: daysFromNow(300) },
      },
    }),
  );

  const lots = (await (
    await api.get(`/v1/stock/lots?variantId=${vitamin.variantId}`)
  ).json()) as { id: string; code: string }[];
  const lotId = (code: string) => lots.find((lot) => lot.code === code)!.id;

  return {
    orderId: order.id,
    orderNumber: order.number,
    partner,
    shelf,
    lot0402: lotId('VC-0402'),
  };
}

/** What a lot's page says of where it is, as the API reads it. */
async function onHand(api: APIRequestContext, lotId: string) {
  const trace = (await (
    await api.get(`/v1/stock/lots/${lotId}/trace`)
  ).json()) as { balances: { quantity: string }[] };
  return trace.balances.map((balance) => balance.quantity);
}

const more = (page: Page) =>
  page.getByRole('button', { name: 'More', exact: true });

async function openFromPurchase(page: Page) {
  await more(page).click();
  await page
    .getByRole('menuitem', { name: 'Return to supplier…', exact: true })
    .click();
  return page.getByRole('dialog', { name: /^Return to supplier · PO-/ });
}

test('a purchase’s More, then Return to supplier…: what was received and its lots, focus on the first quantity; Escape, focus on More (row 1)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${seeded.orderId}`);

  const dialog = await openFromPurchase(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Return from lot VC-0402')).toBeFocused();
  await expect(
    dialog.getByText('100 received, 0 already returned, 100 can still go'),
  ).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'VC-0403' })).toBeVisible();
  await expect(dialog.getByLabel('Return E2E-CAP')).toBeVisible();
  // Not the lot received by hand: only what this purchase received.
  await expect(dialog.getByText('VC-EXTRA')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(more(page)).toBeFocused();
});

test('Raise return: the return’s page with its number, focus on its title, stock unchanged; Back, the purchase (row 2)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  const before = await onHand(freshOrg.api, seeded.lot0402);
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${seeded.orderId}`);

  const dialog = await openFromPurchase(page);
  await dialog.getByLabel('Return from lot VC-0402').fill('12');
  await dialog.getByLabel('Supplier’s return number').fill('PX-RMA-8821');
  await expect(dialog.getByTestId('credit-expected')).toHaveText('CA$50.40');
  await dialog.getByRole('button', { name: 'Raise return' }).click();

  const title = page.getByRole('heading', { level: 1, name: 'SR-000001' });
  await expect(title).toBeFocused();
  await expect(page).toHaveURL(/\/supplier-returns\/[0-9a-f-]+$/);
  await expect(
    page.getByText('Return raised. Ship it back when the goods leave.'),
  ).toBeVisible();
  await expect(page.getByText('Open', { exact: true })).toBeVisible();
  await expect(page.getByText('PX-RMA-8821')).toBeVisible();
  await expect(page.getByRole('link', { name: 'VC-0402' })).toBeVisible();
  expect(await onHand(freshOrg.api, seeded.lot0402)).toEqual(before);

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/orders/${seeded.orderId}`));
});

test('more than can still go is refused at its field, focus on it, nothing saved (row 3)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${seeded.orderId}`);

  const dialog = await openFromPurchase(page);
  const caps = dialog.getByLabel('Return E2E-CAP');
  await caps.fill('51');
  await dialog.getByRole('button', { name: 'Raise return' }).click();

  await expect(
    dialog.getByText(
      `Only 50 more of E2E-CAP can go back on ${seeded.orderNumber}. 50 were received and 0 are already on returns.`,
    ),
  ).toBeVisible();
  await expect(caps).toBeFocused();
  const page1 = (await (
    await freshOrg.api.get(`/v1/supplier-returns?orderId=${seeded.orderId}`)
  ).json()) as { entries: unknown[] };
  expect(page1.entries).toEqual([]);
});

test('a lot’s page, Return to supplier…: its purchase’s dialog, the lot chosen; Cancel, back on the page (row 4)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await page.goto(`/lots/${seeded.lot0402}`);

  const action = page.getByRole('button', { name: 'Return to supplier…' });
  await action.click();
  const dialog = page.getByRole('dialog', {
    name: `Return to supplier · ${seeded.orderNumber}`,
  });
  await expect(dialog.getByLabel('Return from lot VC-0402')).toBeFocused();

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(action).toBeFocused();
});

test('a Stock row’s Actions, Return to supplier…: a lot received by hand opens the dialog with no purchase, its supplier first; Cancel, its row (row 4)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await page.goto('/locations');
  await page.goto('/inventory?search=E2E-VITC');
  await page
    .getByRole('button', { name: /: (show|hide) where E2E Vitamin C is$/ })
    .click();
  await page
    .getByRole('button', {
      name: new RegExp(`: (show|hide) the lots at ${seeded.shelf.name}$`),
    })
    .click();

  const actions = page.getByRole('button', {
    name: `Actions for lot VC-EXTRA at ${seeded.shelf.name}`,
  });
  await actions.click();
  await page
    .getByRole('menuitem', { name: 'Return to supplier…', exact: true })
    .click();

  const dialog = page.getByRole('dialog', {
    name: 'Return to supplier · no purchase order',
  });
  await expect(dialog.getByRole('combobox', { name: /^Supplier/ })).toHaveValue(
    'Pacific Extracts',
  );
  await expect(dialog.getByText('Lot VC-EXTRA')).toBeVisible();
  await expect(dialog.getByLabel('Quantity')).toBeFocused();

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(actions).toBeFocused();
});
