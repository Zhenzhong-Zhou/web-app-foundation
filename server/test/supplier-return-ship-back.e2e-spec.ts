import type { INestApplication } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  codeFacts,
  lots,
  orderLines,
  stockLevels,
  stockMovements,
  stockValuations,
  valuationPools,
} from '../src/database/schema';
import {
  each,
  expectCostToFollow,
  expectEachLotAt,
} from './utils/cost-follows';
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
import { lendToHolder } from './utils/holders';
import { resetDatabase } from './utils/reset-db';
import {
  confirmedPurchase,
  vitaminAndSyrup,
} from './utils/supplier-return-world';
import {
  buy,
  cad,
  expectBooksToReconcile,
  poolOf,
  valuationOf,
} from './utils/valuation';

interface ReturnLine {
  id: string;
  sku: string;
  quantity: string;
  answer: string | null;
  lots: { lotId: string; code: string; quantity: string }[];
  pickableAt: {
    lotCode: string | null;
    locationId: string;
    locationName: string | null;
    quantity: string;
  }[];
}

interface SupplierReturn {
  id: string;
  number: string;
  status: string;
  supplierReturnNumber: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  collectedBy: string | null;
  shippedAt: string | null;
  shippedByName: string | null;
  undoneAt: string | null;
  undoneByName: string | null;
  undoReason: string | null;
  lines: ReturnLine[];
}

interface ShipBackPlace {
  lineId: string;
  sku: string;
  lotCode: string | null;
  expired: boolean;
  locationId: string;
  locationName: string | null;
  isAvailable: boolean;
  onHand: string;
  quantity: string;
}

/**
 * Ship back and its undo (ADR-098, R3, R4): the goods leave, each lot from
 * the shelves named or proposed, as movements of their own reason naming
 * the return, an expired lot and a place not available among them, never
 * stock a sale holds or a run was issued; Received stays and Returned
 * rises beside it. The undo puts each lot back on the shelf it left, at
 * the value that left with it. Nothing moves when it is refused.
 */
describe('Supplier returns shipped back (e2e)', () => {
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
   * A supplier and a customer; Main, and Quarantine, a place marked not
   * available; VITC-100 without lots and ELD-250 by lot; a purchase of 100
   * VITC-100 at 4.20 and 48 ELD-250 at 2.00, confirmed and received at
   * Main, 30 of ELD-A and 18 of ELD-B.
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
    const customer = await createPartner(org.agent, {
      name: 'Northside Pharmacy',
    });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const quarantine = await createLocation(org.agent, {
      type: 'site',
      name: 'Quarantine',
    });
    await org.agent
      .patch(`/v1/locations/${quarantine}`)
      .send({ isAvailable: false })
      .expect(204);
    const { vitamin, syrup } = await vitaminAndSyrup(org.agent);

    const order = await confirmedPurchase(org.agent, supplier, [
      { variantId: vitamin, quantity: '100', unitPrice: '4.20' },
      { variantId: syrup, quantity: '48', unitPrice: '2.00' },
    ]);
    const { lineOf } = order;
    await order.receive(vitamin, main, '100').expect(201);
    await order.receive(syrup, main, '30', 'ELD-A').expect(201);
    await order.receive(syrup, main, '18', 'ELD-B').expect(201);

    return {
      org,
      supplier,
      customer,
      main,
      quarantine,
      vitamin,
      syrup,
      order,
      lineOf,
    };
  }

  type World = Awaited<ReturnType<typeof world>>;

  async function lotOf(w: World, code: string): Promise<string> {
    const [lot] = await db
      .select({ id: lots.id })
      .from(lots)
      .where(
        and(eq(lots.organizationId, w.org.organizationId), eq(lots.code, code)),
      );
    return lot.id;
  }

  async function raised(w: World, payload: Record<string, unknown>) {
    return body<{ supplierReturn: SupplierReturn }>(
      await w.org.agent.post('/v1/supplier-returns').send(payload).expect(201),
    ).supplierReturn;
  }

  async function read(w: World, id: string) {
    return body<{ supplierReturn: SupplierReturn }>(
      await w.org.agent.get(`/v1/supplier-returns/${id}`).expect(200),
    ).supplierReturn;
  }

  async function plan(w: World, id: string) {
    return body<{ shipBack: { places: ShipBackPlace[] } }>(
      await w.org.agent.get(`/v1/supplier-returns/${id}/ship-back`).expect(200),
    ).shipBack.places;
  }

  const shipBack = (w: World, id: string, payload = {}, agent = w.org.agent) =>
    agent.post(`/v1/supplier-returns/${id}/ship-back`).send(payload);

  const undo = (
    w: World,
    id: string,
    reason = 'Recorded a day early',
    agent = w.org.agent,
  ) => agent.post(`/v1/supplier-returns/${id}/undo-ship-back`).send({ reason });

  const transfer = (w: World, payload: Record<string, unknown>) =>
    w.org.agent
      .post('/v1/stock/movements')
      .send({ reason: 'transfer', ...payload })
      .expect(201);

  const vitaminLine = (
    w: World,
    quantity: string,
    answerWanted = 'credit',
  ) => ({
    variantId: w.vitamin,
    quantity,
    reason: 'damaged',
    answerWanted,
  });

  /** What one item holds at each place, by lot code, as text. */
  async function onHand(w: World, variantId: string) {
    const rows = await db
      .select({
        locationId: stockLevels.locationId,
        lotId: stockLevels.lotId,
        quantity: stockLevels.quantity,
      })
      .from(stockLevels)
      .where(
        and(
          eq(stockLevels.organizationId, w.org.organizationId),
          eq(stockLevels.variantId, variantId),
        ),
      )
      .orderBy(asc(stockLevels.locationId), asc(stockLevels.lotId));
    const codes = new Map<string, string>();
    for (const row of rows) {
      if (row.lotId && !codes.has(row.lotId)) {
        const [lot] = await db
          .select({ code: lots.code })
          .from(lots)
          .where(eq(lots.id, row.lotId));
        codes.set(row.lotId, lot.code);
      }
    }
    const place = (id: string) =>
      id === w.main ? 'Main' : id === w.quarantine ? 'Quarantine' : id;
    return rows
      .filter((row) => row.quantity !== '0.0000')
      .map(
        (row) =>
          `${place(row.locationId)} ${row.lotId ? codes.get(row.lotId) : '-'} ${row.quantity}`,
      )
      .sort();
  }

  /** A purchase line's received and returned. */
  async function lineCounts(w: World, variantId: string) {
    const [line] = await db
      .select({
        received: orderLines.quantityFulfilled,
        returned: orderLines.quantityReturned,
      })
      .from(orderLines)
      .where(eq(orderLines.id, w.lineOf(variantId)));
    return line;
  }

  /** The return's movements, in the order written. */
  async function movementsOf(w: World, id: string) {
    return db
      .select({
        id: stockMovements.id,
        sku: stockMovements.sku,
        reason: stockMovements.reason,
        reasonDetail: stockMovements.reasonDetail,
        fromLocationId: stockMovements.fromLocationId,
        toLocationId: stockMovements.toLocationId,
        quantity: stockMovements.quantity,
      })
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.organizationId, w.org.organizationId),
          eq(stockMovements.referenceType, 'supplier_return'),
          eq(stockMovements.referenceId, id),
        ),
      )
      .orderBy(asc(stockMovements.id));
  }

  /** Every stock, value and kept-count row of the organization, in order. */
  async function books(organizationId: string) {
    const levels = await db
      .select()
      .from(stockLevels)
      .where(eq(stockLevels.organizationId, organizationId))
      .orderBy(asc(stockLevels.id));
    const movements = await db
      .select({ id: stockMovements.id })
      .from(stockMovements)
      .where(eq(stockMovements.organizationId, organizationId))
      .orderBy(asc(stockMovements.id));
    const valuations = await db
      .select({ id: stockValuations.id })
      .from(stockValuations)
      .where(eq(stockValuations.organizationId, organizationId))
      .orderBy(asc(stockValuations.id));
    const pools = await db
      .select()
      .from(valuationPools)
      .where(eq(valuationPools.organizationId, organizationId))
      .orderBy(asc(valuationPools.id));
    const facts = await db
      .select()
      .from(codeFacts)
      .where(eq(codeFacts.organizationId, organizationId));
    return { levels, movements, valuations, pools, facts };
  }

  function messageOf(res: { body: unknown }): string {
    return body<{ message: string }>(res).message;
  }

  describe('shipping back', () => {
    it('ships back from the shelves proposed, places not available first, stock falling, Returned rising and Received staying', async () => {
      const w = await world('alpha');
      const lotA = await lotOf(w, 'ELD-A');
      // Set apart: 8 of ELD-A wait at Quarantine.
      await transfer(w, {
        variantId: w.syrup,
        lotId: lotA,
        fromLocationId: w.main,
        toLocationId: w.quarantine,
        quantity: '8',
      });

      const sr = await raised(w, {
        orderId: w.order.id,
        supplierReturnNumber: 'PX-RMA-8821',
        lines: [
          vitaminLine(w, '12'),
          {
            variantId: w.syrup,
            reason: 'expired_or_quality',
            answerWanted: 'replace',
            lots: [{ lotId: lotA, quantity: '10' }],
          },
        ],
      });

      // Open, what of its goods a sale could still pick at Main (11a). Of
      // the 10 of ELD-A, the 8 already set apart at Quarantine count for
      // the return, so only 2 more could go (S9a), where the 22 at Main
      // once read as all 10; each place says what could go from it.
      const open = await read(w, sr.id);
      expect(
        open.lines.map((line) => [
          line.sku,
          line.pickableAt.map((at) => [
            at.lotCode,
            at.locationName,
            at.quantity,
          ]),
        ]),
      ).toEqual([
        ['VITC-100', [[null, 'Main', '12.0000']]],
        ['ELD-250', [['ELD-A', 'Main', '2.0000']]],
      ]);

      expect(
        (await plan(w, sr.id)).map((place) => [
          place.sku,
          place.lotCode,
          place.locationName,
          place.isAvailable,
          place.onHand,
          place.quantity,
        ]),
      ).toEqual([
        ['VITC-100', null, 'Main', true, '100.0000', '12.0000'],
        ['ELD-250', 'ELD-A', 'Quarantine', false, '8.0000', '8.0000'],
        ['ELD-250', 'ELD-A', 'Main', true, '22.0000', '2.0000'],
      ]);

      const sent = body<{ supplierReturn: SupplierReturn }>(
        await shipBack(w, sr.id, {
          carrier: 'Purolator',
          collectedBy: 'R. Singh',
        }).expect(200),
      ).supplierReturn;
      expect(sent).toMatchObject({
        status: 'sent',
        carrier: 'Purolator',
        trackingNumber: null,
        collectedBy: 'R. Singh',
        undoneAt: null,
      });
      expect(sent.shippedAt).not.toBeNull();
      expect(sent.shippedByName).not.toBeNull();
      // Once sent, nothing waits to be picked.
      expect(sent.lines.map((line) => line.pickableAt)).toEqual([[], []]);

      expect(await onHand(w, w.vitamin)).toEqual(['Main - 88.0000']);
      expect(await onHand(w, w.syrup)).toEqual([
        'Main ELD-A 20.0000',
        'Main ELD-B 18.0000',
      ]);
      expect(await lineCounts(w, w.vitamin)).toEqual({
        received: '100.0000',
        returned: '12.0000',
      });
      expect(await lineCounts(w, w.syrup)).toEqual({
        received: '48.0000',
        returned: '10.0000',
      });

      const moved = await movementsOf(w, sr.id);
      expect(
        moved.map((m) => [m.sku, m.reason, m.toLocationId, m.quantity]),
      ).toEqual(
        expect.arrayContaining([
          ['VITC-100', 'supplier_return', null, '12.0000'],
          ['ELD-250', 'supplier_return', null, '8.0000'],
          ['ELD-250', 'supplier_return', null, '2.0000'],
        ]),
      );
      expect(moved).toHaveLength(3);

      // Each leaves at its pool's cost (A1): the item without lots at its
      // average, 12 × 4.20.
      const vitaminOut = moved.find((m) => m.sku === 'VITC-100')!;
      expect((await valuationOf(db, vitaminOut.id)).value).toBe('-50.400000');
    });

    it('takes the shelves named, a shelf for each lot', async () => {
      const w = await world('alpha');
      const lotA = await lotOf(w, 'ELD-A');
      await transfer(w, {
        variantId: w.syrup,
        lotId: lotA,
        fromLocationId: w.main,
        toLocationId: w.quarantine,
        quantity: '8',
      });
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [
          {
            variantId: w.syrup,
            reason: 'damaged',
            answerWanted: 'credit',
            lots: [{ lotId: lotA, quantity: '6' }],
          },
        ],
      });
      const [line] = sr.lines;

      await shipBack(w, sr.id, {
        places: [
          { lineId: line.id, lotId: lotA, locationId: w.main, quantity: '4' },
          {
            lineId: line.id,
            lotId: lotA,
            locationId: w.quarantine,
            quantity: '2',
          },
        ],
      }).expect(200);

      expect(await onHand(w, w.syrup)).toEqual([
        'Main ELD-A 18.0000',
        'Main ELD-B 18.0000',
        'Quarantine ELD-A 6.0000',
      ]);
    });

    it('lets an expired lot and a place not available go, and refuses usable stock a confirmed sale holds, naming the order', async () => {
      const w = await world('alpha');

      // An expired lot, received by hand, goes back with no purchase.
      await w.org.agent
        .post('/v1/stock/movements')
        .send({
          variantId: w.syrup,
          toLocationId: w.main,
          quantity: '5',
          reason: 'receipt',
          recipientPartnerId: w.supplier,
          lot: { code: 'ELD-OLD', expiry: 'date', expiresAt: '2025-01-31' },
        })
        .expect(201);
      const old = await lotOf(w, 'ELD-OLD');
      const expired = await raised(w, {
        partnerId: w.supplier,
        lines: [
          {
            variantId: w.syrup,
            reason: 'expired_or_quality',
            answerWanted: 'none',
            lots: [{ lotId: old, quantity: '5' }],
          },
        ],
      });
      const [expiredPlace] = await plan(w, expired.id);
      expect(expiredPlace).toMatchObject({ lotCode: 'ELD-OLD', expired: true });

      // A sale confirmed for 95 VITC-100 holds 95 of the 100.
      const sale = body<{ order: { id: string; number: string } }>(
        await w.org.agent
          .post('/v1/orders')
          .send({
            partnerId: w.customer,
            direction: 'sale',
            lines: [
              {
                variantId: w.vitamin,
                quantityOrdered: '95',
                ...cad('10'),
              },
            ],
          })
          .expect(201),
      ).order;
      await w.org.agent
        .patch(`/v1/orders/${sale.id}`)
        .send({ status: 'confirmed' })
        .expect(204);

      // Before anything leaves, the expired lot (a sale holds none of it).
      await shipBack(w, expired.id).expect(200);
      expect(await onHand(w, w.syrup)).toEqual([
        'Main ELD-A 30.0000',
        'Main ELD-B 18.0000',
      ]);

      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '12')],
      });
      const before = await books(w.org.organizationId);
      const held = await shipBack(w, sr.id).expect(409);
      expect(messageOf(held)).toBe(
        `Only 5 of VITC-100 can go: 95 are held for ${sale.number}. Ship that order first, or edit the return to what can go.`,
      );
      expect(await books(w.org.organizationId)).toEqual(before);

      // Set apart at a place not available, the goods hold nothing.
      await transfer(w, {
        variantId: w.vitamin,
        fromLocationId: w.main,
        toLocationId: w.quarantine,
        quantity: '12',
      });
      await shipBack(w, sr.id).expect(200);
      expect(await onHand(w, w.vitamin)).toEqual(['Main - 88.0000']);
    });

    it('refuses stock a released run was issued at its place', async () => {
      const w = await world('alpha');
      const line1 = await createLocation(w.org.agent, {
        type: 'site',
        name: 'Line 1',
      });
      await releasedRun(w, line1, '5');

      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '12')],
      });
      const before = await books(w.org.organizationId);
      const issued = await shipBack(w, sr.id, {
        places: [{ lineId: sr.lines[0].id, locationId: line1, quantity: '12' }],
      }).expect(409);
      expect(messageOf(issued)).toBe(
        `Only 0 of VITC-100 can go from Line 1: 50 are issued to run RUN-0042. Choose another shelf, or close the run first.`,
      );
      expect(await books(w.org.organizationId)).toEqual(before);

      await shipBack(w, sr.id, {
        places: [
          { lineId: sr.lines[0].id, locationId: w.main, quantity: '12' },
        ],
      }).expect(200);
    });

    it('refuses a shelf that holds less than asked, and shelves that do not cover the return, moving nothing', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '12')],
      });
      const [line] = sr.lines;
      const before = await books(w.org.organizationId);

      const short = await shipBack(w, sr.id, {
        places: [{ lineId: line.id, locationId: w.quarantine, quantity: '12' }],
      }).expect(409);
      expect(messageOf(short)).toBe(
        'Quarantine holds 0 of VITC-100, not 12. Choose shelves again; nothing moved.',
      );

      const uncovered = await shipBack(w, sr.id, {
        places: [{ lineId: line.id, locationId: w.main, quantity: '10' }],
      }).expect(400);
      expect(messageOf(uncovered)).toBe(
        `The shelves chosen for VITC-100 add up to 10, and ${sr.number} sends back 12. Choose shelves for exactly that, or edit the return first.`,
      );

      const lotB = await lotOf(w, 'ELD-B');
      await shipBack(w, sr.id, {
        places: [
          { lineId: line.id, lotId: lotB, locationId: w.main, quantity: '12' },
        ],
      }).expect(400);

      expect(await books(w.org.organizationId)).toEqual(before);
      expect((await read(w, sr.id)).status).toBe('open');
    });

    it('refuses a return not open, and one with less on hand than it sends, saying to edit it first', async () => {
      const w = await world('alpha');
      const lotB = await lotOf(w, 'ELD-B');
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '12')],
      });
      await shipBack(w, sr.id).expect(200);
      const again = await shipBack(w, sr.id).expect(409);
      expect(messageOf(again)).toBe(
        `${sr.number} is waiting for the supplier, so it cannot be shipped back.`,
      );

      const lessening = await raised(w, {
        orderId: w.order.id,
        lines: [
          {
            variantId: w.syrup,
            reason: 'damaged',
            answerWanted: 'credit',
            lots: [{ lotId: lotB, quantity: '12' }],
          },
        ],
      });
      await w.org.agent
        .post('/v1/stock/movements')
        .send({
          variantId: w.syrup,
          lotId: lotB,
          fromLocationId: w.main,
          quantity: '10',
          reason: 'shipment',
        })
        .expect(201);
      const before = await books(w.org.organizationId);
      const less = await shipBack(w, lessening.id).expect(409);
      expect(messageOf(less)).toBe(
        `Only 8 of lot ELD-B are on hand, and ${lessening.number} sends back 12. Edit the return to what leaves, then ship it back.`,
      );
      expect(await books(w.org.organizationId)).toEqual(before);

      await w.org.agent
        .post(`/v1/supplier-returns/${lessening.id}/cancel`)
        .expect(204);
      const cancelled = await shipBack(w, lessening.id).expect(409);
      expect(messageOf(cancelled)).toBe(
        `${lessening.number} is cancelled, so it cannot be shipped back.`,
      );
    });

    it('closes at Ship back where every line wants Nothing', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '3', 'none')],
      });
      const closed = body<{ supplierReturn: SupplierReturn }>(
        await shipBack(w, sr.id).expect(200),
      ).supplierReturn;
      expect(closed.status).toBe('closed');
      expect(closed.lines.map((line) => line.answer)).toEqual(['none']);

      // Its answer is said, so the undo waits for it to be removed (R4).
      const refused = await undo(w, sr.id).expect(409);
      expect(messageOf(refused)).toBe(
        'The supplier’s answer is already recorded. Remove the answer first, then undo.',
      );
    });

    it('corrects the shipment details while not cancelled', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '3')],
      });
      await shipBack(w, sr.id, { carrier: 'Purolator' }).expect(200);

      await w.org.agent
        .patch(`/v1/supplier-returns/${sr.id}/shipment`)
        .send({ trackingNumber: 'PUR-338812', collectedBy: 'R. Singh' })
        .expect(204);
      expect(await read(w, sr.id)).toMatchObject({
        carrier: 'Purolator',
        trackingNumber: 'PUR-338812',
        collectedBy: 'R. Singh',
      });

      await w.org.agent
        .patch(`/v1/supplier-returns/${sr.id}/shipment`)
        .send({ carrier: '' })
        .expect(204);
      expect((await read(w, sr.id)).carrier).toBeNull();

      const other = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '1')],
      });
      await w.org.agent
        .post(`/v1/supplier-returns/${other.id}/cancel`)
        .expect(204);
      const refused = await w.org.agent
        .patch(`/v1/supplier-returns/${other.id}/shipment`)
        .send({ carrier: 'Purolator' })
        .expect(409);
      expect(messageOf(refused)).toBe(
        `${other.number} is cancelled, so its shipment details can no longer be changed.`,
      );
    });

    it('takes the supplier’s return number alone once shipped back, waiting or closed, and nothing else; never once cancelled', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '3')],
      });
      await shipBack(w, sr.id).expect(200);

      await w.org.agent
        .patch(`/v1/supplier-returns/${sr.id}`)
        .send({ supplierReturnNumber: 'RMA-PX-90' })
        .expect(204);
      expect((await read(w, sr.id)).supplierReturnNumber).toBe('RMA-PX-90');

      const changing = await w.org.agent
        .patch(`/v1/supplier-returns/${sr.id}`)
        .send({ supplierReturnNumber: 'RMA-PX-91', note: 'Later' })
        .expect(409);
      expect(messageOf(changing)).toBe(
        `${sr.number} is waiting for the supplier, so it can no longer be changed.`,
      );

      const other = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '1')],
      });
      await w.org.agent
        .post(`/v1/supplier-returns/${other.id}/cancel`)
        .expect(204);
      const cancelled = await w.org.agent
        .patch(`/v1/supplier-returns/${other.id}`)
        .send({ supplierReturnNumber: 'RMA-PX-92' })
        .expect(409);
      expect(messageOf(cancelled)).toBe(
        `${other.number} is cancelled, so it can no longer be changed.`,
      );
    });

    it('refuses a Viewer each ship back write and the shelves, and finds no other organization’s return or place', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '3')],
      });
      const viewer = await addViewer(app, w.org, 'viewer@alpha.example.com');

      await viewer.get(`/v1/supplier-returns/${sr.id}/ship-back`).expect(403);
      await shipBack(w, sr.id, {}, viewer).expect(403);
      await undo(w, sr.id, 'No', viewer).expect(403);
      await viewer
        .patch(`/v1/supplier-returns/${sr.id}/shipment`)
        .send({ carrier: 'No' })
        .expect(403);

      const beta = await registerOrganization(app, 'beta');
      await beta.agent
        .get(`/v1/supplier-returns/${sr.id}/ship-back`)
        .expect(404);
      await beta.agent
        .post(`/v1/supplier-returns/${sr.id}/ship-back`)
        .send({})
        .expect(404);
      await beta.agent
        .post(`/v1/supplier-returns/${sr.id}/undo-ship-back`)
        .send({ reason: 'No' })
        .expect(404);

      // A shelf of another organization's is no such place, never one
      // said to hold nothing.
      const theirs = await createLocation(beta.agent, {
        type: 'site',
        name: 'Theirs',
      });
      const elsewhere = await shipBack(w, sr.id, {
        places: [{ lineId: sr.lines[0].id, locationId: theirs, quantity: '3' }],
      }).expect(400);
      expect(messageOf(elsewhere)).toBe('No such location');

      expect((await read(w, sr.id)).status).toBe('open');
    });
  });

  describe('Ship back needs the supplier’s return number, the organization’s choice (10a)', () => {
    const needsNumber = (org: World['org'], on: boolean) =>
      org.agent
        .patch('/v1/organization')
        .send({ shipBackNeedsSupplierReturnNumber: on })
        .expect(204);

    async function needsOf(w: World, id: string) {
      return body<{ shipBack: { shipBackNeedsSupplierReturnNumber: boolean } }>(
        await w.org.agent
          .get(`/v1/supplier-returns/${id}/ship-back`)
          .expect(200),
      ).shipBack.shipBackNeedsSupplierReturnNumber;
    }

    it('is off by default, and while on refuses a return with none, with its code and nothing moved, until the number is added', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '3')],
      });
      expect(await needsOf(w, sr.id)).toBe(false);

      await needsNumber(w.org, true);
      expect(await needsOf(w, sr.id)).toBe(true);
      const before = await books(w.org.organizationId);
      const refused = await shipBack(w, sr.id, {
        carrier: 'Purolator',
      }).expect(409);
      expect(body(refused)).toMatchObject({
        message:
          'Add the supplier’s return number first. This organization ships nothing back without one.',
        code: 'supplier_return_number_needed',
      });
      expect(await books(w.org.organizationId)).toEqual(before);
      expect(await read(w, sr.id)).toMatchObject({
        status: 'open',
        carrier: null,
      });

      await w.org.agent
        .patch(`/v1/supplier-returns/${sr.id}`)
        .send({ supplierReturnNumber: 'PE-RMA-4471' })
        .expect(204);
      const shipped = body<{ supplierReturn: SupplierReturn }>(
        await shipBack(w, sr.id).expect(200),
      ).supplierReturn;
      expect(shipped.status).toBe('sent');
    });

    it('is changed by whoever may change the organization’s settings, each change in the Activity log, and read for its own organization alone', async () => {
      const alpha = await world('alpha');
      const beta = await world('beta');
      await customRole(app, alpha.org.organizationId, 'Shipper', [
        'orders.view',
        'orders.ship',
      ]);
      const shipper = await addMember(
        app,
        alpha.org,
        'shipper@example.com',
        'Shipper',
      );
      await shipper
        .patch('/v1/organization')
        .send({ shipBackNeedsSupplierReturnNumber: true })
        .expect(403);

      await needsNumber(alpha.org, true);
      await needsNumber(alpha.org, false);
      await needsNumber(alpha.org, true);
      const entries = await db
        .select({ payload: auditLog.payload })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.organizationId, alpha.org.organizationId),
            eq(auditLog.action, 'organization.updated'),
          ),
        )
        .orderBy(auditLog.id);
      expect(entries.map((entry) => entry.payload).slice(-3)).toEqual([
        { shipBackNeedsSupplierReturnNumber: { from: false, to: true } },
        { shipBackNeedsSupplierReturnNumber: { from: true, to: false } },
        { shipBackNeedsSupplierReturnNumber: { from: false, to: true } },
      ]);
      const { organization } = body<{
        organization: { shipBackNeedsSupplierReturnNumber: boolean };
      }>(await alpha.org.agent.get('/v1/organization').expect(200));
      expect(organization.shipBackNeedsSupplierReturnNumber).toBe(true);

      // Beta never turned it on: its return with none still ships back.
      const sr = await raised(beta, {
        orderId: beta.order.id,
        lines: [vitaminLine(beta, '3')],
      });
      expect(await needsOf(beta, sr.id)).toBe(false);
      await shipBack(beta, sr.id).expect(200);
    });
  });

  /**
   * A run RUN-0042 at `at`, released from Main, its packs each taking 10
   * of VITC-100: issued at `at`, and moved there unless `at` is Main.
   */
  async function releasedRun(w: World, at: string, packs: string) {
    const pack = await createVariant(w.org.agent, {
      type: 'good',
      name: 'Vitamin pack',
      variant: { sku: 'PACK-10' },
    });
    const bomId = body<{ bom: { id: string } }>(
      await w.org.agent
        .post('/v1/boms')
        .send({
          outputVariantId: pack,
          outputQuantity: '1',
          lines: [{ componentVariantId: w.vitamin, quantity: '10' }],
        })
        .expect(201),
    ).bom.id;
    await w.org.agent.post(`/v1/boms/${bomId}/promote`).expect(204);
    const run = body<{ productionOrder: { id: string } }>(
      await w.org.agent
        .post('/v1/production-orders')
        .send({
          outputVariantId: pack,
          bomId,
          locationId: at,
          quantityPlanned: packs,
          reference: 'RUN-0042',
        })
        .expect(201),
    ).productionOrder;
    await w.org.agent
      .post(`/v1/production-orders/${run.id}/release`)
      .send({ sourceLocationId: w.main })
      .expect(200);
  }

  describe('what an open return could still lose to a sale (S9a)', () => {
    /** Each line's figure, and each place with what could go from it. */
    const saidOf = (line: ReturnLine) =>
      line.pickableAt.map((at) => [at.lotCode, at.locationName, at.quantity]);

    /**
     * A lot of its own for each row, received by hand from the supplier at
     * Main, marked available, and some moved to Quarantine, not available;
     * a return of 4 of it with no purchase, beside another open one of 4
     * where the row has one. The rows are ADR-098's S9a table.
     */
    it('says the smallest of what it holds, what the open returns hold less what is set apart, and what sits available and not expired, lot by lot', async () => {
      const w = await world('alpha');
      // Received, then how many of them are moved to Quarantine: the rest
      // stay available at Main, 22, 20, 18, 4 and 22.
      const rows = [
        { code: 'ELD-S1', others: false, received: '22', apart: '0' },
        { code: 'ELD-S2', others: false, received: '22', apart: '2' },
        { code: 'ELD-S3', others: false, received: '22', apart: '4' },
        { code: 'ELD-S4', others: true, received: '8', apart: '4' },
        {
          code: 'ELD-S5',
          others: false,
          received: '22',
          apart: '0',
          expired: true,
        },
      ];
      const fourOf = (lotId: string) =>
        raised(w, {
          partnerId: w.supplier,
          lines: [
            {
              variantId: w.syrup,
              reason: 'damaged',
              answerWanted: 'replace',
              lots: [{ lotId, quantity: '4' }],
            },
          ],
        });

      const said: unknown[] = [];
      for (const row of rows) {
        await w.org.agent
          .post('/v1/stock/movements')
          .send({
            variantId: w.syrup,
            toLocationId: w.main,
            quantity: row.received,
            reason: 'receipt',
            recipientPartnerId: w.supplier,
            lot: row.expired
              ? { code: row.code, expiry: 'date', expiresAt: '2025-01-31' }
              : { code: row.code },
          })
          .expect(201);
        const lotId = await lotOf(w, row.code);
        if (row.apart !== '0') {
          await transfer(w, {
            variantId: w.syrup,
            lotId,
            fromLocationId: w.main,
            toLocationId: w.quarantine,
            quantity: row.apart,
          });
        }
        const sr = await fourOf(lotId);
        const other = row.others ? await fourOf(lotId) : null;
        said.push([
          row.code,
          saidOf((await read(w, sr.id)).lines[0]),
          ...(other ? [saidOf((await read(w, other.id)).lines[0])] : []),
        ]);
      }

      expect(said).toEqual([
        // Nothing set apart: all 4 it holds.
        ['ELD-S1', [['ELD-S1', 'Main', '4.0000']]],
        // 2 set apart count for it: 2 more could go.
        ['ELD-S2', [['ELD-S2', 'Main', '2.0000']]],
        // All 4 set apart: nothing, and no line.
        ['ELD-S3', []],
        // Two returns of 4, with 4 set apart between them: 4 on each,
        // never 0 on each, as one counting alone would say.
        [
          'ELD-S4',
          [['ELD-S4', 'Main', '4.0000']],
          [['ELD-S4', 'Main', '4.0000']],
        ],
        // Expired, no sale can pick it: nothing, and no line.
        ['ELD-S5', []],
      ]);
    });

    it('never takes goods lent, at the place that stands for their holder, as set apart for a return (2nd 11; ADR-099, review 47)', async () => {
      const w = await world('alpha');
      await w.org.agent
        .post('/v1/stock/movements')
        .send({
          variantId: w.syrup,
          toLocationId: w.main,
          quantity: '22',
          reason: 'receipt',
          recipientPartnerId: w.supplier,
          lot: { code: 'ELD-L1' },
        })
        .expect(201);
      const lotId = await lotOf(w, 'ELD-L1');
      // 4 of it lent out: with the customer, not available, and not set
      // apart, so no part of what this return has lost to a sale.
      await lendToHolder(app, w.org, {
        variantId: w.syrup,
        fromLocationId: w.main,
        quantity: '4',
        partnerId: w.customer,
        lotId,
      });
      const sr = await raised(w, {
        partnerId: w.supplier,
        lines: [
          {
            variantId: w.syrup,
            reason: 'damaged',
            answerWanted: 'replace',
            lots: [{ lotId, quantity: '4' }],
          },
        ],
      });

      expect(saidOf((await read(w, sr.id)).lines[0])).toEqual([
        ['ELD-L1', 'Main', '4.0000'],
      ]);
    });

    it('takes all of an item without lots at places not available as set apart for its open returns', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '12')],
      });

      await transfer(w, {
        variantId: w.vitamin,
        fromLocationId: w.main,
        toLocationId: w.quarantine,
        quantity: '5',
      });
      expect(saidOf((await read(w, sr.id)).lines[0])).toEqual([
        [null, 'Main', '7.0000'],
      ]);

      // Whose they are, no place can say: 12 or more apart covers the 12.
      await transfer(w, {
        variantId: w.vitamin,
        fromLocationId: w.main,
        toLocationId: w.quarantine,
        quantity: '7',
      });
      expect(saidOf((await read(w, sr.id)).lines[0])).toEqual([]);
    });
    it('counts none of what a released run was issued at a place as could still be picked, by the usable rule', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '12')],
      });
      expect(saidOf((await read(w, sr.id)).lines[0])).toEqual([
        [null, 'Main', '12.0000'],
      ]);

      // A run at Main issued 90 of the 100 there: 10 are still usable,
      // so no more than 10 could go to a sale.
      await releasedRun(w, w.main, '9');
      expect(saidOf((await read(w, sr.id)).lines[0])).toEqual([
        [null, 'Main', '10.0000'],
      ]);
    });
  });

  describe('undoing a ship back', () => {
    it('puts each lot back on the shelf it left, Returned falling, the return open again with its ship back kept', async () => {
      const w = await world('alpha');
      const lotA = await lotOf(w, 'ELD-A');
      await transfer(w, {
        variantId: w.syrup,
        lotId: lotA,
        fromLocationId: w.main,
        toLocationId: w.quarantine,
        quantity: '8',
      });
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [
          vitaminLine(w, '12'),
          {
            variantId: w.syrup,
            reason: 'damaged',
            answerWanted: 'credit',
            lots: [{ lotId: lotA, quantity: '10' }],
          },
        ],
      });
      await shipBack(w, sr.id).expect(200);

      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/undo-ship-back`)
        .send({ reason: '' })
        .expect(400);

      const reopened = body<{ supplierReturn: SupplierReturn }>(
        await undo(w, sr.id).expect(200),
      ).supplierReturn;
      expect(reopened).toMatchObject({
        status: 'open',
        undoReason: 'Recorded a day early',
      });
      expect(reopened.shippedAt).not.toBeNull();
      expect(reopened.undoneAt).not.toBeNull();
      expect(reopened.undoneByName).not.toBeNull();

      expect(await onHand(w, w.vitamin)).toEqual(['Main - 100.0000']);
      expect(await onHand(w, w.syrup)).toEqual([
        'Main ELD-A 22.0000',
        'Main ELD-B 18.0000',
        'Quarantine ELD-A 8.0000',
      ]);
      expect(await lineCounts(w, w.vitamin)).toEqual({
        received: '100.0000',
        returned: '0.0000',
      });

      const undone = (await movementsOf(w, sr.id)).filter(
        (m) => m.reason === 'adjustment',
      );
      expect(
        undone.map((m) => [
          m.sku,
          m.reasonDetail,
          m.fromLocationId,
          m.quantity,
        ]),
      ).toEqual(
        expect.arrayContaining([
          ['VITC-100', 'ship_back_undone', null, '12.0000'],
          ['ELD-250', 'ship_back_undone', null, '8.0000'],
          ['ELD-250', 'ship_back_undone', null, '2.0000'],
        ]),
      );

      // The lot's cost history names each as Movements does, its undo by
      // its detail, so its panel says "Corrected: ship back undone"
      // (ADR-098, R8; the inventory's item 4).
      const history = body<{
        lotCost: { entries: { reason: string; reasonDetail: string | null }[] };
      }>(
        await w.org.agent.get(`/v1/costs/lots/${lotA}`).expect(200),
      ).lotCost.entries.map((entry) => [entry.reason, entry.reasonDetail]);
      expect(history).toEqual(
        expect.arrayContaining([
          ['supplier_return', null],
          ['adjustment', 'ship_back_undone'],
        ]),
      );

      // Open again, it may be shipped back once more, and undone again,
      // each undo taking back the ship back before it.
      await shipBack(w, sr.id).expect(200);
      expect(await read(w, sr.id)).toMatchObject({
        status: 'sent',
        undoneAt: null,
        undoReason: null,
      });
      await undo(w, sr.id, 'Carrier did not come').expect(200);
      expect(await onHand(w, w.vitamin)).toEqual(['Main - 100.0000']);

      const nothing = await undo(w, sr.id).expect(409);
      expect(messageOf(nothing)).toBe(
        `${sr.number} is still to ship back, so there is no ship back to undo.`,
      );
    });
  });

  /**
   * The cost, to the cent (ADR-098's Decision on the cost; R4): a ship
   * back leaves at its pool's cost, as every outbound, and its undo brings
   * back the value that left, never the day's average.
   */
  describe('the cost, to the cent', () => {
    /** An item without lots, and a return of 4 of it with no purchase. */
    async function item(w: World) {
      const variant = await createVariant(w.org.agent, {
        type: 'good',
        name: 'Zinc',
        variant: { sku: 'ZINC-50' },
      });
      const s = { agent: w.org.agent, supplier: w.supplier, shelf: w.main };
      return { variant, s };
    }

    async function fourBack(w: World, variant: string) {
      return raised(w, {
        partnerId: w.supplier,
        lines: [
          {
            variantId: variant,
            quantity: '4',
            reason: 'damaged',
            answerWanted: 'credit',
          },
        ],
      });
    }

    async function pool(variant: string) {
      const row = await poolOf(db, variant);
      return [row.quantity, row.value];
    }

    it('leaves at its pool’s average and the undo brings back what left: 110.00, 88.00, 110.00', async () => {
      const w = await world('alpha');
      const { variant, s } = await item(w);
      await buy(s, variant, '10', cad('5.00'));
      await buy(s, variant, '10', cad('6.00'));
      expect(await pool(variant)).toEqual(['20.0000', '110.000000']);

      const sr = await fourBack(w, variant);
      await shipBack(w, sr.id).expect(200);
      expect(await pool(variant)).toEqual(['16.0000', '88.000000']);
      const [out] = await movementsOf(w, sr.id);
      expect((await valuationOf(db, out.id)).value).toBe('-22.000000');

      await undo(w, sr.id).expect(200);
      expect(await pool(variant)).toEqual(['20.0000', '110.000000']);
    });

    it('brings back what left when more came in between, not the day’s average: 180.00, not 182.31', async () => {
      const w = await world('alpha');
      const { variant, s } = await item(w);
      await buy(s, variant, '10', cad('5.00'));
      await buy(s, variant, '10', cad('6.00'));
      const sr = await fourBack(w, variant);
      await shipBack(w, sr.id).expect(200);

      await buy(s, variant, '10', cad('7.00'));
      expect(await pool(variant)).toEqual(['26.0000', '158.000000']);

      await undo(w, sr.id).expect(200);
      expect(await pool(variant)).toEqual(['30.0000', '180.000000']);
    });

    /** 10 received at no price, the receipt's value row for its cost. */
    async function unpriced(w: World, variant: string) {
      const s = { agent: w.org.agent, supplier: w.supplier, shelf: w.main };
      return (await valuationOf(db, await buy(s, variant, '10'))).id;
    }

    const setCost = (w: World, valuationId: string, unitPrice: string) =>
      w.org.agent
        .put(`/v1/costs/valuations/${valuationId}`)
        .send(cad(unitPrice))
        .expect(200);

    it('a late cost, then the ship back, then its undo: the 4 leave at 20.00 and come back at it', async () => {
      const w = await world('alpha');
      const { variant } = await item(w);
      const receipt = await unpriced(w, variant);
      await setCost(w, receipt, '5.00');

      const sr = await fourBack(w, variant);
      await shipBack(w, sr.id).expect(200);
      expect(await pool(variant)).toEqual(['6.0000', '30.000000']);

      await undo(w, sr.id).expect(200);
      expect(await pool(variant)).toEqual(['10.0000', '50.000000']);
    });

    it('the ship back, then its undo, then a late cost: the cost follows the units the undo brought back', async () => {
      const w = await world('alpha');
      const { variant } = await item(w);
      const receipt = await unpriced(w, variant);

      const sr = await fourBack(w, variant);
      await shipBack(w, sr.id).expect(200);
      await undo(w, sr.id).expect(200);
      expect(await pool(variant)).toEqual(['10.0000', '0.000000']);

      const { cost } = body<{ cost: { held: string; issued: string } }>(
        await setCost(w, receipt, '5.00'),
      );
      expect(cost).toMatchObject({ held: '50.000000', issued: '0.000000' });
      expect(await pool(variant)).toEqual(['10.0000', '50.000000']);
    });

    it('the ship back, then a late cost: the 4 away carry 20.00 and the pool keeps 30.00', async () => {
      const w = await world('alpha');
      const { variant } = await item(w);
      const receipt = await unpriced(w, variant);

      const sr = await fourBack(w, variant);
      await shipBack(w, sr.id).expect(200);

      const { cost } = body<{ cost: { held: string; issued: string } }>(
        await setCost(w, receipt, '5.00'),
      );
      expect(cost).toMatchObject({ held: '30.000000', issued: '20.000000' });
      expect(await pool(variant)).toEqual(['6.0000', '30.000000']);
    });

    /** What late values put to `issued` for one item, and what came back. */
    async function issuedOf(variant: string) {
      const rows = await db
        .select({ value: stockValuations.value })
        .from(stockValuations)
        .where(
          and(
            eq(stockValuations.kind, 'issued'),
            eq(stockValuations.variantId, variant),
          ),
        )
        .orderBy(asc(stockValuations.id));
      return rows.map((row) => row.value);
    }

    it('the ship back, a late cost while the 4 are away, then its undo: they come back with their 20.00, 50.00 for 10 as in the other two orders, and a second late cost of 6.00 after the undo makes each 60.00 (#693)', async () => {
      const w = await world('alpha');
      const zinc = (sku: string) =>
        createVariant(w.org.agent, {
          type: 'good',
          name: `Zinc ${sku}`,
          variant: { sku },
        });
      const items = [
        await zinc('ZINC-1'),
        await zinc('ZINC-2'),
        await zinc('ZINC-3'),
      ];
      const receipts = [
        await unpriced(w, items[0]),
        await unpriced(w, items[1]),
        await unpriced(w, items[2]),
      ];
      const [first, away, after] = items;

      // The cost first: the 4 leave with their 20.00 and come back with it.
      await setCost(w, receipts[0], '5.00');
      const one = await fourBack(w, first);
      await shipBack(w, one.id).expect(200);
      await undo(w, one.id).expect(200);

      // The cost while the 4 are away: 20.00 is issued for them, and the
      // undo brings it back with them.
      const two = await fourBack(w, away);
      await shipBack(w, two.id).expect(200);
      const { cost } = body<{
        cost: { held: string; issued: string; followed: [] };
      }>(await setCost(w, receipts[1], '5.00'));
      expect(cost).toMatchObject({ held: '30.000000', issued: '20.000000' });
      await expectCostToFollow(db, {
        variantId: away,
        change: '50.000000',
        most: each('5.00'),
        answer: cost,
      });
      await undo(w, two.id).expect(200);
      const [, back] = await movementsOf(w, two.id);
      expect((await valuationOf(db, back.id)).value).toBe('20.000000');

      // The cost once they are back: it follows the units the undo brought.
      const three = await fourBack(w, after);
      await shipBack(w, three.id).expect(200);
      await undo(w, three.id).expect(200);
      await setCost(w, receipts[2], '5.00');

      for (const variant of items) {
        expect(await pool(variant)).toEqual(['10.0000', '50.000000']);
      }
      expect(await issuedOf(away)).toEqual(['20.000000', '-20.000000']);

      for (const [n, variant] of items.entries()) {
        const { cost: again } = body<{
          cost: { held: string; issued: string; followed: [] };
        }>(await setCost(w, receipts[n], '6.00'));
        expect(again).toMatchObject({ held: '10.000000', issued: '0.000000' });
        await expectCostToFollow(db, {
          variantId: variant,
          change: '10.000000',
          most: each('6.00'),
          answer: again,
        });
        expect(await pool(variant)).toEqual(['10.0000', '60.000000']);
        await expectEachLotAt(db, variant, '6.00');
      }
    });
  });
});
