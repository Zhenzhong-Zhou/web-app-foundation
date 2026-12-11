import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';

import type { BorrowedRecordDetail } from '../api/types.gen';
import { partnerRow } from '../test/factories';
import { apiError } from '../test/handlers';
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
  it('says who can record it where the partners are refused (review 36)', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/partners', () =>
        apiError(403, 'You don’t have permission to do this.'),
      ),
    );
    renderDialog();

    await user.click(screen.getByRole('combobox', { name: 'From' }));
    expect(
      await screen.findByText(
        'You can’t see customers and suppliers. Someone who can see them can raise this.',
      ),
    ).toBeVisible();
    expect(screen.queryByText('No matching partners')).toBeNull();
  });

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

  it('keeps a line History names in Edit: what it is read-only, Remove off yet reached by the keyboard, and why beside the line (2nd 5, C3, S46a, S47a)', async () => {
    const user = userEvent.setup();
    const line = (id: string, description: string) => ({
      id,
      variantId: null,
      productId: null,
      sku: null,
      description,
      lotOrSerial: null,
      locationId: 'location-a',
      quantity: '1.0000',
      givenBack: '0.0000',
      lostOrDamaged: '0.0000',
      stillHere: '1.0000',
    });
    const record: BorrowedRecordDetail = {
      id: 'bw-3',
      number: 'BW-000003',
      status: 'borrowed',
      partnerId: 'pacific',
      partnerName: 'Pacific Labs',
      purpose: 'to_use',
      contact: null,
      giveBackBy: '2099-01-15',
      daysLate: null,
      theirReference: null,
      conditionOnArrival: null,
      note: null,
      recordedByName: 'Anika Sharma',
      createdAt: '2026-11-20T18:00:00.000Z',
      cancelledAt: null,
      cancelledByName: null,
      cancelReason: null,
      lines: [line('line-1', 'Moisture analyser'), line('line-2', 'Tripod')],
      // A give-back of the analyser, undone: History names its line.
      settlements: [
        {
          id: 'settlement-1',
          outcome: 'given_back',
          whatHappened: null,
          ownerToldOn: null,
          recordedAt: '2026-11-21T18:00:00.000Z',
          recordedByName: 'Anika Sharma',
          lines: [{ lineId: 'line-1', quantity: '1.0000' }],
          undoneAt: '2026-11-22T18:00:00.000Z',
          undoneByName: 'Anika Sharma',
          undoReason: 'Wrong record',
        },
      ],
      dayMoves: [],
    };
    renderWithAuth(
      <MemoryRouter>
        <RecordBorrowedDialog
          record={record}
          onClose={() => undefined}
          onSaved={async () => undefined}
        />
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move', 'locations.view'] },
    );

    const words =
      'Moisture analyser can’t be removed: History holds a step for it that was undone. Change its quantity, or cancel this record and start a new one.';
    expect(screen.getByText(words)).toBeVisible();
    const [analyser, tripod] = screen.getAllByRole('textbox', { name: 'What' });
    expect(analyser).toHaveAttribute('readonly');
    expect(tripod).not.toHaveAttribute('readonly');
    expect(
      screen.getAllByRole('radio', { name: 'An item of yours' })[0],
    ).toBeDisabled();

    const remove = screen.getByRole('button', {
      name: 'Remove Moisture analyser',
    });
    expect(remove).toHaveAttribute('aria-disabled', 'true');
    expect(remove).toHaveAccessibleDescription(words);
    remove.focus();
    expect(remove).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getAllByRole('textbox', { name: 'What' })).toHaveLength(2);
  });

  it('edits a record with nothing given back, its fields filled in and no day to give back, each line sent with its id and a new one without (S19a)', async () => {
    const user = userEvent.setup();
    const changed: unknown[] = [];
    let saved = 0;
    server.use(
      http.patch('/api/v1/borrowed-records/bw-3', async ({ request }) => {
        changed.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const record: BorrowedRecordDetail = {
      id: 'bw-3',
      number: 'BW-000003',
      status: 'borrowed',
      partnerId: 'pacific',
      partnerName: 'Pacific Labs',
      purpose: 'to_use',
      contact: null,
      giveBackBy: '2099-01-15',
      daysLate: null,
      theirReference: 'Loan 7731',
      conditionOnArrival: null,
      note: null,
      recordedByName: 'Anika Sharma',
      createdAt: '2026-11-20T18:00:00.000Z',
      cancelledAt: null,
      cancelledByName: null,
      cancelReason: null,
      lines: [
        {
          id: 'line-1',
          variantId: null,
          productId: null,
          sku: null,
          description: 'Moisture analyser, model MA-50',
          lotOrSerial: 'SN 48-2231',
          locationId: 'location-a',
          quantity: '1.0000',
          givenBack: '0.0000',
          lostOrDamaged: '0.0000',
          stillHere: '1.0000',
        },
      ],
      settlements: [],
      dayMoves: [],
    };
    renderWithAuth(
      <MemoryRouter>
        <RecordBorrowedDialog
          record={record}
          onClose={() => undefined}
          onSaved={async () => {
            saved += 1;
          }}
        />
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move', 'locations.view'] },
    );

    expect(
      screen.getByRole('heading', { name: 'Edit BW-000003' }),
    ).toBeVisible();
    expect(screen.queryByLabelText(/Give back by/)).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'What' })).toHaveValue(
      'Moisture analyser, model MA-50',
    );
    await user.clear(screen.getByRole('textbox', { name: 'How many' }));
    await user.type(screen.getByRole('textbox', { name: 'How many' }), '2');
    await user.click(screen.getByRole('button', { name: 'Add another line' }));
    const [, battery] = screen.getAllByRole('textbox', { name: 'What' });
    await user.type(battery!, 'Spare battery');
    const [, batteries] = screen.getAllByRole('textbox', { name: 'How many' });
    await user.type(batteries!, '4');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(saved).toBe(1));
    expect(changed).toEqual([
      {
        partnerId: 'pacific',
        purpose: 'to_use',
        contact: '',
        theirReference: 'Loan 7731',
        conditionOnArrival: '',
        note: '',
        lines: [
          {
            id: 'line-1',
            description: 'Moisture analyser, model MA-50',
            quantity: '2',
            lotOrSerial: 'SN 48-2231',
            locationId: 'location-a',
          },
          {
            description: 'Spare battery',
            quantity: '4',
            locationId: 'location-a',
          },
        ],
      },
    ]);
    expect(sent).toEqual([]);
  });
});
