import {
  consignmentFateOf,
  consignmentLinesOf,
  HEAVY_ON_CONSIGNMENT,
  HEAVY_PARTLY_SOLD,
} from './write-consignment';
import { HEAVY_TO_HAND_OVER, lentFateOf } from './write-loans';

describe('consignmentFateOf', () => {
  it('leaves one record in ten to hand over, four with a store, four closed and one cancelled, by position', () => {
    const fates = Array.from({ length: 10 }, (_, position) =>
      consignmentFateOf(position),
    );

    expect(fates).toEqual([
      'to_hand_over',
      'on_consignment',
      'on_consignment',
      'partly_sold',
      'sold_out',
      'sold_out',
      'back',
      'sold_and_back',
      'day_moved',
      'cancelled',
    ]);
  });

  it('holds the shares the lent records have, in every hundred', () => {
    const consignment = Array.from({ length: 100 }, (_, position) =>
      consignmentFateOf(position),
    );
    const lent = Array.from({ length: 100 }, (_, position) =>
      lentFateOf(position),
    );
    const withHolder = (fate: string) =>
      [
        'on_consignment',
        'partly_sold',
        'day_moved',
        'lent',
        'moved',
        'partly_back',
      ].includes(fate);
    const closed = (fate: string) =>
      ['sold_out', 'back', 'sold_and_back', 'closed'].includes(fate);

    expect(consignment.filter(withHolder)).toHaveLength(
      lent.filter(withHolder).length,
    );
    expect(consignment.filter(closed)).toHaveLength(lent.filter(closed).length);
    expect(consignment.filter((fate) => fate === 'to_hand_over')).toHaveLength(
      10,
    );
    expect(consignment.filter((fate) => fate === 'cancelled')).toHaveLength(10);
  });

  it('reports sold in five records of ten, so each has rows in both tables of sales', () => {
    const reporting = Array.from({ length: 10 }, (_, position) =>
      consignmentFateOf(position),
    ).filter((fate) =>
      ['partly_sold', 'day_moved', 'sold_out', 'sold_and_back'].includes(fate),
    );

    expect(reporting).toHaveLength(5);
  });
});

describe('consignmentLinesOf', () => {
  it('gives the first to hand over and the first on consignment eight lines, the first partly sold six, and the rest one to four', () => {
    expect(consignmentFateOf(0)).toBe('to_hand_over');
    expect(consignmentLinesOf(0)).toBe(HEAVY_TO_HAND_OVER);
    expect(consignmentFateOf(1)).toBe('on_consignment');
    expect(consignmentLinesOf(1)).toBe(HEAVY_ON_CONSIGNMENT);
    expect(consignmentFateOf(3)).toBe('partly_sold');
    expect(consignmentLinesOf(3)).toBe(HEAVY_PARTLY_SOLD);

    const others = Array.from({ length: 100 }, (_, position) => position)
      .filter((position) => ![0, 1, 3].includes(position))
      .map(consignmentLinesOf);

    expect(Math.min(...others)).toBe(1);
    expect(Math.max(...others)).toBe(4);
  });
});
