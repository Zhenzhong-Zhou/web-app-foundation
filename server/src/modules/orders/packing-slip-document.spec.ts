import { beforeAll, describe, expect, it } from 'vitest';

import { documentText } from '../../core/documents/document-text';
import { PdfRenderer } from '../../core/documents/pdf-renderer.service';
import { MARGIN } from '../../core/documents/sheet';
import type { PackingSlip } from './dto/shipment-response.dto';
import { packingSlipDocument } from './packing-slip-document';

/** A4, the narrower of the two papers: 595.28 points wide. */
const A4_WIDTH = 595.28;

/** A line as pdfmake laid it out, where it fell on its page. */
interface LaidOutLine {
  x: number;
  inlines: { text: string; x: number; width: number }[];
}

const ADDRESS = {
  line1: '100 Main St',
  line2: null,
  city: 'Vancouver',
  region: 'BC',
  postalCode: 'V6B 1A1',
  country: 'Canada',
};

/** 100 characters, the most Edit shipment details takes for each field. */
const TRACKING = 'W'.repeat(100);
const CARRIER = 'M'.repeat(100);

function slipWith(secondLanguage: PackingSlip['secondLanguage']): PackingSlip {
  return {
    id: '6f1c2a40-0000-4000-8000-000000000001',
    createdAt: new Date('2026-11-30T18:00:00Z'),
    carrier: CARRIER,
    trackingNumber: TRACKING,
    note: null,
    voidedAt: null,
    voidReason: null,
    fromLocationName: 'Shelf 1-A',
    shippedFrom: { siteName: 'Main', address: ADDRESS },
    organizationName: 'Harbour Supply',
    language: 'en',
    secondLanguage,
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
}

/**
 * Each line the slip printed on A4, its text and its right edge, read from
 * pdfmake's pages as it laid them out.
 */
async function printed(slip: PackingSlip) {
  const doc = documentText(slip.language, slip.secondLanguage, 'CA', 'UTC');
  const pdf = await renderer
    .document(packingSlipDocument(slip, doc), 'a4')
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

const renderer = new PdfRenderer();
beforeAll(() => renderer.onModuleInit());

/** Every line within the right margin, and every character printed. */
async function expectOnThePaper(secondLanguage: PackingSlip['secondLanguage']) {
  const lines = await printed(slipWith(secondLanguage));

  for (const line of lines) {
    expect(line.right, line.text).toBeLessThanOrEqual(A4_WIDTH - MARGIN + 0.01);
  }
  // Wrapped inside its block, every character still printed.
  const all = lines.map((line) => line.text).join('');
  expect(all.split('W').length - 1).toBe(TRACKING.length);
  expect(all.split('M').length - 1).toBeGreaterThanOrEqual(CARRIER.length);
}

describe('the packing slip’s PDF', () => {
  it('keeps a tracking number and a carrier of 100 characters on the paper (#785)', () =>
    expectOnThePaper(null));

  it('keeps them on the paper in two languages too (#785)', () =>
    expectOnThePaper('fr-CA'));
});
