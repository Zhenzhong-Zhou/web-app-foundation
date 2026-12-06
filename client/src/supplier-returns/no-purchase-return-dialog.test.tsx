import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { Partner } from '../api/types.gen';
import { server } from '../test/setup';
import { NoPurchaseReturnDialog } from './no-purchase-return-dialog';

const partner = (id: string, name: string): Partner => ({
  id,
  name,
  code: null,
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
});

const ITEM = {
  variantId: 'v-cap',
  sku: 'CAP-38',
  name: 'Bottle caps 38 mm',
  tracksLots: false,
};

function renderDialog(canSeePrices: boolean) {
  return render(
    <MemoryRouter initialEntries={['/inventory']}>
      <Routes>
        <Route
          path="/inventory"
          element={
            <NoPurchaseReturnDialog
              item={ITEM}
              suggestedPartnerId="lakeshore"
              canSeePrices={canSeePrices}
              onClose={() => undefined}
            />
          }
        />
        <Route path="/supplier-returns/:id" element={<p>The return</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('NoPurchaseReturnDialog', () => {
  it('offers first whoever the stock was received from, and sends the supplier, the quantity and the typed price', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.get('/api/v1/partners', () =>
        HttpResponse.json([
          partner('acme', 'Acme Supplies'),
          partner('lakeshore', 'Lakeshore Packaging'),
        ]),
      ),
      http.post('/api/v1/supplier-returns/preview', () =>
        HttpResponse.json({
          credit: {
            lines: [
              {
                variantId: 'v-cap',
                unitPrice: '5.00',
                currency: 'CAD',
                amount: '100.00',
              },
            ],
            creditExpected: [{ currency: 'CAD', amount: '100.00' }],
          },
        }),
      ),
      http.post('/api/v1/supplier-returns', async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(
          { supplierReturn: { id: 'sr-8' } },
          { status: 201 },
        );
      }),
    );
    renderDialog(true);

    const supplier = screen.getByRole('combobox', { name: /^Supplier/ });
    await waitFor(() => expect(supplier).toHaveValue('Lakeshore Packaging'));
    expect(
      screen.getByText(
        'First in the list: whoever this stock was received from.',
      ),
    ).toBeVisible();

    await user.type(screen.getByLabelText('Quantity'), '20');
    await user.type(screen.getByLabelText('Unit price'), '5.00');
    await user.type(screen.getByLabelText('Currency'), 'cad');
    await user.click(screen.getByLabelText('Reason, CAP-38'));
    await user.click(
      await screen.findByRole('option', { name: 'Too many delivered' }),
    );
    // Nothing is chosen for a new line: the answer wanted too.
    await user.click(screen.getByLabelText('Answer wanted, CAP-38'));
    await user.click(await screen.findByRole('option', { name: 'Credit' }));

    await waitFor(() =>
      expect(screen.getByTestId('credit-expected')).toHaveTextContent(
        'CA$100.00',
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Raise return' }));

    expect(await screen.findByText('The return')).toBeVisible();
    expect(sent).toEqual([
      {
        partnerId: 'lakeshore',
        lines: [
          {
            variantId: 'v-cap',
            quantity: '20',
            reason: 'too_many',
            answerWanted: 'credit',
            unitPrice: '5.00',
            currency: 'CAD',
          },
        ],
      },
    ]);
  });

  it('says what each field needs at the field, focus on the first, and sends nothing', async () => {
    const user = userEvent.setup();
    let raised = 0;
    server.use(
      http.get('/api/v1/partners', () => HttpResponse.json([])),
      http.post('/api/v1/supplier-returns', () => {
        raised += 1;
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    render(
      <MemoryRouter>
        <NoPurchaseReturnDialog
          item={ITEM}
          canSeePrices={false}
          onClose={() => undefined}
        />
      </MemoryRouter>,
    );

    await user.type(screen.getByLabelText('Unit price'), '5.00');
    await user.click(screen.getByRole('button', { name: 'Raise return' }));

    expect(
      screen.getByText('Choose the supplier the goods go back to.'),
    ).toBeVisible();
    expect(screen.getByText('Type a quantity.')).toBeVisible();
    expect(
      screen.getByText('Give the price’s currency, such as CAD.'),
    ).toBeVisible();
    expect(screen.getByRole('combobox', { name: /^Supplier/ })).toHaveFocus();
    expect(screen.queryByTestId('credit-expected')).not.toBeInTheDocument();
    expect(raised).toBe(0);
  });

  it('says under Note that the paper prints it', () => {
    server.use(http.get('/api/v1/partners', () => HttpResponse.json([])));
    render(
      <MemoryRouter>
        <NoPurchaseReturnDialog
          item={ITEM}
          canSeePrices={false}
          onClose={() => undefined}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('textbox', { name: 'Note' }),
    ).toHaveAccessibleDescription(
      'The paper prints it, so the supplier reads it.',
    );
  });
});
