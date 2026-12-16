import {
  render as renderBare,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { ReactElement } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type {
  Location,
  ReturnableLine,
  ReturnAuthorizationDetail,
  ReturnAuthorizationSummary,
} from '../api/types.gen';
import { ToastProvider } from '../components/toast-provider';
import { server } from '../test/setup';
import { ReturnOrderDialog } from './return-order-dialog';

/** Inside a router, as a lot's link and the last box's message need. */
function render(dialog: ReactElement) {
  return renderBare(
    <ToastProvider>
      <MemoryRouter initialEntries={['/orders/order-1']}>
        <Routes>
          <Route path="/orders/:id" element={dialog} />
          <Route
            path="/return-authorizations/:id"
            element={<p>The authorization’s page</p>}
          />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

const RETURNABLE: ReturnableLine[] = [
  {
    lineId: 'l-focus',
    sku: 'FOCUS-60CT',
    unitOfMeasure: 'each',
    tracksLots: true,
    quantityFulfilled: '25.0000',
    quantityReturned: '0.0000',
    lots: [
      {
        lotId: 'lot-early',
        code: 'EARLY',
        expiresAt: null,
        expiry: 'none',
        shipped: '10.0000',
        returned: '0.0000',
      },
      {
        lotId: 'lot-late',
        code: 'LATE',
        expiresAt: null,
        expiry: 'none',
        shipped: '15.0000',
        returned: '0.0000',
      },
    ],
    fromBefore: null,
  },
  {
    lineId: 'l-scoop',
    sku: 'SCOOP',
    unitOfMeasure: 'each',
    tracksLots: false,
    quantityFulfilled: '10.0000',
    quantityReturned: '0.0000',
    lots: [],
    fromBefore: null,
  },
];

/** An open RMA on the order, expecting goods, 3 of 5 still to come. */
function rma(
  id: string,
  number: string,
  over: Partial<ReturnAuthorizationSummary> = {},
): ReturnAuthorizationSummary {
  return {
    id,
    number,
    status: 'open',
    orderId: 'order-1',
    orderNumber: 'SO-000009',
    orderReference: null,
    partnerId: 'harbour',
    partnerName: 'Harbour Health',
    reason: 'Cracked in transit',
    expectsGoods: true,
    quantities: {
      unit: 'each',
      expected: '5.0000',
      back: '2.0000',
      toCome: '3.0000',
    },
    allBack: false,
    createdAt: '2026-11-30T18:00:00.000Z',
    ...over,
  };
}

/** The order's open RMAs, what shipped, and each return kept as sent. */
function answer(rmas: ReturnAuthorizationSummary[], allBack = false) {
  const sent: { returnAuthorizationId?: string; lines: unknown[] }[] = [];
  server.use(
    http.get('/api/v1/orders/order-1/returns/returnable', () =>
      HttpResponse.json(RETURNABLE),
    ),
    http.get('/api/v1/return-authorizations', () =>
      HttpResponse.json({ entries: rmas, nextCursor: null }),
    ),
    http.get('/api/v1/return-authorizations/:id', ({ params }) => {
      const summary = rmas.find((each) => each.id === params.id)!;
      const detail: ReturnAuthorizationDetail = {
        ...summary,
        allBack,
        invoiceId: null,
        invoiceNumber: null,
        sendBackTo: null,
        returnToStore: null,
        note: null,
        closedAt: null,
        cancelledAt: null,
        lines: [],
      };
      return HttpResponse.json({ returnAuthorization: detail });
    }),
    http.post('/api/v1/orders/order-1/returns', async ({ request }) => {
      sent.push((await request.json()) as (typeof sent)[number]);
      return HttpResponse.json({ orderReturn: { id: 'r1' } }, { status: 201 });
    }),
  );
  return sent;
}

const BIN: Location = {
  id: 'loc-returns',
  type: 'bin',
  name: 'Returns',
  code: null,
  parentId: null,
  isAvailable: false,
  isActive: true,
  holder: null,
  address: null,
};

/** Two of SCOOP into the Returns bin, ready to save. */
async function fillIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Return SCOOP'), '2');
  await user.click(screen.getByLabelText(/Put it in/));
  await user.click(
    await screen.findByRole('option', { name: /Returns \(not available\)/ }),
  );
}

const dialogOf = (over: { rmaId?: string; onRmaPage?: boolean } = {}) => (
  <ReturnOrderDialog
    open
    orderId="order-1"
    locations={[BIN]}
    canSeeRmas
    {...over}
    onClose={() => undefined}
    onReturned={() => undefined}
  />
);

describe('ReturnOrderDialog', () => {
  /**
   * A sale a store reported from a consignment record still open: the
   * store is Put it in's last choice, and the return names the record,
   * never the store's place (ADR-099, amended, CE6, CE13).
   */
  it('offers the store on its record as the last place to put it in, and sends the record, never a place', async () => {
    const user = userEvent.setup();
    const sent = answer([]) as unknown as Record<string, unknown>[];
    render(
      <ReturnOrderDialog
        open
        orderId="order-1"
        locations={[BIN]}
        returnToStore={{
          lentRecordId: 'record-3',
          number: 'CSG-000003',
          storeName: 'Harbour Health',
        }}
        canSeeRmas
        onClose={() => undefined}
        onReturned={() => undefined}
      />,
    );

    await user.type(await screen.findByLabelText('Return SCOOP'), '2');
    await user.click(screen.getByLabelText(/Put it in/));
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Returns (not available)',
      'With Harbour Health (consignment record CSG-000003)',
    ]);
    await user.click(options[1]!);
    await user.click(screen.getByRole('button', { name: 'Receive return' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({
      lentRecordId: 'record-3',
      lines: [{ lineId: 'l-scoop', quantity: '2' }],
    });
    expect(sent[0]).not.toHaveProperty('toLocationId');
  });

  it('offers no store for any other sale, nor once its record is closed', async () => {
    const user = userEvent.setup();
    answer([]);
    render(dialogOf());

    await screen.findByLabelText('Return SCOOP');
    await user.click(screen.getByLabelText(/Put it in/));
    expect(
      (await screen.findAllByRole('option')).map(
        (option) => option.textContent,
      ),
    ).toEqual(['Returns (not available)']);
  });

  /**
   * Tracked lines go out as lots and untracked as a quantity, and a line
   * left empty is not sent at all. The dialog never sums the lots itself.
   */
  it('sends lots for tracked lines and a quantity for the rest', async () => {
    const user = userEvent.setup();
    const sent: { lines: unknown[] }[] = [];

    server.use(
      http.get('/api/v1/orders/order-1/returns/returnable', () =>
        HttpResponse.json(RETURNABLE),
      ),
      http.post('/api/v1/orders/order-1/returns', async ({ request }) => {
        sent.push((await request.json()) as (typeof sent)[number]);
        return HttpResponse.json(
          { orderReturn: { id: 'r1' } },
          { status: 201 },
        );
      }),
    );

    render(
      <ReturnOrderDialog
        open
        orderId="order-1"
        locations={[BIN]}
        canSeeRmas={false}
        onClose={() => undefined}
        onReturned={() => undefined}
      />,
    );

    await user.type(await screen.findByLabelText('Return from lot LATE'), '3');
    await user.type(screen.getByLabelText('Return SCOOP'), '2');

    await user.click(screen.getByLabelText(/Put it in/));
    await user.click(
      await screen.findByRole('option', { name: /Returns \(not available\)/ }),
    );

    await user.click(screen.getByRole('button', { name: 'Receive return' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].lines).toEqual([
      { lineId: 'l-focus', lots: [{ lotId: 'lot-late', quantity: '3' }] },
      { lineId: 'l-scoop', quantity: '2' },
    ]);
  });

  /** What shipped and came back is read, not typed: no padding zeros (#213). */
  it('reads what shipped without padding zeros', async () => {
    server.use(
      http.get('/api/v1/orders/order-1/returns/returnable', () =>
        HttpResponse.json(RETURNABLE),
      ),
    );

    render(
      <ReturnOrderDialog
        open
        orderId="order-1"
        locations={[BIN]}
        canSeeRmas={false}
        onClose={() => undefined}
        onReturned={() => undefined}
      />,
    );

    expect(
      await screen.findByText('— 25 shipped, 0 already back'),
    ).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '10' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '15' })).toBeInTheDocument();
    expect(screen.getAllByRole('cell', { name: '0' })).toHaveLength(2);
  });

  // ADR-094, Q3a: what shipped with no lot before the code's lot tracking
  // started comes back by quantity, into the lot named on its row.
  it('takes back by quantity what shipped before lot tracking, saying which lot it goes into', async () => {
    const user = userEvent.setup();
    const sent: { lines: unknown[] }[] = [];
    const before = (lotCode: string | null): ReturnableLine[] => [
      {
        ...RETURNABLE[0]!,
        fromBefore: {
          shipped: '40.0000',
          returned: '5.0000',
          lotId: lotCode ? 'lot-start' : null,
          lotCode,
        },
      },
    ];
    server.use(
      http.get('/api/v1/orders/order-1/returns/returnable', () =>
        HttpResponse.json(before('L-2026-11-22-1')),
      ),
      http.post('/api/v1/orders/order-1/returns', async ({ request }) => {
        sent.push((await request.json()) as (typeof sent)[number]);
        return HttpResponse.json(
          { orderReturn: { id: 'r1' } },
          { status: 201 },
        );
      }),
    );
    const dialog = (
      <ReturnOrderDialog
        open
        orderId="order-1"
        locations={[BIN]}
        canSeeRmas={false}
        onClose={() => undefined}
        onReturned={() => undefined}
      />
    );
    const { unmount } = render(dialog);

    const row = (
      await screen.findByText('Shipped before lot tracking')
    ).closest('tr')!;
    expect(row).toHaveTextContent(
      'Shipped before lot trackingGoes into lot L-2026-11-22-1—405',
    );
    await user.type(
      screen.getByLabelText('Return FOCUS-60CT shipped before lot tracking'),
      '4',
    );
    await user.type(screen.getByLabelText('Return from lot LATE'), '3');
    await user.click(screen.getByLabelText(/Put it in/));
    await user.click(
      await screen.findByRole('option', { name: /Returns \(not available\)/ }),
    );
    await user.click(screen.getByRole('button', { name: 'Receive return' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].lines).toEqual([
      {
        lineId: 'l-focus',
        lots: [{ lotId: 'lot-late', quantity: '3' }],
        quantity: '4',
      },
    ]);
    unmount();

    // Started with nothing on hand: the lot is made as it comes back.
    server.use(
      http.get('/api/v1/orders/order-1/returns/returnable', () =>
        HttpResponse.json(before(null)),
      ),
    );
    render(dialog);
    expect(
      await screen.findByText('Goes into a lot made for us as it comes back'),
    ).toBeVisible();
  });

  /**
   * #671's 6: its first line says its moment, the goods at the door, as
   * Authorize a return's says the promise before; and #631's line: a lot
   * is a link to its page.
   */
  it('says first that the goods are here, and links each lot to its page', async () => {
    answer([]);
    render(dialogOf());

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getAllByText(/./, { selector: 'p' })[0],
    ).toHaveTextContent(
      'The goods are here. This records them coming back, at the place you put them in.',
    );
    expect(await screen.findByRole('link', { name: 'LATE' })).toHaveAttribute(
      'href',
      '/lots/lot-late',
    );
  });

  /**
   * #671's 1: the one open authorization that expects goods is chosen by
   * itself, said with what it still expects, and sent; one whose customer
   * keeps the goods is never offered.
   */
  it('chooses the one open authorization that expects goods by itself, and sends it', async () => {
    const user = userEvent.setup();
    const sent = answer([
      rma('rma-12', 'RMA-000012'),
      rma('rma-13', 'RMA-000013', { expectsGoods: false, quantities: null }),
    ]);
    render(dialogOf());

    const picker = await screen.findByRole('combobox', {
      name: /Return authorization/,
    });
    expect(picker).toHaveTextContent('RMA-000012 · 3 still expected');
    expect(
      screen.queryByText(/earns no credit until it is linked/),
    ).not.toBeInTheDocument();

    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'Receive return' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].returnAuthorizationId).toBe('rma-12');
  });

  /**
   * #671's 2 and 3: with two open, none is chosen and the save waits for
   * one or No authorization; No authorization names both in one amber
   * line and is saved, never refused.
   */
  it('chooses none among several, holds the save until one is chosen, and saves No authorization after one amber line', async () => {
    const user = userEvent.setup();
    const sent = answer([
      rma('rma-12', 'RMA-000012'),
      rma('rma-14', 'RMA-000014'),
    ]);
    render(dialogOf());

    await fillIn(user);
    expect(
      screen.getByText(
        'Choose an authorization, or No authorization, before saving.',
      ),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Receive return' }),
    ).toBeDisabled();

    await user.click(
      screen.getByRole('combobox', { name: /Return authorization/ }),
    );
    await user.click(
      await screen.findByRole('option', { name: 'No authorization' }),
    );

    expect(
      screen.getByText(
        'RMA-000012 and RMA-000014 are open for this order. A return with no authorization earns no credit until it is linked.',
      ),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Receive return' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].returnAuthorizationId).toBeUndefined();
  });

  /**
   * #671's 3 with one open: changed to none, it says so and still saves.
   */
  it('says one open authorization by its number when No authorization is chosen over it', async () => {
    const user = userEvent.setup();
    answer([rma('rma-12', 'RMA-000012')]);
    render(dialogOf());

    await user.click(
      await screen.findByRole('combobox', { name: /Return authorization/ }),
    );
    await user.click(
      await screen.findByRole('option', { name: 'No authorization' }),
    );

    expect(
      screen.getByText(
        'RMA-000012 is open for this order. A return with no authorization earns no credit until it is linked.',
      ),
    ).toBeVisible();
  });

  /**
   * #671's 5 and 7: opened from an authorization's page, that one is
   * chosen among several; and after the box that brings the last of it
   * back, the message says so and offers the way to it.
   */
  it('lists the authorization’s own lines first when opened from it', async () => {
    answer([rma('rma-14', 'RMA-000014')]);
    server.use(
      http.get('/api/v1/return-authorizations/:id', () =>
        HttpResponse.json({
          returnAuthorization: {
            ...rma('rma-14', 'RMA-000014'),
            allBack: false,
            invoiceId: null,
            invoiceNumber: null,
            sendBackTo: null,
            returnToStore: null,
            note: null,
            closedAt: null,
            cancelledAt: null,
            lines: [
              {
                id: 'ral-1',
                orderLineId: 'l-scoop',
                variantId: 'v-scoop',
                sku: 'SCOOP',
                description: 'Scoop',
                quantity: '2.0000',
                quantityReceived: '0.0000',
                quantityCredited: '0.0000',
                resolution: 'credit',
              },
            ] as ReturnAuthorizationDetail['lines'],
          } satisfies ReturnAuthorizationDetail,
        }),
      ),
    );
    render(dialogOf({ rmaId: 'rma-14' }));

    await screen.findByLabelText('Return SCOOP');
    await waitFor(() =>
      expect(
        screen
          .getAllByText(/^(FOCUS-60CT|SCOOP)$/)
          .map((code) => /^(FOCUS-60CT|SCOOP)/.exec(code.textContent!)![1]),
      ).toEqual(['SCOOP', 'FOCUS-60CT']),
    );
  });

  it('starts on the authorization it was opened from, and after the last box says everything is back, with Open', async () => {
    const user = userEvent.setup();
    const sent = answer(
      [rma('rma-12', 'RMA-000012'), rma('rma-14', 'RMA-000014')],
      true,
    );
    render(dialogOf({ rmaId: 'rma-14' }));

    expect(
      await screen.findByRole('combobox', { name: /Return authorization/ }),
    ).toHaveTextContent('RMA-000014 · 3 still expected');

    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'Receive return' }));

    // The number kept whole, in a span of its own (ReferencesWhole).
    expect(await screen.findByText(/Everything on/)).toHaveTextContent(
      'Return recorded. Everything on RMA-000014 is back.',
    );
    expect(sent[0].returnAuthorizationId).toBe('rma-14');

    // Hidden from the role query while this test's dialog stays open.
    await user.click(
      screen.getByRole('button', { name: 'Open RMA-000014', hidden: true }),
    );
    expect(await screen.findByText('The authorization’s page')).toBeVisible();
  });

  /** On the authorization's own page, the message offers no way to it. */
  it('offers no Open on the authorization’s own page', async () => {
    const user = userEvent.setup();
    answer([rma('rma-12', 'RMA-000012')], true);
    render(dialogOf({ rmaId: 'rma-12', onRmaPage: true }));

    await fillIn(user);
    await user.click(
      await screen.findByRole('button', { name: 'Receive return' }),
    );

    // The number kept whole, in a span of its own (ReferencesWhole).
    expect(await screen.findByText(/Everything on/)).toHaveTextContent(
      'Return recorded. Everything on RMA-000012 is back.',
    );
    expect(
      screen.queryByRole('button', { name: 'Open RMA-000012', hidden: true }),
    ).not.toBeInTheDocument();
  });
});
