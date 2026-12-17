import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type {
  CodeStanding,
  ProductDetail,
  ReorderPointDetail,
} from '../api/types.gen';
import { organizationToday } from '../lib/time-zone';
import { movement } from '../test/factories';
import { HOLDER_PLACES } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { WhereItStands } from './where-it-stands';

const PRODUCT = {
  id: 'product-1',
  displayName: 'Elderberry syrup',
} as ProductDetail;

/** A code of Where it stands, as the server sends it to an Owner. */
const PLACES_HIDDEN =
  'Warehouses, zones and bins are hidden: your role can’t see them. An Owner or Admin can change that.';

function standing(over: Partial<CodeStanding> = {}): CodeStanding {
  return {
    variantId: 'variant-1',
    sku: 'ELDER-250',
    variantName: '250 ml',
    unitOfMeasure: 'each',
    isActive: true,
    onHand: '82.0000',
    usable: '70.0000',
    notUsable: '12.0000',
    expired: '8.0000',
    issued: '0.0000',
    unavailable: '4.0000',
    lent: '0.0000',
    consignment: '0.0000',
    held: '70.0000',
    free: '0.0000',
    stillNeeded: '90.0000',
    short: '20.0000',
    coming: '0.0000',
    comingOn: null,
    position: '-20.0000',
    expiresFirst: null,
    allExpired: false,
    reorderPoint: '96.0000',
    status: 'out',
    source: 'bought',
    suggestion: '30.0000',
    heldOrders: 2,
    holds: [
      {
        orderId: 'order-11',
        number: 'SO-000011',
        partnerName: 'Harbour Health',
        expectedAt: null,
        wanted: '70.0000',
        held: '70.0000',
        short: '0.0000',
      },
      {
        orderId: 'order-17',
        number: 'SO-000017',
        partnerName: 'Lam Herbal',
        expectedAt: null,
        wanted: '20.0000',
        held: '0.0000',
        short: '20.0000',
      },
    ],
    purchases: [],
    runs: [],
    places: [],
    lots: null,
    latestMovements: [],
    ...over,
  };
}

/** Where a link landed, and whether it offered Back. */
function Landed() {
  const { pathname, search, state } = useLocation();
  const back = (state as { offerBack?: boolean } | null)?.offerBack === true;
  return <p>{`${pathname}${search}${back ? ' with Back' : ''}`}</p>;
}

function renderStanding(
  codes: CodeStanding[],
  permissions: string[],
  at = '/items/product-1',
) {
  server.use(
    http.get('/api/v1/products/:id/stock', () => HttpResponse.json({ codes })),
    http.get('/api/v1/account/membership', () =>
      HttpResponse.json({
        roles: [{ name: 'Sales', description: null }],
        holdsEverything: false,
        whomToAsk: [{ id: 'user-1', name: 'Demo Owner' }],
      }),
    ),
  );
  return renderWithAuth(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route
          path="/items/:id"
          element={<WhereItStands product={PRODUCT} />}
        />
        <Route path="/movements" element={<Landed />} />
      </Routes>
    </MemoryRouter>,
    { permissions },
  );
}

describe('Where it stands (ADR-093, R8)', () => {
  // Stock's "20 short" opens the item's page at Held, focus on it, its
  // orders oldest first, the last the one short (16a).
  it('draws each figure with what is behind it, and opens at Held with focus on it', async () => {
    renderStanding(
      [standing()],
      ['stock.view', 'orders.view', 'orders.create', 'stock.reorder'],
      '/items/product-1#held',
    );

    expect(
      await screen.findByRole('heading', { name: 'Where it stands' }),
    ).toBeVisible();
    await waitFor(() =>
      expect(document.activeElement).toHaveAttribute('id', 'held'),
    );
    const held = document.getElementById('held')!;
    expect(held).toHaveTextContent('for 2 confirmed orders');
    expect(
      within(held).getByRole('link', { name: 'SO-000017' }),
    ).toHaveAttribute('href', '/orders/order-17');
    expect(held).toHaveTextContent(
      'SO-000017 · Lam Herbal · 0 of 20 held · 20 short',
    );

    expect(
      screen.getByText(
        '12 not usable: 8 expired and 4 at a place not available',
      ),
    ).toBeVisible();
    expect(screen.getByText('20 short: orders want 90')).toBeVisible();
    expect(
      screen.getByText('70 usable + 0 coming − 90 for orders'),
    ).toBeVisible();
    expect(screen.getByText('-20 left · reorder at 96')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Buy 30 each' })).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Change reorder point' }),
    ).toBeVisible();
  });

  // Expired stock's two ways out, said under On hand (ADR-098, R9); none
  // where nothing not usable has expired.
  it('says how expired stock leaves, and nothing of it where none has expired', async () => {
    const WAY_OUT =
      'Send expired stock back to its supplier with Return to supplier… on its lot’s page, or write it off on Inventory with Correct the count.';
    const { unmount } = renderStanding(
      [standing()],
      ['stock.view', 'orders.update'],
    );
    expect(await screen.findByText(WAY_OUT)).toBeVisible();
    unmount();

    // Return to supplier… is orders.update's: a role without it is told
    // whom it is for.
    const view = renderStanding([standing()], ['stock.view']);
    expect(
      await screen.findByText(
        'Write expired stock off on Inventory with Correct the count, or ask whoever may change orders to send it back to its supplier.',
      ),
    ).toBeVisible();
    expect(screen.queryByText(WAY_OUT)).not.toBeInTheDocument();
    view.unmount();

    renderStanding(
      [standing({ notUsable: '4.0000', expired: '0.0000' })],
      ['stock.view'],
    );
    expect(
      await screen.findByText('4 not usable: 4 at a place not available'),
    ).toBeVisible();
    expect(screen.queryByText(WAY_OUT)).not.toBeInTheDocument();
  });

  // What a reader may not see the server leaves out; the screen draws
  // what came, and a main action the role cannot use names whom to ask.
  it('names whom to ask for Buy, and lists the usable lots without places', async () => {
    renderStanding(
      [
        standing({
          holds: null,
          purchases: null,
          runs: null,
          places: null,
          lots: [
            {
              lotId: 'lot-1',
              lotCode: 'ELD-25A',
              expiresAt: null,
              expiry: 'none',
              isAssigned: false,
              supplierLot: null,
              quantity: '70.0000',
              places: 2,
            },
          ],
        }),
      ],
      ['stock.view'],
    );

    expect(
      await screen.findByText(
        'Your role does not include buying. To do more, ask Demo Owner.',
      ),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Buy/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /reorder point/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /^SO-/ })).toBeNull();
    expect(screen.getByText('for 2 confirmed orders')).toBeVisible();
    expect(screen.getByRole('link', { name: 'ELD-25A' })).toHaveAttribute(
      'href',
      '/lots/lot-1',
    );
    expect(screen.getByText('in 2 places')).toBeVisible();
    expect(screen.getByText('12 not usable')).toBeVisible();
  });

  // ADR-094, R5 and R9: a lot not yet finished is marked here as on Stock.
  it('marks a lot whose expiry or supplier’s lot is still to add, by place and in the usable lots', async () => {
    const pile = {
      id: 'pile-1',
      variantId: 'variant-1',
      sku: 'ELDER-250',
      productName: 'Elderberry syrup',
      variantName: '250 ml',
      unitOfMeasure: 'each',
      locationId: 'loc-1',
      locationName: 'Shelf A',
      locationCode: null,
      lotId: 'lot-1',
      lotCode: 'L-2026-11-20-1',
      lotExpiresAt: null,
      lotExpiry: 'unknown' as const,
      lotIsAssigned: true,
      lotSupplierLot: null,
      lotFormerCode: null,
      quantity: '70.0000',
      emptiedOn: null,
      issuedToRun: null,
      lentOn: [],
    };
    renderStanding(
      [
        standing({
          places: [
            {
              locationId: 'loc-1',
              locationName: 'Shelf A',
              locationCode: null,
              locationPath: [],
              isAvailable: true,
              onHand: '70.0000',
              lots: [pile],
            },
          ],
        }),
        standing({
          variantId: 'variant-2',
          sku: 'ELDER-500',
          places: null,
          lots: [
            {
              lotId: 'lot-2',
              lotCode: 'L-2026-11-20-2',
              expiresAt: null,
              expiry: 'unknown',
              isAssigned: true,
              supplierLot: 'SUP-88',
              quantity: '10.0000',
              places: 1,
            },
          ],
        }),
      ],
      ['stock.view', 'locations.view'],
    );

    expect(
      await screen.findByRole('link', { name: 'L-2026-11-20-1' }),
    ).toBeVisible();
    expect(screen.getAllByText('Expiry to add')).toHaveLength(2);
    expect(screen.getByText('Supplier’s lot to add')).toBeVisible();
    expect(screen.getByText('Supplier’s lot SUP-88')).toBeVisible();
  });

  // What moved on a lot's shelf, in one tap from By place and lot (#853):
  // the place's name a link to Movements at it, every item's, with Back.
  it('makes each place under By place and lot a link to Movements at that place (#853)', async () => {
    const user = userEvent.setup();
    renderStanding(
      [
        standing({
          places: [
            {
              locationId: 'loc-1',
              locationName: 'Shelf 1-A',
              locationCode: '1A',
              locationPath: ['Richmond', 'Ambient', 'Aisle 1'],
              isAvailable: true,
              onHand: '70.0000',
              lots: [
                {
                  id: 'pile-1',
                  variantId: 'variant-1',
                  sku: 'ELDER-250',
                  productName: 'Elderberry syrup',
                  variantName: '250 ml',
                  unitOfMeasure: 'each',
                  locationId: 'loc-1',
                  locationName: 'Shelf 1-A',
                  locationCode: '1A',
                  lotId: 'lot-1',
                  lotCode: 'L-1',
                  lotExpiresAt: null,
                  lotExpiry: 'none',
                  lotIsAssigned: false,
                  lotSupplierLot: null,
                  lotFormerCode: null,
                  quantity: '70.0000',
                  emptiedOn: null,
                  issuedToRun: null,
                  lentOn: [],
                },
              ],
            },
          ],
        }),
      ],
      ['stock.view', 'locations.view'],
    );

    const shelf = await screen.findByRole('link', {
      name: 'Richmond › Ambient › Aisle 1 › Shelf 1-A (1A)',
    });
    // Named by what it shows, described by where it leads (K28).
    expect(shelf).toHaveAccessibleDescription(
      'Movements at Richmond › Ambient › Aisle 1 › Shelf 1-A (1A)',
    );
    await user.click(shelf);
    expect(
      await screen.findByText('/movements?locationId=loc-1 with Back'),
    ).toBeVisible();
  });

  // Review 3, 115: why no place is named, once a page, in the first card
  // with stock, never for a reader who may see places.
  // ADR-099, D3a, R10, S5a; #646: lent a part of its own with each part's
  // quantity, on consignment another (amended, CS6a), and a pile with a
  // holder read as theirs, with no actions.
  it('says each part of not usable with its quantity, lent its own, and reads a pile with a holder as with them on its record, with no actions but Take it back first', async () => {
    renderStanding(
      [
        standing({
          onHand: '98.0000',
          notUsable: '28.0000',
          expired: '8.0000',
          unavailable: '4.0000',
          lent: '6.0000',
          consignment: '10.0000',
          places: [
            {
              locationId: 'held-acme',
              locationName: 'Acme Retail',
              locationCode: null,
              locationPath: [],
              isAvailable: false,
              onHand: '16.0000',
              lots: [
                {
                  id: 'pile-9',
                  variantId: 'variant-1',
                  sku: 'ELDER-250',
                  productName: 'Elderberry syrup',
                  variantName: '250 ml',
                  unitOfMeasure: 'each',
                  locationId: 'held-acme',
                  locationName: 'Acme Retail',
                  locationCode: null,
                  lotId: 'lot-9',
                  lotCode: 'EB-2409',
                  lotExpiresAt: '2026-11-01',
                  lotExpiry: 'date',
                  lotIsAssigned: false,
                  lotSupplierLot: null,
                  lotFormerCode: null,
                  quantity: '16.0000',
                  emptiedOn: null,
                  issuedToRun: null,
                  lentOn: [
                    {
                      lentRecordId: 'record-12',
                      number: 'LN-000012',
                      kind: 'loan',
                      partnerId: 'partner-acme',
                      holderName: 'Acme Retail',
                      expectedBack: '2026-12-14',
                      quantity: '16.0000',
                    },
                  ],
                },
              ],
            },
          ],
        }),
      ],
      ['stock.view', 'stock.move', 'locations.view'],
    );

    expect(
      await screen.findByText(
        '28 not usable: 8 expired, 4 at a place not available, 6 lent and 10 on consignment',
      ),
    ).toBeVisible();
    const row = screen
      .getByRole('link', { name: 'EB-2409' })
      .closest('tr') as HTMLElement;
    expect(within(row).getByText('With Acme Retail')).toBeVisible();
    // On the Lent on line alone: Take it back on … first names it
    // beside it, never a second link to it (2nd 22).
    expect(
      within(row).getByRole('link', { name: 'LN-000012' }),
    ).toHaveAttribute('href', '/lent-records/record-12');
    expect(within(row).getByText(/^Take it back on/)).toHaveTextContent(
      'Take it back on LN-000012 first',
    );
    expect(
      within(row).queryByRole('button', { name: /^Actions/ }),
    ).not.toBeInTheDocument();
  });

  it('says once why places are hidden, for a reader without locations.view', async () => {
    const lots = [
      {
        lotId: 'lot-1',
        lotCode: 'ELD-25A',
        expiresAt: null,
        expiry: 'none' as const,
        isAssigned: false,
        supplierLot: null,
        quantity: '70.0000',
        places: 2,
      },
    ];
    const { unmount } = renderStanding(
      [
        standing({ places: null, lots }),
        standing({
          variantId: 'variant-2',
          sku: 'ELDER-500',
          places: null,
          lots,
        }),
      ],
      ['stock.view'],
    );

    expect(await screen.findAllByText(PLACES_HIDDEN)).toHaveLength(1);
    unmount();

    renderStanding([standing()], ['stock.view', 'locations.view']);
    expect(
      await screen.findByRole('heading', { name: 'Where it stands' }),
    ).toBeVisible();
    expect(screen.queryByText(PLACES_HIDDEN)).not.toBeInTheDocument();
  });

  // None on hand and no point: the next step by role (ADR-093's states).
  it('says what to do first for a code with nothing, by role', async () => {
    renderStanding(
      [
        standing({
          onHand: '0.0000',
          usable: '0.0000',
          notUsable: '0.0000',
          expired: '0.0000',
          unavailable: '0.0000',
          held: '0.0000',
          stillNeeded: '0.0000',
          short: '0.0000',
          position: '0.0000',
          reorderPoint: null,
          status: null,
          source: null,
          suggestion: null,
          heldOrders: 0,
          holds: [],
        }),
      ],
      ['stock.view', 'stock.reorder'],
    );

    expect(
      await screen.findByText(
        'None on hand, nothing coming. Set a reorder point to be told when it runs low.',
      ),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Set a reorder point' }),
    ).toBeVisible();
    expect(
      await screen.findByText(
        'Your role does not include receiving stock. To do more, ask Demo Owner.',
      ),
    ).toBeVisible();
  });

  // The dialog closes once its point is saved, and the section reads
  // again, so the status and its line show the point just set (#50 of
  // the review).
  it('closes the reorder point dialog after Save, and reads again', async () => {
    const point: ReorderPointDetail = {
      point: {
        source: 'bought',
        reorderPoint: '96.0000',
        rule: 'fixed',
        fixedQuantity: '30.0000',
        maximumQuantity: null,
      },
      usable: [],
      expired: '0.0000',
      issued: '0.0000',
      lent: '0.0000',
      consignment: '0.0000',
      lentFirstDueBack: null,
      lentLate: false,
      coming: [],
      stillNeeded: [],
    };
    let reads = 0;
    let saved = false;
    server.use(
      http.get('/api/v1/products/:id/stock', () => {
        reads += 1;
        return HttpResponse.json({ codes: [standing()] });
      }),
      http.get('/api/v1/stock/reorder-points/:variantId/preview', () =>
        HttpResponse.json({
          position: '-20.0000',
          status: 'out',
          suggestion: '30.0000',
          suggestedMultiples: '1',
          drafted: false,
          inDraft: '0.0000',
          after: '10.0000',
          afterStatus: 'low',
        }),
      ),
      http.get('/api/v1/stock/reorder-points/:variantId', () =>
        HttpResponse.json(point),
      ),
      http.put('/api/v1/stock/reorder-points/:variantId', () => {
        saved = true;
        return HttpResponse.json(point.point);
      }),
    );
    renderWithAuth(
      <MemoryRouter initialEntries={['/items/product-1']}>
        <Routes>
          <Route
            path="/items/:id"
            element={<WhereItStands product={PRODUCT} />}
          />
        </Routes>
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.reorder'] },
    );

    await userEvent.click(
      await screen.findByRole('button', { name: 'Change reorder point' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edit reorder point',
    });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(saved).toBe(true);
    await waitFor(() => expect(reads).toBe(2));
  });

  // Review 47: the places are Move's alone, read once it opens, not on
  // every visit. Each lot's actions are its Actions menu, as on Stock
  // (Bob's fourth message).
  it('gives each lot its Actions menu, and reads the places only when Move first opens', async () => {
    let placesRead = 0;
    const leaf = (id: string, name: string) => ({
      id,
      type: 'shelf',
      name,
      code: null,
      parentId: null,
      isAvailable: true,
      isActive: true,
      holder: null,
      address: null,
    });
    server.use(
      http.get('/api/v1/locations', () => {
        placesRead += 1;
        return HttpResponse.json([
          leaf('loc-1', 'Shelf A'),
          leaf('loc-2', 'Shelf B'),
          ...HOLDER_PLACES,
        ]);
      }),
    );
    renderStanding(
      [
        standing({
          places: [
            {
              locationId: 'loc-1',
              locationName: 'Shelf A',
              locationCode: null,
              locationPath: ['Main warehouse', 'Zone A'],
              isAvailable: true,
              onHand: '70.0000',
              lots: [
                {
                  id: 'pile-1',
                  variantId: 'variant-1',
                  sku: 'ELDER-250',
                  productName: 'Elderberry syrup',
                  variantName: '250 ml',
                  unitOfMeasure: 'each',
                  locationId: 'loc-1',
                  locationName: 'Shelf A',
                  locationCode: null,
                  lotId: 'lot-1',
                  lotCode: 'EB-01',
                  lotExpiresAt: null,
                  lotExpiry: 'none',
                  lotIsAssigned: true,
                  lotSupplierLot: null,
                  lotFormerCode: null,
                  quantity: '70.0000',
                  emptiedOn: null,
                  issuedToRun: null,
                  lentOn: [],
                },
              ],
            },
          ],
        }),
      ],
      [
        'products.view',
        'stock.view',
        'stock.move',
        'stock.adjust',
        'locations.view',
      ],
    );

    const actions = await screen.findByRole('button', {
      name: 'Actions for lot EB-01 at Shelf A',
    });
    expect(screen.queryByRole('button', { name: /^Move/ })).toBeNull();
    expect(placesRead).toBe(0);
    // The place as Stock writes it, its warehouse path first (57a).
    expect(
      screen.getAllByText('Main warehouse › Zone A › Shelf A')[0],
    ).toBeInTheDocument();

    await userEvent.click(actions);
    const menu = await screen.findByRole('menu');
    for (const name of [
      'Move…',
      'Ship out…',
      'Send sample…',
      'Correct the count…',
      'Edit lot details…',
      'Trace lot',
      'Movements',
    ]) {
      expect(within(menu).getByRole('menuitem', { name })).toBeVisible();
    }
    await userEvent.click(
      within(menu).getByRole('menuitem', { name: 'Move…' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(placesRead).toBe(1);
    await userEvent.click(within(dialog).getByRole('combobox', { name: /To/ }));
    expect(
      await screen.findByRole('option', { name: 'Shelf B' }),
    ).toBeInTheDocument();
    // Never a place that stands for whoever holds goods lent (ADR-099, R1).
    expect(
      screen.queryByRole('option', { name: /Acme Retail|Our own people/ }),
    ).toBeNull();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Cancel',
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Movements, the lot's, in place of the history dialog (R11).
    await userEvent.click(actions);
    await userEvent.click(
      within(await screen.findByRole('menu')).getByRole('menuitem', {
        name: 'Movements',
      }),
    );
    expect(
      await screen.findByText(
        '/movements?variantId=variant-1&lotId=lot-1 with Back',
      ),
    ).toBeInTheDocument();
  });

  // v2's board: the code's five newest as a stock card, In, Out and
  // Balance, each lot with its expiry, and All movements of the code
  // (R12).
  it('lists the code’s latest movements as a stock card, with All movements of the code', async () => {
    renderStanding(
      [
        standing({
          latestMovements: [
            movement({
              id: 'movement-2',
              variantId: 'variant-1',
              sku: 'ELDER-250',
              currentSku: 'ELDER-250',
              quantity: '4.0000',
              quantityIn: null,
              quantityOut: '4.0000',
              change: '-4.0000',
              balance: '82.0000',
            }),
            movement({
              id: 'movement-1',
              variantId: 'variant-1',
              sku: 'ELDER-250',
              currentSku: 'ELDER-250',
              reason: 'receipt',
              quantity: '86.0000',
              fromLocationId: null,
              fromLocationName: null,
              fromLocationCode: null,
              fromLocationPath: [],
              toLocationId: 'location-shelf-a',
              toLocationName: 'Shelf A',
              toLocationCode: 'A',
              toLocationPath: ['Main warehouse'],
              quantityIn: '86.0000',
              quantityOut: null,
              change: '86.0000',
              balance: '86.0000',
            }),
          ],
        }),
      ],
      ['stock.view', 'locations.view'],
    );

    const heading = await screen.findByRole('heading', {
      name: 'Latest movements',
    });
    const table = heading.parentElement!.querySelector('table')!;
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual([
      'When',
      'In',
      'Out',
      'Balance',
      'Reason',
      'From → to',
      'Lot',
      'For',
      'By',
    ]);
    const [, newest, oldest] = within(table).getAllByRole('row');
    expect(within(newest).getAllByRole('cell')[3]).toHaveTextContent('82 each');
    expect(within(oldest).getAllByRole('cell')[1]).toHaveTextContent('86 each');
    // Each reason with its capital, as Movements says it (136a).
    expect(within(newest).getAllByRole('cell')[4]).toHaveTextContent(
      /^Shipped/,
    );
    expect(within(oldest).getAllByRole('cell')[4]).toHaveTextContent(
      /^Received/,
    );

    // On this month, to today, so its stock card shows at once (review 1).
    const today = organizationToday();
    await userEvent.click(
      screen.getByRole('link', { name: 'All movements of ELDER-250' }),
    );
    expect(
      await screen.findByText(
        `/movements?variantId=variant-1&from=${today.slice(0, 8)}01&until=${today} with Back`,
      ),
    ).toBeInTheDocument();
  });

  it('lists no latest movements before anything has moved', async () => {
    renderStanding([standing()], ['stock.view']);

    await screen.findByRole('heading', { name: 'Where it stands' });
    expect(
      screen.queryByRole('heading', { name: 'Latest movements' }),
    ).toBeNull();
    expect(screen.queryByRole('link', { name: /^All movements/ })).toBeNull();
  });

  // v2's board (Bob's fourth message): one code, the title inside its
  // card with its actions on the same line, the status under them; Left
  // below zero in the short colour.
  it('puts the title in its card beside its actions, the status under them, Left below zero in red', async () => {
    renderStanding(
      [standing()],
      ['stock.view', 'orders.view', 'orders.create', 'stock.reorder'],
    );

    const title = await screen.findByRole('heading', {
      name: 'Where it stands',
    });
    const card = title.closest<HTMLElement>('.MuiPaper-root')!;
    expect(card).not.toBeNull();
    expect(
      within(card).getByRole('button', { name: 'Buy 30 each' }),
    ).toBeVisible();
    expect(
      within(card).getByRole('button', { name: 'Change reorder point' }),
    ).toBeVisible();
    const status = within(card).getByText('-20 left · reorder at 96');
    // The status under the title's line, not on it.
    expect(
      title.compareDocumentPosition(status) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(title.parentElement!.contains(status)).toBe(false);

    const valueOf = (label: string) =>
      screen.getByText(label, { selector: 'dt' }).nextElementSibling!;
    const red = getComputedStyle(
      screen.getByText('20 short: orders want 90'),
    ).color;
    expect(getComputedStyle(valueOf('Left')).color).toBe(red);
    expect(getComputedStyle(valueOf('On hand')).color).not.toBe(red);
  });

  // Several codes: the section's title above them, each card titled by
  // its code; a code without a point has no status line.
  it('titles each card by its code when there are several, the status only with a point', async () => {
    renderStanding(
      [
        standing(),
        standing({
          variantId: 'variant-2',
          sku: 'ELDER-500',
          variantName: '500 ml',
          position: '30.0000',
          reorderPoint: null,
          status: null,
          source: null,
          suggestion: null,
        }),
      ],
      ['stock.view', 'stock.reorder'],
    );

    const title = await screen.findByRole('heading', {
      name: 'Where it stands',
    });
    expect(title.closest('.MuiPaper-root')).toBeNull();
    const second = screen
      .getByRole('heading', { name: '500 ml · ELDER-500' })
      .closest<HTMLElement>('.MuiPaper-root')!;
    expect(within(second).queryByText(/reorder at/)).toBeNull();
    expect(
      within(second).getByRole('button', { name: 'Set a reorder point' }),
    ).toBeVisible();
  });

  it('is not drawn, nor read, without stock.view', () => {
    let read = false;
    server.use(
      http.get('/api/v1/products/:id/stock', () => {
        read = true;
        return HttpResponse.json({ codes: [] });
      }),
    );
    renderWithAuth(
      <MemoryRouter>
        <WhereItStands product={PRODUCT} />
      </MemoryRouter>,
      { permissions: ['products.view'] },
    );

    expect(screen.queryByRole('heading')).toBeNull();
    expect(read).toBe(false);
  });
});
