import { HttpException } from '@nestjs/common';

import type { ShipBackService } from '../../modules/supplier-returns/ship-back.service';
import type { SupplierAnswersService } from '../../modules/supplier-returns/supplier-answers.service';
import type { SupplierReturnsService } from '../../modules/supplier-returns/supplier-returns.service';
import {
  SUPPLIER_CREDIT_KINDS,
  SUPPLIER_RETURN_REASONS,
  type SupplierReturnReason,
} from '../schema';

/** One line of a purchase received in full, as the seed bookkeeps it. */
export interface ReceivedLine {
  variantId: string;
  /** The lot it was received into; none for an item without lots. */
  lotId: string | null;
  /** Whole units, the seed's own count, never sent as a number. */
  quantity: number;
  /** Bought with a price, which a credit can follow. */
  priced: boolean;
}

export interface ReceivedPurchase {
  orderId: string;
  lines: ReceivedLine[];
}

/**
 * A return's fate (ADR-098): how far it got by the year's end, by position
 * and never from the random source, so the year before it is the year it
 * was. Of every ten, one still open, two sent and waiting for the
 * supplier, six answered and one cancelled; and of the answered, one in
 * four times five, every twentieth return, says Nothing on every line and
 * so closes at Ship back.
 */
export type Fate = 'open' | 'sent' | 'answered' | 'nothing' | 'cancelled';

export function fateOf(position: number): Fate {
  switch (position % 10) {
    case 0:
      return 'open';
    case 1:
    case 2:
      return 'sent';
    case 9:
      return 'cancelled';
    default:
      return position % 20 === 5 ? 'nothing' : 'answered';
  }
}

/** Every third answered return is credited for less than was expected. */
export const SHORT_CREDIT_EVERY = 3;

/**
 * Which purchases have a return, by position among those received in
 * full: one in `every`, the last of each run, so a short year has none
 * rather than a return of its first purchase.
 */
export function hasReturn(index: number, every: number): boolean {
  return (index + 1) % every === 0;
}

/** The reasons a return gives, in turn; Other asks for a note, so is left. */
const REASONS = SUPPLIER_RETURN_REASONS.filter(
  (reason) => reason !== 'other',
) as SupplierReturnReason[];

const CARRIERS = ['Purolator', 'Canada Post', 'UPS', 'FedEx'] as const;

/** Whole cents of a decimal string such as '72.000000', without a float. */
export function centsOf(amount: string): bigint {
  const [whole, fraction = ''] = amount.split('.');
  return BigInt(whole) * 100n + BigInt(`${fraction}00`.slice(0, 2));
}

export function moneyOf(cents: bigint): string {
  const whole = cents / 100n;
  const part = cents % 100n;
  return `${whole}.${String(part).padStart(2, '0')}`;
}

/** What the credit is, for a return answered short: nine tenths, rounded down. */
export function shortCredit(cents: bigint): bigint {
  return (cents * 9n) / 10n;
}

export interface WrittenReturns {
  raised: number;
  shipped: number;
  answered: number;
  cancelled: number;
  /** Raised or shipped back by the seed and refused as a person's would be. */
  refused: number;
  /** Service calls made, for the seed's own count. */
  calls: number;
}

/**
 * Returns to suppliers at the year's end (ADR-098), one purchase in
 * `1 / share` that was received in full: one or two of its lines, a
 * twentieth of what came, each shipped back and answered as its position
 * says (fateOf). A return the server refuses, such as goods a confirmed
 * sale holds, is counted and left, as a person's would be. No draw from
 * the random source.
 */
export async function writeSupplierReturns(
  services: {
    supplierReturns: SupplierReturnsService;
    shipBacks: ShipBackService;
    supplierAnswers: SupplierAnswersService;
  },
  purchases: readonly ReceivedPurchase[],
  share: number,
  actorId: string,
  today: string,
): Promise<WrittenReturns> {
  const every = Math.round(1 / share);
  const written: WrittenReturns = {
    raised: 0,
    shipped: 0,
    answered: 0,
    cancelled: 0,
    refused: 0,
    calls: 0,
  };
  let position = 0;

  for (const [index, purchase] of purchases.entries()) {
    if (!hasReturn(index, every)) continue;

    const fate = fateOf(position);
    const mine = position++;

    try {
      const lines = purchase.lines.slice(0, 1 + (mine % 2)).map((line, at) => {
        const quantity = String(Math.max(1, Math.floor(line.quantity / 20)));
        const credited = line.priced && fate !== 'nothing';
        return {
          variantId: line.variantId,
          ...(line.lotId
            ? { lots: [{ lotId: line.lotId, quantity }] }
            : { quantity }),
          reason: REASONS[(mine + at) % REASONS.length],
          answerWanted: credited ? ('credit' as const) : ('none' as const),
        };
      });

      const { id } = await services.supplierReturns.raise(
        {
          orderId: purchase.orderId,
          // Their number, given on every second return; the rest are
          // added later, as often as not (ADR-098, 10a).
          ...(mine % 2 === 0
            ? { supplierReturnNumber: `RMA-${String(mine).padStart(5, '0')}` }
            : {}),
          lines,
        },
        actorId,
      );
      written.raised++;
      written.calls++;

      if (fate === 'open') continue;

      if (fate === 'cancelled') {
        await services.supplierReturns.cancel(id, actorId);
        written.cancelled++;
        written.calls++;
        continue;
      }

      await services.shipBacks.shipBack(
        id,
        {
          carrier: CARRIERS[mine % CARRIERS.length],
          trackingNumber: `TRK-${String(mine).padStart(6, '0')}`,
          ...(mine % 3 === 0 ? { collectedBy: 'Dock lead' } : {}),
        },
        actorId,
      );
      written.shipped++;
      written.calls++;

      if (fate === 'sent') continue;

      // Closed already at Ship back: every line said Nothing.
      if (lines.every((line) => line.answerWanted === 'none')) continue;

      const expected = await services.supplierReturns.findById(
        id,
        true,
        'en',
        false,
      );
      const short = mine % SHORT_CREDIT_EVERY === 0;
      await services.supplierAnswers.record(
        id,
        {
          lines: expected.lines.map((line) => ({
            lineId: line.id,
            answer: line.answerWanted,
          })),
          credits: (expected.creditExpected ?? []).map((money) => {
            const wanted = centsOf(money.amount);
            return {
              currency: money.currency,
              kind: SUPPLIER_CREDIT_KINDS[mine % SUPPLIER_CREDIT_KINDS.length],
              reference: `CN-${String(mine).padStart(6, '0')}`,
              creditDate: today,
              amount: moneyOf(short ? shortCredit(wanted) : wanted),
              ...(short ? { note: 'Restocking fee' } : {}),
            };
          }),
        },
        actorId,
      );
      written.answered++;
      written.calls += 2;
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      written.refused++;
    }
  }

  return written;
}
