import { readFile } from 'node:fs/promises';

import type { Locator, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import { createLocation, memberIn, signInAs } from './support/api';
import {
  COUNTED,
  countLines,
  countScene,
  manyLinesInDatabase,
  onHand,
  readSheet,
  sheetSubmitted,
  sheetToReview,
  startSheet,
} from './support/counts';
import { confirmEmailInDatabase } from './support/mail';
import { saidBy } from './support/said';
import { receive } from './support/stock';

/**
 * A count sheet through the browser (ADR-101): the sixteen rows of the
 * ADR's interaction table, each a test named for its row, from Inventory's
 * third tab to counting on a phone; then a row for each part that could
 * have dropped, named for its requirement. Seeded through the API; freshOrg, since
 * numbers are read from CNT-000001 and figures from the organization's own
 * stock.
 */

const LIST = '/inventory/count-sheets';

/** A sheet's title, where its page begins and lands. */
const titleOf = (page: Page, number: string) =>
  page.getByRole('heading', { level: 1, name: number });

/** The page's own part, the bar and the rail left out. */
const main = (page: Page) => page.getByRole('main');

/** A line's field, by its item's code; none where its count is text. */
const field = (page: Page, sku: string) =>
  main(page).getByRole('textbox', { name: sku });

/** A line's row in the sheet's table, by its item's code. */
const row = (page: Page, sku: string) =>
  main(page).getByRole('row').filter({ hasText: sku });

/** A dialog's list of lines, in order. */
const linesIn = (dialog: Locator) => dialog.getByRole('listitem');

/** Opens a sheet as whoever `page` is signed in as. */
async function openSheet(page: Page, sheet: { id: string; number: string }) {
  await page.goto(`${LIST}/${sheet.id}`);
  await expect(titleOf(page, sheet.number)).toBeVisible();
}

/** New count sheet… opened from the list, its Place to count chosen. */
async function choosePlace(page: Page, path: string) {
  const dialog = page.getByRole('dialog', { name: 'New count sheet' });
  const place = dialog.getByRole('combobox', { name: 'Place to count' });
  await place.click();
  await page.getByRole('option', { name: path, exact: true }).click();
  await expect(place).toHaveText(path);
  return { dialog, place };
}

test('Inventory, the tab Count sheets: the list, open sheets first, narrowed by status; Back, the tab before (row 1)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await countScene(api);
  // The open one started first, so only its status puts it first.
  const open = await startSheet(api, scene.shelfA1);
  const cancelled = await startSheet(api, scene.shelfA2);
  const done = await api.post(`/v1/count-sheets/${cancelled.id}/cancel`);
  expect(done.ok(), await done.text()).toBeTruthy();
  await signInAs(page, api);
  await page.goto('/inventory?tab=reorder');

  await page.getByRole('tab', { name: 'Count sheets' }).click();
  await expect(page).toHaveURL(/\/inventory\/count-sheets$/);
  const table = page.getByRole('table', { name: 'Count sheets' });
  const numbers = table.getByRole('link');
  await expect(numbers).toHaveText([open.number, cancelled.number]);
  await expect(row(page, open.number)).toContainText('0 of 3 counted');
  await expect(row(page, open.number)).toContainText(
    'E2E Warehouse › E2E Shelf A1',
  );
  // Nothing of the book before Submit.
  await expect(row(page, open.number)).toContainText('Shown once submitted');

  await page.getByRole('button', { name: 'Cancelled', exact: true }).click();
  await expect(numbers).toHaveText([cancelled.number]);
  await page.getByRole('button', { name: 'Submitted', exact: true }).click();
  await expect(
    page.getByText('No count sheets match: Submitted.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(numbers).toHaveText([open.number, cancelled.number]);

  await page.goBack();
  await expect(page).toHaveURL(/\/inventory\?tab=reorder$/);
  await expect(
    page.getByRole('tab', { name: 'Reorder', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
});

test('Count sheets, New count sheet…: the dialog empty, focus on Place to count; Escape or Cancel, the list, focus on New count sheet… (row 2)', async ({
  page,
  freshOrg,
}) => {
  await countScene(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await page.goto(LIST);

  // The header's, before the empty list's own.
  const open = page.getByRole('button', { name: 'New count sheet…' }).first();
  for (const leave of ['Escape', 'Cancel'] as const) {
    await open.click();
    const dialog = page.getByRole('dialog', { name: 'New count sheet' });
    const place = dialog.getByRole('combobox', { name: 'Place to count' });
    await expect(place).toBeFocused();
    await expect(place).toHaveText('Choose a place');
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/inventory\/count-sheets$/);
    await expect(open).toBeFocused();
  }
});

test('New count sheet, Start counting: the sheet with its number and its lines, focus on its title, nothing moved; Back, the list (row 3)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  await countScene(api);
  const before = await onHand(api);
  await signInAs(page, api);
  await page.goto(LIST);
  await page.getByRole('button', { name: 'New count sheet…' }).first().click();

  const { dialog } = await choosePlace(page, 'E2E Warehouse');
  await expect(dialog.getByText('5 lines on hand here.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Start counting' }).click();

  const title = titleOf(page, 'CNT-000001');
  await expect(title).toBeFocused();
  await expect(page).toHaveURL(/\/inventory\/count-sheets\/[0-9a-f-]{36}$/);
  await expect(main(page).getByText('0 of 5 counted')).toBeVisible();
  // Every shelf under the place, a field for each line.
  await expect(main(page).getByRole('textbox')).toHaveCount(5);
  await expect(row(page, 'E2E-CAPS')).toContainText('E2E Shelf A1');
  await expect(row(page, 'E2E-VITC')).toContainText('E2E Shelf A2');
  await expect(row(page, 'E2E-VITC')).toContainText('VC-0310');
  expect(await onHand(api)).toEqual(before);

  await page.goBack();
  await expect(page).toHaveURL(/\/inventory\/count-sheets$/);
  await expect(page.getByRole('link', { name: 'CNT-000001' })).toBeVisible();
});

test('New count sheet, a place with an open sheet, nothing on hand or more than 500 lines: refused at the field, focus there (row 4)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await countScene(api);
  const [, full] = await Promise.all([
    createLocation(api, { name: 'E2E Empty' }),
    createLocation(api, { name: 'E2E Full' }),
  ]);
  await manyLinesInDatabase(full, 501);
  await startSheet(api, scene.shelfA1);
  await signInAs(page, api);
  await page.goto(LIST);
  await page.getByRole('button', { name: 'New count sheet…' }).first().click();

  const covered = saidBy('en', 'countSheets.place.covered', {
    number: 'CNT-000001',
  });
  const refusals = [
    // The sheet's own place, and the one above it (I3).
    ['E2E Warehouse › E2E Shelf A1', covered],
    ['E2E Warehouse', covered],
    ['E2E Empty', saidBy('en', 'countSheets.place.empty')],
    [
      'E2E Full',
      saidBy('en', 'countSheets.place.tooManyLines', { count: 501, max: 500 }),
    ],
  ] as const;
  for (const [path, why] of refusals) {
    // Said at the field as the place is chosen, before Start is pressed.
    const { dialog, place } = await choosePlace(page, path);
    await expect(place).toHaveAccessibleDescription(why);
    await dialog.getByRole('button', { name: 'Start counting' }).click();
    await expect(place).toBeFocused();
    await expect(place).toHaveAccessibleDescription(why);
    await expect(dialog).toBeVisible();
  }

  // Another place clears it: the other shelf is no sheet's yet.
  const { dialog } = await choosePlace(page, 'E2E Warehouse › E2E Shelf A2');
  await expect(dialog.getByText('2 lines on hand here.')).toBeVisible();
  await expect(page).toHaveURL(/\/inventory\/count-sheets$/);
});

test('The sheet, Counting, a count typed and its field left: Saved and its time, the progress moves; zero is a count, empty is not (row 5)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const sheet = await startSheet(api, (await countScene(api)).warehouse);
  await signInAs(page, api);
  await openSheet(page, sheet);

  await field(page, 'E2E-CAPS').fill('98');
  await page.keyboard.press('Tab');
  await expect(row(page, 'E2E-CAPS')).toContainText(
    /Saved \d{1,2}:\d{2}\s[AP]M · E2E Owner/,
  );
  await expect(main(page).getByText('1 of 5 counted')).toBeVisible();

  await field(page, 'E2E-TABS').fill('0');
  await page.keyboard.press('Tab');
  await expect(row(page, 'E2E-TABS')).toContainText('Saved');
  await expect(main(page).getByText('2 of 5 counted')).toBeVisible();

  await field(page, 'E2E-CAPS').fill('');
  await page.keyboard.press('Tab');
  await expect(row(page, 'E2E-CAPS')).toContainText('Not counted');
  await expect(main(page).getByText('1 of 5 counted')).toBeVisible();

  // Kept on the sheet, not only on the screen; and no book, for an Owner.
  await page.reload();
  await expect(field(page, 'E2E-TABS')).toHaveValue('0');
  await expect(field(page, 'E2E-CAPS')).toHaveValue('');
  await expect(main(page).getByText('1 of 5 counted')).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Book' })).toHaveCount(0);
});

test('The sheet, Counting, Finish counting: its confirm lists the lines not counted; Keep counting or Escape, the page, focus on Finish counting (row 6)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const sheet = await startSheet(api, (await countScene(api)).warehouse);
  await countLines(api, sheet, COUNTED);
  await signInAs(page, api);
  await openSheet(page, sheet);

  const finish = main(page).getByRole('button', { name: 'Finish counting' });
  for (const leave of ['Escape', 'Keep counting'] as const) {
    await finish.click();
    const dialog = page.getByRole('dialog', { name: 'Finish counting?' });
    await expect(dialog).toContainText('4 of 5 lines are counted.');
    await expect(linesIn(dialog)).toHaveText([
      'E2E Vitamin C · E2E-VITC · VC-0310 · E2E Warehouse › E2E Shelf A2',
    ]);
    if (leave === 'Escape') await page.keyboard.press('Escape');
    else await dialog.getByRole('button', { name: 'Keep counting' }).click();
    await expect(dialog).toBeHidden();
    await expect(finish).toBeFocused();
  }
  expect((await readSheet(api, sheet.id)).status).toBe('counting');
});

test('Finish counting’s confirm, by a role that only counts: the counts closed, To review, no book for it (row 7)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const sheet = await startSheet(api, (await countScene(api)).warehouse);
  await countLines(api, sheet, COUNTED);
  // Only an owner whose address is confirmed invites a member (ADR-077).
  await confirmEmailInDatabase(freshOrg.email);
  const counter = await memberIn(api, 'Warehouse', 'warehouse');
  await signInAs(page, counter);
  await openSheet(page, sheet);

  await page.getByRole('button', { name: 'Finish counting' }).click();
  await page
    .getByRole('dialog', { name: 'Finish counting?' })
    .getByRole('button', { name: 'Finish counting' })
    .click();

  await expect(
    page.getByText('Counting is finished and waits for review.'),
  ).toBeVisible();
  await expect(titleOf(page, sheet.number)).toBeFocused();
  await expect(
    main(page).getByText('To review', { exact: true }),
  ).toBeVisible();
  // The counts as text, and nothing of the book, on the screen or in what
  // it reads.
  await expect(main(page).getByRole('textbox')).toHaveCount(0);
  await expect(row(page, 'E2E-CAPS')).toContainText('98');
  await expect(page.getByRole('columnheader', { name: 'Book' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Submit count' })).toHaveCount(
    0,
  );
  for (const line of (await readSheet(counter, sheet.id)).lines) {
    expect(line).not.toHaveProperty('bookQuantity');
    expect(line).not.toHaveProperty('difference');
  }
  await counter.dispose();
});

test('The sheet, To review, as whoever may correct counts: book, counted, difference and the totals; a line that moved marked first, Submit count greyed with why (row 8)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await countScene(api);
  const sheet = await sheetToReview(api, scene);
  await receive(api, scene.labels, scene.shelfA2, '5');
  await signInAs(page, api);
  await openSheet(page, sheet);

  for (const total of [
    'Matches 1',
    'Over 1',
    'Short 1',
    'Moved since listed 1',
    'Not counted 1',
  ]) {
    await expect(
      main(page).getByRole('listitem').filter({ hasText: total }),
    ).toBeVisible();
  }

  // What needs attention first: moved, the largest difference, then the
  // rest, the line not counted last.
  const table = page.getByRole('table', { name: 'Lines to review' });
  const lines = table.getByRole('row').filter({ has: page.getByRole('cell') });
  await expect(lines).toHaveCount(5);
  for (const [index, texts] of [
    ['E2E-LABELS', '40 each', 'Now 45 each', 'Moved since listed'],
    ['E2E-TABS', '20 each', '23 each', '+3 each', 'Over'],
    ['E2E-CAPS', '100 each', '98 each', '−2 each', 'Short'],
    ['E2E-BOXES', '10 each', 'Matches'],
    ['E2E-VITC', '30 each', 'Not counted'],
  ].entries()) {
    for (const text of texts) {
      await expect(lines.nth(index)).toContainText(text);
    }
  }
  // Counts are text here, and the line that moved is ticked already.
  await expect(main(page).getByRole('textbox')).toHaveCount(0);
  await expect(lines.nth(0).getByRole('checkbox')).toBeChecked();
  await expect(lines.nth(1).getByRole('checkbox')).not.toBeChecked();

  const submit = page.getByRole('button', { name: 'Submit count' });
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveAccessibleDescription(
    /^Stock moved on 1 line during the count\./,
  );
});

test('The sheet, To review, lines ticked and Count again…: Not counted, their book read again; Counting, the lines sent back first (row 9)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await countScene(api);
  const sheet = await sheetToReview(api, scene);
  await receive(api, scene.labels, scene.shelfA2, '5');
  await signInAs(page, api);
  await openSheet(page, sheet);

  // Beside the line that moved, ticked already.
  await row(page, 'E2E-CAPS').getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Count 2 lines again…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Count 2 lines again?' });
  await expect(linesIn(dialog)).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Count again' }).click();

  await expect(titleOf(page, sheet.number)).toBeFocused();
  await expect(main(page).getByText('Counting', { exact: true })).toBeVisible();
  await expect(
    page.getByText('2 lines were sent back to be counted again.'),
  ).toBeVisible();
  await expect(main(page).getByText('2 of 5 counted')).toBeVisible();
  // The two first and empty, with no earlier count; the others as text.
  await expect(main(page).getByRole('textbox')).toHaveCount(2);
  const lines = page
    .getByRole('table', { name: 'Lines to count' })
    .getByRole('row')
    .filter({ has: page.getByRole('cell') });
  for (const [index, sku] of ['E2E-CAPS', 'E2E-LABELS'].entries()) {
    await expect(lines.nth(index)).toContainText(sku);
    await expect(lines.nth(index)).toContainText('Count again');
    await expect(field(page, sku)).toHaveValue('');
  }
  await expect(row(page, 'E2E-TABS')).toContainText('23');

  // Counted again and finished: the new book, so nothing has moved.
  await field(page, 'E2E-CAPS').fill('98');
  await field(page, 'E2E-LABELS').fill('45');
  await page.keyboard.press('Tab');
  await expect(main(page).getByText('4 of 5 counted')).toBeVisible();
  await page.getByRole('button', { name: 'Finish counting' }).click();
  await page
    .getByRole('dialog', { name: 'Finish counting?' })
    .getByRole('button', { name: 'Finish counting' })
    .click();
  for (const text of ['45 each', 'Matches', 'Counted again']) {
    await expect(row(page, 'E2E-LABELS')).toContainText(text);
  }
  await expect(
    page.getByRole('button', { name: 'Submit count' }),
  ).toBeEnabled();
});

test('The sheet, To review, Submit count: every difference written in one save, “Submitted CNT-000001: 2 corrections.”, the record (row 10)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const sheet = await sheetToReview(api, await countScene(api));
  const before = await onHand(api);
  await signInAs(page, api);
  await openSheet(page, sheet);

  await page.getByRole('button', { name: 'Submit count' }).click();
  const dialog = page.getByRole('dialog', { name: 'Submit CNT-000001?' });
  await expect(dialog).toContainText(
    'After this the sheet cannot be changed or undone.',
  );
  // Each correction, then each line not counted.
  await expect(linesIn(dialog)).toHaveCount(3);
  await expect(linesIn(dialog).filter({ hasText: 'E2E-CAPS' })).toContainText(
    '−2 each',
  );
  await expect(linesIn(dialog).filter({ hasText: 'E2E-TABS' })).toContainText(
    '+3 each',
  );
  await expect(linesIn(dialog).last()).toContainText('E2E-VITC');
  await dialog.getByRole('button', { name: 'Submit count' }).click();

  await expect(
    page.getByText('Submitted CNT-000001: 2 corrections.'),
  ).toBeVisible();
  await expect(titleOf(page, sheet.number)).toBeFocused();
  await expect(
    main(page).getByText('Submitted', { exact: true }),
  ).toBeVisible();
  await expect(main(page).getByText('4 of 5 counted')).toBeVisible();
  await expect(
    main(page).getByText('50% (2 of 4 lines counted match)'),
  ).toBeVisible();
  await expect(
    page.getByText('Counted and submitted by the same person.'),
  ).toBeVisible();
  // Nothing on it changes it.
  await expect(main(page).getByRole('checkbox')).toHaveCount(0);
  await expect(main(page).getByRole('textbox')).toHaveCount(0);
  await expect(
    main(page).getByRole('button', { name: 'More', exact: true }),
  ).toHaveCount(0);

  const after = await onHand(api);
  expect(Number(after['E2E-CAPS'])).toBe(98);
  expect(Number(after['E2E-TABS'])).toBe(23);
  // Not counted keeps its book, and what matched is as it was.
  for (const sku of ['E2E-BOXES', 'E2E-LABELS', 'E2E-VITC']) {
    expect(after[sku]).toBe(before[sku]);
  }
});

test('Submit’s confirm, stock moved on a line since: nothing written, the line named and marked, To review (row 11)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await countScene(api);
  const sheet = await sheetToReview(api, scene);
  await signInAs(page, api);
  await openSheet(page, sheet);
  await page.getByRole('button', { name: 'Submit count' }).click();
  const dialog = page.getByRole('dialog', { name: 'Submit CNT-000001?' });
  await expect(linesIn(dialog)).toHaveCount(3);

  await receive(api, scene.labels, scene.shelfA2, '5');
  const moved = await onHand(api);
  await dialog.getByRole('button', { name: 'Submit count' }).click();

  const why = page
    .getByRole('alert')
    .filter({ hasText: saidBy('en', 'countSheets.linesMoved', { count: 1 }) });
  await expect(why).toBeFocused();
  await expect(why.getByRole('listitem')).toHaveText([
    'E2E Labels · E2E-LABELS · E2E Warehouse › E2E Shelf A2',
  ]);
  await expect(dialog).toBeHidden();
  await expect(
    main(page).getByText('To review', { exact: true }),
  ).toBeVisible();
  await expect(row(page, 'E2E-LABELS')).toContainText('Moved since listed');
  await expect(row(page, 'E2E-LABELS').getByRole('checkbox')).toBeChecked();
  await expect(
    page.getByRole('button', { name: 'Submit count' }),
  ).toBeDisabled();
  expect(await onHand(api)).toEqual(moved);
});

test('The sheet, Submitted, Download CSV: the file, a row for each line; the same page (row 12)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await countScene(api);
  const sheet = await sheetSubmitted(api, scene);
  await signInAs(page, api);
  await openSheet(page, sheet);

  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
  const [header, ...rows] = (await readFile(await download.path(), 'utf8'))
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(','));
  expect(rows).toHaveLength(5);
  const cell = (sku: string, id: string) => {
    const at = header!.indexOf(saidBy('en', id));
    expect(at, id).toBeGreaterThanOrEqual(0);
    return rows.find((each) => each.includes(sku))?.[at];
  };
  expect(cell('E2E-CAPS', 'exports.column.number')).toBe(sheet.number);
  expect(cell('E2E-CAPS', 'exports.column.result')).toBe('Short');
  expect(cell('E2E-TABS', 'exports.column.result')).toBe('Over');
  expect(cell('E2E-BOXES', 'exports.column.result')).toBe('Matches');
  expect(cell('E2E-CAPS', 'exports.column.countedBy')).toBe('E2E Owner');
  // The line not counted: its lot, and no count.
  expect(cell('E2E-VITC', 'exports.column.result')).toBe('Not counted');
  expect(cell('E2E-VITC', 'exports.column.countedQuantity')).toBe('');
  expect(rows.find((each) => each.includes('E2E-VITC'))).toEqual(
    expect.arrayContaining(['VC-0310', scene.expiresAt]),
  );

  await expect(titleOf(page, sheet.number)).toBeVisible();
});

test('The sheet, Submitted, Its 2 movements: Movements narrowed to its corrections, under its chip; Back, the sheet (row 13)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const sheet = await sheetSubmitted(api, await countScene(api));
  await signInAs(page, api);
  await openSheet(page, sheet);

  await page.getByRole('link', { name: 'Its 2 movements' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Movements' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', {
      name: 'Remove filter: Count sheet: CNT-000001',
    }),
  ).toBeVisible();
  // The five receipts are left out.
  const lines = page
    .getByRole('table')
    .getByRole('row')
    .filter({ has: page.getByRole('cell') });
  await expect(lines).toHaveCount(2);
  await expect(row(page, 'E2E-CAPS')).toContainText('Corrected: miscount');
  await expect(row(page, 'E2E-TABS')).toContainText('Corrected: found');

  await page.goBack();
  await expect(titleOf(page, sheet.number)).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Its 2 movements' }),
  ).toBeVisible();
});

test('Movements, a correction’s count sheet followed: the sheet; Back, Movements (row 14)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const sheet = await sheetSubmitted(api, await countScene(api));
  await signInAs(page, api);
  await page.goto('/movements');

  await row(page, 'Corrected: miscount')
    .getByRole('link', { name: sheet.number })
    .click();
  await expect(titleOf(page, sheet.number)).toBeVisible();
  await expect(
    page.getByRole('table', { name: 'Lines submitted' }),
  ).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/movements$/);
  await expect(row(page, 'Corrected: miscount')).toBeVisible();
});

test('The sheet, Counting or To review, More, Cancel count sheet: Cancelled, nothing written, the list (row 15)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await countScene(api);
  const before = await onHand(api);
  await signInAs(page, api);

  for (const from of ['Counting', 'To review'] as const) {
    // The first one cancelled leaves the place free for the second.
    const sheet =
      from === 'Counting'
        ? await startSheet(api, scene.warehouse)
        : await sheetToReview(api, scene);
    await openSheet(page, sheet);
    await expect(main(page).getByText(from, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Cancel count sheet' }).click();
    const dialog = page.getByRole('dialog', {
      name: `Cancel ${sheet.number}?`,
    });
    await dialog.getByRole('button', { name: 'Cancel count sheet' }).click();

    await expect(page).toHaveURL(/\/inventory\/count-sheets$/);
    await expect(page.getByText(`${sheet.number} cancelled`)).toBeVisible();
    // Listed still, its number kept.
    await expect(row(page, sheet.number)).toContainText('Cancelled');
    expect((await readSheet(api, sheet.id)).status).toBe('cancelled');
  }
  expect(await onHand(api)).toEqual(before);
});

test('The sheet on a phone, Counting: each line a card, Finish counting pinned clear of the last, its confirm filling the screen (row 16)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const sheet = await startSheet(api, (await countScene(api)).warehouse);
  await signInAs(page, api);
  // Before the page opens, so no table is there to go as its cards come.
  await page.setViewportSize({ width: 390, height: 844 });
  await openSheet(page, sheet);

  const fields = main(page).getByRole('textbox');
  await expect(fields).toHaveCount(5);
  await expect(main(page).getByRole('table')).toHaveCount(0);
  const finish = main(page).getByRole('button', { name: 'Finish counting' });
  // Pinned: in view while the first card is, a fingertip tall.
  await expect(finish).toBeInViewport({ ratio: 1 });
  expect((await finish.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  for (const [sku, count] of Object.entries(COUNTED)) {
    await field(page, sku).fill(count);
    await field(page, sku).press('Enter');
  }
  await expect(main(page).getByText('4 of 5 counted')).toBeVisible();
  await expect(
    main(page).getByRole('listitem').filter({ hasText: 'E2E-CAPS' }),
  ).toContainText('Saved');

  // The last card scrolls clear above the button.
  const last = main(page).getByRole('listitem').last();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect
    .poll(async () => {
      const [card, button] = [
        (await last.boundingBox())!,
        (await finish.boundingBox())!,
      ];
      return card.y + card.height <= button.y;
    })
    .toBe(true);
  await expect(finish).toBeInViewport({ ratio: 1 });

  await finish.click();
  const dialog = page.getByRole('dialog', { name: 'Finish counting?' });
  await expect(linesIn(dialog)).toHaveCount(1);
  await expect
    .poll(async () => {
      const box = (await dialog.boundingBox())!;
      return [box.x, box.y, box.width, box.height];
    })
    .toEqual([0, 0, 390, 844]);
  await dialog.getByRole('button', { name: 'Finish counting' }).click();
  await expect(titleOf(page, sheet.number)).toBeFocused();
  await expect(
    main(page).getByText('To review', { exact: true }),
  ).toBeVisible();
});

test('Organization, Stock, someone who did not count it submits a count sheet: whoever counted finds Submit count greyed with why, and a colleague submits it (R19)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const sheet = await sheetToReview(api, await countScene(api));
  // Only an owner whose address is confirmed invites a member (ADR-077).
  await confirmEmailInDatabase(freshOrg.email);
  const colleague = await memberIn(api, 'Admin');
  await signInAs(page, api);
  await openSheet(page, sheet);
  const submit = page.getByRole('button', { name: 'Submit count' });
  await expect(submit).toBeEnabled();

  await page.goto('/settings/organization?tab=stock');
  const second = page.getByRole('switch', {
    name: 'A count sheet is submitted by someone who did not count it',
  });
  await expect(second).not.toBeChecked();
  await second.click();
  await page.getByRole('button', { name: 'Save count sheets' }).click();
  await expect(page.getByText('Count sheets saved')).toBeVisible();

  // It holds for the sheet already open.
  await openSheet(page, sheet);
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveAccessibleDescription(
    /^You counted on this sheet, and someone who did not count it must submit it\./,
  );

  await signInAs(page, colleague);
  await openSheet(page, sheet);
  await submit.click();
  await page
    .getByRole('dialog', { name: 'Submit CNT-000001?' })
    .getByRole('button', { name: 'Submit count' })
    .click();
  await expect(
    main(page).getByText('Submitted', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Counted and submitted by the same person.'),
  ).toHaveCount(0);
  await colleague.dispose();
});

test('Organization, Stock, a tolerance: a line past it holds Submit count until it is counted again once; the record and its CSV keep both counts (R18)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  // Caps 98 of 100, 2% off; tablets 23 of 20, 15% off.
  const sheet = await sheetToReview(api, await countScene(api));
  await signInAs(page, api);

  await page.goto('/settings/organization?tab=stock');
  const tolerance = page.getByRole('textbox', { name: 'Tolerance (%)' });
  await expect(tolerance).toHaveValue('');
  await tolerance.fill('2');
  await page.getByRole('button', { name: 'Save count sheets' }).click();
  await expect(page.getByText('Count sheets saved')).toBeVisible();

  // It holds for the sheet already open.
  await openSheet(page, sheet);
  const submit = page.getByRole('button', { name: 'Submit count' });
  await expect(submit).toBeDisabled();
  await expect(submit).toHaveAccessibleDescription(
    /^1 line differs by more than your organization’s tolerance\./,
  );
  await expect(row(page, 'E2E-TABS')).toContainText('Past the tolerance');
  await expect(row(page, 'E2E-TABS').getByRole('checkbox')).toBeChecked();
  await page.getByRole('button', { name: 'Count 1 line again…' }).click();
  await page
    .getByRole('dialog', { name: 'Count 1 line again?' })
    .getByRole('button', { name: 'Count again' })
    .click();

  // Blind to the first count too.
  await expect(field(page, 'E2E-TABS')).toHaveValue('');
  await expect(main(page).getByText('First count')).toHaveCount(0);
  await field(page, 'E2E-TABS').fill('24');
  await page.keyboard.press('Tab');
  await expect(main(page).getByText('4 of 5 counted')).toBeVisible();
  await page.getByRole('button', { name: 'Finish counting' }).click();
  await page
    .getByRole('dialog', { name: 'Finish counting?' })
    .getByRole('button', { name: 'Finish counting' })
    .click();

  // Further off than before, and counted again once, so it may go.
  await expect(row(page, 'E2E-TABS')).toContainText('First count 23 each');
  await submit.click();
  await page
    .getByRole('dialog', { name: 'Submit CNT-000001?' })
    .getByRole('button', { name: 'Submit count' })
    .click();
  await expect(
    main(page).getByText('Submitted', { exact: true }),
  ).toBeVisible();
  for (const text of ['24 each', 'First count 23 each', 'Counted again']) {
    await expect(row(page, 'E2E-TABS')).toContainText(text);
  }

  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  const [header, ...rows] = (await readFile(await (await saved).path(), 'utf8'))
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(','));
  const firstOf = (sku: string) =>
    rows.find((each) => each.includes(sku))?.[header!.indexOf('First count')];
  expect(header).toContain('First count');
  expect(firstOf('E2E-TABS')).toBe('23');
  expect(firstOf('E2E-CAPS')).toBe('');
});

test('The sheet, To review, Change why…: a difference’s reason and note, kept through a reload, on Submit’s confirm, the record, its CSV and Movements (R16)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const sheet = await sheetToReview(api, await countScene(api));
  await signInAs(page, api);
  await openSheet(page, sheet);

  // Miscount and Found until someone chooses; none where nothing differs.
  await expect(row(page, 'E2E-CAPS')).toContainText('Miscount');
  await expect(row(page, 'E2E-TABS')).toContainText('Found');
  await expect(
    main(page).getByRole('button', { name: /^Change why/ }),
  ).toHaveCount(2);

  const change = row(page, 'E2E-CAPS').getByRole('button', {
    name: /^Change why…/,
  });
  await change.click();
  const dialog = page.getByRole('dialog', {
    name: 'Why does this line differ?',
  });
  await expect(linesIn(dialog)).toContainText('−2 each');
  const why = dialog.getByRole('combobox', { name: 'Why' });
  await expect(why).toHaveText('Miscount');
  await why.click();
  await page.getByRole('option', { name: 'Damaged' }).click();
  await expect(why).toHaveText('Damaged');
  await dialog
    .getByRole('textbox', { name: 'Note' })
    .fill('Crushed in the aisle');
  await dialog.getByRole('button', { name: 'Save why' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Why saved')).toBeVisible();
  await expect(change).toBeFocused();

  await page.reload();
  for (const text of ['Damaged', 'Crushed in the aisle']) {
    await expect(row(page, 'E2E-CAPS')).toContainText(text);
  }
  await page.getByRole('button', { name: 'Submit count' }).click();
  const confirm = page.getByRole('dialog', { name: 'Submit CNT-000001?' });
  await expect(linesIn(confirm).filter({ hasText: 'E2E-CAPS' })).toContainText(
    '−2 each · Damaged',
  );
  await confirm.getByRole('button', { name: 'Submit count' }).click();
  await expect(
    main(page).getByText('Submitted', { exact: true }),
  ).toBeVisible();
  await expect(row(page, 'E2E-CAPS')).toContainText('Crushed in the aisle');
  await expect(
    main(page).getByRole('button', { name: /^Change why/ }),
  ).toHaveCount(0);

  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  const [header, ...rows] = (await readFile(await (await saved).path(), 'utf8'))
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(','));
  const whyOf = (sku: string) => {
    const at = header!.indexOf('Why');
    return rows.find((each) => each.includes(sku))?.slice(at, at + 2);
  };
  expect(whyOf('E2E-CAPS')).toEqual(['Damaged', 'Crushed in the aisle']);
  expect(whyOf('E2E-TABS')).toEqual(['Found', '']);
  expect(whyOf('E2E-BOXES')).toEqual(['', '']);

  await page.getByRole('link', { name: 'Its 2 movements' }).click();
  await expect(row(page, 'E2E-CAPS')).toContainText('Corrected: damaged');
  await expect(row(page, 'E2E-CAPS')).toContainText(
    'Count sheet CNT-000001: Crushed in the aisle',
  );
  await expect(row(page, 'E2E-TABS')).toContainText('Corrected: found');
});

test('The sheet, Counting, Add a line: a lot found on a shelf that did not list it, counted and submitted as found; one listed already is named instead (R17)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const sheet = await startSheet(api, (await countScene(api)).warehouse);
  await signInAs(page, api);
  await openSheet(page, sheet);

  const open = main(page).getByRole('button', {
    name: 'Add a line: something else is here…',
  });
  const dialog = page.getByRole('dialog', { name: 'Add a line' });
  const item = dialog.getByRole('combobox', { name: 'Item' });
  await open.click();
  await expect(item).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  /** What was found, chosen in the dialog and sent. */
  const addLine = async (sku: string, shelf: string, lot?: string) => {
    await open.click();
    await item.fill(sku);
    await page.getByRole('option', { name: sku }).click();
    if (lot) {
      await dialog.getByRole('combobox', { name: 'Lot' }).click();
      await page.getByRole('option', { name: lot }).click();
    }
    await dialog.getByRole('combobox', { name: 'Shelf' }).click();
    await page
      .getByRole('option', { name: `E2E Warehouse › ${shelf}`, exact: true })
      .click();
    await dialog.getByRole('button', { name: 'Add line' }).click();
    await expect(dialog).toBeHidden();
  };

  // The lot is listed on Shelf A2: that line is named, and none is added.
  await addLine('E2E-VITC', 'E2E Shelf A2', 'VC-0310');
  const refusal = page.getByRole('alert').filter({
    hasText: saidBy('en', 'countSheets.add.listed', { sku: 'E2E-VITC' }),
  });
  await expect(refusal).toBeFocused();
  await expect(linesIn(refusal)).toHaveText([
    'E2E Vitamin C · E2E-VITC · VC-0310 · E2E Warehouse › E2E Shelf A2',
  ]);
  await expect(main(page).getByText('0 of 5 counted')).toBeVisible();

  await addLine('E2E-VITC', 'E2E Shelf A1', 'VC-0310');
  await expect(refusal).toHaveCount(0);
  await expect(main(page).getByText('0 of 6 counted')).toBeVisible();
  const found = main(page)
    .getByRole('row')
    .filter({ hasText: 'E2E-VITC' })
    .filter({ hasText: 'E2E Shelf A1' });
  await expect(found.getByRole('textbox')).toBeFocused();
  await page.keyboard.type('4');
  await page.keyboard.press('Tab');
  await expect(found).toContainText('Saved');
  await expect(main(page).getByText('1 of 6 counted')).toBeVisible();

  await page.getByRole('button', { name: 'Finish counting' }).click();
  await page
    .getByRole('dialog', { name: 'Finish counting?' })
    .getByRole('button', { name: 'Finish counting' })
    .click();
  // Its book is zero, so all of it is over, as found; no line is added now.
  await expect(found).toContainText('+4 each');
  await expect(found).toContainText('Found');
  await expect(open).toHaveCount(0);
  await page.getByRole('button', { name: 'Submit count' }).click();
  await page
    .getByRole('dialog', { name: 'Submit CNT-000001?' })
    .getByRole('button', { name: 'Submit count' })
    .click();
  await page.getByRole('link', { name: 'Its 1 movement' }).click();
  await expect(page).toHaveURL(/\/movements\?/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Movements');
  await expect(row(page, 'E2E-VITC')).toContainText('Corrected: found');
  expect((await onHand(api))['E2E-VITC']).toBe('34.0000');
});

test('Stock, a place’s row, Actions, Count this place…: New count sheet with the place filled in, the sheet started; Back, Stock with the row open (R15)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await countScene(api);
  await signInAs(page, api);
  await page.goto('/inventory?search=E2E-VITC');

  const places = page.getByRole('button', {
    name: /: (show|hide) where E2E Vitamin C is$/,
  });
  await places.click();
  const actions = page.getByRole('button', {
    name: 'Actions for E2E Vitamin C at E2E Warehouse › E2E Shelf A2',
  });
  const dialog = page.getByRole('dialog', { name: 'New count sheet' });
  const place = dialog.getByRole('combobox', { name: 'Place to count' });
  const countPlace = async () => {
    await actions.click();
    await page.getByRole('menuitem', { name: 'Count this place…' }).click();
    await expect(place).toHaveText('E2E Warehouse › E2E Shelf A2');
  };

  await countPlace();
  await expect(place).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(actions).toBeFocused();

  // The whole shelf, not the item alone: its labels too.
  await countPlace();
  await expect(dialog.getByText('2 lines on hand here.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Start counting' }).click();
  await expect(titleOf(page, 'CNT-000001')).toBeFocused();
  await expect(main(page).getByRole('textbox')).toHaveCount(2);
  await expect(row(page, 'E2E-LABELS')).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(
    new URL(
      `/inventory?search=E2E-VITC&open=${scene.vitamin.variantId}`,
      page.url(),
    ).href,
  );
  await expect(places).toHaveAttribute('aria-expanded', 'true');
  // The sheet just started covers it: said at the field at once.
  await countPlace();
  await expect(place).toHaveAccessibleDescription(
    saidBy('en', 'countSheets.place.covered', { number: 'CNT-000001' }),
  );
});

test('The sheet, Print and Download PDF: the paper to count on, and once submitted its record; cancelled since, a page says so with the way back (R14)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await countScene(api);
  const sheet = await sheetToReview(api, scene);
  await signInAs(page, api);
  await openSheet(page, sheet);

  const print = page.getByRole('link', { name: 'Print' });
  const download = page.getByRole('link', { name: 'Download PDF' });
  const pdf = `/api/v1/count-sheets/${sheet.id}/pdf`;
  await expect(print).toHaveAttribute('href', `${pdf}?locale=en`);
  await expect(print).toHaveAttribute('target', '_blank');
  const paper = page.waitForEvent('download');
  await download.click();
  expect((await paper).suggestedFilename()).toBe('CNT-000001.pdf');
  // The page stays, its sheet still to be submitted.
  await page.getByRole('button', { name: 'Submit count' }).click();
  await page
    .getByRole('dialog', { name: 'Submit CNT-000001?' })
    .getByRole('button', { name: 'Submit count' })
    .click();
  await expect(
    page.getByRole('button', { name: 'Download CSV' }),
  ).toBeVisible();
  const record = page.waitForEvent('download');
  await download.click();
  expect((await record).suggestedFilename()).toBe('CNT-000001.pdf');

  // Another sheet, cancelled in another tab while this one shows Print.
  const other = await startSheet(api, scene.shelfA1);
  await openSheet(page, other);
  const cancelled = await api.post(`/v1/count-sheets/${other.id}/cancel`);
  expect(cancelled.ok(), await cancelled.text()).toBeTruthy();
  const opened = page.waitForEvent('popup');
  await print.click();
  const tab = await opened;
  await expect(
    tab.getByText(
      saidBy('en', 'countSheets.cannotPrint', { number: other.number }),
    ),
  ).toBeVisible();
  await tab.getByRole('link', { name: 'Back to the count sheet' }).click();
  await expect(titleOf(tab, other.number)).toBeVisible();
  await expect(tab.getByText(/Nothing was written\./)).toBeVisible();
  await expect(tab.getByRole('link', { name: 'Print' })).toHaveCount(0);
});
