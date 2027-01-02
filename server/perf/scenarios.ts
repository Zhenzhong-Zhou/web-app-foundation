import type { VolumeManifest } from '../src/database/seed-volume';
import type { ProductCategoryList } from '../src/modules/products/dto/product-category-response.dto';
import { pickCategories } from './categories';
import { calendarDay, type Session } from './client';
import { lineForVariant } from './lines';
import {
  type Before,
  inParallel,
  type LoadOptions,
  quota,
  runLoad,
  type Send,
} from './load';
import { fromUnits, sumUnits, toUnits, wholeUnitsUp } from './quantity';
import type { ConcurrencyResult, KnownMiss } from './report';

export const READ_BUDGET_MS = 300;
export const WRITE_BUDGET_MS = 500;

/**
 * One invoice's PDF (ADR-071), which the renderer draws one at a time, so ten
 * connections queue behind each other. Its first median p95 at small on
 * GitHub's runners was 931 ms (run 43089449940, rounds of 809, 1285 and 931
 * ms): that median divided by 0.8, rounded up to the next 100 ms (ADR-051,
 * amended for #547).
 */
const PDF_BUDGET_MS = 1200;

/** Products with the most lots on one shelf, where FEFO has most to sort. */
const HOT_VARIANTS = 10;

/** Pages walked to find a cursor deep in a list. */
const DEEP_PAGES = 20;

type Anchors = VolumeManifest['organizations'][number];

interface Hot {
  variantId: string;
  sku: string;
  locationId: string;
  lots: number;
}

/** A signed-in organization and what perf found in it before timing. */
export interface Org {
  session: Session;
  /** A member who joined today (ADR-079), whose Home has the welcome. */
  newcomer: Session;
  anchors: Anchors;
  hot: Hot[];
  orderIds: string[];
  deepOrders: string;
  deepMovements: string;
  /**
   * The place of the Lot view's first row, the shelf the plan check reads
   * Movements for (ADR-051's watch, ADR-093).
   */
  shelfId: string;
  /** About a thousand rows into the Lot view. */
  deepLots: string;
  /** The top-level category with the most items beneath it (ADR-092). */
  categoryTop: string;
  /** The bottom-level category under it with the most items. */
  categoryBottom: string;
  /** The first page of the invoices issued, which the PDF read takes in turn. */
  issuedInvoiceIds: string[];
  /** An item with a code low, whose Where it stands is timed (ADR-093). */
  lowProductId: string;
  /** Stock value's first page's cursor, as Show 50 more sends it (R6). */
  valuationCursor: string;
  /** The organization's site, whose shelves Ship from walks whole (R4). */
  siteId: string;
  /**
   * The largest sale to ship, found: the one with the most lines still to
   * ship, with no pick list and with one (ADR-097, R10).
   */
  shipCases: { unprinted: ShipCase; printed: ShipCase };
  /**
   * Supplier returns (ADR-098, R11), found: a closed one and an open one
   * with the most lines, and the confirmed purchase received in full with
   * the most lines, whose returnable goods are read.
   */
  supplierReturns: {
    closedId: string;
    openId: string;
    mostLinesOrderId: string;
  };
  /**
   * Goods with another party (ADR-099, R11), named in the manifest: a lent
   * record to hand over with eight lines, one partly back with six, and a
   * borrowed one partly given back; the Lent list's second page; and an
   * item still with a holder, whose places and page work its lent piles out.
   */
  loans: {
    toHandOverId: string;
    lentId: string;
    borrowedId: string;
    lentNext: string;
    lentVariantId: string;
    lentProductId: string;
    /** A partner holding goods lent: its page's Lent and borrowed. */
    lentPartnerId: string;
  };
  /**
   * Goods on consignment (ADR-099, amended, R12), named in the manifest:
   * a record on consignment with eight lines, nothing reported yet, which
   * Report sold's read and save work on, and one partly sold with six
   * lines and a sale, whose page is read.
   */
  consignment: {
    onConsignmentId: string;
    partlySoldId: string;
  };
  /** Count sheets (ADR-101, R13), and the bins one may be started at. */
  countSheets: {
    submittedId: string;
    /** Null in an organization with no sheet open. */
    toReviewId: string | null;
    /** Bins free of an open sheet, the most lines first. */
    bins: { id: string; lines: number }[];
    /** Whether New count sheet refuses its site for its lines alone. */
    sitePastCap: boolean;
  };
}

/** A sale to ship and what a shipment of it would ask for. */
interface ShipCase {
  orderId: string;
  lines: { lineId: string; quantity: string }[];
}

export interface Scenario {
  name: string;
  kind: 'read' | 'write';
  budgetMs: number;
  knownMiss?: KnownMiss;
  send: Send;
  /** Untimed, ahead of each request. */
  before?: Before;
  /** Fewer requests than the phase's, for one costly to set up. */
  sample?: Pick<LoadOptions, 'requests' | 'warmup'>;
}

/** A row of the Lot view: a lot at one place. */
interface LotRow {
  variantId: string;
  sku: string;
  locationId: string;
  lotId: string | null;
  quantity: string;
}

interface Page {
  entries: { id: string }[];
  nextCursor: string | null;
}

interface CreatedOrder {
  order: {
    id: string;
    reference: string;
    lines: { id: string; variantId: string }[];
  };
}

interface OpenOrder {
  orderId: string;
  lineId: string;
  reference: string;
}

/** Spread across organizations, so the tenant filter has neighbours. */
function orgOf(orgs: Org[], worker: number): Org {
  return orgs[worker % orgs.length];
}

// -----------------------------------------------------------------------------
// Discovery: untimed, through the API, from what the volume seed wrote

export async function discover(
  session: Session,
  anchors: Anchors,
  newcomer: Session,
): Promise<Org> {
  const [{ rows, deep }, locations] = await Promise.all([
    everyLotRow(session),
    session.json<
      {
        id: string;
        isAvailable: boolean;
        type: string;
        parentId: string | null;
        holder: unknown;
      }[]
    >('GET', '/locations'),
  ]);

  // A site of our own (ADR-099, S3a): a holder's place is a site with no
  // parent too, and the goods are never shipped, lent or handed over from it.
  const site = locations.find(
    (location) =>
      location.type === 'site' &&
      location.parentId === null &&
      location.holder === null,
  );
  if (!site) {
    throw new Error(
      `${session.label} has no site. Was it seeded with seed:volume?`,
    );
  }

  const available = new Set(
    locations.filter((location) => location.isAvailable).map((l) => l.id),
  );

  /**
   * Goods only, by the volume seed's SKU prefix: they are what sells. Lots
   * are counted per product and shelf, and each product kept once, at the
   * shelf where it has the most.
   */
  const byShelf = new Map<string, Hot>();

  for (const row of rows) {
    if (!row.lotId || !row.sku.startsWith('G-')) continue;
    if (!available.has(row.locationId)) continue;

    const key = `${row.variantId}:${row.locationId}`;
    const hot = byShelf.get(key) ?? {
      variantId: row.variantId,
      sku: row.sku,
      locationId: row.locationId,
      lots: 0,
    };
    hot.lots++;
    byShelf.set(key, hot);
  }

  const seen = new Set<string>();
  const hot = [...byShelf.values()]
    .sort((a, b) => b.lots - a.lots)
    .filter((candidate) => {
      if (seen.has(candidate.variantId)) return false;
      seen.add(candidate.variantId);
      return true;
    })
    .slice(0, HOT_VARIANTS);

  if (hot.length === 0) {
    throw new Error(
      `${session.label} has no lot-tracked goods in stock. Was it seeded with seed:volume?`,
    );
  }

  const orders = await walk(session, '/orders?status=all');
  const movements = await walk(session, '/stock/movements');

  const { categories } = await session.json<ProductCategoryList>(
    'GET',
    '/products/categories',
  );
  const picked = pickCategories(categories);
  if (!picked?.bottom) {
    throw new Error(
      `${session.label} has no category under a top-level one. Was it seeded with seed:volume?`,
    );
  }

  // The invoices issued, on the list's first page: the PDF read takes each
  // request the next, as the order read does (ADR-071, ADR-051).
  const issued = await session.json<Page>('GET', '/invoices?status=issued');
  if (issued.entries.length === 0) {
    throw new Error(
      `${session.label} has no issued invoices. Was it seeded with seed:volume?`,
    );
  }

  // An item with a code low, or any item in stock: Where it stands reads
  // its codes, their lines and places (ADR-093).
  const [low] = (
    await session.json<{ entries: { productId: string }[] }>(
      'GET',
      '/stock/by-code?low=true&limit=1',
    )
  ).entries;
  const lowProductId =
    low?.productId ??
    (
      await session.json<{ entries: { productId: string }[] }>(
        'GET',
        '/stock/by-code?limit=1',
      )
    ).entries[0].productId;

  // Stock value's first page, whose cursor Show 50 more sends (ADR-094's
  // amendment, R6).
  const { nextCursor: valuationCursor } = await session.json<{
    nextCursor: string | null;
  }>('GET', '/costs/valuation');
  if (!valuationCursor) {
    throw new Error(
      `${session.label}: Stock value has one page. Was it seeded with seed:volume?`,
    );
  }

  const shipCases = await findShipCases(session);
  const supplierReturns = await findSupplierReturns(session);
  const loans = await findLoans(session, anchors);
  const consignment = findConsignment(session, anchors);
  const countSheets = await findCountSheets(
    session,
    anchors,
    locations,
    site.id,
  );

  // Two weeks after seeding, the newcomer's Home is anyone's: still timed,
  // but no longer what its name says.
  const { welcome } = await newcomer.json<{ welcome: unknown }>('GET', '/home');
  if (!welcome) {
    console.warn(
      `${newcomer.label} joined over two weeks ago, so their Home has no welcome. Seed again to time one.`,
    );
  }

  return {
    session,
    newcomer,
    anchors,
    hot,
    orderIds: orders.ids,
    deepOrders: orders.cursor,
    deepMovements: movements.cursor,
    shelfId: rows[0].locationId,
    deepLots: deep,
    categoryTop: picked.top,
    categoryBottom: picked.bottom,
    issuedInvoiceIds: issued.entries.map((entry) => entry.id),
    lowProductId,
    valuationCursor,
    siteId: site.id,
    shipCases,
    supplierReturns,
    loans,
    consignment,
    countSheets,
  };
}

/**
 * Goods on consignment, named and not assumed (ADR-099, amended, R12): the
 * records the manifest names, one on consignment with eight lines and one
 * partly sold with six. A volume seeded before the records has none: perf
 * names it and stops. Untimed.
 */
function findConsignment(
  session: Session,
  anchors: Anchors,
): Org['consignment'] {
  const named = anchors.consignment;
  if (!named?.onConsignmentId || !named.partlySoldId) {
    throw new Error(
      `${session.label} has no consignment record named in its manifest. Was it seeded with seed:volume since ADR-099's second branch, which writes them?`,
    );
  }

  return {
    onConsignmentId: named.onConsignmentId,
    partlySoldId: named.partlySoldId,
  };
}

/**
 * Count sheets, found and not assumed (ADR-101, R13): the sheets the
 * manifest names, and the bins with the most lines that New count sheet
 * would start one at. Untimed.
 */
async function findCountSheets(
  session: Session,
  anchors: Anchors,
  locations: { id: string; type: string; holder: unknown }[],
  siteId: string,
): Promise<Org['countSheets']> {
  const named = anchors.countSheets;
  if (!named?.submittedId) {
    throw new Error(
      `${session.label} has no count sheet named in its manifest. Was it seeded with seed:volume since ADR-101, which writes them?`,
    );
  }
  const preview = (id: string) =>
    session.send('GET', `/count-sheets/preview?locationId=${id}`);

  const bins: { id: string; lines: number }[] = [];
  for (const location of locations) {
    if (location.type !== 'bin' || location.holder !== null) continue;
    const response = await preview(location.id);
    if (response.status !== 200) continue;
    const { lines } = JSON.parse(response.text) as { lines: number };
    bins.push({ id: location.id, lines });
  }
  bins.sort((a, b) => b.lines - a.lines);
  if (bins.length === 0) {
    throw new Error(`${session.label} has no bin a count sheet can start at.`);
  }

  return {
    submittedId: named.submittedId,
    toReviewId: named.toReviewId,
    bins,
    sitePastCap: (await preview(siteId)).text.includes(
      'count_sheet_too_many_lines',
    ),
  };
}

/**
 * Goods with another party, found and not assumed (ADR-099, R11): the
 * records the manifest names, and the Lent list's second page, whose
 * cursor Show more sends. A volume seeded before the records has none:
 * perf names it and stops. Untimed.
 */
async function findLoans(
  session: Session,
  anchors: Anchors,
): Promise<Org['loans']> {
  const named = anchors.loans;
  if (!named?.toHandOverId || !named.lentId || !named.borrowedId) {
    throw new Error(
      `${session.label} has no lent or borrowed record named in its manifest. Was it seeded with seed:volume since ADR-099, which writes them?`,
    );
  }

  const { nextCursor } = await session.json<{ nextCursor: string | null }>(
    'GET',
    '/lent-records',
  );
  if (!nextCursor) {
    throw new Error(
      `${session.label}: the Lent list has one page. Was it seeded with seed:volume?`,
    );
  }

  // An item of the record partly back that is still with its holder: its
  // codes' places and its page read the holder's piles (R10, step 18).
  const { lentRecord } = await session.json<{
    lentRecord: {
      partnerId: string | null;
      lines: { variantId: string; productId: string; stillWithThem: string }[];
    };
  }>('GET', `/lent-records/${named.lentId}`);
  const withThem = lentRecord.lines.find(
    (line) => toUnits(line.stillWithThem) > 0n,
  );
  if (!withThem) {
    throw new Error(
      `${session.label}: the lent record partly back has nothing still with its holder. Was it seeded with seed:volume?`,
    );
  }

  // A partner's page reads the records it holds (S22a, review 22): the
  // partner of the record partly back, else of the first lent record a
  // partner holds.
  const lentPartnerId =
    lentRecord.partnerId ??
    (
      await session.json<{ entries: { partnerId: string | null }[] }>(
        'GET',
        '/lent-records?status=lent&limit=100',
      )
    ).entries.find((entry) => entry.partnerId)?.partnerId;
  if (!lentPartnerId) {
    throw new Error(
      `${session.label}: no partner holds goods lent. Was it seeded with seed:volume?`,
    );
  }

  return {
    toHandOverId: named.toHandOverId,
    lentId: named.lentId,
    borrowedId: named.borrowedId,
    lentNext: nextCursor,
    lentVariantId: withThem.variantId,
    lentProductId: withThem.productId,
    lentPartnerId,
  };
}

/** Pages of purchases looked through for the one with the most lines. */
const PURCHASE_PAGES = 5;

/**
 * Supplier returns, found and not assumed (ADR-098, R11): of the closed
 * ones and the open ones, the first page's with the most lines, and of the
 * purchases received in full, the latest pages' with the most lines. A
 * volume seeded before the returns has none: perf names it and stops.
 * Untimed.
 */
async function findSupplierReturns(
  session: Session,
): Promise<Org['supplierReturns']> {
  const mostLines = async (status: string) => {
    const { entries } = await session.json<{
      entries: { id: string; lineCount: number }[];
    }>('GET', `/supplier-returns?status=${status}&limit=50`);
    const [most] = [...entries].sort((a, b) => b.lineCount - a.lineCount);
    if (!most) {
      throw new Error(
        `${session.label} has no ${status} supplier return. Was it seeded with seed:volume since ADR-098, which writes them?`,
      );
    }
    return most.id;
  };

  let cursor: string | null = null;
  let mostLinesOrder: { id: string; lineCount: number } | undefined;
  for (let page = 0; page < PURCHASE_PAGES; page++) {
    const url: string = `/orders?direction=purchase&status=confirmed&fulfillment=all${cursor ? `&before=${cursor}` : ''}`;
    const { entries, nextCursor } = await session.json<{
      entries: { id: string; lineCount: number }[];
      nextCursor: string | null;
    }>('GET', url);
    for (const entry of entries) {
      if (!mostLinesOrder || entry.lineCount > mostLinesOrder.lineCount) {
        mostLinesOrder = entry;
      }
    }
    if (!nextCursor) break;
    cursor = nextCursor;
  }
  if (!mostLinesOrder) {
    throw new Error(`${session.label} has no purchase received in full.`);
  }

  return {
    closedId: await mostLines('closed'),
    openId: await mostLines('open'),
    mostLinesOrderId: mostLinesOrder.id,
  };
}

/** Pages walked to find the sales still to ship, and sales looked into. */
const SHIP_CASE_PAGES = 80;
const SHIP_CASE_LOOKS = 80;

/**
 * The largest sale to ship, found and not assumed (ADR-097, R10): of the
 * sales still to ship, the one with the most lines, once with no pick list
 * and once with one, so Ship's preview and Ship from's read are timed
 * with and without a print to follow. A print's lines are the ones Ship
 * from's read says it covers, each at what the print lists. Untimed.
 */
async function findShipCases(
  session: Session,
): Promise<{ unprinted: ShipCase; printed: ShipCase }> {
  const sales: { id: string; lineCount: number }[] = [];
  let cursor: string | null = null;

  for (let page = 0; page < SHIP_CASE_PAGES; page++) {
    const url: string = `/orders?outstanding=true&direction=sale${cursor ? `&before=${cursor}` : ''}`;
    const { entries, nextCursor } = await session.json<{
      entries: { id: string; lineCount: number }[];
      nextCursor: string | null;
    }>('GET', url);

    sales.push(...entries);
    if (!nextCursor) break;
    cursor = nextCursor;
  }

  // The most lines first, the list's order among equals.
  sales.sort((a, b) => b.lineCount - a.lineCount);

  let unprinted: ShipCase | undefined;
  let printed: ShipCase | undefined;

  for (const sale of sales.slice(0, SHIP_CASE_LOOKS)) {
    if (unprinted && printed) break;

    const order = await session.json<{
      pickList?: unknown;
      lines: {
        id: string;
        quantityOutstanding: string;
        isClosedShort: boolean;
      }[];
    }>('GET', `/orders/${sale.id}`);

    if (order.pickList) {
      if (printed) continue;

      const { places } = await session.json<{
        places: { lines: { lineId: string; printed?: string }[] }[];
      }>('GET', `/orders/${sale.id}/shipments/places`);
      const lines = (
        places.find((place) => place.lines.some((line) => line.printed)) ?? {
          lines: [],
        }
      ).lines
        .filter((line) => line.printed)
        .map((line) => ({ lineId: line.lineId, quantity: line.printed! }));

      if (lines.length > 0) printed = { orderId: sale.id, lines };
      continue;
    }

    if (unprinted) continue;

    const lines = order.lines
      .filter(
        (line) => !line.isClosedShort && toUnits(line.quantityOutstanding) > 0n,
      )
      .map((line) => ({
        lineId: line.id,
        quantity: line.quantityOutstanding,
      }));

    if (lines.length > 0) unprinted = { orderId: sale.id, lines };
  }

  if (!unprinted || !printed) {
    throw new Error(
      `${session.label} has no sale still to ship ${unprinted ? 'with a pick list' : 'without one'}. Was it seeded with seed:volume since ADR-097, which prints lists?`,
    );
  }

  return { unprinted, printed };
}

/** Pages through a list to collect ids and the cursor where it stopped. */
async function walk(session: Session, path: string) {
  const ids: string[] = [];
  let cursor: string | null = null;
  const join = path.includes('?') ? '&' : '?';

  for (let page = 0; page < DEEP_PAGES; page++) {
    const url: string = cursor ? `${path}${join}before=${cursor}` : path;
    const { entries, nextCursor } = await session.json<Page>('GET', url);

    ids.push(...entries.map((entry) => entry.id));
    if (!nextCursor) break;
    cursor = nextCursor;
  }

  if (!cursor) {
    throw new Error(`${session.label}: ${path} has fewer than two pages`);
  }

  return { ids, cursor };
}

// -----------------------------------------------------------------------------
// Reads (ADR-051): the lists people open, an order, and a lot's trace

/** The thirty days before today, as calendar days (ADR-057). */
function lastMonthDays(): string {
  const to = new Date();
  const from = new Date(to.getTime() - 30 * 86_400_000);
  return `from=${from.toISOString().slice(0, 10)}&to=${to.toISOString().slice(0, 10)}`;
}

/** The same thirty days as instants, for lists of instants. */
function lastMonthInstants(): string {
  const until = new Date();
  const from = new Date(until.getTime() - 30 * 86_400_000);
  return `from=${from.toISOString()}&until=${until.toISOString()}`;
}

export function readScenarios(orgs: Org[]): Scenario[] {
  const read = (
    name: string,
    path: (org: Org, n: number) => string,
    language?: string,
  ): Scenario => ({
    name,
    kind: 'read',
    budgetMs: READ_BUDGET_MS,
    send: (worker, n) => {
      const org = orgOf(orgs, worker);
      return org.session.send('GET', path(org, n), undefined, language);
    },
  });

  const preview = (name: string, found: (org: Org) => ShipCase): Scenario => ({
    name,
    kind: 'read',
    budgetMs: READ_BUDGET_MS,
    send: (worker) => {
      const org = orgOf(orgs, worker);
      const { orderId, lines } = found(org);

      return org.session.send('POST', `/orders/${orderId}/shipments/preview`, {
        fromLocationId: org.siteId,
        lines,
      });
    },
  });

  const scenarios = [
    read('GET /orders (open)', () => '/orders'),
    read('GET /orders?status=all', () => '/orders?status=all'),
    read(
      'GET /orders, page 21',
      (org) => `/orders?status=all&before=${org.deepOrders}`,
    ),
    // Orders by what has come or gone (#605): partly received or shipped,
    // the fewest at either scale, so the page reads furthest for its rows.
    read('GET /orders?fulfillment=part', () => '/orders?fulfillment=part'),
    read(
      'GET /orders/:id',
      (org, n) => `/orders/${org.orderIds[n % org.orderIds.length]}`,
    ),
    // Ship (ADR-097, R10): the dialog's two reads on the largest sale to
    // ship, from the whole site, with no pick list and following one. The
    // preview is a POST that writes nothing, so it is a read here.
    read(
      'GET /orders/:id/shipments/places',
      (org) => `/orders/${org.shipCases.unprinted.orderId}/shipments/places`,
    ),
    read(
      'GET /orders/:id/shipments/places (printed)',
      (org) => `/orders/${org.shipCases.printed.orderId}/shipments/places`,
    ),
    preview(
      'POST /orders/:id/shipments/preview',
      (org) => org.shipCases.unprinted,
    ),
    preview(
      'POST /orders/:id/shipments/preview (printed)',
      (org) => org.shipCases.printed,
    ),
    // Returns, To suppliers (ADR-098, R11): the list with its counts, the
    // quick filter that waits for the supplier, a closed return's page,
    // the shelves Ship back proposes for an open one, and what may still
    // go back for the purchase with the most lines.
    read('GET /supplier-returns', () => '/supplier-returns'),
    read(
      'GET /supplier-returns?status=sent',
      () => '/supplier-returns?status=sent',
    ),
    read(
      'GET /supplier-returns/:id',
      (org) => `/supplier-returns/${org.supplierReturns.closedId}`,
    ),
    read(
      'GET /supplier-returns/:id/ship-back',
      (org) => `/supplier-returns/${org.supplierReturns.openId}/ship-back`,
    ),
    read(
      'GET /supplier-returns/returnable/:orderId',
      (org) =>
        `/supplier-returns/returnable/${org.supplierReturns.mostLinesOrderId}`,
    ),
    // Inventory's grouped read (ADR-093): a row per code, its counts and
    // a code's places, and the Lot view. Its search is by part of a lot's
    // code, which both scales hold: G-001 named items only the small one
    // has, and found nothing at large (review 96).
    read('GET /stock/by-code', () => '/stock/by-code'),
    read('GET /stock/by-code/counts', () => '/stock/by-code/counts'),
    // The counts with Include empty on, which adds every emptied code, and
    // with Low stock on, the status the facts keep (ADR-095, R4): a count
    // is its list's rows, whichever filter is on.
    read(
      'GET /stock/by-code/counts?includeEmpty',
      () => '/stock/by-code/counts?includeEmpty=true',
    ),
    read(
      'GET /stock/by-code/counts?low',
      () => '/stock/by-code/counts?low=true',
    ),
    read('GET /stock/by-code?search', () => '/stock/by-code?search=LV-00001'),
    read('GET /stock/by-code?low', () => '/stock/by-code?low=true'),
    read('GET /stock/by-code?sort=onHand', () => '/stock/by-code?sort=onHand'),
    read(
      'GET /stock/by-code?sort=expires',
      () => '/stock/by-code?sort=expires',
    ),
    read(
      'GET /stock/by-code/:variantId/places',
      (org) => `/stock/by-code/${org.hot[0].variantId}/places`,
    ),
    read('GET /stock/by-lot', () => '/stock/by-lot'),
    read(
      'GET /stock/by-lot, page 21',
      (org) => `/stock/by-lot?before=${org.deepLots}`,
    ),
    read(
      'GET /stock/by-lot?expiringWithin',
      () => '/stock/by-lot?expiringWithin=90',
    ),
    read('GET /stock/by-lot/counts', () => '/stock/by-lot/counts'),
    read(
      'GET /stock/by-lot/counts?includeEmpty',
      () => '/stock/by-lot/counts?includeEmpty=true',
    ),
    read('GET /stock/by-lot/counts?low', () => '/stock/by-lot/counts?low=true'),
    // The Lot view's other sorts (Bob's third message, 7), each the way a
    // header's second press asks it, at most 300 ms at large or dropped.
    read(
      'GET /stock/by-lot?sort=item',
      () => '/stock/by-lot?sort=item&order=desc',
    ),
    read(
      'GET /stock/by-lot?sort=location',
      () => '/stock/by-lot?sort=location&order=desc',
    ),
    read(
      'GET /stock/by-lot?sort=quantity',
      () => '/stock/by-lot?sort=quantity&order=desc',
    ),
    read(
      'GET /stock/by-lot?sort=expires&order=desc',
      () => '/stock/by-lot?sort=expires&order=desc',
    ),
    // Where it stands (ADR-093, R8): an item's codes from the one read,
    // their sales, purchases, runs, places and lots, as an Owner reads it.
    read(
      'GET /products/:id/stock',
      (org) => `/products/${org.lowProductId}/stock`,
    ),
    read('GET /stock/movements', () => '/stock/movements'),
    read(
      'GET /stock/movements, page 21',
      (org) => `/stock/movements?before=${org.deepMovements}`,
    ),
    read(
      'GET /stock/movements?variantId',
      (org) => `/stock/movements?variantId=${org.hot[0].variantId}`,
    ),
    // One code as a stock card oldest first (ADR-093, 41a): its first
    // page's balances read every later movement of the code.
    read(
      'GET /stock/movements?variantId&order=asc',
      (org) => `/stock/movements?variantId=${org.hot[0].variantId}&order=asc`,
    ),
    // Movements for one shelf, from it or to it (ADR-051's watch; ADR-093,
    // R16): through the from and the to place's indexes.
    read(
      'GET /stock/movements?locationId',
      (org) => `/stock/movements?locationId=${org.shelfId}`,
    ),
    // Stock value a page at a time (ADR-094's amendment, R6): the first
    // page as it opens, by the item's name; Show 50 more's next page; a
    // find by part of a lot's code; the sort by value, the largest first;
    // the totals beside the list, read as it opens and after a cost is
    // set; and a find's count, read for each find (reviews 61 and 83).
    read('GET /costs/valuation', () => '/costs/valuation'),
    read(
      'GET /costs/valuation, page 2',
      (org) => `/costs/valuation?cursor=${org.valuationCursor}`,
    ),
    read(
      'GET /costs/valuation?search',
      () => '/costs/valuation?search=LV-00001',
    ),
    read(
      'GET /costs/valuation?sort=-value',
      () => '/costs/valuation?sort=-value',
    ),
    read('GET /costs/valuation/totals', () => '/costs/valuation/totals'),
    read(
      'GET /costs/valuation/count?search',
      () => '/costs/valuation/count?search=LV-00001',
    ),
    read('GET /invoices', () => '/invoices'),
    // One invoice drawn as a PDF (ADR-071), each request the next of the
    // issued ones: drawing is the server's own work, so ten at once is the
    // load to see. It stands for the six PDF routes, which share the
    // renderer.
    {
      ...read(
        'GET /invoices/:id/pdf',
        (org, n) =>
          `/invoices/${org.issuedInvoiceIds[n % org.issuedInvoiceIds.length]}/pdf`,
      ),
      budgetMs: PDF_BUDGET_MS,
    },
    // Search (ADR-056): the lookup as people type it, a code in part, a
    // name, and a typo that falls through to close matches; and a list
    // narrowed by its search.
    read('GET /lookup?q=code', () => '/lookup?q=LV-00001'),
    read('GET /lookup?q=name', () => '/lookup?q=focus'),
    read('GET /lookup?q=typo', () => '/lookup?q=fokus%20dialy'),
    read('GET /orders?search', () => '/orders?status=all&search=SO-10'),
    // Products, Partners and the item pickers searched on the server
    // (ADR-056, amended): a Chinese reader's one character, which no
    // trigram index serves; a picker asked by pinyin; and part of a
    // partner's name, which every column of the partner match tries. And
    // Products unsearched, as it opens: sorted and named by the name shown,
    // two correlated subqueries a product.
    read('GET /products', () => '/products', 'zh-Hans'),
    // Items on one type's tab (ADR-092), as it opens on Raw materials
    // where an organization keeps no products: the type's count beside
    // every tab's, its page by the type's index.
    read('GET /products?type', () => '/products?type=material', 'zh-Hans'),
    // Items sorted by stock (ADR-092): every item's stock summed to order
    // them, where the other sorts read the page's alone.
    read('GET /products?sort=stock', () => '/products?sort=stock', 'zh-Hans'),
    // Items' Low stock (ADR-093, 21a): the items with a code low or out,
    // worked out from the codes with a reorder point alone, as Reorder's
    // read starts (#534's question of a status filter's budget).
    read('GET /products?low', () => '/products?low=true', 'zh-Hans'),
    // The category tree (ADR-092): every category with its items by type,
    // read each time Items opens, for its filter's counts.
    read('GET /products/categories', () => '/products/categories', 'zh-Hans'),
    // Items' category filter (ADR-092), at the top-level category with the
    // most items beneath it, which reads its whole branch, and at the
    // bottom-level one under it, which reads that category alone.
    read(
      'GET /products?category, top',
      (org) => `/products?category=${org.categoryTop}`,
      'zh-Hans',
    ),
    read(
      'GET /products?category, bottom',
      (org) => `/products?category=${org.categoryBottom}`,
      'zh-Hans',
    ),
    read(
      'GET /products?search',
      () => `/products?search=${encodeURIComponent('专')}`,
      'zh-Hans',
    ),
    read(
      'GET /products/variants?search',
      () => '/products/variants?search=zhuanzhu',
      'zh-Hans',
    ),
    read('GET /partners?search', () => '/partners?search=harbour'),
    // Partners as it opens, and its filter for the customers (ADR-026's
    // amendment for #818, R13): every partner with what it counts as,
    // each worked out from the marks and, for an Owner, the confirmed
    // orders and the runs that name it; the filter asks the same rule
    // for its where.
    read('GET /partners', () => '/partners'),
    read('GET /partners?kind=customer', () => '/partners?kind=customer'),
    // Home (ADR-058, ADR-091): the page everyone opens first, every tile's
    // count an owner sees and Getting started, in one request.
    read('GET /home', () => '/home'),
    // Recently opened (ADR-058), read with Home and on each search's focus.
    read('GET /recent', () => '/recent?limit=6'),
    // Reorder points (ADR-085): the low list, as Home's Low stock tile
    // opens it.
    read(
      'GET /stock/reorder-points?status=low',
      () => '/stock/reorder-points?status=low',
    ),
    // Reorder by the suggested order, most first (ADR-093; #473's 16).
    read(
      'GET /stock/reorder-points?sort=suggested',
      () => '/stock/reorder-points?sort=suggested',
    ),
    // Dates and sorting (ADR-057): a sorted list's first page and a month's
    // range, each served by its index.
    read('GET /invoices?sort=total', () => '/invoices?sort=total&order=desc'),
    read(
      'GET /orders?sort=expectedAt',
      () => '/orders?status=all&sort=expectedAt',
    ),
    read('GET /invoices?from&to', () => `/invoices?${lastMonthDays()}`),
    read(
      'GET /stock/movements?from&until',
      () => `/stock/movements?${lastMonthInstants()}`,
    ),
    // One code's month as a stock card, its period's four figures (88a).
    read(
      'GET /stock/movements?variantId&from&until',
      (org) =>
        `/stock/movements?variantId=${org.hot[0].variantId}&${lastMonthInstants()}`,
    ),
    // Lent and borrowed (ADR-099, R6, R8, R11): the Lent tab as it opens,
    // with its counts; its quick filter of the day (Late) and a status; a
    // find by a lot's code, which every arm of the search tries; and the
    // second page, by the cursor the sort's keys make.
    read('GET /lent-records', () => '/lent-records'),
    read('GET /lent-records?due=late', () => '/lent-records?due=late'),
    read('GET /lent-records?status=lent', () => '/lent-records?status=lent'),
    read('GET /lent-records?search', () => '/lent-records?search=LV-00001'),
    read(
      'GET /lent-records, page 2',
      (org) => `/lent-records?cursor=${org.loans.lentNext}`,
    ),
    // A record's page: the one partly back with six lines, where each
    // line's lots are worked out, and the one to hand over with eight.
    read('GET /lent-records/:id', (org) => `/lent-records/${org.loans.lentId}`),
    read(
      'GET /lent-records/:id (to hand over)',
      (org) => `/lent-records/${org.loans.toHandOverId}`,
    ),
    // Hand over's proposal for the eight-line record, from the whole site:
    // each line's lots, earliest expiry first, never one that expires
    // before the day back (R3, S6a, S11a).
    read(
      'GET /lent-records/:id/hand-over',
      (org) =>
        `/lent-records/${org.loans.toHandOverId}/hand-over?fromLocationId=${org.siteId}`,
    ),
    // Take from's places for the same record (S27a): every place that
    // holds some of its eight lines, each with what the proposal takes
    // there, all worked out by one statement, in the same number of
    // statements whatever the number of places (#882, R2, R4). It missed
    // from its first timing, 11 December 2026 at large, 508 ms of 300
    // (S42a), when the proposal ran again at each place; its known miss
    // went with the read (S59a).
    read(
      'GET /lent-records/:id/hand-over/places',
      (org) => `/lent-records/${org.loans.toHandOverId}/hand-over/places`,
    ),
    // A partner's page (S22a, reviews 16 and 22): its records lent, then
    // those still to hand over, first five each, with no value lent; and
    // what of theirs is here.
    read(
      "GET /lent-records?partnerId (a partner's page)",
      (org) =>
        `/lent-records?partnerId=${org.loans.lentPartnerId}&status=lent&limit=5&withoutValue=true`,
    ),
    read(
      "GET /lent-records?partnerId&status=to_hand_over (a partner's page)",
      (org) =>
        `/lent-records?partnerId=${org.loans.lentPartnerId}&status=to_hand_over&limit=5&withoutValue=true`,
    ),
    read(
      "GET /borrowed-records?partnerId (a partner's page)",
      (org) =>
        `/borrowed-records?partnerId=${org.loans.lentPartnerId}&status=borrowed&limit=5`,
    ),
    // Lend's item list (S33a): every item's on hand at places of our own,
    // read once as the dialog opens.
    read(
      'GET /lent-records/items-on-hand',
      () => '/lent-records/items-on-hand',
    ),
    // An item still with a holder (R10): its places, where the holder's
    // pile is worked out from the records, and its page, Where it stands.
    read(
      'GET /stock/by-code/:variantId/places (lent out)',
      (org) => `/stock/by-code/${org.loans.lentVariantId}/places`,
    ),
    read(
      'GET /products/:id/stock (lent out)',
      (org) => `/products/${org.loans.lentProductId}/stock`,
    ),
    // Movements for one record, by the movements' reference index (R10).
    read(
      'GET /stock/movements?lentRecordId',
      (org) => `/stock/movements?lentRecordId=${org.loans.lentId}`,
    ),
    // The lookup by a lent record's number and by the ticket a repairer
    // gave, which has no trigram index (R10).
    read('GET /lookup?q=lent number', () => '/lookup?q=LN-000012'),
    read('GET /lookup?q=lent reference', () => '/lookup?q=REP-4004'),
    // Goods on consignment (ADR-099, amended, R9, R12): the third tab as it
    // opens, by its kind, with its counts; the three tabs' counts in one
    // read; a record's page, the one partly sold with six lines and its
    // sale; Report sold's read for the record on consignment with eight
    // lines; and the lookup by a record's number, as for #884's watch.
    read(
      'GET /lent-records?kind=consignment',
      () => '/lent-records?kind=consignment',
    ),
    read('GET /lent-records/tab-counts', () => '/lent-records/tab-counts'),
    read(
      'GET /lent-records/:id (partly sold)',
      (org) => `/lent-records/${org.consignment.partlySoldId}`,
    ),
    read(
      'GET /lent-records/:id/report-sold',
      (org) => `/lent-records/${org.consignment.onConsignmentId}/report-sold`,
    ),
    read('GET /lookup?q=consignment number', () => '/lookup?q=CSG-000012'),
    // Borrowed, the other tab (R7, R8): as it opens, Late, a find by a
    // word of a line's description, and a record partly given back.
    read('GET /borrowed-records', () => '/borrowed-records'),
    read('GET /borrowed-records?due=late', () => '/borrowed-records?due=late'),
    read(
      'GET /borrowed-records?search',
      () => '/borrowed-records?search=analyser',
    ),
    read(
      'GET /borrowed-records/:id',
      (org) => `/borrowed-records/${org.loans.borrowedId}`,
    ),
  ];

  // Count sheets (ADR-101, R13): the list's first page, a submitted sheet
  // at its largest and the one to review, New count sheet's read for the
  // bin with the most lines, and Movements for one sheet.
  scenarios.push(
    read('GET /count-sheets', () => '/count-sheets'),
    read(
      'GET /count-sheets/:id (submitted)',
      (org) => `/count-sheets/${org.countSheets.submittedId}`,
    ),
    read(
      'GET /count-sheets/preview (a bin)',
      (org) => `/count-sheets/preview?locationId=${org.countSheets.bins[0].id}`,
    ),
    read(
      'GET /stock/movements?countSheetId',
      (org) => `/stock/movements?countSheetId=${org.countSheets.submittedId}`,
    ),
  );
  const reviewing = orgs.filter((org) => org.countSheets.toReviewId);
  if (reviewing.length > 0) {
    scenarios.push({
      name: 'GET /count-sheets/:id (to review)',
      kind: 'read',
      budgetMs: READ_BUDGET_MS,
      send: (worker) => {
        const org = orgOf(reviewing, worker);
        return org.session.send(
          'GET',
          `/count-sheets/${org.countSheets.toReviewId}`,
        );
      },
    });
  }
  // The place with the most lines of all, its site: every line counted
  // before the refusal, which is the answer and no error.
  const pastCap = orgs.filter((org) => org.countSheets.sitePastCap);
  if (pastCap.length > 0) {
    scenarios.push({
      name: 'GET /count-sheets/preview (past the cap)',
      kind: 'read',
      budgetMs: READ_BUDGET_MS,
      send: async (worker) => {
        const org = orgOf(pastCap, worker);
        const response = await org.session.send(
          'GET',
          `/count-sheets/preview?locationId=${org.siteId}`,
        );
        return response.text.includes('count_sheet_too_many_lines')
          ? { ...response, status: 200 }
          : response;
      },
    });
  }

  // A newcomer's Home (ADR-079): the cards an Admin sees, and the welcome,
  // its first week ticked from their own audit entries and what they opened.
  scenarios.push({
    name: 'GET /home (a newcomer)',
    kind: 'read',
    budgetMs: READ_BUDGET_MS,
    send: (worker) => orgOf(orgs, worker).newcomer.send('GET', '/home'),
  });

  if (orgs.every((org) => org.anchors.traceLotId)) {
    scenarios.push(
      read(
        'GET /stock/lots/:id/trace',
        (org) => `/stock/lots/${org.anchors.traceLotId}/trace`,
      ),
    );
  }

  return scenarios;
}

// -----------------------------------------------------------------------------
// Writes: receive, ship, issue, credit, each connection with its own documents

interface Bench {
  org: Org;
  hot: Hot;
  sale: OpenOrder;
  purchase: OpenOrder;
  /** A sale of the org's hot items for the print, one of its own. */
  listed: string;
  /** A sale of several hot items for Ship of many lines, one of its own. */
  many: { orderId: string; lines: { lineId: string }[] };
  /** Open supplier returns of its own, one unit each, to ship back. */
  toShipBack: string[];
  shipments: string[];
  drafts: { invoiceId: string; lineId: string }[];
  issued: { invoiceId: string; lineId: string }[];
}

/**
 * The four writes ADR-051 budgets, run as a chain: each step's output is
 * the next step's input. Shipments made by the shipping run are the ones
 * invoiced, and the invoices issued are the ones credited, so perf brings
 * its own documents and reruns on the same seed without using up anything
 * the seed wrote.
 *
 * Every connection gets its own sale and its own purchase, for its own
 * product where there are enough products to go round. Two connections
 * shipping one product queue on its lock (ADR-045); that is the
 * concurrency check's subject, not the budget's.
 */
export class WriteChain {
  private readonly benches: Bench[] = [];

  constructor(
    private readonly orgs: Org[],
    private readonly options: LoadOptions,
    private readonly tag: string,
  ) {}

  /** Untimed: stock enough to ship, and an open sale and purchase each. */
  async prepare(): Promise<void> {
    const { connections, requests, warmup } = this.options;

    const plan = Array.from({ length: connections }, (_, worker) => {
      const org = orgOf(this.orgs, worker);
      const slot = Math.floor(worker / this.orgs.length);

      return {
        worker,
        org,
        hot: org.hot[slot % org.hot.length],
        many: manyHots(org, slot, Math.ceil(connections / this.orgs.length)),
        need:
          quota(requests, connections, worker) +
          quota(warmup, connections, worker),
      };
    });

    for (const org of this.orgs) {
      const demand = new Map<Hot, number>();

      for (const entry of plan.filter((candidate) => candidate.org === org)) {
        for (const hot of [entry.hot, ...entry.many]) {
          demand.set(hot, (demand.get(hot) ?? 0) + entry.need);
        }
      }

      await ensureSupply(org, demand, this.tag);
    }

    await inParallel(plan, 10, async ({ worker, org, hot, many, need }) => {
      const reference = `PERF-${this.tag}-${worker}`;

      this.benches[worker] = {
        org,
        hot,
        sale: await openOrder(
          org,
          'sale',
          hot.variantId,
          need,
          `${reference}S`,
        ),
        purchase: await openOrder(
          org,
          'purchase',
          hot.variantId,
          need,
          `${reference}P`,
        ),
        listed: await openListedSale(org, `${reference}L`),
        many: await openManyLineSale(org, many, need, `${reference}M`),
        toShipBack: await openSupplierReturns(org, hot, need, `${reference}R`),
        shipments: [],
        drafts: [],
        issued: [],
      };
    });
  }

  /**
   * Ship back (ADR-098, R3; R11): an open return of one unit of a lot
   * received for it, its shelf proposed by the server. Each connection
   * has a purchase and a lot of its own, so no two wait on one product's
   * lock (ADR-045), and the run goes before any other write that takes
   * stock from the hot items, so what it ships back is still there.
   */
  shipBack(): Scenario {
    return this.write('POST supplier-returns/:id/ship-back', (bench, _w, n) =>
      bench.org.session.send(
        'POST',
        `/supplier-returns/${fixture(bench.toShipBack, n, 'open supplier return')}/ship-back`,
        {},
      ),
    );
  }

  /** One unit into a new lot on the dock: a receipt that creates a lot. */
  receive(): Scenario {
    return this.write('POST receipts (new lot)', (bench, worker, n) =>
      bench.org.session.send(
        'POST',
        `/orders/${bench.purchase.orderId}/lines/${bench.purchase.lineId}/receipts`,
        {
          toLocationId: bench.org.anchors.dockLocationId,
          quantity: '1',
          lot: {
            code: `PF-${this.tag}-${worker}-${n}`,
            expiresAt: calendarDay(365),
          },
        },
      ),
    );
  }

  /**
   * A pick list from the whole site for a sale of the org's hot items,
   * one print each time, the next of its order (ADR-097, R6): what a
   * picker presses before the goods leave the shelf. Its own sale for
   * each connection, so the prints queue on no order's lock and the sales
   * the seed wrote keep the lists they have.
   */
  print(): Scenario {
    return this.write('POST pick-lists (whole site)', (bench) =>
      bench.org.session.send('POST', `/orders/${bench.listed}/pick-lists`, {
        fromLocationId: bench.org.siteId,
      }),
    );
  }

  /** One unit, lots left to the server: earliest expiry first (ADR-041). */
  ship(): Scenario {
    return this.write('POST shipments (FEFO)', async (bench) => {
      const response = await bench.org.session.send(
        'POST',
        `/orders/${bench.sale.orderId}/shipments`,
        {
          fromLocationId: bench.hot.locationId,
          lines: [{ lineId: bench.sale.lineId, quantity: '1' }],
        },
      );

      if (response.status === 201) {
        const { shipment } = JSON.parse(response.text) as {
          shipment: { id: string };
        };
        bench.shipments.push(shipment.id);
      }

      return response;
    });
  }

  /**
   * Ship of a sale of many lines (ADR-097, review 56): one unit of each of
   * its lines from the organization's whole site, lots left to the
   * server, so Ship walks every shelf and every lot of each line. Each
   * connection ships its own sale of its own hot items, so no two wait on
   * one product's lock (ADR-045).
   */
  shipMany(): Scenario {
    return this.write('POST shipments (many lines)', (bench) =>
      bench.org.session.send(
        'POST',
        `/orders/${bench.many.orderId}/shipments`,
        {
          fromLocationId: bench.org.siteId,
          lines: bench.many.lines.map(({ lineId }) => ({
            lineId,
            quantity: '1',
          })),
        },
      ),
    );
  }

  /**
   * The Shipments tab of the sale Ship of many lines shipped (ADR-097,
   * review 56): by then its connection's every Ship, each of every line,
   * the most shipments an order of this run has. Timed after that write,
   * so it reads what the write made.
   */
  shipmentsTab(): Scenario {
    return {
      name: 'GET /orders/:id/shipments (many)',
      kind: 'read',
      budgetMs: READ_BUDGET_MS,
      send: (worker) => {
        const bench = this.benches[worker];
        return bench.org.session.send(
          'GET',
          `/orders/${bench.many.orderId}/shipments`,
        );
      },
    };
  }

  /** Untimed: a draft for every shipment the shipping run made. */
  async draftInvoices(): Promise<void> {
    for (const bench of this.benches) {
      await inParallel(bench.shipments, 4, async (shipmentId) => {
        const { invoice } = await bench.org.session.json<{
          invoice: { id: string; lines: { id: string }[] };
        }>('POST', '/invoices', {
          shipmentId,
          taxCodeId: bench.org.anchors.taxCodeId,
        });

        bench.drafts.push({
          invoiceId: invoice.id,
          lineId: invoice.lines[0].id,
        });
      });
    }
  }

  issue(): Scenario {
    return this.write('POST invoices/:id/issue', async (bench, _worker, n) => {
      const draft = fixture(bench.drafts, n, 'draft');

      const response = await bench.org.session.send(
        'POST',
        `/invoices/${draft.invoiceId}/issue`,
        { invoiceDate: calendarDay() },
      );

      if (response.status === 200) bench.issued.push(draft);
      return response;
    });
  }

  /** A credit of one unit, no goods back: the path with nothing to wait on. */
  credit(): Scenario {
    return this.write('POST invoices/:id/credit-notes', (bench, _worker, n) => {
      const invoice = fixture(bench.issued, n, 'issued invoice');

      return bench.org.session.send(
        'POST',
        `/invoices/${invoice.invoiceId}/credit-notes`,
        {
          reason: 'Perf: price adjustment',
          creditDate: calendarDay(),
          lines: [{ invoiceLineId: invoice.lineId, quantity: '1' }],
        },
      );
    });
  }

  private write(
    name: string,
    send: (bench: Bench, worker: number, n: number) => ReturnType<Send>,
  ): Scenario {
    return {
      name,
      kind: 'write',
      budgetMs: WRITE_BUDGET_MS,
      send: (worker, n) => send(this.benches[worker], worker, n),
    };
  }
}

/**
 * The nth document an earlier step made. Missing means that step failed for
 * this request, and the failure is counted here too rather than hidden.
 */
function fixture<T>(items: T[], n: number, what: string): T {
  const item = items[n];
  if (!item) throw new Error(`No ${what} left: an earlier step failed`);
  return item;
}

// -----------------------------------------------------------------------------
// Count sheets (ADR-101, R13): Start, and Submit with 10, 50 and 200
// differences, each connection at a bin of its own.

/** Submit's budget, for any number of differences (the timed step's 5 s). */
const SUBMIT_BUDGET_MS = 5_000;
/** Each request is set up by a request a line, so few of them are timed. */
const COUNT_SAMPLE = { requests: 30, warmup: 10 };
const DIFFERENCES = [10, 50, 200];

/**
 * Untimed set-up cancels the connection's open sheet, and for Submit
 * starts one, counts that many lines and finishes. A count is 1 and 2 by
 * turns, so each differs from the book the last Submit left.
 */
export function countSheetWrites(orgs: Org[], connections: number): Scenario[] {
  const open = new Map<number, string>();
  const rounds = new Map<number, number>();
  const binOf = (worker: number) => {
    const org = orgOf(orgs, worker);
    const bin = org.countSheets.bins[Math.floor(worker / orgs.length)];
    if (!bin) {
      throw new Error(
        `${org.session.label} has too few bins for a count sheet a connection.`,
      );
    }
    return { session: org.session, ...bin };
  };

  const cancel = async (worker: number) => {
    const id = open.get(worker);
    if (!id) return;
    await binOf(worker).session.json('POST', `/count-sheets/${id}/cancel`);
    open.delete(worker);
  };

  const start = async (worker: number) => {
    const { session, id } = binOf(worker);
    const response = await session.send('POST', '/count-sheets', {
      locationId: id,
    });
    if (response.status < 300) {
      const { countSheet } = JSON.parse(response.text) as {
        countSheet: { id: string };
      };
      open.set(worker, countSheet.id);
    }
    return response;
  };

  const toReview = async (worker: number, differences: number) => {
    await cancel(worker);
    const { session, id } = binOf(worker);
    const { countSheet } = await session.json<{
      countSheet: { id: string; lines: { id: string }[] };
    }>('POST', '/count-sheets', { locationId: id });
    open.set(worker, countSheet.id);
    const round = rounds.get(worker) ?? 0;
    rounds.set(worker, round + 1);
    for (const line of countSheet.lines.slice(0, differences)) {
      await session.json(
        'PUT',
        `/count-sheets/${countSheet.id}/lines/${line.id}/count`,
        { countedQuantity: round % 2 === 0 ? '1' : '2' },
      );
    }
    await session.json(
      'POST',
      `/count-sheets/${countSheet.id}/finish-counting`,
    );
  };

  // A size no organization's bin of its own holds is left out, as 200 is
  // at small.
  const fits = (lines: number) =>
    Array.from({ length: connections }, (_, worker) => binOf(worker)).every(
      (bin) => bin.lines >= lines,
    );

  return [
    {
      name: 'POST /count-sheets (a bin)',
      kind: 'write',
      budgetMs: WRITE_BUDGET_MS,
      sample: COUNT_SAMPLE,
      before: cancel,
      send: start,
    },
    ...DIFFERENCES.filter(fits).map((differences): Scenario => ({
      name: `POST /count-sheets/:id/submit (${differences})`,
      kind: 'write',
      budgetMs: SUBMIT_BUDGET_MS,
      sample: COUNT_SAMPLE,
      before: (worker) => toReview(worker, differences),
      send: async (worker) => {
        const response = await binOf(worker).session.send(
          'POST',
          `/count-sheets/${open.get(worker)}/submit`,
        );
        if (response.status < 300) open.delete(worker);
        return response;
      },
    })),
  ];
}

// -----------------------------------------------------------------------------
// Concurrency (ADR-051): one product, several connections, stock adds up

/**
 * Ten connections ship one unit of the same product twenty times each,
 * spread over four orders, so connections also share orders. Passes when
 * every shipment succeeded, the shelf went down by exactly what shipped,
 * and each order's shipped quantity matches what went out against it.
 *
 * A deadlock surfaces as a 500 and fails it; so does a lost update, which
 * would show as stock and orders disagreeing.
 */
export async function concurrencyCheck(
  org: Org,
  tag: string,
): Promise<ConcurrencyResult> {
  const connections = 10;
  const perConnection = 20;
  const orderCount = 4;
  const hot = org.hot[0];

  const counts = Array.from({ length: orderCount }, (_, order) =>
    Array.from({ length: connections }).reduce<number>(
      (sum, _unused, worker) =>
        worker % orderCount === order ? sum + perConnection : sum,
      0,
    ),
  );
  const attempted = connections * perConnection;

  await ensureSupply(org, new Map([[hot, attempted]]), `${tag}C`);

  const orders: OpenOrder[] = [];
  for (const [index, count] of counts.entries()) {
    orders.push(
      await openOrder(
        org,
        'sale',
        hot.variantId,
        count,
        `PERF-${tag}-C${index}`,
      ),
    );
  }

  const before = await stockAt(org, hot);
  const shipped = counts.map(() => 0);

  const stats = await runLoad(
    async (worker) => {
      const index = worker % orderCount;
      const response = await org.session.send(
        'POST',
        `/orders/${orders[index].orderId}/shipments`,
        {
          fromLocationId: hot.locationId,
          lines: [{ lineId: orders[index].lineId, quantity: '1' }],
        },
      );

      if (response.status === 201) shipped[index]++;
      return response;
    },
    { connections, requests: attempted, warmup: 0 },
  );

  const after = await stockAt(org, hot);

  const fulfilled = await Promise.all(
    orders.map(async (order) => {
      const detail = await org.session.json<{
        lines: { id: string; quantityFulfilled: string }[];
      }>('GET', `/orders/${order.orderId}`);

      return detail.lines.find((line) => line.id === order.lineId)!
        .quantityFulfilled;
    }),
  );

  const totalShipped = shipped.reduce((sum, count) => sum + count, 0);
  const reasons: string[] = [];

  if (stats.errors > 0) {
    reasons.push(`${stats.errors} of ${attempted} shipments failed.`);
  }

  if (before - after !== toUnits(String(totalShipped))) {
    reasons.push(
      `Stock went from ${fromUnits(before)} to ${fromUnits(after)}, but ${totalShipped} shipped.`,
    );
  }

  orders.forEach((order, index) => {
    if (toUnits(fulfilled[index]) !== toUnits(String(shipped[index]))) {
      reasons.push(
        `${order.reference} says ${fulfilled[index]} shipped; ${shipped[index]} shipments succeeded.`,
      );
    }
  });

  return {
    passed: reasons.length === 0,
    connections,
    attempted,
    shipped: totalShipped,
    errors: stats.errors,
    errorSamples: stats.errorSamples,
    stockBefore: fromUnits(before),
    stockAfter: fromUnits(after),
    orders: orders.map((order, index) => ({
      reference: order.reference,
      shipped: shipped[index],
      fulfilled: fulfilled[index],
    })),
    reasons,
  };
}

// -----------------------------------------------------------------------------
// Set-up helpers

/**
 * Enough stock on each product's shelf for what perf will ship, received
 * if short. Free is what nobody holds; anything backordered is already
 * waiting for new stock and would take it first (ADR-045), so it is added
 * to the need. A tenth more on top, so a hold computed a moment later
 * never falls one unit short.
 */
async function ensureSupply(
  org: Org,
  demand: Map<Hot, number>,
  tag: string,
): Promise<void> {
  const receipts: { hot: Hot; quantity: number }[] = [];

  for (const [hot, need] of demand) {
    // Its code's row, which a search for its code lists among others.
    const { entries } = await org.session.json<{
      entries: { variantId: string; free: string; short: string }[];
    }>('GET', `/stock/by-code?search=${encodeURIComponent(hot.sku)}`);
    const row = entries.find((entry) => entry.variantId === hot.variantId);
    const needed = toUnits(String(need));
    const free = row ? toUnits(row.free) : 0n;
    const backordered = row ? toUnits(row.short) : 0n;
    const onShelf = await stockAt(org, hot);

    const short = [needed + backordered - free, needed - onShelf].reduce(
      (a, b) => (a > b ? a : b),
    );

    if (short > 0n) {
      receipts.push({
        hot,
        quantity: wholeUnitsUp(short) + Math.ceil(need / 10),
      });
    }
  }

  if (receipts.length === 0) return;

  const { order } = await org.session.json<CreatedOrder>('POST', '/orders', {
    partnerId: org.anchors.supplierId,
    direction: 'purchase',
    reference: `PERF-${tag}-SUPPLY`,
    lines: receipts.map(({ hot, quantity }) => ({
      variantId: hot.variantId,
      quantityOrdered: String(quantity),
      unitPrice: '1.00',
      currency: 'CAD',
    })),
  });

  await org.session.json('PATCH', `/orders/${order.id}`, {
    status: 'confirmed',
  });

  for (const [index, { hot, quantity }] of receipts.entries()) {
    await org.session.json(
      'POST',
      `/orders/${order.id}/lines/${lineForVariant(order.lines, hot.variantId).id}/receipts`,
      {
        toLocationId: hot.locationId,
        quantity: String(quantity),
        lot: { code: `PS-${tag}-${index}`, expiresAt: calendarDay(400) },
      },
    );
  }
}

/** A confirmed one-line order, priced, ready to ship or receive against. */
async function openOrder(
  org: Org,
  direction: 'sale' | 'purchase',
  variantId: string,
  quantity: number,
  reference: string,
): Promise<OpenOrder> {
  const { order } = await org.session.json<CreatedOrder>('POST', '/orders', {
    partnerId:
      direction === 'sale' ? org.anchors.customerId : org.anchors.supplierId,
    direction,
    reference,
    lines: [
      {
        variantId,
        quantityOrdered: String(quantity),
        unitPrice: '10.00',
        currency: 'CAD',
      },
    ],
  });

  await org.session.json('PATCH', `/orders/${order.id}`, {
    status: 'confirmed',
  });

  return { orderId: order.id, lineId: order.lines[0].id, reference };
}

/**
 * `count` open supplier returns, one unit each, of a lot of its own: a
 * purchase of the hot item, received whole into a new lot on its shelf,
 * and a return raised against it for each unit (ADR-098, R1). Untimed.
 */
async function openSupplierReturns(
  org: Org,
  hot: Hot,
  count: number,
  reference: string,
): Promise<string[]> {
  const purchase = await openOrder(
    org,
    'purchase',
    hot.variantId,
    count + 5,
    reference,
  );
  const { movement } = await org.session.json<{
    movement: { lotId: string | null };
  }>('POST', `/orders/${purchase.orderId}/lines/${purchase.lineId}/receipts`, {
    toLocationId: hot.locationId,
    quantity: String(count + 5),
    lot: { code: `SB-${reference}`, expiresAt: calendarDay(400) },
  });
  if (!movement.lotId) throw new Error(`${reference} received into no lot`);

  const ids: string[] = [];
  for (let unit = 0; unit < count; unit++) {
    const { supplierReturn } = await org.session.json<{
      supplierReturn: { id: string };
    }>('POST', '/supplier-returns', {
      orderId: purchase.orderId,
      lines: [
        {
          variantId: hot.variantId,
          lots: [{ lotId: movement.lotId, quantity: '1' }],
          reason: 'damaged',
          answerWanted: 'credit',
        },
      ],
    });
    ids.push(supplierReturn.id);
  }
  return ids;
}

/**
 * A confirmed sale of one unit of each of the org's hot items, the
 * products with the most lots on a shelf, so the print walks the most
 * lots a site's list can: up to six lines, as many as a seeded sale has.
 */
async function openListedSale(org: Org, reference: string): Promise<string> {
  const { order } = await org.session.json<CreatedOrder>('POST', '/orders', {
    partnerId: org.anchors.customerId,
    direction: 'sale',
    reference,
    lines: org.hot.slice(0, 6).map((hot) => ({
      variantId: hot.variantId,
      quantityOrdered: '1',
      unitPrice: '10.00',
      currency: 'CAD',
    })),
  });

  await org.session.json('PATCH', `/orders/${order.id}`, {
    status: 'confirmed',
  });

  return order.id;
}

/**
 * The hot items of one connection's sale of many lines: the org's hot
 * items shared out among its connections, none shared, up to six lines,
 * as many as a seeded sale has. Where there are more connections than hot
 * items, one each, shared round.
 */
function manyHots(org: Org, slot: number, perOrg: number): Hot[] {
  const count = Math.max(1, Math.min(6, Math.floor(org.hot.length / perOrg)));
  return Array.from(
    { length: count },
    (_, index) => org.hot[(slot * count + index) % org.hot.length],
  );
}

/** A confirmed sale of each item named, the quantity on every line. */
async function openManyLineSale(
  org: Org,
  hots: Hot[],
  quantity: number,
  reference: string,
): Promise<Bench['many']> {
  const { order } = await org.session.json<CreatedOrder>('POST', '/orders', {
    partnerId: org.anchors.customerId,
    direction: 'sale',
    reference,
    lines: hots.map((hot) => ({
      variantId: hot.variantId,
      quantityOrdered: String(quantity),
      unitPrice: '10.00',
      currency: 'CAD',
    })),
  });

  await org.session.json('PATCH', `/orders/${order.id}`, {
    status: 'confirmed',
  });

  return {
    orderId: order.id,
    lines: order.lines.map((line) => ({ lineId: line.id })),
  };
}

/** On hand for one product on one shelf, every lot, in exact units. */
async function stockAt(org: Org, hot: Hot): Promise<bigint> {
  const { places } = await org.session.json<{
    places: { lots: { quantity: string }[] }[];
  }>(
    'GET',
    `/stock/by-code/${hot.variantId}/places?locationId=${hot.locationId}`,
  );
  return sumUnits(
    places.flatMap((place) => place.lots.map((lot) => lot.quantity)),
  );
}

/**
 * Every row of the Lot view, a lot at each place, page by page, and the
 * cursor about a thousand rows in for the deep-page read. Untimed:
 * discovery, never a measurement.
 */
async function everyLotRow(session: Session) {
  const rows: LotRow[] = [];
  let cursor: string | null = null;
  let deep: string | null = null;

  do {
    const after: string = cursor ? `&before=${cursor}` : '';
    const page: { entries: LotRow[]; nextCursor: string | null } =
      await session.json('GET', `/stock/by-lot?limit=100${after}`);

    rows.push(...page.entries);
    cursor = page.nextCursor;
    if (rows.length <= 1_000 && cursor) deep = cursor;
  } while (cursor);

  return { rows, deep: deep ?? '' };
}
