import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import type {
  Location,
  OrderDetail,
  OrderLine,
  PickList,
  PrintedLot,
  ShipFromPlace,
  ShipmentPlanLot,
} from '../api/types.gen';
import { setOrganizationTimeZone } from '../lib/time-zone';
import { orderLine } from '../test/factories';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { ShipOrderDialog } from './ship-order-dialog';

/** A line with only what shipping reads: its item and what is left to send. */
function line(
  id: string,
  sku: string,
  outstanding: string,
  tracksLots = false,
): OrderLine {
  return orderLine({
    id,
    variantId: `variant-${id}`,
    productId: `product-${id}`,
    sku,
    description: `Item ${sku}`,
    tracksLots,
    quantityOrdered: outstanding,
    quantityOutstanding: outstanding,
  });
}

const ORDER = {
  id: 'order-1',
  direction: 'sale',
  status: 'confirmed',
  lines: [line('l1', 'FOCUS-60CT', '25.0000'), line('l2', 'SCOOP', '10.0000')],
} as OrderDetail;

/** A place of the tree, available and active. */
function place(
  id: string,
  name: string,
  type: string,
  parentId: string | null,
): Location {
  return {
    id,
    type,
    name,
    code: null,
    parentId,
    isAvailable: true,
    isActive: true,
    holder: null,
    address: null,
  };
}

/** What the read gives of a line at a place. */
function figures(
  lineId: string,
  outstanding: string,
  canShip: string,
  heldForOthers = '0.0000',
  notHere = '0.0000',
  expired = '0.0000',
  shortDated = '0.0000',
  // The demo's expired lot, wherever something here has expired.
  expiredLots = expired === '0.0000' ? [] : ['FOC-2510-01'],
) {
  return {
    lineId,
    outstanding,
    canShip,
    heldForOthers,
    notHere,
    expired,
    expiredLots,
    shortDated,
  };
}

function offered(
  locationId: string,
  locationName: string,
  locationPath: string[],
  type: string,
  lines: ShipFromPlace['lines'],
): ShipFromPlace {
  return {
    locationId,
    locationName,
    locationCode: null,
    locationPath,
    type,
    hasPlacesInside: type === 'site' || type === 'zone',
    lines,
  };
}

/** A lot of the preview, at its shelf. */
function lot(
  code: string,
  over: Partial<ShipmentPlanLot> = {},
): ShipmentPlanLot {
  return {
    lotId: `lot-${code}`,
    code,
    expiresAt: '2027-03-01',
    expiry: 'date',
    onHand: '10.0000',
    take: '0',
    taken: false,
    expired: false,
    shortDated: false,
    locationId: 'shelf-1',
    locationName: 'Shelf A',
    locationCode: null,
    locationPath: [],
    ...over,
  };
}

/** A lot of the latest print, at its shelf, still as printed. */
function printedLot(code: string, over: Partial<PrintedLot> = {}): PrintedLot {
  return {
    lotId: `lot-${code}`,
    code,
    expiresAt: '2027-03-01',
    expiry: 'date',
    locationId: 'shelf-1',
    locationName: 'Shelf A',
    locationCode: null,
    locationPath: ['East warehouse'],
    quantity: '20.0000',
    onHand: '20.0000',
    shortBy: null,
    expired: false,
    shortDated: false,
    ...over,
  };
}

/** Signed in as Dana Lee, whose name the names' buttons fill in (R16). */
function renderDialog(
  order: OrderDetail,
  locations: Location[] = [],
  // Whoever ships here may change orders too, unless a test says not.
  permissions: string[] = ['orders.update'],
) {
  const onShipped = vi.fn();
  const onPrinted = vi.fn();
  renderWithAuth(
    <MemoryRouter>
      <ShipOrderDialog
        open
        order={order}
        locations={locations}
        onClose={() => undefined}
        onShipped={onShipped}
        onPrinted={onPrinted}
      />
    </MemoryRouter>,
    { user: { name: 'Dana Lee' }, permissions },
  );
  return { onShipped, onPrinted };
}

describe('ShipOrderDialog', () => {
  /**
   * Partial is the normal case: every outstanding line is offered, filled
   * with what can ship from the place chosen already, and one set to 0
   * stays behind for a later shipment rather than being sent.
   */
  it('sends only the lines with something to ship, from the place chosen already', async () => {
    const user = userEvent.setup();
    const sent: { fromLocationId: string; lines: unknown[] }[] = [];

    server.use(
      http.get('/api/v1/orders/order-1/shipments/places', () =>
        HttpResponse.json({
          places: [
            offered('loc-shelf', 'Shelf', [], 'bin', [
              figures('l1', '25.0000', '25.0000'),
              figures('l2', '10.0000', '10.0000'),
            ]),
          ],
        }),
      ),
      http.post('/api/v1/orders/order-1/shipments/preview', () =>
        HttpResponse.json({ lines: [] }),
      ),
      http.post('/api/v1/orders/order-1/shipments', async ({ request }) => {
        sent.push((await request.json()) as (typeof sent)[number]);
        return HttpResponse.json(
          {
            shipment: { id: 'shipment-1' },
            counts: { orderLines: 1, shelves: 1 },
          },
          { status: 201 },
        );
      }),
    );

    const { onShipped } = renderDialog(ORDER);

    // Filled with what can ship, which is all of it here.
    expect(await screen.findByLabelText('Ship FOCUS-60CT')).toHaveValue(
      '25.0000',
    );
    expect(screen.getByRole('combobox', { name: /Ship from/ })).toHaveFocus();

    await user.clear(screen.getByLabelText('Ship SCOOP'));
    await user.type(screen.getByLabelText('Ship SCOOP'), '0');

    const ship = screen.getByRole('button', { name: 'Ship' });
    await waitFor(() => expect(ship).toBeEnabled());
    await user.click(ship);

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({
      fromLocationId: 'loc-shelf',
      lines: [{ lineId: 'l1', quantity: '25.0000' }],
    });
    // With what the server counted it moved, for the tab's message.
    await expect
      .poll(() => onShipped.mock.calls)
      .toEqual([['shipment-1', { orderLines: 1, shelves: 1 }]]);
  });

  it('brings a refusal that names no line into view above the form, with the focus there', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/orders/order-1/shipments/places', () =>
        HttpResponse.json({
          places: [
            offered('loc-shelf', 'Shelf', [], 'bin', [
              figures('l1', '25.0000', '25.0000'),
              figures('l2', '10.0000', '10.0000'),
            ]),
          ],
        }),
      ),
      http.post('/api/v1/orders/order-1/shipments/preview', () =>
        HttpResponse.json({ lines: [] }),
      ),
      http.post('/api/v1/orders/order-1/shipments', () =>
        HttpResponse.json(
          {
            statusCode: 409,
            message: 'This order was closed. Reload it to see what it holds.',
            requestId: 'test-request',
          },
          { status: 409 },
        ),
      ),
    );
    renderDialog(ORDER);

    const ship = await screen.findByRole('button', { name: 'Ship' });
    await waitFor(() => expect(ship).toBeEnabled());
    await user.click(ship);

    const alert = await screen.findByRole('alert', { name: 'Error' });
    expect(alert).toHaveTextContent(/^This order was closed/);
    await waitFor(() => expect(alert.parentElement).toHaveFocus());
  });

  // ADR-097, R5 and S14: the demo sale of 500. Ship from lists the site,
  // which ships the most, chosen already, and each shelf, not the zone that
  // ships what its site does; the line is filled with 338 and says why,
  // before Ship. A shelf chosen says where the rest is.
  it('fills what can ship from the place that ships the most, says why the rest cannot, and fills again for another place', async () => {
    const user = userEvent.setup();
    const order = {
      ...ORDER,
      lines: [
        line('l1', 'FOCUS-60CT', '500.0000', true),
        line('l2', 'BOX-S', '6.0000'),
      ],
    } as OrderDetail;
    const path = ['Main warehouse', 'Aisle 1'];

    server.use(
      http.get('/api/v1/orders/order-1/shipments/places', () =>
        HttpResponse.json({
          places: [
            offered('main', 'Main warehouse', [], 'site', [
              figures(
                'l1',
                '500.0000',
                '338.0000',
                '162.0000',
                '0.0000',
                '38.0000',
              ),
              figures('l2', '6.0000', '6.0000'),
            ]),
            offered('aisle', 'Aisle 1', ['Main warehouse'], 'zone', [
              figures(
                'l1',
                '500.0000',
                '338.0000',
                '162.0000',
                '0.0000',
                '38.0000',
              ),
              figures('l2', '6.0000', '6.0000'),
            ]),
            offered('shelf-b', 'Shelf 1-B', path, 'shelf', [
              figures('l1', '500.0000', '300.0000', '0.0000', '200.0000'),
              figures('l2', '6.0000', '6.0000'),
            ]),
            offered('shelf-a', 'Shelf 1-A', path, 'shelf', [
              figures(
                'l1',
                '500.0000',
                '200.0000',
                '0.0000',
                '300.0000',
                '38.0000',
              ),
              figures('l2', '6.0000', '0.0000', '0.0000', '6.0000'),
            ]),
          ],
        }),
      ),
      http.post('/api/v1/orders/order-1/shipments/preview', () =>
        HttpResponse.json({ lines: [] }),
      ),
    );

    renderDialog(order, [
      place('main', 'Main warehouse', 'site', null),
      place('aisle', 'Aisle 1', 'zone', 'main'),
      place('shelf-a', 'Shelf 1-A', 'shelf', 'aisle'),
      place('shelf-b', 'Shelf 1-B', 'shelf', 'aisle'),
      place('office', 'Office', 'bin', null),
    ]);

    const from = await screen.findByRole('combobox', { name: /Ship from/ });
    expect(from).toHaveTextContent('Main warehouse · whole site');
    expect(screen.getByLabelText('Ship FOCUS-60CT')).toHaveValue('338.0000');
    expect(screen.getByLabelText('Ship BOX-S')).toHaveValue('6.0000');
    expect(screen.getByRole('alert')).toHaveTextContent(
      '338 of Item FOCUS-60CT can ship now. 162 are held for other orders. 38 of lot FOC-2510-01 here have expired. The rest stays on the order for a later shipment.',
    );
    expect(
      screen.getByText(
        'Only places that hold what this order still has to ship are listed. 1 other holds none.',
      ),
    ).toBeInTheDocument();

    await user.click(from);
    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Main warehouse · whole site · ships the mostItem FOCUS-60CT 338 of 500 · Item BOX-S 6 of 6',
      'Main warehouse › Aisle 1 › Shelf 1-BItem FOCUS-60CT 300 of 500 · Item BOX-S 6 of 6',
      'Main warehouse › Aisle 1 › Shelf 1-AItem FOCUS-60CT 200 of 500',
    ]);
    await user.click(options[2]);

    expect(screen.getByLabelText('Ship FOCUS-60CT')).toHaveValue('200.0000');
    expect(screen.getByLabelText('Ship BOX-S')).toHaveValue('0.0000');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Read again for Shelf 1-A: each quantity is now what can ship from there.',
    );
    expect(
      screen.getAllByRole('alert').map((alert) => alert.textContent),
    ).toEqual([
      'Shelf 1-A can ship 200 of the 338. Choose Main warehouse to take the rest from Shelf 1-B. 38 of lot FOC-2510-01 here have expired.',
      // Nothing can ship here: why first, then the place that ships it all.
      'Nothing of Item BOX-S can ship from here. 6 are not in stock here. Choose Main warehouse to ship all 6 from Shelf 1-B. See where it stands',
    ]);
  });

  // Review 5: the verb follows the count, an expired lot is named with
  // what has expired, and Ship is off while nothing can ship from here,
  // where it would only be refused.
  it('says 1 is held in the singular, names the expired lot, and keeps Ship off while nothing can ship from here', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/orders/order-1/shipments/places', () =>
        HttpResponse.json({
          places: [
            offered('main', 'Main warehouse', [], 'site', [
              figures(
                'l1',
                '2.0000',
                '0.0000',
                '1.0000',
                '1.0000',
                '1.0000',
                '0.0000',
                ['ELD-24A'],
              ),
            ]),
          ],
        }),
      ),
      http.post('/api/v1/orders/order-1/shipments/preview', () =>
        HttpResponse.json({ lines: [] }),
      ),
    );

    renderDialog({
      ...ORDER,
      lines: [line('l1', 'FOCUS-60CT', '2.0000', true)],
    } as OrderDetail);

    await expect
      .poll(() =>
        screen.queryAllByRole('alert').map((alert) => alert.textContent),
      )
      .toContain(
        'Nothing of Item FOCUS-60CT can ship from here. 1 is held for other orders. 1 is not in stock here. 1 of lot ELD-24A here has expired. See where it stands',
      );

    const quantity = screen.getByLabelText('Ship FOCUS-60CT');
    await user.clear(quantity);
    await user.type(quantity, '2');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Ship' })).toBeDisabled(),
    );
  });

  // ADR-094, D2: a lot whose expiry is not known yet reads "expiry to
  // add" among the lots the plan takes and "Expiry to add" once lots are
  // chosen, never "Does not expire"; Ship warns of it in amber, naming
  // it, and still ships.
  it('warns of a lot it will take whose expiry is still to add, naming it, and still ships', async () => {
    // 1 November 2026 in Tokyo, 120 days before the lot's expiry: more than
    // ExpiryChip's 90, so its cell is the day alone, whatever today is (#740).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-01T03:00:00.000Z'));
    const user = userEvent.setup();
    const sent: { lines: { lineId: string }[] }[] = [];
    const taking = (
      code: string,
      expiry: ShipmentPlanLot['expiry'],
      take: string,
    ) =>
      lot(code, {
        expiresAt: expiry === 'date' ? '2027-03-01' : null,
        expiry,
        take,
        taken: take !== '0',
      });

    server.use(
      http.get('/api/v1/orders/order-1/shipments/places', () =>
        HttpResponse.json({
          places: [
            offered('shelf-1', 'Shelf A', [], 'bin', [
              figures('l1', '25.0000', '25.0000'),
            ]),
          ],
        }),
      ),
      http.post('/api/v1/orders/order-1/shipments/preview', () =>
        HttpResponse.json({
          lines: [
            {
              lineId: 'l1',
              sku: 'FOCUS-60CT',
              quantity: '25.0000',
              tracksLots: true,
              lots: [
                taking('DATED', 'date', '10.0000'),
                taking('TO-ADD', 'unknown', '10.0000'),
                taking('NONE', 'none', '5.0000'),
                taking('LEFT', 'unknown', '0'),
              ],
              shortBy: null,
              exceedsOutstanding: false,
            },
          ],
        }),
      ),
      http.post('/api/v1/orders/order-1/shipments', async ({ request }) => {
        sent.push((await request.json()) as (typeof sent)[number]);
        return HttpResponse.json(
          {
            shipment: { id: 'shipment-1' },
            counts: { orderLines: 1, shelves: 1 },
          },
          { status: 201 },
        );
      }),
    );

    renderDialog({
      ...ORDER,
      lines: [line('l1', 'FOCUS-60CT', '25.0000', true)],
    } as OrderDetail);

    // One amber line for the lot taken whose expiry is to add, none for
    // one it will not take.
    await expect
      .poll(() =>
        screen.queryAllByRole('alert').map((alert) => alert.textContent),
      )
      .toEqual([
        'Lot TO-ADD’s expiry has not been entered. The packing slip will show none until it is.',
      ]);
    // Quantities as the page writes them (#160).
    expect(
      screen.getByText(
        (_, element) =>
          element?.tagName === 'P' &&
          !!element.textContent?.startsWith('DATED'),
      ).textContent,
    ).toBe(
      'DATED (expires Mar 1, 2027): 10 · TO-ADD (expiry to add): 10 · NONE: 5',
    );

    await user.click(screen.getByRole('button', { name: 'Choose lots' }));
    const cells = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.querySelectorAll('td')[1].textContent);
    expect(cells).toEqual([
      'Mar 1, 2027',
      'Expiry to add',
      '—',
      'Expiry to add',
    ]);
    expect(screen.queryByText('Does not expire')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ship' }));
    await expect.poll(() => sent.length).toBe(1);
  });

  // ADR-097, R3 and S3: an expired lot stays in Choose lots so it is seen,
  // takes no quantity, and the line under the table says what to do; the
  // lots used are sent with their shelves, and focus is back on Choose
  // lots, as the interaction table's fourth row says.
  it('lists an expired lot in Choose lots with no quantity, and sends the lots used with their shelves', async () => {
    const user = userEvent.setup();
    const sent: {
      lines: { lots?: { lotId: string; locationId: string }[] }[];
    }[] = [];

    server.use(
      http.get('/api/v1/orders/order-1/shipments/places', () =>
        HttpResponse.json({
          places: [
            offered('main', 'Main warehouse', [], 'site', [
              figures('l1', '50.0000', '50.0000', '0.0000', '0.0000', '6.0000'),
            ]),
          ],
        }),
      ),
      http.post('/api/v1/orders/order-1/shipments/preview', () =>
        HttpResponse.json({
          lines: [
            {
              lineId: 'l1',
              sku: 'CALM-90',
              quantity: '50.0000',
              tracksLots: true,
              lots: [
                lot('CALM-2609', {
                  onHand: '60.0000',
                  take: '50.0000',
                  taken: true,
                  locationId: 'shelf-3',
                  locationName: '3',
                  locationPath: ['Main warehouse', '02'],
                }),
                lot('CALM-2410', {
                  expiresAt: '2026-10-26',
                  onHand: '6.0000',
                  expired: true,
                  locationId: 'shelf-3',
                  locationName: '3',
                  locationPath: ['Main warehouse', '02'],
                }),
              ],
              shortBy: null,
              exceedsOutstanding: false,
            },
          ],
        }),
      ),
      http.post('/api/v1/orders/order-1/shipments', async ({ request }) => {
        sent.push((await request.json()) as (typeof sent)[number]);
        return HttpResponse.json(
          {
            shipment: { id: 'shipment-1' },
            counts: { orderLines: 1, shelves: 1 },
          },
          { status: 201 },
        );
      }),
    );

    renderDialog({
      ...ORDER,
      lines: [line('l1', 'CALM-90', '50.0000', true)],
    } as OrderDetail);

    // The lot taken names its shelf, from a whole site.
    expect(
      (
        await screen.findByText(
          (_, element) =>
            element?.tagName === 'P' &&
            !!element.textContent?.startsWith('CALM-2609'),
        )
      ).textContent,
    ).toBe('CALM-2609 (expires Mar 1, 2027): 50 from 3');

    await user.click(screen.getByRole('button', { name: 'Choose lots' }));
    // Focus on the table's first quantity, named with its shelf from a
    // whole site; the expired lot has none.
    expect(screen.getByLabelText('Ship from lot CALM-2609, 3')).toHaveFocus();
    expect(
      screen.queryByLabelText('Ship from lot CALM-2410, 3'),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole('alert').map((alert) => alert.textContent),
    ).toContain(
      'CALM-2410 has expired, so it cannot ship or go into a run. Write it off on Inventory with Correct the count, or send it back to its supplier.',
    );
    // Its way back to the supplier, the lot's page (ADR-098, R9).
    expect(
      screen.getByRole('link', { name: 'send it back to its supplier' }),
    ).toHaveAttribute('href', '/lots/lot-CALM-2410');
    expect(screen.getByRole('columnheader', { name: 'Shelf' })).toBeVisible();
    // What the lots must add up to, as the page writes a quantity (48).
    expect(screen.getByText('Must add up to 50.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Ship from lot CALM-2609, 3'));
    await user.type(screen.getByLabelText('Ship from lot CALM-2609, 3'), '50');
    await user.click(screen.getByRole('button', { name: 'Use these lots' }));
    expect(screen.getByRole('button', { name: 'Choose lots' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Ship' }));
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].lines[0].lots).toEqual([
      { lotId: 'lot-CALM-2609', locationId: 'shelf-3', quantity: '50' },
    ]);
  });

  // ADR-097, 2a and A8: a customer who needs 180 days left on each lot.
  it('says the customer’s days before Ship, marks a lot with fewer in Choose lots, and says in amber when one is chosen by hand', async () => {
    const user = userEvent.setup();
    const sent: {
      lines: { lots?: { lotId: string; quantity: string }[] }[];
    }[] = [];

    server.use(
      http.get('/api/v1/orders/order-1/shipments/places', () =>
        HttpResponse.json({
          minDaysLeft: 180,
          places: [
            offered('shelf-1', 'Shelf A', [], 'bin', [
              figures(
                'l1',
                '80.0000',
                '60.0000',
                '0.0000',
                '0.0000',
                '0.0000',
                '20.0000',
              ),
            ]),
          ],
        }),
      ),
      http.post('/api/v1/orders/order-1/shipments/preview', () =>
        HttpResponse.json({
          minDaysLeft: 180,
          pickList: null,
          lines: [
            {
              lineId: 'l1',
              sku: 'CALM-90',
              quantity: '60.0000',
              tracksLots: true,
              lots: [
                lot('CALM-2709', {
                  expiresAt: '2028-09-30',
                  onHand: '60.0000',
                  take: '60.0000',
                  taken: true,
                }),
                lot('CALM-2603', {
                  expiresAt: '2027-03-15',
                  onHand: '40.0000',
                  shortDated: true,
                }),
              ],
              shortBy: null,
              exceedsOutstanding: false,
              printed: [],
            },
          ],
        }),
      ),
      http.post('/api/v1/orders/order-1/shipments', async ({ request }) => {
        sent.push((await request.json()) as (typeof sent)[number]);
        return HttpResponse.json(
          {
            shipment: { id: 'shipment-1' },
            counts: { orderLines: 1, shelves: 1 },
          },
          { status: 201 },
        );
      }),
    );

    renderDialog({
      ...ORDER,
      lines: [line('l1', 'CALM-90', '80.0000', true)],
    } as OrderDetail);

    // Why 20 cannot ship, before Ship.
    expect(
      (await screen.findAllByRole('alert')).map((alert) => alert.textContent),
    ).toContain(
      '60 of Item CALM-90 can ship now. Customer needs 180 days left: 20 here have fewer. The rest stays on the order for a later shipment.',
    );

    await user.click(
      await screen.findByRole('button', { name: 'Choose lots' }),
    );
    expect(screen.getByText('Fewer than 180 days left')).toBeVisible();
    expect(
      screen.getByText(
        'Customer needs 180 days left: a lot with fewer is not taken unless you choose it.',
      ),
    ).toBeVisible();
    const chosenShort =
      'CALM-2603 has fewer than 180 days left, which the customer needs. Ship it only if the customer agrees.';
    expect(screen.queryByText(chosenShort)).not.toBeInTheDocument();

    // Chosen by hand, it may still ship, said once in amber.
    await user.clear(screen.getByLabelText('Ship from lot CALM-2709'));
    await user.type(screen.getByLabelText('Ship from lot CALM-2709'), '40');
    await user.type(screen.getByLabelText('Ship from lot CALM-2603'), '20');
    expect(
      screen.getAllByRole('alert').map((alert) => alert.textContent),
    ).toContain(chosenShort);

    await user.click(screen.getByRole('button', { name: 'Use these lots' }));
    expect(
      screen.getAllByRole('alert').map((alert) => alert.textContent),
    ).toContain(chosenShort);

    await user.click(screen.getByRole('button', { name: 'Ship' }));
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].lines[0].lots).toEqual([
      { lotId: 'lot-CALM-2709', locationId: 'shelf-1', quantity: '40' },
      { lotId: 'lot-CALM-2603', locationId: 'shelf-1', quantity: '20' },
    ]);
  });

  // ADR-097, R8: the latest pick list, printed from East warehouse. Ship
  // from starts there, though Main ships the most; each line it lists
  // takes its printed lots, and a lot short on its shelf since is named
  // with the gap before Ship.
  describe('following the latest pick list', () => {
    const PRINT: PickList = {
      id: 'pick-list-1',
      number: 1,
      printedAt: '2026-12-02T22:20:00.000Z',
      locationId: 'east',
      locationName: 'East warehouse',
      locationPath: [],
    };
    const order = {
      ...ORDER,
      pickList: PRINT,
      pickingNote: 'Full cases only.',
      lines: [line('l1', 'CALM-90', '40.0000', true)],
    } as OrderDetail;

    /** The places, the plan as Ship follows the print, and Ship itself. */
    function serveFollowing(
      ship: () => Response | Promise<Response> = () =>
        HttpResponse.json({ shipment: { id: 'shipment-1' } }, { status: 201 }),
    ) {
      const sent: { fromLocationId: string; lines: unknown[] }[] = [];
      const previews: unknown[] = [];
      const placesRead: unknown[] = [];
      server.use(
        http.get('/api/v1/orders/order-1/shipments/places', () => {
          placesRead.push(true);
          return HttpResponse.json({
            places: [
              offered('main', 'Main warehouse', [], 'site', [
                figures('l1', '40.0000', '40.0000'),
              ]),
              // The print lists 40, where 30 can ship now (S20a).
              offered('east', 'East warehouse', [], 'site', [
                {
                  ...figures('l1', '40.0000', '30.0000', '0.0000', '10.0000'),
                  printed: '40.0000',
                  moreThanPrinted: '0.0000',
                },
              ]),
            ],
          });
        }),
        http.post(
          '/api/v1/orders/order-1/shipments/preview',
          async ({ request }) => {
            const asked = (await request.json()) as {
              fromLocationId: string;
              lines: { quantity: string }[];
            };
            previews.push(asked);
            return HttpResponse.json({
              lines: [
                {
                  lineId: 'l1',
                  sku: 'CALM-90',
                  quantity: '30.0000',
                  tracksLots: true,
                  lots: [
                    lot('EARLY', {
                      onHand: '20.0000',
                      take: '20.0000',
                      taken: true,
                    }),
                    lot('LATE', {
                      locationId: 'shelf-2',
                      locationName: 'Shelf B',
                      onHand: '10.0000',
                      take: '10.0000',
                      taken: true,
                    }),
                  ],
                  shortBy: null,
                  exceedsOutstanding: false,
                  ...(asked.fromLocationId === 'east'
                    ? { asPrinted: asked.lines[0].quantity === '40.0000' }
                    : {}),
                  printed:
                    asked.fromLocationId === 'east'
                      ? [
                          printedLot('EARLY'),
                          printedLot('LATE', {
                            locationId: 'shelf-2',
                            locationName: 'Shelf B',
                            onHand: '10.0000',
                            shortBy: '10.0000',
                          }),
                        ]
                      : [],
                },
              ],
              pickList: asked.fromLocationId === 'east' ? PRINT : null,
            });
          },
        ),
        http.post('/api/v1/orders/order-1/shipments', async ({ request }) => {
          sent.push((await request.json()) as (typeof sent)[number]);
          return ship();
        }),
      );
      return { sent, previews, placesRead };
    }

    it('starts at the print’s place, fills what it lists and takes its lots as printed, names a lot short on its shelf, and shows the picking note', async () => {
      const user = userEvent.setup();
      const { sent } = serveFollowing();
      renderDialog(order);

      expect(
        await screen.findByRole('combobox', { name: /Ship from/ }),
      ).toHaveTextContent('East warehouse · whole site');
      expect(
        await screen.findByText(/^Lots as on Print 1, .+\. Change a line only/),
      ).toBeInTheDocument();
      expect(screen.getByText('Full cases only.')).toBeInTheDocument();
      expect(
        await screen.findByText(
          (_, element) =>
            element?.tagName === 'P' &&
            !!element.textContent?.startsWith('EARLY'),
        ),
      ).toHaveTextContent(
        'EARLY (expires Mar 1, 2027): 20 from Shelf A · LATE (expires Mar 1, 2027): 20 from Shelf B',
      );
      expect(
        screen.getAllByRole('alert').map((alert) => alert.textContent),
      ).toContain(
        'LATE now has 10 on Shelf B, where the list says 20: 10 short. Choose lots for Item CALM-90, or print the list again.See what moved',
      );
      // Filled with what the print lists from the one read, never what
      // can ship first (S20a); nothing more to say of the quantity.
      expect(screen.getByLabelText('Ship CALM-90')).toHaveValue('40.0000');
      expect(screen.queryByText(/^Print 1 lists/)).not.toBeInTheDocument();

      // Sent with no lots: the server takes the print's.
      const ship = screen.getByRole('button', { name: 'Ship' });
      await waitFor(() => expect(ship).toBeEnabled());
      await user.click(ship);
      await expect.poll(() => sent.length).toBe(1);
      expect(sent[0]).toMatchObject({
        fromLocationId: 'east',
        lines: [{ lineId: 'l1', quantity: '40.0000' }],
      });
      expect(sent[0].lines[0]).not.toHaveProperty('lots');
    });

    // 2a, A8: printed before the customer's days were set, or since.
    it('links a printed lot short on its shelf to its movements there since the print, in a new tab, from the organization’s day (R15)', async () => {
      // Printed at 14:20 in Vancouver, 2 December there (ADR-072).
      setOrganizationTimeZone('America/Vancouver');
      onTestFinished(() => setOrganizationTimeZone(null));
      serveFollowing();
      renderDialog(order);

      const link = await screen.findByRole('link', { name: 'See what moved' });
      expect(link).toHaveAttribute('target', '_blank');
      const to = new URL(link.getAttribute('href')!, 'http://app.test');
      expect(to.pathname).toBe('/movements');
      expect(Object.fromEntries(to.searchParams)).toEqual({
        lotId: 'lot-LATE',
        locationId: 'shelf-2',
        from: '2026-12-02',
      });
    });

    it('says in amber a printed lot that now has fewer days left than the customer needs, and still ships it as printed', async () => {
      server.use(
        http.get('/api/v1/orders/order-1/shipments/places', () =>
          HttpResponse.json({
            minDaysLeft: 180,
            places: [
              offered('east', 'East warehouse', [], 'site', [
                {
                  ...figures(
                    'l1',
                    '40.0000',
                    '0.0000',
                    '0.0000',
                    '0.0000',
                    '0.0000',
                    '40.0000',
                  ),
                  printed: '40.0000',
                  moreThanPrinted: '0.0000',
                },
              ]),
            ],
          }),
        ),
        http.post('/api/v1/orders/order-1/shipments/preview', () =>
          HttpResponse.json({
            minDaysLeft: 180,
            pickList: PRINT,
            lines: [
              {
                lineId: 'l1',
                sku: 'CALM-90',
                quantity: '40.0000',
                tracksLots: true,
                lots: [lot('EARLY', { onHand: '40.0000', shortDated: true })],
                shortBy: '40.0000',
                exceedsOutstanding: false,
                asPrinted: true,
                printed: [
                  printedLot('EARLY', {
                    quantity: '40.0000',
                    onHand: '40.0000',
                    shortDated: true,
                  }),
                ],
              },
            ],
          }),
        ),
      );
      renderDialog(order);

      expect(await screen.findByLabelText('Ship CALM-90')).toHaveValue(
        '40.0000',
      );
      await waitFor(() =>
        expect(
          screen.getAllByRole('alert').map((alert) => alert.textContent),
        ).toContain(
          'EARLY has fewer than 180 days left, which the customer needs. Ship it only if the customer agrees.',
        ),
      );
    });

    it('reads the line again after Ship is refused for the changed shelf, focus on its Choose lots, which starts from what the shelves hold', async () => {
      const user = userEvent.setup();
      const { previews } = serveFollowing(() =>
        HttpResponse.json(
          {
            statusCode: 409,
            message:
              'Lot LATE has 10 left on its shelf, where print 1 says 20: 10 short. Choose lots for CALM-90, or print the list again.',
            requestId: 'test-request',
            code: 'pick_list_changed',
            details: { lineId: 'l1' },
          },
          { status: 409 },
        ),
      );
      renderDialog(order);

      const ship = await screen.findByRole('button', { name: 'Ship' });
      await waitFor(() => expect(ship).toBeEnabled());
      const asked = previews.length;
      await user.click(ship);

      expect(
        await screen.findByText(/^Lot LATE has 10 left on its shelf/),
      ).toBeInTheDocument();
      // Said under its line, at its field, not above the form (review 1).
      expect(screen.getByLabelText('Ship CALM-90')).toHaveAccessibleDescription(
        /^Lot LATE has 10 left on its shelf/,
      );
      expect(screen.getAllByRole('alert', { name: 'Error' })).toHaveLength(1);
      await expect.poll(() => previews.length).toBeGreaterThan(asked);
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: 'Choose lots' }),
        ).toHaveFocus(),
      );

      // As printed, each lot at what its shelf still holds.
      await user.click(screen.getByRole('button', { name: 'Choose lots' }));
      expect(screen.getByLabelText('Ship from lot EARLY, Shelf A')).toHaveValue(
        '20.0000',
      );
      expect(screen.getByLabelText('Ship from lot LATE, Shelf B')).toHaveValue(
        '10.0000',
      );
      await user.click(screen.getByRole('button', { name: 'Use these lots' }));
      expect(
        screen.getByRole('button', { name: 'Use the lots as printed' }),
      ).toBeInTheDocument();
    });

    it('prints a list from the place chosen, opens its PDF in the tab it opened, and follows the new print', async () => {
      const user = userEvent.setup();
      const { previews, placesRead } = serveFollowing();
      const printed: unknown[] = [];
      server.use(
        http.post('/api/v1/orders/order-1/pick-lists', async ({ request }) => {
          printed.push(await request.json());
          return HttpResponse.json(
            { pickList: { ...PRINT, id: 'pick-list-2', number: 2 } },
            { status: 201 },
          );
        }),
      );
      const tab = {
        opener: {} as unknown,
        document: { title: '' },
        location: { href: '' },
        close: vi.fn(),
      };
      const open = vi
        .spyOn(window, 'open')
        .mockReturnValue(tab as unknown as Window);
      const { onPrinted } = renderDialog(order);

      await screen.findByText(/^Lots as on Print 1/);
      const asked = previews.length;
      const read = placesRead.length;
      await user.click(screen.getByRole('button', { name: 'Print pick list' }));

      expect(open).toHaveBeenCalledWith('', '_blank');
      await expect.poll(() => printed).toEqual([{ fromLocationId: 'east' }]);
      await expect
        .poll(() => tab.location.href)
        .toMatch(/\/pick-lists\/pick-list-2\/pdf\?locale=en$/);
      await expect.poll(() => onPrinted.mock.calls.length).toBe(1);
      // Ship from's figures read again, for what the new print lists.
      await expect.poll(() => placesRead.length).toBeGreaterThan(read);
      await expect.poll(() => previews.length).toBeGreaterThan(asked);
      open.mockRestore();
    });

    // S17a, S20a: stock received since the print. The line is filled with
    // the print's 40 from Ship from's read, and a plain line says 10 more
    // can ship, print first; another quantity typed is said at its field
    // before Ship, the printed lots no longer shown under it, and Choose
    // lots opens with the plan's lots for it, as the preview takes them
    // (review 3).
    it('says before Ship that more can ship than the print lists, and that another quantity needs its lots, which open as the plan takes them', async () => {
      const user = userEvent.setup();
      const sent: { lines: { quantity: string; lots?: unknown[] }[] }[] = [];
      server.use(
        http.get('/api/v1/orders/order-1/shipments/places', () =>
          HttpResponse.json({
            places: [
              offered('east', 'East warehouse', [], 'site', [
                {
                  ...figures('l1', '60.0000', '50.0000', '0.0000', '10.0000'),
                  printed: '40.0000',
                  moreThanPrinted: '10.0000',
                },
              ]),
            ],
          }),
        ),
        http.post(
          '/api/v1/orders/order-1/shipments/preview',
          async ({ request }) => {
            const asked = (await request.json()) as {
              lines: { quantity: string }[];
            };
            // Earliest expiry first, as the server takes 30.
            const thirty = asked.lines[0].quantity === '30';
            return HttpResponse.json({
              lines: [
                {
                  lineId: 'l1',
                  sku: 'CALM-90',
                  quantity: asked.lines[0].quantity,
                  tracksLots: true,
                  lots: [
                    lot('EARLY', {
                      onHand: '20.0000',
                      ...(thirty && { take: '20.0000', taken: true }),
                    }),
                    lot('LATE', {
                      locationId: 'shelf-2',
                      locationName: 'Shelf B',
                      onHand: '30.0000',
                      ...(thirty && { take: '10.0000', taken: true }),
                    }),
                  ],
                  shortBy: null,
                  exceedsOutstanding: false,
                  asPrinted: asked.lines[0].quantity === '40.0000',
                  printed: [
                    printedLot('EARLY'),
                    printedLot('LATE', {
                      locationId: 'shelf-2',
                      locationName: 'Shelf B',
                      onHand: '30.0000',
                    }),
                  ],
                },
              ],
              pickList: PRINT,
            });
          },
        ),
        http.post('/api/v1/orders/order-1/shipments', async ({ request }) => {
          sent.push((await request.json()) as (typeof sent)[number]);
          return HttpResponse.json(
            { shipment: { id: 'shipment-1' } },
            { status: 201 },
          );
        }),
      );
      renderDialog({
        ...order,
        lines: [line('l1', 'CALM-90', '60.0000', true)],
      } as OrderDetail);

      const quantity = await screen.findByLabelText('Ship CALM-90');
      expect(quantity).toHaveValue('40.0000');
      const more = await screen.findByText(
        'Print 1 lists 40. 10 more can ship now: print the list again to pick them, or choose lots.',
      );
      // Plain, not amber: nothing is wrong.
      expect(more.closest('[role="alert"]')).toBeNull();

      // Fewer typed: said at its field before Ship, the line above gone.
      await user.clear(quantity);
      await user.type(quantity, '30');
      const otherQuantity =
        'Print 1 lists 40. For another quantity, choose the lots it leaves from.';
      await waitFor(() =>
        expect(quantity).toHaveAccessibleDescription(otherQuantity),
      );
      expect(
        screen.getAllByRole('alert').map((alert) => alert.textContent),
      ).toContain(otherQuantity);
      expect(screen.queryByText(/more can ship now/)).not.toBeInTheDocument();
      // The printed lots are not what ships: the line asks for its own.
      expect(screen.getByText('Choose lots for 30.')).toBeInTheDocument();
      expect(screen.queryByText(/^EARLY/)).not.toBeInTheDocument();

      // Choose lots opens with the plan's lots for 30, which settle it.
      await user.click(screen.getByRole('button', { name: 'Choose lots' }));
      expect(screen.getByLabelText('Ship from lot EARLY, Shelf A')).toHaveValue(
        '20.0000',
      );
      expect(screen.getByLabelText('Ship from lot LATE, Shelf B')).toHaveValue(
        '10.0000',
      );
      await user.click(screen.getByRole('button', { name: 'Use these lots' }));
      expect(screen.queryByText(otherQuantity)).not.toBeInTheDocument();
      expect(quantity).not.toHaveAccessibleDescription();

      await user.click(screen.getByRole('button', { name: 'Ship' }));
      await expect.poll(() => sent.length).toBe(1);
      expect(sent[0].lines[0]).toEqual({
        lineId: 'l1',
        quantity: '30',
        lots: [
          { lotId: 'lot-EARLY', locationId: 'shelf-1', quantity: '20.0000' },
          { lotId: 'lot-LATE', locationId: 'shelf-2', quantity: '10.0000' },
        ],
      });
    });
  });

  // #282's pick table, Found 6 of step 11: one lot on two shelves of a
  // site is two fields, each named with its shelf, so a screen reader
  // tells them apart.
  it('names each field of a lot on two shelves by its shelf', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/orders/order-1/shipments/places', () =>
        HttpResponse.json({
          places: [
            offered('main', 'Main warehouse', [], 'site', [
              figures('l1', '25.0000', '25.0000'),
            ]),
          ],
        }),
      ),
      http.post('/api/v1/orders/order-1/shipments/preview', () =>
        HttpResponse.json({
          lines: [
            {
              lineId: 'l1',
              sku: 'FOCUS-60CT',
              quantity: '25.0000',
              tracksLots: true,
              lots: [
                lot('F-2609', {
                  take: '10.0000',
                  taken: true,
                  locationId: 'shelf-a',
                  locationName: 'Shelf 1-A',
                }),
                lot('F-2609', {
                  take: '10.0000',
                  taken: true,
                  locationId: 'shelf-b',
                  locationName: 'Shelf 1-B',
                }),
              ],
              shortBy: '5.0000',
              exceedsOutstanding: false,
              printed: [],
            },
          ],
          pickList: null,
        }),
      ),
    );
    renderDialog({
      ...ORDER,
      lines: [line('l1', 'FOCUS-60CT', '25.0000', true)],
    } as OrderDetail);

    await user.click(
      await screen.findByRole('button', { name: 'Choose lots' }),
    );
    expect(
      screen.getByLabelText('Ship from lot F-2609, Shelf 1-A'),
    ).toHaveValue('10.0000');
    expect(
      screen.getByLabelText('Ship from lot F-2609, Shelf 1-B'),
    ).toHaveValue('10.0000');
  });

  // ADR-097, R14 (S30b): the organization's choice that Ship needs a pick
  // list, as the board "Orders v6" draws the dialog. The dialog reads the
  // read's flags and compares nothing itself.
  describe('where the shipment may differ from its list (R15)', () => {
    const PRINT: PickList = {
      id: 'pick-list-1',
      number: 1,
      printedAt: '2026-12-03T18:42:00.000Z',
      locationId: 'main',
      locationName: 'Main warehouse',
      locationPath: [],
    };
    const order = {
      ...ORDER,
      pickList: PRINT,
      lines: [
        line('l1', 'CALM-90', '20.0000', true),
        line('l2', 'SCOOP', '6.0000'),
      ],
    } as OrderDetail;

    /**
     * Main warehouse, where Print 1 lists 20 of CALM-90 and covers SCOOP
     * as `scoop` says; the preview's flag for CALM-90's quantity; and
     * Ship, answered by `ship`.
     */
    function serve({
      needsList = false,
      scoop = true,
      ship = () =>
        HttpResponse.json({ shipment: { id: 'shipment-1' } }, { status: 201 }),
    }: {
      needsList?: boolean;
      scoop?: boolean;
      ship?: () => Response;
    } = {}) {
      const sent: { differsReason?: string; lines: unknown[] }[] = [];
      server.use(
        http.get('/api/v1/orders/order-1/shipments/places', () =>
          HttpResponse.json({
            places: [
              offered('main', 'Main warehouse', [], 'site', [
                {
                  ...figures('l1', '20.0000', '20.0000'),
                  printed: '20.0000',
                  moreThanPrinted: '0.0000',
                  covered: true,
                },
                { ...figures('l2', '6.0000', '6.0000'), covered: scoop },
              ]),
            ],
            minDaysLeft: null,
            shipNeedsPickList: needsList,
          }),
        ),
        http.post(
          '/api/v1/orders/order-1/shipments/preview',
          async ({ request }) => {
            const asked = (await request.json()) as {
              lines: { lineId: string; quantity: string }[];
            };
            const calm = asked.lines.find((each) => each.lineId === 'l1');
            return HttpResponse.json({
              lines: [
                ...(calm
                  ? [
                      {
                        lineId: 'l1',
                        sku: 'CALM-90',
                        quantity: calm.quantity,
                        tracksLots: true,
                        lots: [
                          lot('EARLY', {
                            onHand: '20.0000',
                            take: calm.quantity,
                            taken: true,
                          }),
                        ],
                        shortBy: null,
                        exceedsOutstanding: false,
                        printed: [printedLot('EARLY')],
                        asPrinted: Number(calm.quantity) === 20,
                      },
                    ]
                  : []),
              ],
              pickList: PRINT,
              minDaysLeft: null,
            });
          },
        ),
        http.post('/api/v1/orders/order-1/shipments', async ({ request }) => {
          sent.push((await request.json()) as (typeof sent)[number]);
          return ship();
        }),
      );
      return sent;
    }

    const why = /^Why it differs from Print 1/;

    it('asks why only where it may differ: not as printed, but for another quantity, lots chosen by hand, or a line the list does not cover', async () => {
      serve();
      const user = userEvent.setup();
      renderDialog(order);

      const ship = await screen.findByRole('button', { name: 'Ship' });
      await waitFor(() => expect(ship).toBeEnabled());
      expect(screen.queryByLabelText(why)).not.toBeInTheDocument();

      // Another quantity than the print's, by the preview's own flag.
      const calm = screen.getByLabelText('Ship CALM-90');
      await user.clear(calm);
      await user.type(calm, '15');
      expect(await screen.findByLabelText(why)).toBeInTheDocument();
      expect(
        screen.getByText(
          'Optional. Kept on the shipment, beside what differs.',
        ),
      ).toBeInTheDocument();
      await user.clear(calm);
      await user.type(calm, '20');
      await waitFor(() =>
        expect(screen.queryByLabelText(why)).not.toBeInTheDocument(),
      );

      // Lots chosen by hand, as printed or not: the server decides.
      await user.click(
        await screen.findByRole('button', { name: 'Choose lots' }),
      );
      await user.click(screen.getByRole('button', { name: 'Use these lots' }));
      expect(screen.getByLabelText(why)).toBeInTheDocument();
    });

    it('asks why for a line the list does not cover, while no list is needed', async () => {
      serve({ scoop: false });
      renderDialog(order);
      expect(await screen.findByLabelText(why)).toBeInTheDocument();
    });

    it('does not ask why for a line Ship refuses while a list is needed (R14)', async () => {
      serve({ needsList: true, scoop: false });
      renderDialog(order);

      expect(
        await screen.findByText(/^Item SCOOP is not on Print 1/),
      ).toBeInTheDocument();
      expect(screen.queryByLabelText(why)).not.toBeInTheDocument();
    });

    it('says the refusal for a missing reason at Why it differs, with the focus there, and sends the reason typed', async () => {
      let refused = false;
      const sent = serve({
        needsList: true,
        ship: () => {
          if (!refused) {
            refused = true;
            return HttpResponse.json(
              {
                statusCode: 409,
                message: 'Say why this shipment differs from Print 1.',
                requestId: 'test-request',
                code: 'pick_list_reason_needed',
              },
              { status: 409 },
            );
          }
          return HttpResponse.json(
            { shipment: { id: 'shipment-1' } },
            { status: 201 },
          );
        },
      });
      const user = userEvent.setup();
      const { onShipped } = renderDialog(order);

      const ship = await screen.findByRole('button', { name: 'Ship' });
      await waitFor(() => expect(ship).toBeEnabled());
      await user.click(ship);

      const field = await screen.findByLabelText(why);
      await waitFor(() => expect(field).toHaveFocus());
      expect(field).toHaveAttribute('aria-invalid', 'true');
      expect(field).toHaveAccessibleDescription(
        'Say why this shipment differs from Print 1.',
      );
      // Said once, at its field.
      expect(
        screen.getAllByText('Say why this shipment differs from Print 1.'),
      ).toHaveLength(1);
      expect(sent[0]).not.toHaveProperty('differsReason');

      await user.type(field, 'Two of SCOOP came from B1.');
      await user.click(ship);
      await expect.poll(() => sent.length).toBe(2);
      expect(sent[1].differsReason).toBe('Two of SCOOP came from B1.');
      await waitFor(() =>
        expect(onShipped.mock.calls[0]?.[0]).toBe('shipment-1'),
      );
    });
  });

  describe('where Ship needs a pick list', () => {
    const order = {
      ...ORDER,
      lines: [
        line('l1', 'FOCUS-60CT', '25.0000'),
        line('l2', 'SCOOP', '6.0000'),
      ],
    } as OrderDetail;

    /** Ship from's read at Main warehouse, its flag and each line's cover. */
    function serve(
      needsList: boolean,
      covered: () => Partial<Record<'l1' | 'l2', boolean>>,
    ) {
      const sent: { lines: { lineId: string }[] }[] = [];
      server.use(
        http.get('/api/v1/orders/order-1/shipments/places', () => {
          const cover = covered();
          return HttpResponse.json({
            places: [
              offered('main', 'Main warehouse', [], 'site', [
                {
                  ...figures('l1', '25.0000', '25.0000'),
                  ...(cover.l1 !== undefined ? { covered: cover.l1 } : {}),
                },
                {
                  ...figures('l2', '6.0000', '6.0000'),
                  ...(cover.l2 !== undefined ? { covered: cover.l2 } : {}),
                },
              ]),
            ],
            minDaysLeft: null,
            shipNeedsPickList: needsList,
          });
        }),
        http.post('/api/v1/orders/order-1/shipments/preview', () =>
          HttpResponse.json({ lines: [], pickList: null }),
        ),
        http.post('/api/v1/orders/order-1/shipments', async ({ request }) => {
          sent.push((await request.json()) as (typeof sent)[number]);
          return HttpResponse.json(
            { shipment: { id: 'shipment-1' } },
            { status: 201 },
          );
        }),
      );
      return sent;
    }

    it('with the flag off, needs no list: Print pick list stays a quiet button and Ship is on', async () => {
      serve(false, () => ({}));
      renderDialog(order);

      expect(
        await screen.findByRole('combobox', { name: /Ship from/ }),
      ).toHaveFocus();
      expect(
        screen.queryByText(/ships from a printed pick list/),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Print pick list' }),
      ).not.toHaveClass('MuiButton-contained');
      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Ship' })).toBeEnabled(),
      );
    });

    it('with no list from the place chosen, says so, Print pick list is the main button with the focus and Ship is off; printed, Ship is on', async () => {
      let printedYet = false;
      serve(true, () => (printedYet ? { l1: true, l2: true } : {}));
      server.use(
        http.post('/api/v1/orders/order-1/pick-lists', () => {
          printedYet = true;
          return HttpResponse.json(
            {
              pickList: {
                id: 'pick-list-1',
                number: 1,
                printedAt: '2026-12-03T18:42:00.000Z',
                locationId: 'main',
                locationName: 'Main warehouse',
                locationPath: [],
              },
            },
            { status: 201 },
          );
        }),
      );
      const open = vi.spyOn(window, 'open').mockReturnValue({
        opener: {},
        document: { title: '' },
        location: { href: '' },
        close: vi.fn(),
      } as unknown as Window);
      const user = userEvent.setup();
      renderDialog(order);

      expect(
        await screen.findByText(
          'This organization ships from a printed pick list. Print one for Main warehouse first.',
        ),
      ).toBeInTheDocument();
      const print = screen.getByRole('button', { name: 'Print pick list' });
      expect(print).toHaveClass('MuiButton-contained');
      expect(print).toHaveFocus();
      const ship = screen.getByRole('button', { name: 'Ship' });
      expect(ship).toBeDisabled();

      await user.click(print);
      await waitFor(() => expect(ship).toBeEnabled());
      expect(
        screen.queryByText(/ships from a printed pick list/),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Print pick list' }),
      ).not.toHaveClass('MuiButton-contained');
      open.mockRestore();
    });

    it('names a line the list does not cover in amber, Ship off while it has a quantity; cleared, the other line ships', async () => {
      const sent = serve(true, () => ({ l1: true, l2: false }));
      const user = userEvent.setup();
      renderDialog({
        ...order,
        pickList: {
          id: 'pick-list-1',
          number: 1,
          printedAt: '2026-12-03T18:42:00.000Z',
          locationId: 'main',
          locationName: 'Main warehouse',
          locationPath: [],
        },
      } as OrderDetail);

      const offList =
        'Item SCOOP is not on Print 1. Print the list again, or clear its quantity to ship the other lines now.';
      expect(await screen.findByText(offList)).toBeInTheDocument();
      expect(
        screen.queryByText(/ships from a printed pick list/),
      ).not.toBeInTheDocument();
      const ship = screen.getByRole('button', { name: 'Ship' });
      expect(ship).toBeDisabled();

      await user.clear(screen.getByLabelText('Ship SCOOP'));
      expect(screen.queryByText(offList)).not.toBeInTheDocument();
      await waitFor(() => expect(ship).toBeEnabled());
      await user.click(ship);

      await expect.poll(() => sent.length).toBe(1);
      expect(sent[0].lines).toEqual([
        expect.objectContaining({ lineId: 'l1' }),
      ]);
    });
  });

  describe('the names signed on the list (R16)', () => {
    const order = {
      ...ORDER,
      lines: [
        line('l1', 'FOCUS-60CT', '25.0000'),
        line('l2', 'SCOOP', '6.0000'),
      ],
    } as OrderDetail;

    /**
     * Ship from's read at Main warehouse, where the latest list covers
     * both lines, or none was printed; which names the organization
     * requires; and Ship, answered by `ship`.
     */
    function serve({
      listed = true,
      pickedByRequired = false,
      checkedByRequired = false,
      ship = () =>
        HttpResponse.json({ shipment: { id: 'shipment-1' } }, { status: 201 }),
    }: {
      listed?: boolean;
      pickedByRequired?: boolean;
      checkedByRequired?: boolean;
      ship?: () => Response;
    } = {}) {
      const sent: { pickedBy?: string; checkedBy?: string }[] = [];
      server.use(
        http.get('/api/v1/orders/order-1/shipments/places', () =>
          HttpResponse.json({
            places: [
              offered('main', 'Main warehouse', [], 'site', [
                {
                  ...figures('l1', '25.0000', '25.0000'),
                  ...(listed ? { covered: true } : {}),
                },
                {
                  ...figures('l2', '6.0000', '6.0000'),
                  ...(listed ? { covered: true } : {}),
                },
              ]),
            ],
            minDaysLeft: null,
            shipNeedsPickList: pickedByRequired,
            pickedByRequired,
            checkedByRequired,
          }),
        ),
        http.post('/api/v1/orders/order-1/shipments/preview', () =>
          HttpResponse.json({ lines: [], pickList: null }),
        ),
        http.post('/api/v1/orders/order-1/shipments', async ({ request }) => {
          sent.push((await request.json()) as (typeof sent)[number]);
          return ship();
        }),
      );
      return sent;
    }

    it('shows the two fields only where Ship follows a list, each empty, (optional) beside each the organization lets be empty', async () => {
      serve();
      renderDialog(order);

      expect(
        await screen.findByRole('heading', {
          name: 'From the signed pick list',
        }),
      ).toBeInTheDocument();
      expect(screen.getByLabelText('Picked by (optional)')).toHaveValue('');
      expect(screen.getByLabelText('Checked by (optional)')).toHaveValue('');
    });

    it('writes (optional) by the read’s flags: none with both names required', async () => {
      serve({ pickedByRequired: true, checkedByRequired: true });
      renderDialog(order);

      expect(await screen.findByLabelText('Picked by')).toHaveValue('');
      expect(screen.getByLabelText('Checked by')).toHaveValue('');
      expect(screen.queryByText(/\(optional\)/)).not.toBeInTheDocument();
    });

    it('shows neither field where Ship follows no list, and sends no names', async () => {
      const sent = serve({ listed: false });
      const user = userEvent.setup();
      renderDialog(order);

      const ship = await screen.findByRole('button', { name: 'Ship' });
      await waitFor(() => expect(ship).toBeEnabled());
      expect(
        screen.queryByRole('heading', { name: 'From the signed pick list' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/Picked by/)).not.toBeInTheDocument();

      await user.click(ship);
      await expect.poll(() => sent.length).toBe(1);
      expect(sent[0]).not.toHaveProperty('pickedBy');
      expect(sent[0]).not.toHaveProperty('checkedBy');
    });

    it('fills in the signed-in person’s own name with the button beside each, and sends both names', async () => {
      const sent = serve();
      const user = userEvent.setup();
      const { onShipped } = renderDialog(order);

      const picked = await screen.findByLabelText('Picked by (optional)');
      const checked = screen.getByLabelText('Checked by (optional)');
      await user.click(
        screen.getByRole('button', {
          name: 'Use my name, Dana Lee, as Checked by',
        }),
      );
      expect(checked).toHaveValue('Dana Lee');
      expect(picked).toHaveValue('');
      await user.click(
        screen.getByRole('button', {
          name: 'Use my name, Dana Lee, as Picked by',
        }),
      );
      expect(picked).toHaveValue('Dana Lee');
      await user.clear(picked);
      await user.type(picked, ' Sam Wu ');

      const ship = screen.getByRole('button', { name: 'Ship' });
      await waitFor(() => expect(ship).toBeEnabled());
      await user.click(ship);
      await expect.poll(() => sent.length).toBe(1);
      expect(sent[0]).toMatchObject({
        pickedBy: 'Sam Wu',
        checkedBy: 'Dana Lee',
      });
      await waitFor(() =>
        expect(onShipped.mock.calls[0]?.[0]).toBe('shipment-1'),
      );
    });

    it('says a refused name under its field, with the focus there, the dialog staying', async () => {
      const message = 'Enter who picked this shipment, as signed on the list.';
      serve({
        pickedByRequired: true,
        ship: () =>
          HttpResponse.json(
            {
              statusCode: 409,
              message,
              requestId: 'test-request',
              code: 'picked_by_needed',
            },
            { status: 409 },
          ),
      });
      const user = userEvent.setup();
      const { onShipped } = renderDialog(order);

      const ship = await screen.findByRole('button', { name: 'Ship' });
      await waitFor(() => expect(ship).toBeEnabled());
      await user.click(ship);

      const picked = screen.getByLabelText('Picked by');
      await waitFor(() => expect(picked).toHaveFocus());
      expect(picked).toHaveAttribute('aria-invalid', 'true');
      expect(picked).toHaveAccessibleDescription(message);
      // Said once, at its field.
      expect(screen.getAllByText(message)).toHaveLength(1);
      expect(onShipped).not.toHaveBeenCalled();
    });
  });
});
