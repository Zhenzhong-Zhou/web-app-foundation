import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { CLOSE_UNDONE } from '../../common/movement-reasons';
import { readableQuantity } from '../../common/readable-quantity';
import { recordContext } from '../../core/audit/audit-context';
import type { Transaction } from '../../database/database.module';
import { isUniqueViolation } from '../../database/errors';
import { lentRecordCloseLots, lentRecordCloses } from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { holderPlace } from '../locations/holder-places';
import { inVariantOrder } from '../stock/availability';
import { keepCodeFacts, lockCodes } from '../stock/code-facts';
import { StockService } from '../stock/stock.service';
import { atLine } from './at-line';
import type { CloseDto, ClosePileDto, UndoCloseDto } from './dto/close.dto';
import { type Locked, lockRecord } from './hand-over.service';
import { kindOnRow } from './loans-only';
import {
  linesOf,
  lotNotLent,
  nothingWithThem,
  overWithThem,
  type RecordLine,
  setStatus,
} from './record-piles';

/** A pile sent, held to its line. */
type Pile = ClosePileDto & { line: RecordLine };

/**
 * Close what will not come back, and its undo (ADR-099, R5; S13a): a
 * record never stays open on goods that are gone. Each pile leaves the
 * place that stands for the holder, at its pool's cost (ADR-048), naming
 * the record: lost or damaged as a correction with that detail and what
 * happened, as Correct the count writes one; handed out as a sample, as
 * Send a sample writes one, its recipient the holder, read through the
 * record, never named on the movement (F54). The record closes itself at
 * none still with them.
 *
 * Its undo brings each back to the holder's place, one movement for each
 * the close made, naming it in `reverses_movement_id`, so it comes back at
 * the value that left with every late cost since (valuation.ts,
 * shippedAt), never matched by the order of times (#825's 31).
 * `stock.adjust`, the right that corrects a count.
 */
@Injectable()
export class CloseService {
  private readonly logger = new Logger(CloseService.name);

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly stock: StockService,
  ) {}

  /**
   * Close (R5): each pile out of the holder's place. The record's row is
   * locked first (E7), then the codes', then what is still with them is
   * read, so a close and a take-back sent at once never count the same
   * unit twice.
   *
   * Refused before anything moves: a record not lent (409); a line not on
   * it, a lot not one it lent of the line's item, or lost or damaged with
   * nothing said of what happened (400); more than is still with them of a
   * lot or an item, saying how many are (409).
   *
   * Its lock, read and piles are a copy of TakeBackService.takeBack's, kept so
   * (review 52): each writes its own movement and record. Extracted with the
   * loans' other copies, filed for branch 4.
   */
  async close(
    lentRecordId: string,
    input: CloseDto,
    actorId: string,
  ): Promise<void> {
    const done = await this.tenantDb.transaction(async (tx, organizationId) => {
      const row = await lockRecord(tx, organizationId, lentRecordId);
      if (row.status !== 'lent') throw notLent(row);

      const lines = await linesOf(tx, organizationId, row.id);
      const piles = input.piles.map((pile) => heldToLine(row, lines, pile));

      // The codes' locks before what is with them is read (ADR-095, 11a):
      // a start of lot tracking waits, or has written its lot onto the
      // record (S2a).
      const codes = [...new Set(piles.map((pile) => pile.line.variantId))];
      await lockCodes(tx, organizationId, codes);
      await assertLotsLent(tx, organizationId, row, piles);
      await assertWithThem(tx, organizationId, row, piles);

      const holder = await holderPlace(tx, organizationId, row.partnerId);
      const [close] = await tx
        .insert(lentRecordCloses)
        .values({ organizationId, lentRecordId: row.id, closedBy: actorId })
        .returning({ id: lentRecordCloses.id });

      for (const pile of inVariantOrder(piles, (one) => one.line.variantId)) {
        const movement = await this.stock.recordWithin(
          tx,
          organizationId,
          {
            variantId: pile.line.variantId,
            lotId: pile.lotId ?? null,
            fromLocationId: holder,
            quantity: pile.quantity,
            ...(pile.outcome === 'handed_out'
              ? { reason: 'sample' as const }
              : { reason: 'adjustment' as const, reasonDetail: pile.outcome }),
            // The record, never the partner (F54): its holder is read
            // through it, by a lot's trace and Movements alike.
            referenceType: 'lent_record',
            referenceId: row.id,
            note: pile.note || null,
            byRecord: true,
          },
          actorId,
        );
        await tx.insert(lentRecordCloseLots).values({
          organizationId,
          closeId: close.id,
          lentRecordLineId: pile.line.id,
          lotId: pile.lotId ?? null,
          outcome: pile.outcome,
          note: pile.note || null,
          movementId: movement.id,
          quantity: pile.quantity,
        });
      }

      // At none still with them, the record closes itself (R5).
      const closed = await nothingWithThem(tx, organizationId, row.id);
      if (closed) await setStatus(tx, organizationId, row.id, 'closed');

      await keepCodeFacts(tx, organizationId, codes);
      return { row, piles, closed };
    });

    // What will not come back, by how it ended, for History, as lists the
    // reader's language joins; what happened stays on the record and the
    // movement, never in the audit payload (ADR-018).
    const said = (piles: Pile[]) =>
      piles.map(
        (pile) => `${pile.line.sku} ${readableQuantity(pile.quantity)}`,
      );
    const ended = (outcome: Pile['outcome']) =>
      done.piles.filter((pile) => pile.outcome === outcome);
    const lost = ended('lost');
    const damaged = ended('damaged');
    const handedOut = ended('handed_out');
    recordContext({
      ...kindOnRow(done.row),
      items: said(done.piles),
      ...(lost.length ? { lost: said(lost) } : {}),
      ...(damaged.length ? { damaged: said(damaged) } : {}),
      ...(handedOut.length ? { handedOut: said(handedOut) } : {}),
      ...(done.closed ? { closed: true } : {}),
    });
    this.logger.log(`Lent record ${done.row.number} goods closed`);
  }

  /**
   * Undo a close (R5; S13a): what it took, back at the holder's place.
   * For each movement the close made, read by its id from what it took,
   * an adjustment into the holder's place that names the record and the
   * movement it reverses: the same item, lot and quantity, the places
   * swapped, at the value that left. Stock that left with no lot before
   * its code's lot tracking started comes back so, then into the start
   * lot, at the holder's place (`fromBefore`). A record the close closed
   * is lent again; the close is kept, with who undid it, when and why.
   *
   * Refused where the close named is undone or not the record's. Two
   * undos sent at once: the record's lock holds the second until the
   * first commits, which it then finds undone; the unique index on
   * `reverses_movement_id` holds it where anything ever got past that.
   */
  async undo(
    lentRecordId: string,
    input: UndoCloseDto,
    actorId: string,
  ): Promise<void> {
    let undone: { row: Locked; moved: Closed[]; reopened: boolean };
    // The record's kind, for the refusal of an undo that lost the race.
    let kind: Locked['kind'] = 'loan';
    try {
      undone = await this.tenantDb.transaction(async (tx, organizationId) => {
        const row = await lockRecord(tx, organizationId, lentRecordId);
        kind = row.kind;
        if (!(await standing(tx, organizationId, row.id, input.closeId))) {
          throw noneToUndo(row);
        }

        // The codes' locks before the movements are read: Start tracking
        // lots writes its lot onto the close under the same lock (S2a).
        const codes = await codesOf(tx, organizationId, input.closeId);
        await lockCodes(tx, organizationId, codes);
        const moved = await closedBy(tx, organizationId, input.closeId);

        for (const movement of inVariantOrder(moved, (one) => one.variant_id)) {
          await this.stock.recordWithin(
            tx,
            organizationId,
            {
              variantId: movement.variant_id,
              lotId: movement.lot_id,
              fromBefore: movement.lot_id === null,
              toLocationId: movement.from_location_id,
              quantity: movement.quantity,
              reason: 'adjustment',
              reasonDetail: CLOSE_UNDONE,
              referenceType: 'lent_record',
              referenceId: row.id,
              note: input.reason,
              byRecord: true,
              reversesMovementId: movement.id,
            },
            actorId,
          );
        }

        await tx
          .update(lentRecordCloses)
          .set({
            undoneAt: new Date(),
            undoneBy: actorId,
            undoReason: input.reason,
          })
          .where(
            and(
              eq(lentRecordCloses.organizationId, organizationId),
              eq(lentRecordCloses.id, input.closeId),
            ),
          );
        const reopened = row.status === 'closed';
        if (reopened) await setStatus(tx, organizationId, row.id, 'lent');

        await keepCodeFacts(tx, organizationId, codes);
        return { row, moved, reopened };
      });
    } catch (error) {
      if (isUniqueViolation(error, 'stock_movements_reverses_movement_key')) {
        throw alreadyUndone(kind);
      }
      throw error;
    }

    // What came back to the holder's place, for History; the reason stays
    // on the close, never in the audit payload (ADR-018).
    recordContext({
      ...kindOnRow(undone.row),
      items: undone.moved.map(
        (movement) => `${movement.sku} ${readableQuantity(movement.quantity)}`,
      ),
      ...(undone.reopened ? { reopened: true } : {}),
    });
    this.logger.log(`Lent record ${undone.row.number} close undone`);
  }
}

/** Why a record in this status has nothing to close. */
function notLent(row: Locked) {
  return new ConflictException(
    t(
      {
        id: 'loans.close.notLent',
        defaultMessage:
          '{status, select, to_hand_over {{number} has not been handed over yet, so nothing is with them to close.} closed {Nothing on {number} is still with them, so there is nothing to close.} other {{number} is cancelled, so nothing on it was handed over.}}',
      },
      { number: row.number, status: row.status },
    ),
  );
}

function noneToUndo(row: Locked) {
  return new ConflictException(
    t(
      {
        id: 'loans.undoClose.none',
        defaultMessage:
          '{kind, select, consignment {That close is already undone, or is not on {number}. Open the record again to see its closes.} other {That close is already undone, or is not on {number}. Open the record again to see its closes.}}',
      },
      { kind: row.kind, number: row.number },
    ),
  );
}

/** Two undos of one close that got past the record's lock (S13a). */
function alreadyUndone(kind: Locked['kind']) {
  return new ConflictException(
    t(
      {
        id: 'loans.undoClose.alreadyUndone',
        defaultMessage:
          '{kind, select, consignment {That close was undone meanwhile. Open the record again to see its closes.} other {That close was undone meanwhile. Open the record again to see its closes.}}',
      },
      { kind },
    ),
  );
}

/**
 * A pile held to the record (400): a line of it, and lost or damaged with
 * what happened, as Correct the count asks.
 */
function heldToLine(
  row: Locked,
  lines: RecordLine[],
  pile: ClosePileDto,
): Pile {
  const line = lines.find((one) => one.id === pile.lineId);
  if (!line) {
    throw new BadRequestException(
      t(
        {
          id: 'loans.close.notOnRecord',
          defaultMessage:
            '{kind, select, consignment {A line closed is not on {number}. Open the record again and close from its lines.} other {A line closed is not on {number}. Open the record again and close from its lines.}}',
        },
        { kind: row.kind, number: row.number },
      ),
    );
  }
  if (pile.outcome !== 'handed_out' && !pile.note) {
    throw new BadRequestException(
      atLine(
        t(
          {
            id: 'loans.close.noteNeeded',
            defaultMessage:
              'Say what happened to the {outcome, select, lost {lost} other {damaged}} {sku}.',
          },
          { sku: line.sku, outcome: pile.outcome },
        ),
        line.id,
        pile.lotId,
      ),
    );
  }
  return { ...pile, line };
}

/**
 * Each pile's lot, one the record lent of its line's item, or none for an
 * item without lots (400).
 */
async function assertLotsLent(
  tx: Transaction,
  organizationId: string,
  row: Locked,
  piles: Pile[],
): Promise<void> {
  const pile = await lotNotLent(tx, organizationId, row.id, piles);
  if (!pile) return;
  throw new BadRequestException(
    atLine(
      t(
        {
          id: 'loans.close.lotOfLine',
          defaultMessage:
            '{kind, select, consignment {{tracked, select, yes {Say which lot of {sku} will not come back: one of those {number} handed over.} other {{sku} has no lots, so close it without one.}}} other {{tracked, select, yes {Say which lot of {sku} will not come back: one of those {number} lent.} other {{sku} has no lots, so close it without one.}}}}',
        },
        {
          kind: row.kind,
          sku: pile.line.sku,
          number: row.number,
          tracked: pile.line.tracksLots ? 'yes' : 'no',
        },
      ),
      pile.line.id,
      pile.lotId,
    ),
  );
}

/**
 * No more of a lot, or of an item without lots, than is still with them
 * (R5), refused at that line, saying how many are.
 */
async function assertWithThem(
  tx: Transaction,
  organizationId: string,
  row: Locked,
  piles: Pile[],
): Promise<void> {
  const over = await overWithThem(tx, organizationId, row.id, piles);
  if (!over) return;
  const count = readableQuantity(over.still);
  throw new ConflictException(
    atLine(
      t(
        {
          id: 'loans.close.moreThanWithThem',
          defaultMessage:
            'Only {count} of {tracked, select, yes {lot {lot}} other {{sku}}} {count, select, 1 {is} other {are}} still with them. Close no more than that.',
        },
        {
          count,
          sku: over.sku,
          lot: over.lot_code ?? '',
          tracked: over.lot_code ? 'yes' : 'no',
        },
      ),
      over.line_id,
      over.lot_id,
    ),
  );
}

/** Whether the close named is the record's and still standing. */
async function standing(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  closeId: string,
): Promise<boolean> {
  const { rows } = await tx.execute(sql`
    select 1
    from lent_record_closes c
    where c.organization_id = ${organizationId}::uuid
      and c.lent_record_id = ${lentRecordId}::uuid
      and c.id = ${closeId}::uuid
      and c.undone_at is null
  `);
  return rows.length > 0;
}

/** The codes a close took, for their locks. */
async function codesOf(
  tx: Transaction,
  organizationId: string,
  closeId: string,
): Promise<string[]> {
  const { rows } = await tx.execute<{ variant_id: string }>(sql`
    select distinct l.variant_id
    from lent_record_close_lots cl
    join lent_record_lines l
      on l.id = cl.lent_record_line_id
      and l.organization_id = ${organizationId}::uuid
    where cl.organization_id = ${organizationId}::uuid
      and cl.close_id = ${closeId}::uuid
  `);
  return rows.map((row) => row.variant_id);
}

/** A movement a close made, as its undo reverses it. */
type Closed = {
  id: string;
  variant_id: string;
  sku: string;
  lot_id: string | null;
  from_location_id: string;
  quantity: string;
};

/**
 * The movements a close made, read by their ids from what it took: the
 * ones its undo reverses, each in the lot it left with, none for stock
 * that left before its code's lot tracking started.
 */
async function closedBy(
  tx: Transaction,
  organizationId: string,
  closeId: string,
): Promise<Closed[]> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<Closed>(sql`
    select sm.id, sm.variant_id, sm.sku, sm.lot_id, sm.from_location_id,
      sm.quantity::text as quantity
    from lent_record_close_lots cl
    join stock_movements sm
      on sm.id = cl.movement_id
      and sm.organization_id = ${org}
    where cl.organization_id = ${org}
      and cl.close_id = ${closeId}::uuid
    order by sm.variant_id, sm.id
  `);
  return rows;
}
