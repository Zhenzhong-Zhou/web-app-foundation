import { ApiProperty } from '@nestjs/swagger';

import {
  CLOSE_OUTCOMES,
  type CloseOutcome,
  type LentPurpose,
  type LentRecordKind,
  type LentRecordStatus,
  LOT_EXPIRIES,
  type LotExpiry,
  TAKE_BACK_CONDITIONS,
  type TakeBackCondition,
} from '../../../database/schema';

/**
 * Lent records as the API returns them (ADR-068, ADR-099), described for
 * the OpenAPI document by the CLI plugin: not the organization.
 */

/**
 * A lot that left on a line at Hand over, and how many (R3): each lot once,
 * whatever shelves it left from; an item without lots, one with no lot.
 */
export class LentRecordLot {
  /** Null for an item without lots. */
  lotId!: string | null;
  lotCode!: string | null;
  /** YYYY-MM-DD (ADR-052); null where the lot has no day. */
  expiresAt!: string | null;
  /** How many of it left at Hand over: Lent. */
  quantity!: string;
  /** How many of it are back, by the take-backs still standing (R4). */
  back!: string;
  /** How many of it are closed, by the closes still standing (R5). */
  closed!: string;
  /**
   * Lent less back less closed, worked out by the server (R4, R5): what
   * Take back and Close offer.
   */
  stillWithThem!: string;
  /** Expired by the organization's today (ADR-097, R1). */
  expired!: boolean;
  /**
   * Not expired, and expires before the day expected back (S6a, S11a), by
   * the one test a customer's minimum shelf life uses (shortDated), with
   * the days from today to that day: worked out each read, never kept, so
   * Move the day changes it. A lot whose day is the day expected back
   * does not; the paper never prints it.
   */
  expiresBeforeDue!: boolean;
}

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
   * The lot asked for, where Lend… started from a lot's page (D7a, S18a):
   * Hand over proposes it first. It holds nothing. Null for none.
   */
  askedLotId!: string | null;
  askedLotCode!: string | null;
  /**
   * While the record is to hand over, what of the item is free now, as
   * Stock's Free: usable less what confirmed sales hold. More than this is
   * lent all the same (R2); what is on the shelf at hand-over decides. Null
   * once handed over or cancelled.
   */
  freeNow!: string | null;
  /** What left of it, by lot, once handed over; none before. */
  lots!: LentRecordLot[];
  /** How many of it are back, its lots' together (R4); "0" before. */
  back!: string;
  /** How many of it are closed, its lots' together (R5); "0" before. */
  closed!: string;
  /**
   * How many of it are still with the holder, its lots' together: lent
   * less back less closed (R4, R5). The record closes itself when every
   * line's is none.
   */
  stillWithThem!: string;
}

/** What came back of one lot onto one shelf, in one condition (R4, E1). */
export class LentRecordTakeBackPile {
  lineId!: string;
  /** The code as the record keeps it. */
  sku!: string;
  /** Null for an item without lots. */
  lotId!: string | null;
  lotCode!: string | null;
  quantity!: string;
  @ApiProperty({ enum: TAKE_BACK_CONDITIONS })
  condition!: TakeBackCondition;
  /** What is wrong, for Damaged. */
  note!: string | null;
  /** The shelf it came back to. */
  toLocationId!: string;
}

/**
 * A take-back still standing (R4): when, by whom, and what came back. The
 * first is the last one, the one Undo the last take-back undoes (E11).
 */
export class LentRecordTakeBack {
  id!: string;
  takenAt!: Date;
  takenByName!: string;
  piles!: LentRecordTakeBackPile[];
}

/**
 * A take-back undone (E11; S29a): what it brought back, and when, by whom
 * and why it was undone. History keeps it; nothing counts it.
 */
export class LentRecordUndoneTakeBack extends LentRecordTakeBack {
  undoneAt!: Date;
  undoneByName!: string;
  undoReason!: string;
}

/** What a close took of one lot, and how it ended (R5). */
export class LentRecordClosePile {
  lineId!: string;
  /** The code as the record keeps it. */
  sku!: string;
  /** Null for an item without lots. */
  lotId!: string | null;
  lotCode!: string | null;
  quantity!: string;
  @ApiProperty({ enum: CLOSE_OUTCOMES })
  outcome!: CloseOutcome;
  /** What happened: required for lost or damaged. */
  note!: string | null;
}

/**
 * A close still standing (R5): when, by whom, and what will not come back.
 * The last first; each may be undone by its id.
 */
export class LentRecordClose {
  id!: string;
  closedAt!: Date;
  closedByName!: string;
  piles!: LentRecordClosePile[];
}

/**
 * A close undone (S13a; S29a): what it took, and when, by whom and why it
 * was undone. History keeps it; nothing counts it.
 */
export class LentRecordUndoneClose extends LentRecordClose {
  undoneAt!: Date;
  undoneByName!: string;
  undoReason!: string;
}

/**
 * A hand-over undone (E11; S29a): when it was handed over, by whom and to
 * whom, and when, by whom and why it was undone.
 */
export class LentRecordUndoneHandOver {
  handedOverAt!: Date;
  handedOverByName!: string;
  /** The name signed on the paper (E4), as it stood when undone. */
  receivedBy!: string | null;
  undoneAt!: Date;
  undoneByName!: string;
  undoReason!: string;
}

/** One Move the day… (R6, E8): from which day to which, why, who, when. */
/** The reported sale a day moved at (CS8a), by its number, a link. */
export class LentRecordDayMoveSale {
  orderId!: string;
  orderNumber!: string;
}

export class LentRecordDayMove {
  /** YYYY-MM-DD (ADR-052). */
  fromDay!: string;
  toDay!: string;
  /** Why, as typed; null for a move made at a report. */
  reason!: string | null;
  /** The reported sale it moved at (CS8a); null for Move the day…. */
  sale!: LentRecordDayMoveSale | null;
  movedByName!: string;
  movedAt!: Date;
}

/**
 * Goods still with a holder, at cost (ADR-099, R14, E9): each lot at its
 * pool's cost now, as Stock value counts the same units at the holder's
 * place, in the organization's base currency.
 */
export class LentRecordValue {
  currency!: string;
  amount!: string;
  /** True while any of those lots' pools waits for a cost (ADR-048). */
  provisional!: boolean;
}

export class LentRecordDetail {
  id!: string;
  number!: string;
  /** A loan, or a consignment record (ADR-099, amended), never changed. */
  kind!: LentRecordKind;
  status!: LentRecordStatus;
  /** The partner who holds the goods; null for our own people. */
  partnerId!: string | null;
  partnerName!: string | null;
  /** Who of our own people holds them, and where; null for a partner. */
  whoAndWhere!: string | null;
  /** Why the goods go: a loan's; null on a consignment record. */
  purpose!: LentPurpose | null;
  contact!: string | null;
  /** YYYY-MM-DD (ADR-052). */
  expectedBack!: string;
  /**
   * While lent, the days since the day expected back, in the
   * organization's days (ADR-072): late from the day after (R6); null
   * when not late, as the list's Late reads it.
   */
  daysLate!: number | null;
  /** Their own number for it, a repair shop's ticket. */
  theirReference!: string | null;
  note!: string | null;
  /** Who raised it, by name, and when. */
  raisedByName!: string;
  createdAt!: Date;
  cancelledAt!: Date | null;
  /** Who cancelled it, by name (S29a); null unless cancelled. */
  cancelledByName!: string | null;
  /** The place its goods were taken from, as Take from named it (R3). */
  fromLocationId!: string | null;
  /**
   * The place asked for (S30a): where Lend… was opened from, which Hand
   * over chooses where it can hand over every line in full; null for
   * none. Its name is read from Locations, for a reader who may see them.
   */
  askedLocationId!: string | null;
  /**
   * When its hand-over standing was made, and by whom; null while to hand
   * over, an undone one being in `undoneHandOvers` (E11, S41a).
   */
  handedOverAt!: Date | null;
  handedOverByName!: string | null;
  /** The name signed on the paper (E4), as typed or corrected. */
  receivedBy!: string | null;
  lines!: LentRecordLine[];
  /** Its take-backs still standing, the last first; an undone one is not. */
  takeBacks!: LentRecordTakeBack[];
  /** Its closes still standing, the last first; an undone one is not. */
  closes!: LentRecordClose[];
  /**
   * Each hand-over undone, the last first (S29a, S41a): on a record to
   * hand over, the first is the one that brought it back. History, and
   * the page's line saying so.
   */
  undoneHandOvers!: LentRecordUndoneHandOver[];
  /** Each take-back undone, the last first (S29a): History alone. */
  undoneTakeBacks!: LentRecordUndoneTakeBack[];
  /** Each close undone, the last first (S29a): History alone. */
  undoneCloses!: LentRecordUndoneClose[];
  /** Each Move the day…, the last first (E8): History, with why. */
  dayMoves!: LentRecordDayMove[];
  /**
   * The value lent, at cost (R14, E9): what is still with the holder, at
   * its pool's cost now. Only with costs.view (ADR-048); null unless the
   * record is Lent, and until the organization has a base currency.
   */
  valueLent?: LentRecordValue | null;
}

export class LentRecordEnvelope {
  lentRecord!: LentRecordDetail;
}

/** An item's stock at places of our own, for Lend's item list (S33a). */
export class LentItemOnHand {
  variantId!: string;
  /**
   * On hand at places of the organization's own, usable or not; what is
   * with a holder is not counted.
   */
  onHand!: string;
  /**
   * What of it Stock calls not usable: expired, issued to a run, or at a
   * place not available (ADR-093).
   */
  notUsable!: string;
}

/**
 * What is on hand of each item that has any at places of our own, read
 * once for Lend's whole item list (ADR-099, S33a).
 */
export class LentItemsOnHand {
  items!: LentItemOnHand[];
}

/**
 * A pile Hand over may take from (R3): a lot on a shelf, or an item
 * without lots on one, and what the proposal takes from it.
 */
export class HandOverPile {
  /** Null for an item without lots. */
  lotId!: string | null;
  lotCode!: string | null;
  expiresAt!: string | null;
  /** Which expiry the lot has; null for an item without lots. */
  @ApiProperty({ enum: LOT_EXPIRIES, nullable: true })
  expiry!: LotExpiry | null;
  /** The shelf: Take from itself, or a place inside it marked available. */
  locationId!: string;
  /** Null for a reader without `locations.view` (ADR-093, 96a). */
  locationName!: string | null;
  locationCode!: string | null;
  /** The places above it, its site first, by name; empty without the right. */
  locationPath!: string[];
  /** On hand on its shelf. */
  onHand!: string;
  /** What the proposal takes from it, earliest expiry first; "0" when none. */
  take!: string;
  /** Expired by today: named, never proposed (ADR-097, R1). */
  expired!: boolean;
  /**
   * Not expired, and expires before the day expected back (S6a, S11a):
   * named, never proposed, and allowed when chosen by hand, with the
   * warning. By shortDated, the test a customer's minimum shelf life uses.
   * The lot asked for is proposed all the same, with that warning (S18a).
   */
  expiresBeforeDue!: boolean;
  /**
   * The lot the line asks for (S18a): proposed first, for as much as it
   * holds there, as a lot chosen by hand, expired or not.
   */
  asked!: boolean;
}

/**
 * The lot a line asks for, as Hand over found it at the place chosen
 * (S18a): what it holds there, and what of the line the other lots are
 * proposed for.
 */
export class HandOverAskedLot {
  lotId!: string;
  lotCode!: string;
  /**
   * What it holds at Take from and the places inside it marked available;
   * "0" where it is no longer there.
   */
  held!: string;
  /** What of the line the other lots are proposed for; "0" when none. */
  rest!: string;
}

/** An order that would go short, linked by its id where the reader may. */
export class HandOverHeldOrder {
  id!: string;
  number!: string;
}

/**
 * What confirmed sales hold of a line's item where they leave it short
 * (ADR-099, K31, S39a), by the hold's own rule (ADR-045): a hold is by
 * item, not by shelf, so this is the item's at every place.
 */
export class HandOverHeld {
  /** How many of the item can go past the holds. */
  takeable!: string;
  /** How many confirmed sales hold. */
  held!: string;
  /**
   * The orders that would go short, at most three, the latest first; none
   * for a reader who may not open orders, to whom the line says confirmed
   * orders (2nd 19, S55a).
   */
  orders!: HandOverHeldOrder[];
}

/** One line's proposal: its piles, and what it lacks. */
export class HandOverPlanLine {
  lineId!: string;
  variantId!: string;
  sku!: string;
  /** How many the record lends. */
  quantity!: string;
  tracksLots!: boolean;
  /** The lot the line asks for, found at Take from; null for none. */
  askedLot!: HandOverAskedLot | null;
  /**
   * A tracked line's lots at Take from's shelves, the lot asked for
   * first, then those proposed, then those that expire before the day
   * expected back, then the expired; an untracked line's shelves the
   * proposal takes from.
   */
  piles!: HandOverPile[];
  /** What the proposal lacks of the line; null when it covers it. */
  shortBy!: string | null;
  /**
   * A tracked line's lots that last until the day expected back, as one
   * quantity: where it is short of the line and some expire before that
   * day, the line says "Only {lasting} of {quantity} last until {due}"
   * (S8a). Null for an item without lots.
   */
  lasting!: string | null;
  /** How much is left out as expiring before the day expected back. */
  expiresBeforeDue!: string | null;
  /** How much is left out as expired. */
  expired!: string | null;
  /**
   * Where confirmed sales hold some of the item, so less can go than the
   * line lends: the proposal stops at what can go, the rest short for
   * that reason, beside expired and expiring before the day back. Null
   * where the holds leave the line whole.
   */
  heldForSales!: HandOverHeld | null;
}

/**
 * Hand over's proposal (R3): each line's lots and shelves from the place
 * chosen, earliest expiry first, never an expired lot, never one that
 * expires before the day expected back. Advice, not a hold: Hand over
 * works it out again as the shelf then stands.
 */
export class LentRecordHandOver {
  fromLocationId!: string;
  /** YYYY-MM-DD: the day the lots are held to. */
  expectedBack!: string;
  lines!: HandOverPlanLine[];
}

export class LentRecordHandOverEnvelope {
  handOver!: LentRecordHandOver;
}

/** What one place can hand over of one line (S27a). */
export class HandOverPlaceLine {
  /** The record's line; before a record exists, its item's id (Q4b). */
  lineId!: string;
  /**
   * What Hand over's proposal takes there, its own total, so the list and
   * the proposal never disagree; none at a place the goods leave by hand
   * only. Never more than the line.
   */
  canHandOver!: string;
  /**
   * What Choose the lots by hand lists there of the line: every pile's on
   * hand, the expired, those that do not last until the day back and a
   * place not available's among them (ADR-099, S32a).
   */
  byHand!: string;
}

/**
 * A place Take from lists (ADR-099, S27a): one of the organization's own
 * that holds some of the record, never a holder's.
 */
export class HandOverPlace {
  locationId!: string;
  /** Its name, code and path for a reader with locations.view (96a). */
  locationName!: string | null;
  locationCode!: string | null;
  /** The places above it, its site first, by name (57a). */
  locationPath!: string[];
  /** Its kind as a label: site, zone, aisle, shelf or bin. */
  type!: string;
  /** Has places inside it, which the proposal walks: a whole site or zone. */
  hasPlacesInside!: boolean;
  /** Marked not available (ADR-042): its goods leave by hand only. */
  isAvailable!: boolean;
  /**
   * An exact place that holds some of the record but nothing the proposal
   * may take, its lots expired or not lasting until the day back, or the
   * place not available (ADR-099, S32a): listed last, under By hand only,
   * and never chosen by the dialog itself.
   */
  byHandOnly!: boolean;
  /**
   * Whether Take from lists it (ADR-099's amendment for #882, R7): every
   * exact place; a site given, as a whole; a place with places inside
   * only where it hands over more of some line than any exact place
   * inside it, and of nested places that hand over the same the highest
   * alone. The client adds the place asked for (S30a).
   */
  listed!: boolean;
  /** Each line of the record, in its order. */
  lines!: HandOverPlaceLine[];
}

/** One line to hand over, as Take from's figures name it. */
export class HandOverPlacesLine {
  lineId!: string;
  sku!: string;
  /** How many the record lends. */
  quantity!: string;
}

/**
 * Take from's places (ADR-099, S27a, S32a), as Ship from lists them: every
 * exact place that holds some of the record, and each place above one
 * where the proposal takes some; the one that hands over the most first,
 * of those that hand over the same the more exact first, then the places
 * the goods leave by hand only.
 */
export class HandOverPlaces {
  lines!: HandOverPlacesLine[];
  places!: HandOverPlace[];
}

/**
 * A lot still with the holder that is not expired and expires before the
 * day expected back (ADR-099, S12a): by shortDated with the days from
 * today to that day, the test Hand over's proposal reads. A warning, never
 * a refusal; a lot already expired has none, its line saying Expired.
 */
export class MoveDayWarning {
  lineId!: string;
  sku!: string;
  lotId!: string;
  lotCode!: string;
  /** YYYY-MM-DD (ADR-052). */
  expiresAt!: string;
  /** How many of it are still with the holder. */
  stillWithThem!: string;
}

/** Move the day…'s preview (R6, S12a): the day, and each warning. */
export class LentRecordMoveDay {
  /** YYYY-MM-DD: the day the lots are held to. */
  expectedBack!: string;
  warnings!: MoveDayWarning[];
}

export class LentRecordMoveDayEnvelope {
  moveDay!: LentRecordMoveDay;
}

/** What a record lends, in one unit (R8): quantities in two are not added. */
export class LentRecordQuantity {
  /** The unit, as the item keeps it ("each", "kg"). */
  unitOfMeasure!: string;
  /** How many its lines lend. */
  quantity!: string;
  /** How many are still with the holder: none before Hand over. */
  stillWithThem!: string;
}

/** A row of Lent and borrowed, Lent (ADR-099, R6, R8). */
export class LentRecordSummary {
  id!: string;
  number!: string;
  /** A loan, or a consignment record (ADR-099, amended). */
  kind!: LentRecordKind;
  status!: LentRecordStatus;
  /** Lent with something back, worked out (ADR-099): never stored. */
  partlyBack!: boolean;
  /** The partner who holds the goods; null for our own people. */
  partnerId!: string | null;
  partnerName!: string | null;
  /** Who of our own people holds them, and where; null for a partner. */
  whoAndWhere!: string | null;
  /** Why the goods go: a loan's; null on a consignment record. */
  purpose!: LentPurpose | null;
  /** YYYY-MM-DD (ADR-052). */
  expectedBack!: string;
  /** As the record's page says it: null when not late. */
  daysLate!: number | null;
  /** How often its day was moved (E8). */
  dayMoves!: number;
  /** Its lines' quantities, a unit each, the most first. */
  quantities!: LentRecordQuantity[];
  lineCount!: number;
  /** YYYY-MM-DD, the day raised in the organization's days (ADR-072). */
  raisedOn!: string;
  createdAt!: Date;
}

/** Each quick filter's count, with the other filters kept (#609). */
export class LentRecordCounts {
  /** Lent, past the day expected back. */
  late!: number;
  /** Lent, due back within 7 days, today among them. */
  soon!: number;
  toHandOver!: number;
  lent!: number;
  closed!: number;
  cancelled!: number;
  all!: number;
}

/** GET /lent-records: a page of Lent and borrowed, Lent. */
export class LentRecordPage {
  entries!: LentRecordSummary[];
  /** Pass as `cursor` for the next page. Null when there is no more. */
  nextCursor!: string | null;
  /** With the first page; null with the pages after it. */
  counts!: LentRecordCounts | null;
  /**
   * The list's total (R14, E9): the value at cost of what is still with
   * the holders of every record the filters keep, not the page's alone.
   * Only with costs.view (ADR-048); with the first page, null with the
   * pages after it, and null until the organization has a base currency.
   */
  valueLent?: LentRecordValue | null;
}
