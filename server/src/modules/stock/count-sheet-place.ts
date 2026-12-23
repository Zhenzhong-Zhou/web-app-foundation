import { BadRequestException, ConflictException } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import type { Transaction } from '../../database/database.module';
import { t, type Translatable } from '../../i18n/translate';
import { placeInRefusal } from './place-paths';

/** A sheet holds this many lines at most (ADR-101, A4). */
export const COUNT_SHEET_MAX_LINES = 500;

/** A sheet still open, on the one aliased `s`: Counting or To review. */
export const OPEN_SHEET = sql`s.status in ('counting', 'to_review')`;

/**
 * The place and every place under it at any depth, rows `id, path`, the
 * path by names from it down. The tree is at most five deep; ten stops a
 * loop. A place not available is among them, unlike pickPlaces': what is
 * in Quarantine is counted too.
 */
export function placeAndInside(organizationId: string, locationId: string) {
  return sql`
    with recursive inside (id, path, depth) as (
      select l.id, array[]::text[], 0
      from locations l
      where l.organization_id = ${organizationId}::uuid
        and l.id = ${locationId}::uuid
      union all
      select c.id, inside.path || c.name, inside.depth + 1
      from inside
      join locations c
        on c.parent_id = inside.id
        and c.organization_id = ${organizationId}::uuid
      where inside.depth < 10
    )
    select inside.id, inside.path from inside
  `;
}

/** The place and each place above it, rows `id`. */
function placeAndAbove(organizationId: string, locationId: string): SQL {
  return sql`
    with recursive up (id, parent_id, depth) as (
      select l.id, l.parent_id, 0
      from locations l
      where l.organization_id = ${organizationId}::uuid
        and l.id = ${locationId}::uuid
      union all
      select p.id, p.parent_id, up.depth + 1
      from up
      join locations p
        on p.id = up.parent_id
        and p.organization_id = ${organizationId}::uuid
      where up.depth < 10
    )
    select up.id from up
  `;
}

/**
 * How many lines a sheet started at this place would list, or the refusal
 * Start gives (ADR-101, R2): the one check of a place, which New count
 * sheet reads as a place is chosen (S5a) and Start makes again. In order:
 * a place not this organization's (400); then, each a 409 with its code,
 * one that stands for whoever holds goods (N6), one retired, one an open
 * sheet covers, itself or one above or under it (I3), one with a retired
 * place under it that still holds stock (S4b), one with nothing on hand,
 * and one past the most a sheet holds (A4).
 */
export async function linesToCount(
  tx: Transaction,
  organizationId: string,
  locationId: string,
): Promise<number> {
  const org = sql`${organizationId}::uuid`;
  const {
    rows: [place],
  } = await tx.execute<{ held: boolean; is_active: boolean }>(sql`
    select l.holder is not null as held, l.is_active
    from locations l
    where l.organization_id = ${org} and l.id = ${locationId}::uuid
  `);
  if (!place) {
    throw new BadRequestException(
      t({
        id: 'stock.unknownLocation',
        defaultMessage:
          'That location is not in this organization. Choose one from the list.',
      }),
    );
  }
  if (place.held) {
    throw new ConflictException(
      withCode(
        t({
          id: 'countSheets.place.holder',
          defaultMessage:
            'Goods lent or on consignment are not counted here; they are checked on their record.',
        }),
        ERROR_CODES.countSheetPlaceHolder,
      ),
    );
  }
  if (!place.is_active) {
    throw await retiredPlace(tx, organizationId, locationId);
  }

  const {
    rows: [open],
  } = await tx.execute<{ number: string }>(sql`
    select s.number
    from count_sheets s
    where s.organization_id = ${org}
      and ${OPEN_SHEET}
      and s.location_id in (
        select a.id from (${placeAndAbove(organizationId, locationId)}) a
        union all
        select i.id from (${placeAndInside(organizationId, locationId)}) i
      )
    order by s.id
    limit 1
  `);
  if (open) {
    throw new ConflictException(
      withCode(
        t(
          {
            id: 'countSheets.place.covered',
            defaultMessage:
              '{number} is still open and covers this place. Submit or cancel it first.',
          },
          { number: open.number },
        ),
        ERROR_CODES.countSheetPlaceCovered,
      ),
    );
  }

  // Its correction would be refused at Submit, and leaving its lines out
  // would hide stock from the count (S4b).
  const {
    rows: [retired],
  } = await tx.execute<{ id: string }>(sql`
    select i.id
    from (${placeAndInside(organizationId, locationId)}) i
    join locations l on l.id = i.id and l.organization_id = ${org}
    where not l.is_active
      and exists (
        select 1 from stock_levels sl
        where sl.organization_id = ${org}
          and sl.location_id = i.id
          and sl.quantity > 0
      )
    order by i.path, i.id
    limit 1
  `);
  if (retired) {
    throw new ConflictException(
      withCode(
        retiredHoldingStock(
          await placeInRefusal(tx, organizationId, retired.id),
        ),
        ERROR_CODES.countSheetRetiredPlaceInside,
      ),
    );
  }

  const {
    rows: [{ lines }],
  } = await tx.execute<{ lines: number }>(sql`
    select count(*)::int as lines
    from stock_levels sl
    where sl.organization_id = ${org}
      and sl.quantity > 0
      and sl.location_id in (
        select i.id from (${placeAndInside(organizationId, locationId)}) i
      )
  `);
  assertCountable(lines);
  return lines;
}

/** A retired place, by its path: Start's, and a shelf a line is added at. */
async function retiredPlace(
  tx: Transaction,
  organizationId: string,
  locationId: string,
): Promise<ConflictException> {
  return new ConflictException(
    withCode(
      t(
        {
          id: 'countSheets.place.retired',
          defaultMessage:
            '{name} is retired. Choose a place still in use, or put it back in use in Locations.',
        },
        { name: await placeInRefusal(tx, organizationId, locationId) },
      ),
      ERROR_CODES.countSheetPlaceRetired,
    ),
  );
}

/**
 * Refuses a line added anywhere but at a shelf of the sheet's place (R17),
 * itself or one under it, still in use: its correction could not be
 * written.
 */
export async function assertShelfOfPlace(
  tx: Transaction,
  organizationId: string,
  placeId: string,
  shelfId: string,
): Promise<void> {
  const org = sql`${organizationId}::uuid`;
  const {
    rows: [shelf],
  } = await tx.execute<{ is_active: boolean }>(sql`
    select l.is_active
    from (${placeAndInside(organizationId, placeId)}) i
    join locations l on l.id = i.id and l.organization_id = ${org}
    where l.id = ${shelfId}::uuid
      and not exists (
        select 1 from locations c
        where c.organization_id = ${org} and c.parent_id = l.id
      )
  `);
  if (!shelf) {
    throw new BadRequestException(
      t({
        id: 'countSheets.add.notItsShelf',
        defaultMessage:
          'That is not a shelf of the place this count sheet is for. Choose one from the list.',
      }),
    );
  }
  if (!shelf.is_active) throw await retiredPlace(tx, organizationId, shelfId);
}

/**
 * A retired place that still holds stock, by its path: what Start says of
 * one under the place (S4b), and Submit of a shelf retired since, where a
 * line differs (S7a).
 */
export function retiredHoldingStock(name: string | Translatable): Translatable {
  return t(
    {
      id: 'countSheets.place.retiredInside',
      defaultMessage:
        '{name} is retired and still holds stock. Put it back in use in Locations first, or count the other places one by one.',
    },
    { name },
  );
}

/** Between one line and the most a sheet holds (A4), or the refusal. */
export function assertCountable(lines: number): void {
  if (lines === 0) {
    throw new ConflictException(
      withCode(
        t({
          id: 'countSheets.place.empty',
          defaultMessage:
            'Nothing is on hand here. Stock found there goes in by Count it in….',
        }),
        ERROR_CODES.countSheetNothingOnHand,
      ),
    );
  }
  if (lines > COUNT_SHEET_MAX_LINES) {
    throw new ConflictException(
      withCode(
        t(
          {
            id: 'countSheets.place.tooManyLines',
            defaultMessage:
              '{count} lines here; a sheet takes {max} at most. Count it shelf by shelf.',
          },
          { count: lines, max: COUNT_SHEET_MAX_LINES },
        ),
        ERROR_CODES.countSheetTooManyLines,
      ),
    );
  }
}
