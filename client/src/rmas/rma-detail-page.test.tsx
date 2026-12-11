import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { Location } from '../api/types.gen';
import { rmaDetail, rmaSummary } from '../test/factories';
import { HOLDER_PLACES } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { RmaDetailPage } from './rma-detail-page';

/** The board's RMA-000012: 5 expected, 2 back, 3 still to come. */
const SUMMARY = rmaSummary();

const RMA = rmaDetail();

const BIN: Location = {
  id: 'loc-returns',
  type: 'bin',
  name: 'Returns',
  code: null,
  parentId: null,
  isAvailable: false,
  isActive: true,
  holder: null,
  address: null,
};

/** The RMA, a second open one on its order, and what the order shipped. */
function answer() {
  server.use(
    http.get('/api/v1/return-authorizations/rma-12', () =>
      HttpResponse.json({ returnAuthorization: RMA }),
    ),
    http.get('/api/v1/return-authorizations', () =>
      HttpResponse.json({
        entries: [{ ...SUMMARY, id: 'rma-14', number: 'RMA-000014' }, SUMMARY],
        nextCursor: null,
      }),
    ),
    http.get('/api/v1/orders/so-9/returns/returnable', () =>
      HttpResponse.json([]),
    ),
    http.get('/api/v1/locations', () => HttpResponse.json([BIN])),
  );
}

function renderAt(permissions: string[]) {
  return renderWithAuth(
    <MemoryRouter initialEntries={['/return-authorizations/rma-12']}>
      <Routes>
        <Route path="/return-authorizations/:id" element={<RmaDetailPage />} />
      </Routes>
    </MemoryRouter>,
    { permissions },
  );
}

const READS = ['orders.view', 'return_authorizations.view'];

describe('An authorization’s page (#671’s 5)', () => {
  /**
   * Its goods in one line, as the server sums them, and Take a return…,
   * which opens the order's dialog with this authorization chosen among
   * the order's two open ones, where a sentence once sent the person to
   * the order.
   */
  it('says its goods expected, back and still to come, and opens Take a return… with it chosen', async () => {
    const user = userEvent.setup();
    answer();
    let placesRead = 0;
    server.use(
      http.get('/api/v1/locations', () => {
        placesRead += 1;
        return HttpResponse.json([BIN]);
      }),
    );
    renderAt([...READS, 'orders.receive', 'locations.view']);

    expect(
      await screen.findByText('5 expected, 2 back, 3 still to come'),
    ).toBeVisible();
    expect(
      screen.queryByText(/Goods come back through Take a return/),
    ).not.toBeInTheDocument();
    // The places are read for Take a return, not with the page.
    expect(placesRead).toBe(0);

    await user.click(screen.getByRole('button', { name: 'Take a return…' }));
    await waitFor(() => expect(placesRead).toBe(1));

    const dialog = await screen.findByRole('dialog', {
      name: 'Take a return',
    });
    expect(
      await within(dialog).findByRole('combobox', {
        name: /Return authorization/,
      }),
    ).toHaveTextContent('RMA-000012 · 3 still expected');

    // Cancel's focus on the button is the browser test's (row 16).
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  // Put it in offers our own places alone, by the one read of places:
  // goods come back to a shelf of ours, never to whoever holds goods lent
  // (ADR-099, R1).
  it('offers Take a return… no place that stands for whoever holds goods lent', async () => {
    const user = userEvent.setup();
    answer();
    server.use(
      http.get('/api/v1/locations', () =>
        HttpResponse.json([BIN, ...HOLDER_PLACES]),
      ),
    );
    renderAt([...READS, 'orders.receive', 'locations.view']);

    await user.click(
      await screen.findByRole('button', { name: 'Take a return…' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Take a return',
    });
    await user.click(
      await within(dialog).findByRole('combobox', { name: /Put it in/ }),
    );
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Returns (not available)',
    ]);
  });

  /**
   * The item by its name in the reader's language, as the server sends
   * it, then its code in grey (#296): a reader in Chinese knows the
   * capsules by name, not by FOCUS-60CT.
   */
  it('names each line’s item as the server sends it, its code after', async () => {
    answer();
    renderAt(READS);

    const row = (await screen.findByText(/专注胶囊 \(60粒\)/)).closest('tr')!;
    expect(row).toHaveTextContent(/^专注胶囊 \(60粒\) · FOCUS-60CT/);
  });

  /** Whoever may not take goods back is told where it is done instead. */
  it('tells a reader who may not take a return where the goods come back', async () => {
    answer();
    renderAt(READS);

    expect(
      await screen.findByText('5 expected, 2 back, 3 still to come'),
    ).toBeVisible();
    expect(
      screen.getByText(/Goods come back through Take a return on the order/),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Take a return…' }),
    ).not.toBeInTheDocument();
  });

  /** Everything back: no next box to take, and no sentence about one. */
  it('offers no Take a return… once everything is back', async () => {
    answer();
    server.use(
      http.get('/api/v1/return-authorizations/rma-12', () =>
        HttpResponse.json({
          returnAuthorization: {
            ...RMA,
            quantities: {
              ...RMA.quantities!,
              back: '5.0000',
              toCome: '0.0000',
            },
            allBack: true,
          },
        }),
      ),
    );
    renderAt([...READS, 'orders.receive', 'locations.view']);

    expect(
      await screen.findByText('5 expected, 5 back, 0 still to come'),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Take a return…' }),
    ).not.toBeInTheDocument();
  });
});
