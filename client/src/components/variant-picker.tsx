import { Autocomplete, Box, TextField, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';

import type { VariantOption } from '../api/types.gen';
import type { ProductType } from '../lib/api-names';
import { displayQuantity, itemName, SEPARATOR } from '../lib/format';
import { usePickerSearch } from '../lib/use-picker-search';
import { PRODUCT_TYPES, productTypeLabel } from '../products/product-types';

/**
 * "Widget (Large) · WIDGET-1": the name first, then the code, as every row
 * reads (#563; the design language's Rows). A typed code still finds it:
 * the server matches, not this label (usePickerSearch).
 */
function labelFor(option: VariantOption): string {
  return `${itemName(option.productName, option.variantName)}${SEPARATOR}${option.sku}`;
}

/** What an item is picked for, which decides the types listed first. */
export type PickerTask = 'sale' | 'purchase' | 'recipe' | 'run';

/**
 * The types each task uses, listed first, each under its name, in this
 * order, and every other item after them under Other items, still there
 * to choose: a surplus raw material may be sold (ADR-092). A purchase puts
 * none first, since a wholesaler buys products too: every type under its
 * name, in Items' tabs' order. So does a picker given no task, a receipt,
 * a reorder point or Movements' filter. A run is grouped by its recipe
 * instead (BY_RECIPE).
 */
const TYPES_FIRST: Record<
  Exclude<PickerTask, 'run'>,
  readonly ProductType[] | null
> = {
  sale: ['good', 'sample'],
  purchase: null,
  recipe: ['material', 'packaging'],
};

/**
 * What a run makes, by whether a recipe is promoted for it (#783): those
 * with one first, then the rest under No recipe yet, each still there to
 * choose, since a run may be planned before its recipe is promoted. Not by
 * type: a blend made in house is a material, and a run makes it too.
 */
const BY_RECIPE = (option: VariantOption) => (option.hasActiveRecipe ? 0 : 1);

/**
 * The list's gap from its field when it opens upward: the floated label
 * stands about half its height above the field's edge, so the list stops
 * above it (K24); below the field, none.
 */
const ABOVE_THE_LABEL = {
  name: 'offset',
  options: {
    offset: ({ placement }: { placement: string }) =>
      placement.startsWith('top') ? [0, 10] : [0, 0],
  },
};

/**
 * The list's settings, made once: a new array each render would have
 * Popper.js set the list up again on every keystroke (2nd 21).
 */
const LIST_SLOT = { popper: { modifiers: [ABOVE_THE_LABEL] } };

/**
 * Choosing a variant by typing rather than scrolling, behind every item
 * picker (ADR-056, amended).
 *
 * A select is fine at ten options and unusable at fifty: the list runs off
 * the screen and the only way to find a SKU is to read every row. Before
 * anything is typed, it lists `options`, the catalogue as the form offers it
 * (useVariants). From the first character it asks
 * `GET /products/variants?search=` (usePickerSearch): an item by its SKU,
 * its names in every language and their pinyin, best match first.
 * While it asks, or while `loading`, it says it is loading, in the popup's
 * status, which a screen reader hears; "No matching items" comes only from
 * an answer. A catalogue that failed to load (`failed`) says so in the list
 * instead, never that nothing matches (#303).
 *
 * Takes and reports an id, not the option, so the forms using it keep the
 * `variantId: string` they already submit and reset. A value missing from
 * `options` — the catalogue still loading, or a variant filtered out — shows
 * as empty rather than as a raw id.
 *
 * `required` reaches the native input, so the browser refuses an empty submit
 * exactly as it did for the select.
 *
 * Each option is translate="no", so a browser translating the page leaves
 * the SKU and names as typed (#245); the chosen one is the input's value,
 * which no browser translates. Its type, beside it, is the app's own word.
 *
 * Grouped by type, the `task`'s types first (TYPES_FIRST), or for a run
 * by its recipe (BY_RECIPE), each group in the order it was given: the
 * catalogue's before anything is typed, the server's rank while a search
 * is (ADR-092). The theme's renderGroup makes each heading name its group
 * for a screen reader (option-group.tsx).
 */
export function VariantPicker({
  id,
  label,
  options,
  loading = false,
  failed = false,
  value,
  onChange,
  required = false,
  disabled = false,
  readOnly = false,
  helperText,
  error = false,
  autoFocus = false,
  task,
  marked,
  onHand,
}: {
  id: string;
  label: string;
  options: VariantOption[];
  /** The catalogue has not come back yet (useVariants' `answered`). */
  loading?: boolean;
  /** The catalogue's read failed (useVariants' `failed`). */
  failed?: boolean;
  value: string;
  onChange: (variantId: string) => void;
  required?: boolean;
  disabled?: boolean;
  /**
   * Shown, reached by the keyboard and read, but not changed: an item a
   * line keeps, as a lent or borrowed line History names (2nd 5, S47a).
   */
  readOnly?: boolean;
  /** Said under it, and read with it (`aria-describedby`). */
  helperText?: ReactNode;
  /** A refusal of what was picked, said in `helperText` (WCAG 3.3.1). */
  error?: boolean;
  /** The dialog's first field, where typing starts once it opens (#313). */
  autoFocus?: boolean;
  /** What the item is for; none groups every type, none first. */
  task?: PickerTask;
  /**
   * Items to mark in the list, and the words that mark them, so a person
   * sees which before picking (#538): Add reorder point's "Has a reorder
   * point".
   */
  marked?: { ids: ReadonlySet<string>; words: string };
  /**
   * What is on hand of each item, by its id, said at the end of its row in
   * place of its type, which the group's heading already says; in each
   * group the items with some first, then those with none, in the
   * secondary colour and still there to choose (ADR-099, S33a). Lend's
   * alone: every other list stays as it is.
   */
  onHand?: ReadonlyMap<string, string>;
}) {
  const intl = useIntl();
  const selected = options.find((option) => option.id === value) ?? null;
  const catalogueFailed = intl.formatMessage({
    id: 'inventory.catalogueFailed',
    defaultMessage: 'Could not load the catalogue.',
  });
  const { shown, autocomplete } = usePickerSearch(
    '/products/variants',
    options,
    {
      loading,
      noMatches: intl.formatMessage({
        id: 'components.variantPicker.noMatches',
        defaultMessage: 'No matching items',
      }),
      failed: catalogueFailed,
    },
  );

  const types: readonly string[] =
    (task && task !== 'run' && TYPES_FIRST[task]) || PRODUCT_TYPES;
  // A type this client does not know is with Other items.
  const byType = (option: VariantOption) => {
    const at = types.indexOf(option.type);
    return at === -1 ? types.length : at;
  };
  const groupOf = task === 'run' ? BY_RECIPE : byType;
  const headings =
    task === 'run'
      ? [
          intl.formatMessage({
            id: 'components.variantPicker.withRecipe',
            defaultMessage: 'With a recipe',
          }),
          intl.formatMessage({
            id: 'components.variantPicker.noRecipeYet',
            defaultMessage: 'No recipe yet',
          }),
        ]
      : [
          ...types.map((type) => productTypeLabel(type, intl)),
          intl.formatMessage({
            id: 'components.variantPicker.otherItems',
            defaultMessage: 'Other items',
          }),
        ];
  // With what is on hand, an item with none after those with some.
  const none = (option: VariantOption) =>
    onHand && !onHand.has(option.id) ? 1 : 0;
  // A stable sort, so each group keeps the order it was given.
  const grouped = [...shown].sort(
    (a, b) => groupOf(a) - groupOf(b) || none(a) - none(b),
  );

  return (
    <Autocomplete
      {...autocomplete}
      noOptionsText={failed ? catalogueFailed : autocomplete.noOptionsText}
      id={id}
      // Below the field where there is room; flipped up where there is
      // not, it stops above the field's floated label, never over it (K24).
      slotProps={LIST_SLOT}
      options={grouped}
      groupBy={(option) => headings[groupOf(option)]}
      value={selected}
      onChange={(_event, option) => onChange(option?.id ?? '')}
      getOptionLabel={labelFor}
      // The type at the end of the row, or under the item where a narrow
      // field leaves no room beside it, as on a phone's order line. Two
      // blocks, so a screen reader reads a space between them.
      renderOption={({ key, ...props }, option) => (
        <Box
          component="li"
          key={key}
          {...props}
          translate="no"
          sx={{ flexWrap: 'wrap', columnGap: 2 }}
        >
          <Box
            sx={{
              flex: '1 1 auto',
              minWidth: 0,
              ...(none(option) && { color: 'text.secondary' }),
            }}
          >
            {itemName(option.productName, option.variantName)}
            {SEPARATOR}
            <Box component="span" sx={{ color: 'text.secondary' }}>
              {option.sku}
            </Box>
          </Box>
          <Typography
            component="div"
            variant="body2"
            translate="yes"
            sx={{ color: 'text.secondary' }}
          >
            {onHand
              ? intl.formatMessage(
                  {
                    id: 'components.variantPicker.onHand',
                    defaultMessage: '{count} on hand',
                  },
                  { count: displayQuantity(onHand.get(option.id) ?? '0') },
                )
              : productTypeLabel(option.type, intl)}
          </Typography>
          {marked?.ids.has(option.id) && (
            <Typography
              component="div"
              variant="body2"
              translate="yes"
              sx={{ color: 'text.secondary', flexBasis: '100%' }}
            >
              {marked.words}
            </Typography>
          )}
        </Box>
      )}
      isOptionEqualToValue={(option, current) => option.id === current.id}
      disabled={disabled}
      readOnly={readOnly}
      fullWidth
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          required={required}
          helperText={helperText}
          error={error}
          autoFocus={autoFocus}
        />
      )}
    />
  );
}
