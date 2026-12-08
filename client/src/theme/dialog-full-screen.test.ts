import { describe, expect, it } from 'vitest';

/**
 * Every source, its tests left out: a form dialog fills a phone's screen
 * by the theme's CSS at the breakpoint (ADR-090, amended December 2026;
 * #567), so its first paint is right and the next dialog gets it too. A
 * dialog that asks the window's width itself, `fullScreen={phone}`, as
 * five did, would draw a card first and then the whole screen, and keep
 * its own copy of the rule. Only a dialog that is always the whole
 * screen, the lookup, Help on a phone and the image viewer, says so, as a
 * bare `fullScreen`.
 */
const SOURCES = import.meta.glob<string>(['../**/*.tsx', '!../**/*.test.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('a dialog full screen on a phone', () => {
  it('is never set from the window’s width in a dialog’s own file', () => {
    const asking = Object.entries(SOURCES)
      .filter(([, source]) => /\bfullScreen=\{/.test(source))
      .map(([file]) => file);

    expect(asking).toEqual([]);
  });
});
