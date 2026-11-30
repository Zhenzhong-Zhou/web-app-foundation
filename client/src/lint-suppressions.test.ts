import { describe, expect, it } from 'vitest';

import suppressions from '../eslint-suppressions.json';

/**
 * eslint-suppressions.json records the cases each rule of
 * eslint-plugin/ found when it came (ADR-095), and only shrinks. Lint
 * fails on an entry that counts more cases than its file still has, but it
 * reads only the files it lints, so an entry for a file deleted or renamed
 * would stay without a word, and a new file at that path inherit it.
 * `npx eslint . --prune-suppressions` takes such an entry out.
 */
// The folders the rules read, keyed from client/ as /src/… and /e2e/….
const FILES = import.meta.glob('/{src,e2e}/**/*.{ts,tsx}');

describe('eslint-suppressions.json', () => {
  it('names only files that are there', () => {
    expect(
      Object.keys(suppressions).filter((file) => !(`/${file}` in FILES)),
    ).toEqual([]);
  });
});
