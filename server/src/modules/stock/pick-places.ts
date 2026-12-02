import { BadRequestException, ConflictException } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';

import { t } from '../../i18n/translate';
import type { Tx } from './stock.service';
import { AVAILABLE } from './usable-stock';

/**
 * The places a pick from one place draws on (ADR-097, R4), rows
 * `location_id, place_order`.
 *
 * A place with nothing inside it gives itself, an exact place as before,
 * marked available or not: the stock service refuses what may not leave
 * it (A4). A place with places inside it, a site or a zone, gives every
 * place inside it, at any depth, that can hold stock, which is one with
 * nothing inside it (ADR-024), and is marked available, by usable stock's
 * own test and no other of its own (S12), so what the counts call usable
 * there and what a pick may take cannot disagree.
 *
 * `place_order` is path order (A5): by the names from the place picked
 * from down to each, then by id, so two shelves of one name in two zones
 * still come out in the same order. It is the order the lots of one code
 * are taken shelf by shelf, and the order of a printed list.
 *
 * Nothing of a shipment or a run in it: a run's release from a whole site
 * walks the same way when it is built (#667). Raw SQL with every table
 * aliased, since the walk down the tree refers to its own rows; the tree
 * is at most five deep, and ten stops a loop.
 */
export function pickPlaces(organizationId: string, locationId: string): SQL {
  const org = sql`${organizationId}::uuid`;

  return sql`
    with recursive inside (id, path, depth) as (
      select l.id, array[]::text[], 0
      from locations l
      where l.organization_id = ${org}
        and l.id = ${locationId}::uuid
      union all
      select c.id, inside.path || c.name, inside.depth + 1
      from inside
      join locations c
        on c.parent_id = inside.id
        and c.organization_id = ${org}
      where inside.depth < 10
    )
    select
      inside.id as location_id,
      row_number() over (order by inside.path, inside.id) as place_order
    from inside
    join locations loc
      on loc.id = inside.id
      and loc.organization_id = ${org}
    where not exists (
        select 1 from locations c
        where c.parent_id = inside.id
          and c.organization_id = ${org}
      )
      and (inside.depth = 0 or ${AVAILABLE})
  `;
}

/**
 * The places a pick draws on, in path order, refused before anything is
 * worked out where there are none: a place not this organization's, as
 * any place from a body (400), or one whose places inside are all marked
 * not available, which can hold nothing to pick (409), said in plain
 * words rather than as a place short of stock.
 */
export async function placesToPick(
  tx: Tx,
  organizationId: string,
  locationId: string,
): Promise<string[]> {
  const { rows } = await tx.execute<{ location_id: string }>(sql`
    select p.location_id
    from (${pickPlaces(organizationId, locationId)}) p
    order by p.place_order
  `);
  if (rows.length) return rows.map((row) => row.location_id);

  const [place] = (
    await tx.execute<{ name: string }>(sql`
      select l.name from locations l
      where l.organization_id = ${organizationId}::uuid
        and l.id = ${locationId}::uuid
    `)
  ).rows;

  if (!place) {
    throw new BadRequestException(
      t({
        id: 'stock.unknownLocation',
        defaultMessage:
          'That location is not in this organization. Choose one from the list.',
      }),
    );
  }

  throw new ConflictException(
    t(
      {
        id: 'stock.nothingInsideAvailable',
        defaultMessage:
          'Every place inside {name} is marked not available, so nothing there can be picked. Choose another place, or mark one available in Locations.',
      },
      { name: place.name },
    ),
  );
}
