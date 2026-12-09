import Close from '@mui/icons-material/Close';
import { Button, IconButton, type SnackbarProps } from '@mui/material';
import type { Ref } from 'react';
import { useIntl } from 'react-intl';

import { FootSnackbar } from './foot-snackbar';

/**
 * How long every Undo is offered while neither focus nor the pointer is on
 * its message, which holds it (WCAG 2.2.1): one length for Home, Items'
 * several at once and the gallery (ADR-090's review, S5a).
 */
export const UNDO_MS = 10_000;

/**
 * The message after something that can be undone, a message at the foot
 * as every other (`FootSnackbar`): gone after `UNDO_MS` unless someone is
 * using it, and above whatever is pinned there. Unlike a message with any
 * other button it goes by itself, since the change it undoes settles as it
 * goes: the gallery sends a removal only then.
 *
 * Its Undo is drawn here, the same in every message (#545): the caller
 * gives its word, what it does and, for a caller that moves focus to it, a
 * ref. Its Close is every message's, a fingertip each way on touch by the
 * theme's own icon button: it settles the change at once, through
 * `onClose`, as the time running out would.
 */
export function UndoSnackbar({
  undoLabel,
  onUndo,
  undoRef,
  ...props
}: Omit<SnackbarProps, 'action' | 'autoHideDuration'> & {
  open: boolean;
  /** Undo's word, from the caller's catalogue. */
  undoLabel: string;
  onUndo: () => void;
  undoRef?: Ref<HTMLButtonElement>;
}) {
  const intl = useIntl();
  // Text, not the theme's filled default, whose grey under the message's
  // light words was under AA; its ring in those words too, as the accent's
  // is under 3 : 1 on the dark message.
  const ring = { '&.Mui-focusVisible': { outlineColor: 'currentColor' } };

  return (
    <FootSnackbar
      {...props}
      autoHideDuration={UNDO_MS}
      action={
        <>
          <Button
            ref={undoRef}
            variant="text"
            color="inherit"
            onClick={onUndo}
            sx={ring}
          >
            {undoLabel}
          </Button>
          <IconButton
            color="inherit"
            onClick={(event) => props.onClose?.(event, 'escapeKeyDown')}
            aria-label={intl.formatMessage({
              id: 'common.close',
              defaultMessage: 'Close',
            })}
            sx={ring}
          >
            <Close fontSize="small" />
          </IconButton>
        </>
      }
    />
  );
}
