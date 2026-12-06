import { render, screen, waitFor, within } from '@testing-library/react';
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
  it('names its choice, chooses neither for the person, and Continue says to choose, focus on the first', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <NewSupplierReturnDialog canSeePrices onClose={() => undefined} />
      </MemoryRouter>,
    );

    const choice = screen.getByRole('radiogroup', {
      name: 'Where the goods came from',
    });
    const [fromPurchase, noPurchase] = within(choice).getAllByRole('radio');
    expect(fromPurchase).not.toBeChecked();
    expect(noPurchase).not.toBeChecked();
    // No purchase is asked for until From a purchase is chosen.
    expect(screen.queryByLabelText('Purchase')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(
      screen.getByText('Choose From a purchase, or No purchase order.'),
    ).toBeVisible();
    expect(fromPurchase).toHaveFocus();
  });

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

    await user.click(await screen.findByLabelText('From a purchase'));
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
