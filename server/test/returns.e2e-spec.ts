import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  lots,
  orderLines,
  stockLevels,
  stockMovements,
} from '../src/database/schema';
import {
  addViewer,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  createVariant,
  registerOrganization,
} from './utils/fixtures';
import { resetDatabase } from './utils/reset-db';
import { inDays } from './utils/time-zones';

interface OrderResponse {
  id: string;
  lines: { id: string; variantId: string }[];
}

interface ReturnableResponse {
  lineId: string;
  sku: string;
  lots: { code: string; shipped: string; returned: string }[];
}

/**
 * Customer returns (ADR-043). The rules worth pinning: a lot can come back
 * only if it shipped on this order, never more of it than went, and "shipped"
 * is left as it was while "returned" rises beside it.
 */
describe('Returns (e2e)', () => {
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

  type Org = Awaited<ReturnType<typeof registerOrganization>>;

  async function location(org: Org, name: string) {
    return await createLocation(org.agent, { type: 'site', name });
  }

  async function variant(org: Org, sku: string, tracksLots: boolean) {
    return await createVariant(org.agent, {
      type: 'good',
      name: sku,
      variant: { sku, tracksLots },
    });
  }

  async function receive(
    org: Org,
    variantId: string,
    locationId: string,
    quantity: string,
    lot?: { code: string; expiresAt?: string },
  ) {
    await org.agent
      .post('/v1/stock/movements')
      .send({
        variantId,
        toLocationId: locationId,
        quantity,
        reason: 'receipt',
        lot,
      })
      .expect(201);
  }

  /**
   * A tracked supplement in three lots and an untracked scoop, a sale for 25
   * and 10, shipped in full: EARLY 10 and LATE 15 go out, OTHER stays home.
   * A Returns bin marked unavailable is where things come back to.
   */
  async function shipped(org: Org, direction: 'sale' | 'purchase' = 'sale') {
    const shelf = await location(org, 'Shelf');
    const bin = await location(org, 'Returns');

    await org.agent
      .patch(`/v1/locations/${bin}`)
      .send({ isAvailable: false })
      .expect(204);

    const partner = await createPartner(org.agent, {
      name: 'Northside Pharmacy',
      code: 'NORTH',
    });

    const focus = await variant(org, 'FOCUS-60CT', true);
    const scoop = await variant(org, 'SCOOP', false);

    await receive(org, focus, shelf, '10', {
      code: 'EARLY',
      expiresAt: inDays(30),
    });
    await receive(org, focus, shelf, '20', {
      code: 'LATE',
      expiresAt: inDays(180),
    });
    await receive(org, focus, shelf, '5', {
      code: 'OTHER',
      expiresAt: inDays(400),
    });
    await receive(org, scoop, shelf, '50');

    const order = body<{ order: OrderResponse }>(
      await org.agent
        .post('/v1/orders')
        .send({
          partnerId: partner,
          direction,
          lines: [
            {
              variantId: focus,
              quantityOrdered: '25',
              unitPrice: '10',
              currency: 'CAD',
            },
            {
              variantId: scoop,
              quantityOrdered: '10',
              unitPrice: '10',
              currency: 'CAD',
            },
          ],
        })
        .expect(201),
    ).order;

    const lineOf = (variantId: string) =>
      order.lines.find((line) => line.variantId === variantId)!.id;

    if (direction === 'sale') {
      await org.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(204);

      await org.agent
        .post(`/v1/orders/${order.id}/shipments`)
        .send({
          fromLocationId: shelf,
          lines: [
            { lineId: lineOf(focus), quantity: '25' },
            { lineId: lineOf(scoop), quantity: '10' },
          ],
        })
        .expect(201);
    }

    const lotId = async (code: string) =>
      (await db.select().from(lots).where(eq(lots.code, code)))[0].id;

    return {
      order,
      shelf,
      bin,
      focus,
      scoop,
      focusLine: lineOf(focus),
      scoopLine: lineOf(scoop),
      lotId,
    };
  }

  async function atBin(variantId: string, binId: string) {
    const rows = await db
      .select({ lotId: stockLevels.lotId, quantity: stockLevels.quantity })
      .from(stockLevels)
      .where(
        and(
          eq(stockLevels.variantId, variantId),
          eq(stockLevels.locationId, binId),
        ),
      );
    return rows;
  }

  async function line(lineId: string) {
    const [row] = await db
      .select()
      .from(orderLines)
      .where(eq(orderLines.id, lineId));
    return row;
  }

  describe('receiving a return', () => {
    it('takes back shipped lots and untracked stock, into an unavailable bin', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          reason: 'damaged in transit',
          lines: [
            {
              lineId: s.focusLine,
              lots: [
                { lotId: await s.lotId('EARLY'), quantity: '2' },
                { lotId: await s.lotId('LATE'), quantity: '3' },
              ],
            },
            { lineId: s.scoopLine, quantity: '4' },
          ],
        })
        .expect(201);

      // Shipped stays as it was; returned rises beside it.
      const focusLine = await line(s.focusLine);
      expect(focusLine.quantityFulfilled).toBe('25.0000');
      expect(focusLine.quantityReturned).toBe('5.0000');
      expect((await line(s.scoopLine)).quantityReturned).toBe('4.0000');

      // The stock is back, by lot, in the bin nothing ships from.
      expect(await atBin(s.focus, s.bin)).toHaveLength(2);

      const returns = await db
        .select()
        .from(stockMovements)
        .where(eq(stockMovements.reason, 'return'));
      expect(returns).toHaveLength(3);
      expect(returns.every((row) => row.referenceType === 'order_return')).toBe(
        true,
      );
    });

    it('sends what the customer kept on each line, shipped less returned, by the server (#25)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha);

      const keptOf = async () =>
        Object.fromEntries(
          body<{ lines: { id: string; quantityKept: string }[] }>(
            await alpha.agent.get(`/v1/orders/${s.order.id}`).expect(200),
          ).lines.map((row) => [row.id, row.quantityKept]),
        );

      // Nothing back yet: all that shipped is kept.
      expect(await keptOf()).toEqual({
        [s.focusLine]: '25.0000',
        [s.scoopLine]: '10.0000',
      });

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [
            {
              lineId: s.focusLine,
              lots: [{ lotId: await s.lotId('LATE'), quantity: '3' }],
            },
            { lineId: s.scoopLine, quantity: '4' },
          ],
        })
        .expect(201);

      expect(await keptOf()).toEqual({
        [s.focusLine]: '22.0000',
        [s.scoopLine]: '6.0000',
      });
    });

    it('offers only the lots that shipped on this order', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha);

      const lines = body<ReturnableResponse[]>(
        await alpha.agent
          .get(`/v1/orders/${s.order.id}/returns/returnable`)
          .expect(200),
      );

      const focus = lines.find((row) => row.sku === 'FOCUS-60CT')!;
      expect(focus.lots.map((lot) => [lot.code, lot.shipped])).toEqual([
        ['EARLY', '10.0000'],
        ['LATE', '15.0000'],
      ]);
    });

    // The lots' read takes the order's shipments and its returns each as an
    // array of ids (#448): what came back counts beside what shipped.
    it('shows what has come back of each lot after a return', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [
            {
              lineId: s.focusLine,
              lots: [{ lotId: await s.lotId('EARLY'), quantity: '2' }],
            },
          ],
        })
        .expect(201);

      const lines = body<ReturnableResponse[]>(
        await alpha.agent
          .get(`/v1/orders/${s.order.id}/returns/returnable`)
          .expect(200),
      );

      const focus = lines.find((row) => row.sku === 'FOCUS-60CT')!;
      expect(
        focus.lots.map((lot) => [lot.code, lot.shipped, lot.returned]),
      ).toEqual([
        ['EARLY', '10.0000', '2.0000'],
        ['LATE', '15.0000', '0'],
      ]);
    });

    // A return most often arrives after the order is done.
    it('accepts a return against a fulfilled order', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha);

      await alpha.agent
        .patch(`/v1/orders/${s.order.id}`)
        .send({ status: 'fulfilled' })
        .expect(204);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [{ lineId: s.scoopLine, quantity: '1' }],
        })
        .expect(201);
    });
  });

  describe('refusals', () => {
    it('refuses a lot that never shipped on this order', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [
            {
              lineId: s.focusLine,
              lots: [{ lotId: await s.lotId('OTHER'), quantity: '1' }],
            },
          ],
        })
        .expect(400);

      expect(await atBin(s.focus, s.bin)).toHaveLength(0);
    });

    it('refuses a line sent twice, and receives nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha);
      const late = await s.lotId('LATE');

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [
            { lineId: s.focusLine, lots: [{ lotId: late, quantity: '1' }] },
            { lineId: s.focusLine, lots: [{ lotId: late, quantity: '1' }] },
          ],
        })
        .expect(400);

      expect(await atBin(s.focus, s.bin)).toHaveLength(0);
    });

    it('refuses more of a lot than shipped, counting earlier returns', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha);
      const late = await s.lotId('LATE');

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [
            { lineId: s.focusLine, lots: [{ lotId: late, quantity: '10' }] },
          ],
        })
        .expect(201);

      // 15 shipped, 10 back already: 6 more is one too many.
      const refused = await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [
            { lineId: s.focusLine, lots: [{ lotId: late, quantity: '6' }] },
          ],
        })
        .expect(409);

      // Both as the page writes them (ADR-090's review, S4a).
      expect(body<{ message: string }>(refused).message).toBe(
        'More of lot LATE than was shipped. 15 shipped, 10 already returned.',
      );
    });

    it('refuses more untracked stock than shipped', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha);

      const refused = await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [{ lineId: s.scoopLine, quantity: '11' }],
        })
        .expect(409);

      // Its quantities as the page writes them (ADR-090's review, S4a).
      expect(body<{ message: string }>(refused).message).toBe(
        'That is more SCOOP than was shipped. 10 shipped, 0 already returned.',
      );
      expect((await line(s.scoopLine)).quantityReturned).toBe('0.0000');
    });

    it('asks for lots on a tracked line, and a quantity on an untracked one', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [{ lineId: s.focusLine, quantity: '1' }],
        })
        .expect(400);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [
            {
              lineId: s.scoopLine,
              lots: [{ lotId: await s.lotId('EARLY'), quantity: '1' }],
            },
          ],
        })
        .expect(400);
    });

    it('refuses a return against a purchase', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha, 'purchase');

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [{ lineId: s.scoopLine, quantity: '1' }],
        })
        .expect(400);
    });

    /**
     * #784's 17: a sale that shipped nothing takes nothing back, refused by
     * its status before anything moves, on the return and on the read of
     * what can come back alike.
     */
    it('refuses a return on a draft and on a cancelled sale, saying the status, and moves nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha);
      const partner = await createPartner(alpha.agent, {
        name: 'Harbour Clinic',
        code: 'HARBOUR',
      });
      const draft = body<{ order: OrderResponse }>(
        await alpha.agent
          .post('/v1/orders')
          .send({
            partnerId: partner,
            direction: 'sale',
            lines: [
              {
                variantId: s.scoop,
                quantityOrdered: '2',
                unitPrice: '10',
                currency: 'CAD',
              },
            ],
          })
          .expect(201),
      ).order;

      const tryReturn = () =>
        alpha.agent.post(`/v1/orders/${draft.id}/returns`).send({
          toLocationId: s.bin,
          lines: [{ lineId: draft.lines[0].id, quantity: '1' }],
        });

      expect(
        body<{ message: string }>(await tryReturn().expect(409)).message,
      ).toBe('A draft order has shipped nothing to return');
      await alpha.agent
        .get(`/v1/orders/${draft.id}/returns/returnable`)
        .expect(409);

      await alpha.agent
        .patch(`/v1/orders/${draft.id}`)
        .send({ status: 'cancelled' })
        .expect(204);

      expect(
        body<{ message: string }>(await tryReturn().expect(409)).message,
      ).toBe('A cancelled order has shipped nothing to return');
      await alpha.agent
        .get(`/v1/orders/${draft.id}/returns/returnable`)
        .expect(409);

      expect(await atBin(s.scoop, s.bin)).toEqual([]);
    });

    /**
     * #784's 17: taking goods back is receiving, orders.receive, which a
     * Viewer lacks; reading what came back is seeing the order.
     */
    it('refuses a Viewer the return and the read of what can come back', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await shipped(alpha);
      const viewer = await addViewer(app, alpha, 'viewer@alpha.example.com');

      await viewer
        .get(`/v1/orders/${s.order.id}/returns/returnable`)
        .expect(403);
      await viewer
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [{ lineId: s.scoopLine, quantity: '1' }],
        })
        .expect(403);
      await viewer.get(`/v1/orders/${s.order.id}/returns`).expect(200);

      expect(await atBin(s.scoop, s.bin)).toEqual([]);
    });

    it('does not find another organization order', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await shipped(beta);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.bin,
          lines: [{ lineId: s.scoopLine, quantity: '1' }],
        })
        .expect(404);
    });

    it('refuses a location from another organization, saying to choose one from the list, and receives nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await shipped(alpha);
      const theirs = await location(beta, 'Theirs');

      // From the body, so unknown, a 400, not a 404 (engineering.md, Server).
      const refused = await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: theirs,
          lines: [
            {
              lineId: s.focusLine,
              lots: [{ lotId: await s.lotId('LATE'), quantity: '1' }],
            },
            { lineId: s.scoopLine, quantity: '1' },
          ],
        })
        .expect(400);

      expect(body<{ message: string }>(refused).message).toBe(
        'That location is not in this organization. Choose one from the list.',
      );
      expect((await line(s.focusLine)).quantityReturned).toBe('0.0000');
      expect((await line(s.scoopLine)).quantityReturned).toBe('0.0000');
    });
  });
});
