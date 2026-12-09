import AccountTreeOutlined from '@mui/icons-material/AccountTreeOutlined';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleOutlineOutlined from '@mui/icons-material/CheckCircleOutlineOutlined';
import ChevronRight from '@mui/icons-material/ChevronRight';
import ErrorOutlineOutlined from '@mui/icons-material/ErrorOutlineOutlined';
import MoveToInboxOutlined from '@mui/icons-material/MoveToInboxOutlined';
import PrecisionManufacturingOutlined from '@mui/icons-material/PrecisionManufacturingOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import ScheduleIcon from '@mui/icons-material/Schedule';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  IconButton,
  Link,
  Paper,
  Skeleton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  lazy,
  type ReactNode,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { defineMessages, useIntl } from 'react-intl';
import { Link as RouterLink, useLocation } from 'react-router-dom';

import { WhomToAsk, WhomToAskRead } from '../account/whom-to-ask';
import type { HomeLayoutDto, HomeResponse } from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { useAuth } from '../auth/use-auth';
import { IconBadge } from '../components/icon-badge';
import { StatusChip } from '../components/status-chip';
import { UndoSnackbar } from '../components/undo-snackbar';
import { RevisionRefusalPage } from '../errors/revision-refusal-page';
import { useCoverUnverifiedBanner } from '../layout/use-cover-unverified-banner';
import { api, isRevisionRefusal } from '../lib/api';
import { OFFER_BACK } from '../lib/offer-back';
import { leftFrom, returnedTo } from '../lib/return-focus';
import { differsFromBrowser, organizationTimeZone } from '../lib/time-zone';
import { zoneLabel } from '../lib/time-zone-label';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useExpiryDays } from '../lib/use-expiry-days';
import { useFailureWords } from '../lib/use-failure-words';
import { useSubmit } from '../lib/use-submit';
import { BIG_FIGURE } from '../theme/figure';
import { HOVER } from '../theme/media';
import { rem } from '../theme/rem';
import { RADIUS } from '../theme/tokens';
import {
  type Arrangement,
  arrangementOf,
  defaultOf,
  sameArrangement,
} from './arrangement';
import { CustomiseButton } from './customise-button';
import { evenRowsSx } from './even-rows';
import { Fixed } from './fixed';
import { GettingStarted } from './getting-started';
import {
  BADGE,
  CARDS,
  isKnownCard,
  type KnownCard,
  tileWords,
} from './home-cards';
import { HomeClock, HomeGreeting } from './home-clock';
import { MainAction, type QuickAction } from './main-action';
import { NoOrganization } from './no-organization';
import { RecentCard } from './recent-card';
import { useReadOnReturn } from './use-read-on-return';
import { WelcomeCard } from './welcome-card';

/**
 * Customise Home, with the dragging library, loaded once its button is
 * pressed, not with every Home, since few open it (#505's review, 46):
 * asked for beside Home's read as it opens, so both come together.
 */
let customiseModule: Promise<typeof import('./customise-home')> | undefined;
const loadCustomise = () => (customiseModule ??= import('./customise-home'));
const CustomiseHome = lazy(() =>
  loadCustomise().then((module) => ({ default: module.CustomiseHome })),
);

/** Back in view after this long away, Home reads its counts again. */
const READ_AGAIN_AWAY_MS = 60_000;

/** Placeholders while Home loads: the tiles' size, two rows of three. */
const PLACEHOLDERS = 6;

/** A tile's height, its icon, count, name and pill (ADR-091). */
const TILE_HEIGHT = 148;

/**
 * Home (ADR-058; ADR-091): a few large tiles, each opening its list. From
 * the top: the greeting with Refresh, the date and the time, and the
 * organization's What we do, the main action at the right of them from
 * `md` and under them below it, or a line saying whom to ask; a
 * newcomer's welcome (ADR-079), and Getting started while it shows, first
 * while someone is setting up, as the boards draw them (ADR-091's review);
 * what is late, a button per kind opening just the late ones; the tiles
 * under "What needs you today"; and Recently opened.
 *
 * Read when the page opens, with Refresh, and again when its tab comes
 * back into view after a minute away; not live.
 */
export function HomePage() {
  const { session } = useAuth();
  // An account in no organization, having left one or seen it closed:
  // what it can do, not the cards' refusal (ADR-078).
  return session?.organization ? <OrganizationHome /> : <NoOrganization />;
}

/** Home for a member of the session's organization. */
function OrganizationHome() {
  const intl = useIntl();
  // Back from a tile's list: focus on that tile again (ADR-093's Reorder
  // table), read once as Home opens.
  const { key } = useLocation();
  const [returnTile] = useState(() => returnedTo(key)?.row ?? null);
  const { session } = useAuth();
  const can = useCan();
  const [home, setHome] = useState<HomeResponse | null>(null);
  // A read's failure as it came, worded as the page renders (ADR-081), or
  // the page's own words.
  const [error, setError] = useState<unknown>(null);
  const errorWords = useFailureWords(error);
  // Only for a read that takes a while (conventions, Loading states).
  const showSkeleton = useDelayedFlag(!home);
  // The welcome just dismissed, a moment to undo it (ADR-079).
  const [undoing, setUndoing] = useState(false);
  const dismissing = useRef<Promise<unknown> | null>(null);
  // A dismissed card takes its Dismiss with it: focus goes to Undo, the
  // one thing left to do about it, as Items' and the gallery's do.
  const undoButton = useRef<HTMLButtonElement>(null);
  // Undo's button goes with its message, so focus goes to the card it
  // brought back, once it is there.
  const welcomeHeading = useRef<HTMLHeadingElement>(null);
  const undone = useRef(false);
  // Undo's message gone by its Close or its time, with focus in it or
  // nowhere: focus goes to the page's heading, where the page begins.
  const heading = useRef<HTMLHeadingElement>(null);
  const zone = organizationTimeZone();
  // Customise Home (ADR-091, amended November 2026): the arrangement on
  // the page while it is open, kept only by Done.
  const [draft, setDraft] = useState<Arrangement | null>(null);
  const done = useSubmit(() => setDraft(null));
  const customiseButton = useRef<HTMLButtonElement>(null);

  // Each read of Home numbered, so one that comes back after a newer one
  // went out is dropped: it may hold the order from before Done's save.
  const reads = useRef(0);
  /**
   * Home read, the server counting the tiles from the same day itself:
   * what came back, or null where it failed, shown as the page's error,
   * or a newer read went out meanwhile. Never throws.
   */
  const read = useCallback((): Promise<HomeResponse | null> => {
    const mine = ++reads.current;
    return api<HomeResponse>('/home').then(
      (response) => {
        if (mine !== reads.current) return null;
        setHome(response);
        setError(null);
        return response;
      },
      (caught: unknown) => {
        if (mine === reads.current) setError(caught);
        return null;
      },
    );
  }, []);
  const load = useCallback(() => void read(), [read]);

  useEffect(() => {
    load();
  }, [load]);
  // Not while customising: the draft is built from the Home it opened on.
  useReadOnReturn(() => {
    if (!draft) load();
  }, READ_AGAIN_AWAY_MS);

  async function act(path: string, method: 'POST' | 'DELETE') {
    await api(path, { method }).catch(() => undefined);
    load();
  }

  /** Gone at once, with Undo; a failed write brings it back. */
  function dismissWelcome() {
    // Drawn at once, so focus can go to its Undo.
    flushSync(() => {
      setHome((current) => current && { ...current, welcome: null });
      setUndoing(true);
    });
    undoButton.current?.focus();
    dismissing.current = api('/home/welcome/dismiss', { method: 'POST' }).catch(
      load,
    );
  }

  async function undoWelcome() {
    setUndoing(false);
    undone.current = true;
    // After the dismissal has landed, so the two cannot cross.
    await dismissing.current;
    await act('/home/welcome/dismiss', 'DELETE');
  }

  const welcome = home?.welcome ?? null;
  useEffect(() => {
    if (!welcome || !undone.current) return;
    undone.current = false;
    welcomeHeading.current?.focus();
  }, [welcome]);

  /**
   * Undo's message gone by its Close or its time: focus that was in it,
   * or nowhere, goes to the page's heading; somewhere else on the page,
   * it stays.
   */
  function undoGone() {
    const focused = document.activeElement;
    const inMessage = undoButton.current?.parentElement?.contains(focused);
    if (inMessage || !focused || focused === document.body) {
      heading.current?.focus();
    }
    setUndoing(false);
  }

  // The banner asking the same is not shown here while the card lists it,
  // nor while Home is still loading the card that may (ADR-079). Someone
  // confirmed has no banner to cover, and the frame no change to render.
  useCoverUnverifiedBanner(
    !session?.user.emailVerified &&
      (home
        ? !!welcome?.items.some(
            (item) => item.key === 'confirmEmail' && !item.done,
          )
        : !error),
  );

  // Only the tiles this build knows: a newer server's kind is skipped,
  // never a crash, and what is late counts only what this build knows.
  // A tile the person hid is not drawn, but buries nothing: its late
  // items stay in the panel (ADR-091, amended November 2026).
  const cards = (home?.cards ?? []).filter(isKnownCard);
  const tiles = cards.filter((card) => !card.hidden);

  // Closed by Done, focus goes back to its button; opened, Customise Home
  // takes it to its own heading.
  const customising = draft !== null;
  const wasCustomising = useRef(false);
  useEffect(() => {
    if (customising === wasCustomising.current) return;
    wasCustomising.current = customising;
    if (!customising) customiseButton.current?.focus();
  }, [customising]);

  /**
   * Customise Home opened from Home read again, so it starts from the
   * arrangement saved last, on whichever device: a tab left open would
   * otherwise send an older one with Done, over the newer.
   */
  const opening = useRef(false);
  async function openCustomise() {
    if (opening.current) return;
    opening.current = true;
    done.reset();
    try {
      const [fresh] = await Promise.all([read(), loadCustomise()]);
      // In a transition, so Home stays as it is until the panel draws.
      if (fresh) {
        startTransition(() =>
          setDraft(
            arrangementOf(fresh.cards.filter(isKnownCard), fresh.recent),
          ),
        );
      }
    } catch (caught) {
      // The panel's code not loaded, as after a deploy: said as the page's
      // own failure, which offers the way on.
      setError(caught);
    } finally {
      opening.current = false;
    }
  }

  /**
   * Done: the layout saved, or cleared where it equals the default, so the
   * person follows later defaults; then Home read again, in its new order,
   * before the tiles come back. Only the save can fail Done: a read that
   * fails after it is the page's own error, and Customise Home closes on
   * what was saved.
   */
  function saveArrangement(next: Arrangement, byDefault: Arrangement) {
    void done.submit(async () => {
      await (sameArrangement(next, byDefault)
        ? api('/home/layout', { method: 'DELETE' })
        : api('/home/layout', {
            method: 'PUT',
            body: JSON.stringify(next satisfies HomeLayoutDto),
          }));
      await read();
    });
  }
  const started = home?.gettingStarted;
  const showStart = started && !started.complete && !started.dismissed;

  // The main action is the first of these the member may do, the rest
  // under More (ADR-091); Trace a lot never alone, since a trade word and
  // an empty field are no way in for someone with no lot code: a role
  // with only that has the quiet line and whom to ask (ADR-091's review).
  const actions = [
    can('orders.create') && {
      to: '/orders/new',
      label: intl.formatMessage({
        id: 'orders.raise',
        defaultMessage: 'Raise an order',
      }),
      icon: <AddIcon />,
    },
    can('stock.move') && {
      to: '/inventory?receive',
      label: intl.formatMessage({
        id: 'inventory.receive',
        defaultMessage: 'Receive stock',
      }),
      icon: <MoveToInboxOutlined />,
    },
    can('production.create') && {
      to: '/production?plan',
      label: intl.formatMessage({
        id: 'production.plan',
        defaultMessage: 'Plan a run',
      }),
      icon: <PrecisionManufacturingOutlined />,
    },
    can('stock.view') && {
      to: '/lots',
      label: intl.formatMessage({
        id: 'inventory.trace.title',
        defaultMessage: 'Trace a lot',
      }),
      icon: <AccountTreeOutlined />,
    },
  ].filter((item): item is QuickAction => Boolean(item));
  const quick = actions.some((action) => action.to !== '/lots') ? actions : [];
  const refresh = intl.formatMessage({
    id: 'common.refresh',
    defaultMessage: 'Refresh',
  });

  // The welcome just dismissed, a moment to undo it, held there while focus
  // or the pointer is on it.
  const undo = (
    <UndoSnackbar
      open={undoing}
      onClose={(_event, reason) => {
        // A click elsewhere is somebody carrying on, not dismissing.
        if (reason !== 'clickaway') undoGone();
      }}
      message={intl.formatMessage({
        id: 'home.welcome.dismissed',
        defaultMessage:
          'Welcome card hidden. What you can do here stays on Your account.',
      })}
      undoLabel={intl.formatMessage({
        id: 'home.welcome.undo',
        defaultMessage: 'Undo',
      })}
      onUndo={() => void undoWelcome()}
      undoRef={undoButton}
      slotProps={{ content: { role: 'status' } }}
    />
  );

  if (!home && isRevisionRefusal(error)) {
    return <RevisionRefusalPage failure={error} onRetry={load} />;
  }

  return (
    <Stack spacing={3}>
      {/* The main action at the right of the greeting's row from `md`, as
          each list page has its own; below it, under What we do, full
          width (ADR-091). It stays, faded, while Home is customised. */}
      <Fixed on={customising} part="greeting">
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          sx={{
            justifyContent: 'space-between',
            alignItems: { xs: 'stretch', md: 'flex-start' },
            gap: 1.5,
          }}
        >
          <Stack spacing={0.75} sx={{ minWidth: 0 }}>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
              <Typography
                ref={heading}
                variant="h5"
                component="h1"
                tabIndex={-1}
              >
                <HomeGreeting name={session?.user.name ?? ''} zone={zone} />
              </Typography>
              {/* Drawn in the foot's stack, where Dismiss puts focus on
                its Undo. */}
              {!customising && undo}
              {/* Beside the greeting, an icon with its name in a tooltip
                (ADR-091). */}
              <Tooltip title={refresh}>
                <IconButton aria-label={refresh} onClick={load}>
                  <RefreshIcon />
                </IconButton>
              </Tooltip>
            </Stack>
            {/* The organization's day and time, the one part of Home that
              draws again each minute. */}
            <HomeClock zone={zone} />
            {/* Only for a reader on another clock (ADR-072): their own date
              may already be tomorrow, or still yesterday. */}
            {differsFromBrowser(zone) && (
              <Typography
                variant="body2"
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 1,
                }}
              >
                <ScheduleIcon fontSize="small" aria-hidden />
                {intl.formatMessage(
                  {
                    id: 'home.timeZoneNote',
                    defaultMessage:
                      'Dates follow the organization’s time zone: {zone}.',
                  },
                  { zone: zoneLabel(zone) },
                )}
                {/* Where it is set, for whoever may change it: a wrong zone
                  shows here first. */}
                {can('organizations.update') && (
                  <Link
                    component={RouterLink}
                    to="/settings/organization?tab=profile"
                    state={OFFER_BACK}
                    underline="always"
                  >
                    {intl.formatMessage({
                      id: 'home.timeZoneChange',
                      defaultMessage: 'Change the time zone',
                    })}
                  </Link>
                )}
              </Typography>
            )}
            {/* In the organization's own words, at the body's size and
              weight, without a card (ADR-091). */}
            {home?.whatWeDo && (
              <Typography sx={{ pt: 0.75 }}>{home.whatWeDo}</Typography>
            )}
          </Stack>
          {/* None while Getting started shows: its next step is the page's
            one main action (ADR-058), and a new organization has nothing
            to raise an order for yet (ADR-091's review). */}
          {showStart ? null : quick.length > 0 ? (
            <MainAction actions={quick} />
          ) : (
            // Where the button would be: whom to ask, from the welcome once
            // Home holds it, else read beside Home's own read, not after it.
            <Box sx={{ maxWidth: { md: rem(400) } }}>
              {welcome ? (
                <WhomToAsk access={welcome.access} {...NO_ACTIONS} />
              ) : (
                <WhomToAskRead {...NO_ACTIONS} />
              )}
            </Box>
          )}
        </Stack>
      </Fixed>
      {/* While Home is customised the greeting is out of use, so Undo
          leaves it, to be pressed still in its last seconds. */}
      {customising && undo}

      {errorWords && <Alert severity="error">{errorWords}</Alert>}

      {!home ? (
        showSkeleton && (
          <Box sx={{ containerType: 'inline-size' }}>
            <Box sx={evenRowsSx(PLACEHOLDERS)}>
              {Array.from({ length: PLACEHOLDERS }, (_, index) => (
                <Skeleton key={index} variant="rounded" height={TILE_HEIGHT} />
              ))}
            </Box>
          </Box>
        )
      ) : (
        <>
          {welcome && (
            <Fixed on={customising} part="welcome">
              <WelcomeCard
                welcome={welcome}
                startShows={!!showStart}
                onDismiss={dismissWelcome}
                headingRef={welcomeHeading}
              />
            </Fixed>
          )}

          {/* Straight after the welcome, which says the steps are in
              Getting started, below; the tiles after both. */}
          {showStart && started && (
            <Fixed on={customising} part="start">
              <GettingStarted
                state={started}
                canManage={can('organizations.update')}
                canInvite={can('users.create')}
                onDismiss={() => {
                  heading.current?.focus();
                  void act('/home/getting-started/dismiss', 'POST');
                }}
                onSkipTeam={() =>
                  void act('/home/getting-started/skip-team', 'POST')
                }
              />
            </Fixed>
          )}

          {/* After both, so the welcome opens where a newcomer looks first
              and Getting started stays above the fold on a laptop. */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Fixed on={customising} part="late">
              <WhatIsLate cards={cards} />
            </Fixed>
            {draft && <HiddenLate cards={cards} hidden={draft.hidden} />}
          </Box>

          {/* In the tiles' place while customised; its button at the
              right of their heading, there while any tile is, hidden or
              not, so a person who hid them all can bring them back. The
              boundary always there, so while the panel loads, opened in a
              transition, the tiles stay. */}
          <Suspense fallback={null}>
            {draft ? (
              <CustomiseHome
                cards={cards}
                arrangement={draft}
                changed={
                  !sameArrangement(draft, arrangementOf(cards, home.recent))
                }
                onChange={setDraft}
                onReset={() => setDraft(defaultOf(home))}
                onDone={() => saveArrangement(draft, defaultOf(home))}
                saving={done.submitting}
                error={done.error}
              />
            ) : (
              cards.length > 0 && (
                <Stack
                  component="section"
                  aria-labelledby="today-title"
                  spacing={1.5}
                >
                  <Stack
                    direction="row"
                    sx={{
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 1,
                    }}
                  >
                    <Typography variant="h6" component="h2" id="today-title">
                      {intl.formatMessage({
                        id: 'home.today',
                        defaultMessage: 'What needs you today',
                      })}
                    </Typography>
                    <CustomiseButton
                      ref={customiseButton}
                      onClick={() => void openCustomise()}
                    />
                  </Stack>
                  {/* In even rows, measured against the page's width rather
                    than the screen's (ADR-081). */}
                  {tiles.length > 0 && (
                    <Box sx={{ containerType: 'inline-size' }}>
                      <Box sx={evenRowsSx(tiles.length)}>
                        {tiles.map((card) => (
                          <Tile
                            key={card.kind}
                            card={card}
                            returned={returnTile === card.kind}
                          />
                        ))}
                      </Box>
                    </Box>
                  )}
                </Stack>
              )
            )}
          </Suspense>

          {/* What this person opened last; hidden while empty (ADR-058).
              Switched off in Customise Home, it is neither drawn nor read
              (ADR-091, amended November 2026); while customised, as the
              switch has it, faded. */}
          {(draft ? draft.recent : home.recent) && (
            <Fixed on={customising}>
              <RecentCard />
            </Fixed>
          )}

          {!customising &&
            started &&
            started.dismissed &&
            !started.complete &&
            can('organizations.update') && (
              <Box>
                <Button
                  variant="text"
                  onClick={() =>
                    void act('/home/getting-started/dismiss', 'DELETE')
                  }
                >
                  {intl.formatMessage({
                    id: 'home.start.show',
                    defaultMessage: 'Show Getting started',
                  })}
                </Button>
              </Box>
            )}
        </>
      )}
    </Stack>
  );
}

/**
 * Between a tile's parts, which a flex box does not draw but its words
 * keep: "To ship 12", never "To ship12", as accessibility checks read them.
 */
const SPACE = ' ';

/**
 * What is late (ADR-091): a pale red panel, its heading how many, a
 * button per kind opening that kind's list with Late (or Expired, or Out)
 * chosen too, so just the late ones. Nothing late, one grey line with a
 * tick in the same place; nothing at all, a line saying so.
 */
function WhatIsLate({ cards }: { cards: KnownCard[] }) {
  const intl = useIntl();
  const late = cards.filter((card) => CARDS[card.kind].late && card.late > 0);
  const total = late.reduce((sum, card) => sum + card.late, 0);

  if (total === 0) {
    const nothing = cards.every((card) => card.count === 0);
    return (
      <Paper
        variant="outlined"
        sx={{
          px: 2,
          py: 1.5,
          display: 'flex',
          alignItems: 'center',
          gap: 1.25,
        }}
      >
        <CheckCircleOutlineOutlined
          aria-hidden
          fontSize="small"
          sx={{ color: 'tone.positive.fg' }}
        />
        <Typography sx={{ color: 'text.secondary' }}>
          {nothing
            ? intl.formatMessage({
                id: 'home.late.nothing',
                defaultMessage: 'Nothing needs you today.',
              })
            : intl.formatMessage({
                id: 'home.late.none',
                defaultMessage: 'Nothing is late today.',
              })}
        </Typography>
      </Paper>
    );
  }

  return (
    <Paper
      variant="outlined"
      component="section"
      aria-labelledby="late-title"
      sx={{
        p: 2,
        display: 'flex',
        flexDirection: 'column',
        gap: 1.5,
        bgcolor: 'tone.critical.bg',
        borderColor: 'tone.critical.border',
        color: 'tone.critical.fg',
      }}
    >
      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
        <IconBadge
          round
          size={32}
          sx={{ bgcolor: 'background.paper', color: 'error.main' }}
        >
          <ErrorOutlineOutlined fontSize="small" />
        </IconBadge>
        <Box>
          <Typography
            variant="h6"
            component="h2"
            id="late-title"
            sx={{ color: 'inherit' }}
          >
            {intl.formatMessage(
              {
                id: 'home.late.title',
                defaultMessage:
                  '{count, plural, one {# thing needs you now} other {# things need you now}}',
              },
              { count: total },
            )}
          </Typography>
          <Typography variant="body2" sx={{ color: 'inherit' }}>
            {intl.formatMessage({
              id: 'home.late.hint',
              defaultMessage: 'Choose one to see just those.',
            })}
          </Typography>
        </Box>
      </Stack>
      <Box
        component="ul"
        sx={{
          listStyle: 'none',
          m: 0,
          p: 0,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        {late.map((card) => {
          const meta = CARDS[card.kind].late!;
          return (
            <li key={card.kind}>
              <ButtonBase
                component={RouterLink}
                to={meta.list}
                state={OFFER_BACK}
                sx={{
                  minHeight: 44,
                  pl: 1.75,
                  pr: 1.25,
                  gap: 0.75,
                  borderRadius: 999,
                  border: 1,
                  borderColor: 'tone.critical.border',
                  bgcolor: 'background.paper',
                  color: 'tone.critical.fg',
                  typography: 'body1',
                  [HOVER]: { '&:hover': { borderColor: 'tone.critical.fg' } },
                }}
              >
                <span>
                  {intl.formatMessage(meta.button, {
                    count: card.late,
                    b: (chunks: ReactNode[]) => <strong>{chunks}</strong>,
                  })}
                </span>
                <ChevronRight aria-hidden fontSize="small" />
              </ButtonBase>
            </li>
          );
        })}
      </Box>
    </Paper>
  );
}

/**
 * Under what is late, while Home is customised and only then, as the
 * boards draw it (ADR-091, amended November 2026): a line for each tile
 * the draft hides whose late items the panel still holds, so they say
 * where they came from, "To ship is hidden; its 2 late orders still show
 * here", one as "its 1 late order still shows here".
 */
function HiddenLate({
  cards,
  hidden,
}: {
  cards: KnownCard[];
  hidden: readonly string[];
}) {
  const intl = useIntl();
  const { warning: expiringWithin } = useExpiryDays();
  const lines = cards.flatMap((card) => {
    const late = CARDS[card.kind].late;
    return late && card.late > 0 && hidden.includes(card.kind)
      ? [{ card, message: late.hidden }]
      : [];
  });
  if (lines.length === 0) return null;
  return (
    <Stack spacing={0.5}>
      {lines.map(({ card, message }) => (
        <Typography
          key={card.kind}
          variant="body2"
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.75,
            color: 'tone.critical.fg',
          }}
        >
          <ErrorOutlineOutlined aria-hidden fontSize="small" />
          {intl.formatMessage(message, {
            name: tileWords(intl, card, expiringWithin).title,
            count: card.late,
          })}
        </Typography>
      ))}
    </Stack>
  );
}

/**
 * A tile (ADR-091): its kind's icon, red while anything in it is late; its
 * count in large figures, what it counts beside it where the tile says
 * (108a); its name; and its status in words and colour
 * together. The whole tile is one link to its list, filtered and sorted
 * by what it counts. With nothing to do it stays in its place, quiet:
 * muted, its words in place of the count, still a link.
 */
function Tile({ card, returned }: { card: KnownCard; returned: boolean }) {
  const intl = useIntl();
  const { key } = useLocation();
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (returned) link.current?.focus();
  }, [returned]);
  // The organization's days (ADR-060), for "No lots expiring in".
  const { warning: expiringWithin } = useExpiryDays();
  const meta = CARDS[card.kind];
  const Icon = meta.icon;
  const { title, count, status, quiet, late, unset, tone } = tileWords(
    intl,
    card,
    expiringWithin,
  );
  // "To ship, 12, 2 late": the name a screen reader reads, holding the
  // tile's visible words in their order (WCAG 2.5.3), so the name comes
  // first in the markup and only looks second.
  const label = quiet
    ? intl.formatMessage(
        { id: 'home.tile.quiet', defaultMessage: '{name}, {words}' },
        { name: title, words: status },
      )
    : status
      ? intl.formatMessage(
          {
            id: 'home.tile.status',
            defaultMessage: '{name}, {count}, {status}',
          },
          { name: title, count, status },
        )
      : intl.formatMessage(
          { id: 'home.tile.count', defaultMessage: '{name}, {count}' },
          { name: title, count },
        );

  return (
    <ButtonBase
      component={RouterLink}
      ref={link}
      to={unset?.list ?? meta.list}
      state={OFFER_BACK}
      onClick={() => leftFrom(key, card.kind)}
      aria-label={label}
      sx={(theme) => ({
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        justifyContent: 'flex-start',
        gap: 1.25,
        minHeight: TILE_HEIGHT,
        p: 2,
        textAlign: 'start',
        border: 1,
        borderColor: 'divider',
        borderRadius: `${RADIUS.panel}px`,
        bgcolor: quiet ? 'background.default' : 'background.paper',
        color: quiet ? 'text.secondary' : 'text.primary',
        transition: theme.transitions.create(
          ['border-color', 'box-shadow', 'transform'],
          { duration: theme.transitions.duration.shortest },
        ),
        [HOVER]: {
          '&:hover': {
            borderColor: 'primary.main',
            // The lift token, as the variable the app's theme makes of it.
            boxShadow: theme.vars?.palette.surface.lift,
            transform: 'translateY(-2px)',
          },
        },
      })}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <IconBadge sx={BADGE[tone]}>
          <Icon fontSize="small" />
        </IconBadge>
        <ChevronRight
          aria-hidden
          fontSize="small"
          sx={{ color: 'text.secondary' }}
        />
      </Box>
      {/* The name first in the markup, the count drawn above it, so the
          words read from the tile are its name's, "To ship 12 2 late". */}
      <Box sx={{ display: 'flex', flexDirection: 'column' }}>
        <Typography component="span" sx={{ order: 1, fontWeight: 600 }}>
          {title}
        </Typography>
        {SPACE}
        {quiet ? (
          <Typography
            component="span"
            sx={{ order: 2, color: 'text.secondary' }}
          >
            {status}
          </Typography>
        ) : meta.counted ? (
          // The figure large, what it counts beside it (108a): "8 codes".
          <Typography component="span" sx={{ order: 0 }}>
            {intl.formatMessage(meta.counted, {
              count: card.count,
              figure: (chunks: ReactNode[]) => (
                <Box component="span" sx={{ ...BIG_FIGURE, fontWeight: 700 }}>
                  {chunks}
                </Box>
              ),
            })}
          </Typography>
        ) : (
          <Typography
            component="span"
            sx={{
              order: 0,
              ...BIG_FIGURE,
              fontWeight: 700,
            }}
          >
            {count}
          </Typography>
        )}
      </Box>
      {SPACE}
      {late > 0 && status && (
        <Box sx={{ alignSelf: 'flex-start' }}>
          <StatusChip
            tone="critical"
            label={status}
            icon={<ErrorOutlineOutlined />}
          />
        </Box>
      )}
    </ButtonBase>
  );
}

/** Where the member may use none of Home's actions (ADR-091). */
const NO_ACTIONS = defineMessages({
  ask: {
    id: 'home.actions.ask',
    defaultMessage:
      'Your role does not include raising orders, receiving stock or planning runs. To do more, ask {names}.',
  },
  none: {
    id: 'home.actions.none',
    defaultMessage:
      'Your role does not include raising orders, receiving stock or planning runs.',
  },
});
