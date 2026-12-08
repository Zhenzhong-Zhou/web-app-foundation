import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { orderLine } from '../test/factories';
import { renderWithAuth } from '../test/render-with-auth';
import { CloseLineDialog } from './close-line-dialog';

describe('CloseLineDialog', () => {
  it('says what is received as the page writes it, 1,200 not 1200.0000 (#160)', () => {
    renderWithAuth(
      <CloseLineDialog
        open
        orderId="order-1"
        line={orderLine({
          sku: 'FOCUS-60CT',
          quantityOrdered: '1500.5000',
          quantityFulfilled: '1200.0000',
        })}
        onClose={() => undefined}
        onClosed={() => undefined}
      />,
    );

    expect(screen.getByText(/received\./)).toHaveTextContent(
      /^FOCUS-60CT: 1,200 of 1,500\.5 received\.$/,
    );
  });
});
