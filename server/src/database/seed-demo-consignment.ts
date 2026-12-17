import type { INestApplicationContext } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { AuditService } from '../core/audit/audit.service';
import { AUDIT_ACTIONS } from '../core/audit/audit-actions';
import { LentRecordListService } from '../modules/loans/lent-record-list.service';
import { LentRecordsService } from '../modules/loans/lent-records.service';
import { ReportSoldService } from '../modules/loans/report-sold.service';
import { PartnerAddressesService } from '../modules/partners/partner-addresses.service';
import { PartnersService } from '../modules/partners/partners.service';
import { PriceListsService } from '../modules/price-lists/price-lists.service';
import { ProductsService } from '../modules/products/products.service';
import type { Database } from './database.module';
import {
  lentRecords,
  lentRecordSales,
  lentRecordTakeBacks,
  memberships,
  partners,
} from './schema';
import type { Audited } from './seed-demo-audit';
import { loanSteps } from './seed-demo-loans';
import { orderSteps } from './seed-demo-orders';
import { daysAgo } from './seed-demo-team';
import { daysFromNow } from './seed-demo-variety';

/**
 * What seed:demo holds for goods on consignment (ADR-099, amended, R12):
 * two items of their own, made after every figure the manual checks name,
 * so none of those moves, each lot of them expiring more than the 90 days
 * Expiring soon counts, bought on PO-DEMO-21 and put away on Main's Shelf.
 *
 * - **GUM-ASH-60,** ashwagandha gummies, 200, in two lots, AG-2609 (80,
 *   expiring in 100 days) and AG-2611 (120, in 420); **SYR-ELD-250,**
 *   elderberry syrup, 150, lot ES-2611.
 *
 * Two stores, and four consignment records, one in each state a screen
 * shows:
 *
 * - **Kerrisdale Natural Health,** a customer who asks 120 days left on a
 *   lot, so Hand over leaves AG-2609 to be chosen by hand; its sale price
 *   list, Retail stores CAD, and a billing address, so a reported sale's
 *   invoice can be issued. It holds:
 *   - **Late and partly sold:** 80 gummies, 60 of AG-2611 and 20 of
 *     AG-2609 chosen by hand, which the store's minimum would leave out,
 *     so that lot reads "Fewer than 120 days left", and 24 syrups; 30
 *     gummies, the earliest lot first, and 10 syrups reported sold on
 *     report KNH-0412, the next report due 6 days ago; the sale and its
 *     draft invoice stand.
 *   - **To hand over:** 30 gummies, the lot AG-2609 left out by the store's
 *     minimum, the lot AG-2611 proposed.
 *   - **Closed:** 12 syrups, 9 reported sold and 3 taken back Good, which
 *     closed it by itself.
 * - **Granville Island Apothecary,** which holds the loan LN-000005 as
 *   well: **20 syrups on consignment,** its next report due in 5 days.
 *
 * Through the services, with the audit rows each route writes, as the rest
 * of the demo is; a record's day written past by hand, since no route takes
 * one (R2, R8). Read back as the screens read them, so a change upstream
 * that loses one of them fails the seed, and CI with it.
 */

/** What seed-demo.ts and seed-demo-loans.ts have made that this builds on. */
interface ConsignmentAnchors {
  actorId: string;
  organizationId: string;
  siteId: string;
  shelfId: string;
  supplierId: string;
}

/** The days a lot must have left to go to Kerrisdale Natural Health. */
const STORE_MINIMUM = 120;

export async function addConsignment(
  app: INestApplicationContext,
  db: Database,
  audited: Audited,
  anchors: ConsignmentAnchors,
): Promise<string> {
  const products = app.get(ProductsService);
  const partnerService = app.get(PartnersService);
  const addresses = app.get(PartnerAddressesService);
  const priceLists = app.get(PriceListsService);
  const records = app.get(LentRecordsService);
  const reports = app.get(ReportSoldService);
  const lentList = app.get(LentRecordListService);
  const audit = app.get(AuditService);

  const actor = anchors.actorId;
  const organizationId = anchors.organizationId;
  const ordering = orderSteps(app, audited, actor);
  const { raise, handOver, takeBack } = loanSteps(app, audited, actor);
  const created = (made: { id: string }) => made.id;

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

  async function item(sku: string, name: string) {
    const made = await audited(
      actor,
      { action: AUDIT_ACTIONS.PRODUCT_CREATED, type: 'product', id: created },
      () =>
        products.create({
          type: 'good',
          name,
          variant: { sku, unitOfMeasure: 'each', tracksLots: true },
        }),
    );
    return made.variants[0].id;
  }

  const gummies = await item('GUM-ASH-60', 'Ashwagandha gummies, 60 count');
  const syrup = await item('SYR-ELD-250', 'Elderberry syrup, 250 ml');

  // Bought and put away whole: the goods the records below consign.
  const delivered = await ordering.create({
    partnerId: anchors.supplierId,
    direction: 'purchase',
    reference: 'PO-DEMO-21',
    lines: [bought(gummies, '200', '5.2000'), bought(syrup, '150', '6.8000')],
  });
  await ordering.setStatus(delivered.id, 'confirmed');

  function lineOf(variantId: string): string {
    const line = delivered.lines.find((each) => each.variantId === variantId);
    if (!line) throw new Error(`PO-DEMO-21 has no line for ${variantId}`);
    return line.id;
  }

  async function receive(
    variantId: string,
    quantity: string,
    lot: { code: string; expiresAt: string },
  ) {
    const movement = await ordering.receive(delivered.id, lineOf(variantId), {
      toLocationId: anchors.shelfId,
      quantity,
      lot,
    });
    if (!movement.lotId) throw new Error(`No lot made for ${lot.code}`);
    return movement.lotId;
  }

  // The shorter lot expires beyond the 90 days Expiring soon counts, and
  // before the 120 days the store asks.
  const shortLot = await receive(gummies, '80', {
    code: 'AG-2609',
    expiresAt: daysFromNow(100),
  });
  const longLot = await receive(gummies, '120', {
    code: 'AG-2611',
    expiresAt: daysFromNow(420),
  });
  await receive(syrup, '150', {
    code: 'ES-2611',
    expiresAt: daysFromNow(400),
  });

  // The store's price list, proposed at Report sold (CQ3a).
  const list = await audited(
    actor,
    {
      action: AUDIT_ACTIONS.PRICE_LIST_CREATED,
      type: 'price_list',
      id: created,
      body: { name: 'Retail stores CAD', direction: 'sale', currency: 'CAD' },
      fields: ['name', 'direction', 'currency'],
    },
    () =>
      priceLists.create({
        name: 'Retail stores CAD',
        direction: 'sale',
        currency: 'CAD',
      }),
  );
  for (const [variantId, unitPrice] of [
    [gummies, '18.9900'],
    [syrup, '14.4900'],
  ] as const) {
    await audited(
      actor,
      {
        action: AUDIT_ACTIONS.PRICE_LIST_ITEM_SET,
        type: 'price_list',
        id: list.id,
        body: { unitPrice },
        fields: ['unitPrice'],
      },
      () => priceLists.setItem(list.id, variantId, { unitPrice }),
    );
  }

  // A store that asks 120 days left, its price list and the address its
  // invoices are billed to.
  const kerrisdale = await audited(
    actor,
    { action: AUDIT_ACTIONS.PARTNER_CREATED, type: 'partner', id: created },
    () =>
      partnerService.create({
        name: 'Kerrisdale Natural Health',
        code: 'KERRISDALE',
        isCustomer: true,
        minDaysLeft: STORE_MINIMUM,
      }),
  );
  await audited(
    actor,
    {
      action: AUDIT_ACTIONS.PARTNER_UPDATED,
      type: 'partner',
      id: kerrisdale.id,
    },
    () => partnerService.update(kerrisdale.id, { salePriceListId: list.id }),
  );
  await audited(
    actor,
    {
      action: AUDIT_ACTIONS.PARTNER_ADDRESS_CREATED,
      type: 'partner',
      id: kerrisdale.id,
    },
    () =>
      addresses.create(kerrisdale.id, {
        label: 'Accounts payable',
        line1: '2150 W 41st Ave',
        city: 'Vancouver',
        region: 'BC',
        postalCode: 'V6M 1Z5',
        country: 'CA',
        isBilling: true,
        isShipping: true,
        isDefault: true,
      }),
  );
  const granville = await partnerOf('GRANVILLE');

  /** Whoever reports signs as the Owner, whose membership holds the right to draft. */
  const [membership] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.userId, actor),
        eq(memberships.organizationId, organizationId),
      ),
    );

  /**
   * Report sold, as POST /lent-records/:id/report-sold writes it: the
   * record's row, then the sale's own, as the controller's saleRows does
   * (CS9a, CE11), each once the save has committed.
   */
  async function reportSold(
    id: string,
    input: Parameters<ReportSoldService['report']>[1],
  ) {
    const done = await audited(
      actor,
      {
        action: AUDIT_ACTIONS.LENT_RECORD_SOLD_REPORTED,
        type: 'lent_record',
        id,
        body: input,
        fields: ['soldThrough', 'reportNumber'],
      },
      () => reports.report(id, input, actor, membership.id),
    );
    const { orderId, shipmentId, invoiceId } = done.reportedSale;
    const rows = [
      {
        action: AUDIT_ACTIONS.ORDER_CREATED,
        resourceType: 'order',
        resourceId: orderId,
        payload: { lentRecordId: id },
      },
      {
        action: AUDIT_ACTIONS.ORDER_UPDATED,
        resourceType: 'order',
        resourceId: orderId,
        payload: { status: 'confirmed', lentRecordId: id },
      },
      {
        action: AUDIT_ACTIONS.ORDER_SHIPPED,
        resourceType: 'order',
        resourceId: orderId,
        payload: { ...done.shipped, lentRecordId: id },
      },
      ...(invoiceId
        ? [
            {
              action: AUDIT_ACTIONS.INVOICE_CREATED,
              resourceType: 'invoice',
              resourceId: invoiceId,
              payload: { shipmentId },
            },
          ]
        : []),
    ];
    await audit.recordAll(rows.map((row) => ({ actorId: actor, ...row })));
    return done;
  }

  const lineIds = async (id: string) =>
    (await records.findById(id, 'en')).lines.map((line) => line.id);

  // Late and partly sold: raised with the day ahead, as a route takes it,
  // handed over from the whole site (the long lot, the short one being too
  // short for the store) and part of it reported sold; then the days
  // written to read in order, the next report due past by hand.
  const late = await raise({
    kind: 'consignment',
    partnerId: kerrisdale.id,
    expectedBack: daysFromNow(14),
    contact: 'Anita Rao, 604-555-0163',
    theirReference: 'KNH-CONSIGN-7',
    note: 'The front counter and the window shelf.',
    lines: [
      { variantId: gummies, quantity: '80' },
      { variantId: syrup, quantity: '24' },
    ],
  });
  const [lateGummies, lateSyrup] = await lineIds(late.id);
  await handOver(late.id, {
    fromLocationId: anchors.siteId,
    receivedBy: 'Anita Rao',
    byHand: [
      {
        lineId: lateGummies,
        lotId: longLot,
        locationId: anchors.shelfId,
        quantity: '60',
      },
      {
        lineId: lateGummies,
        lotId: shortLot,
        locationId: anchors.shelfId,
        quantity: '20',
      },
    ],
  });
  await reportSold(late.id, {
    reportNumber: 'KNH-0412',
    soldThrough: daysFromNow(-1),
    lines: [
      {
        lineId: lateGummies,
        quantity: '30',
        unitPrice: '18.9900',
        currency: 'CAD',
      },
      {
        lineId: lateSyrup,
        quantity: '10',
        unitPrice: '14.4900',
        currency: 'CAD',
      },
    ],
  });
  await db
    .update(lentRecords)
    .set({
      expectedBack: daysFromNow(-6),
      createdAt: daysAgo(41),
      handedOverAt: daysAgo(38),
    })
    .where(eq(lentRecords.id, late.id));

  // To hand over: the store's minimum leaves AG-2609 to be chosen by hand.
  const toHandOver = await raise({
    kind: 'consignment',
    partnerId: kerrisdale.id,
    expectedBack: daysFromNow(21),
    lines: [{ variantId: gummies, quantity: '30' }],
  });

  // Closed by itself: 9 reported sold and 3 back Good, of 12.
  const closed = await raise({
    kind: 'consignment',
    partnerId: kerrisdale.id,
    expectedBack: daysFromNow(10),
    lines: [{ variantId: syrup, quantity: '12' }],
  });
  await handOver(closed.id, { fromLocationId: anchors.siteId });
  const [closedLine] = await lineIds(closed.id);
  await reportSold(closed.id, {
    reportNumber: 'KNH-0388',
    soldThrough: daysFromNow(-40),
    lines: [
      {
        lineId: closedLine,
        quantity: '9',
        unitPrice: '14.4900',
        currency: 'CAD',
      },
    ],
  });
  const closedRecord = await records.findById(closed.id, 'en');
  await takeBack(closed.id, {
    piles: closedRecord.lines[0].lots.map((lot) => ({
      lineId: closedLine,
      lotId: lot.lotId ?? undefined,
      quantity: lot.stillWithThem,
      condition: 'good' as const,
      toLocationId: anchors.shelfId,
    })),
  });
  await db
    .update(lentRecords)
    .set({ createdAt: daysAgo(75), handedOverAt: daysAgo(72) })
    .where(eq(lentRecords.id, closed.id));
  await db
    .update(lentRecordSales)
    .set({ createdAt: daysAgo(40) })
    .where(eq(lentRecordSales.lentRecordId, closed.id));
  await db
    .update(lentRecordTakeBacks)
    .set({ createdAt: daysAgo(38) })
    .where(eq(lentRecordTakeBacks.lentRecordId, closed.id));

  // The second store, whose next report falls due within 7 days. It holds a
  // loan too, LN-000005.
  const soon = await raise({
    kind: 'consignment',
    partnerId: granville,
    expectedBack: daysFromNow(5),
    contact: 'Front desk, 604-555-0177',
    lines: [{ variantId: syrup, quantity: '20' }],
  });
  await handOver(soon.id, {
    fromLocationId: anchors.siteId,
    receivedBy: 'Front desk',
  });
  await db
    .update(lentRecords)
    .set({ createdAt: daysAgo(30), handedOverAt: daysAgo(28) })
    .where(eq(lentRecords.id, soon.id));

  // Read back as the screens read them.
  const consigned = await lentList.list({ kind: 'consignment' });
  const states = new Map(
    consigned.entries.map((entry) => [entry.id, entry] as const),
  );
  const missing: string[] = [];
  const lateOne = states.get(late.id);
  if (
    lateOne?.kind !== 'consignment' ||
    lateOne.status !== 'lent' ||
    (lateOne.daysLate ?? 0) < 1
  ) {
    missing.push('a consignment record late');
  }
  const lateDetail = await records.findById(late.id, 'en');
  const soldGummies = lateDetail.lines.find((line) => line.id === lateGummies);
  if (
    soldGummies?.sold !== '30.0000' ||
    soldGummies.stillWithThem !== '50.0000' ||
    lateDetail.sales.length !== 1 ||
    lateDetail.sales[0].invoice?.status !== 'draft' ||
    lateDetail.minDaysLeft !== STORE_MINIMUM
  ) {
    missing.push(
      'a consignment record partly sold, its draft invoice standing, at a store that asks 120 days left',
    );
  }
  if (
    !lateDetail.lines.some((line) =>
      line.lots.some((lot) => lot.expiresBeforeDue),
    )
  ) {
    missing.push(
      'a consignment record holding a lot with fewer days left than the store asks',
    );
  }
  if (states.get(toHandOver.id)?.status !== 'to_hand_over') {
    missing.push('a consignment record to hand over');
  }
  if (states.get(closed.id)?.status !== 'closed') {
    missing.push('a consignment record closed by a report and a take-back');
  }
  const soonOne = states.get(soon.id);
  if (soonOne?.status !== 'lent' || (soonOne.daysLate ?? 0) > 0) {
    missing.push('a second store with a record not yet late');
  }
  const dueSoon = await lentList.list({ kind: 'consignment', due: 'soon' });
  if (!dueSoon.entries.some((entry) => entry.id === soon.id)) {
    missing.push('a consignment record due within 7 days');
  }
  const counts = consigned.counts;
  if (counts?.late !== 1) missing.push('exactly one consignment record late');

  // The loans' tab never holds one (CS2a).
  const loans = await lentList.list({});
  if (loans.entries.some((entry) => entry.kind !== 'loan')) {
    missing.push('a loans tab with no consignment record in it');
  }
  if (missing.length > 0) {
    throw new Error(
      `The demo's consignment records are missing: ${missing.join('; ')}. See seed-demo-consignment.ts`,
    );
  }

  return (
    `Consignment: ${counts?.all} consignment records (${counts?.late} late, ${counts?.lent} on consignment, ${counts?.toHandOver} to hand over, ${counts?.closed} closed) at two stores, ` +
    `${lateOne?.number} ${lateOne?.daysLate} days late and partly sold on report KNH-0412 with its draft invoice, ${states.get(toHandOver.id)?.number} to hand over at a store that asks ${STORE_MINIMUM} days left, ` +
    `${states.get(closed.id)?.number} closed, ${soonOne?.number} due in 5 days`
  );
}

/** A purchase line in CAD, bought at a price. */
function bought(variantId: string, quantityOrdered: string, unitPrice: string) {
  return { variantId, quantityOrdered, unitPrice, currency: 'CAD' };
}
