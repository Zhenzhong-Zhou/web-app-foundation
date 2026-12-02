import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { Content } from 'pdfmake/interfaces';

import { todayIn } from '../src/common/today';
import {
  type DocumentText,
  documentText,
} from '../src/core/documents/document-text';
import { formatDay } from '../src/core/documents/format';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  lots,
  orderLines,
  orders,
  shipments,
  stockLevels,
  stockMovements,
} from '../src/database/schema';
import type { PackingSlip } from '../src/modules/orders/dto/shipment-response.dto';
import { packingSlipDocument } from '../src/modules/orders/packing-slip-document';
import { wordsOf } from './utils/document-words';
import {
  body,
  createE2eApp,
  createLocation,
  createPartner,
  createVariant,
  registerOrganization,
} from './utils/fixtures';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';
import {
  clearOfMidnight,
  inDays,
  KIRITIMATI,
  PAGO_PAGO,
} from './utils/time-zones';

interface OrderResponse {
  id: string;
  lines: { id: string; variantId: string; quantityFulfilled: string }[];
}

interface ShipmentResponse {
  id: string;
  orderId: string;
}

interface ShipmentListItem {
  id: string;
  items: { sku: string; lotCode: string | null; quantity: string }[];
}

interface TraceResponse {
  recipients: { partnerName: string | null; shipped: string }[];
}

interface PlanResponse {
  lines: {
    lineId: string;
    sku: string;
    lots: { code: string; take: string; taken: boolean; expired: boolean }[];
    shortBy: string | null;
    exceedsOutstanding: boolean;
  }[];
}

/**
 * Shipping against sales orders (ADR-041). A shipment is a document: several
 * lines, several lots, one transaction. The assertions are about the ledger —
 * one movement per lot, earliest expiry first, oldest first where nothing
 * expires — and about all-or-nothing: a box that cannot be fully packed moves
 * nothing at all.
 */
describe('Shipments (e2e)', () => {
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

  async function variant(org: Org, sku: string, tracksLots: boolean) {
    return createVariant(org.agent, {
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
    lot?: { code: string; expiresAt?: string; expiry?: 'unknown' },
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
   * A tracked supplement in three lots — one expiring soon, one later, one
   * that never expires — and an untracked accessory, both on one shelf, and a
   * confirmed sale for some of each.
   */
  async function scenario(
    org: Org,
    lines: { focus: string; bottle: string } = { focus: '25', bottle: '10' },
  ) {
    const partner = body<{ partner: { id: string } }>(
      await org.agent
        .post('/v1/partners')
        .send({ name: 'Northside Pharmacy', code: 'NORTH' })
        .expect(201),
    ).partner;

    const shelf = await createLocation(org.agent, {
      type: 'site',
      name: 'Shelf',
    });

    const focus = await variant(org, 'FOCUS-60CT', true);
    const bottle = await variant(org, 'SCOOP', false);

    await receive(org, focus, shelf, '20', {
      code: 'LATE',
      expiresAt: inDays(180),
    });
    await receive(org, focus, shelf, '10', {
      code: 'EARLY',
      expiresAt: inDays(30),
    });
    await receive(org, focus, shelf, '50', { code: 'NEVER' });
    await receive(org, bottle, shelf, '100');

    const order = body<{ order: OrderResponse }>(
      await org.agent
        .post('/v1/orders')
        .send({
          partnerId: partner.id,
          direction: 'sale',
          lines: [
            {
              variantId: focus,
              quantityOrdered: lines.focus,
              unitPrice: '10',
              currency: 'CAD',
            },
            {
              variantId: bottle,
              quantityOrdered: lines.bottle,
              unitPrice: '10',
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
      partnerId: partner.id,
      shelf,
      focus,
      bottle,
      order,
      focusLine: lineOf(focus),
      bottleLine: lineOf(bottle),
    };
  }

  async function byLot(variantId: string, locationId: string) {
    const rows = await db
      .select({ code: lots.code, quantity: stockLevels.quantity })
      .from(stockLevels)
      .innerJoin(lots, eq(lots.id, stockLevels.lotId))
      .where(
        and(
          eq(stockLevels.variantId, variantId),
          eq(stockLevels.locationId, locationId),
        ),
      );

    return Object.fromEntries(rows.map((row) => [row.code, row.quantity]));
  }

  async function fulfilled(lineId: string) {
    const [line] = await db
      .select()
      .from(orderLines)
      .where(eq(orderLines.id, lineId));
    return line.quantityFulfilled;
  }

  async function shipmentMovements() {
    return db
      .select()
      .from(stockMovements)
      .where(eq(stockMovements.reason, 'shipment'));
  }

  describe('shipping', () => {
    it('ships several lines together, splitting a line across lots earliest expiry first', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const shipment = body<{ shipment: ShipmentResponse }>(
        await alpha.agent
          .post(`/v1/orders/${s.order.id}/shipments`)
          .send({
            fromLocationId: s.shelf,
            trackingNumber: 'CP123',
            lines: [
              { lineId: s.focusLine, quantity: '25' },
              { lineId: s.bottleLine, quantity: '10' },
            ],
          })
          .expect(201),
      ).shipment;

      // 25 needed: all 10 of EARLY, then 15 of LATE. NEVER is untouched.
      expect(await byLot(s.focus, s.shelf)).toEqual({
        EARLY: '0.0000',
        LATE: '5.0000',
        NEVER: '50.0000',
      });

      expect(await fulfilled(s.focusLine)).toBe('25.0000');
      expect(await fulfilled(s.bottleLine)).toBe('10.0000');

      // One movement per lot, plus one for the untracked line, each naming
      // the shipment — the forward half of the recall trail.
      const moved = await shipmentMovements();
      expect(moved).toHaveLength(3);
      expect(moved.every((row) => row.referenceId === shipment.id)).toBe(true);
    });

    /**
     * Oldest first where nothing expires: arrival order is the tie-breaker,
     * so non-perishable stock rotates without a setting.
     */
    it('takes lots without an expiry oldest first', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      const partner = body<{ partner: { id: string } }>(
        await alpha.agent
          .post('/v1/partners')
          .send({ name: 'Northside', code: 'N' })
          .expect(201),
      ).partner;
      const shelf = await createLocation(alpha.agent, {
        type: 'site',
        name: 'Shelf',
      });
      const bolts = await variant(alpha, 'BOLT', true);

      await receive(alpha, bolts, shelf, '10', { code: 'FIRST' });
      await receive(alpha, bolts, shelf, '10', { code: 'SECOND' });

      const order = body<{ order: OrderResponse }>(
        await alpha.agent
          .post('/v1/orders')
          .send({
            partnerId: partner.id,
            direction: 'sale',
            lines: [
              {
                variantId: bolts,
                quantityOrdered: '12',
                unitPrice: '10',
                currency: 'CAD',
              },
            ],
          })
          .expect(201),
      ).order;
      await alpha.agent
        .patch(`/v1/orders/${order.id}`)
        .send({ status: 'confirmed' })
        .expect(204);

      await alpha.agent
        .post(`/v1/orders/${order.id}/shipments`)
        .send({
          fromLocationId: shelf,
          lines: [{ lineId: order.lines[0].id, quantity: '12' }],
        })
        .expect(201);

      expect(await byLot(bolts, shelf)).toEqual({
        FIRST: '0.0000',
        SECOND: '8.0000',
      });
    });

    it('ships a line in parts, and a second shipment continues it', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      for (const quantity of ['5', '5']) {
        await alpha.agent
          .post(`/v1/orders/${s.order.id}/shipments`)
          .send({
            fromLocationId: s.shelf,
            lines: [{ lineId: s.focusLine, quantity }],
          })
          .expect(201);
      }

      expect(await fulfilled(s.focusLine)).toBe('10.0000');
      // The bottle line was never sent, which is allowed.
      expect(await fulfilled(s.bottleLine)).toBe('0.0000');

      const listed = body<ShipmentListItem[]>(
        await alpha.agent.get(`/v1/orders/${s.order.id}/shipments`).expect(200),
      );
      expect(listed).toHaveLength(2);
      expect(
        listed[0].items.map(({ sku, lotCode, quantity }) => ({
          sku,
          lotCode,
          quantity,
        })),
      ).toEqual([{ sku: 'FOCUS-60CT', lotCode: 'EARLY', quantity: '5.0000' }]);
    });

    it('takes hand-picked lots instead of the default', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const [never] = await db
        .select()
        .from(lots)
        .where(eq(lots.code, 'NEVER'));

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [
            {
              lineId: s.focusLine,
              quantity: '25',
              lots: [{ lotId: never.id, quantity: '25' }],
            },
          ],
        })
        .expect(201);

      expect((await byLot(s.focus, s.shelf)).NEVER).toBe('25.0000');
    });

    it('draws the packing slip as a PDF, to download (ADR-071)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipment = body<{ shipment: ShipmentResponse }>(
        await alpha.agent
          .post(`/v1/orders/${s.order.id}/shipments`)
          .send({
            fromLocationId: s.shelf,
            lines: [{ lineId: s.focusLine, quantity: '25' }],
          })
          .expect(201),
      ).shipment;

      const res = await alpha.agent
        .get(`/v1/orders/${s.order.id}/shipments/${shipment.id}/pdf?download=1`)
        .responseType('blob')
        .expect(200);
      expect(res.headers['content-type']).toBe('application/pdf');
      expect(res.headers['content-disposition']).toMatch(
        /^attachment; filename="packing-slip-\d{4}-\d{2}-\d{2}-[0-9a-f]{8}\.pdf"/,
      );
      expect((res.body as Buffer).toString('latin1').startsWith('%PDF-')).toBe(
        true,
      );
    });

    /**
     * A slip is dated, and its file named, by the day it shipped where the
     * organization is (ADR-072): a day apart in Kiritimati and Pago Pago,
     * at least one of them not UTC's.
     */
    it("dates and names the packing slip by the organization's day", async () => {
      for (const [slug, zone] of [
        ['alpha', KIRITIMATI],
        ['beta', PAGO_PAGO],
      ] as const) {
        const org = await registerOrganization(app, slug);
        await org.agent
          .patch('/v1/organization')
          .send({ timeZone: zone })
          .expect(204);
        const s = await scenario(org);

        await clearOfMidnight([zone]);
        const shipped = todayIn(zone);
        const shipment = body<{ shipment: ShipmentResponse }>(
          await org.agent
            .post(`/v1/orders/${s.order.id}/shipments`)
            .send({
              fromLocationId: s.shelf,
              lines: [{ lineId: s.focusLine, quantity: '25' }],
            })
            .expect(201),
        ).shipment;

        const pdf = await org.agent
          .get(
            `/v1/orders/${s.order.id}/shipments/${shipment.id}/pdf?download=1`,
          )
          .responseType('blob')
          .expect(200);
        expect(pdf.headers['content-disposition']).toContain(
          `filename="packing-slip-${shipped}-${shipment.id.slice(0, 8)}.pdf"`,
        );

        const slip = body<PackingSlip>(
          await org.agent
            .get(`/v1/orders/${s.order.id}/shipments/${shipment.id}`)
            .expect(200),
        );
        const doc = documentText('en', null, 'CA', zone);
        expect(wordsOf(packingSlipDocument(slip, doc))).toContain(
          `Shipped ${formatDay(shipped, doc.locale)}`,
        );
      }
    });

    it('returns everything a packing slip prints', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const shipment = body<{ shipment: ShipmentResponse }>(
        await alpha.agent
          .post(`/v1/orders/${s.order.id}/shipments`)
          .send({
            fromLocationId: s.shelf,
            carrier: 'Canada Post',
            lines: [
              { lineId: s.focusLine, quantity: '25' },
              { lineId: s.bottleLine, quantity: '10' },
            ],
          })
          .expect(201),
      ).shipment;

      const slip = body<{
        organizationName: string;
        carrier: string | null;
        order: { partnerName: string };
        items: { sku: string; lotCode: string | null; quantity: string }[];
      }>(
        await alpha.agent
          .get(`/v1/orders/${s.order.id}/shipments/${shipment.id}`)
          .expect(200),
      );

      expect(slip.organizationName).toBe('alpha Co');
      expect(slip.order.partnerName).toBe('Northside Pharmacy');
      expect(slip.carrier).toBe('Canada Post');

      // One row per SKU and lot; the untracked line has none.
      expect(
        slip.items.map((item) => [item.sku, item.lotCode, item.quantity]),
      ).toEqual([
        ['FOCUS-60CT', 'EARLY', '10.0000'],
        ['FOCUS-60CT', 'LATE', '15.0000'],
        ['SCOOP', null, '10.0000'],
      ]);
    });

    /**
     * Shipped from is the site above the shelf the goods left, at its
     * address, or the registered one while it has none (ADR-071, amended,
     * #672): a customer reads where the goods came from, never a shelf's
     * name. The shipment still records the shelf.
     */
    it('prints the site the goods left from, never the shelf', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await alpha.agent
        .put('/v1/organization/address')
        .send({ line1: '100 Main St', city: 'Vancouver', country: 'CA' })
        .expect(204);
      const s = await scenario(alpha);
      const site = await createLocation(alpha.agent, {
        type: 'site',
        name: 'Burnaby Warehouse',
      });
      const shelf = await createLocation(alpha.agent, {
        type: 'shelf',
        name: 'CA Product',
        parentId: site,
      });
      await receive(alpha, s.bottle, shelf, '20');

      const ship = async () => {
        const shipment = body<{ shipment: ShipmentResponse }>(
          await alpha.agent
            .post(`/v1/orders/${s.order.id}/shipments`)
            .send({
              fromLocationId: shelf,
              lines: [{ lineId: s.bottleLine, quantity: '5' }],
            })
            .expect(201),
        ).shipment;
        const slip = body<PackingSlip>(
          await alpha.agent
            .get(`/v1/orders/${s.order.id}/shipments/${shipment.id}`)
            .expect(200),
        );
        return {
          slip,
          words: wordsOf(
            packingSlipDocument(slip, documentText('en', null, 'CA')),
          ),
        };
      };

      // No address of its own yet: the registered one.
      const first = await ship();
      expect(first.slip.fromLocationName).toBe('CA Product');
      expect(first.words).toContain('SHIPPED FROM');
      expect(first.words).toContain('Burnaby Warehouse');
      expect(first.words).toContain('100 Main St');
      expect(first.words).not.toContain('CA Product');

      await alpha.agent
        .put(`/v1/locations/${site}/address`)
        .send({ line1: '42 Production Way', city: 'Burnaby', country: 'CA' })
        .expect(204);
      const second = await ship();
      expect(second.words).toContain('42 Production Way');
      expect(second.words).not.toContain('100 Main St');
      expect(second.words).not.toContain('CA Product');
    });

    /**
     * One place to sign whatever the slip's languages (#739): the name in
     * print, the signature and the date, each once, each language's label
     * on its own line, never "first / second". A voided slip has none.
     */
    it('prints one signing block, its labels in each language', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipment = body<{ shipment: ShipmentResponse }>(
        await alpha.agent
          .post(`/v1/orders/${s.order.id}/shipments`)
          .send({
            fromLocationId: s.shelf,
            lines: [{ lineId: s.bottleLine, quantity: '1' }],
          })
          .expect(201),
      ).shipment;
      const slip = body<PackingSlip>(
        await alpha.agent
          .get(`/v1/orders/${s.order.id}/shipments/${shipment.id}`)
          .expect(200),
      );
      const timesIn = (words: string, label: string) =>
        words.split(label).length - 1;

      // The block is the slip's last part: "Date" is in fr-CA's Expires
      // and 日期 in zh-Hans's Shipped too.
      const block = (doc: DocumentText) => {
        const content = packingSlipDocument(slip, doc).content as Content[];
        return wordsOf({ content: content.at(-1) ?? [] });
      };

      const two = block(documentText('en', 'zh-Hans', 'CA'));
      for (const label of [
        'Received by (print name)',
        '签收人（正楷姓名）',
        'Signature',
        '签名',
        'Date',
        '日期',
      ]) {
        expect(timesIn(two, label)).toBe(1);
      }
      expect(two).not.toMatch(/__/);
      expect(two).not.toContain('Received by (print name) /');
      expect(two).not.toContain('Signature /');
      expect(two).not.toContain('Date /');

      const one = block(documentText('fr-CA', null, 'CA'));
      for (const label of [
        'Reçu par (nom en lettres moulées)',
        'Signature',
        'Date',
      ]) {
        expect(timesIn(one, label)).toBe(1);
      }

      const voided = wordsOf(
        packingSlipDocument(
          { ...slip, voidedAt: new Date(), voidReason: 'Wrong' },
          documentText('en', 'zh-Hans', 'CA'),
        ),
      );
      for (const label of ['Received by', '签收人', 'Signature', '签名']) {
        expect(voided).not.toContain(label);
      }
    });

    it('does not print another organization shipment', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await scenario(beta);

      const shipment = body<{ shipment: ShipmentResponse }>(
        await beta.agent
          .post(`/v1/orders/${s.order.id}/shipments`)
          .send({
            fromLocationId: s.shelf,
            lines: [{ lineId: s.bottleLine, quantity: '1' }],
          })
          .expect(201),
      ).shipment;

      await alpha.agent
        .get(`/v1/orders/${s.order.id}/shipments/${shipment.id}`)
        .expect(404);
    });
  });

  describe('refusals', () => {
    /**
     * All or nothing. The bottle line can be covered, the supplement cannot —
     * so neither moves, and nothing is recorded as sent.
     */
    it('moves nothing when any line cannot be covered', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha, { focus: '500', bottle: '10' });

      const res = await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [
            { lineId: s.bottleLine, quantity: '10' },
            { lineId: s.focusLine, quantity: '500' },
          ],
        })
        .expect(409);

      expect((res.body as { message: string }).message).toContain('FOCUS-60CT');
      expect(await shipmentMovements()).toHaveLength(0);
      expect(await fulfilled(s.bottleLine)).toBe('0.0000');
    });

    it('refuses more than was ordered', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [{ lineId: s.bottleLine, quantity: '11' }],
        })
        .expect(409);
    });

    // Refused by the DTO, before the order is even read: malformed first.
    it('refuses a line sent twice, and moves nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [
            { lineId: s.bottleLine, quantity: '5' },
            { lineId: s.bottleLine, quantity: '5' },
          ],
        })
        .expect(400);

      expect(await shipmentMovements()).toHaveLength(0);
      expect(await fulfilled(s.bottleLine)).toBe('0.0000');
    });

    it('refuses hand-picked lots that do not add up', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const [never] = await db
        .select()
        .from(lots)
        .where(eq(lots.code, 'NEVER'));

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [
            {
              lineId: s.focusLine,
              quantity: '25',
              lots: [{ lotId: never.id, quantity: '5' }],
            },
          ],
        })
        .expect(400);
    });

    it('refuses a line sent twice in one shipment', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [
            { lineId: s.bottleLine, quantity: '2' },
            { lineId: s.bottleLine, quantity: '3' },
          ],
        })
        .expect(400);
    });

    it('refuses to ship against a purchase', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const purchase = body<{ order: OrderResponse }>(
        await alpha.agent
          .post('/v1/orders')
          .send({
            partnerId: s.partnerId,
            direction: 'purchase',
            lines: [{ variantId: s.bottle, quantityOrdered: '5' }],
          })
          .expect(201),
      ).order;

      await alpha.agent
        .post(`/v1/orders/${purchase.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [{ lineId: purchase.lines[0].id, quantity: '1' }],
        })
        .expect(400);
    });

    it('does not find another organization order', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await scenario(beta);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [{ lineId: s.bottleLine, quantity: '1' }],
        })
        .expect(404);
    });

    it('refuses a source from another organization, saying to choose one from the list, and moves nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await scenario(alpha);
      const theirs = await createLocation(beta.agent, {
        type: 'site',
        name: 'Theirs',
      });

      // From the body, so unknown, a 400. The tracked line's lots are
      // picked at the source before any movement checks it, where it read
      // as short, a 409.
      const refused = await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: theirs,
          lines: [
            { lineId: s.focusLine, quantity: '5' },
            { lineId: s.bottleLine, quantity: '5' },
          ],
        })
        .expect(400);

      expect(body<{ message: string }>(refused).message).toBe(
        'That location is not in this organization. Choose one from the list.',
      );
      expect(await shipmentMovements()).toHaveLength(0);
      expect(await db.select().from(shipments)).toHaveLength(0);
    });
  });

  describe('preview', () => {
    it('shows the same pick without moving anything', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const plan = body<PlanResponse>(
        await alpha.agent
          .post(`/v1/orders/${s.order.id}/shipments/preview`)
          .send({
            fromLocationId: s.shelf,
            lines: [{ lineId: s.focusLine, quantity: '25' }],
          })
          .expect(200),
      );

      const [line] = plan.lines;
      expect(line.shortBy).toBeNull();
      expect(line.exceedsOutstanding).toBe(false);
      expect(
        line.lots.filter((lot) => lot.taken).map((lot) => [lot.code, lot.take]),
      ).toEqual([
        ['EARLY', '10.0000'],
        ['LATE', '15.0000'],
      ]);

      expect(await shipmentMovements()).toHaveLength(0);
    });

    it('flags a quantity beyond what is outstanding', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const plan = body<PlanResponse>(
        await alpha.agent
          .post(`/v1/orders/${s.order.id}/shipments/preview`)
          .send({
            fromLocationId: s.shelf,
            lines: [{ lineId: s.bottleLine, quantity: '11' }],
          })
          .expect(200),
      );

      expect(plan.lines[0].exceedsOutstanding).toBe(true);
    });
  });

  /**
   * Picking never takes an expired lot (ADR-097, R1 to R3), by usable
   * stock's own test: a lot whose day is before the organization's today.
   * Listed, so a dialog can show it, never taken, refused by hand.
   */
  describe('expired lots', () => {
    /** One tracked item in these lots on one shelf, and a sale of it. */
    async function sale(
      org: Org,
      ordered: string,
      lotsOnShelf: {
        code: string;
        quantity: string;
        expiresAt?: string;
        expiry?: 'unknown';
      }[],
    ) {
      const partnerId = await createPartner(org.agent, {
        name: 'Harbour Health',
      });
      const shelf = await createLocation(org.agent, {
        type: 'site',
        name: 'Shelf',
      });
      const calm = await variant(org, 'CALM-90', true);

      for (const { quantity, ...lot } of lotsOnShelf) {
        await receive(org, calm, shelf, quantity, lot);
      }

      const order = body<{ order: OrderResponse }>(
        await org.agent
          .post('/v1/orders')
          .send({
            partnerId,
            direction: 'sale',
            lines: [
              {
                variantId: calm,
                quantityOrdered: ordered,
                unitPrice: '10',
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

      return { calm, shelf, order, lineId: order.lines[0].id };
    }

    async function lotId(code: string) {
      const [lot] = await db.select().from(lots).where(eq(lots.code, code));
      return lot.id;
    }

    /** 30 November 2026: 6 expired 35 days before, 60 good, 50 asked. */
    it('ships all 50 from the good lot, the expired lot listed and left on the shelf (R1)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await sale(alpha, '50', [
        { code: 'CALM-2410', quantity: '6', expiresAt: inDays(-35) },
        { code: 'CALM-2609', quantity: '60', expiresAt: inDays(668) },
      ]);

      const plan = body<PlanResponse>(
        await alpha.agent
          .post(`/v1/orders/${s.order.id}/shipments/preview`)
          .send({
            fromLocationId: s.shelf,
            lines: [{ lineId: s.lineId, quantity: '50' }],
          })
          .expect(200),
      );

      // The expired lot last, taking nothing.
      expect(plan.lines[0].shortBy).toBeNull();
      expect(
        plan.lines[0].lots.map((lot) => [
          lot.code,
          lot.take,
          lot.taken,
          lot.expired,
        ]),
      ).toEqual([
        ['CALM-2609', '50', true, false],
        ['CALM-2410', '0', false, true],
      ]);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [{ lineId: s.lineId, quantity: '50' }],
        })
        .expect(201);

      expect(await byLot(s.calm, s.shelf)).toEqual({
        'CALM-2410': '6.0000',
        'CALM-2609': '10.0000',
      });
    });

    /**
     * The printed day is the last usable day (A1): a lot on its day still
     * ships, the day after it does not. No day, or one still to add, never
     * expires. What picking may take is what usable stock counts.
     */
    it('takes a lot on its last day, never the day after, as usable stock counts it (R2)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await clearOfMidnight(['UTC'], 10_000);
      const s = await sale(alpha, '40', [
        { code: 'YESTERDAY', quantity: '1', expiresAt: inDays(-1) },
        { code: 'TODAY', quantity: '2', expiresAt: inDays(0) },
        { code: 'TOMORROW', quantity: '4', expiresAt: inDays(1) },
        { code: 'TO-ADD', quantity: '8', expiry: 'unknown' },
        { code: 'NEVER', quantity: '16' },
      ]);

      const plan = body<PlanResponse>(
        await alpha.agent
          .post(`/v1/orders/${s.order.id}/shipments/preview`)
          .send({
            fromLocationId: s.shelf,
            lines: [{ lineId: s.lineId, quantity: '31' }],
          })
          .expect(200),
      );

      const [line] = plan.lines;
      expect(line.lots.map((lot) => [lot.code, lot.expired])).toEqual([
        ['TODAY', false],
        ['TOMORROW', false],
        ['TO-ADD', false],
        ['NEVER', false],
        ['YESTERDAY', true],
      ]);
      // 30 may be taken, 1 more is short: as usable stock counts them.
      expect(line.shortBy).toBe('1.0000');

      const [row] = body<{
        entries: { sku: string; usable: string; expired: string }[];
      }>(await alpha.agent.get('/v1/stock/by-code').expect(200)).entries.filter(
        (entry) => entry.sku === 'CALM-90',
      );
      expect(row).toMatchObject({ usable: '30.0000', expired: '1.0000' });
    });

    it('refuses an expired lot chosen by hand, naming it and what to do, and moves nothing (1a)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await sale(alpha, '50', [
        { code: 'CALM-2410', quantity: '6', expiresAt: inDays(-35) },
        { code: 'CALM-2609', quantity: '60', expiresAt: inDays(668) },
      ]);

      const refused = await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [
            {
              lineId: s.lineId,
              quantity: '50',
              lots: [
                { lotId: await lotId('CALM-2410'), quantity: '6' },
                { lotId: await lotId('CALM-2609'), quantity: '44' },
              ],
            },
          ],
        })
        .expect(409);

      expect(body<{ message: string }>(refused).message).toBe(
        said('en', 'stock.lots.chosenExpired', { code: 'CALM-2410' }),
      );
      expect(await shipmentMovements()).toHaveLength(0);
      expect(await db.select().from(shipments)).toHaveLength(0);
    });

    it('refuses too little, saying how many here have expired, and moves nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await sale(alpha, '50', [
        { code: 'CALM-2410', quantity: '6', expiresAt: inDays(-35) },
        { code: 'CALM-2609', quantity: '44', expiresAt: inDays(668) },
      ]);

      const refused = await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [{ lineId: s.lineId, quantity: '50' }],
        })
        .expect(409);

      expect(body<{ message: string }>(refused).message).toBe(
        said('en', 'stock.lots.shipShortExpired', {
          usable: '44',
          sku: 'CALM-90',
          expired: '6',
        }),
      );
      expect(await shipmentMovements()).toHaveLength(0);
    });
  });

  /**
   * Void undoes a shipment recorded before the box left (ADR-041). Nothing is
   * deleted: the shipment and its movements stay, adjustments put each lot
   * back where it left, and the lines reopen.
   */
  describe('voiding', () => {
    const REASON = 'Customer cancelled before pickup';

    /** 15 of the supplement (EARLY 10, LATE 5) and all 10 of the scoop. */
    async function shipSome(org: Org, s: Awaited<ReturnType<typeof scenario>>) {
      return body<{ shipment: ShipmentResponse }>(
        await org.agent
          .post(`/v1/orders/${s.order.id}/shipments`)
          .send({
            fromLocationId: s.shelf,
            lines: [
              { lineId: s.focusLine, quantity: '15' },
              { lineId: s.bottleLine, quantity: '10' },
            ],
          })
          .expect(201),
      ).shipment;
    }

    function voidOf(orderId: string, shipmentId: string) {
      return `/v1/orders/${orderId}/shipments/${shipmentId}/void`;
    }

    async function untracked(variantId: string, locationId: string) {
      const [row] = await db
        .select({ quantity: stockLevels.quantity })
        .from(stockLevels)
        .where(
          and(
            eq(stockLevels.variantId, variantId),
            eq(stockLevels.locationId, locationId),
          ),
        );
      return row.quantity;
    }

    it('puts every lot back where it left and reopens the lines', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipment = await shipSome(alpha, s);

      await alpha.agent
        .post(voidOf(s.order.id, shipment.id))
        .send({ reason: REASON })
        .expect(204);

      expect(await byLot(s.focus, s.shelf)).toEqual({
        EARLY: '10.0000',
        LATE: '20.0000',
        NEVER: '50.0000',
      });
      expect(await untracked(s.bottle, s.shelf)).toBe('100.0000');

      expect(await fulfilled(s.focusLine)).toBe('0.0000');
      expect(await fulfilled(s.bottleLine)).toBe('0.0000');

      // The record stays, and its correction sits beside it.
      expect(await shipmentMovements()).toHaveLength(3);

      const reversals = await db
        .select()
        .from(stockMovements)
        .where(
          and(
            eq(stockMovements.reason, 'adjustment'),
            eq(stockMovements.referenceId, shipment.id),
          ),
        );

      expect(reversals).toHaveLength(3);
      expect(reversals.every((row) => row.note === REASON)).toBe(true);

      const [row] = await db
        .select()
        .from(shipments)
        .where(eq(shipments.id, shipment.id));

      expect(row.voidedAt).not.toBeNull();
      expect(row.voidReason).toBe(REASON);
    });

    it('still lists what the voided shipment carried, once', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipment = await shipSome(alpha, s);

      await alpha.agent
        .post(voidOf(s.order.id, shipment.id))
        .send({ reason: REASON })
        .expect(204);

      // The adjustments reference the same shipment. Counting them would
      // show 20 of EARLY on a slip that carried 10.
      const [listed] = body<ShipmentListItem[]>(
        await alpha.agent.get(`/v1/orders/${s.order.id}/shipments`).expect(200),
      );

      expect(
        listed.items.map(({ sku, lotCode, quantity }) => ({
          sku,
          lotCode,
          quantity,
        })),
      ).toEqual([
        { sku: 'FOCUS-60CT', lotCode: 'EARLY', quantity: '10.0000' },
        { sku: 'FOCUS-60CT', lotCode: 'LATE', quantity: '5.0000' },
        { sku: 'SCOOP', lotCode: null, quantity: '10.0000' },
      ]);
    });

    it('lets the order ship again', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipment = await shipSome(alpha, s);

      await alpha.agent
        .post(voidOf(s.order.id, shipment.id))
        .send({ reason: REASON })
        .expect(204);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [{ lineId: s.bottleLine, quantity: '10' }],
        })
        .expect(201);

      expect(await fulfilled(s.bottleLine)).toBe('10.0000');
    });

    it('drops the customer from the lot trace', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipment = await shipSome(alpha, s);

      const [early] = await db
        .select()
        .from(lots)
        .where(eq(lots.code, 'EARLY'));

      const trace = async () =>
        body<TraceResponse>(
          await alpha.agent.get(`/v1/stock/lots/${early.id}/trace`).expect(200),
        ).recipients;

      expect(await trace()).toHaveLength(1);

      await alpha.agent
        .post(voidOf(s.order.id, shipment.id))
        .send({ reason: REASON })
        .expect(204);

      // Nothing left, so a recall letter to Northside would be wrong.
      expect(await trace()).toHaveLength(0);
    });

    it('no longer counts as shipped for returns', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipment = await shipSome(alpha, s);

      await alpha.agent
        .post(voidOf(s.order.id, shipment.id))
        .send({ reason: REASON })
        .expect(204);

      const [early] = await db
        .select()
        .from(lots)
        .where(eq(lots.code, 'EARLY'));

      // Refused as never shipped, not merely as too much: the returns check
      // reads only shipments that stand.
      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.shelf,
          lines: [
            { lineId: s.focusLine, lots: [{ lotId: early.id, quantity: '1' }] },
          ],
        })
        .expect(400);
    });

    it('refuses to void the same shipment twice', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipment = await shipSome(alpha, s);

      await alpha.agent
        .post(voidOf(s.order.id, shipment.id))
        .send({ reason: REASON })
        .expect(204);

      await alpha.agent
        .post(voidOf(s.order.id, shipment.id))
        .send({ reason: REASON })
        .expect(409);

      // Put back once, not twice.
      expect(await byLot(s.focus, s.shelf)).toMatchObject({
        EARLY: '10.0000',
      });
    });

    it('requires a reason', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipment = await shipSome(alpha, s);

      await alpha.agent
        .post(voidOf(s.order.id, shipment.id))
        .send({ reason: '   ' })
        .expect(400);
    });

    /**
     * Goods that came back did leave. Voiding would leave the order saying
     * more was returned than shipped.
     */
    it('refuses once a lot from it has been returned, and moves nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipment = await shipSome(alpha, s);

      const [early] = await db
        .select()
        .from(lots)
        .where(eq(lots.code, 'EARLY'));

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.shelf,
          lines: [
            { lineId: s.focusLine, lots: [{ lotId: early.id, quantity: '2' }] },
          ],
        })
        .expect(201);

      await alpha.agent
        .post(voidOf(s.order.id, shipment.id))
        .send({ reason: REASON })
        .expect(409);

      expect(await fulfilled(s.focusLine)).toBe('15.0000');
      expect(await byLot(s.focus, s.shelf)).toMatchObject({
        EARLY: '2.0000',
        LATE: '15.0000',
      });
    });

    it('refuses once an untracked item from it has been returned', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipment = await shipSome(alpha, s);

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/returns`)
        .send({
          toLocationId: s.shelf,
          lines: [{ lineId: s.bottleLine, quantity: '4' }],
        })
        .expect(201);

      // No lot to compare, so the line constraint is what refuses it.
      await alpha.agent
        .post(voidOf(s.order.id, shipment.id))
        .send({ reason: REASON })
        .expect(409);

      expect(await untracked(s.bottle, s.shelf)).toBe('94.0000');
    });

    /**
     * Voiding a closed order's shipment reopens it (ADR-046): it was closed
     * on the understanding that its goods had left, and they had not. The
     * v0.3 workaround — a return marked "never left" — is no longer needed.
     */
    it('reopens a closed order', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipment = await shipSome(alpha, s);

      await alpha.agent
        .patch(`/v1/orders/${s.order.id}`)
        .send({ status: 'fulfilled' })
        .expect(204);

      await alpha.agent
        .post(voidOf(s.order.id, shipment.id))
        .send({ reason: REASON })
        .expect(204);

      const [order] = await db
        .select()
        .from(orders)
        .where(eq(orders.id, s.order.id));

      expect(order.status).toBe('confirmed');
      expect(await fulfilled(s.bottleLine)).toBe('0.0000');
    });

    it('does not find another organization shipment', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await scenario(alpha);
      const shipment = await shipSome(alpha, s);

      await beta.agent
        .post(voidOf(s.order.id, shipment.id))
        .send({ reason: REASON })
        .expect(404);
    });
  });
});
