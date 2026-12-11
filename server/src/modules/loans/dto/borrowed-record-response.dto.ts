import { ApiProperty } from '@nestjs/swagger';

import {
  BORROWED_OUTCOMES,
  BORROWED_PURPOSES,
  BORROWED_RECORD_STATUSES,
  type BorrowedOutcome,
  type BorrowedPurpose,
  type BorrowedRecordStatus,
} from '../../../database/schema';

/**
 * Borrowed records as the API returns them (ADR-068, ADR-099, R7),
 * described for the OpenAPI document by the CLI plugin: not the
 * organization. No stock, no value: the goods are another party's.
 */

/** One thing borrowed, and how much of it is still here. */
export class BorrowedRecordLine {
  id!: string;
  /** The item, where it is one of ours; null for words. */
  variantId!: string | null;
  productId!: string | null;
  /** The item's code as the record keeps it; null for words. */
  sku!: string | null;
  /**
   * What it is: the item's name in the reader's language (ADR-056), or the
   * words typed where it is no item of ours.
   */
  description!: string;
  /** Its lot or serial, as printed on it. */
  lotOrSerial!: string | null;
  /** Where it is kept, a place of our own. */
  locationId!: string;
  /** How many were borrowed. */
  quantity!: string;
  /** How many went back to the owner. */
  givenBack!: string;
  /** How many were lost or damaged here. */
  lostOrDamaged!: string;
  /**
   * Borrowed less given back less lost or damaged, worked out by the
   * server: what Give back and Lost or damaged here offer. The record
   * closes itself when every line's is none.
   */
  stillHere!: string;
}

/** How many of a line one part settled. */
export class BorrowedRecordSettlementLine {
  lineId!: string;
  quantity!: string;
}

/**
 * A part of the record settled (R7, E6): given back, or lost or damaged
 * here with what happened and the day the owner was told; when, by whom;
 * and, once undone (S19a), when, by whom and why, no longer counted.
 */
export class BorrowedRecordSettlement {
  id!: string;
  @ApiProperty({ enum: BORROWED_OUTCOMES })
  outcome!: BorrowedOutcome;
  /** What happened, for lost or damaged; null for a give-back. */
  whatHappened!: string | null;
  /** YYYY-MM-DD, the day the owner was told; null for a give-back. */
  ownerToldOn!: string | null;
  recordedAt!: Date;
  recordedByName!: string;
  lines!: BorrowedRecordSettlementLine[];
  /** When it was undone, by whom and why; null while it stands. */
  undoneAt!: Date | null;
  undoneByName!: string | null;
  undoReason!: string | null;
}

/** A Move the day… (S19a): from and to, why, by whom and when. */
export class BorrowedRecordDayMove {
  /** YYYY-MM-DD, the day to give back before. */
  fromDay!: string;
  /** YYYY-MM-DD, the day to give back after. */
  toDay!: string;
  reason!: string;
  movedByName!: string;
  movedAt!: Date;
}

export class BorrowedRecordDetail {
  id!: string;
  number!: string;
  @ApiProperty({ enum: BORROWED_RECORD_STATUSES })
  status!: BorrowedRecordStatus;
  /** Whose goods they are. */
  partnerId!: string;
  partnerName!: string;
  @ApiProperty({ enum: BORROWED_PURPOSES })
  purpose!: BorrowedPurpose;
  contact!: string | null;
  /** YYYY-MM-DD (ADR-052). */
  giveBackBy!: string;
  /**
   * While borrowed, the days since the day to give back, in the
   * organization's days (ADR-072): late from the day after (R7, as R6);
   * null when not late, as the Borrowed tab's Late reads it.
   */
  daysLate!: number | null;
  /** The owner's own number for the loan. */
  theirReference!: string | null;
  /** How the goods were when they arrived (E6). */
  conditionOnArrival!: string | null;
  note!: string | null;
  /** Who recorded it, by name, and when. */
  recordedByName!: string;
  createdAt!: Date;
  /** When it was cancelled, by whom and why (S19a); null otherwise. */
  cancelledAt!: Date | null;
  cancelledByName!: string | null;
  cancelReason!: string | null;
  lines!: BorrowedRecordLine[];
  /**
   * Each part given back or lost or damaged here, the last first, the
   * undone ones among them with their undo.
   */
  settlements!: BorrowedRecordSettlement[];
  /** Each Move the day…, the first first (S19a). */
  dayMoves!: BorrowedRecordDayMove[];
}

export class BorrowedRecordEnvelope {
  borrowedRecord!: BorrowedRecordDetail;
}

/**
 * What a record borrows, in one unit (R8): quantities in two are not
 * added. Lines of words have no unit.
 */
export class BorrowedRecordQuantity {
  /** The item's unit ("each", "kg"); null for lines of words. */
  unitOfMeasure!: string | null;
  /** How many its lines borrow. */
  quantity!: string;
  /** How many are still here. */
  stillHere!: string;
}

/** A row of Lent and borrowed, Borrowed (ADR-099, R7, R8). */
export class BorrowedRecordSummary {
  id!: string;
  number!: string;
  @ApiProperty({ enum: BORROWED_RECORD_STATUSES })
  status!: BorrowedRecordStatus;
  partnerId!: string;
  partnerName!: string;
  @ApiProperty({ enum: BORROWED_PURPOSES })
  purpose!: BorrowedPurpose;
  /** YYYY-MM-DD (ADR-052). */
  giveBackBy!: string;
  /** As the record's page says it: null when not late. */
  daysLate!: number | null;
  /** How often its day to give back was moved (E8; S19a). */
  dayMoves!: number;
  /** Its lines' quantities, a unit each, the most first. */
  quantities!: BorrowedRecordQuantity[];
  lineCount!: number;
  /** YYYY-MM-DD, the day recorded in the organization's days (ADR-072). */
  recordedOn!: string;
  createdAt!: Date;
}

/** Each quick filter's count, with the other filters kept (#609). */
export class BorrowedRecordCounts {
  /** Borrowed, past the day to give back. */
  late!: number;
  /** Borrowed, due to give back within 7 days, today among them. */
  soon!: number;
  borrowed!: number;
  closed!: number;
  cancelled!: number;
  all!: number;
}

/** GET /borrowed-records: a page of Lent and borrowed, Borrowed. */
export class BorrowedRecordPage {
  entries!: BorrowedRecordSummary[];
  /** Pass as `cursor` for the next page. Null when there is no more. */
  nextCursor!: string | null;
  /** With the first page; null with the pages after it. */
  counts!: BorrowedRecordCounts | null;
}
