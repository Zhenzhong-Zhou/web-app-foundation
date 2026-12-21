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
  type LentPurpose,
  type LentRecordKind,
  type LentRecordStatus,
  products,
  productVariants,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { partnerMatches } from '../partners/partner-search';
import { itemMatches } from '../products/item-search';
import { lotMatches } from '../stock/lot-search';
import type {
  LentRecordCounts,
  LentRecordPage,
  LentRecordQuantity,
  LentRecordTabCounts,
} from './dto/lent-record-response.dto';
import type {
  LentRecordFiltersDto,
  LentRecordSort,
  ListLentRecordsDto,
} from './dto/list-lent-records.dto';
import { daysLateOf, dueSoon, lateLent } from './due-back';
import { LOANS_ONLY, ofKind } from './loans-only';
import { recordLots } from './record-lots';
import { valueLent } from './value-lent';

/** A page's row as the second statement reads it. */
type ListRow = {
  id: string;
  number: string;
  kind: LentRecordKind;
  status: LentRecordStatus;
  partner_id: string | null;
  partner_name: string | null;
  who_and_where: string | null;
  purpose: LentPurpose | null;
  expected_back: string;
  created_at: Date;
  handed_over_at: Date | null;
  day_moves: number;
  line_count: number;
  any_back: boolean;
  quantities: LentRecordQuantity[];
};

/** A page holds this many unless asked. */
const PAGE_SIZE = 50;

/**
 * The list's one order, the longest late first (ADR-099, R6): lent, by
 * the day expected back, so the longest late lead and the soonest due
 * follow; then to hand over, by the day expected back; then closed and
 * cancelled, the latest raised first; the id breaking ties. Each part
 * never null, so the cursor compares part by part (sorted-page.ts).
 */
const KEYS: KeyPart[] = [
  {
    value: sql`(case r.status when 'lent' then 0 when 'to_hand_over' then 1
      else 2 end)`,
    type: 'int',
    order: 'asc',
  },
  {
    value: sql`(case when r.status in ('lent', 'to_hand_over')
      then (r.expected_back - date '2000-01-01')::numeric
      else -extract(epoch from r.created_at)
    end)`,
    type: 'numeric',
    order: 'asc',
  },
  { value: sql`r.id`, type: 'uuid', order: 'asc' },
];

/**
 * By the day sent (ADR-099, amended, CE12): handed over first, by the
 * moment it was, the longest at the holder first or the latest, as asked;
 * those not yet handed over after, by the moment raised the other way
 * round; the id breaking ties.
 */
function sentOnKeys(order: 'asc' | 'desc'): KeyPart[] {
  return [
    {
      value: sql`(r.handed_over_at is null)::int`,
      type: 'int',
      order: 'asc',
    },
    {
      value: sql`coalesce(extract(epoch from r.handed_over_at),
        -extract(epoch from r.created_at))::numeric`,
      type: 'numeric',
      order,
    },
    { value: sql`r.id`, type: 'uuid', order: 'asc' },
  ];
}

/** Each sort's keys, and its cursor's name, so one made elsewhere is refused. */
function sortedBy(sort: LentRecordSort | undefined): {
  keys: KeyPart[];
  order: string;
} {
  if (sort === 'sentOn') {
    return { keys: sentOnKeys('asc'), order: 'lent-records sentOn' };
  }
  if (sort === '-sentOn') {
    return { keys: sentOnKeys('desc'), order: 'lent-records -sentOn' };
  }
  return { keys: KEYS, order: 'lent-records late' };
}

/**
 * Lent and borrowed, Lent and On consignment (ADR-099, R6, R8; amended,
 * R9): every lent record of the tab's kind the filters keep, a page at a
 * time, with the quick filters' counts beside the first.
 */
@Injectable()
export class LentRecordListService {
  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * One page of the kind asked for, loans unless asked (CS2a), by the
   * cursor its keys make. Two statements, three with the first page's
   * counts: the page's ids by their keys, then their columns, the
   * quantities by unit, handed over, sold, back and still with them by
   * the record's one figure (recordLots), and how often the day moved,
   * worked out for those alone. For a reader who may see costs, the first
   * page's value lent too, of every record the filters keep (R14, E9).
   */
  list(
    query: ListLentRecordsDto,
    /** costs.view: the value lent is a cost (ADR-048). */
    seesCosts = false,
  ): Promise<LentRecordPage> {
    const limit = query.limit ?? PAGE_SIZE;
    const { keys, order } = sortedBy(query.sort);

    return this.tenantDb.transaction(async (tx, organizationId) => {
      // Refused before anything is read: a cursor of another list.
      const after = query.cursor
        ? afterKeys(keys, readKeys(query.cursor, order, keys))
        : undefined;
      const timeZone = await timeZoneOf(tx, organizationId);
      const today = todayIn(timeZone);
      const org = sql`${organizationId}::uuid`;
      const kept = keptBy(query, organizationId, timeZone);
      const shown = [
        ...kept,
        query.status ? sql`r.status = ${query.status}` : undefined,
        query.due === 'late' ? lateLent(today) : undefined,
        query.due === 'soon' ? dueSoon(today) : undefined,
      ].filter((filter): filter is SQL => filter !== undefined);
      const filters = after ? [...shown, after] : shown;

      const { rows: keyed } = await tx.execute<{
        id: string;
        keys: string[];
      }>(sql`
        select r.id,
          array[${sql.join(
            keys.map((part) => sql`(${part.value})::text`),
            sql`, `,
          )}] as keys
        from lent_records r
        where ${sql.join(filters, sql` and `)}
        order by ${sql.join(orderOf(keys), sql`, `)}
        limit ${limit + 1}
      `);

      const page = keyed.slice(0, limit);
      const last = page.at(-1);
      const nextCursor =
        keyed.length > limit && last ? cursorOf(order, last.keys) : null;

      const ids = page.map((row) => sql`${row.id}::uuid`);
      // The page's records, a select of their ids: recordLots reads their
      // lines alone, once for the page, where it read once for each line
      // and again for each row (ADR-099, amended, R2; #920).
      const onPage = sql`select unnest(${sql.param(
        page.map((row) => row.id),
      )}::uuid[])`;
      const rows: ListRow[] = ids.length
        ? (
            await tx.execute<ListRow>(sql`
            with line_figures as materialized (
              select x.lent_record_id, x.line_id, sum(x.lent) as lent,
                sum(x.sold) as sold, sum(x.back) as back,
                sum(x.still) as still
              from (${recordLots(organizationId, undefined, undefined, onPage)}) x
              group by x.lent_record_id, x.line_id
            ),
            by_unit as (
              select l.lent_record_id, pv.unit_of_measure,
                sum(l.quantity) as quantity,
                sum(coalesce(f.lent, 0)) as lent,
                sum(coalesce(f.sold, 0)) as sold,
                sum(coalesce(f.back, 0)) as back,
                sum(coalesce(f.still, 0)) as still,
                bool_or(f.back > 0) as any_back
              from lent_record_lines l
              join product_variants pv
                on pv.id = l.variant_id
                and pv.organization_id = ${org}
              left join line_figures f
                on f.lent_record_id = l.lent_record_id
                and f.line_id = l.id
              where l.organization_id = ${org}
                and l.lent_record_id in (${onPage})
              group by l.lent_record_id, pv.unit_of_measure
            ),
            by_record as (
              select u.lent_record_id, bool_or(u.any_back) as any_back,
                json_agg(json_build_object(
                  'unitOfMeasure', u.unit_of_measure,
                  'quantity', u.quantity::numeric(18, 4)::text,
                  'handedOver', u.lent::numeric(18, 4)::text,
                  'sold', u.sold::numeric(18, 4)::text,
                  'back', u.back::numeric(18, 4)::text,
                  'stillWithThem', u.still::numeric(18, 4)::text
                ) order by u.quantity desc, u.unit_of_measure) as quantities
              from by_unit u
              group by u.lent_record_id
            )
            select r.id, r.number, r.kind, r.status, r.partner_id,
              p.name as partner_name, r.who_and_where, r.purpose,
              r.expected_back::text as expected_back, r.created_at,
              r.handed_over_at,
              (
                select count(*)::int from lent_record_day_moves dm
                where dm.organization_id = ${org}
                  and dm.lent_record_id = r.id
                  -- Moved by hand: a move at a report is the store's
                  -- next report, not the day slipping (CS8a).
                  and dm.sale_id is null
              ) as day_moves,
              (
                select count(*)::int from lent_record_lines l
                where l.organization_id = ${org}
                  and l.lent_record_id = r.id
              ) as line_count,
              coalesce(q.any_back, false) as any_back,
              coalesce(q.quantities, '[]'::json) as quantities
            from lent_records r
            left join partners p
              on p.id = r.partner_id and p.organization_id = ${org}
            left join by_record q on q.lent_record_id = r.id
            where r.organization_id = ${org}
              and r.id in (${sql.join(ids, sql`, `)})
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
            kind: row.kind,
            status: row.status,
            partlyBack: row.status === 'lent' && row.any_back,
            partnerId: row.partner_id,
            partnerName: row.partner_name,
            whoAndWhere: row.who_and_where,
            purpose: row.purpose,
            expectedBack: row.expected_back,
            sentOn: row.handed_over_at && dayIn(timeZone, row.handed_over_at),
            daysLate: daysLateOf(row.status, row.expected_back, today),
            dayMoves: row.day_moves,
            quantities: row.quantities,
            lineCount: row.line_count,
            raisedOn: dayIn(timeZone, row.created_at),
            createdAt: new Date(row.created_at),
          };
        }),
        nextCursor,
        counts: query.cursor ? null : await countsOf(tx, kept, today),
        ...(seesCosts && query.withoutValue !== 'true'
          ? {
              valueLent: query.cursor
                ? null
                : await valueLent(
                    tx,
                    organizationId,
                    sql`select r.id from lent_records r
                      where ${sql.join(shown, sql` and `)}`,
                  ),
            }
          : {}),
      };
    });
  }

  /**
   * Each tab of Lent and borrowed with how many open records it holds,
   * in one statement (ADR-099, amended, R9; #873's 17): Lent's loans and
   * On consignment's records to hand over or out, by the tab's own
   * condition (ofKind), and Borrowed's still here. Closed and cancelled
   * ones are their history, found under their quick filters.
   */
  tabCounts(): Promise<LentRecordTabCounts> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const org = sql`${organizationId}::uuid`;
      const open = sql`r.status in ('to_hand_over', 'lent')`;
      const { rows } = await tx.execute<{
        [K in keyof LentRecordTabCounts]: number;
      }>(sql`
        select
          (select count(*)::int from lent_records r
            where r.organization_id = ${org} and ${LOANS_ONLY}
              and ${open}) as lent,
          (select count(*)::int from lent_records r
            where r.organization_id = ${org} and ${ofKind('consignment')}
              and ${open}) as consignment,
          (select count(*)::int from borrowed_records b
            where b.organization_id = ${org}
              and b.status = 'borrowed') as borrowed
      `);
      return rows[0];
    });
  }
}

/**
 * Each quick filter's count, with the other filters but the status and
 * the day's: Late and Due back within 7 days by the list's own conditions.
 */
async function countsOf(
  tx: Transaction,
  kept: SQL[],
  today: string,
): Promise<LentRecordCounts> {
  const { rows } = await tx.execute<{
    [K in keyof LentRecordCounts]: number;
  }>(sql`
    select
      count(*) filter (where ${lateLent(today)})::int as late,
      count(*) filter (where ${dueSoon(today)})::int as soon,
      count(*) filter (where r.status = 'to_hand_over')::int as "toHandOver",
      count(*) filter (where r.status = 'lent')::int as lent,
      count(*) filter (where r.status = 'closed')::int as closed,
      count(*) filter (where r.status = 'cancelled')::int as cancelled,
      count(*)::int as "all"
    from lent_records r
    where ${sql.join(kept, sql` and `)}
  `);
  return rows[0];
}

/**
 * The filters a list keeps besides its status and its day's quick
 * filters, so its counts follow them: the organization, the kind asked
 * for, loans unless asked (ADR-099, amended, CS2a, R9), why, the partner
 * who holds the goods (S22a), the day raised in the organization's days,
 * and the search. A day is the moments from its start to the next day's,
 * in the organization's zone, worked out by today.ts and never by
 * `at time zone` (ADR-072).
 */
function keptBy(
  query: LentRecordFiltersDto,
  organizationId: string,
  timeZone: string,
): SQL[] {
  const org = sql`${organizationId}::uuid`;
  return [
    sql`r.organization_id = ${org}`,
    ofKind(query.kind),
    query.purpose ? sql`r.purpose = ${query.purpose}` : undefined,
    query.partnerId ? sql`r.partner_id = ${query.partnerId}::uuid` : undefined,
    query.from
      ? sql`r.created_at >= ${startOfDayIn(timeZone, query.from).toISOString()}::timestamptz`
      : undefined,
    query.to
      ? sql`r.created_at < ${startOfDayIn(timeZone, addDays(query.to, 1)).toISOString()}::timestamptz`
      : undefined,
    query.search ? found(searchTerms(query.search), organizationId) : undefined,
  ].filter((filter): filter is SQL => filter !== undefined);
}

/**
 * A record the search finds (ADR-056): its number or the holder's
 * reference for it (codeMatches), as the lookup finds it and Borrowed's
 * list does (#873's 16), its holder, a partner
 * (partnerMatches) or our own people's words (nameMatches), an item on it
 * by its names and code (itemMatches), or a lot that left on it by its
 * codes (lotMatches), as every search matches each. Each found first as
 * an array, so the arms are one bitmap OR on the records rather than a
 * subquery tried on every row (partner-search).
 */
export function found(terms: SearchTerms, organizationId: string): SQL {
  const org = sql`${organizationId}::uuid`;
  return sql`(
    ${codeMatches(sql`r.number`, terms)}
    or ${codeMatches(sql`r.their_reference`, terms)}
    or ${partnerMatches(sql`r.partner_id`, terms, organizationId)}
    or ${nameMatches(sql`r.who_and_where`, terms)}
    or r.id = any(array(
      select l.lent_record_id from lent_record_lines l
      where l.organization_id = ${org}
        and l.variant_id = any(array(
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
    ))
    or r.id = any(array(
      select l.lent_record_id
      from lent_record_lots lo
      join lent_record_lines l
        on l.id = lo.lent_record_line_id
        and l.organization_id = ${org}
      where lo.organization_id = ${org}
        and lo.lot_id = any(array(
          select lots.id from lots
          where lots.organization_id = ${org}
            and ${lotMatches(
              {
                id: sql`lots.id`,
                code: sql`lots.code`,
                supplierLot: sql`lots.supplier_lot`,
              },
              terms,
              organizationId,
            )}
        ))
    ))
  )`;
}
