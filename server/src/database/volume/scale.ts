import { resolve } from 'node:path';

export const SCALES = ['small', 'large'] as const;

export type Scale = (typeof SCALES)[number];

/**
 * Where seed:volume writes what perf needs to sign in and find its way,
 * beside the perf scripts and gitignored: a file per scale, so seeding one
 * leaves the other's in place (ADR-081).
 */
export function manifestPath(scale: Scale): string {
  return resolve(__dirname, '..', '..', '..', 'perf', `volume-${scale}.json`);
}

/** The year the seed writes, a week at a time. */
export const WEEKS = 52;

/**
 * What one organization holds after a year, per scale (ADR-051).
 *
 * Counts are targets for what gets created; the stock movements follow from
 * them rather than being set directly, since every movement comes from a
 * receipt, a putaway, a shipment, a run, a count or a sample. The seed
 * prints what it actually wrote, and that is what a report compares.
 */
export interface Volume {
  products: number;
  /** Shares of the catalogue; whatever is left is goods. */
  materialShare: number;
  packagingShare: number;
  /** Of goods, how many are lot-tracked. Materials always are. */
  trackedGoodsShare: number;

  suppliers: number;
  customers: number;

  /**
   * Everyone who works here, the Owner and the newcomer among them, and
   * the roles the Owner made for them (ADR-080, ADR-081).
   */
  members: number;
  madeRoles: number;

  /** Bins under the one site: raw materials apart from finished goods. */
  materialBins: number;
  goodsBins: number;

  /** Active recipes, each making one lot-tracked good from materials. */
  recipes: number;

  purchaseOrders: number;
  saleOrders: number;
  productionRuns: number;
  /** Cycle-count corrections, in and out. */
  adjustments: number;
  /** Hand-outs to a customer, recorded so a recall finds them (ADR-042). */
  samples: number;

  /** Of sales that ship, how many go in two parts a week apart. */
  splitShare: number;
  /** Of shipments, how many are invoiced. */
  invoiceShare: number;
  /** Of issued invoices, how many get a credit with no goods back. */
  creditShare: number;
  /** Of issued invoices, how many get an RMA, a return and its credit. */
  rmaShare: number;
  /**
   * Of the purchases received in full, how many have goods sent back to
   * their supplier (ADR-098): about one in twenty-five, a return in ten of
   * them still open, two waiting for the supplier's answer, six answered
   * and one cancelled, by position (write-supplier-returns.ts).
   */
  supplierReturnShare: number;
  /** Orders left as drafts, and confirmed ones left open, at year end. */
  draftShare: number;
  openShare: number;
  /**
   * Goods with another party (ADR-099): lent records, raised to customers,
   * suppliers and our own people, and borrowed records from partners, each
   * in a state by its position (write-loans.ts). About one lent record in
   * forty-five sales, and a borrowed one in five of those.
   */
  lentRecords: number;
  borrowedRecords: number;
  /**
   * Goods on consignment (ADR-099, amended): consignment records raised to
   * customers, each in a state by its position and with the sales its
   * store reported (write-consignment.ts), in the same number as lent
   * records.
   */
  consignmentRecords: number;
}

const SMALL: Volume = {
  products: 500,
  materialShare: 0.15,
  packagingShare: 0.1,
  trackedGoodsShare: 0.34,

  suppliers: 60,
  customers: 240,

  members: 15,
  madeRoles: 4,

  materialBins: 4,
  goodsBins: 20,

  recipes: 25,

  purchaseOrders: 1_500,
  saleOrders: 3_500,
  productionRuns: 100,
  adjustments: 5_000,
  samples: 300,

  splitShare: 0.8,
  invoiceShare: 0.35,
  creditShare: 0.075,
  rmaShare: 0.025,
  supplierReturnShare: 0.04,
  draftShare: 0.03,
  openShare: 0.05,
  lentRecords: 80,
  borrowedRecords: 16,
  consignmentRecords: 80,
};

/**
 * Ten times small in everything that is a count. Shares stay the same: a
 * larger customer is more of the same business, not a different one. Bins
 * grow five times, since a warehouse grows by aisles rather than by tenfold,
 * and made roles three times, since more people share the same few jobs.
 */
const LARGE: Volume = {
  ...SMALL,
  products: 5_000,
  suppliers: 600,
  customers: 2_400,
  members: 150,
  madeRoles: 12,
  materialBins: 20,
  goodsBins: 100,
  recipes: 250,
  purchaseOrders: 15_000,
  saleOrders: 35_000,
  productionRuns: 1_000,
  adjustments: 50_000,
  samples: 3_000,
  lentRecords: 800,
  borrowedRecords: 160,
  consignmentRecords: 800,
};

export const VOLUMES: Record<Scale, Volume> = { small: SMALL, large: LARGE };

/** Spreads a yearly total over the weeks so the year adds up exactly. */
export function inWeek(total: number, week: number): number {
  return (
    Math.floor((total * (week + 1)) / WEEKS) -
    Math.floor((total * week) / WEEKS)
  );
}
