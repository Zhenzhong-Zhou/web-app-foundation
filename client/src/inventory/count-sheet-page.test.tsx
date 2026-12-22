import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CountSheetDetail, CountSheetLine } from '../api/types.gen';
import { atWidth } from '../test/at-width';
import { apiError } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { CountSheetPage } from './count-sheet-page';

const NOW = '2026-12-21T17:30:00.000Z';

function line(id: string, more: Partial<CountSheetLine> = {}): CountSheetLine {
  return {
    id,
    locationId: 'shelf-a3',
    locationName: 'Shelf A3',
    locationCode: 'A-03',
    locationPath: ['Main warehouse'],
    variantId: `variant-${id}`,
    productId: `product-${id}`,
    sku: id.toUpperCase(),
    description: `Item ${id}`,
    lotId: null,
    lotCode: null,
    expiresAt: null,
    expiry: null,
    unitOfMeasure: 'each',
    toCount: true,
    countedQuantity: null,
    countedByName: null,
    countedAt: null,
    countedAgain: false,
    ...more,
  };
}

const VITAMIN = line('vitc-60', {
  description: 'Vitamin C 60 ct',
  lotId: 'lot-1',
  lotCode: 'VC-0310',
  expiresAt: '2029-06-30',
  expiry: 'date',
  countedQuantity: '118.0000',
  countedByName: 'R. Chen',
  countedAt: '2026-12-21T17:20:00.000Z',
});
const BOTTLE = line('bottle-m', { description: 'Medium bottle' });
const CARTON = line('box-s', { description: 'Small carton' });

const SHEET: CountSheetDetail = {
  id: 'sheet-8',
  number: 'CNT-000008',
  status: 'counting',
  locationId: 'shelf-a3',
  locationName: 'Shelf A3',
  locationCode: 'A-03',
  locationPath: ['Main warehouse'],
  lineCount: 3,
  countedCount: 1,
  startedAt: '2026-12-21T17:12:00.000Z',
  startedByName: 'M. Zhou',
  finishedAt: null,
  finishedByName: null,
  submittedAt: null,
  submittedByName: null,
  countedAndSubmittedByOne: false,
  needsAnotherSubmitter: false,
  cancelledAt: null,
  cancelledByName: null,
  lines: [VITAMIN, BOTTLE, CARTON],
};

const COUNTER = ['stock.view', 'stock.move', 'locations.view'];

/** A server that keeps one sheet, and what was asked of it. */
function serve(first: CountSheetDetail = SHEET) {
  const kept = { sheet: first };
  const saves: { lineId: string; countedQuantity: string | null }[] = [];
  server.use(
    http.get('/api/v1/count-sheets/:id', () =>
      HttpResponse.json({ countSheet: kept.sheet }),
    ),
    http.put(
      '/api/v1/count-sheets/:id/lines/:lineId/count',
      async ({ params, request }) => {
        const { countedQuantity } = (await request.json()) as {
          countedQuantity: string | null;
        };
        const lineId = String(params.lineId);
        saves.push({ lineId, countedQuantity });
        const counted = countedQuantity !== null;
        kept.sheet = {
          ...kept.sheet,
          lines: kept.sheet.lines.map((each) =>
            each.id === lineId
              ? {
                  ...each,
                  countedQuantity,
                  countedByName: counted ? 'Owner' : null,
                  countedAt: counted ? NOW : null,
                }
              : each,
          ),
        };
        return HttpResponse.json({
          line: kept.sheet.lines.find((each) => each.id === lineId),
        });
      },
    ),
    http.post('/api/v1/count-sheets/:id/finish-counting', () => {
      kept.sheet = { ...kept.sheet, status: 'to_review' };
      return HttpResponse.json({ countSheet: kept.sheet });
    }),
  );
  return { kept, saves };
}

function renderSheet(permissions = COUNTER, state?: unknown) {
  const router = createMemoryRouter(
    [
      {
        path: '/inventory/count-sheets/:id',
        element: (
          <>
            <Link to="/elsewhere">Elsewhere</Link>
            <CountSheetPage />
          </>
        ),
      },
      { path: '*', element: <p>Another page</p> },
    ],
    {
      initialEntries: [{ pathname: '/inventory/count-sheets/sheet-8', state }],
    },
  );
  return renderWithAuth(<RouterProvider router={router} />, { permissions });
}

const field = (sku: string) =>
  screen.findByRole('textbox', { name: new RegExp(sku) });
const rowOf = async (sku: string) => (await field(sku)).closest('tr')!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('A count sheet, Counting (ADR-101, R3, R4)', () => {
  it('begins at its title once started, with its place, its progress and a field for each line', async () => {
    serve();
    renderSheet(COUNTER, { started: true });

    const title = await screen.findByRole('heading', { name: 'CNT-000008' });
    await waitFor(() => expect(title).toHaveFocus());
    expect(screen.getByText('Main warehouse › Shelf A3 (A-03)')).toBeVisible();
    expect(screen.getByText('1 of 3 counted')).toBeVisible();
    expect(await field('VITC-60')).toHaveValue('118');
    expect(await field('VITC-60')).toHaveAccessibleName(
      'Counted (each) · VITC-60 · VC-0310',
    );
    // Not a zero (R4).
    expect(await field('BOTTLE-M')).toHaveValue('');
    expect(await rowOf('BOTTLE-M')).toHaveTextContent('Not counted');
    expect(await rowOf('VITC-60')).toHaveTextContent(/Saved .*20.* · R\. Chen/);
    expect(screen.queryByText(/sent back/)).toBeNull();
    // One shelf, so no Shelf column.
    expect(screen.queryByRole('columnheader', { name: 'Shelf' })).toBeNull();
  });

  it('saves a line as its field is left, says when, and moves the progress on; zero is a count and empty clears one', async () => {
    const { saves } = serve();
    renderSheet();
    const user = userEvent.setup();

    await user.type(await field('BOTTLE-M'), '0');
    expect(saves).toEqual([]);
    await user.tab();
    await waitFor(async () =>
      expect(await rowOf('BOTTLE-M')).toHaveTextContent(/Saved .* · Owner/),
    );
    expect(screen.getByText('2 of 3 counted')).toBeVisible();
    expect(await field('BOTTLE-M')).toHaveValue('0');
    expect(screen.getByRole('status')).toHaveTextContent(/^BOTTLE-M: Saved/);

    await user.clear(await field('VITC-60'));
    await user.tab();
    await waitFor(async () =>
      expect(await rowOf('VITC-60')).toHaveTextContent('Not counted'),
    );
    expect(screen.getByText('1 of 3 counted')).toBeVisible();
    expect(saves).toEqual([
      { lineId: 'bottle-m', countedQuantity: '0' },
      { lineId: 'vitc-60', countedQuantity: null },
    ]);
  });

  it('saves nothing for a field left as it was, and refuses what is not a count at its field', async () => {
    const { saves } = serve();
    renderSheet();
    const user = userEvent.setup();

    await user.click(await field('VITC-60'));
    await user.tab();
    await user.type(await field('BOTTLE-M'), '-3');
    await user.tab();

    expect(await field('BOTTLE-M')).toBeInvalid();
    expect(await field('BOTTLE-M')).toHaveAccessibleDescription(
      'Type a number of zero or more, with up to 4 decimal places.',
    );
    expect(await field('BOTTLE-M')).toHaveValue('-3');
    expect(await rowOf('BOTTLE-M')).toHaveTextContent('Not saved');
    expect(saves).toEqual([]);
  });

  it('keeps the figure typed when it could not be saved, says why, holds Finish counting, and saves it by Try again', async () => {
    const { saves } = serve();
    server.use(
      http.put(
        '/api/v1/count-sheets/:id/lines/:lineId/count',
        () => HttpResponse.error(),
        { once: true },
      ),
    );
    renderSheet();
    const user = userEvent.setup();

    await user.type(await field('BOTTLE-M'), '500');
    await user.tab();
    const again = await screen.findByRole('button', { name: /^Try again/ });
    expect(await field('BOTTLE-M')).toHaveValue('500');
    expect(await field('BOTTLE-M')).toHaveAccessibleDescription(
      /Could not reach the server\.\s*Not saved\./,
    );

    // Leaving the page asks first.
    await user.click(screen.getByRole('link', { name: 'Elsewhere' }));
    const leaving = await screen.findByRole('dialog');
    expect(leaving).toHaveTextContent('1 count is not saved');
    await user.click(within(leaving).getByRole('button', { name: 'Stay' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Never closed over a count not saved.
    await user.click(screen.getByRole('button', { name: 'Finish counting' }));
    await waitFor(async () => expect(await field('BOTTLE-M')).toHaveFocus());
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(again);
    await waitFor(() =>
      expect(saves).toEqual([{ lineId: 'bottle-m', countedQuantity: '500' }]),
    );
    await waitFor(async () =>
      expect(await rowOf('BOTTLE-M')).toHaveTextContent(/Saved/),
    );
  });

  it('saves a figure corrected at once after the one it corrects', async () => {
    const { saves, kept } = serve();
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let first = true;
    server.use(
      http.put('/api/v1/count-sheets/:id/lines/:lineId/count', async () => {
        // The first waits; both then go on to the server above.
        if (first) {
          first = false;
          await held;
        }
        return undefined;
      }),
    );
    renderSheet();
    const user = userEvent.setup();

    await user.type(await field('BOTTLE-M'), '5{Enter}');
    expect(await rowOf('BOTTLE-M')).toHaveTextContent('Saving…');
    await user.type(await field('BOTTLE-M'), '0{Enter}');
    release();

    await waitFor(() =>
      expect(saves.map((save) => save.countedQuantity)).toEqual(['5', '50']),
    );
    await waitFor(async () =>
      expect(await rowOf('BOTTLE-M')).toHaveTextContent(/Saved/),
    );
    expect(await field('BOTTLE-M')).toHaveValue('50');
    expect(kept.sheet.lines[1].countedQuantity).toBe('50');
  });

  it('says a colleague has finished the count, and shows the sheet as it is now', async () => {
    const { kept } = serve();
    renderSheet();
    const user = userEvent.setup();
    await field('BOTTLE-M');
    kept.sheet = { ...kept.sheet, status: 'to_review' };
    server.use(
      http.put('/api/v1/count-sheets/:id/lines/:lineId/count', () =>
        apiError(409, 'Counting is finished on CNT-000008.'),
      ),
    );

    await user.type(await field('BOTTLE-M'), '500');
    await user.tab();
    expect(
      await screen.findByText('Counting is finished on CNT-000008.', {
        selector: 'td *',
      }),
    ).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: /^Show the sheet as it is now/ }),
    );

    expect(
      await screen.findByText('Counting is finished and waits for review.'),
    ).toBeVisible();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('groups the lines by shelf, each with its path, where the place has shelves', async () => {
    const other = {
      locationId: 'shelf-a4',
      locationName: 'Shelf A4',
      locationCode: null,
    };
    serve({
      ...SHEET,
      locationId: 'main',
      locationName: 'Main warehouse',
      locationCode: null,
      locationPath: [],
      lines: [VITAMIN, line('zn-100', other), line('zn-200', other)],
    });
    renderSheet();

    expect(
      await screen.findByRole('columnheader', { name: 'Shelf' }),
    ).toBeVisible();
    expect(await rowOf('ZN-100')).toHaveTextContent(
      'Main warehouse › Shelf A4',
    );
    expect(await field('ZN-100')).toHaveAccessibleName(
      'Counted (each) · ZN-100 · Main warehouse › Shelf A4',
    );
    const group = async (sku: string) => (await rowOf(sku)).closest('tbody');
    expect(await group('ZN-100')).toBe(await group('ZN-200'));
    expect(await group('ZN-100')).not.toBe(await group('VITC-60'));
  });

  it('shows the counts greyed, with whom to ask, to a role that may not move stock', async () => {
    serve();
    server.use(
      http.get('/api/v1/account/membership', () =>
        HttpResponse.json({ whomToAsk: [{ name: 'M. Zhou' }] }),
      ),
    );
    renderSheet(['stock.view', 'locations.view']);

    expect(await field('VITC-60')).toBeDisabled();
    expect(await field('VITC-60')).toHaveValue('118');
    expect(
      await screen.findByText(
        'Your role does not include counting stock. To do that, ask M. Zhou.',
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Finish counting' }),
    ).toBeNull();
  });

  it('puts the lines sent back first, to be counted again, and the others after them as text', async () => {
    serve({
      ...SHEET,
      lines: [
        { ...VITAMIN, toCount: false },
        { ...CARTON, toCount: false },
        { ...BOTTLE, countedAgain: true },
      ],
    });
    renderSheet();

    expect(await screen.findAllByRole('textbox')).toHaveLength(1);
    // Who sent it back is not said: the sheet keeps no name for it (S6a).
    expect(
      screen.getByText('1 line was sent back to be counted again.'),
    ).toBeVisible();
    expect(await field('BOTTLE-M')).toHaveValue('');
    expect(await rowOf('BOTTLE-M')).toHaveTextContent('Count again');
    const rows = screen.getAllByRole('row').map((row) => row.textContent);
    expect(rows[1]).toContain('BOTTLE-M');
    expect(rows[2]).toBe(
      'The other 2 lines do not need counting again: 1 saved, 1 not counted.',
    );
    expect(rows[3]).toContain('VITC-60');
    expect(rows[3]).toContain('118');
    expect(rows[4]).toContain('BOX-S');
  });
});

describe('Finish counting (ADR-101, E1a, R4)', () => {
  it('names the lines not counted, closes the counts, and lands on the title, waiting for review', async () => {
    serve();
    renderSheet();
    const user = userEvent.setup();

    const button = await screen.findByRole('button', {
      name: 'Finish counting',
    });
    await user.click(button);
    const dialog = await screen.findByRole('dialog', {
      name: 'Finish counting?',
    });
    expect(dialog).toHaveTextContent('1 of 3 lines are counted.');
    expect(dialog).toHaveTextContent(
      '2 lines are not counted and keep their recorded quantity:',
    );
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Medium bottle · BOTTLE-M', 'Small carton · BOX-S']);

    await user.click(
      within(dialog).getByRole('button', { name: 'Keep counting' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await field('BOTTLE-M')).toBeEnabled();

    await user.click(button);
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Finish counting',
      }),
    );
    expect(
      await screen.findByText('Counting is finished and waits for review.'),
    ).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'CNT-000008' })).toHaveFocus(),
    );
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByRole('row', { name: /VITC-60/ })).toHaveTextContent(
      '118',
    );
  });

  it('names ten lines at most, then how many more', async () => {
    serve({
      ...SHEET,
      lines: Array.from({ length: 22 }, (_, index) => line(`item-${index}`)),
    });
    renderSheet();
    const user = userEvent.setup();
    await user.click(
      await screen.findByRole('button', { name: 'Finish counting' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(10);
    expect(dialog).toHaveTextContent('and 12 more');
  });

  it('waits for a count on its way, and keeps the counts open when that one is not saved', async () => {
    const { kept } = serve();
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    server.use(
      http.put('/api/v1/count-sheets/:id/lines/:lineId/count', async () => {
        await held;
        return HttpResponse.error();
      }),
    );
    renderSheet();
    const user = userEvent.setup();

    await user.type(await field('BOTTLE-M'), '500');
    await user.click(screen.getByRole('button', { name: 'Finish counting' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: 'Finish counting' }),
    );
    expect(
      await within(dialog).findByRole('button', { name: 'Finishing…' }),
    ).toBeDisabled();
    release();

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(async () => expect(await field('BOTTLE-M')).toHaveFocus());
    expect(await field('BOTTLE-M')).toHaveValue('500');
    expect(kept.sheet.status).toBe('counting');
  });
});

describe('A count typed and never left', () => {
  it('saves a count typed in a field that went before it was left, as when a phone is turned, before counting is finished', async () => {
    const { saves } = serve();
    renderSheet();
    const user = userEvent.setup();
    // Typed, and nothing left: Finish counting pressed with no blur, as
    // where the field has gone.
    fireEvent.change(await field('BOTTLE-M'), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Finish counting' }));

    const dialog = await screen.findByRole('dialog');
    await user.click(
      within(dialog).getByRole('button', { name: 'Finish counting' }),
    );
    expect(
      await screen.findByText('Counting is finished and waits for review.'),
    ).toBeVisible();
    expect(saves).toEqual([{ lineId: 'bottle-m', countedQuantity: '500' }]);
  });
});

describe('A count sheet on a phone (ADR-101, R3)', () => {
  it('is a card for each line, its field labelled with its unit and opening the number pad', async () => {
    serve();
    atWidth(390);
    renderSheet();
    const user = userEvent.setup();

    expect(await field('BOTTLE-M')).toHaveAttribute('inputmode', 'decimal');
    expect(screen.queryByRole('table')).toBeNull();
    const card = (await field('BOTTLE-M')).closest('li')!;
    expect(
      within(card).getByText('Counted (each)', { selector: 'label' }),
    ).toBeVisible();
    expect(card).toHaveTextContent('Not counted');

    await user.type(await field('BOTTLE-M'), '500{Enter}');
    await waitFor(() => expect(card).toHaveTextContent(/Saved .* · Owner/));
  });
});

describe('A count sheet that did not load', () => {
  it('says it does not exist, with the way to the list', async () => {
    server.use(
      http.get('/api/v1/count-sheets/:id', () => apiError(404, 'No such')),
    );
    renderSheet();
    expect(
      await screen.findByText('This count sheet doesn’t exist'),
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'Go to Count sheets' }),
    ).toHaveAttribute('href', '/inventory/count-sheets');
  });
});
