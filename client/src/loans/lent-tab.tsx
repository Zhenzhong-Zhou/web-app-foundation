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
  LentRecordCounts,
  LentRecordPage,
  LentRecordSummary,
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
import { formatDay, NO_VALUE, SEPARATOR } from '../lib/format';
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
import { LendDialog } from './lend-dialog';
import { usePartnerName } from './partner-filter';
import { FINGERTIP_LINK, TOUCH_LABELS } from './touch';
import { ValueLentTotal } from './value-lent';
import { lendWord, lentPurposeWord, lentStatusWord } from './words';

const PAGE_SIZE = 25;

/**
 * The quick filters, as the fourth board of v1 draws them (ADR-099, R6,
 * R8), All the default; Late and Due back within 7 days are the day's,
 * the rest a status each. One is chosen at a time.
 */
const LENT_FILTERS = [
  'all',
  'late',
  'soon',
  'to_hand_over',
  'lent',
  'closed',
  'cancelled',
] as const;
type LentFilter = (typeof LENT_FILTERS)[number];

/** Each quick filter's count, as the first page sends them. */
const COUNT_OF: Record<LentFilter, keyof LentRecordCounts> = {
  all: 'all',
  late: 'late',
  soon: 'soon',
  to_hand_over: 'toHandOver',
  lent: 'lent',
  closed: 'closed',
  cancelled: 'cancelled',
};

/**
 * The Lent tab's state in the address (ADR-091): the quick filter as
 * `status`, Home's tile opening `?status=lent` and its late line
 * `?status=late`; the days raised, `from` and `to`, both included, in the
 * organization's days (ADR-072); and the partner who holds the goods,
 * `partnerId`, which a partner's page's See all sets (S22a). The search is
 * useListSearch's.
 */
const ADDRESS_FILTERS = {
  status: oneOf(LENT_FILTERS, 'all'),
  from: day,
  to: day,
  partnerId: id,
};

/** Where Lend… would be, to a role without stock.move (#851). */
const NO_LEND = defineMessages({
  ask: {
    id: 'loans.noLendList.ask',
    defaultMessage:
      'Your role does not include lending goods. To do more, ask {names}.',
  },
  none: {
    id: 'loans.noLendList.none',
    defaultMessage: 'Your role does not include lending goods.',
  },
});

/** The server's two filters for one quick filter: the day's, or a status. */
function queryOf(filter: LentFilter) {
  if (filter === 'late' || filter === 'soon') return { due: filter };
  return { status: filter === 'all' ? undefined : filter };
}

/**
 * Lent and borrowed, Lent (ADR-099, R6, R8): every lent record, the
 * longest late first, as the server sorts it, then the soonest due, then
 * to hand over, then closed and cancelled. Its quick filters each with
 * the records it counts, a search over the number, the holder, an item
 * and a lot, the days raised, Export of every row the filters keep, and
 * how many it shows. Cards below 600 px, the filters behind one button
 * there (#481).
 *
 * Parallel to BorrowedTab, about 250 lines, kept so (review 52): their columns,
 * filters, words and permissions differ, so one tab would take each side's as
 * options. Extracted with the loans' other copies, filed for branch 4.
 */
export function LentTab({ tabs }: { tabs: ReactNode }) {
  const intl = useIntl();
  const { key: entry } = useLocation();
  const canLend = useCan()('stock.move');
  const [lending, setLending] = useState(false);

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
  const list = useKeysetList<LentRecordSummary, LentRecordPage>(
    withQuery('/lent-records', { limit: String(PAGE_SIZE), ...query }),
    // The rows shown kept for Back, which reads them again (#473).
    { cursor: 'cursor', keep: entry },
  );
  const { rowReturn } = useRowReturn();
  const rows = list.entries;
  const counts = list.first?.counts ?? null;
  // Its chip's words, the partner named once a row or its read does.
  const partnerName = usePartnerName(partnerId, rows);
  const heldBy =
    partnerId &&
    intl.formatMessage(
      { id: 'loans.list.heldByChip', defaultMessage: 'Held by: {partner}' },
      { partner: partnerName ?? '…' },
    );

  const days =
    filters.from || filters.to ? rangeWords(range.value, intl) : null;
  const anyFilter = filter !== 'all' || !!days || !!search || !!heldBy;
  // Every filter and the search in one write (#636).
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

  const label = (value: LentFilter) => lentFilterWord(value, intl);
  // Each quick filter with the records it counts (108a).
  const quick: QuickFilter[] = LENT_FILTERS.map((value) => ({
    id: value,
    label: label(value),
    ...(counts
      ? { count: counts[COUNT_OF[value]], of: 'record' as const }
      : {}),
    pressed: filter === value,
    onToggle: () => setFilters({ status: value }),
  }));

  // What no result names: each filter on (ADR-093's states).
  const filtersOn = [
    heldBy,
    filter !== 'all' && label(filter),
    days,
    search &&
      intl.formatMessage(
        { id: 'supplierReturns.list.searched', defaultMessage: '“{text}”' },
        { text: search },
      ),
  ].filter((name): name is string => !!name);

  const words = lentWords(intl);

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[]}
        title={intl.formatMessage(NAV_LABELS.lentAndBorrowed)}
        subtitle={intl.formatMessage({
          id: 'loans.lent.intro',
          defaultMessage:
            'Goods of yours with another party for a while, to try, for a show or for repair, and when each is due back, the longest late first.',
        })}
        actions={
          <>
            {/* Every row the filters keep, in the list's words (ADR-057). */}
            <ExportButton path={withQuery('/lent-records/export', query)} />
            {/* The main way in (ADR-099, D7a; the v2 board's left). */}
            {canLend && (
              <Button onClick={openDialog(() => setLending(true))}>
                {lendWord()}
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
          id: 'lent-raised',
          label: words.raised,
          ...range,
          chip:
            days &&
            intl.formatMessage(
              { id: 'loans.list.raisedChip', defaultMessage: 'Raised: {days}' },
              { days },
            ),
        }}
        narrowed={[
          !!heldBy && {
            id: 'partner',
            label: heldBy,
            onRemove: () => setFilters({ partnerId: '' }),
          },
        ]}
        onClear={() => writeAddress({ status: null, from: null, to: null })}
      />

      {/* The list's part alone says it could not be read, with Try
          again; the filters stay. */}
      {list.failed && <ListError error={list.error} onRetry={list.reload} />}

      {!list.failed && (
        <Paper variant="outlined">
          {list.loading || rows?.length ? (
            <TableOrCards
              loading={list.loading}
              table={
                <ListTable
                  label={intl.formatMessage({
                    id: 'loans.lent.label',
                    defaultMessage: 'Lent records',
                  })}
                  size="small"
                >
                  <TableHead>
                    <TableRow>
                      <TableCell {...NAME_COLUMN}>{words.number}</TableCell>
                      <TableCell>{words.heldBy}</TableCell>
                      <TableCell>{words.why}</TableCell>
                      <TableCell {...NUMBER_COLUMN}>{words.still}</TableCell>
                      <TableCell>{words.expectedBack}</TableCell>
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
                        <TableCell>
                          <HeldBy row={row} />
                        </TableCell>
                        <TableCell>
                          {row.purpose && lentPurposeWord(row.purpose)}
                        </TableCell>
                        <TableCell {...NUMBER_COLUMN}>
                          <StillWithThem row={row} />
                        </TableCell>
                        <TableCell>
                          <ExpectedBack row={row} />
                        </TableCell>
                        <TableCell>
                          <LentStatus row={row} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </ListTable>
              }
              cards={
                <Stack component="ul" sx={{ m: 0, p: 0 }}>
                  {rows?.map((row) => (
                    <LentCard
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
            // No results: the filters that emptied it, and one button that
            // clears them (the design language's five states).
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
                  id: 'loans.lent.noneMatch',
                  defaultMessage: 'No lent records match: {filters}.',
                },
                { filters: intl.formatList(filtersOn) },
              )}
            </EmptyState>
          ) : (
            // First use: what the page is for (ADR-099, "How it behaves"),
            // and Lend…, or whom to ask for it.
            <EmptyState
              learnMore={{ guide: 'loans', section: 'lend' }}
              action={
                canLend ? (
                  <Button onClick={openDialog(() => setLending(true))}>
                    {lendWord()}
                  </Button>
                ) : (
                  <WhomToAskRead {...NO_LEND} />
                )
              }
            >
              {intl.formatMessage({
                id: 'loans.lent.empty',
                defaultMessage:
                  'Nothing is lent yet. When goods go to a customer, a show or a repair shop, record them here, and you will see what is late.',
              })}
            </EmptyState>
          )}
        </Paper>
      )}

      {/* What is still with the holders of every record kept, at cost,
          for whoever may see costs (R14, E9). */}
      {list.first?.valueLent && rows && rows.length > 0 && (
        <ValueLentTotal value={list.first.valueLent} />
      )}

      {/* A failed next page keeps the rows above, with Try again (#544);
          how many it shows beside it (#638). */}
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
                total={counts?.[COUNT_OF[filter]]}
                more={list.hasMore}
                of="record"
              />
            )
          }
        />
      )}

      {lending && <LendDialog onClose={() => setLending(false)} />}
    </Stack>
  );
}

/** A quick filter's words: All, the day's two, or a status's own. */
function lentFilterWord(value: LentFilter, intl: IntlShape): string {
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
        id: 'loans.filter.dueSoon',
        defaultMessage: 'Due back within 7 days',
      });
    default:
      return lentStatusWord(value);
  }
}

function lentWords(intl: IntlShape) {
  return {
    number: intl.formatMessage({
      id: 'invoices.number',
      defaultMessage: 'Number',
    }),
    heldBy: intl.formatMessage({
      id: 'loans.heldBy',
      defaultMessage: 'Held by',
    }),
    why: intl.formatMessage({ id: 'loans.why', defaultMessage: 'Why' }),
    still: intl.formatMessage({
      id: 'loans.stillWithThem',
      defaultMessage: 'Still with them',
    }),
    expectedBack: intl.formatMessage({
      id: 'loans.expectedBack',
      defaultMessage: 'Expected back',
    }),
    status: intl.formatMessage({
      id: 'common.status',
      defaultMessage: 'Status',
    }),
    raised: intl.formatMessage({
      id: 'loans.list.raised',
      defaultMessage: 'Raised',
    }),
  };
}

/** The record's number, which opens its page. */
function NumberLink({
  row,
  underline,
}: {
  row: LentRecordSummary;
  /** On a card, beside its words, a link seen without its colour. */
  underline?: 'always';
}) {
  return (
    <Link
      component={RouterLink}
      to={`/lent-records/${row.id}`}
      underline={underline}
      sx={FINGERTIP_LINK}
    >
      {/* Kept whole, beside the holder's name on a card (K3). */}
      <Reference>{row.number}</Reference>
    </Link>
  );
}

/** Whoever holds the goods: a partner, or our own people and their words. */
function HeldBy({ row }: { row: LentRecordSummary }) {
  const intl = useIntl();
  if (row.partnerName) return <>{row.partnerName}</>;
  const own = intl.formatMessage({
    id: 'loans.ownPeople',
    defaultMessage: 'Our own people',
  });
  return <>{row.whoAndWhere ? `${own}${SEPARATOR}${row.whoAndWhere}` : own}</>;
}

/**
 * How many are still with them, a figure for each unit, never added
 * across units, and how many items (v1's fourth board): "5 each, 2
 * items". To hand over, nothing has left: how many are to go, so said.
 * Closed or cancelled, nothing is with them.
 */
function StillWithThem({ row }: { row: LentRecordSummary }) {
  const intl = useIntl();
  if (row.status === 'closed' || row.status === 'cancelled') return NO_VALUE;
  const toHandOver = row.status === 'to_hand_over';
  const quantities = intl.formatList(
    row.quantities.map((each) =>
      displayWithUnit(
        toHandOver ? each.quantity : each.stillWithThem,
        each.unitOfMeasure,
        intl,
      ),
    ),
  );
  return intl.formatMessage(
    {
      id: 'loans.list.quantities',
      defaultMessage:
        '{quantities}{items, plural, =1 {} other {, # items}}{toHandOver, select, yes { to hand over} other {}}',
    },
    {
      quantities,
      items: row.lineCount,
      toHandOver: toHandOver ? 'yes' : 'no',
    },
  );
}

/** The day expected back, how late, and how often it moved. */
function ExpectedBack({ row }: { row: LentRecordSummary }) {
  return (
    <>
      {formatDay(row.expectedBack)}
      <LateChip days={row.daysLate} />
      <Moved times={row.dayMoves} />
    </>
  );
}

function LentStatus({ row }: { row: LentRecordSummary }) {
  return (
    <StatusChip
      tone={STATUS_TONES.lentRecord[row.status]}
      label={lentStatusWord(row.status, row.partlyBack)}
    />
  );
}

/**
 * A record as a card below 600 px (v1's fourth board): its number and how
 * late, whoever holds it and why, then how many are still with them and
 * the day expected back. A partner's page lists its records by it too
 * (S22a), never a layout of its own.
 */
export function LentCard({
  row,
  back,
  words,
}: {
  row: LentRecordSummary;
  /** Its way back from a link followed in it (useRowReturn). */
  back: RowReturn;
  /** The tab's words, read once for its rows; else its own. */
  words?: ReturnType<typeof lentWords>;
}) {
  const intl = useIntl();
  const shown = words ?? lentWords(intl);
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
          <HeldBy row={row} />
        </Typography>
        <Box>
          <LentStatus row={row} />
        </Box>
        <CardLine label={shown.why}>
          {row.purpose && lentPurposeWord(row.purpose)}
        </CardLine>
        <CardLine label={shown.still}>
          <StillWithThem row={row} />
        </CardLine>
        <CardLine label={shown.expectedBack}>
          <ExpectedBack row={row} />
        </CardLine>
      </Stack>
    </Box>
  );
}
