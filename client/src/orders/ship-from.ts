import type { ShipFromPlace } from '../api/types.gen';
import { placesShown as shownOf } from '../locations/places-shown';

// Where Ship from's places sit, which Take from reads too (ADR-099, S27a).
export { placesAbove } from '../locations/places-shown';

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
 * (ADR-097, S14), by the rule for nested places (places-shown.ts), which
 * Take from's server says as each place's `listed` (ADR-099, #882):
 * nested places that ship the same of every line shown once.
 */
export function placesShown(
  places: readonly ShipFromPlace[],
  above: (id: string) => string[],
): ShipFromPlace[] {
  return shownOf(places, above, shipsSame);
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
