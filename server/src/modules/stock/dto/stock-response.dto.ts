import { ApiProperty } from '@nestjs/swagger';

import {
  type LentRecordKind,
  LOT_EXPIRIES,
  type LotExpiry,
  type ProductType,
} from '../../../database/schema';
import { OrderReportedFrom } from '../../orders/dto/order-response.dto';

/**
 * Stock as the API returns it (ADR-068): levels, movements, lots and the
 * counts behind the inventory page's filters, described for the OpenAPI
 * document by the CLI plugin.
 */

/** One item's stock at one location, in one lot when it tracks lots. */
export class StockRow {
  /** The stock row itself; also the list's cursor (ADR-051). */
  id!: string;
  variantId!: string;
  sku!: string;
  productName!: string;
  variantName!: string | null;
  /** The product's cover (ADR-062), or null. */
  coverFileId!: string | null;
  unitOfMeasure!: string;
  locationId!: string;
  locationName!: string;
  locationCode!: string | null;
  lotId!: string | null;
  lotCode!: string | null;
  lotExpiresAt!: string | null;
  /** Whether the code was made here, not printed (ADR-094). */
  lotIsAssigned!: boolean | null;
  /** numeric(18,4) as a string, never parsed into a number (ADR-025). */
  quantity!: string;
}

/** GET /stock: one page. */
export class StockPage {
  entries!: StockRow[];
  /** Pass as `before` for the next page; null when there is no more. */
  nextCursor!: string | null;
}

/** GET /stock/counts: what the inventory page's two filters would find. */
export class StockCounts {
  expiring!: number;
  needsCost!: number;
}

/**
 * The document a movement was for (55a): the order it was received,
 * shipped or returned on, the run it was issued to or made by, the
 * supplier return it was shipped back or undone on (ADR-098, R8), the
 * lent record it was handed over, taken back or closed on (ADR-099, R10),
 * or the count sheet whose correction it is (ADR-101, R9).
 */
export class MovementDocument {
  /**
   * Which page opens it: an order's, a run's, a supplier return's, a lent
   * record's or a count sheet's.
   */
  kind!: 'order' | 'run' | 'supplierReturn' | 'lentRecord' | 'countSheet';
  /** The document's own id. */
  id!: string;
  /**
   * The document's own number; a run's reference, null when it has none.
   */
  number!: string | null;
  /**
   * A lent record's kind, a loan or a consignment record, which words its
   * hand-over (ADR-099, amended, CS4a); null for any other document.
   */
  lentKind!: LentRecordKind | null;
  /**
   * The consignment record a sale's shipment was reported from, named
   * beside the sale (ADR-099, amended, R11); null for any other.
   */
  reportedFrom!: OrderReportedFrom | null;
}

/**
 * Which end of a movement's From → to its partner is (#669's 56): `from`,
 * whom a receipt came from (ADR-094, D3, amending ADR-093's 82a); `to`,
 * the supplier a ship back went to (ADR-098, R8). Listed, so the
 * document's order is this one (#328).
 */
export const PARTNER_ENDS = ['from', 'to'] as const;

export type PartnerEnd = (typeof PARTNER_ENDS)[number];

/**
 * The partner a movement names (ADR-042; 125): whom a sample went to,
 * whom a receipt with no order came from (ADR-094, R11), or the supplier
 * a supplier return's ship back went to, or its undo names (ADR-098, R8),
 * whose page opens.
 */
export class MovementRecipient {
  id!: string;
  name!: string;
  /**
   * The end of From → to it is, worked out by the server once, which the
   * list, its export and the screen read as sent, never from the reason
   * (#669's 56). Null for a partner at neither end, whom the movement was
   * for, which For names where no document is: a sample's recipient
   * (125), and the supplier of a ship back undone, a correction counted
   * in (ADR-098, R4).
   */
  @ApiProperty({ enum: PARTNER_ENDS, nullable: true })
  end!: PartnerEnd | null;
}

/**
 * A movement as the ledger lists it, the one row Movements, the item's
 * page and the export read (ADR-093, R9 and R20): the item by today's
 * name and code, the lot, each end, who, when, and the document it was
 * for, each part only for a reader who may see it.
 */
export class Movement {
  id!: string;
  /** The code that moved. */
  variantId!: string;
  /** Its item, whose page the row's name opens. */
  productId!: string;
  /** The code it was recorded under, snapshotted at the time (ADR-023). */
  sku!: string;
  /**
   * The code today, joined from the variant (7a), which the row shows:
   * "was VITC-90" under it when `sku` differs.
   */
  currentSku!: string;
  /** From the catalogue, in the reader's language (ADR-056). */
  productName!: string;
  variantName!: string | null;
  type!: ProductType;
  unitOfMeasure!: string;
  quantity!: string;
  reason!: string;
  reasonDetail!: string | null;
  note!: string | null;
  /**
   * Where it came from; null for stock arriving, from a supplier, a run
   * or a count. The direction is which end is set (ADR-023).
   */
  fromLocationId!: string | null;
  /**
   * Null with no place, and for a reader without `locations.view`, as the
   * code is and the path empty, the id kept (ADR-080; ADR-093, 96a), as
   * Stock's rows send them.
   */
  fromLocationName!: string | null;
  fromLocationCode!: string | null;
  /**
   * The places above it, its warehouse or site first, by name (57a), for
   * the page's rows alone. Empty for a place at the top, for no place,
   * and for a reader without `locations.view`.
   */
  fromLocationPath!: string[];
  /** Where it went; null for stock leaving, to a customer, a run or a count. */
  toLocationId!: string | null;
  /** As `fromLocationName`. */
  toLocationName!: string | null;
  toLocationCode!: string | null;
  /** As `fromLocationPath`. */
  toLocationPath!: string[];
  lotId!: string | null;
  lotCode!: string | null;
  /** The lot's expiry day, `YYYY-MM-DD` (ADR-052); null with none. */
  lotExpiresAt!: string | null;
  /** Which expiry the lot has, as Stock's piles send it (ADR-094, R8). */
  @ApiProperty({ enum: LOT_EXPIRIES, nullable: true })
  lotExpiry!: LotExpiry | null;
  /** Whether the lot's code was made here, not printed (ADR-094). */
  lotIsAssigned!: boolean | null;
  /** The supplier's own lot, for a code made here (ADR-094, R5). */
  lotSupplierLot!: string | null;
  /**
   * The lot a lot change puts the stock into, `lotId` being the one it
   * leaves, none as lot tracking starts (ADR-094): "LOT-A → LOT-B". Null
   * for any other movement.
   */
  toLotId!: string | null;
  toLotCode!: string | null;
  /**
   * The code the lot had when the row was made, where a correction
   * changed it since: the row reads "was {code}" under it, as a changed
   * item code does (ADR-094 amended, M1a). Null otherwise, and with no
   * lot. The export writes today's code alone.
   */
  lotCodeThen!: string | null;
  /** As `lotCodeThen`, for the lot a lot change puts the stock into. */
  toLotCodeThen!: string | null;
  /** Who, by name (ADR-063): Deleted User once anonymised (ADR-012). */
  actorName!: string | null;
  /** Null when the actor was anonymised (ADR-012). */
  actorEmail!: string | null;
  createdAt!: Date;
  /**
   * What it was for, from its reference (55a); null with none, and for a
   * reader who may not see orders, or runs, in the list and its export.
   */
  document!: MovementDocument | null;
  /**
   * Whom a sample went to, as Send sample recorded it (125), which For
   * names where a sale's names its order; whom a receipt with no order
   * came from, kept as a sample's recipient is (ADR-094, R11), its From;
   * or the supplier of a supplier return's ship back, its To, and of its
   * undo (ADR-098, R8). Its `end` says which. Null for any other
   * movement, one with no partner recorded, and a reader without
   * `partners.view`, in the list and its export.
   */
  recipient!: MovementRecipient | null;
  /**
   * What came into the stock the list counts, as a stock card's In
   * (ADR-093, 11a): at the place chosen, what came to it; across every
   * place, what arrived, a move between two places neither In nor Out.
   * Null when it went out, or moved within.
   */
  quantityIn!: string | null;
  /** What went out of it, as `quantityIn`: a stock card's Out. */
  quantityOut!: string | null;
  /**
   * The same change signed, a list's Change, which its export writes too,
   * so the two never differ: `quantityIn`, or `quantityOut` negative.
   * Null for a move counted as neither, between two places across every
   * place.
   */
  change!: string | null;
  /**
   * What the list counts after this movement: today's on hand, less what
   * moved after it (41a). Only for one code, its lot or place when chosen
   * too (85a), with every reason and no order (91a); null otherwise.
   */
  balance!: string | null;
}

/**
 * A date range's stock card for one code (ADR-093, R34; 88a): what came
 * in and went out over the range, and the balance at its start and at its
 * end, Closing = Opening + In − Out.
 */
export class MovementPeriod {
  /** The balance before the range's first movement; null where no balance is (91a). */
  opening!: string | null;
  /** Every In over the range, the list's filters on. */
  quantityIn!: string;
  /** Every Out over the range, the list's filters on. */
  quantityOut!: string;
  /** The balance after the range's last movement; null as `opening`. */
  closing!: string | null;
}

/** GET /stock/movements: one page. */
export class MovementPage {
  entries!: Movement[];
  /** Pass as `before` for the next page; null when there is no more. */
  nextCursor!: string | null;
  /**
   * The range's stock card, the same on every page: for one code and a
   * date range (88a), never for several items, whose units differ; null
   * otherwise.
   */
  period!: MovementPeriod | null;
}

/** A movement just recorded, as the ledger stores it. */
export class RecordedMovement {
  id!: string;
  variantId!: string;
  sku!: string;
  lotId!: string | null;
  fromLocationId!: string | null;
  toLocationId!: string | null;
  quantity!: string;
  reason!: string;
  reasonDetail!: string | null;
  /** What raised it, when something did: an order, a shipment, a run. */
  referenceType!: string | null;
  referenceId!: string | null;
  note!: string | null;
  createdAt!: Date;
}

/** POST /stock/movements. */
export class RecordedMovementEnvelope {
  movement!: RecordedMovement;
  /**
   * The movement waits for a cost (ADR-048): found stock in a new lot, or
   * in an item with no cost yet, which its message says (ADR-093, 90a).
   */
  needsCost!: boolean;
  /**
   * The lot's code, for the message to name: one made for us when the
   * write was saved, which the receiver writes on the delivery (ADR-094,
   * R3); null with no lot.
   */
  lotCode!: string | null;
}

/** One end of a move to another lot: a lot, by its code. */
export class MovedLot {
  id!: string;
  code!: string;
}

/**
 * POST /stock/lots/:id/lot-changes: part of a lot moved into another of
 * the item's lots (ADR-094, R20), for the message to name both and the
 * page to open both.
 */
export class LotChanged {
  /** The lot change, as the ledger stores it; its lot is the one left. */
  movement!: RecordedMovement;
  fromLot!: MovedLot;
  /** The lot it went into: one of the item's, or the one the write made. */
  toLot!: MovedLot;
  /**
   * The stock moved waits for a cost in its new lot, since some of the
   * first lot's still does (ADR-094, 3a), which the message says.
   */
  needsCost!: boolean;
}

/**
 * One code by its id (ADR-093, 133b): its code, its item's name in the
 * reader's language, its unit, and whether it is in use, for Movements
 * to name a code that no row and no picker's option names.
 */
export class StockVariant {
  id!: string;
  sku!: string;
  productName!: string;
  /** In the reader's language (ADR-056); null for a variant with none. */
  variantName!: string | null;
  unitOfMeasure!: string;
  /** False once it, or its item, is discontinued. */
  isActive!: boolean;
}

/** A lot of one item, as the receive dialogs and Edit lot details offer it. */
export class Lot {
  id!: string;
  code!: string;
  expiresAt!: string | null;
  /**
   * Which expiry it has (ADR-094, R8): a day, not known yet, or none,
   * the choice a new lot's Expires starts on.
   */
  @ApiProperty({ enum: LOT_EXPIRIES })
  expiry!: LotExpiry;
  /** True when the code was made here, not printed (ADR-094). */
  isAssigned!: boolean;
  /** The supplier's own lot, as printed, for a code made here; else null. */
  supplierLot!: string | null;
  /**
   * Every code it had before Edit lot details corrected it, newest first,
   * the codes alone (ADR-094 amended, R9, F2): the first is its "was"
   * line, and the lot field refuses each for another lot as it is typed
   * (R11). Empty for a lot never corrected.
   */
  formerCodes!: string[];
}

/**
 * A lot matched by any part of its code, its supplier's lot or a former
 * code, the start first (ADR-044, amended by ADR-094).
 */
export class LotMatch {
  id!: string;
  code!: string;
  expiresAt!: string | null;
  /** Which expiry it has; not known yet reads "Expiry to add" (ADR-094, R9). */
  @ApiProperty({ enum: LOT_EXPIRIES })
  expiry!: LotExpiry;
  /**
   * The supplier's own lot, as printed, for a code made here; else null.
   * A match found by it says so (ADR-094, S10).
   */
  supplierLot!: string | null;
  /** True when the code was made here, not printed (ADR-094). */
  isAssigned!: boolean;
  sku!: string;
  /**
   * The former code it was found by, for "was {code}" (ADR-094 amended,
   * R9): typed whole first, then the latest; null where its code today
   * matches too, or none does.
   */
  formerCode!: string | null;
}
