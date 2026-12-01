import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { ResetPasswordPage } from './reset-password-page';

const TOKEN = 'a-token-of-forty-three-characters-000000000';

/** The hint under a new password (ADR-096). */
const HINT = 'At least 15 characters. Try several unrelated words.';

/** The server's refusal of an obvious password, as it words it. */
const OBVIOUS =
  'This password is too easy to guess. Choose a different one rather than changing this one a little.';

function open() {
  return renderWithAuth(
    <MemoryRouter initialEntries={[`/reset-password?token=${TOKEN}`]}>
      <Routes>
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/login" element={<p>Sign in</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ResetPasswordPage', () => {
  it('hints the least length and several unrelated words (ADR-096)', () => {
    open();

    expect(
      screen.getByLabelText(/^New password/, { selector: 'input' }),
    ).toHaveAccessibleDescription(HINT);
  });

  it('marks a refused password, then takes another with the same link (ADR-096)', async () => {
    const sent: unknown[] = [];
    server.use(
      http.post('/api/v1/auth/reset-password', async ({ request }) => {
        sent.push(await request.json());
        return sent.length === 1
          ? HttpResponse.json(
              { statusCode: 400, message: OBVIOUS, code: 'password_refused' },
              { status: 400 },
            )
          : new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    open();

    const password = screen.getByLabelText(/^New password/, {
      selector: 'input',
    });
    await user.type(password, 'password1234567');
    await user.click(screen.getByRole('button', { name: 'Set new password' }));

    await waitFor(() =>
      expect(password).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(password).toHaveAccessibleDescription(`${OBVIOUS} ${HINT}`);
    expect(password).toHaveFocus();

    await user.clear(password);
    await user.type(password, 'kettle orbit lantern moss');
    await user.click(screen.getByRole('button', { name: 'Set new password' }));

    expect(await screen.findByText('Sign in')).toBeVisible();
    expect(sent).toEqual([
      { token: TOKEN, password: 'password1234567' },
      { token: TOKEN, password: 'kettle orbit lantern moss' },
    ]);
  });
});
