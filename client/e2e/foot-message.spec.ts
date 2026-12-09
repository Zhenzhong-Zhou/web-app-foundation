import type { Locator, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import {
  created,
  createLocation,
  createPartner,
  createProduct,
  type SeededProduct,
  signInAs,
} from './support/api';
import { reorderScene } from './support/stock';

/**
 * The message at the foot of the screen on a phone, by touch (ADR-090,
 * amended December 2026, R3; #700, #545): one with a button stays until
 * the button is used or it is closed; it sits above an open dialog's
 * buttons and above a list's pinned bar; its button and its Close are a
 * fingertip each way. Rows 1 to 3 of the amendment's interaction table.
 *
 * Each test makes its own organization and the records it reads.
 */

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

/** Whether `upper` ends at or above where `lower` starts. */
async function above(upper: Locator, lower: Locator): Promise<boolean> {
  const [a, b] = await Promise.all([upper.boundingBox(), lower.boundingBox()]);
  return a !== null && b !== null && a.y + a.height <= b.y;
}

/** A confirmed purchase of 20 of each item, a line each. */
async function purchaseOf(
  api: Parameters<typeof createProduct>[0],
  products: SeededProduct[],
): Promise<string> {
  const supplier = await createPartner(api, { isSupplier: true });
  const { order } = await created<{ order: { id: string } }>(
    await api.post('/v1/orders', {
      data: {
        partnerId: supplier.id,
        direction: 'purchase',
        lines: products.map((product) => ({
          variantId: product.variantId,
          quantityOrdered: '20',
          unitPrice: '2.50',
          currency: 'CAD',
        })),
      },
    }),
  );
  const confirmed = await api.patch(`/v1/orders/${order.id}`, {
    data: { status: 'confirmed' },
  });
  expect(confirmed.ok(), await confirmed.text()).toBeTruthy();
  return order.id;
}

/**
 * A fingertip each way (WCAG 2.5.5), once the message has grown to its
 * size: it opens from three quarters of it.
 */
async function fingertip(target: Locator) {
  await expect
    .poll(async () => {
      const box = await target.boundingBox();
      return box && Math.min(box.width, box.height);
    })
    .toBeGreaterThanOrEqual(44);
}

test('a purchase’s Receive: the message with Copy code still there after 10 seconds, a fingertip each way; the next line’s Receive open, the message above its buttons', async ({
  page,
  freshOrg,
}) => {
  const first = await createProduct(freshOrg.api, { tracksLots: true });
  const second = await createProduct(freshOrg.api, { tracksLots: true });
  const shelf = await createLocation(freshOrg.api);
  const order = await purchaseOf(freshOrg.api, [first, second]);

  await page.clock.install();
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${order}`);

  await page
    .getByRole('button', { name: `Receive ${first.sku}`, exact: true })
    .click();
  const receive = page.getByRole('dialog', { name: `Receive ${first.sku}` });
  await receive.getByRole('button', { name: 'Make a code for us' }).click();
  await receive.getByLabel('Into').click();
  await page.getByRole('option', { name: shelf.name }).click();
  await receive.getByRole('textbox', { name: 'Quantity' }).fill('5');
  await receive.getByRole('button', { name: 'Receive', exact: true }).click();
  await expect(receive).toBeHidden();

  // Hidden from the tree while a dialog is open, as the page under it is.
  const message = page.getByRole('status', { includeHidden: true }).filter({
    has: page.getByRole('button', { name: 'Copy code', includeHidden: true }),
  });
  await expect(message).toBeVisible();

  // Past the 8 seconds it once had (#700): no time limit with a button.
  await page.clock.fastForward(10_000);
  await expect(message).toBeVisible();
  await expect(message).toBeInViewport({ ratio: 1 });
  await fingertip(message.getByRole('button', { name: 'Copy code' }));
  await fingertip(message.getByRole('button', { name: 'Close' }));

  // The next line's Receive, the whole screen on a phone: the message
  // sits above its buttons, still whole in view.
  await page
    .getByRole('button', { name: `Receive ${second.sku}`, exact: true })
    .click();
  const next = page.getByRole('dialog', { name: `Receive ${second.sku}` });
  const buttons = next.locator('.MuiDialogActions-root');
  await expect(buttons).toBeInViewport({ ratio: 1 });
  await expect.poll(() => above(message, buttons)).toBe(true);
  await expect(message).toBeInViewport({ ratio: 1 });

  // Closed, the dialog's buttons go, and the message is at the foot again.
  await next.getByRole('button', { name: 'Cancel' }).click();
  await expect(next).toBeHidden();
  await expect
    .poll(async () => {
      const box = await message.boundingBox();
      return box && Math.round(844 - (box.y + box.height));
    })
    .toBe(8);
});

/** Reorder's bar over the ticked rows. */
const bar = (page: Page) =>
  page.getByRole('region', { name: 'Chosen to order' });

test('Reorder with the tick bar showing: the message after a run planned sits above the bar, and the last row scrolls clear of it', async ({
  page,
  freshOrg,
}) => {
  await reorderScene(freshOrg.api);
  await page.clock.install();
  await signInAs(page, freshOrg.api);
  await page.goto('/inventory?tab=reorder');

  await page.getByRole('checkbox', { name: 'Choose E2E Vitamin C' }).check();
  await expect(bar(page)).toBeVisible();

  await page.getByRole('button', { name: 'Make 1,000 of E2E Focus' }).click();
  const dialog = page.getByRole('dialog', { name: 'Plan a run' });
  await dialog.getByRole('combobox', { name: 'Made at' }).click();
  await page
    .getByRole('option', { name: 'E2E Shelf A2', exact: true })
    .and(page.locator('[data-value]'))
    .click();
  const message = page.getByRole('status').filter({ hasText: 'Run planned' });
  // The clock held, a moment on, so the message's 4 seconds run only as
  // the test moves them, however slow the machine: six at once, they ran
  // out before the measures under the focus that was to hold them.
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 2_000);
  await dialog.getByRole('button', { name: 'Plan run' }).click();
  // Moved on in steps until the dialog has gone and the message shows:
  // a step past it at most, well short of the 4 seconds.
  await expect
    .poll(async () => {
      await page.clock.runFor(100);
      return (await dialog.isHidden()) && (await message.isVisible());
    })
    .toBe(true);
  await expect(bar(page)).toBeVisible();
  await expect.poll(() => above(message, bar(page))).toBe(true);

  // At the list's end, its last card clear of the message above the bar.
  // Scrolled there at each look: the list read again after the run was
  // planned can land after a first scroll and grow the page under it.
  const last = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: /^E2E / }) })
    .last();
  await expect
    .poll(async () => {
      await page.evaluate(() =>
        window.scrollTo(0, document.documentElement.scrollHeight),
      );
      return above(last, message);
    })
    .toBe(true);
  await expect.poll(() => above(message, bar(page))).toBe(true);
});
