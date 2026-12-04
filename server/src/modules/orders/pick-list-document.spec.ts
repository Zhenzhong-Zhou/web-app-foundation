import { beforeAll, describe, expect, it } from 'vitest';

import { documentText } from '../../core/documents/document-text';
import { PdfRenderer } from '../../core/documents/pdf-renderer.service';
import { MARGIN } from '../../core/documents/sheet';
import { printablePickList } from './pick-list-document';
import type { PickListPrint, PickListPrintLine } from './pick-lists.service';

/** A4, the narrower of the two papers: 595.28 points wide. */
const A4_WIDTH = 595.28;

/** A line as pdfmake laid it out, where it fell on its page. */
interface LaidOutLine {
  x: number;
  inlines: { text: string; x: number; width: number }[];
}

/**
 * Each line the pick list printed on A4, its text and its right edge, read
 * from pdfmake's pages as it laid them out: the PDF's own lines, not the
 * definition's runs, so a code broken over two lines reads broken.
 */
async function printed(skus: string[]) {
  const line: PickListPrintLine = {
    shelf: ['Blending room'],
    sku: '',
    description: 'Focus 60ct',
    unitOfMeasure: 'each',
    lotCode: 'FOC-2609-01',
    expiresAt: '2027-12-03',
    expiry: 'date',
    quantity: '238.0000',
  };
  const print: PickListPrint = {
    id: '00000000-0000-0000-0000-000000000001',
    number: 1,
    printedAt: new Date('2026-12-03T18:00:00Z'),
    language: 'en',
    order: {
      number: 'SO-000004',
      partnerName: 'Harbour Health',
      pickingNote: null,
      minDaysLeft: null,
    },
    place: { name: 'Main', path: [], hasPlacesInside: true },
    replaces: null,
    lines: skus.map((sku) => ({ ...line, sku })),
    missing: [],
  };
  const doc = documentText('en', null, 'CA', 'UTC');
  const pdf = await renderer
    .document(printablePickList(print).draw(doc), 'a4')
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

describe('the pick list’s PDF', () => {
  it('prints a code of 20 characters whole, on one line', async () => {
    // Broken at no hyphen; and 20 of the widest letter, which no column
    // beside the others would hold on A4.
    const codes = ['FOCUS-60CT-BOTTLE-XL', 'W'.repeat(20)];
    for (const code of codes) expect(code).toHaveLength(20);

    const lines = await printed(codes);

    // Each starts a line, its name after it.
    for (const code of codes) {
      expect(lines.map((line) => line.text)).toContain(`${code} Focus 60ct`);
    }
    for (const line of lines) {
      expect(line.right, line.text).toBeLessThanOrEqual(A4_WIDTH - MARGIN);
    }
  });

  it('wraps a longer code, and nothing runs off the page', async () => {
    // The longest a code may be, 64, of the widest letter.
    const code = 'W'.repeat(64);

    const lines = await printed([code]);

    // Over more than one line, each its own part of it.
    const parts = lines.flatMap((line) => /^W+/.exec(line.text) ?? []);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join('')).toBe(code);
    for (const line of lines) {
      expect(line.right, line.text).toBeLessThanOrEqual(A4_WIDTH - MARGIN);
    }
  });
});
