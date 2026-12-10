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
    lines: [{ lineId: 'line', canHandOver: count }],
    ...over,
  };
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
      place('quarantine', '1.0000', { isAvailable: false }),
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

describe('startingPlace (S27a, S30a)', () => {
  it('starts at the first listed, never at one not available', () => {
    const places = [
      place('shelf-1', '20.0000'),
      place('quarantine', '20.0000', { isAvailable: false }),
    ];
    expect(startingPlace(read(...places), places, null)).toEqual({
      place: places[0],
      asked: null,
    });
    const onlyQuarantine = [places[1]!];
    expect(
      startingPlace(read(...onlyQuarantine), onlyQuarantine, null).place,
    ).toBeNull();
  });

  it('starts at the place asked for where it hands over every line in full, a place not available among them', () => {
    const places = [
      place('shelf-1', '20.0000'),
      place('quarantine', '20.0000', { isAvailable: false }),
    ];
    expect(
      startingPlace(read(...places), places, 'quarantine').place?.locationId,
    ).toBe('quarantine');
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
