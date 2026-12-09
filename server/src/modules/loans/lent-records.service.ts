import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import { recordPrevious } from '../../core/audit/audit-context';
import { todayOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import {
  type LentPurpose,
  lentRecordLines,
  lentRecords,
  type LentRecordStatus,
  partners,
  productVariants,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { openSeries, takeNumber } from '../numbering/document-numbers';
import { codeFigures, quantity } from '../stock/code-figures';
import { itemName, namesIn } from '../stock/item-name';
import type {
  LentRecordDetail,
  LentRecordLine,
} from './dto/lent-record-response.dto';
import type { LentRecordLineDto } from './dto/raise-lent-record.dto';
import type { RaiseLentRecordDto } from './dto/raise-lent-record.dto';
import type { UpdateLentRecordDto } from './dto/update-lent-record.dto';

/** A lent record that does not exist, or is another organization's. */
const NO_SUCH_RECORD = () =>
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
   * A record with its lines, each item named in the reader's language,
   * and while it is to hand over what is free of each now.
   */
  findById(lentRecordId: string, locale: Locale): Promise<LentRecordDetail> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const org = sql`${organizationId}::uuid`;
      const { rows } = await tx.execute<{
        id: string;
        number: string;
        status: LentRecordStatus;
        partner_id: string | null;
        partner_name: string | null;
        who_and_where: string | null;
        purpose: LentPurpose;
        contact: string | null;
        expected_back: string;
        their_reference: string | null;
        note: string | null;
        raised_by_name: string;
        created_at: Date;
        cancelled_at: Date | null;
      }>(sql`
        select r.id, r.number, r.status, r.partner_id,
          p.name as partner_name, r.who_and_where, r.purpose, r.contact,
          r.expected_back::text as expected_back, r.their_reference, r.note,
          u.name as raised_by_name, r.created_at, r.cancelled_at
        from lent_records r
        left join partners p
          on p.id = r.partner_id and p.organization_id = r.organization_id
        join users u on u.id = r.created_by
        where r.organization_id = ${org}
          and r.id = ${lentRecordId}::uuid
      `);

      const [row] = rows;
      if (!row) throw new NotFoundException(NO_SUCH_RECORD());

      return {
        id: row.id,
        number: row.number,
        status: row.status,
        partnerId: row.partner_id,
        partnerName: row.partner_name,
        whoAndWhere: row.who_and_where,
        purpose: row.purpose,
        contact: row.contact,
        expectedBack: row.expected_back,
        theirReference: row.their_reference,
        note: row.note,
        raisedByName: row.raised_by_name,
        createdAt: new Date(row.created_at),
        cancelledAt: row.cancelled_at && new Date(row.cancelled_at),
        lines: await linesOf(
          tx,
          organizationId,
          row.id,
          row.status === 'to_hand_over',
          locale,
        ),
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
    const holder = holderOf(input.partnerId ?? null, input.whoAndWhere);
    assertNoted(input.purpose, input.note);

    const raised = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const lines = await checkedLines(tx, organizationId, input.lines);
        const today = await todayOf(tx, organizationId);
        assertNotPast(input.expectedBack, today);
        if (holder.partnerId) {
          await assertLendable(tx, organizationId, holder.partnerId);
        }

        // After every refusal, so a refused record leaves no gap in the
        // series; opened first for an organization registered while the
        // deploy went on, which has no row for it yet.
        await openSeries(tx, organizationId, 'lent_record');
        const number = await takeNumber(
          tx,
          organizationId,
          'lent_record',
          today,
        );

        const [row] = await tx
          .insert(lentRecords)
          .values({
            organizationId,
            number,
            ...holder,
            purpose: input.purpose,
            contact: input.contact || null,
            expectedBack: input.expectedBack,
            theirReference: input.theirReference || null,
            note: input.note || null,
            createdBy: actorId,
          })
          .returning({ id: lentRecords.id, number: lentRecords.number });

        await insertLines(tx, organizationId, row.id, lines);
        return row;
      },
    );

    this.logger.log(`Lent record ${raised.number} raised`);
    return { id: raised.id };
  }

  /**
   * Changes a record while it is to hand over (R2): each field sent
   * replaces what it has, and lines sent replace every line. Held to the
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
        const row = await lockToHandOver(
          tx,
          organizationId,
          lentRecordId,
          'change',
        );
        const before = await sentLinesOf(tx, organizationId, row.id);

        const holder = changedHolder(row, input);
        const purpose = input.purpose ?? row.purpose;
        const note = input.note !== undefined ? input.note || null : row.note;
        assertNoted(purpose, note);

        const lines = input.lines
          ? await checkedLines(tx, organizationId, input.lines)
          : null;

        if (
          input.expectedBack !== undefined &&
          input.expectedBack !== row.expectedBack
        ) {
          assertNotPast(input.expectedBack, await todayOf(tx, organizationId));
        }
        if (holder.partnerId && holder.partnerId !== row.partnerId) {
          await assertLendable(tx, organizationId, holder.partnerId);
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
          })
          .where(
            and(
              eq(lentRecords.organizationId, organizationId),
              eq(lentRecords.id, row.id),
            ),
          );

        if (lines) {
          await tx
            .delete(lentRecordLines)
            .where(
              and(
                eq(lentRecordLines.organizationId, organizationId),
                eq(lentRecordLines.lentRecordId, row.id),
              ),
            );
          await insertLines(tx, organizationId, row.id, lines);
        }

        return { row, lines: before };
      },
    );

    // What it held, in the shape it is sent (ADR-018): the note, the
    // contact and our own people's words stay out.
    recordPrevious({
      partnerId: previous.row.partnerId,
      purpose: previous.row.purpose,
      expectedBack: previous.row.expectedBack,
      theirReference: previous.row.theirReference,
      ...(input.lines ? { lines: previous.lines } : {}),
    });
    this.logger.log(`Lent record ${previous.row.number} changed`);
  }

  /** Cancelled while to hand over: nothing has left, so nothing comes back. */
  async cancel(lentRecordId: string, actorId: string): Promise<void> {
    await this.tenantDb.transaction(async (tx, organizationId) => {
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
    });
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
 * The partner the goods are lent to: this organization's (400), and in
 * use (409), as a retired partner takes no new orders (ADR-026).
 */
async function assertLendable(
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
 * item is on a record once (R2), the second line refused by its code.
 */
async function checkedLines(
  tx: Transaction,
  organizationId: string,
  lines: LentRecordLineDto[],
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
  return lines.map((line) => {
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
              '{sku} is on this record twice. Put all of it on one line.',
          },
          { sku },
        ),
      );
    }
    seen.add(line.variantId);
    return { variantId: line.variantId, sku, quantity: line.quantity };
  });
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
    })),
  );
}

/** A record's lines as they were sent, for the audit's previous values. */
async function sentLinesOf(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
): Promise<{ variantId: string; quantity: string }[]> {
  return tx
    .select({
      variantId: lentRecordLines.variantId,
      quantity: lentRecordLines.quantity,
    })
    .from(lentRecordLines)
    .where(
      and(
        eq(lentRecordLines.organizationId, organizationId),
        eq(lentRecordLines.lentRecordId, lentRecordId),
      ),
    )
    .orderBy(lentRecordLines.id);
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
              '{status, select, lent {{number} has been handed over, so it can no longer be changed. Move the day… changes when it is expected back, and Take back… records what comes back.} closed {{number} is closed, so it can no longer be changed. Lend… raises a new record.} other {{number} is cancelled, so it can no longer be changed. Lend… raises a new record.}}',
          },
          { number: row.number, status: row.status },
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
  locale: Locale,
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
  }>(sql`
    select lrl.id, lrl.variant_id, product_variants.product_id, lrl.sku,
      ${names.productName} as product_name,
      ${names.variantName} as variant_name,
      lrl.quantity::text as quantity
    from lent_record_lines lrl
    join product_variants
      on product_variants.id = lrl.variant_id
      and product_variants.organization_id = lrl.organization_id
    join products
      on products.id = product_variants.product_id
      and products.organization_id = lrl.organization_id
    where lrl.organization_id = ${org}
      and lrl.lent_record_id = ${lentRecordId}::uuid
    order by lrl.id
  `);

  const free = withFree
    ? await freeNowOf(tx, organizationId, lentRecordId)
    : new Map<string, string>();

  return rows.map((row) => ({
    id: row.id,
    variantId: row.variant_id,
    productId: row.product_id,
    sku: row.sku,
    description: itemName(row.product_name, row.variant_name),
    quantity: row.quantity,
    freeNow: withFree ? (free.get(row.variant_id) ?? '0.0000') : null,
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
