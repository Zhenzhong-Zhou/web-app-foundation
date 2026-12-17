import { join } from 'node:path';

import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import { describe, expect, it } from 'vitest';

import { creditNoteDocument } from '../../modules/invoices/credit-note-document';
import type { CreditNoteDetail } from '../../modules/invoices/dto/credit-note-response.dto';
import type { InvoiceDetail } from '../../modules/invoices/dto/invoice-response.dto';
import { invoiceDocument } from '../../modules/invoices/invoice-document';
import type { ProForma } from '../../modules/invoices/pro-forma.service';
import { proFormaDocument } from '../../modules/invoices/pro-forma-document';
import { borrowedRecordDocument } from '../../modules/loans/borrowed-record-document';
import type { BorrowedRecordPrint } from '../../modules/loans/borrowed-record-print.service';
import { lentRecordDocument } from '../../modules/loans/lent-record-document';
import type { LentRecordPrint } from '../../modules/loans/lent-record-print.service';
import type { PackingSlip } from '../../modules/orders/dto/shipment-response.dto';
import { packingSlipDocument } from '../../modules/orders/packing-slip-document';
import { purchaseOrderDocument } from '../../modules/orders/purchase-order-document';
import type { PurchaseOrderPrint } from '../../modules/orders/purchase-order-print.service';
import { returnAuthorizationDocument } from '../../modules/return-authorizations/return-authorization-document';
import type { ReturnAuthorizationPrint } from '../../modules/return-authorizations/return-authorization-print.service';
import { supplierReturnDocument } from '../../modules/supplier-returns/supplier-return-document';
import type { SupplierReturnPrint } from '../../modules/supplier-returns/supplier-return-print.service';
import { type DocumentText, documentText } from './document-text';
import { pageFooter } from './sheet';

/**
 * The ten documents, each drawn from the values a customer, a
 * supplier, whoever holds goods lent or on consignment or whoever lent
 * goods reads, chosen
 * so that none is printed anywhere else on its paper: what "a value
 * printed once" is checked against (#747).
 */
const ADDRESS = {
  line1: '100 Main St',
  line2: null,
  city: 'Vancouver',
  region: 'BC',
  postalCode: 'V5K 0A1',
  country: 'CA',
};
const SELLER = {
  name: 'Acme Naturals',
  taxNumber: '123456789 RT0001',
  address: ADDRESS,
};
const RAISED_BY = {
  name: 'Wei Chen',
  jobTitle: 'Purchasing',
  workPhone: '604-555-0100',
};
const PARTIES = {
  sellerName: SELLER.name,
  sellerTaxNumber: SELLER.taxNumber,
  sellerLine1: ADDRESS.line1,
  sellerLine2: null,
  sellerCity: ADDRESS.city,
  sellerRegion: ADDRESS.region,
  sellerPostalCode: ADDRESS.postalCode,
  sellerCountry: ADDRESS.country,
  billToName: 'Northside Pharmacy',
  billToLine1: '9 Harbour Rd',
  billToLine2: null,
  billToCity: 'Burnaby',
  billToRegion: 'BC',
  billToPostalCode: 'V5C 1A1',
  billToCountry: 'CA',
};
/** Two lines taxed and one not: GST on $125.00, which no line amounts to. */
const LINES = [
  {
    sku: 'B12-60CT',
    description: 'Vitamin B12 500 mcg, 60 capsules',
    secondDescription: null,
    quantity: '10.0000',
    unitPrice: '6.2500',
    taxCodeName: 'GST',
    netAmount: '62.5000',
  },
  {
    sku: 'FOCUS-60CT',
    description: 'Focus capsules',
    secondDescription: null,
    quantity: '5.0000',
    unitPrice: '12.5000',
    taxCodeName: 'GST',
    netAmount: '62.5000',
  },
  {
    sku: 'SCOOP',
    description: 'Scoop',
    secondDescription: null,
    quantity: '1.0000',
    unitPrice: '12.5000',
    taxCodeName: null,
    netAmount: '12.5000',
  },
];
const TAXES = [
  { name: 'GST', rate: '5.0000', taxableAmount: '125.0000', amount: '6.2500' },
];

const slip: PackingSlip = {
  id: '6f1c2a40-0000-4000-8000-000000000001',
  createdAt: new Date('2026-11-30T18:00:00Z'),
  carrier: 'UPS',
  trackingNumber: '1Z999AA10123456784',
  note: null,
  voidedAt: null,
  voidReason: null,
  fromLocationName: 'Shelf 1-A',
  shippedFrom: { siteName: 'Main', address: ADDRESS },
  organizationName: SELLER.name,
  language: 'en',
  secondLanguage: null,
  order: {
    id: '6f1c2a40-0000-4000-8000-000000000002',
    number: 'SO-000017',
    reference: 'PO-4471',
    partnerName: 'Northside Pharmacy',
  },
  shipTo: { label: null, ...ADDRESS, line1: '9 Harbour Rd' },
  items: [
    {
      sku: 'B12-60CT',
      description: 'Vitamin B12 500 mcg, 60 capsules',
      unitOfMeasure: 'each',
      lotCode: 'B12-2609',
      expiresAt: '2028-07-17',
      expiry: 'date',
      quantity: '20.0000',
    },
  ],
};

const invoice: InvoiceDetail = {
  ...PARTIES,
  id: '6f1c2a40-0000-4000-8000-000000000003',
  number: 'INV-000031',
  status: 'issued',
  orderId: slip.order.id,
  orderNumber: 'SO-000017',
  orderReference: 'PO-4471',
  shipmentId: slip.id,
  partnerId: '6f1c2a40-0000-4000-8000-000000000004',
  partnerName: 'Northside Pharmacy',
  currency: 'CAD',
  invoiceDate: '2026-11-30',
  dueDate: '2026-12-30',
  note: null,
  subtotal: '137.5000',
  taxTotal: '6.2500',
  total: '143.7500',
  shipToLabel: null,
  shipToLine1: null,
  shipToLine2: null,
  shipToCity: null,
  shipToRegion: null,
  shipToPostalCode: null,
  shipToCountry: null,
  issuedAt: new Date('2026-11-30T18:00:00Z'),
  voidedAt: null,
  voidReason: null,
  lines: LINES.map((line, at) => ({
    ...line,
    id: `line-${at}`,
    orderLineId: `order-line-${at}`,
    variantId: `variant-${at}`,
    taxCodeId: line.taxCodeName ? 'gst' : null,
  })),
  taxes: TAXES,
  preview: null,
  creditNotes: [],
  language: 'en',
  secondLanguage: null,
};

const creditNote: CreditNoteDetail = {
  ...PARTIES,
  id: '6f1c2a40-0000-4000-8000-000000000005',
  number: 'CN-000004',
  invoiceId: '6f1c2a40-0000-4000-8000-000000000006',
  invoiceNumber: 'INV-000012',
  invoiceDate: '2026-11-12',
  currency: 'CAD',
  creditDate: '2026-12-02',
  reason: 'Damaged in transit',
  isVoid: false,
  subtotal: '137.5000',
  taxTotal: '6.2500',
  total: '143.7500',
  lines: LINES.map((line, at) => ({
    ...line,
    id: `credit-line-${at}`,
    invoiceLineId: `line-${at}`,
    netAmount: line.netAmount,
  })),
  taxes: TAXES,
  language: 'en',
  secondLanguage: null,
};

const proForma: ProForma = {
  orderNumber: 'SO-000017',
  orderReference: 'PO-4471',
  madeAt: new Date('2026-11-30T18:00:00Z'),
  currency: 'CAD',
  language: 'en',
  secondLanguage: null,
  seller: SELLER,
  customerName: 'Northside Pharmacy',
  billTo: { ...ADDRESS, line1: '9 Harbour Rd' },
  shipTo: null,
  lines: LINES,
  amounts: {
    lines: [],
    taxes: TAXES,
    subtotal: '137.5000',
    taxTotal: '6.2500',
    total: '143.7500',
  },
};

const purchaseOrder: PurchaseOrderPrint = {
  number: 'PO-000045',
  status: 'confirmed',
  createdAt: new Date('2026-11-30T18:00:00Z'),
  expectedAt: '2026-12-14',
  reference: 'Q-2026-118',
  note: 'Deliver to dock 3',
  language: 'en',
  secondLanguage: null,
  seller: SELLER,
  supplierName: 'Pacific Capsule Supply',
  supplierAddress: { ...ADDRESS, line1: '77 Industrial Way' },
  deliverTo: { name: 'Main', address: ADDRESS },
  lines: [
    {
      sku: 'GEL-00',
      description: 'Gelatin capsules',
      secondDescription: null,
      quantity: '20.0000',
      unitOfMeasure: 'box',
      unitPrice: '45.0000',
      currency: 'CAD',
      amount: '900.0000',
    },
  ],
  totals: [{ currency: 'CAD', amount: '900.0000' }],
  raisedBy: RAISED_BY,
};

const returnAuthorization: ReturnAuthorizationPrint = {
  number: 'RMA-000008',
  status: 'open',
  createdAt: new Date('2026-12-01T18:00:00Z'),
  orderNumber: 'SO-000017',
  invoiceNumber: 'INV-000012',
  reason: 'Two bottles arrived cracked',
  expectsGoods: true,
  note: null,
  language: 'en',
  secondLanguage: null,
  seller: SELLER,
  customerName: 'Northside Pharmacy',
  customerAddress: { ...ADDRESS, line1: '9 Harbour Rd' },
  sendBackTo: { name: 'Main', address: ADDRESS },
  lines: [
    {
      sku: 'FOCUS-60CT',
      description: 'Focus capsules',
      secondDescription: null,
      quantity: '2.0000',
      resolution: 'credit',
    },
  ],
  raisedBy: RAISED_BY,
};

/** Shipped back, its paper with every field (ADR-098, R7). */
const supplierReturn: SupplierReturnPrint = {
  number: 'SR-000007',
  status: 'sent',
  createdAt: new Date('2026-12-05T18:00:00Z'),
  supplierReturnNumber: 'PX-RMA-8821',
  orderNumber: 'PO-000031',
  reference: 'Q-7719',
  note: 'Seals broken on arrival',
  carrier: 'Purolator',
  trackingNumber: '3312 8840 119',
  collectedBy: 'R. Singh',
  language: 'en',
  secondLanguage: null,
  seller: SELLER,
  shipFrom: { name: 'Main', address: ADDRESS },
  supplierName: 'Pacific Extracts',
  supplierAddress: { ...ADDRESS, line1: '88 Mill Street' },
  lines: [
    {
      sku: 'VITC-100',
      description: 'Vitamin C 500 mg, 100 tablets',
      secondDescription: null,
      unitOfMeasure: 'box',
      reason: 'damaged',
      answerWanted: 'credit',
      lotCode: 'VC-0402',
      supplierLot: 'L2611-A',
      expiresAt: '2027-06-30',
      quantity: '12.0000',
    },
  ],
};

/** Handed over, part of it back, its paper with every field (ADR-099, R9). */
const goodsOnLoan: LentRecordPrint = {
  number: 'LN-000012',
  kind: 'loan',
  status: 'lent',
  createdAt: new Date('2026-11-28T18:00:00Z'),
  handedOver: true,
  settledInPart: true,
  anySold: false,
  purpose: 'show',
  expectedBack: '2026-12-16',
  asOf: '2026-12-15',
  theirReference: 'REP-4471',
  contact: 'Li Wei · 604-555-0142',
  note: 'Bring back the case too',
  receivedBy: 'W. Li',
  handOverMinDaysLeft: null,
  language: 'en',
  secondLanguage: null,
  seller: SELLER,
  shipFrom: { name: 'Main', address: ADDRESS },
  holderName: 'Acme Retail',
  holderAddress: { ...ADDRESS, line1: '88 Harbour Road' },
  whoAndWhere: null,
  lines: [
    {
      sku: 'VITC-100',
      description: 'Vitamin C 500 mg, 100 tablets',
      secondDescription: null,
      unitOfMeasure: 'each',
      lotCode: 'VC-0402',
      expiresAt: '2027-03-01',
      quantity: '12.0000',
      sold: '0.0000',
      back: '8.0000',
      stillWithThem: '4.0000',
      underStoreMinimum: false,
    },
  ],
};

/**
 * Sent to a store, part of it sold and part back: its statement with
 * every field, as of the day printed (ADR-099, amended, R10, CE3).
 */
const goodsOnConsignment: LentRecordPrint = {
  number: 'CSG-000003',
  kind: 'consignment',
  status: 'lent',
  createdAt: new Date('2026-10-30T18:00:00Z'),
  handedOver: true,
  settledInPart: true,
  anySold: true,
  purpose: null,
  expectedBack: '2027-01-08',
  asOf: '2026-12-14',
  theirReference: 'CON-2210',
  contact: 'Dana Li · 604-555-0188',
  note: 'Keep on the front shelf',
  receivedBy: 'D. Li',
  handOverMinDaysLeft: null,
  language: 'en',
  secondLanguage: null,
  seller: SELLER,
  shipFrom: { name: 'Main', address: ADDRESS },
  holderName: 'Harbour Health',
  holderAddress: { ...ADDRESS, line1: '88 Water Street' },
  whoAndWhere: null,
  lines: [
    {
      sku: 'FOCUS-60CT',
      description: 'Focus capsules',
      secondDescription: null,
      unitOfMeasure: 'bottle',
      lotCode: 'L-2610-02',
      expiresAt: '2027-10-01',
      quantity: '24.0000',
      sold: '18.0000',
      back: '1.0000',
      stillWithThem: '5.0000',
      underStoreMinimum: false,
    },
  ],
};

/**
 * Part of it given back, its paper with every field: an item and a line
 * in words (ADR-099, R14).
 */
const goodsBorrowed: BorrowedRecordPrint = {
  number: 'BW-000003',
  status: 'borrowed',
  createdAt: new Date('2026-11-20T18:00:00Z'),
  settledInPart: true,
  purpose: 'to_use',
  giveBackBy: '2027-01-15',
  theirReference: 'Loan 7731',
  contact: 'Dr. Chen · 604-555-0177',
  conditionOnArrival: 'Good, with its case and power cord',
  note: 'Calibrate before it goes back',
  language: 'en',
  secondLanguage: null,
  seller: SELLER,
  keptAt: { name: 'Main', address: ADDRESS },
  ownerName: 'Pacific Labs',
  ownerAddress: { ...ADDRESS, line1: '7 Quay Street' },
  lines: [
    {
      sku: 'VITC-100',
      description: 'Vitamin C 500 mg, 100 tablets',
      secondDescription: null,
      unitOfMeasure: 'each',
      lotOrSerial: 'L-5520',
      quantity: '6.0000',
      givenBack: '2.0000',
      stillHere: '4.0000',
    },
    {
      sku: null,
      description: 'Moisture analyser, model MA-50',
      secondDescription: null,
      unitOfMeasure: null,
      lotOrSerial: 'SN 48-2231',
      quantity: '1.0000',
      givenBack: '0.0000',
      stillHere: '1.0000',
    },
  ],
};

const DOCUMENTS = {
  'packing slip': (doc: DocumentText) => packingSlipDocument(slip, doc),
  invoice: (doc: DocumentText) => invoiceDocument(invoice, doc),
  'credit note': (doc: DocumentText) => creditNoteDocument(creditNote, doc),
  'pro forma': (doc: DocumentText) => proFormaDocument(proForma, doc),
  'purchase order': (doc: DocumentText) =>
    purchaseOrderDocument(purchaseOrder, doc),
  'return authorization': (doc: DocumentText) =>
    returnAuthorizationDocument(returnAuthorization, doc),
  'supplier return': (doc: DocumentText) =>
    supplierReturnDocument(supplierReturn, doc),
  'goods on loan': (doc: DocumentText) => lentRecordDocument(goodsOnLoan, doc),
  'goods on consignment': (doc: DocumentText) =>
    lentRecordDocument(goodsOnConsignment, doc),
  'goods borrowed': (doc: DocumentText) =>
    borrowedRecordDocument(goodsBorrowed, doc),
};
type Name = keyof typeof DOCUMENTS;
const NAMES = Object.keys(DOCUMENTS) as Name[];

/**
 * Each run of text a drawing holds, its pieces joined: a line as the paper
 * prints it, whatever its fonts and colours.
 */
function runsOf(node: unknown): string[] {
  if (Array.isArray(node)) return node.flatMap(runsOf);
  if (!node || typeof node !== 'object') return [];
  if ('text' in node) return [joined(node.text)];
  return Object.entries(node)
    .filter(([key]) => key !== 'image')
    .flatMap(([, value]) => runsOf(value));
}

function joined(text: unknown): string {
  if (typeof text === 'string') return text;
  if (Array.isArray(text)) return text.map(joined).join('');
  if (text && typeof text === 'object' && 'text' in text) {
    return joined(text.text);
  }
  return '';
}

const runs = (name: Name, doc: DocumentText) =>
  runsOf((DOCUMENTS[name](doc) as TDocumentDefinitions).content);

/** A page's foot, page 1 of 2. */
const foot = (doc: DocumentText) =>
  runsOf(
    pageFooter(doc, 'Packing slip · SO-000017')(1, 2, {
      width: 612,
      height: 792,
      orientation: 'portrait',
    }),
  );

/** A document's text, a run to a line, then its foot's. */
const text = (name: Name, doc: DocumentText) =>
  [...runs(name, doc), ...foot(doc)].join('\n');

describe('a document in one language', () => {
  /**
   * Not a character differs from before #747, its dates in its own
   * language's way included: each file under __text__/ was written from the
   * documents as they were before it, and a change never rewrites one.
   */
  it('prints each of the ten as before, in English and in Chinese', async () => {
    for (const name of NAMES) {
      for (const language of ['en', 'zh-Hans'] as const) {
        const file = `${name.replaceAll(' ', '-')}.${language}.txt`;
        await expect(
          text(name, documentText(language, null, 'CA', 'UTC')),
          file,
        ).toMatchFileSnapshot(join(__dirname, '__text__', file));
      }
    }
  });
});

/**
 * A document in two languages prints a label in each and its value once
 * (#747), as the canvas's row "Orders v5" draws it. The labels' words are
 * typed here, since the point is the line exactly as printed: its slash,
 * its colon and where the value sits.
 */
describe('a document in two languages', () => {
  const englishChinese = documentText('en', 'zh-Hans', 'CA', 'UTC');
  const chineseEnglish = documentText('zh-Hans', 'en', 'CA', 'UTC');
  const frenchEnglish = documentText('fr-CA', 'en', 'CA', 'UTC');

  /** The values each document prints, every one of them once. */
  const VALUES: Record<Name, string[]> = {
    'packing slip': [
      '2026-11-30',
      'SO-000017',
      'PO-4471',
      'UPS',
      '1Z999AA10123456784',
      '2028-07-17',
    ],
    invoice: [
      '2026-11-30',
      '2026-12-30',
      'PO-4471',
      '123456789 RT0001',
      '5%',
      '125.00',
      '(CAD)',
    ],
    'credit note': [
      '2026-12-02',
      'INV-000012',
      '2026-11-12',
      'Damaged in transit',
      '123456789 RT0001',
      '5%',
      '125.00',
      '(CAD)',
    ],
    'pro forma': [
      'SO-000017',
      '2026-11-30',
      'PO-4471',
      '123456789 RT0001',
      '5%',
      '125.00',
      '(CAD)',
    ],
    'purchase order': [
      '2026-11-30',
      '2026-12-14',
      'Q-2026-118',
      '123456789 RT0001',
      '(CAD)',
      'Deliver to dock 3',
      'Wei Chen',
      '604-555-0100',
    ],
    'return authorization': [
      '2026-12-01',
      'SO-000017',
      'INV-000012',
      'Two bottles arrived cracked',
      'Wei Chen',
      '604-555-0100',
    ],
    'supplier return': [
      '2026-12-05',
      'PX-RMA-8821',
      'PO-000031',
      'Q-7719',
      '123456789 RT0001',
      'L2611-A',
      '2027-06-30',
      'Purolator',
      '3312 8840 119',
      'Seals broken on arrival',
    ],
    'goods on loan': [
      '2026-11-28',
      'REP-4471',
      'Li Wei · 604-555-0142',
      '2026-12-16',
      'VC-0402',
      '2027-03-01',
      'Bring back the case too',
      'W. Li',
    ],
    'goods on consignment': [
      '2026-10-30',
      'CON-2210',
      '2026-12-14',
      'Dana Li · 604-555-0188',
      '2027-01-08',
      'L-2610-02',
      '2027-10-01',
      'Keep on the front shelf',
      'D. Li',
    ],
    'goods borrowed': [
      '2026-11-20',
      'Loan 7731',
      'Dr. Chen · 604-555-0177',
      '2027-01-15',
      'Good, with its case and power cord',
      'L-5520',
      'SN 48-2231',
      'Moisture analyser, model MA-50',
      'Calibrate before it goes back',
    ],
  };

  const timesIn = (words: string, value: string) =>
    words.split(value).length - 1;

  it('prints each value of the ten once, its dates as YYYY-MM-DD', () => {
    for (const name of NAMES) {
      for (const doc of [englishChinese, chineseEnglish]) {
        // A value's spaces do not break: counted as the spaces they show.
        const words = runs(name, doc).join('\n').replaceAll('\u00a0', ' ');
        for (const value of VALUES[name]) {
          expect(timesIn(words, value), `${name}: ${value}`).toBe(1);
        }
        // Neither language's own way: "Nov 30, 2026", 2026年11月30日.
        expect(words, name).not.toMatch(/[A-Z][a-z]{2} \d{1,2}, \d{4}/);
        expect(words, name).not.toMatch(/\d{4}年/);
      }
    }
  });

  it('keeps a colon once where the phrase has one, the first language’s way, and none where it has none', () => {
    const slip = (doc: DocumentText) => runs('packing slip', doc);
    expect(slip(englishChinese)).toEqual(
      expect.arrayContaining([
        'Shipped / 发货日期 2026-11-30',
        'Order / 订单 SO-000017',
        'Your order / 贵方订单 PO-4471',
        'Carrier / 承运商: UPS',
        'Tracking / 运单号: 1Z999AA10123456784',
      ]),
    );
    // With Chinese first, the Chinese colon, which carries its own space.
    expect(slip(chineseEnglish)).toEqual(
      expect.arrayContaining([
        '发货日期 / Shipped 2026-11-30',
        '承运商 / Carrier：UPS',
        '运单号 / Tracking：1Z999AA10123456784',
      ]),
    );
    // French puts a no-break space before its colon.
    expect(slip(frenchEnglish)).toContain('Transporteur / Carrier\u00a0: UPS');

    expect(runs('credit note', englishChinese)).toContain(
      'Reason / 原因: Damaged in transit',
    );
    expect(runs('credit note', chineseEnglish)).toContain(
      '原因 / Reason：Damaged in transit',
    );
    // Raised by has a colon in Chinese alone, so only with Chinese first;
    // what was typed once, punctuated the first language's way.
    expect(runs('purchase order', englishChinese)).toContain(
      'Raised by / 经办人 Wei Chen, Purchasing · 604-555-0100',
    );
    expect(runs('purchase order', chineseEnglish)).toContain(
      '经办人 / Raised by：Wei Chen，Purchasing · 604-555-0100',
    );
  });

  it('prints a sentence as a label and its values, Credits and Voids staying with the label', () => {
    expect(runs('credit note', englishChinese)).toContain(
      'Credits invoice / 冲减发票 INV-000012\u00a0·\u00a02026-11-12',
    );
    expect(
      runsOf(
        creditNoteDocument({ ...creditNote, isVoid: true }, englishChinese)
          .content,
      ),
    ).toContain('Voids invoice / 作废发票 INV-000012\u00a0·\u00a02026-11-12');
    expect(runs('return authorization', englishChinese)).toContain(
      'From / 寄件方 Northside Pharmacy',
    );
    // The supplier return's numbers and the purchase's, each once.
    expect(runs('supplier return', englishChinese)).toEqual(
      expect.arrayContaining([
        'Supplier’s return number / 供应商退货编号 PX-RMA-8821',
        'Purchase order / 采购订单 PO-000031',
        'Supplier’s reference / 供应商参考号 Q-7719',
        'Carrier / 承运商: Purolator',
      ]),
    );
    expect(runs('supplier return', chineseEnglish)).toEqual(
      expect.arrayContaining([
        '供应商退货编号 / Supplier’s return number PX-RMA-8821',
        '运单号 / Tracking：3312\u00a08840\u00a0119',
      ]),
    );
    // Goods on loan's labels in both, why in both, the figures once.
    expect(runs('goods on loan', englishChinese)).toEqual(
      expect.arrayContaining([
        'Goods on loan / 借出单',
        'Your reference / 贵方编号 REP-4471',
        'HELD BY / 持有方',
        'For a show / 参展',
        'Still with you / 仍在贵处',
        'These goods remain the property of Acme Naturals. They are lent, not sold, and are to be given back by the day above.',
        '以上货物仍归 Acme Naturals 所有，为借出而非出售，请于上述日期前归还。',
      ]),
    );
    // Goods on consignment's: who sends them, the statement's day and its
    // figures, and the store's own block, each label in both (CE3).
    expect(runs('goods on consignment', englishChinese)).toEqual(
      expect.arrayContaining([
        'Goods on consignment / 寄售单',
        'As of / 截至 2026-12-14',
        'FROM / 发货方',
        'NEXT REPORT DUE / 下次对账日',
        'Sent / 交出',
        'Sold / 已售出',
        'Back / 已取回',
        'Still with you / 仍在您处',
        'These goods remain the property of Acme Naturals until sold.',
        '售出之前，货物仍归 Acme Naturals 所有。',
        'CONFIRMED BY THE STORE / 对方确认以上数量',
      ]),
    );
    expect(runs('goods on consignment', englishChinese)).not.toEqual(
      expect.arrayContaining(['WHY / 用途']),
    );
    // Borrowed goods' too: the owner's line names both parties once each.
    expect(runs('goods borrowed', englishChinese)).toEqual(
      expect.arrayContaining([
        'Borrowed goods / 借入单',
        'Your reference / 贵方编号 Loan\u00a07731',
        'FROM / 借出方',
        'To use / 使用',
        'Still with us / 仍在我方',
        'GIVEN BACK BY / 归还人',
        'These goods remain the property of Pacific Labs. They are lent to Acme Naturals, not sold, and are to be given back by the day above.',
        '以上货物仍归 Pacific Labs 所有，为借给 Acme Naturals 而非出售，应于上述日期前归还。',
      ]),
    );
  });

  it('says the shared parts once: the tax number, a tax, the total and the page, Page once in French and English', () => {
    expect(runs('invoice', englishChinese)).toEqual(
      expect.arrayContaining([
        'Tax registration / 税号 123456789\u00a0RT0001',
        'GST 5% on / 计税金额 $125.00',
        'Total / 合计 (CAD)',
      ]),
    );
    expect(runs('purchase order', englishChinese)).toContain(
      'Total of priced lines / 已标价项目合计 (CAD)',
    );
    expect(foot(englishChinese)).toContain('Page / 页码 1\u00a0/\u00a02');
    expect(foot(chineseEnglish)).toContain('页码 / Page 1\u00a0/\u00a02');
    expect(foot(frenchEnglish)).toContain('Page 1\u00a0/\u00a02');
  });

  it('draws the label quieter than its value, and keeps a value whole but what was typed', () => {
    /** The pieces of the run that reads `line`, but its spaces. */
    const piecesOf = (name: Name, line: string) => {
      const found: unknown[] = [];
      const walk = (node: unknown): void => {
        if (Array.isArray(node)) node.forEach(walk);
        else if (node && typeof node === 'object') {
          if ('text' in node && joined(node.text) === line) found.push(node);
          else Object.values(node).forEach(walk);
        }
      };
      walk(DOCUMENTS[name](englishChinese).content);
      expect(found, line).toHaveLength(1);
      const [run] = found as { text: Record<string, unknown>[] }[];
      return run.text.filter((piece) => piece.text !== ' ');
    };

    // The label in each language quieter, the value in the text's own.
    const tracking = piecesOf(
      'packing slip',
      'Tracking / 运单号: 1Z999AA10123456784',
    );
    for (const label of tracking.slice(0, -1)) {
      expect(label.color).toBeDefined();
    }
    expect(tracking.at(-1)).toEqual(
      expect.objectContaining({ text: '1Z999AA10123456784' }),
    );
    expect(tracking.at(-1)?.color).toBeUndefined();

    // A value's spaces do not break, so it moves to the next line whole.
    const taxNumber = piecesOf(
      'invoice',
      'Tax registration / 税号 123456789\u00a0RT0001',
    );
    expect(taxNumber.at(-1)?.text).toBe('123456789\u00a0RT0001');

    // What a person typed wraps as text does.
    const reason = piecesOf('credit note', 'Reason / 原因: Damaged in transit');
    expect(reason.at(-1)?.text).toBe('Damaged in transit');
    expect(piecesOf('packing slip', 'Carrier / 承运商: UPS').at(-1)?.text).toBe(
      'UPS',
    );
  });
});

/**
 * A lot handed over under the store's minimum days left (ADR-099,
 * amended, CS29a): Goods on consignment prints it under the lot's expiry,
 * in each of the store's document languages, so the signature under
 * Received by covers it; a lot above it, and a loan's, print nothing more.
 */
describe('a lot under the store’s days, on Goods on consignment', () => {
  const under: LentRecordPrint = {
    ...goodsOnConsignment,
    handOverMinDaysLeft: 120,
    lines: [
      { ...goodsOnConsignment.lines[0], underStoreMinimum: true },
      {
        ...goodsOnConsignment.lines[0],
        lotCode: 'L-2702-01',
        expiresAt: '2028-02-01',
      },
    ],
  };
  const printed = (record: LentRecordPrint, doc: DocumentText) =>
    runsOf((lentRecordDocument(record, doc) as TDocumentDefinitions).content);

  it('prints the days beside that lot alone, in each language', () => {
    const english = printed(under, documentText('en', null, 'CA', 'UTC'));
    expect(english.filter((run) => run.startsWith('Under your'))).toEqual([
      'Under your 120 days',
    ]);
    expect(english[english.indexOf('Under your 120 days') - 1]).toBe(
      'Oct 1, 2027',
    );
    expect(
      printed(under, documentText('zh-Hans', 'en', 'CA', 'UTC')).filter((run) =>
        run.includes('120'),
      ),
    ).toEqual(['不足贵方要求的 120 天', 'Under your 120 days']);
  });

  it('prints nothing more without a minimum kept, or on a loan', () => {
    for (const record of [goodsOnConsignment, goodsOnLoan]) {
      expect(
        printed(record, documentText('en', null, 'CA', 'UTC')).some((run) =>
          run.startsWith('Under your'),
        ),
      ).toBe(false);
    }
  });
});
