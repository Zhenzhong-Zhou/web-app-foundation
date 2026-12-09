import { useLayoutEffect } from 'react';

/**
 * How much of the screen's foot something pinned there takes, from its top
 * edge down, set by the pinned thing, as `--bar-height` is set by the top
 * bar (ADR-090, amended December 2026; #700, #545): a list's bar, an open
 * dialog's buttons where its paper stands on the foot. A message at the
 * foot sits above it.
 */
const PINNED = '--pinned-foot';

/**
 * How much of the screen's foot a message takes while it shows, set by the
 * message: the page gains it at its foot, and a list with a pinned bar
 * before the bar, so the last row scrolls clear of the message.
 */
const MESSAGE = '--message-foot';

/** What is pinned at the foot as CSS reads it: 0 while nothing is. */
export const PINNED_FOOT_VAR = `var(${PINNED}, 0px)`;

/** What a message takes at the foot as CSS reads it: 0 while none shows. */
export const MESSAGE_FOOT_VAR = `var(${MESSAGE}, 0px)`;

/**
 * Where a message sits: MUI's own place for a snackbar, 8 px from the foot
 * below `sm` and 24 px from it, lifted above whatever is pinned there.
 */
export const ABOVE_THE_FOOT = {
  bottom: {
    xs: `calc(${PINNED_FOOT_VAR} + 8px)`,
    sm: `calc(${PINNED_FOOT_VAR} + 24px)`,
  },
} as const;

/** The room a message leaves between itself and a row above it. */
const MESSAGE_GAP = 8;

/**
 * Each property's rooms, by whoever set them, and how each measures its
 * own again: a dialog over a list with its bar, or a confirmation beside
 * an Undo, set one each, and the largest is written.
 */
const rooms = new Map<string, Map<() => void, number>>([
  [PINNED, new Map()],
  [MESSAGE, new Map()],
]);

function write(property: string) {
  const largest = Math.max(0, ...rooms.get(property)!.values());
  const root = document.documentElement.style;
  const next = largest > 0 ? `${largest}px` : '';
  // Written only when it changes: each write restyles the whole page.
  if (root.getPropertyValue(property) === next) return;
  if (next) root.setProperty(property, next);
  else root.removeProperty(property);
  // A message's room moves a bar down the page, which no resize says.
  if (property === MESSAGE)
    for (const update of rooms.get(PINNED)!.keys()) update();
}

/**
 * The room `element` takes at the foot, measured now, then again as it
 * changes size; given back when it goes. Something pinned is measured too
 * as the window changes size and as the page scrolls, which moves a bar
 * that sticks only once the list's end comes up. A message's room is its
 * own height alone, so it is read only as that changes (ADR-090's review,
 * finding 6): the provider's stack is on every page.
 */
function useRoom(
  property: string,
  element: HTMLElement | null,
  measure: (element: HTMLElement) => number,
) {
  useLayoutEffect(() => {
    if (!element) return;
    const own = rooms.get(property)!;
    const update = () => {
      own.set(update, measure(element));
      write(property);
    };
    update();
    // Not in jsdom, as Help's panel finds; measured once there.
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(element);
    const followsTheWindow = property === PINNED;
    if (followsTheWindow) {
      window.addEventListener('resize', update);
      window.addEventListener('scroll', update, { passive: true });
    }
    return () => {
      observer?.disconnect();
      if (followsTheWindow) {
        window.removeEventListener('resize', update);
        window.removeEventListener('scroll', update);
      }
      own.delete(update);
      write(property);
    };
  }, [property, element, measure]);
}

/**
 * How much of the screen's foot an element takes, from its top edge down:
 * a bar that sticks there, or rides above it at the list's end.
 */
export function fromItsTop(element: HTMLElement): number {
  return Math.max(0, window.innerHeight - element.getBoundingClientRect().top);
}

/**
 * Something pinned at the foot, while it is on the page: `measure`, kept
 * the same across renders, says how much of the foot it takes.
 */
export function usePinnedFoot(
  element: HTMLElement | null,
  measure: (element: HTMLElement) => number,
): void {
  useRoom(PINNED, element, measure);
}

/** A message's height and the gap above it; none while it has none. */
function messageRoom(element: HTMLElement): number {
  const height = element.offsetHeight;
  return height > 0 ? height + MESSAGE_GAP : 0;
}

/** A message at the foot, while it is on the page. */
export function useMessageFoot(element: HTMLElement | null): void {
  useRoom(MESSAGE, element, messageRoom);
}
