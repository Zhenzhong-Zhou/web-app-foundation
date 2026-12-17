import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type {
  OrderDetail,
  OrderReceipt,
  PickList,
  ShipFromPlace,
  SupplierReturnSummary,
} from '../api/types.gen';
import { setOrganizationTimeZone } from '../lib/time-zone';
import { orderLine } from '../test/factories';
import { apiError, HOLDER_PLACES, LOCATIONS } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { OrderDetailPage } from './order-detail-page';

/**
 * Which control a line offers, and when.
 *
 * Five statuses times five actions, each gated on the order's status, the
 * line's own state, and a permission. The server enforces all of it (ADR-033,
 * ADR-034) and refuses with a 409 — this covers the other half, which is not
 * offering a button that always fails.
 *
 * Reaching these in the browser suite would mean raising, confirming,
 * receiving against and closing a real order per case.
 */

const ALL = ['orders.view', 'orders.create', 'orders.update', 'orders.receive'];

function order(over: Partial<OrderDetail> = {}): OrderDetail {
  return {
    id: 'order-1',
    number: 'PO-000001',
    partnerId: 'partner-1',
    partnerName: 'Acme Supplies',
    direction: 'purchase',
    status: 'draft',
    reference: null,
    expectedAt: null,
    note: null,
    pickingNote: null,
    duplicatedFromId: null,
    reportedFrom: null,
    returnToStore: null,
    deliverTo: null,
    fullyFulfilled: false,
    fulfillment: null,
    isSample: false,
    totals: [],
    totalsComplete: false,
    money: null,
    unsettledReturns: 0,
    counts: { shipments: 0, voidedShipments: 0, returns: 0, documents: 0 },
    quantities: null,
    documents: null,
    lines: [orderLine()],
    ...over,
  };
}

function serve(detail: OrderDetail) {
  server.use(
    http.get('/api/v1/orders/:id', () => HttpResponse.json(detail)),
    http.get('/api/v1/products/variants', () => HttpResponse.json([])),
    http.get('/api/v1/locations', () => HttpResponse.json([])),
  );
}

/** The order page, at its Shipments tab: where invoices and voids are. */
const SHIPMENTS_TAB = '/orders/order-1?tab=shipments';

function renderPage(permissions = ALL, entry = '/orders/order-1') {
  return renderWithAuth(
    <MemoryRouter initialEntries={[entry]}>
      <Routes>
        <Route path="/orders/:id" element={<OrderDetailPage />} />
      </Routes>
    </MemoryRouter>,
    { permissions },
  );
}

/** The row for a SKU, so an assertion cannot match a control on another. */
async function rowFor(sku: string) {
  return (await screen.findByText(sku)).closest('tr')!;
}

/**
 * Everything a row offers (ADR-055): its own buttons, and the entries of its
 * ⋮ menu, opened and closed again. Names, so an assertion reads like the
 * screen rather than like the markup.
 */
async function actionsOf(sku: string): Promise<string[]> {
  const row = within(await rowFor(sku));
  const menu = row.queryByRole('button', { name: `Actions for ${sku}` });
  const buttons = row
    .queryAllByRole('button')
    .filter((button) => button !== menu)
    .map((button) => button.textContent ?? '');

  if (!menu) return buttons;

  await userEvent.click(menu);
  const entries = screen
    .getAllByRole('menuitem')
    .map((item) => item.textContent ?? '');
  await userEvent.keyboard('{Escape}');

  return [...buttons, ...entries];
}

/** Opens a row's ⋮ menu and chooses an entry. */
async function chooseFrom(sku: string, action: string) {
  const row = within(await rowFor(sku));
  await userEvent.click(
    row.getByRole('button', { name: `Actions for ${sku}` }),
  );
  await userEvent.click(screen.getByRole('menuitem', { name: action }));
}

describe('OrderDetailPage lines', () => {
  /**
   * The SKU means something to whoever set up the catalogue; the name is
   * what a person packing or answering a customer reads. Both, side by side,
   * as the packing slip shows them.
   */
  // ADR-099, amended, R9 and R11: a sale a store's report made names its
  // consignment record, a link back to it; no Pick list, being shipped.
  it('names the consignment record a sale was reported from, a link to it', async () => {
    serve(
      order({
        number: 'SO-000013',
        direction: 'sale',
        status: 'confirmed',
        reportedFrom: {
          lentRecordId: 'record-3',
          number: 'CSG-000003',
          kind: 'consignment',
        },
      }),
    );
    renderPage();

    expect(
      await screen.findByText(/reported sold from consignment record/),
    ).toHaveTextContent('reported sold from consignment record CSG-000003');
    expect(screen.getByRole('link', { name: 'CSG-000003' })).toHaveAttribute(
      'href',
      '/lent-records/record-3',
    );
  });

  // CQ6a: a sale a loan's partner bought names its lent record.
  it('names the lent record a sale a loan’s partner bought was reported from', async () => {
    serve(
      order({
        number: 'SO-000014',
        direction: 'sale',
        status: 'confirmed',
        reportedFrom: {
          lentRecordId: 'record-4',
          number: 'LN-000004',
          kind: 'loan',
        },
      }),
    );
    renderPage();

    expect(
      await screen.findByText(/reported sold from lent record/),
    ).toHaveTextContent('reported sold from lent record LN-000004');
    expect(screen.getByRole('link', { name: 'LN-000004' })).toHaveAttribute(
      'href',
      '/lent-records/record-4',
    );
  });

  it('names the item beside its SKU', async () => {
    serve(order({ lines: [orderLine({ description: 'Focus (60ct)' })] }));
    renderPage();

    const row = within(await rowFor('WIDGET-1'));
    expect(row.getByText('Focus (60ct)')).toBeInTheDocument();
  });

  describe('on a draft', () => {
    it('offers add, edit and remove, but not receive or close', async () => {
      serve(
        order({
          lines: [orderLine(), orderLine({ id: 'line-2', sku: 'WIDGET-2' })],
        }),
      );
      renderPage();

      expect(
        await screen.findByRole('button', { name: 'Add item' }),
      ).toBeInTheDocument();

      const actions = await actionsOf('WIDGET-1');
      expect(actions).toContain('Edit');
      expect(actions).toContain('Remove WIDGET-1');

      // Nothing can be received against a draft, and a draft has promised
      // nothing to close short (ADR-033).
      expect(actions).not.toContain('Receive');
      expect(actions).not.toContain('Close short');
    });

    /**
     * An order with no lines is a document that orders nothing (ADR-027), so
     * the control is absent rather than disabled — the server refuses it too.
     */
    it('hides remove when there is only one line', async () => {
      serve(order());
      renderPage();

      expect(await actionsOf('WIDGET-1')).not.toContain('Remove WIDGET-1');
    });
  });

  describe('on a confirmed order', () => {
    const confirmed = { status: 'confirmed' as const };

    it('offers receive, edit and close short', async () => {
      serve(order(confirmed));
      renderPage();

      // Receive on the row, named for it, the corrections in its menu.
      const row = within(await rowFor('WIDGET-1'));
      expect(
        row.getByRole('button', { name: 'Receive WIDGET-1' }),
      ).toBeInTheDocument();
      expect(await actionsOf('WIDGET-1')).toEqual(
        expect.arrayContaining(['Receive', 'Edit', 'Close short']),
      );
    });

    /**
     * Two lines, two buttons that both said Receive, told apart only by
     * the ⋮ beside each (#706): each now names its line, the word shown
     * first, so a screen reader and voice control reach the right one.
     */
    it('names each line’s Receive for its line', async () => {
      serve(
        order({
          ...confirmed,
          lines: [orderLine(), orderLine({ id: 'line-2', sku: 'WIDGET-2' })],
        }),
      );
      renderPage();

      const first = within(await rowFor('WIDGET-1'));
      const second = within(await rowFor('WIDGET-2'));
      expect(
        first.getByRole('button', { name: 'Receive WIDGET-1' }),
      ).toHaveTextContent('Receive');
      expect(
        second.getByRole('button', { name: 'Receive WIDGET-2' }),
      ).toHaveTextContent('Receive');
    });

    /**
     * Each figure says what it counts (#706), kilograms beside bottles on
     * one order, and Kept is the server's, received less shipped back
     * (#25), never worked out here.
     */
    it('draws no Returned or Kept on a purchase nothing went back from', async () => {
      serve(
        order({
          ...confirmed,
          lines: [
            orderLine({
              quantityOrdered: '48.0000',
              quantityFulfilled: '30.0000',
              quantityKept: '30.0000',
              quantityOutstanding: '18.0000',
            }),
          ],
        }),
      );
      renderPage();

      const table = (await rowFor('WIDGET-1')).closest('table')!;
      const headers = within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent);
      expect(headers).not.toContain('Returned');
      expect(headers).not.toContain('Kept after returns');
    });

    it('writes each line’s figures with its unit, Kept as the server sends it', async () => {
      serve(
        order({
          ...confirmed,
          lines: [
            orderLine({
              quantityOrdered: '48.0000',
              quantityFulfilled: '30.0000',
              quantityReturned: '6.0000',
              quantityKept: '24.0000',
              quantityOutstanding: '18.0000',
            }),
            orderLine({
              id: 'line-2',
              unitOfMeasure: 'kg',
              quantityOrdered: '5.0000',
              quantityFulfilled: '2.5000',
              quantityKept: '2.5000',
              quantityOutstanding: '2.5000',
            }),
          ],
        }),
      );
      renderPage();

      const row = await rowFor('WIDGET-1');
      const table = row.closest('table')!;
      const headers = within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent);
      expect(headers.slice(2, 7)).toEqual([
        'Ordered',
        'Received',
        'Returned',
        'Kept after returns',
        'Outstanding',
      ]);
      const figures = (tr: HTMLElement) =>
        within(tr)
          .getAllByRole('cell')
          .slice(2, 7)
          .map((cell) => cell.textContent);
      expect(figures(row)).toEqual([
        '48 each',
        '30 each',
        '6 each',
        '24 each',
        '18 each',
      ]);
      expect(figures(await rowFor('WIDGET-2'))).toEqual([
        '5 kg',
        '2.5 kg',
        '0 kg',
        '2.5 kg',
        '2.5 kg',
      ]);
    });

    it('does not offer add or remove', async () => {
      serve(
        order({
          ...confirmed,
          lines: [orderLine(), orderLine({ id: 'line-2', sku: 'WIDGET-2' })],
        }),
      );
      renderPage();

      // Adding is a new agreement and removing is a partial cancellation —
      // neither is a correction (ADR-033).
      expect(await actionsOf('WIDGET-1')).toContain('Close short');

      expect(
        screen.queryByRole('button', { name: 'Add item' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /^Remove/ }),
      ).not.toBeInTheDocument();
    });

    // The server refuses both once anything has come (#241).
    it('offers no edit or list price once anything is received', async () => {
      serve(
        order({
          ...confirmed,
          lines: [
            orderLine({
              quantityFulfilled: '1.0000',
              quantityOutstanding: '39.0000',
            }),
          ],
        }),
      );
      renderPage();

      const actions = await actionsOf('WIDGET-1');
      expect(actions).toEqual(
        expect.arrayContaining(['Receive', 'Close short']),
      );
      expect(actions).not.toContain('Edit');
      expect(actions).not.toContain('Use list price');
    });

    it('offers nothing on a line that is already complete', async () => {
      serve(
        order({
          ...confirmed,
          lines: [
            orderLine({
              quantityFulfilled: '40.0000',
              quantityOutstanding: '0.0000',
              quantityReturned: '0.0000',
              isComplete: true,
            }),
          ],
        }),
      );
      renderPage();

      const actions = await actionsOf('WIDGET-1');
      expect(actions).not.toContain('Receive');
      expect(actions).not.toContain('Close short');
    });
  });

  describe('a line closed short', () => {
    const closed = order({
      status: 'confirmed',
      fullyFulfilled: true,
      lines: [
        orderLine({
          quantityFulfilled: '10.0000',
          quantityOutstanding: '0.0000',
          quantityReturned: '0.0000',
          isComplete: true,
          isClosedShort: true,
          closedReason: 'Supplier discontinued the item',
        }),
      ],
    });

    /**
     * The quantities stay true: 40 was ordered and 10 came. Reducing the
     * ordered amount would make a short delivery indistinguishable from an
     * accurate one (ADR-034).
     */
    it('keeps the ordered and received quantities visible', async () => {
      serve(closed);
      renderPage();

      // Without padding zeros, as quantities read (ADR-055), each with
      // its unit (#706).
      const row = within(await rowFor('WIDGET-1'));
      expect(row.getByText('40 each')).toBeInTheDocument();
      expect(row.getByText('10 each')).toBeInTheDocument();
    });

    it('shows that it is closed instead of an outstanding quantity', async () => {
      serve(closed);
      renderPage();

      const row = within(await rowFor('WIDGET-1'));
      expect(row.getByText('Closed short')).toBeInTheDocument();
    });

    it('offers reopen, and no longer receive', async () => {
      serve(closed);
      renderPage();

      const actions = await actionsOf('WIDGET-1');
      expect(actions).toContain('Reopen');
      // The server refuses a receipt until it is reopened, so the reversal is
      // deliberate rather than implied by a delivery (ADR-034).
      expect(actions).not.toContain('Receive');
    });
  });

  describe('permissions and refusals', () => {
    it('offers a viewer nothing but the figures', async () => {
      serve(
        order({
          status: 'confirmed',
          lines: [
            orderLine({
              quantityFulfilled: '5.0000',
              quantityOutstanding: '35.0000',
              quantityReturned: '0.0000',
            }),
          ],
        }),
      );
      renderPage(['orders.view']);

      const row = within(await rowFor('WIDGET-1'));
      expect(row.getByText('35 each')).toBeInTheDocument();
      expect(await actionsOf('WIDGET-1')).toEqual([]);
    });

    it('can receive without being able to amend', async () => {
      serve(order({ status: 'confirmed' }));
      renderPage(['orders.view', 'orders.receive']);

      const actions = await actionsOf('WIDGET-1');
      expect(actions).toContain('Receive');
      expect(actions).not.toContain('Edit');
    });

    /**
     * Refusals the client cannot predict have to render. The page hides what
     * is always wrong; the server refuses what depends on state it owns.
     */
    it('surfaces a refusal from the server', async () => {
      serve(
        order({
          status: 'confirmed',
          lines: [
            orderLine({ isClosedShort: true, closedReason: 'Discontinued' }),
          ],
        }),
      );
      server.use(
        http.post('/api/v1/orders/:id/lines/:lineId/reopen', () =>
          apiError(409, 'That line is not closed'),
        ),
      );

      renderPage();

      await chooseFrom('WIDGET-1', 'Reopen');

      expect(
        await screen.findByText('That line is not closed'),
      ).toBeInTheDocument();
    });

    it('shows a price in its own currency and a total per currency', async () => {
      serve(
        order({
          totals: [{ currency: 'CAD', amount: '50.00000000' }],
          totalsComplete: true,
          lines: [
            orderLine({
              unitPrice: '1.2500',
              currency: 'CAD',
              lineTotal: '50.00000000',
            }),
          ],
        }),
      );
      renderPage();

      const row = within(await rowFor('WIDGET-1'));
      // Intl rounds at display and picks the symbol for the locale — CA$ here,
      // $ elsewhere. The assertion is about rounding, so it matches the digits
      // and leaves the prefix to Intl (ADR-035).
      expect(row.getByText(/1\.25$/)).toBeInTheDocument();
      expect(row.getByText(/50\.00$/)).toBeInTheDocument();
    });

    it('says so rather than showing a partial total', async () => {
      serve(
        order({
          totals: [{ currency: 'CAD', amount: '20.00000000' }],
          totalsComplete: false,
          lines: [
            orderLine({
              unitPrice: '2.0000',
              currency: 'CAD',
              lineTotal: '20.00000000',
            }),
            orderLine({ id: 'line-2' }),
          ],
        }),
      );
      renderPage();

      // A subtotal that quietly excludes a line is the number somebody
      // reconciles against (ADR-035).
      expect(await screen.findByText(/not the full total/)).toBeInTheDocument();
    });
  });

  describe('closing and invoicing', () => {
    const SALE_PERMISSIONS = [
      ...ALL,
      'orders.ship',
      'invoices.view',
      'invoices.create',
    ];

    const shipment = {
      id: 'shipment-1',
      fromLocationId: 'location-1',
      carrier: null,
      trackingNumber: null,
      note: null,
      voidedAt: null,
      voidReason: null,
      createdAt: '2026-09-25T17:00:00.000Z',
      items: [],
    };

    function invoice(over: Record<string, unknown> = {}) {
      return {
        id: 'invoice-1',
        number: 'INV-000001',
        status: 'issued',
        orderId: 'order-1',
        shipmentId: 'shipment-1',
        partnerId: 'partner-1',
        partnerName: 'Acme Supplies',
        currency: 'CAD',
        invoiceDate: '2026-09-25',
        dueDate: null,
        total: '78.7500',
        createdAt: '2026-09-25T17:05:00.000Z',
        ...over,
      };
    }

    /** A confirmed sale with one shipment, and whatever invoices it has. */
    function serveSale(
      invoices: ReturnType<typeof invoice>[] = [],
      over: Partial<OrderDetail> = {},
    ) {
      serve(order({ direction: 'sale', status: 'confirmed', ...over }));
      server.use(
        http.get('/api/v1/orders/:id/shipments', () =>
          HttpResponse.json([shipment]),
        ),
        http.get('/api/v1/orders/:id/returns', () => HttpResponse.json([])),
        http.get('/api/v1/invoices', () =>
          HttpResponse.json({ entries: invoices, nextCursor: null }),
        ),
      );
    }

    /**
     * "Mark received" and "Mark shipped" read as the act of receiving or
     * shipping, which have their own buttons (#24). Closing says only that
     * nothing more is coming, in either direction.
     */
    /**
     * One filled button, the act the order waits for (conventions.md,
     * Responsive layout; #158): while goods are due, Close order is
     * outlined, and Ship is the filled one where it shows; once nothing
     * is left, Close order is filled.
     */
    describe('Close order, filled once nothing is left', () => {
      const due = { status: 'confirmed' as const };
      const done = {
        status: 'confirmed' as const,
        fullyFulfilled: true,
        lines: [
          orderLine({
            quantityFulfilled: '40.0000',
            quantityOutstanding: '0.0000',
            isComplete: true,
          }),
        ],
      };
      const closeOrder = () =>
        screen.findByRole('button', { name: 'Close order' });

      it('is outlined on a purchase with goods still to come', async () => {
        serve(order(due));
        renderPage();

        expect(await closeOrder()).toHaveClass('MuiButton-outlined');
      });

      it('is filled on a purchase received in full', async () => {
        serve(order(done));
        renderPage();

        // The close line's, the page's main act once nothing is due (113a),
        // filled by the theme's default variant, which this render lacks.
        expect(await closeOrder()).not.toHaveClass('MuiButton-outlined');
      });

      it('is outlined on a sale still to ship, under a filled Ship', async () => {
        serveSale([], due);
        renderPage(SALE_PERMISSIONS);

        expect(await closeOrder()).toHaveClass('MuiButton-outlined');
        // Filled by the theme's default variant, which this render lacks.
        expect(screen.getByRole('button', { name: 'Ship' })).not.toHaveClass(
          'MuiButton-outlined',
        );
      });

      // ADR-097's states: Not allowed. Where Ship would be, for a role
      // that may not ship, one line saying so and whom to ask.
      it('says, in Ship’s place, that the role does not include shipping, and whom to ask', async () => {
        serveSale([], due);
        server.use(
          http.get('/api/v1/account/membership', () =>
            HttpResponse.json({ whomToAsk: [{ name: 'Demo Owner' }] }),
          ),
        );
        renderPage(ALL);

        expect(
          await screen.findByText(
            'Your role does not include shipping. To do more, ask Demo Owner.',
          ),
        ).toBeInTheDocument();
        expect(
          screen.queryByRole('button', { name: 'Ship' }),
        ).not.toBeInTheDocument();
      });

      it('is filled on a sale shipped in full', async () => {
        serveSale([], done);
        renderPage(SALE_PERMISSIONS);

        // The close line's, the page's main act once nothing is due (113a),
        // filled by the theme's default variant, which this render lacks.
        expect(await closeOrder()).not.toHaveClass('MuiButton-outlined');
        expect(
          screen.queryByRole('button', { name: 'Ship' }),
        ).not.toBeInTheDocument();
      });
    });

    it('calls closing "Close order"', async () => {
      serve(order({ status: 'confirmed' }));
      renderPage();

      expect(
        await screen.findByRole('button', { name: 'Close order' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: /^Mark/ }),
      ).not.toBeInTheDocument();
    });

    it('offers an invoice for a shipment that has none', async () => {
      serveSale();
      renderPage(SALE_PERMISSIONS, SHIPMENTS_TAB);

      expect(
        await screen.findByRole('button', { name: 'Create invoice' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Void' })).toBeInTheDocument();
    });

    /**
     * The carrier and tracking number after Ship (ADR-097, S15a): on each
     * shipment that stands, for whoever may ship; a voided one keeps them,
     * and the server refuses it, so it offers none.
     */
    it('offers Edit shipment details on a shipment that stands, for whoever may ship, and none on a voided one', async () => {
      serveSale();
      server.use(
        http.get('/api/v1/orders/:id/shipments', () =>
          HttpResponse.json([
            { ...shipment, carrier: 'Purolator' },
            {
              ...shipment,
              id: 'shipment-2',
              carrier: 'Canpar',
              voidedAt: '2026-09-25T17:00:00.000Z',
              voidReason: 'Packed the wrong box',
            },
          ]),
        ),
      );
      const { unmount } = renderPage(SALE_PERMISSIONS, SHIPMENTS_TAB);

      expect(
        await screen.findAllByRole('button', { name: 'Edit shipment details' }),
      ).toHaveLength(1);
      unmount();

      renderPage(
        SALE_PERMISSIONS.filter((key) => key !== 'orders.ship'),
        SHIPMENTS_TAB,
      );
      expect(
        await screen.findByRole('heading', { level: 3, name: /Purolator/ }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Edit shipment details' }),
      ).not.toBeInTheDocument();
    });

    /**
     * Each shipment is a part of the tab, so its header is a heading one
     * level under the tab's, not the h6 its look would make it (#171).
     */
    it('heads each shipment with an h3 under the tab’s h2', async () => {
      serveSale();
      server.use(
        http.get('/api/v1/orders/:id/shipments', () =>
          HttpResponse.json([
            { ...shipment, carrier: 'Purolator' },
            { ...shipment, id: 'shipment-2', carrier: 'Canpar' },
          ]),
        ),
      );
      renderPage(SALE_PERMISSIONS, SHIPMENTS_TAB);

      expect(
        await screen.findByRole('heading', { level: 2, name: 'Shipments' }),
      ).toBeInTheDocument();
      for (const carrier of [/Purolator/, /Canpar/]) {
        expect(
          screen.getByRole('heading', { level: 3, name: carrier }),
        ).toBeInTheDocument();
      }
    });

    /**
     * The code on the boxes (#696): a shipment made before its lot's code
     * was corrected says it under the lot, as Who received it does
     * (ADR-094 amended, E3a); one made after says nothing.
     */
    it('says “shipped as” under a lot whose code was corrected after the shipment, and nothing on one after', async () => {
      const item = (over: Record<string, unknown>) => ({
        sku: 'FOCUS-60CT',
        description: 'Focus 60ct',
        unitOfMeasure: 'ea',
        lotCode: 'ASH-0601',
        expiresAt: null,
        expiry: 'none',
        quantity: '40.0000',
        shelves: [],
        lotCodeThen: null,
        ...over,
      });
      serveSale();
      server.use(
        http.get('/api/v1/orders/:id/shipments', () =>
          HttpResponse.json([
            {
              ...shipment,
              id: 'shipment-2',
              carrier: 'Canpar',
              items: [item({ quantity: '20.0000' })],
            },
            {
              ...shipment,
              carrier: 'Purolator',
              items: [item({ lotCodeThen: 'ASH-06O1' })],
            },
          ]),
        ),
      );
      renderPage(SALE_PERMISSIONS, SHIPMENTS_TAB);

      const lots = await screen.findAllByRole('link', { name: 'ASH-0601' });
      expect(lots.map((link) => link.closest('td')?.textContent)).toEqual([
        'ASH-0601',
        'ASH-0601shipped as ASH-06O1',
      ]);
    });

    /**
     * The packing slip's two links say the app's language, as every
     * document's do, for the page a refused PDF answers with (ADR-071,
     * amended for #526).
     */
    it('links each shipment to its packing slip, to print and to download, saying the app’s language', async () => {
      serveSale();
      renderPage(SALE_PERMISSIONS, SHIPMENTS_TAB);

      const slip = await screen.findByRole('link', { name: 'Packing slip' });
      expect(slip).toHaveAttribute(
        'href',
        '/api/v1/orders/order-1/shipments/shipment-1/pdf?locale=en',
      );
      expect(slip).toHaveAttribute('target', '_blank');
      expect(
        screen.getByRole('link', { name: 'Download PDF' }),
      ).toHaveAttribute(
        'href',
        '/api/v1/orders/order-1/shipments/shipment-1/pdf?download=1&locale=en',
      );
    });

    /**
     * The server refuses to void a billed shipment (ADR-046), so the page
     * does not offer it: the link to the invoice is where the answer is.
     */
    it('links to the standing invoice, and offers no void', async () => {
      serveSale([invoice()]);
      renderPage(SALE_PERMISSIONS, SHIPMENTS_TAB);

      expect(
        await screen.findByRole('link', { name: 'Invoice INV-000001' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Void' }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Create invoice' }),
      ).not.toBeInTheDocument();
    });

    describe('in Vancouver', () => {
      afterEach(() => setOrganizationTimeZone(null));

      it("heads a shipment with the organization's day, as its packing slip prints it (ADR-072)", async () => {
        setOrganizationTimeZone('America/Vancouver');
        serveSale();
        server.use(
          http.get('/api/v1/orders/:id/shipments', () =>
            // 5:30 pm on 16 October in Vancouver, already the 17th in Tokyo,
            // where the tests run, and in UTC.
            HttpResponse.json([
              { ...shipment, createdAt: '2026-10-17T00:30:00.000Z' },
            ]),
          ),
        );
        renderPage(SALE_PERMISSIONS, SHIPMENTS_TAB);

        expect(
          await screen.findByRole('heading', { name: 'Oct 16, 2026' }),
        ).toBeInTheDocument();
      });

      it("heads a return with the organization's day, as its shipment is (#174)", async () => {
        setOrganizationTimeZone('America/Vancouver');
        serveSale();
        server.use(
          http.get('/api/v1/orders/:id/returns', () =>
            // Received at 5:30 pm on 16 October in Vancouver: the 17th in
            // Tokyo, where the tests run.
            HttpResponse.json([
              {
                id: 'return-1',
                toLocationId: 'location-1',
                returnAuthorizationId: null,
                reason: null,
                note: null,
                createdAt: '2026-10-17T00:30:00.000Z',
                items: [],
              },
            ]),
          ),
        );
        renderPage(SALE_PERMISSIONS, '/orders/order-1?tab=returns');

        expect(
          await screen.findByRole('heading', { name: 'Oct 16, 2026' }),
        ).toBeInTheDocument();
      });
    });

    // A blank panel reads as a fault (#675).
    it('says so on the Returns tab when the sale has no return', async () => {
      serveSale();
      renderPage(SALE_PERMISSIONS, '/orders/order-1?tab=returns');

      expect(await screen.findByText('No returns yet')).toBeVisible();
    });

    /**
     * #671's 4: the tab holds both, Authorized and Came back, under the one
     * count the server sends; each authorization with its status and its
     * goods as the server sums them, a link to its page.
     */
    it('holds Authorized and Came back under one count, each authorization with its goods and a link to its page', async () => {
      serveSale([], { counts: { ...order().counts, returns: 2 } });
      server.use(
        http.get('/api/v1/orders/:id/returns', () =>
          HttpResponse.json([
            {
              id: 'return-1',
              toLocationId: 'location-1',
              returnAuthorizationId: 'rma-12',
              reason: null,
              note: null,
              createdAt: '2026-11-30T18:00:00.000Z',
              items: [],
            },
          ]),
        ),
        http.get('/api/v1/return-authorizations', () =>
          HttpResponse.json({
            entries: [
              {
                id: 'rma-12',
                number: 'RMA-000012',
                status: 'open',
                orderId: 'order-1',
                orderNumber: 'SO-000001',
                orderReference: null,
                partnerId: 'partner-1',
                partnerName: 'Acme Supplies',
                reason: 'Cracked in transit',
                expectsGoods: true,
                quantities: {
                  unit: 'each',
                  expected: '5.0000',
                  back: '2.0000',
                  toCome: '3.0000',
                },
                allBack: false,
                createdAt: '2026-11-29T18:00:00.000Z',
              },
            ],
            nextCursor: null,
          }),
        ),
      );
      renderPage(
        [...SALE_PERMISSIONS, 'return_authorizations.view'],
        '/orders/order-1?tab=returns',
      );

      expect(
        await screen.findByRole('tab', { name: /^Returns.*2/, selected: true }),
      ).toBeVisible();
      expect(
        await screen.findByRole('heading', { name: 'Authorized' }),
      ).toBeVisible();
      expect(screen.getByRole('link', { name: 'RMA-000012' })).toHaveAttribute(
        'href',
        '/return-authorizations/rma-12',
      );
      expect(
        screen.getByText('5 expected, 2 back, 3 still to come'),
      ).toBeVisible();
      expect(screen.getByRole('heading', { name: 'Came back' })).toBeVisible();
      expect(
        screen.getByRole('link', { name: 'Against RMA-000012' }),
      ).toBeVisible();
    });

    /**
     * #671's 9: with neither, one line says so and both actions are there
     * for whoever may press each; a reader who may do neither gets the
     * line alone.
     */
    it('says nothing was authorized and nothing came back, offering Authorize a return and Take a return to whoever may', async () => {
      const shippedLine = [
        orderLine({
          quantityFulfilled: '6.0000',
          quantityOutstanding: '34.0000',
        }),
      ];
      serveSale([], { lines: shippedLine });
      server.use(
        http.get('/api/v1/return-authorizations', () =>
          HttpResponse.json({ entries: [], nextCursor: null }),
        ),
      );
      const { unmount } = renderPage(
        [
          ...SALE_PERMISSIONS,
          'return_authorizations.view',
          'return_authorizations.create',
        ],
        '/orders/order-1?tab=returns',
      );

      expect(
        await screen.findByText(
          'Nothing was authorized and nothing has come back.',
        ),
      ).toBeVisible();
      const panel = screen.getByRole('tabpanel');
      expect(
        within(panel).getByRole('button', { name: 'Authorize a return' }),
      ).toBeVisible();
      expect(
        within(panel).getByRole('button', { name: 'Take a return' }),
      ).toBeVisible();
      unmount();

      // Neither permission: the line alone, in words that claim nothing
      // about authorizations it may not see.
      serveSale([], { lines: shippedLine });
      renderPage(['orders.view'], '/orders/order-1?tab=returns');

      expect(
        await screen.findByText('Nothing has come back on this order.'),
      ).toBeVisible();
      expect(
        within(screen.getByRole('tabpanel')).queryByRole('button'),
      ).not.toBeInTheDocument();
    });

    // A voided invoice no longer bills the shipment; it can be billed again.
    it('ignores a voided invoice', async () => {
      serveSale([invoice({ status: 'voided' })]);
      renderPage(SALE_PERMISSIONS, SHIPMENTS_TAB);

      expect(
        await screen.findByRole('button', { name: 'Create invoice' }),
      ).toBeInTheDocument();
    });

    // Samples ship and trace like sales, but are never invoiced (ADR-042).
    it('offers no invoice on a sample', async () => {
      serveSale([], { isSample: true });
      renderPage(SALE_PERMISSIONS, SHIPMENTS_TAB);

      expect(
        await screen.findByRole('heading', { name: 'Shipments' }),
      ).toBeInTheDocument();
      expect(
        await screen.findByRole('button', { name: 'Void' }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Create invoice' }),
      ).not.toBeInTheDocument();
    });

    /**
     * An RMA is customer service's (ADR-047): its own permission, offered
     * on a sale once anything has shipped; its dialog says its moment
     * first, the promise before the goods come back (#671's 6).
     */
    it('offers Authorize a return on a sale that shipped, its dialog saying its moment first', async () => {
      const user = userEvent.setup();
      serveSale([], {
        lines: [
          orderLine({
            quantityFulfilled: '6.0000',
            quantityOutstanding: '34.0000',
          }),
        ],
      });
      renderPage([...SALE_PERMISSIONS, 'return_authorizations.create']);

      await user.click(
        await screen.findByRole('button', { name: 'Authorize a return' }),
      );

      const dialog = await screen.findByRole('dialog', {
        name: 'Authorize a return',
      });
      expect(
        within(dialog).getAllByText(/./, { selector: 'p' })[0],
      ).toHaveTextContent('Before the goods come back. Stock does not change.');
    });

    it('offers it neither before anything shipped nor without the permission', async () => {
      // Nothing shipped yet: the fixture's line has fulfilled 0.
      serveSale();
      const { unmount } = renderPage([
        ...SALE_PERMISSIONS,
        'return_authorizations.create',
      ]);

      await screen.findByRole('tab', { name: /Shipments/ });
      expect(
        screen.queryByRole('button', { name: 'Authorize a return' }),
      ).not.toBeInTheDocument();
      unmount();

      // Shipped, but the member cannot raise RMAs.
      serveSale([], {
        lines: [
          orderLine({
            quantityFulfilled: '6.0000',
            quantityOutstanding: '34.0000',
          }),
        ],
      });
      renderPage(SALE_PERMISSIONS);

      await screen.findByRole('tab', { name: /Shipments/ });
      expect(
        screen.queryByRole('button', { name: 'Authorize a return' }),
      ).not.toBeInTheDocument();
    });
  });
});

describe('OrderDetailPage prices', () => {
  /** A list price is a default, and saying where it came from shows that. */
  it('says which list a price came from', async () => {
    serve(
      order({
        direction: 'sale',
        lines: [
          orderLine({
            unitPrice: '24.9900',
            currency: 'CAD',
            lineTotal: '999.6000',
            priceSource: 'list',
            priceListId: 'list-1',
            priceListName: 'Wholesale CAD',
          }),
        ],
      }),
    );
    renderPage();

    const row = within(await rowFor('WIDGET-1'));
    expect(row.getByText('from Wholesale CAD')).toBeInTheDocument();
  });

  it('says nothing about a typed price', async () => {
    serve(
      order({
        direction: 'sale',
        lines: [
          orderLine({
            unitPrice: '17.0000',
            currency: 'CAD',
            lineTotal: '680.0000',
            priceSource: 'manual',
          }),
        ],
      }),
    );
    renderPage();

    const row = within(await rowFor('WIDGET-1'));
    expect(row.queryByText(/^from /)).not.toBeInTheDocument();
  });

  /** The server decides whether a list applies, and says why when not. */
  it('prices a line from its list on request, and shows a refusal', async () => {
    const user = userEvent.setup();
    serve(order({ direction: 'sale' }));
    server.use(
      http.post('/api/v1/orders/order-1/lines/line-1/list-price', () =>
        apiError(409, 'No price list applies to this order'),
      ),
    );
    renderPage();

    const row = within(await rowFor('WIDGET-1'));
    await user.click(row.getByRole('button', { name: 'Actions for WIDGET-1' }));
    await user.click(screen.getByRole('menuitem', { name: 'Use list price' }));

    expect(
      await screen.findByText('No price list applies to this order'),
    ).toBeInTheDocument();
  });

  // A screen reader hears a menu button, not a plain one (#358).
  it('says a line’s ⋯ opens a menu, and whether it is open', async () => {
    serve(order({ direction: 'sale' }));
    renderPage();

    const row = within(await rowFor('WIDGET-1'));
    const actions = row.getByRole('button', { name: 'Actions for WIDGET-1' });
    expect(actions).toHaveAttribute('aria-haspopup', 'menu');
    expect(actions).toHaveAttribute('aria-expanded', 'false');
    expect(actions).not.toHaveAttribute('aria-controls');

    await userEvent.click(actions);
    const menu = await screen.findByRole('menu');
    expect(actions).toHaveAttribute('aria-expanded', 'true');
    const controls = actions.getAttribute('aria-controls');
    expect(controls && document.getElementById(controls)).toContainElement(
      menu,
    );
  });

  it('never offers the list price on a sample', async () => {
    serve(order({ direction: 'sale', isSample: true }));
    renderPage();

    expect(await actionsOf('WIDGET-1')).not.toContain('Use list price');
  });
});

describe('OrderDetailPage header', () => {
  it('heads the page with our number, the partner and their reference beneath (ADR-071)', async () => {
    serve(order({ reference: 'ACME-77' }));
    renderPage([...ALL, 'partners.view']);

    expect(
      await screen.findByRole('heading', { name: 'PO-000001' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Acme Supplies' })).toHaveAttribute(
      'href',
      '/partners/partner-1',
    );
    expect(screen.getByText(/their reference/)).toHaveTextContent(
      /their reference ACME-77/,
    );
  });

  // Warehouse's reader (ADR-080): the partner's page would refuse them.
  it('names the partner as text for whoever may not open it', async () => {
    serve(order());
    renderPage(['orders.view', 'orders.receive']);

    expect(
      await screen.findByRole('heading', { name: 'PO-000001' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Acme Supplies' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Acme Supplies/)).toBeInTheDocument();
  });
});

/**
 * Whoever lacks orders.view_prices is sent an order with no line prices,
 * totals or tax (ADR-080): the page leaves their columns, the totals and
 * the order's documents out, rather than showing a dash where each was.
 */
/**
 * How much has come or gone (#605; ADR-093's R25): beside Confirmed, never
 * in its place, and once everything is in, Close order offered as the
 * page's main act, the status staying a person's decision (ADR-027).
 */
describe('OrderDetailPage, how much has come', () => {
  const allIn = order({
    status: 'confirmed',
    fulfillment: 'all',
    fullyFulfilled: true,
    lines: [
      orderLine({
        quantityFulfilled: '40.0000',
        quantityOutstanding: '0.0000',
        isComplete: true,
      }),
    ],
  });

  it('says Partly received beside Confirmed, with no offer to close', async () => {
    serve(order({ status: 'confirmed', fulfillment: 'part' }));
    renderPage();

    await screen.findByRole('heading', { name: 'PO-000001' });
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
    expect(screen.getByText('Partly received')).toBeInTheDocument();
    expect(screen.queryByText(/Close the order\?/)).not.toBeInTheDocument();
  });

  it('offers to close a purchase all received, once, closing it at once', async () => {
    const sent: unknown[] = [];
    serve(allIn);
    server.use(
      http.patch('/api/v1/orders/:id', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderPage();

    await screen.findByText('Everything has arrived. Close the order?');
    expect(screen.getByText('All received')).toBeInTheDocument();
    // One Close order, the main act, said by the line above it.
    const [close, ...more] = screen.getAllByRole('button', {
      name: 'Close order',
    });
    expect(more).toEqual([]);
    expect(close).toHaveAccessibleDescription(
      'Everything has arrived. Close the order?',
    );
    // Filled by the theme's default variant, which this render lacks.
    expect(close).not.toHaveClass('MuiButton-outlined');

    // Nothing is outstanding, so no question about what is still to come.
    serve({ ...allIn, status: 'fulfilled', fulfillment: null });
    await userEvent.click(close);
    await expect.poll(() => sent).toEqual([{ status: 'fulfilled' }]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Close order gone, focus goes to the order's title, where the page
    // begins, never to the page's foot (103a).
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Close order' })).toBeNull(),
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'PO-000001' }),
    ).toHaveFocus();
  });

  // 113a: every line closed short with nothing in reads Not received;
  // nothing is due, so Close order is offered, its line in words that
  // never say everything came.
  it('offers to close an order every line of which was closed short, Not received, nothing more expected', async () => {
    serve(
      order({
        status: 'confirmed',
        fulfillment: 'none',
        fullyFulfilled: true,
        lines: [
          orderLine({
            quantityFulfilled: '0.0000',
            quantityOutstanding: '0.0000',
            isClosedShort: true,
            isComplete: true,
          }),
        ],
      }),
    );
    renderPage();

    const close = await screen.findByRole('button', { name: 'Close order' });
    expect(close).toHaveAccessibleDescription(
      'Nothing more is expected. Close the order?',
    );
    expect(screen.getByText('Not received')).toBeInTheDocument();
    expect(screen.queryByText(/^Everything has/)).not.toBeInTheDocument();
  });

  it('says a line closed short after some came: nothing more is expected', async () => {
    serve({
      ...allIn,
      lines: [
        orderLine({
          quantityFulfilled: '10.0000',
          quantityOutstanding: '0.0000',
          isClosedShort: true,
          isComplete: true,
        }),
      ],
    });
    renderPage();

    expect(
      await screen.findByText('Nothing more is expected. Close the order?'),
    ).toBeInTheDocument();
    expect(screen.getByText('All received')).toBeInTheDocument();
  });

  it('says a sale all shipped in its own words', async () => {
    serve({ ...allIn, direction: 'sale', number: 'SO-000001' });
    renderPage([...ALL, 'orders.ship']);

    expect(
      await screen.findByText('Everything has shipped. Close the order?'),
    ).toBeInTheDocument();
    expect(screen.getByText('All shipped')).toBeInTheDocument();
  });

  // Review 18, words ㉙ and ㉚: a reported sale shipped whole had nothing
  // sent, so it reads sold there, at the store or by the holder.
  async function expectSoldThere(
    kind: 'consignment' | 'loan',
    number: string,
    chip: string,
    line: string,
  ) {
    serve({
      ...allIn,
      direction: 'sale',
      number: 'SO-000013',
      reportedFrom: { lentRecordId: 'record-3', number, kind },
    });
    renderPage([...ALL, 'orders.ship']);

    expect(await screen.findByText(line)).toBeInTheDocument();
    expect(screen.getByText(chip)).toBeInTheDocument();
    expect(screen.queryByText('All shipped')).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Everything has shipped/),
    ).not.toBeInTheDocument();
  }

  it('says a sale reported from a consignment record was sold at the store, never shipped', async () => {
    await expectSoldThere(
      'consignment',
      'CSG-000003',
      'Sold at the store',
      'Everything was sold at the store. Close the order?',
    );
  });

  it('says a sale a loan’s holder bought was sold by the holder, never shipped', async () => {
    await expectSoldThere(
      'loan',
      'LN-000004',
      'Sold by the holder',
      'Everything was sold by the holder. Close the order?',
    );
  });

  it('shows a reader who cannot close it the label alone', async () => {
    serve(allIn);
    renderPage(['orders.view']);

    expect(await screen.findByText('All received')).toBeInTheDocument();
    expect(screen.queryByText(/Close the order\?/)).not.toBeInTheDocument();
  });
});

describe('OrderDetailPage without prices', () => {
  const WAREHOUSE = ['orders.view', 'orders.receive', 'orders.ship'];

  /** An order as the server sends it to such a reader. */
  function withoutPrices(over: Partial<OrderDetail> = {}): OrderDetail {
    const detail = order({ status: 'confirmed', ...over });
    delete detail.totals;
    delete detail.totalsComplete;
    for (const line of detail.lines) {
      delete line.unitPrice;
      delete line.currency;
      delete line.priceSource;
      delete line.priceListId;
      delete line.priceListName;
      delete line.lineTotal;
    }
    return detail;
  }

  it('shows the items without their prices, totals or the purchase order', async () => {
    serve(withoutPrices());
    renderPage(WAREHOUSE);

    const row = within(await rowFor('WIDGET-1'));
    expect(
      row.getByRole('button', { name: 'Receive WIDGET-1' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('columnheader', { name: 'Unit price' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('columnheader', { name: 'Total' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('—')).not.toBeInTheDocument();
    expect(
      screen.queryByText('No prices recorded on this order'),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Print' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Download PDF' })).toBeNull();
  });

  it('offers no pro forma for a sale', async () => {
    serve(withoutPrices({ direction: 'sale', number: 'SO-000001' }));
    renderPage(WAREHOUSE);

    expect(
      await screen.findByRole('heading', { name: 'SO-000001' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Pro forma invoice' }),
    ).toBeNull();
  });

  /**
   * Sales may raise and change orders but not see locations: the page
   * opens without asking for them, and Edit's Deliver to says why it
   * cannot be chosen.
   */
  it('opens for a reader who may not see locations, and says why Deliver to is fixed', async () => {
    const user = userEvent.setup();
    let askedForLocations = false;
    serve(order({ status: 'confirmed' }));
    server.use(
      http.get('/api/v1/locations', () => {
        askedForLocations = true;
        return apiError(403, 'Missing permission');
      }),
    );
    renderPage(['orders.view', 'orders.view_prices', 'orders.update']);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));

    expect(
      await screen.findByText(
        'You can’t see the organization’s locations, so you can’t choose one here.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('combobox', { name: 'Deliver to' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(askedForLocations).toBe(false);
  });
});

// The page's places by the one read of them (#631): our own alone, so a
// place that stands for whoever holds goods lent is never a site to
// deliver to (ADR-099, R1).
describe('OrderDetailPage places', () => {
  it('offers Edit’s Deliver to our own sites alone, never a place that stands for whoever holds goods lent', async () => {
    const user = userEvent.setup();
    serve(order({ status: 'confirmed' }));
    server.use(
      http.get('/api/v1/locations', () =>
        HttpResponse.json([...LOCATIONS, ...HOLDER_PLACES]),
      ),
    );
    renderPage([...ALL, 'locations.view']);

    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.click(
      await screen.findByRole('combobox', { name: 'Deliver to' }),
    );
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Not chosen',
      'Main Site',
    ]);
  });
});

// The order's movements (ADR-093, R25): a purchase's receipts, its own
// read under orders.view (102a), with All movements of the order for a
// reader with stock.view; a sale's link on its Shipments tab.
describe('OrderDetailPage receipts', () => {
  const RECEIPT: OrderReceipt = {
    id: 'movement-9',
    createdAt: '2026-11-16T22:10:00.000Z',
    productId: 'product-vitd',
    sku: 'VITD-60',
    currentSku: 'VITD-60',
    productName: 'Vitamin D3',
    variantName: '60 count',
    type: 'good',
    unitOfMeasure: 'each',
    received: '60.0000',
    toLocationId: 'location-shelf-a',
    toLocationName: 'Shelf A',
    toLocationCode: 'A',
    toLocationPath: ['Main warehouse'],
    lotId: null,
    lotCode: null,
    lotExpiresAt: null,
    lotExpiry: null,
    actorName: 'Sam Lee',
    actorEmail: 'sam@example.com',
  };

  it('lists a purchase’s receipts by its order, with All movements of it', async () => {
    serve(order({ status: 'confirmed' }));
    let asked: URL | null = null;
    server.use(
      http.get('/api/v1/orders/:id/receipts', ({ request }) => {
        asked = new URL(request.url);
        return HttpResponse.json({ entries: [RECEIPT], nextCursor: null });
      }),
    );
    renderPage(
      [...ALL, 'stock.view', 'locations.view'],
      '/orders/order-1?tab=receipts',
    );

    // The row, once read: the table stands while its first page loads.
    const cell = await screen.findByText('60 each');
    const table = cell.closest('table')!;
    expect(asked!.pathname).toBe('/api/v1/orders/order-1/receipts');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['When', 'Item', 'Received', 'Where', 'Lot', 'By']);
    const [, row] = within(table).getAllByRole('row');
    expect(within(row).getAllByRole('cell')[2]).toHaveTextContent('60 each');
    expect(
      within(row).getByText('Main warehouse › Shelf A (A)'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'All movements of PO-000001' }),
    ).toHaveAttribute('href', '/movements?orderId=order-1');
  });

  it('says when nothing has been received', async () => {
    serve(order({ status: 'confirmed' }));
    server.use(
      http.get('/api/v1/orders/:id/receipts', () =>
        HttpResponse.json({ entries: [], nextCursor: null }),
      ),
    );
    renderPage([...ALL, 'stock.view'], '/orders/order-1?tab=receipts');

    expect(
      await screen.findByText('Nothing has been received on this order yet.'),
    ).toBeVisible();
  });

  it('gives a sale’s Shipments tab All movements of it', async () => {
    serve(
      order({ direction: 'sale', number: 'SO-000001', status: 'confirmed' }),
    );
    server.use(
      http.get('/api/v1/orders/:id/shipments', () => HttpResponse.json([])),
    );
    renderPage([...ALL, 'stock.view'], SHIPMENTS_TAB);

    expect(
      await screen.findByRole('link', { name: 'All movements of SO-000001' }),
    ).toHaveAttribute('href', '/movements?orderId=order-1');
    expect(screen.queryByRole('tab', { name: 'Receipts' })).toBeNull();
  });

  // 102a: a reader with orders.view alone, as Sales without places,
  // reads the tab; Where only with locations.view, All movements of the
  // order only with stock.view.
  it('lists a purchase’s receipts without stock.view, with no Where and no All movements', async () => {
    serve(order({ status: 'confirmed' }));
    server.use(
      http.get('/api/v1/orders/:id/receipts', () =>
        HttpResponse.json({
          entries: [
            {
              ...RECEIPT,
              toLocationName: null,
              toLocationCode: null,
              toLocationPath: [],
            },
          ],
          nextCursor: null,
        }),
      ),
    );
    renderPage(ALL, '/orders/order-1?tab=receipts');

    const table = (await screen.findByText('60 each')).closest('table')!;
    expect(screen.getByRole('tab', { name: 'Receipts' })).toBeVisible();
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['When', 'Item', 'Received', 'Lot', 'By']);
    expect(screen.queryByRole('link', { name: /^All movements/ })).toBeNull();
  });

  it('gives a sale no All movements without stock.view', async () => {
    serve(
      order({ direction: 'sale', number: 'SO-000001', status: 'confirmed' }),
    );
    server.use(
      http.get('/api/v1/orders/:id/shipments', () => HttpResponse.json([])),
    );
    renderPage(ALL, SHIPMENTS_TAB);

    expect(
      await screen.findByRole('tab', { name: /Shipments/, selected: true }),
    ).toBeVisible();
    expect(screen.queryByRole('link', { name: /^All movements/ })).toBeNull();
  });
});

/**
 * Cancel order asks first, in one sentence (#539): a cancelled order
 * goes nowhere, so there is no Undo to offer instead (the design
 * language's "Actions that cannot be undone").
 */
describe('OrderDetailPage, cancelling', () => {
  function recordMoves() {
    const sent: unknown[] = [];
    server.use(
      http.patch('/api/v1/orders/:id', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    return sent;
  }

  it('asks before cancelling, and keeps the order when told to', async () => {
    serve(order());
    const sent = recordMoves();
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Cancel order' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Cancel PO-000001?',
    });
    expect(
      within(dialog).getByText('It can’t be reopened.'),
    ).toBeInTheDocument();

    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Keep the order' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(sent).toEqual([]);
  });

  it('cancels once the question is answered', async () => {
    serve(order());
    const sent = recordMoves();
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Cancel order' }),
    );
    expect(sent).toEqual([]);
    const dialog = await screen.findByRole('dialog', {
      name: 'Cancel PO-000001?',
    });
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel it' }),
    );
    await expect.poll(() => sent).toEqual([{ status: 'cancelled' }]);
  });
});

describe('OrderDetailPage, the pick list (ADR-097, R6 and R7)', () => {
  const SHIPS = [...ALL, 'orders.ship', 'locations.view'];

  const sale = (over: Partial<OrderDetail> = {}) =>
    order({
      number: 'SO-000123',
      direction: 'sale',
      status: 'confirmed',
      lines: [orderLine({ quantityOutstanding: '40.0000' })],
      ...over,
    });

  /** Where the order's goods are, the place that ships the most first. */
  function place(locationId: string, locationName: string): ShipFromPlace {
    return {
      locationId,
      locationName,
      locationCode: null,
      locationPath: [],
      type: 'site',
      hasPlacesInside: true,
      lines: [
        {
          lineId: 'line-1',
          outstanding: '40.0000',
          canShip: '40.0000',
          heldForOthers: '0.0000',
          notHere: '0.0000',
          expired: '0.0000',
          expiredLots: [],
          shortDated: '0.0000',
        },
      ],
    };
  }

  const PRINT: PickList = {
    id: 'pick-list-2',
    number: 2,
    printedAt: '2026-12-02T22:20:00.000Z',
    locationId: 'east',
    locationName: 'East warehouse',
    locationPath: [],
  };

  /** A tab as window.open gives one, its PDF's address kept. */
  function tabOpened() {
    const tab = {
      opener: {} as unknown,
      document: { title: '' },
      location: { href: '' },
      close: vi.fn(),
    };
    const open = vi
      .spyOn(window, 'open')
      .mockReturnValue(tab as unknown as Window);
    return { tab, open };
  }

  afterEach(() => vi.restoreAllMocks());

  it('offers Pick list beside Ship on a confirmed sale, for whoever may ship, and none on a draft or without shipping', async () => {
    serve(sale());
    const { unmount } = renderPage(SHIPS);

    expect(
      await screen.findByRole('button', { name: 'Pick list' }),
    ).toHaveClass('MuiButton-outlined');
    expect(screen.getByRole('button', { name: 'Ship' })).toBeInTheDocument();
    unmount();

    serve(sale({ status: 'draft' }));
    const view = renderPage(SHIPS);
    expect(
      await screen.findByRole('heading', { name: 'SO-000123' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Pick list' }),
    ).not.toBeInTheDocument();
    view.unmount();

    serve(sale());
    renderPage(ALL);
    expect(
      await screen.findByRole('heading', { name: 'SO-000123' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Pick list' }),
    ).not.toBeInTheDocument();
  });

  it('prints from where Ship would start, quiet while the list is made, opens its PDF in the tab it opened, and says when and which print', async () => {
    const user = userEvent.setup();
    const { tab, open } = tabOpened();
    const asked: unknown[] = [];
    let made: () => void = () => undefined;
    let printed = false;

    server.use(
      http.get('/api/v1/orders/:id', () =>
        HttpResponse.json(sale(printed ? { pickList: PRINT } : {})),
      ),
      http.get('/api/v1/products/variants', () => HttpResponse.json([])),
      http.get('/api/v1/locations', () => HttpResponse.json([])),
      http.get('/api/v1/orders/order-1/shipments/places', () =>
        HttpResponse.json({
          places: [place('main', 'Main warehouse'), place('east', 'East')],
        }),
      ),
      http.post('/api/v1/orders/order-1/pick-lists', async ({ request }) => {
        asked.push(await request.json());
        await new Promise<void>((resolve) => {
          made = resolve;
        });
        printed = true;
        return HttpResponse.json({ pickList: PRINT }, { status: 201 });
      }),
    );
    renderPage(SHIPS);

    await user.click(await screen.findByRole('button', { name: 'Pick list' }));

    // The tab opened as the button was pressed; the button quiet.
    expect(open).toHaveBeenCalledWith('', '_blank');
    expect(tab.opener).toBeNull();
    expect(
      await screen.findByRole('button', { name: 'Making the list…' }),
    ).toBeDisabled();
    await expect.poll(() => asked).toEqual([{ fromLocationId: 'main' }]);
    made();

    // Its PDF in the tab, in the app's language; the page's line says it.
    await expect
      .poll(() => tab.location.href)
      .toMatch(/\/orders\/order-1\/pick-lists\/pick-list-2\/pdf\?locale=en$/);
    expect(
      await screen.findByText(
        /^Pick list printed .+ · Print 2 · from East warehouse/,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open it again' })).toHaveAttribute(
      'href',
      tab.location.href,
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Pick list' })).toHaveFocus(),
    );
  });

  it('prints again from the place the latest list was printed from', async () => {
    const user = userEvent.setup();
    tabOpened();
    const asked: unknown[] = [];

    serve(sale({ pickList: PRINT }));
    server.use(
      http.get('/api/v1/orders/order-1/shipments/places', () =>
        HttpResponse.json({
          places: [place('main', 'Main warehouse'), place('east', 'East')],
        }),
      ),
      http.post('/api/v1/orders/order-1/pick-lists', async ({ request }) => {
        asked.push(await request.json());
        return HttpResponse.json(
          { pickList: { ...PRINT, id: 'pick-list-3', number: 3 } },
          { status: 201 },
        );
      }),
    );
    renderPage(SHIPS);

    await user.click(await screen.findByRole('button', { name: 'Pick list' }));
    await expect.poll(() => asked).toEqual([{ fromLocationId: 'east' }]);
  });

  it('says why a list could not be made, nothing stored, and closes the tab it opened', async () => {
    const user = userEvent.setup();
    const { tab } = tabOpened();

    serve(sale());
    server.use(
      http.get('/api/v1/orders/order-1/shipments/places', () =>
        HttpResponse.json({ places: [place('main', 'Main warehouse')] }),
      ),
      http.post('/api/v1/orders/order-1/pick-lists', () =>
        apiError(409, 'Nothing on this order can be picked there now.'),
      ),
    );
    renderPage(SHIPS);

    await user.click(await screen.findByRole('button', { name: 'Pick list' }));

    expect(
      await screen.findByText('Nothing on this order can be picked there now.'),
    ).toBeInTheDocument();
    expect(tab.close).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Pick list' })).toBeEnabled();
  });

  it('shows a sale’s picking note on its page', async () => {
    serve(sale({ pickingNote: 'Full cases only.\nLeave at the side door.' }));
    renderPage(SHIPS);

    expect(await screen.findByText('Picking note')).toBeInTheDocument();
    expect(
      screen.getByText(/Full cases only\.\s+Leave at the side door\./),
    ).toBeInTheDocument();
  });
});

/** A return to the supplier as Returns, To suppliers lists it (ADR-098). */
const WAITING: SupplierReturnSummary = {
  id: 'sr-7',
  number: 'SR-000007',
  status: 'sent',
  partnerId: 'partner-1',
  partnerName: 'Acme Supplies',
  orderId: 'order-1',
  orderNumber: 'PO-000001',
  supplierReturnNumber: 'PX-RMA-8821',
  raisedOn: '2026-11-20',
  createdAt: '2026-11-20T18:00:00.000Z',
  shippedAt: '2026-11-22T18:00:00.000Z',
  daysWaiting: 12,
  goods: {
    sku: 'WIDGET-1',
    description: 'Widget 1',
    quantity: '12.0000',
    unitOfMeasure: 'each',
  },
  lineCount: 2,
};

describe('a purchase’s returns to its supplier (ADR-098, R8)', () => {
  it('reads Returned on its lines and its Returns tab by the server’s count, each return with its wait and goods, never the sale’s note', async () => {
    const user = userEvent.setup();
    setOrganizationTimeZone('America/Vancouver');
    serve(
      order({
        status: 'confirmed',
        counts: { shipments: 0, voidedShipments: 0, returns: 1, documents: 0 },
        lines: [
          orderLine({
            quantityFulfilled: '40.0000',
            quantityOutstanding: '0.0000',
            quantityReturned: '12.0000',
            isComplete: true,
          }),
        ],
      }),
    );
    let asked: URL | null = null;
    server.use(
      http.get('/api/v1/supplier-returns', ({ request }) => {
        asked = new URL(request.url);
        return HttpResponse.json({
          entries: [WAITING],
          nextCursor: null,
          counts: null,
        });
      }),
    );
    renderPage();

    const row = await rowFor('WIDGET-1');
    const table = row.closest('table')!;
    expect(
      within(table).getByRole('columnheader', { name: 'Returned' }),
    ).toBeVisible();
    expect(within(row).getByText('12 each')).toBeVisible();
    expect(screen.queryByText(/raise a new sale/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /^Returns/ }));
    expect(
      await screen.findByRole('link', { name: 'SR-000007' }),
    ).toHaveAttribute('href', '/supplier-returns/sr-7');
    expect(asked!.searchParams.get('orderId')).toBe('order-1');
    expect(screen.getByText('Waiting for the supplier')).toBeVisible();
    expect(screen.getByText('12 days')).toBeVisible();
    expect(screen.getByText('Widget 1, 12 each and 1 more')).toBeVisible();
    expect(screen.getByText('Nov 22, 2026')).toBeVisible();
  });

  it('offers Return to supplier… on its Returns tab, and before anything is received says to receive first', async () => {
    const user = userEvent.setup();
    const noReturns = () =>
      server.use(
        http.get('/api/v1/supplier-returns', () =>
          HttpResponse.json({ entries: [], nextCursor: null, counts: null }),
        ),
      );
    serve(
      order({
        status: 'confirmed',
        lines: [
          orderLine({
            quantityFulfilled: '40.0000',
            quantityOutstanding: '0.0000',
            isComplete: true,
          }),
        ],
      }),
    );
    noReturns();
    const { unmount } = renderPage();
    await user.click(await screen.findByRole('tab', { name: /^Returns/ }));
    expect(
      await screen.findByText('Nothing has been returned to the supplier.'),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Return to supplier…' }),
    ).toBeVisible();
    unmount();

    serve(order({ status: 'confirmed', lines: [orderLine({})] }));
    noReturns();
    renderPage();
    await user.click(await screen.findByRole('tab', { name: /^Returns/ }));
    expect(
      await screen.findByText(
        'Nothing has been received on this purchase yet, so nothing can go back. Receive the goods first.',
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Return to supplier…' }),
    ).not.toBeInTheDocument();
  });

  /**
   * A replacement comes on the same purchase (ADR-098, R6): what the
   * server sends as still to come for it reads in a column of its own,
   * after Returned, a dash on a line with none, and the line's Receive is
   * offered again; with nothing to come, no column.
   */
  it('reads Replacement to come as the server sends it, and offers Receive for it', async () => {
    serve(
      order({
        status: 'confirmed',
        lines: [
          orderLine({
            quantityOrdered: '48.0000',
            quantityFulfilled: '48.0000',
            quantityReturned: '4.0000',
            quantityKept: '44.0000',
            quantityOutstanding: '4.0000',
            quantityReplacementToCome: '4.0000',
          }),
          orderLine({
            id: 'line-2',
            quantityOrdered: '10.0000',
            quantityFulfilled: '10.0000',
            quantityKept: '10.0000',
            quantityOutstanding: '0.0000',
            isComplete: true,
          }),
        ],
      }),
    );
    renderPage();

    const row = await rowFor('WIDGET-1');
    const table = row.closest('table')!;
    const headers = within(table)
      .getAllByRole('columnheader')
      .map((header) => header.textContent);
    expect(headers.slice(2, 8)).toEqual([
      'Ordered',
      'Received',
      'Returned',
      'Replacement to come',
      'Kept after returns',
      'Outstanding',
    ]);
    const figures = (tr: HTMLElement) =>
      within(tr)
        .getAllByRole('cell')
        .slice(2, 8)
        .map((cell) => cell.textContent);
    expect(figures(row)).toEqual([
      '48 each',
      '48 each',
      '4 each',
      '4 each',
      '44 each',
      '4 each',
    ]);
    expect(figures(await rowFor('WIDGET-2'))[3]).toBe('—');
    expect(
      within(row).getByRole('button', { name: 'Receive WIDGET-1' }),
    ).toBeVisible();
  });

  it('draws no Replacement to come where nothing is to come', async () => {
    serve(
      order({
        status: 'confirmed',
        lines: [
          orderLine({
            quantityFulfilled: '40.0000',
            quantityReturned: '4.0000',
            quantityOutstanding: '0.0000',
            isComplete: true,
          }),
        ],
      }),
    );
    renderPage();

    const table = (await rowFor('WIDGET-1')).closest('table')!;
    expect(
      within(table).queryByRole('columnheader', {
        name: 'Replacement to come',
      }),
    ).not.toBeInTheDocument();
  });

  it('keeps the sale’s note on a sale whose goods came back', async () => {
    serve(
      order({
        number: 'SO-000001',
        direction: 'sale',
        status: 'fulfilled',
        lines: [
          orderLine({
            quantityFulfilled: '40.0000',
            quantityReturned: '2.0000',
            isComplete: true,
          }),
        ],
      }),
    );
    renderPage();

    expect(
      await screen.findByText(
        'Returns don’t reopen an item. To send replacements, raise a new sale.',
      ),
    ).toBeVisible();
  });

  // Review 54: a reported sale cancelled by its void will never ship, so
  // neither its summary nor its line says anything is still to ship.
  it('shows nothing still to ship on a reported sale its void cancelled', async () => {
    serve(
      order({
        number: 'SO-000020',
        direction: 'sale',
        status: 'cancelled',
        reportedFrom: {
          lentRecordId: 'record-3',
          number: 'CSG-000003',
          kind: 'consignment',
        },
        quantities: {
          unit: 'each',
          ordered: '40.0000',
          fulfilled: '0.0000',
          returned: '0.0000',
          outstanding: '40.0000',
        },
        lines: [
          orderLine({
            quantityOrdered: '40.0000',
            quantityFulfilled: '0.0000',
            quantityOutstanding: '40.0000',
          }),
        ],
      }),
    );
    renderPage();

    const toShip = (await screen.findByText('Still to ship')).parentElement!;
    expect(toShip).toHaveTextContent('Still to ship—');
    const table = (await rowFor('WIDGET-1')).closest('table')!;
    const column = within(table)
      .getAllByRole('columnheader')
      .findIndex((cell) => cell.textContent === 'Outstanding');
    expect(
      within(await rowFor('WIDGET-1')).getAllByRole('cell')[column],
    ).toHaveTextContent('—');
  });

  // Review 7: a reported sale's goods are with the store, or the loan's
  // holder; a new sale would ship from our shelves, so no such note.
  it('says nothing of replacements on a reported sale whose goods came back to the store', async () => {
    serve(
      order({
        number: 'SO-000013',
        direction: 'sale',
        status: 'fulfilled',
        reportedFrom: {
          lentRecordId: 'record-3',
          number: 'CSG-000003',
          kind: 'consignment',
        },
        lines: [
          orderLine({
            quantityFulfilled: '40.0000',
            quantityReturned: '2.0000',
            isComplete: true,
          }),
        ],
      }),
    );
    renderPage();

    expect(
      await screen.findByText(/reported sold from consignment record/),
    ).toBeVisible();
    expect(screen.queryByText(/To send replacements/)).not.toBeInTheDocument();
  });
});
