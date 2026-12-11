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
import type {
  BorrowedPurpose,
  BorrowedRecordStatus,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { namedLines } from '../invoices/line-names';
import { onlySite, siteAbove } from '../locations/sites';
import type { Tx } from '../stock/stock.service';
import { NO_SUCH_BORROWED } from './borrowed-records.service';

/** One row of the paper: a line of the record, an item or a few words. */
export interface BorrowedRecordPrintLine {
  /** Null for a line in words, which has no code. */
  sku: string | null;
  description: string;
  secondDescription: string | null;
  /** Null for a line in words, its quantity printed alone. */
  unitOfMeasure: string | null;
  /** As printed on the goods, in words. */
  lotOrSerial: string | null;
  quantity: string;
  givenBack: string;
  /** Borrowed less what is given back and what is lost or damaged here. */
  stillHere: string;
}

/**
 * A borrowed record as its paper, Borrowed goods, draws it (ADR-099, R14),
 * read as it stands today: the paper that travels with the goods when they
 * are given back, the mirror of Goods on loan. No price, no value: the
 * goods were never the organization's, and whoever may see the record may
 * print it.
 */
export interface BorrowedRecordPrint {
  number: string;
  status: BorrowedRecordStatus;
  createdAt: Date;
  /**
   * Whether anything is given back, or lost or damaged here: the paper is
   * then also a statement, Given back and Still with us beside each line.
   */
  settledInPart: boolean;
  purpose: BorrowedPurpose;
  giveBackBy: string;
  /** The owner's own number for the loan. */
  theirReference: string | null;
  contact: string | null;
  conditionOnArrival: string | null;
  note: string | null;
  language: Locale;
  secondLanguage: Locale | null;
  /** The organization, which holds the goods. */
  seller: Seller;
  /**
   * The site the goods are kept at, at its address; null prints the
   * registered address alone.
   */
  keptAt: PrintedSite | null;
  ownerName: string;
  ownerAddress: PrintedAddress | null;
  lines: BorrowedRecordPrintLine[];
}

/**
 * Reads a borrowed record for its paper: its number and dates, whose the
 * goods are and where they are kept, why, how they arrived, and each line
 * with what is given back and still here. Items named in the owner's
 * document languages, refused by the purchase order's rule where a
 * required name is missing (ADR-054); a line in words as typed.
 */
@Injectable()
export class BorrowedRecordPrintService {
  constructor(private readonly tenantDb: TenantDb) {}

  read(borrowedRecordId: string): Promise<BorrowedRecordPrint> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const org = sql`${organizationId}::uuid`;
      const { rows: records } = await tx.execute<{
        id: string;
        number: string;
        status: BorrowedRecordStatus;
        created_at: Date;
        partner_id: string;
        partner_name: string;
        purpose: BorrowedPurpose;
        contact: string | null;
        give_back_by: string;
        their_reference: string | null;
        condition_on_arrival: string | null;
        note: string | null;
      }>(sql`
        select b.id, b.number, b.status, b.created_at, b.partner_id,
          p.name as partner_name, b.purpose, b.contact,
          b.give_back_by::text as give_back_by, b.their_reference,
          b.condition_on_arrival, b.note
        from borrowed_records b
        join partners p
          on p.id = b.partner_id and p.organization_id = b.organization_id
        where b.organization_id = ${org}
          and b.id = ${borrowedRecordId}::uuid
      `);
      const [record] = records;
      if (!record) throw new NotFoundException(NO_SUCH_BORROWED());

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
        'borrowed_record',
      );

      // Each line's figures as the record's page reads them, an undone
      // part counting for none; in the page's order.
      const { rows } = await tx.execute<{
        id: string;
        sku: string | null;
        description: string | null;
        unit_of_measure: string | null;
        lot_or_serial: string | null;
        location_id: string;
        quantity: string;
        given_back: string;
        still_here: string;
      }>(sql`
        select l.id, l.sku, l.description, v.unit_of_measure,
          l.lot_or_serial, l.location_id,
          l.quantity::text as quantity,
          coalesce(s.given_back, 0)::numeric(18, 4)::text as given_back,
          (l.quantity - coalesce(s.given_back, 0) - coalesce(s.lost, 0))
            ::numeric(18, 4)::text as still_here
        from borrowed_record_lines l
        left join product_variants v
          on v.id = l.variant_id
          and v.organization_id = ${org}
        left join (
          select sl.borrowed_record_line_id as line_id,
            sum(sl.quantity) filter (where st.outcome = 'given_back')
              as given_back,
            sum(sl.quantity) filter (where st.outcome = 'lost_or_damaged')
              as lost
          from borrowed_record_settlement_lines sl
          join borrowed_record_settlements st
            on st.id = sl.settlement_id
            and st.organization_id = ${org}
          where sl.organization_id = ${org}
            and st.borrowed_record_id = ${record.id}::uuid
            and st.undone_at is null
          group by sl.borrowed_record_line_id
        ) s on s.line_id = l.id
        where l.organization_id = ${org}
          and l.borrowed_record_id = ${record.id}::uuid
        order by l.id
      `);

      return {
        number: record.number,
        status: record.status,
        createdAt: new Date(record.created_at),
        // Each figure numeric(18, 4) as text, so equal only when the same.
        settledInPart: rows.some((row) => row.still_here !== row.quantity),
        purpose: record.purpose,
        giveBackBy: record.give_back_by,
        theirReference: record.their_reference,
        contact: record.contact,
        conditionOnArrival: record.condition_on_arrival,
        note: record.note,
        language: languages.language,
        secondLanguage: languages.secondLanguage,
        seller: await sellerOf(tx, organizationId),
        keptAt: await siteOf(
          tx,
          organizationId,
          await keptAt(
            tx,
            organizationId,
            rows.map((row) => row.location_id),
          ),
        ),
        ownerName: record.partner_name,
        ownerAddress: await partnerAddress(
          tx,
          organizationId,
          record.partner_id,
          false,
        ),
        lines: rows.map((row) => ({
          sku: row.sku,
          description:
            names.get(row.id)?.description ?? row.description ?? row.sku ?? '',
          secondDescription: names.get(row.id)?.secondDescription ?? null,
          unitOfMeasure: row.unit_of_measure,
          lotOrSerial: row.lot_or_serial,
          quantity: row.quantity,
          givenBack: row.given_back,
          stillHere: row.still_here,
        })),
      };
    });
  }
}

/**
 * The site the goods are kept at: the one site of our own at or above
 * every line's place, where they share one; else the organization's one
 * site. Null where neither says, for the registered address.
 */
async function keptAt(
  tx: Tx,
  organizationId: string,
  locationIds: string[],
): Promise<string | null> {
  const sites = new Set<string | null>();
  for (const locationId of new Set(locationIds)) {
    sites.add((await siteAbove(tx, organizationId, locationId))?.id ?? null);
  }
  const [site] = sites;
  return sites.size === 1 && site ? site : onlySite(tx, organizationId);
}
