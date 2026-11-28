import { resolve } from 'node:path';

import { ESLint } from 'eslint';

/**
 * No explicit `any` on the server (ADR-095's R18), read through
 * eslint.config.mjs as `npm run lint:ci` reads it: a planted `any` is an
 * error, so lint fails on it, and the same code with `unknown` passes. The
 * samples are in no tsconfig, so the project service takes them as the one
 * default-project file each; the rest of the config is the real one.
 */
const SAMPLE = 'src/any-sample.ts';

// server/, from this file's own address, so the config is lint's wherever
// Vitest was started.
const eslint = new ESLint({
  cwd: resolve(__dirname, '..'),
  overrideConfig: {
    languageOptions: {
      parserOptions: { projectService: { allowDefaultProject: [SAMPLE] } },
    },
  },
});

async function messages(code: string) {
  const [result] = await eslint.lintText(`${code}\n`, { filePath: SAMPLE });
  // A sample that does not parse would pass, testing nothing.
  expect(result.messages.filter(({ fatal }) => fatal)).toEqual([]);
  return result.messages;
}

const refusals = async (code: string) =>
  (await messages(code)).filter(
    ({ ruleId }) => ruleId === '@typescript-eslint/no-explicit-any',
  );

describe('an explicit any', () => {
  // The first lint builds the type program, the one slow step; the samples
  // after it take milliseconds.
  beforeAll(() => messages('export const one = 1;'), 60_000);

  it.each([
    ['a parameter', 'export const one = (value: any) => value;'],
    ['a variable', 'export const one: any = 1;'],
    ['a return type', 'export function one(): any { return 1; }'],
    ['a generic argument', 'export const one: Array<any> = [];'],
    ['a cast', 'export const one = JSON.parse("1") as any;'],
  ])('is an error: %s', async (_, code) => {
    const found = await refusals(code);
    expect(found).toHaveLength(1);
    // Severity 2 is an error: lint:ci fails on it, and ESLint's
    // suppressions record an error alone.
    expect(found[0].severity).toBe(2);
  });

  it('is refused at each place', async () => {
    const code = 'export const one = (a: any, b: any) => [a, b];';
    expect(await refusals(code)).toHaveLength(2);
  });

  it('is left to unknown, which passes', async () => {
    const code = 'export const one = (value: unknown) => String(value);';
    expect(await messages(code)).toEqual([]);
  });
});
