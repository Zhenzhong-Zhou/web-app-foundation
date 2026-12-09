import { sql } from 'drizzle-orm';

import type { Transaction } from '../../database/database.module';
import type { LotLentOn } from '../stock/dto/lot-trace-response.dto';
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
 * record with its number, its holder, the contact, the day expected back
 * and how many of that item and lot are still with them, by the record's
 * one figure (recordLots), the day back first. A place of our own is
 * never read, so every other pile has none. Stock's opened code, the Lot
 * view, Where it stands and Start tracking lots read it, so a pile there
 * reads "with {holder}, lent on {record}" and links the record.
 */
export async function lentOnPlaces(
  tx: Transaction,
  organizationId: string,
  locationIds: readonly string[],
): Promise<Map<string, LotLentOn[]>> {
  const piles = new Map<string, LotLentOn[]>();
  const ids = [...new Set(locationIds)];
  if (ids.length === 0) return piles;
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    location_id: string;
    variant_id: string;
    lot_id: string | null;
    lent_record_id: string;
    number: string;
    partner_id: string | null;
    holder_name: string;
    contact: string | null;
    expected_back: string;
    quantity: string;
  }>(sql`
    select hp.id as location_id, x.variant_id, x.lot_id,
      r.id as lent_record_id, r.number, r.partner_id,
      coalesce(p.name, r.who_and_where) as holder_name, r.contact,
      r.expected_back::text as expected_back,
      x.still::numeric(18, 4)::text as quantity
    from locations hp
    join lent_records r
      on r.organization_id = ${org}
      and r.status = 'lent'
      and r.partner_id is not distinct from hp.partner_id
    left join partners p
      on p.id = r.partner_id and p.organization_id = ${org}
    cross join lateral (${recordLots(organizationId, sql`r.id`)}) x
    where hp.organization_id = ${org}
      and hp.holder is not null
      and hp.holder = case when r.partner_id is null
        then 'own_people' else 'partner' end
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
      partnerId: row.partner_id,
      holderName: row.holder_name,
      contact: row.contact,
      expectedBack: row.expected_back,
      quantity: row.quantity,
    });
    piles.set(key, on);
  }
  return piles;
}
