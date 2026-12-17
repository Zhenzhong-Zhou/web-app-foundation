import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import type { Shipment } from '../api/types.gen';
import { renderWithAuth } from '../test/render-with-auth';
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
  pickedBy: null,
  checkedBy: null,
  pickList: null,
  reportedSale: false,
  items: [],
};

/** As one that followed Print 1, with its names, as its read gives it. */
function signed(required: { pickedBy: boolean; checkedBy: boolean }): Shipment {
  return {
    ...SHIPMENT,
    pickedBy: 'Sam Wu',
    checkedBy: 'Dana Lee',
    pickList: {
      id: 'pick-list-1',
      number: 1,
      printedAt: '2026-09-24T16:00:00.000Z',
      asPrinted: true,
      differences: [],
      differsReason: null,
      pickedByRequired: required.pickedBy,
      checkedByRequired: required.checkedBy,
    },
  };
}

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
          ...SHIPMENT,
          carrier: null,
          trackingNumber: '1Z999',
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
    // The shipment as the server answered, for the tab to show.
    expect(onSaved).toHaveBeenCalledWith({
      ...SHIPMENT,
      carrier: null,
      trackingNumber: '1Z999',
    });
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

  /**
   * The names signed on the list, corrected (ADR-097, R16): offered only
   * for a shipment that followed one, "(optional)" by the switches as the
   * read gives them, and a refusal said under its field.
   */
  it('offers no names for a shipment that followed no list, and sends none', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.patch(URL, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ shipment: { id: 'ship-1' } });
      }),
    );
    render(
      <EditShipmentDialog
        open
        orderId="order-1"
        shipment={SHIPMENT}
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );

    expect(screen.queryByLabelText(/Picked by/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ carrier: 'UPS', trackingNumber: '' });
  });

  it('corrects a name on a shipment that followed a list, and says a refusal under its field', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    const onSaved = vi.fn();
    const same = 'Checked by must be a different person from Picked by.';
    server.use(
      http.patch(URL, async ({ request }) => {
        sent.push(await request.json());
        return sent.length === 1
          ? HttpResponse.json(
              {
                statusCode: 409,
                message: same,
                code: 'checked_by_same_person',
              },
              { status: 409 },
            )
          : HttpResponse.json({ id: 'ship-1', checkedBy: 'Lee Chan' });
      }),
    );
    render(
      <EditShipmentDialog
        open
        orderId="order-1"
        shipment={signed({ pickedBy: true, checkedBy: true })}
        onClose={() => undefined}
        onSaved={onSaved}
      />,
    );

    // Both required: neither says "(optional)".
    const picked = screen.getByLabelText('Picked by');
    const checked = screen.getByLabelText('Checked by');
    expect(picked).toHaveValue('Sam Wu');
    expect(checked).toHaveValue('Dana Lee');

    await user.clear(checked);
    await user.type(checked, 'sam wu');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await expect.poll(() => checked).toHaveAccessibleDescription(same);
    expect(checked).toHaveFocus();
    expect(sent[0]).toEqual({
      carrier: 'UPS',
      trackingNumber: '',
      pickedBy: 'Sam Wu',
      checkedBy: 'sam wu',
    });

    await user.clear(checked);
    await user.type(checked, ' Lee Chan ');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await expect.poll(() => onSaved.mock.calls.length).toBe(1);
    expect(sent[1]).toMatchObject({ checkedBy: 'Lee Chan' });
    // The shipment as the server answered, its names as it kept them.
    expect(onSaved).toHaveBeenCalledWith({
      id: 'ship-1',
      checkedBy: 'Lee Chan',
    });
  });

  // Use my name, as Ship offers it (review 6).
  it('fills in the signed-in person’s own name with Use my name', async () => {
    const user = userEvent.setup();
    renderWithAuth(
      <EditShipmentDialog
        open
        orderId="order-1"
        shipment={signed({ pickedBy: true, checkedBy: true })}
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
      { user: { name: 'Lee Chan' } },
    );

    expect(
      screen.getAllByRole('button', { name: /^Use my name/ }),
    ).toHaveLength(2);
    await user.click(
      screen.getByRole('button', {
        name: 'Use my name, Lee Chan, as Checked by',
      }),
    );
    expect(screen.getByLabelText('Checked by')).toHaveValue('Lee Chan');
    expect(screen.getByLabelText('Picked by')).toHaveValue('Sam Wu');
  });

  it('writes (optional) beside a name the organization lets be empty', () => {
    render(
      <EditShipmentDialog
        open
        orderId="order-1"
        shipment={signed({ pickedBy: true, checkedBy: false })}
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
    );
    expect(screen.getByLabelText('Picked by')).toBeInTheDocument();
    expect(screen.getByLabelText('Checked by (optional)')).toBeInTheDocument();
  });
});
