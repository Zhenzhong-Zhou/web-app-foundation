import { ApiProperty } from '@nestjs/swagger';

import {
  type LentRecordKind,
  LOT_EXPIRIES,
  type LotExpiry,
  type ReleaseLicenceStatus,
  type SupplierReturnStatus,
} from '../../../database/schema';

/**
 * A lot's trace as the API returns it (ADR-068, ADR-039, ADR-044): where
 * it came from, what it went into, and who received it. Described for the
 * OpenAPI document by the CLI plugin.
 */

/**
 * How stock came into a lot: received, made in a run, or put into it by
 * a lot change, from another lot, as lot tracking started, or back from
 * before it (ADR-094, R21). Listed, so the document's order is this one
 * (#328).
 */
export const LOT_SOURCE_KINDS = [
  'receipt',
  'production',
  'lot_change',
] as const;

export type LotSourceKind = (typeof LOT_SOURCE_KINDS)[number];

/**
 * A code the lot had before Edit lot details corrected it (ADR-094
 * amended, R8, R9), as its page lists them under Former codes.
 */
export class LotFormerCode {
  code!: string;
  /** Until when: the save that corrected it. */
  changedAt!: Date;
  /** Who corrected it, by name: Deleted User once anonymised (ADR-012). */
  changedByName!: string;
  /** Why, as typed. */
  reason!: string;
}

/** The lot itself, named from the catalogue beside its snapshot SKU. */
export class TracedLot {
  id!: string;
  code!: string;
  expiresAt!: string | null;
  /** Which expiry it has: a day, not known yet, or none (ADR-094, R8). */
  @ApiProperty({ enum: LOT_EXPIRIES })
  expiry!: LotExpiry;
  /** True when the code was made here, not printed (ADR-094). */
  isAssigned!: boolean;
  /** The supplier's own lot, as printed, for a code made here; else null. */
  supplierLot!: string | null;
  /** Its item, for All movements of this lot's stock card (95a). */
  variantId!: string;
  /** Its item's product, the page its name links to. */
  productId!: string;
  sku!: string;
  unitOfMeasure!: string;
  description!: string;
  /**
   * Every code it had, newest first: the first beside its title, "was
   * {code}", all under Former codes. Empty for a lot never corrected.
   */
  formerCodes!: LotFormerCode[];
}

/**
 * Where it is now, including bins marked unavailable (ADR-042). A place's
 * name, code and path go only to a reader with `locations.view`, as on
 * Stock (ADR-093, 96a); its id stays.
 */
export class LotBalance {
  locationId!: string;
  /** Null for a reader without `locations.view`. */
  locationName!: string | null;
  /** Null for a reader without `locations.view`. */
  locationCode!: string | null;
  /**
   * The places above it, its warehouse or site first, by name, as Stock
   * sends them (57a; #639). Empty for a place at the top, and for a
   * reader without `locations.view`.
   */
  locationPath!: string[];
  isAvailable!: boolean;
  quantity!: string;
  /**
   * At a holder's place, the lent records its goods of this lot are on,
   * each with how many are still with the holder (ADR-099, R10), so a
   * recall sees who holds them and whom to call; empty at every other
   * place.
   */
  lentOn!: LotLentOn[];
}

/**
 * Goods on a pile at a holder's place, still with the holder on one lent
 * record (ADR-099, R10): Stock's piles and Start tracking lots, which show
 * no contact, so carry none (ADR-063; review 59).
 */
export class PileLentOn {
  lentRecordId!: string;
  number!: string;
  /**
   * A loan, or a consignment record, whose goods a pile reads as on
   * consignment where a loan's read as lent (ADR-099, amended, R11).
   */
  kind!: LentRecordKind;
  /** The partner holding them; null for our own people. */
  partnerId!: string | null;
  /** The partner's name, or our own people's words. */
  holderName!: string;
  /** YYYY-MM-DD (ADR-052). */
  expectedBack!: string;
  /** How many of this lot are still with them on this record. */
  quantity!: string;
}

/**
 * Goods of a lot, or of an item without lots, still with a holder, on one
 * lent record (ADR-099, R10), as a lot's trace names them.
 */
export class LotLentOn extends PileLentOn {
  /** Whom to call about the goods, as the record has it. */
  contact!: string | null;
}

/**
 * A lot this one's stock moved on to by moves alone, any number of hops
 * (ADR-094, S9), with all it holds now, as Where it is now reads the
 * traced lot: stock it held before the move too, since a recall reaches
 * more, never fewer. A lot emptied since is listed with nothing.
 */
export class MovedOnLot {
  lotId!: string;
  code!: string;
  /** Each place holding some; a place named only with `locations.view`. */
  balances!: LotBalance[];
  /** On hand where it can be used, as the trace's own `usable`. */
  usable!: string;
  /** The rest of what it holds, as the trace's own `notUsable`. */
  notUsable!: string;
}

/**
 * How it came to exist: received, against an order or with none, made by
 * a run, with the licence the run was released under (ADR-050), or put
 * into it by a lot change (ADR-094, R21).
 */
export class LotSource {
  @ApiProperty({ enum: LOT_SOURCE_KINDS })
  kind!: LotSourceKind;
  /**
   * The movement's detail, as Movements sends it: why a receipt with no
   * order came (`opening`, `returned`, `sample`, `other`), or which lot
   * change (`lots_started`, `between_lots`, `from_before`); null for the
   * rest.
   */
  reasonDetail!: string | null;
  at!: Date;
  quantity!: string;
  orderId!: string | null;
  /** The order's own number (ADR-071); null with no order. */
  orderNumber!: string | null;
  orderReference!: string | null;
  /**
   * Who a receipt came from: the order's partner, or the partner a receipt
   * with no order names, a customer for stock brought back (ADR-094, E2);
   * null with neither.
   */
  partnerId!: string | null;
  /** That partner's name, as partnerId says; null with none. */
  supplierName!: string | null;
  /**
   * The lot a move between lots came from (ADR-094, R21); null for the
   * start of lot tracking, stock from before it, and every other kind.
   */
  fromLotId!: string | null;
  fromLotCode!: string | null;
  runId!: string | null;
  runReference!: string | null;
  licenceId!: string | null;
  licenceNumber!: string | null;
  licenceAuthority!: string | null;
  licenceStatusAtRelease!: ReleaseLicenceStatus | null;
  licenceOverrideReason!: string | null;
  licenceOverriddenByName!: string | null;
}

/**
 * A lot one run step away, or more, up or down the chain. A move between
 * lots is followed as the same stock (ADR-094, R21): a lot whose stock
 * moved from, or into, one in the chain is listed with its run and steps.
 */
export class RelatedLot {
  lotId!: string;
  code!: string;
  sku!: string;
  /** Steps away, counted in runs: 1 is a direct ingredient or batch. */
  depth!: number;
  runId!: string;
  runReference!: string | null;
}

/**
 * Someone who received it, anything made from it, or any lot its stock
 * moved into (ADR-094, R21), each row with the lot they received: the
 * lot it came through.
 */
export class LotRecipient {
  /** Null when it left with no recipient on record. */
  partnerId!: string | null;
  partnerName!: string | null;
  orderId!: string | null;
  /** The order's own number (ADR-071); null with no order. */
  orderNumber!: string | null;
  orderReference!: string | null;
  isSampleOrder!: boolean;
  lotId!: string;
  lotCode!: string;
  /** The supplier's own lot of that lot, as printed; else null (ADR-094). */
  lotSupplierLot!: string | null;
  /** True when that lot's code was made here, not printed (ADR-094). */
  lotIsAssigned!: boolean;
  /**
   * The code that lot had when this row's stock left, where it differs
   * from its code today: the boxes carry it, "shipped as {code}" (ADR-094
   * amended, E3a). Each row names one code, so an order shipped before a
   * correction and after it is two rows. Null otherwise.
   */
  lotCodeThen!: string | null;
  sku!: string;
  shipped!: string;
  sampled!: string;
  returned!: string;
  /**
   * The day it first left for them, shipped or sampled, in the
   * organization's days (ADR-052); null when only a return is recorded.
   */
  leftOn!: string | null;
}

/**
 * What of it went back to its supplier on a supplier return (ADR-098, R8):
 * a row for each return and lot, the lot itself or one its stock moved on
 * to, what its ship back took less what its undo brought back. Never a
 * recipient: a recall reaches customers, not the supplier it came from.
 */
export class LotSentBack {
  supplierReturnId!: string;
  /** The return's own number, SR-000001. */
  number!: string;
  /** The supplier's own number for it, their RMA; null until given. */
  supplierReturnNumber!: string | null;
  status!: SupplierReturnStatus;
  partnerId!: string;
  partnerName!: string;
  lotId!: string;
  lotCode!: string;
  sku!: string;
  quantity!: string;
  /** The organization's day it last left (ADR-052). */
  leftOn!: string | null;
}

/** GET /stock/lots/:id/trace. */
export class LotTrace {
  lot!: TracedLot;
  balances!: LotBalance[];
  /**
   * On hand where it can be used: at places marked available, the lot not
   * expired by the organization's today (ADR-093, 10a). With `notUsable`,
   * what a reader without `locations.view` reads in place of its places
   * (96a).
   */
  usable!: string;
  /** On hand at a place not available, or all of it once the lot expired. */
  notUsable!: string;
  /**
   * The lots its stock moved on to, each by its code, with what each
   * holds now (ADR-094, S9); empty where none of it moved.
   */
  movedOnTo!: MovedOnLot[];
  sources!: LotSource[];
  madeFrom!: RelatedLot[];
  wentInto!: RelatedLot[];
  recipients!: LotRecipient[];
  /** What went back to its supplier, apart from the recipients (ADR-098). */
  sentBack!: LotSentBack[];
}
