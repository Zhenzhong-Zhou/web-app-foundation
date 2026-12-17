import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { readableQuantity } from '../../common/readable-quantity';
import { dayIn, todayIn } from '../../common/today';
import { recordContext } from '../../core/audit/audit-context';
import { PERMISSIONS } from '../../core/authorization/permissions';
import { PermissionsService } from '../../core/authorization/permissions.service';
import { documentLanguages } from '../../core/organizations/document-languages';
import { timeZoneOf, todayOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import {
  lentRecords,
  lentRecordSaleLots,
  lentRecordSales,
  orders,
  partners,
  shipments,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { calendarDay, t } from '../../i18n/translate';
import { InvoiceDraftsService } from '../invoices/invoice-drafts.service';
import { holderPlace, isHolderPlaceOf } from '../locations/holder-places';
import { orderSeries, takeNumber } from '../numbering/document-numbers';
import { insertLines } from '../orders/order-line-pricing';
import { listForOrder } from '../price-lists/list-price';
import { inVariantOrder } from '../stock/availability';
import { keepCodeFacts, lockCodes } from '../stock/code-facts';
import { notExpired } from '../stock/not-expired';
import { StockService } from '../stock/stock.service';
import { atLine } from './at-line';
import type { ReportSoldDto, ReportSoldLineDto } from './dto/report-sold.dto';
import type {
  ReportedSale,
  ReportSoldPlan,
  ReportSoldPlanLine,
} from './dto/report-sold-response.dto';
import { type Locked, lockRecord } from './hand-over.service';
import { NO_SUCH_RECORD } from './lent-records.service';
import { kindOnRow } from './loans-only';
import { assertMovable, moveDayWithin } from './move-day.service';
import { recordLots } from './record-lots';
import {
  linesOf,
  lotNotLent,
  nothingWithThem,
  overWithThem,
  type RecordLine,
  setStatus,
} from './record-piles';

/** A line sent, held to the record's line. */
type Sold = ReportSoldLineDto & { line: RecordLine };

/** What leaves the store's place for one line: a lot of it, or none. */
interface Take {
  line: RecordLine;
  lotId: string | null;
  quantity: string;
}

/**
 * What Report sold made, and what its sale's own Shipped row says (CS9a):
 * what left, as Ship's row lists it, and the place it left from.
 */
export interface ReportSoldDone {
  reportedSale: ReportedSale;
  shipped: { items: string[]; locationId: string };
}

/**
 * The most members a reader is told may make the draft, as whom to ask
 * names (ADR-079).
 */
const INVOICE_MAKERS = 3;

/**
 * The most earlier sales of the same report number the amber line names,
 * then how many more (CS25a).
 */
const SAME_REPORTS_NAMED = 3;

/**
 * Report sold (ADR-099, amended, R4, R5, CE1, CE4, CE10): a store says
 * what it sold, or a partner holding a loan says what it kept and pays
 * for (CQ6a), and one save, the record's row locked first (E7), makes a
 * confirmed sale to the store at the prices given, its one shipment,
 * whole, out of the store's place, from the record's own lots there,
 * earliest expiry first or as chosen by hand, an expired lot taken all the
 * same; and the record closes itself at none still with them. No pick list
 * is asked for, whatever the organization's choice (ADR-097, amended): the
 * goods are on no shelf of ours.
 *
 * The shipment is the one the guard on a holder's place lets through
 * (reported-sales.ts): its movements are the record's own (`byRecord`),
 * from the place the record names, never one a request does. Its undo is
 * Void shipment, on the sale (R5).
 */
@Injectable()
export class ReportSoldService {
  private readonly logger = new Logger(ReportSoldService.name);

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly stock: StockService,
    private readonly drafts: InvoiceDraftsService,
    private readonly permissions: PermissionsService,
  ) {}

  /**
   * Whether a member may create invoices, so that Report sold drafts one
   * in its save (CE11): asked of the one place that decides (ADR-080), by
   * the permission's constant.
   */
  private async mayInvoice(membershipId: string | null): Promise<boolean> {
    const held = await this.permissions.heldBy(membershipId);
    return held.has(PERMISSIONS.INVOICES_CREATE);
  }

  /**
   * Who may make the draft a reader may not (CE11): null for a reader who
   * may; else up to three who may, by name, those who joined first first.
   */
  private async invoiceMakers(
    organizationId: string,
    mayInvoice: boolean,
  ): Promise<string[] | null> {
    if (mayInvoice) return null;
    const holders = await this.permissions.holdersOf(organizationId, [
      PERMISSIONS.INVOICES_CREATE,
    ]);
    return holders.slice(0, INVOICE_MAKERS).map((holder) => holder.name);
  }

  /**
   * Report sold's read, before the dialog (R4, CE10): each line with what
   * is still with the store, its lots there earliest expiry first, each
   * saying whether it has expired, and its price proposed as New order
   * proposes it, from the store's list; the store's place; and, for a
   * report number asked of, the sales it was recorded with before for this
   * store, each with its record, while each one's shipment stands (CS25a);
   * and, for a reader who may not create invoices, who may (CE11). Nothing
   * is written.
   */
  async plan(
    lentRecordId: string,
    reportNumber: string | undefined,
    membershipId: string | null,
  ): Promise<ReportSoldPlan> {
    const mayInvoice = await this.mayInvoice(membershipId);
    const read = await this.tenantDb.transaction(async (tx, organizationId) => {
      const org = sql`${organizationId}::uuid`;
      const [row] = await tx
        .select()
        .from(lentRecords)
        .where(
          and(
            eq(lentRecords.organizationId, organizationId),
            eq(lentRecords.id, lentRecordId),
          ),
        );
      if (!row) throw new NotFoundException(NO_SUCH_RECORD());
      if (!row.partnerId) throw notPartner(row);
      if (row.status !== 'lent') throw notOnConsignment(row);
      const store = row.partnerId;

      const timeZone = await timeZoneOf(tx, organizationId);
      const today = todayIn(timeZone);
      const list = await listForOrder(tx, organizationId, {
        direction: 'sale',
        isSample: false,
        partnerId: store,
      });

      const { rows } = await tx.execute<{
        line_id: string;
        variant_id: string;
        sku: string;
        tracks_lots: boolean;
        lot_id: string | null;
        lot_code: string | null;
        expires_at: string | null;
        expired: boolean;
        still: string | null;
        line_still: string;
        unit_price: string | null;
        place_name: string;
        base_currency: string | null;
      }>(sql`
        select l.id as line_id, l.variant_id, l.sku, v.tracks_lots,
          f.lot_id, lt.code as lot_code, lt.expires_at::text as expires_at,
          (f.lot_id is not null and not ${notExpired(today)}) as expired,
          f.still::numeric(18, 4)::text as still,
          coalesce(sum(f.still) over (partition by l.id), 0)
            ::numeric(18, 4)::text as line_still,
          p.unit_price::text as unit_price,
          loc.name as place_name, o.base_currency
        from lent_record_lines l
        join product_variants v
          on v.id = l.variant_id
          and v.organization_id = ${org}
        join organizations o
          on o.id = ${org}
        join locations loc
          on loc.organization_id = ${org}
          and ${isHolderPlaceOf(sql`loc`, sql`${store}::uuid`)}
        left join (${recordLots(organizationId, lentRecordId)}) f
          on f.line_id = l.id
          and f.still > 0
        left join lots lt
          on lt.id = f.lot_id
          and lt.organization_id = ${org}
        left join price_list_items p
          on p.organization_id = ${org}
          and p.price_list_id = ${list?.id ?? null}::uuid
          and p.variant_id = l.variant_id
        where l.organization_id = ${org}
          and l.lent_record_id = ${lentRecordId}::uuid
        order by l.id, lt.expires_at nulls last, lt.code, f.lot_id
      `);

      const lines = new Map<string, ReportSoldPlanLine>();
      for (const one of rows) {
        const line = lines.get(one.line_id) ?? {
          lineId: one.line_id,
          variantId: one.variant_id,
          sku: one.sku,
          tracksLots: one.tracks_lots,
          stillWithThem: one.line_still,
          lots: [],
          unitPrice: list ? one.unit_price : null,
          currency: list && one.unit_price !== null ? list.currency : null,
        };
        lines.set(one.line_id, line);
        if (one.still !== null) {
          line.lots.push({
            lotId: one.lot_id,
            lotCode: one.lot_code,
            expiresAt: one.expires_at,
            expired: one.expired,
            stillWithThem: one.still,
          });
        }
      }

      return {
        organizationId,
        placeName: rows[0]?.place_name ?? '',
        currency: list?.currency ?? rows[0]?.base_currency ?? null,
        // Whether a list prices the store's sales, so the dialog says
        // where prices come from, or that each is typed (review 51).
        hasPriceList: list !== null,
        lines: [...lines.values()],
        sameReports: reportNumber
          ? await sameReports(
              tx,
              organizationId,
              row.id,
              store,
              reportNumber,
              timeZone,
            )
          : null,
      };
    });
    const { organizationId, ...plan } = read;
    return {
      ...plan,
      invoiceMakers: await this.invoiceMakers(organizationId, mayInvoice),
    };
  }

  /**
   * Report sold (R4): the sale, its shipment, its draft invoice for a
   * member who may create invoices (CE11), and the record's figures, in
   * one transaction, on a consignment record or a loan a partner holds
   * (CQ6a). Refused before anything is written: a loan our own people
   * hold, or a record not on consignment or lent (409); a next report due
   * sent for a loan, whose day a report never moves (400); a line not on it,
   * sent twice, with no price or no currency, a lot not one it has at the
   * store or lots not adding up to the line's quantity (400, at its line);
   * more than is still with the store, of a line or of a lot, saying how
   * many are (409, at its line); and whatever the draft refuses, in the
   * invoice's words. A next report due sent moves a consignment record's
   * day in the same save (CS8a): a day before today refused, by Move the
   * day's check; and where the day has passed, one is required unless the
   * report closes the record (CS31a, 400, nothing written).
   */
  async report(
    lentRecordId: string,
    input: ReportSoldDto,
    actorId: string,
    membershipId: string | null,
  ): Promise<ReportSoldDone> {
    // Read in the save, before its transaction opens, which then waits on
    // no second connection.
    const mayInvoice = await this.mayInvoice(membershipId);
    const done = await this.tenantDb.transaction(async (tx, organizationId) => {
      const row = await lockRecord(tx, organizationId, lentRecordId);
      if (!row.partnerId) throw notPartner(row);
      if (row.status !== 'lent') throw notOnConsignment(row);
      const store = row.partnerId;
      // A loan's day is the day expected back, which a report leaves to
      // Move the day… (CQ6a: the same dialog without the day).
      if (row.kind === 'loan' && input.expectedBack != null) {
        throw new BadRequestException(
          t({
            id: 'loans.reportSold.loanNoDay',
            defaultMessage:
              'A loan’s day back is not moved by a report. Leave Next report due out, and use Move the day… instead.',
          }),
        );
      }

      // The next report due, where the report moves it (CS8a), held to
      // Move the day's own check; the day it already has is no move and
      // no error.
      const newDay =
        input.expectedBack != null && input.expectedBack !== row.expectedBack
          ? input.expectedBack
          : null;
      if (newDay) await assertMovable(tx, organizationId, row, newDay);

      // A report covers days already past: Sales up to no later than
      // the organization's today (ADR-052).
      const today = await todayOf(tx, organizationId);
      if (input.soldThrough > today) {
        throw new BadRequestException(
          t(
            {
              id: 'loans.reportSold.soldThroughLater',
              defaultMessage:
                '{kind, select, consignment {Choose the last day the store’s report covers: today or an earlier day.} other {Choose the last day the holder’s report covers: today or an earlier day.}}',
            },
            // A store's report, or a loan holder's (second review 2-9).
            { kind: row.kind },
          ),
        );
      }

      const lines = await linesOf(tx, organizationId, row.id);
      const sold = heldToLines(row, lines, input.lines);

      // The codes' locks before what is with the store is read (ADR-095,
      // 11a), as Take back and Close take them.
      const codes = [...new Set(sold.map((one) => one.line.variantId))];
      await lockCodes(tx, organizationId, codes);
      const byHand = chosenByHand(sold);
      await assertLotsChosen(tx, organizationId, row, store, sold, byHand);
      await assertWithStore(tx, organizationId, row, store, sold);
      const takes = await lotsToSell(tx, organizationId, row.id, sold, byHand);

      const place = await holderPlace(tx, organizationId, store);
      const listed = await asListed(tx, organizationId, store, sold);

      // A confirmed sale to the store (ADR-046): priced line by line, in
      // one currency, as insertLines holds it; its place in line for
      // stock is now, though it takes none of ours (ADR-045).
      const [order] = await tx
        .insert(orders)
        .values({
          organizationId,
          number: await takeNumber(
            tx,
            organizationId,
            orderSeries('sale'),
            today,
          ),
          partnerId: store,
          direction: 'sale',
          isSample: false,
          // The store's report number, which the invoice prints as it
          // prints a customer's order reference.
          reference: input.reportNumber ?? null,
          status: 'confirmed',
          confirmedAt: new Date(),
          createdBy: actorId,
        })
        .returning({ id: orders.id, number: orders.number });
      await insertLines(
        tx,
        organizationId,
        { id: order.id, direction: 'sale', isSample: false, partnerId: store },
        sold.map((one) => ({
          variantId: one.line.variantId,
          quantityOrdered: one.quantity,
          unitPrice: one.unitPrice,
          currency: one.currency,
          ...(listed && listed.variants.has(one.line.variantId)
            ? { priceSource: 'list' as const, priceListId: listed.listId }
            : {}),
        })),
      );

      // Its one shipment, out of the store's place; no pick list, whatever
      // the organization's choice (ADR-097, amended). The packing slip's
      // languages, fixed as the goods are sold (ADR-054).
      const [shipment] = await tx
        .insert(shipments)
        .values({
          organizationId,
          orderId: order.id,
          fromLocationId: place,
          ...(await documentLanguages(tx, organizationId, store)),
          createdBy: actorId,
        })
        .returning({ id: shipments.id });

      const [sale] = await tx
        .insert(lentRecordSales)
        .values({
          organizationId,
          lentRecordId: row.id,
          orderId: order.id,
          shipmentId: shipment.id,
          reportNumber: input.reportNumber ?? null,
          soldThrough: input.soldThrough,
          reportedBy: actorId,
        })
        .returning({ id: lentRecordSales.id });

      // In variant order, as Ship takes them (ADR-023).
      for (const take of inVariantOrder(takes, (one) => one.line.variantId)) {
        const movement = await this.stock.recordWithin(
          tx,
          organizationId,
          {
            variantId: take.line.variantId,
            lotId: take.lotId,
            fromLocationId: place,
            quantity: take.quantity,
            reason: 'shipment',
            referenceType: 'shipment',
            referenceId: shipment.id,
            // The record's own move out of its holder's place: the one
            // shipment the guard lets through (reported-sales.ts).
            byRecord: true,
          },
          actorId,
        );
        await tx.insert(lentRecordSaleLots).values({
          organizationId,
          saleId: sale.id,
          lentRecordLineId: take.line.id,
          lotId: take.lotId,
          movementId: movement.id,
          quantity: take.quantity,
        });
      }

      // Shipped whole: each line's fulfilled is what was ordered.
      await tx.execute(sql`
        update order_lines
        set quantity_fulfilled = quantity_ordered
        where organization_id = ${organizationId}::uuid
          and order_id = ${order.id}::uuid
      `);

      // At none still with the store, the record closes itself (R7).
      const closed = await nothingWithThem(tx, organizationId, row.id);
      if (closed) await setStatus(tx, organizationId, row.id, 'closed');

      // Its day passed, a report that leaves goods with the store names
      // the next one (CS31a), held to Move the day's check above; refused
      // at its field, the transaction writing nothing. One that closes the
      // record has no next report.
      if (
        row.kind === 'consignment' &&
        row.expectedBack < today &&
        !newDay &&
        !closed
      ) {
        throw new BadRequestException(dayPassed(row.expectedBack));
      }

      // The day moves in this save, kept as a move at this report (CS8a);
      // a record the report closed has no next report, so its day stays.
      const dayMoved =
        newDay && !closed ? { from: row.expectedBack, to: newDay } : null;
      if (dayMoved) {
        await moveDayWithin(
          tx,
          organizationId,
          row,
          dayMoved.to,
          { saleId: sale.id },
          actorId,
        );
      }

      await keepCodeFacts(tx, organizationId, codes);

      // Its draft invoice, by the code that drafts one from any shipment
      // (ADR-046, amended; CE11), for a member who may create invoices.
      // No tax code: it is chosen on the draft before issue, as on any
      // draft. Nothing is issued. Whatever the draft refuses refuses the
      // whole report, in its own words, and nothing of it is kept.
      const invoice = mayInvoice
        ? await this.drafts.draftWithin(
            tx,
            organizationId,
            { shipmentId: shipment.id },
            actorId,
          )
        : null;

      return {
        organizationId,
        row,
        sold,
        closed,
        dayMoved,
        place,
        reported: {
          orderId: order.id,
          orderNumber: order.number,
          shipmentId: shipment.id,
          invoiceId: invoice?.id ?? null,
          recordClosed: closed,
          expiredLots: await expiredSold(tx, organizationId, sale.id, today),
        },
      };
    });

    // A consignment record's kind, since a series' prefix may change
    // (step 7), and the sale and its draft by reference. The report number
    // is in the payload too, as a field the route names, kept as an
    // order's reference is (ADR-018's amendment for #801; CS37b).
    recordContext({
      ...kindOnRow(done.row),
      orderId: done.reported.orderId,
      ...(done.reported.invoiceId
        ? { invoiceId: done.reported.invoiceId }
        : {}),
      items: done.sold.map(
        (one) => `${one.line.sku} ${readableQuantity(one.quantity)}`,
      ),
      ...(done.closed ? { closed: true } : {}),
      ...(done.dayMoved ? { expectedBack: done.dayMoved } : {}),
    });
    this.logger.log(
      `Lent record ${done.row.number} reported sold as ${done.reported.orderId}, its draft invoice ${done.reported.invoiceId ?? 'still to make'}`,
    );
    return {
      reportedSale: {
        ...done.reported,
        invoiceMakers: await this.invoiceMakers(
          done.organizationId,
          mayInvoice,
        ),
      },
      // As Ship's row says what left, each line as it was sent.
      shipped: {
        items: done.sold.map((one) => `${one.line.sku} ${one.quantity}`),
        locationId: done.place,
      },
    };
  }
}

/**
 * A consignment record's next report due already passed, and the report
 * names no next one (CS31a): words.md's ⑮, at the field.
 */
function dayPassed(day: string) {
  return t(
    {
      id: 'loans.reportSold.dayPassed',
      defaultMessage: '{day} has passed. Choose the next report’s day.',
    },
    { day: calendarDay(day) },
  );
}

/**
 * Why a loan our own people hold has no Report sold: only a partner buys
 * what it holds (CQ6a).
 */
function notPartner(row: Locked) {
  return new ConflictException(
    t(
      {
        id: 'loans.reportSold.notPartner',
        defaultMessage:
          '{number} is held by our own people, and only goods a partner holds are reported sold. Take the goods back, or close what will not come back.',
      },
      { number: row.number },
    ),
  );
}

/**
 * Why a record in this status has nothing to report sold: a store's on a
 * consignment record, the holder's on a loan a partner holds (CQ6a;
 * review 19), each one whole message.
 */
function notOnConsignment(row: Locked) {
  const values = { number: row.number, status: row.status };
  return new ConflictException(
    row.kind === 'loan'
      ? t(
          {
            id: 'loans.reportSold.notLentToHolder',
            defaultMessage:
              '{status, select, to_hand_over {{number} has not been handed over yet, so the holder has nothing of it to sell. Hand it over first.} closed {Nothing on {number} is still with the holder, so there is nothing to report sold.} other {{number} is cancelled, so nothing on it was handed over.}}',
          },
          values,
        )
      : t(
          {
            id: 'loans.reportSold.notOnConsignment',
            defaultMessage:
              '{status, select, to_hand_over {{number} has not been handed over yet, so the store has nothing of it to sell. Hand it over first.} closed {Nothing on {number} is still with the store, so there is nothing to report sold.} other {{number} is cancelled, so nothing on it was handed over.}}',
          },
          values,
        ),
  );
}

/**
 * Each line sent held to the record (400): one of its lines, once, with a
 * price and its currency, since a sale is priced before it is confirmed
 * (ADR-046).
 */
function heldToLines(
  row: Locked,
  lines: RecordLine[],
  sent: ReportSoldLineDto[],
): Sold[] {
  const seen = new Set<string>();
  return sent.map((one) => {
    const line = lines.find((each) => each.id === one.lineId);
    if (!line) {
      throw new BadRequestException(
        t(
          {
            id: 'loans.reportSold.notOnRecord',
            defaultMessage:
              'A line reported sold is not on {number}. Open the record again and report from its lines.',
          },
          { number: row.number },
        ),
      );
    }
    if (seen.has(line.id)) {
      throw new BadRequestException(
        atLine(
          t(
            {
              id: 'loans.reportSold.lineTwice',
              defaultMessage:
                '{sku} is reported twice. Give it once, with all that was sold.',
            },
            { sku: line.sku },
          ),
          line.id,
        ),
      );
    }
    seen.add(line.id);
    // Sent as null is left out: `@IsOptional` lets null through (review 3).
    if (one.unitPrice == null) {
      throw new BadRequestException(
        atLine(
          t(
            {
              id: 'loans.reportSold.priceNeeded',
              defaultMessage:
                'Give {sku} a price: a sale is priced before it is confirmed. Zero is a price.',
            },
            { sku: line.sku },
          ),
          line.id,
        ),
      );
    }
    if (one.currency == null) {
      throw new BadRequestException(
        atLine(
          t(
            {
              id: 'loans.reportSold.currencyNeeded',
              defaultMessage: 'Say which currency the price of {sku} is in.',
            },
            { sku: line.sku },
          ),
          line.id,
        ),
      );
    }
    return { ...one, line };
  });
}

/**
 * The lines sent at the price Report sold's read proposed, the store's
 * list's in its currency, compared in SQL (ADR-025): saved as the list's,
 * as New order saves a price it proposed; any other as typed (manual).
 * Null where the store has no list.
 */
async function asListed(
  tx: Transaction,
  organizationId: string,
  store: string,
  sold: Sold[],
): Promise<{ listId: string; variants: Set<string> } | null> {
  const list = await listForOrder(tx, organizationId, {
    direction: 'sale',
    isSample: false,
    partnerId: store,
  });
  if (!list) return null;
  const { rows } = await tx.execute<{ variant_id: string }>(sql`
    select s.variant_id
    from (values ${sql.join(
      sold.map(
        (one) =>
          sql`(${one.line.variantId}::uuid, ${one.unitPrice}::numeric, ${one.currency}::text)`,
      ),
      sql`, `,
    )}) as s(variant_id, unit_price, currency)
    join price_list_items p
      on p.organization_id = ${organizationId}::uuid
      and p.price_list_id = ${list.id}::uuid
      and p.variant_id = s.variant_id
      and p.unit_price = s.unit_price
    where s.currency = ${list.currency}
  `);
  return {
    listId: list.id,
    variants: new Set(rows.map((one) => one.variant_id)),
  };
}

/** The store's name, for a refusal that says what is with it. */
async function storeName(
  tx: Transaction,
  organizationId: string,
  store: string,
): Promise<string> {
  const [partner] = await tx
    .select({ name: partners.name })
    .from(partners)
    .where(
      and(eq(partners.organizationId, organizationId), eq(partners.id, store)),
    );
  return partner.name;
}

/** A lot chosen by hand, which always names its lot. */
type ByHand = Take & { lotId: string };

/** The lots chosen by hand, each line's, as sent: checked, then taken. */
function chosenByHand(sold: Sold[]): ByHand[] {
  return sold.flatMap((one) =>
    (one.lots ?? []).map((lot) => ({
      line: one.line,
      lotId: lot.lotId,
      quantity: lot.quantity,
    })),
  );
}

/**
 * Lots chosen by hand (400, at their line): each one the record has of
 * the line's item, none for an item without lots, adding up to the line's
 * quantity, compared in SQL (ADR-025); then none more than is still with
 * the store (409, at its line).
 */
async function assertLotsChosen(
  tx: Transaction,
  organizationId: string,
  row: Locked,
  store: string,
  sold: Sold[],
  piles: ByHand[],
): Promise<void> {
  if (!piles.length) return;

  const strange = await lotNotLent(tx, organizationId, row.id, piles);
  if (strange) {
    throw new BadRequestException(
      atLine(
        t(
          {
            id: 'loans.reportSold.lotOfLine',
            defaultMessage:
              '{tracked, select, yes {Choose lots of {sku} that {number} has at the store.} other {{sku} has no lots, so report it sold without one.}}',
          },
          {
            sku: strange.line.sku,
            number: row.number,
            tracked: strange.line.tracksLots ? 'yes' : 'no',
          },
        ),
        strange.line.id,
        strange.lotId,
      ),
    );
  }

  const chosen = sold.filter((one) => one.lots);
  const { rows } = await tx.execute<{ line_id: string; chosen: string }>(sql`
    select p.line_id, sum(p.quantity)::numeric(18, 4)::text as chosen
    from (values ${sql.join(
      chosen.flatMap((one) =>
        one.lots!.map(
          (lot) =>
            sql`(${one.line.id}::uuid, ${lot.quantity}::numeric, ${one.quantity}::numeric)`,
        ),
      ),
      sql`, `,
    )}) as p(line_id, quantity, sold)
    group by p.line_id, p.sold
    having sum(p.quantity) <> p.sold
    limit 1
  `);
  const [apart] = rows;
  if (apart) {
    const one = chosen.find((each) => each.line.id === apart.line_id)!;
    throw new BadRequestException(
      atLine(
        t(
          {
            id: 'loans.reportSold.lotsAddUp',
            defaultMessage:
              'The lots chosen for {sku} add up to {chosen}, not the {quantity} sold. Make them add up, or leave the lots to be taken earliest expiry first.',
          },
          {
            sku: one.line.sku,
            chosen: readableQuantity(apart.chosen),
            quantity: readableQuantity(one.quantity),
          },
        ),
        one.line.id,
      ),
    );
  }

  const over = await overWithThem(tx, organizationId, row.id, piles);
  if (over)
    throw moreThanWithStore(over, await storeName(tx, organizationId, store));
}

/**
 * No line more than is still with the store, its lots together (R4),
 * compared in SQL (ADR-025): refused at its line, saying how many are.
 */
async function assertWithStore(
  tx: Transaction,
  organizationId: string,
  row: Locked,
  store: string,
  sold: Sold[],
): Promise<void> {
  const { rows } = await tx.execute<{
    line_id: string;
    sku: string;
    still: string;
  }>(sql`
    select p.line_id, l.sku,
      coalesce(sum(f.still), 0)::numeric(18, 4)::text as still
    from (values ${sql.join(
      sold.map((one) => sql`(${one.line.id}::uuid, ${one.quantity}::numeric)`),
      sql`, `,
    )}) as p(line_id, quantity)
    join lent_record_lines l
      on l.id = p.line_id
      and l.organization_id = ${organizationId}::uuid
    left join (${recordLots(organizationId, row.id)}) f
      on f.line_id = p.line_id
    group by p.line_id, p.quantity, l.sku
    having p.quantity > coalesce(sum(f.still), 0)
    order by l.sku
    limit 1
  `);
  const [over] = rows;
  if (over) {
    throw moreThanWithStore(
      { ...over, lot_id: null, lot_code: null },
      await storeName(tx, organizationId, store),
    );
  }
}

function moreThanWithStore(
  over: {
    line_id: string;
    lot_id: string | null;
    sku: string;
    lot_code: string | null;
    still: string;
  },
  store: string,
) {
  const count = readableQuantity(over.still);
  return new ConflictException(
    atLine(
      t(
        {
          id: 'loans.reportSold.moreThanWithStore',
          defaultMessage:
            'Only {count} of {tracked, select, yes {lot {lot}} other {{sku}}} {count, select, 1 {is} other {are}} with {store}. Report no more than that sold.',
        },
        {
          count,
          sku: over.sku,
          lot: over.lot_code ?? '',
          tracked: over.lot_code ? 'yes' : 'no',
          store,
        },
      ),
      over.line_id,
      over.lot_id,
    ),
  );
}

/**
 * What leaves the store's place, line by line: the lots chosen by hand,
 * else the record's lots there earliest expiry first, an expired one
 * among them, since the store sold it (CE4); an item without lots, its
 * one pile. Worked out in SQL, in one statement (ADR-025).
 */
async function lotsToSell(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  sold: Sold[],
  byHand: Take[],
): Promise<Take[]> {
  const rest = sold.filter((one) => !one.lots);
  if (!rest.length) return byHand;

  const { rows } = await tx.execute<{
    line_id: string;
    lot_id: string | null;
    quantity: string;
  }>(sql`
    select x.line_id, x.lot_id,
      least(x.still, x.need - (x.reached - x.still))
        ::numeric(18, 4)::text as quantity
    from (
      select p.line_id, f.lot_id, f.still, p.need,
        sum(f.still) over (
          partition by p.line_id
          order by lt.expires_at nulls last, lt.code, f.lot_id
          rows unbounded preceding
        ) as reached
      from (values ${sql.join(
        rest.map(
          (one) => sql`(${one.line.id}::uuid, ${one.quantity}::numeric)`,
        ),
        sql`, `,
      )}) as p(line_id, need)
      join (${recordLots(organizationId, lentRecordId)}) f
        on f.line_id = p.line_id
        and f.still > 0
      left join lots lt
        on lt.id = f.lot_id
        and lt.organization_id = ${organizationId}::uuid
    ) x
    where x.reached - x.still < x.need
    order by x.line_id, x.reached
  `);
  return [
    ...byHand,
    ...rows.map((one) => ({
      line: rest.find((each) => each.line.id === one.line_id)!.line,
      lotId: one.lot_id,
      quantity: one.quantity,
    })),
  ];
}

/** The lots a reported sale took that had expired by today (CE4). */
async function expiredSold(
  tx: Transaction,
  organizationId: string,
  saleId: string,
  today: string,
): Promise<ReportedSale['expiredLots']> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    sku: string;
    lot_code: string;
    expires_at: string;
  }>(sql`
    select distinct l.sku, lt.code as lot_code,
      lt.expires_at::text as expires_at
    from lent_record_sale_lots sl
    join lent_record_lines l
      on l.id = sl.lent_record_line_id
      and l.organization_id = ${org}
    join lots lt
      on lt.id = sl.lot_id
      and lt.organization_id = ${org}
    where sl.organization_id = ${org}
      and sl.sale_id = ${saleId}::uuid
      and not ${notExpired(today)}
    order by l.sku, lt.code
  `);
  return rows.map((one) => ({
    sku: one.sku,
    lotCode: one.lot_code,
    expiresAt: one.expires_at,
  }));
}

/**
 * The sales a report number was recorded with before for this store (CE10,
 * CS25a), on this record or another of its, while each one's shipment
 * stands: a voided one is undone, so typing its number again is the
 * correction. Numbers match whatever their case and outer spaces. Up to
 * three, this record's own first, so the dialog warns of the same report
 * typed twice however many other records came before (second review 2-3),
 * then the first recorded first, and how many more; read from the store's
 * records, so the read is bounded by its sales. Never refused.
 */
async function sameReports(
  tx: Transaction,
  organizationId: string,
  lentRecordId: string,
  store: string,
  reportNumber: string,
  timeZone: string,
): Promise<ReportSoldPlan['sameReports']> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    created_at: Date;
    order_id: string;
    order_number: string;
    lent_record_id: string;
    record_number: string;
    total: number;
  }>(sql`
    select s.created_at, o.id as order_id, o.number as order_number,
      r.id as lent_record_id, r.number as record_number,
      (count(*) over ())::int as total
    from lent_records r
    join lent_record_sales s
      on s.lent_record_id = r.id
      and s.organization_id = ${org}
    join shipments sh
      on sh.id = s.shipment_id
      and sh.organization_id = ${org}
      and sh.voided_at is null
    join orders o
      on o.id = s.order_id
      and o.organization_id = ${org}
    where r.organization_id = ${org}
      and r.partner_id = ${store}::uuid
      and lower(btrim(s.report_number)) = lower(btrim(${reportNumber}))
    order by (s.lent_record_id = ${lentRecordId}::uuid) desc, s.id
    limit ${SAME_REPORTS_NAMED}
  `);
  if (rows.length === 0) return null;
  return {
    sales: rows.map((found) => ({
      recordedOn: dayIn(timeZone, found.created_at),
      orderId: found.order_id,
      orderNumber: found.order_number,
      lentRecordId: found.lent_record_id,
      recordNumber: found.record_number,
    })),
    more: rows[0].total - rows.length,
  };
}
