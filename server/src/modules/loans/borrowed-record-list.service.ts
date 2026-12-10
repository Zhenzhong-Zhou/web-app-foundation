import { Injectable } from '@nestjs/common';
import { and, eq, type SQL, sql } from 'drizzle-orm';

import {
  codeMatches,
  nameMatches,
  type SearchTerms,
  searchTerms,
} from '../../common/search';
import {
  afterKeys,
  cursorOf,
  type KeyPart,
  orderOf,
  readKeys,
} from '../../common/sorted-page';
import { addDays, dayIn, startOfDayIn, todayIn } from '../../common/today';
import { timeZoneOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import {
  type BorrowedPurpose,
  type BorrowedRecordStatus,
  products,
  productVariants,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { partnerMatches } from '../partners/partner-search';
import { itemMatches } from '../products/item-search';
import type {
  BorrowedRecordCounts,
  BorrowedRecordPage,
  BorrowedRecordQuantity,
} from './dto/borrowed-record-response.dto';
import type {
  BorrowedRecordFiltersDto,
  ListBorrowedRecordsDto,
} from './dto/list-borrowed-records.dto';
import { daysLateToGiveBack, dueSoonBorrowed, lateBorrowed } from './due-back';

/** A page's row as the second statement reads it. */
type ListRow = {
  id: string;
  number: string;
  status: BorrowedRecordStatus;
  partner_id: string;
  partner_name: string;
  purpose: BorrowedPurpose;
  give_back_by: string;
  created_at: Date;
  day_moves: number;
  line_count: number;
  quantities: BorrowedRecordQuantity[];
};

/** A page holds this many unless asked. */
const PAGE_SIZE = 50;

/**
 * The tab's one order, the longest late first (ADR-099, R7, as R6):
 * borrowed, by the day to give back, so the longest late lead and the
 * soonest due follow; then closed and cancelled, the latest recorded
 * first; the id breaking ties. Each part never null, so the cursor compares part by
 * part (sorted-page.ts).
 */
const KEYS: KeyPart[] = [
  {
    value: sql`(case b.status when 'borrowed' then 0 else 1 end)`,
    type: 'int',
    order: 'asc',
  },
  {
    value: sql`(case when b.status = 'borrowed'
      then (b.give_back_by - date '2000-01-01')::numeric
      else -extract(epoch from b.created_at)
    end)`,
    type: 'numeric',
    order: 'asc',
  },
  { value: sql`b.id`, type: 'uuid', order: 'asc' },
];

/** The cursor's name for this order, so one made elsewhere is refused. */
const ORDER = 'borrowed-records late';

/**
 * Lent and borrowed, Borrowed (ADR-099, R7, R8): every borrowed record the
 * filters keep, a page at a time, with the quick filters' counts beside
 * the first, as the Lent tab's list reads them.
 */
@Injectable()
export class BorrowedRecordListService {
  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * One page, by the cursor its keys make. Two statements, three with the
   * first page's counts: the page's ids by their keys, then their columns
   * and the quantities by unit with what is still here, worked out for
   * those alone.
   */
  list(query: ListBorrowedRecordsDto): Promise<BorrowedRecordPage> {
    const limit = query.limit ?? PAGE_SIZE;

    return this.tenantDb.transaction(async (tx, organizationId) => {
      // Refused before anything is read: a cursor of another list.
      const after = query.cursor
        ? afterKeys(KEYS, readKeys(query.cursor, ORDER, KEYS))
        : undefined;
      const timeZone = await timeZoneOf(tx, organizationId);
      const today = todayIn(timeZone);
      const org = sql`${organizationId}::uuid`;
      const kept = keptBy(query, organizationId, timeZone);
      const filters = [
        ...kept,
        query.status ? sql`b.status = ${query.status}` : undefined,
        query.due === 'late' ? lateBorrowed(today) : undefined,
        query.due === 'soon' ? dueSoonBorrowed(today) : undefined,
        after,
      ].filter((filter): filter is SQL => filter !== undefined);

      const { rows: keyed } = await tx.execute<{
        id: string;
        keys: string[];
      }>(sql`
        select b.id,
          array[${sql.join(
            KEYS.map((part) => sql`(${part.value})::text`),
            sql`, `,
          )}] as keys
        from borrowed_records b
        where ${sql.join(filters, sql` and `)}
        order by ${sql.join(orderOf(KEYS), sql`, `)}
        limit ${limit + 1}
      `);

      const page = keyed.slice(0, limit);
      const last = page.at(-1);
      const nextCursor =
        keyed.length > limit && last ? cursorOf(ORDER, last.keys) : null;

      const ids = page.map((row) => sql`${row.id}::uuid`);
      const rows: ListRow[] = ids.length
        ? (
            await tx.execute<ListRow>(sql`
            select b.id, b.number, b.status, b.partner_id,
              p.name as partner_name, b.purpose,
              b.give_back_by::text as give_back_by, b.created_at,
              (
                select count(*)::int from borrowed_record_day_moves dm
                where dm.organization_id = ${org}
                  and dm.borrowed_record_id = b.id
              ) as day_moves,
              (
                select count(*)::int from borrowed_record_lines l
                where l.organization_id = ${org}
                  and l.borrowed_record_id = b.id
              ) as line_count,
              (
                select coalesce(json_agg(json_build_object(
                  'unitOfMeasure', u.unit_of_measure,
                  'quantity', u.quantity::numeric(18, 4)::text,
                  'stillHere', u.still::numeric(18, 4)::text
                ) order by u.quantity desc, u.unit_of_measure nulls last),
                '[]'::json)
                from (
                  select pv.unit_of_measure, sum(l.quantity) as quantity,
                    sum(l.quantity - coalesce((
                      select sum(sl.quantity)
                      from borrowed_record_settlement_lines sl
                      join borrowed_record_settlements st
                        on st.id = sl.settlement_id
                        and st.organization_id = ${org}
                      where sl.organization_id = ${org}
                        and sl.borrowed_record_line_id = l.id
                        and st.undone_at is null
                    ), 0)) as still
                  from borrowed_record_lines l
                  left join product_variants pv
                    on pv.id = l.variant_id
                    and pv.organization_id = ${org}
                  where l.organization_id = ${org}
                    and l.borrowed_record_id = b.id
                  group by pv.unit_of_measure
                ) u
              ) as quantities
            from borrowed_records b
            join partners p
              on p.id = b.partner_id and p.organization_id = ${org}
            where b.organization_id = ${org}
              and b.id in (${sql.join(ids, sql`, `)})
          `)
          ).rows
        : [];

      const byId = new Map(rows.map((row) => [row.id, row]));
      return {
        entries: page.map(({ id }) => {
          const row = byId.get(id)!;
          return {
            id: row.id,
            number: row.number,
            status: row.status,
            partnerId: row.partner_id,
            partnerName: row.partner_name,
            purpose: row.purpose,
            giveBackBy: row.give_back_by,
            daysLate: daysLateToGiveBack(row.status, row.give_back_by, today),
            dayMoves: row.day_moves,
            quantities: row.quantities,
            lineCount: row.line_count,
            recordedOn: dayIn(timeZone, row.created_at),
            createdAt: new Date(row.created_at),
          };
        }),
        nextCursor,
        counts: query.cursor ? null : await countsOf(tx, kept, today),
      };
    });
  }
}

/**
 * Each quick filter's count, with the other filters but the status and
 * the day's: Late and Due to give back within 7 days by the tab's own
 * conditions.
 */
async function countsOf(
  tx: Transaction,
  kept: SQL[],
  today: string,
): Promise<BorrowedRecordCounts> {
  const { rows } = await tx.execute<{
    [K in keyof BorrowedRecordCounts]: number;
  }>(sql`
    select
      count(*) filter (where ${lateBorrowed(today)})::int as late,
      count(*) filter (where ${dueSoonBorrowed(today)})::int as soon,
      count(*) filter (where b.status = 'borrowed')::int as borrowed,
      count(*) filter (where b.status = 'closed')::int as closed,
      count(*) filter (where b.status = 'cancelled')::int as cancelled,
      count(*)::int as "all"
    from borrowed_records b
    where ${sql.join(kept, sql` and `)}
  `);
  return rows[0];
}

/**
 * The filters a list keeps besides its status and its day's quick
 * filters, so its counts follow them: the organization, why, the partner
 * borrowed from (S22a), the day recorded in the organization's days, and
 * the search. A day is the moments from its start to the next day's, in
 * the organization's zone, worked out by today.ts and never by
 * `at time zone` (ADR-072).
 */
function keptBy(
  query: BorrowedRecordFiltersDto,
  organizationId: string,
  timeZone: string,
): SQL[] {
  const org = sql`${organizationId}::uuid`;
  return [
    sql`b.organization_id = ${org}`,
    query.purpose ? sql`b.purpose = ${query.purpose}` : undefined,
    query.partnerId ? sql`b.partner_id = ${query.partnerId}::uuid` : undefined,
    query.from
      ? sql`b.created_at >= ${startOfDayIn(timeZone, query.from).toISOString()}::timestamptz`
      : undefined,
    query.to
      ? sql`b.created_at < ${startOfDayIn(timeZone, addDays(query.to, 1)).toISOString()}::timestamptz`
      : undefined,
    query.search ? found(searchTerms(query.search), organizationId) : undefined,
  ].filter((filter): filter is SQL => filter !== undefined);
}

/**
 * A record the search finds (ADR-056): its number or the owner's, its
 * owner (partnerMatches), an item on it by its names and code
 * (itemMatches), a line's words (nameMatches) or its lot or serial
 * (codeMatches), as every search matches each. Each found first as an
 * array, so the arms are one bitmap OR on the records rather than a
 * subquery tried on every row (partner-search).
 */
function found(terms: SearchTerms, organizationId: string): SQL {
  const org = sql`${organizationId}::uuid`;
  return sql`(
    ${codeMatches(sql`b.number`, terms)}
    or ${codeMatches(sql`b.their_reference`, terms)}
    or ${partnerMatches(sql`b.partner_id`, terms, organizationId)}
    or b.id = any(array(
      select l.borrowed_record_id from borrowed_record_lines l
      where l.organization_id = ${org}
        and (
          ${nameMatches(sql`l.description`, terms)}
          or ${codeMatches(sql`l.lot_or_serial`, terms)}
          or l.variant_id = any(array(
            select ${productVariants.id} from ${productVariants}
            join ${products} on ${and(
              eq(products.id, productVariants.productId),
              eq(products.organizationId, organizationId),
            )}
            where ${and(
              eq(productVariants.organizationId, organizationId),
              itemMatches(terms, organizationId),
            )}
          ))
        )
    ))
  )`;
}
