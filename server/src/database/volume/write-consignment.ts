import { HttpException } from '@nestjs/common';

import { addDays } from '../../common/today';
import type { Services } from './services';
import { HEAVY_TO_HAND_OVER, type LoanItem } from './write-loans';

/** An item the year left enough of to consign, and the price a store pays. */
export interface ConsignItem extends LoanItem {
  /** Decimal string in CAD, as a sale's line is priced. */
  price: string;
}

/** Where a consignment record stands at the year's end (ADR-099, amended). */
export type ConsignmentFate =
  | 'to_hand_over'
  | 'on_consignment'
  | 'partly_sold'
  | 'sold_out'
  | 'back'
  | 'sold_and_back'
  | 'day_moved'
  | 'cancelled';

/**
 * A consignment record's fate by its position and never from the random
 * source, in the share the lent records have (lentFateOf). Of every ten:
 * one still to hand over, two on consignment with nothing reported, one
 * partly sold, one partly sold with its day moved at the report, two sold
 * out by a report that closed them, one taken back whole, one with part
 * reported sold and the rest taken back, and one cancelled. Four in ten
 * are with a store at the year's end; every third of those is dated late
 * afterwards (dateLoans, which dates both kinds).
 */
export function consignmentFateOf(position: number): ConsignmentFate {
  switch (position % 10) {
    case 0:
      return 'to_hand_over';
    case 1:
    case 2:
      return 'on_consignment';
    case 3:
      return 'partly_sold';
    case 4:
    case 5:
      return 'sold_out';
    case 6:
      return 'back';
    case 7:
      return 'sold_and_back';
    case 8:
      return 'day_moved';
    default:
      return 'cancelled';
  }
}

/** The first record on consignment has this many lines: Report sold at large. */
export const HEAVY_ON_CONSIGNMENT = 8;
/** The first record partly sold has this many lines: its page at large. */
export const HEAVY_PARTLY_SOLD = 6;

/**
 * How many lines a consignment record has: the first to hand over and the
 * first on consignment are the heavy ones, then the first partly sold.
 */
export function consignmentLinesOf(position: number): number {
  if (position === 0) return HEAVY_TO_HAND_OVER;
  if (position === 1) return HEAVY_ON_CONSIGNMENT;
  if (position === 3) return HEAVY_PARTLY_SOLD;
  return 1 + (position % 4);
}

/** The most of an item's free stock all the year's records together consign. */
const CONSIGNED_SHARE = 4;

/** What perf and the plan check find their way to the records by. */
export interface ConsignmentAnchors {
  /** A record to hand over, with eight lines: Hand over's proposal. */
  toHandOverId: string | null;
  /** A record on consignment, eight lines, nothing reported: Report sold. */
  onConsignmentId: string | null;
  /** A record partly sold, six lines, one sale: its page. */
  partlySoldId: string | null;
  /** A record closed by a report and a take-back. */
  closedId: string | null;
  /** A record cancelled while to hand over. */
  cancelledId: string | null;
}

export interface WrittenConsignment {
  records: number;
  /** Sales reported, each with its rows in lent_record_sales and _lots. */
  sales: number;
  /** Raised or moved by the seed and refused as a person's would be. */
  refused: number;
  /** Service calls made, for the seed's own count. */
  calls: number;
  anchors: ConsignmentAnchors;
}

/**
 * Goods on consignment at the year's end (ADR-099, amended, R12): `count`
 * consignment records raised to customers, each in the state its position
 * says (consignmentFateOf), through the services as a person would use
 * them: Hand over, Report sold with its draft invoice, Take back. A step
 * the server refuses is counted and left, as a person's would be. No draw
 * from the random source. Dated afterwards by dateLoans, since no route
 * takes a day already past.
 */
export async function writeConsignment(
  services: Services,
  items: readonly ConsignItem[],
  customers: readonly string[],
  places: { siteId: string; keptAtId: string },
  count: number,
  actor: { userId: string; membershipId: string },
  today: string,
): Promise<WrittenConsignment> {
  const written: WrittenConsignment = {
    records: 0,
    sales: 0,
    refused: 0,
    calls: 0,
    anchors: {
      toHandOverId: null,
      onConsignmentId: null,
      partlySoldId: null,
      closedId: null,
      cancelledId: null,
    },
  };

  /** What each item is consigned so far, so none is past its share. */
  const consignedOf = new Map<string, number>();
  // Start half a round away from where the loans began.
  let cursor = Math.floor(items.length / 2);

  function lines(wanted: number, handedOver: boolean) {
    const chosen: { variantId: string; quantity: string }[] = [];
    for (
      let tried = 0;
      tried < items.length && chosen.length < wanted;
      tried++
    ) {
      const item = items[cursor++ % items.length];
      const quantity = Math.max(2, Math.min(12, Math.floor(item.free / 20)));
      const consigned = consignedOf.get(item.variantId) ?? 0;
      if (consigned + quantity > item.free / CONSIGNED_SHARE) continue;
      if (handedOver) consignedOf.set(item.variantId, consigned + quantity);
      chosen.push({ variantId: item.variantId, quantity: String(quantity) });
    }
    return chosen;
  }

  const priceOf = new Map(items.map((item) => [item.variantId, item.price]));
  const homeOf = new Map(items.map((item) => [item.variantId, item.homeBinId]));

  for (let position = 0; position < count; position++) {
    const fate = consignmentFateOf(position);

    try {
      const chosen = lines(
        consignmentLinesOf(position),
        fate !== 'to_hand_over' && fate !== 'cancelled',
      );
      if (chosen.length === 0) {
        written.refused++;
        continue;
      }

      const nextReport = addDays(today, 7 + ((position * 3) % 40));
      const { id } = await services.lentRecords.raise(
        {
          kind: 'consignment',
          partnerId: customers[(position * 7 + 3) % customers.length],
          expectedBack: nextReport,
          ...(position % 2 === 0 ? { theirReference: `CON-${position}` } : {}),
          lines: chosen,
        },
        actor.userId,
      );
      written.records++;
      written.calls++;

      if (fate === 'to_hand_over') {
        if (position === 0) written.anchors.toHandOverId = id;
        continue;
      }
      if (fate === 'cancelled') {
        await services.lentRecords.cancel(id, actor.userId);
        written.calls++;
        if (written.anchors.cancelledId === null) {
          written.anchors.cancelledId = id;
        }
        continue;
      }

      await services.handOvers.handOver(
        id,
        {
          fromLocationId: places.siteId,
          ...(position % 2 === 0 ? { receivedBy: 'Front desk' } : {}),
        },
        actor.userId,
        true,
      );
      written.calls++;
      if (fate === 'on_consignment') {
        if (position === 1) written.anchors.onConsignmentId = id;
        continue;
      }

      const record = await services.lentRecords.findById(id, 'en');
      const soldYesterday = addDays(today, -1);

      /** Report sold for each line: all of it, or half, at least one. */
      const report = async (whole: boolean, movedTo?: string) => {
        await services.reportSold.report(
          id,
          {
            reportNumber: `R-${position}`,
            soldThrough: soldYesterday,
            ...(movedTo ? { expectedBack: movedTo } : {}),
            lines: record.lines.map((line) => ({
              lineId: line.id,
              quantity: whole
                ? line.stillWithThem
                : String(Math.max(1, Math.floor(Number(line.quantity) / 2))),
              unitPrice: priceOf.get(line.variantId) ?? '1.00',
              currency: 'CAD',
            })),
          },
          actor.userId,
          actor.membershipId,
        );
        written.calls++;
        written.sales++;
      };

      if (fate === 'sold_out') {
        await report(true);
        continue;
      }
      if (fate === 'partly_sold' || fate === 'day_moved') {
        await report(
          false,
          fate === 'day_moved'
            ? addDays(today, 45 + ((position * 3) % 40))
            : undefined,
        );
        if (position === 3) written.anchors.partlySoldId = id;
        continue;
      }
      if (fate === 'sold_and_back') await report(false);

      // What is left with the store, back to each item's own bin.
      const left = await services.lentRecords.findById(id, 'en');
      const piles = left.lines.flatMap((line) =>
        line.lots
          .filter((lot) => Number(lot.stillWithThem) > 0)
          .map((lot) => ({
            lineId: line.id,
            ...(lot.lotId ? { lotId: lot.lotId } : {}),
            quantity: lot.stillWithThem,
            condition: 'good' as const,
            toLocationId: homeOf.get(line.variantId) ?? places.keptAtId,
          })),
      );
      await services.takeBacks.takeBack(id, { piles }, actor.userId);
      written.calls++;
      if (fate === 'sold_and_back' && written.anchors.closedId === null) {
        written.anchors.closedId = id;
      }
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      written.refused++;
    }
  }

  return written;
}
