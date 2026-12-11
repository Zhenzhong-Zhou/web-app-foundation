import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { RunDetail } from '../api/types.gen';
import { apiError } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { ProductionOrderDetailPage } from './production-order-detail-page';

/**
 * The branches that matter here are all status-dependent, and reaching them
 * in the browser means planning, releasing, producing, and closing a run
 * against a real database for each one.
 */

const ALL = [
  'production.view',
  'production.create',
  'production.release',
  'production.complete',
];

const BASE: RunDetail = {
  id: 'run-1',
  outputVariantId: 'variant-output',
  bomId: 'bom-1',
  partnerId: null,
  locationId: 'loc-wip',
  quantityPlanned: '500.0000',
  quantityProduced: '0.0000',
  status: 'draft',
  reference: null,
  licenceId: null,
  licenceNumber: null,
  licenceAuthority: null,
  licenceStatusAtRelease: null,
  licenceOverriddenBy: null,
  licenceOverriddenByName: null,
  licenceOverrideReason: null,
  notes: null,
  createdAt: '2026-09-15T10:00:00.000Z',
  lines: [],
  componentLots: [],
  outputExpiry: null,
  outputLots: [],
};

const RELEASED: RunDetail = {
  ...BASE,
  status: 'released',
  lines: [
    {
      id: 'line-blend',
      componentVariantId: 'variant-plain',
      sku: 'BLEND-D3',
      unitOfMeasure: 'g',
      quantityPlanned: '1200.0000',
      quantityConsumed: '0.0000',
      supplyType: 'stocked',
      sourceLocationId: 'loc-shelf',
      externalLotCode: null,
    },
    {
      id: 'line-bottle',
      componentVariantId: 'variant-lotted',
      sku: 'BOTTLE',
      unitOfMeasure: 'each',
      quantityPlanned: '500.0000',
      quantityConsumed: '0.0000',
      supplyType: 'external',
      sourceLocationId: null,
      externalLotCode: null,
    },
  ],
};

function serve(run: RunDetail) {
  server.use(
    http.get('/api/v1/production-orders/:id', () => HttpResponse.json(run)),
  );
}

function renderPage(permissions = ALL) {
  return renderWithAuth(
    <MemoryRouter initialEntries={['/production/run-1']}>
      <Routes>
        <Route path="/production/:id" element={<ProductionOrderDetailPage />} />
      </Routes>
    </MemoryRouter>,
    { permissions },
  );
}

describe('ProductionOrderDetailPage', () => {
  it('offers only release while the run is planned', async () => {
    serve(BASE);
    renderPage();

    expect(
      await screen.findByRole('button', { name: 'Release' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Record output' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Close run' }),
    ).not.toBeInTheDocument();
  });

  it('explains that components arrive at release, not before', async () => {
    serve(BASE);
    renderPage();

    expect(
      await screen.findByText(/copied from the recipe then/),
    ).toBeInTheDocument();
  });

  it('offers output and close once released, and not release again', async () => {
    serve(RELEASED);
    renderPage();

    expect(
      await screen.findByRole('button', { name: 'Record output' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Close run' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Release' }),
    ).not.toBeInTheDocument();
  });

  /**
   * An external component has no consumed quantity because it never entered
   * our stock — showing 0 would read as "none used", which is wrong in a
   * different way.
   */
  it('shows a dash rather than zero for a component we never held', async () => {
    serve(RELEASED);
    renderPage();

    const row = (await screen.findByText('BOTTLE')).closest('tr')!;

    expect(within(row).getByText('Manufacturer')).toBeInTheDocument();
    // Not "0.0000": we never held it, so none-used would be a different claim.
    expect(within(row).getByText('—')).toBeInTheDocument();
  });

  it('warns that issued material stays put when cancelling a released run', async () => {
    serve(RELEASED);
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Cancel' }),
    );

    expect(
      await screen.findByText(/stay where the run is/),
    ).toBeInTheDocument();
  });

  it('does not warn about material when cancelling a plan', async () => {
    serve(BASE);
    renderPage();

    await userEvent.click(
      await screen.findByRole('button', { name: 'Cancel' }),
    );

    expect(await screen.findByLabelText(/Why/)).toBeInTheDocument();
    expect(screen.queryByText(/stay where the run is/)).not.toBeInTheDocument();
  });

  // The page draws Close before release gives the run its lines (#792).
  it('fills Close with the lines release added, without a reload', async () => {
    let released = false;
    server.use(
      http.get('/api/v1/production-orders/:id', () =>
        HttpResponse.json(released ? RELEASED : BASE),
      ),
      http.get('/api/v1/locations', () =>
        HttpResponse.json([
          {
            id: 'loc-shelf',
            name: 'SHELF',
            code: null,
            parentId: null,
            isAvailable: true,
            isActive: true,
            holder: null,
          },
        ]),
      ),
      http.get('/api/v1/production-orders/:id/issue-plan', () =>
        HttpResponse.json({
          lines: [],
          licenceCheck: { licence: null, status: 'none', outcome: 'allow' },
        }),
      ),
      http.post('/api/v1/production-orders/:id/release', () => {
        released = true;
        return HttpResponse.json({ lines: [] });
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Release' }));
    const release = await screen.findByRole('dialog');
    await user.click(
      await within(release).findByLabelText(/Pick components from/),
    );
    await user.click(await screen.findByRole('option', { name: 'SHELF' }));
    await user.click(within(release).getByRole('button', { name: 'Release' }));

    await user.click(await screen.findByRole('button', { name: 'Close run' }));
    const close = await screen.findByRole('dialog', { name: 'Close this run' });

    expect(within(close).getByRole('textbox')).toHaveValue('1200.0000');
  });

  // A run with no output recorded is said first, for good once closed (#788).
  it('says no output is recorded before Close, and Record output… opens Record output', async () => {
    serve(RELEASED);
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Close run' }));
    const close = await screen.findByRole('dialog', { name: 'Close this run' });

    expect(
      within(close).getByText(/No output is recorded for this run/),
    ).toBeInTheDocument();
    expect(
      within(close).queryByRole('button', { name: 'Close run' }),
    ).not.toBeInTheDocument();

    await user.click(
      within(close).getByRole('button', { name: 'Record output…' }),
    );

    expect(
      await screen.findByRole('dialog', { name: 'Record output' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('dialog', { name: 'Close this run' }),
    ).not.toBeInTheDocument();
  });

  it('closes a run with no output by Close anyway, and calls it a loss rather than a yield to check', async () => {
    let closed = false;
    server.use(
      http.get('/api/v1/production-orders/:id', () =>
        HttpResponse.json(
          closed ? { ...RELEASED, status: 'completed' } : RELEASED,
        ),
      ),
      http.post('/api/v1/production-orders/:id/close', () => {
        closed = true;
        return HttpResponse.json({
          variances: [],
          outputVariance: {
            quantityPlanned: '500.0000',
            quantityProduced: '0.0000',
            variance: -1,
          },
        });
      }),
    );
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Close run' }));
    const close = await screen.findByRole('dialog', { name: 'Close this run' });
    // Enter in a field does not close it past the warning.
    await user.type(within(close).getByRole('textbox'), '{Enter}');
    expect(closed).toBe(false);

    await user.click(
      within(close).getByRole('button', { name: 'Close anyway' }),
    );

    expect(
      await screen.findByText(/closed with no output recorded/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/yield/)).not.toBeInTheDocument();
  });

  it('closes a run with output recorded as before, with no warning', async () => {
    serve({ ...RELEASED, quantityProduced: '480.0000' });
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Close run' }));
    const close = await screen.findByRole('dialog', { name: 'Close this run' });

    expect(
      within(close).queryByText(/No output is recorded/),
    ).not.toBeInTheDocument();
    expect(
      within(close).getByRole('button', { name: 'Close run' }),
    ).toBeInTheDocument();
  });

  it('hides every action from someone who can only look', async () => {
    serve(RELEASED);
    renderPage(['production.view']);

    expect(await screen.findByText('BLEND-D3')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Record output' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Cancel' }),
    ).not.toBeInTheDocument();
  });

  /**
   * What the batch was made under, and how that licence stood at release
   * (ADR-050). The override is said where the batch is read, not only in the
   * audit log.
   */
  it('says the licence was expired at release, and who overrode it and why', async () => {
    serve({
      ...RELEASED,
      licenceId: 'licence-1',
      licenceNumber: '80012345',
      licenceAuthority: 'Health Canada',
      licenceStatusAtRelease: 'expired',
      licenceOverriddenBy: 'user-1',
      licenceOverriddenByName: 'Bob',
      licenceOverrideReason: 'renewal filed 3 Sept',
    });
    renderPage();

    expect(
      await screen.findByText(
        /expired at release, released by Bob: renewal filed 3 Sept/,
      ),
    ).toBeInTheDocument();
  });

  // A run released before the state was recorded must not pass for current.
  it('says the state was not recorded for an older run', async () => {
    serve({
      ...RELEASED,
      licenceId: 'licence-1',
      licenceNumber: '80012345',
      licenceAuthority: 'Health Canada',
    });
    renderPage();

    expect(
      await screen.findByText(/state at release not recorded/),
    ).toBeInTheDocument();
  });

  it('links the licence for whoever can read the register', async () => {
    serve({
      ...RELEASED,
      licenceId: 'licence-1',
      licenceNumber: '80012345',
      licenceAuthority: 'Health Canada',
      licenceStatusAtRelease: 'current',
    });
    renderPage([...ALL, 'product_licences.view']);

    expect(
      await screen.findByRole('link', { name: '80012345 (Health Canada)' }),
    ).toHaveAttribute('href', '/licences');
  });

  it('says a run that does not exist does not, with the way back', async () => {
    serve(BASE);
    server.use(
      http.get('/api/v1/production-orders/:id', () =>
        apiError(404, 'No such production order'),
      ),
    );

    renderPage();

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'This production run doesn’t exist',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Go to Production' }),
    ).toHaveAttribute('href', '/production');
  });

  it('keeps the server’s words for any other refusal', async () => {
    serve(BASE);
    server.use(
      http.get('/api/v1/production-orders/:id', () =>
        apiError(409, 'This run is being changed elsewhere'),
      ),
    );

    renderPage();

    expect(
      await screen.findByText('This run is being changed elsewhere'),
    ).toBeInTheDocument();
  });
});
