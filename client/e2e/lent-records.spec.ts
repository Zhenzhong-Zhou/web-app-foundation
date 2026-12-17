import type { APIRequestContext, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import {
  created,
  createLocation,
  createPartner,
  createProduct,
  daysFromNow,
  type SeededProduct,
  signInAs,
} from './support/api';
import {
  handOver,
  lateInDatabase,
  lend,
  lendScene,
  lentRecord,
  takeBack,
} from './support/loans';
import { saidBy, saidOn } from './support/said';
import { receive } from './support/stock';

/**
 * A lent record through the browser (ADR-099, R2 to R6, R9): rows 1 to 17
 * of the ADR's interaction table, each a test named for its row, from
 * Lend… to Print; then the behaviours decided since, which the as-built
 * adds to the table: Hand over's proposal leaving out a lot that expires
 * before the day back and proposing short where too few last (S6a, S8a,
 * S11a), Move the day's amber line (S12a), and Raise and hand over now
 * (Q4b). Row 2's other way in, a
 * lot's page, is lend-from-a-lot.spec.ts's. Seeded through the API;
 * freshOrg, since numbers are read from LN-000001 and figures from the
 * organization's own stock.
 */

/** The record's title, where its page begins and lands. */
const titleOf = (page: Page, number: string) =>
  page.getByRole('heading', { level: 1, name: number });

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

test('Lent and borrowed, Lent, Lend…: the dialog empty, focus on Held by; Escape or Cancel, the list, focus on Lend… (row 1)', async ({
  page,
  freshOrg,
}) => {
  await signInAs(page, freshOrg.api);
  await page.goto('/lent-records');

  // The header's, before the empty list's own.
  const open = page.getByRole('button', { name: 'Lend…' }).first();
  for (const leave of ['Escape', 'Cancel'] as const) {
    await open.click();
    const lend = page.getByRole('dialog', { name: 'Lend' });
    await expect(
      lend.getByRole('radio', { name: 'A customer or supplier' }),
    ).toBeFocused();
    await expect(
      lend.getByRole('combobox', { name: 'Customer or supplier' }),
    ).toHaveValue('');
    await expect(lend.getByRole('combobox', { name: 'Item' })).toHaveValue('');
    await expect(lend.getByRole('textbox', { name: 'Quantity' })).toHaveValue(
      '',
    );
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await lend.getByRole('button', { name: 'Cancel' }).click();
    await expect(lend).toBeHidden();
    await expect(page).toHaveURL(/\/lent-records$/);
    await expect(open).toBeFocused();
  }
});

test('Lend, the item list opened upward in a short window: it stops above Item’s label (review 27, K24)', async ({
  page,
  freshOrg,
}) => {
  await lendScene(freshOrg.api);
  await page.setViewportSize({ width: 1280, height: 640 });
  await signInAs(page, freshOrg.api);
  await page.goto('/lent-records');
  await page.getByRole('button', { name: 'Lend…' }).first().click();
  const lend = page.getByRole('dialog', { name: 'Lend' });

  const item = lend.getByRole('combobox', { name: 'Item' });
  await item.scrollIntoViewIfNeeded();
  await item.click();
  const list = page.locator('.MuiAutocomplete-popper');
  await expect(list.getByRole('option').first()).toBeVisible();
  // Placed, then measured: the popper's own word for where it opened.
  await expect(list).toHaveAttribute('data-popper-placement', /^top/);
  const label = lend.locator('label', { hasText: /^Item/ });
  await expect(label).toHaveAttribute('data-shrink', 'true');
  // Floated above the field once its 200 ms move ends.
  const fieldTop = (await item.boundingBox())!.y;
  await expect
    .poll(async () => (await label.boundingBox())!.y < fieldTop - 8)
    .toBe(true);
  const [listBox, labelBox] = [
    (await list.boundingBox())!,
    (await label.boundingBox())!,
  ];
  expect(listBox.y + listBox.height).toBeLessThanOrEqual(labelBox.y + 0.5);
});

test('a Stock row’s Actions, Lend…: the item filled in, focus on Held by; Cancel, Stock and its row (row 2)', async ({
  page,
  freshOrg,
}) => {
  await lendScene(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await page.goto('/inventory?search=E2E-CAP');

  // A place's row, where its Actions offer what moves its goods.
  await page
    .getByRole('button', { name: /: show where E2E Bottle caps is$/ })
    .click();
  // Found by the place's name: a link to Movements at the place (#853),
  // named by what it shows (K28).
  const row = page
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: 'Main', exact: true }) });
  await row.getByRole('button', { name: /^Actions for / }).click();
  await page.getByRole('menuitem', { name: 'Lend…' }).click();

  const lend = page.getByRole('dialog', { name: 'Lend' });
  await expect(
    lend.getByRole('radio', { name: 'A customer or supplier' }),
  ).toBeFocused();
  await expect(lend.getByRole('combobox', { name: 'Item' })).toHaveValue(
    /E2E-CAP/,
  );
  await lend.getByRole('button', { name: 'Cancel' }).click();
  await expect(lend).toBeHidden();
  // Stock as it was, the code still open at its row.
  await expect(page).toHaveURL(/\/inventory\?search=E2E-CAP&open=/);
  await expect(row).toBeVisible();
});

test('Lend, Raise: the record’s page with its number, focus on its title, nothing moved; Back, the list (row 3)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  await signInAs(page, api);
  await page.goto('/lent-records');
  await page.getByRole('button', { name: 'Lend…' }).first().click();

  const lend = page.getByRole('dialog', { name: 'Lend' });
  await lend.getByRole('combobox', { name: 'Customer or supplier' }).click();
  await page.getByRole('option', { name: /Pacific Labs/ }).click();
  await lend.getByRole('combobox', { name: 'Why' }).click();
  await page.getByRole('option', { name: 'To try or use' }).click();
  await lend.getByLabel(/^Expected back/).fill(daysFromNow(30));
  await lend.getByRole('combobox', { name: 'Item' }).click();
  await page.getByRole('option', { name: /E2E-VITC/ }).click();
  await lend.getByRole('textbox', { name: 'Quantity' }).fill('4');
  await lend.getByRole('button', { name: 'Raise', exact: true }).click();

  await expect(lend).toBeHidden();
  await expect(titleOf(page, 'LN-000001')).toBeFocused();
  await expect(
    page.getByText(saidOn('en', 'loans.lend.raised', { number: 'LN-000001' })),
  ).toBeVisible();
  await expect(page.getByText('To hand over').first()).toBeVisible();
  // Nothing has moved: on hand and free as they were.
  expect(await figures(api, scene.vitamin)).toEqual({
    onHand: '20.0000',
    free: '20.0000',
  });

  await page.goBack();
  await expect(page).toHaveURL(/\/lent-records$/);
  await expect(page.getByRole('link', { name: 'LN-000001' })).toBeVisible();
});

test('Lend, more than is free now: one amber line under the quantity, and Raise still raises it (row 4)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  await lendScene(api);
  await signInAs(page, api);
  await page.goto('/lent-records');
  await page.getByRole('button', { name: 'Lend…' }).first().click();

  const lend = page.getByRole('dialog', { name: 'Lend' });
  await lend.getByRole('combobox', { name: 'Customer or supplier' }).click();
  await page.getByRole('option', { name: /Pacific Labs/ }).click();
  await lend.getByRole('combobox', { name: 'Why' }).click();
  await page.getByRole('option', { name: 'For a show' }).click();
  await lend.getByLabel(/^Expected back/).fill(daysFromNow(30));
  await lend.getByRole('combobox', { name: 'Item' }).click();
  await page.getByRole('option', { name: /E2E-VITC/ }).click();
  const quantity = lend.getByRole('textbox', { name: 'Quantity' });
  await quantity.fill('25');

  const over = saidOn('en', 'loans.lend.moreThanFree', {
    free: '20 each',
    sku: 'E2E-VITC',
  });
  await expect(lend.getByRole('alert')).toHaveText(over);
  // Said with the quantity, as a reader of the field hears it.
  await expect(quantity).toHaveAccessibleDescription(over);

  await lend.getByRole('button', { name: 'Raise', exact: true }).click();
  await expect(titleOf(page, 'LN-000001')).toBeFocused();
});

test('Lend, a day already past, an item twice, a retired partner: each refused at its field, focus on it, nothing saved (row 5)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  await lendScene(api);
  const retired = await createPartner(api, { name: 'Harbour Retired' });
  const retiring = await api.patch(`/v1/partners/${retired.id}`, {
    data: { isActive: false },
  });
  expect(retiring.ok(), await retiring.text()).toBeTruthy();
  await signInAs(page, api);
  await page.goto('/lent-records');
  await page.getByRole('button', { name: 'Lend…' }).first().click();

  const lend = page.getByRole('dialog', { name: 'Lend' });
  // A retired partner is never offered (ADR-026).
  await lend.getByRole('combobox', { name: 'Customer or supplier' }).click();
  await expect(
    page.getByRole('option', { name: /Pacific Labs/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('option', { name: /Harbour Retired/ }),
  ).toHaveCount(0);
  await page.getByRole('option', { name: /Pacific Labs/ }).click();
  await lend.getByRole('combobox', { name: 'Why' }).click();
  await page.getByRole('option', { name: 'For repair' }).click();
  await lend.getByRole('combobox', { name: 'Item' }).click();
  await page.getByRole('option', { name: /E2E-VITC/ }).click();
  await lend.getByRole('textbox', { name: 'Quantity' }).fill('2');

  // A day already past, three days back whatever the organization's zone.
  const day = lend.getByLabel(/^Expected back/);
  await day.fill(daysFromNow(-3));
  await lend.getByRole('button', { name: 'Raise', exact: true }).click();
  await expect(
    lend.getByText(saidOn('en', 'loans.lend.dayPast')),
  ).toBeVisible();
  await expect(day).toBeFocused();

  // The same item on a second line.
  await day.fill(daysFromNow(30));
  await lend.getByRole('button', { name: 'Add another item' }).click();
  const second = lend.getByRole('combobox', { name: 'Item' }).nth(1);
  await second.click();
  await page.getByRole('option', { name: /E2E-VITC/ }).click();
  await lend.getByRole('textbox', { name: 'Quantity' }).nth(1).fill('1');
  await lend.getByRole('button', { name: 'Raise', exact: true }).click();
  await expect(
    lend.getByText(saidOn('en', 'loans.lend.itemTwice', { sku: 'E2E-VITC' })),
  ).toBeVisible();
  await expect(second).toBeFocused();

  // Nothing was saved.
  await expect(lend).toBeVisible();
  const { counts } = await created<{ counts: { all: number } }>(
    await api.get('/v1/lent-records'),
  );
  expect(counts.all).toBe(0);
});

test('a record to hand over, Hand over…: each line’s lots and shelves proposed, focus on Take from; Escape or Cancel, focus on Hand over… (row 6)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await lend(api, scene.partner, [
    { product: scene.vitamin, quantity: '4' },
    { product: scene.caps, quantity: '10' },
  ]);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);

  const open = page.getByRole('button', { name: 'Hand over…' });
  for (const leave of ['Escape', 'Cancel'] as const) {
    await open.click();
    const dialog = page.getByRole('dialog', {
      name: `Hand over · ${record.number}`,
    });
    await expect(
      dialog.getByRole('combobox', { name: 'Take from' }),
    ).toBeFocused();
    await expect(
      dialog.getByRole('combobox', { name: 'Take from' }),
    ).toContainText('Main');
    // Each line's lot and shelf, proposed.
    const rows = dialog.getByRole('row');
    await expect(rows.filter({ hasText: 'VC-0410' })).toContainText('Main');
    await expect(
      rows.filter({ hasText: 'VC-0410' }).getByRole('cell').last(),
    ).toHaveText('4');
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  }
});

test('Hand over: each lot moves to the holder’s place, the record reads Lent, on hand and free as R1 says; Back, the list (row 7)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  await signInAs(page, api);
  await page.goto('/lent-records');
  const record = await lend(api, scene.partner, [
    { product: scene.vitamin, quantity: '4' },
  ]);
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
  await expect(page.getByText('Lent', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Dana Ruiz').first()).toBeVisible();

  // Still the organization's: on hand as it was, free lower by 4 (R1).
  expect(await figures(api, scene.vitamin)).toEqual({
    onHand: '20.0000',
    free: '16.0000',
  });
  const read = await lentRecord(api, record.id);
  expect(read.status).toBe('lent');
  expect(read.lines[0]!.stillWithThem).toBe('4.0000');

  await page.goBack();
  await expect(page).toHaveURL(/\/lent-records$/);
});

test('Hand over with less on the shelf than the line: refused at that line, saying how much can go, focus on it, nothing moved (row 8)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await lend(api, scene.partner, [
    { product: scene.caps, quantity: '60' },
  ]);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  await page.getByRole('button', { name: 'Hand over…' }).click();

  const dialog = page.getByRole('dialog', {
    name: `Hand over · ${record.number}`,
  });
  const line = dialog.getByRole('heading', { level: 3, name: /E2E-CAP/ });
  await expect(line).toBeVisible();
  await dialog.getByRole('button', { name: 'Hand over' }).click();

  const refusal = saidOn('en', 'loans.handOver.tooFewThere', {
    sku: 'E2E-CAP',
    short: '10',
    now: 'no',
  });
  // The amber line it read before, and now the refusal at that line.
  await expect(dialog.getByText(refusal)).toHaveCount(2);
  await expect(line).toBeFocused();
  await expect(dialog).toBeVisible();

  expect((await lentRecord(api, record.id)).status).toBe('to_hand_over');
  expect(await figures(api, scene.caps)).toEqual({
    onHand: '50.0000',
    free: '50.0000',
  });
});

test('a lent record’s More, then Undo hand-over: asks why, each lot back on its shelf, To hand over again (row 9)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.vitamin, quantity: '4' }]),
    scene.main,
  );
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  const title = titleOf(page, record.number);
  await expect(title).toBeVisible();

  await fromMore(page, 'Undo hand-over');
  const dialog = page.getByRole('dialog', {
    name: `Undo hand-over · ${record.number}`,
  });
  await dialog.getByRole('button', { name: 'Undo hand-over' }).click();
  await expect(
    dialog.getByText(saidOn('en', 'loans.undo.reasonMissing')),
  ).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Why' }).fill('Handed over twice');
  await dialog.getByRole('button', { name: 'Undo hand-over' }).click();

  await expect(dialog).toBeHidden();
  await expect(title).toBeFocused();
  await expect(page.getByRole('button', { name: 'Hand over…' })).toBeVisible();
  expect((await lentRecord(api, record.id)).status).toBe('to_hand_over');
  expect(await figures(api, scene.vitamin)).toEqual({
    onHand: '20.0000',
    free: '20.0000',
  });
});

test('a lent record, Take back…: each line still with them, focus on the first quantity; Escape or Cancel, focus on Take back… (row 10)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await handOver(
    api,
    await lend(api, scene.partner, [
      { product: scene.vitamin, quantity: '4' },
      { product: scene.caps, quantity: '10' },
    ]),
    scene.main,
  );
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
    await expect(dialog).toContainText('lot VC-0410 · 4 still with them');
    await expect(dialog).toContainText('E2E-CAP · 10 still with them');
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
  }
});

test('Take back: the goods on the shelf named, the figures changed; at none still with them the record closes (row 11)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.vitamin, quantity: '4' }]),
    scene.main,
  );
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  const title = titleOf(page, record.number);
  const dialog = page.getByRole('dialog', {
    name: `Take back · ${record.number}`,
  });

  // 3 of 4 back to Main, the shelf they left: Partly back.
  await page.getByRole('button', { name: 'Take back…' }).click();
  await expect(dialog.getByRole('combobox', { name: 'Put it' })).toContainText(
    'Main',
  );
  await dialog.getByRole('textbox', { name: 'How many are back' }).fill('3');
  await dialog.getByRole('button', { name: 'Take back' }).click();
  await expect(dialog).toBeHidden();
  await expect(title).toBeFocused();
  await expect(page.getByText('Partly back').first()).toBeVisible();
  let read = await lentRecord(api, record.id);
  expect([read.lines[0]!.back, read.lines[0]!.stillWithThem]).toEqual([
    '3.0000',
    '1.0000',
  ]);
  expect((await figures(api, scene.vitamin)).free).toBe('19.0000');

  // The last 1: none still with them, the record closes.
  await page.getByRole('button', { name: 'Take back…' }).click();
  await dialog.getByRole('textbox', { name: 'How many are back' }).fill('1');
  await dialog.getByRole('button', { name: 'Take back' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible();
  read = await lentRecord(api, record.id);
  expect(read.status).toBe('closed');
  expect(await figures(api, scene.vitamin)).toEqual({
    onHand: '20.0000',
    free: '20.0000',
  });
});

test('Take back more than is still with them: refused at that quantity, saying how many are, focus on it, nothing moved (row 12)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.vitamin, quantity: '4' }]),
    scene.main,
  );
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  await page.getByRole('button', { name: 'Take back…' }).click();

  const dialog = page.getByRole('dialog', {
    name: `Take back · ${record.number}`,
  });
  const quantity = dialog.getByRole('textbox', { name: 'How many are back' });
  await quantity.fill('5');
  await dialog.getByRole('button', { name: 'Take back' }).click();
  await expect(
    dialog.getByText(
      saidOn('en', 'loans.takeBack.onlyWithThem', { count: '4' }),
    ),
  ).toBeVisible();
  await expect(quantity).toBeFocused();
  expect((await lentRecord(api, record.id)).lines[0]!.back).toBe('0.0000');
});

test('a lent record’s More, then Undo the last take-back: asks why, its goods with the holder again, the figures as before (row 13)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.vitamin, quantity: '4' }]),
    scene.main,
  );
  await takeBack(api, record, '3', scene.main);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  const title = titleOf(page, record.number);
  await expect(page.getByText('Partly back').first()).toBeVisible();

  await fromMore(page, /^Undo the last take-back/);
  const dialog = page.getByRole('dialog', {
    name: `Undo the last take-back · ${record.number}`,
  });
  await expect(dialog).toContainText('3 of VC-0410');
  await dialog.getByRole('textbox', { name: 'Why' }).fill('Counted wrong');
  await dialog.getByRole('button', { name: 'Undo the last take-back' }).click();

  await expect(dialog).toBeHidden();
  await expect(title).toBeFocused();
  const read = await lentRecord(api, record.id);
  expect([
    read.status,
    read.lines[0]!.back,
    read.lines[0]!.stillWithThem,
  ]).toEqual(['lent', '0.0000', '4.0000']);
  expect((await figures(api, scene.vitamin)).free).toBe('16.0000');
});

test('a lent record’s More, then Close what will not come back…: lost or damaged, or handed out, with a note; Escape or Cancel, the page (row 14)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.vitamin, quantity: '4' }]),
    scene.main,
  );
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
    for (const outcome of [
      'Lost, written off',
      'Damaged, written off',
      'Handed out, as a sample',
    ]) {
      await expect(dialog.getByRole('radio', { name: outcome })).toBeVisible();
    }
    await expect(
      dialog.getByRole('textbox', { name: 'What happened' }),
    ).toBeVisible();
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(title).toBeVisible();
  }
  expect((await lentRecord(api, record.id)).lines[0]!.closed).toBe('0.0000');
});

test('Close: the rest leaves stock at its cost; at none still with them the record closes (row 15)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.vitamin, quantity: '4' }]),
    scene.main,
  );
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  const title = titleOf(page, record.number);
  const dialog = page.getByRole('dialog', {
    name: `Close what will not come back · ${record.number}`,
  });

  // 1 lost: out of stock, 3 still with them.
  await fromMore(page, 'Close what will not come back…');
  await dialog
    .getByRole('textbox', { name: 'How many will not come back' })
    .fill('1');
  await dialog.getByRole('radio', { name: 'Lost, written off' }).check();
  await dialog
    .getByRole('textbox', { name: 'What happened' })
    .fill('Lost in transit');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(title).toBeFocused();
  let read = await lentRecord(api, record.id);
  expect([
    read.status,
    read.lines[0]!.closed,
    read.lines[0]!.stillWithThem,
  ]).toEqual(['lent', '1.0000', '3.0000']);
  expect((await figures(api, scene.vitamin)).onHand).toBe('19.0000');

  // The other 3 handed out at the show: none with them, closed.
  await fromMore(page, 'Close what will not come back…');
  await dialog
    .getByRole('textbox', { name: 'How many will not come back' })
    .fill('3');
  await dialog.getByRole('radio', { name: 'Handed out, as a sample' }).check();
  await dialog
    .getByRole('textbox', { name: 'What happened' })
    .fill('Given away at the show');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Closed', { exact: true }).first()).toBeVisible();
  read = await lentRecord(api, record.id);
  expect(read.status).toBe('closed');
  expect(await figures(api, scene.vitamin)).toEqual({
    onHand: '16.0000',
    free: '16.0000',
  });
});

test('a late record’s More, then Move the day…: the new day and why, History gains a line, the late chip read again; Cancel, the page (row 16)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.vitamin, quantity: '4' }]),
    scene.main,
  );
  await lateInDatabase(record, 'lent', 3);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  const title = titleOf(page, record.number);
  await expect(page.getByText(/^\d+ days late$/).first()).toBeVisible();

  const dialog = page.getByRole('dialog', {
    name: `Move the day · ${record.number}`,
  });
  // Cancel: the page as it was.
  await fromMore(page, 'Move the day…');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/^\d+ days late$/).first()).toBeVisible();

  const day = daysFromNow(14);
  await fromMore(page, 'Move the day…');
  await dialog.getByLabel(/New day expected back/).fill(day);
  await dialog
    .getByRole('textbox', { name: 'Why' })
    .fill('The trial runs longer');
  await dialog.getByRole('button', { name: 'Move the day' }).click();
  await expect(dialog).toBeHidden();
  await expect(title).toBeFocused();

  await expect(page.getByText(/^\d+ days late$/)).toHaveCount(0);
  await expect(
    page.getByText(saidOn('en', 'loans.list.moved', { times: 1 })),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'History' })).toContainText(
    `to ${dayWords(day)}: “The trial runs longer”`,
  );
});

test('a lent record’s Print opens the paper in a new tab (row 17)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await lend(api, scene.partner, [
    { product: scene.vitamin, quantity: '4' },
  ]);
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

test('Hand over leaves out a lot that expires before the day back, naming it, and proposes the line short where too few last; chosen by hand, it goes with its amber line (S6a, S8a, S11a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const partner = await createPartner(api, { name: 'Pacific Labs' });
  const main = await createLocation(api, { name: 'Main' });
  const vitamin = await createProduct(api, {
    name: 'E2E Vitamin C',
    sku: 'E2E-VITC',
    tracksLots: true,
  });
  const soon = daysFromNow(10);
  await receive(api, vitamin, main, '5', { code: 'VC-SOON', expiresAt: soon });
  await receive(api, vitamin, main, '4', {
    code: 'VC-LAST',
    expiresAt: daysFromNow(400),
  });
  const due = daysFromNow(30);
  const record = await lend(
    api,
    partner,
    [{ product: vitamin, quantity: '6' }],
    due,
  );
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  await page.getByRole('button', { name: 'Hand over…' }).click();

  const dialog = page.getByRole('dialog', {
    name: `Hand over · ${record.number}`,
  });
  // VC-SOON is left out and named; VC-LAST proposed, the line short.
  const rows = dialog.getByRole('row');
  await expect(rows.filter({ hasText: 'VC-LAST' })).toHaveCount(1);
  await expect(rows.filter({ hasText: 'VC-SOON' })).toHaveCount(0);
  await expect(
    dialog.getByText(
      saidOn('en', 'loans.handOver.notProposed', {
        lot: 'VC-SOON',
        date: dayWords(soon),
        due: dayWords(due),
      }),
    ),
  ).toBeVisible();
  const short = saidOn('en', 'loans.handOver.tooFewLast', {
    count: '4',
    quantity: '6',
    due: dayWords(due),
    rest: '2',
  });
  await expect(dialog.getByText(short).first()).toBeVisible();

  // Hand over stays once and whole: refused until the rest is chosen.
  await dialog.getByRole('button', { name: 'Hand over' }).click();
  await expect(
    dialog.getByRole('heading', { level: 3, name: /E2E-VITC/ }),
  ).toBeFocused();
  expect((await lentRecord(api, record.id)).status).toBe('to_hand_over');

  // By hand, 2 of VC-SOON: its amber line, and it goes.
  await dialog.getByRole('button', { name: 'Choose the lots by hand' }).click();
  await dialog
    .getByRole('textbox', { name: 'Take VC-SOON from Main' })
    .fill('2');
  await expect(
    dialog.getByText(
      saidOn('en', 'loans.handOver.expiresBeforeDue', {
        lot: 'VC-SOON',
        date: dayWords(soon),
        due: dayWords(due),
      }),
    ),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Hand over' }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText(saidOn('en', 'loans.expiresBeforeDue')),
  ).toBeVisible();
  const read = await lentRecord(api, record.id);
  expect(read.status).toBe('lent');
  expect(
    read.lines[0]!.lots.map((lot) => [lot.lotCode, lot.quantity]).sort(),
  ).toEqual([
    ['VC-LAST', '4.0000'],
    ['VC-SOON', '2.0000'],
  ]);
});

test('Move the day…: a lot that expires before the new day is one amber line as soon as the day is chosen, and the day still moves (S12a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const partner = await createPartner(api, { name: 'Pacific Labs' });
  const main = await createLocation(api, { name: 'Main' });
  const vitamin = await createProduct(api, {
    name: 'E2E Vitamin C',
    sku: 'E2E-VITC',
    tracksLots: true,
  });
  const expires = daysFromNow(40);
  await receive(api, vitamin, main, '5', {
    code: 'VC-0402',
    expiresAt: expires,
  });
  const record = await handOver(
    api,
    await lend(api, partner, [{ product: vitamin, quantity: '3' }]),
    main,
  );
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  const title = titleOf(page, record.number);
  await expect(title).toBeVisible();

  await fromMore(page, 'Move the day…');
  const dialog = page.getByRole('dialog', {
    name: `Move the day · ${record.number}`,
  });
  const day = daysFromNow(60);
  await dialog.getByLabel(/New day expected back/).fill(day);
  const amber = saidOn('en', 'loans.moveDay.expiresBefore', {
    lot: 'VC-0402',
    date: dayWords(expires),
    due: dayWords(day),
  });
  await expect(dialog.getByText(amber)).toBeVisible();

  await dialog
    .getByRole('textbox', { name: 'Why' })
    .fill('The show is extended');
  await dialog.getByRole('button', { name: 'Move the day' }).click();
  await expect(dialog).toBeHidden();
  await expect(title).toBeFocused();
  // The record's line says so now, worked out from the new day.
  await expect(
    page.getByText(saidOn('en', 'loans.expiresBeforeDue')),
  ).toBeVisible();
});

/**
 * The Lend dialog filled for Pacific Labs, to try or use, one line. A test
 * that checks Expected back again passes the day it typed, computed once,
 * so a run crossing midnight UTC checks the same day (#908).
 */
async function fillLend(
  page: Page,
  sku: RegExp,
  quantity: string,
  expectedBack = daysFromNow(30),
) {
  const lend = page.getByRole('dialog', { name: 'Lend' });
  await lend.getByRole('combobox', { name: 'Customer or supplier' }).click();
  await page.getByRole('option', { name: /Pacific Labs/ }).click();
  await lend.getByRole('combobox', { name: 'Why' }).click();
  await page.getByRole('option', { name: 'To try or use' }).click();
  await lend.getByLabel(/^Expected back/).fill(expectedBack);
  await lend.getByRole('combobox', { name: 'Item' }).click();
  await page.getByRole('option', { name: sku }).click();
  await lend.getByRole('textbox', { name: 'Quantity' }).fill(quantity);
  return lend;
}

test('Lend, Raise and hand over now: the fields checked first; Hand over’s step for the lines held, focus on Take from; Cancel, the Lend dialog with every field kept; Hand over, the record Lent (Q4b)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  await signInAs(page, api);
  await page.goto('/lent-records');
  await page.getByRole('button', { name: 'Lend…' }).first().click();
  const lend = page.getByRole('dialog', { name: 'Lend' });
  const now = page.getByRole('dialog', { name: 'Raise and hand over now' });

  // Checked as Raise checks: refused at its field, nothing asked.
  await lend.getByRole('button', { name: 'Raise and hand over now' }).click();
  await expect(
    lend.getByText(saidOn('en', 'loans.lend.partnerMissing')),
  ).toBeVisible();
  await expect(now).toBeHidden();

  const back = daysFromNow(30);
  await fillLend(page, /E2E-VITC/, '4', back);
  await lend.getByRole('button', { name: 'Raise and hand over now' }).click();
  await expect(now.getByRole('combobox', { name: 'Take from' })).toBeFocused();
  await expect(now.getByRole('combobox', { name: 'Take from' })).toContainText(
    'Main',
  );
  const lot = now.getByRole('row').filter({ hasText: 'VC-0410' });
  await expect(lot.getByRole('cell').last()).toHaveText('4');
  // No paper to print before the record exists.
  await expect(now.getByRole('link', { name: /Print/ })).toHaveCount(0);

  // Cancel: the Lend dialog, every field as it was typed.
  await now.getByRole('button', { name: 'Cancel' }).click();
  await expect(now).toBeHidden();
  await expect(
    lend.getByRole('combobox', { name: 'Customer or supplier' }),
  ).toHaveValue(/Pacific Labs/);
  await expect(lend.getByRole('combobox', { name: 'Why' })).toContainText(
    'To try or use',
  );
  await expect(lend.getByLabel(/^Expected back/)).toHaveValue(back);
  await expect(lend.getByRole('combobox', { name: 'Item' })).toHaveValue(
    /E2E-VITC/,
  );
  await expect(lend.getByRole('textbox', { name: 'Quantity' })).toHaveValue(
    '4',
  );
  expect(
    (
      await created<{ counts: { all: number } }>(
        await api.get('/v1/lent-records'),
      )
    ).counts.all,
  ).toBe(0);

  // Again, and Hand over: raised and handed over in one save.
  await lend.getByRole('button', { name: 'Raise and hand over now' }).click();
  await now.getByRole('textbox', { name: 'Received by' }).fill('Dana Ruiz');
  await now.getByRole('button', { name: 'Hand over' }).click();
  await expect(now).toBeHidden();
  await expect(titleOf(page, 'LN-000001')).toBeFocused();
  await expect(page.getByText('Lent', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Dana Ruiz').first()).toBeVisible();
  expect(await figures(api, scene.vitamin)).toEqual({
    onHand: '20.0000',
    free: '16.0000',
  });
});

test('Raise and hand over now, the hand-over refused at its line: no record kept, no number taken, no stock moved (Q4b)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  await signInAs(page, api);
  await page.goto('/lent-records');
  await page.getByRole('button', { name: 'Lend…' }).first().click();
  const lendDialog = await fillLend(page, /E2E-CAP/, '10');
  await lendDialog
    .getByRole('button', { name: 'Raise and hand over now' })
    .click();
  const now = page.getByRole('dialog', { name: 'Raise and hand over now' });
  const line = now.getByRole('heading', { level: 3, name: /E2E-CAP/ });
  await expect(line).toBeVisible();

  // Between the proposal and the save, 45 of the 50 are counted away.
  const counted = await api.post('/v1/stock/movements', {
    data: {
      variantId: scene.caps.variantId,
      fromLocationId: scene.main.id,
      quantity: '45',
      reason: 'adjustment',
      reasonDetail: 'damaged',
      note: 'E2E broken in the move',
    },
  });
  expect(counted.ok(), await counted.text()).toBeTruthy();
  await now.getByRole('button', { name: 'Hand over' }).click();

  await expect(
    now.getByText(
      // No record yet, so it says to lend less (review 9, K7).
      saidBy('en', 'loans.handOver.tooFewThere', {
        kind: 'loan',
        count: '5',
        sku: 'E2E-CAP',
        place: 'Main',
        now: 'yes',
      }),
    ),
  ).toBeVisible();
  await expect(line).toBeFocused();
  await expect(now).toBeVisible();

  // Nothing kept: no record, no stock moved, and the next raise takes
  // the first number.
  expect(
    (
      await created<{ counts: { all: number } }>(
        await api.get('/v1/lent-records'),
      )
    ).counts.all,
  ).toBe(0);
  expect(await figures(api, scene.caps)).toEqual({
    onHand: '5.0000',
    free: '5.0000',
  });
  const raised = await lend(api, scene.partner, [
    { product: scene.caps, quantity: '1' },
  ]);
  expect(raised.number).toBe('LN-000001');
});

test('Take from lists what holds the goods: from Lent and borrowed, Hand over opens with the place that hands over the most chosen and its lots proposed, each place with its figures (S27a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  // A second site holding only part of the caps, and none of the rest.
  const annex = await createLocation(api, { name: 'Annex' });
  await receive(api, scene.caps, annex, '5');
  const record = await lend(api, scene.partner, [
    { product: scene.vitamin, quantity: '4' },
    { product: scene.caps, quantity: '10' },
  ]);
  await signInAs(page, api);
  await page.goto('/lent-records');
  await page.getByRole('link', { name: record.number }).click();
  await page.getByRole('button', { name: 'Hand over…' }).click();

  const dialog = page.getByRole('dialog', {
    name: `Hand over · ${record.number}`,
  });
  const from = dialog.getByRole('combobox', { name: 'Take from' });
  await expect(from).toBeFocused();
  await expect(from).toHaveText('Main');
  // Its lots proposed already: nobody has to remember a shelf.
  await expect(
    dialog
      .getByRole('row')
      .filter({ hasText: 'VC-0410' })
      .getByRole('cell')
      .last(),
  ).toHaveText('4');

  await from.click();
  await expect(page.getByRole('option')).toHaveText([
    /^Main · hands over the most.*E2E-VITC 4 of 4 · E2E-CAP 10 of 10$/,
    /^Annex.*E2E-CAP 5 of 10$/,
  ]);
  await page.keyboard.press('Escape');
  await expect(from).toHaveText('Main');
});

test('Lend… from a place’s row in Inventory keeps that place: Raise, then Hand over has it chosen and marked asked for, though another hands over as much (S30a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const workshop = await createLocation(api, { name: 'Workshop' });
  await receive(api, scene.caps, workshop, '5');
  await signInAs(page, api);
  await page.goto('/inventory?search=E2E-CAP');

  await page
    .getByRole('button', { name: /: show where E2E Bottle caps is$/ })
    .click();
  // The Workshop's row, not Main's above it.
  await page
    .getByRole('button', { name: 'Actions for E2E Bottle caps at Workshop' })
    .click();
  await page.getByRole('menuitem', { name: 'Lend…' }).click();

  const lend = await fillLend(page, /E2E-CAP/, '5');
  await expect(lend.getByText(/^Asked for: from/)).toHaveText(
    'Asked for: from Workshop',
  );
  await lend.getByRole('button', { name: 'Raise', exact: true }).click();
  await expect(titleOf(page, 'LN-000001')).toBeFocused();

  await page.getByRole('button', { name: 'Hand over…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Hand over · LN-000001' });
  const from = dialog.getByRole('combobox', { name: 'Take from' });
  await expect(from).toHaveText('Workshop');
  await expect(dialog.getByText(/chosen instead/)).toHaveCount(0);
  await from.click();
  await expect(page.getByRole('option')).toHaveText([
    /^Main · hands over the most/,
    /^Workshop · asked for.*E2E-CAP 5 of 5$/,
  ]);
  await page.keyboard.press('Escape');

  await dialog.getByRole('button', { name: 'Hand over' }).click();
  await expect(dialog).toBeHidden();
  // Taken from the place asked for, which the record still names.
  const id = new URL(page.url()).pathname.split('/').pop()!;
  const { lentRecord: read } = await created<{
    lentRecord: { fromLocationId: string; askedLocationId: string };
  }>(await api.get(`/v1/lent-records/${id}`));
  expect(read).toMatchObject({
    fromLocationId: workshop.id,
    askedLocationId: workshop.id,
  });
});

test('a take-back undone with a why stays in History, greyed with undone after it, its undo a line of its own with what, why and who (S29a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.vitamin, quantity: '4' }]),
    scene.main,
  );
  await takeBack(api, record, '3', scene.main);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  const title = titleOf(page, record.number);
  const history = page.getByRole('region', { name: 'History' });
  await expect(history).toContainText('Took back 3 of VC-0410, good');

  await fromMore(page, /^Undo the last take-back/);
  const dialog = page.getByRole('dialog', {
    name: `Undo the last take-back · ${record.number}`,
  });
  await dialog
    .getByRole('textbox', { name: 'Why' })
    .fill('Counted twice by mistake');
  await dialog.getByRole('button', { name: 'Undo the last take-back' }).click();
  await expect(dialog).toBeHidden();
  await expect(title).toBeFocused();

  const lines = history.getByRole('listitem');
  await expect(lines.nth(0)).toContainText(
    'Take-back undone, 3 of VC-0410: “Counted twice by mistake” · ',
  );
  await expect(lines.nth(1)).toContainText(
    /Took back 3 of VC-0410, good · .+ · undone$/,
  );
  // The step undone in grey; its undo and the hand-over below, not.
  const colour = (line: number) =>
    lines.nth(line).evaluate((item) => getComputedStyle(item).color);
  expect(await colour(0)).toBe(await colour(2));
  expect(await colour(1)).not.toBe(await colour(0));
});

test('goods kept for display, their only lot expired: Lend says what is on hand and that none is usable, Raise, then Hand over chooses no place and they leave by hand from their place under By hand only, with the expired lot’s warning (S32a, S33a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  await createPartner(api, { name: 'Pacific Labs' });
  const display = await createLocation(api, { name: 'Display' });
  const serum = await createProduct(api, {
    name: 'E2E Display Serum',
    sku: 'E2E-DSERUM',
    tracksLots: true,
  });
  await receive(api, serum, display, '3', {
    code: 'DS-OLD',
    expiresAt: daysFromNow(-30),
  });
  await signInAs(page, api);
  await page.goto('/lent-records');

  await page.getByRole('button', { name: 'Lend…' }).first().click();
  const lend = page.getByRole('dialog', { name: 'Lend' });
  await lend.getByRole('combobox', { name: 'Customer or supplier' }).click();
  await page.getByRole('option', { name: /Pacific Labs/ }).click();
  await lend.getByRole('combobox', { name: 'Why' }).click();
  await page.getByRole('option', { name: 'For a show' }).click();
  await lend.getByLabel(/^Expected back/).fill(daysFromNow(30));
  await lend.getByRole('combobox', { name: 'Item' }).click();
  // Each item's row says what is on hand, the figure in its name.
  await page.getByRole('option', { name: /E2E-DSERUM 3 on hand/ }).click();
  await expect(
    lend.getByText(saidOn('en', 'loans.lend.notUsable', { count: '3' })),
  ).toBeVisible();
  await lend.getByRole('textbox', { name: 'Quantity' }).fill('2');
  await lend.getByRole('button', { name: 'Raise', exact: true }).click();
  await expect(titleOf(page, 'LN-000001')).toBeVisible();

  await page.getByRole('button', { name: 'Hand over…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Hand over · LN-000001' });
  const from = dialog.getByRole('combobox', { name: 'Take from' });
  // Nothing the proposal may take: no place chosen, and why in grey.
  await expect(from).toHaveText(saidOn('en', 'loans.handOver.chooseFrom'));
  await expect(
    dialog.getByText(saidOn('en', 'loans.handOver.nothingProposed')),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Hand over' }),
  ).toBeDisabled();

  await from.click();
  // Its heading is drawn, never an option (review 29, K26).
  await expect(page.getByRole('option')).toHaveText([
    /^Display.*E2E-DSERUM 3, by hand only$/,
  ]);
  await expect(page.getByRole('listbox')).toContainText(
    saidOn('en', 'loans.handOver.byHandOnly'),
  );
  await page.getByRole('option', { name: /^Display/ }).click();

  // Choose the lots by hand, at once: the expired lot with its chip.
  const take = dialog.getByRole('textbox', {
    name: 'Take DS-OLD from Display',
  });
  await expect(take).toBeVisible();
  await expect(
    dialog.getByRole('row').filter({ hasText: 'DS-OLD' }),
  ).toContainText(/Expired/);
  await take.fill('2');
  await dialog.getByRole('button', { name: 'Hand over' }).click();
  await expect(dialog).toBeHidden();

  const record = await lentRecord(api, (await lentRecordId(page)) ?? '');
  expect(record.status).toBe('lent');
  expect(
    record.lines[0]!.lots.map((lot) => [lot.lotCode, lot.stillWithThem]),
  ).toEqual([['DS-OLD', '2.0000']]);
});

test('a line of 50 split 30 and 20 across two shelves by hand, through Take from’s whole site, listed after the shelves that each hand over as much (S32a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const partner = await createPartner(api, { name: 'Pacific Labs' });
  const main = await createLocation(api, { name: 'Main' });
  const shelf = (name: string) =>
    createLocation(api, { name, type: 'shelf', parentId: main.id });
  const shelfA = await shelf('Shelf A');
  const shelfB = await shelf('Shelf B');
  const stand = await createProduct(api, {
    name: 'E2E Display Stand',
    sku: 'E2E-STAND',
  });
  await receive(api, stand, shelfA, '50');
  await receive(api, stand, shelfB, '50');
  const record = await lend(api, partner, [{ product: stand, quantity: '50' }]);
  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  await page.getByRole('button', { name: 'Hand over…' }).click();

  const dialog = page.getByRole('dialog', {
    name: `Hand over · ${record.number}`,
  });
  const from = dialog.getByRole('combobox', { name: 'Take from' });
  await expect(from).toHaveText('Main › Shelf A');
  await from.click();
  await expect(page.getByRole('option')).toHaveText([
    /^Main › Shelf A · hands over the most.*E2E-STAND 50 of 50$/,
    /^Main › Shelf B.*E2E-STAND 50 of 50$/,
    /^Main · whole site.*E2E-STAND 50 of 50$/,
  ]);
  await page.getByRole('option', { name: /^Main · whole site/ }).click();
  await expect(from).toHaveText('Main · whole site');

  await dialog.getByRole('button', { name: 'Choose the lots by hand' }).click();
  await dialog
    .getByRole('textbox', { name: 'Take E2E-STAND from Main › Shelf A' })
    .fill('30');
  await dialog
    .getByRole('textbox', { name: 'Take E2E-STAND from Main › Shelf B' })
    .fill('20');
  await dialog.getByRole('button', { name: 'Hand over' }).click();
  await expect(dialog).toBeHidden();

  expect((await lentRecord(api, record.id)).status).toBe('lent');
  // 20 left on Shelf A, 30 on Shelf B: Stock's figure at each place.
  const at = async (place: { id: string }) => {
    const { entries } = await created<{
      entries: { variantId: string; here: { onHand: string } | null }[];
    }>(
      await api.get(
        `/v1/stock/by-code?productId=${stand.id}&locationId=${place.id}&limit=100`,
      ),
    );
    return entries.find((entry) => entry.variantId === stand.variantId)?.here
      ?.onHand;
  };
  expect(await at(shelfA)).toBe('20.0000');
  expect(await at(shelfB)).toBe('30.0000');
});

test('Edit keeps a line History names: its item read-only, Remove off yet reached by the keyboard, and why beside the line (2nd 5, S46a, S47a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const { partner, main, vitamin, caps } = await lendScene(api);
  const raised = await lend(api, partner, [
    { product: caps, quantity: '5' },
    { product: vitamin, quantity: '2' },
  ]);
  const record = await handOver(api, raised, main);
  const capsLine = record.lines.find((line) => line.quantity === '5.0000')!;
  // A take-back of the caps, undone, then the hand-over undone: History
  // names the caps' line, and the record is to hand over again.
  const post = async (path: string, data: Record<string, unknown>) =>
    expect(
      (
        await api.post(`/v1/lent-records/${record.id}/${path}`, { data })
      ).status(),
    ).toBe(204);
  await post('take-back', {
    piles: [
      {
        lineId: capsLine.id,
        quantity: '2',
        condition: 'good',
        toLocationId: main.id,
      },
    ],
  });
  const { takeBacks } = await lentRecord(api, record.id);
  await post('undo-take-back', {
    takeBackId: takeBacks[0]!.id,
    reason: 'Counted twice',
  });
  await post('undo-hand-over', { reason: 'Wrong shelf' });

  await signInAs(page, api);
  await page.goto(`/lent-records/${record.id}`);
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Edit ${record.number}` });

  const words = saidOn('en', 'loans.lineHoldsHistory', { item: 'E2E-CAP' });
  await expect(dialog.getByText(/can’t be removed/)).toHaveText(words);
  const items = dialog.getByRole('combobox', { name: 'Item' });
  await expect(items.first()).toHaveValue(/E2E Bottle caps/);
  await expect(items.first()).toHaveAttribute('readonly', '');
  await expect(items.last()).not.toHaveAttribute('readonly');

  const remove = dialog.getByRole('button', { name: 'Remove E2E-CAP' });
  await expect(remove).toHaveAttribute('aria-disabled', 'true');
  await expect(remove).toHaveAccessibleDescription(words);
  await remove.focus();
  await expect(remove).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(items).toHaveCount(2);
});

/** The record's id, from the page's address. */
async function lentRecordId(page: Page): Promise<string | undefined> {
  return new URL(page.url()).pathname.split('/').at(-1);
}
