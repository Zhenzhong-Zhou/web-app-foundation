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
import { choose } from './support/choose';
import { folded, inGroup, listed } from './support/partner-picker';
import { saidOn } from './support/said';

/**
 * Raising a return to a supplier through the browser (ADR-098, R1, R2):
 * rows 1 to 4 of the ADR's interaction table; shipping it back and its
 * undo (R3, R4), rows 5 to 10; the supplier's answer (R5), rows 11 and
 * 12; a replacement received on the same purchase (R6), row 13;
 * Returns, To suppliers (R8), row 14. Seeded through the API up to a
 * confirmed
 * purchase received in part: receiving has its own journey. freshOrg,
 * because numbers are asserted from SR-000001.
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
    vitamin: vitamin.variantId,
    caps: caps.variantId,
    lot0402: lotId('VC-0402'),
  };
}

/** Lot VC-0402 raised to go back, 12 of it, through the API: rows 1 to 4. */
async function raised(
  api: APIRequestContext,
  seeded: Awaited<ReturnType<typeof seedReceived>>,
  supplierReturnNumber?: string,
  quantity = '12',
) {
  const { supplierReturn } = await created<{
    supplierReturn: { id: string; number: string };
  }>(
    await api.post('/v1/supplier-returns', {
      data: {
        orderId: seeded.orderId,
        supplierReturnNumber,
        lines: [
          {
            variantId: seeded.vitamin,
            lots: [{ lotId: seeded.lot0402, quantity }],
            reason: 'damaged',
            answerWanted: 'credit',
          },
        ],
      },
    }),
  );
  return supplierReturn;
}

/** A place marked not available, where goods set apart wait (ADR-042). */
async function quarantine(api: APIRequestContext) {
  const place = await createLocation(api, { name: 'Quarantine' });
  const marked = await api.patch(`/v1/locations/${place.id}`, {
    data: { isAvailable: false },
  });
  expect(marked.ok(), await marked.text()).toBeTruthy();
  return place;
}

/** What the purchase's line of the vitamin says it returned. */
async function returnedOn(api: APIRequestContext, orderId: string) {
  const order = (await (await api.get(`/v1/orders/${orderId}`)).json()) as {
    lines: { sku: string; quantityReturned: string }[];
  };
  return order.lines.find((line) => line.sku === 'E2E-VITC')!.quantityReturned;
}

const shipBack = (page: Page) =>
  page.getByRole('button', { name: 'Ship back…', exact: true });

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
    dialog.getByText('100 received, 0 already on returns, 100 can still go'),
  ).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'VC-0403' })).toBeVisible();
  await expect(dialog.getByLabel('Return E2E-CAP')).toBeVisible();
  // Not the lot received by hand: only what this purchase received.
  await expect(dialog.getByText('VC-EXTRA')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(more(page)).toBeFocused();
});

test('Raise return: the return’s page with its number, focus on its title, stock unchanged; Back, the purchase’s Returns tab (row 2)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  const before = await onHand(freshOrg.api, seeded.lot0402);
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${seeded.orderId}`);

  const dialog = await openFromPurchase(page);
  await dialog.getByLabel('Return from lot VC-0402').fill('12');
  // A new line has no reason or answer chosen: both are asked.
  await dialog.getByLabel('Reason, E2E-VITC').click();
  await page.getByRole('option', { name: 'Damaged' }).click();
  await dialog.getByLabel('Answer wanted, E2E-VITC').click();
  await page.getByRole('option', { name: 'Credit' }).click();
  await dialog.getByLabel('Supplier’s return number').fill('PX-RMA-8821');
  await expect(dialog.getByTestId('credit-expected')).toHaveText('CA$50.40');
  await dialog.getByRole('button', { name: 'Raise return' }).click();

  const title = page.getByRole('heading', { level: 1, name: 'SR-000001' });
  await expect(title).toBeFocused();
  await expect(page).toHaveURL(/\/supplier-returns\/[0-9a-f-]+$/);
  await expect(
    page.getByText('Return raised. Ship it back when the goods leave.'),
  ).toBeVisible();
  await expect(page.getByText('To ship back', { exact: true })).toBeVisible();
  await expect(page.getByText('PX-RMA-8821')).toBeVisible();
  await expect(page.getByRole('link', { name: 'VC-0402' })).toBeVisible();
  expect(await onHand(freshOrg.api, seeded.lot0402)).toEqual(before);

  await page.goBack();
  await expect(page).toHaveURL(
    new RegExp(`/orders/${seeded.orderId}\\?tab=returns$`),
  );
  await expect(page.getByRole('tab', { name: /^Returns/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('link', { name: 'SR-000001' })).toBeVisible();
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

/**
 * The return with no purchase's Supplier (ADR-026, amended for #818, R7
 * and R10; its interaction table's row): whoever the stock was received
 * from first, then the suppliers, then the rest folded; left empty, it is
 * said and the field marked.
 */
test('Return to supplier, no purchase order › Open Supplier: the receipt’s supplier first, then Suppliers, then Other partners; a missing supplier said and the field marked; Cancel', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  await createPartner(freshOrg.api, {
    name: 'E2E Bottle Works',
    isSupplier: true,
  });
  await createPartner(freshOrg.api, {
    name: 'E2E Corner Pharmacy',
    isCustomer: true,
  });
  await createPartner(freshOrg.api, { name: 'E2E Quiet Co' });
  await signInAs(page, freshOrg.api);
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
  const supplier = dialog.getByRole('combobox', { name: /^Supplier/ });
  await expect(supplier).toHaveValue('Pacific Extracts');
  await supplier.click();
  await expect(listed(page)).toHaveText([
    'Pacific Extracts',
    'E2E Bottle Works',
    'Other partners (2)',
  ]);
  await expect(inGroup(page, 'Suppliers')).toHaveText(['E2E Bottle Works']);
  await expect(folded(page, 2)).toBeVisible();

  // Emptied and raised: said at the field, which is marked, nothing sent.
  await supplier.fill('');
  await page.keyboard.press('Escape');
  await expect(supplier).toHaveValue('');
  await dialog.getByLabel('Quantity').fill('2');
  await dialog.getByRole('button', { name: 'Raise return' }).click();
  await expect(supplier).toHaveAttribute('aria-invalid', 'true');
  await expect(supplier).toHaveAccessibleDescription(
    saidOn('en', 'supplierReturns.noPurchase.supplierMissing'),
  );
  await expect(supplier).toBeFocused();
  await expect(dialog).toBeVisible();

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(actions).toBeFocused();
});

test('an open return’s goods at a place marked available: Move…, Inventory’s Move with the lot and quantity filled; saved, the line read again (row 5)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  await quarantine(freshOrg.api);
  // The whole lot, all of it at the shelf.
  const supplierReturn = await raised(
    freshOrg.api,
    seeded,
    'PX-RMA-8821',
    '60',
  );
  await signInAs(page, freshOrg.api);
  await page.goto(`/supplier-returns/${supplierReturn.id}`);

  const line = page.getByRole('alert').filter({
    hasText: '60 of lot VC-0402 can still be picked for a sale.',
  });
  await expect(line).toContainText(
    `They sit at ${seeded.shelf.name}, a place marked available.`,
  );
  await line.getByRole('button', { name: 'Move…' }).click();

  const move = page.getByRole('dialog', { name: 'Move to another location' });
  await expect(move.getByText(/lot VC-0402 at/)).toBeVisible();
  await expect(move.getByRole('textbox', { name: 'Quantity' })).toHaveValue(
    '60.0000',
  );
  await move.getByRole('combobox', { name: 'To' }).click();
  await page.getByRole('option', { name: 'Quarantine' }).click();
  await move.getByRole('button', { name: 'Move', exact: true }).click();

  await expect(move).toBeHidden();
  await expect(line).toBeHidden();
  await expect(page).toHaveURL(
    new RegExp(`/supplier-returns/${supplierReturn.id}$`),
  );
});

test('Ship back…: each lot’s shelves proposed, the place not available first, focus on Carrier; Escape, focus on Ship back… (row 6)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  const apart = await quarantine(freshOrg.api);
  await created(
    await freshOrg.api.post('/v1/stock/movements', {
      data: {
        variantId: seeded.vitamin,
        lotId: seeded.lot0402,
        fromLocationId: seeded.shelf.id,
        toLocationId: apart.id,
        quantity: '8',
        reason: 'transfer',
      },
    }),
  );
  const supplierReturn = await raised(freshOrg.api, seeded);
  await signInAs(page, freshOrg.api);
  await page.goto(`/supplier-returns/${supplierReturn.id}`);

  await shipBack(page).click();
  const dialog = page.getByRole('dialog', {
    name: `Ship back · ${supplierReturn.number}`,
  });
  await expect(dialog.getByLabel('Carrier')).toBeFocused();
  const rows = dialog.getByRole('row');
  // The 8 set apart first, then 4 from the shelf.
  await expect(rows.nth(1)).toContainText('Quarantine');
  await expect(rows.nth(1)).toContainText('Not available');
  await expect(rows.nth(1)).toContainText('8');
  await expect(rows.nth(2)).toContainText(seeded.shelf.name);
  await expect(rows.nth(2)).toContainText('4');
  await expect(
    dialog.getByText('No supplier’s return number yet.'),
  ).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(shipBack(page)).toBeFocused();
});

test('Ship back: stock falls, the purchase’s Returned rises, it waits for its supplier at its title; Back, Returns, To suppliers (row 7)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  const supplierReturn = await raised(freshOrg.api, seeded, 'PX-RMA-8821');
  const before = await onHand(freshOrg.api, seeded.lot0402);
  expect(before).toEqual(['60.0000']);
  await signInAs(page, freshOrg.api);
  // Opened from Returns, To suppliers, where it is listed.
  await page.goto('/return-authorizations?tab=suppliers');
  await page.getByRole('link', { name: supplierReturn.number }).click();

  await shipBack(page).click();
  const dialog = page.getByRole('dialog', {
    name: `Ship back · ${supplierReturn.number}`,
  });
  await dialog.getByLabel('Carrier').fill('Purolator');
  await dialog.getByLabel('Collected by').fill('Sam Lee');
  await dialog.getByRole('button', { name: 'Ship back', exact: true }).click();

  await expect(dialog).toBeHidden();
  await expect(
    page.getByText(
      `Shipped back. ${supplierReturn.number} now waits for Pacific Extracts.`,
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: supplierReturn.number }),
  ).toBeFocused();
  await expect(page.getByText(/^Waiting for the supplier · /)).toBeVisible();
  await expect(page.getByText(/Purolator/)).toBeVisible();
  expect(await onHand(freshOrg.api, seeded.lot0402)).toEqual(['48.0000']);
  expect(await returnedOn(freshOrg.api, seeded.orderId)).toBe('12.0000');

  await page.goBack();
  await expect(page).toHaveURL(/\/return-authorizations\?tab=suppliers$/);
  await expect(
    page.getByRole('tab', { name: 'To suppliers', selected: true }),
  ).toBeVisible();
});

test('Ship back after the shelf changed, or with stock held: refused, nothing moved, the lot and the gap named, focus on Choose shelves (row 8)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  const supplierReturn = await raised(freshOrg.api, seeded, 'PX-RMA-8821');
  const aisle = await createLocation(freshOrg.api, { name: 'Aisle 2' });
  await signInAs(page, freshOrg.api);
  await page.goto(`/supplier-returns/${supplierReturn.id}`);

  await shipBack(page).click();
  const dialog = page.getByRole('dialog', {
    name: `Ship back · ${supplierReturn.number}`,
  });
  await expect(dialog.getByRole('row').nth(1)).toContainText('12');

  // Moved while the dialog was open: the shelf proposed holds 5 now.
  await created(
    await freshOrg.api.post('/v1/stock/movements', {
      data: {
        variantId: seeded.vitamin,
        lotId: seeded.lot0402,
        fromLocationId: seeded.shelf.id,
        toLocationId: aisle.id,
        quantity: '55',
        reason: 'transfer',
      },
    }),
  );
  const before = await onHand(freshOrg.api, seeded.lot0402);
  await dialog.getByRole('button', { name: 'Ship back', exact: true }).click();

  await expect(dialog).toContainText(
    `${seeded.shelf.name} holds 5 of lot VC-0402, not 12. Choose shelves again; nothing moved.`,
  );
  await expect(
    dialog.getByRole('button', { name: 'Choose shelves' }),
  ).toBeFocused();
  expect(await onHand(freshOrg.api, seeded.lot0402)).toEqual(before);

  // Read again: the 12 proposed from Aisle 2 now. A confirmed sale of
  // 100 holds all but 6 of the 106 usable.
  await expect(dialog.getByRole('row').nth(1)).toContainText('Aisle 2');
  const customer = await createPartner(freshOrg.api, {
    name: 'Harbour Foods',
  });
  const { order: sale } = await created<{
    order: { id: string; number: string };
  }>(
    await freshOrg.api.post('/v1/orders', {
      data: {
        partnerId: customer.id,
        direction: 'sale',
        lines: [
          {
            variantId: seeded.vitamin,
            quantityOrdered: '100',
            unitPrice: '9.50',
            currency: 'CAD',
          },
        ],
      },
    }),
  );
  const confirmed = await freshOrg.api.patch(`/v1/orders/${sale.id}`, {
    data: { status: 'confirmed' },
  });
  expect(confirmed.ok(), await confirmed.text()).toBeTruthy();

  await dialog.getByRole('button', { name: 'Ship back', exact: true }).click();
  await expect(dialog).toContainText(
    `Only 6 of VC-0402 can go: 100 are held for ${sale.number}. Ship that order first, or choose another lot.`,
  );
  await expect(
    dialog.getByRole('button', { name: 'Choose shelves' }),
  ).toBeFocused();
  expect(await onHand(freshOrg.api, seeded.lot0402)).toEqual(before);
});

test('a waiting return’s Print opens the paper in a new tab (row 9)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  const supplierReturn = await raised(freshOrg.api, seeded, 'PX-RMA-8821');
  await created(
    await freshOrg.api.post(
      `/v1/supplier-returns/${supplierReturn.id}/ship-back`,
      { data: { carrier: 'Purolator' } },
    ),
  );
  await signInAs(page, freshOrg.api);
  await page.goto(`/supplier-returns/${supplierReturn.id}`);
  await expect(page.getByText(/^Waiting for the supplier · /)).toBeVisible();

  const opened = page.waitForEvent('popup');
  const asked = page
    .context()
    .waitForEvent('request', (request) =>
      request.url().includes(`/supplier-returns/${supplierReturn.id}/pdf`),
    );
  await page.getByRole('link', { name: 'Print', exact: true }).click();
  const tab = await opened;

  // The paper, in the app's language, in the tab just opened.
  const pdf = await asked;
  expect(new URL(pdf.url()).searchParams.get('locale')).toBe('en');
  const file = await page.request.get(pdf.url());
  expect(file.status()).toBe(200);
  expect(file.headers()['content-type']).toContain('application/pdf');
  await tab.close();
});

test('a waiting return’s More, then Undo ship back: asks why, each lot back on its shelf, open again, its ship back struck through (row 10)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  const supplierReturn = await raised(freshOrg.api, seeded, 'PX-RMA-8821');
  await created(
    await freshOrg.api.post(
      `/v1/supplier-returns/${supplierReturn.id}/ship-back`,
      { data: { carrier: 'Purolator' } },
    ),
  );
  expect(await onHand(freshOrg.api, seeded.lot0402)).toEqual(['48.0000']);
  await signInAs(page, freshOrg.api);
  await page.goto(`/supplier-returns/${supplierReturn.id}`);

  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page
    .getByRole('menuitem', { name: 'Undo ship back', exact: true })
    .click();
  const dialog = page.getByRole('dialog', {
    name: `Undo ship back · ${supplierReturn.number}`,
  });
  await expect(dialog.getByRole('textbox', { name: 'Why' })).toBeFocused();
  await dialog
    .getByRole('textbox', { name: 'Why' })
    .fill('Recorded a day early');
  await dialog.getByRole('button', { name: 'Undo ship back' }).click();

  await expect(dialog).toBeHidden();
  await expect(
    page.getByText(`Ship back undone. ${supplierReturn.number} is open again.`),
  ).toBeVisible();
  await expect(page.getByText('To ship back', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Shipped back .* · Purolator$/)).toHaveCSS(
    'text-decoration-line',
    'line-through',
  );
  await expect(
    page.getByText(
      /^Undone .*: Recorded a day early\. Each lot went back on the shelf it left\.$/,
    ),
  ).toBeVisible();
  await expect(shipBack(page)).toBeVisible();
  expect(await onHand(freshOrg.api, seeded.lot0402)).toEqual(['60.0000']);
  expect(await returnedOn(freshOrg.api, seeded.orderId)).toBe('0.0000');
});

/** Lot VC-0402's return, 12 at 4.20 for a credit, shipped back. */
async function waiting(
  api: APIRequestContext,
  seeded: Awaited<ReturnType<typeof seedReceived>>,
) {
  const supplierReturn = await raised(api, seeded, 'PX-RMA-8821');
  await created(
    await api.post(`/v1/supplier-returns/${supplierReturn.id}/ship-back`, {
      data: { carrier: 'Purolator' },
    }),
  );
  return supplierReturn;
}

const recordAnswer = (page: Page) =>
  page.getByRole('button', {
    name: 'Record the supplier’s answer…',
    exact: true,
  });

test('a waiting return’s Record the supplier’s answer…: each line’s answer, focus on the first; Escape or Cancel, the page (row 11)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  const supplierReturn = await waiting(freshOrg.api, seeded);
  await signInAs(page, freshOrg.api);
  await page.goto(`/supplier-returns/${supplierReturn.id}`);

  await recordAnswer(page).click();
  const dialog = page.getByRole('dialog', {
    name: `Record the supplier’s answer · ${supplierReturn.number}`,
  });
  const first = dialog.getByRole('combobox', { name: 'Answer, E2E-VITC' });
  await expect(first).toBeFocused();
  await expect(first).toHaveText('Credit');
  await expect(dialog.getByRole('cell', { name: 'CA$50.40' })).toBeVisible();
  await expect(dialog.getByText('Expected CA$50.40')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(recordAnswer(page)).toBeFocused();

  await recordAnswer(page).click();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(recordAnswer(page)).toBeFocused();
  await expect(page.getByText(/^Waiting for the supplier · /)).toBeVisible();
});

test('Save the answer: recorded, the return closed at its title, the credit and how much less came; Back, where it was opened from (row 12)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  const supplierReturn = await waiting(freshOrg.api, seeded);
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${seeded.orderId}`);
  await page.goto(`/supplier-returns/${supplierReturn.id}`);

  await recordAnswer(page).click();
  const dialog = page.getByRole('dialog', {
    name: `Record the supplier’s answer · ${supplierReturn.number}`,
  });
  await dialog.getByLabel('Their reference').fill('CN-5531');
  await dialog.getByLabel(/^Date/).fill('2026-12-17');
  await dialog.getByLabel(/^Amount, before tax/).fill('45.40');
  await expect(dialog.getByRole('alert')).toHaveText(
    'Less than expected. Expected CA$50.40.',
  );
  await dialog.getByLabel('Why it differs').fill('Restocking fee, 10%');
  await dialog.getByRole('button', { name: 'Save the answer' }).click();

  await expect(dialog).toBeHidden();
  await expect(
    page.getByText(`Answer recorded. ${supplierReturn.number} is closed.`),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: supplierReturn.number }),
  ).toBeFocused();
  await expect(page.getByText('Closed', { exact: true })).toBeVisible();
  await expect(
    page.getByText('Credit note CN-5531 · Dec 17, 2026 · CA$45.40'),
  ).toBeVisible();
  await expect(
    page.getByText('CA$50.40 · CA$5.00 less: Restocking fee, 10%'),
  ).toBeVisible();
  await expect(recordAnswer(page)).toBeHidden();
  const read = (await (
    await freshOrg.api.get(`/v1/supplier-returns/${supplierReturn.id}`)
  ).json()) as { supplierReturn: { status: string } };
  expect(read.supplierReturn.status).toBe('closed');

  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/orders/${seeded.orderId}$`));
});

test('a purchase’s page, a replacement to come: Receive takes up to what is to be replaced, refusing more and saying why; the purchase’s page (row 13)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  // 4 of the 50 caps shipped back to be replaced, through the API.
  const { supplierReturn } = await created<{
    supplierReturn: { id: string };
  }>(
    await freshOrg.api.post('/v1/supplier-returns', {
      data: {
        orderId: seeded.orderId,
        lines: [
          {
            variantId: seeded.caps,
            quantity: '4',
            reason: 'damaged',
            answerWanted: 'replace',
          },
        ],
      },
    }),
  );
  const shipped = await freshOrg.api.post(
    `/v1/supplier-returns/${supplierReturn.id}/ship-back`,
    { data: {} },
  );
  expect(shipped.ok(), await shipped.text()).toBeTruthy();
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${seeded.orderId}`);

  const main = page.getByRole('main');
  await expect(
    main.getByText('Partly received', { exact: true }),
  ).toBeVisible();
  await expect(
    main.getByRole('columnheader', { name: 'Replacement to come' }),
  ).toBeVisible();
  const caps = main.getByRole('row', { name: /E2E-CAP/ });
  await expect(
    caps.getByRole('cell', { name: '4 each', exact: true }),
  ).toHaveCount(3);

  const receive = caps.getByRole('button', {
    name: 'Receive E2E-CAP',
    exact: true,
  });
  await receive.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Into').click();
  await choose(page, dialog.getByLabel('Into'), /Main/);
  await dialog.getByLabel('Quantity').fill('5');
  await dialog.getByRole('button', { name: 'Receive' }).click();
  await expect(
    dialog.getByText(
      `Only 4 more of E2E-CAP can come on ${seeded.orderNumber}: 50 ordered, 50 received and 4 shipped back to be replaced. Receive 4 here, and any more through Inventory’s Receive stock.`,
    ),
  ).toBeVisible();

  await dialog.getByLabel('Quantity').fill('4');
  await dialog.getByRole('button', { name: 'Receive' }).click();
  await expect(dialog).toBeHidden();

  await expect(page).toHaveURL(new RegExp(`/orders/${seeded.orderId}$`));
  await expect(
    caps.getByRole('cell', { name: '54 each', exact: true }),
  ).toBeVisible();
  await expect(main.getByText('All received', { exact: true })).toBeVisible();
  await expect(
    main.getByRole('columnheader', { name: 'Replacement to come' }),
  ).toBeHidden();
  await expect(receive).toBeHidden();
});

test('Returns, To suppliers: open a row, the return’s page; Back, the list as it was, focus on that row (row 14)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  const sent = await raised(freshOrg.api, seeded, 'PX-RMA-8821', '6');
  const toShip = await raised(freshOrg.api, seeded, undefined, '4');
  const shipped = await freshOrg.api.post(
    `/v1/supplier-returns/${sent.id}/ship-back`,
    { data: {} },
  );
  expect(shipped.ok(), await shipped.text()).toBeTruthy();
  await signInAs(page, freshOrg.api);
  await page.goto('/');

  // From the menu: the Owner sees both tabs, From customers first.
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Returns' })
    .click();
  await page.getByRole('tab', { name: 'To suppliers' }).click();
  // The longest wait first: the one waiting for its supplier.
  const rows = page.getByRole('main').getByRole('row');
  await expect(rows.nth(1)).toContainText(sent.number);
  await expect(rows.nth(1)).toContainText('Waiting for the supplier');
  await expect(rows.nth(2)).toContainText(toShip.number);

  await page.getByRole('button', { name: /^To ship back/ }).click();
  await expect(page).toHaveURL(/status=open/);
  await expect(page.getByRole('link', { name: sent.number })).toBeHidden();
  await page.getByRole('link', { name: toShip.number }).click();

  await expect(
    page.getByRole('heading', { level: 1, name: toShip.number }),
  ).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/tab=suppliers/);
  await expect(page).toHaveURL(/status=open/);
  await expect(
    page.getByRole('button', { name: /^To ship back/ }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('link', { name: toShip.number })).toBeFocused();
});

test('a line shipped back to be replaced and answered Credit: amber in the answer’s dialog and on the return’s page, its link to the purchase that still expects it; closed short there, the line gone (S19a)', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedReceived(freshOrg.api);
  // 4 of the 50 caps shipped back to be replaced, through the API.
  const { supplierReturn } = await created<{
    supplierReturn: { id: string; number: string };
  }>(
    await freshOrg.api.post('/v1/supplier-returns', {
      data: {
        orderId: seeded.orderId,
        lines: [
          {
            variantId: seeded.caps,
            quantity: '4',
            reason: 'damaged',
            answerWanted: 'replace',
          },
        ],
      },
    }),
  );
  await created(
    await freshOrg.api.post(
      `/v1/supplier-returns/${supplierReturn.id}/ship-back`,
      { data: {} },
    ),
  );
  await signInAs(page, freshOrg.api);
  await page.goto(`/supplier-returns/${supplierReturn.id}`);
  const STILL = `${seeded.orderNumber} still expects 4 to replace these. If none will come, Close short on the purchase’s line ends the wait.`;

  // The answer's dialog: Replace, as asked, says nothing; Credit says in
  // amber that the purchase still expects the replacement.
  await recordAnswer(page).click();
  const dialog = page.getByRole('dialog', {
    name: `Record the supplier’s answer · ${supplierReturn.number}`,
  });
  const answer = dialog.getByRole('combobox', { name: 'Answer, E2E-CAP' });
  await expect(answer).toHaveText('Replace');
  await expect(dialog.getByText(STILL)).toBeHidden();
  await answer.click();
  await page.getByRole('option', { name: 'Credit', exact: true }).click();
  await expect(dialog.getByText(STILL)).toBeVisible();

  await dialog.getByLabel('Their reference').fill('CN-7001');
  await dialog.getByLabel(/^Date/).fill('2026-12-17');
  await dialog.getByLabel(/^Amount, before tax/).fill('4.00');
  await dialog.getByRole('button', { name: 'Save the answer' }).click();
  await expect(dialog).toBeHidden();

  // The return's page, closed: the same line, and its link to the purchase.
  const main = page.getByRole('main');
  await expect(main.getByText('Closed', { exact: true })).toBeVisible();
  const amber = main.getByRole('alert').filter({ hasText: 'still expects' });
  await expect(amber).toHaveText(STILL);
  await amber.getByRole('link', { name: seeded.orderNumber }).click();

  // The purchase still expects it: Replacement to come, 4 of the caps.
  await expect(page).toHaveURL(new RegExp(`/orders/${seeded.orderId}`));
  await expect(
    main.getByRole('columnheader', { name: 'Replacement to come' }),
  ).toBeVisible();
  const caps = main.getByRole('row', { name: /E2E-CAP/ });
  await expect(
    caps.getByRole('cell', { name: '4 each', exact: true }).first(),
  ).toBeVisible();

  // Closed short on the purchase's line, the wait ends: no amber line on
  // the return any more.
  const order = (await (
    await freshOrg.api.get(`/v1/orders/${seeded.orderId}`)
  ).json()) as { lines: { id: string; sku: string }[] };
  const closed = await freshOrg.api.post(
    `/v1/orders/${seeded.orderId}/lines/${
      order.lines.find((line) => line.sku === 'E2E-CAP')!.id
    }/close`,
    { data: { reason: 'The supplier credited it instead' } },
  );
  expect(closed.ok(), await closed.text()).toBeTruthy();
  await page.goBack();
  await expect(
    page.getByRole('heading', { level: 1, name: supplierReturn.number }),
  ).toBeVisible();
  await page.reload();
  await expect(main.getByText('Closed', { exact: true })).toBeVisible();
  await expect(main.getByText('still expects')).toBeHidden();
});

test('Returns’ two tabs: the tab row stays where it is from one to the other, one with buttons in its header and one with none', async ({
  page,
  freshOrg,
}) => {
  // Wide enough that each tab's opening words sit on one line: what is
  // left to move the row is the header, with buttons or without.
  await page.setViewportSize({ width: 1920, height: 1080 });
  await signInAs(page, freshOrg.api);
  await page.goto('/return-authorizations');
  const tabs = page.getByRole('tablist', { name: 'Returns' });
  await expect(tabs).toBeVisible();
  const customers = (await tabs.boundingBox())!;

  await page.getByRole('tab', { name: 'To suppliers' }).click();
  // In the header; an empty list offers it a second time.
  await expect(
    page.getByRole('button', { name: 'New supplier return' }).first(),
  ).toBeVisible();
  const suppliers = (await tabs.boundingBox())!;

  // The header above them is as tall with buttons as without.
  expect(Math.abs(suppliers.y - customers.y)).toBeLessThan(1);
});
