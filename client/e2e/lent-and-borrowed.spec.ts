import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';
import {
  created,
  createLocation,
  createPartner,
  daysFromNow,
  signInAs,
} from './support/api';
import {
  borrow,
  handOver,
  lateInDatabase,
  lend,
  lendScene,
} from './support/loans';
import { saidOn } from './support/said';

/**
 * Lent and borrowed through the browser (ADR-099, R6 to R8, R10): rows 18
 * to 25 of the ADR's interaction table, each a test named for its row,
 * the list, Home's late line, a borrowed record and Stock's place that
 * reads With…; then Home's two late lines and a hidden tile's line, and a
 * partner's page listing its records with See all to the filtered tab,
 * which the as-built adds to the table (S16a, S22a). Seeded through the
 * API, a record made late in the e2e database; freshOrg, since the list's
 * rows and Home's counts are the organization's own.
 */

/** The list's record links, top to bottom. */
const recordLinks = (page: Page) =>
  page.getByRole('main').getByRole('link', { name: /^(LN|BW)-\d+$/ });

/** A quick filter, by the words it starts with. */
const quick = (page: Page, label: string) =>
  page.getByRole('button', { name: new RegExp(`^${label}\\b`) });

test('Lent and borrowed, Late: the late records, the longest first, the address keeping the filter (row 18)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const twoLate = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.caps, quantity: '2' }]),
    scene.main,
  );
  const fiveLate = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.caps, quantity: '5' }]),
    scene.main,
  );
  const onTime = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.caps, quantity: '1' }]),
    scene.main,
  );
  await lateInDatabase(twoLate, 'lent', 2);
  await lateInDatabase(fiveLate, 'lent', 5);
  await signInAs(page, api);
  await page.goto('/lent-records');
  await expect(recordLinks(page)).toHaveCount(3);

  await quick(page, 'Late').click();
  await expect(page).toHaveURL(/\/lent-records\?status=late$/);
  await expect(recordLinks(page)).toHaveText([fiveLate.number, twoLate.number]);
  await expect(page.getByRole('link', { name: onTime.number })).toHaveCount(0);

  // The address keeps it: read again, Late still chosen.
  await page.reload();
  await expect(quick(page, 'Late')).toHaveAttribute('aria-pressed', 'true');
  await expect(recordLinks(page)).toHaveText([fiveLate.number, twoLate.number]);
});

test('Lent and borrowed, a row: the record’s page; Back, the list as it was, focus on that row (row 19)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const first = await lend(api, scene.partner, [
    { product: scene.caps, quantity: '2' },
  ]);
  const second = await lend(api, scene.partner, [
    { product: scene.vitamin, quantity: '3' },
  ]);
  await signInAs(page, api);
  await page.goto('/lent-records?status=to_hand_over');
  await expect(recordLinks(page)).toHaveCount(2);

  await page.getByRole('link', { name: second.number }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: second.number }),
  ).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/lent-records\?status=to_hand_over$/);
  await expect(quick(page, 'To hand over')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('link', { name: first.number })).toBeVisible();
  await expect(page.getByRole('link', { name: second.number })).toBeFocused();
});

test('Home, what is late, its line for lent records: the list with Late chosen; Back, Home (row 20)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const late = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.caps, quantity: '2' }]),
    scene.main,
  );
  await lateInDatabase(late, 'lent', 3);
  await signInAs(page, api);
  await page.goto('/');

  await page
    .getByRole('region', { name: '1 thing needs you now' })
    .getByRole('link', { name: '1 lent record late back' })
    .click();
  await expect(page).toHaveURL(/\/lent-records\?status=late$/);
  await expect(quick(page, 'Late')).toHaveAttribute('aria-pressed', 'true');
  await expect(recordLinks(page)).toHaveText([late.number]);

  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole('region', { name: '1 thing needs you now' }),
  ).toBeVisible();
});

test('Lent and borrowed, Borrowed, Record borrowed goods…: focus on From; Escape or Cancel, the list, focus on the button (row 21)', async ({
  page,
  freshOrg,
}) => {
  await signInAs(page, freshOrg.api);
  await page.goto('/lent-records?tab=borrowed');
  await expect(page.getByRole('tab', { name: 'Borrowed' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  // The header's, before the empty list's own.
  const open = page
    .getByRole('button', { name: 'Record borrowed goods…' })
    .first();
  for (const leave of ['Escape', 'Cancel'] as const) {
    await open.click();
    const dialog = page.getByRole('dialog', { name: 'Record borrowed goods' });
    await expect(dialog.getByRole('combobox', { name: 'From' })).toBeFocused();
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/lent-records\?tab=borrowed$/);
    await expect(open).toBeFocused();
  }
});

test('Record borrowed goods, Record: the borrowed record’s page with its number, focus on its title, stock unchanged; Back, the list (row 22)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  await signInAs(page, api);
  await page.goto('/lent-records?tab=borrowed');
  await page
    .getByRole('button', { name: 'Record borrowed goods…' })
    .first()
    .click();

  const dialog = page.getByRole('dialog', { name: 'Record borrowed goods' });
  await dialog.getByRole('combobox', { name: 'From' }).click();
  await page.getByRole('option', { name: /Pacific Labs/ }).click();
  await dialog.getByRole('combobox', { name: 'Why' }).click();
  await page.getByRole('option', { name: 'To use' }).click();
  await dialog.getByLabel(/^Give back by/).fill(daysFromNow(14));
  // Their goods named by an item of ours, which stock never counts.
  await dialog.getByRole('radio', { name: 'An item of yours' }).check();
  await dialog.getByRole('combobox', { name: 'What' }).click();
  await page.getByRole('option', { name: /E2E-VITC/ }).click();
  await dialog.getByRole('textbox', { name: 'How many' }).fill('3');
  await dialog.getByRole('combobox', { name: 'Kept at' }).click();
  await page.getByRole('option', { name: 'Main' }).click();
  await dialog.getByRole('button', { name: 'Record', exact: true }).click();

  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('heading', { level: 1, name: 'BW-000001' }),
  ).toBeFocused();
  await expect(
    page.getByText(
      saidOn('en', 'loans.recordBorrowed.done', { number: 'BW-000001' }),
    ),
  ).toBeVisible();
  const { entries } = await created<{
    entries: { variantId: string; onHand: string }[];
  }>(
    await api.get(`/v1/stock/by-code?productId=${scene.vitamin.id}&limit=100`),
  );
  expect(entries.map((entry) => entry.onHand)).toEqual(['20.0000']);

  await page.goBack();
  await expect(page).toHaveURL(/\/lent-records\?tab=borrowed$/);
  await expect(page.getByRole('link', { name: 'BW-000001' })).toBeVisible();
});

test('a borrowed record, Give back…: how many of each line, focus on the first; Cancel, the page (row 23)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const owner = await createPartner(api, { name: 'Pacific Labs' });
  const bench = await createLocation(api, { name: 'Lab bench' });
  const record = await borrow(api, owner, bench);
  await signInAs(page, api);
  await page.goto(`/borrowed-records/${record.id}`);

  const open = page.getByRole('button', { name: 'Give back…' });
  await open.click();
  const dialog = page.getByRole('dialog', {
    name: `Give back · ${record.number}`,
  });
  await expect(
    dialog.getByRole('textbox', { name: 'How many go back' }),
  ).toBeFocused();
  await expect(dialog).toContainText(
    'Moisture analyser, model MA-50 · 2 still here',
  );
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
});

test('a borrowed record’s Print opens its paper in a new tab (review 14, K12)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const owner = await createPartner(api, { name: 'Pacific Labs' });
  const bench = await createLocation(api, { name: 'Lab bench' });
  const record = await borrow(api, owner, bench);
  await signInAs(page, api);
  await page.goto(`/borrowed-records/${record.id}`);
  await expect(
    page.getByRole('heading', { level: 1, name: record.number }),
  ).toBeVisible();

  const opened = page.waitForEvent('popup');
  const asked = page
    .context()
    .waitForEvent('request', (request) =>
      request.url().includes(`/borrowed-records/${record.id}/pdf`),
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

test('a borrowed record’s More, then Lost or damaged here…: how many, what happened and the day the owner was told; Cancel, the page (row 24)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const owner = await createPartner(api, { name: 'Pacific Labs' });
  const bench = await createLocation(api, { name: 'Lab bench' });
  const record = await borrow(api, owner, bench);
  await signInAs(page, api);
  await page.goto(`/borrowed-records/${record.id}`);
  const title = page.getByRole('heading', { level: 1, name: record.number });
  await expect(title).toBeVisible();

  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Lost or damaged here…' }).click();
  const dialog = page.getByRole('dialog', {
    name: `Lost or damaged here · ${record.number}`,
  });
  await expect(dialog.getByRole('textbox', { name: 'How many' })).toBeFocused();
  await expect(
    dialog.getByRole('textbox', { name: 'What happened' }),
  ).toBeVisible();
  await expect(dialog.getByLabel(/^Owner told on/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(title).toBeVisible();
});

test('Stock, a code opened, a place that reads With…: the record that holds those goods; Back, Stock, the row still open (row 25)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const record = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.caps, quantity: '10' }]),
    scene.main,
  );
  await signInAs(page, api);
  await page.goto('/inventory?search=E2E-CAP');

  const places = page.getByRole('button', {
    name: /: (show|hide) where E2E Bottle caps is$/,
  });
  await places.click();
  await expect(page.getByText('With Pacific Labs')).toBeVisible();
  // The Lent on line's link; Take it back on … first names it too (37).
  await page.getByRole('link', { name: record.number }).first().click();

  await expect(
    page.getByRole('heading', { level: 1, name: record.number }),
  ).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/inventory\?search=E2E-CAP&open=/);
  await expect(places).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('With Pacific Labs')).toBeVisible();
});

test('Home’s two late lines, lent and borrowed, each opening its tab with Late chosen; each hidden tile’s line in Customise Home (S16a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const lent = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.caps, quantity: '2' }]),
    scene.main,
  );
  await lateInDatabase(lent, 'lent', 3);
  const borrowed = await borrow(api, scene.partner, scene.main);
  await lateInDatabase(borrowed, 'borrowed', 4);
  await signInAs(page, api);
  await page.goto('/');

  const panel = page.getByRole('region', { name: '2 things need you now' });
  await panel.getByRole('link', { name: '1 lent record late back' }).click();
  await expect(page).toHaveURL(/\/lent-records\?status=late$/);
  await expect(page.getByRole('tab', { name: 'Lent' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(quick(page, 'Late')).toHaveAttribute('aria-pressed', 'true');
  await expect(recordLinks(page)).toHaveText([lent.number]);
  await page.goBack();

  await panel
    .getByRole('link', { name: '1 borrowed record late to give back' })
    .click();
  await expect(page).toHaveURL(/\/lent-records\?tab=borrowed&status=late$/);
  await expect(page.getByRole('tab', { name: 'Borrowed' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(quick(page, 'Late')).toHaveAttribute('aria-pressed', 'true');
  await expect(recordLinks(page)).toHaveText([borrowed.number]);
  await page.goBack();

  // Both tiles hidden until shown: Customise Home says where each late
  // line comes from.
  await page.getByRole('button', { name: 'Customise Home' }).click();
  for (const status of ['Lent', 'Borrowed']) {
    await expect(
      page.getByText(
        saidOn('en', 'home.late.hidden.records', {
          name: `Lent and borrowed · ${status}`,
          count: 1,
        }),
      ),
    ).toBeVisible();
  }
});

test('a partner’s page, Lent and borrowed: a record’s page from its row and Back; See all, the tab filtered to that partner and status, and Back (S22a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const harbour = await createPartner(api, { name: 'Harbour Labs' });
  const onTime = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.caps, quantity: '2' }]),
    scene.main,
  );
  const late = await handOver(
    api,
    await lend(api, scene.partner, [{ product: scene.caps, quantity: '3' }]),
    scene.main,
  );
  await lateInDatabase(late, 'lent', 2);
  // Not with this partner, so neither its page nor See all lists it.
  const elsewhere = await handOver(
    api,
    await lend(api, harbour, [{ product: scene.caps, quantity: '1' }]),
    scene.main,
  );
  const borrowed = await borrow(api, scene.partner, scene.main);
  await signInAs(page, api);
  await page.goto(`/partners/${scene.partner.id}`);

  const section = page.getByRole('region', { name: 'Lent and borrowed' });
  await expect(
    section.getByRole('heading', { level: 3, name: 'Lent to them · 2' }),
  ).toBeVisible();
  await expect(
    section.getByRole('heading', { level: 3, name: 'Borrowed from them · 1' }),
  ).toBeVisible();
  // Late first, then by the day expected back.
  await expect(section.getByRole('link', { name: /^LN-/ })).toHaveText([
    late.number,
    onTime.number,
  ]);
  await expect(
    section.getByRole('link', { name: borrowed.number }),
  ).toBeVisible();

  // A row: the record's page; Back, this page, focus on that row's link.
  await section.getByRole('link', { name: late.number }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: late.number }),
  ).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/partners/${scene.partner.id}$`));
  await expect(section.getByRole('link', { name: late.number })).toBeFocused();

  // See all: the Lent tab filtered to this partner and Lent, as many rows
  // as the heading counts; Back, this page. The two groups are read apart,
  // so both links are there before either is picked by its place (#887).
  const seeAll = section.getByRole('link', {
    name: 'See all in Lent and borrowed',
  });
  await expect(seeAll).toHaveCount(2);
  await seeAll.first().click();
  await expect(page).toHaveURL(
    new RegExp(`/lent-records\\?partnerId=${scene.partner.id}&status=lent$`),
  );
  await expect(
    page.getByRole('button', {
      name: 'Remove filter: Held by: Pacific Labs',
    }),
  ).toBeVisible();
  await expect(quick(page, 'Out now')).toHaveAttribute('aria-pressed', 'true');
  await expect(recordLinks(page)).toHaveText([late.number, onTime.number]);
  await expect(page.getByRole('link', { name: elsewhere.number })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/partners/${scene.partner.id}$`));

  // The Borrowed tab's, the same way.
  await expect(seeAll).toHaveCount(2);
  await seeAll.last().click();
  await expect(page).toHaveURL(
    new RegExp(
      `/lent-records\\?tab=borrowed&partnerId=${scene.partner.id}&status=borrowed$`,
    ),
  );
  await expect(
    page.getByRole('button', { name: 'Remove filter: From: Pacific Labs' }),
  ).toBeVisible();
  await expect(recordLinks(page)).toHaveText([borrowed.number]);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/partners/${scene.partner.id}$`));
});

test.describe('a record’s card under a finger, at 390 × 844 (review 40)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('the record’s link is a fingertip tall, and its grey labels are read at 16 px', async ({
    page,
    freshOrg,
  }) => {
    const { api } = freshOrg;
    const scene = await lendScene(api);
    const record = await lend(api, scene.partner, [
      { product: scene.caps, quantity: '2' },
    ]);
    await signInAs(page, api);
    await page.goto('/lent-records');

    // The device counts as a finger, or nothing here is touch's.
    expect(
      await page.evaluate(() => matchMedia('(pointer: coarse)').matches),
    ).toBe(true);
    const link = page.getByRole('link', { name: record.number });
    await expect(link).toBeVisible();
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const card = page.getByRole('listitem').filter({ has: link });
    await expect(card.getByText('Why', { exact: true })).toHaveCSS(
      'font-size',
      '16px',
    );
  });
});
