import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { renderWithAuth } from '../test/render-with-auth';
import { NAV_GROUPS } from './navigation';
import { SideNav } from './side-nav';

function renderNav(permissions: string[]) {
  renderWithAuth(
    <MemoryRouter>
      <SideNav />
    </MemoryRouter>,
    { permissions },
  );
}

describe('the menu', () => {
  it('offers Members and Roles beside each other to every member', () => {
    // The three every role holds (ADR-080).
    renderNav(['users.view', 'roles.view', 'organizations.view']);

    const settings = screen.getByRole('navigation', { name: 'Settings' });
    const links = [...settings.querySelectorAll('a')].map(
      (link) => link.textContent,
    );
    expect(links).toEqual(['Organization', 'Members', 'Roles']);
    expect(screen.getByRole('link', { name: 'Roles' })).toHaveAttribute(
      'href',
      '/settings/roles',
    );
  });

  // A record, which Home's Licences tile opens (ADR-091, #460).
  it('offers Licences among the records, before Items, to whoever may view them', () => {
    renderNav(['product_licences.view', 'products.view', 'partners.view']);

    const records = screen.getByRole('navigation', { name: 'Records' });
    const links = [...records.querySelectorAll('a')].map(
      (link) => link.textContent,
    );
    expect(links).toEqual(['Licences', 'Items', 'Partners']);
    expect(screen.getByRole('link', { name: 'Licences' })).toHaveAttribute(
      'href',
      '/licences',
    );
  });

  it('leaves Licences out for a role that may not view them', () => {
    renderNav(['products.view']);

    expect(
      screen.queryByRole('link', { name: 'Licences' }),
    ).not.toBeInTheDocument();
  });

  // Returns holds From customers and To suppliers, each by its own
  // permission (ADR-098, S4a): the menu shows it for either.
  it('offers Returns to a buyer with orders.view alone, and to a holder of return_authorizations.view alone', () => {
    const { unmount } = renderWithAuth(
      <MemoryRouter>
        <SideNav />
      </MemoryRouter>,
      { permissions: ['orders.view'] },
    );
    expect(screen.getByRole('link', { name: 'Returns' })).toHaveAttribute(
      'href',
      '/return-authorizations',
    );
    unmount();

    renderNav(['return_authorizations.view']);
    expect(screen.getByRole('link', { name: 'Returns' })).toBeVisible();
  });

  it('leaves Returns out for a role that may see neither of its tabs', () => {
    renderNav(['stock.view']);

    expect(
      screen.queryByRole('link', { name: 'Returns' }),
    ).not.toBeInTheDocument();
  });

  // After Returns, for whoever sees stock (ADR-099, R8).
  it('offers Lent and borrowed after Returns to whoever may see stock, and leaves it out otherwise', () => {
    const { unmount } = renderWithAuth(
      <MemoryRouter>
        <SideNav />
      </MemoryRouter>,
      { permissions: ['stock.view', 'orders.view'] },
    );
    const main = screen.getByRole('navigation', { name: 'Main' });
    const links = [...main.querySelectorAll('a')].map(
      (link) => link.textContent,
    );
    expect(links.slice(links.indexOf('Returns'))).toEqual([
      'Returns',
      'Lent and borrowed',
    ]);
    expect(
      screen.getByRole('link', { name: 'Lent and borrowed' }),
    ).toHaveAttribute('href', '/lent-records');
    unmount();

    renderNav(['orders.view']);
    expect(
      screen.queryByRole('link', { name: 'Lent and borrowed' }),
    ).not.toBeInTheDocument();
  });

  // The open rail at a MacBook's 1440 × 900 holds 22 links above a foot
  // of two lines, as the default name gives it, with 12 px to spare
  // (ADR-082; ADR-099, S67a): the browser test "the rail at 1440 × 900"
  // measures it, and this count says so in seconds, on any machine. One
  // Settings page (#513) takes Settings' six links down to one.
  it('holds no more links than the open rail has room for at 1440 × 900', () => {
    const links = NAV_GROUPS.flatMap((group) => group.items);
    expect(
      links.length,
      'The rail has no room for another link at 1440 × 900: build one Settings page (#513) first',
    ).toBeLessThanOrEqual(22);
  });

  it('leaves Members and Roles out with no organization, which grants nothing (#169)', () => {
    renderNav([]);

    expect(screen.getByRole('link', { name: 'Home' })).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Members' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Roles' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: 'Settings' }),
    ).not.toBeInTheDocument();
  });
});
