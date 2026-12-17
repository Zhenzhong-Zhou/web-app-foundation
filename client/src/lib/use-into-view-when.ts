import { useEffect } from 'react';

/**
 * Brings the element with `id` into view once `when` turns true, the
 * nearest edge only: a line that appears at the foot of a dialog's
 * scrolling body, as Report sold's hint when its day moves, is never left
 * under the buttons at Larger text until scrolled (ADR-099, review 54).
 */
export function useIntoViewWhen(id: string, when: boolean): void {
  useEffect(() => {
    if (when) {
      document.getElementById(id)?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [id, when]);
}
