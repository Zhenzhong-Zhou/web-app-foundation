import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CountSheetDetail, CountSheetLine } from '../api/types.gen';
import { ToastProvider } from '../components/toast-provider';
import { atWidth } from '../test/at-width';
import { apiError } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { CountSheetPage } from './count-sheet-page';

const COUNTED_AT = '2026-12-21T17:20:00.000Z';

/** A line To review: its book, its count, and what they come to. */
function line(
  id: string,
  [bookQuantity, countedQuantity, difference, result]: [
    string,
    string | null,
    string | null,
    NonNullable<CountSheetLine['result']>,
  ],
  more: Partial<CountSheetLine> = {},
): CountSheetLine {
  return {
    id,
    locationId: 'shelf-a3',
    locationName: 'Shelf A3',
    locationCode: null,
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
    countedQuantity,
    countedByName: countedQuantity === null ? null : 'R. Chen',
    countedAt: countedQuantity === null ? null : COUNTED_AT,
    countedAgain: false,
    bookQuantity,
    bookReadAt: '2026-12-21T17:12:00.000Z',
    firstCountedQuantity: null,
    difference,
    result,
    why: result === 'over' ? 'found' : result === 'short' ? 'miscount' : null,
    whyNote: null,
    quantityNow: bookQuantity,
    moved: false,
    pastTolerance: false,
    shelfRetired: false,
    ...more,
  };
}

const MATCH = line('vitc-80', ['80.0000', '80.0000', '0.0000', 'matches']);
const SHORT = line('vitc-60', ['120.0000', '118.0000', '-2.0000', 'short'], {
  lotId: 'lot-1',
  lotCode: 'VC-0310',
});
const OVER = line('zn-100', ['45.0000', '48.0000', '3.0000', 'over']);
/** Why it differs, chosen at review (R16). */
const BROKEN = { why: 'damaged', whyNote: 'Two crushed' } as const;
const LEFT = line('box-s', ['200.0000', null, null, 'not_counted']);
const BOTTLE = line('bottle-m', ['500.0000', '500.0000', '0.0000', 'matches']);
const MOVED: CountSheetLine = {
  ...BOTTLE,
  moved: true,
  quantityNow: '470.0000',
};

const MOVED_SHORT = line('cap-2', ['9.0000', '8.0000', '-1.0000', 'short'], {
  moved: true,
  quantityNow: '7.0000',
});

function totalsOf(lines: CountSheetLine[]) {
  const of = (result: string) =>
    lines.filter((each) => !each.moved && each.result === result).length;
  return {
    matches: of('matches'),
    over: of('over'),
    short: of('short'),
    notCounted: of('not_counted'),
    moved: lines.filter((each) => each.moved).length,
  };
}

function toReview(...lines: CountSheetLine[]): CountSheetDetail {
  return {
    id: 'sheet-8',
    number: 'CNT-000008',
    status: 'to_review',
    locationId: 'shelf-a3',
    locationName: 'Shelf A3',
    locationCode: null,
    locationPath: ['Main warehouse'],
    lineCount: lines.length,
    countedCount: lines.filter((each) => each.countedQuantity !== null).length,
    startedAt: '2026-12-21T17:12:00.000Z',
    startedByName: 'M. Zhou',
    finishedAt: '2026-12-21T17:31:00.000Z',
    finishedByName: 'R. Chen',
    submittedAt: null,
    submittedByName: null,
    countedAndSubmittedByOne: false,
    needsAnotherSubmitter: false,
    cancelledAt: null,
    cancelledByName: null,
    totals: totalsOf(lines),
    lines,
  };
}

/** Blind, as a sheet not to be reviewed by its reader is read (R3). */
const withoutTotals = (sheet: CountSheetDetail): CountSheetDetail => ({
  ...sheet,
  totals: undefined,
});

function submitted(sheet: CountSheetDetail): CountSheetDetail {
  return {
    ...sheet,
    status: 'submitted',
    submittedAt: '2026-12-21T18:05:00.000Z',
    submittedByName: 'M. Zhou',
    lines: sheet.lines.map((each) => ({
      ...each,
      quantityNow: undefined,
      moved: undefined,
      pastTolerance: undefined,
      shelfRetired: undefined,
    })),
  };
}

const CORRECTOR = [
  'stock.view',
  'stock.move',
  'stock.adjust',
  'locations.view',
];

/** A server that keeps one sheet, and what was asked of it. */
function serve(first: CountSheetDetail) {
  const kept = { sheet: first };
  const asked: { path: string; body?: unknown }[] = [];
  server.use(
    http.get('/api/v1/count-sheets/:id', () =>
      HttpResponse.json({ countSheet: kept.sheet }),
    ),
    http.post('/api/v1/count-sheets/:id/count-again', async ({ request }) => {
      const body = (await request.json()) as { lineIds: string[] };
      asked.push({ path: 'count-again', body });
      kept.sheet = {
        ...withoutTotals(kept.sheet),
        status: 'counting',
        lines: kept.sheet.lines.map((each) => {
          const again = body.lineIds.includes(each.id);
          return {
            ...each,
            bookQuantity: undefined,
            difference: undefined,
            result: undefined,
            why: undefined,
            whyNote: undefined,
            quantityNow: undefined,
            moved: undefined,
            pastTolerance: undefined,
            firstCountedQuantity: undefined,
            toCount: again,
            countedAgain: again,
            countedQuantity: again ? null : each.countedQuantity,
          };
        }),
      };
      return HttpResponse.json({ countSheet: kept.sheet });
    }),
    http.put(
      '/api/v1/count-sheets/:id/lines/:lineId/why',
      async ({ request, params }) => {
        const body = (await request.json()) as {
          why: CountSheetLine['why'];
          note: string | null;
        };
        asked.push({ path: `why ${String(params.lineId)}`, body });
        const saved = {
          ...kept.sheet.lines.find((each) => each.id === params.lineId)!,
          why: body.why,
          whyNote: body.note,
        };
        kept.sheet = {
          ...kept.sheet,
          lines: kept.sheet.lines.map((each) =>
            each.id === saved.id ? saved : each,
          ),
        };
        return HttpResponse.json({ line: saved });
      },
    ),
    http.post('/api/v1/count-sheets/:id/submit', () => {
      asked.push({ path: 'submit' });
      kept.sheet = submitted(kept.sheet);
      return HttpResponse.json({ countSheet: kept.sheet });
    }),
    http.post('/api/v1/count-sheets/:id/cancel', () => {
      asked.push({ path: 'cancel' });
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { kept, asked };
}

function renderSheet(permissions = CORRECTOR) {
  const router = createMemoryRouter(
    [
      { path: '/inventory/count-sheets/:id', element: <CountSheetPage /> },
      { path: '/inventory/count-sheets', element: <p>The list</p> },
      { path: '*', element: <p>Another page</p> },
    ],
    { initialEntries: ['/inventory/count-sheets/sheet-8'] },
  );
  renderWithAuth(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
    { permissions },
  );
  return router;
}

const button = (name: string) => screen.findByRole('button', { name });
const tick = (name: string) =>
  screen.getByRole('checkbox', { name: `Choose ${name} to count again` });
/** Each row's text, its head left out. */
const rows = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => row.textContent);
const dialogButton = (name: string) =>
  within(screen.getByRole('dialog')).getByRole('button', { name });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime('2026-12-21T18:10:00.000Z');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('A count sheet, To review (ADR-101, R5, R7)', () => {
  it('has the totals, and each line’s book, count as text and difference, what needs attention first', async () => {
    serve(
      toReview(
        LEFT,
        MATCH,
        SHORT,
        OVER,
        MOVED,
        line('cap-1', ['9.0000', '9.5000', '0.5000', 'over']),
      ),
    );
    renderSheet();

    await button('Submit count');
    expect(screen.getByText('5 of 6 counted')).toBeVisible();
    for (const total of [
      'Matches 1',
      'Over 2',
      'Short 1',
      'Moved since listed 1',
      'Not counted 1',
    ]) {
      expect(screen.getByText(total)).toBeVisible();
    }
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByText(/waits for review/)).toBeNull();

    const all = rows();
    for (const [index, sku] of [
      'BOTTLE-M',
      'ZN-100',
      'VITC-60',
      'CAP-1',
      'VITC-80',
      'BOX-S',
    ].entries()) {
      expect(all[index]).toContain(sku);
    }
    // Its count is not to be used, so it has no difference (K7a).
    expect(all[0]).toContain('500 eachNow 470 each500 each—Moved since listed');
    expect(all[1]).toContain('45 each48 each+3 eachOver');
    expect(all[2]).toContain('120 each118 each−2 eachShort');
    expect(all[4]).toContain('80 each80 each0Matches');
    expect(all[5]).toContain('200 each——Not counted');
    expect(
      screen.getByRole('link', { name: 'See what moved · BOTTLE-M' }),
    ).toHaveAttribute(
      'href',
      '/movements?variantId=variant-bottle-m&locationId=shelf-a3',
    );
  });

  it('greys Submit with its reason while a line moved, which is ticked to be counted again already', async () => {
    const { asked, kept } = serve(toReview(MOVED, MATCH, SHORT));
    renderSheet();
    const user = userEvent.setup();

    const submit = await button('Submit count');
    expect(submit).toBeDisabled();
    expect(submit).toHaveAccessibleDescription(
      'Stock moved on 1 line during the count. Count it again before you submit.',
    );
    expect(tick('BOTTLE-M')).toBeChecked();
    expect(tick('VITC-80')).not.toBeChecked();

    await user.click(tick('VITC-60 · VC-0310'));
    await user.click(await button('Count 2 lines again…'));
    const dialog = await screen.findByRole('dialog', {
      name: 'Count 2 lines again?',
    });
    expect(dialog).toHaveTextContent(
      'They go back to Not counted and their book is read again.',
    );
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Item bottle-m · BOTTLE-M', 'Item vitc-60 · VITC-60 · VC-0310']);
    await user.click(dialogButton('Count again'));

    expect(
      await screen.findByText('2 lines were sent back to be counted again.'),
    ).toBeVisible();
    expect(asked).toEqual([
      { path: 'count-again', body: { lineIds: ['bottle-m', 'vitc-60'] } },
    ]);
    expect(kept.sheet.status).toBe('counting');
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'CNT-000008' })).toHaveFocus(),
    );
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
  });

  it('greys Submit with its reason while a line is past the tolerance, first, marked and ticked to be counted again already (R18)', async () => {
    serve(toReview(OVER, { ...SHORT, pastTolerance: true }, MATCH));
    renderSheet();

    const submit = await button('Submit count');
    expect(submit).toBeDisabled();
    expect(submit).toHaveAccessibleDescription(
      '1 line differs by more than your organization’s tolerance. Count it again before you submit.',
    );
    expect(rows().map((row) => row?.includes('Past the tolerance'))).toEqual([
      true,
      false,
      false,
    ]);
    expect(rows()[0]).toContain('VITC-60');
    expect(tick('VITC-60 · VC-0310')).toBeChecked();
    expect(tick('ZN-100')).not.toBeChecked();
    expect(await button('Count 1 line again…')).toBeEnabled();
  });

  it('shows a line’s first count under the one that stands, and lets it be submitted (R18)', async () => {
    serve(
      toReview(
        { ...SHORT, countedAgain: true, firstCountedQuantity: '90.0000' },
        MATCH,
      ),
    );
    renderSheet();
    expect(await button('Submit count')).toBeEnabled();
    expect(rows()[0]).toContain('118 eachFirst count 90 each−2 each');
    expect(screen.getAllByText(/^First count/)).toHaveLength(1);
  });

  it('greys Submit in Start’s words while a line differs at a shelf retired since, and marks that shelf’s lines (S7a)', async () => {
    const retired = {
      locationId: 'shelf-b1',
      locationName: 'Shelf B1',
      shelfRetired: true,
    };
    serve(toReview({ ...SHORT, ...retired }, { ...MATCH, ...retired }, OVER));
    renderSheet();

    const submit = await button('Submit count');
    expect(submit).toBeDisabled();
    expect(submit).toHaveAccessibleDescription(
      'Main warehouse › Shelf B1 is retired and still holds stock. Put it back in use in Locations first, or count the other places one by one.',
    );
    expect(rows().map((row) => row?.includes('Shelf retired'))).toEqual([
      true,
      false,
      true,
    ]);
    // Counting it again changes nothing there, so it is not ticked.
    expect(await button('Count again…')).toBeDisabled();
  });

  it('lets a sheet be submitted over a retired shelf where no line differs (S7a)', async () => {
    serve(
      toReview(
        { ...MATCH, shelfRetired: true },
        { ...LEFT, shelfRetired: true },
        OVER,
      ),
    );
    renderSheet();
    expect(await button('Submit count')).toBeEnabled();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('greys Submit with its reason for whoever counted, where someone else is to submit, and still sends lines back (R19)', async () => {
    const user = userEvent.setup();
    serve({ ...toReview(MATCH, SHORT), needsAnotherSubmitter: true });
    renderSheet();

    const submit = await button('Submit count');
    expect(submit).toBeDisabled();
    expect(submit).toHaveAccessibleDescription(
      'You counted on this sheet, and someone who did not count it must submit it. Ask a colleague who may correct counts to submit it.',
    );
    await user.click(tick('VITC-60 · VC-0310'));
    expect(await button('Count 1 line again…')).toBeEnabled();
  });

  it('has why each line differs, changed there with a note, what is ticked kept (R16)', async () => {
    const { asked } = serve(toReview(MATCH, SHORT, OVER, MOVED_SHORT));
    renderSheet();
    const user = userEvent.setup();
    await button('Submit count');
    // Only a difference whose count is to be used has one.
    expect(
      screen
        .getAllByRole('button', { name: /^Change why/ })
        .map((each) => each.getAttribute('aria-label')),
    ).toEqual(['Change why… · ZN-100', 'Change why… · VITC-60 · VC-0310']);
    expect(rows()[1]).toContain('OverFound');
    expect(rows()[2]).toContain('ShortMiscount');
    await user.click(tick('VITC-80'));

    const change = await button('Change why… · VITC-60 · VC-0310');
    await user.click(change);
    const dialog = await screen.findByRole('dialog', {
      name: 'Why does this line differ?',
    });
    expect(within(dialog).getByRole('listitem')).toHaveTextContent(
      'Item vitc-60 · VITC-60 · VC-0310 · −2 each',
    );
    await user.click(within(dialog).getByRole('combobox', { name: 'Why' }));
    expect(
      screen.getAllByRole('option').map((option) => option.textContent),
    ).toEqual(['Miscount', 'Damaged', 'Expired', 'Lost', 'Found']);
    await user.click(screen.getByRole('option', { name: 'Damaged' }));
    await user.type(
      within(dialog).getByRole('textbox', { name: 'Note' }),
      ' Two crushed ',
    );
    await user.click(dialogButton('Save why'));

    await waitFor(() => expect(rows()[2]).toContain('ShortDamagedTwo crushed'));
    expect(asked).toEqual([
      { path: 'why vitc-60', body: { why: 'damaged', note: 'Two crushed' } },
    ]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Why saved')).toBeVisible();
    expect(tick('VITC-80')).toBeChecked();

    // Opened again it has what was saved; emptied, the note is none.
    await user.click(change);
    const note = await screen.findByRole('textbox', { name: 'Note' });
    expect(note).toHaveValue('Two crushed');
    await user.clear(note);
    await user.click(dialogButton('Save why'));
    await waitFor(() => expect(rows()[2]).not.toContain('Two crushed'));
    expect(asked[1]).toEqual({
      path: 'why vitc-60',
      body: { why: 'damaged', note: null },
    });
  });

  it('says why a sheet changed meanwhile does not take a why, over the sheet read again (R16)', async () => {
    const { kept } = serve(toReview(SHORT));
    server.use(
      http.put('/api/v1/count-sheets/:id/lines/:lineId/why', () => {
        kept.sheet = submitted(kept.sheet);
        return apiError(409, 'It has been submitted.');
      }),
    );
    renderSheet();
    const user = userEvent.setup();
    await user.click(await button('Change why… · VITC-60 · VC-0310'));
    await screen.findByRole('dialog');
    await user.click(dialogButton('Save why'));
    expect(await screen.findByText('It has been submitted.')).toBeVisible();
    expect(await button('Download CSV')).toBeVisible();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ticks every line at once, and none', async () => {
    serve(toReview(MATCH, SHORT, OVER));
    renderSheet();
    const user = userEvent.setup();
    const all = await screen.findByRole('checkbox', {
      name: 'Choose every line to count again',
    });
    await user.click(all);
    expect(await button('Count 3 lines again…')).toBeEnabled();
    await user.click(all);
    expect(await button('Count again…')).toBeDisabled();
  });

  it('is a card for each line on a phone, with its tick', async () => {
    serve(toReview(SHORT, MATCH));
    atWidth(390);
    renderSheet();
    await button('Submit count');
    expect(screen.queryByRole('table')).toBeNull();
    const card = tick('VITC-60 · VC-0310').closest('li')!;
    expect(card).toHaveTextContent('Book120 each');
    expect(card).toHaveTextContent('Counted118 each');
    expect(card).toHaveTextContent('Difference−2 each');
    expect(card).toHaveTextContent('Short');
    expect(card).toHaveTextContent('WhyMiscount');
  });

  it('is only said to wait, with no book, to a role that may not correct counts', async () => {
    const sheet = withoutTotals(toReview(SHORT));
    serve({
      ...sheet,
      lines: [
        {
          ...SHORT,
          bookQuantity: undefined,
          difference: undefined,
          result: undefined,
          why: undefined,
          whyNote: undefined,
          quantityNow: undefined,
          moved: undefined,
        },
      ],
    });
    renderSheet(['stock.view', 'stock.move', 'locations.view']);
    expect(
      await screen.findByText('Counting is finished and waits for review.'),
    ).toBeVisible();
    for (const name of ['Submit count', 'Count again…', 'More']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });
});

describe('Submit count (ADR-101, R6)', () => {
  it('lists each correction and each line not counted, then writes once, says how many, and shows the record', async () => {
    const { asked } = serve(toReview(MATCH, SHORT, OVER, LEFT));
    renderSheet();
    const user = userEvent.setup();
    await user.click(await button('Submit count'));
    const dialog = await screen.findByRole('dialog', {
      name: 'Submit CNT-000008?',
    });
    expect(dialog).toHaveTextContent('2 corrections will be written:');
    expect(dialog).toHaveTextContent(
      '1 line is not counted and keeps its recorded quantity:',
    );
    expect(dialog).toHaveTextContent(
      'After this the sheet cannot be changed or undone.',
    );
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Item vitc-60 · VITC-60 · VC-0310 · −2 each · Miscount',
      'Item zn-100 · ZN-100 · +3 each · Found',
      'Item box-s · BOX-S',
    ]);

    await user.click(dialogButton('Submit count'));
    expect(await button('Download CSV')).toBeVisible();
    expect(document.body).toHaveTextContent(
      'Submitted CNT-000008: 2 corrections.',
    );
    expect(asked).toEqual([{ path: 'submit' }]);
    expect(screen.queryByRole('button', { name: 'Submit count' })).toBeNull();
  });

  it('says no correction is written where no line differs', async () => {
    serve(toReview(MATCH));
    renderSheet();
    const user = userEvent.setup();
    await user.click(await button('Submit count'));
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      'No line counted differs, so no correction will be written.',
    );
  });

  it('names and marks the lines it was refused for, with focus on why, over the sheet read again (R7)', async () => {
    const { kept } = serve(toReview(BOTTLE, SHORT));
    const message =
      'Stock moved on 1 line after you opened the review. Nothing was written. Count it again.';
    server.use(
      http.post('/api/v1/count-sheets/:id/submit', () => {
        kept.sheet = toReview(MOVED, SHORT);
        return HttpResponse.json(
          {
            statusCode: 409,
            message,
            code: 'count_sheet_lines_refused',
            details: { lineIds: ['bottle-m'] },
          },
          { status: 409 },
        );
      }),
    );
    renderSheet();
    const user = userEvent.setup();
    await user.click(await button('Submit count'));
    await screen.findByRole('dialog');
    await user.click(dialogButton('Submit count'));

    const why = (await screen.findByText(message)).closest('[role="alert"]')!;
    await waitFor(() => expect(why).toHaveFocus());
    expect(within(why as HTMLElement).getByRole('listitem')).toHaveTextContent(
      'Item bottle-m · BOTTLE-M',
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(rows()[0]).toContain('Moved since listed');
    expect(tick('BOTTLE-M')).toBeChecked();
    expect(await button('Submit count')).toBeDisabled();
  });

  it('marks and ticks a line refused for a reason the sheet read again is without, as one that needs a lot (S3a)', async () => {
    serve(toReview(MATCH, OVER));
    server.use(
      http.post('/api/v1/count-sheets/:id/submit', () =>
        HttpResponse.json(
          {
            statusCode: 409,
            message: 'Lot tracking has started for ZN-100.',
            code: 'count_sheet_lines_refused',
            details: { lineIds: ['zn-100'] },
          },
          { status: 409 },
        ),
      ),
    );
    renderSheet();
    const user = userEvent.setup();
    await user.click(await button('Submit count'));
    await screen.findByRole('dialog');
    await user.click(dialogButton('Submit count'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Lot tracking has started for ZN-100.',
    );
    await waitFor(() => expect(rows()[0]).toContain('Refused at Submit'));
    await user.click(await button('Count 1 line again…'));
    expect(
      await screen.findByRole('dialog', { name: 'Count 1 line again?' }),
    ).toHaveTextContent('ZN-100');
  });

  it('says who submitted it first, over the record', async () => {
    const { kept } = serve(toReview(SHORT));
    server.use(
      http.post('/api/v1/count-sheets/:id/submit', () => {
        kept.sheet = submitted(kept.sheet);
        return apiError(409, 'M. Zhou already submitted this count sheet.');
      }),
    );
    renderSheet();
    const user = userEvent.setup();
    await user.click(await button('Submit count'));
    await screen.findByRole('dialog');
    await user.click(dialogButton('Submit count'));

    expect(
      await screen.findByText('M. Zhou already submitted this count sheet.'),
    ).toBeVisible();
    expect(await button('Download CSV')).toBeVisible();
  });

  it('keeps its dialog when the server cannot be reached, to be tried again', async () => {
    serve(toReview(SHORT));
    server.use(
      http.post('/api/v1/count-sheets/:id/submit', () => HttpResponse.error(), {
        once: true,
      }),
    );
    renderSheet();
    const user = userEvent.setup();
    await user.click(await button('Submit count'));
    await screen.findByRole('dialog');
    await user.click(dialogButton('Submit count'));
    expect(
      await within(screen.getByRole('dialog')).findByText(
        'Could not reach the server.',
      ),
    ).toBeVisible();
    await user.click(dialogButton('Submit count'));
    expect(await button('Download CSV')).toBeVisible();
  });
});

describe('A submitted count sheet (ADR-101, R8, R9)', () => {
  it('has who counted and submitted it, its accuracy, its movements, and each line with its correction', async () => {
    serve(
      submitted(
        toReview(MATCH, { ...SHORT, ...BROKEN }, OVER, LEFT, {
          ...BOTTLE,
          countedAgain: true,
          firstCountedQuantity: '470.0000',
        }),
      ),
    );
    renderSheet(['stock.view', 'locations.view']);

    await button('Download CSV');
    const value = (label: string) =>
      screen.getByText(label, { selector: 'span' }).parentElement;
    expect(value('Accuracy')).toHaveTextContent(
      '50% (2 of 4 lines counted match)',
    );
    expect(value('Counted by')).toHaveTextContent(/R\. Chen · /);
    expect(value('Submitted by')).toHaveTextContent(/M\. Zhou · /);
    expect(
      screen.getByRole('link', { name: 'Its 2 movements' }),
    ).toHaveAttribute('href', '/movements?countSheetId=sheet-8');
    expect(
      screen.getByRole('link', {
        name: 'Corrected −2 each · VITC-60 · VC-0310',
      }),
    ).toHaveAttribute(
      'href',
      '/movements?variantId=variant-vitc-60&locationId=shelf-a3&lotId=lot-1&countSheetId=sheet-8',
    );
    expect(rows().find((row) => row?.includes('BOTTLE-M'))).toContain(
      'Counted again',
    );
    expect(rows().find((row) => row?.includes('BOTTLE-M'))).toContain(
      '500 eachFirst count 470 each',
    );
    expect(rows().find((row) => row?.includes('VITC-60'))).toContain(
      'ShortDamagedTwo crushedCorrected −2 each',
    );
    expect(screen.queryByRole('button', { name: /^Change why/ })).toBeNull();
    expect(screen.queryByText(/by the same person/)).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    for (const name of ['More', 'Submit count', 'Finish counting']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
  });

  it('says so when one person counted and submitted it (I2)', async () => {
    serve({ ...submitted(toReview(MATCH)), countedAndSubmittedByOne: true });
    renderSheet();
    expect(
      await screen.findByText('Counted and submitted by the same person.'),
    ).toBeVisible();
    // Nothing differed, so it has no movement.
    expect(screen.queryByRole('link', { name: /movement/ })).toBeNull();
  });

  it('has no accuracy where nothing was counted', async () => {
    serve(submitted(toReview(LEFT)));
    renderSheet();
    await button('Download CSV');
    expect(
      screen.getByText('Accuracy', { selector: 'span' }).parentElement,
    ).toHaveTextContent('Accuracy—');
  });
});

describe('Cancel count sheet (ADR-101, R10)', () => {
  it('asks first, then cancels, says so and goes to the list', async () => {
    const { asked } = serve(toReview(SHORT));
    const router = renderSheet();
    const user = userEvent.setup();
    const cancel = async () => {
      await user.click(await button('More'));
      await user.click(
        await screen.findByRole('menuitem', { name: 'Cancel count sheet' }),
      );
      return screen.findByRole('dialog', { name: 'Cancel CNT-000008?' });
    };

    expect(await cancel()).toHaveTextContent(
      'Nothing is written, and the number is not used again.',
    );
    await user.click(dialogButton('Keep it'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(asked).toEqual([]);

    await cancel();
    await user.click(dialogButton('Cancel count sheet'));
    expect(await screen.findByText('The list')).toBeVisible();
    expect(document.body).toHaveTextContent('CNT-000008 cancelled');
    expect(router.state.location.pathname).toBe('/inventory/count-sheets');
    expect(asked).toEqual([{ path: 'cancel' }]);
  });

  it('is offered while Counting too', async () => {
    const sheet = withoutTotals(toReview(LEFT));
    serve({ ...sheet, status: 'counting' });
    renderSheet();
    expect(await button('More')).toBeVisible();
  });

  it('says on the cancelled sheet who cancelled it, and that nothing was written', async () => {
    const sheet = withoutTotals(toReview(LEFT));
    serve({
      ...sheet,
      status: 'cancelled',
      cancelledAt: '2026-12-21T18:00:00.000Z',
      cancelledByName: 'M. Zhou',
    });
    renderSheet();
    expect(
      await screen.findByText(/^Cancelled .* by/, { exact: false }),
    ).toHaveTextContent(/by M\. Zhou\. Nothing was written\./);
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull();
  });
});
