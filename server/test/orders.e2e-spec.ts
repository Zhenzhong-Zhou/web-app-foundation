import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  notifications,
  orderLines,
  orders,
  stockLevels,
  stockMovements,
} from '../src/database/schema';
import {
  addViewer,
  body,
  createE2eApp,
  createLocation,
  createVariant,
  registerOrganization,
} from './utils/fixtures';
import { resetDatabase } from './utils/reset-db';
import { shippedSale } from './utils/sales';

interface OrderResponse {
  id: string;
  direction: string;
  status: string;
  lines: {
    id: string;
    sku: string;
    quantityOrdered: string;
    quantityFulfilled: string;
  }[];
}

interface OrderPage {
  entries: OrderResponse[];
  nextCursor: string | null;
}

interface OrderResponse {
  id: string;
  partnerId: string;
  direction: string;
  status: string;
  reference: string | null;
  expectedAt: string | null;
  duplicatedFromId: string | null;
  lines: {
    id: string;
    sku: string;
    quantityOrdered: string;
    quantityFulfilled: string;
  }[];
}

/**
 * The receipt path is what this module exists to prove: a movement with a
 * reference and a fulfilment increment, in one transaction (ADR-027). Most of
 * the rest is the transition table and the invariants around it.
 */
describe('Orders (e2e)', () => {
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

  /** A partner, a variant, and a leaf location — everything an order needs. */
  async function setup(
    slugish: string,
    options: { tracksLots?: boolean } = {},
  ) {
    const org = await registerOrganization(app, slugish);

    const partner = body<{ partner: { id: string } }>(
      await org.agent
        .post('/v1/partners')
        .send({ name: 'Acme Supplies', code: 'ACME-01' })
        .expect(201),
    ).partner;

    const product = body<{
      product: { variants: { id: string; sku: string }[] };
    }>(
      await org.agent
        .post('/v1/products')
        .send({
          type: 'good',
          name: 'Widget',
          variant: { sku: 'WIDGET-1', tracksLots: options.tracksLots ?? false },
        })
        .expect(201),
    ).product;

    const location = body<{ location: { id: string } }>(
      await org.agent
        .post('/v1/locations')
        .send({ type: 'site', name: 'Main' })
        .expect(201),
    ).location;

    return {
      ...org,
      partnerId: partner.id,
      variant: product.variants[0],
      locationId: location.id,
    };
  }

  function purchase(partnerId: string, variantId: string, quantity = '40') {
    return {
      partnerId,
      direction: 'purchase',
      lines: [{ variantId, quantityOrdered: quantity }],
    };
  }

  async function confirmed(ctx: Awaited<ReturnType<typeof setup>>) {
    const order = body<{ order: OrderResponse }>(
      await ctx.agent
        .post('/v1/orders')
        .send(purchase(ctx.partnerId, ctx.variant.id))
        .expect(201),
    ).order;

    await ctx.agent
      .patch(`/v1/orders/${order.id}`)
      .send({ status: 'confirmed' })
      .expect(204);

    return order;
  }

  describe('POST /v1/orders', () => {
    it('creates the order and its lines together, snapshotting the SKU', async () => {
      const ctx = await setup('alpha');

      const res = await ctx.agent
        .post('/v1/orders')
        .send(purchase(ctx.partnerId, ctx.variant.id))
        .expect(201);

      const order = body<{ order: OrderResponse }>(res).order;

      expect(order.status).toBe('draft');
      expect(order.lines).toHaveLength(1);
      expect(order.lines[0].quantityFulfilled).toBe('0.0000');

      // Snapshotted, so a rename affects the catalogue and nothing historical
      // (ADR-023).
      expect(order.lines[0].sku).toBe('WIDGET-1');
    });

    it('numbers each order as it is created, a series per direction (ADR-071)', async () => {
      const ctx = await setup('alpha');
      const created = async (direction: 'sale' | 'purchase') =>
        body<{ order: { id: string; number: string } }>(
          await ctx.agent
            .post('/v1/orders')
            .send({ ...purchase(ctx.partnerId, ctx.variant.id), direction })
            .expect(201),
        ).order;

      const first = await created('purchase');
      const second = await created('purchase');
      const sale = await created('sale');
      expect([first.number, second.number, sale.number]).toEqual([
        'PO-000001',
        'PO-000002',
        'SO-000001',
      ]);

      // Found by it, beside the reference and the partner's name.
      const found = body<{ entries: { id: string }[] }>(
        await ctx.agent.get('/v1/orders?search=PO-000002').expect(200),
      ).entries;
      expect(found.map((order) => order.id)).toEqual([second.id]);
    });

    it('rejects an order with no lines', async () => {
      const ctx = await setup('alpha');

      // A document that orders nothing. The header and lines are one
      // transaction for the same reason (ADR-027).
      await ctx.agent
        .post('/v1/orders')
        .send({ partnerId: ctx.partnerId, direction: 'purchase', lines: [] })
        .expect(400);

      expect(await db.select().from(orders)).toHaveLength(0);
    });

    it('rejects the same variant twice and leaves no order behind', async () => {
      const ctx = await setup('alpha');

      await ctx.agent
        .post('/v1/orders')
        .send({
          partnerId: ctx.partnerId,
          direction: 'purchase',
          lines: [
            { variantId: ctx.variant.id, quantityOrdered: '10' },
            { variantId: ctx.variant.id, quantityOrdered: '5' },
          ],
        })
        .expect(409);

      // The rollback. Two lines for one item make "how much did we order"
      // ambiguous, and amending the quantity is what editing is for.
      expect(await db.select().from(orders)).toHaveLength(0);
    });

    it('refuses a retired partner', async () => {
      const ctx = await setup('alpha');

      await ctx.agent
        .patch(`/v1/partners/${ctx.partnerId}`)
        .send({ isActive: false })
        .expect(204);

      // Retired partners stay in the directory and take no new orders — the
      // whole point of retiring rather than deleting (ADR-026).
      await ctx.agent
        .post('/v1/orders')
        .send(purchase(ctx.partnerId, ctx.variant.id))
        .expect(409);
    });

    // Each refusal says what to do next (CLAUDE.md, Refusals).
    it('refuses a partner or an item from another organization, saying to choose one from the list', async () => {
      const alpha = await setup('alpha');
      const beta = await setup('beta');

      for (const [order, message] of [
        [
          purchase(beta.partnerId, alpha.variant.id),
          'That partner is not in this organization. Choose one from the list.',
        ],
        [
          purchase(alpha.partnerId, beta.variant.id),
          'That item is not in this organization. Choose one from the list.',
        ],
      ] as const) {
        const refused = await alpha.agent
          .post('/v1/orders')
          .send(order)
          .expect(400);
        expect(body<{ message: string }>(refused).message).toBe(message);
      }
    });

    it('refuses a Viewer, which lacks orders.create', async () => {
      const ctx = await setup('alpha');
      const viewer = await addViewer(app, ctx, 'viewer@alpha.example.com');

      await viewer
        .post('/v1/orders')
        .send(purchase(ctx.partnerId, ctx.variant.id))
        .expect(403);
    });
  });

  describe('POST /v1/orders/:id/duplicate', () => {
    it('copies the lines into a fresh draft and links back', async () => {
      const ctx = await setup('alpha');

      const original = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send({
            ...purchase(ctx.partnerId, ctx.variant.id),
            reference: 'PO-1234',
            expectedAt: '2026-01-01',
          })
          .expect(201),
      ).order;

      await ctx.agent
        .patch(`/v1/orders/${original.id}`)
        .send({ status: 'confirmed' })
        .expect(204);

      const copy = body<{ order: OrderResponse }>(
        await ctx.agent.post(`/v1/orders/${original.id}/duplicate`).expect(201),
      ).order;

      expect(copy.id).not.toBe(original.id);
      expect(copy.status).toBe('draft');
      expect(copy.duplicatedFromId).toBe(original.id);

      // Reset, not copied: a supplier's PO number belongs to the order it was
      // issued against, and last month's date is wrong on a new one.
      expect(copy.reference).toBeNull();
      expect(copy.expectedAt).toBeNull();

      expect(copy.lines).toHaveLength(1);
      expect(copy.lines[0].quantityOrdered).toBe('40.0000');
      expect(copy.lines[0].quantityFulfilled).toBe('0.0000');
    });

    /**
     * What the Duplicate dialog asks for. The route took no body, so both
     * were dropped and every copy arrived without them; the copy takes its
     * own instead of the source's.
     */
    it('gives the copy the reference and expected date it is sent', async () => {
      const ctx = await setup('alpha');
      const original = await confirmed(ctx);

      const copy = body<{ order: OrderResponse }>(
        await ctx.agent
          .post(`/v1/orders/${original.id}/duplicate`)
          .send({ reference: '  PO-5678  ', expectedAt: '2026-11-15' })
          .expect(201),
      ).order;

      expect(copy.reference).toBe('PO-5678');
      expect(copy.expectedAt).toBe('2026-11-15');
    });

    it('refuses an expected date that is not a calendar day', async () => {
      const ctx = await setup('alpha');
      const original = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${original.id}/duplicate`)
        .send({ expectedAt: '2026-11-15T07:00:00.000Z' })
        .expect(400);
    });

    /**
     * The flow ADR-031 is for: duplicate first, then cancel. The original
     * keeps its own state, so a failure anywhere leaves something behind.
     */
    it('leaves the original untouched', async () => {
      const ctx = await setup('alpha');
      const original = await confirmed(ctx);

      await ctx.agent.post(`/v1/orders/${original.id}/duplicate`).expect(201);

      const [row] = await db
        .select()
        .from(orders)
        .where(eq(orders.id, original.id));

      expect(row.status).toBe('confirmed');
    });

    it('refuses an order that has already been partly received', async () => {
      const ctx = await setup('alpha');
      const original = await confirmed(ctx);

      await ctx.agent
        .post(
          `/v1/orders/${original.id}/lines/${original.lines[0].id}/receipts`,
        )
        .send({ toLocationId: ctx.locationId, quantity: '10' })
        .expect(201);

      // Copying the whole thing re-orders what arrived; copying the shortfall
      // is a backorder, which is a different operation (ADR-031).
      await ctx.agent.post(`/v1/orders/${original.id}/duplicate`).expect(409);
    });

    it('refuses to duplicate onto a retired partner', async () => {
      const ctx = await setup('alpha');
      const original = await confirmed(ctx);

      await ctx.agent
        .patch(`/v1/partners/${ctx.partnerId}`)
        .send({ isActive: false })
        .expect(204);

      // Retiring a partner is exactly what should stop a new order reaching
      // them, and a duplicate is a new order (ADR-026).
      await ctx.agent.post(`/v1/orders/${original.id}/duplicate`).expect(409);
    });

    it('does not duplicate another organization order', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await setup('beta');
      const theirs = await confirmed(beta);

      await alpha.agent.post(`/v1/orders/${theirs.id}/duplicate`).expect(404);
    });

    it('refuses a Viewer, which lacks orders.create', async () => {
      const ctx = await setup('alpha');
      const original = await confirmed(ctx);
      const viewer = await addViewer(app, ctx, 'viewer@alpha.example.com');

      await viewer.post(`/v1/orders/${original.id}/duplicate`).expect(403);
    });
  });

  describe('PATCH /v1/orders/:id', () => {
    it('confirms a draft', async () => {
      const ctx = await setup('alpha');
      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(204);

      const [row] = await db.select().from(orders);
      expect(row.status).toBe('confirmed');
    });

    /**
     * When a sale was confirmed is its place in line for stock (ADR-045).
     * Saving it again, its status sent as it stands, keeps that place
     * (#727).
     */
    it('keeps a confirmed sale’s place in line when it is saved again', async () => {
      const ctx = await setup('alpha');
      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send({
            partnerId: ctx.partnerId,
            direction: 'sale',
            lines: [
              {
                variantId: ctx.variant.id,
                quantityOrdered: '4',
                unitPrice: '12.5',
                currency: 'CAD',
              },
            ],
          })
          .expect(201),
      ).order;

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(204);
      const [before] = await db.select().from(orders);
      expect(before.confirmedAt).not.toBeNull();

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed', note: 'Call before delivery' })
        .expect(204);

      const [after] = await db.select().from(orders);
      expect(after.note).toBe('Call before delivery');
      expect(after.confirmedAt).toEqual(before.confirmedAt);
    });

    it('refuses a transition that skips confirmation', async () => {
      const ctx = await setup('alpha');
      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;

      // The table, not a chain of ifs — an illegal transition is a lookup that
      // fails rather than a branch someone forgot to write.
      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'fulfilled' })
        .expect(409);
    });

    it('treats cancelled as terminal', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'cancelled' })
        .expect(204);

      /**
       * A cancelled order that turns out to be wrong is corrected by an
       * adjustment movement, not by reopening the document (ADR-023).
       */
      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(409);
    });

    /**
     * Cancelling says the order never happened. Once goods have moved
     * against it that is untrue, so it is closed instead (ADR-023). The
     * status is read back rather than inferred from the 409: a check placed
     * after the write returns 409 and leaves the order cancelled.
     */
    it('refuses to cancel once anything has been received, and changes nothing', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '10' })
        .expect(201);

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'cancelled' })
        .expect(409);

      const [row] = await db
        .select()
        .from(orders)
        .where(eq(orders.id, order.id));

      expect(row.status).toBe('confirmed');
    });

    /**
     * #26: a cancel and a receipt sent at once. The order row is locked, so
     * one waits for the other: the receipt lands and the cancel is refused,
     * or the cancel lands and the receipt is refused. Never both, which
     * would leave a cancelled order holding goods that arrived.
     */
    it('never cancels an order a receipt lands on at once', async () => {
      const ctx = await setup('alpha');

      for (let attempt = 0; attempt < 5; attempt++) {
        const order = await confirmed(ctx);
        const [cancel, receipt] = await Promise.all([
          ctx.agent
            .patch(`/v1/orders/${order.id}`)
            .send({ status: 'cancelled' }),
          ctx.agent
            .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
            .send({ toLocationId: ctx.locationId, quantity: '10' }),
        ]);

        const succeeded = [cancel.status === 204, receipt.status === 201];
        expect(succeeded.filter(Boolean)).toHaveLength(1);
      }
    });

    it('still closes a partly received order', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '10' })
        .expect(201);

      // The path the refusal points to.
      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'fulfilled' })
        .expect(204);
    });

    /** A second item, for a sale with two lines. */
    async function gadget(ctx: Awaited<ReturnType<typeof setup>>) {
      return await createVariant(ctx.agent, {
        type: 'good',
        name: 'Gadget',
        variant: { sku: 'GADGET-1' },
      });
    }

    async function draftSale(
      ctx: Awaited<ReturnType<typeof setup>>,
      lines: Record<string, string>[],
      isSample = false,
    ) {
      return body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send({
            partnerId: ctx.partnerId,
            direction: 'sale',
            isSample,
            lines,
          })
          .expect(201),
      ).order;
    }

    async function statusOf(orderId: string) {
      const [row] = await db
        .select()
        .from(orders)
        .where(eq(orders.id, orderId));
      return row.status;
    }

    /**
     * An invoice cannot bill a line nobody priced (ADR-046). Read back, as
     * the cancel refusal is: a check after the write would 409 and still
     * leave the order confirmed.
     */
    it('refuses to confirm a sale with an unpriced line, and changes nothing', async () => {
      const ctx = await setup('alpha');
      const order = await draftSale(ctx, [
        { variantId: ctx.variant.id, quantityOrdered: '5' },
      ]);

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(409);

      expect(await statusOf(order.id)).toBe('draft');
    });

    // One currency from the first priced line (ADR-046, as amended), so a
    // sale in two is refused when it is drafted, not left for confirm.
    it('refuses a sale in two currencies when it is drafted', async () => {
      const ctx = await setup('alpha');

      await ctx.agent
        .post('/v1/orders')
        .send({
          partnerId: ctx.partnerId,
          direction: 'sale',
          lines: [
            {
              variantId: ctx.variant.id,
              quantityOrdered: '5',
              unitPrice: '10',
              currency: 'CAD',
            },
            {
              variantId: await gadget(ctx),
              quantityOrdered: '5',
              unitPrice: '10',
              currency: 'USD',
            },
          ],
        })
        .expect(409);

      expect(await db.select().from(orders)).toHaveLength(0);
    });

    // Zero is a price: a replacement or free goods, recorded as free.
    it('confirms a sale priced at zero', async () => {
      const ctx = await setup('alpha');
      const order = await draftSale(ctx, [
        {
          variantId: ctx.variant.id,
          quantityOrdered: '5',
          unitPrice: '0',
          currency: 'CAD',
        },
      ]);

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(204);
    });

    // Samples ship and trace like sales, but are never invoiced (ADR-042).
    it('confirms an unpriced sample', async () => {
      const ctx = await setup('alpha');
      const order = await draftSale(
        ctx,
        [{ variantId: ctx.variant.id, quantityOrdered: '2' }],
        true,
      );

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(204);
    });

    it('keeps a confirmed sale in one currency when a line is repriced', async () => {
      const ctx = await setup('alpha');
      const order = await draftSale(ctx, [
        {
          variantId: ctx.variant.id,
          quantityOrdered: '5',
          unitPrice: '10',
          currency: 'CAD',
        },
        {
          variantId: await gadget(ctx),
          quantityOrdered: '5',
          unitPrice: '10',
          currency: 'CAD',
        },
      ]);

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(204);

      await ctx.agent
        .patch(`/v1/orders/${order.id}/lines/${order.lines[0].id}`)
        .send({ quantityOrdered: '5', unitPrice: '8', currency: 'USD' })
        .expect(409);

      // Same currency, new price: an ordinary amendment.
      await ctx.agent
        .patch(`/v1/orders/${order.id}/lines/${order.lines[0].id}`)
        .send({ quantityOrdered: '5', unitPrice: '8', currency: 'CAD' })
        .expect(204);
    });

    it('keeps a draft sale in one currency too, however a line is priced', async () => {
      const ctx = await setup('alpha');
      const order = await draftSale(ctx, [
        {
          variantId: ctx.variant.id,
          quantityOrdered: '5',
          unitPrice: '10',
          currency: 'CAD',
        },
      ]);

      // Added with a price in another currency: refused.
      await ctx.agent
        .post(`/v1/orders/${order.id}/lines`)
        .send({
          variantId: await gadget(ctx),
          quantityOrdered: '5',
          unitPrice: '10',
          currency: 'USD',
        })
        .expect(409);

      // Added in the sale's currency, then repriced away from it: refused.
      const added = body<{ line: { id: string } }>(
        await ctx.agent
          .post(`/v1/orders/${order.id}/lines`)
          .send({
            variantId: await createVariant(ctx.agent, {
              type: 'good',
              name: 'Widget',
              variant: { sku: 'WIDGET-9' },
            }),
            quantityOrdered: '5',
            unitPrice: '10',
            currency: 'CAD',
          })
          .expect(201),
      ).line;

      await ctx.agent
        .patch(`/v1/orders/${order.id}/lines/${added.id}`)
        .send({ quantityOrdered: '5', unitPrice: '8', currency: 'USD' })
        .expect(409);

      // The sale's own currency is still an ordinary edit.
      await ctx.agent
        .patch(`/v1/orders/${order.id}/lines/${order.lines[0].id}`)
        .send({ quantityOrdered: '5', unitPrice: '8', currency: 'CAD' })
        .expect(204);
    });
  });

  describe('Deliver to (ADR-071, amended)', () => {
    type Ctx = Awaited<ReturnType<typeof setup>>;

    async function raise(ctx: Ctx, over: Record<string, unknown> = {}) {
      return body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send({ ...purchase(ctx.partnerId, ctx.variant.id), ...over })
          .expect(201),
      ).order;
    }

    async function deliverTo(ctx: Ctx, orderId: string) {
      return body<{ deliverTo: { id: string; name: string } | null }>(
        await ctx.agent.get(`/v1/orders/${orderId}`).expect(200),
      ).deliverTo;
    }

    it('is the only site when there is one, and chosen among several', async () => {
      const ctx = await setup('alpha');

      const first = await raise(ctx);
      expect(await deliverTo(ctx, first.id)).toEqual({
        id: ctx.locationId,
        name: 'Main',
      });
      // None, said so, is none even then: it prints the registered address.
      const none = await raise(ctx, { deliverToId: null });
      expect(await deliverTo(ctx, none.id)).toBeNull();

      // With two, guessing would send goods to the wrong building.
      const burnaby = await createLocation(ctx.agent, {
        type: 'site',
        name: 'Burnaby warehouse',
      });
      const unchosen = await raise(ctx);
      expect(await deliverTo(ctx, unchosen.id)).toBeNull();

      const chosen = await raise(ctx, { deliverToId: burnaby });
      expect(await deliverTo(ctx, chosen.id)).toEqual({
        id: burnaby,
        name: 'Burnaby warehouse',
      });

      // A duplicate keeps the site while it is in use.
      const copy = body<{ order: OrderResponse }>(
        await ctx.agent
          .post(`/v1/orders/${chosen.id}/duplicate`)
          .send({})
          .expect(201),
      ).order;
      expect(await deliverTo(ctx, copy.id)).toEqual({
        id: burnaby,
        name: 'Burnaby warehouse',
      });
    });

    it('refuses a sale, a place inside a site, and another organization’s or a retired site', async () => {
      const ctx = await setup('alpha');
      const beta = await setup('beta');
      const bin = await createLocation(ctx.agent, {
        type: 'bin',
        name: 'Bin 1',
        parentId: ctx.locationId,
      });
      const retired = await createLocation(ctx.agent, {
        type: 'site',
        name: 'Old depot',
      });
      await ctx.agent
        .patch(`/v1/locations/${retired}`)
        .send({ isActive: false })
        .expect(204);

      const send = (over: Record<string, unknown>) =>
        ctx.agent
          .post('/v1/orders')
          .send({ ...purchase(ctx.partnerId, ctx.variant.id), ...over });

      await send({ direction: 'sale', deliverToId: ctx.locationId }).expect(
        400,
      );
      await send({ deliverToId: bin }).expect(400);
      await send({ deliverToId: beta.locationId }).expect(400);
      // Retired, with what to do about it.
      const refused = await send({ deliverToId: retired }).expect(409);
      expect(body<{ message: string }>(refused).message).toBe(
        'Old depot is retired. Choose a site still in use, or put it back in use in Locations.',
      );

      expect(await db.select().from(orders)).toHaveLength(0);
    });

    it('changes until the goods are in, and the change is audited', async () => {
      const ctx = await setup('alpha');
      const burnaby = await createLocation(ctx.agent, {
        type: 'site',
        name: 'Burnaby warehouse',
      });
      const order = await raise(ctx, { deliverToId: ctx.locationId });

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ deliverToId: burnaby })
        .expect(204);
      expect(await deliverTo(ctx, order.id)).toMatchObject({ id: burnaby });

      const [entry] = await db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, 'order.updated'));
      // Each side named as it was then (ADR-076), and kept after a rename.
      const named = {
        deliverToId: {
          from: { id: ctx.locationId, label: 'Main' },
          to: { id: burnaby, label: 'Burnaby warehouse' },
        },
      };
      expect(entry.payload).toEqual(named);

      await ctx.agent
        .patch(`/v1/locations/${burnaby}`)
        .send({ name: 'Burnaby DC' })
        .expect(204);
      const [again] = await db
        .select()
        .from(auditLog)
        .where(eq(auditLog.id, entry.id));
      expect(again.payload).toEqual(named);

      // None: the purchase order prints the registered address.
      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ deliverToId: null })
        .expect(204);
      expect(await deliverTo(ctx, order.id)).toBeNull();

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'cancelled' })
        .expect(204);
      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ deliverToId: burnaby })
        .expect(409);
    });
  });

  describe('order lines', () => {
    it('adds, amends, and removes on a draft', async () => {
      const ctx = await setup('alpha');

      const second = body<{ product: { variants: { id: string }[] } }>(
        await ctx.agent
          .post('/v1/products')
          .send({
            type: 'good',
            name: 'Second',
            variant: { sku: 'WIDGET-2' },
          })
          .expect(201),
      ).product.variants[0];

      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;

      const added = body<{ line: { id: string } }>(
        await ctx.agent
          .post(`/v1/orders/${order.id}/lines`)
          .send({ variantId: second.id, quantityOrdered: '5' })
          .expect(201),
      ).line;

      await ctx.agent
        .patch(`/v1/orders/${order.id}/lines/${added.id}`)
        .send({ quantityOrdered: '8' })
        .expect(204);

      const [amended] = await db
        .select()
        .from(orderLines)
        .where(eq(orderLines.id, added.id));
      expect(amended.quantityOrdered).toBe('8.0000');

      await ctx.agent
        .delete(`/v1/orders/${order.id}/lines/${added.id}`)
        .expect(204);

      expect(await db.select().from(orderLines)).toHaveLength(1);
    });

    it('refuses the same item twice', async () => {
      const ctx = await setup('alpha');
      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines`)
        .send({ variantId: ctx.variant.id, quantityOrdered: '5' })
        .expect(409);
    });

    /**
     * An order with no lines is a document that orders nothing (ADR-027), so
     * removal cannot produce what creation refuses.
     */
    it('refuses to remove the only item', async () => {
      const ctx = await setup('alpha');
      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;

      await ctx.agent
        .delete(`/v1/orders/${order.id}/lines/${order.lines[0].id}`)
        .expect(409);
    });

    it('amends a confirmed order but will not remove from one', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      // A supplier saying they can only do 30 is an ordinary amendment.
      await ctx.agent
        .patch(`/v1/orders/${order.id}/lines/${order.lines[0].id}`)
        .send({ quantityOrdered: '30' })
        .expect(204);

      // Removing an item from an order already sent is a partial
      // cancellation, which ADR-027 left open.
      await ctx.agent
        .delete(`/v1/orders/${order.id}/lines/${order.lines[0].id}`)
        .expect(409);
    });

    it('freezes a line once anything has been received against it', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '10' })
        .expect(201);

      // As the line shows it, with what to do instead (#241).
      const refused = await ctx.agent
        .patch(`/v1/orders/${order.id}/lines/${order.lines[0].id}`)
        .send({ quantityOrdered: '50' })
        .expect(409);
      expect(body<{ message: string }>(refused).message).toBe(
        '10 each has already been received against this item, so it cannot be amended. Close the line short, and raise a new order for anything more.',
      );
    });

    it('refuses a line belonging to another order', async () => {
      const ctx = await setup('alpha');
      const first = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;
      const second = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;

      await ctx.agent
        .patch(`/v1/orders/${second.id}/lines/${first.lines[0].id}`)
        .send({ quantityOrdered: '1' })
        .expect(404);
    });

    it('refuses a Viewer, which lacks orders.update', async () => {
      const ctx = await setup('alpha');
      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;

      const viewer = await addViewer(app, ctx, 'viewer@alpha.example.com');

      await viewer
        .patch(`/v1/orders/${order.id}/lines/${order.lines[0].id}`)
        .send({ quantityOrdered: '1' })
        .expect(403);
    });
  });

  describe('pricing', () => {
    /**
     * Amounts are asserted as numbers, not strings.
     *
     * A line total is rounded to its currency's minor units, so it comes
     * back as 50.00 while the unit price is 1.2500. Both are exact; only
     * the scale differs, and the scale is the currency's (ADR-035's
     * amendment, #125).
     */
    it('records a price and its currency, and totals by currency', async () => {
      const ctx = await setup('alpha');

      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send({
            partnerId: ctx.partnerId,
            direction: 'purchase',
            lines: [
              {
                variantId: ctx.variant.id,
                quantityOrdered: '40',
                unitPrice: '1.25',
                currency: 'CAD',
              },
            ],
          })
          .expect(201),
      ).order;

      const detail = body<{
        totals: { currency: string; amount: string }[];
        totalsComplete: boolean;
        lines: { unitPrice: string; currency: string; lineTotal: string }[];
      }>(await ctx.agent.get(`/v1/orders/${order.id}`).expect(200));

      expect(detail.lines[0].unitPrice).toBe('1.2500');
      expect(detail.lines[0].currency).toBe('CAD');
      expect(Number(detail.lines[0].lineTotal)).toBe(50);

      expect(detail.totals).toHaveLength(1);
      expect(detail.totals[0].currency).toBe('CAD');
      expect(Number(detail.totals[0].amount)).toBe(50);
      expect(detail.totalsComplete).toBe(true);
    });

    /**
     * One group per currency. Same currency sums, different currencies list —
     * CAD plus USD is not a quantity until a rate and a date are chosen
     * (ADR-035).
     */
    it('subtotals a mixed-currency order rather than summing it', async () => {
      const ctx = await setup('alpha');

      const second = body<{ product: { variants: { id: string }[] } }>(
        await ctx.agent
          .post('/v1/products')
          .send({ type: 'good', name: 'Second', variant: { sku: 'WIDGET-2' } })
          .expect(201),
      ).product.variants[0];

      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send({
            partnerId: ctx.partnerId,
            direction: 'purchase',
            lines: [
              {
                variantId: ctx.variant.id,
                quantityOrdered: '10',
                unitPrice: '2',
                currency: 'CAD',
              },
              {
                variantId: second.id,
                quantityOrdered: '10',
                unitPrice: '3',
                currency: 'USD',
              },
            ],
          })
          .expect(201),
      ).order;

      const detail = body<{
        totals: { currency: string; amount: string }[];
      }>(await ctx.agent.get(`/v1/orders/${order.id}`).expect(200));

      // Ordered by currency, so the list does not reshuffle between requests.
      expect(detail.totals.map((total) => total.currency)).toEqual([
        'CAD',
        'USD',
      ]);
      expect(detail.totals.map((total) => Number(total.amount))).toEqual([
        20, 30,
      ]);
    });

    /**
     * Each line rounded to its currency's minor units, then summed, as its
     * purchase order and an invoice round them, so the page and its
     * documents agree (ADR-035's amendment, #125). 3 × 1.2345 is 3.7035:
     * 3.70 a line and 7.40 the two, where summing first made 7.407, shown
     * as 7.41. The yen has no minor unit, so 3 × 10.5 is 32.
     */
    it('rounds each line to its currency, then sums, as its documents do', async () => {
      const ctx = await setup('alpha');

      const variant = async (sku: string) =>
        body<{ product: { variants: { id: string }[] } }>(
          await ctx.agent
            .post('/v1/products')
            .send({ type: 'good', name: sku, variant: { sku } })
            .expect(201),
        ).product.variants[0].id;
      const second = await variant('WIDGET-2');
      const third = await variant('WIDGET-3');

      const cad = [
        {
          variantId: ctx.variant.id,
          quantityOrdered: '3',
          unitPrice: '1.2345',
          currency: 'CAD',
        },
        {
          variantId: second,
          quantityOrdered: '3',
          unitPrice: '1.2345',
          currency: 'CAD',
        },
      ];
      const raise = async (direction: 'purchase' | 'sale', lines: object[]) =>
        body<{ order: OrderResponse }>(
          await ctx.agent
            .post('/v1/orders')
            .send({ partnerId: ctx.partnerId, direction, lines })
            .expect(201),
        ).order.id;

      interface Detail {
        totals: { currency: string; amount: string }[];
        lines: { sku: string; lineTotal: string }[];
        money: { notInvoiced: string } | null;
      }
      const read = async (id: string) =>
        body<Detail>(await ctx.agent.get(`/v1/orders/${id}`).expect(200));

      const purchase = await read(
        await raise('purchase', [
          ...cad,
          {
            variantId: third,
            quantityOrdered: '3',
            unitPrice: '10.5',
            currency: 'JPY',
          },
        ]),
      );
      expect(
        Object.fromEntries(
          purchase.lines.map((line) => [line.sku, line.lineTotal]),
        ),
      ).toEqual({ 'WIDGET-1': '3.70', 'WIDGET-2': '3.70', 'WIDGET-3': '32' });
      expect(purchase.totals).toEqual([
        { currency: 'CAD', amount: '7.40' },
        { currency: 'JPY', amount: '32' },
      ]);

      // A sale nothing has invoiced has its whole total still to invoice.
      const sale = await read(await raise('sale', cad));
      expect(sale.totals).toEqual([{ currency: 'CAD', amount: '7.40' }]);
      expect(sale.money?.notInvoiced).toBe('7.40');
    });

    it('withholds totals when any line is unpriced', async () => {
      const ctx = await setup('alpha');

      const second = body<{ product: { variants: { id: string }[] } }>(
        await ctx.agent
          .post('/v1/products')
          .send({ type: 'good', name: 'Second', variant: { sku: 'WIDGET-2' } })
          .expect(201),
      ).product.variants[0];

      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send({
            partnerId: ctx.partnerId,
            direction: 'purchase',
            lines: [
              {
                variantId: ctx.variant.id,
                quantityOrdered: '10',
                unitPrice: '2',
                currency: 'CAD',
              },
              { variantId: second.id, quantityOrdered: '10' },
            ],
          })
          .expect(201),
      ).order;

      const detail = body<{
        totals: { currency: string; amount: string }[];
        totalsComplete: boolean;
      }>(await ctx.agent.get(`/v1/orders/${order.id}`).expect(200));

      /**
       * The subtotal is real but partial, which is the number somebody
       * reconciles against — hence a flag saying so rather than a smaller
       * figure with nothing to explain it (ADR-035).
       */
      expect(detail.totals).toHaveLength(1);
      expect(Number(detail.totals[0].amount)).toBe(20);
      expect(detail.totalsComplete).toBe(false);
    });

    it('allows a free line at zero', async () => {
      const ctx = await setup('alpha');

      // A replacement or a sample on a purchase order is real, and recording
      // it at zero is more honest than leaving the price blank (ADR-035).
      await ctx.agent
        .post('/v1/orders')
        .send({
          partnerId: ctx.partnerId,
          direction: 'purchase',
          lines: [
            {
              variantId: ctx.variant.id,
              quantityOrdered: '5',
              unitPrice: '0',
              currency: 'CAD',
            },
          ],
        })
        .expect(201);
    });

    it('refuses a price without a currency, or the reverse', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      // A price with no currency is a number with no unit; a currency with no
      // price says nothing. The check constraint refuses both, but the service
      // says which half is missing.
      await ctx.agent
        .patch(`/v1/orders/${order.id}/lines/${order.lines[0].id}`)
        .send({ quantityOrdered: '40', unitPrice: '1.25' })
        .expect(400);

      await ctx.agent
        .patch(`/v1/orders/${order.id}/lines/${order.lines[0].id}`)
        .send({ quantityOrdered: '40', currency: 'CAD' })
        .expect(400);
    });

    it('amends a price while nothing has been received', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .patch(`/v1/orders/${order.id}/lines/${order.lines[0].id}`)
        .send({ quantityOrdered: '40', unitPrice: '1.50', currency: 'CAD' })
        .expect(204);

      const [line] = await db.select().from(orderLines);
      expect(line.unitPrice).toBe('1.5000');
      expect(line.currency).toBe('CAD');
    });

    /**
     * A price freezes when the line does. By then it has been matched against
     * a supplier invoice, and changing it afterwards breaks that link
     * silently — the argument that froze the order reference (ADR-035).
     */
    it('refuses a price change once anything has been received', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '10' })
        .expect(201);

      await ctx.agent
        .patch(`/v1/orders/${order.id}/lines/${order.lines[0].id}`)
        .send({ quantityOrdered: '40', unitPrice: '9.99', currency: 'CAD' })
        .expect(409);
    });

    it('carries prices into a duplicate', async () => {
      const ctx = await setup('alpha');

      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send({
            partnerId: ctx.partnerId,
            direction: 'purchase',
            lines: [
              {
                variantId: ctx.variant.id,
                quantityOrdered: '40',
                unitPrice: '1.25',
                currency: 'CAD',
              },
            ],
          })
          .expect(201),
      ).order;

      const copy = body<{ order: OrderResponse }>(
        await ctx.agent.post(`/v1/orders/${order.id}/duplicate`).expect(201),
      ).order;

      /**
       * Unlike the reference and expected date, which belong to the original
       * order, the price agreed with this supplier is the best available
       * starting point (ADR-031, ADR-035).
       */
      const detail = body<{ lines: { unitPrice: string; currency: string }[] }>(
        await ctx.agent.get(`/v1/orders/${copy.id}`).expect(200),
      );

      expect(detail.lines[0].unitPrice).toBe('1.2500');
      expect(detail.lines[0].currency).toBe('CAD');
    });
  });

  describe('closing a line short', () => {
    it('leaves the quantities alone and settles what is outstanding', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '10' })
        .expect(201);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/close`)
        .send({ reason: 'Supplier discontinued the item' })
        .expect(204);

      const detail = body<{
        fullyFulfilled: boolean;
        lines: {
          quantityOrdered: string;
          quantityFulfilled: string;
          quantityOutstanding: string;
          isComplete: boolean;
          isClosedShort: boolean;
          closedReason: string | null;
        }[];
      }>(await ctx.agent.get(`/v1/orders/${order.id}`).expect(200));

      const [line] = detail.lines;

      // The variance survives: 40 was ordered, 10 came (ADR-034).
      expect(line.quantityOrdered).toBe('40.0000');
      expect(line.quantityFulfilled).toBe('10.0000');

      // But nothing is outstanding, and the order can be closed.
      expect(line.quantityOutstanding).toBe('0.0000');
      expect(line.isComplete).toBe(true);
      expect(line.isClosedShort).toBe(true);
      expect(line.closedReason).toBe('Supplier discontinued the item');
      expect(detail.fullyFulfilled).toBe(true);
    });

    it('closes a line nothing ever arrived against', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      // The other half of ADR-027's deferral: cancelling a whole line and
      // cancelling its remainder differ only in the number.
      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/close`)
        .send({ reason: 'Ordered by mistake' })
        .expect(204);

      const [row] = await db.select().from(orderLines);
      expect(row.quantityFulfilled).toBe('0.0000');
      expect(row.isClosedShort).toBe(true);
    });

    it('requires a reason', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/close`)
        .send({ reason: '   ' })
        .expect(400);
    });

    it('refuses a line that is already complete', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '40' })
        .expect(201);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/close`)
        .send({ reason: 'Nothing left to close' })
        .expect(409);
    });

    it('refuses a receipt against a closed line until it is reopened', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/close`)
        .send({ reason: 'Backordered indefinitely' })
        .expect(204);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '5' })
        .expect(409);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/reopen`)
        .expect(204);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '5' })
        .expect(201);
    });

    it('refuses on a draft', async () => {
      const ctx = await setup('alpha');
      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;

      // A draft has promised nothing, so there is no shortfall — remove the
      // line instead (ADR-033).
      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/close`)
        .send({ reason: 'Changed my mind' })
        .expect(409);
    });

    it('tells everyone who maintains orders about a short close', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/close`)
        .send({ reason: 'Supplier discontinued the item' })
        .expect(204);

      const rows = await db
        .select()
        .from(notifications)
        .where(eq(notifications.type, 'order.line_closed_short'));

      expect(rows).toHaveLength(1);
      // 'order', not 'order_line': clicking a notification should land on a
      // page that exists, and lines do not have one.
      expect(rows[0].resourceType).toBe('order');
      expect(rows[0].resourceId).toBe(order.id);
      expect(rows[0].body).toContain('Supplier discontinued the item');
    });
  });

  describe('POST /v1/orders/:id/lines/:lineId/receipts', () => {
    it('writes a referenced movement and raises the fulfilment together', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '15' })
        .expect(201);

      /**
       * One ledger, no receipts table. The reference columns on the movement
       * are what ADR-023 left nullable for exactly this — a movement entered by
       * hand and one raised by an order are the same row.
       */
      const [movement] = await db.select().from(stockMovements);
      expect(movement.reason).toBe('receipt');
      expect(movement.referenceType).toBe('purchase_order');
      expect(movement.referenceId).toBe(order.id);
      expect(movement.quantity).toBe('15.0000');

      const [line] = await db.select().from(orderLines);
      expect(line.quantityFulfilled).toBe('15.0000');

      // And the stock actually moved.
      const [level] = await db.select().from(stockLevels);
      expect(level.quantity).toBe('15.0000');
    });

    // The order's History link must include receipts, which are what the
    // receiving dock gets asked about.
    it('files the receipt under the order', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '15' })
        .expect(201);

      const [entry] = await db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, 'order.line_received'));

      expect(entry.resourceType).toBe('order');
      expect(entry.resourceId).toBe(order.id);

      // What and how much, so the History drawer can say "WIDGET-1, 15"
      // rather than "Order line received".
      expect(entry.payload).toEqual({
        sku: order.lines[0].sku,
        quantity: '15',
      });
    });

    /**
     * A Save that changed nothing writes no audit row. The service recorded
     * the previous values, so it can prove nothing moved; the row would only
     * put "40 → 40" in the order's History.
     */
    it('records no audit row for an update that changed nothing', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);
      const line = `/v1/orders/${order.id}/lines/${order.lines[0].id}`;

      await ctx.agent
        .patch(line)
        .send({ quantityOrdered: '40.0000' })
        .expect(204);

      await ctx.agent.patch(line).send({ quantityOrdered: '41' }).expect(204);

      const rows = await db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, 'order.line_updated'));

      expect(rows).toHaveLength(1);
      expect(rows[0].payload).toEqual({
        quantityOrdered: { from: '40.0000', to: '41' },
      });
    });

    it('does not advance the status on a full receipt', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '40' })
        .expect(201);

      /**
       * `received` is a person saying the order is done, which can be true of a
       * short shipment nobody expects to complete (ADR-027). Arithmetic does
       * not get to make that call.
       */
      const [row] = await db.select().from(orders);
      expect(row.status).toBe('confirmed');
    });

    it('refuses more than was ordered, saying both as the page writes them, and moves nothing', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      const refused = await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '41' })
        .expect(409);

      // 40, not 40.0000 (#160).
      expect(body<{ message: string }>(refused).message).toBe(
        'That is more than was ordered. 40 ordered, 0 already received.',
      );

      /**
       * The whole transaction rolls back — a movement recorded against a
       * fulfilment that was refused would leave the two disagreeing, which is
       * the thing one transaction exists to prevent.
       */
      expect(await db.select().from(stockMovements)).toHaveLength(0);
      expect(await db.select().from(stockLevels)).toHaveLength(0);
    });

    it('refuses a draft order', async () => {
      const ctx = await setup('alpha');
      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;

      // Stock arriving against a draft is a real event and belongs in the
      // ledger — as a movement with no reference, which is what an
      // unreferenced receipt is for.
      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '10' })
        .expect(409);
    });

    it('refuses a sale, saying a sale is shipped, and moves nothing', async () => {
      const ctx = await setup('alpha');
      const sale = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send({
            partnerId: ctx.partnerId,
            direction: 'sale',
            lines: [
              {
                variantId: ctx.variant.id,
                quantityOrdered: '40',
                unitPrice: '10',
                currency: 'CAD',
              },
            ],
          })
          .expect(201),
      ).order;
      await ctx.agent
        .patch(`/v1/orders/${sale.id}`)
        .send({ status: 'confirmed' })
        .expect(204);

      const refused = await ctx.agent
        .post(`/v1/orders/${sale.id}/lines/${sale.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '10' })
        .expect(400);

      expect(body<{ message: string }>(refused).message).toBe(
        'Only a purchase order is received. A sale is shipped.',
      );
      expect(await db.select().from(stockMovements)).toHaveLength(0);
    });

    /**
     * Closed, nothing more is coming (ADR-027, ADR-046): stock that comes
     * after the close is received on Inventory with no order, as it is
     * after a cancel (#784's 14 and 28).
     */
    it('refuses a closed purchase and a cancelled one, saying its status, and moves nothing', async () => {
      const ctx = await setup('alpha');
      const closed = await confirmed(ctx);
      const receipt = (order: OrderResponse) =>
        ctx.agent
          .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
          .send({ toLocationId: ctx.locationId, quantity: '10' });
      await receipt(closed).expect(201);
      await ctx.agent
        .patch(`/v1/orders/${closed.id}`)
        .send({ status: 'fulfilled' })
        .expect(204);
      const cancelled = await confirmed(ctx);
      await ctx.agent
        .patch(`/v1/orders/${cancelled.id}`)
        .send({ status: 'cancelled' })
        .expect(204);

      const refusals = [
        await receipt(closed).expect(409),
        await receipt(cancelled).expect(409),
      ];

      expect(
        refusals.map((res) => body<{ message: string }>(res).message),
      ).toEqual([
        'A fulfilled order cannot be received against',
        'A cancelled order cannot be received against',
      ]);
      // The first receipt alone, and each line as it was.
      expect(await db.select().from(stockMovements)).toHaveLength(1);
      const lines = await db
        .select({
          orderId: orderLines.orderId,
          received: orderLines.quantityFulfilled,
        })
        .from(orderLines);
      expect(
        Object.fromEntries(lines.map((line) => [line.orderId, line.received])),
      ).toEqual({ [closed.id]: '10.0000', [cancelled.id]: '0.0000' });
    });

    it('refuses a line belonging to another order', async () => {
      const ctx = await setup('alpha');
      const first = await confirmed(ctx);

      const second = await confirmed(ctx);

      // Both ids together: without that, any line in the organization could be
      // received through any order's URL. Both orders are confirmed so the
      // status check cannot be what refuses this.
      await ctx.agent
        .post(`/v1/orders/${second.id}/lines/${first.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '1' })
        .expect(404);
    });

    it('refuses a location from another organization, saying to choose one from the list, and moves nothing', async () => {
      const alpha = await setup('alpha');
      const beta = await setup('beta');
      const order = await confirmed(alpha);

      // From the body, so unknown, a 400, not a 404 (engineering.md, Server).
      const refused = await alpha.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: beta.locationId, quantity: '10' })
        .expect(400);

      expect(body<{ message: string }>(refused).message).toBe(
        'That location is not in this organization. Choose one from the list.',
      );
      expect(await db.select().from(stockMovements)).toHaveLength(0);
      const [line] = await db.select().from(orderLines);
      expect(line.quantityFulfilled).toBe('0.0000');
    });

    it('refuses a Viewer, which lacks orders.receive', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);
      const viewer = await addViewer(app, ctx, 'viewer@alpha.example.com');

      await viewer
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '10' })
        .expect(403);
    });
  });

  describe('GET /v1/orders', () => {
    it('does not show another organization orders', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await setup('beta');

      await beta.agent
        .post('/v1/orders')
        .send(purchase(beta.partnerId, beta.variant.id))
        .expect(201);

      const res = await alpha.agent.get('/v1/orders').expect(200);
      expect(body<OrderPage>(res).entries).toHaveLength(0);
    });

    it('is readable by a Viewer, which holds orders.view', async () => {
      const ctx = await setup('alpha');
      await ctx.agent
        .post('/v1/orders')
        .send(purchase(ctx.partnerId, ctx.variant.id))
        .expect(201);

      const viewer = await addViewer(app, ctx, 'viewer@alpha.example.com');
      const res = await viewer.get('/v1/orders').expect(200);

      expect(body<OrderPage>(res).entries).toHaveLength(1);
    });

    it('hides received and cancelled orders by default', async () => {
      const ctx = await setup('alpha');

      const open = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;

      const closed = await confirmed(ctx);
      await ctx.agent
        .patch(`/v1/orders/${closed.id}`)
        .send({ status: 'cancelled' })
        .expect(204);

      /**
       * The default is the filter, not a convenience on top of one. An order
       * list answers "what is still outstanding", and a year of closed
       * documents buries that — so `open` is what you get by doing nothing,
       * and the archive takes a deliberate ?status=all.
       */
      const res = await ctx.agent.get('/v1/orders').expect(200);
      const entries = body<OrderPage>(res).entries;

      expect(entries).toHaveLength(1);
      expect(entries[0].id).toBe(open.id);
    });

    it('returns the archive when asked', async () => {
      const ctx = await setup('alpha');

      await ctx.agent
        .post('/v1/orders')
        .send(purchase(ctx.partnerId, ctx.variant.id))
        .expect(201);

      const closed = await confirmed(ctx);
      await ctx.agent
        .patch(`/v1/orders/${closed.id}`)
        .send({ status: 'cancelled' })
        .expect(204);

      const res = await ctx.agent.get('/v1/orders?status=all').expect(200);
      expect(body<OrderPage>(res).entries).toHaveLength(2);
    });

    it('pages without repeating or skipping a row', async () => {
      const ctx = await setup('alpha');

      for (let i = 0; i < 3; i += 1) {
        await ctx.agent
          .post('/v1/orders')
          .send({
            partnerId: ctx.partnerId,
            direction: 'purchase',
            reference: `REF-${i}`,
            lines: [{ variantId: ctx.variant.id, quantityOrdered: '10' }],
          })
          .expect(201);
      }

      const first = body<OrderPage>(
        await ctx.agent.get('/v1/orders?limit=2').expect(200),
      );

      expect(first.entries).toHaveLength(2);
      expect(first.nextCursor).not.toBeNull();

      const second = body<OrderPage>(
        await ctx.agent
          .get(`/v1/orders?limit=2&before=${first.nextCursor}`)
          .expect(200),
      );

      /**
       * Keyset, so the second page is "older than this id" rather than "skip
       * two" — a row inserted between the requests cannot shift the window and
       * make the reader miss one.
       */
      expect(second.entries).toHaveLength(1);
      expect(second.nextCursor).toBeNull();

      const ids = [...first.entries, ...second.entries].map((row) => row.id);
      expect(new Set(ids).size).toBe(3);
    });
  });

  describe('GET /v1/orders/:id', () => {
    it('reports what is outstanding and when a line is done', async () => {
      const ctx = await setup('alpha');
      const order = await confirmed(ctx);

      const before = body<{
        partnerName: string;
        fullyFulfilled: boolean;
        lines: {
          description: string;
          quantityOutstanding: string;
          isComplete: boolean;
        }[];
      }>(await ctx.agent.get(`/v1/orders/${order.id}`).expect(200));

      // Joined, because a detail page headed by a UUID is unreadable.
      expect(before.partnerName).toBe('Acme Supplies');

      // The product's name, since this variant has none of its own — the
      // same rule the packing slip and inventory follow.
      expect(before.lines[0].description).toBe('Widget');

      expect(before.lines[0].quantityOutstanding).toBe('40.0000');
      expect(before.lines[0].isComplete).toBe(false);
      expect(before.fullyFulfilled).toBe(false);

      await ctx.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[0].id}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity: '40' })
        .expect(201);

      const after = body<{
        fullyFulfilled: boolean;
        status: string;
        lines: { quantityOutstanding: string; isComplete: boolean }[];
      }>(await ctx.agent.get(`/v1/orders/${order.id}`).expect(200));

      /**
       * All three computed in Postgres. The client could subtract the two
       * quantities itself, but only by parsing numeric(18,4) into doubles —
       * the precision loss ADR-025 exists to prevent.
       */
      expect(after.lines[0].quantityOutstanding).toBe('0.0000');
      expect(after.lines[0].isComplete).toBe(true);
      expect(after.fullyFulfilled).toBe(true);

      // The status has not moved. Arithmetic does not close a document
      // (ADR-027) — that stays a person's decision.
      expect(after.status).toBe('confirmed');
    });

    it('refuses an order in another organization', async () => {
      const alpha = await setup('alpha');
      const beta = await setup('beta');
      const theirs = await confirmed(beta);

      // Scoped, so not found rather than forbidden — a 403 would confirm the
      // id exists somewhere.
      await alpha.agent.get(`/v1/orders/${theirs.id}`).expect(404);
    });
  });

  /**
   * How much of a confirmed order has come or gone (#605; ADR-093's R25),
   * worked out from its lines beside the status a person decides
   * (ADR-027): on the list's rows, the order's page and the list's filter
   * alike.
   */
  describe('fulfillment (#605)', () => {
    type Ctx = Awaited<ReturnType<typeof setup>>;

    /** The order's, read on its page and on the list, which agree. */
    async function fulfillmentOf(ctx: Ctx, orderId: string) {
      const detail = body<{ fulfillment: string | null }>(
        await ctx.agent.get(`/v1/orders/${orderId}`).expect(200),
      );
      const row = body<{
        entries: { id: string; fulfillment: string | null }[];
      }>(await ctx.agent.get('/v1/orders?status=all').expect(200)).entries.find(
        (entry) => entry.id === orderId,
      );
      expect(row?.fulfillment).toBe(detail.fulfillment);
      return detail.fulfillment;
    }

    async function receive(
      ctx: Ctx,
      orderId: string,
      lineId: string,
      quantity: string,
    ) {
      await ctx.agent
        .post(`/v1/orders/${orderId}/lines/${lineId}/receipts`)
        .send({ toLocationId: ctx.locationId, quantity })
        .expect(201);
    }

    async function closeShort(ctx: Ctx, orderId: string, lineId: string) {
      await ctx.agent
        .post(`/v1/orders/${orderId}/lines/${lineId}/close`)
        .send({ reason: 'Supplier discontinued the item' })
        .expect(204);
    }

    it('reads a purchase as nothing, part and all received, and none before confirming or once closed', async () => {
      const ctx = await setup('alpha');
      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;
      const [line] = order.lines;

      // A draft expects nothing yet.
      expect(await fulfillmentOf(ctx, order.id)).toBeNull();

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(204);
      expect(await fulfillmentOf(ctx, order.id)).toBe('none');

      await receive(ctx, order.id, line.id, '10');
      expect(await fulfillmentOf(ctx, order.id)).toBe('part');

      await receive(ctx, order.id, line.id, '30');
      expect(await fulfillmentOf(ctx, order.id)).toBe('all');

      // Status stays the person's decision (ADR-027): closing it does.
      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'fulfilled' })
        .expect(204);
      expect(await fulfillmentOf(ctx, order.id)).toBeNull();
    });

    it('counts a line closed short as done, as Still to receive does', async () => {
      const ctx = await setup('alpha');
      const gadget = await createVariant(ctx.agent, {
        type: 'good',
        name: 'Gadget',
        variant: { sku: 'GADGET-1' },
      });
      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send({
            partnerId: ctx.partnerId,
            direction: 'purchase',
            lines: [
              { variantId: ctx.variant.id, quantityOrdered: '40' },
              { variantId: gadget, quantityOrdered: '20' },
            ],
          })
          .expect(201),
      ).order;
      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(204);
      const widgetLine = order.lines.find((line) => line.sku === 'WIDGET-1')!;
      const gadgetLine = order.lines.find((line) => line.sku === 'GADGET-1')!;

      // A line closed with nothing in brings nothing in.
      await closeShort(ctx, order.id, gadgetLine.id);
      expect(await fulfillmentOf(ctx, order.id)).toBe('none');

      await receive(ctx, order.id, widgetLine.id, '10');
      expect(await fulfillmentOf(ctx, order.id)).toBe('part');

      // Nothing is still due: all received, 30 short on one line and
      // everything on the other, as outstandingOrder() counts it.
      await closeShort(ctx, order.id, widgetLine.id);
      expect(await fulfillmentOf(ctx, order.id)).toBe('all');
      const outstanding = body<OrderPage>(
        await ctx.agent.get('/v1/orders?outstanding=true').expect(200),
      );
      expect(outstanding.entries).toHaveLength(0);
    });

    // 113a: every line closed short with nothing in is nothing received,
    // never All received; nothing is still due, so it may be closed.
    it('reads an order whose every line was closed short with nothing in as Not received', async () => {
      const ctx = await setup('alpha');
      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;
      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(204);

      await closeShort(ctx, order.id, order.lines[0].id);

      expect(await fulfillmentOf(ctx, order.id)).toBe('none');
      const detail = body<{ fullyFulfilled: boolean }>(
        await ctx.agent.get(`/v1/orders/${order.id}`).expect(200),
      );
      expect(detail.fullyFulfilled).toBe(true);
      const notReceived = body<OrderPage>(
        await ctx.agent
          .get('/v1/orders?status=all&fulfillment=none')
          .expect(200),
      );
      expect(notReceived.entries.map((entry) => entry.id)).toEqual([order.id]);
      const allReceived = body<OrderPage>(
        await ctx.agent
          .get('/v1/orders?status=all&fulfillment=all')
          .expect(200),
      );
      expect(allReceived.entries).toEqual([]);
    });

    it('reads a sale by what has shipped', async () => {
      const ctx = await setup('alpha');
      const sale = await shippedSale(ctx.agent);

      // 6 of 10 capsules and all 5 scoops have left.
      expect(await fulfillmentOf(ctx, sale.orderId)).toBe('part');

      await ctx.agent
        .post(`/v1/orders/${sale.orderId}/shipments`)
        .send({
          fromLocationId: sale.shelf,
          lines: [{ lineId: sale.capsulesLine, quantity: '4' }],
        })
        .expect(201);
      expect(await fulfillmentOf(ctx, sale.orderId)).toBe('all');

      const { lines } = body<{ lines: { variantId: string }[] }>(
        await ctx.agent.get(`/v1/orders/${sale.orderId}`).expect(200),
      );
      const next = body<{ order: { id: string } }>(
        await ctx.agent
          .post('/v1/orders')
          .send({
            partnerId: sale.partnerId,
            direction: 'sale',
            lines: [
              {
                variantId: lines[0].variantId,
                quantityOrdered: '3',
                unitPrice: '12.5',
                currency: 'CAD',
              },
            ],
          })
          .expect(201),
      ).order;
      await ctx.agent
        .patch(`/v1/orders/${next.id}`)
        .send({ status: 'confirmed' })
        .expect(204);
      expect(await fulfillmentOf(ctx, next.id)).toBe('none');
    });

    it('filters the list by it, confirmed orders alone', async () => {
      const ctx = await setup('alpha');
      const nothing = await confirmed(ctx);
      const part = await confirmed(ctx);
      await receive(ctx, part.id, part.lines[0].id, '10');
      const all = await confirmed(ctx);
      await receive(ctx, all.id, all.lines[0].id, '40');
      // A draft has none, under every status.
      await ctx.agent
        .post('/v1/orders')
        .send(purchase(ctx.partnerId, ctx.variant.id))
        .expect(201);

      const listed = async (query: string) =>
        body<OrderPage>(
          await ctx.agent.get(`/v1/orders?${query}`).expect(200),
        ).entries.map((entry) => entry.id);

      expect(await listed('fulfillment=none')).toEqual([nothing.id]);
      expect(await listed('fulfillment=part')).toEqual([part.id]);
      expect(await listed('status=all&fulfillment=all')).toEqual([all.id]);
      // Received in full is done, so Fulfilled holds it and Open does not
      // (#698).
      expect(await listed('status=fulfilled&fulfillment=all')).toEqual([
        all.id,
      ]);
      expect(await listed('status=fulfilled&fulfillment=part')).toEqual([]);
      expect(await listed('fulfillment=all')).toEqual([]);

      await ctx.agent.get('/v1/orders?fulfillment=late').expect(400);
    });

    // #698: Open listed a purchase received in full, and Fulfilled held
    // only the orders a person closed, so it was empty.
    it('lists an order received or shipped in full under Fulfilled, not Open', async () => {
      const ctx = await setup('alpha');
      const draft = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;
      const nothing = await confirmed(ctx);
      const part = await confirmed(ctx);
      await receive(ctx, part.id, part.lines[0].id, '10');
      const received = await confirmed(ctx);
      await receive(ctx, received.id, received.lines[0].id, '40');
      // 113a: nothing is due, yet nothing came, so it is not received in
      // full; it waits to be closed.
      const closedShort = await confirmed(ctx);
      await closeShort(ctx, closedShort.id, closedShort.lines[0].id);
      const closed = await confirmed(ctx);
      await receive(ctx, closed.id, closed.lines[0].id, '40');
      await ctx.agent
        .patch(`/v1/orders/${closed.id}`)
        .send({ status: 'fulfilled' })
        .expect(204);
      const cancelled = await confirmed(ctx);
      await ctx.agent
        .patch(`/v1/orders/${cancelled.id}`)
        .send({ status: 'cancelled' })
        .expect(204);
      // A sale: 6 of 10 capsules and all 5 scoops left, then the last 4.
      const sale = await shippedSale(ctx.agent);
      const shipped = sale.orderId;

      const listed = async (query: string) =>
        new Set(
          body<OrderPage>(
            await ctx.agent.get(`/v1/orders?${query}`).expect(200),
          ).entries.map((entry) => entry.id),
        );

      expect(await listed('')).toEqual(
        new Set([draft.id, nothing.id, part.id, closedShort.id, shipped]),
      );
      await ctx.agent
        .post(`/v1/orders/${shipped}/shipments`)
        .send({
          fromLocationId: sale.shelf,
          lines: [{ lineId: sale.capsulesLine, quantity: '4' }],
        })
        .expect(201);

      const open = new Set([draft.id, nothing.id, part.id, closedShort.id]);
      const done = new Set([received.id, closed.id, shipped]);
      expect(await listed('')).toEqual(open);
      expect(await listed('status=open')).toEqual(open);
      expect(await listed('status=fulfilled')).toEqual(done);
      // A status by name is that status alone, as a link gives it.
      expect(await listed('status=confirmed')).toEqual(
        new Set([nothing.id, part.id, received.id, closedShort.id, shipped]),
      );
      expect(await listed('status=cancelled')).toEqual(new Set([cancelled.id]));
      expect((await listed('status=all')).size).toBe(8);
      // Each direction keeps its own.
      expect(await listed('status=fulfilled&direction=sale')).toEqual(
        new Set([shipped]),
      );
      expect(await listed('status=fulfilled&direction=purchase')).toEqual(
        new Set([received.id, closed.id]),
      );
    });
  });

  describe('audit payload', () => {
    it('records only the fields a route named', async () => {
      const ctx = await setup('alpha');
      const order = body<{ order: OrderResponse }>(
        await ctx.agent
          .post('/v1/orders')
          .send(purchase(ctx.partnerId, ctx.variant.id))
          .expect(201),
      ).order;

      await ctx.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ reference: 'PO-1234', note: 'call the warehouse first' })
        .expect(204);

      const [entry] = await db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, 'order.updated'));

      // The allow-list is a retention promise, and without this it is a
      // comment. note is absent deliberately: free text is where people put
      // what should not sit in a two-year table (ADR-018).
      expect(entry.payload).toEqual({
        // null from, because the order was raised without a reference.
        reference: { from: null, to: 'PO-1234' },
      });
    });
  });
});
