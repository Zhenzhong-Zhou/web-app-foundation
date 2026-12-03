import { type APIRequestContext, expect } from '@playwright/test';

import {
  created,
  createLocation,
  createPartner,
  createProduct,
  daysFromNow,
} from './api';
import { orderOf, receive } from './stock';

/**
 * The demo sale of 500 (SO-DEMO-2 on ADR-097's boards), set up through
 * the API in an organization of the test's own: Main warehouse › Aisle 1
 * › Shelf 1-A and Shelf 1-B; Focus 60ct's F-2609, 200 on 1-A beside
 * F-2410's 38, expired, and F-2611, 300 on 1-B; 6 boxes on 1-B; a sale of
 * 162 confirmed first, then this one, of 500 and 6. So 338 can ship, 162
 * is held for the first sale and 38 have expired. For the Ship dialog's
 * tests and the pick list's.
 */
export async function demoSale(api: APIRequestContext) {
  const site = await createLocation(api, { name: 'Main warehouse' });
  const aisle = await createLocation(api, {
    name: 'Aisle 1',
    type: 'zone',
    parentId: site.id,
  });
  const [shelfA, shelfB] = [
    await createLocation(api, {
      name: 'Shelf 1-A',
      type: 'shelf',
      parentId: aisle.id,
    }),
    await createLocation(api, {
      name: 'Shelf 1-B',
      type: 'shelf',
      parentId: aisle.id,
    }),
  ];
  const focus = await createProduct(api, {
    name: 'Focus 60ct',
    sku: 'E2E-FOCUS',
    tracksLots: true,
  });
  const box = await createProduct(api, {
    name: 'Shipping box, small',
    sku: 'E2E-BOX-S',
  });

  const f2609 = await receive(api, focus, shelfA, '200', {
    code: 'F-2609',
    expiresAt: daysFromNow(300),
  });
  await receive(api, focus, shelfA, '38', {
    code: 'F-2410',
    expiresAt: daysFromNow(-35),
  });
  await receive(api, focus, shelfB, '300', {
    code: 'F-2611',
    expiresAt: daysFromNow(360),
  });
  await receive(api, box, shelfB, '6');

  await orderOf(
    api,
    await createPartner(api, { name: 'Northside Pharmacy' }),
    'sale',
    focus,
    '162',
  );
  const harbour = await createPartner(api, { name: 'Harbour Health' });
  const { order } = await created<{ order: { id: string } }>(
    await api.post('/v1/orders', {
      data: {
        partnerId: harbour.id,
        direction: 'sale',
        lines: [focus, box].map((item, index) => ({
          variantId: item.variantId,
          quantityOrdered: index === 0 ? '500' : '6',
          unitPrice: '10',
          currency: 'CAD',
        })),
      },
    }),
  );
  const confirmed = await api.patch(`/v1/orders/${order.id}`, {
    data: { status: 'confirmed' },
  });
  expect(confirmed.ok(), await confirmed.text()).toBeTruthy();

  return { orderId: order.id, focus, site, shelfA, shelfB, f2609: f2609! };
}
