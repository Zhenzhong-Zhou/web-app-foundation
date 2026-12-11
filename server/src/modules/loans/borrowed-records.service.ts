import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import { readableQuantity } from '../../common/readable-quantity';
import { recordContext } from '../../core/audit/audit-context';
import { todayOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import {
  type BorrowedOutcome,
  type BorrowedPurpose,
  borrowedRecordLines,
  borrowedRecords,
  borrowedRecordSettlementLines,
  borrowedRecordSettlements,
  type BorrowedRecordStatus,
  partners,
  productVariants,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { refuseHolderPlaces } from '../locations/holder-places';
import { openSeries, takeNumber } from '../numbering/document-numbers';
import { itemName, namesIn } from '../stock/item-name';
import { atLine } from './at-line';
import type {
  BorrowedRecordDayMove,
  BorrowedRecordDetail,
  BorrowedRecordLine,
  BorrowedRecordSettlement,
} from './dto/borrowed-record-response.dto';
import type {
  BorrowedPartDto,
  BorrowedRecordLineDto,
  GiveBackDto,
  LostOrDamagedDto,
  RecordBorrowedDto,
} from './dto/record-borrowed.dto';
import { daysLateToGiveBack } from './due-back';
import { assertOwnPlaces } from './hand-over.service';

/** A borrowed record that does not exist, or is another organization's. */
export const NO_SUCH_BORROWED = () =>
  t({
    id: 'loans.suchBorrowedRecord',
    defaultMessage: 'No such borrowed record',
  });

/** A line checked, with its item's code as the record keeps it. */
export interface CheckedLine {
  variantId: string | null;
  sku: string | null;
  description: string | null;
  lotOrSerial: string | null;
  locationId: string;
  quantity: string;
}

/** A line as a settlement names it. */
interface HeldLine {
  id: string;
  /** Its code, or its words: how its refusals and History name it. */
  said: string;
}

/**
 * Borrowed records (ADR-099, R7, Q2a): another party's goods kept here,
 * recorded, given back in parts, and lost or damaged here, each with the
 * day the owner was told. Outside stock: nothing here writes a movement,
 * On hand or a value, and nothing in stock reads these tables.
 */
@Injectable()
export class BorrowedRecordsService {
  private readonly logger = new Logger(BorrowedRecordsService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /** A record with its lines, each item named in the reader's language. */
  findById(
    borrowedRecordId: string,
    locale: Locale,
  ): Promise<BorrowedRecordDetail> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const org = sql`${organizationId}::uuid`;
      const { rows } = await tx.execute<{
        id: string;
        number: string;
        status: BorrowedRecordStatus;
        partner_id: string;
        partner_name: string;
        purpose: BorrowedPurpose;
        contact: string | null;
        give_back_by: string;
        their_reference: string | null;
        condition_on_arrival: string | null;
        note: string | null;
        recorded_by_name: string;
        created_at: Date;
        cancelled_at: Date | null;
        cancelled_by_name: string | null;
        cancel_reason: string | null;
      }>(sql`
        select b.id, b.number, b.status, b.partner_id,
          p.name as partner_name, b.purpose, b.contact,
          b.give_back_by::text as give_back_by, b.their_reference,
          b.condition_on_arrival, b.note, u.name as recorded_by_name,
          b.created_at, b.cancelled_at, cu.name as cancelled_by_name,
          b.cancel_reason
        from borrowed_records b
        join partners p
          on p.id = b.partner_id and p.organization_id = ${org}
        join users u on u.id = b.created_by
        left join users cu on cu.id = b.cancelled_by
        where b.organization_id = ${org}
          and b.id = ${borrowedRecordId}::uuid
      `);

      const [row] = rows;
      if (!row) throw new NotFoundException(NO_SUCH_BORROWED());
      const today = await todayOf(tx, organizationId);

      return {
        id: row.id,
        number: row.number,
        status: row.status,
        partnerId: row.partner_id,
        partnerName: row.partner_name,
        purpose: row.purpose,
        contact: row.contact,
        giveBackBy: row.give_back_by,
        daysLate: daysLateToGiveBack(row.status, row.give_back_by, today),
        theirReference: row.their_reference,
        conditionOnArrival: row.condition_on_arrival,
        note: row.note,
        recordedByName: row.recorded_by_name,
        createdAt: new Date(row.created_at),
        cancelledAt: row.cancelled_at && new Date(row.cancelled_at),
        cancelledByName: row.cancelled_by_name,
        cancelReason: row.cancel_reason,
        lines: await linesOf(tx, organizationId, row.id, locale),
        settlements: await settlementsOf(tx, organizationId, row.id),
        dayMoves: await dayMovesOf(tx, organizationId, row.id),
      };
    });
  }

  /**
   * Records borrowed goods, with their number (R7). Nothing enters stock.
   *
   * Refusals come before any write, each saying what to do: why Other
   * with no note, a line with an item and words or neither (400); an item
   * or a place of another organization, and a day to give back before
   * today in the organization's days (400); a partner of another
   * organization (400) or retired (409); a holder's place to keep them at
   * (409), as every route that takes a place refuses it (R1).
   */
  async record(
    input: RecordBorrowedDto,
    actorId: string,
  ): Promise<{ id: string }> {
    if (input.purpose === 'other' && !input.note) {
      throw new BadRequestException(
        t({
          id: 'loans.borrowed.otherNeedsNote',
          defaultMessage:
            'Why is Other, so the note needs to say why the goods are here.',
        }),
      );
    }

    const recorded = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const places = input.lines.map((line) => line.locationId);
        await refuseHolderPlaces(tx, organizationId, places);
        await assertOwnPlaces(tx, organizationId, places);
        const lines = await checkedLines(tx, organizationId, input.lines);
        const today = await todayOf(tx, organizationId);
        if (input.giveBackBy < today) {
          throw new BadRequestException(
            t({
              id: 'loans.dayPast',
              defaultMessage: 'Choose today or a later day.',
            }),
          );
        }
        await assertOwner(tx, organizationId, input.partnerId);

        // After every refusal, so a refused record leaves no gap in the
        // series; opened first for an organization registered while the
        // deploy went on, which has no row for it yet.
        await openSeries(tx, organizationId, 'borrowed_record');
        const number = await takeNumber(
          tx,
          organizationId,
          'borrowed_record',
          today,
        );

        const [row] = await tx
          .insert(borrowedRecords)
          .values({
            organizationId,
            number,
            partnerId: input.partnerId,
            purpose: input.purpose,
            contact: input.contact || null,
            giveBackBy: input.giveBackBy,
            theirReference: input.theirReference || null,
            conditionOnArrival: input.conditionOnArrival || null,
            note: input.note || null,
            createdBy: actorId,
          })
          .returning({
            id: borrowedRecords.id,
            number: borrowedRecords.number,
          });

        await tx.insert(borrowedRecordLines).values(
          lines.map((line) => ({
            organizationId,
            borrowedRecordId: row.id,
            ...line,
          })),
        );
        return { ...row, lines };
      },
    );

    // What was borrowed, for History: each item's code or the thing's
    // words, and how many. The condition and the note stay on the record
    // (ADR-018).
    recordContext({
      items: recorded.lines.map(
        (line) =>
          `${line.sku ?? line.description} ${readableQuantity(line.quantity)}`,
      ),
    });
    this.logger.log(`Borrowed record ${recorded.number} recorded`);
    return { id: recorded.id };
  }

  /** Give back… (R7): what goes back to its owner; at none here, closed. */
  async giveBack(
    borrowedRecordId: string,
    input: GiveBackDto,
    actorId: string,
  ): Promise<void> {
    await this.settle(borrowedRecordId, input.lines, actorId, {
      outcome: 'given_back',
      whatHappened: null,
      ownerToldOn: null,
    });
  }

  /**
   * Lost or damaged here (R7, E6): how many, what happened and the day the
   * owner was told, which is today or before; at none here, closed.
   */
  async lostOrDamaged(
    borrowedRecordId: string,
    input: LostOrDamagedDto,
    actorId: string,
  ): Promise<void> {
    await this.settle(borrowedRecordId, input.lines, actorId, {
      outcome: 'lost_or_damaged',
      whatHappened: input.whatHappened,
      ownerToldOn: input.ownerToldOn,
    });
  }

  /**
   * A part settled, either way: the record's row locked first, so two
   * saves sent at once cannot settle the same unit twice (E7); each line
   * this record's, once, and no more than is still here; the record
   * closed at none still here.
   */
  private async settle(
    borrowedRecordId: string,
    parts: BorrowedPartDto[],
    actorId: string,
    how: {
      outcome: BorrowedOutcome;
      whatHappened: string | null;
      ownerToldOn: string | null;
    },
  ): Promise<void> {
    const done = await this.tenantDb.transaction(async (tx, organizationId) => {
      const [row] = await tx
        .select({
          id: borrowedRecords.id,
          number: borrowedRecords.number,
          status: borrowedRecords.status,
        })
        .from(borrowedRecords)
        .where(
          and(
            eq(borrowedRecords.organizationId, organizationId),
            eq(borrowedRecords.id, borrowedRecordId),
          ),
        )
        .for('update');
      if (!row) throw new NotFoundException(NO_SUCH_BORROWED());
      if (row.status !== 'borrowed') throw notBorrowed(row);
      if (
        how.ownerToldOn !== null &&
        how.ownerToldOn > (await todayOf(tx, organizationId))
      ) {
        throw new BadRequestException(
          t({
            id: 'loans.borrowed.toldLater',
            defaultMessage:
              'Choose the day the owner was told: today or an earlier day.',
          }),
        );
      }

      const held = await heldLinesOf(tx, organizationId, row.id);
      const byId = new Map(held.map((line) => [line.id, line]));
      const seen = new Set<string>();
      for (const part of parts) {
        const line = byId.get(part.lineId);
        if (!line) {
          throw new BadRequestException(
            t({
              id: 'loans.borrowed.suchLine',
              defaultMessage:
                'That line is not on this borrowed record. Open the record again.',
            }),
          );
        }
        if (seen.has(part.lineId)) {
          throw new BadRequestException(
            t(
              {
                id: 'loans.borrowed.lineTwice',
                defaultMessage:
                  '{what} is listed twice. Put all of it on one line.',
              },
              { what: line.said },
            ),
          );
        }
        seen.add(part.lineId);
      }
      await assertStillHere(tx, organizationId, row.id, parts);

      const [settlement] = await tx
        .insert(borrowedRecordSettlements)
        .values({
          organizationId,
          borrowedRecordId: row.id,
          ...how,
          recordedBy: actorId,
        })
        .returning({ id: borrowedRecordSettlements.id });
      await tx.insert(borrowedRecordSettlementLines).values(
        parts.map((part) => ({
          organizationId,
          settlementId: settlement.id,
          borrowedRecordLineId: part.lineId,
          quantity: part.quantity,
        })),
      );

      const closed = await nothingHere(tx, organizationId, row.id);
      if (closed) {
        await tx
          .update(borrowedRecords)
          .set({ status: 'closed' })
          .where(
            and(
              eq(borrowedRecords.organizationId, organizationId),
              eq(borrowedRecords.id, row.id),
            ),
          );
      }
      return {
        row,
        closed,
        items: parts.map(
          (part) =>
            `${byId.get(part.lineId)!.said} ${readableQuantity(part.quantity)}`,
        ),
      };
    });

    // What went, for History; what happened stays on the record (ADR-018).
    recordContext({
      items: done.items,
      ...(how.ownerToldOn ? { ownerToldOn: how.ownerToldOn } : {}),
      ...(done.closed ? { closed: true } : {}),
    });
    this.logger.log(`Borrowed record ${done.row.number} ${how.outcome}`);
  }
}

/**
 * Why a record that is not borrowed has nothing here to settle, move or
 * change (R7; S19a): closed, or cancelled.
 */
export function notBorrowed(row: {
  number: string;
  status: BorrowedRecordStatus;
}): ConflictException {
  return new ConflictException(
    row.status === 'cancelled'
      ? t(
          {
            id: 'loans.borrowed.cancelled',
            defaultMessage:
              '{number} is cancelled, so nothing on it is here. Record borrowed goods… records them again.',
          },
          { number: row.number },
        )
      : t(
          {
            id: 'loans.borrowed.closed',
            defaultMessage:
              '{number} is closed: nothing of it is still here. Undo its last step to change it.',
          },
          { number: row.number },
        ),
  );
}

/**
 * The partner whose goods they are: this organization's (400), and in use
 * (409), as a retired partner takes no new orders (ADR-026).
 *
 * The same partner rule as lent-records.service.ts's assertLendable,
 * kept a copy (review 52): each refuses in its own words. Extracted with the
 * loans' other copies, filed for branch 4.
 */
export async function assertOwner(
  tx: Transaction,
  organizationId: string,
  partnerId: string,
): Promise<void> {
  const [partner] = await tx
    .select({ name: partners.name, isActive: partners.isActive })
    .from(partners)
    .where(
      and(
        eq(partners.organizationId, organizationId),
        eq(partners.id, partnerId),
      ),
    );
  if (!partner) {
    throw new BadRequestException(
      t({
        id: 'loans.suchPartner',
        defaultMessage:
          'That partner is not in this organization. Choose one from the list.',
      }),
    );
  }
  if (!partner.isActive) {
    throw new ConflictException(
      t(
        {
          id: 'loans.borrowed.partnerRetired',
          defaultMessage:
            '{name} is retired. Bring them back into use in Partners first, or choose another owner.',
        },
        { name: partner.name },
      ),
    );
  }
}

/**
 * Each line's item, this organization's (400), with its code kept; or its
 * words where it is none. An item and words both, or neither, is refused.
 */
export async function checkedLines(
  tx: Transaction,
  organizationId: string,
  lines: BorrowedRecordLineDto[],
): Promise<CheckedLine[]> {
  const ids = lines.flatMap((line) => (line.variantId ? [line.variantId] : []));
  const found = ids.length
    ? await tx
        .select({ id: productVariants.id, sku: productVariants.sku })
        .from(productVariants)
        .where(
          and(
            eq(productVariants.organizationId, organizationId),
            inArray(productVariants.id, ids),
          ),
        )
    : [];
  const skus = new Map(found.map((variant) => [variant.id, variant.sku]));
  return lines.map((line) => {
    if (Boolean(line.variantId) === Boolean(line.description)) {
      throw new BadRequestException(
        t({
          id: 'loans.borrowed.itemOrWords',
          defaultMessage:
            'Choose an item of yours, or say in a few words what it is, not both.',
        }),
      );
    }
    const sku = line.variantId ? skus.get(line.variantId) : null;
    if (sku === undefined) {
      throw new BadRequestException(
        t({
          id: 'loans.suchItem',
          defaultMessage:
            'That item is not in this organization. Choose one from the list.',
        }),
      );
    }
    return {
      variantId: line.variantId ?? null,
      sku,
      description: line.variantId ? null : line.description!,
      lotOrSerial: line.lotOrSerial || null,
      locationId: line.locationId,
      quantity: line.quantity,
    };
  });
}

/**
 * Each line of a record, and how much of it is still here: borrowed less
 * every part settled and still standing, given back or lost or damaged,
 * worked out in SQL (ADR-025). Columns id, said (its code or its words)
 * and still_here.
 */
function stillHereOf(organizationId: string, borrowedRecordId: string) {
  const org = sql`${organizationId}::uuid`;
  return sql`
    select l.id, coalesce(l.sku, l.description) as said,
      l.quantity - coalesce((
        select sum(sl.quantity) from borrowed_record_settlement_lines sl
        join borrowed_record_settlements st
          on st.id = sl.settlement_id
          and st.organization_id = ${org}
        where sl.organization_id = ${org}
          and sl.borrowed_record_line_id = l.id
          and st.undone_at is null
      ), 0) as still_here
    from borrowed_record_lines l
    where l.organization_id = ${org}
      and l.borrowed_record_id = ${borrowedRecordId}::uuid
  `;
}

/** A record's lines, as its settlements name them. */
async function heldLinesOf(
  tx: Transaction,
  organizationId: string,
  borrowedRecordId: string,
): Promise<HeldLine[]> {
  const { rows } = await tx.execute<{ id: string; said: string }>(sql`
    select h.id, h.said
    from (${stillHereOf(organizationId, borrowedRecordId)}) h
    order by h.id
  `);
  return rows;
}

/**
 * No more of a line than is still here, compared in SQL (ADR-025):
 * refused at that line, saying how many are.
 */
async function assertStillHere(
  tx: Transaction,
  organizationId: string,
  borrowedRecordId: string,
  parts: BorrowedPartDto[],
): Promise<void> {
  const { rows } = await tx.execute<{
    id: string;
    said: string;
    still_here: string;
  }>(sql`
    select h.id, h.said, h.still_here::numeric(18, 4)::text as still_here
    from (${stillHereOf(organizationId, borrowedRecordId)}) h
    join (values ${sql.join(
      parts.map(
        (part) => sql`(${part.lineId}::uuid, ${part.quantity}::numeric)`,
      ),
      sql`, `,
    )}) as p (line_id, quantity)
      on p.line_id = h.id
    where p.quantity > h.still_here
    order by h.id
    limit 1
  `);
  const [over] = rows;
  if (!over) return;
  const count = readableQuantity(over.still_here);
  throw new ConflictException(
    atLine(
      t(
        {
          id: 'loans.borrowed.moreThanHere',
          defaultMessage:
            'Only {count} of {what} {count, select, 1 {is} other {are}} still here. Choose no more than that.',
        },
        { count, what: over.said },
      ),
      over.id,
    ),
  );
}

/** Whether nothing of the record is still here: it closes itself. */
async function nothingHere(
  tx: Transaction,
  organizationId: string,
  borrowedRecordId: string,
): Promise<boolean> {
  const { rows } = await tx.execute<{ none: boolean }>(sql`
    select bool_and(h.still_here = 0) as none
    from (${stillHereOf(organizationId, borrowedRecordId)}) h
  `);
  return rows[0].none;
}

/**
 * A record's lines as the read sends them, each item named in the
 * reader's language, with what went back, what was lost or damaged, and
 * what is still here, an undone part counting for none.
 */
async function linesOf(
  tx: Transaction,
  organizationId: string,
  borrowedRecordId: string,
  locale: Locale,
): Promise<BorrowedRecordLine[]> {
  const org = sql`${organizationId}::uuid`;
  const names = namesIn(locale, organizationId);
  const { rows } = await tx.execute<{
    id: string;
    variant_id: string | null;
    product_id: string | null;
    sku: string | null;
    product_name: string | null;
    variant_name: string | null;
    description: string | null;
    lot_or_serial: string | null;
    location_id: string;
    quantity: string;
    given_back: string;
    lost_or_damaged: string;
    still_here: string;
  }>(sql`
    select l.id, l.variant_id, product_variants.product_id, l.sku,
      ${names.productName} as product_name,
      ${names.variantName} as variant_name,
      l.description, l.lot_or_serial, l.location_id,
      l.quantity::text as quantity,
      coalesce(s.given_back, 0)::numeric(18, 4)::text as given_back,
      coalesce(s.lost, 0)::numeric(18, 4)::text as lost_or_damaged,
      (l.quantity - coalesce(s.given_back, 0) - coalesce(s.lost, 0))
        ::numeric(18, 4)::text as still_here
    from borrowed_record_lines l
    left join product_variants
      on product_variants.id = l.variant_id
      and product_variants.organization_id = ${org}
    left join products
      on products.id = product_variants.product_id
      and products.organization_id = ${org}
    left join (
      select sl.borrowed_record_line_id as line_id,
        sum(sl.quantity) filter (where st.outcome = 'given_back') as given_back,
        sum(sl.quantity) filter (where st.outcome = 'lost_or_damaged') as lost
      from borrowed_record_settlement_lines sl
      join borrowed_record_settlements st
        on st.id = sl.settlement_id
        and st.organization_id = ${org}
      where sl.organization_id = ${org}
        and st.borrowed_record_id = ${borrowedRecordId}::uuid
        and st.undone_at is null
      group by sl.borrowed_record_line_id
    ) s on s.line_id = l.id
    where l.organization_id = ${org}
      and l.borrowed_record_id = ${borrowedRecordId}::uuid
    order by l.id
  `);

  return rows.map((row) => ({
    id: row.id,
    variantId: row.variant_id,
    productId: row.product_id,
    sku: row.sku,
    description:
      row.product_name !== null
        ? itemName(row.product_name, row.variant_name)
        : row.description!,
    lotOrSerial: row.lot_or_serial,
    locationId: row.location_id,
    quantity: row.quantity,
    givenBack: row.given_back,
    lostOrDamaged: row.lost_or_damaged,
    stillHere: row.still_here,
  }));
}

/**
 * Each part of the record settled, the last first (R7, E6): its History,
 * with what happened, which the audit payload never carries (ADR-018), and
 * each undo with why (S19a).
 */
async function settlementsOf(
  tx: Transaction,
  organizationId: string,
  borrowedRecordId: string,
): Promise<BorrowedRecordSettlement[]> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    id: string;
    outcome: BorrowedOutcome;
    what_happened: string | null;
    owner_told_on: string | null;
    created_at: Date;
    recorded_by_name: string;
    undone_at: Date | null;
    undone_by_name: string | null;
    undo_reason: string | null;
    line_id: string;
    quantity: string;
  }>(sql`
    select st.id, st.outcome, st.what_happened,
      st.owner_told_on::text as owner_told_on, st.created_at,
      u.name as recorded_by_name, st.undone_at,
      uu.name as undone_by_name, st.undo_reason,
      sl.borrowed_record_line_id as line_id, sl.quantity::text as quantity
    from borrowed_record_settlements st
    join users u on u.id = st.recorded_by
    left join users uu on uu.id = st.undone_by
    join borrowed_record_settlement_lines sl
      on sl.settlement_id = st.id
      and sl.organization_id = ${org}
    where st.organization_id = ${org}
      and st.borrowed_record_id = ${borrowedRecordId}::uuid
    order by st.id desc, sl.borrowed_record_line_id
  `);

  const settlements: BorrowedRecordSettlement[] = [];
  for (const row of rows) {
    let settlement = settlements.at(-1);
    if (settlement?.id !== row.id) {
      settlement = {
        id: row.id,
        outcome: row.outcome,
        whatHappened: row.what_happened,
        ownerToldOn: row.owner_told_on,
        recordedAt: new Date(row.created_at),
        recordedByName: row.recorded_by_name,
        lines: [],
        undoneAt: row.undone_at && new Date(row.undone_at),
        undoneByName: row.undone_by_name,
        undoReason: row.undo_reason,
      };
      settlements.push(settlement);
    }
    settlement.lines.push({ lineId: row.line_id, quantity: row.quantity });
  }
  return settlements;
}

/** Each Move the day… of a record, the first first (S19a): its History. */
async function dayMovesOf(
  tx: Transaction,
  organizationId: string,
  borrowedRecordId: string,
): Promise<BorrowedRecordDayMove[]> {
  const { rows } = await tx.execute<{
    from_day: string;
    to_day: string;
    reason: string;
    moved_by_name: string;
    created_at: Date;
  }>(sql`
    select dm.from_day::text as from_day, dm.to_day::text as to_day,
      dm.reason, u.name as moved_by_name, dm.created_at
    from borrowed_record_day_moves dm
    join users u on u.id = dm.moved_by
    where dm.organization_id = ${organizationId}::uuid
      and dm.borrowed_record_id = ${borrowedRecordId}::uuid
    order by dm.id
  `);
  return rows.map((row) => ({
    fromDay: row.from_day,
    toDay: row.to_day,
    reason: row.reason,
    movedByName: row.moved_by_name,
    movedAt: new Date(row.created_at),
  }));
}
