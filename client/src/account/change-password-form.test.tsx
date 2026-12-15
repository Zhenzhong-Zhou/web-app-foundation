import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';

import { apiError } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { ChangePasswordForm } from './change-password-form';

/** The hint under a new password (ADR-096). */
const HINT = 'At least 15 characters. Try several unrelated words.';

/** The server's refusal of a password found in a leak, as it words it. */
const LEAKED =
  'This password has appeared in a known data leak. Choose a different one rather than changing this one a little.';

/** The way on for a forgotten current password (#120, #904). */
const RESET_LINK = { name: 'Email me a reset link' };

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
    renderWithAuth(<ChangePasswordForm />);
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
    renderWithAuth(<ChangePasswordForm />);

    expect(newPasswordField()).toHaveAccessibleDescription(HINT);
  });

  it('marks the new password a refusal is about, the current one kept (ADR-096)', async () => {
    server.use(
      http.post('/api/v1/account/password', () =>
        apiError(400, LEAKED, 'password_refused'),
      ),
    );
    const user = userEvent.setup();
    renderWithAuth(<ChangePasswordForm />);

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

  // Someone who knows they have forgotten it sees the way on before they
  // type anything, as large services offer it (#904).
  it('offers a reset link under Current password from the start, the person kept signed in', async () => {
    const sent: unknown[] = [];
    server.use(
      http.post('/api/v1/auth/forgot-password', async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ sent: true }, { status: 202 });
      }),
    );
    const user = userEvent.setup();
    renderWithAuth(<ChangePasswordForm />);

    await user.click(screen.getByRole('button', RESET_LINK));

    expect(
      await screen.findByText(
        'A reset link is on its way to owner@alpha.example.com.',
      ),
    ).toBeInTheDocument();
    expect(sent).toEqual([{ email: 'owner@alpha.example.com' }]);
    // Still on the form, signed in: the reset signs out only when finished.
    expect(
      screen.getByLabelText(/^Current password/, { selector: 'input' }),
    ).toBeInTheDocument();
  });

  it('keeps one reset link when the current password is refused (#904)', async () => {
    server.use(
      http.post('/api/v1/account/password', () =>
        apiError(
          401,
          'That password is not correct. Check it and try again.',
          'password_incorrect',
        ),
      ),
    );
    const user = userEvent.setup();
    renderWithAuth(<ChangePasswordForm />);

    const current = screen.getByLabelText(/^Current password/, {
      selector: 'input',
    });
    await user.type(current, 'not-the-one-i-have');
    await user.type(newPasswordField(), 'several unrelated words here');
    await user.type(
      screen.getByLabelText(/^Confirm new password/, { selector: 'input' }),
      'several unrelated words here',
    );
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    await waitFor(() =>
      expect(current).toHaveAttribute('aria-invalid', 'true'),
    );
    expect(screen.getAllByRole('button', RESET_LINK)).toHaveLength(1);
  });
});
