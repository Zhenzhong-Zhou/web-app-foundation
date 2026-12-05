import type { Services } from './services';

/** How many late costs the pool has been given since its stock left. */
export const LATE_COSTS = 24;

/**
 * What the plan check needs of the pool (ADR-098, R4; #693): the three
 * things that bring stock back at the value that left, each not yet done,
 * so a check can run it and roll it back, as often as it likes.
 */
export interface LatePool {
  variantId: string;
  /** A sale shipped from the pool, whose shipment a void would reverse. */
  voidOrderId: string;
  voidShipmentId: string;
  /** A sale shipped from it, with a return authorized and not received. */
  returnOrderId: string;
  returnAuthorizationId: string;
  returnLineId: string;
  /** A supplier return shipped back, waiting, which its undo would reverse. */
  supplierReturnId: string;
}

/**
 * A pool that has had many late costs (ADR-098's second run of step 6):
 * a good with no price when it was received, so its stock waits for a
 * cost; stock leaving it three ways that each come back (a shipment that
 * could be voided, a customer's return not yet received, and a ship back
 * that could be undone); and then the cost given, and given again,
 * `LATE_COSTS` times. Each way back works the share of every later late
 * cost out again from the walk, so each costs one read and one walk for
 * every one of them.
 *
 * By position and with no draw from the random source, written last so
 * the year before it is the year it was. Its names are its own, `LATE-`.
 */
export async function writeLatePool(
  services: Services,
  place: {
    binId: string;
    supplierId: string;
    customerId: string;
  },
  actorId: string,
): Promise<LatePool> {
  const product = await services.products.create({
    type: 'good',
    name: 'Late cost pool',
    variant: { sku: 'LATE-0001', unitOfMeasure: 'each' },
  });
  const variantId = product.variants[0].id;

  // Received with no price: the row waits for a cost.
  const purchase = await services.orders.create(
    {
      partnerId: place.supplierId,
      direction: 'purchase',
      reference: 'PO-LATE-1',
      lines: [{ variantId, quantityOrdered: '600' }],
    },
    actorId,
  );
  await services.orders.update(purchase.id, { status: 'confirmed' });
  await services.receipts.receive(
    purchase.id,
    purchase.lines[0].id,
    { toLocationId: place.binId, quantity: '600' },
    actorId,
  );

  // The row that waits, the newest the organization has, found by its code.
  const [waiting] = (await services.costs.needsCost({ limit: 1 }, null))
    .entries;
  if (waiting?.variantId !== variantId) {
    throw new Error('The late cost pool’s receipt is not waiting for a cost');
  }

  async function sold(reference: string) {
    const order = await services.orders.create(
      {
        partnerId: place.customerId,
        direction: 'sale',
        reference,
        lines: [
          {
            variantId,
            quantityOrdered: '5',
            unitPrice: '12.0000',
            currency: 'CAD',
          },
        ],
      },
      actorId,
    );
    await services.orders.update(order.id, { status: 'confirmed' });
    const shipment = await services.shipping.ship(
      order.id,
      {
        fromLocationId: place.binId,
        lines: [{ lineId: order.lines[0].id, quantity: '5' }],
      },
      actorId,
    );
    return { order, shipment };
  }

  const toVoid = await sold('SO-LATE-1');
  const toReturn = await sold('SO-LATE-2');
  const authorization = await services.rmas.create(
    {
      orderId: toReturn.order.id,
      reason: 'Damaged in transit',
      lines: [
        {
          lineId: toReturn.order.lines[0].id,
          quantity: '2',
          resolution: 'credit',
        },
      ],
    },
    actorId,
  );

  // Goods back to the supplier with no purchase, priced as typed.
  const sent = await services.supplierReturns.raise(
    {
      partnerId: place.supplierId,
      lines: [
        {
          variantId,
          quantity: '4',
          reason: 'damaged',
          answerWanted: 'credit',
          unitPrice: '5.0000',
          currency: 'CAD',
        },
      ],
    },
    actorId,
  );
  await services.shipBacks.shipBack(sent.id, {}, actorId);

  // The cost, given and given again, after all the stock above has left.
  for (let late = 0; late < LATE_COSTS; late++) {
    await services.costs.setCost(
      waiting.id,
      { unitPrice: late % 2 === 0 ? '5.0000' : '6.0000', currency: 'CAD' },
      actorId,
    );
  }

  return {
    variantId,
    voidOrderId: toVoid.order.id,
    voidShipmentId: toVoid.shipment.id,
    returnOrderId: toReturn.order.id,
    returnAuthorizationId: authorization.id,
    returnLineId: toReturn.order.lines[0].id,
    supplierReturnId: sent.id,
  };
}
