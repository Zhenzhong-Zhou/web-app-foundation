import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { IntlProvider } from 'react-intl';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  LentRecordDetail,
  LentRecordHandOver,
  ReportSoldPlanEnvelope,
} from '../api/types.gen';
import zh from '../locales/zh-Hans.json';
import { atWidth } from '../test/at-width';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { LentRecordPage } from './lent-record-page';

const TO_HAND_OVER: LentRecordDetail = {
  id: 'lr-12',
  number: 'LN-000012',
  kind: 'loan',
  status: 'to_hand_over',
  partnerId: 'acme',
  partnerName: 'Acme Retail',
  whoAndWhere: null,
  purpose: 'show',
  contact: 'Li Wei',
  expectedBack: '2099-12-19',
  daysLate: null,
  theirReference: null,
  note: 'Booth 12, Vancouver Health Show.',
  raisedByName: 'Anika Sharma',
  createdAt: '2026-11-27T18:00:00.000Z',
  cancelledAt: null,
  cancelledByName: null,
  fromLocationId: null,
  askedLocationId: null,
  handedOverAt: null,
  handedOverByName: null,
  receivedBy: null,
  lines: [
    {
      id: 'line-1',
      variantId: 'variant-lotted',
      productId: 'product-lotted',
      sku: 'VITC-100',
      description: 'Vitamin C 500 mg, 100 ct',
      quantity: '12.0000',
      askedLotId: null,
      askedLotCode: null,
      freeNow: '9.0000',
      lots: [],
      back: '0',
      closed: '0',
      sold: '0',
      stillWithThem: '0',
    },
  ],
  takeBacks: [],
  closes: [],
  undoneHandOvers: [],
  undoneTakeBacks: [],
  undoneCloses: [],
  dayMoves: [],
  minDaysLeft: null,
  handOverMinDaysLeft: null,
  sales: [],
};

const LENT: LentRecordDetail = {
  ...TO_HAND_OVER,
  status: 'lent',
  daysLate: 3,
  expectedBack: '2026-12-06',
  fromLocationId: 'location-a',
  handedOverAt: '2026-11-28T18:00:00.000Z',
  handedOverByName: 'Daniel Okafor',
  receivedBy: 'Li Wei',
  lines: [
    {
      ...TO_HAND_OVER.lines[0]!,
      freeNow: null,
      lots: [
        {
          lotId: 'lot-398',
          lotCode: 'VC-0398',
          expiresAt: '2026-12-01',
          quantity: '5.0000',
          back: '0.0000',
          closed: '0.0000',
          sold: '0.0000',
          stillWithThem: '5.0000',
          expired: true,
          expiresBeforeDue: false,
          underStoreMinimum: false,
        },
        {
          lotId: 'lot-402',
          lotCode: 'VC-0402',
          expiresAt: '2027-03-01',
          quantity: '7.0000',
          back: '3.0000',
          closed: '0.0000',
          sold: '0.0000',
          stillWithThem: '4.0000',
          expired: false,
          expiresBeforeDue: false,
          underStoreMinimum: false,
        },
      ],
      back: '3.0000',
      stillWithThem: '9.0000',
    },
  ],
  takeBacks: [
    {
      id: 'tb-1',
      takenAt: '2026-12-08T18:00:00.000Z',
      takenByName: 'Daniel Okafor',
      piles: [
        {
          lineId: 'line-1',
          sku: 'VITC-100',
          lotId: 'lot-402',
          lotCode: 'VC-0402',
          quantity: '3.0000',
          condition: 'good',
          note: null,
          toLocationId: 'location-a',
        },
      ],
    },
  ],
  dayMoves: [
    {
      fromDay: '2026-11-30',
      toDay: '2026-12-06',
      reason: 'The show runs two more days',
      sale: null,
      movedByName: 'Anika Sharma',
      movedAt: '2026-11-29T18:00:00.000Z',
    },
  ],
};

/**
 * A consignment record, partly sold (board 2's ②): its first lot sold 3,
 * its second short of the store's 60 days; one report standing with its
 * draft invoice, and one undone by its shipment's void (CS9a).
 */
const CONSIGNED: LentRecordDetail = {
  ...LENT,
  number: 'CSG-000003',
  kind: 'consignment',
  purpose: null,
  partnerName: 'Harbour Health',
  minDaysLeft: 60,
  takeBacks: [],
  dayMoves: [],
  lines: [
    {
      ...LENT.lines[0]!,
      back: '0.0000',
      sold: '3.0000',
      stillWithThem: '9.0000',
      lots: [
        {
          ...LENT.lines[0]!.lots[1]!,
          back: '0.0000',
          sold: '3.0000',
          stillWithThem: '4.0000',
        },
        {
          lotId: 'lot-410',
          lotCode: 'VC-0410',
          expiresAt: '2027-01-20',
          quantity: '5.0000',
          back: '0.0000',
          closed: '0.0000',
          sold: '0.0000',
          stillWithThem: '5.0000',
          expired: false,
          expiresBeforeDue: true,
          underStoreMinimum: false,
        },
      ],
    },
  ],
  sales: [
    {
      orderId: 'so-36',
      orderNumber: 'SO-000036',
      reportNumber: 'HH-NOV-02',
      soldThrough: '2026-11-30',
      quantities: [{ unitOfMeasure: 'each', quantity: '3.0000' }],
      invoice: { id: 'inv-9', number: null, status: 'draft' },
      reportedByName: 'Daniel Okafor',
      reportedAt: '2026-12-01T18:00:00.000Z',
      voidedAt: null,
      voidedByName: null,
      voidReason: null,
    },
    {
      orderId: 'so-31',
      orderNumber: 'SO-000031',
      reportNumber: 'HH-NOV-01',
      soldThrough: '2026-11-15',
      quantities: [{ unitOfMeasure: 'each', quantity: '2.0000' }],
      invoice: null,
      reportedByName: 'Daniel Okafor',
      reportedAt: '2026-11-16T18:00:00.000Z',
      voidedAt: '2026-11-17T18:00:00.000Z',
      voidedByName: 'Anika Sharma',
      voidReason: 'Counted twice',
    },
  ],
};

function renderPage(detail: LentRecordDetail, permissions: string[]) {
  server.use(
    http.get('/api/v1/lent-records/lr-12', () =>
      HttpResponse.json({ lentRecord: detail }),
    ),
    http.get('/api/v1/account/membership', () =>
      HttpResponse.json({ roles: [], whomToAsk: [] }),
    ),
  );
  return renderWithAuth(
    <MemoryRouter initialEntries={['/lent-records/lr-12']}>
      <Routes>
        <Route path="/lent-records/:id" element={<LentRecordPage />} />
      </Routes>
    </MemoryRouter>,
    { permissions },
  );
}

describe('LentRecordPage', () => {
  // A record that does not exist has no kind anybody knows, so its page
  // names neither (CS47a; words Ⓗ).
  it('says a record that does not exist as a record, of no kind, in English and in 中文', async () => {
    server.use(
      http.get('/api/v1/lent-records/lr-404', () =>
        HttpResponse.json(
          { statusCode: 404, message: 'No such record' },
          { status: 404 },
        ),
      ),
    );
    const page = (
      <MemoryRouter initialEntries={['/lent-records/lr-404']}>
        <Routes>
          <Route path="/lent-records/:id" element={<LentRecordPage />} />
        </Routes>
      </MemoryRouter>
    );
    const { unmount } = renderWithAuth(page, { permissions: ['stock.view'] });
    expect(
      await screen.findByRole('heading', { name: 'This record doesn’t exist' }),
    ).toBeVisible();
    unmount();

    renderWithAuth(
      <IntlProvider locale="zh-Hans" messages={zh} defaultLocale="en">
        {page}
      </IntlProvider>,
      { permissions: ['stock.view'] },
    );
    expect(
      await screen.findByRole('heading', { name: '该单据不存在' }),
    ).toBeVisible();
  });

  it('shows the value lent, at cost, as the server sends it to a reader with costs.view, Provisional while some waits for a cost, and nothing where the read leaves it out (R14, E9)', async () => {
    const { unmount } = renderPage(
      {
        ...LENT,
        valueLent: { currency: 'CAD', amount: '185.00', provisional: false },
      },
      ['stock.view', 'costs.view'],
    );
    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(screen.getByText('Value lent, at cost')).toBeVisible();
    expect(screen.getByText('CA$185.00')).toBeVisible();
    expect(screen.queryByText('Provisional')).not.toBeInTheDocument();
    unmount();

    const view = renderPage(
      {
        ...LENT,
        valueLent: { currency: 'CAD', amount: '20.00', provisional: true },
      },
      ['stock.view', 'costs.view'],
    );
    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(screen.getByText('CA$20.00')).toBeVisible();
    expect(screen.getByText('Provisional')).toBeVisible();
    view.unmount();

    // Without costs.view the read sends no value; to hand over, null.
    renderPage(LENT, ['stock.view']);
    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(screen.queryByText('Value lent, at cost')).not.toBeInTheDocument();
  });

  it('reads a record to hand over: its holder, why, the day back, its items with what is free now, and Hand over, Edit and Cancel for whoever moves stock (R2)', async () => {
    renderPage(TO_HAND_OVER, ['stock.view', 'stock.move']);

    expect(
      await screen.findByRole('heading', { name: 'LN-000012' }),
    ).toBeVisible();
    expect(screen.getByText('To hand over')).toBeVisible();
    expect(screen.getAllByText('Acme Retail')[0]).toBeVisible();
    const lines = screen.getByRole('table', { name: 'What is lent' });
    const [, row] = within(lines).getAllByRole('row');
    expect(row).toHaveTextContent('Vitamin C 500 mg, 100 ct');
    expect(row).toHaveTextContent('VITC-100');
    // 12 asked, 9 free: a word, never a refusal.
    expect(row).toHaveTextContent('More than is free now');
    expect(screen.getByRole('button', { name: 'Hand over…' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Cancel record' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Print' })).toHaveAttribute(
      'href',
      expect.stringContaining('/api/v1/lent-records/lr-12/pdf'),
    );
  });

  it('offers none of them to a role without stock.move, and says whom to ask (#851)', async () => {
    renderPage(TO_HAND_OVER, ['stock.view']);

    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(
      screen.queryByRole('button', { name: 'Hand over…' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        /Your role does not include lending goods or handing them over\./,
      ),
    ).toBeVisible();
  });

  it('reads a lent record: late in its header, each lot with Lent, Back, Closed and Still with them, Received by, and History the newest first (R3, R6, R8)', async () => {
    renderPage(LENT, ['stock.view', 'stock.move']);

    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(screen.getByText('Partly back')).toBeVisible();
    expect(screen.getAllByText('3 days late')[0]).toBeVisible();
    // Late is a status chip beside Partly back, never in the paragraph
    // beside the title, where a chip's <div> is not valid HTML (K4).
    expect(
      screen.getByText('Partly back').closest('.MuiStack-root'),
    ).toHaveTextContent('Partly back3 days late');
    expect(document.querySelector('p:empty')).toBeNull();
    expect(screen.getByText('moved once')).toBeVisible();
    const lines = screen.getByRole('table', { name: 'What is lent' });
    expect(
      within(lines)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Item', 'Lot', 'Lent', 'Back', 'Closed', 'Still with them']);
    const [, first, second] = within(lines).getAllByRole('row');
    expect(first).toHaveTextContent('VC-0398');
    expect(second).toHaveTextContent('VC-0402');
    expect(
      within(second!)
        .getAllByRole('cell')
        .slice(2)
        .map((cell) => cell.textContent),
    ).toEqual(['7', '3', '0', '4']);
    expect(screen.getByRole('button', { name: 'Change' })).toBeVisible();
    // Step 16's: no Hand over… once lent.
    expect(
      screen.queryByRole('button', { name: 'Hand over…' }),
    ).not.toBeInTheDocument();

    const history = within(
      screen.getByRole('region', { name: 'History' }),
    ).getAllByRole('listitem');
    expect(history.map((entry) => entry.textContent)).toEqual([
      expect.stringContaining('Took back 3 of VC-0402, good · Daniel Okafor'),
      expect.stringContaining(
        'Expected back moved from Nov 30, 2026 to Dec 6, 2026: “The show runs two more days” · Anika Sharma',
      ),
      expect.stringContaining(
        'Handed over, received by Li Wei · Daniel Okafor',
      ),
      expect.stringContaining('Raised · Anika Sharma'),
    ]);
  });

  it('words a day moved at a report in History with its sale a link, and counts it not as moved (CS8a)', async () => {
    renderPage(
      {
        ...LENT,
        dayMoves: [
          {
            fromDay: '2026-12-06',
            toDay: '2026-12-20',
            reason: null,
            sale: { orderId: 'order-31', orderNumber: 'SO-000031' },
            movedByName: 'Daniel Okafor',
            movedAt: '2026-12-09T18:00:00.000Z',
          },
          ...LENT.dayMoves,
        ],
      },
      ['stock.view', 'stock.move', 'orders.view'],
    );

    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(screen.getByText('moved once')).toBeVisible();
    const history = within(screen.getByRole('region', { name: 'History' }));
    const line = history
      .getAllByRole('listitem')
      .find((entry) => entry.textContent?.includes('Next report due moved'));
    expect(line).toHaveTextContent(
      'Next report due moved from Dec 6, 2026 to Dec 20, 2026, at report SO-000031 · Daniel Okafor',
    );
    expect(
      within(line!).getByRole('link', { name: 'SO-000031' }),
    ).toHaveAttribute('href', '/orders/order-31');
  });

  // The board's part ⑨: in 中文 a consignment record's page, its Hand over
  // and its Cancel never call it 借出单, nor say 借出 (words ㊻ to ㊿).
  it('never says 借出 in 中文 on a consignment record’s page, its Hand over or its Cancel', async () => {
    const user = userEvent.setup();
    const record: LentRecordDetail = {
      ...TO_HAND_OVER,
      number: 'CSG-000002',
      kind: 'consignment',
      purpose: null,
      minDaysLeft: 60,
    };
    server.use(
      http.get('/api/v1/lent-records/lr-12', () =>
        HttpResponse.json({ lentRecord: record }),
      ),
      http.get('/api/v1/account/membership', () =>
        HttpResponse.json({ roles: [], whomToAsk: [] }),
      ),
      http.get('/api/v1/lent-records/lr-12/hand-over/places', () =>
        HttpResponse.json({
          lines: [{ lineId: 'line-1', sku: 'VITC-100', quantity: '12.0000' }],
          places: [
            {
              locationId: 'location-a',
              locationName: 'Main Site',
              locationCode: 'MAIN',
              locationPath: [],
              type: 'site',
              hasPlacesInside: false,
              isAvailable: true,
              listed: true,
              lines: [{ lineId: 'line-1', canHandOver: '12.0000' }],
            },
          ],
        }),
      ),
      http.get('/api/v1/lent-records/lr-12/hand-over', () =>
        HttpResponse.json({
          handOver: {
            fromLocationId: 'location-a',
            expectedBack: '2099-12-19',
            lines: [
              {
                lineId: 'line-1',
                variantId: 'variant-lotted',
                sku: 'VITC-100',
                quantity: '12.0000',
                tracksLots: true,
                piles: [
                  {
                    lotId: 'lot-402',
                    lotCode: 'VC-0402',
                    expiresAt: '2100-03-01',
                    expiry: 'date',
                    locationId: 'shelf-1a',
                    locationName: 'Shelf 1-A',
                    locationCode: null,
                    locationPath: ['Main Site'],
                    onHand: '40.0000',
                    take: '12.0000',
                    expired: false,
                    expiresBeforeDue: false,
                    asked: false,
                  },
                ],
                askedLot: null,
                shortBy: null,
                lasting: '40.0000',
                expiresBeforeDue: null,
                expired: null,
                heldForSales: null,
              },
            ],
          } satisfies LentRecordHandOver,
        }),
      ),
    );
    renderWithAuth(
      <IntlProvider locale="zh-Hans" messages={zh} defaultLocale="en">
        <MemoryRouter initialEntries={['/lent-records/lr-12']}>
          <Routes>
            <Route path="/lent-records/:id" element={<LentRecordPage />} />
          </Routes>
        </MemoryRouter>
      </IntlProvider>,
      { permissions: ['stock.view', 'stock.move', 'locations.view'] },
    );

    await screen.findByRole('heading', { name: 'CSG-000002' });
    // The page's own name, 借出与借入, stays (words.md's Names).
    const lent = /借出(?!与借入)/;
    expect(document.body).not.toHaveTextContent(lent);

    await user.click(screen.getByRole('button', { name: '交出…' }));
    const handOver = await screen.findByRole('dialog');
    expect(await within(handOver).findByRole('table')).toHaveTextContent(
      'VC-0402',
    );
    expect(handOver).toHaveTextContent('寄售单上签的名字');
    expect(handOver).toHaveTextContent('打印寄售单');
    expect(handOver).not.toHaveTextContent(lent);
    await user.click(within(handOver).getByRole('button', { name: '取消' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    await user.click(screen.getByRole('button', { name: '取消寄售单' }));
    const cancel = await screen.findByRole('dialog');
    expect(
      within(cancel).getByRole('button', { name: '保留寄售单' }),
    ).toBeVisible();
    expect(
      within(cancel).getByRole('button', { name: '取消寄售单' }),
    ).toBeVisible();
    expect(cancel).not.toHaveTextContent(lent);
  });

  // Review 14: a record's moves on Movements, as an order's page links
  // its own, for a reader who may see stock; Movements takes the record.
  it('links All movements of the record to Movements filtered to it, for a reader who may see stock', async () => {
    const { unmount } = renderPage(CONSIGNED, ['stock.view']);

    expect(
      await screen.findByRole('link', { name: 'All movements of CSG-000003' }),
    ).toHaveAttribute('href', '/movements?lentRecordId=lr-12');
    unmount();

    renderPage(CONSIGNED, ['orders.view']);
    await screen.findByRole('heading', { name: 'CSG-000003' });
    expect(
      screen.queryByRole('link', { name: /All movements of/ }),
    ).not.toBeInTheDocument();
  });

  // Review 17, words ⑳ and ㉘: a consignment record's day is its next
  // report's, under More and in History; a loan's keeps Move the day….
  it('offers Move the report day… on a consignment record, and words a day moved by hand there as its next report’s in History', async () => {
    const user = userEvent.setup();
    renderPage(
      {
        ...CONSIGNED,
        dayMoves: [
          {
            fromDay: '2026-11-30',
            toDay: '2026-12-06',
            reason: 'The store reports at month end',
            sale: null,
            movedByName: 'Anika Sharma',
            movedAt: '2026-11-29T18:00:00.000Z',
          },
        ],
      },
      ['stock.view', 'stock.move'],
    );

    await screen.findByRole('heading', { name: 'CSG-000003' });
    const history = within(screen.getByRole('region', { name: 'History' }));
    expect(
      history
        .getAllByRole('listitem')
        .find((entry) => entry.textContent?.includes('moved from')),
    ).toHaveTextContent(
      'Next report due moved from Nov 30, 2026 to Dec 6, 2026: “The store reports at month end” · Anika Sharma',
    );
    expect(history.queryByText(/Expected back/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(
      await screen.findByRole('menuitem', { name: 'Move the report day…' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('menuitem', { name: 'Move the day…' }),
    ).not.toBeInTheDocument();
  });

  // Review 9: Warehouse may not view orders, so the sale is named, as
  // Sales reported names it, never a link to a refusal.
  it('names a day moved at a report’s sale without a link for a reader who may not view orders', async () => {
    renderPage(
      {
        ...LENT,
        dayMoves: [
          {
            fromDay: '2026-12-06',
            toDay: '2026-12-20',
            reason: null,
            sale: { orderId: 'order-31', orderNumber: 'SO-000031' },
            movedByName: 'Daniel Okafor',
            movedAt: '2026-12-09T18:00:00.000Z',
          },
        ],
      },
      ['stock.view', 'stock.move'],
    );

    await screen.findByRole('heading', { name: 'LN-000012' });
    const history = within(screen.getByRole('region', { name: 'History' }));
    const line = history
      .getAllByRole('listitem')
      .find((entry) => entry.textContent?.includes('Next report due moved'));
    expect(line).toHaveTextContent('at report SO-000031 · Daniel Okafor');
    expect(
      within(line!).queryByRole('link', { name: 'SO-000031' }),
    ).not.toBeInTheDocument();
  });

  it('keeps in History a hand-over, a take-back and a close undone, each greyed with “undone” after it, its undo a line of its own with what, why and who (S29a)', async () => {
    renderPage(
      {
        ...LENT,
        takeBacks: [],
        undoneHandOvers: [
          {
            handedOverAt: '2026-11-28T17:00:00.000Z',
            handedOverByName: 'Anika Sharma',
            receivedBy: null,
            undoneAt: '2026-11-28T17:30:00.000Z',
            undoneByName: 'Anika Sharma',
            undoReason: 'Wrong shelf',
          },
        ],
        undoneTakeBacks: [
          {
            ...LENT.takeBacks[0]!,
            undoneAt: '2026-12-08T19:00:00.000Z',
            undoneByName: 'Anika Sharma',
            undoReason: 'Counted twice by mistake',
          },
        ],
        undoneCloses: [
          {
            id: 'close-1',
            closedAt: '2026-12-09T18:00:00.000Z',
            closedByName: 'Daniel Okafor',
            piles: [
              {
                lineId: 'line-1',
                sku: 'VITC-100',
                lotId: 'lot-398',
                lotCode: 'VC-0398',
                quantity: '5.0000',
                outcome: 'lost',
                note: 'Lost at the show',
              },
            ],
            undoneAt: '2026-12-09T19:00:00.000Z',
            undoneByName: 'Daniel Okafor',
            undoReason: 'Found in the van',
          },
        ],
      },
      ['stock.view'],
    );

    await screen.findByRole('heading', { name: 'LN-000012' });
    const history = within(
      screen.getByRole('region', { name: 'History' }),
    ).getAllByRole('listitem');
    expect(history.map((entry) => entry.textContent)).toEqual([
      expect.stringContaining(
        'Close undone, 5 of VC-0398: “Found in the van” · Daniel Okafor',
      ),
      expect.stringMatching(
        /Closed 5 of VC-0398, lost or damaged · Daniel Okafor · undone$/,
      ),
      expect.stringContaining(
        'Take-back undone, 3 of VC-0402: “Counted twice by mistake” · Anika Sharma',
      ),
      expect.stringMatching(
        /Took back 3 of VC-0402, good · Daniel Okafor · undone$/,
      ),
      expect.stringContaining('Expected back moved from'),
      expect.stringMatching(/Handed over, received by Li Wei · Daniel Okafor$/),
      expect.stringContaining('Hand-over undone: “Wrong shelf” · Anika Sharma'),
      expect.stringMatching(/Handed over · Anika Sharma · undone$/),
      expect.stringContaining('Raised · Anika Sharma'),
    ]);
    // A step undone is greyed, and its undo is not.
    expect(history[1]).toHaveStyle({ color: 'rgba(0, 0, 0, 0.6)' });
    expect(history[0]).not.toHaveStyle({ color: 'rgba(0, 0, 0, 0.6)' });
  });

  it('says above the fields that the hand-over was undone, by whom and why, from the last of its hand-overs undone (S41a)', async () => {
    renderPage(
      {
        ...TO_HAND_OVER,
        undoneHandOvers: [
          {
            handedOverAt: '2026-11-28T17:00:00.000Z',
            handedOverByName: 'Anika Sharma',
            receivedBy: 'Li Wei',
            undoneAt: '2026-11-28T17:30:00.000Z',
            undoneByName: 'Daniel Okafor',
            undoReason: 'Wrong shelf',
          },
        ],
      },
      ['stock.view'],
    );

    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(
      screen.getByText(
        /^Hand-over undone .+ by Daniel Okafor: “Wrong shelf”\. Each lot is back on its shelf\.$/,
      ),
    ).toBeVisible();
  });

  it('names who cancelled a record, and keeps its hand-over undone before (S29a)', async () => {
    renderPage(
      {
        ...TO_HAND_OVER,
        status: 'cancelled',
        cancelledAt: '2026-11-29T18:00:00.000Z',
        cancelledByName: 'Daniel Okafor',
        undoneHandOvers: [
          {
            handedOverAt: '2026-11-28T17:00:00.000Z',
            handedOverByName: 'Anika Sharma',
            receivedBy: 'Li Wei',
            undoneAt: '2026-11-28T17:30:00.000Z',
            undoneByName: 'Anika Sharma',
            undoReason: 'Wrong shelf',
          },
        ],
      },
      ['stock.view'],
    );

    await screen.findByRole('heading', { name: 'LN-000012' });
    const history = within(
      screen.getByRole('region', { name: 'History' }),
    ).getAllByRole('listitem');
    expect(history.map((entry) => entry.textContent)).toEqual([
      expect.stringMatching(/Cancelled · Daniel Okafor$/),
      expect.stringContaining('Hand-over undone: “Wrong shelf” · Anika Sharma'),
      expect.stringMatching(
        /Handed over, received by Li Wei · Anika Sharma · undone$/,
      ),
      expect.stringContaining('Raised · Anika Sharma'),
    ]);
  });

  it('hands over with the proposal, Received by as typed, and reads the record again at its title (R3; the table’s rows 6 and 7)', async () => {
    const user = userEvent.setup();
    let handedOver = false;
    const sent: unknown[] = [];
    const plan: LentRecordHandOver = {
      fromLocationId: 'location-a',
      expectedBack: '2099-12-19',
      lines: [
        {
          lineId: 'line-1',
          variantId: 'variant-lotted',
          sku: 'VITC-100',
          quantity: '12.0000',
          tracksLots: true,
          piles: [
            {
              lotId: 'lot-402',
              lotCode: 'VC-0402',
              expiresAt: '2100-03-01',
              expiry: 'date',
              locationId: 'shelf-1a',
              locationName: 'Shelf 1-A',
              locationCode: null,
              locationPath: ['Main Site'],
              onHand: '40.0000',
              take: '12.0000',
              expired: false,
              expiresBeforeDue: false,
              asked: false,
            },
          ],
          askedLot: null,
          shortBy: null,
          lasting: '40.0000',
          expiresBeforeDue: null,
          expired: null,
          heldForSales: null,
        },
      ],
    };
    renderPage(TO_HAND_OVER, ['stock.view', 'stock.move', 'locations.view']);
    server.use(
      http.get('/api/v1/lent-records/lr-12', () =>
        HttpResponse.json({ lentRecord: handedOver ? LENT : TO_HAND_OVER }),
      ),
      // Take from's places: Main Site, every line in full (S27a).
      http.get('/api/v1/lent-records/lr-12/hand-over/places', () =>
        HttpResponse.json({
          lines: [{ lineId: 'line-1', sku: 'VITC-100', quantity: '12.0000' }],
          places: [
            {
              locationId: 'location-a',
              locationName: 'Main Site',
              locationCode: 'MAIN',
              locationPath: [],
              type: 'site',
              hasPlacesInside: false,
              isAvailable: true,
              listed: true,
              lines: [{ lineId: 'line-1', canHandOver: '12.0000' }],
            },
          ],
        }),
      ),
      http.get('/api/v1/lent-records/lr-12/hand-over', () =>
        HttpResponse.json({ handOver: plan }),
      ),
      http.post('/api/v1/lent-records/lr-12/hand-over', async ({ request }) => {
        sent.push(await request.json());
        handedOver = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await user.click(await screen.findByRole('button', { name: 'Hand over…' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Hand over · LN-000012',
    });
    // Take from, where it starts, the place that holds the goods chosen.
    expect(
      await within(dialog).findByRole('combobox', { name: /Take from/ }),
    ).toHaveFocus();
    const proposed = await within(dialog).findByRole('table');
    expect(proposed).toHaveTextContent('VC-0402');
    expect(proposed).toHaveTextContent('Main Site › Shelf 1-A');
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Received by' }),
      'Li Wei',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Hand over' }));

    expect(await screen.findByText('Partly back')).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'LN-000012' })).toHaveFocus(),
    );
    expect(sent).toEqual([
      { fromLocationId: 'location-a', receivedBy: 'Li Wei' },
    ]);
  });

  it('opens Edit from Hand over where confirmed sales hold some, Hand over closed (K31)', async () => {
    const user = userEvent.setup();
    renderPage(TO_HAND_OVER, ['stock.view', 'stock.move', 'locations.view']);
    server.use(
      http.get('/api/v1/lent-records/lr-12/hand-over/places', () =>
        HttpResponse.json({
          lines: [{ lineId: 'line-1', sku: 'VITC-100', quantity: '12.0000' }],
          places: [
            {
              locationId: 'location-a',
              locationName: 'Main Site',
              locationCode: 'MAIN',
              locationPath: [],
              type: 'site',
              hasPlacesInside: false,
              isAvailable: true,
              listed: true,
              byHandOnly: false,
              lines: [
                { lineId: 'line-1', canHandOver: '2.0000', byHand: '2.0000' },
              ],
            },
          ],
        }),
      ),
      http.get('/api/v1/lent-records/lr-12/hand-over', () =>
        HttpResponse.json({
          handOver: {
            fromLocationId: 'location-a',
            expectedBack: '2099-12-19',
            lines: [
              {
                lineId: 'line-1',
                variantId: 'variant-lotted',
                sku: 'VITC-100',
                quantity: '12.0000',
                tracksLots: false,
                piles: [],
                askedLot: null,
                shortBy: '10.0000',
                lasting: null,
                expiresBeforeDue: null,
                expired: null,
                heldForSales: {
                  takeable: '2.0000',
                  held: '40.0000',
                  orders: [{ id: 'order-4', number: 'SO-000004' }],
                },
              },
            ],
          } satisfies LentRecordHandOver,
        }),
      ),
    );

    await user.click(await screen.findByRole('button', { name: 'Hand over…' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Hand over · LN-000012',
    });
    await user.click(
      await within(dialog).findByRole('button', { name: 'Edit the record' }),
    );

    expect(
      await screen.findByRole('dialog', { name: 'Edit LN-000012' }),
    ).toBeVisible();
    expect(
      screen.queryByRole('dialog', { name: 'Hand over · LN-000012' }),
    ).not.toBeInTheDocument();
  });

  it('offers Take back… and, under More, Move the day…, Close what will not come back…, Undo the last take-back naming it and Undo hand-over greyed once anything is back; an undo asks why first and lands at the title (R4, R5; the table’s rows 9 and 13)', async () => {
    const user = userEvent.setup();
    let undone = false;
    const sent: unknown[] = [];
    renderPage(LENT, ['stock.view', 'stock.move', 'stock.adjust']);
    server.use(
      http.get('/api/v1/lent-records/lr-12', () =>
        HttpResponse.json({
          lentRecord: undone ? { ...LENT, takeBacks: [] } : LENT,
        }),
      ),
      http.post(
        '/api/v1/lent-records/lr-12/undo-take-back',
        async ({ request }) => {
          sent.push(await request.json());
          undone = true;
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );

    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(screen.getByRole('button', { name: 'Take back…' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'More' }));
    const items = await screen.findAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Move the day…',
      'Close what will not come back…',
      // Its day in the organization's days, then what it moved.
      expect.stringMatching(
        /^Undo the last take-backDec \d+, 2026, 3 of VC-0402$/,
      ),
      'Undo hand-overNot once goods are back',
    ]);
    expect(items[3]).toHaveAttribute('aria-disabled', 'true');

    await user.click(items[2]!);
    const dialog = await screen.findByRole('dialog', {
      name: 'Undo the last take-back · LN-000012',
    });
    expect(dialog).toHaveTextContent(
      /2026, 3 of VC-0402 go to Acme Retail again/,
    );
    const why = within(dialog).getByRole('textbox', { name: /Why/ });
    expect(why).toHaveFocus();
    await user.click(
      within(dialog).getByRole('button', { name: 'Undo the last take-back' }),
    );
    expect(
      await within(dialog).findByText('Say why it is undone.'),
    ).toBeVisible();
    expect(sent).toEqual([]);

    await user.type(why, 'Recorded 3, it was 2');
    await user.click(
      within(dialog).getByRole('button', { name: 'Undo the last take-back' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'LN-000012' })).toHaveFocus(),
    );
    expect(sent).toEqual([
      { takeBackId: 'tb-1', reason: 'Recorded 3, it was 2' },
    ]);
  });

  it('names the record in Undo hand-over’s notice kept whole (K3)', async () => {
    const user = userEvent.setup();
    const nothingBack: LentRecordDetail = {
      ...LENT,
      takeBacks: [],
      lines: LENT.lines.map((line) => ({
        ...line,
        back: '0.0000',
        lots: line.lots.map((lot) => ({ ...lot, back: '0.0000' })),
      })),
    };
    renderPage(nothingBack, ['stock.view', 'stock.move']);

    await user.click(await screen.findByRole('button', { name: 'More' }));
    await user.click(
      await screen.findByRole('menuitem', { name: 'Undo hand-over' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Undo hand-over · LN-000012',
    });
    expect(
      within(dialog).getByText('LN-000012', { selector: 'span' }),
    ).toHaveAttribute('translate', 'no');
  });

  it('shows no Close to a role without stock.adjust, and no Take back… or More without stock.move, each saying whom to ask (A3, #851)', async () => {
    const { unmount } = renderPage(LENT, ['stock.view', 'stock.move']);
    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(
      await screen.findByText(
        'Your role does not include closing goods that will not come back.',
      ),
    ).toBeVisible();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(
      (await screen.findAllByRole('menuitem')).map((item) => item.textContent),
    ).not.toContain('Close what will not come back…');
    unmount();

    renderPage(LENT, ['stock.view']);
    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(
      screen.queryByRole('button', { name: 'Take back…' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'More' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        'Your role does not include taking goods back or moving their day.',
      ),
    ).toBeVisible();
  });
});

describe('LentRecordPage, a lot’s flag and the late chip (#873’s 28)', () => {
  const flagged = (
    record: LentRecordDetail,
    lot: Partial<LentRecordDetail['lines'][number]['lots'][number]>,
  ): LentRecordDetail => ({
    ...record,
    lines: [
      {
        ...record.lines[0]!,
        lots: record.lines[0]!.lots.map((each) =>
          each.lotCode === 'VC-0410' || each.lotCode === 'VC-0402'
            ? { ...each, ...lot }
            : each,
        ),
      },
    ],
  });

  it('flags a consignment record’s lot short of the store’s days only while the store still holds some of it', async () => {
    renderPage(
      flagged(CONSIGNED, {
        expiresBeforeDue: true,
        sold: '5.0000',
        stillWithThem: '0.0000',
      }),
      ['stock.view'],
    );
    await screen.findByRole('heading', { name: 'CSG-000003' });
    expect(
      screen.queryByText(/^Fewer than 60 days left$/),
    ).not.toBeInTheDocument();
  });

  it('flags a loan’s lot that expires before the day back only while the holder still has some of it', async () => {
    const { unmount } = renderPage(
      flagged(LENT, { expiresBeforeDue: true, stillWithThem: '4.0000' }),
      ['stock.view'],
    );
    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(screen.getByText('Expires before it is due back')).toBeVisible();
    unmount();

    renderPage(
      flagged(LENT, {
        expiresBeforeDue: true,
        back: '7.0000',
        stillWithThem: '0.0000',
      }),
      ['stock.view'],
    );
    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(
      screen.queryByText('Expires before it is due back'),
    ).not.toBeInTheDocument();
  });

  it('draws a late record’s page with no element where the browser refuses it: the late chip inside the day’s paragraph is a span, no div inside a paragraph', async () => {
    renderPage(LENT, ['stock.view']);
    await screen.findByRole('heading', { name: 'LN-000012' });
    // The title's chip and the day's.
    expect(screen.getAllByText('3 days late')).toHaveLength(2);
    // React's "<div> cannot be a descendant of <p>" is said once a run, so
    // the page's own markup is what is checked.
    expect(document.body.querySelectorAll('p div')).toHaveLength(0);
  });
});

describe('LentRecordPage, a consignment record (ADR-099, amended, R9)', () => {
  it('reads On consignment: Next report due, no why, each lot with Sent and Sold, a lot short of the store’s days flagged in Ship’s words, and the way back to its own tab', async () => {
    renderPage(CONSIGNED, ['stock.view', 'orders.view', 'invoices.view']);

    const title = await screen.findByRole('heading', { name: 'CSG-000003' });
    expect(title).toBeVisible();
    expect(screen.getAllByText('On consignment')[0]).toBeVisible();
    expect(screen.getByText('Next report due')).toBeVisible();
    expect(screen.queryByText('Expected back')).not.toBeInTheDocument();
    expect(screen.queryByText('Why')).not.toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Lent and borrowed' }),
    ).toHaveAttribute('href', '/lent-records?tab=consignment');

    const lines = screen.getByRole('table', {
      name: 'What is on consignment',
    });
    expect(
      within(lines)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual([
      'Item',
      'Lot',
      'Sent',
      'Sold',
      'Back',
      'Closed',
      'Still with them',
    ]);
    const sold = within(lines).getByRole('row', { name: /VC-0402/ });
    expect(
      within(sold)
        .getAllByRole('cell')
        .slice(2)
        .map((cell) => cell.textContent),
    ).toEqual(['7', '3', '0', '0', '4']);
    // The store asks 60 days; VC-0410 has fewer (CS3a).
    const short = within(lines).getByRole('row', { name: /VC-0410/ });
    expect(within(short).getByText('Fewer than 60 days left')).toBeVisible();
    expect(
      screen.queryByText('Expires before it is due back'),
    ).not.toBeInTheDocument();
  });

  it('names in History the lots handed over under the store’s days, by the days kept with the hand-over; none where no lot was under them (CS29a; words.md’s ⑪)', async () => {
    const handedOver = () =>
      within(screen.getByRole('region', { name: 'History' }))
        .getAllByRole('listitem')
        .map((entry) => entry.textContent)
        .find((text) => text?.includes('Handed over'));
    const { unmount } = renderPage(
      {
        ...CONSIGNED,
        // The store asks 60 days now; 120 were kept with the hand-over.
        handOverMinDaysLeft: 120,
        lines: [
          {
            ...CONSIGNED.lines[0]!,
            lots: CONSIGNED.lines[0]!.lots.map((lot) => ({
              ...lot,
              underStoreMinimum: true,
            })),
          },
        ],
      },
      ['stock.view'],
    );
    await screen.findByRole('heading', { name: 'CSG-000003' });
    expect(handedOver()).toMatch(
      /Handed over, received by Li Wei · VC-0402 and VC-0410 under the store’s 120 days · Daniel Okafor$/,
    );
    unmount();

    renderPage(CONSIGNED, ['stock.view']);
    await screen.findByRole('heading', { name: 'CSG-000003' });
    expect(handedOver()).toMatch(
      /Handed over, received by Li Wei · Daniel Okafor$/,
    );
  });

  // Review 23: a consignment record's value in its own words, and a sale
  // whose invoice is still to make, which a role that may not invoice
  // leaves (CE11).
  it('names a consignment record’s value Value on consignment, at cost, for whoever may see costs', async () => {
    renderPage(
      {
        ...CONSIGNED,
        valueLent: { currency: 'CAD', amount: '185.00', provisional: false },
      },
      ['stock.view', 'costs.view'],
    );
    await screen.findByRole('heading', { name: 'CSG-000003' });
    expect(screen.getByText('Value on consignment, at cost')).toBeVisible();
    expect(screen.getByText('CA$185.00')).toBeVisible();
    expect(screen.queryByText('Value lent, at cost')).not.toBeInTheDocument();
  });

  it('says Still to make for a reported sale with no invoice yet, and — for a voided one', async () => {
    renderPage(
      {
        ...CONSIGNED,
        sales: CONSIGNED.sales.map((sale) => ({ ...sale, invoice: null })),
      },
      ['stock.view', 'orders.view', 'invoices.view'],
    );

    const section = await screen.findByRole('region', {
      name: 'Sales reported',
    });
    const rows = within(within(section).getByRole('table'))
      .getAllByRole('row')
      .slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/3 eachStill to make$/),
      expect.stringMatching(/2 each—$/),
    ]);
  });

  it('lists the sales reported, the newest first, each with its report number, day, quantity and invoice, a voided one greyed and undone; History says each report and its undo (CS9a; words.md’s ⑦)', async () => {
    renderPage(CONSIGNED, ['stock.view', 'orders.view', 'invoices.view']);

    const section = await screen.findByRole('region', {
      name: 'Sales reported',
    });
    const table = within(section).getByRole('table');
    // Review 53, words ㊷: the day's column reads Sales up to.
    expect(
      within(table).getByRole('columnheader', { name: 'Sales up to' }),
    ).toBeInTheDocument();
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringMatching(/^SO-000036HH-NOV-02Nov 30, 20263 eachDraft$/),
      expect.stringMatching(/^SO-000031 · undoneHH-NOV-01Nov 15, 20262 each—$/),
    ]);
    expect(
      within(rows[0]!).getByRole('link', { name: 'SO-000036' }),
    ).toHaveAttribute('href', '/orders/so-36');
    expect(
      within(rows[0]!).getByRole('link', { name: 'Draft' }),
    ).toHaveAttribute('href', '/invoices/inv-9');

    const history = screen.getByRole('region', { name: 'History' });
    const lines = within(history)
      .getAllByRole('listitem')
      .map((line) => line.textContent);
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /Reported sold 3 each, SO-000036 · Daniel Okafor$/,
        ),
        expect.stringMatching(
          /Reported sold 2 each, SO-000031 · Daniel Okafor · undone$/,
        ),
        expect.stringMatching(
          /Report sold undone, SO-000031: “Counted twice” · Anika Sharma$/,
        ),
      ]),
    );
  });

  it('offers Report sold… to whoever moves stock and may create and ship a sale, Take back… beside it; it opens on the store’s report number, and after its save the page lands at its title (R4; the table’s rows 6 and 7)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    // Not late, so the report asks no next day (CS31a).
    renderPage({ ...CONSIGNED, daysLate: null }, [
      'stock.view',
      'stock.move',
      'orders.create',
      'orders.ship',
    ]);
    server.use(
      http.get('/api/v1/lent-records/lr-12/report-sold', () =>
        HttpResponse.json({
          reportSold: {
            placeName: 'Harbour Health',
            currency: 'CAD',
            hasPriceList: true,
            sameReports: null,
            invoiceMakers: null,
            lines: [
              {
                lineId: 'line-1',
                variantId: 'v-1',
                sku: 'VITC-100',
                tracksLots: true,
                stillWithThem: '9.0000',
                lots: [],
                unitPrice: '9.0000',
                currency: 'CAD',
              },
            ],
          },
        } satisfies ReportSoldPlanEnvelope),
      ),
      http.post(
        '/api/v1/lent-records/lr-12/report-sold',
        async ({ request }) => {
          sent.push(await request.json());
          return HttpResponse.json({
            reportedSale: {
              orderId: 'so-41',
              orderNumber: 'SO-000041',
              shipmentId: 'sh-41',
              invoiceId: 'inv-50',
              invoiceMakers: null,
              recordClosed: false,
              expiredLots: [],
            },
          });
        },
      ),
    );

    await screen.findByRole('heading', { name: 'CSG-000003' });
    expect(screen.getByRole('button', { name: 'Take back…' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Report sold…' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Report sold · CSG-000003 · Harbour Health',
    });
    expect(
      within(dialog).getByRole('textbox', { name: 'Store’s report no.' }),
    ).toHaveFocus();
    await user.type(
      await within(dialog).findByRole('textbox', { name: 'Sold of VITC-100' }),
      '2',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'CSG-000003' })).toHaveFocus(),
    );
    expect(sent).toEqual([
      expect.objectContaining({
        lines: [
          { lineId: 'line-1', quantity: '2', unitPrice: '9', currency: 'CAD' },
        ],
      }),
    ]);
  });

  it('offers no Report sold… where the role lacks a right it needs, the nearest line saying whom to ask (A2)', async () => {
    const { unmount } = renderPage(CONSIGNED, ['stock.view', 'stock.move']);
    await screen.findByRole('heading', { name: 'CSG-000003' });
    expect(
      screen.queryByRole('button', { name: 'Report sold…' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Take back…' })).toBeVisible();
    expect(
      await screen.findByText(
        'Your role does not include reporting goods sold, which makes a sale and ships it.',
      ),
    ).toBeVisible();
    unmount();

    renderPage(CONSIGNED, ['stock.view', 'orders.create', 'orders.ship']);
    await screen.findByRole('heading', { name: 'CSG-000003' });
    expect(
      screen.queryByRole('button', { name: 'Report sold…' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        'Your role does not include reporting goods sold, taking goods back or moving their day.',
      ),
    ).toBeVisible();
    expect(
      screen.queryByText(
        'Your role does not include taking goods back or moving their day.',
      ),
    ).not.toBeInTheDocument();
  });

  it('greys Undo hand-over once anything is sold, saying why (R3)', async () => {
    const user = userEvent.setup();
    renderPage(CONSIGNED, ['stock.view', 'stock.move', 'stock.adjust']);

    await screen.findByRole('heading', { name: 'CSG-000003' });
    await user.click(screen.getByRole('button', { name: 'More' }));
    const undo = (await screen.findAllByRole('menuitem')).find((item) =>
      item.textContent?.startsWith('Undo hand-over'),
    );
    expect(undo).toHaveTextContent('Undo hand-overNot once goods are sold');
    expect(undo).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('LentRecordPage, a loan a partner holds, part of it bought (CQ6a)', () => {
  const MAY_REPORT = [
    'stock.view',
    'stock.move',
    'orders.create',
    'orders.ship',
  ];

  it('offers Report sold… under More, after Close, never as a button; its dialog has no Next report due, the save sends no day, and the page lands at its title', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    renderPage(LENT, [...MAY_REPORT, 'stock.adjust']);
    server.use(
      http.get('/api/v1/lent-records/lr-12/report-sold', () =>
        HttpResponse.json({
          reportSold: {
            placeName: 'With Acme Retail',
            currency: 'CAD',
            hasPriceList: true,
            sameReports: null,
            invoiceMakers: null,
            lines: [
              {
                lineId: 'line-1',
                variantId: 'v-1',
                sku: 'VITC-100',
                tracksLots: true,
                stillWithThem: '9.0000',
                lots: [],
                unitPrice: '9.0000',
                currency: 'CAD',
              },
            ],
          },
        } satisfies ReportSoldPlanEnvelope),
      ),
      http.post(
        '/api/v1/lent-records/lr-12/report-sold',
        async ({ request }) => {
          sent.push(await request.json());
          return HttpResponse.json({
            reportedSale: {
              orderId: 'so-42',
              orderNumber: 'SO-000042',
              shipmentId: 'sh-42',
              invoiceId: 'inv-51',
              invoiceMakers: null,
              recordClosed: false,
              expiredLots: [],
            },
          });
        },
      ),
    );

    await screen.findByRole('heading', { name: 'LN-000012' });
    expect(
      screen.queryByRole('button', { name: 'Report sold…' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Take back…' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'More' }));
    const items = (await screen.findAllByRole('menuitem')).map(
      (item) => item.textContent,
    );
    expect(items.indexOf('Report sold…')).toBe(
      items.indexOf('Close what will not come back…') + 1,
    );
    await user.click(screen.getByRole('menuitem', { name: 'Report sold…' }));

    const dialog = await screen.findByRole('dialog', {
      name: 'Report sold · LN-000012 · Acme Retail',
    });
    // Where a loan's prices come from, said of its holder (Ⓒ; second
    // review 2-5 and 2-8).
    expect(
      await within(dialog).findByText(
        'Prices come from the price list that applies to this holder and can be changed; an item not on it is left blank. Lots are taken earliest expiry first.',
      ),
    ).toBeVisible();
    await user.type(
      await within(dialog).findByRole('textbox', { name: 'Sold of VITC-100' }),
      '2',
    );
    expect(within(dialog).queryByLabelText(/Next report due/)).toBeNull();
    await user.click(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'LN-000012' })).toHaveFocus(),
    );
    expect(sent).toHaveLength(1);
    expect(sent[0]).not.toHaveProperty('expectedBack');
    expect(sent[0]).toMatchObject({
      lines: [
        { lineId: 'line-1', quantity: '2', unitPrice: '9', currency: 'CAD' },
      ],
    });
  });

  it('offers no Report sold… on a loan our own people hold, nor to a role that may not make and ship a sale, and no line about it', async () => {
    const user = userEvent.setup();
    const { unmount } = renderPage(
      {
        ...LENT,
        partnerId: null,
        partnerName: null,
        whoAndWhere: 'Maria, sales car',
      },
      MAY_REPORT,
    );
    await screen.findByRole('heading', { name: 'LN-000012' });
    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(
      (await screen.findAllByRole('menuitem')).map((item) => item.textContent),
    ).not.toContain('Report sold…');
    unmount();

    renderPage(LENT, ['stock.view', 'stock.move']);
    await screen.findByRole('heading', { name: 'LN-000012' });
    await user.click(screen.getByRole('button', { name: 'More' }));
    expect(
      (await screen.findAllByRole('menuitem')).map((item) => item.textContent),
    ).not.toContain('Report sold…');
    expect(
      screen.queryByText(/Your role does not include reporting goods sold/),
    ).not.toBeInTheDocument();
  });

  it('reads Sold beside Lent once the partner bought some, and lists the sale under Sales reported; a loan with none sold has no Sold', async () => {
    const bought: LentRecordDetail = {
      ...LENT,
      lines: [
        {
          ...LENT.lines[0]!,
          sold: '2.0000',
          stillWithThem: '7.0000',
          lots: [
            LENT.lines[0]!.lots[0]!,
            {
              ...LENT.lines[0]!.lots[1]!,
              sold: '2.0000',
              stillWithThem: '2.0000',
            },
          ],
        },
      ],
      sales: [
        {
          ...CONSIGNED.sales[0]!,
          reportNumber: null,
          quantities: [{ unitOfMeasure: 'each', quantity: '2.0000' }],
        },
      ],
    };
    const { unmount } = renderPage(bought, ['stock.view', 'orders.view']);
    const lines = await screen.findByRole('table', { name: 'What is lent' });
    expect(
      within(lines)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual([
      'Item',
      'Lot',
      'Lent',
      'Sold',
      'Back',
      'Closed',
      'Still with them',
    ]);
    const row = within(lines).getByRole('row', { name: /VC-0402/ });
    expect(
      within(row)
        .getAllByRole('cell')
        .slice(2)
        .map((cell) => cell.textContent),
    ).toEqual(['7', '2', '3', '0', '2']);
    const section = screen.getByRole('region', { name: 'Sales reported' });
    expect(
      within(section).getByRole('link', { name: 'SO-000036' }),
    ).toHaveAttribute('href', '/orders/so-36');
    unmount();

    renderPage(LENT, ['stock.view', 'orders.view']);
    const plain = await screen.findByRole('table', { name: 'What is lent' });
    expect(
      within(plain)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).not.toContain('Sold');
    expect(
      screen.queryByRole('region', { name: 'Sales reported' }),
    ).not.toBeInTheDocument();
  });
});

describe('LentRecordPage on a phone (review 35)', () => {
  beforeEach(() => {
    atWidth(390);
    return () => vi.unstubAllGlobals();
  });

  it('draws each line as a card, every figure beside its label, Still with them among them', async () => {
    renderPage(LENT, ['stock.view']);

    const card = (await screen.findByRole('link', { name: 'VC-0402' })).closest(
      'li',
    )!;
    expect(card).toHaveTextContent('Vitamin C 500 mg, 100 ct VITC-100');
    expect(card).toHaveTextContent('Still with them4');
    expect(card).toHaveTextContent('Back3');
    expect(
      screen.queryByRole('table', { name: 'What is lent' }),
    ).not.toBeInTheDocument();
    // The cards are a list named as the table is (2nd 18).
    expect(card.closest('ul')).toHaveAccessibleName('What is lent');
  });

  it('says on a card the lot asked for, as the table does, while to hand over (2nd 18)', async () => {
    renderPage(
      {
        ...TO_HAND_OVER,
        lines: [
          {
            ...TO_HAND_OVER.lines[0]!,
            askedLotId: 'lot-402',
            askedLotCode: 'VC-0402',
          },
        ],
      },
      ['stock.view'],
    );

    const asked = await screen.findByText(/^Asked for: lot/);
    expect(asked).toHaveTextContent('Asked for: lot VC-0402');
    expect(asked.closest('li')).toBeInTheDocument();
  });
});
