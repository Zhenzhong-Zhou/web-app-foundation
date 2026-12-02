import { BadRequestException, ConflictException } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';

import { readableQuantity } from '../../common/readable-quantity';
import { todayOf } from '../../core/organizations/time-zone';
import type { LotExpiry } from '../../database/schema';
import type { TenantDb } from '../../database/tenant-db.service';
import { t, type Translatable } from '../../i18n/translate';
import { notExpired } from './not-expired';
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

export interface CandidateQuery {
  organizationId: string;
  variantId: string;
  locationId: string;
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
 * All arithmetic is in SQL. A running total over numeric(18,4) is exactly
 * what ADR-025 kept out of JavaScript; `take` is `least(on hand, still
 * needed)` for each lot in turn, computed by the database.
 */
export async function lotCandidates(
  tx: Tx,
  query: CandidateQuery,
): Promise<{
  candidates: LotCandidate[];
  shortBy: string | null;
  /** What may be taken there, the expired left out. */
  usable: string;
  /** What is there and expired, left out; null when none. */
  expired: string | null;
}> {
  const scope = candidateScope(query, await todayOf(tx, query.organizationId));

  const rows = await tx.execute(sql`
    with candidates as (${scope}),
    ordered as (
      select
        lot_id, code, expires_at, expiry, created_at, quantity, preferred, expired,
        coalesce(
          sum(case when expired then 0 else quantity end) over (
            order by expired asc, preferred desc, expires_at asc nulls last, created_at asc, lot_id asc
            rows between unbounded preceding and 1 preceding
          ),
          0
        ) as before
      from candidates
    )
    select
      lot_id,
      code,
      expires_at,
      expiry,
      expired,
      quantity::text as on_hand,
      (case
        when expired then 0
        else greatest(least(quantity, ${query.quantity}::numeric - before), 0)
      end)::text as take,
      not expired and least(quantity, ${query.quantity}::numeric - before) > 0 as taken
    from ordered
    order by expired asc, preferred desc, expires_at asc nulls last, created_at asc, lot_id asc
  `);

  const shortfall = await tx.execute(sql`
    with candidates as (${scope})
    select
      greatest(
        ${query.quantity}::numeric - coalesce(sum(quantity) filter (where not expired), 0),
        0
      )::text as short_by,
      coalesce(sum(quantity) filter (where not expired), 0)
        < ${query.quantity}::numeric as short,
      coalesce(sum(quantity) filter (where not expired), 0)::text as usable,
      sum(quantity) filter (where expired)::text as expired
    from candidates
  `);

  const [summary] = shortfall.rows as {
    short_by: string;
    short: boolean;
    usable: string;
    expired: string | null;
  }[];

  return {
    candidates: rows.rows.map((row) => ({
      lotId: row.lot_id as string,
      code: row.code as string,
      expiresAt: (row.expires_at as string | null) ?? null,
      expiry: row.expiry as LotExpiry,
      onHand: row.on_hand as string,
      take: row.take as string,
      taken: row.taken as boolean,
      expired: row.expired as boolean,
    })),
    shortBy: summary.short ? summary.short_by : null,
    usable: summary.usable,
    expired: summary.expired,
  };
}

/**
 * The lots to move, earliest expiry first, locked for the rest of the
 * transaction. Throws when the location cannot cover the quantity, naming the
 * component and the gap, or, where expired lots are part of the gap, how
 * many there have expired (ADR-097, R1), in the words of what it is taken
 * for: a shipment, or a run's release, top-up or close.
 *
 * Locked before reading, in lot-id order: a window function cannot be
 * combined with FOR UPDATE, and two releases drawing on the same shelf must
 * not both plan to take the same units. Sorting the lock order is the same
 * deadlock rule the stock service follows for transfers.
 */
export async function allocateFefo(
  tx: Tx,
  query: CandidateQuery & { sku: string; takenFor: 'shipment' | 'run' },
): Promise<{ lotId: string; quantity: string }[]> {
  await tx.execute(sql`
    select 1 from stock_levels
    where organization_id = ${query.organizationId}::uuid
      and variant_id = ${query.variantId}::uuid
      and location_id = ${query.locationId}::uuid
      and lot_id is not null
      and quantity > 0
    order by lot_id
    for update
  `);

  const { candidates, shortBy, usable, expired } = await lotCandidates(
    tx,
    query,
  );

  if (shortBy !== null) {
    throw new ConflictException(
      shortRefusal(query, { shortBy, usable, expired }),
    );
  }

  return candidates
    .filter((candidate) => candidate.taken)
    .map((candidate) => ({ lotId: candidate.lotId, quantity: candidate.take }));
}

/** Why the location cannot cover a request, and what to do. */
function shortRefusal(
  query: CandidateQuery & { sku: string; takenFor: 'shipment' | 'run' },
  gap: { shortBy: string; usable: string; expired: string | null },
): Translatable {
  if (query.fromRunId) {
    return t(
      {
        id: 'stock.lots.runShort',
        defaultMessage:
          'Not enough {sku} was issued to this run to consume {quantity}: {shortBy} short. Move the missing units to the run’s location first.',
      },
      { sku: query.sku, quantity: query.quantity, shortBy: gap.shortBy },
    );
  }

  if (gap.expired === null) {
    return t(
      {
        id: 'stock.lots.locationShort',
        defaultMessage:
          'Not enough {sku} in lots at that location: {quantity} needed, {shortBy} short.',
      },
      { sku: query.sku, quantity: query.quantity, shortBy: gap.shortBy },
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
 * before the start, that stock is told from no other's there.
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

  return sql`
    select
      sl.lot_id, sl.quantity, lt.code, lt.expires_at, lt.expiry, lt.created_at,
      ${preferred} as preferred,
      ${expired} as expired
    from stock_levels sl
    join lots lt on lt.id = sl.lot_id
    where sl.organization_id = ${query.organizationId}::uuid
      and sl.variant_id = ${query.variantId}::uuid
      and sl.location_id = ${query.locationId}::uuid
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
        { sku, total: check.total, expected },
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
