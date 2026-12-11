import { BadRequestException, ConflictException } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';

import { readableQuantity } from '../../common/readable-quantity';
import { todayOf } from '../../core/organizations/time-zone';
import type { LotExpiry } from '../../database/schema';
import type { TenantDb } from '../../database/tenant-db.service';
import { t, type Translatable } from '../../i18n/translate';
import { notExpired, shortDated } from './not-expired';
import { pickPlaces } from './pick-places';
import { TRACKING_STARTED } from './start-lot';

type Tx = Parameters<Parameters<TenantDb['transaction']>[0]>[0];

/** A lot holding stock at a location, and how much of it a request takes. */
export interface LotCandidate {
  lotId: string;
  code: string;
  expiresAt: string | null;
  /** Its kind of expiry, for "Expiry to add" (ADR-094, R9). */
  expiry: LotExpiry;
  /** On hand at the location. A numeric(18,4) string, never a number. */
  onHand: string;
  /** What earliest-expiry-first takes from this lot. '0' when none. */
  take: string;
  taken: boolean;
  /**
   * Expired by the organization's today, so left out (ADR-097, R1): kept
   * in the list, last, for a dialog to show, and never taken. Never true
   * for a run's close of the lots it was issued, which takes them all
   * the same (A2).
   */
  expired: boolean;
}

/** A candidate and the place it sits, for a pick that walks a place. */
export interface PlacedLotCandidate extends LotCandidate {
  /** The place, one with nothing inside it, that holds `onHand` of it. */
  locationId: string;
  /**
   * Fewer days left than the customer needs (ADR-097, 2a): kept in the
   * list after the lots that are taken, never taken by the rule, and
   * still allowed by hand (A8). Never true without `minDaysLeft`, nor
   * for a lot that has expired, which `expired` says.
   */
  shortDated: boolean;
}

/** Where a pick draws from. */
interface PickFrom {
  organizationId: string;
  /**
   * The place picked from. An exact place alone, unless `walk` is set.
   */
  locationId: string;
  /**
   * Draws on the places inside `locationId` where it has any, each
   * marked available, in path order (pickPlaces; ADR-097, R4): a sale's
   * Ship. A run's release, its top-up and its close draw on one place
   * until #667 builds a release from a whole site.
   */
  walk?: boolean;
  /**
   * A sale's customer's minimum shelf life, in days (ADR-097, 2a): a lot
   * with fewer left today is not taken, as `shortDated`. Null or absent
   * for none, and for every pick that is not a sale's.
   */
  minDaysLeft?: number | null;
}

export interface CandidateQuery extends PickFrom {
  variantId: string;
  /** A positive decimal string. */
  quantity: string;
  /**
   * Only lots that reached this location for this run. Close consumes what
   * was issued to the run, not whatever else happens to share its location
   * (ADR-039); the start lot there too, for a run released before the
   * component's lot tracking started (ADR-094, Q2a; candidateScope).
   */
  fromRunId?: string;
  /**
   * Lots already issued to this run from this location go first, earliest
   * expiry first among them, then the rest by the same rule: a top-up
   * continues the lots release picked, by hand or not, before it opens
   * another (#28).
   */
  preferRunId?: string;
  /**
   * A lot left out of the pick, taken already by its caller: a lent
   * record's lot asked for, proposed first as a lot chosen by hand
   * (ADR-099, S18a), the rest of its line from the other lots.
   */
  exceptLotId?: string;
  /**
   * The organization's today, where the caller has it: a lent record's
   * proposal at each of Take from's places reads it once, never a place
   * (review 50, 2nd 29). Left out, it is read here.
   */
  today?: string;
}

/**
 * Earliest expiry first: the order lot-tracked stock leaves a shelf, whether
 * issued to a production run (ADR-039) or shipped to a customer (ADR-041).
 *
 * Lives in the stock module because both callers draw on the same shelves by
 * the same rule, and neither owns it. The ordering also covers FIFO without a
 * setting: a lot with no expiry sorts after every dated one and then by when
 * it arrived, so non-perishable stock leaves oldest first.
 *
 * Sorted by expiry with no-expiry lots last, then by when the lot was first
 * seen, then by id, so two lots with the same date always come out in the same
 * order and a preview matches the release that follows it. A lot whose
 * expiry is not known yet has no day, so it is taken as one that does not
 * expire, after the dated ones (ADR-094, Q5a).
 *
 * A lot expired by the organization's today is never taken (ADR-097, R1),
 * by usable stock's own test, notExpired: listed last with `expired`, and
 * out of the shortfall, which says beside it how much expired stock is
 * there. Except for a run's close with `fromRunId`, which consumes the
 * lots the run was issued, expired or not: that stock left its shelf at
 * release (A2). A close with none, a run made where its components sit,
 * is the first pick from the shelf, and is filtered like any other (S1a).
 *
 * A sale's pick with its customer's `minDaysLeft` leaves out, the same
 * way, a lot with fewer days left today (shortDated; ADR-097, 2a): listed
 * after those taken, never taken by the rule, and out of the shortfall,
 * which says the customer's days and how much has fewer. A lot with no
 * day is always taken. One chosen by hand is still allowed (A8).
 *
 * A pick that walks a place (`walk`) draws on every place inside it marked
 * available (ADR-097, R4, A4): the one order above across all of them, and
 * one lot on two shelves in path order (A5), a candidate on each shelf.
 *
 * All arithmetic is in SQL. A running total over numeric(18,4) is exactly
 * what ADR-025 kept out of JavaScript; `take` is `least(on hand, still
 * needed)` for each lot in turn, computed by the database.
 */
export async function lotCandidates(
  tx: Tx,
  query: CandidateQuery,
): Promise<Picked<LotCandidate>> {
  const picked = await candidatesOf(tx, query);
  return { ...picked, candidates: picked.candidates.map(({ row }) => row) };
}

/**
 * lotCandidates, each with the place it sits: one lot on two shelves is
 * two candidates, in path order (A5), for a pick that walks a place.
 */
export async function placedLotCandidates(
  tx: Tx,
  query: CandidateQuery,
): Promise<Picked<PlacedLotCandidate>> {
  const picked = await candidatesOf(tx, query);
  return {
    ...picked,
    candidates: picked.candidates.map(({ row, locationId, short }) => ({
      ...row,
      locationId,
      shortDated: short,
    })),
  };
}

interface Picked<Candidate> {
  candidates: Candidate[];
  shortBy: string | null;
  /** What may be taken there, the expired and the short-dated left out. */
  usable: string;
  /** What is there and expired, left out; null when none. */
  expired: string | null;
  /**
   * What is there with fewer days left than the customer needs, left
   * out; null when none, and always without `minDaysLeft`.
   */
  shortDated: string | null;
}

async function candidatesOf(
  tx: Tx,
  query: CandidateQuery,
): Promise<Picked<{ row: LotCandidate; locationId: string; short: boolean }>> {
  const scope = candidateScope(
    query,
    query.today ?? (await todayOf(tx, query.organizationId)),
  );
  // Those taken first, then the short-dated, then the expired: each
  // listed so it is seen, neither taken (ADR-097, R1, 2a).
  const order = sql`expired asc, short_dated asc, preferred desc, expires_at asc nulls last, created_at asc, lot_id asc, place_order asc`;

  const rows = await tx.execute(sql`
    with candidates as (${scope}),
    ordered as (
      select
        lot_id, location_id, place_order, code, expires_at, expiry, created_at,
        quantity, preferred, expired, short_dated,
        coalesce(
          sum(case when expired or short_dated then 0 else quantity end) over (
            order by ${order}
            rows between unbounded preceding and 1 preceding
          ),
          0
        ) as before
      from candidates
    )
    select
      lot_id,
      location_id,
      code,
      expires_at,
      expiry,
      expired,
      short_dated,
      quantity::text as on_hand,
      (case
        when expired or short_dated then 0
        else greatest(least(quantity, ${query.quantity}::numeric - before), 0)
      end)::text as take,
      not expired and not short_dated
        and least(quantity, ${query.quantity}::numeric - before) > 0 as taken
    from ordered
    order by ${order}
  `);

  const takeable = sql`not expired and not short_dated`;
  const shortfall = await tx.execute(sql`
    with candidates as (${scope})
    select
      greatest(
        ${query.quantity}::numeric - coalesce(sum(quantity) filter (where ${takeable}), 0),
        0
      )::text as short_by,
      coalesce(sum(quantity) filter (where ${takeable}), 0)
        < ${query.quantity}::numeric as short,
      coalesce(sum(quantity) filter (where ${takeable}), 0)::text as usable,
      sum(quantity) filter (where expired)::text as expired,
      sum(quantity) filter (where short_dated)::text as short_dated
    from candidates
  `);

  const [summary] = shortfall.rows as {
    short_by: string;
    short: boolean;
    usable: string;
    expired: string | null;
    short_dated: string | null;
  }[];

  return {
    candidates: rows.rows.map((row) => ({
      row: {
        lotId: row.lot_id as string,
        code: row.code as string,
        expiresAt: (row.expires_at as string | null) ?? null,
        expiry: row.expiry as LotExpiry,
        onHand: row.on_hand as string,
        take: row.take as string,
        taken: row.taken as boolean,
        expired: row.expired as boolean,
      },
      locationId: row.location_id as string,
      short: row.short_dated as boolean,
    })),
    shortBy: summary.short ? summary.short_by : null,
    usable: summary.usable,
    expired: summary.expired,
    shortDated: summary.short_dated,
  };
}

/**
 * The lots to move, earliest expiry first, each with the place it leaves,
 * locked for the rest of the transaction. Throws when the location cannot
 * cover the quantity, naming the component and the gap, or, where expired
 * lots are part of the gap, how many there have expired (ADR-097, R1), in
 * the words of what it is taken for: a shipment, or a run's release,
 * top-up or close.
 *
 * Locked before reading, by place and then lot (lockPiles): a window
 * function cannot be combined with FOR UPDATE, and two releases drawing on
 * the same shelf must not both plan to take the same units.
 */
export async function allocateFefo(
  tx: Tx,
  query: CandidateQuery & { sku: string; takenFor: 'shipment' | 'run' },
): Promise<{ lotId: string; locationId: string; quantity: string }[]> {
  await lockPiles(tx, query, sql`sl.lot_id is not null`);

  const { candidates, shortBy, usable, expired, shortDated } =
    await placedLotCandidates(tx, query);

  if (shortBy !== null) {
    throw new ConflictException(
      shortRefusal(query, { shortBy, usable, expired, shortDated }),
    );
  }

  return candidates
    .filter((candidate) => candidate.taken)
    .map((candidate) => ({
      lotId: candidate.lotId,
      locationId: candidate.locationId,
      quantity: candidate.take,
    }));
}

/**
 * Stock with no lot, taken place by place in path order (ADR-097, A5):
 * from each place the pick draws on, what it holds, until the quantity is
 * met. For an exact place, the place alone. Each take with what its place
 * holds, for a dialog that shows the shelf. `shortBy` is what they lack
 * together, null when they cover it. Read without a lock: a preview's.
 */
export async function untrackedByPlace(
  tx: Tx,
  query: PickFrom & { variantId: string; quantity: string },
): Promise<{
  takes: { locationId: string; onHand: string; quantity: string }[];
  shortBy: string | null;
}> {
  return byPlace(tx, query, sql`sl.lot_id is null`, query.quantity);
}

/**
 * untrackedByPlace for a move, locked first as allocateFefo locks lots;
 * refused when the places cannot cover it, naming the item and the gap.
 */
export async function allocateUntracked(
  tx: Tx,
  query: PickFrom & { variantId: string; quantity: string; sku: string },
): Promise<{ locationId: string; quantity: string }[]> {
  await lockPiles(tx, query, sql`sl.lot_id is null`);

  const { takes, shortBy } = await untrackedByPlace(tx, query);

  if (shortBy !== null) {
    throw new ConflictException(
      t(
        {
          id: 'stock.placeShort',
          defaultMessage:
            'Not enough {sku} at that location: {quantity} needed, {shortBy} short. Choose another place to take it from, or a smaller quantity.',
        },
        // As the page writes them, 2 not 2.0000 (S4a, #160).
        {
          sku: query.sku,
          quantity: readableQuantity(query.quantity),
          shortBy: readableQuantity(shortBy),
        },
      ),
    );
  }

  return takes;
}

/**
 * Where each lot chosen by hand leaves from (ADR-097, S3), its total and
 * its expiry checked first by assertPickedLots. The place it names, which
 * must be one the pick draws on; with none named, its places among those
 * in path order, each giving what it holds of the lot until the quantity
 * chosen is met, as the automatic pick takes one lot on two shelves (A5).
 * Refused, naming the lot, where the place named is not one of them, or
 * where its places there hold too little.
 */
export async function placePickedLots(
  tx: Tx,
  query: PickFrom & { variantId: string },
  picked: { lotId: string; quantity: string; locationId?: string }[],
): Promise<{ lotId: string; locationId: string; quantity: string }[]> {
  await lockPiles(tx, query, sql`sl.lot_id is not null`);

  const placed: { lotId: string; locationId: string; quantity: string }[] = [];

  for (const entry of picked) {
    if (entry.locationId) {
      const [among] = (
        await tx.execute<{ inside: boolean }>(sql`
          select exists (
            select 1 from (${placesOf(query)}) p
            where p.location_id = ${entry.locationId}::uuid
          ) as inside
        `)
      ).rows;

      if (!among.inside) {
        throw new BadRequestException(
          t(
            {
              id: 'stock.lots.chosenOutside',
              defaultMessage:
                'Lot {code} was chosen at a place outside the one picked from, or at one not marked available. Choose its lots again.',
            },
            { code: await lotCode(tx, query.organizationId, entry.lotId) },
          ),
        );
      }

      placed.push({
        lotId: entry.lotId,
        locationId: entry.locationId,
        quantity: entry.quantity,
      });
      continue;
    }

    const { takes, shortBy } = await byPlace(
      tx,
      query,
      sql`sl.lot_id = ${entry.lotId}::uuid`,
      entry.quantity,
    );

    if (shortBy !== null) {
      throw new ConflictException(
        t(
          {
            id: 'stock.lots.chosenShort',
            defaultMessage:
              'Not enough of lot {code} at that location: {quantity} chosen, {shortBy} short. Choose its lots again.',
          },
          {
            code: await lotCode(tx, query.organizationId, entry.lotId),
            quantity: readableQuantity(entry.quantity),
            shortBy: readableQuantity(shortBy),
          },
        ),
      );
    }

    for (const take of takes) {
      placed.push({ lotId: entry.lotId, ...take });
    }
  }

  return placed;
}

/** The places a pick draws on: the walk, or the exact place alone. */
function placesOf(query: PickFrom): SQL {
  return query.walk
    ? pickPlaces(query.organizationId, query.locationId)
    : sql`select ${query.locationId}::uuid as location_id, 1::bigint as place_order`;
}

/**
 * The piles of one item a pick may take, locked by place and then lot,
 * the order the stock service locks piles in, so two picks over the same
 * shelves wait for each other rather than deadlock.
 */
async function lockPiles(
  tx: Tx,
  query: PickFrom & { variantId: string },
  lot: SQL,
): Promise<void> {
  await tx.execute(sql`
    select 1 from stock_levels sl
    where sl.organization_id = ${query.organizationId}::uuid
      and sl.variant_id = ${query.variantId}::uuid
      and ${
        query.walk
          ? sql`sl.location_id in (select p.location_id from (${placesOf(query)}) p)`
          : sql`sl.location_id = ${query.locationId}::uuid`
      }
      and ${lot}
      and sl.quantity > 0
    order by sl.location_id, sl.lot_id
    for update
  `);
}

/** One pile per place, taken in path order until `quantity` is met. */
async function byPlace(
  tx: Tx,
  query: PickFrom & { variantId: string },
  lot: SQL,
  quantity: string,
): Promise<{
  takes: { locationId: string; onHand: string; quantity: string }[];
  shortBy: string | null;
}> {
  const piles = sql`
    select sl.location_id, sl.quantity, p.place_order
    from stock_levels sl
    join (${placesOf(query)}) p on p.location_id = sl.location_id
    where sl.organization_id = ${query.organizationId}::uuid
      and sl.variant_id = ${query.variantId}::uuid
      and ${lot}
      and sl.quantity > 0
  `;

  const { rows } = await tx.execute<{
    location_id: string;
    on_hand: string;
    take: string;
  }>(sql`
    with piles as (${piles}),
    ordered as (
      select
        location_id, quantity, place_order,
        coalesce(
          sum(quantity) over (
            order by place_order
            rows between unbounded preceding and 1 preceding
          ),
          0
        ) as before
      from piles
    )
    select location_id, quantity::text as on_hand,
      least(quantity, ${quantity}::numeric - before)::text as take
    from ordered
    where ${quantity}::numeric - before > 0
    order by place_order
  `);

  const [gap] = (
    await tx.execute<{ short_by: string; short: boolean }>(sql`
      with piles as (${piles})
      select
        greatest(${quantity}::numeric - coalesce(sum(quantity), 0), 0)::text as short_by,
        coalesce(sum(quantity), 0) < ${quantity}::numeric as short
      from piles
    `)
  ).rows;

  return {
    takes: rows.map((row) => ({
      locationId: row.location_id,
      onHand: row.on_hand,
      quantity: row.take,
    })),
    shortBy: gap.short ? gap.short_by : null,
  };
}

async function lotCode(
  tx: Tx,
  organizationId: string,
  lotId: string,
): Promise<string> {
  const [lot] = (
    await tx.execute<{ code: string }>(sql`
      select lt.code from lots lt
      where lt.organization_id = ${organizationId}::uuid
        and lt.id = ${lotId}::uuid
    `)
  ).rows;
  return lot?.code ?? lotId;
}

/** Why the location cannot cover a request, and what to do. */
function shortRefusal(
  query: CandidateQuery & { sku: string; takenFor: 'shipment' | 'run' },
  gap: {
    shortBy: string;
    usable: string;
    expired: string | null;
    shortDated: string | null;
  },
): Translatable {
  if (query.fromRunId) {
    return t(
      {
        id: 'stock.lots.runShort',
        defaultMessage:
          'Not enough {sku} was issued to this run to consume {quantity}: {shortBy} short. Move the missing units to the run’s location first.',
      },
      {
        sku: query.sku,
        quantity: readableQuantity(query.quantity),
        shortBy: readableQuantity(gap.shortBy),
      },
    );
  }

  // Short of what the customer needs, a sale's alone (ADR-097, 2a).
  if (gap.shortDated !== null && query.minDaysLeft) {
    const values = {
      sku: query.sku,
      usable: readableQuantity(gap.usable),
      days: query.minDaysLeft,
      shortDated: readableQuantity(gap.shortDated),
      expired: gap.expired === null ? 'none' : readableQuantity(gap.expired),
    };
    return t(
      {
        id: 'stock.lots.shipShortDated',
        defaultMessage:
          'Only {usable} of {sku} can ship: the customer needs {days, plural, one {# day} other {# days}} left, and {shortDated} here have fewer.{expired, select, none {} other { {expired} here have expired.}} Ship {usable} now, choose lots by hand if the customer agrees, or receive more first.',
      },
      values,
    );
  }

  if (gap.expired === null) {
    return t(
      {
        id: 'stock.lots.locationShort',
        defaultMessage:
          'Not enough {sku} in lots at that location: {quantity} needed, {shortBy} short.',
      },
      // As the page writes them, 24 not 24.0000 (#160, #798).
      {
        sku: query.sku,
        quantity: readableQuantity(query.quantity),
        shortBy: readableQuantity(gap.shortBy),
      },
    );
  }

  const values = {
    sku: query.sku,
    usable: readableQuantity(gap.usable),
    expired: readableQuantity(gap.expired),
  };

  return query.takenFor === 'shipment'
    ? t(
        {
          id: 'stock.lots.shipShortExpired',
          defaultMessage:
            'Only {usable} of {sku} can ship: {expired} here have expired. Ship {usable} now, or receive more first.',
        },
        values,
      )
    : t(
        {
          id: 'stock.lots.runShortExpired',
          defaultMessage:
            'Only {usable} of {sku} can go into this run: {expired} here have expired. Move or receive more here first.',
        },
        values,
      );
}

/**
 * The lots at the location a request may take, each marked `expired` when
 * it is left out as expired (ADR-097, R1). For a run's close, the lots its
 * own transfers carried there, never marked; and where it was issued
 * stock with no lot, released before the component's lot tracking started,
 * the start lot at the place, which took that stock (ADR-094, Q2a): as
 * before the start, that stock is told from no other's there. With
 * `walk`, the lots at each place the walk gives, in its path order.
 */
function candidateScope(query: CandidateQuery, today: string): SQL {
  const issued = (lot: SQL) => sql`
    select sm.lot_id from stock_movements sm
    where sm.organization_id = ${query.organizationId}::uuid
      and sm.reference_type = 'production_order'
      and sm.reference_id = ${query.fromRunId}::uuid
      and sm.to_location_id = ${query.locationId}::uuid
      and sm.variant_id = ${query.variantId}::uuid
      and ${lot}
  `;
  const runFilter = query.fromRunId
    ? sql`
        and (
          sl.lot_id in (${issued(sql`sm.lot_id is not null`)})
          or (
            lt.note = ${TRACKING_STARTED}
            and exists (${issued(sql`sm.lot_id is null`)})
          )
        )`
    : sql``;

  const preferred = query.preferRunId
    ? sql`sl.lot_id in (
        select sm.lot_id from stock_movements sm
        where sm.organization_id = ${query.organizationId}::uuid
          and sm.reference_type = 'production_order'
          and sm.reference_id = ${query.preferRunId}::uuid
          and sm.from_location_id = ${query.locationId}::uuid
          and sm.variant_id = ${query.variantId}::uuid
          and sm.lot_id is not null
      )`
    : sql`false`;

  // A close of what the run was issued takes it expired or not (A2).
  const expired = query.fromRunId ? sql`false` : sql`not ${notExpired(today)}`;
  // A sale's customer's minimum, a lot already expired said as that (2a).
  const short = query.minDaysLeft
    ? shortDated(today, query.minDaysLeft)
    : sql`false`;

  // An exact place as before; a walk's places by a join (ADR-097, R4).
  const places = query.walk
    ? sql`join (${pickPlaces(query.organizationId, query.locationId)}) pl
        on pl.location_id = sl.location_id`
    : sql``;
  const atPlace = query.walk
    ? sql``
    : sql`and sl.location_id = ${query.locationId}::uuid`;
  const except = query.exceptLotId
    ? sql`and sl.lot_id <> ${query.exceptLotId}::uuid`
    : sql``;

  return sql`
    select
      sl.lot_id, sl.location_id, ${query.walk ? sql`pl.place_order` : sql`1`} as place_order,
      sl.quantity, lt.code, lt.expires_at, lt.expiry, lt.created_at,
      ${preferred} as preferred,
      ${expired} as expired,
      ${short} as short_dated
    from stock_levels sl
    join lots lt on lt.id = sl.lot_id
    ${places}
    where sl.organization_id = ${query.organizationId}::uuid
      and sl.variant_id = ${query.variantId}::uuid
      ${atPlace}
      ${except}
      and sl.quantity > 0
      ${runFilter}
  `;
}

/**
 * Lots chosen by hand, for a shipment or a run's release: the one place
 * both are checked (ADR-097, S12).
 *
 * They must add up to exactly what is moved, checked in SQL, because
 * summing decimal strings in JavaScript is the drift ADR-025 exists to
 * prevent; malformed, so a 400, first. And none may have expired by the
 * organization's today, by usable stock's own test (ADR-097, 1a): a 409
 * naming the lot and what to do with it, since Inventory's Correct the
 * count is how expired stock leaves (A3). Whether each lot belongs to the
 * item and holds enough at the source is left to the stock service, which
 * refuses both already.
 */
export async function assertPickedLots(
  tx: Tx,
  organizationId: string,
  picked: { lotId: string; quantity: string }[],
  expected: string,
  sku: string,
): Promise<void> {
  const values = sql.join(
    picked.map((entry) => sql`(${entry.quantity}::numeric)`),
    sql`, `,
  );

  const result = await tx.execute(sql`
    select
      sum(v.q) = ${expected}::numeric as matches,
      sum(v.q)::text as total
    from (values ${values}) as v(q)
  `);

  const [check] = result.rows as { matches: boolean; total: string }[];

  if (!check.matches) {
    throw new BadRequestException(
      t(
        {
          id: 'stock.lotsChosenSkuAdd',
          defaultMessage:
            'The lots chosen for {sku} add up to {total}, but {expected} is needed',
        },
        // As the page writes them, 100 not 100.0000 (ADR-090's review).
        {
          sku,
          total: readableQuantity(check.total),
          expected: readableQuantity(expected),
        },
      ),
    );
  }

  const today = await todayOf(tx, organizationId);
  const ids = sql.join(
    picked.map((entry) => sql`${entry.lotId}::uuid`),
    sql`, `,
  );

  const [lapsed] = (
    await tx.execute(sql`
      select lt.code
      from lots lt
      where lt.organization_id = ${organizationId}::uuid
        and lt.id in (${ids})
        and not ${notExpired(today)}
      order by lt.code
      limit 1
    `)
  ).rows as { code: string }[];

  if (lapsed) {
    throw new ConflictException(
      t(
        {
          id: 'stock.lots.chosenExpired',
          defaultMessage:
            'Lot {code} has expired, so it cannot ship or go into a run. Write it off on Inventory with Correct the count, or send it back to its supplier.',
        },
        { code: lapsed.code },
      ),
    );
  }
}
