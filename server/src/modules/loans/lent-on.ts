import { sql } from 'drizzle-orm';

import type { Transaction } from '../../database/database.module';
import type { LentRecordKind } from '../../database/schema';
import { isHolderPlaceOf } from '../locations/holder-places';
import type { PileLentOn } from '../stock/dto/lot-trace-response.dto';
import { recordLots } from './record-lots';

/** A pile's key in `lentOnPlaces`' answer: its place, its item and its lot. */
export function pileKey(
  locationId: string,
  variantId: string,
  lotId: string | null,
): string {
  return `${locationId}:${variantId}:${lotId ?? ''}`;
}

/**
 * The lent records whose goods are on each pile at the holders' places
 * among those named (ADR-099, R10; S5a, F61), keyed by `pileKey`: each
 * record with its number, its holder, the day expected back
 * and how many of that item and lot are still with them, by the record's
 * one figure (recordLots), the day back first. A place of our own is
 * never read, so every other pile has none. Stock's opened code, the Lot
 * view, Where it stands and Start tracking lots read it, so a pile there
 * reads "with {holder}, lent on {record}", or "on consignment on
 * {record}" by the record's kind (ADR-099, amended), and links the
 * record.
 */
export async function lentOnPlaces(
  tx: Transaction,
  organizationId: string,
  locationIds: readonly string[],
): Promise<Map<string, PileLentOn[]>> {
  const piles = new Map<string, PileLentOn[]>();
  const ids = [...new Set(locationIds)];
  if (ids.length === 0) return piles;
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    location_id: string;
    variant_id: string;
    lot_id: string | null;
    lent_record_id: string;
    number: string;
    kind: LentRecordKind;
    partner_id: string | null;
    holder_name: string;
    expected_back: string;
    quantity: string;
  }>(sql`
    select hp.id as location_id, x.variant_id, x.lot_id,
      r.id as lent_record_id, r.number, r.kind, r.partner_id,
      coalesce(p.name, r.who_and_where) as holder_name,
      r.expected_back::text as expected_back,
      x.still::numeric(18, 4)::text as quantity
    from locations hp
    join lent_records r
      on r.organization_id = ${org}
      and r.status = 'lent'
      and ${isHolderPlaceOf(sql`hp`, sql`r.partner_id`)}
    left join partners p
      on p.id = r.partner_id and p.organization_id = ${org}
    cross join lateral (${recordLots(organizationId, sql`r.id`)}) x
    where hp.organization_id = ${org}
      and hp.holder is not null
      and hp.id in (${sql.join(
        ids.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
      and x.still > 0
    order by r.expected_back, r.number
  `);
  for (const row of rows) {
    const key = pileKey(row.location_id, row.variant_id, row.lot_id);
    const on = piles.get(key) ?? [];
    on.push({
      lentRecordId: row.lent_record_id,
      number: row.number,
      kind: row.kind,
      partnerId: row.partner_id,
      holderName: row.holder_name,
      expectedBack: row.expected_back,
      quantity: row.quantity,
    });
    piles.set(key, on);
  }
  return piles;
}
