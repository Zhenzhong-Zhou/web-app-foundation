import {
  Box,
  Button,
  Checkbox,
  Link,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { memo } from 'react';
import { defineMessages, useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type { CountSheetLine } from '../api/types.gen';
import { CardLine } from '../components/card-line';
import { LotLink } from '../components/lot-link';
import { Reference } from '../components/reference';
import { StatusChip } from '../components/status-chip';
import { TableOrCards } from '../components/table-or-cards';
import { toScaled } from '../lib/decimal';
import { NO_VALUE, SEPARATOR } from '../lib/format';
import { OFFER_BACK } from '../lib/offer-back';
import { openDialog } from '../lib/open-dialog';
import { TOUCH_LABELS } from '../loans/touch';
import { displayWithUnit } from '../products/units';
import { STATUS_TONES } from '../theme/status';
import {
  COUNT_SHEET_RESULT,
  differs,
  hasWhy,
  heldByShelf,
  heldByTolerance,
  lineWords,
  signedWords,
} from './count-sheet-words';
import { reasonDetailLabel } from './movement-reasons';
import { movementsPath } from './movements-path';
import { PlacePath } from './place-path';

/** The figures, heads in the table and labels on a phone's card. */
const HEADS = defineMessages({
  shelf: { id: 'orders.ship.shelf', defaultMessage: 'Shelf' },
  item: { id: 'countSheets.itemAndLot', defaultMessage: 'Item, lot' },
  book: { id: 'countSheets.book', defaultMessage: 'Book' },
  counted: { id: 'countSheets.quantityCounted', defaultMessage: 'Counted' },
  difference: { id: 'countSheets.difference', defaultMessage: 'Difference' },
  result: { id: 'countSheets.result', defaultMessage: 'Result' },
  why: { id: 'inventory.why', defaultMessage: 'Why' },
  movement: { id: 'countSheets.movement', defaultMessage: 'Movement' },
});

/** What a review ticks, to be counted again. */
export interface Ticks {
  chosen: ReadonlySet<string>;
  onTick: (lineId: string, ticked: boolean) => void;
  onTickAll: (ticked: boolean) => void;
}

interface RowProps {
  line: CountSheetLine;
  hasShelves: boolean;
  /** Undefined on the record, which has no ticks. */
  chosen: boolean | undefined;
  onTick: Ticks['onTick'] | undefined;
  /** Opens a line's why to be changed (R16); none on the record. */
  onWhy: ((lineId: string) => void) | undefined;
  /** Submit was refused for it, for a reason the sheet read again is without. */
  refused: boolean;
  /** The submitted sheet, whose corrections link to Movements. */
  sheetId: string | undefined;
}

/**
 * A count sheet's lines with their book (ADR-101, R5, R8; board 2's ③ and
 * ④): what needs attention first, the count as text, since nobody types
 * one once the book shows, and why each differs (R16). Ticks at review,
 * and the why to be changed; each correction on the record.
 */
export function CountResults({
  label,
  lines,
  hasShelves,
  ticks,
  onWhy,
  refusedIds = [],
  sheetId,
}: {
  label: string;
  lines: CountSheetLine[];
  hasShelves: boolean;
  ticks?: Ticks;
  onWhy?: (lineId: string) => void;
  refusedIds?: readonly string[];
  sheetId?: string;
}) {
  const intl = useIntl();
  const refused = new Set(refusedIds);
  const rows = byAttention(lines, refused).map((line): RowProps => ({
    line,
    hasShelves,
    chosen: ticks?.chosen.has(line.id),
    onTick: ticks?.onTick,
    onWhy,
    refused: refused.has(line.id),
    sheetId,
  }));
  const ticked = rows.filter((row) => row.chosen).length;

  return (
    <TableOrCards
      loading={false}
      table={
        <Paper variant="outlined">
          <TableContainer>
            <Table size="small" aria-label={label}>
              <TableHead>
                <TableRow>
                  {ticks && (
                    <TableCell padding="checkbox">
                      <Checkbox
                        checked={ticked === rows.length}
                        indeterminate={ticked > 0 && ticked < rows.length}
                        onChange={(event) =>
                          ticks.onTickAll(event.target.checked)
                        }
                        slotProps={{
                          input: {
                            'aria-label': intl.formatMessage({
                              id: 'countSheets.review.chooseAll',
                              defaultMessage:
                                'Choose every line to count again',
                            }),
                          },
                        }}
                      />
                    </TableCell>
                  )}
                  {hasShelves && (
                    <TableCell>{intl.formatMessage(HEADS.shelf)}</TableCell>
                  )}
                  <TableCell>{intl.formatMessage(HEADS.item)}</TableCell>
                  <TableCell align="right">
                    {intl.formatMessage(HEADS.book)}
                  </TableCell>
                  <TableCell align="right">
                    {intl.formatMessage(HEADS.counted)}
                  </TableCell>
                  <TableCell align="right">
                    {intl.formatMessage(HEADS.difference)}
                  </TableCell>
                  <TableCell>{intl.formatMessage(HEADS.result)}</TableCell>
                  <TableCell>{intl.formatMessage(HEADS.why)}</TableCell>
                  {sheetId && (
                    <TableCell>{intl.formatMessage(HEADS.movement)}</TableCell>
                  )}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <ResultRow key={row.line.id} {...row} />
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      }
      cards={
        <Stack
          component="ul"
          aria-label={label}
          spacing={1.5}
          sx={[{ m: 0, p: 0 }, TOUCH_LABELS as object]}
        >
          {rows.map((row) => (
            <ResultCard key={row.line.id} {...row} />
          ))}
        </Stack>
      }
    />
  );
}

/**
 * What needs attention first: stock that moved, then what Submit
 * refuses, then the differences, the largest first, then what matches, then
 * what was not counted. Within one, the sheet's own order.
 */
function byAttention(
  lines: CountSheetLine[],
  refused: ReadonlySet<string>,
): CountSheetLine[] {
  const rank = (line: CountSheetLine) => {
    if (line.moved) return 0;
    if (heldByShelf(line) || heldByTolerance(line) || refused.has(line.id)) {
      return 1;
    }
    if (differs(line)) return 2;
    return line.result === 'matches' ? 3 : 4;
  };
  const size = (line: CountSheetLine) =>
    toScaled((line.difference ?? '0').replace('-', '')) ?? 0n;
  const ranked = lines.map((line) => ({
    line,
    rank: rank(line),
    size: size(line),
  }));
  return [...ranked]
    .sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank;
      if (a.rank !== 2 || a.size === b.size) return 0;
      return a.size > b.size ? -1 : 1;
    })
    .map(({ line }) => line);
}

const ResultRow = memo(function ResultRow(props: RowProps) {
  const { line, hasShelves, chosen, sheetId } = props;
  return (
    <TableRow>
      {chosen !== undefined && (
        <TableCell padding="checkbox">
          <Tick {...props} />
        </TableCell>
      )}
      {hasShelves && (
        <TableCell>
          <PlacePath place={line} />
        </TableCell>
      )}
      <TableCell>
        <Item line={line} />
      </TableCell>
      <TableCell align="right">
        <Book line={line} />
      </TableCell>
      <TableCell align="right">
        <Counted line={line} />
      </TableCell>
      <TableCell align="right">
        <Difference line={line} />
      </TableCell>
      <TableCell>
        <Result {...props} />
      </TableCell>
      <TableCell>
        <Why {...props} />
      </TableCell>
      {sheetId && (
        <TableCell>
          <Correction {...props} />
        </TableCell>
      )}
    </TableRow>
  );
});

const ResultCard = memo(function ResultCard(props: RowProps) {
  const { line, hasShelves, chosen, sheetId } = props;
  const intl = useIntl();
  return (
    <Paper component="li" variant="outlined" sx={{ listStyle: 'none', p: 2 }}>
      <Stack spacing={1}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
          {chosen !== undefined && (
            <Box sx={{ ml: -1.5, mt: -1 }}>
              <Tick {...props} />
            </Box>
          )}
          <Box sx={{ minWidth: 0 }}>
            <Item line={line} />
          </Box>
        </Stack>
        {hasShelves && <PlacePath place={line} />}
        <CardLine label={intl.formatMessage(HEADS.book)}>
          <Book line={line} />
        </CardLine>
        <CardLine label={intl.formatMessage(HEADS.counted)}>
          <Counted line={line} />
        </CardLine>
        <CardLine label={intl.formatMessage(HEADS.difference)}>
          <Difference line={line} />
        </CardLine>
        <Result {...props} />
        {hasWhy(line) && (
          <CardLine label={intl.formatMessage(HEADS.why)}>
            <Why {...props} />
          </CardLine>
        )}
        {sheetId && differs(line) && (
          <CardLine label={intl.formatMessage(HEADS.movement)}>
            <Correction {...props} />
          </CardLine>
        )}
      </Stack>
    </Paper>
  );
});

function Tick({ line, hasShelves, chosen, onTick }: RowProps) {
  const intl = useIntl();
  return (
    <Checkbox
      checked={chosen}
      onChange={(event) => onTick?.(line.id, event.target.checked)}
      slotProps={{
        input: {
          'aria-label': intl.formatMessage(
            {
              id: 'countSheets.review.choose',
              defaultMessage: 'Choose {line} to count again',
            },
            { line: lineWords(line, hasShelves) },
          ),
        },
      }}
    />
  );
}

function Item({ line }: { line: CountSheetLine }) {
  return (
    <div>
      <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
        {line.description}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        <Reference>{line.sku}</Reference>
        {line.lotId && line.lotCode && (
          <>
            {SEPARATOR}
            <LotLink id={line.lotId} code={line.lotCode} />
          </>
        )}
      </Typography>
    </div>
  );
}

/** The book, and on a line that moved what the stock says now. */
function Book({ line }: { line: CountSheetLine }) {
  const intl = useIntl();
  const book = line.bookQuantity ?? '0';
  const now = line.quantityNow;
  return (
    <>
      {displayWithUnit(book, line.unitOfMeasure, intl)}
      {line.moved && now !== undefined && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {toScaled(now) === toScaled(book)
            ? // The same quantity, so what changed is where it is (S3a).
              intl.formatMessage({
                id: 'countSheets.review.inLot',
                defaultMessage: 'Now in a lot',
              })
            : intl.formatMessage(
                {
                  id: 'countSheets.review.now',
                  defaultMessage: 'Now {quantity}',
                },
                { quantity: displayWithUnit(now, line.unitOfMeasure, intl) },
              )}
        </Typography>
      )}
    </>
  );
}

/** The count that stands, and under it the first of a line sent back (R18). */
function Counted({ line }: { line: CountSheetLine }) {
  const intl = useIntl();
  return (
    <>
      {line.countedQuantity === null
        ? NO_VALUE
        : displayWithUnit(line.countedQuantity, line.unitOfMeasure, intl)}
      {line.firstCountedQuantity != null && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intl.formatMessage(
            {
              id: 'countSheets.review.firstCount',
              defaultMessage: 'First count {quantity}',
            },
            {
              quantity: displayWithUnit(
                line.firstCountedQuantity,
                line.unitOfMeasure,
                intl,
              ),
            },
          )}
        </Typography>
      )}
    </>
  );
}

/** None on a line that moved: its count is not to be used (K7a). */
function Difference({ line }: { line: CountSheetLine }) {
  const intl = useIntl();
  return line.moved || line.difference == null
    ? NO_VALUE
    : signedWords(line.difference, line.unitOfMeasure, intl);
}

function Result({ line, hasShelves, refused }: RowProps) {
  const intl = useIntl();
  const result = line.moved ? 'moved' : (line.result ?? 'not_counted');
  const words = intl.formatMessage({
    id: 'countSheets.review.seeMoved',
    defaultMessage: 'See what moved',
  });
  return (
    <Stack
      direction="row"
      useFlexGap
      sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'center' }}
    >
      <StatusChip
        tone={STATUS_TONES.countSheetLine[result]}
        label={intl.formatMessage(COUNT_SHEET_RESULT[result])}
      />
      {line.shelfRetired && (
        <StatusChip
          tone={heldByShelf(line) ? 'warning' : 'neutral'}
          label={intl.formatMessage({
            id: 'countSheets.review.shelfRetired',
            defaultMessage: 'Shelf retired',
          })}
        />
      )}
      {heldByTolerance(line) && (
        <StatusChip
          tone="warning"
          label={intl.formatMessage({
            id: 'countSheets.review.pastTolerance',
            defaultMessage: 'Past the tolerance',
          })}
        />
      )}
      {refused && !line.moved && !line.shelfRetired && !line.pastTolerance && (
        <StatusChip
          tone="warning"
          label={intl.formatMessage({
            id: 'countSheets.review.refused',
            defaultMessage: 'Refused at Submit',
          })}
        />
      )}
      {line.moved && (
        <Link
          component={RouterLink}
          to={movementsPath({
            variantId: line.variantId,
            locationId: line.locationName === null ? null : line.locationId,
            lotId: line.lotId,
          })}
          state={OFFER_BACK}
          variant="body2"
          aria-label={[words, lineWords(line, hasShelves)].join(SEPARATOR)}
        >
          {words}
        </Link>
      )}
      {line.countedAgain && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intl.formatMessage({
            id: 'countSheets.review.countedAgain',
            defaultMessage: 'Counted again',
          })}
        </Typography>
      )}
    </Stack>
  );
}

/** Why it differs, its note under it, and Change why… at review (R16). */
function Why({ line, hasShelves, onWhy }: RowProps) {
  const intl = useIntl();
  if (!hasWhy(line)) return NO_VALUE;
  const words = intl.formatMessage({
    id: 'countSheets.why.change',
    defaultMessage: 'Change why…',
  });
  return (
    <>
      {reasonDetailLabel(line.why ?? '', intl)}
      {line.whyNote && (
        <Typography
          variant="body2"
          sx={{ color: 'text.secondary', overflowWrap: 'anywhere' }}
        >
          {line.whyNote}
        </Typography>
      )}
      {onWhy && (
        <div>
          <Button
            variant="text"
            size="small"
            sx={{
              ml: -0.5,
              minHeight: { xs: 44, sm: 0 },
              whiteSpace: 'nowrap',
            }}
            onClick={openDialog(() => onWhy(line.id))}
            aria-label={[words, lineWords(line, hasShelves)].join(SEPARATOR)}
          >
            {words}
          </Button>
        </div>
      )}
    </>
  );
}

/** "Corrected −2 each", to that correction in Movements; a dash where none. */
function Correction({ line, hasShelves, sheetId }: RowProps) {
  const intl = useIntl();
  if (!differs(line) || line.difference == null) return NO_VALUE;
  const words = intl.formatMessage(
    {
      id: 'countSheets.record.corrected',
      defaultMessage: 'Corrected {change}',
    },
    { change: signedWords(line.difference, line.unitOfMeasure, intl) },
  );
  return (
    <Link
      component={RouterLink}
      to={movementsPath({
        countSheetId: sheetId,
        variantId: line.variantId,
        locationId: line.locationName === null ? null : line.locationId,
        lotId: line.lotId,
      })}
      state={OFFER_BACK}
      aria-label={[words, lineWords(line, hasShelves)].join(SEPARATOR)}
    >
      {words}
    </Link>
  );
}
