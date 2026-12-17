import { type SQL, sql } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import { onConsignmentByItem } from '../loans/on-consignment';
import { notExpired, shortDated } from './not-expired';
import { placeNameSql } from './place-paths';

/**
 * The rule's two tests, each written once: a lot not expired, notExpired,
 * which picking reads too (ADR-097, R2), on the lot aliased `lt`; and a
 * place marked available (ADR-085), aliased `loc`, which the walk of a
 * place picked from reads too (pick-places.ts; ADR-097, S12).
 */
export const AVAILABLE = sql`loc.is_available`;

/**
 * A place not available has two uses (review 47), each named once here,
 * on the place aliased `loc`: goods of ours set apart, a quarantine shelf
 * or a retention bin (ADR-042), which may still be moved, shipped back to
 * a supplier or counted; and goods with a holder, at the place that
 * stands for whoever holds them (ADR-099, R1), which only their record
 * moves. A holder's place is never available, by the table's check, so a
 * reader that means set apart reads SET_APART, never `not AVAILABLE`.
 */
export const SET_APART = sql`(not loc.is_available and loc.holder is null)`;
export const WITH_HOLDER = sql`(loc.holder is not null)`;

/**
 * The one rule for usable stock (ADR-085; ADR-093, R20): every figure
 * that means usable reads it, never a copy of it.
 *
 * Stock where it can be used, per item and per location marked
 * available (ADR-085): on hand in lots not expired by the organization's
 * today (ADR-072), less what released runs at that location were issued
 * and have not consumed; beside it, what was left out as expired and as
 * issued. Rows `variant_id, location_id, usable, expired, issued,
 * short_dated`, for the items in `variants`, a parenthesised list or
 * subquery of ids.
 *
 * With a customer's minimum shelf life, `minDaysLeft` (ADR-097, 2a),
 * `short_dated` is what of the stock not expired has fewer days left
 * than it today (shortDated), beside `expired`, so what Ship from says
 * can ship reads this rule and no copy of it (review 18); 0 without one.
 *
 * Issued is read from the runs' lines, not the ledger: a release whose
 * source is the run's own location moves nothing, and the run still
 * consumes from it at close (ADR-032). It is taken from the stock not
 * expired, never below zero, so stock moved off a run's location is not
 * left out twice.
 *
 * The stock is summed per item and place before its place is joined,
 * here and in onHandByItem (ADR-093, 34a): joined first, a planner that
 * guesses too few items pairs each with every place and looks each pair
 * up, 125,000 lookups for 1,000 items at the large volume.
 *
 * Raw SQL with every table aliased, so a caller may name the outer
 * tables as it likes.
 */
export function usableByLocation(
  organizationId: string,
  today: string,
  variants: SQL,
  minDaysLeft: number | null = null,
): SQL {
  const org = sql`${organizationId}::uuid`;

  return sql`
    select
      s.variant_id,
      s.location_id,
      greatest(0, s.unexpired - coalesce(i.quantity, 0)) as usable,
      s.expired,
      least(s.unexpired, coalesce(i.quantity, 0)) as issued,
      s.short_dated
    from (
      select
        sl.variant_id,
        sl.location_id,
        coalesce(sum(sl.quantity) filter (
          where not ${notExpired(today)}
        ), 0) as expired,
        coalesce(sum(sl.quantity) filter (
          where ${notExpired(today)}
        ), 0) as unexpired,
        ${
          minDaysLeft
            ? sql`coalesce(sum(sl.quantity) filter (
                where ${shortDated(today, minDaysLeft)}
              ), 0)`
            : sql`0::numeric`
        } as short_dated
      from stock_levels sl
      left join lots lt
        on lt.id = sl.lot_id
        and lt.organization_id = ${org}
      where sl.organization_id = ${org}
        and sl.variant_id in ${variants}
        and sl.quantity > 0
      group by sl.variant_id, sl.location_id
    ) s
    join locations loc
      on loc.id = s.location_id
      and loc.organization_id = ${org}
      and ${AVAILABLE}
    left join (${issuedByPlace(organizationId, variants)}) i
      on i.variant_id = s.variant_id and i.location_id = s.location_id
  `;
}

/**
 * What released runs were issued and have not consumed, per item and the
 * run's place, read from the runs' lines (usableByLocation's issued, before
 * it is taken from the stock not expired): the one figure a ship back to a
 * supplier is held to at any place, marked available or not (ADR-098, R3).
 * Rows `variant_id, location_id, quantity`, for the items in `variants`.
 */
export function issuedByPlace(organizationId: string, variants: SQL): SQL {
  const org = sql`${organizationId}::uuid`;

  return sql`
    select
      pol.component_variant_id as variant_id,
      po.location_id,
      sum(pol.quantity_planned - pol.quantity_consumed) as quantity
    from production_orders po
    join production_order_lines pol
      on pol.production_order_id = po.id
      and pol.organization_id = ${org}
    where po.organization_id = ${org}
      and po.status = 'released'
      and pol.supply_type = 'stocked'
      and pol.component_variant_id in ${variants}
    group by pol.component_variant_id, po.location_id
  `;
}

/**
 * Lots at each place each has a row, by the one rule above, for a lot's
 * trace (ADR-044; ADR-093, 10a; review 27): `usable` its quantity at a
 * place marked available while the lot has not expired by the
 * organization's today, null where not, and `not_usable` the rest. What
 * released runs were issued is counted by item and place, never by lot,
 * so it is not taken here as usableByLocation takes it. The traced lot,
 * and the lots its stock moved on to (ADR-094, S9), each read the same
 * way. Rows `lot_id, location_id, location_name, location_code,
 * is_available, quantity, usable, not_usable`, a place emptied included
 * at 0.
 */
export function usableInLot(
  organizationId: string,
  today: string,
  lotIds: string[],
  /** The reader's, a holder's place named in it (2nd 27). */
  locale: Locale | null,
): SQL {
  const org = sql`${organizationId}::uuid`;
  const usable = sql`${AVAILABLE} and ${notExpired(today)}`;

  return sql`
    select
      sl.lot_id,
      sl.location_id,
      ${placeNameSql(sql.raw('loc'), locale)} as location_name,
      loc.code as location_code,
      loc.is_available,
      sl.quantity,
      case when ${usable} then sl.quantity end as usable,
      case when ${usable} then null else sl.quantity end as not_usable
    from stock_levels sl
    join lots lt
      on lt.id = sl.lot_id
      and lt.organization_id = ${org}
    join locations loc
      on loc.id = sl.location_id
      and loc.organization_id = ${org}
    where sl.organization_id = ${org}
      and sl.lot_id in (${sql.join(
        lotIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
  `;
}

/**
 * Usable stock per item, the one rule above summed over the locations
 * marked available: what holds draw on (ADR-045, amended by ADR-093),
 * and what Reorder's position counts (ADR-085). Rows `variant_id,
 * usable`, for the items in `variants`.
 */
export function usableByItem(
  organizationId: string,
  today: string,
  variants: SQL,
): SQL {
  return sql`
    select u.variant_id, sum(u.usable) as usable
    from (${usableByLocation(organizationId, today, variants)}) u
    group by u.variant_id
  `;
}

/**
 * On hand per item at every place, split by the one rule (ADR-093, R1):
 * usable, and the not usable by why, expired or issued to a run at a
 * place marked available, at a place not available (ADR-042), or at a
 * place that stands for a holder (ADR-099, D3a), never under the third,
 * where it is on consignment, what open consignment records still have
 * with their stores (onConsignmentByItem, from the records' lots), or
 * lent, the rest there (ADR-099, amended, CS6a). The six add up to on
 * hand, and lent and on consignment to the stock at holders' places.
 * Rows `variant_id, on_hand, usable, expired, issued, unavailable, lent,
 * consignment`, for the items in `variants` with stock anywhere; its
 * three parts unioned and grouped by item, never joined, as
 * codeFigures' parts are.
 */
export function onHandByUse(
  organizationId: string,
  today: string,
  variants: SQL,
): SQL {
  return sql`
    select
      h.variant_id,
      sum(h.on_hand) as on_hand,
      sum(h.usable) as usable,
      sum(h.expired) as expired,
      sum(h.issued) as issued,
      sum(h.unavailable) as unavailable,
      sum(h.lent) as lent,
      sum(h.consignment) as consignment
    from (
      select
        oh.variant_id,
        oh.on_hand,
        0::numeric as usable,
        0::numeric as expired,
        0::numeric as issued,
        oh.unavailable,
        oh.lent,
        0::numeric as consignment
      from (${onHandByItem(organizationId, variants)}) oh
      union all
      select a.variant_id, 0, a.usable, a.expired, a.issued, 0, 0, 0
      from (${usableByLocation(organizationId, today, variants)}) a
      union all
      select c.variant_id, 0, 0, 0, 0, 0, -c.consignment, c.consignment
      from (${onConsignmentByItem(organizationId, variants)}) c
    ) h
    group by h.variant_id
  `;
}

/**
 * What has expired per item wherever it sits, places not available
 * among them (#611; review 13), by the rule's own expiry test: Stock's
 * Expires first says "all expired" when it is every unit on hand, though
 * `expired` above counts the places available alone, which leaves a lot
 * on a shelf held back out. Rows `variant_id, expired`, for the items in
 * `variants` with any.
 */
export function expiredByItem(
  organizationId: string,
  today: string,
  variants: SQL,
): SQL {
  const org = sql`${organizationId}::uuid`;

  return sql`
    select sl.variant_id, sum(sl.quantity) as expired
    from stock_levels sl
    join lots lt
      on lt.id = sl.lot_id
      and lt.organization_id = ${org}
    where sl.organization_id = ${org}
      and sl.variant_id in ${variants}
      and sl.quantity > 0
      and not ${notExpired(today)}
    group by sl.variant_id
  `;
}

/**
 * On hand per item at every place, usable or not, and the part of it at
 * places not available (ADR-042), less what of that is lent, at a place
 * that stands for a holder, which is its own part (ADR-099, D3a; such a
 * place is never available, by its check). `lent` here is every unit at
 * a holder's place, a loan's and a consignment record's together, since
 * the place cannot tell them apart; onHandByUse takes the part on
 * consignment out of it by the records (CS6a). It is onHandByUse's
 * first half, and alone what a list sorted by On hand reads (ADR-093, 29a) and what
 * Movements' balance is worked back from (41a). Rows `variant_id,
 * on_hand, unavailable, lent`, for the items in `variants` with stock
 * anywhere.
 */
export function onHandByItem(
  organizationId: string,
  /** Those items alone; none, every item of the organization's. */
  variants?: SQL,
  /** At one place alone, Stock's place chosen (ADR-093, 20a). */
  locationId?: string,
  /** In one lot alone, Movements' lot chosen (ADR-093, 85a). */
  lotId?: string,
): SQL {
  const org = sql`${organizationId}::uuid`;

  return sql`
    select
      s.variant_id,
      sum(s.quantity) as on_hand,
      coalesce(sum(s.quantity) filter (where ${SET_APART}), 0)
        as unavailable,
      coalesce(sum(s.quantity) filter (where ${WITH_HOLDER}), 0) as lent
    from (
      select sl.variant_id, sl.location_id, sum(sl.quantity) as quantity
      from stock_levels sl
      where sl.organization_id = ${org}
        ${variants ? sql`and sl.variant_id in ${variants}` : sql``}
        ${locationId ? sql`and sl.location_id = ${locationId}::uuid` : sql``}
        ${lotId ? sql`and sl.lot_id = ${lotId}::uuid` : sql``}
        and sl.quantity > 0
      group by sl.variant_id, sl.location_id
    ) s
    join locations loc
      on loc.id = s.location_id
      and loc.organization_id = ${org}
    group by s.variant_id
  `;
}
