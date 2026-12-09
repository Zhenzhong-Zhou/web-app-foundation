import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { TAKE_BACK_UNDONE } from '../../common/movement-reasons';
import { readableQuantity } from '../../common/readable-quantity';
import { recordContext } from '../../core/audit/audit-context';
import type { Transaction } from '../../database/database.module';
import {
  lentRecords,
  lentRecordTakeBackLots,
  lentRecordTakeBacks,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { holderPlace, refuseHolderPlaces } from '../locations/holder-places';
import { inVariantOrder } from '../stock/availability';
import { keepCodeFacts, lockCodes } from '../stock/code-facts';
import { placeNamed, shelfShort } from '../stock/shelves-taken';
import { StockService } from '../stock/stock.service';
import type {
  TakeBackDto,
  TakeBackPileDto,
  UndoTakeBackDto,
} from './dto/take-back.dto';
import { assertOwnPlaces, type Locked, lockRecord } from './hand-over.service';
import { recordLots } from './record-lots';

/** A record's line as Take back reads it. */
interface Line {
  id: string;
  variantId: string;
  sku: string;
  tracksLots: boolean;
}

/** A pile sent, held to its line. */
type Pile = TakeBackPileDto & { line: Line };

/**
 * Take back and its undo (ADR-099, R4, E1, E7, E11): goods come back on
 * several days, each take-back moving each lot from the place that stands
 * for the holder to the shelf named, as a transfer that names the record,
 * Good or Damaged with what is wrong; still with them is what left less
 * what is back, worked out (recordLots), and the record closes itself at
 * none. The last take-back can be undone, its goods to the holder's place
 * again by the movements it wrote, named by their ids (#825's 31). Moves
 * between places, so no value changes. `stock.move`, whoever moves stock.
 */
@Injectable()
export class TakeBackService {
  private readonly logger = new Logger(TakeBackService.name);

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly stock: StockService,
  ) {}

  /**
   * Take back (R4): each pile from the holder's place to its shelf, any
   * place of our own, one not available proposed for Damaged. The record's
   * row is locked first (E7), then the codes', then what is still with
   * them is read, so two take-backs sent at once, or a take-back and Start
   * tracking lots, never count the same unit twice nor miss a lot.
   *
   * Refused before anything moves: a shelf that is a holder's place, first
   * (R1); a record not lent (409); a line not on it, a lot not one it lent
   * of the line's item, or Damaged with nothing said of what is wrong
   * (400); more than is still with them of a lot or an item, saying how
   * many are (409).
   */
  async takeBack(
    lentRecordId: string,
    input: TakeBackDto,
    actorId: string,
  ): Promise<void> {
    const places = input.piles.map((pile) => pile.toLocationId);
    const done = await this.tenantDb.transaction(async (tx, organizationId) => {
      // Places sent in a body are checked first (ADR-099, R1).
      await refuseHolderPlaces(tx, organizationId, places);
      const row = await lockRecord(tx, organizationId, lentRecordId);
      if (row.status !== 'lent') throw notLent(row);
      await assertOwnPlaces(tx, organizationId, places);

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
      const [takeBack] = await tx
        .insert(lentRecordTakeBacks)
        .values({ organizationId, lentRecordId: row.id, takenBy: actorId })
        .returning({ id: lentRecordTakeBacks.id });

      for (const pile of inVariantOrder(piles, (one) => one.line.variantId)) {
        const movement = await this.stock.recordWithin(
          tx,
          organizationId,
          {
            variantId: pile.line.variantId,
            lotId: pile.lotId ?? null,
            fromLocationId: holder,
            toLocationId: pile.toLocationId,
            quantity: pile.quantity,
            reason: 'transfer',
            referenceType: 'lent_record',
            referenceId: row.id,
            note: pile.note || null,
            byRecord: true,
          },
          actorId,
        );
        await tx.insert(lentRecordTakeBackLots).values({
          organizationId,
          takeBackId: takeBack.id,
          lentRecordLineId: pile.line.id,
          lotId: pile.lotId ?? null,
          condition: pile.condition,
          note: pile.note || null,
          movementId: movement.id,
          quantity: pile.quantity,
        });
      }

      // At none still with them, the record closes itself (R4).
      const closed = await nothingWithThem(tx, organizationId, row.id);
      if (closed) await setStatus(tx, organizationId, row.id, 'closed');

      await keepCodeFacts(tx, organizationId, codes);
      return { row, piles, closed };
    });

    // What is back, and what of it is damaged, for History, as lists the
    // reader's language joins; what is wrong stays on the record, never in
    // the audit payload (ADR-018). Each shelf stays on Movements.
    const said = (piles: Pile[]) =>
      piles.map(
        (pile) => `${pile.line.sku} ${readableQuantity(pile.quantity)}`,
      );
    const damaged = done.piles.filter((pile) => pile.condition === 'damaged');
    recordContext({
      items: said(done.piles),
      ...(damaged.length ? { damaged: said(damaged) } : {}),
      ...(done.closed ? { closed: true } : {}),
    });
    this.logger.log(`Lent record ${done.row.number} taken back`);
  }

  /**
   * Undo the last take-back (R4, E11): a wrong number recorded, so its
   * goods go to the holder's place again and the take-back is recorded
   * again. The take-back named must be the last one standing, so one
   * recorded meanwhile is never undone by mistake. For each movement it
   * wrote, read by its id, never matched by the order of times (#825's
   * 31), a transfer that names the record back from the shelf to the
   * holder's place, in the lot the record now names, which Start tracking
   * lots may have written since (S2a); the reason as its note. A record
   * the take-back closed is lent again. The take-back is kept, with who
   * undid it, when and why.
   *
   * Refused where none stands, where the one named is not the last, or
   * where its shelf no longer holds what it put there, nothing moved.
   */
  async undo(
    lentRecordId: string,
    input: UndoTakeBackDto,
    actorId: string,
  ): Promise<void> {
    const undone = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const row = await lockRecord(tx, organizationId, lentRecordId);
        const last = await lastTakeBack(tx, organizationId, row.id);
        if (!last) throw noneToUndo(row);
        if (last !== input.takeBackId) throw notLast(row);

        // The codes' locks before the lots are read: Start tracking lots
        // writes its lot onto the take-back under the same lock (S2a).
        const codes = await codesOf(tx, organizationId, last);
        await lockCodes(tx, organizationId, codes);
        const moved = await takenBack(tx, organizationId, last);

        const short = await shelfShort(
          tx,
          organizationId,
          moved.map((movement) => ({
            variantId: movement.variant_id,
            sku: movement.sku,
            lotId: movement.lot_id,
            lotCode: movement.lot_code,
            locationId: movement.to_location_id,
            quantity: movement.quantity,
          })),
        );
        if (short) {
          throw new ConflictException(
            t(
              {
                id: 'loans.undoTakeBack.shelfShort',
                defaultMessage:
                  '{place} holds {onHand} of {tracked, select, yes {lot {lot}} other {{sku}}} now, not the {quantity} this take-back put there. Move it back there first; nothing moved.',
              },
              {
                place: await placeNamed(tx, organizationId, short.location_id),
                onHand: readableQuantity(short.on_hand),
                sku: short.sku,
                lot: short.lot_code ?? '',
                tracked: short.lot_code ? 'yes' : 'no',
                quantity: readableQuantity(short.quantity),
              },
            ),
          );
        }

        for (const movement of inVariantOrder(moved, (one) => one.variant_id)) {
          await this.stock.recordWithin(
            tx,
            organizationId,
            {
              variantId: movement.variant_id,
              lotId: movement.lot_id,
              fromLocationId: movement.to_location_id,
              toLocationId: movement.from_location_id,
              quantity: movement.quantity,
              reason: 'transfer',
              reasonDetail: TAKE_BACK_UNDONE,
              referenceType: 'lent_record',
              referenceId: row.id,
              note: input.reason,
              byRecord: true,
            },
            actorId,
          );
        }

        await tx
          .update(lentRecordTakeBacks)
          .set({
            undoneAt: new Date(),
            undoneBy: actorId,
            undoReason: input.reason,
          })
          .where(
            and(
              eq(lentRecordTakeBacks.organizationId, organizationId),
              eq(lentRecordTakeBacks.id, last),
            ),
          );
        const reopened = row.status === 'closed';
        if (reopened) await setStatus(tx, organizationId, row.id, 'lent');

        await keepCodeFacts(tx, organizationId, codes);
        return { row, moved, reopened };
      },
    );

    // What went to the holder again, for History; the reason stays on the
    // take-back, never in the audit payload (ADR-018).
    recordContext({
      items: undone.moved.map(
        (movement) => `${movement.sku} ${readableQuantity(movement.quantity)}`,
      ),
      ...(undone.reopened ? { reopened: true } : {}),
    });
    this.logger.log(`Lent record ${undone.row.number} take-back undone`);
  }
}

/** Why a record in this status has nothing to take back. */
function notLent(row: Locked) {
  return new ConflictException(
    t(
      {
        id: 'loans.takeBack.notLent',
        defaultMessage:
          '{status, select, to_hand_over {{number} has not been handed over yet, so nothing is with them to take back.} closed {Nothing on {number} is still with them, so there is nothing to take back.} other {{number} is cancelled, so nothing on it was handed over.}}',
      },
      { number: row.number, status: row.status },
    ),
  );
}

function noneToUndo(row: Locked) {
  return new ConflictException(
    t(
      {
        id: 'loans.undoTakeBack.none',
        defaultMessage:
          '{number} has no take-back to undo. Take back… records what is back.',
      },
      { number: row.number },
    ),
  );
}

function notLast(row: Locked) {
  return new ConflictException(
    t(
      {
        id: 'loans.undoTakeBack.notLast',
        defaultMessage:
          'That take-back is no longer the last on {number}, so it was not undone. Open the record again to see the last one.',
      },
      { number: row.number },
    ),
  );
}

/** A record's lines, each with whether its item moves by lot. */
async function linesOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<Line[]> {
  const { rows } = await tx.execute<{
    id: string;
    variant_id: string;
    sku: string;
    tracks_lots: boolean;
  }>(sql`
    select l.id, l.variant_id, l.sku, v.tracks_lots
    from lent_record_lines l
    join product_variants v
      on v.id = l.variant_id
      and v.organization_id = l.organization_id
    where l.organization_id = ${organizationId}::uuid
      and l.lent_record_id = ${lentRecordId}::uuid
    order by l.id
  `);
  return rows.map((row) => ({
    id: row.id,
    variantId: row.variant_id,
    sku: row.sku,
    tracksLots: row.tracks_lots,
  }));
}

/**
 * A pile held to the record (400): a line of it, and Damaged with what is
 * wrong (E1).
 */
function heldToLine(row: Locked, lines: Line[], pile: TakeBackPileDto): Pile {
  const line = lines.find((one) => one.id === pile.lineId);
  if (!line) {
    throw new BadRequestException(
      t(
        {
          id: 'loans.takeBack.notOnRecord',
          defaultMessage:
            'A line taken back is not on {number}. Open the record again and take back from its lines.',
        },
        { number: row.number },
      ),
    );
  }
  if (pile.condition === 'damaged' && !pile.note) {
    throw new BadRequestException(
      t(
        {
          id: 'loans.takeBack.damagedNeedsNote',
          defaultMessage: 'Say what is wrong with the damaged {sku}.',
        },
        { sku: line.sku },
      ),
    );
  }
  return { ...pile, line };
}

/**
 * Each pile's lot, one the record lent of its line's item, or none for an
 * item without lots (400). Read after the codes' locks, so a lot that
 * Start tracking lots has just written onto the record counts.
 */
async function assertLotsLent(
  tx: Transaction,
  organizationId: string,
  row: Locked,
  piles: Pile[],
): Promise<void> {
  const { rows } = await tx.execute<{ line_id: string; lot_id: string }>(sql`
    select distinct f.line_id, f.lot_id
    from (${recordLots(organizationId, row.id)}) f
    where f.lot_id is not null
  `);
  for (const pile of piles) {
    const lent = pile.line.tracksLots
      ? rows.some(
          (one) => one.line_id === pile.line.id && one.lot_id === pile.lotId,
        )
      : !pile.lotId;
    if (lent) continue;
    throw new BadRequestException(
      t(
        {
          id: 'loans.takeBack.lotOfLine',
          defaultMessage:
            '{tracked, select, yes {Say which lot of {sku} is taken back: one of those {number} lent.} other {{sku} has no lots, so take it back without one.}}',
        },
        {
          sku: pile.line.sku,
          number: row.number,
          tracked: pile.line.tracksLots ? 'yes' : 'no',
        },
      ),
    );
  }
}

/**
 * No more of a lot, or of an item without lots, than is still with them
 * (R4), the piles of one summed, compared in SQL (ADR-025): refused at
 * that line, saying how many are.
 */
async function assertWithThem(
  tx: Transaction,
  organizationId: string,
  row: Locked,
  piles: Pile[],
): Promise<void> {
  const values = sql.join(
    piles.map(
      (pile) =>
        sql`(${pile.line.id}::uuid, ${pile.lotId ?? null}::uuid, ${pile.quantity}::numeric)`,
    ),
    sql`, `,
  );
  const { rows } = await tx.execute<{
    sku: string;
    lot_code: string | null;
    still: string;
  }>(sql`
    select l.sku, lt.code as lot_code,
      coalesce(f.still, 0)::numeric(18, 4)::text as still
    from (values ${values}) as p(line_id, lot_id, quantity)
    join lent_record_lines l
      on l.id = p.line_id
      and l.organization_id = ${organizationId}::uuid
    left join (${recordLots(organizationId, row.id)}) f
      on f.line_id = p.line_id
      and f.lot_id is not distinct from p.lot_id
    left join lots lt
      on lt.id = p.lot_id
      and lt.organization_id = ${organizationId}::uuid
    group by p.line_id, p.lot_id, l.sku, lt.code, f.still
    having sum(p.quantity) > coalesce(f.still, 0)
    order by l.sku, lt.code
    limit 1
  `);
  const [over] = rows;
  if (!over) return;
  const count = readableQuantity(over.still);
  throw new ConflictException(
    t(
      {
        id: 'loans.takeBack.moreThanWithThem',
        defaultMessage:
          'Only {count} of {tracked, select, yes {lot {lot}} other {{sku}}} {count, select, 1 {is} other {are}} still with them. Take back no more than that.',
      },
      {
        count,
        sku: over.sku,
        lot: over.lot_code ?? '',
        tracked: over.lot_code ? 'yes' : 'no',
      },
    ),
  );
}

/** Whether nothing of the record is still with them (R4). */
async function nothingWithThem(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<boolean> {
  const { rows } = await tx.execute<{ none: boolean }>(sql`
    select coalesce(sum(f.still), 0) = 0 as none
    from (${recordLots(organizationId, lentRecordId)}) f
  `);
  return rows[0].none;
}

async function setStatus(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  status: 'lent' | 'closed',
): Promise<void> {
  await tx
    .update(lentRecords)
    .set({ status })
    .where(
      and(
        eq(lentRecords.organizationId, organizationId),
        eq(lentRecords.id, lentRecordId),
      ),
    );
}

/** The record's last take-back still standing, by its id; null when none. */
async function lastTakeBack(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<string | null> {
  // A UUIDv7's order is its time's (ADR-010).
  const { rows } = await tx.execute<{ id: string }>(sql`
    select tb.id
    from lent_record_take_backs tb
    where tb.organization_id = ${organizationId}::uuid
      and tb.lent_record_id = ${lentRecordId}::uuid
      and tb.undone_at is null
    order by tb.id desc
    limit 1
  `);
  return rows[0]?.id ?? null;
}

/** The codes a take-back moved, for their locks. */
async function codesOf(
  tx: Transaction,
  organizationId: string,
  takeBackId: string,
): Promise<string[]> {
  const { rows } = await tx.execute<{ variant_id: string }>(sql`
    select distinct l.variant_id
    from lent_record_take_back_lots tl
    join lent_record_lines l
      on l.id = tl.lent_record_line_id
      and l.organization_id = ${organizationId}::uuid
    where tl.organization_id = ${organizationId}::uuid
      and tl.take_back_id = ${takeBackId}::uuid
  `);
  return rows.map((row) => row.variant_id);
}

/**
 * The movements a take-back wrote, read by their ids from what it brought
 * back: the ones its undo reverses, each in the lot the record names now.
 */
async function takenBack(
  tx: Transaction,
  organizationId: string,
  takeBackId: string,
) {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    id: string;
    variant_id: string;
    sku: string;
    lot_id: string | null;
    lot_code: string | null;
    from_location_id: string;
    to_location_id: string;
    quantity: string;
  }>(sql`
    select sm.id, sm.variant_id, sm.sku, tl.lot_id, lt.code as lot_code,
      sm.from_location_id, sm.to_location_id,
      sm.quantity::text as quantity
    from lent_record_take_back_lots tl
    join stock_movements sm
      on sm.id = tl.movement_id
      and sm.organization_id = ${org}
    left join lots lt
      on lt.id = tl.lot_id
      and lt.organization_id = ${org}
    where tl.organization_id = ${org}
      and tl.take_back_id = ${takeBackId}::uuid
    order by sm.variant_id, sm.id
  `);
  return rows;
}
