import { ApiProperty } from '@nestjs/swagger';

import type {
  OrderStatus,
  SupplierCreditKind,
  SupplierReturnAnswer,
  SupplierReturnReason,
  SupplierReturnStatus,
} from '../../../database/schema';

/**
 * Supplier returns as the API returns them (ADR-068, ADR-098), described
 * for the OpenAPI document by the CLI plugin: not the organization, or who
 * closed or cancelled one. A line's price only to a reader with
 * orders.view_prices, as an order's (ADR-080).
 */

/**
 * Where a line answered otherwise than its purchase expects stands (S19a):
 * `waiting` where it went back wanting Replace, was answered Credit or
 * Nothing, and its purchase line still expects the replacement;
 * `unexpected` where it asked for Credit or Nothing and was answered
 * Replace, so its purchase does not expect what comes.
 */
export const REPLACEMENT_STATES = ['waiting', 'unexpected'] as const;

export type ReplacementState = (typeof REPLACEMENT_STATES)[number];

/** An amount in a currency (ADR-025): a decimal string, never a number. */
export class SupplierReturnMoney {
  currency!: string;
  amount!: string;
}

/**
 * The supplier's answer in money for one currency (ADR-098, R5): how it
 * came, their reference and its date to every reader; the amount, what was
 * expected, the difference and why only with orders.view_prices.
 */
export class SupplierReturnCredit {
  currency!: string;
  kind!: SupplierCreditKind;
  /** The number on their credit note, refund or invoice. */
  reference!: string | null;
  /** YYYY-MM-DD (ADR-052). */
  creditDate!: string;
  /** Before tax. */
  amount?: string;
  /** The credit expected in this currency; null where no line expects it. */
  expected?: string | null;
  /** The amount less what was expected, negative where less came. */
  difference?: string | null;
  /** Why it differs: a restocking fee, freight. */
  note?: string | null;
}

/** How much of one lot goes back. */
export class SupplierReturnLot {
  lotId!: string;
  code!: string;
  /** The code the supplier printed, where it differs from ours. */
  supplierLot!: string | null;
  /** YYYY-MM-DD (ADR-052). */
  expiresAt!: string | null;
  quantity!: string;
}

/**
 * Where some of an open return's goods sit at a place marked available,
 * not expired, so they can still be picked for a sale (ADR-098, 11a; S9a):
 * an open return holds no stock, and Move… sets them apart. A place's
 * name, code and path only with locations.view, its id always.
 */
export class SupplierReturnPickablePlace {
  /** The line's lot; null for an item without lots. */
  lotId!: string | null;
  lotCode!: string | null;
  locationId!: string;
  locationName!: string | null;
  locationCode!: string | null;
  locationPath!: string[];
  /**
   * What of the item, or of that lot, could still go to a sale from there:
   * what is there, at most what the return could still lose of it.
   */
  quantity!: string;
}

/** One item going back, why, and what is asked for it. */
export class SupplierReturnLine {
  id!: string;
  /** The purchase line it goes back against; null with no purchase. */
  orderLineId!: string | null;
  variantId!: string;
  /** The item's page. */
  productId!: string;
  /** As kept when raised. */
  sku!: string;
  /** The item's name in the reader's language (ADR-054). */
  description!: string;
  quantity!: string;
  reason!: SupplierReturnReason;
  answerWanted!: SupplierReturnAnswer;
  /** What the supplier answered; null until recorded. */
  answer!: SupplierReturnAnswer | null;
  /** As bought, or typed; null where none. Only with orders.view_prices. */
  unitPrice?: string | null;
  currency?: string | null;
  /**
   * Its quantity at its price, at the currency's minor units, whatever it
   * asks for; null where it has no price. Only with orders.view_prices.
   */
  amount?: string | null;
  /**
   * Once shipped back wanting Replace, how many its purchase line still
   * expects to come again for it (R6; S19a): the line's Replacement to
   * come, at most this line's quantity. Null where nothing is to come: a
   * line wanting Credit or Nothing, a return with no purchase, one not
   * shipped back, and once the line is closed short or the replacement
   * has come. Whatever the answer recorded, which does not change it.
   */
  replacementToCome!: string | null;
  /**
   * Its answer against what its purchase expects (S19a), worked out by the
   * server so the page says it and works out nothing; null where they
   * agree, or nothing is answered yet.
   */
  @ApiProperty({ enum: REPLACEMENT_STATES, nullable: true })
  replacement!: ReplacementState | null;
  /** A tracked item's lots; none for an item without lots. */
  lots!: SupplierReturnLot[];
  /**
   * While the return is open, where what it sends back can still be picked
   * for a sale (11a; S9a), by lot and place, each with how much of it
   * could go from there: for each lot, or the item without lots, the
   * smallest of what it holds, what the open returns hold together less
   * what sits at places not available, and what sits at places marked
   * available and not expired. None once it is not open.
   */
  pickableAt!: SupplierReturnPickablePlace[];
}

export class SupplierReturnDetail {
  id!: string;
  number!: string;
  status!: SupplierReturnStatus;
  /** The supplier the goods go back to. */
  partnerId!: string;
  partnerName!: string;
  /** The purchase it goes back against; null with no purchase. */
  orderId!: string | null;
  orderNumber!: string | null;
  /** The supplier's own number for this return, their RMA. */
  supplierReturnNumber!: string | null;
  note!: string | null;
  /** Who raised it, by name, and when. */
  raisedByName!: string;
  createdAt!: Date;
  closedAt!: Date | null;
  cancelledAt!: Date | null;
  /** The ship back's details, as given or corrected (R3). */
  carrier!: string | null;
  trackingNumber!: string | null;
  /** The name on the signed paper. */
  collectedBy!: string | null;
  /** When it was shipped back, and by whom; kept once undone (R4). */
  shippedAt!: Date | null;
  shippedByName!: string | null;
  /** When its ship back was undone, by whom and why; null while it stands. */
  undoneAt!: Date | null;
  undoneByName!: string | null;
  undoReason!: string | null;
  /**
   * While it waits for the supplier, the days since it was shipped back,
   * in the organization's days (ADR-072), as the list says; null in any
   * other status.
   */
  daysWaiting!: number | null;
  lines!: SupplierReturnLine[];
  /**
   * The credit expected, one a currency, from the lines that say Credit,
   * by their answer once recorded (R5). Only with orders.view_prices.
   */
  creditExpected?: SupplierReturnMoney[];
  /**
   * The value that left stock with its ship back, at cost, in the
   * organization's currency, late costs since included, from the
   * valuation; null until it is shipped back, or once undone. A cost, not
   * an amount owed: only with orders.view_prices and costs.view (ADR-048).
   */
  valueLeft?: SupplierReturnMoney | null;
  /**
   * The credit expected less the value that left, only where both are in
   * the organization's currency and cover the same goods: every line says
   * Credit and has a price. Against cost, never owed; only with
   * orders.view_prices and costs.view.
   */
  difference?: SupplierReturnMoney | null;
  /** The supplier's answer in money, one a currency; none until recorded. */
  credits!: SupplierReturnCredit[];
}

/** Reading or raising a supplier return: the return as it now is. */
export class SupplierReturnEnvelope {
  supplierReturn!: SupplierReturnDetail;
}

/**
 * A place holding a lot, as Stock sends it (ADR-093, 96a): its name, code
 * and path only to a reader with locations.view, its id always.
 */
export class SupplierReturnablePlace {
  locationId!: string;
  locationName!: string | null;
  locationCode!: string | null;
  locationPath!: string[];
  /** False at a place marked not available (ADR-042). */
  isAvailable!: boolean;
  quantity!: string;
}

/** A lot the purchase received: how much came on it, and how much is here. */
export class SupplierReturnableLot {
  lotId!: string;
  code!: string;
  supplierLot!: string | null;
  /** YYYY-MM-DD (ADR-052). */
  expiresAt!: string | null;
  /** How much of it came on this purchase. */
  came!: string;
  /** Of it, on returns not cancelled from this purchase, shipped or not. */
  onReturns!: string;
  /** Came less on returns: the most of it a return may take. */
  canStillGo!: string;
  /** How much of it is on hand now, anywhere. */
  onHand!: string;
  places!: SupplierReturnablePlace[];
}

/** A received line of a purchase, and how much of it may still go back. */
export class SupplierReturnableLine {
  orderLineId!: string;
  variantId!: string;
  productId!: string;
  sku!: string;
  description!: string;
  tracksLots!: boolean;
  received!: string;
  /** On returns not cancelled, shipped back or not. */
  onReturns!: string;
  /** Received less on returns: the most a return may take. */
  canStillGo!: string;
  /** The line's price, the credit expected's. Only with orders.view_prices. */
  unitPrice?: string | null;
  currency?: string | null;
  /** The lots this purchase received of it, by code. */
  lots!: SupplierReturnableLot[];
}

/** What may still go back to the supplier from one purchase (R2). */
export class SupplierReturnablePurchase {
  orderId!: string;
  orderNumber!: string;
  status!: OrderStatus;
  partnerId!: string;
  partnerName!: string;
  lines!: SupplierReturnableLine[];
}

export class SupplierReturnablePurchaseEnvelope {
  purchase!: SupplierReturnablePurchase;
}

/**
 * One shelf a line's goods may leave from at Ship back (ADR-098, R3): each
 * pile of the line's item, or of each of its lots, wherever it sits, an
 * expired lot and a place marked not available among them, with what the
 * server proposes it gives, places not available first; "0" where it
 * proposes none, so Choose shelves offers it. A place's name, code and path
 * only with locations.view, its id always.
 */
export class SupplierReturnShipBackPlace {
  lineId!: string;
  variantId!: string;
  sku!: string;
  /** The line's lot; null for an item without lots. */
  lotId!: string | null;
  lotCode!: string | null;
  /** YYYY-MM-DD (ADR-052). */
  expiresAt!: string | null;
  /** Expired by the organization's today. */
  expired!: boolean;
  locationId!: string;
  locationName!: string | null;
  locationCode!: string | null;
  locationPath!: string[];
  isAvailable!: boolean;
  /** What the shelf holds of it. */
  onHand!: string;
  /** What the server proposes leaves from it. */
  quantity!: string;
}

/**
 * What one need of a return sends back, a tracked line's one lot or an
 * untracked line whole, and what is on hand of it anywhere, compared by
 * the server: Ship back's dialog says where it is short, never adding up
 * the shelves itself (ADR-025, ADR-055).
 */
export class SupplierReturnShipBackNeed {
  lineId!: string;
  /** The line's lot; null for an item without lots. */
  lotId!: string | null;
  /** What the return sends of it. */
  quantity!: string;
  /** What is on hand of it, every place of ours together. */
  onHand!: string;
  /** Less on hand than it sends: Ship back is refused until it is edited. */
  short!: boolean;
}

export class SupplierReturnShipBack {
  places!: SupplierReturnShipBackPlace[];
  /** Each need, with what is on hand of it and whether that is short. */
  needs!: SupplierReturnShipBackNeed[];
  /**
   * The organization's choice that Ship back needs the supplier's return
   * number (ADR-098, 10a): while on, a return with none is refused at
   * Ship back, and the dialog says so before it is pressed.
   */
  shipBackNeedsSupplierReturnNumber!: boolean;
}

/** The shelves Ship back proposes, for its dialog. */
export class SupplierReturnShipBackEnvelope {
  shipBack!: SupplierReturnShipBack;
}

/** One line's amount, as the return's read sends it, by its item. */
export class SupplierReturnCreditPreviewLine {
  variantId!: string;
  /** As raising would keep it: the purchase line's, or as typed. */
  unitPrice!: string | null;
  currency!: string | null;
  amount!: string | null;
}

/**
 * The credit expected of a return not yet raised (ADR-098, S3b): what the
 * return's read will send once it is, worked out by the same piece.
 */
export class SupplierReturnCreditPreview {
  lines!: SupplierReturnCreditPreviewLine[];
  creditExpected!: SupplierReturnMoney[];
}

export class SupplierReturnCreditPreviewEnvelope {
  credit!: SupplierReturnCreditPreview;
}

/** The first of a return's goods, as Returns' list names them. */
export class SupplierReturnGoods {
  sku!: string;
  /** In the reader's language (ADR-054). */
  description!: string;
  quantity!: string;
  unitOfMeasure!: string;
}

/**
 * A row of Returns, To suppliers (ADR-098, R8): the return, its supplier
 * and purchase, its status, how many days it has waited, its goods by
 * their first item and how many more, and the credit expected for a
 * reader who may see prices.
 */
export class SupplierReturnSummary {
  id!: string;
  number!: string;
  status!: SupplierReturnStatus;
  partnerId!: string;
  partnerName!: string;
  /** Null with no purchase. */
  orderId!: string | null;
  orderNumber!: string | null;
  supplierReturnNumber!: string | null;
  /** The organization's day it was raised, YYYY-MM-DD (ADR-052, ADR-072). */
  raisedOn!: string;
  createdAt!: Date;
  /** When it was shipped back; null until then, and once undone. */
  shippedAt!: Date | null;
  /**
   * While it waits for the supplier, the days since it was shipped back,
   * in the organization's days (ADR-072); null in any other status.
   */
  daysWaiting!: number | null;
  /** Its first line's item, by the line's order. */
  goods!: SupplierReturnGoods | null;
  /** How many lines it has: "and 1 more" is lineCount - 1. */
  lineCount!: number;
  /** One a currency, the read's figure. Only with orders.view_prices. */
  creditExpected?: SupplierReturnMoney[];
  /**
   * Once closed, the credit the supplier gave, one a currency, before tax:
   * what the row shows in place of what was expected. Null while not
   * closed. Only with orders.view_prices.
   */
  creditReceived?: SupplierReturnMoney[] | null;
}

/**
 * How many returns each quick filter would show (ADR-098, R8), following
 * the search, supplier, purchase and day range, whatever status is chosen.
 */
export class SupplierReturnCounts {
  /** To ship back. */
  open!: number;
  /** Waiting for the supplier. */
  sent!: number;
  closed!: number;
  cancelled!: number;
  all!: number;
}

/** GET /supplier-returns: a page of Returns, To suppliers. */
export class SupplierReturnPage {
  entries!: SupplierReturnSummary[];
  /** Pass as `cursor` for the next page. Null when there is no more. */
  nextCursor!: string | null;
  /** With the first page; null with the pages after it. */
  counts!: SupplierReturnCounts | null;
}
