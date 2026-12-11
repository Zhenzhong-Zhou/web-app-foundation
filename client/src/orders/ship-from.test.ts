import { describe, expect, it } from 'vitest';

import type { Location, ShipFromPlace } from '../api/types.gen';
import {
  placesAbove,
  placesOffered,
  placesShown,
  startingPlace,
} from './ship-from';

/** A place of the tree, available and active. */
function place(id: string, type: string, parentId: string | null): Location {
  return {
    id,
    type,
    name: id,
    code: null,
    parentId,
    isAvailable: true,
    isActive: true,
    holder: null,
    address: null,
  };
}

// Main warehouse › Aisle 1 › Shelf 1-A and Shelf 1-B; Office, a site of
// its own with one shelf.
const TREE = [
  place('main', 'site', null),
  place('aisle', 'zone', 'main'),
  place('shelf-a', 'shelf', 'aisle'),
  place('shelf-b', 'shelf', 'aisle'),
  place('office', 'site', null),
  place('desk', 'shelf', 'office'),
];

/** A place as the read gives it, with what it can ship of each line. */
function offered(
  locationId: string,
  hasPlacesInside: boolean,
  canShip: string[],
): ShipFromPlace {
  return {
    locationId,
    locationName: locationId,
    locationCode: null,
    locationPath: [],
    type: hasPlacesInside ? 'site' : 'shelf',
    hasPlacesInside,
    lines: canShip.map((quantity, index) => ({
      lineId: `line-${index}`,
      outstanding: '500.0000',
      canShip: quantity,
      heldForOthers: '0.0000',
      notHere: '0.0000',
      expired: '0.0000',
      expiredLots: [],
      shortDated: '0.0000',
    })),
  };
}

describe('placesShown (ADR-097, S14)', () => {
  const above = placesAbove(TREE);
  const shown = (places: ShipFromPlace[]) =>
    placesShown(places, above).map((each) => each.locationId);

  it('shows a site that ships more than any one shelf inside it, and not its zone that ships the same', () => {
    expect(
      shown([
        offered('main', true, ['338.0000', '6.0000']),
        offered('aisle', true, ['338.0000', '6.0000']),
        offered('shelf-b', false, ['300.0000', '6.0000']),
        offered('shelf-a', false, ['200.0000', '0.0000']),
      ]),
    ).toEqual(['main', 'shelf-b', 'shelf-a']);
  });

  it('leaves out a site that adds nothing to its one shelf, and shows every exact place', () => {
    expect(
      shown([
        offered('office', true, ['40.0000']),
        offered('desk', false, ['40.0000']),
        offered('main', true, ['30.0000']),
        offered('aisle', true, ['30.0000']),
        offered('shelf-a', false, ['30.0000']),
      ]),
    ).toEqual(['desk', 'shelf-a']);
  });

  it('of a site and its zone that ship the same, shows the site alone, beside its shelves', () => {
    expect(
      shown([
        offered('main', true, ['50.0000']),
        offered('aisle', true, ['50.0000']),
        offered('shelf-a', false, ['20.0000']),
        offered('shelf-b', false, ['30.0000']),
      ]),
    ).toEqual(['main', 'shelf-a', 'shelf-b']);
  });

  it('shows every place the read gives where the tree is not known', () => {
    expect(
      placesShown(
        [
          offered('main', true, ['30.0000']),
          offered('shelf-a', false, ['30.0000']),
        ],
        placesAbove([]),
      ).map((each) => each.locationId),
    ).toEqual(['main', 'shelf-a']);
  });
});

// ADR-097, R8: Ship follows the latest pick list from the place it was
// printed from, so that place is offered and chosen first, though S14
// would leave it out.
describe('placesOffered and startingPlace (ADR-097, R8)', () => {
  const above = placesAbove(TREE);
  const places = [
    offered('main', true, ['338.0000']),
    offered('aisle', true, ['338.0000']),
    offered('shelf-b', false, ['300.0000']),
  ];
  const ids = (offeredPlaces: ShipFromPlace[]) =>
    offeredPlaces.map((each) => each.locationId);

  it('offers the place the latest list was printed from, where S14 would leave it out, and starts there', () => {
    const shown = placesOffered(places, above, 'aisle');
    expect(ids(shown)).toEqual(['main', 'aisle', 'shelf-b']);
    expect(startingPlace(shown, 'aisle')?.locationId).toBe('aisle');
  });

  it('starts at the place that ships the most with no list, or one printed from a place that no longer holds the order', () => {
    expect(ids(placesOffered(places, above, null))).toEqual([
      'main',
      'shelf-b',
    ]);
    expect(
      startingPlace(placesOffered(places, above, 'office'), 'office')
        ?.locationId,
    ).toBe('main');
    expect(startingPlace([], null)).toBeNull();
  });
});
