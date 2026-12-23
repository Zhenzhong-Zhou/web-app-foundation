import { Injectable } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';

import {
  afterKeys,
  cursorOf,
  type KeyPart,
  orderOf,
  readKeys,
} from '../../common/sorted-page';
import type { CountSheetStatus } from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { OPEN_SHEET } from './count-sheet-place';
import type {
  CountSheetCounts,
  CountSheetPage,
} from './dto/count-sheet-response.dto';
import type {
  CountSheetFilter,
  ListCountSheetsDto,
} from './dto/list-count-sheets.dto';
import { placesSeen } from './place-paths';

/** A page holds this many unless asked. */
const PAGE_SIZE = 50;

/** The list's one order (ADR-101, R11): open sheets first, then the newest. */
const KEYS: KeyPart[] = [
  { value: sql`(not (${OPEN_SHEET}))::int`, type: 'int', order: 'asc' },
  { value: sql`s.id`, type: 'uuid', order: 'desc' },
];

/** Its cursor's name, so one made for another list is refused. */
const ORDER = 'count-sheets';

/** The rows a filter keeps. */
function keptBy(status: CountSheetFilter): SQL {
  return status === 'open' ? OPEN_SHEET : sql`s.status = ${status}`;
}

/** Inventory, Count sheets (ADR-101, R11). */
@Injectable()
export class CountSheetListService {
  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * One page: its ids by their keys, then their columns and what their
   * lines count, for those alone, with each filter's count beside the
   * first page. How many lines differ is said only of a submitted sheet,
   * so the list never gives the book away.
   */
  list(
    query: ListCountSheetsDto,
    seesPlaces: boolean,
  ): Promise<CountSheetPage> {
    const limit = query.limit ?? PAGE_SIZE;

    return this.tenantDb.transaction(async (tx, organizationId) => {
      const org = sql`${organizationId}::uuid`;
      const filters = [
        sql`s.organization_id = ${org}`,
        ...(query.status ? [keptBy(query.status)] : []),
        ...(query.cursor
          ? [afterKeys(KEYS, readKeys(query.cursor, ORDER, KEYS))]
          : []),
      ];
      const { rows: keyed } = await tx.execute<{
        id: string;
        keys: string[];
      }>(sql`
        select s.id,
          array[${sql.join(
            KEYS.map((part) => sql`(${part.value})::text`),
            sql`, `,
          )}] as keys
        from count_sheets s
        where ${sql.join(filters, sql` and `)}
        order by ${sql.join(orderOf(KEYS), sql`, `)}
        limit ${limit + 1}
      `);
      const page = keyed.slice(0, limit);
      const last = page.at(-1);

      const { rows } = await tx.execute<{
        id: string;
        number: string;
        status: CountSheetStatus;
        location_id: string;
        line_count: number;
        counted_count: number;
        differences: number | null;
        created_at: Date;
        started_by_name: string;
        submitted_at: Date | null;
        submitted_by_name: string | null;
      }>(sql`
        select s.id, s.number, s.status, s.location_id,
          f.line_count, f.counted_count,
          case when s.status = 'submitted' then f.differences end
            as differences,
          s.created_at, su.name as started_by_name,
          s.submitted_at, bu.name as submitted_by_name
        from count_sheets s
        -- Each sheet counts its own lines, one seek of their unique key: the
        -- page's size is its bound, however large a share of the table the
        -- page holds.
        cross join lateral (
          select count(*)::int as line_count,
            count(l.counted_quantity)::int as counted_count,
            (count(*) filter (where l.counted_quantity <> l.book_quantity))::int
              as differences
          from count_sheet_lines l
          where l.organization_id = ${org}
            and l.count_sheet_id = s.id
        ) f
        join users su on su.id = s.created_by
        left join users bu on bu.id = s.submitted_by
        where s.organization_id = ${org}
          and s.id = any(${sql.param(page.map((row) => row.id))}::uuid[])
      `);
      const byId = new Map(rows.map((row) => [row.id, row]));
      const seen = await placesSeen(
        tx,
        organizationId,
        rows.map((row) => row.location_id),
        seesPlaces,
      );

      return {
        entries: page.map(({ id }) => {
          const row = byId.get(id)!;
          return {
            id: row.id,
            number: row.number,
            status: row.status,
            locationId: row.location_id,
            ...seen(row.location_id),
            lineCount: row.line_count,
            countedCount: row.counted_count,
            differences: row.differences,
            startedAt: new Date(row.created_at),
            startedByName: row.started_by_name,
            submittedAt: row.submitted_at && new Date(row.submitted_at),
            submittedByName: row.submitted_by_name,
          };
        }),
        nextCursor:
          keyed.length > limit && last ? cursorOf(ORDER, last.keys) : null,
        counts: query.cursor
          ? null
          : (
              await tx.execute<{ [K in keyof CountSheetCounts]: number }>(sql`
                select
                  (count(*) filter (where ${keptBy('open')}))::int as open,
                  (count(*) filter (where ${keptBy('submitted')}))::int
                    as submitted,
                  (count(*) filter (where ${keptBy('cancelled')}))::int
                    as cancelled,
                  count(*)::int as "all"
                from count_sheets s
                where s.organization_id = ${org}
              `)
            ).rows[0],
      };
    });
  }
}
