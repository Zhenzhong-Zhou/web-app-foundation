import type {
  ProductType,
  ReorderRule,
  ReorderSource,
} from '../../../database/schema';
import type { ReorderStatus } from '../reorder-status';

/**
 * Reorder points as the API returns them (ADR-068, ADR-085): each item
 * with a point and where it stands, the counts beside the list's filters,
 * and an opened row's lines. Quantities are numeric(18,4) strings, worked
 * out on the server (ADR-025), in the item's own unit.
 */

/** A draft purchase or run of the item: shown, never counted as coming. */
export class ReorderPointDraft {
  kind!: 'purchase' | 'run';
  /** The order's or the run's id, for its link. */
  id!: string;
  /**
   * What it is called: the purchase's number, or the run's reference,
   * null for a run that has none, which its page titles by its quantity.
   */
  number!: string | null;
  /** The item's quantity on it: a line's ordered, a run's planned output. */
  quantity!: string;
}

/** One item with a reorder point, and its position. */
export class ReorderPointRow {
  /** The point itself; also the list's cursor (ADR-051). */
  id!: string;
  variantId!: string;
  /** The item, for its page and its Where it stands (ADR-093). */
  productId!: string;
  /** The item's type, for its icon and its word (#546). */
  type!: ProductType;
  /** The product's cover (ADR-062), or null. */
  coverFileId!: string | null;
  sku!: string;
  /** In the reader's language (ADR-056). */
  productName!: string;
  variantName!: string | null;
  unitOfMeasure!: string;
  source!: ReorderSource;
  reorderPoint!: string;
  rule!: ReorderRule;
  /** A fixed rule's quantity, ordered in whole multiples of it. */
  fixedQuantity!: string | null;
  /** A maximum rule's level, above the point. */
  maximumQuantity!: string | null;
  /** At locations marked available, less lots expired and stock issued to runs. */
  usable!: string;
  /** Confirmed purchases still to receive, and released runs' output still to come. */
  coming!: string;
  /** Confirmed sales still to ship. */
  stillNeeded!: string;
  /**
   * How many confirmed sales still want it, the orders Still needed sums
   * (ADR-093, 107a): "Who waits · 2 orders" on the control that opens
   * them.
   */
  waitingOrders!: number;
  /** Draft purchases and draft runs: shown, not counted. */
  inDraft!: string;
  /** Usable, plus coming, less still needed. */
  position!: string;
  status!: ReorderStatus;
  /** What its rule asks for, less what is in draft; zero when not low. */
  suggestion!: string;
  /** How many of the fixed quantity the suggestion is; null for the other rules. */
  suggestedMultiples!: string | null;
  /** Low, with its drafts leaving nothing to suggest, so nobody orders it twice. */
  drafted!: boolean;
  /** Each draft adding to it, newest first. */
  drafts!: ReorderPointDraft[];
}

/** GET /stock/reorder-points: one page. */
export class ReorderPointPage {
  entries!: ReorderPointRow[];
  /** Pass as `before` for the next page; null when there is no more. */
  nextCursor!: string | null;
}

/** GET /stock/reorder-points/counts: beside All, Low and Out. */
export class ReorderPointCounts {
  /** Every item with a point. */
  all!: number;
  /** Below the point, the out among them. */
  low!: number;
  /** At zero or less: nothing usable and nothing coming. */
  out!: number;
}

/** Usable stock at one location marked available. */
export class UsableStock {
  locationId!: string;
  locationName!: string;
  usable!: string;
}

/** A confirmed purchase or a released run still bringing the item. */
export class ComingSupply {
  kind!: 'purchase' | 'run';
  /** The order's or the run's id, for its link. */
  id!: string;
  /** The purchase's number, or the run's reference, null when it has none. */
  number!: string | null;
  /** The supplier, or a run's co-packer; null for a run made in-house. */
  partnerName!: string | null;
  /** Still to receive, or still to come out of the run. */
  quantity!: string;
  /** Expected before the organization's today. */
  late!: boolean;
}

/** A confirmed sale still needing the item. */
export class StillNeeded {
  orderId!: string;
  number!: string;
  /** The customer. */
  partnerName!: string;
  /** Still to ship. */
  quantity!: string;
}

/** A point's own values, as the dialog's Edit opens with them. */
export class ReorderPointValues {
  source!: ReorderSource;
  reorderPoint!: string;
  rule!: ReorderRule;
  /** A fixed rule's quantity; null for the other rules. */
  fixedQuantity!: string | null;
  /** A maximum rule's level; null for the other rules. */
  maximumQuantity!: string | null;
}

/**
 * GET /stock/reorder-points/:variantId/preview: what the dialog's values
 * would make of the item today, before anything is saved, worked out as
 * the list works out a kept point.
 */
export class ReorderPointPreview {
  /** Usable, plus coming, less still needed; the point does not change it. */
  position!: string;
  status!: ReorderStatus;
  /** What the values' rule asks for, less what is in draft; zero when not low. */
  suggestion!: string;
  /** How many of the fixed quantity the suggestion is; null for the other rules. */
  suggestedMultiples!: string | null;
  /** Low, with its drafts leaving nothing to suggest. */
  drafted!: boolean;
  /**
   * Draft purchases and runs of the item, which `after` counts, so the
   * dialog names them beside it (#540).
   */
  inDraft!: string;
  /**
   * The position once what is in draft and the suggestion arrive: the
   * position, what is in draft, and the suggestion, which leaves it out.
   */
  after!: string;
  /** Where the item would stand then. */
  afterStatus!: ReorderStatus;
}

/**
 * GET /stock/reorder-points/items: every item with a point, so Add's
 * picker marks them before one is picked (#538).
 */
export class ReorderPointItems {
  variantIds!: string[];
}

/**
 * GET /stock/reorder-points/:variantId: an opened row's lines. What is in
 * draft is not here: it is the row's own, which the list sends.
 */
export class ReorderPointDetail {
  /** The point itself, so Edit opens with what is kept. */
  point!: ReorderPointValues;
  /**
   * By location, each marked available that holds the item, for a reader
   * who may see places; none for the rest, the row's usable standing
   * alone, since a place's name is never sent past locations.view
   * (ADR-080; ADR-093's A6).
   */
  usable!: UsableStock[];
  /** Left out in all, as expired. */
  expired!: string;
  /** Left out in all, as issued to runs. */
  issued!: string;
  /**
   * Left out in all, as lent: still with a holder on a loan (ADR-099,
   * S4a, S7a). Never counted toward reorder, but named, so a
   * buyer sees it before ordering more.
   */
  lent!: string;
  /**
   * Left out in all, as on consignment: still with a store on a
   * consignment record (ADR-099, amended, CS6a), never in `lent`, with
   * no day back and never counted as coming, since a store sells it.
   */
  consignment!: string;
  /**
   * The first day expected back among the lent records still holding it,
   * `YYYY-MM-DD`; null with none lent.
   */
  lentFirstDueBack!: string | null;
  /** Whether that day has passed, in the organization's days (ADR-072). */
  lentLate!: boolean;
  coming!: ComingSupply[];
  stillNeeded!: StillNeeded[];
}
