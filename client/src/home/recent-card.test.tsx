import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { RecentEntry } from '../lib/recent';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { RecentCard } from './recent-card';

const minutesAgo = (minutes: number) =>
  new Date(Date.now() - minutes * 60_000).toISOString();

const ENTRIES: RecentEntry[] = [
  {
    kind: 'order',
    id: 'o1',
    title: 'SO-DEMO-1',
    detail: 'Northside Pharmacy',
    lentKind: null,
    openedAt: minutesAgo(10),
  },
  {
    kind: 'invoice',
    id: 'i1',
    title: null,
    detail: '明德药房',
    lentKind: null,
    openedAt: minutesAgo(90),
  },
];

function renderCard() {
  renderWithAuth(
    <MemoryRouter>
      <RecentCard />
    </MemoryRouter>,
  );
}

describe('RecentCard', () => {
  it('shows what was opened as rows, the name first, each a link to its page', async () => {
    server.use(
      http.get('/api/v1/recent', () => HttpResponse.json({ recent: ENTRIES })),
    );
    renderCard();

    // The partner's name, then the number and the kind (ADR-091): the
    // whole row is the link.
    const order = await screen.findByRole('link', {
      name: /^Northside Pharmacy/,
    });
    expect(order.getAttribute('href')).toBe('/orders/o1');
    expect(within(order).getByText('SO-DEMO-1 · Order')).toBeTruthy();
    expect(within(order).getByText('10 minutes ago')).toBeTruthy();
    // A draft invoice has no number yet, so it is named for what it is.
    const invoice = screen.getByRole('link', { name: /^明德药房/ });
    expect(within(invoice).getByText('Invoice (draft)')).toBeTruthy();
  });

  // ADR-098, R8: a supplier return opened reads as an order does, its
  // supplier first, its number and kind after, opening its page.
  it('holds a supplier return opened, its supplier first, its number and kind after', async () => {
    server.use(
      http.get('/api/v1/recent', () =>
        HttpResponse.json({
          recent: [
            {
              kind: 'supplierReturn',
              id: 'sr-7',
              title: 'SR-000007',
              detail: 'Pacific Extracts',
              lentKind: null,
              openedAt: minutesAgo(5),
            },
          ] satisfies RecentEntry[],
        }),
      ),
    );
    renderCard();

    const opened = await screen.findByRole('link', {
      name: /^Pacific Extracts/,
    });
    expect(opened.getAttribute('href')).toBe('/supplier-returns/sr-7');
    expect(
      within(opened).getByText('SR-000007 · Supplier return'),
    ).toBeTruthy();
  });

  // ADR-099, R10: a lent record opened reads as a supplier return does,
  // its holder first, its number and kind after, opening its page.
  it('holds a lent record opened, its holder first, its number and kind after', async () => {
    server.use(
      http.get('/api/v1/recent', () =>
        HttpResponse.json({
          recent: [
            {
              kind: 'lentRecord',
              id: 'lr-1',
              title: 'LN-000001',
              detail: 'Acme Retail',
              lentKind: null,
              openedAt: minutesAgo(5),
            },
          ] satisfies RecentEntry[],
        }),
      ),
    );
    renderCard();

    const opened = await screen.findByRole('link', { name: /^Acme Retail/ });
    expect(opened.getAttribute('href')).toBe('/lent-records/lr-1');
    expect(within(opened).getByText('LN-000001 · Lent record')).toBeTruthy();
  });

  // ADR-099, amended, R11: a consignment record by its own kind.
  it('names a consignment record opened by its kind, a loan’s as Lent record', async () => {
    server.use(
      http.get('/api/v1/recent', () =>
        HttpResponse.json({
          recent: [
            {
              kind: 'lentRecord',
              id: 'csg-3',
              title: 'CSG-000003',
              detail: 'Harbour Health',
              lentKind: 'consignment',
              openedAt: minutesAgo(5),
            },
            {
              kind: 'lentRecord',
              id: 'lr-1',
              title: 'LN-000001',
              detail: 'Acme Retail',
              lentKind: 'loan',
              openedAt: minutesAgo(6),
            },
          ] satisfies RecentEntry[],
        }),
      ),
    );
    renderCard();

    const consigned = await screen.findByRole('link', {
      name: /^Harbour Health/,
    });
    expect(consigned.getAttribute('href')).toBe('/lent-records/csg-3');
    expect(
      within(consigned).getByText('CSG-000003 · Consignment record'),
    ).toBeTruthy();
    const loan = screen.getByRole('link', { name: /^Acme Retail/ });
    expect(within(loan).getByText('LN-000001 · Lent record')).toBeTruthy();
  });

  // ADR-099, R7: a borrowed record opened reads the same way, its owner
  // first.
  it('holds a borrowed record opened, its owner first, its number and kind after', async () => {
    server.use(
      http.get('/api/v1/recent', () =>
        HttpResponse.json({
          recent: [
            {
              kind: 'borrowedRecord',
              id: 'bw-1',
              title: 'BW-000001',
              detail: 'Pacific Labs',
              lentKind: null,
              openedAt: minutesAgo(5),
            },
          ] satisfies RecentEntry[],
        }),
      ),
    );
    renderCard();

    const opened = await screen.findByRole('link', { name: /^Pacific Labs/ });
    expect(opened.getAttribute('href')).toBe('/borrowed-records/bw-1');
    expect(
      within(opened).getByText('BW-000001 · Borrowed record'),
    ).toBeTruthy();
  });

  // ADR-099, S14a: a server deployed after the tab opened may remember a
  // kind the tab has never heard of; the card threw on its missing icon.
  it('leaves out a record of a kind this build does not know', async () => {
    server.use(
      http.get('/api/v1/recent', () =>
        HttpResponse.json({
          recent: [
            {
              kind: 'consignment',
              id: 'cs-1',
              title: 'CS-000001',
              detail: 'Acme Retail',
              lentKind: null,
              openedAt: minutesAgo(1),
            },
            ...ENTRIES,
          ],
        }),
      ),
    );
    renderCard();

    const region = await screen.findByRole('region', {
      name: 'Recently opened',
    });
    expect(
      within(region)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['/orders/o1', '/invoices/i1']);
    expect(screen.queryByText(/CS-000001/)).toBeNull();
  });

  /** A kind is in sentence case, as every caption is (#223). */
  it('writes each kind in sentence case, not capitals', async () => {
    server.use(
      http.get('/api/v1/recent', () => HttpResponse.json({ recent: ENTRIES })),
    );
    renderCard();

    expect(await screen.findByText('SO-DEMO-1 · Order')).not.toHaveStyle({
      textTransform: 'uppercase',
    });
  });

  it('is left out while empty', async () => {
    renderCard();
    await waitFor(() =>
      expect(
        screen.queryByRole('region', { name: 'Recently opened' }),
      ).toBeNull(),
    );
  });

  it('clears the history, saying so and where Recently opened is turned off', async () => {
    let cleared = false;
    server.use(
      http.get('/api/v1/recent', () => HttpResponse.json({ recent: ENTRIES })),
      http.delete('/api/v1/recent', () => {
        cleared = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    renderCard();

    await user.click(await screen.findByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(cleared).toBe(true));
    expect(
      screen.queryByRole('region', { name: 'Recently opened' }),
    ).toBeNull();
    const said = await screen.findByRole('status');
    expect(said).toHaveTextContent(
      'Cleared. It fills again as you open things; turn it off in Customise Home.',
    );
    await waitFor(() => expect(said).toHaveFocus());
  });
});
