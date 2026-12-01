import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { TestProviders } from '../test/test-providers';
import { NewPasswordField } from './new-password-field';

describe('NewPasswordField', () => {
  it('marks the field refused, its hint in its own colour (ADR-096)', () => {
    render(
      <>
        <p id="refusal">This password is too easy to guess.</p>
        <NewPasswordField id="pw" label="Password" refusedBy="refusal" />
      </>,
      { wrapper: TestProviders },
    );

    const field = screen.getByLabelText(/^Password/, { selector: 'input' });
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription(
      'This password is too easy to guess. At least 15 characters. Try several unrelated words.',
    );
    // Red under a long-enough password read as length the fault (#725's
    // walkthrough panel): the hint is no refusal.
    expect(document.getElementById('pw-helper-text')).not.toHaveClass(
      'Mui-error',
    );
  });
});
