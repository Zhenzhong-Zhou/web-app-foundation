import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { LentRecordDetail, Location } from '../api/types.gen';
import { apiError, LOCATIONS } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { TakeBackDialog } from './take-back-dialog';

const place = (over: Partial<Location>): Location => ({
  ...LOCATIONS[0]!,
  type: 'shelf',
  code: null,
  parentId: 'location-a',
  ...over,
});

/** Main Site, its Shelf 1-A, and Quarantine, not available. */
const PLACES: Location[] = [
  LOCATIONS[0]!,
  place({ id: 'shelf-1a', name: 'Shelf 1-A' }),
  place({ id: 'quarantine', name: 'Quarantine', isAvailable: false }),
];

const lot = (lotId: string, lotCode: string, still: string) => ({
  lotId,
  lotCode,
  expiresAt: '2100-03-01',
  quantity: '12.0000',
  back: '0',
  closed: '0',
  stillWithThem: still,
  expired: false,
  expiresBeforeDue: false,
});

/** VC-0402, 4 still with them; VC-0398 all back; a stand without lots. */
const RECORD = {
  id: 'lr-12',
  number: 'LN-000012',
  status: 'lent',
  partnerName: 'Acme Retail',
  whoAndWhere: null,
  fromLocationId: 'location-a',
  lines: [
    {
      id: 'line-1',
      sku: 'VITC-100',
      description: 'Vitamin C 500 mg, 100 ct',
      lots: [
        lot('lot-402', 'VC-0402', '4.0000'),
        lot('lot-398', 'VC-0398', '0'),
      ],
    },
    {
      id: 'line-2',
      sku: 'STAND-01',
      description: 'Display stand',
      lots: [{ ...lot('', '', '1.0000'), lotId: null, lotCode: null }],
    },
  ],
} as unknown as LentRecordDetail;

function renderDialog(onTakenBack = vi.fn(async () => {})) {
  server.use(http.get('/api/v1/locations', () => HttpResponse.json(PLACES)));
  renderWithAuth(
    <MemoryRouter>
      <TakeBackDialog
        record={RECORD}
        onClose={() => {}}
        onTakenBack={onTakenBack}
      />
    </MemoryRouter>,
    { permissions: ['stock.view', 'stock.move', 'locations.view'] },
  );
  return onTakenBack;
}

describe('TakeBackDialog', () => {
  it('proposes for Damaged a place not available at the site the goods left from, never another warehouse’s (review 43’s 11)', async () => {
    const user = userEvent.setup();
    // Richmond's quarantine first in the list, as a list sorted by name
    // would put it.
    server.use(
      http.get('/api/v1/locations', () =>
        HttpResponse.json([
          {
            ...LOCATIONS[0]!,
            id: 'richmond',
            name: 'Richmond',
            code: 'RICH',
          },
          place({
            id: 'richmond-quarantine',
            name: 'Cold quarantine',
            parentId: 'richmond',
            isAvailable: false,
          }),
          ...PLACES,
        ]),
      ),
    );
    renderWithAuth(
      <MemoryRouter>
        <TakeBackDialog
          record={RECORD}
          onClose={() => {}}
          onTakenBack={vi.fn(async () => {})}
        />
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move', 'locations.view'] },
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Take back · LN-000012',
    });
    await vi.waitFor(() =>
      expect(
        within(dialog).getAllByRole('combobox', { name: 'Put it' })[0],
      ).toHaveTextContent('Main Site › Shelf 1-A'),
    );
    const [damaged] = within(dialog).getAllByRole('radio', { name: 'Damaged' });
    await user.click(damaged!);
    expect(
      within(dialog).getAllByRole('combobox', { name: 'Put it' })[0],
    ).toHaveTextContent('Main Site › Quarantine (not available)');
  });

  it('opens on the first quantity, a row for each lot still with them; more than is with them refused at its field, and Damaged with nothing said, nothing sent (R4; the table’s rows 10 and 12)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.post('/api/v1/lent-records/lr-12/take-back', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderDialog();

    const dialog = await screen.findByRole('dialog', {
      name: 'Take back · LN-000012',
    });
    const [first] = within(dialog).getAllByRole('textbox', {
      name: 'How many are back',
    });
    expect(first).toHaveFocus();
    // VC-0398 is all back: no row for it.
    expect(dialog).toHaveTextContent('lot VC-0402 · 4 still with them');
    expect(dialog).toHaveTextContent(
      'Display stand STAND-01 · 1 still with them',
    );
    expect(dialog).not.toHaveTextContent('VC-0398');

    await user.type(first!, '5');
    await user.click(within(dialog).getByRole('button', { name: 'Take back' }));
    expect(
      await within(dialog).findByText(
        'Only 4 are still with them. Take back no more than that.',
      ),
    ).toBeVisible();
    expect(first).toHaveFocus();

    await user.clear(first!);
    await user.type(first!, '3');
    const [damaged] = within(dialog).getAllByRole('radio', { name: 'Damaged' });
    await user.click(damaged!);
    await user.click(within(dialog).getByRole('button', { name: 'Take back' }));
    expect(
      await within(dialog).findByText('Say what is wrong with it.'),
    ).toBeVisible();
    expect(sent).toEqual([]);
  });

  it('proposes the shelf for Good and the place not available for Damaged, and sends each row typed, the rest left with them (R4, E1; the table’s row 11)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.post('/api/v1/lent-records/lr-12/take-back', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const onTakenBack = renderDialog();

    const dialog = await screen.findByRole('dialog', {
      name: 'Take back · LN-000012',
    });
    const [first, second] = within(dialog).getAllByRole('textbox', {
      name: 'How many are back',
    });
    await vi.waitFor(() =>
      expect(
        within(dialog).getAllByRole('combobox', { name: 'Put it' })[0],
      ).toHaveTextContent('Main Site › Shelf 1-A'),
    );

    await user.type(first!, '3');
    const [damaged] = within(dialog).getAllByRole('radio', { name: 'Damaged' });
    await user.click(damaged!);
    expect(
      within(dialog).getAllByRole('combobox', { name: 'Put it' })[0],
    ).toHaveTextContent('Main Site › Quarantine (not available)');
    expect(
      within(dialog).getByText(
        'Not available, so it cannot be shipped by mistake.',
      ),
    ).toBeVisible();
    await user.type(
      within(dialog).getByRole('textbox', { name: /What is wrong/ }),
      'Two boxes crushed',
    );
    await user.type(second!, '1');
    await user.click(within(dialog).getByRole('button', { name: 'Take back' }));

    await vi.waitFor(() => expect(onTakenBack).toHaveBeenCalled());
    expect(sent).toEqual([
      {
        piles: [
          {
            lineId: 'line-1',
            lotId: 'lot-402',
            quantity: '3',
            condition: 'damaged',
            note: 'Two boxes crushed',
            toLocationId: 'quarantine',
          },
          {
            lineId: 'line-2',
            quantity: '1',
            condition: 'good',
            toLocationId: 'shelf-1a',
          },
        ],
      },
    ]);
  });

  it('says a refusal from the server at the row it names, nothing moved (R4, E7)', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('/api/v1/lent-records/lr-12/take-back', () =>
        apiError(
          409,
          'Only 2 of lot VC-0402 are still with them. Take back no more than that.',
          'loan_line_refused',
          { lineId: 'line-1', lotId: 'lot-402' },
        ),
      ),
    );
    const onTakenBack = renderDialog();

    const dialog = await screen.findByRole('dialog', {
      name: 'Take back · LN-000012',
    });
    const [first] = within(dialog).getAllByRole('textbox', {
      name: 'How many are back',
    });
    await user.type(first!, '3');
    await user.click(within(dialog).getByRole('button', { name: 'Take back' }));

    expect(
      await within(dialog).findByText(
        'Only 2 of lot VC-0402 are still with them. Take back no more than that.',
      ),
    ).toBeVisible();
    expect(first).toHaveFocus();
    expect(onTakenBack).not.toHaveBeenCalled();
  });
});
