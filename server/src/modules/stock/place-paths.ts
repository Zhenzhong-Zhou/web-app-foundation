import { type SQL, sql } from 'drizzle-orm';

import { DEFAULT_LOCALE, type Locale } from '../../common/locales';
import type { Transaction } from '../../database/database.module';
import { t, type Translatable, translate } from '../../i18n/translate';

/** Our own people's place, named as a place is (ADR-099, review 57). */
export const OWN_PEOPLE_PLACE = t({
  id: 'locations.holder.ownPeoplePlace',
  defaultMessage: 'Our own people',
});

/**
 * A place's name as a person reads it (ADR-099, review 57), on the place
 * aliased `place`: one that stands for a holder by whom it stands for,
 * our own people's in the reader's language and a partner's by the
 * partner's name today, never the words stored when it was made; every
 * other place by its own name. Null `locale` is the base language, as
 * namesIn reads it.
 */
export function placeNameSql(place: SQL, locale: Locale | null): SQL<string> {
  const ownPeople = translate(OWN_PEOPLE_PLACE, locale ?? DEFAULT_LOCALE);
  return sql<string>`case ${place}.holder
    when 'own_people' then ${ownPeople}::text
    when 'partner' then coalesce((
      select hp.name from partners hp
      where hp.id = ${place}.partner_id
        and hp.organization_id = ${place}.organization_id
    ), ${place}.name)
    else ${place}.name
  end`;
}

/**
 * A place as a refusal names it, in the language the refusal is read in:
 * its path and name, or whom a holder's place stands for (review 57).
 */
export async function placeInRefusal(
  tx: Transaction,
  organizationId: string,
  locationId: string,
): Promise<string | Translatable> {
  const { rows } = await tx.execute<{ holder: string | null; name: string }>(
    sql`
      select l.holder, ${placeNameSql(sql.raw('l'), null)} as name
      from locations l
      where l.organization_id = ${organizationId}::uuid
        and l.id = ${locationId}::uuid
    `,
  );
  const [place] = rows;
  if (place?.holder === 'own_people') return OWN_PEOPLE_PLACE;
  if (place?.holder) return place.name;
  const seen = await placesSeen(tx, organizationId, [locationId], true);
  const { locationName, locationPath } = seen(locationId);
  return [...locationPath, locationName ?? ''].join(' › ');
}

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
