import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type {
  Location,
  OrderDetail,
  OrderLine,
  PickList,
  PrintedLot,
  ShipFromPlace,
  ShipmentPlanLot,
} from '../api/types.gen';
import { orderLine } from '../test/factories';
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
) {
  return { lineId, outstanding, canShip, heldForOthers, notHere, expired };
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
    ...over,
  };
}

function renderDialog(order: OrderDetail, locations: Location[] = []) {
  const onShipped = vi.fn();
  const onPrinted = vi.fn();
  render(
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
          { shipment: { id: 'shipment-1' } },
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
    await expect.poll(() => onShipped.mock.calls).toEqual([['shipment-1']]);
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
      '338 of Item FOCUS-60CT can ship now. 162 is held for other orders. 38 here have expired. The rest stays on the order for a later shipment.',
    );
    expect(
      screen.getByText(
        '1 other place holds nothing this order still has to ship, so it is not listed.',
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
      'Shelf 1-A holds 200 of the 338. Choose Main warehouse to take the rest from Shelf 1-B. 38 here have expired.',
      'Shelf 1-A holds 0 of the 6. Choose Main warehouse to take the rest from Shelf 1-B.',
    ]);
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
          { shipment: { id: 'shipment-1' } },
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
          { shipment: { id: 'shipment-1' } },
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
    // Focus on the table's first quantity; the expired lot has none.
    expect(screen.getByLabelText('Ship from lot CALM-2609')).toHaveFocus();
    expect(
      screen.queryByLabelText('Ship from lot CALM-2410'),
    ).not.toBeInTheDocument();
    expect(
      screen.getAllByRole('alert').map((alert) => alert.textContent),
    ).toContain(
      'CALM-2410 has expired, so it cannot ship or go into a run. Write it off on Inventory with Correct the count, or send it back to its supplier.',
    );
    expect(screen.getByRole('columnheader', { name: 'Shelf' })).toBeVisible();

    await user.clear(screen.getByLabelText('Ship from lot CALM-2609'));
    await user.type(screen.getByLabelText('Ship from lot CALM-2609'), '50');
    await user.click(screen.getByRole('button', { name: 'Use these lots' }));
    expect(screen.getByRole('button', { name: 'Choose lots' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Ship' }));
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].lines[0].lots).toEqual([
      { lotId: 'lot-CALM-2609', locationId: 'shelf-3', quantity: '50' },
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
      server.use(
        http.get('/api/v1/orders/order-1/shipments/places', () =>
          HttpResponse.json({
            places: [
              offered('main', 'Main warehouse', [], 'site', [
                figures('l1', '40.0000', '40.0000'),
              ]),
              offered('east', 'East warehouse', [], 'site', [
                figures('l1', '40.0000', '30.0000', '0.0000', '10.0000'),
              ]),
            ],
          }),
        ),
        http.post(
          '/api/v1/orders/order-1/shipments/preview',
          async ({ request }) => {
            const asked = (await request.json()) as { fromLocationId: string };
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
      return { sent, previews };
    }

    it('starts at the print’s place, takes its lots as printed, names a lot short on its shelf, and shows the picking note', async () => {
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
        'LATE now has 10 on Shelf B, where the list says 20: 10 short. Choose lots for Item CALM-90, or print the list again.',
      );

      // Sent with no lots: the server takes the print's.
      const ship = screen.getByRole('button', { name: 'Ship' });
      await waitFor(() => expect(ship).toBeEnabled());
      await user.click(ship);
      await expect.poll(() => sent.length).toBe(1);
      expect(sent[0]).toMatchObject({
        fromLocationId: 'east',
        lines: [{ lineId: 'l1', quantity: '30.0000' }],
      });
      expect(sent[0].lines[0]).not.toHaveProperty('lots');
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
      await expect.poll(() => previews.length).toBeGreaterThan(asked);
      await waitFor(() =>
        expect(
          screen.getByRole('button', { name: 'Choose lots' }),
        ).toHaveFocus(),
      );

      // As printed, each lot at what its shelf still holds.
      await user.click(screen.getByRole('button', { name: 'Choose lots' }));
      expect(screen.getByLabelText('Ship from lot EARLY')).toHaveValue(
        '20.0000',
      );
      expect(screen.getByLabelText('Ship from lot LATE')).toHaveValue(
        '10.0000',
      );
      await user.click(screen.getByRole('button', { name: 'Use these lots' }));
      expect(
        screen.getByRole('button', { name: 'Use the lots as printed' }),
      ).toBeInTheDocument();
    });

    it('prints a list from the place chosen, opens its PDF in the tab it opened, and follows the new print', async () => {
      const user = userEvent.setup();
      const { previews } = serveFollowing();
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
      await user.click(screen.getByRole('button', { name: 'Print pick list' }));

      expect(open).toHaveBeenCalledWith('', '_blank');
      await expect.poll(() => printed).toEqual([{ fromLocationId: 'east' }]);
      await expect
        .poll(() => tab.location.href)
        .toMatch(/\/pick-lists\/pick-list-2\/pdf\?locale=en$/);
      await expect.poll(() => onPrinted.mock.calls.length).toBe(1);
      await expect.poll(() => previews.length).toBeGreaterThan(asked);
      open.mockRestore();
    });
  });
});
