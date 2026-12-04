import { sql } from 'drizzle-orm';

import type { Transaction } from '../../database/database.module';

/**
 * The places above each place given, by name, its warehouse or site first
 * (57a): read after a page's rows are chosen, for theirs alone, never in
 * the counts or a sort. The tree is at most five deep; ten stops a loop.
 * Stock's reads, Where it stands' and a lot's trace (#639) each send it,
 * only to a reader with `locations.view`.
 */
export async function pathsOf(
  tx: Transaction,
  organizationId: string,
  placeIds: string[],
): Promise<Map<string, string[]>> {
  const ids = [...new Set(placeIds)];
  if (!ids.length) return new Map();
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{ place_id: string; path: string[] }>(sql`
    with recursive up (place_id, parent_id, name, depth) as (
      select l.id, l.parent_id, l.name, 0
      from locations l
      where l.organization_id = ${org}
        and l.id in (${sql.join(
          ids.map((id) => sql`${id}::uuid`),
          sql`, `,
        )})
      union all
      select up.place_id, p.parent_id, p.name, up.depth + 1
      from up
      join locations p
        on p.id = up.parent_id
        and p.organization_id = ${org}
      where up.depth < 10
    )
    select place_id,
      coalesce(
        array_agg(name order by depth desc) filter (where depth > 0),
        '{}'
      ) as path
    from up
    group by place_id
  `);
  return new Map(rows.map((row) => [row.place_id, row.path]));
}

/** A place as a reader sees it: its name, its code and the places above. */
export interface PlaceSeen {
  locationName: string | null;
  locationCode: string | null;
  locationPath: string[];
}

/**
 * Each place given by its name, code and path (57a), for a reader with
 * `locations.view`; for the rest a place with no name, no code and an
 * empty path, its id kept by the caller (ADR-093, 96a), as Stock sends
 * them. A shipment's shelves and the lots a Ship plan takes read it
 * (ADR-097, R4).
 */
export async function placesSeen(
  tx: Transaction,
  organizationId: string,
  placeIds: string[],
  seesPlaces: boolean,
): Promise<(placeId: string) => PlaceSeen> {
  const unseen = (): PlaceSeen => ({
    locationName: null,
    locationCode: null,
    locationPath: [],
  });
  const ids = [...new Set(placeIds)];
  if (!seesPlaces || !ids.length) return unseen;

  const { rows } = await tx.execute<{
    id: string;
    name: string;
    code: string | null;
  }>(sql`
    select l.id, l.name, l.code
    from locations l
    where l.organization_id = ${organizationId}::uuid
      and l.id in (${sql.join(
        ids.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
  `);
  const paths = await pathsOf(tx, organizationId, ids);
  const named = new Map(rows.map((row) => [row.id, row]));

  return (placeId) => {
    const place = named.get(placeId);
    return place
      ? {
          locationName: place.name,
          locationCode: place.code,
          locationPath: paths.get(placeId) ?? [],
        }
      : unseen();
  };
}
