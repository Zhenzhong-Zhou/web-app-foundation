import {
  Alert,
  Box,
  Button,
  Paper,
  Skeleton,
  Stack,
  Typography,
} from '@mui/material';
import { type ReactNode, useCallback, useRef, useState } from 'react';
import { defineMessages, useIntl } from 'react-intl';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type { CountSheetDetail, CountSheetEnvelope } from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { ExportButton } from '../components/export-button';
import { ListError } from '../components/list-error';
import { MoreMenu } from '../components/more-menu';
import { PageHeader } from '../components/page-header';
import { PdfActions } from '../components/pdf-actions';
import { ReferencesWhole } from '../components/reference';
import { UnsavedChangesDialog } from '../components/unsaved-changes-dialog';
import { LoadFailure } from '../errors/load-failure';
import {
  fromItsHeight,
  MESSAGE_FOOT_VAR,
  usePinnedFoot,
} from '../layout/foot-room';
import { formatWhen } from '../lib/format';
import { HIDDEN } from '../lib/hidden';
import { openDialog } from '../lib/open-dialog';
import { useCards } from '../lib/use-cards';
import { useDelayedFlag } from '../lib/use-delayed-flag';
import { useFocusWhen } from '../lib/use-focus-when';
import { useResource } from '../lib/use-resource';
import { useUnsavedChanges } from '../lib/use-unsaved-changes';
import { COLOR_OF_TONE, STATUS_TONES } from '../theme/status';
import { CountAddLineDialog } from './count-add-line-dialog';
import { CountLines } from './count-lines';
import { CancelCountSheetDialog } from './count-sheet-dialogs';
import { CountSheetRecord } from './count-sheet-record';
import { CountSheetReview } from './count-sheet-review';
import {
  COUNT_SHEET_STATUS,
  COUNT_SHEETS_PATH,
  countedWords,
  savedWords,
} from './count-sheet-words';
import { FinishCountingDialog } from './finish-counting-dialog';
import { LineNames, MOST_NAMED } from './line-names';
import { PlacePath } from './place-path';
import { PlacesHidden } from './places-hidden';
import { useFocusOnCount, useLineCounts } from './use-line-counts';
import type { SheetRefusal } from './use-sheet-action';

/** No line refused; one array, so the review's ticks stay as they are. */
const NONE: readonly string[] = [];

/** Where Finish counting would be, to a role without stock.move. */
const NO_COUNT = defineMessages({
  ask: {
    id: 'countSheets.noCount.ask',
    defaultMessage:
      'Your role does not include counting stock. To do that, ask {names}.',
  },
  none: {
    id: 'countSheets.noCount.none',
    defaultMessage: 'Your role does not include counting stock.',
  },
});

/** Beside a sheet that waits for review, to a role without stock.adjust. */
const NO_REVIEW = defineMessages({
  ask: {
    id: 'countSheets.noReview.ask',
    defaultMessage:
      'Your role does not include reviewing counts. To do that, ask {names}.',
  },
  none: {
    id: 'countSheets.noReview.none',
    defaultMessage: 'Your role does not include reviewing counts.',
  },
});

/**
 * One count sheet (ADR-101; board 2's ② to ④, board 3's ①): its place, how
 * many lines are counted, and while Counting a field for each line, saved as it
 * is left, a line added for what else is there (R17), then Finish counting.
 * Blind (R3): no book quantity is here, nor in what the page reads.
 *
 * Once counting is finished, the counts are text for everyone. To review,
 * whoever may correct counts sees the book (CountSheetReview), and anyone
 * else that it waits, and whom to ask; submitted, everyone reads its record.
 */
export function CountSheetPage() {
  const { id } = useParams<{ id: string }>();
  const intl = useIntl();
  const { data, error, failure, loading, reload } =
    useResource<CountSheetEnvelope>(`/count-sheets/${id}`);
  const showSkeleton = useDelayedFlag(loading);
  const list = {
    to: COUNT_SHEETS_PATH,
    label: intl.formatMessage({
      id: 'inventory.tab.countSheets',
      defaultMessage: 'Count sheets',
    }),
  };

  if (data) {
    return (
      <Sheet
        key={`count-sheet-${id}`}
        sheet={data.countSheet}
        list={list}
        error={error}
        reload={reload}
      />
    );
  }
  if (error) {
    return (
      <LoadFailure
        failure={failure}
        message={error}
        missingTitle={intl.formatMessage({
          id: 'status.missing.countSheet',
          defaultMessage: 'This count sheet doesn’t exist',
        })}
        list={list}
        onRetry={() => void reload()}
      />
    );
  }
  return showSkeleton ? <Skeleton height={240} /> : null;
}

function Sheet({
  sheet,
  list,
  error,
  reload: read,
}: {
  sheet: CountSheetDetail;
  list: { to: string; label: string };
  /** A later read that failed: what is shown stays, and says so. */
  error: string | null;
  reload: () => Promise<void>;
}) {
  const intl = useIntl();
  const can = useCan();
  const location = useLocation();
  const counts = useLineCounts(sheet);
  const { lines, unsaved, last, asking } = counts;
  const [finishing, setFinishing] = useState(false);
  // Finish counting pressed, and the sheet being read again for its confirm.
  const [opening, setOpening] = useState(false);
  const slowToOpen = useDelayedFlag(opening);

  const reload = useCallback(() => {
    asking();
    return read();
  }, [asking, read]);

  // Just started: focus on its title, and again once counting is finished,
  // the button pressed having gone.
  const title = useRef<HTMLHeadingElement>(null);
  const started =
    typeof location.state === 'object' &&
    location.state !== null &&
    'started' in location.state;
  const [landed, setLanded] = useState(0);
  useFocusWhen(title, started);
  useFocusWhen(title, landed);

  // A count not saved holds Finish counting, and a line just added is to be
  // counted: focus on its field.
  const focusOnCount = useFocusOnCount();

  /**
   * Finish counting's confirm, over the sheet as it is now: a colleague may
   * have counted some of its lines since it was read. Where that read
   * fails, over what the page holds.
   */
  async function confirmFinish() {
    setOpening(true);
    await reload();
    setOpening(false);
    setFinishing(true);
  }

  /** Read again, then focus on the title: what had it may have gone. */
  const rereadAtTitle = useCallback(async () => {
    await reload();
    setLanded((count) => count + 1);
  }, [reload]);

  const counting = sheet.status === 'counting';
  // A colleague finished or cancelled it meanwhile: there is nothing to
  // confirm, and the button pressed has gone.
  if (finishing && !counting) {
    setFinishing(false);
    setLanded((count) => count + 1);
  }
  const canCount = can('stock.move');
  const canCorrect = can('stock.adjust');
  // It names an item and a shelf, so it needs the lists of both.
  const canAdd =
    counting && canCount && can('products.view') && can('locations.view');
  const open = counting || sheet.status === 'to_review';
  const { blocker, release } = useUnsavedChanges(unsaved.length > 0);
  const navigate = useNavigate();
  const [cancelling, setCancelling] = useState(false);
  const [adding, setAdding] = useState(false);

  // An action refused as the sheet or its stock has changed since: said
  // here, with focus on it, over the sheet read again (ADR-101, R7).
  const [refusal, setRefusal] = useState<SheetRefusal | null>(null);
  const refused = useRef<HTMLDivElement>(null);
  const [refusals, setRefusals] = useState(0);
  useFocusWhen(refused, refusals);
  const sayRefused = async (why: SheetRefusal) => {
    setRefusal(why);
    await reload();
    setRefusals((count) => count + 1);
  };
  const refusedLines = lines.filter((line) =>
    refusal?.lineIds.includes(line.id),
  );
  // Sent back by Count again, and to be counted now (S6a).
  const sentBack = counting
    ? lines.filter((line) => line.toCount && line.countedAgain).length
    : 0;

  const hasShelves =
    can('locations.view') &&
    lines.some((line) => line.locationId !== sheet.locationId);
  const said = last && lines.find((line) => line.id === last.lineId);

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[list]}
        title={sheet.number}
        headingRef={title}
        status={{
          label: intl.formatMessage(COUNT_SHEET_STATUS[sheet.status]),
          color: COLOR_OF_TONE[STATUS_TONES.countSheet[sheet.status]],
        }}
        actions={
          // A cancelled sheet has nothing to print, and nothing to do.
          sheet.status === 'cancelled' ? undefined : (
            <>
              {/* To count on, blind, and once submitted its record (R14). */}
              <PdfActions path={`/count-sheets/${sheet.id}/pdf`} />
              {sheet.status === 'submitted' && (
                <ExportButton
                  path={`/count-sheets/${sheet.id}/export`}
                  label={intl.formatMessage({
                    id: 'countSheets.download',
                    defaultMessage: 'Download CSV',
                  })}
                />
              )}
              {open && canCorrect && (
                <MoreMenu
                  actions={[
                    {
                      label: intl.formatMessage({
                        id: 'countSheets.cancel',
                        defaultMessage: 'Cancel count sheet',
                      }),
                      onSelect: () => setCancelling(true),
                    },
                  ]}
                />
              )}
            </>
          )
        }
      />

      <Stack spacing={0.5}>
        {can('locations.view') && <PlacePath place={sheet} />}
        {/* The record's head says it, beside its accuracy. */}
        {sheet.status !== 'submitted' && (
          <Typography>
            {countedWords(
              {
                countedCount: lines.filter(
                  (line) => line.countedQuantity !== null,
                ).length,
                lineCount: lines.length,
              },
              intl,
            )}
          </Typography>
        )}
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intl.formatMessage(
            {
              id: 'countSheets.startedBy',
              defaultMessage: 'Started {when} by {name}',
            },
            {
              when: formatWhen(sheet.startedAt),
              name: (
                <span key="name" translate="no">
                  {sheet.startedByName}
                </span>
              ),
            },
          )}
        </Typography>
        {sheet.status === 'to_review' &&
          sheet.finishedAt &&
          sheet.finishedByName && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {intl.formatMessage(
                {
                  id: 'countSheets.finishedBy',
                  defaultMessage: 'Counting finished {when} by {name}',
                },
                {
                  when: formatWhen(sheet.finishedAt),
                  name: (
                    <span key="name" translate="no">
                      {sheet.finishedByName}
                    </span>
                  ),
                },
              )}
            </Typography>
          )}
        {sheet.cancelledAt && sheet.cancelledByName && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {intl.formatMessage(
              {
                id: 'countSheets.cancelledBy',
                defaultMessage:
                  'Cancelled {when} by {name}. Nothing was written.',
              },
              {
                when: formatWhen(sheet.cancelledAt),
                name: (
                  <span key="name" translate="no">
                    {sheet.cancelledByName}
                  </span>
                ),
              },
            )}
          </Typography>
        )}
      </Stack>

      {!can('locations.view') && <PlacesHidden />}
      <ListError error={error} onRetry={() => void reload()} />

      {counting && !canCount && <WhomToAskRead {...NO_COUNT} />}
      {refusal && (
        <Alert
          ref={refused}
          tabIndex={-1}
          severity="error"
          onClose={() => setRefusal(null)}
        >
          <ReferencesWhole text={refusal.message} />
          {refusedLines.length > 0 && (
            <LineNames
              lines={refusedLines}
              hasShelves={hasShelves}
              most={MOST_NAMED}
            />
          )}
        </Alert>
      )}
      {sentBack > 0 && (
        <Alert severity="info">
          {intl.formatMessage(
            {
              id: 'countSheets.sentBack',
              defaultMessage:
                '{count, plural, one {# line was sent back to be counted again.} other {# lines were sent back to be counted again.}}',
            },
            { count: sentBack },
          )}
        </Alert>
      )}
      {sheet.status === 'to_review' && !sheet.totals && (
        <>
          <Alert severity="info">
            {intl.formatMessage({
              id: 'countSheets.waitsForReview',
              defaultMessage: 'Counting is finished and waits for review.',
            })}
          </Alert>
          <WhomToAskRead {...NO_REVIEW} />
        </>
      )}

      {sheet.status === 'to_review' && sheet.totals ? (
        <CountSheetReview
          sheet={sheet}
          totals={sheet.totals}
          hasShelves={hasShelves}
          refusedIds={refusal?.lineIds ?? NONE}
          onActed={() => {
            setRefusal(null);
            return rereadAtTitle();
          }}
          onWhySaved={reload}
          onRefused={sayRefused}
        />
      ) : sheet.status === 'submitted' ? (
        <CountSheetRecord sheet={sheet} hasShelves={hasShelves} />
      ) : (
        <CountLines
          sheet={sheet}
          lines={lines}
          hasShelves={hasShelves}
          disabled={!canCount}
          drafts={counts.drafts}
          onType={counts.type}
          onLeave={counts.leave}
          onReload={rereadAtTitle}
        />
      )}

      {canAdd && (
        <Box>
          <Button
            variant="text"
            onClick={openDialog(() => setAdding(true))}
            // A long label wraps on a phone, and is as tall as a finger.
            sx={{ minHeight: { xs: 44, sm: 36 }, textAlign: 'start' }}
          >
            {intl.formatMessage({
              id: 'countSheets.add.open',
              defaultMessage: 'Add a line: something else is here…',
            })}
          </Button>
        </Box>
      )}

      {/* Heard as each count is saved or refused, since focus has moved
          to the next field by then. */}
      <Box role="status" sx={HIDDEN}>
        {said &&
          last &&
          intl.formatMessage(
            {
              id: 'countSheets.count.said',
              defaultMessage: '{item}: {what}',
            },
            {
              item: said.sku,
              what: last.message ?? savedWords(said, intl),
            },
          )}
      </Box>

      {counting && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intl.formatMessage({
            id: 'countSheets.blind',
            defaultMessage:
              'The book quantity shows at review. Empty is Not counted; type 0 when there is none.',
          })}
        </Typography>
      )}

      {counting && canCount && (
        <FinishBar>
          <Button
            disabled={slowToOpen}
            onClick={(event) => {
              if (opening) return;
              const held = counts.heldBy();
              if (held) focusOnCount(held);
              else openDialog(() => void confirmFinish())(event);
            }}
            sx={{
              width: { xs: '100%', sm: 'auto' },
              minHeight: { xs: 44, sm: 36 },
            }}
          >
            {intl.formatMessage({
              id: 'countSheets.finish',
              defaultMessage: 'Finish counting',
            })}
          </Button>
        </FinishBar>
      )}

      {finishing && (
        <FinishCountingDialog
          sheet={sheet}
          lines={lines}
          hasShelves={hasShelves}
          settled={counts.settled}
          onNotSaved={(lineIds) => {
            setFinishing(false);
            const first = lines.find((line) => lineIds.includes(line.id));
            if (first) focusOnCount(first.id);
          }}
          onFinished={async () => {
            setFinishing(false);
            await rereadAtTitle();
          }}
          onClose={(refused) => {
            setFinishing(false);
            // Refused, as when a colleague finished it: shown as it is now.
            if (refused) void reload();
          }}
        />
      )}

      {adding && (
        <CountAddLineDialog
          sheet={sheet}
          onAdded={async (line) => {
            setAdding(false);
            setRefusal(null);
            await reload();
            focusOnCount(line.id);
          }}
          onRefused={(why) => {
            setAdding(false);
            return sayRefused(why);
          }}
          onClose={() => setAdding(false)}
        />
      )}

      {cancelling && (
        <CancelCountSheetDialog
          sheet={sheet}
          onDone={() => {
            // A count not saved is no loss on a sheet cancelled.
            release();
            void navigate(COUNT_SHEETS_PATH);
          }}
          onRefused={(why) => {
            setCancelling(false);
            return sayRefused(why);
          }}
          onClose={() => setCancelling(false)}
        />
      )}

      <UnsavedChangesDialog
        blocker={blocker}
        message={intl.formatMessage(
          {
            id: 'countSheets.unsaved',
            defaultMessage:
              '{count, plural, one {# count is not saved. Leaving loses it.} other {# counts are not saved. Leaving loses them.}}',
          },
          { count: unsaved.length },
        )}
      />
    </Stack>
  );
}

/**
 * Finish counting's own row: under the lines, and on a phone pinned at the
 * screen's foot. It sticks there within the page, so the last line scrolls
 * clear above it, and a message sits above it (foot-room.ts).
 */
function FinishBar({ children }: { children: ReactNode }) {
  const phone = useCards();
  const [bar, setBar] = useState<HTMLElement | null>(null);
  usePinnedFoot(phone ? bar : null, fromItsHeight);

  if (!phone) {
    return <Box sx={{ textAlign: 'right' }}>{children}</Box>;
  }
  return (
    <Paper
      ref={setBar}
      square
      sx={{
        position: 'sticky',
        bottom: 0,
        // A message's room before it while one shows, given back after, as
        // Reorder's bar does.
        '&&': {
          marginTop: (theme) =>
            `calc(${theme.spacing(3)} + ${MESSAGE_FOOT_VAR})`,
          marginBottom: `calc(-1 * ${MESSAGE_FOOT_VAR})`,
        },
        zIndex: (theme) => theme.zIndex.appBar,
        bgcolor: 'background.default',
        borderTop: 1,
        borderColor: 'divider',
        py: 1.5,
      }}
    >
      {children}
    </Paper>
  );
}
