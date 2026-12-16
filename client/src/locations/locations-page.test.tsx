import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { Location } from '../api/types.gen';
import { apiError, HOLDER_PLACES } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { LocationsPage } from './locations-page';

const SITE: Location = {
  id: 'loc-site',
  type: 'site',
  name: 'Richmond',
  code: 'RICH',
  parentId: null,
  isAvailable: true,
  isActive: true,
  holder: null,
  address: null,
};

describe('LocationsPage', () => {
  function renderAs(permissions: string[]) {
    server.use(http.get('/api/v1/locations', () => HttpResponse.json([SITE])));
    renderWithAuth(
      <MemoryRouter>
        <LocationsPage />
      </MemoryRouter>,
      { permissions },
    );
  }

  // Add inside makes a location, which the server allows on
  // locations.create alone.
  it('offers Add inside to someone who may add locations, not only change them', async () => {
    renderAs(['locations.view', 'locations.create']);

    expect(
      await screen.findByRole('button', { name: 'Add inside' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Edit' }),
    ).not.toBeInTheDocument();
  });

  // Its stock moves to another location: none can be added inside one
  // that holds stock (#148).
  it('says, adding inside a location, that its stock moves elsewhere first', async () => {
    renderAs(['locations.view', 'locations.create']);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Add inside' }));

    expect(
      await screen.findByRole('dialog', { name: 'Add inside Richmond' }),
    ).toHaveTextContent(
      'Richmond will stop holding stock directly. Anything already there has to move to another location first.',
    );
  });

  // #855's refusal at the field it refuses, focus on it (K10).
  it('says at Inside that the location chosen holds stock, focus on Inside', async () => {
    const SHELF: Location = {
      ...SITE,
      id: 'loc-shelf',
      type: 'shelf',
      name: 'Overflow',
      code: null,
    };
    server.use(
      http.get('/api/v1/locations', () => HttpResponse.json([SITE, SHELF])),
      http.patch('/api/v1/locations/loc-shelf', () =>
        apiError(
          409,
          'Richmond (RICH) holds stock, so no location can go inside it. Choose another for Inside, or move its stock to another location first.',
          'parent_holds_stock',
        ),
      ),
    );
    renderWithAuth(
      <MemoryRouter>
        <LocationsPage />
      </MemoryRouter>,
      { permissions: ['locations.view', 'locations.update'] },
    );
    const user = userEvent.setup();

    await user.click(
      (await screen.findAllByRole('button', { name: 'Edit' }))[1]!,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit Overflow' });
    await user.click(within(dialog).getByRole('combobox', { name: /Inside/ }));
    await user.click(await screen.findByRole('option', { name: /Richmond/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    const inside = within(dialog).getByRole('combobox', { name: /Inside/ });
    await vi.waitFor(() => expect(inside).toHaveFocus());
    expect(inside).toHaveAccessibleDescription(
      /^Richmond \(RICH\) holds stock, so no location can go inside it\./,
    );
    expect(within(dialog).queryByRole('alert')).toBeNull();
  });

  // Made by a lent record and kept by it (ADR-099, R1): apart from the
  // tree, with no Edit, Address or Add inside, and never a parent.
  it('lists the places that stand for whoever holds goods lent apart, under With others, with nothing to change', async () => {
    server.use(
      http.get('/api/v1/locations', () =>
        HttpResponse.json([SITE, ...HOLDER_PLACES]),
      ),
    );
    renderWithAuth(
      <MemoryRouter>
        <LocationsPage />
      </MemoryRouter>,
      {
        permissions: ['locations.view', 'locations.create', 'locations.update'],
      },
    );
    const user = userEvent.setup();

    const apart = await screen.findByRole('region', { name: 'With others' });
    expect(apart).toHaveTextContent(
      'A lent record or a consignment record makes these places the first time goods go to whoever holds them. Their goods move only on such a record, in Lent and borrowed.',
    );
    expect(within(apart).getByText('With Acme Retail')).toBeInTheDocument();
    expect(within(apart).getByText('With our own people')).toBeInTheDocument();
    expect(within(apart).queryAllByRole('button')).toEqual([]);
    // The site's own row keeps its buttons; it alone has them.
    expect(screen.getAllByRole('button', { name: 'Edit' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Add inside' })).toHaveLength(
      1,
    );

    // Never a parent to move a place into.
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit Richmond' });
    await user.click(within(dialog).getByRole('combobox', { name: /Inside/ }));
    expect(
      screen.queryByRole('option', { name: /Acme Retail|Our own people/ }),
    ).toBeNull();
  });

  // What moved on a shelf, in one tap from its row (#853): a place that
  // holds stock, the only kind Movements filters to, for whoever may see
  // stock; its whole path names where the link leads.
  it('makes a place that holds stock a link to Movements at it, for whoever may see stock (#853)', async () => {
    const SHELF: Location = {
      ...SITE,
      id: 'loc-shelf',
      type: 'shelf',
      name: 'Shelf 1-A',
      code: '1A',
      parentId: SITE.id,
    };
    server.use(
      http.get('/api/v1/locations', () => HttpResponse.json([SITE, SHELF])),
    );
    const view = renderWithAuth(
      <MemoryRouter>
        <LocationsPage />
      </MemoryRouter>,
      { permissions: ['locations.view', 'stock.view'] },
    );

    const shelf = await screen.findByRole('link', { name: /^Shelf 1-A/ });
    // Named by what it shows, described by where it leads (K28).
    expect(shelf).toHaveAccessibleDescription(
      'Movements at Richmond › Shelf 1-A (1A)',
    );
    expect(shelf).toHaveAttribute('href', '/movements?locationId=loc-shelf');
    // The site holds the shelf, not stock: Movements has nothing there.
    expect(screen.getAllByRole('link')).toHaveLength(1);
    view.unmount();

    // Movements is stock.view's: without it, no place is a link.
    renderAs(['locations.view']);
    expect(await screen.findByText('Richmond')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('keeps Add inside from someone who may only change locations', async () => {
    renderAs(['locations.view', 'locations.update']);

    expect(
      await screen.findByRole('button', { name: 'Edit' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Add inside' }),
    ).not.toBeInTheDocument();
  });
});
