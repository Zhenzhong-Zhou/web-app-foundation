import { ThemeProvider } from '@mui/material';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { themeFor } from '../theme';
import { UNDO_MS, UndoSnackbar } from './undo-snackbar';

/** A removal's message with its Undo, and a button elsewhere on the page. */
function Removed({ onClose }: { onClose: (reason: string) => void }) {
  const [open, setOpen] = useState(true);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Remove
      </button>
      <UndoSnackbar
        open={open}
        onClose={(_event, reason) => onClose(reason)}
        message="Image removed"
        undoLabel="Undo"
        onUndo={() => setOpen(false)}
      />
    </>
  );
}

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

/** Undo's message waits while it is being used (WCAG 2.2.1). */
describe('UndoSnackbar', () => {
  // Moving on its own as well, as user-event's own waits need.
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it('waits while focus is on Undo, though the pointer comes and goes', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    render(<Removed onClose={onClose} />);
    const message = screen.getByText('Image removed');

    await user.tab();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus();
    await user.hover(message);
    await user.unhover(message);
    await wait(20_000);
    expect(onClose).not.toHaveBeenCalled();

    // Focus leaves too, past its Close: its time runs again.
    await user.tab();
    await user.tab();
    await wait(UNDO_MS);
    expect(onClose).toHaveBeenCalledWith('timeout');
  });

  it('waits while the pointer is on it, though focus comes and goes', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    render(<Removed onClose={onClose} />);
    const message = screen.getByText('Image removed');

    await user.hover(message);
    await user.tab();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Undo' })).toHaveFocus();
    await user.tab();
    await user.tab();
    await wait(20_000);
    expect(onClose).not.toHaveBeenCalled();

    await user.unhover(message);
    await wait(UNDO_MS);
    expect(onClose).toHaveBeenCalledWith('timeout');
  });

  it('runs its time again when shown after an Undo pressed under the pointer', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    render(<Removed onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await wait(1000);
    expect(screen.queryByText('Image removed')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Remove' }));
    await wait(UNDO_MS);
    expect(onClose).toHaveBeenCalledWith('timeout');
  });

  // Its Close settles at once, as the timer would (S5a): the one way to
  // let a removal go before its time, as every other message's ×.
  it('has a Close that ends it at once, as its time would', async () => {
    const onClose = vi.fn();
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    render(<Removed onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalledWith('clickaway');
  });

  it('gives every caller one length, its own constant', async () => {
    const onClose = vi.fn();
    render(<Removed onClose={onClose} />);
    await wait(UNDO_MS - 100);
    expect(onClose).not.toHaveBeenCalled();
    await wait(200);
    expect(onClose).toHaveBeenCalledWith('timeout');
  });

  it('draws its Close a fingertip each way on touch, by the theme', () => {
    render(
      <ThemeProvider theme={themeFor('en')}>
        <Removed onClose={vi.fn()} />
      </ThemeProvider>,
    );
    expect(screen.getByRole('button', { name: 'Close' })).toHaveClass(
      'MuiIconButton-root',
    );
  });

  // The theme's filled default was under AA under the message's light
  // words (#545); the ring's colour is measured by the accessibility suite.
  it('draws its Undo as a text button in the message’s own colour', () => {
    render(
      <ThemeProvider theme={themeFor('en')}>
        <Removed onClose={vi.fn()} />
      </ThemeProvider>,
    );
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(undo).toHaveClass('MuiButton-text', 'MuiButton-colorInherit');
    expect(undo).not.toHaveClass('MuiButton-contained');
  });
});
