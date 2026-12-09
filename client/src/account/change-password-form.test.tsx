import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';

import { apiError } from '../test/handlers';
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
  afterEach(() => {
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  // As Your account's other two forms (ADR-090's review, finding 15): its
  // own words, beside its button, in a status there before the change.
  it('says what it changed beside its button, in a status there before', async () => {
    server.use(
      http.post('/api/v1/account/password', () =>
        HttpResponse.json({ otherSessionsRevoked: 2 }),
      ),
    );
    Element.prototype.scrollIntoView = () => undefined;
    const user = userEvent.setup();
    render(<ChangePasswordForm />);
    const button = screen.getByRole('button', { name: 'Change password' });
    const region = button.parentElement!.querySelector('[role="status"]');
    expect(region).toHaveTextContent('');

    await user.type(
      screen.getByLabelText(/^Current password/, { selector: 'input' }),
      'the-one-i-have-now',
    );
    await user.type(newPasswordField(), 'several unrelated words here');
    await user.type(
      screen.getByLabelText(/^Confirm new password/, { selector: 'input' }),
      'several unrelated words here',
    );
    await user.click(button);

    await waitFor(() =>
      expect(region).toHaveTextContent(
        'Password changed. 2 other devices were signed out.',
      ),
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('hints the least length and several unrelated words (ADR-096)', () => {
    render(<ChangePasswordForm />);

    expect(newPasswordField()).toHaveAccessibleDescription(HINT);
  });

  it('marks the new password a refusal is about, the current one kept (ADR-096)', async () => {
    server.use(
      http.post('/api/v1/account/password', () =>
        apiError(400, LEAKED, 'password_refused'),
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
