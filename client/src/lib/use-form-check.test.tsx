import { Button, MenuItem, TextField } from '@mui/material';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type SubmitEvent, useRef, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useFormCheck } from './use-form-check';

/**
 * A form as Receive stock is: a field focused by its id, as a picker that
 * takes no ref; a select by MUI's handle, whose focus() is its box; a text
 * field by its input. `refused` stands for the field a server's refusal
 * names.
 */
function Form({
  refused = null,
  onSend = vi.fn(),
}: {
  refused?: 'name' | 'kind' | 'amount' | null;
  onSend?: () => void;
}) {
  const [form, setForm] = useState({ name: '', kind: '', amount: '' });
  const kindRef = useRef<{ focus: () => void }>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const fields = useFormCheck(
    { name: 'form-name', kind: kindRef, amount: amountRef },
    { refused },
  );

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    // Found out of the form's order: the first on screen takes focus.
    const passed = fields.check({
      amount: form.amount ? undefined : 'Type an amount.',
      kind: form.kind ? undefined : 'Choose a kind.',
      name: form.name ? undefined : 'Type a name.',
    });
    if (passed) onSend();
  }

  return (
    <form noValidate onSubmit={handleSubmit}>
      <TextField
        id="form-name"
        label="Name"
        value={form.name}
        onChange={(event) => {
          fields.clear('name');
          setForm((now) => ({ ...now, name: event.target.value }));
        }}
        error={!!fields.messages.name}
        helperText={fields.messages.name}
      />
      <TextField
        id="form-kind"
        label="Kind"
        select
        value={form.kind}
        onChange={(event) => {
          fields.clear('kind');
          setForm((now) => ({ ...now, kind: event.target.value }));
        }}
        inputRef={kindRef}
        error={!!fields.messages.kind}
        helperText={fields.messages.kind}
      >
        <MenuItem value="box">Box</MenuItem>
      </TextField>
      <TextField
        id="form-amount"
        label="Amount"
        inputRef={amountRef}
        value={form.amount}
        onChange={(event) => {
          fields.clear('amount');
          setForm((now) => ({ ...now, amount: event.target.value }));
        }}
        error={!!fields.messages.amount}
        helperText={fields.messages.amount}
      />
      <Button
        onClick={() =>
          fields.refuse('kind', 'Choose a kind first, then Count.')
        }
      >
        Count
      </Button>
      <Button onClick={() => fields.reset()}>Cancel</Button>
      <Button type="submit">Save</Button>
    </form>
  );
}

const name = () => screen.getByRole('textbox', { name: 'Name' });
const kind = () => screen.getByRole('combobox', { name: 'Kind' });
const amount = () => screen.getByRole('textbox', { name: 'Amount' });

/**
 * The form's own check (#310), Receive stock's moved out: what each field
 * needs said under it, focus on the first in the form's order, and a
 * field's message gone once it changes.
 */
describe('useFormCheck', () => {
  it('says what each field needs and focuses the first on screen, sending nothing', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<Form onSend={onSend} />);

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(name()).toHaveFocus();
    expect(name()).toHaveAccessibleDescription('Type a name.');
    expect(name()).toHaveAttribute('aria-invalid', 'true');
    expect(kind()).toHaveAccessibleDescription('Choose a kind.');
    expect(amount()).toHaveAccessibleDescription('Type an amount.');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('focuses a select’s visible box by its handle, never its hidden input', async () => {
    const user = userEvent.setup();
    render(<Form />);

    await user.type(name(), 'Crate');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(kind()).toHaveFocus();
  });

  it('takes a field’s message away once it changes, the others staying', async () => {
    const user = userEvent.setup();
    render(<Form />);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.type(amount(), '5');

    expect(amount()).not.toHaveAccessibleDescription('Type an amount.');
    expect(amount()).toHaveAttribute('aria-invalid', 'false');
    expect(name()).toHaveAccessibleDescription('Type a name.');
    expect(kind()).toHaveAccessibleDescription('Choose a kind.');
  });

  it('sets the messages whole on each check, and sends once nothing is found', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<Form onSend={onSend} />);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.type(name(), 'Crate');
    await user.click(kind());
    await user.click(screen.getByRole('option', { name: 'Box' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(amount()).toHaveFocus();
    expect(amount()).toHaveAccessibleDescription('Type an amount.');
    expect(onSend).not.toHaveBeenCalled();

    await user.type(amount(), '5');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(onSend).toHaveBeenCalledOnce();
  });

  it('says a message found outside the check at its field, focus there, keeping the rest', async () => {
    const user = userEvent.setup();
    render(<Form />);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('button', { name: 'Count' }));

    expect(kind()).toHaveFocus();
    expect(kind()).toHaveAccessibleDescription(
      'Choose a kind first, then Count.',
    );
    expect(name()).toHaveAccessibleDescription('Type a name.');
  });

  it('clears every message as the form closes', async () => {
    const user = userEvent.setup();
    render(<Form />);

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(name()).not.toHaveAccessibleDescription('Type a name.');
    expect(kind()).not.toHaveAccessibleDescription('Choose a kind.');
    expect(amount()).not.toHaveAccessibleDescription('Type an amount.');
  });

  // As useFocusRefused does: a form clears its refusal on each send.
  it('focuses the field a refusal from the server names, again on each refusal', () => {
    const { rerender } = render(<Form />);
    expect(document.body).toHaveFocus();

    rerender(<Form refused="amount" />);
    expect(amount()).toHaveFocus();

    name().focus();
    rerender(<Form refused={null} />);
    expect(name()).toHaveFocus();

    rerender(<Form refused="amount" />);
    expect(amount()).toHaveFocus();
  });
});
