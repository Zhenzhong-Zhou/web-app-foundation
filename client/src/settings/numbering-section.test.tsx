import { createTheme } from '@mui/material';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NUMBERING } from '../test/handlers';
import { server } from '../test/setup';
import { NumberingSection } from './numbering-section';

/**
 * The Numbering section (ADR-073), as approved on the canvas: today is
 * Saturday 17 October 2026, and 452 invoices have been given.
 */
const GIVEN = {
  ...NUMBERING,
  invoice: {
    ...NUMBERING.invoice,
    next: { never: 453, yearly: 1, monthly: 1, daily: 1 },
    last: 'INV-000452',
  },
};

function serve(numbering: unknown = GIVEN) {
  server.use(
    http.get('/api/v1/organization/numbering', () =>
      HttpResponse.json({ numbering }),
    ),
  );
}

const table = () => screen.getByRole('table', { name: 'Numbering' });

describe('NumberingSection', () => {
  it('shows each series as it will print today, and what was given last', async () => {
    serve();
    render(<NumberingSection readOnly={false} />);

    const rows = within(
      await screen.findByRole('table', { name: 'Numbering' }),
    );
    expect(rows.getByText('INV-000453')).toBeInTheDocument();
    expect(rows.getByText('Last: INV-000452')).toBeInTheDocument();
    expect(rows.getByText('PO-000001')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Save numbering' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('says what a reset needs, and adds the date in one tap', async () => {
    serve();
    const user = userEvent.setup();
    render(<NumberingSection readOnly={false} />);
    await screen.findByRole('table', { name: 'Numbering' });

    await user.click(
      within(table()).getByRole('combobox', { name: 'Invoices: Starts again' }),
    );
    await user.click(screen.getByRole('option', { name: 'Each year' }));

    expect(
      screen.getByText(
        'Starting again each year needs the year in the prefix, or the same numbers would come back.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Save numbering' }),
    ).toHaveAttribute('aria-disabled', 'true');

    await user.click(screen.getByRole('button', { name: 'Add the date' }));
    expect(
      screen.getByRole('textbox', { name: 'Invoices: Prefix' }),
    ).toHaveValue('INV-{YYYY}-');
    expect(within(table()).getByText('INV-2026-000001')).toBeInTheDocument();
    expect(
      within(table()).getByText('From Jan 1, 2027: INV-2027-000001'),
    ).toBeInTheDocument();
  });

  it('says when two series would print the same numbers, on both prefixes', async () => {
    serve();
    const user = userEvent.setup();
    render(<NumberingSection readOnly={false} />);
    await screen.findByRole('table', { name: 'Numbering' });

    const purchase = screen.getByRole('textbox', {
      name: 'Purchase orders: Prefix',
    });
    await user.clear(purchase);
    await user.type(purchase, 'SO-');

    const notice =
      'Sale orders and purchase orders would print the same numbers. Give each its own prefix.';
    expect(screen.getByText(notice)).toBeInTheDocument();
    expect(purchase).toHaveAccessibleDescription(notice);
    expect(
      screen.getByRole('textbox', { name: 'Sale orders: Prefix' }),
    ).toHaveAccessibleDescription(notice);
    expect(
      screen.getByRole('button', { name: 'Save numbering' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('shows the change before saving it, sending a next number only when typed', async () => {
    serve();
    let sent: Record<string, unknown> | null = null;
    server.use(
      http.put('/api/v1/organization/numbering', async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    render(<NumberingSection readOnly={false} />);
    await screen.findByRole('table', { name: 'Numbering' });

    await user.click(screen.getByRole('textbox', { name: 'Invoices: Prefix' }));
    await user.click(
      screen.getByRole('button', { name: 'INV-2026-0001, each year' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save numbering' }));

    const dialog = within(
      screen.getByRole('dialog', { name: 'Change the numbering?' }),
    );
    expect(dialog.getByText('Invoices')).toBeInTheDocument();
    expect(dialog.getByText(/^Next:/)).toHaveTextContent('Next: INV-2026-0001');
    expect(dialog.getByText(/^The last given stays/)).toHaveTextContent(
      'The last given stays INV-000452.',
    );

    await user.click(dialog.getByRole('button', { name: 'Change numbering' }));

    // Once the save has reached the server (#210).
    await waitFor(() => expect(sent).not.toBeNull());
    expect(sent).toEqual({
      invoice: { prefix: 'INV-{YYYY}-', digits: 4, reset: 'yearly' },
      creditNote: { prefix: 'CN-', digits: 6, reset: 'never' },
      returnAuthorization: { prefix: 'RMA-', digits: 6, reset: 'never' },
      saleOrder: { prefix: 'SO-', digits: 6, reset: 'never' },
      purchaseOrder: { prefix: 'PO-', digits: 6, reset: 'never' },
      // Every save sends the lot codes and supplier returns too (ADR-094,
      // ADR-098).
      lot: { prefix: 'L-{YYYY}-{MM}-{DD}-', digits: 1, reset: 'daily' },
      supplierReturn: { prefix: 'SR-', digits: 6, reset: 'never' },
      // And lent and borrowed records (ADR-099, R2).
      lentRecord: { prefix: 'LN-', digits: 6, reset: 'never' },
      borrowedRecord: { prefix: 'BW-', digits: 6, reset: 'never' },
      // And consignment records (ADR-099, amended).
      consignmentRecord: { prefix: 'CSG-', digits: 6, reset: 'never' },
      // And count sheets (ADR-101).
      countSheet: { prefix: 'CNT-', digits: 6, reset: 'never' },
      documentsInDateOrder: false,
    });
  });

  it('offers the least next number a refusal accepts', async () => {
    serve();
    server.use(
      http.put('/api/v1/organization/numbering', () =>
        HttpResponse.json(
          {
            message:
              'INV-000453 is already an invoice. Under INV-, the next number must be 454 or more.',
            code: 'numbering_number_taken',
            details: { series: ['invoice'], lowest: 454 },
          },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    render(<NumberingSection readOnly={false} />);
    await screen.findByRole('table', { name: 'Numbering' });

    const next = screen.getByRole('spinbutton', {
      name: 'Invoices: Next number',
    });
    await user.clear(next);
    await user.type(next, '400');
    await user.click(screen.getByRole('button', { name: 'Save numbering' }));
    await user.click(screen.getByRole('button', { name: 'Change numbering' }));

    const use = await screen.findByRole('button', { name: 'Use 454' });
    expect(next).toHaveAccessibleDescription(
      'INV-000453 is already an invoice. Under INV-, the next number must be 454 or more.',
    );
    await user.click(use);
    expect(next).toHaveValue(454);
    expect(await screen.findByText('INV-000454')).toBeInTheDocument();
  });

  it('reads a refusal’s details only beside its code', async () => {
    serve();
    server.use(
      http.put('/api/v1/organization/numbering', () =>
        HttpResponse.json(
          {
            message: 'Something else went wrong.',
            details: { series: ['invoice'], lowest: 454 },
          },
          { status: 409 },
        ),
      ),
    );
    const user = userEvent.setup();
    render(<NumberingSection readOnly={false} />);
    await screen.findByRole('table', { name: 'Numbering' });

    const next = screen.getByRole('spinbutton', {
      name: 'Invoices: Next number',
    });
    await user.clear(next);
    await user.type(next, '400');
    await user.click(screen.getByRole('button', { name: 'Save numbering' }));
    await user.click(screen.getByRole('button', { name: 'Change numbering' }));

    expect(
      await screen.findByText('Something else went wrong.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use 454' })).toBeNull();
    expect(next).not.toHaveAccessibleDescription();
  });

  it('saves the date-order switch on its own straight away', async () => {
    serve();
    let sent: Record<string, unknown> | null = null;
    server.use(
      http.put('/api/v1/organization/numbering', async ({ request }) => {
        sent = (await request.json()) as Record<string, unknown>;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    render(<NumberingSection readOnly={false} />);
    await screen.findByRole('table', { name: 'Numbering' });

    await user.click(
      screen.getByRole('switch', {
        name: /Keep invoices and credit notes in date order/,
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Save numbering' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(sent).toMatchObject({ documentsInDateOrder: true }),
    );
  });

  it('says why a digits or next number is refused, and points the field at it', async () => {
    serve();
    const user = userEvent.setup();
    render(<NumberingSection readOnly={false} />);
    await screen.findByRole('table', { name: 'Numbering' });

    const digits = screen.getByRole('spinbutton', { name: 'Invoices: Digits' });
    await user.clear(digits);
    await user.type(digits, '12');
    expect(digits).toHaveAccessibleDescription(
      'Digits: a whole number from 1 to 10.',
    );

    const next = screen.getByRole('spinbutton', {
      name: 'Invoices: Next number',
    });
    await user.clear(next);
    expect(next).toHaveAccessibleDescription(
      'Next number: a whole number, 1 or more.',
    );
    expect(
      screen.getByRole('button', { name: 'Save numbering' }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  describe('lot codes (ADR-094)', () => {
    it('speaks for lot codes in its intro and its date note', async () => {
      serve();
      render(<NumberingSection readOnly={false} />);
      await screen.findByRole('table', { name: 'Numbering' });

      expect(
        screen.getByText(
          /^How each kind of document, and each lot code made for us, is numbered\./,
        ),
      ).toBeVisible();
      expect(
        screen.getByText(/A lot code’s is the day it is made\./),
      ).toBeVisible();
    });

    const roomLine = (text: string) =>
      within(table()).getByText(text, { selector: '.MuiTypography-caption' });

    it('shows the next code made today, with the room for codes a day within 20 characters', async () => {
      serve();
      render(<NumberingSection readOnly={false} />);

      const rows = within(
        await screen.findByRole('table', { name: 'Numbering' }),
      );
      const row = rows.getByRole('row', { name: /^Lot codes/ });
      expect(within(row).getByText('L-2026-10-17-1')).toBeInTheDocument();
      expect(
        within(row).getByText('From Oct 18, 2026: L-2026-10-18-1'),
      ).toBeInTheDocument();
      expect(
        within(row).getByRole('textbox', { name: 'Lot codes: Prefix' }),
      ).toHaveValue('L-{YYYY}-{MM}-{DD}-');
      expect(
        roomLine('Room for 9,999,999 codes a day within 20 characters'),
      ).not.toHaveStyle({ color: createTheme().palette.warning.main });
    });

    // Review 39: whose codes the 20 characters bind, always said.
    it('says under the lot codes that the 20 characters bind the codes we make, not one typed from a box', async () => {
      serve();
      render(<NumberingSection readOnly={false} />);

      const rows = within(
        await screen.findByRole('table', { name: 'Numbering' }),
      );
      expect(
        within(rows.getByRole('row', { name: /^Lot codes/ })).getByText(
          'For the codes we make: up to 20 characters of A to Z, 0 to 9 and hyphens, so a barcode can carry them. A code typed from a box stays as printed.',
        ),
      ).toBeVisible();
    });

    it('says the room in all for a format that never resets, past what a number holds', async () => {
      serve();
      const user = userEvent.setup();
      render(<NumberingSection readOnly={false} />);
      await screen.findByRole('table', { name: 'Numbering' });

      await user.click(
        screen.getByRole('textbox', { name: 'Lot codes: Prefix' }),
      );
      // A lot's own common formats: its default is its each day.
      expect(
        screen.getByRole('button', { name: 'L-2026-10-17-1, each day' }),
      ).toHaveAttribute('aria-pressed', 'true');
      await user.click(screen.getByRole('button', { name: 'L-000001' }));

      const row = within(table()).getByRole('row', { name: /^Lot codes/ });
      expect(within(row).getByText('L-000001')).toBeInTheDocument();
      expect(
        roomLine(
          'Room for 999,999,999,999,999,999 codes in all within 20 characters',
        ),
      ).toBeInTheDocument();
    });

    // A real format, not a room fed in (S5): 16 characters printed, the
    // most a prefix may, leave 9,999 codes, too few for a series that
    // never starts again; as many a day are no real risk.
    it('warns in amber with room for 9,999 in all, and Save still works; as many a day stay grey', async () => {
      serve({
        ...GIVEN,
        lot: { ...GIVEN.lot, prefix: 'ABCDEFGHIJKLMNO-', reset: 'never' },
      });
      const user = userEvent.setup();
      const { unmount } = render(<NumberingSection readOnly={false} />);
      await screen.findByRole('table', { name: 'Numbering' });

      // A change, so Save has something to send.
      const digits = screen.getByRole('spinbutton', {
        name: 'Lot codes: Digits',
      });
      await user.clear(digits);
      await user.type(digits, '3');

      expect(
        roomLine('Room for 9,999 codes in all within 20 characters'),
      ).toHaveStyle({ color: createTheme().palette.warning.main });
      expect(
        screen.getByRole('button', { name: 'Save numbering' }),
      ).not.toHaveAttribute('aria-disabled', 'true');
      unmount();

      serve({
        ...GIVEN,
        lot: { ...GIVEN.lot, prefix: 'ABCD-{YYYY}-{MM}-{DD}-', reset: 'daily' },
      });
      render(<NumberingSection readOnly={false} />);
      await screen.findByRole('table', { name: 'Numbering' });
      expect(
        roomLine('Room for 9,999 codes a day within 20 characters'),
      ).not.toHaveStyle({ color: createTheme().palette.warning.main });
    });

    it('refuses a code past 20 characters, or holding _, at its field', async () => {
      serve();
      const user = userEvent.setup();
      render(<NumberingSection readOnly={false} />);
      await screen.findByRole('table', { name: 'Numbering' });

      // L-2026-10-17- prints 13 characters: 8 digits make 21.
      const digits = screen.getByRole('spinbutton', {
        name: 'Lot codes: Digits',
      });
      await user.clear(digits);
      await user.type(digits, '8');
      const prefix = screen.getByRole('textbox', { name: 'Lot codes: Prefix' });
      expect(prefix).toHaveAccessibleDescription(
        'The prefix and its digits print at most 20 characters.',
      );
      expect(
        screen.queryByText(/^Room for/, { selector: '.MuiTypography-caption' }),
      ).toBeNull();

      await user.clear(digits);
      await user.type(digits, '1');
      await user.clear(prefix);
      await user.type(prefix, 'L_');
      expect(prefix).toHaveAccessibleDescription(
        'Capital letters, digits and - only, and the date from the buttons, so a barcode can carry the code.',
      );
      // A document's prefix may hold it.
      const invoices = screen.getByRole('textbox', {
        name: 'Invoices: Prefix',
      });
      await user.clear(invoices);
      await user.type(invoices, 'INV_');
      expect(invoices).not.toHaveAccessibleDescription();
      expect(
        screen.getByRole('button', { name: 'Save numbering' }),
      ).toHaveAttribute('aria-disabled', 'true');
    });

    it('marks the lot codes’ row where a refusal names them, offering the least next number', async () => {
      serve();
      const message =
        'L-2026-10-17-3 is already a lot’s code. Under L-{YYYY}-{MM}-{DD}-, the next number must be 4 or more.';
      server.use(
        http.put('/api/v1/organization/numbering', () =>
          HttpResponse.json(
            {
              message,
              code: 'numbering_number_taken',
              details: { series: ['lot'], lowest: 4 },
            },
            { status: 409 },
          ),
        ),
      );
      const user = userEvent.setup();
      render(<NumberingSection readOnly={false} />);
      await screen.findByRole('table', { name: 'Numbering' });

      const next = screen.getByRole('spinbutton', {
        name: 'Lot codes: Next number',
      });
      await user.clear(next);
      await user.type(next, '2');
      await user.click(screen.getByRole('button', { name: 'Save numbering' }));
      const dialog = within(
        screen.getByRole('dialog', { name: 'Change the numbering?' }),
      );
      expect(dialog.getByText('Lot codes')).toBeInTheDocument();
      await user.click(
        dialog.getByRole('button', { name: 'Change numbering' }),
      );

      await user.click(await screen.findByRole('button', { name: 'Use 4' }));
      expect(next).toHaveValue(4);
      expect(await screen.findByText('L-2026-10-17-4')).toBeInTheDocument();
    });

    it('says when a lot code and a document would print the same', async () => {
      serve();
      const user = userEvent.setup();
      render(<NumberingSection readOnly={false} />);
      await screen.findByRole('table', { name: 'Numbering' });

      // A document's prefix may hold the date with no reset.
      const sale = screen.getByRole('textbox', { name: 'Sale orders: Prefix' });
      await user.clear(sale);
      await user.type(sale, 'L-{{YYYY}-{{MM}-{{DD}-');

      const notice =
        'Sale orders and lot codes would print the same numbers. Give each its own prefix.';
      expect(sale).toHaveAccessibleDescription(notice);
      expect(
        screen.getByRole('textbox', { name: 'Lot codes: Prefix' }),
      ).toHaveAccessibleDescription(notice);
      expect(
        screen.getByRole('button', { name: 'Save numbering' }),
      ).toHaveAttribute('aria-disabled', 'true');
    });
  });

  // ADR-098 (the sixth board): supplier returns' own series, beside the
  // authorizations', changed as any document's.
  it('numbers supplier returns in a row of their own beside return authorizations, refusing a prefix another series prints', async () => {
    serve({
      ...GIVEN,
      supplierReturn: {
        ...GIVEN.supplierReturn,
        next: { never: 9, yearly: 1, monthly: 1, daily: 1 },
        last: 'SR-000008',
      },
    });
    const user = userEvent.setup();
    const { unmount } = render(<NumberingSection readOnly />);

    const rows = within(
      await screen.findByRole('table', { name: 'Numbering' }),
    ).getAllByRole('row');
    expect(
      rows
        .slice(1)
        .map((row) => within(row).getByRole('rowheader').textContent),
    ).toEqual([
      'Invoices',
      'Credit notes',
      'Return authorizations',
      'Supplier returns',
      'Lent records',
      'Borrowed records',
      'Consignment records',
      'Sale orders',
      'Purchase orders',
      'Count sheets',
      'Lot codes',
    ]);
    expect(rows[4]).toHaveTextContent('SR-000009');
    // Lent and borrowed records after them (ADR-099, R2).
    expect(rows[5]).toHaveTextContent('LN-000001');
    expect(rows[6]).toHaveTextContent('BW-000001');
    // Consignment records after them (ADR-099, amended).
    expect(rows[7]).toHaveTextContent('CSG-000001');
    // Count sheets beside lot codes, the stock's own (ADR-101).
    expect(rows[10]).toHaveTextContent('CNT-000001');

    unmount();
    serve();
    render(<NumberingSection readOnly={false} />);
    await screen.findByRole('table', { name: 'Numbering' });
    const prefix = screen.getByRole('textbox', {
      name: 'Supplier returns: Prefix',
    });
    await user.clear(prefix);
    await user.type(prefix, 'RMA-');
    expect(
      screen.getByText(
        'Return authorizations and supplier returns would print the same numbers. Give each its own prefix.',
      ),
    ).toBeInTheDocument();
  });

  it('is read only, with who can change it, for everyone else', async () => {
    serve();
    render(<NumberingSection readOnly />);

    const rows = within(
      await screen.findByRole('table', { name: 'Numbering' }),
    );
    expect(rows.getByText('INV-000453')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Save numbering' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('An Owner can change it.')).toBeInTheDocument();
  });

  describe('on a phone', () => {
    beforeEach(() => {
      // Every width query matches, as at 390 px; jsdom has no matchMedia.
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query.includes('max-width'),
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }));
    });
    afterEach(() => vi.unstubAllGlobals());

    it('labels each field of the row it opens, as the table heads them', async () => {
      serve();
      const user = userEvent.setup();
      render(<NumberingSection readOnly={false} />);

      await user.click(
        await screen.findByRole('button', { name: /^Invoices/ }),
      );

      for (const label of ['Prefix', 'Digits', 'Starts again', 'Next number']) {
        // Each field's own label, as MUI draws it: a <label>, or for the
        // select a div, since a select is not a labelable element.
        expect(
          screen.getByText(label, { selector: '.MuiInputLabel-root' }),
        ).toBeVisible();
      }
      expect(
        screen.getByRole('textbox', { name: 'Invoices: Prefix' }),
      ).toHaveValue('INV-');
    });

    it('says the lot codes’ room under their row, outside its button (ADR-094)', async () => {
      serve();
      render(<NumberingSection readOnly={false} />);

      const row = await screen.findByRole('button', { name: /^Lot codes/ });
      expect(row).toHaveTextContent('L-2026-10-17-1');
      expect(row).not.toHaveTextContent(/Room for/);
      expect(
        screen.getByText('Room for 9,999,999 codes a day within 20 characters'),
      ).toBeVisible();
    });
  });
});
