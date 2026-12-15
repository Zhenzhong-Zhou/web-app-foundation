import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { recordContext, recordPrevious } from '../../core/audit/audit-context';
import { todayOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import { lentRecordDayMoves, lentRecords } from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { calendarDay, t } from '../../i18n/translate';
import { notExpired } from '../stock/not-expired';
import type {
  LentRecordMoveDay,
  MoveDayWarning,
} from './dto/lent-record-response.dto';
import type { MoveDayDto } from './dto/move-day.dto';
import { daysToDue, expiresBeforeDue } from './due-back';
import type { Locked } from './hand-over.service';
import { NO_SUCH_RECORD } from './lent-records.service';
import { kindOnRow } from './loans-only';
import { recordLots } from './record-lots';

/**
 * Move the day… (ADR-099, R6, E8; S12a): a lent record's day expected
 * back, moved with a reason, each move kept for its History and counted
 * on the list. Its preview warns of each lot still with the holder that
 * is not expired and expires before the new day, by the test Hand over's
 * proposal reads (expiresBeforeDue); a warning, never a refusal, since the
 * goods are already out. The save keeps the day and answers nothing
 * (review 58): the page reads the record again.
 *
 * A consignment record's day is its next report due (ADR-099, amended,
 * CE2): moved the same way, and late by the same rule, but its preview
 * warns of no lot (CS3a), since the day is a report's, not the goods'
 * return; its lots are held to the store's minimum days left instead.
 */
@Injectable()
export class MoveDayService {
  private readonly logger = new Logger(MoveDayService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /** What moving the day would warn of; nothing is written. */
  preview(
    lentRecordId: string,
    expectedBack: string,
  ): Promise<LentRecordMoveDay> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const row = await lentOne(tx, organizationId, lentRecordId, false);
      await assertMovable(tx, organizationId, row, expectedBack);
      return {
        expectedBack,
        warnings:
          row.kind === 'consignment'
            ? []
            : await warningsOf(tx, organizationId, row.id, expectedBack),
      };
    });
  }

  /**
   * Moves the day, the record locked first, the move kept with its
   * reason; refused, nothing written, for a record that is not lent, a day
   * before today in the organization's days, or the day it already has.
   */
  async move(
    lentRecordId: string,
    input: MoveDayDto,
    actorId: string,
  ): Promise<void> {
    const moved = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const row = await lentOne(tx, organizationId, lentRecordId, true);
        await assertMovable(tx, organizationId, row, input.expectedBack);
        await moveDayWithin(
          tx,
          organizationId,
          row,
          input.expectedBack,
          { reason: input.reason },
          actorId,
        );
        return { row };
      },
    );

    // The day it had, in the shape it is sent (ADR-018): why stays out.
    recordPrevious({ expectedBack: moved.row.expectedBack });
    recordContext(kindOnRow(moved.row));
    this.logger.log(`Lent record ${moved.row.number} day moved`);
  }
}

/** The record, locked for a save, and only while it is lent. */
async function lentOne(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  lock: boolean,
) {
  const query = tx
    .select()
    .from(lentRecords)
    .where(
      and(
        eq(lentRecords.organizationId, organizationId),
        eq(lentRecords.id, lentRecordId),
      ),
    );
  const [row] = lock ? await query.for('update') : await query;
  if (!row) throw new NotFoundException(NO_SUCH_RECORD());
  if (row.status === 'lent') return row;

  const said = { number: row.number, status: row.status };
  throw new ConflictException(
    row.kind === 'consignment'
      ? t(
          {
            id: 'loans.moveDay.notOnConsignment',
            defaultMessage:
              '{status, select, to_hand_over {{number} has not been handed over yet. Change the record to change its next report due.} closed {{number} is closed, so no report is due from the store.} other {{number} is cancelled, so no report is due from the store.}}',
          },
          said,
        )
      : t(
          {
            id: 'loans.moveDay.notLent',
            defaultMessage:
              '{status, select, to_hand_over {{number} has not been handed over yet. Change the record to change its day expected back.} closed {{number} is closed, so it is expected back no more.} other {{number} is cancelled, so it is expected back no more.}}',
          },
          said,
        ),
  );
}

/**
 * The move, kept, and the record's day: the one write of Move the day…
 * and of Report sold's new day (CS8a), inside the caller's transaction,
 * the record already locked and its day already checked (assertMovable).
 * A move made at a report names its sale in place of a reason.
 */
export async function moveDayWithin(
  tx: Transaction,
  organizationId: string,
  row: Pick<Locked, 'id' | 'expectedBack'>,
  expectedBack: string,
  why: { reason: string } | { saleId: string },
  actorId: string,
): Promise<void> {
  await tx.insert(lentRecordDayMoves).values({
    organizationId,
    lentRecordId: row.id,
    fromDay: row.expectedBack,
    toDay: expectedBack,
    ...why,
    movedBy: actorId,
  });
  await tx
    .update(lentRecords)
    .set({ expectedBack })
    .where(
      and(
        eq(lentRecords.organizationId, organizationId),
        eq(lentRecords.id, row.id),
      ),
    );
}

/**
 * A day before today, or the day it already has: refused at its field, a
 * consignment record's in the words of its next report due. Report sold's
 * new day is held to it too (CS8a), never a copy.
 */
export async function assertMovable(
  tx: Transaction,
  organizationId: string,
  row: Pick<Locked, 'number' | 'kind' | 'expectedBack'>,
  expectedBack: string,
): Promise<void> {
  if (expectedBack < (await todayOf(tx, organizationId))) {
    throw new BadRequestException(
      t({
        id: 'loans.dayPast',
        defaultMessage: 'Choose today or a later day.',
      }),
    );
  }
  if (expectedBack === row.expectedBack) {
    const said = { number: row.number, day: calendarDay(row.expectedBack) };
    throw new BadRequestException(
      row.kind === 'consignment'
        ? t(
            {
              id: 'loans.moveDay.sameReportDay',
              defaultMessage:
                'The next report on {number} is already due on {day}. Choose another day.',
            },
            said,
          )
        : t(
            {
              id: 'loans.moveDay.sameDay',
              defaultMessage:
                '{number} is already expected back on {day}. Choose another day.',
            },
            said,
          ),
    );
  }
}

/**
 * Each lot still with the holder that is not expired and expires before
 * the day (S12a), earliest expiry first: by expiresBeforeDue with the days
 * from today to that day, so a lot whose day is the new day is not one.
 */
async function warningsOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  expectedBack: string,
): Promise<MoveDayWarning[]> {
  const org = sql`${organizationId}::uuid`;
  const today = await todayOf(tx, organizationId);
  const days = await daysToDue(tx, today, expectedBack);
  const { rows } = await tx.execute<{
    line_id: string;
    sku: string;
    lot_id: string;
    lot_code: string;
    expires_at: string;
    still_with_them: string;
  }>(sql`
    select f.line_id, l.sku, f.lot_id, lt.code as lot_code,
      lt.expires_at::text as expires_at,
      f.still::numeric(18, 4)::text as still_with_them
    from (${recordLots(organizationId, lentRecordId)}) f
    join lent_record_lines l
      on l.id = f.line_id
      and l.organization_id = ${org}
    join lots lt
      on lt.id = f.lot_id
      and lt.organization_id = ${org}
    where f.still > 0
      and ${notExpired(today)}
      and ${expiresBeforeDue(today, days)}
    order by lt.expires_at, lt.code, l.id
  `);
  return rows.map((row) => ({
    lineId: row.line_id,
    sku: row.sku,
    lotId: row.lot_id,
    lotCode: row.lot_code,
    expiresAt: row.expires_at,
    stillWithThem: row.still_with_them,
  }));
}
