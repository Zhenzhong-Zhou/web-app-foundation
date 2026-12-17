import { Injectable, NotFoundException } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import {
  partnerAddress,
  type PrintedAddress,
  type PrintedSite,
  type Seller,
  sellerOf,
  siteOf,
} from '../../core/documents/parties';
import { documentLanguages } from '../../core/organizations/document-languages';
import { timeZoneOf, todayOf } from '../../core/organizations/time-zone';
import type {
  LentPurpose,
  LentRecordKind,
  LentRecordStatus,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { namedLines } from '../invoices/line-names';
import { onlySite, siteAbove } from '../locations/sites';
import type { Tx } from '../stock/stock.service';
import { handOverMinimum, underStoreMinimum } from './due-back';
import { NO_SUCH_RECORD } from './lent-records.service';
import { recordLots } from './record-lots';

/**
 * One row of the paper: an item before hand-over, or one of its lots
 * after, an item without lots a row with no lot.
 */
export interface LentRecordPrintLine {
  sku: string;
  description: string;
  secondDescription: string | null;
  unitOfMeasure: string;
  /** Null before hand-over, and for an item that moves without lots. */
  lotCode: string | null;
  /** A calendar day (ADR-052); null where the lot has none. */
  expiresAt: string | null;
  /** What the record lends before hand-over; what left, after. */
  quantity: string;
  /** Null before hand-over; on a loan, what the partner holding it bought. */
  sold: string | null;
  /** Null before hand-over. */
  back: string | null;
  /** Null before hand-over. */
  stillWithThem: string | null;
  /**
   * Handed over under the store's minimum days left kept with the
   * hand-over (ADR-099, amended, CS29a): the paper prints it beside the
   * expiry, so the store's signature under Received by covers it.
   */
  underStoreMinimum: boolean;
}

/**
 * A lent record as its paper draws it, Goods on loan, or Goods on
 * consignment for a consignment record (ADR-099, R9, E5; amended, R10,
 * CE3), read as it stands today. No price, no value: the paper travels
 * with the goods, and whoever may see the record may print it.
 */
export interface LentRecordPrint {
  number: string;
  kind: LentRecordKind;
  status: LentRecordStatus;
  createdAt: Date;
  /** Whether a hand-over stands: lots, and what is back, are known. */
  handedOver: boolean;
  /**
   * Whether anything has come back, been closed or been reported sold
   * since: the paper is then also the holder's statement, Back and Still
   * with you beside each line, and Sold on a consignment record's.
   */
  settledInPart: boolean;
  /** Whether anything is reported sold: Sold beside a loan's lines too (CQ6a). */
  anySold: boolean;
  /** None on a consignment record, which has no why. */
  purpose: LentPurpose | null;
  /** The day expected back, or a consignment record's next report due. */
  expectedBack: string;
  /**
   * The organization's today, the day the paper is printed: a
   * consignment record's statement is as of it (CE3).
   */
  asOf: string;
  /** The holder's own number for it, a repair shop's ticket. */
  theirReference: string | null;
  contact: string | null;
  note: string | null;
  /** The name typed at Hand over, printed on Received by's line. */
  receivedBy: string | null;
  /**
   * The store's minimum days left kept with the hand-over (CS29a), which
   * each line marked `underStoreMinimum` is under; null for none.
   */
  handOverMinDaysLeft: number | null;
  language: Locale;
  secondLanguage: Locale | null;
  seller: Seller;
  /**
   * The site the goods leave from, at its address; null prints the
   * registered address alone.
   */
  shipFrom: PrintedSite | null;
  /** The partner who holds them; null for our own people. */
  holderName: string | null;
  holderAddress: PrintedAddress | null;
  /** Who of our own people holds them, and where, in their words. */
  whoAndWhere: string | null;
  lines: LentRecordPrintLine[];
}

/**
 * Reads a lent record for its paper (ADR-099, R9; amended, R10): its
 * number, kind and dates, where the goods leave from and who holds them,
 * why, and each item, by lot once handed over with what is sold, back and
 * still with them. Items named in the holder's document languages, or the
 * organization's for our own people, refused by the purchase order's rule
 * where a required name is missing (ADR-054).
 */
@Injectable()
export class LentRecordPrintService {
  constructor(private readonly tenantDb: TenantDb) {}

  read(lentRecordId: string): Promise<LentRecordPrint> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const org = sql`${organizationId}::uuid`;
      const { rows: records } = await tx.execute<{
        id: string;
        number: string;
        kind: LentRecordKind;
        status: LentRecordStatus;
        created_at: Date;
        partner_id: string | null;
        partner_name: string | null;
        who_and_where: string | null;
        purpose: LentPurpose | null;
        contact: string | null;
        expected_back: string;
        their_reference: string | null;
        note: string | null;
        from_location_id: string | null;
        received_by: string | null;
        handed_over_at: Date | null;
        hand_over_min_days_left: number | null;
      }>(sql`
        select r.id, r.number, r.kind, r.status, r.created_at, r.partner_id,
          p.name as partner_name, r.who_and_where, r.purpose, r.contact,
          r.expected_back::text as expected_back, r.their_reference, r.note,
          r.from_location_id, r.received_by, r.handed_over_at,
          r.hand_over_min_days_left
        from lent_records r
        left join partners p
          on p.id = r.partner_id and p.organization_id = r.organization_id
        where r.organization_id = ${org}
          and r.id = ${lentRecordId}::uuid
      `);
      const [record] = records;
      if (!record) throw new NotFoundException(NO_SUCH_RECORD());

      // Lent or closed, its hand-over stands; to hand over or cancelled,
      // none does, or one undone, whose lots are gone with it.
      const handedOver = record.status === 'lent' || record.status === 'closed';
      // The store's minimum kept with the hand-over (CS29a).
      const minimum = handOverMinimum(await timeZoneOf(tx, organizationId), {
        handedOverAt: record.handed_over_at,
        days: record.hand_over_min_days_left,
      });
      const languages = await documentLanguages(
        tx,
        organizationId,
        record.partner_id,
      );
      const names = await namedLines(
        tx,
        organizationId,
        record.id,
        languages,
        'lent_record',
      );

      const { rows } = await tx.execute<{
        line_id: string;
        sku: string;
        unit_of_measure: string;
        lot_code: string | null;
        expires_at: string | null;
        quantity: string;
        sold: string | null;
        back: string | null;
        still: string | null;
        under_store_minimum: boolean;
      }>(
        handedOver
          ? sql`
            select f.line_id, l.sku, v.unit_of_measure,
              lt.code as lot_code, lt.expires_at::text as expires_at,
              f.lent::numeric(18, 4)::text as quantity,
              f.sold::numeric(18, 4)::text as sold,
              f.back::numeric(18, 4)::text as back,
              f.still::numeric(18, 4)::text as still,
              ${underStoreMinimum(minimum)} as under_store_minimum
            from (${recordLots(organizationId, record.id)}) f
            join lent_record_lines l
              on l.id = f.line_id
              and l.organization_id = ${org}
            join product_variants v
              on v.id = l.variant_id
              and v.organization_id = ${org}
            left join lots lt
              on lt.id = f.lot_id
              and lt.organization_id = ${org}
            order by l.sku, lt.expires_at nulls last, lt.code
          `
          : sql`
            select l.id as line_id, l.sku, v.unit_of_measure,
              null as lot_code, null as expires_at,
              l.quantity::text as quantity, null as sold, null as back,
              null as still, false as under_store_minimum
            from lent_record_lines l
            join product_variants v
              on v.id = l.variant_id
              and v.organization_id = ${org}
            where l.organization_id = ${org}
              and l.lent_record_id = ${record.id}::uuid
            order by l.sku
          `,
      );

      return {
        number: record.number,
        kind: record.kind,
        status: record.status,
        createdAt: new Date(record.created_at),
        handedOver,
        // Each figure numeric(18, 4) as text, so equal only when the same.
        settledInPart: rows.some(
          (row) => row.still !== null && row.still !== row.quantity,
        ),
        anySold: rows.some((row) => row.sold !== null && row.sold !== '0.0000'),
        purpose: record.purpose,
        expectedBack: record.expected_back,
        asOf: await todayOf(tx, organizationId),
        theirReference: record.their_reference,
        contact: record.contact,
        note: record.note,
        receivedBy: record.received_by,
        handOverMinDaysLeft: minimum?.days ?? null,
        language: languages.language,
        secondLanguage: languages.secondLanguage,
        seller: await sellerOf(tx, organizationId),
        shipFrom: await siteOf(
          tx,
          organizationId,
          await leavesFrom(
            tx,
            organizationId,
            handedOver ? record.from_location_id : null,
          ),
        ),
        holderName: record.partner_name,
        holderAddress: record.partner_id
          ? await partnerAddress(tx, organizationId, record.partner_id, false)
          : null,
        whoAndWhere: record.who_and_where,
        lines: rows.map((row) => ({
          sku: row.sku,
          description: names.get(row.line_id)?.description ?? row.sku,
          secondDescription: names.get(row.line_id)?.secondDescription ?? null,
          unitOfMeasure: row.unit_of_measure,
          lotCode: row.lot_code,
          expiresAt: row.expires_at,
          quantity: row.quantity,
          sold: row.sold,
          back: row.back,
          stillWithThem: row.still,
          underStoreMinimum: row.under_store_minimum,
        })),
      };
    });
  }
}

/**
 * The site the goods leave from, as a supplier return's paper names it:
 * once handed over, the site of our own at or above the place Take from
 * named; before, or where nothing above it is a site, the organization's
 * one site. Null where neither says, for the registered address.
 */
async function leavesFrom(
  tx: Tx,
  organizationId: string,
  fromLocationId: string | null,
): Promise<string | null> {
  const site = fromLocationId
    ? await siteAbove(tx, organizationId, fromLocationId)
    : null;
  return site?.id ?? onlySite(tx, organizationId);
}
