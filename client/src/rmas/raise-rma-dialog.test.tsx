import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { orderLine } from '../test/factories';
import { renderWithAuth } from '../test/render-with-auth';
import { RaiseRmaDialog } from './raise-rma-dialog';

describe('RaiseRmaDialog', () => {
  it('lists what shipped and came back as the page writes it, 1,200 not 1200.0000 (#160)', () => {
    renderWithAuth(
      <MemoryRouter>
        <RaiseRmaDialog
          open
          orderId="order-1"
          isSample={false}
          lines={[
            orderLine({
              sku: 'FOCUS-60CT',
              quantityFulfilled: '1200.0000',
              quantityReturned: '2.5000',
            }),
          ]}
          locations={[]}
          canSeeLocations
          canViewInvoices={false}
          onClose={() => undefined}
        />
      </MemoryRouter>,
    );

    const row = screen.getByRole('row', { name: /FOCUS-60CT/ });
    expect(row).toHaveTextContent(/1,200/);
    expect(row).toHaveTextContent(/2\.5(?!0)/);
    expect(row).not.toHaveTextContent(/\.0000/);
  });
});
