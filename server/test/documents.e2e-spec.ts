import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { documentText } from '../src/core/documents/document-text';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { auditLog, lots, productVariants } from '../src/database/schema';
import { runInTenantContext } from '../src/database/tenant-context';
import { borrowedRecordDocument } from '../src/modules/loans/borrowed-record-document';
import { BorrowedRecordPrintService } from '../src/modules/loans/borrowed-record-print.service';
import { lentRecordDocument } from '../src/modules/loans/lent-record-document';
import {
  type LentRecordPrint,
  LentRecordPrintService,
} from '../src/modules/loans/lent-record-print.service';
import { returnAuthorizationDocument } from '../src/modules/return-authorizations/return-authorization-document';
import type { ReturnAuthorizationPrint } from '../src/modules/return-authorizations/return-authorization-print.service';
import { supplierReturnDocument } from '../src/modules/supplier-returns/supplier-return-document';
import { SupplierReturnPrintService } from '../src/modules/supplier-returns/supplier-return-print.service';
import { todayFor } from './utils/code-facts';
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
import { receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { shippedSale } from './utils/sales';

/**
 * The three documents ADR-071 adds as PDFs: the purchase order, the pro
 * forma invoice and the return authorization; ADR-098's supplier return;
 * and ADR-099's Goods on loan and Borrowed goods. What is on the page is
 * checked by hand (MC-2509 to MC-2511, MC-4405, MC-4608, MC-4636); these
 * hold the routes to their rules: who gets which, what is refused, what
 * is recorded, and each field the paper reads.
 */
describe('Documents as PDF (e2e)', () => {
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

  /** A PDF, as Print opens it or Download PDF saves it. */
  async function pdf(org: Org, path: string, status = 200) {
    return org.agent.get(path).responseType('blob').expect(status);
  }

  function isPdf(res: { body: unknown }) {
    return (res.body as Buffer).toString('latin1').startsWith('%PDF-');
  }

  describe('the purchase order', () => {
    it('draws one with a line not yet priced, to print or download', async () => {
      const org = await registerOrganization(app, 'alpha');
      const supplierId = await createPartner(org.agent, {
        name: 'Pacific Capsule Supply',
        code: 'PCS',
      });
      await createLocation(org.agent, { type: 'site', name: 'Main' });
      const capsules = await createVariant(org.agent, {
        type: 'good',
        name: 'Gelatin capsules',
        variant: { sku: 'GEL-00' },
      });
      const caps = await createVariant(org.agent, {
        type: 'good',
        name: 'Caps',
        variant: { sku: 'CAP-38' },
      });

      const order = body<{ order: { id: string } }>(
        await org.agent
          .post('/v1/orders')
          .send({
            partnerId: supplierId,
            direction: 'purchase',
            lines: [
              {
                variantId: capsules,
                quantityOrdered: '20',
                unitPrice: '45',
                currency: 'CAD',
              },
              // Raised before its price is known (ADR-046).
              { variantId: caps, quantityOrdered: '4000' },
            ],
          })
          .expect(201),
      ).order;

      const shown = await pdf(org, `/v1/orders/${order.id}/pdf`);
      expect(shown.headers['content-type']).toBe('application/pdf');
      expect(shown.headers['content-disposition']).toMatch(
        /^inline; filename="PO-000001\.pdf"/,
      );
      expect(isPdf(shown)).toBe(true);

      const saved = await pdf(org, `/v1/orders/${order.id}/pdf?download=1`);
      expect(saved.headers['content-disposition']).toMatch(/^attachment;/);
    });

    it('refuses a sale, whose document is its pro forma', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shippedSale(org.agent);

      await org.agent.get(`/v1/orders/${s.orderId}/pdf`).expect(400);
    });
  });

  describe('the pro forma invoice', () => {
    async function gst(org: Org) {
      return body<{ taxCode: { id: string } }>(
        await org.agent
          .post('/v1/tax-codes')
          .send({ name: 'GST', components: [{ name: 'GST', rate: '5' }] })
          .expect(201),
      ).taxCode.id;
    }

    it('values a sale as its invoice would, and records each one made', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shippedSale(org.agent);
      const taxCodeId = await gst(org);

      const made = await pdf(
        org,
        `/v1/orders/${s.orderId}/pro-forma?taxCodeId=${taxCodeId}`,
      );
      expect(made.headers['content-disposition']).toMatch(
        /^inline; filename="SO-000001-pro-forma\.pdf"/,
      );
      expect(isPdf(made)).toBe(true);

      const entries = await db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, 'order.pro_forma_made'));
      expect(entries).toHaveLength(1);
      expect(entries[0].resourceId).toBe(s.orderId);
      // 10 and 5 at 12.50 is 187.50; GST of 9.375 rounds to 9.38. The tax
      // code is named as it was then, not left an id (ADR-076).
      expect(entries[0].payload).toEqual({
        total: '196.8800',
        currency: 'CAD',
        taxCodeId: { id: taxCodeId, label: 'GST' },
      });
    });

    it('refuses a purchase, a sample, an unpriced or cancelled sale, and a tax code it cannot use', async () => {
      const org = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await shippedSale(org.agent);
      const theirs = await gst(beta);

      const extra = await createVariant(org.agent, {
        type: 'good',
        name: 'Extra',
        variant: { sku: 'EXTRA' },
      });
      const raise = async (over: Record<string, unknown>, priced = true) =>
        body<{ order: { id: string; number: string } }>(
          await org.agent
            .post('/v1/orders')
            .send({
              partnerId: s.partnerId,
              direction: 'sale',
              lines: [
                {
                  variantId: extra,
                  quantityOrdered: '1',
                  ...(priced ? { unitPrice: '12.5', currency: 'CAD' } : {}),
                },
              ],
              ...over,
            })
            .expect(201),
        ).order;
      // Each priced, so only the rule under test can refuse it.
      const purchase = await raise({ direction: 'purchase' });
      const sample = await raise({ isSample: true });
      const cancelled = await raise({});
      await org.agent
        .patch(`/v1/orders/${cancelled.id}`)
        .send({ status: 'cancelled' })
        .expect(204);
      const unpriced = await raise({}, false);
      const retired = await gst(org);
      await org.agent
        .patch(`/v1/tax-codes/${retired}`)
        .send({ isActive: false })
        .expect(204);

      const refused = async (orderId: string, status: number, query = '') =>
        body<{ message: string }>(
          await org.agent
            .get(`/v1/orders/${orderId}/pro-forma${query}`)
            .expect(status),
        ).message;

      expect(await refused(purchase.id, 400)).toBe(
        'A pro forma is for a sale. A purchase prints as a purchase order.',
      );
      expect(await refused(sample.id, 409)).toBe(
        'A sample has no prices, so it has no pro forma yet',
      );
      expect(await refused(cancelled.id, 409)).toBe(
        `${cancelled.number} is cancelled, so it has no pro forma`,
      );
      expect(await refused(unpriced.id, 409)).toMatch(
        /^Every item needs a price for a pro forma\. EXTRA has none/,
      );
      expect(await refused(s.orderId, 400, `?taxCodeId=${theirs}`)).toBe(
        'No such tax code',
      );
      expect(await refused(s.orderId, 409, `?taxCodeId=${retired}`)).toBe(
        'GST is retired — choose a code still in use',
      );

      // A refusal makes nothing, so it records nothing.
      expect(
        await db
          .select()
          .from(auditLog)
          .where(eq(auditLog.action, 'order.pro_forma_made')),
      ).toHaveLength(0);
    });
  });

  describe('the return authorization', () => {
    it('draws one, and another organization’s not at all', async () => {
      const org = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await shippedSale(org.agent);

      const rma = body<{ returnAuthorization: { id: string } }>(
        await org.agent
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

      const shown = await pdf(org, `/v1/return-authorizations/${rma.id}/pdf`);
      expect(shown.headers['content-disposition']).toMatch(
        /^inline; filename="RMA-000001\.pdf"/,
      );
      expect(isPdf(shown)).toBe(true);

      await beta.agent
        .get(`/v1/return-authorizations/${rma.id}/pdf`)
        .expect(404);
    });

    it('says to send the goods to the label only while it is open', () => {
      const rma: ReturnAuthorizationPrint = {
        number: 'RMA-000001',
        status: 'open',
        createdAt: new Date('2026-10-16T10:00:00Z'),
        orderNumber: 'SO-000001',
        invoiceNumber: null,
        reason: 'Arrived cracked',
        expectsGoods: true,
        note: null,
        language: 'en',
        secondLanguage: null,
        seller: { name: 'Acme', taxNumber: null, address: null },
        customerName: 'Northside Pharmacy',
        customerAddress: null,
        sendBackTo: null,
        lines: [
          {
            sku: 'FOCUS-60CT',
            description: 'Focus capsules',
            secondDescription: null,
            quantity: '2',
            resolution: 'credit',
          },
        ],
        raisedBy: null,
      };
      const english = documentText('en', null, 'CA', 'UTC');
      const words = (over: Partial<ReturnAuthorizationPrint>) =>
        wordsOf(returnAuthorizationDocument({ ...rma, ...over }, english));

      expect(words({})).toContain('the address on the label below');
      expect(words({})).toContain('Cut out and tape to the box');
      // Closed or cancelled, there is no label to point at.
      for (const status of ['closed', 'cancelled'] as const) {
        expect(words({ status })).not.toContain('label below');
        expect(words({ status })).not.toContain('Cut out and tape to the box');
      }
      expect(words({ expectsGoods: false })).toContain(
        'Nothing needs to be sent back.',
      );
    });

    it('punctuates who raised it as each language does', () => {
      const rma: ReturnAuthorizationPrint = {
        number: 'RMA-000001',
        status: 'open',
        createdAt: new Date('2026-10-16T10:00:00Z'),
        orderNumber: 'SO-000001',
        invoiceNumber: null,
        reason: 'Arrived cracked',
        expectsGoods: false,
        note: null,
        language: 'en',
        secondLanguage: null,
        seller: { name: 'Acme', taxNumber: null, address: null },
        customerName: 'Northside Pharmacy',
        customerAddress: null,
        sendBackTo: null,
        lines: [],
        raisedBy: {
          name: 'Bob Zhou',
          jobTitle: 'Purchasing',
          workPhone: '604 555 0142',
        },
      };
      const words = (
        doc: ReturnType<typeof documentText>,
        over: Partial<ReturnAuthorizationPrint> = {},
      ) => wordsOf(returnAuthorizationDocument({ ...rma, ...over }, doc));

      expect(words(documentText('en', null, 'CA', 'UTC'))).toContain(
        'Raised by Bob Zhou, Purchasing · 604 555 0142',
      );
      expect(words(documentText('zh-Hans', null, 'CN', 'UTC'))).toContain(
        '经办人：Bob Zhou，Purchasing · 604 555 0142',
      );
      // Only the parts there are.
      expect(
        words(documentText('en', null, 'CA', 'UTC'), {
          raisedBy: { name: 'Ann Lee', jobTitle: null, workPhone: null },
        }),
      ).toContain('Raised by Ann Lee ');
    });

    it('names only its own lines, so one not returned refuses nothing', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shippedSale(org.agent);
      await org.agent
        .patch('/v1/organization')
        .send({ requiredNameLanguages: ['zh-Hans'] })
        .expect(204);
      await org.agent
        .patch(`/v1/partners/${s.partnerId}`)
        .send({ documentLanguage: 'zh-Hans', documentSecondLanguage: 'en' })
        .expect(204);
      // The capsules have their Chinese name; the scoop, on the same
      // order, has none.
      const [capsules] = await db
        .select({ productId: productVariants.productId })
        .from(productVariants)
        .where(eq(productVariants.sku, 'FOCUS-60CT'));
      await org.agent
        .put(`/v1/products/${capsules.productId}/translations`)
        .send({ translations: [{ locale: 'zh-Hans', name: '专注胶囊' }] })
        .expect(204);

      const raise = async (lineId: string) =>
        body<{ returnAuthorization: { id: string } }>(
          await org.agent
            .post('/v1/return-authorizations')
            .send({
              orderId: s.orderId,
              reason: 'Arrived cracked',
              lines: [{ lineId, quantity: '1', resolution: 'credit' }],
            })
            .expect(201),
        ).returnAuthorization.id;

      const returningCapsules = await raise(s.capsulesLine);
      expect(
        isPdf(
          await pdf(org, `/v1/return-authorizations/${returningCapsules}/pdf`),
        ),
      ).toBe(true);

      // Returned, the scoop needs its name, as an invoice would.
      const returningScoop = await raise(s.scoopLine);
      const refused = await org.agent
        .get(`/v1/return-authorizations/${returningScoop}/pdf`)
        .expect(409);
      expect(body<{ message: string }>(refused).message).toMatch(
        /^SCOOP \(SCOOP\) has no Chinese name/,
      );
    });

    it('prints the pro forma and the RMA in a required language the items are named in, by their own names', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shippedSale(org.agent);
      // Named in Chinese, which the organization requires, with no Chinese
      // name kept (ADR-054, amended for #531).
      await org.agent
        .put('/v1/organization/product-name-language')
        .send({ language: 'zh-Hans', choices: [] })
        .expect(200);
      await org.agent
        .patch('/v1/organization')
        .send({ requiredNameLanguages: ['zh-Hans'] })
        .expect(204);
      await org.agent
        .patch(`/v1/partners/${s.partnerId}`)
        .send({ documentLanguage: 'zh-Hans' })
        .expect(204);

      expect(isPdf(await pdf(org, `/v1/orders/${s.orderId}/pro-forma`))).toBe(
        true,
      );

      const rma = body<{ returnAuthorization: { id: string } }>(
        await org.agent
          .post('/v1/return-authorizations')
          .send({
            orderId: s.orderId,
            reason: 'Arrived cracked',
            lines: [
              { lineId: s.scoopLine, quantity: '1', resolution: 'credit' },
            ],
          })
          .expect(201),
      ).returnAuthorization.id;
      expect(
        isPdf(await pdf(org, `/v1/return-authorizations/${rma}/pdf`)),
      ).toBe(true);
    });
  });

  describe('the supplier return', () => {
    /**
     * Two sites, the goods received at North depot: VITC-100 at 4.20 and
     * ELD-250 by lot at 2.00, one lot's code made here with the
     * supplier's lot beside it, the other typed as the supplier printed
     * it. Raised from the purchase, with the supplier's own number.
     */
    async function raisedReturn(slug: string) {
      const org = await registerOrganization(app, slug);
      const supplier = await createPartner(org.agent, {
        name: 'Pacific Extracts',
      });
      await createLocation(org.agent, { type: 'site', name: 'Main' });
      const north = await createLocation(org.agent, {
        type: 'site',
        name: 'North depot',
      });
      await org.agent
        .put(`/v1/locations/${north}/address`)
        .send({ line1: '42 Depot Road', city: 'Prince George', country: 'CA' })
        .expect(204);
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

      const order = body<{
        order: { id: string; lines: { id: string; variantId: string }[] };
      }>(
        await org.agent
          .post('/v1/orders')
          .send({
            partnerId: supplier,
            direction: 'purchase',
            reference: 'Q-7719',
            lines: [
              {
                variantId: vitamin,
                quantityOrdered: '100',
                unitPrice: '4.20',
                currency: 'CAD',
              },
              {
                variantId: syrup,
                quantityOrdered: '48',
                unitPrice: '2.00',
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
      const receive = (variantId: string, quantity: string, lot?: object) =>
        org.agent
          .post(`/v1/orders/${order.id}/lines/${lineOf(variantId)}/receipts`)
          .send({ toLocationId: north, quantity, ...(lot ? { lot } : {}) })
          .expect(201);
      await receive(vitamin, '100');
      await receive(syrup, '30', {
        makeCode: true,
        supplierLot: 'L2611-A',
        expiresAt: '2027-06-30',
      });
      await receive(syrup, '18', { code: 'ELD-B', expiresAt: '2027-01-15' });

      const lotsOf = await db
        .select({ id: lots.id, code: lots.code })
        .from(lots)
        .where(eq(lots.organizationId, org.organizationId));
      const made = lotsOf.find((lot) => lot.code !== 'ELD-B')!;
      const typed = lotsOf.find((lot) => lot.code === 'ELD-B')!;

      const raise = async (payload: object = {}) =>
        body<{ supplierReturn: { id: string; number: string } }>(
          await org.agent
            .post('/v1/supplier-returns')
            .send({
              orderId: order.id,
              supplierReturnNumber: 'PX-RMA-8821',
              note: 'Seals broken on arrival',
              lines: [
                {
                  variantId: vitamin,
                  quantity: '12',
                  reason: 'damaged',
                  answerWanted: 'credit',
                },
                {
                  variantId: syrup,
                  reason: 'wrong_item',
                  answerWanted: 'replace',
                  lots: [
                    { lotId: made.id, quantity: '4' },
                    { lotId: typed.id, quantity: '2' },
                  ],
                },
              ],
              ...payload,
            })
            .expect(201),
        ).supplierReturn;

      return { org, supplier, vitamin, syrup, made, raise };
    }

    /** The paper as its route reads it, in the organization's context. */
    function printOf(
      org: Awaited<ReturnType<typeof registerOrganization>>,
      id: string,
    ) {
      return runInTenantContext(
        { userId: org.userId, organizationId: org.organizationId },
        () => app.get(SupplierReturnPrintService).read(id),
      );
    }

    it('draws one for whoever may see the return, prices or not, and another organization’s not at all', async () => {
      const { org, raise } = await raisedReturn('alpha');
      const beta = await registerOrganization(app, 'beta');
      const sr = await raise();

      // Orders without their prices, as a Warehouse holder has them.
      await customRole(app, org.organizationId, 'Warehouse', ['orders.view']);
      const warehouse = await addMember(
        app,
        org,
        'warehouse@alpha.example.com',
        'Warehouse',
      );
      const shown = await warehouse
        .get(`/v1/supplier-returns/${sr.id}/pdf`)
        .responseType('blob')
        .expect(200);
      expect(shown.headers['content-type']).toBe('application/pdf');
      expect(shown.headers['content-disposition']).toMatch(
        /^inline; filename="SR-000001\.pdf"/,
      );
      expect(isPdf(shown)).toBe(true);
      const saved = await pdf(
        org,
        `/v1/supplier-returns/${sr.id}/pdf?download=1`,
      );
      expect(saved.headers['content-disposition']).toMatch(/^attachment;/);

      // Without orders.view, refused; another organization's, not found.
      await customRole(app, org.organizationId, 'Returns desk', [
        'return_authorizations.view',
      ]);
      const desk = await addMember(
        app,
        org,
        'desk@alpha.example.com',
        'Returns desk',
      );
      await desk.get(`/v1/supplier-returns/${sr.id}/pdf`).expect(403);
      await beta.agent.get(`/v1/supplier-returns/${sr.id}/pdf`).expect(404);
    });

    it('prints each field and no price, while open, once shipped back from its site, and as open again after an undo, from no site it left before', async () => {
      const { org, made, raise } = await raisedReturn('alpha');
      const sr = await raise();
      const english = documentText('en', null, 'CA', 'UTC');
      const words = async () =>
        wordsOf(supplierReturnDocument(await printOf(org, sr.id), english));

      const open = await printOf(org, sr.id);
      const opened = await words();
      for (const field of [
        'Supplier return',
        'SR-000001',
        `Date ${english.dayOf(open.createdAt)}`,
        'Supplier’s return number PX-RMA-8821',
        'Purchase order PO-000001',
        'Supplier’s reference Q-7719',
        'FROM',
        open.seller.name,
        'TO',
        'Pacific Extracts',
        'Vitamin C',
        'VITC-100',
        'Elderberry syrup',
        'ELD-250',
        made.code,
        'L2611-A',
        english.day('2027-06-30'),
        'ELD-B',
        english.day('2027-01-15'),
        '12 each',
        '4 each',
        '2 each',
        'Damaged',
        'Wrong item',
        // Each line's answer wanted, beside its reason.
        'Credit',
        'Note: Seals broken on arrival',
        'COLLECTED BY',
        'Name in print',
        'Signature',
      ]) {
        expect(opened, field).toContain(field);
      }
      // A row for each lot, the untracked item's with none.
      expect(
        open.lines.map((line) => [
          line.sku,
          line.lotCode,
          line.supplierLot,
          line.quantity,
        ]),
      ).toEqual([
        ['ELD-250', 'ELD-B', null, '2.0000'],
        ['ELD-250', made.code, 'L2611-A', '4.0000'],
        ['VITC-100', null, null, '12.0000'],
      ]);
      // Open, it is packed before it leaves: no carrier yet, and with two
      // sites and nothing gone, no site is guessed.
      expect(opened).not.toContain('Carrier');
      expect(opened).not.toContain('North depot');
      // No price, no amount, nowhere: not in the read, not on the paper.
      // The price only as a JSON value ("4.20"), never inside a time such
      // as 02:55:04.208Z.
      expect(JSON.stringify(open)).not.toMatch(
        /unitPrice|currency|amount|"4\.2/i,
      );
      expect(opened).not.toMatch(/\$|CAD|4\.20/);

      await org.agent
        .post(`/v1/supplier-returns/${sr.id}/ship-back`)
        .send({
          carrier: 'Purolator',
          trackingNumber: '3312 8840 119',
          collectedBy: 'R. Singh',
        })
        .expect(200);
      const sent = await words();
      expect(sent).toContain('Carrier: Purolator');
      // The name typed at Ship back, on the signing block's line.
      expect(sent).toContain('R. Singh');
      expect(sent).toContain('Tracking: 3312 8840 119');
      // From the site its goods left, at that site's address.
      expect(sent).toContain('North depot');
      expect(sent).toContain('42 Depot Road');
      expect(sent).not.toContain('VOID');

      await org.agent
        .post(`/v1/supplier-returns/${sr.id}/undo-ship-back`)
        .send({ reason: 'Recorded a day early' })
        .expect(200);
      // Open again, it is the paper that goes with the next ship back: no
      // stamp, the signing block, and no site its undone ship back left
      // from.
      const undone = await words();
      expect(undone).not.toContain('VOID');
      expect(undone).not.toContain('Recorded a day early');
      expect(undone).toContain('COLLECTED BY');
      expect(undone).not.toContain('North depot');

      // Cancelled, it says so, and nothing is to be signed for.
      const other = await raise({ supplierReturnNumber: undefined });
      // With no supplier's return number, the paper says none was given.
      expect(
        wordsOf(supplierReturnDocument(await printOf(org, other.id), english)),
      ).toContain('No supplier’s return number given');
      await org.agent
        .post(`/v1/supplier-returns/${other.id}/cancel`)
        .expect(204);
      const cancelled = wordsOf(
        supplierReturnDocument(await printOf(org, other.id), english),
      );
      expect(cancelled).toContain(
        'CANCELLED — nothing goes back on this return',
      );
      expect(cancelled).not.toContain('COLLECTED BY');
      expect(cancelled).not.toContain('Supplier’s return number');
      expect(cancelled).not.toContain('No supplier’s return number given');
    });

    it('prints in the supplier’s two languages, its items named in each, and refuses one a required name is missing for', async () => {
      const { org, supplier, vitamin, syrup, raise } =
        await raisedReturn('alpha');
      await org.agent
        .patch(`/v1/partners/${supplier}`)
        .send({ documentLanguage: 'zh-Hans', documentSecondLanguage: 'en' })
        .expect(204);
      const productOf = async (variantId: string) =>
        (
          await db
            .select({ productId: productVariants.productId })
            .from(productVariants)
            .where(eq(productVariants.id, variantId))
        )[0].productId;
      await org.agent
        .put(`/v1/products/${await productOf(vitamin)}/translations`)
        .send({ translations: [{ locale: 'zh-Hans', name: '维生素C' }] })
        .expect(204);
      const sr = await raise();

      const print = await printOf(org, sr.id);
      expect([print.language, print.secondLanguage]).toEqual(['zh-Hans', 'en']);
      expect(
        print.lines
          .filter((line) => line.sku === 'VITC-100')
          .map((line) => [line.description, line.secondDescription]),
      ).toEqual([['维生素C', 'Vitamin C']]);
      const words = wordsOf(
        supplierReturnDocument(
          print,
          documentText(print.language, print.secondLanguage, 'CA', 'UTC'),
        ),
      );
      // The day once, as both read it.
      expect(words).toContain('2027-06-30');
      expect(words).not.toMatch(/2027年/);

      // Required in Chinese, the syrup has no Chinese name: refused, as
      // the purchase order is, with the way to the item (ADR-054).
      await org.agent
        .patch('/v1/organization')
        .send({ requiredNameLanguages: ['zh-Hans'] })
        .expect(204);
      const refused = await org.agent
        .get(`/v1/supplier-returns/${sr.id}/pdf`)
        .expect(409);
      expect(
        body<{ code: string; details: { productId: string } }>(refused),
      ).toMatchObject({
        code: 'item_name_missing',
        details: { productId: await productOf(syrup) },
      });
    });
  });

  describe('Goods on loan', () => {
    /** The day `days` after a YYYY-MM-DD day. */
    function dayFrom(day: string, days: number): string {
      const date = new Date(`${day}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + days);
      return date.toISOString().slice(0, 10);
    }

    /**
     * Acme Retail at its address; two sites, the goods at North depot's
     * Shelf A: Vitamin C by lot, VC-0402, and a display stand without
     * lots. A record raised for Acme, for a show, with their reference, a
     * contact and a note.
     */
    async function lentWorld(slug: string) {
      const org = await registerOrganization(app, slug);
      const acme = await createPartner(org.agent, { name: 'Acme Retail' });
      await org.agent
        .post(`/v1/partners/${acme}/addresses`)
        .send({
          line1: '88 Harbour Road',
          city: 'Richmond',
          region: 'BC',
          postalCode: 'V6X 1A1',
          country: 'CA',
        })
        .expect(201);
      await createLocation(org.agent, { type: 'site', name: 'Main' });
      const north = await createLocation(org.agent, {
        type: 'site',
        name: 'North depot',
      });
      await org.agent
        .put(`/v1/locations/${north}/address`)
        .send({ line1: '42 Depot Road', city: 'Prince George', country: 'CA' })
        .expect(204);
      const shelf = await createLocation(org.agent, {
        type: 'shelf',
        name: 'Shelf A',
        parentId: north,
      });
      const vitamin = await createVariant(org.agent, {
        type: 'good',
        name: 'Vitamin C',
        variant: { sku: 'VITC-100', unitOfMeasure: 'each', tracksLots: true },
      });
      const stand = await createVariant(org.agent, {
        type: 'good',
        name: 'Display stand',
        variant: { sku: 'STAND-01', unitOfMeasure: 'each' },
      });
      const today = await todayFor(db, org.organizationId);
      const expires = dayFrom(today, 400);
      await receive(org.agent, vitamin, shelf, '20', {
        code: 'VC-0402',
        expiresAt: expires,
      });
      await receive(org.agent, stand, shelf, '3');

      const raise = async (payload: object = {}) =>
        body<{ lentRecord: { id: string; number: string } }>(
          await org.agent
            .post('/v1/lent-records')
            .send({
              partnerId: acme,
              purpose: 'show',
              contact: 'Li Wei · 604-555-0142',
              expectedBack: dayFrom(today, 10),
              theirReference: 'REP-4471',
              note: 'Bring back the case too',
              lines: [
                { variantId: vitamin, quantity: '12' },
                { variantId: stand, quantity: '1' },
              ],
              ...payload,
            })
            .expect(201),
        ).lentRecord;

      return { org, acme, north, shelf, vitamin, stand, today, expires, raise };
    }

    /** The paper as its route reads it, in the organization's context. */
    function printOf(org: Org, id: string) {
      return runInTenantContext(
        { userId: org.userId, organizationId: org.organizationId },
        () => app.get(LentRecordPrintService).read(id),
      );
    }

    it('draws one for whoever may see the record, and another organization’s not at all (R9, A3)', async () => {
      const { org, raise } = await lentWorld('alpha');
      const beta = await registerOrganization(app, 'beta');
      const record = await raise();

      // Stock seen, and nothing else: no price is on it to hide.
      await customRole(app, org.organizationId, 'Stock viewer', ['stock.view']);
      const viewer = await addMember(
        app,
        org,
        'viewer@alpha.example.com',
        'Stock viewer',
      );
      const shown = await viewer
        .get(`/v1/lent-records/${record.id}/pdf`)
        .responseType('blob')
        .expect(200);
      expect(shown.headers['content-type']).toBe('application/pdf');
      expect(shown.headers['content-disposition']).toMatch(
        /^inline; filename="LN-000001\.pdf"/,
      );
      expect(isPdf(shown)).toBe(true);
      const saved = await pdf(
        org,
        `/v1/lent-records/${record.id}/pdf?download=1`,
      );
      expect(saved.headers['content-disposition']).toMatch(/^attachment;/);

      // Without stock.view, refused; another organization's, not found.
      await customRole(app, org.organizationId, 'Sales desk', ['orders.view']);
      const desk = await addMember(
        app,
        org,
        'desk@alpha.example.com',
        'Sales desk',
      );
      await desk.get(`/v1/lent-records/${record.id}/pdf`).expect(403);
      await beta.agent.get(`/v1/lent-records/${record.id}/pdf`).expect(404);
    });

    it('prints each field and no price: items alone before hand-over, their lots after, Back and Still with you once anything is back or closed, Sold beside them once the partner buys some (CQ6a), and a cancelled one as cancelled (R9, E5)', async () => {
      const { org, north, shelf, today, expires, raise } =
        await lentWorld('alpha');
      const record = await raise();
      const english = documentText('en', null, 'CA', 'UTC');
      const words = async (id = record.id) =>
        wordsOf(lentRecordDocument(await printOf(org, id), english));

      // To hand over: the items and how many, no lot yet, from no site
      // guessed among two.
      const raised = await printOf(org, record.id);
      const before = await words();
      for (const field of [
        'Goods on loan',
        'LN-000001',
        `Date ${english.dayOf(raised.createdAt)}`,
        'Your reference REP-4471',
        'FROM',
        raised.seller.name,
        'HELD BY',
        'Acme Retail',
        '88 Harbour Road',
        'Richmond, BC, V6X 1A1',
        'Li Wei · 604-555-0142',
        'WHY',
        'For a show',
        'EXPECTED BACK',
        english.day(dayFrom(today, 10)),
        'Vitamin C',
        'VITC-100',
        'Display stand',
        'STAND-01',
        'Quantity',
        '12 each',
        '1 each',
        'Note: Bring back the case too',
        `These goods remain the property of ${raised.seller.name}. They are lent, not sold, and are to be given back by the day above.`,
        'HANDED OVER BY',
        'RECEIVED BY',
        'Name in print',
        'Signature',
      ]) {
        expect(before, field).toContain(field);
      }
      expect(
        raised.lines.map((line) => [line.sku, line.lotCode, line.quantity]),
      ).toEqual([
        ['STAND-01', null, '1.0000'],
        ['VITC-100', null, '12.0000'],
      ]);
      expect(before).not.toContain('VC-0402');
      expect(before).not.toContain('Still with you');
      expect(before).not.toContain('North depot');
      // No price, no value, nowhere: not in the read, not on the paper.
      expect(JSON.stringify(raised)).not.toMatch(
        /price|currency|amount|value/i,
      );
      expect(before).not.toMatch(/\$|CAD/);

      // Handed over: each lot with its expiry and how many left, from the
      // site the goods left, the name typed at Hand over on its line.
      await org.agent
        .post(`/v1/lent-records/${record.id}/hand-over`)
        .send({ fromLocationId: north, receivedBy: 'W. Li' })
        .expect(204);
      const lent = await printOf(org, record.id);
      const after = await words();
      for (const field of [
        'Lent',
        'VC-0402',
        english.day(expires),
        '12 each',
        'North depot',
        '42 Depot Road',
        'W. Li',
      ]) {
        expect(after, field).toContain(field);
      }
      expect(after).not.toContain('Still with you');
      expect(
        lent.lines.map((line) => [
          line.sku,
          line.lotCode,
          line.quantity,
          line.back,
          line.stillWithThem,
        ]),
      ).toEqual([
        ['STAND-01', null, '1.0000', '0.0000', '1.0000'],
        ['VITC-100', 'VC-0402', '12.0000', '0.0000', '12.0000'],
      ]);
      expect(lent.settledInPart).toBe(false);

      // 8 back, and the stand handed out at the show: the holder's
      // statement, the stand neither back nor still with them.
      const lines = body<{
        lentRecord: {
          lines: { id: string; sku: string; lots: { lotId: string }[] }[];
        };
      }>(await org.agent.get(`/v1/lent-records/${record.id}`).expect(200))
        .lentRecord.lines;
      const lineOf = (sku: string) => lines.find((line) => line.sku === sku)!;
      await org.agent
        .post(`/v1/lent-records/${record.id}/take-back`)
        .send({
          piles: [
            {
              lineId: lineOf('VITC-100').id,
              lotId: lineOf('VITC-100').lots[0].lotId,
              quantity: '8',
              condition: 'good',
              toLocationId: shelf,
            },
          ],
        })
        .expect(204);
      await org.agent
        .post(`/v1/lent-records/${record.id}/close`)
        .send({
          piles: [
            {
              lineId: lineOf('STAND-01').id,
              quantity: '1',
              outcome: 'handed_out',
            },
          ],
        })
        .expect(204);
      const settled = await printOf(org, record.id);
      const statement = await words();
      expect(statement).toContain('Back');
      expect(statement).toContain('Still with you');
      expect(
        settled.lines.map((line) => [
          line.sku,
          line.quantity,
          line.back,
          line.stillWithThem,
        ]),
      ).toEqual([
        ['STAND-01', '1.0000', '0.0000', '0.0000'],
        ['VITC-100', '12.0000', '8.0000', '4.0000'],
      ]);
      expect(settled.settledInPart).toBe(true);
      expect(settled.anySold).toBe(false);
      expect(statement).not.toContain('Sold');

      // Acme buys 3 of the 4 still with it (CQ6a): Sold beside Back, Still
      // with you less all three.
      await org.agent
        .patch('/v1/organization')
        .send({ baseCurrency: 'CAD' })
        .expect(204);
      await org.agent
        .post(`/v1/lent-records/${record.id}/report-sold`)
        .send({
          soldThrough: today,
          lines: [
            {
              lineId: lineOf('VITC-100').id,
              quantity: '3',
              unitPrice: '5.50',
              currency: 'CAD',
            },
          ],
        })
        .expect(201);
      const bought = await printOf(org, record.id);
      const withSold = await words();
      expect(withSold).toContain('Sold');
      expect(withSold).not.toMatch(/\$|CAD|5\.50/);
      expect(bought.anySold).toBe(true);
      expect(
        bought.lines.map((line) => [
          line.sku,
          line.quantity,
          line.sold,
          line.back,
          line.stillWithThem,
        ]),
      ).toEqual([
        ['STAND-01', '1.0000', '0.0000', '0.0000', '0.0000'],
        ['VITC-100', '12.0000', '3.0000', '8.0000', '1.0000'],
      ]);

      // Cancelled, it says so, and nothing is to be signed for.
      const other = await raise();
      await org.agent.post(`/v1/lent-records/${other.id}/cancel`).expect(204);
      const cancelled = await words(other.id);
      expect(cancelled).toContain('CANCELLED — nothing is lent on this record');
      expect(cancelled).not.toContain('RECEIVED BY');
      expect(cancelled).not.toContain('These goods remain the property');
    });

    it('prints in the holder’s two languages, its items named in each, our own people’s in the organization’s, and refuses one a required name is missing for (R9, ADR-054)', async () => {
      const { org, acme, vitamin, raise } = await lentWorld('alpha');
      await org.agent
        .patch(`/v1/partners/${acme}`)
        .send({ documentLanguage: 'zh-Hans', documentSecondLanguage: 'en' })
        .expect(204);
      await org.agent
        .patch('/v1/organization')
        .send({ documentLanguage: 'fr-CA' })
        .expect(204);
      const productOf = async (variantId: string) =>
        (
          await db
            .select({ productId: productVariants.productId })
            .from(productVariants)
            .where(eq(productVariants.id, variantId))
        )[0].productId;
      await org.agent
        .put(`/v1/products/${await productOf(vitamin)}/translations`)
        .send({ translations: [{ locale: 'zh-Hans', name: '维生素C' }] })
        .expect(204);
      const record = await raise();

      const print = await printOf(org, record.id);
      expect([print.language, print.secondLanguage]).toEqual(['zh-Hans', 'en']);
      expect(
        print.lines
          .filter((line) => line.sku === 'VITC-100')
          .map((line) => [line.description, line.secondDescription]),
      ).toEqual([['维生素C', 'Vitamin C']]);
      const words = wordsOf(
        lentRecordDocument(
          print,
          documentText(print.language, print.secondLanguage, 'CA', 'UTC'),
        ),
      );
      expect(words).toContain('借出单 / Goods on loan');
      // The day once, as both read it.
      expect(words).toContain(print.expectedBack);
      expect(words).not.toMatch(/\d{4}年/);

      // Our own people hold it: the organization's languages, their words.
      const ours = await raise({
        partnerId: undefined,
        whoAndWhere: 'Maria, sales car',
        theirReference: undefined,
      });
      const own = await printOf(org, ours.id);
      expect([own.language, own.secondLanguage]).toEqual(['fr-CA', null]);
      expect(own.holderName).toBeNull();
      expect(own.holderAddress).toBeNull();
      expect(
        wordsOf(
          lentRecordDocument(own, documentText('fr-CA', null, 'CA', 'UTC')),
        ),
      ).toContain('Maria, sales car');

      // Required in Chinese, the stand has no Chinese name: refused, as
      // the purchase order is, with the way to the item (ADR-054).
      await org.agent
        .patch('/v1/organization')
        .send({ requiredNameLanguages: ['zh-Hans'] })
        .expect(204);
      const refused = await org.agent
        .get(`/v1/lent-records/${record.id}/pdf`)
        .expect(409);
      expect(body<{ code: string }>(refused).code).toBe('item_name_missing');
    });

    /**
     * A consignment record's paper, Goods on consignment (ADR-099,
     * amended, R10, CE3): the same record for Acme, a store, raised with
     * no why, its day the next report due.
     */
    describe('Goods on consignment', () => {
      const consign = (raise: (payload?: object) => Promise<{ id: string }>) =>
        raise({ kind: 'consignment', purpose: undefined });

      it('prints each field and no price: no why and the next report due, items before hand-over, their lots Sent after, and once anything is sold or back the store’s statement as of today, Sold beside Back, with a third block for the store; a cancelled one as cancelled (R10, CE3)', async () => {
        const { org, north, shelf, today, expires, raise } =
          await lentWorld('alpha');
        await org.agent
          .patch('/v1/organization')
          .send({ baseCurrency: 'CAD' })
          .expect(204);
        const record = await consign(raise);
        const english = documentText('en', null, 'CA', 'UTC');
        const words = async (id = record.id) =>
          wordsOf(lentRecordDocument(await printOf(org, id), english));
        const figures = (print: LentRecordPrint) =>
          print.lines.map((line) => [
            line.sku,
            line.quantity,
            line.sold,
            line.back,
            line.stillWithThem,
          ]);

        // To hand over: the items and how many, the next report due where
        // a loan has why and the day expected back.
        const raised = await printOf(org, record.id);
        expect([raised.number, raised.kind, raised.purpose]).toEqual([
          'CSG-000001',
          'consignment',
          null,
        ]);
        const before = await words();
        for (const field of [
          'Goods on consignment',
          'CSG-000001',
          `Date ${english.dayOf(raised.createdAt)}`,
          'Your reference REP-4471',
          'FROM',
          raised.seller.name,
          'HELD BY',
          'Acme Retail',
          '88 Harbour Road',
          'Li Wei · 604-555-0142',
          'NEXT REPORT DUE',
          english.day(dayFrom(today, 10)),
          'Vitamin C',
          'VITC-100',
          'Display stand',
          'STAND-01',
          'Quantity',
          '12 each',
          '1 each',
          'Note: Bring back the case too',
          `These goods remain the property of ${raised.seller.name} until sold.`,
          'HANDED OVER BY',
          'RECEIVED BY',
        ]) {
          expect(before, field).toContain(field);
        }
        for (const field of [
          'Goods on loan',
          'WHY',
          'EXPECTED BACK',
          'They are lent',
          'VC-0402',
          'Sent',
          'Sold',
          'Still with you',
          'As of',
          'CONFIRMED BY THE STORE',
        ]) {
          expect(before, field).not.toContain(field);
        }
        expect(JSON.stringify(raised)).not.toMatch(
          /price|currency|amount|value/i,
        );

        // Handed over: each lot that left, Sent, and no statement yet.
        await org.agent
          .post(`/v1/lent-records/${record.id}/hand-over`)
          .send({ fromLocationId: north, receivedBy: 'W. Li' })
          .expect(204);
        const sent = await printOf(org, record.id);
        const after = await words();
        for (const field of [
          'Sent',
          'VC-0402',
          english.day(expires),
          '12 each',
          'North depot',
          '42 Depot Road',
          'W. Li',
        ]) {
          expect(after, field).toContain(field);
        }
        for (const field of [
          'Lent',
          'Sold',
          'Still with you',
          'As of',
          'CONFIRMED BY THE STORE',
        ]) {
          expect(after, field).not.toContain(field);
        }
        expect(figures(sent)).toEqual([
          ['STAND-01', '1.0000', '0.0000', '0.0000', '1.0000'],
          ['VITC-100', '12.0000', '0.0000', '0.0000', '12.0000'],
        ]);
        expect(sent.settledInPart).toBe(false);

        // 5 reported sold: the store's statement, as of today, with the
        // three blocks to sign, and still no price.
        const lines = body<{
          lentRecord: {
            lines: { id: string; sku: string; lots: { lotId: string }[] }[];
          };
        }>(await org.agent.get(`/v1/lent-records/${record.id}`).expect(200))
          .lentRecord.lines;
        const vitamin = lines.find((line) => line.sku === 'VITC-100')!;
        await org.agent
          .post(`/v1/lent-records/${record.id}/report-sold`)
          .send({
            soldThrough: today,
            lines: [
              {
                lineId: vitamin.id,
                quantity: '5',
                unitPrice: '5.50',
                currency: 'CAD',
              },
            ],
          })
          .expect(201);
        const reported = await printOf(org, record.id);
        const statement = await words();
        for (const field of [
          'Sent',
          'Sold',
          'Back',
          'Still with you',
          `As of ${english.day(today)}`,
          'CONFIRMED BY THE STORE',
        ]) {
          expect(statement, field).toContain(field);
        }
        expect(statement.split('Name in print')).toHaveLength(4);
        expect(statement).not.toMatch(/\$|CAD|5\.50/);
        expect(reported.asOf).toBe(today);
        expect(reported.settledInPart).toBe(true);
        expect(figures(reported)).toEqual([
          ['STAND-01', '1.0000', '0.0000', '0.0000', '1.0000'],
          ['VITC-100', '12.0000', '5.0000', '0.0000', '7.0000'],
        ]);

        // 2 taken back: Back beside Sold, Still with you less both.
        await org.agent
          .post(`/v1/lent-records/${record.id}/take-back`)
          .send({
            piles: [
              {
                lineId: vitamin.id,
                lotId: vitamin.lots[0].lotId,
                quantity: '2',
                condition: 'good',
                toLocationId: shelf,
              },
            ],
          })
          .expect(204);
        expect(figures(await printOf(org, record.id))).toEqual([
          ['STAND-01', '1.0000', '0.0000', '0.0000', '1.0000'],
          ['VITC-100', '12.0000', '5.0000', '2.0000', '5.0000'],
        ]);

        // Cancelled, it says so in its own words, nothing to sign for.
        const other = await consign(raise);
        await org.agent.post(`/v1/lent-records/${other.id}/cancel`).expect(204);
        const cancelled = await words(other.id);
        expect(cancelled).toContain(
          'CANCELLED — nothing is on consignment on this record',
        );
        expect(cancelled).not.toContain('RECEIVED BY');
        expect(cancelled).not.toContain('These goods remain the property');
      });

      it('prints in the store’s two languages, and answers a refused link with the readable page back to the record (R10, ADR-054)', async () => {
        const { org, acme, raise } = await lentWorld('alpha');
        await org.agent
          .patch(`/v1/partners/${acme}`)
          .send({ documentLanguage: 'zh-Hans', documentSecondLanguage: 'en' })
          .expect(204);
        const record = await consign(raise);

        const print = await printOf(org, record.id);
        const words = wordsOf(
          lentRecordDocument(
            print,
            documentText(print.language, print.secondLanguage, 'CA', 'UTC'),
          ),
        );
        expect(words).toContain('寄售单 / Goods on consignment');
        expect(words).toContain('下次对账日 / NEXT REPORT DUE');
        expect(words).toContain(print.expectedBack);
        expect(words).not.toMatch(/\d{4}年/);

        // An item with no Chinese name where one is required: the link
        // opened in the browser reads a page, its way back the record.
        await org.agent
          .patch('/v1/organization')
          .send({ requiredNameLanguages: ['zh-Hans'] })
          .expect(204);
        const refused = await org.agent
          .get(`/v1/lent-records/${record.id}/pdf`)
          .set({ 'Sec-Fetch-Mode': 'navigate' })
          .expect(409);
        expect(refused.headers['content-type']).toBe(
          'text/html; charset=utf-8',
        );
        expect(refused.text).toContain(
          `href="${process.env.CLIENT_URL ?? ''}/lent-records/${record.id}"`,
        );
      });
    });
  });
  describe('Borrowed goods', () => {
    /** The day `days` after a YYYY-MM-DD day. */
    function dayFrom(day: string, days: number): string {
      const date = new Date(`${day}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() + days);
      return date.toISOString().slice(0, 10);
    }

    /**
     * Pacific Labs at its address; two sites, North depot's Lab bench
     * where the goods are kept. A record from Pacific Labs, to use: a
     * Vitamin C of ours by its lot, and an analyser in words by its
     * serial; their reference, a contact, the condition and a note.
     */
    async function borrowedWorld(slug: string) {
      const org = await registerOrganization(app, slug);
      const labs = await createPartner(org.agent, { name: 'Pacific Labs' });
      await org.agent
        .post(`/v1/partners/${labs}/addresses`)
        .send({
          line1: '7 Quay Street',
          city: 'Victoria',
          region: 'BC',
          postalCode: 'V8W 1B2',
          country: 'CA',
        })
        .expect(201);
      await createLocation(org.agent, { type: 'site', name: 'Main' });
      const north = await createLocation(org.agent, {
        type: 'site',
        name: 'North depot',
      });
      await org.agent
        .put(`/v1/locations/${north}/address`)
        .send({ line1: '42 Depot Road', city: 'Prince George', country: 'CA' })
        .expect(204);
      const bench = await createLocation(org.agent, {
        type: 'zone',
        name: 'Lab bench',
        parentId: north,
      });
      const vitamin = await createVariant(org.agent, {
        type: 'good',
        name: 'Vitamin C',
        variant: { sku: 'VITC-100', unitOfMeasure: 'each' },
      });
      const today = await todayFor(db, org.organizationId);

      const record = async (payload: object = {}) =>
        body<{
          borrowedRecord: {
            id: string;
            number: string;
            lines: { id: string; sku: string | null }[];
          };
        }>(
          await org.agent
            .post('/v1/borrowed-records')
            .send({
              partnerId: labs,
              purpose: 'to_use',
              contact: 'Dr. Chen · 604-555-0177',
              giveBackBy: dayFrom(today, 10),
              theirReference: 'Loan 7731',
              conditionOnArrival: 'Good, with its case and power cord',
              note: 'Calibrate before it goes back',
              lines: [
                {
                  variantId: vitamin,
                  lotOrSerial: 'L-5520',
                  quantity: '6',
                  locationId: bench,
                },
                {
                  description: 'Moisture analyser, model MA-50',
                  lotOrSerial: 'SN 48-2231',
                  quantity: '1',
                  locationId: bench,
                },
              ],
              ...payload,
            })
            .expect(201),
        ).borrowedRecord;

      return { org, labs, vitamin, today, record };
    }

    /** The paper as its route reads it, in the organization's context. */
    function printOf(org: Org, id: string) {
      return runInTenantContext(
        { userId: org.userId, organizationId: org.organizationId },
        () => app.get(BorrowedRecordPrintService).read(id),
      );
    }

    it('draws one for whoever may see the record, and another organization’s not at all (R14, A3)', async () => {
      const { org, record } = await borrowedWorld('alpha');
      const beta = await registerOrganization(app, 'beta');
      const borrowed = await record();

      // Stock seen, and nothing else: no price is on it to hide.
      await customRole(app, org.organizationId, 'Stock viewer', ['stock.view']);
      const viewer = await addMember(
        app,
        org,
        'viewer@alpha.example.com',
        'Stock viewer',
      );
      const shown = await viewer
        .get(`/v1/borrowed-records/${borrowed.id}/pdf`)
        .responseType('blob')
        .expect(200);
      expect(shown.headers['content-type']).toBe('application/pdf');
      expect(shown.headers['content-disposition']).toMatch(
        /^inline; filename="BW-000001\.pdf"/,
      );
      expect(isPdf(shown)).toBe(true);
      const saved = await pdf(
        org,
        `/v1/borrowed-records/${borrowed.id}/pdf?download=1`,
      );
      expect(saved.headers['content-disposition']).toMatch(/^attachment;/);

      // Without stock.view, refused; another organization's, not found.
      await customRole(app, org.organizationId, 'Sales desk', ['orders.view']);
      const desk = await addMember(
        app,
        org,
        'desk@alpha.example.com',
        'Sales desk',
      );
      await desk.get(`/v1/borrowed-records/${borrowed.id}/pdf`).expect(403);
      await beta.agent
        .get(`/v1/borrowed-records/${borrowed.id}/pdf`)
        .expect(404);
    });

    it('prints each field and no price, Given back and Still with us once anything is given back or lost, and a cancelled one as cancelled (R14)', async () => {
      const { org, today, record } = await borrowedWorld('alpha');
      const borrowed = await record();
      const english = documentText('en', null, 'CA', 'UTC');
      const words = async (id = borrowed.id) =>
        wordsOf(borrowedRecordDocument(await printOf(org, id), english));

      // As recorded: each line and how many, kept at the site above its
      // place, the owner at its address.
      const recorded = await printOf(org, borrowed.id);
      const before = await words();
      for (const field of [
        'Borrowed goods',
        'BW-000001',
        `Date ${english.dayOf(recorded.createdAt)}`,
        'Your reference Loan 7731',
        'FROM',
        'Pacific Labs',
        '7 Quay Street',
        'Victoria, BC, V8W 1B2',
        'Dr. Chen · 604-555-0177',
        'HELD BY',
        recorded.seller.name,
        'North depot',
        '42 Depot Road',
        'WHY',
        'To use',
        'GIVE BACK BY',
        english.day(dayFrom(today, 10)),
        'CONDITION ON ARRIVAL',
        'Good, with its case and power cord',
        'Lot or serial',
        'Borrowed',
        'Vitamin C',
        'VITC-100',
        'L-5520',
        '6 each',
        'Moisture analyser, model MA-50',
        'SN 48-2231',
        'Note: Calibrate before it goes back',
        `These goods remain the property of Pacific Labs. They are lent to ${recorded.seller.name}, not sold, and are to be given back by the day above.`,
        'GIVEN BACK BY',
        'RECEIVED BY',
        'Name in print',
        'Signature',
      ]) {
        expect(before, field).toContain(field);
      }
      expect(recorded.settledInPart).toBe(false);
      expect(before).not.toContain('Still with us');
      // No price, no value, nowhere: not in the read, not on the paper.
      expect(JSON.stringify(recorded)).not.toMatch(
        /price|currency|amount|value/i,
      );
      expect(before).not.toMatch(/\$|CAD/);

      // 2 given back, and the analyser lost here: the owner's statement,
      // the analyser neither given back nor still with us.
      const lineOf = (sku: string | null) =>
        borrowed.lines.find((line) => line.sku === sku)!;
      await org.agent
        .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
        .send({ lines: [{ lineId: lineOf('VITC-100').id, quantity: '2' }] })
        .expect(204);
      await org.agent
        .post(`/v1/borrowed-records/${borrowed.id}/lost-or-damaged`)
        .send({
          lines: [{ lineId: lineOf(null).id, quantity: '1' }],
          whatHappened: 'Dropped; the display is cracked.',
          ownerToldOn: today,
        })
        .expect(204);
      const settled = await printOf(org, borrowed.id);
      const statement = await words();
      expect(statement).toContain('Given back');
      expect(statement).toContain('Still with us');
      // What happened stays on the record's page, not on the owner's paper.
      expect(statement).not.toContain('Dropped');
      expect(
        settled.lines.map((line) => [
          line.sku,
          line.description,
          line.quantity,
          line.givenBack,
          line.stillHere,
        ]),
      ).toEqual(
        expect.arrayContaining([
          ['VITC-100', 'Vitamin C', '6.0000', '2.0000', '4.0000'],
          [
            null,
            'Moisture analyser, model MA-50',
            '1.0000',
            '0.0000',
            '0.0000',
          ],
        ]),
      );
      expect(settled.settledInPart).toBe(true);

      // Cancelled, it says so, and nothing is to be signed for.
      const other = await record();
      await org.agent
        .post(`/v1/borrowed-records/${other.id}/cancel`)
        .send({ reason: 'Recorded twice' })
        .expect(204);
      const cancelled = await words(other.id);
      expect(cancelled).toContain(
        'CANCELLED — nothing is borrowed on this record',
      );
      expect(cancelled).not.toContain('RECEIVED BY');
      expect(cancelled).not.toContain('These goods remain the property');
    });

    it('prints in the owner’s two languages, its items named in each and a line in words as typed, and refuses one a required name is missing for (R14, ADR-054)', async () => {
      const { org, labs, vitamin, record } = await borrowedWorld('alpha');
      await org.agent
        .patch(`/v1/partners/${labs}`)
        .send({ documentLanguage: 'zh-Hans', documentSecondLanguage: 'en' })
        .expect(204);
      const productId = (
        await db
          .select({ productId: productVariants.productId })
          .from(productVariants)
          .where(eq(productVariants.id, vitamin))
      )[0].productId;
      const borrowed = await record();

      // Required in Chinese, Vitamin C has no Chinese name yet: refused,
      // as the purchase order is, with the way to the item (ADR-054); the
      // analyser, in words, is no item to name.
      await org.agent
        .patch('/v1/organization')
        .send({ requiredNameLanguages: ['zh-Hans'] })
        .expect(204);
      const refused = await org.agent
        .get(`/v1/borrowed-records/${borrowed.id}/pdf`)
        .expect(409);
      expect(body<{ code: string }>(refused).code).toBe('item_name_missing');

      await org.agent
        .put(`/v1/products/${productId}/translations`)
        .send({ translations: [{ locale: 'zh-Hans', name: '维生素C' }] })
        .expect(204);
      const print = await printOf(org, borrowed.id);
      expect([print.language, print.secondLanguage]).toEqual(['zh-Hans', 'en']);
      expect(
        print.lines.map((line) => [line.description, line.secondDescription]),
      ).toEqual(
        expect.arrayContaining([
          ['维生素C', 'Vitamin C'],
          ['Moisture analyser, model MA-50', null],
        ]),
      );
      const words = wordsOf(
        borrowedRecordDocument(
          print,
          documentText(print.language, print.secondLanguage, 'CA', 'UTC'),
        ),
      );
      expect(words).toContain('借入单 / Borrowed goods');
      // The day once, as both read it.
      expect(words).toContain(print.giveBackBy);
      expect(words).not.toMatch(/\d{4}年/);
    });
  });
});
