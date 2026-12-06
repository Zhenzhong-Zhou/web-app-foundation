import type { INestApplication } from '@nestjs/common';

import {
  body,
  createPartner,
  createVariant,
  registerOrganization,
} from './fixtures';

/**
 * The supplier-return specs' shared beginnings (review 57): each spec's
 * world is these, and what it adds of its own beside them.
 */

type Organization = Awaited<ReturnType<typeof registerOrganization>>;
type Agent = Organization['agent'];

/** An organization keeping its books in CAD, with its supplier. */
export async function returnsOrganization(
  app: INestApplication,
  slug: string,
): Promise<{ org: Organization; supplier: string }> {
  const org = await registerOrganization(app, slug);
  await org.agent
    .patch('/v1/organization')
    .send({ baseCurrency: 'CAD' })
    .expect(204);
  const supplier = await createPartner(org.agent, {
    name: 'Pacific Extracts',
  });
  return { org, supplier };
}

/** Vitamin C, VITC-100, without lots; Elderberry syrup, ELD-250, by lot. */
export async function vitaminAndSyrup(
  agent: Agent,
): Promise<{ vitamin: string; syrup: string }> {
  const vitamin = await createVariant(agent, {
    type: 'good',
    name: 'Vitamin C',
    variant: { sku: 'VITC-100' },
  });
  const syrup = await createVariant(agent, {
    type: 'good',
    name: 'Elderberry syrup',
    variant: { sku: 'ELD-250', tracksLots: true },
  });
  return { vitamin, syrup };
}

/** A line of a purchase: so much of an item, at a price in CAD or none. */
export interface PurchaseLine {
  variantId: string;
  quantity: string;
  unitPrice?: string;
  currency?: string;
}

/**
 * A purchase from `supplier`, confirmed, nothing received yet; `lineOf`
 * names its line of an item, and `receive` takes a receipt of it at a
 * place, of a lot where one is named.
 */
export async function confirmedPurchase(
  agent: Agent,
  supplier: string,
  lines: PurchaseLine[],
) {
  const order = body<{
    order: {
      id: string;
      number: string;
      lines: { id: string; variantId: string }[];
    };
  }>(
    await agent
      .post('/v1/orders')
      .send({
        partnerId: supplier,
        direction: 'purchase',
        lines: lines.map((line) => ({
          variantId: line.variantId,
          quantityOrdered: line.quantity,
          ...(line.unitPrice
            ? { unitPrice: line.unitPrice, currency: line.currency ?? 'CAD' }
            : {}),
        })),
      })
      .expect(201),
  ).order;
  await agent
    .patch(`/v1/orders/${order.id}`)
    .send({ status: 'confirmed' })
    .expect(204);

  const lineOf = (variantId: string) =>
    order.lines.find((line) => line.variantId === variantId)!.id;
  const receive = (
    variantId: string,
    at: string,
    quantity: string,
    lot?: string,
  ) =>
    agent
      .post(`/v1/orders/${order.id}/lines/${lineOf(variantId)}/receipts`)
      .send({
        toLocationId: at,
        quantity,
        ...(lot ? { lot: { code: lot } } : {}),
      });
  return { id: order.id, number: order.number, lineOf, receive };
}

/**
 * A purchase confirmed and each line received whole at `at`, of the lot
 * named where one is.
 */
export async function receivedPurchase(
  agent: Agent,
  supplier: string,
  at: string,
  lines: (PurchaseLine & { lot?: string })[],
): Promise<{ id: string; number: string }> {
  const order = await confirmedPurchase(agent, supplier, lines);
  for (const line of lines) {
    await order
      .receive(line.variantId, at, line.quantity, line.lot)
      .expect(201);
  }
  return { id: order.id, number: order.number };
}
