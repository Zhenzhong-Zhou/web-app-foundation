import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { type ReactNode, useRef } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  BorrowedRecordCounts,
  BorrowedRecordSummary,
  LentRecordCounts,
  LentRecordSummary,
} from '../api/types.gen';
import { HelpFrame } from '../help/help-panel';
import { HelpProvider } from '../help/help-provider';
import { setOrganizationTimeZone } from '../lib/time-zone';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { LentAndBorrowedPage } from './lent-and-borrowed-page';

/** v1's fourth board's second row: 3 days late, moved twice, part back. */
const LATE: LentRecordSummary = {
  id: 'ln-12',
  number: 'LN-000012',
  kind: 'loan',
  status: 'lent',
  partlyBack: true,
  partnerId: 'acme',
  partnerName: 'Acme Retail',
  whoAndWhere: null,
  purpose: 'show',
  expectedBack: '2026-12-06',
  sentOn: null,
  daysLate: 3,
  dayMoves: 2,
  quantities: [
    {
      unitOfMeasure: 'each',
      quantity: '13.0000',
      handedOver: '5.0000',
      sold: '0.0000',
      back: '0.0000',
      stillWithThem: '5.0000',
    },
  ],
  lineCount: 2,
  raisedOn: '2026-11-28',
  createdAt: '2026-11-28T18:00:00.000Z',
};

/** With our own people, still to hand over. */
const TO_HAND_OVER: LentRecordSummary = {
  ...LATE,
  id: 'ln-14',
  number: 'LN-000014',
  status: 'to_hand_over',
  partlyBack: false,
  partnerId: null,
  partnerName: null,
  whoAndWhere: 'Maria, sales car',
  purpose: 'try_or_use',
  expectedBack: '2026-12-19',
  daysLate: null,
  dayMoves: 0,
  quantities: [
    {
      unitOfMeasure: 'each',
      quantity: '8.0000',
      handedOver: '0.0000',
      sold: '0.0000',
      back: '0.0000',
      stillWithThem: '0.0000',
    },
  ],
  lineCount: 1,
};

const COUNTS: LentRecordCounts = {
  late: 1,
  soon: 0,
  toHandOver: 1,
  lent: 1,
  closed: 0,
  cancelled: 0,
  all: 2,
};

const BORROWED: BorrowedRecordSummary = {
  id: 'bw-3',
  number: 'BW-000003',
  status: 'borrowed',
  purpose: 'repair_or_test',
  partnerId: 'pacific',
  partnerName: 'Pacific Labs',
  giveBackBy: '2026-12-01',
  daysLate: 8,
  dayMoves: 0,
  quantities: [
    { unitOfMeasure: null, quantity: '1.0000', stillHere: '1.0000' },
  ],
  lineCount: 1,
  recordedOn: '2026-11-20',
  createdAt: '2026-11-20T18:00:00.000Z',
};

const BORROWED_COUNTS: BorrowedRecordCounts = {
  late: 1,
  soon: 0,
  borrowed: 1,
  closed: 0,
  cancelled: 0,
  all: 1,
};

/** Both lists answered, each request kept to read its filters. */
function answer(
  lent: LentRecordSummary[] = [LATE, TO_HAND_OVER],
  counts: LentRecordCounts = COUNTS,
  borrowed: BorrowedRecordSummary[] = [BORROWED],
) {
  const asked: URL[] = [];
  server.use(
    http.get('/api/v1/lent-records', ({ request }) => {
      asked.push(new URL(request.url));
      return HttpResponse.json({ entries: lent, nextCursor: null, counts });
    }),
    http.get('/api/v1/borrowed-records', ({ request }) => {
      asked.push(new URL(request.url));
      return HttpResponse.json({
        entries: borrowed,
        nextCursor: null,
        counts: BORROWED_COUNTS,
      });
    }),
  );
  return asked;
}

/** The address as the page last wrote it. */
function Address() {
  const { search } = useLocation();
  return <output data-testid="address">{search}</output>;
}

/** The page inside Help's frame, so a Learn more opens the guide. */
function WithHelp({ children }: { children: ReactNode }) {
  const bar = useRef<HTMLElement>(null);
  return (
    <HelpProvider>
      <header ref={bar} />
      <HelpFrame bar={bar}>{children}</HelpFrame>
    </HelpProvider>
  );
}

function renderAt(address: string, permissions = ['stock.view'], help = false) {
  const page = <LentAndBorrowedPage />;
  return renderWithAuth(
    <MemoryRouter initialEntries={[address]}>
      <Routes>
        <Route
          path="/lent-records"
          element={
            <>
              {help ? <WithHelp>{page}</WithHelp> : page}
              <Address />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
    { permissions },
  );
}

describe('Lent and borrowed, Lent (ADR-099, R6, R8)', () => {
  beforeEach(() => setOrganizationTimeZone('America/Vancouver'));

  it('shows the list’s total value lent, at cost, as the server sends it for every record kept, Provisional while some waits for a cost, and none where the read leaves it out (R14, E9)', async () => {
    server.use(
      http.get('/api/v1/lent-records', () =>
        HttpResponse.json({
          entries: [LATE, TO_HAND_OVER],
          nextCursor: null,
          counts: COUNTS,
          valueLent: { currency: 'CAD', amount: '1234.50', provisional: true },
        }),
      ),
    );
    const { unmount } = renderAt('/lent-records', ['stock.view', 'costs.view']);
    expect(
      await screen.findByText(
        'Value lent, at cost, of what is still with them on every record listed:',
        { exact: false },
      ),
    ).toHaveTextContent('CA$1,234.50');
    expect(screen.getByText('Provisional')).toBeVisible();
    unmount();

    // Without costs.view the read sends none, and nothing is said.
    answer();
    renderAt('/lent-records');
    await screen.findByRole('link', { name: 'LN-000012' });
    expect(screen.queryByText(/Value lent, at cost/)).not.toBeInTheDocument();
  });

  it('lists each record with who holds it, why, how many are still with them, the day back, how late and how often moved, and its status', async () => {
    const asked = answer();
    renderAt('/lent-records');

    const number = await screen.findByRole('link', { name: 'LN-000012' });
    // Kept whole, never broken at its hyphen (K3, ADR-081).
    expect(within(number).getByText('LN-000012')).toHaveAttribute(
      'translate',
      'no',
    );
    const late = number.closest('tr')!;
    expect(within(late).getByText('Acme Retail')).toBeVisible();
    expect(within(late).getByText('For a show')).toBeVisible();
    expect(within(late).getByText('5 each, 2 items')).toBeVisible();
    expect(within(late).getByText('3 days late')).toBeVisible();
    expect(within(late).getByText('moved twice')).toBeVisible();
    expect(within(late).getByText('Partly back')).toBeVisible();
    expect(
      within(late).getByRole('link', { name: 'LN-000012' }),
    ).toHaveAttribute('href', '/lent-records/ln-12');

    const toGo = screen.getByRole('link', { name: 'LN-000014' }).closest('tr')!;
    expect(
      within(toGo).getByText('Our own people · Maria, sales car'),
    ).toBeVisible();
    expect(within(toGo).getByText('8 each to hand over')).toBeVisible();
    expect(within(toGo).getByText('To hand over')).toBeVisible();

    // Each quick filter says the records it counts (108a); All the default.
    expect(
      screen.getByRole('button', { name: 'Late · 1 record' }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', {
        name: 'Due back within 7 days · 0 records',
      }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'All · 2 records' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('2 records')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Export' })).toBeVisible();
    // The server's own order, the longest late first: no sort asked.
    expect(asked[0].searchParams.get('sort')).toBeNull();
  });

  it('asks for the late ones by the day, a status by its own, and keeps each in the address', async () => {
    const user = userEvent.setup();
    const asked = answer();
    renderAt('/lent-records?status=late');

    await screen.findByRole('link', { name: 'LN-000012' });
    expect(asked.at(-1)!.searchParams.get('due')).toBe('late');
    expect(asked.at(-1)!.searchParams.get('status')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Late · 1 record' }),
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Lent · 1 record' }));
    await waitFor(() =>
      expect(asked.at(-1)!.searchParams.get('status')).toBe('lent'),
    );
    expect(asked.at(-1)!.searchParams.get('due')).toBeNull();
    expect(screen.getByTestId('address').textContent).toBe('?status=lent');
  });

  it('says what the page is for while nothing is lent', async () => {
    answer([], { ...COUNTS, late: 0, toHandOver: 0, lent: 0, all: 0 });
    renderAt('/lent-records');

    expect(
      await screen.findByText(
        'Nothing is lent yet. When goods go to a customer, a show or a repair shop, record them here, and you will see what is late.',
      ),
    ).toBeVisible();
  });

  it('opens Help at lending goods from the list with none (R11)', async () => {
    const user = userEvent.setup();
    answer([], { ...COUNTS, late: 0, toHandOver: 0, lent: 0, all: 0 });
    renderAt('/lent-records', ['stock.view'], true);

    const empty = (await screen.findByText(/^Nothing is lent yet\./)).closest(
      'div',
    );
    expect(empty).not.toBeNull();
    await user.click(
      within(empty!).getByRole('button', { name: 'Learn more' }),
    );

    const help = screen.getByRole('complementary', { name: 'Help' });
    expect(
      await within(help).findByRole('heading', {
        level: 3,
        name: 'Lend goods',
      }),
    ).toBeVisible();
  });

  it('keeps the partner a partner’s page’s See all sets: its chip names who holds the goods, the read and Export take it, and its × removes it (S22a)', async () => {
    const user = userEvent.setup();
    const partnerId = '01930000-0000-7000-8000-00000000ac3e';
    const asked = answer([{ ...LATE, partnerId }]);
    renderAt(`/lent-records?partnerId=${partnerId}&status=lent`);

    const chip = await screen.findByRole('button', {
      name: 'Remove filter: Held by: Acme Retail',
    });
    expect(asked.at(-1)!.searchParams.get('partnerId')).toBe(partnerId);
    expect(asked.at(-1)!.searchParams.get('status')).toBe('lent');
    expect(
      screen.getByRole('button', { name: 'Lent · 1 record' }),
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(chip);
    await waitFor(() =>
      expect(asked.at(-1)!.searchParams.get('partnerId')).toBeNull(),
    );
    expect(screen.getByTestId('address').textContent).toBe('?status=lent');
    expect(
      screen.queryByRole('button', { name: /^Remove filter: Held by/ }),
    ).not.toBeInTheDocument();
  });

  it('names the partner that emptied it, by its own read, and Clear filters clears it (S22a)', async () => {
    const user = userEvent.setup();
    const partnerId = '01930000-0000-7000-8000-00000000ac3e';
    const asked = answer([], { ...COUNTS, closed: 0 });
    server.use(
      http.get(`/api/v1/partners/${partnerId}`, () =>
        HttpResponse.json({ id: partnerId, name: 'Harbour Labs' }),
      ),
    );
    renderAt(`/lent-records?partnerId=${partnerId}&status=closed`, [
      'stock.view',
      'partners.view',
    ]);

    expect(
      await screen.findByText(
        'No lent records match: Held by: Harbour Labs and Closed.',
      ),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() =>
      expect(asked.at(-1)!.searchParams.get('partnerId')).toBeNull(),
    );
    expect(screen.getByTestId('address').textContent).toBe('');
  });

  it('names the filters that emptied it, and Clear filters clears them', async () => {
    const user = userEvent.setup();
    const asked = answer([], { ...COUNTS, soon: 0 });
    renderAt('/lent-records?status=soon');

    expect(
      await screen.findByText('No lent records match: Due back within 7 days.'),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() =>
      expect(asked.at(-1)!.searchParams.get('due')).toBeNull(),
    );
  });
});

describe('Lent and borrowed, Borrowed (ADR-099, R7, R8)', () => {
  beforeEach(() => setOrganizationTimeZone('America/Vancouver'));

  it('opens by its tab with Late chosen, as Home’s late line does, and lists whose goods they are and how late to give back', async () => {
    const asked = answer();
    renderAt('/lent-records?tab=borrowed&status=late');

    const number = await screen.findByRole('link', { name: 'BW-000003' });
    // Kept whole, never broken at its hyphen (K3, ADR-081).
    expect(within(number).getByText('BW-000003')).toHaveAttribute(
      'translate',
      'no',
    );
    const row = number.closest('tr')!;
    expect(screen.getByRole('tab', { name: 'Borrowed' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const query = asked.at(-1)!;
    expect(query.pathname).toBe('/api/v1/borrowed-records');
    expect(query.searchParams.get('due')).toBe('late');
    expect(within(row).getByText('Pacific Labs')).toBeVisible();
    expect(within(row).getByText('To repair or test')).toBeVisible();
    expect(within(row).getByText('8 days late')).toBeVisible();
    expect(within(row).getByText('Borrowed')).toBeVisible();
    expect(
      screen.getByRole('button', {
        name: 'Due to give back within 7 days · 0 records',
      }),
    ).toBeVisible();
  });

  it('keeps the partner borrowed from, as a partner’s page’s See all sets it, its chip naming them (S22a)', async () => {
    const partnerId = '01930000-0000-7000-8000-0000000bac1f';
    const asked = answer(undefined, undefined, [{ ...BORROWED, partnerId }]);
    renderAt(
      `/lent-records?tab=borrowed&partnerId=${partnerId}&status=borrowed`,
    );

    expect(
      await screen.findByRole('button', {
        name: 'Remove filter: From: Pacific Labs',
      }),
    ).toBeVisible();
    const query = asked.at(-1)!;
    expect(query.pathname).toBe('/api/v1/borrowed-records');
    expect(query.searchParams.get('partnerId')).toBe(partnerId);
    expect(query.searchParams.get('status')).toBe('borrowed');
  });

  it('leaves Lent’s filters behind when its tab is chosen', async () => {
    const user = userEvent.setup();
    const asked = answer();
    renderAt('/lent-records?status=lent&from=2026-11-01');

    await screen.findByRole('link', { name: 'LN-000012' });
    await user.click(screen.getByRole('tab', { name: 'Borrowed' }));

    expect(
      await screen.findByRole('link', { name: 'BW-000003' }),
    ).toBeVisible();
    const query = asked.at(-1)!.searchParams;
    expect(query.get('status')).toBeNull();
    expect(query.get('from')).toBeNull();
    expect(screen.getByTestId('address').textContent).toBe('?tab=borrowed');
  });

  it('offers Record borrowed goods… on the Borrowed tab to whoever moves stock, the dialog opening on From and closing on Escape (R7; ADR-099’s table)', async () => {
    const user = userEvent.setup();
    answer();
    server.use(http.get('/api/v1/partners', () => HttpResponse.json([])));
    renderAt('/lent-records?tab=borrowed', ['stock.view', 'stock.move']);

    await screen.findByRole('link', { name: 'BW-000003' });
    const open = screen.getByRole('button', {
      name: 'Record borrowed goods…',
    });
    await user.click(open);
    const dialog = await screen.findByRole('dialog', {
      name: 'Record borrowed goods',
    });
    expect(
      within(dialog).getByRole('combobox', { name: 'From' }),
    ).toHaveFocus();

    await user.keyboard('{Escape}');
    // Focus back on the button is the browser test's (step 19): jsdom runs
    // no transition for openDialog's returnFocus.
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('opens Help at borrowed goods from the list with none (R11)', async () => {
    const user = userEvent.setup();
    answer();
    server.use(
      http.get('/api/v1/borrowed-records', () =>
        HttpResponse.json({
          entries: [],
          nextCursor: null,
          counts: { late: 0, soon: 0, borrowed: 0, closed: 0, all: 0 },
        }),
      ),
    );
    renderAt('/lent-records?tab=borrowed', ['stock.view'], true);

    const empty = (
      await screen.findByText(/^Nothing is borrowed yet\./)
    ).closest('div');
    expect(empty).not.toBeNull();
    await user.click(
      within(empty!).getByRole('button', { name: 'Learn more' }),
    );

    const help = screen.getByRole('complementary', { name: 'Help' });
    expect(
      await within(help).findByRole('heading', {
        level: 3,
        name: 'Borrowed goods',
      }),
    ).toBeVisible();
  });

  it('says whom to ask in its place, while nothing is borrowed, to a role without stock.move (#851)', async () => {
    answer();
    server.use(
      http.get('/api/v1/borrowed-records', () =>
        HttpResponse.json({
          entries: [],
          nextCursor: null,
          counts: { late: 0, soon: 0, borrowed: 0, closed: 0, all: 0 },
        }),
      ),
      http.get('/api/v1/account/membership', () =>
        HttpResponse.json({ roles: [], whomToAsk: [] }),
      ),
    );
    renderAt('/lent-records?tab=borrowed');

    expect(await screen.findByText(/Nothing is borrowed yet\./)).toBeVisible();
    expect(
      await screen.findByText(
        'Your role does not include recording borrowed goods.',
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Record borrowed goods…' }),
    ).not.toBeInTheDocument();
  });
});

describe('Lent and borrowed on a phone (ADR-099, R8)', () => {
  beforeEach(() => {
    setOrganizationTimeZone('America/Vancouver');
    vi.stubGlobal('matchMedia', (query: string) => {
      const min = /min-width:\s*([\d.]+)px/.exec(query);
      const max = /max-width:\s*([\d.]+)px/.exec(query);
      return {
        matches:
          (!min || 390 >= Number(min[1])) && (!max || 390 <= Number(max[1])),
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      };
    });
    return () => vi.unstubAllGlobals();
  });

  it('draws each record as a card, its filters behind one Filters button', async () => {
    answer();
    renderAt('/lent-records');

    const card = (
      await screen.findByRole('link', { name: 'LN-000012' })
    ).closest('li')!;
    expect(card).toHaveTextContent('Acme Retail');
    expect(within(card).getByText('3 days late')).toBeVisible();
    expect(within(card).getByText('5 each, 2 items')).toBeVisible();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeVisible();
  });
});
