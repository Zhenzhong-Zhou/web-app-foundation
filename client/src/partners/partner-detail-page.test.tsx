import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { PartnerDetail } from '../api/types.gen';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { PartnerDetailPage } from './partner-detail-page';

const PARTNER: PartnerDetail = {
  id: 'partner-1',
  name: 'Prairie Naturals Wholesale',
  code: 'PRAIRIE',
  taxId: null,
  salePriceListId: null,
  purchasePriceListId: null,
  documentLanguage: null,
  documentSecondLanguage: null,
  minDaysLeft: null,
  notes: null,
  isActive: true,
  isCustomer: false,
  isSupplier: false,
  countsAsCustomer: false,
  countsAsSupplier: false,
  addresses: [],
  contacts: [],
};

function renderPage(partner: PartnerDetail) {
  server.use(
    http.get('/api/v1/partners/partner-1', () => HttpResponse.json(partner)),
  );
  renderWithAuth(
    <MemoryRouter initialEntries={['/partners/partner-1']}>
      <Routes>
        <Route path="/partners/:id" element={<PartnerDetailPage />} />
      </Routes>
    </MemoryRouter>,
    { permissions: ['partners.view'] },
  );
}

/** The title's row: the name, and what reads beside it. */
async function titleRow() {
  const heading = await screen.findByRole('heading', { level: 1 });
  return heading.parentElement as HTMLElement;
}

/**
 * A partner's labels (ADR-026, amended for #818, R4): Customer and
 * Supplier beside its name, by what the server says it counts as, its
 * mark or its orders and runs, never by the marks alone.
 */
describe('PartnerDetailPage', () => {
  it('shows Customer and Supplier beside the name by what it counts as', async () => {
    renderPage({
      ...PARTNER,
      // Counted by its orders, not ticked: the label shows all the same.
      countsAsCustomer: true,
      isSupplier: true,
      countsAsSupplier: true,
    });

    const row = await titleRow();
    expect(
      within(row).getByRole('heading', { name: 'Prairie Naturals Wholesale' }),
    ).toBeVisible();
    expect(within(row).getByText('Customer')).toBeVisible();
    expect(within(row).getByText('Supplier')).toBeVisible();
  });

  it('shows no label for a partner counting as neither, and Retired as before', async () => {
    renderPage({ ...PARTNER, isActive: false });

    const row = await titleRow();
    expect(within(row).getByText('Retired')).toBeVisible();
    expect(within(row).queryByText('Customer')).not.toBeInTheDocument();
    expect(within(row).queryByText('Supplier')).not.toBeInTheDocument();
  });
});
