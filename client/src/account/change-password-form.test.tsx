import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import { server } from '../test/setup';
import { ChangePasswordForm } from './change-password-form';

/** The hint under a new password (ADR-096). */
const HINT = 'At least 15 characters. Try several unrelated words.';

/** The server's refusal of a password found in a leak, as it words it. */
const LEAKED =
  'This password has appeared in a known data leak. Choose a different one rather than changing this one a little.';

const newPasswordField = () =>
  screen.getByLabelText(/^New password/, { selector: 'input' });

describe('ChangePasswordForm', () => {
  it('hints the least length and several unrelated words (ADR-096)', () => {
    render(<ChangePasswordForm />);

    expect(newPasswordField()).toHaveAccessibleDescription(HINT);
  });

  it('marks the new password a refusal is about, the current one kept (ADR-096)', async () => {
    server.use(
      http.post('/api/v1/account/password', () =>
        HttpResponse.json(
          { statusCode: 400, message: LEAKED, code: 'password_refused' },
          { status: 400 },
        ),
      ),
    );
    const user = userEvent.setup();
    render(<ChangePasswordForm />);

    const current = screen.getByLabelText(/^Current password/, {
      selector: 'input',
    });
    await user.type(current, 'the-one-i-have-now');
    await user.type(newPasswordField(), 'password1234567');
    await user.type(
      screen.getByLabelText(/^Confirm new password/, { selector: 'input' }),
      'password1234567',
    );
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    await waitFor(() =>
      expect(newPasswordField()).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(newPasswordField()).toHaveAccessibleDescription(`${LEAKED} ${HINT}`);
    expect(newPasswordField()).toHaveFocus();
    // The current password was right: kept, and not marked.
    expect(current).toHaveValue('the-one-i-have-now');
    expect(current).not.toHaveAttribute('aria-invalid', 'true');
  });
});
