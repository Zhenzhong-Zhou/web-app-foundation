import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { users } from '../src/database/schema';
import { itemName } from '../src/modules/stock/item-name';
import {
  body,
  createE2eApp,
  createLocation,
  createPartner,
  createVariant,
  registerOrganization,
} from './utils/fixtures';
import { resetDatabase } from './utils/reset-db';

type Agent = Awaited<ReturnType<typeof registerOrganization>>['agent'];
type Language = 'zh-Hans' | 'en';

/** What the reads are asked about, made once. */
interface World {
  agent: Agent;
  productId: string;
  variantId: string;
  /** Another item, untranslated, for an order to start from. */
  scoopId: string;
  orderId: string;
  lineId: string;
  /** The sale's customer, whose goods are borrowed too (ADR-099, R7). */
  partnerId: string;
  /** A purchase of the item, part received. */
  purchaseId: string;
  shelf: string;
  lotId: string;
  priceListId: string;
  /** A recipe of the scoop that uses the item. */
  bomId: string;
  /** A sheet being counted, at a place of its own (ADR-101): the item. */
  countSheetId: string;
  countLineId: string;
  /** A place with the scoop alone, for a line of the item to be added. */
  scoopShelf: string;
}

/** Each read's item, as an item (product and variant) or a product alone. */
const NAMES = {
  item: { 'zh-Hans': '专注胶囊 (60粒)', en: 'Focus (60ct)' },
  product: { 'zh-Hans': '专注胶囊', en: 'Focus' },
} as const;

interface NamedRead {
  /** As the OpenAPI document names it: method and path. */
  operation: string;
  of: keyof typeof NAMES;
  ask: (world: World, language: Language) => Promise<string>;
}

async function read<T>(
  world: World,
  language: Language,
  path: string,
): Promise<T> {
  return body<T>(
    await world.agent.get(path).set('Accept-Language', language).expect(200),
  );
}

interface Line {
  description: string;
}
interface Named {
  id: string;
  productName: string;
  variantName: string | null;
}
interface Items {
  items: Line[];
}

/** The item lent to our own people for a show (ADR-099, R2). */
function lentRecordOf(world: World) {
  return {
    whoAndWhere: 'Maria, sales car',
    purpose: 'show',
    expectedBack: '2099-12-31',
    lines: [{ variantId: world.variantId, quantity: '1' }],
  };
}

/** One of the customer's units of the item, borrowed (ADR-099, R7). */
function borrowedRecordOf(world: World) {
  return {
    partnerId: world.partnerId,
    purpose: 'to_show',
    giveBackBy: '2099-12-31',
    lines: [
      { variantId: world.variantId, quantity: '1', locationId: world.shelf },
    ],
  };
}

/** One of the item's lot back to the purchase's supplier (ADR-098). */
function supplierReturnOf(world: World) {
  return {
    orderId: world.purchaseId,
    lines: [
      {
        variantId: world.variantId,
        reason: 'damaged',
        answerWanted: 'credit',
        lots: [{ lotId: world.lotId, quantity: '1' }],
      },
    ],
  };
}

/** One of the sale's units authorized to come back for a credit. */
function authorizationOf(world: World) {
  return {
    orderId: world.orderId,
    reason: 'Cracked in transit',
    lines: [{ lineId: world.lineId, quantity: '1', resolution: 'credit' }],
  };
}

interface CountSheet {
  id: string;
  lines: (Line & { id: string })[];
}

/** A count sheet started for a place, in English unless its words are asked. */
async function startSheet(
  agent: Agent,
  locationId: string,
  language: Language = 'en',
): Promise<CountSheet> {
  return body<{ countSheet: CountSheet }>(
    await agent
      .post('/v1/count-sheets')
      .set('Accept-Language', language)
      .send({ locationId })
      .expect(201),
  ).countSheet;
}

/** An action on a sheet that answers it whole, and its one line's item. */
async function sheetAfter(
  world: World,
  action: 'finish-counting' | 'count-again' | 'submit',
  language: Language = 'en',
  id = world.countSheetId,
): Promise<string> {
  return body<{ countSheet: CountSheet }>(
    await world.agent
      .post(`/v1/count-sheets/${id}/${action}`)
      .set('Accept-Language', language)
      .send(action === 'count-again' ? { lineIds: [world.countLineId] } : {})
      .expect(200),
  ).countSheet.lines[0].description;
}

/** The world's line counted, one short of its book of 5. */
async function countLine(
  world: World,
  language: Language = 'en',
): Promise<string> {
  return body<{ line: Line }>(
    await world.agent
      .put(
        `/v1/count-sheets/${world.countSheetId}/lines/${world.countLineId}/count`,
      )
      .set('Accept-Language', language)
      .send({ countedQuantity: '4' })
      .expect(200),
  ).line.description;
}

/** A return shipped back, undone and cancelled: nothing of it stays. */
async function undoAndCancel(world: World, id: string) {
  await world.agent
    .post(`/v1/supplier-returns/${id}/undo-ship-back`)
    .send({ reason: 'Asked for its words' })
    .expect(200);
  await world.agent.post(`/v1/supplier-returns/${id}/cancel`).expect(204);
}

/**
 * Every read that names an item for a person (ADR-056): asked in Chinese,
 * the Chinese name; in English, the base. The writes among them return
 * what their read returns, through the same function, so the ones that can
 * show a translated name are asked too.
 */
const NAMED_READS: NamedRead[] = [
  {
    operation: 'GET /v1/products',
    of: 'product',
    ask: async (world, language) =>
      (
        await read<{ entries: { id: string; displayName: string }[] }>(
          world,
          language,
          '/v1/products',
        )
      ).entries.find((product) => product.id === world.productId)!.displayName,
  },
  {
    operation: 'GET /v1/products/{id}',
    of: 'item',
    ask: async (world, language) => {
      const product = await read<{
        displayName: string;
        variants: { displayName: string | null }[];
      }>(world, language, `/v1/products/${world.productId}`);
      return itemName(product.displayName, product.variants[0].displayName);
    },
  },
  {
    operation: 'GET /v1/products/variants',
    of: 'item',
    ask: async (world, language) => {
      const option = (
        await read<Named[]>(world, language, '/v1/products/variants')
      ).find((each) => each.id === world.variantId)!;
      return itemName(option.productName, option.variantName);
    },
  },
  {
    // Stock value's Waiting for a cost (#296): the receipt has no cost.
    operation: 'GET /v1/costs/needs-cost',
    of: 'item',
    ask: async (world, language) => {
      const entry = (
        await read<{ entries: (Omit<Named, 'id'> & { variantId: string })[] }>(
          world,
          language,
          '/v1/costs/needs-cost',
        )
      ).entries.find((each) => each.variantId === world.variantId)!;
      return itemName(entry.productName, entry.variantName);
    },
  },
  {
    // Stock value's pools (#296): the item's, on hand.
    operation: 'GET /v1/costs/valuation',
    of: 'item',
    ask: async (world, language) => {
      const pool = (
        await read<{ entries: (Omit<Named, 'id'> & { variantId: string })[] }>(
          world,
          language,
          '/v1/costs/valuation',
        )
      ).entries.find((each) => each.variantId === world.variantId)!;
      return itemName(pool.productName, pool.variantName);
    },
  },
  {
    operation: 'GET /v1/stock/by-code',
    of: 'item',
    ask: async (world, language) => {
      const row = (
        await read<{ entries: (Omit<Named, 'id'> & { variantId: string })[] }>(
          world,
          language,
          '/v1/stock/by-code',
        )
      ).entries.find((entry) => entry.variantId === world.variantId)!;
      return itemName(row.productName, row.variantName);
    },
  },
  {
    operation: 'GET /v1/stock/by-code/{variantId}/places',
    of: 'item',
    ask: async (world, language) => {
      const { places } = await read<{ places: { lots: Named[] }[] }>(
        world,
        language,
        `/v1/stock/by-code/${world.variantId}/places`,
      );
      const [pile] = places[0].lots;
      return itemName(pile.productName, pile.variantName);
    },
  },
  {
    operation: 'GET /v1/products/{id}/stock',
    of: 'item',
    ask: async (world, language) => {
      const { codes } = await read<{
        codes: { places: { lots: Named[] }[] }[];
      }>(world, language, `/v1/products/${world.productId}/stock`);
      const [pile] = codes[0].places[0].lots;
      return itemName(pile.productName, pile.variantName);
    },
  },
  {
    operation: 'GET /v1/stock/by-lot',
    of: 'item',
    ask: async (world, language) => {
      const row = (
        await read<{ entries: (Named & { variantId: string })[] }>(
          world,
          language,
          '/v1/stock/by-lot',
        )
      ).entries.find((entry) => entry.variantId === world.variantId)!;
      return itemName(row.productName, row.variantName);
    },
  },
  {
    operation: 'GET /v1/stock/movements',
    of: 'item',
    ask: async (world, language) => {
      const page = await read<{
        entries: (Omit<Named, 'id'> & { sku: string })[];
      }>(world, language, '/v1/stock/movements');
      const row = page.entries.find((entry) => entry.sku === 'FOCUS-60CT')!;
      return itemName(row.productName, row.variantName);
    },
  },
  {
    // One code by its id, as Movements names a code no row names (133b).
    operation: 'GET /v1/stock/variants/{id}',
    of: 'item',
    ask: async (world, language) => {
      const code = await read<Omit<Named, 'id'>>(
        world,
        language,
        `/v1/stock/variants/${world.variantId}`,
      );
      return itemName(code.productName, code.variantName);
    },
  },
  {
    operation: 'GET /v1/stock/reorder-points',
    of: 'item',
    ask: async (world, language) => {
      const page = await read<{ entries: (Named & { variantId: string })[] }>(
        world,
        language,
        '/v1/stock/reorder-points',
      );
      const row = page.entries.find(
        (entry) => entry.variantId === world.variantId,
      )!;
      return itemName(row.productName, row.variantName);
    },
  },
  {
    // Production's list names each run's item (#783): a run of the item.
    operation: 'GET /v1/production-orders',
    of: 'item',
    ask: async (world, language) => {
      const entry = (
        await read<{ entries: (Named & { outputVariantId: string })[] }>(
          world,
          language,
          '/v1/production-orders',
        )
      ).entries.find((each) => each.outputVariantId === world.variantId)!;
      return itemName(entry.productName, entry.variantName);
    },
  },
  {
    operation: 'GET /v1/production-orders/preview',
    of: 'item',
    ask: async (world, language) => {
      const { lines } = await read<{ lines: Named[] }>(
        world,
        language,
        `/v1/production-orders/preview?bomId=${world.bomId}&quantityPlanned=1`,
      );
      return itemName(lines[0].productName, lines[0].variantName);
    },
  },
  {
    operation: 'GET /v1/stock/lots/{id}/trace',
    of: 'item',
    ask: async (world, language) =>
      (
        await read<{ lot: Line }>(
          world,
          language,
          `/v1/stock/lots/${world.lotId}/trace`,
        )
      ).lot.description,
  },
  {
    operation: 'GET /v1/orders/{id}',
    of: 'item',
    ask: async (world, language) =>
      (
        await read<{ lines: Line[] }>(
          world,
          language,
          `/v1/orders/${world.orderId}`,
        )
      ).lines[0].description,
  },
  {
    operation: 'GET /v1/orders/{id}/shipments',
    of: 'item',
    ask: async (world, language) =>
      (
        await read<Items[]>(
          world,
          language,
          `/v1/orders/${world.orderId}/shipments`,
        )
      )[0].items[0].description,
  },
  {
    operation: 'GET /v1/orders/{id}/returns',
    of: 'item',
    ask: async (world, language) =>
      (
        await read<Items[]>(
          world,
          language,
          `/v1/orders/${world.orderId}/returns`,
        )
      )[0].items[0].description,
  },
  {
    // An order's Receipts tab, by Movements' own read (102a).
    operation: 'GET /v1/orders/{id}/receipts',
    of: 'item',
    ask: async (world, language) => {
      const [receipt] = (
        await read<{ entries: Omit<Named, 'id'>[] }>(
          world,
          language,
          `/v1/orders/${world.purchaseId}/receipts`,
        )
      ).entries;
      return itemName(receipt.productName, receipt.variantName);
    },
  },
  {
    // What may still go back from a purchase (ADR-098, R2).
    operation: 'GET /v1/supplier-returns/returnable/{orderId}',
    of: 'item',
    ask: async (world, language) =>
      (
        await read<{ purchase: { lines: Line[] } }>(
          world,
          language,
          `/v1/supplier-returns/returnable/${world.purchaseId}`,
        )
      ).purchase.lines[0].description,
  },
  {
    operation: 'POST /v1/supplier-returns',
    of: 'item',
    ask: async (world, language) =>
      body<{ supplierReturn: { lines: Line[] } }>(
        await world.agent
          .post('/v1/supplier-returns')
          .set('Accept-Language', language)
          .send(supplierReturnOf(world))
          .expect(201),
      ).supplierReturn.lines[0].description,
  },
  {
    operation: 'GET /v1/supplier-returns/{id}',
    of: 'item',
    ask: async (world, language) => {
      const raised = body<{ supplierReturn: { id: string } }>(
        await world.agent
          .post('/v1/supplier-returns')
          .send(supplierReturnOf(world))
          .expect(201),
      ).supplierReturn;
      return (
        await read<{ supplierReturn: { lines: Line[] } }>(
          world,
          language,
          `/v1/supplier-returns/${raised.id}`,
        )
      ).supplierReturn.lines[0].description;
    },
  },
  {
    // A lent record's lines (ADR-099, R2), raised and read.
    operation: 'POST /v1/lent-records',
    of: 'item',
    ask: async (world, language) =>
      body<{ lentRecord: { lines: Line[] } }>(
        await world.agent
          .post('/v1/lent-records')
          .set('Accept-Language', language)
          .send(lentRecordOf(world))
          .expect(201),
      ).lentRecord.lines[0].description,
  },
  {
    operation: 'GET /v1/lent-records/{id}',
    of: 'item',
    ask: async (world, language) => {
      const raised = body<{ lentRecord: { id: string } }>(
        await world.agent
          .post('/v1/lent-records')
          .send(lentRecordOf(world))
          .expect(201),
      ).lentRecord;
      return (
        await read<{ lentRecord: { lines: Line[] } }>(
          world,
          language,
          `/v1/lent-records/${raised.id}`,
        )
      ).lentRecord.lines[0].description;
    },
  },
  {
    // Raised and handed over in one save (ADR-099, Q4b), the lot chosen by
    // hand by its line's item, as it expires before the day back.
    operation: 'POST /v1/lent-records/hand-over-now',
    of: 'item',
    ask: async (world, language) => {
      const lent = body<{ lentRecord: { id: string; lines: Line[] } }>(
        await world.agent
          .post('/v1/lent-records/hand-over-now')
          .set('Accept-Language', language)
          .send({
            ...lentRecordOf(world),
            fromLocationId: world.shelf,
            byHand: [
              {
                lineId: world.variantId,
                lotId: world.lotId,
                locationId: world.shelf,
                quantity: '1',
              },
            ],
          })
          .expect(201),
      ).lentRecord;
      // Its stock back on the shelf, for the reads after.
      await world.agent
        .post(`/v1/lent-records/${lent.id}/undo-hand-over`)
        .send({ reason: 'Recorded by mistake' })
        .expect(204);
      await world.agent.post(`/v1/lent-records/${lent.id}/cancel`).expect(204);
      return lent.lines[0].description;
    },
  },
  {
    // A borrowed record's lines (ADR-099, R7), recorded and read.
    operation: 'POST /v1/borrowed-records',
    of: 'item',
    ask: async (world, language) =>
      body<{ borrowedRecord: { lines: Line[] } }>(
        await world.agent
          .post('/v1/borrowed-records')
          .set('Accept-Language', language)
          .send(borrowedRecordOf(world))
          .expect(201),
      ).borrowedRecord.lines[0].description,
  },
  {
    operation: 'GET /v1/borrowed-records/{id}',
    of: 'item',
    ask: async (world, language) => {
      const recorded = body<{ borrowedRecord: { id: string } }>(
        await world.agent
          .post('/v1/borrowed-records')
          .send(borrowedRecordOf(world))
          .expect(201),
      ).borrowedRecord;
      return (
        await read<{ borrowedRecord: { lines: Line[] } }>(
          world,
          language,
          `/v1/borrowed-records/${recorded.id}`,
        )
      ).borrowedRecord.lines[0].description;
    },
  },
  {
    // Returns, To suppliers: each return's goods by its first item (R8).
    operation: 'GET /v1/supplier-returns',
    of: 'item',
    ask: async (world, language) => {
      const raised = body<{ supplierReturn: { id: string } }>(
        await world.agent
          .post('/v1/supplier-returns')
          .send(supplierReturnOf(world))
          .expect(201),
      ).supplierReturn;
      const { entries } = await read<{
        entries: { id: string; goods: { description: string } }[];
      }>(world, language, `/v1/supplier-returns?orderId=${world.purchaseId}`);
      await world.agent
        .post(`/v1/supplier-returns/${raised.id}/cancel`)
        .expect(204);
      return entries.find((entry) => entry.id === raised.id)!.goods.description;
    },
  },
  {
    // Ship back and its undo return the return as its read does (R3, R4).
    operation: 'POST /v1/supplier-returns/{id}/ship-back',
    of: 'item',
    ask: async (world, language) => {
      const raised = body<{ supplierReturn: { id: string } }>(
        await world.agent
          .post('/v1/supplier-returns')
          .send(supplierReturnOf(world))
          .expect(201),
      ).supplierReturn;
      const named = body<{ supplierReturn: { lines: Line[] } }>(
        await world.agent
          .post(`/v1/supplier-returns/${raised.id}/ship-back`)
          .set('Accept-Language', language)
          .send({})
          .expect(200),
      ).supplierReturn.lines[0].description;
      // Its stock and what it held given back, for the reads after.
      await undoAndCancel(world, raised.id);
      return named;
    },
  },
  {
    operation: 'POST /v1/supplier-returns/{id}/undo-ship-back',
    of: 'item',
    ask: async (world, language) => {
      const raised = body<{ supplierReturn: { id: string } }>(
        await world.agent
          .post('/v1/supplier-returns')
          .send(supplierReturnOf(world))
          .expect(201),
      ).supplierReturn;
      await world.agent
        .post(`/v1/supplier-returns/${raised.id}/ship-back`)
        .send({})
        .expect(200);
      const named = body<{ supplierReturn: { lines: Line[] } }>(
        await world.agent
          .post(`/v1/supplier-returns/${raised.id}/undo-ship-back`)
          .set('Accept-Language', language)
          .send({ reason: 'Recorded a day early' })
          .expect(200),
      ).supplierReturn.lines[0].description;
      await world.agent
        .post(`/v1/supplier-returns/${raised.id}/cancel`)
        .expect(204);
      return named;
    },
  },
  {
    // An authorization's lines (#296), cancelled after, so nothing of it
    // stays for the reads that follow.
    operation: 'GET /v1/return-authorizations/{id}',
    of: 'item',
    ask: async (world, language) => {
      const raised = body<{ returnAuthorization: { id: string } }>(
        await world.agent
          .post('/v1/return-authorizations')
          .send(authorizationOf(world))
          .expect(201),
      ).returnAuthorization;
      const named = (
        await read<{ returnAuthorization: { lines: Line[] } }>(
          world,
          language,
          `/v1/return-authorizations/${raised.id}`,
        )
      ).returnAuthorization.lines[0].description;
      await world.agent
        .post(`/v1/return-authorizations/${raised.id}/cancel`)
        .expect(204);
      return named;
    },
  },
  {
    // Raising returns the authorization as its read does.
    operation: 'POST /v1/return-authorizations',
    of: 'item',
    ask: async (world, language) => {
      const raised = body<{
        returnAuthorization: { id: string; lines: Line[] };
      }>(
        await world.agent
          .post('/v1/return-authorizations')
          .set('Accept-Language', language)
          .send(authorizationOf(world))
          .expect(201),
      ).returnAuthorization;
      await world.agent
        .post(`/v1/return-authorizations/${raised.id}/cancel`)
        .expect(204);
      return raised.lines[0].description;
    },
  },
  {
    operation: 'GET /v1/price-lists/{id}',
    of: 'item',
    ask: async (world, language) =>
      (
        await read<{ priceList: Items }>(
          world,
          language,
          `/v1/price-lists/${world.priceListId}`,
        )
      ).priceList.items[0].description,
  },
  {
    operation: 'GET /v1/recent',
    of: 'product',
    ask: async (world, language) =>
      (
        await read<{ recent: { title: string }[] }>(
          world,
          language,
          '/v1/recent',
        )
      ).recent[0].title,
  },
  {
    operation: 'GET /v1/home',
    of: 'product',
    ask: async (world, language) => {
      const home = await read<{
        welcome: { items: { key: string; what: { words: string } | null }[] };
      }>(world, language, '/v1/home');
      return home.welcome.items.find((item) => item.key === 'lookUp')!.what!
        .words;
    },
  },
  {
    operation: 'GET /v1/lookup',
    of: 'item',
    ask: async (world, language) => {
      const found = await read<{
        groups: { kind: string; results: { title: string }[] }[];
      }>(world, language, '/v1/lookup?q=FOCUS');
      return found.groups.find((group) => group.kind === 'item')!.results[0]
        .title;
    },
  },
  {
    operation: 'POST /v1/orders',
    of: 'item',
    ask: async (world, language) =>
      body<{ order: { lines: Line[] } }>(
        await world.agent
          .post('/v1/orders')
          .set('Accept-Language', language)
          .send({
            partnerId: await createPartner(world.agent, {
              name: `Another ${language}`,
            }),
            direction: 'sale',
            lines: [{ variantId: world.variantId, quantityOrdered: '1' }],
          })
          .expect(201),
      ).order.lines[0].description,
  },
  {
    operation: 'POST /v1/orders/{id}/duplicate',
    of: 'item',
    ask: async (world, language) => {
      // A draft: an order shipped against is not copied (ADR-031).
      const draft = body<{ order: { id: string } }>(
        await world.agent
          .post('/v1/orders')
          .send({
            partnerId: await createPartner(world.agent, {
              name: `Draft ${language}`,
            }),
            direction: 'sale',
            lines: [{ variantId: world.variantId, quantityOrdered: '1' }],
          })
          .expect(201),
      ).order;
      return body<{ order: { lines: Line[] } }>(
        await world.agent
          .post(`/v1/orders/${draft.id}/duplicate`)
          .set('Accept-Language', language)
          .send({})
          .expect(201),
      ).order.lines[0].description;
    },
  },
  {
    operation: 'POST /v1/orders/{id}/lines',
    of: 'item',
    ask: async (world, language) => {
      const order = body<{ order: { id: string } }>(
        await world.agent
          .post('/v1/orders')
          .send({
            partnerId: await createPartner(world.agent, {
              name: `Scoops ${language}`,
            }),
            direction: 'sale',
            lines: [{ variantId: world.scoopId, quantityOrdered: '1' }],
          })
          .expect(201),
      ).order;
      return body<{ line: Line }>(
        await world.agent
          .post(`/v1/orders/${order.id}/lines`)
          .set('Accept-Language', language)
          .send({ variantId: world.variantId, quantityOrdered: '1' })
          .expect(201),
      ).line.description;
    },
  },
  {
    operation: 'POST /v1/orders/{id}/returns',
    of: 'item',
    ask: async (world, language) =>
      body<{ orderReturn: Items }>(
        await world.agent
          .post(`/v1/orders/${world.orderId}/returns`)
          .set('Accept-Language', language)
          .send({
            toLocationId: world.shelf,
            lines: [
              {
                lineId: world.lineId,
                lots: [{ lotId: world.lotId, quantity: '1' }],
              },
            ],
          })
          .expect(201),
      ).orderReturn.items[0].description,
  },
  {
    operation: 'PUT /v1/price-lists/{id}/items/{variantId}',
    of: 'item',
    ask: async (world, language) =>
      body<{ item: Line }>(
        await world.agent
          .put(`/v1/price-lists/${world.priceListId}/items/${world.variantId}`)
          .set('Accept-Language', language)
          .send({ unitPrice: '13' })
          .expect(200),
      ).item.description,
  },
  {
    // A count sheet's lines (ADR-101, R2), counted, reviewed or kept.
    operation: 'GET /v1/count-sheets/{id}',
    of: 'item',
    ask: async (world, language) =>
      (
        await read<{ countSheet: CountSheet }>(
          world,
          language,
          `/v1/count-sheets/${world.countSheetId}`,
        )
      ).countSheet.lines[0].description,
  },
  {
    // Cancelled after: a place has one open sheet (R2).
    operation: 'POST /v1/count-sheets',
    of: 'item',
    ask: async (world, language) => {
      const { id, lines } = await startSheet(
        world.agent,
        world.shelf,
        language,
      );
      await world.agent.post(`/v1/count-sheets/${id}/cancel`).expect(204);
      return lines[0].description;
    },
  },
  {
    operation: 'PUT /v1/count-sheets/{id}/lines/{lineId}/count',
    of: 'item',
    ask: (world, language) => countLine(world, language),
  },
  {
    // The item found where the sheet does not list it (R17).
    operation: 'POST /v1/count-sheets/{id}/lines',
    of: 'item',
    ask: async (world, language) => {
      const { id } = await startSheet(world.agent, world.scoopShelf);
      const { line } = body<{ line: Line }>(
        await world.agent
          .post(`/v1/count-sheets/${id}/lines`)
          .set('Accept-Language', language)
          .send({
            locationId: world.scoopShelf,
            variantId: world.variantId,
            lotId: world.lotId,
          })
          .expect(201),
      );
      await world.agent.post(`/v1/count-sheets/${id}/cancel`).expect(204);
      return line.description;
    },
  },
  {
    // Sent back after, so the world's sheet is Counting again.
    operation: 'POST /v1/count-sheets/{id}/finish-counting',
    of: 'item',
    ask: async (world, language) => {
      const named = await sheetAfter(world, 'finish-counting', language);
      await sheetAfter(world, 'count-again');
      return named;
    },
  },
  {
    operation: 'POST /v1/count-sheets/{id}/count-again',
    of: 'item',
    ask: async (world, language) => {
      await sheetAfter(world, 'finish-counting');
      return sheetAfter(world, 'count-again', language);
    },
  },
  {
    // Why the line is short, at review (R16).
    operation: 'PUT /v1/count-sheets/{id}/lines/{lineId}/why',
    of: 'item',
    ask: async (world, language) => {
      await countLine(world);
      await sheetAfter(world, 'finish-counting');
      const { line } = body<{ line: Line }>(
        await world.agent
          .put(
            `/v1/count-sheets/${world.countSheetId}/lines/${world.countLineId}/why`,
          )
          .set('Accept-Language', language)
          .send({ why: 'damaged', note: null })
          .expect(200),
      );
      await sheetAfter(world, 'count-again');
      return line.description;
    },
  },
  {
    // A sheet of its own, no line counted, so Submit corrects nothing.
    operation: 'POST /v1/count-sheets/{id}/submit',
    of: 'item',
    ask: async (world, language) => {
      const { id } = await startSheet(world.agent, world.shelf);
      await sheetAfter(world, 'finish-counting', 'en', id);
      return sheetAfter(world, 'submit', language, id);
    },
  },
];

/**
 * Writes that return their read's detail, through the same function, but
 * whose answer has nothing translated to show: a new product or variant
 * has no other names yet, and a new price list no items.
 */
const AS_THEIR_READ = [
  'POST /v1/products',
  'POST /v1/products/{id}/variants',
  'POST /v1/price-lists',
];

/**
 * What keeps the base name, by ADR-056's "Unchanged": documents, in their
 * own languages (ADR-054, ADR-071). The packing slip's names are #161's.
 */
const KEEP_THE_BASE: Record<string, string> = {
  'GET /v1/orders/{id}/shipments/{shipmentId}': 'the packing slip',
  'PATCH /v1/orders/{id}/shipments/{shipmentId}': 'the packing slip',
  'POST /v1/orders/{id}/shipments': 'the packing slip',
  'GET /v1/invoices/{id}': 'an invoice',
  'POST /v1/invoices': 'an invoice',
  'POST /v1/invoices/{id}/issue': 'an invoice',
  'POST /v1/invoices/{id}/void': 'an invoice',
  'POST /v1/invoices/{id}/credit-notes/preview': 'a credit note',
  'POST /v1/invoices/{id}/credit-notes': 'a credit note',
  'GET /v1/credit-notes/{id}': 'a credit note',
  'GET /v1/organization/product-name-language':
    'the names to choose between, the own and the kept',
};

interface Schema {
  properties?: Record<string, unknown>;
}
interface Operation {
  parameters?: { name: string; in: string }[];
  responses?: Record<string, { content?: Record<string, unknown> }>;
}

/** Every `$ref` inside a part of the document, by schema name. */
function refsIn(part: unknown): string[] {
  if (Array.isArray(part)) return part.flatMap(refsIn);
  if (typeof part !== 'object' || part === null) return [];
  return Object.entries(part).flatMap(([key, value]) =>
    key === '$ref' && typeof value === 'string'
      ? [value.split('/').at(-1)!]
      : refsIn(value),
  );
}

/**
 * Every operation in the OpenAPI document: whether its answer names an
 * item, a schema with a SKU beside a name reached from the response, and
 * whether it takes the reader's language. How a read added later is found,
 * so it fails here until it takes the rule or says why it keeps the base.
 */
function documentedOperations() {
  const document = JSON.parse(
    readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8'),
  ) as {
    paths: Record<string, Record<string, Operation>>;
    components: { schemas: Record<string, Schema> };
  };
  const { schemas } = document.components;
  const naming = (schema: Schema) => {
    const fields = Object.keys(schema.properties ?? {});
    return (
      fields.includes('sku') &&
      ['name', 'description', 'productName'].some((name) =>
        fields.includes(name),
      )
    );
  };
  const reaches = (name: string, seen: string[] = []): boolean =>
    naming(schemas[name] ?? {}) ||
    (!seen.includes(name) &&
      refsIn(schemas[name]).some((ref) => reaches(ref, [...seen, name])));

  return Object.entries(document.paths).flatMap(([path, operations]) =>
    Object.entries(operations).map(([method, operation]) => ({
      operation: `${method.toUpperCase()} ${path}`,
      namesItem: refsIn(operation.responses).some((ref) => reaches(ref)),
      readsLanguage: (operation.parameters ?? []).some(
        (parameter) => parameter.name === 'accept-language',
      ),
    })),
  );
}

/**
 * An item's name in the reader's language, on every screen (ADR-056): one
 * product named in Chinese, and every read that names it.
 */
describe('Names in the reader’s language (e2e)', () => {
  let app: INestApplication;
  let world: World;

  beforeAll(async () => {
    app = await createE2eApp();
    await resetDatabase(app);
    const db = app.get<Database>(UNSAFE_GLOBAL_DB);

    const alpha = await registerOrganization(app, 'alpha');
    const { agent } = alpha;
    // Home's welcome with its first week (ADR-079), Look something up
    // among it.
    await db
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(eq(users.id, alpha.userId));
    await agent.post('/v1/home/getting-started/dismiss').expect(204);

    const product = body<{
      product: { id: string; variants: { id: string }[] };
    }>(
      await agent
        .post('/v1/products')
        .send({
          type: 'good',
          name: 'Focus',
          variant: { sku: 'FOCUS-60CT', name: '60ct', tracksLots: true },
        })
        .expect(201),
    ).product;
    const productId = product.id;
    const variantId = product.variants[0].id;
    await agent
      .put(`/v1/products/${productId}/translations`)
      .send({ translations: [{ locale: 'zh-Hans', name: '专注胶囊' }] })
      .expect(204);
    await agent
      .put(`/v1/products/${productId}/variants/${variantId}/translations`)
      .send({ translations: [{ locale: 'zh-Hans', name: '60粒' }] })
      .expect(204);

    const scoopId = await createVariant(agent, {
      type: 'good',
      name: 'Scoop',
      variant: { sku: 'SCOOP' },
    });

    const shelf = await createLocation(agent, { type: 'site', name: 'Shelf' });
    await agent
      .post('/v1/stock/movements')
      .send({
        variantId,
        toLocationId: shelf,
        quantity: '100',
        reason: 'receipt',
        lot: { code: 'L-01', expiresAt: '2030-01-01' },
      })
      .expect(201);
    const lotId = body<{ entries: { lotId: string }[] }>(
      await agent.get('/v1/stock/by-lot').expect(200),
    ).entries[0].lotId;

    // A sale, shipped, and one back.
    const partnerId = await createPartner(agent, { name: 'Northside' });
    const order = body<{ order: { id: string; lines: { id: string }[] } }>(
      await agent
        .post('/v1/orders')
        .send({
          partnerId,
          direction: 'sale',
          lines: [
            {
              variantId,
              quantityOrdered: '10',
              unitPrice: '12.5',
              currency: 'CAD',
            },
          ],
        })
        .expect(201),
    ).order;
    const lineId = order.lines[0].id;
    await agent
      .patch(`/v1/orders/${order.id}`)
      .send({ status: 'confirmed' })
      .expect(204);
    await agent
      .post(`/v1/orders/${order.id}/shipments`)
      .send({ fromLocationId: shelf, lines: [{ lineId, quantity: '6' }] })
      .expect(201);
    await agent
      .post(`/v1/orders/${order.id}/returns`)
      .send({
        toLocationId: shelf,
        lines: [{ lineId, lots: [{ lotId, quantity: '1' }] }],
      })
      .expect(201);

    // A purchase, part received into the same lot.
    const purchase = body<{ order: { id: string; lines: { id: string }[] } }>(
      await agent
        .post('/v1/orders')
        .send({
          partnerId: await createPartner(agent, { name: 'Harbour Supply' }),
          direction: 'purchase',
          lines: [{ variantId, quantityOrdered: '20' }],
        })
        .expect(201),
    ).order;
    await agent
      .patch(`/v1/orders/${purchase.id}`)
      .send({ status: 'confirmed' })
      .expect(204);
    await agent
      .post(`/v1/orders/${purchase.id}/lines/${purchase.lines[0].id}/receipts`)
      .send({
        toLocationId: shelf,
        quantity: '5',
        lot: { code: 'L-01', expiresAt: '2030-01-01' },
      })
      .expect(201);

    const priceListId = body<{ priceList: { id: string } }>(
      await agent
        .post('/v1/price-lists')
        .send({ name: 'Retail', direction: 'sale', currency: 'CAD' })
        .expect(201),
    ).priceList.id;
    await agent
      .put(`/v1/price-lists/${priceListId}/items/${variantId}`)
      .send({ unitPrice: '12' })
      .expect(200);

    // A reorder point, so the reorder points list names it (ADR-085).
    await agent
      .post(`/v1/stock/reorder-points/${variantId}`)
      .send({ source: 'bought', reorderPoint: '10', rule: 'just_enough' })
      .expect(204);

    // A recipe that uses it, so a run's preview names it (ADR-085).
    const bomId = body<{ bom: { id: string } }>(
      await agent
        .post('/v1/boms')
        .send({
          outputVariantId: scoopId,
          outputQuantity: '1',
          lines: [{ componentVariantId: variantId, quantity: '2' }],
        })
        .expect(201),
    ).bom.id;

    // A run of it, so Production's list names it (#783).
    await agent
      .post('/v1/production-orders')
      .send({
        outputVariantId: variantId,
        locationId: shelf,
        quantityPlanned: '1',
      })
      .expect(201);

    // A sheet counting it, at a place the other reads' writes leave alone,
    // and a place with the scoop alone (ADR-101).
    const countShelf = await createLocation(agent, {
      type: 'site',
      name: 'Shop',
    });
    await agent
      .post('/v1/stock/movements')
      .send({
        variantId,
        toLocationId: countShelf,
        quantity: '5',
        reason: 'receipt',
        lot: { code: 'L-01', expiresAt: '2030-01-01' },
      })
      .expect(201);
    const countSheet = await startSheet(agent, countShelf);
    const scoopShelf = await createLocation(agent, {
      type: 'site',
      name: 'Shop, scoops',
    });
    await agent
      .post('/v1/stock/movements')
      .send({
        variantId: scoopId,
        toLocationId: scoopShelf,
        quantity: '5',
        reason: 'receipt',
      })
      .expect(201);

    // Opened, so Recently opened and the welcome name it.
    await agent
      .post('/v1/recent')
      .send({ kind: 'product', id: productId })
      .expect(204);

    world = {
      agent,
      productId,
      variantId,
      scoopId,
      orderId: order.id,
      lineId,
      partnerId,
      purchaseId: purchase.id,
      shelf,
      lotId,
      priceListId,
      bomId,
      countSheetId: countSheet.id,
      countLineId: countSheet.lines[0].id,
      scoopShelf,
    };
  });

  afterAll(async () => {
    await app.close();
  });

  it.each(NAMED_READS.map((named) => [named.operation, named] as const))(
    '%s names the item in Chinese for a reader in Chinese, else by its base name',
    async (_operation, named) => {
      expect(await named.ask(world, 'zh-Hans')).toBe(
        NAMES[named.of]['zh-Hans'],
      );
      expect(await named.ask(world, 'en')).toBe(NAMES[named.of].en);
    },
  );

  it('lists every operation that names an item, each reading the language or keeping the base', () => {
    const operations = documentedOperations();
    const resolved = [
      ...NAMED_READS.map((named) => named.operation),
      ...AS_THEIR_READ,
    ];

    // Found by a SKU beside a name; the rest are listed by hand above.
    const unlisted = operations
      .filter(({ namesItem }) => namesItem)
      .map(({ operation }) => operation)
      .filter(
        (operation) =>
          !resolved.includes(operation) && !(operation in KEEP_THE_BASE),
      );
    expect(unlisted).toEqual([]);

    // Every one that resolves takes the reader's language, and exists.
    const deaf = resolved.filter(
      (operation) =>
        !operations.find((each) => each.operation === operation)?.readsLanguage,
    );
    expect(deaf).toEqual([]);
  });

  it('keeps the base name on the packing slip and in CSV, for a reader in Chinese', async () => {
    const { agent, orderId, priceListId } = world;
    const [shipment] = await read<{ id: string }[]>(
      world,
      'zh-Hans',
      `/v1/orders/${orderId}/shipments`,
    );
    const slip = await read<Items>(
      world,
      'zh-Hans',
      `/v1/orders/${orderId}/shipments/${shipment.id}`,
    );
    expect(slip.items[0].description).toBe(NAMES.item.en);

    // A count sheet's file is a submitted sheet's alone (ADR-101, R8).
    const { id: sheetId } = await startSheet(agent, world.shelf);
    await sheetAfter(world, 'finish-counting', 'en', sheetId);
    await sheetAfter(world, 'submit', 'en', sheetId);

    for (const path of [
      `/v1/price-lists/${priceListId}/export`,
      '/v1/stock/by-code/export',
      '/v1/stock/by-lot/export',
      '/v1/stock/movements/export',
      '/v1/stock/reorder-points/export',
      '/v1/supplier-returns/export',
      `/v1/count-sheets/${sheetId}/export`,
    ]) {
      const csv = (
        await agent.get(path).set('Accept-Language', 'zh-Hans').expect(200)
      ).text;
      expect(csv).toContain('Focus');
      expect(csv).not.toContain('专注胶囊');
    }
  });

  it('keeps the base name where the product page edits it, for a reader in Chinese (4.2)', async () => {
    const { agent, productId, variantId } = world;
    const ask = async (language: Language) =>
      body<{
        name: string;
        displayName: string;
        variants: {
          name: string | null;
          displayName: string | null;
          unitOfMeasure: string;
        }[];
      }>(
        await agent
          .get(`/v1/products/${productId}`)
          .set('Accept-Language', language)
          .expect(200),
      );

    const shown = await ask('zh-Hans');
    expect(shown).toMatchObject({ name: 'Focus', displayName: '专注胶囊' });
    expect(shown.variants[0]).toMatchObject({
      name: '60ct',
      displayName: '60粒',
    });

    // Edit variant sends back the name it was filled from, with a new unit.
    await agent
      .patch(`/v1/products/${productId}/variants/${variantId}`)
      .set('Accept-Language', 'zh-Hans')
      .send({ name: shown.variants[0].name, unitOfMeasure: 'bottle' })
      .expect(204);

    const after = await ask('en');
    expect(after.variants[0]).toMatchObject({
      name: '60ct',
      displayName: '60ct',
      unitOfMeasure: 'bottle',
    });
    expect((await ask('zh-Hans')).variants[0].displayName).toBe('60粒');
  });
});
