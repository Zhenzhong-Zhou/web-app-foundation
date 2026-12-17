import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, inArray, type SQL, sql } from 'drizzle-orm';

import { HAND_OVER_UNDONE, LENT } from '../../common/movement-reasons';
import { readableQuantity } from '../../common/readable-quantity';
import { recordContext, recordPrevious } from '../../core/audit/audit-context';
import { todayOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import { assertOwnIds } from '../../database/own-ids';
import {
  type LentRecordKind,
  lentRecordLines,
  lentRecordLots,
  lentRecords,
  lentRecordUndoneHandOvers,
  locations,
  partners,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { calendarDay, t } from '../../i18n/translate';
import { holderPlace } from '../locations/holder-places';
import { inVariantOrder } from '../stock/availability';
import { keepCodeFacts, lockCodes } from '../stock/code-facts';
import { placedLotCandidates, untrackedByPlace } from '../stock/lot-allocation';
import { notExpired } from '../stock/not-expired';
import { pickPlaces } from '../stock/pick-places';
import { placesSeen } from '../stock/place-paths';
import {
  freeOfHolds,
  heldInTheWay,
  issuedInTheWay,
  ordersShortOf,
  placeNamed,
  shelfShort,
  type ShelfTake,
} from '../stock/shelves-taken';
import { StockService } from '../stock/stock.service';
import { AVAILABLE, SET_APART } from '../stock/usable-stock';
import { atLine, atLineNamed } from './at-line';
import type {
  HandOverDetailsDto,
  HandOverDto,
  HandOverNowDto,
  HandOverNowPlacesDto,
  HandOverNowPlanDto,
  HandOverPickDto,
  UndoHandOverDto,
} from './dto/hand-over.dto';
import type {
  HandOverAskedLot,
  HandOverHeld,
  HandOverPile,
  HandOverPlace,
  HandOverPlaces,
  LentRecordHandOver,
} from './dto/lent-record-response.dto';
import {
  daysHeldTo,
  expiresBeforeDue,
  type HandOverMinimum,
  underStoreMinimum,
} from './due-back';
import {
  checkedLines,
  NO_SUCH_RECORD,
  raiseWithin,
} from './lent-records.service';
import { kindOnRow } from './loans-only';
import { takeFromFigures } from './take-from';

/** The record locked, as Hand over, Take back and their undos read it. */
export type Locked = typeof lentRecords.$inferSelect;

/** Whose refusal a hand-over's is, for its words. */
interface Saying {
  /** Raise and hand over now's, whose refusals have no record to edit. */
  now: boolean;
  /** A reader who may open orders, to whom held orders are named (2nd 19). */
  seesOrders: boolean;
}

/** A record's line as Hand over reads it. */
interface Line {
  id: string;
  variantId: string;
  sku: string;
  quantity: string;
  tracksLots: boolean;
  /** The lot asked for from a lot's page (S18a); null for none. */
  askedLotId: string | null;
}

/** What a hand-over takes from one shelf, for one of the record's lines. */
type Take = ShelfTake & { lineId: string };

/** A pile as the proposal works it out, before its place is named. */
type PlannedPile = Omit<
  HandOverPile,
  'locationName' | 'locationCode' | 'locationPath'
> & { taken: boolean };

/** One line's proposal: its piles, which it takes, and what it lacks. */
interface Proposed {
  line: Line;
  piles: PlannedPile[];
  shortBy: string | null;
  lasting: string | null;
  expiresBeforeDue: string | null;
  expired: string | null;
  askedLot: HandOverAskedLot | null;
  heldForSales: HandOverHeld | null;
}

/**
 * A line's goods, or a lot's, as a refusal names them: the lot where the
 * line is tracked, the item's code where it is not.
 */
function what(sku: string, lotCode: string | null) {
  return { sku, lot: lotCode ?? '', tracked: lotCode ? 'yes' : 'no' };
}

/**
 * Hand over, its undo and Received by (ADR-099, R3, E4, E11): each lot
 * leaves its shelf for the place that stands for the holder, as a transfer
 * that names the record, once and whole; and comes back to the shelf it
 * left if recorded by mistake, by the movements the hand-over wrote, named
 * by their ids (#825's 31). Moves between places, so no value changes.
 * `stock.move`, whoever moves stock.
 */
@Injectable()
export class HandOverService {
  private readonly logger = new Logger(HandOverService.name);

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly stock: StockService,
  ) {}

  /**
   * Hand over's proposal (R3; S6a, S8a, S11a): each line's lots and
   * shelves from the place chosen and the places inside it marked
   * available, earliest expiry first, by the pick Ship uses
   * (lot-allocation.ts); never an expired lot, and never one that expires
   * before the day expected back, by the days from today to that day as a
   * customer's minimum shelf life. Each lot left out is named with why;
   * where the lots that last are too few, the line is proposed short and
   * says how many last. A line's lot asked for comes first (S18a), as a
   * lot chosen by hand. Advice: Hand over works it out again.
   */
  plan(
    lentRecordId: string,
    fromLocationId: string,
    seesPlaces: boolean,
    /** May open orders: the held orders named only for that (2nd 19). */
    seesOrders: boolean,
  ): Promise<LentRecordHandOver> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const [record] = await tx
        .select(HELD_TO_COLUMNS)
        .from(lentRecords)
        .where(
          and(
            eq(lentRecords.organizationId, organizationId),
            eq(lentRecords.id, lentRecordId),
          ),
        );
      if (!record) throw new NotFoundException(NO_SUCH_RECORD());
      await assertOwnPlaces(tx, organizationId, [fromLocationId]);

      return this.planned(
        tx,
        organizationId,
        await linesOf(tx, organizationId, record.id),
        fromLocationId,
        await heldToOf(tx, organizationId, record),
        seesPlaces,
        seesOrders,
      );
    });
  }

  /**
   * Take from's places (ADR-099, S27a), as Ship from lists them (ADR-097,
   * R5): every place of our own that holds some of the record, each with
   * what Hand over would take there of each line, by the proposal's own
   * rules (placesFor). The record's lines whatever its status: the dialog
   * asks only while it is to hand over.
   */
  places(lentRecordId: string, seesPlaces: boolean): Promise<HandOverPlaces> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const [record] = await tx
        .select(HELD_TO_COLUMNS)
        .from(lentRecords)
        .where(
          and(
            eq(lentRecords.organizationId, organizationId),
            eq(lentRecords.id, lentRecordId),
          ),
        );
      if (!record) throw new NotFoundException(NO_SUCH_RECORD());
      return placesFor(
        tx,
        organizationId,
        await linesOf(tx, organizationId, record.id),
        await heldToOf(tx, organizationId, record),
        seesPlaces,
      );
    });
  }

  /**
   * Take from's places for a record not yet raised (Q4b, S27a): the lines
   * as the Lend dialog holds them, each item checked as a raise checks it,
   * named by its item's id as `planNow` names them. Nothing is written.
   */
  placesNow(
    input: HandOverNowPlacesDto,
    seesPlaces: boolean,
  ): Promise<HandOverPlaces> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const checked = await checkedLines(tx, organizationId, input.lines);
      return placesFor(
        tx,
        organizationId,
        await draftLinesOf(tx, organizationId, checked),
        aLoan(input.expectedBack),
        seesPlaces,
      );
    });
  }

  /** The proposal for these lines, each pile's place named for its reader. */
  private async planned(
    tx: Transaction,
    organizationId: string,
    lines: Line[],
    fromLocationId: string,
    heldTo: HeldTo,
    seesPlaces: boolean,
    seesOrders: boolean,
  ): Promise<LentRecordHandOver> {
    const proposed = await proposalOf(
      tx,
      organizationId,
      lines,
      fromLocationId,
      heldTo,
    );
    const seen = await placesSeen(
      tx,
      organizationId,
      proposed.flatMap(({ piles }) => piles.map((pile) => pile.locationId)),
      seesPlaces,
    );
    return {
      fromLocationId,
      expectedBack: heldTo.expectedBack,
      lines: proposed.map(({ line, piles, heldForSales, ...figures }) => ({
        lineId: line.id,
        variantId: line.variantId,
        sku: line.sku,
        quantity: line.quantity,
        tracksLots: line.tracksLots,
        piles: piles.map(({ taken: _taken, ...pile }) => ({
          ...pile,
          ...seen(pile.locationId),
        })),
        ...figures,
        // The orders by number and id only for a reader who may open
        // them; to others the line says confirmed orders (2nd 19, S55a).
        heldForSales:
          heldForSales && !seesOrders
            ? { ...heldForSales, orders: [] }
            : heldForSales,
      })),
    };
  }

  /**
   * Hand over (R3): once and whole. Each line's lots leave by the
   * proposal from the place chosen, or as chosen by hand, any lot and any
   * place, an expired lot or a place not available among them; each to
   * the holder's place, made the first time goods go to that holder, as a
   * transfer that names the record, kept in lent_record_lots with the
   * movement that carried it. The record reads Lent, with Received by.
   *
   * Refused before anything moves, each naming the item, how many can go
   * and what is in the way: a record not to hand over; lots chosen by hand
   * that are not the line's item's, or that do not add up to the line
   * (400); a line the proposal cannot cover, in S8a's words where lots
   * that expire before the day back are what it lacks; a shelf holding
   * less than asked; stock issued to a run there, or held for a confirmed
   * sale, by the figures a ship back reads (shelves-taken.ts).
   */
  async handOver(
    lentRecordId: string,
    input: HandOverDto,
    actorId: string,
    /** May open orders: a refusal names held orders only for that. */
    seesOrders: boolean,
  ): Promise<void> {
    const done = await this.tenantDb.transaction((tx, organizationId) =>
      this.handOverWithin(tx, organizationId, lentRecordId, input, actorId, {
        now: false,
        seesOrders,
      }),
    );
    this.handedOver(done, input);
  }

  /**
   * Hand over's proposal for a record not yet raised (Q4b, Raise and hand
   * over now): the lines as the Lend dialog holds them, each item checked
   * as a raise checks it, by the proposal `plan` gives a record. Each
   * line's `lineId` is its item's id, since an item is on a record once;
   * nothing is written.
   */
  planNow(
    input: HandOverNowPlanDto,
    seesPlaces: boolean,
    seesOrders: boolean,
  ): Promise<LentRecordHandOver> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      await assertOwnPlaces(tx, organizationId, [input.fromLocationId]);
      const checked = await checkedLines(tx, organizationId, input.lines);
      const lines = await draftLinesOf(tx, organizationId, checked);
      return this.planned(
        tx,
        organizationId,
        lines,
        input.fromLocationId,
        aLoan(input.expectedBack),
        seesPlaces,
        seesOrders,
      );
    });
  }

  /**
   * Raise and hand over now (ADR-099, Q4b): a raise and its hand-over
   * saved as one, in one transaction, each with its own refusals, so a
   * refused hand-over leaves no record and no number taken. Lots chosen by
   * hand name their line by its item's id, as `planNow` gives it. A loan's
   * alone: a consignment record is raised, then handed over from its page
   * (ADR-099, amended), refused before anything is read.
   */
  async raiseAndHandOver(
    input: HandOverNowDto,
    actorId: string,
    seesOrders: boolean,
  ): Promise<{ id: string }> {
    if (input.kind === 'consignment') {
      throw new BadRequestException(
        t({
          id: 'loans.consignmentNotNow',
          defaultMessage:
            'Goods on consignment are raised first and handed over from the record’s page. Raise the record, then use Hand over….',
        }),
      );
    }
    const done = await this.tenantDb.transaction(async (tx, organizationId) => {
      const raised = await raiseWithin(tx, organizationId, input, actorId);
      const lines = await linesOf(tx, organizationId, raised.id);
      const lineOf = new Map(lines.map((line) => [line.variantId, line.id]));
      const byHand = (input.byHand ?? []).map((pick) => ({
        ...pick,
        // An id that is no item of the record's is left as sent, and
        // refused by the hand-over as a line not on the record.
        lineId: lineOf.get(pick.lineId) ?? pick.lineId,
      }));
      try {
        return await this.handOverWithin(
          tx,
          organizationId,
          raised.id,
          { ...input, byHand: byHand.length ? byHand : undefined },
          actorId,
          { now: true, seesOrders },
        );
      } catch (caught) {
        // The dialog names these lines by their items (planNow).
        throw atLineNamed(
          caught,
          new Map(lines.map((line) => [line.id, line.variantId])),
        );
      }
    });
    this.handedOver(done, input);
    return { id: done.row.id };
  }

  /** What left, for History, and the log line, once a hand-over is saved. */
  private handedOver(done: HandedOver, input: HandOverDto): void {
    // What left, for History, as a list its reader's language joins; the
    // place chosen by reference (ADR-076). Each shelf stays on Movements.
    // The lots under the store's minimum by reference, with the days
    // kept, never a sentence (CS29a).
    recordContext({
      ...kindOnRow(done.row),
      items: done.takes.map(
        (take) => `${take.sku} ${readableQuantity(take.quantity)}`,
      ),
      locationId: input.fromLocationId,
      ...(done.under
        ? {
            minDaysLeft: done.under.days,
            lotsUnderMinimum: done.under.lotIds,
          }
        : {}),
    });
    this.logger.log(`Lent record ${done.row.number} handed over`);
  }

  /** Hand over inside the caller's transaction, as `handOver` says. */
  private async handOverWithin(
    tx: Transaction,
    organizationId: string,
    lentRecordId: string,
    input: HandOverDto,
    actorId: string,
    { now, seesOrders }: Saying,
  ): Promise<HandedOver> {
    const byHand = input.byHand ?? [];
    const row = await lockRecord(tx, organizationId, lentRecordId);
    if (row.status !== 'to_hand_over') throw notToHandOver(row);
    await assertOwnPlaces(tx, organizationId, [
      input.fromLocationId,
      ...byHand.map((pick) => pick.locationId),
    ]);

    const lines = await linesOf(tx, organizationId, row.id);
    // The codes' locks before their stock is read, their kept facts
    // last (ADR-095, 11a).
    const codes = lines.map((line) => line.variantId);
    await lockCodes(tx, organizationId, codes);

    const named = await namedTakes(tx, organizationId, row, lines, byHand, now);
    const chosen = new Set(byHand.map((pick) => pick.lineId));
    const heldTo = await heldToOf(tx, organizationId, row);
    const proposed = await proposalOf(
      tx,
      organizationId,
      lines.filter((line) => !chosen.has(line.id)),
      input.fromLocationId,
      heldTo,
    );
    for (const each of proposed) {
      if (each.shortBy !== null) {
        throw await proposalShort(
          tx,
          organizationId,
          each,
          heldTo,
          input.fromLocationId,
          { now, seesOrders },
        );
      }
    }

    const takes: Take[] = [
      ...named,
      ...proposed.flatMap(({ line, piles }) =>
        piles
          .filter((pile) => pile.taken)
          .map((pile) => ({
            lineId: line.id,
            variantId: line.variantId,
            sku: line.sku,
            lotId: pile.lotId,
            lotCode: pile.lotCode,
            locationId: pile.locationId,
            quantity: pile.take,
          })),
      ),
    ];

    const today = await todayOf(tx, organizationId);
    await assertShelves(tx, organizationId, takes);
    await assertNotIssued(tx, organizationId, takes, today);
    await assertNotHeld(tx, organizationId, takes, today, {
      now,
      seesOrders,
    });

    const holder = await holderPlace(tx, organizationId, row.partnerId);
    for (const take of inVariantOrder(takes, (one) => one.variantId)) {
      const movement = await this.stock.recordWithin(
        tx,
        organizationId,
        {
          variantId: take.variantId,
          lotId: take.lotId,
          fromLocationId: take.locationId,
          toLocationId: holder,
          quantity: take.quantity,
          reason: 'transfer',
          reasonDetail: LENT,
          referenceType: 'lent_record',
          referenceId: row.id,
          byRecord: true,
        },
        actorId,
      );
      await tx.insert(lentRecordLots).values({
        organizationId,
        lentRecordLineId: take.lineId,
        lotId: take.lotId,
        movementId: movement.id,
        quantity: take.quantity,
      });
    }

    // The store's minimum in force today is kept with the hand-over
    // (CS29a), so a later change of the store's rule changes nothing said
    // of it; a loan's lots are held to its day, and keep none.
    const minDaysLeft =
      heldTo.kind === 'consignment' ? heldTo.minDaysLeft : null;
    await tx
      .update(lentRecords)
      .set({
        status: 'lent',
        fromLocationId: input.fromLocationId,
        handedOverAt: new Date(),
        handedOverBy: actorId,
        receivedBy: input.receivedBy || null,
        handOverMinDaysLeft: minDaysLeft,
      })
      .where(
        and(
          eq(lentRecords.organizationId, organizationId),
          eq(lentRecords.id, row.id),
        ),
      );

    const under = minDaysLeft
      ? await lotsUnder(tx, organizationId, takes, {
          day: today,
          days: minDaysLeft,
        })
      : [];
    await keepCodeFacts(tx, organizationId, codes);
    return {
      row,
      takes,
      under: under.length ? { days: minDaysLeft!, lotIds: under } : null,
    };
  }

  /**
   * Undo hand-over (R3, E11): a hand-over recorded by mistake, while
   * nothing is back or closed. For each movement the hand-over wrote, read
   * by its id from lent_record_lots, never matched by the order of times
   * (#825's 31), a transfer that names the record back from the holder's
   * place to the shelf it left, the same lot and quantity, the reason as
   * its note. The record is to hand over again, its hand-over kept with
   * who undid it, when and why; what left is no longer its.
   *
   * Refused once anything is back or closed, and once Start tracking lots
   * has put what left with no lot into its start lot (F62): the movements no
   * longer match the stock at the holder's place, so the goods are taken
   * back instead.
   */
  async undo(
    lentRecordId: string,
    input: UndoHandOverDto,
    actorId: string,
  ): Promise<void> {
    const undone = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const row = await lockRecord(tx, organizationId, lentRecordId);
        if (row.status !== 'lent') throw notLent(row);
        await assertNothingBack(tx, organizationId, row);

        // The codes' locks before what left is read again: Start tracking
        // lots writes its lot onto the record under the same lock (S2a).
        const codes = (await handedOver(tx, organizationId, row.id)).map(
          (movement) => movement.variant_id,
        );
        await lockCodes(tx, organizationId, codes);
        const moved = await handedOver(tx, organizationId, row.id);
        assertLotsAsLeft(row, moved);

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
              reasonDetail: HAND_OVER_UNDONE,
              referenceType: 'lent_record',
              referenceId: row.id,
              note: input.reason,
              byRecord: true,
            },
            actorId,
          );
        }

        const lineIds = (
          await tx
            .select({ id: lentRecordLines.id })
            .from(lentRecordLines)
            .where(
              and(
                eq(lentRecordLines.organizationId, organizationId),
                eq(lentRecordLines.lentRecordId, row.id),
              ),
            )
        ).map((line) => line.id);
        if (lineIds.length) {
          await tx
            .delete(lentRecordLots)
            .where(
              and(
                eq(lentRecordLots.organizationId, organizationId),
                inArray(lentRecordLots.lentRecordLineId, lineIds),
              ),
            );
        }

        // The hand-over undone has one home, kept for History (S29a,
        // S41a); the record's own is cleared.
        await tx.insert(lentRecordUndoneHandOvers).values({
          organizationId,
          lentRecordId: row.id,
          handedOverAt: row.handedOverAt!,
          handedOverBy: row.handedOverBy!,
          receivedBy: row.receivedBy,
          undoneAt: new Date(),
          undoneBy: actorId,
          undoReason: input.reason,
        });
        await tx
          .update(lentRecords)
          .set({
            status: 'to_hand_over',
            fromLocationId: null,
            handedOverAt: null,
            handedOverBy: null,
            receivedBy: null,
            handOverMinDaysLeft: null,
          })
          .where(
            and(
              eq(lentRecords.organizationId, organizationId),
              eq(lentRecords.id, row.id),
            ),
          );

        await keepCodeFacts(tx, organizationId, codes);
        return { row, moved };
      },
    );

    // What was put back, for History; the reason stays on the record,
    // never in the audit payload (ADR-018).
    recordContext({
      ...kindOnRow(undone.row),
      items: undone.moved.map(
        (movement) => `${movement.sku} ${readableQuantity(movement.quantity)}`,
      ),
    });
    this.logger.log(`Lent record ${undone.row.number} hand-over undone`);
  }

  /**
   * Received by corrected (E4), as Picked by is (ADR-097, R16): while the
   * goods are handed over, lent or closed. Sent, it is kept, an empty one
   * clearing it; not sent, it stays.
   */
  async updateDetails(
    lentRecordId: string,
    input: HandOverDetailsDto,
  ): Promise<void> {
    const before = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const row = await lockRecord(tx, organizationId, lentRecordId);
        if (row.status !== 'lent' && row.status !== 'closed') {
          throw new ConflictException(
            t(
              {
                id: 'loans.receivedBy.notHandedOver',
                defaultMessage:
                  '{status, select, to_hand_over {{number} has not been handed over yet. Received by is given at Hand over.} other {{number} is cancelled, so its Received by can no longer be changed.}}',
              },
              { number: row.number, status: row.status },
            ),
          );
        }
        if (input.receivedBy !== undefined) {
          await tx
            .update(lentRecords)
            .set({ receivedBy: input.receivedBy || null })
            .where(
              and(
                eq(lentRecords.organizationId, organizationId),
                eq(lentRecords.id, row.id),
              ),
            );
        }
        return row;
      },
    );

    recordPrevious({ receivedBy: before.receivedBy });
  }
}

/**
 * The record, locked (E7): Hand over, Take back, their undos and Received
 * by start here, so two saves at once never count the same unit twice.
 */
export async function lockRecord(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<Locked> {
  const [row] = await tx
    .select()
    .from(lentRecords)
    .where(
      and(
        eq(lentRecords.organizationId, organizationId),
        eq(lentRecords.id, lentRecordId),
      ),
    )
    .for('update');
  if (!row) throw new NotFoundException(NO_SUCH_RECORD());
  return row;
}

/** Why a record in this status cannot be handed over, saying what it is. */
function notToHandOver(row: Locked) {
  return new ConflictException(
    t(
      {
        id: 'loans.handOver.notToHandOver',
        defaultMessage:
          '{status, select, lent {{number} is already handed over.} closed {{number} is closed, so there is nothing to hand over.} other {{number} is cancelled, so nothing on it can be handed over. Lend… raises a new record.}}',
      },
      { number: row.number, status: row.status },
    ),
  );
}

/** Why a record in this status has no hand-over to undo. */
function notLent(row: Locked) {
  return new ConflictException(
    t(
      {
        id: 'loans.undoHandOver.notLent',
        defaultMessage:
          '{status, select, to_hand_over {{number} has not been handed over, so there is no hand-over to undo.} closed {{number} is closed, so its hand-over can no longer be undone.} other {{number} is cancelled, so there is no hand-over to undo.}}',
      },
      { number: row.number, status: row.status },
    ),
  );
}

/**
 * Undo hand-over is refused once anything is back, closed or sold (R3,
 * E11; F62; amended, R3): the goods already back are undone first, the
 * last first, or the rest taken back; a close is undone first; a sale a
 * store reported, by voiding its shipment, a voided one counting as none.
 */
async function assertNothingBack(
  tx: Transaction,
  organizationId: string,
  row: Locked,
): Promise<void> {
  const { rows: closed } = await tx.execute(sql`
    select 1
    from lent_record_closes c
    where c.organization_id = ${organizationId}::uuid
      and c.lent_record_id = ${row.id}::uuid
      and c.undone_at is null
    limit 1
  `);
  if (closed.length) {
    throw new ConflictException(
      t(
        {
          id: 'loans.undoHandOver.closed',
          defaultMessage:
            'Goods on {number} are already closed as not coming back, so its hand-over can no longer be undone. Take the rest back, or undo the close first.',
        },
        { number: row.number },
      ),
    );
  }

  // A consignment record's goods are sold, and a loan's where the
  // partner holding it bought some (ADR-099, amended, CQ6a).
  const { rows: sold } = await tx.execute(sql`
    select 1
    from lent_record_sales s
    join shipments sh
      on sh.id = s.shipment_id
      and sh.organization_id = ${organizationId}::uuid
      and sh.voided_at is null
    where s.organization_id = ${organizationId}::uuid
      and s.lent_record_id = ${row.id}::uuid
    limit 1
  `);
  if (sold.length) {
    throw new ConflictException(
      t(
        {
          id: 'loans.undoHandOver.sold',
          defaultMessage:
            'Goods on {number} are already reported sold, so its hand-over can no longer be undone. Take the rest back, or void each sale’s shipment first.',
        },
        { number: row.number },
      ),
    );
  }

  const { rows } = await tx.execute(sql`
    select 1
    from lent_record_take_backs tb
    where tb.organization_id = ${organizationId}::uuid
      and tb.lent_record_id = ${row.id}::uuid
      and tb.undone_at is null
    limit 1
  `);
  if (!rows.length) return;
  throw new ConflictException(
    t(
      {
        id: 'loans.undoHandOver.takenBack',
        defaultMessage:
          'Goods on {number} are already back, so its hand-over can no longer be undone. Take the rest back, or undo each take-back first, the last first.',
      },
      { number: row.number },
    ),
  );
}

/**
 * Undo hand-over is refused once Start tracking lots has put what left
 * with no lot into its start lot (S2a, F62): the record now names that
 * lot, the movement none, and the stock at the holder's place is in the
 * lot. The goods are taken back instead, in their lot.
 */
function assertLotsAsLeft(
  row: Locked,
  moved: { sku: string; lot_id: string | null; record_lot_id: string | null }[],
): void {
  const changed = moved.find((one) => one.lot_id !== one.record_lot_id);
  if (!changed) return;
  throw new ConflictException(
    t(
      {
        id: 'loans.undoHandOver.lotsStarted',
        defaultMessage:
          'Lot tracking started for {sku} after {number} was handed over, so its hand-over can no longer be undone. Take the goods back instead.',
      },
      { sku: changed.sku, number: row.number },
    ),
  );
}

/**
 * Places sent, each this organization's (400), as in any body (ADR-003):
 * another organization's, or none, is not found.
 */
export async function assertOwnPlaces(
  tx: Transaction,
  organizationId: string,
  placeIds: string[],
): Promise<void> {
  await assertOwnIds(
    tx,
    locations,
    organizationId,
    placeIds,
    t({ id: 'locations.suchLocation', defaultMessage: 'No such location' }),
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
    quantity: string;
    tracks_lots: boolean;
    asked_lot_id: string | null;
  }>(sql`
    select l.id, l.variant_id, l.sku, l.quantity::text as quantity,
      v.tracks_lots, l.asked_lot_id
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
    quantity: row.quantity,
    tracksLots: row.tracks_lots,
    askedLotId: row.asked_lot_id,
  }));
}

/**
 * The lines of a record not yet raised, as `linesOf` reads a record's:
 * each named by its item's id, its quantity as the column keeps it, and
 * whether its item moves by lot.
 */
async function draftLinesOf(
  tx: Transaction,
  organizationId: string,
  lines: {
    variantId: string;
    sku: string;
    quantity: string;
    askedLotId: string | null;
  }[],
): Promise<Line[]> {
  const { rows } = await tx.execute<{
    variant_id: string;
    quantity: string;
    tracks_lots: boolean;
  }>(sql`
    select v.id as variant_id, d.quantity::numeric(18, 4)::text as quantity,
      v.tracks_lots
    from (values ${sql.join(
      lines.map(
        (line) => sql`(${line.variantId}::uuid, ${line.quantity}::numeric)`,
      ),
      sql`, `,
    )}) as d(variant_id, quantity)
    join product_variants v
      on v.id = d.variant_id
      and v.organization_id = ${organizationId}::uuid
  `);
  const read = new Map(rows.map((row) => [row.variant_id, row]));
  return lines.map((line) => ({
    id: line.variantId,
    variantId: line.variantId,
    sku: line.sku,
    quantity: read.get(line.variantId)!.quantity,
    tracksLots: read.get(line.variantId)!.tracks_lots,
    askedLotId: line.askedLotId,
  }));
}

/**
 * Each line's proposal from the place chosen (S6a, S8a, S11a): a tracked
 * line's lots by placedLotCandidates, earliest expiry first, the expired
 * and those that expire before the day expected back named and left out,
 * that day's days as a customer's minimum shelf life; an untracked line's
 * shelves in path order. Both walk the places inside marked available.
 *
 * A line's lot asked for (S18a) is taken as a lot chosen by hand: first,
 * for as much as it holds there, expired or expiring before the day back
 * or not, each pile saying so; the rest of the line from the other lots by
 * the same pick. What lasts is then the lot asked for and the other lots
 * that last, so the line still says how many can go.
 */
async function proposalOf(
  tx: Transaction,
  organizationId: string,
  lines: Line[],
  fromLocationId: string,
  heldTo: HeldTo,
): Promise<Proposed[]> {
  const { today, days, held } = await proposing(
    tx,
    organizationId,
    lines,
    heldTo,
  );
  const proposed: Proposed[] = [];
  // Two quantities a line adds, each added by Postgres in one statement
  // for every line at the end (ADR-025), never a round trip a line.
  const added: {
    line: number;
    part: 'shortBy' | 'lasting';
    a: string;
    b: string;
  }[] = [];

  for (const line of lines) {
    // No more of an item's usable stock than can go past what confirmed
    // sales hold (K31, S39a): the rest is short, for that reason.
    const hold = held.get(line.id) ?? null;
    const quantity = hold ? hold.takeable : line.quantity;
    const from = {
      organizationId,
      variantId: line.variantId,
      locationId: fromLocationId,
      walk: true,
      quantity,
    };
    if (line.tracksLots) {
      // An expired lot asked for is no stock a sale may be promised, so
      // no hold stops it (2nd 3): it goes past them, the rest within.
      const asked = line.askedLotId
        ? await askedPiles(
            tx,
            organizationId,
            line,
            fromLocationId,
            { today, days },
            hold?.takeable ?? null,
          )
        : null;
      const picked = await placedLotCandidates(tx, {
        ...from,
        today,
        quantity: asked?.lot.rest ?? quantity,
        ...(line.askedLotId && { exceptLotId: line.askedLotId }),
        // None once the day has passed: every lot not expired lasts.
        minDaysLeft: days > 0 ? days : null,
      });
      const gap = asked ? asked.gap : (hold?.gap ?? null);
      proposed.push({
        line,
        askedLot: asked?.lot ?? null,
        piles: [
          ...(asked?.piles ?? []),
          ...picked.candidates.map((candidate) => ({
            lotId: candidate.lotId,
            lotCode: candidate.code,
            expiresAt: candidate.expiresAt,
            expiry: candidate.expiry,
            locationId: candidate.locationId,
            onHand: candidate.onHand,
            take: candidate.take,
            taken: candidate.taken,
            expired: candidate.expired,
            expiresBeforeDue: candidate.shortDated,
            asked: false,
          })),
        ],
        shortBy: withHeld(added, proposed.length, gap, picked.shortBy),
        lasting: asked
          ? later(added, proposed.length, 'lasting', asked.taken, picked.usable)
          : picked.usable,
        expiresBeforeDue: picked.shortDated,
        expired: picked.expired,
        heldForSales: heldWhere(hold, gap, picked.shortBy),
      });
    } else {
      const { takes, shortBy } = await untrackedByPlace(tx, from);
      // Every pile the walk reads, those it takes none of after, as a
      // tracked line lists every lot, so Choose the lots by hand can
      // split a line across shelves (S32a).
      const rest = await untakenPiles(
        tx,
        organizationId,
        line,
        fromLocationId,
        takes.map((take) => take.locationId),
      );
      proposed.push({
        line,
        piles: [
          ...takes.map((take) => ({
            locationId: take.locationId,
            onHand: take.onHand,
            take: take.quantity,
            taken: true,
          })),
          ...rest.map((pile) => ({ ...pile, take: '0', taken: false })),
        ].map((pile) => ({
          lotId: null,
          lotCode: null,
          expiresAt: null,
          expiry: null,
          expired: false,
          expiresBeforeDue: false,
          asked: false,
          ...pile,
        })),
        shortBy: withHeld(added, proposed.length, hold?.gap ?? null, shortBy),
        lasting: null,
        expiresBeforeDue: null,
        expired: null,
        askedLot: null,
        heldForSales: heldWhere(hold, hold?.gap ?? null, shortBy),
      });
    }
  }

  if (added.length) {
    const { rows } = await tx.execute<{ total: string }>(sql`
      select (v.a + v.b)::numeric(18, 4)::text as total
      from (values ${sql.join(
        added.map(
          (sum, index) =>
            sql`(${index}::int, ${sum.a}::numeric, ${sum.b}::numeric)`,
        ),
        sql`, `,
      )}) as v(i, a, b)
      order by v.i
    `);
    added.forEach((sum, index) => {
      proposed[sum.line][sum.part] = rows[index].total;
    });
  }
  return proposed;
}

/**
 * A hand-over saved: the record, what left, and the lots that left under
 * the store's minimum days left with the days kept (CS29a), null for
 * none.
 */
interface HandedOver {
  row: Locked;
  takes: Take[];
  under: { days: number; lotIds: string[] } | null;
}

/**
 * The lots of what left that are under the store's minimum on the
 * hand-over's day (CS29a), each once, by the one test History and the
 * paper read (underStoreMinimum).
 */
async function lotsUnder(
  tx: Transaction,
  organizationId: string,
  takes: Take[],
  minimum: HandOverMinimum,
): Promise<string[]> {
  const ids = [
    ...new Set(
      takes.flatMap((take) => (take.lotId === null ? [] : [take.lotId])),
    ),
  ];
  if (!ids.length) return [];
  const { rows } = await tx.execute<{ id: string }>(sql`
    select lt.id from lots lt
    where lt.organization_id = ${organizationId}::uuid
      and lt.id in (${sql.join(
        ids.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
      and ${underStoreMinimum(minimum)}
    order by lt.expires_at, lt.code
  `);
  return rows.map((row) => row.id);
}

/**
 * What a lot is held to at Hand over: a loan's day expected back (S6a,
 * S11a); a consignment record's store's minimum days left (ADR-099,
 * amended, CE9), the test a sale's Ship applies to the same customer,
 * none where the store asks none. Its day, the next report's, is kept to
 * answer with.
 */
interface HeldTo {
  kind: LentRecordKind;
  expectedBack: string;
  /** The store's, for a consignment record; null for a loan or none. */
  minDaysLeft: number | null;
}

/** What a record is read for to say what its lots are held to. */
const HELD_TO_COLUMNS = {
  id: lentRecords.id,
  kind: lentRecords.kind,
  partnerId: lentRecords.partnerId,
  expectedBack: lentRecords.expectedBack,
};

/** A loan, held to its day: Raise and hand over now's, always a loan's. */
function aLoan(expectedBack: string): HeldTo {
  return { kind: 'loan', expectedBack, minDaysLeft: null };
}

/** The record's own, a consignment record's store read for its days. */
async function heldToOf(
  tx: Transaction,
  organizationId: string,
  record: {
    kind: LentRecordKind;
    partnerId: string | null;
    expectedBack: string;
  },
): Promise<HeldTo> {
  if (record.kind === 'loan' || !record.partnerId) {
    return aLoan(record.expectedBack);
  }
  const [store] = await tx
    .select({ minDaysLeft: partners.minDaysLeft })
    .from(partners)
    .where(
      and(
        eq(partners.organizationId, organizationId),
        eq(partners.id, record.partnerId),
      ),
    );
  return {
    kind: 'consignment',
    expectedBack: record.expectedBack,
    minDaysLeft: store?.minDaysLeft ?? null,
  };
}

/**
 * What a proposal at any place shares (review 50): the organization's
 * today, the days a lot must have left, and what confirmed sales leave
 * short, worked out once for Take from's every place. The days are the
 * one rule both copies read, the proposal's and takeFromFigures': to the
 * day expected back for a loan, the store's minimum for a consignment
 * record (CE9), 0, none, where it asks none.
 */
interface Proposing {
  today: string;
  days: number;
  held: Map<string, Hold>;
}

async function proposing(
  tx: Transaction,
  organizationId: string,
  lines: Line[],
  heldTo: HeldTo,
): Promise<Proposing> {
  const today = await todayOf(tx, organizationId);
  return {
    today,
    days: await daysHeldTo(tx, today, heldTo),
    held: await heldForSales(tx, organizationId, today, lines),
  };
}

/**
 * A sum the proposal's last statement adds: `a` for now, so the line is
 * whole until then.
 */
function later(
  added: { line: number; part: 'shortBy' | 'lasting'; a: string; b: string }[],
  line: number,
  part: 'shortBy' | 'lasting',
  a: string,
  b: string,
): string {
  added.push({ line, part, a, b });
  return a;
}

/** A line confirmed sales leave short: what can go, and of whom. */
interface Hold {
  takeable: string;
  held: string;
  /** What of the line can't go for the holds, `quantity - takeable`. */
  gap: string;
  orders: { id: string; number: string }[];
}

/**
 * Each line confirmed sales leave short, by its id (K31, S39a): what of its
 * item can go past the holds, by the hold's own rule (freeOfHolds), where
 * that is less than the line; with what is held, how much that leaves the
 * line short, and the orders that would go short. Compared in SQL
 * (ADR-025).
 */
async function heldForSales(
  tx: Transaction,
  organizationId: string,
  today: string,
  lines: Line[],
): Promise<Map<string, Hold>> {
  if (!lines.length) return new Map();
  const variants = sql`(${sql.join(
    lines.map((line) => sql`${line.variantId}::uuid`),
    sql`, `,
  )})`;
  const { rows } = await tx.execute<{
    line_id: string;
    variant_id: string;
    takeable: string;
    held: string;
    gap: string;
  }>(sql`
    select l.line_id, f.variant_id,
      f.takeable::numeric(18, 4)::text as takeable,
      f.held::numeric(18, 4)::text as held,
      (l.quantity - f.takeable)::numeric(18, 4)::text as gap
    from (values ${sql.join(
      lines.map(
        (line) =>
          sql`(${line.id}::text, ${line.variantId}::uuid, ${line.quantity}::numeric)`,
      ),
      sql`, `,
    )}) as l(line_id, variant_id, quantity)
    join (${freeOfHolds(organizationId, today, variants)}) f
      on f.variant_id = l.variant_id
    where f.takeable < l.quantity
  `);
  // Every held line's orders in one statement (C4).
  const short = await ordersShortOf(
    tx,
    organizationId,
    today,
    rows.map((row) => ({
      key: row.line_id,
      variantId: row.variant_id,
      gap: row.gap,
    })),
  );
  return new Map(
    rows.map((row) => [
      row.line_id,
      {
        takeable: row.takeable,
        held: row.held,
        gap: row.gap,
        orders: short.get(row.line_id) ?? [],
      },
    ]),
  );
}

/**
 * What the proposal lacks, with what the holds leave short (`gap`) added,
 * by the proposal's last statement.
 */
function withHeld(
  added: { line: number; part: 'shortBy' | 'lasting'; a: string; b: string }[],
  line: number,
  gap: string | null,
  shortBy: string | null,
): string | null {
  if (!gap) return shortBy;
  return shortBy ? later(added, line, 'shortBy', gap, shortBy) : gap;
}

/**
 * A hold as the proposal says it, for the line before the button: only
 * where the holds alone leave the line short, the place covering what they
 * leave free (2nd 2). Where the place holds less, its own shortfall is
 * said, and the holds' words would name a figure it cannot give.
 */
function heldWhere(
  hold: Hold | null,
  gap: string | null,
  placeShort: string | null,
): HandOverHeld | null {
  if (!hold || !gap || placeShort !== null) return null;
  return { takeable: hold.takeable, held: hold.held, orders: hold.orders };
}

/**
 * An untracked line's piles at the places the walk reads (pickPlaces)
 * that its proposal takes none of, in path order, each with what it
 * holds: listed after those it takes, never taken but by hand (S32a).
 */
async function untakenPiles(
  tx: Transaction,
  organizationId: string,
  line: Line,
  fromLocationId: string,
  taken: string[],
): Promise<{ locationId: string; onHand: string }[]> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{ location_id: string; on_hand: string }>(
    sql`
      select sl.location_id, sl.quantity::text as on_hand
      from stock_levels sl
      join (${pickPlaces(organizationId, fromLocationId)}) p
        on p.location_id = sl.location_id
      where sl.organization_id = ${org}
        and sl.variant_id = ${line.variantId}::uuid
        and sl.lot_id is null
        and sl.quantity > 0
      order by p.place_order
    `,
  );
  return rows
    .filter((row) => !taken.includes(row.location_id))
    .map((row) => ({ locationId: row.location_id, onHand: row.on_hand }));
}

/**
 * The lot a line asks for at the place chosen (S18a), as a lot chosen by
 * hand is taken: its piles there and on the places inside marked
 * available, in path order, the proposal's walk (pickPlaces), each taking
 * what it holds until the line is met, expired or expiring before the day
 * back or not, each pile saying which by the tests the proposal reads.
 * With what it holds there, "0" where it is gone, and the rest of the
 * line, which the other lots are proposed for. In SQL (ADR-025).
 *
 * Where confirmed sales hold some of the item, `takeable` is what of its
 * usable stock can go (K31): a lot not expired goes within it, the other
 * lots after it within what is left; an expired lot, which no sale may be
 * promised, goes past it (2nd 3), the other lots within all of it. `gap`
 * is what the holds then leave the line short, null for none.
 */
async function askedPiles(
  tx: Transaction,
  organizationId: string,
  line: Line,
  fromLocationId: string,
  { today, days }: { today: string; days: number },
  takeable: string | null,
): Promise<{
  piles: PlannedPile[];
  lot: HandOverAskedLot;
  taken: string;
  gap: string | null;
}> {
  const org = sql`${organizationId}::uuid`;
  const piles = sql`
    select sl.lot_id, sl.location_id, p.place_order, sl.quantity
    from stock_levels sl
    join (${pickPlaces(organizationId, fromLocationId)}) p
      on p.location_id = sl.location_id
    where sl.organization_id = ${org}
      and sl.variant_id = ${line.variantId}::uuid
      and sl.lot_id = ${line.askedLotId}::uuid
      and sl.quantity > 0
  `;

  // What the lot asked for gives, and what is left for the other lots,
  // first: its piles take that much. Take from's figures add it up again
  // for every place at once (take-from.ts, #882): a change here is a
  // change there.
  const [found] = (
    await tx.execute<{
      code: string;
      held: string;
      quantity: string;
      taken: string;
      rest: string;
      gap: string | null;
    }>(sql`
      with piles as (${piles}),
      held as (select coalesce(sum(quantity), 0) as held from piles),
      asked as (
        select lt.code, h.held, not ${notExpired(today)} as expired,
          case
            when ${takeable}::numeric is null or not ${notExpired(today)}
              then ${line.quantity}::numeric
            else least(${line.quantity}::numeric, ${takeable}::numeric)
          end as quantity
        from lots lt, held h
        where lt.organization_id = ${org}
          and lt.id = ${line.askedLotId}::uuid
      ),
      taken as (
        select a.*, least(a.held, a.quantity) as taken from asked a
      ),
      rest as (
        select tk.*,
          case
            when ${takeable}::numeric is null
              then ${line.quantity}::numeric - tk.taken
            else least(
              ${line.quantity}::numeric - tk.taken,
              ${takeable}::numeric
                - case when tk.expired then 0 else tk.taken end
            )
          end as rest
        from taken tk
      )
      select r.code,
        r.held::numeric(18, 4)::text as held,
        r.quantity::numeric(18, 4)::text as quantity,
        r.taken::numeric(18, 4)::text as taken,
        r.rest::numeric(18, 4)::text as rest,
        nullif(${line.quantity}::numeric - r.taken - r.rest, 0)
          ::numeric(18, 4)::text as gap
      from rest r
    `)
  ).rows;

  const { rows } = await tx.execute<{
    lot_id: string;
    location_id: string;
    code: string;
    expires_at: string | null;
    expiry: HandOverPile['expiry'];
    on_hand: string;
    take: string;
    taken: boolean;
    expired: boolean;
    short_dated: boolean;
  }>(sql`
    with piles as (${piles}),
    ordered as (
      select pl.*,
        coalesce(
          sum(pl.quantity) over (
            order by pl.place_order
            rows between unbounded preceding and 1 preceding
          ),
          0
        ) as before
      from piles pl
    )
    select o.lot_id, o.location_id, lt.code, lt.expires_at, lt.expiry,
      o.quantity::text as on_hand,
      greatest(least(o.quantity, ${found.quantity}::numeric - o.before), 0)::text
        as take,
      least(o.quantity, ${found.quantity}::numeric - o.before) > 0 as taken,
      not ${notExpired(today)} as expired,
      ${expiresBeforeDue(today, days)} as short_dated
    from ordered o
    join lots lt on lt.id = o.lot_id and lt.organization_id = ${org}
    order by o.place_order
  `);

  return {
    piles: rows.map((row) => ({
      lotId: row.lot_id,
      lotCode: row.code,
      expiresAt: row.expires_at,
      expiry: row.expiry,
      locationId: row.location_id,
      onHand: row.on_hand,
      take: row.take,
      taken: row.taken,
      expired: row.expired,
      expiresBeforeDue: row.short_dated,
      asked: true,
    })),
    lot: {
      lotId: line.askedLotId!,
      lotCode: found.code,
      held: found.held,
      rest: found.rest,
    },
    taken: found.taken,
    gap: found.gap,
  };
}

/**
 * Take from's places (ADR-099, S27a, S32a): each place of our own that
 * holds some of the lines' items, never a holder's, with what it can hand
 * over of each line, in three kinds.
 *
 * - **Proposed from.** At a place marked available, and at each place
 *   above one, a site or a zone, the figure is the proposal's own total
 *   there, its shortfall taken from the line: free of the lots it never
 *   proposes, the expired and those that expire before the day back
 *   (S11a), with the lot asked for first (S18a). Every place's in one
 *   statement (takeFromFigures; #882), by the pieces the proposal reads,
 *   and held to the proposal at each place by a generated test, so Take
 *   from and the proposal it opens cannot disagree. A place
 *   with places inside is a row only where the proposal takes some
 *   there, a site only where two or more exact places inside it hold
 *   some that its walk reads, by the proposal or by hand, so a line can
 *   be split by hand across them. Each row says whether Take from lists
 *   it (`listed`; #882, R7): a site given and every exact place; a zone
 *   by Ship from's rule for nested places, which its client holds.
 * - **By hand only.** An exact place that holds some of the lines but
 *   nothing the proposal may take: its lots expired or not lasting until
 *   the day back, or the place not available; never for the holds, so an
 *   item they hold in full leaves a place proposed from, its figure 0
 *   (2nd 1). Its figure, `byHand`, is what Choose the lots by hand lists
 *   there, every pile the proposal reads at that place; the dialog never
 *   chooses it itself.
 *
 * The proposed first, the one that hands over the most first, by the
 * share of each line, so no unit outweighs another; of those that hand
 * over the same, the more exact first, an exact place before a zone and
 * a zone before its site; then in path order. The by-hand places last, in
 * path order. All arithmetic in SQL (ADR-025).
 */
async function placesFor(
  tx: Transaction,
  organizationId: string,
  lines: Line[],
  heldTo: HeldTo,
  seesPlaces: boolean,
): Promise<HandOverPlaces> {
  const org = sql`${organizationId}::uuid`;
  const variants = sql.join(
    lines.map((line) => sql`${line.variantId}::uuid`),
    sql`, `,
  );
  const held = (available: SQL) => sql`
    select distinct sl.location_id
    from stock_levels sl
    join locations loc
      on loc.id = sl.location_id
      and loc.organization_id = ${org}
    where sl.organization_id = ${org}
      and sl.variant_id in (${variants})
      and sl.quantity > 0
      and ${available}
  `;

  // Exact places marked available that hold some, and every place above
  // them; then exact places not available that hold some.
  const { rows: candidates } = await tx.execute<{
    location_id: string;
    walked: boolean;
  }>(sql`
    with recursive up (id, depth) as (
      select h.location_id, 0 from (${held(AVAILABLE)}) h
      union all
      select c.parent_id, up.depth + 1
      from up
      join locations c
        on c.id = up.id
        and c.organization_id = ${org}
      where c.parent_id is not null
        and up.depth < 10
    )
    select distinct up.id as location_id, true as walked from up
    union
    select h.location_id, false from (${held(SET_APART)}) h
  `);

  if (!candidates.length) {
    return { lines: placesLines(lines), places: [] };
  }
  // Every place's figures in the statement below, whatever their number
  // (#882): what the proposal there comes to, by the pieces it reads.
  const found = takeFromFigures(
    organizationId,
    candidates,
    lines,
    await proposing(tx, organizationId, lines, heldTo),
  );

  const { rows: figures } = await tx.execute<{
    location_id: string;
    line_id: string;
    can_hand_over: string;
    by_hand: string;
    type: string;
    has_places_inside: boolean;
    walked: boolean;
    by_hand_only: boolean;
    listed: boolean;
  }>(sql`
    with recursive tree (id, names, above, depth) as (
      select l.id, array[l.name::text], array[]::uuid[], 0
      from locations l
      where l.organization_id = ${org}
        and l.parent_id is null
      union all
      select c.id, tree.names || c.name::text, tree.above || tree.id,
        tree.depth + 1
      from tree
      join locations c
        on c.parent_id = tree.id
        and c.organization_id = ${org}
      where tree.depth < 10
    ),
    found as (${found}),
    -- How many exact places inside each place hold some that its own
    -- walk reads, by the proposal or by hand: a site is a row where two
    -- or more do, the way to split a line by hand across them (S32a).
    holding as (
      select a.id as place_id, count(distinct t.id) as places
      from found f
      join tree t on t.id = f.place_id
      cross join lateral unnest(t.above) as a(id)
      where f.walked
        and not exists (
          select 1 from locations c
          where c.parent_id = f.place_id
            and c.organization_id = ${org}
        )
      group by a.id
    ),
    figures as (
      select f.place_id, f.line_id, f.line_order, f.quantity, f.walked,
        case
          when f.walked then f.quantity - f.short_by
          else 0
        end as can,
        f.on_hand as by_hand,
        f.reach,
        exists (
          select 1 from locations c
          where c.parent_id = f.place_id
            and c.organization_id = ${org}
        ) as has_places_inside
      from found f
    ),
    -- By hand only for the three reasons alone: a place not available, or
    -- one whose lots are expired or do not last until the day back. Never
    -- for the holds (2nd 1): an item they hold in full is a row like any,
    -- its figure 0, and the dialog says why before its button.
    places as (
      select fg.*,
        sum(fg.can / fg.quantity) over (partition by fg.place_id) as share,
        not fg.walked
          or sum(fg.reach) over (partition by fg.place_id) = 0
          as by_hand_only
      from figures fg
    ),
    -- A place with places inside where the proposal takes nothing is no
    -- row: its exact places hold what it does, each a row of its own. A
    -- site is one where two or more exact places inside it hold some.
    given as (
      select p.place_id, p.line_id, p.line_order, p.share, p.walked,
        p.has_places_inside, p.by_hand_only, loc.type, t.depth, t.names,
        t.above,
        p.can::numeric(18, 4)::text as can_hand_over,
        p.by_hand::numeric(18, 4)::text as by_hand
      from places p
      join tree t on t.id = p.place_id
      join locations loc
        on loc.id = p.place_id
        and loc.organization_id = ${org}
      left join holding h on h.place_id = p.place_id
      where not p.has_places_inside
        or (
          p.share > 0
          and (loc.type <> 'site' or coalesce(h.places, 0) >= 2)
        )
    ),
    -- What each place given hands over of every line, in the lines'
    -- order, as text: two places hand over the same where these are equal.
    hands as (
      select g.place_id, g.type, g.above, g.has_places_inside,
        array_agg(g.can_hand_over order by g.line_order) as figures
      from given g
      group by g.place_id, g.type, g.above, g.has_places_inside
    ),
    -- Which are listed (R7, S1a), by Ship from's rule for nested places
    -- (the client's places-shown.ts), over the places given: every exact
    -- place; a place with places inside only where no place given above
    -- it, nor any exact place given inside it, hands over the same; and a
    -- site given, whatever it hands over (S32a). No row is dropped.
    listing as (
      select hd.place_id,
        not hd.has_places_inside
          or hd.type = 'site'
          or not exists (
            select 1 from hands o
            where o.figures = hd.figures
              and (
                o.place_id = any(hd.above)
                or (not o.has_places_inside and hd.place_id = any(o.above))
              )
          ) as listed
      from hands hd
    )
    select g.place_id as location_id, g.line_id, g.can_hand_over,
      g.by_hand, g.type, g.walked, g.has_places_inside, g.by_hand_only,
      ls.listed
    from given g
    join listing ls on ls.place_id = g.place_id
    order by
      g.by_hand_only,
      g.share desc,
      g.has_places_inside,
      case when g.has_places_inside then g.depth end desc,
      g.names,
      g.place_id,
      g.line_order
  `);

  const seen = await placesSeen(
    tx,
    organizationId,
    figures.map((row) => row.location_id),
    seesPlaces,
  );
  // In the rows' order: the place that hands over the most first.
  const places = new Map<string, HandOverPlace>();
  for (const row of figures) {
    const place = places.get(row.location_id) ?? {
      locationId: row.location_id,
      ...seen(row.location_id),
      type: row.type,
      hasPlacesInside: row.has_places_inside,
      isAvailable: row.walked,
      byHandOnly: row.by_hand_only,
      listed: row.listed,
      lines: [],
    };
    places.set(row.location_id, place);
    place.lines.push({
      lineId: row.line_id,
      canHandOver: row.can_hand_over,
      byHand: row.by_hand,
    });
  }
  return { lines: placesLines(lines), places: [...places.values()] };
}

/** The lines Take from's figures name, in the record's order. */
function placesLines(lines: Line[]): HandOverPlaces['lines'] {
  return lines.map((line) => ({
    lineId: line.id,
    sku: line.sku,
    quantity: line.quantity,
  }));
}

/**
 * Why a line's proposal cannot cover it (S8a): first where confirmed sales
 * hold what it lacks (K31, S39a), in the words the shared check says it
 * in; in the board's words where what it lacks expires before the day
 * expected back, so the rest is chosen by hand; otherwise how many can go
 * from the place chosen, so the record is edited first. Hand over stays
 * once and whole.
 */
async function proposalShort(
  tx: Transaction,
  organizationId: string,
  proposed: Proposed,
  heldTo: HeldTo,
  fromLocationId: string,
  saying: Saying,
): Promise<ConflictException> {
  const { line } = proposed;
  const { now } = saying;
  if (proposed.heldForSales) {
    const { heldForSales } = proposed;
    return heldRefusal(
      line.sku,
      {
        ...heldForSales,
        orders: heldForSales.orders.map((order) => order.number),
      },
      saying,
      line.id,
    );
  }
  const [figures] = (
    await tx.execute<{ count: string }>(sql`
      select greatest(
        ${line.quantity}::numeric - ${proposed.shortBy}::numeric, 0
      )::numeric(18, 4)::text as count
    `)
  ).rows;
  const count = readableQuantity(figures.count);

  if (proposed.expiresBeforeDue !== null && heldTo.kind === 'consignment') {
    // The store's minimum days left, as Ship holds a lot to its
    // customer's (ADR-099, amended, CE9).
    return new ConflictException(
      atLine(
        t(
          {
            id: 'loans.handOver.tooFewDaysLeft',
            defaultMessage:
              '{sku}: only {count} of {quantity} have the {days, plural, one {# day} other {# days}} left the store needs. Choose the other {rest} by hand if the store agrees.',
          },
          {
            sku: line.sku,
            count,
            quantity: readableQuantity(line.quantity),
            days: heldTo.minDaysLeft ?? 0,
            rest: readableQuantity(proposed.shortBy ?? '0'),
          },
        ),
        line.id,
      ),
    );
  }
  if (proposed.expiresBeforeDue !== null) {
    return new ConflictException(
      atLine(
        t(
          {
            id: 'loans.handOver.tooFewLast',
            defaultMessage:
              '{sku}: only {count} of {quantity} last until {due}. Choose the other {rest} by hand.',
          },
          {
            sku: line.sku,
            count,
            quantity: readableQuantity(line.quantity),
            due: calendarDay(heldTo.expectedBack),
            rest: readableQuantity(proposed.shortBy ?? '0'),
          },
        ),
        line.id,
      ),
    );
  }
  return new ConflictException(
    atLine(
      t(
        {
          id: 'loans.handOver.tooFewThere',
          defaultMessage:
            '{now, select, yes {Only {count} of {sku} can go from {place}. Lend {count} instead, or wait for stock.} other {Only {count} of {sku} can go from {place}. Edit the record to {count} first, or wait for stock.}}',
        },
        {
          sku: line.sku,
          count,
          place: await placeNamed(tx, organizationId, fromLocationId),
          // Raise and hand over now has no record to edit yet (K7).
          now: now ? 'yes' : 'no',
        },
      ),
      line.id,
    ),
  );
}

/**
 * The lots and shelves chosen by hand, held to the record (400): each a
 * line of it; a tracked line's with one of its item's lots, an untracked
 * line's with none; each line named covered exactly, since a hand-over is
 * once and whole. The same lot at the same shelf twice is one take.
 */
async function namedTakes(
  tx: Transaction,
  organizationId: string,
  row: Locked,
  lines: Line[],
  picks: HandOverPickDto[],
  /** Raise and hand over now's: no record yet, so none is named (2nd 4). */
  now: boolean,
): Promise<Take[]> {
  if (!picks.length) return [];
  const org = sql`${organizationId}::uuid`;
  const values = sql.join(
    picks.map(
      (pick) =>
        sql`(${pick.lineId}::uuid, ${pick.lotId ?? null}::uuid, ${pick.locationId}::uuid, ${pick.quantity}::numeric)`,
    ),
    sql`, `,
  );

  const { rows } = await tx.execute<{
    line_id: string;
    lot_id: string | null;
    lot_code: string | null;
    location_id: string;
    quantity: string;
    other_lot: string | null;
    other_sku: string | null;
    named_sku: string | null;
  }>(sql`
    select p.line_id, p.lot_id, lt.code as lot_code, p.location_id,
      sum(p.quantity)::numeric(18, 4)::text as quantity,
      ot.code as other_lot, ov.sku as other_sku, nv.sku as named_sku
    from (values ${values}) as p(line_id, lot_id, location_id, quantity)
    left join lent_record_lines l
      on l.id = p.line_id
      and l.organization_id = ${org}
    left join lots lt
      on lt.id = p.lot_id
      and lt.organization_id = ${org}
      and lt.variant_id = l.variant_id
    -- A lot of another item, by its code and that item's, for the words.
    left join lots ot
      on ot.id = p.lot_id
      and ot.organization_id = ${org}
      and ot.variant_id <> l.variant_id
    left join product_variants ov
      on ov.id = ot.variant_id
      and ov.organization_id = ${org}
    -- Raise and hand over now names a line by its item: the item named,
    -- where it is none of the lines (S61a).
    left join product_variants nv
      on nv.id = p.line_id
      and nv.organization_id = ${org}
    group by p.line_id, p.lot_id, lt.code, p.location_id, ot.code, ov.sku,
      nv.sku
    order by p.line_id, lt.code, p.location_id
  `);

  const takes: Take[] = [];
  for (const pick of rows) {
    const line = lines.find((one) => one.id === pick.line_id);
    if (!line && now && pick.named_sku) {
      // No record yet, so none is named (S61a).
      throw new BadRequestException(
        t(
          {
            id: 'loans.handOver.notAmongLines',
            defaultMessage:
              '{sku} is not one of the items you are lending. Remove its lots, or add a line for it.',
          },
          { sku: pick.named_sku },
        ),
      );
    }
    if (!line) {
      throw new BadRequestException(
        t(
          {
            id: 'loans.handOver.notOnRecord',
            defaultMessage:
              'A lot chosen names a line that is not on {number}. Choose the lots again.',
          },
          { number: row.number },
        ),
      );
    }
    const lotRight = line.tracksLots
      ? pick.lot_id !== null && pick.lot_code !== null
      : pick.lot_id === null;
    if (!lotRight && now && line.tracksLots && pick.other_lot) {
      // A lot belongs to one item (2nd 4, the v12 board corrected).
      throw new BadRequestException(
        atLine(
          t(
            {
              id: 'loans.handOver.lotOfOtherItem',
              defaultMessage:
                'Lot {lot} belongs to {otherSku}, not {sku}. Choose a lot of {sku} for this line.',
            },
            { lot: pick.other_lot, otherSku: pick.other_sku, sku: line.sku },
          ),
          line.id,
          pick.lot_id,
        ),
      );
    }
    if (!lotRight) {
      throw new BadRequestException(
        atLine(
          t(
            {
              id: 'loans.handOver.lotOfItem',
              defaultMessage:
                '{tracked, select, yes {Choose one of the lots of {sku} for each shelf it leaves.} other {{sku} has no lots, so choose its shelves without one.}}',
            },
            { sku: line.sku, tracked: line.tracksLots ? 'yes' : 'no' },
          ),
          line.id,
          pick.lot_id,
        ),
      );
    }
    takes.push({
      lineId: line.id,
      variantId: line.variantId,
      sku: line.sku,
      lotId: pick.lot_id,
      lotCode: pick.lot_code,
      locationId: pick.location_id,
      quantity: pick.quantity,
    });
  }

  // Each line named, covered exactly, compared in SQL (ADR-025).
  const named = lines.filter((line) =>
    picks.some((pick) => pick.lineId === line.id),
  );
  const { rows: off } = await tx.execute<{
    line_id: string;
    sku: string;
    picked: string;
    quantity: string;
    rest: string;
    over: boolean;
  }>(sql`
    select l.id as line_id, l.sku, coalesce(sum(p.quantity), 0)::numeric(18, 4)::text as picked,
      l.quantity::text as quantity,
      (l.quantity - coalesce(sum(p.quantity), 0))::numeric(18, 4)::text
        as rest,
      coalesce(sum(p.quantity), 0) > l.quantity as over
    from lent_record_lines l
    left join (values ${values}) as p(line_id, lot_id, location_id, quantity)
      on p.line_id = l.id
    where l.organization_id = ${org}
      and l.id in (${sql.join(
        named.map((line) => sql`${line.id}::uuid`),
        sql`, `,
      )})
    group by l.id, l.sku, l.quantity
    having coalesce(sum(p.quantity), 0) <> l.quantity
    limit 1
  `);
  const [notCovered] = off;
  if (notCovered && now) {
    // No record yet, so no number and no "edit the record" (2nd 4).
    throw new BadRequestException(
      atLine(
        t(
          {
            id: 'loans.handOver.notCoveredNow',
            defaultMessage:
              '{over, select, yes {What you chose for {sku} adds up to {sum}, not {quantity}.} other {What you chose for {sku} adds up to {sum}, not {quantity}. Choose the other {rest}, or lend {sum}.}}',
          },
          {
            sku: notCovered.sku,
            sum: readableQuantity(notCovered.picked),
            quantity: readableQuantity(notCovered.quantity),
            rest: readableQuantity(notCovered.rest),
            over: notCovered.over ? 'yes' : 'no',
          },
        ),
        notCovered.line_id,
      ),
    );
  }
  if (notCovered) {
    throw new BadRequestException(
      atLine(
        t(
          {
            id: 'loans.handOver.notCovered',
            defaultMessage:
              'The lots chosen for {sku} add up to {picked}, and {number} lends {quantity}. Choose lots for exactly that, or edit the record first.',
          },
          {
            sku: notCovered.sku,
            picked: readableQuantity(notCovered.picked),
            quantity: readableQuantity(notCovered.quantity),
            number: row.number,
          },
        ),
        notCovered.line_id,
      ),
    );
  }
  return takes;
}

/** Refused where a shelf holds less than it is asked for (R3). */
async function assertShelves(
  tx: Transaction,
  organizationId: string,
  takes: Take[],
): Promise<void> {
  const short = await shelfShort(tx, organizationId, takes);
  if (!short) return;
  const take = takeOf(
    takes,
    short.sku,
    (one) =>
      one.lotCode === short.lot_code && one.locationId === short.location_id,
  );
  throw new ConflictException(
    atLine(
      t(
        {
          id: 'loans.handOver.shelfShort',
          defaultMessage:
            '{place} holds {onHand} of {tracked, select, yes {lot {lot}} other {{sku}}}, not {quantity}. Choose the lots again; nothing moved.',
        },
        {
          ...what(short.sku, short.lot_code),
          place: await placeNamed(tx, organizationId, short.location_id),
          onHand: readableQuantity(short.on_hand),
          quantity: readableQuantity(short.quantity),
        },
      ),
      take.lineId,
      take.lotId,
    ),
  );
}

/**
 * Refused where it would take stock a released run was issued at that
 * place (R3), by the figure a ship back reads (issuedInTheWay).
 */
async function assertNotIssued(
  tx: Transaction,
  organizationId: string,
  takes: Take[],
  today: string,
): Promise<void> {
  const issued = await issuedInTheWay(tx, organizationId, takes, today);
  if (!issued) return;
  throw new ConflictException(
    atLine(
      t(
        {
          id: 'loans.handOver.issued',
          defaultMessage:
            'Only {takeable} of {sku} can go from {place}: {issued} {issued, select, 1 {is} other {are}} issued to run {run}. Choose another shelf, or close the run first.',
        },
        {
          sku: issued.sku,
          place: await placeNamed(tx, organizationId, issued.location_id),
          issued: readableQuantity(issued.issued),
          takeable: readableQuantity(issued.takeable),
          run: issued.run,
        },
      ),
      takeOf(takes, issued.sku, (one) => one.locationId === issued.location_id)
        .lineId,
    ),
  );
}

/**
 * Refused where it would take usable stock a confirmed sale holds (R3),
 * by the figures a hand-out and a ship back read (heldInTheWay): a plain
 * Move into quarantine leaves the orders after it short, and a hand-over
 * must not. Names the orders that would go short.
 */
async function assertNotHeld(
  tx: Transaction,
  organizationId: string,
  takes: Take[],
  today: string,
  saying: Saying,
): Promise<void> {
  const held = await heldInTheWay(tx, organizationId, takes, today);
  if (!held) return;
  // A lot where one alone is in the way.
  const take = takeOf(
    takes,
    held.sku,
    (one) => held.lots.length === 1 && one.lotCode === held.lots[0],
  );
  throw heldRefusal(
    held.sku,
    held,
    saying,
    take.lineId,
    held.lots.length === 1 ? take.lotId : null,
  );
}

/**
 * Stock a confirmed sale holds, said in the v10 board's words, by the
 * proposal before the button and by the shared check after it alike
 * (K31, S39a): a hold is by item, so another lot never helps; Raise and
 * hand over now has no record to edit yet (K7's kind). The orders by
 * number only to a reader who may open orders; to others, confirmed
 * orders, in the catalogue's own words for stock refusals (2nd 19, S55a).
 */
function heldRefusal(
  sku: string,
  held: { takeable: string; held: string; orders: string[] },
  { now, seesOrders }: Saying,
  lineId: string,
  lotId: string | null = null,
): ConflictException {
  return new ConflictException(
    atLine(
      t(
        {
          id: 'loans.handOver.held',
          defaultMessage:
            'Only {takeable} of {sku} can go: {held} {held, select, 1 {is} other {are}} held for {orders}. Ship {count, select, one {that order} other {those orders}} first, {now, select, yes {or lend what can go.} other {or edit the record to what can go.}}',
        },
        {
          sku,
          takeable: readableQuantity(held.takeable),
          held: readableQuantity(held.held),
          orders: seesOrders
            ? held.orders
            : t({
                id: 'stock.heldForConfirmedOrders',
                defaultMessage: 'confirmed orders',
              }),
          count: seesOrders && held.orders.length === 1 ? 'one' : 'other',
          now: now ? 'yes' : 'no',
        },
      ),
      lineId,
      lotId,
    ),
  );
}

/**
 * The take a shared check's refusal is about, by its code, which is one
 * line's on a record (R2), and the first that also meets `more`; else that
 * code's first take. Its line, and its lot, place the refusal (review 11).
 */
function takeOf(
  takes: Take[],
  sku: string,
  more: (take: Take) => boolean,
): Take {
  const ofCode = takes.filter((take) => take.sku === sku);
  return ofCode.find(more) ?? ofCode[0];
}

/**
 * The movements of the record's hand-over standing now, read by their ids
 * from what left (lent_record_lots): the ones its undo reverses.
 */
async function handedOver(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
) {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    id: string;
    variant_id: string;
    sku: string;
    lot_id: string | null;
    record_lot_id: string | null;
    from_location_id: string;
    to_location_id: string;
    quantity: string;
  }>(sql`
    select sm.id, sm.variant_id, sm.sku, sm.lot_id,
      rl.lot_id as record_lot_id, sm.from_location_id,
      sm.to_location_id, sm.quantity::text as quantity
    from lent_record_lots rl
    join lent_record_lines l
      on l.id = rl.lent_record_line_id
      and l.organization_id = ${org}
    join stock_movements sm
      on sm.id = rl.movement_id
      and sm.organization_id = ${org}
    where rl.organization_id = ${org}
      and l.lent_record_id = ${lentRecordId}::uuid
    order by sm.variant_id, sm.id
  `);
  return rows;
}
