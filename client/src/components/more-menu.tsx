import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
import { Button, Menu, MenuItem } from '@mui/material';
import { useId, useState } from 'react';
import { useIntl } from 'react-intl';

import { openDialog } from '../lib/open-dialog';

/** One choice under More. */
export interface MoreAction {
  label: string;
  onSelect: () => void;
}

/**
 * A page's More (ADR-098's interaction table: a purchase's "More, then
 * Return to supplier…"): the acts a record offers less often than its
 * buttons, in a menu under one outlined button, as Home's More holds its
 * other actions (ADR-091). Nothing to offer, no button.
 *
 * A choice runs once the menu has finished closing, as a row's Actions
 * does, through openDialog, so the dialog it opens gives focus back to
 * More when it closes (Cancel or Escape).
 */
export function MoreMenu({
  actions,
  fullWidth = false,
}: {
  actions: MoreAction[];
  fullWidth?: boolean;
}) {
  const intl = useIntl();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [pending, setPending] = useState<MoreAction | null>(null);
  const menuId = useId();
  const buttonId = useId();

  if (actions.length === 0) return null;

  return (
    <>
      <Button
        id={buttonId}
        variant="outlined"
        fullWidth={fullWidth}
        endIcon={<KeyboardArrowDown />}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        aria-controls={anchor ? menuId : undefined}
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        {intl.formatMessage({
          id: 'home.actions.more',
          defaultMessage: 'More',
        })}
      </Button>
      <Menu
        id={menuId}
        anchorEl={anchor}
        open={!!anchor}
        onClose={() => setAnchor(null)}
        slotProps={{
          // Named by the button that opens it (ADR-091's review).
          list: { 'aria-labelledby': buttonId },
          transition: {
            onExited: () => {
              const button = document.getElementById(buttonId);
              // As openDialog does for a button (#155): More blurred while
              // the dialog takes the page, and focus back on it after.
              if (pending && button) {
                openDialog(pending.onSelect)({ currentTarget: button });
              }
              setPending(null);
            },
          },
        }}
      >
        {actions.map((action) => (
          <MenuItem
            key={action.label}
            onClick={() => {
              setPending(action);
              setAnchor(null);
            }}
          >
            {action.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
