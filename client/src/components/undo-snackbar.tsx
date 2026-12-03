import { Button, Snackbar, type SnackbarProps } from '@mui/material';
import { type Ref, useState } from 'react';

/**
 * The message after something that can be undone, gone after
 * `autoHideDuration` unless someone is using it (WCAG 2.2.1): its timer
 * waits while focus or the pointer is on it, and runs again only once both
 * have left. MUI's own runs again as soon as either leaves, so a pointer
 * passing over it while focus sat on Undo let the message go, and focus
 * with it.
 *
 * Its Undo is drawn here, the same in every message (#545): the caller
 * gives its word, what it does and, for a caller that moves focus to it, a
 * ref.
 */
export function UndoSnackbar({
  open,
  autoHideDuration,
  onFocus,
  onBlur,
  onMouseEnter,
  onMouseLeave,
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
  const [focused, setFocused] = useState(false);
  const [pointed, setPointed] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    // Shown again: whatever held it last time went with it, unannounced,
    // as a pressed Undo does.
    if (open) {
      setFocused(false);
      setPointed(false);
    }
  }

  return (
    <Snackbar
      {...props}
      open={open}
      // No timer while held, so MUI's resume when one of the two leaves
      // starts nothing; given back once both have, it starts again.
      autoHideDuration={focused || pointed ? null : autoHideDuration}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      onMouseEnter={(event) => {
        setPointed(true);
        onMouseEnter?.(event);
      }}
      onMouseLeave={(event) => {
        setPointed(false);
        onMouseLeave?.(event);
      }}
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
