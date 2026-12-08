import type { Locator } from '@playwright/test';

import { expect, test } from './fixtures';
import { signInAs } from './support/api';
import { saidOn } from './support/said';

/**
 * A save says so on Your account, beside what it saved and brought into
 * view, on a phone by touch (ADR-090, amended December 2026, R4; #543,
 * #486): rows 4 and 5 of the amendment's interaction table. Pressed at the
 * screen's foot, as a person scrolls just far enough to reach it, the
 * words come below the fold; pressed at its top, words above five stacked
 * fields would not show.
 *
 * Each test makes its own organization, whose account it changes.
 */

/** Scrolls `target` to the screen's top, just under the bar, or its foot. */
async function scrollTo(target: Locator, edge: 'start' | 'end') {
  await target.evaluate(
    (element, block) => element.scrollIntoView({ block }),
    edge,
  );
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 466, height: 678 },
]) {
  test.describe(`at ${viewport.width} × ${viewport.height}, by touch`, () => {
    test.use({ viewport, hasTouch: true });

    test('a language chosen says “Language saved.” in that language, in view', async ({
      page,
      freshOrg,
    }) => {
      await signInAs(page, freshOrg.api);
      await page.goto('/account');
      await expect(
        page.getByText(saidOn('en', 'account.profile.languageSaves')),
      ).toBeVisible();

      const picker = page.getByRole('combobox', { name: 'Language' });
      await scrollTo(picker, 'end');
      await picker.click();
      await page.getByRole('option', { name: '简体中文（测试版）' }).click();

      await expect(
        page.getByRole('status').filter({
          hasText: saidOn('zh-Hans', 'account.profile.languageSaved'),
        }),
      ).toBeInViewport({ ratio: 1 });
    });

    test('Save details says what it saved and where it shows, in view', async ({
      page,
      freshOrg,
    }) => {
      await signInAs(page, freshOrg.api);
      await page.goto('/account');
      await page.getByLabel('Job title').fill('Operations manager');
      const save = page.getByRole('button', { name: 'Save details' });
      const said = page
        .getByRole('status')
        .filter({ hasText: saidOn('en', 'account.details.saved') });

      for (const edge of ['end', 'start'] as const) {
        await scrollTo(save, edge);
        await save.click();
        await expect(said).toBeInViewport({ ratio: 1 });
        // Gone at the next change, so the next press says it again.
        await page.getByLabel('Extension').fill(edge === 'end' ? '214' : '215');
        await expect(said).toHaveCount(0);
      }
    });
  });
}
