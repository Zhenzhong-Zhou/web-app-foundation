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

  it('keeps the counts open when a save was refused while its confirm was open, and goes back to that field', async () => {
    const { kept } = serve();
    let refuse = () => {};
    const held = new Promise<void>((resolve) => (refuse = resolve));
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
    refuse();
    // Answered, behind the confirm, before its button is pressed.
    await screen.findByText(/Could not reach the server/, {
      selector: 'td *',
    });
    await user.click(
      within(dialog).getByRole('button', { name: 'Finish counting' }),
    );

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(async () => expect(await field('BOTTLE-M')).toHaveFocus());
    expect(await field('BOTTLE-M')).toHaveValue('500');
    expect(screen.getByRole('button', { name: /^Try again/ })).toBeVisible();
    expect(kept.sheet.status).toBe('counting');
  });

  /** A colleague's count on the carton, which this page has not read. */
  const countedByColleague = (sheet: CountSheetDetail): CountSheetDetail => ({
    ...sheet,
    lines: sheet.lines.map((each) =>
      each.id === CARTON.id
        ? {
            ...each,
            countedQuantity: '40.0000',
            countedByName: 'R. Chen',
            countedAt: NOW,
          }
        : each,
    ),
  });

  it('reads the sheet again first, so a line a colleague has counted is not named, and keeps a figure not saved yet', async () => {
    const { kept } = serve();
    let save = () => {};
    const held = new Promise<void>((resolve) => (save = resolve));
    server.use(
      http.put('/api/v1/count-sheets/:id/lines/:lineId/count', async () => {
        await held;
        return undefined;
      }),
    );
    renderSheet();
    const user = userEvent.setup();

    await user.type(await field('BOTTLE-M'), '500');
    kept.sheet = countedByColleague(kept.sheet);
    await user.click(screen.getByRole('button', { name: 'Finish counting' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('2 of 3 lines are counted.');
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Medium bottle · BOTTLE-M']);
    expect(screen.getByDisplayValue('500')).toBeInTheDocument();

    // Saved meanwhile: the confirm counts it too.
    save();
    await waitFor(() =>
      expect(dialog).toHaveTextContent('3 of 3 lines are counted.'),
    );
  });

  it('counts a line saved while the sheet was being read again', async () => {
    const { kept } = serve();
    renderSheet();
    const user = userEvent.setup();
    await user.type(await field('BOTTLE-M'), '500');

    // The read answers with the sheet as it was before the save.
    const before = kept.sheet;
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    server.use(
      http.get('/api/v1/count-sheets/:id', async () => {
        await held;
        return HttpResponse.json({ countSheet: before });
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Finish counting' }));
    await waitFor(async () =>
      expect(await rowOf('BOTTLE-M')).toHaveTextContent(/Saved/),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    answer();

    expect(await screen.findByRole('dialog')).toHaveTextContent(
      '2 of 3 lines are counted.',
    );
    expect(screen.getByDisplayValue('500')).toBeInTheDocument();
  });

  it('opens over what the page holds when that read fails, and not at all once a colleague has finished the count', async () => {
    const { kept } = serve();
    renderSheet();
    const user = userEvent.setup();
    const button = await screen.findByRole('button', {
      name: 'Finish counting',
    });
    server.use(
      http.get('/api/v1/count-sheets/:id', () => HttpResponse.error(), {
        once: true,
      }),
    );
    await user.click(button);
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('1 of 3 lines are counted.');
    await user.click(
      within(dialog).getByRole('button', { name: 'Keep counting' }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    kept.sheet = { ...kept.sheet, status: 'to_review' };
    await user.click(button);
    expect(
      await screen.findByText('Counting is finished and waits for review.'),
    ).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'CNT-000008' })).toHaveFocus(),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('A count sheet that waits for review', () => {
  it('names whom to ask to a role that may not correct counts', async () => {
    serve({ ...SHEET, status: 'to_review' });
    server.use(
      http.get('/api/v1/account/membership', () =>
        HttpResponse.json({ whomToAsk: [{ name: 'M. Zhou' }] }),
      ),
    );
    renderSheet();

    expect(
      await screen.findByText('Counting is finished and waits for review.'),
    ).toBeVisible();
    expect(
      await screen.findByText(
        'Your role does not include reviewing counts. To do that, ask M. Zhou.',
      ),
    ).toBeVisible();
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

describe('A line added while Counting (ADR-101, R17)', () => {
  const ADDER = [...COUNTER, 'products.view'];
  const ADD = 'Add a line: something else is here…';

  const place = (id: string, name: string, more = {}) => ({
    id,
    parentId: 'main',
    type: 'shelf',
    code: null,
    name,
    isActive: true,
    isAvailable: true,
    holder: null,
    partnerId: null,
    ...more,
  });
  const PLACES = [
    place('main', 'Main warehouse', { parentId: null, type: 'site' }),
    place('shelf-a3', 'Shelf A3', { code: 'A-03' }),
    place('shelf-a4', 'Shelf A4'),
    place('shelf-a5', 'Shelf A5', { isActive: false }),
    place('annex', 'Annex', { parentId: null, type: 'site' }),
  ];
  const variant = (id: string, tracksLots: boolean) => ({
    id: `variant-${id}`,
    productId: `product-${id}`,
    sku: id.toUpperCase(),
    variantName: null,
    productName: `Item ${id}`,
    type: 'good',
    unitOfMeasure: 'each',
    tracksLots,
    hasActiveRecipe: false,
  });

  /** The sheet, the lists the dialog reads, and what it sends. */
  function serveAdd(sheet: CountSheetDetail = SHEET) {
    const { kept } = serve(sheet);
    const sent: unknown[] = [];
    server.use(
      http.get('/api/v1/locations', () => HttpResponse.json(PLACES)),
      http.get('/api/v1/products/variants', () =>
        HttpResponse.json([variant('zinc', true), variant('caps', false)]),
      ),
      http.get('/api/v1/stock/lots', () =>
        HttpResponse.json([
          {
            id: 'lot-z',
            code: 'ZN-0207',
            expiresAt: null,
            expiry: 'none',
            isAssigned: false,
            supplierLot: null,
            formerCodes: [],
          },
        ]),
      ),
      http.post('/api/v1/count-sheets/:id/lines', async ({ request }) => {
        sent.push(await request.json());
        const made = line('zinc', { lotId: 'lot-z', lotCode: 'ZN-0207' });
        kept.sheet = { ...kept.sheet, lines: [...kept.sheet.lines, made] };
        return HttpResponse.json({ line: made }, { status: 201 });
      }),
    );
    return { sent, kept };
  }

  async function openAdd(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: ADD }));
    return screen.findByRole('dialog', { name: 'Add a line' });
  }

  async function chooseItem(
    user: ReturnType<typeof userEvent.setup>,
    name: RegExp,
  ) {
    await user.click(screen.getByRole('combobox', { name: 'Item' }));
    await user.click(await screen.findByRole('option', { name }));
  }

  it('adds an item’s lot at the sheet’s one shelf, keeps what is typed elsewhere, and goes to the new line’s field', async () => {
    const { sent } = serveAdd();
    renderSheet(ADDER);
    const user = userEvent.setup();
    const dialog = within(await openAdd(user));
    expect(dialog.queryByRole('combobox', { name: 'Shelf' })).toBeNull();
    expect(dialog.queryByRole('combobox', { name: 'Lot' })).toBeNull();

    // Each thing missing is said at its field, and nothing is sent.
    await user.click(dialog.getByRole('button', { name: 'Add line' }));
    expect(
      dialog.getByRole('combobox', { name: 'Item' }),
    ).toHaveAccessibleDescription('Choose the item you found.');
    await chooseItem(user, /ZINC/);
    const lot = await dialog.findByRole('combobox', { name: /^Lot/ });
    await user.click(dialog.getByRole('button', { name: 'Add line' }));
    expect(lot).toHaveAccessibleDescription(
      'Choose one of its lots. A lot not in this list goes in by Count it in… on Stock.',
    );
    expect(sent).toEqual([]);

    await user.click(lot);
    await user.click(await screen.findByRole('option', { name: /ZN-0207/ }));
    await user.click(dialog.getByRole('button', { name: 'Add line' }));

    await waitFor(async () => expect(await field('ZINC')).toHaveFocus());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('1 of 4 counted')).toBeVisible();
    expect(sent).toEqual([
      { locationId: 'shelf-a3', variantId: 'variant-zinc', lotId: 'lot-z' },
    ]);
  });

  it('asks which shelf in use where the place has several, and no lot for an item without lots', async () => {
    const { sent } = serveAdd({
      ...SHEET,
      locationId: 'main',
      locationName: 'Main warehouse',
      locationCode: null,
      locationPath: [],
    });
    renderSheet(ADDER);
    const user = userEvent.setup();
    const dialog = within(await openAdd(user));
    await chooseItem(user, /CAPS/);
    expect(dialog.queryByRole('combobox', { name: /^Lot/ })).toBeNull();
    const shelf = await dialog.findByRole('combobox', { name: /^Shelf/ });
    await user.click(dialog.getByRole('button', { name: 'Add line' }));
    expect(shelf).toHaveAccessibleDescription('Choose the shelf it is on.');

    await user.click(shelf);
    expect(
      (await screen.findAllByRole('option')).map((each) => each.textContent),
    ).toEqual([
      'Choose a shelf',
      'Main warehouse › Shelf A3 (A-03)',
      'Main warehouse › Shelf A4',
    ]);
    await user.click(screen.getByRole('option', { name: /Shelf A4/ }));
    await user.click(dialog.getByRole('button', { name: 'Add line' }));
    await waitFor(() =>
      expect(sent).toEqual([
        { locationId: 'shelf-a4', variantId: 'variant-caps', lotId: null },
      ]),
    );
  });

  it('names the line the sheet lists already, to be counted instead', async () => {
    serveAdd();
    const message =
      'BOTTLE-M is already listed at that shelf, so no line was added. Count the listed line.';
    server.use(
      http.post('/api/v1/count-sheets/:id/lines', () =>
        apiError(409, message, 'count_sheet_lines_refused', {
          lineIds: ['bottle-m'],
        }),
      ),
    );
    renderSheet(ADDER);
    const user = userEvent.setup();
    const dialog = within(await openAdd(user));
    await chooseItem(user, /CAPS/);
    await user.click(dialog.getByRole('button', { name: 'Add line' }));

    const alert = await screen.findByRole('alert');
    await waitFor(() => expect(alert).toHaveFocus());
    expect(alert).toHaveTextContent(message);
    expect(within(alert).getByRole('listitem')).toHaveTextContent(
      'Medium bottle · BOTTLE-M',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('is offered only while Counting, to a role that counts and sees items and places', async () => {
    serveAdd();
    const view = renderSheet(COUNTER);
    await field('BOTTLE-M');
    expect(screen.queryByRole('button', { name: ADD })).toBeNull();
    view.unmount();

    serveAdd({ ...SHEET, status: 'to_review' });
    renderSheet(ADDER);
    await screen.findByText('Counting is finished and waits for review.');
    expect(screen.queryByRole('button', { name: ADD })).toBeNull();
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
  it('prints, and downloads as PDF, until it is cancelled (R14)', async () => {
    const { kept } = serve();
    const { unmount } = renderSheet(['stock.view']);
    expect(await screen.findByRole('link', { name: 'Print' })).toHaveAttribute(
      'href',
      '/api/v1/count-sheets/sheet-8/pdf?locale=en',
    );
    expect(screen.getByRole('link', { name: 'Download PDF' })).toHaveAttribute(
      'href',
      '/api/v1/count-sheets/sheet-8/pdf?download=1&locale=en',
    );
    unmount();

    kept.sheet = {
      ...SHEET,
      status: 'cancelled',
      cancelledAt: NOW,
      cancelledByName: 'M. Zhou',
    };
    renderSheet();
    expect(await screen.findByText(/Nothing was written\./)).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Print' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Download PDF' })).toBeNull();
  });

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
