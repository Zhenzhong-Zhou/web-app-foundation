import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type supertest from 'supertest';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { runInTenantContext } from '../src/database/tenant-context';
import { TenantDb } from '../src/database/tenant-db.service';
import { translate } from '../src/i18n/translate';
import {
  NOT_A_PLACE,
  PLACE_FIELDS,
  PLACES_READ_AS_IS,
} from '../src/modules/locations/place-fields';
import { placeInRefusal } from '../src/modules/stock/place-paths';
import { SupplierReturnPrintService } from '../src/modules/supplier-returns/supplier-return-print.service';
import {
  addMember,
  addViewer,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  createVariant,
  customRole,
  registerOrganization,
} from './utils/fixtures';
import { holderPlaceOf, lendToHolder } from './utils/holders';
import { item, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { type MessageId, said } from './utils/said';
import { captureStatements, type SentStatement } from './utils/statements';
import { receivedPurchase } from './utils/supplier-return-world';
import { lotIdOf } from './utils/valuation';

type Org = Awaited<ReturnType<typeof registerOrganization>>;

interface Location {
  id: string;
  type: string;
  name: string;
  code: string | null;
  parentId: string | null;
  isAvailable: boolean;
  isActive: boolean;
  holder: 'partner' | 'own_people' | null;
}

/**
 * A field whose name says it is a place's, which the guard must read or a
 * list must leave as it is (F57).
 */
const PLACE_LIKE = /(?:Location|Place)Id$/;

/** Named as a place's, by the guard's list or by its name. */
function placeLike(name: string): boolean {
  return PLACE_FIELDS.has(name) || PLACE_LIKE.test(name);
}

type Schema = {
  $ref?: string;
  type?: string | string[];
  items?: Schema;
  properties?: Record<string, Schema>;
  allOf?: Schema[];
  oneOf?: Schema[];
  anyOf?: Schema[];
};

interface Operation {
  parameters?: { name: string; in: string }[];
  requestBody?: { content?: Record<string, { schema?: Schema }> };
}

interface Document {
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema> };
}

/**
 * Every field of a request that names a place, as `METHOD path where:field`:
 * a query's or a path's parameter, or a body's property at any depth,
 * `[]` for each array it is inside. A place's own path, Locations', names
 * one by its id.
 */
function placeFieldsOf(document: Document): string[] {
  const named: string[] = [];
  const walk = (schema: Schema, at: string, seen: Set<string>): string[] => {
    if (schema.$ref) {
      const name = schema.$ref.split('/').at(-1)!;
      if (seen.has(name)) return [];
      return walk(
        document.components.schemas[name],
        at,
        new Set([...seen, name]),
      );
    }
    const found: string[] = [];
    for (const each of [
      ...(schema.allOf ?? []),
      ...(schema.oneOf ?? []),
      ...(schema.anyOf ?? []),
    ]) {
      found.push(...walk(each, at, seen));
    }
    if (schema.items) found.push(...walk(schema.items, `${at}[]`, seen));
    for (const [name, property] of Object.entries(schema.properties ?? {})) {
      const here = at ? `${at}.${name}` : name;
      if (placeLike(name)) found.push(here);
      found.push(...walk(property, here, seen));
    }
    return found;
  };

  for (const [path, operations] of Object.entries(document.paths)) {
    for (const [method, operation] of Object.entries(operations)) {
      const route = `${method.toUpperCase()} ${path}`;
      for (const parameter of operation.parameters ?? []) {
        if (
          placeLike(parameter.name) ||
          (parameter.in === 'path' &&
            parameter.name === 'id' &&
            path.startsWith('/v1/locations/{id}'))
        ) {
          named.push(`${route} ${parameter.in}:${parameter.name}`);
        }
      }
      const schema =
        operation.requestBody?.content?.['application/json']?.schema;
      if (schema) {
        for (const field of walk(schema, '', new Set())) {
          named.push(`${route} body:${field}`);
        }
      }
    }
  }
  return named;
}

describe('A place that stands for whoever holds goods lent (ADR-099, R1)', () => {
  let app: INestApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createE2eApp();
    db = app.get<Database>(UNSAFE_GLOBAL_DB);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  /**
   * Vitamin C, 20 received at Main, 4 of them lent to Acme Retail: at the
   * place that stands for Acme, made as the goods went.
   */
  async function world(slug = 'alpha') {
    const org = await registerOrganization(app, slug);
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const vitamin = await createVariant(org.agent, {
      type: 'good',
      name: 'Vitamin C',
      variant: { sku: 'VITC-100' },
    });
    await org.agent
      .post('/v1/stock/movements')
      .send({
        variantId: vitamin,
        toLocationId: main,
        quantity: '20',
        reason: 'receipt',
      })
      .expect(201);
    const held = await lendToHolder(app, org, {
      variantId: vitamin,
      fromLocationId: main,
      quantity: '4',
      partnerId: acme,
    });
    return { org, acme, main, vitamin, held };
  }

  type World = Awaited<ReturnType<typeof world>>;

  async function locationsOf(org: Org): Promise<Location[]> {
    return body<Location[]>(await org.agent.get('/v1/locations').expect(200));
  }

  function message(res: { body: unknown }): string {
    return body<{ message: string }>(res).message;
  }

  it('is made once for each partner and once for our own people: a site at the top, with no code, not available, named for the partner', async () => {
    const w = await world();

    expect(await holderPlaceOf(app, w.org, w.acme)).toBe(w.held);
    const ours = await holderPlaceOf(app, w.org, null);
    expect(await holderPlaceOf(app, w.org, null)).toBe(ours);
    expect(ours).not.toBe(w.held);

    // A partner renamed: its place follows the next time goods go there.
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ name: 'Acme Retail Ltd' })
      .expect(204);
    expect(await holderPlaceOf(app, w.org, w.acme)).toBe(w.held);

    const places = await locationsOf(w.org);
    expect(
      places
        .map(({ name, type, code, parentId, isAvailable, holder }) => ({
          name,
          type,
          code,
          parentId,
          isAvailable,
          holder,
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    ).toEqual([
      {
        name: 'Acme Retail Ltd',
        type: 'site',
        code: null,
        parentId: null,
        isAvailable: false,
        holder: 'partner',
      },
      {
        name: 'Main',
        type: 'site',
        code: null,
        parentId: null,
        isAvailable: true,
        holder: null,
      },
      {
        name: 'Our own people',
        type: 'site',
        code: null,
        parentId: null,
        isAvailable: false,
        holder: 'own_people',
      },
    ]);
  });

  it('is held by the table: a site, not available, a partner’s naming the partner, one each', async () => {
    const w = await world();
    const org = sql`${w.org.organizationId}::uuid`;
    const insert = (values: ReturnType<typeof sql>) =>
      db.execute(sql`
        insert into locations
          (organization_id, type, name, partner_id, holder, is_available)
        values ${values}
      `);

    await expect(
      insert(sql`(${org}, 'shelf', 'Shelf', null, 'own_people', false)`),
    ).rejects.toThrow();
    await expect(
      insert(sql`(${org}, 'site', 'Lent', null, 'own_people', true)`),
    ).rejects.toThrow();
    await expect(
      insert(sql`(${org}, 'site', 'Lent', null, 'partner', false)`),
    ).rejects.toThrow();
    await expect(
      insert(
        sql`(${org}, 'site', 'Lent', ${w.acme}::uuid, 'own_people', false)`,
      ),
    ).rejects.toThrow();
    await expect(
      insert(sql`(${org}, 'site', 'Lent', null, 'someone', false)`),
    ).rejects.toThrow();
    // A second place for Acme.
    await expect(
      insert(sql`(${org}, 'site', 'Acme', ${w.acme}::uuid, 'partner', false)`),
    ).rejects.toThrow();
    // A contract manufacturer's site, ADR-030's, is no holder's place.
    await insert(sql`(${org}, 'site', 'Plant', ${w.acme}::uuid, null, true)`);
  });

  /**
   * Each field of a route that names a place, called with the holder's
   * place in it alone, everything else as it would be sent: the refusal
   * its words say, before any other rule about the place or the document
   * is read, so an id of no record does. A route added later that takes a
   * place fails the walk below until it is here or in PLACES_READ_AS_IS
   * (F57).
   */
  const REFUSE: Record<
    string,
    {
      words: MessageId;
      call: (w: World) => supertest.Test;
    }
  > = {
    'POST /v1/count-sheets body:locationId': {
      words: 'countSheets.place.holder',
      call: (w) =>
        w.org.agent.post('/v1/count-sheets').send({ locationId: w.held }),
    },
    'GET /v1/count-sheets/preview query:locationId': {
      words: 'countSheets.place.holder',
      call: (w) =>
        w.org.agent
          .get('/v1/count-sheets/preview')
          .query({ locationId: w.held }),
    },
    'POST /v1/count-sheets/{id}/lines body:locationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post(`/v1/count-sheets/${randomUUID()}/lines`).send({
          locationId: w.held,
          variantId: w.vitamin,
          lotId: null,
        }),
    },
    'POST /v1/stock/movements body:fromLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post('/v1/stock/movements').send({
          variantId: w.vitamin,
          fromLocationId: w.held,
          toLocationId: w.main,
          quantity: '1',
          reason: 'transfer',
        }),
    },
    'POST /v1/stock/movements body:toLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post('/v1/stock/movements').send({
          variantId: w.vitamin,
          fromLocationId: w.main,
          toLocationId: w.held,
          quantity: '1',
          reason: 'transfer',
        }),
    },
    'POST /v1/stock/lots/{id}/lot-changes body:locationId': {
      words: 'locations.holder.changeLot',
      call: (w) =>
        w.org.agent.post(`/v1/stock/lots/${randomUUID()}/lot-changes`).send({
          locationId: w.held,
          quantity: '1',
          toLotId: randomUUID(),
          note: 'Labelled wrong',
        }),
    },
    'POST /v1/orders/{id}/lines/{lineId}/receipts body:toLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent
          .post(`/v1/orders/${randomUUID()}/lines/${randomUUID()}/receipts`)
          .send({ toLocationId: w.held, quantity: '1' }),
    },
    'POST /v1/orders/{id}/shipments body:fromLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post(`/v1/orders/${randomUUID()}/shipments`).send({
          fromLocationId: w.held,
          lines: [{ lineId: randomUUID(), quantity: '1' }],
        }),
    },
    'POST /v1/orders/{id}/shipments body:lines[].lots[].locationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post(`/v1/orders/${randomUUID()}/shipments`).send({
          fromLocationId: w.main,
          lines: [
            {
              lineId: randomUUID(),
              quantity: '1',
              lots: [
                { lotId: randomUUID(), quantity: '1', locationId: w.held },
              ],
            },
          ],
        }),
    },
    'POST /v1/orders/{id}/shipments/preview body:fromLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post(`/v1/orders/${randomUUID()}/shipments/preview`).send({
          fromLocationId: w.held,
          lines: [{ lineId: randomUUID(), quantity: '1' }],
        }),
    },
    'POST /v1/orders/{id}/pick-lists body:fromLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent
          .post(`/v1/orders/${randomUUID()}/pick-lists`)
          .send({ fromLocationId: w.held }),
    },
    'POST /v1/orders/{id}/returns body:toLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post(`/v1/orders/${randomUUID()}/returns`).send({
          toLocationId: w.held,
          lines: [{ lineId: randomUUID(), quantity: '1' }],
        }),
    },
    'POST /v1/orders body:deliverToId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post('/v1/orders').send({
          partnerId: w.acme,
          direction: 'purchase',
          deliverToId: w.held,
          lines: [{ variantId: w.vitamin, quantityOrdered: '1' }],
        }),
    },
    'PATCH /v1/orders/{id} body:deliverToId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent
          .patch(`/v1/orders/${randomUUID()}`)
          .send({ deliverToId: w.held }),
    },
    'POST /v1/return-authorizations body:sendBackToId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post('/v1/return-authorizations').send({
          orderId: randomUUID(),
          reason: 'Damaged in transit',
          sendBackToId: w.held,
          lines: [
            { lineId: randomUUID(), quantity: '1', resolution: 'credit' },
          ],
        }),
    },
    'PATCH /v1/return-authorizations/{id} body:sendBackToId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent
          .patch(`/v1/return-authorizations/${randomUUID()}`)
          .send({ sendBackToId: w.held }),
    },
    'POST /v1/production-orders body:locationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post('/v1/production-orders').send({
          outputVariantId: w.vitamin,
          locationId: w.held,
          quantityPlanned: '1',
        }),
    },
    'PATCH /v1/production-orders/{id} body:locationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent
          .patch(`/v1/production-orders/${randomUUID()}`)
          .send({ locationId: w.held }),
    },
    'GET /v1/production-orders/{id}/issue-plan query:sourceLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent
          .get(`/v1/production-orders/${randomUUID()}/issue-plan`)
          .query({ sourceLocationId: w.held }),
    },
    'POST /v1/production-orders/{id}/release body:sourceLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent
          .post(`/v1/production-orders/${randomUUID()}/release`)
          .send({ sourceLocationId: w.held }),
    },
    'POST /v1/production-orders/{id}/release body:overrides[].sourceLocationId':
      {
        words: 'locations.holder.movesByRecord',
        call: (w) =>
          w.org.agent
            .post(`/v1/production-orders/${randomUUID()}/release`)
            .send({
              sourceLocationId: w.main,
              overrides: [
                { componentVariantId: w.vitamin, sourceLocationId: w.held },
              ],
            }),
      },
    'POST /v1/supplier-returns/{id}/ship-back body:places[].locationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent
          .post(`/v1/supplier-returns/${randomUUID()}/ship-back`)
          .send({
            places: [
              { lineId: randomUUID(), locationId: w.held, quantity: '1' },
            ],
          }),
    },
    'GET /v1/lent-records/{id}/hand-over query:fromLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent
          .get(`/v1/lent-records/${randomUUID()}/hand-over`)
          .query({ fromLocationId: w.held }),
    },
    'POST /v1/lent-records/{id}/hand-over body:fromLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent
          .post(`/v1/lent-records/${randomUUID()}/hand-over`)
          .send({ fromLocationId: w.held }),
    },
    'POST /v1/lent-records/{id}/hand-over body:byHand[].locationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post(`/v1/lent-records/${randomUUID()}/hand-over`).send({
          fromLocationId: w.main,
          byHand: [{ lineId: randomUUID(), locationId: w.held, quantity: '1' }],
        }),
    },
    'POST /v1/lent-records/hand-over-now/preview body:fromLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post('/v1/lent-records/hand-over-now/preview').send({
          fromLocationId: w.held,
          expectedBack: '2099-12-31',
          lines: [{ variantId: w.vitamin, quantity: '1' }],
        }),
    },
    'POST /v1/lent-records/hand-over-now body:fromLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post('/v1/lent-records/hand-over-now').send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: '2099-12-31',
          lines: [{ variantId: w.vitamin, quantity: '1' }],
          fromLocationId: w.held,
        }),
    },
    'POST /v1/lent-records/hand-over-now body:byHand[].locationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post('/v1/lent-records/hand-over-now').send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: '2099-12-31',
          lines: [{ variantId: w.vitamin, quantity: '1' }],
          fromLocationId: w.main,
          byHand: [{ lineId: w.vitamin, locationId: w.held, quantity: '1' }],
        }),
    },
    'POST /v1/lent-records body:askedLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post('/v1/lent-records').send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: '2099-12-31',
          lines: [{ variantId: w.vitamin, quantity: '1' }],
          askedLocationId: w.held,
        }),
    },
    'PATCH /v1/lent-records/{id} body:askedLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent
          .patch(`/v1/lent-records/${randomUUID()}`)
          .send({ askedLocationId: w.held }),
    },
    'POST /v1/lent-records/hand-over-now body:askedLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post('/v1/lent-records/hand-over-now').send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: '2099-12-31',
          lines: [{ variantId: w.vitamin, quantity: '1' }],
          fromLocationId: w.main,
          askedLocationId: w.held,
        }),
    },
    'POST /v1/borrowed-records body:lines[].locationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post('/v1/borrowed-records').send({
          partnerId: w.acme,
          purpose: 'to_use',
          giveBackBy: '2099-12-31',
          lines: [{ variantId: w.vitamin, quantity: '1', locationId: w.held }],
        }),
    },
    'PATCH /v1/borrowed-records/{id} body:lines[].locationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.patch(`/v1/borrowed-records/${randomUUID()}`).send({
          lines: [{ variantId: w.vitamin, quantity: '1', locationId: w.held }],
        }),
    },
    'POST /v1/lent-records/{id}/take-back body:piles[].toLocationId': {
      words: 'locations.holder.movesByRecord',
      call: (w) =>
        w.org.agent.post(`/v1/lent-records/${randomUUID()}/take-back`).send({
          piles: [
            {
              lineId: randomUUID(),
              quantity: '1',
              condition: 'good',
              toLocationId: w.held,
            },
          ],
        }),
    },
    'POST /v1/locations body:parentId': {
      words: 'locations.holder.keptByRecords',
      call: (w) =>
        w.org.agent
          .post('/v1/locations')
          .send({ type: 'zone', name: 'Back room', parentId: w.held }),
    },
    'PATCH /v1/locations/{id} path:id': {
      words: 'locations.holder.keptByRecords',
      call: (w) =>
        w.org.agent.patch(`/v1/locations/${w.held}`).send({ name: 'Acme' }),
    },
    'PATCH /v1/locations/{id} body:parentId': {
      words: 'locations.holder.keptByRecords',
      call: (w) =>
        w.org.agent.patch(`/v1/locations/${w.main}`).send({ parentId: w.held }),
    },
    'PUT /v1/locations/{id}/address path:id': {
      words: 'locations.holder.keptByRecords',
      call: (w) =>
        w.org.agent
          .put(`/v1/locations/${w.held}/address`)
          .send({ line1: '1 Main St', country: 'CA' }),
    },
    'DELETE /v1/locations/{id}/address path:id': {
      words: 'locations.holder.keptByRecords',
      call: (w) => w.org.agent.delete(`/v1/locations/${w.held}/address`),
    },
  };

  it('names every route that takes a place, and each refuses a holder’s place in words that send the person to the record (F57)', async () => {
    const document = JSON.parse(
      readFileSync(join(__dirname, '..', 'openapi.json'), 'utf8'),
    ) as Document;
    expect(placeFieldsOf(document).sort()).toEqual(
      [...Object.keys(REFUSE), ...PLACES_READ_AS_IS, ...NOT_A_PLACE].sort(),
    );
    // Report sold and its read name no place: the shipment leaves from the
    // store's place, which the record names (ADR-099, amended, R4), so the
    // guard has nothing to read and keeps no exception for it.
    const reportSold = document.paths['/v1/lent-records/{id}/report-sold'];
    expect(Object.keys(reportSold).sort()).toEqual(['get', 'post']);
    expect(
      placeFieldsOf(document).filter((field) => field.includes('report-sold')),
    ).toEqual([]);
    // A field named as a place's that the guard does not read: its name
    // goes in PLACE_FIELDS, or its route in NOT_A_PLACE.
    expect(
      placeFieldsOf(document).filter((field) => {
        const name = field.split(/[.:]/).at(-1)!;
        return (
          PLACE_LIKE.test(name) &&
          !PLACE_FIELDS.has(name) &&
          !NOT_A_PLACE.includes(field)
        );
      }),
    ).toEqual([]);

    const w = await world();
    for (const [route, { words, call }] of Object.entries(REFUSE)) {
      const res = await call(w);
      expect(res.status, route).toBe(409);
      expect(message(res), route).toBe(
        said('en', words, { holder: 'Acme Retail' }),
      );
    }

    // The reads left as they are answer at a holder's place as at any.
    for (const field of PLACES_READ_AS_IS) {
      const [method, path] = field.split(' ');
      expect(method, field).toBe('GET');
      const res = await w.org.agent
        .get(path.replace('{variantId}', w.vitamin))
        .query({ locationId: w.held });
      expect(res.status, field).toBe(200);
    }

    // Nothing moved, and the place is as it was made.
    const [place] = (await locationsOf(w.org)).filter(
      (each) => each.id === w.held,
    );
    expect(place).toMatchObject({
      name: 'Acme Retail',
      isActive: true,
      isAvailable: false,
      parentId: null,
    });
  });

  it('refuses a person who may not act as such, after every guard, a route’s own among them, and never says whom the place stands for (#874’s 54)', async () => {
    const w = await world();
    const transfer = {
      variantId: w.vitamin,
      fromLocationId: w.held,
      toLocationId: w.main,
      quantity: '1',
      reason: 'transfer',
    };

    const viewer = await addViewer(app, w.org, 'viewer@alpha.test');
    const looked = await viewer
      .post('/v1/stock/movements')
      .send(transfer)
      .expect(403);
    expect(message(looked)).not.toContain('Acme Retail');

    // May move stock, not correct it: Adjust's own guard answers first.
    await customRole(app, w.org.organizationId, 'Mover', [
      'stock.view',
      'stock.move',
    ]);
    const mover = await addMember(app, w.org, 'mover@alpha.test', 'Mover');
    const adjusted = await mover
      .post('/v1/stock/movements')
      .send({
        variantId: w.vitamin,
        fromLocationId: w.held,
        quantity: '1',
        reason: 'adjustment',
        note: 'Counted wrong',
      })
      .expect(403);
    expect(message(adjusted)).not.toContain('Acme Retail');

    // Who may move it is told, in R1's words.
    const moved = await mover
      .post('/v1/stock/movements')
      .send(transfer)
      .expect(409);
    expect(message(moved)).toBe(
      said('en', 'locations.holder.movesByRecord', { holder: 'Acme Retail' }),
    );
  });

  it('reads every place a request names, at any depth, in one statement, and none where it names none or none shaped as an id (#874’s 54)', async () => {
    const w = await world();
    const heldReads = (statements: SentStatement[]) =>
      statements.filter(({ text }) => /"holder" is not null/.test(text));

    const { result: shipped, statements } = await captureStatements(() =>
      w.org.agent.post(`/v1/orders/${randomUUID()}/shipments`).send({
        fromLocationId: w.main,
        lines: [
          {
            lineId: randomUUID(),
            quantity: '1',
            lots: [{ lotId: randomUUID(), quantity: '1', locationId: w.held }],
          },
        ],
      }),
    );
    expect(shipped.status).toBe(409);
    expect(heldReads(statements)).toHaveLength(1);
    expect(heldReads(statements)[0].text).toMatch(
      /"locations"\."id" in \(\$\d+, \$\d+\)/,
    );

    const { statements: none } = await captureStatements(() =>
      w.org.agent
        .patch(`/v1/orders/${randomUUID()}`)
        .send({ reference: 'PO-1' })
        .expect(404),
    );
    expect(heldReads(none)).toEqual([]);

    const { statements: notIds } = await captureStatements(() =>
      w.org.agent
        .post('/v1/stock/movements')
        .send({
          variantId: w.vitamin,
          fromLocationId: 'Acme Retail',
          toLocationId: 'Main',
          quantity: '1',
          reason: 'transfer',
        })
        .expect(400),
    );
    expect(heldReads(notIds)).toEqual([]);
  });

  it('never lists a holder’s place in Take from, for a record or for lines typed, though it holds the goods (S27a)', async () => {
    const w = await world();
    const raised = body<{
      lentRecord: { id: string; lines: { id: string }[] };
    }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: '2099-12-31',
          lines: [{ variantId: w.vitamin, quantity: '2' }],
        })
        .expect(201),
    ).lentRecord;

    type Places = { places: { locationId: string; lines: unknown[] }[] };
    const forRecord = body<Places>(
      await w.org.agent
        .get(`/v1/lent-records/${raised.id}/hand-over/places`)
        .expect(200),
    );
    const forLines = body<Places>(
      await w.org.agent
        .post('/v1/lent-records/hand-over-now/places')
        .send({
          expectedBack: '2099-12-31',
          lines: [{ variantId: w.vitamin, quantity: '2' }],
        })
        .expect(200),
    );
    for (const read of [forRecord, forLines]) {
      expect(read.places.map((place) => place.locationId)).toEqual([w.main]);
    }
  });

  it('keeps such a place in Locations as its records made it: not renamed, given a code, retired or marked available', async () => {
    const w = await world();
    for (const change of [
      { name: 'Acme' },
      { code: 'ACME' },
      { isActive: false },
      { isAvailable: true },
    ]) {
      const res = await w.org.agent
        .patch(`/v1/locations/${w.held}`)
        .send(change)
        .expect(409);
      expect(message(res), JSON.stringify(change)).toBe(
        said('en', 'locations.holder.keptByRecords', {
          holder: 'Acme Retail',
        }),
      );
    }
    const [place] = (await locationsOf(w.org)).filter(
      (each) => each.id === w.held,
    );
    expect(place).toMatchObject({
      name: 'Acme Retail',
      code: null,
      isActive: true,
      isAvailable: false,
    });
  });

  it('says so for our own people’s place, and in the reader’s language', async () => {
    const w = await world();
    const ours = await lendToHolder(app, w.org, {
      variantId: w.vitamin,
      fromLocationId: w.main,
      quantity: '2',
      partnerId: null,
    });

    const res = await w.org.agent
      .post('/v1/stock/movements')
      .set('Accept-Language', 'zh-Hans')
      .send({
        variantId: w.vitamin,
        fromLocationId: ours,
        toLocationId: w.main,
        quantity: '1',
        reason: 'transfer',
      })
      .expect(409);
    expect(message(res)).toBe(
      said('zh-Hans', 'locations.holder.movesByRecord', {
        holder: said('zh-Hans', 'locations.holder.ownPeople'),
      }),
    );
  });

  it('names a holder’s place in Movements and its export by whom it stands for: our own people in the reader’s language, a partner by its name today (review 57)', async () => {
    const w = await world();
    await lendToHolder(app, w.org, {
      variantId: w.vitamin,
      fromLocationId: w.main,
      quantity: '2',
      partnerId: null,
    });
    // Renamed after its place was made: the place still has the old name.
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ name: 'Acme Wholesale' })
      .expect(204);

    for (const [language, ours] of [
      ['fr-CA', 'Notre personnel'],
      ['zh-Hans', '本公司人员'],
    ] as const) {
      const entries = body<{
        entries: { toLocationName: string | null }[];
      }>(
        await w.org.agent
          .get('/v1/stock/movements')
          .query({ variantId: w.vitamin })
          .set('Accept-Language', language)
          .expect(200),
      ).entries;
      expect(entries.map((entry) => entry.toLocationName)).toEqual(
        expect.arrayContaining([ours, 'Acme Wholesale']),
      );
      expect(entries.map((entry) => entry.toLocationName)).not.toContain(
        'Our own people',
      );
      const csv = (
        await w.org.agent
          .get('/v1/stock/movements/export')
          .query({ variantId: w.vitamin })
          .set('Accept-Language', language)
          .expect(200)
      ).text;
      expect(csv).toContain(ours);
      expect(csv).toContain('Acme Wholesale');
      expect(csv).not.toContain('Our own people');
    }
  });

  it('names a holder’s place by whom it stands for in the reader’s or the file’s language wherever stock reads it: Stock’s places, the Lot view and its export, a lot’s trace and Start tracking lots (2nd 6, 27)', async () => {
    const w = await world();
    await lendToHolder(app, w.org, {
      variantId: w.vitamin,
      fromLocationId: w.main,
      quantity: '2',
      partnerId: null,
    });
    const bottle = await item(w.org.agent, 'BOTTLE', true);
    await receive(w.org.agent, bottle, w.main, '6', { code: 'B-1' });
    const lotId = await lotIdOf(db, 'B-1');
    await lendToHolder(app, w.org, {
      variantId: bottle,
      fromLocationId: w.main,
      quantity: '2',
      partnerId: null,
      lotId,
    });
    await lendToHolder(app, w.org, {
      variantId: bottle,
      fromLocationId: w.main,
      quantity: '1',
      partnerId: w.acme,
      lotId,
    });
    // Renamed after its place was made: the place keeps the old name.
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ name: 'Acme Wholesale' })
      .expect(204);
    const fr = (path: string, query: Record<string, string> = {}) =>
      w.org.agent
        .get(path)
        .query(query)
        .set('Accept-Language', 'fr-CA')
        .expect(200);
    const named = (text: string) => {
      expect(text).toContain('Notre personnel');
      expect(text).toContain('Acme Wholesale');
      expect(text).not.toContain('Our own people');
      expect(text).not.toContain('Acme Retail');
    };

    named(
      JSON.stringify(
        body<unknown>(await fr(`/v1/stock/by-code/${bottle}/places`)),
      ),
    );
    named(JSON.stringify(body<unknown>(await fr('/v1/stock/by-lot'))));
    named((await fr('/v1/stock/by-lot/export')).text);
    named(
      JSON.stringify(body<unknown>(await fr(`/v1/stock/lots/${lotId}/trace`))),
    );

    const [{ product_id: productId }] = (
      await db.execute<{ product_id: string }>(
        sql`select product_id from product_variants where id = ${w.vitamin}::uuid`,
      )
    ).rows;
    named(
      JSON.stringify(
        body<unknown>(
          await fr(
            `/v1/products/${productId}/variants/${w.vitamin}/lot-tracking`,
          ),
        ),
      ),
    );
  });

  it('names a holder’s place in a refusal by whom it stands for, our own people in the refusal’s language and a partner by its name today (review 57, 2nd 28)', async () => {
    const w = await world();
    const ours = await lendToHolder(app, w.org, {
      variantId: w.vitamin,
      fromLocationId: w.main,
      quantity: '1',
      partnerId: null,
    });
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ name: 'Acme Wholesale' })
      .expect(204);
    const named = (locationId: string) =>
      runInTenantContext(
        { userId: w.org.userId, organizationId: w.org.organizationId },
        () =>
          app
            .get(TenantDb)
            .transaction((tx, organizationId) =>
              placeInRefusal(tx, organizationId, locationId),
            ),
      );

    expect(await named(w.held)).toBe('Acme Wholesale');
    const own = await named(ours);
    expect(typeof own === 'string' ? own : translate(own, 'fr-CA')).toBe(
      'Notre personnel',
    );
    expect(await named(w.main)).toBe('Main');
  });

  it('refuses Ship, Ship out and a sample from it in its own words, never “Move it to an available location first” (F55)', async () => {
    const w = await world();
    const order = body<{ order: { id: string; lines: { id: string }[] } }>(
      await w.org.agent
        .post('/v1/orders')
        .send({
          partnerId: w.acme,
          direction: 'sale',
          lines: [
            {
              variantId: w.vitamin,
              quantityOrdered: '2',
              unitPrice: '10',
              currency: 'CAD',
            },
          ],
        })
        .expect(201),
    ).order;
    await w.org.agent
      .patch(`/v1/orders/${order.id}`)
      .send({ status: 'confirmed' })
      .expect(204);

    const refusals = [
      await w.org.agent.post(`/v1/orders/${order.id}/shipments`).send({
        fromLocationId: w.held,
        lines: [{ lineId: order.lines[0].id, quantity: '2' }],
      }),
      await w.org.agent.post('/v1/stock/movements').send({
        variantId: w.vitamin,
        fromLocationId: w.held,
        quantity: '1',
        reason: 'shipment',
      }),
      await w.org.agent.post('/v1/stock/movements').send({
        variantId: w.vitamin,
        fromLocationId: w.held,
        quantity: '1',
        reason: 'sample',
        recipientPartnerId: w.acme,
      }),
    ];
    for (const res of refusals) {
      expect(res.status).toBe(409);
      expect(message(res)).toBe(
        said('en', 'locations.holder.movesByRecord', {
          holder: 'Acme Retail',
        }),
      );
      expect(message(res)).not.toBe(
        said('en', 'stock.nameHoldsStockSending', { name: 'Acme Retail' }),
      );
    }
  });

  it('lets Start tracking lots put the goods there into the start lot, where they are (S2a)', async () => {
    const w = await world();
    const { rows } = await db.execute<{ product_id: string }>(
      sql`select product_id from product_variants where id = ${w.vitamin}::uuid`,
    );
    await w.org.agent
      .post(
        `/v1/products/${rows[0].product_id}/variants/${w.vitamin}/lot-tracking`,
      )
      .send({ expiry: 'unknown' })
      .expect(201);

    const { rows: piles } = await db.execute<{
      location_id: string;
      quantity: string;
      lotted: boolean;
    }>(sql`
      select location_id, quantity::text, lot_id is not null as lotted
      from stock_levels
      where variant_id = ${w.vitamin}::uuid and quantity > 0
      order by stock_levels.quantity
    `);
    expect(piles).toEqual([
      { location_id: w.held, quantity: '4.0000', lotted: true },
      { location_id: w.main, quantity: '16.0000', lotted: true },
    ]);
  });

  it('counts its stock as lent, a part of not usable of its own, never at a place not available (D3a)', async () => {
    const w = await world();
    const quarantine = await createLocation(w.org.agent, {
      type: 'site',
      name: 'Quarantine',
    });
    await w.org.agent
      .patch(`/v1/locations/${quarantine}`)
      .send({ isAvailable: false })
      .expect(204);
    await w.org.agent
      .post('/v1/stock/movements')
      .send({
        variantId: w.vitamin,
        fromLocationId: w.main,
        toLocationId: quarantine,
        quantity: '1',
        reason: 'transfer',
      })
      .expect(201);

    const [row] = body<{
      entries: {
        variantId: string;
        onHand: string;
        usable: string;
        notUsable: string;
        unavailable: string;
        lent: string;
        free: string;
      }[];
    }>(await w.org.agent.get('/v1/stock/by-code').expect(200)).entries;
    expect(row).toMatchObject({
      variantId: w.vitamin,
      onHand: '20.0000',
      usable: '15.0000',
      notUsable: '5.0000',
      unavailable: '1.0000',
      lent: '4.0000',
      free: '15.0000',
    });
  });

  /**
   * A lot partly lent (review 1): a holder's place is not available, as a
   * shelf set apart is, but nothing of it is ours to send. Ship back
   * neither lists nor proposes its pile, and a return's lot lists only our
   * own shelves, so a ship back sent with no places leaves from Main.
   */
  it('never proposes or lists a holder’s pile for a ship back to a supplier, so one sent with no places leaves from our own shelf (review 1)', async () => {
    const w = await world();
    const syrup = await createVariant(w.org.agent, {
      type: 'good',
      name: 'Elderberry syrup',
      variant: { sku: 'ELD-250', tracksLots: true },
    });
    const bought = await receivedPurchase(w.org.agent, w.acme, w.main, [
      { variantId: syrup, quantity: '10', lot: 'ELD-A' },
    ]);
    const { rows: lot } = await db.execute<{ id: string }>(
      sql`select id from lots where variant_id = ${syrup}::uuid`,
    );
    await lendToHolder(app, w.org, {
      variantId: syrup,
      lotId: lot[0].id,
      fromLocationId: w.main,
      quantity: '3',
      partnerId: w.acme,
    });

    const returnable = body<{
      purchase: {
        lines: { lots: { places: { locationId: string }[] }[] }[];
      };
    }>(
      await w.org.agent
        .get(`/v1/supplier-returns/returnable/${bought.id}`)
        .expect(200),
    ).purchase;
    expect(
      returnable.lines[0].lots[0].places.map((place) => place.locationId),
    ).toEqual([w.main]);

    const sr = body<{ supplierReturn: { id: string } }>(
      await w.org.agent
        .post('/v1/supplier-returns')
        .send({
          orderId: bought.id,
          lines: [
            {
              variantId: syrup,
              reason: 'damaged',
              answerWanted: 'credit',
              lots: [{ lotId: lot[0].id, quantity: '5' }],
            },
          ],
        })
        .expect(201),
    ).supplierReturn;
    const plan = body<{
      shipBack: {
        places: { locationId: string; quantity: string }[];
        needs: { onHand: string; short: boolean }[];
      };
    }>(
      await w.org.agent
        .get(`/v1/supplier-returns/${sr.id}/ship-back`)
        .expect(200),
    ).shipBack;
    expect(
      plan.places.map((place) => [place.locationId, place.quantity]),
    ).toEqual([[w.main, '5.0000']]);
    // What is on hand to send is ours: the 3 lent are not.
    expect(plan.needs).toMatchObject([{ onHand: '7.0000', short: false }]);

    await w.org.agent
      .post(`/v1/supplier-returns/${sr.id}/ship-back`)
      .send({})
      .expect(200);
    const { rows: piles } = await db.execute<{
      location_id: string;
      quantity: string;
    }>(sql`
      select location_id, quantity::text
      from stock_levels
      where variant_id = ${syrup}::uuid and quantity > 0
      order by stock_levels.quantity
    `);
    expect(piles).toEqual([
      { location_id: w.main, quantity: '2.0000' },
      { location_id: w.held, quantity: '3.0000' },
    ]);
  });

  /**
   * A site of our own (S3a): a holder's place is a site of no building of
   * ours, so an organization with one site keeps that site as every
   * document's default once goods are lent, to a partner and to our own
   * people. The Send back to's sale ships from a zone at the top of the
   * tree, which no site is above, so the RMA takes the one site.
   */
  it('keeps the one site of our own as New order’s Deliver to, a new RMA’s Send back to and a supplier return paper’s, once goods are lent (S3a)', async () => {
    const w = await world();
    await lendToHolder(app, w.org, {
      variantId: w.vitamin,
      fromLocationId: w.main,
      quantity: '1',
      partnerId: null,
    });

    // New order's Deliver to, and its duplicate's.
    const purchase = body<{ order: { id: string } }>(
      await w.org.agent
        .post('/v1/orders')
        .send({
          partnerId: w.acme,
          direction: 'purchase',
          lines: [{ variantId: w.vitamin, quantityOrdered: '5' }],
        })
        .expect(201),
    ).order;
    const deliverTo = async (orderId: string) =>
      body<{ deliverTo: { id: string; name: string } | null }>(
        await w.org.agent.get(`/v1/orders/${orderId}`).expect(200),
      ).deliverTo;
    expect(await deliverTo(purchase.id)).toEqual({ id: w.main, name: 'Main' });
    const copy = body<{ order: { id: string } }>(
      await w.org.agent
        .post(`/v1/orders/${purchase.id}/duplicate`)
        .send({})
        .expect(201),
    ).order;
    expect(await deliverTo(copy.id)).toEqual({ id: w.main, name: 'Main' });

    // A new RMA's Send back to, for goods shipped from no site.
    const dock = await createLocation(w.org.agent, {
      type: 'zone',
      name: 'Dock',
    });
    await w.org.agent
      .post('/v1/stock/movements')
      .send({
        variantId: w.vitamin,
        toLocationId: dock,
        quantity: '10',
        reason: 'receipt',
      })
      .expect(201);
    const sale = body<{ order: { id: string; lines: { id: string }[] } }>(
      await w.org.agent
        .post('/v1/orders')
        .send({
          partnerId: w.acme,
          direction: 'sale',
          lines: [
            {
              variantId: w.vitamin,
              quantityOrdered: '3',
              unitPrice: '12.5',
              currency: 'CAD',
            },
          ],
        })
        .expect(201),
    ).order;
    await w.org.agent
      .patch(`/v1/orders/${sale.id}`)
      .send({ status: 'confirmed' })
      .expect(204);
    await w.org.agent
      .post(`/v1/orders/${sale.id}/shipments`)
      .send({
        fromLocationId: dock,
        lines: [{ lineId: sale.lines[0].id, quantity: '3' }],
      })
      .expect(201);
    const rma = body<{
      returnAuthorization: { sendBackTo: { id: string; name: string } | null };
    }>(
      await w.org.agent
        .post('/v1/return-authorizations')
        .send({
          orderId: sale.id,
          reason: 'One bottle arrived cracked',
          lines: [
            { lineId: sale.lines[0].id, quantity: '1', resolution: 'credit' },
          ],
        })
        .expect(201),
    ).returnAuthorization;
    expect(rma.sendBackTo).toEqual({ id: w.main, name: 'Main' });

    // A supplier return's paper, open, before anything leaves.
    const bought = await receivedPurchase(w.org.agent, w.acme, w.main, [
      { variantId: w.vitamin, quantity: '6' },
    ]);
    const sr = body<{ supplierReturn: { id: string } }>(
      await w.org.agent
        .post('/v1/supplier-returns')
        .send({
          orderId: bought.id,
          lines: [
            {
              variantId: w.vitamin,
              quantity: '2',
              reason: 'damaged',
              answerWanted: 'credit',
            },
          ],
        })
        .expect(201),
    ).supplierReturn;
    const paper = await runInTenantContext(
      { userId: w.org.userId, organizationId: w.org.organizationId },
      () => app.get(SupplierReturnPrintService).read(sr.id),
    );
    expect(paper.shipFrom?.name).toBe('Main');
  });

  // Getting started's location step (F4): a holder's place is made by a
  // lent record, not added by anyone setting up.
  it('ticks Getting started’s location step for a place of our own, never for a holder’s place alone (S3a, F4)', async () => {
    const org = await registerOrganization(app, 'alpha');
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    await holderPlaceOf(app, org, acme);
    await holderPlaceOf(app, org, null);
    const location = async () =>
      body<{ gettingStarted: { steps: { location: boolean } } }>(
        await org.agent.get('/v1/home').expect(200),
      ).gettingStarted.steps.location;

    expect(await location()).toBe(false);

    await createLocation(org.agent, { type: 'site', name: 'Main' });
    expect(await location()).toBe(true);
  });
});
