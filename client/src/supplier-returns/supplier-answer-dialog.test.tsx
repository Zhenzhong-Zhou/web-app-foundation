import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type {
  SupplierReturnDetail,
  SupplierReturnLine,
} from '../api/types.gen';
import { organizationToday } from '../lib/time-zone';
import { server } from '../test/setup';
import { SupplierAnswerDialog } from './supplier-answer-dialog';

const VITAMIN: SupplierReturnLine = {
  id: 'srl-1',
  orderLineId: 'line-vitc',
  variantId: 'v-vitc',
  productId: 'p-vitc',
  sku: 'VITC-100',
  description: 'Vitamin C 500 mg, 100 tablets',
  quantity: '12.0000',
  reason: 'damaged',
  answerWanted: 'credit',
  answer: null,
  replacementToCome: null,
  unitPrice: '4.2000',
  currency: 'CAD',
  amount: '50.40',
  lots: [
    {
      lotId: 'lot-0402',
      code: 'VC-0402',
      supplierLot: null,
      expiresAt: '2027-06-30',
      quantity: '12.0000',
    },
  ],
  pickable: '0.0000',
  pickableAt: [],
};

const SYRUP: SupplierReturnLine = {
  ...VITAMIN,
  id: 'srl-2',
  orderLineId: 'line-eld',
  variantId: 'v-eld',
  productId: 'p-eld',
  sku: 'ELD-250',
  description: 'Elderberry syrup 250 ml',
  quantity: '4.0000',
  answerWanted: 'replace',
  unitPrice: '2.0000',
  amount: '8.00',
  lots: [],
};

/** A return waiting for Pacific Extracts, as the fourth board draws it. */
const SENT: SupplierReturnDetail = {
  id: 'sr-7',
  number: 'SR-000007',
  status: 'sent',
  partnerId: 'pacific',
  partnerName: 'Pacific Extracts',
  orderId: 'po-31',
  orderNumber: 'PO-000031',
  supplierReturnNumber: 'PX-RMA-8821',
  note: null,
  raisedByName: 'Demo Owner',
  createdAt: '2026-12-04T18:00:00.000Z',
  closedAt: null,
  cancelledAt: null,
  carrier: 'Purolator',
  trackingNumber: null,
  collectedBy: null,
  shippedAt: '2026-12-05T18:00:00.000Z',
  shippedByName: 'Dock Hand',
  undoneAt: null,
  undoneByName: null,
  undoReason: null,
  daysWaiting: null,
  lines: [VITAMIN, SYRUP],
  creditExpected: [{ currency: 'CAD', amount: '50.40' }],
  valueLeft: { currency: 'CAD', amount: '58.40' },
  difference: null,
  credits: [],
};

function renderDialog(supplierReturn: SupplierReturnDetail = SENT) {
  const onAnswered = vi.fn(() => Promise.resolve());
  render(
    <MemoryRouter>
      <SupplierAnswerDialog
        open
        supplierReturn={supplierReturn}
        onClose={() => undefined}
        onAnswered={onAnswered}
      />
    </MemoryRouter>,
  );
  return { onAnswered };
}

/** What Save the answer sends, kept as it arrives. */
function answered() {
  const sent: unknown[] = [];
  server.use(
    http.post('/api/v1/supplier-returns/sr-7/answer', async ({ request }) => {
      sent.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return sent;
}

describe('SupplierAnswerDialog', () => {
  it('opens with each line’s answer as it was asked, focus on the first, and what each expects as the server sent it', async () => {
    renderDialog();

    const dialog = await screen.findByRole('dialog', {
      name: 'Record the supplier’s answer · SR-000007',
    });
    const first = within(dialog).getByRole('combobox', {
      name: 'Answer, VITC-100',
    });
    await waitFor(() => expect(first).toHaveFocus());
    expect(first).toHaveTextContent('Credit');
    expect(
      within(dialog).getByRole('combobox', { name: 'Answer, ELD-250' }),
    ).toHaveTextContent('Replace');
    expect(
      within(dialog).getByText(
        'Pacific Extracts. What they agreed, for each line.',
      ),
    ).toBeVisible();
    expect(within(dialog).getByText('CA$50.40')).toBeVisible();
    expect(within(dialog).getByText('4 to come again')).toBeVisible();
    // The credit in the line's own currency, dated today, a credit note.
    const credit = within(dialog).getByRole('group', { name: 'Credit in CAD' });
    expect(within(credit).getByLabelText(/^Currency/)).toHaveValue('CAD');
    expect(within(credit).getByLabelText(/^Currency/)).toBeDisabled();
    expect(within(credit).getByLabelText(/^Date/)).toHaveValue(
      organizationToday(),
    );
    expect(
      within(credit).getByRole('combobox', { name: 'How the credit came' }),
    ).toHaveTextContent('Credit note');
    expect(within(credit).getByText('Expected CA$50.40')).toBeVisible();
  });

  it('sends every line’s answer and how the credit came, and closes', async () => {
    const user = userEvent.setup();
    const sent = answered();
    const { onAnswered } = renderDialog();

    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('combobox', { name: 'How the credit came' }),
    );
    await user.click(screen.getByRole('option', { name: 'Refund' }));
    await user.type(
      within(dialog).getByLabelText('Their reference'),
      ' RF-88 ',
    );
    await user.type(
      within(dialog).getByLabelText(/^Amount, before tax/),
      '50.40',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Save the answer' }),
    );

    await waitFor(() => expect(onAnswered).toHaveBeenCalled());
    expect(sent).toEqual([
      {
        lines: [
          { lineId: 'srl-1', answer: 'credit' },
          { lineId: 'srl-2', answer: 'replace' },
        ],
        credits: [
          {
            currency: 'CAD',
            kind: 'refund',
            reference: 'RF-88',
            creditDate: organizationToday(),
            amount: '50.40',
          },
        ],
      },
    ]);
  });

  it('says in amber where less came than expected, never drawing how much less, and sends why', async () => {
    const user = userEvent.setup();
    const sent = answered();
    renderDialog();

    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(/^Amount, before tax/),
      '45.40',
    );
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Less than expected. Expected CA$50.40.',
    );
    // No sum or difference on the screen (ADR-055): the page's, once saved.
    expect(within(dialog).queryByText(/CA\$5\.00/)).not.toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText(/^Amount, before tax/));
    await user.type(within(dialog).getByLabelText(/^Amount, before tax/), '60');
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'More than expected. Expected CA$50.40.',
    );
    await user.clear(within(dialog).getByLabelText(/^Amount, before tax/));
    await user.type(
      within(dialog).getByLabelText(/^Amount, before tax/),
      '45.40',
    );
    await user.type(
      within(dialog).getByLabelText('Why it differs'),
      'Restocking fee, 10%',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Save the answer' }),
    );

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      credits: [
        {
          currency: 'CAD',
          amount: '45.40',
          note: 'Restocking fee, 10%',
        },
      ],
    });
  });

  it('says at its field what the credit needs, focus on it, and sends nothing', async () => {
    const user = userEvent.setup();
    const sent = answered();
    renderDialog();

    const dialog = await screen.findByRole('dialog');
    await user.type(
      within(dialog).getByLabelText(/^Amount, before tax/),
      'abc',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Save the answer' }),
    );

    const amount = within(dialog).getByLabelText(/^Amount, before tax/);
    await waitFor(() => expect(amount).toHaveFocus());
    expect(amount).toHaveAccessibleDescription(
      'Type the amount they credited, before tax, as a number such as 45.40.',
    );
    expect(sent).toEqual([]);
  });

  it('asks no credit where no line says Credit, and a credit in each currency a line says Credit in', async () => {
    const user = userEvent.setup();
    const sent = answered();
    const USD: SupplierReturnLine = {
      ...SYRUP,
      id: 'srl-3',
      sku: 'GLV-01',
      description: 'Gloves',
      answerWanted: 'credit',
      currency: 'USD',
      amount: '12.00',
    };
    renderDialog({
      ...SENT,
      lines: [VITAMIN, USD],
      creditExpected: [
        { currency: 'CAD', amount: '50.40' },
        { currency: 'USD', amount: '12.00' },
      ],
    });

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Credit in CAD')).toBeVisible();
    expect(within(dialog).getByText('Credit in USD')).toBeVisible();

    // Gloves answered Nothing: no USD credit is asked.
    await user.click(
      within(dialog).getByRole('combobox', { name: 'Answer, GLV-01' }),
    );
    await user.click(screen.getByRole('option', { name: 'Nothing' }));
    expect(
      within(dialog).queryByRole('group', { name: 'Credit in USD' }),
    ).not.toBeInTheDocument();

    // The vitamin answered Replace: no credit at all.
    await user.click(
      within(dialog).getByRole('combobox', { name: 'Answer, VITC-100' }),
    );
    await user.click(screen.getByRole('option', { name: 'Replace' }));
    expect(
      within(dialog).queryByLabelText(/^Amount, before tax/),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByText('12 to come again')).toBeVisible();
    await user.click(
      within(dialog).getByRole('button', { name: 'Save the answer' }),
    );

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toEqual({
      lines: [
        { lineId: 'srl-1', answer: 'replace' },
        { lineId: 'srl-3', answer: 'none' },
      ],
    });
  });

  it('says in amber under a line shipped back to be replaced, answered otherwise, how many its purchase still expects, a link to it, never holding back the save (S19a)', async () => {
    const user = userEvent.setup();
    const sent = answered();
    const { onAnswered } = renderDialog({
      ...SENT,
      lines: [VITAMIN, { ...SYRUP, replacementToCome: '4.0000' }],
    });

    const dialog = await screen.findByRole('dialog');
    // Answered Replace, as asked: the purchase expects it, nothing said.
    expect(within(dialog).queryByRole('alert')).toBeNull();

    const syrup = within(dialog).getByRole('combobox', {
      name: 'Answer, ELD-250',
    });
    await user.click(syrup);
    await user.click(screen.getByRole('option', { name: 'Credit' }));
    const amber = within(dialog).getByRole('alert');
    expect(amber).toHaveTextContent(
      'PO-000031 still expects 4 to replace these. If none will come, Close short on the purchase’s line ends the wait.',
    );
    expect(
      within(amber).getByRole('link', { name: 'PO-000031' }),
    ).toHaveAttribute('href', '/orders/po-31');

    await user.click(syrup);
    await user.click(screen.getByRole('option', { name: 'Replace' }));
    expect(within(dialog).queryByRole('alert')).toBeNull();

    await user.click(syrup);
    await user.click(screen.getByRole('option', { name: 'Nothing' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'PO-000031 still expects 4 to replace these.',
    );
    await user.type(
      within(dialog).getByLabelText(/^Amount, before tax/),
      '50.40',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Save the answer' }),
    );
    await waitFor(() => expect(onAnswered).toHaveBeenCalled());
    expect(sent).toEqual([
      expect.objectContaining({
        lines: [
          { lineId: 'srl-1', answer: 'credit' },
          { lineId: 'srl-2', answer: 'none' },
        ],
      }),
    ]);
  });

  it('asks the currency of a credit no priced line names, and says a refusal above the form', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('/api/v1/supplier-returns/sr-7/answer', () =>
        HttpResponse.json(
          {
            statusCode: 400,
            message:
              'The credit currency must be a currency code, such as CAD.',
          },
          { status: 400 },
        ),
      ),
    );
    const UNPRICED: SupplierReturnLine = {
      ...VITAMIN,
      unitPrice: null,
      currency: null,
      amount: null,
    };
    renderDialog({
      ...SENT,
      orderId: null,
      orderNumber: null,
      lines: [UNPRICED],
      creditExpected: [],
      valueLeft: null,
    });

    const dialog = await screen.findByRole('dialog');
    const credit = within(dialog).getByRole('group', { name: 'Credit' });
    const currency = within(credit).getByLabelText(/^Currency/);
    expect(currency).toBeEnabled();
    await user.type(within(credit).getByLabelText(/^Amount, before tax/), '20');
    await user.click(
      within(dialog).getByRole('button', { name: 'Save the answer' }),
    );
    await waitFor(() => expect(currency).toHaveFocus());
    expect(currency).toHaveAccessibleDescription(
      'Give the credit’s currency, such as CAD.',
    );

    await user.type(currency, 'xyz');
    await user.click(
      within(dialog).getByRole('button', { name: 'Save the answer' }),
    );
    expect(
      await within(dialog).findByText(
        'The credit currency must be a currency code, such as CAD.',
      ),
    ).toBeVisible();
  });
});
