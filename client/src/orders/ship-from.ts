import type { Location, ShipFromPlace } from '../api/types.gen';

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

/** What a place can ship of a line now, as the read gives it. */
export function canShipAt(place: ShipFromPlace, lineId: string): string {
  return place.lines.find((line) => line.lineId === lineId)?.canShip ?? '';
}

/**
 * Whether two places ship the same of every line: the read's figures are
 * each numeric(18, 4) as text, so equal figures are equal strings, and no
 * quantity is compared as a number (ADR-025).
 */
function shipsSame(one: ShipFromPlace, other: ShipFromPlace): boolean {
  return one.lines.every(
    (line) => canShipAt(other, line.lineId) === line.canShip,
  );
}

/**
 * The places Ship from offers, of those the read gives, in its order
 * (ADR-097, S14): every exact place; a place with places inside only where
 * it ships more than any one exact place inside it; and of nested places
 * that ship the same, the highest alone. So a zone that ships what its
 * site ships is not shown beside it, and a site that adds nothing to one
 * shelf is not shown beside that shelf. A place above another always
 * ships at least as much, so "not the same" is "more".
 */
export function placesShown(
  places: readonly ShipFromPlace[],
  above: (id: string) => string[],
): ShipFromPlace[] {
  const byId = new Map(places.map((place) => [place.locationId, place]));

  return places.filter((place) => {
    if (!place.hasPlacesInside) return true;

    const higherTheSame = above(place.locationId).some((id) => {
      const higher = byId.get(id);
      return higher !== undefined && shipsSame(higher, place);
    });
    if (higherTheSame) return false;

    return !places.some(
      (inside) =>
        !inside.hasPlacesInside &&
        above(inside.locationId).includes(place.locationId) &&
        shipsSame(inside, place),
    );
  });
}

/**
 * The places Ship from offers (S14, `placesShown`), and beside them the
 * place the order's latest pick list was printed from, wherever the read
 * still gives it, so Ship can follow the print (ADR-097, R8) though a
 * place above it ships the same.
 */
export function placesOffered(
  places: readonly ShipFromPlace[],
  above: (id: string) => string[],
  printedFrom: string | null,
): ShipFromPlace[] {
  const shown = new Set(
    placesShown(places, above).map((place) => place.locationId),
  );
  return places.filter(
    (place) => shown.has(place.locationId) || place.locationId === printedFrom,
  );
}

/**
 * Where Ship from starts, and where a sale's own Pick list prints from:
 * the place the latest pick list was printed from, while it still holds
 * some of the order, so Ship follows that print; else the place that
 * ships the most, the first offered (ADR-097, R5 and R8).
 */
export function startingPlace(
  offered: readonly ShipFromPlace[],
  printedFrom: string | null,
): ShipFromPlace | null {
  return (
    offered.find((place) => place.locationId === printedFrom) ??
    offered[0] ??
    null
  );
}
