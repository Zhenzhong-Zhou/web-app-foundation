import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { RunListEntry } from '../api/types.gen';
import { OFFER_BACK } from '../lib/offer-back';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { ProductionOrdersPage } from './production-orders-page';

describe('ProductionOrdersPage', () => {
  // Home's Plan a run opens the dialog, not only the list (#502).
  it('opens Plan a run from ?plan; closing keeps the list, Back returns Home', async () => {
    server.use(
      http.get('/api/v1/production-orders', () =>
        HttpResponse.json({ entries: [], nextCursor: null }),
      ),
    );
    function Address() {
      const { search } = useLocation();
      return <output aria-label="address">{search}</output>;
    }
    renderWithAuth(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={
              <Link to="/production?plan" state={OFFER_BACK}>
                Plan
              </Link>
            }
          />
          <Route
            path="/production"
            element={
              <>
                <ProductionOrdersPage />
                <Address />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
      { permissions: ['production.view', 'production.create'] },
    );

    await userEvent.click(screen.getByRole('link', { name: 'Plan' }));
    const dialog = await screen.findByRole('dialog', { name: 'Plan a run' });
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    );

    await expect
      .poll(() => screen.queryByRole('dialog', { name: 'Plan a run' }))
      .toBeNull();
    expect(screen.getByRole('heading', { name: 'Production' })).toBeVisible();
    expect(
      screen.getByRole('status', { name: 'address' }),
    ).toBeEmptyDOMElement();

    await userEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByRole('link', { name: 'Plan' })).toBeVisible();
  });
});

/** A run as the list gives it, its item named for the reader (#783). */
const RUN: RunListEntry = {
  id: 'run-1',
  outputVariantId: 'variant-focus',
  bomId: null,
  partnerId: null,
  locationId: 'location-a',
  quantityPlanned: '500.0000',
  quantityProduced: '0.0000',
  status: 'draft',
  reference: null,
  licenceId: null,
  licenceNumber: null,
  licenceAuthority: null,
  licenceStatusAtRelease: null,
  licenceOverriddenBy: null,
  licenceOverrideReason: null,
  notes: null,
  createdAt: '2026-12-02T18:00:00.000Z',
  sku: 'FOCUS-60',
  productName: 'Focus',
  variantName: '60ct',
};

/** The list at `address`, its runs served by `entries`. */
function renderList(address: string, entries: RunListEntry[]) {
  const asked: string[] = [];
  server.use(
    http.get('/api/v1/production-orders', ({ request }) => {
      asked.push(new URL(request.url).search);
      return HttpResponse.json({ entries, nextCursor: null });
    }),
  );
  renderWithAuth(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route path="/production" element={<ProductionOrdersPage />} />
      </Routes>
    </MemoryRouter>,
    { permissions: ['production.view'] },
  );
  return asked;
}

describe('ProductionOrdersPage, its rows (#783)', () => {
  it('heads its columns Item, Reference, Status, Quantity, Produced, Made by and Created, the row’s Open last', async () => {
    renderList('/production', [RUN]);

    // A run planned with no reference, named by its item.
    expect(await screen.findByText('Focus (60ct)')).toBeVisible();
    const table = screen.getByRole('table', { name: 'Production' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((header) => header.textContent),
    ).toEqual([
      'Item',
      'Reference',
      'Status',
      'Quantity',
      'Produced',
      'Made by',
      'Created',
      '',
    ]);
    const [, row] = within(table).getAllByRole('row');
    const cells = within(row).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('Focus (60ct)FOCUS-60');
    // The SKU kept whole, as a reference (review 49).
    expect(within(cells[0]).getByText('FOCUS-60')).toHaveAttribute(
      'translate',
      'no',
    );
    expect(cells[1]).toHaveTextContent('—');
    expect(
      within(cells[7]).getByRole('link', { name: 'Open' }),
    ).toHaveAttribute('href', '/production/run-1');
  });

  it('names the filters a list left empty, and Show all runs clears them', async () => {
    const asked = renderList('/production?status=cancelled', []);

    expect(await screen.findByText('No runs match: Cancelled.')).toBeVisible();
    await userEvent.click(
      screen.getByRole('button', { name: 'Show all runs' }),
    );

    await expect.poll(() => asked.at(-1)).toBe('');
  });
});
