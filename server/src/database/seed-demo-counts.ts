import type { INestApplicationContext } from '@nestjs/common';

import { AUDIT_ACTIONS, type AuditAction } from '../core/audit/audit-actions';
import { LocationsService } from '../modules/locations/locations.service';
import { ProductsService } from '../modules/products/products.service';
import { CountSheetCountsService } from '../modules/stock/count-sheet-counts.service';
import { CountSheetSubmitService } from '../modules/stock/count-sheet-submit.service';
import {
  CountSheetsService,
  type SheetReader,
} from '../modules/stock/count-sheets.service';
import type { Audited } from './seed-demo-audit';
import { orderSteps } from './seed-demo-orders';

/**
 * What seed:demo holds for count sheets (ADR-101, R13): four items of their
 * own on three shelves of their own in Main, bought on PO-DEMO-22, so no
 * figure the manual checks name moves but Stock value's and the counts of
 * items and places.
 *
 * - **Submitted,** Count shelf 1: CNT-000001, four lines. CNT-CAP one short
 *   (19 of 20), one broken, CNT-JAR two over (32 of 30), CNT-LID matching (50), and
 *   CNT-BAG not counted; so two corrections, Damaged and Found (R16). CNT-JAR
 *   was sent back once, its first count 34 (R18).
 * - **To review,** Count shelf 2: CNT-000002, both lines counted, one short.
 * - **Counting,** Count shelf 3: CNT-000003, one line of two counted.
 *
 * Through the services, with the audit row each route writes, and read back,
 * so a change upstream that loses one of them fails the seed, and CI with it.
 */

/** What seed-demo.ts has made that this builds on. */
interface CountAnchors {
  actorId: string;
  siteId: string;
  supplierId: string;
}

/**
 * Each sheet's counts by item code; a code left out is not counted. One
 * under `first` is typed first, then sent back and counted as in `counts`;
 * one under `why` has its reason chosen at review.
 */
const SHEETS = [
  {
    shelf: 1,
    status: 'submitted',
    stock: { CAP: '20', JAR: '30', LID: '50', BAG: '40' },
    first: { JAR: '34' },
    counts: { CAP: '19', JAR: '32', LID: '50' },
    why: { CAP: { why: 'damaged', note: 'One cap cracked' } },
  },
  {
    shelf: 2,
    status: 'to_review',
    stock: { CAP: '12', JAR: '18' },
    first: {},
    counts: { CAP: '11', JAR: '18' },
    why: {},
  },
  {
    shelf: 3,
    status: 'counting',
    stock: { LID: '25', BAG: '15' },
    first: {},
    counts: { LID: '25' },
    why: {},
  },
] as const;

const ITEMS = {
  CAP: 'Bottle caps, 38 mm',
  JAR: 'Glass jars, 250 ml',
  LID: 'Jar lids, 70 mm',
  BAG: 'Kraft pouches, 100 g',
} as const;

type Code = keyof typeof ITEMS;

export async function addCountSheets(
  app: INestApplicationContext,
  audited: Audited,
  anchors: CountAnchors,
): Promise<string> {
  const products = app.get(ProductsService);
  const places = app.get(LocationsService);
  const sheets = app.get(CountSheetsService);
  const counting = app.get(CountSheetCountsService);
  const submitting = app.get(CountSheetSubmitService);
  const actor = anchors.actorId;
  const ordering = orderSteps(app, audited, actor);
  const reader: SheetReader = {
    userId: actor,
    locale: null,
    seesPlaces: true,
    correctsCounts: true,
  };
  const step = <T>(id: string, action: AuditAction, act: () => Promise<T>) =>
    audited(actor, { action, type: 'count_sheet', id }, act);

  const items = new Map<Code, string>();
  for (const code of Object.keys(ITEMS) as Code[]) {
    const made = await products.create({
      type: 'packaging',
      name: ITEMS[code],
      variant: { sku: `CNT-${code}`, unitOfMeasure: 'each' },
    });
    items.set(code, made.variants[0].id);
  }
  const itemOf = (code: Code) => items.get(code)!;

  // Bought whole, then received shelf by shelf.
  const delivered = await ordering.create({
    partnerId: anchors.supplierId,
    direction: 'purchase',
    reference: 'PO-DEMO-22',
    lines: (Object.keys(ITEMS) as Code[]).map((code) => ({
      variantId: itemOf(code),
      quantityOrdered: String(
        SHEETS.reduce(
          (sum, sheet) =>
            sum +
            Number((sheet.stock as Partial<Record<Code, string>>)[code] ?? 0),
          0,
        ),
      ),
      unitPrice: '0.2500',
      currency: 'CAD',
    })),
  });
  await ordering.setStatus(delivered.id, 'confirmed');

  const made: string[] = [];
  for (const sheet of SHEETS) {
    const shelf = await places.create({
      type: 'bin',
      name: `Count shelf ${sheet.shelf}`,
      code: `COUNT-${sheet.shelf}`,
      parentId: anchors.siteId,
    });
    for (const [code, quantity] of Object.entries(sheet.stock)) {
      const line = delivered.lines.find(
        (each) => each.variantId === itemOf(code as Code),
      );
      if (!line) throw new Error(`PO-DEMO-22 has no line for CNT-${code}`);
      await ordering.receive(delivered.id, line.id, {
        toLocationId: shelf.id,
        quantity,
      });
    }

    const { id } = await audited(
      actor,
      {
        action: AUDIT_ACTIONS.COUNT_SHEET_STARTED,
        type: 'count_sheet',
        id: (started: { id: string }) => started.id,
        body: { locationId: shelf.id },
        fields: ['locationId'],
      },
      () => sheets.start(shelf.id, actor),
    );
    const listed = await sheets.findById(id, reader);
    const lineOf = (code: string) => {
      const line = listed.lines.find((each) => each.sku === `CNT-${code}`);
      if (!line) throw new Error(`${listed.number} lists no CNT-${code}`);
      return line.id;
    };
    const count = async (counts: Record<string, string>) => {
      for (const [code, counted] of Object.entries(counts)) {
        await counting.saveCount(id, lineOf(code), counted, actor, reader);
      }
    };
    const finish = () =>
      step(id, AUDIT_ACTIONS.COUNT_SHEET_COUNTING_FINISHED, () =>
        counting.finish(id, actor),
      );

    await count({ ...sheet.counts, ...sheet.first });
    const again = Object.keys(sheet.first);
    if (again.length > 0) {
      await finish();
      await step(id, AUDIT_ACTIONS.COUNT_SHEET_SENT_BACK, () =>
        counting.countAgain(id, again.map(lineOf)),
      );
      await count(
        Object.fromEntries(
          Object.entries(sheet.counts).filter(([code]) => again.includes(code)),
        ),
      );
    }
    if (sheet.status !== 'counting') await finish();
    for (const [code, chosen] of Object.entries(sheet.why)) {
      await counting.saveWhy(id, lineOf(code), chosen, reader);
    }
    if (sheet.status === 'submitted') {
      await step(id, AUDIT_ACTIONS.COUNT_SHEET_SUBMITTED, () =>
        submitting.submit(id, actor),
      );
    }

    const read = await sheets.findById(id, reader);
    const counted = Object.keys(sheet.counts).length;
    if (
      read.status !== sheet.status ||
      read.countedCount !== counted ||
      read.lines.filter((line) => line.countedAgain).length !== again.length
    ) {
      throw new Error(
        `${read.number} should be ${sheet.status} with ${counted} counted, and is ${read.status} with ${read.countedCount}`,
      );
    }
    made.push(`${read.number} ${read.status}`);
  }

  return `Count sheets on three shelves of their own (ADR-101): ${made.join(', ')}`;
}
