import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type {
  Location,
  StockCodePlaces,
  SupplierReturnDetail,
} from '../api/types.gen';
import { HOLDER_PLACES } from '../test/handlers';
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
  daysWaiting: null,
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
      replacementToCome: null,
      replacement: null,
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
    expect(screen.getByText('To ship back')).toBeVisible();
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
        'Your role does not include changing supplier returns or shipping them back. To do more, ask Demo Owner.',
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Ship back…' }),
    ).not.toBeInTheDocument();
  });

  it('offers To suppliers, its own tab, as the way back from a return that does not exist', async () => {
    server.use(
      http.get('/api/v1/supplier-returns/sr-7', () =>
        HttpResponse.json(
          { statusCode: 404, message: 'No such supplier return' },
          { status: 404 },
        ),
      ),
    );
    renderWithAuth(
      <MemoryRouter initialEntries={['/supplier-returns/sr-7']}>
        <Routes>
          <Route
            path="/supplier-returns/:id"
            element={<SupplierReturnPage />}
          />
        </Routes>
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    expect(
      await screen.findByText('This supplier return doesn’t exist'),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'Go to Returns' })).toHaveAttribute(
      'href',
      '/return-authorizations?tab=suppliers',
    );
  });

  it('says how many days it has waited once sent, as the server counts them', async () => {
    const sentAt = new Date(Date.now() - 12 * 86_400_000).toISOString();
    renderPage(
      {
        ...OPEN,
        status: 'sent',
        shippedAt: sentAt,
        shippedByName: 'Dock',
        daysWaiting: 12,
      },
      ['orders.view'],
    );
    expect(
      await screen.findByText('Waiting for the supplier · 12 days'),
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
    expect(
      within(dialog).getByRole('textbox', { name: 'Note' }),
    ).toHaveAccessibleDescription(
      'The paper prints it, so the supplier reads it.',
    );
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

  it('offers Ship back… to whoever may ship, and a buyer without orders.ship reads whom to ask', async () => {
    server.use(
      http.get('/api/v1/account/membership', () =>
        HttpResponse.json({ whomToAsk: [{ name: 'Demo Owner' }] }),
      ),
    );
    const { unmount } = renderPage(OPEN, ['orders.view', 'orders.ship']);
    expect(
      await screen.findByRole('button', { name: 'Ship back…' }),
    ).toBeVisible();
    unmount();

    renderPage(OPEN, ['orders.view', 'orders.update']);
    expect(
      await screen.findByText(
        'Your role does not include shipping goods back to a supplier. To do more, ask Demo Owner.',
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Ship back…' }),
    ).not.toBeInTheDocument();
  });

  it('says under the amber line why Move… could not open when its pile cannot be read, and offers it again', async () => {
    const user = userEvent.setup();
    renderPage(
      {
        ...OPEN,
        lines: [
          {
            ...OPEN.lines[0]!,
            pickableAt: [
              {
                lotId: 'lot-0402',
                lotCode: 'VC-0402',
                locationId: 'aisle-1a',
                locationName: '1-A',
                locationCode: null,
                locationPath: ['Main', 'Aisle 1'],
                quantity: '4.0000',
              },
            ],
          },
        ],
      },
      ['orders.view', 'stock.view', 'stock.move', 'locations.view'],
    );
    server.use(
      http.get('/api/v1/stock/by-code/v-vitc/places', () =>
        HttpResponse.json(
          { statusCode: 503, message: 'The server is busy.' },
          { status: 503 },
        ),
      ),
      http.get('/api/v1/locations', () => HttpResponse.json([])),
    );

    const move = await screen.findByRole('button', { name: 'Move…' });
    await user.click(move);

    expect(
      await screen.findByText(/^Move could not open: .+ Try Move… again\.$/),
    ).toBeVisible();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() => expect(move).toBeEnabled());
  });

  it('says in amber what can still be picked, and Move… opens Inventory’s Move with the lot and quantity filled, the line read again after', async () => {
    const user = userEvent.setup();
    const AISLE: Location = {
      id: 'aisle-1a',
      type: 'shelf',
      name: '1-A',
      code: null,
      parentId: null,
      isAvailable: true,
      isActive: true,
      holder: null,
      address: null,
    };
    const QUARANTINE: Location = {
      ...AISLE,
      id: 'quarantine',
      name: 'Quarantine',
      isAvailable: false,
    };
    const PICKABLE: SupplierReturnDetail = {
      ...OPEN,
      lines: [
        {
          ...OPEN.lines[0]!,
          pickableAt: [
            {
              lotId: 'lot-0402',
              lotCode: 'VC-0402',
              locationId: 'aisle-1a',
              locationName: '1-A',
              locationCode: null,
              locationPath: ['Main', 'Aisle 1'],
              quantity: '4.0000',
            },
          ],
        },
      ],
    };
    const PLACES: StockCodePlaces = {
      places: [
        {
          locationId: 'aisle-1a',
          locationName: '1-A',
          locationCode: null,
          locationPath: ['Main', 'Aisle 1'],
          isAvailable: true,
          onHand: '4.0000',
          lots: [
            {
              id: 'pile-1',
              variantId: 'v-vitc',
              sku: 'VITC-100',
              productName: 'Vitamin C 500 mg',
              variantName: '100 tablets',
              unitOfMeasure: 'bottle',
              locationId: 'aisle-1a',
              locationName: '1-A',
              locationCode: null,
              lotId: 'lot-0402',
              lotCode: 'VC-0402',
              lotExpiresAt: '2027-06-30',
              lotExpiry: 'date',
              lotIsAssigned: false,
              lotSupplierLot: null,
              lotFormerCode: null,
              quantity: '4.0000',
              emptiedOn: null,
              issuedToRun: null,
              lentOn: [],
            },
          ],
        },
      ],
    };
    const moved: unknown[] = [];
    renderPage(PICKABLE, [
      'orders.view',
      'orders.ship',
      'stock.view',
      'stock.move',
      'locations.view',
    ]);
    server.use(
      http.get('/api/v1/supplier-returns/sr-7', () =>
        HttpResponse.json({ supplierReturn: moved.length ? OPEN : PICKABLE }),
      ),
      http.get('/api/v1/stock/by-code/v-vitc/places', ({ request }) =>
        new URL(request.url).searchParams.get('locationId') === 'aisle-1a'
          ? HttpResponse.json(PLACES)
          : HttpResponse.json({ places: [] }),
      ),
      http.get('/api/v1/locations', () =>
        HttpResponse.json([AISLE, QUARANTINE, ...HOLDER_PLACES]),
      ),
      http.post('/api/v1/stock/movements', async ({ request }) => {
        moved.push(await request.json());
        return HttpResponse.json({}, { status: 201 });
      }),
    );

    const line = await screen.findByText('can still be picked for a sale.', {
      exact: false,
    });
    expect(line.closest('[role="alert"]')).toHaveTextContent(
      '4 of lot VC-0402 can still be picked for a sale. They sit at Main › Aisle 1 › 1-A, a place marked available.',
    );
    await user.click(screen.getByRole('button', { name: 'Move…' }));

    const dialog = await screen.findByRole('dialog', {
      name: 'Move to another location',
    });
    expect(within(dialog).getByText(/lot/)).toHaveTextContent(
      'VITC-100 · lot VC-0402 at 1-A',
    );
    expect(
      within(dialog).getByRole('textbox', { name: 'Quantity' }),
    ).toHaveValue('4.0000');
    await user.click(within(dialog).getByRole('combobox', { name: 'To' }));
    // Never a place that stands for whoever holds goods lent (ADR-099, R1).
    expect(
      screen.queryByRole('option', { name: /Acme Retail|Our own people/ }),
    ).toBeNull();
    await user.click(
      screen.getByRole('option', { name: 'Quarantine (not available)' }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Move' }));

    await waitFor(() => expect(moved).toHaveLength(1));
    expect(moved[0]).toMatchObject({
      variantId: 'v-vitc',
      lotId: 'lot-0402',
      fromLocationId: 'aisle-1a',
      toLocationId: 'quarantine',
      quantity: '4.0000',
      reason: 'transfer',
    });
    await waitFor(() =>
      expect(
        screen.queryByText('can still be picked for a sale.', {
          exact: false,
        }),
      ).not.toBeInTheDocument(),
    );
  });

  it('undoes a ship back under More, asking why, and reads it open again with its ship back struck through', async () => {
    const user = userEvent.setup();
    const SENT: SupplierReturnDetail = {
      ...OPEN,
      status: 'sent',
      carrier: 'Purolator',
      shippedAt: '2026-12-05T18:00:00.000Z',
      daysWaiting: 0,
      shippedByName: 'Dock Hand',
    };
    const sent: unknown[] = [];
    renderPage(SENT, ['orders.view', 'orders.ship']);
    server.use(
      http.get('/api/v1/supplier-returns/sr-7', () =>
        HttpResponse.json({
          supplierReturn: sent.length
            ? {
                ...SENT,
                status: 'open',
                daysWaiting: null,
                undoneAt: '2026-12-06T18:00:00.000Z',
                undoneByName: 'Demo Owner',
                undoReason: 'Recorded a day early',
              }
            : SENT,
        }),
      ),
      http.post(
        '/api/v1/supplier-returns/sr-7/undo-ship-back',
        async ({ request }) => {
          sent.push(await request.json());
          return HttpResponse.json({ supplierReturn: SENT });
        },
      ),
    );

    await user.click(await screen.findByRole('button', { name: 'More' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Undo ship back' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Undo ship back · SR-000007',
    });
    const why = within(dialog).getByRole('textbox', { name: 'Why' });
    await waitFor(() => expect(why).toHaveFocus());
    await user.type(why, 'Recorded a day early');
    await user.click(
      within(dialog).getByRole('button', { name: 'Undo ship back' }),
    );

    await waitFor(() =>
      expect(sent).toEqual([{ reason: 'Recorded a day early' }]),
    );
    expect(await screen.findByText('To ship back')).toBeVisible();
    const struck = screen.getByText(
      /^Shipped back .* by Dock Hand · Purolator$/,
    );
    expect(struck).toHaveStyle({ textDecoration: 'line-through' });
    expect(
      screen.getByText(
        /^Undone .* by Demo Owner: Recorded a day early\. Each lot went back on the shelf it left\.$/,
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'More' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ship back…' })).toBeVisible();
  });

  it('edits a waiting return’s shipment details, for whoever may ship', async () => {
    const user = userEvent.setup();
    const SENT: SupplierReturnDetail = {
      ...OPEN,
      status: 'sent',
      carrier: 'Purolator',
      shippedAt: '2026-12-05T18:00:00.000Z',
      daysWaiting: 0,
      shippedByName: 'Dock Hand',
    };
    const sent: unknown[] = [];
    server.use(
      http.patch(
        '/api/v1/supplier-returns/sr-7/shipment',
        async ({ request }) => {
          sent.push(await request.json());
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );
    renderPage(SENT, ['orders.view', 'orders.ship']);

    await user.click(
      await screen.findByRole('button', { name: 'Edit shipment details' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit shipment details',
    });
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Tracking number' }),
      '3312 8840 119',
    );
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Collected by' }),
      'Sam Lee',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(sent).toEqual([
        {
          carrier: 'Purolator',
          trackingNumber: '3312 8840 119',
          collectedBy: 'Sam Lee',
        },
      ]),
    );
  });
  it('offers Record the supplier’s answer… on a waiting return to whoever may change orders, and a reader who may not reads whom to ask', async () => {
    server.use(
      http.get('/api/v1/account/membership', () =>
        HttpResponse.json({ whomToAsk: [{ name: 'Demo Owner' }] }),
      ),
    );
    const SENT: SupplierReturnDetail = {
      ...OPEN,
      status: 'sent',
      shippedAt: '2026-12-05T18:00:00.000Z',
      daysWaiting: 0,
      shippedByName: 'Dock Hand',
    };
    const { unmount } = renderPage(SENT, [
      'orders.view',
      'orders.update',
      'orders.view_prices',
    ]);
    expect(
      await screen.findByRole('button', {
        name: 'Record the supplier’s answer…',
      }),
    ).toBeVisible();
    unmount();

    renderPage(withoutPrices(SENT), ['orders.view', 'orders.ship']);
    expect(
      await screen.findByText(
        'Your role does not include recording the supplier’s answer. To do more, ask Demo Owner.',
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Record the supplier’s answer…' }),
    ).not.toBeInTheDocument();
  });

  it('adds the supplier’s return number once shipped back, for whoever may change orders, and reads the return again', async () => {
    const user = userEvent.setup();
    const SENT: SupplierReturnDetail = {
      ...OPEN,
      status: 'sent',
      supplierReturnNumber: null,
      shippedAt: '2026-12-05T18:00:00.000Z',
      shippedByName: 'Dock Hand',
      daysWaiting: 0,
    };
    const sent: unknown[] = [];
    renderPage(SENT, ['orders.view', 'orders.update']);
    server.use(
      http.patch('/api/v1/supplier-returns/sr-7', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
      http.get('/api/v1/supplier-returns/sr-7', () =>
        HttpResponse.json({
          supplierReturn: sent.length
            ? { ...SENT, supplierReturnNumber: 'RMA-48213' }
            : SENT,
        }),
      ),
    );

    await user.click(
      await screen.findByRole('button', {
        name: 'Add the supplier’s return number',
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Supplier’s return number · SR-000007',
    });
    await user.type(
      within(dialog).getByLabelText('Supplier’s return number'),
      'RMA-48213',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(sent).toEqual([{ supplierReturnNumber: 'RMA-48213' }]),
    );
    expect(await screen.findByText('RMA-48213')).toBeVisible();
    expect(
      screen.getByRole('button', {
        name: 'Change the supplier’s return number',
      }),
    ).toBeVisible();
  });

  it('offers no Add for the supplier’s return number to a role that may not change orders, nor while open', async () => {
    const SENT: SupplierReturnDetail = {
      ...OPEN,
      status: 'sent',
      supplierReturnNumber: null,
      shippedAt: '2026-12-05T18:00:00.000Z',
      shippedByName: 'Dock Hand',
      daysWaiting: 0,
    };
    const { unmount } = renderPage(SENT, ['orders.view', 'orders.ship']);
    expect(
      await screen.findByRole('heading', { name: 'SR-000007' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /supplier’s return number/ }),
    ).not.toBeInTheDocument();
    unmount();

    renderPage(OPEN, ['orders.view', 'orders.update']);
    expect(
      await screen.findByRole('heading', { name: 'SR-000007' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', {
        name: /^(Add|Change) the supplier’s return number$/,
      }),
    ).not.toBeInTheDocument();
  });

  it('records the answer and reads it closed, the credit with what was expected, how much less and why; Remove the answer asks first and it waits again', async () => {
    const user = userEvent.setup();
    const SENT: SupplierReturnDetail = {
      ...OPEN,
      status: 'sent',
      shippedAt: '2026-12-05T18:00:00.000Z',
      daysWaiting: 0,
      shippedByName: 'Dock Hand',
    };
    const CLOSED: SupplierReturnDetail = {
      ...SENT,
      status: 'closed',
      daysWaiting: null,
      closedAt: '2026-12-17T18:00:00.000Z',
      lines: [{ ...OPEN.lines[0]!, answer: 'credit' }],
      credits: [
        {
          currency: 'CAD',
          kind: 'credit_note',
          reference: 'CN-5531',
          creditDate: '2026-12-17',
          amount: '45.4000',
          expected: '50.40',
          difference: '-5.0000',
          note: 'Restocking fee, 10%',
        },
      ],
    };
    let state: SupplierReturnDetail = SENT;
    const posted: string[] = [];
    renderPage(SENT, ['orders.view', 'orders.update', 'orders.view_prices']);
    server.use(
      http.get('/api/v1/supplier-returns/sr-7', () =>
        HttpResponse.json({ supplierReturn: state }),
      ),
      http.post('/api/v1/supplier-returns/sr-7/answer', () => {
        posted.push('answer');
        state = CLOSED;
        return new HttpResponse(null, { status: 204 });
      }),
      http.post('/api/v1/supplier-returns/sr-7/remove-answer', () => {
        posted.push('remove');
        state = SENT;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await user.click(
      await screen.findByRole('button', {
        name: 'Record the supplier’s answer…',
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Record the supplier’s answer · SR-000007',
    });
    await user.type(
      within(dialog).getByLabelText(/^Amount, before tax/),
      '45.40',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Save the answer' }),
    );

    await waitFor(() => expect(posted).toEqual(['answer']));
    // Focus on its title is row 12's, in the browser.
    expect(await screen.findByText('Closed')).toBeVisible();
    expect(
      screen.getByText('Credit note', { exact: false }).closest('p'),
    ).toHaveTextContent('Credit note CN-5531 · Dec 17, 2026 · CA$45.40');
    expect(
      screen.getByText('CA$50.40 · CA$5.00 less: Restocking fee, 10%'),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Record the supplier’s answer…' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Remove the answer' }),
    );
    const asked = await screen.findByRole('dialog', {
      name: 'Remove the answer to SR-000007?',
    });
    expect(asked).toHaveTextContent(
      'Each line’s answer and how the credit came are removed. It waits for Pacific Extracts again, and its ship back can be undone.',
    );
    await user.click(
      within(asked).getByRole('button', { name: 'Remove the answer' }),
    );

    await waitFor(() => expect(posted).toEqual(['answer', 'remove']));
    expect(
      await screen.findByText(/^Waiting for the supplier · /),
    ).toBeVisible();
    expect(
      await screen.findByRole('button', {
        name: 'Record the supplier’s answer…',
      }),
    ).toBeVisible();
  });

  it('reads a closed return’s credit by how it came, its reference and its date alone for a reader without prices', async () => {
    const CLOSED: SupplierReturnDetail = {
      ...OPEN,
      status: 'closed',
      shippedAt: '2026-12-05T18:00:00.000Z',
      shippedByName: 'Dock Hand',
      closedAt: '2026-12-17T18:00:00.000Z',
      lines: [{ ...OPEN.lines[0]!, answer: 'credit' }],
      credits: [
        {
          currency: 'CAD',
          kind: 'credit_note',
          reference: 'CN-5531',
          creditDate: '2026-12-17',
        },
      ],
    };
    renderPage(withoutPrices(CLOSED), ['orders.view']);

    const credit = await screen.findByText('Credit note', { exact: false });
    expect(credit.closest('p')).toHaveTextContent(
      /^Credit note CN-5531 · Dec 17, 2026$/,
    );
    expect(screen.queryByText(/CA\$/)).not.toBeInTheDocument();
    expect(screen.queryByText('Expected')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'More' }),
    ).not.toBeInTheDocument();
  });

  describe('a line answered otherwise than its purchase expects (S19a)', () => {
    /**
     * Closed, its one line asking for this and answered that, and where it
     * stands against its purchase as the server sends it.
     */
    function closed(
      answerWanted: 'credit' | 'replace',
      answer: 'credit' | 'replace' | 'none',
      replacementToCome: string | null,
      replacement: 'waiting' | 'unexpected' | null,
    ): SupplierReturnDetail {
      return {
        ...OPEN,
        status: 'closed',
        shippedAt: '2026-12-05T18:00:00.000Z',
        shippedByName: 'Dock Hand',
        closedAt: '2026-12-17T18:00:00.000Z',
        lines: [
          {
            ...OPEN.lines[0]!,
            answerWanted,
            answer,
            replacementToCome,
            replacement,
          },
        ],
        credits: [],
      };
    }

    const STILL =
      'PO-000031 still expects 4 to replace these. If none will come, Close short on the purchase’s line ends the wait.';

    it('says in amber, while the server sends what is to come, how many the purchase still expects, with a link to it, to a reader without orders.update too', async () => {
      renderPage(
        withoutPrices(closed('replace', 'credit', '4.0000', 'waiting')),
        ['orders.view'],
      );

      const amber = (await screen.findAllByRole('alert')).find((alert) =>
        alert.textContent?.includes('still expects'),
      );
      expect(amber).toHaveTextContent(STILL);
      expect(
        within(amber!).getByRole('link', { name: 'PO-000031' }),
      ).toHaveAttribute('href', '/orders/po-31');
    });

    it('says it for Nothing too, to whoever may change orders', async () => {
      renderPage(closed('replace', 'none', '4.0000', 'waiting'), [
        'orders.view',
        'orders.update',
        'orders.view_prices',
      ]);

      expect(
        await screen.findByText('still expects', { exact: false }),
      ).toBeVisible();
    });

    it('draws no amber line once the server sends none, the line closed short or its replacement received', async () => {
      renderPage(closed('replace', 'credit', null, null), ['orders.view']);
      expect(
        await screen.findByRole('heading', { name: 'SR-000007' }),
      ).toBeVisible();
      expect(screen.queryByText(/still expects/)).not.toBeInTheDocument();
    });

    it('draws none where the answer is Replace, as asked', async () => {
      renderPage(closed('replace', 'replace', '4.0000', null), ['orders.view']);
      expect(
        await screen.findByRole('heading', { name: 'SR-000007' }),
      ).toBeVisible();
      expect(screen.queryByText(/still expects/)).not.toBeInTheDocument();
      expect(screen.queryByText(/doesn’t expect/)).not.toBeInTheDocument();
    });

    it('says how a replacement its purchase does not expect is received, a line that asked for Credit answered Replace', async () => {
      renderPage(closed('credit', 'replace', null, 'unexpected'), [
        'orders.view',
      ]);

      const line = await screen.findByText(/doesn’t expect this replacement/);
      expect(line).toHaveTextContent(
        'PO-000031 doesn’t expect this replacement. Receive it with Receive stock on Inventory, Not on an order, from Pacific Extracts.',
      );
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });
});
