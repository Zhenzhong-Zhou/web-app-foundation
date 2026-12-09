import { Alert, Box, Button, Stack } from '@mui/material';
import { type ReactNode, useCallback, useState } from 'react';

import { ABOVE_THE_FOOT, useMessageFoot } from '../layout/foot-room';
import { rem } from '../theme/rem';
import { FootSnackbar } from './foot-snackbar';
import { ReferencesWhole } from './reference';
import {
  FootStackContext,
  type ShowToast,
  type ToastAction,
  ToastContext,
} from './toast-context';

/**
 * "Saved" for the person who just did something.
 *
 * Success only. Errors stay inside the dialog that caused them, next to the
 * field that is wrong, where FormError already puts them: a failure reported
 * in a corner toast is a failure somebody has to go looking for.
 *
 * One at a time, newest wins. A queue replays confirmations for things
 * already finished, which reads as the app lagging behind the person.
 *
 * `foot` shows below it, at the same foot of the screen: something that
 * stays until it is closed, as a language that would not load does
 * (ADR-081). Stacked rather than in the same place, so a confirmation
 * never covers it, nor it a confirmation.
 *
 * A confirmation with a button stays until the button is used or it is
 * closed, since the button is why it is there: a lot's code copied, the
 * order opened (ADR-090, amended December 2026; #700). A plain one goes
 * after 4 seconds. Either waits while focus or the pointer is on it, and
 * the two sit above whatever is pinned at the foot (`FootSnackbar`).
 */
export function ToastProvider({
  children,
  foot,
}: {
  children: ReactNode;
  foot?: ReactNode;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [actions, setActions] = useState<readonly ToastAction[]>([]);
  const [open, setOpen] = useState(false);
  // The stack's whole height, the foot's included, is the room it takes,
  // measured here alone: the confirmation in it is `stacked`.
  const [stack, setStack] = useState<HTMLDivElement | null>(null);
  useMessageFoot(stack);
  // Where every other message at the foot is drawn, in the same stack.
  const [others, setOthers] = useState<HTMLDivElement | null>(null);

  // Stable across renders, so every consumer of the context does not
  // re-render each time a toast opens or closes.
  const show = useCallback<ShowToast>((next, nextAction) => {
    setMessage(next);
    setActions(
      nextAction === undefined
        ? []
        : 'label' in nextAction
          ? [nextAction]
          : nextAction,
    );
    setOpen(true);
  }, []);

  return (
    <ToastContext.Provider value={show}>
      <FootStackContext.Provider value={others}>
        {children}
      </FootStackContext.Provider>

      {/* Where MUI puts a snackbar at the bottom left, for both, above
          what is pinned at the foot. */}
      <Stack
        ref={setStack}
        data-foot-messages
        spacing={1}
        // A gap, not margins, so the place below the confirmation, which
        // draws no box of its own, spaces what is drawn in it too.
        useFlexGap
        sx={{
          position: 'fixed',
          zIndex: 'snackbar',
          left: { xs: 8, sm: 24 },
          right: { xs: 8, sm: 'auto' },
          ...ABOVE_THE_FOOT,
        }}
      >
        <FootSnackbar
          open={open}
          // No time limit with a button to press (WCAG 2.2.1).
          autoHideDuration={actions.length ? null : 4000}
          onClose={(_event, reason) => {
            // A click elsewhere is somebody carrying on, not dismissing.
            if (reason !== 'clickaway') setOpen(false);
          }}
          stacked
        >
          {/* role=status, so a screen reader announces it without taking
              focus from whatever the person is doing next.

              From sm up the box is as wide as its words, so a short one
              ("Received") left the message no room for its floor beside
              the tick (the theme's MuiAlert) and the tick, words and close
              stacked (#242). MUI's own snackbar keeps 288 there; below sm
              the box spans the screen already. */}
          <Alert
            severity="success"
            variant="filled"
            role="status"
            onClose={() => setOpen(false)}
            sx={{ width: '100%', minWidth: { sm: rem(288) } }}
          >
            {/* Finished words: their references kept whole (ADR-081). */}
            {message && <ReferencesWhole text={message} />}
            {actions.map((action) => (
              <Button
                key={action.label}
                // Text in the message's own colour: the app's contained
                // default drew white on grey, 1.3:1 (review 2).
                variant="text"
                color="inherit"
                size="small"
                sx={{ ml: 1, textDecoration: 'underline' }}
                onClick={() => {
                  setOpen(false);
                  action.onClick();
                }}
              >
                {action.label}
              </Button>
            ))}
          </Alert>
        </FootSnackbar>
        {/* Undo's message, a refusal: every other message at the foot,
            drawn here through FootStackContext. No box of its own, so an
            empty one takes no room. */}
        <Box ref={setOthers} sx={{ display: 'contents' }} />
        {foot}
      </Stack>
    </ToastContext.Provider>
  );
}
