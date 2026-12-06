import type { INestApplication } from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  documentNumbering,
  lots,
  stockMovements,
  stockValuations,
  supplierReturnCredits,
  supplierReturns,
} from '../src/database/schema';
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
import { resetDatabase } from './utils/reset-db';
import {
  buy,
  cad,
  expectBooksToReconcile,
  valuationOf,
} from './utils/valuation';

interface Money {
  currency: string;
  amount: string;
}

interface Credit {
  currency: string;
  kind: string;
  reference: string | null;
  creditDate: string;
  amount?: string;
  expected?: string | null;
  difference?: string | null;
  note?: string | null;
}

interface ReturnLine {
  id: string;
  variantId: string;
  sku: string;
  answer: string | null;
  unitPrice?: string | null;
  currency?: string | null;
  amount?: string | null;
}

interface SupplierReturn {
  id: string;
  number: string;
  status: string;
  closedAt: string | null;
  lines: ReturnLine[];
  creditExpected?: Money[];
  valueLeft?: Money | null;
  difference?: Money | null;
  credits: Credit[];
}

interface Preview {
  lines: {
    variantId: string;
    unitPrice: string | null;
    currency: string | null;
    amount: string | null;
  }[];
  creditExpected: Money[];
}

/**
 * The supplier's answer and the credit expected (ADR-098, R5; S3b): each
 * line says Credit, Replace or Nothing; the credit expected is worked out
 * from each line's price, one currency at a time, by one piece of SQL the
 * read and the raise dialog's preview both ask; the answer closes a sent
 * return and its removal makes it wait again. Every amount reaches only a
 * reader who may see an order's prices.
 */
describe('Supplier returns answered (e2e)', () => {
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
   * An organization in CAD; a supplier and Main; VITC-100 without lots and
   * ELD-250 by lot; a purchase of 100 VITC-100 at 4.20 and 48 ELD-250 at
   * 2.00, confirmed and received at Main, 30 of ELD-A and 18 of ELD-B.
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
    const vitamin = await createVariant(org.agent, {
      type: 'good',
      name: 'Vitamin C',
      variant: { sku: 'VITC-100' },
    });
    const syrup = await createVariant(org.agent, {
      type: 'good',
      name: 'Elderberry syrup',
      variant: { sku: 'ELD-250', tracksLots: true },
    });
    const w = { org, supplier, main, vitamin, syrup };

    const order = await purchase(w, [
      { variantId: vitamin, quantity: '100', unitPrice: '4.20' },
      { variantId: syrup, quantity: '30', unitPrice: '2.00', lot: 'ELD-A' },
    ]);
    return { ...w, order };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /** A purchase, confirmed and received at Main, its id and number. */
  async function purchase(
    w: {
      org: Awaited<ReturnType<typeof registerOrganization>>;
      supplier: string;
      main: string;
    },
    lines: {
      variantId: string;
      quantity: string;
      unitPrice?: string;
      currency?: string;
      lot?: string;
    }[],
  ) {
    const order = body<{
      order: { id: string; number: string; lines: { id: string }[] };
    }>(
      await w.org.agent
        .post('/v1/orders')
        .send({
          partnerId: w.supplier,
          direction: 'purchase',
          lines: lines.map((line) => ({
            variantId: line.variantId,
            quantityOrdered: line.quantity,
            ...(line.unitPrice
              ? { unitPrice: line.unitPrice, currency: line.currency ?? 'CAD' }
              : {}),
          })),
        })
        .expect(201),
    ).order;
    await w.org.agent
      .patch(`/v1/orders/${order.id}`)
      .send({ status: 'confirmed' })
      .expect(204);
    for (const [n, line] of lines.entries()) {
      await w.org.agent
        .post(`/v1/orders/${order.id}/lines/${order.lines[n].id}/receipts`)
        .send({
          toLocationId: w.main,
          quantity: line.quantity,
          ...(line.lot ? { lot: { code: line.lot } } : {}),
        })
        .expect(201);
    }
    return { id: order.id, number: order.number };
  }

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

  async function read(w: World, id: string, agent = w.org.agent) {
    return body<{ supplierReturn: SupplierReturn }>(
      await agent.get(`/v1/supplier-returns/${id}`).expect(200),
    ).supplierReturn;
  }

  const shipBack = (w: World, id: string) =>
    w.org.agent
      .post(`/v1/supplier-returns/${id}/ship-back`)
      .send({})
      .expect(200);

  const answer = (
    w: World,
    id: string,
    payload: Record<string, unknown>,
    agent = w.org.agent,
  ) => agent.post(`/v1/supplier-returns/${id}/answer`).send(payload);

  const removeAnswer = (w: World, id: string, agent = w.org.agent) =>
    agent.post(`/v1/supplier-returns/${id}/remove-answer`);

  const preview = (
    w: World,
    payload: Record<string, unknown>,
    agent = w.org.agent,
  ) => agent.post('/v1/supplier-returns/preview').send(payload);

  /** 12 VITC-100 for a credit and 4 of ELD-A to be replaced, raised. */
  async function twelveAndFour(w: World) {
    return raised(w, {
      orderId: w.order.id,
      lines: [
        {
          variantId: w.vitamin,
          quantity: '12',
          reason: 'damaged',
          answerWanted: 'credit',
        },
        {
          variantId: w.syrup,
          reason: 'expired_or_quality',
          answerWanted: 'replace',
          lots: [{ lotId: await lotOf(w, 'ELD-A'), quantity: '4' }],
        },
      ],
    });
  }

  const lineOf = (sr: SupplierReturn, sku: string) =>
    sr.lines.find((line) => line.sku === sku)!;

  const creditNote = (amount: string, extra: Record<string, unknown> = {}) => ({
    currency: 'CAD',
    kind: 'credit_note',
    reference: 'CN-5531',
    creditDate: '2026-12-17',
    amount,
    ...extra,
  });

  function messageOf(res: { body: unknown }): string {
    return body<{ message: string }>(res).message;
  }

  describe('the credit expected', () => {
    it('works it out from each line’s price, the lines saying Credit alone, and shows the value that left beside it once shipped back', async () => {
      const w = await world('alpha');
      const sr = await twelveAndFour(w);

      // Raised: 12 at 4.20 for a credit; the 4 to be replaced count for
      // nothing; nothing has left yet.
      expect(lineOf(sr, 'VITC-100').amount).toBe('50.40');
      expect(lineOf(sr, 'ELD-250').amount).toBe('8.00');
      expect(sr.creditExpected).toEqual([{ currency: 'CAD', amount: '50.40' }]);
      expect(sr.valueLeft).toBeNull();
      expect(sr.difference).toBeNull();
      expect(sr.credits).toEqual([]);

      // Shipped back: what left is 12 at 4.20 and 4 at 2.00; a Replace
      // line among them, so no difference is drawn.
      await shipBack(w, sr.id);
      const sent = await read(w, sr.id);
      expect(sent.valueLeft).toEqual({ currency: 'CAD', amount: '58.40' });
      expect(sent.difference).toBeNull();
    });

    it('sets the value that left beside the credit expected, the difference where every line says Credit in the organization’s currency: 22.00 left, 20.00 expected', async () => {
      const w = await world('alpha');
      const zinc = await createVariant(w.org.agent, {
        type: 'good',
        name: 'Zinc',
        variant: { sku: 'ZINC-50' },
      });
      const first = await purchase(w, [
        { variantId: zinc, quantity: '10', unitPrice: '5.00' },
      ]);
      await purchase(w, [
        { variantId: zinc, quantity: '10', unitPrice: '6.00' },
      ]);

      const sr = await raised(w, {
        orderId: first.id,
        lines: [
          {
            variantId: zinc,
            quantity: '4',
            reason: 'damaged',
            answerWanted: 'credit',
          },
        ],
      });
      await shipBack(w, sr.id);

      const sent = await read(w, sr.id);
      expect(sent.creditExpected).toEqual([
        { currency: 'CAD', amount: '20.00' },
      ]);
      expect(sent.valueLeft).toEqual({ currency: 'CAD', amount: '22.00' });
      expect(sent.difference).toEqual({ currency: 'CAD', amount: '-2.00' });

      // Undone, nothing stands shipped back: no value left, no difference.
      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/undo-ship-back`)
        .send({ reason: 'Recorded a day early' })
        .expect(200);
      const open = await read(w, sr.id);
      expect(open.valueLeft).toBeNull();
      expect(open.difference).toBeNull();
    });

    it('counts a late cost given while the goods are away in the value that left, as the undo would bring it back: 20.00', async () => {
      const w = await world('alpha');
      const zinc = await createVariant(w.org.agent, {
        type: 'good',
        name: 'Zinc',
        variant: { sku: 'ZINC-50' },
      });
      const receipt = (
        await valuationOf(
          db,
          await buy(
            { agent: w.org.agent, supplier: w.supplier, shelf: w.main },
            zinc,
            '10',
          ),
        )
      ).id;
      const sr = await raised(w, {
        partnerId: w.supplier,
        lines: [
          {
            variantId: zinc,
            quantity: '4',
            reason: 'damaged',
            answerWanted: 'none',
          },
        ],
      });
      await shipBack(w, sr.id);
      expect((await read(w, sr.id)).valueLeft).toEqual({
        currency: 'CAD',
        amount: '0.00',
      });

      await w.org.agent
        .put(`/v1/costs/valuations/${receipt}`)
        .send(cad('5.00'))
        .expect(200);
      expect((await read(w, sr.id)).valueLeft).toEqual({
        currency: 'CAD',
        amount: '20.00',
      });
    });

    it('expects a credit in each currency apart, a typed price among them, and no difference outside the organization’s currency', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        partnerId: w.supplier,
        lines: [
          {
            variantId: w.vitamin,
            quantity: '12',
            reason: 'damaged',
            answerWanted: 'credit',
            unitPrice: '4.20',
            currency: 'CAD',
          },
          {
            variantId: w.syrup,
            reason: 'damaged',
            answerWanted: 'credit',
            unitPrice: '2.505',
            currency: 'USD',
            lots: [{ lotId: await lotOf(w, 'ELD-A'), quantity: '4' }],
          },
        ],
      });
      expect(lineOf(sr, 'ELD-250').amount).toBe('10.02');
      expect(sr.creditExpected).toEqual([
        { currency: 'CAD', amount: '50.40' },
        { currency: 'USD', amount: '10.02' },
      ]);

      await shipBack(w, sr.id);
      const sent = await read(w, sr.id);
      expect(sent.valueLeft).toEqual({ currency: 'CAD', amount: '58.40' });
      expect(sent.difference).toBeNull();
    });
  });

  describe('the answer', () => {
    it('records each line’s answer and how the credit came, closes, and its removal makes the return wait again', async () => {
      const w = await world('alpha');
      const sr = await twelveAndFour(w);
      const ids = {
        vitamin: lineOf(sr, 'VITC-100').id,
        syrup: lineOf(sr, 'ELD-250').id,
      };
      const lines = [
        { lineId: ids.vitamin, answer: 'credit' },
        { lineId: ids.syrup, answer: 'replace' },
      ];

      // Open: nothing to answer yet.
      const early = await answer(w, sr.id, {
        lines,
        credits: [creditNote('50.40')],
      }).expect(409);
      expect(messageOf(early)).toBe(
        `${sr.number} is open and not shipped back yet, so the supplier has nothing to answer. Ship it back first.`,
      );
      await removeAnswer(w, sr.id).expect(409);

      await shipBack(w, sr.id);
      const waiting = await removeAnswer(w, sr.id).expect(409);
      expect(messageOf(waiting)).toBe(
        `${sr.number} is waiting for the supplier, so it has no answer to remove.`,
      );

      await answer(w, sr.id, {
        lines,
        credits: [creditNote('45.40', { note: 'Restocking fee, 10%' })],
      }).expect(204);
      const closed = await read(w, sr.id);
      expect(closed.status).toBe('closed');
      expect(closed.closedAt).not.toBeNull();
      expect(lineOf(closed, 'VITC-100').answer).toBe('credit');
      expect(lineOf(closed, 'ELD-250').answer).toBe('replace');
      expect(closed.credits).toEqual([
        {
          currency: 'CAD',
          kind: 'credit_note',
          reference: 'CN-5531',
          creditDate: '2026-12-17',
          amount: '45.4000',
          expected: '50.40',
          difference: '-5.0000',
          note: 'Restocking fee, 10%',
        },
      ]);

      // Answered once: again is refused, and so is the undo.
      const twice = await answer(w, sr.id, {
        lines,
        credits: [creditNote('45.40')],
      }).expect(409);
      expect(messageOf(twice)).toBe(
        `${sr.number} is closed with its answer recorded. Remove the answer first, then record it again.`,
      );
      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/undo-ship-back`)
        .send({ reason: 'Wrong return' })
        .expect(409);

      await removeAnswer(w, sr.id).expect(204);
      const again = await read(w, sr.id);
      expect(again.status).toBe('sent');
      expect(again.closedAt).toBeNull();
      expect(again.lines.map((line) => line.answer)).toEqual([null, null]);
      expect(again.credits).toEqual([]);

      // Waiting again, its ship back may be undone.
      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/undo-ship-back`)
        .send({ reason: 'Wrong return' })
        .expect(200);
    });

    it('answers what a line asks differently, the credit expected following the answer given', async () => {
      const w = await world('alpha');
      const sr = await twelveAndFour(w);
      await shipBack(w, sr.id);

      // The supplier credits the 4 too, at 2.00, rather than replacing them.
      await answer(w, sr.id, {
        lines: [
          { lineId: lineOf(sr, 'VITC-100').id, answer: 'credit' },
          { lineId: lineOf(sr, 'ELD-250').id, answer: 'credit' },
        ],
        credits: [creditNote('58.40')],
      }).expect(204);
      const closed = await read(w, sr.id);
      expect(closed.creditExpected).toEqual([
        { currency: 'CAD', amount: '58.40' },
      ]);
      expect(closed.credits[0]).toMatchObject({
        expected: '58.40',
        difference: '0.0000',
      });
      expect(closed.difference).toEqual({ currency: 'CAD', amount: '0.00' });
    });

    it('records a credit in each of two currencies, and closes a return whose every answer is Replace or Nothing with none', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        partnerId: w.supplier,
        lines: [
          {
            variantId: w.vitamin,
            quantity: '12',
            reason: 'damaged',
            answerWanted: 'credit',
            unitPrice: '4.20',
            currency: 'CAD',
          },
          {
            variantId: w.syrup,
            reason: 'damaged',
            answerWanted: 'credit',
            unitPrice: '2.50',
            currency: 'USD',
            lots: [{ lotId: await lotOf(w, 'ELD-A'), quantity: '4' }],
          },
        ],
      });
      await shipBack(w, sr.id);
      const lines = sr.lines.map((line) => ({
        lineId: line.id,
        answer: 'credit',
      }));

      await answer(w, sr.id, {
        lines,
        credits: [
          creditNote('50.40'),
          {
            currency: 'USD',
            kind: 'off_invoice',
            reference: 'INV-778',
            creditDate: '2026-12-20',
            amount: '9.00',
          },
        ],
      }).expect(204);
      const closed = await read(w, sr.id);
      expect(
        closed.credits.map((credit) => [
          credit.currency,
          credit.kind,
          credit.expected,
          credit.difference,
        ]),
      ).toEqual([
        ['CAD', 'credit_note', '50.40', '0.0000'],
        ['USD', 'off_invoice', '10.00', '-1.0000'],
      ]);

      // No line says Credit: closed with no money at all.
      await removeAnswer(w, sr.id).expect(204);
      await answer(w, sr.id, {
        lines: sr.lines.map((line, n) => ({
          lineId: line.id,
          answer: n === 0 ? 'replace' : 'none',
        })),
      }).expect(204);
      const none = await read(w, sr.id);
      expect(none.status).toBe('closed');
      expect(none.credits).toEqual([]);
      expect(none.creditExpected).toEqual([]);
    });

    it('refuses a line missing, twice or another return’s, a currency twice, a credit no line asks for, and a Credit line’s currency left out, saving nothing', async () => {
      const w = await world('alpha');
      const sr = await twelveAndFour(w);
      const other = await raised(w, {
        orderId: w.order.id,
        lines: [
          {
            variantId: w.vitamin,
            quantity: '1',
            reason: 'damaged',
            answerWanted: 'none',
          },
        ],
      });
      await shipBack(w, sr.id);
      const vitamin = lineOf(sr, 'VITC-100').id;
      const syrup = lineOf(sr, 'ELD-250').id;
      const everyLine = `Give each line of ${sr.number} one answer: Credit, Replace or Nothing.`;

      for (const lines of [
        [{ lineId: vitamin, answer: 'credit' }],
        [
          { lineId: vitamin, answer: 'credit' },
          { lineId: vitamin, answer: 'credit' },
        ],
        [
          { lineId: vitamin, answer: 'credit' },
          { lineId: other.lines[0].id, answer: 'none' },
        ],
      ]) {
        const refused = await answer(w, sr.id, {
          lines,
          credits: [creditNote('50.40')],
        }).expect(400);
        expect(messageOf(refused)).toBe(everyLine);
      }

      const both = [
        { lineId: vitamin, answer: 'credit' },
        { lineId: syrup, answer: 'replace' },
      ];
      expect(
        messageOf(
          await answer(w, sr.id, {
            lines: both,
            credits: [creditNote('50.40'), creditNote('1.00')],
          }).expect(400),
        ),
      ).toBe('The credit in CAD is given twice. Record one for each currency.');
      expect(
        messageOf(
          await answer(w, sr.id, {
            lines: [
              { lineId: vitamin, answer: 'none' },
              { lineId: syrup, answer: 'replace' },
            ],
            credits: [creditNote('50.40')],
          }).expect(400),
        ),
      ).toBe(
        'No line says Credit, so there is no credit to record. Leave it out, or answer Credit on the line it pays for.',
      );
      expect(
        messageOf(await answer(w, sr.id, { lines: both }).expect(400)),
      ).toBe('VITC-100 says Credit. Say how the credit came.');
      expect(
        messageOf(
          await answer(w, sr.id, {
            lines: both,
            credits: [{ ...creditNote('9.00'), currency: 'USD' }],
          }).expect(400),
        ),
      ).toBe('VITC-100 says Credit in CAD. Say how the CAD credit came.');
      // Beside the CAD credit the line asks for, one in USD no line is in.
      expect(
        messageOf(
          await answer(w, sr.id, {
            lines: both,
            credits: [
              creditNote('50.40'),
              { ...creditNote('9.00'), currency: 'USD' },
            ],
          }).expect(400),
        ),
      ).toBe(
        'No line that says Credit is in USD. Leave the USD credit out, or record it in the currency of the line it pays for.',
      );

      const still = await read(w, sr.id);
      expect(still.status).toBe('sent');
      expect(still.lines.map((line) => line.answer)).toEqual([null, null]);
      const credits = await db
        .select()
        .from(supplierReturnCredits)
        .where(eq(supplierReturnCredits.organizationId, w.org.organizationId));
      expect(credits).toEqual([]);
    });
  });

  describe('the preview of the credit expected (S3b)', () => {
    it('answers what the return’s read sends after raising, to the cent, from a purchase and with typed prices in two currencies', async () => {
      const w = await world('alpha');
      const lot = await lotOf(w, 'ELD-A');
      const fromPurchase = {
        orderId: w.order.id,
        lines: [
          {
            variantId: w.vitamin,
            quantity: '12',
            reason: 'damaged',
            answerWanted: 'credit',
          },
          {
            variantId: w.syrup,
            reason: 'damaged',
            answerWanted: 'replace',
            lots: [{ lotId: lot, quantity: '3.5' }],
          },
        ],
      };
      const typed = {
        partnerId: w.supplier,
        lines: [
          {
            variantId: w.vitamin,
            quantity: '7',
            reason: 'damaged',
            answerWanted: 'credit',
            unitPrice: '1.333',
            currency: 'CAD',
          },
          {
            variantId: w.syrup,
            reason: 'damaged',
            answerWanted: 'credit',
            unitPrice: '1250',
            currency: 'JPY',
            lots: [{ lotId: lot, quantity: '1.5' }],
          },
        ],
      };

      for (const payload of [fromPurchase, typed]) {
        const before = await books(w);
        const seen = body<{ credit: Preview }>(
          await preview(w, payload).expect(200),
        ).credit;
        expect(await books(w)).toEqual(before);

        const sr = await raised(w, payload);
        expect(seen.creditExpected).toEqual(sr.creditExpected);
        expect(seen.lines).toEqual(
          sr.lines.map((line) => ({
            variantId: line.variantId,
            unitPrice: line.unitPrice,
            currency: line.currency,
            amount: line.amount,
          })),
        );
        await w.org.agent
          .post(`/v1/supplier-returns/${sr.id}/cancel`)
          .expect(204);
      }

      // The figures themselves: 12 at 4.20; 7 at 1.333, rounded to the
      // cent, 9.33; 1.5 at 1250 yen, to the yen, 1875.
      const [first, second] = await allReturns(w);
      expect(first.creditExpected).toEqual([
        { currency: 'CAD', amount: '50.40' },
      ]);
      expect(second.creditExpected).toEqual([
        { currency: 'CAD', amount: '9.33' },
        { currency: 'JPY', amount: '1875' },
      ]);
    });

    it('is refused by raising’s own rules, and without orders.view_prices, writing nothing either way', async () => {
      const w = await world('alpha');
      const payload = {
        orderId: w.order.id,
        lines: [
          {
            variantId: w.vitamin,
            quantity: '101',
            reason: 'damaged',
            answerWanted: 'credit',
          },
        ],
      };
      const refused = await preview(w, payload).expect(409);
      expect(messageOf(refused)).toContain(
        'Only 100 more of VITC-100 can go back',
      );

      await customRole(app, w.org.organizationId, 'Buyer without prices', [
        'orders.view',
        'orders.update',
      ]);
      const buyer = await addMember(
        app,
        w.org,
        'buyer@alpha.example.com',
        'Buyer without prices',
      );
      const viewer = await addViewer(app, w.org, 'viewer@alpha.example.com');

      const before = await books(w);
      await preview(w, payload).expect(409);
      const ok = {
        ...payload,
        lines: [{ ...payload.lines[0], quantity: '1' }],
      };
      await preview(w, ok, buyer).expect(403);
      await preview(w, ok, viewer).expect(403);
      await preview(w, ok).expect(200);

      expect(await books(w)).toEqual(before);
    });
  });

  describe('who may', () => {
    it('sends a reader without orders.view_prices no amount, expected figure or difference, the reference and date kept', async () => {
      const w = await world('alpha');
      const sr = await twelveAndFour(w);
      await shipBack(w, sr.id);
      await answer(w, sr.id, {
        lines: [
          { lineId: lineOf(sr, 'VITC-100').id, answer: 'credit' },
          { lineId: lineOf(sr, 'ELD-250').id, answer: 'replace' },
        ],
        credits: [creditNote('45.40', { note: 'Restocking fee, 10%' })],
      }).expect(204);

      await customRole(app, w.org.organizationId, 'Order reader', [
        'orders.view',
      ]);
      const reader = await addMember(
        app,
        w.org,
        'reader@alpha.example.com',
        'Order reader',
      );
      const seen = await read(w, sr.id, reader);
      expect(seen).not.toHaveProperty('creditExpected');
      expect(seen).not.toHaveProperty('valueLeft');
      expect(seen).not.toHaveProperty('difference');
      for (const line of seen.lines) {
        expect(line).not.toHaveProperty('amount');
        expect(line).not.toHaveProperty('unitPrice');
      }
      expect(seen.credits).toEqual([
        {
          currency: 'CAD',
          kind: 'credit_note',
          reference: 'CN-5531',
          creditDate: '2026-12-17',
        },
      ]);
    });

    it('keeps the Activity log, which holds a typed price and a credit’s amount, from every reader without orders.view_prices', async () => {
      const w = await world('alpha');
      const sr = await raised(w, {
        partnerId: w.supplier,
        lines: [
          {
            variantId: w.vitamin,
            quantity: '1',
            reason: 'damaged',
            answerWanted: 'credit',
            unitPrice: '5.00',
            currency: 'CAD',
          },
        ],
      });
      await shipBack(w, sr.id);
      await answer(w, sr.id, {
        lines: [{ lineId: sr.lines[0].id, answer: 'credit' }],
        credits: [creditNote('4.00', { note: 'Freight kept' })],
      }).expect(204);

      // What the log keeps: the typed price, and the credit, never why
      // it differs (ADR-018).
      const entries = await db
        .select({ action: auditLog.action, payload: auditLog.payload })
        .from(auditLog)
        .where(eq(auditLog.resourceId, sr.id))
        .orderBy(asc(auditLog.createdAt));
      const answered = entries.find(
        (entry) => entry.action === 'supplier_return.answered',
      )!;
      expect(answered.payload).toEqual({
        answers: [{ sku: 'VITC-100', answer: 'credit' }],
        credits: [
          {
            currency: 'CAD',
            creditKind: 'credit_note',
            reference: 'CN-5531',
            creditDate: '2026-12-17',
            amount: '4.00',
          },
        ],
      });
      expect(JSON.stringify(entries)).not.toContain('Freight kept');

      // A buyer without prices reads the return, never the log; and no
      // role reads the log without prices (ADR-080's need).
      await customRole(app, w.org.organizationId, 'Buyer without prices', [
        'orders.view',
        'orders.update',
      ]);
      const buyer = await addMember(
        app,
        w.org,
        'buyer@alpha.example.com',
        'Buyer without prices',
      );
      await buyer.get(`/v1/supplier-returns/${sr.id}`).expect(200);
      await buyer.get(`/v1/audit?resourceId=${sr.id}`).expect(403);
      const refused = body<{ code: string }>(
        await w.org.agent
          .post('/v1/roles')
          .send({ name: 'Auditor', permissions: ['audit.view'] })
          .expect(400),
      );
      expect(refused.code).toBe('permission_requires');
    });

    it('refuses a Viewer the answer and its removal, and finds no other organization’s return', async () => {
      const w = await world('alpha');
      const sr = await twelveAndFour(w);
      await shipBack(w, sr.id);
      const lines = sr.lines.map((line) => ({
        lineId: line.id,
        answer: 'replace',
      }));

      const viewer = await addViewer(app, w.org, 'viewer@alpha.example.com');
      await answer(w, sr.id, { lines }, viewer).expect(403);
      await removeAnswer(w, sr.id, viewer).expect(403);

      const beta = await world('beta');
      await answer(beta, sr.id, { lines }).expect(404);
      await removeAnswer(beta, sr.id).expect(404);

      expect((await read(w, sr.id)).status).toBe('sent');
    });
  });

  /** Every return of the organization, read, in the order raised. */
  async function allReturns(w: World) {
    const rows = await db
      .select({ id: supplierReturns.id })
      .from(supplierReturns)
      .where(eq(supplierReturns.organizationId, w.org.organizationId))
      .orderBy(asc(supplierReturns.number));
    return Promise.all(rows.map((row) => read(w, row.id)));
  }

  /** What a write would change: returns, movements, values and numbers. */
  async function books(w: World) {
    const org = w.org.organizationId;
    return {
      returns: await db
        .select({ id: supplierReturns.id })
        .from(supplierReturns)
        .where(eq(supplierReturns.organizationId, org)),
      movements: await db
        .select({ id: stockMovements.id })
        .from(stockMovements)
        .where(eq(stockMovements.organizationId, org)),
      valuations: await db
        .select({ id: stockValuations.id })
        .from(stockValuations)
        .where(eq(stockValuations.organizationId, org)),
      numbering: await db
        .select()
        .from(documentNumbering)
        .where(eq(documentNumbering.organizationId, org)),
      audit: await db
        .select({ id: auditLog.id })
        .from(auditLog)
        .where(eq(auditLog.organizationId, org)),
    };
  }
});
