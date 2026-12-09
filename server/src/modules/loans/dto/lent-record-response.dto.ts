import type { LentPurpose, LentRecordStatus } from '../../../database/schema';

/**
 * Lent records as the API returns them (ADR-068, ADR-099), described for
 * the OpenAPI document by the CLI plugin: not the organization, or who
 * cancelled one.
 */

/** One item lent, and what is free of it now. */
export class LentRecordLine {
  id!: string;
  variantId!: string;
  productId!: string;
  /** The code as the record keeps it. */
  sku!: string;
  /** The item's name in the reader's language (ADR-056). */
  description!: string;
  quantity!: string;
  /**
   * While the record is to hand over, what of the item is free now, as
   * Stock's Free: usable less what confirmed sales hold. More than this is
   * lent all the same (R2); what is on the shelf at hand-over decides. Null
   * once handed over or cancelled.
   */
  freeNow!: string | null;
}

export class LentRecordDetail {
  id!: string;
  number!: string;
  status!: LentRecordStatus;
  /** The partner who holds the goods; null for our own people. */
  partnerId!: string | null;
  partnerName!: string | null;
  /** Who of our own people holds them, and where; null for a partner. */
  whoAndWhere!: string | null;
  purpose!: LentPurpose;
  contact!: string | null;
  /** YYYY-MM-DD (ADR-052). */
  expectedBack!: string;
  /** Their own number for it, a repair shop's ticket. */
  theirReference!: string | null;
  note!: string | null;
  /** Who raised it, by name, and when. */
  raisedByName!: string;
  createdAt!: Date;
  cancelledAt!: Date | null;
  lines!: LentRecordLine[];
}

export class LentRecordEnvelope {
  lentRecord!: LentRecordDetail;
}
