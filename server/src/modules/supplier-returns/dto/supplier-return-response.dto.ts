import type {
  OrderStatus,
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
 * not expired, so they can still be picked for a sale (ADR-098, 11a): an
 * open return holds no stock, and Move… sets them apart. A place's name,
 * code and path only with locations.view, its id always.
 */
export class SupplierReturnPickablePlace {
  /** The line's lot; null for an item without lots. */
  lotId!: string | null;
  lotCode!: string | null;
  locationId!: string;
  locationName!: string | null;
  locationCode!: string | null;
  locationPath!: string[];
  /** What of the item, or of that lot, is there. */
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
  /** A tracked item's lots; none for an item without lots. */
  lots!: SupplierReturnLot[];
  /**
   * While the return is open, how much of what it sends back can still be
   * picked for a sale, at places marked available (11a), each lot's no
   * more than the return holds of it; "0" once it is not open.
   */
  pickable!: string;
  /** Where that stock sits, by lot and place; none once it is not open. */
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
  lines!: SupplierReturnLine[];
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

export class SupplierReturnShipBack {
  places!: SupplierReturnShipBackPlace[];
}

/** The shelves Ship back proposes, for its dialog. */
export class SupplierReturnShipBackEnvelope {
  shipBack!: SupplierReturnShipBack;
}
