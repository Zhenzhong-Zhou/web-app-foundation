import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { Location } from '../api/types.gen';
import { HOLDER_PLACES } from '../test/handlers';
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
      'A lent record makes these places the first time goods go to whoever holds them. Their goods move only on that record, in Lent and borrowed.',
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
