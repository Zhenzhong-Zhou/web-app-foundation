// @vitest-environment node
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/**
 * Browser tests wait for what they check (ADR-095's R21), read through
 * eslint.config.js as npm run lint reads it: waitForTimeout and networkidle
 * are refused in the browser tests and their support, however they are
 * written; a wait on what the test checks passes.
 */
// client/, from this file's own address, so the config is npm run lint's
// wherever Vitest was started. Without types: the samples are in no
// tsconfig, and the rule reads only the syntax.
const eslint = new ESLint({
  cwd: decodeURIComponent(new URL('..', import.meta.url).pathname),
  overrideConfig: {
    languageOptions: { parserOptions: { projectService: false } },
  },
});

async function refusals(code: string, filePath = 'e2e/sample.spec.ts') {
  const [result] = await eslint.lintText(`${code}\n`, { filePath });
  // A sample that does not parse would be left alone, testing nothing.
  expect(result.messages.filter(({ fatal }) => fatal)).toEqual([]);
  return result.messages
    .filter((message) => message.ruleId === 'foundation/no-blind-wait')
    .map((message) => message.message);
}

const TIME = expect.stringMatching(
  /^A browser test waits for what it checks, never for a time, which is too short on a slow runner and wasted on a fast one: an expect that retries \(toBeVisible, toHaveText, expect\.poll\), or a request or response it names\. A time that is itself the check moves with page\.clock\.$/,
);
const IDLE = expect.stringMatching(
  /^A browser test waits for what it checks, never for networkidle, which can come before the screen asks for its lists \(#445\): an expect that retries \(toBeVisible, toHaveText, expect\.poll\), or a request or response it names\.$/,
);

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
