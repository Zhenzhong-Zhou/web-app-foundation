import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { lots, supplierReturns } from '../src/database/schema';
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
import { expectBooksToReconcile } from './utils/valuation';

interface Money {
  currency: string;
  amount: string;
}

interface Summary {
  id: string;
  number: string;
  status: string;
  partnerName: string;
  orderNumber: string | null;
  supplierReturnNumber: string | null;
  raisedOn: string;
  daysWaiting: number | null;
  goods: {
    sku: string;
    description: string;
    quantity: string;
    unitOfMeasure: string;
  } | null;
  lineCount: number;
  creditExpected?: Money[];
}

interface Counts {
  open: number;
  sent: number;
  closed: number;
  cancelled: number;
  all: number;
}

interface Page {
  entries: Summary[];
  nextCursor: string | null;
  counts: Counts | null;
}

interface Movement {
  id: string;
  sku: string;
  reason: string;
  reasonDetail: string | null;
  quantity: string;
  document: { kind: string; id: string; number: string | null } | null;
  recipient: {
    id: string;
    name: string;
    end: 'from' | 'to' | null;
  } | null;
}

interface AuditEntry {
  action: string;
  actionName: string;
  resourceType: string | null;
  resourceId: string | null;
  payload: Record<string, unknown> | null;
  details: {
    field: string;
    from: { text: string } | null;
    value: { text: string } | null;
  }[];
}

/**
 * Supplier returns where they are read (ADR-098, R8): Returns, To
 * suppliers' list, its counts and its export; the purchase's page; Movements
 * and its export; a lot's trace and its recall list; the top bar's lookup
 * and Recently opened; the Activity log and the purchase's History.
 */
describe('Supplier returns read (e2e)', () => {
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
   * An organization in CAD; Pacific Extracts and Cascade Botanicals; Main;
   * VITC-100 without lots and ELD-250 by lot; from Pacific a purchase of 100
   * VITC-100 at 4.20 and 30 ELD-250 at 2.00 into ELD-A, and from Cascade
   * one of 20 VITC-100 at 4.00, each confirmed and received at Main.
   */
  async function world(slug: string) {
    const org = await registerOrganization(app, slug);
    await org.agent
      .patch('/v1/organization')
      .send({ baseCurrency: 'CAD' })
      .expect(204);
    const pacific = await createPartner(org.agent, {
      name: 'Pacific Extracts',
    });
    const cascade = await createPartner(org.agent, {
      name: 'Cascade Botanicals',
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
    const base = { org, main };
    const order = await purchase(base, pacific, [
      { variantId: vitamin, quantity: '100', unitPrice: '4.20' },
      { variantId: syrup, quantity: '30', unitPrice: '2.00', lot: 'ELD-A' },
    ]);
    const other = await purchase(base, cascade, [
      { variantId: vitamin, quantity: '20', unitPrice: '4.00' },
    ]);
    return { org, main, pacific, cascade, vitamin, syrup, order, other };
  }

  type World = Awaited<ReturnType<typeof world>>;

  async function purchase(
    w: { org: Awaited<ReturnType<typeof registerOrganization>>; main: string },
    supplier: string,
    lines: {
      variantId: string;
      quantity: string;
      unitPrice: string;
      lot?: string;
    }[],
  ) {
    const order = body<{
      order: { id: string; number: string; lines: { id: string }[] };
    }>(
      await w.org.agent
        .post('/v1/orders')
        .send({
          partnerId: supplier,
          direction: 'purchase',
          lines: lines.map((line) => ({
            variantId: line.variantId,
            quantityOrdered: line.quantity,
            unitPrice: line.unitPrice,
            currency: 'CAD',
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

  async function raise(w: World, payload: Record<string, unknown>) {
    return body<{ supplierReturn: { id: string; number: string } }>(
      await w.org.agent.post('/v1/supplier-returns').send(payload).expect(201),
    ).supplierReturn;
  }

  const vitaminLine = (w: World, quantity: string) => ({
    variantId: w.vitamin,
    quantity,
    reason: 'damaged',
    answerWanted: 'credit',
  });

  const shipBack = (w: World, id: string) =>
    w.org.agent
      .post(`/v1/supplier-returns/${id}/ship-back`)
      .send({})
      .expect(200);

  /** When a return was raised and shipped back, as if days ago. */
  async function dated(id: string, raised: string, shipped?: string) {
    await db
      .update(supplierReturns)
      .set({
        createdAt: new Date(raised),
        ...(shipped ? { shippedAt: new Date(shipped) } : {}),
      })
      .where(eq(supplierReturns.id, id));
  }

  const listOf = async (
    w: World,
    query = '',
    agent = w.org.agent,
  ): Promise<Page> =>
    body<Page>(await agent.get(`/v1/supplier-returns${query}`).expect(200));

  /**
   * Four returns: SR-1 waiting 21 days and SR-2 waiting 12, from the
   * purchase from Pacific; SR-3 to ship back with no purchase, to Cascade;
   * SR-4 cancelled. Raised on 1, 2, 3 and 4 November, shipped back on 13
   * and 22 November, the organization's today being the day the test runs.
   */
  async function four(w: World) {
    const one = await raise(w, {
      orderId: w.order.id,
      supplierReturnNumber: 'RMA-PX-77',
      lines: [vitaminLine(w, '6')],
    });
    const two = await raise(w, {
      orderId: w.order.id,
      lines: [
        vitaminLine(w, '2'),
        {
          variantId: w.syrup,
          reason: 'expired_or_quality',
          answerWanted: 'replace',
          lots: [{ lotId: await lotOf(w, 'ELD-A'), quantity: '4' }],
        },
      ],
    });
    const three = await raise(w, {
      partnerId: w.cascade,
      lines: [{ ...vitaminLine(w, '3'), unitPrice: '4.00', currency: 'CAD' }],
    });
    const four = await raise(w, {
      orderId: w.order.id,
      lines: [vitaminLine(w, '1')],
    });
    await w.org.agent
      .post(`/v1/supplier-returns/${four.id}/cancel`)
      .expect(204);
    await shipBack(w, one.id);
    await shipBack(w, two.id);

    const daysAgo = (days: number) =>
      new Date(Date.now() - days * 86_400_000).toISOString();
    await dated(one.id, daysAgo(30), daysAgo(21));
    await dated(two.id, daysAgo(29), daysAgo(12));
    await dated(three.id, daysAgo(28));
    await dated(four.id, daysAgo(27));
    return { one, two, three, four };
  }

  describe('Returns, To suppliers', () => {
    it('lists the longest wait first, its days waiting in the organization’s days, its goods by their first item, and counts each quick filter', async () => {
      const w = await world('alpha');
      const { one, two, three, four: cancelled } = await four(w);

      const page = await listOf(w);
      expect(page.entries.map((row) => row.number)).toEqual([
        one.number,
        two.number,
        three.number,
        cancelled.number,
      ]);
      expect(page.entries.map((row) => row.status)).toEqual([
        'sent',
        'sent',
        'open',
        'cancelled',
      ]);
      expect(page.entries.map((row) => row.daysWaiting)).toEqual([
        21,
        12,
        null,
        null,
      ]);
      expect(page.counts).toEqual({
        open: 1,
        sent: 2,
        closed: 0,
        cancelled: 1,
        all: 4,
      });

      const [first, second, third] = page.entries;
      expect(first).toMatchObject({
        partnerName: 'Pacific Extracts',
        orderNumber: w.order.number,
        supplierReturnNumber: 'RMA-PX-77',
        goods: {
          sku: 'VITC-100',
          description: 'Vitamin C',
          quantity: '6.0000',
          unitOfMeasure: 'each',
        },
        lineCount: 1,
        creditExpected: [{ currency: 'CAD', amount: '25.20' }],
      });
      // The Replace line counts for nothing: 2 at 4.20.
      expect(second.lineCount).toBe(2);
      expect(second.creditExpected).toEqual([
        { currency: 'CAD', amount: '8.40' },
      ]);
      // No purchase: the supplier named, the typed price.
      expect(third).toMatchObject({
        partnerName: 'Cascade Botanicals',
        orderNumber: null,
        creditExpected: [{ currency: 'CAD', amount: '12.00' }],
      });
    });

    it('filters by status, supplier, purchase, the day raised and a search over either number, the supplier, an item and a lot, the counts following all but the status', async () => {
      const w = await world('alpha');
      const { one, two, three } = await four(w);
      const numbers = (page: Page) => page.entries.map((row) => row.number);

      expect(numbers(await listOf(w, '?status=sent'))).toEqual([
        one.number,
        two.number,
      ]);
      expect(numbers(await listOf(w, `?partnerId=${w.cascade}`))).toEqual([
        three.number,
      ]);
      const ofOrder = await listOf(w, `?orderId=${w.order.id}&status=sent`);
      expect(numbers(ofOrder)).toEqual([one.number, two.number]);
      // The purchase's own counts, whatever status is chosen.
      expect(ofOrder.counts).toEqual({
        open: 0,
        sent: 2,
        closed: 0,
        cancelled: 1,
        all: 3,
      });

      // Raised 28 days ago alone, in the organization's days.
      const day = (days: number) =>
        new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
      const raisedOn = (await listOf(w)).entries.find(
        (row) => row.id === three.id,
      )!.raisedOn;
      expect(
        numbers(await listOf(w, `?from=${raisedOn}&to=${raisedOn}`)),
      ).toEqual([three.number]);
      expect(numbers(await listOf(w, `?from=${day(10)}`)).length).toBe(0);

      const found = async (search: string) =>
        numbers(
          await listOf(w, `?search=${encodeURIComponent(search)}`),
        ).sort();
      expect(await found(one.number)).toEqual([one.number]);
      expect(await found('px-77')).toEqual([one.number]);
      expect(await found('cascade')).toEqual([three.number]);
      expect(await found('ELD-A')).toEqual([two.number]);
      expect(await found('elderberry')).toEqual([two.number]);
      expect((await found('vitc-100')).length).toBe(4);
      const searched = await listOf(w, '?search=cascade&status=sent');
      expect(searched.entries).toEqual([]);
      expect(searched.counts).toMatchObject({ open: 1, sent: 0, all: 1 });
    });

    it('says the day raised and the days waiting in the organization’s days near midnight, on the list, in its day filter and on the return’s page, as the server reads a day (ADR-072)', async () => {
      const w = await world('alpha');
      await w.org.agent
        .patch('/v1/organization')
        .send({ timeZone: 'America/Vancouver' })
        .expect(204);
      const one = await raise(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '1')],
      });
      await shipBack(w, one.id);
      // 06:30 UTC on 15 June is 23:30 on 14 June in Vancouver (UTC−7), and
      // the shipping the same: a UTC day would say 15 June for both.
      const raised = '2026-06-15T06:30:00.000Z';
      await dated(one.id, raised, raised);
      const today = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Vancouver',
      }).format(new Date());
      const waited = Math.round(
        (Date.parse(`${today}T00:00:00Z`) -
          Date.parse('2026-06-14T00:00:00Z')) /
          86_400_000,
      );

      const [row] = (await listOf(w)).entries;
      expect(row).toMatchObject({
        raisedOn: '2026-06-14',
        daysWaiting: waited,
      });
      const numbers = (page: Page) => page.entries.map((each) => each.number);
      expect(
        numbers(await listOf(w, '?from=2026-06-14&to=2026-06-14')),
      ).toEqual([one.number]);
      expect(numbers(await listOf(w, '?from=2026-06-15'))).toEqual([]);
      expect(numbers(await listOf(w, '?to=2026-06-13'))).toEqual([]);

      const detail = body<{
        supplierReturn: { daysWaiting: number | null };
      }>(
        await w.org.agent.get(`/v1/supplier-returns/${one.id}`).expect(200),
      ).supplierReturn;
      expect(detail.daysWaiting).toBe(waited);
    });

    it('pages by its cursor, never repeating or skipping a row, and refuses a cursor of another list', async () => {
      const w = await world('alpha');
      await four(w);
      const all = (await listOf(w)).entries.map((row) => row.id);

      const seen: string[] = [];
      let cursor: string | null = null;
      let pages = 0;
      do {
        const page: Page = await listOf(
          w,
          `?limit=1${cursor ? `&cursor=${cursor}` : ''}`,
        );
        if (pages > 0) expect(page.counts).toBeNull();
        seen.push(...page.entries.map((row) => row.id));
        cursor = page.nextCursor;
        pages++;
      } while (cursor);
      expect(seen).toEqual(all);

      const foreign = Buffer.from(
        JSON.stringify({ o: 'valuation item base', v: ['a'] }),
      ).toString('base64url');
      await w.org.agent
        .get(`/v1/supplier-returns?cursor=${foreign}`)
        .expect(400);
    });

    it('sends no credit expected to a reader without orders.view_prices, on the list or in its export, and refuses one without orders.view', async () => {
      const w = await world('alpha');
      await four(w);
      await customRole(app, w.org.organizationId, 'Buyer without prices', [
        'orders.view',
      ]);
      const buyer = await addMember(
        app,
        w.org,
        'buyer@alpha.example.com',
        'Buyer without prices',
      );
      const page = await listOf(w, '', buyer);
      expect(page.entries).toHaveLength(4);
      for (const row of page.entries) {
        expect(row).not.toHaveProperty('creditExpected');
      }
      const csv = (
        await buyer
          .get('/v1/supplier-returns/export')
          .set('Accept-Language', 'en')
          .expect(200)
      ).text;
      expect(csv).not.toContain('Credit expected');
      expect(csv).not.toContain('25.20');

      await customRole(app, w.org.organizationId, 'Stock only', ['stock.view']);
      const stock = await addMember(
        app,
        w.org,
        'stock@alpha.example.com',
        'Stock only',
      );
      await stock.get('/v1/supplier-returns').expect(403);
      await stock.get('/v1/supplier-returns/export').expect(403);
    });

    it('exports every return the filters keep, in the list’s words, a line for each currency its credit is expected in', async () => {
      const w = await world('alpha');
      const { one, three } = await four(w);

      const res = await w.org.agent
        .get('/v1/supplier-returns/export?status=sent')
        .set('Accept-Language', 'en')
        .expect(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.headers['content-disposition']).toMatch(
        /supplier-returns-\d{4}-\d{2}-\d{2}\.csv/,
      );
      const lines = res.text
        .replace(/^\uFEFF/, '')
        .trim()
        .split(/\r?\n/);
      expect(lines[0]).toBe(
        'Number,Supplier’s return number,Status,Partner,Purchase,Days waiting,Code,Item,Quantity,Unit,Lines,Currency,Credit expected,Raised,Shipped back',
      );
      expect(lines).toHaveLength(3);
      expect(lines[1]).toContain(
        `${one.number},RMA-PX-77,Waiting for the supplier,Pacific Extracts,${w.order.number},21,VITC-100,Vitamin C,6,each,1,CAD,25.20,`,
      );
      expect(res.text).not.toContain(three.number);

      const french = await w.org.agent
        .get('/v1/supplier-returns/export?status=open')
        .set('Accept-Language', 'fr-CA')
        .expect(200);
      expect(french.text).toContain(three.number);
      expect(french.text).toContain('À renvoyer');
    });
  });

  describe('the purchase’s page', () => {
    it('raises Returned on its line at Ship back and lowers it at the undo, Received and how much has come unchanged', async () => {
      const w = await world('alpha');
      const sr = await raise(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '6')],
      });

      const lineOf = async () => {
        const order = body<{
          fulfillment: string | null;
          lines: {
            sku: string;
            quantityFulfilled: string;
            quantityReturned: string;
          }[];
        }>(await w.org.agent.get(`/v1/orders/${w.order.id}`).expect(200));
        return {
          fulfillment: order.fulfillment,
          line: order.lines.find((line) => line.sku === 'VITC-100')!,
        };
      };

      const before = await lineOf();
      await shipBack(w, sr.id);
      const after = await lineOf();
      expect(after.line.quantityReturned).toBe('6.0000');
      expect(after.line.quantityFulfilled).toBe('100.0000');
      expect(after.fulfillment).toBe(before.fulfillment);

      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/undo-ship-back`)
        .send({ reason: 'Shipped the wrong pallet.' })
        .expect(200);
      expect((await lineOf()).line.quantityReturned).toBe('0.0000');
    });

    it('sends what was kept on its line, received less shipped back, by the server, and the undo gives it back (#25)', async () => {
      const w = await world('alpha');
      const sr = await raise(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '6')],
      });

      const keptOf = async () =>
        body<{ lines: { sku: string; quantityKept: string }[] }>(
          await w.org.agent.get(`/v1/orders/${w.order.id}`).expect(200),
        ).lines.find((line) => line.sku === 'VITC-100')!.quantityKept;

      // Raising moves nothing: all 100 received are still kept.
      expect(await keptOf()).toBe('100.0000');
      await shipBack(w, sr.id);
      expect(await keptOf()).toBe('94.0000');

      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/undo-ship-back`)
        .send({ reason: 'Shipped the wrong pallet.' })
        .expect(200);
      expect(await keptOf()).toBe('100.0000');
    });

    it('counts its returns to the supplier for its Returns tab, a cancelled one too, and none of another purchase', async () => {
      const w = await world('alpha');
      const countOf = async (orderId: string) =>
        body<{ counts: { returns: number } }>(
          await w.org.agent.get(`/v1/orders/${orderId}`).expect(200),
        ).counts.returns;

      expect(await countOf(w.order.id)).toBe(0);
      await four(w);
      // SR-1, SR-2 and the cancelled SR-4; SR-3 has no purchase.
      expect(await countOf(w.order.id)).toBe(3);
      expect(await countOf(w.other.id)).toBe(0);
    });
  });

  describe('Movements', () => {
    it('lists a ship back under its own reason and its return, names the return and its supplier, and finds both rows by the return or the purchase', async () => {
      const w = await world('alpha');
      const sr = await raise(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '6')],
      });
      await shipBack(w, sr.id);
      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/undo-ship-back`)
        .send({ reason: 'Shipped the wrong pallet.' })
        .expect(200);

      const movements = async (query: string, agent = w.org.agent) =>
        body<{ entries: Movement[] }>(
          await agent.get(`/v1/stock/movements?${query}`).expect(200),
        ).entries;

      const [back] = await movements('reason=supplier_return');
      expect(back).toMatchObject({
        sku: 'VITC-100',
        reason: 'supplier_return',
        quantity: '6.0000',
        document: { kind: 'supplierReturn', id: sr.id, number: sr.number },
        // Its To, as the server says, never worked out from the reason
        // by each reader (#669's 56).
        recipient: { id: w.pacific, name: 'Pacific Extracts', end: 'to' },
      });

      const ofReturn = await movements(`supplierReturnId=${sr.id}`);
      expect(ofReturn.map((row) => [row.reason, row.reasonDetail])).toEqual([
        ['adjustment', 'ship_back_undone'],
        ['supplier_return', null],
      ]);
      // The undo, a correction counted in, names its supplier at neither
      // end, For being its return's.
      expect(ofReturn[0].recipient).toEqual({
        id: w.pacific,
        name: 'Pacific Extracts',
        end: null,
      });
      expect(
        ofReturn.every((row) => row.document?.kind === 'supplierReturn'),
      ).toBe(true);

      const ofOrder = await movements(`orderId=${w.order.id}`);
      expect(ofOrder.map((row) => row.reason).sort()).toEqual([
        'adjustment',
        'receipt',
        'receipt',
        'supplier_return',
      ]);

      // A reader without orders.view is refused a return's movements, as
      // an order's, and sees no return named on its rows.
      await customRole(app, w.org.organizationId, 'Stock only', ['stock.view']);
      const stock = await addMember(
        app,
        w.org,
        'stock@alpha.example.com',
        'Stock only',
      );
      await stock
        .get(`/v1/stock/movements?supplierReturnId=${sr.id}`)
        .expect(403);
      const [seen] = await movements('reason=supplier_return', stock);
      expect(seen.document).toBeNull();
      expect(seen.recipient).toBeNull();
    });

    it('exports a ship back to its supplier, For its return, and its undo in words', async () => {
      const w = await world('alpha');
      const sr = await raise(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '6')],
      });
      await shipBack(w, sr.id);
      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/undo-ship-back`)
        .send({ reason: 'Shipped the wrong pallet.' })
        .expect(200);

      const csv = (
        await w.org.agent
          .get(`/v1/stock/movements/export?supplierReturnId=${sr.id}`)
          .set('Accept-Language', 'en')
          .expect(200)
      ).text;
      const lines = csv
        .replace(/^\uFEFF/, '')
        .trim()
        .split(/\r?\n/);
      const header = lines[0].split(',');
      const rowOf = (code: string) =>
        lines
          .slice(1)
          .map((line) => line.split(','))
          .find((cells) => cells[header.indexOf('Reason code')] === code)!;
      const cell = (row: string[], name: string) => row[header.indexOf(name)];

      const back = rowOf('supplier_return');
      expect(cell(back, 'Reason')).toBe('Returned to supplier');
      expect(cell(back, 'From')).toBe('Main');
      expect(cell(back, 'To')).toBe('Pacific Extracts');
      expect(cell(back, 'For')).toBe(sr.number);

      const undone = rowOf('adjustment');
      expect(cell(undone, 'Reason')).toBe('Corrected: ship back undone');
      expect(cell(undone, 'To')).toBe('Main');
      expect(cell(undone, 'For')).toBe(sr.number);
    });
  });

  describe('a lot’s trace', () => {
    it('shows what went back to its supplier on a line of its own, never among the recipients nor in the recall list, and none once undone', async () => {
      const w = await world('alpha');
      const lotId = await lotOf(w, 'ELD-A');
      const sr = await raise(w, {
        orderId: w.order.id,
        supplierReturnNumber: 'RMA-PX-80',
        lines: [
          {
            variantId: w.syrup,
            reason: 'recalled',
            answerWanted: 'credit',
            lots: [{ lotId, quantity: '4' }],
          },
        ],
      });
      await shipBack(w, sr.id);

      const trace = async () =>
        body<{
          recipients: unknown[];
          sentBack: Record<string, unknown>[];
        }>(await w.org.agent.get(`/v1/stock/lots/${lotId}/trace`).expect(200));

      const traced = await trace();
      expect(traced.recipients).toEqual([]);
      expect(traced.sentBack).toEqual([
        expect.objectContaining({
          supplierReturnId: sr.id,
          number: sr.number,
          supplierReturnNumber: 'RMA-PX-80',
          status: 'sent',
          partnerId: w.pacific,
          partnerName: 'Pacific Extracts',
          lotId,
          lotCode: 'ELD-A',
          sku: 'ELD-250',
          quantity: '4.0000',
        }),
      ]);
      expect(traced.sentBack[0].leftOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);

      const recall = (
        await w.org.agent
          .get(`/v1/stock/lots/${lotId}/recipients/export`)
          .expect(200)
      ).text;
      expect(recall).not.toContain('Pacific Extracts');
      expect(recall).not.toContain(sr.number);

      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/undo-ship-back`)
        .send({ reason: 'Not collected after all.' })
        .expect(200);
      expect((await trace()).sentBack).toEqual([]);
    });
  });

  describe('the lookup and Recently opened', () => {
    it('finds a return by either number with its status and supplier, only for a reader with orders.view', async () => {
      const w = await world('alpha');
      const sr = await raise(w, {
        orderId: w.order.id,
        supplierReturnNumber: 'RMA-PX-77',
        lines: [vitaminLine(w, '6')],
      });

      const lookup = async (q: string, agent = w.org.agent) =>
        body<{
          groups: {
            kind: string;
            results: {
              id: string;
              title: string;
              detail: string;
              status: string;
            }[];
          }[];
        }>(await agent.get(`/v1/lookup?q=${encodeURIComponent(q)}`).expect(200))
          .groups;

      const byNumber = await lookup(sr.number);
      expect(byNumber[0].kind).toBe('supplierReturn');
      expect(byNumber[0].results).toEqual([
        expect.objectContaining({
          id: sr.id,
          title: sr.number,
          detail: 'Pacific Extracts',
          status: 'open',
        }),
      ]);
      const byTheirs = await lookup('PX-77');
      expect(
        byTheirs.find((group) => group.kind === 'supplierReturn')?.results,
      ).toEqual([expect.objectContaining({ id: sr.id })]);

      await customRole(app, w.org.organizationId, 'Stock only', [
        'stock.view',
        'products.view',
      ]);
      const stock = await addMember(
        app,
        w.org,
        'stock@alpha.example.com',
        'Stock only',
      );
      expect(
        (await lookup(sr.number, stock)).some(
          (group) => group.kind === 'supplierReturn',
        ),
      ).toBe(false);
    });

    it('remembers a return opened, named by its number and supplier, for whoever may still see it', async () => {
      const w = await world('alpha');
      const sr = await raise(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '6')],
      });

      await w.org.agent
        .post('/v1/recent')
        .send({ kind: 'supplierReturn', id: sr.id })
        .expect(204);
      const { recent } = body<{
        recent: { kind: string; id: string; title: string; detail: string }[];
      }>(await w.org.agent.get('/v1/recent').expect(200));
      expect(recent[0]).toMatchObject({
        kind: 'supplierReturn',
        id: sr.id,
        title: sr.number,
        detail: 'Pacific Extracts',
      });

      await customRole(app, w.org.organizationId, 'Stock only', ['stock.view']);
      const stock = await addMember(
        app,
        w.org,
        'stock@alpha.example.com',
        'Stock only',
      );
      await stock
        .post('/v1/recent')
        .send({ kind: 'supplierReturn', id: sr.id })
        .expect(403);
    });
  });

  describe('the Activity log and the purchase’s History', () => {
    it('words a line’s reason and answer wanted in the reader’s language, leaves a field sent empty out, and holds only the supplier’s number where only it changed', async () => {
      const w = await world('alpha');
      const sr = await raise(w, {
        orderId: w.order.id,
        lines: [vitaminLine(w, '12')],
      });
      // The edit dialog sends every field it shows: the same line, its
      // keys in another order and its quantity as kept, beside the one
      // field that moved.
      await w.org.agent
        .patch(`/v1/supplier-returns/${sr.id}`)
        .send({
          supplierReturnNumber: 'R-1',
          lines: [
            {
              answerWanted: 'credit',
              reason: 'damaged',
              quantity: '12.0000',
              variantId: w.vitamin,
            },
          ],
        })
        .expect(204);
      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/ship-back`)
        .send({ carrier: 'Purolator', collectedBy: '' })
        .expect(200);

      const entries = body<{ entries: AuditEntry[] }>(
        await w.org.agent
          .get(`/v1/audit?resourceId=${sr.id}`)
          .set('Accept-Language', 'zh-Hans')
          .expect(200),
      ).entries;
      const of = (action: string) =>
        entries.find((entry) => entry.action === action)!;

      const raised = of('supplier_return.created').details.find(
        (detail) => detail.field === '明细行',
      )!;
      expect(raised.value?.text).toContain('原因 损坏');
      expect(raised.value?.text).toContain('退款');
      expect(raised.value?.text).not.toContain('damaged');
      expect(raised.value?.text).not.toContain('credit');

      expect(
        of('supplier_return.updated').details.map((detail) => detail.field),
      ).toEqual(['供应商退货编号']);
      expect(
        of('supplier_return.shipped_back').details.map(
          (detail) => detail.field,
        ),
      ).not.toContain('取货人');
    });

    it('words each write, its quantities as the page writes them and no reason or note in the payload, and holds them in the purchase’s History', async () => {
      const w = await world('alpha');
      const sr = await raise(w, {
        orderId: w.order.id,
        note: 'Crushed in transit, photos with the carrier.',
        lines: [vitaminLine(w, '12')],
      });
      await w.org.agent
        .patch(`/v1/supplier-returns/${sr.id}`)
        .send({ lines: [vitaminLine(w, '10')], supplierReturnNumber: 'R-9' })
        .expect(204);
      await shipBack(w, sr.id);
      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/undo-ship-back`)
        .send({ reason: 'Shipped the wrong pallet.' })
        .expect(200);
      await shipBack(w, sr.id);
      const { supplierReturn } = body<{
        supplierReturn: { lines: { id: string }[] };
      }>(await w.org.agent.get(`/v1/supplier-returns/${sr.id}`).expect(200));
      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/answer`)
        .send({
          lines: [{ lineId: supplierReturn.lines[0].id, answer: 'credit' }],
          credits: [
            {
              currency: 'CAD',
              kind: 'credit_note',
              reference: 'CN-5531',
              creditDate: '2026-12-17',
              amount: '40.00',
              note: 'Less a restocking fee.',
            },
          ],
        })
        .expect(204);
      await w.org.agent
        .post(`/v1/supplier-returns/${sr.id}/remove-answer`)
        .expect(204);

      const history = async (resourceId: string) =>
        body<{ entries: AuditEntry[] }>(
          await w.org.agent
            .get(`/v1/audit?resourceId=${resourceId}`)
            .set('Accept-Language', 'en')
            .expect(200),
        ).entries;

      const own = await history(sr.id);
      expect(own.map((entry) => entry.action)).toEqual([
        'supplier_return.answer_removed',
        'supplier_return.answered',
        'supplier_return.shipped_back',
        'supplier_return.ship_back_undone',
        'supplier_return.shipped_back',
        'supplier_return.updated',
        'supplier_return.created',
      ]);
      for (const entry of own) {
        expect(entry.actionName).not.toBe(entry.action);
        const kept = JSON.stringify(entry.payload);
        expect(kept).not.toContain('Shipped the wrong pallet');
        expect(kept).not.toContain('Crushed in transit');
        expect(kept).not.toContain('restocking fee');
      }

      // The change, its lines as the page writes them: 12 became 10.
      const changed = own.find(
        (entry) => entry.action === 'supplier_return.updated',
      )!;
      const lines = changed.details.find((detail) => detail.field === 'Lines')!;
      expect(lines.from?.text).toContain('Quantity 12,');
      expect(lines.from?.text).not.toContain('12.0000');
      expect(lines.value?.text).toContain('Quantity 10,');

      // The purchase's History holds its returns' writes beside its own.
      const purchase = await history(w.order.id);
      const theirs = purchase.filter(
        (entry) => entry.resourceType === 'supplier_return',
      );
      expect(theirs.map((entry) => entry.action)).toEqual(
        own.map((entry) => entry.action),
      );
      expect(
        purchase.some((entry) => entry.action === 'order.line_received'),
      ).toBe(true);

      // Another purchase's History holds none of them.
      const other = await history(w.other.id);
      expect(
        other.some((entry) => entry.resourceType === 'supplier_return'),
      ).toBe(false);
    });
  });
});
