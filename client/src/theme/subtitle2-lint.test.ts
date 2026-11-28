// @vitest-environment node
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/**
 * No subtitle2 (#593, ADR-095's R22), read through eslint.config.js as npm
 * run lint reads it: the name is refused written as a string anywhere in the
 * app's code, however it reaches a variant; the five type sizes pass, and a
 * test is left alone.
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
    .filter((message) => message.ruleId === 'foundation/no-subtitle2')
    .map((message) => message.message);
}

const REFUSED = expect.stringMatching(
  /^A type size is one of five, h5, h6, body1, body2 or caption \(\.claude\/rules\/ui\.md\), never subtitle2, which the theme does not set, so it keeps MUI's own line height and letter spacing \(#593\)\.$/,
);

const sample = (jsx: string) =>
  `import { Typography } from '@mui/material';\nimport { NameAndEmail } from '../components/who-and-when';\nexport const Sample = ({ big, nameVariant }: { big: boolean; nameVariant: 'body2' }) => ${jsx};`;

const COMPONENT = 'src/sample/sample-card.tsx';

describe('subtitle2 in the app', () => {
  it.each([
    ['as a variant', '<Typography variant="subtitle2">Name</Typography>'],
    [
      'in braces',
      '<Typography variant={\'subtitle2\'} component="h3">Name</Typography>',
    ],
    [
      'in a template with nothing worked out',
      '<Typography variant={`subtitle2`}>Name</Typography>',
    ],
    [
      'one branch',
      "<Typography variant={big ? 'subtitle2' : 'body2'}>Name</Typography>",
    ],
    [
      'a prop passed on to a variant',
      '<NameAndEmail name="Ada" email={null} nameVariant="subtitle2" />',
    ],
    [
      "sx's typography",
      "<Typography sx={{ typography: 'subtitle2' }}>Name</Typography>",
    ],
  ])('is refused: %s', async (_, jsx) => {
    expect(await refusals(sample(jsx), COMPONENT)).toEqual([REFUSED]);
  });

  it('is refused in a type that offers it', async () => {
    expect(
      await refusals(
        "export type NameVariant = 'body2' | 'subtitle2';",
        COMPONENT,
      ),
    ).toEqual([REFUSED]);
  });

  it('is refused in a variable, in a file of its own', async () => {
    expect(
      await refusals(
        "export const HEADING = 'subtitle2' as const;",
        'src/sample/heading.ts',
      ),
    ).toEqual([REFUSED]);
  });

  it('is refused at each place', async () => {
    expect(
      await refusals(
        sample(
          '<><Typography variant="subtitle2">A</Typography><Typography variant="subtitle2">B</Typography></>',
        ),
        COMPONENT,
      ),
    ).toEqual([REFUSED, REFUSED]);
  });

  it.each(['h5', 'h6', 'body1', 'body2', 'caption'])(
    'passes %s, one of the five',
    async (variant) => {
      expect(
        await refusals(
          sample(`<Typography variant="${variant}">Name</Typography>`),
          COMPONENT,
        ),
      ).toEqual([]);
    },
  );

  it.each([
    [
      'a variant kept in a variable',
      '<Typography variant={nameVariant}>Name</Typography>',
    ],
    [
      'a comment that names it',
      '<Typography variant="body2">{/* once subtitle2 */}Name</Typography>',
    ],
    [
      'a string with more in it',
      '<Typography variant="body2" data-was="subtitle2 here">Name</Typography>',
    ],
  ])('passes %s', async (_, jsx) => {
    expect(await refusals(sample(jsx), COMPONENT)).toEqual([]);
  });

  it.each(['src/sample/sample-card.test.tsx', 'src/test/sample.tsx'])(
    'is left alone in %s',
    async (filePath) => {
      expect(
        await refusals(
          sample('<Typography variant="subtitle2">Name</Typography>'),
          filePath,
        ),
      ).toEqual([]);
    },
  );
});
