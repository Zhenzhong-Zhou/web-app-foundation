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
import { recordContext, recordPrevious } from '../../core/audit/audit-context';
import { timeZoneOf, todayOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import { assertOwnIds } from '../../database/own-ids';
import {
  type CloseOutcome,
  type DocumentType,
  type InvoiceStatus,
  type LentPurpose,
  type LentRecordKind,
  lentRecordLines,
  lentRecords,
  type LentRecordStatus,
  locations,
  lots,
  partners,
  productVariants,
  type TakeBackCondition,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { openSeries, takeNumber } from '../numbering/document-numbers';
import { codeFigures, quantity } from '../stock/code-figures';
import { itemName, namesIn } from '../stock/item-name';
import { notExpired } from '../stock/not-expired';
import { onHandByItem, usableByLocation } from '../stock/usable-stock';
import type {
  LentItemsOnHand,
  LentRecordClose,
  LentRecordDayMove,
  LentRecordDetail,
  LentRecordLine,
  LentRecordLot,
  LentRecordSale,
  LentRecordSaleQuantity,
  LentRecordTakeBack,
  LentRecordUndoneClose,
  LentRecordUndoneHandOver,
  LentRecordUndoneTakeBack,
} from './dto/lent-record-response.dto';
import type { LentRecordLineDto } from './dto/raise-lent-record.dto';
import type { RaiseLentRecordDto } from './dto/raise-lent-record.dto';
import type { UpdateLentRecordDto } from './dto/update-lent-record.dto';
import {
  daysHeldTo,
  daysLateOf,
  expiresBeforeDue,
  type HandOverMinimum,
  handOverMinimum,
  type HeldTo,
  underStoreMinimum,
} from './due-back';
import { refuseLinesWithParts } from './line-parts';
import { kindOnRow, ofKind } from './loans-only';
import { recordLots } from './record-lots';
import { valueLent } from './value-lent';

/** A lent record that does not exist, or is another organization's. */
export const NO_SUCH_RECORD = () =>
  t({ id: 'loans.suchLentRecord', defaultMessage: 'No such lent record' });

const PARTNER_OR_OWN_PEOPLE = () =>
  t({
    id: 'loans.partnerOrOwnPeople',
    defaultMessage:
      'Goods lent are held by a partner or by our own people, not both. Choose one.',
  });

const WHO_AND_WHERE_NEEDED = () =>
  t({
    id: 'loans.whoAndWhereNeeded',
    defaultMessage:
      'Say who of our own people has the goods, and where, such as “Maria, sales car”.',
  });

const CONSIGNMENT_NEEDS_PARTNER = () =>
  t({
    id: 'loans.consignmentNeedsPartner',
    defaultMessage:
      'Goods on consignment are held by a store, one of your partners. Choose it in Held by.',
  });

const OTHER_NEEDS_NOTE = () =>
  t({
    id: 'loans.otherNeedsNote',
    defaultMessage: 'Why is Other, so the note needs to say why the goods go.',
  });

/** The record's holder as it is to be kept: one of the two, never both. */
type Holder =
  | { partnerId: string; whoAndWhere: null }
  | { partnerId: null; whoAndWhere: string };

/** A line checked, with its code as the record keeps it. */
interface CheckedLine {
  variantId: string;
  sku: string;
  quantity: string;
  askedLotId: string | null;
}

/**
 * Lent records (ADR-099, R2): raised, read, changed and cancelled while to
 * hand over. Raising names items and quantities and moves nothing: stock,
 * its value and every count stay as they were until Hand over. More than
 * is free is no refusal; the read says what is free beside each line.
 */
@Injectable()
export class LentRecordsService {
  private readonly logger = new Logger(LentRecordsService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * What is on hand of each item at places of our own, for Lend's item
   * list (ADR-099, S33a): every unit at a place whose holder is empty,
   * usable or not, and what of it is not usable, by the one rule's two
   * halves, onHandByItem and usableByLocation, as onHandByUse unions
   * them. What every holder's place has goes, by the place, so the records'
   * lots are never walked: their part on consignment would only be taken
   * off lent and put back (review 38). One read for the whole list: the
   * items with stock anywhere, as the stock levels keep it (ADR-023), its
   * parts summed by Postgres (ADR-025).
   */
  itemsOnHand(): Promise<LentItemsOnHand> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const today = await todayOf(tx, organizationId);
      const stocked = sql`(
        select distinct sl.variant_id from stock_levels sl
        where sl.organization_id = ${organizationId}::uuid
          and sl.quantity > 0
      )`;
      const { rows } = await tx.execute<{
        variant_id: string;
        on_hand: string;
        not_usable: string;
      }>(sql`
        select h.variant_id,
          sum(h.on_hand - h.lent)::numeric(18, 4)::text as on_hand,
          sum(h.expired + h.issued + h.unavailable)::numeric(18, 4)::text
            as not_usable
        from (
          select oh.variant_id, oh.on_hand, oh.lent, oh.unavailable,
            0::numeric as expired, 0::numeric as issued
          from (${onHandByItem(organizationId, stocked)}) oh
          union all
          select a.variant_id, 0, 0, 0, a.expired, a.issued
          from (${usableByLocation(organizationId, today, stocked)}) a
        ) h
        group by h.variant_id
        having sum(h.on_hand - h.lent) > 0
        order by h.variant_id
      `);
      return {
        items: rows.map((row) => ({
          variantId: row.variant_id,
          onHand: row.on_hand,
          notUsable: row.not_usable,
        })),
      };
    });
  }

  /**
   * A record with its lines, each item named in the reader's language,
   * and while it is to hand over what is free of each now; for a reader
   * who may see costs, the value lent (R14, E9).
   */
  findById(
    lentRecordId: string,
    locale: Locale,
    /** costs.view: the value lent is a cost (ADR-048). */
    seesCosts = false,
  ): Promise<LentRecordDetail> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const org = sql`${organizationId}::uuid`;
      const { rows } = await tx.execute<{
        id: string;
        number: string;
        kind: LentRecordKind;
        status: LentRecordStatus;
        partner_id: string | null;
        partner_name: string | null;
        who_and_where: string | null;
        purpose: LentPurpose | null;
        contact: string | null;
        expected_back: string;
        their_reference: string | null;
        note: string | null;
        raised_by_name: string;
        created_at: Date;
        cancelled_at: Date | null;
        cancelled_by_name: string | null;
        from_location_id: string | null;
        asked_location_id: string | null;
        handed_over_at: Date | null;
        handed_over_by_name: string | null;
        received_by: string | null;
        min_days_left: number | null;
        hand_over_min_days_left: number | null;
      }>(sql`
        select r.id, r.number, r.kind, r.status, r.partner_id,
          -- The store's minimum days left, a consignment record's lots
          -- are held to (CS3a); a loan's are held to its day.
          case when ${ofKind('consignment')} then p.min_days_left end
            as min_days_left,
          p.name as partner_name, r.who_and_where, r.purpose, r.contact,
          r.expected_back::text as expected_back, r.their_reference, r.note,
          u.name as raised_by_name, r.created_at, r.cancelled_at,
          cu.name as cancelled_by_name, r.from_location_id,
          r.asked_location_id, r.handed_over_at,
          hu.name as handed_over_by_name, r.received_by,
          r.hand_over_min_days_left
        from lent_records r
        left join partners p
          on p.id = r.partner_id and p.organization_id = r.organization_id
        join users u on u.id = r.created_by
        left join users cu on cu.id = r.cancelled_by
        left join users hu on hu.id = r.handed_over_by
        where r.organization_id = ${org}
          and r.id = ${lentRecordId}::uuid
      `);

      const [row] = rows;
      if (!row) throw new NotFoundException(NO_SUCH_RECORD());
      const today = await todayOf(tx, organizationId);
      const takeBacks = await takeBacksOf(tx, organizationId, row.id);
      const closes = await closesOf(tx, organizationId, row.id);
      const undoneHandOvers = await undoneHandOversOf(
        tx,
        organizationId,
        row.id,
      );
      // The store's minimum kept with the hand-over (CS29a).
      const handOver = handOverMinimum(await timeZoneOf(tx, organizationId), {
        handedOverAt: row.handed_over_at,
        days: row.hand_over_min_days_left,
      });

      return {
        id: row.id,
        number: row.number,
        kind: row.kind,
        status: row.status,
        partnerId: row.partner_id,
        partnerName: row.partner_name,
        whoAndWhere: row.who_and_where,
        purpose: row.purpose,
        contact: row.contact,
        expectedBack: row.expected_back,
        daysLate: daysLateOf(row.status, row.expected_back, today),
        theirReference: row.their_reference,
        note: row.note,
        raisedByName: row.raised_by_name,
        createdAt: new Date(row.created_at),
        cancelledAt: row.cancelled_at && new Date(row.cancelled_at),
        cancelledByName: row.cancelled_by_name,
        fromLocationId: row.from_location_id,
        askedLocationId: row.asked_location_id,
        handedOverAt: row.handed_over_at && new Date(row.handed_over_at),
        handedOverByName: row.handed_over_by_name,
        receivedBy: row.received_by,
        lines: await linesOf(
          tx,
          organizationId,
          row.id,
          row.status === 'to_hand_over',
          {
            kind: row.kind,
            expectedBack: row.expected_back,
            minDaysLeft: row.min_days_left,
          },
          locale,
          handOver,
        ),
        takeBacks: takeBacks.standing,
        closes: closes.standing,
        undoneHandOvers,
        undoneTakeBacks: takeBacks.undone,
        undoneCloses: closes.undone,
        dayMoves: await dayMovesOf(tx, organizationId, row.id),
        minDaysLeft: row.min_days_left,
        handOverMinDaysLeft: handOver?.days ?? null,
        // A partner's alone: a store's reports, or what a partner holding
        // a loan bought (CQ6a); our own people buy nothing.
        sales: row.partner_id ? await salesOf(tx, organizationId, row.id) : [],
        ...(seesCosts
          ? {
              valueLent:
                row.status === 'lent'
                  ? await valueLent(
                      tx,
                      organizationId,
                      sql`select ${row.id}::uuid`,
                    )
                  : null,
            }
          : {}),
      };
    });
  }

  /**
   * Raises a lent record, to hand over, with its number (ADR-099, R2).
   * Nothing moves, and no place is made for its holder until Hand over.
   *
   * Refusals come before any write, each saying what to do: the holder
   * named both ways or neither, and why Other with no note (400); an item
   * of another organization, an item twice, a day expected back before
   * today in the organization's days, and a partner of another
   * organization (400); a retired partner (409).
   */
  async raise(
    input: RaiseLentRecordDto,
    actorId: string,
  ): Promise<{ id: string }> {
    const raised = await this.tenantDb.transaction((tx, organizationId) =>
      raiseWithin(tx, organizationId, input, actorId),
    );

    // A consignment record's audit rows carry its kind: a series' prefix
    // may change, so its number alone does not say it (ADR-099, amended).
    recordContext(kindOnRow({ kind: input.kind ?? 'loan' }));
    this.logger.log(`Lent record ${raised.number} raised`);
    return { id: raised.id };
  }

  /**
   * Changes a record while it is to hand over (R2): each field sent
   * replaces what it has, and lines sent replace its lines, each sent with
   * its id changed in place so what its parts name stays (review 2). Held to the
   * rules of a raise, where they can tell: a day expected back changed to
   * one before today, and a partner changed to a retired one, are refused;
   * one kept as it was is not, so a record whose day has passed can still
   * have its note corrected. Once handed over it is refused, saying what
   * to do instead.
   */
  async update(
    lentRecordId: string,
    input: UpdateLentRecordDto,
  ): Promise<void> {
    const previous = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        // The place asked for, before the record is read (S30a).
        await assertAskedPlace(tx, organizationId, input.askedLocationId);
        const row = await lockToHandOver(
          tx,
          organizationId,
          lentRecordId,
          'change',
        );
        const before = await sentLinesOf(tx, organizationId, row.id);

        const holder = changedHolder(row, input);
        // The kind stays as raised (ADR-099, amended): a store holds a
        // consignment record, and it asks no why.
        if (row.kind === 'consignment' && !holder.partnerId) {
          throw new BadRequestException(CONSIGNMENT_NEEDS_PARTNER());
        }
        const purpose =
          row.kind === 'consignment'
            ? purposeOf(row.kind, input.purpose)
            : (input.purpose ?? row.purpose);
        const note = input.note !== undefined ? input.note || null : row.note;
        if (purpose) assertNoted(purpose, note);

        const lines = input.lines
          ? await checkedLines(tx, organizationId, input.lines, row.kind)
          : null;

        if (
          input.expectedBack !== undefined &&
          input.expectedBack !== row.expectedBack
        ) {
          assertNotPast(input.expectedBack, await todayOf(tx, organizationId));
        }
        if (holder.partnerId && holder.partnerId !== row.partnerId) {
          await assertLendable(tx, organizationId, holder.partnerId, row.kind);
        }

        await tx
          .update(lentRecords)
          .set({
            ...holder,
            purpose,
            contact:
              input.contact !== undefined ? input.contact || null : row.contact,
            expectedBack: input.expectedBack ?? row.expectedBack,
            theirReference:
              input.theirReference !== undefined
                ? input.theirReference || null
                : row.theirReference,
            note,
            askedLocationId:
              input.askedLocationId !== undefined
                ? input.askedLocationId
                : row.askedLocationId,
          })
          .where(
            and(
              eq(lentRecords.organizationId, organizationId),
              eq(lentRecords.id, row.id),
            ),
          );

        if (!lines) return { row, lines: null };
        await replaceLines(tx, organizationId, row, input.lines!, lines);
        const after = await sentLinesOf(tx, organizationId, row.id);
        return {
          row,
          lines: sameLines(before, after) ? null : { before, after },
        };
      },
    );

    // What it held, in the shape it is sent (ADR-018): the note, the
    // contact and our own people's words stay out.
    recordPrevious({
      partnerId: previous.row.partnerId,
      purpose: previous.row.purpose,
      expectedBack: previous.row.expectedBack,
      // None, as Edit sends it, cleared: the same to a person (C1).
      theirReference:
        previous.row.theirReference ??
        (input.theirReference === '' ? '' : null),
      ...(input.askedLocationId !== undefined
        ? { askedLocationId: previous.row.askedLocationId }
        : {}),
    });
    // The lines as a person sees them, before and after, only where they
    // differ (C1): a line's id is not what a person sees, so a Save that
    // keeps every line writes no Lines change.
    if (previous.lines) {
      recordContext({
        lines: { from: previous.lines.before, to: previous.lines.after },
      });
    }
    recordContext(kindOnRow(previous.row));
    this.logger.log(`Lent record ${previous.row.number} changed`);
  }

  /** Cancelled while to hand over: nothing has left, so nothing comes back. */
  async cancel(lentRecordId: string, actorId: string): Promise<void> {
    const kind = await this.tenantDb.transaction(async (tx, organizationId) => {
      const row = await lockToHandOver(
        tx,
        organizationId,
        lentRecordId,
        'cancel',
      );
      await tx
        .update(lentRecords)
        .set({
          status: 'cancelled',
          cancelledAt: new Date(),
          cancelledBy: actorId,
        })
        .where(
          and(
            eq(lentRecords.organizationId, organizationId),
            eq(lentRecords.id, row.id),
          ),
        );
      return row.kind;
    });
    recordContext(kindOnRow({ kind }));
  }
}

/**
 * A partner, or our own people named in words (Q3a): both, or our own
 * people with no words, is refused before anything is read.
 */
function holderOf(
  partnerId: string | null,
  whoAndWhere: string | undefined,
): Holder {
  if (partnerId) {
    if (whoAndWhere) throw new BadRequestException(PARTNER_OR_OWN_PEOPLE());
    return { partnerId, whoAndWhere: null };
  }
  if (!whoAndWhere) throw new BadRequestException(WHO_AND_WHERE_NEEDED());
  return { partnerId: null, whoAndWhere };
}

/**
 * The holder a change leaves: another partner, our own people with their
 * words, or the one it has, its words corrected where they are ours.
 */
function changedHolder(
  row: { partnerId: string | null; whoAndWhere: string | null },
  input: UpdateLentRecordDto,
): Holder {
  if (input.partnerId !== undefined) {
    return holderOf(
      input.partnerId,
      input.partnerId === null
        ? (input.whoAndWhere ?? row.whoAndWhere ?? undefined)
        : input.whoAndWhere,
    );
  }
  if (input.whoAndWhere !== undefined) {
    return holderOf(row.partnerId, input.whoAndWhere);
  }
  return holderOf(row.partnerId, row.whoAndWhere ?? undefined);
}

/** Why Other needs the note to say why (the board's "Other with a note"). */
function assertNoted(
  purpose: LentPurpose,
  note: string | null | undefined,
): void {
  if (purpose === 'other' && !note) {
    throw new BadRequestException(OTHER_NEEDS_NOTE());
  }
}

/** Each kind's series (ADR-099, amended; ADR-073, amended). */
const SERIES_OF = {
  loan: 'lent_record',
  consignment: 'consignment_record',
} as const satisfies Record<LentRecordKind, DocumentType>;

/**
 * Why, as the kind asks it (ADR-099, amended, R2): a loan's is required,
 * and a consignment record has none, the kind being why. Refused before
 * anything is read, each saying what to do.
 */
function purposeOf(
  kind: LentRecordKind,
  purpose: LentPurpose | null | undefined,
): LentPurpose | null {
  // Sent as null is left out: `@IsOptional` lets null through.
  if (kind === 'consignment') {
    if (purpose == null) return null;
    throw new BadRequestException(
      t({
        id: 'loans.consignmentNoPurpose',
        defaultMessage:
          'Goods on consignment go to be sold, so they ask no reason. Leave Why out.',
      }),
    );
  }
  if (purpose == null) {
    throw new BadRequestException(
      t({
        id: 'loans.purposeNeeded',
        defaultMessage: 'Choose why the goods go.',
      }),
    );
  }
  return purpose;
}

/** A day expected back before the organization's today (R2). */
function assertNotPast(expectedBack: string, today: string): void {
  if (expectedBack < today) {
    throw new BadRequestException(
      t({
        id: 'loans.dayPast',
        defaultMessage: 'Choose today or a later day.',
      }),
    );
  }
}

/**
 * A raise inside the caller's transaction (R2): its refusals before any
 * write, then its number and its lines, as `raise` documents them. Raise
 * and hand over now (Q4b) calls it before Hand over, in one transaction,
 * so a refused hand-over leaves no record and no gap in the series.
 */
export async function raiseWithin(
  tx: Transaction,
  organizationId: string,
  input: RaiseLentRecordDto,
  actorId: string,
): Promise<{ id: string; number: string }> {
  await assertAskedPlace(tx, organizationId, input.askedLocationId);
  const kind = input.kind ?? 'loan';
  if (kind === 'consignment' && !input.partnerId) {
    throw new BadRequestException(CONSIGNMENT_NEEDS_PARTNER());
  }
  const holder = holderOf(input.partnerId ?? null, input.whoAndWhere);
  const purpose = purposeOf(kind, input.purpose);
  if (purpose) assertNoted(purpose, input.note);
  const lines = await checkedLines(tx, organizationId, input.lines, kind);
  const today = await todayOf(tx, organizationId);
  assertNotPast(input.expectedBack, today);
  if (holder.partnerId) {
    await assertLendable(tx, organizationId, holder.partnerId, kind);
  }

  // After every refusal, so a refused record leaves no gap in the series;
  // opened first for an organization registered while the deploy went on,
  // which has no row for it yet. Each kind its own series (ADR-099,
  // amended): LN- for a loan, CSG- for a consignment record.
  const series = SERIES_OF[kind];
  await openSeries(tx, organizationId, series);
  const number = await takeNumber(tx, organizationId, series, today);

  const [row] = await tx
    .insert(lentRecords)
    .values({
      organizationId,
      number,
      kind,
      ...holder,
      purpose,
      contact: input.contact || null,
      expectedBack: input.expectedBack,
      theirReference: input.theirReference || null,
      note: input.note || null,
      askedLocationId: input.askedLocationId ?? null,
      createdBy: actorId,
    })
    .returning({ id: lentRecords.id, number: lentRecords.number });

  await insertLines(tx, organizationId, row.id, lines);
  return row;
}

/**
 * The place asked for (S30a), when one is sent: never another
 * organization's (400), and never a holder's place, refused at the
 * request's edge in R1's own words (409). A place not available may be
 * asked for: a broken unit leaves from Quarantine.
 */
async function assertAskedPlace(
  tx: Transaction,
  organizationId: string,
  askedLocationId: string | null | undefined,
): Promise<void> {
  if (!askedLocationId) return;
  await assertOwnIds(
    tx,
    locations,
    organizationId,
    [askedLocationId],
    t({
      id: 'stock.unknownLocation',
      defaultMessage:
        'That location is not in this organization. Choose one from the list.',
    }),
  );
}

/**
 * The partner the goods are lent to: this organization's (400), and in
 * use (409), as a retired partner takes no new orders (ADR-026).
 *
 * The same partner rule as borrowed-records.service.ts's assertOwner,
 * kept a copy (review 52): each refuses in its own words. Extracted with the
 * loans' other copies, filed for branch 4.
 */
async function assertLendable(
  tx: Transaction,
  organizationId: string,
  partnerId: string,
  kind: LentRecordKind,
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
      kind === 'consignment'
        ? t(
            {
              id: 'loans.partnerRetiredConsignment',
              defaultMessage:
                '{name} is retired, so nothing new can go to them on consignment. Choose another store.',
            },
            { name: partner.name },
          )
        : t(
            {
              id: 'loans.partnerRetired',
              defaultMessage:
                '{name} is retired, so nothing new can be lent to them. Choose another holder.',
            },
            { name: partner.name },
          ),
    );
  }
}

/**
 * Each line's item, this organization's (400), with its code kept; an
 * item is on a record once (R2), the second line refused by its code; a
 * lot asked for, one of that item's (S18a).
 */
export async function checkedLines(
  tx: Transaction,
  organizationId: string,
  lines: LentRecordLineDto[],
  /** The record's kind, whose words a refusal takes (the board's ⑨). */
  kind: LentRecordKind = 'loan',
): Promise<CheckedLine[]> {
  const found = await tx
    .select({ id: productVariants.id, sku: productVariants.sku })
    .from(productVariants)
    .where(
      and(
        eq(productVariants.organizationId, organizationId),
        inArray(
          productVariants.id,
          lines.map((line) => line.variantId),
        ),
      ),
    );
  const skus = new Map(found.map((variant) => [variant.id, variant.sku]));
  const seen = new Set<string>();
  const checked = lines.map((line) => {
    const sku = skus.get(line.variantId);
    if (sku === undefined) {
      throw new BadRequestException(
        t({
          id: 'loans.suchItem',
          defaultMessage:
            'That item is not in this organization. Choose one from the list.',
        }),
      );
    }
    if (seen.has(line.variantId)) {
      throw new BadRequestException(
        t(
          {
            id: 'loans.itemTwice',
            defaultMessage:
              '{kind, select, consignment {{sku} is on this record twice. Put all of it on one line.} other {{sku} is on this record twice. Put all of it on one line.}}',
          },
          { sku, kind },
        ),
      );
    }
    seen.add(line.variantId);
    return {
      variantId: line.variantId,
      sku,
      quantity: line.quantity,
      askedLotId: line.askedLotId ?? null,
    };
  });
  await assertAskedLots(tx, organizationId, checked);
  return checked;
}

/**
 * Each lot asked for (S18a): one of its line's item's lots, in this
 * organization (400), as a body's ids are held (own-ids.ts): another
 * organization's lot, or another item's, is not found.
 */
async function assertAskedLots(
  tx: Transaction,
  organizationId: string,
  lines: CheckedLine[],
): Promise<void> {
  const asked = lines.filter((line) => line.askedLotId !== null);
  if (!asked.length) return;
  const found = await tx
    .select({ id: lots.id, variantId: lots.variantId })
    .from(lots)
    .where(
      and(
        eq(lots.organizationId, organizationId),
        inArray(
          lots.id,
          asked.map((line) => line.askedLotId!),
        ),
      ),
    );
  const wrong = asked.find(
    (line) =>
      !found.some(
        (lot) => lot.id === line.askedLotId && lot.variantId === line.variantId,
      ),
  );
  if (!wrong) return;
  throw new BadRequestException(
    t(
      {
        id: 'loans.suchAskedLot',
        defaultMessage:
          'The lot asked for is not a lot of {sku} in this organization. Remove it, or start Lend… again from the lot’s page.',
      },
      { sku: wrong.sku },
    ),
  );
}

async function insertLines(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  lines: CheckedLine[],
): Promise<void> {
  await tx.insert(lentRecordLines).values(
    lines.map((line) => ({
      organizationId,
      lentRecordId,
      variantId: line.variantId,
      sku: line.sku,
      quantity: line.quantity,
      askedLotId: line.askedLotId,
    })),
  );
}

/**
 * Lines as Edit sends them (review 2), each checked: a line sent with the
 * id of one of the record's, its item unchanged, is changed in place, so
 * what its undone parts name stays in History; every other line of the
 * record is removed, and every other line sent added. A line removed that
 * a past part names is refused (409), since History would lose that part:
 * the keys' RESTRICT is the backstop. A line sent with an id the record no
 * longer has, removed in another tab, is refused (400), as borrowed Edit
 * refuses one (S61a, 2nd 17), never quietly added again.
 */
async function replaceLines(
  tx: Transaction,
  organizationId: string,
  record: { id: string; number: string },
  sent: { id?: string }[],
  lines: CheckedLine[],
): Promise<void> {
  const lentRecordId = record.id;
  const existing = await tx
    .select({
      id: lentRecordLines.id,
      variantId: lentRecordLines.variantId,
      sku: lentRecordLines.sku,
    })
    .from(lentRecordLines)
    .where(
      and(
        eq(lentRecordLines.organizationId, organizationId),
        eq(lentRecordLines.lentRecordId, lentRecordId),
      ),
    )
    .orderBy(lentRecordLines.id);
  if (
    sent.some((line) => line.id && !existing.some((one) => one.id === line.id))
  ) {
    throw new BadRequestException(
      t(
        {
          id: 'loans.lineGone',
          defaultMessage:
            'This line is no longer on {number}. Open the record again to see it as it is now.',
        },
        { number: record.number },
      ),
    );
  }
  const kept = new Map<string, CheckedLine>();
  const added: CheckedLine[] = [];
  for (const [index, line] of lines.entries()) {
    const id = sent[index].id;
    const mine = existing.find(
      (one) => one.id === id && one.variantId === line.variantId,
    );
    if (mine && !kept.has(mine.id)) kept.set(mine.id, line);
    else added.push(line);
  }
  const removed = existing.filter((one) => !kept.has(one.id));

  if (removed.length) {
    await refuseLinesWithParts(
      tx,
      organizationId,
      removed.map((one) => ({ id: one.id, item: one.sku })),
      sql`(
        select tl.lent_record_line_id from lent_record_take_back_lots tl
        where tl.organization_id = ${organizationId}::uuid
        union all
        select cl.lent_record_line_id from lent_record_close_lots cl
        where cl.organization_id = ${organizationId}::uuid
        union all
        select sl.lent_record_line_id from lent_record_sale_lots sl
        where sl.organization_id = ${organizationId}::uuid
      )`,
    );
    await tx.delete(lentRecordLines).where(
      and(
        eq(lentRecordLines.organizationId, organizationId),
        inArray(
          lentRecordLines.id,
          removed.map((one) => one.id),
        ),
      ),
    );
  }
  for (const [id, line] of kept) {
    await tx
      .update(lentRecordLines)
      .set({
        sku: line.sku,
        quantity: line.quantity,
        askedLotId: line.askedLotId,
      })
      .where(
        and(
          eq(lentRecordLines.organizationId, organizationId),
          eq(lentRecordLines.id, id),
        ),
      );
  }
  if (added.length) {
    await insertLines(tx, organizationId, lentRecordId, added);
  }
}

/**
 * Whether two reads of a record's lines say the same to a person: each
 * item, how many and the lot asked for, whatever their order or ids. An
 * item is on a record once (R2), so its id orders them.
 */
function sameLines(
  before: Awaited<ReturnType<typeof sentLinesOf>>,
  after: Awaited<ReturnType<typeof sentLinesOf>>,
): boolean {
  const seen = (lines: typeof before) =>
    JSON.stringify(
      [...lines].sort((one, other) =>
        one.variantId.localeCompare(other.variantId),
      ),
    );
  return seen(before) === seen(after);
}

/** A record's lines as a person sees them, for the audit's from and to. */
async function sentLinesOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<{ variantId: string; quantity: string; askedLotId?: string }[]> {
  const rows = await tx
    .select({
      variantId: lentRecordLines.variantId,
      quantity: lentRecordLines.quantity,
      askedLotId: lentRecordLines.askedLotId,
    })
    .from(lentRecordLines)
    .where(
      and(
        eq(lentRecordLines.organizationId, organizationId),
        eq(lentRecordLines.lentRecordId, lentRecordId),
      ),
    )
    .orderBy(lentRecordLines.id);
  // A lot asked for only where there is one, as a line is sent; its
  // quantity as the page writes it, 6 and never 6.0000 (#160, review 25).
  return rows.map(({ askedLotId, quantity, ...line }) => ({
    ...line,
    quantity: readableQuantity(quantity),
    ...(askedLotId && { askedLotId }),
  }));
}

/**
 * The record, locked, and only while it is to hand over (R2): changing
 * and cancelling one start here, each refusal saying what to do instead.
 */
async function lockToHandOver(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  doing: 'change' | 'cancel',
) {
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
  if (row.status === 'to_hand_over') return row;

  throw new ConflictException(
    doing === 'cancel'
      ? t(
          {
            id: 'loans.notToHandOver.cancel',
            defaultMessage:
              '{status, select, lent {{number} has been handed over, so it can no longer be cancelled. Undo hand-over first, or take the goods back.} closed {{number} is closed, so there is nothing to cancel.} other {{number} is already cancelled.}}',
          },
          { number: row.number, status: row.status },
        )
      : t(
          {
            id: 'loans.notToHandOver.change',
            defaultMessage:
              '{kind, select, consignment {{status, select, lent {{number} has been handed over, so it can no longer be changed. Move the report day… changes when the next report is due, and Take back… records what comes back.} closed {{number} is closed, so it can no longer be changed. Consign… raises a new record.} other {{number} is cancelled, so it can no longer be changed. Consign… raises a new record.}}} other {{status, select, lent {{number} has been handed over, so it can no longer be changed. Move the day… changes when it is expected back, and Take back… records what comes back.} closed {{number} is closed, so it can no longer be changed. Lend… raises a new record.} other {{number} is cancelled, so it can no longer be changed. Lend… raises a new record.}}}}',
          },
          { kind: row.kind, number: row.number, status: row.status },
        ),
  );
}

/**
 * A record's lines as the read sends them, each item named in the
 * reader's language; while it is to hand over, what is free of each now,
 * Stock's Free by the one read of a code's figures (code-figures.ts).
 */
async function linesOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  withFree: boolean,
  heldTo: HeldTo,
  locale: Locale,
  /** The store's minimum kept with the hand-over (CS29a); null for none. */
  handOver: HandOverMinimum | null,
): Promise<LentRecordLine[]> {
  const org = sql`${organizationId}::uuid`;
  const names = namesIn(locale, organizationId);
  const { rows } = await tx.execute<{
    id: string;
    variant_id: string;
    product_id: string;
    sku: string;
    product_name: string;
    variant_name: string | null;
    quantity: string;
    asked_lot_id: string | null;
    asked_lot_code: string | null;
    back: string;
    closed: string;
    sold: string;
    still_with_them: string;
  }>(sql`
    select lrl.id, lrl.variant_id, product_variants.product_id, lrl.sku,
      ${names.productName} as product_name,
      ${names.variantName} as variant_name,
      lrl.quantity::text as quantity,
      lrl.asked_lot_id, asked.code as asked_lot_code,
      coalesce(g.back, 0)::numeric(18, 4)::text as back,
      coalesce(g.closed, 0)::numeric(18, 4)::text as closed,
      coalesce(g.sold, 0)::numeric(18, 4)::text as sold,
      coalesce(g.still, 0)::numeric(18, 4)::text as still_with_them
    from lent_record_lines lrl
    join product_variants
      on product_variants.id = lrl.variant_id
      and product_variants.organization_id = lrl.organization_id
    join products
      on products.id = product_variants.product_id
      and products.organization_id = lrl.organization_id
    left join lots asked
      on asked.id = lrl.asked_lot_id
      and asked.organization_id = lrl.organization_id
    left join (
      select f.line_id, sum(f.back) as back, sum(f.closed) as closed,
        sum(f.sold) as sold, sum(f.still) as still
      from (${recordLots(organizationId, lentRecordId)}) f
      group by f.line_id
    ) g on g.line_id = lrl.id
    where lrl.organization_id = ${org}
      and lrl.lent_record_id = ${lentRecordId}::uuid
    order by lrl.id
  `);

  const free = withFree
    ? await freeNowOf(tx, organizationId, lentRecordId)
    : new Map<string, string>();
  const lots = await lotsOf(tx, organizationId, lentRecordId, heldTo, handOver);

  return rows.map((row) => ({
    id: row.id,
    variantId: row.variant_id,
    productId: row.product_id,
    sku: row.sku,
    description: itemName(row.product_name, row.variant_name),
    quantity: row.quantity,
    askedLotId: row.asked_lot_id,
    askedLotCode: row.asked_lot_code,
    freeNow: withFree ? (free.get(row.variant_id) ?? '0.0000') : null,
    lots: lots.get(row.id) ?? [],
    back: row.back,
    closed: row.closed,
    sold: row.sold,
    stillWithThem: row.still_with_them,
  }));
}

/**
 * What left on each line at Hand over, by lot, earliest expiry first
 * (R3): each lot once, whatever shelves it left from, with how many of it
 * are back, closed, sold and still with them (R4, R5), whether it has
 * expired and whether it is short of what the record holds it to,
 * worked out now from its expiry, never kept (S6a, S11a; CS3a); and
 * whether it left under the store's minimum kept with the hand-over,
 * worked out from its expiry and the hand-over's day (CS29a).
 */
async function lotsOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  heldTo: HeldTo,
  handOver: HandOverMinimum | null,
): Promise<Map<string, LentRecordLot[]>> {
  const org = sql`${organizationId}::uuid`;
  const today = await todayOf(tx, organizationId);
  const days = await daysHeldTo(tx, today, heldTo);
  const { rows } = await tx.execute<{
    line_id: string;
    lot_id: string | null;
    lot_code: string | null;
    expires_at: string | null;
    quantity: string;
    back: string;
    closed: string;
    sold: string;
    still_with_them: string;
    expired: boolean;
    expires_before_due: boolean;
    under_store_minimum: boolean;
  }>(sql`
    select f.line_id, f.lot_id,
      lt.code as lot_code, lt.expires_at::text as expires_at,
      f.lent::numeric(18, 4)::text as quantity,
      f.back::numeric(18, 4)::text as back,
      f.closed::numeric(18, 4)::text as closed,
      f.sold::numeric(18, 4)::text as sold,
      f.still::numeric(18, 4)::text as still_with_them,
      not ${notExpired(today)} as expired,
      ${expiresBeforeDue(today, days)} as expires_before_due,
      ${underStoreMinimum(handOver)} as under_store_minimum
    from (${recordLots(organizationId, lentRecordId)}) f
    left join lots lt
      on lt.id = f.lot_id
      and lt.organization_id = ${org}
    order by lt.expires_at nulls last, lt.code
  `);

  const lots = new Map<string, LentRecordLot[]>();
  for (const row of rows) {
    const line = lots.get(row.line_id) ?? [];
    line.push({
      lotId: row.lot_id,
      lotCode: row.lot_code,
      expiresAt: row.expires_at,
      quantity: row.quantity,
      back: row.back,
      closed: row.closed,
      sold: row.sold,
      stillWithThem: row.still_with_them,
      expired: row.expired,
      expiresBeforeDue: row.expires_before_due,
      underStoreMinimum: row.under_store_minimum,
    });
    lots.set(row.line_id, line);
  }
  return lots;
}

/**
 * The record's take-backs (R4), the last first, each with who recorded it
 * and what is back, lot by lot onto each shelf: those still standing,
 * whose first is the one Undo the last take-back undoes (E11); and those
 * undone, with when, by whom and why, which History alone reads (S29a).
 */
async function takeBacksOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<{
  standing: LentRecordTakeBack[];
  undone: LentRecordUndoneTakeBack[];
}> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    id: string;
    created_at: Date;
    taken_by_name: string;
    line_id: string;
    sku: string;
    lot_id: string | null;
    lot_code: string | null;
    quantity: string;
    condition: TakeBackCondition;
    note: string | null;
    to_location_id: string;
    undone_at: Date | null;
    undone_by_name: string | null;
    undo_reason: string | null;
  }>(sql`
    select tb.id, tb.created_at, u.name as taken_by_name,
      tl.lent_record_line_id as line_id, l.sku, tl.lot_id,
      lt.code as lot_code, tl.quantity::text as quantity, tl.condition,
      tl.note, sm.to_location_id, tb.undone_at,
      uu.name as undone_by_name, tb.undo_reason
    from lent_record_take_backs tb
    join users u on u.id = tb.taken_by
    left join users uu on uu.id = tb.undone_by
    join lent_record_take_back_lots tl
      on tl.take_back_id = tb.id
      and tl.organization_id = ${org}
    join lent_record_lines l
      on l.id = tl.lent_record_line_id
      and l.organization_id = ${org}
    join stock_movements sm
      on sm.id = tl.movement_id
      and sm.organization_id = ${org}
    left join lots lt
      on lt.id = tl.lot_id
      and lt.organization_id = ${org}
    where tb.organization_id = ${org}
      and tb.lent_record_id = ${lentRecordId}::uuid
    order by tb.id desc, l.id, lt.code nulls first, tl.id
  `);

  const standing: LentRecordTakeBack[] = [];
  const undone: LentRecordUndoneTakeBack[] = [];
  let takeBack: LentRecordTakeBack | undefined;
  for (const row of rows) {
    if (takeBack?.id !== row.id) {
      const kept: LentRecordTakeBack = {
        id: row.id,
        takenAt: new Date(row.created_at),
        takenByName: row.taken_by_name,
        piles: [],
      };
      if (row.undone_at) {
        const one: LentRecordUndoneTakeBack = {
          ...kept,
          undoneAt: new Date(row.undone_at),
          undoneByName: row.undone_by_name ?? '',
          undoReason: row.undo_reason ?? '',
        };
        undone.push(one);
        takeBack = one;
      } else {
        standing.push(kept);
        takeBack = kept;
      }
    }
    takeBack.piles.push({
      lineId: row.line_id,
      sku: row.sku,
      lotId: row.lot_id,
      lotCode: row.lot_code,
      quantity: row.quantity,
      condition: row.condition,
      note: row.note,
      toLocationId: row.to_location_id,
    });
  }
  return { standing, undone };
}

/**
 * The record's closes (R5), the last first, each with who recorded it and
 * what will not come back, lot by lot: those still standing, each of
 * which may be undone by its id; and those undone, with when, by whom and
 * why, which History alone reads (S29a).
 */
async function closesOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<{ standing: LentRecordClose[]; undone: LentRecordUndoneClose[] }> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    id: string;
    created_at: Date;
    closed_by_name: string;
    line_id: string;
    sku: string;
    lot_id: string | null;
    lot_code: string | null;
    quantity: string;
    outcome: CloseOutcome;
    note: string | null;
    undone_at: Date | null;
    undone_by_name: string | null;
    undo_reason: string | null;
  }>(sql`
    select c.id, c.created_at, u.name as closed_by_name,
      cl.lent_record_line_id as line_id, l.sku, cl.lot_id,
      lt.code as lot_code, cl.quantity::text as quantity, cl.outcome,
      cl.note, c.undone_at, uu.name as undone_by_name, c.undo_reason
    from lent_record_closes c
    join users u on u.id = c.closed_by
    left join users uu on uu.id = c.undone_by
    join lent_record_close_lots cl
      on cl.close_id = c.id
      and cl.organization_id = ${org}
    join lent_record_lines l
      on l.id = cl.lent_record_line_id
      and l.organization_id = ${org}
    left join lots lt
      on lt.id = cl.lot_id
      and lt.organization_id = ${org}
    where c.organization_id = ${org}
      and c.lent_record_id = ${lentRecordId}::uuid
    order by c.id desc, l.id, lt.code nulls first, cl.id
  `);

  const standing: LentRecordClose[] = [];
  const undone: LentRecordUndoneClose[] = [];
  let close: LentRecordClose | undefined;
  for (const row of rows) {
    if (close?.id !== row.id) {
      const kept: LentRecordClose = {
        id: row.id,
        closedAt: new Date(row.created_at),
        closedByName: row.closed_by_name,
        piles: [],
      };
      if (row.undone_at) {
        const one: LentRecordUndoneClose = {
          ...kept,
          undoneAt: new Date(row.undone_at),
          undoneByName: row.undone_by_name ?? '',
          undoReason: row.undo_reason ?? '',
        };
        undone.push(one);
        close = one;
      } else {
        standing.push(kept);
        close = kept;
      }
    }
    close.piles.push({
      lineId: row.line_id,
      sku: row.sku,
      lotId: row.lot_id,
      lotCode: row.lot_code,
      quantity: row.quantity,
      outcome: row.outcome,
      note: row.note,
    });
  }
  return { standing, undone };
}

/**
 * Each hand-over undone, the last first (S29a): History alone, read from
 * the one table that keeps them (S41a), the record's own columns holding
 * only the hand-over that stands.
 */
async function undoneHandOversOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<LentRecordUndoneHandOver[]> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    handed_over_at: Date;
    handed_over_by_name: string;
    received_by: string | null;
    undone_at: Date;
    undone_by_name: string;
    undo_reason: string;
  }>(sql`
    select h.handed_over_at, hu.name as handed_over_by_name, h.received_by,
      h.undone_at, uu.name as undone_by_name, h.undo_reason
    from lent_record_undone_hand_overs h
    join users hu on hu.id = h.handed_over_by
    join users uu on uu.id = h.undone_by
    where h.organization_id = ${org}
      and h.lent_record_id = ${lentRecordId}::uuid
    order by h.undone_at desc, h.id desc
  `);
  return rows.map((row) => ({
    handedOverAt: new Date(row.handed_over_at),
    handedOverByName: row.handed_over_by_name,
    receivedBy: row.received_by,
    undoneAt: new Date(row.undone_at),
    undoneByName: row.undone_by_name,
    undoReason: row.undo_reason,
  }));
}

/**
 * Each Move the day… on the record, the last first (R6, E8): its History,
 * with why, which the audit payload never carries (ADR-018); a move made
 * at a report with its sale in place of why (CS8a).
 */
async function dayMovesOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<LentRecordDayMove[]> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    from_day: string;
    to_day: string;
    reason: string | null;
    order_id: string | null;
    order_number: string | null;
    moved_by_name: string;
    created_at: Date;
  }>(sql`
    select dm.from_day::text as from_day, dm.to_day::text as to_day,
      dm.reason, s.order_id, o.number as order_number,
      u.name as moved_by_name, dm.created_at
    from lent_record_day_moves dm
    join users u on u.id = dm.moved_by
    left join lent_record_sales s
      on s.id = dm.sale_id
      and s.organization_id = ${org}
    left join orders o
      on o.id = s.order_id
      and o.organization_id = ${org}
    where dm.organization_id = ${org}
      and dm.lent_record_id = ${lentRecordId}::uuid
    order by dm.id desc
  `);
  return rows.map((row) => ({
    fromDay: row.from_day,
    toDay: row.to_day,
    reason: row.reason,
    sale:
      row.order_id && row.order_number
        ? { orderId: row.order_id, orderNumber: row.order_number }
        : null,
    movedByName: row.moved_by_name,
    movedAt: new Date(row.created_at),
  }));
}

/**
 * The sales a consignment record's store reported, or a loan's partner
 * bought (ADR-099, amended, R4, R9, CQ6a), the last first, in one statement: each with its order's number,
 * the report number, the day sold through, what it sold by unit, its
 * shipment's invoice still standing (by its one standing index), and once
 * its shipment is voided who voided it, when and why (CS9a).
 */
async function salesOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<LentRecordSale[]> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    order_id: string;
    order_number: string;
    report_number: string | null;
    sold_through: string;
    quantities: LentRecordSaleQuantity[];
    invoice_id: string | null;
    invoice_number: string | null;
    invoice_status: InvoiceStatus | null;
    reported_by_name: string;
    created_at: Date;
    voided_at: Date | null;
    voided_by_name: string | null;
    void_reason: string | null;
  }>(sql`
    select s.order_id, o.number as order_number, s.report_number,
      s.sold_through::text as sold_through,
      (
        select coalesce(json_agg(json_build_object(
          'unitOfMeasure', q.unit_of_measure,
          'quantity', q.quantity::numeric(18, 4)::text
        ) order by q.quantity desc, q.unit_of_measure), '[]'::json)
        from (
          select pv.unit_of_measure, sum(sl.quantity) as quantity
          from lent_record_sale_lots sl
          join lent_record_lines l
            on l.id = sl.lent_record_line_id
            and l.organization_id = ${org}
          join product_variants pv
            on pv.id = l.variant_id
            and pv.organization_id = ${org}
          where sl.organization_id = ${org}
            and sl.sale_id = s.id
          group by pv.unit_of_measure
        ) q
      ) as quantities,
      i.id as invoice_id, i.number as invoice_number,
      i.status as invoice_status,
      u.name as reported_by_name, s.created_at,
      sh.voided_at, vu.name as voided_by_name, sh.void_reason
    from lent_record_sales s
    join orders o
      on o.id = s.order_id
      and o.organization_id = ${org}
    join shipments sh
      on sh.id = s.shipment_id
      and sh.organization_id = ${org}
    join users u on u.id = s.reported_by
    left join users vu on vu.id = sh.voided_by
    left join invoices i
      on i.shipment_id = s.shipment_id
      and i.organization_id = ${org}
      and i.status <> 'voided'
    where s.organization_id = ${org}
      and s.lent_record_id = ${lentRecordId}::uuid
    order by s.created_at desc, s.id desc
  `);
  return rows.map((row) => ({
    orderId: row.order_id,
    orderNumber: row.order_number,
    reportNumber: row.report_number,
    soldThrough: row.sold_through,
    quantities: row.quantities,
    invoice:
      row.invoice_id && row.invoice_status
        ? {
            id: row.invoice_id,
            number: row.invoice_number,
            status: row.invoice_status,
          }
        : null,
    reportedByName: row.reported_by_name,
    reportedAt: new Date(row.created_at),
    voidedAt: row.voided_at && new Date(row.voided_at),
    voidedByName: row.voided_by_name,
    voidReason: row.void_reason,
  }));
}

/** What is free now of each item on a record, by its code (Stock's Free). */
async function freeNowOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<Map<string, string>> {
  const variants = sql`(
    select l.variant_id from lent_record_lines l
    where l.organization_id = ${organizationId}::uuid
      and l.lent_record_id = ${lentRecordId}::uuid
  )`;
  const today = await todayOf(tx, organizationId);
  const { rows } = await tx.execute<{ variant_id: string; free: string }>(sql`
    select f.variant_id, ${quantity(sql`f.free`)} as free
    from (${codeFigures(organizationId, today, variants, { expiresFirst: false })}) f
  `);
  return new Map(rows.map((row) => [row.variant_id, row.free]));
}
