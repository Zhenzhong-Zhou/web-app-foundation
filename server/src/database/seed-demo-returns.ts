import type { INestApplicationContext } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { AUDIT_ACTIONS } from '../core/audit/audit-actions';
import { ProductsService } from '../modules/products/products.service';
import { ShipBackService } from '../modules/supplier-returns/ship-back.service';
import { SupplierAnswersService } from '../modules/supplier-returns/supplier-answers.service';
import { SupplierReturnListService } from '../modules/supplier-returns/supplier-return-list.service';
import { SupplierReturnsService } from '../modules/supplier-returns/supplier-returns.service';
import type { Database } from './database.module';
import { supplierReturns } from './schema';
import type { Audited } from './seed-demo-audit';
import { orderSteps } from './seed-demo-orders';
import { daysAgo } from './seed-demo-team';
import { daysFromNow } from './seed-demo-variety';

/**
 * What seed:demo holds for goods going back to a supplier (ADR-098, R11),
 * and for the receive journey (#712): four items of their own, each
 * tracking lots, made after every figure the manual checks name, so none
 * of those moves.
 *
 * - **ZN-25MG, SE-200MCG, IOD-150MCG and CU-2MG,** bought on PO-DEMO-17
 *   and received whole, ZN and IOD on Main's Shelf, SE and CU in the
 *   Blending room, each into a lot of its own with an expiry.
 * - **A return open:** the first, SR- on PO-DEMO-17, 12 of ZN-2609 sent
 *   back as damaged, raised and not shipped back, so its page offers Ship
 *   back and, the goods being on a shelf marked available, says how many
 *   of them a sale could still pick, with Move….
 * - **A return waiting for the supplier:** 20 of SE-2609 shipped back
 *   with the paper's fields filled (carrier, tracking number and Collected
 *   by) and the supplier's own return number, nine days ago, so Returns'
 *   To suppliers lists it with its wait.
 * - **A return closed with a credit that differs:** 15 of IOD-2609 shipped
 *   back and answered with a credit note for 64.80 of the 72.00 expected,
 *   the difference said to be a restocking fee.
 * - **PO-DEMO-18, to receive (#712):** the same four items again, 200, 150,
 *   100 and 120, confirmed and not received, so Receive has four tracked
 *   lines to take, each into the place its item already sits in.
 *
 * Through the services, with the audit row each route writes, as the rest
 * of the demo is. Read back as the screens read it, so a change upstream
 * that loses one of them fails the seed, and CI with it.
 */

/** What seed-demo.ts has made that this builds on. */
interface ReturnAnchors {
  actorId: string;
  shelfId: string;
  blendingId: string;
  supplierId: string;
}

export async function addReturns(
  app: INestApplicationContext,
  db: Database,
  audited: Audited,
  anchors: ReturnAnchors,
): Promise<string> {
  const products = app.get(ProductsService);
  const supplierReturnsService = app.get(SupplierReturnsService);
  const shipBacks = app.get(ShipBackService);
  const answers = app.get(SupplierAnswersService);
  const list = app.get(SupplierReturnListService);

  const actor = anchors.actorId;
  const ordering = orderSteps(app, audited, actor);

  async function item(sku: string, name: string) {
    const made = await products.create({
      type: 'good',
      name,
      variant: { sku, unitOfMeasure: 'each', tracksLots: true },
    });
    return made.variants[0].id;
  }

  const zinc = await item('ZN-25MG', 'Zinc 25 mg, 60 capsules');
  const selenium = await item('SE-200MCG', 'Selenium 200 mcg, 60 capsules');
  const iodine = await item('IOD-150MCG', 'Iodine 150 mcg, 60 capsules');
  const copper = await item('CU-2MG', 'Copper 2 mg, 60 capsules');

  const delivered = await ordering.create({
    partnerId: anchors.supplierId,
    direction: 'purchase',
    reference: 'PO-DEMO-17',
    lines: [
      line(zinc, '120', '3.1000'),
      line(selenium, '80', '2.4000'),
      line(iodine, '60', '4.8000'),
      line(copper, '90', '1.9500'),
    ],
  });
  await ordering.setStatus(delivered.id, 'confirmed');

  const places = [
    anchors.shelfId,
    anchors.blendingId,
    anchors.shelfId,
    anchors.blendingId,
  ];
  const lots = [
    { code: 'ZN-2609', expiresAt: daysFromNow(540) },
    { code: 'SE-2609', expiresAt: daysFromNow(420) },
    { code: 'IOD-2609', expiresAt: daysFromNow(480) },
    { code: 'CU-2609', expiresAt: daysFromNow(600) },
  ];
  const received: Awaited<ReturnType<typeof ordering.receive>>[] = [];
  for (const [at, ordered] of delivered.lines.entries()) {
    received.push(
      await ordering.receive(delivered.id, ordered.id, {
        toLocationId: places[at],
        quantity: ordered.quantityOrdered,
        lot: lots[at],
      }),
    );
  }
  const [zincLot, seleniumLot, iodineLot] = received.map((row) => row.lotId);
  if (!zincLot || !seleniumLot || !iodineLot) {
    throw new Error('PO-DEMO-17 made no lots for its tracked lines');
  }

  /** Raise, as POST /supplier-returns writes it, with its audit row. */
  function raise(input: Parameters<SupplierReturnsService['raise']>[0]) {
    return audited(
      actor,
      {
        action: AUDIT_ACTIONS.SUPPLIER_RETURN_CREATED,
        type: 'supplier_return',
        id: (raised: { id: string }) => raised.id,
        body: input,
        fields: ['orderId', 'partnerId', 'supplierReturnNumber', 'lines'],
      },
      () => supplierReturnsService.raise(input, actor),
    );
  }

  /** Ship back, as POST /supplier-returns/:id/ship-back writes it. */
  function shipBack(
    id: string,
    details: Parameters<typeof shipBacks.shipBack>[1],
  ) {
    return audited(
      actor,
      {
        action: AUDIT_ACTIONS.SUPPLIER_RETURN_SHIPPED_BACK,
        type: 'supplier_return',
        id,
        body: details,
        fields: ['carrier', 'trackingNumber', 'collectedBy'],
      },
      () => shipBacks.shipBack(id, details, actor),
    );
  }

  // Open: raised, nothing moved, its goods on a shelf a sale may pick from.
  const open = await raise({
    orderId: delivered.id,
    lines: [
      {
        variantId: zinc,
        lots: [{ lotId: zincLot, quantity: '12' }],
        reason: 'damaged',
        answerWanted: 'credit',
      },
    ],
  });

  // Waiting for the supplier: shipped back with the paper's fields filled.
  const waiting = await raise({
    orderId: delivered.id,
    supplierReturnNumber: 'RMA-48213',
    lines: [
      {
        variantId: selenium,
        lots: [{ lotId: seleniumLot, quantity: '20' }],
        reason: 'expired_or_quality',
        answerWanted: 'credit',
      },
    ],
  });
  await shipBack(waiting.id, {
    carrier: 'Purolator',
    trackingNumber: 'PUR-7301-2288',
    collectedBy: 'Marcus Webb',
  });

  // Closed: answered with a credit note for less than was expected.
  const closed = await raise({
    orderId: delivered.id,
    supplierReturnNumber: 'RMA-48190',
    lines: [
      {
        variantId: iodine,
        lots: [{ lotId: iodineLot, quantity: '15' }],
        reason: 'wrong_item',
        answerWanted: 'credit',
      },
    ],
  });
  await shipBack(closed.id, {
    carrier: 'Canada Post',
    trackingNumber: 'CP-2026-77410',
  });
  const answered = await supplierReturnsService.findById(closed.id, true, 'en');
  await audited(
    actor,
    {
      action: AUDIT_ACTIONS.SUPPLIER_RETURN_ANSWERED,
      type: 'supplier_return',
      id: closed.id,
    },
    () =>
      answers.record(
        closed.id,
        {
          lines: answered.lines.map((row) => ({
            lineId: row.id,
            answer: 'credit' as const,
          })),
          credits: [
            {
              currency: 'CAD',
              kind: 'credit_note',
              reference: 'CN-20418',
              creditDate: daysFromNow(-2),
              amount: '64.80',
              note: 'Restocking fee of 10%',
            },
          ],
        },
        actor,
      ),
  );

  // The wait shows in the list's days: raised ten days ago, shipped nine.
  await db
    .update(supplierReturns)
    .set({ createdAt: daysAgo(10), shippedAt: daysAgo(9) })
    .where(eq(supplierReturns.id, waiting.id));

  // #712: four tracked lines still to receive, each into its item's place.
  const toReceive = await ordering.create({
    partnerId: anchors.supplierId,
    direction: 'purchase',
    reference: 'PO-DEMO-18',
    lines: [
      line(zinc, '200', '3.1000'),
      line(selenium, '150', '2.4000'),
      line(iodine, '100', '4.8000'),
      line(copper, '120', '1.9500'),
    ],
  });
  await ordering.setStatus(toReceive.id, 'confirmed');

  // Read back as the screens read it.
  const page = await list.list({}, true, 'en');
  const states = new Map(
    page.entries.map((entry) => [entry.id, entry] as const),
  );
  const missing: string[] = [];
  if (states.get(open.id)?.status !== 'open') missing.push('a return open');
  const wait = states.get(waiting.id);
  if (wait?.status !== 'sent' || (wait.daysWaiting ?? 0) < 9) {
    missing.push('a return waiting for its supplier, nine days');
  }
  if (states.get(closed.id)?.status !== 'closed') {
    missing.push('a return closed');
  }
  const detail = await supplierReturnsService.findById(
    open.id,
    true,
    'en',
    true,
  );
  if (!detail.lines.some((row) => row.pickableAt.length > 0)) {
    missing.push('an open return with goods a sale could still pick');
  }
  const credited = await supplierReturnsService.findById(closed.id, true, 'en');
  if (!credited.credits.some((credit) => credit.difference)) {
    missing.push('a closed return with a credit that differs');
  }
  if (missing.length > 0) {
    throw new Error(
      `The demo's supplier returns are missing: ${missing.join('; ')}. See seed-demo-returns.ts`,
    );
  }

  return (
    `Supplier returns: 3 returns on PO-DEMO-17, one open with ${detail.lines[0].pickableAt[0]?.quantity} of ZN-2609 a sale could still pick, ` +
    `one waiting for the supplier ${wait?.daysWaiting} days (RMA-48213, Purolator), one closed with a credit that differs by ${credited.credits[0].difference}; ` +
    `PO-DEMO-18 confirmed with 4 tracked lines to receive`
  );
}

/** A purchase line in CAD, bought at a price. */
function line(variantId: string, quantityOrdered: string, unitPrice: string) {
  return { variantId, quantityOrdered, unitPrice, currency: 'CAD' };
}
