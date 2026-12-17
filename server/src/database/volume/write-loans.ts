import { HttpException } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { addDays } from '../../common/today';
import type { CloseDto } from '../../modules/loans/dto/close.dto';
import type { Database } from '../database.module';
import type { Services } from './services';

/** An item the year left enough of to lend: its code's shelf and what is free. */
export interface LoanItem {
  variantId: string;
  /** The bin its stock sits in: where a take-back puts goods back. */
  homeBinId: string;
  /** Whole units free and not expired, the seed's own count. */
  free: number;
}

/** Where a record stands at the year's end (ADR-099), by position. */
export type LentFate =
  | 'to_hand_over'
  | 'lent'
  | 'partly_back'
  | 'back'
  | 'closed'
  | 'moved'
  | 'cancelled';

/**
 * A lent record's fate by its position and never from the random source,
 * so the year before it is the year it was. Of every ten: one still to
 * hand over, two lent, one lent with its day moved, one partly back,
 * three closed by taking everything back, one closed with some of it
 * lost, damaged or handed out, and one cancelled. Four in ten are with a
 * holder at the year's end (lent, moved or partly back); every third of
 * those is dated late afterwards (dateLoans).
 */
export function lentFateOf(position: number): LentFate {
  switch (position % 10) {
    case 0:
      return 'to_hand_over';
    case 1:
    case 2:
      return 'lent';
    case 3:
      return 'partly_back';
    case 4:
    case 5:
    case 6:
      return 'back';
    case 7:
      return 'closed';
    case 8:
      return 'moved';
    default:
      return 'cancelled';
  }
}

/** A borrowed record's fate at the year's end. */
export type BorrowedFate =
  'borrowed' | 'moved' | 'partly_back' | 'back' | 'lost' | 'cancelled';

/**
 * A borrowed record's fate by position, as above. Of every ten: two
 * borrowed, one with its day moved, one partly given back, three given
 * back whole, one given back but for a part lost or damaged here, one
 * borrowed again for good measure and one cancelled.
 */
export function borrowedFateOf(position: number): BorrowedFate {
  switch (position % 10) {
    case 0:
    case 7:
    case 8:
      return 'borrowed';
    case 1:
      return 'moved';
    case 2:
      return 'partly_back';
    case 3:
    case 4:
    case 5:
      return 'back';
    case 6:
      return 'lost';
    default:
      return 'cancelled';
  }
}

/** How many lines a lent record has: the first of two kinds is the heavy one. */
export function lineCountOf(position: number): number {
  if (position === 0) return HEAVY_TO_HAND_OVER;
  if (position === 3) return HEAVY_PARTLY_BACK;
  return 1 + (position % 4);
}

/** The first record to hand over has this many lines: Hand over at large. */
export const HEAVY_TO_HAND_OVER = 8;
/** The first record partly back has this many lines: its page at large. */
export const HEAVY_PARTLY_BACK = 6;

/** The most of an item's free stock all the year's records together lend. */
const LENT_SHARE = 4;

/** What Lend and Borrowed leave perf and the plan check to find their way by. */
export interface LoanAnchors {
  /** A record to hand over with many lines, for Hand over's proposal. */
  toHandOverId: string | null;
  /** A record partly back with many lines, taken back in part. */
  lentId: string | null;
  /** A borrowed record partly given back. */
  borrowedId: string | null;
}

export interface WrittenLoans {
  lent: number;
  borrowed: number;
  /** Raised or moved by the seed and refused as a person's would be. */
  refused: number;
  /** Service calls made, for the seed's own count. */
  calls: number;
  anchors: LoanAnchors;
}

const WORDS = [
  'Moisture analyser, model MA-50',
  'Label printer, Zebra ZD421',
  'Pallet jack, 2,500 kg',
  'Bench scale, 3 kg',
  'Capsule counting tray, 100 cavity',
  'Induction sealer, bench model',
  'Display case, two doors',
  'Heat gun, 1,500 W',
] as const;

const CONDITIONS = [
  'Scuffed on one side; works.',
  'As new, in its box.',
  'Needs a new power lead.',
] as const;

/**
 * Goods with another party at the year's end (ADR-099, R11): `lent`
 * lent records and `borrowed` borrowed ones, each in the state its
 * position says (lentFateOf, borrowedFateOf), through the services as a
 * person would use them. A step the server refuses, such as goods a
 * confirmed sale holds, is counted and left, as a person's would be. No
 * draw from the random source. Dated afterwards by dateLoans, since no
 * route takes a day already past.
 */
export async function writeLoans(
  services: Services,
  items: readonly LoanItem[],
  partners: {
    customers: readonly string[];
    suppliers: readonly string[];
  },
  places: { siteId: string; keptAtId: string },
  counts: { lent: number; borrowed: number },
  actorId: string,
  today: string,
): Promise<WrittenLoans> {
  const written: WrittenLoans = {
    lent: 0,
    borrowed: 0,
    refused: 0,
    calls: 0,
    anchors: { toHandOverId: null, lentId: null, borrowedId: null },
  };

  /** What each item is lent so far, so no item is lent more than its share. */
  const lentOf = new Map<string, number>();
  let cursor = 0;

  function lines(count: number, handedOver: boolean) {
    const chosen: { variantId: string; quantity: string }[] = [];
    for (
      let tried = 0;
      tried < items.length && chosen.length < count;
      tried++
    ) {
      const item = items[cursor++ % items.length];
      const quantity = Math.max(2, Math.min(12, Math.floor(item.free / 20)));
      const lent = lentOf.get(item.variantId) ?? 0;
      if (lent + quantity > item.free / LENT_SHARE) continue;
      if (handedOver) lentOf.set(item.variantId, lent + quantity);
      chosen.push({ variantId: item.variantId, quantity: String(quantity) });
    }
    return chosen;
  }

  const homeOf = new Map(items.map((item) => [item.variantId, item.homeBinId]));

  for (let position = 0; position < counts.lent; position++) {
    const fate = lentFateOf(position);
    const repair = position % 6 === 4 && partners.suppliers.length > 0;
    const ourOwn = position % 6 === 5;

    try {
      const chosen = lines(
        lineCountOf(position),
        fate !== 'to_hand_over' && fate !== 'cancelled',
      );
      if (chosen.length === 0) {
        written.refused++;
        continue;
      }

      const { id } = await services.lentRecords.raise(
        {
          ...(ourOwn
            ? { whoAndWhere: `Sales team, show kit ${position}` }
            : {
                partnerId: repair
                  ? partners.suppliers[position % partners.suppliers.length]
                  : partners.customers[
                      (position * 7) % partners.customers.length
                    ],
              }),
          purpose: repair
            ? 'repair'
            : position % 2 === 0
              ? 'show'
              : 'try_or_use',
          expectedBack: addDays(today, 7 + ((position * 3) % 40)),
          ...(repair ? { theirReference: `REP-${4000 + position}` } : {}),
          lines: chosen,
        },
        actorId,
      );
      written.lent++;
      written.calls++;

      if (fate === 'to_hand_over') {
        if (position === 0) written.anchors.toHandOverId = id;
        continue;
      }
      if (fate === 'cancelled') {
        await services.lentRecords.cancel(id, actorId);
        written.calls++;
        continue;
      }

      await services.handOvers.handOver(
        id,
        {
          fromLocationId: places.siteId,
          ...(position % 2 === 0 ? { receivedBy: 'Front desk' } : {}),
        },
        actorId,
        true,
      );
      written.calls++;

      if (fate === 'moved') {
        await services.dayMoves.move(
          id,
          {
            expectedBack: addDays(today, 21 + ((position * 3) % 40)),
            reason: 'Their own date moved.',
          },
          actorId,
        );
        written.calls++;
      }
      if (fate === 'lent' || fate === 'moved') continue;

      const record = await services.lentRecords.findById(id, 'en');
      const piles = record.lines.flatMap((line, at) =>
        line.lots.map((lot) => ({ line, lot, at })),
      );
      const back = (entry: (typeof piles)[number], quantity: string) => ({
        lineId: entry.line.id,
        ...(entry.lot.lotId ? { lotId: entry.lot.lotId } : {}),
        quantity,
        condition: 'good' as const,
        toLocationId: homeOf.get(entry.line.variantId) ?? places.keptAtId,
      });

      if (fate === 'partly_back') {
        // The first line whole, or half of a single line's first lot.
        const first = piles.filter((entry) => entry.at === 0);
        const whole = record.lines.length > 1;
        await services.takeBacks.takeBack(
          id,
          {
            piles: (whole ? first : first.slice(0, 1)).map((entry) =>
              back(
                entry,
                whole
                  ? entry.lot.stillWithThem
                  : String(Math.floor(Number(entry.lot.stillWithThem) / 2)),
              ),
            ),
          },
          actorId,
        );
        written.calls++;
        if (position === 3) written.anchors.lentId = id;
        continue;
      }

      if (fate === 'back') {
        await services.takeBacks.takeBack(
          id,
          { piles: piles.map((entry) => back(entry, entry.lot.stillWithThem)) },
          actorId,
        );
        written.calls++;
        continue;
      }

      // Closed: the first line back whole, the rest lost, damaged or
      // handed out; a single line is handed out.
      const rest = record.lines.length > 1 ? 1 : 0;
      if (rest === 1) {
        await services.takeBacks.takeBack(
          id,
          {
            piles: piles
              .filter((entry) => entry.at === 0)
              .map((entry) => back(entry, entry.lot.stillWithThem)),
          },
          actorId,
        );
        written.calls++;
      }
      const outcomes = ['lost', 'damaged', 'handed_out'] as const;
      const closing: CloseDto = {
        piles: piles
          .filter((entry) => entry.at >= rest)
          .map((entry, index) => {
            const outcome = rest === 0 ? 'handed_out' : outcomes[index % 3];
            return {
              lineId: entry.line.id,
              ...(entry.lot.lotId ? { lotId: entry.lot.lotId } : {}),
              quantity: entry.lot.stillWithThem,
              outcome,
              ...(outcome === 'handed_out'
                ? {}
                : {
                    note: outcome === 'lost' ? 'Lost in transit.' : 'Broken.',
                  }),
            };
          }),
      };
      await services.closes.close(id, closing, actorId);
      written.calls++;
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      written.refused++;
    }
  }

  for (let position = 0; position < counts.borrowed; position++) {
    const fate = borrowedFateOf(position);
    const owners = [...partners.suppliers, ...partners.customers];
    const owner = owners[(position * 5) % owners.length];

    try {
      const count = 1 + (position % 3);
      const { id } = await services.borrowedRecords.record(
        {
          partnerId: owner,
          purpose: 'to_use',
          giveBackBy: addDays(today, 5 + ((position * 4) % 30)),
          ...(position % 2 === 0
            ? { theirReference: `Loan ${7000 + position}` }
            : {}),
          conditionOnArrival: CONDITIONS[position % CONDITIONS.length],
          lines: Array.from({ length: count }, (_, at) => ({
            description: WORDS[(position + at) % WORDS.length],
            ...(at === 0 ? { lotOrSerial: `SN ${1000 + position}` } : {}),
            quantity: String(1 + ((position + at) % 3)),
            locationId: places.keptAtId,
          })),
        },
        actorId,
      );
      written.borrowed++;
      written.calls++;

      if (fate === 'borrowed') continue;
      if (fate === 'cancelled') {
        await services.borrowedCorrections.cancel(
          id,
          { reason: 'Recorded by mistake.' },
          actorId,
        );
        written.calls++;
        continue;
      }
      if (fate === 'moved') {
        await services.borrowedCorrections.moveDay(
          id,
          {
            giveBackBy: addDays(today, 35 + ((position * 4) % 30)),
            reason: 'Their own date moved.',
          },
          actorId,
        );
        written.calls++;
        continue;
      }

      const record = await services.borrowedRecords.findById(id, 'en');
      const all = record.lines.map((line) => ({
        lineId: line.id,
        quantity: line.stillHere,
      }));
      if (fate === 'partly_back') {
        await services.borrowedRecords.giveBack(
          id,
          { lines: all.slice(0, 1) },
          actorId,
        );
        written.calls++;
        if (written.anchors.borrowedId === null && count === 3) {
          written.anchors.borrowedId = id;
        }
        continue;
      }
      if (fate === 'back') {
        await services.borrowedRecords.giveBack(id, { lines: all }, actorId);
        written.calls++;
        continue;
      }
      // Lost: all given back but the last line, which is lost or damaged.
      if (all.length > 1) {
        await services.borrowedRecords.giveBack(
          id,
          { lines: all.slice(0, -1) },
          actorId,
        );
        written.calls++;
      }
      await services.borrowedRecords.lostOrDamaged(
        id,
        {
          lines: all.slice(-1),
          whatHappened: 'Damaged when a shelf gave way.',
          ownerToldOn: today,
        },
        actorId,
      );
      written.calls++;
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      written.refused++;
    }
  }

  return written;
}

/**
 * Dates what writeLoans left all written today (ADR-099, R11), in one
 * statement each, by position among an organization's records in the
 * order they were numbered, never from the random source:
 *
 * - **Every third record of each kind with a holder is late,** by 1 to 45
 *   days, numbered by kind so the loans are dated as they were before
 *   consignment records joined them, its day moved along with its day
 *   expected back, since no route takes a day already past (R2, R6).
 * - **Raised across the year:** the open ones in the last two months, the
 *   closed and cancelled ones over the year before, a late one before its
 *   own day; handed over a day after it was raised, taken back four days
 *   after that and closed six.
 *
 * A record's movements keep the day they were written: a ledger row is
 * never edited. Consignment records (write-consignment.ts) are dated with
 * them, being lent records of a second kind, and their reports three days
 * after they were handed over.
 */
export async function dateLoans(
  db: Database,
  organizationId: string,
  today: string,
): Promise<void> {
  const org = sql`${organizationId}::uuid`;
  const day = sql`${today}::date`;

  await db.execute(sql`
    with numbered as (
      select id, row_number() over (partition by kind order by number) as rn
      from lent_records
      where organization_id = ${org} and status = 'lent'
    )
    update lent_records r
    set expected_back = ${day} - (1 + (n.rn * 7) % 45)::int
    from numbered n
    where r.id = n.id and n.rn % 3 = 0
  `);
  await db.execute(sql`
    update lent_record_day_moves m
    set to_day = r.expected_back, from_day = r.expected_back - 10
    from lent_records r
    where m.lent_record_id = r.id and m.organization_id = ${org}
      and r.status = 'lent' and r.expected_back < ${day}
  `);
  await db.execute(sql`
    with numbered as (
      select id, row_number() over (partition by kind order by number) as rn
      from lent_records where organization_id = ${org}
    )
    update lent_records r
    set created_at = case
        when r.status = 'lent' and r.expected_back < ${day}
          then (r.expected_back - (14 + n.rn % 20)::int)::timestamptz
        when r.status in ('lent', 'to_hand_over')
          then now() - make_interval(days => (3 + (n.rn * 7) % 53)::int)
        else now() - make_interval(days => (60 + (n.rn * 11) % 300)::int)
      end
    from numbered n
    where r.id = n.id
  `);
  await db.execute(sql`
    update lent_records
    set handed_over_at = created_at + interval '1 day'
    where organization_id = ${org} and handed_over_at is not null
  `);
  for (const [table, days] of [
    ['lent_record_take_backs', 4],
    ['lent_record_closes', 6],
  ] as const) {
    await db.execute(sql`
      update ${sql.identifier(table)} t
      set created_at = least(now(), r.handed_over_at + make_interval(days => ${days}::int))
      from lent_records r
      where t.lent_record_id = r.id and t.organization_id = ${org}
    `);
  }
  // A consignment record's reports (ADR-099, amended): made three days
  // after it was handed over, each covering up to the day before.
  await db.execute(sql`
    update lent_record_sales s
    set created_at = least(now(), r.handed_over_at + interval '3 days'),
        sold_through =
          (least(now(), r.handed_over_at + interval '3 days'))::date - 1
    from lent_records r
    where s.lent_record_id = r.id and s.organization_id = ${org}
  `);

  await db.execute(sql`
    with numbered as (
      select id, row_number() over (order by number) as rn
      from borrowed_records
      where organization_id = ${org} and status = 'borrowed'
    )
    update borrowed_records r
    set give_back_by = ${day} - (1 + (n.rn * 5) % 30)::int
    from numbered n
    where r.id = n.id and n.rn % 3 = 0
  `);
  await db.execute(sql`
    update borrowed_record_day_moves m
    set to_day = r.give_back_by, from_day = r.give_back_by - 10
    from borrowed_records r
    where m.borrowed_record_id = r.id and m.organization_id = ${org}
      and r.status = 'borrowed' and r.give_back_by < ${day}
  `);
  await db.execute(sql`
    with numbered as (
      select id, row_number() over (order by number) as rn
      from borrowed_records where organization_id = ${org}
    )
    update borrowed_records r
    set created_at = case
        when r.status = 'borrowed' and r.give_back_by < ${day}
          then (r.give_back_by - (10 + n.rn % 15)::int)::timestamptz
        when r.status = 'borrowed'
          then now() - make_interval(days => (3 + (n.rn * 7) % 47)::int)
        else now() - make_interval(days => (40 + (n.rn * 11) % 300)::int)
      end
    from numbered n
    where r.id = n.id
  `);
  await db.execute(sql`
    update borrowed_record_settlements s
    set created_at = least(now(), r.created_at + interval '5 days')
    from borrowed_records r
    where s.borrowed_record_id = r.id and s.organization_id = ${org}
  `);
}
