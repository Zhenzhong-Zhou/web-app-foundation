import { Button, type SnackbarProps } from '@mui/material';
import type { Ref } from 'react';

import { FootSnackbar } from './foot-snackbar';

/**
 * The message after something that can be undone, a message at the foot
 * as every other (`FootSnackbar`): gone after `autoHideDuration` unless
 * someone is using it, and above whatever is pinned there.
 *
 * Its Undo is drawn here, the same in every message (#545): the caller
 * gives its word, what it does and, for a caller that moves focus to it, a
 * ref.
 */
export function UndoSnackbar({
  undoLabel,
  onUndo,
  undoRef,
  ...props
}: Omit<SnackbarProps, 'action'> & {
  open: boolean;
  /** Undo's word, from the caller's catalogue. */
  undoLabel: string;
  onUndo: () => void;
  undoRef?: Ref<HTMLButtonElement>;
}) {
  return (
    <FootSnackbar
      {...props}
      action={
        // Text, not the theme's filled default, whose grey under the
        // message's light words was under AA; its ring in those words too,
        // as the accent's is under 3 : 1 on the dark message.
        <Button
          ref={undoRef}
          variant="text"
          color="inherit"
          onClick={onUndo}
          sx={{ '&.Mui-focusVisible': { outlineColor: 'currentColor' } }}
        >
          {undoLabel}
        </Button>
      }
    />
  );
}
