/**
 * Report sold as the API returns it (ADR-068; ADR-099, amended, R4),
 * described for the OpenAPI document by the CLI plugin.
 */

/** One of the record's lots at the store, and how many of it are there. */
export class ReportSoldLot {
  /** Null for an item without lots. */
  lotId!: string | null;
  lotCode!: string | null;
  /** YYYY-MM-DD (ADR-052); null where the lot has no day. */
  expiresAt!: string | null;
  /** Expired by the organization's today: sold all the same (CE4). */
  expired!: boolean;
  /** Handed over less sold, back and closed, worked out by the server. */
  stillWithThem!: string;
}

/** One of the record's lines as the dialog opens it. */
export class ReportSoldPlanLine {
  lineId!: string;
  variantId!: string;
  sku!: string;
  tracksLots!: boolean;
  /** The line's lots at the store together. */
  stillWithThem!: string;
  /** Earliest expiry first, as Report sold takes them; none at zero. */
  lots!: ReportSoldLot[];
  /** Proposed as New order proposes it, from the store's list; else null. */
  unitPrice!: string | null;
  currency!: string | null;
}

/** A report number recorded before for the store, still standing (CE10). */
export class ReportSoldSameReport {
  /** YYYY-MM-DD, the day it was recorded, in the organization's days. */
  recordedOn!: string;
  orderId!: string;
  orderNumber!: string;
  /**
   * The consignment record it was reported on, this one or another of the
   * store's: one report may cover several (CS25a).
   */
  lentRecordId!: string;
  /** That record's number, CSG- and six digits. */
  recordNumber!: string;
}

/**
 * Every sale this report number was recorded with before for the store,
 * still standing (CE10, CS25a): up to three named, the first recorded
 * first, and how many more.
 */
export class ReportSoldSameReports {
  sales!: ReportSoldSameReport[];
  /** How many more there are than those named. */
  more!: number;
}

/** Report sold's read, before the dialog (R4, CE10). */
export class ReportSoldPlan {
  /** The store's place, which the shipment leaves from. */
  placeName!: string;
  /**
   * The currency a typed price is in: the store's list's, or the
   * organization's own; null where neither is set.
   */
  currency!: string | null;
  lines!: ReportSoldPlanLine[];
  /**
   * A consignment record whose next report due is before the
   * organization's today (ADR-099, amended, CS31a): the report then asks
   * for the next day, unless it closes the record. False for a loan,
   * whose day a report never moves.
   */
  dayPassed!: boolean;
  /**
   * The first of `sameReports`' sales, kept for a tab that reads it alone;
   * null where no report number was asked of, or none was recorded.
   */
  sameReport!: ReportSoldSameReport | null;
  /**
   * Null where no report number was asked of, or none was recorded; its
   * case and outer spaces aside (CS25a).
   */
  sameReports!: ReportSoldSameReports | null;
  /**
   * Null where the reader may create invoices, so the save drafts the
   * invoice too (CE11); else up to three members who may, by name, those
   * who joined first first, for the line that says whom to ask.
   */
  invoiceMakers!: string[] | null;
}

export class ReportSoldPlanEnvelope {
  reportSold!: ReportSoldPlan;
}

/** A lot that had expired when the store sold it (CE4). */
export class ReportedExpiredLot {
  sku!: string;
  lotCode!: string;
  /** YYYY-MM-DD (ADR-052). */
  expiresAt!: string;
}

/**
 * What Report sold made: its sale, the sale's shipment and its draft
 * invoice, whether the record closed at none still with them, and the
 * expired lots taken all the same, for the message; the record's page
 * reads it again.
 */
export class ReportedSale {
  orderId!: string;
  orderNumber!: string;
  shipmentId!: string;
  /**
   * The draft invoice made in the same save, billing the shipment (CE11);
   * null where the reporter may not create invoices, so an invoice is
   * still to make.
   */
  invoiceId!: string | null;
  /**
   * Null where the draft was made; else up to three members who may
   * create invoices, by name, those who joined first first, for the
   * message that says an invoice is still to make and whom to ask.
   */
  invoiceMakers!: string[] | null;
  recordClosed!: boolean;
  expiredLots!: ReportedExpiredLot[];
}

export class ReportedSaleEnvelope {
  reportedSale!: ReportedSale;
}

/**
 * Where a return on a reported sale may go back to (ADR-099, amended, CE6,
 * CE13): the store's place, on the consignment record the sale was
 * reported from, while that record is open. Take a return offers it, and
 * sends the record, never the place.
 */
export class ReturnToStore {
  lentRecordId!: string;
  /** The record's number, CSG- and six digits. */
  number!: string;
  /** The store, as the record's partner is named now. */
  storeName!: string;
}
