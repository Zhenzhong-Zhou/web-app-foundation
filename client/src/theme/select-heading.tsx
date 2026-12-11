import { ListSubheader } from '@mui/material';
import type { ReactNode } from 'react';

/**
 * A heading among a Select's choices, as Take from's "By hand only" and
 * the Location filters' warehouses and "With others" (K26): drawn, and
 * read as the heading of what follows, never as an option. MUI's Select
 * gives each child it holds `role="option"` and a choice's handlers; this
 * takes none of them, and its subheader is presentation, as an
 * Autocomplete group's heading is (option-group.tsx). The arrow keys pass
 * it by, as they pass a ListSubheader.
 *
 * A Select's options are its own children, so no group can hold them, as
 * an Autocomplete's does: each choice under the heading names its `id` in
 * `aria-describedby` instead, so a screen reader says the heading with it,
 * which warehouse a shelf is in (2nd 9; WCAG 1.3.1).
 */
export function SelectHeading({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <ListSubheader id={id} role="presentation">
      {children}
    </ListSubheader>
  );
}

SelectHeading.muiSkipListHighlight = true;
