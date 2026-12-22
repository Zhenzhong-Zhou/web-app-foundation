import { ApiProperty } from '@nestjs/swagger';

import {
  COUNT_SHEET_STATUSES,
  type CountSheetStatus,
} from '../../../database/schema';

/**
 * Count sheets as the API returns them (ADR-068, ADR-101), described for
 * the OpenAPI document by the CLI plugin: not the organization.
 */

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
   * where the line is not counted. Absent, all three, while the count is
   * blind (R3): the sheet Counting, To review for a reader who may not
   * correct counts, or cancelled.
   */
  bookQuantity?: string;
  bookReadAt?: Date;
  difference?: string | null;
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
  /** By shelf, in the order of its path, then the item's code and lot. */
  lines!: CountSheetLine[];
}

export class CountSheetEnvelope {
  countSheet!: CountSheetDetail;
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
