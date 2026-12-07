import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { OrderDetail } from '../api/types.gen';
import { orderDetail } from '../test/factories';
import { DuplicateOrderDialog } from './duplicate-order-dialog';

function order(direction: OrderDetail['direction']): OrderDetail {
  return orderDetail({ direction, status: 'confirmed', reference: 'PO-77' });
}

/**
 * Whose PO number a duplicate does not copy, in the word for the order's
 * direction (ADR-026, amended for #818, R3).
 */
function renderDialog(direction: OrderDetail['direction']) {
  render(
    <DuplicateOrderDialog
      open
      order={order(direction)}
      onClose={() => undefined}
      onDuplicated={() => undefined}
    />,
  );
}

describe('DuplicateOrderDialog', () => {
  it('says a sale’s customer’s PO number is not copied', () => {
    renderDialog('sale');

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The reference and expected date are not copied. A customer’s PO number belongs to the order it was issued against.',
    );
  });

  it('says a purchase’s supplier’s PO number is not copied', () => {
    renderDialog('purchase');

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The reference and expected date are not copied. A supplier’s PO number belongs to the order it was issued against.',
    );
  });
});
