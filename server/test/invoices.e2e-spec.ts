import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { documentText } from '../src/core/documents/document-text';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  invoiceLines,
  invoiceLineTaxes,
  invoices,
  orderLines,
  orders,
  shipments,
} from '../src/database/schema';
import { creditNoteDocument } from '../src/modules/invoices/credit-note-document';
import type { CreditNoteDetail } from '../src/modules/invoices/dto/credit-note-response.dto';
import type { InvoiceDetail } from '../src/modules/invoices/dto/invoice-response.dto';
import { invoiceDocument } from '../src/modules/invoices/invoice-document';
import { wordsOf } from './utils/document-words';
import {
  addMember,
  body,
  createE2eApp,
  registerOrganization,
} from './utils/fixtures';
import { resetDatabase } from './utils/reset-db';
import { shippedSale } from './utils/sales';
import { readZip } from './utils/zip';

interface InvoiceResponse {
  id: string;
  status: string;
  number: string | null;
  currency: string;
  orderId: string;
  shipmentId: string;
  dueDate: string | null;
  note: string | null;
  total: string | null;
  lines: {
    id: string;
    sku: string;
    description: string;
    quantity: string;
    unitPrice: string;
    taxCodeId: string | null;
    taxCodeName: string | null;
  }[];
}

/**
 * Invoice drafts (ADR-046). The claim this suite exists to prove: a draft
 * bills exactly what one shipment carried, at the order's prices, and only
 * a draft can be edited or deleted.
 */
describe('Invoices (e2e)', () => {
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
   * The usual shipped sale, with the product names this spec's invoice
   * lines are checked against.
   */
  async function shipped(org: Org, options: { isSample?: boolean } = {}) {
    return shippedSale(org.agent, {
      ...options,
      names: { capsules: 'Focus', scoop: 'Scoop' },
    });
  }

  async function taxCode(org: Org, name = 'GST', rate = '5') {
    return body<{ taxCode: { id: string } }>(
      await org.agent
        .post('/v1/tax-codes')
        .send({ name, components: [{ name, rate }] })
        .expect(201),
    ).taxCode.id;
  }

  async function draft(org: Org, shipmentId: string, taxCodeId?: string) {
    return body<{ invoice: InvoiceResponse }>(
      await org.agent
        .post('/v1/invoices')
        .send({ shipmentId, taxCodeId })
        .expect(201),
    ).invoice;
  }

  async function read(org: Org, invoiceId: string) {
    return body<{ invoice: InvoiceResponse }>(
      await org.agent.get(`/v1/invoices/${invoiceId}`).expect(200),
    ).invoice;
  }

  describe('creating a draft', () => {
    it('bills exactly what the shipment carried, at the order price', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);

      const invoice = await draft(org, s.shipmentId);

      expect(invoice.status).toBe('draft');
      // No number until issue: a deleted draft would otherwise leave a gap.
      expect(invoice.number).toBeNull();
      expect(invoice.total).toBeNull();
      expect(invoice.currency).toBe('CAD');
      expect(invoice.orderId).toBe(s.orderId);

      // 6 of the 10 ordered, because 6 is what this shipment carried.
      expect(
        invoice.lines.map((line) => [
          line.sku,
          line.description,
          line.quantity,
          line.unitPrice,
        ]),
      ).toEqual([
        ['FOCUS-60CT', 'Focus', '6.0000', '12.5000'],
        ['SCOOP', 'Scoop', '5.0000', '12.5000'],
      ]);
    });

    it('applies the chosen tax code to every line', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);
      const gst = await taxCode(org);

      const invoice = await draft(org, s.shipmentId, gst);
      const detail = await read(org, invoice.id);

      expect(detail.lines.map((line) => line.taxCodeName)).toEqual([
        'GST',
        'GST',
      ]);
    });

    it('refuses a second invoice for the same shipment', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);
      await draft(org, s.shipmentId);

      // One standing invoice per shipment, held by the partial unique index.
      await org.agent
        .post('/v1/invoices')
        .send({ shipmentId: s.shipmentId })
        .expect(409);
    });

    it('refuses a voided shipment', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);

      await org.agent
        .post(`/v1/orders/${s.orderId}/shipments/${s.shipmentId}/void`)
        .send({ reason: 'Box never left' })
        .expect(204);

      await org.agent
        .post('/v1/invoices')
        .send({ shipmentId: s.shipmentId })
        .expect(409);
    });

    // Samples ship and trace like sales, but are never invoiced (ADR-042).
    it('refuses a sample', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org, { isSample: true });

      await org.agent
        .post('/v1/invoices')
        .send({ shipmentId: s.shipmentId })
        .expect(409);

      expect(await db.select().from(invoices)).toHaveLength(0);
    });

    it('refuses a retired tax code, and another organization’s', async () => {
      const org = await registerOrganization(app, 'alpha');
      const other = await registerOrganization(app, 'beta');
      const s = await shipped(org);

      const retired = await taxCode(org, 'Old PST', '7');
      await org.agent
        .patch(`/v1/tax-codes/${retired}`)
        .send({ isActive: false })
        .expect(204);

      await org.agent
        .post('/v1/invoices')
        .send({ shipmentId: s.shipmentId, taxCodeId: retired })
        .expect(409);

      // An id from a body, so a 400 rather than a 404 — the same as a
      // partner from another organization on an order.
      await org.agent
        .post('/v1/invoices')
        .send({ shipmentId: s.shipmentId, taxCodeId: await taxCode(other) })
        .expect(400);
    });

    it('does not invoice another organization’s shipment', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const theirs = await shipped(beta);

      await alpha.agent
        .post('/v1/invoices')
        .send({ shipmentId: theirs.shipmentId })
        .expect(404);
    });

    /**
     * The four checks made again at draft that Confirm already guarantees
     * for any sale confirmed since ADR-046 (#264's first item): no route
     * reaches them, so each is set by rows directly, and each refusal
     * leaves no invoice.
     */
    describe('checked again at draft, set by rows directly (#264)', () => {
      async function refused(org: Org, shipmentId: string, status: number) {
        const res = await org.agent
          .post('/v1/invoices')
          .send({ shipmentId })
          .expect(status);
        expect(await db.select().from(invoices)).toHaveLength(0);
        return body<{ message: string }>(res).message;
      }

      /** One of the shipped sale's order lines, by its SKU. */
      function lineOf(orderId: string, sku: string) {
        return and(eq(orderLines.orderId, orderId), eq(orderLines.sku, sku));
      }

      it('refuses a shipment that is not a sale’s', async () => {
        const org = await registerOrganization(app, 'alpha');
        const s = await shipped(org);
        await db
          .update(orders)
          .set({ direction: 'purchase' })
          .where(eq(orders.id, s.orderId));

        expect(await refused(org, s.shipmentId, 400)).toBe(
          'Only a sale is invoiced',
        );
      });

      it('refuses a shipment that carried nothing', async () => {
        const org = await registerOrganization(app, 'alpha');
        const s = await shipped(org);
        const [shipment] = await db
          .select()
          .from(shipments)
          .where(eq(shipments.id, s.shipmentId));
        // A second shipment of the same sale, with no movement of its own.
        const [empty] = await db
          .insert(shipments)
          .values({
            organizationId: shipment.organizationId,
            orderId: shipment.orderId,
            fromLocationId: shipment.fromLocationId,
            language: shipment.language,
            createdBy: shipment.createdBy,
          })
          .returning({ id: shipments.id });

        expect(await refused(org, empty.id, 409)).toBe(
          'That shipment carried nothing',
        );
      });

      it('refuses a line with no price on the order, naming it', async () => {
        const org = await registerOrganization(app, 'alpha');
        const s = await shipped(org);
        await db
          .update(orderLines)
          .set({
            unitPrice: null,
            currency: null,
            priceSource: null,
            priceListId: null,
          })
          .where(lineOf(s.orderId, 'SCOOP'));

        expect(await refused(org, s.shipmentId, 409)).toBe(
          'SCOOP has no price on the order — price the order line before invoicing',
        );
      });

      it('refuses a shipment that carried items in more than one currency', async () => {
        const org = await registerOrganization(app, 'alpha');
        const s = await shipped(org);
        await db
          .update(orderLines)
          .set({ currency: 'USD' })
          .where(lineOf(s.orderId, 'SCOOP'));

        expect(await refused(org, s.shipmentId, 409)).toBe(
          'An invoice is in one currency, and this shipment carried items in more than one',
        );
      });
    });
  });

  describe('editing a draft', () => {
    it('changes the due date, note, a price and a tax code', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);
      const gst = await taxCode(org);
      const exempt = body<{ taxCode: { id: string } }>(
        await org.agent
          .post('/v1/tax-codes')
          .send({ name: 'Exempt', components: [] })
          .expect(201),
      ).taxCode.id;

      const invoice = await draft(org, s.shipmentId, gst);
      const scoopLine = invoice.lines.find((line) => line.sku === 'SCOOP')!;

      await org.agent
        .patch(`/v1/invoices/${invoice.id}`)
        .send({ dueDate: '2026-10-31', note: 'Thank you — PO 4471' })
        .expect(204);

      await org.agent
        .patch(`/v1/invoices/${invoice.id}/lines/${scoopLine.id}`)
        .send({ unitPrice: '10', taxCodeId: exempt })
        .expect(204);

      const detail = await read(org, invoice.id);
      expect(detail.dueDate).toBe('2026-10-31');
      expect(detail.note).toBe('Thank you — PO 4471');

      const scoop = detail.lines.find((line) => line.sku === 'SCOOP')!;
      expect(scoop.unitPrice).toBe('10.0000');
      expect(scoop.taxCodeName).toBe('Exempt');

      // The other line keeps the invoice's code.
      const capsules = detail.lines.find((line) => line.sku === 'FOCUS-60CT')!;
      expect(capsules.taxCodeName).toBe('GST');
    });

    // The invoice bills what left; a different quantity is a different
    // shipment. Refused by the whitelist, since the field does not exist.
    it('refuses a quantity change', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);
      const invoice = await draft(org, s.shipmentId);

      await org.agent
        .patch(`/v1/invoices/${invoice.id}/lines/${invoice.lines[0].id}`)
        .send({ quantity: '1' })
        .expect(400);
    });

    it('refuses a day that does not exist', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);
      const invoice = await draft(org, s.shipmentId);

      await org.agent
        .patch(`/v1/invoices/${invoice.id}`)
        .send({ dueDate: '2026-02-30' })
        .expect(400);
    });

    it('clears the due date and note with empty values', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);
      const invoice = await draft(org, s.shipmentId);

      await org.agent
        .patch(`/v1/invoices/${invoice.id}`)
        .send({ dueDate: '2026-10-31', note: 'Net 30' })
        .expect(204);

      await org.agent
        .patch(`/v1/invoices/${invoice.id}`)
        .send({ dueDate: null, note: '' })
        .expect(204);

      const detail = await read(org, invoice.id);
      expect(detail.dueDate).toBeNull();
      expect(detail.note).toBeNull();
    });

    it('refuses a line from another invoice', async () => {
      const org = await registerOrganization(app, 'alpha');
      const first = await draft(org, (await shipped(org)).shipmentId);

      const other = await registerOrganization(app, 'beta');
      const theirs = await draft(other, (await shipped(other)).shipmentId);

      await org.agent
        .patch(`/v1/invoices/${first.id}/lines/${theirs.lines[0].id}`)
        .send({ unitPrice: '1' })
        .expect(404);
    });

    it('records a price change with what it replaced', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);
      const invoice = await draft(org, s.shipmentId);

      await org.agent
        .patch(`/v1/invoices/${invoice.id}/lines/${invoice.lines[0].id}`)
        .send({ unitPrice: '11' })
        .expect(204);

      const [entry] = await db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, 'invoice.line_updated'));

      expect(entry.resourceId).toBe(invoice.id);
      expect(entry.payload).toEqual({
        unitPrice: { from: '12.5000', to: '11' },
      });
    });
  });

  describe('deleting a draft', () => {
    it('removes it, and the shipment can be invoiced again', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);
      const invoice = await draft(org, s.shipmentId);

      await org.agent.delete(`/v1/invoices/${invoice.id}`).expect(204);
      await org.agent.get(`/v1/invoices/${invoice.id}`).expect(404);

      await draft(org, s.shipmentId);
    });
  });

  describe('another organization’s draft', () => {
    it('is not found by any write, and is left as it was', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const theirs = await draft(beta, (await shipped(beta)).shipmentId);

      // Each of these starts from lockDraft, which has the organization in
      // its where clause: another tenant's draft reads as one that does not
      // exist, whichever route reaches it.
      await alpha.agent
        .patch(`/v1/invoices/${theirs.id}`)
        .send({ note: 'Not yours' })
        .expect(404);
      await alpha.agent
        .patch(`/v1/invoices/${theirs.id}/lines/${theirs.lines[0].id}`)
        .send({ unitPrice: '0' })
        .expect(404);
      await alpha.agent
        .post(`/v1/invoices/${theirs.id}/issue`)
        .send({ invoiceDate: '2026-09-25' })
        .expect(404);
      await alpha.agent.delete(`/v1/invoices/${theirs.id}`).expect(404);

      const kept = await read(beta, theirs.id);
      expect(kept.status).toBe('draft');
      expect(kept.note).toBeNull();
      const line = kept.lines.find((row) => row.id === theirs.lines[0].id);
      expect(line?.unitPrice).toBe(theirs.lines[0].unitPrice);
    });
  });

  describe('listing', () => {
    it('lists an order’s invoices, newest first', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);
      const invoice = await draft(org, s.shipmentId);

      const page = body<{
        entries: { id: string; partnerName: string }[];
        nextCursor: string | null;
      }>(await org.agent.get(`/v1/invoices?orderId=${s.orderId}`).expect(200));

      expect(page.entries.map((entry) => entry.id)).toEqual([invoice.id]);
      expect(page.entries[0].partnerName).toBe('Northside Pharmacy');
      expect(page.nextCursor).toBeNull();
    });

    it('does not show another organization’s invoices', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const theirs = await draft(beta, (await shipped(beta)).shipmentId);

      const page = body<{ entries: unknown[] }>(
        await alpha.agent.get('/v1/invoices').expect(200),
      );
      expect(page.entries).toHaveLength(0);

      // Scoped, so not found rather than forbidden.
      await alpha.agent.get(`/v1/invoices/${theirs.id}`).expect(404);
    });
  });

  describe('permissions', () => {
    /**
     * Drafting is operational, so Admin holds it; issuing is the finance
     * act and stays with the Owner (next step). A Viewer reads.
     */
    it('lets Admin draft and a Viewer only read', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);

      const admin = await addMember(
        app,
        org,
        'admin@alpha.example.com',
        'Admin',
      );
      const viewer = await addMember(
        app,
        org,
        'viewer@alpha.example.com',
        'Viewer',
      );

      await viewer
        .post('/v1/invoices')
        .send({ shipmentId: s.shipmentId })
        .expect(403);

      const invoice = body<{ invoice: InvoiceResponse }>(
        await admin
          .post('/v1/invoices')
          .send({ shipmentId: s.shipmentId })
          .expect(201),
      ).invoice;

      await viewer.get(`/v1/invoices/${invoice.id}`).expect(200);
      await viewer.delete(`/v1/invoices/${invoice.id}`).expect(403);
    });
  });

  describe('issuing', () => {
    interface IssuedInvoice {
      id: string;
      status: string;
      number: string | null;
      invoiceDate: string | null;
      subtotal: string | null;
      taxTotal: string | null;
      total: string | null;
      sellerName: string | null;
      sellerTaxNumber: string | null;
      sellerLine1: string | null;
      billToName: string | null;
      billToLine1: string | null;
      lines: {
        sku: string;
        netAmount: string | null;
        taxCodeName: string | null;
      }[];
      taxes:
        | {
            name: string;
            rate: string;
            taxableAmount: string;
            amount: string;
          }[]
        | null;
      preview: {
        subtotal: string;
        taxTotal: string;
        total: string;
      } | null;
    }

    const TODAY = '2026-09-25';

    /**
     * Everything issuing needs: the organization's registered address and
     * tax number, a billing address for the customer, a GST code, and a
     * draft for the shipment carrying it — 6 × 12.50 and 5 × 12.50.
     */
    async function ready(org: Org) {
      const s = await shipped(org);

      await org.agent
        .put('/v1/organization/address')
        .send({
          line1: '100 Main St',
          city: 'Vancouver',
          region: 'BC',
          country: 'CA',
        })
        .expect(204);

      await org.agent
        .patch('/v1/organization')
        .send({ taxRegistrationNumber: '123456789 RT0001' })
        .expect(204);

      await org.agent
        .post(`/v1/partners/${s.partnerId}/addresses`)
        .send({
          line1: '9 Harbour Rd',
          country: 'CA',
          isBilling: true,
          isDefault: true,
        })
        .expect(201);

      const gst = await taxCode(org);
      const invoice = await draft(org, s.shipmentId, gst);

      return { ...s, gst, invoice };
    }

    function issue(org: Org, invoiceId: string, invoiceDate = TODAY) {
      return org.agent
        .post(`/v1/invoices/${invoiceId}/issue`)
        .send({ invoiceDate });
    }

    async function readIssued(org: Org, invoiceId: string) {
      return body<{ invoice: IssuedInvoice }>(
        await org.agent.get(`/v1/invoices/${invoiceId}`).expect(200),
      ).invoice;
    }

    it('draws the invoice as a PDF, to print or to download (ADR-071)', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);
      await issue(org, r.invoice.id).expect(200);

      const shown = await org.agent
        .get(`/v1/invoices/${r.invoice.id}/pdf`)
        .responseType('blob')
        .expect(200);
      expect(shown.headers['content-type']).toBe('application/pdf');
      expect(shown.headers['content-disposition']).toMatch(
        /^inline; filename="INV-000001\.pdf"/,
      );
      const pdf = (shown.body as Buffer).toString('latin1');
      expect(pdf.startsWith('%PDF-')).toBe(true);
      // A Canadian seller prints on Letter (ADR-071).
      expect(pdf).toContain('/MediaBox [0 0 612 792]');

      const saved = await org.agent
        .get(`/v1/invoices/${r.invoice.id}/pdf?download=1`)
        .responseType('blob')
        .expect(200);
      expect(saved.headers['content-disposition']).toMatch(
        /^attachment; filename="INV-000001\.pdf"/,
      );
    });

    it('draws on the paper the organization chose, else its country’s (ADR-071)', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);
      await issue(org, r.invoice.id).expect(200);
      const mediaBox = async () => {
        const res = await org.agent
          .get(`/v1/invoices/${r.invoice.id}/pdf`)
          .responseType('blob')
          .expect(200);
        return (res.body as Buffer)
          .toString('latin1')
          .match(/\/MediaBox \[[^\]]*\]/)?.[0];
      };

      // Chosen, it wins over the Canadian seller's Letter.
      await org.agent
        .patch('/v1/organization')
        .send({ paperSize: 'a4' })
        .expect(204);
      expect(await mediaBox()).toBe('/MediaBox [0 0 595.28 841.89]');

      // Only Letter or A4; null goes back to automatic.
      await org.agent
        .patch('/v1/organization')
        .send({ paperSize: 'legal' })
        .expect(400);
      await org.agent
        .patch('/v1/organization')
        .send({ paperSize: null })
        .expect(204);
      expect(await mediaBox()).toBe('/MediaBox [0 0 612 792]');
    });

    it('packs every issued invoice and credit note into the export, as its PDF (ADR-071)', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);
      await issue(org, r.invoice.id).expect(200);
      // Voiding credits it in full: CN-000001.
      await org.agent
        .post(`/v1/invoices/${r.invoice.id}/void`)
        .send({ reason: 'Billed twice', creditDate: TODAY })
        .expect(200);

      const res = await org.agent
        .get('/v1/organization/export')
        .responseType('blob')
        .expect(200);
      const zip = readZip(res.body as Buffer);

      for (const name of [
        'documents/invoices/INV-000001.pdf',
        'documents/credit-notes/CN-000001.pdf',
      ]) {
        expect(zip.get(name)?.toString('latin1').startsWith('%PDF-')).toBe(
          true,
        );
      }
    });

    it('draws a draft marked DRAFT, and another organization’s not at all', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);
      const other = await registerOrganization(app, 'beta');

      const draft = await org.agent
        .get(`/v1/invoices/${r.invoice.id}/pdf`)
        .responseType('blob')
        .expect(200);
      expect(draft.headers['content-disposition']).toMatch(
        /^inline; filename="DRAFT [0-9a-f]{8}\.pdf"/,
      );

      await other.agent.get(`/v1/invoices/${r.invoice.id}/pdf`).expect(404);
    });

    /**
     * Moved from the client's e2e, which read these on its print pages
     * (ADR-071): a draft, a voided invoice and its credit note each say
     * what they are, so none passes for another found in a drawer later.
     */
    it('words a draft, a voided invoice and its credit note so none passes for another', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);
      const english = documentText('en', null, 'CA', 'UTC');
      const invoice = async () =>
        body<{ invoice: InvoiceDetail }>(
          await org.agent.get(`/v1/invoices/${r.invoice.id}`).expect(200),
        ).invoice;

      expect(wordsOf(invoiceDocument(await invoice(), english))).toContain(
        'DRAFT — not an invoice',
      );

      await issue(org, r.invoice.id).expect(200);
      const { creditNote } = body<{ creditNote: { id: string } }>(
        await org.agent
          .post(`/v1/invoices/${r.invoice.id}/void`)
          .send({ reason: 'Billed twice', creditDate: TODAY })
          .expect(200),
      );

      const voided = wordsOf(invoiceDocument(await invoice(), english));
      expect(voided).toContain('INV-000001');
      expect(voided).toContain('VOID — nothing is owed on this invoice');
      expect(voided).toContain('reversed by CN-000001');

      // Voided at 5 pm on 14 January in Vancouver, already the 15th in UTC:
      // the organization's day prints (ADR-072).
      const late = {
        ...(await invoice()),
        voidedAt: new Date('2026-01-15T01:00:00.000Z'),
      };
      expect(
        wordsOf(
          invoiceDocument(
            late,
            documentText('en', null, 'CA', 'America/Vancouver'),
          ),
        ),
      ).toContain('Voided Jan 14, 2026');

      const note = body<{ creditNote: CreditNoteDetail }>(
        await org.agent.get(`/v1/credit-notes/${creditNote.id}`).expect(200),
      ).creditNote;
      const credited = wordsOf(creditNoteDocument(note, english));
      expect(credited).toContain('Credit note');
      expect(credited).toContain('CN-000001');
      expect(credited).toContain('Voids invoice INV-000001');
      expect(credited).toContain('Reason: Billed twice');
    });

    /**
     * Also moved from the client: a customer's two languages label the
     * document, the first first and the same weight, and figures are
     * written once, the first language's way (ADR-054).
     */
    it('labels a bilingual invoice in both languages, its figures once', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);
      await issue(org, r.invoice.id).expect(200);
      const invoice = body<{ invoice: InvoiceDetail }>(
        await org.agent.get(`/v1/invoices/${r.invoice.id}`).expect(200),
      ).invoice;

      const words = wordsOf(
        invoiceDocument(invoice, documentText('fr-CA', 'en', 'CA', 'UTC')),
      );
      expect(words).toContain('Facture / Invoice');
      // A party's heading is drawn in capitals, as the print page showed it.
      expect(words).toContain('FACTURER À / BILL TO');
      // 137.50 + 6.88 GST, in French: a decimal comma, once.
      expect(words).toMatch(/144,38/);
      expect(words).not.toMatch(/144\.38/);
    });

    it('numbers the invoice, stores its amounts and copies both parties', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);

      const issued = body<{ invoice: IssuedInvoice }>(
        await issue(org, r.invoice.id).expect(200),
      ).invoice;

      expect(issued.status).toBe('issued');
      expect(issued.number).toBe('INV-000001');
      expect(issued.invoiceDate).toBe(TODAY);

      /**
       * 75.00 + 62.50 = 137.50, and GST at 5% is 6.875, rounded once at
       * the invoice to 6.88. Stored, so these never recompute.
       */
      expect(issued.subtotal).toBe('137.5000');
      expect(issued.taxTotal).toBe('6.8800');
      expect(issued.total).toBe('144.3800');

      expect(issued.sellerName).toBe('alpha Co');
      expect(issued.sellerTaxNumber).toBe('123456789 RT0001');
      expect(issued.sellerLine1).toBe('100 Main St');
      expect(issued.billToName).toBe('Northside Pharmacy');
      expect(issued.billToLine1).toBe('9 Harbour Rd');

      const detail = await readIssued(org, r.invoice.id);
      expect(
        detail.lines.map((line) => [
          line.sku,
          line.netAmount,
          line.taxCodeName,
        ]),
      ).toEqual([
        ['FOCUS-60CT', '75.0000', 'GST'],
        ['SCOOP', '62.5000', 'GST'],
      ]);
      expect(detail.taxes).toEqual([
        {
          name: 'GST',
          rate: '5.0000',
          taxableAmount: '137.5000',
          amount: '6.8800',
        },
      ]);
      expect(detail.preview).toBeNull();
    });

    // What the draft showed is what issuing stored: one calculation.
    it('previews on the draft exactly what issuing stores', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);

      const before = await readIssued(org, r.invoice.id);
      expect(before.preview).toEqual(
        expect.objectContaining({
          subtotal: '137.5000',
          taxTotal: '6.8800',
          total: '144.3800',
        }),
      );

      const issued = body<{ invoice: IssuedInvoice }>(
        await issue(org, r.invoice.id).expect(200),
      ).invoice;

      expect([issued.subtotal, issued.taxTotal, issued.total]).toEqual([
        before.preview!.subtotal,
        before.preview!.taxTotal,
        before.preview!.total,
      ]);
    });

    // ADR-057, amended for ADR-093's 99a: the export writes each amount at
    // the invoice's currency's places, as the screen does, never fewer and
    // never rounded; what nothing has credited yet reads 0.00.
    it('exports its amounts at its currency’s places, 137.50 and not 137.5000', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);
      await issue(org, r.invoice.id).expect(200);

      const [header, row] = (
        await org.agent.get('/v1/invoices/export').expect(200)
      ).text
        .replace(/^\uFEFF/, '')
        .trimEnd()
        .split('\r\n')
        .map((line) => line.split(','));
      expect(
        [
          'Currency',
          'Subtotal before tax',
          'Tax',
          'Total',
          'Credited',
          'Net invoiced',
        ].map((name) => row[header.indexOf(name)]),
      ).toEqual(['CAD', '137.50', '6.88', '144.38', '0.00', '144.38']);
    });

    /**
     * 0.30 and 0.10 at 5%. Per line that is 0.015 → 0.02 and 0.005 → 0.01,
     * three cents; on the invoice it is 0.40 × 5% = 0.02. The invoice rule
     * is the one that must win (ADR-046).
     */
    it('rounds tax once per invoice, not per line', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);

      for (const line of r.invoice.lines) {
        await org.agent
          .patch(`/v1/invoices/${r.invoice.id}/lines/${line.id}`)
          .send({ unitPrice: line.sku === 'SCOOP' ? '0.02' : '0.05' })
          .expect(204);
      }

      const issued = body<{ invoice: IssuedInvoice }>(
        await issue(org, r.invoice.id).expect(200),
      ).invoice;

      expect(issued.subtotal).toBe('0.4000');
      expect(issued.taxTotal).toBe('0.0200');
    });

    // Two codes that both charge GST print one GST line, not two.
    it('sums a shared component across codes into one tax line', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);

      const gstPst = body<{ taxCode: { id: string } }>(
        await org.agent
          .post('/v1/tax-codes')
          .send({
            name: 'GST + PST',
            components: [
              { name: 'GST', rate: '5' },
              { name: 'PST', rate: '7' },
            ],
          })
          .expect(201),
      ).taxCode.id;

      const capsules = r.invoice.lines.find(
        (line) => line.sku === 'FOCUS-60CT',
      )!;
      await org.agent
        .patch(`/v1/invoices/${r.invoice.id}/lines/${capsules.id}`)
        .send({ taxCodeId: gstPst })
        .expect(204);

      await issue(org, r.invoice.id).expect(200);

      const detail = await readIssued(org, r.invoice.id);
      expect(detail.taxes).toEqual([
        {
          name: 'GST',
          rate: '5.0000',
          taxableAmount: '137.5000',
          amount: '6.8800',
        },
        {
          name: 'PST',
          rate: '7.0000',
          taxableAmount: '75.0000',
          amount: '5.2500',
        },
      ]);
      expect(detail.taxTotal).toBe('12.1300');
      expect(detail.total).toBe('149.6300');
    });

    /**
     * Gapless: a refused issue takes no number, and each organization
     * counts from one.
     */
    it('numbers in sequence, per organization, with no gap for a refusal', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const first = await ready(alpha);
      await issue(alpha, first.invoice.id).expect(200);

      // The 4 capsules the first shipment left behind, drafted untaxed.
      const second = body<{ shipment: { id: string } }>(
        await alpha.agent
          .post(`/v1/orders/${first.orderId}/shipments`)
          .send({
            fromLocationId: first.shelf,
            lines: [{ lineId: first.capsulesLine, quantity: '4' }],
          })
          .expect(201),
      ).shipment;
      const untaxed = await draft(alpha, second.id);

      await issue(alpha, untaxed.id).expect(409);

      await alpha.agent
        .patch(`/v1/invoices/${untaxed.id}`)
        .send({ taxCodeId: first.gst })
        .expect(204);

      const issued = body<{ invoice: IssuedInvoice }>(
        await issue(alpha, untaxed.id).expect(200),
      ).invoice;
      expect(issued.number).toBe('INV-000002');

      const beta = await registerOrganization(app, 'beta');
      const theirs = await ready(beta);
      const betaIssued = body<{ invoice: IssuedInvoice }>(
        await issue(beta, theirs.invoice.id).expect(200),
      ).invoice;
      expect(betaIssued.number).toBe('INV-000001');
    });

    it('refuses lines with no tax code, naming them as a list, and leaves the draft as it was', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);

      await db
        .update(invoiceLines)
        .set({ taxCodeId: null })
        .where(eq(invoiceLines.invoiceId, r.invoice.id));

      const refused = body<{ message: string; code?: string }>(
        await issue(org, r.invoice.id).expect(409),
      );
      // Codes come where a screen has something to offer; this refusal,
      // like most, carries its message alone.
      expect(refused).not.toHaveProperty('code');
      // Joined as each language joins a list, a Latin code spaced from 和
      // in Chinese (ADR-090), never "FOCUS-60CT, SCOOP".
      expect(refused.message).toBe(
        'FOCUS-60CT and SCOOP have no tax code — choose one, or Exempt',
      );
      const chinese = body<{ message: string }>(
        await issue(org, r.invoice.id)
          .set('Accept-Language', 'zh-Hans')
          .expect(409),
      );
      expect(chinese.message).toMatch(/^FOCUS-60CT 和 SCOOP /);

      const detail = await readIssued(org, r.invoice.id);
      expect(detail.status).toBe('draft');
      expect(detail.number).toBeNull();
    });

    /**
     * The code is what the Issue dialog links to Profile on (ADR-061): the
     * same in every language, while the message follows the reader's.
     */
    it('refuses without the organization’s registered address, with its code', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);
      await org.agent
        .post(`/v1/partners/${s.partnerId}/addresses`)
        .send({ line1: '9 Harbour Rd', country: 'CA', isBilling: true })
        .expect(201);
      const invoice = await draft(org, s.shipmentId, await taxCode(org));

      const english = body<{ message: string; code?: string }>(
        await issue(org, invoice.id).expect(409),
      );
      const french = body<{ message: string; code?: string }>(
        await issue(org, invoice.id)
          .set('Accept-Language', 'fr-CA')
          .expect(409),
      );

      expect(english.code).toBe('organization_address_missing');
      expect(french.code).toBe('organization_address_missing');
      expect(french.message).not.toBe(english.message);
    });

    it('refuses when the customer has no billing address, with its code', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);
      await org.agent
        .put('/v1/organization/address')
        .send({ line1: '100 Main St', country: 'CA' })
        .expect(204);
      const invoice = await draft(org, s.shipmentId, await taxCode(org));

      const refused = body<{ message: string; code?: string }>(
        await issue(org, invoice.id).expect(409),
      );

      // What the Issue dialog links to the customer on (ADR-061).
      expect(refused.code).toBe('customer_billing_address_missing');
    });

    /**
     * A business that charges tax has a tax number, and it prints on the
     * invoice (ADR-046, amended). The refusal takes no number from the
     * series, and its code is what the Issue dialog links to Profile on.
     */
    it('refuses a taxed invoice without the organization’s tax number, with its code', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);
      await org.agent
        .patch('/v1/organization')
        .send({ taxRegistrationNumber: null })
        .expect(204);

      const refused = body<{ message: string; code?: string }>(
        await issue(org, r.invoice.id).expect(409),
      );
      expect(refused.code).toBe('organization_tax_number_missing');

      await org.agent
        .patch('/v1/organization')
        .send({ taxRegistrationNumber: '123456789 RT0001' })
        .expect(204);
      const issued = body<{ invoice: IssuedInvoice }>(
        await issue(org, r.invoice.id).expect(200),
      ).invoice;
      expect(issued.number).toBe('INV-000001');
    });

    it('issues an invoice that charges no tax without a tax number', async () => {
      const org = await registerOrganization(app, 'alpha');
      const s = await shipped(org);
      await org.agent
        .put('/v1/organization/address')
        .send({ line1: '100 Main St', country: 'CA' })
        .expect(204);
      await org.agent
        .post(`/v1/partners/${s.partnerId}/addresses`)
        .send({ line1: '9 Harbour Rd', country: 'CA', isBilling: true })
        .expect(201);
      // Zero-rated: a tax line that comes to nothing, so no tax is charged.
      const zeroRated = await taxCode(org, 'Zero-rated', '0');
      const invoice = await draft(org, s.shipmentId, zeroRated);

      const issued = body<{ invoice: IssuedInvoice }>(
        await issue(org, invoice.id).expect(200),
      ).invoice;

      expect(issued.status).toBe('issued');
      expect(issued.sellerTaxNumber).toBeNull();
    });

    it('refuses a due date before the invoice date', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);

      await org.agent
        .patch(`/v1/invoices/${r.invoice.id}`)
        .send({ dueDate: '2026-09-01' })
        .expect(204);

      await issue(org, r.invoice.id, TODAY).expect(400);
    });

    // After issue, a mistake is a credit note and a new invoice, never an edit.
    it('freezes the invoice once issued', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);
      await issue(org, r.invoice.id).expect(200);

      await org.agent
        .patch(`/v1/invoices/${r.invoice.id}`)
        .send({ note: 'Changed' })
        .expect(409);
      await org.agent
        .patch(`/v1/invoices/${r.invoice.id}/lines/${r.invoice.lines[0].id}`)
        .send({ unitPrice: '1' })
        .expect(409);
      await org.agent.delete(`/v1/invoices/${r.invoice.id}`).expect(409);
      await issue(org, r.invoice.id).expect(409);
    });

    // A rate that changes by law changes what is charged from now on.
    it('keeps an issued invoice’s tax when the code’s rate changes', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);
      await issue(org, r.invoice.id).expect(200);

      await org.agent
        .patch(`/v1/tax-codes/${r.gst}`)
        .send({ components: [{ name: 'GST', rate: '6' }] })
        .expect(204);

      const detail = await readIssued(org, r.invoice.id);
      expect(detail.taxes![0].rate).toBe('5.0000');
      expect(detail.total).toBe('144.3800');
    });

    /**
     * Which taxes applied to each line, kept at the rates charged that day,
     * so a partial credit later uses them rather than today's (ADR-047).
     */
    it('records each line’s tax components at issue', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);
      await issue(org, r.invoice.id).expect(200);

      await org.agent
        .patch(`/v1/tax-codes/${r.gst}`)
        .send({ components: [{ name: 'GST', rate: '6' }] })
        .expect(204);

      const rows = await db
        .select()
        .from(invoiceLineTaxes)
        .where(eq(invoiceLineTaxes.organizationId, org.organizationId));

      // One per line, both at the 5% charged — not the 6% the code says now.
      expect(rows.map((row) => [row.name, row.rate])).toEqual([
        ['GST', '5.0000'],
        ['GST', '5.0000'],
      ]);
    });

    /**
     * Issuing is the finance act, and stays with the Owner by default
     * (ADR-046). Admin drafts; neither Admin nor Viewer issues.
     */
    it('lets only the Owner issue', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);

      const admin = await addMember(
        app,
        org,
        'admin@alpha.example.com',
        'Admin',
      );
      const viewer = await addMember(
        app,
        org,
        'viewer@alpha.example.com',
        'Viewer',
      );

      await admin
        .post(`/v1/invoices/${r.invoice.id}/issue`)
        .send({ invoiceDate: TODAY })
        .expect(403);
      await viewer
        .post(`/v1/invoices/${r.invoice.id}/issue`)
        .send({ invoiceDate: TODAY })
        .expect(403);

      await issue(org, r.invoice.id).expect(200);
    });

    it('records who issued it and on what date', async () => {
      const org = await registerOrganization(app, 'alpha');
      const r = await ready(org);
      await issue(org, r.invoice.id).expect(200);

      const [entry] = await db
        .select()
        .from(auditLog)
        .where(eq(auditLog.action, 'invoice.issued'));

      expect(entry.resourceId).toBe(r.invoice.id);
      expect(entry.resourceLabel).toBe('Northside Pharmacy · INV-000001');
      expect(entry.payload).toEqual({ invoiceDate: TODAY });
    });

    describe('voiding', () => {
      interface CreditNote {
        id: string;
        number: string;
        invoiceNumber: string;
        isVoid: boolean;
        reason: string;
        creditDate: string;
        subtotal: string;
        taxTotal: string;
        total: string;
        sellerName: string;
        billToName: string;
        lines: { sku: string; quantity: string; netAmount: string }[];
        taxes: { name: string; rate: string; amount: string }[];
      }

      const REASON = 'Billed at the wrong price';

      async function issued(org: Org) {
        const r = await ready(org);
        await issue(org, r.invoice.id).expect(200);
        return r;
      }

      function voidInvoice(org: Org, invoiceId: string, creditDate = TODAY) {
        return org.agent
          .post(`/v1/invoices/${invoiceId}/void`)
          .send({ reason: REASON, creditDate });
      }

      function voidShipment(org: Org, orderId: string, shipmentId: string) {
        return org.agent
          .post(`/v1/orders/${orderId}/shipments/${shipmentId}/void`)
          .send({ reason: 'Box never left' });
      }

      /**
       * The credit note is the invoice reversed to the cent: its lines,
       * amounts and tax lines copied, never recomputed (ADR-046).
       */
      it('issues a credit note for the whole invoice', async () => {
        const org = await registerOrganization(app, 'alpha');
        const r = await issued(org);

        const result = body<{
          invoice: { status: string; voidReason: string };
          creditNote: { id: string; number: string };
        }>(await voidInvoice(org, r.invoice.id).expect(200));

        expect(result.invoice.status).toBe('voided');
        expect(result.invoice.voidReason).toBe(REASON);
        // Its own series: the first credit note, beside the first invoice.
        expect(result.creditNote.number).toBe('CN-000001');

        const note = body<{ creditNote: CreditNote }>(
          await org.agent
            .get(`/v1/credit-notes/${result.creditNote.id}`)
            .expect(200),
        ).creditNote;

        expect(note.invoiceNumber).toBe('INV-000001');
        expect(note.isVoid).toBe(true);
        expect(note.reason).toBe(REASON);
        expect([note.subtotal, note.taxTotal, note.total]).toEqual([
          '137.5000',
          '6.8800',
          '144.3800',
        ]);
        expect(note.sellerName).toBe('alpha Co');
        expect(note.billToName).toBe('Northside Pharmacy');
        expect(
          note.lines.map((line) => [line.sku, line.quantity, line.netAmount]),
        ).toEqual([
          ['FOCUS-60CT', '6.0000', '75.0000'],
          ['SCOOP', '5.0000', '62.5000'],
        ]);
        expect(note.taxes).toEqual([
          expect.objectContaining({ name: 'GST', amount: '6.8800' }),
        ]);
      });

      it('lists the credit note on the invoice', async () => {
        const org = await registerOrganization(app, 'alpha');
        const r = await issued(org);
        await voidInvoice(org, r.invoice.id).expect(200);

        const detail = body<{
          invoice: {
            creditNotes: { number: string; isVoid: boolean; total: string }[];
          };
        }>(
          await org.agent.get(`/v1/invoices/${r.invoice.id}`).expect(200),
        ).invoice;

        expect(detail.creditNotes).toEqual([
          expect.objectContaining({
            number: 'CN-000001',
            isVoid: true,
            total: '144.3800',
          }),
        ]);
      });

      // A wrong price: void, then bill the same shipment again.
      it('frees the shipment to be invoiced again', async () => {
        const org = await registerOrganization(app, 'alpha');
        const r = await issued(org);
        await voidInvoice(org, r.invoice.id).expect(200);

        const replacement = await draft(org, r.shipmentId, r.gst);
        await issue(org, replacement.id).expect(200);

        const detail = await readIssued(org, replacement.id);
        expect(detail.number).toBe('INV-000002');
      });

      it('refuses a draft, a second void, and a date before the invoice', async () => {
        const org = await registerOrganization(app, 'alpha');
        const r = await ready(org);

        // A draft is deleted, not voided: nobody outside has seen it.
        await voidInvoice(org, r.invoice.id).expect(409);

        await issue(org, r.invoice.id).expect(200);

        await voidInvoice(org, r.invoice.id, '2026-09-01').expect(400);
        await voidInvoice(org, r.invoice.id).expect(200);
        await voidInvoice(org, r.invoice.id).expect(409);
      });

      it('lets only the Owner void', async () => {
        const org = await registerOrganization(app, 'alpha');
        const r = await issued(org);
        const admin = await addMember(
          app,
          org,
          'admin@alpha.example.com',
          'Admin',
        );

        await admin
          .post(`/v1/invoices/${r.invoice.id}/void`)
          .send({ reason: REASON, creditDate: TODAY })
          .expect(403);
      });

      it('records the credit note’s number, not the reason', async () => {
        const org = await registerOrganization(app, 'alpha');
        const r = await issued(org);
        await voidInvoice(org, r.invoice.id).expect(200);

        const [entry] = await db
          .select()
          .from(auditLog)
          .where(eq(auditLog.action, 'invoice.voided'));

        expect(entry.resourceId).toBe(r.invoice.id);
        expect(entry.payload).toEqual({
          creditDate: TODAY,
          creditNote: 'CN-000001',
        });
      });

      /**
       * Void shipment is refused while an invoice stands on it (ADR-046):
       * a draft is deleted first, an issued invoice voided first, so what
       * is billed and what left never disagree.
       */
      describe('and Void shipment', () => {
        it('is refused while a draft stands, and allowed once it is deleted', async () => {
          const org = await registerOrganization(app, 'alpha');
          const r = await ready(org);

          await voidShipment(org, r.orderId, r.shipmentId).expect(409);

          await org.agent.delete(`/v1/invoices/${r.invoice.id}`).expect(204);
          await voidShipment(org, r.orderId, r.shipmentId).expect(204);
        });

        it('is refused while an issued invoice stands, and allowed once it is voided', async () => {
          const org = await registerOrganization(app, 'alpha');
          const r = await issued(org);

          await voidShipment(org, r.orderId, r.shipmentId).expect(409);

          await voidInvoice(org, r.invoice.id).expect(200);
          await voidShipment(org, r.orderId, r.shipmentId).expect(204);

          // And a voided shipment cannot be billed again.
          await org.agent
            .post('/v1/invoices')
            .send({ shipmentId: r.shipmentId })
            .expect(409);
        });
      });
    });
  });
});
