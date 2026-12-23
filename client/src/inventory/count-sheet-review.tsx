import { Alert, Button, Stack, Typography } from '@mui/material';
import { useCallback, useId, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';

import type { CountSheetDetail, CountSheetTotals } from '../api/types.gen';
import { StatusChip } from '../components/status-chip';
import { openDialog } from '../lib/open-dialog';
import { STATUS_TONES } from '../theme/status';
import { CountResults, type Ticks } from './count-results';
import { CountAgainDialog, SubmitCountDialog } from './count-sheet-dialogs';
import {
  COUNT_SHEET_RESULT,
  heldByShelf,
  heldByTolerance,
} from './count-sheet-words';
import { CountWhyDialog } from './count-why-dialog';
import { placeName } from './stock-places';
import type { SheetRefusal } from './use-sheet-action';

/** The totals in the board's order, and which key of the read each is. */
const TOTALS = [
  ['matches', 'matches'],
  ['over', 'over'],
  ['short', 'short'],
  ['moved', 'moved'],
  ['not_counted', 'notCounted'],
] as const satisfies readonly [
  keyof typeof COUNT_SHEET_RESULT,
  keyof CountSheetTotals,
][];

/**
 * A sheet To review, for whoever may correct counts (ADR-101, R5 to R7;
 * board 2's ③): the totals, its lines with their book, then Count again…
 * for the lines ticked, those whose stock moved ticked already, and Submit
 * count, greyed while a line moved, or is past the tolerance and counted
 * once (R18), or differs at a shelf retired since (S7a), or for whoever counted a line where someone else is to submit
 * (R19), with why above the lines. Each difference has its why, to be
 * changed there (R16).
 */
export function CountSheetReview({
  sheet,
  totals,
  hasShelves,
  refusedIds,
  onActed,
  onWhySaved,
  onRefused,
}: {
  sheet: CountSheetDetail;
  totals: CountSheetTotals;
  hasShelves: boolean;
  /** The lines the last Submit was refused for. */
  refusedIds: readonly string[];
  onActed: () => Promise<void>;
  /** The sheet read again where the reader is, not from its title. */
  onWhySaved: () => Promise<void>;
  onRefused: (refusal: SheetRefusal) => Promise<void>;
}) {
  const intl = useIntl();
  const { lines } = sheet;
  const movedId = useId();
  const toleranceId = useId();
  const retiredId = useId();
  const anotherId = useId();
  const [acting, setActing] = useState<'again' | 'submit' | null>(null);
  const [explainingId, setExplainingId] = useState<string | null>(null);
  const explaining = lines.find((line) => line.id === explainingId);

  // Ticked by hand, over what is ticked already: a line that moved, is
  // past the tolerance, or that Submit was refused for, which is counted
  // again to go on. One held by its shelf alone is not: counting it again
  // changes nothing there.
  const [byHand, setByHand] = useState<ReadonlyMap<string, boolean>>(new Map());
  const chosen = useMemo(() => {
    const refused = new Set(refusedIds);
    return new Set(
      lines.flatMap((line) =>
        (byHand.get(line.id) ??
        (line.moved ||
          heldByTolerance(line) ||
          (refused.has(line.id) && !line.shelfRetired)))
          ? line.id
          : [],
      ),
    );
  }, [lines, byHand, refusedIds]);
  const onTick = useCallback<Ticks['onTick']>(
    (lineId, ticked) => setByHand((all) => new Map(all).set(lineId, ticked)),
    [],
  );
  const onTickAll = (ticked: boolean) =>
    setByHand(new Map(lines.map((line) => [line.id, ticked])));

  const past = lines.filter(heldByTolerance).length;
  const held = lines.filter(heldByShelf);
  const heldPlace = [...held.map(placeName)].sort()[0];
  const blocked =
    totals.moved > 0 ||
    past > 0 ||
    held.length > 0 ||
    sheet.needsAnotherSubmitter;
  const chosenLines = lines.filter((line) => chosen.has(line.id));

  const open = (which: 'again' | 'submit') =>
    openDialog(() => setActing(which));
  const close = () => {
    setActing(null);
    setExplainingId(null);
  };
  const refusedAs = (refusal: SheetRefusal) => {
    close();
    return onRefused(refusal);
  };
  const acted = () => {
    close();
    return onActed();
  };

  return (
    <>
      <Stack
        component="ul"
        direction="row"
        useFlexGap
        sx={{ m: 0, p: 0, gap: 1, flexWrap: 'wrap', listStyle: 'none' }}
      >
        {TOTALS.filter(
          ([result, key]) => result !== 'moved' || totals[key],
        ).map(([result, key]) => (
          <li key={result}>
            <StatusChip
              tone={STATUS_TONES.countSheetLine[result]}
              label={intl.formatMessage(
                {
                  id: 'countSheets.review.total',
                  defaultMessage: '{result} {count, number}',
                },
                {
                  result: intl.formatMessage(COUNT_SHEET_RESULT[result]),
                  count: totals[key],
                },
              )}
            />
          </li>
        ))}
      </Stack>

      {totals.moved > 0 && (
        <Alert severity="warning" id={movedId}>
          {intl.formatMessage(
            {
              id: 'countSheets.review.moved',
              defaultMessage:
                '{count, plural, one {Stock moved on # line during the count. Count it again before you submit.} other {Stock moved on # lines during the count. Count them again before you submit.}}',
            },
            { count: totals.moved },
          )}
        </Alert>
      )}
      {past > 0 && (
        <Alert severity="warning" id={toleranceId}>
          {intl.formatMessage(
            {
              id: 'countSheets.review.tolerance',
              defaultMessage:
                '{count, plural, one {# line differs by more than your organization’s tolerance. Count it again before you submit.} other {# lines differ by more than your organization’s tolerance. Count them again before you submit.}}',
            },
            { count: past },
          )}
        </Alert>
      )}
      {held.length > 0 && (
        <Alert severity="warning" id={retiredId}>
          {intl.formatMessage(
            {
              id: 'countSheets.review.retired',
              defaultMessage:
                '{known, select, yes {{name} is retired and still holds stock.} other {A shelf here is retired and still holds stock.}} Put it back in use in Locations first, or count the other places one by one.',
            },
            {
              known: held[0].locationName === null ? 'no' : 'yes',
              name: heldPlace,
            },
          )}
        </Alert>
      )}

      {sheet.needsAnotherSubmitter && (
        <Alert severity="warning" id={anotherId}>
          {intl.formatMessage({
            id: 'countSheets.review.another',
            defaultMessage:
              'You counted on this sheet, and someone who did not count it must submit it. Ask a colleague who may correct counts to submit it.',
          })}
        </Alert>
      )}

      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {intl.formatMessage({
          id: 'countSheets.review.help',
          defaultMessage:
            'A count cannot be changed here. Tick a line to send it back to be counted again.',
        })}
      </Typography>

      <CountResults
        label={intl.formatMessage({
          id: 'countSheets.review.lines',
          defaultMessage: 'Lines to review',
        })}
        lines={lines}
        hasShelves={hasShelves}
        ticks={{ chosen, onTick, onTickAll }}
        onWhy={setExplainingId}
        refusedIds={refusedIds}
      />

      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1}
        sx={{ justifyContent: 'flex-end' }}
      >
        <Button
          variant="outlined"
          disabled={chosen.size === 0}
          onClick={open('again')}
        >
          {intl.formatMessage(
            {
              id: 'countSheets.again.open',
              defaultMessage:
                '{count, plural, =0 {Count again…} one {Count # line again…} other {Count # lines again…}}',
            },
            { count: chosen.size },
          )}
        </Button>
        <Button
          disabled={blocked}
          aria-describedby={
            [
              totals.moved > 0 && movedId,
              past > 0 && toleranceId,
              held.length > 0 && retiredId,
              sheet.needsAnotherSubmitter && anotherId,
            ]
              .filter(Boolean)
              .join(' ') || undefined
          }
          onClick={open('submit')}
        >
          {intl.formatMessage({
            id: 'countSheets.submit',
            defaultMessage: 'Submit count',
          })}
        </Button>
      </Stack>

      {explaining && (
        <CountWhyDialog
          sheet={sheet}
          line={explaining}
          hasShelves={hasShelves}
          onSaved={() => {
            close();
            return onWhySaved();
          }}
          onRefused={refusedAs}
          onClose={close}
        />
      )}
      {acting === 'again' && (
        <CountAgainDialog
          sheet={sheet}
          lines={chosenLines}
          hasShelves={hasShelves}
          onDone={acted}
          onRefused={refusedAs}
          onClose={close}
        />
      )}
      {acting === 'submit' && (
        <SubmitCountDialog
          sheet={sheet}
          hasShelves={hasShelves}
          onDone={acted}
          onRefused={refusedAs}
          onClose={close}
        />
      )}
    </>
  );
}
