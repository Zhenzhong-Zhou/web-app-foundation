import { and, eq, inArray, ne, type SQL, sql } from 'drizzle-orm';

import {
  type Permission,
  PERMISSIONS,
} from '../../core/authorization/permissions';
import { orders, partners, productionOrders } from '../../database/schema';

/**
 * What a partner counts as, a customer or a supplier (ADR-026's amendment
 * for #818, R5): the one rule, written once. The list the pickers read,
 * a partner's labels, the Partners list's filter and its export all ask
 * it; no screen works it out, and nothing reads it to refuse.
 */

/** The two a list narrows to: `?kind=customer`, `?kind=supplier`. */
export const PARTNER_KINDS = ['customer', 'supplier'] as const;

export type PartnerKind = (typeof PARTNER_KINDS)[number];

/**
 * What a reader may see of why a partner counts: its orders with
 * orders.view, its runs with production.view. Without them it counts by
 * its marks alone, so a list of partners tells nothing of orders or runs
 * its reader may not see.
 */
export interface PartnerSight {
  orders: boolean;
  runs: boolean;
}

export function partnerSight(held: ReadonlySet<Permission>): PartnerSight {
  return {
    orders: held.has(PERMISSIONS.ORDERS_VIEW),
    runs: held.has(PERMISSIONS.PRODUCTION_VIEW),
  };
}

/**
 * The marks alone: for a partner just added, which no order or run can
 * name yet, so what it counts as is its marks whoever reads it.
 */
export const MARKS_ALONE: PartnerSight = { orders: false, runs: false };

/** An order counts while it is confirmed or fulfilled now (A3). */
const COUNTED = ['confirmed', 'fulfilled'] as const;

/**
 * Whether the partner of the row read counts as this kind, as SQL over
 * `partners`:
 *
 * - a customer when marked Customer, or named by a sale confirmed or
 *   fulfilled now, a sample among them (A4);
 * - a supplier when marked Supplier, or named by a purchase confirmed or
 *   fulfilled now, or by a run not cancelled as its contract
 *   manufacturer, a planned one among them.
 *
 * A draft counts for nothing, and an order cancelled since stops counting.
 * Customer returns and supplier returns are no orders, and count for
 * nothing either.
 *
 * Each part is an EXISTS on the partner, naming the organization: for a
 * few partners Postgres reads the orders' (organization, partner) index,
 * and for the whole directory each subquery once, hashed. Runs have no
 * index led by their partner, so the hashed read is theirs at any size.
 * Nothing is stored beyond the marks; ADR-051's Watch says when to keep
 * the answers on the partner.
 *
 * Every part is SQL of its own inside the whole: in a select over
 * partners alone, Drizzle writes the select's own columns without their
 * table, and a bare "id" in a subquery would be the order's.
 */
export function countsAs(
  kind: PartnerKind,
  organizationId: string,
  sight: PartnerSight,
): SQL<boolean> {
  const parts: SQL[] = [
    sql`${kind === 'customer' ? partners.isCustomer : partners.isSupplier}`,
  ];

  if (sight.orders) {
    parts.push(
      sql`exists (select from ${orders} where ${and(
        eq(orders.organizationId, organizationId),
        eq(orders.partnerId, partners.id),
        eq(orders.direction, kind === 'customer' ? 'sale' : 'purchase'),
        inArray(orders.status, COUNTED),
      )})`,
    );
  }

  if (kind === 'supplier' && sight.runs) {
    parts.push(
      sql`exists (select from ${productionOrders} where ${and(
        eq(productionOrders.organizationId, organizationId),
        eq(productionOrders.partnerId, partners.id),
        ne(productionOrders.status, 'cancelled'),
      )})`,
    );
  }

  return sql<boolean>`(${sql.join(parts, sql` or `)})`;
}

/** Both answers, as a select's two fields, for each partner read. */
export function countsOf(organizationId: string, sight: PartnerSight) {
  return {
    countsAsCustomer: countsAs('customer', organizationId, sight),
    countsAsSupplier: countsAs('supplier', organizationId, sight),
  };
}
