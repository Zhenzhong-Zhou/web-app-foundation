import type { APIRequestContext } from '@playwright/test';

import {
  created,
  createLocation,
  createPartner,
  createProduct,
  daysFromNow,
  type SeededLocation,
  type SeededPartner,
  type SeededProduct,
} from './api';
import { onDatabase } from './database';
import { receive } from './stock';

/**
 * Lent and borrowed's scenes for the browser tests of ADR-099's
 * interaction table, each set up through the API in an organization of
 * the test's own; a record made late in the e2e database, since no route
 * takes a day already past (R2, R6).
 */

/** A lent record as the API sends it, the figures a test reads. */
export interface LentRecord {
  id: string;
  number: string;
  status: string;
  lines: {
    id: string;
    quantity: string;
    back: string;
    closed: string;
    stillWithThem: string;
    lots: {
      lotId: string | null;
      lotCode: string | null;
      quantity: string;
      stillWithThem: string;
    }[];
  }[];
  takeBacks: { id: string }[];
  closes: { id: string }[];
}

/**
 * The scene most rows start from: Pacific Labs, a partner; Main, a
 * shelf; E2E Vitamin C tracked by lot with VC-0410, 20 there, 200 days
 * off; E2E Bottle caps, not tracked, 50 there.
 */
export interface LendScene {
  partner: SeededPartner;
  main: SeededLocation;
  vitamin: SeededProduct;
  caps: SeededProduct;
  lotId: string;
}

export async function lendScene(api: APIRequestContext): Promise<LendScene> {
  const [partner, main] = await Promise.all([
    createPartner(api, { name: 'Pacific Labs' }),
    createLocation(api, { name: 'Main' }),
  ]);
  const [vitamin, caps] = await Promise.all([
    createProduct(api, {
      name: 'E2E Vitamin C',
      sku: 'E2E-VITC',
      tracksLots: true,
    }),
    createProduct(api, { name: 'E2E Bottle caps', sku: 'E2E-CAP' }),
  ]);
  const lotId = await receive(api, vitamin, main, '20', {
    code: 'VC-0410',
    expiresAt: daysFromNow(200),
  });
  await receive(api, caps, main, '50');
  return { partner, main, vitamin, caps, lotId: lotId! };
}

/** A lent record raised to a partner, nothing moved, 30 days off. */
export async function lend(
  api: APIRequestContext,
  partner: SeededPartner,
  lines: { product: SeededProduct; quantity: string }[],
  expectedBack = daysFromNow(30),
): Promise<LentRecord> {
  const { lentRecord } = await created<{ lentRecord: LentRecord }>(
    await api.post('/v1/lent-records', {
      data: {
        partnerId: partner.id,
        purpose: 'try_or_use',
        expectedBack,
        lines: lines.map(({ product, quantity }) => ({
          variantId: product.variantId,
          quantity,
        })),
      },
    }),
  );
  return lentRecord;
}

/** The record read again, its figures as they stand. */
export async function lentRecord(
  api: APIRequestContext,
  id: string,
): Promise<LentRecord> {
  const { lentRecord: record } = await created<{ lentRecord: LentRecord }>(
    await api.get(`/v1/lent-records/${id}`),
  );
  return record;
}

/** Handed over from a place by the proposal; the record as it stands. */
export async function handOver(
  api: APIRequestContext,
  record: LentRecord,
  from: SeededLocation,
): Promise<LentRecord> {
  const response = await api.post(`/v1/lent-records/${record.id}/hand-over`, {
    data: { fromLocationId: from.id },
  });
  if (response.status() !== 204) {
    throw new Error(`Hand over: ${response.status()} ${await response.text()}`);
  }
  return lentRecord(api, record.id);
}

/** Part of a line taken back in good condition onto a shelf. */
export async function takeBack(
  api: APIRequestContext,
  record: LentRecord,
  quantity: string,
  to: SeededLocation,
): Promise<void> {
  const line = record.lines[0]!;
  const response = await api.post(`/v1/lent-records/${record.id}/take-back`, {
    data: {
      piles: [
        {
          lineId: line.id,
          ...(line.lots[0]?.lotId && { lotId: line.lots[0].lotId }),
          quantity,
          condition: 'good',
          toLocationId: to.id,
        },
      ],
    },
  });
  if (response.status() !== 204) {
    throw new Error(`Take back: ${response.status()} ${await response.text()}`);
  }
}

/** A borrowed record as the API sends it. */
export interface BorrowedRecord {
  id: string;
  number: string;
  status: string;
  lines: { id: string; stillHere: string }[];
}

/** Another party's goods recorded here, in words, kept at a place. */
export async function borrow(
  api: APIRequestContext,
  owner: SeededPartner,
  keptAt: SeededLocation,
  giveBackBy = daysFromNow(10),
): Promise<BorrowedRecord> {
  const { borrowedRecord } = await created<{ borrowedRecord: BorrowedRecord }>(
    await api.post('/v1/borrowed-records', {
      data: {
        partnerId: owner.id,
        purpose: 'to_use',
        giveBackBy,
        lines: [
          {
            description: 'Moisture analyser, model MA-50',
            quantity: '2',
            locationId: keptAt.id,
          },
        ],
      },
    }),
  );
  return borrowedRecord;
}

/**
 * A record's day set `days` before today in the e2e database, so it is
 * late: no route takes a day already past (R2, R6), and a test cannot
 * wait for one to pass.
 */
export async function lateInDatabase(
  record: { id: string },
  kind: 'lent' | 'borrowed',
  days: number,
): Promise<void> {
  const [table, column] =
    kind === 'lent'
      ? ['lent_records', 'expected_back']
      : ['borrowed_records', 'give_back_by'];
  // The config stops the run when DATABASE_URL_E2E is missing.
  const { rows } = await onDatabase(
    process.env.DATABASE_URL_E2E as string,
    (connection) =>
      connection.query(
        `update ${table} set ${column} = $1 where id = $2 returning id`,
        [daysFromNow(-days), record.id],
      ),
  );
  if (rows.length !== 1) {
    throw new Error(`No ${kind} record ${record.id} to make late`);
  }
}
