import { ApiProperty } from '@nestjs/swagger';

import {
  COUNT_SHEET_STATUSES,
  COUNT_SHEET_WHYS,
  type CountSheetStatus,
  type CountSheetWhy,
  LOT_EXPIRIES,
  type LotExpiry,
} from '../../../database/schema';

/**
 * Count sheets as the API returns them (ADR-068, ADR-101), described for
 * the OpenAPI document by the CLI plugin: not the organization.
 */

/** How a counted line came out: its count against its book. */
export const COUNT_SHEET_RESULTS = [
  'matches',
  'over',
  'short',
  'not_counted',
] as const;

export type CountSheetResult = (typeof COUNT_SHEET_RESULTS)[number];

/** What Start would list at a place, read before it (S5a). */
export class CountSheetPreview {
  /** Lines on hand there: an item, and its lot, at a shelf. */
  lines!: number;
}

/** One item, and its lot, at one shelf of the sheet's place. */
export class CountSheetLine {
  id!: string;
  /** The shelf. */
  locationId!: string;
  /** Null for a reader without `locations.view` (ADR-093, 96a). */
  locationName!: string | null;
  locationCode!: string | null;
  /** The places above it, the site first; empty for such a reader. */
  locationPath!: string[];
  variantId!: string;
  productId!: string;
  sku!: string;
  /** The item's name in the reader's language (ADR-056). */
  description!: string;
  /** Null for an item without lots. */
  lotId!: string | null;
  lotCode!: string | null;
  /** YYYY-MM-DD (ADR-052); null where the lot has no day. */
  expiresAt!: string | null;
  /** Which expiry the lot has (ADR-094, R9); null for an item without lots. */
  @ApiProperty({ enum: LOT_EXPIRIES, nullable: true })
  expiry!: LotExpiry | null;
  /** The unit the quantities were in when it was listed. */
  unitOfMeasure!: string;
  /**
   * Whether a count may be typed while the sheet is Counting: every line
   * at first, then only those Count again sent back (J4).
   */
  toCount!: boolean;
  /** Null is Not counted, never zero (R4). */
  countedQuantity!: string | null;
  countedByName!: string | null;
  countedAt!: Date | null;
  /** Sent back once or more by Count again (J3). */
  countedAgain!: boolean;
  /**
   * What the stock said, when it was read, and the count less it, null
   * where the line is not counted. Absent, with the result, while the count is
   * blind (R3): the sheet Counting, To review for a reader who may not
   * correct counts, or cancelled.
   */
  bookQuantity?: string;
  bookReadAt?: Date;
  /**
   * Its first count, once sent back with one (R18), beside the count that
   * stands; null where it was counted once or not at all. Absent as the
   * book is, so the counter never sees it (J1).
   */
  firstCountedQuantity?: string | null;
  difference?: string | null;
  @ApiProperty({ enum: COUNT_SHEET_RESULTS, required: false })
  result?: CountSheetResult;
  /**
   * Why its correction says it differs, chosen at review or else Miscount
   * for a shortage and Found for an overage, and the note written with it
   * (R16); null on a line with no difference. Absent as the book is.
   */
  @ApiProperty({ enum: COUNT_SHEET_WHYS, required: false, nullable: true })
  why?: CountSheetWhy | null;
  whyNote?: string | null;
  /**
   * What the stock says now, and whether that is no longer the book, or is
   * in the item's start lot now (I1, S3a): such a line is counted again
   * before Submit. At To review alone, for a reader who sees the book.
   */
  quantityNow?: string;
  moved?: boolean;
  /**
   * Its count is off its book by more than the organization's tolerance,
   * and is the only one it has had (R18), as `moved` is sent: refused at
   * Submit until it is counted again once.
   */
  pastTolerance?: boolean;
  /**
   * The shelf was retired since the sheet started, as `moved` is sent: a
   * difference there is refused at Submit until it is in use again (S7a).
   */
  shelfRetired?: boolean;
}

/**
 * How the lines came out, each counted once: one that moved since its book
 * was read is in `moved` alone, which is zero once submitted.
 */
export class CountSheetTotals {
  matches!: number;
  over!: number;
  short!: number;
  notCounted!: number;
  moved!: number;
}

/** What the list and the sheet both say of it. */
class CountSheetHead {
  id!: string;
  /** From the count sheet series: CNT-000001. */
  number!: string;
  @ApiProperty({ enum: COUNT_SHEET_STATUSES })
  status!: CountSheetStatus;
  /** The place counted. */
  locationId!: string;
  /** Null for a reader without `locations.view` (ADR-093, 96a). */
  locationName!: string | null;
  locationCode!: string | null;
  /** The places above it, the site first; empty for such a reader. */
  locationPath!: string[];
  /** How many lines it lists. */
  lineCount!: number;
  /** How many of them are counted, zero being a count (R4). */
  countedCount!: number;
  startedAt!: Date;
  startedByName!: string;
  submittedAt!: Date | null;
  submittedByName!: string | null;
}

export class CountSheetDetail extends CountSheetHead {
  /** When counting was finished last, and by whom; null while Counting. */
  finishedAt!: Date | null;
  finishedByName!: string | null;
  cancelledAt!: Date | null;
  cancelledByName!: string | null;
  /** Whoever submitted it counted every line counted, one at least (I2). */
  countedAndSubmittedByOne!: boolean;
  /**
   * To review, and this reader counted a line of it where the organization
   * has someone else submit it (R19): Submit refuses them.
   */
  needsAnotherSubmitter!: boolean;
  /** Absent while the count is blind, as a line's book is (R3). */
  totals?: CountSheetTotals;
  /** By shelf, in the order of its path, then the item's code and lot. */
  lines!: CountSheetLine[];
}

export class CountSheetEnvelope {
  countSheet!: CountSheetDetail;
}

/** One line as a count saved on it leaves it, blind as the sheet is. */
export class CountSheetLineEnvelope {
  line!: CountSheetLine;
}

export class CountSheetListEntry extends CountSheetHead {
  /**
   * How many counted lines differ from their book, once submitted; null
   * before, so the list never gives the book away.
   */
  differences!: number | null;
}

/** How many sheets each filter of the list keeps. */
export class CountSheetCounts {
  open!: number;
  submitted!: number;
  cancelled!: number;
  all!: number;
}

export class CountSheetPage {
  entries!: CountSheetListEntry[];
  /** Null on the last page. */
  nextCursor!: string | null;
  /** Beside the first page alone. */
  counts!: CountSheetCounts | null;
}
