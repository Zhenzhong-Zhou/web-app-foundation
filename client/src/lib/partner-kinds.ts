import type { Partner } from '../api/types.gen';
import type { OrderDirection, PartnerKind } from './api-names';

/**
 * Whom a partner picker puts first for an order's direction (ADR-026,
 * amended for #818): a sale's customers, a purchase's suppliers.
 */
export const FIRST_FOR: Record<OrderDirection, PartnerKind> = {
  sale: 'customer',
  purchase: 'supplier',
};

/**
 * Where a partner stands for a picker that puts `first` first: in that
 * group, outside it and counting the other way, or neither.
 */
export type PartnerStanding = 'first' | 'otherWay' | 'neither';

const OTHER_WAY: Record<PartnerKind, PartnerKind> = {
  customer: 'supplier',
  supplier: 'customer',
};

function countsAs(partner: Partner, kind: PartnerKind): boolean {
  return kind === 'customer'
    ? partner.countsAsCustomer
    : partner.countsAsSupplier;
}

/**
 * The picker's own grouping, for a form's quiet line to agree with it
 * (R6, R9): read from what the server sent, `countsAsCustomer` and
 * `countsAsSupplier`, its one rule (partner-kinds.ts in the partners
 * module), never worked out here from orders. A partner that is both is
 * in the first group either way.
 */
export function standingOf(
  partner: Partner,
  first: PartnerKind,
): PartnerStanding {
  if (countsAs(partner, first)) return 'first';
  return countsAs(partner, OTHER_WAY[first]) ? 'otherWay' : 'neither';
}
