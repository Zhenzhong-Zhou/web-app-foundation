import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import type { RunDetail } from '../api/types.gen';
import { apiError } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { RecordOutputDialog } from './record-output-dialog';

/** A released run with no batch yet: its first output names one. */
const RUN: RunDetail = {
  id: 'run-1',
  outputVariantId: 'variant-output',
  bomId: 'bom-1',
  partnerId: null,
  locationId: 'loc-wip',
  quantityPlanned: '500.0000',
  quantityProduced: '0.0000',
  status: 'released',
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

/** The same run, made from BF-2609, which expires on 30 June 2027. */
const DATED: RunDetail = {
  ...RUN,
  outputExpiry: {
    expiresBy: '2027-06-30',
    lotId: 'lot-bf',
    code: 'BF-2609',
    expiredAsMade: false,
  },
};

const LATER =
  'Lot BF-2609 expires on Jun 30, 2027, so a batch made from it can’t expire later. Give a day on or before Jun 30, 2027.';

const REFUSAL =
  'ASH-06O1 was the code of lot ASH-0601 until Nov 24, 2026. A code is never given to a second lot. Type another code.';

describe('RecordOutputDialog', () => {
  it('says what is recorded so far as the page writes it, 1,200 not 1200.0000 (#160)', () => {
    renderWithAuth(
      <RecordOutputDialog
        open
        run={{
          ...RUN,
          quantityPlanned: '1500.0000',
          quantityProduced: '1200.0000',
        }}
        onClose={() => undefined}
        onRecorded={() => undefined}
      />,
    );

    expect(screen.getByText(/recorded so far/)).toHaveTextContent(
      /^1,200 recorded so far against a plan of 1,500\.$/,
    );
  });

  // ADR-094 amended, R11, 8a: another lot's former code, refused under
  // the field with no button, since this field is not the shared one.
  it('says the server’s refusal of another lot’s former code under the batch number, focus there, with no button, what was typed kept', async () => {
    const sent: unknown[] = [];
    server.use(
      http.post(
        '/api/v1/production-orders/run-1/output',
        async ({ request }) => {
          sent.push(await request.json());
          return apiError(409, REFUSAL, 'lot_code_former');
        },
      ),
    );
    const user = userEvent.setup();
    renderWithAuth(
      <RecordOutputDialog
        open
        run={RUN}
        onClose={() => undefined}
        onRecorded={() => undefined}
      />,
    );

    await user.type(
      screen.getByRole('textbox', { name: /^Finished this time/ }),
      '1200',
    );
    const batch = screen.getByRole('textbox', { name: /^Batch number/ });
    await user.type(batch, 'ASH-06O1');
    await user.click(screen.getByRole('button', { name: 'Record' }));

    await waitFor(() => expect(batch).toHaveAccessibleDescription(REFUSAL));
    expect(batch).toHaveFocus();
    expect(batch).toBeInvalid();
    expect(screen.getAllByText(REFUSAL)).toHaveLength(1);
    expect(
      screen.queryByRole('button', { name: /^Use / }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('textbox', { name: /^Finished this time/ }),
    ).toHaveValue('1200');
    expect(sent).toEqual([{ quantity: '1200', lot: { code: 'ASH-06O1' } }]);

    // Another code typed: the refusal was of the one sent.
    await user.clear(batch);
    await user.type(batch, 'ASH-0602');
    expect(batch).toBeValid();
    expect(batch).not.toHaveAccessibleDescription();
  });

  // ADR-032 amended, #331: a new batch expires no later than its lots.
  it('fills Expires with the day the run’s lots allow, saying which lot gives it, and sends it', async () => {
    const sent: unknown[] = [];
    server.use(
      http.post(
        '/api/v1/production-orders/run-1/output',
        async ({ request }) => {
          sent.push(await request.json());
          return new Response(JSON.stringify({ movement: {} }), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          });
        },
      ),
    );
    const user = userEvent.setup();
    renderWithAuth(
      <RecordOutputDialog
        open
        run={DATED}
        onClose={() => undefined}
        onRecorded={() => undefined}
      />,
    );

    const expires = screen.getByLabelText(/^Expires/);
    expect(expires).toHaveValue('2027-06-30');
    expect(expires).toHaveAccessibleDescription(
      'Lot BF-2609 expires on Jun 30, 2027, so this batch can’t expire later.',
    );

    await user.type(
      screen.getByRole('textbox', { name: /^Finished this time/ }),
      '980',
    );
    await user.type(
      screen.getByRole('textbox', { name: /^Batch number/ }),
      'FOC-2609-01',
    );
    await user.click(screen.getByRole('button', { name: 'Record' }));

    await waitFor(() =>
      expect(sent).toEqual([
        {
          quantity: '980',
          lot: { code: 'FOC-2609-01', expiresAt: '2027-06-30' },
        },
      ]),
    );
  });

  // S28a: a lot the run was issued has expired by now, so its day wins.
  it('says in amber before Record that a batch dated by an expired lot is expired as made', () => {
    renderWithAuth(
      <RecordOutputDialog
        open
        run={{
          ...DATED,
          outputExpiry: {
            ...DATED.outputExpiry!,
            expiresBy: '2026-11-30',
            expiredAsMade: true,
          },
        }}
        onClose={() => undefined}
        onRecorded={() => undefined}
      />,
    );

    const expires = screen.getByLabelText(/^Expires/);
    expect(expires).toHaveValue('2026-11-30');
    expect(expires).toBeValid();
    expect(expires).toHaveAccessibleDescription(
      'Lot BF-2609’s expiry, Nov 30, 2026, has come: this batch is expired as it is made, so it can’t ship or go into a run. Record it, then write it off on Inventory with Correct the count.',
    );
  });

  it('says the server’s refusal of a later day under Expires, focus there, once, and clears it when the day changes', async () => {
    server.use(
      http.post('/api/v1/production-orders/run-1/output', () =>
        apiError(400, LATER, 'output_expiry_refused'),
      ),
    );
    const user = userEvent.setup();
    renderWithAuth(
      <RecordOutputDialog
        open
        run={DATED}
        onClose={() => undefined}
        onRecorded={() => undefined}
      />,
    );

    await user.type(
      screen.getByRole('textbox', { name: /^Finished this time/ }),
      '980',
    );
    await user.type(
      screen.getByRole('textbox', { name: /^Batch number/ }),
      'FOC-2609-01',
    );
    const expires = screen.getByLabelText(/^Expires/);
    await user.clear(expires);
    await user.type(expires, '2027-07-31');
    await user.click(screen.getByRole('button', { name: 'Record' }));

    await waitFor(() => expect(expires).toHaveAccessibleDescription(LATER));
    expect(expires).toHaveFocus();
    expect(expires).toBeInvalid();
    expect(screen.getAllByText(LATER)).toHaveLength(1);

    await user.clear(expires);
    await user.type(expires, '2027-06-30');
    expect(expires).toBeValid();
    expect(expires).toHaveAccessibleDescription(
      'Lot BF-2609 expires on Jun 30, 2027, so this batch can’t expire later.',
    );
  });

  it('leaves Expires empty, with no line, where the run’s lots have no day', () => {
    renderWithAuth(
      <RecordOutputDialog
        open
        run={RUN}
        onClose={() => undefined}
        onRecorded={() => undefined}
      />,
    );

    const expires = screen.getByLabelText(/^Expires/);
    expect(expires).toHaveValue('');
    expect(expires).not.toHaveAccessibleDescription();
  });
});
