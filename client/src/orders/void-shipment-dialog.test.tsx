import { render, screen, within } from '@testing-library/react';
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
  reportedSale: false,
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

  /**
   * A reported sale's void cancels it, even once closed (the server's
   * `shipment-voids.service.ts`), so the reopen line never shows beside
   * its warning (review 5).
   */
  it('says nothing of reopening on a closed reported sale, only that it is cancelled', () => {
    render(
      <VoidShipmentDialog
        open
        orderId="order-1"
        shipment={SHIPMENT}
        orderClosed
        reportedFrom={{
          lentRecordId: 'record-3',
          number: 'CSG-000003',
          kind: 'consignment',
        }}
        storeName="Kerrisdale Natural Health"
        onClose={() => undefined}
        onVoided={() => undefined}
      />,
    );

    expect(screen.getByText(/this sale is cancelled/)).toBeInTheDocument();
    expect(screen.queryByText(/Voiding reopens it/)).not.toBeInTheDocument();
  });

  /**
   * The warning says what this void does (ADR-099, amended, R5; CS14a): an
   * ordinary shipment's order can ship again, a reported sale's is cancelled
   * and its report undone on its record, no goods moving (㉜).
   */
  it("warns that an ordinary shipment's order can ship again", () => {
    render(
      <VoidShipmentDialog
        open
        orderId="order-1"
        shipment={SHIPMENT}
        orderClosed={false}
        onClose={() => undefined}
        onVoided={() => undefined}
      />,
    );

    expect(screen.getByText(/the order can ship again/)).toBeInTheDocument();
    expect(
      screen.queryByText(/this sale is cancelled/),
    ).not.toBeInTheDocument();
  });

  it('warns that a reported sale is undone on the record and cancelled, no goods moving, with a wrong report’s causes under Why, and never that the order can ship again', () => {
    render(
      <VoidShipmentDialog
        open
        orderId="order-1"
        shipment={SHIPMENT}
        orderClosed={false}
        reportedFrom={{
          lentRecordId: 'record-3',
          number: 'CSG-000003',
          kind: 'consignment',
        }}
        storeName="Kerrisdale Natural Health"
        onClose={() => undefined}
        onVoided={() => undefined}
      />,
    );

    const warning = screen.getByText(/^Only for a report that was wrong/);
    expect(warning).toHaveTextContent(
      'Only for a report that was wrong. Voiding undoes it on CSG-000003: Sold goes down, the goods count as still with Kerrisdale Natural Health, and this sale is cancelled. No goods move. If the store sent goods back, take a return instead.',
    );
    // The record's number kept whole, never broken at its hyphen (review 54).
    expect(within(warning).getByText('CSG-000003')).toHaveStyle({
      whiteSpace: 'nowrap',
    });
    // Its hint under Why names a wrong report's causes (review 46, ㉝).
    expect(screen.getByLabelText(/Why/)).toHaveAccessibleDescription(
      'The store counted wrong, the report was typed twice, or it was typed on the wrong record.',
    );
    expect(screen.queryByText(/can ship again/)).not.toBeInTheDocument();
  });

  it('warns of a sale a loan’s partner bought in its own words, naming the partner, never “the store” (CQ6a)', () => {
    render(
      <VoidShipmentDialog
        open
        orderId="order-1"
        shipment={SHIPMENT}
        orderClosed={false}
        reportedFrom={{
          lentRecordId: 'record-4',
          number: 'LN-000004',
          kind: 'loan',
        }}
        storeName="Kerrisdale Natural Health"
        onClose={() => undefined}
        onVoided={() => undefined}
      />,
    );

    const warning = screen.getByText(/^Only for a report that was wrong/);
    expect(warning).toHaveTextContent(
      'Only for a report that was wrong. Voiding undoes it on LN-000004: Sold goes down, the goods count as still with Kerrisdale Natural Health, and this sale is cancelled. No goods move. If Kerrisdale Natural Health sent goods back, take a return instead.',
    );
    // The record's number kept whole, never broken at its hyphen (review 54).
    expect(within(warning).getByText('LN-000004')).toHaveStyle({
      whiteSpace: 'nowrap',
    });
    expect(screen.getByLabelText(/Why/)).toHaveAccessibleDescription(
      'The holder counted wrong, the report was typed twice, or it was typed on the wrong record.',
    );
    expect(screen.queryByText(/the store/)).not.toBeInTheDocument();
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
