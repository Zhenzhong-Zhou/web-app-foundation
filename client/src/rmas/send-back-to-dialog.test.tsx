import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { rmaDetail } from '../test/factories';
import { HOLDER_PLACES, LOCATIONS } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { SendBackToDialog } from './send-back-to-dialog';

/**
 * Where an RMA's goods come back to, read by the one read of places
 * (#631): our own sites alone, never a place that stands for whoever
 * holds goods lent, a site of no building of ours (ADR-099, R1).
 */
describe('SendBackToDialog', () => {
  it('offers our own sites alone, never a place that stands for whoever holds goods lent', async () => {
    server.use(
      http.get('/api/v1/locations', () =>
        HttpResponse.json([...LOCATIONS, ...HOLDER_PLACES]),
      ),
    );
    renderWithAuth(
      <SendBackToDialog
        open
        rma={rmaDetail({ sendBackTo: null })}
        canSeeLocations
        onClose={() => undefined}
        onSaved={() => undefined}
      />,
      { permissions: ['return_authorizations.update', 'locations.view'] },
    );
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('combobox', { name: 'Send back to' }),
    );
    // Both answer as the places come: Main Site among the options.
    await screen.findByRole('option', { name: 'Main Site' });
    expect(
      screen.getAllByRole('option').map((option) => option.textContent),
    ).toEqual(['Not chosen', 'Main Site']);
  });
});
