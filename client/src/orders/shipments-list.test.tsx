import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type {
  OrderReportedFrom,
  Shipment,
  ShipmentPickList,
} from '../api/types.gen';
import { ToastProvider } from '../components/toast-provider';
import { server } from '../test/setup';
import { ShipmentsList } from './shipments-list';
import type { Arrived } from './use-arrived-shipment';

function shipment(
  id: string,
  pickList: ShipmentPickList | null,
  names: Pick<Shipment, 'pickedBy' | 'checkedBy'> = {
    pickedBy: null,
    checkedBy: null,
  },
): Shipment {
  return {
    id,
    fromLocationId: 'main',
    carrier: null,
    trackingNumber: null,
    note: null,
    voidedAt: null,
    voidReason: null,
    createdAt: '2026-12-03T18:50:00.000Z',
    shippedByName: 'Dana Lee',
    ...names,
    pickList,
    reportedSale: false,
    items: [],
  };
}

const PRINT = {
  id: 'pick-list-1',
  number: 1,
  printedAt: '2026-12-03T18:42:00.000Z',
  pickedByRequired: false,
  checkedByRequired: false,
};

function serve(shipments: Shipment[]) {
  server.use(
    http.get('/api/v1/orders/order-1/shipments', () =>
      HttpResponse.json(shipments),
    ),
  );
}

function renderList(
  arrived: Arrived | null = null,
  reported: {
    storeName: string;
    reportedFrom: OrderReportedFrom;
  } | null = null,
  canVoid = false,
  canEditDetails = false,
  canViewInvoices = false,
) {
  render(
    <MemoryRouter>
      <ToastProvider>
        <ShipmentsList
          orderId="order-1"
          arrived={arrived}
          refreshKey={0}
          canVoid={canVoid}
          canEditDetails={canEditDetails}
          orderClosed={false}
          reportedFrom={reported?.reportedFrom}
          storeName={reported?.storeName}
          canViewInvoices={canViewInvoices}
          canInvoice={false}
          onVoided={() => undefined}
        />
      </ToastProvider>
    </MemoryRouter>,
  );
}

/** The one shipment's card on the tab, by its heading. */
async function card() {
  return (await screen.findByRole('heading', { level: 3 })).closest(
    '.MuiPaper-root',
  ) as HTMLElement;
}

describe('ShipmentsList', () => {
  /**
   * A shipment just made: what left, as Ship's answer counted it, order
   * lines and shelves (ADR-055), never counted by the screen (review 39).
   */
  it('says the order lines and shelves Ship counted for a shipment just made, and focuses it', async () => {
    serve([shipment('shipment-1', null)]);
    renderList({ id: 'shipment-1', counts: { orderLines: 2, shelves: 3 } });

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Shipped. 2 lines from 3 shelves.',
    );
    expect(screen.getByRole('heading', { level: 3 })).toHaveFocus();
  });

  it('says Shipped alone where Ship counted nothing', async () => {
    serve([shipment('shipment-1', null)]);
    renderList({ id: 'shipment-1', counts: { orderLines: 0, shelves: 0 } });

    expect(await screen.findByRole('status')).toHaveTextContent(/^Shipped$/);
  });

  /**
   * A shipment's record of its list (ADR-097, R15), in the board's three
   * looks: none followed, as printed, and differing, with each difference
   * the server worked out and why.
   */
  it('says nothing more for a shipment that followed no list', async () => {
    serve([shipment('shipment-1', null)]);
    renderList();

    const one = await card();
    expect(within(one).queryByText(/Shipped by/)).not.toBeInTheDocument();
    expect(within(one).queryByText(/Print 1/)).not.toBeInTheDocument();
    expect(within(one).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says who shipped a shipment that left as printed, As Print 1 a link to the stored list in a new tab', async () => {
    serve([
      shipment('shipment-1', {
        ...PRINT,
        asPrinted: true,
        differences: [],
        differsReason: null,
      }),
    ]);
    renderList();

    const one = await card();
    expect(within(one).getByText(/^Shipped by Dana Lee/)).toBeInTheDocument();
    const link = within(one).getByRole('link', { name: 'As Print 1' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('href')).toMatch(
      /\/api\/v1\/orders\/order-1\/pick-lists\/pick-list-1\/pdf\?locale=en$/,
    );
    expect(within(one).queryByRole('alert')).not.toBeInTheDocument();
  });

  it('names each way a shipment differs from its list in amber, and why', async () => {
    serve([
      shipment('shipment-1', {
        ...PRINT,
        asPrinted: false,
        differences: [
          {
            lineId: 'l1',
            sku: 'FOCUS-60CT',
            lotId: 'lot-1',
            lotCode: 'F-2609',
            locationId: 'shelf-1a',
            locationName: 'Shelf',
            locationCode: '1-A',
            locationPath: ['Main'],
            shipped: '190.0000',
            printed: '200.0000',
          },
          {
            lineId: 'l1',
            sku: 'FOCUS-60CT',
            lotId: 'lot-2',
            lotCode: 'F-2610',
            locationId: 'shelf-1b',
            locationName: 'Shelf',
            locationCode: '1-B',
            locationPath: ['Main'],
            shipped: '10.0000',
            printed: null,
          },
          {
            lineId: 'l2',
            sku: 'SCOOP',
            lotId: null,
            lotCode: null,
            locationId: 'shelf-a2',
            locationName: 'A2',
            locationCode: null,
            locationPath: ['Main'],
            shipped: null,
            printed: '4.0000',
          },
        ],
        differsReason: '10 bottles of F-2609 had crushed caps.',
      }),
    ]);
    renderList();

    const one = await card();
    expect(
      within(one).getByRole('link', { name: 'Differs from Print 1' }),
    ).toHaveAttribute('target', '_blank');
    const differed = within(one).getByRole('alert');
    expect(
      within(differed)
        .getAllByText(/./, { selector: 'p, div' })
        .map((part) => part.textContent),
    ).toEqual(
      expect.arrayContaining([
        'Differs from Print 1',
        'F-2609, Shelf (1-A): 190 shipped, 200 printed.',
        'F-2610, Shelf (1-B): 10 shipped, not on the list.',
        'SCOOP, A2: 4 printed, none shipped.',
        'Why: 10 bottles of F-2609 had crushed caps.',
      ]),
    );
    // Each lot code and SKU kept whole, as a reference (review 45).
    for (const code of ['F-2609', 'F-2610', 'SCOOP']) {
      expect(within(differed).getByText(code)).toHaveAttribute(
        'translate',
        'no',
      );
    }
  });

  /**
   * The names signed on the list (ADR-097, R16): both, one, and none,
   * beside who shipped and when, said once: never "entered by", since a
   * name may be typed later by someone else.
   */
  it('says both names signed on the list, and who shipped it and when once, beside the list', async () => {
    serve([
      shipment(
        'shipment-1',
        { ...PRINT, asPrinted: true, differences: [], differsReason: null },
        { pickedBy: 'Sam Wu', checkedBy: 'Dana Lee' },
      ),
    ]);
    renderList();

    const one = await card();
    expect(
      within(one).getByText('Picked by Sam Wu · Checked by Dana Lee'),
    ).toBeInTheDocument();
    expect(
      within(one).getByText(/^Shipped by Dana Lee · Dec [34], 2026/),
    ).toBeInTheDocument();
    expect(within(one).getAllByText(/Shipped by/)).toHaveLength(1);
    expect(within(one).queryByText(/entered by/)).not.toBeInTheDocument();
  });

  it('says who shipped it and when under the names, for a reader who sees no list', async () => {
    serve([
      shipment('shipment-1', null, { pickedBy: 'Sam Wu', checkedBy: null }),
    ]);
    renderList();

    const one = await card();
    expect(within(one).getByText('Picked by Sam Wu')).toBeInTheDocument();
    expect(
      within(one).getByText(/^Shipped by Dana Lee · Dec [34], 2026/),
    ).toBeInTheDocument();
  });

  it('says the one name given, and nothing where neither was', async () => {
    serve([
      shipment(
        'shipment-2',
        { ...PRINT, asPrinted: true, differences: [], differsReason: null },
        { pickedBy: 'Sam Wu', checkedBy: null },
      ),
    ]);
    renderList();
    const one = await card();
    expect(within(one).getByText('Picked by Sam Wu')).toBeInTheDocument();
    expect(within(one).queryByText(/Checked by/)).not.toBeInTheDocument();
  });

  it('says no names for a shipment with neither', async () => {
    serve([
      shipment('shipment-3', {
        ...PRINT,
        asPrinted: true,
        differences: [],
        differsReason: null,
      }),
    ]);
    renderList();
    const one = await card();
    expect(
      within(one).queryByText(/Picked by|Checked by/),
    ).not.toBeInTheDocument();
    expect(within(one).getAllByText(/Shipped by/)).toHaveLength(1);
  });

  // ADR-099, amended, R5 and CS14a: the page hands a reported sale's record
  // and store to the Void dialog, which then words its warning for it.
  it("words Void's warning for a sale a store's report made, naming the store and the record", async () => {
    const user = userEvent.setup();
    serve([shipment('shipment-1', null)]);
    renderList(
      null,
      {
        storeName: 'Kerrisdale Natural Health',
        reportedFrom: {
          lentRecordId: 'record-3',
          number: 'CSG-000003',
          kind: 'consignment',
        },
      },
      true,
    );

    await user.click(await screen.findByRole('button', { name: 'Void' }));

    expect(
      await screen.findByText(/^Only for a report that was wrong/),
    ).toHaveTextContent(
      /Voiding undoes it on CSG-000003: Sold goes down, the goods count as still with Kerrisdale Natural Health, and this sale is cancelled\./,
    );
  });

  // Review 19, words ㉛: a sale a loan's holder bought was sold by the
  // holder, never "at the store".
  it('reads a sale a loan’s holder bought as sold by the holder, nothing sent', async () => {
    serve([{ ...shipment('shipment-1', null), reportedSale: true }]);
    renderList(
      null,
      {
        storeName: 'Acme Retail',
        reportedFrom: {
          lentRecordId: 'record-4',
          number: 'LN-000004',
          kind: 'loan',
        },
      },
      false,
      true,
    );

    expect(await screen.findByRole('heading', { level: 3 })).toHaveTextContent(
      /^\w{3} \d+, 2026 · Sold by the holder, nothing sent$/,
    );
  });

  // ADR-099, amended, CS30a: nothing was sent for a sale a report made.
  it('reads a reported sale’s shipment as sold at the store, nothing sent, with no carrier, no Edit shipment details and no packing slip', async () => {
    const reported = {
      ...shipment('shipment-1', null),
      carrier: 'Canada Post',
      reportedSale: true,
    };
    serve([reported]);
    renderList(null, null, false, true);

    const heading = await screen.findByRole('heading', { level: 3 });
    expect(heading).toHaveTextContent(
      /^\w{3} \d+, 2026 · Sold at the store, nothing sent$/,
    );
    const reportedCard = await card();
    expect(
      within(reportedCard).queryByRole('button', {
        name: 'Edit shipment details',
      }),
    ).not.toBeInTheDocument();
    expect(
      within(reportedCard).queryByRole('link', { name: 'Packing slip' }),
    ).not.toBeInTheDocument();
    expect(
      within(reportedCard).queryByRole('link', { name: 'Download PDF' }),
    ).not.toBeInTheDocument();
  });

  it('reads a voided reported sale’s shipment the same, struck through', async () => {
    serve([
      {
        ...shipment('shipment-1', null),
        reportedSale: true,
        voidedAt: '2026-12-04T18:00:00.000Z',
        voidReason: 'Counted twice',
      },
    ]);
    renderList(null, null, false, true);

    expect(await screen.findByRole('heading', { level: 3 })).toHaveTextContent(
      'Sold at the store, nothing sent',
    );
    expect(
      within(await card()).queryByRole('link', { name: 'Packing slip' }),
    ).not.toBeInTheDocument();
  });

  it('keeps an ordinary shipment’s carrier, Edit shipment details and packing slip', async () => {
    serve([{ ...shipment('shipment-1', null), carrier: 'Canada Post' }]);
    renderList(null, null, false, true);

    expect(await screen.findByRole('heading', { level: 3 })).toHaveTextContent(
      /^\w{3} \d+, 2026 · Canada Post$/,
    );
    const ordinary = await card();
    expect(
      within(ordinary).getByRole('button', { name: 'Edit shipment details' }),
    ).toBeVisible();
    expect(
      within(ordinary).getByRole('link', { name: 'Packing slip' }),
    ).toBeVisible();
  });

  // ADR-099, amended, CS34a: why Void is not offered, in the server's words.
  describe('why a shipment offers no Void', () => {
    function invoiced(
      invoice: { number: string | null; status: string } | null,
    ) {
      server.use(
        http.get('/api/v1/invoices', () =>
          HttpResponse.json({
            entries: invoice
              ? [
                  {
                    id: 'invoice-1',
                    shipmentId: 'shipment-1',
                    orderId: 'order-1',
                    ...invoice,
                  },
                ]
              : [],
            nextCursor: null,
          }),
        ),
      );
    }

    it('says a draft invoice is deleted first, to a person who may void', async () => {
      serve([shipment('shipment-1', null)]);
      invoiced({ number: null, status: 'draft' });
      renderList(null, null, true, false, true);

      expect(
        await screen.findByText(
          'This shipment has a draft invoice. Delete it first to void the shipment.',
        ),
      ).toBeVisible();
      expect(
        screen.queryByRole('button', { name: 'Void' }),
      ).not.toBeInTheDocument();
    });

    it('says an issued invoice is voided first, naming it', async () => {
      serve([shipment('shipment-1', null)]);
      invoiced({ number: 'INV-000007', status: 'issued' });
      renderList(null, null, true, false, true);

      expect(
        await screen.findByText(
          'This shipment is billed on INV-000007. Void the invoice first to void the shipment.',
        ),
      ).toBeVisible();
    });

    it('offers Void and says nothing with no invoice standing', async () => {
      serve([shipment('shipment-1', null)]);
      invoiced(null);
      renderList(null, null, true, false, true);

      expect(await screen.findByRole('button', { name: 'Void' })).toBeVisible();
      expect(
        screen.queryByText(/to void the shipment/),
      ).not.toBeInTheDocument();
    });

    it('says nothing to a person who may not void', async () => {
      serve([shipment('shipment-1', null)]);
      invoiced({ number: null, status: 'draft' });
      renderList(null, null, false, false, true);
      expect(
        await screen.findByRole('link', { name: 'Draft invoice' }),
      ).toBeVisible();
      expect(
        screen.queryByText(/to void the shipment/),
      ).not.toBeInTheDocument();
    });

    it('says nothing on a voided shipment', async () => {
      serve([
        {
          ...shipment('shipment-1', null),
          voidedAt: '2026-12-04T18:00:00.000Z',
          voidReason: 'Counted twice',
        },
      ]);
      invoiced({ number: 'INV-000007', status: 'voided' });
      renderList(null, null, true, false, true);
      expect(await screen.findByText(/Counted twice/)).toBeVisible();
      expect(
        screen.queryByText(/to void the shipment/),
      ).not.toBeInTheDocument();
    });
  });
});
