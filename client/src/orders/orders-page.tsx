import {
  Box,
  Button,
  Chip,
  Link,
  MenuItem,
  Paper,
  Stack,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from '@mui/material';
import { defineMessages, useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type { OrderSummary } from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { DateRangeFilter } from '../components/date-range-filter';
import { EmptyState } from '../components/empty-state';
import { ExportButton } from '../components/export-button';
import { FilterChips } from '../components/filter-chips';
import { FilterRow } from '../components/filter-row';
import { ListError } from '../components/list-error';
import { ListTable } from '../components/list-table';
import { LoadMoreButton } from '../components/load-more-button';
import { NAME_COLUMN } from '../components/name-column';
import { NUMBER_COLUMN } from '../components/number-column';
import { PageHeader } from '../components/page-header';
import { PlaceholderRows } from '../components/placeholder-rows';
import { Reference } from '../components/reference';
import { SelectField } from '../components/select-field';
import { SortHeader } from '../components/sort-header';
import { StatusChip } from '../components/status-chip';
import { RevisionRefusalPage } from '../errors/revision-refusal-page';
import { rangeWords } from '../inventory/when-words';
import type { OrderDirection, OrderFulfillment } from '../lib/api-names';
import { withDays } from '../lib/date-range';
import { daysUntil } from '../lib/expiry';
import { displayQuantity, formatDay, NO_VALUE } from '../lib/format';
import { organizationToday } from '../lib/time-zone';
import { useKeysetList } from '../lib/use-keyset-list';
import { day, flag, oneOf, useListFilters } from '../lib/use-list-filters';
import { useListSearch, withSearch } from '../lib/use-list-search';
import { type ListSort, useListSort, withSort } from '../lib/use-list-sort';
import { rem } from '../theme/rem';
import { STATUS_TONES } from '../theme/status';
import {
  fulfillmentChipLabel,
  fulfillmentLabel,
  orderStatusLabel,
} from './status';

/**
 * `status` is the document's lifecycle and says nothing about how much has
 * arrived — a confirmed order may be half received, and a received one may be
 * a short shipment somebody closed (ADR-027). The Fulfilled column is the
 * arithmetic; this is the decision. Open and Fulfilled read both: a
 * confirmed order received or shipped in full is under Fulfilled, not Open,
 * as the server decides (#698).
 */
const FILTERS = [
  {
    value: 'open',
    ...defineMessages({
      label: { id: 'orders.filter.open', defaultMessage: 'Open' },
    }),
  },
  {
    value: 'fulfilled',
    ...defineMessages({
      label: { id: 'orders.filter.fulfilled', defaultMessage: 'Fulfilled' },
    }),
  },
  {
    value: 'cancelled',
    ...defineMessages({
      label: { id: 'orders.filter.cancelled', defaultMessage: 'Cancelled' },
    }),
  },
  {
    value: 'all',
    ...defineMessages({
      label: { id: 'orders.filter.all', defaultMessage: 'All' },
    }),
  },
] as const;

/**
 * The quick filters' values, and the two a link may also give: Home's
 * cards open confirmed orders only (ADR-058), which no button stands for.
 */
type Filter = (typeof FILTERS)[number]['value'] | 'draft' | 'confirmed';
const FILTER_VALUES: readonly Filter[] = [
  ...FILTERS.map((option) => option.value),
  'draft',
  'confirmed',
];

/** Orders' filter by how much has come or gone (#605), in its order. */
const FULFILLMENTS: readonly OrderFulfillment[] = ['none', 'part', 'all'];

/**
 * The list's filters, in the address (ADR-091): Home's tiles open it
 * narrowed, `?direction=sale&outstanding=1`, and what is pressed here is
 * kept there. `outstanding` is something still to ship or to come (ADR-058,
 * #163); `late` is that and expected before the organization's today,
 * which the server decides; `from` and `to` are the expected days;
 * `fulfillment` is how much of a confirmed order has come or gone (#605).
 *
 * `order=asc` with no sort is oldest first, by when each order was made
 * (ADR-057's amendment), as Home's drafts tile opens the list, the draft
 * forgotten longest first. `order` is also the sort's, so it means this
 * only while no sort is on.
 */
const ADDRESS_FILTERS = {
  status: oneOf(FILTER_VALUES, 'open'),
  direction: oneOf<OrderDirection | ''>(['', 'sale', 'purchase'], ''),
  outstanding: flag,
  late: flag,
  fulfillment: oneOf<OrderFulfillment | ''>(['', ...FULFILLMENTS], ''),
  from: day,
  to: day,
  order: oneOf<'asc' | ''>(['', 'asc'], ''),
};

/** What is still to ship or to receive: soonest first, the late leading. */
const SOONEST_EXPECTED: ListSort<'expectedAt'> = {
  key: 'expectedAt',
  order: 'asc',
};

export function OrdersPage() {
  const intl = useIntl();
  const can = useCan();

  const [filters, setFilters] = useListFilters(ADDRESS_FILTERS);
  const { status: filter, direction, outstanding, late, fulfillment } = filters;
  const range = { from: filters.from, to: filters.to };
  const { text, setText, search } = useListSearch();
  // By expected date, and sortable by it (ADR-057); the export takes the
  // same query, so the file is what the list shows. What is still to ship
  // or to receive runs soonest first until a header is chosen (ADR-091).
  const { sort, header } = useListSort(
    ['expectedAt'],
    outstanding || late ? SOONEST_EXPECTED : null,
  );
  // No column names this order, so a chip shows it, as one shows a filter
  // only a link set; a header chosen replaces it.
  const oldestFirst = !sort && filters.order === 'asc';
  const path = withSort(
    withDays(
      withSearch(
        `/orders?${new URLSearchParams({
          status: filter,
          ...(direction ? { direction } : {}),
          ...(outstanding ? { outstanding: 'true' } : {}),
          ...(late ? { late: 'true' } : {}),
          ...(fulfillment ? { fulfillment } : {}),
          ...(oldestFirst ? { order: 'asc' } : {}),
        }).toString()}`,
        search,
      ),
      range,
    ),
    sort,
  );
  const expected = intl.formatMessage({
    id: 'orders.expected',
    defaultMessage: 'Expected',
  });

  const canCreate = can('orders.create');
  const {
    entries: items,
    error,
    refused,
    failed,
    loading,
    hasMore,
    loadingMore,
    loadMore,
    reload,
  } = useKeysetList<OrderSummary>(path);
  // Every row of these is outstanding, as the server counts it, so one
  // expected before the organization's today is late, as Home says
  // (ADR-091). Elsewhere a row's own sums cannot tell: a line closed short
  // still counts what never came.
  const today = outstanding || late ? organizationToday() : null;

  if (refused) {
    return <RevisionRefusalPage failure={refused} onRetry={reload} />;
  }

  const directionLabel =
    direction === 'sale'
      ? intl.formatMessage({
          id: 'orders.filter.sales',
          defaultMessage: 'Sales only',
        })
      : intl.formatMessage({
          id: 'orders.filter.purchases',
          defaultMessage: 'Purchases only',
        });
  const outstandingLabel =
    direction === 'sale'
      ? intl.formatMessage({
          id: 'orders.filter.toShip',
          defaultMessage: 'Still to ship',
        })
      : direction === 'purchase'
        ? intl.formatMessage({
            id: 'orders.filter.toReceive',
            defaultMessage: 'Still to receive',
          })
        : intl.formatMessage({
            id: 'orders.filter.outstanding',
            defaultMessage: 'Still to ship or receive',
          });
  const lateLabel = intl.formatMessage({
    id: 'orders.filter.late',
    defaultMessage: 'Late',
  });
  const pressed = FILTERS.find((option) => option.value === filter);
  const statusName =
    filter === 'draft' || filter === 'confirmed'
      ? orderStatusLabel(filter, direction || 'sale')
      : pressed && filter !== 'all'
        ? intl.formatMessage(pressed.label)
        : null;
  // What No results names (#698): every filter on, as its button, chip or
  // field shows it, Open among them; Open alone is the list as it opens,
  // not narrowed, and keeps its own words.
  const filterNames = [
    statusName,
    direction !== '' && directionLabel,
    outstanding && outstandingLabel,
    late && lateLabel,
    fulfillment && fulfillmentLabel(fulfillment, direction),
    (range.from || range.to) &&
      intl.formatMessage(
        { id: 'orders.empty.expected', defaultMessage: 'Expected {days}' },
        { days: rangeWords(range, intl) },
      ),
  ].filter((name): name is string => !!name);
  const narrowed = filterNames.length > (filter === 'open' ? 1 : 0);
  // Every filter and the search in one press, onto All; the order stays.
  const showAll = () => {
    setText('');
    setFilters({
      status: 'all',
      direction: '',
      outstanding: false,
      late: false,
      fulfillment: '',
      from: undefined,
      to: undefined,
    });
  };

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[]}
        title={intl.formatMessage({
          id: 'layout.nav.orders',
          defaultMessage: 'Orders',
        })}
        actions={
          <>
            <ExportButton path={path.replace('/orders', '/orders/export')} />
            {canCreate ? (
              <Button component={RouterLink} to="/orders/new">
                {intl.formatMessage({
                  id: 'orders.raise',
                  defaultMessage: 'Raise an order',
                })}
              </Button>
            ) : (
              <Box sx={{ maxWidth: rem(480) }}>
                <WhomToAskRead {...NO_RAISE} />
              </Box>
            )}
          </>
        }
      />

      {/* The one filter row (ADR-055): which orders, as buttons rather
          than a select, so the choice is visible before it is made. One is
          always pressed; pressing another moves to it. */}
      <FilterRow
        search={{
          label: intl.formatMessage({
            id: 'inventory.search',
            defaultMessage: 'Search',
          }),
          value: text,
          onChange: setText,
        }}
        quick={FILTERS.map((option) => ({
          id: option.value,
          label: intl.formatMessage(option.label),
          pressed: filter === option.value,
          onToggle: () => setFilters({ status: option.value }),
        }))}
      >
        <DateRangeFilter
          label={expected}
          value={range}
          onChange={(next) => setFilters({ from: next.from, to: next.to })}
        />
        {/* How much has come or gone (#605), in the words of the
            direction listed, or of both. */}
        <SelectField
          id="orders-fulfillment"
          size="small"
          label={intl.formatMessage(
            {
              id: 'orders.fulfillment.filter',
              defaultMessage:
                '{direction, select, purchase {Receiving} sale {Shipping} other {Receiving or shipping}}',
            },
            { direction: direction || 'both' },
          )}
          emptyLabel={intl.formatMessage({
            id: 'orders.fulfillment.any',
            defaultMessage: 'Any',
          })}
          value={fulfillment}
          onChange={(event) =>
            setFilters({
              fulfillment: event.target.value as OrderFulfillment | '',
            })
          }
          sx={{ minWidth: rem(200) }}
        >
          {FULFILLMENTS.map((value) => (
            <MenuItem key={value} value={value}>
              {fulfillmentLabel(value, direction)}
            </MenuItem>
          ))}
        </SelectField>
      </FilterRow>

      {/* What a link narrowed or ordered that no button shows, each
          removable. */}
      <FilterChips
        chips={[
          direction !== '' && {
            id: 'direction',
            label: directionLabel,
            onRemove: () => setFilters({ direction: '' }),
          },
          (filter === 'draft' || filter === 'confirmed') && {
            id: 'status',
            label: orderStatusLabel(filter, direction || 'sale'),
            onRemove: () => setFilters({ status: 'open' }),
          },
          outstanding && {
            id: 'outstanding',
            label: outstandingLabel,
            onRemove: () => setFilters({ outstanding: false }),
          },
          late && {
            id: 'late',
            label: lateLabel,
            onRemove: () => setFilters({ late: false }),
          },
          oldestFirst && {
            id: 'oldest-first',
            label: intl.formatMessage({
              id: 'orders.oldestFirst',
              defaultMessage: 'Oldest first',
            }),
            onRemove: () => setFilters({ order: '' }),
          },
        ]}
      />

      <ListError error={error} onRetry={failed ? reload : undefined} />

      {!failed && (
        <Paper variant="outlined">
          {/* The table's head stays while the rows are read, a sort's
              included, so the header pressed keeps its focus (#505's 54). */}
          {loading || items?.length ? (
            <ListTable
              label={intl.formatMessage({
                id: 'layout.nav.orders',
                defaultMessage: 'Orders',
              })}
              size="small"
            >
              <TableHead>
                <TableRow>
                  <TableCell {...NAME_COLUMN}>
                    {intl.formatMessage({
                      id: 'orders.number',
                      defaultMessage: 'Number',
                    })}
                  </TableCell>
                  <TableCell>
                    {intl.formatMessage({
                      id: 'orders.partner',
                      defaultMessage: 'Partner',
                    })}
                  </TableCell>
                  <TableCell>
                    {intl.formatMessage({
                      id: 'orders.direction',
                      defaultMessage: 'Direction',
                    })}
                  </TableCell>
                  <TableCell>
                    {intl.formatMessage({
                      id: 'orders.reference',
                      defaultMessage: 'Reference',
                    })}
                  </TableCell>
                  <SortHeader label={expected} {...header('expectedAt')} />
                  <TableCell {...NUMBER_COLUMN}>
                    {intl.formatMessage({
                      id: 'orders.fulfilled',
                      defaultMessage: 'Fulfilled',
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

              <TableBody>
                {loading && <PlaceholderRows columns={7} />}
                {items?.map((order) => (
                  <TableRow key={order.id} hover>
                    {/* Ours, which every order has (ADR-071): the link. */}
                    <TableCell>
                      <Link component={RouterLink} to={`/orders/${order.id}`}>
                        <Reference>{order.number}</Reference>
                      </Link>
                    </TableCell>
                    <TableCell>{order.partnerName}</TableCell>

                    {/* Which way the goods go, in a person's words — the first
                    thing anyone scanning this list wants to know. */}
                    <TableCell>
                      {order.direction === 'purchase'
                        ? intl.formatMessage({
                            id: 'orders.direction.buying',
                            defaultMessage: 'Buying',
                          })
                        : intl.formatMessage({
                            id: 'orders.direction.selling',
                            defaultMessage: 'Selling',
                          })}
                      {/* Beside the direction rather than instead of it: a
                      sample is still stock leaving (ADR-042). */}
                      {order.isSample && (
                        <Chip
                          label={intl.formatMessage({
                            id: 'orders.sample',
                            defaultMessage: 'Sample',
                          })}
                          size="small"
                          variant="outlined"
                          sx={{ ml: 1 }}
                        />
                      )}
                    </TableCell>

                    {/* Their number, not ours. Nullable, because an order placed
                    by phone has none. */}
                    <TableCell>{order.reference ?? NO_VALUE}</TableCell>

                    <TableCell>
                      {order.expectedAt
                        ? formatDay(order.expectedAt)
                        : NO_VALUE}
                      <LateChip expected={order.expectedAt} today={today} />
                    </TableCell>

                    {/* Rendered as Postgres computed them, only the decimal
                    separator the language's. Parsing a numeric(18,4) into a
                    JS number to make a percentage is how a quantity loses
                    its last decimal place (ADR-025). */}
                    <TableCell align="right">
                      {intl.formatMessage(
                        {
                          id: 'orders.fulfilledOfOrdered',
                          defaultMessage: '{fulfilled} / {ordered}',
                        },
                        {
                          fulfilled: displayQuantity(order.quantityFulfilled),
                          ordered: displayQuantity(order.quantityOrdered),
                        },
                      )}
                    </TableCell>

                    <TableCell>
                      {/* Its tone from the one table (ADR-055), its words
                        from the catalogue rather than CSS capitalisation. */}
                      <StatusChip
                        tone={STATUS_TONES.order[order.status]}
                        label={orderStatusLabel(order.status, order.direction)}
                      />
                      {/* And, while confirmed, how much has come or gone
                          (#605): beside the status, never in its place. */}
                      {order.fulfillment && (
                        <Box
                          component="span"
                          sx={{ display: 'inline-flex', ml: 1 }}
                        >
                          <StatusChip
                            tone={
                              STATUS_TONES.orderFulfillment[order.fulfillment]
                            }
                            label={fulfillmentChipLabel(
                              order.fulfillment,
                              order.direction,
                              order.reportedKind,
                            )}
                          />
                        </Box>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </ListTable>
          ) : (
            // No Raise an order here: the page header already offers it, and
            // a second button for the same act is one too many. A search or
            // a filter that leaves it empty names what is on, with Show all
            // orders as the way on (#698).
            <EmptyState
              learnMore={{ guide: 'orders', section: 'raise' }}
              action={
                search || narrowed ? (
                  <Button variant="text" onClick={showAll}>
                    {intl.formatMessage({
                      id: 'orders.empty.showAll',
                      defaultMessage: 'Show all orders',
                    })}
                  </Button>
                ) : undefined
              }
            >
              {search && filterNames.length > 0
                ? intl.formatMessage(
                    {
                      id: 'orders.empty.noMatchFiltered',
                      defaultMessage:
                        'Nothing matches “{search}” with {filters} on.',
                    },
                    { search, filters: intl.formatList(filterNames) },
                  )
                : search
                  ? intl.formatMessage({
                      id: 'inventory.noMatch',
                      defaultMessage: 'Nothing matches that search.',
                    })
                  : narrowed
                    ? intl.formatMessage(
                        {
                          id: 'orders.empty.noneMatch',
                          defaultMessage: 'No orders match: {filters}.',
                        },
                        { filters: intl.formatList(filterNames) },
                      )
                    : intl.formatMessage({
                        id: 'orders.empty.open',
                        defaultMessage:
                          'Nothing open. Raising an order records what you asked a partner for — receiving against it is what puts the stock on a shelf.',
                      })}
            </EmptyState>
          )}
        </Paper>
      )}

      <LoadMoreButton
        hasMore={hasMore}
        loading={loadingMore}
        onLoadMore={loadMore}
      />
    </Stack>
  );
}

/**
 * Home's chip on a late row (ADR-091), "2 days late", so the word a tile
 * and its late button said is on the list they open. Nothing on a row that
 * is not late, or where the list cannot tell (`today` null).
 */
function LateChip({
  expected,
  today,
}: {
  expected: string | null;
  today: string | null;
}) {
  const intl = useIntl();
  const days = expected && today ? -daysUntil(expected, today) : 0;
  if (days <= 0) return null;

  return (
    <Box component="span" sx={{ display: 'inline-flex', ml: 1 }}>
      <StatusChip
        tone="critical"
        label={intl.formatMessage(
          {
            id: 'orders.chip.late',
            defaultMessage:
              '{days, plural, one {# day late} other {# days late}}',
          },
          { days },
        )}
      />
    </Box>
  );
}

/**
 * Where Raise an order would be, for a role that cannot raise one: one
 * quiet line saying so, and whom to ask, the people Home's line and Your
 * access name (ADR-091, ADR-079).
 */
const NO_RAISE = defineMessages({
  ask: {
    id: 'orders.raise.ask',
    defaultMessage:
      'Your role does not include raising orders. To do more, ask {names}.',
  },
  none: {
    id: 'orders.raise.none',
    defaultMessage: 'Your role does not include raising orders.',
  },
});
