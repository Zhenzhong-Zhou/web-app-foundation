import { sql } from 'drizzle-orm';

import { takeableFor } from '../stock/availability';
import { notExpired, shortDated } from '../stock/not-expired';
import type { Tx } from '../stock/stock.service';
import { AVAILABLE, usableByLocation } from '../stock/usable-stock';
import { coveredLines, followedLines, type PrintHeader } from './pick-lists';

/**
 * One line of the order at one place, as Postgres returns it: a type, not
 * an interface, so execute takes it as its row.
 */
export type ShipFromRow = {
  location_id: string;
  name: string;
  code: string | null;
  type: string;
  has_places_inside: boolean;
  line_id: string;
  outstanding: string;
  can_ship: string;
  held_for_others: string;
  not_here: string;
  expired: string;
  /** The codes of the lots `expired` counts, in code order. */
  expired_lots: string[];
  short_dated: string;
  /** At the latest print's place, for a line it covers; else null. */
  printed: string | null;
  more_than_printed: string | null;
  /** At the latest print's place, whether it covers the line; else null. */
  covered: boolean | null;
};

/**
 * Where a sale's lines still to ship can come from (ADR-097, R5): each
 * place holding some of them, an exact place or one above it, with what
 * this order may take there of each line and why the rest cannot.
 *
 * Each figure by a rule written once, never a copy: what is there is
 * usable stock, at places marked available alone (usableByLocation), a
 * place above an exact one summing the exact places inside it, as a pick
 * from it walks them (pickPlaces; S12); what may be taken is
 * assertTakeable's figure (takeableFor). For each line, `can_ship`,
 * `held_for_others`, what other orders hold of the usable there, and
 * `not_here`, what is not there usable, add up to what it still has to
 * ship. `expired` is what is there and expired, never taken (R1), said
 * beside them, with `expired_lots`, the codes of its lots, so the line
 * names them (review 5). An order has one line per item.
 *
 * With the customer's minimum shelf life, `minDaysLeft` (2a), usable
 * stock with fewer days left today (shortDated) is not what can ship:
 * `short_dated`, what of the line it would have covered, joins the three
 * above in the sum. Taken from the usable as a whole, as though what
 * released runs were issued there had days enough, so it is never more
 * than a pick there leaves out. "0.0000" without a minimum.
 *
 * At the place the latest print was made from, each line that print
 * covers, as Ship follows it (followedLines), gains `printed`, what the
 * print lists, and `more_than_printed`, how much more than that can ship
 * there now, zero for none (S17a, S20a): so Ship fills the print's
 * quantity and says before Ship what more there is. Null at every other
 * place, for a line the print does not cover, and with no print. There
 * too, every line gains `covered`, whether that print covers it
 * (coveredLines), which Ship needs while the organization ships from a
 * printed list (R14); null at every other place and with no print.
 *
 * A place is offered where it holds any of them, usable or expired; the
 * place that ships the most first, by the share of each line it ships, so
 * no unit outweighs another; then in path order, a site before the
 * places inside it. Rows one per place and line, in that order and the
 * order's line order. All arithmetic in SQL (ADR-025).
 */
export async function shipFromRows(
  tx: Tx,
  organizationId: string,
  orderId: string,
  today: string,
  print: PrintHeader | null,
  minDaysLeft: number | null,
): Promise<ShipFromRow[]> {
  const org = sql`${organizationId}::uuid`;
  const variants = sql`(select ln.variant_id from lines ln)`;

  const { rows } = await tx.execute<ShipFromRow>(sql`
    with recursive tree (id, ids, names, depth) as (
      select l.id, array[l.id], array[l.name::text], 0
      from locations l
      where l.organization_id = ${org}
        and l.parent_id is null
      union all
      select c.id, tree.ids || c.id, tree.names || c.name::text, tree.depth + 1
      from tree
      join locations c
        on c.parent_id = tree.id
        and c.organization_id = ${org}
      where tree.depth < 10
    ),
    lines as (
      select
        ol.id as line_id,
        ol.variant_id,
        ol.created_at,
        ol.quantity_ordered - ol.quantity_fulfilled as outstanding
      from order_lines ol
      where ol.organization_id = ${org}
        and ol.order_id = ${orderId}::uuid
        and not ol.is_closed_short
        and ol.quantity_ordered > ol.quantity_fulfilled
    ),
    takeable as (${takeableFor(organizationId, today, variants, orderId)}),
    printed as (
      ${
        print
          ? sql`
            select fl.order_line_id as line_id, sum(fl.quantity) as quantity
            from (${followedLines(organizationId, orderId, print.id)}) fl
            group by fl.order_line_id
          `
          : sql`select null::uuid as line_id, null::numeric as quantity where false`
      }
    ),
    covered as (
      ${
        print
          ? coveredLines(organizationId, orderId, print.id)
          : sql`select null::uuid as order_line_id where false`
      }
    ),
    at_place as (
      select p.id as place_id, u.variant_id,
        sum(u.usable) as usable,
        sum(u.expired) as expired
      from (${usableByLocation(organizationId, today, variants)}) u
      join tree leaf on leaf.id = u.location_id
      cross join unnest(leaf.ids) as p(id)
      where u.usable > 0 or u.expired > 0
      group by p.id, u.variant_id
    ),
    expired_lots as (
      select p.id as place_id, sl.variant_id,
        array_agg(distinct lt.code order by lt.code) as codes
      from stock_levels sl
      join lots lt
        on lt.id = sl.lot_id
        and lt.organization_id = ${org}
      join locations loc
        on loc.id = sl.location_id
        and loc.organization_id = ${org}
        and ${AVAILABLE}
      join tree leaf on leaf.id = sl.location_id
      cross join unnest(leaf.ids) as p(id)
      where sl.organization_id = ${org}
        and sl.variant_id in ${variants}
        and sl.quantity > 0
        and not ${notExpired(today)}
      group by p.id, sl.variant_id
    ),
    short_at_place as (
      ${
        minDaysLeft
          ? sql`
            select p.id as place_id, sl.variant_id, sum(sl.quantity) as quantity
            from stock_levels sl
            join lots lt
              on lt.id = sl.lot_id
              and lt.organization_id = ${org}
            join locations loc
              on loc.id = sl.location_id
              and loc.organization_id = ${org}
              and ${AVAILABLE}
            join tree leaf on leaf.id = sl.location_id
            cross join unnest(leaf.ids) as p(id)
            where sl.organization_id = ${org}
              and sl.variant_id in ${variants}
              and sl.quantity > 0
              and ${shortDated(today, minDaysLeft)}
            group by p.id, sl.variant_id
          `
          : sql`select null::uuid as place_id, null::uuid as variant_id, null::numeric as quantity where false`
      }
    ),
    figures as (
      select
        pl.place_id,
        ln.line_id,
        ln.created_at,
        ln.outstanding,
        least(ln.outstanding, coalesce(a.usable, 0)) as here,
        -- What the customer's minimum leaves of it: all of it without one.
        least(
          ln.outstanding,
          greatest(coalesce(a.usable, 0) - coalesce(sh.quantity, 0), 0)
        ) as long_enough,
        least(
          ln.outstanding,
          greatest(coalesce(a.usable, 0) - coalesce(sh.quantity, 0), 0),
          coalesce(tk.takeable, 0)
        ) as can_ship,
        coalesce(a.expired, 0) as expired,
        coalesce(ex.codes, array[]::text[]) as expired_lots
      from (select distinct a.place_id from at_place a) pl
      cross join lines ln
      left join at_place a
        on a.place_id = pl.place_id
        and a.variant_id = ln.variant_id
      left join expired_lots ex
        on ex.place_id = pl.place_id
        and ex.variant_id = ln.variant_id
      left join short_at_place sh
        on sh.place_id = pl.place_id
        and sh.variant_id = ln.variant_id
      left join takeable tk on tk.variant_id = ln.variant_id
    )
    select
      f.place_id as location_id,
      loc.name,
      loc.code,
      loc.type,
      exists (
        select 1 from locations c
        where c.parent_id = f.place_id
          and c.organization_id = ${org}
      ) as has_places_inside,
      f.line_id,
      f.outstanding::numeric(18, 4)::text as outstanding,
      f.can_ship::numeric(18, 4)::text as can_ship,
      (f.long_enough - f.can_ship)::numeric(18, 4)::text as held_for_others,
      (f.outstanding - f.here)::numeric(18, 4)::text as not_here,
      f.expired::numeric(18, 4)::text as expired,
      f.expired_lots,
      (f.here - f.long_enough)::numeric(18, 4)::text as short_dated,
      pr.quantity::numeric(18, 4)::text as printed,
      -- greatest() passes over a null, so none where nothing is printed.
      case when pr.quantity is not null
        then greatest(f.can_ship - pr.quantity, 0)::numeric(18, 4)::text
      end as more_than_printed,
      case when f.place_id = ${print?.locationId ?? null}::uuid
        then cv.order_line_id is not null
      end as covered
    from figures f
    join tree t on t.id = f.place_id
    join locations loc
      on loc.id = f.place_id
      and loc.organization_id = ${org}
    left join printed pr
      on pr.line_id = f.line_id
      and f.place_id = ${print?.locationId ?? null}::uuid
    left join covered cv on cv.order_line_id = f.line_id
    order by
      sum(f.can_ship / f.outstanding) over (partition by f.place_id) desc,
      t.names,
      f.place_id,
      f.created_at,
      f.line_id
  `);

  return rows;
}

/**
 * The days a lot must have left to ship on this sale, its customer's
 * minimum shelf life (ADR-097, 2a); null for none.
 */
export async function minDaysLeftOf(
  tx: Tx,
  organizationId: string,
  orderId: string,
): Promise<number | null> {
  const [row] = (
    await tx.execute<{ min_days_left: number | null }>(sql`
      select p.min_days_left
      from orders o
      join partners p
        on p.id = o.partner_id
        and p.organization_id = ${organizationId}::uuid
      where o.organization_id = ${organizationId}::uuid
        and o.id = ${orderId}::uuid
    `)
  ).rows;
  return row?.min_days_left ?? null;
}
