import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { Partner } from '../api/types.gen';
import { ToastProvider } from '../components/toast-provider';
import { partnerRow } from '../test/factories';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { PartnersPage } from './partners-page';

function partner(name: string, counts: Partial<Partner> = {}): Partner {
  return partnerRow({ id: name, name, ...counts });
}

function renderAt(address: string) {
  return renderWithAuth(
    <MemoryRouter initialEntries={[address]}>
      <PartnersPage />
      <Address />
    </MemoryRouter>,
    { permissions: ['partners.view'] },
  );
}

/** A partner's page, as far as a test of the list needs it: where, and Back. */
function PartnerPage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output aria-label="Where">{pathname}</output>
      <button type="button" onClick={() => void navigate(-1)}>
        Back
      </button>
    </>
  );
}

/** The address as the list last wrote it. */
function Address() {
  const { search } = useLocation();
  return <output aria-label="Address">{search}</output>;
}

const names = () =>
  within(screen.getAllByRole('rowgroup')[1])
    .getAllByRole('link')
    .map((link) => link.textContent);

/**
 * Searched on the server (ADR-056, amended), as Products is: the page sends
 * what is typed and shows what comes back, in the order it comes.
 */
describe('PartnersPage', () => {
  it('asks with the address’s search, and lists the answer in its order', async () => {
    const asked: (string | null)[] = [];
    server.use(
      http.get('/api/v1/partners', ({ request }) => {
        asked.push(new URL(request.url).searchParams.get('search'));
        // The exact match first, then the one that has it inside, as the
        // server ranks them, and neither spelled as typed.
        return HttpResponse.json([
          partner('Pharmacie Saint-Laurent'),
          partner('Coopérative du Bas-Saint-Laurent'),
        ]);
      }),
    );

    renderAt('/partners?search=pharmacie%20saint%20laurent');

    expect(
      await screen.findByRole('link', { name: 'Pharmacie Saint-Laurent' }),
    ).toBeVisible();
    expect(asked).toEqual(['pharmacie saint laurent']);
    expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue(
      'pharmacie saint laurent',
    );
    expect(names()).toEqual([
      'Pharmacie Saint-Laurent',
      'Coopérative du Bas-Saint-Laurent',
    ]);
  });

  it('asks again once typing stops, and drops an answer that comes after a newer one', async () => {
    const user = userEvent.setup();
    let answerFirst: () => void = () => undefined;
    const firstAnswered = new Promise<void>((resolve) => {
      answerFirst = resolve;
    });
    const asked: (string | null)[] = [];
    server.use(
      http.get('/api/v1/partners', async ({ request }) => {
        const search = new URL(request.url).searchParams.get('search');
        asked.push(search);
        if (search === 'md') {
          await firstAnswered;
          return HttpResponse.json([partner('Medline')]);
        }
        return HttpResponse.json(
          search === 'mdyf'
            ? [partner('明德药房')]
            : [partner('Old Mill Herbs')],
        );
      }),
    );

    renderAt('/partners');
    await screen.findByRole('link', { name: 'Old Mill Herbs' });

    const box = screen.getByRole('searchbox', { name: 'Search' });
    await user.type(box, 'md');
    await expect.poll(() => asked).toEqual([null, 'md']);
    await user.type(box, 'yf');

    expect(await screen.findByRole('link', { name: '明德药房' })).toBeVisible();
    expect(asked).toEqual([null, 'md', 'mdyf']);

    answerFirst();
    // Every chance for the late answer to land before checking it didn't.
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(names()).toEqual(['明德药房']);
  });

  it('says nothing matches for an empty answer to a search', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/partners', ({ request }) =>
        HttpResponse.json(
          new URL(request.url).searchParams.has('search')
            ? []
            : [partner('Old Mill Herbs')],
        ),
      ),
    );

    renderAt('/partners');
    await screen.findByRole('link', { name: 'Old Mill Herbs' });

    await user.type(screen.getByRole('searchbox', { name: 'Search' }), '药');
    expect(
      await screen.findByText('Nothing matches that search.'),
    ).toBeVisible();
  });

  /**
   * Each partner's labels (ADR-026, amended for #818, R4), by what the
   * server says it counts as, its mark or its orders and runs: a column
   * of its own, a dash for neither.
   */
  it('shows each partner’s labels, Customer and Supplier, in a column of their own', async () => {
    server.use(
      http.get('/api/v1/partners', () =>
        HttpResponse.json([
          partner('Northside Pharmacy', { countsAsCustomer: true }),
          partner('Prairie Naturals Wholesale', {
            isCustomer: true,
            countsAsCustomer: true,
            countsAsSupplier: true,
          }),
          partner('Prospect Health Foods'),
        ]),
      ),
    );

    renderAt('/partners');
    await screen.findByRole('link', { name: 'Northside Pharmacy' });

    expect(
      screen.getByRole('columnheader', { name: 'Counts as' }),
    ).toBeVisible();
    const labels = (name: string) =>
      within(screen.getByRole('row', { name: new RegExp(name) })).getAllByRole(
        'cell',
      )[3].textContent;
    expect(labels('Northside Pharmacy')).toBe('Customer');
    expect(labels('Prairie Naturals Wholesale')).toBe('CustomerSupplier');
    expect(labels('Prospect Health Foods')).toBe('—');
  });

  /**
   * Customers or Suppliers (R12): asked of the server, which narrows by
   * its one rule, and kept in the address as the search is, so Back from
   * a partner and a link land on the list as it was. One at a time;
   * pressed again, everyone.
   */
  it('narrows to the customers or the suppliers, asked of the server and kept in the address', async () => {
    const user = userEvent.setup();
    const asked: string[] = [];
    server.use(
      http.get('/api/v1/partners', ({ request }) => {
        const kind = new URL(request.url).searchParams.get('kind');
        asked.push(new URL(request.url).search);
        return HttpResponse.json(
          kind === 'customer'
            ? [partner('Northside Pharmacy', { countsAsCustomer: true })]
            : kind === 'supplier'
              ? [partner('Cascade Botanicals', { countsAsSupplier: true })]
              : [],
        );
      }),
    );

    renderAt('/partners?kind=customer&search=north');
    expect(
      await screen.findByRole('link', { name: 'Northside Pharmacy' }),
    ).toBeVisible();
    expect(asked).toEqual(['?kind=customer&search=north']);
    expect(screen.getByRole('button', { name: 'Customers' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Suppliers' }));
    expect(
      await screen.findByRole('link', { name: 'Cascade Botanicals' }),
    ).toBeVisible();
    expect(screen.getByRole('status', { name: 'Address' })).toHaveTextContent(
      '?kind=supplier&search=north',
    );
    expect(screen.getByRole('button', { name: 'Customers' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await user.click(screen.getByRole('button', { name: 'Suppliers' }));
    expect(
      await screen.findByText('Nothing matches that search.'),
    ).toBeVisible();
    expect(screen.getByRole('status', { name: 'Address' })).toHaveTextContent(
      '?search=north',
    );
  });

  /**
   * No results names the filter and the search on, with one button that
   * clears them (design language, States), as Supplier returns names its
   * own (review 36 of #818's).
   */
  it('says no partner matches for a filter that leaves nobody', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/partners', ({ request }) =>
        HttpResponse.json(
          new URL(request.url).search ? [] : [partner('Old Mill Herbs')],
        ),
      ),
    );

    renderAt('/partners?kind=supplier&search=zzz');

    expect(
      await screen.findByText('No partners match: Suppliers and “zzz”.'),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Show all partners' }));

    expect(await screen.findByText('Old Mill Herbs')).toBeVisible();
    expect(
      screen.getByRole('status', { name: 'Address' }),
    ).toBeEmptyDOMElement();
  });

  /** A filter on is a chip under the row, its × taking it off (Filters). */
  it('shows Customers or Suppliers as a chip under the row, its × taking it off', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/partners', () =>
        HttpResponse.json([partner('Old Mill Herbs')]),
      ),
    );

    renderAt('/partners?kind=customer');
    await screen.findByText('Old Mill Herbs');
    await user.click(
      screen.getByRole('button', { name: 'Remove filter: Customers' }),
    );

    expect(
      screen.queryByRole('button', { name: 'Remove filter: Customers' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Customers' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  /**
   * The export writes what the list shows (ADR-057): its search, its
   * customers or suppliers, and Retired, which the list applies itself.
   */
  it('exports what the list shows, its search, Customers or Suppliers and Retired', async () => {
    const user = userEvent.setup();
    URL.createObjectURL = vi.fn(() => 'blob:export');
    URL.revokeObjectURL = vi.fn();
    const clicked = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const exported: string[] = [];
    server.use(
      http.get('/api/v1/partners', () =>
        HttpResponse.json([partner('Old Mill Herbs')]),
      ),
      http.get('/api/v1/partners/export', ({ request }) => {
        exported.push(new URL(request.url).search);
        return new HttpResponse('\uFEFFName\r\n', {
          headers: { 'Content-Type': 'text/csv; charset=utf-8' },
        });
      }),
    );

    try {
      renderAt('/partners?search=mill');
      await screen.findByText('Old Mill Herbs');
      await user.click(screen.getByRole('button', { name: /Retired/ }));
      await user.click(screen.getByRole('button', { name: 'Export' }));

      await expect.poll(() => exported).toEqual(['?retired=true&search=mill']);

      await user.click(screen.getByRole('button', { name: 'Suppliers' }));
      await user.click(screen.getByRole('button', { name: 'Export' }));

      await expect
        .poll(() => exported)
        .toEqual([
          '?retired=true&search=mill',
          '?kind=supplier&retired=true&search=mill',
        ]);
    } finally {
      clicked.mockRestore();
    }
  });

  /**
   * On the floor's browsers, Chrome 111 and Safari 16.4, URLSearchParams
   * has no `size` (Chrome 113, Safari 17), which lint cannot see when read
   * from a variable: the export keeps its filters there too (#197).
   */
  it('exports the list’s filters where URLSearchParams has no size', async () => {
    const user = userEvent.setup();
    URL.createObjectURL = vi.fn(() => 'blob:export');
    URL.revokeObjectURL = vi.fn();
    const clicked = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const size = Object.getOwnPropertyDescriptor(
      URLSearchParams.prototype,
      'size',
    );
    Object.defineProperty(URLSearchParams.prototype, 'size', {
      configurable: true,
      get: () => undefined,
    });
    const exported: string[] = [];
    server.use(
      http.get('/api/v1/partners', () =>
        HttpResponse.json([partner('Old Mill Herbs')]),
      ),
      http.get('/api/v1/partners/export', ({ request }) => {
        exported.push(new URL(request.url).search);
        return new HttpResponse('﻿Name\r\n', {
          headers: { 'Content-Type': 'text/csv; charset=utf-8' },
        });
      }),
    );

    try {
      renderAt('/partners?kind=customer');
      await screen.findByText('Old Mill Herbs');
      await user.click(screen.getByRole('button', { name: 'Export' }));

      await expect.poll(() => exported).toEqual(['?kind=customer']);
    } finally {
      clicked.mockRestore();
      if (size) Object.defineProperty(URLSearchParams.prototype, 'size', size);
    }
  });

  /**
   * Once added, the partner's page opens in the list's place, as the
   * amendment for #818's interaction table lands it and Add item does
   * (design-language.md, "After saving"); Back returns to Partners.
   */
  it('opens the partner’s page once added, Back returning to Partners', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/partners', () => HttpResponse.json([])),
      http.post('/api/v1/partners', () =>
        HttpResponse.json(
          { partner: { id: 'partner-9', name: 'Westside Apothecary' } },
          { status: 201 },
        ),
      ),
    );

    renderWithAuth(
      <ToastProvider>
        <MemoryRouter initialEntries={['/partners']}>
          <Routes>
            <Route path="/partners" element={<PartnersPage />} />
            <Route path="/partners/:id" element={<PartnerPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
      { permissions: ['partners.view', 'partners.create'] },
    );
    await user.click(
      await screen.findByRole('button', { name: 'Add partner' }),
    );
    const dialog = screen.getByRole('dialog');
    await user.type(
      within(dialog).getByRole('textbox', { name: /^Name/ }),
      'Westside Apothecary',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Add partner' }),
    );

    expect(
      await screen.findByRole('status', { name: 'Where' }),
    ).toHaveTextContent('/partners/partner-9');
    // The message names what was added, as Add item's (review 63).
    expect(
      await screen.findByText('Added “Westside Apothecary”.'),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(
      await screen.findByRole('heading', { name: 'Partners' }),
    ).toBeVisible();
  });
});
