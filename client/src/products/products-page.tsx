import { Box, Button, MenuItem, Paper, Stack, TextField } from '@mui/material';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { defineMessages, useIntl } from 'react-intl';
import { Link as RouterLink, useLocation } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type {
  ProductCategoryList,
  ProductCounts,
  ProductPage,
  ProductSummary,
} from '../api/types.gen';
import { useCan } from '../auth/permissions';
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
import { LoadMoreButton } from '../components/load-more-button';
import { PageHeader } from '../components/page-header';
import { ShowingLine } from '../components/showing-line';
import { TableOrCards } from '../components/table-or-cards';
import { RevisionRefusalPage } from '../errors/revision-refusal-page';
import type { DiscontinuedShown, ItemSort } from '../lib/api-names';
import { HIDDEN } from '../lib/hidden';
import { OFFER_BACK } from '../lib/offer-back';
import { openDialog } from '../lib/open-dialog';
import { useCards } from '../lib/use-cards';
import { useKeysetList } from '../lib/use-keyset-list';
import { flag, id, oneOf, useListFilters } from '../lib/use-list-filters';
import { useListSearch, withSearch } from '../lib/use-list-search';
import {
  type ListSort,
  type SortOrder,
  useListSort,
  withSort,
} from '../lib/use-list-sort';
import { useResource } from '../lib/use-resource';
import { useRowReturn } from '../lib/use-row-return';
import { useTab } from '../lib/use-tab';
import { rem } from '../theme/rem';
import { CategoryFilter } from './category-filter';
import { CreateProductDialog } from './create-product-dialog';
import {
  categoryOptions,
  countOf,
  ITEM_SORTS,
  ITEM_TABS,
  itemsShown,
  type ItemTab,
  pathName,
  UNCATEGORISED,
} from './item-list';
import { ItemCards, ItemTable, type Ticks } from './item-rows';
import { ItemTabs } from './item-tabs';
import { itemTabLabel } from './product-types';
import { SeveralAtOnce } from './several-at-once';

/**
 * Products and their variants, generated from the server's OpenAPI document
 * (ADR-068), re-exported here for the files that import them from this page.
 */
export type { Variant, VariantTranslation } from '../api/types.gen';

/** The six types alone, in the tabs' order: which one Items opens on. */
const TYPE_TABS = ITEM_TABS.filter(
  (tab): tab is Exclude<ItemTab, 'all'> => tab !== 'all',
);

/**
 * Items' filters in the address (ADR-091, ADR-092), beside its tab, search
 * and sort: a category's id, which holds those under it, or
 * `uncategorised`; the discontinued items, hidden unless `only`, the
 * Discontinued chip, or `include`, which the top bar's Show all opens; and
 * `low`, the Low stock chip, the items low or out (ADR-093, 21a).
 */
const ADDRESS_FILTERS = {
  category: {
    read: (value: string | null) =>
      value === UNCATEGORISED ? value : id.read(value),
    write: id.write,
  },
  discontinued: oneOf<DiscontinuedShown>(['', 'only', 'include'], ''),
  low: flag,
};

/** Name, A to Z, unless a header is chosen (ADR-092). */
const BY_NAME: ListSort<ItemSort> = { key: 'name', order: 'asc' };

/**
 * The phone's Sort list (ADR-092): each column's own way first, the stock
 * least first, a date newest first.
 */
const PHONE_SORTS = defineMessages({
  'name:asc': { id: 'products.sort.name', defaultMessage: 'Name' },
  'category:asc': { id: 'products.category', defaultMessage: 'Category' },
  'stock:asc': {
    id: 'products.sort.stock',
    defaultMessage: 'On hand, least first',
  },
  'changed:desc': {
    id: 'products.sort.changed',
    defaultMessage: 'Last changed, newest first',
  },
  'added:desc': {
    id: 'products.sort.added',
    defaultMessage: 'Date added, newest first',
  },
});

/** Where Add item would be, for a role that cannot add one (ADR-091). */
const NO_ADD = defineMessages({
  ask: {
    id: 'products.add.ask',
    defaultMessage:
      'Your role does not include adding items. To do more, ask {names}.',
  },
  none: {
    id: 'products.add.none',
    defaultMessage: 'Your role does not include adding items.',
  },
});

/**
 * Items (ADR-092): everything the company keeps, by type and category.
 * Tabs for the types with their counts, the search, the category and
 * Discontinued; fifty rows at a time, each with its stock and status;
 * sorted by its headers. Every choice is in the address, so Back from an
 * item, a bookmark or a link lands on the list as it was.
 */
export function ProductsPage() {
  const intl = useIntl();
  const can = useCan();
  const phone = useCards();

  /**
   * The last counts read, kept while another tab's or search's first page
   * is on its way, so the tabs stay where they are; each count shows grey
   * until its own answer comes.
   */
  const [known, setKnown] = useState<ProductCounts | null>(null);

  // Products, or the first type the organization holds an item of.
  const opening: ItemTab = known
    ? (TYPE_TABS.find((tab) =>
        known.types.some((entry) => entry.type === tab),
      ) ?? 'good')
    : 'good';
  const [tab, setTab] = useTab<ItemTab>(ITEM_TABS, { fallback: opening });

  const [filters, setFilters] = useListFilters(ADDRESS_FILTERS);
  const { category, discontinued, low } = filters;
  const { text, setText, search } = useListSearch();
  const { key: entry } = useLocation();
  const {
    sort: chosen,
    header,
    set: setSort,
    clear: clearSort,
  } = useListSort(ITEM_SORTS, BY_NAME);
  const sort = chosen ?? BY_NAME;

  const query = new URLSearchParams();
  if (tab !== 'all') query.set('type', tab);
  if (category) query.set('category', category);
  if (discontinued) query.set('discontinued', discontinued);
  if (low) query.set('low', 'true');
  const filtered = query.toString();
  const path = withSort(
    withSearch(filtered ? `/products?${filtered}` : '/products', search),
    sort,
  );

  const {
    entries: items,
    first,
    error,
    refused,
    failed,
    loading,
    hasMore,
    loadingMore,
    loadMore,
    reload,
  } = useKeysetList<ProductSummary, ProductPage>(path, {
    cursor: 'cursor',
    keep: entry,
  });
  // Back finds the rows shown and focus on the one left from (#473).
  const { rowReturn } = useRowReturn();
  const counts = first?.counts ?? null;
  if (counts && counts !== known) setKnown(counts);

  const { data: tree, reload: reloadTree } = useResource<ProductCategoryList>(
    '/products/categories',
  );
  const options = tree
    ? categoryOptions(tree.categories, tab, discontinued, category)
    : [];
  const chosenCategory = options.find((option) => option.id === category);

  const [creating, setCreating] = useState(false);

  // Show 50 more: focus on the first new row once it is there.
  const firstNewRef = useRef<HTMLAnchorElement>(null);
  const [firstNew, setFirstNew] = useState<number | null>(null);
  useEffect(() => {
    if (firstNew !== null && (items?.length ?? 0) > firstNew) {
      firstNewRef.current?.focus();
    }
  }, [firstNew, items?.length]);
  const showMore = () => {
    setFirstNew(items?.length ?? 0);
    void loadMore();
  };
  const newRow =
    firstNew === null ? null : { index: firstNew, ref: firstNewRef };
  // The rows ticked for several at once, by id (ADR-092).
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set());

  // A new list starts with no row to focus, and nothing ticked: another
  // tab, search, filter or sort clears the ticks, so nothing unseen changes.
  const [readFor, setReadFor] = useState(path);
  if (readFor !== path) {
    setReadFor(path);
    setFirstNew(null);
    setTicked(new Set());
  }

  /** Each tab's count: this answer's, grey while it is read, "—" failed. */
  const count = (of: ItemTab) =>
    counts ? countOf(counts, of) : failed ? 'failed' : 'loading';

  // The types the organization holds, and the open one; All last.
  const tabs = ITEM_TABS.filter(
    (each) =>
      each === 'all' ||
      each === tab ||
      known?.types.some((entry) => entry.type === each),
  );

  if (refused) {
    return <RevisionRefusalPage failure={refused} onRetry={reload} />;
  }

  const canAdd = can('products.create');
  const total = counts ? countOf(counts, tab) : null;

  // Check boxes for whoever may change items; a Viewer has none (ADR-092).
  const ticks: Ticks | undefined = can('products.update')
    ? {
        ticked,
        onTick: (id, on) =>
          setTicked((was) => {
            const next = new Set(was);
            if (on) next.add(id);
            else next.delete(id);
            return next;
          }),
        onTickAll: (on) =>
          setTicked(new Set(on ? items?.map((item) => item.id) : [])),
      }
    : undefined;
  const filtersOn = (category ? 1 : 0) + (discontinued ? 1 : 0) + (low ? 1 : 0);

  const categoryFilter = (fullWidth: boolean) => (
    <CategoryFilter
      options={options}
      uncategorisedCount={
        tree ? itemsShown(tree.uncategorised, tab, discontinued) : undefined
      }
      value={category && (tree || category === UNCATEGORISED) ? category : ''}
      onChange={(next) => setFilters({ category: next })}
      fullWidth={fullWidth}
    />
  );

  const discontinuedLabel = intl.formatMessage({
    id: 'products.discontinued',
    defaultMessage: 'Discontinued',
  });
  // The row's pill above a wider list, and the sheet's on a phone.
  const discontinuedFilter: QuickFilter = {
    id: 'discontinued',
    label: discontinuedLabel,
    count: counts?.discontinued,
    of: 'item',
    pressed: discontinued === 'only',
    onToggle: () =>
      setFilters({ discontinued: discontinued === 'only' ? '' : 'only' }),
  };

  // Beside it, the items low or out, as Home's tile and Reorder count
  // codes (ADR-093, 21a); its count with the other filters on, saying it
  // counts items (108a).
  const lowLabel = intl.formatMessage({
    id: 'inventory.reorder.filter.low',
    defaultMessage: 'Low stock',
  });
  const lowFilter: QuickFilter = {
    id: 'low',
    label: lowLabel,
    count: counts?.low,
    of: 'item',
    pressed: low,
    onToggle: () => setFilters({ low: !low }),
  };

  const categoryLabel =
    category === UNCATEGORISED
      ? intl.formatMessage({
          id: 'products.category.none',
          defaultMessage: 'Uncategorised',
        })
      : chosenCategory
        ? pathName(chosenCategory.path)
        : intl.formatMessage({
            id: 'products.category',
            defaultMessage: 'Category',
          });
  const discontinuedIncludedLabel = intl.formatMessage({
    id: 'products.discontinuedIncluded',
    defaultMessage: 'Discontinued included',
  });
  // What No results names (#569): every filter on, as its chip or pill.
  const filterNames = [
    category !== '' && categoryLabel,
    discontinued === 'only' && discontinuedLabel,
    discontinued === 'include' && discontinuedIncludedLabel,
    low && lowLabel,
  ].filter((name): name is string => !!name);

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[]}
        title={intl.formatMessage({
          id: 'layout.nav.products',
          defaultMessage: 'Items',
        })}
        subtitle={intl.formatMessage({
          id: 'products.subtitle',
          defaultMessage: 'Everything the company buys, sells, makes and uses',
        })}
        actions={
          <>
            {/* Every row the list's query matches, not the rows loaded
                (ADR-057, ADR-092). */}
            <ExportButton
              path={path.replace('/products', '/products/export')}
            />
            {/* Reference data for recipes, so it hangs off the catalogue
                as well as the menu's records (ADR-091). */}
            {can('product_licences.view') && (
              <Button
                variant="text"
                component={RouterLink}
                to="/licences"
                state={OFFER_BACK}
              >
                {intl.formatMessage({
                  id: 'products.licences',
                  defaultMessage: 'Licences',
                })}
              </Button>
            )}
            {/* Hidden without products.create — display only, since the
                403 is the actual control (ADR-016); one quiet line in its
                place says whom to ask (ADR-091). */}
            {canAdd ? (
              <Button onClick={openDialog(() => setCreating(true))}>
                {intl.formatMessage({
                  id: 'products.add',
                  defaultMessage: 'Add item',
                })}
              </Button>
            ) : (
              <Box sx={{ maxWidth: rem(480) }}>
                <WhomToAskRead {...NO_ADD} />
              </Box>
            )}
          </>
        }
      />

      <ItemTabs tabs={tabs} current={tab} onChoose={setTab} count={count} />

      <FilterRow
        search={{
          label: intl.formatMessage({
            id: 'products.search',
            defaultMessage: 'Search by name or code',
          }),
          value: text,
          onChange: setText,
        }}
        quick={phone ? [] : [lowFilter, discontinuedFilter]}
      >
        {/* On a phone the category, the sort and Discontinued go in the
            Filters button's sheet (ADR-093, #481); Clear clears the
            filters with the sort, in one write. */}
        {phone ? (
          <FiltersButton
            on={filtersOn}
            shown={total}
            onClear={() =>
              clearSort({ category: null, discontinued: null, low: null })
            }
          >
            {categoryFilter(true)}
            <TextField
              select
              size="small"
              id="items-sort"
              label={intl.formatMessage({
                id: 'products.sort',
                defaultMessage: 'Sort',
              })}
              // A header's other way, Name Z to A, shows as its column.
              value={
                `${sort.key}:${sort.order}` in PHONE_SORTS
                  ? `${sort.key}:${sort.order}`
                  : (Object.keys(PHONE_SORTS).find((value) =>
                      value.startsWith(`${sort.key}:`),
                    ) ?? 'name:asc')
              }
              onChange={(event) => {
                const [key, order] = event.target.value.split(':') as [
                  ItemSort,
                  SortOrder,
                ];
                setSort(key, order);
              }}
            >
              {Object.entries(PHONE_SORTS).map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {intl.formatMessage(label)}
                </MenuItem>
              ))}
            </TextField>
            <QuickFilterPill
              filter={lowFilter}
              sx={{ alignSelf: 'flex-start' }}
            />
            <QuickFilterPill
              filter={discontinuedFilter}
              sx={{ alignSelf: 'flex-start' }}
            />
          </FiltersButton>
        ) : (
          categoryFilter(false)
        )}
      </FilterRow>

      {/* What the list holds that no button shows, each removable: the
          category chosen, and the discontinued items Show all included. */}
      <FilterChips
        chips={[
          category !== '' && {
            id: 'category',
            label: categoryLabel,
            onRemove: () => setFilters({ category: '' }),
          },
          discontinued === 'include' && {
            id: 'discontinued-included',
            label: discontinuedIncludedLabel,
            onRemove: () => setFilters({ discontinued: '' }),
          },
          phone &&
            discontinued === 'only' && {
              id: 'discontinued-only',
              label: discontinuedLabel,
              onRemove: () => setFilters({ discontinued: '' }),
            },
          phone &&
            low && {
              id: 'low',
              label: lowLabel,
              onRemove: () => setFilters({ low: false }),
            },
        ]}
      />

      {ticks && (
        <SeveralAtOnce
          ticked={items?.filter((item) => ticked.has(item.id)) ?? []}
          shown={items?.length ?? 0}
          categories={tree?.categories ?? []}
          onTickAll={() => ticks.onTickAll(true)}
          onClear={() => setTicked(new Set())}
          onChanged={() => {
            setTicked(new Set());
            reload();
            void reloadTree();
          }}
        />
      )}

      {loading && (
        <Box role="status" sx={HIDDEN}>
          {intl.formatMessage({
            id: 'products.loading',
            defaultMessage: 'Loading items…',
          })}
        </Box>
      )}

      {/* The list's part alone says it could not be read, with Try again;
          the tabs, the search and the filters stay. */}
      {failed && <ListError error={error} onRetry={reload} />}

      {!failed && (
        <Paper variant="outlined">
          {loading || items?.length ? (
            <TableOrCards
              loading={loading}
              cards={
                <ItemCards
                  items={items}
                  ticks={ticks}
                  withType={tab === 'all'}
                  firstNew={newRow}
                  rowReturn={rowReturn}
                />
              }
              table={
                <ItemTable
                  items={items}
                  loading={loading}
                  withType={tab === 'all'}
                  sort={sort}
                  header={header}
                  onDate={(key) => setSort(key, 'desc')}
                  ticks={ticks}
                  firstNew={newRow}
                  rowReturn={rowReturn}
                />
              }
            />
          ) : (
            <ItemsEmpty
              search={search}
              filters={filterNames}
              uncategorised={category === UNCATEGORISED}
              onShowAll={() => {
                setText('');
                setFilters({ category: '', discontinued: '', low: false });
              }}
              tab={tab}
              counts={counts}
              onTab={setTab}
              onClearSearch={() => setText('')}
              canAdd={canAdd}
              add={
                canAdd && !search && filtersOn === 0 && known?.all === 0 ? (
                  <Button onClick={openDialog(() => setCreating(true))}>
                    {intl.formatMessage({
                      id: 'products.add',
                      defaultMessage: 'Add item',
                    })}
                  </Button>
                ) : undefined
              }
            />
          )}
        </Paper>
      )}

      {/* How many of the tab's are shown, always (#638), and Show 50 more;
          failing, the rows stay, with a line saying so and Try again
          (#544). */}
      {!failed && items && (
        <LoadMoreButton
          hasMore={hasMore}
          loading={loadingMore}
          failed={!!error}
          pageSize={50}
          onLoadMore={showMore}
          before={
            items.length > 0 && (
              <ShowingLine
                shown={items.length}
                total={total}
                more={hasMore}
                of="item"
              />
            )
          }
        />
      )}

      {/* Its type from the open tab, none from All (ADR-092); once added,
          the new item's page opens in the list's place. */}
      {creating && (
        <CreateProductDialog
          type={tab === 'all' ? null : tab}
          categories={tree?.categories ?? []}
          onClose={() => setCreating(false)}
        />
      )}
    </Stack>
  );
}

/**
 * The list with nothing to show (ADR-092): no items yet, with Add item;
 * a search with no match on this tab, saying where the matches are with
 * a button there; or nothing matching the filters, speaking of a search
 * only when there is one (#306's 34), with Show all items as its way
 * out. A search with filters on names them, and Show all items clears
 * the search with them (#569). Uncategorised emptied by the last item
 * moved says so, of the open tab's type.
 */
function ItemsEmpty({
  search,
  filters,
  uncategorised,
  onShowAll,
  tab,
  counts,
  onTab,
  onClearSearch,
  canAdd,
  add,
}: {
  search: string;
  /** The names of the filters on, each as its chip or pill shows it. */
  filters: string[];
  uncategorised: boolean;
  onShowAll: () => void;
  tab: ItemTab;
  counts: ProductCounts | null;
  onTab: (tab: ItemTab) => void;
  onClearSearch: () => void;
  /** Whether the reader may add items: a Viewer is not told to. */
  canAdd: boolean;
  add: ReactNode;
}) {
  const intl = useIntl();
  const elsewhere =
    search && counts
      ? TYPE_TABS.find((other) => other !== tab && countOf(counts, other) > 0)
      : undefined;
  const filtered = filters.length > 0;
  const named = intl.formatList(filters, { type: 'conjunction' });

  if (search) {
    return (
      <EmptyState
        action={
          <>
            {elsewhere && (
              <Button variant="outlined" onClick={() => onTab(elsewhere)}>
                {intl.formatMessage(
                  {
                    id: 'products.empty.seeIn',
                    defaultMessage: 'See in {tab}',
                  },
                  { tab: itemTabLabel(elsewhere, intl) },
                )}
              </Button>
            )}
            {filtered ? (
              <Button variant="text" onClick={onShowAll}>
                {intl.formatMessage({
                  id: 'products.empty.showAll',
                  defaultMessage: 'Show all items',
                })}
              </Button>
            ) : (
              <Button variant="text" onClick={onClearSearch}>
                {intl.formatMessage({
                  id: 'products.empty.clearSearch',
                  defaultMessage: 'Clear search',
                })}
              </Button>
            )}
          </>
        }
      >
        {elsewhere && counts && filtered
          ? intl.formatMessage(
              {
                id: 'products.empty.elsewhereFiltered',
                defaultMessage:
                  'Nothing in {tab} matches “{search}” with {filters} on. {count, plural, one {# item} other {# items}} in {other} {count, plural, one {matches} other {match}}.',
              },
              {
                tab: itemTabLabel(tab, intl),
                search,
                filters: named,
                count: countOf(counts, elsewhere),
                other: itemTabLabel(elsewhere, intl),
              },
            )
          : elsewhere && counts
            ? intl.formatMessage(
                {
                  id: 'products.empty.elsewhere',
                  defaultMessage:
                    'Nothing in {tab} matches “{search}”. {count, plural, one {# item} other {# items}} in {other} {count, plural, one {matches} other {match}}.',
                },
                {
                  tab: itemTabLabel(tab, intl),
                  search,
                  count: countOf(counts, elsewhere),
                  other: itemTabLabel(elsewhere, intl),
                },
              )
            : filtered
              ? intl.formatMessage(
                  {
                    id: 'products.empty.noMatchFiltered',
                    defaultMessage:
                      'Nothing matches “{search}” with {filters} on.',
                  },
                  { search, filters: named },
                )
              : intl.formatMessage({
                  id: 'products.empty.noMatch',
                  defaultMessage: 'Nothing matches that search.',
                })}
      </EmptyState>
    );
  }

  if (filtered) {
    return (
      <EmptyState
        action={
          <Button variant="outlined" onClick={onShowAll}>
            {intl.formatMessage({
              id: 'products.empty.showAll',
              defaultMessage: 'Show all items',
            })}
          </Button>
        }
      >
        {/* What it counts: the open tab's type, or on All the whole
            list (#591). */}
        {uncategorised
          ? intl.formatMessage(
              {
                id: 'products.empty.allCategorised',
                defaultMessage:
                  '{type, select, good {Every product has a category.} material {Every raw material has a category.} packaging {All packaging has a category.} supply {Every supply has a category.} sample {Every sample has a category.} equipment {All equipment has a category.} other {Every item has a category.}}',
              },
              { type: tab },
            )
          : intl.formatMessage({
              id: 'products.empty.filtered',
              defaultMessage: 'No items match these filters.',
            })}
      </EmptyState>
    );
  }

  const none = counts?.all === 0 || !counts;

  // Whoever may only read is told what is there, not to add; the line in
  // Add item's place says whom to ask (ADR-092).
  if (!canAdd) {
    return (
      <EmptyState>
        {none
          ? intl.formatMessage({
              id: 'products.emptyRead',
              defaultMessage: 'No items yet.',
            })
          : intl.formatMessage({
              id: 'products.empty.tab',
              defaultMessage: 'Nothing on this tab yet.',
            })}
      </EmptyState>
    );
  }

  return (
    <EmptyState action={add} learnMore={{ guide: 'items', section: 'add' }}>
      {none
        ? intl.formatMessage({
            id: 'products.empty',
            defaultMessage:
              'No items yet. Add what you sell first, or the raw materials you make it from.',
          })
        : intl.formatMessage({
            id: 'products.empty.tab',
            defaultMessage: 'Nothing on this tab yet.',
          })}
    </EmptyState>
  );
}
