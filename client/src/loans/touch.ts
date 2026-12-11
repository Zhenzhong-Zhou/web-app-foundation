import type { SxProps, Theme } from '@mui/material';

import { TOUCH } from '../theme/media';

/**
 * A record's number, the link that opens it, a fingertip tall on touch
 * (review 40; the design language's Text and targets), in a row and on a
 * card alike; under a mouse, as it was.
 */
export const FINGERTIP_LINK: SxProps<Theme> = {
  [TOUCH]: { display: 'inline-flex', alignItems: 'center', minHeight: 44 },
};

/**
 * A record's card on touch: its grey labels and lines read at 16 px, the
 * text a person decides by, never 14 (review 40).
 */
export const TOUCH_LABELS: SxProps<Theme> = (theme) => ({
  [TOUCH]: { '& .MuiTypography-body2': theme.typography.body1 },
});
