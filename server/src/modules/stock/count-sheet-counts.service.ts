import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, isNull, or, sql } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import { recordContext } from '../../core/audit/audit-context';
import type { Transaction } from '../../database/database.module';
import {
  countSheetLines,
  countSheets,
  type CountSheetStatus,
  type CountSheetWhy,
  lots,
  productVariants,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { assertShelfOfPlace, COUNT_SHEET_MAX_LINES } from './count-sheet-place';
import { joinLineStock } from './count-sheet-stock';
import { linesOf, lockSheet, type SheetReader } from './count-sheets.service';
import type { CountSheetLine } from './dto/count-sheet-response.dto';

/**
 * A count sheet's counts (ADR-101, R3 to R5): typed while it is Counting,
 * a line added then for stock found that it does not list (R17), closed by Finish counting, and at review sent back by Count again or each
 * difference given its why (R16). Stock is only read: nothing moves before Submit.
 */
@Injectable()
export class CountSheetCountsService {
  private readonly logger = new Logger(CountSheetCountsService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * One line's count, with who and when; null clears it. The sheet is held
   * `for share`, so counts on it are saved side by side, the later of two
   * on one line kept, while Finish counting waits for them and a count
   * after it reads the sheet as closed.
   */
  saveCount(
    id: string,
    lineId: string,
    countedQuantity: string | null,
    actorId: string,
    reader: SheetReader,
  ): Promise<CountSheetLine> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const sheet = await lockSheet(tx, organizationId, id, 'share');
      if (sheet.status !== 'counting') throw notCounting(sheet);

      const here = lineAt(organizationId, id, lineId);
      const [line] = await tx
        .select({ toCount: countSheetLines.toCount })
        .from(countSheetLines)
        .where(here);
      if (!line) throw noSuchLine();
      if (!line.toCount) {
        throw new ConflictException(
          t({
            id: 'countSheets.lineNotSentBack',
            defaultMessage:
              'This line was not sent back to be counted again, so its count stays as it is. Count the lines that were sent back.',
          }),
        );
      }

      const counted = countedQuantity !== null;
      await tx
        .update(countSheetLines)
        .set({
          countedQuantity,
          countedBy: counted ? actorId : null,
          countedAt: counted ? new Date() : null,
        })
        .where(here);

      const [saved] = await linesOf(tx, organizationId, sheet, reader, lineId);
      return saved;
    });
  }

  /**
   * A line for stock found at a shelf that the sheet does not list there
   * (R17), an item and one of its lots, to be counted as any other. A lot
   * the item does not have yet is Count it in's to make.
   *
   * Its book is zero as of the start: Start listed every stock row above
   * zero, so there was none. Stock that came in since then differs from
   * it, and review has the line counted again, as one that moved (K7a).
   *
   * The sheet is held `for update`, so of two adding one line at once the
   * second finds it listed, and none is added past the most a sheet holds.
   */
  addLine(
    id: string,
    found: { locationId: string; variantId: string; lotId: string | null },
    reader: SheetReader,
  ): Promise<CountSheetLine> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const sheet = await lockSheet(tx, organizationId, id, 'update');
      if (sheet.status !== 'counting') throw notCounting(sheet);

      const [{ locationId: placeId, startedAt }] = await tx
        .select({
          locationId: countSheets.locationId,
          startedAt: countSheets.createdAt,
        })
        .from(countSheets)
        .where(
          and(
            eq(countSheets.organizationId, organizationId),
            eq(countSheets.id, id),
          ),
        );
      await assertShelfOfPlace(tx, organizationId, placeId, found.locationId);
      const item = await itemFound(tx, organizationId, found);

      const onSheet = and(
        eq(countSheetLines.organizationId, organizationId),
        eq(countSheetLines.countSheetId, id),
      );
      // The same lot, or the item with no lot: Count again may put that
      // line in the item's start lot (S3a), and two would then name one.
      const [listed] = await tx
        .select({ id: countSheetLines.id })
        .from(countSheetLines)
        .where(
          and(
            onSheet,
            eq(countSheetLines.locationId, found.locationId),
            eq(countSheetLines.variantId, found.variantId),
            or(
              isNull(countSheetLines.lotId),
              found.lotId ? eq(countSheetLines.lotId, found.lotId) : undefined,
            ),
          ),
        );
      if (listed) {
        throw new ConflictException(
          withCode(
            t(
              {
                id: 'countSheets.add.listed',
                defaultMessage:
                  '{sku} is already listed at that shelf, so no line was added. Count the listed line.',
              },
              { sku: item.sku },
            ),
            ERROR_CODES.countSheetLinesRefused,
            { lineIds: [listed.id] },
          ),
        );
      }
      assertLotGiven(item, found.lotId);

      if (
        (await tx.$count(countSheetLines, onSheet)) >= COUNT_SHEET_MAX_LINES
      ) {
        throw new ConflictException(
          t(
            {
              id: 'countSheets.add.full',
              defaultMessage:
                '{number} has {max} lines, the most a sheet takes. Stock found here goes in by Count it in….',
            },
            { number: sheet.number, max: COUNT_SHEET_MAX_LINES },
          ),
        );
      }

      const [{ id: lineId }] = await tx
        .insert(countSheetLines)
        .values({
          organizationId,
          countSheetId: id,
          locationId: found.locationId,
          variantId: found.variantId,
          lotId: found.lotId,
          unitOfMeasure: item.unitOfMeasure,
          bookQuantity: '0',
          bookReadAt: startedAt,
        })
        .returning({ id: countSheetLines.id });

      const [line] = await linesOf(tx, organizationId, sheet, reader, lineId);
      return line;
    });
  }

  /** The counts closed (E1a): To review, whatever is not counted yet. */
  async finish(id: string, actorId: string): Promise<void> {
    const finished = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const sheet = await lockSheet(tx, organizationId, id, 'update');
        if (sheet.status !== 'counting') throw notCounting(sheet);

        await tx
          .update(countSheets)
          .set({
            status: 'to_review',
            finishedAt: new Date(),
            finishedBy: actorId,
          })
          .where(
            and(
              eq(countSheets.organizationId, organizationId),
              eq(countSheets.id, id),
            ),
          );
        const [lines] = await tx
          .select({
            all: sql<number>`count(*)::int`,
            counted: sql<number>`count(${countSheetLines.countedQuantity})::int`,
          })
          .from(countSheetLines)
          .where(
            and(
              eq(countSheetLines.organizationId, organizationId),
              eq(countSheetLines.countSheetId, id),
            ),
          );
        return { number: sheet.number, ...lines };
      },
    );

    recordContext({ linesCounted: finished.counted, lines: finished.all });
    this.logger.log(`Count sheet ${finished.number} finished counting`);
  }

  /**
   * Why one line differs, and a note with it, for its correction to say
   * (R16). Only at review, where the book shows, and only on a line whose
   * count differs. The sheet is held `for share`, as a count holds it, so
   * Submit and Count again wait for it, or it for them.
   */
  saveWhy(
    id: string,
    lineId: string,
    chosen: { why: CountSheetWhy; note: string | null },
    reader: SheetReader,
  ): Promise<CountSheetLine> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const sheet = await lockSheet(tx, organizationId, id, 'share');
      if (sheet.status !== 'to_review') throw notExplainable(sheet);

      const here = lineAt(organizationId, id, lineId);
      const [line] = await tx
        .select({
          differs: sql<boolean>`coalesce(${countSheetLines.countedQuantity} <> ${countSheetLines.bookQuantity}, false)`,
        })
        .from(countSheetLines)
        .where(here);
      if (!line) throw noSuchLine();
      if (!line.differs) {
        throw new ConflictException(
          t({
            id: 'countSheets.lineDoesNotDiffer',
            defaultMessage:
              'This line has no difference to give a reason for. Reload the page to see the lines as they are now.',
          }),
        );
      }

      await tx
        .update(countSheetLines)
        .set({ why: chosen.why, whyNote: chosen.note })
        .where(here);

      const [saved] = await linesOf(tx, organizationId, sheet, reader, lineId);
      return saved;
    });
  }

  /**
   * Lines sent back at review (R5): each Not counted, its first count
   * kept aside for the record (R18), its why gone with the difference it
   * was about (R16), its book read again with its time
   * (J2), and the only ones to be typed now (J4). The sheet is Counting,
   * blind again, to that first count too (J1).
   *
   * One statement reads the lot and the stock together, so lot
   * tracking started meanwhile is either wholly in it or not at all: a
   * line it finds started takes the start lot (S3a).
   */
  async countAgain(id: string, lineIds: string[]): Promise<void> {
    const number = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const sheet = await lockSheet(tx, organizationId, id, 'update');
        if (sheet.status !== 'to_review') throw notToReview(sheet);

        const org = sql`${organizationId}::uuid`;
        const { rowCount } = await tx.execute(sql`
          update count_sheet_lines l
          set to_count = true,
            counted_again = true,
            first_counted_quantity =
              coalesce(l.first_counted_quantity, l.counted_quantity),
            counted_quantity = null,
            counted_by = null,
            counted_at = null,
            why = null,
            why_note = null,
            lot_id = r.lot_id,
            book_quantity = r.quantity,
            book_read_at = statement_timestamp()
          from (
            select csl.id, line_stock.lot_id, line_stock.quantity
            from count_sheet_lines csl
            ${joinLineStock(organizationId)}
            where csl.organization_id = ${org}
              and csl.count_sheet_id = ${id}::uuid
              and csl.id = any(${sql.param(lineIds)}::uuid[])
          ) r
          where l.organization_id = ${org}
            and l.id = r.id
        `);
        if (rowCount !== lineIds.length) {
          throw new BadRequestException(
            t({
              id: 'countSheets.unknownLine',
              defaultMessage:
                'One of those lines is not on this count sheet. Reload the page and choose the lines again.',
            }),
          );
        }
        await tx.execute(sql`
          update count_sheet_lines
          set to_count = false
          where organization_id = ${org}
            and count_sheet_id = ${id}::uuid
            and id <> all(${sql.param(lineIds)}::uuid[])
        `);

        await tx
          .update(countSheets)
          .set({ status: 'counting', finishedAt: null, finishedBy: null })
          .where(
            and(
              eq(countSheets.organizationId, organizationId),
              eq(countSheets.id, id),
            ),
          );
        return sheet.number;
      },
    );

    recordContext({ lines: lineIds.length });
    this.logger.log(`Count sheet ${number} sent back to be counted again`);
  }
}

interface ItemFound {
  sku: string;
  unitOfMeasure: string;
  tracksLots: boolean;
}

/**
 * The item found, and its lot where one is given, both this
 * organization's. Its row is read `for share`, as a movement reads it, so
 * the start of its lot tracking waits for the line, or it for the start.
 */
async function itemFound(
  tx: Transaction,
  organizationId: string,
  found: { variantId: string; lotId: string | null },
): Promise<ItemFound> {
  const [item] = await tx
    .select({
      sku: productVariants.sku,
      unitOfMeasure: productVariants.unitOfMeasure,
      tracksLots: productVariants.tracksLots,
    })
    .from(productVariants)
    .where(
      and(
        eq(productVariants.organizationId, organizationId),
        eq(productVariants.id, found.variantId),
      ),
    )
    .for('share');
  if (!item) {
    throw new BadRequestException(
      t({
        id: 'stock.unknownVariant',
        defaultMessage:
          'That item is not in this organization. Choose one from the list.',
      }),
    );
  }
  if (found.lotId) {
    const its = await tx.$count(
      lots,
      and(
        eq(lots.organizationId, organizationId),
        eq(lots.id, found.lotId),
        eq(lots.variantId, found.variantId),
      ),
    );
    if (its === 0) {
      throw new BadRequestException(
        t({
          id: 'stock.unknownLotVariant',
          defaultMessage: 'Unknown lot for this variant',
        }),
      );
    }
  }
  return item;
}

/** Refuses no lot for an item that tracks lots, in a movement's words. */
function assertLotGiven(item: ItemFound, lotId: string | null): void {
  if (!item.tracksLots || lotId !== null) return;
  throw new BadRequestException(
    t(
      {
        id: 'stock.lotTrackingStarted',
        defaultMessage:
          'Lot tracking has started for {sku}. Reload to give its lot.',
      },
      { sku: item.sku },
    ),
  );
}

/** One line of a sheet, in its organization. */
const lineAt = (organizationId: string, id: string, lineId: string) =>
  and(
    eq(countSheetLines.organizationId, organizationId),
    eq(countSheetLines.countSheetId, id),
    eq(countSheetLines.id, lineId),
  );

function noSuchLine(): NotFoundException {
  return new NotFoundException(
    t({
      id: 'countSheets.suchLine',
      defaultMessage: 'No such line on this count sheet',
    }),
  );
}

/** A difference given its why on a sheet that is not To review (R16). */
function notExplainable(sheet: {
  number: string;
  status: CountSheetStatus;
}): ConflictException {
  return new ConflictException(
    t(
      {
        id: 'countSheets.notExplainable',
        defaultMessage:
          '{status, select, counting {{number} is being counted. Finish counting before you say why a line differs.} submitted {{number} has been submitted, so why a line differs can no longer be changed. Correct a wrong count with a new count sheet, or with Correct the count.} other {{number} is cancelled, so why a line differs can no longer be changed. Start a new count sheet for the place.}}',
      },
      { number: sheet.number, status: sheet.status },
    ),
  );
}

/** A count typed, or counting finished, on a sheet no longer Counting. */
function notCounting(sheet: {
  number: string;
  status: CountSheetStatus;
}): ConflictException {
  return new ConflictException(
    t(
      {
        id: 'countSheets.notCounting',
        defaultMessage:
          '{status, select, to_review {Counting is finished on {number}, so its counts are closed. Whoever may correct counts can send lines back with Count again.} submitted {{number} has been submitted, so it can no longer be counted. Correct a wrong count with a new count sheet, or with Correct the count.} other {{number} is cancelled, so it can no longer be counted. Start a new count sheet for the place.}}',
      },
      { number: sheet.number, status: sheet.status },
    ),
  );
}

/** Lines sent back on a sheet that is not To review. */
function notToReview(sheet: {
  number: string;
  status: CountSheetStatus;
}): ConflictException {
  return new ConflictException(
    t(
      {
        id: 'countSheets.notToReview',
        defaultMessage:
          '{status, select, counting {{number} is still being counted. Finish counting before you send lines back.} submitted {{number} has been submitted, so its lines can no longer be sent back. Correct a wrong count with a new count sheet, or with Correct the count.} other {{number} is cancelled, so its lines can no longer be sent back. Start a new count sheet for the place.}}',
      },
      { number: sheet.number, status: sheet.status },
    ),
  );
}
