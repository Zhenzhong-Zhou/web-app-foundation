import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { OrderDirection, OrderStatus } from '../lib/api-names';
import { orderLine } from '../test/factories';
import { EditOrderLineDialog } from './edit-order-line-dialog';

const SALE =
  'This order has been confirmed. Changing the quantity or price amends what was agreed with the customer.';
const PURCHASE =
  'This order has been confirmed. Changing the quantity or price amends what was agreed with the supplier.';

function dialog(orderDirection: OrderDirection, orderStatus: OrderStatus) {
  render(
    <EditOrderLineDialog
      open
      orderId="order-1"
      orderDirection={orderDirection}
      orderStatus={orderStatus}
      line={orderLine()}
      defaultCurrency="CAD"
      onClose={() => undefined}
      onSaved={() => undefined}
    />,
  );
}

/**
 * On a confirmed order, the notice says a change amends what was agreed,
 * with whom by the order's direction: the customer on a sale, the
 * supplier on a purchase (ADR-026's amendment for #818, S6a).
 */
describe('EditOrderLineDialog', () => {
  it('says a change to a confirmed sale amends what was agreed with the customer', () => {
    dialog('sale', 'confirmed');

    expect(screen.getByText(SALE)).toBeInTheDocument();
    expect(screen.queryByText(PURCHASE)).not.toBeInTheDocument();
  });

  it('says a change to a confirmed purchase amends what was agreed with the supplier', () => {
    dialog('purchase', 'confirmed');

    expect(screen.getByText(PURCHASE)).toBeInTheDocument();
    expect(screen.queryByText(SALE)).not.toBeInTheDocument();
  });

  it('says nothing of an agreement on a draft', () => {
    dialog('sale', 'draft');
    expect(
      screen.queryByText(/amends what was agreed/),
    ).not.toBeInTheDocument();
  });
});
