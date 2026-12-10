import {
  borrowedFateOf,
  HEAVY_PARTLY_BACK,
  HEAVY_TO_HAND_OVER,
  lentFateOf,
  lineCountOf,
} from './write-loans';

describe('lentFateOf', () => {
  it('leaves one record in ten to hand over, four with a holder, four closed and one cancelled, by position', () => {
    const fates = Array.from({ length: 10 }, (_, position) =>
      lentFateOf(position),
    );

    expect(fates).toEqual([
      'to_hand_over',
      'lent',
      'lent',
      'partly_back',
      'back',
      'back',
      'back',
      'closed',
      'moved',
      'cancelled',
    ]);
  });

  it('repeats the same ten for every hundred', () => {
    const fates = Array.from({ length: 100 }, (_, position) =>
      lentFateOf(position),
    );

    expect(fates.filter((fate) => fate === 'to_hand_over')).toHaveLength(10);
    expect(
      fates.filter((fate) => ['lent', 'moved', 'partly_back'].includes(fate)),
    ).toHaveLength(40);
    expect(
      fates.filter((fate) => fate === 'back' || fate === 'closed'),
    ).toHaveLength(40);
    expect(fates.filter((fate) => fate === 'cancelled')).toHaveLength(10);
  });
});

describe('borrowedFateOf', () => {
  it('leaves three in ten borrowed, one moved, one partly back, four given back, one with a part lost and one cancelled', () => {
    const fates = Array.from({ length: 10 }, (_, position) =>
      borrowedFateOf(position),
    );

    expect(fates).toEqual([
      'borrowed',
      'moved',
      'partly_back',
      'back',
      'back',
      'back',
      'lost',
      'borrowed',
      'borrowed',
      'cancelled',
    ]);
  });
});

describe('lineCountOf', () => {
  it('gives the first record to hand over and the first partly back the many lines perf reads, and the rest one to four', () => {
    expect(lentFateOf(0)).toBe('to_hand_over');
    expect(lineCountOf(0)).toBe(HEAVY_TO_HAND_OVER);
    expect(lentFateOf(3)).toBe('partly_back');
    expect(lineCountOf(3)).toBe(HEAVY_PARTLY_BACK);

    const others = Array.from({ length: 100 }, (_, position) => position)
      .filter((position) => position !== 0 && position !== 3)
      .map(lineCountOf);

    expect(Math.min(...others)).toBe(1);
    expect(Math.max(...others)).toBe(4);
  });
});
