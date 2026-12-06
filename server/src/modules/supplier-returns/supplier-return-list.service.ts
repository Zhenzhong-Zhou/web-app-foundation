import { Injectable } from '@nestjs/common';
import { and, eq, type SQL, sql } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import {
  codeMatches,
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
import {
  addDays,
  dayIn,
  daysBetween,
  startOfDayIn,
  todayIn,
} from '../../common/today';
import { timeZoneOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import {
  products,
  productVariants,
  type SupplierReturnStatus,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { partnerMatches } from '../partners/partner-search';
import { itemMatches } from '../products/item-search';
import { itemName, namesIn } from '../stock/item-name';
import { lotMatches } from '../stock/lot-search';
import { creditExpectedSql, storedLines } from './credit-expected';
import type {
  ListSupplierReturnsDto,
  SupplierReturnFiltersDto,
} from './dto/list-supplier-returns.dto';
import type {
  SupplierReturnCounts,
  SupplierReturnMoney,
  SupplierReturnPage,
} from './dto/supplier-return-response.dto';

/** A page's row as the second statement reads it. */
type ListRow = {
  id: string;
  number: string;
  status: SupplierReturnStatus;
  partner_id: string;
  partner_name: string;
  order_id: string | null;
  order_number: string | null;
  supplier_return_number: string | null;
  created_at: Date;
  shipped_at: Date | null;
  sku: string | null;
  product_name: string | null;
  variant_name: string | null;
  quantity: string | null;
  unit_of_measure: string | null;
  line_count: number;
  credit: SupplierReturnMoney[] | null;
  received: SupplierReturnMoney[] | null;
};

/** A page holds this many unless asked. */
const PAGE_SIZE = 50;

/**
 * The list's one order, the longest wait first (ADR-098, R8): waiting for
 * the supplier, the earliest shipped back first; then to ship back, the
 * earliest raised first; then closed and cancelled, the latest first; the
 * id breaking ties. Each part never null, so the cursor compares part by
 * part (sorted-page.ts).
 */
const KEYS: KeyPart[] = [
  {
    value: sql`(case sr.status when 'sent' then 0 when 'open' then 1
      when 'closed' then 2 else 3 end)`,
    type: 'int',
    order: 'asc',
  },
  {
    value: sql`(case sr.status
      when 'sent' then extract(epoch from sr.shipped_at)
      when 'open' then extract(epoch from sr.created_at)
      else -extract(epoch from coalesce(sr.closed_at, sr.cancelled_at))
    end)`,
    type: 'numeric',
    order: 'asc',
  },
  { value: sql`sr.id`, type: 'uuid', order: 'asc' },
];

/** The cursor's name for this order, so one made elsewhere is refused. */
const ORDER = 'supplier-returns wait';

/**
 * Returns, To suppliers (ADR-098, R8): every supplier return the filters
 * keep, a page at a time, with the quick filters' counts beside the first.
 */
@Injectable()
export class SupplierReturnListService {
  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * One page, by the cursor its keys make. Two statements, three with the
   * first page's counts: the page's ids by their keys, then their columns,
   * the first item, the line count and the credit expected worked out for
   * those alone, the credit by the read's own piece (credit-expected.ts).
   */
  list(
    query: ListSupplierReturnsDto,
    seesPrices: boolean,
    locale: Locale | null,
  ): Promise<SupplierReturnPage> {
    const limit = query.limit ?? PAGE_SIZE;

    return this.tenantDb.transaction(async (tx, organizationId) => {
      // Refused before anything is read: a cursor of another list.
      const after = query.cursor
        ? afterKeys(KEYS, readKeys(query.cursor, ORDER, KEYS))
        : undefined;
      const timeZone = await timeZoneOf(tx, organizationId);
      const org = sql`${organizationId}::uuid`;
      const kept = keptBy(query, organizationId, timeZone);
      const filters = [
        ...kept,
        query.status ? sql`sr.status = ${query.status}` : undefined,
        after,
      ].filter((filter): filter is SQL => filter !== undefined);

      const { rows: keyed } = await tx.execute<{
        id: string;
        keys: string[];
      }>(sql`
        select sr.id,
          array[${sql.join(
            KEYS.map((part) => sql`(${part.value})::text`),
            sql`, `,
          )}] as keys
        from supplier_returns sr
        where ${sql.join(filters, sql` and `)}
        order by ${sql.join(orderOf(KEYS), sql`, `)}
        limit ${limit + 1}
      `);

      const page = keyed.slice(0, limit);
      const last = page.at(-1);
      const nextCursor =
        keyed.length > limit && last ? cursorOf(ORDER, last.keys) : null;

      const today = todayIn(timeZone);
      const names = namesIn(locale, organizationId);
      const ids = page.map((row) => sql`${row.id}::uuid`);
      const rows: ListRow[] = ids.length
        ? (
            await tx.execute<ListRow>(sql`
            select sr.id, sr.number, sr.status, sr.partner_id,
              p.name as partner_name, sr.order_id, o.number as order_number,
              sr.supplier_return_number, sr.created_at, sr.shipped_at,
              first.sku, first.product_name, first.variant_name,
              first.quantity, first.unit_of_measure,
              lc.line_count,
              ${
                seesPrices
                  ? sql`(
                      select coalesce(json_agg(json_build_object(
                        'currency', e.currency, 'amount', e.amount::text
                      ) order by e.currency), '[]'::json)
                      from (${creditExpectedSql(storedLines(org, sql`sr.id`))}) e
                    )`
                  : sql`null::json`
              } as credit,
              ${
                seesPrices
                  ? sql`case when sr.status = 'closed' then (
                      select coalesce(json_agg(json_build_object(
                        'currency', c.currency, 'amount', c.amount::text
                      ) order by c.currency), '[]'::json)
                      from supplier_return_credits c
                      where c.organization_id = ${org}
                        and c.supplier_return_id = sr.id
                    ) end`
                  : sql`null::json`
              } as received
            from supplier_returns sr
            join partners p
              on p.id = sr.partner_id and p.organization_id = ${org}
            left join orders o
              on o.id = sr.order_id and o.organization_id = ${org}
            left join lateral (
              select srl.sku, ${names.productName} as product_name,
                ${names.variantName} as variant_name,
                srl.quantity::text as quantity,
                product_variants.unit_of_measure
              from supplier_return_lines srl
              join product_variants
                on product_variants.id = srl.variant_id
                and product_variants.organization_id = ${org}
              join products
                on products.id = product_variants.product_id
                and products.organization_id = ${org}
              where srl.organization_id = ${org}
                and srl.supplier_return_id = sr.id
              order by srl.id
              limit 1
            ) first on true
            cross join lateral (
              select count(*)::int as line_count
              from supplier_return_lines srl
              where srl.organization_id = ${org}
                and srl.supplier_return_id = sr.id
            ) lc
            where sr.organization_id = ${org}
              and sr.id in (${sql.join(ids, sql`, `)})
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
            orderId: row.order_id,
            orderNumber: row.order_number,
            supplierReturnNumber: row.supplier_return_number,
            raisedOn: dayIn(timeZone, row.created_at),
            createdAt: new Date(row.created_at),
            shippedAt: row.shipped_at && new Date(row.shipped_at),
            daysWaiting: daysWaitingOf(
              row.status,
              row.shipped_at,
              timeZone,
              today,
            ),
            goods:
              row.sku === null
                ? null
                : {
                    sku: row.sku,
                    description: itemName(row.product_name!, row.variant_name),
                    quantity: row.quantity!,
                    unitOfMeasure: row.unit_of_measure!,
                  },
            lineCount: row.line_count,
            ...(seesPrices
              ? {
                  creditExpected: row.credit ?? [],
                  creditReceived: row.received,
                }
              : {}),
          };
        }),
        nextCursor,
        counts: query.cursor ? null : await countsOf(tx, kept),
      };
    });
  }
}

/**
 * While a return waits for its supplier, the days since it was shipped
 * back, in the organization's days (ADR-072), by the server's one reading
 * of a day (today.ts), never Postgres's: the list and the return's page
 * both say it. Null in any other status.
 */
export function daysWaitingOf(
  status: SupplierReturnStatus,
  shippedAt: Date | string | null,
  timeZone: string,
  today: string,
): number | null {
  if (status !== 'sent' || shippedAt === null) return null;
  return daysBetween(dayIn(timeZone, shippedAt), today);
}

/** Each quick filter's count, with the other filters but the status. */
async function countsOf(
  tx: Transaction,
  kept: SQL[],
): Promise<SupplierReturnCounts> {
  const { rows } = await tx.execute<{
    [K in keyof SupplierReturnCounts]: number;
  }>(sql`
    select
      count(*) filter (where sr.status = 'open')::int as open,
      count(*) filter (where sr.status = 'sent')::int as sent,
      count(*) filter (where sr.status = 'closed')::int as closed,
      count(*) filter (where sr.status = 'cancelled')::int as cancelled,
      count(*)::int as "all"
    from supplier_returns sr
    where ${sql.join(kept, sql` and `)}
  `);
  return rows[0];
}

/**
 * The filters a list keeps besides its status, so its counts follow them:
 * the organization, the supplier, the purchase, the day raised in the
 * organization's days, and the search. A day is the moments from its
 * start to the next day's, in the organization's zone, worked out by
 * today.ts and never by `at time zone` (ADR-072).
 */
function keptBy(
  query: SupplierReturnFiltersDto,
  organizationId: string,
  timeZone: string,
): SQL[] {
  const org = sql`${organizationId}::uuid`;
  return [
    sql`sr.organization_id = ${org}`,
    query.partnerId ? sql`sr.partner_id = ${query.partnerId}::uuid` : undefined,
    query.orderId ? sql`sr.order_id = ${query.orderId}::uuid` : undefined,
    query.from
      ? sql`sr.created_at >= ${startOfDayIn(timeZone, query.from).toISOString()}::timestamptz`
      : undefined,
    query.to
      ? sql`sr.created_at < ${startOfDayIn(timeZone, addDays(query.to, 1)).toISOString()}::timestamptz`
      : undefined,
    query.search ? found(searchTerms(query.search), organizationId) : undefined,
  ].filter((filter): filter is SQL => filter !== undefined);
}

/**
 * A return the search finds (ADR-056): either number, its supplier
 * (partnerMatches), an item on it by its names and code (itemMatches), or
 * a lot on it by its codes (lotMatches), as every search matches each.
 * Each found first as an array, so the four arms are one bitmap OR on
 * the returns rather than a subquery tried on every row (partner-search).
 */
export function found(terms: SearchTerms, organizationId: string): SQL {
  const org = sql`${organizationId}::uuid`;
  return sql`(
    ${codeMatches(sql`sr.number`, terms)}
    or ${codeMatches(sql`sr.supplier_return_number`, terms)}
    or ${partnerMatches(sql`sr.partner_id`, terms, organizationId)}
    or sr.id = any(array(
      select srl.supplier_return_id from supplier_return_lines srl
      where srl.organization_id = ${org}
        and srl.variant_id = any(array(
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
    or sr.id = any(array(
      select srl.supplier_return_id
      from supplier_return_lots lo
      join supplier_return_lines srl
        on srl.id = lo.supplier_return_line_id
        and srl.organization_id = ${org}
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
