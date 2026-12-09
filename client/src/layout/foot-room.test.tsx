import { render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useMessageFoot, usePinnedFoot } from './foot-room';

const pinned = () =>
  document.documentElement.style.getPropertyValue('--pinned-foot');
const messageRoom = () =>
  document.documentElement.style.getPropertyValue('--message-foot');

/** jsdom has none: one whose callbacks a test calls, as a size changes. */
const observers: { resized: () => void }[] = [];
function stubResizeObserver() {
  observers.length = 0;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(resized: () => void) {
        observers.push({ resized });
      }
      observe() {}
      disconnect() {}
    },
  );
}

/** A message at the foot. */
function Message() {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  useMessageFoot(element);
  return <div ref={setElement} />;
}

/** Something pinned at the foot, taking `room` px of it. */
function Pinned({ room }: { room: number }) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  usePinnedFoot(element, () => room);
  return <div ref={setElement} />;
}

/**
 * What a message at the foot leaves room for (ADR-090, amended December
 * 2026): set by the pinned thing, as `--bar-height` is by the top bar; the
 * largest while two are, a dialog over a list with its bar; given back as
 * each goes.
 */
describe('usePinnedFoot', () => {
  it('sets the largest room on the root, and takes each away as it goes', () => {
    const { unmount: barGoes } = render(<Pinned room={72} />);
    expect(pinned()).toBe('72px');

    const { unmount: dialogCloses } = render(<Pinned room={120} />);
    expect(pinned()).toBe('120px');

    dialogCloses();
    expect(pinned()).toBe('72px');
    barGoes();
    expect(pinned()).toBe('');
  });
});

/**
 * A message's room is its own size, read when that size changes, never as
 * the page scrolls or the window moves (ADR-090's review, finding 6): the
 * provider's stack is on every page, so a read on each scroll ran on every
 * page.
 */
describe('useMessageFoot', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads the message’s height as it changes, and never on a scroll or a resize of the window', () => {
    stubResizeObserver();
    let reads = 0;
    const height = vi
      .spyOn(HTMLElement.prototype, 'offsetHeight', 'get')
      .mockImplementation(() => {
        reads += 1;
        return 40;
      });
    const { unmount } = render(<Message />);
    expect(messageRoom()).toBe('48px');
    const first = reads;

    window.dispatchEvent(new Event('scroll'));
    window.dispatchEvent(new Event('resize'));
    expect(reads).toBe(first);

    observers.forEach((observer) => observer.resized());
    expect(reads).toBe(first + 1);

    unmount();
    height.mockRestore();
    expect(messageRoom()).toBe('');
  });
});
