import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  BorrowedRecordCounts,
  BorrowedRecordSummary,
  LentRecordCounts,
  LentRecordSummary,
  PartnerDetail,
} from '../api/types.gen';
import { setOrganizationTimeZone } from '../lib/time-zone';
import { partnerRow } from '../test/factories';
import { apiError } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { PartnerDetailPage } from './partner-detail-page';

const PARTNER: PartnerDetail = {
  ...partnerRow({ name: 'Prairie Naturals Wholesale', code: 'PRAIRIE' }),
  addresses: [],
  contacts: [],
};

function renderPage(partner: PartnerDetail, permissions = ['partners.view']) {
  server.use(
    http.get('/api/v1/partners/partner-1', () => HttpResponse.json(partner)),
  );
  renderWithAuth(
    <MemoryRouter initialEntries={['/partners/partner-1']}>
      <Routes>
        <Route path="/partners/:id" element={<PartnerDetailPage />} />
      </Routes>
    </MemoryRouter>,
    { permissions },
  );
}

/** The title's row: the name, and what reads beside it. */
async function titleRow() {
  const heading = await screen.findByRole('heading', { level: 1 });
  return heading.parentElement as HTMLElement;
}

/**
 * A partner's labels (ADR-026, amended for #818, R4): Customer and
 * Supplier beside its name, by what the server says it counts as, its
 * mark or its orders and runs, never by the marks alone.
 */
describe('PartnerDetailPage', () => {
  it('shows Customer and Supplier beside the name by what it counts as', async () => {
    renderPage({
      ...PARTNER,
      // Counted by its orders, not ticked: the label shows all the same.
      countsAsCustomer: true,
      isSupplier: true,
      countsAsSupplier: true,
    });

    const row = await titleRow();
    expect(
      within(row).getByRole('heading', { name: 'Prairie Naturals Wholesale' }),
    ).toBeVisible();
    expect(within(row).getByText('Customer')).toBeVisible();
    expect(within(row).getByText('Supplier')).toBeVisible();
  });

  it('shows no label for a partner counting as neither, and Retired as before', async () => {
    renderPage({ ...PARTNER, isActive: false });

    const row = await titleRow();
    expect(within(row).getByText('Retired')).toBeVisible();
    expect(within(row).queryByText('Customer')).not.toBeInTheDocument();
    expect(within(row).queryByText('Supplier')).not.toBeInTheDocument();
  });
});

/** A record raised for this partner, still To hand over. */
function waiting(): LentRecordSummary {
  return { ...lentTo(9, null), status: 'to_hand_over' };
}

/** A record lent to this partner, `days` late, or due in -`days` days. */
function lentTo(index: number, daysLate: number | null): LentRecordSummary {
  return {
    id: `ln-${index}`,
    number: `LN-00001${index}`,
    kind: 'loan',
    status: 'lent',
    partlyBack: false,
    partnerId: 'partner-1',
    partnerName: 'Prairie Naturals Wholesale',
    whoAndWhere: null,
    purpose: 'try_or_use',
    expectedBack: `2026-12-${String(index + 1).padStart(2, '0')}`,
    sentOn: null,
    daysLate,
    dayMoves: 0,
    quantities: [
      {
        unitOfMeasure: 'each',
        quantity: '4.0000',
        handedOver: '4.0000',
        sold: '0.0000',
        back: '0.0000',
        stillWithThem: '4.0000',
      },
    ],
    lineCount: 1,
    raisedOn: '2026-11-28',
    createdAt: '2026-11-28T18:00:00.000Z',
  };
}

const BORROWED_FROM: BorrowedRecordSummary = {
  id: 'bw-3',
  number: 'BW-000003',
  status: 'borrowed',
  purpose: 'to_use',
  partnerId: 'partner-1',
  partnerName: 'Prairie Naturals Wholesale',
  giveBackBy: '2027-01-15',
  daysLate: null,
  dayMoves: 0,
  quantities: [
    { unitOfMeasure: null, quantity: '1.0000', stillHere: '1.0000' },
  ],
  lineCount: 1,
  recordedOn: '2026-11-20',
  createdAt: '2026-11-20T18:00:00.000Z',
};

/**
 * Both tabs' reads answered as the server would for this partner, each
 * with its counts, every request kept to read its filters.
 */
function records(
  lent: LentRecordSummary[],
  lentCount: number,
  borrowed: BorrowedRecordSummary[],
  toHandOver: LentRecordSummary[] = [],
  /** On consignment's, read by its kind; none unless given. */
  consigned: { lent: LentRecordSummary[]; toHandOver: LentRecordSummary[] } = {
    lent: [],
    toHandOver: [],
  },
) {
  const asked: URL[] = [];
  const countsOf = (
    count: number,
    waitingRows: LentRecordSummary[],
  ): LentRecordCounts => ({
    late: 0,
    soon: 0,
    toHandOver: waitingRows.length,
    lent: count,
    closed: 0,
    cancelled: 0,
    all: count + waitingRows.length,
  });
  const borrowedCounts: BorrowedRecordCounts = {
    late: 0,
    soon: 0,
    borrowed: borrowed.length,
    closed: 0,
    cancelled: 0,
    all: borrowed.length,
  };
  server.use(
    http.get('/api/v1/lent-records', ({ request }) => {
      const url = new URL(request.url);
      asked.push(url);
      const waiting = url.searchParams.get('status') === 'to_hand_over';
      if (url.searchParams.get('kind') === 'consignment') {
        return HttpResponse.json({
          entries: waiting ? consigned.toHandOver : consigned.lent,
          nextCursor: null,
          counts: countsOf(consigned.lent.length, consigned.toHandOver),
        });
      }
      return HttpResponse.json({
        entries: waiting ? toHandOver : lent,
        nextCursor: !waiting && lent.length < lentCount ? 'more' : null,
        counts: countsOf(lentCount, toHandOver),
      });
    }),
    http.get('/api/v1/borrowed-records', ({ request }) => {
      asked.push(new URL(request.url));
      return HttpResponse.json({
        entries: borrowed,
        nextCursor: null,
        counts: borrowedCounts,
      });
    }),
  );
  return asked;
}

/**
 * A partner's page, Lent and borrowed (ADR-099, R14; S22a, the v7 board):
 * what it holds of ours and what of theirs is here, by the list's own
 * reads, for whoever may see stock.
 */
describe('PartnerDetailPage, Lent and borrowed', () => {
  beforeEach(() => setOrganizationTimeZone('America/Vancouver'));

  it('lists the first five of seven lent to them in the list’s order, late first, the heading counting all seven, each row the list’s own card, and See all opening that tab filtered (S22a)', async () => {
    // As the server sends them: the late first, then the soonest due.
    const asked = records(
      [
        lentTo(1, 3),
        lentTo(2, 1),
        lentTo(3, null),
        lentTo(4, null),
        lentTo(5, null),
      ],
      7,
      [BORROWED_FROM],
    );
    renderPage(PARTNER, ['partners.view', 'stock.view']);

    const section = (
      await screen.findByRole('heading', {
        level: 2,
        name: 'Lent and borrowed',
      })
    ).closest('section')!;
    const lentGroup = within(section)
      .getByRole('heading', { level: 3, name: 'Lent to them · 7' })
      .closest('div')!;
    expect(
      within(lentGroup)
        .getAllByRole('link', { name: /^LN-/ })
        .map((link) => link.textContent),
    ).toEqual([
      'LN-000011',
      'LN-000012',
      'LN-000013',
      'LN-000014',
      'LN-000015',
    ]);
    expect(within(lentGroup).getByText('3 days late')).toBeVisible();
    expect(within(lentGroup).getAllByText('4 each')).toHaveLength(5);
    expect(
      within(lentGroup).getByRole('link', {
        name: 'See all in Lent and borrowed',
      }),
    ).toHaveAttribute('href', '/lent-records?partnerId=partner-1&status=lent');

    const borrowedFrom = within(section)
      .getByRole('heading', { level: 3, name: 'Borrowed from them · 1' })
      .closest('div')!;
    expect(
      within(borrowedFrom).getByRole('link', { name: 'BW-000003' }),
    ).toHaveAttribute('href', '/borrowed-records/bw-3');
    expect(
      within(borrowedFrom).getByRole('link', {
        name: 'See all in Lent and borrowed',
      }),
    ).toHaveAttribute(
      'href',
      '/lent-records?tab=borrowed&partnerId=partner-1&status=borrowed',
    );

    // The list's own reads, filtered to this partner and that status.
    // Loans, the Lent tab's default, name no kind (CS2a).
    const lentRead = asked.find(
      (url) =>
        url.pathname === '/api/v1/lent-records' &&
        !url.searchParams.has('kind'),
    )!;
    // Its value lent is never shown here, so never asked (review 16).
    expect(Object.fromEntries(lentRead.searchParams)).toEqual({
      partnerId: 'partner-1',
      status: 'lent',
      limit: '5',
      withoutValue: 'true',
    });
    const borrowedRead = asked.find(
      (url) => url.pathname === '/api/v1/borrowed-records',
    )!;
    expect(Object.fromEntries(borrowedRead.searchParams)).toEqual({
      partnerId: 'partner-1',
      status: 'borrowed',
      limit: '5',
    });
  });

  it('shows a group only with a record, and no section with neither (S22a)', async () => {
    records([lentTo(1, null)], 1, []);
    renderPage(PARTNER, ['partners.view', 'stock.view']);

    expect(
      await screen.findByRole('heading', {
        level: 3,
        name: 'Lent to them · 1',
      }),
    ).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: /^Borrowed from them/ }),
    ).not.toBeInTheDocument();
  });

  it('lists a record still To hand over after those lent, with its chip, counted in the heading (review 22, K19)', async () => {
    records([lentTo(1, null)], 1, [], [waiting()]);
    renderPage(PARTNER, ['partners.view', 'stock.view']);

    const group = (
      await screen.findByRole('heading', {
        level: 3,
        name: 'Lent to them · 2',
      })
    ).closest('div')!;
    await within(group).findByRole('link', { name: 'LN-000019' });
    expect(
      within(group)
        .getAllByRole('link', { name: /^LN-/ })
        .map((link) => link.textContent),
    ).toEqual(['LN-000011', 'LN-000019']);
    expect(within(group).getByText('To hand over')).toBeVisible();
  });

  it('says a failed read of the records still To hand over, with Try again, under those lent (2nd 8)', async () => {
    const user = userEvent.setup();
    records([lentTo(1, null)], 1, [], [waiting()]);
    let failing = true;
    server.use(
      http.get('/api/v1/lent-records', ({ request }) => {
        const waitingRead =
          new URL(request.url).searchParams.get('status') === 'to_hand_over';
        if (waitingRead && failing) {
          return apiError(500, 'Something went wrong. Try again.');
        }
        return undefined;
      }),
    );
    renderPage(PARTNER, ['partners.view', 'stock.view']);

    const group = (
      await screen.findByRole('heading', {
        level: 3,
        name: 'Lent to them · 2',
      })
    ).closest('div')!;
    await within(group).findByRole('link', { name: 'LN-000011' });
    const retry = await within(group).findByRole('button', {
      name: 'Try again',
    });
    expect(within(group).getByRole('alert')).toHaveTextContent(
      'Something went wrong. Try again.',
    );

    failing = false;
    await user.click(retry);
    expect(
      await within(group).findByRole('link', { name: 'LN-000019' }),
    ).toBeVisible();
    expect(within(group).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the section for a record still To hand over alone (review 22)', async () => {
    records([], 0, [], [waiting()]);
    renderPage(PARTNER, ['partners.view', 'stock.view']);

    expect(
      await screen.findByRole('heading', {
        level: 3,
        name: 'Lent to them · 1',
      }),
    ).toBeVisible();
    expect(
      await screen.findByRole('link', { name: 'LN-000019' }),
    ).toBeVisible();
  });

  // ADR-099, amended, R11: its consignment records beside its loans, by
  // On consignment's own read, See all opening that tab.
  it('lists the consignment records held by this partner as Consigned to them, beside Lent to them, by the tab’s own read of its kind (R11)', async () => {
    const consignment = (index: number): LentRecordSummary => ({
      ...lentTo(index, null),
      id: `csg-${index}`,
      number: `CSG-00000${index}`,
      kind: 'consignment',
      purpose: null,
      sentOn: '2026-11-28',
    });
    const asked = records([lentTo(1, null)], 1, [], [], {
      lent: [consignment(3)],
      toHandOver: [{ ...consignment(4), status: 'to_hand_over' }],
    });
    renderPage(PARTNER, ['partners.view', 'stock.view']);

    const group = (
      await screen.findByRole('heading', {
        level: 3,
        name: 'Consigned to them · 2',
      })
    ).closest('div')!;
    // Those To hand over are read once the count says there are.
    await within(group).findByRole('link', { name: 'CSG-000004' });
    expect(
      within(group)
        .getAllByRole('link', { name: /^CSG-/ })
        .map((link) => link.textContent),
    ).toEqual(['CSG-000003', 'CSG-000004']);
    expect(
      within(group).getByRole('link', { name: 'See all in Lent and borrowed' }),
    ).toHaveAttribute(
      'href',
      '/lent-records?tab=consignment&partnerId=partner-1',
    );
    const lentGroup = screen
      .getByRole('heading', { level: 3, name: 'Lent to them · 1' })
      .closest('div')!;
    expect(
      within(lentGroup).queryByRole('link', { name: /^CSG-/ }),
    ).not.toBeInTheDocument();

    const consignmentReads = asked
      .filter((url) => url.searchParams.get('kind') === 'consignment')
      .map((url) => Object.fromEntries(url.searchParams));
    expect(consignmentReads).toEqual([
      {
        partnerId: 'partner-1',
        kind: 'consignment',
        status: 'lent',
        limit: '5',
        withoutValue: 'true',
      },
      {
        partnerId: 'partner-1',
        kind: 'consignment',
        status: 'to_hand_over',
        limit: '5',
        withoutValue: 'true',
      },
    ]);
  });

  it('shows no section while the partner holds nothing of ours and nothing of theirs is here (S22a)', async () => {
    const asked = records([], 0, []);
    renderPage(PARTNER, ['partners.view', 'stock.view']);

    await screen.findByRole('heading', { level: 2, name: 'Contacts' });
    await vi.waitFor(() => expect(asked).toHaveLength(3));
    expect(
      screen.queryByRole('heading', { name: 'Lent and borrowed' }),
    ).not.toBeInTheDocument();
  });

  it('shows no section, and asks for none, without stock.view (S22a)', async () => {
    const asked = records([lentTo(1, null)], 1, [BORROWED_FROM]);
    renderPage(PARTNER, ['partners.view']);

    await screen.findByRole('heading', { level: 2, name: 'Contacts' });
    expect(
      screen.queryByRole('heading', { name: 'Lent and borrowed' }),
    ).not.toBeInTheDocument();
    expect(asked).toEqual([]);
  });
});
