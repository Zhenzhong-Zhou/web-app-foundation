import type { INestApplication } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { orderLines, orders, stockLevels } from '../src/database/schema';
import { expectFactsKept } from './utils/code-facts';
import {
  body,
  createE2eApp,
  createLocation,
  createPartner,
  createVariant,
  registerOrganization,
} from './utils/fixtures';
import { point } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { expectBooksToReconcile } from './utils/valuation';

interface OrderLineRead {
  id: string;
  quantityOrdered: string;
  quantityFulfilled: string;
  quantityReturned: string;
  quantityKept: string;
  quantityOutstanding: string;
  quantityReplacementToCome: string;
  isComplete: boolean;
}

interface AuditEntry {
  action: string;
  resourceType: string | null;
  payload: Record<string, unknown> | null;
  details: { field: string; value: { text: string } | null }[];
}

/**
 * A replacement on the same purchase (ADR-098, R6, 3a): what a line
 * wanting Replace ships back may be received again on its purchase line.
 * The line expects what was ordered and what was shipped back to be
 * replaced, and every reader of what is coming reads that one figure: the
 * line's Outstanding and Replacement to come, the label beside Status,
 * Home's purchases to receive, Reorder's coming and Receive's limit. A
 * closed purchase reopens at that ship back; its undo takes the figure
 * away again and leaves the purchase open.
 */
describe('A replacement received on the same purchase (e2e)', () => {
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

  afterEach(async () => {
    await expectBooksToReconcile(db);
  });

  /**
   * A supplier, Main, and WIDGET without lots, its reorder point 5: 10
   * ordered at 5.00 on a purchase, confirmed and received at Main.
   */
  async function world(slug: string) {
    const org = await registerOrganization(app, slug);
    await org.agent
      .patch('/v1/organization')
      .send({ baseCurrency: 'CAD' })
      .expect(204);
    const supplier = await createPartner(org.agent, {
      name: 'Pacific Extracts',
    });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const widget = await createVariant(org.agent, {
      type: 'good',
      name: 'Widget',
      variant: { sku: 'WIDGET' },
    });
    // A point, so Reorder reads what is coming of it.
    await point(org.agent, widget, '5');
    const order = body<{
      order: { id: string; number: string; lines: { id: string }[] };
    }>(
      await org.agent
        .post('/v1/orders')
        .send({
          partnerId: supplier,
          direction: 'purchase',
          lines: [
            {
              variantId: widget,
              quantityOrdered: '10',
              unitPrice: '5.00',
              currency: 'CAD',
            },
          ],
        })
        .expect(201),
    ).order;
    const lineId = order.lines[0].id;
    await org.agent
      .patch(`/v1/orders/${order.id}`)
      .send({ status: 'confirmed' })
      .expect(204);
    const receive = (quantity: string) =>
      org.agent
        .post(`/v1/orders/${order.id}/lines/${lineId}/receipts`)
        .send({ toLocationId: main, quantity });
    await receive('10').expect(201);

    return { org, supplier, main, widget, order, lineId, receive };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /** A return of 4 WIDGET wanting this answer, raised on the purchase. */
  async function raised(w: World, answerWanted: string, quantity = '4') {
    return body<{ supplierReturn: { id: string; number: string } }>(
      await w.org.agent
        .post('/v1/supplier-returns')
        .send({
          orderId: w.order.id,
          lines: [
            { variantId: w.widget, quantity, reason: 'damaged', answerWanted },
          ],
        })
        .expect(201),
    ).supplierReturn;
  }

  const shipBack = (w: World, id: string) =>
    w.org.agent.post(`/v1/supplier-returns/${id}/ship-back`).send({});

  const undo = (w: World, id: string) =>
    w.org.agent
      .post(`/v1/supplier-returns/${id}/undo-ship-back`)
      .send({ reason: 'Recorded a day early' });

  /** The purchase as its page reads it, and its one line. */
  async function purchase(w: World) {
    const order = body<{
      status: string;
      fulfillment: string | null;
      lines: OrderLineRead[];
    }>(await w.org.agent.get(`/v1/orders/${w.order.id}`).expect(200));
    return {
      status: order.status,
      fulfillment: order.fulfillment,
      line: order.lines[0],
    };
  }

  /** The line as stored: received, returned, and shipped back to be replaced. */
  async function stored(w: World) {
    const [line] = await db
      .select({
        received: orderLines.quantityFulfilled,
        returned: orderLines.quantityReturned,
        toReplace: orderLines.quantityReturnedToReplace,
      })
      .from(orderLines)
      .where(eq(orderLines.id, w.lineId));
    return line;
  }

  /** Home's purchases to receive, as its tile counts them. */
  async function toReceive(w: World) {
    const cards = body<{ cards: { kind: string; count: number | null }[] }>(
      await w.org.agent.get('/v1/home').expect(200),
    ).cards;
    return cards.find((card) => card.kind === 'toReceive')?.count;
  }

  /** Reorder's coming for the item: each purchase and what it brings. */
  async function coming(w: World) {
    return body<{ coming: { number: string; quantity: string }[] }>(
      await w.org.agent.get(`/v1/stock/reorder-points/${w.widget}`).expect(200),
    ).coming.map((entry) => [entry.number, entry.quantity]);
  }

  /** What the purchase list's outstanding filter holds. */
  async function outstanding(w: World) {
    return body<{ entries: { id: string }[] }>(
      await w.org.agent
        .get('/v1/orders?status=confirmed&direction=purchase&outstanding=true')
        .expect(200),
    ).entries.map((entry) => entry.id);
  }

  async function onHand(w: World) {
    const rows = await db
      .select({ quantity: stockLevels.quantity })
      .from(stockLevels)
      .where(
        and(
          eq(stockLevels.organizationId, w.org.organizationId),
          eq(stockLevels.variantId, w.widget),
        ),
      )
      .orderBy(asc(stockLevels.id));
    return rows.map((row) => row.quantity);
  }

  function messageOf(res: { body: unknown }): string {
    return body<{ message: string }>(res).message;
  }

  it('10 ordered, 10 received, 4 shipped back to be replaced: every reader of what is coming reads 4, Receive refuses 5 saying why and takes 4', async () => {
    const w = await world('alpha');
    expect(await toReceive(w)).toBe(0);
    expect(await coming(w)).toEqual([]);

    const sr = await raised(w, 'replace');
    await shipBack(w, sr.id).expect(200);

    expect(await stored(w)).toEqual({
      received: '10.0000',
      returned: '4.0000',
      toReplace: '4.0000',
    });
    expect(await purchase(w)).toMatchObject({
      status: 'confirmed',
      fulfillment: 'part',
      line: {
        quantityOrdered: '10.0000',
        quantityFulfilled: '10.0000',
        quantityReturned: '4.0000',
        quantityKept: '6.0000',
        quantityOutstanding: '4.0000',
        quantityReplacementToCome: '4.0000',
        isComplete: false,
      },
    });
    expect(await toReceive(w)).toBe(1);
    expect(await outstanding(w)).toEqual([w.order.id]);
    expect(await coming(w)).toEqual([[w.order.number, '4.0000']]);
    await expectFactsKept(db, w.org.organizationId);

    const refused = await w.receive('5').expect(409);
    expect(messageOf(refused)).toBe(
      `Only 4 more of WIDGET can come on ${w.order.number}: 10 ordered, 10 received and 4 shipped back to be replaced. Receive 4 here, and any more through Inventory’s Receive stock.`,
    );
    expect(await onHand(w)).toEqual(['6.0000']);

    await w.receive('4').expect(201);
    expect(await purchase(w)).toMatchObject({
      status: 'confirmed',
      fulfillment: 'all',
      line: {
        quantityFulfilled: '14.0000',
        quantityReturned: '4.0000',
        quantityKept: '10.0000',
        quantityOutstanding: '0.0000',
        quantityReplacementToCome: '0.0000',
        isComplete: true,
      },
    });
    expect(await toReceive(w)).toBe(0);
    expect(await coming(w)).toEqual([]);

    const more = await w.receive('1').expect(409);
    expect(messageOf(more)).toBe(
      `Nothing more of WIDGET can come on ${w.order.number}: 10 ordered, 14 received and 4 shipped back to be replaced. Receive any more through Inventory’s Receive stock.`,
    );
    expect(await onHand(w)).toEqual(['10.0000']);
    await expectFactsKept(db, w.org.organizationId);
  });

  it('raises nothing to be replaced for a line that wants Credit, so Receive still refuses more than was ordered', async () => {
    const w = await world('alpha');
    const sr = await raised(w, 'credit');
    await shipBack(w, sr.id).expect(200);

    expect(await stored(w)).toEqual({
      received: '10.0000',
      returned: '4.0000',
      toReplace: '0.0000',
    });
    expect((await purchase(w)).line).toMatchObject({
      quantityOutstanding: '0.0000',
      quantityReplacementToCome: '0.0000',
      isComplete: true,
    });
    expect(await coming(w)).toEqual([]);

    const refused = await w.receive('1').expect(409);
    expect(messageOf(refused)).toBe(
      'That is more than was ordered. 10 ordered, 10 already received.',
    );
  });

  it('the undo takes the 4 away again; once the replacement has come it is refused, nothing moved', async () => {
    const w = await world('alpha');
    const sr = await raised(w, 'replace');
    await shipBack(w, sr.id).expect(200);
    await undo(w, sr.id).expect(200);

    expect(await stored(w)).toEqual({
      received: '10.0000',
      returned: '0.0000',
      toReplace: '0.0000',
    });
    expect((await purchase(w)).line).toMatchObject({
      quantityOutstanding: '0.0000',
      quantityReplacementToCome: '0.0000',
      isComplete: true,
    });
    expect(await toReceive(w)).toBe(0);
    expect(await coming(w)).toEqual([]);
    await w.receive('1').expect(409);
    await expectFactsKept(db, w.org.organizationId);

    // Shipped back again, and 2 of the replacement received: the goods
    // did go back, so the ship back stands.
    await shipBack(w, sr.id).expect(200);
    await w.receive('2').expect(201);
    const refused = await undo(w, sr.id).expect(409);
    expect(messageOf(refused)).toBe(
      `A replacement for these goods has already been received on ${w.order.number}, so they did go back and the ship back stands. Record the supplier’s answer instead.`,
    );
    expect(await stored(w)).toEqual({
      received: '12.0000',
      returned: '4.0000',
      toReplace: '4.0000',
    });
    expect(await onHand(w)).toEqual(['8.0000']);
    expect((await purchase(w)).line).toMatchObject({
      quantityOutstanding: '2.0000',
      quantityReplacementToCome: '2.0000',
    });
    await expectFactsKept(db, w.org.organizationId);
  });

  it('reopens a closed purchase at a ship back with a line to be replaced, says so in its History, and the undo leaves it open; a Credit line does not reopen it', async () => {
    const w = await world('alpha');
    await w.org.agent
      .patch(`/v1/orders/${w.order.id}`)
      .send({ status: 'fulfilled' })
      .expect(204);

    const credit = await raised(w, 'credit', '1');
    await shipBack(w, credit.id).expect(200);
    expect((await purchase(w)).status).toBe('fulfilled');

    const replace = await raised(w, 'replace', '4');
    await shipBack(w, replace.id).expect(200);
    expect(await purchase(w)).toMatchObject({
      status: 'confirmed',
      fulfillment: 'part',
      line: {
        quantityOutstanding: '4.0000',
        quantityReplacementToCome: '4.0000',
      },
    });
    expect(await toReceive(w)).toBe(1);
    expect(await coming(w)).toEqual([[w.order.number, '4.0000']]);
    await expectFactsKept(db, w.org.organizationId);

    const history = body<{ entries: AuditEntry[] }>(
      await w.org.agent
        .get(`/v1/audit?resourceId=${w.order.id}`)
        .set('Accept-Language', 'en')
        .expect(200),
    ).entries.filter(
      (entry) => entry.action === 'supplier_return.shipped_back',
    );
    expect(history.map((entry) => entry.payload?.purchaseReopened)).toEqual([
      true,
      undefined,
    ]);
    expect(
      history[0].details.find((detail) => detail.field === 'Purchase reopened')
        ?.value?.text,
    ).toBe('Yes');

    await undo(w, replace.id).expect(200);
    const [order] = await db
      .select({ status: orders.status })
      .from(orders)
      .where(eq(orders.id, w.order.id));
    expect(order.status).toBe('confirmed');
    expect((await purchase(w)).line).toMatchObject({
      quantityOutstanding: '0.0000',
      isComplete: true,
    });
    expect(await toReceive(w)).toBe(0);
    await expectFactsKept(db, w.org.organizationId);
  });

  it('closes short a line whose replacement is still to come, and nothing is then coming', async () => {
    const w = await world('alpha');
    const sr = await raised(w, 'replace');
    await shipBack(w, sr.id).expect(200);

    await w.org.agent
      .post(`/v1/orders/${w.order.id}/lines/${w.lineId}/close`)
      .send({ reason: 'The supplier credited it instead' })
      .expect(204);

    expect((await purchase(w)).line).toMatchObject({
      quantityOutstanding: '0.0000',
      quantityReplacementToCome: '0.0000',
      isComplete: true,
    });
    expect(await toReceive(w)).toBe(0);
    expect(await coming(w)).toEqual([]);
    await expectFactsKept(db, w.org.organizationId);
  });

  describe('what a return’s line says its purchase still expects (S19a)', () => {
    /**
     * Each line of the return as its read sends it: its answer, its figure
     * and where it stands against its purchase.
     */
    async function lines(w: World, id: string) {
      return body<{
        supplierReturn: {
          lines: {
            answerWanted: string;
            answer: string | null;
            replacementToCome: string | null;
            replacement: string | null;
          }[];
        };
      }>(
        await w.org.agent.get(`/v1/supplier-returns/${id}`).expect(200),
      ).supplierReturn.lines.map((line) => [
        line.answerWanted,
        line.answer,
        line.replacementToCome,
        line.replacement,
      ]);
    }

    /** Every line answered alike, Credit's credit being 20.00 CAD. */
    async function answered(w: World, id: string, answer: string) {
      const read = body<{ supplierReturn: { lines: { id: string }[] } }>(
        await w.org.agent.get(`/v1/supplier-returns/${id}`).expect(200),
      );
      await w.org.agent
        .post(`/v1/supplier-returns/${id}/answer`)
        .send({
          lines: read.supplierReturn.lines.map((line) => ({
            lineId: line.id,
            answer,
          })),
          ...(answer === 'credit' && {
            credits: [
              {
                currency: 'CAD',
                kind: 'credit_note',
                creditDate: '2026-12-17',
                amount: '20.00',
              },
            ],
          }),
        })
        .expect(204);
    }

    it('sends it once shipped back wanting Replace, whatever the answer, and none once the line is closed short', async () => {
      const w = await world('alpha');
      const sr = await raised(w, 'replace');
      expect(await lines(w, sr.id)).toEqual([['replace', null, null, null]]);

      await shipBack(w, sr.id).expect(200);
      expect(await lines(w, sr.id)).toEqual([
        ['replace', null, '4.0000', null],
      ]);

      // The answer is a record: Credit leaves the purchase expecting 4.
      await answered(w, sr.id, 'credit');
      expect(await lines(w, sr.id)).toEqual([
        ['replace', 'credit', '4.0000', 'waiting'],
      ]);
      expect((await purchase(w)).line.quantityReplacementToCome).toBe('4.0000');

      await w.org.agent
        .post(`/v1/orders/${w.order.id}/lines/${w.lineId}/close`)
        .send({ reason: 'The supplier credited it instead' })
        .expect(204);
      expect(await lines(w, sr.id)).toEqual([
        ['replace', 'credit', null, null],
      ]);
    });

    it('sends what is still to come as the replacement is received, and none once it has all come; none on a line wanting Credit', async () => {
      const w = await world('alpha');
      const sr = await raised(w, 'replace');
      await shipBack(w, sr.id).expect(200);
      await answered(w, sr.id, 'none');

      await w.receive('3').expect(201);
      expect(await lines(w, sr.id)).toEqual([
        ['replace', 'none', '1.0000', 'waiting'],
      ]);
      await w.receive('1').expect(201);
      expect(await lines(w, sr.id)).toEqual([['replace', 'none', null, null]]);

      const credit = await raised(w, 'credit', '2');
      await shipBack(w, credit.id).expect(200);
      expect(await lines(w, credit.id)).toEqual([['credit', null, null, null]]);
      await answered(w, credit.id, 'replace');
      expect(await lines(w, credit.id)).toEqual([
        ['credit', 'replace', null, 'unexpected'],
      ]);
    });
  });
});
