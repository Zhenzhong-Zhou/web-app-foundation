import type { INestApplication } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { vi } from 'vitest';

import { addDays } from '../src/common/today';
import { formatDay } from '../src/core/documents/format';
import { PdfRenderer } from '../src/core/documents/pdf-renderer.service';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  lots,
  orders,
  organizations,
  pickListLines,
  pickLists,
  shipments,
  stockMovements,
} from '../src/database/schema';
import { shortDated } from '../src/modules/stock/not-expired';
import { wordsOf } from './utils/document-words';
import {
  addMember,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  createVariant,
  customRole,
  registerOrganization,
} from './utils/fixtures';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';
import { shippedSale } from './utils/sales';
import { inDays } from './utils/time-zones';

interface PickListResponse {
  id: string;
  number: number;
  printedAt: string;
  locationId: string;
  locationName: string;
  locationPath: string[];
}

interface PlacesResponse {
  places: {
    locationId: string;
    lines: {
      lineId: string;
      canShip: string;
      printed?: string;
      moreThanPrinted?: string;
    }[];
  }[];
}

interface PlanResponse {
  pickList: PickListResponse | null;
  lines: {
    lineId: string;
    asPrinted?: boolean;
    printed: {
      code: string;
      locationName: string | null;
      quantity: string;
      onHand: string;
      shortBy: string | null;
      expired: boolean;
      shortDated: boolean;
    }[];
  }[];
}

/**
 * A sale's pick list (ADR-097, R6 to R8): printed from a place, stored
 * with its lines, drawn as a PDF in its reader's language, and followed
 * by Ship, which never swaps a printed lot silently. And the picking note
 * (R7), which no customer document prints.
 */
describe('Pick lists (e2e)', () => {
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

  /**
   * Main warehouse: Zone A with shelves A1 and A2, Zone B with B1. CALM-90
   * tracks lots: EARLY, 5 on A1 and 10 on A2; LATE, 20 on B1; GONE, 6 on
   * A2, expired a week ago. SCOOP has no lot: 4 on A2, 10 on B1. A
   * confirmed sale of 40 CALM-90 and 6 SCOOP, so 35 CALM-90 can ship.
   */
  async function warehouse(org: Org, pickingNote?: string) {
    const partnerId = await createPartner(org.agent, {
      name: 'Harbour Health',
    });
    const place = (type: string, name: string, parentId?: string) =>
      createLocation(org.agent, { type, name, parentId });
    const site = await place('site', 'Main warehouse');
    const zoneA = await place('zone', 'Zone A', site);
    const zoneB = await place('zone', 'Zone B', site);
    const a2 = await place('shelf', 'A2', zoneA);
    const a1 = await place('shelf', 'A1', zoneA);
    const b1 = await place('shelf', 'B1', zoneB);
    const elsewhere = await place('site', 'Overflow');

    const variant = (sku: string, tracksLots: boolean) =>
      createVariant(org.agent, {
        type: 'good',
        name: sku === 'CALM-90' ? 'Calm 90ct bottle' : 'Shipping scoop',
        variant: { sku, tracksLots },
      });
    const calm = await variant('CALM-90', true);
    const scoop = await variant('SCOOP', false);

    const receive = (
      variantId: string,
      locationId: string,
      quantity: string,
      lot?: { code: string; expiresAt: string },
    ) =>
      org.agent
        .post('/v1/stock/movements')
        .send({
          variantId,
          toLocationId: locationId,
          quantity,
          reason: 'receipt',
          lot,
        })
        .expect(201);

    await receive(calm, a1, '5', { code: 'EARLY', expiresAt: inDays(30) });
    await receive(calm, a2, '10', {
      code: 'EARLY',
      expiresAt: inDays(30),
    });
    await receive(calm, b1, '20', { code: 'LATE', expiresAt: inDays(180) });
    await receive(calm, a2, '6', { code: 'GONE', expiresAt: inDays(-7) });
    await receive(scoop, a2, '4');
    await receive(scoop, b1, '10');

    const order = body<{
      order: {
        id: string;
        number: string;
        lines: { id: string; variantId: string }[];
      };
    }>(
      await org.agent
        .post('/v1/orders')
        .send({
          partnerId,
          direction: 'sale',
          pickingNote,
          lines: [
            {
              variantId: calm,
              quantityOrdered: '40',
              unitPrice: '10',
              currency: 'CAD',
            },
            {
              variantId: scoop,
              quantityOrdered: '6',
              unitPrice: '1',
              currency: 'CAD',
            },
          ],
        })
        .expect(201),
    ).order;
    await org.agent
      .patch(`/v1/orders/${order.id}`)
      .send({ status: 'confirmed' })
      .expect(204);
    const lineOf = (variantId: string) =>
      order.lines.find((line) => line.variantId === variantId)!.id;

    return {
      partnerId,
      site,
      zoneA,
      a1,
      a2,
      b1,
      elsewhere,
      calm,
      scoop,
      order,
      calmLine: lineOf(calm),
      scoopLine: lineOf(scoop),
    };
  }

  type Warehouse = Awaited<ReturnType<typeof warehouse>>;

  function print(org: Org, orderId: string, fromLocationId: string) {
    return org.agent
      .post(`/v1/orders/${orderId}/pick-lists`)
      .send({ fromLocationId });
  }

  async function printed(org: Org, w: Warehouse, from = w.site) {
    return body<{ pickList: PickListResponse }>(
      await print(org, w.order.id, from).expect(201),
    ).pickList;
  }

  /** Every word a PDF route drew, read from the definition it rendered. */
  async function drawn(org: Org, path: string): Promise<string> {
    const render = vi.spyOn(app.get(PdfRenderer), 'render');
    try {
      const res = await org.agent.get(path).responseType('blob').expect(200);
      expect((res.body as Buffer).toString('latin1')).toMatch(/^%PDF-/);
      const [definition] = render.mock.calls.at(-1)!;
      return wordsOf(definition);
    } finally {
      render.mockRestore();
    }
  }

  function pdfOf(w: Warehouse, list: PickListResponse, query = '') {
    return `/v1/orders/${w.order.id}/pick-lists/${list.id}/pdf${query}`;
  }

  async function lotId(code: string) {
    const [lot] = await db.select().from(lots).where(eq(lots.code, code));
    return lot.id;
  }

  describe('printing', () => {
    it('prints what can ship now from a whole site, one lot on one shelf a line in shelf order, and says at its top what cannot (R6)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(
        alpha,
        'Full cases only. Leave at the side door.',
      );

      const list = await printed(alpha, w);
      expect(list).toMatchObject({
        number: 1,
        locationId: w.site,
        locationName: 'Main warehouse',
        locationPath: [],
      });

      // Stored as printed: by shelf in path order, the expired never, and
      // what could not be picked after the lines, with no shelf.
      const lines = await db
        .select({
          lot: pickListLines.lotId,
          shelf: pickListLines.locationId,
          quantity: pickListLines.quantity,
          position: pickListLines.position,
        })
        .from(pickListLines)
        .where(eq(pickListLines.pickListId, list.id))
        .orderBy(asc(pickListLines.position));
      const early = await lotId('EARLY');
      const late = await lotId('LATE');
      expect(
        lines.map(({ lot, shelf, quantity }) => [lot, shelf, quantity]),
      ).toEqual([
        [early, w.a1, '5.0000'],
        [early, w.a2, '10.0000'],
        [null, w.a2, '4.0000'],
        [late, w.b1, '20.0000'],
        [null, w.b1, '2.0000'],
        [null, null, '5.0000'],
      ]);

      const words = await drawn(alpha, pdfOf(w, list));
      for (const part of [
        said('en', 'documents.pickList'),
        said('en', 'documents.pickList.internal'),
        said('en', 'documents.pickList.print', { number: 1 }),
        said('en', 'documents.orderNumber', { number: w.order.number }),
        said('en', 'documents.pickList.customer', { name: 'Harbour Health' }),
        said('en', 'documents.pickList.fromWhole', {
          place: 'Main warehouse',
        }),
        said('en', 'documents.pickList.note', {
          note: 'Full cases only. Leave at the side door.',
        }),
        'CALM-90 Calm 90ct bottle: the list covers 35 of 40',
        'Zone A › A1',
        'Zone B › B1',
        'Calm 90ct bottle',
        formatDay(inDays(30), 'en-CA'),
        said('en', 'documents.pickList.picked'),
        said('en', 'documents.pickList.done'),
        said('en', 'documents.pickList.otherLot'),
        said('en', 'documents.pickList.rule'),
        said('en', 'documents.pickList.pickedBy'),
        said('en', 'documents.pickList.checkedBy'),
      ]) {
        expect(words).toContain(part);
      }
      expect(words).toContain('Printed ');
      expect(words).not.toContain('GONE');
      // The lines in shelf order, one walk.
      expect(words.indexOf('Zone A › A1')).toBeLessThan(
        words.indexOf('Zone A › A2'),
      );
      expect(words.indexOf('Zone A › A2')).toBeLessThan(
        words.indexOf('Zone B › B1'),
      );

      // The order's page reads the latest; the Activity log keeps the
      // print and its place, never its lines.
      const detail = body<{ pickList: PickListResponse | null }>(
        await alpha.agent.get(`/v1/orders/${w.order.id}`).expect(200),
      );
      expect(detail.pickList).toMatchObject({ id: list.id, number: 1 });
      const [entry] = await db
        .select({ payload: auditLog.payload })
        .from(auditLog)
        .where(eq(auditLog.action, 'order.pick_list_printed'));
      expect(entry.payload).toEqual({
        number: '1',
        locationId: { id: w.site, label: 'Main warehouse' },
      });
    });

    it('lists no lot with fewer days left than the customer needs, and says their days at its top (2a)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await alpha.agent
        .patch(`/v1/partners/${w.partnerId}`)
        .send({ minDaysLeft: 60 })
        .expect(204);

      // EARLY, 30 days left, is left out: 20 of LATE alone for CALM-90.
      const list = await printed(alpha, w);
      const lines = await db
        .select({
          lot: pickListLines.lotId,
          shelf: pickListLines.locationId,
          quantity: pickListLines.quantity,
        })
        .from(pickListLines)
        .where(eq(pickListLines.pickListId, list.id))
        .orderBy(asc(pickListLines.position));
      expect(
        lines.map(({ lot, shelf, quantity }) => [lot, shelf, quantity]),
      ).toEqual([
        [null, w.a2, '4.0000'],
        [await lotId('LATE'), w.b1, '20.0000'],
        [null, w.b1, '2.0000'],
        [null, null, '20.0000'],
      ]);

      const words = await drawn(alpha, pdfOf(w, list));
      expect(words).toContain(
        said('en', 'documents.pickList.minDaysLeft', { days: 60 }),
      );
      expect(words).toContain(
        'CALM-90 Calm 90ct bottle: the list covers 20 of 40',
      );
      expect(words).not.toContain('EARLY');
    });

    it('numbers a second print 2 and names the first it replaces, every print kept', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);

      const first = await printed(alpha, w);
      const second = await printed(alpha, w, w.zoneA);
      expect(second.number).toBe(2);
      expect(second.locationPath).toEqual(['Main warehouse']);

      const words = await drawn(alpha, pdfOf(w, second));
      expect(words).toContain(
        said('en', 'documents.pickList.printReplaces', {
          number: 2,
          before: 1,
          when: '',
        }).trimEnd(),
      );
      expect(words).toContain(
        said('en', 'documents.pickList.fromWhole', {
          place: 'Main warehouse › Zone A',
        }),
      );
      // From the zone, a shelf by its name below it.
      expect(words).toContain(' A1 ');
      expect(words).not.toContain('Zone A › A1');

      // The first is kept, and still drawn as it was printed.
      expect(
        await db
          .select()
          .from(pickLists)
          .where(eq(pickLists.orderId, w.order.id)),
      ).toHaveLength(2);
      expect(await drawn(alpha, pdfOf(w, first))).toContain('Zone B › B1');
    });

    it('prints in the language of whoever opens it, never the customer’s (5a)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      const list = await printed(alpha, w);

      const french = await drawn(alpha, pdfOf(w, list, '?locale=fr-CA'));
      expect(french).toContain(said('fr-CA', 'documents.pickList'));
      expect(french).not.toContain(said('en', 'documents.pickList.internal'));
      const chinese = await drawn(alpha, pdfOf(w, list, '?locale=zh-Hans'));
      expect(chinese).toContain(said('zh-Hans', 'documents.pickList'));
    });

    it('refuses a draft, a cancelled, a fully shipped order and a purchase, saying why', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      const message = (res: { body: unknown }) =>
        body<{ message: string }>(res).message;

      // Shipped in full: everything there was, the rest closed short.
      await alpha.agent
        .post(`/v1/orders/${w.order.id}/shipments`)
        .send({
          fromLocationId: w.site,
          lines: [
            { lineId: w.calmLine, quantity: '35' },
            { lineId: w.scoopLine, quantity: '6' },
          ],
        })
        .expect(201);
      await alpha.agent
        .post(`/v1/orders/${w.order.id}/lines/${w.calmLine}/close`)
        .send({ reason: 'The rest expired' })
        .expect((res) => expect([200, 204]).toContain(res.status));
      expect(message(await print(alpha, w.order.id, w.site).expect(409))).toBe(
        said('en', 'orders.pickList.shipped'),
      );

      const partnerId = (
        await db.select().from(orders).where(eq(orders.id, w.order.id))
      )[0].partnerId;
      const draft = body<{ order: { id: string } }>(
        await alpha.agent
          .post('/v1/orders')
          .send({
            partnerId,
            direction: 'sale',
            lines: [{ variantId: w.calm, quantityOrdered: '5' }],
          })
          .expect(201),
      ).order;
      expect(message(await print(alpha, draft.id, w.site).expect(409))).toBe(
        said('en', 'orders.pickList.draft'),
      );

      await alpha.agent
        .patch(`/v1/orders/${draft.id}`)
        .send({ status: 'cancelled' })
        .expect(204);
      expect(message(await print(alpha, draft.id, w.site).expect(409))).toBe(
        said('en', 'orders.pickList.cancelled'),
      );

      const purchase = body<{ order: { id: string } }>(
        await alpha.agent
          .post('/v1/orders')
          .send({
            partnerId,
            direction: 'purchase',
            lines: [{ variantId: w.calm, quantityOrdered: '5' }],
          })
          .expect(201),
      ).order;
      expect(message(await print(alpha, purchase.id, w.site).expect(400))).toBe(
        said('en', 'orders.pickList.purchase'),
      );

      // Nothing stored by any of them.
      expect(await db.select().from(pickLists)).toHaveLength(0);
    });

    it('refuses a place holding none of the order, and another organization’s order and print', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const w = await warehouse(alpha);

      const refused = await print(alpha, w.order.id, w.elsewhere).expect(409);
      expect(body<{ message: string }>(refused).message).toBe(
        said('en', 'orders.pickList.nothingHere'),
      );

      const list = await printed(alpha, w);
      await print(beta, w.order.id, w.site).expect(404);
      await beta.agent.get(pdfOf(w, list)).expect(404);
    });
  });

  describe('Ship following the latest print (R8)', () => {
    function ship(org: Org, w: Warehouse, lines: Record<string, unknown>[]) {
      return org.agent
        .post(`/v1/orders/${w.order.id}/shipments`)
        .send({ fromLocationId: w.site, lines });
    }

    async function shippedLots() {
      const moved = await db
        .select({
          code: lots.code,
          from: stockMovements.fromLocationId,
          quantity: stockMovements.quantity,
        })
        .from(stockMovements)
        .innerJoin(lots, eq(lots.id, stockMovements.lotId))
        .where(eq(stockMovements.reason, 'shipment'))
        .orderBy(stockMovements.id);
      return moved.map((row) => [row.code, row.from, row.quantity]);
    }

    it('ships the printed lots exactly, never a lot received since that expires sooner', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);

      // Arrived after the print, and first to expire: Ship still takes
      // what the picker was told to take.
      await alpha.agent
        .post('/v1/stock/movements')
        .send({
          variantId: w.calm,
          toLocationId: w.b1,
          quantity: '50',
          reason: 'receipt',
          lot: { code: 'SOONER', expiresAt: inDays(10) },
        })
        .expect(201);

      const plan = body<PlanResponse>(
        await alpha.agent
          .post(`/v1/orders/${w.order.id}/shipments/preview`)
          .send({
            fromLocationId: w.site,
            lines: [{ lineId: w.calmLine, quantity: '35' }],
          })
          .expect(200),
      );
      expect(plan.pickList?.number).toBe(1);
      expect(
        plan.lines[0].printed.map((lot) => [
          lot.code,
          lot.locationName,
          lot.quantity,
          lot.shortBy,
        ]),
      ).toEqual([
        ['EARLY', 'A1', '5.0000', null],
        ['EARLY', 'A2', '10.0000', null],
        ['LATE', 'B1', '20.0000', null],
      ]);

      await ship(alpha, w, [{ lineId: w.calmLine, quantity: '35' }]).expect(
        201,
      );
      expect(await shippedLots()).toEqual([
        ['EARLY', w.a1, '5.0000'],
        ['EARLY', w.a2, '10.0000'],
        ['LATE', w.b1, '20.0000'],
      ]);

      // Shipped since, the line no longer follows the print.
      const after = body<PlanResponse>(
        await alpha.agent
          .post(`/v1/orders/${w.order.id}/shipments/preview`)
          .send({
            fromLocationId: w.site,
            lines: [{ lineId: w.calmLine, quantity: '5' }],
          })
          .expect(200),
      );
      expect(after.lines[0].printed).toEqual([]);
    });

    it('marks a printed lot with fewer days left than the customer now needs, and still ships it as printed (2a, A8)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);
      // Set after the print: EARLY, 30 days left, is short of 60.
      await alpha.agent
        .patch(`/v1/partners/${w.partnerId}`)
        .send({ minDaysLeft: 60 })
        .expect(204);

      const plan = body<PlanResponse>(
        await alpha.agent
          .post(`/v1/orders/${w.order.id}/shipments/preview`)
          .send({
            fromLocationId: w.site,
            lines: [{ lineId: w.calmLine, quantity: '35' }],
          })
          .expect(200),
      );
      expect(
        plan.lines[0].printed.map((lot) => [lot.code, lot.shortDated]),
      ).toEqual([
        ['EARLY', true],
        ['EARLY', true],
        ['LATE', false],
      ]);

      await ship(alpha, w, [{ lineId: w.calmLine, quantity: '35' }]).expect(
        201,
      );
      expect(await shippedLots()).toEqual([
        ['EARLY', w.a1, '5.0000'],
        ['EARLY', w.a2, '10.0000'],
        ['LATE', w.b1, '20.0000'],
      ]);
    });

    it('marks a printed lot that has expired since the print, and refuses Ship, nothing moved, naming it (R8)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);
      // EARLY's last day passes after the print.
      await db
        .update(lots)
        .set({ expiry: 'date', expiresAt: inDays(-1) })
        .where(eq(lots.code, 'EARLY'));

      const plan = body<PlanResponse>(
        await alpha.agent
          .post(`/v1/orders/${w.order.id}/shipments/preview`)
          .send({
            fromLocationId: w.site,
            lines: [{ lineId: w.calmLine, quantity: '35' }],
          })
          .expect(200),
      );
      expect(
        plan.lines[0].printed.map((lot) => [lot.code, lot.expired]),
      ).toEqual([
        ['EARLY', true],
        ['EARLY', true],
        ['LATE', false],
      ]);

      const refused = await ship(alpha, w, [
        { lineId: w.calmLine, quantity: '35' },
      ]).expect(409);
      expect(
        body<{ message: string; code: string; details: unknown }>(refused),
      ).toMatchObject({
        message: said('en', 'orders.pickList.lotExpired', {
          code: 'EARLY',
          number: 1,
          sku: 'CALM-90',
        }),
        code: 'pick_list_changed',
        details: { lineId: w.calmLine },
      });
      expect(await shippedLots()).toEqual([]);
    });

    it('takes a lot with exactly the customer’s days left, and leaves out one with a day fewer (2a)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await alpha.agent
        .patch(`/v1/partners/${w.partnerId}`)
        .send({ minDaysLeft: 180 })
        .expect(204);
      await db
        .update(lots)
        .set({ expiresAt: inDays(179) })
        .where(eq(lots.code, 'EARLY'));
      await db
        .update(lots)
        .set({ expiresAt: inDays(180) })
        .where(eq(lots.code, 'LATE'));

      // EARLY, 179 days left, would go first; it is short of 180.
      await ship(alpha, w, [{ lineId: w.calmLine, quantity: '20' }]).expect(
        201,
      );
      expect(await shippedLots()).toEqual([['LATE', w.b1, '20.0000']]);
    });

    it('names the lot and the gap after 10 units are moved away, and refuses Ship, nothing moved, until its lots are chosen', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);

      await alpha.agent
        .post('/v1/stock/movements')
        .send({
          variantId: w.calm,
          lotId: await lotId('LATE'),
          fromLocationId: w.b1,
          toLocationId: w.elsewhere,
          quantity: '10',
          reason: 'transfer',
        })
        .expect(201);

      const plan = body<PlanResponse>(
        await alpha.agent
          .post(`/v1/orders/${w.order.id}/shipments/preview`)
          .send({
            fromLocationId: w.site,
            lines: [{ lineId: w.calmLine, quantity: '35' }],
          })
          .expect(200),
      );
      expect(
        plan.lines[0].printed.find((lot) => lot.code === 'LATE'),
      ).toMatchObject({
        quantity: '20.0000',
        onHand: '10.0000',
        shortBy: '10.0000',
      });

      const refused = await ship(alpha, w, [
        { lineId: w.calmLine, quantity: '25' },
        { lineId: w.scoopLine, quantity: '6' },
      ]).expect(409);
      expect(
        body<{ message: string; code: string; details: unknown }>(refused),
      ).toMatchObject({
        message: said('en', 'orders.pickList.lotShort', {
          code: 'LATE',
          onHand: '10',
          number: 1,
          quantity: '20',
          shortBy: '10',
          sku: 'CALM-90',
        }),
        code: 'pick_list_changed',
        details: { lineId: w.calmLine },
      });
      expect(await shippedLots()).toEqual([]);
      expect(
        await db
          .select()
          .from(stockMovements)
          .where(eq(stockMovements.reason, 'shipment')),
      ).toHaveLength(0);

      // A quantity other than the print's is refused too, saying so.
      await alpha.agent
        .post(`/v1/stock/movements`)
        .send({
          variantId: w.calm,
          lotId: await lotId('LATE'),
          fromLocationId: w.elsewhere,
          toLocationId: w.b1,
          quantity: '10',
          reason: 'transfer',
        })
        .expect(201);
      const other = await ship(alpha, w, [
        { lineId: w.calmLine, quantity: '30' },
      ]).expect(409);
      expect(body<{ message: string }>(other).message).toBe(
        said('en', 'orders.pickList.otherQuantity', {
          number: 1,
          printed: '35',
          sku: 'CALM-90',
          quantity: '30',
        }),
      );

      // Lots chosen by hand settle the line.
      await ship(alpha, w, [
        {
          lineId: w.calmLine,
          quantity: '30',
          lots: [
            { lotId: await lotId('EARLY'), quantity: '15' },
            { lotId: await lotId('LATE'), quantity: '15', locationId: w.b1 },
          ],
        },
      ]).expect(201);
    });

    it('follows no print made from another place, picking afresh', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w, w.zoneA);

      const plan = body<PlanResponse>(
        await alpha.agent
          .post(`/v1/orders/${w.order.id}/shipments/preview`)
          .send({
            fromLocationId: w.site,
            lines: [{ lineId: w.calmLine, quantity: '30' }],
          })
          .expect(200),
      );
      expect(plan.pickList).toBeNull();
      expect(plan.lines[0].printed).toEqual([]);
      await ship(alpha, w, [{ lineId: w.calmLine, quantity: '30' }]).expect(
        201,
      );
    });

    /** Each line's figures at one place of Ship from's read. */
    async function placeLines(org: Org, w: Warehouse, locationId: string) {
      const { places } = body<PlacesResponse>(
        await org.agent
          .get(`/v1/orders/${w.order.id}/shipments/places`)
          .expect(200),
      );
      const place = places.find((each) => each.locationId === locationId)!;
      return (lineId: string) =>
        place.lines.find((line) => line.lineId === lineId)!;
    }

    it('gives at the print’s place what it lists and how much more can ship, after a receipt and with none, and neither at another place (S20a)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);

      // No print yet: neither figure anywhere.
      const before = await placeLines(alpha, w, w.site);
      expect(before(w.calmLine)).not.toHaveProperty('printed');
      expect(before(w.calmLine)).not.toHaveProperty('moreThanPrinted');

      await printed(alpha, w);
      const atPrint = await placeLines(alpha, w, w.site);
      expect(atPrint(w.calmLine)).toMatchObject({
        canShip: '35.0000',
        printed: '35.0000',
        moreThanPrinted: '0.0000',
      });
      // Stock with no lot is never followed, so the print covers no line
      // of it.
      expect(atPrint(w.scoopLine)).not.toHaveProperty('printed');
      expect(atPrint(w.scoopLine)).not.toHaveProperty('moreThanPrinted');

      // Received after the print: 3 more can ship than the paper lists.
      await alpha.agent
        .post('/v1/stock/movements')
        .send({
          variantId: w.calm,
          toLocationId: w.a1,
          quantity: '3',
          reason: 'receipt',
          lot: { code: 'SINCE', expiresAt: inDays(90) },
        })
        .expect(201);
      const after = await placeLines(alpha, w, w.site);
      expect(after(w.calmLine)).toMatchObject({
        canShip: '38.0000',
        printed: '35.0000',
        moreThanPrinted: '3.0000',
      });

      // Another place, inside the print's own: neither.
      const zone = await placeLines(alpha, w, w.zoneA);
      expect(zone(w.calmLine).canShip).toBe('18.0000');
      expect(zone(w.calmLine)).not.toHaveProperty('printed');
      expect(zone(w.calmLine)).not.toHaveProperty('moreThanPrinted');
    });

    it('flags whether the quantity asked is the print’s, and gives no flag where the print does not cover the line (S20a)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);

      const preview = async (
        fromLocationId: string,
        lines: { lineId: string; quantity: string }[],
      ) =>
        body<PlanResponse>(
          await alpha.agent
            .post(`/v1/orders/${w.order.id}/shipments/preview`)
            .send({ fromLocationId, lines })
            .expect(200),
        ).lines;

      const asPrinted = await preview(w.site, [
        { lineId: w.calmLine, quantity: '35' },
        { lineId: w.scoopLine, quantity: '6' },
      ]);
      expect(asPrinted[0].asPrinted).toBe(true);
      expect(asPrinted[1]).not.toHaveProperty('asPrinted');

      const fewer = await preview(w.site, [
        { lineId: w.calmLine, quantity: '30' },
      ]);
      expect(fewer[0].asPrinted).toBe(false);

      // Asked of a place the print was not made from: no print to follow.
      const elsewhere = await preview(w.zoneA, [
        { lineId: w.calmLine, quantity: '15' },
      ]);
      expect(elsewhere[0]).not.toHaveProperty('asPrinted');
    });
  });

  describe('Ship needs a pick list, an organization’s choice (R14)', () => {
    /** Picked by given, which a shipment that follows a list needs while the switch is on (R16). */
    function ship(
      org: Org,
      w: Warehouse,
      lines: Record<string, unknown>[],
      fromLocationId = w.site,
      differsReason?: string,
    ) {
      return org.agent
        .post(`/v1/orders/${w.order.id}/shipments`)
        .send({ fromLocationId, lines, differsReason, pickedBy: 'Sam Wu' });
    }

    function needsList(org: Org, on: boolean) {
      return org.agent
        .patch('/v1/organization')
        .send({ shipNeedsPickList: on })
        .expect(204);
    }

    interface Read {
      shipNeedsPickList: boolean;
      places: {
        locationId: string;
        lines: { lineId: string; covered?: boolean }[];
      }[];
    }

    /** Ship from's read: the organization's flag, and each line's cover by place. */
    async function read(org: Org, w: Warehouse) {
      const places = body<Read>(
        await org.agent
          .get(`/v1/orders/${w.order.id}/shipments/places`)
          .expect(200),
      );
      return {
        needs: places.shipNeedsPickList,
        covered: (locationId: string, lineId: string) =>
          places.places
            .find((place) => place.locationId === locationId)!
            .lines.find((line) => line.lineId === lineId)!.covered,
      };
    }

    /** A refusal's code, line and message. */
    function refusal(res: { body: unknown }) {
      return body<{
        message: string;
        code: string;
        details: { lineId: string };
      }>(res);
    }

    async function shipmentsMoved() {
      return db
        .select()
        .from(stockMovements)
        .where(eq(stockMovements.reason, 'shipment'));
    }

    it('off, the default: ships with no list as before, and the read says no list is needed and covers nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);

      const before = await read(alpha, w);
      expect(before.needs).toBe(false);
      expect(before.covered(w.site, w.calmLine)).toBeUndefined();

      await ship(alpha, w, [
        { lineId: w.calmLine, quantity: '35' },
        { lineId: w.scoopLine, quantity: '6' },
      ]).expect(201);
    });

    it('on: refuses a line of each kind with no list, nothing moved, saying to print first, with its line', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await needsList(alpha, true);
      expect((await read(alpha, w)).needs).toBe(true);

      const lots = await ship(alpha, w, [
        { lineId: w.calmLine, quantity: '35' },
      ]).expect(409);
      expect(refusal(lots)).toMatchObject({
        message: said('en', 'orders.pickList.needed', {
          place: 'Main warehouse',
        }),
        code: 'pick_list_needed',
        details: { lineId: w.calmLine },
      });

      // Stock with no lot as well, and lots chosen by hand change nothing.
      const scoop = await ship(alpha, w, [
        { lineId: w.scoopLine, quantity: '6' },
      ]).expect(409);
      expect(refusal(scoop).details).toEqual({ lineId: w.scoopLine });
      await ship(alpha, w, [
        {
          lineId: w.calmLine,
          quantity: '5',
          lots: [{ lotId: await lotId('EARLY'), quantity: '5' }],
        },
      ]).expect(409);

      expect(await shipmentsMoved()).toHaveLength(0);
      expect(await db.select().from(shipments)).toHaveLength(0);
    });

    it('on: refuses a list printed from another place, which covers its own place alone', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await needsList(alpha, true);
      await printed(alpha, w, w.zoneA);

      const places = await read(alpha, w);
      expect(places.covered(w.zoneA, w.calmLine)).toBe(true);
      expect(places.covered(w.site, w.calmLine)).toBeUndefined();

      const refused = await ship(alpha, w, [
        { lineId: w.calmLine, quantity: '15' },
      ]).expect(409);
      expect(refusal(refused)).toMatchObject({
        code: 'pick_list_needed',
        message: said('en', 'orders.pickList.needed', {
          place: 'Main warehouse',
        }),
      });
      await ship(
        alpha,
        w,
        [{ lineId: w.calmLine, quantity: '15' }],
        w.zoneA,
      ).expect(201);
    });

    it('on: ships a covered line as printed, and stock with no lot the list prints by its shelf', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await needsList(alpha, true);
      await printed(alpha, w);

      const places = await read(alpha, w);
      expect(places.covered(w.site, w.calmLine)).toBe(true);
      expect(places.covered(w.site, w.scoopLine)).toBe(true);

      await ship(alpha, w, [
        { lineId: w.calmLine, quantity: '35' },
        { lineId: w.scoopLine, quantity: '6' },
      ]).expect(201);
      // Stock with no lot still leaves shelf by shelf, in path order.
      const scoops = await db
        .select({
          from: stockMovements.fromLocationId,
          quantity: stockMovements.quantity,
        })
        .from(stockMovements)
        .where(
          and(
            eq(stockMovements.reason, 'shipment'),
            eq(stockMovements.variantId, w.scoop),
          ),
        )
        .orderBy(stockMovements.id);
      expect(scoops).toEqual([
        { from: w.a2, quantity: '4.0000' },
        { from: w.b1, quantity: '2.0000' },
      ]);
    });

    it('on: ships fewer than the list by chosen lots', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await needsList(alpha, true);
      await printed(alpha, w);

      // Fewer than printed is a difference, which needs its reason while
      // the switch is on (R15).
      await ship(
        alpha,
        w,
        [
          {
            lineId: w.calmLine,
            quantity: '30',
            lots: [
              { lotId: await lotId('EARLY'), quantity: '15' },
              { lotId: await lotId('LATE'), quantity: '15', locationId: w.b1 },
            ],
          },
        ],
        w.site,
        'Five of LATE were damaged.',
      ).expect(201);
    });

    it('on: refuses a line partly shipped since the print until printed again, the other lines shipping meanwhile', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await needsList(alpha, true);
      await printed(alpha, w);

      await ship(
        alpha,
        w,
        [
          {
            lineId: w.calmLine,
            quantity: '20',
            lots: [
              { lotId: await lotId('EARLY'), quantity: '15' },
              { lotId: await lotId('LATE'), quantity: '5', locationId: w.b1 },
            ],
          },
        ],
        w.site,
        'The customer asked for 20 now.',
      ).expect(201);
      const places = await read(alpha, w);
      expect(places.covered(w.site, w.calmLine)).toBe(false);
      expect(places.covered(w.site, w.scoopLine)).toBe(true);

      const refused = await ship(alpha, w, [
        { lineId: w.calmLine, quantity: '15' },
        { lineId: w.scoopLine, quantity: '6' },
      ]).expect(409);
      expect(refusal(refused)).toMatchObject({
        message: said('en', 'orders.pickList.notOnList', {
          sku: 'CALM-90',
          number: 1,
        }),
        code: 'pick_list_needed',
        details: { lineId: w.calmLine },
      });
      // Left out, the other line ships on the list it is on.
      await ship(alpha, w, [{ lineId: w.scoopLine, quantity: '6' }]).expect(
        201,
      );

      // Printed again, the rest is on Print 2.
      const second = await printed(alpha, w);
      expect(second.number).toBe(2);
      expect((await read(alpha, w)).covered(w.site, w.calmLine)).toBe(true);
      await ship(alpha, w, [{ lineId: w.calmLine, quantity: '15' }]).expect(
        201,
      );
    });

    it('is changed only by whoever may change the organization’s settings, each change in the Activity log', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await customRole(app, alpha.organizationId, 'Shipper', [
        'orders.view',
        'orders.ship',
        'locations.view',
      ]);
      const shipper = await addMember(
        app,
        alpha,
        'shipper@example.com',
        'Shipper',
      );
      await shipper
        .patch('/v1/organization')
        .send({ shipNeedsPickList: true })
        .expect(403);

      await needsList(alpha, true);
      await needsList(alpha, false);
      const entries = await db
        .select({ payload: auditLog.payload })
        .from(auditLog)
        .where(eq(auditLog.action, 'organization.updated'))
        .orderBy(auditLog.id);
      expect(entries.map((entry) => entry.payload)).toEqual([
        { shipNeedsPickList: { from: false, to: true } },
        { shipNeedsPickList: { from: true, to: false } },
      ]);
      const { organization } = body<{
        organization: { shipNeedsPickList: boolean };
      }>(await alpha.agent.get('/v1/organization').expect(200));
      expect(organization.shipNeedsPickList).toBe(false);
    });

    it('reads its own organization’s switch alone', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      await needsList(alpha, true);
      const w = await warehouse(beta);

      expect((await read(beta, w)).needs).toBe(false);
      await ship(beta, w, [{ lineId: w.calmLine, quantity: '35' }]).expect(201);
    });
  });

  describe('a shipment’s record of its list, and what differed (R15)', () => {
    interface Difference {
      lineId: string;
      sku: string;
      lotId: string | null;
      lotCode: string | null;
      locationId: string;
      locationName: string | null;
      shipped: string | null;
      printed: string | null;
    }

    interface ShipmentRead {
      id: string;
      voidedAt: string | null;
      shippedByName: string | null;
      pickList: {
        id: string;
        number: number;
        printedAt: string;
        asPrinted: boolean;
        differences: Difference[];
        differsReason: string | null;
      } | null;
    }

    function ship(
      org: Org,
      w: Warehouse,
      lines: Record<string, unknown>[],
      differsReason?: string,
      extra: Record<string, unknown> = {},
    ) {
      return org.agent
        .post(`/v1/orders/${w.order.id}/shipments`)
        .send({ fromLocationId: w.site, lines, differsReason, ...extra });
    }

    /** The order's shipments as its Shipments tab reads them, newest first. */
    async function shipmentsOf(org: Org, w: Warehouse) {
      return body<ShipmentRead[]>(
        await org.agent.get(`/v1/orders/${w.order.id}/shipments`).expect(200),
      );
    }

    /** Each difference by its ids and quantities, as kept and compared. */
    function byIds(differences: Difference[]) {
      return differences.map((each) => [
        each.lotId,
        each.locationId,
        each.shipped,
        each.printed,
      ]);
    }

    async function shippedEntries() {
      return (
        await db
          .select({ payload: auditLog.payload })
          .from(auditLog)
          .where(eq(auditLog.action, 'order.shipped'))
          .orderBy(auditLog.id)
      ).map((entry) => entry.payload as Record<string, unknown>);
    }

    /**
     * Printed from the whole site, then shipped with the lots swapped by
     * hand: 10 of EARLY on A2 as printed, 15 of LATE on B1 where 20 were
     * printed, 10 of NEW, received on A1 since and not on the list, and
     * none of the 5 of EARLY printed on A1.
     */
    async function swapped(org: Org, w: Warehouse, differsReason?: string) {
      const list = await printed(org, w);
      await org.agent
        .post('/v1/stock/movements')
        .send({
          variantId: w.calm,
          toLocationId: w.a1,
          quantity: '10',
          reason: 'receipt',
          lot: { code: 'NEW', expiresAt: inDays(60) },
        })
        .expect(201);
      await ship(
        org,
        w,
        [
          {
            lineId: w.calmLine,
            quantity: '35',
            lots: [
              {
                lotId: await lotId('EARLY'),
                quantity: '10',
                locationId: w.a2,
              },
              { lotId: await lotId('LATE'), quantity: '15', locationId: w.b1 },
              { lotId: await lotId('NEW'), quantity: '10', locationId: w.a1 },
            ],
          },
        ],
        differsReason,
      ).expect(201);
      return list;
    }

    it('answers Ship with the order lines and the shelves it moved, counted by the server (ADR-055)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);

      // CALM-90 from A1, A2 and B1, its lots; SCOOP from among them.
      const res = await ship(alpha, w, [
        { lineId: w.calmLine, quantity: '35' },
        { lineId: w.scoopLine, quantity: '6' },
      ]).expect(201);
      expect(body<{ counts: unknown }>(res).counts).toEqual({
        orderLines: 2,
        shelves: 3,
      });
    });

    it('keeps no list for a shipment that follows none, nor a reason sent with it, and sends no one as who shipped', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);

      await ship(
        alpha,
        w,
        [
          { lineId: w.calmLine, quantity: '35' },
          { lineId: w.scoopLine, quantity: '6' },
        ],
        'Nothing printed',
      ).expect(201);

      const [shipment] = await shipmentsOf(alpha, w);
      expect(shipment.pickList).toBeNull();
      expect(shipment.shippedByName).toBeNull();
      const [row] = await db.select().from(shipments);
      expect(row).toMatchObject({ pickListId: null, differsReason: null });
      const [entry] = await shippedEntries();
      expect(Object.keys(entry).sort()).toEqual(['items', 'locationId']);
    });

    it('keeps the list a shipment followed as printed, what could not be picked no difference, and no reason sent with it', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      const list = await printed(alpha, w);

      await ship(
        alpha,
        w,
        [
          { lineId: w.calmLine, quantity: '35' },
          { lineId: w.scoopLine, quantity: '6' },
        ],
        'All as printed',
      ).expect(201);

      // Print 1 also holds the 5 of CALM-90 it could not pick, with no
      // shelf: no difference.
      const [shipment] = await shipmentsOf(alpha, w);
      expect(shipment.pickList).toEqual({
        id: list.id,
        number: 1,
        printedAt: list.printedAt,
        asPrinted: true,
        differences: [],
        differsReason: null,
        pickedByRequired: false,
        checkedByRequired: false,
      });
      const [row] = await db.select().from(shipments);
      expect(row.differsReason).toBeNull();
    });

    it('reads a line the shipment leaves out as no difference', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);

      await ship(alpha, w, [{ lineId: w.calmLine, quantity: '35' }]).expect(
        201,
      );

      const [shipment] = await shipmentsOf(alpha, w);
      expect(shipment.pickList).toMatchObject({
        asPrinted: true,
        differences: [],
      });
    });

    it('judges no line a shipment standing since the print carried before, so a second shipment beside a covered line reads as it left, while the switch is off', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);

      // Part of CALM-90 first, by hand: done with Print 1 from here.
      await ship(alpha, w, [
        {
          lineId: w.calmLine,
          quantity: '10',
          lots: [
            { lotId: await lotId('EARLY'), quantity: '10', locationId: w.a2 },
          ],
        },
      ]).expect(201);
      // The rest beside SCOOP, which Print 1 still covers.
      await ship(alpha, w, [
        { lineId: w.calmLine, quantity: '25' },
        { lineId: w.scoopLine, quantity: '6' },
      ]).expect(201);

      const [second] = await shipmentsOf(alpha, w);
      expect(second.pickList).toMatchObject({
        number: 1,
        asPrinted: true,
        differences: [],
      });
    });

    it('reads stock with no lot taken from another shelf than printed as its difference, by its place, shipped without a reason while the switch is off', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);
      // The 4 of SCOOP printed on A2 moved to B1 since the print.
      await alpha.agent
        .post('/v1/stock/movements')
        .send({
          variantId: w.scoop,
          fromLocationId: w.a2,
          toLocationId: w.b1,
          quantity: '4',
          reason: 'transfer',
        })
        .expect(201);

      await ship(alpha, w, [{ lineId: w.scoopLine, quantity: '6' }]).expect(
        201,
      );

      const [shipment] = await shipmentsOf(alpha, w);
      expect(shipment.pickList).toMatchObject({
        asPrinted: false,
        differsReason: null,
      });
      expect(shipment.pickList!.differences).toEqual([
        expect.objectContaining({
          lineId: w.scoopLine,
          sku: 'SCOOP',
          lotId: null,
          lotCode: null,
          locationId: w.a2,
          locationName: 'A2',
          shipped: null,
          printed: '4.0000',
        }),
        expect.objectContaining({
          lotId: null,
          locationId: w.b1,
          locationName: 'B1',
          shipped: '6.0000',
          printed: '2.0000',
        }),
      ]);
    });

    it('reads fewer of a printed lot, a lot not on the list and a printed lot left behind, each as its difference, with the reason given', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await swapped(alpha, w, '  Five of LATE had crushed caps.  ');

      const [shipment] = await shipmentsOf(alpha, w);
      expect(shipment.pickList).toMatchObject({
        number: 1,
        asPrinted: false,
        differsReason: 'Five of LATE had crushed caps.',
      });
      // In the list's order, then what it did not print.
      expect(byIds(shipment.pickList!.differences)).toEqual([
        [await lotId('EARLY'), w.a1, null, '5.0000'],
        [await lotId('LATE'), w.b1, '15.0000', '20.0000'],
        [await lotId('NEW'), w.a1, '10.0000', null],
      ]);
      expect(
        shipment.pickList!.differences.map((each) => [
          each.lotCode,
          each.locationName,
        ]),
      ).toEqual([
        ['EARLY', 'A1'],
        ['LATE', 'B1'],
        ['NEW', 'A1'],
      ]);
    });

    it('leaves the differences as they were when a lot’s code is corrected and a place renamed after Ship, by their ids', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await swapped(alpha, w);
      const before = (await shipmentsOf(alpha, w))[0].pickList!.differences;

      await alpha.agent
        .patch(`/v1/stock/lots/${await lotId('LATE')}`)
        .send({ madeHere: true, code: 'LATE-B', reason: 'Typed wrong' })
        .expect(204);
      await alpha.agent
        .patch(`/v1/locations/${w.b1}`)
        .send({ name: 'B1 east' })
        .expect(204);

      const after = (await shipmentsOf(alpha, w))[0].pickList!.differences;
      expect(byIds(after)).toEqual(byIds(before));
      expect(after[1]).toMatchObject({
        lotCode: 'LATE-B',
        locationName: 'B1 east',
      });
    });

    it('on: refuses a Ship that differs with no reason, at its field and nothing moved, and ships it with one', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await alpha.agent
        .patch('/v1/organization')
        .send({ shipNeedsPickList: true })
        .expect(204);
      await printed(alpha, w);
      const lines = [
        {
          lineId: w.calmLine,
          quantity: '30',
          lots: [
            { lotId: await lotId('EARLY'), quantity: '15' },
            { lotId: await lotId('LATE'), quantity: '15', locationId: w.b1 },
          ],
        },
      ];

      // Picked by given, as the switch asks of a list followed (R16).
      const signed = { pickedBy: 'Sam Wu' };
      for (const reason of [undefined, '   ']) {
        const refused = await ship(alpha, w, lines, reason, signed).expect(409);
        expect(body<{ message: string; code: string }>(refused)).toMatchObject({
          message: said('en', 'orders.pickList.reasonNeeded', { number: 1 }),
          code: 'pick_list_reason_needed',
        });
      }
      expect(await db.select().from(shipments)).toHaveLength(0);
      expect(
        await db
          .select()
          .from(stockMovements)
          .where(eq(stockMovements.reason, 'shipment')),
      ).toHaveLength(0);

      await ship(alpha, w, lines, 'Five short on B1.', signed).expect(201);
      const [shipment] = await shipmentsOf(alpha, w);
      expect(shipment.pickList).toMatchObject({
        asPrinted: false,
        differsReason: 'Five short on B1.',
      });
      expect(byIds(shipment.pickList!.differences)).toEqual([
        [await lotId('LATE'), w.b1, '15.0000', '20.0000'],
      ]);
    });

    it('still reads its list and what differed once voided', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      const list = await swapped(alpha, w, 'Crushed caps');
      const [before] = await shipmentsOf(alpha, w);

      await alpha.agent
        .post(`/v1/orders/${w.order.id}/shipments/${before.id}/void`)
        .send({ reason: 'Packed from the wrong order' })
        .expect(204);

      const [after] = await shipmentsOf(alpha, w);
      expect(after.voidedAt).not.toBeNull();
      expect(after.pickList).toEqual(before.pickList);
      expect(after.pickList).toMatchObject({ id: list.id, asPrinted: false });
    });

    it('names in the Activity log the list followed, whether it left as printed, how many differences and that a reason was given, never its words', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      const list = await swapped(alpha, w, 'Crushed caps on five');
      await ship(alpha, w, [{ lineId: w.scoopLine, quantity: '6' }]).expect(
        201,
      );

      const [differing, asPrinted] = await shippedEntries();
      expect(differing).toMatchObject({
        pickListId: { id: list.id, label: '1' },
        asPrinted: false,
        differences: 3,
        differsReasonGiven: true,
      });
      expect(JSON.stringify(differing)).not.toContain('Crushed caps');
      expect(asPrinted).toMatchObject({
        pickListId: { id: list.id, label: '1' },
        asPrinted: true,
        differences: 0,
        differsReasonGiven: false,
      });

      // In words, newest first: the list by its print's number, with no
      // link, since a pick list has no page of its own.
      const { entries } = body<{
        entries: {
          details: {
            field: string;
            value: { text: string; link?: unknown } | null;
          }[];
        }[];
      }>(
        await alpha.agent
          .get('/v1/audit?action=order.shipped')
          .set('Accept-Language', 'en')
          .expect(200),
      );
      const words = Object.fromEntries(
        entries[1].details.map((detail) => [detail.field, detail.value]),
      );
      expect(words).toMatchObject({
        'Pick list': { text: '1', link: null },
        'As printed': { text: 'No' },
        Differences: { text: '3' },
        'Reason given': { text: 'Yes' },
      });
    });

    it('gives the list followed only to whoever may ship and see places, and reads no other organization’s list or shipment', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const w = await warehouse(alpha);
      const list = await swapped(alpha, w, 'Crushed caps');

      await customRole(app, alpha.organizationId, 'Sales', [
        'orders.view',
        'locations.view',
      ]);
      const sales = await addMember(app, alpha, 'sales@example.com', 'Sales');
      const [seen] = body<ShipmentRead[]>(
        await sales.get(`/v1/orders/${w.order.id}/shipments`).expect(200),
      );
      // Nor who shipped, which goes only beside a list or a name.
      expect(seen.pickList).toBeNull();
      expect(seen.shippedByName).toBeNull();

      // Another organization's order holds no shipment for it to read.
      expect(
        body<ShipmentRead[]>(
          await beta.agent
            .get(`/v1/orders/${w.order.id}/shipments`)
            .expect(200),
        ),
      ).toEqual([]);
      await beta.agent.get(pdfOf(w, list)).expect(404);
    });
  });

  describe('the names signed on the list, and a second person’s check (R16)', () => {
    interface Named {
      id: string;
      shippedByName: string;
      pickedBy: string | null;
      checkedBy: string | null;
      pickList: {
        pickedByRequired: boolean;
        checkedByRequired: boolean;
      } | null;
    }

    /** All that can ship from the whole site, as Print 1 lists it. */
    const AS_PRINTED = (w: Warehouse) => [
      { lineId: w.calmLine, quantity: '35' },
      { lineId: w.scoopLine, quantity: '6' },
    ];

    function ship(org: Org, w: Warehouse, names: Record<string, unknown>) {
      return org.agent
        .post(`/v1/orders/${w.order.id}/shipments`)
        .send({ fromLocationId: w.site, lines: AS_PRINTED(w), ...names });
    }

    function correct(
      org: Org,
      w: Warehouse,
      shipmentId: string,
      fields: Record<string, unknown>,
    ) {
      return org.agent
        .patch(`/v1/orders/${w.order.id}/shipments/${shipmentId}`)
        .send(fields);
    }

    function switches(org: Org, fields: Record<string, boolean>) {
      return org.agent.patch('/v1/organization').send(fields);
    }

    async function shipmentsOf(org: Org, w: Warehouse) {
      return body<Named[]>(
        await org.agent.get(`/v1/orders/${w.order.id}/shipments`).expect(200),
      );
    }

    /** Which names Ship from's read says the organization requires. */
    async function required(org: Org, w: Warehouse) {
      const read = body<{
        pickedByRequired: boolean;
        checkedByRequired: boolean;
      }>(
        await org.agent
          .get(`/v1/orders/${w.order.id}/shipments/places`)
          .expect(200),
      );
      return [read.pickedByRequired, read.checkedByRequired];
    }

    function refusal(res: { body: unknown }) {
      return body<{ message: string; code: string }>(res);
    }

    async function nothingShipped() {
      expect(await db.select().from(shipments)).toHaveLength(0);
      expect(
        await db
          .select()
          .from(stockMovements)
          .where(eq(stockMovements.reason, 'shipment')),
      ).toHaveLength(0);
    }

    async function entries(action: string) {
      return (
        await db
          .select({ payload: auditLog.payload })
          .from(auditLog)
          .where(eq(auditLog.action, action))
          .orderBy(auditLog.id)
      ).map((entry) => entry.payload as Record<string, unknown>);
    }

    it('keeps both names as typed, trimmed, read back on the order’s shipments and held as given in the Activity log', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);
      expect(await required(alpha, w)).toEqual([false, false]);

      await ship(alpha, w, {
        pickedBy: '  Sam Wu ',
        checkedBy: ' Dana Lee',
      }).expect(201);

      const [shipment] = await shipmentsOf(alpha, w);
      expect(shipment).toMatchObject({
        shippedByName: 'Owner',
        pickedBy: 'Sam Wu',
        checkedBy: 'Dana Lee',
        pickList: { pickedByRequired: false, checkedByRequired: false },
      });
      const [entry] = await entries('order.shipped');
      expect(entry).toMatchObject({
        pickedBy: 'Sam Wu',
        checkedBy: 'Dana Lee',
      });

      // A reader who may not see the list still reads the names, as the
      // carrier is read.
      await customRole(app, alpha.organizationId, 'Sales', ['orders.view']);
      const sales = await addMember(app, alpha, 'sales@example.com', 'Sales');
      const [seen] = body<Named[]>(
        await sales.get(`/v1/orders/${w.order.id}/shipments`).expect(200),
      );
      expect(seen).toMatchObject({
        pickedBy: 'Sam Wu',
        checkedBy: 'Dana Lee',
        pickList: null,
      });
    });

    it('refuses a name over 100 characters, at Ship and at a correction', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);
      const long = 'N'.repeat(101);

      await ship(alpha, w, { pickedBy: long }).expect(400);
      await ship(alpha, w, { checkedBy: long }).expect(400);
      await nothingShipped();

      await ship(alpha, w, { pickedBy: 'N'.repeat(100) }).expect(201);
      const [shipment] = await shipmentsOf(alpha, w);
      await correct(alpha, w, shipment.id, { checkedBy: long }).expect(400);
    });

    it('keeps no names sent with a shipment that follows no list, at Ship or at a correction', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);

      await ship(alpha, w, {
        pickedBy: 'Sam Wu',
        checkedBy: 'Dana Lee',
      }).expect(201);
      const [shipment] = await shipmentsOf(alpha, w);
      expect(shipment).toMatchObject({
        pickedBy: null,
        checkedBy: null,
        pickList: null,
      });
      const [entry] = await entries('order.shipped');
      expect(Object.keys(entry).sort()).toEqual(['items', 'locationId']);

      await correct(alpha, w, shipment.id, { pickedBy: 'Sam Wu' }).expect(200);
      const [row] = await db.select().from(shipments);
      expect(row).toMatchObject({ pickedBy: null, checkedBy: null });
      expect(await entries('order.shipment_updated')).toEqual([]);
    });

    it('both switches off, the default: ships a list followed with neither name', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);

      await ship(alpha, w, {}).expect(201);
      const [shipment] = await shipmentsOf(alpha, w);
      expect(shipment).toMatchObject({ pickedBy: null, checkedBy: null });
      const [entry] = await entries('order.shipped');
      expect(entry).not.toHaveProperty('pickedBy');
      expect(entry).not.toHaveProperty('checkedBy');
    });

    it('the first on: refuses no Picked by at its field, nothing moved, and ships with Picked by alone', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await switches(alpha, { shipNeedsPickList: true }).expect(204);
      await printed(alpha, w);
      expect(await required(alpha, w)).toEqual([true, false]);

      for (const names of [{}, { pickedBy: '   ', checkedBy: 'Dana Lee' }]) {
        const refused = await ship(alpha, w, names).expect(409);
        expect(refusal(refused)).toMatchObject({
          message: said('en', 'orders.ship.pickedByNeeded'),
          code: 'picked_by_needed',
        });
      }
      await nothingShipped();

      await ship(alpha, w, { pickedBy: 'Sam Wu' }).expect(201);
      const [shipment] = await shipmentsOf(alpha, w);
      expect(shipment).toMatchObject({
        pickedBy: 'Sam Wu',
        checkedBy: null,
        pickList: { pickedByRequired: true, checkedByRequired: false },
      });
    });

    it('both on: refuses no Checked by and the same name in other capitals, nothing moved, and ships with two names', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await switches(alpha, {
        shipNeedsPickList: true,
        shipNeedsSecondCheck: true,
      }).expect(204);
      await printed(alpha, w);
      expect(await required(alpha, w)).toEqual([true, true]);

      const missing = await ship(alpha, w, { pickedBy: 'Dana Lee' }).expect(
        409,
      );
      expect(refusal(missing)).toMatchObject({
        message: said('en', 'orders.ship.checkedByNeeded'),
        code: 'checked_by_needed',
      });
      const same = await ship(alpha, w, {
        pickedBy: 'Dana Lee',
        checkedBy: ' dana LEE ',
      }).expect(409);
      expect(refusal(same)).toMatchObject({
        message: said('en', 'orders.ship.checkedBySamePerson'),
        code: 'checked_by_same_person',
      });
      await nothingShipped();

      await ship(alpha, w, {
        pickedBy: 'Dana Lee',
        checkedBy: 'Sam Wu',
      }).expect(201);
      const [shipment] = await shipmentsOf(alpha, w);
      expect(shipment).toMatchObject({
        pickedBy: 'Dana Lee',
        checkedBy: 'Sam Wu',
        pickList: { pickedByRequired: true, checkedByRequired: true },
      });
    });

    it('corrects one name in Edit shipment details, its entry holding the name before and after, the first entry kept', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);
      await ship(alpha, w, {
        pickedBy: 'Sam Wu',
        checkedBy: 'Dana Lee',
      }).expect(201);
      const [shipment] = await shipmentsOf(alpha, w);

      await correct(alpha, w, shipment.id, {
        carrier: '',
        trackingNumber: '',
        pickedBy: ' Sam Wong ',
        checkedBy: 'Dana Lee',
      }).expect(200);

      const [after] = await shipmentsOf(alpha, w);
      expect(after).toMatchObject({
        pickedBy: 'Sam Wong',
        checkedBy: 'Dana Lee',
      });
      const [changed] = await entries('order.shipment_updated');
      // The shipment by reference, and the one name that changed.
      expect(Object.keys(changed).sort()).toEqual(['pickedBy', 'shipmentId']);
      expect(changed).toMatchObject({
        shipmentId: { id: shipment.id },
        pickedBy: { from: 'Sam Wu', to: 'Sam Wong' },
      });
      const [shippedEntry] = await entries('order.shipped');
      expect(shippedEntry).toMatchObject({ pickedBy: 'Sam Wu' });

      // Saved again as it is, nothing is recorded.
      await correct(alpha, w, shipment.id, { pickedBy: 'Sam Wong' }).expect(
        200,
      );
      expect(await entries('order.shipment_updated')).toHaveLength(1);
    });

    it('refuses a required name emptied at a correction, and the two made the same while a second person checks, leaving a shipment from before the switches as it is', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);
      // Shipped while both were off, with no names: left as it is.
      await ship(alpha, w, {
        lines: [{ lineId: w.scoopLine, quantity: '6' }],
      }).expect(201);
      await switches(alpha, {
        shipNeedsPickList: true,
        shipNeedsSecondCheck: true,
      }).expect(204);
      await printed(alpha, w);
      await ship(alpha, w, {
        lines: [{ lineId: w.calmLine, quantity: '35' }],
        pickedBy: 'Sam Wu',
        checkedBy: 'Dana Lee',
      }).expect(201);
      const [signed, before] = await shipmentsOf(alpha, w);

      const emptied = await correct(alpha, w, signed.id, {
        pickedBy: '',
      }).expect(409);
      expect(refusal(emptied).code).toBe('picked_by_needed');
      const checkEmptied = await correct(alpha, w, signed.id, {
        checkedBy: ' ',
      }).expect(409);
      expect(refusal(checkEmptied).code).toBe('checked_by_needed');
      const same = await correct(alpha, w, signed.id, {
        checkedBy: 'SAM WU',
      }).expect(409);
      expect(refusal(same).code).toBe('checked_by_same_person');
      expect((await shipmentsOf(alpha, w))[0]).toMatchObject({
        pickedBy: 'Sam Wu',
        checkedBy: 'Dana Lee',
      });

      // Its carrier changes with no name touched; its names, once
      // corrected, keep the rule.
      await correct(alpha, w, before.id, { carrier: 'Canada Post' }).expect(
        200,
      );
      const half = await correct(alpha, w, before.id, {
        pickedBy: 'Sam Wu',
      }).expect(409);
      expect(refusal(half).code).toBe('checked_by_needed');
      await correct(alpha, w, before.id, {
        pickedBy: 'Sam Wu',
        checkedBy: 'Dana Lee',
      }).expect(200);
    });

    it('refuses a correction to a role that may not edit shipment details', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await printed(alpha, w);
      await ship(alpha, w, { pickedBy: 'Sam Wu' }).expect(201);
      const [shipment] = await shipmentsOf(alpha, w);

      await customRole(app, alpha.organizationId, 'Sales', [
        'orders.view',
        'locations.view',
      ]);
      const sales = await addMember(app, alpha, 'sales@example.com', 'Sales');
      await sales
        .patch(`/v1/orders/${w.order.id}/shipments/${shipment.id}`)
        .send({ pickedBy: 'Sam Wong' })
        .expect(403);
      expect((await shipmentsOf(alpha, w))[0].pickedBy).toBe('Sam Wu');
    });

    it('the second switch: refused on while the first is off, held off by the table too, and turned off with the first, both in the log', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      const alone = await switches(alpha, {
        shipNeedsSecondCheck: true,
      }).expect(400);
      expect(refusal(alone).message).toBe(
        said('en', 'organizations.secondCheckNeedsList'),
      );
      await expect(
        db
          .update(organizations)
          .set({ shipNeedsSecondCheck: true })
          .where(eq(organizations.id, alpha.organizationId)),
      ).rejects.toThrow();

      await switches(alpha, { shipNeedsPickList: true }).expect(204);
      await switches(alpha, { shipNeedsSecondCheck: true }).expect(204);
      await switches(alpha, { shipNeedsPickList: false }).expect(204);

      const { organization } = body<{
        organization: {
          shipNeedsPickList: boolean;
          shipNeedsSecondCheck: boolean;
        };
      }>(await alpha.agent.get('/v1/organization').expect(200));
      expect(organization).toMatchObject({
        shipNeedsPickList: false,
        shipNeedsSecondCheck: false,
      });
      expect(await entries('organization.updated')).toEqual([
        { shipNeedsPickList: { from: false, to: true } },
        { shipNeedsSecondCheck: { from: false, to: true } },
        {
          shipNeedsPickList: { from: true, to: false },
          shipNeedsSecondCheck: { from: true, to: false },
        },
      ]);
    });

    it('the second switch is changed only by whoever may change the organization’s settings', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await switches(alpha, { shipNeedsPickList: true }).expect(204);
      await customRole(app, alpha.organizationId, 'Shipper', [
        'orders.view',
        'orders.ship',
        'locations.view',
      ]);
      const shipper = await addMember(
        app,
        alpha,
        'shipper@example.com',
        'Shipper',
      );
      await shipper
        .patch('/v1/organization')
        .send({ shipNeedsSecondCheck: true })
        .expect(403);
    });

    it('reads its own organization’s switches alone', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      await switches(alpha, {
        shipNeedsPickList: true,
        shipNeedsSecondCheck: true,
      }).expect(204);
      const w = await warehouse(beta);
      await printed(beta, w);

      expect(await required(beta, w)).toEqual([false, false]);
      await ship(beta, w, {}).expect(201);
    });
  });

  /**
   * A customer's minimum shelf life (2a) holds the one test of expired, so
   * no caller counts an expired lot as short-dated (review 21).
   */
  describe('shortDated', () => {
    async function isShort(expiresAt: string | null) {
      const today = '2026-06-01';
      const [row] = (
        await db.execute<{ short: boolean }>(sql`
          select ${shortDated(today, 180)} as short
          from (select ${expiresAt}::date as expires_at) lt
        `)
      ).rows;
      return row.short;
    }

    it('never counts an expired lot, nor one with no day; counts one with fewer days left than the minimum', async () => {
      expect(await isShort(addDays('2026-06-01', -1))).toBe(false);
      expect(await isShort(null)).toBe(false);
      expect(await isShort('2026-06-01')).toBe(true);
      expect(await isShort(addDays('2026-06-01', 179))).toBe(true);
      expect(await isShort(addDays('2026-06-01', 180))).toBe(false);
    });
  });

  describe('the picking note (R7)', () => {
    it('keeps a note on a sale, changes and clears it, out of the audit payload, and refuses one on a purchase', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha, 'Full cases only.');

      const read = async () =>
        (
          (await alpha.agent.get(`/v1/orders/${w.order.id}`).expect(200))
            .body as { pickingNote: string | null }
        ).pickingNote;
      expect(await read()).toBe('Full cases only.');

      await alpha.agent
        .patch(`/v1/orders/${w.order.id}`)
        .send({ pickingNote: '  Leave at the side door.  ' })
        .expect(204);
      expect(await read()).toBe('Leave at the side door.');
      await alpha.agent
        .patch(`/v1/orders/${w.order.id}`)
        .send({ pickingNote: '' })
        .expect(204);
      expect(await read()).toBeNull();

      const entries = await db
        .select({ payload: auditLog.payload })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.resourceType, 'order'),
            eq(auditLog.resourceId, w.order.id),
          ),
        );
      expect(JSON.stringify(entries)).not.toMatch(/side door|Full cases/);
      expect(JSON.stringify(entries)).not.toContain('pickingNote');

      const partnerId = (
        await db.select().from(orders).where(eq(orders.id, w.order.id))
      )[0].partnerId;
      const refused = await alpha.agent
        .post('/v1/orders')
        .send({
          partnerId,
          direction: 'purchase',
          pickingNote: 'Full cases only.',
          lines: [{ variantId: w.calm, quantityOrdered: '5' }],
        })
        .expect(400);
      expect(body<{ message: string }>(refused).message).toBe(
        said('en', 'orders.pickingNoteSale'),
      );
    });

    it('prints on none of the six documents a customer or supplier gets, nor do the names signed on a list (R16)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const NOTE = 'Picker only: use the side door';
      const PICKED = 'Quillon Marsh';
      const CHECKED = 'Verity Okafor';
      const s = await shippedSale(alpha.agent);
      await alpha.agent
        .patch(`/v1/orders/${s.orderId}`)
        .send({ pickingNote: NOTE })
        .expect(204);

      // The shipment as one that followed a list, with both names, written
      // beside the API, since the sale shipped in full with none printed.
      const [shipped] = await db
        .select()
        .from(shipments)
        .where(eq(shipments.id, s.shipmentId));
      const [list] = await db
        .insert(pickLists)
        .values({
          organizationId: alpha.organizationId,
          orderId: s.orderId,
          locationId: shipped.fromLocationId,
          number: 1,
          createdBy: shipped.createdBy,
        })
        .returning();
      await db
        .update(shipments)
        .set({ pickListId: list.id, pickedBy: PICKED, checkedBy: CHECKED })
        .where(eq(shipments.id, s.shipmentId));

      // An issued invoice, so its credit note can be drawn too.
      await alpha.agent
        .put('/v1/organization/address')
        .send({
          line1: '100 Main St',
          city: 'Vancouver',
          region: 'BC',
          country: 'CA',
        })
        .expect(204);
      await alpha.agent
        .patch('/v1/organization')
        .send({ taxRegistrationNumber: '123456789 RT0001' })
        .expect(204);
      await alpha.agent
        .post(`/v1/partners/${s.partnerId}/addresses`)
        .send({
          line1: '9 Harbour Rd',
          country: 'CA',
          isBilling: true,
          isDefault: true,
        })
        .expect(201);
      const taxCodeId = body<{ taxCode: { id: string } }>(
        await alpha.agent
          .post('/v1/tax-codes')
          .send({ name: 'GST', components: [{ name: 'GST', rate: '5' }] })
          .expect(201),
      ).taxCode.id;
      const invoice = body<{ invoice: { id: string } }>(
        await alpha.agent
          .post('/v1/invoices')
          .send({ shipmentId: s.shipmentId, taxCodeId })
          .expect(201),
      ).invoice;
      await alpha.agent
        .post(`/v1/invoices/${invoice.id}/issue`)
        .send({ invoiceDate: inDays(0) })
        .expect(200);
      const invoiceWords = await drawn(alpha, `/v1/invoices/${invoice.id}/pdf`);
      const { creditNote } = body<{ creditNote: { id: string } }>(
        await alpha.agent
          .post(`/v1/invoices/${invoice.id}/void`)
          .send({ reason: 'Billed twice', creditDate: inDays(0) })
          .expect(200),
      );

      const rma = body<{ returnAuthorization: { id: string } }>(
        await alpha.agent
          .post('/v1/return-authorizations')
          .send({
            orderId: s.orderId,
            reason: 'Two bottles arrived cracked',
            lines: [
              { lineId: s.capsulesLine, quantity: '2', resolution: 'credit' },
            ],
          })
          .expect(201),
      ).returnAuthorization;

      // A purchase cannot take one, so it is written beside the API: the
      // purchase order must not read it either.
      const purchase = body<{ order: { id: string } }>(
        await alpha.agent
          .post('/v1/orders')
          .send({
            partnerId: s.partnerId,
            direction: 'purchase',
            lines: [
              {
                variantId: body<{ lines: { variantId: string }[] }>(
                  await alpha.agent.get(`/v1/orders/${s.orderId}`).expect(200),
                ).lines[0].variantId,
                quantityOrdered: '5',
                unitPrice: '2',
                currency: 'CAD',
              },
            ],
          })
          .expect(201),
      ).order;
      await db
        .update(orders)
        .set({ pickingNote: NOTE })
        .where(eq(orders.id, purchase.id));

      const documents = [
        invoiceWords,
        await drawn(
          alpha,
          `/v1/orders/${s.orderId}/shipments/${s.shipmentId}/pdf`,
        ),
        await drawn(alpha, `/v1/orders/${s.orderId}/pro-forma`),
        await drawn(alpha, `/v1/credit-notes/${creditNote.id}/pdf`),
        await drawn(alpha, `/v1/return-authorizations/${rma.id}/pdf`),
        await drawn(alpha, `/v1/orders/${purchase.id}/pdf`),
      ];
      expect(documents).toHaveLength(6);
      for (const words of documents) {
        expect(words.length).toBeGreaterThan(0);
        expect(words).not.toContain(NOTE);
        expect(words).not.toContain(PICKED);
        expect(words).not.toContain(CHECKED);
      }
    });
  });
});
