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
import { defineMessages, type IntlShape, useIntl } from 'react-intl';
import { Link as RouterLink, useLocation } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type {
  BorrowedRecordCounts,
  BorrowedRecordPage,
  BorrowedRecordSummary,
} from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { CardLine } from '../components/card-line';
import { EmptyState } from '../components/empty-state';
import { ExportButton } from '../components/export-button';
import type { QuickFilter } from '../components/filter-row';
import { ListError } from '../components/list-error';
import { ListTable } from '../components/list-table';
import { LoadMoreButton } from '../components/load-more-button';
import { NAME_COLUMN } from '../components/name-column';
import { NUMBER_COLUMN } from '../components/number-column';
import { PageHeader } from '../components/page-header';
import { PlaceholderRows } from '../components/placeholder-rows';
import { QuickAndDaysFilters } from '../components/quick-and-days-filters';
import { Reference } from '../components/reference';
import { ShowingLine } from '../components/showing-line';
import { StatusChip } from '../components/status-chip';
import { TableOrCards } from '../components/table-or-cards';
import { RevisionRefusalPage } from '../errors/revision-refusal-page';
import { rangeWords } from '../inventory/when-words';
import { NAV_LABELS } from '../layout/navigation';
import { withQuery } from '../lib/api';
import { displayQuantity, formatDay, NO_VALUE, SEPARATOR } from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { useKeysetList } from '../lib/use-keyset-list';
import {
  day,
  dayRangeProps,
  id,
  oneOf,
  useAddressWrite,
  useListFilters,
} from '../lib/use-list-filters';
import { useListSearch } from '../lib/use-list-search';
import { type RowReturn, useRowReturn } from '../lib/use-row-return';
import { displayWithUnit } from '../products/units';
import { STATUS_TONES } from '../theme/status';
import { LateChip, Moved } from './late';
import { usePartnerName } from './partner-filter';
import { RecordBorrowedDialog } from './record-borrowed-dialog';
import { FINGERTIP_LINK, TOUCH_LABELS } from './touch';
import {
  borrowedPurposeWord,
  borrowedStatusWord,
  recordBorrowedWord,
} from './words';

const PAGE_SIZE = 25;

/** Where Record borrowed goods… would be, to a role without stock.move (#851). */
const NO_RECORD = defineMessages({
  ask: {
    id: 'loans.noRecordBorrowed.ask',
    defaultMessage:
      'Your role does not include recording borrowed goods. To do more, ask {names}.',
  },
  none: {
    id: 'loans.noRecordBorrowed.none',
    defaultMessage: 'Your role does not include recording borrowed goods.',
  },
});

/**
 * The quick filters (ADR-099, R7, R8), as Lent's: All the default; Late
 * and Due to give back within 7 days the day's, the rest a status each.
 */
const BORROWED_FILTERS = [
  'all',
  'late',
  'soon',
  'borrowed',
  'closed',
  'cancelled',
] as const;
type BorrowedFilter = (typeof BORROWED_FILTERS)[number];

/**
 * The Borrowed tab's state in the address (ADR-091): the quick filter as
 * `status`, Home's tile opening `?tab=borrowed&status=borrowed` and its
 * late line `?tab=borrowed&status=late`; the days recorded, `from` and
 * `to`, in the organization's days (ADR-072); and the partner borrowed
 * from, `partnerId`, which a partner's page's See all sets (S22a).
 */
const ADDRESS_FILTERS = {
  status: oneOf(BORROWED_FILTERS, 'all'),
  from: day,
  to: day,
  partnerId: id,
};

function queryOf(filter: BorrowedFilter) {
  if (filter === 'late' || filter === 'soon') return { due: filter };
  return { status: filter === 'all' ? undefined : filter };
}

/**
 * Lent and borrowed, Borrowed (ADR-099, R7, R8): another party's goods
 * kept here, outside stock, the longest late to give back first, as the
 * server sorts them. Its quick filters each with the records it counts, a
 * search over the number, the owner, an item, a line's words and its lot
 * or serial, the days recorded, Export, and how many it shows. Cards
 * below 600 px, the filters behind one button there (#481). Record
 * borrowed goods… in its header and its empty state, for whoever moves
 * stock; whom to ask in its place for a role without that right.
 *
 * Parallel to LentTab, kept so (review 52): their columns, filters, words and
 * permissions differ. Extracted with the loans' other copies, filed for branch
 * 4.
 */
export function BorrowedTab({ tabs }: { tabs: ReactNode }) {
  const intl = useIntl();
  const { key: entry } = useLocation();
  const canRecord = useCan()('stock.move');
  const [recording, setRecording] = useState(false);

  const [filters, setFilters] = useListFilters(ADDRESS_FILTERS);
  const writeAddress = useAddressWrite();
  const { text, setText, search } = useListSearch();
  const range = dayRangeProps(filters, setFilters, { from: 'from', to: 'to' });
  const filter = filters.status;
  const { partnerId } = filters;

  const query = {
    ...queryOf(filter),
    from: filters.from,
    to: filters.to,
    partnerId: partnerId || undefined,
    search: search || undefined,
  };
  const list = useKeysetList<BorrowedRecordSummary, BorrowedRecordPage>(
    withQuery('/borrowed-records', { limit: String(PAGE_SIZE), ...query }),
    // The rows shown kept for Back, which reads them again (#473).
    { cursor: 'cursor', keep: entry },
  );
  const { rowReturn } = useRowReturn();
  const rows = list.entries;
  const counts = list.first?.counts ?? null;
  // Its chip's words, the partner named once a row or its read does.
  const partnerName = usePartnerName(partnerId, rows);
  const lender =
    partnerId &&
    intl.formatMessage(
      { id: 'loans.list.fromChip', defaultMessage: 'From: {partner}' },
      { partner: partnerName ?? '…' },
    );

  const days =
    filters.from || filters.to ? rangeWords(range.value, intl) : null;
  const anyFilter = filter !== 'all' || !!days || !!search || !!lender;
  const showAll = () => {
    setText('');
    writeAddress({
      status: null,
      from: null,
      to: null,
      partnerId: null,
      search: null,
    });
  };

  if (list.refused) {
    return <RevisionRefusalPage failure={list.refused} onRetry={list.reload} />;
  }

  const label = (value: BorrowedFilter) => borrowedFilterWord(value, intl);
  const quick: QuickFilter[] = BORROWED_FILTERS.map((value) => ({
    id: value,
    label: label(value),
    ...(counts
      ? {
          count: counts[value as keyof BorrowedRecordCounts],
          of: 'record' as const,
        }
      : {}),
    pressed: filter === value,
    onToggle: () => setFilters({ status: value }),
  }));

  const filtersOn = [
    lender,
    filter !== 'all' && label(filter),
    days,
    search &&
      intl.formatMessage(
        { id: 'supplierReturns.list.searched', defaultMessage: '“{text}”' },
        { text: search },
      ),
  ].filter((name): name is string => !!name);

  const words = borrowedWords(intl);

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[]}
        title={intl.formatMessage(NAV_LABELS.lentAndBorrowed)}
        subtitle={intl.formatMessage({
          id: 'loans.borrowed.intro',
          defaultMessage:
            'Another party’s goods kept here, never in your stock, and when each is to be given back, the longest late first.',
        })}
        actions={
          <>
            <ExportButton path={withQuery('/borrowed-records/export', query)} />
            {/* Its one way in (ADR-099's table; v1's fifth board). */}
            {canRecord && (
              <Button onClick={openDialog(() => setRecording(true))}>
                {recordBorrowedWord()}
              </Button>
            )}
          </>
        }
      />

      {tabs}

      <QuickAndDaysFilters
        search={{ value: text, onChange: setText }}
        quick={quick}
        chosen={
          filter === 'all'
            ? null
            : {
                label: label(filter),
                onRemove: () => setFilters({ status: 'all' }),
              }
        }
        days={{
          id: 'borrowed-recorded',
          label: words.recorded,
          ...range,
          chip:
            days &&
            intl.formatMessage(
              {
                id: 'loans.list.recordedChip',
                defaultMessage: 'Recorded: {days}',
              },
              { days },
            ),
        }}
        narrowed={[
          !!lender && {
            id: 'partner',
            label: lender,
            onRemove: () => setFilters({ partnerId: '' }),
          },
        ]}
        onClear={() => writeAddress({ status: null, from: null, to: null })}
      />

      {list.failed && <ListError error={list.error} onRetry={list.reload} />}

      {!list.failed && (
        <Paper variant="outlined">
          {list.loading || rows?.length ? (
            <TableOrCards
              loading={list.loading}
              table={
                <ListTable
                  label={intl.formatMessage({
                    id: 'loans.borrowed.label',
                    defaultMessage: 'Borrowed records',
                  })}
                  size="small"
                >
                  <TableHead>
                    <TableRow>
                      <TableCell {...NAME_COLUMN}>{words.number}</TableCell>
                      <TableCell>{words.from}</TableCell>
                      <TableCell>{words.why}</TableCell>
                      <TableCell {...NUMBER_COLUMN}>{words.still}</TableCell>
                      <TableCell>{words.giveBackBy}</TableCell>
                      <TableCell>{words.status}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {list.loading && <PlaceholderRows columns={6} />}
                    {rows?.map((row) => (
                      <TableRow key={row.id} hover {...rowReturn(row.id)}>
                        <TableCell>
                          <NumberLink row={row} />
                        </TableCell>
                        <TableCell>{row.partnerName}</TableCell>
                        <TableCell>
                          {borrowedPurposeWord(row.purpose)}
                        </TableCell>
                        <TableCell {...NUMBER_COLUMN}>
                          <StillHere row={row} />
                        </TableCell>
                        <TableCell>
                          <GiveBackBy row={row} />
                        </TableCell>
                        <TableCell>
                          <BorrowedStatus row={row} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </ListTable>
              }
              cards={
                <Stack component="ul" sx={{ m: 0, p: 0 }}>
                  {rows?.map((row) => (
                    <BorrowedCard
                      key={row.id}
                      row={row}
                      back={rowReturn(row.id)}
                      words={words}
                    />
                  ))}
                </Stack>
              }
            />
          ) : anyFilter ? (
            <EmptyState
              action={
                <Button variant="text" onClick={showAll}>
                  {intl.formatMessage({
                    id: 'supplierReturns.list.clear',
                    defaultMessage: 'Clear filters',
                  })}
                </Button>
              }
            >
              {intl.formatMessage(
                {
                  id: 'loans.borrowed.noneMatch',
                  defaultMessage: 'No borrowed records match: {filters}.',
                },
                { filters: intl.formatList(filtersOn) },
              )}
            </EmptyState>
          ) : (
            // First use: what the tab is for, and Record borrowed goods…,
            // or whom to ask for it.
            <EmptyState
              learnMore={{ guide: 'loans', section: 'borrowed' }}
              action={
                canRecord ? (
                  <Button onClick={openDialog(() => setRecording(true))}>
                    {recordBorrowedWord()}
                  </Button>
                ) : (
                  <WhomToAskRead {...NO_RECORD} />
                )
              }
            >
              {intl.formatMessage({
                id: 'loans.borrowed.empty',
                defaultMessage:
                  'Nothing is borrowed yet. When another party’s goods are kept here, record them, so a count never takes them for yours, and you will see when they are to go back.',
              })}
            </EmptyState>
          )}
        </Paper>
      )}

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
                total={counts?.[filter]}
                more={list.hasMore}
                of="record"
              />
            )
          }
        />
      )}

      {recording && (
        <RecordBorrowedDialog onClose={() => setRecording(false)} />
      )}
    </Stack>
  );
}

function borrowedFilterWord(value: BorrowedFilter, intl: IntlShape): string {
  switch (value) {
    case 'all':
      return intl.formatMessage({
        id: 'invoices.filter.all',
        defaultMessage: 'All',
      });
    case 'late':
      return intl.formatMessage({
        id: 'loans.filter.late',
        defaultMessage: 'Late',
      });
    case 'soon':
      return intl.formatMessage({
        id: 'loans.filter.giveBackSoon',
        defaultMessage: 'Due to give back within 7 days',
      });
    default:
      return borrowedStatusWord(value);
  }
}

function borrowedWords(intl: IntlShape) {
  return {
    number: intl.formatMessage({
      id: 'invoices.number',
      defaultMessage: 'Number',
    }),
    from: intl.formatMessage({ id: 'loans.from', defaultMessage: 'From' }),
    why: intl.formatMessage({ id: 'loans.why', defaultMessage: 'Why' }),
    still: intl.formatMessage({
      id: 'loans.stillHere',
      defaultMessage: 'Still here',
    }),
    giveBackBy: intl.formatMessage({
      id: 'loans.giveBackBy',
      defaultMessage: 'Give back by',
    }),
    status: intl.formatMessage({
      id: 'common.status',
      defaultMessage: 'Status',
    }),
    recorded: intl.formatMessage({
      id: 'loans.list.recorded',
      defaultMessage: 'Recorded',
    }),
  };
}

function NumberLink({
  row,
  underline,
}: {
  row: BorrowedRecordSummary;
  underline?: 'always';
}) {
  return (
    <Link
      component={RouterLink}
      to={`/borrowed-records/${row.id}`}
      underline={underline}
      sx={FINGERTIP_LINK}
    >
      {/* Kept whole, beside the holder's name on a card (K3). */}
      <Reference>{row.number}</Reference>
    </Link>
  );
}

/** The day to give back, how late, and how often it moved (E8; S19a). */
function GiveBackBy({ row }: { row: BorrowedRecordSummary }) {
  return (
    <>
      {formatDay(row.giveBackBy)}
      <LateChip days={row.daysLate} />
      <Moved times={row.dayMoves} />
    </>
  );
}

/**
 * How many are still here, a figure for each unit, a line of words with
 * none, and how many lines; closed or cancelled, none.
 */
function StillHere({ row }: { row: BorrowedRecordSummary }) {
  const intl = useIntl();
  if (row.status !== 'borrowed') return NO_VALUE;
  const quantities = intl.formatList(
    row.quantities.map((each) =>
      each.unitOfMeasure
        ? displayWithUnit(each.stillHere, each.unitOfMeasure, intl)
        : displayQuantity(each.stillHere),
    ),
  );
  return intl.formatMessage(
    {
      id: 'loans.list.stillHere',
      defaultMessage: '{quantities}{items, plural, =1 {} other {, # items}}',
    },
    { quantities, items: row.lineCount },
  );
}

function BorrowedStatus({ row }: { row: BorrowedRecordSummary }) {
  return (
    <StatusChip
      tone={STATUS_TONES.borrowedRecord[row.status]}
      label={borrowedStatusWord(row.status)}
    />
  );
}

/**
 * A record as a card below 600 px: its number and whom it is from, its
 * status and why, how many are still here and the day to give back. A
 * partner's page lists its records by it too (S22a).
 */
export function BorrowedCard({
  row,
  back,
  words,
}: {
  row: BorrowedRecordSummary;
  back: RowReturn;
  /** The tab's words, read once for its rows; else its own. */
  words?: ReturnType<typeof borrowedWords>;
}) {
  const intl = useIntl();
  const shown = words ?? borrowedWords(intl);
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
        <Typography sx={{ overflowWrap: 'anywhere' }}>
          <NumberLink row={row} underline="always" />
          {SEPARATOR}
          {row.partnerName}
        </Typography>
        <Box>
          <BorrowedStatus row={row} />
        </Box>
        <CardLine label={shown.why}>
          {borrowedPurposeWord(row.purpose)}
        </CardLine>
        <CardLine label={shown.still}>
          <StillHere row={row} />
        </CardLine>
        <CardLine label={shown.giveBackBy}>
          <GiveBackBy row={row} />
        </CardLine>
      </Stack>
    </Box>
  );
}
