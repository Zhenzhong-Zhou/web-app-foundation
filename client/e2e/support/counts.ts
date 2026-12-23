import { type APIRequestContext, expect } from '@playwright/test';

import {
  created,
  createLocation,
  createProduct,
  daysFromNow,
  type SeededLocation,
  type SeededProduct,
} from './api';
import { onDatabase } from './database';
import { receive } from './stock';

/**
 * A count sheet's scene for the browser tests of ADR-101's interaction
 * table, set up through the API in an organization of the test's own; a
 * shelf past the cap in the e2e database, since 501 items through the API
 * would be a thousand requests.
 */

/** A count sheet as the API sends it, the figures a test reads. */
export interface CountSheet {
  id: string;
  number: string;
  status: string;
  lines: {
    id: string;
    sku: string;
    countedQuantity: string | null;
    /** Absent while the sheet is blind to its reader (R3). */
    bookQuantity?: string;
    difference?: string | null;
  }[];
}

/**
 * The scene most rows start from, a warehouse of two shelves with five
 * lines on hand:
 *
 * - Shelf A1: E2E Bottle caps 100, E2E Tablets 20, E2E Boxes 10;
 * - Shelf A2: E2E Labels 40, and E2E Vitamin C's lot VC-0310, 30.
 */
export interface CountScene {
  warehouse: SeededLocation;
  shelfA1: SeededLocation;
  shelfA2: SeededLocation;
  caps: SeededProduct;
  tablets: SeededProduct;
  boxes: SeededProduct;
  labels: SeededProduct;
  vitamin: SeededProduct;
  /** The lot's expiry, a day worked out once. */
  expiresAt: string;
}

export async function countScene(api: APIRequestContext): Promise<CountScene> {
  const warehouse = await createLocation(api, { name: 'E2E Warehouse' });
  const shelf = (name: string) =>
    createLocation(api, { name, type: 'shelf', parentId: warehouse.id });
  const [shelfA1, shelfA2, caps, tablets, boxes, labels, vitamin] =
    await Promise.all([
      shelf('E2E Shelf A1'),
      shelf('E2E Shelf A2'),
      createProduct(api, { name: 'E2E Bottle caps', sku: 'E2E-CAPS' }),
      createProduct(api, { name: 'E2E Tablets', sku: 'E2E-TABS' }),
      createProduct(api, { name: 'E2E Boxes', sku: 'E2E-BOXES' }),
      createProduct(api, { name: 'E2E Labels', sku: 'E2E-LABELS' }),
      createProduct(api, {
        name: 'E2E Vitamin C',
        sku: 'E2E-VITC',
        tracksLots: true,
      }),
    ]);
  const expiresAt = daysFromNow(200);
  await Promise.all([
    receive(api, caps, shelfA1, '100'),
    receive(api, tablets, shelfA1, '20'),
    receive(api, boxes, shelfA1, '10'),
    receive(api, labels, shelfA2, '40'),
    receive(api, vitamin, shelfA2, '30', { code: 'VC-0310', expiresAt }),
  ]);
  return {
    warehouse,
    shelfA1,
    shelfA2,
    caps,
    tablets,
    boxes,
    labels,
    vitamin,
    expiresAt,
  };
}

/** A sheet started for a place, Counting. */
export async function startSheet(
  api: APIRequestContext,
  place: SeededLocation,
): Promise<CountSheet> {
  const { countSheet } = await created<{ countSheet: CountSheet }>(
    await api.post('/v1/count-sheets', { data: { locationId: place.id } }),
  );
  return countSheet;
}

/** The sheet as this reader's own session reads it. */
export async function readSheet(
  api: APIRequestContext,
  id: string,
): Promise<CountSheet> {
  const response = await api.get(`/v1/count-sheets/${id}`);
  expect(response.ok(), await response.text()).toBeTruthy();
  return ((await response.json()) as { countSheet: CountSheet }).countSheet;
}

/** Counts typed on a sheet, by the items' codes; the rest not counted. */
export async function countLines(
  api: APIRequestContext,
  sheet: CountSheet,
  counts: Record<string, string>,
): Promise<void> {
  for (const [sku, countedQuantity] of Object.entries(counts)) {
    const line = sheet.lines.find((each) => each.sku === sku);
    if (!line) throw new Error(`No line for ${sku} on ${sheet.number}`);
    const response = await api.put(
      `/v1/count-sheets/${sheet.id}/lines/${line.id}/count`,
      { data: { countedQuantity } },
    );
    expect(response.ok(), await response.text()).toBeTruthy();
  }
}

/** The scene's own count: caps 2 short, tablets 3 over, the lot left out. */
export const COUNTED = {
  'E2E-CAPS': '98',
  'E2E-TABS': '23',
  'E2E-BOXES': '10',
  'E2E-LABELS': '40',
};

/** A sheet of the whole warehouse, counted as COUNTED and To review. */
export async function sheetToReview(
  api: APIRequestContext,
  scene: CountScene,
): Promise<CountSheet> {
  const sheet = await startSheet(api, scene.warehouse);
  await countLines(api, sheet, COUNTED);
  const finished = await api.post(
    `/v1/count-sheets/${sheet.id}/finish-counting`,
  );
  expect(finished.ok(), await finished.text()).toBeTruthy();
  return sheet;
}

/** That sheet submitted: two corrections written. */
export async function sheetSubmitted(
  api: APIRequestContext,
  scene: CountScene,
): Promise<CountSheet> {
  const sheet = await sheetToReview(api, scene);
  const submitted = await api.post(`/v1/count-sheets/${sheet.id}/submit`);
  expect(submitted.ok(), await submitted.text()).toBeTruthy();
  return sheet;
}

/** What is on hand of each code, as Stock reads it. */
export async function onHand(
  api: APIRequestContext,
): Promise<Record<string, string>> {
  const { entries } = await created<{
    entries: { sku: string; onHand: string }[];
  }>(await api.get('/v1/stock/by-code?limit=100'));
  return Object.fromEntries(entries.map((row) => [row.sku, row.onHand]));
}

/** One each of this many codes at a place, written in the e2e database. */
export async function manyLinesInDatabase(
  place: SeededLocation,
  count: number,
): Promise<void> {
  // The config stops the run when DATABASE_URL_E2E is missing.
  await onDatabase(process.env.DATABASE_URL_E2E as string, async (db) => {
    const { rows } = await db.query(
      `with place as (
         select id, organization_id from locations where id = $1
       ), product as (
         insert into products (organization_id, name, type)
         select organization_id, 'E2E Many', 'good' from place
         returning id, organization_id
       ), variants as (
         insert into product_variants (organization_id, product_id, sku)
         select organization_id, id, 'E2E-MANY-' || n
         from product, generate_series(1, $2::int) n
         returning id, organization_id
       )
       insert into stock_levels
         (organization_id, variant_id, location_id, quantity)
       select variants.organization_id, variants.id, place.id, 1
       from variants, place
       returning id`,
      [place.id, count],
    );
    expect(rows).toHaveLength(count);
  });
}
