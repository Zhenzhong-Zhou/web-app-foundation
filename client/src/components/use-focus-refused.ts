import { useEffect } from 'react';

/**
 * Focus goes to the field with the id given once the server refuses what
 * it holds, the refusal put at its field (design-language.md, "Refusals at
 * their field"). A form clears its refusal on each send, so a second one
 * focuses the field again.
 *
 * A form on useFormCheck names the field there instead (`refused`); this
 * stays for NewPasswordField and Record output until #310 moves each.
 */
export function useFocusRefused(id: string, refused: boolean) {
  useEffect(() => {
    if (refused) document.getElementById(id)?.focus();
  }, [id, refused]);
}
