import {
  Box,
  Link,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { type KeyboardEvent, memo, type ReactNode } from 'react';
import { type IntlShape, useIntl } from 'react-intl';

import type { CountSheetDetail, CountSheetLine } from '../api/types.gen';
import { CardLine } from '../components/card-line';
import { ExpiryChip } from '../components/expiry-chip';
import { LotLink } from '../components/lot-link';
import { Reference } from '../components/reference';
import { TableOrCards } from '../components/table-or-cards';
import {
  displayQuantity,
  fieldQuantity,
  NO_VALUE,
  SEPARATOR,
} from '../lib/format';
import { TOUCH_LABELS } from '../loans/touch';
import { unitLabel } from '../products/units';
import { rem } from '../theme/rem';
import { savedWords } from './count-sheet-words';
import { PlacePath } from './place-path';
import { placeName } from './stock-places';
import { type CountDraft, countFieldId, mayBeTyped } from './use-line-counts';

interface LineProps {
  line: CountSheetLine;
  /** A field; else its count as text. */
  typed: boolean;
  /** The place has shelves: which one this line is on. */
  hasShelves: boolean;
  /** A role that only sees stock reads the counts greyed. */
  disabled: boolean;
  draft: CountDraft | undefined;
  onType: (lineId: string, text: string) => void;
  onLeave: (line: CountSheetLine) => void;
  onReload: () => Promise<void>;
}

/** Lines of one shelf, in the sheet's own order. */
interface Shelf {
  id: string;
  lines: CountSheetLine[];
}

/**
 * A count sheet's lines (ADR-101, R3; board 2's ②, board 3's ①): those to
 * count, grouped by shelf where the place has shelves, then, after a Count
 * again, the others as text, since their counts stay (J4). A table from
 * 600 px, a card for each line below it.
 */
export function CountLines({
  sheet,
  lines,
  hasShelves,
  disabled,
  drafts,
  onType,
  onLeave,
  onReload,
}: {
  sheet: CountSheetDetail;
  lines: CountSheetLine[];
  hasShelves: boolean;
  disabled: boolean;
  drafts: Record<string, CountDraft>;
  onType: LineProps['onType'];
  onLeave: LineProps['onLeave'];
  onReload: LineProps['onReload'];
}) {
  const intl = useIntl();
  const toType = lines.filter((line) => mayBeTyped(sheet, line));
  const others = lines.filter((line) => !mayBeTyped(sheet, line));
  const rest = toType.length > 0 && others.length > 0 && (
    <RestLine lines={others} />
  );
  const label = intl.formatMessage({
    id: 'countSheets.lines',
    defaultMessage: 'Lines to count',
  });
  const propsOf = (line: CountSheetLine): LineProps => ({
    line,
    typed: mayBeTyped(sheet, line),
    hasShelves,
    disabled,
    draft: drafts[line.id],
    onType,
    onLeave,
    onReload,
  });
  const columns = hasShelves ? 7 : 6;

  const bodies = (some: CountSheetLine[]) =>
    byShelf(some).map((shelf) => (
      <TableBody
        key={shelf.id}
        // Each shelf's lines set apart from the next's.
        sx={{ '& + &': { borderTop: 2, borderColor: 'divider' } }}
      >
        {shelf.lines.map((line) => (
          <LineRow key={line.id} {...propsOf(line)} />
        ))}
      </TableBody>
    ));
  const cards = (some: CountSheetLine[]) =>
    byShelf(some).map((shelf) => (
      <Stack key={shelf.id} spacing={1}>
        {hasShelves && (
          <Box sx={{ fontWeight: 600 }}>
            <PlacePath place={shelf.lines[0]} />
          </Box>
        )}
        <Stack component="ul" spacing={1.5} sx={{ m: 0, p: 0 }}>
          {shelf.lines.map((line) => (
            <LineCard key={line.id} {...propsOf(line)} />
          ))}
        </Stack>
      </Stack>
    ));

  return (
    <TableOrCards
      loading={false}
      table={
        <Paper variant="outlined">
          <TableContainer>
            <Table size="small" aria-label={label}>
              <TableHead>
                <TableRow>
                  {hasShelves && (
                    <TableCell>
                      {intl.formatMessage({
                        id: 'orders.ship.shelf',
                        defaultMessage: 'Shelf',
                      })}
                    </TableCell>
                  )}
                  <TableCell>
                    {intl.formatMessage({
                      id: 'inventory.item',
                      defaultMessage: 'Item',
                    })}
                  </TableCell>
                  <TableCell>{lotLabel(intl)}</TableCell>
                  <TableCell>{expiresLabel(intl)}</TableCell>
                  <TableCell>
                    {intl.formatMessage({
                      id: 'products.unit',
                      defaultMessage: 'Unit',
                    })}
                  </TableCell>
                  <TableCell>
                    {intl.formatMessage({
                      id: 'countSheets.quantityCounted',
                      defaultMessage: 'Counted',
                    })}
                  </TableCell>
                  <TableCell>
                    {intl.formatMessage({
                      id: 'common.status',
                      defaultMessage: 'Status',
                    })}
                  </TableCell>
                </TableRow>
              </TableHead>
              {bodies(toType)}
              {rest && (
                <TableBody>
                  <TableRow>
                    <TableCell colSpan={columns}>{rest}</TableCell>
                  </TableRow>
                </TableBody>
              )}
              {bodies(others)}
            </Table>
          </TableContainer>
        </Paper>
      }
      cards={
        <Stack role="group" aria-label={label} spacing={2} sx={TOUCH_LABELS}>
          {cards(toType)}
          {rest}
          {cards(others)}
        </Stack>
      }
    />
  );
}

function byShelf(lines: CountSheetLine[]): Shelf[] {
  const shelves = new Map<string, CountSheetLine[]>();
  for (const line of lines) {
    const own = shelves.get(line.locationId);
    if (own) own.push(line);
    else shelves.set(line.locationId, [line]);
  }
  return [...shelves].map(([id, own]) => ({ id, lines: own }));
}

function lotLabel(intl: IntlShape): string {
  return intl.formatMessage({ id: 'inventory.lot', defaultMessage: 'Lot' });
}

function expiresLabel(intl: IntlShape): string {
  return intl.formatMessage({
    id: 'inventory.lot.expires',
    defaultMessage: 'Expires',
  });
}

/** Before the lines a Count again did not send back. */
function RestLine({ lines }: { lines: CountSheetLine[] }) {
  const intl = useIntl();
  const saved = lines.filter((line) => line.countedQuantity !== null).length;
  return (
    <Typography sx={{ color: 'text.secondary' }}>
      {intl.formatMessage(
        {
          id: 'countSheets.rest',
          defaultMessage:
            '{count, plural, one {The other line does not need counting again} other {The other # lines do not need counting again}}: {saved} saved, {notCounted} not counted.',
        },
        {
          count: lines.length,
          saved,
          notCounted: lines.length - saved,
        },
      )}
    </Typography>
  );
}

const LineRow = memo(function LineRow(props: LineProps) {
  const { line, hasShelves } = props;
  const intl = useIntl();
  return (
    <TableRow>
      {hasShelves && (
        <TableCell>
          <PlacePath place={line} />
        </TableCell>
      )}
      <TableCell>
        <Item line={line} />
      </TableCell>
      <TableCell>
        <Lot line={line} />
      </TableCell>
      <TableCell>
        <Expiry line={line} />
      </TableCell>
      <TableCell>{unitLabel(line.unitOfMeasure, intl)}</TableCell>
      <TableCell sx={{ minWidth: rem(180) }}>
        {props.typed ? (
          <CountField {...props} />
        ) : line.countedQuantity === null ? (
          NO_VALUE
        ) : (
          displayQuantity(line.countedQuantity)
        )}
      </TableCell>
      <TableCell sx={{ minWidth: rem(160) }}>
        <LineStatus {...props} />
      </TableCell>
    </TableRow>
  );
});

const LineCard = memo(function LineCard(props: LineProps) {
  const { line, typed } = props;
  const intl = useIntl();
  return (
    <Paper
      component="li"
      variant="outlined"
      sx={{
        listStyle: 'none',
        p: 2,
        // A field that takes focus stops clear of the pinned button.
        '& input': { scrollMarginBottom: rem(96) },
      }}
    >
      <Stack spacing={1}>
        <Item line={line} />
        <CardLine label={lotLabel(intl)}>
          <Lot line={line} />
        </CardLine>
        {line.lotId && (
          <CardLine label={expiresLabel(intl)}>
            <Expiry line={line} />
          </CardLine>
        )}
        {typed ? (
          <Box sx={{ pt: 1 }}>
            <CountField {...props} labelled />
          </Box>
        ) : (
          <CardLine label={fieldLabel(line, intl)}>
            {line.countedQuantity === null
              ? NO_VALUE
              : displayQuantity(line.countedQuantity)}
          </CardLine>
        )}
        <LineStatus {...props} />
      </Stack>
    </Paper>
  );
});

function Item({ line }: { line: CountSheetLine }) {
  return (
    <div>
      <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
        {line.description}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        <Reference>{line.sku}</Reference>
      </Typography>
    </div>
  );
}

function Lot({ line }: { line: CountSheetLine }) {
  const intl = useIntl();
  return line.lotId && line.lotCode ? (
    <LotLink id={line.lotId} code={line.lotCode} />
  ) : (
    intl.formatMessage({ id: 'loans.noLots', defaultMessage: 'No lots' })
  );
}

function Expiry({ line }: { line: CountSheetLine }) {
  return line.lotId ? (
    <ExpiryChip expiresAt={line.expiresAt} expiry={line.expiry} />
  ) : (
    NO_VALUE
  );
}

/** "Counted (each)": what a card's field, or its count as text, is. */
function fieldLabel(line: CountSheetLine, intl: IntlShape): string {
  return intl.formatMessage(
    {
      id: 'countSheets.count.label',
      defaultMessage: 'Counted ({unit})',
    },
    { unit: unitLabel(line.unitOfMeasure, intl) },
  );
}

/**
 * One line's count, saved as the field is left or Enter is pressed. What
 * was typed stays while it is not saved, with why under it.
 */
function CountField({
  line,
  hasShelves,
  disabled,
  draft,
  labelled = false,
  onType,
  onLeave,
  onReload,
}: LineProps & {
  /** Its label drawn, on a card, which has no column's head. */
  labelled?: boolean;
}) {
  const intl = useIntl();
  const label = fieldLabel(line, intl);
  const id = countFieldId(line.id);
  // Named by its item, lot and shelf, since every line has one.
  const name = [
    label,
    line.sku,
    line.lotCode,
    hasShelves ? placeName(line) : null,
  ]
    .filter((part) => part !== null)
    .join(SEPARATOR);

  let why: ReactNode = draft?.message;
  if (draft?.state === 'refused') {
    const again = (words: string, press: () => void) => (
      <Link
        key="again"
        component="button"
        type="button"
        variant="body2"
        underline="always"
        aria-label={[words, name].join(SEPARATOR)}
        onClick={press}
        sx={{ verticalAlign: 'baseline' }}
      >
        {words}
      </Link>
    );
    why = (
      <>
        <div>{draft.message}</div>
        <div>
          {draft.stale
            ? intl.formatMessage(
                {
                  id: 'countSheets.count.stale',
                  defaultMessage: 'Not saved. {reload}',
                },
                {
                  reload: again(
                    intl.formatMessage({
                      id: 'countSheets.count.reload',
                      defaultMessage: 'Show the sheet as it is now.',
                    }),
                    () => void onReload(),
                  ),
                },
              )
            : intl.formatMessage(
                {
                  id: 'countSheets.count.notSaved',
                  defaultMessage: 'Not saved. {retry}',
                },
                {
                  retry: again(
                    intl.formatMessage({
                      id: 'countSheets.count.retry',
                      defaultMessage: 'Try again.',
                    }),
                    () => {
                      // The button goes as it saves: focus on the field.
                      document.getElementById(id)?.focus();
                      onLeave(line);
                    },
                  ),
                },
              )}
        </div>
      </>
    );
  }

  return (
    <TextField
      id={id}
      size={labelled ? undefined : 'small'}
      fullWidth
      label={labelled ? label : undefined}
      disabled={disabled}
      value={
        draft?.text ??
        (line.countedQuantity === null
          ? ''
          : fieldQuantity(line.countedQuantity))
      }
      onChange={(event) => onType(line.id, event.target.value)}
      onBlur={() => onLeave(line)}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === 'Enter') onLeave(line);
      }}
      error={draft?.state === 'invalid' || draft?.state === 'refused'}
      helperText={why}
      slotProps={{
        htmlInput: {
          inputMode: 'decimal',
          autoComplete: 'off',
          'aria-label': name,
        },
        formHelperText: { component: 'div' },
      }}
    />
  );
}

/** Saved and when, by whom; or Not counted, or to be counted again. */
function LineStatus({ line, typed, draft }: LineProps) {
  const intl = useIntl();
  const failed = draft?.state === 'invalid' || draft?.state === 'refused';
  const words = failed
    ? intl.formatMessage({
        id: 'countSheets.line.notSaved',
        defaultMessage: 'Not saved',
      })
    : draft?.state === 'saving'
      ? intl.formatMessage({ id: 'common.saving', defaultMessage: 'Saving…' })
      : typed && line.countedAgain && line.countedQuantity === null
        ? intl.formatMessage({
            id: 'countSheets.line.countAgain',
            defaultMessage: 'Count again',
          })
        : savedWords(line, intl);
  return (
    <Typography
      variant="body2"
      sx={{ color: failed ? 'error.main' : 'text.secondary' }}
    >
      {words}
      {!draft && line.countedByName && (
        <>
          {SEPARATOR}
          <span translate="no">{line.countedByName}</span>
        </>
      )}
    </Typography>
  );
}
