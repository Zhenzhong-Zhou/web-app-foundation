import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { type ReactNode, useRef } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  ReturnAuthorizationSummary,
  SupplierReturnCounts,
  SupplierReturnSummary,
} from '../api/types.gen';
import { HelpFrame } from '../help/help-panel';
import { HelpProvider } from '../help/help-provider';
import { setOrganizationTimeZone } from '../lib/time-zone';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { ReturnsPage } from './returns-page';

/** The fifth board's first row: waiting 21 days, with a price. */
const WAITING: SupplierReturnSummary = {
  id: 'sr-5',
  number: 'SR-000005',
  status: 'sent',
  partnerId: 'cascade',
  partnerName: 'Cascade Botanicals',
  orderId: 'po-27',
  orderNumber: 'PO-000027',
  supplierReturnNumber: null,
  raisedOn: '2026-11-10',
  createdAt: '2026-11-10T18:00:00.000Z',
  shippedAt: '2026-11-13T18:00:00.000Z',
  daysWaiting: 21,
  goods: {
    sku: 'ASH-6',
    description: 'Ashwagandha extract',
    quantity: '6.0000',
    unitOfMeasure: 'kg',
  },
  lineCount: 1,
  creditExpected: [{ currency: 'CAD', amount: '312.00' }],
  creditReceived: null,
};

/** Its third: to ship back, with no purchase. */
const TO_SHIP: SupplierReturnSummary = {
  ...WAITING,
  id: 'sr-8',
  number: 'SR-000008',
  status: 'open',
  partnerName: 'Lakeshore Packaging',
  orderId: null,
  orderNumber: null,
  shippedAt: null,
  daysWaiting: null,
  goods: {
    sku: 'CAP-38',
    description: 'Bottle caps 38 mm',
    quantity: '20.0000',
    unitOfMeasure: 'each',
  },
  lineCount: 3,
  creditExpected: [{ currency: 'CAD', amount: '100.00' }],
};

const COUNTS: SupplierReturnCounts = {
  open: 1,
  sent: 2,
  closed: 1,
  cancelled: 0,
  all: 4,
};

const RMA: ReturnAuthorizationSummary = {
  id: 'rma-12',
  number: 'RMA-000012',
  status: 'open',
  orderId: 'so-9',
  orderNumber: 'SO-000009',
  orderReference: null,
  partnerId: 'harbour',
  partnerName: 'Harbour Health',
  reason: 'Cracked in transit',
  expectsGoods: true,
  quantities: null,
  allBack: false,
  createdAt: '2026-11-30T18:00:00.000Z',
};

/** Both lists answered, each request kept to read its filters. */
function answer(
  suppliers: SupplierReturnSummary[] = [WAITING, TO_SHIP],
  counts: SupplierReturnCounts = COUNTS,
) {
  const asked: URL[] = [];
  server.use(
    http.get('/api/v1/supplier-returns', ({ request }) => {
      asked.push(new URL(request.url));
      return HttpResponse.json({
        entries: suppliers,
        nextCursor: null,
        counts,
      });
    }),
    http.get('/api/v1/return-authorizations', () =>
      HttpResponse.json({ entries: [RMA], nextCursor: null }),
    ),
    http.get('/api/v1/account/membership', () =>
      HttpResponse.json({ whomToAsk: [{ name: 'Ana Ruiz' }] }),
    ),
  );
  return asked;
}

const BOTH = [
  'return_authorizations.view',
  'orders.view',
  'orders.update',
  'orders.view_prices',
];

/** The page inside Help's frame, so a Learn more opens the guide. */
function WithHelp({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLElement>(null);
  return (
    <HelpProvider>
      <header ref={bar} />
      <HelpFrame bar={bar}>{children}</HelpFrame>
    </HelpProvider>
  );
}

function renderAt(address: string, permissions = BOTH, help = false) {
  const page = <ReturnsPage />;
  return renderWithAuth(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route
          path="/return-authorizations"
          element={help ? <WithHelp>{page}</WithHelp> : page}
        />
      </Routes>
    </MemoryRouter>,
    { permissions },
  );
}

const tabNames = () =>
  screen.getAllByRole('tab').map((tab) => tab.textContent ?? '');

describe('Returns, in two tabs (ADR-098, R8; S4a)', () => {
  beforeEach(() => setOrganizationTimeZone('America/Vancouver'));

  it('opens on From customers for whoever may see both, and To suppliers by its tab, leaving the other’s filters behind', async () => {
    const user = userEvent.setup();
    const asked = answer();
    renderAt('/return-authorizations?status=closed&from=2026-11-01');

    expect(
      await screen.findByRole('link', { name: 'RMA-000012' }),
    ).toBeVisible();
    expect(tabNames()).toEqual(['From customers', 'To suppliers']);
    expect(screen.getByRole('tab', { name: 'From customers' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await user.click(screen.getByRole('tab', { name: 'To suppliers' }));
    expect(
      await screen.findByRole('link', { name: 'SR-000005' }),
    ).toBeVisible();
    const query = asked.at(-1)!.searchParams;
    expect(query.get('status')).toBeNull();
    expect(query.get('from')).toBeNull();
  });

  it('shows a buyer with orders.view alone To suppliers and no other tab, from an address naming From customers too', async () => {
    answer();
    renderAt('/return-authorizations?tab=customers', ['orders.view']);

    expect(
      await screen.findByRole('link', { name: 'SR-000005' }),
    ).toBeVisible();
    expect(tabNames()).toEqual(['To suppliers']);
    // No prices, so no money: the server sends none, and no column.
    expect(
      screen.queryByRole('columnheader', { name: 'Credit' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText('CA$312.00')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'New supplier return' }),
    ).not.toBeInTheDocument();
  });

  it('shows a holder of return_authorizations.view alone From customers and no second tab, from an address naming To suppliers too', async () => {
    answer();
    renderAt('/return-authorizations?tab=suppliers', [
      'return_authorizations.view',
    ]);

    expect(
      await screen.findByRole('link', { name: 'RMA-000012' }),
    ).toBeVisible();
    expect(tabNames()).toEqual(['From customers']);
    expect(screen.queryByText('SR-000005')).not.toBeInTheDocument();
  });
});

describe('Returns, To suppliers (ADR-098, R8)', () => {
  beforeEach(() => setOrganizationTimeZone('America/Vancouver'));

  it('shows a closed row’s credit as received, the others’ as expected, each as the server sends it', async () => {
    answer([
      WAITING,
      {
        ...WAITING,
        id: 'sr-3',
        number: 'SR-000003',
        status: 'closed',
        daysWaiting: null,
        creditExpected: [{ currency: 'CAD', amount: '62.00' }],
        creditReceived: [{ currency: 'CAD', amount: '55.00' }],
      },
    ]);
    renderAt('/return-authorizations?tab=suppliers');

    const closed = (
      await screen.findByRole('link', { name: 'SR-000003' })
    ).closest('tr')!;
    expect(closed).toHaveTextContent('CA$55.00received');
    expect(closed).not.toHaveTextContent('CA$62.00');
    const waiting = screen
      .getByRole('link', { name: 'SR-000005' })
      .closest('tr')!;
    expect(waiting).toHaveTextContent('CA$312.00expected');
  });

  it('lists each return with its supplier, purchase, status, days waiting, goods and credit expected, its quick filters counting returns', async () => {
    const asked = answer();
    renderAt('/return-authorizations?tab=suppliers');

    const waiting = (
      await screen.findByRole('link', { name: 'SR-000005' })
    ).closest('tr')!;
    expect(waiting).toHaveTextContent('Cascade Botanicals');
    expect(
      within(waiting).getByRole('link', { name: 'PO-000027' }),
    ).toHaveAttribute('href', '/orders/po-27');
    expect(within(waiting).getByText('Waiting for the supplier')).toBeVisible();
    expect(within(waiting).getByText('21 days')).toBeVisible();
    expect(
      within(waiting).getByText('Ashwagandha extract, 6 kg'),
    ).toBeVisible();
    expect(within(waiting).getByText('CA$312.00')).toBeVisible();

    const toShip = screen
      .getByRole('link', { name: 'SR-000008' })
      .closest('tr')!;
    expect(within(toShip).getByText('To ship back')).toBeVisible();
    expect(within(toShip).getByText('No purchase order')).toBeVisible();
    expect(
      within(toShip).getByText('Bottle caps 38 mm, 20 each and 2 more'),
    ).toBeVisible();

    expect(
      screen.getByRole('button', { name: 'To ship back · 1 return' }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', {
        name: 'Waiting for the supplier · 2 returns',
      }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // The server's own order, the longest wait first: no sort asked.
    expect(asked[0].searchParams.get('sort')).toBeNull();
    expect(screen.getByRole('button', { name: 'Export' })).toBeVisible();
  });

  it('says what it is and offers New supplier return while there are none', async () => {
    answer([], { open: 0, sent: 0, closed: 0, cancelled: 0, all: 0 });
    renderAt('/return-authorizations?tab=suppliers');

    expect(
      await screen.findByText(
        'No returns to suppliers yet. When goods have to go back to a supplier, raise a return from the purchase they came on.',
      ),
    ).toBeVisible();
    expect(
      screen.getAllByRole('button', { name: 'New supplier return' }),
    ).toHaveLength(2);
  });

  it('opens Help at sending goods back to a supplier from the list with none', async () => {
    const user = userEvent.setup();
    answer([], { open: 0, sent: 0, closed: 0, cancelled: 0, all: 0 });
    renderAt('/return-authorizations?tab=suppliers', BOTH, true);

    const empty = (
      await screen.findByText(/^No returns to suppliers yet\./)
    ).closest('div');
    expect(empty).not.toBeNull();
    await user.click(
      within(empty!).getByRole('button', { name: 'Learn more' }),
    );

    const help = screen.getByRole('complementary', { name: 'Help' });
    expect(
      await within(help).findByRole('heading', {
        level: 3,
        name: 'Return goods to a supplier',
      }),
    ).toBeInTheDocument();
  });

  it('names the filters that emptied it, and Clear filters clears them', async () => {
    const user = userEvent.setup();
    const asked = answer([], { ...COUNTS, sent: 0 });
    renderAt('/return-authorizations?tab=suppliers&status=sent');

    expect(
      await screen.findByText(
        'No returns to suppliers match: Waiting for the supplier.',
      ),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    await waitFor(() =>
      expect(asked.at(-1)!.searchParams.get('status')).toBeNull(),
    );
  });

  describe('on a phone', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', (query: string) => {
        const min = /min-width:\s*([\d.]+)px/.exec(query);
        const max = /max-width:\s*([\d.]+)px/.exec(query);
        return {
          matches:
            (!min || 390 >= Number(min[1])) && (!max || 390 <= Number(max[1])),
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        };
      });
      return () => vi.unstubAllGlobals();
    });

    it('draws each return as a card, its filters behind one Filters button, a status chosen there a chip', async () => {
      const user = userEvent.setup();
      answer();
      renderAt('/return-authorizations?tab=suppliers');

      const card = (
        await screen.findByRole('link', { name: 'SR-000005' })
      ).closest('li')!;
      expect(card).toHaveTextContent('Cascade Botanicals');
      expect(within(card).getByText('21 days')).toBeVisible();
      expect(within(card).getByText('CA$312.00')).toBeVisible();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'To ship back · 1 return' }),
      ).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Filters' }));
      const sheet = await screen.findByRole('dialog', {
        name: 'Filters and sort',
      });
      await user.click(
        within(sheet).getByRole('button', { name: 'To ship back · 1 return' }),
      );
      await user.click(within(sheet).getByRole('button', { name: 'Done' }));

      expect(
        await screen.findByRole('button', { name: 'Filters · 1' }),
      ).toBeVisible();
      expect(
        screen.getByRole('button', { name: /To ship back/ }),
      ).toBeVisible();
    });
  });
});

describe('Returns, From customers on a phone (#631, #505’s 59)', () => {
  beforeEach(() => {
    setOrganizationTimeZone('America/Vancouver');
    vi.stubGlobal('matchMedia', (query: string) => {
      const max = /max-width:\s*([\d.]+)px/.exec(query);
      const min = /min-width:\s*([\d.]+)px/.exec(query);
      return {
        matches:
          (!min || 390 >= Number(min[1])) && (!max || 390 <= Number(max[1])),
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      };
    });
    return () => vi.unstubAllGlobals();
  });

  it('draws each authorization as a card, its filters behind one Filters button', async () => {
    answer();
    renderAt('/return-authorizations');

    const card = (
      await screen.findByRole('link', { name: 'RMA-000012' })
    ).closest('li')!;
    expect(card).toHaveTextContent('Harbour Health');
    expect(within(card).getByText('Cracked in transit')).toBeVisible();
    expect(within(card).getByRole('link', { name: 'SO-000009' })).toBeVisible();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeVisible();
  });
});
