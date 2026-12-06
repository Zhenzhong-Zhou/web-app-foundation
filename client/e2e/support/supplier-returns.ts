import { type APIRequestContext, expect } from '@playwright/test';

import {
  created,
  createLocation,
  createPartner,
  createProduct,
  daysFromNow,
} from './api';

/**
 * A supplier return shipped back (ADR-098), for the screens that read one
 * elsewhere, Movements, a lot's trace, the top bar's search, Recently
 * opened and a lot's cost: Pacific Extracts' purchase of E2E Vitamin C,
 * tracked by lot, 60 received as VC-0402 at 4.20 a bottle, and 12 of it
 * raised to go back as SR-000001, their number PX-RMA-8821, then shipped
 * back. Through the API, in an organization of the test's own (freshOrg),
 * since its number is asserted.
 */
export async function shippedBack(api: APIRequestContext) {
  const ok = await api.patch('/v1/organization', {
    data: { baseCurrency: 'CAD' },
  });
  expect(ok.ok(), await ok.text()).toBeTruthy();
  const partner = await createPartner(api, { name: 'Pacific Extracts' });
  const vitamin = await createProduct(api, {
    name: 'E2E Vitamin C',
    sku: 'E2E-VITC',
    tracksLots: true,
  });
  const shelf = await createLocation(api, { name: 'Main' });

  const { order } = await created<{
    order: { id: string; number: string; lines: { id: string }[] };
  }>(
    await api.post('/v1/orders', {
      data: {
        partnerId: partner.id,
        direction: 'purchase',
        lines: [
          {
            variantId: vitamin.variantId,
            quantityOrdered: '100',
            unitPrice: '4.20',
            currency: 'CAD',
          },
        ],
      },
    }),
  );
  const confirmed = await api.patch(`/v1/orders/${order.id}`, {
    data: { status: 'confirmed' },
  });
  expect(confirmed.ok(), await confirmed.text()).toBeTruthy();
  await created(
    await api.post(
      `/v1/orders/${order.id}/lines/${order.lines[0]!.id}/receipts`,
      {
        data: {
          toLocationId: shelf.id,
          quantity: '60',
          lot: { code: 'VC-0402', expiresAt: daysFromNow(300) },
        },
      },
    ),
  );
  const [lot] = (await (
    await api.get(`/v1/stock/lots?variantId=${vitamin.variantId}`)
  ).json()) as { id: string }[];

  const { supplierReturn } = await created<{
    supplierReturn: { id: string; number: string };
  }>(
    await api.post('/v1/supplier-returns', {
      data: {
        orderId: order.id,
        supplierReturnNumber: 'PX-RMA-8821',
        lines: [
          {
            variantId: vitamin.variantId,
            lots: [{ lotId: lot!.id, quantity: '12' }],
            reason: 'damaged',
            answerWanted: 'credit',
          },
        ],
      },
    }),
  );
  await created(
    await api.post(`/v1/supplier-returns/${supplierReturn.id}/ship-back`, {
      data: { carrier: 'Purolator' },
    }),
  );

  return {
    supplierReturn,
    partner,
    vitamin,
    shelf,
    order,
    lotId: lot!.id,
  };
}

/** The return's ship back undone, each lot back on the shelf it left. */
export async function undoShipBack(
  api: APIRequestContext,
  supplierReturnId: string,
) {
  const undone = await api.post(
    `/v1/supplier-returns/${supplierReturnId}/undo-ship-back`,
    { data: { reason: 'Recorded on the wrong return' } },
  );
  expect(undone.ok(), await undone.text()).toBeTruthy();
}
