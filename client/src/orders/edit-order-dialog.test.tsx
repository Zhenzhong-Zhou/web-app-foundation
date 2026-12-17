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

  // Review 8, words ㊹: a reported sale's Reference is the report's number,
  // kept on its record too, in the record's kind's words.
  function renderReported(kind: 'consignment' | 'loan', number: string) {
    render(
      <EditOrderDialog
        open
        order={orderDetail({
          direction: 'sale',
          reportedFrom: { lentRecordId: 'record-3', number, kind },
        })}
        locations={[]}
        canSeeLocations
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );
  }

  it('says a sale reported from a consignment record keeps its Reference on the record too', () => {
    renderReported('consignment', 'CSG-000003');

    expect(
      screen.getByRole('textbox', { name: 'Reference' }),
    ).toHaveAccessibleDescription(
      'The store’s report number. Changing it here changes it on CSG-000003 too.',
    );
  });

  it('says a sale a loan’s holder bought keeps its Reference on the record too, naming the holder', () => {
    renderReported('loan', 'LN-000004');

    expect(
      screen.getByRole('textbox', { name: 'Reference' }),
    ).toHaveAccessibleDescription(
      'The holder’s report number. Changing it here changes it on LN-000004 too.',
    );
  });
});
