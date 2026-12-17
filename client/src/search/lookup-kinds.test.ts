import { describe, expect, it } from 'vitest';

import type { LookupResult } from '../api/types.gen';
import { isKnownKind, listOf, pathOf } from './lookup-kinds';

describe('where an item opens', () => {
  it('opens its page under Items', () => {
    const result = { id: 'variant-1', productId: 'product-1' } as LookupResult;

    expect(pathOf('item', result)).toBe('/items/product-1');
  });

  it('opens Show all in Items on All, discontinued included, with the search (ADR-092)', () => {
    expect(listOf('item', 'calm 90')).toBe(
      '/items?tab=all&discontinued=include&search=calm%2090',
    );
  });
});

describe('where a supplier return opens', () => {
  it('opens its own page, and Show all in Returns, To suppliers, with the search (ADR-098, R8)', () => {
    const result = { id: 'return-1' } as LookupResult;

    expect(pathOf('supplierReturn', result)).toBe('/supplier-returns/return-1');
    expect(listOf('supplierReturn', 'SR-000007')).toBe(
      '/return-authorizations?tab=suppliers&search=SR-000007',
    );
  });
});

describe('where a lent record opens', () => {
  it('opens its own page, and Show all in Lent and borrowed, Lent, with the search (ADR-099, R8)', () => {
    const result = { id: 'lr-1' } as LookupResult;

    expect(pathOf('lentRecord', result)).toBe('/lent-records/lr-1');
    expect(listOf('lentRecord', 'LN-000001')).toBe(
      '/lent-records?search=LN-000001',
    );
  });

  it('opens Show all in On consignment for a consignment record, by its kind (ADR-099, amended, R9)', () => {
    expect(listOf('lentRecord', 'CSG-000003', 'consignment')).toBe(
      '/lent-records?tab=consignment&search=CSG-000003',
    );
    expect(listOf('lentRecord', 'LN-000001', 'loan')).toBe(
      '/lent-records?search=LN-000001',
    );
  });
});

describe('where a borrowed record opens', () => {
  it('opens its own page, and Show all in Lent and borrowed, Borrowed, with the search (ADR-099, R7, R8)', () => {
    const result = { id: 'bw-1' } as LookupResult;

    expect(pathOf('borrowedRecord', result)).toBe('/borrowed-records/bw-1');
    expect(listOf('borrowedRecord', 'BW-000001')).toBe(
      '/lent-records?tab=borrowed&search=BW-000001',
    );
  });
});

describe('a kind this build does not know', () => {
  it('is told apart from the kinds it knows (ADR-099, S14a)', () => {
    expect(isKnownKind('consignment')).toBe(false);
    expect(isKnownKind('lentRecord')).toBe(true);
    expect(isKnownKind('lot')).toBe(true);
  });
});
