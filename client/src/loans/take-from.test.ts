import { describe, expect, it } from 'vitest';

import type { HandOverPlace, HandOverPlaces } from '../api/types.gen';
import { placesAbove } from '../locations/places-shown';
import { placesListed, startingPlace } from './take-from';

/** A place of the read, holding `count` of the record's line. */
function place(
  locationId: string,
  count: string,
  over: Partial<HandOverPlace> = {},
): HandOverPlace {
  return {
    locationId,
    locationName: locationId,
    locationCode: null,
    locationPath: [],
    type: 'shelf',
    hasPlacesInside: false,
    isAvailable: true,
    byHandOnly: false,
    lines: [{ lineId: 'line', canHandOver: count, byHand: count }],
    ...over,
  };
}

/** A place the goods leave by hand only, holding `count` there. */
function byHand(
  locationId: string,
  count: string,
  over: Partial<HandOverPlace> = {},
): HandOverPlace {
  return place(locationId, '0.0000', {
    byHandOnly: true,
    lines: [{ lineId: 'line', canHandOver: '0.0000', byHand: count }],
    ...over,
  });
}

const read = (...places: HandOverPlace[]): HandOverPlaces => ({
  lines: [{ lineId: 'line', sku: 'BOTTLE-A60', quantity: '20.0000' }],
  places,
});

// Main › Aisle › Shelf 1 and Shelf 2; Main › Quarantine.
const above = placesAbove(
  [
    ['main', null],
    ['aisle', 'main'],
    ['shelf-1', 'aisle'],
    ['shelf-2', 'aisle'],
    ['quarantine', 'main'],
  ].map(([id, parentId]) => ({
    id: id!,
    type: 'shelf',
    name: id!,
    code: null,
    parentId: parentId ?? null,
    isAvailable: id !== 'quarantine',
    isActive: true,
    holder: null,
    address: null,
  })),
);

const ids = (places: HandOverPlace[]) => places.map((each) => each.locationId);

describe('placesListed (ADR-099, S27a: Ship from’s rule)', () => {
  it('lists every exact place, a place above only where it hands over more, and of nested places handing over the same the highest alone', () => {
    const inside = { hasPlacesInside: true };
    const places = [
      place('main', '20.0000', inside),
      place('aisle', '20.0000', inside),
      place('shelf-1', '12.0000'),
      place('shelf-2', '8.0000'),
      byHand('quarantine', '1.0000', { isAvailable: false }),
    ];
    // The aisle hands over what Main does: Main alone.
    expect(ids(placesListed(places, above, null))).toEqual([
      'main',
      'shelf-1',
      'shelf-2',
      'quarantine',
    ]);
    // A site that adds nothing to one shelf is not listed beside it.
    expect(
      ids(
        placesListed(
          [place('main', '12.0000', inside), place('shelf-1', '12.0000')],
          above,
          null,
        ),
      ),
    ).toEqual(['shelf-1']);
  });

  it('lists a site the read gives as a whole, though it hands over no more than one place inside it, and a zone only where it hands over more (S32a)', () => {
    const site = { hasPlacesInside: true, type: 'site' };
    const zone = { hasPlacesInside: true, type: 'zone' };
    expect(
      ids(
        placesListed(
          [
            place('shelf-1', '20.0000'),
            place('shelf-2', '20.0000'),
            place('aisle', '20.0000', zone),
            place('main', '20.0000', site),
            byHand('quarantine', '4.0000', { isAvailable: false }),
          ],
          above,
          null,
        ),
      ),
    ).toEqual(['shelf-1', 'shelf-2', 'main', 'quarantine']);
  });

  it('keeps the place asked for though a place above hands over the same (S30a)', () => {
    const places = [
      place('main', '20.0000', { hasPlacesInside: true }),
      place('aisle', '20.0000', { hasPlacesInside: true }),
      place('shelf-1', '20.0000'),
    ];
    expect(ids(placesListed(places, above, 'aisle'))).toEqual([
      'aisle',
      'shelf-1',
    ]);
  });
});

describe('startingPlace (S27a, S30a, S32a)', () => {
  it('starts at the first listed, never at one the goods leave by hand only, and with those alone at none', () => {
    const places = [
      place('shelf-1', '20.0000'),
      byHand('quarantine', '20.0000', { isAvailable: false }),
    ];
    expect(startingPlace(read(...places), places, null)).toEqual({
      place: places[0],
      asked: null,
    });
    const onlyByHand = [places[1]!, byHand('shelf-2', '30.0000')];
    expect(
      startingPlace(read(...onlyByHand), onlyByHand, null).place,
    ).toBeNull();
  });

  it('starts at the place asked for where it hands over every line in full, never where the goods leave by hand only', () => {
    const places = [
      place('shelf-2', '20.0000'),
      place('shelf-1', '20.0000'),
      byHand('quarantine', '20.0000', { isAvailable: false }),
    ];
    expect(
      startingPlace(read(...places), places, 'shelf-1').place?.locationId,
    ).toBe('shelf-1');
    // It holds goods, by hand only: said so, never "holds nothing" (33).
    expect(startingPlace(read(...places), places, 'quarantine')).toEqual({
      place: places[0],
      asked: 'byHand',
    });
  });

  it('says why the place asked for is not chosen: it hands over only part, or nothing now', () => {
    const places = [place('shelf-1', '20.0000'), place('shelf-2', '8.0000')];
    expect(startingPlace(read(...places), places, 'shelf-2')).toEqual({
      place: places[0],
      asked: 'part',
    });
    expect(startingPlace(read(...places), places, 'gone').asked).toBe(
      'nothing',
    );
    const empty = [...places, place('aisle', '0.0000')];
    expect(startingPlace(read(...empty), empty, 'aisle').asked).toBe('nothing');
  });
});
