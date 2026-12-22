import { describe, expect, it } from 'vitest';

import { countFateOf, countOf } from './write-count-sheets';

const fates = (open: boolean) =>
  Array.from({ length: 20 }, (_, position) => countFateOf(position, open));

describe('countFateOf', () => {
  it('submits the largest, and cancels every tenth', () => {
    expect(fates(false)[0]).toBe('submitted');
    expect(fates(false).filter((fate) => fate === 'cancelled')).toHaveLength(2);
    expect(fates(false).filter((fate) => fate === 'submitted')).toHaveLength(
      18,
    );
  });

  it('keeps one to review and one counting only where asked', () => {
    expect(fates(true).slice(0, 3)).toEqual([
      'submitted',
      'to_review',
      'counting',
    ]);
    expect(fates(false)).not.toContain('to_review');
    expect(fates(false)).not.toContain('counting');
  });
});

describe('countOf', () => {
  it('counts one line in ten differently from its book, over and short alike', () => {
    const counts = Array.from({ length: 100 }, (_, line) => countOf(line));
    expect(counts.filter((count) => count === 'over')).toHaveLength(5);
    expect(counts.filter((count) => count === 'short')).toHaveLength(5);
  });
});
