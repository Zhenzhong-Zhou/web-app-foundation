import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { OrderReturn, ReturnAuthorizationSummary } from '../api/types.gen';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { ReturnsList } from './returns-list';

/** A return taken with no RMA, and the order's one open RMA. */
const RETURN: OrderReturn = {
  id: 'return-1',
  toLocationId: 'loc-returns',
  returnAuthorizationId: null,
  reason: null,
  note: null,
  createdAt: '2026-10-20T10:00:00.000Z',
  items: [
    {
      sku: 'FOCUS-60CT',
      description: 'Focus 60ct',
      unitOfMeasure: 'each',
      lotCode: null,
      expiresAt: null,
      expiry: null,
      quantity: '1200.0000',
    },
  ],
};

const RMA: ReturnAuthorizationSummary = {
  id: 'rma-12',
  number: 'RMA-000012',
  status: 'open',
  orderId: 'order-1',
  orderNumber: 'SO-000009',
  orderReference: null,
  partnerId: 'harbour',
  partnerName: 'Harbour Health',
  reason: 'Cracked in transit',
  expectsGoods: true,
  quantities: {
    unit: 'each',
    expected: '1200.0000',
    back: '0.0000',
    toCome: '1200.0000',
  },
  allBack: false,
  createdAt: '2026-10-19T18:00:00.000Z',
};

describe('ReturnsList, Link this return to an RMA', () => {
  it('names what came back as the page writes it, 1,200 not 1200.0000 (#160)', async () => {
    server.use(
      http.get('/api/v1/orders/order-1/returns', () =>
        HttpResponse.json([RETURN]),
      ),
      http.get('/api/v1/return-authorizations', () =>
        HttpResponse.json({ entries: [RMA], nextCursor: null }),
      ),
    );
    const user = userEvent.setup();
    renderWithAuth(
      <MemoryRouter>
        <ReturnsList orderId="order-1" refreshKey={0} />
      </MemoryRouter>,
      {
        permissions: [
          'return_authorizations.view',
          'return_authorizations.update',
        ],
      },
    );

    await user.click(
      await screen.findByRole('button', { name: 'Link to RMA' }),
    );

    expect(screen.getByText(/^Received/)).toHaveTextContent(
      /^Received .+: FOCUS-60CT 1,200\. A return is counted against one RMA, once\.$/,
    );
  });
});
