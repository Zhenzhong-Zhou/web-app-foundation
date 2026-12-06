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
import { useIntl } from 'react-intl';
import { Link as RouterLink, useLocation } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type {
  SupplierReturnPage,
  SupplierReturnSummary,
} from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { CardLine } from '../components/card-line';
import { EmptyState } from '../components/empty-state';
import { ExportButton } from '../components/export-button';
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
import { NUMBER_COLUMN } from '../components/number-column';
import { PageHeader } from '../components/page-header';
import { PlaceholderRows } from '../components/placeholder-rows';
import { StatusChip } from '../components/status-chip';
import { TableOrCards } from '../components/table-or-cards';
import { RevisionRefusalPage } from '../errors/revision-refusal-page';
import { WhenMenu } from '../inventory/when-menu';
import { rangeWords } from '../inventory/when-words';
import { withQuery } from '../lib/api';
import { NO_VALUE, SEPARATOR } from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { useCards } from '../lib/use-cards';
import { useKeysetList } from '../lib/use-keyset-list';
import {
  day,
  dayRangeProps,
  oneOf,
  useAddressWrite,
  useListFilters,
} from '../lib/use-list-filters';
import { useListSearch } from '../lib/use-list-search';
import { type RowReturn, useRowReturn } from '../lib/use-row-return';
import { displayWithUnit } from '../products/units';
import { STATUS_TONES } from '../theme/status';
import { NewSupplierReturnDialog } from './new-supplier-return-dialog';
import { moneyList } from './raise-body';
import { NO_UPDATE, supplierReturnStatusWord } from './words';

const PAGE_SIZE = 25;

/** The quick filters, as the fifth board draws them; All the default. */
const STATUS_FILTERS = ['all', 'open', 'sent', 'closed'] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

/**
 * To suppliers' state in the address (ADR-091): the quick filter and the
 * days raised, `from` and `to`, both included, in the organization's days
 * (ADR-072), as the server takes them; the search is `useListSearch`'s.
 */
const ADDRESS_FILTERS = {
  status: oneOf(STATUS_FILTERS, 'all'),
  from: day,
  to: day,
};

/**
 * Returns, To suppliers (ADR-098, R8; the fifth board): every return to
 * a supplier, the longest wait first, as the server sorts it: waiting
 * for the supplier, then to ship back, then the rest. Its quick filters
 * with their counts, a search over either number, the supplier, an item
 * and a lot, the days raised, and Export of every row the filters keep.
 * Cards below 600 px, the filters behind one button there (#481).
 *
 * Money only for whoever may see prices: the server sends none
 * otherwise, and the column is not drawn.
 */
export function SupplierReturnsTab({ tabs }: { tabs: ReactNode }) {
  const intl = useIntl();
  const can = useCan();
  const phone = useCards();
  const { key: entry } = useLocation();
  const canRaise = can('orders.update');
  const seesPrices = can('orders.view_prices');
  const [raising, setRaising] = useState(false);

  const [filters, setFilters] = useListFilters(ADDRESS_FILTERS);
  const writeAddress = useAddressWrite();
  const { text, setText, search } = useListSearch();
  const range = dayRangeProps(filters, setFilters, { from: 'from', to: 'to' });
  const status = filters.status;

  const query = {
    status: status === 'all' ? undefined : status,
    from: filters.from,
    to: filters.to,
    search: search || undefined,
  };
  const list = useKeysetList<SupplierReturnSummary, SupplierReturnPage>(
    withQuery('/supplier-returns', { limit: String(PAGE_SIZE), ...query }),
    // The rows shown kept for Back, which reads them again (#473).
    { cursor: 'cursor', keep: entry },
  );
  const { rowReturn } = useRowReturn();
  const rows = list.entries;
  const counts = list.first?.counts ?? null;

  const days =
    filters.from || filters.to ? rangeWords(range.value, intl) : null;
  const anyFilter = status !== 'all' || !!days || !!search;
  // Every filter and the search in one write (#636).
  const showAll = () => {
    setText('');
    writeAddress({ status: null, from: null, to: null, search: null });
  };

  if (list.refused) {
    return <RevisionRefusalPage failure={list.refused} onRetry={list.reload} />;
  }

  const raised = intl.formatMessage({
    id: 'supplierReturns.list.raised',
    defaultMessage: 'Raised',
  });
  const statusLabel = (value: StatusFilter) =>
    value === 'all'
      ? intl.formatMessage({ id: 'invoices.filter.all', defaultMessage: 'All' })
      : supplierReturnStatusWord(value);
  // Each quick filter, its count beside it where the board draws one,
  // saying it counts returns (108a).
  const quick: QuickFilter[] = (['open', 'sent', 'closed', 'all'] as const).map(
    (value) => ({
      id: value,
      label: statusLabel(value),
      ...((value === 'open' || value === 'sent') && counts
        ? { count: counts[value], of: 'return' as const }
        : {}),
      pressed: status === value,
      onToggle: () => setFilters({ status: value }),
    }),
  );

  // One menu, its days in the field and on a chip, as Movements' When
  // (the design language's Sorting and filters).
  const whenFilter = (
    <WhenMenu
      id="supplier-returns-raised"
      label={raised}
      inline={phone}
      {...range}
    />
  );

  // What no result names: each filter on (ADR-093's states).
  const filtersOn = [
    status !== 'all' && statusLabel(status),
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
    supplier: intl.formatMessage({
      id: 'supplierReturns.supplier',
      defaultMessage: 'Supplier',
    }),
    purchase: intl.formatMessage({
      id: 'supplierReturns.new.purchase',
      defaultMessage: 'Purchase',
    }),
    status: intl.formatMessage({
      id: 'common.status',
      defaultMessage: 'Status',
    }),
    waiting: intl.formatMessage({
      id: 'supplierReturns.list.waiting',
      defaultMessage: 'Waiting',
    }),
    items: intl.formatMessage({
      id: 'orders.items',
      defaultMessage: 'Items',
    }),
    credit: intl.formatMessage({
      id: 'supplierReturns.list.credit',
      defaultMessage: 'Credit',
    }),
    clear: intl.formatMessage({
      id: 'supplierReturns.list.clear',
      defaultMessage: 'Clear filters',
    }),
  };

  const newReturn = canRaise && (
    <Button variant="outlined" onClick={openDialog(() => setRaising(true))}>
      {intl.formatMessage({
        id: 'supplierReturns.new.title',
        defaultMessage: 'New supplier return',
      })}
    </Button>
  );

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[]}
        title={intl.formatMessage({
          id: 'layout.nav.returns',
          defaultMessage: 'Returns',
        })}
        subtitle={intl.formatMessage({
          id: 'supplierReturns.list.intro',
          defaultMessage:
            'Goods going back to their supplier, the longest wait first. Raise a return from the purchase they came on.',
        })}
        actions={
          <>
            {/* Every row the filters keep, in the list's words (ADR-057). */}
            <ExportButton path={withQuery('/supplier-returns/export', query)} />
            {newReturn}
          </>
        }
      />

      {tabs}

      {raising && (
        <NewSupplierReturnDialog
          canSeePrices={seesPrices}
          onClose={() => setRaising(false)}
        />
      )}

      {/* The one filter row (ADR-055); on a phone, the quick filters and
          the days behind one Filters button (#481). From customers draws
          the same row and its chips (rmas-page.tsx), about seventy lines
          alike, kept as two on purpose (conventions.md, Duplication): each
          tab filters by its own statuses, opens on its own (Open there,
          All here) and reads its days from its own list, so a shared
          piece would take each of those as a parameter. A third list in
          this shape extracts it. */}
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
            on={[status !== 'all', !!days].filter(Boolean).length}
            shown={null}
            onClear={() => writeAddress({ status: null, from: null, to: null })}
          >
            {whenFilter}
            {quick.map((filter) => (
              <QuickFilterPill
                key={filter.id}
                filter={filter}
                sx={{ alignSelf: 'flex-start' }}
              />
            ))}
          </FiltersButton>
        ) : (
          whenFilter
        )}
      </FilterRow>

      {/* Each filter set, removable by its ×, on a phone too, where the
          sheet hides its field. */}
      <FilterChips
        chips={[
          phone &&
            status !== 'all' && {
              id: 'status',
              label: statusLabel(status),
              onRemove: () => setFilters({ status: 'all' }),
            },
          days !== null && {
            id: 'raised',
            label: intl.formatMessage(
              {
                id: 'supplierReturns.list.raisedChip',
                defaultMessage: 'Raised: {days}',
              },
              { days },
            ),
            onRemove: () => setFilters({ from: undefined, to: undefined }),
          },
        ]}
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
                    id: 'supplierReturns.list.label',
                    defaultMessage: 'Returns to suppliers',
                  })}
                  size="small"
                >
                  <TableHead>
                    <TableRow>
                      <TableCell {...NAME_COLUMN}>{words.number}</TableCell>
                      <TableCell>{words.supplier}</TableCell>
                      <TableCell>{words.purchase}</TableCell>
                      <TableCell>{words.status}</TableCell>
                      <TableCell {...NUMBER_COLUMN}>{words.waiting}</TableCell>
                      <TableCell>{words.items}</TableCell>
                      {seesPrices && (
                        <TableCell {...NUMBER_COLUMN}>{words.credit}</TableCell>
                      )}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {list.loading && (
                      <PlaceholderRows columns={seesPrices ? 7 : 6} />
                    )}
                    {rows?.map((row) => (
                      <TableRow key={row.id} hover {...rowReturn(row.id)}>
                        <TableCell>
                          <NumberLink row={row} />
                        </TableCell>
                        <TableCell>{row.partnerName}</TableCell>
                        <TableCell>
                          <PurchaseLink row={row} />
                        </TableCell>
                        <TableCell>
                          <StatusChip
                            tone={STATUS_TONES.supplierReturn[row.status]}
                            label={supplierReturnStatusWord(row.status)}
                          />
                        </TableCell>
                        <TableCell {...NUMBER_COLUMN}>
                          <Waiting row={row} />
                        </TableCell>
                        <TableCell>
                          <Goods row={row} />
                        </TableCell>
                        {seesPrices && (
                          <TableCell {...NUMBER_COLUMN}>
                            <Credit row={row} />
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </ListTable>
              }
              cards={
                <Stack component="ul" sx={{ m: 0, p: 0 }}>
                  {rows?.map((row) => (
                    <ReturnCard
                      key={row.id}
                      row={row}
                      seesPrices={seesPrices}
                      back={rowReturn(row.id)}
                      words={words}
                    />
                  ))}
                </Stack>
              }
            />
          ) : anyFilter ? (
            // No results: the filters that emptied it, and one button
            // that clears them (the design language's five states).
            <EmptyState
              action={
                <Button variant="text" onClick={showAll}>
                  {words.clear}
                </Button>
              }
            >
              {intl.formatMessage(
                {
                  id: 'supplierReturns.list.noneMatch',
                  defaultMessage: 'No returns to suppliers match: {filters}.',
                },
                { filters: intl.formatList(filtersOn) },
              )}
            </EmptyState>
          ) : (
            // First use: what it is and where to start; where the action
            // is not the role's, whom to ask.
            <EmptyState
              action={newReturn || <WhomToAskRead {...NO_UPDATE} />}
              learnMore={{ guide: 'returns', section: 'supplier' }}
            >
              {intl.formatMessage({
                id: 'supplierReturns.list.empty',
                defaultMessage:
                  'No returns to suppliers yet. When goods have to go back to a supplier, raise a return from the purchase they came on.',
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
        />
      )}
    </Stack>
  );
}

/** The return's number, which opens its page. */
function NumberLink({
  row,
  underline,
}: {
  row: SupplierReturnSummary;
  /** On a card, beside its words, a link seen without its colour. */
  underline?: 'always';
}) {
  return (
    <Link
      component={RouterLink}
      to={`/supplier-returns/${row.id}`}
      underline={underline}
    >
      {row.number}
    </Link>
  );
}

/** The purchase it came on, or that it has none. */
function PurchaseLink({ row }: { row: SupplierReturnSummary }) {
  const intl = useIntl();
  return row.orderId && row.orderNumber ? (
    <Link component={RouterLink} to={`/orders/${row.orderId}`}>
      {row.orderNumber}
    </Link>
  ) : (
    <Typography
      component="span"
      variant="body2"
      sx={{ color: 'text.secondary' }}
    >
      {intl.formatMessage({
        id: 'supplierReturns.noPurchaseOrder',
        defaultMessage: 'No purchase order',
      })}
    </Typography>
  );
}

/** Days waiting for the supplier, as the server counts them; else a dash. */
export function Waiting({ row }: { row: SupplierReturnSummary }) {
  const intl = useIntl();
  return row.daysWaiting === null
    ? NO_VALUE
    : intl.formatMessage(
        {
          id: 'supplierReturns.daysWaiting',
          defaultMessage:
            '{days, plural, =0 {since today} one {# day} other {# days}}',
        },
        { days: row.daysWaiting },
      );
}

/** Its first item with how many go back, and how many more lines it has. */
export function Goods({ row }: { row: SupplierReturnSummary }) {
  const intl = useIntl();
  if (!row.goods) return NO_VALUE;
  return intl.formatMessage(
    {
      id: 'supplierReturns.list.goods',
      defaultMessage:
        '{name}, {quantity}{more, plural, =0 {} other { and # more}}',
    },
    {
      name: row.goods.description,
      quantity: displayWithUnit(
        row.goods.quantity,
        row.goods.unitOfMeasure,
        intl,
      ),
      more: row.lineCount - 1,
    },
  );
}

/**
 * A return as a card below 600 px (the fifth board): its number and
 * supplier, its status and days waiting, its goods and the money.
 */
function ReturnCard({
  row,
  seesPrices,
  back,
  words,
}: {
  row: SupplierReturnSummary;
  seesPrices: boolean;
  /** Its way back from a link followed in it (useRowReturn). */
  back: RowReturn;
  words: Record<'purchase' | 'waiting' | 'items' | 'credit', string>;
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
          <StatusChip
            tone={STATUS_TONES.supplierReturn[row.status]}
            label={supplierReturnStatusWord(row.status)}
          />
        </Box>
        {row.daysWaiting !== null && (
          <CardLine label={words.waiting}>
            <Waiting row={row} />
          </CardLine>
        )}
        <CardLine label={words.purchase}>
          <PurchaseLink row={row} />
        </CardLine>
        <CardLine label={words.items}>
          <Goods row={row} />
        </CardLine>
        {seesPrices && (
          <CardLine label={words.credit}>
            <Credit row={row} />
          </CardLine>
        )}
      </Stack>
    </Box>
  );
}

/**
 * A row's credit (review 5): once closed, what the supplier gave; before,
 * what is expected; each said with its word, as the server sent it.
 */
function Credit({ row }: { row: SupplierReturnSummary }) {
  const intl = useIntl();
  const received = row.creditReceived ?? null;
  const money = received ?? row.creditExpected ?? [];
  if (money.length === 0) return <>{NO_VALUE}</>;
  return (
    <>
      {moneyList(money)}
      <Typography
        component="span"
        variant="caption"
        sx={{ color: 'text.secondary', ml: 0.5 }}
      >
        {intl.formatMessage(
          {
            id: 'supplierReturns.list.creditState',
            defaultMessage:
              '{state, select, received {received} other {expected}}',
          },
          { state: received ? 'received' : 'expected' },
        )}
      </Typography>
    </>
  );
}
