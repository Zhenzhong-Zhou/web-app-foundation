import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import { organizationToday } from '../lib/time-zone';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { OrdersPage } from './orders-page';

/** The organization's day `days` from today, YYYY-MM-DD. */
function dayFromToday(days: number): string {
  const [year, month, date] = organizationToday().split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date + days))
    .toISOString()
    .slice(0, 10);
}

/** A confirmed sale still to ship, expected on `expectedAt`. */
function toShip(number: string, expectedAt: string) {
  return {
    id: `order-${number}`,
    number,
    partnerId: 'partner-1',
    partnerName: 'Harbour Pharmacy',
    direction: 'sale',
    isSample: false,
    status: 'confirmed',
    reference: null,
    expectedAt,
    createdAt: '2026-10-01T10:00:00.000Z',
    lineCount: 1,
    quantityOrdered: '5.0000',
    quantityFulfilled: '0.0000',
    fulfillment: 'none',
  };
}

describe('OrdersPage', () => {
  /**
   * Home's To ship opens the list narrowed to what is still to ship
   * (ADR-058, #163), shown as a filter the person can clear.
   */
  it('lists what is still to ship when the address asks, until cleared', async () => {
    const user = userEvent.setup();
    const asked: URL[] = [];
    server.use(
      http.get('/api/v1/orders', ({ request }) => {
        asked.push(new URL(request.url));
        return HttpResponse.json({ entries: [], nextCursor: null });
      }),
    );

    renderWithAuth(
      <MemoryRouter
        initialEntries={[
          '/orders?direction=sale&status=confirmed&outstanding=1',
        ]}
      >
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    const chip = await screen.findByRole('button', {
      name: 'Remove filter: Still to ship',
    });
    await expect.poll(() => asked.length).toBeGreaterThan(0);
    expect(asked[0].searchParams.get('outstanding')).toBe('true');

    chip.focus();
    await user.keyboard('{Delete}');
    expect(
      screen.queryByRole('button', { name: 'Remove filter: Still to ship' }),
    ).not.toBeInTheDocument();
    await expect
      .poll(() => asked.at(-1)?.searchParams.has('outstanding'))
      .toBe(false);
  });

  /**
   * Home's late button opens the late ones only (ADR-091), by expected
   * date, soonest first, as To ship does, until a header or the filters
   * are changed.
   */
  it('lists the late when the address asks, soonest first, until cleared', async () => {
    const user = userEvent.setup();
    const asked: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/orders', ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({
          entries: [
            {
              id: 'order-1',
              number: 'SO-1',
              partnerId: 'partner-1',
              partnerName: 'Harbour Pharmacy',
              direction: 'sale',
              isSample: false,
              status: 'confirmed',
              reference: null,
              expectedAt: '2026-11-03',
              createdAt: '2026-10-01T10:00:00.000Z',
              lineCount: 1,
              quantityOrdered: '5.0000',
              quantityFulfilled: '0.0000',
              fulfillment: 'none',
            },
          ],
          nextCursor: null,
        });
      }),
    );

    renderWithAuth(
      <MemoryRouter
        initialEntries={['/orders?direction=sale&outstanding=1&late=1']}
      >
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    const chip = await screen.findByRole('button', {
      name: 'Remove filter: Late',
    });
    await expect.poll(() => asked.length).toBeGreaterThan(0);
    expect(Object.fromEntries(asked[0])).toMatchObject({
      outstanding: 'true',
      late: 'true',
      sort: 'expectedAt',
      order: 'asc',
    });
    expect(
      await screen.findByRole('columnheader', { name: 'Expected' }),
    ).toHaveAttribute('aria-sort', 'ascending');

    // The header turns it round, and the filters keep that.
    await user.click(screen.getByRole('button', { name: 'Expected' }));
    await expect.poll(() => asked.at(-1)?.get('order')).toBe('desc');

    chip.focus();
    await user.keyboard('{Delete}');
    expect(
      screen.queryByRole('button', { name: 'Remove filter: Late' }),
    ).not.toBeInTheDocument();
    await expect.poll(() => asked.at(-1)?.has('late')).toBe(false);
    expect(asked.at(-1)?.get('order')).toBe('desc');
  });

  // With neither filter, the list stays newest first, as every list was.
  it('stays newest first without Still to ship or Late', async () => {
    const asked: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/orders', ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({ entries: [], nextCursor: null });
      }),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders?direction=sale']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    await expect.poll(() => asked.length).toBeGreaterThan(0);
    expect(asked[0].has('sort')).toBe(false);
  });

  /**
   * Home's drafts tile opens the list oldest first (ADR-057's amendment):
   * `order=asc` with no sort, shown as a chip beside Draft, since no column
   * names that order. Removing it lists newest first again.
   */
  it('lists oldest first when the address asks with no sort, until its chip is removed', async () => {
    const user = userEvent.setup();
    const asked: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/orders', ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({ entries: [], nextCursor: null });
      }),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders?status=draft&order=asc']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    const chip = await screen.findByRole('button', {
      name: 'Remove filter: Oldest first',
    });
    expect(
      screen.getByRole('button', { name: 'Remove filter: Draft' }),
    ).toBeVisible();
    await expect.poll(() => asked.length).toBeGreaterThan(0);
    expect(Object.fromEntries(asked[0])).toEqual({
      status: 'draft',
      order: 'asc',
    });

    chip.focus();
    await user.keyboard('{Delete}');
    expect(
      screen.queryByRole('button', { name: 'Remove filter: Oldest first' }),
    ).not.toBeInTheDocument();
    await expect.poll(() => asked.at(-1)?.has('order')).toBe(false);
    expect(asked.at(-1)?.get('status')).toBe('draft');
    expect(
      screen.getByRole('button', { name: 'Remove filter: Draft' }),
    ).toHaveFocus();
  });

  // A header chosen replaces it, its order now the column's.
  it('leaves oldest first for a sort chosen', async () => {
    const user = userEvent.setup();
    const asked: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/orders', ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({
          entries: [toShip('SO-1', dayFromToday(3))],
          nextCursor: null,
        });
      }),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders?status=draft&order=asc']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    await screen.findByRole('button', {
      name: 'Remove filter: Oldest first',
    });
    await user.click(await screen.findByRole('button', { name: 'Expected' }));

    await expect.poll(() => asked.at(-1)?.get('sort')).toBe('expectedAt');
    expect(asked.at(-1)?.get('order')).toBe('asc');
    expect(
      screen.queryByRole('button', { name: 'Remove filter: Oldest first' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole('columnheader', { name: 'Expected' }),
    ).toHaveAttribute('aria-sort', 'ascending');
  });

  /**
   * #505's 54: a sort reads the list again with the table's head kept on
   * the page, the placeholder in its body, so the header pressed from the
   * keyboard keeps its focus while the rows are read, not only after.
   */
  it('keeps the header and its focus while a sort reads the list again', async () => {
    const user = userEvent.setup();
    let release: () => void = () => undefined;
    const sorted = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get('/api/v1/orders', async ({ request }) => {
        if (new URL(request.url).searchParams.has('sort')) await sorted;
        return HttpResponse.json({
          entries: [toShip('SO-1', dayFromToday(3))],
          nextCursor: null,
        });
      }),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    const expected = await screen.findByRole('button', { name: 'Expected' });
    expected.focus();
    await user.keyboard('{Enter}');

    // The read is held: no rows yet, and the header is the one pressed.
    await expect
      .poll(() => screen.queryByRole('link', { name: 'SO-1' }))
      .toBeNull();
    expect(expected).toBeInTheDocument();
    expect(expected).toHaveFocus();

    release();
    expect(await screen.findByRole('link', { name: 'SO-1' })).toBeVisible();
    expect(
      screen.getByRole('columnheader', { name: 'Expected' }),
    ).toHaveAttribute('aria-sort', 'ascending');
    expect(expected).toHaveFocus();
  });

  /**
   * Home's chip on the list it opens (ADR-091): a row expected before the
   * organization's today says how late it is; one due later says nothing.
   */
  it('says how late each late row is, in the list To ship opens', async () => {
    server.use(
      http.get('/api/v1/orders', () =>
        HttpResponse.json({
          entries: [
            toShip('SO-1', dayFromToday(-2)),
            toShip('SO-2', dayFromToday(1)),
          ],
          nextCursor: null,
        }),
      ),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders?direction=sale&outstanding=1']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    const late = await screen.findByText('2 days late');
    expect(late.closest('tr')).toHaveTextContent('SO-1');
    expect(screen.getAllByText(/days? late$/)).toHaveLength(1);
  });

  /**
   * Without Still to ship or Late, a row's sums cannot tell a line closed
   * short from one still to come, so no row claims to be late.
   */
  it('says nothing of late where the list is not of what is outstanding', async () => {
    server.use(
      http.get('/api/v1/orders', () =>
        HttpResponse.json({
          entries: [toShip('SO-1', dayFromToday(-2))],
          nextCursor: null,
        }),
      ),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    expect(await screen.findByText('SO-1')).toBeVisible();
    expect(screen.queryByText(/days? late$/)).toBeNull();
  });

  // Review 18, words ㉙: a reported sale shipped whole had nothing sent,
  // so its chip says sold there, by the record's kind.
  it('says a reported sale shipped whole was sold at the store, or by the holder, never All shipped', async () => {
    server.use(
      http.get('/api/v1/orders', () =>
        HttpResponse.json({
          entries: [
            {
              ...toShip('SO-1', dayFromToday(3)),
              fulfillment: 'all',
              reportedKind: 'consignment',
            },
            {
              ...toShip('SO-2', dayFromToday(3)),
              fulfillment: 'all',
              reportedKind: 'loan',
            },
          ],
          nextCursor: null,
        }),
      ),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    expect(
      (await screen.findByText('Sold at the store')).closest('tr'),
    ).toHaveTextContent('SO-1');
    expect(
      screen.getByText('Sold by the holder').closest('tr'),
    ).toHaveTextContent('SO-2');
    expect(screen.queryByText('All shipped')).not.toBeInTheDocument();
  });

  /**
   * How much has come or gone (#605; ADR-093's R25): beside Status on a
   * confirmed row, in its direction's words, never in place of the status
   * a person decides; nothing beside a draft.
   */
  it('says beside Status how much of each confirmed order has come or gone', async () => {
    server.use(
      http.get('/api/v1/orders', () =>
        HttpResponse.json({
          entries: [
            { ...toShip('SO-1', dayFromToday(3)), fulfillment: 'all' },
            {
              ...toShip('PO-2', dayFromToday(3)),
              direction: 'purchase',
              fulfillment: 'part',
            },
            {
              ...toShip('SO-3', dayFromToday(3)),
              status: 'draft',
              fulfillment: null,
            },
          ],
          nextCursor: null,
        }),
      ),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    const shipped = await screen.findByText('All shipped');
    expect(shipped.closest('td')).toHaveTextContent('ConfirmedAll shipped');
    expect(shipped.closest('tr')).toHaveTextContent('SO-1');
    expect(screen.getByText('Partly received').closest('tr')).toHaveTextContent(
      'PO-2',
    );
    const draft = screen.getByText('SO-3').closest('tr')!;
    expect(draft).toHaveTextContent('Draft');
    expect(draft).not.toHaveTextContent(/received|shipped/i);
  });

  /**
   * Its filter, kept in the address as the list's others are, named in
   * the words of the direction listed; a list it leaves empty names the
   * filters on, not that nothing is open.
   */
  it('filters by how much has come, in the address', async () => {
    const user = userEvent.setup();
    const asked: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/orders', ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({ entries: [], nextCursor: null });
      }),
    );

    renderWithAuth(
      <MemoryRouter
        initialEntries={['/orders?direction=purchase&fulfillment=part']}
      >
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    const select = await screen.findByRole('combobox', { name: /^Receiving/ });
    expect(select).toHaveTextContent('Partly received');
    await expect.poll(() => asked.at(-1)?.get('fulfillment')).toBe('part');
    expect(
      await screen.findByText(
        'No orders match: Open, Purchases only and Partly received.',
      ),
    ).toBeVisible();

    await user.click(select);
    expect(
      screen.getAllByRole('option').map((option) => option.textContent),
    ).toEqual(['Any', 'Not received', 'Partly received', 'All received']);
    await user.click(screen.getByRole('option', { name: 'All received' }));
    await expect.poll(() => asked.at(-1)?.get('fulfillment')).toBe('all');
    expect(asked.at(-1)?.get('direction')).toBe('purchase');
  });

  /**
   * #698: Fulfilled empty said "No orders match that filter." with no way
   * on. Now it names the filter, and Show all orders clears every one, the
   * Expected days among them, onto All.
   */
  it('names the filters an empty list has on, and shows all orders from there', async () => {
    const user = userEvent.setup();
    const asked: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/orders', ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({ entries: [], nextCursor: null });
      }),
    );

    renderWithAuth(
      <MemoryRouter
        initialEntries={[
          '/orders?status=fulfilled&direction=sale&from=2026-11-01',
        ]}
      >
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    expect(
      await screen.findByText(
        'No orders match: Fulfilled, Sales only and Expected from Nov 1, 2026.',
      ),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Show all orders' }));

    await expect.poll(() => asked.at(-1)?.get('status')).toBe('all');
    expect([...asked.at(-1)!.keys()]).toEqual(['status']);
    expect(
      screen.getByRole('button', { name: 'All', pressed: true }),
    ).toBeVisible();
  });

  // A search on Open names Open with it, since a finished order would
  // match on All; Show all orders empties the search too.
  it('says a search found nothing with Open on, and clears it with Show all orders', async () => {
    const user = userEvent.setup();
    const asked: URLSearchParams[] = [];
    server.use(
      http.get('/api/v1/orders', ({ request }) => {
        asked.push(new URL(request.url).searchParams);
        return HttpResponse.json({ entries: [], nextCursor: null });
      }),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders?search=zzz']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    expect(
      await screen.findByText('Nothing matches “zzz” with Open on.'),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Show all orders' }));

    // The search empties a moment after the filters, as typing does.
    await expect.poll(() => asked.at(-1)?.toString()).toBe('status=all');
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('');
  });

  // Open alone, as the list opens: what to do first, with no Show all.
  it('says nothing is open, with no Show all orders, as the list opens', async () => {
    server.use(
      http.get('/api/v1/orders', () =>
        HttpResponse.json({ entries: [], nextCursor: null }),
      ),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    expect(await screen.findByText(/^Nothing open\./)).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Show all orders' }),
    ).not.toBeInTheDocument();
  });

  // Sales and purchases listed together: the filter speaks of both.
  it('names the filter for both directions while neither is chosen', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/orders', () =>
        HttpResponse.json({ entries: [], nextCursor: null }),
      ),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    const select = await screen.findByRole('combobox', {
      name: /^Receiving or shipping/,
    });
    expect(select).toHaveTextContent('Any');
    await user.click(select);
    expect(
      screen.getAllByRole('option').map((option) => option.textContent),
    ).toEqual([
      'Any',
      'Not received or shipped',
      'Partly received or shipped',
      'All received or shipped',
    ]);
  });

  /**
   * The panel's second blocker (ADR-091): a role that cannot raise an
   * order finds one quiet line where the button would be, and whom to ask.
   */
  it('says whom to ask where Raise an order would be, for a role that cannot', async () => {
    server.use(
      http.get('/api/v1/orders', () =>
        HttpResponse.json({ entries: [], nextCursor: null }),
      ),
      http.get('/api/v1/account/membership', () =>
        HttpResponse.json({
          roles: [{ name: 'Viewer', description: null }],
          holdsEverything: false,
          whomToAsk: [
            { id: 'user-1', name: 'Mei Lin' },
            { id: 'user-2', name: 'David Park' },
          ],
        }),
      ),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );

    expect(
      await screen.findByText(
        'Your role does not include raising orders. To do more, ask Mei Lin or David Park.',
      ),
    ).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Raise an order' })).toBeNull();
  });

  it('offers Raise an order, and no such line, to a role that can', async () => {
    const membership = vi.fn();
    server.use(
      http.get('/api/v1/orders', () =>
        HttpResponse.json({ entries: [], nextCursor: null }),
      ),
      http.get('/api/v1/account/membership', () => {
        membership();
        return HttpResponse.json({});
      }),
    );

    renderWithAuth(
      <MemoryRouter initialEntries={['/orders']}>
        <OrdersPage />
      </MemoryRouter>,
      { permissions: ['orders.view', 'orders.create'] },
    );

    expect(
      await screen.findByRole('link', { name: 'Raise an order' }),
    ).toBeVisible();
    expect(screen.queryByText(/Your role does not include/)).toBeNull();
    expect(membership).not.toHaveBeenCalled();
  });
});
