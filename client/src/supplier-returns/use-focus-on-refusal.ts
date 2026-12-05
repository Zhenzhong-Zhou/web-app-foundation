import { type RefObject, useEffect } from 'react';

/**
 * Ship back refused, nothing moved (ADR-098's table, row 8): focus where
 * the shelves are chosen again, Choose shelves, or the first shelf's field
 * while they are being chosen. Once for each refusal, as `refused` turns
 * true, a press clearing the last one before the server answers; and
 * again where Choose shelves is pressed while it shows, on the first
 * field, where the table puts it anyway.
 */
export function useFocusOnRefusal(
  refused: boolean,
  choosing: boolean,
  button: RefObject<HTMLElement | null>,
  shelves: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    if (!refused) return;
    const target = choosing
      ? shelves.current?.querySelector<HTMLElement>('input')
      : button.current;
    target?.focus();
  }, [refused, choosing, button, shelves]);
}
