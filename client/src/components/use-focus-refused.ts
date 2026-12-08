import { useEffect } from 'react';

/**
 * Focus goes to the field with the id given once the server refuses what
 * it holds, the refusal put at its field (design-language.md, "Refusals at
 * their field"). A form clears its refusal on each send, so a second one
 * focuses the field again.
 *
 * For NewPasswordField and Record output, and for a form on useFormCheck
 * until #310 brings a server's refusal to the hook.
 */
export function useFocusRefused(id: string, refused: boolean) {
  useEffect(() => {
    if (refused) document.getElementById(id)?.focus();
  }, [id, refused]);
}
