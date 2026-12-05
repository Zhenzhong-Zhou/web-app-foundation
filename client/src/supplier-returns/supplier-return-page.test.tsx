import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { SupplierReturnDetail } from '../api/types.gen';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { SupplierReturnPage } from './supplier-return-page';

const OPEN: SupplierReturnDetail = {
  id: 'sr-7',
  number: 'SR-000007',
  status: 'open',
  partnerId: 'pacific',
  partnerName: 'Pacific Extracts',
  orderId: 'po-31',
  orderNumber: 'PO-000031',
  supplierReturnNumber: 'PX-RMA-8821',
  note: null,
  raisedByName: 'Demo Owner',
  createdAt: '2026-12-04T18:00:00.000Z',
  closedAt: null,
  cancelledAt: null,
  carrier: null,
  trackingNumber: null,
  collectedBy: null,
  shippedAt: null,
  shippedByName: null,
  undoneAt: null,
  undoneByName: null,
  undoReason: null,
  lines: [
    {
      id: 'srl-1',
      orderLineId: 'line-vitc',
      variantId: 'v-vitc',
      productId: 'p-vitc',
      sku: 'VITC-100',
      description: 'Vitamin C 500 mg, 100 tablets',
      quantity: '12.0000',
      reason: 'damaged',
      answerWanted: 'credit',
      answer: null,
      unitPrice: '4.2000',
      currency: 'CAD',
      amount: '50.40',
      lots: [
        {
          lotId: 'lot-0402',
          code: 'VC-0402',
          supplierLot: 'L2611-A',
          expiresAt: '2027-06-30',
          quantity: '12.0000',
        },
      ],
      pickable: '0.0000',
      pickableAt: [],
    },
  ],
  creditExpected: [{ currency: 'CAD', amount: '50.40' }],
  valueLeft: null,
  difference: null,
  credits: [],
};

/** As the server sends it to a reader without orders.view_prices. */
function withoutPrices(detail: SupplierReturnDetail): SupplierReturnDetail {
  const left = { ...detail };
  delete left.creditExpected;
  delete left.valueLeft;
  delete left.difference;
  return {
    ...left,
    lines: detail.lines.map((line) => {
      const kept = { ...line };
      delete kept.unitPrice;
      delete kept.currency;
      delete kept.amount;
      return kept;
    }),
  };
}

function renderPage(detail: SupplierReturnDetail, permissions: string[]) {
  server.use(
    http.get('/api/v1/supplier-returns/sr-7', () =>
      HttpResponse.json({ supplierReturn: detail }),
    ),
  );
  return renderWithAuth(
    <MemoryRouter initialEntries={['/supplier-returns/sr-7']}>
      <Routes>
        <Route path="/supplier-returns/:id" element={<SupplierReturnPage />} />
      </Routes>
    </MemoryRouter>,
    { permissions },
  );
}

describe('SupplierReturnPage', () => {
  it('reads its lines with each lot a link, and the money to whoever may see prices', async () => {
    renderPage(OPEN, ['orders.view', 'orders.update', 'orders.view_prices']);

    expect(
      await screen.findByRole('heading', { name: 'SR-000007' }),
    ).toBeVisible();
    expect(screen.getByText('Open')).toBeVisible();
    expect(screen.getByRole('link', { name: 'VC-0402' })).toHaveAttribute(
      'href',
      '/lots/lot-0402',
    );
    expect(screen.getByText('Damaged')).toBeVisible();
    expect(screen.getByText('Credit expected, before tax')).toBeVisible();
    expect(screen.getAllByText('CA$50.40')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Edit' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Cancel return' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Print' })).toHaveAttribute(
      'href',
      expect.stringContaining('/api/v1/supplier-returns/sr-7/pdf'),
    );
  });

  it('draws no money and no change for a reader with orders.view alone, and says whom to ask', async () => {
    server.use(
      http.get('/api/v1/account/membership', () =>
        HttpResponse.json({ whomToAsk: [{ name: 'Demo Owner' }] }),
      ),
    );
    renderPage(withoutPrices(OPEN), ['orders.view']);

    expect(
      await screen.findByRole('heading', { name: 'SR-000007' }),
    ).toBeVisible();
    expect(
      screen.queryByText('Credit expected, before tax'),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('CA$50.40')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        'Your role does not include changing supplier returns. To do more, ask Demo Owner.',
      ),
    ).toBeVisible();
  });

  it('says how many days it has waited once sent', async () => {
    const sentAt = new Date(Date.now() - 12 * 86_400_000).toISOString();
    renderPage(
      { ...OPEN, status: 'sent', shippedAt: sentAt, shippedByName: 'Dock' },
      ['orders.view'],
    );
    expect(
      await screen.findByText('Sent, waiting for the supplier · 12 days'),
    ).toBeVisible();
  });

  it('asks before cancelling, and reads the return again after', async () => {
    const user = userEvent.setup();
    let cancelled = 0;
    renderPage(OPEN, ['orders.view', 'orders.update']);
    server.use(
      http.post('/api/v1/supplier-returns/sr-7/cancel', () => {
        cancelled += 1;
        return new HttpResponse(null, { status: 204 });
      }),
      http.get('/api/v1/supplier-returns/sr-7', () =>
        HttpResponse.json({
          supplierReturn: cancelled
            ? { ...OPEN, status: 'cancelled', cancelledAt: OPEN.createdAt }
            : OPEN,
        }),
      ),
    );

    await user.click(
      await screen.findByRole('button', { name: 'Cancel return' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Cancel SR-000007?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel it' }));

    await waitFor(() => expect(cancelled).toBe(1));
    expect(await screen.findByText('Cancelled')).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Cancel return' }),
    ).not.toBeInTheDocument();
  });

  it('edits the lines it has, an emptied one taken off, and its numbers', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.patch('/api/v1/supplier-returns/sr-7', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage(OPEN, ['orders.view', 'orders.update']);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit SR-000007',
    });
    const quantity = within(dialog).getByLabelText('Return from lot VC-0402');
    await waitFor(() => expect(quantity).toHaveFocus());
    await user.clear(quantity);
    await user.type(quantity, '6');
    await user.clear(within(dialog).getByLabelText('Supplier’s return number'));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      supplierReturnNumber: '',
      note: '',
      lines: [
        {
          variantId: 'v-vitc',
          lots: [{ lotId: 'lot-0402', quantity: '6' }],
          reason: 'damaged',
          answerWanted: 'credit',
        },
      ],
    });
  });
});
