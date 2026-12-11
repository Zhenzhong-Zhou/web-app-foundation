import { expect, test } from './fixtures';
import { createLocation, createProduct, signInAs } from './support/api';
import { numberingChangedSevenWays } from './support/audit';
import { saidOn } from './support/said';

/**
 * Read-only, so there is nothing to drive. What is worth proving is that the
 * log records something a person just did, and that "Load more" appends rather
 * than replaces — offset paging repeats rows as new entries arrive at the head,
 * which is exactly why ADR-018 chose a keyset cursor and why the button says
 * "Load more" rather than showing page numbers.
 */

test('records an action taken through the UI', async ({ page, freshOrg }) => {
  await signInAs(page, freshOrg.api);

  await page.goto('/locations');
  await page.getByRole('button', { name: 'Add location' }).click();

  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('E2E Audited Site');
  await dialog.getByRole('button', { name: 'Add location' }).click();

  // Exact: a place's link is described "Movements at …" (K28).
  await expect(
    page.getByText('E2E Audited Site', { exact: true }),
  ).toBeVisible();

  /**
   * The interceptor firing on a real request is the thing under test. A server
   * test can assert the row exists; only this proves the decorator is actually
   * on the route the client calls.
   */
  await page.goto('/audit');

  const row = page.getByRole('row', { name: /location/i }).first();
  await expect(row).toBeVisible();
  await expect(row).toContainText(freshOrg.email);
});

test('appends rather than replaces when paging', async ({ page, freshOrg }) => {
  /**
   * Twenty-six actions, one past the page size, so a second page exists with a
   * single row on it. Seeded over HTTP — driving the form twenty-six times
   * would take a minute and prove nothing extra.
   */
  const product = await createProduct(freshOrg.api, { name: 'E2E Paged' });
  const location = await createLocation(freshOrg.api, {
    name: 'E2E Paged Bay',
  });

  for (let i = 0; i < 26; i += 1) {
    await freshOrg.api.post('/v1/stock/movements', {
      data: {
        variantId: product.variantId,
        toLocationId: location.id,
        quantity: '1',
        reason: 'receipt',
      },
    });
  }

  await signInAs(page, freshOrg.api);
  await page.goto('/audit');

  const rows = page.getByRole('row');
  const firstPage = await rows.count();

  await page.getByRole('button', { name: 'Load more' }).click();

  // Strictly more, not the same count with different contents. A cursor that
  // refetched from the head would leave this equal.
  await expect(rows).not.toHaveCount(firstPage);
  expect(await rows.count()).toBeGreaterThan(firstPage);
});

test('tells a Viewer they cannot read it, without pretending otherwise', async ({
  page,
  viewerApi,
}) => {
  await signInAs(page, viewerApi);

  await page.goto('/audit');

  /**
   * A heading promising "every change made in this organization" above a
   * message saying you may not see it is two contradictory claims on one
   * screen, which is why the 403 gets its own state rather than an alert under
   * the usual description.
   */
  await expect(
    page.getByText('Your roles don’t include the audit log.'),
  ).toBeVisible();

  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(
    page.getByText(/every change made in this organization/i),
  ).toHaveCount(0);
});

test('an entry with seven changes or more, Show all changes: the rest open in place, focus staying on the button, which reads Show fewer; Show fewer; at 320 px, nothing scrolls sideways', async ({
  page,
  freshOrg,
}) => {
  await numberingChangedSevenWays(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await page.goto('/audit');

  const entry = page.getByRole('row', { name: /^Numbering changed/ });
  const changes = entry.getByRole('list').getByRole('listitem');
  // The first five, then the button for the rest.
  await expect(changes).toHaveCount(5);
  const all = entry.getByRole('button', {
    name: saidOn('en', 'audit.changes.all', { count: 7 }),
  });
  await expect(all).toHaveAttribute('aria-expanded', 'false');

  await all.click();
  await expect(changes).toHaveCount(7);
  const fewer = entry.getByRole('button', {
    name: saidOn('en', 'audit.changes.fewer'),
  });
  await expect(fewer).toBeFocused();
  await expect(fewer).toHaveAttribute('aria-expanded', 'true');

  // Open at a narrow phone's width: every change wraps, the page does
  // not scroll sideways.
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(changes).toHaveCount(7);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { scrollWidth, clientWidth } = document.documentElement;
        return `${scrollWidth} of ${clientWidth}`;
      }),
    )
    .toBe('320 of 320');

  await fewer.click();
  await expect(changes).toHaveCount(5);
  await expect(all).toBeFocused();
});
