import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, type SQL, sql } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import { todayIn } from '../../common/today';
import { recordContext } from '../../core/audit/audit-context';
import { timeZoneOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import {
  countSheets,
  type CountSheetStatus,
  type CountSheetWhy,
  type LotExpiry,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { openSeries, takeNumber } from '../numbering/document-numbers';
import {
  assertCountable,
  linesToCount,
  placeAndInside,
} from './count-sheet-place';
import {
  joinLineStock,
  LINE_MOVED,
  pastTolerance,
  whyOf,
} from './count-sheet-stock';
import type {
  CountSheetDetail,
  CountSheetLine,
  CountSheetPreview,
  CountSheetResult,
  CountSheetTotals,
} from './dto/count-sheet-response.dto';
import { itemName, namesIn } from './item-name';
import { placesSeen } from './place-paths';

/** What the reader of a sheet may see, by what they hold. */
export interface SheetReader {
  userId: string;
  /** Null reads the items' base names, as every CSV does (ADR-056). */
  locale: Locale | null;
  /** locations.view: a place by its name, not its id alone (96a). */
  seesPlaces: boolean;
  /** stock.adjust: the book at review. */
  correctsCounts: boolean;
}

/**
 * Whether a read of a sheet carries its book (ADR-101, R3): never while
 * Counting, for anyone; at To review for whoever may correct counts; once
 * submitted for everyone. Not on a cancelled sheet, whose place may be on
 * its next sheet already, counted blind.
 */
export function showsBook(
  status: CountSheetStatus,
  correctsCounts: boolean,
): boolean {
  return status === 'submitted' || (status === 'to_review' && correctsCounts);
}

/**
 * Count sheets (ADR-101): a place's stock listed, counted blind, reviewed
 * and submitted once. Starting one moves nothing.
 */
@Injectable()
export class CountSheetsService {
  private readonly logger = new Logger(CountSheetsService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /** What Start would list there, or its refusal; nothing kept (S5a). */
  preview(locationId: string): Promise<CountSheetPreview> {
    return this.tenantDb.transaction(async (tx, organizationId) => ({
      lines: await linesToCount(tx, organizationId, locationId),
    }));
  }

  /**
   * A sheet started for a place, with its number: each stock row above
   * zero there, at the shelf or every shelf under it, listed with its book
   * and when it was read (R2).
   *
   * Two starts at once wait for one another on the organization's lock,
   * taken before the check for an open sheet: that check follows the tree
   * of places, which no index can hold to one, so the second finds the
   * first's sheet and is refused by its number (I3).
   */
  async start(locationId: string, actorId: string): Promise<{ id: string }> {
    const started = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        await tx.execute(
          sql`select pg_advisory_xact_lock(hashtextextended(${`count-sheet-start:${organizationId}`}, 0))`,
        );
        await linesToCount(tx, organizationId, locationId);

        await openSeries(tx, organizationId, 'count_sheet');
        const number = await takeNumber(
          tx,
          organizationId,
          'count_sheet',
          todayIn(await timeZoneOf(tx, organizationId)),
        );
        const [sheet] = await tx
          .insert(countSheets)
          .values({ organizationId, number, locationId, createdBy: actorId })
          .returning({ id: countSheets.id });

        // The statement's own time, not the transaction's: a movement may
        // commit between the two, and is in the book this reads.
        const org = sql`${organizationId}::uuid`;
        const { rowCount } = await tx.execute(sql`
          insert into count_sheet_lines (
            organization_id, count_sheet_id, location_id, variant_id, lot_id,
            unit_of_measure, book_quantity, book_read_at
          )
          select sl.organization_id, ${sheet.id}::uuid, sl.location_id,
            sl.variant_id, sl.lot_id, pv.unit_of_measure, sl.quantity,
            statement_timestamp()
          from stock_levels sl
          join product_variants pv
            on pv.id = sl.variant_id and pv.organization_id = ${org}
          where sl.organization_id = ${org}
            and sl.quantity > 0
            and sl.location_id in (
              select i.id
              from (${placeAndInside(organizationId, locationId)}) i
            )
        `);
        const lines = rowCount ?? 0;
        // Stock may have moved since the check: the lines listed are what
        // the sheet is held to, and a refusal here gives its number back.
        assertCountable(lines);
        return { id: sheet.id, number, lines };
      },
    );

    recordContext({ lines: started.lines });
    this.logger.log(`Count sheet ${started.number} started`);
    return { id: started.id };
  }

  /** A sheet and its lines, its book only for whom showsBook says. */
  findById(id: string, reader: SheetReader): Promise<CountSheetDetail> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const {
        rows: [row],
      } = await tx.execute<{
        id: string;
        number: string;
        status: CountSheetStatus;
        location_id: string;
        created_at: Date;
        started_by_name: string;
        finished_at: Date | null;
        finished_by_name: string | null;
        submitted_at: Date | null;
        submitted_by_name: string | null;
        cancelled_at: Date | null;
        cancelled_by_name: string | null;
        one_person: boolean;
        needs_another: boolean;
      }>(sql`
        select s.id, s.number, s.status, s.location_id, s.created_at,
          su.name as started_by_name,
          s.finished_at, fu.name as finished_by_name,
          s.submitted_at, bu.name as submitted_by_name,
          s.cancelled_at, cu.name as cancelled_by_name,
          s.submitted_by is not null and coalesce((
            select bool_and(csl.counted_by = s.submitted_by)
            from count_sheet_lines csl
            where csl.organization_id = s.organization_id
              and csl.count_sheet_id = s.id
              and csl.counted_quantity is not null
          ), false) as one_person,
          s.status = 'to_review'
            and ${counterMayNotSubmit(sql`s.id`, organizationId, reader.userId)}
            as needs_another
        from count_sheets s
        join users su on su.id = s.created_by
        left join users fu on fu.id = s.finished_by
        left join users bu on bu.id = s.submitted_by
        left join users cu on cu.id = s.cancelled_by
        where s.organization_id = ${organizationId}::uuid
          and s.id = ${id}::uuid
      `);
      if (!row) throw noSuchSheet();

      const lines = await linesOf(tx, organizationId, row, reader);
      const seen = await placesSeen(
        tx,
        organizationId,
        [row.location_id],
        reader.seesPlaces,
      );
      return {
        id: row.id,
        number: row.number,
        status: row.status,
        locationId: row.location_id,
        ...seen(row.location_id),
        lineCount: lines.length,
        countedCount: lines.filter((line) => line.countedQuantity !== null)
          .length,
        startedAt: new Date(row.created_at),
        startedByName: row.started_by_name,
        finishedAt: row.finished_at && new Date(row.finished_at),
        finishedByName: row.finished_by_name,
        submittedAt: row.submitted_at && new Date(row.submitted_at),
        submittedByName: row.submitted_by_name,
        countedAndSubmittedByOne: row.one_person,
        needsAnotherSubmitter: row.needs_another,
        cancelledAt: row.cancelled_at && new Date(row.cancelled_at),
        cancelledByName: row.cancelled_by_name,
        ...(showsBook(row.status, reader.correctsCounts)
          ? { totals: totalsOf(lines) }
          : {}),
        lines,
      };
    });
  }

  /**
   * A submitted sheet, for its file (R8), or a refusal: before Submit its
   * counts are not final, and its book may not be this reader's to see.
   */
  async submittedById(
    id: string,
    reader: SheetReader,
  ): Promise<CountSheetDetail> {
    const sheet = await this.findById(id, reader);
    if (sheet.status !== 'submitted') {
      throw new ConflictException(
        t(
          {
            id: 'countSheets.cannotExport',
            defaultMessage:
              '{status, select, cancelled {{number} is cancelled, so it has no file to download.} other {{number} is not submitted yet. Submit it, then download it.}}',
          },
          { number: sheet.number, status: sheet.status },
        ),
      );
    }
    return sheet;
  }

  /**
   * A sheet for its paper (R14): the record once submitted; before that,
   * what its counter sees, so never the book, whoever prints it (R3). A
   * cancelled one is refused: there is nothing on it to count or to keep.
   */
  async forPaper(id: string, reader: SheetReader): Promise<CountSheetDetail> {
    const sheet = await this.findById(id, { ...reader, correctsCounts: false });
    if (sheet.status === 'cancelled') {
      throw new ConflictException(
        t(
          {
            id: 'countSheets.cannotPrint',
            defaultMessage:
              '{number} is cancelled, so it has nothing to print. Start a new count sheet for the place.',
          },
          { number: sheet.number },
        ),
      );
    }
    return sheet;
  }

  /**
   * Cancelled before Submit (R10): nothing is written to stock, and its
   * number is kept, never given again.
   */
  async cancel(id: string, actorId: string): Promise<void> {
    const number = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const sheet = await lockSheet(tx, organizationId, id, 'update');
        if (sheet.status === 'submitted' || sheet.status === 'cancelled') {
          throw new ConflictException(
            t(
              {
                id: 'countSheets.cannotCancel',
                defaultMessage:
                  '{status, select, submitted {{number} has been submitted, so it can no longer be cancelled. Correct a wrong count with a new count sheet, or with Correct the count.} other {{number} is already cancelled.}}',
              },
              { number: sheet.number, status: sheet.status },
            ),
          );
        }

        await tx
          .update(countSheets)
          .set({
            status: 'cancelled',
            cancelledAt: new Date(),
            cancelledBy: actorId,
          })
          .where(
            and(
              eq(countSheets.organizationId, organizationId),
              eq(countSheets.id, id),
            ),
          );
        return sheet.number;
      },
    );
    this.logger.log(`Count sheet ${number} cancelled`);
  }
}

function noSuchSheet(): NotFoundException {
  return new NotFoundException(
    t({
      id: 'countSheets.suchSheet',
      defaultMessage: 'No such count sheet',
    }),
  );
}

/**
 * Whether the organization has someone who did not count a sheet submit it
 * and this person counted a line of it (R19): one condition, for the read
 * and for Submit. A count sent back no longer stands, though its figure is
 * kept (R18), so whoever typed it alone may submit once someone else has
 * counted the line.
 */
export function counterMayNotSubmit(
  sheetId: SQL,
  organizationId: string,
  userId: string,
): SQL {
  return sql`exists (
    select 1
    from organizations o
    join count_sheet_lines own
      on own.organization_id = o.id
      and own.count_sheet_id = ${sheetId}
      and own.counted_by = ${userId}::uuid
    where o.id = ${organizationId}::uuid
      and o.count_sheet_needs_second_person
  )`;
}

/**
 * The sheet's row, held until the save ends, or a 404: `for update` by
 * what changes its status, `for share` by a count, which only needs it to
 * stay as it is.
 */
export async function lockSheet(
  tx: Transaction,
  organizationId: string,
  id: string,
  strength: 'update' | 'share',
): Promise<{ id: string; number: string; status: CountSheetStatus }> {
  const [sheet] = await tx
    .select({
      id: countSheets.id,
      number: countSheets.number,
      status: countSheets.status,
    })
    .from(countSheets)
    .where(
      and(
        eq(countSheets.organizationId, organizationId),
        eq(countSheets.id, id),
      ),
    )
    .for(strength);
  if (!sheet) throw noSuchSheet();
  return sheet;
}

/** How a line came out, by its count less its book (ADR-101). */
function resultOf(difference: string | null): CountSheetResult {
  if (difference === null) return 'not_counted';
  if (/^-?0*(\.0*)?$/.test(difference)) return 'matches';
  return difference.startsWith('-') ? 'short' : 'over';
}

/** Why its correction says it differs; null where there is none (R16). */
function whyShown(
  chosen: CountSheetWhy | null,
  result: CountSheetResult,
): CountSheetWhy | null {
  return result === 'over' || result === 'short'
    ? whyOf(chosen, result === 'short')
    : null;
}

/**
 * Every line once: one whose stock moved since its book was read counts as
 * moved alone, since its count is not to be used (K7a).
 */
function totalsOf(lines: CountSheetLine[]): CountSheetTotals {
  const of = (result: CountSheetResult) =>
    lines.filter((line) => !line.moved && line.result === result).length;
  return {
    matches: of('matches'),
    over: of('over'),
    short: of('short'),
    notCounted: of('not_counted'),
    moved: lines.filter((line) => line.moved).length,
  };
}

/**
 * A sheet's lines, or one of them, by shelf in the order of its path, then the item's
 * code, the soonest expiry and the lot. The book is not read from the
 * table at all while the count is blind; the stock as it is now, only at
 * review.
 */
export async function linesOf(
  tx: Transaction,
  organizationId: string,
  sheet: { id: string; status: CountSheetStatus },
  reader: SheetReader,
  lineId?: string,
): Promise<CountSheetLine[]> {
  const org = sql`${organizationId}::uuid`;
  const withBook = showsBook(sheet.status, reader.correctsCounts);
  const withStock = withBook && sheet.status === 'to_review';
  const only = (id: SQL) => (lineId ? sql`and ${id} = ${lineId}::uuid` : sql``);
  const names = namesIn(reader.locale, organizationId);
  const { rows } = await tx.execute<{
    id: string;
    location_id: string;
    variant_id: string;
    product_id: string;
    sku: string;
    product_name: string;
    variant_name: string | null;
    lot_id: string | null;
    lot_code: string | null;
    expires_at: string | null;
    expiry: LotExpiry | null;
    unit_of_measure: string;
    to_count: boolean;
    counted_quantity: string | null;
    counted_by_name: string | null;
    counted_at: Date | null;
    counted_again: boolean;
    book_quantity?: string;
    book_read_at?: Date;
    first_counted_quantity?: string | null;
    difference?: string | null;
    why?: CountSheetWhy | null;
    why_note?: string | null;
    quantity_now?: string;
    moved?: boolean;
    past_tolerance?: boolean;
    shelf_retired?: boolean;
  }>(sql`
    with recursive up (place_id, parent_id, path, depth) as (
      select l.id, l.parent_id, array[l.name], 0
      from locations l
      where l.organization_id = ${org}
        and l.id in (
          select x.location_id from count_sheet_lines x
          where x.organization_id = ${org}
            and x.count_sheet_id = ${sheet.id}::uuid
            ${only(sql`x.id`)}
        )
      union all
      select up.place_id, p.parent_id, p.name || up.path, up.depth + 1
      from up
      join locations p
        on p.id = up.parent_id and p.organization_id = ${org}
      where up.depth < 10
    ),
    shelves as (
      select distinct on (place_id) place_id, path
      from up
      order by place_id, depth desc
    )
    select csl.id, csl.location_id, csl.variant_id,
      product_variants.product_id, product_variants.sku,
      ${names.productName} as product_name,
      ${names.variantName} as variant_name,
      csl.lot_id, lots.code as lot_code,
      lots.expires_at::text as expires_at, lots.expiry,
      csl.unit_of_measure, csl.to_count,
      csl.counted_quantity::text as counted_quantity,
      u.name as counted_by_name, csl.counted_at, csl.counted_again
      ${
        withBook
          ? sql`, csl.book_quantity::text as book_quantity, csl.book_read_at,
              csl.first_counted_quantity::text as first_counted_quantity,
              (csl.counted_quantity - csl.book_quantity)::text as difference,
              csl.why, csl.why_note`
          : sql``
      }
      ${
        withStock
          ? sql`, line_stock.quantity::text as quantity_now,
              ${LINE_MOVED} as moved,
              ${pastTolerance(organizationId)} as past_tolerance,
              not shelf.is_active as shelf_retired`
          : sql``
      }
    from count_sheet_lines csl
    join shelves on shelves.place_id = csl.location_id
    join product_variants
      on product_variants.id = csl.variant_id
      and product_variants.organization_id = ${org}
    join products
      on products.id = product_variants.product_id
      and products.organization_id = ${org}
    left join lots on lots.id = csl.lot_id and lots.organization_id = ${org}
    left join users u on u.id = csl.counted_by
    ${
      withStock
        ? sql`join locations shelf
              on shelf.id = csl.location_id and shelf.organization_id = ${org}
            ${joinLineStock(organizationId)}`
        : sql``
    }
    where csl.organization_id = ${org}
      and csl.count_sheet_id = ${sheet.id}::uuid
      ${only(sql`csl.id`)}
    order by shelves.path, csl.location_id, product_variants.sku,
      lots.expires_at nulls last, lots.code, csl.id
  `);
  const seen = await placesSeen(
    tx,
    organizationId,
    rows.map((row) => row.location_id),
    reader.seesPlaces,
  );

  return rows.map((row) => ({
    id: row.id,
    locationId: row.location_id,
    ...seen(row.location_id),
    variantId: row.variant_id,
    productId: row.product_id,
    sku: row.sku,
    description: itemName(row.product_name, row.variant_name),
    lotId: row.lot_id,
    lotCode: row.lot_code,
    expiresAt: row.expires_at,
    expiry: row.expiry,
    unitOfMeasure: row.unit_of_measure,
    toCount: row.to_count,
    countedQuantity: row.counted_quantity,
    countedByName: row.counted_by_name,
    countedAt: row.counted_at && new Date(row.counted_at),
    countedAgain: row.counted_again,
    ...(withBook
      ? {
          bookQuantity: row.book_quantity!,
          bookReadAt: new Date(row.book_read_at!),
          firstCountedQuantity: row.first_counted_quantity ?? null,
          difference: row.difference ?? null,
          result: resultOf(row.difference ?? null),
          why: whyShown(row.why ?? null, resultOf(row.difference ?? null)),
          whyNote: row.why_note ?? null,
        }
      : {}),
    ...(withStock
      ? {
          quantityNow: row.quantity_now!,
          moved: row.moved!,
          pastTolerance: row.past_tolerance!,
          shelfRetired: row.shelf_retired!,
        }
      : {}),
  }));
}
