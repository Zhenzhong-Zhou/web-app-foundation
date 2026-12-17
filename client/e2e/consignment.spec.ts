import type { APIRequestContext, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import {
  created,
  daysFromNow,
  inviteByLink,
  joinByLink,
  type SeededProduct,
  signInAs,
  uniqueEmail,
} from './support/api';
import { choose } from './support/choose';
import {
  consign,
  consignStore,
  expiredInDatabase,
  handOver,
  lateInDatabase,
  lendScene,
  type LentRecord,
  lentRecord,
  priceAtStore,
  reportSold,
} from './support/loans';
import { confirmEmailInDatabase } from './support/mail';
import { saidOn } from './support/said';
import { orderOf, receive } from './support/stock';

/**
 * Goods on consignment through the browser (ADR-099, amended, R6, R9):
 * the amendment's interaction table, a test named for each of its twenty
 * rows, from Consign… to Home's late line; then R6's walk, a customer's
 * return and its credit from a reported sale, back to the store while its
 * record is open, and the store not offered for an ordinary sale nor once
 * the record is closed (CE6, CE13). Seeded through the API in
 * an organization of the test's own, since numbers are read from
 * CSG-000001 and figures from its own stock; a record made late, or a
 * lot expired at the store, in the e2e database, since no route takes a
 * day already past.
 */

/** The record's title, where its page begins and lands. */
const titleOf = (page: Page, number: string) =>
  page.getByRole('heading', { level: 1, name: number });

/** The On consignment tab's record links, top to bottom. */
const recordLinks = (page: Page) =>
  page.getByRole('main').getByRole('link', { name: /^CSG-\d+$/ });

/** A quick filter, by the words it starts with. */
const quick = (page: Page, label: string) =>
  page.getByRole('button', { name: new RegExp(`^${label}\\b`) });

/** A day as the screens write it: "Dec 14, 2026" (formatDay). */
const dayWords = (day: string) =>
  new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));

/** Opens a record's More and chooses one of its items. */
async function fromMore(page: Page, item: string | RegExp) {
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

/** An item's On hand and Free, as Stock reads them. */
async function figures(
  api: APIRequestContext,
  product: SeededProduct,
): Promise<{ onHand: string; free: string }> {
  const { entries } = await created<{
    entries: { variantId: string; onHand: string; free: string }[];
  }>(await api.get(`/v1/stock/by-code?productId=${product.id}&limit=100`));
  const row = entries.find((entry) => entry.variantId === product.variantId);
  return { onHand: row?.onHand ?? '0', free: row?.free ?? '0' };
}

/** A record's sales reported, as its read sends them. */
async function salesOf(api: APIRequestContext, record: LentRecord) {
  const { lentRecord: read } = await created<{
    lentRecord: LentRecord & {
      sales: {
        orderId: string;
        orderNumber: string;
        invoice: { id: string } | null;
        voidedAt: string | null;
      }[];
    };
  }>(await api.get(`/v1/lent-records/${record.id}`));
  return read.sales;
}

/**
 * lendScene's goods and shelf beside Harbour Health, a store whose price
 * list gives E2E Vitamin C at 5.50 and the caps no price; with
 * `minDaysLeft`, the days a lot must have left to go to it (CE9).
 */
async function storeScene(api: APIRequestContext, minDaysLeft?: number) {
  const [scene, store] = await Promise.all([
    lendScene(api),
    consignStore(api, minDaysLeft),
  ]);
  await priceAtStore(api, store, scene.vitamin, '5.50');
  return { ...scene, store };
}

type StoreScene = Awaited<ReturnType<typeof storeScene>>;

/** A consignment record raised and handed over by the proposal. */
async function atStore(
  api: APIRequestContext,
  scene: StoreScene,
  lines: { product: SeededProduct; quantity: string }[],
): Promise<LentRecord> {
  return handOver(api, await consign(api, scene.store, lines), scene.main);
}

/** The Report sold dialog of a record, opened from its page. */
async function reportSoldOpened(page: Page, record: LentRecord) {
  await page.getByRole('button', { name: 'Report sold…' }).click();
  const dialog = page.getByRole('dialog', {
    name: `Report sold · ${record.number} · Harbour Health`,
  });
  // The read has answered once a line's field is there.
  await expect(
    dialog.getByRole('textbox', { name: /^Sold of / }).first(),
  ).toBeVisible();
  return dialog;
}

test('Lent and borrowed, On consignment, Consign…: the dialog empty, focus on Held by, no why and no Raise and hand over now; Escape or Cancel, the list, focus on Consign… (row 1)', async ({
  page,
  freshOrg,
}) => {
  await signInAs(page, freshOrg.api);
  await page.goto('/lent-records?tab=consignment');

  // The header's, before the empty state's own.
  const open = page.getByRole('button', { name: 'Consign…' }).first();
  for (const leave of ['Escape', 'Cancel'] as const) {
    await open.click();
    const dialog = page.getByRole('dialog', { name: 'Consign' });
    const heldBy = dialog.getByRole('combobox', { name: 'Held by' });
    await expect(heldBy).toBeFocused();
    await expect(heldBy).toHaveValue('');
    await expect(dialog.getByRole('combobox', { name: 'Item' })).toHaveValue(
      '',
    );
    await expect(dialog.getByLabel(/^Next report due/)).toHaveValue('');
    // A consignment asks no why, and is raised before it is handed over.
    await expect(dialog.getByRole('combobox', { name: 'Why' })).toHaveCount(0);
    await expect(
      dialog.getByRole('button', {
        name: saidOn('en', 'loans.lend.handOverNow'),
      }),
    ).toHaveCount(0);
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/lent-records\?tab=consignment$/);
    await expect(open).toBeFocused();
  }
});

test('Consign, Raise: the record’s page with its number, focus on its title, nothing moved; Back, the list (row 2)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  await signInAs(page, api);
  await page.goto('/lent-records?tab=consignment');
  await page.getByRole('button', { name: 'Consign…' }).first().click();

  const dialog = page.getByRole('dialog', { name: 'Consign' });
  const heldBy = dialog.getByRole('combobox', { name: 'Held by' });
  await heldBy.click();
  await choose(page, heldBy, /Harbour Health/);
  await dialog.getByLabel(/^Next report due/).fill(daysFromNow(30));
  const item = dialog.getByRole('combobox', { name: 'Item' });
  await item.click();
  await choose(page, item, /E2E-VITC/);
  await dialog.getByRole('textbox', { name: 'Quantity' }).fill('4');
  await dialog.getByRole('button', { name: 'Raise', exact: true }).click();

  await expect(dialog).toBeHidden();
  await expect(titleOf(page, 'CSG-000001')).toBeFocused();
  await expect(
    page.getByText(saidOn('en', 'loans.lend.raised', { number: 'CSG-000001' })),
  ).toBeVisible();
  await expect(page.getByText('To hand over').first()).toBeVisible();
  // Nothing has moved: on hand and free as they were.
  expect(await figures(api, scene.vitamin)).toEqual({
    onHand: '20.0000',
    free: '20.0000',
  });

  await page.goBack();
  await expect(page).toHaveURL(/\/lent-records\?tab=consignment$/);
  await expect(page.getByRole('link', { name: 'CSG-000001' })).toBeVisible();
});

test('Consign, Held by left empty or a day already past: each refused at its field, focus on it, nothing saved (row 3)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  await storeScene(api);
  await signInAs(page, api);
  await page.goto('/lent-records?tab=consignment');
  await page.getByRole('button', { name: 'Consign…' }).first().click();

  const dialog = page.getByRole('dialog', { name: 'Consign' });
  const heldBy = dialog.getByRole('combobox', { name: 'Held by' });
  const day = dialog.getByLabel(/^Next report due/);
  const raise = dialog.getByRole('button', { name: 'Raise', exact: true });
  const item = dialog.getByRole('combobox', { name: 'Item' });
  await item.click();
  await choose(page, item, /E2E-VITC/);
  await dialog.getByRole('textbox', { name: 'Quantity' }).fill('4');
  await day.fill(daysFromNow(30));

  await raise.click();
  await expect(
    dialog.getByText(saidOn('en', 'loans.lend.partnerMissing')),
  ).toBeVisible();
  await expect(heldBy).toBeFocused();

  await heldBy.click();
  await choose(page, heldBy, /Harbour Health/);
  // Two days back, before the organization's today in any zone.
  await day.fill(daysFromNow(-2));
  await raise.click();
  await expect(
    dialog.getByText(saidOn('en', 'loans.lend.dayPast')),
  ).toBeVisible();
  await expect(day).toBeFocused();

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(recordLinks(page)).toHaveCount(0);
});

test('a consignment record to hand over, Hand over…: each line’s lots proposed by the store’s minimum days left, focus on Take from; Escape or Cancel, focus on Hand over… (row 4)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  // VC-0410 has 200 days left, fewer than the store's 300; VC-0510 has 400.
  const scene = await storeScene(api, 300);
  await receive(api, scene.vitamin, scene.main, '10', {
    code: 'VC-0510',
    expiresAt: daysFromNow(400),
  });
  const record = await consign(api, scene.store, [
    { product: scene.vitamin, quantity: '4' },
  ]);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);

  const open = page.getByRole('button', { name: 'Hand over…' });
  for (const leave of ['Escape', 'Cancel'] as const) {
    await open.click();
    const dialog = page.getByRole('dialog', {
      name: `Hand over · ${record.number}`,
    });
    const from = dialog.getByRole('combobox', { name: 'Take from' });
    await expect(from).toBeFocused();
    await expect(from).toContainText('Main');
    // The lot with the days the store needs, proposed; the other not.
    const rows = dialog.getByRole('row');
    await expect(
      rows.filter({ hasText: 'VC-0510' }).getByRole('cell').last(),
    ).toHaveText('4');
    await expect(rows.filter({ hasText: 'VC-0410' })).toHaveCount(0);
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  }
});

test('Hand over: each lot moves to the store’s place, the record reads On consignment, on hand as it was and free lower (R1); Back, the list (row 5)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await consign(api, scene.store, [
    { product: scene.vitamin, quantity: '4' },
  ]);
  await signInAs(page, api);
  await page.goto('/lent-records?tab=consignment');
  await page.getByRole('link', { name: record.number }).click();
  const title = titleOf(page, record.number);
  await expect(title).toBeVisible();

  await page.getByRole('button', { name: 'Hand over…' }).click();
  const dialog = page.getByRole('dialog', {
    name: `Hand over · ${record.number}`,
  });
  await dialog.getByRole('textbox', { name: 'Received by' }).fill('Dana Ruiz');
  await dialog.getByRole('button', { name: 'Hand over' }).click();
  await expect(dialog).toBeHidden();
  await expect(title).toBeFocused();
  await expect(
    page
      .getByText(saidOn('en', 'loans.status.onConsignment'), { exact: true })
      .first(),
  ).toBeVisible();

  // Still the organization's: on hand as it was, free lower by 4 (R1).
  expect(await figures(api, scene.vitamin)).toEqual({
    onHand: '20.0000',
    free: '16.0000',
  });
  const read = await lentRecord(api, record.id);
  expect(read.status).toBe('lent');
  expect(read.lines[0]!.stillWithThem).toBe('4.0000');

  await page.goBack();
  await expect(page).toHaveURL(/\/lent-records\?tab=consignment$/);
});

test('a record on consignment, Report sold…: each line with what is still with them and its price proposed, focus on the store’s report number; Escape or Cancel, focus on Report sold… (row 6)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.vitamin, quantity: '4' },
    { product: scene.caps, quantity: '10' },
  ]);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  await expect(titleOf(page, record.number)).toBeVisible();

  const open = page.getByRole('button', { name: 'Report sold…' });
  for (const leave of ['Escape', 'Cancel'] as const) {
    const dialog = await reportSoldOpened(page, record);
    await expect(
      dialog.getByRole('textbox', { name: 'Store’s report no.' }),
    ).toBeFocused();
    const line = (sku: string) =>
      dialog.getByRole('row').filter({ hasText: sku }).getByRole('cell');
    await expect(line('E2E-VITC').nth(1)).toHaveText(/^4\b/);
    await expect(line('E2E-CAP').nth(1)).toHaveText(/^10\b/);
    // The store's list price, proposed; none where the list has none.
    await expect(
      dialog.getByRole('textbox', { name: 'Unit price of E2E-VITC' }),
    ).toHaveValue('5.5');
    await expect(
      dialog.getByRole('textbox', { name: 'Unit price of E2E-CAP' }),
    ).toHaveValue('');
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  }
});

test('Report sold: a confirmed sale shipped from the store’s place with a draft invoice; at none still with them the record closes; focus on its title, the message naming the sale (row 7)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.vitamin, quantity: '4' },
  ]);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  const title = titleOf(page, record.number);
  await expect(title).toBeVisible();

  const dialog = await reportSoldOpened(page, record);
  await dialog
    .getByRole('textbox', { name: 'Store’s report no.' })
    .fill('HH-DEC-01');
  await dialog.getByRole('textbox', { name: 'Sold of E2E-VITC' }).fill('4');
  await dialog
    .getByRole('button', { name: 'Report sold', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(title).toBeFocused();

  const [sale] = await salesOf(api, record);
  expect(sale!.invoice).not.toBeNull();
  await expect(
    page.getByText(
      saidOn('en', 'loans.reportSold.done', {
        number: record.number,
        what: '4 of E2E-VITC',
        order: sale!.orderNumber,
      }),
    ),
  ).toBeVisible();
  await expect(
    page
      .getByText(saidOn('en', 'loans.status.closed'), { exact: true })
      .first(),
  ).toBeVisible();
  const read = await lentRecord(api, record.id);
  expect(read.status).toBe('closed');
  expect(read.lines[0]).toMatchObject({
    sold: '4.0000',
    stillWithThem: '0.0000',
  });
  // Shipped from the store's place: on hand falls by 4, free as it was.
  expect(await figures(api, scene.vitamin)).toEqual({
    onHand: '16.0000',
    free: '16.0000',
  });
});

test('Report sold, more than is still with them: refused at that quantity, saying how many are, focus on it, nothing saved (row 8)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.vitamin, quantity: '4' },
  ]);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  await expect(titleOf(page, record.number)).toBeVisible();

  const dialog = await reportSoldOpened(page, record);
  const sold = dialog.getByRole('textbox', { name: 'Sold of E2E-VITC' });
  await sold.fill('5');
  await dialog
    .getByRole('button', { name: 'Report sold', exact: true })
    .click();
  await expect(
    dialog.getByText(
      saidOn('en', 'loans.reportSold.onlyWithStore', {
        count: '4',
        what: 'E2E-VITC',
        store: 'Harbour Health',
      }),
    ),
  ).toBeVisible();
  await expect(sold).toBeFocused();
  expect((await lentRecord(api, record.id)).lines[0]!.sold).toBe('0.0000');
});

test('Report sold, a price left empty: refused at that price, focus on it, nothing saved (row 9)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.caps, quantity: '10' },
  ]);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  await expect(titleOf(page, record.number)).toBeVisible();

  const dialog = await reportSoldOpened(page, record);
  await dialog.getByRole('textbox', { name: 'Sold of E2E-CAP' }).fill('2');
  await dialog
    .getByRole('button', { name: 'Report sold', exact: true })
    .click();
  await expect(
    dialog.getByText(saidOn('en', 'loans.reportSold.priceMissing')),
  ).toBeVisible();
  await expect(
    dialog.getByRole('textbox', { name: 'Unit price of E2E-CAP' }),
  ).toBeFocused();
  expect((await lentRecord(api, record.id)).lines[0]!.sold).toBe('0.0000');
});

test('Report sold, a report number already recorded on this record: one amber line naming the day and the sale, saying to check it is not the same report typed twice, and Report sold still works (row 10; review 52)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.vitamin, quantity: '4' },
  ]);
  const first = await reportSold(
    api,
    record,
    [{ quantity: '1', unitPrice: '5.50' }],
    'HH-NOV-02',
  );
  const { reportSold: plan } = await created<{
    reportSold: { sameReports: { sales: { recordedOn: string }[] } | null };
  }>(
    await api.get(
      `/v1/lent-records/${record.id}/report-sold?reportNumber=HH-NOV-02`,
    ),
  );
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  await expect(titleOf(page, record.number)).toBeVisible();

  const dialog = await reportSoldOpened(page, record);
  await dialog
    .getByRole('textbox', { name: 'Store’s report no.' })
    .fill('HH-NOV-02');
  await expect(
    dialog.getByText(
      saidOn('en', 'loans.reportSold.sameReportHere', {
        reference: 'HH-NOV-02',
        sales: saidOn('en', 'loans.reportSold.sameReportHereSale', {
          day: dayWords(plan.sameReports!.sales[0].recordedOn),
          order: first.orderNumber,
        }),
      }),
    ),
  ).toBeVisible();

  await dialog.getByRole('textbox', { name: 'Sold of E2E-VITC' }).fill('1');
  await dialog
    .getByRole('button', { name: 'Report sold', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  expect((await lentRecord(api, record.id)).lines[0]!.sold).toBe('2.0000');
});

test('Report sold, a lot that has expired at the store: one amber line, and the sale is recorded (row 11)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.vitamin, quantity: '4' },
  ]);
  const expiredOn = await expiredInDatabase(scene.lotId, 3);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  await expect(titleOf(page, record.number)).toBeVisible();

  const dialog = await reportSoldOpened(page, record);
  await dialog.getByRole('textbox', { name: 'Sold of E2E-VITC' }).fill('1');
  await expect(
    dialog.getByText(
      saidOn('en', 'loans.reportSold.lotExpired', {
        lot: 'VC-0410',
        day: dayWords(expiredOn),
      }),
    ),
  ).toBeVisible();
  await dialog
    .getByRole('button', { name: 'Report sold', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  expect((await lentRecord(api, record.id)).lines[0]!.sold).toBe('1.0000');
});

test('Report sold, as a role that may not create invoices: the sale and its shipment, no invoice, and the message names who can make one (row 12)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.vitamin, quantity: '4' },
  ]);
  // Report sold's rights, and none to create invoices (CE11).
  await created(
    await api.post('/v1/roles', {
      data: {
        name: 'Counter',
        permissions: [
          'products.view',
          'locations.view',
          'partners.view',
          'orders.view',
          'orders.view_prices',
          'stock.view',
          'stock.move',
          'orders.create',
          'orders.ship',
        ],
      },
    }),
  );
  await confirmEmailInDatabase(freshOrg.email);
  const { token } = await inviteByLink(api, uniqueEmail('counter'), 'Counter');
  const counter = await joinByLink(token, 'E2E Counter');
  await signInAs(page, counter);
  await page.goto(`/lent-records/${record.id}`);
  const title = titleOf(page, record.number);
  await expect(title).toBeVisible();

  const dialog = await reportSoldOpened(page, record);
  await expect(
    dialog.getByText(
      saidOn('en', 'loans.reportSold.noInvoiceAsk', { names: 'E2E Owner' }),
    ),
  ).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Sold of E2E-VITC' }).fill('2');
  await dialog
    .getByRole('button', { name: 'Report sold', exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(title).toBeFocused();

  const [sale] = await salesOf(api, record);
  expect(sale!.invoice).toBeNull();
  await expect(
    page.getByText(
      saidOn('en', 'loans.reportSold.doneAsk', {
        number: record.number,
        what: '2 of E2E-VITC',
        order: sale!.orderNumber,
        names: 'E2E Owner',
      }),
    ),
  ).toBeVisible();
  await counter.dispose();
});

test('a record’s Sales reported, a sale: its page, its line naming this record; Back, the record’s page (row 13)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.vitamin, quantity: '4' },
  ]);
  const sale = await reportSold(api, record, [
    { quantity: '1', unitPrice: '5.50' },
  ]);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);

  await page
    .getByRole('region', { name: saidOn('en', 'loans.sales.title') })
    .getByRole('link', { name: sale.orderNumber })
    .click();
  await expect(page).toHaveURL(new RegExp(`/orders/${sale.orderId}`));
  await expect(page.getByRole('link', { name: record.number })).toBeVisible();
  await expect(
    page.getByText(
      saidOn('en', 'orders.subtitle.reportedFrom', {
        kind: 'consignment',
        number: record.number,
      }),
    ),
  ).toBeVisible();

  await page.goBack();
  await expect(titleOf(page, record.number)).toBeVisible();
});

test('a reported sale’s page, its shipment: no Void while its invoice stands; with the draft deleted, Void asks why, and the goods are with the store again, Sold back down, the sale cancelled and Free as before the report (row 14)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.vitamin, quantity: '4' },
  ]);
  const sale = await reportSold(api, record, [
    { quantity: '3', unitPrice: '5.50' },
  ]);
  await signInAs(page, api);
  await page.goto(`/orders/${sale.orderId}?tab=shipments`);

  // The invoice is deleted or voided first (ADR-046): Void is not offered.
  await expect(page.getByRole('link', { name: 'Draft invoice' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Void', exact: true }),
  ).toHaveCount(0);

  const deleted = await api.delete(`/v1/invoices/${sale.invoiceId}`);
  expect(deleted.ok(), await deleted.text()).toBeTruthy();
  await page.reload();
  await page.getByRole('button', { name: 'Void', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Void this shipment' });
  await dialog.getByRole('textbox', { name: 'Why' }).fill('Store miscounted');
  await dialog.getByRole('button', { name: 'Void shipment' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Voided', { exact: true })).toBeVisible();

  const read = await lentRecord(api, record.id);
  expect(read.status).toBe('lent');
  expect(read.lines[0]).toMatchObject({
    sold: '0.0000',
    stillWithThem: '4.0000',
  });
  // Back at the store's place, and its sale cancelled, so nothing holds
  // the goods: on hand and free as before the report (CS12a).
  expect(await figures(api, scene.vitamin)).toEqual({
    onHand: '20.0000',
    free: '16.0000',
  });
  const order = await created<{ status: string }>(
    await api.get(`/v1/orders/${sale.orderId}`),
  );
  expect(order.status).toBe('cancelled');
});

test('a record on consignment, Take back…: each line still with them, Sold counted, focus on the first quantity; Escape or Cancel, focus on Take back… (row 15)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.vitamin, quantity: '4' },
    { product: scene.caps, quantity: '10' },
  ]);
  await reportSold(api, record, [{ quantity: '1', unitPrice: '5.50' }]);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);

  const open = page.getByRole('button', { name: 'Take back…' });
  for (const leave of ['Escape', 'Cancel'] as const) {
    await open.click();
    const dialog = page.getByRole('dialog', {
      name: `Take back · ${record.number}`,
    });
    const quantities = dialog.getByRole('textbox', {
      name: 'How many are back',
    });
    await expect(quantities).toHaveCount(2);
    await expect(quantities.first()).toBeFocused();
    await expect(dialog).toContainText('lot VC-0410 · 3 still with them');
    await expect(dialog).toContainText('E2E-CAP · 10 still with them');
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  }
});

test('a record on consignment’s More, then Close what will not come back…: the lent record’s dialog with one line more, goods the store pays for are reported sold; Escape or Cancel, the page (row 16)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.vitamin, quantity: '4' },
  ]);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  const title = titleOf(page, record.number);
  await expect(title).toBeVisible();

  for (const leave of ['Escape', 'Cancel'] as const) {
    await fromMore(page, 'Close what will not come back…');
    const dialog = page.getByRole('dialog', {
      name: `Close what will not come back · ${record.number}`,
    });
    await expect(
      dialog.getByRole('textbox', { name: 'How many will not come back' }),
    ).toBeFocused();
    await expect(
      dialog.getByText(saidOn('en', 'loans.close.storePays')),
    ).toBeVisible();
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(title).toBeVisible();
  }
  expect((await lentRecord(api, record.id)).lines[0]!.closed).toBe('0.0000');
});

test('a record on consignment’s Print opens its paper, the statement once anything is sold, in a new tab (row 17)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.vitamin, quantity: '4' },
  ]);
  await reportSold(api, record, [{ quantity: '1', unitPrice: '5.50' }]);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  await expect(titleOf(page, record.number)).toBeVisible();

  const opened = page.waitForEvent('popup');
  const asked = page
    .context()
    .waitForEvent('request', (request) =>
      request.url().includes(`/lent-records/${record.id}/pdf`),
    );
  await page.getByRole('link', { name: 'Print', exact: true }).click();
  const tab = await opened;

  const pdf = await asked;
  expect(new URL(pdf.url()).searchParams.get('locale')).toBe('en');
  const file = await page.request.get(pdf.url());
  expect(file.status()).toBe(200);
  expect(file.headers()['content-type']).toContain('application/pdf');
  await tab.close();
});

test('On consignment, Late: the records past their day, the longest first, the address keeping the filter (row 18)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const twoLate = await atStore(api, scene, [
    { product: scene.caps, quantity: '2' },
  ]);
  const fiveLate = await atStore(api, scene, [
    { product: scene.caps, quantity: '5' },
  ]);
  const onTime = await atStore(api, scene, [
    { product: scene.caps, quantity: '1' },
  ]);
  await lateInDatabase(twoLate, 'lent', 2);
  await lateInDatabase(fiveLate, 'lent', 5);
  await signInAs(page, api);
  await page.goto('/lent-records?tab=consignment');
  await expect(recordLinks(page)).toHaveCount(3);

  await quick(page, 'Late').click();
  await expect(page).toHaveURL(/[?&]status=late\b/);
  await expect(page).toHaveURL(/[?&]tab=consignment\b/);
  await expect(recordLinks(page)).toHaveText([fiveLate.number, twoLate.number]);
  await expect(page.getByRole('link', { name: onTime.number })).toHaveCount(0);

  // The address keeps it: read again, Late still chosen.
  await page.reload();
  await expect(quick(page, 'Late')).toHaveAttribute('aria-pressed', 'true');
  await expect(recordLinks(page)).toHaveText([fiveLate.number, twoLate.number]);
});

test('On consignment, a row: the record’s page; Back, the list as it was, focus on that row (row 19)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const first = await consign(api, scene.store, [
    { product: scene.caps, quantity: '2' },
  ]);
  const second = await consign(api, scene.store, [
    { product: scene.vitamin, quantity: '3' },
  ]);
  await signInAs(page, api);
  await page.goto('/lent-records?tab=consignment');
  await expect(recordLinks(page)).toHaveCount(2);

  await page.getByRole('link', { name: second.number }).click();
  await expect(titleOf(page, second.number)).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/lent-records\?tab=consignment$/);
  await expect(page.getByRole('link', { name: first.number })).toBeVisible();
  await expect(page.getByRole('link', { name: second.number })).toBeFocused();
});

test('Home, what is late, its line for consignment records: On consignment with Late chosen; Back, Home (row 20)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const late = await atStore(api, scene, [
    { product: scene.caps, quantity: '2' },
  ]);
  await lateInDatabase(late, 'lent', 3);
  await signInAs(page, api);
  await page.goto('/');

  await page
    .getByRole('region', { name: '1 thing needs you now' })
    .getByRole('link', { name: '1 consignment record past its report day' })
    .click();
  await expect(page).toHaveURL(/[?&]status=late\b/);
  await expect(page).toHaveURL(/[?&]tab=consignment\b/);
  await expect(quick(page, 'Late')).toHaveAttribute('aria-pressed', 'true');
  await expect(recordLinks(page)).toHaveText([late.number]);

  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole('region', { name: '1 thing needs you now' }),
  ).toBeVisible();
});

/**
 * Take a return opened on a sale's page, Put it in's list open: its
 * places listed once Main, a shelf of ours, is among them.
 */
async function putItInOpened(page: Page, orderId: string) {
  await page.goto(`/orders/${orderId}`);
  await page.getByRole('button', { name: 'Take a return' }).click();
  const dialog = page.getByRole('dialog', { name: 'Take a return' });
  const putIn = dialog.getByRole('combobox', { name: /^Put it in/ });
  await putIn.click();
  await expect(
    page.getByRole('listbox').getByRole('option', { name: /Main/ }),
  ).toBeVisible();
  return { dialog, putIn };
}

/** Any option of the open list naming the store. */
const storeOptions = (page: Page) =>
  page.getByRole('listbox').getByRole('option', { name: /Harbour Health/ });

test('a reported sale, returned by its customer while its record is open: Take a return offers the store by its record, the goods go back to it, Sold falls and Still with them rises, the record’s Movements lists the return, and the invoice is credited for them (R6; CE6)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.caps, quantity: '8' },
  ]);
  // Sold 6, so 2 still with them.
  const sale = await reportSold(api, record, [
    { quantity: '6', unitPrice: '5.50' },
  ]);
  // The draft taxed and issued, as a credit note needs (ADR-046): the
  // seller's address and tax number, and the store's billing address,
  // first, which every invoice prints.
  const address = await api.put('/v1/organization/address', {
    data: { line1: '100 Main St', city: 'Vancouver', country: 'CA' },
  });
  expect(address.ok(), await address.text()).toBeTruthy();
  await created(
    await api.post(`/v1/partners/${scene.store.id}/addresses`, {
      data: {
        line1: '8 Harbour Rd',
        city: 'Vancouver',
        country: 'CA',
        isBilling: true,
      },
    }),
  );
  const taxNumber = await api.patch('/v1/organization', {
    data: { taxRegistrationNumber: '123456789 RT0001' },
  });
  expect(taxNumber.ok(), await taxNumber.text()).toBeTruthy();
  const { taxCode } = await created<{ taxCode: { id: string } }>(
    await api.post('/v1/tax-codes', {
      data: { name: 'GST', components: [{ name: 'GST', rate: '5' }] },
    }),
  );
  const taxed = await api.patch(`/v1/invoices/${sale.invoiceId}`, {
    data: { taxCodeId: taxCode.id },
  });
  expect(taxed.ok(), await taxed.text()).toBeTruthy();
  await created(
    await api.post(`/v1/invoices/${sale.invoiceId}/issue`, {
      data: { invoiceDate: daysFromNow(-1) },
    }),
  );
  await signInAs(page, api);

  // The store last, by its record, never its place (CE6).
  const { dialog, putIn } = await putItInOpened(page, sale.orderId);
  const toStore = saidOn('en', 'orders.return.withStore', {
    store: 'Harbour Health',
    number: record.number,
  });
  await expect(page.getByRole('listbox').getByRole('option')).toHaveText([
    /Main/,
    toStore,
  ]);
  await choose(page, putIn, toStore);
  await dialog.getByLabel('Return E2E-CAP').fill('1');
  await dialog.getByRole('button', { name: 'Receive return' }).click();
  await expect(dialog).toBeHidden();

  // Back at the store's place: on hand rises by 1, free as it was.
  expect(await figures(api, scene.caps)).toEqual({
    onHand: '45.0000',
    free: '42.0000',
  });

  // The record's page: Sent, Sold, Back, Closed, Still with them.
  await page.goto(`/lent-records/${record.id}`);
  await expect(titleOf(page, record.number)).toBeVisible();
  await expect(
    page
      .getByRole('table', { name: 'What is on consignment' })
      .getByRole('row')
      .filter({ hasText: 'E2E-CAP' })
      .getByRole('cell'),
  ).toHaveText([/E2E-CAP/, /.*/, '8', '5', '0', '0', '3']);

  // The record's Movements, by its address: the return's row, into the
  // store's place (CS28a).
  await page.goto(`/movements?lentRecordId=${record.id}`);
  await expect(
    page.getByRole('button', {
      name: `Remove filter: Consignment record: ${record.number}`,
    }),
  ).toBeVisible();
  const returned = page.getByRole('row').filter({ hasText: 'Returned' });
  await expect(returned).toHaveCount(1);
  await expect(returned).toContainText('Harbour Health');

  await page.goto(`/invoices/${sale.invoiceId}`);
  await page.getByRole('button', { name: 'Credit', exact: true }).click();
  const credit = page.getByRole('dialog');
  await credit.getByLabel('Credit quantity for E2E-CAP').fill('1');
  await credit.getByLabel('Reason').fill('Returned by its customer');
  await credit.getByRole('button', { name: 'Issue credit note' }).click();
  await expect(credit).toBeHidden();
  await expect(page.getByRole('link', { name: 'CN-000001' })).toBeVisible();
});

test('a sale to the same store reported from no record: Take a return offers no place naming the store, though a record of it is open (CE6)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  await atStore(api, scene, [{ product: scene.caps, quantity: '8' }]);
  // An ordinary sale to the store, shipped from Main.
  const order = await orderOf(api, scene.store, 'sale', scene.caps, '3');
  const { lines } = await created<{ lines: { id: string }[] }>(
    await api.get(`/v1/orders/${order.id}`),
  );
  await created(
    await api.post(`/v1/orders/${order.id}/shipments`, {
      data: {
        fromLocationId: scene.main.id,
        lines: [{ lineId: lines[0]!.id, quantity: '3' }],
      },
    }),
  );
  await signInAs(page, api);

  await putItInOpened(page, order.id);
  await expect(storeOptions(page)).toHaveCount(0);
});

test('a sale reported from a record since closed: Take a return offers no place naming the store, the goods land on a shelf of ours and the record stays closed (CE13)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await storeScene(api);
  const record = await atStore(api, scene, [
    { product: scene.caps, quantity: '8' },
  ]);
  // All 8 sold: the record closes at the report.
  const sale = await reportSold(api, record, [
    { quantity: '8', unitPrice: '5.50' },
  ]);
  expect(sale.recordClosed).toBe(true);
  await signInAs(page, api);

  const { dialog, putIn } = await putItInOpened(page, sale.orderId);
  await expect(storeOptions(page)).toHaveCount(0);
  await choose(page, putIn, /Main/);
  await dialog.getByLabel('Return E2E-CAP').fill('2');
  await dialog.getByRole('button', { name: 'Receive return' }).click();
  await expect(dialog).toBeHidden();

  // On a shelf of ours, free again; the record as it was.
  expect(await figures(api, scene.caps)).toEqual({
    onHand: '44.0000',
    free: '44.0000',
  });
  const read = await lentRecord(api, record.id);
  expect(read.status).toBe('closed');
  expect(read.lines[0]).toMatchObject({
    sold: '8.0000',
    stillWithThem: '0.0000',
  });
});
