import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';

import { partnerRow } from '../test/factories';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { RecordBorrowedDialog } from './record-borrowed-dialog';

/** What a POST sent, in order. */
let sent: unknown[] = [];

beforeEach(() => {
  sent = [];
  server.use(
    http.get('/api/v1/partners', () =>
      HttpResponse.json([
        partnerRow({
          id: 'pacific',
          name: 'Pacific Labs',
          isSupplier: true,
        }),
        partnerRow({ id: 'gone', name: 'Gone Ltd', isActive: false }),
      ]),
    ),
    http.post('/api/v1/borrowed-records', async ({ request }) => {
      sent.push(await request.json());
      return HttpResponse.json(
        { borrowedRecord: { id: 'bw-1', number: 'BW-000001' } },
        { status: 201 },
      );
    }),
  );
});

function renderDialog() {
  return renderWithAuth(
    <MemoryRouter initialEntries={['/lent-records']}>
      <Routes>
        <Route
          path="/lent-records"
          element={<RecordBorrowedDialog onClose={() => undefined} />}
        />
        <Route path="/borrowed-records/:id" element={<p>The record</p>} />
      </Routes>
    </MemoryRouter>,
    { permissions: ['stock.view', 'stock.move', 'locations.view'] },
  );
}

describe('RecordBorrowedDialog', () => {
  it('opens on From, and refuses no owner, no why, no day to give back, a line with nothing said and no quantity, each at its field, nothing sent (R7; ADR-099’s table)', async () => {
    const user = userEvent.setup();
    renderDialog();

    const from = screen.getByRole('combobox', { name: 'From' });
    expect(from).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Record' }));

    expect(
      await screen.findByText('Choose whose goods they are.'),
    ).toBeVisible();
    expect(screen.getByText('Choose why the goods are here.')).toBeVisible();
    expect(
      screen.getByText('Choose the day to give the goods back.'),
    ).toBeVisible();
    expect(from).toHaveFocus();
    expect(sent).toEqual([]);

    await user.click(from);
    // A retired partner is never offered (ADR-026).
    expect(
      screen.queryByRole('option', { name: /Gone Ltd/ }),
    ).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /Pacific/ }));
    await user.click(screen.getByRole('combobox', { name: 'Why' }));
    await user.click(await screen.findByRole('option', { name: 'Other' }));
    await user.type(screen.getByLabelText(/Give back by/), '2099-01-15');
    await user.click(screen.getByRole('button', { name: 'Record' }));

    // Other needs the note first; then the line's own fields.
    expect(
      await screen.findByText(
        'Why is Other, so say in the note why the goods are here.',
      ),
    ).toBeVisible();
    await user.type(screen.getByRole('textbox', { name: 'Note' }), 'A trial');
    await user.click(screen.getByRole('button', { name: 'Record' }));
    expect(
      await screen.findByText('Say in a few words what it is.'),
    ).toBeVisible();
    expect(screen.getByText('Type a quantity.')).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'What' })).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('records a thing in words and an item of yours, each with how many, its lot or serial and the one place, and opens the record (R7, A6, E6; the table’s Record row)', async () => {
    const user = userEvent.setup();
    renderDialog();

    await user.click(screen.getByRole('combobox', { name: 'From' }));
    await user.click(await screen.findByRole('option', { name: /Pacific/ }));
    await user.click(screen.getByRole('combobox', { name: 'Why' }));
    await user.click(await screen.findByRole('option', { name: 'To use' }));
    await user.type(screen.getByLabelText(/Give back by/), '2099-01-15');

    await user.type(
      screen.getByRole('textbox', { name: 'What' }),
      'Moisture analyser, model MA-50',
    );
    await user.type(screen.getByRole('textbox', { name: 'How many' }), '1');
    await user.type(
      screen.getByRole('textbox', { name: 'Lot or serial' }),
      'SN 48-2231',
    );
    // The one place is chosen already.
    expect(screen.getByRole('combobox', { name: 'Kept at' })).toHaveTextContent(
      'Main Site',
    );

    await user.click(screen.getByRole('button', { name: 'Add another line' }));
    const items = screen.getAllByRole('radio', { name: 'An item of yours' });
    await user.click(items[1]!);
    const pickers = screen.getAllByRole('combobox', { name: 'What' });
    await user.click(pickers[0]!);
    await user.click(await screen.findByRole('option', { name: /PLAIN-1/ }));
    await user.type(
      screen.getAllByRole('textbox', { name: 'How many' })[1]!,
      '2',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Condition on arrival' }),
      'Good, with its case.',
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Their reference' }),
      'Loan 7731',
    );
    await user.click(screen.getByRole('button', { name: 'Record' }));

    expect(await screen.findByText('The record')).toBeVisible();
    expect(sent).toEqual([
      {
        partnerId: 'pacific',
        purpose: 'to_use',
        giveBackBy: '2099-01-15',
        theirReference: 'Loan 7731',
        conditionOnArrival: 'Good, with its case.',
        lines: [
          {
            description: 'Moisture analyser, model MA-50',
            quantity: '1',
            lotOrSerial: 'SN 48-2231',
            locationId: 'location-a',
          },
          {
            variantId: 'variant-plain',
            quantity: '2',
            locationId: 'location-a',
          },
        ],
      },
    ]);
  });
});
