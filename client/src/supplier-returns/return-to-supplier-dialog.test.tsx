import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type {
  SupplierReturnablePurchase,
  SupplierReturnCreditPreview,
} from '../api/types.gen';
import { server } from '../test/setup';
import { ReturnToSupplierDialog } from './return-to-supplier-dialog';

const PURCHASE: SupplierReturnablePurchase = {
  orderId: 'po-31',
  orderNumber: 'PO-000031',
  status: 'confirmed',
  partnerId: 'pacific',
  partnerName: 'Pacific Extracts',
  lines: [
    {
      orderLineId: 'line-vitc',
      variantId: 'v-vitc',
      productId: 'p-vitc',
      sku: 'VITC-100',
      description: 'Vitamin C 500 mg, 100 tablets',
      tracksLots: true,
      received: '100.0000',
      onReturns: '0.0000',
      canStillGo: '100.0000',
      unitPrice: '4.2000',
      currency: 'CAD',
      lots: [
        {
          lotId: 'lot-0402',
          code: 'VC-0402',
          supplierLot: 'L2611-A',
          expiresAt: '2027-06-30',
          came: '60.0000',
          onReturns: '12.0000',
          canStillGo: '48.0000',
          onHand: '52.0000',
          places: [
            {
              locationId: 'quarantine',
              locationName: 'Quarantine',
              locationCode: null,
              locationPath: ['Main'],
              isAvailable: false,
              quantity: '8.0000',
            },
          ],
        },
        {
          lotId: 'lot-0403',
          code: 'VC-0403',
          supplierLot: null,
          // Expired: it goes back first, and reads so.
          expiresAt: '2026-01-31',
          came: '40.0000',
          onReturns: '0.0000',
          canStillGo: '40.0000',
          onHand: '40.0000',
          places: [],
        },
      ],
    },
    {
      orderLineId: 'line-cap',
      variantId: 'v-cap',
      productId: 'p-cap',
      sku: 'CAP-38',
      description: 'Bottle caps 38 mm',
      tracksLots: false,
      received: '500.0000',
      onReturns: '460.0000',
      canStillGo: '40.0000',
      unitPrice: '0.0500',
      currency: 'CAD',
      lots: [],
    },
  ],
};

const preview = (amount: string): { credit: SupplierReturnCreditPreview } => ({
  credit: {
    lines: [
      {
        variantId: 'v-vitc',
        unitPrice: '4.2000',
        currency: 'CAD',
        amount,
      },
    ],
    creditExpected: [{ currency: 'CAD', amount }],
  },
});

function renderDialog({
  canSeePrices = true,
  focusLotId,
}: { canSeePrices?: boolean; focusLotId?: string } = {}) {
  return render(
    <MemoryRouter initialEntries={['/orders/po-31']}>
      <Routes>
        <Route
          path="/orders/po-31"
          element={
            <ReturnToSupplierDialog
              open
              orderId="po-31"
              focusLotId={focusLotId}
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

function returnable() {
  return http.get('/api/v1/supplier-returns/returnable/po-31', () =>
    HttpResponse.json({ purchase: PURCHASE }),
  );
}

/** A line's reason and answer wanted, chosen as a person would. */
async function chooseTerms(
  user: ReturnType<typeof userEvent.setup>,
  sku: string,
  reason: string,
  answer: string,
) {
  await user.click(screen.getByLabelText(`Reason, ${sku}`));
  await user.click(await screen.findByRole('option', { name: reason }));
  await user.click(screen.getByLabelText(`Answer wanted, ${sku}`));
  await user.click(await screen.findByRole('option', { name: answer }));
}

describe('ReturnToSupplierDialog', () => {
  it('lists only what the purchase received, each lot with how much came, is on hand and where, focus on the first quantity', async () => {
    server.use(returnable());
    renderDialog();

    const first = await screen.findByLabelText('Return from lot VC-0402');
    await waitFor(() => expect(first).toHaveFocus());
    expect(
      screen.getByText('100 received, 0 already on returns, 100 can still go'),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'VC-0402' })).toHaveAttribute(
      'href',
      '/lots/lot-0402',
    );
    expect(screen.getByText('Supplier’s lot L2611-A')).toBeVisible();
    expect(screen.getByText('Not available')).toBeVisible();
    expect(screen.getByLabelText('Return CAP-38')).toBeVisible();
  });

  it('marks an expired lot as the rest of the app does', async () => {
    server.use(returnable());
    renderDialog();

    const row = (await screen.findByRole('link', { name: 'VC-0403' })).closest(
      'tr',
    )!;
    expect(within(row).getByText(/^Expired/)).toBeVisible();
  });

  it('puts the focus on the lot a lot’s page chose', async () => {
    server.use(returnable());
    renderDialog({ focusLotId: 'lot-0403' });

    const chosen = await screen.findByLabelText('Return from lot VC-0403');
    await waitFor(() => expect(chosen).toHaveFocus());
  });

  it('says nothing can go back where nothing on the purchase can, and keeps Raise return off', async () => {
    server.use(
      http.get('/api/v1/supplier-returns/returnable/po-31', () =>
        HttpResponse.json({
          purchase: {
            ...PURCHASE,
            lines: PURCHASE.lines.map((line) => ({
              ...line,
              onReturns: line.received,
              canStillGo: '0.0000',
            })),
          },
        }),
      ),
    );
    renderDialog();

    expect(
      await screen.findByText(
        'Nothing on PO-000031 can go back now: nothing was received on it, or all of it is already on returns.',
      ),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Raise return' })).toBeDisabled();
  });

  it('says at the field how much may still go, and sends nothing', async () => {
    const user = userEvent.setup();
    let raised = 0;
    server.use(
      returnable(),
      http.post('/api/v1/supplier-returns', () => {
        raised += 1;
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    renderDialog({ canSeePrices: false });

    const caps = await screen.findByLabelText('Return CAP-38');
    await user.type(caps, '41');
    // Less than came on it, more than another return leaves of it.
    await user.type(screen.getByLabelText('Return from lot VC-0402'), '49');
    await user.click(screen.getByRole('button', { name: 'Raise return' }));

    expect(
      screen.getByText(
        'Only 48 more of lot VC-0402 can go back on PO-000031. 60 came on it and 12 are already on returns.',
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        'Only 40 more of CAP-38 can go back on PO-000031. 500 were received and 460 are already on returns.',
      ),
    ).toBeVisible();
    // The first refused field, in the dialog's order.
    expect(screen.getByLabelText('Return from lot VC-0402')).toHaveFocus();
    expect(raised).toBe(0);
  });

  it('starts a line with no reason and no answer chosen, and refuses each at its field, sending nothing', async () => {
    const user = userEvent.setup();
    let raised = 0;
    server.use(
      returnable(),
      http.post('/api/v1/supplier-returns', () => {
        raised += 1;
        return HttpResponse.json({}, { status: 201 });
      }),
    );
    renderDialog({ canSeePrices: false });

    await user.type(await screen.findByLabelText('Return CAP-38'), '4');
    expect(screen.getByLabelText('Reason, CAP-38')).not.toHaveTextContent(
      'Damaged',
    );
    await user.click(screen.getByRole('button', { name: 'Raise return' }));

    expect(screen.getByText('Choose why it goes back.')).toBeVisible();
    expect(
      screen.getByText('Choose what you ask of the supplier.'),
    ).toBeVisible();
    await waitFor(() =>
      expect(screen.getByLabelText('Reason, CAP-38')).toHaveFocus(),
    );
    expect(raised).toBe(0);
  });

  it('says under Note that the paper prints it, and a refusal there takes its place', async () => {
    const user = userEvent.setup();
    server.use(returnable());
    renderDialog({ canSeePrices: false });

    const note = await screen.findByRole('textbox', { name: 'Note' });
    expect(note).toHaveAccessibleDescription(
      'The paper prints it, so the supplier reads it.',
    );

    await user.type(screen.getByLabelText('Return CAP-38'), '4');
    await chooseTerms(user, 'CAP-38', 'Other', 'Credit');
    await user.click(screen.getByRole('button', { name: 'Raise return' }));

    expect(note).toHaveAccessibleDescription(
      'A line whose reason is Other needs a note saying why it goes back.',
    );
  });

  it('sends each line’s lots or quantity with its reason and answer wanted, and opens the return raised', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      returnable(),
      http.post('/api/v1/supplier-returns', async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(
          { supplierReturn: { id: 'sr-7' } },
          { status: 201 },
        );
      }),
    );
    renderDialog({ canSeePrices: false });

    await user.type(
      await screen.findByLabelText('Return from lot VC-0402'),
      '12',
    );
    await chooseTerms(user, 'VITC-100', 'Damaged', 'Credit');
    await user.type(screen.getByLabelText('Return CAP-38'), '20');
    await chooseTerms(user, 'CAP-38', 'Too many delivered', 'Credit');
    await user.type(
      screen.getByLabelText('Supplier’s return number'),
      'PX-RMA-8821',
    );
    await user.click(screen.getByRole('button', { name: 'Raise return' }));

    expect(await screen.findByText('The return')).toBeVisible();
    expect(sent).toEqual([
      {
        orderId: 'po-31',
        supplierReturnNumber: 'PX-RMA-8821',
        lines: [
          {
            variantId: 'v-vitc',
            lots: [{ lotId: 'lot-0402', quantity: '12' }],
            reason: 'damaged',
            answerWanted: 'credit',
          },
          {
            variantId: 'v-cap',
            quantity: '20',
            reason: 'too_many',
            answerWanted: 'credit',
          },
        ],
      },
    ]);
  });

  it('shows the credit expected as the preview sent it, and never an answer for earlier quantities over a later one', async () => {
    const user = userEvent.setup();
    let releaseFirst: () => void = () => undefined;
    const firstHeld = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    server.use(
      returnable(),
      http.post('/api/v1/supplier-returns/preview', async ({ request }) => {
        const body = (await request.json()) as {
          lines: { lots: { quantity: string }[] }[];
        };
        const quantity = body.lines[0]!.lots[0]!.quantity;
        if (quantity === '1') {
          // The earlier question, answered after the later one.
          await firstHeld;
          return HttpResponse.json(preview('4.20'));
        }
        return HttpResponse.json(preview('50.40'));
      }),
    );
    renderDialog();

    const lot = await screen.findByLabelText('Return from lot VC-0402');
    await user.type(lot, '1');
    await chooseTerms(user, 'VITC-100', 'Damaged', 'Credit');
    // The earlier question is out once typing pauses.
    await new Promise((resolve) => setTimeout(resolve, 400));
    await user.type(lot, '2');

    const figure = screen.getByTestId('credit-expected');
    await waitFor(() => expect(figure).toHaveTextContent('CA$50.40'));
    expect(figure).toHaveAttribute('aria-busy', 'false');
    expect(
      screen.getByText('CA$50.40, at CA$4.20 each, the line’s price'),
    ).toBeVisible();

    releaseFirst();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(figure).toHaveTextContent('CA$50.40');
  });

  it('says a failed preview beside the figure, and still raises', async () => {
    const user = userEvent.setup();
    server.use(
      returnable(),
      http.post('/api/v1/supplier-returns/preview', () =>
        HttpResponse.json(
          { statusCode: 503, message: 'The server is busy.' },
          { status: 503 },
        ),
      ),
      http.post('/api/v1/supplier-returns', () =>
        HttpResponse.json({ supplierReturn: { id: 'sr-8' } }, { status: 201 }),
      ),
    );
    renderDialog();

    await user.type(await screen.findByLabelText('Return CAP-38'), '4');
    await chooseTerms(user, 'CAP-38', 'Damaged', 'Credit');
    expect(await screen.findByRole('status')).toHaveTextContent(
      /^Not worked out: .+ Raising works it out again\.$/,
    );
    await user.click(screen.getByRole('button', { name: 'Raise return' }));
    expect(await screen.findByText('The return')).toBeVisible();
  });

  it('neither asks nor draws the credit expected for a reader without prices', async () => {
    const user = userEvent.setup();
    let asked = 0;
    server.use(
      returnable(),
      http.post('/api/v1/supplier-returns/preview', () => {
        asked += 1;
        return HttpResponse.json(preview('0.20'));
      }),
    );
    renderDialog({ canSeePrices: false });

    await user.type(await screen.findByLabelText('Return CAP-38'), '4');
    await new Promise((resolve) => setTimeout(resolve, 400));

    expect(asked).toBe(0);
    expect(
      screen.queryByText('Credit expected, before tax'),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId('credit-expected')).not.toBeInTheDocument();
  });
});
