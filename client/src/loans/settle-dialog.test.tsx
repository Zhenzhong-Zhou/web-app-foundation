import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type { BorrowedRecordDetail } from '../api/types.gen';
import { apiError } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { SettleDialog } from './settle-dialog';

/** A moisture analyser, 1 still here; a tripod, 2. */
const RECORD = {
  id: 'bw-3',
  number: 'BW-000003',
  status: 'borrowed',
  partnerId: 'pacific',
  partnerName: 'Pacific Labs',
  lines: [
    {
      id: 'line-1',
      variantId: null,
      sku: null,
      description: 'Moisture analyser',
      quantity: '1.0000',
      stillHere: '1.0000',
    },
    {
      id: 'line-2',
      variantId: null,
      sku: null,
      description: 'Tripod',
      quantity: '2.0000',
      stillHere: '2.0000',
    },
  ],
  settlements: [],
} as unknown as BorrowedRecordDetail;

describe('SettleDialog', () => {
  it('says a refusal at the row its line names, never above, as Hand over and Take back do (review 11, 2nd 14)', async () => {
    const user = userEvent.setup();
    const words = 'Only 2 of Tripod are still here. Choose no more than that.';
    server.use(
      http.post('/api/v1/borrowed-records/bw-3/give-back', () =>
        apiError(409, words, 'loan_line_refused', { lineId: 'line-2' }),
      ),
    );
    renderWithAuth(
      <MemoryRouter>
        <SettleDialog
          settling="giveBack"
          record={RECORD}
          onClose={() => {}}
          onSettled={async () => {}}
        />
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move'] },
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Give back · BW-000003',
    });
    const [first, second] = within(dialog).getAllByRole('textbox', {
      name: 'How many go back',
    });
    await user.type(first!, '1');
    await user.type(second!, '2');
    await user.click(within(dialog).getByRole('button', { name: 'Give back' }));

    await vi.waitFor(() => expect(second).toHaveAccessibleDescription(words));
    expect(first).not.toHaveAccessibleDescription(words);
    expect(within(dialog).getAllByText(words)).toHaveLength(1);
  });
});
