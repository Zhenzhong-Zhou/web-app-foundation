import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Shipment } from '../api/types.gen';
import { setOrganizationTimeZone } from '../lib/time-zone';
import { server } from '../test/setup';
import { VoidShipmentDialog } from './void-shipment-dialog';

const SHIPMENT: Shipment = {
  id: 'ship-1',
  fromLocationId: 'loc-shelf',
  carrier: 'UPS',
  trackingNumber: '1Z999',
  note: null,
  createdAt: '2026-09-24T17:00:00.000Z',
  voidedAt: null,
  voidReason: null,
  shippedByName: 'Dana Lee',
  pickedBy: null,
  checkedBy: null,
  pickList: null,
  items: [],
};

describe('VoidShipmentDialog', () => {
  it('sends the reason to the void route and reports back', async () => {
    const user = userEvent.setup();
    const sent: { reason: string }[] = [];
    const onVoided = vi.fn();

    server.use(
      http.post(
        '/api/v1/orders/order-1/shipments/ship-1/void',
        async ({ request }) => {
          sent.push((await request.json()) as { reason: string });
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );

    render(
      <VoidShipmentDialog
        open
        orderId="order-1"
        shipment={SHIPMENT}
        orderClosed={false}
        onClose={() => undefined}
        onVoided={onVoided}
      />,
    );

    await user.type(screen.getByLabelText(/Why/), 'Customer cancelled');
    await user.click(screen.getByRole('button', { name: 'Void shipment' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ reason: 'Customer cancelled' });
    await expect.poll(() => onVoided.mock.calls.length).toBe(1);
  });

  /**
   * Voiding a closed order's shipment reopens the order (ADR-046), so the
   * dialog says so before it happens — and says nothing about it on an order
   * that is still open.
   */
  it('warns that voiding reopens a closed order', () => {
    const { rerender } = render(
      <VoidShipmentDialog
        open
        orderId="order-1"
        shipment={SHIPMENT}
        orderClosed
        onClose={() => undefined}
        onVoided={() => undefined}
      />,
    );

    expect(screen.getByText(/Voiding reopens it/)).toBeInTheDocument();

    rerender(
      <VoidShipmentDialog
        open
        orderId="order-1"
        shipment={SHIPMENT}
        orderClosed={false}
        onClose={() => undefined}
        onVoided={() => undefined}
      />,
    );

    expect(screen.queryByText(/Voiding reopens it/)).not.toBeInTheDocument();
  });

  describe('in Vancouver', () => {
    afterEach(() => setOrganizationTimeZone(null));

    it("names the shipment's day as the Shipments tab heads it (ADR-072)", () => {
      setOrganizationTimeZone('America/Vancouver');
      render(
        <VoidShipmentDialog
          open
          orderId="order-1"
          // 5:30 pm on 16 October in Vancouver, already the 17th in Tokyo,
          // where the tests run, and in UTC.
          shipment={{ ...SHIPMENT, createdAt: '2026-10-17T00:30:00.000Z' }}
          orderClosed={false}
          onClose={() => undefined}
          onVoided={() => undefined}
        />,
      );

      expect(screen.getByText(/^Recorded Oct 16, 2026/)).toBeVisible();
    });
  });
});
