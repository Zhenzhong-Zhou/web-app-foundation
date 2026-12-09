import { ThemeProvider } from '@mui/material/styles';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { themeFor } from '../theme';
import { ToastProvider } from './toast-provider';
import { UndoSnackbar } from './undo-snackbar';
import { useToast } from './use-toast';

function Save() {
  const toast = useToast();
  return (
    <button type="button" onClick={() => toast('Order raised')}>
      Save
    </button>
  );
}

/**
 * A confirmation and what stays at the foot of the screen until closed, a
 * language that would not load (ADR-081), stacked: neither covers the
 * other, the confirmation above.
 */
describe('ToastProvider', () => {
  it('shows a confirmation above the foot, in the same place, never over it', async () => {
    render(
      <ToastProvider foot={<div role="note">Couldn’t load 简体中文</div>}>
        <Save />
      </ToastProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    const confirmation = await screen.findByRole('status');
    const foot = screen.getByRole('note');
    expect(confirmation).toHaveTextContent('Order raised');
    expect(foot).toBeVisible();
    const stack = foot.parentElement!;
    expect(stack).toContainElement(confirmation);
    expect(getComputedStyle(stack).position).toBe('fixed');
    expect(
      confirmation.compareDocumentPosition(foot) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  // 55a: a confirmation may carry one button, "Open the order", which
  // does what its caller says and closes it.
  it('carries a button after its message that does what its caller says', async () => {
    let opened = 0;
    function Receive() {
      const toast = useToast();
      return (
        <button
          type="button"
          onClick={() =>
            toast('Received 20 each of FOCUS on PO-000009', {
              label: 'Open the order',
              onClick: () => {
                opened += 1;
              },
            })
          }
        >
          Receive
        </button>
      );
    }
    render(
      <ToastProvider>
        <Receive />
      </ToastProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Receive' }));
    const confirmation = await screen.findByRole('status');
    expect(confirmation).toHaveTextContent(
      'Received 20 each of FOCUS on PO-000009',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Open the order' }),
    );
    expect(opened).toBe(1);
  });

  // The app's buttons are contained: on the filled message that read white
  // on grey, 1.3:1 (review 2). Its own are text, in the message's colour.
  it('draws its buttons as text, not the app’s contained grey', async () => {
    function Copy() {
      const toast = useToast();
      return (
        <button
          type="button"
          onClick={() =>
            toast('Received 5 each of K2-60CT, new lot L-2026-11-23-1', {
              label: 'Copy code',
              onClick: () => undefined,
            })
          }
        >
          Receive
        </button>
      );
    }
    render(
      <ThemeProvider theme={themeFor('en')}>
        <ToastProvider>
          <Copy />
        </ToastProvider>
      </ThemeProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Receive' }));
    const copy = await screen.findByRole('button', { name: 'Copy code' });
    expect(copy).toHaveClass('MuiButton-text');
    expect(copy).not.toHaveClass('MuiButton-contained');
  });

  // ADR-094, E3: a lot made at receipt offers Copy code and Open the lot.
  it('carries several buttons in the order given, each doing what its caller says', async () => {
    const pressed: string[] = [];
    function Receive() {
      const toast = useToast();
      return (
        <button
          type="button"
          onClick={() =>
            toast('Received 5 each of FOCUS, new lot L-2026-11-22-1.', [
              { label: 'Copy code', onClick: () => pressed.push('copy') },
              { label: 'Open the lot', onClick: () => pressed.push('open') },
            ])
          }
        >
          Receive
        </button>
      );
    }
    render(
      <ToastProvider>
        <Receive />
      </ToastProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Receive' }));
    const message = await screen.findByRole('status');
    const buttons = [
      screen.getByRole('button', { name: 'Copy code' }),
      screen.getByRole('button', { name: 'Open the lot' }),
    ];
    expect(message).toContainElement(buttons[0]);
    expect(
      buttons[0].compareDocumentPosition(buttons[1]) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await userEvent.click(buttons[1]);
    expect(pressed).toEqual(['open']);
  });
});

/** A lot received, its message with Copy code, or plain. */
function Received({ copy }: { copy: boolean }) {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={() =>
        toast(
          'Received 5 each of FOCUS, new lot L-2026-12-08-1.',
          copy ? { label: 'Copy code', onClick: () => undefined } : undefined,
        )
      }
    >
      Receive
    </button>
  );
}

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

/** That long, then the second a message takes to go once it goes. */
async function pass(ms: number) {
  await wait(ms);
  await wait(1000);
}

/**
 * Its time (ADR-090, amended December 2026; #700): with a button, none,
 * since the button is why it is there; plain, 4 seconds; either held while
 * focus or the pointer is on it (WCAG 2.2.1).
 */
describe('ToastProvider, how long a message stays', () => {
  // Moving on its own as well, as user-event's own waits need.
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  function setUp(copy: boolean) {
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    render(
      <ToastProvider>
        <Received copy={copy} />
      </ToastProvider>,
    );
    return user;
  }

  it('with a button, is still there after 10 seconds, and goes once the button is used', async () => {
    const user = setUp(true);
    await user.click(screen.getByRole('button', { name: 'Receive' }));
    // As long as a plain one would take to go, and more.
    await pass(10_000);
    expect(screen.getByRole('status')).toHaveTextContent('new lot');

    await user.click(screen.getByRole('button', { name: 'Copy code' }));
    await wait(1000);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('plain, is there for 4 seconds, then goes', async () => {
    const user = setUp(false);
    await user.click(screen.getByRole('button', { name: 'Receive' }));
    await wait(3500);
    expect(screen.getByRole('status')).toBeInTheDocument();
    await pass(500);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('plain, waits while focus is on it, and runs again once focus has left', async () => {
    const user = setUp(false);
    await user.click(screen.getByRole('button', { name: 'Receive' }));
    // Its Close, the next thing after the page's own button.
    await user.tab();
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await pass(20_000);
    expect(screen.getByRole('status')).toBeInTheDocument();

    await user.tab();
    await pass(4000);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('plain, waits while the pointer is on it', async () => {
    const user = setUp(false);
    await user.click(screen.getByRole('button', { name: 'Receive' }));
    const message = screen.getByRole('status');
    await user.hover(message);
    await pass(20_000);
    expect(screen.getByRole('status')).toBeInTheDocument();

    await user.unhover(message);
    await pass(4000);
    expect(screen.queryByRole('status')).toBeNull();
  });
});

/**
 * The stack is measured once (ADR-090's review, finding 8): its height,
 * the confirmation's inside it, is the room a message takes, so the
 * confirmation sets no room and no place of its own.
 */
describe('ToastProvider, the room it takes', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('watches the stack’s size alone while a confirmation shows', async () => {
    const watched: Element[] = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(element: Element) {
          watched.push(element);
        }
        disconnect() {}
      },
    );
    render(
      <ToastProvider>
        <Save />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    const confirmation = await screen.findByRole('status');

    expect(watched).toHaveLength(1);
    expect(watched[0]).toContainElement(confirmation);
  });
});

/**
 * Undo's message and a confirmation shown at once are stacked, one above
 * the other in the provider's one place, never one over the other, and
 * neither replaces the other (ADR-090's review, finding 9).
 */
describe('ToastProvider, with Undo’s message', () => {
  it('stacks a confirmation and Undo’s message in its one place', async () => {
    render(
      <ToastProvider>
        <Save />
        <UndoSnackbar
          open
          onClose={() => undefined}
          message="Image removed"
          undoLabel="Undo"
          onUndo={() => undefined}
        />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    const confirmation = await screen.findByText('Order raised');
    const undone = screen.getByText('Image removed');
    const stack = (element: HTMLElement) =>
      element.closest<HTMLElement>('[data-foot-messages]');
    expect(stack(confirmation)).not.toBeNull();
    expect(stack(undone)).toBe(stack(confirmation));
    expect(screen.getByRole('button', { name: 'Undo' })).toBeVisible();
  });
});
