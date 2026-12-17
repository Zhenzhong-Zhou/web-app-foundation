import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { LentRecordDetail, LentRecordMoveDay } from '../api/types.gen';
import { ToastProvider } from '../components/toast-provider';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { MoveDayDialog } from './move-day-dialog';

const RECORD = {
  id: 'lr-12',
  number: 'LN-000012',
  kind: 'loan',
  status: 'lent',
  expectedBack: '2099-12-06',
} as unknown as LentRecordDetail;

function renderDialog(onMoved = vi.fn(async () => {}), record = RECORD) {
  renderWithAuth(
    <MemoryRouter>
      <ToastProvider>
        <MoveDayDialog record={record} onClose={() => {}} onMoved={onMoved} />
      </ToastProvider>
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

  // Review 17, words ㉑ to ㉗: a consignment record's day is the next
  // report's, in its own words; a loan's keep theirs, as above.
  it('words a consignment record’s day as its next report’s: the title, the field, its help, each refusal and the message after the save', async () => {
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
    const onMoved = renderDialog(
      vi.fn(async () => {}),
      {
        ...RECORD,
        number: 'CSG-000003',
        kind: 'consignment',
      },
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Move the report day · CSG-000003',
    });
    // The number kept whole: in French at 390 px the title broke it at
    // its hyphen, CSG- above 000001 (CS46a's pictures; review 54).
    expect(
      within(within(dialog).getByRole('heading')).getByText('CSG-000003'),
    ).toHaveStyle({ whiteSpace: 'nowrap' });
    const day = within(dialog).getByLabelText(/New day the next report is due/);
    expect(day).toHaveAccessibleDescription(
      'Next report due on Dec 6, 2099 until now.',
    );
    const move = within(dialog).getByRole('button', { name: 'Move the day' });

    await user.click(move);
    expect(
      await within(dialog).findByText(
        'Choose the new day the next report is due.',
      ),
    ).toBeVisible();
    expect(
      within(dialog).getByText(
        'Say why the day moves, such as “The store reports at month end”.',
      ),
    ).toBeVisible();

    await user.type(day, '2099-12-06');
    await user.click(move);
    expect(
      await within(dialog).findByText(
        'The next report is already due on Dec 6, 2099. Choose another day.',
      ),
    ).toBeVisible();
    expect(sent).toEqual([]);

    await user.clear(day);
    await user.type(day, '2099-12-31');
    await user.type(
      within(dialog).getByLabelText(/Why/),
      'The store reports at month end',
    );
    await user.click(move);
    await vi.waitFor(() => expect(onMoved).toHaveBeenCalled());
    // The page behind the dialog stays open here, so the toast is under
    // its aria-hidden.
    expect(
      await screen.findByRole('status', { hidden: true }),
    ).toHaveTextContent(
      'CSG-000003: the next report is now due on Dec 31, 2099.',
    );
    expect(screen.queryByText(/expected back/i)).not.toBeInTheDocument();
  });
});
