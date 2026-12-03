import { printsFor, REPRINT_EVERY } from './write-pick-lists';

describe('printsFor', () => {
  it('prints every second sale once and every tenth twice, by position', () => {
    const prints = Array.from({ length: 21 }, (_, position) =>
      printsFor(position),
    );

    expect(prints).toEqual([
      2, 0, 1, 0, 1, 0, 1, 0, 1, 0, 2, 0, 1, 0, 1, 0, 1, 0, 1, 0, 2,
    ]);
  });

  it('prints half the sales, a fifth of those twice, whatever their number', () => {
    const total = 1_000;
    const printed = Array.from({ length: total }, (_, p) => printsFor(p));

    expect(printed.filter((count) => count > 0)).toHaveLength(total / 2);
    expect(printed.filter((count) => count === 2)).toHaveLength(
      total / 2 / REPRINT_EVERY,
    );
  });
});
