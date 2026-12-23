import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import { dayIn, momentIn } from '../../common/today';
import { recordContext } from '../../core/audit/audit-context';
import { documentLanguages } from '../../core/organizations/document-languages';
import { timeZoneOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import {
  countSheets,
  type CountSheetStatus,
  type CountSheetWhy,
  users,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { calendarDay, t, translate } from '../../i18n/translate';
import { inVariantOrder } from './availability';
import { keepCodeFacts, lockCodes } from './code-facts';
import { retiredHoldingStock } from './count-sheet-place';
import {
  joinLineStock,
  LINE_MOVED,
  pastTolerance,
  whyOf,
} from './count-sheet-stock';
import { counterMayNotSubmit, lockSheet } from './count-sheets.service';
import { pathsOf } from './place-paths';
import { StockService } from './stock.service';

/** A line as Submit reads it, once nothing can move its stock. */
interface LineToSubmit {
  id: string;
  sku: string;
  variantId: string;
  locationId: string;
  shelfName: string;
  lotId: string | null;
  tracksLots: boolean;
  /** Its stock is no longer its book (K7a, S3a). */
  moved: boolean;
  /** Counted once only, and too far off its book (R18). */
  pastTolerance: boolean;
  /** Its shelf was retired since, so no correction can be written (S7a). */
  shelfRetired: boolean;
  /** What its correction moves, never signed; null where it needs none. */
  correction: string | null;
  short: boolean;
  /** Why it differs and its note, null where nobody chose (R16). */
  why: CountSheetWhy | null;
  whyNote: string | null;
}

/**
 * Submit (ADR-101, R6 to R9): every difference of a sheet written in one
 * save, or nothing. Each is an ordinary correction, through the function
 * every movement goes through, so its value, its refusals and the kept
 * facts are what Correct the count's are.
 */
@Injectable()
export class CountSheetSubmitService {
  private readonly logger = new Logger(CountSheetSubmitService.name);

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly stock: StockService,
  ) {}

  /**
   * The sheet's row is held first, so of two submits at once the second
   * waits, then reads who submitted. Then every line's code, whether its
   * count differs or not: every save that moves stock takes those locks,
   * so the stock read after them stays as read until this commits, and a
   * line that moved is found before anything is written (K7a).
   */
  async submit(id: string, actorId: string): Promise<void> {
    const submitted = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const sheet = await lockSheet(tx, organizationId, id, 'update');
        if (sheet.status !== 'to_review') {
          throw await notSubmittable(tx, organizationId, sheet);
        }
        await assertAnotherCounted(tx, organizationId, sheet, actorId);

        const { rows: codes } = await tx.execute<{ variant_id: string }>(sql`
          select distinct csl.variant_id
          from count_sheet_lines csl
          where csl.organization_id = ${organizationId}::uuid
            and csl.count_sheet_id = ${id}::uuid
        `);
        await lockCodes(
          tx,
          organizationId,
          codes.map((row) => row.variant_id),
        );

        const lines = await linesToSubmit(tx, organizationId, id);
        assertNoneMoved(lines);
        assertWithinTolerance(lines);
        const differing = lines.filter((line) => line.correction !== null);
        assertLotsKnown(differing);
        await assertShelvesInUse(tx, organizationId, differing);

        const noteFor = await correctionNotes(tx, organizationId, sheet.number);
        const corrected: { lineId: string; movementId: string }[] = [];
        for (const line of inVariantOrder(differing, (one) => one.variantId)) {
          const movement = await this.stock.recordWithin(
            tx,
            organizationId,
            {
              variantId: line.variantId,
              lotId: line.lotId,
              ...(line.short
                ? { fromLocationId: line.locationId }
                : { toLocationId: line.locationId }),
              reasonDetail: whyOf(line.why, line.short),
              quantity: line.correction!,
              reason: 'adjustment',
              referenceType: 'count_sheet',
              referenceId: id,
              note: noteFor(line.whyNote),
            },
            actorId,
          );
          corrected.push({ lineId: line.id, movementId: movement.id });
        }

        if (corrected.length > 0) {
          await tx.execute(sql`
            update count_sheet_lines l
            set movement_id = c.movement_id
            from unnest(
              ${sql.param(corrected.map((one) => one.lineId))}::uuid[],
              ${sql.param(corrected.map((one) => one.movementId))}::uuid[]
            ) as c(line_id, movement_id)
            where l.organization_id = ${organizationId}::uuid
              and l.id = c.line_id
          `);
        }
        await tx
          .update(countSheets)
          .set({
            status: 'submitted',
            submittedAt: new Date(),
            submittedBy: actorId,
          })
          .where(
            and(
              eq(countSheets.organizationId, organizationId),
              eq(countSheets.id, id),
            ),
          );

        await keepCodeFacts(
          tx,
          organizationId,
          differing.map((line) => line.variantId),
        );
        return { number: sheet.number, corrections: corrected.length };
      },
    );

    recordContext({ corrections: submitted.corrections });
    this.logger.log(
      `Count sheet ${submitted.number} submitted: ${submitted.corrections} corrections`,
    );
  }
}

/**
 * Refuses whoever counted a line of the sheet, where the organization has
 * someone else submit it (R19). The sheet's row is held, so no count is
 * typed meanwhile.
 */
async function assertAnotherCounted(
  tx: Transaction,
  organizationId: string,
  sheet: { id: string; number: string },
  actorId: string,
): Promise<void> {
  const {
    rows: [row],
  } = await tx.execute<{ refused: boolean }>(sql`
    select ${counterMayNotSubmit(sql`${sheet.id}::uuid`, organizationId, actorId)}
      as refused
  `);
  if (!row.refused) return;
  throw new ConflictException(
    t(
      {
        id: 'countSheets.needsAnotherSubmitter',
        defaultMessage:
          'You counted on {number}, and someone who did not count it must submit it. Ask a colleague who may correct counts to submit it.',
      },
      { number: sheet.number },
    ),
  );
}

/** Every line of the sheet, in one order whoever submits it. */
async function linesToSubmit(
  tx: Transaction,
  organizationId: string,
  sheetId: string,
): Promise<LineToSubmit[]> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    id: string;
    sku: string;
    variant_id: string;
    location_id: string;
    shelf_name: string;
    lot_id: string | null;
    tracks_lots: boolean;
    moved: boolean;
    past_tolerance: boolean;
    shelf_retired: boolean;
    correction: string | null;
    short: boolean | null;
    why: CountSheetWhy | null;
    why_note: string | null;
  }>(sql`
    select csl.id, pv.sku, csl.variant_id, csl.location_id,
      shelf.name as shelf_name, csl.lot_id,
      pv.tracks_lots, ${LINE_MOVED} as moved,
      ${pastTolerance(organizationId)} as past_tolerance,
      not shelf.is_active as shelf_retired,
      nullif(abs(csl.counted_quantity - csl.book_quantity), 0)::text
        as correction,
      csl.counted_quantity < csl.book_quantity as short,
      csl.why, csl.why_note
    from count_sheet_lines csl
    join product_variants pv
      on pv.id = csl.variant_id and pv.organization_id = ${org}
    join locations shelf
      on shelf.id = csl.location_id and shelf.organization_id = ${org}
    ${joinLineStock(organizationId)}
    where csl.organization_id = ${org}
      and csl.count_sheet_id = ${sheetId}::uuid
    order by csl.variant_id, csl.location_id, csl.lot_id nulls first
  `);
  return rows.map((row) => ({
    id: row.id,
    sku: row.sku,
    variantId: row.variant_id,
    locationId: row.location_id,
    shelfName: row.shelf_name,
    lotId: row.lot_id,
    tracksLots: row.tracks_lots,
    moved: row.moved,
    pastTolerance: row.past_tolerance,
    shelfRetired: row.shelf_retired,
    correction: row.correction,
    short: row.short === true,
    why: row.why,
    whyNote: row.why_note,
  }));
}

/**
 * Refuses a sheet with a line whose stock moved since its book was read,
 * counted or not, one whose item has started tracking lots among them
 * (K7a, S3a): its count is of a stock that is no longer there.
 */
function assertNoneMoved(lines: LineToSubmit[]): void {
  const moved = lines.filter((line) => line.moved);
  if (moved.length === 0) return;
  throw new ConflictException(
    withCode(
      t(
        {
          id: 'countSheets.linesMoved',
          defaultMessage:
            '{count, plural, one {Stock moved on # line after you opened the review. Nothing was written. Count it again.} other {Stock moved on # lines after you opened the review. Nothing was written. Count them again.}}',
        },
        { count: moved.length },
      ),
      ERROR_CODES.countSheetLinesRefused,
      { lineIds: moved.map((line) => line.id) },
    ),
  );
}

/**
 * Refuses a line counted once only whose count is further from its book
 * than the organization's tolerance (R18): a second count says whether the
 * stock or the first count was wrong. Once counted again, any difference
 * is written.
 */
function assertWithinTolerance(lines: LineToSubmit[]): void {
  const past = lines.filter((line) => line.pastTolerance);
  if (past.length === 0) return;
  throw new ConflictException(
    withCode(
      t(
        {
          id: 'countSheets.linesPastTolerance',
          defaultMessage:
            '{count, plural, one {# line differs by more than your organization’s tolerance. Nothing was written. Count it again before you submit.} other {# lines differ by more than your organization’s tolerance. Nothing was written. Count them again before you submit.}}',
        },
        { count: past.length },
      ),
      ERROR_CODES.countSheetLinesRefused,
      { lineIds: past.map((line) => line.id) },
    ),
  );
}

/**
 * Refuses a correction with no lot for an item that tracks lots (S3a). A
 * line sent back takes the item's start lot, but an item that started with
 * nothing on hand has none, so what was then counted there is new stock,
 * whose lot this sheet cannot say.
 */
function assertLotsKnown(differing: LineToSubmit[]): void {
  const without = differing.filter(
    (line) => line.tracksLots && line.lotId === null,
  );
  if (without.length === 0) return;
  throw new ConflictException(
    withCode(
      t(
        {
          id: 'countSheets.linesWithoutLot',
          defaultMessage:
            'Lot tracking has started for {items}, and this count sheet has no lot for what was counted. Nothing was written. Count it again as 0, then add what is there with Count it in….',
        },
        { items: [...new Set(without.map((line) => line.sku))] },
      ),
      ERROR_CODES.countSheetLinesRefused,
      { lineIds: without.map((line) => line.id) },
    ),
  );
}

/**
 * Refuses a correction at a shelf retired since the sheet started (S7a),
 * in Start's own words for a retired place that holds stock, naming the
 * first by its path. A line there that matches or is not counted writes
 * nothing, so it refuses nothing.
 */
async function assertShelvesInUse(
  tx: Transaction,
  organizationId: string,
  differing: LineToSubmit[],
): Promise<void> {
  const retired = differing.filter((line) => line.shelfRetired);
  if (retired.length === 0) return;
  const paths = await pathsOf(
    tx,
    organizationId,
    retired.map((line) => line.locationId),
  );
  const pathOf = (line: LineToSubmit) =>
    [...(paths.get(line.locationId) ?? []), line.shelfName].join(' › ');
  const [first] = retired.map(pathOf).toSorted();
  throw new ConflictException(
    withCode(retiredHoldingStock(first), ERROR_CODES.countSheetLinesRefused, {
      lineIds: retired.map((line) => line.id),
    }),
  );
}

/** Why a sheet that is not To review is not submitted (R6). */
async function notSubmittable(
  tx: Transaction,
  organizationId: string,
  sheet: { id: string; number: string; status: CountSheetStatus },
): Promise<ConflictException> {
  const [by] = await tx
    .select({ name: users.name, at: countSheets.submittedAt })
    .from(countSheets)
    .innerJoin(users, eq(users.id, countSheets.submittedBy))
    .where(
      and(
        eq(countSheets.organizationId, organizationId),
        eq(countSheets.id, sheet.id),
      ),
    );
  if (by?.at) {
    const timeZone = await timeZoneOf(tx, organizationId);
    return new ConflictException(
      t(
        {
          id: 'countSheets.alreadySubmitted',
          defaultMessage:
            '{name} already submitted this count sheet on {day} at {time}.',
        },
        {
          name: by.name,
          day: calendarDay(dayIn(timeZone, by.at)),
          time: momentIn(timeZone, by.at).slice(11, 16),
        },
      ),
    );
  }
  return new ConflictException(
    t(
      {
        id: 'countSheets.cannotSubmit',
        defaultMessage:
          '{status, select, counting {{number} is still being counted. Finish counting before you submit it.} other {{number} is cancelled, so it can no longer be submitted. Start a new count sheet for the place.}}',
      },
      { number: sheet.number, status: sheet.status },
    ),
  );
}

/**
 * The note each correction carries, which the movements table asks for: the
 * sheet by its number, in the organization's language, as its documents
 * are, since no person wrote it; then what was written at review, if
 * anything was, as it was typed (R16).
 */
async function correctionNotes(
  tx: Transaction,
  organizationId: string,
  number: string,
): Promise<(written: string | null) => string> {
  const { language } = await documentLanguages(tx, organizationId, null);
  return (written) =>
    translate(
      written === null
        ? t(
            {
              id: 'countSheets.correctionNote',
              defaultMessage: 'Count sheet {number}',
            },
            { number },
          )
        : t(
            {
              id: 'countSheets.correctionNoteWritten',
              defaultMessage: 'Count sheet {number}: {note}',
            },
            { number, note: written },
          ),
      language,
    );
}
