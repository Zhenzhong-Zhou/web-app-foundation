import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Location, Partner, StockPile } from '../api/types.gen';
import { partnerRow } from '../test/factories';
import { apiError } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { MoveStockDialog } from './move-stock-dialog';

const ROW: StockPile = {
  id: 'row-1',
  variantId: 'variant-plain',
  sku: 'MAGCAP-120',
  productName: 'Magnesium',
  variantName: null,
  unitOfMeasure: 'each',
  locationId: 'location-a',
  locationName: 'Main Site',
  locationCode: 'MAIN',
  lotId: null,
  lotCode: null,
  lotExpiresAt: null,
  lotExpiry: null,
  lotIsAssigned: null,
  lotSupplierLot: null,
  lotFormerCode: null,
  quantity: '12',
  emptiedOn: null,
  issuedToRun: null,
  lentOn: [],
};

// stock.takeableSkuTakenHeld, as the server words it, with the demo's codes.
const REFUSAL = 'Only 2 MAGCAP-120 can be taken: 10 is held for SO-DEMO-7.';

/**
 * A move's refusal says what every refusal's line says (FormError): its
 * references kept whole (ADR-081).
 */
describe('MoveStockDialog, refused', () => {
  it('keeps the references in the server’s refusal whole', async () => {
    server.use(
      http.post('/api/v1/stock/movements', () => apiError(409, REFUSAL)),
    );
    const user = userEvent.setup();
    renderWithAuth(
      <MoveStockDialog
        mode="ship"
        row={ROW}
        locations={[]}
        tree={[]}
        canSeePartners
        onClose={vi.fn()}
        onMoved={vi.fn()}
      />,
    );

    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '12');
    await user.click(screen.getByRole('button', { name: 'Ship' }));

    expect(
      await screen.findByRole('alert', { name: 'Error' }),
    ).toHaveTextContent(REFUSAL);
    const alert = screen.getByRole('alert', { name: 'Error' });
    for (const code of [/^MAGCAP-120$/, /^SO-DEMO-7/]) {
      expect(getComputedStyle(within(alert).getByText(code)).whiteSpace).toBe(
        'nowrap',
      );
    }
  });
});

/**
 * The pile it moves from, as Move to another lot names it: the place by its
 * path and the quantity as the page writes it, 12 not 12.0000 (#160), and
 * in Chinese joined by a comma, not "——" (#857's 8).
 */
describe('MoveStockDialog, the pile it moves from', () => {
  afterEach(() => localStorage.removeItem('language'));

  const TREE: Location[] = [
    { id: 'main', name: 'Main', parentId: null },
    { id: 'location-a', name: 'Shelf 2', parentId: 'main' },
  ].map((place) => ({
    ...place,
    type: 'bin',
    code: null,
    isAvailable: true,
    isActive: true,
    holder: null,
    address: null,
  }));

  it.each([
    [
      'en',
      { quantity: '1200.0000', lotCode: null },
      'MAGCAP-120 at Main › Shelf 2 — 1,200 each on hand',
    ],
    [
      'en',
      { quantity: '12.5000', lotCode: 'L-7' },
      'MAGCAP-120 · lot L-7 at Main › Shelf 2 — 12.5 each on hand',
    ],
    [
      'zh-Hans',
      { quantity: '24.0000', lotCode: 'L-7' },
      'MAGCAP-120 · 批次 L-7 在 Main › Shelf 2，现有 24 个',
    ],
  ])('in %s, names %o by its path', async (language, pile, words) => {
    localStorage.setItem('language', language);
    renderWithAuth(
      <MoveStockDialog
        mode="transfer"
        row={{ ...ROW, ...pile }}
        locations={TREE}
        tree={TREE}
        canSeePartners
        onClose={vi.fn()}
        onMoved={vi.fn()}
      />,
    );

    await waitFor(() =>
      expect(screen.getByText(/MAGCAP-120/).closest('p')).toHaveTextContent(
        words,
      ),
    );
  });
});

/**
 * Move's To marks a place not available, where goods set apart wait
 * before they go back to their supplier (ADR-098's review 20).
 */
describe('MoveStockDialog, moving', () => {
  it('marks the places not available among those it offers', async () => {
    const place = (
      id: string,
      name: string,
      isAvailable: boolean,
    ): Location => ({
      id,
      type: 'bin',
      name,
      code: null,
      parentId: null,
      isAvailable,
      isActive: true,
      holder: null,
      address: null,
    });
    const places = [
      place('location-a', 'Main Site', true),
      place('shelf', 'Shelf 2', true),
      place('quarantine', 'Quarantine', false),
    ];
    const user = userEvent.setup();
    renderWithAuth(
      <MoveStockDialog
        mode="transfer"
        row={ROW}
        locations={places}
        tree={places}
        canSeePartners
        onClose={vi.fn()}
        onMoved={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: /^To/ }));
    expect(
      await screen.findByRole('option', { name: 'Quarantine (not available)' }),
    ).toBeVisible();
    expect(screen.getByRole('option', { name: 'Shelf 2' })).toBeVisible();
  });
});

/**
 * Correct the count's Why: each detail stands alone in its menu, so it
 * starts with a capital, as the reason does (136a).
 */
describe('MoveStockDialog, correcting the count', () => {
  it('offers each Why with its capital', async () => {
    const user = userEvent.setup();
    renderWithAuth(
      <MoveStockDialog
        mode="adjust"
        row={ROW}
        locations={[]}
        tree={[]}
        canSeePartners
        onClose={vi.fn()}
        onMoved={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: /^Why/ }));
    expect(
      within(screen.getByRole('listbox'))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Miscount', 'Damaged', 'Expired', 'Lost', 'Found']);
  });
});

/**
 * Send a sample's Given to (ADR-026, amended for #818, R7): the customers
 * first, since a sample mostly goes to one; the rest folded, a retired
 * partner never offered.
 */
describe('MoveStockDialog, sending a sample', () => {
  const partner = (
    id: string,
    name: string,
    counts: Partial<Partner> = {},
  ): Partner => partnerRow({ id, name, ...counts });

  it('puts the customers first under Given to, the others folded', async () => {
    server.use(
      http.get('/api/v1/partners', () =>
        HttpResponse.json([
          partner('casc', 'Cascade Botanicals', { countsAsSupplier: true }),
          partner('harbour', 'Harbour Health', {
            isCustomer: true,
            countsAsCustomer: true,
          }),
          partner('lake', 'Lakeshore Packaging', { countsAsSupplier: true }),
          partner('north', 'Northside Pharmacy', { countsAsCustomer: true }),
          partner('mill', 'Old Mill Herbs', {
            countsAsCustomer: true,
            isActive: false,
          }),
          partner('prospect', 'Prospect Health Foods'),
        ]),
      ),
    );
    const user = userEvent.setup();
    renderWithAuth(
      <MoveStockDialog
        mode="sample"
        row={ROW}
        locations={[]}
        tree={[]}
        canSeePartners
        onClose={vi.fn()}
        onMoved={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: 'Given to' }));

    expect(
      await screen.findByRole('group', { name: 'Customers' }),
    ).toBeVisible();
    expect(
      within(screen.getByRole('listbox'))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Harbour Health', 'Northside Pharmacy', 'Other partners (3)']);
  });
});
