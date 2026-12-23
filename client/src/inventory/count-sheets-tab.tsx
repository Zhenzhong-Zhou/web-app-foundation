import {
  Box,
  Button,
  Link,
  Paper,
  Stack,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { type ReactNode, useState } from 'react';
import { type IntlShape, useIntl } from 'react-intl';
import { Link as RouterLink, useLocation } from 'react-router-dom';

import type { CountSheetListEntry, CountSheetPage } from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { CardLine } from '../components/card-line';
import { EmptyState } from '../components/empty-state';
import { FilterRow, type QuickFilter } from '../components/filter-row';
import { ListError } from '../components/list-error';
import { ListTable } from '../components/list-table';
import { LoadMoreButton } from '../components/load-more-button';
import { NAME_COLUMN } from '../components/name-column';
import { PageHeader } from '../components/page-header';
import { PlaceholderRows } from '../components/placeholder-rows';
import { Reference } from '../components/reference';
import { ShowingLine } from '../components/showing-line';
import { StatusChip } from '../components/status-chip';
import { TableOrCards } from '../components/table-or-cards';
import { RevisionRefusalPage } from '../errors/revision-refusal-page';
import { withQuery } from '../lib/api';
import { formatDate, NO_VALUE, SEPARATOR } from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { useKeysetList } from '../lib/use-keyset-list';
import { oneOf, useListFilters } from '../lib/use-list-filters';
import { type RowReturn, useRowReturn } from '../lib/use-row-return';
import { FINGERTIP_LINK, TOUCH_LABELS } from '../loans/touch';
import { rem } from '../theme/rem';
import { STATUS_TONES } from '../theme/status';
import {
  accuracyOf,
  COUNT_SHEET_STATUS,
  COUNT_SHEETS_PATH,
  countedWords,
} from './count-sheet-words';
import { NewCountSheetDialog } from './new-count-sheet-dialog';
import { PlacePath } from './place-path';
import { PlacesHidden } from './places-hidden';

const PAGE_SIZE = 50;

/** The quick filters as board 2 draws them: one at a time, or none, all. */
const STATUS_FILTERS = ['open', 'submitted', 'cancelled'] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number] | 'all';

const ADDRESS_FILTERS = {
  status: oneOf<StatusFilter>([...STATUS_FILTERS, 'all'], 'all'),
};

/**
 * Inventory's Count sheets (ADR-101, R1, R11): every sheet, the open ones
 * first, as the server sorts them, with a filter by status in the address.
 * How many lines differ shows only once a sheet is submitted, so the list
 * never gives the book away. Cards below 600 px.
 *
 * New count sheet… is for whoever may correct counts, and sees the places
 * it asks for; one quiet line in its place says who can, to anyone else.
 */
export function CountSheetsTab({ tabs }: { tabs: ReactNode }) {
  const intl = useIntl();
  const can = useCan();
  const { key: entry } = useLocation();
  const seesPlaces = can('locations.view');
  const canStart = can('stock.adjust') && seesPlaces;
  const [starting, setStarting] = useState(false);

  const [{ status }, setFilters] = useListFilters(ADDRESS_FILTERS);
  const list = useKeysetList<CountSheetListEntry, CountSheetPage>(
    withQuery('/count-sheets', {
      limit: String(PAGE_SIZE),
      status: status === 'all' ? undefined : status,
    }),
    // The rows shown kept for Back, which reads them again (#473).
    { cursor: 'cursor', keep: entry },
  );
  const { rowReturn } = useRowReturn();
  const rows = list.entries;
  const counts = list.first?.counts ?? null;

  if (list.refused) {
    return <RevisionRefusalPage failure={list.refused} onRetry={list.reload} />;
  }

  const filterLabel = (value: Exclude<StatusFilter, 'all'>) =>
    value === 'open'
      ? intl.formatMessage({
          id: 'countSheets.filter.open',
          defaultMessage: 'Open',
        })
      : intl.formatMessage(COUNT_SHEET_STATUS[value]);
  const quick: QuickFilter[] = STATUS_FILTERS.map((value) => ({
    id: value,
    label: filterLabel(value),
    ...(value === 'open' && counts ? { count: counts.open } : {}),
    pressed: status === value,
    onToggle: () => setFilters({ status: status === value ? 'all' : value }),
  }));

  const words = listWords(intl);
  const newSheet = canStart && (
    <Button onClick={openDialog(() => setStarting(true))}>
      {intl.formatMessage({
        id: 'countSheets.new.open',
        defaultMessage: 'New count sheet…',
      })}
    </Button>
  );

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[]}
        title={intl.formatMessage({
          id: 'layout.nav.inventory',
          defaultMessage: 'Inventory',
        })}
        actions={
          newSheet || (
            <Box sx={{ maxWidth: rem(480) }}>
              <Typography sx={{ color: 'text.secondary' }}>
                {intl.formatMessage({
                  id: 'countSheets.list.whoStarts',
                  defaultMessage:
                    'Whoever may correct counts can start a count sheet.',
                })}
              </Typography>
            </Box>
          )
        }
      />

      {tabs}

      {starting && <NewCountSheetDialog onClose={() => setStarting(false)} />}

      {/* Three buttons, which fit a phone's row, so no Filters sheet. */}
      <FilterRow quick={quick} />

      {!seesPlaces && <PlacesHidden />}

      {list.failed && <ListError error={list.error} onRetry={list.reload} />}

      {!list.failed && (
        <Paper variant="outlined">
          {list.loading || rows?.length ? (
            <TableOrCards
              loading={list.loading}
              table={
                <ListTable
                  label={intl.formatMessage({
                    id: 'inventory.tab.countSheets',
                    defaultMessage: 'Count sheets',
                  })}
                  size="small"
                >
                  <TableHead>
                    <TableRow>
                      <TableCell {...NAME_COLUMN}>{words.number}</TableCell>
                      {seesPlaces && <TableCell>{words.place}</TableCell>}
                      <TableCell>{words.status}</TableCell>
                      <TableCell>{words.counted}</TableCell>
                      <TableCell>{words.differences}</TableCell>
                      <TableCell>{words.started}</TableCell>
                      <TableCell>{words.submitted}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {list.loading && (
                      <PlaceholderRows columns={seesPlaces ? 7 : 6} />
                    )}
                    {rows?.map((row) => (
                      <TableRow key={row.id} hover {...rowReturn(row.id)}>
                        <TableCell>
                          <NumberLink row={row} />
                        </TableCell>
                        {seesPlaces && (
                          <TableCell>
                            <PlacePath place={row} />
                          </TableCell>
                        )}
                        <TableCell>
                          <SheetStatus row={row} />
                        </TableCell>
                        <TableCell>{countedWords(row, intl)}</TableCell>
                        <TableCell>
                          <Differences row={row} />
                        </TableCell>
                        <TableCell>
                          {whenAndWho(row.startedAt, row.startedByName)}
                        </TableCell>
                        <TableCell>
                          {whenAndWho(row.submittedAt, row.submittedByName)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </ListTable>
              }
              cards={
                <Stack component="ul" sx={{ m: 0, p: 0 }}>
                  {rows?.map((row) => (
                    <SheetCard
                      key={row.id}
                      row={row}
                      seesPlaces={seesPlaces}
                      back={rowReturn(row.id)}
                      words={words}
                    />
                  ))}
                </Stack>
              }
            />
          ) : status !== 'all' ? (
            // No results: the filter that emptied it, and one button that
            // clears it (the design language's five states, #582).
            <EmptyState
              action={
                <Button
                  variant="text"
                  onClick={() => setFilters({ status: 'all' })}
                >
                  {intl.formatMessage({
                    id: 'supplierReturns.list.clear',
                    defaultMessage: 'Clear filters',
                  })}
                </Button>
              }
            >
              {intl.formatMessage(
                {
                  id: 'countSheets.list.noneMatch',
                  defaultMessage: 'No count sheets match: {filters}.',
                },
                { filters: filterLabel(status) },
              )}
            </EmptyState>
          ) : (
            // First use: what a sheet is for, and where to start; the line
            // above says who can, to a role that cannot.
            <EmptyState action={newSheet || undefined}>
              {intl.formatMessage({
                id: 'countSheets.list.empty',
                defaultMessage:
                  'No count sheets yet. A count sheet lists what a place holds, so every difference is corrected in one go.',
              })}
            </EmptyState>
          )}
        </Paper>
      )}

      {/* A failed next page keeps the rows above, with Try again (#544). */}
      {!list.failed && rows && (
        <LoadMoreButton
          hasMore={list.hasMore}
          loading={list.loadingMore}
          failed={!!list.error}
          pageSize={PAGE_SIZE}
          onLoadMore={list.loadMore}
          before={
            rows.length > 0 && (
              <ShowingLine
                shown={rows.length}
                total={counts?.[status]}
                more={list.hasMore}
                of="sheet"
              />
            )
          }
        />
      )}
    </Stack>
  );
}

function listWords(intl: IntlShape) {
  return {
    number: intl.formatMessage({
      id: 'invoices.number',
      defaultMessage: 'Number',
    }),
    place: intl.formatMessage({
      id: 'countSheets.list.place',
      defaultMessage: 'Place',
    }),
    status: intl.formatMessage({
      id: 'common.status',
      defaultMessage: 'Status',
    }),
    counted: intl.formatMessage({
      id: 'countSheets.list.counted',
      defaultMessage: 'Counted',
    }),
    differences: intl.formatMessage({
      id: 'countSheets.list.differences',
      defaultMessage: 'Differences',
    }),
    started: intl.formatMessage({
      id: 'countSheets.list.started',
      defaultMessage: 'Started',
    }),
    submitted: intl.formatMessage({
      id: 'countSheets.list.submitted',
      defaultMessage: 'Submitted',
    }),
  };
}

/** The sheet's number, which opens its page. */
function NumberLink({
  row,
  underline,
}: {
  row: CountSheetListEntry;
  /** On a card, a link seen without its colour. */
  underline?: 'always';
}) {
  return (
    <Link
      component={RouterLink}
      to={`${COUNT_SHEETS_PATH}/${row.id}`}
      underline={underline}
      sx={FINGERTIP_LINK}
    >
      <Reference>{row.number}</Reference>
    </Link>
  );
}

function SheetStatus({ row }: { row: CountSheetListEntry }) {
  const intl = useIntl();
  return (
    <StatusChip
      tone={STATUS_TONES.countSheet[row.status]}
      label={intl.formatMessage(COUNT_SHEET_STATUS[row.status])}
    />
  );
}

/** A day, and who: "18 Dec 2026 · R. Chen"; a dash where it has not come. */
function whenAndWho(at: string | null, name: string | null) {
  if (!at) return NO_VALUE;
  return (
    <>
      <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
        {formatDate(at)}
        {name && SEPARATOR}
      </Box>
      <span translate="no">{name}</span>
    </>
  );
}

/**
 * How many lines differ and how accurate the stock was, once submitted;
 * until then, that it shows later, never a figure. None for a sheet
 * cancelled, or submitted with nothing counted.
 */
function Differences({ row }: { row: CountSheetListEntry }) {
  const intl = useIntl();
  if (row.status === 'counting' || row.status === 'to_review') {
    return (
      <Box component="span" sx={{ color: 'text.secondary' }}>
        {intl.formatMessage({
          id: 'countSheets.list.onceSubmitted',
          defaultMessage: 'Shown once submitted',
        })}
      </Box>
    );
  }
  if (row.differences === null) return NO_VALUE;
  const { countedCount, differences } = row;
  const accuracy = accuracyOf({ countedCount, differences }, intl);
  if (accuracy === null) return NO_VALUE;
  return intl.formatMessage(
    {
      id: 'countSheets.list.differ',
      defaultMessage:
        '{count, plural, =0 {No line differs} one {# line differs} other {# lines differ}} · Accuracy {accuracy}',
    },
    { count: differences, accuracy },
  );
}

/** A sheet as a card below 600 px (board 2's ①). */
function SheetCard({
  row,
  seesPlaces,
  back,
  words,
}: {
  row: CountSheetListEntry;
  seesPlaces: boolean;
  /** Its way back from a link followed in it (useRowReturn). */
  back: RowReturn;
  words: ReturnType<typeof listWords>;
}) {
  const intl = useIntl();
  return (
    <Box
      component="li"
      {...back}
      sx={{
        listStyle: 'none',
        p: 2,
        '& + &': { borderTop: 1, borderColor: 'divider' },
      }}
    >
      <Stack spacing={1} sx={TOUCH_LABELS}>
        <Stack
          direction="row"
          useFlexGap
          sx={{
            flexWrap: 'wrap',
            gap: 1,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <NumberLink row={row} underline="always" />
          <SheetStatus row={row} />
        </Stack>
        {seesPlaces && <PlacePath place={row} />}
        <CardLine label={words.counted}>{countedWords(row, intl)}</CardLine>
        {row.status === 'submitted' && (
          <CardLine label={words.differences}>
            <Differences row={row} />
          </CardLine>
        )}
      </Stack>
    </Box>
  );
}
