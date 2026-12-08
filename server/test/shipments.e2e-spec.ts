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
  auditLog,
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
  addMember,
  addViewer,
  body,
  correctLotCode,
  createE2eApp,
  createLocation,
  createPartner,
  createVariant,
  customRole,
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

    /**
     * The code on the boxes (#696): a shipment made before its lot's code
     * was corrected says the code it left under, as the lot's recall list
     * does (ADR-094 amended, E3a); one made after, a lot never corrected
     * and stock with no lot say none.
     */
    it('says the code a lot shipped as where its code was corrected since, and none after, for a lot never corrected or with no lot (#696)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const ship = (focus: string, bottle?: string) =>
        alpha.agent
          .post(`/v1/orders/${s.order.id}/shipments`)
          .send({
            fromLocationId: s.shelf,
            lines: [
              { lineId: s.focusLine, quantity: focus },
              ...(bottle ? [{ lineId: s.bottleLine, quantity: bottle }] : []),
            ],
          })
          .expect(201);
      const [early] = await db
        .select({ id: lots.id })
        .from(lots)
        .where(eq(lots.code, 'EARLY'));

      await ship('5', '5');
      await correctLotCode(alpha.agent, early.id, 'EARLY-A');
      // EARLY-A's last 5 and 5 of LATE, earliest expiry first.
      await ship('10');

      const listed = body<
        {
          items: {
            sku: string;
            lotCode: string | null;
            lotCodeThen: string | null;
          }[];
        }[]
      >(
        await alpha.agent.get(`/v1/orders/${s.order.id}/shipments`).expect(200),
      );
      expect(
        listed.map((shipment) =>
          shipment.items.map(({ sku, lotCode, lotCodeThen }) => [
            sku,
            lotCode,
            lotCodeThen,
          ]),
        ),
      ).toEqual([
        // Newest first: shipped after the correction, under today's code.
        [
          ['FOCUS-60CT', 'EARLY-A', null],
          ['FOCUS-60CT', 'LATE', null],
        ],
        [
          ['FOCUS-60CT', 'EARLY-A', 'EARLY'],
          ['SCOOP', null, null],
        ],
      ]);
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
            packingSlipDocument(slip, documentText('en', null, 'CA', 'UTC')),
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

      const two = block(documentText('en', 'zh-Hans', 'CA', 'UTC'));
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

      const one = block(documentText('fr-CA', null, 'CA', 'UTC'));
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
          documentText('en', 'zh-Hans', 'CA', 'UTC'),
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

    /**
     * Closed, nothing more leaves against it (ADR-027, ADR-046): only a
     * void reopens a closed sale; what still goes is shipped with no order
     * (#784's 28).
     */
    it('refuses a closed sale, saying its status, and moves nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const ship = () =>
        alpha.agent.post(`/v1/orders/${s.order.id}/shipments`).send({
          fromLocationId: s.shelf,
          lines: [{ lineId: s.bottleLine, quantity: '4' }],
        });
      await ship().expect(201);
      await alpha.agent
        .patch(`/v1/orders/${s.order.id}`)
        .send({ status: 'fulfilled' })
        .expect(204);

      const refused = await ship().expect(409);

      expect(body<{ message: string }>(refused).message).toBe(
        'A fulfilled order cannot be shipped against',
      );
      expect(await shipmentMovements()).toHaveLength(1);
      expect(await fulfilled(s.bottleLine)).toBe('4.0000');
    });

    it('refuses more than was ordered, saying both as the page writes them, and moves nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const ship = (quantity: string) =>
        alpha.agent.post(`/v1/orders/${s.order.id}/shipments`).send({
          fromLocationId: s.shelf,
          lines: [{ lineId: s.bottleLine, quantity }],
        });
      await ship('4').expect(201);

      const refused = await ship('7').expect(409);

      // 10 and 4, not 10.0000 and 4.0000 (#160).
      expect(body<{ message: string }>(refused).message).toBe(
        'That is more SCOOP than was ordered. 10 ordered, 4 already shipped.',
      );
      expect(await shipmentMovements()).toHaveLength(1);
      expect(await fulfilled(s.bottleLine)).toBe('4.0000');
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
   * A customer's minimum shelf life (ADR-097, 2a): picking for its sales
   * leaves out a lot with fewer days left today, listed but never taken
   * by the rule; Ship from says how much that leaves out; a lot under it
   * chosen by hand still ships (A8). No minimum picks as before, and a
   * lot with no day is always taken.
   */
  describe('a customer’s minimum shelf life', () => {
    interface ShortPlan {
      minDaysLeft: number | null;
      lines: {
        shortBy: string | null;
        lots: {
          code: string;
          take: string;
          taken: boolean;
          shortDated: boolean;
        }[];
      }[];
    }

    interface ShortPlaces {
      minDaysLeft: number | null;
      places: {
        locationId: string;
        lines: {
          outstanding: string;
          canShip: string;
          heldForOthers: string;
          notHere: string;
          expired: string;
          shortDated: string;
        }[];
      }[];
    }

    /** CALM-90 in these lots on one shelf, and a confirmed sale of it. */
    async function sale(
      org: Org,
      minDaysLeft: number | null,
      ordered: string,
      lotsOnShelf: {
        code: string;
        quantity: string;
        expiresAt?: string;
        expiry?: 'unknown';
      }[],
    ) {
      const partner = body<{ partner: { id: string; minDaysLeft: unknown } }>(
        await org.agent
          .post('/v1/partners')
          .send({ name: 'Harbour Health', minDaysLeft })
          .expect(201),
      ).partner;
      expect(partner.minDaysLeft).toBe(minDaysLeft);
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
            partnerId: partner.id,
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

      const preview = async (quantity: string) =>
        body<ShortPlan>(
          await org.agent
            .post(`/v1/orders/${order.id}/shipments/preview`)
            .send({
              fromLocationId: shelf,
              lines: [{ lineId: order.lines[0].id, quantity }],
            })
            .expect(200),
        );
      const places = async () =>
        body<ShortPlaces>(
          await org.agent
            .get(`/v1/orders/${order.id}/shipments/places`)
            .expect(200),
        );

      return {
        calm,
        shelf,
        order,
        lineId: order.lines[0].id,
        preview,
        places,
      };
    }

    const SHORT_AND_LONG = [
      { code: 'CALM-2603', quantity: '40', expiresAt: inDays(103) },
      { code: 'CALM-2709', quantity: '60', expiresAt: inDays(668) },
    ];

    it('leaves out a lot with 103 days left for a customer who needs 180, takes the one with 668, and says what it leaves out', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await sale(alpha, 180, '80', SHORT_AND_LONG);

      const plan = await s.preview('60');
      expect(plan.minDaysLeft).toBe(180);
      expect(plan.lines[0].shortBy).toBeNull();
      // The short-dated lot after the one taken, taking nothing.
      expect(
        plan.lines[0].lots.map((lot) => [
          lot.code,
          lot.take,
          lot.taken,
          lot.shortDated,
        ]),
      ).toEqual([
        ['CALM-2709', '60.0000', true, false],
        ['CALM-2603', '0', false, true],
      ]);

      // 60 can ship; the 20 more the 103-day lot would cover is said.
      const { minDaysLeft, places } = await s.places();
      expect(minDaysLeft).toBe(180);
      expect(places[0].lines[0]).toEqual({
        lineId: s.lineId,
        outstanding: '80.0000',
        canShip: '60.0000',
        heldForOthers: '0.0000',
        notHere: '0.0000',
        expired: '0.0000',
        expiredLots: [],
        shortDated: '20.0000',
      });

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [{ lineId: s.lineId, quantity: '60' }],
        })
        .expect(201);
      expect(await byLot(s.calm, s.shelf)).toEqual({
        'CALM-2603': '40.0000',
        'CALM-2709': '0.0000',
      });
    });

    it('refuses more than the lots with days enough, saying the customer’s days and how many have fewer, and moves nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await sale(alpha, 180, '80', [
        ...SHORT_AND_LONG,
        { code: 'CALM-2410', quantity: '6', expiresAt: inDays(-35) },
      ]);

      expect((await s.preview('80')).lines[0].shortBy).toBe('20.0000');

      const refused = await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [{ lineId: s.lineId, quantity: '80' }],
        })
        .expect(409);
      expect(body<{ message: string }>(refused).message).toBe(
        said('en', 'stock.lots.shipShortDated', {
          usable: '60',
          sku: 'CALM-90',
          days: 180,
          shortDated: '40',
          expired: '6',
        }),
      );
      expect(await shipmentMovements()).toHaveLength(0);
    });

    it('ships a lot under the minimum chosen by hand (A8)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await sale(alpha, 180, '80', SHORT_AND_LONG);
      const [short] = await db
        .select()
        .from(lots)
        .where(eq(lots.code, 'CALM-2603'));

      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [
            {
              lineId: s.lineId,
              quantity: '40',
              lots: [{ lotId: short.id, quantity: '40' }],
            },
          ],
        })
        .expect(201);
      expect(await byLot(s.calm, s.shelf)).toEqual({
        'CALM-2603': '0.0000',
        'CALM-2709': '60.0000',
      });
    });

    // S37a: the Activity log entry counts the lots that left with fewer
    // days than the customer needs, by the one test, never their codes;
    // with no minimum it says nothing of them.
    it('counts in the shipment’s Activity log entry the lots that left with fewer days than the customer needs, and says nothing without a minimum (S37a)', async () => {
      const shippedEntry = async (orderId: string) => {
        const [entry] = await db
          .select({ payload: auditLog.payload })
          .from(auditLog)
          .where(
            and(
              eq(auditLog.action, 'order.shipped'),
              eq(auditLog.resourceId, orderId),
            ),
          );
        return entry.payload as Record<string, unknown>;
      };

      const alpha = await registerOrganization(app, 'alpha');
      const s = await sale(alpha, 180, '80', SHORT_AND_LONG);
      const byCode = Object.fromEntries(
        (await db.select().from(lots)).map((lot) => [lot.code, lot.id]),
      );
      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.shelf,
          lines: [
            {
              lineId: s.lineId,
              quantity: '80',
              lots: [
                { lotId: byCode['CALM-2603'], quantity: '40' },
                { lotId: byCode['CALM-2709'], quantity: '40' },
              ],
            },
          ],
        })
        .expect(201);
      const entry = await shippedEntry(s.order.id);
      expect(entry).toMatchObject({ shortDatedLots: 1 });
      expect(JSON.stringify(entry)).not.toContain('CALM-2603');

      const beta = await registerOrganization(app, 'beta');
      const b = await sale(beta, null, '40', SHORT_AND_LONG);
      await beta.agent
        .post(`/v1/orders/${b.order.id}/shipments`)
        .send({
          fromLocationId: b.shelf,
          lines: [{ lineId: b.lineId, quantity: '40' }],
        })
        .expect(201);
      expect(await shippedEntry(b.order.id)).not.toHaveProperty(
        'shortDatedLots',
      );
    });

    it('picks earliest expiry first with no minimum, as before', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await sale(alpha, null, '80', SHORT_AND_LONG);

      const plan = await s.preview('80');
      expect(plan.minDaysLeft).toBeNull();
      expect(
        plan.lines[0].lots.map((lot) => [lot.code, lot.take, lot.shortDated]),
      ).toEqual([
        ['CALM-2603', '40.0000', false],
        ['CALM-2709', '40.0000', false],
      ]);
      const { minDaysLeft, places } = await s.places();
      expect(minDaysLeft).toBeNull();
      expect(places[0].lines[0]).toMatchObject({
        canShip: '80.0000',
        shortDated: '0.0000',
      });
    });

    it('always takes a lot with no day, or with its expiry still to add', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await sale(alpha, 180, '20', [
        { code: 'SOON', quantity: '10', expiresAt: inDays(103) },
        { code: 'NEVER', quantity: '10' },
        { code: 'TO-ADD', quantity: '10', expiry: 'unknown' },
      ]);

      const plan = await s.preview('20');
      expect(plan.lines[0].shortBy).toBeNull();
      expect(
        plan.lines[0].lots.map((lot) => [lot.code, lot.taken, lot.shortDated]),
      ).toEqual([
        ['NEVER', true, false],
        ['TO-ADD', true, false],
        ['SOON', false, true],
      ]);
    });

    it('keeps the days on a customer, clears them, and refuses none or a fraction', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const partnerId = await createPartner(alpha.agent, {
        name: 'Harbour Health',
      });
      const read = async () =>
        body<{ minDaysLeft: number | null }>(
          await alpha.agent.get(`/v1/partners/${partnerId}`).expect(200),
        ).minDaysLeft;

      expect(await read()).toBeNull();
      await alpha.agent
        .patch(`/v1/partners/${partnerId}`)
        .send({ minDaysLeft: 180 })
        .expect(204);
      expect(await read()).toBe(180);
      // Another field saved leaves it as it is.
      await alpha.agent
        .patch(`/v1/partners/${partnerId}`)
        .send({ name: 'Harbour Health West' })
        .expect(204);
      expect(await read()).toBe(180);
      await alpha.agent
        .patch(`/v1/partners/${partnerId}`)
        .send({ minDaysLeft: null })
        .expect(204);
      expect(await read()).toBeNull();

      for (const minDaysLeft of [0, -5, 1.5, '180', 3651]) {
        await alpha.agent
          .patch(`/v1/partners/${partnerId}`)
          .send({ minDaysLeft })
          .expect(400);
      }
    });
  });

  /**
   * Void undoes a shipment recorded before the box left (ADR-041). Nothing is
   * deleted: the shipment and its movements stay, adjustments put each lot
   * back where it left, and the lines reopen.
   */
  /**
   * Ship from a whole site or zone (ADR-097, R4): the places inside it
   * marked available are walked, each lot leaving its own shelf, by the
   * one order across them, a lot on two shelves in path order (A5). The
   * shipment keeps the place chosen.
   */
  describe('a site as the source', () => {
    /**
     * Burnaby Warehouse: Zone A with shelves A1 and A2, Zone B with B1,
     * and Hold with Q1, marked not available. CALM-90's EARLY on A2 and
     * A1, LATE on B1 and SOONEST, the earliest, on Q1; SCOOP, with no lot,
     * on A2 and B1. A confirmed sale of 25 CALM-90 and 6 SCOOP.
     */
    async function warehouse(org: Org) {
      const partnerId = await createPartner(org.agent, {
        name: 'Harbour Health',
      });
      const place = (type: string, name: string, parentId?: string) =>
        createLocation(org.agent, { type, name, parentId });
      const site = await place('site', 'Burnaby Warehouse');
      const zoneA = await place('zone', 'Zone A', site);
      const zoneB = await place('zone', 'Zone B', site);
      const hold = await place('zone', 'Hold', site);
      // A2 made before A1, so path order, not the order they were made,
      // puts A1 first.
      const a2 = await place('shelf', 'A2', zoneA);
      const a1 = await place('shelf', 'A1', zoneA);
      const b1 = await place('shelf', 'B1', zoneB);
      const q1 = await place('shelf', 'Q1', hold);

      const calm = await variant(org, 'CALM-90', true);
      const scoop = await variant(org, 'SCOOP', false);
      await receive(org, calm, a2, '15', {
        code: 'EARLY',
        expiresAt: inDays(30),
      });
      await org.agent
        .post('/v1/stock/movements')
        .send({
          variantId: calm,
          lotId: await lotOf('EARLY'),
          fromLocationId: a2,
          toLocationId: a1,
          quantity: '5',
          reason: 'transfer',
        })
        .expect(201);
      await receive(org, calm, b1, '20', {
        code: 'LATE',
        expiresAt: inDays(180),
      });
      await receive(org, calm, q1, '50', {
        code: 'SOONEST',
        expiresAt: inDays(10),
      });
      await org.agent
        .patch(`/v1/locations/${q1}`)
        .send({ isAvailable: false })
        .expect(204);
      await receive(org, scoop, b1, '10');
      await receive(org, scoop, a2, '4');

      const order = body<{ order: OrderResponse }>(
        await org.agent
          .post('/v1/orders')
          .send({
            partnerId,
            direction: 'sale',
            lines: [
              {
                variantId: calm,
                quantityOrdered: '25',
                unitPrice: '10',
                currency: 'CAD',
              },
              {
                variantId: scoop,
                quantityOrdered: '6',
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
        site,
        zoneA,
        hold,
        a1,
        a2,
        b1,
        q1,
        calm,
        scoop,
        order,
        calmLine: lineOf(calm),
        scoopLine: lineOf(scoop),
      };
    }

    type Warehouse = Awaited<ReturnType<typeof warehouse>>;

    function messageOf(response: { body: unknown }) {
      return body<{ message: string }>(response).message;
    }

    async function lotOf(code: string) {
      const [lot] = await db.select().from(lots).where(eq(lots.code, code));
      return lot.id;
    }

    /** Each shipment movement as [lot, shelf, quantity], in the order made. */
    async function shippedFrom(w: Warehouse) {
      const shelf = new Map([
        [w.a1, 'A1'],
        [w.a2, 'A2'],
        [w.b1, 'B1'],
        [w.q1, 'Q1'],
      ]);
      const moved = await db
        .select({
          code: lots.code,
          sku: stockMovements.sku,
          from: stockMovements.fromLocationId,
          quantity: stockMovements.quantity,
        })
        .from(stockMovements)
        .leftJoin(lots, eq(lots.id, stockMovements.lotId))
        .where(eq(stockMovements.reason, 'shipment'))
        .orderBy(stockMovements.id);
      return moved.map((row) => [
        row.code ?? row.sku,
        shelf.get(row.from!) ?? row.from,
        row.quantity,
      ]);
    }

    function ship(org: Org, w: Warehouse, payload: Record<string, unknown>) {
      return org.agent.post(`/v1/orders/${w.order.id}/shipments`).send(payload);
    }

    it('ships from a whole site, each lot from its own shelf in path order, the shipment keeping the site (R4)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);

      const plan = body<{
        lines: {
          lots: {
            code: string;
            take: string;
            locationId: string;
            locationName: string | null;
            locationPath: string[];
          }[];
          shortBy: string | null;
        }[];
      }>(
        await alpha.agent
          .post(`/v1/orders/${w.order.id}/shipments/preview`)
          .send({
            fromLocationId: w.site,
            lines: [
              { lineId: w.calmLine, quantity: '25' },
              { lineId: w.scoopLine, quantity: '6' },
            ],
          })
          .expect(200),
      );
      // SOONEST sits on Q1, not available: never a candidate (A4).
      expect(
        plan.lines[0].lots.map((lot) => [
          lot.code,
          lot.locationName,
          lot.locationPath,
          lot.take,
        ]),
      ).toEqual([
        ['EARLY', 'A1', ['Burnaby Warehouse', 'Zone A'], '5.0000'],
        ['EARLY', 'A2', ['Burnaby Warehouse', 'Zone A'], '10.0000'],
        ['LATE', 'B1', ['Burnaby Warehouse', 'Zone B'], '10.0000'],
      ]);
      expect(plan.lines.map((line) => line.shortBy)).toEqual([null, null]);

      const shipment = body<{ shipment: ShipmentResponse }>(
        await ship(alpha, w, {
          fromLocationId: w.site,
          lines: [
            { lineId: w.calmLine, quantity: '25' },
            { lineId: w.scoopLine, quantity: '6' },
          ],
        }).expect(201),
      ).shipment;

      // Each movement records its shelf; stock with no lot shelf by shelf
      // in path order too, A2 before B1.
      expect(await shippedFrom(w)).toEqual([
        ['EARLY', 'A1', '5.0000'],
        ['EARLY', 'A2', '10.0000'],
        ['LATE', 'B1', '10.0000'],
        ['SCOOP', 'A2', '4.0000'],
        ['SCOOP', 'B1', '2.0000'],
      ]);
      expect(await byLot(w.calm, w.q1)).toEqual({ SOONEST: '50.0000' });

      const [header] = await db
        .select()
        .from(shipments)
        .where(eq(shipments.id, shipment.id));
      expect(header.fromLocationId).toBe(w.site);

      // The order's Shipments tab: each lot with its shelves (S6).
      const [listed] = body<
        {
          fromLocationId: string;
          items: {
            sku: string;
            lotCode: string | null;
            quantity: string;
            shelves: {
              locationId: string;
              locationName: string | null;
              locationPath: string[];
              quantity: string;
            }[];
          }[];
        }[]
      >(
        await alpha.agent.get(`/v1/orders/${w.order.id}/shipments`).expect(200),
      );
      expect(listed.fromLocationId).toBe(w.site);
      expect(
        listed.items.map((item) => [
          item.lotCode ?? item.sku,
          item.quantity,
          item.shelves.map((shelf) => [
            shelf.locationName,
            shelf.locationPath.join(' › '),
            shelf.quantity,
          ]),
        ]),
      ).toEqual([
        [
          'EARLY',
          '15.0000',
          [
            ['A1', 'Burnaby Warehouse › Zone A', '5.0000'],
            ['A2', 'Burnaby Warehouse › Zone A', '10.0000'],
          ],
        ],
        ['LATE', '10.0000', [['B1', 'Burnaby Warehouse › Zone B', '10.0000']]],
        [
          'SCOOP',
          '6.0000',
          [
            ['A2', 'Burnaby Warehouse › Zone A', '4.0000'],
            ['B1', 'Burnaby Warehouse › Zone B', '2.0000'],
          ],
        ],
      ]);

      // Movements, and so a lot's trace through its All movements, read
      // each shelf by its path.
      const movements = body<{
        entries: {
          lotCode: string | null;
          fromLocationName: string | null;
          fromLocationPath: string[];
        }[];
      }>(
        await alpha.agent
          .get(
            `/v1/stock/movements?lotId=${await lotOf('EARLY')}&reason=shipment`,
          )
          .expect(200),
      );
      expect(
        movements.entries
          .map((entry) => [entry.fromLocationName, entry.fromLocationPath])
          .sort(),
      ).toEqual([
        ['A1', ['Burnaby Warehouse', 'Zone A']],
        ['A2', ['Burnaby Warehouse', 'Zone A']],
      ]);

      // The Activity log names the place chosen, by reference (S8).
      const [logged] = await db
        .select({ payload: auditLog.payload })
        .from(auditLog)
        .where(eq(auditLog.action, 'order.shipped'));
      expect(logged.payload).toMatchObject({
        locationId: { id: w.site, label: 'Burnaby Warehouse' },
      });
    });

    it('prints the site chosen as Shipped from, and as the place it left (S5)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      const shipment = body<{ shipment: PackingSlip }>(
        await ship(alpha, w, {
          fromLocationId: w.site,
          lines: [{ lineId: w.calmLine, quantity: '25' }],
        }).expect(201),
      ).shipment;

      expect(shipment.fromLocationName).toBe('Burnaby Warehouse');
      expect(shipment.shippedFrom.siteName).toBe('Burnaby Warehouse');
      const words = wordsOf(
        packingSlipDocument(shipment, documentText('en', null, 'CA', 'UTC')),
      );
      expect(words).toContain('SHIPPED FROM');
      expect(words).toContain('Burnaby Warehouse');
      for (const shelf of ['A1', 'A2', 'B1', 'Zone A']) {
        expect(words).not.toContain(shelf);
      }
    });

    it('puts each lot back on its own shelf when the shipment is voided', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      const shipment = body<{ shipment: ShipmentResponse }>(
        await ship(alpha, w, {
          fromLocationId: w.site,
          lines: [
            { lineId: w.calmLine, quantity: '25' },
            { lineId: w.scoopLine, quantity: '6' },
          ],
        }).expect(201),
      ).shipment;

      await alpha.agent
        .post(`/v1/orders/${w.order.id}/shipments/${shipment.id}/void`)
        .send({ reason: 'Packed from the wrong order' })
        .expect(204);

      expect(await byLot(w.calm, w.a1)).toEqual({ EARLY: '5.0000' });
      expect(await byLot(w.calm, w.a2)).toEqual({ EARLY: '10.0000' });
      expect(await byLot(w.calm, w.b1)).toEqual({ LATE: '20.0000' });
      const scoopAt = async (locationId: string) =>
        (
          await db
            .select({ quantity: stockLevels.quantity })
            .from(stockLevels)
            .where(
              and(
                eq(stockLevels.variantId, w.scoop),
                eq(stockLevels.locationId, locationId),
              ),
            )
        )[0].quantity;
      expect(await scoopAt(w.a2)).toBe('4.0000');
      expect(await scoopAt(w.b1)).toBe('10.0000');
    });

    it('ships from an exact shelf as before, nothing from the shelves beside it', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);

      await ship(alpha, w, {
        fromLocationId: w.a2,
        lines: [
          { lineId: w.calmLine, quantity: '7' },
          { lineId: w.scoopLine, quantity: '3' },
        ],
      }).expect(201);

      expect(await shippedFrom(w)).toEqual([
        ['EARLY', 'A2', '7.0000'],
        ['SCOOP', 'A2', '3.0000'],
      ]);
      expect(await byLot(w.calm, w.a1)).toEqual({ EARLY: '5.0000' });

      // Too little there is refused, as before, naming what is missing.
      const refused = await ship(alpha, w, {
        fromLocationId: w.a2,
        lines: [{ lineId: w.scoopLine, quantity: '3' }],
      }).expect(409);
      expect(messageOf(refused)).toBe(
        'Not enough SCOOP at that location: 3 needed, 2.0000 short. Choose another place to take it from, or a smaller quantity.',
      );
    });

    it('leaves out a place inside marked not available, and refuses a place with nothing inside available, in plain words (A4)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);

      // SOONEST on Q1 expires first, and is never a candidate from the
      // site: Q1 is marked not available.
      const plan = body<PlanResponse>(
        await alpha.agent
          .post(`/v1/orders/${w.order.id}/shipments/preview`)
          .send({
            fromLocationId: w.site,
            lines: [{ lineId: w.calmLine, quantity: '25' }],
          })
          .expect(200),
      );
      expect(plan.lines[0].lots.map((lot) => lot.code)).not.toContain(
        'SOONEST',
      );

      // Hold has nothing inside it marked available: said so, at the
      // preview and at Ship alike, and nothing moves.
      const expected =
        'Every place inside Hold is marked not available, so nothing there can be picked. Choose another place, or mark one available in Locations.';
      const previewed = await alpha.agent
        .post(`/v1/orders/${w.order.id}/shipments/preview`)
        .send({
          fromLocationId: w.hold,
          lines: [{ lineId: w.calmLine, quantity: '1' }],
        })
        .expect(409);
      expect(messageOf(previewed)).toBe(expected);
      const refused = await ship(alpha, w, {
        fromLocationId: w.hold,
        lines: [{ lineId: w.calmLine, quantity: '1' }],
      }).expect(409);
      expect(messageOf(refused)).toBe(expected);

      // Q1 chosen exactly is still refused by the stock check, as before.
      const exact = await ship(alpha, w, {
        fromLocationId: w.q1,
        lines: [{ lineId: w.calmLine, quantity: '1' }],
      }).expect(409);
      expect(messageOf(exact)).toBe(
        'Q1 holds stock that is not for sending. Move it to an available location first.',
      );
      expect(await shippedFrom(w)).toEqual([]);
    });

    it('takes a lot chosen by hand from the shelf it names, or from its shelves in path order (S3)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      const early = await lotOf('EARLY');
      const late = await lotOf('LATE');

      await ship(alpha, w, {
        fromLocationId: w.site,
        lines: [
          {
            lineId: w.calmLine,
            quantity: '15',
            lots: [
              { lotId: early, quantity: '8' },
              { lotId: late, quantity: '7', locationId: w.b1 },
            ],
          },
        ],
      }).expect(201);

      expect(await shippedFrom(w)).toEqual([
        ['EARLY', 'A1', '5.0000'],
        ['EARLY', 'A2', '3.0000'],
        ['LATE', 'B1', '7.0000'],
      ]);

      // A shelf the site does not draw on, Q1, or too much of a lot across
      // its shelves: refused, naming the lot, and nothing moves.
      const outside = await ship(alpha, w, {
        fromLocationId: w.site,
        lines: [
          {
            lineId: w.calmLine,
            quantity: '1',
            lots: [
              {
                lotId: await lotOf('SOONEST'),
                quantity: '1',
                locationId: w.q1,
              },
            ],
          },
        ],
      }).expect(400);
      expect(messageOf(outside)).toBe(
        'Lot SOONEST was chosen at a place outside the one picked from, or at one not marked available. Choose its lots again.',
      );
      const tooMuch = await ship(alpha, w, {
        fromLocationId: w.site,
        lines: [
          {
            lineId: w.calmLine,
            quantity: '8',
            lots: [{ lotId: early, quantity: '8' }],
          },
        ],
      }).expect(409);
      expect(messageOf(tooMuch)).toBe(
        'Not enough of lot EARLY at that location: 8 chosen, 1.0000 short. Choose its lots again.',
      );
      expect(await shippedFrom(w)).toHaveLength(3);
    });

    it('refuses another organization’s place, at the preview and as a lot’s shelf', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const w = await warehouse(alpha);
      const theirs = await createLocation(beta.agent, {
        type: 'site',
        name: 'Theirs',
      });

      const previewed = await alpha.agent
        .post(`/v1/orders/${w.order.id}/shipments/preview`)
        .send({
          fromLocationId: theirs,
          lines: [{ lineId: w.calmLine, quantity: '1' }],
        })
        .expect(400);
      expect(messageOf(previewed)).toBe(
        'That location is not in this organization. Choose one from the list.',
      );

      const shelved = await ship(alpha, w, {
        fromLocationId: w.site,
        lines: [
          {
            lineId: w.calmLine,
            quantity: '1',
            lots: [
              {
                lotId: await lotOf('EARLY'),
                quantity: '1',
                locationId: theirs,
              },
            ],
          },
        ],
      }).expect(400);
      expect(messageOf(shelved)).toBe(
        'Lot EARLY was chosen at a place outside the one picked from, or at one not marked available. Choose its lots again.',
      );
      expect(await shippedFrom(w)).toEqual([]);
    });

    it('names each shelf only to a reader who may see places, its id kept (ADR-093, 96a)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const w = await warehouse(alpha);
      await ship(alpha, w, {
        fromLocationId: w.site,
        lines: [{ lineId: w.calmLine, quantity: '25' }],
      }).expect(201);

      await customRole(app, alpha.organizationId, 'Packer', [
        'orders.view',
        'orders.ship',
      ]);
      const packer = await addMember(
        app,
        alpha,
        'packer@example.com',
        'Packer',
      );

      const listed = await packer
        .get(`/v1/orders/${w.order.id}/shipments`)
        .expect(200);
      const [shipment] = body<
        {
          items: {
            shelves: {
              locationId: string;
              locationName: string | null;
              locationCode: string | null;
              locationPath: string[];
            }[];
          }[];
        }[]
      >(listed);
      expect(shipment.items.flatMap((item) => item.shelves)).toEqual([
        expect.objectContaining({
          locationId: w.a1,
          locationName: null,
          locationCode: null,
          locationPath: [],
        }),
        expect.objectContaining({ locationId: w.a2, locationName: null }),
        expect.objectContaining({ locationId: w.b1, locationName: null }),
      ]);

      const previewed = await packer
        .post(`/v1/orders/${w.order.id}/shipments/preview`)
        .send({
          fromLocationId: w.site,
          lines: [{ lineId: w.calmLine, quantity: '0.0001' }],
        })
        .expect(200);
      for (const response of [listed, previewed]) {
        for (const name of ['A1', 'Zone A', 'Burnaby Warehouse']) {
          expect(response.text).not.toContain(name);
        }
      }
    });
  });

  describe('Ship from’s places', () => {
    interface ShipFromResponse {
      places: {
        locationId: string;
        locationName: string;
        locationPath: string[];
        type: string;
        hasPlacesInside: boolean;
        lines: {
          lineId: string;
          outstanding: string;
          canShip: string;
          heldForOthers: string;
          notHere: string;
          expired: string;
          expiredLots: string[];
        }[];
      }[];
    }

    /**
     * The board's demo sale, SO-DEMO-2: Main warehouse, Aisle 1 with
     * Shelf 1-A and Shelf 1-B, and Quarantine with Q1, marked not
     * available; Office, a site of its own. FOCUS-60CT's F-2609 200 on
     * 1-A beside F-2410's 38, expired, F-2611 300 on 1-B, and 1000 good on
     * Q1; BOX-S 6 on 1-B; TAPE 10 at Office. A sale of 162 FOCUS-60CT
     * confirmed first, then this one, of 500 and 6 BOX-S.
     */
    async function demoSale(org: Org) {
      const place = (type: string, name: string, parentId?: string) =>
        createLocation(org.agent, { type, name, parentId });
      const site = await place('site', 'Main warehouse');
      const aisle = await place('zone', 'Aisle 1', site);
      const shelfA = await place('shelf', 'Shelf 1-A', aisle);
      const shelfB = await place('shelf', 'Shelf 1-B', aisle);
      const quarantine = await place('zone', 'Quarantine', site);
      const q1 = await place('shelf', 'Q1', quarantine);
      const office = await place('site', 'Office');

      const focus = await variant(org, 'FOCUS-60CT', true);
      const box = await variant(org, 'BOX-S', false);
      const tape = await variant(org, 'TAPE', false);
      await receive(org, focus, shelfA, '200', {
        code: 'F-2609',
        expiresAt: inDays(300),
      });
      await receive(org, focus, shelfA, '38', {
        code: 'F-2410',
        expiresAt: inDays(-35),
      });
      await receive(org, focus, shelfB, '300', {
        code: 'F-2611',
        expiresAt: inDays(360),
      });
      await receive(org, focus, q1, '1000', {
        code: 'F-2612',
        expiresAt: inDays(390),
      });
      await org.agent
        .patch(`/v1/locations/${q1}`)
        .send({ isAvailable: false })
        .expect(204);
      await receive(org, box, shelfB, '6');
      await receive(org, tape, office, '10');

      async function confirmedSale(
        name: string,
        lines: { variantId: string; quantityOrdered: string }[],
      ) {
        const partnerId = await createPartner(org.agent, { name });
        const order = body<{ order: OrderResponse }>(
          await org.agent
            .post('/v1/orders')
            .send({
              partnerId,
              direction: 'sale',
              lines: lines.map((line) => ({
                ...line,
                unitPrice: '10',
                currency: 'CAD',
              })),
            })
            .expect(201),
        ).order;
        await org.agent
          .patch(`/v1/orders/${order.id}`)
          .send({ status: 'confirmed' })
          .expect(204);
        return order;
      }

      await confirmedSale('Northside Pharmacy', [
        { variantId: focus, quantityOrdered: '162' },
      ]);
      const order = await confirmedSale('Harbour Health', [
        { variantId: focus, quantityOrdered: '500' },
        { variantId: box, quantityOrdered: '6' },
      ]);
      const lineOf = (variantId: string) =>
        order.lines.find((line) => line.variantId === variantId)!.id;

      return {
        site,
        aisle,
        shelfA,
        shelfB,
        quarantine,
        q1,
        office,
        order,
        focusLine: lineOf(focus),
        boxLine: lineOf(box),
      };
    }

    function placesOf(org: Org, orderId: string) {
      return org.agent.get(`/v1/orders/${orderId}/shipments/places`);
    }

    it('answers the demo sale of 500: 338 can ship, 162 is held for other orders and 38 have expired, the site first, and Ship takes the 338 (R5)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await demoSale(alpha);

      const { places } = body<ShipFromResponse>(
        await placesOf(alpha, s.order.id).expect(200),
      );

      // Each line as [outstanding, can ship, held, not here, expired].
      const figures = (
        line: ShipFromResponse['places'][number]['lines'][0],
      ) => [
        line.outstanding,
        line.canShip,
        line.heldForOthers,
        line.notHere,
        line.expired,
      ];
      expect(
        places.map((place) => [
          place.locationName,
          place.locationPath,
          place.type,
          place.hasPlacesInside,
          place.lines.map((line) => [line.lineId, ...figures(line)]),
        ]),
      ).toEqual([
        [
          'Main warehouse',
          [],
          'site',
          true,
          [
            [
              s.focusLine,
              '500.0000',
              '338.0000',
              '162.0000',
              '0.0000',
              '38.0000',
            ],
            [s.boxLine, '6.0000', '6.0000', '0.0000', '0.0000', '0.0000'],
          ],
        ],
        // As much as the site, and below it in path order.
        [
          'Aisle 1',
          ['Main warehouse'],
          'zone',
          true,
          [
            [
              s.focusLine,
              '500.0000',
              '338.0000',
              '162.0000',
              '0.0000',
              '38.0000',
            ],
            [s.boxLine, '6.0000', '6.0000', '0.0000', '0.0000', '0.0000'],
          ],
        ],
        [
          'Shelf 1-B',
          ['Main warehouse', 'Aisle 1'],
          'shelf',
          false,
          [
            [
              s.focusLine,
              '500.0000',
              '300.0000',
              '0.0000',
              '200.0000',
              '0.0000',
            ],
            [s.boxLine, '6.0000', '6.0000', '0.0000', '0.0000', '0.0000'],
          ],
        ],
        [
          'Shelf 1-A',
          ['Main warehouse', 'Aisle 1'],
          'shelf',
          false,
          [
            [
              s.focusLine,
              '500.0000',
              '200.0000',
              '0.0000',
              '300.0000',
              '38.0000',
            ],
            [s.boxLine, '6.0000', '0.0000', '0.0000', '6.0000', '0.0000'],
          ],
        ],
      ]);

      // The 38 expired named by their lot, wherever they are counted
      // (review 5).
      expect(
        places.map((place) => [
          place.locationName,
          place.lines.map((line) => line.expiredLots),
        ]),
      ).toEqual([
        ['Main warehouse', [['F-2410'], []]],
        ['Aisle 1', [['F-2410'], []]],
        ['Shelf 1-B', [[], []]],
        ['Shelf 1-A', [['F-2410'], []]],
      ]);

      // The quantity it fills is the one Ship takes: one more is refused
      // by the hold, and the 338 ships, nothing refused after.
      const over = await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.site,
          lines: [{ lineId: s.focusLine, quantity: '339' }],
        })
        .expect(409);
      expect(body<{ message: string }>(over).message).toContain(
        'Only 338 FOCUS-60CT can be taken: 162 are held for other orders',
      );
      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments`)
        .send({
          fromLocationId: s.site,
          lines: [
            { lineId: s.focusLine, quantity: '338' },
            { lineId: s.boxLine, quantity: '6' },
          ],
        })
        .expect(201);

      // What is left to ship is held for the other order; the box line,
      // shipped in full, is no longer asked about.
      const after = body<ShipFromResponse>(
        await placesOf(alpha, s.order.id).expect(200),
      );
      expect(after.places[0].locationName).toBe('Main warehouse');
      expect(after.places[0].lines.map(figures)).toEqual([
        ['162.0000', '0.0000', '162.0000', '0.0000', '38.0000'],
      ]);
    });

    it('leaves out a place holding none of the order, and a place not marked available with all it holds (A4)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await demoSale(alpha);

      const { places } = body<ShipFromResponse>(
        await placesOf(alpha, s.order.id).expect(200),
      );
      const offered = places.map((place) => place.locationId);
      expect(offered).toEqual([s.site, s.aisle, s.shelfB, s.shelfA]);
      for (const absent of [s.office, s.quarantine, s.q1]) {
        expect(offered).not.toContain(absent);
      }
    });

    it('answers another organization’s order as not found', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await demoSale(alpha);

      await placesOf(beta, s.order.id).expect(404);
    });

    it('refuses a reader who may ship and may not see places, saying shipping needs Locations as well and whom to ask (S9a)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await demoSale(alpha);
      await customRole(app, alpha.organizationId, 'Packer', [
        'orders.view',
        'orders.ship',
      ]);
      const packer = await addMember(
        app,
        alpha,
        'packer@example.com',
        'Packer',
      );

      const refused = await packer
        .get(`/v1/orders/${s.order.id}/shipments/places`)
        .expect(403);
      const { message } = body<{ message: string }>(refused);
      expect(message).toMatch(
        new RegExp(
          `^${said('en', 'orders.shipNeedsLocations', { refusal: '' }).trim()} `,
        ),
      );
      expect(message).toContain(
        `“${said('en', 'permissions.locations.view')}”`,
      );
      expect(message).toContain('Owner can change your roles.');
      expect(refused.text).not.toContain('Main warehouse');
    });
  });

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

  /**
   * Edit shipment details (ADR-097, S15a): Ship takes the carrier and the
   * tracking number as optional, since a number often comes once the goods
   * are packed, and they are given or corrected afterwards on a shipment
   * that stands.
   */
  describe('shipment details', () => {
    /** All 10 of the scoop, with neither a carrier nor a tracking number. */
    async function shipBare(org: Org, s: Awaited<ReturnType<typeof scenario>>) {
      return body<{ shipment: PackingSlip }>(
        await org.agent
          .post(`/v1/orders/${s.order.id}/shipments`)
          .send({
            fromLocationId: s.shelf,
            lines: [{ lineId: s.bottleLine, quantity: '10' }],
          })
          .expect(201),
      ).shipment;
    }

    function detailsOf(orderId: string, shipmentId: string) {
      return `/v1/orders/${orderId}/shipments/${shipmentId}`;
    }

    async function updates() {
      return db
        .select({ payload: auditLog.payload })
        .from(auditLog)
        .where(eq(auditLog.action, 'order.shipment_updated'));
    }

    it('adds the carrier and tracking number after Ship, trimmed, the packing slip printed again showing them, the Activity log keeping each from and to', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipped = await shipBare(alpha, s);
      expect(shipped.carrier).toBeNull();
      expect(shipped.trackingNumber).toBeNull();

      // Answered with the shipment as the Shipments tab reads it, which
      // the tab then shows (ADR-068).
      const shipment = body<Record<string, unknown>>(
        await alpha.agent
          .patch(detailsOf(s.order.id, shipped.id))
          .send({ carrier: '  Canada Post ', trackingNumber: '7023 4455 01' })
          .expect(200),
      );
      expect(shipment.id).toBe(shipped.id);
      expect(shipment.carrier).toBe('Canada Post');
      expect(shipment.trackingNumber).toBe('7023 4455 01');

      // The Shipments tab reads them as answered, and so does the slip
      // printed again.
      const [listed] = body<Record<string, unknown>[]>(
        await alpha.agent.get(`/v1/orders/${s.order.id}/shipments`).expect(200),
      );
      expect(shipment).toEqual(listed);
      const slip = body<PackingSlip>(
        await alpha.agent.get(detailsOf(s.order.id, shipped.id)).expect(200),
      );
      const words = wordsOf(
        packingSlipDocument(slip, documentText('en', null, 'CA', 'UTC')),
      );
      expect(words).toContain('Carrier: Canada Post');
      expect(words).toContain('Tracking: 7023 4455 01');

      // Under the order, the shipment by reference, each field from and to.
      const [logged] = await updates();
      expect(logged.payload).toEqual({
        shipmentId: {
          id: shipped.id,
          label: expect.stringContaining('7023 4455 01') as unknown,
          orderId: s.order.id,
        },
        carrier: { from: null, to: 'Canada Post' },
        trackingNumber: { from: null, to: '7023 4455 01' },
      });

      // One field corrected: only it is recorded; the same again, nothing.
      await alpha.agent
        .patch(detailsOf(s.order.id, shipped.id))
        .send({ trackingNumber: '7023 4455 02' })
        .expect(200);
      await alpha.agent
        .patch(detailsOf(s.order.id, shipped.id))
        .send({ carrier: 'Canada Post', trackingNumber: '7023 4455 02' })
        .expect(200);
      const logs = await updates();
      expect(logs).toHaveLength(2);
      expect(logs.map((row) => row.payload)).toContainEqual(
        expect.objectContaining({
          trackingNumber: { from: '7023 4455 01', to: '7023 4455 02' },
        }),
      );
      expect(
        logs.filter((row) => (row.payload as Record<string, unknown>).carrier),
      ).toHaveLength(1);
    });

    it('clears a value sent empty, leaves one left out as it was, and refuses one over 100 characters', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipped = await shipBare(alpha, s);
      await alpha.agent
        .patch(detailsOf(s.order.id, shipped.id))
        .send({ carrier: 'Purolator', trackingNumber: 'PUR-1' })
        .expect(200);

      const shipment = body<{
        carrier: string | null;
        trackingNumber: string | null;
      }>(
        await alpha.agent
          .patch(detailsOf(s.order.id, shipped.id))
          .send({ carrier: '   ' })
          .expect(200),
      );
      expect(shipment.carrier).toBeNull();
      expect(shipment.trackingNumber).toBe('PUR-1');

      expect((await updates()).map((row) => row.payload)).toContainEqual(
        expect.objectContaining({ carrier: { from: 'Purolator', to: null } }),
      );

      await alpha.agent
        .patch(detailsOf(s.order.id, shipped.id))
        .send({ trackingNumber: 'x'.repeat(101) })
        .expect(400);
      const [row] = await db
        .select({ trackingNumber: shipments.trackingNumber })
        .from(shipments)
        .where(eq(shipments.id, shipped.id));
      expect(row.trackingNumber).toBe('PUR-1');
    });

    it('refuses a voided shipment, saying why, and changes nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const shipped = await shipBare(alpha, s);
      await alpha.agent
        .post(`/v1/orders/${s.order.id}/shipments/${shipped.id}/void`)
        .send({ reason: 'Recorded on the wrong order' })
        .expect(204);

      const refused = await alpha.agent
        .patch(detailsOf(s.order.id, shipped.id))
        .send({ carrier: 'Canada Post' })
        .expect(409);
      expect(body<{ message: string }>(refused).message).toBe(
        said('en', 'orders.shipmentVoidedDetails'),
      );

      const [row] = await db
        .select({ carrier: shipments.carrier })
        .from(shipments)
        .where(eq(shipments.id, shipped.id));
      expect(row.carrier).toBeNull();
      expect(await updates()).toHaveLength(0);
    });

    it('refuses a Viewer, who may not ship, and finds no other organization’s shipment', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await scenario(alpha);
      const shipped = await shipBare(alpha, s);
      const viewer = await addViewer(app, alpha, 'viewer@alpha.example.com');

      await viewer
        .patch(detailsOf(s.order.id, shipped.id))
        .send({ carrier: 'Canada Post' })
        .expect(403);
      await beta.agent
        .patch(detailsOf(s.order.id, shipped.id))
        .send({ carrier: 'Canada Post' })
        .expect(404);

      const [row] = await db
        .select({ carrier: shipments.carrier })
        .from(shipments)
        .where(eq(shipments.id, shipped.id));
      expect(row.carrier).toBeNull();
    });
  });
});
