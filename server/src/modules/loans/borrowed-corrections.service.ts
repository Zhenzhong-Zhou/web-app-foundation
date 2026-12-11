import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, notInArray, sql } from 'drizzle-orm';

import { readableQuantity } from '../../common/readable-quantity';
import { recordContext, recordPrevious } from '../../core/audit/audit-context';
import { todayOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import {
  type BorrowedOutcome,
  borrowedRecordDayMoves,
  borrowedRecordLines,
  borrowedRecords,
  borrowedRecordSettlements,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { calendarDay, t } from '../../i18n/translate';
import { refuseHolderPlaces } from '../locations/holder-places';
import {
  assertOwner,
  checkedLines,
  NO_SUCH_BORROWED,
  notBorrowed,
} from './borrowed-records.service';
import type {
  CancelBorrowedRecordDto,
  MoveGiveBackDayDto,
  UndoSettlementDto,
  UpdateBorrowedRecordDto,
} from './dto/correct-borrowed.dto';
import { assertOwnPlaces } from './hand-over.service';
import { refuseLinesWithParts } from './line-parts';

type Locked = typeof borrowedRecords.$inferSelect;

/** A part settled and still standing, as its undo and its refusals read it. */
type Standing = {
  id: string;
  outcome: BorrowedOutcome;
};

/**
 * A borrowed record's corrections (ADR-099, R7; S19a), as a lent record's
 * are made: Edit…, Move the day…, Cancel record…, Undo the last give-back
 * and Undo lost or damaged, each in History. None touches stock: borrowed
 * goods are never in it (Q2a). Each takes the record's row locked first,
 * so two saves sent at once read one another's work.
 */
@Injectable()
export class BorrowedCorrectionsService {
  private readonly logger = new Logger(BorrowedCorrectionsService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * Edit… while borrowed (S19a): while nothing stands given back or lost,
   * whose, why, the condition, their reference, the contact, the note and
   * the lines, held to a record's rules where they can tell; after that,
   * the contact, their reference and the note alone, anything else refused
   * saying what to undo first. A line sent with its id is changed in
   * place, so what its undone parts name stays. Closed or cancelled, it is
   * refused.
   */
  async update(
    borrowedRecordId: string,
    input: UpdateBorrowedRecordDto,
  ): Promise<void> {
    const changed = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        // A holder's place first, as every route that takes a place refuses
        // it before anything else is read (R1, F57).
        if (input.lines) {
          await refuseHolderPlaces(
            tx,
            organizationId,
            input.lines.map((line) => line.locationId),
          );
        }
        const row = await lockRecord(tx, organizationId, borrowedRecordId);
        if (row.status !== 'borrowed') throw notBorrowed(row);

        const settled = await standingOutcome(tx, organizationId, row.id);
        if (
          settled &&
          (input.partnerId !== undefined ||
            input.purpose !== undefined ||
            input.conditionOnArrival !== undefined ||
            input.lines !== undefined)
        ) {
          throw new ConflictException(
            t(
              {
                id: 'loans.borrowed.settledChange',
                defaultMessage:
                  '{outcome, select, lost_or_damaged {Something on {record} is recorded lost or damaged here} other {Something has been given back on {record}}}, so only the contact, their reference and the note can change. Undo it first to change the rest.',
              },
              { record: row.number, outcome: settled },
            ),
          );
        }

        const purpose = input.purpose ?? row.purpose;
        const note = input.note !== undefined ? input.note || null : row.note;
        if (purpose === 'other' && !note) {
          throw new BadRequestException(
            t({
              id: 'loans.borrowed.otherNeedsNote',
              defaultMessage:
                'Why is Other, so the note needs to say why the goods are here.',
            }),
          );
        }
        if (
          input.partnerId !== undefined &&
          input.partnerId !== row.partnerId
        ) {
          await assertOwner(tx, organizationId, input.partnerId);
        }

        const before = input.lines
          ? await itemsOf(tx, organizationId, row.id)
          : null;
        if (input.lines) {
          await replaceLines(tx, organizationId, row.id, input.lines);
        }

        await tx
          .update(borrowedRecords)
          .set({
            partnerId: input.partnerId ?? row.partnerId,
            purpose,
            contact:
              input.contact !== undefined ? input.contact || null : row.contact,
            theirReference:
              input.theirReference !== undefined
                ? input.theirReference || null
                : row.theirReference,
            conditionOnArrival:
              input.conditionOnArrival !== undefined
                ? input.conditionOnArrival || null
                : row.conditionOnArrival,
            note,
          })
          .where(
            and(
              eq(borrowedRecords.organizationId, organizationId),
              eq(borrowedRecords.id, row.id),
            ),
          );

        return {
          row,
          items: before && {
            from: before,
            to: await itemsOf(tx, organizationId, row.id),
          },
        };
      },
    );

    // What it held, in the shape it is sent (ADR-018): the condition, the
    // note and the contact stay out; the lines as items, the code or the
    // words and how many, as Record names them.
    recordPrevious({
      partnerId: changed.row.partnerId,
      purpose: changed.row.purpose,
      // None, as Edit sends it, cleared: the same to a person (S62a, as
      // the lent side's C1).
      theirReference:
        changed.row.theirReference ?? (input.theirReference === '' ? '' : null),
    });
    if (changed.items) recordContext({ items: changed.items });
    this.logger.log(`Borrowed record ${changed.row.number} changed`);
  }

  /**
   * Move the day… (R7 as R6, E8; S19a): the new day to give back, today or
   * later in the organization's days and not the day it has, kept with why
   * and counted on the list. Closed or cancelled, it is refused.
   */
  async moveDay(
    borrowedRecordId: string,
    input: MoveGiveBackDayDto,
    actorId: string,
  ): Promise<void> {
    const row = await this.tenantDb.transaction(async (tx, organizationId) => {
      const row = await lockRecord(tx, organizationId, borrowedRecordId);
      if (row.status !== 'borrowed') throw notBorrowed(row);
      if (input.giveBackBy < (await todayOf(tx, organizationId))) {
        throw new BadRequestException(
          t({
            id: 'loans.dayPast',
            defaultMessage: 'Choose today or a later day.',
          }),
        );
      }
      if (input.giveBackBy === row.giveBackBy) {
        throw new BadRequestException(
          t(
            {
              id: 'loans.borrowed.moveDay.sameDay',
              defaultMessage:
                '{number} is already to give back by {day}. Choose another day.',
            },
            { number: row.number, day: calendarDay(row.giveBackBy) },
          ),
        );
      }

      await tx.insert(borrowedRecordDayMoves).values({
        organizationId,
        borrowedRecordId: row.id,
        fromDay: row.giveBackBy,
        toDay: input.giveBackBy,
        reason: input.reason,
        movedBy: actorId,
      });
      await tx
        .update(borrowedRecords)
        .set({ giveBackBy: input.giveBackBy })
        .where(
          and(
            eq(borrowedRecords.organizationId, organizationId),
            eq(borrowedRecords.id, row.id),
          ),
        );
      return row;
    });

    recordPrevious({ giveBackBy: row.giveBackBy });
    this.logger.log(`Borrowed record ${row.number} day moved`);
  }

  /**
   * Cancel record… (S19a): recorded by mistake, so it stays on record,
   * marked cancelled, with why. Only while nothing stands given back or
   * lost: after that, refused, saying to undo it first.
   */
  async cancel(
    borrowedRecordId: string,
    input: CancelBorrowedRecordDto,
    actorId: string,
  ): Promise<void> {
    const row = await this.tenantDb.transaction(async (tx, organizationId) => {
      const row = await lockRecord(tx, organizationId, borrowedRecordId);
      if (row.status === 'cancelled') {
        throw new ConflictException(
          t(
            {
              id: 'loans.borrowed.alreadyCancelled',
              defaultMessage: '{number} is already cancelled.',
            },
            { number: row.number },
          ),
        );
      }
      const settled = await standingOutcome(tx, organizationId, row.id);
      if (settled) {
        throw new ConflictException(
          t(
            {
              id: 'loans.borrowed.settledCancel',
              defaultMessage:
                '{outcome, select, lost_or_damaged {Something on {record} is recorded lost or damaged here. Undo it first.} other {Something has been given back on {record}. Undo it first.}}',
            },
            { record: row.number, outcome: settled },
          ),
        );
      }

      await tx
        .update(borrowedRecords)
        .set({
          status: 'cancelled',
          cancelledAt: new Date(),
          cancelledBy: actorId,
          cancelReason: input.reason,
        })
        .where(
          and(
            eq(borrowedRecords.organizationId, organizationId),
            eq(borrowedRecords.id, row.id),
          ),
        );
      return row;
    });

    // Why stays on the record, out of the payload (ADR-018).
    this.logger.log(`Borrowed record ${row.number} cancelled`);
  }

  /**
   * Undo the last give-back (S19a): the one the page showed, and only
   * while it is the last standing, so a give-back recorded after it is
   * never left counting on one undone; its goods are here again, and a
   * closed record is borrowed again.
   */
  async undoGiveBack(
    borrowedRecordId: string,
    input: UndoSettlementDto,
    actorId: string,
  ): Promise<void> {
    await this.undo(borrowedRecordId, input, actorId, 'given_back');
  }

  /**
   * Undo lost or damaged (S19a): the part the page showed, while it
   * stands; its goods are here again, and a closed record is borrowed
   * again.
   */
  async undoLostOrDamaged(
    borrowedRecordId: string,
    input: UndoSettlementDto,
    actorId: string,
  ): Promise<void> {
    await this.undo(borrowedRecordId, input, actorId, 'lost_or_damaged');
  }

  private async undo(
    borrowedRecordId: string,
    input: UndoSettlementDto,
    actorId: string,
    outcome: BorrowedOutcome,
  ): Promise<void> {
    const undone = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const row = await lockRecord(tx, organizationId, borrowedRecordId);
        const standing = await standingOf(tx, organizationId, row.id, outcome);
        if (!standing.some((one) => one.id === input.settlementId)) {
          throw noneToUndo(row, outcome, standing.length > 0);
        }
        // A give-back only while it is the last: the parts after it were
        // counted against what it had sent home (as Undo the last
        // take-back is, R4).
        if (outcome === 'given_back' && standing[0].id !== input.settlementId) {
          throw new ConflictException(
            t(
              {
                id: 'loans.borrowed.undoGiveBack.notLast',
                defaultMessage:
                  'That give-back is no longer the last on {number}, so it was not undone. Open the record again to see the last one.',
              },
              { number: row.number },
            ),
          );
        }

        await tx
          .update(borrowedRecordSettlements)
          .set({
            undoneAt: new Date(),
            undoneBy: actorId,
            undoReason: input.reason,
          })
          .where(
            and(
              eq(borrowedRecordSettlements.organizationId, organizationId),
              eq(borrowedRecordSettlements.id, input.settlementId),
            ),
          );
        const reopened = row.status === 'closed';
        if (reopened) {
          await tx
            .update(borrowedRecords)
            .set({ status: 'borrowed' })
            .where(
              and(
                eq(borrowedRecords.organizationId, organizationId),
                eq(borrowedRecords.id, row.id),
              ),
            );
        }
        return {
          row,
          reopened,
          items: await settledItems(tx, organizationId, input.settlementId),
        };
      },
    );

    // What is here again, for History; why stays on the part, never in
    // the audit payload (ADR-018).
    recordContext({
      items: undone.items,
      ...(undone.reopened ? { reopened: true } : {}),
    });
    this.logger.log(`Borrowed record ${undone.row.number} ${outcome} undone`);
  }
}

/** The record, locked for a save; another organization's is not found. */
async function lockRecord(
  tx: Transaction,
  organizationId: string,
  borrowedRecordId: string,
): Promise<Locked> {
  const [row] = await tx
    .select()
    .from(borrowedRecords)
    .where(
      and(
        eq(borrowedRecords.organizationId, organizationId),
        eq(borrowedRecords.id, borrowedRecordId),
      ),
    )
    .for('update');
  if (!row) throw new NotFoundException(NO_SUCH_BORROWED());
  return row;
}

/**
 * The parts of a record of one outcome still standing, the last first: a
 * UUIDv7's order is its time's (ADR-010).
 */
async function standingOf(
  tx: Transaction,
  organizationId: string,
  borrowedRecordId: string,
  outcome?: BorrowedOutcome,
): Promise<Standing[]> {
  const { rows } = await tx.execute<Standing>(sql`
    select st.id, st.outcome
    from borrowed_record_settlements st
    where st.organization_id = ${organizationId}::uuid
      and st.borrowed_record_id = ${borrowedRecordId}::uuid
      and st.undone_at is null
      ${outcome ? sql`and st.outcome = ${outcome}` : sql``}
    order by st.id desc
  `);
  return rows;
}

/**
 * Whether anything stands given back or lost on the record, and which, for
 * the words of a refusal: given back where any is, else lost or damaged;
 * null where nothing stands.
 */
async function standingOutcome(
  tx: Transaction,
  organizationId: string,
  borrowedRecordId: string,
): Promise<BorrowedOutcome | null> {
  const standing = await standingOf(tx, organizationId, borrowedRecordId);
  if (standing.length === 0) return null;
  return standing.some((one) => one.outcome === 'given_back')
    ? 'given_back'
    : 'lost_or_damaged';
}

/** Nothing of that outcome to undo, or that one undone already. */
function noneToUndo(
  row: Locked,
  outcome: BorrowedOutcome,
  others: boolean,
): ConflictException {
  return new ConflictException(
    outcome === 'given_back'
      ? t(
          {
            id: 'loans.borrowed.undoGiveBack.none',
            defaultMessage:
              '{others, select, yes {That give-back is already undone, or is not on {number}. Open the record again to see the last one.} other {{number} has no give-back to undo. Give back… records what goes back.}}',
          },
          { number: row.number, others: others ? 'yes' : 'no' },
        )
      : t(
          {
            id: 'loans.borrowed.undoLost.none',
            defaultMessage:
              '{others, select, yes {That part is already undone, or is not on {number}. Open the record again to see what is recorded lost or damaged.} other {{number} has nothing lost or damaged to undo.}}',
          },
          { number: row.number, others: others ? 'yes' : 'no' },
        ),
  );
}

/**
 * Lines as Edit… sends them (S19a), a holder's place already refused: each
 * checked as a record's line is, places of our own; a line with its id one
 * of this record's (400). Those kept, their item or words the same, are
 * changed in place; those left out removed, the rest added, a line sent
 * with its id and another item or other words among them, as the lent
 * side does (2nd 5, C3); one removed that an undone part names is refused
 * (409, review 2), so History never names another item.
 */
async function replaceLines(
  tx: Transaction,
  organizationId: string,
  borrowedRecordId: string,
  input: NonNullable<UpdateBorrowedRecordDto['lines']>,
): Promise<void> {
  await assertOwnPlaces(
    tx,
    organizationId,
    input.map((line) => line.locationId),
  );
  const lines = await checkedLines(tx, organizationId, input);

  const existing = await tx
    .select({
      id: borrowedRecordLines.id,
      variantId: borrowedRecordLines.variantId,
      sku: borrowedRecordLines.sku,
      description: borrowedRecordLines.description,
    })
    .from(borrowedRecordLines)
    .where(
      and(
        eq(borrowedRecordLines.organizationId, organizationId),
        eq(borrowedRecordLines.borrowedRecordId, borrowedRecordId),
      ),
    );
  const ours = new Set(existing.map((line) => line.id));
  const sent = input.flatMap((line) => (line.id ? [line.id] : []));
  if (sent.some((id) => !ours.has(id)) || new Set(sent).size !== sent.length) {
    throw new BadRequestException(
      t({
        id: 'loans.borrowed.suchLine',
        defaultMessage:
          'That line is not on this borrowed record. Open the record again.',
      }),
    );
  }

  // A line sent with its id is kept only with its own item or words.
  const sameItem = (index: number) => {
    const was = existing.find((one) => one.id === input[index].id)!;
    return (
      was.variantId === lines[index].variantId &&
      was.description === lines[index].description
    );
  };
  const keptAt = lines.map(
    (_line, index) => Boolean(input[index].id) && sameItem(index),
  );
  const kept = input.flatMap((line, index) =>
    keptAt[index] ? [line.id!] : [],
  );

  // A line left out that an undone give-back or loss names stays, so
  // History keeps it (review 2).
  await refuseLinesWithParts(
    tx,
    organizationId,
    existing
      .filter((line) => !kept.includes(line.id))
      .map((line) => ({ id: line.id, item: line.sku ?? line.description! })),
    sql`(
      select sl.borrowed_record_line_id
      from borrowed_record_settlement_lines sl
      where sl.organization_id = ${organizationId}::uuid
    )`,
  );
  await tx
    .delete(borrowedRecordLines)
    .where(
      and(
        eq(borrowedRecordLines.organizationId, organizationId),
        eq(borrowedRecordLines.borrowedRecordId, borrowedRecordId),
        ...(kept.length ? [notInArray(borrowedRecordLines.id, kept)] : []),
      ),
    );
  const added: (typeof borrowedRecordLines.$inferInsert)[] = [];
  for (const [index, line] of lines.entries()) {
    const id = input[index].id;
    if (!id || !keptAt[index]) {
      added.push({ organizationId, borrowedRecordId, ...line });
      continue;
    }
    await tx
      .update(borrowedRecordLines)
      .set(line)
      .where(
        and(
          eq(borrowedRecordLines.organizationId, organizationId),
          eq(borrowedRecordLines.id, id),
        ),
      );
  }
  if (added.length) await tx.insert(borrowedRecordLines).values(added);
}

/** A record's lines as History names them: the code or the words, how many. */
async function itemsOf(
  tx: Transaction,
  organizationId: string,
  borrowedRecordId: string,
): Promise<string[]> {
  const rows = await tx
    .select({
      sku: borrowedRecordLines.sku,
      description: borrowedRecordLines.description,
      quantity: borrowedRecordLines.quantity,
    })
    .from(borrowedRecordLines)
    .where(
      and(
        eq(borrowedRecordLines.organizationId, organizationId),
        eq(borrowedRecordLines.borrowedRecordId, borrowedRecordId),
      ),
    )
    .orderBy(borrowedRecordLines.id);
  return rows.map(
    (line) =>
      `${line.sku ?? line.description} ${readableQuantity(line.quantity)}`,
  );
}

/** What a part settled, as History names it. */
async function settledItems(
  tx: Transaction,
  organizationId: string,
  settlementId: string,
): Promise<string[]> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{ said: string; quantity: string }>(sql`
    select coalesce(l.sku, l.description) as said,
      sl.quantity::text as quantity
    from borrowed_record_settlement_lines sl
    join borrowed_record_lines l
      on l.id = sl.borrowed_record_line_id
      and l.organization_id = ${org}
    where sl.organization_id = ${org}
      and sl.settlement_id = ${settlementId}::uuid
    order by l.id
  `);
  return rows.map((row) => `${row.said} ${readableQuantity(row.quantity)}`);
}
