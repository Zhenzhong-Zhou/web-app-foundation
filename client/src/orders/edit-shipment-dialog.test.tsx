import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import type { Shipment } from '../api/types.gen';
import { server } from '../test/setup';
import { EditShipmentDialog } from './edit-shipment-dialog';

const SHIPMENT: Shipment = {
  id: 'ship-1',
  fromLocationId: 'loc-shelf',
  carrier: 'UPS',
  trackingNumber: null,
  note: null,
  createdAt: '2026-09-24T17:00:00.000Z',
  voidedAt: null,
  voidReason: null,
  shippedByName: 'Dana Lee',
  pickList: null,
  items: [],
};

const URL = '/api/v1/orders/order-1/shipments/ship-1';

describe('EditShipmentDialog', () => {
  /**
   * The carrier and tracking number after Ship (ADR-097, S15a): both sent,
   * an emptied one as empty so the server clears it, and what the packing
   * slip now reads handed back to the list.
   */
  it('starts from the shipment, sends both, an emptied one to clear it, and hands back what was saved', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    const onSaved = vi.fn();
    const onClose = vi.fn();

    server.use(
      http.patch(URL, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({
          shipment: { id: 'ship-1', carrier: null, trackingNumber: '1Z999' },
        });
      }),
    );

    render(
      <EditShipmentDialog
        open
        orderId="order-1"
        shipment={SHIPMENT}
        onClose={onClose}
        onSaved={onSaved}
      />,
    );

    const carrier = screen.getByLabelText('Carrier');
    expect(carrier).toHaveValue('UPS');
    expect(screen.getByLabelText('Tracking number')).toHaveValue('');

    await user.clear(carrier);
    await user.type(screen.getByLabelText('Tracking number'), ' 1Z999 ');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ carrier: '', trackingNumber: '1Z999' });
    await expect.poll(() => onSaved.mock.calls.length).toBe(1);
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ carrier: null, trackingNumber: '1Z999' }),
    );
    expect(onClose).toHaveBeenCalled();
  });

  it('says why a voided shipment is refused, and stays open', async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    const onClose = vi.fn();
    const why =
      'That shipment has been voided, so its details stay as they were. Give the carrier and tracking number on a shipment that stands.';

    server.use(
      http.patch(URL, () =>
        HttpResponse.json({ statusCode: 409, message: why }, { status: 409 }),
      ),
    );

    render(
      <EditShipmentDialog
        open
        orderId="order-1"
        shipment={SHIPMENT}
        onClose={onClose}
        onSaved={onSaved}
      />,
    );

    await user.type(screen.getByLabelText('Tracking number'), '1Z999');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(await screen.findByText(why)).toBeVisible();
    expect(onSaved).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });
});
