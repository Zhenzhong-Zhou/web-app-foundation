import type { Location } from '../api/types.gen';

/**
 * Each place's places above it, nearest first, by the tree the page reads
 * (GET /locations): which place is inside which, by id, since two places
 * may share a name. A place not in the tree has none, and a loop in it
 * ends where it repeats.
 */
export function placesAbove(
  tree: readonly Location[],
): (id: string) => string[] {
  const parentOf = new Map(tree.map((place) => [place.id, place.parentId]));
  return (id) => {
    const above: string[] = [];
    const seen = new Set([id]);
    let at = parentOf.get(id) ?? null;
    while (at && !seen.has(at)) {
      above.push(at);
      seen.add(at);
      at = parentOf.get(at) ?? null;
    }
    return above;
  };
}

/** A place a list of where the goods are offers, as its read gives it. */
interface Offered {
  locationId: string;
  hasPlacesInside: boolean;
}

/**
 * The places a list of where the goods are shows, of those its read
 * gives, in its order (ADR-097, S14), Ship from's: every exact place; a
 * place with places inside only where it gives more than any one exact
 * place inside it; and of nested places that give the same, the highest
 * alone. So a zone that gives what its site gives is not shown beside it,
 * and a site that adds nothing to one shelf is not shown beside that
 * shelf. A place above another always gives at least as much, so "not the
 * same" is "more". `same` says whether two places give the same of every
 * line, by the read's figures. Take from's server says the same rule as
 * each place's `listed` (ADR-099, S27a; #882, R7): a change to one is a
 * change to both.
 */
export function placesShown<Place extends Offered>(
  places: readonly Place[],
  above: (id: string) => string[],
  same: (one: Place, other: Place) => boolean,
): Place[] {
  const byId = new Map(places.map((place) => [place.locationId, place]));

  return places.filter((place) => {
    if (!place.hasPlacesInside) return true;

    const higherTheSame = above(place.locationId).some((id) => {
      const higher = byId.get(id);
      return higher !== undefined && same(higher, place);
    });
    if (higherTheSame) return false;

    return !places.some(
      (inside) =>
        !inside.hasPlacesInside &&
        above(inside.locationId).includes(place.locationId) &&
        same(inside, place),
    );
  });
}
