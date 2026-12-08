import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { server } from '../test/setup';
import { CreatePartnerDialog } from './create-partner-dialog';

function serveCreate(sent: unknown[]) {
  server.use(
    http.post('/api/v1/partners', async ({ request }) => {
      sent.push(await request.json());
      return HttpResponse.json(
        { partner: { id: 'partner-1' } },
        { status: 201 },
      );
    }),
  );
}

/**
 * A partner's two marks (ADR-026, amended for #818, R4): ticked when it
 * is added, both, one or neither, under They are, each with what it
 * means, and a line saying a mark is optional and refuses nothing.
 */
describe('CreatePartnerDialog', () => {
  it('asks They are, each mark with what it means, and says a mark is optional', () => {
    render(<CreatePartnerDialog open onClose={vi.fn()} onCreated={vi.fn()} />);

    const marks = screen.getByRole('group', { name: 'They are' });
    expect(
      within(marks).getByRole('checkbox', {
        name: 'A customer We sell to them.',
      }),
    ).not.toBeChecked();
    expect(
      within(marks).getByRole('checkbox', {
        name: 'A supplier We buy from them, or they make goods for us.',
      }),
    ).not.toBeChecked();
    // Read with the group, not only shown under it (review 44).
    expect(marks).toHaveAccessibleDescription(
      'Optional. A mark only puts them first in the lists; anyone can still be chosen.',
    );
    // The line it replaces said there was nothing to pick.
    expect(screen.queryByText(/nothing to pick/)).not.toBeInTheDocument();
  });

  /** Its own check, no browser bubble (#310, review 55). */
  it('says Give it a name. under an empty Name, focus there, nothing sent', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    serveCreate(sent);
    render(<CreatePartnerDialog open onClose={vi.fn()} onCreated={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Add partner' }));

    const name = screen.getByRole('textbox', { name: /^Name/ });
    expect(name).toHaveFocus();
    expect(name).toHaveAccessibleDescription('Give it a name.');
    expect(name).toHaveAttribute('aria-invalid', 'true');
    expect(sent).toEqual([]);

    await user.type(name, 'Westside Apothecary');
    expect(name).toHaveAccessibleDescription(
      'Names are not unique — two branches of one company are two partners.',
    );
  });

  /** Spaces alone are none, as Edit sends them (second review's D). */
  it('sends a Code, Tax ID or Notes of spaces alone as none', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    serveCreate(sent);
    render(<CreatePartnerDialog open onClose={vi.fn()} onCreated={vi.fn()} />);

    await user.type(
      screen.getByRole('textbox', { name: /^Name/ }),
      'Westside Apothecary',
    );
    await user.type(screen.getByRole('textbox', { name: /^Code/ }), '   ');
    await user.type(screen.getByRole('textbox', { name: /^Tax ID/ }), '  ');
    await user.type(screen.getByRole('textbox', { name: /^Notes/ }), ' ');
    await user.click(screen.getByRole('button', { name: 'Add partner' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({
      name: 'Westside Apothecary',
      isCustomer: false,
      isSupplier: false,
    });
  });

  it('adds a partner with the marks ticked, both, one or neither', async () => {
    const user = userEvent.setup();
    const cases = [
      { ticked: [], marks: { isCustomer: false, isSupplier: false } },
      {
        ticked: [/^A customer/],
        marks: { isCustomer: true, isSupplier: false },
      },
      {
        ticked: [/^A supplier/],
        marks: { isCustomer: false, isSupplier: true },
      },
      {
        ticked: [/^A customer/, /^A supplier/],
        marks: { isCustomer: true, isSupplier: true },
      },
    ];

    for (const { ticked, marks } of cases) {
      const sent: unknown[] = [];
      serveCreate(sent);
      const onCreated = vi.fn();
      const { unmount } = render(
        <CreatePartnerDialog open onClose={vi.fn()} onCreated={onCreated} />,
      );

      await user.type(screen.getByLabelText(/^Name/), 'Mingde Pharmacy');
      for (const name of ticked) {
        await user.click(screen.getByRole('checkbox', { name }));
      }
      await user.click(screen.getByRole('button', { name: 'Add partner' }));

      await expect.poll(() => onCreated.mock.calls).toEqual([['partner-1']]);
      expect(sent).toEqual([{ name: 'Mingde Pharmacy', ...marks }]);
      unmount();
    }
  });
});
