import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { OrderSummary } from '../api/types.gen';
import { server } from '../test/setup';
import { NewSupplierReturnDialog } from './new-supplier-return-dialog';

const RECEIVED = {
  id: 'po-31',
  number: 'PO-000031',
  status: 'confirmed',
  partnerName: 'Pacific Extracts',
} as OrderSummary;

describe('NewSupplierReturnDialog', () => {
  it('offers the purchases the server says goods may go back from, asking for them by that rule', async () => {
    const user = userEvent.setup();
    const asked: URL[] = [];
    server.use(
      http.get('/api/v1/orders', ({ request }) => {
        asked.push(new URL(request.url));
        return HttpResponse.json({ entries: [RECEIVED], nextCursor: null });
      }),
    );
    render(
      <MemoryRouter>
        <NewSupplierReturnDialog canSeePrices onClose={() => undefined} />
      </MemoryRouter>,
    );

    await user.click(await screen.findByLabelText('Purchase'));
    expect(
      await screen.findByRole('option', {
        name: 'PO-000031 · Pacific Extracts',
      }),
    ).toBeVisible();
    await waitFor(() => expect(asked.length).toBeGreaterThan(0));
    expect(asked.at(-1)!.searchParams.get('returnable')).toBe('true');
    expect(asked.at(-1)!.searchParams.get('direction')).toBe('purchase');
  });
});
