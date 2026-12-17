import type { INestApplicationContext } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { AUDIT_ACTIONS } from '../core/audit/audit-actions';
import { BorrowedCorrectionsService } from '../modules/loans/borrowed-corrections.service';
import { BorrowedRecordListService } from '../modules/loans/borrowed-record-list.service';
import { BorrowedRecordsService } from '../modules/loans/borrowed-records.service';
import { CloseService } from '../modules/loans/close.service';
import type { CloseDto } from '../modules/loans/dto/close.dto';
import type { HandOverDto } from '../modules/loans/dto/hand-over.dto';
import type { MoveDayDto } from '../modules/loans/dto/move-day.dto';
import type { RaiseLentRecordDto } from '../modules/loans/dto/raise-lent-record.dto';
import type {
  BorrowedPartDto,
  RecordBorrowedDto,
} from '../modules/loans/dto/record-borrowed.dto';
import type { TakeBackDto } from '../modules/loans/dto/take-back.dto';
import { HandOverService } from '../modules/loans/hand-over.service';
import { LentRecordListService } from '../modules/loans/lent-record-list.service';
import { LentRecordsService } from '../modules/loans/lent-records.service';
import { MoveDayService } from '../modules/loans/move-day.service';
import { TakeBackService } from '../modules/loans/take-back.service';
import { ProductsService } from '../modules/products/products.service';
import type { Database } from './database.module';
import {
  borrowedRecordDayMoves,
  borrowedRecords,
  lentRecordDayMoves,
  lentRecords,
  lentRecordTakeBacks,
  locations,
  partners,
} from './schema';
import type { Audited } from './seed-demo-audit';
import { orderSteps } from './seed-demo-orders';
import { daysAgo } from './seed-demo-team';
import { daysFromNow } from './seed-demo-variety';

/**
 * What seed:demo holds for goods with another party (ADR-099, R11): four
 * items of their own, made after every figure the manual checks name, so
 * none of those moves, each lot of them expiring more than the 90 days
 * Expiring soon counts, bought on PO-DEMO-20 and put away on Main's Shelf.
 *
 * - **GUM-ELD-30,** elderberry gummies, 300, lot GE-2609; **GUM-VC-60,**
 *   vitamin C gummies, 200, in two lots, GV-2609 (80, expiring in 100
 *   days) and GV-2611 (120); **DISPLAY-STAND,** 6, and **EQ-SEALER-01,** 2,
 *   both equipment, which no lot is kept of.
 *
 * Seven lent records, one in each state a screen shows:
 *
 * - **Late and partly back:** 40 gummies and 2 stands with Northside
 *   Pharmacy, due 3 days ago after its day moved once, 25 gummies back
 *   Good and 3 Damaged, the stands and 12 gummies still with them.
 * - **For repair at a supplier:** one sealer with Okanagan Capsule Works,
 *   their ticket REP-4471, due in 12 days.
 * - **With our own people:** 24 gummies and 2 stands with Priya at a
 *   trade show booth, due in 9 days.
 * - **To hand over:** 24 vitamin C gummies for Harbour Health, the later
 *   lot GV-2611 asked for, so Hand over proposes it first.
 * - **A lot that expires before its day back:** 20 of GV-2609 with
 *   Granville Island Apothecary, due in 130 days, the lot's day in 100:
 *   chosen by hand at Hand over, which does not propose it.
 * - **Closed:** 10 gummies for Kitsilano Wellness Studio, 6 back, 3 handed
 *   out as samples and 1 lost, which closed it.
 * - **Cancelled** while to hand over, for Davie Village Pharmacy.
 *
 * And three borrowed records, in words, kept at the Blending room:
 *
 * - **Late:** a moisture analyser and a set of calibration weights from
 *   Pacific Extracts, their number Loan 7731, due 5 days ago.
 * - **Partly given back, its day moved once:** a label printer, and rolls
 *   of labels from Burnaby Herbal Exchange, 2 given back one at a time
 *   and 1 lost.
 * - **Cancelled,** recorded by mistake, from Fraser Valley Labels.
 *
 * Through the services, with the audit row each route writes, as the rest
 * of the demo is; a record's day written past by hand, since no route
 * takes one (R2, R6), with the days its history needs to read in order.
 * Read back as the screens read them, so a change upstream that loses one
 * of them fails the seed, and CI with it.
 */

/** What seed-demo.ts has made that this builds on. */
interface LoanAnchors {
  actorId: string;
  organizationId: string;
  siteId: string;
  shelfId: string;
  blendingId: string;
  supplierId: string;
  customerId: string;
  secondCustomerId: string;
}

export async function addLoans(
  app: INestApplicationContext,
  db: Database,
  audited: Audited,
  anchors: LoanAnchors,
): Promise<string> {
  const products = app.get(ProductsService);
  const records = app.get(LentRecordsService);
  const borrowed = app.get(BorrowedRecordsService);
  const corrections = app.get(BorrowedCorrectionsService);
  const lentList = app.get(LentRecordListService);
  const borrowedList = app.get(BorrowedRecordListService);

  const actor = anchors.actorId;
  const organizationId = anchors.organizationId;
  const ordering = orderSteps(app, audited, actor);

  async function partnerOf(code: string): Promise<string> {
    const [row] = await db
      .select({ id: partners.id })
      .from(partners)
      .where(
        and(
          eq(partners.organizationId, organizationId),
          eq(partners.code, code),
        ),
      );
    if (!row) throw new Error(`The demo has no partner ${code}`);
    return row.id;
  }

  async function placeOf(code: string): Promise<string> {
    const [row] = await db
      .select({ id: locations.id })
      .from(locations)
      .where(
        and(
          eq(locations.organizationId, organizationId),
          eq(locations.code, code),
        ),
      );
    if (!row) throw new Error(`The demo has no place ${code}`);
    return row.id;
  }

  async function item(
    type: 'good' | 'equipment',
    sku: string,
    name: string,
    tracksLots: boolean,
  ) {
    const made = await products.create({
      type,
      name,
      variant: {
        sku,
        unitOfMeasure: 'each',
        ...(tracksLots ? { tracksLots: true } : {}),
      },
    });
    return made.variants[0].id;
  }

  const gummies = await item(
    'good',
    'GUM-ELD-30',
    'Elderberry gummies, 30 count',
    true,
  );
  const vitaminC = await item(
    'good',
    'GUM-VC-60',
    'Vitamin C gummies, 60 count',
    true,
  );
  const stand = await item(
    'equipment',
    'DISPLAY-STAND',
    'Countertop display stand',
    false,
  );
  const sealer = await item(
    'equipment',
    'EQ-SEALER-01',
    'Induction sealer, bench model',
    false,
  );

  // Bought and put away whole: the goods the records below lend.
  const delivered = await ordering.create({
    partnerId: anchors.supplierId,
    direction: 'purchase',
    reference: 'PO-DEMO-20',
    lines: [
      bought(gummies, '300', '4.1000'),
      bought(vitaminC, '200', '3.6000'),
      bought(stand, '6', '85.0000'),
      bought(sealer, '2', '1450.0000'),
    ],
  });
  await ordering.setStatus(delivered.id, 'confirmed');

  function lineOf(variantId: string): string {
    const line = delivered.lines.find((each) => each.variantId === variantId);
    if (!line) throw new Error(`PO-DEMO-20 has no line for ${variantId}`);
    return line.id;
  }

  async function receive(
    variantId: string,
    quantity: string,
    lot?: { code: string; expiresAt: string },
  ) {
    const movement = await ordering.receive(delivered.id, lineOf(variantId), {
      toLocationId: anchors.shelfId,
      quantity,
      lot,
    });
    return movement.lotId;
  }

  const elderberryLot = await receive(gummies, '300', {
    code: 'GE-2609',
    expiresAt: daysFromNow(400),
  });
  // The shorter lot expires beyond the 90 days Expiring soon counts, and
  // before the day one record below is due back.
  const shortLot = await receive(vitaminC, '80', {
    code: 'GV-2609',
    expiresAt: daysFromNow(100),
  });
  const longLot = await receive(vitaminC, '120', {
    code: 'GV-2611',
    expiresAt: daysFromNow(420),
  });
  await receive(stand, '6');
  await receive(sealer, '2');
  if (!elderberryLot || !shortLot || !longLot) {
    throw new Error('PO-DEMO-20 made no lots for its tracked lines');
  }

  const { raise, handOver, takeBack, close, moveDay, cancel } = loanSteps(
    app,
    audited,
    actor,
  );

  const northside = anchors.customerId;
  const okanagan = await partnerOf('OKANAGAN');
  const harbour = anchors.secondCustomerId;
  const granville = await partnerOf('GRANVILLE');
  const kitsilano = await partnerOf('KITSILANO');
  const davie = await partnerOf('DAVIE');
  const returnsBin = await placeOf('RETURNS');

  // Late and partly back: raised with the day ahead, as a route takes it,
  // handed over, its day moved once and part of it taken back; then the
  // days written to read in order, the day past by hand.
  const late = await raise({
    partnerId: northside,
    purpose: 'try_or_use',
    contact: 'Maya Chen, 604-555-0118',
    expectedBack: daysFromNow(4),
    note: 'For the counter display in the front window.',
    lines: [
      { variantId: gummies, quantity: '40' },
      { variantId: stand, quantity: '2' },
    ],
  });
  await handOver(late.id, {
    fromLocationId: anchors.siteId,
    receivedBy: 'Maya Chen',
  });
  await moveDay(late.id, {
    expectedBack: daysFromNow(8),
    reason: 'Their window display was pushed back a week.',
  });
  const lateRecord = await records.findById(late.id, 'en');
  const lateGummies = lateRecord.lines.find((one) => one.variantId === gummies);
  if (!lateGummies) throw new Error('The late record has no gummies line');
  await takeBack(late.id, {
    piles: [
      {
        lineId: lateGummies.id,
        lotId: elderberryLot,
        quantity: '25',
        condition: 'good',
        toLocationId: anchors.shelfId,
      },
      {
        lineId: lateGummies.id,
        lotId: elderberryLot,
        quantity: '3',
        condition: 'damaged',
        note: 'Carton crushed under the display, seals split.',
        toLocationId: returnsBin,
      },
    ],
  });
  await db
    .update(lentRecords)
    .set({
      expectedBack: daysFromNow(-3),
      createdAt: daysAgo(24),
      handedOverAt: daysAgo(21),
    })
    .where(eq(lentRecords.id, late.id));
  await db
    .update(lentRecordDayMoves)
    .set({
      fromDay: daysFromNow(-12),
      toDay: daysFromNow(-3),
      createdAt: daysAgo(14),
    })
    .where(eq(lentRecordDayMoves.lentRecordId, late.id));
  await db
    .update(lentRecordTakeBacks)
    .set({ createdAt: daysAgo(8) })
    .where(eq(lentRecordTakeBacks.lentRecordId, late.id));

  // For repair at a supplier, with its ticket.
  const repair = await raise({
    partnerId: okanagan,
    purpose: 'repair',
    contact: 'Service desk, 250-555-0142',
    expectedBack: daysFromNow(12),
    theirReference: 'REP-4471',
    note: 'Heating element cuts out mid-cycle.',
    lines: [{ variantId: sealer, quantity: '1' }],
  });
  await handOver(repair.id, {
    fromLocationId: anchors.siteId,
    receivedBy: 'Okanagan courier',
  });

  // With our own people, at a show.
  const booth = await raise({
    whoAndWhere: 'Priya, trade show booth',
    purpose: 'show',
    expectedBack: daysFromNow(9),
    lines: [
      { variantId: gummies, quantity: '24' },
      { variantId: stand, quantity: '2' },
    ],
  });
  await handOver(booth.id, { fromLocationId: anchors.siteId });

  // To hand over, the later lot asked for: Hand over proposes it first.
  const toHandOver = await raise({
    partnerId: harbour,
    purpose: 'try_or_use',
    expectedBack: daysFromNow(14),
    lines: [{ variantId: vitaminC, quantity: '24', askedLotId: longLot }],
  });

  // A lot that expires before its day back, which Hand over does not
  // propose: chosen by hand, and still allowed.
  const shortDated = await raise({
    partnerId: granville,
    purpose: 'show',
    expectedBack: daysFromNow(130),
    note: 'Held for their autumn window.',
    lines: [{ variantId: vitaminC, quantity: '20' }],
  });
  const shortDatedRecord = await records.findById(shortDated.id, 'en');
  await handOver(shortDated.id, {
    fromLocationId: anchors.siteId,
    byHand: [
      {
        lineId: shortDatedRecord.lines[0].id,
        lotId: shortLot,
        locationId: anchors.shelfId,
        quantity: '20',
      },
    ],
  });

  // Closed: 6 back, 3 handed out as samples and 1 lost.
  const closed = await raise({
    partnerId: kitsilano,
    purpose: 'try_or_use',
    expectedBack: daysFromNow(20),
    lines: [{ variantId: gummies, quantity: '10' }],
  });
  await handOver(closed.id, { fromLocationId: anchors.siteId });
  const closedRecord = await records.findById(closed.id, 'en');
  const closedLine = closedRecord.lines[0].id;
  await takeBack(closed.id, {
    piles: [
      {
        lineId: closedLine,
        lotId: elderberryLot,
        quantity: '6',
        condition: 'good',
        toLocationId: anchors.shelfId,
      },
    ],
  });
  await close(closed.id, {
    piles: [
      {
        lineId: closedLine,
        lotId: elderberryLot,
        quantity: '3',
        outcome: 'handed_out',
      },
      {
        lineId: closedLine,
        lotId: elderberryLot,
        quantity: '1',
        outcome: 'lost',
        note: 'Lost in a client’s van.',
      },
    ],
  });
  await db
    .update(lentRecords)
    .set({ createdAt: daysAgo(45), handedOverAt: daysAgo(43) })
    .where(eq(lentRecords.id, closed.id));

  // Cancelled while still to hand over.
  const cancelled = await raise({
    partnerId: davie,
    purpose: 'try_or_use',
    expectedBack: daysFromNow(21),
    lines: [{ variantId: vitaminC, quantity: '12' }],
  });
  await cancel(cancelled.id);

  // The borrowed side: goods of other parties, in words, kept at the
  // Blending room. Nothing enters stock (R7).

  /** Record, as POST /borrowed-records writes it. */
  function record(input: RecordBorrowedDto) {
    return audited(
      actor,
      {
        action: AUDIT_ACTIONS.BORROWED_RECORD_CREATED,
        type: 'borrowed_record',
        id: (made: { id: string }) => made.id,
        body: input,
        fields: ['partnerId', 'purpose', 'giveBackBy', 'theirReference'],
      },
      () => borrowed.record(input, actor),
    );
  }

  /** Give back, as POST /borrowed-records/:id/give-back writes it. */
  function giveBack(id: string, lines: BorrowedPartDto[]) {
    return audited(
      actor,
      {
        action: AUDIT_ACTIONS.BORROWED_RECORD_GIVEN_BACK,
        type: 'borrowed_record',
        id,
      },
      () => borrowed.giveBack(id, { lines }, actor),
    );
  }

  const pacific = await partnerOf('PACX');
  const exchange = await partnerOf('BURNABY');
  const labels = await partnerOf('FVLABELS');

  // Late: the day written past by hand, as above.
  const analyser = await record({
    partnerId: pacific,
    purpose: 'to_use',
    contact: 'Sam Okafor, 604-555-0187',
    giveBackBy: daysFromNow(6),
    theirReference: 'Loan 7731',
    conditionOnArrival: 'Scuffed on one side; the display and keypad work.',
    lines: [
      {
        description: 'Moisture analyser, model MA-50',
        lotOrSerial: 'SN 48-2231',
        quantity: '1',
        locationId: anchors.blendingId,
      },
      {
        description: 'Calibration weights, set of 5',
        quantity: '1',
        locationId: anchors.blendingId,
      },
    ],
  });
  await db
    .update(borrowedRecords)
    .set({ giveBackBy: daysFromNow(-5), createdAt: daysAgo(19) })
    .where(eq(borrowedRecords.id, analyser.id));

  // Partly given back, in two parts, and one lost; its day moved once.
  const printer = await record({
    partnerId: exchange,
    purpose: 'to_use',
    giveBackBy: daysFromNow(5),
    lines: [
      {
        description: 'Label printer, Zebra ZD421',
        lotOrSerial: 'SN D4J-1180',
        quantity: '1',
        locationId: anchors.blendingId,
      },
      {
        description: 'Labels, 4 x 6 in, roll of 500',
        quantity: '4',
        locationId: anchors.blendingId,
      },
    ],
  });
  await audited(
    actor,
    {
      action: AUDIT_ACTIONS.BORROWED_RECORD_DAY_MOVED,
      type: 'borrowed_record',
      id: printer.id,
      body: { giveBackBy: daysFromNow(12) },
      fields: ['giveBackBy'],
    },
    () =>
      corrections.moveDay(
        printer.id,
        {
          giveBackBy: daysFromNow(12),
          reason: 'Their own label run is not done until next week.',
        },
        actor,
      ),
  );
  const printerRecord = await borrowed.findById(printer.id, 'en');
  const rolls = printerRecord.lines.find((one) =>
    one.description.startsWith('Labels'),
  );
  if (!rolls) throw new Error('The borrowed printer record has no labels line');
  await giveBack(printer.id, [{ lineId: rolls.id, quantity: '1' }]);
  await giveBack(printer.id, [{ lineId: rolls.id, quantity: '1' }]);
  await audited(
    actor,
    {
      action: AUDIT_ACTIONS.BORROWED_RECORD_LOST_OR_DAMAGED,
      type: 'borrowed_record',
      id: printer.id,
    },
    () =>
      borrowed.lostOrDamaged(
        printer.id,
        {
          lines: [{ lineId: rolls.id, quantity: '1' }],
          whatHappened: 'Soaked when the cold-room door leaked.',
          ownerToldOn: daysFromNow(-1),
        },
        actor,
      ),
  );
  await db
    .update(borrowedRecords)
    .set({ createdAt: daysAgo(9) })
    .where(eq(borrowedRecords.id, printer.id));
  await db
    .update(borrowedRecordDayMoves)
    .set({ fromDay: daysFromNow(2), createdAt: daysAgo(3) })
    .where(eq(borrowedRecordDayMoves.borrowedRecordId, printer.id));

  // Cancelled: recorded by mistake.
  const jack = await record({
    partnerId: labels,
    purpose: 'to_use',
    giveBackBy: daysFromNow(10),
    lines: [
      {
        description: 'Pallet jack',
        quantity: '1',
        locationId: anchors.blendingId,
      },
    ],
  });
  await audited(
    actor,
    {
      action: AUDIT_ACTIONS.BORROWED_RECORD_CANCELLED,
      type: 'borrowed_record',
      id: jack.id,
    },
    () =>
      corrections.cancel(
        jack.id,
        { reason: 'Recorded by mistake: the jack stayed at their dock.' },
        actor,
      ),
  );

  // Read back as the screens read them.
  const lentPage = await lentList.list({});
  const lentStates = new Map(
    lentPage.entries.map((entry) => [entry.id, entry] as const),
  );
  const missing: string[] = [];
  const lateOne = lentStates.get(late.id);
  if (
    lateOne?.status !== 'lent' ||
    !lateOne.partlyBack ||
    (lateOne.daysLate ?? 0) < 1 ||
    lateOne.dayMoves !== 1
  ) {
    missing.push('a lent record late and partly back, its day moved once');
  }
  if (lentStates.get(repair.id)?.status !== 'lent') {
    missing.push('a lent record for repair at a supplier');
  }
  if (!lentStates.get(booth.id)?.whoAndWhere) {
    missing.push('a lent record with our own people');
  }
  if (lentStates.get(toHandOver.id)?.status !== 'to_hand_over') {
    missing.push('a lent record to hand over');
  }
  if (lentStates.get(closed.id)?.status !== 'closed') {
    missing.push('a lent record closed');
  }
  if (lentStates.get(cancelled.id)?.status !== 'cancelled') {
    missing.push('a lent record cancelled');
  }
  if (
    !(await records.findById(shortDated.id, 'en')).lines.some((line) =>
      line.lots.some((lot) => lot.expiresBeforeDue),
    )
  ) {
    missing.push('a lent record with a lot that expires before its day back');
  }
  const counts = lentPage.counts;
  if (counts?.late !== 1) missing.push('exactly one lent record late');

  const borrowedPage = await borrowedList.list({});
  const borrowedCounts = borrowedPage.counts;
  if (borrowedCounts?.late !== 1) {
    missing.push('exactly one borrowed record late');
  }
  if (borrowedCounts?.borrowed !== 2 || borrowedCounts.cancelled !== 1) {
    missing.push('two borrowed records and one cancelled');
  }
  const printerOne = borrowedPage.entries.find(
    (entry) => entry.id === printer.id,
  );
  if (printerOne?.dayMoves !== 1) {
    missing.push('a borrowed record whose day moved once');
  }
  if (missing.length > 0) {
    throw new Error(
      `The demo's lent and borrowed records are missing: ${missing.join('; ')}. See seed-demo-loans.ts`,
    );
  }

  return (
    `Lent and borrowed: ${counts?.all} lent records (${counts?.late} late, ${counts?.lent} lent, ${counts?.toHandOver} to hand over, ${counts?.closed} closed, ${counts?.cancelled} cancelled), ` +
    `${lateOne?.number} ${lateOne?.daysLate} days late and partly back, ${lentStates.get(repair.id)?.number} for repair as REP-4471, ${lentStates.get(booth.id)?.number} with our own people, ` +
    `${lentStates.get(shortDated.id)?.number} holding a lot that expires before its day back; ` +
    `${borrowedCounts?.all} borrowed records (${borrowedCounts?.late} late, ${borrowedCounts?.borrowed} borrowed, ${borrowedCounts?.cancelled} cancelled)`
  );
}

/**
 * A lent record's steps, each written to its History as its route's
 * @Audited() writes it (R11): raised, handed over, taken back, closed, its
 * day moved and cancelled. The same for a loan and for a consignment record
 * (ADR-099, amended), the services keeping the kind in the row, so the
 * consignment seed (seed-demo-consignment.ts) calls them and copies none.
 */
export function loanSteps(
  app: INestApplicationContext,
  audited: Audited,
  actor: string,
) {
  const records = app.get(LentRecordsService);
  const handOvers = app.get(HandOverService);
  const takeBacks = app.get(TakeBackService);
  const closes = app.get(CloseService);
  const dayMoves = app.get(MoveDayService);

  /** Raise, as POST /lent-records writes it, with its audit row. */
  function raise(input: RaiseLentRecordDto) {
    return audited(
      actor,
      {
        action: AUDIT_ACTIONS.LENT_RECORD_CREATED,
        type: 'lent_record',
        id: (raised: { id: string }) => raised.id,
        body: input,
        fields: [
          'partnerId',
          'purpose',
          'expectedBack',
          'theirReference',
          'lines',
        ],
      },
      () => records.raise(input, actor),
    );
  }

  /** Hand over, as POST /lent-records/:id/hand-over writes it. */
  function handOver(id: string, input: HandOverDto) {
    return audited(
      actor,
      {
        action: AUDIT_ACTIONS.LENT_RECORD_HANDED_OVER,
        type: 'lent_record',
        id,
        body: input,
        fields: ['receivedBy'],
      },
      // As the Owner, who may open orders.
      () => handOvers.handOver(id, input, actor, true),
    );
  }

  /** Take back, as POST /lent-records/:id/take-back writes it. */
  function takeBack(id: string, input: TakeBackDto) {
    return audited(
      actor,
      {
        action: AUDIT_ACTIONS.LENT_RECORD_TAKEN_BACK,
        type: 'lent_record',
        id,
      },
      () => takeBacks.takeBack(id, input, actor),
    );
  }

  /** Close, as POST /lent-records/:id/close writes it. */
  function close(id: string, input: CloseDto) {
    return audited(
      actor,
      {
        action: AUDIT_ACTIONS.LENT_RECORD_GOODS_CLOSED,
        type: 'lent_record',
        id,
      },
      () => closes.close(id, input, actor),
    );
  }

  /** Move the day, as POST /lent-records/:id/move-day writes it. */
  function moveDay(id: string, input: MoveDayDto) {
    return audited(
      actor,
      {
        action: AUDIT_ACTIONS.LENT_RECORD_DAY_MOVED,
        type: 'lent_record',
        id,
        body: input,
        fields: ['expectedBack'],
      },
      () => dayMoves.move(id, input, actor),
    );
  }

  /** Cancel, as POST /lent-records/:id/cancel writes it. */
  function cancel(id: string) {
    return audited(
      actor,
      {
        action: AUDIT_ACTIONS.LENT_RECORD_CANCELLED,
        type: 'lent_record',
        id,
      },
      () => records.cancel(id, actor),
    );
  }

  return { raise, handOver, takeBack, close, moveDay, cancel };
}

/** A purchase line in CAD, bought at a price. */
function bought(variantId: string, quantityOrdered: string, unitPrice: string) {
  return { variantId, quantityOrdered, unitPrice, currency: 'CAD' };
}
