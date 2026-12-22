import { HttpException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { countSheetLines } from '../schema';
import type { Services } from './services';

/** Where a sheet stands at the year's end (ADR-101), by its bin's place. */
export type CountFate = 'submitted' | 'to_review' | 'counting' | 'cancelled';

/**
 * A sheet's fate by its bin's position in the order of size, largest first,
 * and never from the random source. The largest is submitted, so perf
 * reads a submitted sheet at its largest; in the organization that keeps
 * sheets open, the next is to review and the one after still counting.
 * Every tenth is cancelled; the rest are submitted.
 */
export function countFateOf(position: number, open: boolean): CountFate {
  if (open && position === 1) return 'to_review';
  if (open && position === 2) return 'counting';
  return position % 10 === 9 ? 'cancelled' : 'submitted';
}

/** How a line is counted, against its book: most match, one in ten differs. */
export function countOf(line: number): 'book' | 'over' | 'short' {
  if (line % 20 === 4) return 'over';
  if (line % 20 === 14) return 'short';
  return 'book';
}

/** What perf and the plan check read a sheet by. */
export interface CountSheetAnchors {
  /** The largest submitted sheet. */
  submittedId: string | null;
  /** The sheet to review, null in an organization with none open. */
  toReviewId: string | null;
}

export interface WrittenCountSheets {
  submitted: number;
  cancelled: number;
  open: number;
  refused: number;
  calls: number;
  anchors: CountSheetAnchors;
}

/**
 * A count sheet for each bin that lists a line (ADR-101, R13), through the
 * services as a person would: started, counted line by line, finished and
 * submitted. A sheet to review is finished and not submitted; one counting
 * has every other line counted. Only the organization given `open` keeps
 * any open: an open sheet refuses another above it, so the others' site is
 * still read line by line by New count sheet, as perf times it.
 *
 * A correction moves a unit, so this runs after whatever else draws on the
 * bins' stock.
 */
export async function writeCountSheets(
  services: Services,
  binIds: string[],
  open: boolean,
  actorId: string,
): Promise<WrittenCountSheets> {
  const written: WrittenCountSheets = {
    submitted: 0,
    cancelled: 0,
    open: 0,
    refused: 0,
    calls: 0,
    anchors: { submittedId: null, toReviewId: null },
  };
  const reader = {
    userId: actorId,
    locale: null,
    seesPlaces: false,
    correctsCounts: false,
  };

  const bins: { id: string; lines: number }[] = [];
  for (const id of binIds) {
    try {
      const { lines } = await services.countSheets.preview(id);
      bins.push({ id, lines });
    } catch (error) {
      // A bin with nothing on hand, or past what a sheet holds.
      if (!(error instanceof HttpException)) throw error;
    }
  }
  bins.sort((a, b) => b.lines - a.lines);

  for (const [position, bin] of bins.entries()) {
    const fate = countFateOf(position, open);
    try {
      const { id } = await services.countSheets.start(bin.id, actorId);
      written.calls++;

      if (fate === 'cancelled') {
        await services.countSheets.cancel(id, actorId);
        written.calls++;
        written.cancelled++;
        continue;
      }

      // The book, which no read gives while the count is blind.
      const lines = await services.tenantDb.transaction((tx, organizationId) =>
        tx
          .select({
            id: countSheetLines.id,
            book: countSheetLines.bookQuantity,
            over: sql<string>`(${countSheetLines.bookQuantity} + 1)::text`,
            short: sql<string>`greatest(${countSheetLines.bookQuantity} - 1, 0)::text`,
          })
          .from(countSheetLines)
          .where(
            and(
              eq(countSheetLines.organizationId, organizationId),
              eq(countSheetLines.countSheetId, id),
            ),
          )
          .orderBy(countSheetLines.id),
      );
      for (const [n, line] of lines.entries()) {
        if (fate === 'counting' && n % 2 === 1) continue;
        await services.countSheetCounts.saveCount(
          id,
          line.id,
          line[countOf(n)],
          actorId,
          reader,
        );
        written.calls++;
      }

      if (fate === 'counting') {
        written.open++;
        continue;
      }
      await services.countSheetCounts.finish(id, actorId);
      written.calls++;
      if (fate === 'to_review') {
        written.anchors.toReviewId = id;
        written.open++;
        continue;
      }
      await services.countSheetSubmit.submit(id, actorId);
      written.calls++;
      written.anchors.submittedId ??= id;
      written.submitted++;
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      written.refused++;
    }
  }
  return written;
}
