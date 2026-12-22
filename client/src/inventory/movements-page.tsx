import {
  Box,
  Button,
  MenuItem,
  Paper,
  Stack,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useEffect, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
import { useLocation, useNavigate } from 'react-router-dom';

import { WhomToAskRead } from '../account/whom-to-ask';
import type {
  CountSheetEnvelope,
  LentRecordEnvelope,
  LotTrace,
  Movement,
  MovementPage,
  OrderDetail,
  StockVariant,
  SupplierReturnEnvelope,
  VariantOption,
} from '../api/types.gen';
import { useCan } from '../auth/permissions';
import { EmptyState } from '../components/empty-state';
import { ExportButton } from '../components/export-button';
import { FilterChips } from '../components/filter-chips';
import { FilterRow } from '../components/filter-row';
import { FiltersButton } from '../components/filters-button';
import { ListError } from '../components/list-error';
import { ListTable } from '../components/list-table';
import { LoadMoreButton } from '../components/load-more-button';
import { NAME_COLUMN } from '../components/name-column';
import { PageHeader } from '../components/page-header';
import { PlaceholderRows } from '../components/placeholder-rows';
import { SelectField } from '../components/select-field';
import { SortHeader } from '../components/sort-header';
import { TableOrCards } from '../components/table-or-cards';
import { RevisionRefusalPage } from '../errors/revision-refusal-page';
import { withQuery } from '../lib/api';
import type { LentRecordKind } from '../lib/api-names';
import { withInstants } from '../lib/date-range';
import { formatDay, itemName } from '../lib/format';
import { OFFER_BACK } from '../lib/offer-back';
import { organizationToday } from '../lib/time-zone';
import { useCards } from '../lib/use-cards';
import { useKeysetList } from '../lib/use-keyset-list';
import {
  day,
  dayRangeProps,
  id,
  oneOf,
  useAddressWrite,
  useListFilters,
} from '../lib/use-list-filters';
import {
  type ListSort,
  type SortOrder,
  useListSort,
} from '../lib/use-list-sort';
import { useLocations } from '../lib/use-locations';
import { useResource } from '../lib/use-resource';
import { useRowReturn } from '../lib/use-row-return';
import { useVariants } from '../lib/use-variants';
import { placeInSentence, placeLabel } from '../locations/holders';
import { leavesOf } from '../locations/tree';
import { NO_RECEIVE } from '../products/receive-line';
import { displayWithUnit } from '../products/units';
import { BIG_FIGURE } from '../theme/figure';
import { rem } from '../theme/rem';
import { type MovementColumns, movementHeadCount } from './describe-movement';
import {
  MovementCard,
  MovementCells,
  MovementHeads,
  MovementItem,
  MovementWhen,
} from './movement-cells';
import { MovementFinder } from './movement-finder';
import {
  inSentence,
  MOVEMENT_HEADINGS,
  MOVEMENT_REASONS,
  reasonLabel,
} from './movement-reasons';
import { PlaceFilter } from './place-filter';
import { PlacesHidden } from './places-hidden';
import { WhenMenu } from './when-menu';
import { rangeWords } from './when-words';

const PAGE_SIZE = 25;

/**
 * Movements' state in the address (ADR-093, R10; 95a), each filter by the
 * name the API takes and an id, never a code, since a code can change:
 * the item, the place, the lot, the order, the supplier return (ADR-098,
 * R8), the lent record, the count sheet (ADR-101, R9), the reason, and the
 * When range's first and last day, both included, in the organization's
 * days. `sort` and `order` are the sort's (useListSort).
 */
const ADDRESS_FILTERS = {
  variantId: id,
  locationId: id,
  lotId: id,
  orderId: id,
  supplierReturnId: id,
  lentRecordId: id,
  countSheetId: id,
  reason: oneOf<(typeof MOVEMENT_REASONS)[number] | ''>(
    ['', ...MOVEMENT_REASONS],
    '',
  ),
  from: day,
  until: day,
};

/** Newest first, the log's own order; When pressed, oldest first. */
const NEWEST: ListSort<'when'> = { key: 'when', order: 'desc' };

/**
 * Everything that has moved, newest first (ADR-093, R9 to R14, R21, R24,
 * R34): a log, filtered in the address, that reads as a stock card for
 * one code, In, Out and the balance after each row, with a date range's
 * Opening, In, Out and Closing above it.
 *
 * Gated on stock.view and nothing narrower: each part beyond the ledger
 * comes only as its reader may see it, the places with locations.view
 * and each document with orders.view or production.view, which the
 * server decides (96a, 55a).
 */
export function MovementsPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const { key: entry } = useLocation();
  const can = useCan();
  const phone = useCards();
  const seesPlaces = can('locations.view');
  const seesOrders = can('orders.view');
  // Silent if it fails: the filter degrades to an empty picker, and the
  // table below is the point of the page.
  const { variants, answered: listed } = useVariants(true);
  const { locations, holderPlaces, answered, failure } =
    useLocations(seesPlaces);
  // Stock sits only at leaves (ADR-024), retired ones keeping their
  // history, so nothing else can be a row's place; or at a place that
  // stands for whoever holds goods lent, in a group of its own (ADR-099).
  const leaves = leavesOf(locations);
  const filterable = [...leaves, ...holderPlaces];

  const [filters, setFilters] = useListFilters(ADDRESS_FILTERS);
  const writeAddress = useAddressWrite();
  const { variantId, lotId, reason } = filters;
  // A filter the reader cannot use is ignored, as Stock's address is
  // (stock-tab.tsx; ADR-093, 95a and 96a): a place without
  // locations.view, or one no stock can sit at once the places are
  // read, reads Everywhere; an order or a supplier return without
  // orders.view, which the server would refuse, every movement, with no
  // chip.
  const locationId =
    seesPlaces &&
    (!answered ||
      failure !== null ||
      filterable.some((location) => location.id === filters.locationId))
      ? filters.locationId
      : '';
  const place =
    filterable.find((location) => location.id === locationId) ?? null;
  const orderId = seesOrders ? filters.orderId : '';
  const supplierReturnId = seesOrders ? filters.supplierReturnId : '';
  // A lent record's, for whoever may see stock, as its page (ADR-099, R10).
  // A count sheet's the same (ADR-101, R9).
  const { lentRecordId, countSheetId } = filters;
  // A document's movements, an order's, a supplier return's, a lent
  // record's or a count sheet's, keep In and Out alone, as the server's
  // cardOf reads them.
  const ofDocument =
    !!orderId || !!supplierReturnId || !!lentRecordId || !!countSheetId;
  const range = dayRangeProps(filters, setFilters, {
    from: 'from',
    to: 'until',
  });
  const { sort, header, set: setSort } = useListSort(['when'], NEWEST);
  const oldestFirst = sort?.order === 'asc';

  // As the server's cardOf reads the same filters (movement-view.ts):
  // one code, a variant or its lot, is a stock card; a reason or a
  // document keeps In and Out alone (91a, R24); several items, the change.
  const oneCode = !!variantId || !!lotId;
  const columns: MovementColumns = {
    figures:
      oneCode && !reason && !ofDocument
        ? 'balance'
        : oneCode || ofDocument
          ? 'inOut'
          : 'change',
    places: seesPlaces,
  };

  const query = {
    variantId: variantId || undefined,
    locationId: locationId || undefined,
    lotId: lotId || undefined,
    orderId: orderId || undefined,
    supplierReturnId: supplierReturnId || undefined,
    lentRecordId: lentRecordId || undefined,
    countSheetId: countSheetId || undefined,
    reason: reason || undefined,
  };
  /**
   * Read again when a filter changes, never filtered in memory: the list
   * is paged, so an in-memory filter would narrow the page in hand alone
   * and quietly hide everything past it. When as the reader's days in
   * the organization's (ADR-057, ADR-072).
   */
  const list = useKeysetList<Movement, MovementPage>(
    withInstants(
      withQuery('/stock/movements', {
        limit: String(PAGE_SIZE),
        ...query,
        order: oldestFirst ? 'asc' : undefined,
      }),
      range.value,
    ),
    // The rows shown kept for Back, which reads them again (#473).
    { keep: entry },
  );
  const { rowReturn } = useRowReturn();
  const rows = list.entries;
  // Show 25 more: focus on the first new row once it is there, its first
  // link, or the row itself where it has none (106a), as Items does.
  const tableRows = useRef<HTMLTableSectionElement>(null);
  const cardRows = useRef<HTMLUListElement>(null);
  const [firstNew, setFirstNew] = useState<number | null>(null);
  useEffect(() => {
    if (firstNew === null || (rows?.length ?? 0) <= firstNew) return;
    const row = (tableRows.current ?? cardRows.current)?.children[firstNew];
    if (!(row instanceof HTMLElement)) return;
    const link = row.querySelector<HTMLElement>('a[href]');
    if (link) {
      link.focus();
    } else {
      row.tabIndex = -1;
      row.focus();
    }
  }, [firstNew, rows?.length]);
  const showMore = () => {
    setFirstNew(rows?.length ?? 0);
    void list.loadMore();
  };
  const period = list.first?.period ?? null;
  // A range that runs past today closes at today's on hand, so Closing
  // is dated today, never the range's end, which reads as a forecast
  // (review 11).
  const today = organizationToday();
  const closingDay =
    filters.until && filters.until < today ? filters.until : today;

  // The chips' names, from the rows; the lot's and the order's own read
  // when none is listed, as Stock names its item (ADR-093, R24; review
  // 31): the lot's from its trace, which stock.view reads as Movements.
  const listedLot =
    rows?.find((row) => row.lotId === lotId && row.lotCode)?.lotCode ?? null;
  const readLot =
    useResource<LotTrace>(
      lotId && rows?.length === 0 ? `/stock/lots/${lotId}/trace` : null,
    ).data?.lot.code ?? null;
  const lotCode = listedLot ?? readLot;
  const listedOrder =
    rows?.find((row) => row.document?.id === orderId)?.document?.number ?? null;
  const readOrder =
    useResource<OrderDetail>(
      orderId && rows?.length === 0 ? `/orders/${orderId}` : null,
    ).data?.number ?? null;
  const orderNumber = listedOrder ?? readOrder;
  const listedReturn =
    rows?.find(
      (row) =>
        row.document?.kind === 'supplierReturn' &&
        row.document.id === supplierReturnId,
    )?.document?.number ?? null;
  const readReturn =
    useResource<SupplierReturnEnvelope>(
      supplierReturnId && rows?.length === 0
        ? `/supplier-returns/${supplierReturnId}`
        : null,
    ).data?.supplierReturn.number ?? null;
  const returnNumber = listedReturn ?? readReturn;
  // A record's own move names it, and so does a sale reported from it,
  // whose rows' document is the sale (CS28a): a period with only those
  // still names the record by its kind (review 6). Read when no row does.
  const listedRecord = listedRecordOf(rows, lentRecordId);
  const readRecord =
    useResource<LentRecordEnvelope>(
      lentRecordId && rows && !listedRecord
        ? `/lent-records/${lentRecordId}`
        : null,
    ).data?.lentRecord ?? null;
  const recordNumber = listedRecord?.number ?? readRecord?.number ?? null;
  // The chip names a consignment record by its kind (ADR-099, amended).
  const recordConsigned =
    (listedRecord?.kind ?? readRecord?.kind) === 'consignment';
  const listedSheet =
    rows?.find(
      (row) =>
        row.document?.kind === 'countSheet' && row.document.id === countSheetId,
    )?.document?.number ?? null;
  const readSheet =
    useResource<CountSheetEnvelope>(
      countSheetId && rows?.length === 0
        ? `/count-sheets/${countSheetId}`
        : null,
    ).data?.countSheet.number ?? null;
  const sheetNumber = listedSheet ?? readSheet;
  // A code the picker does not list, an archived one opened from Where
  // it stands, named from its rows (review 32), and kept while a filter
  // added after leaves none to name it.
  const inPicker = variants.some((each) => each.id === variantId);
  const fromRows = inPicker
    ? undefined
    : rows?.find((row) => row.variantId === variantId);
  // By its names alone: whether it tracks lots is not told by a row,
  // whose stock may be from before its lots (ADR-094), and the chip reads
  // nothing of it.
  const [named, setNamed] = useState<Omit<
    VariantOption,
    'tracksLots' | 'productId' | 'hasActiveRecipe'
  > | null>(null);
  if (fromRows && named?.id !== fromRows.variantId) {
    setNamed({
      id: fromRows.variantId,
      sku: fromRows.currentSku,
      productName: fromRows.productName,
      variantName: fromRows.variantName,
      type: fromRows.type,
      unitOfMeasure: fromRows.unitOfMeasure,
    });
  }
  const unlisted = variantId && named?.id === variantId ? named : null;
  // Named by its own read when neither the picker, once answered, nor a
  // row names it, a discontinued code with nothing in the days chosen
  // (133b), under stock.view as Movements is, and said discontinued.
  const readCode =
    useResource<StockVariant>(
      variantId && listed && !inPicker && !unlisted && rows?.length === 0
        ? `/stock/variants/${variantId}`
        : null,
    ).data ?? null;
  const variant =
    variants.find((each) => each.id === variantId) ?? unlisted ?? readCode;
  const discontinued =
    readCode !== null && variant === readCode && !readCode.isActive;
  const discontinuedName = (name: string) =>
    discontinued
      ? intl.formatMessage(
          {
            id: 'inventory.movements.discontinued',
            defaultMessage: '{name} (discontinued)',
          },
          { name },
        )
      : name;
  const unit = variant?.unitOfMeasure ?? rows?.[0]?.unitOfMeasure ?? null;

  const anyFilter =
    !!variantId ||
    !!locationId ||
    !!lotId ||
    !!orderId ||
    !!supplierReturnId ||
    !!lentRecordId ||
    !!countSheetId ||
    !!reason ||
    !!filters.from ||
    !!filters.until;
  // Every filter and chip in one write (#636), a link's ignored ones too;
  // the sort stays.
  const showAll = () =>
    writeAddress({
      variantId: null,
      locationId: null,
      lotId: null,
      orderId: null,
      supplierReturnId: null,
      lentRecordId: null,
      countSheetId: null,
      reason: null,
      from: null,
      until: null,
    } satisfies Record<keyof typeof ADDRESS_FILTERS, null>);
  // A phone's Filters sheet clears its own fields alone (review 48): the
  // lot's and the documents' chips sit outside it, each with
  // its ×.
  const clearSheet = () =>
    writeAddress({
      variantId: null,
      locationId: null,
      reason: null,
      from: null,
      until: null,
    });

  if (list.refused) {
    return <RevisionRefusalPage failure={list.refused} onRetry={list.reload} />;
  }

  const words = {
    item: intl.formatMessage(MOVEMENT_HEADINGS.item),
    when: intl.formatMessage(MOVEMENT_HEADINGS.when),
    reason: intl.formatMessage(MOVEMENT_HEADINGS.reason),
    showAll: intl.formatMessage({
      id: 'inventory.movements.showAll',
      defaultMessage: 'Show all movements',
    }),
  };

  // One find box for an item, a lot, an order or a supplier return (126;
  // ADR-098, R8), each choice a chip under the row: an item chosen
  // leaves a lot behind, since another item has none of its lots; a lot
  // sets its item with it.
  const itemFilter = (
    <MovementFinder
      id="movements-find"
      variants={variants}
      onFind={(found) => setFilters(found)}
    />
  );

  // Only places stock can sit in, grouped by their warehouse (20a), as
  // Stock's Location; hidden without locations.view (ADR-080).
  const placeFilter = seesPlaces && (
    <PlaceFilter
      id="movements-place"
      locations={locations}
      leaves={leaves}
      holderPlaces={holderPlaces}
      value={answered ? locationId : ''}
      onChange={(next) => setFilters({ locationId: next })}
    />
  );

  const reasonFilter = (
    <SelectField
      id="movements-reason"
      size="small"
      label={words.reason}
      emptyLabel={intl.formatMessage({
        id: 'inventory.movements.anyReason',
        defaultMessage: 'Any reason',
      })}
      value={reason}
      onChange={(event) =>
        setFilters({
          reason: event.target.value as (typeof MOVEMENT_REASONS)[number],
        })
      }
      sx={{ minWidth: rem(180) }}
    >
      {MOVEMENT_REASONS.map((value) => (
        <MenuItem key={value} value={value}>
          {reasonLabel(value, intl)}
        </MenuItem>
      ))}
    </SelectField>
  );

  // One menu, its days in the field and on a chip (review 1); on a
  // phone, the two dates full width in the sheet.
  const whenFilter = (
    <WhenMenu
      id="movements-when"
      label={words.when}
      inline={phone}
      {...range}
    />
  );
  const days =
    filters.from || filters.until ? rangeWords(range.value, intl) : null;

  // The sort a phone has no header for, in the sheet (#481).
  const sortField = (
    <TextField
      select
      size="small"
      id="movements-sort"
      label={intl.formatMessage({
        id: 'products.sort',
        defaultMessage: 'Sort',
      })}
      value={oldestFirst ? 'asc' : 'desc'}
      onChange={(event) => setSort('when', event.target.value as SortOrder)}
    >
      {(['desc', 'asc'] as const).map((order) => (
        <MenuItem key={order} value={order}>
          {intl.formatMessage(
            {
              id: 'inventory.movements.sort',
              defaultMessage:
                '{order, select, asc {Oldest first} other {Newest first}}',
            },
            { order },
          )}
        </MenuItem>
      ))}
    </TextField>
  );

  // What no result names: each filter on, by its name (ADR-093's
  // states), the days in words, an open range by its one end (review
  // 49).
  const filtersOn = [
    variant &&
      discontinuedName(itemName(variant.productName, variant.variantName)),
    place && placeLabel(place, intl),
    lotId && lotCode,
    orderId && orderNumber,
    supplierReturnId && returnNumber,
    lentRecordId && recordNumber,
    countSheetId && sheetNumber,
    reason && inSentence(reasonLabel(reason, intl), intl),
    days,
  ].filter((name): name is string => !!name);

  return (
    <Stack spacing={3}>
      <PageHeader
        crumbs={[]}
        title={intl.formatMessage({
          id: 'layout.nav.movements',
          defaultMessage: 'Movements',
        })}
        subtitle={intl.formatMessage({
          id: 'inventory.movements.intro',
          defaultMessage:
            'Every quantity change, newest first. Movements are never edited or removed — a mistake is corrected by another movement.',
        })}
        actions={
          // The rows the filters match, the screen's columns, oldest
          // first (87a).
          <ExportButton
            path={withInstants(
              withQuery('/stock/movements/export', query),
              range.value,
            )}
          />
        }
      />

      {/* The filters in one row; on a phone, behind one Filters button
          with the sort (#481). */}
      <FilterRow>
        {phone ? (
          <FiltersButton
            on={
              [
                variantId,
                locationId,
                reason,
                filters.from || filters.until,
              ].filter(Boolean).length
            }
            shown={null}
            onClear={clearSheet}
          >
            {itemFilter}
            {placeFilter}
            {reasonFilter}
            {whenFilter}
            {sortField}
          </FiltersButton>
        ) : (
          <>
            {itemFilter}
            {placeFilter}
            {reasonFilter}
            {whenFilter}
          </>
        )}
        {anyFilter && (
          <Button variant="text" onClick={showAll}>
            {words.showAll}
          </Button>
        )}
      </FilterRow>

      {/* Every filter that is set, each removable by its own ×, on a
          phone too, where the sheet hides the fields (review 4): the
          item, the place, a lot's, an order's and a supplier return's,
          which no field shows (R24), the reason, and the days When chose
          (review 1). */}
      <FilterChips
        chips={[
          variantId !== '' && {
            id: 'item',
            label: intl.formatMessage(
              {
                id: 'inventory.movements.itemChip',
                defaultMessage: 'Item: {name}',
              },
              {
                name: variant
                  ? discontinuedName(
                      `${itemName(variant.productName, variant.variantName)} · ${variant.sku}`,
                    )
                  : '…',
              },
            ),
            onRemove: () => setFilters({ variantId: '' }),
          },
          locationId !== '' && {
            id: 'place',
            label: intl.formatMessage(
              {
                id: 'inventory.movements.placeChip',
                defaultMessage: 'Location: {place}',
              },
              { place: place ? placeLabel(place, intl) : '…' },
            ),
            onRemove: () => setFilters({ locationId: '' }),
          },
          lotId !== '' && {
            id: 'lot',
            label: intl.formatMessage(
              {
                id: 'inventory.movements.lotChip',
                defaultMessage: 'Lot: {code}',
              },
              { code: lotCode ?? '…' },
            ),
            onRemove: () => setFilters({ lotId: '' }),
          },
          orderId !== '' && {
            id: 'order',
            label: intl.formatMessage(
              {
                id: 'inventory.movements.orderChip',
                defaultMessage: 'Order: {number}',
              },
              { number: orderNumber ?? '…' },
            ),
            onRemove: () => setFilters({ orderId: '' }),
          },
          supplierReturnId !== '' && {
            id: 'supplierReturn',
            label: intl.formatMessage(
              {
                id: 'inventory.movements.supplierReturnChip',
                defaultMessage: 'Supplier return: {number}',
              },
              { number: returnNumber ?? '…' },
            ),
            onRemove: () => setFilters({ supplierReturnId: '' }),
          },
          lentRecordId !== '' && {
            id: 'lentRecord',
            label: recordConsigned
              ? intl.formatMessage(
                  {
                    id: 'inventory.movements.consignmentRecordChip',
                    defaultMessage: 'Consignment record: {number}',
                  },
                  { number: recordNumber ?? '…' },
                )
              : intl.formatMessage(
                  {
                    id: 'inventory.movements.lentRecordChip',
                    defaultMessage: 'Lent record: {number}',
                  },
                  { number: recordNumber ?? '…' },
                ),
            onRemove: () => setFilters({ lentRecordId: '' }),
          },
          countSheetId !== '' && {
            id: 'countSheet',
            label: intl.formatMessage(
              {
                id: 'inventory.movements.countSheetChip',
                defaultMessage: 'Count sheet: {number}',
              },
              { number: sheetNumber ?? '…' },
            ),
            onRemove: () => setFilters({ countSheetId: '' }),
          },
          reason !== '' && {
            id: 'reason',
            label: intl.formatMessage(
              {
                id: 'inventory.movements.reasonChip',
                defaultMessage: 'Reason: {reason}',
              },
              { reason: reasonLabel(reason, intl) },
            ),
            onRemove: () => setFilters({ reason: '' }),
          },
          days !== null && {
            id: 'when',
            label: intl.formatMessage(
              {
                id: 'inventory.movements.whenChip',
                defaultMessage: 'When: {days}',
              },
              { days },
            ),
            onRemove: () => setFilters({ from: undefined, until: undefined }),
          },
        ]}
      />

      <CardLines
        oneCode={oneCode}
        // A holder's place as a sentence names it, never "count With
        // Acme Retail alone" (ADR-099, R10).
        place={place ? placeInSentence(place, intl) : null}
        reason={!!reason}
        // A document keeps In and Out alone, so only a place asks for one
        // item (R24; review 30, 101a).
        hint={!oneCode && !!locationId && !ofDocument}
        onClearReason={() => setFilters({ reason: '' })}
      />

      {/* Where From → to would be, why it is not (review 3, 115). */}
      {!seesPlaces && <PlacesHidden />}

      {period && unit && (
        <Period
          opening={period.opening}
          from={filters.from ?? null}
          quantityIn={period.quantityIn}
          quantityOut={period.quantityOut}
          closing={period.closing}
          until={closingDay}
          unit={unit}
        />
      )}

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
                    id: 'layout.nav.movements',
                    defaultMessage: 'Movements',
                  })}
                  size="small"
                >
                  <TableHead>
                    <TableRow>
                      <SortHeader
                        label={words.when}
                        {...header('when')}
                        atRest
                      />
                      {/* With one code, the Item field says which, and
                          When stays pinned (81a). */}
                      {!oneCode && (
                        <TableCell {...NAME_COLUMN}>{words.item}</TableCell>
                      )}
                      <MovementHeads columns={columns} />
                    </TableRow>
                  </TableHead>
                  <TableBody ref={tableRows}>
                    {list.loading && (
                      <PlaceholderRows
                        columns={movementHeadCount(columns) + (oneCode ? 1 : 2)}
                      />
                    )}
                    {rows?.map((movement) => (
                      <TableRow
                        key={movement.id}
                        hover
                        {...rowReturn(movement.id)}
                      >
                        <TableCell>
                          <MovementWhen movement={movement} />
                        </TableCell>
                        {!oneCode && (
                          <TableCell>
                            <MovementItem movement={movement} />
                          </TableCell>
                        )}
                        <MovementCells movement={movement} columns={columns} />
                      </TableRow>
                    ))}
                  </TableBody>
                </ListTable>
              }
              cards={
                <Stack ref={cardRows} component="ul" sx={{ m: 0, p: 0 }}>
                  {rows?.map((movement) => (
                    <MovementCard
                      key={movement.id}
                      movement={movement}
                      columns={columns}
                      oneCode={oneCode}
                      back={rowReturn(movement.id)}
                    />
                  ))}
                </Stack>
              }
            />
          ) : (
            <EmptyState
              action={
                anyFilter ? (
                  <Button variant="text" onClick={showAll}>
                    {words.showAll}
                  </Button>
                ) : can('stock.move') ? (
                  <Button
                    onClick={() =>
                      void navigate('/inventory?receive', {
                        state: OFFER_BACK,
                      })
                    }
                  >
                    {intl.formatMessage({
                      id: 'inventory.receive',
                      defaultMessage: 'Receive stock',
                    })}
                  </Button>
                ) : (
                  // Where Receive stock would be, who can and whom to ask
                  // (ADR-093's states; ADR-079).
                  <WhomToAskRead {...NO_RECEIVE} />
                )
              }
            >
              {anyFilter
                ? intl.formatMessage(
                    {
                      id: 'inventory.movements.noneMatch',
                      defaultMessage: 'No movements match: {filters}.',
                    },
                    { filters: intl.formatList(filtersOn) },
                  )
                : intl.formatMessage({
                    id: 'inventory.movements.empty',
                    defaultMessage:
                      'Nothing has moved yet. Receiving stock is what puts the first row here.',
                  })}
            </EmptyState>
          )}
        </Paper>
      )}

      {/* A failed next 25 keeps the rows above, with Try again (#544);
          no total, which only Items, Stock and Reorder know (P1a). */}
      {!list.failed && rows && (
        <LoadMoreButton
          hasMore={list.hasMore}
          loading={list.loadingMore}
          failed={!!list.error}
          pageSize={PAGE_SIZE}
          onLoadMore={showMore}
        />
      )}
    </Stack>
  );
}

/**
 * The lines above a stock card (ADR-093, 85a and 91a): with one code at
 * a place, that In, Out and Balance count it alone; with a reason, why
 * Balance has gone, with Clear Reason; and, while several items are
 * listed at a place or for an order, to choose one.
 */
function CardLines({
  oneCode,
  place,
  reason,
  hint,
  onClearReason,
}: {
  oneCode: boolean;
  place: string | null;
  reason: boolean;
  hint: boolean;
  onClearReason: () => void;
}) {
  const intl = useIntl();

  return (
    <>
      {oneCode && place && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intl.formatMessage(
            {
              id: 'inventory.movements.placeAlone',
              defaultMessage: 'In, Out and Balance count {place} alone.',
            },
            { place },
          )}
        </Typography>
      )}
      {oneCode && reason && (
        <Stack
          direction="row"
          useFlexGap
          spacing={1}
          sx={{ alignItems: 'center', flexWrap: 'wrap' }}
        >
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {intl.formatMessage({
              id: 'inventory.movements.reasonHint',
              defaultMessage:
                'Balance counts every reason. Clear Reason to see it.',
            })}
          </Typography>
          <Button variant="text" onClick={onClearReason}>
            {intl.formatMessage({
              id: 'inventory.movements.clearReason',
              defaultMessage: 'Clear Reason',
            })}
          </Button>
        </Stack>
      )}
      {hint && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {intl.formatMessage({
            id: 'inventory.movements.chooseItem',
            defaultMessage: 'Choose one item to see In, Out and Balance.',
          })}
        </Typography>
      )}
    </>
  );
}

/**
 * A date range's stock card for one code, above its table (88a):
 * Opening, In, Out and Closing, Closing the Opening plus In less Out;
 * with a reason chosen, In and Out alone (91a). From the server, never
 * summed here (ADR-055).
 */
function Period({
  opening,
  from,
  quantityIn,
  quantityOut,
  closing,
  until,
  unit,
}: {
  opening: string | null;
  from: string | null;
  quantityIn: string;
  quantityOut: string;
  closing: string | null;
  until: string;
  unit: string;
}) {
  const intl = useIntl();
  const figures = [
    opening !== null &&
      from && {
        label: intl.formatMessage(
          {
            id: 'inventory.movements.openingOn',
            defaultMessage: 'Opening, {day}',
          },
          { day: formatDay(from) },
        ),
        value: opening,
      },
    { label: intl.formatMessage(MOVEMENT_HEADINGS.in), value: quantityIn },
    { label: intl.formatMessage(MOVEMENT_HEADINGS.out), value: quantityOut },
    closing !== null && {
      label: intl.formatMessage(
        {
          id: 'inventory.movements.closingOn',
          defaultMessage: 'Closing, {day}',
        },
        { day: formatDay(until) },
      ),
      value: closing,
    },
  ].filter((figure) => !!figure);

  return (
    <Stack
      component="dl"
      direction="row"
      useFlexGap
      sx={{ m: 0, flexWrap: 'wrap', columnGap: 4, rowGap: 1 }}
    >
      {figures.map((figure) => (
        <Box key={figure.label}>
          <Typography component="dt" sx={{ color: 'text.secondary' }}>
            {figure.label}
          </Typography>
          <Box component="dd" sx={{ m: 0, ...BIG_FIGURE }}>
            {displayWithUnit(figure.value, unit, intl)}
          </Box>
        </Box>
      ))}
    </Stack>
  );
}

/** The record's number and kind, as a listed row names it (review 6). */
function listedRecordOf(
  rows: readonly Movement[] | null | undefined,
  lentRecordId: string,
): { number: string | null; kind: LentRecordKind | null } | null {
  if (!rows || !lentRecordId) return null;
  for (const { document } of rows) {
    if (document?.kind === 'lentRecord' && document.id === lentRecordId) {
      return { number: document.number, kind: document.lentKind };
    }
    if (document?.reportedFrom?.lentRecordId === lentRecordId) {
      return document.reportedFrom;
    }
  }
  return null;
}
