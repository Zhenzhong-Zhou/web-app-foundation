import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { BorrowedRecordDetail, Location } from '../api/types.gen';
import { atWidth } from '../test/at-width';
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
      undoneAt: null,
      undoneByName: null,
      undoReason: null,
    },
  ],
  dayMoves: [],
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
  it('reads a borrowed record: late in its header, whose and why, its condition on arrival, each line with Borrowed, Given back, Lost or damaged and Still here, where it is kept, none of it ours, History, and its paper to print with stock.view alone (R7, E6, R14; v1’s fifth board)', async () => {
    renderPage(() => BORROWED, ['stock.view', 'locations.view']);

    expect(
      await screen.findByRole('heading', { name: 'BW-000003' }),
    ).toBeVisible();
    expect(screen.getAllByText('Borrowed')[0]).toBeVisible();
    expect(screen.getAllByText('8 days late')[0]).toBeVisible();
    // Late is a status chip beside Borrowed, never in the paragraph beside
    // the title, where a chip's <div> is not valid HTML (K4).
    expect(
      screen.getAllByText('Borrowed')[0]!.closest('.MuiStack-root'),
    ).toHaveTextContent('Borrowed8 days late');
    expect(document.querySelector('p:empty')).toBeNull();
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

    // Borrowed goods, the paper that goes back with them: no price on it.
    expect(screen.getByRole('link', { name: 'Print' })).toHaveAttribute(
      'href',
      expect.stringContaining('/api/v1/borrowed-records/bw-3/pdf'),
    );
    expect(screen.getByRole('link', { name: 'Download PDF' })).toHaveAttribute(
      'href',
      expect.stringContaining('/api/v1/borrowed-records/bw-3/pdf?download=1'),
    );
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
    // More holds the corrections (S19a), but not Lost or damaged here….
    await userEvent.setup().click(screen.getByRole('button', { name: 'More' }));
    expect(
      within(await screen.findByRole('menu')).queryByRole('menuitem', {
        name: 'Lost or damaged here…',
      }),
    ).not.toBeInTheDocument();
    await userEvent.setup().keyboard('{Escape}');
    expect(
      await screen.findByText(
        'Your role does not include recording borrowed goods lost or damaged here.',
      ),
    ).toBeVisible();
  });

  it('offers under More Edit…, Move the day…, Undo the last give-back naming what it undoes and Cancel record… greyed with its reason; Undo lost or damaged only with stock.adjust (S19a; the v5 board)', async () => {
    const user = userEvent.setup();
    const lost: BorrowedRecordDetail = {
      ...BORROWED,
      settlements: [
        {
          ...BORROWED.settlements[0]!,
          id: 'part-2',
          outcome: 'lost_or_damaged',
          whatHappened: 'Dropped',
          ownerToldOn: '2026-11-26',
          recordedAt: '2026-11-26T18:00:00.000Z',
          lines: [{ lineId: 'line-2', quantity: '1.0000' }],
        },
        BORROWED.settlements[0]!,
      ],
    };
    const { unmount } = renderPage(() => lost, ['stock.view', 'stock.move']);
    await screen.findByRole('heading', { name: 'BW-000003' });
    await user.click(screen.getByRole('button', { name: 'More' }));
    const menu = await screen.findByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Edit…',
      'Move the day…',
      'Undo the last give-backNov 26, 2026, 1 of Moisture analyser, model MA-50',
      'Cancel record…Not after anything is given back',
    ]);
    expect(
      within(menu).getByRole('menuitem', { name: /Cancel record…/ }),
    ).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Escape}');
    unmount();

    renderPage(() => lost, ['stock.view', 'stock.move', 'stock.adjust']);
    await screen.findByRole('heading', { name: 'BW-000003' });
    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(
      await screen.findByRole('menuitem', { name: /Undo lost or damaged/ }),
    ).toHaveTextContent('Nov 27, 2026, 1 of PLAIN-1');
  });

  it('moves the day to give back, the day and why refused at their fields first, nothing sent, then reads the record again with the move in History (R7 as R6; S19a)', async () => {
    const user = userEvent.setup();
    let moved = false;
    const sent: unknown[] = [];
    renderPage(
      () =>
        moved
          ? {
              ...BORROWED,
              giveBackBy: '2099-01-20',
              daysLate: null,
              dayMoves: [
                {
                  fromDay: '2026-12-01',
                  toDay: '2099-01-20',
                  reason: 'The test runs longer',
                  movedByName: 'Daniel Okafor',
                  movedAt: '2026-12-09T18:00:00.000Z',
                },
              ],
            }
          : BORROWED,
      ['stock.view', 'stock.move'],
    );
    server.use(
      http.post(
        '/api/v1/borrowed-records/bw-3/move-day',
        async ({ request }) => {
          sent.push(await request.json());
          moved = true;
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );

    await screen.findByRole('heading', { name: 'BW-000003' });
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Move the day…' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Move the day · BW-000003',
    });
    const day = within(dialog).getByLabelText(/New day to give back/);
    expect(day).toHaveFocus();
    await user.click(
      within(dialog).getByRole('button', { name: 'Move the day' }),
    );
    expect(
      await within(dialog).findByText('Choose the new day to give back.'),
    ).toBeVisible();
    expect(
      within(dialog).getByText(
        'Say why the day moves, such as “The show runs longer”.',
      ),
    ).toBeVisible();
    expect(sent).toEqual([]);

    await user.type(day, '2099-01-20');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Why' }),
      'The test runs longer',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Move the day' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'BW-000003' })).toHaveFocus(),
    );
    expect(sent).toEqual([
      { giveBackBy: '2099-01-20', reason: 'The test runs longer' },
    ]);
    expect(screen.getByText('moved once')).toBeVisible();
    expect(
      within(screen.getByRole('region', { name: 'History' })).getByText(
        /Give back by moved from Dec 1, 2026 to Jan 20, 2099: “The test runs longer” · Daniel Okafor/,
      ),
    ).toBeVisible();
  });

  it('undoes the last give-back asking why first, naming it, then reads the record again with the undo in History (S19a)', async () => {
    const user = userEvent.setup();
    let undone = false;
    const sent: unknown[] = [];
    renderPage(
      () =>
        undone
          ? {
              ...BORROWED,
              settlements: [
                {
                  ...BORROWED.settlements[0]!,
                  undoneAt: '2026-12-09T18:00:00.000Z',
                  undoneByName: 'Daniel Okafor',
                  undoReason: 'It never left',
                },
              ],
            }
          : BORROWED,
      ['stock.view', 'stock.move'],
    );
    server.use(
      http.post(
        '/api/v1/borrowed-records/bw-3/undo-give-back',
        async ({ request }) => {
          sent.push(await request.json());
          undone = true;
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );

    await screen.findByRole('heading', { name: 'BW-000003' });
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(
      await screen.findByRole('menuitem', { name: /Undo the last give-back/ }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Undo the last give-back · BW-000003',
    });
    expect(dialog).toHaveTextContent(
      'Nov 26, 2026, 1 of Moisture analyser, model MA-50 count as here again',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Undo the last give-back' }),
    );
    expect(
      await within(dialog).findByText('Say why it is undone.'),
    ).toBeVisible();
    expect(sent).toEqual([]);

    await user.type(
      within(dialog).getByRole('textbox', { name: 'Why' }),
      'It never left',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Undo the last give-back' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'BW-000003' })).toHaveFocus(),
    );
    expect(sent).toEqual([{ settlementId: 'part-1', reason: 'It never left' }]);
    expect(
      within(screen.getByRole('region', { name: 'History' })).getByText(
        /Give-back undone, 1 of Moisture analyser, model MA-50: “It never left” · Daniel Okafor/,
      ),
    ).toBeVisible();
    // The give-back stays in History, greyed with "undone" after it (S29a).
    const given = within(
      screen.getByRole('region', { name: 'History' }),
    ).getByText(/Gave back .* · undone$/);
    expect(given).toHaveStyle({ color: 'rgba(0, 0, 0, 0.6)' });
    // Nothing stands given back now: no undo to offer, and Cancel record… is
    // no longer greyed.
    await user.click(screen.getByRole('button', { name: 'More' }));
    const menu = await screen.findByRole('menu');
    expect(
      within(menu).queryByRole('menuitem', { name: /Undo the last give-back/ }),
    ).not.toBeInTheDocument();
    expect(
      within(menu).getByRole('menuitem', { name: 'Cancel record…' }),
    ).not.toHaveAttribute('aria-disabled');
  });

  it('cancels a record with nothing given back or lost, asking why first, then reads it again, Cancelled with why in History and nothing more to do (S19a)', async () => {
    const user = userEvent.setup();
    let cancelled = false;
    const sent: unknown[] = [];
    const none: BorrowedRecordDetail = {
      ...BORROWED,
      settlements: [],
      lines: BORROWED.lines.map((line) => ({
        ...line,
        givenBack: '0.0000',
        stillHere: line.quantity,
      })),
    };
    renderPage(
      () =>
        cancelled
          ? {
              ...none,
              status: 'cancelled',
              daysLate: null,
              cancelledAt: '2026-12-09T18:00:00.000Z',
              cancelledByName: 'Daniel Okafor',
              cancelReason: 'Recorded twice',
            }
          : none,
      ['stock.view', 'stock.move', 'stock.adjust'],
    );
    server.use(
      http.post('/api/v1/borrowed-records/bw-3/cancel', async ({ request }) => {
        sent.push(await request.json());
        cancelled = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await screen.findByRole('heading', { name: 'BW-000003' });
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Cancel record…' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Cancel BW-000003?',
    });
    await user.click(
      within(dialog).getByRole('button', { name: 'Cancel record' }),
    );
    expect(
      await within(dialog).findByText('Say why it is cancelled.'),
    ).toBeVisible();
    expect(sent).toEqual([]);
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Why' }),
      'Recorded twice',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Cancel record' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'BW-000003' })).toHaveFocus(),
    );
    expect(sent).toEqual([{ reason: 'Recorded twice' }]);
    expect(screen.getAllByText('Cancelled')[0]).toBeVisible();
    expect(
      within(screen.getByRole('region', { name: 'History' })).getByText(
        /Cancelled: “Recorded twice” · Daniel Okafor/,
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Give back…' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'More' }),
    ).not.toBeInTheDocument();
    // Nothing is borrowed on it: no paper to send with goods.
    expect(
      screen.queryByRole('link', { name: 'Print' }),
    ).not.toBeInTheDocument();
  });

  it('edits only the contact, their reference and the note once something is given back, saying why, the rest left out of what is sent (S19a)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    renderPage(() => BORROWED, ['stock.view', 'stock.move', 'locations.view']);
    server.use(
      http.get('/api/v1/partners', () => HttpResponse.json([])),
      http.patch('/api/v1/borrowed-records/bw-3', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await screen.findByRole('heading', { name: 'BW-000003' });
    await user.click(screen.getByRole('button', { name: 'More' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit…' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit BW-000003',
    });
    expect(dialog).toHaveTextContent(
      'Something on it is given back or lost, so only the contact, their reference and the note can change.',
    );
    expect(
      within(dialog).queryByRole('combobox', { name: 'From' }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole('textbox', { name: 'Condition on arrival' }),
    ).not.toBeInTheDocument();
    const reference = within(dialog).getByRole('textbox', {
      name: 'Their reference',
    });
    expect(reference).toHaveFocus();
    await user.clear(reference);
    await user.type(reference, 'Loan 7741');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent).toEqual([
      {
        contact: 'Dr. Chen · 604-555-0177',
        theirReference: 'Loan 7741',
        note: '',
      },
    ]);
  });
});

describe('BorrowedRecordPage on a phone (review 35)', () => {
  beforeEach(() => {
    atWidth(390);
    return () => vi.unstubAllGlobals();
  });

  it('draws each line as a card, every figure beside its label, Still here among them', async () => {
    renderPage(() => BORROWED, ['stock.view']);

    // Its line's lot or serial, said under what it is.
    const card = (await screen.findByText(/^SN 48-2231/)).closest('li')!;
    expect(card).toHaveTextContent('Moisture analyser, model MA-50');
    expect(card).toHaveTextContent('Given back1');
    expect(card).toHaveTextContent('Still here1');
    expect(
      screen.queryByRole('table', { name: 'Goods on BW-000003' }),
    ).not.toBeInTheDocument();
  });
});
