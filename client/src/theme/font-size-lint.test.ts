// @vitest-environment node
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/**
 * No font size written in a component (ADR-095's R20), read through
 * eslint.config.js as npm run lint reads it: a number, or a px, rem or em
 * value, in fontSize is refused, however the value gives it; a size worked
 * out from the theme passes, and the theme itself and a test are left
 * alone.
 */
// client/, from this file's own address, so the config is npm run lint's
// wherever Vitest was started. Without types: the samples are in no
// tsconfig, and the rule reads only the syntax.
const eslint = new ESLint({
  cwd: decodeURIComponent(new URL('../..', import.meta.url).pathname),
  overrideConfig: {
    languageOptions: { parserOptions: { projectService: false } },
  },
});

async function refusals(code: string, filePath: string) {
  const [result] = await eslint.lintText(`${code}\n`, { filePath });
  // A sample that does not parse would be left alone, testing nothing.
  expect(result.messages.filter(({ fatal }) => fatal)).toEqual([]);
  return result.messages
    .filter((message) => message.ruleId === 'foundation/no-written-font-size')
    .map((message) => message.message);
}

const REFUSED = expect.stringMatching(
  /^A font size comes from the theme, never written in a component: text takes a variant \(h5, h6, body1, body2, caption\) or rem\(TYPE\.…\) from src\/theme\/tokens\.ts, an icon fontSize="small", "large" or "inherit"\. A number is px, which ignores the person's text size \(ADR-075\)\.$/,
);

const sample = (sx: string) =>
  `import { Box } from '@mui/material';\nimport { rem } from '../theme/rem';\nimport { TEXT_SCALE } from '../theme/text-size';\nimport { TYPE } from '../theme/tokens';\nexport const Sample = ({ big }: { big: boolean }) => <Box sx={${sx}} />;`;

const COMPONENT = 'src/sample/sample-card.tsx';

describe('a font size in a component', () => {
  it.each([
    ['a number', '{ fontSize: 14 }'],
    ['in px', "{ fontSize: '14px' }"],
    ['in rem', "{ fontSize: '0.875rem' }"],
    ['in em', "{ fontSize: '1.15em' }"],
    ['in a template with nothing worked out', '{ fontSize: `20px` }'],
    ['its key as a string', "{ 'fontSize': 14 }"],
    ['a breakpoint', '{ fontSize: { xs: rem(TYPE.small), sm: 16 } }'],
    ['a branch', "{ fontSize: big ? '1.25rem' : rem(TYPE.body) }"],
    ['one side of a logical', '{ fontSize: big && 20 }'],
    ['inside a selector', "{ '& svg': { fontSize: 20 } }"],
    ['a function of the theme', '() => ({ fontSize: 14 })'],
  ])('is refused: %s', async (_, sx) => {
    expect(await refusals(sample(sx), COMPONENT)).toEqual([REFUSED]);
  });

  it('is refused at each size, a breakpoint array among them', async () => {
    expect(
      await refusals(sample("{ fontSize: [12, '1rem'] }"), COMPONENT),
    ).toEqual([REFUSED, REFUSED]);
  });

  it('is refused in a style prop', async () => {
    expect(
      await refusals(
        'export const Sample = () => <span style={{ fontSize: 12 }} />;',
        COMPONENT,
      ),
    ).toEqual([REFUSED]);
  });

  it('is refused in a style object kept in a file of its own', async () => {
    expect(
      await refusals(
        'export const BADGE = { fontWeight: 700, fontSize: 14 } as const;',
        'src/sample/badge.ts',
      ),
    ).toEqual([REFUSED]);
  });

  it.each([
    ['a token in rem', '{ fontSize: rem(TYPE.small) }'],
    ['inherited', "{ fontSize: 'inherit' }"],
    [
      'a size worked out in a template',
      '{ fontSize: `${TEXT_SCALE.large / TEXT_SCALE.standard}em` }',
    ],
    ['numbers beside it', '{ fontWeight: 700, lineHeight: 1.5, mt: 2 }'],
  ])('passes: %s', async (_, sx) => {
    expect(await refusals(sample(sx), COMPONENT)).toEqual([]);
  });

  it("passes an icon's size by name", async () => {
    expect(
      await refusals(
        'import Add from \'@mui/icons-material/Add\';\nexport const Sample = () => <Add fontSize="small" />;',
        COMPONENT,
      ),
    ).toEqual([]);
  });

  it.each([
    'src/theme/sample.tsx',
    'src/sample/sample-card.test.tsx',
    'src/test/sample.tsx',
  ])('is left alone in %s', async (filePath) => {
    expect(await refusals(sample('{ fontSize: 14 }'), filePath)).toEqual([]);
  });
});
