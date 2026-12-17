import { BadRequestException, ConflictException } from '@nestjs/common';
import { and, eq, inArray, isNotNull, type SQL, sql } from 'drizzle-orm';

import {
  type LocationHolder,
  locations,
  partners,
} from '../../database/schema';
import { t, type Translatable } from '../../i18n/translate';
import { lentOnPlaces } from '../loans/lent-on';
import type { Tx } from '../stock/stock.service';

/**
 * The place that stands for whoever holds goods lent on a record
 * (ADR-099, R1): a site the application makes, one for each partner the
 * first time goods go to them and one for the organization's own people,
 * with no code and not available, so the one rule for usable stock never
 * counts it. Functions rather than a service, as sites.ts's are: the
 * services that refuse such a place, and the record that makes it, each
 * call them inside their own transaction.
 */

/** A holder's place as its refusals name it. */
export interface HolderRow {
  holder: LocationHolder | null;
  partnerName: string | null;
}

/**
 * The place for goods with `partnerId`, or with our own people when null,
 * found or made inside the caller's transaction: a site at the top of the
 * tree, no code, not available, named for the partner as it is named now.
 * Two saves making it at once make one, by the partial unique indexes:
 * the second's insert does nothing and it reads the first's.
 */
export async function holderPlace(
  tx: Tx,
  organizationId: string,
  partnerId: string | null,
): Promise<string> {
  const holder: LocationHolder = partnerId ? 'partner' : 'own_people';
  let name = 'Our own people';
  if (partnerId) {
    const [partner] = await tx
      .select({ name: partners.name })
      .from(partners)
      .where(
        and(
          eq(partners.organizationId, organizationId),
          eq(partners.id, partnerId),
        ),
      );
    if (!partner) {
      throw new BadRequestException(
        t({
          id: 'stock.unknownPartner',
          defaultMessage:
            'That partner is not in this organization. Choose one from the list.',
        }),
      );
    }
    name = partner.name;
  }

  await tx.execute(sql`
    insert into locations
      (organization_id, type, name, partner_id, holder, is_available)
    values (
      ${organizationId}::uuid, 'site', ${name}, ${partnerId}::uuid,
      ${holder}, false
    )
    on conflict ${
      partnerId
        ? sql`(organization_id, partner_id) where holder = 'partner'`
        : sql`(organization_id) where holder = 'own_people'`
    }
    do nothing
  `);

  const [place] = await tx
    .select({ id: locations.id, name: locations.name })
    .from(locations)
    .where(
      and(
        eq(locations.organizationId, organizationId),
        eq(locations.holder, holder),
        partnerId
          ? eq(locations.partnerId, partnerId)
          : sql`${locations.partnerId} is null`,
      ),
    );

  // A partner renamed since its place was made: the place follows.
  if (place.name !== name) {
    await tx
      .update(locations)
      .set({ name })
      .where(
        and(
          eq(locations.organizationId, organizationId),
          eq(locations.id, place.id),
        ),
      );
  }

  return place.id;
}

/**
 * Whether `place`, a query's alias for `locations`, is the place that
 * stands for the holder `partnerId` names: that partner's, or our own
 * people's when it is null, as `holderPlace` makes it. The one join from
 * a lent record to its holder's place (#874's 48), so the walk of every
 * record, a pile's records and a lot's trace find the same place; the
 * partial unique indexes give each holder one.
 */
export function isHolderPlaceOf(place: SQL, partnerId: SQL): SQL {
  return sql`(${place}.holder = case when ${partnerId} is null
      then 'own_people' else 'partner' end
    and ${place}.partner_id is not distinct from ${partnerId})`;
}

/** What a holder's place is read with: whom it stands for. */
export const HOLDER_COLUMNS = {
  holder: locations.holder,
  partnerName: partners.name,
};

/** The partner a holder's place stands for, of the place's organization. */
export const PARTNER_OF_PLACE = and(
  eq(partners.id, locations.partnerId),
  eq(partners.organizationId, locations.organizationId),
)!;

/** Which of `ids` stands for a holder, as the guard and the checks read it. */
export function heldAmong(ids: string[]): SQL {
  return and(inArray(locations.id, ids), isNotNull(locations.holder))!;
}

/**
 * The first of `locationIds` that stands for a holder, as its refusals
 * name it; null when none does. Ids not of this organization's are not
 * read, so another tenant's id is left to the caller's own check.
 */
async function holderAmong(
  tx: Tx,
  organizationId: string,
  locationIds: readonly (string | null | undefined)[],
): Promise<HolderRow | null> {
  const ids = [
    ...new Set(locationIds.filter((id): id is string => Boolean(id))),
  ];
  if (ids.length === 0) return null;

  const [held] = await tx
    .select(HOLDER_COLUMNS)
    .from(locations)
    .leftJoin(partners, PARTNER_OF_PLACE)
    .where(and(eq(locations.organizationId, organizationId), heldAmong(ids)))
    .limit(1);
  return held ?? null;
}

/** Whom a holder's place stands for, in the reader's language. */
function holderOf(row: HolderRow): string | Translatable {
  return row.holder === 'partner' && row.partnerName
    ? row.partnerName
    : t({ id: 'locations.holder.ownPeople', defaultMessage: 'our own people' });
}

/**
 * The refusal of a place that stands for a holder (ADR-099, R1): only a
 * lent record moves stock into or out of it, so every route that takes a
 * place refuses it, at the request's edge (`HolderPlacesInterceptor`),
 * before any other rule about the place is read (F55): Ship's "Move it to
 * an available location first" would send the person to a Move that
 * refuses it too.
 */
export function movesByRecord(held: HolderRow): ConflictException {
  return new ConflictException(
    t(
      {
        id: 'locations.holder.movesByRecord',
        defaultMessage:
          'That place stands for goods with {holder}, which move only on their record, in Lent and borrowed. Choose another place.',
      },
      { holder: holderOf(held) },
    ),
  );
}

/**
 * Refuses a holder's place among `locationIds`, in R1's words: the stock
 * module's backstop under every move (`assertUsableLeaf`), for a move no
 * request named the place of.
 */
export async function refuseHolderPlaces(
  tx: Tx,
  organizationId: string,
  locationIds: readonly (string | null | undefined)[],
): Promise<void> {
  const held = await holderAmong(tx, organizationId, locationIds);
  if (held) throw movesByRecord(held);
}

/**
 * Refuses Move to another lot at a holder's place (ADR-099, S2a): the
 * goods change lot once they are back on a shelf of ours, so the refusal
 * names the records the lot is lent on (v3's words). Start tracking lots
 * is no such move: it puts them into the start lot where they are.
 */
export async function refuseLotChangeAtHolder(
  tx: Tx,
  organizationId: string,
  locationId: string,
  lotId: string,
): Promise<void> {
  const held = await holderAmong(tx, organizationId, [locationId]);
  if (!held) return;
  const lent = await lentOnPlaces(tx, organizationId, [locationId]);
  const numbers = [
    ...new Set(
      [...lent.entries()]
        .filter(([key]) => key.endsWith(`:${lotId}`))
        .flatMap(([, on]) => on.map((record) => record.number)),
    ),
  ];
  if (numbers.length > 0) {
    throw new ConflictException(
      t(
        {
          id: 'locations.holder.changeLotOn',
          defaultMessage:
            'Goods with {holder} change lot only once they are taken back on {record}.',
        },
        { holder: holderOf(held), record: numbers },
      ),
    );
  }
  throw new ConflictException(
    t(
      {
        id: 'locations.holder.changeLot',
        defaultMessage:
          'Goods with {holder} change lot only once they are taken back on their record.',
      },
      { holder: holderOf(held) },
    ),
  );
}

/**
 * Refuses a change to a holder's place in Locations (ADR-099, R1): its
 * records make it and keep it, so it is not edited, retired, given an
 * address, or a parent of other places.
 */
export async function refuseHolderPlaceChange(
  tx: Tx,
  organizationId: string,
  locationIds: readonly (string | null | undefined)[],
): Promise<void> {
  const held = await holderAmong(tx, organizationId, locationIds);
  if (!held) return;
  throw new ConflictException(
    t(
      {
        id: 'locations.holder.keptByRecords',
        defaultMessage:
          'This place stands for goods with {holder} and is kept by their lent and consignment records: it cannot be edited, retired or given an address, nor hold other places.',
      },
      { holder: holderOf(held) },
    ),
  );
}
