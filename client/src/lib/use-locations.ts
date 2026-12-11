import { useMemo } from 'react';

import type { Location } from '../api/types.gen';
import { ofOurOwn } from '../locations/holders';
import { useResource } from './use-resource';

/**
 * The organization's locations, read when `active` turns true, as every
 * page's read is (useResource): for a list's Location filter and a form's
 * place, every screen that offers one (#631). `active` false for a reader
 * without `locations.view`, who is never asked for them (ADR-080).
 *
 * The tree comes flat, every location, retired ones too; each screen keeps
 * what it offers (`leavesOf` for where stock can sit).
 *
 * A place that stands for whoever holds goods lent (ADR-099, R1) is never
 * among `locations`: only its lent record moves its goods, so no picker
 * offers it, and no "the one site" default counts it (S3a). A screen that
 * asks for them reads `holderPlaces`, as Stock's and Movements' Location
 * filters do, in a group of their own.
 */
export function useLocations(active: boolean): {
  /** Our own places, retired ones too: what every picker offers from. */
  locations: Location[];
  /** The places that stand for whoever holds goods lent, apart. */
  holderPlaces: Location[];
  /**
   * The locations have come back, rows or a failure. The last answer stays
   * while the next is read.
   */
  answered: boolean;
  /** Why the last read failed, until one works; null when none has. */
  failure: unknown;
  /** Asks again, Try again's (ADR-092's states). */
  retry: () => void;
} {
  const { data, failure, reload } = useResource<Location[]>(
    active ? '/locations' : null,
  );
  // Kept while the read is, so a screen's memo or effect over them runs
  // once an answer comes, not on every render.
  const [locations, holderPlaces] = useMemo(() => {
    const all = data ?? [];
    return [
      all.filter(ofOurOwn),
      all.filter((location) => !ofOurOwn(location)),
    ];
  }, [data]);

  return {
    locations,
    holderPlaces,
    answered: data !== null || failure !== null,
    failure,
    retry: () => void reload(),
  };
}
