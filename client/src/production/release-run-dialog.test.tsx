import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { LicenceCheck, RunDetail } from '../api/types.gen';
import { apiError, HOLDER_PLACES } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { ReleaseRunDialog } from './release-run-dialog';

/**
 * The licence part of release (ADR-050): the dialog shows what release will
 * do with the recipe's licence before Release is pressed, and asks for a
 * reason only from someone who may give one. The server decides either way
 * — these cover not offering a Release that can only fail, and sending an
 * override only when one is asked for.
 */

const RUN: RunDetail = {
  id: 'run-1',
  outputVariantId: 'variant-output',
  bomId: 'bom-1',
  partnerId: null,
  locationId: 'loc-wip',
  quantityPlanned: '500.0000',
  quantityProduced: '0.0000',
  status: 'draft',
  reference: 'FOC-2610-01',
  licenceId: null,
  licenceNumber: null,
  licenceAuthority: null,
  licenceStatusAtRelease: null,
  licenceOverriddenBy: null,
  licenceOverrideReason: null,
  notes: null,
  createdAt: '2026-10-02T10:00:00.000Z',
  licenceOverriddenByName: null,
  lines: [],
  componentLots: [],
  outputExpiry: null,
  outputLots: [],
};

const LICENCE = {
  id: 'licence-1',
  number: '80012345',
  authority: 'Health Canada',
  issuedAt: null,
  expiresAt: '2026-09-01',
};

/** Serves the plan with the given check, and records what release is sent. */
function serve(licenceCheck: LicenceCheck) {
  const sent: Record<string, unknown>[] = [];
  const plans: string[] = [];

  server.use(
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
    http.get('/api/v1/production-orders/:id/issue-plan', ({ request }) => {
      plans.push(request.url);
      return HttpResponse.json({ lines: [], licenceCheck });
    }),
    http.post('/api/v1/production-orders/:id/release', async ({ request }) => {
      sent.push((await request.json()) as Record<string, unknown>);
      return HttpResponse.json({ lines: [] });
    }),
  );

  return Object.assign(sent, { plans });
}

async function openWithSource(canOverrideLicence: boolean) {
  const user = userEvent.setup();

  renderWithAuth(
    <ReleaseRunDialog
      open
      run={RUN}
      canOverrideLicence={canOverrideLicence}
      canAttachRecipe
      onClose={() => undefined}
      onReleased={() => undefined}
    />,
  );

  await user.click(await screen.findByLabelText(/Pick components from/));
  await user.click(await screen.findByRole('option', { name: 'SHELF' }));

  return user;
}

describe('ReleaseRunDialog licence', () => {
  it('asks the person who may override for a reason, and sends it', async () => {
    const sent = serve({
      licence: LICENCE,
      status: 'expired',
      outcome: 'override',
    });
    const user = await openWithSource(true);

    expect(await screen.findByText(/expired on/)).toBeInTheDocument();

    const release = screen.getByRole('button', { name: 'Release' });
    expect(release).toBeDisabled();

    await user.type(
      screen.getByLabelText(/Reason for releasing anyway/),
      'Renewal filed 3 Sept',
    );
    expect(release).toBeEnabled();

    await user.click(release);

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].licenceOverride).toEqual({ reason: 'Renewal filed 3 Sept' });
  });

  it('does not offer Release to someone who cannot override', async () => {
    serve({ licence: LICENCE, status: 'expired', outcome: 'override' });
    await openWithSource(false);

    expect(
      await screen.findByText(/needs an override from someone allowed/),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Reason for releasing anyway/),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Release' })).toBeDisabled();
  });

  it('refuses a withdrawn licence with no way round it', async () => {
    serve({
      licence: { ...LICENCE, expiresAt: null },
      status: 'withdrawn',
      outcome: 'block',
    });
    await openWithSource(true);

    expect(await screen.findByText(/has been withdrawn/)).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Reason for releasing anyway/),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Release' })).toBeDisabled();
  });

  // Sent when not asked for, the server would still demand the permission.
  it('sends no override for a current licence', async () => {
    const sent = serve({
      licence: { ...LICENCE, expiresAt: null },
      status: 'current',
      outcome: 'allow',
    });
    const user = await openWithSource(true);

    expect(await screen.findByText(/current\./)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Release' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].licenceOverride).toBeUndefined();
  });

  // A business making nothing regulated never meets any of this.
  it('says nothing about licences for a recipe that needs none', async () => {
    const { plans } = serve({
      licence: null,
      status: 'none',
      outcome: 'allow',
    });
    await openWithSource(true);

    await expect.poll(() => plans.length).toBe(1);
    expect(screen.queryByText(/licence/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Release' })).toBeEnabled();
  });
});

/**
 * Pick components from offers only a place that can hold stock and may be
 * picked from: an active leaf (ADR-024), not kept apart (ADR-042), each as
 * its path, as Receive stock does (#666).
 */
describe('ReleaseRunDialog places', () => {
  // Never a place that stands for whoever holds goods lent, by the one
  // read of places as well as by its being not available (ADR-099, R1).
  it('offers only active, available places of our own that hold stock, each as its path', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/locations', () =>
        HttpResponse.json([
          ...[
            {
              id: 'loc-hq',
              name: 'Headquarters Office',
              code: null,
              parentId: null,
            },
            {
              id: 'loc-back',
              name: 'Back Area',
              code: null,
              parentId: 'loc-hq',
            },
            {
              id: 'loc-ca',
              name: 'CA Product',
              code: 'CA',
              parentId: 'loc-back',
            },
            {
              id: 'loc-old',
              name: 'Old Shelf',
              code: null,
              parentId: 'loc-back',
            },
            {
              id: 'loc-qc',
              name: 'Quarantine',
              code: null,
              parentId: 'loc-back',
            },
          ].map((place) => ({
            ...place,
            isActive: place.id !== 'loc-old',
            isAvailable: place.id !== 'loc-qc',
            holder: null,
          })),
          ...HOLDER_PLACES,
        ]),
      ),
    );

    renderWithAuth(
      <ReleaseRunDialog
        open
        run={RUN}
        canOverrideLicence={false}
        canAttachRecipe
        onClose={() => undefined}
        onReleased={() => undefined}
      />,
    );

    await user.click(await screen.findByLabelText(/Pick components from/));
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Headquarters Office › Back Area › CA Product (CA)',
    ]);
  });
});

/**
 * A run planned without a recipe has one attached at release, which is a
 * change to the plan (production.create). Someone who may release but not
 * plan is told so, never offered recipes the server would refuse to attach.
 */
describe('ReleaseRunDialog without a recipe', () => {
  it('tells someone who may not plan runs who attaches one, and asks for no recipes', async () => {
    const recipes: string[] = [];
    server.use(
      http.get('/api/v1/locations', () => HttpResponse.json([])),
      http.get('/api/v1/boms', ({ request }) => {
        recipes.push(request.url);
        return HttpResponse.json([]);
      }),
    );

    renderWithAuth(
      <ReleaseRunDialog
        open
        run={{ ...RUN, bomId: null }}
        canOverrideLicence={false}
        canAttachRecipe={false}
        onClose={() => undefined}
        onReleased={() => undefined}
      />,
    );

    expect(
      await screen.findByText(/attaching one is for whoever may plan runs/),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/Recipe/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Release' })).toBeDisabled();
    expect(recipes).toEqual([]);
  });

  /**
   * A run planned without a recipe is given one here, by whoever may plan
   * runs. Each version's yield is read as a list shows it.
   */
  it('offers the item’s recipes for a run planned without one, each yield as a list reads it', async () => {
    serve({ licence: null, status: 'none', outcome: 'allow' });
    server.use(
      http.get('/api/v1/boms', () =>
        HttpResponse.json([
          {
            id: 'bom-active',
            outputVariantId: RUN.outputVariantId,
            version: 2,
            status: 'active',
            outputQuantity: '1000.0000',
          },
        ]),
      ),
    );

    renderWithAuth(
      <ReleaseRunDialog
        open
        run={{ ...RUN, bomId: null }}
        canOverrideLicence={false}
        canAttachRecipe
        onClose={() => undefined}
        onReleased={() => undefined}
      />,
    );

    expect(
      await screen.findByRole('combobox', { name: 'Recipe' }),
    ).toHaveTextContent('v2 — active, makes 1,000 per batch');
  });

  // Promote, the word the recipe's own button says, since a draft is not
  // offered here (#148).
  it('says to create a recipe and promote it when the item has none', async () => {
    serve({ licence: null, status: 'none', outcome: 'allow' });
    server.use(http.get('/api/v1/boms', () => HttpResponse.json([])));

    renderWithAuth(
      <ReleaseRunDialog
        open
        run={{ ...RUN, bomId: null }}
        canOverrideLicence={false}
        canAttachRecipe
        onClose={() => undefined}
        onReleased={() => undefined}
      />,
    );

    expect(
      await screen.findByText(
        'There is no recipe for this item yet. Create one on the item’s page and promote it, then release.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Release' })).toBeDisabled();
  });

  /**
   * The recipes are read as Plan a run reads them (#290): while they come,
   * nothing says there is none, and a read that fails says so, with Try
   * again beside the words, never that the item has no recipe.
   */
  it('says nothing of there being no recipe while the item’s recipes come', async () => {
    serve({ licence: null, status: 'none', outcome: 'allow' });
    let asked = false;
    server.use(
      http.get('/api/v1/boms', async () => {
        asked = true;
        await delay('infinite');
        return HttpResponse.json([]);
      }),
    );

    renderWithAuth(
      <ReleaseRunDialog
        open
        run={{ ...RUN, bomId: null }}
        canOverrideLicence={false}
        canAttachRecipe
        onClose={() => undefined}
        onReleased={() => undefined}
      />,
    );

    await expect.poll(() => asked).toBe(true);
    expect(
      screen.queryByText(/no recipe for this item/),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Release' })).toBeDisabled();
  });

  it('says the item’s recipes could not be loaded, and offers them again on Try again', async () => {
    serve({ licence: null, status: 'none', outcome: 'allow' });
    let reads = 0;
    server.use(
      http.get('/api/v1/boms', () => {
        reads += 1;
        return reads === 1
          ? apiError(500, 'Something went wrong')
          : HttpResponse.json([
              {
                id: 'bom-active',
                outputVariantId: RUN.outputVariantId,
                version: 1,
                status: 'active',
                outputQuantity: '1000.0000',
              },
            ]);
      }),
    );
    const user = userEvent.setup();

    renderWithAuth(
      <ReleaseRunDialog
        open
        run={{ ...RUN, bomId: null }}
        canOverrideLicence={false}
        canAttachRecipe
        onClose={() => undefined}
        onReleased={() => undefined}
      />,
    );

    const failure = await screen.findByRole('alert', { name: 'Error' });
    expect(failure).toHaveTextContent('Could not load the item’s recipes.');
    // The read failed; that is not the item having no recipe.
    expect(
      screen.queryByText(/no recipe for this item/),
    ).not.toBeInTheDocument();
    const release = screen.getByRole('button', { name: 'Release' });
    expect(release).toBeDisabled();
    expect(release).toHaveAccessibleDescription(
      'Could not load the item’s recipes.',
    );

    await user.click(
      within(failure).getByRole('button', { name: 'Try again' }),
    );

    expect(
      await screen.findByRole('combobox', { name: 'Recipe' }),
    ).toHaveTextContent('v1 — active, makes 1,000 per batch');
    expect(
      screen.queryByText('Could not load the item’s recipes.'),
    ).not.toBeInTheDocument();
    expect(reads).toBe(2);
  });
});

/**
 * Release's lots as ADR-097 draws them: Choose lots is the one table Ship
 * draws too (#282), where an expired lot is listed so it is seen, takes no
 * quantity and the line under the table says why (R3); and the shortfall
 * the plan gives is said before release, with how much there has expired
 * (S16), and for a run made where its components sit, that close takes
 * them from there (S1a).
 */
describe('ReleaseRunDialog lots', () => {
  const EXPIRED = {
    lotId: 'lot-old',
    code: 'BLEND-1910',
    expiry: 'date',
    // Long past, so the chip reads Expired whatever today is.
    expiresAt: '2019-10-26',
    onHand: '6.0000',
    take: '0',
    taken: false,
    expired: true,
  } as const;
  const LINE = {
    componentVariantId: 'variant-blend',
    sku: 'BLEND-T',
    unitOfMeasure: 'kg',
    tracksLots: true,
    supplyType: 'stocked',
    quantity: '30.0000',
    shortBy: null,
    expired: '6.0000',
    lots: [
      {
        lotId: 'lot-good',
        code: 'BLEND-2609',
        expiry: 'date',
        expiresAt: '2098-09-30',
        onHand: '60.0000',
        take: '30.0000',
        taken: true,
        expired: false,
      },
      EXPIRED,
    ],
  } as const;

  /** Serves the plan for any source, the run's own place among them. */
  function serveLots(line: Record<string, unknown>) {
    const sent: Record<string, unknown>[] = [];
    server.use(
      http.get('/api/v1/locations', () =>
        HttpResponse.json(
          [
            { id: 'loc-shelf', name: 'SHELF' },
            { id: RUN.locationId, name: 'BLENDING' },
          ].map((place) => ({
            ...place,
            code: null,
            parentId: null,
            isAvailable: true,
            isActive: true,
            holder: null,
          })),
        ),
      ),
      http.get('/api/v1/production-orders/:id/issue-plan', () =>
        HttpResponse.json({
          lines: [line],
          licenceCheck: { licence: null, status: 'none', outcome: 'allow' },
        }),
      ),
      http.post(
        '/api/v1/production-orders/:id/release',
        async ({ request }) => {
          sent.push((await request.json()) as Record<string, unknown>);
          return HttpResponse.json({ lines: [] });
        },
      ),
    );
    return sent;
  }

  // Within a router, as on the run's page: each lot is a link.
  function open() {
    renderWithAuth(
      <MemoryRouter>
        <ReleaseRunDialog
          open
          run={RUN}
          canOverrideLicence={false}
          canAttachRecipe
          onClose={() => undefined}
          onReleased={() => undefined}
        />
      </MemoryRouter>,
    );
  }

  async function pickFrom(
    user: ReturnType<typeof userEvent.setup>,
    place: string,
  ) {
    await user.click(await screen.findByLabelText(/Pick components from/));
    await user.click(await screen.findByRole('option', { name: place }));
  }

  it('lists an expired lot in Choose lots with no quantity, the line under the table saying why, and releases the lots used', async () => {
    const sent = serveLots(LINE);
    const user = userEvent.setup();
    open();
    await pickFrom(user, 'SHELF');

    const choose = await screen.findByRole('button', { name: 'Choose lots' });
    // The automatic pick, its quantity as the page writes it (#160).
    expect(screen.getByRole('dialog')).toHaveTextContent(
      /Choose lotsBLEND-2609 \(expires [^)]+\): 30Releasing/,
    );
    await user.click(choose);

    const expiredRow = screen.getByRole('row', { name: /BLEND-1910/ });
    expect(expiredRow).toHaveTextContent(/Expired [\d,]+ days ago/);
    expect(
      within(expiredRow).getByRole('link', { name: 'BLEND-1910' }),
    ).toHaveAttribute('href', '/lots/lot-old');
    expect(
      screen.queryByLabelText('Use from lot BLEND-1910'),
    ).not.toBeInTheDocument();
    expect(
      screen
        .getAllByRole('alert')
        .map((alert) => alert.textContent)
        .filter((text) => text?.startsWith('BLEND-1910')),
    ).toEqual([
      'BLEND-1910 has expired, so it cannot ship or go into a run. Write it off on Inventory with Correct the count, or ask whoever may change orders to send it back to its supplier.',
    ]);
    // Whoever releases a run here may not change orders: told whom the
    // way back to the supplier is for, and offered no link to it.
    expect(
      screen.queryByRole('link', { name: 'send it back to its supplier' }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText('Use from lot BLEND-2609')).toHaveValue(
      '30.0000',
    );

    await user.click(screen.getByRole('button', { name: 'Release' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].lots).toEqual([
      {
        componentVariantId: 'variant-blend',
        lots: [{ lotId: 'lot-good', quantity: '30.0000' }],
      },
    ]);
  });

  it('writes what a line needs and what is chosen as the page does, the fields keeping their four places (#160)', async () => {
    serveLots(LINE);
    const user = userEvent.setup();
    open();
    await pickFrom(user, 'SHELF');

    expect(await screen.findByText(/needs/)).toHaveTextContent(
      /^BLEND-T — needs 30 kg$/,
    );
    await user.click(screen.getByRole('button', { name: 'Choose lots' }));

    const field = screen.getByLabelText('Use from lot BLEND-2609');
    expect(field).toHaveValue('30.0000');
    expect(screen.getByText(/^Chosen/)).toHaveTextContent(
      /^Chosen 30 of 30 kg$/,
    );

    await user.clear(field);
    await user.type(field, '1234.5');
    expect(screen.getByText(/^Chosen/)).toHaveTextContent(
      /^Chosen 1,234\.5 of 30 kg — the amounts must add up exactly$/,
    );
  });

  it('offers no Choose lots where the run is made, saying close takes the lots then, and sends none (S1a, #777)', async () => {
    const sent = serveLots(LINE);
    const user = userEvent.setup();
    open();
    await pickFrom(user, 'BLENDING');

    expect(await screen.findByText('Already here')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Choose lots' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'Nothing moves now: close takes these lots then, earliest expiry first and never an expired one.',
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Release' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0].lots).toBeUndefined();

    // Elsewhere, Choose lots is offered and the line is not said.
    await pickFrom(user, 'SHELF');
    expect(
      await screen.findByRole('button', { name: 'Choose lots' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Already here')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Nothing moves now/)).not.toBeInTheDocument();
  });

  it('says the shortfall before release, how much there has expired, and where the run is made, that close takes them from there (S1a, S16)', async () => {
    serveLots({
      ...LINE,
      shortBy: '24.0000',
      lots: [{ ...LINE.lots[0], onHand: '6.0000', take: '6.0000' }, EXPIRED],
    });
    const user = userEvent.setup();
    open();

    await pickFrom(user, 'BLENDING');
    // As the page writes them, not 24.0000 (#160).
    expect(await screen.findByText(/24 kg short/)).toHaveTextContent(
      'This location is 24 kg short across its lots still in date: 6 kg here have expired. The run is made here, so Release moves nothing, and close takes the components from here: receive more before production starts.',
    );

    await pickFrom(user, 'SHELF');
    expect(await screen.findByText(/24 kg short/)).toHaveTextContent(
      /^This location is 24 kg short across its lots still in date: 6 kg here have expired\.$/,
    );
  });

  it('says the shortfall across all its lots where none there has expired', async () => {
    serveLots({
      ...LINE,
      shortBy: '24.0000',
      // None, written as the plan writes it (S19): the dialog says nothing.
      expired: '0.0000',
      lots: [{ ...LINE.lots[0], onHand: '6.0000', take: '6.0000' }],
    });
    const user = userEvent.setup();
    open();

    await pickFrom(user, 'SHELF');
    expect(await screen.findByText(/24 kg short/)).toHaveTextContent(
      /^This location is 24 kg short across all its lots\.$/,
    );
  });
});
