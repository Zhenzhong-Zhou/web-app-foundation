import { type RefObject, useEffect } from 'react';

/**
 * Focus on what `ref` holds once `when` turns true: a page that a link or
 * an action asked to begin somewhere, once it has read what it shows, as
 * a supplier return just raised begins at its title, and a lot's page at
 * Return to supplier… when an expired lot's words led there (ADR-098).
 */
export function useFocusWhen(
  ref: RefObject<HTMLElement | null>,
  when: boolean,
): void {
  useEffect(() => {
    if (when) ref.current?.focus();
  }, [ref, when]);
}

/**
 * Focus on what `ref` holds each time `times` rises: a page that lands at
 * its title after each action that reads it again, once the dialog that
 * acted has left the page, so the dialog's own focus does not take it
 * back, as a lent record's page after Hand over (ADR-099).
 */
export function useFocusEach(
  ref: RefObject<HTMLElement | null>,
  times: number,
): void {
  useEffect(() => {
    if (times) ref.current?.focus();
  }, [ref, times]);
}
