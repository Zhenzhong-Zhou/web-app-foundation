import { sql } from 'drizzle-orm';

import type { Tx } from '../stock/stock.service';
import { carriedSinceThePrint } from './pick-lists';

/**
 * One way a shipment differs from the pick list it followed (ADR-097,
 * R15): a lot, or stock with no lot, at one place, with what left of it
 * and what the list printed. `shipped` is null where none of a printed
 * lot left that place; `printed` is null where the list has none of it
 * there.
 */
export interface Difference {
  lineId: string;
  sku: string;
  lotId: string | null;
  lotCode: string | null;
  locationId: string;
  shipped: string | null;
  printed: string | null;
}

/**
 * What differs between each shipment and the pick list it followed
 * (ADR-097, R15), worked out on each read from the two stored records and
 * never stored a third time: the shipment's own movements, and the list's
 * lines. Written once, for Ship, which asks a reason where there is a
 * difference, and for the order's Shipments tab.
 *
 * Judged for the lines the shipment ships, by the lot's and the place's
 * ids, never by a code or a name, so a code corrected or a place renamed
 * later changes nothing: fewer or more of a lot at a place than printed,
 * a lot at a place the list does not have, and a printed lot at a place
 * it did not leave. Stock with no lot is compared by its place alone. A
 * row the list could not pick, with no place, is no difference, and
 * neither is a line the shipment leaves out, nor one that another
 * shipment standing since the print carried before it: that line was
 * done with the list, and this shipment picked it afresh
 * (carriedSinceThePrint). Decimal strings, compared in SQL (ADR-025).
 *
 * A shipment that followed no list has no entry; nor has one that left
 * as printed.
 */
export async function differencesOf(
  tx: Tx,
  organizationId: string,
  shipmentIds: string[],
): Promise<Map<string, Difference[]>> {
  const found = new Map<string, Difference[]>();
  if (shipmentIds.length === 0) return found;

  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    shipment_id: string;
    line_id: string;
    sku: string;
    lot_id: string | null;
    lot_code: string | null;
    location_id: string;
    shipped: string | null;
    printed: string | null;
  }>(sql`
    with followed as (
      select s.id, s.order_id, s.pick_list_id, s.created_at
      from shipments s
      where s.organization_id = ${org}
        and s.id in (${sql.join(
          shipmentIds.map((id) => sql`${id}::uuid`),
          sql`, `,
        )})
        and s.pick_list_id is not null
    ),
    -- What left, by line, lot and shelf. A void's adjustments reference
    -- the shipment too, with their own reason, and are not what left.
    shipped as (
      select
        f.id as shipment_id,
        ol.id as line_id,
        sm.lot_id,
        coalesce(sm.lot_id::text, '') as lot_key,
        sm.from_location_id as location_id,
        sum(sm.quantity) as quantity,
        min(sm.id::text) as first_moved
      from followed f
      join stock_movements sm
        on sm.organization_id = ${org}
        and sm.reference_type = 'shipment'
        and sm.reference_id = f.id
        and sm.reason = 'shipment'
      join order_lines ol
        on ol.organization_id = ${org}
        and ol.order_id = f.order_id
        and ol.variant_id = sm.variant_id
      where not ${carriedSinceThePrint(organizationId, {
        orderId: sql`f.order_id`,
        variantId: sql`ol.variant_id`,
        printId: sql`f.pick_list_id`,
        before: sql`f.created_at`,
      })}
      group by f.id, ol.id, sm.lot_id, sm.from_location_id
    ),
    -- What the list printed for the lines that left and are judged,
    -- each picked row: one with no place is what could not be picked.
    printed as (
      select
        f.id as shipment_id,
        pll.order_line_id as line_id,
        pll.lot_id,
        coalesce(pll.lot_id::text, '') as lot_key,
        pll.location_id,
        sum(pll.quantity) as quantity,
        min(pll.position) as position
      from followed f
      join pick_list_lines pll
        on pll.organization_id = ${org}
        and pll.pick_list_id = f.pick_list_id
      where pll.location_id is not null
        and exists (
          select 1 from shipped x
          where x.shipment_id = f.id
            and x.line_id = pll.order_line_id
        )
      group by f.id, pll.order_line_id, pll.lot_id, pll.location_id
    )
    select
      coalesce(sh.shipment_id, pr.shipment_id) as shipment_id,
      coalesce(sh.line_id, pr.line_id) as line_id,
      ol.sku,
      coalesce(sh.lot_id, pr.lot_id) as lot_id,
      lt.code as lot_code,
      coalesce(sh.location_id, pr.location_id) as location_id,
      sh.quantity::numeric(18, 4)::text as shipped,
      pr.quantity::numeric(18, 4)::text as printed
    from shipped sh
    full join printed pr
      on pr.shipment_id = sh.shipment_id
      and pr.line_id = sh.line_id
      and pr.lot_key = sh.lot_key
      and pr.location_id = sh.location_id
    join order_lines ol
      on ol.organization_id = ${org}
      and ol.id = coalesce(sh.line_id, pr.line_id)
    left join lots lt
      on lt.organization_id = ${org}
      and lt.id = coalesce(sh.lot_id, pr.lot_id)
    where sh.quantity is distinct from pr.quantity
    order by pr.position nulls last, sh.first_moved
  `);

  for (const row of rows) {
    found.set(row.shipment_id, [
      ...(found.get(row.shipment_id) ?? []),
      {
        lineId: row.line_id,
        sku: row.sku,
        lotId: row.lot_id,
        lotCode: row.lot_code,
        locationId: row.location_id,
        shipped: row.shipped,
        printed: row.printed,
      },
    ]);
  }
  return found;
}
