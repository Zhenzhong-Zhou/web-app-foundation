import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { BorrowedRecordDetail, Location } from '../api/types.gen';
import { LOCATIONS } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { BorrowedRecordPage } from './borrowed-record-page';

/** Main Site and its Lab bench. */
const PLACES: Location[] = [
  LOCATIONS[0]!,
  {
    ...LOCATIONS[0]!,
    id: 'bench',
    type: 'shelf',
    name: 'Lab bench',
    code: null,
    parentId: 'location-a',
  },
];

const BORROWED: BorrowedRecordDetail = {
  id: 'bw-3',
  number: 'BW-000003',
  status: 'borrowed',
  partnerId: 'pacific',
  partnerName: 'Pacific Labs',
  purpose: 'to_use',
  contact: 'Dr. Chen · 604-555-0177',
  giveBackBy: '2026-12-01',
  daysLate: 8,
  theirReference: 'Loan 7731',
  conditionOnArrival: 'Good, with its case and power cord.',
  note: null,
  recordedByName: 'Anika Sharma',
  createdAt: '2026-11-20T18:00:00.000Z',
  lines: [
    {
      id: 'line-1',
      variantId: null,
      productId: null,
      sku: null,
      description: 'Moisture analyser, model MA-50',
      lotOrSerial: 'SN 48-2231',
      locationId: 'bench',
      quantity: '2.0000',
      givenBack: '1.0000',
      lostOrDamaged: '0.0000',
      stillHere: '1.0000',
    },
    {
      id: 'line-2',
      variantId: 'variant-plain',
      productId: 'product-plain',
      sku: 'PLAIN-1',
      description: 'Plain Widget',
      lotOrSerial: null,
      locationId: 'location-a',
      quantity: '3.0000',
      givenBack: '0.0000',
      lostOrDamaged: '0.0000',
      stillHere: '3.0000',
    },
  ],
  settlements: [
    {
      id: 'part-1',
      outcome: 'given_back',
      whatHappened: null,
      ownerToldOn: null,
      recordedAt: '2026-11-25T18:00:00.000Z',
      recordedByName: 'Daniel Okafor',
      lines: [{ lineId: 'line-1', quantity: '1.0000' }],
    },
  ],
};

function renderPage(read: () => BorrowedRecordDetail, permissions: string[]) {
  server.use(
    http.get('/api/v1/borrowed-records/bw-3', () =>
      HttpResponse.json({ borrowedRecord: read() }),
    ),
    http.get('/api/v1/locations', () => HttpResponse.json(PLACES)),
    http.get('/api/v1/account/membership', () =>
      HttpResponse.json({ roles: [], whomToAsk: [] }),
    ),
  );
  return renderWithAuth(
    <MemoryRouter initialEntries={['/borrowed-records/bw-3']}>
      <Routes>
        <Route path="/borrowed-records/:id" element={<BorrowedRecordPage />} />
      </Routes>
    </MemoryRouter>,
    { permissions },
  );
}

describe('BorrowedRecordPage', () => {
  it('reads a borrowed record: late in its header, whose and why, its condition on arrival, each line with Borrowed, Given back, Lost or damaged and Still here, where it is kept, none of it ours, and History (R7, E6; v1’s fifth board)', async () => {
    renderPage(() => BORROWED, ['stock.view', 'locations.view']);

    expect(
      await screen.findByRole('heading', { name: 'BW-000003' }),
    ).toBeVisible();
    expect(screen.getAllByText('Borrowed')[0]).toBeVisible();
    expect(screen.getAllByText('8 days late')[0]).toBeVisible();
    expect(screen.getAllByText('Pacific Labs')[0]).toBeVisible();
    expect(
      screen.getByText('Good, with its case and power cord.'),
    ).toBeVisible();

    const lines = screen.getByRole('table', { name: 'Goods on BW-000003' });
    expect(
      within(lines)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual([
      'What',
      'Borrowed',
      'Given back',
      'Lost or damaged',
      'Still here',
    ]);
    const [, first, second] = within(lines).getAllByRole('row');
    expect(first).toHaveTextContent('Moisture analyser, model MA-50');
    expect(
      await within(first!).findByText(
        'SN 48-2231 · kept at Main Site › Lab bench',
      ),
    ).toBeVisible();
    expect(
      within(first!)
        .getAllByRole('cell')
        .slice(1)
        .map((cell) => cell.textContent),
    ).toEqual(['2', '1', '0', '1']);
    expect(second).toHaveTextContent('Plain Widget PLAIN-1');
    expect(
      screen.getByText('Not yours: not in Stock, On hand or Stock value.'),
    ).toBeVisible();

    const history = within(
      screen.getByRole('region', { name: 'History' }),
    ).getAllByRole('listitem');
    expect(history.map((entry) => entry.textContent)).toEqual([
      expect.stringContaining(
        'Gave back 1 of Moisture analyser, model MA-50 · Daniel Okafor',
      ),
      expect.stringContaining('Recorded · Anika Sharma'),
    ]);
  });

  it('gives back part of a line, more than is still here refused at its quantity and nothing sent, then reads the record again at its title (R7; the table’s Give back row)', async () => {
    const user = userEvent.setup();
    let given = false;
    const sent: unknown[] = [];
    renderPage(
      () =>
        given
          ? {
              ...BORROWED,
              lines: [
                BORROWED.lines[0]!,
                {
                  ...BORROWED.lines[1]!,
                  givenBack: '2.0000',
                  stillHere: '1.0000',
                },
              ],
            }
          : BORROWED,
      ['stock.view', 'stock.move', 'locations.view'],
    );
    server.use(
      http.post(
        '/api/v1/borrowed-records/bw-3/give-back',
        async ({ request }) => {
          sent.push(await request.json());
          given = true;
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );

    await user.click(await screen.findByRole('button', { name: 'Give back…' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Give back · BW-000003',
    });
    const [analyser, widgets] = within(dialog).getAllByRole('textbox', {
      name: 'How many go back',
    });
    expect(analyser).toHaveFocus();
    expect(dialog).toHaveTextContent('PLAIN-1 · 3 still here');

    await user.type(widgets!, '4');
    await user.click(within(dialog).getByRole('button', { name: 'Give back' }));
    expect(
      await within(dialog).findByText(
        'Only 3 are still here. Choose no more than that.',
      ),
    ).toBeVisible();
    expect(widgets).toHaveFocus();
    expect(sent).toEqual([]);

    await user.clear(widgets!);
    await user.type(widgets!, '2');
    await user.click(within(dialog).getByRole('button', { name: 'Give back' }));
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'BW-000003' })).toHaveFocus(),
    );
    expect(sent).toEqual([{ lines: [{ lineId: 'line-2', quantity: '2' }] }]);
  });

  it('records goods lost or damaged here under More, asking what happened and the day the owner was told, each refused at its field first (R7, E6; the table’s Lost or damaged row)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    renderPage(() => BORROWED, ['stock.view', 'stock.move', 'stock.adjust']);
    server.use(
      http.post(
        '/api/v1/borrowed-records/bw-3/lost-or-damaged',
        async ({ request }) => {
          sent.push(await request.json());
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );

    await screen.findByRole('heading', { name: 'BW-000003' });
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Lost or damaged here…' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Lost or damaged here · BW-000003',
    });
    const [analyser] = within(dialog).getAllByRole('textbox', {
      name: 'How many',
    });
    expect(analyser).toHaveFocus();
    await user.type(analyser!, '1');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(
      await within(dialog).findByText(
        'Say what happened, such as “Dropped; the display is cracked”.',
      ),
    ).toBeVisible();
    expect(
      within(dialog).getByText('Choose the day Pacific Labs was told.'),
    ).toBeVisible();
    expect(sent).toEqual([]);

    await user.type(
      within(dialog).getByRole('textbox', { name: 'What happened' }),
      'Dropped; the display is cracked.',
    );
    await user.type(
      within(dialog).getByLabelText(/Owner told on/),
      '2026-12-01',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent).toEqual([
      {
        lines: [{ lineId: 'line-1', quantity: '1' }],
        whatHappened: 'Dropped; the display is cracked.',
        ownerToldOn: '2026-12-01',
      },
    ]);
  });

  it('offers no Give back… without stock.move and no Lost or damaged here without stock.adjust, each saying whom to ask (A3, #851)', async () => {
    const { unmount } = renderPage(() => BORROWED, ['stock.view']);
    await screen.findByRole('heading', { name: 'BW-000003' });
    expect(
      screen.queryByRole('button', { name: 'Give back…' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'More' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        'Your role does not include giving borrowed goods back.',
      ),
    ).toBeVisible();
    unmount();

    renderPage(() => BORROWED, ['stock.view', 'stock.move']);
    await screen.findByRole('heading', { name: 'BW-000003' });
    expect(screen.getByRole('button', { name: 'Give back…' })).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'More' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        'Your role does not include recording borrowed goods lost or damaged here.',
      ),
    ).toBeVisible();
  });
});
