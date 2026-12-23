import { beforeAll, describe, expect, it } from 'vitest';

import type { Locale } from '../../common/locales';
import { documentText } from '../../core/documents/document-text';
import { PdfRenderer } from '../../core/documents/pdf-renderer.service';
import { MARGIN } from '../../core/documents/sheet';
import { printableCountSheet } from './count-sheet-document';
import type {
  CountSheetDetail,
  CountSheetLine,
} from './dto/count-sheet-response.dto';

/** A4, the narrower of the two papers: 595.28 points wide. */
const A4_WIDTH = 595.28;

/** What adding up floats may be off by, in points. */
const ROUNDING = 0.001;

/** A line as pdfmake laid it out, where it fell on its page. */
interface LaidOutLine {
  x: number;
  inlines: { text: string; x: number; width: number; trailingCut: number }[];
}

const AT = new Date('2026-12-21T17:20:00Z');

function line(more: Partial<CountSheetLine> = {}): CountSheetLine {
  return {
    id: 'line',
    locationId: 'a-03',
    locationName: 'A-03',
    locationCode: null,
    locationPath: ['Main'],
    variantId: 'variant',
    sku: 'VITC-60',
    description: 'Vitamin C 60 ct',
    lotId: 'lot',
    lotCode: 'VC-0310',
    expiresAt: '2027-06-30',
    expiry: 'date',
    unitOfMeasure: 'bottle',
    toCount: true,
    countedQuantity: null,
    countedByName: null,
    countedAt: null,
    countedAgain: false,
    ...more,
  };
}

/** A line of the record, counted with its book beside it. */
function recorded(more: Partial<CountSheetLine> = {}): CountSheetLine {
  return line({
    countedQuantity: '118.0000',
    countedByName: 'R. Chen',
    countedAt: AT,
    bookQuantity: '120.0000',
    bookReadAt: AT,
    difference: '-2.0000',
    result: 'short',
    why: 'damaged',
    whyNote: null,
    firstCountedQuantity: null,
    ...more,
  });
}

function sheet(
  lines: CountSheetLine[],
  more: Partial<CountSheetDetail> = {},
): CountSheetDetail {
  return {
    id: 'sheet',
    number: 'CNT-000008',
    status: 'counting',
    locationId: 'a-03',
    locationName: 'A-03',
    locationCode: null,
    locationPath: ['Main'],
    lineCount: lines.length,
    countedCount: lines.filter((each) => each.countedQuantity !== null).length,
    startedAt: AT,
    startedByName: 'M. Zhou',
    finishedAt: null,
    finishedByName: null,
    submittedAt: null,
    submittedByName: null,
    countedAndSubmittedByOne: false,
    needsAnotherSubmitter: false,
    cancelledAt: null,
    cancelledByName: null,
    lines,
    ...more,
  };
}

const SUBMITTED = {
  status: 'submitted',
  submittedAt: AT,
  submittedByName: 'M. Zhou',
} as const;

const renderer = new PdfRenderer();
beforeAll(() => renderer.onModuleInit());

/**
 * What the sheet printed on A4, read from pdfmake's pages as it laid them
 * out: each line of text with its right edge, and how many lines there
 * are to write a count on.
 */
async function printed(of: CountSheetDetail, language: Locale = 'en') {
  const doc = documentText(language, null, 'CA', 'UTC');
  const drawing = printableCountSheet({
    sheet: of,
    printedAt: AT,
    language,
  }).draw(doc);
  const pdf = await renderer.document(drawing, 'a4').getStream();
  const items = (
    pdf as unknown as {
      _pdfMakePages: {
        items: { type: string; item: LaidOutLine & { lineWidth?: number } }[];
      }[];
    }
  )._pdfMakePages.flatMap((page) => page.items);
  return {
    lines: items
      .filter(({ type }) => type === 'line')
      .map(({ item }) => ({
        text: item.inlines.map((inline) => inline.text).join(''),
        right: Math.max(
          // The space a line ends in draws nothing.
          ...item.inlines.map(
            (inline) =>
              item.x + inline.x + inline.width - (inline.trailingCut || 0),
          ),
        ),
      })),
    blanks: JSON.stringify(drawing.content).split('"canvas"').length - 1,
  };
}

const textOf = ({ lines }: Awaited<ReturnType<typeof printed>>) =>
  lines.map((each) => each.text);

describe('the count sheet’s PDF (ADR-101, R14)', () => {
  it('has a line to write on for each count still to be typed, and those typed already as text', async () => {
    const paper = await printed(
      sheet([
        line(),
        line({ sku: 'ZN-100', countedQuantity: '96.5000' }),
        // After a Count again of the others: closed, and never counted (J4).
        line({ sku: 'BOX-S', toCount: false }),
      ]),
    );

    expect(paper.blanks).toBe(1);
    expect(textOf(paper)).toEqual(
      expect.arrayContaining(['96.5', 'Not counted']),
    );
  });

  it('has nothing to write on once counting is finished', async () => {
    const paper = await printed(sheet([line()], { status: 'to_review' }));

    expect(paper.blanks).toBe(0);
    expect(textOf(paper)).toContain('Not counted');
  });

  it('names the shelf by its path below the place, only where the place has shelves', async () => {
    const zone = { locationId: 'main', locationName: 'Main', locationPath: [] };
    const b1 = { locationId: 'b-01', locationName: 'B-01' };
    const inside = await printed(
      sheet([line({ ...b1, locationPath: ['Main', 'Zone B'] })], zone),
    );
    expect(textOf(inside)).toEqual(
      expect.arrayContaining(['Shelf', 'Zone B › B-01']),
    );

    expect(textOf(await printed(sheet([line()])))).not.toContain('Shelf');
    // Nor for a reader who may not see places (96a).
    const unseen = { locationName: null, locationPath: [] };
    const words = textOf(
      await printed(
        sheet([line({ ...unseen, locationId: 'b-01' })], {
          ...unseen,
          locationId: 'main',
        }),
      ),
    );
    expect(words).not.toContain('Shelf');
    expect(words.join(' ')).not.toContain('null');
  });

  it('writes a record’s differences with their sign, its accuracy rounded down, and why each differs', async () => {
    const text = textOf(
      await printed(
        sheet(
          [
            recorded({ whyNote: 'Leaking' }),
            recorded({
              difference: '3.0000',
              result: 'over',
              why: 'found',
              countedAgain: true,
              firstCountedQuantity: '110.0000',
            }),
            recorded({ difference: '0.0000', result: 'matches', why: null }),
            recorded({
              countedQuantity: null,
              countedByName: null,
              countedAt: null,
              difference: null,
              result: 'not_counted',
              why: null,
            }),
          ],
          SUBMITTED,
        ),
      ),
    ).join('\n');

    for (const said of [
      '3 of 4 counted',
      'Accuracy 33% (1 of 3 lines counted match)',
      '−2 bottle',
      '+3 bottle',
      'Damaged · Leaking',
      'Found · Counted again · First count 110 bottle',
      'Not counted',
    ]) {
      expect(text).toContain(said);
    }
  });

  it.each([
    [0, '0 ligne comptée sur 3'],
    [1, '1 ligne comptée sur 3'],
    [2, '2 lignes comptées sur 3'],
  ])('agrees with the lines counted in French: %i', async (count, said) => {
    const none = { countedQuantity: null, countedByName: null };
    const lines = [0, 1, 2].map((at) =>
      at < count
        ? recorded()
        : recorded({
            ...none,
            countedAt: null,
            difference: null,
            result: 'not_counted',
            why: null,
          }),
    );
    expect(
      textOf(await printed(sheet(lines, SUBMITTED), 'fr-CA')).join('\n'),
    ).toContain(said);
  });

  it('runs nothing off A4, in any language, with the longest codes and figures', async () => {
    const wide = {
      sku: 'W'.repeat(64),
      lotCode: 'W'.repeat(64),
      description: 'Medium bottle, amber glass, for the 60 count',
      locationId: 'deep',
      locationName: 'Shelf 1 beside the loading door',
      locationPath: ['Main', 'The long zone', 'Aisle'],
      bookQuantity: '123456.1234',
      countedQuantity: '123459.1234',
      difference: '3.0000',
    };
    const place = {
      locationId: 'main',
      locationName: 'Main',
      locationPath: [],
    };
    for (const language of ['en', 'fr-CA', 'zh-Hans'] as const) {
      for (const of of [
        sheet([line({ ...wide, countedQuantity: null })], place),
        sheet([recorded(wide)], { ...place, ...SUBMITTED }),
      ]) {
        for (const { text, right } of (await printed(of, language)).lines) {
          expect(right, `${language}: ${text}`).toBeLessThanOrEqual(
            A4_WIDTH - MARGIN + ROUNDING,
          );
        }
      }
    }
  });
});
