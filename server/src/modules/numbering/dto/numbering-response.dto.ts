import type { NumberingReset } from '../../../database/schema';

/**
 * The Numbering section as the API returns it (ADR-068, ADR-073),
 * described for the OpenAPI document by the CLI plugin.
 */

/** Today's next number under each reset, so changing one shows the right one. */
export class NumberingNext {
  never!: number;
  yearly!: number;
  monthly!: number;
  daily!: number;
}

export class NumberingSeries {
  /** As written, date tokens included. */
  prefix!: string;
  digits!: number;
  reset!: NumberingReset;
  next!: NumberingNext;
  /** The last number given in the series, as printed; null before the first. */
  last!: string | null;
}

export class Numbering {
  invoice!: NumberingSeries;
  creditNote!: NumberingSeries;
  returnAuthorization!: NumberingSeries;
  saleOrder!: NumberingSeries;
  purchaseOrder!: NumberingSeries;
  /**
   * The codes of lots made here, where a delivery shows none (ADR-094):
   * last is the latest lot made here.
   */
  lot!: NumberingSeries;
  /** Goods going back to a supplier (ADR-098). */
  supplierReturn!: NumberingSeries;
  /** Goods lent, LN-000001 (ADR-099). */
  lentRecord!: NumberingSeries;
  /** Goods borrowed, BW-000001 (ADR-099). */
  borrowedRecord!: NumberingSeries;
  /** Goods on consignment at a store, CSG-000001 (ADR-099, amended). */
  consignmentRecord!: NumberingSeries;
  /** A place counted, CNT-000001 (ADR-101). */
  countSheet!: NumberingSeries;
  documentsInDateOrder!: boolean;
  /** The organization's today (ADR-072), which a preview prints. */
  today!: string;
}

export class NumberingEnvelope {
  numbering!: Numbering;
}
