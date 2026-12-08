import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { OrderDetail } from '../api/types.gen';
import { orderDetail } from '../test/factories';
import { EditOrderDialog } from './edit-order-dialog';

function order(direction: OrderDetail['direction']): OrderDetail {
  return orderDetail({ direction });
}

/**
 * Edit order in the word for the order's direction (ADR-026, amended for
 * #818, R3): a sale's customer, a purchase's supplier, where it said "the
 * supplier" of a sale too.
 */
function renderDialog(direction: OrderDetail['direction']) {
  render(
    <EditOrderDialog
      open
      order={order(direction)}
      locations={[]}
      canSeeLocations
      onClose={() => undefined}
      onSaved={() => undefined}
    />,
  );
}

describe('EditOrderDialog', () => {
  it('says a sale’s customer, under Reference and in what cannot change', () => {
    renderDialog('sale');

    expect(
      screen.getByRole('textbox', { name: 'Reference' }),
    ).toHaveAccessibleDescription(
      'The customer’s PO number, or your own. Shown in the orders list.',
    );
    expect(
      screen.getByText(
        'The customer and direction cannot change — every line and every shipment is recorded against them. Duplicate the order instead.',
      ),
    ).toBeVisible();
  });

  it('says a purchase’s supplier, under Reference and in what cannot change', () => {
    renderDialog('purchase');

    expect(
      screen.getByRole('textbox', { name: 'Reference' }),
    ).toHaveAccessibleDescription(
      'The supplier’s PO number, or your own. Shown in the orders list.',
    );
    expect(
      screen.getByText(
        'The supplier and direction cannot change — every line and every receipt is recorded against them. Duplicate the order instead.',
      ),
    ).toBeVisible();
  });
});
