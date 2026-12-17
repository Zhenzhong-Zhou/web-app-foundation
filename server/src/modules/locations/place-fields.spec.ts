import { randomUUID } from 'node:crypto';

import { placeIdsOf } from './place-fields';

describe('placeIdsOf: the places a request names, for the guard on a holder’s place (ADR-099, R1; #874’s 54)', () => {
  const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()];

  it('names none where the request names no place field', () => {
    expect(
      placeIdsOf({
        method: 'PATCH',
        route: '/v1/orders/{id}',
        params: { id: a },
        query: {},
        body: { reference: 'PO-1', partnerId: b, lines: [{ variantId: c }] },
      }),
    ).toEqual([]);
  });

  it('reads only a value shaped as an id', () => {
    expect(
      placeIdsOf({
        method: 'POST',
        route: '/v1/stock/movements',
        body: {
          fromLocationId: 'Main',
          toLocationId: 42,
          locationId: { id: a },
          deliverToId: [b, 'Dock'],
        },
      }),
    ).toEqual([b]);
  });

  it('finds every place at any depth, in the path, the query and the body, each once', () => {
    expect(
      placeIdsOf({
        method: 'POST',
        route: '/v1/orders/{id}/shipments',
        params: { id: c },
        query: { sourceLocationId: c },
        body: {
          fromLocationId: a,
          lines: [
            { lineId: c, lots: [{ lotId: c, locationId: b }] },
            { lineId: c, lots: [{ lotId: c, locationId: a }] },
          ],
        },
      }).sort(),
    ).toEqual([a, b, c].sort());
  });

  it('leaves a read’s filter and a category’s parent as they are, on their routes alone', () => {
    expect(
      placeIdsOf({
        method: 'GET',
        route: '/v1/stock/by-code/{variantId}/places',
        params: { variantId: a },
        query: { locationId: b },
      }),
    ).toEqual([]);
    expect(
      placeIdsOf({
        method: 'PATCH',
        route: '/v1/products/categories/{id}',
        body: { parentId: b },
      }),
    ).toEqual([]);
    expect(
      placeIdsOf({
        method: 'POST',
        route: '/v1/production-orders',
        body: { locationId: b, parentId: a },
      }).sort(),
    ).toEqual([a, b].sort());
  });
});
