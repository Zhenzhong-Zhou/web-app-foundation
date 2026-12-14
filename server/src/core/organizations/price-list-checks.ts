import { Injectable } from '@nestjs/common';

import type { TenantDb } from '../../database/tenant-db.service';

type Tx = Parameters<Parameters<TenantDb['transaction']>[0]>[0];

/** Refuses a list that may not be named, or returns. */
export type PriceListCheck = (
  tx: Tx,
  organizationId: string,
  priceListId: string,
  direction: 'sale' | 'purchase',
) => Promise<void>;

/**
 * Whether a price list may be named as the organization's default sale list
 * (ADR-049): the price-lists module's check, registered here, since core
 * may not import a module (#730), as TimeZoneChanges and
 * ExportContributions have it.
 */
@Injectable()
export class PriceListChecks {
  private check?: PriceListCheck;

  register(check: PriceListCheck): void {
    this.check = check;
  }

  /** In the caller's transaction; throws when no module registered one. */
  assertAssignable(
    tx: Tx,
    organizationId: string,
    priceListId: string,
    direction: 'sale' | 'purchase',
  ): Promise<void> {
    if (!this.check) {
      throw new Error('No price-list check is registered');
    }
    return this.check(tx, organizationId, priceListId, direction);
  }
}
