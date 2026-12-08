import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { addresses, contacts, orders, partners } from '../src/database/schema';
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
import { item as newItem, order as newOrder } from './utils/reorder-world';
import { authedAgent } from './utils/request';
import { resetDatabase } from './utils/reset-db';

interface PartnerResponse {
  id: string;
  name: string;
  code: string | null;
  taxId: string | null;
  isActive: boolean;
  isCustomer: boolean;
  isSupplier: boolean;
  countsAsCustomer: boolean;
  countsAsSupplier: boolean;
}

/**
 * One table for customers and suppliers (ADR-026), so most of what is worth
 * asserting here is about what the table does *not* enforce: names collide
 * freely, codes do not, and a partner's two marks, Customer and Supplier,
 * put it first in a list and refuse nothing (ADR-026's amendment for #818).
 */
describe('Partners (e2e)', () => {
  let app: INestApplication;
  let db: Database;

  const partner = {
    name: 'Acme Supplies',
    code: 'ACME-01',
    taxId: 'GB123456789',
  };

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

  describe('POST /v1/partners', () => {
    it('creates a partner marked a customer, a supplier, both or neither', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      /**
       * Each mark is false until ticked, so a partner added as before, with
       * neither sent, is marked neither and known by its orders alone. One
       * firm is often both, which is why there is one table (ADR-026).
       */
      const sent = [
        { name: 'Left Out Ltd' },
        { name: 'Customer Ltd', isCustomer: true },
        { name: 'Supplier Ltd', isSupplier: true },
        { name: 'Both Ltd', isCustomer: true, isSupplier: true },
        { name: 'Neither Ltd', isCustomer: false, isSupplier: false },
      ];
      const marked = (one: (typeof sent)[number]) => ({
        name: one.name,
        isCustomer: 'isCustomer' in one ? one.isCustomer : false,
        isSupplier: 'isSupplier' in one ? one.isSupplier : false,
      });

      for (const one of sent) {
        const created = body<{ partner: PartnerResponse }>(
          await alpha.agent.post('/v1/partners').send(one).expect(201),
        ).partner;
        expect(created).toMatchObject(marked(one));

        // The detail sends them as the envelope did.
        const detail = await alpha.agent
          .get(`/v1/partners/${created.id}`)
          .expect(200);
        expect(body<PartnerResponse>(detail)).toMatchObject(marked(one));
      }

      // And the list, which the pickers read.
      const byName = (a: { name: string }, b: { name: string }) =>
        a.name.localeCompare(b.name);
      const list = body<PartnerResponse[]>(
        await alpha.agent.get('/v1/partners').expect(200),
      );
      expect(
        list
          .map(({ name, isCustomer, isSupplier }) => ({
            name,
            isCustomer,
            isSupplier,
          }))
          .sort(byName),
      ).toEqual(sent.map(marked).sort(byName));
    });

    // IsOptional would let a null through to the NOT NULL column as a 500.
    it('refuses a mark sent as null, or as anything but true or false, with a 400', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      for (const mark of [
        { isCustomer: null },
        { isSupplier: null },
        { isCustomer: 'yes' },
        { isSupplier: 1 },
      ]) {
        await alpha.agent
          .post('/v1/partners')
          .send({ ...partner, ...mark })
          .expect(400);
      }
      expect(await db.select().from(partners)).toHaveLength(0);

      const created = body<{ partner: PartnerResponse }>(
        await alpha.agent
          .post('/v1/partners')
          .send({ ...partner, isCustomer: true })
          .expect(201),
      ).partner;
      for (const mark of [{ isCustomer: null }, { isSupplier: null }]) {
        await alpha.agent
          .patch(`/v1/partners/${created.id}`)
          .send(mark)
          .expect(400);
      }

      const [row] = await db.select().from(partners);
      expect(row).toMatchObject({ isCustomer: true, isSupplier: false });
    });

    it('creates a partner with no code at all', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      await alpha.agent
        .post('/v1/partners')
        .send({ name: 'Phoned In Ltd' })
        .expect(201);

      // Optional, and the unique index is partial — partners without a code
      // are simply not in it, so any number of them can exist.
      await alpha.agent
        .post('/v1/partners')
        .send({ name: 'Also Phoned In' })
        .expect(201);

      expect(await db.select().from(partners)).toHaveLength(2);
    });

    it('allows two partners to share a name', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      await alpha.agent
        .post('/v1/partners')
        .send({ name: 'Acme Supplies', code: 'ACME-LONDON' })
        .expect(201);

      /**
       * Two branches of one company are two partners, and a rebrand mid-year
       * leaves two rows with one name. Refusing this pushes someone into typing
       * "Acme (2)", which is worse than the duplicate.
       */
      await alpha.agent
        .post('/v1/partners')
        .send({ name: 'Acme Supplies', code: 'ACME-LEEDS' })
        .expect(201);

      expect(await db.select().from(partners)).toHaveLength(2);
    });

    it('rejects a duplicate code and names it', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await alpha.agent.post('/v1/partners').send(partner).expect(201);

      const res = await alpha.agent
        .post('/v1/partners')
        .send({ ...partner, name: 'Acme Again' })
        .expect(409);

      // Naming the code tells the caller whether they meant the existing
      // partner or have a collision in their own numbering.
      expect(JSON.stringify(res.body)).toContain('ACME-01');
      expect(await db.select().from(partners)).toHaveLength(1);
    });

    it('allows the same code in another organization', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');

      await alpha.agent.post('/v1/partners').send(partner).expect(201);

      // Per organization, never globally — rejecting this would reveal that
      // another tenant exists.
      await beta.agent.post('/v1/partners').send(partner).expect(201);

      expect(await db.select().from(partners)).toHaveLength(2);
    });

    it('rejects a blank name', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      await alpha.agent.post('/v1/partners').send({ name: '   ' }).expect(400);
    });

    it('refuses a Viewer, which lacks partners.create', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const viewer = await addViewer(app, alpha, 'viewer@alpha.example.com');

      await viewer.post('/v1/partners').send(partner).expect(403);
      await viewer
        .post('/v1/partners')
        .send({ ...partner, isCustomer: true, isSupplier: true })
        .expect(403);
      expect(await db.select().from(partners)).toHaveLength(0);
    });

    it('requires a session', async () => {
      await authedAgent(app).post('/v1/partners').send(partner).expect(401);
    });
  });

  describe('GET /v1/partners', () => {
    it('does not show another organization partners', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');

      await beta.agent.post('/v1/partners').send(partner).expect(201);

      const res = await alpha.agent.get('/v1/partners').expect(200);
      expect(body<PartnerResponse[]>(res)).toHaveLength(0);
      expect(await db.select().from(partners)).toHaveLength(1);
    });

    it('includes retired partners', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      const created = body<{ partner: PartnerResponse }>(
        await alpha.agent.post('/v1/partners').send(partner).expect(201),
      ).partner;

      await alpha.agent
        .patch(`/v1/partners/${created.id}`)
        .send({ isActive: false })
        .expect(204);

      /**
       * The screen reading this is a directory, and a name that vanished is
       * harder to explain than one shown as inactive. The order form filters
       * them out instead — that is where an inactive partner is a mistake.
       */
      const res = await alpha.agent.get('/v1/partners').expect(200);
      const rows = body<PartnerResponse[]>(res);

      expect(rows).toHaveLength(1);
      expect(rows[0].isActive).toBe(false);
    });

    it('is readable by a Viewer, which holds partners.view', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await alpha.agent.post('/v1/partners').send(partner).expect(201);
      const viewer = await addViewer(app, alpha, 'viewer@alpha.example.com');

      const res = await viewer.get('/v1/partners').expect(200);
      expect(body<PartnerResponse[]>(res)).toHaveLength(1);
    });
  });

  /**
   * What a partner counts as (ADR-026's amendment for #818, R5): its mark,
   * or an order confirmed or fulfilled now, or a run not cancelled, the
   * one rule in partner-kinds that the list, the detail, the filter and the
   * export ask, each by what its reader may see.
   */
  describe('what a partner counts as', () => {
    type Agent = Awaited<ReturnType<typeof registerOrganization>>['agent'];
    type Status = 'draft' | 'confirmed' | 'fulfilled' | 'cancelled';

    /**
     * An order of one line to a partner, taken to its status as a person
     * takes it: confirmed, then fulfilled or cancelled. Made by the world's
     * `order`, priced as confirming a sale asks; a sample, which takes no
     * price, by hand.
     */
    async function anOrder(
      agent: Agent,
      partnerId: string,
      variantId: string,
      direction: 'sale' | 'purchase',
      status: Status,
      isSample = false,
    ): Promise<string> {
      const id = isSample
        ? body<{ order: { id: string } }>(
            await agent
              .post('/v1/orders')
              .send({
                partnerId,
                direction,
                isSample,
                lines: [{ variantId, quantityOrdered: '1' }],
              })
              .expect(201),
          ).order.id
        : (
            await newOrder(agent, direction, partnerId, variantId, '1', {
              draft: true,
            })
          ).id;
      const steps: Record<Status, string[]> = {
        draft: [],
        confirmed: ['confirmed'],
        fulfilled: ['confirmed', 'fulfilled'],
        cancelled: ['confirmed', 'cancelled'],
      };
      for (const next of steps[status]) {
        await agent
          .patch(`/v1/orders/${id}`)
          .send({ status: next })
          .expect(204);
      }
      return id;
    }

    /** A run planned with a partner as its contract manufacturer. */
    async function aRun(
      agent: Agent,
      partnerId: string,
      cancelled = false,
    ): Promise<void> {
      const [locationId, outputVariantId] = await Promise.all([
        createLocation(agent, {
          type: 'site',
          name: `Plant ${partnerId}`,
          code: `P-${partnerId.slice(-8)}`,
        }),
        createVariant(agent, {
          type: 'good',
          name: 'Made for us',
          variant: { sku: `MADE-${partnerId.slice(-8)}`, tracksLots: false },
        }),
      ]);
      const { productionOrder } = body<{ productionOrder: { id: string } }>(
        await agent
          .post('/v1/production-orders')
          .send({
            outputVariantId,
            locationId,
            partnerId,
            quantityPlanned: '100',
          })
          .expect(201),
      );
      if (cancelled) {
        await agent
          .post(`/v1/production-orders/${productionOrder.id}/cancel`)
          .send({ reason: 'Planned by mistake' })
          .expect(200);
      }
    }

    /** What each partner counts as, by name: what a list's labels say. */
    function kindOf(partner: PartnerResponse): string {
      if (partner.countsAsCustomer && partner.countsAsSupplier) return 'both';
      if (partner.countsAsCustomer) return 'customer';
      return partner.countsAsSupplier ? 'supplier' : 'neither';
    }

    async function kinds(agent: Agent, query = '') {
      const list = body<PartnerResponse[]>(
        await agent.get(`/v1/partners${query}`).expect(200),
      );
      return Object.fromEntries(list.map((one) => [one.name, kindOf(one)]));
    }

    it('counts a customer by its mark, or by a sale confirmed or fulfilled now, a sample among them', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const { agent } = alpha;
      const item = await newItem(agent, 'FOCUS-60');
      const named = (name: string, marks = {}) =>
        createPartner(agent, { name, ...marks });

      await named('Marked', { isCustomer: true });
      const draft = await named('Draft Alone');
      const confirmed = await named('Confirmed Sale');
      const fulfilled = await named('Fulfilled Sale');
      const sample = await named('Sample Sent');
      const cancelled = await named('Cancelled Since');
      await named('Nothing Yet');

      await anOrder(agent, draft, item, 'sale', 'draft');
      await anOrder(agent, confirmed, item, 'sale', 'confirmed');
      await anOrder(agent, fulfilled, item, 'sale', 'fulfilled');
      await anOrder(agent, sample, item, 'sale', 'confirmed', true);
      await anOrder(agent, cancelled, item, 'sale', 'cancelled');

      // A sale makes a customer and never a supplier.
      expect(await kinds(agent)).toEqual({
        Marked: 'customer',
        'Draft Alone': 'neither',
        'Confirmed Sale': 'customer',
        'Fulfilled Sale': 'customer',
        'Sample Sent': 'customer',
        'Cancelled Since': 'neither',
        'Nothing Yet': 'neither',
      });
    });

    it('stops counting an order once it is cancelled', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const { agent } = alpha;
      const item = await newItem(agent, 'FOCUS-60');
      const mistaken = await createPartner(agent, { name: 'Wrong Partner' });
      const order = await anOrder(agent, mistaken, item, 'sale', 'confirmed');

      expect(await kinds(agent)).toEqual({ 'Wrong Partner': 'customer' });

      await agent
        .patch(`/v1/orders/${order}`)
        .send({ status: 'cancelled' })
        .expect(204);
      expect(await kinds(agent)).toEqual({ 'Wrong Partner': 'neither' });
    });

    it('counts a supplier by its mark, or by a purchase confirmed or fulfilled now', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const { agent } = alpha;
      const item = await newItem(agent, 'FOCUS-60');
      const named = (name: string, marks = {}) =>
        createPartner(agent, { name, ...marks });

      await named('Marked', { isSupplier: true });
      const draft = await named('Draft Alone');
      const confirmed = await named('Confirmed Purchase');
      const fulfilled = await named('Fulfilled Purchase');
      const cancelled = await named('Cancelled Since');

      await anOrder(agent, draft, item, 'purchase', 'draft');
      await anOrder(agent, confirmed, item, 'purchase', 'confirmed');
      await anOrder(agent, fulfilled, item, 'purchase', 'fulfilled');
      await anOrder(agent, cancelled, item, 'purchase', 'cancelled');

      expect(await kinds(agent)).toEqual({
        Marked: 'supplier',
        'Draft Alone': 'neither',
        'Confirmed Purchase': 'supplier',
        'Fulfilled Purchase': 'supplier',
        'Cancelled Since': 'neither',
      });
    });

    // A run counts from the day it is planned, where an order counts only
    // once confirmed: R5 says a run not cancelled.
    it('counts a supplier named by a run not cancelled, a planned one among them', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const { agent } = alpha;
      const planned = await createPartner(agent, { name: 'Co-packer' });
      const dropped = await createPartner(agent, { name: 'Dropped Maker' });

      await aRun(agent, planned);
      await aRun(agent, dropped, true);

      expect(await kinds(agent)).toEqual({
        'Co-packer': 'supplier',
        'Dropped Maker': 'neither',
      });
    });

    it('counts a partner both ways when it is both, and the detail says as the list does', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const { agent } = alpha;
      const item = await newItem(agent, 'FOCUS-60');
      const traded = await createPartner(agent, { name: 'Both By Orders' });
      const marked = await createPartner(agent, {
        name: 'Both By Marks',
        isCustomer: true,
        isSupplier: true,
      });
      const mixed = await createPartner(agent, {
        name: 'Marked Customer, Supplies Us',
        isCustomer: true,
      });

      await anOrder(agent, traded, item, 'sale', 'confirmed');
      await anOrder(agent, traded, item, 'purchase', 'fulfilled');
      await anOrder(agent, mixed, item, 'purchase', 'confirmed');

      expect(await kinds(agent)).toEqual({
        'Both By Orders': 'both',
        'Both By Marks': 'both',
        'Marked Customer, Supplies Us': 'both',
      });
      for (const id of [traded, marked, mixed]) {
        const detail = body<PartnerResponse>(
          await agent.get(`/v1/partners/${id}`).expect(200),
        );
        expect(kindOf(detail)).toBe('both');
        // Counting changes no mark.
        expect(detail.isCustomer).toBe(id !== traded);
        expect(detail.isSupplier).toBe(id === marked);
      }
    });

    // Each subquery names the organization: an order of another one counts
    // for nothing here, even where its row names this partner, which no
    // route allows and only the database can write.
    it('never counts another organization’s orders', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const ours = await createPartner(alpha.agent, { name: 'Northside' });
      const theirs = await createPartner(beta.agent, { name: 'Northside' });
      const order = await anOrder(
        beta.agent,
        theirs,
        await newItem(beta.agent, 'FOCUS-60'),
        'sale',
        'confirmed',
      );

      expect(await kinds(alpha.agent)).toEqual({ Northside: 'neither' });
      expect(await kinds(beta.agent)).toEqual({ Northside: 'customer' });

      await db
        .update(orders)
        .set({ partnerId: ours })
        .where(eq(orders.id, order));
      expect(await kinds(alpha.agent)).toEqual({ Northside: 'neither' });
      expect(await kinds(alpha.agent, '?kind=customer')).toEqual({});
    });

    // Orders only to whoever may see them: the orders' part with
    // orders.view, the runs' with production.view; without them, the marks
    // alone, in the list, the detail, the filter and the export alike.
    it('sends the marks alone to a reader without orders.view, and no run’s part without production.view', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const { agent } = alpha;
      const item = await newItem(agent, 'FOCUS-60');
      await createPartner(agent, { name: 'Marked Customer', isCustomer: true });
      const buyer = await createPartner(agent, { name: 'Buys From Us' });
      const maker = await createPartner(agent, { name: 'Makes For Us' });
      await anOrder(agent, buyer, item, 'sale', 'confirmed');
      await aRun(agent, maker);

      const reader = async (name: string, keys: string[]) => {
        await customRole(app, alpha.organizationId, name, keys);
        return addMember(app, alpha, `${name}@alpha.example.com`, name);
      };
      const directory = await reader('directory', ['partners.view']);
      const sales = await reader('sales', ['partners.view', 'orders.view']);
      const plant = await reader('plant', ['partners.view', 'production.view']);

      expect(await kinds(agent)).toEqual({
        'Marked Customer': 'customer',
        'Buys From Us': 'customer',
        'Makes For Us': 'supplier',
      });
      expect(await kinds(directory)).toEqual({
        'Marked Customer': 'customer',
        'Buys From Us': 'neither',
        'Makes For Us': 'neither',
      });
      expect(await kinds(sales)).toEqual({
        'Marked Customer': 'customer',
        'Buys From Us': 'customer',
        'Makes For Us': 'neither',
      });
      expect(await kinds(plant)).toEqual({
        'Marked Customer': 'customer',
        'Buys From Us': 'neither',
        'Makes For Us': 'supplier',
      });

      // The detail, the filter and the export by the same sight.
      const detail = body<PartnerResponse>(
        await directory.get(`/v1/partners/${buyer}`).expect(200),
      );
      expect(kindOf(detail)).toBe('neither');
      expect(await kinds(directory, '?kind=customer')).toEqual({
        'Marked Customer': 'customer',
      });
      expect(await kinds(sales, '?kind=supplier')).toEqual({});
      const file = await directory
        .get('/v1/partners/export?kind=customer')
        .expect(200);
      expect(file.text).toContain('Marked Customer');
      expect(file.text).not.toContain('Buys From Us');

      // The file's Customer and Supplier columns by the same sight: only a
      // reader who may see orders is told a sale makes Buys From Us one.
      const columnsOf = async (reader: typeof directory) =>
        (await reader.get('/v1/partners/export').expect(200)).text
          .split('\r\n')
          .find((line) => line.startsWith('Buys From Us,'))
          ?.split(',')
          .slice(3, 5);
      expect(await columnsOf(directory)).toEqual(['No', 'No']);
      expect(await columnsOf(sales)).toEqual(['Yes', 'No']);
    });

    it('narrows the list to the customers or the suppliers by the same rule, hiding no one without it', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const { agent } = alpha;
      const item = await newItem(agent, 'FOCUS-60');
      await createPartner(agent, { name: 'Marked Customer', isCustomer: true });
      await createPartner(agent, { name: 'Marked Supplier', isSupplier: true });
      const both = await createPartner(agent, {
        name: 'Both',
        isCustomer: true,
      });
      const draft = await createPartner(agent, { name: 'Draft Alone' });
      await anOrder(agent, both, item, 'purchase', 'confirmed');
      await anOrder(agent, draft, item, 'sale', 'draft');

      expect(Object.keys(await kinds(agent, '?kind=customer'))).toEqual([
        'Both',
        'Marked Customer',
      ]);
      expect(Object.keys(await kinds(agent, '?kind=supplier'))).toEqual([
        'Both',
        'Marked Supplier',
      ]);
      // Without a kind, everyone, the unmarked and untraded among them.
      expect(Object.keys(await kinds(agent))).toEqual([
        'Both',
        'Draft Alone',
        'Marked Customer',
        'Marked Supplier',
      ]);

      for (const kind of ['both', 'customers', '']) {
        await agent.get(`/v1/partners?kind=${kind}`).expect(400);
      }
    });
  });

  describe('PATCH /v1/partners/:id', () => {
    it('retires without deleting', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      const created = body<{ partner: PartnerResponse }>(
        await alpha.agent.post('/v1/partners').send(partner).expect(201),
      ).partner;

      await alpha.agent
        .patch(`/v1/partners/${created.id}`)
        .send({ isActive: false })
        .expect(204);

      // The row survives. A partner referenced by an order cannot be removed
      // without inventing gaps in the history the order exists to record, and
      // there is no partners.delete permission for the same reason.
      const [row] = await db.select().from(partners);
      expect(row.isActive).toBe(false);
    });

    it('refuses a partner in another organization', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');

      const created = body<{ partner: PartnerResponse }>(
        await beta.agent.post('/v1/partners').send(partner).expect(201),
      ).partner;

      // Scoped, so it is not found rather than forbidden — a 403 would confirm
      // the id exists somewhere. Its page reads it by hand, by the
      // organization, where it read through TenantDb before (review 48).
      await alpha.agent.get(`/v1/partners/${created.id}`).expect(404);
      await alpha.agent
        .patch(`/v1/partners/${created.id}`)
        .send({ name: 'Hijacked' })
        .expect(404);
      await alpha.agent
        .patch(`/v1/partners/${created.id}`)
        .send({ isCustomer: true, isSupplier: true })
        .expect(404);

      const [row] = await db.select().from(partners);
      expect(row).toMatchObject({
        name: 'Acme Supplies',
        isCustomer: false,
        isSupplier: false,
      });
    });

    // IsOptional let a null through to the NOT NULL column, which refused
    // it as a 500 (#307's 29); a 400 says which field is wrong.
    it('refuses a null name or in use with a 400 naming it, changing nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      const created = body<{ partner: PartnerResponse }>(
        await alpha.agent.post('/v1/partners').send(partner).expect(201),
      ).partner;

      for (const field of ['name', 'isActive']) {
        const res = await alpha.agent
          .patch(`/v1/partners/${created.id}`)
          .send({ [field]: null })
          .expect(400);
        expect(JSON.stringify(res.body)).toContain(field);
      }

      const [row] = await db.select().from(partners);
      expect(row).toMatchObject({ name: 'Acme Supplies', isActive: true });
    });

    // Edit sends a field it emptied as null, which clears it (#307's 2):
    // the three are nullable, so IsOptional takes null, and the partial
    // unique index leaves any number of partners without a code.
    it('empties a code, a tax ID or notes sent as null', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      const created = body<{ partner: PartnerResponse }>(
        await alpha.agent
          .post('/v1/partners')
          .send({ ...partner, notes: 'Deliveries before noon.' })
          .expect(201),
      ).partner;

      await alpha.agent
        .patch(`/v1/partners/${created.id}`)
        .send({ code: null, taxId: null, notes: null })
        .expect(204);

      const [row] = await db.select().from(partners);
      expect(row).toMatchObject({
        name: 'Acme Supplies',
        code: null,
        taxId: null,
        notes: null,
      });
      const read = body<PartnerResponse>(
        await alpha.agent.get(`/v1/partners/${created.id}`).expect(200),
      );
      expect(read).toMatchObject({ code: null, taxId: null });
    });

    it('sets and clears a mark, and History says which, from and to', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      const created = body<{ partner: PartnerResponse }>(
        await alpha.agent.post('/v1/partners').send(partner).expect(201),
      ).partner;
      const marks = async () =>
        body<PartnerResponse>(
          await alpha.agent.get(`/v1/partners/${created.id}`).expect(200),
        );

      await alpha.agent
        .patch(`/v1/partners/${created.id}`)
        .send({ isCustomer: true })
        .expect(204);
      expect(await marks()).toMatchObject({
        isCustomer: true,
        isSupplier: false,
      });

      await alpha.agent
        .patch(`/v1/partners/${created.id}`)
        .send({ isCustomer: false, isSupplier: true })
        .expect(204);
      expect(await marks()).toMatchObject({
        isCustomer: false,
        isSupplier: true,
      });

      // Edit sends both marks on every save: sent as they were, they are no
      // change to tell, and the rename is still recorded.
      await alpha.agent
        .patch(`/v1/partners/${created.id}`)
        .send({ name: 'Acme Renamed', isCustomer: false, isSupplier: true })
        .expect(204);
      // Left out, each stays as it is.
      await alpha.agent
        .patch(`/v1/partners/${created.id}`)
        .send({ code: 'ACME-02' })
        .expect(204);
      expect(await marks()).toMatchObject({
        isCustomer: false,
        isSupplier: true,
      });

      const history = await alpha.agent
        .get(`/v1/audit?action=partner.updated&resourceId=${created.id}`)
        .set('Accept-Language', 'zh-Hans')
        .expect(200);
      const [recoded, renamed, swapped, ticked] = body<{
        entries: {
          payload: unknown;
          details: unknown[];
        }[];
      }>(history).entries;

      expect(recoded.payload).toBeNull();
      expect(renamed.payload).toBeNull();
      expect(swapped.payload).toEqual({
        isCustomer: { from: true, to: false },
        isSupplier: { from: false, to: true },
      });
      expect(swapped.details).toMatchObject([
        { field: '客户', from: { text: '是' }, value: { text: '否' } },
        { field: '供应商', from: { text: '否' }, value: { text: '是' } },
      ]);
      expect(ticked.payload).toEqual({
        isCustomer: { from: false, to: true },
      });
    });

    it('keeps both marks as added in the created entry, Customer Yes and Supplier No', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      const created = body<{ partner: PartnerResponse }>(
        await alpha.agent
          .post('/v1/partners')
          .send({ ...partner, isCustomer: true })
          .expect(201),
      ).partner;

      const [entry] = body<{
        entries: { payload: unknown; details: unknown[] }[];
      }>(
        await alpha.agent
          .get(`/v1/audit?action=partner.created&resourceId=${created.id}`)
          .expect(200),
      ).entries;
      expect(entry.payload).toEqual({ isCustomer: true, isSupplier: false });
      expect(entry.details).toMatchObject([
        { field: 'Customer', value: { text: 'Yes' } },
        { field: 'Supplier', value: { text: 'No' } },
      ]);
    });

    it('refuses a code already used by another partner', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      await alpha.agent.post('/v1/partners').send(partner).expect(201);

      const second = body<{ partner: PartnerResponse }>(
        await alpha.agent
          .post('/v1/partners')
          .send({ name: 'Other Ltd', code: 'OTHER-01' })
          .expect(201),
      ).partner;

      await alpha.agent
        .patch(`/v1/partners/${second.id}`)
        .send({ code: 'ACME-01' })
        .expect(409);
    });

    it('refuses a Viewer, which lacks partners.update', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      const created = body<{ partner: PartnerResponse }>(
        await alpha.agent.post('/v1/partners').send(partner).expect(201),
      ).partner;

      const viewer = await addViewer(app, alpha, 'viewer@alpha.example.com');

      await viewer
        .patch(`/v1/partners/${created.id}`)
        .send({ isActive: false })
        .expect(403);
      await viewer
        .patch(`/v1/partners/${created.id}`)
        .send({ isCustomer: true })
        .expect(403);

      const [row] = await db.select().from(partners);
      expect(row).toMatchObject({ isActive: true, isCustomer: false });
    });
  });

  /**
   * Addresses and contacts hang off a partner through an exclusive arc
   * (ADR-028): one nullable foreign key per owner kind and a check that
   * exactly one is set. Almost everything worth asserting is about the two
   * rules the application cannot see — the partial unique index behind
   * is_default, and the fact that both children retire rather than delete.
   */
  describe('Partner addresses', () => {
    const address = {
      label: 'Head office',
      line1: '1 Example Way',
      city: 'Vancouver',
      region: 'BC',
      postalCode: 'V6B 1A1',
      country: 'CA',
    };

    async function createPartnerIn(
      org: Awaited<ReturnType<typeof registerOrganization>>,
    ) {
      return body<{ partner: PartnerResponse }>(
        await org.agent.post('/v1/partners').send(partner).expect(201),
      ).partner;
    }

    it('stores the country uppercased', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const created = await createPartnerIn(alpha);

      await alpha.agent
        .post(`/v1/partners/${created.id}/addresses`)
        .send({ ...address, country: 'ca' })
        .expect(201);

      /**
       * "ca" is unambiguous and refusing it would be pedantry, but storing
       * both spellings would make them two countries to every filter. The
       * transform runs before validation, so the @Matches on the uppercase
       * form never sees the original.
       */
      const [row] = await db.select().from(addresses);
      expect(row.country).toBe('CA');
    });

    it('demotes the previous default when a second one is set', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const created = await createPartnerIn(alpha);

      const first = body<{ address: { id: string } }>(
        await alpha.agent
          .post(`/v1/partners/${created.id}/addresses`)
          .send({ ...address, isDefault: true })
          .expect(201),
      ).address;

      /**
       * A partial unique index makes the second default a 23505, not an
       * overwrite — so the service demotes and inserts in one transaction.
       * Two statements would leave a window with no default at all, and a
       * failure between them would leave the partner with none.
       */
      await alpha.agent
        .post(`/v1/partners/${created.id}/addresses`)
        .send({ ...address, label: 'Warehouse', isDefault: true })
        .expect(201);

      const rows = await db.select().from(addresses);
      expect(rows.filter((row) => row.isDefault)).toHaveLength(1);
      expect(rows.find((row) => row.id === first.id)?.isDefault).toBe(false);
    });

    it('retires rather than deletes, and clears the default flag', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const created = await createPartnerIn(alpha);

      const first = body<{ address: { id: string } }>(
        await alpha.agent
          .post(`/v1/partners/${created.id}/addresses`)
          .send({ ...address, isDefault: true })
          .expect(201),
      ).address;

      // Another default has to exist first — see the refusal test below.
      await alpha.agent
        .post(`/v1/partners/${created.id}/addresses`)
        .send({ ...address, label: 'Warehouse', isDefault: true })
        .expect(201);

      await alpha.agent
        .delete(`/v1/partners/${created.id}/addresses/${first.id}`)
        .expect(204);

      /**
       * The row survives: an address deleted by accident has to be
       * recoverable, and "everywhere we have ever shipped" is a question
       * somebody eventually asks. is_default goes with it, because the index
       * counts a retired row and a stale flag would block the next default
       * with a 23505 nobody could explain.
       */
      const rows = await db.select().from(addresses);
      expect(rows).toHaveLength(2);

      const retired = rows.find((row) => row.id === first.id);
      expect(retired?.isActive).toBe(false);
      expect(retired?.isDefault).toBe(false);
    });

    it('refuses to retire the default while it is the only one', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const created = await createPartnerIn(alpha);

      const only = body<{ address: { id: string } }>(
        await alpha.agent
          .post(`/v1/partners/${created.id}/addresses`)
          .send({ ...address, isDefault: true })
          .expect(201),
      ).address;

      // Refused rather than silently promoting another: which address becomes
      // the default is a decision, and guessing it is how a partner ends up
      // shipping to a closed warehouse.
      await alpha.agent
        .delete(`/v1/partners/${created.id}/addresses/${only.id}`)
        .expect(400);

      const [row] = await db.select().from(addresses);
      expect(row.isActive).toBe(true);
    });

    // The same gap as a partner's name: each of these reached its NOT NULL
    // column as a 500 (#307's 29).
    it('refuses a null street line, country or flag with a 400 naming it, changing nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const created = await createPartnerIn(alpha);

      const made = body<{ address: { id: string } }>(
        await alpha.agent
          .post(`/v1/partners/${created.id}/addresses`)
          .send({ ...address, isBilling: true })
          .expect(201),
      ).address;

      for (const field of [
        'line1',
        'country',
        'isBilling',
        'isShipping',
        'isDefault',
      ]) {
        const res = await alpha.agent
          .patch(`/v1/partners/${created.id}/addresses/${made.id}`)
          .send({ [field]: null })
          .expect(400);
        expect(JSON.stringify(res.body)).toContain(field);
      }

      const [row] = await db.select().from(addresses);
      expect(row).toMatchObject({
        line1: address.line1,
        country: 'CA',
        isBilling: true,
        isShipping: false,
        isDefault: false,
      });
    });

    it('refuses an address reached through the wrong partner', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const owner = await createPartnerIn(alpha);

      const other = body<{ partner: PartnerResponse }>(
        await alpha.agent
          .post('/v1/partners')
          .send({ name: 'Unrelated Ltd', code: 'OTHER-99' })
          .expect(201),
      ).partner;

      const created = body<{ address: { id: string } }>(
        await alpha.agent
          .post(`/v1/partners/${owner.id}/addresses`)
          .send(address)
          .expect(201),
      ).address;

      /**
       * Same tenant, wrong owner. Scoping to the organization alone would let
       * this through, and the audit row would name a partner that had nothing
       * to do with the change.
       */
      await alpha.agent
        .patch(`/v1/partners/${other.id}/addresses/${created.id}`)
        .send({ city: 'Hijacked' })
        .expect(404);
    });

    it('does not reach a partner in another organization', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');

      const theirs = body<{ partner: PartnerResponse }>(
        await beta.agent.post('/v1/partners').send(partner).expect(201),
      ).partner;

      await alpha.agent
        .post(`/v1/partners/${theirs.id}/addresses`)
        .send(address)
        .expect(404);

      expect(await db.select().from(addresses)).toHaveLength(0);
    });

    it('embeds addresses and contacts in the partner detail', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const created = await createPartnerIn(alpha);

      await alpha.agent
        .post(`/v1/partners/${created.id}/addresses`)
        .send(address)
        .expect(201);

      await alpha.agent
        .post(`/v1/partners/${created.id}/contacts`)
        .send({ name: 'Dana Reed', email: 'dana@example.com' })
        .expect(201);

      // One request, because a detail view always wants all three. Three round
      // trips for one screen is the wrong shape at any scale.
      const res = await alpha.agent
        .get(`/v1/partners/${created.id}`)
        .expect(200);

      const detail = body<{
        addresses: unknown[];
        contacts: unknown[];
      }>(res);

      expect(detail.addresses).toHaveLength(1);
      expect(detail.contacts).toHaveLength(1);
    });

    it('refuses a Viewer, which lacks partners.update', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const created = await createPartnerIn(alpha);
      const viewer = await addViewer(app, alpha, 'viewer@alpha.example.com');

      // No partners.addresses.* keys exist: an address is part of the partner
      // record, so the partner's own permissions govern it.
      await viewer
        .post(`/v1/partners/${created.id}/addresses`)
        .send(address)
        .expect(403);

      await viewer.get(`/v1/partners/${created.id}`).expect(200);
    });
  });

  describe('Partner contacts', () => {
    const contact = { name: 'Dana Reed', email: 'dana@example.com' };

    async function createPartnerIn(
      org: Awaited<ReturnType<typeof registerOrganization>>,
    ) {
      return body<{ partner: PartnerResponse }>(
        await org.agent.post('/v1/partners').send(partner).expect(201),
      ).partner;
    }

    it('requires an email or a phone, and says so in the reader’s language', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const created = await createPartnerIn(alpha);
      const refused = {
        en: 'Give an email or a phone, so the contact can be reached',
        'fr-CA':
          'Indiquez une adresse courriel ou un numéro de téléphone pour qu’on puisse joindre cette personne',
        'zh-Hans': '请填写电子邮箱或电话，以便联系到对方',
      };

      /**
       * Enforced by a check constraint, not by the DTO — an update may supply
       * one and rely on the other already being stored, so the rule cannot
       * live in validation. A contact with neither is a name in a box, and
       * the refusal is a 400 in words, never a 500 (#138).
       */
      for (const [language, message] of Object.entries(refused)) {
        const res = await alpha.agent
          .post(`/v1/partners/${created.id}/contacts`)
          .set('Accept-Language', language)
          .send({ name: 'Unreachable Person' })
          .expect(400);
        expect(body<{ message: string }>(res).message).toBe(message);
      }

      const primary = await alpha.agent
        .post(`/v1/partners/${created.id}/contacts`)
        .send({ name: 'Unreachable Person', isPrimary: true })
        .expect(400);
      expect(body<{ message: string }>(primary).message).toBe(refused.en);

      expect(await db.select().from(contacts)).toHaveLength(0);

      // An update that clears the last of the two, made primary or not.
      const only = body<{ contact: { id: string } }>(
        await alpha.agent
          .post(`/v1/partners/${created.id}/contacts`)
          .send(contact)
          .expect(201),
      ).contact;

      for (const isPrimary of [false, true]) {
        const res = await alpha.agent
          .patch(`/v1/partners/${created.id}/contacts/${only.id}`)
          .send({ email: null, isPrimary })
          .expect(400);
        expect(body<{ message: string }>(res).message).toBe(refused.en);
      }

      const [kept] = await db.select().from(contacts);
      expect(kept).toMatchObject({ email: contact.email, isPrimary: false });
    });

    // The same gap as a partner's name (#307's 29).
    it('refuses a null name, main contact or in use with a 400 naming it, changing nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const created = await createPartnerIn(alpha);

      const made = body<{ contact: { id: string } }>(
        await alpha.agent
          .post(`/v1/partners/${created.id}/contacts`)
          .send(contact)
          .expect(201),
      ).contact;

      for (const field of ['name', 'isPrimary', 'isActive']) {
        const res = await alpha.agent
          .patch(`/v1/partners/${created.id}/contacts/${made.id}`)
          .send({ [field]: null })
          .expect(400);
        expect(JSON.stringify(res.body)).toContain(field);
      }

      const [row] = await db.select().from(contacts);
      expect(row).toMatchObject({
        name: contact.name,
        isPrimary: false,
        isActive: true,
      });
    });

    it('allows one person at two partners', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const first = await createPartnerIn(alpha);

      const second = body<{ partner: PartnerResponse }>(
        await alpha.agent
          .post('/v1/partners')
          .send({ name: 'New Employer Ltd', code: 'NEW-01' })
          .expect(201),
      ).partner;

      await alpha.agent
        .post(`/v1/partners/${first.id}/contacts`)
        .send(contact)
        .expect(201);

      // Deliberately not unique: a rep changes employer, and a shared inbox is
      // one address for four people.
      await alpha.agent
        .post(`/v1/partners/${second.id}/contacts`)
        .send(contact)
        .expect(201);

      expect(await db.select().from(contacts)).toHaveLength(2);
    });

    it('demotes the previous primary when a second one is set', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const created = await createPartnerIn(alpha);

      const first = body<{ contact: { id: string } }>(
        await alpha.agent
          .post(`/v1/partners/${created.id}/contacts`)
          .send({ ...contact, isPrimary: true })
          .expect(201),
      ).contact;

      await alpha.agent
        .post(`/v1/partners/${created.id}/contacts`)
        .send({ name: 'Sam Patel', phone: '555-0100', isPrimary: true })
        .expect(201);

      const rows = await db.select().from(contacts);
      expect(rows.filter((row) => row.isPrimary)).toHaveLength(1);
      expect(rows.find((row) => row.id === first.id)?.isPrimary).toBe(false);
    });

    it('retires rather than deletes', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const created = await createPartnerIn(alpha);

      const only = body<{ contact: { id: string } }>(
        await alpha.agent
          .post(`/v1/partners/${created.id}/contacts`)
          .send({ ...contact, isPrimary: true })
          .expect(201),
      ).contact;

      /**
       * No refusal for the last primary, unlike the default address. A contact
       * may be named on an order that already shipped, so the row has to
       * survive — but nothing downstream picks a contact automatically, so
       * leaving a partner with none is a gap rather than a wrong shipment.
       */
      await alpha.agent
        .delete(`/v1/partners/${created.id}/contacts/${only.id}`)
        .expect(204);

      const [row] = await db.select().from(contacts);
      expect(row.isActive).toBe(false);
      expect(row.isPrimary).toBe(false);
    });
  });

  // Adding one had the gap editing had before #307's 29: a yes/no sent as
  // null reached its NOT NULL column as a 500 (S2a).
  describe('A new address or contact', () => {
    it('refuses a yes/no sent as null with a 400 naming it, adding nothing, and one left out takes its default', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const { id } = body<{ partner: PartnerResponse }>(
        await alpha.agent.post('/v1/partners').send(partner).expect(201),
      ).partner;
      const address = { line1: '1 Example Way', country: 'CA' };
      const contact = { name: 'Dana Reed', email: 'dana@example.com' };

      for (const field of ['isBilling', 'isShipping', 'isDefault']) {
        const res = await alpha.agent
          .post(`/v1/partners/${id}/addresses`)
          .send({ ...address, [field]: null })
          .expect(400);
        expect(JSON.stringify(res.body)).toContain(field);
      }
      for (const field of ['isPrimary', 'isActive']) {
        const res = await alpha.agent
          .post(`/v1/partners/${id}/contacts`)
          .send({ ...contact, [field]: null })
          .expect(400);
        expect(JSON.stringify(res.body)).toContain(field);
      }
      const of = { addresses, contacts };
      const rows = (table: keyof typeof of) =>
        db.select().from(of[table]).where(eq(of[table].partnerId, id));
      expect(await rows('addresses')).toEqual([]);
      expect(await rows('contacts')).toEqual([]);

      await alpha.agent
        .post(`/v1/partners/${id}/addresses`)
        .send(address)
        .expect(201);
      await alpha.agent
        .post(`/v1/partners/${id}/contacts`)
        .send(contact)
        .expect(201);
      expect(await rows('addresses')).toEqual([
        expect.objectContaining({
          isBilling: false,
          isShipping: false,
          isDefault: false,
        }),
      ]);
      expect(await rows('contacts')).toEqual([
        expect.objectContaining({ isPrimary: false, isActive: true }),
      ]);
    });
  });
});
