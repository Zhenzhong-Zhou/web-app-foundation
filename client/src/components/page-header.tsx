import ArrowBack from '@mui/icons-material/ArrowBack';
import {
  Breadcrumbs,
  Chip,
  type ChipProps,
  IconButton,
  Link,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import type { ReactNode, Ref } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';

import { offersBack } from '../lib/offer-back';
import { useTabTitle } from '../lib/tab-title';
import { TOUCH } from '../theme/media';
import { rem } from '../theme/rem';

interface Crumb {
  label: string;
  to: string;
}

/**
 * A button's height as the theme draws one in a header, 40 with a mouse
 * and 44 at the least on a touch screen: what the browser test of
 * Returns' two tabs measures, the row not moving between them.
 */
const BUTTON_HEIGHT = 40;
const TOUCH_HEIGHT = 44;

/** A status chip beside the title: its words, and its tone's colour. */
export interface HeaderStatus {
  label: string;
  color: ChipProps['color'];
}

/**
 * The top of every detail page: where you are, what this is, and what you can
 * do to it.
 *
 * Shared because the three detail pages had grown three conventions for the
 * same thing — "Orders", "← Products", "← Production" — and a fourth was about
 * to appear. The arrow is dropped: breadcrumbs read as a path, and an arrow
 * inside one implies going back rather than up.
 *
 * Back and up are different, and a detail page offers both. The trail is
 * up: where this page sits, whatever led here. The arrow beside the title is
 * back: where you actually were. They genuinely differ — arriving at a lot
 * from a run, the trail leads to the lot search, while back returns to the
 * run.
 *
 * Back was first left to the browser, as duplication. Using the app showed
 * otherwise: in a tool that looks like a desktop program, the browser's
 * button is easy to forget, and reaching for the trail instead lands
 * somewhere you never were.
 *
 * The current page appears last and is deliberately not a link. A link to
 * where you already are is a control that does nothing.
 */
export function PageHeader({
  crumbs,
  title,
  subtitle,
  beside,
  status,
  actions,
  headingRef,
}: {
  /** Ancestors only, nearest last. The current page comes from `title`. */
  crumbs: Crumb[];
  title: string;
  subtitle?: ReactNode;
  /**
   * Grey words beside the title, part of what it names: a lot's former
   * code, "was ASH-06O1" (ADR-094 amended, R9).
   */
  beside?: ReactNode;
  /**
   * What it is now, by name: its status, or its status and what reads
   * beside it, as a confirmed order's "Partly received" (#605).
   */
  status?: HeaderStatus | HeaderStatus[];
  /** Buttons as a fragment, not a row of their own, so they wrap here. */
  actions?: ReactNode;
  /**
   * For a page that moves focus to its title, where the page begins, once
   * an action has taken away the button that had it: Remove a member,
   * Delete a role (ADR-080), as Home does for a card dismissed.
   */
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  const intl = useIntl();

  const navigate = useNavigate();
  const location = useLocation();

  /**
   * A detail page offers Back always; a top-level page only when a link
   * inside the app brought the person here and said so (OFFER_BACK, #341),
   * with some of this app's history behind it to go back through.
   */
  const hasBack =
    crumbs.length > 0 ||
    (location.key !== 'default' && offersBack(location.state));

  /**
   * Back through this app's own history when there is some; up to the
   * nearest ancestor when there is not. The router gives the first entry of a
   * session the key 'default' — a page opened in a new tab or reloaded — and
   * going back from there would leave the app, to a blank tab or another
   * site. Up is the next best answer to "take me back".
   */
  function goBack() {
    if (location.key !== 'default') {
      void navigate(-1);
      return;
    }

    const parent = crumbs.at(-1);
    if (parent) void navigate(parent.to);
  }

  /**
   * The tab, and therefore the browser's own history and any bookmark. Without
   * this every page in the app is called the same thing, which makes a list of
   * open tabs useless — and browser history is the one navigation surface this
   * component cannot provide. A detail page's section stands in for the
   * product's name, which ends a list page's (tab-title.ts).
   */
  useTabTitle(title, crumbs[0]?.label);

  const back = intl.formatMessage({
    id: 'components.pageHeader.back',
    defaultMessage: 'Back',
  });
  const heading = (
    <Typography
      ref={headingRef}
      variant="h5"
      component="h1"
      tabIndex={headingRef ? -1 : undefined}
      sx={{ minWidth: 0, overflowWrap: 'anywhere' }}
    >
      {title}
    </Typography>
  );

  return (
    <Stack spacing={1}>
      {/* No trail on a top-level page: the breadcrumb would be the title
          repeated, which is furniture rather than navigation. */}
      {crumbs.length > 0 && (
        <Breadcrumbs
          aria-label={intl.formatMessage({
            id: 'components.pageHeader.breadcrumb',
            defaultMessage: 'breadcrumb',
          })}
          maxItems={4}
          itemsAfterCollapse={2}
        >
          {crumbs.map((crumb) => (
            <Link
              key={crumb.to}
              component={RouterLink}
              to={crumb.to}
              variant="body2"
              underline="hover"
              color="inherit"
            >
              {crumb.label}
            </Link>
          ))}

          {/* Present but not a link, so the path is complete and the current
              page is visibly where you are. */}
          <Typography variant="body2" sx={{ color: 'text.primary' }}>
            {title}
          </Typography>
        </Breadcrumbs>
      )}

      {/*
       * Title with its status, then actions — two groups that wrap as wholes.
       * The status chip sits against the title because it describes it ("Acme
       * Tablets · finished"); at the far right past the buttons it read as one
       * more control. On a narrow screen the actions drop to their own line
       * instead of squeezing a long product name into a column of words.
       */}
      <Stack
        direction="row"
        useFlexGap
        sx={{
          alignItems: 'center',
          flexWrap: 'wrap',
          columnGap: 2,
          rowGap: 1,
          // As tall with no actions as with a button, so what follows,
          // a row of tabs, sits where it did when one tab has actions and
          // the next has none (ADR-098's review 18).
          minHeight: BUTTON_HEIGHT,
          [TOUCH]: { minHeight: TOUCH_HEIGHT },
        }}
      >
        {/* Wraps, so a long status goes under the title on a phone rather
            than squeezing it to a letter a line (ADR-098's review 16). */}
        <Stack
          direction="row"
          useFlexGap
          spacing={1.5}
          sx={{
            alignItems: 'center',
            flex: `1 1 ${rem(280)}`,
            flexWrap: 'wrap',
            rowGap: 1,
            minWidth: 0,
          }}
        >
          {/* Not on a top-level page reached from the navigation, a new
              tab or a bookmark: it has nowhere to go up to. */}
          {hasBack && (
            <Tooltip title={back}>
              <IconButton
                aria-label={back}
                size="small"
                onClick={goBack}
                sx={{ ml: -1 }}
              >
                <ArrowBack fontSize="small" />
              </IconButton>
            </Tooltip>
          )}

          {/* The words beside it go under it where both do not fit, the
              title never squeezed by them. */}
          {beside ? (
            <Stack
              direction="row"
              useFlexGap
              sx={{
                flexWrap: 'wrap',
                alignItems: 'baseline',
                columnGap: 1.5,
                minWidth: 0,
              }}
            >
              {heading}
              <Typography
                sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}
              >
                {beside}
              </Typography>
            </Stack>
          ) : (
            heading
          )}

          {/* Two wrap as a pair, so neither squeezes the title. */}
          {status && (
            <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
              {([] as HeaderStatus[]).concat(status).map((one) => (
                <Chip
                  key={one.label}
                  label={one.label}
                  color={one.color}
                  size="small"
                />
              ))}
            </Stack>
          )}
        </Stack>

        {/* The actions wrap among themselves too, once on their own line
            they are still wider than a phone: Export, Trace a lot and
            Refresh at a larger text size are. So a page passes its buttons
            as a fragment, each one a child of this row, not in a row of its
            own that would not wrap. */}
        {actions && (
          <Stack
            direction="row"
            useFlexGap
            spacing={1}
            sx={{
              alignItems: 'center',
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              ml: 'auto',
              maxWidth: '100%',
            }}
          >
            {actions}
          </Stack>
        )}
      </Stack>

      {/* A line of words: a link in it, such as an order's partner, is
          underlined before any hover, so it is told from them without its
          colour (WCAG 1.4.1). Links only: Learn more, a button with Help's
          icon, keeps its own look. */}
      {subtitle && (
        <Typography
          variant="body2"
          sx={{
            color: 'text.secondary',
            '& a.MuiLink-root': { textDecoration: 'underline' },
          }}
        >
          {subtitle}
        </Typography>
      )}
    </Stack>
  );
}
