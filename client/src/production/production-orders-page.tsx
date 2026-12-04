import {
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
import { useState } from 'react';
import { useIntl } from 'react-intl';
import {
  Link as RouterLink,
  useLocation,
  useSearchParams,
} from 'react-router-dom';

import type { RunListEntry } from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { DateRangeFilter } from '../components/date-range-filter';
import { EmptyState } from '../components/empty-state';
import { FilterRow } from '../components/filter-row';
import { ListError } from '../components/list-error';
import { ListTable } from '../components/list-table';
import { LoadMoreButton } from '../components/load-more-button';
import { NAME_COLUMN } from '../components/name-column';
import { NUMBER_COLUMN } from '../components/number-column';
import { PageHeader } from '../components/page-header';
import { PlaceholderRows } from '../components/placeholder-rows';
import { Reference } from '../components/reference';
import { StatusChip } from '../components/status-chip';
import { RevisionRefusalPage } from '../errors/revision-refusal-page';
import { rangeWords } from '../inventory/when-words';
import type { RunStatus } from '../lib/api-names';
import { withInstants } from '../lib/date-range';
import { displayQuantity, formatDate, itemName, NO_VALUE } from '../lib/format';
import { openDialog } from '../lib/open-dialog';
import { useKeysetList } from '../lib/use-keyset-list';
import { day, oneOf, useListFilters } from '../lib/use-list-filters';
import { useListSearch, withSearch } from '../lib/use-list-search';
import { STATUS_TONES } from '../theme/status';
import { CreateRunDialog } from './create-run-dialog';
import { RUN_STATUSES, runStatusLabel } from './status';

/** The first page for a filter; '' is every status. */
function query(filter: RunStatus | ''): string {
  return filter
    ? `/production-orders?${new URLSearchParams({ status: filter }).toString()}`
    : '/production-orders';
}

/**
 * The list's filters, in the address (ADR-091): Home's tile opens the runs
 * in progress, `?status=released`, and what is pressed here is kept there,
 * with the days the runs were made, `from` and `to`; every status by
 * default.
 */
const ADDRESS_FILTERS = {
  status: oneOf<RunStatus | ''>(['', ...RUN_STATUSES], ''),
  from: day,
  to: day,
};

export function ProductionOrdersPage() {
  const intl = useIntl();
  const can = useCan();

  const [filters, setFilters] = useListFilters(ADDRESS_FILTERS);
  const filter = filters.status;
  const { text, setText, search } = useListSearch();
  // When made, the reader's days as instants (ADR-057).
  const range = { from: filters.from, to: filters.to };
  const [creating, setCreating] = useState(false);

  const canCreate = can('production.create');
  // Home's Plan a run opens it through the address, ?plan. Closing takes
  // it off, so Back or a reload does not open it again (#502).
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const asked = canCreate && params.has('plan');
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
  } = useKeysetList<RunListEntry>(
    withInstants(withSearch(query(filter), search), range),
  );

  const created = intl.formatMessage({
    id: 'production.created',
    defaultMessage: 'Created',
  });
  // What No results names: every filter on, as its button or field shows
  // it (the design language's five states).
  const filterNames = [
    filter && runStatusLabel(filter),
    (range.from || range.to) &&
      intl.formatMessage(
        { id: 'production.empty.created', defaultMessage: 'Created {days}' },
        { days: rangeWords(range, intl) },
      ),
  ].filter((name): name is string => !!name);
  // Every filter and the search in one press, onto All.
  const showAll = () => {
    setText('');
    setFilters({ status: '', from: undefined, to: undefined });
  };

  if (refused) {
    return <RevisionRefusalPage failure={refused} onRetry={reload} />;
  }

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[]}
        title={intl.formatMessage({
          id: 'layout.nav.production',
          defaultMessage: 'Production',
        })}
        actions={
          canCreate && (
            <Button onClick={openDialog(() => setCreating(true))}>
              {intl.formatMessage({
                id: 'production.plan',
                defaultMessage: 'Plan a run',
              })}
            </Button>
          )
        }
      />

      {/* The one filter row (ADR-055): All and each status, as buttons. */}
      <FilterRow
        search={{
          label: intl.formatMessage({
            id: 'inventory.search',
            defaultMessage: 'Search',
          }),
          value: text,
          onChange: setText,
        }}
        quick={[
          {
            id: 'all',
            label: intl.formatMessage({
              id: 'invoices.filter.all',
              defaultMessage: 'All',
            }),
            pressed: filter === '',
            onToggle: () => setFilters({ status: '' }),
          },
          ...RUN_STATUSES.map((status) => ({
            id: status,
            label: runStatusLabel(status),
            pressed: filter === status,
            onToggle: () => setFilters({ status }),
          })),
        ]}
      >
        <DateRangeFilter
          label={created}
          value={range}
          onChange={(next) => setFilters({ from: next.from, to: next.to })}
        />
      </FilterRow>

      <ListError error={error} onRetry={failed ? reload : undefined} />

      {/* The table's head stays while the rows are read (the design
          language's Loading). */}
      {(loading || !!items?.length) && (
        <>
          <Paper variant="outlined">
            <ListTable
              label={intl.formatMessage({
                id: 'layout.nav.production',
                defaultMessage: 'Production',
              })}
              size="small"
            >
              <TableHead>
                <TableRow>
                  {/* What names a run: it has no number of its own, and
                      its reference is optional (#783). */}
                  <TableCell {...NAME_COLUMN}>
                    {intl.formatMessage({
                      id: 'inventory.item',
                      defaultMessage: 'Item',
                    })}
                  </TableCell>
                  <TableCell>
                    {intl.formatMessage({
                      id: 'orders.reference',
                      defaultMessage: 'Reference',
                    })}
                  </TableCell>
                  <TableCell>
                    {intl.formatMessage({
                      id: 'common.status',
                      defaultMessage: 'Status',
                    })}
                  </TableCell>
                  <TableCell {...NUMBER_COLUMN}>
                    {intl.formatMessage({
                      id: 'inventory.quantity',
                      defaultMessage: 'Quantity',
                    })}
                  </TableCell>
                  <TableCell {...NUMBER_COLUMN}>
                    {intl.formatMessage({
                      id: 'production.produced',
                      defaultMessage: 'Produced',
                    })}
                  </TableCell>
                  <TableCell>
                    {intl.formatMessage({
                      id: 'production.madeBy',
                      defaultMessage: 'Made by',
                    })}
                  </TableCell>
                  {/* The day the run was made, the list's order: a run has
                      no planned day of its own (#783). */}
                  <TableCell>{created}</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>

              <TableBody>
                {loading && <PlaceholderRows columns={8} />}
                {items?.map((run) => (
                  <TableRow key={run.id} hover>
                    {/* The name first, its code grey under it, as every
                        list of items reads (the design language's Rows). */}
                    <TableCell>
                      <Typography variant="body2">
                        {itemName(run.productName, run.variantName)}
                      </Typography>
                      <Typography
                        variant="body2"
                        sx={{ color: 'text.secondary' }}
                      >
                        <Reference>{run.sku}</Reference>
                      </Typography>
                    </TableCell>
                    <TableCell>{run.reference ?? NO_VALUE}</TableCell>
                    <TableCell>
                      <StatusChip
                        tone={STATUS_TONES.run[run.status]}
                        label={runStatusLabel(run.status)}
                      />
                    </TableCell>
                    <TableCell align="right">
                      {displayQuantity(run.quantityPlanned)}
                    </TableCell>
                    {/* Produced is not a percentage of planned. A batch
                        yielding 980 against 1000 is finished, not 98% done
                        (ADR-032), so showing a bar would imply a shortfall
                        that is not one. */}
                    <TableCell align="right">
                      {displayQuantity(run.quantityProduced)}
                    </TableCell>
                    <TableCell>
                      {run.partnerId
                        ? intl.formatMessage({
                            id: 'production.contract',
                            defaultMessage: 'Contract manufacturer',
                          })
                        : intl.formatMessage({
                            id: 'production.inHouse',
                            defaultMessage: 'In house',
                          })}
                    </TableCell>
                    <TableCell>{formatDate(run.createdAt)}</TableCell>
                    <TableCell align="right">
                      <Link
                        component={RouterLink}
                        to={`/production/${run.id}`}
                        variant="body2"
                      >
                        {intl.formatMessage({
                          id: 'production.open',
                          defaultMessage: 'Open',
                        })}
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </ListTable>
          </Paper>

          <LoadMoreButton
            hasMore={hasMore}
            loading={loadingMore}
            onLoadMore={loadMore}
          />
        </>
      )}

      {items?.length === 0 && (
        <Paper variant="outlined">
          <EmptyState
            learnMore={{ guide: 'production', section: 'plan' }}
            action={
              search || filterNames.length > 0 ? (
                <Button variant="text" onClick={showAll}>
                  {intl.formatMessage({
                    id: 'production.empty.showAll',
                    defaultMessage: 'Show all runs',
                  })}
                </Button>
              ) : undefined
            }
          >
            {search && filterNames.length > 0
              ? intl.formatMessage(
                  {
                    id: 'production.empty.noMatchFiltered',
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
                : filterNames.length > 0
                  ? intl.formatMessage(
                      {
                        id: 'production.empty.noneMatch',
                        defaultMessage: 'No runs match: {filters}.',
                      },
                      { filters: intl.formatList(filterNames) },
                    )
                  : intl.formatMessage({
                      id: 'production.empty',
                      defaultMessage:
                        'Nothing here. A run consumes components and produces a finished item — it needs a recipe first, which lives on the item’s page.',
                    })}
          </EmptyState>
        </Paper>
      )}

      <CreateRunDialog
        open={creating || asked}
        canSeePartners={can('partners.view')}
        onClose={() => {
          setCreating(false);
          if (asked) {
            setParams(
              (current) => {
                const next = new URLSearchParams(current);
                next.delete('plan');
                return next;
              },
              // The link's state kept, so Back stays (#341).
              { replace: true, state: location.state },
            );
          }
        }}
        onCreated={() => {
          // Back to All so the new run, which is a draft, is certainly in
          // view. Already on All, the rows stay up while the first page is
          // read again; from another filter it is a new list, read afresh.
          setFilters({ status: '' });
          reload();
        }}
      />
    </Stack>
  );
}
