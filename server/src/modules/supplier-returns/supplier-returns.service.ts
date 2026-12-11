import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import { readableQuantity } from '../../common/readable-quantity';
import { todayIn } from '../../common/today';
import { recordPrevious } from '../../core/audit/audit-context';
import { timeZoneOf, todayOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import {
  partners,
  type SupplierReturnAnswer,
  supplierReturnLines,
  supplierReturnLots,
  type SupplierReturnReason,
  supplierReturns,
  type SupplierReturnStatus,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { openSeries, takeNumber } from '../numbering/document-numbers';
import { loadOrder } from '../orders/load-order';
import { replacementToCome } from '../orders/orders.service';
import { itemName, namesIn } from '../stock/item-name';
import { notExpired } from '../stock/not-expired';
import { placesSeen } from '../stock/place-paths';
import { baseCurrency } from '../stock/rates';
import {
  SET_APART,
  usableByLocation,
  WITH_HOLDER,
} from '../stock/usable-stock';
import { valueAway } from '../stock/valuation';
import {
  type CreditExpected,
  creditExpected,
  creditExpectedSql,
  placesOf,
  storedLines,
} from './credit-expected';
import type {
  RaiseSupplierReturnDto,
  SupplierReturnLineDto,
} from './dto/raise-supplier-return.dto';
import type {
  ReplacementState,
  SupplierReturnableLine,
  SupplierReturnablePurchase,
  SupplierReturnCredit,
  SupplierReturnCreditPreview,
  SupplierReturnDetail,
  SupplierReturnLine,
  SupplierReturnLot,
  SupplierReturnMoney,
  SupplierReturnPickablePlace,
} from './dto/supplier-return-response.dto';
import type { UpdateSupplierReturnDto } from './dto/update-supplier-return.dto';
import {
  lockOpen,
  lockReturn,
  NO_SUCH_RETURN,
  notOpenToChange,
} from './lock-open';
import {
  assertReturnablePurchase,
  cameOfLot,
  type CheckedLine,
  checkedLines,
  heldOfLot,
  heldOnLine,
  type ReturnSource,
} from './return-limits';
import { needSql, onHandOf, uuid } from './return-needs';
import { daysWaitingOf } from './supplier-return-list.service';

/** A line whose reason is Other, kept without a note to say why (A4). */
const OTHER_NEEDS_NOTE = () =>
  t({
    id: 'supplierReturns.otherNeedsNote',
    defaultMessage:
      'A line whose reason is Other needs a note saying why it goes back.',
  });

/**
 * Supplier returns (ADR-098): raised from a purchase or with no purchase,
 * read, changed and cancelled while open, and what may still go back from
 * a purchase. Raising moves nothing: stock, its value and every count stay
 * as they were until Ship back.
 */
@Injectable()
export class SupplierReturnsService {
  private readonly logger = new Logger(SupplierReturnsService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * A return with its lines and their lots, each item named in the
   * reader's language; a line's price only to a reader who may see an
   * order's prices (ADR-080).
   */
  findById(
    supplierReturnId: string,
    seesPrices: boolean,
    locale: Locale,
    seesPlaces = false,
    seesCosts = false,
  ): Promise<SupplierReturnDetail> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const org = uuid(organizationId);
      const { rows } = await tx.execute<{
        id: string;
        number: string;
        status: SupplierReturnStatus;
        partner_id: string;
        partner_name: string;
        order_id: string | null;
        order_number: string | null;
        supplier_return_number: string | null;
        note: string | null;
        raised_by_name: string;
        created_at: Date;
        closed_at: Date | null;
        cancelled_at: Date | null;
        carrier: string | null;
        tracking_number: string | null;
        collected_by: string | null;
        shipped_at: Date | null;
        shipped_by_name: string | null;
        undone_at: Date | null;
        undone_by_name: string | null;
        undo_reason: string | null;
      }>(sql`
        select sr.id, sr.number, sr.status, sr.partner_id,
          p.name as partner_name, sr.order_id, o.number as order_number,
          sr.supplier_return_number, sr.note, u.name as raised_by_name,
          sr.created_at, sr.closed_at, sr.cancelled_at, sr.carrier,
          sr.tracking_number, sr.collected_by, sr.shipped_at,
          su.name as shipped_by_name, sr.undone_at,
          uu.name as undone_by_name, sr.undo_reason
        from supplier_returns sr
        join partners p
          on p.id = sr.partner_id and p.organization_id = sr.organization_id
        join users u on u.id = sr.created_by
        left join users su on su.id = sr.shipped_by
        left join users uu on uu.id = sr.undone_by
        left join orders o
          on o.id = sr.order_id and o.organization_id = sr.organization_id
        where sr.organization_id = ${org}
          and sr.id = ${uuid(supplierReturnId)}
      `);

      const [row] = rows;
      if (!row) throw new NotFoundException(NO_SUCH_RETURN());
      const timeZone = await timeZoneOf(tx, organizationId);

      const money = seesPrices
        ? await moneyOf(tx, organizationId, row.id, row.status, seesCosts)
        : null;
      const lines = await linesOf(
        tx,
        organizationId,
        row.id,
        money?.expected ?? null,
        locale,
        row.status === 'open' ? seesPlaces : null,
      );

      return {
        id: row.id,
        number: row.number,
        status: row.status,
        partnerId: row.partner_id,
        partnerName: row.partner_name,
        orderId: row.order_id,
        orderNumber: row.order_number,
        supplierReturnNumber: row.supplier_return_number,
        note: row.note,
        raisedByName: row.raised_by_name,
        createdAt: new Date(row.created_at),
        closedAt: row.closed_at && new Date(row.closed_at),
        cancelledAt: row.cancelled_at && new Date(row.cancelled_at),
        carrier: row.carrier,
        trackingNumber: row.tracking_number,
        collectedBy: row.collected_by,
        shippedAt: row.shipped_at && new Date(row.shipped_at),
        shippedByName: row.shipped_by_name,
        undoneAt: row.undone_at && new Date(row.undone_at),
        undoneByName: row.undone_by_name,
        undoReason: row.undo_reason,
        daysWaiting: daysWaitingOf(
          row.status,
          row.shipped_at,
          timeZone,
          todayIn(timeZone),
        ),
        lines,
        ...(money
          ? {
              creditExpected: money.expected.byCurrency,
              ...(seesCosts
                ? { valueLeft: money.valueLeft, difference: money.difference }
                : {}),
            }
          : {}),
        credits: await creditsOf(tx, organizationId, row.id, seesPrices),
      };
    });
  }

  /**
   * What a return about to be raised would expect back (ADR-098, S3b): the
   * raise dialog's figure, asked as its quantities change. Checked by
   * raising's own rules (checkedLines), each line priced as raising would
   * keep it, and worked out by the piece the return's read asks
   * (credit-expected.ts), so the dialog shows what the page will. Writes
   * nothing and takes no number: a read, a POST for its body.
   */
  previewCredit(
    input: RaiseSupplierReturnDto,
  ): Promise<SupplierReturnCreditPreview> {
    assertOneSource(input);
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const { source } = await this.sourceOf(tx, organizationId, input, false);
      const lines = await checkedLines(tx, organizationId, input.lines, source);
      const expected = await creditExpected(
        tx,
        sql`
          select v.key, v.quantity, v.unit_price, v.currency, v.answer
          from (values ${sql.join(
            lines.map(
              (line) => sql`(
                ${line.variantId}::text, ${line.quantity}::numeric,
                ${line.unitPrice}::numeric, ${line.currency}::text,
                ${line.answerWanted}::text
              )`,
            ),
            sql`, `,
          )}) as v(key, quantity, unit_price, currency, answer)
        `,
      );

      return {
        lines: lines.map((line) => ({
          variantId: line.variantId,
          unitPrice: expected.prices.get(line.variantId) ?? null,
          currency: line.currency,
          amount: expected.amounts.get(line.variantId) ?? null,
        })),
        creditExpected: expected.byCurrency,
      };
    });
  }

  /**
   * What may still go back to the supplier from one purchase (R2), the one
   * read Return to supplier… shows as sent: each received line with what
   * came, what returns not cancelled already hold and what can still go;
   * for a tracked line the lots this purchase received, how much of each
   * came on it and how much is on hand, by place. A place's name only with
   * locations.view, a price only with orders.view_prices.
   */
  returnable(
    orderId: string,
    seesPrices: boolean,
    seesPlaces: boolean,
    locale: Locale,
  ): Promise<SupplierReturnablePurchase> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const order = await loadOrder(tx, organizationId, orderId, {
        lock: false,
      });
      assertReturnablePurchase(order);

      const [supplier] = await tx
        .select({ name: partners.name })
        .from(partners)
        .where(
          and(
            eq(partners.organizationId, organizationId),
            eq(partners.id, order.partnerId),
          ),
        );

      const org = uuid(organizationId);
      const names = namesIn(locale, organizationId);
      const lines = await tx.execute<{
        order_line_id: string;
        variant_id: string;
        product_id: string;
        sku: string;
        product_name: string;
        variant_name: string | null;
        tracks_lots: boolean;
        received: string;
        on_returns: string;
        can_still_go: string;
        unit_price: string | null;
        currency: string | null;
      }>(sql`
        select ol.id as order_line_id, ol.variant_id,
          product_variants.product_id, ol.sku,
          ${names.productName} as product_name,
          ${names.variantName} as variant_name,
          product_variants.tracks_lots,
          ol.quantity_fulfilled::text as received,
          held.quantity::text as on_returns,
          greatest(ol.quantity_fulfilled - held.quantity, 0)
            ::numeric(18, 4)::text as can_still_go,
          ol.unit_price::text as unit_price, ol.currency
        from order_lines ol
        join product_variants
          on product_variants.id = ol.variant_id
          and product_variants.organization_id = ol.organization_id
        join products
          on products.id = product_variants.product_id
          and products.organization_id = ol.organization_id
        cross join lateral (
          select ${heldOnLine(org, sql`ol.id`)} as quantity
        ) held
        where ol.organization_id = ${org}
          and ol.order_id = ${uuid(order.id)}
          and ol.quantity_fulfilled > 0
        order by ol.id
      `);

      const lots = await tx.execute<{
        variant_id: string;
        lot_id: string;
        code: string;
        supplier_lot: string | null;
        expires_at: string | null;
        came: string;
        on_returns: string;
        can_still_go: string;
        on_hand: string;
      }>(sql`
        select c.variant_id, c.lot_id, c.code, c.supplier_lot, c.expires_at,
          c.came::text as came, held.quantity::text as on_returns,
          greatest(c.came - held.quantity, 0)::numeric(18, 4)::text
            as can_still_go,
          ${onHandOf(org, sql`c.variant_id`, sql`c.lot_id`)}::text as on_hand
        from (
          select r.variant_id, r.lot_id, l.code, l.supplier_lot,
            l.expires_at::text as expires_at,
            ${cameOfLot(org, uuid(order.id), sql`r.variant_id`, sql`r.lot_id`)}
              as came
          from (
            select distinct m.variant_id, m.lot_id
            from stock_movements m
            where m.organization_id = ${org}
              and m.reference_type = 'purchase_order'
              and m.reference_id = ${uuid(order.id)}
              and m.reason = 'receipt'
              and m.lot_id is not null
          ) r
          join lots l on l.id = r.lot_id and l.organization_id = ${org}
        ) c
        join order_lines ol
          on ol.organization_id = ${org}
          and ol.order_id = ${uuid(order.id)}
          and ol.variant_id = c.variant_id
        cross join lateral (
          select ${heldOfLot(org, sql`c.lot_id`, sql`ol.id`)} as quantity
        ) held
        order by c.code
      `);

      const lotIds = lots.rows.map((lot) => lot.lot_id);
      const places = lotIds.length
        ? (
            await tx.execute<{
              lot_id: string;
              location_id: string;
              is_available: boolean;
              quantity: string;
            }>(sql`
              select sl.lot_id, sl.location_id, loc.is_available,
                sl.quantity::text as quantity
              from stock_levels sl
              join locations loc
                on loc.id = sl.location_id
                and loc.organization_id = sl.organization_id
                and not ${WITH_HOLDER}
              where sl.organization_id = ${org}
                and sl.lot_id in (${sql.join(lotIds.map(uuid), sql`, `)})
                and sl.quantity > 0
              order by sl.quantity desc, sl.location_id
            `)
          ).rows
        : [];
      const seen = await placesSeen(
        tx,
        organizationId,
        places.map((place) => place.location_id),
        seesPlaces,
      );

      return {
        orderId: order.id,
        orderNumber: order.number,
        status: order.status,
        partnerId: order.partnerId,
        partnerName: supplier.name,
        lines: lines.rows.map((line): SupplierReturnableLine => ({
          orderLineId: line.order_line_id,
          variantId: line.variant_id,
          productId: line.product_id,
          sku: line.sku,
          description: itemName(line.product_name, line.variant_name),
          tracksLots: line.tracks_lots,
          received: line.received,
          onReturns: line.on_returns,
          canStillGo: line.can_still_go,
          ...(seesPrices
            ? { unitPrice: line.unit_price, currency: line.currency }
            : {}),
          lots: lots.rows
            .filter((lot) => lot.variant_id === line.variant_id)
            .map((lot) => ({
              lotId: lot.lot_id,
              code: lot.code,
              supplierLot: lot.supplier_lot,
              expiresAt: lot.expires_at,
              came: lot.came,
              onReturns: lot.on_returns,
              canStillGo: lot.can_still_go,
              onHand: lot.on_hand,
              places: places
                .filter((place) => place.lot_id === lot.lot_id)
                .map((place) => ({
                  locationId: place.location_id,
                  ...seen(place.location_id),
                  isAvailable: place.is_available,
                  quantity: place.quantity,
                })),
            })),
        })),
      };
    });
  }

  /**
   * Raises a supplier return, open, with its number (ADR-098, R1, R2):
   * from a purchase, confirmed or closed, held to what it received; or
   * with no purchase, naming the supplier, held to what is on hand.
   * Nothing moves.
   *
   * Refusals come before any write, in order: the purchase and the
   * supplier both named, and a line whose reason is Other with no note
   * (400); the purchase (404), a sale (400), a draft or a cancelled one
   * (409), or a supplier of another organization (400); then each line's
   * (checkedLines). The purchase is locked, so two returns raised from it
   * at once each count the other.
   */
  async raise(
    input: RaiseSupplierReturnDto,
    actorId: string,
  ): Promise<{ id: string }> {
    assertOneSource(input);
    assertNoted(input.note, input.lines);

    const raised = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const { source, partnerId } = await this.sourceOf(
          tx,
          organizationId,
          input,
          true,
        );

        const lines = await checkedLines(
          tx,
          organizationId,
          input.lines,
          source,
        );

        // After every refusal, so a refused return leaves no gap in the
        // series; opened first for an organization registered while the
        // deploy went on, which has no row for it yet.
        await openSeries(tx, organizationId, 'supplier_return');
        const number = await takeNumber(
          tx,
          organizationId,
          'supplier_return',
          await todayOf(tx, organizationId),
        );

        const [row] = await tx
          .insert(supplierReturns)
          .values({
            organizationId,
            number,
            partnerId,
            orderId: input.orderId ?? null,
            supplierReturnNumber: input.supplierReturnNumber || null,
            note: input.note || null,
            createdBy: actorId,
          })
          .returning({
            id: supplierReturns.id,
            number: supplierReturns.number,
          });

        await insertLines(tx, organizationId, row.id, lines);
        return row;
      },
    );

    this.logger.log(`Supplier return ${raised.number} raised`);
    return { id: raised.id };
  }

  /**
   * Changes an open return (A3): its supplier's number, its note, and its
   * lines, which replace every line and are held to the same limits,
   * leaving this return's own out of what is already on returns. Where
   * less is to leave than was raised, this is how the return is made to
   * say so before Ship back (R3). Its supplier's number alone may also be
   * added or changed once shipped back, never once cancelled.
   */
  async update(
    supplierReturnId: string,
    input: UpdateSupplierReturnDto,
  ): Promise<void> {
    // The supplier's return number alone may be added or changed once
    // shipped back, as it comes as often as not after the goods have left:
    // waiting for the supplier or closed, never cancelled. Anything else
    // changes only while the return is open (A3).
    const numberOnly =
      input.supplierReturnNumber !== undefined &&
      input.note === undefined &&
      input.lines === undefined;
    const previous = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const row = numberOnly
          ? await lockReturn(tx, organizationId, supplierReturnId)
          : await lockOpen(tx, organizationId, supplierReturnId, 'change');
        if (row.status === 'cancelled') throw notOpenToChange(row, 'change');
        const before = await sentLinesOf(tx, organizationId, row.id);

        const note = input.note !== undefined ? input.note || null : row.note;
        const reasons =
          input.lines ?? before.map((line) => ({ reason: line.reason }));
        assertNoted(note, reasons);

        let lines: CheckedLine[] | null = null;
        if (input.lines) {
          const source: ReturnSource = row.orderId
            ? {
                kind: 'purchase',
                order: await loadOrder(tx, organizationId, row.orderId),
                except: row.id,
              }
            : { kind: 'stock' };
          lines = await checkedLines(tx, organizationId, input.lines, source);
        }

        await tx
          .update(supplierReturns)
          .set({
            supplierReturnNumber:
              input.supplierReturnNumber !== undefined
                ? input.supplierReturnNumber || null
                : row.supplierReturnNumber,
            note,
          })
          .where(
            and(
              eq(supplierReturns.organizationId, organizationId),
              eq(supplierReturns.id, row.id),
            ),
          );

        if (lines) {
          await tx
            .delete(supplierReturnLines)
            .where(
              and(
                eq(supplierReturnLines.organizationId, organizationId),
                eq(supplierReturnLines.supplierReturnId, row.id),
              ),
            );
          await insertLines(tx, organizationId, row.id, lines);
        }

        return { row, lines: before };
      },
    );

    // What it held, in the shape it is sent (ADR-018): the note stays out.
    recordPrevious({
      supplierReturnNumber: previous.row.supplierReturnNumber,
      ...(input.lines ? { lines: previous.lines } : {}),
    });
    this.logger.log(`Supplier return ${previous.row.number} changed`);
  }

  /** Cancelled while open: nothing has left, so nothing comes back (A3). */
  async cancel(supplierReturnId: string, actorId: string): Promise<void> {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      const row = await lockOpen(
        tx,
        organizationId,
        supplierReturnId,
        'cancel',
      );
      await tx
        .update(supplierReturns)
        .set({
          status: 'cancelled',
          cancelledAt: new Date(),
          cancelledBy: actorId,
        })
        .where(
          and(
            eq(supplierReturns.organizationId, organizationId),
            eq(supplierReturns.id, row.id),
          ),
        );
    });
  }

  /**
   * Where a return about to be raised comes from, and its supplier: the
   * purchase named, held to what may go back (assertReturnablePurchase),
   * and locked where it is raised, so two returns raised from it at once
   * each count the other; or the supplier named, with no purchase. The
   * preview and raising both ask it.
   */
  private async sourceOf(
    tx: Transaction,
    organizationId: string,
    input: RaiseSupplierReturnDto,
    lock: boolean,
  ): Promise<{ source: ReturnSource; partnerId: string }> {
    if (input.orderId !== undefined) {
      const order = await loadOrder(tx, organizationId, input.orderId, {
        lock,
      });
      assertReturnablePurchase(order);
      return {
        source: { kind: 'purchase', order, except: null },
        partnerId: order.partnerId,
      };
    }
    return {
      source: { kind: 'stock' },
      partnerId: await this.supplier(tx, organizationId, input.partnerId!),
    };
  }

  /** The supplier of a return with no purchase: this organization's (400). */
  private async supplier(
    tx: Transaction,
    organizationId: string,
    partnerId: string,
  ): Promise<string> {
    const [partner] = await tx
      .select({ id: partners.id })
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
          id: 'supplierReturns.suchSupplier',
          defaultMessage: 'No such supplier',
        }),
      );
    }
    return partner.id;
  }
}

/** A purchase or a supplier, never both: refused before anything is read. */
function assertOneSource(input: RaiseSupplierReturnDto): void {
  if (input.orderId !== undefined && input.partnerId !== undefined) {
    throw new BadRequestException(
      t({
        id: 'supplierReturns.purchaseOrSupplier',
        defaultMessage:
          'A return from a purchase goes back to its supplier. Send the purchase or the supplier, not both.',
      }),
    );
  }
}

/**
 * A return's money, for a reader who may see prices (ADR-098, R5): each
 * line's amount and the credit expected, by the one piece; for one who may
 * see costs too (costs.view, ADR-048), the value that left with its ship
 * back while it stands, from the valuation (valueAway);
 * and their difference where both are in the organization's currency and
 * cover the same goods, every line saying Credit at a price. Rounded and
 * subtracted in SQL (ADR-025).
 */
async function moneyOf(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
  status: SupplierReturnStatus,
  /** costs.view: the value that left is a cost (ADR-048), never a price. */
  seesCosts: boolean,
): Promise<{
  expected: CreditExpected;
  valueLeft: SupplierReturnMoney | null;
  difference: SupplierReturnMoney | null;
}> {
  const lines = storedLines(uuid(organizationId), uuid(supplierReturnId));
  const expected = await creditExpected(tx, lines);

  const base = await baseCurrency(tx, organizationId);
  const away =
    seesCosts && base !== null && (status === 'sent' || status === 'closed')
      ? await valueAway(tx, organizationId, supplierReturnId)
      : null;
  if (base === null || away === null) {
    return { expected, valueLeft: null, difference: null };
  }

  const { rows } = await tx.execute<{
    value_left: string;
    difference: string | null;
  }>(sql`
    with given as materialized (${lines}),
    expected as (${creditExpectedSql(sql`select * from given`)}),
    alike as (
      select count(*) > 0
        and bool_and(
          g.answer = 'credit' and g.unit_price is not null
          and g.currency = ${base}
        ) as alike
      from given g
    )
    select round(${away}::numeric, ${placesOf(sql`${base}::text`)})::text
             as value_left,
           case when (select a.alike from alike a) then (
             select (e.amount - round(
               ${away}::numeric, ${placesOf(sql`${base}::text`)}
             ))::text
             from expected e
           ) end as difference
  `);
  const [row] = rows;
  return {
    expected,
    valueLeft: { currency: base, amount: row.value_left },
    difference:
      row.difference === null
        ? null
        : { currency: base, amount: row.difference },
  };
}

/**
 * The supplier's answer in money, one row a currency, by its code: how it
 * came, their reference and its date to every reader; the amount, the
 * credit expected in its currency, their difference and why only to a
 * reader who may see prices (ADR-080).
 */
async function creditsOf(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
  seesPrices: boolean,
): Promise<SupplierReturnCredit[]> {
  const org = uuid(organizationId);
  const id = uuid(supplierReturnId);
  const { rows } = await tx.execute<{
    currency: string;
    kind: SupplierReturnCredit['kind'];
    reference: string | null;
    credit_date: string;
    amount: string;
    note: string | null;
    expected: string | null;
    difference: string | null;
  }>(sql`
    select c.currency, c.kind, c.reference, c.credit_date::text as credit_date,
      c.amount::text as amount, c.note, e.amount::text as expected,
      (c.amount - e.amount)::text as difference
    from supplier_return_credits c
    left join (${creditExpectedSql(storedLines(org, id))}) e
      on e.currency = c.currency
    where c.organization_id = ${org}
      and c.supplier_return_id = ${id}
    order by c.currency
  `);
  return rows.map((row) => ({
    currency: row.currency,
    kind: row.kind,
    reference: row.reference,
    creditDate: row.credit_date,
    ...(seesPrices
      ? {
          amount: row.amount,
          expected: row.expected,
          difference: row.difference,
          note: row.note,
        }
      : {}),
  }));
}

/** Other needs a note (A4): refused before anything is read. */
function assertNoted(
  note: string | null | undefined,
  lines: { reason: SupplierReturnReason }[],
): void {
  if (!note && lines.some((line) => line.reason === 'other')) {
    throw new BadRequestException(OTHER_NEEDS_NOTE());
  }
}

/** Writes a return's lines, then their lots. */
async function insertLines(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
  lines: CheckedLine[],
): Promise<void> {
  const inserted = await tx
    .insert(supplierReturnLines)
    .values(
      lines.map((line) => ({
        organizationId,
        supplierReturnId,
        orderLineId: line.orderLineId,
        variantId: line.variantId,
        sku: line.sku,
        quantity: line.quantity,
        reason: line.reason,
        answerWanted: line.answerWanted,
        unitPrice: line.unitPrice,
        currency: line.currency,
      })),
    )
    .returning({
      id: supplierReturnLines.id,
      variantId: supplierReturnLines.variantId,
    });

  const lots = lines.flatMap((line) => {
    const { id } = inserted.find((row) => row.variantId === line.variantId)!;
    return line.lots.map((lot) => ({
      organizationId,
      supplierReturnLineId: id,
      lotId: lot.lotId,
      quantity: lot.quantity,
    }));
  });
  if (lots.length) await tx.insert(supplierReturnLots).values(lots);
}

/** A return's lines as they were sent, for the audit's previous values. */
async function sentLinesOf(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
): Promise<
  (Pick<SupplierReturnLineDto, 'variantId' | 'answerWanted'> & {
    reason: SupplierReturnReason;
    quantity?: string;
    lots?: { lotId: string; quantity: string }[];
    unitPrice?: string;
    currency?: string;
  })[]
> {
  const lines = await tx
    .select({
      id: supplierReturnLines.id,
      variantId: supplierReturnLines.variantId,
      orderLineId: supplierReturnLines.orderLineId,
      quantity: supplierReturnLines.quantity,
      reason: supplierReturnLines.reason,
      answerWanted: supplierReturnLines.answerWanted,
      unitPrice: supplierReturnLines.unitPrice,
      currency: supplierReturnLines.currency,
    })
    .from(supplierReturnLines)
    .where(
      and(
        eq(supplierReturnLines.organizationId, organizationId),
        eq(supplierReturnLines.supplierReturnId, supplierReturnId),
      ),
    )
    .orderBy(supplierReturnLines.id);
  const lots = await lotsOfLines(
    tx,
    organizationId,
    lines.map((line) => line.id),
  );
  // In the shape a request sends a line (ADR-018, ADR-076): a tracked
  // line its lots and no quantity, one without lots its quantity and no
  // lots, a price and currency only with no purchase, where it was typed;
  // quantities as the page writes them, 6 and not 6.0000 (#784's 20).
  return lines.map((line) => {
    const its = lots.filter((lot) => lot.lineId === line.id);
    return {
      variantId: line.variantId,
      ...(its.length
        ? {
            lots: its.map((lot) => ({
              lotId: lot.lotId,
              quantity: readableQuantity(lot.quantity),
            })),
          }
        : { quantity: readableQuantity(line.quantity) }),
      reason: line.reason,
      answerWanted: line.answerWanted,
      ...(line.orderLineId === null && line.unitPrice !== null
        ? { unitPrice: line.unitPrice, currency: line.currency ?? undefined }
        : {}),
    };
  });
}

/** The lots of the lines given, by code. */
async function lotsOfLines(
  tx: Transaction,
  organizationId: string,
  lineIds: string[],
) {
  if (!lineIds.length) return [];
  const { rows } = await tx.execute<{
    line_id: string;
    lot_id: string;
    code: string;
    supplier_lot: string | null;
    expires_at: string | null;
    quantity: string;
  }>(sql`
    select srl.supplier_return_line_id as line_id, srl.lot_id, l.code,
      l.supplier_lot, l.expires_at::text as expires_at,
      srl.quantity::text as quantity
    from supplier_return_lots srl
    join lots l on l.id = srl.lot_id and l.organization_id = srl.organization_id
    where srl.organization_id = ${uuid(organizationId)}
      and srl.supplier_return_line_id in (${sql.join(lineIds.map(uuid), sql`, `)})
    order by l.code
  `);
  return rows.map((row) => ({
    lineId: row.line_id,
    lotId: row.lot_id,
    code: row.code,
    supplierLot: row.supplier_lot,
    expiresAt: row.expires_at,
    quantity: row.quantity,
  }));
}

/**
 * What an open return could still lose to a sale (ADR-098, 11a; S9a): for
 * each line, or each of its lots, the smallest of what this return holds
 * of it; what all the open returns hold of that lot together, of that item
 * where it has no lots, less what is set apart (SET_APART: at places not
 * available, a holder's never), never below zero; and what is usable at places marked available, by the
 * usable rule's own reader (usableByLocation): not expired, and none of
 * what a released run at that place was issued; a lot's pile at most its
 * item's usable there, since a run is issued an item, not a lot. The open returns are
 * counted together, so two never each count the same stock set apart as
 * their own; an item without lots cannot say whose stock a place not
 * available holds, so all of it counts as set apart for them.
 *
 * A row for each available place that lot or item sits at, with what of
 * it could go from there, the pile at most that amount, where it is more
 * than nothing. Worked out in SQL (ADR-025).
 */
async function pickableOf(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
) {
  const org = uuid(organizationId);
  const today = await todayOf(tx, organizationId);
  const { rows } = await tx.execute<{
    line_id: string;
    lot_id: string | null;
    lot_code: string | null;
    location_id: string;
    quantity: string;
  }>(sql`
    with need as (${needSql(org, uuid(supplierReturnId))}),
    held as (
      select o.variant_id, o.lot_id, sum(o.quantity) as quantity
      from (${needSql(
        org,
        sql`select r.id from supplier_returns r
          where r.organization_id = ${org} and r.status = 'open'`,
      )}) o
      where o.variant_id in (select n.variant_id from need n)
      group by o.variant_id, o.lot_id
    ),
    apart as (
      select sl.variant_id, sl.lot_id, sum(sl.quantity) as quantity
      from stock_levels sl
      join locations loc
        on loc.id = sl.location_id
        and loc.organization_id = ${org}
        and ${SET_APART}
      where sl.organization_id = ${org}
        and sl.variant_id in (select n.variant_id from need n)
        and sl.quantity > 0
      group by sl.variant_id, sl.lot_id
    ),
    there as (
      select n.line_id, n.lot_id, n.lot_code, n.quantity as need,
        sl.location_id, least(sl.quantity, u.usable) as quantity
      from need n
      join stock_levels sl
        on sl.organization_id = ${org}
        and sl.variant_id = n.variant_id
        and sl.lot_id is not distinct from n.lot_id
        and sl.quantity > 0
      join (${usableByLocation(
        organizationId,
        today,
        sql`(select n2.variant_id from need n2)`,
      )}) u
        on u.variant_id = sl.variant_id
        and u.location_id = sl.location_id
        and u.usable > 0
      left join lots lt on lt.id = sl.lot_id and lt.organization_id = ${org}
      where ${notExpired(today)}
    ),
    each_one as (
      select n.line_id, n.lot_id,
        least(
          n.quantity,
          greatest(coalesce(h.quantity, 0) - coalesce(a.quantity, 0), 0),
          coalesce((
            select sum(t.quantity) from there t
            where t.line_id = n.line_id and t.lot_id is not distinct from n.lot_id
          ), 0)
        ) as pickable
      from need n
      left join held h
        on h.variant_id = n.variant_id and h.lot_id is not distinct from n.lot_id
      left join apart a
        on a.variant_id = n.variant_id and a.lot_id is not distinct from n.lot_id
    )
    select t.line_id, t.lot_id, t.lot_code, t.location_id,
      least(t.quantity, e.pickable)::numeric(18, 4)::text as quantity
    from there t
    join each_one e
      on e.line_id = t.line_id and e.lot_id is not distinct from t.lot_id
    where e.pickable > 0
  `);
  return rows;
}

/** A line's answer against what its purchase expects (S19a). */
function replacementOf(line: {
  order_line_id: string | null;
  answer_wanted: SupplierReturnAnswer;
  answer: SupplierReturnAnswer | null;
  replacement_to_come: string | null;
}): ReplacementState | null {
  if (
    line.answer !== null &&
    line.answer !== 'replace' &&
    line.replacement_to_come !== null
  ) {
    return 'waiting';
  }
  if (
    line.order_line_id !== null &&
    line.answer === 'replace' &&
    line.answer_wanted !== 'replace'
  ) {
    return 'unexpected';
  }
  return null;
}

/** A return's lines as the read sends them. */
async function linesOf(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
  /** Each line's amount, for a reader who may see prices; null otherwise. */
  expected: CreditExpected | null,
  locale: Locale,
  /** Whether the reader sees places, or null once the return is not open. */
  seesPlaces: boolean | null,
): Promise<SupplierReturnLine[]> {
  const names = namesIn(locale, organizationId);
  const { rows } = await tx.execute<{
    id: string;
    order_line_id: string | null;
    variant_id: string;
    product_id: string;
    sku: string;
    product_name: string;
    variant_name: string | null;
    quantity: string;
    reason: SupplierReturnReason;
    answer_wanted: SupplierReturnAnswer;
    answer: SupplierReturnAnswer | null;
    unit_price: string | null;
    currency: string | null;
    replacement_to_come: string | null;
  }>(sql`
    select srl.id, srl.order_line_id, srl.variant_id,
      product_variants.product_id, srl.sku,
      ${names.productName} as product_name,
      ${names.variantName} as variant_name,
      srl.quantity::text as quantity, srl.reason, srl.answer_wanted,
      srl.answer, srl.unit_price::text as unit_price, srl.currency,
      case
        when sr.status in ('sent', 'closed')
          and srl.answer_wanted = 'replace'
          and order_lines.id is not null
        then nullif(least(srl.quantity, ${replacementToCome()}), 0)
      end::numeric(18, 4)::text as replacement_to_come
    from supplier_return_lines srl
    join supplier_returns sr
      on sr.id = srl.supplier_return_id
      and sr.organization_id = srl.organization_id
    join product_variants
      on product_variants.id = srl.variant_id
      and product_variants.organization_id = srl.organization_id
    join products
      on products.id = product_variants.product_id
      and products.organization_id = srl.organization_id
    left join order_lines
      on order_lines.id = srl.order_line_id
      and order_lines.organization_id = srl.organization_id
    where srl.organization_id = ${uuid(organizationId)}
      and srl.supplier_return_id = ${uuid(supplierReturnId)}
    order by srl.id
  `);

  const lots = await lotsOfLines(
    tx,
    organizationId,
    rows.map((row) => row.id),
  );

  const pickable =
    seesPlaces === null
      ? []
      : await pickableOf(tx, organizationId, supplierReturnId);
  const seen = await placesSeen(
    tx,
    organizationId,
    pickable.map((place) => place.location_id),
    seesPlaces ?? false,
  );

  return rows.map((row) => ({
    id: row.id,
    orderLineId: row.order_line_id,
    variantId: row.variant_id,
    productId: row.product_id,
    sku: row.sku,
    description: itemName(row.product_name, row.variant_name),
    quantity: row.quantity,
    reason: row.reason,
    answerWanted: row.answer_wanted,
    answer: row.answer,
    ...(expected
      ? {
          unitPrice: row.unit_price,
          currency: row.currency,
          amount: expected.amounts.get(row.id) ?? null,
        }
      : {}),
    replacementToCome: row.replacement_to_come,
    replacement: replacementOf(row),
    lots: lots
      .filter((lot) => lot.lineId === row.id)
      .map((lot): SupplierReturnLot => ({
        lotId: lot.lotId,
        code: lot.code,
        supplierLot: lot.supplierLot,
        expiresAt: lot.expiresAt,
        quantity: lot.quantity,
      })),
    pickableAt: pickable
      .filter((place) => place.line_id === row.id)
      .map((place): SupplierReturnPickablePlace => ({
        lotId: place.lot_id,
        lotCode: place.lot_code,
        locationId: place.location_id,
        ...seen(place.location_id),
        quantity: place.quantity,
      })),
  }));
}
