import { expect, test } from './fixtures';
import { daysFromNow, signInAs } from './support/api';
import {
  handOver,
  lateInDatabase,
  lend,
  lendScene,
  lentRecord,
} from './support/loans';
import { saidOn } from './support/said';
import { receive, reorderAt } from './support/stock';

/**
 * Lent goods where stock reads them (ADR-099, R10), the behaviours decided
 * since the ADR, which its as-built adds to the interaction table:
 * Reorder's lent line (S4a, S7a); a lot expired while lent, its row with
 * no actions and "Take it back on {number} first" (S5a, review 37); Start tracking lots naming
 * the lent goods that go into the lot too (S2a, F61). Seeded through the
 * API; freshOrg, since the figures are the organization's own.
 */

/** A day as the screens write it: "Dec 14, 2026" (formatDay). */
const dayWords = (day: string) =>
  new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${day}T00:00:00Z`));

test('Reorder, a row opened: lent stock left out, the first due back; late back since that day once it has passed (S4a, S7a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  await reorderAt(api, scene.caps, '100');
  const due = daysFromNow(12);
  const record = await handOver(
    api,
    await lend(
      api,
      scene.partner,
      [{ product: scene.caps, quantity: '10' }],
      due,
    ),
    scene.main,
  );
  await signInAs(page, api);
  await page.goto('/inventory?tab=reorder');

  const row = page.getByRole('button', {
    name: 'Who waits · no orders for E2E-CAP',
  });
  await row.click();
  await expect(
    page.getByText(
      saidOn('en', 'inventory.reorder.leftOutLent', {
        late: 'false',
        quantity: '10',
        date: dayWords(due),
      }),
    ),
  ).toBeVisible();

  // Its day passes: late back since that day, never a day read as back.
  await lateInDatabase(record, 'lent', 3);
  await page.reload();
  await row.click();
  await expect(
    page.getByText(
      saidOn('en', 'inventory.reorder.leftOutLent', {
        late: 'true',
        quantity: '10',
        date: dayWords(daysFromNow(-3)),
      }),
    ),
  ).toBeVisible();
});

test('Stock, a lot expired while lent: with the holder, its row with no actions and “Take it back on {number} first” (S5a, review 37)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const scene = await lendScene(api);
  const gone = await receive(api, scene.vitamin, scene.main, '6', {
    code: 'VC-GONE',
    expiresAt: daysFromNow(-4),
  });
  const record = await lend(api, scene.partner, [
    { product: scene.vitamin, quantity: '2' },
  ]);
  // Chosen by hand, as an expired lot may go (R3): with the holder now.
  const handed = await api.post(`/v1/lent-records/${record.id}/hand-over`, {
    data: {
      fromLocationId: scene.main.id,
      byHand: [
        {
          lineId: record.lines[0]!.id,
          lotId: gone,
          locationId: scene.main.id,
          quantity: '2',
        },
      ],
    },
  });
  expect(handed.status(), await handed.text()).toBe(204);
  expect((await lentRecord(api, record.id)).status).toBe('lent');
  await signInAs(page, api);
  await page.goto('/inventory?search=E2E-VITC');

  await page
    .getByRole('button', { name: /: show where E2E Vitamin C is$/ })
    .click();
  await page
    .getByRole('button', {
      name: new RegExp(
        `: show the lots with Pacific Labs, lent on ${record.number}$`,
      ),
    })
    .click();

  const lent = page
    .getByRole('row')
    .filter({ hasText: 'VC-GONE' })
    .filter({
      hasText: saidOn('en', 'loans.lentOn.takeBackFirst', {
        count: 'one',
        number: record.number,
      }),
    });
  await expect(lent).toHaveCount(1);
  // Which record, a link to it (review 37).
  await expect(
    lent.getByRole('link', { name: record.number }).last(),
  ).toHaveAttribute('href', `/lent-records/${record.id}`);
  await expect(lent.getByRole('button')).toHaveCount(0);
  await expect(lent).toContainText('Expired');
});

test('an item’s Start tracking lots…: the goods lent on a record go into the lot too, named with their holder (S2a, F61)', async ({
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
  await page.goto(`/items/${scene.caps.id}`);

  // The Variants table's door; a click that opens no dialog, as Firefox
  // on CI showed (#685), is tried again until it is open.
  const door = page
    .getByRole('region', { name: /Variants/ })
    .getByRole('button', { name: /^Start tracking lots for .+…$/ });
  const dialog = page.getByRole('dialog', {
    name: /^Start tracking lots for /,
  });
  await expect(async () => {
    if (!(await dialog.isVisible())) await door.click();
    await expect(dialog).toBeVisible({ timeout: 2_000 });
  }).toPass();

  await expect(dialog.getByRole('listitem')).toHaveText([
    '40 each at Main',
    saidOn('en', 'loans.lentOn.withHolderOn', {
      holder: 'partner',
      quantity: '10 each',
      name: 'Pacific Labs',
      record: record.number,
    }),
  ]);
  await expect(dialog).toContainText(
    saidOn('en', 'products.startTracking.lentToo', {
      records: record.number,
    }),
  );
});
