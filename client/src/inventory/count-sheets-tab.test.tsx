import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  CountSheetCounts,
  CountSheetListEntry,
  Location,
} from '../api/types.gen';
import { atWidth } from '../test/at-width';
import { apiError, HOLDER_PLACES } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { InventoryPage } from './inventory-page';

/** Board 2's four rows. */
const COUNTING: CountSheetListEntry = {
  id: 'sheet-8',
  number: 'CNT-000008',
  status: 'counting',
  locationId: 'shelf-a3',
  locationName: 'Shelf A3',
  locationCode: 'A-03',
  locationPath: ['Main warehouse', 'Zone A'],
  lineCount: 5,
  countedCount: 3,
  differences: null,
  startedAt: '2026-12-21T17:12:00.000Z',
  startedByName: 'R. Chen',
  submittedAt: null,
  submittedByName: null,
};
const TO_REVIEW: CountSheetListEntry = {
  ...COUNTING,
  id: 'sheet-7',
  number: 'CNT-000007',
  status: 'to_review',
  lineCount: 40,
  countedCount: 40,
};
const SUBMITTED: CountSheetListEntry = {
  ...COUNTING,
  id: 'sheet-6',
  number: 'CNT-000006',
  status: 'submitted',
  lineCount: 40,
  countedCount: 38,
  differences: 3,
  submittedAt: '2026-12-18T19:00:00.000Z',
  submittedByName: 'M. Zhou',
};
const CANCELLED: CountSheetListEntry = {
  ...COUNTING,
  id: 'sheet-5',
  number: 'CNT-000005',
  status: 'cancelled',
  lineCount: 12,
  countedCount: 0,
};

const COUNTS: CountSheetCounts = {
  open: 2,
  submitted: 1,
  cancelled: 1,
  all: 4,
};
const NONE: CountSheetCounts = { open: 0, submitted: 0, cancelled: 0, all: 0 };

function place(
  id: string,
  name: string,
  parentId: string | null,
  more: Partial<Location> = {},
): Location {
  return {
    id,
    name,
    parentId,
    type: parentId ? 'shelf' : 'site',
    code: null,
    isAvailable: true,
    isActive: true,
    holder: null,
    address: null,
    ...more,
  };
}

/** A warehouse of two shelves, one retired; the server sends it by name. */
const PLACES: Location[] = [
  place('main', 'Main warehouse', null),
  place('old', 'Old shelf', 'main', { isActive: false }),
  place('shelf-a3', 'Shelf A3', 'zone-a', { code: 'A-03' }),
  place('zone-a', 'Zone A', 'main'),
];

const COUNTER = ['stock.view', 'stock.move', 'locations.view'];
const REVIEWER = [...COUNTER, 'stock.adjust'];

function answer(
  entries: CountSheetListEntry[] = [COUNTING, TO_REVIEW, SUBMITTED, CANCELLED],
  counts: CountSheetCounts = COUNTS,
) {
  const asked: URLSearchParams[] = [];
  server.use(
    http.get('/api/v1/count-sheets', ({ request }) => {
      asked.push(new URL(request.url).searchParams);
      return HttpResponse.json({ entries, nextCursor: null, counts });
    }),
    http.get('/api/v1/locations', () =>
      HttpResponse.json([...PLACES, ...HOLDER_PLACES]),
    ),
    http.get('/api/v1/stock/by-code', () =>
      HttpResponse.json({ entries: [], nextCursor: null }),
    ),
    http.get('/api/v1/stock/by-code/counts', () => HttpResponse.json({})),
    http.get('/api/v1/products/categories', () =>
      HttpResponse.json({ categories: [], uncategorized: 0 }),
    ),
  );
  return asked;
}

/** Where the page is, and the browser's Back. */
function Browser() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="address">{`${pathname}${search}`}</output>
      <button onClick={() => void navigate(-1)}>The browser’s Back</button>
    </>
  );
}

function renderAt(address: string, permissions = REVIEWER) {
  return renderWithAuth(
    <MemoryRouter initialEntries={[address]}>
      <Browser />
      <Routes>
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/inventory/count-sheets" element={<InventoryPage />} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>,
    { permissions },
  );
}

const address = () => screen.getByTestId('address');

describe('Inventory, Count sheets (ADR-101, R1, R11)', () => {
  it('is Inventory’s third tab, at an address of its own that leaves the other tab’s filters, and Back returns to that tab as it was', async () => {
    answer();
    renderAt('/inventory?low=1');
    const user = userEvent.setup();

    expect(
      (await screen.findAllByRole('tab')).map((tab) => tab.textContent),
    ).toEqual(['Stock', 'Reorder', 'Count sheets']);
    await user.click(screen.getByRole('tab', { name: 'Count sheets' }));

    expect(address()).toHaveTextContent(/^\/inventory\/count-sheets$/);
    expect(
      await screen.findByRole('tab', { name: 'Count sheets', selected: true }),
    ).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: 'The browser’s Back' }),
    );
    expect(address()).toHaveTextContent(/^\/inventory\?low=1$/);

    await user.click(await screen.findByRole('tab', { name: 'Count sheets' }));
    await user.click(await screen.findByRole('tab', { name: 'Reorder' }));
    expect(address()).toHaveTextContent(/^\/inventory\?tab=reorder$/);
  });

  it('lists each sheet with its place’s path, how many lines are counted, and the differences only once submitted', async () => {
    answer();
    renderAt('/inventory/count-sheets');

    const rowOf = async (number: string) =>
      (await screen.findByRole('link', { name: number })).closest('tr')!;

    const counting = await rowOf('CNT-000008');
    expect(
      within(counting).getByRole('link', { name: 'CNT-000008' }),
    ).toHaveAttribute('href', '/inventory/count-sheets/sheet-8');
    expect(counting).toHaveTextContent(
      'Main warehouse › Zone A › Shelf A3 (A-03)',
    );
    expect(counting).toHaveTextContent('3 of 5 counted');
    expect(within(counting).getByText('Counting')).toBeVisible();
    expect(within(counting).getByText('Shown once submitted')).toBeVisible();
    expect(counting).toHaveTextContent('R. Chen');

    expect(await rowOf('CNT-000007')).toHaveTextContent('Shown once submitted');
    // 35 of the 38 counted match: 92.1%.
    const submitted = await rowOf('CNT-000006');
    expect(submitted).toHaveTextContent('3 lines differ · Accuracy 92%');
    expect(submitted).toHaveTextContent('M. Zhou');
    const cancelled = await rowOf('CNT-000005');
    expect(cancelled).not.toHaveTextContent(/differ|Shown once/);

    expect(screen.getByText('4 count sheets')).toBeVisible();
  });

  it('never rounds an accuracy up to 100%, and says none where nothing was counted', async () => {
    answer([
      { ...SUBMITTED, lineCount: 500, countedCount: 500, differences: 1 },
      {
        ...SUBMITTED,
        id: 'none',
        number: 'CNT-000004',
        countedCount: 0,
        differences: 0,
      },
    ]);
    renderAt('/inventory/count-sheets');

    expect(
      await screen.findByText('1 line differs · Accuracy 99%'),
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'CNT-000004' }).closest('tr'),
    ).not.toHaveTextContent(/Accuracy|differ/);
  });

  it('filters by status in the address, a filter pressed again listing all', async () => {
    const asked = answer();
    renderAt('/inventory/count-sheets');
    const user = userEvent.setup();

    // The count comes with the list.
    const open = await screen.findByRole('button', { name: /^Open\s*2$/ });
    await user.click(open);
    expect(address()).toHaveTextContent('/inventory/count-sheets?status=open');
    await waitFor(() => expect(asked.at(-1)?.get('status')).toBe('open'));

    await user.click(screen.getByRole('button', { name: /^Open/ }));
    expect(address()).toHaveTextContent(/^\/inventory\/count-sheets$/);
  });

  it('names the filter that emptied the list, and clears it (#582)', async () => {
    answer([], { ...COUNTS, cancelled: 0 });
    renderAt('/inventory/count-sheets?status=cancelled');

    expect(
      await screen.findByText('No count sheets match: Cancelled.'),
    ).toBeVisible();
    await userEvent.click(
      screen.getByRole('button', { name: 'Clear filters' }),
    );
    expect(address()).toHaveTextContent(/^\/inventory\/count-sheets$/);
  });

  it('says at first use what a sheet is for, with New count sheet… for whoever may correct counts', async () => {
    answer([], NONE);
    renderAt('/inventory/count-sheets');

    expect(await screen.findByText(/^No count sheets yet\./)).toBeVisible();
    // The header's, and the empty list's.
    expect(
      screen.getAllByRole('button', { name: 'New count sheet…' }),
    ).toHaveLength(2);
    expect(screen.queryByText(/^Whoever may correct counts/)).toBeNull();
  });

  it('says who can start one to a role that cannot, with no button', async () => {
    answer([], NONE);
    renderAt('/inventory/count-sheets', COUNTER);

    expect(
      await screen.findByText(
        'Whoever may correct counts can start a count sheet.',
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /New count sheet/ }),
    ).toBeNull();
  });

  it('says it in the button’s place with sheets listed too, and to whoever may correct counts but sees no places', async () => {
    answer([COUNTING]);
    const { unmount } = renderAt('/inventory/count-sheets', COUNTER);
    await screen.findByRole('link', { name: 'CNT-000008' });
    expect(
      screen.getByText('Whoever may correct counts can start a count sheet.'),
    ).toBeVisible();
    unmount();

    renderAt('/inventory/count-sheets', ['stock.view', 'stock.adjust']);
    await screen.findByRole('link', { name: 'CNT-000008' });
    expect(
      screen.getByText('Whoever may correct counts can start a count sheet.'),
    ).toBeVisible();
  });

  it('shows no place to a reader who may not see places, and says so', async () => {
    answer([
      { ...COUNTING, locationName: null, locationCode: null, locationPath: [] },
    ]);
    renderAt('/inventory/count-sheets', ['stock.view', 'stock.adjust']);

    await screen.findByRole('link', { name: 'CNT-000008' });
    expect(screen.queryByRole('columnheader', { name: 'Place' })).toBeNull();
    expect(screen.getByText(/^Warehouses, zones and bins/)).toBeVisible();
    expect(
      screen.queryByRole('button', { name: /New count sheet/ }),
    ).toBeNull();
  });

  it('says a list that could not be read, with Try again, never that there are none', async () => {
    answer();
    server.use(
      http.get(
        '/api/v1/count-sheets',
        () => apiError(500, 'Internal server error'),
        { once: true },
      ),
    );
    renderAt('/inventory/count-sheets');

    await userEvent.click(
      await screen.findByRole('button', { name: 'Try again' }),
    );
    expect(
      await screen.findByRole('link', { name: 'CNT-000008' }),
    ).toBeVisible();
    expect(screen.queryByText(/^No count sheets/)).toBeNull();
  });

  describe('on a phone', () => {
    beforeEach(() => {
      atWidth(390);
      return () => vi.unstubAllGlobals();
    });

    it('draws each sheet as a card: its number, status, place and lines counted', async () => {
      answer();
      renderAt('/inventory/count-sheets');

      const card = (
        await screen.findByRole('link', { name: 'CNT-000008' })
      ).closest('li')!;
      expect(card).toHaveTextContent(
        'Main warehouse › Zone A › Shelf A3 (A-03)',
      );
      expect(card).toHaveTextContent('3 of 5 counted');
      expect(within(card).getByText('Counting')).toBeVisible();
      expect(screen.queryByRole('table')).toBeNull();
      // Each filter there without a Filters button.
      expect(screen.getByRole('button', { name: /^Open/ })).toBeVisible();
    });
  });
});

describe('New count sheet… (ADR-101, R2, S5a)', () => {
  /** What Start would answer, by place; and Start's own answer. */
  function preview(answers: Record<string, () => Response>) {
    server.use(
      http.get('/api/v1/count-sheets/preview', ({ request }) =>
        answers[new URL(request.url).searchParams.get('locationId')!](),
      ),
    );
  }
  const lines = (count: number) => () => HttpResponse.json({ lines: count });
  const covered = () =>
    apiError(
      409,
      'CNT-000007 is still open and covers this place. Submit or cancel it first.',
      'count_sheet_place_covered',
    );

  async function openDialog() {
    renderAt('/inventory/count-sheets');
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'New count sheet…' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'New count sheet',
    });
    const field = within(dialog).getByRole('combobox', {
      name: 'Place to count',
    });
    const choose = async (name: string) => {
      await user.click(field);
      await user.click(await screen.findByRole('option', { name }));
    };
    const start = () =>
      user.click(
        within(dialog).getByRole('button', { name: 'Start counting' }),
      );
    return { user, dialog, field, choose, start };
  }

  it('offers our own places in use by their paths, one with places inside before them, never a retired or a holder’s place', async () => {
    answer();
    const { user, field } = await openDialog();

    expect(field).toHaveFocus();
    await waitFor(async () => {
      await user.click(field);
      expect(
        screen.getAllByRole('option').map((option) => option.textContent),
      ).toEqual([
        'Choose a place',
        'Main warehouse',
        'Main warehouse › Zone A',
        'Main warehouse › Zone A › Shelf A3 (A-03)',
      ]);
    });
  });

  it('says how many lines are on hand as a place is chosen, and Start opens the new sheet', async () => {
    answer();
    preview({ 'zone-a': lines(5) });
    const sent: unknown[] = [];
    server.use(
      http.post('/api/v1/count-sheets', async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(
          { countSheet: { id: 'sheet-9' } },
          { status: 201 },
        );
      }),
    );
    const { dialog, choose, start } = await openDialog();

    await choose('Main warehouse › Zone A');
    expect(
      await within(dialog).findByText('5 lines on hand here.'),
    ).toBeVisible();
    await start();

    await waitFor(() =>
      expect(address()).toHaveTextContent('/inventory/count-sheets/sheet-9'),
    );
    expect(sent).toEqual([{ locationId: 'zone-a' }]);
  });

  it('refuses at the field before Start is pressed, and another place chosen clears it', async () => {
    answer();
    preview({ 'zone-a': covered, main: lines(1) });
    const { dialog, field, choose } = await openDialog();

    await choose('Main warehouse › Zone A');
    await waitFor(() =>
      expect(field).toHaveAccessibleDescription(
        'CNT-000007 is still open and covers this place. Submit or cancel it first.',
      ),
    );
    expect(field).toBeInvalid();
    expect(within(dialog).queryByRole('alert')).toBeNull();

    await choose('Main warehouse');
    expect(field).toBeValid();
    expect(
      await within(dialog).findByText('1 line on hand here.'),
    ).toBeVisible();
  });

  it('puts Start’s own refusal at the field, focused, the dialog kept', async () => {
    answer();
    preview({ 'zone-a': lines(5) });
    server.use(http.post('/api/v1/count-sheets', covered));
    const { dialog, field, choose, start } = await openDialog();

    await choose('Main warehouse › Zone A');
    await within(dialog).findByText('5 lines on hand here.');
    await start();

    await waitFor(() => expect(field).toBeInvalid());
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription(/^CNT-000007 is still open/);
    expect(within(dialog).queryByText('5 lines on hand here.')).toBeNull();
  });

  it('asks for the place when Start is pressed with none chosen', async () => {
    answer();
    const { field, start } = await openDialog();

    await start();
    expect(field).toHaveFocus();
    expect(field).toHaveAccessibleDescription('Choose the place to count.');
  });

  it('says a failure that is not the place’s above the field, not at it', async () => {
    answer();
    preview({
      'zone-a': () => apiError(500, 'Something went wrong on our side.'),
    });
    const { dialog, field, choose } = await openDialog();

    await choose('Main warehouse › Zone A');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Something went wrong on our side.',
    );
    expect(field).toBeValid();
  });

  it('starts nothing on Cancel', async () => {
    answer();
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(address()).toHaveTextContent(/^\/inventory\/count-sheets$/);
  });
});
