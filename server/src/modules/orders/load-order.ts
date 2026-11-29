import { NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { orderLines, orders } from '../../database/schema';
import { t } from '../../i18n/translate';
import { lockCodes } from '../stock/code-facts';
import type { Tx } from '../stock/stock.service';

/**
 * One order of this organization, or a 404, locked for the rest of the
 * transaction unless the caller only reads it.
 *
 * The organization is in the where clause rather than checked after, so an
 * order that belongs to someone else reads exactly like one that does not
 * exist: nothing about another tenant's ids leaks through the difference
 * between 403 and 404. Eight places wrote this lookup out, and it is the
 * part of each that must never drift.
 *
 * Callers add their own rules after it — sales only, not yet cancelled —
 * because those differ by action.
 *
 * Locked (FOR UPDATE) because every caller goes on to change the order or
 * its lines, and each decides by what it just read: a line is added only to
 * a draft, an order is cancelled only if nothing moved against it. With
 * the row locked, a second change to the same order waits for the first to
 * commit and then reads what it left, so no rule is checked against a state
 * that is already gone (#26). A document drawn from the order changes
 * nothing, so it reads it unlocked.
 */
export async function loadOrder(
  tx: Tx,
  organizationId: string,
  orderId: string,
  { lock = true }: { lock?: boolean } = {},
) {
  const query = tx
    .select()
    .from(orders)
    .where(
      and(eq(orders.id, orderId), eq(orders.organizationId, organizationId)),
    );
  const [order] = await (lock ? query.for('update') : query);

  if (!order)
    throw new NotFoundException(
      t({ id: 'orders.suchOrder', defaultMessage: 'No such order' }),
    );

  return order;
}

/**
 * Every code on this order's lines, their locks taken (ADR-095, 11a), for a
 * save that changes what the whole order counts for: confirmed, cancelled,
 * closed or reopened, every open line is still needed or coming, or no
 * longer. Called once the order is locked (loadOrder), its lines read
 * inside that lock; the caller keeps their facts last (keepCodeFacts).
 */
export async function lockOrderCodes(
  tx: Tx,
  organizationId: string,
  orderId: string,
): Promise<string[]> {
  const lines = await tx
    .selectDistinct({ variantId: orderLines.variantId })
    .from(orderLines)
    .where(
      and(
        eq(orderLines.organizationId, organizationId),
        eq(orderLines.orderId, orderId),
      ),
    );
  const codes = lines.map((line) => line.variantId);
  await lockCodes(tx, organizationId, codes);

  return codes;
}
