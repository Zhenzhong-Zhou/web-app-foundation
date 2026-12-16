import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { LentRecordDetail } from '../api/types.gen';
import { apiError } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { CloseDialog } from './close-dialog';

/** VC-0402, 4 still with them; a stand without lots, 1. */
const RECORD = {
  id: 'lr-12',
  number: 'LN-000012',
  status: 'lent',
  partnerName: 'Acme Retail',
  whoAndWhere: null,
  lines: [
    {
      id: 'line-1',
      sku: 'VITC-100',
      description: 'Vitamin C 500 mg, 100 ct',
      lots: [{ lotId: 'lot-402', lotCode: 'VC-0402', stillWithThem: '4.0000' }],
    },
    {
      id: 'line-2',
      sku: 'STAND-01',
      description: 'Display stand',
      lots: [{ lotId: null, lotCode: null, stillWithThem: '1.0000' }],
    },
  ],
} as unknown as LentRecordDetail;

describe('CloseDialog', () => {
  // ADR-099, amended, CE5: goods a store pays for are reported sold.
  it('tells a consignment record’s Close that goods the store pays for are reported sold instead, and a loan’s nothing of it', async () => {
    const view = renderWithAuth(
      <MemoryRouter>
        <CloseDialog
          record={
            {
              ...RECORD,
              number: 'CSG-000003',
              kind: 'consignment',
            } as LentRecordDetail
          }
          onClose={() => {}}
          onClosed={async () => {}}
        />
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move', 'stock.adjust'] },
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Close what will not come back · CSG-000003',
    });
    expect(
      within(dialog).getByText(
        'If the store pays for goods lost in its care, use Report sold instead.',
      ),
    ).toBeVisible();
    view.unmount();

    renderWithAuth(
      <MemoryRouter>
        <CloseDialog
          record={{ ...RECORD, kind: 'loan' } as LentRecordDetail}
          onClose={() => {}}
          onClosed={async () => {}}
        />
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move', 'stock.adjust'] },
    );
    await screen.findByRole('dialog', {
      name: 'Close what will not come back · LN-000012',
    });
    expect(screen.queryByText(/use Report sold instead/)).toBeNull();
  });

  it('refuses more than is still with them, no choice of what happened and lost with nothing said, each at its field; then sends lost and handed out (R5; the table’s rows 14 and 15)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    const onClosed = vi.fn(async () => {});
    server.use(
      http.post('/api/v1/lent-records/lr-12/close', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderWithAuth(
      <MemoryRouter>
        <CloseDialog record={RECORD} onClose={() => {}} onClosed={onClosed} />
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move', 'stock.adjust'] },
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Close what will not come back · LN-000012',
    });
    const [first, second] = within(dialog).getAllByRole('textbox', {
      name: 'How many will not come back',
    });
    expect(first).toHaveFocus();
    const close = within(dialog).getByRole('button', { name: 'Close' });

    await user.type(first!, '5');
    await user.click(close);
    expect(
      await within(dialog).findByText(
        'Only 4 are still with them. Close no more than that.',
      ),
    ).toBeVisible();

    await user.clear(first!);
    await user.type(first!, '1');
    await user.click(close);
    expect(
      await within(dialog).findByText('Choose what happened to it.'),
    ).toBeVisible();

    const [lost] = within(dialog).getAllByRole('radio', {
      name: 'Lost, written off',
    });
    await user.click(lost!);
    await user.click(close);
    expect(
      await within(dialog).findByText(
        'Say what happened, such as “Lost in transit”.',
      ),
    ).toBeVisible();
    expect(sent).toEqual([]);

    const [note] = within(dialog).getAllByRole('textbox', {
      name: /What happened/,
    });
    await user.type(note!, 'Left at the booth');
    await user.type(second!, '1');
    const [, handedOut] = within(dialog).getAllByRole('radio', {
      name: 'Handed out, as a sample',
    });
    await user.click(handedOut!);
    await user.click(close);

    await vi.waitFor(() => expect(onClosed).toHaveBeenCalled());
    expect(sent).toEqual([
      {
        piles: [
          {
            lineId: 'line-1',
            lotId: 'lot-402',
            quantity: '1',
            outcome: 'lost',
            note: 'Left at the booth',
          },
          { lineId: 'line-2', quantity: '1', outcome: 'handed_out' },
        ],
      },
    ]);
  });

  it('says a refusal at the row its line and lot name, never above, as Hand over and Take back do (review 11, 2nd 14)', async () => {
    const user = userEvent.setup();
    const words =
      'Only 0 of STAND-01 are still with them. Close no more than that.';
    server.use(
      http.post('/api/v1/lent-records/lr-12/close', () =>
        apiError(409, words, 'loan_line_refused', { lineId: 'line-2' }),
      ),
    );
    renderWithAuth(
      <MemoryRouter>
        <CloseDialog
          record={RECORD}
          onClose={() => {}}
          onClosed={async () => {}}
        />
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move', 'stock.adjust'] },
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Close what will not come back · LN-000012',
    });
    const [first, second] = within(dialog).getAllByRole('textbox', {
      name: 'How many will not come back',
    });
    const handedOut = within(dialog).getAllByRole('radio', {
      name: 'Handed out, as a sample',
    });
    await user.type(first!, '1');
    await user.click(handedOut[0]!);
    await user.type(second!, '1');
    await user.click(handedOut[1]!);
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    await vi.waitFor(() => expect(second).toHaveAccessibleDescription(words));
    expect(first).not.toHaveAccessibleDescription(words);
    expect(within(dialog).getAllByText(words)).toHaveLength(1);
  });
});
