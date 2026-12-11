import { and, eq, sql } from 'drizzle-orm';

import type { Transaction } from '../../database/database.module';
import { lentRecords } from '../../database/schema';
import { recordLots } from './record-lots';

/**
 * What Take back and Close share (ADR-099, R4, R5): each takes piles of a
 * lent record's lines, a lot of one or an item without lots, out of what
 * is still with the holder (recordLots), and the record closes itself at
 * none. Each refuses in its own words; the figures are read here once.
 */

/** A record's line as Take back and Close read it. */
export interface RecordLine {
  id: string;
  variantId: string;
  sku: string;
  tracksLots: boolean;
}

/** A pile held to its line: how many of it, of a lot or none. */
export interface LinePile {
  line: RecordLine;
  lotId?: string;
  quantity: string;
}

/** A record's lines, each with whether its item moves by lot. */
export async function linesOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<RecordLine[]> {
  const { rows } = await tx.execute<{
    id: string;
    variant_id: string;
    sku: string;
    tracks_lots: boolean;
  }>(sql`
    select l.id, l.variant_id, l.sku, v.tracks_lots
    from lent_record_lines l
    join product_variants v
      on v.id = l.variant_id
      and v.organization_id = l.organization_id
    where l.organization_id = ${organizationId}::uuid
      and l.lent_record_id = ${lentRecordId}::uuid
    order by l.id
  `);
  return rows.map((row) => ({
    id: row.id,
    variantId: row.variant_id,
    sku: row.sku,
    tracksLots: row.tracks_lots,
  }));
}

/**
 * The first pile whose lot is not one the record lent of its line's item,
 * or that names a lot for an item without lots; null when every pile's is.
 * Read after the codes' locks, so a lot that Start tracking lots has just
 * written onto the record counts.
 */
export async function lotNotLent<P extends LinePile>(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  piles: P[],
): Promise<P | null> {
  const { rows } = await tx.execute<{ line_id: string; lot_id: string }>(sql`
    select distinct f.line_id, f.lot_id
    from (${recordLots(organizationId, lentRecordId)}) f
    where f.lot_id is not null
  `);
  return (
    piles.find((pile) =>
      pile.line.tracksLots
        ? !rows.some(
            (one) => one.line_id === pile.line.id && one.lot_id === pile.lotId,
          )
        : Boolean(pile.lotId),
    ) ?? null
  );
}

/**
 * The first lot, or item without lots, the piles ask more of than is
 * still with the holder, the piles of one summed, compared in SQL
 * (ADR-025): its line and lot, its code, its lot's and how many are;
 * null when none does.
 */
export async function overWithThem(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  piles: LinePile[],
): Promise<{
  line_id: string;
  lot_id: string | null;
  sku: string;
  lot_code: string | null;
  still: string;
} | null> {
  const values = sql.join(
    piles.map(
      (pile) =>
        sql`(${pile.line.id}::uuid, ${pile.lotId ?? null}::uuid, ${pile.quantity}::numeric)`,
    ),
    sql`, `,
  );
  const { rows } = await tx.execute<{
    line_id: string;
    lot_id: string | null;
    sku: string;
    lot_code: string | null;
    still: string;
  }>(sql`
    select p.line_id, p.lot_id, l.sku, lt.code as lot_code,
      coalesce(f.still, 0)::numeric(18, 4)::text as still
    from (values ${values}) as p(line_id, lot_id, quantity)
    join lent_record_lines l
      on l.id = p.line_id
      and l.organization_id = ${organizationId}::uuid
    left join (${recordLots(organizationId, lentRecordId)}) f
      on f.line_id = p.line_id
      and f.lot_id is not distinct from p.lot_id
    left join lots lt
      on lt.id = p.lot_id
      and lt.organization_id = ${organizationId}::uuid
    group by p.line_id, p.lot_id, l.sku, lt.code, f.still
    having sum(p.quantity) > coalesce(f.still, 0)
    order by l.sku, lt.code
    limit 1
  `);
  return rows[0] ?? null;
}

/** Whether nothing of the record is still with them (R4, R5). */
export async function nothingWithThem(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<boolean> {
  const { rows } = await tx.execute<{ none: boolean }>(sql`
    select coalesce(sum(f.still), 0) = 0 as none
    from (${recordLots(organizationId, lentRecordId)}) f
  `);
  return rows[0].none;
}

export async function setStatus(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  status: 'lent' | 'closed',
): Promise<void> {
  await tx
    .update(lentRecords)
    .set({ status })
    .where(
      and(
        eq(lentRecords.organizationId, organizationId),
        eq(lentRecords.id, lentRecordId),
      ),
    );
}
