import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import type { Partner } from '../api/types.gen';
import { server } from '../test/setup';
import { EditPartnerDialog } from './edit-partner-dialog';

const PARTNER: Partner = {
  id: 'partner-1',
  name: 'Harbour Health',
  code: null,
  taxId: null,
  salePriceListId: null,
  purchasePriceListId: null,
  documentLanguage: null,
  documentSecondLanguage: null,
  minDaysLeft: 180,
  notes: null,
  isActive: true,
  isCustomer: false,
  isSupplier: false,
  countsAsCustomer: false,
  countsAsSupplier: false,
};

describe('EditPartnerDialog', () => {
  /**
   * A customer's minimum shelf life (ADR-097, 2a): a whole number of
   * days, sent as a number, and emptied to clear it, sent as null.
   */
  it('starts from the customer’s days, sends another, and an emptied one as none', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];

    server.use(
      http.patch('/api/v1/partners/partner-1', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const onSaved = vi.fn();
    const { rerender } = render(
      <EditPartnerDialog
        key="first"
        partner={PARTNER}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );

    const days = screen.getByLabelText('Days left needed on a lot');
    expect(days).toHaveValue(180);
    await user.clear(days);
    await user.type(days, '90');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ minDaysLeft: 90 });

    rerender(
      <EditPartnerDialog
        key="second"
        partner={PARTNER}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );
    await user.clear(screen.getByLabelText('Days left needed on a lot'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await expect.poll(() => sent.length).toBe(2);
    expect(sent[1]).toMatchObject({ minDaysLeft: null });
  });
});
