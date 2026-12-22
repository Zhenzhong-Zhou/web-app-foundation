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
import { useLocation, useParams } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type { CountSheetDetail, CountSheetEnvelope } from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { ListError } from '../components/list-error';
import { PageHeader } from '../components/page-header';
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
import { CountLines } from './count-lines';
import {
  COUNT_SHEET_STATUS,
  COUNT_SHEETS_PATH,
  countedWords,
  savedWords,
} from './count-sheet-words';
import { FinishCountingDialog } from './finish-counting-dialog';
import { PlacePath } from './place-path';
import { PlacesHidden } from './places-hidden';
import { useFocusOnCount, useLineCounts } from './use-line-counts';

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

/**
 * One count sheet (ADR-101; board 2's ②, board 3's ①): its place, how many
 * lines are counted, and while Counting a field for each line, saved as it
 * is left, then Finish counting. Blind (R3): no book quantity is here, nor
 * in what the page reads.
 *
 * Once counting is finished, the counts are text for everyone.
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
  reload,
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
  const { lines, unsaved, last } = counts;
  const [finishing, setFinishing] = useState(false);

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

  // A count not saved holds Finish counting: focus on its field.
  const focusOnCount = useFocusOnCount();

  /** Read again, then focus on the title: what had it may have gone. */
  const rereadAtTitle = useCallback(async () => {
    await reload();
    setLanded((count) => count + 1);
  }, [reload]);

  const counting = sheet.status === 'counting';
  const canCount = can('stock.move');
  const { blocker } = useUnsavedChanges(unsaved.length > 0);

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
      />

      <Stack spacing={0.5}>
        {can('locations.view') && <PlacePath place={sheet} />}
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
      </Stack>

      {!can('locations.view') && <PlacesHidden />}
      <ListError error={error} onRetry={() => void reload()} />

      {counting && !canCount && <WhomToAskRead {...NO_COUNT} />}
      {sheet.status === 'to_review' && (
        <Alert severity="info">
          {intl.formatMessage({
            id: 'countSheets.waitsForReview',
            defaultMessage: 'Counting is finished and waits for review.',
          })}
        </Alert>
      )}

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
            onClick={(event) => {
              const held = counts.heldBy();
              if (held) focusOnCount(held);
              else openDialog(() => setFinishing(true))(event);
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
