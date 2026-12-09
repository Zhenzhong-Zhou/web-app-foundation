import { describe, expect, it } from 'vitest';

/**
 * Every source, its tests left out: a dialog that saves holds every way
 * out while its save is on its way, as `DialogFooter` holds Cancel
 * (ADR-090's review, finding 21). Its `onClose` is withheld then,
 * `submitting ? undefined : close`, which MUI reads for Escape and a click
 * outside, and the paper's Close, which it gives the theme's dialogs on a
 * phone, is drawn disabled. A `close` that only returns early while saving
 * left that Close looking live, a button that did nothing.
 */
const SOURCES = import.meta.glob<string>(['../**/*.tsx', '!../**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Dialogs in a file that saves, whose own `onClose` saves nothing. */
const SAVES_NOTHING = new Map<string, string>([
  [
    '../roles/role-editor-page.tsx',
    'The page saves; its dialog asks whether to leave, and saves nothing',
  ],
  [
    '../supplier-returns/new-supplier-return-dialog.tsx',
    'The chooser saves nothing; the two dialogs it opens hold their own',
  ],
]);

/** Each `<Dialog …>`'s `onClose`, as written. */
const closesOf = (source: string) =>
  [...source.matchAll(/<Dialog\b(?:(?!<)[\s\S])*?onClose=\{([^}]*)\}/g)].map(
    (match) => match[1],
  );

describe('a dialog that saves', () => {
  it('withholds its onClose while the save is on its way', () => {
    const open = Object.entries(SOURCES)
      .filter(
        ([file, source]) =>
          /\buseSubmit\b/.test(source) && !SAVES_NOTHING.has(file),
      )
      .flatMap(([file, source]) =>
        closesOf(source)
          .filter((close) => !/\?\s*undefined\s*:/.test(close))
          .map((close) => `${file}: onClose={${close}}`),
      );

    expect(open).toEqual([]);
  });
});
