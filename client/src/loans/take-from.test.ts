import { describe, expect, it } from 'vitest';

import type { HandOverPlace, HandOverPlaces } from '../api/types.gen';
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
    listed: true,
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

const ids = (places: HandOverPlace[]) => places.map((each) => each.locationId);

describe('placesListed (ADR-099, S30a; #882, R7)', () => {
  it('keeps the place asked for though a place above hands over the same (S30a)', () => {
    // The server lists neither place above Shelf 1, which each hands over
    // no more than it does.
    const above = { hasPlacesInside: true, listed: false };
    const places = [
      place('main', '20.0000', above),
      place('aisle', '20.0000', above),
      place('shelf-1', '20.0000'),
    ];
    expect(ids(placesListed(places, null))).toEqual(['shelf-1']);
    expect(ids(placesListed(places, 'aisle'))).toEqual(['aisle', 'shelf-1']);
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
