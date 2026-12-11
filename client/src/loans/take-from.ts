import type { HandOverPlace, HandOverPlaces } from '../api/types.gen';
import { isZero, toScaled } from '../lib/decimal';
import { placesShown } from '../locations/places-shown';

/** What a place can hand over of a line, as the read gives it. */
export function canHandOverAt(place: HandOverPlace, lineId: string): string {
  return place.lines.find((line) => line.lineId === lineId)?.canHandOver ?? '';
}

/**
 * What Choose the lots by hand lists at a place of a line, as the read
 * gives it: every pile there, those the proposal never takes among them.
 */
export function byHandAt(place: HandOverPlace, lineId: string): string {
  return place.lines.find((line) => line.lineId === lineId)?.byHand ?? '';
}

/**
 * Whether two places hand over the same of every line: the read's figures
 * are each numeric(18, 4) as text, so equal figures are equal strings
 * (ADR-025).
 */
function handsOverSame(one: HandOverPlace, other: HandOverPlace): boolean {
  return one.lines.every(
    (line) => canHandOverAt(other, line.lineId) === line.canHandOver,
  );
}

/**
 * The places Take from lists (ADR-099, S27a, S32a), of those the read
 * gives, in its order: the places the lots are proposed from, by Ship
 * from's rule for nested places (places-shown.ts), but a site, which the
 * read gives only where two or more places inside it hold some, so a line
 * can be split by hand across them; then the places the goods leave by
 * hand only. The place asked for wherever the read still gives it (S30a),
 * though a place above it hands over the same.
 */
export function placesListed(
  places: readonly HandOverPlace[],
  above: (id: string) => string[],
  askedId: string | null,
): HandOverPlace[] {
  const shown = new Set(
    placesShown(places, above, handsOverSame).map((place) => place.locationId),
  );
  return places.filter(
    (place) =>
      shown.has(place.locationId) ||
      place.type === 'site' ||
      place.locationId === askedId,
  );
}

/** Whether a place hands over every line of the record in full. */
export function givesEveryLine(
  read: HandOverPlaces,
  place: HandOverPlace,
): boolean {
  return read.lines.every(
    (line) => canHandOverAt(place, line.lineId) === line.quantity,
  );
}

/** Why the place asked for is not where Take from starts. */
export type AskedNotChosen = 'part' | 'nothing' | 'byHand';

/**
 * Where Take from starts (S27a, S30a, S32a): the place asked for, where it
 * hands over every line in full; else the place that hands over the most,
 * the first listed, never one the goods leave by hand only, which the
 * dialog never chooses itself; with those alone, none. With a place asked
 * for that is not chosen, why: it hands over only part of the record,
 * its goods leave it by hand only (review 33), or nothing of it now.
 */
export function startingPlace(
  read: HandOverPlaces,
  listed: readonly HandOverPlace[],
  askedId: string | null,
): { place: HandOverPlace | null; asked: AskedNotChosen | null } {
  const asked = listed.find((place) => place.locationId === askedId);
  if (asked && !asked.byHandOnly && givesEveryLine(read, asked)) {
    return { place: asked, asked: null };
  }
  const best = listed.find((place) => !place.byHandOnly) ?? null;
  if (!askedId) return { place: best, asked: null };
  if (asked?.byHandOnly) return { place: best, asked: 'byHand' };
  const nothing =
    !asked || asked.lines.every((line) => isZero(line.canHandOver));
  return { place: best, asked: nothing ? 'nothing' : 'part' };
}

/**
 * The site that holds the rest of a line short at the place chosen (K30,
 * review 38): one hand-over takes from one site, so of the places the lots
 * are proposed from at another site, the site of the one that hands over
 * the most of the line; none where no other site holds any.
 */
export function siteHoldingRest(
  places: readonly HandOverPlace[],
  lineId: string,
  fromId: string,
  above: (id: string) => string[],
): string | null {
  const siteOf = (id: string) => above(id).at(-1) ?? id;
  const here = siteOf(fromId);
  let best: { id: string; count: bigint } | null = null;
  for (const place of places) {
    if (place.byHandOnly || siteOf(place.locationId) === here) continue;
    const count = toScaled(canHandOverAt(place, lineId) || '0') ?? 0n;
    if (count > 0n && (!best || count > best.count)) {
      best = { id: siteOf(place.locationId), count };
    }
  }
  return best?.id ?? null;
}
