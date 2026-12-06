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
import type { ReactNode } from 'react';
import { defineMessages, type MessageDescriptor, useIntl } from 'react-intl';
import { Link as RouterLink, useLocation } from 'react-router-dom';

import type { ReturnAuthorizationSummary } from '../api/types.gen';
import { CardLine } from '../components/card-line';
import { EmptyState } from '../components/empty-state';
import { FilterChips } from '../components/filter-chips';
import {
  FilterRow,
  type QuickFilter,
  QuickFilterPill,
} from '../components/filter-row';
import { FiltersButton } from '../components/filters-button';
import { ListError } from '../components/list-error';
import { ListTable } from '../components/list-table';
import { LoadMoreButton } from '../components/load-more-button';
import { NAME_COLUMN } from '../components/name-column';
import { PageHeader } from '../components/page-header';
import { PlaceholderRows } from '../components/placeholder-rows';
import { StatusChip } from '../components/status-chip';
import { TableOrCards } from '../components/table-or-cards';
import { RevisionRefusalPage } from '../errors/revision-refusal-page';
import { WhenMenu } from '../inventory/when-menu';
import { rangeWords } from '../inventory/when-words';
import type { ReturnAuthorizationStatus } from '../lib/api-names';
import { withInstants } from '../lib/date-range';
import { formatDay, SEPARATOR } from '../lib/format';
import { organizationDayOf } from '../lib/time-zone';
import { useCards } from '../lib/use-cards';
import { useKeysetList } from '../lib/use-keyset-list';
import {
  day,
  dayRangeProps,
  oneOf,
  useAddressWrite,
  useListFilters,
} from '../lib/use-list-filters';
import { useListSearch, withSearch } from '../lib/use-list-search';
import { type RowReturn, useRowReturn } from '../lib/use-row-return';
import { STATUS_TONES } from '../theme/status';
import { rmaStatus } from './rma-labels';

type Filter = ReturnAuthorizationStatus | 'all';

const LABELS = defineMessages({
  open: { id: 'rmas.status.open', defaultMessage: 'Open' },
  closed: { id: 'rmas.status.closed', defaultMessage: 'Closed' },
  cancelled: { id: 'orders.status.cancelled', defaultMessage: 'Cancelled' },
  all: { id: 'invoices.filter.all', defaultMessage: 'All' },
});

const FILTER_VALUES: readonly Filter[] = ['all', 'open', 'closed', 'cancelled'];

/**
 * The list's filters, in the address (ADR-091): Home's tile opens the open
 * ones, the default, and what is pressed here is kept there, with the days
 * raised, `from` and `to`.
 */
const ADDRESS_FILTERS = {
  status: oneOf(FILTER_VALUES, 'open'),
  from: day,
  to: day,
};

const FILTERS: { value: Filter; label: MessageDescriptor }[] = [
  { value: 'open', label: LABELS.open },
  { value: 'closed', label: LABELS.closed },
  { value: 'cancelled', label: LABELS.cancelled },
  { value: 'all', label: LABELS.all },
];

function query(filter: Filter): string {
  const params = new URLSearchParams();
  if (filter !== 'all') params.set('status', filter);
  const text = params.toString();
  return text ? `/return-authorizations?${text}` : '/return-authorizations';
}

/**
 * Returns, From customers: the return authorizations (ADR-047), open
 * first: the ones still waiting on goods, a credit or a replacement are
 * customer service's worklist. Cards below 600 px, the filters behind one
 * button there (ADR-098, R13; #631, #505's 59, #649's 47).
 *
 * An RMA is raised from the sale it concerns, not here — it needs that
 * order's lines.
 */
export function CustomerReturnsTab({ tabs }: { tabs: ReactNode }) {
  const intl = useIntl();
  const phone = useCards();
  const { key: entry } = useLocation();
  const [filters, setFilters] = useListFilters(ADDRESS_FILTERS);
  const writeAddress = useAddressWrite();
  const filter = filters.status;
  const { text, setText, search } = useListSearch();
  const range = dayRangeProps(filters, setFilters, { from: 'from', to: 'to' });
  const list = useKeysetList<ReturnAuthorizationSummary>(
    // When raised, the reader's days as instants (ADR-057).
    withInstants(withSearch(query(filter), search), range.value),
    // The rows shown kept for Back, which reads them again (#473).
    { keep: entry },
  );
  const { rowReturn } = useRowReturn();
  const rows = list.entries;

  const days =
    filters.from || filters.to ? rangeWords(range.value, intl) : null;
  const anyFilter = filter !== 'open' || !!days || !!search;
  // Every filter and the search in one write (#636).
  const showAll = () => {
    setText('');
    writeAddress({ status: null, from: null, to: null, search: null });
  };

  if (list.refused) {
    return <RevisionRefusalPage failure={list.refused} onRetry={list.reload} />;
  }

  const raised = intl.formatMessage({
    id: 'rmas.raised',
    defaultMessage: 'Raised',
  });
  const statusLabel = (value: Filter) =>
    intl.formatMessage(LABELS[value as keyof typeof LABELS]);
  const quick: QuickFilter[] = FILTERS.map((option) => ({
    id: option.value,
    label: intl.formatMessage(option.label),
    pressed: filter === option.value,
    onToggle: () => setFilters({ status: option.value }),
  }));
  const whenFilter = (
    <WhenMenu id="rmas-raised" label={raised} inline={phone} {...range} />
  );
  // What no result names: each filter on (ADR-093's states).
  const filtersOn = [
    filter !== 'open' && statusLabel(filter),
    days,
    search &&
      intl.formatMessage(
        { id: 'supplierReturns.list.searched', defaultMessage: '“{text}”' },
        { text: search },
      ),
  ].filter((name): name is string => !!name);

  const words = {
    number: intl.formatMessage({
      id: 'invoices.number',
      defaultMessage: 'Number',
    }),
    customer: intl.formatMessage({
      id: 'invoices.customer',
      defaultMessage: 'Customer',
    }),
    order: intl.formatMessage({
      id: 'inventory.trace.order',
      defaultMessage: 'Order',
    }),
    reason: intl.formatMessage({
      id: 'invoices.void.reason',
      defaultMessage: 'Reason',
    }),
    raised,
    status: intl.formatMessage({
      id: 'common.status',
      defaultMessage: 'Status',
    }),
  };

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[]}
        title={intl.formatMessage({
          id: 'layout.nav.returns',
          defaultMessage: 'Returns',
        })}
        subtitle={intl.formatMessage({
          id: 'rmas.intro',
          defaultMessage:
            'Return authorizations: what a customer may send back, and whether it is credited, replaced or neither. Raise one from the sale it concerns.',
        })}
      />

      {tabs}

      {/* The one filter row (ADR-055), as on Orders and Invoices; on a
          phone, the quick filters and the days behind one Filters button
          (#481). To suppliers draws the same row and chips, kept as two
          on purpose: why is said there (supplier-returns-tab.tsx). */}
      <FilterRow
        search={{
          label: intl.formatMessage({
            id: 'inventory.search',
            defaultMessage: 'Search',
          }),
          value: text,
          onChange: setText,
        }}
        quick={phone ? [] : quick}
      >
        {phone ? (
          <FiltersButton
            on={[filter !== 'open', !!days].filter(Boolean).length}
            shown={null}
            onClear={() => writeAddress({ status: null, from: null, to: null })}
          >
            {whenFilter}
            {quick.map((option) => (
              <QuickFilterPill
                key={option.id}
                filter={option}
                sx={{ alignSelf: 'flex-start' }}
              />
            ))}
          </FiltersButton>
        ) : (
          whenFilter
        )}
      </FilterRow>

      <FilterChips
        chips={[
          phone &&
            filter !== 'open' && {
              id: 'status',
              label: statusLabel(filter),
              onRemove: () => setFilters({ status: 'open' }),
            },
          days !== null && {
            id: 'raised',
            label: intl.formatMessage(
              {
                id: 'rmas.raisedChip',
                defaultMessage: 'Raised: {days}',
              },
              { days },
            ),
            onRemove: () => setFilters({ from: undefined, to: undefined }),
          },
        ]}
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
                    id: 'rmas.list.label',
                    defaultMessage: 'Returns from customers',
                  })}
                  size="small"
                >
                  <TableHead>
                    <TableRow>
                      <TableCell {...NAME_COLUMN}>{words.number}</TableCell>
                      <TableCell>{words.customer}</TableCell>
                      <TableCell>{words.order}</TableCell>
                      <TableCell>{words.reason}</TableCell>
                      <TableCell>{words.raised}</TableCell>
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
                          <OrderLink row={row} />
                        </TableCell>
                        <TableCell>{row.reason}</TableCell>
                        <TableCell>
                          {formatDay(organizationDayOf(row.createdAt))}
                        </TableCell>
                        <TableCell>
                          <RmaStatus row={row} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </ListTable>
              }
              cards={
                <Stack component="ul" sx={{ m: 0, p: 0 }}>
                  {rows?.map((row) => (
                    <RmaCard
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
                  id: 'rmas.noneMatch',
                  defaultMessage: 'No return authorizations match: {filters}.',
                },
                { filters: intl.formatList(filtersOn) },
              )}
            </EmptyState>
          ) : (
            <EmptyState learnMore={{ guide: 'returns', section: 'authorize' }}>
              {intl.formatMessage({
                id: 'rmas.empty',
                defaultMessage: 'No open returns.',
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
          onLoadMore={list.loadMore}
        />
      )}
    </Stack>
  );
}

function NumberLink({
  row,
  underline,
}: {
  row: ReturnAuthorizationSummary;
  /** On a card, beside its words, a link seen without its colour. */
  underline?: 'always';
}) {
  return (
    <Link
      component={RouterLink}
      to={`/return-authorizations/${row.id}`}
      underline={underline}
    >
      {row.number}
    </Link>
  );
}

function OrderLink({ row }: { row: ReturnAuthorizationSummary }) {
  return (
    <Link component={RouterLink} to={`/orders/${row.orderId}`}>
      {row.orderNumber}
    </Link>
  );
}

function RmaStatus({ row }: { row: ReturnAuthorizationSummary }) {
  return (
    <StatusChip
      tone={STATUS_TONES.returnAuthorization[row.status]}
      label={rmaStatus(row.status).label}
    />
  );
}

/**
 * An authorization as a card below 600 px: its number and customer, its
 * status, then its order, why, and the day raised.
 */
function RmaCard({
  row,
  back,
  words,
}: {
  row: ReturnAuthorizationSummary;
  /** Its way back from a link followed in it (useRowReturn). */
  back: RowReturn;
  words: Record<'order' | 'reason' | 'raised', string>;
}) {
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
      <Stack spacing={1}>
        <Typography sx={{ overflowWrap: 'anywhere' }}>
          <NumberLink row={row} underline="always" />
          {SEPARATOR}
          {row.partnerName}
        </Typography>
        <Box>
          <RmaStatus row={row} />
        </Box>
        <CardLine label={words.order}>
          <OrderLink row={row} />
        </CardLine>
        <CardLine label={words.reason}>
          <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
            {row.reason}
          </Typography>
        </CardLine>
        <CardLine label={words.raised}>
          {formatDay(organizationDayOf(row.createdAt))}
        </CardLine>
      </Stack>
    </Box>
  );
}
