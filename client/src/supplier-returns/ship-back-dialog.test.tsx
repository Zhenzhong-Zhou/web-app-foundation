import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type {
  SupplierReturnDetail,
  SupplierReturnShipBackNeed,
  SupplierReturnShipBackPlace,
} from '../api/types.gen';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { ShipBackDialog } from './ship-back-dialog';

const RETURN: SupplierReturnDetail = {
  id: 'sr-7',
  number: 'SR-000007',
  status: 'open',
  partnerId: 'pacific',
  partnerName: 'Pacific Extracts',
  orderId: 'po-31',
  orderNumber: 'PO-000031',
  supplierReturnNumber: null,
  note: null,
  raisedByName: 'Demo Owner',
  createdAt: '2026-12-04T18:00:00.000Z',
  closedAt: null,
  cancelledAt: null,
  carrier: null,
  trackingNumber: null,
  collectedBy: null,
  shippedAt: null,
  shippedByName: null,
  undoneAt: null,
  undoneByName: null,
  undoReason: null,
  daysWaiting: null,
  lines: [
    {
      id: 'srl-1',
      orderLineId: 'line-vitc',
      variantId: 'v-vitc',
      productId: 'p-vitc',
      sku: 'VITC-100',
      description: 'Vitamin C 500 mg, 100 tablets',
      quantity: '12.0000',
      reason: 'damaged',
      answerWanted: 'credit',
      answer: null,
      replacementToCome: null,
      replacement: null,
      lots: [
        {
          lotId: 'lot-0402',
          code: 'VC-0402',
          supplierLot: null,
          expiresAt: '2027-06-30',
          quantity: '12.0000',
        },
      ],
      pickableAt: [],
    },
    {
      id: 'srl-2',
      orderLineId: 'line-eld',
      variantId: 'v-eld',
      productId: 'p-eld',
      sku: 'ELD-250',
      description: 'Elderberry syrup 250 ml',
      quantity: '4.0000',
      reason: 'expired_or_quality',
      answerWanted: 'replace',
      answer: null,
      replacementToCome: null,
      replacement: null,
      lots: [
        {
          lotId: 'lot-24a',
          code: 'ELD-24A',
          supplierLot: null,
          expiresAt: '2026-12-01',
          quantity: '4.0000',
        },
      ],
      pickableAt: [],
    },
  ],
  credits: [],
};

const place = (
  fields: Partial<SupplierReturnShipBackPlace>,
): SupplierReturnShipBackPlace => ({
  lineId: 'srl-1',
  variantId: 'v-vitc',
  sku: 'VITC-100',
  lotId: 'lot-0402',
  lotCode: 'VC-0402',
  expiresAt: '2027-06-30',
  expired: false,
  locationId: 'quarantine',
  locationName: 'Quarantine',
  locationCode: null,
  locationPath: ['Main'],
  isAvailable: false,
  onHand: '8.0000',
  quantity: '8.0000',
  ...fields,
});

/** As the third board draws it: the quarantine first, then the aisle. */
const PLACES = [
  place({}),
  place({
    locationId: 'aisle-1a',
    locationName: '1-A',
    locationPath: ['Main', 'Aisle 1'],
    isAvailable: true,
    onHand: '40.0000',
    quantity: '4.0000',
  }),
  place({
    lineId: 'srl-2',
    variantId: 'v-eld',
    sku: 'ELD-250',
    lotId: 'lot-24a',
    lotCode: 'ELD-24A',
    expiresAt: '2026-12-01',
    expired: true,
    onHand: '4.0000',
    quantity: '4.0000',
  }),
];

/** Each need of RETURN, as the server compares it: none short. */
const NEEDS: SupplierReturnShipBackNeed[] = [
  {
    lineId: 'srl-1',
    lotId: 'lot-0402',
    quantity: '12.0000',
    onHand: '48.0000',
    short: false,
  },
  {
    lineId: 'srl-2',
    lotId: 'lot-24a',
    quantity: '4.0000',
    onHand: '4.0000',
    short: false,
  },
];

function shelves(
  places: SupplierReturnShipBackPlace[] = PLACES,
  needs: SupplierReturnShipBackNeed[] = NEEDS,
) {
  return http.get('/api/v1/supplier-returns/sr-7/ship-back', () =>
    HttpResponse.json({ shipBack: { places, needs } }),
  );
}

function renderDialog({
  supplierReturn = RETURN,
  canUpdate = true,
  onEdit = vi.fn(),
  onShipped = vi.fn(() => Promise.resolve()),
}: {
  supplierReturn?: SupplierReturnDetail;
  canUpdate?: boolean;
  onEdit?: (focusOn: 'quantity' | 'supplierNumber', edited: () => void) => void;
  onShipped?: () => Promise<void>;
} = {}) {
  renderWithAuth(
    <MemoryRouter>
      <ShipBackDialog
        open
        supplierReturn={supplierReturn}
        canUpdate={canUpdate}
        onClose={() => undefined}
        onEdit={onEdit}
        onShipped={onShipped}
      />
    </MemoryRouter>,
  );
  return { onEdit, onShipped };
}

describe('ShipBackDialog', () => {
  it('proposes each lot’s shelves, an expired lot and a place not available marked, focus on Carrier', async () => {
    server.use(shelves());
    renderDialog();

    const dialog = await screen.findByRole('dialog', {
      name: 'Ship back · SR-000007',
    });
    await waitFor(() => expect(screen.getByLabelText('Carrier')).toHaveFocus());
    expect(
      await within(dialog).findAllByText('Main › Quarantine'),
    ).toHaveLength(2);
    expect(within(dialog).getByText('Main › Aisle 1 › 1-A')).toBeVisible();
    expect(within(dialog).getAllByText('Not available')).toHaveLength(2);
    expect(within(dialog).getByText(/^Expired/)).toBeVisible();
    expect(within(dialog).getByRole('link', { name: 'ELD-24A' })).toBeVisible();
    // The paper prints what is saved: the page's Print, never the dialog's.
    expect(within(dialog).queryByRole('link', { name: /Print/ })).toBeNull();
    expect(
      within(dialog).getByRole('button', { name: 'Ship back' }),
    ).toBeEnabled();
  });

  it('starts from the undone ship back’s details when shipped again after an undo', async () => {
    server.use(shelves());
    renderDialog({
      supplierReturn: {
        ...RETURN,
        carrier: 'Purolator',
        trackingNumber: 'PUR-7301-2288',
        collectedBy: 'Marcus Webb',
        shippedAt: '2026-12-05T18:00:00.000Z',
        undoneAt: '2026-12-06T18:00:00.000Z',
        undoReason: 'Recorded a day early',
      },
    });

    expect(await screen.findByLabelText('Carrier')).toHaveValue('Purolator');
    expect(screen.getByLabelText('Tracking number')).toHaveValue(
      'PUR-7301-2288',
    );
    expect(screen.getByLabelText('Collected by')).toHaveValue('Marcus Webb');
  });

  it('sends the shelves shown and the details typed, an empty one clearing', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      shelves(),
      http.post(
        '/api/v1/supplier-returns/sr-7/ship-back',
        async ({ request }) => {
          sent.push(await request.json());
          return HttpResponse.json({
            supplierReturn: { ...RETURN, status: 'sent' },
          });
        },
      ),
    );
    const { onShipped } = renderDialog();

    await screen.findByText('Main › Aisle 1 › 1-A');
    await user.type(screen.getByLabelText('Carrier'), 'Purolator');
    await user.type(screen.getByLabelText('Collected by'), ' Sam Lee ');
    await user.click(screen.getByRole('button', { name: 'Ship back' }));

    await waitFor(() => expect(onShipped).toHaveBeenCalled());
    expect(sent).toEqual([
      {
        places: [
          {
            lineId: 'srl-1',
            lotId: 'lot-0402',
            locationId: 'quarantine',
            quantity: '8.0000',
          },
          {
            lineId: 'srl-1',
            lotId: 'lot-0402',
            locationId: 'aisle-1a',
            quantity: '4.0000',
          },
          {
            lineId: 'srl-2',
            lotId: 'lot-24a',
            locationId: 'quarantine',
            quantity: '4.0000',
          },
        ],
        carrier: 'Purolator',
        trackingNumber: '',
        collectedBy: 'Sam Lee',
      },
    ]);
  });

  it('refuses a typed quantity that is not one at its own field, focus on it, and sends nothing', async () => {
    const user = userEvent.setup();
    let sent = 0;
    server.use(
      shelves(),
      http.post('/api/v1/supplier-returns/sr-7/ship-back', () => {
        sent += 1;
        return HttpResponse.json({ supplierReturn: RETURN });
      }),
    );
    renderDialog();

    await user.click(
      await screen.findByRole('button', { name: 'Choose shelves' }),
    );
    const aisle = screen.getByLabelText(
      'Ship back lot VC-0402 from Main › Aisle 1 › 1-A',
    );
    await user.clear(aisle);
    await user.type(aisle, '1,000.5');
    await user.click(screen.getByRole('button', { name: 'Ship back' }));

    await waitFor(() => expect(aisle).toHaveFocus());
    expect(aisle).toBeInvalid();
    // Said at the field it names, once.
    expect(
      within(aisle.closest('td')!).getByText(
        'Type the number without separators between thousands, as in 1234.5.',
      ),
    ).toBeVisible();
    expect(sent).toBe(0);
  });

  it('chooses shelves through Ship’s lot table, an expired lot taking a quantity, and sends what is typed', async () => {
    const user = userEvent.setup();
    const sent: { places: unknown[] }[] = [];
    server.use(
      shelves(),
      http.post(
        '/api/v1/supplier-returns/sr-7/ship-back',
        async ({ request }) => {
          sent.push((await request.json()) as { places: unknown[] });
          return HttpResponse.json({
            supplierReturn: { ...RETURN, status: 'sent' },
          });
        },
      ),
    );
    renderDialog();

    await user.click(
      await screen.findByRole('button', { name: 'Choose shelves' }),
    );
    const quarantine = screen.getByLabelText(
      'Ship back lot VC-0402 from Main › Quarantine',
    );
    await waitFor(() => expect(quarantine).toHaveFocus());
    expect(quarantine).toHaveValue('8.0000');
    expect(
      screen.getByLabelText('Ship back lot ELD-24A from Main › Quarantine'),
    ).toHaveValue('4.0000');
    expect(screen.getByText('Lot VC-0402 must add up to 12.')).toBeVisible();
    // Taken, its way out: no line says it cannot go.
    expect(screen.queryByText(/has expired, so it cannot ship/)).toBeNull();

    await user.clear(quarantine);
    await user.type(quarantine, '2');
    const aisle = screen.getByLabelText(
      'Ship back lot VC-0402 from Main › Aisle 1 › 1-A',
    );
    await user.clear(aisle);
    await user.type(aisle, '10');
    await user.click(screen.getByRole('button', { name: 'Ship back' }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]!.places).toEqual([
      {
        lineId: 'srl-1',
        lotId: 'lot-0402',
        locationId: 'quarantine',
        quantity: '2',
      },
      {
        lineId: 'srl-1',
        lotId: 'lot-0402',
        locationId: 'aisle-1a',
        quantity: '10',
      },
      {
        lineId: 'srl-2',
        lotId: 'lot-24a',
        locationId: 'quarantine',
        quantity: '4.0000',
      },
    ]);
  });

  it('says a refusal, nothing closed, reads the shelves again and puts focus on Choose shelves', async () => {
    const user = userEvent.setup();
    let reads = 0;
    server.use(
      http.get('/api/v1/supplier-returns/sr-7/ship-back', () => {
        reads += 1;
        return HttpResponse.json({ shipBack: { places: PLACES } });
      }),
      http.post('/api/v1/supplier-returns/sr-7/ship-back', () =>
        HttpResponse.json(
          {
            message:
              'Main › Quarantine holds 6 of lot VC-0402, not 8. Choose shelves again; nothing moved.',
          },
          { status: 409 },
        ),
      ),
    );
    const { onShipped } = renderDialog();

    await screen.findByText('Main › Aisle 1 › 1-A');
    await user.click(screen.getByRole('button', { name: 'Ship back' }));

    // Its references kept whole, as every refusal's line has them.
    await waitFor(() =>
      expect(screen.getByRole('dialog')).toHaveTextContent(
        'Main › Quarantine holds 6 of lot VC-0402, not 8. Choose shelves again; nothing moved.',
      ),
    );
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Choose shelves' }),
      ).toHaveFocus(),
    );
    await waitFor(() => expect(reads).toBe(2));
    expect(onShipped).not.toHaveBeenCalled();
  });

  it('says where less is on hand than it sends, by the server’s figures, links to Edit or the lot, and keeps Ship back off', async () => {
    const user = userEvent.setup();
    // 6 of the 12 VC-0402 at one shelf, none of ELD-24A anywhere: the
    // server's on hand and its comparison, the shelves never added up.
    server.use(
      shelves(
        [place({ onHand: '6.0000', quantity: '6.0000' })],
        [
          { ...NEEDS[0]!, onHand: '6.0000', short: true },
          { ...NEEDS[1]!, onHand: '0.0000', short: true },
        ],
      ),
    );
    const { onEdit } = renderDialog();

    expect(
      await screen.findByText(
        /^Only 6 of the 12 of lot VC-0402 are on hand\. A return goes back whole: edit it to 6 first, then ship it back\./,
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        /^None of lot ELD-24A is on hand\. It may have been shipped or written off since this return was raised\./,
      ),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: 'See the lot' })).toHaveAttribute(
      'href',
      '/lots/lot-24a',
    );
    expect(screen.getByRole('button', { name: 'Ship back' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Edit the return' }));
    expect(onEdit).toHaveBeenCalledWith('quantity', expect.any(Function));
  });

  it('says in amber that the supplier’s return number is missing, never refusing, and Add it opens Edit at it', async () => {
    const user = userEvent.setup();
    let reads = 0;
    server.use(
      http.get('/api/v1/supplier-returns/sr-7/ship-back', () => {
        reads += 1;
        return HttpResponse.json({ shipBack: { places: PLACES } });
      }),
    );
    const onEdit =
      vi.fn<
        (focusOn: 'quantity' | 'supplierNumber', edited: () => void) => void
      >();
    renderDialog({ onEdit });

    await screen.findByText('Main › Aisle 1 › 1-A');
    expect(screen.getByText('No supplier’s return number yet.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ship back' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Add it' }));
    expect(onEdit).toHaveBeenCalledWith('supplierNumber', expect.any(Function));
    // Saved and the return read again: its shelves read again too.
    onEdit.mock.calls[0]![1]();
    await waitFor(() => expect(reads).toBe(2));
  });

  it('offers no Add it nor Edit to a role that may not change the return, and no line once the number is given', async () => {
    server.use(shelves([place({ onHand: '6.0000', quantity: '6.0000' })]));
    renderDialog({ canUpdate: false });

    expect(
      await screen.findByText('No supplier’s return number yet.'),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Add it' })).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'Edit the return' }),
    ).toBeNull();
  });

  describe('where the organization ships nothing back without the supplier’s return number (10a)', () => {
    const NEEDED =
      'Add the supplier’s return number first. This organization ships nothing back without one.';
    /** The red line, by its words in bold. */
    const redLine = () =>
      screen
        .getByText('Add the supplier’s return number first.')
        .closest<HTMLElement>('[role="alert"]');

    function refusing(needsNumber: boolean) {
      let reads = 0;
      server.use(
        http.get('/api/v1/supplier-returns/sr-7/ship-back', () => {
          reads += 1;
          return HttpResponse.json({
            shipBack: {
              places: PLACES,
              shipBackNeedsSupplierReturnNumber: needsNumber || reads > 1,
            },
          });
        }),
        http.post('/api/v1/supplier-returns/sr-7/ship-back', () =>
          HttpResponse.json(
            { message: NEEDED, code: 'supplier_return_number_needed' },
            { status: 409 },
          ),
        ),
      );
      return { reads: () => reads };
    }

    it('says so in red in place of the amber line, keeps Ship back off, and Add it opens Edit at the field', async () => {
      const user = userEvent.setup();
      refusing(true);
      const { onEdit } = renderDialog();

      await screen.findByText('Main › Aisle 1 › 1-A');
      expect(redLine()).toHaveTextContent(NEEDED);
      expect(screen.queryByText('No supplier’s return number yet.')).toBeNull();
      expect(screen.getByRole('button', { name: 'Ship back' })).toBeDisabled();
      await user.click(screen.getByRole('button', { name: 'Add it' }));
      expect(onEdit).toHaveBeenCalledWith(
        'supplierNumber',
        expect.any(Function),
      );
    });

    it('refused with its code, the switch turned on since the read: the red line once, focus on Add it, nothing shipped', async () => {
      const user = userEvent.setup();
      const { reads } = refusing(false);
      const { onShipped } = renderDialog();

      await screen.findByText('No supplier’s return number yet.');
      await user.click(screen.getByRole('button', { name: 'Ship back' }));

      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Add it' })).toHaveFocus(),
      );
      expect(
        screen.getAllByText(/ships nothing back without one/),
      ).toHaveLength(1);
      expect(redLine()).toHaveTextContent(NEEDED);
      expect(screen.getByRole('button', { name: 'Ship back' })).toBeDisabled();
      await waitFor(() => expect(reads()).toBe(2));
      expect(onShipped).not.toHaveBeenCalled();
    });

    it('puts focus on the red line itself for a role that may not change the return', async () => {
      const user = userEvent.setup();
      refusing(false);
      renderDialog({ canUpdate: false });

      await screen.findByText('No supplier’s return number yet.');
      await user.click(screen.getByRole('button', { name: 'Ship back' }));

      await waitFor(() => expect(redLine()).toHaveFocus());
      expect(screen.queryByRole('button', { name: 'Add it' })).toBeNull();
    });
  });

  it('keeps what was typed through a failed read, and Try again reads the shelves', async () => {
    const user = userEvent.setup();
    let fail = true;
    server.use(
      http.get('/api/v1/supplier-returns/sr-7/ship-back', () =>
        fail
          ? HttpResponse.json({ message: 'Server error.' }, { status: 500 })
          : HttpResponse.json({ shipBack: { places: PLACES } }),
      ),
    );
    renderDialog({
      supplierReturn: { ...RETURN, supplierReturnNumber: 'PX-RMA-8821' },
    });

    await user.type(screen.getByLabelText('Carrier'), 'Purolator');
    expect(
      await screen.findByText(
        /^The shelves could not be read: .* Nothing was shipped back\.$/,
      ),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ship back' })).toBeDisabled();

    fail = false;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Main › Aisle 1 › 1-A')).toBeVisible();
    expect(screen.getByLabelText('Carrier')).toHaveValue('Purolator');
    expect(screen.queryByText('No supplier’s return number yet.')).toBeNull();
  });
});
