import { type SQL, sql } from 'drizzle-orm';

import type { Translatable } from '../../i18n/translate';
import { holdsSql } from './availability';
import { notExpired } from './not-expired';
import { placeInRefusal } from './place-paths';
import type { Tx } from './stock.service';
import { issuedByPlace, usableByItem } from './usable-stock';

/**
 * What a document takes from named shelves, each lot on each shelf, read
 * against what stands in its way (ADR-098, R3; ADR-099, R3): a supplier
 * return's Ship back and a lent record's Hand over, which may take any lot
 * from any place, an expired lot and a place not available among them, and
 * so read three figures rather than a pick's. One read for each, its
 * refusal worded by the document; never a copy.
 */
export interface ShelfTake {
  variantId: string;
  sku: string;
  lotId: string | null;
  lotCode: string | null;
  locationId: string;
  quantity: string;
}

const uuid = (id: string): SQL => sql`${id}::uuid`;

/** The codes the takes touch, each once, as a parenthesised list. */
function variantsOf(takes: ShelfTake[]): SQL {
  return sql`(${sql.join(
    [...new Set(takes.map((take) => take.variantId))].map(uuid),
    sql`, `,
  )})`;
}

/** The takes as a VALUES list, every table aliased by the caller. */
function takesSql(takes: ShelfTake[]): SQL {
  return sql.join(
    takes.map(
      (take) =>
        sql`(${take.variantId}::uuid, ${take.sku}, ${take.lotId}::uuid, ${take.lotCode}::text, ${take.locationId}::uuid, ${take.quantity}::numeric)`,
    ),
    sql`, `,
  );
}

/**
 * A place as a refusal names it: its path (design language, "Numbers"),
 * or whom a holder's place stands for, in the reader's language (review
 * 57).
 */
export function placeNamed(
  tx: Tx,
  organizationId: string,
  locationId: string,
): Promise<string | Translatable> {
  return placeInRefusal(tx, organizationId, locationId);
}

/** The first take whose shelf holds less than it asks; null when none. */
export async function shelfShort(
  tx: Tx,
  organizationId: string,
  takes: ShelfTake[],
): Promise<{
  sku: string;
  lot_code: string | null;
  location_id: string;
  on_hand: string;
  quantity: string;
} | null> {
  if (!takes.length) return null;
  const org = uuid(organizationId);
  const { rows } = await tx.execute<{
    sku: string;
    lot_code: string | null;
    location_id: string;
    on_hand: string;
    quantity: string;
  }>(sql`
    select p.sku, p.lot_code, p.location_id,
      coalesce(sl.quantity, 0)::numeric(18, 4)::text as on_hand,
      p.quantity::numeric(18, 4)::text as quantity
    from (values ${takesSql(takes)})
      as p(variant_id, sku, lot_id, lot_code, location_id, quantity)
    left join stock_levels sl
      on sl.organization_id = ${org}
      and sl.variant_id = p.variant_id
      and sl.location_id = p.location_id
      and sl.lot_id is not distinct from p.lot_id
    where coalesce(sl.quantity, 0) < p.quantity
    limit 1
  `);
  return rows[0] ?? null;
}

/**
 * The first take that would leave less at its place than a released run
 * was issued there (ADR-098, R3), at any place, marked available or not:
 * what is left there not expired must still cover what the runs there were
 * issued and have not consumed (issuedByPlace, the usable rule's own
 * figure). With how much can go from there, and a run in the way, by its
 * reference or what it makes. Null when none.
 */
export async function issuedInTheWay(
  tx: Tx,
  organizationId: string,
  takes: ShelfTake[],
  today: string,
): Promise<{
  sku: string;
  location_id: string;
  issued: string;
  takeable: string;
  run: string;
} | null> {
  if (!takes.length) return null;
  const org = uuid(organizationId);
  const variants = variantsOf(takes);
  const { rows } = await tx.execute<{
    sku: string;
    location_id: string;
    issued: string;
    takeable: string;
    run: string;
  }>(sql`
    with taken as (
      select p.variant_id, p.sku, p.location_id,
        sum(p.quantity) filter (where ${notExpired(today)}) as unexpired
      from (values ${takesSql(takes)})
        as p(variant_id, sku, lot_id, lot_code, location_id, quantity)
      left join lots lt
        on lt.id = p.lot_id
        and lt.organization_id = ${org}
      group by p.variant_id, p.sku, p.location_id
    ),
    there as (
      select sl.variant_id, sl.location_id,
        coalesce(sum(sl.quantity) filter (where ${notExpired(today)}), 0)
          as unexpired
      from stock_levels sl
      left join lots lt
        on lt.id = sl.lot_id
        and lt.organization_id = ${org}
      where sl.organization_id = ${org}
        and sl.variant_id in ${variants}
      group by sl.variant_id, sl.location_id
    )
    select k.sku, k.location_id,
      i.quantity::numeric(18, 4)::text as issued,
      greatest(h.unexpired - i.quantity, 0)::numeric(18, 4)::text
        as takeable,
      (
        -- A run is named by its reference, or by what it makes where it
        -- has none.
        select coalesce(po.reference, out.sku)
        from production_orders po
        join product_variants out
          on out.id = po.output_variant_id
          and out.organization_id = ${org}
        join production_order_lines pol
          on pol.production_order_id = po.id
          and pol.organization_id = ${org}
        where po.organization_id = ${org}
          and po.status = 'released'
          and po.location_id = k.location_id
          and pol.component_variant_id = k.variant_id
          and pol.supply_type = 'stocked'
        order by po.reference
        limit 1
      ) as run
    from taken k
    join there h
      on h.variant_id = k.variant_id and h.location_id = k.location_id
    join (${issuedByPlace(organizationId, variants)}) i
      on i.variant_id = k.variant_id and i.location_id = k.location_id
    where k.unexpired > 0
      and i.quantity > 0
      and h.unexpired - k.unexpired < i.quantity
    limit 1
  `);
  return rows[0] ?? null;
}

/**
 * The first code whose takes would take usable stock a confirmed sale
 * holds (ADR-098, R3), by the figures Ship out reads (assertTakeable's):
 * the usable part of what leaves, at places marked available and not
 * expired, may be no more than the usable stock nobody holds. Expired
 * stock and stock at a place not available hold nothing, so they always
 * go. With how much can go, how much is held, and the orders that would go
 * short, the latest confirmed first, as the holds share out, at most
 * three. Null when none.
 */
export async function heldInTheWay(
  tx: Tx,
  organizationId: string,
  takes: ShelfTake[],
  today: string,
): Promise<{
  sku: string;
  lots: string[];
  takeable: string;
  held: string;
  orders: string[];
} | null> {
  if (!takes.length) return null;
  const org = uuid(organizationId);
  const variants = variantsOf(takes);
  const { rows } = await tx.execute<{
    variant_id: string;
    sku: string;
    lots: string[];
    takeable: string;
    held: string;
    gap: string;
  }>(sql`
    with taken as (
      select p.variant_id, p.sku,
        sum(p.quantity) as usable,
        array_remove(array_agg(distinct p.lot_code), null) as lots
      from (values ${takesSql(takes)})
        as p(variant_id, sku, lot_id, lot_code, location_id, quantity)
      join locations loc
        on loc.id = p.location_id
        and loc.organization_id = ${org}
        and loc.is_available
      left join lots lt
        on lt.id = p.lot_id
        and lt.organization_id = ${org}
      where ${notExpired(today)}
      group by p.variant_id, p.sku
    ),
    free as (${freeOfHolds(organizationId, today, variants)})
    select k.variant_id, k.sku, k.lots,
      f.takeable::numeric(18, 4)::text as takeable,
      f.held::numeric(18, 4)::text as held,
      (k.usable - f.takeable)::text as gap
    from taken k
    join free f on f.variant_id = k.variant_id
    where f.held > 0
      and k.usable > f.takeable
    order by k.sku
    limit 1
  `);
  const [held] = rows;
  if (!held) return null;

  return {
    sku: held.sku,
    lots: held.lots,
    takeable: held.takeable,
    held: held.held,
    orders: (
      await ordersShort(tx, organizationId, today, held.variant_id, held.gap)
    ).map((order) => order.number),
  };
}

/**
 * What of each item in `variants` can go past what confirmed sales hold
 * (ADR-045; ADR-099, K31): its usable stock, at places marked available
 * and not expired, less every hold on it, never below nothing, beside
 * what is held. Rows `variant_id, takeable, held` for the items any sale
 * holds. The one figure heldInTheWay holds takes to, and the one Hand
 * over's proposal stops at (S39a); never a second sum of it.
 */
export function freeOfHolds(
  organizationId: string,
  today: string,
  variants: SQL,
): SQL {
  return sql`
    select h.variant_id,
      greatest(coalesce(s.usable, 0) - h.held, 0) as takeable,
      h.held
    from (
      select h.variant_id, sum(h.held) as held
      from (${holdsSql(organizationId, today, variants)}) h
      group by h.variant_id
    ) h
    left join (${usableByItem(organizationId, today, variants)}) s
      on s.variant_id = h.variant_id
    where h.held > 0
  `;
}

/**
 * The orders that go short when `gap` more of an item leaves than can go
 * past its holds: the latest confirmed first, as the holds share out
 * earliest first (holdsSql), until the gap is covered; at most three,
 * each by its id and number, so a screen can link it (K31, S39a).
 */
export async function ordersShort(
  tx: Tx,
  organizationId: string,
  today: string,
  variantId: string,
  gap: string,
): Promise<{ id: string; number: string }[]> {
  const short = await ordersShortOf(tx, organizationId, today, [
    { key: variantId, variantId, gap },
  ]);
  return short.get(variantId) ?? [];
}

/**
 * ordersShort for several gaps at once, each by its key, in one statement
 * (C4): Hand over asks it for every line the holds leave short, never a
 * round trip a line.
 */
export async function ordersShortOf(
  tx: Tx,
  organizationId: string,
  today: string,
  gaps: { key: string; variantId: string; gap: string }[],
): Promise<Map<string, { id: string; number: string }[]>> {
  const short = new Map<string, { id: string; number: string }[]>();
  if (!gaps.length) return short;
  const org = uuid(organizationId);
  const variants = sql`(${sql.join(
    [...new Set(gaps.map((one) => one.variantId))].map(uuid),
    sql`, `,
  )})`;
  const { rows } = await tx.execute<{
    key: string;
    id: string;
    number: string;
  }>(sql`
    with held as (
      select h.variant_id, o.id, o.number, o.confirmed_at,
        coalesce(sum(h.held) over (
          partition by h.variant_id
          order by o.confirmed_at desc, h.order_id desc, h.line_id desc
          rows between unbounded preceding and 1 preceding
        ), 0) as after
      from (${holdsSql(organizationId, today, variants)}) h
      join orders o on o.id = h.order_id and o.organization_id = ${org}
      where h.held > 0
    )
    select g.key, s.id, s.number
    from (values ${sql.join(
      gaps.map(
        (one) =>
          sql`(${one.key}::text, ${one.variantId}::uuid, ${one.gap}::numeric)`,
      ),
      sql`, `,
    )}) as g(key, variant_id, gap)
    join held s on s.variant_id = g.variant_id and s.after < g.gap
    group by g.key, s.id, s.number, s.confirmed_at
    -- The latest first, as the holds share out earliest first by when
    -- confirmed, then by order (holdsSql), so a tie reads the same way.
    order by g.key, s.confirmed_at desc, s.id desc
  `);
  for (const row of rows) {
    const orders = short.get(row.key) ?? [];
    if (orders.length < 3) orders.push({ id: row.id, number: row.number });
    short.set(row.key, orders);
  }
  return short;
}
