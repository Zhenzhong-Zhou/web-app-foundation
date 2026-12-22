import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  HttpException,
  type INestApplicationContext,
  Logger,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { TransactionRollbackError } from 'drizzle-orm';
import type { Pool } from 'pg';

import { AppModule } from '../src/app.module';
import { todayIn } from '../src/common/today';
import {
  ALL_PERMISSIONS,
  PERMISSIONS,
  SYSTEM_ROLE_PERMISSIONS,
} from '../src/core/authorization/permissions';
import { PermissionsService } from '../src/core/authorization/permissions.service';
import { PG_POOL } from '../src/database/database.tokens';
import type { VolumeManifest } from '../src/database/seed-volume';
import { runInTenantContext } from '../src/database/tenant-context';
import { TenantDb } from '../src/database/tenant-db.service';
import { CostsService } from '../src/modules/costs/costs.service';
import { HomeService } from '../src/modules/home/home.service';
import { InvoicesService } from '../src/modules/invoices/invoices.service';
import { BorrowedRecordListService } from '../src/modules/loans/borrowed-record-list.service';
import { BorrowedRecordsService } from '../src/modules/loans/borrowed-records.service';
import { HandOverService } from '../src/modules/loans/hand-over.service';
import { LentRecordListService } from '../src/modules/loans/lent-record-list.service';
import { LentRecordsService } from '../src/modules/loans/lent-records.service';
import { ReportSoldService } from '../src/modules/loans/report-sold.service';
import { OrderReceiptsService } from '../src/modules/orders/order-receipts.service';
import { OrdersService, sightOf } from '../src/modules/orders/orders.service';
import { PickListsService } from '../src/modules/orders/pick-lists.service';
import { ReturnsService } from '../src/modules/orders/returns.service';
import { ShipmentVoidsService } from '../src/modules/orders/shipment-voids.service';
import { ShipmentsService } from '../src/modules/orders/shipments.service';
import { ShippingService } from '../src/modules/orders/shipping.service';
import { PartnersService } from '../src/modules/partners/partners.service';
import { PriceListsService } from '../src/modules/price-lists/price-lists.service';
import { ProductionOrdersService } from '../src/modules/production-orders/production-orders.service';
import { ProductCategoriesService } from '../src/modules/products/product-categories.service';
import { ProductsService } from '../src/modules/products/products.service';
import {
  kindsVisibleWith,
  RecentService,
} from '../src/modules/recent/recent.service';
import { ReturnAuthorizationsService } from '../src/modules/return-authorizations/return-authorizations.service';
import { LookupService } from '../src/modules/search/lookup.service';
import {
  keepCodeFacts,
  MOST_PAST_SHARE,
} from '../src/modules/stock/code-facts';
import { CountSheetListService } from '../src/modules/stock/count-sheet-list.service';
import { CountSheetsService } from '../src/modules/stock/count-sheets.service';
import { LotTraceService } from '../src/modules/stock/lot-trace.service';
import { ReorderPointsReadsService } from '../src/modules/stock/reorder-points-reads.service';
import { StockGroupedService } from '../src/modules/stock/stock-grouped.service';
import { StockReadsService } from '../src/modules/stock/stock-reads.service';
import { WhereItStandsService } from '../src/modules/stock/where-it-stands.service';
import { ShipBackService } from '../src/modules/supplier-returns/ship-back.service';
import { SupplierReturnListService } from '../src/modules/supplier-returns/supplier-return-list.service';
import { SupplierReturnsService } from '../src/modules/supplier-returns/supplier-returns.service';
import { type Captured, QueryCapture } from './capture';
import { pickCategories } from './categories';
import { readManifest } from './manifest';
import { toUnits } from './quantity';
import { PLANS_SUFFIX, REPORTS } from './report';

/**
 * Query plans for the main list and ledger queries (ADR-051).
 *
 * Calls the real services in one seeded organization, records the SQL they
 * send, and runs EXPLAIN (ANALYZE, BUFFERS) on each statement inside a
 * transaction that is rolled back. Fails on a sequential scan of a large
 * table: a missing index shows up here before anyone feels it.
 *
 * Usage, from `server/`, against the volume seed's database (README):
 *
 *     NODE_ENV=test DATABASE_URL_TEST=$PERF_DB npm run perf:plans
 *     ... npm run perf:plans -- --scale large
 *
 * Large means at least --min-rows rows (default 10,000) by the planner's own
 * estimate, after a fresh ANALYZE. Below that a sequential scan is often the
 * right plan, and failing on it would teach people to ignore the check.
 */

/** The thirty days before today, as days and as instants (ADR-057). */
const NOW = Date.now();
const MONTH_DAYS = {
  from: new Date(NOW - 30 * 86_400_000).toISOString().slice(0, 10),
  to: new Date(NOW).toISOString().slice(0, 10),
};
const MONTH_INSTANTS = {
  from: new Date(NOW - 30 * 86_400_000).toISOString(),
  until: new Date(NOW).toISOString(),
};

/** The lookup as an owner sees it: every kind queried. */
const EVERY_PERMISSION = new Set(ALL_PERMISSIONS);
const EVERYTHING = sightOf(EVERY_PERMISSION);

/** Movements as an Owner reads them: each end's path, document and recipient. */
const EVERY_PART = { places: true, orders: true, runs: true, partners: true };

/**
 * Sequential scans that are the decision, not an accident. Each says why,
 * so the next person can tell whether the reason still holds. An entry with
 * no probe holds for every probe.
 */
const ALLOWED: { probe?: string; table: string; reason: string }[] = [
  {
    table: 'code_facts',
    reason:
      'The kept facts hold a row for each item of each organization, and ' +
      'with five organizations one holds a fifth of the table (25,005 ' +
      'rows at large), so the planner rightly reads it whole, in 1 to 2 ' +
      'ms. Its primary key (organization_id, variant_id) serves one ' +
      'organization once there are many: tried at large with ' +
      'enable_seqscan off, every probe that scans it plans a bitmap scan ' +
      'of code_facts_pkey instead, in about the same time (stock by code: 1.0 ' +
      'ms against 1.5). Remove this once the volume seeds more than five ' +
      'organizations, or once a probe plans code_facts_pkey without it.',
  },
  ...['valuation_pools', 'lots', 'product_variants'].map((table) => ({
    probe: 'valuation export',
    table,
    reason:
      'The export is every pool the organization holds, so reading them ' +
      'all is the report. Each join carries the organization, so a busier ' +
      'database reads no other tenant; the screen reads a page (ADR-094’s ' +
      'amendment, R6).',
  })),
  ...[
    'valuation',
    'valuation: a next page',
    'valuation: a search',
    'valuation: by value',
  ].flatMap((probe) =>
    ['valuation_pools', 'lots', 'product_variants'].map((table) => ({
      probe,
      table,
      reason:
        'Stock value’s page is sorted from every pool the find keeps, by ' +
        'a figure or a name worked out, not kept, so it reads them all, ' +
        'its names once an item; each join carries the organization, so a ' +
        'busier database reads no other tenant (ADR-094’s amendment, R6).',
    })),
  ),
  ...['valuation totals', 'valuation totals: a search'].flatMap((probe) =>
    ['valuation_pools', 'lots', 'product_variants'].map((table) => ({
      probe,
      table,
      reason:
        'Stock value’s total, its counts and whether any of it is ' +
        'provisional speak for every pool, whatever the find, so the ' +
        'totals read them all, once for a find and never for a page; ' +
        'each join carries the organization, so a busier database reads ' +
        'no other tenant (ADR-094’s amendment, R6).',
    })),
  ),
  {
    probe: 'orders: purchases partly received',
    table: 'partners',
    reason:
      'Partly received is the rarest label, none at large, so the page ' +
      'sums the lines of every confirmed purchase to fill none, the ' +
      'confirmed alone, as fulfillmentOf reads them (review 57); the ' +
      'planner walks the partners, under 1 ms of 87 to 128, and each ' +
      'one’s orders by orders_org_partner_idx. The time is the lines ' +
      'summed, not the partners: ADR-051 watches it, the label stored ' +
      'once it passes 150 ms at large.',
  },
  {
    probe: 'count sheets: the first page',
    table: 'count_sheet_lines',
    reason:
      'The page counts the lines of every sheet on it. At small it holds ' +
      'all 24 of the organization’s sheets, a fifth of the table, so the ' +
      'planner rightly reads it whole, in 1.3 ms. At large it reads it ' +
      'whole too, 244,473 rows in 13 ms, for 6 % of them. A lateral join, ' +
      'each sheet seeking its own lines, was tried: 0.8 and 4.9 ms and no ' +
      'scan, but at large 12,110 buffers against 5,756, the same heap ' +
      'pages read again and again, and it was to stay only within a fifth ' +
      'of them. Look again once the page’s time matters at large.',
  },
];

/**
 * What a void, a return or an undo may take on the pool with many late costs,
 * half the write budget (ADR-098, R4).
 */
const LATE_WALK_MS = 250;

interface Probe {
  name: string;
  run: () => Promise<unknown>;
  /**
   * A save: its reads are explained as any probe's, and every statement it
   * sends, a write too, is counted and printed beside the table.
   */
  counted?: true;
  /**
   * A plan kept on purpose though it grows with the data: past `ms` for
   * its slowest statement, the check fails, saying what to do then.
   */
  trigger?: { ms: number; then: string };
}

interface PlanNode {
  'Node Type': string;
  'Relation Name'?: string;
  Plans?: PlanNode[];
}

export interface Explained {
  probe: string;
  sql: string;
  planningMs: number;
  executionMs: number;
  seqScans: { table: string; rows: number; allowed: boolean }[];
  plan: PlanNode;
}

async function main(): Promise<number> {
  const logger = new Logger('PlanCheck');
  const minRows = Number(valueOf(process.argv, '--min-rows') ?? 10_000);

  const manifest = readManifest(valueOf(process.argv, '--scale'));
  if (typeof manifest === 'string') {
    logger.error(manifest);
    return 1;
  }

  // A filter on the organization then matches every row, so a full scan is
  // the right plan and a failure here says nothing about a busier database.
  if (manifest.organizations.length === 1) {
    logger.warn(
      'The manifest lists one organization, so every row is its own and a sequential scan is often the right plan. Seed with --organizations 2 or more (5 by default) for plans that mean something.',
    );
  }

  const org = manifest.organizations[0];

  const capture = new QueryCapture();
  capture.install();

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['warn', 'error'],
  });

  try {
    const pool = app.get<Pool>(PG_POOL);

    // The planner's view of this data, not of whatever was there before.
    await pool.query('analyze');
    const sizes = await tableSizes(pool);

    // The organization's time zone in each probe's context, as a request
    // carries it from the membership it reads (session-context), so a
    // probe counts the statements a request sends: without it each
    // today and time zone read the organization's row (review 41).
    const {
      rows: [zone],
    } = await pool.query<{ time_zone: string }>(
      'select time_zone from organizations where id = $1',
      [org.organizationId],
    );
    const context = {
      userId: org.userId,
      organizationId: org.organizationId,
      timeZone: zone?.time_zone,
    };
    const probes = await runInTenantContext(context, () =>
      buildProbes(app, org),
    );

    for (const probe of probes) {
      await runInTenantContext(context, () =>
        capture.during(probe.name, probe.run),
      );
    }

    const explained: Explained[] = [];
    for (const statement of capture.statements) {
      explained.push(await explain(pool, statement, sizes, minRows));
    }

    const violations = explained.flatMap((entry) =>
      entry.seqScans
        .filter((scan) => !scan.allowed)
        .map((scan) => ({ probe: entry.probe, ...scan })),
    );
    const slow = probes.flatMap(({ name, trigger }) => {
      if (!trigger) return [];
      const ms = slowestOf(explained, name);
      return ms > trigger.ms ? [{ probe: name, ms, trigger }] : [];
    });

    const markdown = summary(probes, explained, violations, slow, minRows);
    console.log(`\n${markdown}`);

    for (const probe of probes.filter(({ counted }) => counted)) {
      console.log(
        `\n${probe.name}: ${capture.sent.get(probe.name) ?? 0} statements sent, ${explained.filter((entry) => entry.probe === probe.name).length} of them reads.`,
      );
    }

    mkdirSync(REPORTS, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const path = join(REPORTS, `${stamp}-${manifest.scale}${PLANS_SUFFIX}`);
    writeFileSync(
      path,
      `${JSON.stringify({ scale: manifest.scale, minRows, explained }, null, 2)}\n`,
    );
    console.log(`\nPlans: ${path}`);

    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${markdown}\n`);
    }

    return violations.length > 0 || slow.length > 0 ? 1 : 0;
  } finally {
    await app.close();
  }
}

/**
 * A read made while the organization's kept facts are not read (ADR-095,
 * E15): its fill set back, or just past MOST_PAST_SHARE of its code rows
 * set past their day, for the read alone, then put back as they were. An
 * organization not filled reads so either way. The statements it sends do
 * not read the kept rows, so the plan check explains them as they ran.
 * Its own statements are updates, which the capture leaves out; `today`
 * is the organization's, found before the capture.
 */
async function whileNotKept<T>(
  pool: Pool,
  { organizationId, today }: { organizationId: string; today: string },
  state: 'not filled' | 'rows past their day',
  read: () => Promise<T>,
): Promise<T> {
  if (state === 'not filled') {
    const { rows } = await pool.query<{ filled_at: Date | null }>(
      `update code_fact_fills f set filled_at = null
       from code_fact_fills was
       where f.organization_id = $1 and was.organization_id = f.organization_id
       returning was.filled_at`,
      [organizationId],
    );
    try {
      return await read();
    } finally {
      await pool.query(
        'update code_fact_fills set filled_at = $2 where organization_id = $1',
        [organizationId, rows[0]?.filled_at ?? null],
      );
    }
  }

  const { rows: moved } = await pool.query<{
    variant_id: string;
    true_through: string | null;
  }>(
    `update code_facts k
     set true_through = $3::date - 1
     from (
       select p.variant_id from code_facts p
       where p.organization_id = $1
       order by p.variant_id
       limit (select floor(count(*) * $2::numeric)::int + 1
              from code_facts where organization_id = $1)
     ) past, code_facts was
     where k.organization_id = $1 and k.variant_id = past.variant_id
       and was.organization_id = $1 and was.variant_id = k.variant_id
     returning k.variant_id, was.true_through::text`,
    [organizationId, MOST_PAST_SHARE, today],
  );
  try {
    return await read();
  } finally {
    await pool.query(
      `update code_facts k set true_through = v.true_through::date
       from unnest($2::uuid[], $3::text[]) as v(variant_id, true_through)
       where k.organization_id = $1 and k.variant_id = v.variant_id`,
      [
        organizationId,
        moved.map((row) => row.variant_id),
        moved.map((row) => row.true_through),
      ],
    );
  }
}

/**
 * A save's last statement, keepCodeFacts over `codes`, in a transaction
 * rolled back, so the probe writes nothing; the capture keeps the
 * statement as the save sends it.
 */
async function savedAndRolledBack(
  tenantDb: TenantDb,
  codes: string[],
): Promise<void> {
  try {
    await tenantDb.transaction(async (tx, organizationId) => {
      await keepCodeFacts(tx, organizationId, codes);
      tx.rollback();
    });
  } catch (error) {
    if (!(error instanceof TransactionRollbackError)) throw error;
  }
}

/**
 * A write's reads, the write itself in a transaction rolled back, so the
 * probe writes nothing (review 56): the service's own transaction, which
 * it opens through TenantDb, is rolled back once the write is done, and
 * TenantDb is given back as it was. The capture keeps the reads alone.
 */
async function writtenAndRolledBack(
  tenantDb: TenantDb,
  write: () => Promise<unknown>,
): Promise<void> {
  // bind() is any here, strictBindCallApply being off in this repo.
  const original = tenantDb.transaction.bind(
    tenantDb,
  ) as TenantDb['transaction'];
  const rolledBack: TenantDb['transaction'] = (fn) =>
    original(async (tx, organizationId) => {
      const result = await fn(tx, organizationId);
      tx.rollback();
      return result;
    });
  tenantDb.transaction = rolledBack;
  try {
    await write();
  } catch (error) {
    if (!(error instanceof TransactionRollbackError)) throw error;
  } finally {
    Reflect.deleteProperty(tenantDb, 'transaction');
  }
}

/**
 * What the list screens and the ledger ask, in the first seeded
 * organization. Inputs (an order, a shelf, a cursor) are found first and
 * outside the capture, so only the query under test is explained.
 */
async function buildProbes(
  app: INestApplicationContext,
  org: VolumeManifest['organizations'][number],
): Promise<Probe[]> {
  const orders = app.get(OrdersService);
  const receipts = app.get(OrderReceiptsService);
  const stock = app.get(StockReadsService);
  const grouped = app.get(StockGroupedService);
  const standing = app.get(WhereItStandsService);
  const invoices = app.get(InvoicesService);
  const traces = app.get(LotTraceService);
  const shipping = app.get(ShippingService);
  const shipments = app.get(ShipmentsService);
  const pickLists = app.get(PickListsService);
  const costs = app.get(CostsService);
  const lookups = app.get(LookupService);
  const home = app.get(HomeService);
  const recent = app.get(RecentService);
  const access = app.get(PermissionsService);
  const products = app.get(ProductsService);
  const categories = app.get(ProductCategoriesService);
  const priceLists = app.get(PriceListsService);
  const partners = app.get(PartnersService);
  const reorder = app.get(ReorderPointsReadsService);
  const returns = app.get(ReturnsService);
  const rmas = app.get(ReturnAuthorizationsService);
  const runs = app.get(ProductionOrdersService);
  const voids = app.get(ShipmentVoidsService);
  const supplierReturns = app.get(SupplierReturnsService);
  const supplierReturnList = app.get(SupplierReturnListService);
  const shipBacks = app.get(ShipBackService);
  const lentList = app.get(LentRecordListService);
  const lentRecords = app.get(LentRecordsService);
  const handOvers = app.get(HandOverService);
  const reportSold = app.get(ReportSoldService);
  const borrowedList = app.get(BorrowedRecordListService);
  const borrowedRecords = app.get(BorrowedRecordsService);

  const firstOrders = await orders.list({ status: 'all' });
  const deepOrders = await cursorAfter(
    (before) => orders.list({ status: 'all', before }),
    20,
  );
  const deepMovements = await cursorAfter(
    (before) => stock.listMovements({ before }, 'en', EVERY_PART),
    20,
  );

  // A lot on a shelf: the Lot view lists lot-tracked stock alone.
  const [shelf] = (await grouped.byLot({ limit: 1 }, 'en', true)).entries;
  const deepLots = await cursorAfter(
    (before) => grouped.byLot({ before }, 'en', true),
    20,
  );
  if (!shelf) throw new Error('No lot-tracked stock: was this volume-seeded?');
  // A lot's whole code, as Stock value's find is given it; and its first
  // page's cursor, as Show 50 more sends it.
  const valuationLot = shelf.lotCode ?? '';
  // A lot's former code (ADR-094 amended, R10), as the volume seed gives
  // some lots one; with none yet, the shelf's own lot code, which reads
  // the same arms: its code, its supplier's lot and the former codes.
  const {
    rows: [former],
  } = await app
    .get<Pool>(PG_POOL)
    .query<{ code: string }>(
      'select code from lot_former_codes where organization_id = $1 order by changed_at desc limit 1',
      [org.organizationId],
    );
  const formerCode = former?.code ?? valuationLot;
  const { nextCursor: valuationNext } = await costs.valuation({}, 'zh-Hans');
  if (!valuationNext) throw new Error('One page of Stock value: seed again.');
  // A manifest written before the team (ADR-081) names nobody, and the
  // access probe would then send nothing and drop out without a word.
  if (!org.threeRoleMembershipId) {
    throw new Error('No member holding three made roles: seed again.');
  }

  const [priceList] = await priceLists.list({});
  if (!priceList) throw new Error('No price list: was this volume-seeded?');

  // An open sale to preview: what earliest expiry first reads before a ship.
  const sale = await firstSale(orders, grouped);

  // An order a return came back on, so its lot balances read both the
  // shipments and the returns: the volume seed receives each against an RMA.
  const [rma] = (await rmas.list({})).entries;
  if (!rma) throw new Error('No return authorization: was this volume-seeded?');

  // Items by a category, the top-level one with the most items beneath it,
  // so the filter reads its whole branch, and the bottom-level one under
  // it, as `npm run perf` picks them (ADR-092); and the second page sorted
  // by stock, which compares each row's sum with the cursor's.
  const { categories: tree } = await categories.list();
  const picked = pickCategories(tree);
  if (!picked?.bottom) {
    throw new Error(
      'No category under a top-level one: was this volume-seeded?',
    );
  }
  const byStock = await products.list({ sort: 'stock' }, 'zh-Hans');
  // An item with a code low, or any in stock, for Where it stands.
  const lowProductId = (
    (await grouped.byCode({ low: 'true', limit: 1 }, 'en')).entries[0] ??
    (await grouped.byCode({ limit: 1 }, 'en')).entries[0]
  ).productId;
  // The organization's today in its own zone (ADR-072), as its reads take
  // it, for the counts' probes of a fill not read.
  const pool = app.get<Pool>(PG_POOL);
  const {
    rows: [{ time_zone: timeZone }],
  } = await pool.query<{ time_zone: string }>(
    'select time_zone from organizations where id = $1',
    [org.organizationId],
  );
  const ours = {
    organizationId: org.organizationId,
    today: todayIn(timeZone),
  };
  // The code with the most lots, whose save reads the most for its
  // soonest expiry on hand.
  const {
    rows: [mostLots],
  } = await pool.query<{ variant_id: string }>(
    `select variant_id from lots where organization_id = $1
     group by variant_id order by count(*) desc, variant_id limit 1`,
    [org.organizationId],
  );
  if (!mostLots) throw new Error('No lot: was this volume-seeded?');

  const probes: Probe[] = [
    { name: 'orders: open', run: () => orders.list({}) },
    { name: 'orders: all', run: () => orders.list({ status: 'all' }) },
    // Closed, or received or shipped in full (#698): the large volume
    // closes none, so every row is the second kind, worked out.
    {
      name: 'orders: fulfilled',
      run: () => orders.list({ status: 'fulfilled' }),
    },
    {
      name: 'orders: one customer',
      run: () => orders.list({ status: 'all', partnerId: org.customerId }),
    },
    {
      name: 'orders: page 21',
      run: () => orders.list({ status: 'all', before: deepOrders }),
    },
    // By what has come or gone (#605), each row's label worked out from its
    // lines: partly is the fewest, so its page reads the most orders, and a
    // purchase partly received reads every order where there is none.
    {
      name: 'orders: partly received or shipped',
      run: () => orders.list({ fulfillment: 'part' }),
    },
    {
      name: 'orders: purchases partly received',
      run: () => orders.list({ direction: 'purchase', fulfillment: 'part' }),
    },
    {
      name: 'order detail',
      // As the Owner reads it, every figure on it.
      run: () => orders.findById(firstOrders.entries[0].id, EVERYTHING, 'en'),
    },
    // Inventory's grouped read (ADR-093): a row per code by each sort and
    // filter that works out every code, its counts, a code's places, and
    // the Lot view.
    { name: 'stock by code', run: () => grouped.byCode({}, 'en') },
    {
      name: 'stock by code: search',
      run: () => grouped.byCode({ search: 'LV-00001' }, 'en'),
    },
    {
      name: 'stock by code: one shelf',
      run: () => grouped.byCode({ locationId: shelf.locationId }, 'en'),
    },
    {
      // Items' stock number opens Stock for its item alone (ADR-092).
      name: 'stock by code: one item',
      run: () => grouped.byCode({ productId: shelf.productId }, 'en'),
    },
    {
      name: 'stock by code: low stock',
      run: () => grouped.byCode({ low: 'true' }, 'en'),
    },
    {
      name: 'stock by code: by on hand',
      run: () => grouped.byCode({ sort: 'onHand' }, 'en'),
    },
    {
      name: 'stock by code: by expiry',
      run: () => grouped.byCode({ sort: 'expires' }, 'en'),
    },
    { name: 'stock by code: counts', run: () => grouped.counts({}) },
    // The counts with Include empty and with Low stock on (ADR-095, R4),
    // each by the facts the organization's rows keep.
    {
      name: 'stock by code: counts, include empty',
      run: () => grouped.counts({ includeEmpty: 'true' }),
    },
    {
      name: 'stock by code: counts, low stock',
      run: () => grouped.counts({ low: 'true' }),
    },
    {
      name: 'stock by code: a code’s places',
      run: () => grouped.places(shelf.variantId, {}, 'en', true),
    },
    { name: 'stock by lot', run: () => grouped.byLot({}, 'en', true) },
    // The item, or a lot's code or supplier's lot (ADR-094, R6).
    {
      name: 'stock by lot: search',
      run: () => grouped.byLot({ search: 'LV-0001' }, 'en', true),
    },
    {
      name: 'stock by lot: page 21',
      run: () => grouped.byLot({ before: deepLots }, 'en', true),
    },
    {
      name: 'stock by lot: expiring',
      run: () => grouped.byLot({ expiringWithin: 90 }, 'en', true),
    },
    // Details to add (ADR-094, R9): the lots with an expiry or a
    // supplier's lot still to add, read from the lot of each row.
    {
      name: 'stock by lot: details to add',
      run: () => grouped.byLot({ detailsToAdd: 'true' }, 'en', true),
    },
    { name: 'stock by lot: counts', run: () => grouped.lotCounts({}) },
    {
      name: 'stock by lot: counts, include empty',
      run: () => grouped.lotCounts({ includeEmpty: 'true' }),
    },
    {
      name: 'stock by lot: counts, low stock',
      run: () => grouped.lotCounts({ low: 'true' }),
    },
    // The Lot view by its other sorts, each way (Bob's third message, 7).
    ...(['item', 'location', 'quantity', 'expires'] as const).flatMap((sort) =>
      (['asc', 'desc'] as const).map((order) => ({
        name: `stock by lot: by ${sort}, ${order}`,
        run: () => grouped.byLot({ sort, order }, 'zh-Hans', true),
      })),
    ),
    // The deliveries Stock asks about before receiving an item (ADR-093,
    // v3): its confirmed purchases still to come, from Coming's rule.
    {
      name: 'deliveries of an item',
      run: () => receipts.deliveries(shelf.variantId),
    },
    // Where it stands (ADR-093, R8), as an Owner reads it, every part;
    // and as a reader without places, its usable lots instead.
    {
      name: 'where it stands',
      run: () =>
        standing.read(lowProductId, 'en', {
          places: true,
          orders: true,
          runs: true,
          partners: true,
        }),
    },
    {
      name: 'where it stands: without places',
      run: () =>
        standing.read(lowProductId, 'en', {
          places: false,
          orders: false,
          runs: false,
          partners: false,
        }),
    },
    {
      name: 'movements',
      run: () => stock.listMovements({}, 'en', EVERY_PART),
    },
    {
      name: 'movements: page 21',
      run: () =>
        stock.listMovements({ before: deepMovements }, 'en', EVERY_PART),
    },
    {
      name: 'movements: one product',
      run: () =>
        stock.listMovements({ variantId: shelf.variantId }, 'en', EVERY_PART),
    },
    {
      name: 'movements: one lot',
      run: () => stock.listMovements({ lotId: shelf.lotId! }, 'en', EVERY_PART),
    },
    // One code by its id, as Movements names one no row names (133b).
    {
      name: 'movements: a code by its id',
      run: () => stock.variant(shelf.variantId, 'en'),
    },
    // One code as a stock card (ADR-093, 41a): each row's balance worked
    // back from on hand, less what moved after the page, by the code's
    // index on the time; oldest first, its first page reads the code's
    // whole history after it, the most a page reads.
    {
      name: 'movements: one product, oldest first',
      run: () =>
        stock.listMovements(
          { variantId: shelf.variantId, order: 'asc' },
          'en',
          EVERY_PART,
        ),
    },
    {
      name: 'movements: one product at one shelf',
      run: () =>
        stock.listMovements(
          { variantId: shelf.variantId, locationId: shelf.locationId },
          'en',
          EVERY_PART,
        ),
    },
    // Its period's Opening, In, Out and Closing (88a).
    {
      name: 'movements: one product, a month',
      run: () =>
        stock.listMovements(
          { variantId: shelf.variantId, ...MONTH_INSTANTS },
          'en',
          EVERY_PART,
        ),
    },
    // Through the from and the to place's indexes, in one bitmap OR
    // (ADR-051's watch, taken in ADR-093), where it walked the primary key.
    {
      name: 'movements: one shelf',
      run: () =>
        stock.listMovements({ locationId: shelf.locationId }, 'en', EVERY_PART),
    },
    // An order's movements (ADR-093, R24): a sale's shipments and its
    // return, each arm by the reference index, in one bitmap OR.
    {
      name: 'movements: one order',
      run: () =>
        stock.listMovements({ orderId: rma.orderId }, 'en', EVERY_PART),
    },
    { name: 'invoices', run: () => invoices.list({}) },
    {
      name: 'invoices: issued',
      run: () => invoices.list({ status: 'issued' }),
    },
    {
      name: 'invoices: one customer',
      run: () => invoices.list({ partnerId: org.customerId }),
    },
    { name: 'lot search', run: () => traces.search('LV-0001') },
    // A lot's supplier's lot finds it as its code does (ADR-094, R6),
    // through its own trigram index led by the organization.
    {
      name: 'lot search: a supplier’s lot',
      run: () => traces.search('SUP-0001'),
    },
    // And by a former code (ADR-094 amended, R10), through
    // lot_former_codes_code_trgm_idx, led by the organization, the hit
    // saying which by lot_former_codes_lot_idx.
    {
      name: 'lot search: a former code',
      run: () => traces.search(formerCode),
    },
    // Search (ADR-056): served by the trigram indexes for three characters
    // or more, so no allowance here; a sequential scan of a large table is a
    // failure like any other.
    {
      name: 'orders: search',
      run: () => orders.list({ status: 'all', search: 'SO-10' }),
    },
    {
      name: 'lookup: code',
      run: () => lookups.lookup('LV-00001', EVERY_PERMISSION, 'en'),
    },
    {
      name: 'lookup: a former code',
      run: () => lookups.lookup(formerCode, EVERY_PERMISSION, 'en'),
    },
    {
      name: 'lookup: name',
      run: () => lookups.lookup('focus', EVERY_PERMISSION, 'en'),
    },
    {
      name: 'lookup: typo',
      run: () => lookups.lookup('fokus dialy', EVERY_PERMISSION, 'en'),
    },
    // Home (ADR-058; ADR-091): every tile's count and Getting started's
    // steps, as an owner sees them, in one transaction.
    {
      name: 'home',
      run: () => home.home(org, EVERY_PERMISSION, 'en'),
    },
    // The counts of an organization whose kept facts are not read (ADR-095,
    // E15, E16): not filled, or its rows past their day past MOST_PAST_SHARE.
    // Each runs the statements the counts ran before the facts were kept,
    // which must stay as fast as they were.
    ...(['not filled', 'rows past their day'] as const).map((state) => ({
      name: `the counts: ${state}`,
      run: () =>
        whileNotKept(pool, ours, state, async () => [
          await grouped.counts({}),
          await grouped.lotCounts({}),
          await home.home(org, EVERY_PERMISSION, 'en'),
        ]),
    })),
    // One save's last statement (ADR-095, S18a, S19a), for the code with
    // the most lots, rolled back. Its soonest expiry on hand reads each
    // lot's stock by stock_levels_org_lot_idx: at large 4.0 to 4.5 ms over
    // five runs for a code of 369 lots, where by the code, every stock row
    // of the code read again for each lot, it took 16.7 ms for 262, growing
    // with the square of its lots. The trigger is twice the slowest of the
    // five, under the old plan's time.
    {
      name: 'one save: the code with the most lots',
      run: () => savedAndRolledBack(app.get(TenantDb), [mostLots.variant_id]),
      trigger: {
        ms: 9,
        then: 'Read its plan: if cf_expiry finds a lot’s stock by stock_levels_org_variant_idx, lotsOnHand’s join by the lot alone is lost (ADR-095, S19a); if by stock_levels_org_lot_idx, a code’s lots have outgrown one save, a decision for ADR-051’s Watch.',
      },
    },
    // Recently opened (ADR-058): a person's history, newest first, named.
    {
      name: 'recently opened',
      run: () =>
        recent.list(org.userId, kindsVisibleWith(EVERY_PERMISSION), 6, 'en'),
    },
    // Access (ADR-080): what a member holding three made roles may do, read
    // on every request they make, and who may update an order, as a
    // notification finds whom to tell.
    {
      name: 'access: three roles',
      run: () => access.listForMember(org.threeRoleMembershipId),
    },
    {
      name: 'access: holders',
      run: () =>
        access.holdersOf(org.organizationId, [PERMISSIONS.ORDERS_UPDATE]),
    },
    // Dates and sorting (ADR-057): each sort read through its index on
    // (organization_id, value, id), its page 2 after a (value, id) cursor,
    // and a month's range on a calendar day and on an instant.
    {
      name: 'invoices: by total',
      run: () => invoices.list({ sort: 'total', order: 'desc' }),
    },
    {
      name: 'invoices: by date, page 2',
      run: async () => {
        const first = await invoices.list({ sort: 'invoiceDate' });
        return invoices.list({
          sort: 'invoiceDate',
          before: first.nextCursor ?? undefined,
        });
      },
    },
    {
      name: 'credit notes: by date',
      run: () => invoices.listCreditNotes({ sort: 'creditDate' }),
    },
    {
      name: 'orders: by expected date',
      run: () => orders.list({ status: 'all', sort: 'expectedAt' }),
    },
    // Oldest first with no sort (ADR-057's amendment), as Home's drafts
    // tile opens Orders: by id, with no index of its own. The planner
    // walks orders_pkey forward, across every organization, keeping this
    // one's drafts: at large about 3,500 rows for 26, in 1 ms. It grows
    // with every older order that is not a draft (review 78).
    {
      name: 'orders: drafts, oldest first',
      run: () => orders.list({ status: 'draft', order: 'asc' }),
      trigger: {
        ms: 10,
        then: 'Widen orders_org_status_idx to (organization_id, status, id), a migration with its plan, so drafts oldest first read their own rows alone.',
      },
    },
    {
      name: 'orders: all, oldest first',
      run: () => orders.list({ status: 'all', order: 'asc' }),
    },
    {
      name: 'invoices: a month',
      run: () => invoices.list({ ...MONTH_DAYS }),
    },
    {
      name: 'movements: a month',
      run: () => stock.listMovements({ ...MONTH_INSTANTS }, 'en', EVERY_PART),
    },
    // Reorder points (ADR-085): the low list, every point's position
    // worked out, read only from the items that have one.
    {
      name: 'reorder points: low',
      run: () => reorder.list({ status: 'low' }, 'en'),
    },
    // Reorder by the suggested order (ADR-093; #473's 16): the same
    // positions, ordered by what each suggests.
    {
      name: 'reorder points: by suggested order',
      run: () => reorder.list({ sort: 'suggested' }, 'en'),
    },
    // Add's picker marks the items with a point (#538).
    { name: 'reorder points: items', run: () => reorder.items() },
    // Stock value a page at a time (ADR-094's amendment, R6): the first
    // page as it opens, Show 50 more's next page, a find by a lot's code,
    // and the sort by value, the largest first; the totals beside them,
    // whole and for the find; the export still reads every pool.
    { name: 'valuation', run: () => costs.valuation({}, 'zh-Hans') },
    {
      name: 'valuation: a next page',
      run: () => costs.valuation({ cursor: valuationNext }, 'zh-Hans'),
    },
    {
      name: 'valuation: a search',
      run: () => costs.valuation({ search: valuationLot }, 'zh-Hans'),
    },
    {
      name: 'valuation: by value',
      run: () => costs.valuation({ sort: '-value' }, 'zh-Hans'),
    },
    { name: 'valuation totals', run: () => costs.valuationTotals() },
    {
      name: 'valuation count: a search',
      run: () => costs.valuationCount({ search: valuationLot }),
    },
    { name: 'valuation export', run: () => costs.everyPool() },
    // Stock value's Waiting for a cost, each row with its item's names and
    // cover since 3fb4b3e5 (review 74), in Chinese as a reader there sees it.
    {
      name: 'waiting for a cost',
      run: () => costs.needsCost({}, 'zh-Hans'),
    },
    // The catalogue's reads that join products (#226), each with the
    // organization on its join: without it, Postgres reads every tenant's
    // products to join one tenant's variants.
    {
      name: 'product export',
      run: () => products.exportRows({ discontinued: 'include' }, 'zh-Hans'),
    },
    {
      name: 'price list',
      run: () => priceLists.findById(priceList.id, 'en'),
    },
    // Each with whether a recipe is promoted for it, by the index that
    // keeps one active recipe an output (#783); searched below.
    { name: 'item pickers', run: () => products.listActiveVariants('en') },
    // Production's list, each run's item named for the reader, and its
    // search by the item's code or name as well as the reference (#783).
    { name: 'production runs', run: () => runs.list({}, 'zh-Hans') },
    {
      name: 'production runs: search',
      run: () => runs.list({ search: 'focus' }, 'zh-Hans'),
    },
    // Items as it opens, in Chinese: sorted and named by the name shown,
    // through a translation subquery a product (ADR-056, amended), a page
    // of fifty with its counts, and its rows' stock and status (ADR-092).
    { name: 'products', run: () => products.list({}, 'zh-Hans') },
    // Items' tabs, its category filter, and its sort by stock, which sums
    // every item's stock to order them (ADR-092); each join and subquery
    // names the organization (#226).
    {
      name: 'products: one type',
      run: () => products.list({ type: 'material' }, 'zh-Hans'),
    },
    {
      name: 'products: one category',
      run: () => products.list({ category: picked.top }, 'zh-Hans'),
    },
    {
      name: 'products: one bottom category',
      run: () => products.list({ category: picked.bottom }, 'zh-Hans'),
    },
    {
      name: 'products: by stock',
      run: () => products.list({ sort: 'stock' }, 'zh-Hans'),
    },
    // Items' Low stock (ADR-093, 21a): the codes with a point worked out,
    // as Reorder's read starts, their items the filter.
    {
      name: 'products: low stock',
      run: () => products.list({ low: 'true' }, 'zh-Hans'),
    },
    {
      name: 'products: by stock, page 2',
      run: () =>
        products.list(
          { sort: 'stock', cursor: byStock.nextCursor ?? undefined },
          'zh-Hans',
        ),
    },
    // Items' categories (ADR-092): the tree, each with what it holds by
    // type, counted from products by the organization and the category.
    { name: 'categories', run: () => categories.list() },
    // Products, Partners and the pickers searched (ADR-056, amended), as a
    // Chinese reader asks, by pinyin, and a partner by part of its name:
    // three characters or more, as the probes above.
    {
      name: 'products: search',
      run: () => products.list({ search: 'zhuanzhu' }, 'zh-Hans'),
    },
    // One Chinese character, which no trigram index serves: the search
    // reads the translations that hold it, at large about 64 ms.
    {
      name: 'products: one character',
      run: () => products.list({ search: '专' }, 'zh-Hans'),
    },
    {
      name: 'item pickers: search',
      run: () => products.listActiveVariants('zh-Hans', 'zhuanzhu'),
    },
    // As an Owner reads it: what each partner counts as, from its orders
    // and runs too (ADR-026's amendment for #818).
    {
      name: 'partners: search',
      run: () => partners.list({ search: 'harbour' }, EVERY_PART),
    },
    // The rule's read, no search (ADR-026's amendment for #818, R13): each
    // partner's two answers worked out from its mark and the confirmed
    // orders and runs that name it, and the customers alone, the same
    // rule as the where.
    { name: 'partners: all', run: () => partners.list({}, EVERY_PART) },
    {
      name: 'partners: customers',
      run: () => partners.list({ kind: 'customer' }, EVERY_PART),
    },
    // Returns (ADR-043): what can still come back, each lot's shipped and
    // returned read from the ledger through the order's shipments and
    // returns, by the movements' reference index (#448).
    {
      name: 'returnable: by lot',
      run: () => returns.returnable(rma.orderId),
    },
  ];

  if (org.traceLotId) {
    const lotId = org.traceLotId;
    // As a reader who sees places, its places' paths read too (#639).
    probes.push({
      name: 'lot trace',
      run: () => traces.trace(lotId, 'en', true),
    });
  }

  // A lot part of which moved into another (ADR-094, S9): the walk steps
  // through the lot change, and Where it is now reads both lots at once,
  // by the lot index on stock_levels.
  const [moved] = (
    await stock.listMovements({ reason: 'lot_change' }, 'en', EVERY_PART)
  ).entries.filter((movement) => movement.lotId && movement.toLotId);
  if (moved?.lotId) {
    const lotId = moved.lotId;
    probes.push({
      name: 'lot trace: moved on to another lot',
      run: () => traces.trace(lotId, 'en', true),
    });
  }

  // A newcomer's Home (ADR-079): the same, with their welcome, its first
  // week read from their own audit entries by the actor's index. Only
  // while they are new: past two weeks it is one read of the membership.
  const newcomer = {
    userId: org.newcomerUserId,
    organizationId: org.organizationId,
  };
  const admin = new Set(SYSTEM_ROLE_PERMISSIONS.Admin);
  if (!(await home.home(newcomer, admin, 'en')).welcome) {
    new Logger('PlanCheck').warn(
      'The volume seed’s newcomer joined over two weeks ago, so their welcome is not explained. Seed again to check it.',
    );
  }
  probes.push({
    name: 'home: a newcomer',
    run: () => home.home(newcomer, admin, 'en'),
  });

  // Missing it would drop the earliest-expiry-first read from the check
  // without a word, so its absence is a failure, not a skipped row.
  if (!sale) {
    throw new Error('No confirmed sale with anything left to ship to preview');
  }

  probes.push({
    name: 'shipping preview (FEFO)',
    run: () =>
      shipping.preview(
        sale.orderId,
        {
          fromLocationId: sale.locationId,
          lines: [{ lineId: sale.lineId, quantity: '1' }],
        },
        true,
      ),
  });

  // Ship from's places (ADR-097, R5): every place holding the sale's
  // lines and the places above them, with what the order may take there.
  probes.push({
    name: 'ship from: the places that hold a sale',
    run: () => shipping.places(sale.orderId),
  });

  // The largest sale to ship, from its whole site, with no pick list and
  // following one (ADR-097, R10): the sale with the most lines still to
  // ship, at the site with the most shelves, which is the organization's
  // one. Found here and not assumed, as perf's own run finds it.
  const {
    rows: [site],
  } = await app.get<Pool>(PG_POOL).query<{ id: string }>(
    `select id from locations
       where organization_id = $1 and type = 'site' and parent_id is null
         and holder is null
       order by id limit 1`,
    [org.organizationId],
  );
  if (!site) throw new Error('No site: was this volume-seeded?');
  const cases = await largestSales(orders, shipping);

  for (const [kind, found] of [
    ['', cases.unprinted],
    [' following a print', cases.printed],
  ] as const) {
    probes.push({
      name: `shipping preview: the largest sale from its site${kind}`,
      run: () =>
        shipping.preview(
          found.orderId,
          { fromLocationId: site.id, lines: found.lines },
          true,
        ),
    });
    probes.push({
      name: `ship from: the largest sale${kind}`,
      run: () => shipping.places(found.orderId),
    });
  }

  // Ship itself on the largest sale from its site (review 56): each line
  // at what Ship from says can ship there, so nothing is refused, the
  // reads a Ship of many lines sends, rolled back, so nothing ships.
  const fromSite = (await shipping.places(cases.unprinted.orderId)).places.find(
    (place) => place.locationId === site.id,
  );
  const shipLines = (fromSite?.lines ?? [])
    .filter((line) => toUnits(line.canShip) > 0n)
    .map((line) => ({ lineId: line.lineId, quantity: line.canShip }));
  if (shipLines.length === 0) {
    throw new Error('Nothing of the largest sale can ship from its site.');
  }
  probes.push({
    name: `ship: the largest sale from its site, ${shipLines.length} lines`,
    run: () =>
      writtenAndRolledBack(app.get(TenantDb), () =>
        shipping.ship(
          cases.unprinted.orderId,
          { fromLocationId: site.id, lines: shipLines },
          org.userId,
        ),
      ),
  });

  // The Shipments tab's read (review 56): the order with the most
  // shipments that followed a list, then the most shipments, as a reader
  // who sees places and pick lists reads it, its differences worked out.
  const {
    rows: [mostShipped],
  } = await app.get<Pool>(PG_POOL).query<{ order_id: string }>(
    `select order_id from shipments where organization_id = $1
       group by order_id
       order by count(pick_list_id) desc, count(*) desc, order_id limit 1`,
    [org.organizationId],
  );
  if (!mostShipped) throw new Error('No shipment: was this volume-seeded?');
  probes.push({
    name: 'shipments tab: the order with the most shipments',
    run: () => shipments.listForOrder(mostShipped.order_id, 'en', true, true),
  });

  // A print, the one write of the check beside the two that set a fill
  // back (ADR-095, E15): the largest sale's list from its whole site,
  // made for real and removed, its lines with it, so the sale has no list
  // after, as before.
  probes.push({
    name: 'pick list: a print of the largest sale from its site',
    run: async () => {
      const printed = await pickLists.print(
        cases.unprinted.orderId,
        { fromLocationId: site.id },
        org.userId,
      );
      await app
        .get<Pool>(PG_POOL)
        .query('delete from pick_lists where id = $1', [printed.id]);
      return printed;
    },
  });

  // Returns, To suppliers (ADR-098, R8): the list's first page with the
  // counts beside it, the status the quick filter names, a find by a lot's
  // code and the next page, as a reader who sees prices reads them.
  const firstReturns = await supplierReturnList.list({}, true, 'en');
  if (firstReturns.entries.length === 0) {
    throw new Error('No supplier return: was this volume-seeded?');
  }
  probes.push(
    {
      name: 'supplier returns: the first page, with its counts',
      run: () => supplierReturnList.list({}, true, 'en'),
    },
    {
      name: 'supplier returns: waiting for the supplier',
      run: () => supplierReturnList.list({ status: 'sent' }, true, 'en'),
    },
    {
      name: 'supplier returns: a find by a lot’s code',
      run: () => supplierReturnList.list({ search: valuationLot }, true, 'en'),
    },
  );
  if (firstReturns.nextCursor) {
    const cursor = firstReturns.nextCursor;
    probes.push({
      name: 'supplier returns: a next page',
      run: () => supplierReturnList.list({ cursor }, true, 'en'),
    });
  }

  // A return's page, the one with the most lines of those answered, and an
  // open one for Ship back's proposal and its write.
  const pg = app.get<Pool>(PG_POOL);
  const returnWith = async (status: string) => {
    const {
      rows: [found],
    } = await pg.query<{ id: string }>(
      `select r.id from supplier_returns r
         where r.organization_id = $1 and r.status = $2
         order by (select count(*) from supplier_return_lines l
                    where l.supplier_return_id = r.id) desc, r.id limit 1`,
      [org.organizationId, status],
    );
    if (!found) {
      throw new Error(`No ${status} supplier return: was this volume-seeded?`);
    }
    return found.id;
  };
  const answeredId = await returnWith('closed');
  // An open one the server would ship back: stock a confirmed sale holds is
  // refused, as it is for a person, so each is tried, outside the capture
  // and rolled back, until one is not.
  const { rows: openOnes } = await pg.query<{ id: string }>(
    `select id from supplier_returns
       where organization_id = $1 and status = 'open' order by id limit 20`,
    [org.organizationId],
  );
  let openId: string | undefined;
  for (const candidate of openOnes) {
    try {
      await writtenAndRolledBack(app.get(TenantDb), () =>
        shipBacks.shipBack(candidate.id, {}, org.userId),
      );
      openId = candidate.id;
      break;
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
    }
  }
  if (!openId) {
    throw new Error('No open supplier return can be shipped back: seed again.');
  }
  probes.push(
    {
      name: 'supplier return: a closed one’s page',
      run: () => supplierReturns.findById(answeredId, true, 'en', true),
    },
    {
      name: 'supplier return: an open one’s page',
      run: () => supplierReturns.findById(openId, true, 'en', true),
    },
    {
      name: 'ship back: the shelves proposed for an open return',
      run: () => shipBacks.plan(openId, true),
    },
    {
      name: 'ship back: an open return, rolled back',
      run: () =>
        writtenAndRolledBack(app.get(TenantDb), () =>
          shipBacks.shipBack(openId, {}, org.userId),
        ),
    },
  );

  // What may still go back, for the purchase with the most lines: each
  // received line, its lots and where they sit (R1).
  const {
    rows: [mostLines],
  } = await pg.query<{ order_id: string }>(
    `select l.order_id from order_lines l
       join orders o on o.id = l.order_id and o.organization_id = l.organization_id
       where l.organization_id = $1 and o.direction = 'purchase'
         and o.status in ('confirmed', 'closed')
       group by l.order_id order by count(*) desc, l.order_id limit 1`,
    [org.organizationId],
  );
  if (!mostLines) throw new Error('No purchase: was this volume-seeded?');
  probes.push({
    name: 'supplier returns: what may still go back, the purchase with most lines',
    run: () => supplierReturns.returnable(mostLines.order_id, true, true, 'en'),
  });

  // Movements, since a reason was added (ADR-098, R3): the new reason's
  // own filter, beside the list's first page that every reader opens.
  probes.push({
    name: 'movements: returned to a supplier',
    run: () =>
      stock.listMovements({ reason: 'supplier_return' }, 'en', EVERY_PART),
  });

  // Goods with another party (ADR-099, R11): the Lent tab's first page with
  // its counts, its quick filter of the day, a status, a find by a lot's
  // code, the next page; a record's page, the one partly back with six
  // lines and the one to hand over with eight; Hand over's proposal from
  // the whole site; Movements for one record; the lookup by a record's
  // number and by a repairer's ticket; and the Borrowed tab's reads. Take
  // from's places for the record to hand over (S27a) too. As a
  // reader who may see places reads them.
  const { toHandOverId, lentId, borrowedId, siteId } = org.loans ?? {};
  if (!toHandOverId || !lentId || !borrowedId) {
    throw new Error('No lent or borrowed record named: seed again.');
  }
  const firstLent = await lentList.list({});
  if (!firstLent.nextCursor) {
    throw new Error('One page of lent records: seed again.');
  }
  const lentNext = firstLent.nextCursor;
  const LENT_FIGURE_THEN =
    'Read its plan for a figure worked out once a row again (#920): recordLots is read once for the page’s records, through its records bound, not once a line or a record.';
  const LENT_VALUE_THEN =
    'Read its plan: recordLots read once for each lent record again, or the open pools looped over for each held row, is a regression (#920). If it reads once and the organization’s lent records grew, ADR-099’s cures left are the return’s link kept when it is written (#919’s 34, Deferred) and the value read apart from the list, by a request of its own (Considered and not done).';
  probes.push(
    {
      // Five runs at large on 21 December 2026, the Mac quiet, the figures'
      // statement the slowest: 5.3, 5.4, 5.2, 5.4 and 5.0 ms. The trigger is
      // twice the slowest, up to a whole millisecond, and never under 10.
      name: 'lent records: the first page, with its counts',
      run: () => lentList.list({}),
      trigger: { ms: 11, then: LENT_FIGURE_THEN },
    },
    {
      // For a reader with costs.view (R14, E9; review 16): the total
      // every first page adds. Five runs at large on 21 December 2026, the
      // Mac quiet, the value's statement the slowest: 42.2, 45.3, 42.2, 43.5
      // and 41.6 ms, none more than 1.3 times their median. The trigger is
      // twice the slowest, up to a whole millisecond.
      name: 'lent records: the first page, with the value lent',
      run: () => lentList.list({}, true),
      trigger: { ms: 91, then: LENT_VALUE_THEN },
    },
    {
      name: 'lent records: late',
      run: () => lentList.list({ due: 'late' }),
    },
    {
      name: 'lent records: due back within 7 days',
      run: () => lentList.list({ due: 'soon' }),
    },
    {
      name: 'lent records: lent',
      run: () => lentList.list({ status: 'lent' }),
    },
    {
      // The largest page the list gives (#920, R1): its figures read for
      // 100 records at once.
      name: 'lent records: lent, a page of 100',
      run: () => lentList.list({ status: 'lent', limit: 100 }),
    },
    {
      name: 'lent records: a find by a lot’s code',
      run: () => lentList.list({ search: valuationLot }),
    },
    {
      name: 'lent records: a next page',
      run: () => lentList.list({ cursor: lentNext }),
    },
    {
      name: 'lent record: one partly back, six lines',
      run: () => lentRecords.findById(lentId, 'en'),
    },
    {
      name: 'lent record: one to hand over, eight lines',
      run: () => lentRecords.findById(toHandOverId, 'en'),
    },
    {
      name: 'lent record: Hand over’s proposal, eight lines',
      run: () => handOvers.plan(toHandOverId, siteId, true, true),
    },
    {
      // Take from's places (S27a, S32a): every place's figures for the
      // eight lines in one statement, each the proposal's own at that
      // place (#882, R2), so the statements are the same in number
      // whatever the number of places; with the sites two places of which
      // hold some, the places by hand only, and which are listed.
      name: 'lent record: Take from’s places, eight lines',
      run: () => handOvers.places(toHandOverId, true),
    },
    {
      // Lend's item list (S33a): what is on hand of every item with stock
      // at places of our own, and what of it is not usable, in one read.
      name: 'lend: every item’s on hand',
      run: () => lentRecords.itemsOnHand(),
    },
    {
      name: 'movements: one lent record',
      run: () =>
        stock.listMovements({ lentRecordId: lentId }, 'en', EVERY_PART),
    },
    {
      name: 'lookup: a lent record’s number',
      run: () => lookups.lookup('LN-000012', EVERY_PERMISSION, 'en'),
    },
    {
      name: 'lookup: a lent record’s ticket',
      run: () => lookups.lookup('REP-4004', EVERY_PERMISSION, 'en'),
    },
    {
      name: 'borrowed records: the first page, with its counts',
      run: () => borrowedList.list({}),
    },
    {
      name: 'borrowed records: late',
      run: () => borrowedList.list({ due: 'late' }),
    },
    {
      name: 'borrowed records: a find by a word of a line',
      run: () => borrowedList.list({ search: 'analyser' }),
    },
    {
      name: 'borrowed record: one partly given back',
      run: () => borrowedRecords.findById(borrowedId, 'en'),
    },
  );

  // Goods on consignment (ADR-099, amended, R12): the third tab's first
  // page with its counts, its quick filters of the day, a status, a find
  // by a lot's code, the next page; a record's page, the one partly sold
  // with six lines and the one to hand over with eight; Hand over's
  // proposal; Report sold's read for the record on consignment with eight
  // lines, and again for a report number asked of (CE10); Movements for
  // one record; and the lookup by a record's number. Report sold's read
  // as the Owner reads it, who may create invoices (CE11).
  const consigned = org.consignment;
  if (
    !consigned?.toHandOverId ||
    !consigned.onConsignmentId ||
    !consigned.partlySoldId
  ) {
    throw new Error('No consignment record named: seed again.');
  }
  const firstConsigned = await lentList.list({ kind: 'consignment' });
  if (!firstConsigned.nextCursor) {
    throw new Error('One page of consignment records: seed again.');
  }
  const consignedNext = firstConsigned.nextCursor;
  const {
    rows: [ownerMembership],
  } = await pg.query<{ id: string }>(
    'select id from memberships where user_id = $1 and organization_id = $2',
    [org.userId, org.organizationId],
  );
  if (!ownerMembership) throw new Error('The Owner has no membership.');
  probes.push(
    {
      // Five runs at large on 21 December 2026, the Mac quiet, the figures'
      // statement the slowest: 4.8, 4.7, 5.0, 4.8 and 5.0 ms. The trigger is
      // twice the slowest, up to a whole millisecond, and never under 10.
      name: 'consignment records: the first page, with its counts',
      run: () => lentList.list({ kind: 'consignment' }),
      trigger: { ms: 11, then: LENT_FIGURE_THEN },
    },
    {
      // For a reader with costs.view, as the loans' is (#920, R1): the
      // total every first page adds. Five runs at large on 21 December
      // 2026, the Mac quiet, the value's statement the slowest: 36.3, 36.6,
      // 38.1, 37.0 and 37.4 ms, none more than 1.3 times their median, which
      // would be named here and not set it (LS3a). The trigger is twice the
      // slowest, up to a whole millisecond.
      name: 'consignment records: the first page, with the value lent',
      run: () => lentList.list({ kind: 'consignment' }, true),
      trigger: { ms: 77, then: LENT_VALUE_THEN },
    },
    {
      name: 'consignment records: late',
      run: () => lentList.list({ kind: 'consignment', due: 'late' }),
    },
    {
      name: 'consignment records: due within 7 days',
      run: () => lentList.list({ kind: 'consignment', due: 'soon' }),
    },
    {
      name: 'consignment records: on consignment, by the day sent',
      run: () =>
        lentList.list({
          kind: 'consignment',
          status: 'lent',
          sort: 'sentOn',
        }),
    },
    {
      name: 'consignment records: a find by a lot’s code',
      run: () => lentList.list({ kind: 'consignment', search: valuationLot }),
    },
    {
      name: 'consignment records: a next page',
      run: () => lentList.list({ kind: 'consignment', cursor: consignedNext }),
    },
    {
      name: 'consignment record: one partly sold, six lines',
      run: () => lentRecords.findById(consigned.partlySoldId!, 'en'),
    },
    {
      name: 'consignment record: one to hand over, eight lines',
      run: () => lentRecords.findById(consigned.toHandOverId!, 'en'),
    },
    {
      name: 'consignment record: Hand over’s proposal, eight lines',
      run: () => handOvers.plan(consigned.toHandOverId!, siteId, true, true),
    },
    {
      name: 'consignment record: Report sold’s read, eight lines',
      run: () =>
        reportSold.plan(
          consigned.onConsignmentId!,
          undefined,
          ownerMembership.id,
        ),
    },
    {
      name: 'consignment record: Report sold’s read for a report number',
      run: () =>
        reportSold.plan(consigned.onConsignmentId!, 'R-3', ownerMembership.id),
    },
    {
      name: 'movements: one consignment record',
      run: () =>
        stock.listMovements(
          { lentRecordId: consigned.partlySoldId! },
          'en',
          EVERY_PART,
        ),
    },
    {
      name: 'lookup: a consignment record’s number',
      run: () => lookups.lookup('CSG-000012', EVERY_PERMISSION, 'en'),
    },
  );

  // Report sold's save (ADR-099, amended, CS19a): one unit of each line of
  // the record on consignment with eight lines, at the price the read
  // proposes, saved as the Owner saves it, who may create invoices, so its
  // draft is made; and one unit of its first line alone. The save runs in
  // a transaction rolled back, so the probe writes nothing and uses no
  // unit: the capture keeps its reads for the plan check, and every
  // statement it sends is counted. The record's lines are read first, here,
  // outside the capture; a record the timed saves have sold out is refused
  // with its reason.
  const reportable = (
    await reportSold.plan(
      consigned.onConsignmentId,
      undefined,
      ownerMembership.id,
    )
  ).lines.filter((line) => toUnits(line.stillWithThem) >= toUnits('1'));
  if (reportable.length === 0) {
    throw new Error(
      'The record on consignment holds no unit to report: the timed saves of a step used it up. Seed again, or read another.',
    );
  }
  const yesterday = new Date(Date.now() - 86_400_000)
    .toISOString()
    .slice(0, 10);
  const saveOf = (taken: typeof reportable) => () =>
    reportSold.report(
      consigned.onConsignmentId!,
      {
        soldThrough: yesterday,
        lines: taken.map((line) => ({
          lineId: line.lineId,
          quantity: '1',
          // A line the store's list prices not is priced by hand, as a
          // person types it.
          unitPrice: line.unitPrice ?? '1.00',
          currency: line.currency ?? 'CAD',
        })),
      },
      org.userId,
      ownerMembership.id,
    );
  probes.push(
    {
      name: 'consignment record: Report sold’s save, every line, one unit each',
      counted: true,
      run: () => writtenAndRolledBack(app.get(TenantDb), saveOf(reportable)),
    },
    {
      name: 'consignment record: Report sold’s save, one line',
      counted: true,
      run: () =>
        writtenAndRolledBack(app.get(TenantDb), saveOf(reportable.slice(0, 1))),
    },
  );

  // Count sheets (ADR-101, R13): the list's first page, the largest
  // submitted sheet and the one to review, New count sheet's read for its
  // bin, and Movements for one sheet. The preview of the site of an
  // organization with no sheet open counts every line before its refusal.
  const { submittedId, toReviewId } = org.countSheets ?? {};
  if (!submittedId || !toReviewId) {
    throw new Error('No count sheet named: seed again.');
  }
  const countSheetsOf = app.get(CountSheetsService);
  const countSheetList = app.get(CountSheetListService);
  const sheetReader = {
    userId: org.userId,
    locale: 'en' as const,
    seesPlaces: true,
    correctsCounts: true,
  };
  const {
    rows: [counted],
  } = await pg.query<{ location_id: string }>(
    'select location_id from count_sheets where id = $1 and organization_id = $2',
    [submittedId, org.organizationId],
  );
  if (!counted) throw new Error('The submitted count sheet is gone.');
  probes.push(
    {
      name: 'count sheets: the first page',
      run: () => countSheetList.list({}, true),
    },
    {
      name: 'count sheet: the largest submitted',
      run: () => countSheetsOf.findById(submittedId, sheetReader),
    },
    {
      name: 'count sheet: one to review',
      run: () => countSheetsOf.findById(toReviewId, sheetReader),
    },
    {
      name: 'count sheet: what Start would answer at its bin',
      run: () => countSheetsOf.preview(counted.location_id),
    },
    {
      name: 'movements: one count sheet',
      run: () =>
        stock.listMovements({ countSheetId: submittedId }, 'en', EVERY_PART),
    },
  );

  // A pool that has had many late costs (ADR-098, R4; #693): what brings
  // stock back at the value that left works the share of every later late
  // cost out again, one read and one walk for each. A void, a customer's
  // return and an undone ship back, each run and rolled back on the pool
  // the seed wrote, so none is used up. Each statement is fast, a few
  // milliseconds, and the cost is how many there are, so the slowest
  // statement says nothing: each is timed whole, outside the capture, five
  // runs, the median and the slowest printed, and the check stops when the
  // median passes half the write budget, since the write does its own work
  // beside the walk.
  const late = org.latePool;
  if (!late) throw new Error('No late cost pool: seed again.');
  const lateProbe = async (
    name: string,
    write: () => Promise<unknown>,
  ): Promise<Probe> => {
    const runs: number[] = [];
    for (let run = 0; run < 5; run++) {
      const started = performance.now();
      await writtenAndRolledBack(app.get(TenantDb), write);
      runs.push(performance.now() - started);
    }
    runs.sort((a, b) => a - b);
    console.log(
      `${name}: median ${runs[2].toFixed(0)} ms, slowest ${runs[4].toFixed(0)} ms over 5 runs`,
    );
    if (runs[2] > LATE_WALK_MS) {
      throw new Error(
        `${name} took a median of ${runs[2].toFixed(0)} ms, past ${LATE_WALK_MS} ms. Store each late cost’s share of what left when it is given, as the pool’s own row, rather than walking it again for every return, void and undo (ADR-098, R4).`,
      );
    }
    return {
      name,
      run: () => writtenAndRolledBack(app.get(TenantDb), write),
    };
  };
  probes.push(
    await lateProbe(
      'late costs: a voided shipment on a pool with 24 of them',
      () =>
        voids.void(
          late.voidOrderId,
          late.voidShipmentId,
          { reason: 'Plan check' },
          org.userId,
        ),
    ),
    await lateProbe(
      'late costs: a customer’s return on a pool with 24 of them',
      () =>
        returns.receive(
          late.returnOrderId,
          {
            toLocationId: org.dockLocationId,
            returnAuthorizationId: late.returnAuthorizationId,
            reason: 'damaged',
            lines: [{ lineId: late.returnLineId, quantity: '2' }],
          },
          org.userId,
        ),
    ),
    await lateProbe(
      'late costs: an undone ship back on a pool with 24 of them',
      () =>
        shipBacks.undo(
          late.supplierReturnId,
          { reason: 'Plan check' },
          org.userId,
        ),
    ),
  );

  return probes;
}

/** The cursor after `pages` pages, the way a person paging back gets there. */
async function cursorAfter(
  page: (before?: string) => Promise<{ nextCursor: string | null }>,
  pages: number,
): Promise<string | undefined> {
  let cursor: string | undefined;

  for (let i = 0; i < pages; i++) {
    const { nextCursor } = await page(cursor);
    if (!nextCursor) break;
    cursor = nextCursor;
  }

  return cursor;
}

/**
 * A confirmed sale with something left to ship, and its shelf.
 *
 * Paged rather than read from the first page: after a perf run, the newest
 * confirmed orders are perf's own purchases, and a first page with no sale
 * on it left the preview probe out of the check without a word.
 */
async function firstSale(orders: OrdersService, grouped: StockGroupedService) {
  let before: string | undefined;

  for (let page = 0; page < 40; page++) {
    const { entries, nextCursor } = await orders.list({
      status: 'confirmed',
      before,
    });

    for (const candidate of entries) {
      if (candidate.direction !== 'sale') continue;

      const order = await orders.findById(candidate.id, EVERYTHING, 'en');
      // Its own probe follows no print: a seeded list would change what it
      // reads (ADR-097, R8), which the printed sale's probes read instead.
      if (order.pickList) continue;
      const line = order.lines.find(
        (entry) => entry.quantityFulfilled !== entry.quantityOrdered,
      );
      if (!line) continue;

      // The shelf holding most of it: the volume seed keeps each product on
      // one shelf, and ships from there.
      const { places } = await grouped.places(line.variantId, {}, 'en', true);
      const shelf = places.sort((a, b) =>
        toUnits(b.onHand) > toUnits(a.onHand) ? 1 : -1,
      )[0];
      if (!shelf) continue;

      return {
        orderId: order.id,
        lineId: line.id,
        locationId: shelf.locationId,
      };
    }

    if (!nextCursor) break;
    before = nextCursor;
  }

  return undefined;
}

/** Pages walked to find the sales still to ship, and sales looked into. */
const LARGEST_PAGES = 80;
const LARGEST_LOOKS = 80;

/**
 * The sale with the most lines still to ship, once with no pick list and
 * once with one, and what a shipment of each would ask for: every line
 * still to ship at what is outstanding, and a printed sale's lines at
 * what its print lists, which Ship from's read says (ADR-097, R10).
 */
async function largestSales(orders: OrdersService, shipping: ShippingService) {
  const sales: { id: string; lineCount: number }[] = [];
  let before: string | undefined;

  for (let page = 0; page < LARGEST_PAGES; page++) {
    const { entries, nextCursor } = await orders.list({
      status: 'confirmed',
      direction: 'sale',
      outstanding: 'true',
      before,
    });

    sales.push(...entries);
    if (!nextCursor) break;
    before = nextCursor;
  }

  sales.sort((a, b) => b.lineCount - a.lineCount);

  type Found = {
    orderId: string;
    lines: { lineId: string; quantity: string }[];
  };
  let unprinted: Found | undefined;
  let printed: Found | undefined;

  for (const sale of sales.slice(0, LARGEST_LOOKS)) {
    if (unprinted && printed) break;

    const order = await orders.findById(sale.id, EVERYTHING, 'en');

    if (order.pickList) {
      if (printed) continue;

      const { places } = await shipping.places(sale.id);
      const at = places.find((place) => place.lines.some((l) => l.printed));
      const lines = (at?.lines ?? [])
        .filter((line) => line.printed)
        .map((line) => ({ lineId: line.lineId, quantity: line.printed! }));

      if (lines.length > 0) printed = { orderId: sale.id, lines };
      continue;
    }

    if (unprinted) continue;

    const lines = order.lines
      .filter((l) => !l.isClosedShort && toUnits(l.quantityOutstanding) > 0n)
      .map((line) => ({
        lineId: line.id,
        quantity: line.quantityOutstanding,
      }));

    if (lines.length > 0) unprinted = { orderId: sale.id, lines };
  }

  if (!unprinted || !printed) {
    throw new Error(
      `No sale still to ship ${unprinted ? 'with a pick list' : 'without one'}: was this volume-seeded since ADR-097, which prints lists?`,
    );
  }

  return { unprinted, printed };
}

async function explain(
  pool: Pool,
  statement: Captured,
  sizes: Map<string, number>,
  minRows: number,
): Promise<Explained> {
  const client = await pool.connect();

  try {
    // Rolled back whatever happens: ANALYZE runs the statement for real.
    await client.query('begin');
    // The settings the service had in force, as the close-match threshold
    // the lookup sets for its transaction (#872).
    for (const setting of statement.settings) {
      await client.query({ text: setting.text, values: setting.values });
    }
    const { rows } = await client.query<{
      'QUERY PLAN': {
        Plan: PlanNode;
        'Planning Time': number;
        'Execution Time': number;
      }[];
    }>({
      text: `explain (analyze, buffers, format json) ${statement.text}`,
      values: statement.values,
    });
    await client.query('rollback');

    const [result] = rows[0]['QUERY PLAN'];

    const seqScans = scansOf(result.Plan)
      .map((table) => ({ table, rows: sizes.get(table) ?? 0 }))
      .filter((scan) => scan.rows >= minRows)
      .map((scan) => ({
        ...scan,
        allowed: ALLOWED.some(
          (entry) =>
            (entry.probe === undefined || entry.probe === statement.probe) &&
            entry.table === scan.table,
        ),
      }));

    return {
      probe: statement.probe,
      sql: statement.text.replace(/\s+/g, ' ').trim(),
      planningMs: result['Planning Time'],
      executionMs: result['Execution Time'],
      seqScans,
      plan: result.Plan,
    };
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

function scansOf(node: PlanNode): string[] {
  const own =
    (node['Node Type'] === 'Seq Scan' ||
      node['Node Type'] === 'Parallel Seq Scan') &&
    node['Relation Name']
      ? [node['Relation Name']]
      : [];

  return [...own, ...(node.Plans ?? []).flatMap(scansOf)];
}

/** Rows per table by the planner's estimate, which is what it plans with. */
async function tableSizes(pool: Pool): Promise<Map<string, number>> {
  const { rows } = await pool.query<{ relname: string; rows: string }>(`
    select c.relname, greatest(c.reltuples, 0)::bigint::text as rows
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  `);

  return new Map(rows.map((row) => [row.relname, Number(row.rows)]));
}

/** A probe's slowest statement, in milliseconds. */
function slowestOf(explained: Explained[], probe: string): number {
  return Math.max(
    0,
    ...explained
      .filter((entry) => entry.probe === probe)
      .map((entry) => entry.executionMs),
  );
}

function summary(
  probes: Probe[],
  explained: Explained[],
  violations: { probe: string; table: string; rows: number }[],
  slow: { probe: string; ms: number; trigger: { ms: number; then: string } }[],
  minRows: number,
): string {
  const lines = [
    `## Query plans: sequential scans of tables over ${minRows.toLocaleString('en')} rows`,
    '',
    '| Probe | Statements | Slowest | Large-table seq scans |',
    '|---|---|---|---|',
  ];

  for (const probe of probes) {
    const mine = explained.filter((entry) => entry.probe === probe.name);
    const slowest = slowestOf(explained, probe.name);
    const scans = mine.flatMap((entry) =>
      entry.seqScans.map(
        (scan) =>
          `${scan.table} (${scan.rows.toLocaleString('en')})${scan.allowed ? ', allowed' : ''}`,
      ),
    );

    lines.push(
      `| ${probe.name} | ${mine.length} | ${slowest.toFixed(1)} ms | ${scans.join('; ') || 'none'} |`,
    );
  }

  lines.push('');

  if (violations.length === 0 && slow.length === 0) {
    lines.push(
      'Passed: no unexpected sequential scan of a large table, and no probe past its trigger.',
    );
  } else {
    lines.push('**Failed:**', '');
    for (const violation of violations) {
      lines.push(
        `- ${violation.probe} scans ${violation.table} (${violation.rows.toLocaleString('en')} rows) in full. Add an index, bound the query, or allow it in perf/plans.ts with the reason.`,
      );
    }
    for (const { probe, ms, trigger } of slow) {
      lines.push(
        `- ${probe} took ${ms.toFixed(1)} ms, past its trigger of ${trigger.ms} ms. ${trigger.then}`,
      );
    }
  }

  for (const { name, trigger } of probes) {
    if (trigger) {
      lines.push('', `Trigger: ${name} at ${trigger.ms} ms. ${trigger.then}`);
    }
  }

  for (const entry of ALLOWED) {
    lines.push(
      '',
      `Allowed: ${entry.probe ?? 'every probe'} on ${entry.table}. ${entry.reason}`,
    );
  }

  return lines.join('\n');
}

function valueOf(args: string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

void main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(
      error instanceof Error ? (error.stack ?? error.message) : error,
    );
    process.exitCode = 1;
  });
