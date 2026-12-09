import CheckCircleOutlined from '@mui/icons-material/CheckCircleOutlined';
import { Box, Typography } from '@mui/material';

/**
 * Brought into view as the words come, only as far as they need: below the
 * top bar by the page's scroll padding, and 24 px above the screen's foot
 * by their own margin, as a dialog's field keeps. At module level, so React
 * calls it when the words come and not again at each render, as it would a
 * new function. jsdom has no scrollIntoView.
 */
function bringIntoView(node: HTMLElement | null) {
  node?.scrollIntoView?.({ block: 'nearest' });
}

/**
 * A save's word, beside what it saved (ADR-090, amended December 2026, R4;
 * #543, #486): a status region on the page before the save, so a screen
 * reader says the words when they come (WCAG 4.1.3), and the words brought
 * into view as they do. `said` is null before the save, and again from the
 * next change.
 */
export function SavedWord({ said }: { said: string | null }) {
  return (
    <Typography role="status" variant="body2" component="div">
      {said && (
        <Box
          ref={bringIntoView}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            scrollMarginBottom: 24,
          }}
        >
          <CheckCircleOutlined
            aria-hidden
            fontSize="small"
            sx={{ color: 'success.main' }}
          />
          {said}
        </Box>
      )}
    </Typography>
  );
}
