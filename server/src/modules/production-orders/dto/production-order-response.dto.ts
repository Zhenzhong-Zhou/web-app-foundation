import { ApiProperty } from '@nestjs/swagger';

import {
  LOT_EXPIRIES,
  type LotExpiry,
  type ReleaseLicenceStatus,
  type RunStatus,
} from '../../../database/schema';
import type {
  LicenceOutcome,
  LicenceStatusAtRelease,
} from '../../product-licences/licence-status';
import type { RecordedMovement } from '../../stock/dto/stock-response.dto';

/**
 * Production runs as the API returns them (ADR-068, ADR-030), described
 * for the OpenAPI document by the CLI plugin: not the organization, a
 * line's notes, or the timestamps the rows carry.
 */

export class ProductionRun {
  id!: string;
  outputVariantId!: string;
  bomId!: string | null;
  /** Set when a co-packer makes it (ADR-030). */
  partnerId!: string | null;
  locationId!: string;
  quantityPlanned!: string;
  quantityProduced!: string;
  status!: RunStatus;
  /** What people call this run: a batch number, a works order. */
  reference!: string | null;
  /** Copied at release, so it says what the batch was made under then. */
  licenceId!: string | null;
  licenceNumber!: string | null;
  licenceAuthority!: string | null;
  /** Its state at release, and any override (ADR-050). */
  licenceStatusAtRelease!: ReleaseLicenceStatus | null;
  licenceOverriddenBy!: string | null;
  licenceOverrideReason!: string | null;
  notes!: string | null;
  createdAt!: Date;
}

/**
 * A run on Production's list, with its item (#783): a run has no number of
 * its own, and its reference is optional, so the item is what names it.
 */
export class RunListEntry extends ProductionRun {
  /** The item's code. */
  sku!: string;
  /** In the reader's language (ADR-056). */
  productName!: string;
  variantName!: string | null;
}

/** GET /production-orders: one page. */
export class RunPage {
  entries!: RunListEntry[];
  /** Pass as `before` for the next page; null when there is no more. */
  nextCursor!: string | null;
}

export class RunLine {
  id!: string;
  componentVariantId!: string;
  /** Snapshotted at release, not joined from the variant (ADR-029). */
  sku!: string;
  unitOfMeasure!: string;
  quantityPlanned!: string;
  quantityConsumed!: string;
  supplyType!: 'stocked' | 'external';
  sourceLocationId!: string | null;
  externalLotCode!: string | null;
}

/**
 * One lot of one component, as it went into a run: the recall trail
 * (ADR-039). Issued includes top-ups; consumed is filled in at close.
 */
export class ComponentLot {
  componentVariantId!: string;
  lotId!: string;
  code!: string;
  expiresAt!: string | null;
  /** Which expiry it has; not known yet reads "Expiry to add" (ADR-094, R9). */
  @ApiProperty({ enum: LOT_EXPIRIES })
  expiry!: LotExpiry;
  issued!: string;
  consumed!: string;
}

/**
 * The latest day a new batch of the run may expire, and the lot that gives
 * it (ADR-032 amended, #331): the earliest among the lots release moved to
 * the run and, made where its components sit, the first lot its close
 * would take now.
 */
export class OutputExpiry {
  /** YYYY-MM-DD (ADR-052). Record output fills Expires with it. */
  expiresBy!: string;
  lotId!: string;
  code!: string;
  /**
   * The day is today or before, so a batch dated by it is expired as it is
   * made: taken, and said in amber before Record (S28a).
   */
  expiredAsMade!: boolean;
}

/** GET /production-orders/:id. */
export class RunDetail extends ProductionRun {
  /** Who overrode the licence policy at release, by name. */
  licenceOverriddenByName!: string | null;
  lines!: RunLine[];
  componentLots!: ComponentLot[];
  /**
   * Null for a run not released, or whose lots have no day: a new batch's
   * day is then free, but for today or before.
   */
  outputExpiry!: OutputExpiry | null;
  /** Lot ids, read from the run's production movements (ADR-032). */
  outputLots!: string[];
}

/** Creating a run: the run as it now is. */
export class ProductionOrderEnvelope {
  productionOrder!: RunDetail;
}

/**
 * A lot at the source, with what earliest-expiry-first would take, the
 * expired last (ADR-097).
 */
export class IssuePlanLot {
  lotId!: string;
  code!: string;
  expiresAt!: string | null;
  /** Which expiry it has; not known yet reads "Expiry to add" (ADR-094, R9). */
  @ApiProperty({ enum: LOT_EXPIRIES })
  expiry!: LotExpiry;
  onHand!: string;
  take!: string;
  taken!: boolean;
  /**
   * Expired by the organization's today: listed so it is seen, never
   * taken, and refused when chosen by hand (ADR-097, R1).
   */
  expired!: boolean;
}

/** One recipe line as release would issue it, before anything moves. */
export class IssuePlanLine {
  componentVariantId!: string;
  sku!: string;
  unitOfMeasure!: string;
  tracksLots!: boolean;
  supplyType!: 'stocked' | 'external';
  quantity!: string;
  lots!: IssuePlanLot[];
  /** How much the source is missing, or null when it can cover the line. */
  shortBy!: string | null;
  /**
   * What of the component sits expired at the source, by usable stock's
   * own test: never taken, and not part of `shortBy`, so the dialog says
   * it beside the shortfall (ADR-097, R3). "0.0000" when none, as the
   * plan's other quantities and Ship from's read write it, and for a line
   * that tracks no lots or that the maker supplies.
   */
  expired!: string;
}

/** The licence a run would be released under. */
export class CheckedLicence {
  id!: string;
  number!: string;
  authority!: string;
  /** Calendar days, YYYY-MM-DD (ADR-052). */
  issuedAt!: string | null;
  expiresAt!: string | null;
}

/** What release would do with a run's licence (ADR-050). */
export class LicenceCheck {
  licence!: CheckedLicence | null;
  status!: LicenceStatusAtRelease;
  outcome!: LicenceOutcome;
}

/** GET /production-orders/:id/issue-plan. */
export class IssuePlan {
  lines!: IssuePlanLine[];
  licenceCheck!: LicenceCheck;
}

/**
 * One recipe line at the quantity to make, before the run is planned
 * (ADR-085): scaled as release will issue it, named in the reader's
 * language (ADR-056).
 */
export class RunPreviewLine {
  componentVariantId!: string;
  sku!: string;
  productName!: string;
  variantName!: string | null;
  unitOfMeasure!: string;
  supplyType!: 'stocked' | 'external';
  quantity!: string;
}

/** GET /production-orders/preview: what a run of the recipe would use. */
export class RunPreview {
  lines!: RunPreviewLine[];
}

/** POST /production-orders/:id/release: the lines as released. */
export class ReleasedRun {
  lines!: RunLine[];
}

/** POST /production-orders/:id/output: the movement it wrote. */
export class OutputEnvelope {
  movement!: RecordedMovement;
}

/** The batch against its own plan, when it is far enough off to say so. */
export class OutputVariance {
  quantityPlanned!: string;
  quantityProduced!: string;
  variance!: number;
}

export class LineVariance {
  lineId!: string;
  componentVariantId!: string;
  sku!: string;
  quantityPlanned!: string;
  quantityConsumed!: string;
  variance!: number;
}

/** POST /production-orders/:id/close: how far the run strayed. */
export class ClosedRun {
  variances!: LineVariance[];
  outputVariance!: OutputVariance | null;
}

/** POST /production-orders/:id/cancel: lines left with stock to return. */
export class CancelledRun {
  strandedLines!: RunLine[];
}
