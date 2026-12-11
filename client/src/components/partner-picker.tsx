import ExpandMore from '@mui/icons-material/ExpandMore';
import { Autocomplete, Box, TextField } from '@mui/material';
import { Fragment, useRef, useState } from 'react';
import { useIntl } from 'react-intl';

import type { Partner } from '../api/types.gen';
import type { PartnerKind } from '../lib/api-names';
import { nameAndCode } from '../lib/format';
import { standingOf } from '../lib/partner-kinds';
import { usePickerSearch } from '../lib/use-picker-search';
import { OptionGroup } from '../theme/option-group';

/**
 * The empty choice's row, one object for every render: Autocomplete reads a
 * new value object as a new choice, and would put its label back over what
 * is being typed.
 */
const NONE = { id: '', none: true } as const;

/**
 * The row that folds the others, "Other partners (5)": an option, so the
 * arrow keys reach it, which a tap or Enter opens in place rather than
 * choosing. Never a partner's id.
 */
const FOLD = { id: 'fold', fold: true } as const;

type Choice = Partner | typeof NONE | typeof FOLD;

/**
 * The list's parts, top to bottom: the form's own first rows, with no
 * heading; the first group and the others, each under its heading; or the
 * row that folds the others.
 */
type Part = 'own' | 'first' | 'others' | 'fold';

/**
 * Choosing a partner by typing, behind every partner picker: New order's
 * Customer or Supplier, the return with no purchase's Supplier, a
 * sample's Given to, Receive stock's From and Plan run's contract
 * manufacturer (ADR-056, amended).
 *
 * Before anything is typed, it lists `options`, the partners as the form
 * offers them. From the first character it asks `GET /partners?search=`
 * (usePickerSearch): a partner by its name, accents and punctuation aside
 * and by pinyin, its code and its tax ID, best match first. While it asks,
 * or while `loading`, it says it is loading, in the popup's status, which a
 * screen reader hears; "No matching partners" comes only from an answer.
 *
 * `first` puts the likely first (ADR-026, amended for #818, R6): those who
 * count as customers, or as suppliers, by what the server sent
 * (standingOf), under that heading in the order they came; everyone else
 * folded into one last row, "Other partners (5)", which a tap or Enter
 * opens in place, the list staying open with the keyboard on the first of
 * them. A fold of one shows it instead. Typing draws the answer in the two
 * groups, the server's rank kept in each, with nothing folded. When nobody
 * the form offers is in the first group, a new organization's case, it is
 * one run with no heading, as without `first`. Each heading names its
 * group for a screen reader (option-group.tsx), and the folded row is
 * named with its count and that it is collapsed.
 *
 * A form's own first rows stay above the groups: `none` names the empty
 * choice in words (#274), as Plan run's "We make it ourselves", a row of
 * its own, first whatever is typed, and the field's value while no partner
 * is chosen, never a placeholder; `suggested` is a partner the form puts
 * first, as the return's supplier from its receipt, there whenever a
 * search finds it and never repeated in a group. While the picker waits
 * neither is listed, since MUI says it is loading only in an empty list.
 *
 * Takes and reports an id, '' for none, as VariantPicker does. Whether the
 * partner chosen is in the first group is `standingOf`, the picker's own
 * grouping, for a form's quiet line (`notYetLine`).
 *
 * `refused`, where the form's read of the partners was refused (a
 * reader who may not see them), is said in place of "No matching
 * partners" and of a failed search, saying what to do instead (review 36).
 *
 * `error` marks it refused by a form that checks itself (#310): invalid,
 * with `helperText` the refusal's words, read with it.
 *
 * A partner's option is translate="no", so a browser translating the page
 * leaves its name and code as typed (#245); `none` and the folded row, the
 * app's words, stay translatable. A long name wraps, and every row is a
 * fingertip tall on touch.
 */
export function PartnerPicker({
  id,
  label,
  options,
  loading = false,
  none,
  first,
  suggested,
  value,
  onChange,
  required = false,
  disabled = false,
  helperText,
  error = false,
  autoFocus = false,
  refused,
}: {
  id: string;
  label: string;
  options: Partner[];
  /** The partners have not come back yet. */
  loading?: boolean;
  /** The empty choice's words, when the form offers one. */
  none?: string;
  /** Whom to put first; none lists everyone in one run. */
  first?: PartnerKind;
  /** A partner's id the form puts above everyone else. */
  suggested?: string;
  value: string;
  onChange: (partnerId: string) => void;
  required?: boolean;
  disabled?: boolean;
  /** Said under it, and read with it (`aria-describedby`). */
  helperText?: string;
  /** A refusal of what was chosen, said in `helperText` (WCAG 3.3.1). */
  error?: boolean;
  /** The dialog's first field, where typing starts once it opens (#313). */
  autoFocus?: boolean;
  /** What to do instead, where the partners' read was refused. */
  refused?: string;
}) {
  const intl = useIntl();
  const { shown, searching, waiting, autocomplete } = usePickerSearch<
    Partner,
    Choice
  >('/partners', options, {
    loading,
    noMatches:
      refused ??
      intl.formatMessage({
        id: 'components.partnerPicker.noMatches',
        defaultMessage: 'No matching partners',
      }),
    failed:
      refused ??
      intl.formatMessage({
        id: 'components.partnerPicker.failed',
        defaultMessage: 'Could not load the partners.',
      }),
  });
  // The others opened in place, until the list closes.
  const [opened, setOpened] = useState(false);
  // The option the keyboard is on, as MUI reports it, for Enter below,
  // and whether the list is open: MUI reports no highlight as it closes,
  // so the row last under the pointer is forgotten here (second review's A).
  const highlighted = useRef<Choice | null>(null);
  const listOpen = useRef(false);

  const selected: Choice | null =
    options.find((option) => option.id === value) ??
    (value === '' && none !== undefined ? NONE : null);

  const isFirst = (partner: Partner) =>
    first !== undefined && standingOf(partner, first) === 'first';
  const grouped =
    first !== undefined &&
    options.some((option) => option.id !== suggested && isFirst(option));
  const own: Choice[] = [
    ...(none !== undefined ? [NONE] : []),
    ...shown.filter((partner) => partner.id === suggested),
  ];
  const rest = shown.filter((partner) => partner.id !== suggested);
  const firsts = grouped ? rest.filter(isFirst) : [];
  const others = grouped ? rest.filter((partner) => !isFirst(partner)) : rest;
  // Only before typing, and never with the partner chosen among them.
  const folded =
    grouped &&
    !searching &&
    !opened &&
    others.length > 1 &&
    !others.some((partner) => partner.id === value);
  const listed: Choice[] = waiting
    ? []
    : [...own, ...firsts, ...(folded ? [FOLD] : others)];

  const partOf = (choice: Choice): Part =>
    'none' in choice || choice.id === suggested
      ? 'own'
      : 'fold' in choice
        ? 'fold'
        : isFirst(choice)
          ? 'first'
          : 'others';
  const firstHeading =
    first === 'customer'
      ? intl.formatMessage({
          id: 'components.partnerPicker.customers',
          defaultMessage: 'Customers',
        })
      : intl.formatMessage({
          id: 'components.partnerPicker.suppliers',
          defaultMessage: 'Suppliers',
        });
  const othersHeading = intl.formatMessage({
    id: 'components.partnerPicker.others',
    defaultMessage: 'Other partners',
  });

  return (
    <Autocomplete
      {...autocomplete}
      id={id}
      options={listed}
      value={selected}
      onChange={(_event, choice) => {
        if (choice !== FOLD) onChange(choice?.id ?? '');
      }}
      onOpen={() => {
        listOpen.current = true;
      }}
      onClose={() => {
        listOpen.current = false;
        highlighted.current = null;
        setOpened(false);
      }}
      onHighlightChange={(_event, choice) => {
        highlighted.current = choice;
      }}
      // Enter on the folded row opens it, as a tap does: it neither
      // chooses the row nor sends the form. The row is told by the option
      // MUI highlights, never by rebuilding its option ids, and only while
      // the list is open: closed, Enter sends the form.
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || !folded || event.nativeEvent.isComposing)
          return;
        if (!listOpen.current || highlighted.current !== FOLD) return;
        event.preventDefault();
        event.defaultMuiPrevented = true;
        setOpened(true);
      }}
      groupBy={grouped ? partOf : undefined}
      renderGroup={({ key, group, children }) =>
        group === 'first' || group === 'others' ? (
          <OptionGroup
            key={key}
            group={group === 'first' ? firstHeading : othersHeading}
          >
            {children}
          </OptionGroup>
        ) : (
          <Fragment key={key}>{children}</Fragment>
        )
      }
      // The folded row's label is the first of the others', never shown,
      // since the row is never chosen: when the list changes, MUI keeps the
      // keyboard on the option with the label it was on, so opening the row
      // leaves it on the first of them. A fold of one would leave the list
      // as long and its labels the same, which MUI reads as no change, so
      // that one partner is listed instead.
      getOptionLabel={(choice) =>
        'none' in choice
          ? (none ?? '')
          : 'fold' in choice
            ? nameAndCode(others[0]?.name ?? '', others[0]?.code ?? null)
            : nameAndCode(choice.name, choice.code)
      }
      renderOption={({ key, ...props }, choice) =>
        'none' in choice ? (
          <li key={key} {...props}>
            {none}
          </li>
        ) : 'fold' in choice ? (
          <Box
            component="li"
            key={key}
            {...props}
            aria-label={intl.formatMessage(
              {
                id: 'components.partnerPicker.othersFolded',
                defaultMessage: 'Other partners ({count, number}), collapsed',
              },
              { count: others.length },
            )}
            onClick={() => setOpened(true)}
            sx={{ columnGap: 1 }}
          >
            {intl.formatMessage(
              {
                id: 'components.partnerPicker.othersCount',
                defaultMessage: 'Other partners ({count, number})',
              },
              { count: others.length },
            )}
            <ExpandMore />
          </Box>
        ) : (
          <li key={key} {...props} translate="no">
            {nameAndCode(choice.name, choice.code)}
          </li>
        )
      }
      isOptionEqualToValue={(choice, current) => choice.id === current.id}
      disabled={disabled}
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
