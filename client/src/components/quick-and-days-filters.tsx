import { useIntl } from 'react-intl';

import { WhenMenu } from '../inventory/when-menu';
import type { DayRange } from '../lib/date-range';
import { useCards } from '../lib/use-cards';
import { FilterChips, type NarrowedChip } from './filter-chips';
import { FilterRow, type QuickFilter, QuickFilterPill } from './filter-row';
import { FiltersButton } from './filters-button';

/**
 * The one filter row of a list filtered by one quick filter at a time and
 * a range of days (ADR-055), and the chips under it: on a phone, the
 * quick filters and the days behind one Filters button (#481), the quick
 * filter chosen there a chip; the days a chip everywhere, as Movements'
 * When.
 *
 * Returns' two tabs drew it by hand, kept as two on purpose until a third
 * list in this shape, Lent and borrowed's (ADR-099, R8), extracted it
 * (conventions.md, Duplication): each list gives its own quick filters,
 * its default, its days' words and its way to clear them; and the chips
 * of what a link narrowed that no button shows, first, as Lent and
 * borrowed's partner a partner's page sets (S22a).
 */
export function QuickAndDaysFilters({
  search,
  quick,
  chosen,
  days,
  narrowed = [],
  onClear,
}: {
  search: { value: string; onChange: (value: string) => void };
  quick: QuickFilter[];
  /** The quick filter chosen, where it is not the list's default. */
  chosen: { label: string; onRemove: () => void } | null;
  days: {
    /** The menu's id and its label: Raised, Recorded. */
    id: string;
    label: string;
    value: DayRange;
    onChange: (range: DayRange) => void;
    /** The chip's words while any day is set, "Raised: Nov 2026"; else null. */
    chip: string | null;
  };
  /** What a link narrowed that no button shows, each removable by its ×. */
  narrowed?: (NarrowedChip | false)[];
  /** Every quick filter and the days back to the default, in one write (#636). */
  onClear: () => void;
}) {
  const intl = useIntl();
  const phone = useCards();
  const whenFilter = (
    <WhenMenu
      id={days.id}
      label={days.label}
      inline={phone}
      value={days.value}
      onChange={days.onChange}
    />
  );

  return (
    <>
      <FilterRow
        search={{
          label: intl.formatMessage({
            id: 'inventory.search',
            defaultMessage: 'Search',
          }),
          ...search,
        }}
        quick={phone ? [] : quick}
      >
        {phone ? (
          <FiltersButton
            on={[!!chosen, days.chip !== null].filter(Boolean).length}
            shown={null}
            onClear={onClear}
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
          ...narrowed,
          phone &&
            chosen !== null && {
              id: 'quick',
              label: chosen.label,
              onRemove: chosen.onRemove,
            },
          days.chip !== null && {
            id: 'days',
            label: days.chip,
            onRemove: () => days.onChange({}),
          },
        ]}
      />
    </>
  );
}
