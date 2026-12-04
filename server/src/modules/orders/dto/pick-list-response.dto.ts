import { ApiProperty } from '@nestjs/swagger';

import { LOT_EXPIRIES, type LotExpiry } from '../../../database/schema';

/**
 * A print of a sale's pick list (ADR-097, R6): which print of the order
 * it is, when, and the place picked from. For whoever may ship, which
 * brings sight of places (S13a).
 */
export class PickList {
  id!: string;
  /** Which print of its order: 1, 2, and so on. */
  number!: number;
  printedAt!: Date;
  /** The place picked from: a shelf, or a site or zone. */
  locationId!: string;
  locationName!: string;
  /** The places above it, its site first, by name (57a). */
  locationPath!: string[];
}

/** POST /orders/:id/pick-lists: the print just made. */
export class PickListEnvelope {
  pickList!: PickList;
}

/**
 * A lot of the latest print, as Ship follows it (ADR-097, R8): the shelf
 * and quantity printed, and what that shelf holds of it now.
 */
export class PrintedLot {
  lotId!: string;
  code!: string;
  expiresAt!: string | null;
  @ApiProperty({ enum: LOT_EXPIRIES })
  expiry!: LotExpiry;
  /** The shelf the print takes it from. */
  locationId!: string;
  /** Null for a reader without `locations.view` (ADR-093, 96a). */
  locationName!: string | null;
  locationCode!: string | null;
  locationPath!: string[];
  /** What the print says to take from that shelf. */
  quantity!: string;
  /** What that shelf holds of the lot now. */
  onHand!: string;
  /**
   * What the shelf now lacks of the printed quantity; null while it holds
   * it. Ship is refused, nothing moved, until the line's lots are chosen.
   */
  shortBy!: string | null;
  /** Expired since it was printed: refused as well (ADR-097, R1). */
  expired!: boolean;
  /**
   * Fewer days left than the customer needs, the plan's `minDaysLeft`
   * (2a): since it was printed, or since the customer's days were set.
   * Still shipped as printed, as a lot chosen by hand is (A8), and said.
   */
  shortDated!: boolean;
}
