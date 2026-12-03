import { sql } from 'drizzle-orm';

import { takeableFor } from '../stock/availability';
import type { Tx } from '../stock/stock.service';
import { usableByLocation } from '../stock/usable-stock';
import { followedLines, type PrintHeader } from './pick-lists';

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
  /** At the latest print's place, for a line it covers; else null. */
  printed: string | null;
  more_than_printed: string | null;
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
 * beside them. An order has one line per item.
 *
 * At the place the latest print was made from, each line that print
 * covers, as Ship follows it (followedLines), gains `printed`, what the
 * print lists, and `more_than_printed`, how much more than that can ship
 * there now, zero for none (S17a, S20a): so Ship fills the print's
 * quantity and says before Ship what more there is. Null at every other
 * place, for a line the print does not cover, and with no print.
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
    figures as (
      select
        pl.place_id,
        ln.line_id,
        ln.created_at,
        ln.outstanding,
        least(ln.outstanding, coalesce(a.usable, 0)) as here,
        least(
          ln.outstanding,
          coalesce(a.usable, 0),
          coalesce(tk.takeable, 0)
        ) as can_ship,
        coalesce(a.expired, 0) as expired
      from (select distinct a.place_id from at_place a) pl
      cross join lines ln
      left join at_place a
        on a.place_id = pl.place_id
        and a.variant_id = ln.variant_id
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
      (f.here - f.can_ship)::numeric(18, 4)::text as held_for_others,
      (f.outstanding - f.here)::numeric(18, 4)::text as not_here,
      f.expired::numeric(18, 4)::text as expired,
      pr.quantity::numeric(18, 4)::text as printed,
      -- greatest() passes over a null, so none where nothing is printed.
      case when pr.quantity is not null
        then greatest(f.can_ship - pr.quantity, 0)::numeric(18, 4)::text
      end as more_than_printed
    from figures f
    join tree t on t.id = f.place_id
    join locations loc
      on loc.id = f.place_id
      and loc.organization_id = ${org}
    left join printed pr
      on pr.line_id = f.line_id
      and f.place_id = ${print?.locationId ?? null}::uuid
    order by
      sum(f.can_ship / f.outstanding) over (partition by f.place_id) desc,
      t.names,
      f.place_id,
      f.created_at,
      f.line_id
  `);

  return rows;
}
