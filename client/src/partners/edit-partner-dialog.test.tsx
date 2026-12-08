import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import type { Partner } from '../api/types.gen';
import { partnerRow } from '../test/factories';
import { server } from '../test/setup';
import { EditPartnerDialog } from './edit-partner-dialog';

const PARTNER: Partner = partnerRow({
  name: 'Harbour Health',
  minDaysLeft: 180,
});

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

  /**
   * The two marks (ADR-026, amended for #818, R4): Edit starts from them
   * as saved and sends them as ticked, a mark set and one cleared.
   */
  it('starts from the marks as saved, and sends one set and one cleared', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.patch('/api/v1/partners/partner-1', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );

    render(
      <EditPartnerDialog
        partner={{ ...PARTNER, isSupplier: true, countsAsSupplier: true }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    const marks = screen.getByRole('group', { name: 'They are' });
    const customer = within(marks).getByRole('checkbox', {
      name: /^A customer/,
    });
    const supplier = within(marks).getByRole('checkbox', {
      name: /^A supplier/,
    });
    expect(customer).not.toBeChecked();
    expect(supplier).toBeChecked();

    await user.click(customer);
    await user.click(supplier);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ isCustomer: true, isSupplier: false });
  });

  /**
   * A partner counting by its orders or runs while its tick is off shows
   * its label all the same, so Edit says why under the ticks (R11), read
   * with the tick, and stops once it is ticked: a label beside an empty
   * tick is never read as a tick that failed to save.
   */
  it('says why a label shows while its tick is off: a sale names them, a purchase or a run', async () => {
    const user = userEvent.setup();
    render(
      <EditPartnerDialog
        partner={{ ...PARTNER, countsAsCustomer: true, countsAsSupplier: true }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    const customer = screen.getByRole('checkbox', { name: /^A customer/ });
    const supplier = screen.getByRole('checkbox', { name: /^A supplier/ });
    expect(customer).toHaveAccessibleDescription(
      'Counts as a customer already: a confirmed sale names them.',
    );
    expect(supplier).toHaveAccessibleDescription(
      'Counts as a supplier already: a confirmed purchase or a run names them.',
    );

    await user.click(customer);
    expect(
      screen.queryByText(/Counts as a customer already/),
    ).not.toBeInTheDocument();
    expect(customer).not.toHaveAccessibleDescription();
    expect(
      screen.getByText(/Counts as a supplier already/),
    ).toBeInTheDocument();
  });

  /**
   * A mark saved explicitly says nothing of orders, and neither does a
   * partner counting for nothing: the line is only for a label that would
   * otherwise puzzle. A reader without See orders is sent the marks alone,
   * so this is all they ever see.
   */
  /** Its own check, no browser bubble (#310, review 55). */
  it('says Give it a name. under an emptied Name, focus there, nothing sent', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.patch('/api/v1/partners/partner-1', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    render(
      <EditPartnerDialog
        partner={PARTNER}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    const name = screen.getByRole('textbox', { name: /^Name/ });
    await user.clear(name);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(name).toHaveFocus();
    expect(name).toHaveAccessibleDescription('Give it a name.');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(sent).toEqual([]);

    await user.type(name, 'Harbour Health Ltd');
    expect(name).not.toHaveAccessibleDescription('Give it a name.');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await expect.poll(() => sent.length).toBe(1);
  });

  /**
   * Days left checks itself, its bounds the browser's before noValidate:
   * a whole number from 1 to 3650, an entry the browser cannot read
   * refused too, never sent as none (second review's B). jsdom reports no
   * unreadable entry, so the field says it has one here; the browsers'
   * own is the browser test's.
   */
  it('refuses Days left outside 1 to 3650, a fraction, or an entry the browser cannot read, under the field, nothing sent', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.patch('/api/v1/partners/partner-1', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    render(
      <EditPartnerDialog
        partner={PARTNER}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    const days = screen.getByLabelText('Days left needed on a lot');
    const wrong = 'Type a whole number from 1 to 3650, or leave it empty.';

    for (const typed of ['0', '3651', '1.5']) {
      await user.clear(days);
      await user.type(days, typed);
      await user.click(screen.getByRole('button', { name: 'Save' }));

      expect(days).toHaveFocus();
      expect(days).toHaveAccessibleDescription(wrong);
      expect(days).toHaveAttribute('aria-invalid', 'true');
    }

    await user.clear(days);
    Object.defineProperty(days, 'validity', {
      configurable: true,
      value: { badInput: true },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(days).toHaveAccessibleDescription(wrong);
    expect(sent).toEqual([]);

    Reflect.deleteProperty(days, 'validity');
    await user.type(days, '3650');
    expect(days).not.toHaveAccessibleDescription(wrong);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ minDaysLeft: 3650 });
  });

  it('says nothing of orders for a partner counting by its mark alone, or not at all', () => {
    const { unmount } = render(
      <EditPartnerDialog
        partner={{ ...PARTNER, isCustomer: true, countsAsCustomer: true }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(screen.queryByText(/already/)).not.toBeInTheDocument();
    unmount();

    render(
      <EditPartnerDialog
        partner={PARTNER}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );
    expect(screen.queryByText(/already/)).not.toBeInTheDocument();
  });

  /**
   * #307's 2: Edit could change a code, a tax ID or notes but never
   * empty one, the emptied field sent as nothing and the old value kept.
   * Emptied, each is sent as null, which clears it; one left alone is
   * sent as it was.
   */
  it('empties a code, a tax ID or notes, each cleared sent as none', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.patch('/api/v1/partners/partner-1', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );

    render(
      <EditPartnerDialog
        partner={{
          ...PARTNER,
          code: 'HARBOUR',
          taxId: '123456789RT0001',
          notes: 'Deliveries before noon.',
        }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    await user.clear(screen.getByLabelText('Code'));
    await user.clear(screen.getByLabelText('Tax ID'));
    await user.clear(screen.getByLabelText('Notes'));
    await user.type(screen.getByLabelText('Notes'), '   ');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({ code: null, taxId: null, notes: null });
  });

  it('sends a code, a tax ID and notes left alone as they were', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.patch('/api/v1/partners/partner-1', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );

    render(
      <EditPartnerDialog
        partner={{ ...PARTNER, code: 'HARBOUR', taxId: '123456789RT0001' }}
        onClose={vi.fn()}
        onSaved={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Save' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toMatchObject({
      code: 'HARBOUR',
      taxId: '123456789RT0001',
      notes: null,
    });
  });
});
