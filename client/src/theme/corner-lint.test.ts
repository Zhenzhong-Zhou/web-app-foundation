// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { messageOf, refusalsOf } from '../test/lint';

/**
 * No numeric corner (#505's 51, ADR-095's R19), read through
 * eslint.config.js as npm run lint reads it: in sx a number in borderRadius
 * multiplies the theme's corner, so the app refuses one, however the value
 * gives it, but for 0 and 999; a corner from RADIUS passes, and a test is
 * left alone.
 */
const refusals = refusalsOf('foundation/no-numeric-corner');

const REFUSED = await messageOf('foundation/no-numeric-corner', 'refused');

const sample = (sx: string) =>
  `import { Box } from '@mui/material';\nimport { RADIUS } from './tokens';\nexport const Sample = ({ round }: { round: boolean }) => <Box sx={${sx}} />;`;

const COMPONENT = 'src/sample/sample-card.tsx';

describe('a corner in sx', () => {
  it.each([
    ['a number', '{ borderRadius: 1 }'],
    ['a fraction', '{ borderRadius: 1.5 }'],
    ['its key as a string', "{ 'borderRadius': 2 }"],
    ['a breakpoint', '{ borderRadius: { xs: 0, sm: 1 } }'],
    ['a branch', '{ borderRadius: round ? 999 : 2 }'],
    ['one side of a logical', '{ borderRadius: round && 2 }'],
    ['inside a selector', "{ '& img': { borderRadius: 1 } }"],
    ['a function of the theme', '() => ({ borderRadius: 1 })'],
  ])('is refused: %s', async (_, sx) => {
    expect(await refusals(sample(sx), COMPONENT)).toEqual([REFUSED]);
  });

  it('is refused at each number, a breakpoint array among them', async () => {
    expect(
      await refusals(sample('{ borderRadius: [1, 2] }'), COMPONENT),
    ).toEqual([REFUSED, REFUSED]);
  });

  it('is refused in a style object kept in a file of its own', async () => {
    expect(
      await refusals(
        'export const PLATE = { bgcolor: "white", borderRadius: 1, p: 0.5 } as const;',
        'src/sample/plate.ts',
      ),
    ).toEqual([REFUSED]);
  });

  it.each([
    ['square', '{ borderRadius: 0 }'],
    ['round', '{ borderRadius: 999 }'],
    ['a branch of the two', '{ borderRadius: round ? 999 : 0 }'],
    ['a token in pixels', '{ borderRadius: `${RADIUS.panel}px` }'],
    ['a share', "{ borderRadius: '50%' }"],
    [
      'a number beside it',
      '{ border: 1, borderRadius: `${RADIUS.control}px`, p: 2 }',
    ],
  ])('passes: %s', async (_, sx) => {
    expect(await refusals(sample(sx), COMPONENT)).toEqual([]);
  });

  it.each(['src/sample/sample-card.test.tsx', 'src/test/sample.tsx'])(
    'is left alone in %s',
    async (filePath) => {
      expect(await refusals(sample('{ borderRadius: 1 }'), filePath)).toEqual(
        [],
      );
    },
  );
});
