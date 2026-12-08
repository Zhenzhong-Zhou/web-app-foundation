import Close from '@mui/icons-material/Close';
import { Box, IconButton } from '@mui/material';
import type { ComponentProps, MouseEvent } from 'react';
import { useIntl } from 'react-intl';

import { NewVersionBanner } from './new-version-banner';
import { VersionAnnouncement } from './version-announcement';

/**
 * The class of the paper's Close, which the theme shows where a form
 * dialog fills a phone's screen (ADR-090, amended December 2026).
 */
export const PAPER_CLOSE = 'paper-close';

/**
 * Every dialog's paper, given by the theme's dialog defaults (ADR-081):
 * MUI's own, styles and all, rendered as this element, which puts the
 * amber line above everything the dialog holds, its title included. Added
 * once here rather than in each of the seventy dialogs. A dialog that only
 * shows something, as the image viewer, or that is not one to the person,
 * as Help and the lookup on a phone, opts out with a plain `div`.
 *
 * The new version's arrival is said here too: an open dialog hides the
 * page from a screen reader, the top bar's announcement with it.
 *
 * And a Close at the top, before the title, once a form dialog fills a
 * phone's screen (ADR-090, amended December 2026, D2a): Cancel's twin,
 * still in view while the keyboard lies over the buttons at the foot. The
 * theme shows it and makes the title room; elsewhere it is not drawn. It
 * closes as Escape does, through the dialog's own `onClose`, so it is off
 * while a save is in flight, when a dialog holds that back as
 * `DialogFooter` holds Cancel.
 */
export function VersionPaper({
  children,
  onClose,
  ...props
}: ComponentProps<'div'> & {
  /** The dialog's own, given by the theme; none while it holds back. */
  onClose?: (event: MouseEvent) => void;
}) {
  const intl = useIntl();

  return (
    <div {...props}>
      <VersionAnnouncement />
      <NewVersionBanner where="dialog" />
      {/* No height of its own: the button sits over the title's start. */}
      <Box
        className={PAPER_CLOSE}
        sx={{ display: 'none', position: 'relative', height: 0, zIndex: 1 }}
      >
        <IconButton
          onClick={onClose}
          disabled={!onClose}
          aria-label={intl.formatMessage({
            id: 'common.close',
            defaultMessage: 'Close',
          })}
          sx={{ position: 'absolute', top: 8, left: 8, width: 44, height: 44 }}
        >
          <Close />
        </IconButton>
      </Box>
      {children}
    </div>
  );
}
