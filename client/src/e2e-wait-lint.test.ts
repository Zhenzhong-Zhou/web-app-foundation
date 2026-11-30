// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { messageOf, refusalsOf } from './test/lint';

/**
 * Browser tests wait for what they check (ADR-095's R21), read through
 * eslint.config.js as npm run lint reads it: waitForTimeout and networkidle
 * are refused in the browser tests and their support, however they are
 * written; a wait on what the test checks passes.
 */
const refusals = refusalsOf('foundation/no-blind-wait', 'e2e/sample.spec.ts');

const TIME = await messageOf('foundation/no-blind-wait', 'time');
const IDLE = await messageOf('foundation/no-blind-wait', 'idle');

describe('a wait in a browser test', () => {
  it.each([
    'await page.waitForTimeout(400);',
    // Another page, as welcome.spec.ts's newcomer.
    'await newcomer.waitForTimeout(9_000);',
    'await page.mainFrame().waitForTimeout(100);',
    'await page?.waitForTimeout(100);',
    "await page['waitForTimeout'](100);",
    // Not called here, but called through.
    'const pause = page.waitForTimeout.bind(page);',
  ])('is refused for a time: %s', async (code) => {
    expect(await refusals(code)).toEqual([TIME]);
  });

  it.each([
    "await page.waitForLoadState('networkidle');",
    'await page.waitForLoadState(`networkidle`);',
    "await page.waitForLoadState(slow ? 'networkidle' : 'load');",
    "await page.goto('/orders', { waitUntil: 'networkidle' });",
    "await page.reload({ waitUntil: 'networkidle' });",
    "await page.waitForURL('/orders', { waitUntil: 'networkidle' });",
    // Kept in a variable, for either.
    "const QUIET = 'networkidle' as const;",
  ])('is refused for networkidle: %s', async (code) => {
    expect(await refusals(code)).toEqual([IDLE]);
  });

  it('is refused at each wait', async () => {
    expect(
      await refusals(
        "await page.waitForLoadState('networkidle');\nawait page.waitForTimeout(100);",
      ),
    ).toEqual([IDLE, TIME]);
  });

  it('is refused in the tests’ support too', async () => {
    expect(
      await refusals(
        "export const settled = (page: Page) => page.waitForLoadState('networkidle');",
        'e2e/support/sample.ts',
      ),
    ).toEqual([IDLE]);
  });

  it.each([
    // A wait on what the test checks.
    "await expect(page.getByRole('heading', { level: 1 })).toBeVisible();",
    'await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);',
    "await page.waitForResponse('**/v1/products?*');",
    'await page.clock.fastForward(61_000);',
    // Load states that are the page's own.
    "await page.waitForLoadState('load');",
    'await page.waitForLoadState();',
    "await page.goto('/login', { waitUntil: 'commit' });",
    // A test's own time limit is not a wait.
    'test.setTimeout(60_000);',
    // A comment is not code, nor a sentence that names it.
    '// No waitForTimeout, and no networkidle.',
    "const reason = 'as networkidle would, but counted from now';",
  ])('is left alone: %s', async (code) => {
    expect(await refusals(code)).toEqual([]);
  });
});
