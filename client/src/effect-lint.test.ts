// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { messageOf, refusalsOf } from './test/lint';

/**
 * Effects only in hook files (#720, ADR-095's R16), read through
 * eslint.config.js as npm run lint reads it: a component refuses React's
 * useEffect and useLayoutEffect, however it names them, while a hook file
 * and src/lib/ keep them, and a test's made-up component is left alone.
 */
const refusals = refusalsOf('foundation/no-effect-in-component');

const REFUSED = await messageOf('foundation/no-effect-in-component', 'refused');

const sample = (imports: string, body: string) =>
  `${imports}\nexport function Sample() {\n  ${body}\n  return null;\n}`;

const EFFECT = sample(
  "import { useEffect } from 'react';",
  'useEffect(() => {}, []);',
);

describe('an effect in a component', () => {
  it.each([
    ['useEffect', EFFECT],
    [
      'useLayoutEffect',
      sample(
        "import { useLayoutEffect } from 'react';",
        'useLayoutEffect(() => {}, []);',
      ),
    ],
    [
      'an effect imported under another name',
      sample(
        "import { useEffect as useOnce } from 'react';",
        'useOnce(() => {}, []);',
      ),
    ],
    [
      'an effect through React',
      sample(
        "import * as React from 'react';",
        'React.useEffect(() => {}, []);',
      ),
    ],
    [
      'an effect through React as a default import',
      sample(
        "import React from 'react';",
        'React.useLayoutEffect(() => {}, []);',
      ),
    ],
  ])('is refused: %s', async (_, code) => {
    expect(await refusals(code, 'src/sample/sample-card.tsx')).toEqual([
      REFUSED,
    ]);
  });

  it('is refused at each call', async () => {
    const code = sample(
      "import { useEffect, useLayoutEffect } from 'react';",
      'useEffect(() => {}, []);\n  useLayoutEffect(() => {}, []);',
    );
    expect(await refusals(code, 'src/sample/sample-card.tsx')).toEqual([
      REFUSED,
      REFUSED,
    ]);
  });

  it.each([
    // A hook file, and the shared hooks.
    'src/sample/use-sample.ts',
    'src/lib/use-sample.ts',
    'src/lib/sample.tsx',
    // A test's made-up component.
    'src/sample/sample-card.test.tsx',
    'src/test/sample.tsx',
  ])('is left alone in %s', async (filePath) => {
    expect(await refusals(EFFECT, filePath)).toEqual([]);
  });

  it.each([
    [
      'a shared hook',
      sample(
        "import { useResource } from '../lib/use-resource';",
        'useResource(() => Promise.resolve(null), []);',
      ),
    ],
    [
      'a hook of React that is not an effect',
      sample("import { useMemo } from 'react';", 'useMemo(() => 1, []);'),
    ],
    [
      'a function of the same name from elsewhere',
      sample(
        "import { useEffect } from './sample-effects';",
        'useEffect(() => {}, []);',
      ),
    ],
  ])('leaves a component its other calls: %s', async (_, code) => {
    expect(await refusals(code, 'src/sample/sample-card.tsx')).toEqual([]);
  });
});
