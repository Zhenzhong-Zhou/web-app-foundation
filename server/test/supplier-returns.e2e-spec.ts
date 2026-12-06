import type { INestApplication } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  codeFacts,
  documentNumbering,
  lots,
  stockLevels,
  stockMovements,
  stockValuations,
  supplierReturns,
  valuationPools,
} from '../src/database/schema';
import {
  addMember,
  addViewer,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  customRole,
  registerOrganization,
} from './utils/fixtures';
import { resetDatabase } from './utils/reset-db';
import {
  confirmedPurchase,
  vitaminAndSyrup,
} from './utils/supplier-return-world';

interface ReturnLot {
  lotId: string;
  code: string;
  quantity: string;
}

interface ReturnLine {
  id: string;
  orderLineId: string | null;
  variantId: string;
  sku: string;
  quantity: string;
  reason: string;
  answerWanted: string;
  answer: string | null;
  unitPrice?: string | null;
  currency?: string | null;
  lots: ReturnLot[];
  pickableAt: { locationName: string | null }[];
}

interface SupplierReturn {
  id: string;
  number: string;
  status: string;
  partnerId: string;
  orderId: string | null;
  orderNumber: string | null;
  supplierReturnNumber: string | null;
  note: string | null;
  lines: ReturnLine[];
}

interface Returnable {
  orderNumber: string;
  lines: {
    orderLineId: string;
    sku: string;
    received: string;
    onReturns: string;
    canStillGo: string;
    unitPrice?: string | null;
    lots: {
      code: string;
      came: string;
      onReturns: string;
      canStillGo: string;
      onHand: string;
      places: {
        locationId: string;
        locationName: string | null;
        quantity: string;
      }[];
    }[];
  }[];
}

/**
 * Supplier returns raised (ADR-098, R1, R2): from a confirmed or a closed
 * purchase, held to what it received less what other returns hold, by lot
 * for a tracked item; or with no purchase, held to what is on hand.
 * Raising moves nothing; a refused one leaves nothing, its number included.
 */
describe('Supplier returns (e2e)', () => {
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
   * A supplier and a shelf; an item without lots, VITC-100, and a tracked
   * one, ELD-250; and a purchase of 100 VITC-100 at 4.20 and 48 ELD-250 at
   * 2.00, confirmed, with 100 VITC-100 received, and ELD-250 in two lots,
   * 30 of ELD-A and 18 of ELD-B.
   */
  async function world(slug: string) {
    const org = await registerOrganization(app, slug);
    const supplier = await createPartner(org.agent, {
      name: 'Pacific Extracts',
    });
    const shelf = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const { vitamin, syrup } = await vitaminAndSyrup(org.agent);

    const order = await confirmedPurchase(org.agent, supplier, [
      { variantId: vitamin, quantity: '100', unitPrice: '4.20' },
      { variantId: syrup, quantity: '48', unitPrice: '2.00' },
    ]);
    const { lineOf } = order;
    await order.receive(vitamin, shelf, '100').expect(201);
    await order.receive(syrup, shelf, '30', 'ELD-A').expect(201);
    await order.receive(syrup, shelf, '18', 'ELD-B').expect(201);

    return { org, supplier, shelf, vitamin, syrup, order, lineOf };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /** A lot's id by its code, within the organization. */
  async function lotOf(w: World, code: string): Promise<string> {
    const [lot] = await db
      .select({ id: lots.id })
      .from(lots)
      .where(
        and(eq(lots.organizationId, w.org.organizationId), eq(lots.code, code)),
      );
    return lot.id;
  }

  async function returnable(w: World, agent = w.org.agent) {
    return body<{ purchase: Returnable }>(
      await agent
        .get(`/v1/supplier-returns/returnable/${w.order.id}`)
        .expect(200),
    ).purchase;
  }

  function raise(
    w: World,
    payload: Record<string, unknown>,
    agent = w.org.agent,
  ) {
    return agent.post('/v1/supplier-returns').send(payload);
  }

  async function raised(w: World, payload: Record<string, unknown>) {
    return body<{ supplierReturn: SupplierReturn }>(
      await raise(w, payload).expect(201),
    ).supplierReturn;
  }

  const vitaminLine = (w: World, quantity: string) => ({
    variantId: w.vitamin,
    quantity,
    reason: 'damaged',
    answerWanted: 'credit',
  });

  const syrupLine = (lots: { lotId: string; quantity: string }[]) => ({
    reason: 'expired_or_quality',
    answerWanted: 'replace',
    lots,
  });

  async function read(w: World, id: string) {
    return body<{ supplierReturn: SupplierReturn }>(
      await w.org.agent.get(`/v1/supplier-returns/${id}`).expect(200),
    ).supplierReturn;
  }

  describe('raised from a purchase', () => {
    it('raises one on a confirmed purchase, numbered, priced as bought, and moves nothing', async () => {
      const w = await world('alpha');
      const lotA = await lotOf(w, 'ELD-A');

      const before = await books(w.org.organizationId);

      const sr = await raised(w, {
        orderId: w.order.id,
        supplierReturnNumber: 'PX-RMA-8821',
        note: 'Seals broken on arrival',
        lines: [
          vitaminLine(w, '12'),
          {
            variantId: w.syrup,
            ...syrupLine([{ lotId: lotA, quantity: '4' }]),
          },
        ],
      });

      expect(sr).toMatchObject({
        number: 'SR-000001',
        status: 'open',
        partnerId: w.supplier,
        orderId: w.order.id,
        orderNumber: w.order.number,
        supplierReturnNumber: 'PX-RMA-8821',
        note: 'Seals broken on arrival',
      });
      expect(
        sr.lines.map(
          ({
            sku,
            quantity,
            reason,
            answerWanted,
            answer,
            unitPrice,
            currency,
            lots,
          }) => ({
            sku,
            quantity,
            reason,
            answerWanted,
            answer,
            unitPrice,
            currency,
            lots: lots.map((lot) => [lot.code, lot.quantity]),
          }),
        ),
      ).toEqual([
        {
          sku: 'VITC-100',
          quantity: '12.0000',
          reason: 'damaged',
          answerWanted: 'credit',
          answer: null,
          unitPrice: '4.2000',
          currency: 'CAD',
          lots: [],
        },
        {
          sku: 'ELD-250',
          quantity: '4.0000',
          reason: 'expired_or_quality',
          answerWanted: 'replace',
          answer: null,
          unitPrice: '2.0000',
          currency: 'CAD',
          lots: [['ELD-A', '4.0000']],
        },
      ]);
      expect(sr.lines[0].orderLineId).toBe(w.lineOf(w.vitamin));
      // The answer is the read's own detail: a place's name for a reader
      // with locations.view, as reading it again gives.
      expect(sr.lines[0].pickableAt.map((at) => at.locationName)).toEqual([
        'Main',
      ]);

      // Stock, its value and every count are as they were (R1).
      expect(await books(w.org.organizationId)).toEqual(before);
    });

    it('raises one on a closed purchase', async () => {
      const w = await world('alpha');
      await w.org.agent
        .patch(`/v1/orders/${w.order.id}`)
        .send({ status: 'fulfilled' })
        .expect(204);

      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '1')],
      });
      expect(sr.status).toBe('open');
    });

    it('says what may still go back, by lot and place, and counts a return already raised, of each lot too', async () => {
      const w = await world('alpha');
      const lotA = await lotOf(w, 'ELD-A');

      await raised(w, {
        orderId: w.order.id,
        lines: [
          vitaminLine(w, '60'),
          {
            variantId: w.syrup,
            ...syrupLine([{ lotId: lotA, quantity: '10' }]),
          },
        ],
      });

      const purchase = await returnable(w);
      expect(
        purchase.lines.map(
          ({ sku, received, onReturns, canStillGo, unitPrice }) => ({
            sku,
            received,
            onReturns,
            canStillGo,
            unitPrice,
          }),
        ),
      ).toEqual([
        {
          sku: 'VITC-100',
          received: '100.0000',
          onReturns: '60.0000',
          canStillGo: '40.0000',
          unitPrice: '4.2000',
        },
        {
          sku: 'ELD-250',
          received: '48.0000',
          onReturns: '10.0000',
          canStillGo: '38.0000',
          unitPrice: '2.0000',
        },
      ]);
      expect(
        purchase.lines[1].lots.map(
          ({ code, came, onReturns, canStillGo, onHand, places }) => ({
            code,
            came,
            onReturns,
            canStillGo,
            onHand,
            places: places.map((place) => [place.locationName, place.quantity]),
          }),
        ),
      ).toEqual([
        {
          code: 'ELD-A',
          came: '30.0000',
          onReturns: '10.0000',
          canStillGo: '20.0000',
          onHand: '30.0000',
          places: [['Main', '30.0000']],
        },
        {
          code: 'ELD-B',
          came: '18.0000',
          onReturns: '0.0000',
          canStillGo: '18.0000',
          onHand: '18.0000',
          places: [['Main', '18.0000']],
        },
      ]);

      // A second return on the same lot: what the read said can still go
      // of it is what raising takes, and one more is refused.
      const lotRefused = await raise(w, {
        orderId: w.order.id,
        lines: [
          {
            variantId: w.syrup,
            ...syrupLine([{ lotId: lotA, quantity: '21' }]),
          },
        ],
      }).expect(409);
      expect(messageOf(lotRefused)).toBe(
        `Only 20 more of lot ELD-A can go back on ${w.order.number}. 30 came on it and 10 are already on returns.`,
      );

      // A second return counts the first (R2).
      const refused = await raise(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '41')],
      }).expect(409);
      expect(messageOf(refused)).toBe(
        `Only 40 more of VITC-100 can go back on ${w.order.number}. 100 were received and 60 are already on returns.`,
      );
      await raised(w, { orderId: w.order.id, lines: [vitaminLine(w, '40')] });
    });

    it('gives a cancelled return’s quantities back, and refuses changing it after', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '100')],
      });
      expect((await returnable(w)).lines[0].canStillGo).toBe('0.0000');
      await raise(w, { orderId: w.order.id, lines: [vitaminLine(w, '1')] })
        .expect(409)
        .expect((res) =>
          expect(messageOf(res)).toBe(
            `No more of VITC-100 can go back on ${w.order.number}. 100 were received and 100 are already on returns.`,
          ),
        );

      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/cancel`)
        .expect(204);
      expect((await read(w, sr.id)).status).toBe('cancelled');
      expect((await returnable(w)).lines[0].canStillGo).toBe('100.0000');

      const again = await w.org.agent
        .patch(`/v1/supplier-returns/${sr.id}`)
        .send({ note: 'Too late' })
        .expect(409);
      expect(messageOf(again)).toBe(
        `${sr.number} is cancelled, so it can no longer be changed.`,
      );
      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/cancel`)
        .expect(409);
    });

    it('changes an open return, its lines held to the limits without its own', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '100')],
      });

      // Its own 100 is left out of what is already on returns.
      await w.org.agent
        .patch(`/v1/supplier-returns/${sr.id}`)
        .send({
          supplierReturnNumber: 'PX-1',
          lines: [{ ...vitaminLine(w, '6'), answerWanted: 'none' }],
        })
        .expect(204);
      const changed = await read(w, sr.id);
      expect(changed.supplierReturnNumber).toBe('PX-1');
      expect(
        changed.lines.map((line) => [line.quantity, line.answerWanted]),
      ).toEqual([['6.0000', 'none']]);

      await w.org.agent
        .patch(`/v1/supplier-returns/${sr.id}`)
        .send({ lines: [vitaminLine(w, '101')] })
        .expect(409);
      await w.org.agent
        .patch(`/v1/supplier-returns/${sr.id}`)
        .send({ supplierReturnNumber: '' })
        .expect(204);
      expect((await read(w, sr.id)).supplierReturnNumber).toBeNull();
    });
  });

  describe('refused from a purchase, nothing saved', () => {
    it('lists, for New supplier return, only purchases confirmed or closed with something received', async () => {
      const w = await world('alpha');
      const draft = body<{ order: { id: string } }>(
        await w.org.agent
          .post('/v1/orders')
          .send({
            partnerId: w.supplier,
            direction: 'purchase',
            lines: [{ variantId: w.vitamin, quantityOrdered: '5' }],
          })
          .expect(201),
      ).order;
      const unreceived = body<{ order: { id: string } }>(
        await w.org.agent
          .post('/v1/orders')
          .send({
            partnerId: w.supplier,
            direction: 'purchase',
            lines: [{ variantId: w.vitamin, quantityOrdered: '5' }],
          })
          .expect(201),
      ).order;
      await w.org.agent
        .patch(`/v1/orders/${unreceived.id}`)
        .send({ status: 'confirmed' })
        .expect(204);

      const listed = body<{ entries: { id: string }[] }>(
        await w.org.agent
          .get('/v1/orders?status=all&returnable=true')
          .expect(200),
      ).entries.map((order) => order.id);
      expect(listed).toEqual([w.order.id]);
      expect(listed).not.toContain(draft.id);
      expect(listed).not.toContain(unreceived.id);
    });

    it('refuses a sale, a draft and a cancelled order, saying which', async () => {
      const w = await world('alpha');
      const customer = await createPartner(w.org.agent, {
        name: 'Harbour Foods',
      });

      const order = (direction: 'sale' | 'purchase', partnerId: string) =>
        w.org.agent
          .post('/v1/orders')
          .send({
            partnerId,
            direction,
            lines: [{ variantId: w.vitamin, quantityOrdered: '1' }],
          })
          .expect(201)
          .then(
            (res) => body<{ order: { id: string; number: string } }>(res).order,
          );

      const sale = await order('sale', customer);
      const sold = await raise(w, {
        orderId: sale.id,
        lines: [vitaminLine(w, '1')],
      }).expect(400);
      expect(messageOf(sold)).toBe(
        `${sale.number} is a sale. Goods go back to a supplier only from a purchase.`,
      );

      const draft = await order('purchase', w.supplier);
      const drafted = await raise(w, {
        orderId: draft.id,
        lines: [vitaminLine(w, '1')],
      }).expect(409);
      expect(messageOf(drafted)).toBe(
        `${draft.number} is a draft, so nothing on it was received to send back.`,
      );
      await w.org.agent
        .get(`/v1/supplier-returns/returnable/${draft.id}`)
        .expect(409);

      await w.org.agent
        .patch(`/v1/orders/${draft.id}`)
        .send({ status: 'cancelled' })
        .expect(204);
      const cancelled = await raise(w, {
        orderId: draft.id,
        lines: [vitaminLine(w, '1')],
      }).expect(409);
      expect(messageOf(cancelled)).toBe(
        `${draft.number} is cancelled, so nothing on it was received to send back.`,
      );

      expect(await countReturns(w.org.organizationId)).toBe(0);
    });

    it('refuses more than can still go, a lot it did not receive, an item twice, a lot twice, and more of a lot than came', async () => {
      const w = await world('alpha');
      const lotA = await lotOf(w, 'ELD-A');

      // ELD-C came on no purchase: counted in by hand.
      await w.org.agent
        .post('/v1/stock/movements')
        .send({
          variantId: w.syrup,
          toLocationId: w.shelf,
          quantity: '5',
          reason: 'adjustment',
          reasonDetail: 'found',
          note: 'Found on the dock',
          lot: { code: 'ELD-C' },
        })
        .expect(201);
      const lotC = await lotOf(w, 'ELD-C');

      const more = await raise(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '101')],
      }).expect(409);
      expect(messageOf(more)).toBe(
        `Only 100 more of VITC-100 can go back on ${w.order.number}. 100 were received and 0 are already on returns.`,
      );

      const elsewhere = await raise(w, {
        orderId: w.order.id,
        lines: [
          {
            variantId: w.syrup,
            ...syrupLine([{ lotId: lotC, quantity: '1' }]),
          },
        ],
      }).expect(409);
      expect(messageOf(elsewhere)).toBe(
        `Lot ELD-C did not come on ${w.order.number}. Choose a lot this purchase received, or raise a return with no purchase order.`,
      );

      const twice = await raise(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '1'), vitaminLine(w, '2')],
      }).expect(400);
      expect(messageOf(twice)).toBe(
        'VITC-100 is on this return twice. Put it on one line.',
      );

      // The same lot named twice on one line is one lot, said once.
      const lotTwice = await raise(w, {
        orderId: w.order.id,
        lines: [
          {
            variantId: w.syrup,
            ...syrupLine([
              { lotId: lotA, quantity: '1' },
              { lotId: lotA, quantity: '2' },
            ]),
          },
        ],
      }).expect(400);
      expect(messageOf(lotTwice)).toBe(
        'Lot ELD-A is on this return twice. Put it on one line.',
      );

      const lotMore = await raise(w, {
        orderId: w.order.id,
        lines: [
          {
            variantId: w.syrup,
            ...syrupLine([{ lotId: lotA, quantity: '31' }]),
          },
        ],
      }).expect(409);
      expect(messageOf(lotMore)).toBe(
        `Only 30 more of lot ELD-A can go back on ${w.order.number}. 30 came on it and 0 are already on returns.`,
      );

      // A tracked item names its lots; an item without lots its quantity.
      await raise(w, {
        orderId: w.order.id,
        lines: [
          {
            variantId: w.syrup,
            quantity: '1',
            reason: 'damaged',
            answerWanted: 'credit',
          },
        ],
      })
        .expect(400)
        .expect((res) =>
          expect(messageOf(res)).toBe(
            'ELD-250 is tracked by lot. Say how much of each lot goes back.',
          ),
        );

      // A price is the purchase line's, and Other needs a note.
      await raise(w, {
        orderId: w.order.id,
        lines: [{ ...vitaminLine(w, '1'), unitPrice: '1.00', currency: 'CAD' }],
      }).expect(400);
      await raise(w, {
        orderId: w.order.id,
        lines: [{ ...vitaminLine(w, '1'), reason: 'other' }],
      })
        .expect(400)
        .expect((res) =>
          expect(messageOf(res)).toBe(
            'A line whose reason is Other needs a note saying why it goes back.',
          ),
        );

      expect(await countReturns(w.org.organizationId)).toBe(0);
    });

    it('opens the series for an organization registered while the deploy went on', async () => {
      const w = await world('alpha');
      // As the release still serving registers one: no supplier return row.
      await db
        .delete(documentNumbering)
        .where(
          and(
            eq(documentNumbering.organizationId, w.org.organizationId),
            eq(documentNumbering.documentType, 'supplier_return'),
          ),
        );

      expect(
        (await raised(w, { orderId: w.order.id, lines: [vitaminLine(w, '1')] }))
          .number,
      ).toBe('SR-000001');
    });

    it('takes the number in the save and gives it back when refused', async () => {
      const w = await world('alpha');
      expect(
        (await raised(w, { orderId: w.order.id, lines: [vitaminLine(w, '1')] }))
          .number,
      ).toBe('SR-000001');
      await raise(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '1000')],
      }).expect(409);
      expect(
        (await raised(w, { orderId: w.order.id, lines: [vitaminLine(w, '1')] }))
          .number,
      ).toBe('SR-000002');
    });
  });

  describe('raised with no purchase', () => {
    it('names the supplier, takes a typed price, and is held to what is on hand', async () => {
      const w = await world('alpha');
      const lotB = await lotOf(w, 'ELD-B');
      const packaging = await createPartner(w.org.agent, {
        name: 'Lakeshore Packaging',
      });

      const sr = await raised(w, {
        partnerId: packaging,
        lines: [
          {
            ...vitaminLine(w, '20'),
            reason: 'too_many',
            unitPrice: '5.00',
            currency: 'CAD',
          },
          {
            variantId: w.syrup,
            ...syrupLine([{ lotId: lotB, quantity: '18' }]),
          },
        ],
      });
      expect(sr).toMatchObject({
        status: 'open',
        partnerId: packaging,
        orderId: null,
        orderNumber: null,
      });
      expect(
        sr.lines.map((line) => [
          line.sku,
          line.quantity,
          line.unitPrice,
          line.currency,
          line.orderLineId,
        ]),
      ).toEqual([
        ['VITC-100', '20.0000', '5.0000', 'CAD', null],
        ['ELD-250', '18.0000', null, null, null],
      ]);

      const short = await raise(w, {
        partnerId: packaging,
        lines: [vitaminLine(w, '101')],
      }).expect(409);
      expect(messageOf(short)).toBe(
        'Only 100 of VITC-100 are on hand, so no more can go back.',
      );
      const lotShort = await raise(w, {
        partnerId: packaging,
        lines: [
          {
            variantId: w.syrup,
            ...syrupLine([{ lotId: lotB, quantity: '19' }]),
          },
        ],
      }).expect(409);
      expect(messageOf(lotShort)).toBe(
        'Only 18 of lot ELD-B are on hand, so no more can go back.',
      );

      // A price needs its currency; the purchase and the supplier are one or the other.
      await raise(w, {
        partnerId: packaging,
        lines: [{ ...vitaminLine(w, '1'), unitPrice: '5.00' }],
      }).expect(400);
      await raise(w, {
        orderId: w.order.id,
        partnerId: packaging,
        lines: [vitaminLine(w, '1')],
      }).expect(400);
      await raise(w, { lines: [vitaminLine(w, '1')] }).expect(400);

      expect(await countReturns(w.org.organizationId)).toBe(1);
    });

    it('refuses another organization’s supplier, item or lot as a 400', async () => {
      const w = await world('alpha');
      const other = await world('beta');
      const otherLot = await lotOf(other, 'ELD-A');

      await raise(w, {
        partnerId: other.supplier,
        lines: [vitaminLine(w, '1')],
      })
        .expect(400)
        .expect((res) => expect(messageOf(res)).toBe('No such supplier'));
      await raise(w, {
        partnerId: w.supplier,
        lines: [{ ...vitaminLine(w, '1'), variantId: other.vitamin }],
      }).expect(400);
      await raise(w, {
        partnerId: w.supplier,
        lines: [
          {
            variantId: w.syrup,
            ...syrupLine([{ lotId: otherLot, quantity: '1' }]),
          },
        ],
      }).expect(400);
      // Another organization's purchase is not found.
      await raise(w, {
        orderId: other.order.id,
        lines: [vitaminLine(w, '1')],
      }).expect(404);
    });
  });

  describe('who may', () => {
    it('finds no other organization’s return', async () => {
      const w = await world('alpha');
      const other = await world('beta');
      const sr = await raised(other, {
        orderId: other.order.id,
        lines: [vitaminLine(other, '1')],
      });

      await w.org.agent.get(`/v1/supplier-returns/${sr.id}`).expect(404);
      await w.org.agent
        .patch(`/v1/supplier-returns/${sr.id}`)
        .send({ note: 'Mine now' })
        .expect(404);
      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/cancel`)
        .expect(404);
      await w.org.agent
        .get(`/v1/supplier-returns/returnable/${other.order.id}`)
        .expect(404);
    });

    it('sends no price without orders.view_prices, and no place’s name without locations.view', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        partnerId: w.supplier,
        lines: [{ ...vitaminLine(w, '1'), unitPrice: '5.00', currency: 'CAD' }],
      });
      await customRole(app, w.org.organizationId, 'Order reader', [
        'orders.view',
      ]);
      const reader = await addMember(
        app,
        w.org,
        'reader@alpha.example.com',
        'Order reader',
      );

      const seen = body<{ supplierReturn: SupplierReturn }>(
        await reader.get(`/v1/supplier-returns/${sr.id}`).expect(200),
      ).supplierReturn;
      expect(seen.lines[0]).not.toHaveProperty('unitPrice');
      expect(seen.lines[0]).not.toHaveProperty('currency');

      const purchase = await returnable(w, reader);
      expect(purchase.lines[0]).not.toHaveProperty('unitPrice');
      expect(purchase.lines[1].lots[0].places).toEqual([
        {
          locationId: w.shelf,
          locationName: null,
          locationCode: null,
          locationPath: [],
          isAvailable: true,
          quantity: '30.0000',
        },
      ]);
    });

    it('lets a Viewer read and refuses each write', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '1')],
      });
      const viewer = await addViewer(app, w.org, 'viewer@alpha.example.com');

      await viewer.get(`/v1/supplier-returns/${sr.id}`).expect(200);
      await viewer
        .get(`/v1/supplier-returns/returnable/${w.order.id}`)
        .expect(200);

      await raise(
        w,
        { orderId: w.order.id, lines: [vitaminLine(w, '1')] },
        viewer,
      ).expect(403);
      await viewer
        .patch(`/v1/supplier-returns/${sr.id}`)
        .send({ note: 'No' })
        .expect(403);
      await viewer.post(`/v1/supplier-returns/${sr.id}/cancel`).expect(403);

      expect(await countReturns(w.org.organizationId)).toBe(1);
    });
  });

  /** A refusal's words. */
  function messageOf(res: { body: unknown }): string {
    return body<{ message: string }>(res).message;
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
      .select({ id: stockValuations.id, value: stockValuations.value })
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

  async function countReturns(organizationId: string): Promise<number> {
    const rows = await db
      .select({ id: supplierReturns.id })
      .from(supplierReturns)
      .where(eq(supplierReturns.organizationId, organizationId));
    return rows.length;
  }
});
