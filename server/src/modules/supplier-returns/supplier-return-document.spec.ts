import { beforeAll, describe, expect, it } from 'vitest';

import { documentText } from '../../core/documents/document-text';
import { PdfRenderer } from '../../core/documents/pdf-renderer.service';
import { MARGIN } from '../../core/documents/sheet';
import { supplierReturnDocument } from './supplier-return-document';
import type { SupplierReturnPrint } from './supplier-return-print.service';

/** A4, the narrower of the two papers: 595.28 points wide. */
const A4_WIDTH = 595.28;

/** A line as pdfmake laid it out, where it fell on its page. */
interface LaidOutLine {
  x: number;
  inlines: { text: string; x: number; width: number }[];
}

const ADDRESS = {
  line1: '1200 Harbour Road',
  line2: null,
  city: 'Vancouver',
  region: 'BC',
  postalCode: 'V6B 1A1',
  country: 'Canada',
};

/** 100 characters, the most Ship back and its details take for each. */
const TRACKING = 'W'.repeat(100);
const CARRIER = 'M'.repeat(100);

function returnWith(
  secondLanguage: SupplierReturnPrint['secondLanguage'],
): SupplierReturnPrint {
  return {
    number: 'SR-000007',
    status: 'sent',
    createdAt: new Date('2026-12-05T18:00:00Z'),
    supplierReturnNumber: 'PX-RMA-8821',
    orderNumber: 'PO-000031',
    reference: 'Q-7719',
    note: null,
    carrier: CARRIER,
    trackingNumber: TRACKING,
    collectedBy: 'R. Singh',
    language: 'en',
    secondLanguage,
    seller: {
      name: 'Demo Supplements Ltd.',
      taxNumber: '123456789 RT0001',
      address: ADDRESS,
    },
    shipFrom: { name: 'Main warehouse', address: ADDRESS },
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
}

const renderer = new PdfRenderer();
beforeAll(() => renderer.onModuleInit());

/**
 * Each line the paper printed on A4, its text and its right edge, read
 * from pdfmake's pages as it laid them out.
 */
async function printed(sr: SupplierReturnPrint) {
  const doc = documentText(sr.language, sr.secondLanguage, 'CA', 'UTC');
  const pdf = await renderer
    .document(supplierReturnDocument(sr, doc), 'a4')
    .getStream();
  const pages = (
    pdf as unknown as {
      _pdfMakePages: { items: { type: string; item: LaidOutLine }[] }[];
    }
  )._pdfMakePages;
  return pages
    .flatMap((page) => page.items)
    .filter((item) => item.type === 'line')
    .map(({ item }) => ({
      text: item.inlines.map((inline) => inline.text).join(''),
      right: Math.max(
        ...item.inlines.map((inline) => item.x + inline.x + inline.width),
      ),
    }));
}

/** Every line within the right margin, and every character printed. */
async function expectOnThePaper(
  secondLanguage: SupplierReturnPrint['secondLanguage'],
) {
  const lines = await printed(returnWith(secondLanguage));

  for (const line of lines) {
    expect(line.right, line.text).toBeLessThanOrEqual(A4_WIDTH - MARGIN + 0.01);
  }
  const all = lines.map((line) => line.text).join('');
  expect(all.split('W').length - 1).toBe(TRACKING.length);
  expect(all.split('M').length - 1).toBeGreaterThanOrEqual(CARRIER.length);
}

describe('the supplier return’s PDF', () => {
  it('keeps a tracking number and a carrier of 100 characters on the paper (#785)', () =>
    expectOnThePaper(null));

  it('keeps them on the paper in two languages too (#785)', () =>
    expectOnThePaper('zh-Hans'));
});
