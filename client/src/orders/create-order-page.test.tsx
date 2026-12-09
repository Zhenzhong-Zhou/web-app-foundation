import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { Partner } from '../api/types.gen';
import { partnerRow } from '../test/factories';
import { HOLDER_PLACES, LOCATIONS, VARIANTS } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { deploy, outdatedRefusal } from '../test/version';
import { CreateOrderPage } from './create-order-page';
import { fillState } from './order-fill';

/**
 * Deliver to on a new purchase (ADR-071, amended). With one site it starts
 * at that site, as the server would choose it; Not chosen, picked, is sent
 * as none, so the server does not choose the site anyway.
 */

const PARTNER: Partner = partnerRow({ name: 'Acme Supplies' });

/** The default handlers' one site, Main Site; the order's body as sent. */
function serve() {
  const sent: { body?: Record<string, unknown> } = {};
  server.use(
    http.get('/api/v1/partners', () => HttpResponse.json([PARTNER])),
    http.post('/api/v1/orders', async ({ request }) => {
      sent.body = (await request.json()) as Record<string, unknown>;
      return HttpResponse.json({ order: { id: 'order-1' } }, { status: 201 });
    }),
  );
  return sent;
}

/**
 * A data router, which the page's unsaved-changes guard needs; `from`, the
 * page that opened New order, one step back.
 */
function renderPage(state?: unknown, from?: string) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>Home</p> },
      { path: '/orders/new', element: <CreateOrderPage /> },
      { path: '/orders/:id', element: <p>The order</p> },
      { path: '/inventory', element: <p>Reorder</p> },
    ],
    {
      initialEntries: [
        ...(from ? [from] : []),
        { pathname: '/orders/new', state },
      ],
    },
  );
  renderWithAuth(<RouterProvider router={router} />, {
    // Deliver to reads the sites, which only locations.view may (ADR-080).
    permissions: ['orders.create', 'locations.view'],
  });
  return router;
}

/** Raised with Acme, an item and a quantity, the partner's field named `field`. */
async function raise(
  user: ReturnType<typeof userEvent.setup>,
  field: 'Customer' | 'Supplier',
) {
  await user.click(await screen.findByRole('combobox', { name: field }));
  await user.click(await screen.findByRole('option', { name: /Acme/ }));
  await user.click(screen.getByRole('combobox', { name: 'Item' }));
  await user.click(await screen.findByRole('option', { name: /PLAIN-1/ }));
  await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '5');
  await user.click(screen.getByRole('button', { name: 'Raise as draft' }));
  await screen.findByText('The order');
}

/**
 * Selling or Buying, asked first with neither chosen (#454): a partner may
 * be a customer or a supplier, so the form cannot tell, and saving without
 * an answer says so at the field.
 */
describe('CreateOrderPage Direction', () => {
  it('raises nothing until Selling or Buying is chosen, said at the field', async () => {
    const sent = serve();
    renderPage();
    const user = userEvent.setup();

    const selling = await screen.findByRole('radio', { name: /^Selling/ });
    expect(selling).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /^Buying/ })).not.toBeChecked();

    await user.click(
      await screen.findByRole('combobox', { name: 'Customer or supplier' }),
    );
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    await user.click(screen.getByRole('combobox', { name: 'Item' }));
    await user.click(await screen.findByRole('option', { name: /PLAIN-1/ }));
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '5');
    await user.click(screen.getByRole('button', { name: 'Raise as draft' }));

    expect(
      screen.getByRole('group', { name: 'Direction' }),
    ).toHaveAccessibleDescription('Choose Selling or Buying.');
    expect(selling).toHaveFocus();
    expect(sent.body).toBeUndefined();

    await user.click(selling);
    expect(
      screen.queryByText('Choose Selling or Buying.'),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Raise as draft' }));
    await screen.findByText('The order');

    expect(sent.body).toMatchObject({ direction: 'sale' });
  });
});

describe('CreateOrderPage Deliver to', () => {
  it('starts at the one site there is, and sends it', async () => {
    const sent = serve();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /^Buying/ }));
    expect(
      await screen.findByRole('combobox', { name: 'Deliver to' }),
    ).toHaveTextContent('Main Site');
    await raise(user, 'Supplier');

    expect(sent.body).toMatchObject({ deliverToId: 'location-a' });
  });

  // A place that stands for whoever holds goods lent is a site of no
  // building of ours, so it neither stops the one site being the default
  // nor is offered (ADR-099, S3a).
  it('starts at the one site of our own once goods are lent, offering no place that stands for whoever holds them', async () => {
    const sent = serve();
    server.use(
      http.get('/api/v1/locations', () =>
        HttpResponse.json([...LOCATIONS, ...HOLDER_PLACES]),
      ),
    );
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /^Buying/ }));
    const deliverTo = await screen.findByRole('combobox', {
      name: 'Deliver to',
    });
    await waitFor(() => expect(deliverTo).toHaveTextContent('Main Site'));
    await user.click(deliverTo);
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Not chosen',
      'Main Site',
    ]);
    await user.keyboard('{Escape}');
    await raise(user, 'Supplier');

    expect(sent.body).toMatchObject({ deliverToId: 'location-a' });
  });

  it('sends Not chosen as none, even beside the one site', async () => {
    const sent = serve();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /^Buying/ }));
    await user.click(
      await screen.findByRole('combobox', { name: 'Deliver to' }),
    );
    await user.click(await screen.findByRole('option', { name: 'Not chosen' }));
    await raise(user, 'Supplier');

    expect(sent.body).toMatchObject({ deliverToId: null });
  });
});

/**
 * Its partners and products refused for this tab's API revision, as every
 * page's read is (ADR-081): why, in the form's place, never "Could not load
 * partners and products".
 */
// ADR-097, R7: a sale's picking note, for whoever picks it. A purchase is
// received, not picked, so it is never offered there.
describe('CreateOrderPage Picking note', () => {
  it('raises a sale with its picking note, and offers none on a purchase', async () => {
    const sent = serve();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /^Buying/ }));
    expect(
      screen.queryByRole('textbox', { name: 'Picking note' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /^Selling/ }));
    const note = screen.getByRole('textbox', { name: 'Picking note' });
    expect(note).toHaveAccessibleDescription(
      'For your own people: printed on the pick list and shown in Ship. Never on a customer’s document.',
    );
    await user.type(note, '  Full cases only.  ');
    await raise(user, 'Customer');

    expect(sent.body).toMatchObject({
      direction: 'sale',
      pickingNote: 'Full cases only.',
    });
  });
});

describe('CreateOrderPage refused as outdated', () => {
  it('says a new version is ready once it is out, with Reload', async () => {
    server.use(http.get('/api/v1/partners', () => outdatedRefusal()));
    await deploy({ urgent: true });
    renderPage();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'A new version is ready',
      }),
    ).toBeVisible();
    expect(
      screen.queryByText('Could not load partners and products.'),
    ).toBeNull();
  });
});

/**
 * The partner searched on the server (ADR-056, amended), as Partners is:
 * by pinyin and without accents, which the browser could not match, the
 * answer listed as it comes.
 */
describe('CreateOrderPage Partner', () => {
  const MINGDE: Partner = {
    ...PARTNER,
    id: 'partner-mingde',
    name: '明德药房',
  };
  const COOP: Partner = {
    ...PARTNER,
    id: 'partner-coop',
    name: 'Coopérative des pharmacies indépendantes du Bas-Saint-Laurent',
  };

  /** Every partner without a search; with one, what `found` names. */
  function servePartners(found: Record<string, Partner[]>) {
    const asked: string[] = [];
    server.use(
      http.get('/api/v1/partners', ({ request }) => {
        const search = new URL(request.url).searchParams.get('search');
        if (search === null) {
          return HttpResponse.json([PARTNER, MINGDE, COOP]);
        }
        asked.push(search);
        return HttpResponse.json(found[search] ?? []);
      }),
    );
    return asked;
  }

  async function pick(typed: string, name: string) {
    const user = userEvent.setup();
    const box = await screen.findByRole('combobox', {
      name: 'Customer or supplier',
    });
    await user.type(box, typed);
    await user.click(await screen.findByRole('option', { name }));
    return box;
  }

  it('finds a partner by its pinyin', async () => {
    const asked = servePartners({ mdyf: [MINGDE] });
    renderPage();

    const box = await pick('mdyf', '明德药房');

    expect(asked).toEqual(['mdyf']);
    expect(box).toHaveValue('明德药房');
  });

  it('finds a partner by its name without accents', async () => {
    const asked = servePartners({ cooperative: [COOP] });
    renderPage();

    const box = await pick('cooperative', COOP.name);

    expect(asked).toEqual(['cooperative']);
    expect(box).toHaveValue(COOP.name);
  });
});

/**
 * Raise a purchase order on Reorder points (ADR-085): New order opens as a
 * purchase, not asking (#454), with a line per chosen item at its
 * suggestion, a note saying so, and the supplier left to choose; nothing
 * is saved until it is raised.
 */
describe('CreateOrderPage filled from Reorder', () => {
  /** Switched to Selling, the banner asks for the customer (review 66). */
  it('says Choose the customer once switched to Selling, the supplier again on Buying', async () => {
    serve();
    renderPage(
      fillState({
        lines: [{ variantId: 'variant-plain', quantity: '2000.0000' }],
      }),
    );
    const user = userEvent.setup();

    await screen.findByText(/Choose the supplier, check the quantities/);
    await user.click(screen.getByRole('radio', { name: /^Selling/ }));
    expect(
      screen.getByText(/Choose the customer, check the quantities/),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Choose the supplier, check the quantities/),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /^Buying/ }));
    expect(
      screen.getByText(/Choose the supplier, check the quantities/),
    ).toBeInTheDocument();
  });

  it('opens as a purchase with a line per item at its suggestion, and raises them as typed', async () => {
    const sent = serve();
    renderPage(
      fillState({
        lines: [
          { variantId: 'variant-plain', quantity: '2000.0000' },
          { variantId: 'variant-lotted', quantity: '12.5000' },
        ],
      }),
    );
    const user = userEvent.setup();

    expect(
      await screen.findByText(
        'Filled from Reorder: 2 lines at their suggested quantities. Choose the supplier, check the quantities and prices, then raise it as a draft.',
      ),
    ).toBeInTheDocument();
    await expect
      .poll(() =>
        screen
          .getAllByRole('textbox', { name: 'Quantity' })
          .map((box) => (box as HTMLInputElement).value),
      )
      .toEqual(['2000', '12.5']);
    expect(screen.getByRole('radio', { name: /^Buying/ })).toBeChecked();
    expect(screen.getByRole('combobox', { name: 'Supplier' })).toHaveValue('');
    expect(sent.body).toBeUndefined();

    await user.click(screen.getByRole('combobox', { name: 'Supplier' }));
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    await user.click(screen.getByRole('button', { name: 'Raise as draft' }));
    await screen.findByText('The order');

    expect(sent.body).toMatchObject({
      partnerId: PARTNER.id,
      direction: 'purchase',
      lines: [
        { variantId: 'variant-plain', quantityOrdered: '2000' },
        { variantId: 'variant-lotted', quantityOrdered: '12.5' },
      ],
    });
  });

  it('fills its lines once the catalogue answers on Retry, the note counting those filled (#357)', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    serve();
    // Refused while a new version is installed (ADR-081), then answered.
    let installed = false;
    server.use(
      http.get('/api/v1/partners', () =>
        installed ? HttpResponse.json([PARTNER]) : outdatedRefusal(),
      ),
      http.get('/api/v1/products/variants', () =>
        installed ? HttpResponse.json(VARIANTS) : outdatedRefusal(),
      ),
    );
    renderPage(
      fillState({
        lines: [
          { variantId: 'variant-plain', quantity: '2000.0000' },
          { variantId: 'variant-lotted', quantity: '12.5000' },
          // No longer in the catalogue, so not filled.
          { variantId: 'variant-gone', quantity: '5.0000' },
        ],
      }),
    );

    await screen.findByRole('heading', {
      level: 1,
      name: 'A new version is being installed',
    });
    installed = true;
    act(() => vi.advanceTimersByTime(60_000));

    expect(
      await screen.findByText(
        'Filled from Reorder: 2 lines at their suggested quantities. Choose the supplier, check the quantities and prices, then raise it as a draft.',
      ),
    ).toBeInTheDocument();
    await expect
      .poll(() =>
        screen
          .getAllByRole('textbox', { name: 'Quantity' })
          .map((box) => (box as HTMLInputElement).value),
      )
      .toEqual(['2000', '12.5']);
  });

  it('leaves Back to Reorder once raised, not the lines filled again', async () => {
    serve();
    const router = renderPage(
      fillState({
        lines: [{ variantId: 'variant-plain', quantity: '2000.0000' }],
      }),
      '/inventory?tab=reorder-points',
    );
    const user = userEvent.setup();

    await screen.findByText(/Filled from Reorder/);
    await user.click(screen.getByRole('combobox', { name: 'Supplier' }));
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    await user.click(screen.getByRole('button', { name: 'Raise as draft' }));
    await screen.findByText('The order');

    await router.navigate(-1);

    expect(await screen.findByText('Reorder')).toBeInTheDocument();
    expect(screen.queryByText(/Filled from Reorder/)).not.toBeInTheDocument();
  });

  it('goes back to Reorder on Cancel, not to Orders', async () => {
    serve();
    renderPage(
      fillState({
        lines: [{ variantId: 'variant-plain', quantity: '2000.0000' }],
      }),
      '/inventory?tab=reorder-points',
    );

    await screen.findByText(/Filled from Reorder/);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(await screen.findByText('Reorder')).toBeInTheDocument();
  });

  it('opens empty, with no note, from a link that fills nothing', async () => {
    serve();
    renderPage();

    expect(
      await screen.findByRole('textbox', { name: 'Quantity' }),
    ).toHaveValue('');
    expect(screen.queryByText(/Filled from Reorder/)).not.toBeInTheDocument();
  });
});

/**
 * The partner's field named by the direction, customers or suppliers first,
 * and a first sale or purchase said under it (ADR-026, amended for #818, R2,
 * R6 to R9): Acme counts as neither.
 */
describe('CreateOrderPage Customer or supplier', () => {
  const NORTHSIDE: Partner = {
    ...PARTNER,
    id: 'partner-north',
    name: 'Northside Pharmacy',
    countsAsCustomer: true,
  };
  const CASCADE: Partner = {
    ...PARTNER,
    id: 'partner-cascade',
    name: 'Cascade Botanicals',
    countsAsSupplier: true,
  };
  const PROSPECT: Partner = {
    ...PARTNER,
    id: 'partner-prospect',
    name: 'Prospect Health Foods',
  };

  /** The directory in the server's order, and the order's body as sent. */
  function serveDirectory() {
    const sent = serve();
    server.use(
      http.get('/api/v1/partners', () =>
        HttpResponse.json([PARTNER, CASCADE, NORTHSIDE, PROSPECT]),
      ),
    );
    return sent;
  }

  const listed = () =>
    within(screen.getByRole('listbox'))
      .getAllByRole('option')
      .map((option) => option.textContent);

  it('names the field Customer or supplier, then Customer selling and Supplier buying', async () => {
    serveDirectory();
    renderPage();
    const user = userEvent.setup();

    expect(
      await screen.findByRole('combobox', { name: 'Customer or supplier' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /^Selling/ }));
    expect(
      screen.getByRole('combobox', { name: 'Customer' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /^Buying/ }));
    expect(
      screen.getByRole('combobox', { name: 'Supplier' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: /Partner/ }),
    ).not.toBeInTheDocument();
  });

  it('lists one run before a direction, then customers first selling and suppliers first buying', async () => {
    serveDirectory();
    renderPage();
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('combobox', { name: 'Customer or supplier' }),
    );
    expect(await screen.findByRole('listbox')).toBeVisible();
    expect(listed()).toEqual([
      'Acme Supplies',
      'Cascade Botanicals',
      'Northside Pharmacy',
      'Prospect Health Foods',
    ]);
    expect(
      within(screen.getByRole('listbox')).queryByRole('group'),
    ).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('radio', { name: /^Selling/ }));
    await user.click(screen.getByRole('combobox', { name: 'Customer' }));
    expect(
      within(await screen.findByRole('group', { name: 'Customers' }))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Northside Pharmacy']);
    expect(
      screen.getByRole('option', { name: 'Other partners (3), collapsed' }),
    ).toBeVisible();
    await user.keyboard('{Escape}');

    await user.click(screen.getByRole('radio', { name: /^Buying/ }));
    await user.click(screen.getByRole('combobox', { name: 'Supplier' }));
    expect(
      within(await screen.findByRole('group', { name: 'Suppliers' }))
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Cascade Botanicals']);
    expect(
      screen.getByRole('option', { name: 'Other partners (3), collapsed' }),
    ).toBeVisible();
  });

  it('says a first sale under a partner from Other partners, and raises it all the same', async () => {
    const sent = serveDirectory();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /^Selling/ }));
    const field = screen.getByRole('combobox', { name: 'Customer' });
    await user.click(field);
    await user.click(
      await screen.findByRole('option', {
        name: 'Other partners (3), collapsed',
      }),
    );
    await user.click(
      screen.getByRole('option', { name: 'Prospect Health Foods' }),
    );

    expect(field).toHaveAccessibleDescription(
      'Not one of your customers yet. This would be a first sale to them.',
    );
    expect(field).not.toHaveAttribute('aria-invalid', 'true');

    await user.click(screen.getByRole('combobox', { name: 'Item' }));
    await user.click(await screen.findByRole('option', { name: /PLAIN-1/ }));
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '5');
    await user.click(screen.getByRole('button', { name: 'Raise as draft' }));
    await screen.findByText('The order');

    expect(sent.body).toMatchObject({
      direction: 'sale',
      partnerId: PROSPECT.id,
    });
  });

  it('keeps the partner chosen when the direction changes, its line worked out again', async () => {
    serveDirectory();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /^Buying/ }));
    await user.click(screen.getByRole('combobox', { name: 'Supplier' }));
    await user.click(
      await screen.findByRole('option', { name: 'Cascade Botanicals' }),
    );
    expect(
      screen.getByRole('combobox', { name: 'Supplier' }),
    ).toHaveAccessibleDescription('');

    await user.click(screen.getByRole('radio', { name: /^Selling/ }));
    const customer = screen.getByRole('combobox', { name: 'Customer' });
    expect(customer).toHaveValue('Cascade Botanicals');
    expect(customer).toHaveAccessibleDescription(
      'A supplier, not one of your customers yet. This would be a first sale to them.',
    );
    expect(
      screen.queryByRole('dialog', { name: 'Leave without saving?' }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /^Buying/ }));
    const supplier = screen.getByRole('combobox', { name: 'Supplier' });
    expect(supplier).toHaveValue('Cascade Botanicals');
    expect(supplier).toHaveAccessibleDescription('');
  });

  it.each([
    {
      direction: null,
      words:
        'The order you started has not been raised. Leaving loses its customer or supplier and lines.',
    },
    {
      direction: /^Selling/,
      words:
        'The order you started has not been raised. Leaving loses its customer and lines.',
    },
    {
      direction: /^Buying/,
      words:
        'The order you started has not been raised. Leaving loses its supplier and lines.',
    },
  ])(
    'says leaving loses what was chosen in the field’s word: $words',
    async ({ direction, words }) => {
      // Acme alone, so no group folds it away.
      serve();
      const router = renderPage();
      const user = userEvent.setup();

      if (direction) {
        await user.click(await screen.findByRole('radio', { name: direction }));
      }
      await user.click(
        await screen.findByRole('combobox', {
          name: /^(Customer or supplier|Customer|Supplier)$/,
        }),
      );
      await user.click(await screen.findByRole('option', { name: /Acme/ }));
      await act(() => router.navigate('/inventory'));

      expect(
        within(
          await screen.findByRole('dialog', { name: 'Leave without saving?' }),
        ).getByText(words),
      ).toBeVisible();
    },
  );
});

/**
 * The form checks itself (ADR-026, amended for #818, R10): Raise as draft
 * pressed with something missing says under each field what it needs, in
 * the field's word, focus on the first, nothing sent; a field's words go
 * once it changes.
 */
describe('CreateOrderPage checking itself', () => {
  it('says under each field what is missing, focus on the first, nothing sent', async () => {
    const sent = serve();
    renderPage();
    const user = userEvent.setup();

    const raiseAsDraft = await screen.findByRole('button', {
      name: 'Raise as draft',
    });
    expect(raiseAsDraft).toBeEnabled();
    await user.click(raiseAsDraft);

    expect(
      screen.getByRole('group', { name: 'Direction' }),
    ).toHaveAccessibleDescription('Choose Selling or Buying.');
    const partner = screen.getByRole('combobox', {
      name: 'Customer or supplier',
    });
    expect(partner).toHaveAccessibleDescription(
      'Choose a customer or supplier.',
    );
    expect(partner).toHaveAttribute('aria-invalid', 'true');
    const item = screen.getByRole('combobox', { name: 'Item' });
    expect(item).toHaveAccessibleDescription('Add an item and its quantity.');
    expect(item).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('radio', { name: /^Selling/ })).toHaveFocus();
    expect(sent.body).toBeUndefined();
  });

  it('takes a field’s words away once it changes, the others staying, the partner’s in its new word', async () => {
    const sent = serve();
    renderPage();
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('button', { name: 'Raise as draft' }),
    );
    await user.click(screen.getByRole('radio', { name: /^Selling/ }));

    expect(
      screen.queryByText('Choose Selling or Buying.'),
    ).not.toBeInTheDocument();
    const customer = screen.getByRole('combobox', { name: 'Customer' });
    expect(customer).toHaveAccessibleDescription('Choose a customer.');
    const item = screen.getByRole('combobox', { name: 'Item' });
    expect(item).toHaveAccessibleDescription('Add an item and its quantity.');

    await user.click(customer);
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    expect(customer).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText('Choose a customer.')).not.toBeInTheDocument();
    expect(item).toHaveAccessibleDescription('Add an item and its quantity.');

    await user.click(item);
    await user.click(await screen.findByRole('option', { name: /PLAIN-1/ }));
    expect(
      screen.queryByText('Add an item and its quantity.'),
    ).not.toBeInTheDocument();
    expect(sent.body).toBeUndefined();
  });

  it('focuses the supplier when it alone is missing, in a purchase’s word', async () => {
    const sent = serve();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /^Buying/ }));
    await user.click(screen.getByRole('combobox', { name: 'Item' }));
    await user.click(await screen.findByRole('option', { name: /PLAIN-1/ }));
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '5');
    await user.click(screen.getByRole('button', { name: 'Raise as draft' }));

    const supplier = screen.getByRole('combobox', { name: 'Supplier' });
    expect(supplier).toHaveAccessibleDescription('Choose a supplier.');
    expect(supplier).toHaveFocus();
    expect(
      screen.getByRole('group', { name: 'Direction' }),
    ).toHaveAccessibleDescription('');
    expect(sent.body).toBeUndefined();
  });

  it('focuses the first line’s item when no line has an item and its quantity', async () => {
    const sent = serve();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /^Selling/ }));
    await user.click(screen.getByRole('combobox', { name: 'Customer' }));
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    // A quantity alone is no line, as an item alone is not.
    await user.click(screen.getByRole('button', { name: 'Add another item' }));
    await user.type(
      screen.getAllByRole('textbox', { name: 'Quantity' })[1],
      '5',
    );
    await user.click(screen.getByRole('button', { name: 'Raise as draft' }));

    const [first, second] = screen.getAllByRole('combobox', { name: 'Item' });
    expect(first).toHaveAccessibleDescription('Add an item and its quantity.');
    expect(first).toHaveFocus();
    expect(second).not.toHaveAttribute('aria-invalid', 'true');
    expect(sent.body).toBeUndefined();
  });

  /** Its item chosen, only its quantity missing: said at Quantity (review 41). */
  it('focuses the first line’s quantity when its item is chosen and only the quantity is missing', async () => {
    const sent = serve();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /^Selling/ }));
    await user.click(screen.getByRole('combobox', { name: 'Customer' }));
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    await user.click(screen.getByRole('combobox', { name: 'Item' }));
    await user.click(await screen.findByRole('option', { name: /PLAIN-1/ }));
    await user.click(screen.getByRole('button', { name: 'Raise as draft' }));

    const quantity = screen.getByRole('textbox', { name: 'Quantity' });
    expect(quantity).toHaveAccessibleDescription(
      'Add an item and its quantity.',
    );
    expect(quantity).toHaveFocus();
    expect(screen.getByRole('combobox', { name: 'Item' })).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
    expect(sent.body).toBeUndefined();

    await user.type(quantity, '5');
    expect(quantity).not.toHaveAccessibleDescription(
      'Add an item and its quantity.',
    );
  });

  /**
   * A day typed in part reads as none: refused under Expected, nothing
   * raised, as the browser's own check did before noValidate (second
   * review's C). jsdom reports no unreadable entry, so the field says it
   * has one here; each browser's own is the browser test's.
   */
  it('refuses a date typed in part under Expected, nothing raised, and raises once it is cleared', async () => {
    const sent = serve();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /^Selling/ }));
    await user.click(screen.getByRole('combobox', { name: 'Customer' }));
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    await user.click(screen.getByRole('combobox', { name: 'Item' }));
    await user.click(await screen.findByRole('option', { name: /PLAIN-1/ }));
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '5');
    const expected = screen.getByLabelText('Expected');
    Object.defineProperty(expected, 'validity', {
      configurable: true,
      value: { badInput: true },
    });
    await user.click(screen.getByRole('button', { name: 'Raise as draft' }));

    expect(expected).toHaveFocus();
    expect(expected).toHaveAccessibleDescription(
      'Type the whole date, or leave it empty.',
    );
    expect(expected).toHaveAttribute('aria-invalid', 'true');
    expect(sent.body).toBeUndefined();

    Reflect.deleteProperty(expected, 'validity');
    await user.click(screen.getByRole('button', { name: 'Raise as draft' }));
    await expect.poll(() => sent.body).toBeDefined();
    expect(sent.body).not.toHaveProperty('expectedAt');
  });

  it('reads Raising… and cannot be pressed again while it saves', async () => {
    serve();
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.post('/api/v1/orders', async () => {
        await answered;
        return HttpResponse.json({ order: { id: 'order-1' } }, { status: 201 });
      }),
    );
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /^Selling/ }));
    await user.click(screen.getByRole('combobox', { name: 'Customer' }));
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    await user.click(screen.getByRole('combobox', { name: 'Item' }));
    await user.click(await screen.findByRole('option', { name: /PLAIN-1/ }));
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '5');
    await user.click(screen.getByRole('button', { name: 'Raise as draft' }));

    expect(
      await screen.findByRole('button', { name: 'Raising…' }),
    ).toBeDisabled();
    answer();
    await screen.findByText('The order');
  });
});

/**
 * Raised, the order takes New order's place in the history however the
 * form was opened (ADR-026, amended for #818, D4a; #458's 30): Back goes to
 * the page that opened it, never to an empty form to raise it again.
 */
describe('CreateOrderPage raised', () => {
  it('leaves Back to the page that opened it, not an empty form', async () => {
    serve();
    const router = renderPage(undefined, '/');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('radio', { name: /^Buying/ }));
    await raise(user, 'Supplier');

    await act(() => router.navigate(-1));

    expect(await screen.findByText('Home')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });
});
