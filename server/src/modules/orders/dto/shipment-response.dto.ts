import { ApiProperty } from '@nestjs/swagger';

import type { Locale } from '../../../common/locales';
import { LOT_EXPIRIES, type LotExpiry } from '../../../database/schema';
import type { PickList, PrintedLot } from './pick-list-response.dto';

/**
 * An order's shipments, returns and their plans as the API returns them
 * (ADR-068): the fields the client reads, described for the OpenAPI
 * document by the CLI plugin.
 */

/** What a shipment carried, or a return brought back, by lot. */
export class ShipmentItem {
  sku!: string;
  /** From the catalogue: for the person unpacking, beside the SKU. */
  description!: string;
  unitOfMeasure!: string;
  /** Null for untracked stock, which moves without a lot. */
  lotCode!: string | null;
  expiresAt!: string | null;
  /**
   * The lot's kind of expiry, so one not known yet reads "Expiry to add"
   * (ADR-094, R9); null with no lot.
   */
  @ApiProperty({ enum: LOT_EXPIRIES, nullable: true })
  expiry!: LotExpiry | null;
  quantity!: string;
}

/**
 * A shelf a shipment's lot left, and how much of it (ADR-097, R4). Its
 * name, code and path only for a reader with `locations.view`, as on
 * Stock (ADR-093, 96a); its id always.
 */
export class ShipmentShelf {
  locationId!: string;
  /** Null for a reader without `locations.view`. */
  locationName!: string | null;
  /** Null for a reader without `locations.view`. */
  locationCode!: string | null;
  /**
   * The places above it, its warehouse or site first, by name (57a).
   * Empty for a place at the top, and for a reader without
   * `locations.view`.
   */
  locationPath!: string[];
  quantity!: string;
}

/**
 * What a shipment carried, as its order's Shipments tab lists it: by lot,
 * with each shelf it left (ADR-097, S6).
 */
export class ShippedItem extends ShipmentItem {
  /** In the order they were picked, which is path order (A5). */
  shelves!: ShipmentShelf[];
  /**
   * The code the lot had when this shipment left, where a correction has
   * changed it since: the boxes carry it, "shipped as {code}", as a lot's
   * recall list says it (ADR-094 amended, E3a; #696). Null otherwise, and
   * with no lot.
   */
  lotCodeThen!: string | null;
}

/**
 * One way a shipment differs from the pick list it followed (ADR-097,
 * R15), worked out by the server from the two records by the lot's and
 * the place's ids. Its line's code, its lot's code and its place's name
 * are as they are now.
 */
export class ShipmentDifference {
  lineId!: string;
  sku!: string;
  /** Null for stock with no lot, compared by its place alone. */
  lotId!: string | null;
  lotCode!: string | null;
  /** The shelf it left, or the list printed it from. */
  locationId!: string;
  /** Null for a reader without `locations.view` (ADR-093, 96a). */
  locationName!: string | null;
  /** Null for a reader without `locations.view`. */
  locationCode!: string | null;
  /** The places above it, by name (57a); empty without `locations.view`. */
  locationPath!: string[];
  /** What left from there; null where none of a printed lot did. */
  shipped!: string | null;
  /** What the list printed there; null where it has none of it there. */
  printed!: string | null;
}

/**
 * The pick list a shipment followed, set at Ship (ADR-097, R15): which
 * print, and how the shipment left beside it.
 */
export class ShipmentPickList {
  id!: string;
  /** Which print of its order: "As Print 1". */
  number!: number;
  printedAt!: Date;
  /** Left as the list printed it, for the lines it shipped. */
  asPrinted!: boolean;
  /** Each difference, in the list's order, then what it did not print. */
  differences!: ShipmentDifference[];
  /**
   * Why it differs, as typed at Ship; null where it left as printed, or
   * none was given.
   */
  differsReason!: string | null;
  /**
   * Which names a correction in Edit shipment details must keep, by the
   * organization's switches now (ADR-097, R16, S33a): Picked by while
   * Ship needs a pick list, Checked by too while a second person checks
   * each shipment.
   */
  pickedByRequired!: boolean;
  checkedByRequired!: boolean;
}

/** A shipment as its order page lists it: the header and what it carried. */
export class Shipment {
  id!: string;
  /**
   * The place chosen in Ship from: a shelf, or a site or zone whose
   * places the lots were picked from, each lot's own in `shelves`
   * (ADR-097, R4).
   */
  fromLocationId!: string;
  carrier!: string | null;
  trackingNumber!: string | null;
  note!: string | null;
  /** Set when a shipment recorded too early was voided (ADR-041). */
  voidedAt!: Date | null;
  voidReason!: string | null;
  createdAt!: Date;
  /**
   * Who pressed Ship, by name: Deleted User once anonymised (ADR-012).
   * Sent only with the list it followed or a name signed, where the
   * Shipments tab says it; otherwise null (ADR-063).
   */
  shippedByName!: string | null;
  /**
   * The names signed on the pick list it followed, as typed at Ship or
   * corrected since (ADR-097, R16); null for none, and on a shipment that
   * followed no list.
   */
  pickedBy!: string | null;
  checkedBy!: string | null;
  /**
   * The pick list it followed and what differed (ADR-097, R15), for a
   * reader the order's pick lists reach, who may ship and see places
   * (S13a); null otherwise, and for a shipment that followed none.
   */
  pickList!: ShipmentPickList | null;
  /**
   * The shipment of a sale reported from a consignment record or a loan
   * (ADR-099, amended, CS30a): nothing was sent, the goods being at the
   * store, so it has no carrier, tracking number or packing slip, and Edit
   * shipment details and the slip are refused.
   */
  reportedSale!: boolean;
  items!: ShippedItem[];
}

export class SlipOrder {
  id!: string;
  /** Ours, SO- (ADR-071); `reference` is the customer's. */
  number!: string;
  reference!: string | null;
  partnerName!: string;
}

/** Where the goods went, as the order recorded it. */
export class SlipShipTo {
  label!: string | null;
  line1!: string;
  line2!: string | null;
  city!: string | null;
  region!: string | null;
  postalCode!: string | null;
  country!: string | null;
}

/** An address as a document prints it, one part per line. */
export class SlipAddress {
  line1!: string | null;
  line2!: string | null;
  city!: string | null;
  region!: string | null;
  postalCode!: string | null;
  country!: string | null;
}

/**
 * Where the goods left, as the slip prints it (ADR-071, amended, #672): the
 * site that holds the place they left, never the shelf itself.
 */
export class SlipShippedFrom {
  /** Null when nothing above the place is a site. */
  siteName!: string | null;
  /**
   * The site's address, or the registered address while it has none; null
   * when neither is set.
   */
  address!: SlipAddress | null;
}

/** Everything a packing slip prints, from one read (ADR-041). */
export class PackingSlip {
  id!: string;
  createdAt!: Date;
  carrier!: string | null;
  trackingNumber!: string | null;
  note!: string | null;
  voidedAt!: Date | null;
  voidReason!: string | null;
  /**
   * The place chosen in Ship from, as the shipment records it: a shelf,
   * or the site or zone its lots were picked across (ADR-097, S5). Each
   * lot's own shelf is on Movements.
   */
  fromLocationName!: string;
  shippedFrom!: SlipShippedFrom;
  organizationName!: string;
  /** What it prints in, fixed when it shipped (ADR-054). */
  language!: Locale;
  secondLanguage!: Locale | null;
  order!: SlipOrder;
  /** The order's snapshot; null when it was raised without a destination. */
  shipTo!: SlipShipTo | null;
  items!: ShipmentItem[];
}

/** POST /orders/:id/shipments: the shipment, as its packing slip reads. */
export class ShipmentEnvelope {
  shipment!: PackingSlip;
}

/**
 * What Ship moved, counted by the server for the message that says so
 * (ADR-055): "Shipped. 2 lines from 3 shelves."
 */
export class ShippedCounts {
  /** The order lines something left for. */
  orderLines!: number;
  /** The places it left from, each lot's own shelf. */
  shelves!: number;
}

/** POST /orders/:id/shipments: the shipment, and what it moved. */
export class ShippedEnvelope extends ShipmentEnvelope {
  counts!: ShippedCounts;
}

/**
 * A lot on a shelf the plan would ship from, earliest expiry first, the
 * expired last (ADR-097).
 */
export class ShipmentPlanLot {
  lotId!: string;
  code!: string;
  expiresAt!: string | null;
  /**
   * Which expiry it has; one not known yet reads "Expiry to add", and Ship
   * warns of it, still shipping (ADR-094, R9).
   */
  @ApiProperty({ enum: LOT_EXPIRIES })
  expiry!: LotExpiry;
  /** On hand on its shelf. */
  onHand!: string;
  /** What earliest-expiry-first takes from this lot; "0" when none. */
  take!: string;
  taken!: boolean;
  /**
   * Expired by the organization's today: listed so it is seen, never
   * taken, and refused when chosen by hand (ADR-097, R1).
   */
  expired!: boolean;
  /**
   * Fewer days left today than the customer needs, the plan's
   * `minDaysLeft` (ADR-097, 2a): listed after the lots taken, never taken
   * by the rule, and allowed when chosen by hand (A8). False without a
   * minimum, and for a lot that has expired.
   */
  shortDated!: boolean;
  /**
   * The shelf it sits on: Ship from itself, or a place inside it marked
   * available. One lot on two shelves is two entries, in path order
   * (ADR-097, R4, A5).
   */
  locationId!: string;
  /** Null for a reader without `locations.view` (ADR-093, 96a). */
  locationName!: string | null;
  /** Null for a reader without `locations.view`. */
  locationCode!: string | null;
  /**
   * The places above it, its warehouse or site first, by name (57a).
   * Empty for a place at the top, and for a reader without
   * `locations.view`.
   */
  locationPath!: string[];
}

export class ShipmentPlanLine {
  lineId!: string;
  sku!: string;
  quantity!: string;
  tracksLots!: boolean;
  /** Candidates on the shelves Ship from draws on; empty when untracked. */
  lots!: ShipmentPlanLot[];
  /** What the source is missing, or null when it can cover the line. */
  shortBy!: string | null;
  /** More than the line still has outstanding: the ship would be refused. */
  exceedsOutstanding!: boolean;
  /**
   * The lots the latest pick list printed for this line, each on its
   * shelf, which Ship takes when no lots are chosen (ADR-097, R8); empty
   * where the plan's `pickList` is null, the line is not on it, or it has
   * shipped since.
   */
  printed!: PrintedLot[];
  /**
   * Whether the quantity asked is what the print lists for the line, the
   * printed lots summed: Ship sent with no lots refuses any other (S17a,
   * S20a). Absent where `printed` is empty.
   */
  asPrinted?: boolean;
}

/** POST /orders/:id/shipments/preview. */
export class ShipmentPlan {
  lines!: ShipmentPlanLine[];
  /**
   * The order's latest pick list, where it was printed from the place
   * asked about: Ship follows its lots (ADR-097, R8). Null with none, or
   * where the latest was printed from another place.
   */
  pickList!: PickList | null;
  /**
   * The days a lot must have left to ship to this order's customer, its
   * minimum shelf life (ADR-097, 2a); null for none.
   */
  minDaysLeft!: number | null;
}

/**
 * What one line of the order can ship from one place, and why the rest
 * cannot (ADR-097, R5). `canShip`, `heldForOthers`, `notHere` and
 * `shortDated` add up to `outstanding`.
 */
export class ShipFromLine {
  lineId!: string;
  /** Still to ship: ordered, less shipped. */
  outstanding!: string;
  /** What this order may take there now, which Ship takes as it is. */
  canShip!: string;
  /**
   * Usable there, but held for orders confirmed before this one
   * (ADR-045): what Ship would refuse.
   */
  heldForOthers!: string;
  /** Not there to use, at any place it walks. */
  notHere!: string;
  /**
   * Expired there, never taken (ADR-097, R1): said beside the rest, and
   * not part of it.
   */
  expired!: string;
  /**
   * The codes of the lots `expired` counts, in code order, so the line
   * names them (review 5); empty where none has expired.
   */
  expiredLots!: string[];
  /**
   * Usable there, but with fewer days left than the customer needs
   * (ADR-097, 2a): what of the line it would cover, not taken. "0.0000"
   * where the customer has no minimum.
   */
  shortDated!: string;
  /**
   * What the order's latest pick list lists for the line, its lots
   * summed, which Ship fills and takes as printed (ADR-097, R8; S17a,
   * S20a). Only at the place it was printed from, and only for a line it
   * covers: absent at every other place, for a line with no lot printed,
   * and for one a shipment has carried since the print.
   */
  printed?: string;
  /**
   * How much more than `printed` can ship from here now, "0.0000" for
   * none: received since the print, and not on the paper. Present
   * exactly where `printed` is.
   */
  moreThanPrinted?: string;
  /**
   * Whether the order's latest pick list covers the line, which Ship
   * needs while the organization's `shipNeedsPickList` is on (ADR-097,
   * R14): a picked row for it, a lot or stock with no lot on its shelf,
   * and no shipment standing since the print that carried it. Only at the
   * place it was printed from, for every line there; absent at every
   * other place and with no print. Beside `printed`, which stock with no
   * lot never has.
   */
  covered?: boolean;
}

/** A place Ship from offers: one that holds some of the order (R5). */
export class ShipFromPlace {
  locationId!: string;
  locationName!: string;
  locationCode!: string | null;
  /**
   * The places above it, its warehouse or site first, by name (57a);
   * empty for a place at the top.
   */
  locationPath!: string[];
  /** Its kind as a label: site, zone, aisle, shelf or bin. */
  type!: string;
  /**
   * Has places inside it, which Ship walks (R4): a whole site or zone,
   * its figures those of its places marked available.
   */
  hasPlacesInside!: boolean;
  /** Each line still to ship, in the order's line order. */
  lines!: ShipFromLine[];
}

/**
 * GET /orders/:id/shipments/places: the places that hold the order, the
 * one that ships the most first (ADR-097, R5).
 */
export class ShipFromPlaces {
  places!: ShipFromPlace[];
  /**
   * The days a lot must have left to ship to this order's customer, its
   * minimum shelf life (ADR-097, 2a); null for none.
   */
  minDaysLeft!: number | null;
  /**
   * The organization's choice that Ship needs a pick list (ADR-097,
   * R14): while true, Ship refuses a line the latest list printed from
   * the place chosen does not cover, each line's `covered` there.
   */
  shipNeedsPickList!: boolean;
  /**
   * Whether a shipment that follows a list must name who picked it
   * (ADR-097, R16): while Ship needs a pick list.
   */
  pickedByRequired!: boolean;
  /**
   * Whether it must name who checked it too, another name than Picked by
   * (R16, S33a): while a second person checks each shipment.
   */
  checkedByRequired!: boolean;
}

/** A return as its order page lists it: the header and what came back. */
export class OrderReturn {
  id!: string;
  toLocationId!: string;
  /** The RMA it counts against, if any (ADR-047). */
  returnAuthorizationId!: string | null;
  reason!: string | null;
  note!: string | null;
  createdAt!: Date;
  items!: ShipmentItem[];
}

/** POST /orders/:id/returns: the return, as the order's list shows it. */
export class OrderReturnEnvelope {
  orderReturn!: OrderReturn;
}

/** A lot that shipped on an order, with how much has come back (ADR-043). */
export class ReturnableLot {
  lotId!: string;
  code!: string;
  expiresAt!: string | null;
  /** Which expiry it has; not known yet reads "Expiry to add" (ADR-094, R9). */
  @ApiProperty({ enum: LOT_EXPIRIES })
  expiry!: LotExpiry;
  shipped!: string;
  returned!: string;
}

/**
 * What of a tracked line shipped with no lot, before its code's lot
 * tracking started, and how much of it has come back (ADR-094, Q3a): it
 * comes back by quantity, into the lot named here.
 */
export class ReturnableFromBefore {
  shipped!: string;
  returned!: string;
  /**
   * The lot it goes into: the one that took the code's stock as its lot
   * tracking started. Null where the code started with nothing on hand:
   * that lot is made for us when the first of it comes back.
   */
  lotId!: string | null;
  lotCode!: string | null;
}

/** One shipped line, as the return dialog offers it. */
export class ReturnableLine {
  lineId!: string;
  sku!: string;
  unitOfMeasure!: string;
  tracksLots!: boolean;
  quantityFulfilled!: string;
  quantityReturned!: string;
  /** Only lots that shipped on this order; empty when untracked. */
  lots!: ReturnableLot[];
  /**
   * What shipped with no lot before the code's lot tracking started; null
   * where none did, and for a code not tracked, which returns by quantity.
   */
  fromBefore!: ReturnableFromBefore | null;
}
