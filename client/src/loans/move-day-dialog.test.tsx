import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { LentRecordDetail, LentRecordMoveDay } from '../api/types.gen';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { MoveDayDialog } from './move-day-dialog';

const RECORD = {
  id: 'lr-12',
  number: 'LN-000012',
  status: 'lent',
  expectedBack: '2099-12-06',
} as unknown as LentRecordDetail;

function renderDialog(onMoved = vi.fn(async () => {})) {
  renderWithAuth(
    <MemoryRouter>
      <MoveDayDialog record={RECORD} onClose={() => {}} onMoved={onMoved} />
    </MemoryRouter>,
    { permissions: ['stock.view', 'stock.move'] },
  );
  return onMoved;
}

describe('MoveDayDialog', () => {
  it('shows one amber line for each lot that expires before the new day as soon as it is chosen, and still saves with why (S12a; the table’s row 16)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    const preview = (expectedBack: string): LentRecordMoveDay => ({
      expectedBack,
      warnings:
        expectedBack === '2099-12-20'
          ? [
              {
                lineId: 'line-1',
                sku: 'VITC-100',
                lotId: 'lot-402',
                lotCode: 'VC-0402',
                expiresAt: '2099-12-15',
                stillWithThem: '4.0000',
              },
            ]
          : [],
    });
    server.use(
      http.get('/api/v1/lent-records/lr-12/move-day', ({ request }) =>
        HttpResponse.json({
          moveDay: preview(
            new URL(request.url).searchParams.get('expectedBack') ?? '',
          ),
        }),
      ),
      http.post('/api/v1/lent-records/lr-12/move-day', async ({ request }) => {
        sent.push(await request.json());
        // The save answers nothing, the page reading the record again
        // (review 58; 2nd 16).
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const onMoved = renderDialog();

    const dialog = await screen.findByRole('dialog', {
      name: 'Move the day · LN-000012',
    });
    const day = within(dialog).getByLabelText(/New day expected back/);
    expect(day).toHaveFocus();
    await user.type(day, '2099-12-20');
    // One amber line, the lot's code in it as a reference.
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'VC-0402 expires on Dec 15, 2099, before the new day back, Dec 20, 2099.',
    );

    await user.type(
      within(dialog).getByRole('textbox', { name: /Why/ }),
      'The show runs two more weeks',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Move the day' }),
    );
    await vi.waitFor(() => expect(onMoved).toHaveBeenCalled());
    expect(sent).toEqual([
      { expectedBack: '2099-12-20', reason: 'The show runs two more weeks' },
    ]);
  });

  it('refuses a day already past, the day it has and no why at their fields, nothing sent (R6)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.get('/api/v1/lent-records/lr-12/move-day', ({ request }) =>
        HttpResponse.json({
          moveDay: {
            expectedBack: new URL(request.url).searchParams.get('expectedBack'),
            warnings: [],
          },
        }),
      ),
      http.post('/api/v1/lent-records/lr-12/move-day', async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({});
      }),
    );
    renderDialog();

    const dialog = await screen.findByRole('dialog', {
      name: 'Move the day · LN-000012',
    });
    const day = within(dialog).getByLabelText(/New day expected back/);
    const move = within(dialog).getByRole('button', { name: 'Move the day' });

    await user.type(day, '2020-01-01');
    await user.click(move);
    expect(
      await within(dialog).findByText('Choose today or a later day.'),
    ).toBeVisible();
    expect(day).toHaveFocus();
    expect(
      within(dialog).getByText(
        'Say why the day moves, such as “The show runs longer”.',
      ),
    ).toBeVisible();

    await user.clear(day);
    await user.type(day, '2099-12-06');
    await user.click(move);
    expect(
      await within(dialog).findByText(
        'It is already expected back on Dec 6, 2099. Choose another day.',
      ),
    ).toBeVisible();
    expect(sent).toEqual([]);
  });
});
