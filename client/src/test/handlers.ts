import { http, HttpResponse } from 'msw';

import { API_REVISION } from '../api/revision.gen';
import type { Location } from '../api/types.gen';
import { BUILD } from '../version/build';

/**
 * The API as the server actually behaves, not as a component wishes it would.
 *
 * The risk with mocking is a mock that agrees with the client's assumptions —
 * which is why e2e exists and why nothing here is mocked there. What these
 * handlers are for is the other half: making a 409 or an empty catalogue cheap
 * to produce, when doing it for real means seeding a shelf and overselling it.
 *
 * Shapes are copied from the server DTOs. When one drifts, e2e is what catches
 * it; these tests would keep passing, which is the known cost of this layer.
 */

const BASE = '/api/v1';

export const VARIANTS = [
  {
    id: 'variant-plain',
    productId: 'product-plain',
    sku: 'PLAIN-1',
    variantName: null,
    productName: 'Plain Widget',
    type: 'good',
    unitOfMeasure: 'each',
    tracksLots: false,
    hasActiveRecipe: false,
  },
  {
    id: 'variant-lotted',
    productId: 'product-lotted',
    sku: 'LOTTED-1',
    variantName: '60ct',
    productName: 'Tracked Supplement',
    type: 'good',
    unitOfMeasure: 'each',
    tracksLots: true,
    hasActiveRecipe: false,
  },
];

export const LOCATIONS: Location[] = [
  {
    id: 'location-a',
    type: 'site',
    name: 'Main Site',
    code: 'MAIN',
    parentId: null,
    isAvailable: true,
    isActive: true,
    holder: null,
    address: null,
  },
];

/**
 * The places that stand for whoever holds goods lent (ADR-099, R1), as
 * the server makes them: a site each, with no code, not available, a
 * partner's named for the partner and our own people's in English. Served
 * beside LOCATIONS by a test that shows no picker offers them.
 */
export const HOLDER_PLACES: Location[] = [
  {
    id: '00000000-0000-4000-8000-0000000000a1',
    type: 'site',
    name: 'Acme Retail',
    code: null,
    parentId: null,
    isAvailable: false,
    isActive: true,
    holder: 'partner',
    address: null,
  },
  {
    id: '00000000-0000-4000-8000-0000000000a2',
    type: 'site',
    name: 'Our own people',
    code: null,
    parentId: null,
    isAvailable: false,
    isActive: true,
    holder: 'own_people',
    address: null,
  },
];

/** Every organization's numbering until it changes it (ADR-073). */
export const NUMBERING = {
  invoice: series('INV-'),
  creditNote: series('CN-'),
  returnAuthorization: series('RMA-'),
  saleOrder: series('SO-'),
  purchaseOrder: series('PO-'),
  // A return to a supplier, SR-000001 (ADR-098).
  supplierReturn: series('SR-'),
  // Goods lent and borrowed, LN-000001 and BW-000001 (ADR-099, R2).
  lentRecord: series('LN-'),
  borrowedRecord: series('BW-'),
  // Goods on consignment, CSG-000001 (ADR-099, amended).
  consignmentRecord: series('CSG-'),
  // A place counted, CNT-000001 (ADR-101).
  countSheet: series('CNT-'),
  // A lot made for us, L-2026-10-17-1 today (ADR-094).
  lot: {
    prefix: 'L-{YYYY}-{MM}-{DD}-',
    digits: 1,
    reset: 'daily' as const,
    next: { never: 1, yearly: 1, monthly: 1, daily: 1 },
    last: null,
  },
  documentsInDateOrder: false,
  today: '2026-10-17',
};

function series(prefix: string) {
  return {
    prefix,
    digits: 6,
    reset: 'never' as const,
    next: { never: 1, yearly: 1, monthly: 1, daily: 1 },
    last: null,
  };
}

export const handlers = [
  // Registration open, as in development and the test suites (ADR-078).
  http.get(`${BASE}/auth/registration`, () =>
    HttpResponse.json({ registration: 'open' }),
  ),
  // The static host's version file, naming the build the tests run as: no
  // deploy has happened (ADR-081).
  http.get('/version.json', () =>
    HttpResponse.json({ ...BUILD, apiRevision: API_REVISION }),
  ),
  // Record pages report an opening (ADR-058); nothing to check in most
  // specs, so it is answered here once.
  http.post(`${BASE}/recent`, () => new HttpResponse(null, { status: 204 })),
  http.get(`${BASE}/recent`, () => HttpResponse.json({ recent: [] })),
  http.get(`${BASE}/products/variants`, () => HttpResponse.json(VARIANTS)),
  // What Lend's item list says is on hand (S33a): none of either.
  http.get(`${BASE}/lent-records/items-on-hand`, () =>
    HttpResponse.json({ items: [] }),
  ),
  // Lent and borrowed's tab counts (#873's 17): none open in any.
  http.get(`${BASE}/lent-records/tab-counts`, () =>
    HttpResponse.json({ lent: 0, consignment: 0, borrowed: 0 }),
  ),
  // The items Add reorder point's picker marks (#538): none.
  http.get(`${BASE}/stock/reorder-points/items`, () =>
    HttpResponse.json({ variantIds: [] }),
  ),
  http.get(`${BASE}/locations`, () => HttpResponse.json(LOCATIONS)),
  // Inventory's grouped read (ADR-093): nothing, and nothing counted.
  http.get(`${BASE}/stock/by-code`, () =>
    HttpResponse.json({ entries: [], nextCursor: null }),
  ),
  http.get(`${BASE}/stock/by-code/counts`, () =>
    HttpResponse.json({
      low: 0,
      out: 0,
      expiring: 0,
      expired: 0,
      needsCost: 0,
      total: 0,
    }),
  ),
  http.get(`${BASE}/stock/by-lot`, () =>
    HttpResponse.json({ entries: [], nextCursor: null }),
  ),
  http.get(`${BASE}/stock/by-lot/counts`, () =>
    HttpResponse.json({
      low: 0,
      expiring: 0,
      expired: 0,
      needsCost: 0,
      total: 0,
    }),
  ),
  // Stock's Category filter reads them (ADR-093).
  http.get(`${BASE}/products/categories`, () =>
    HttpResponse.json({ categories: [], uncategorised: [] }),
  ),
  // RecordedMovementEnvelope: the lot the write named, if any, and whether
  // the stock waits for a cost (ADR-094).
  http.post(`${BASE}/stock/movements`, () =>
    HttpResponse.json(
      {
        movement: {
          id: 'movement-1',
          variantId: 'variant-plain',
          sku: 'PLAIN-1',
          lotId: null,
          fromLocationId: null,
          toLocationId: 'location-a',
          quantity: '1.0000',
          reason: 'receipt',
          reasonDetail: null,
          referenceType: null,
          referenceId: null,
          note: null,
          createdAt: '2026-10-17T12:00:00.000Z',
        },
        needsCost: false,
        lotCode: null,
      },
      { status: 201 },
    ),
  ),
  http.get('/api/v1/stock/lots', () => HttpResponse.json([])),
  http.get(`${BASE}/boms`, () => HttpResponse.json([])),
  // Read by the date hint in the Issue, Credit and Void dialogs (ADR-073).
  http.get(`${BASE}/organization/numbering`, () =>
    HttpResponse.json({ numbering: NUMBERING }),
  ),
  http.post(`${BASE}/boms`, () =>
    HttpResponse.json({ bom: { id: 'bom-1' } }, { status: 201 }),
  ),
];

/**
 * The shape AllExceptionsFilter returns. Tests override a handler with this
 * rather than constructing a bare status, because `api()` reads `message` out
 * of the body and a response without one surfaces as "Request failed (409)" —
 * which would make a test pass while the real message never rendered.
 * `code` for a refusal that carries one (conventions.md, "Error codes").
 */
export function apiError(
  status: number,
  message: string,
  code?: string,
  details?: Record<string, unknown>,
) {
  return HttpResponse.json(
    { statusCode: status, message, requestId: 'test-request', code, details },
    { status },
  );
}
