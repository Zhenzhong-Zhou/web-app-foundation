import { Snackbar, type SnackbarProps } from '@mui/material';
import { useContext, useState } from 'react';
import { createPortal } from 'react-dom';

import { ABOVE_THE_FOOT, useMessageFoot } from '../layout/foot-room';
import { FootStackContext } from './toast-context';

/**
 * A message at the foot of the screen, every one drawn by this (ADR-090,
 * amended December 2026; #700, #545):
 *
 * - Gone after `autoHideDuration` unless someone is using it (WCAG
 *   2.2.1): its timer waits while focus or the pointer is on it, and runs
 *   again only once both have left. MUI's own runs again as soon as either
 *   leaves, so a pointer passing over it while focus sat on its button let
 *   the message go, and focus with it. `null` for one that stays until it
 *   is used or closed.
 * - Above whatever is pinned at the foot, a list's bar or an open
 *   dialog's buttons, and saying how much room it takes, so a list with a
 *   bar makes room for it (layout/foot-room.ts).
 * - In one place with every other: under the provider, drawn in its
 *   stack, which places them all and says their room, so Undo's message
 *   and a confirmation shown at once stack, neither over the other nor
 *   replacing it (ADR-090's review, finding 9).
 *
 * Its buttons are a fingertip each way on touch by the theme's own
 * buttons, as everywhere.
 */
export function FootSnackbar({
  open,
  autoHideDuration,
  onFocus,
  onBlur,
  onMouseEnter,
  onMouseLeave,
  stacked: inTheStack = false,
  sx,
  ...props
}: SnackbarProps & {
  open: boolean;
  /**
   * Drawn in the provider's stack, which takes its place and says its room
   * for it, so it sets neither (ADR-090's review, finding 8).
   */
  stacked?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const [pointed, setPointed] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    // Shown again: whatever held it last time went with it, unannounced,
    // as a pressed button in it does.
    if (open) {
      setFocused(false);
      setPointed(false);
    }
  }
  // On the page from its opening until it has gone.
  // Under the provider, drawn in its stack, which places it and says its
  // room (finding 9); outside one, a unit test's, in a place of its own.
  const place = useContext(FootStackContext);
  const stacked = inTheStack || place !== null;
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  useMessageFoot(stacked ? null : element);

  const snackbar = (
    <Snackbar
      {...props}
      ref={setElement}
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
      sx={[
        stacked ? { position: 'static' } : ABOVE_THE_FOOT,
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    />
  );
  return place && !inTheStack ? createPortal(snackbar, place) : snackbar;
}
