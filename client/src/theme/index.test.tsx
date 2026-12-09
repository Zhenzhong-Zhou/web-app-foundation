import {
  Autocomplete,
  autocompleteClasses,
  Menu,
  MenuItem,
  Switch,
  switchClasses,
  TextField,
} from '@mui/material';
import {
  type CssVarsTheme,
  rgbToHex,
  type Theme,
  ThemeProvider,
} from '@mui/material/styles';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { QuickFilterPill } from '../components/filter-row';
import { drawnIn } from '../test/drawn-colour';
import { themeFor } from '.';
import { contrast, safeAccent } from './accent';
import { TOUCH } from './media';
import { DARK, LIGHT } from './tokens';

/** The colour muted text takes inside an element. */
const mutedIn = (element: Element) =>
  getComputedStyle(element)
    .getPropertyValue('--mui-palette-text-secondary')
    .trim();

const MAIN = 'var(--mui-palette-text-primary)';

// MUI's tint on these takes muted text below AA, so the theme draws it in
// the main text colour there (tokens.test.ts, #196).
describe('muted text on a focused or selected entry', () => {
  it('is the main text colour in an option focused or selected', async () => {
    render(
      <ThemeProvider theme={themeFor('en')}>
        <Autocomplete
          options={['Paris', 'Tokyo', 'Toronto']}
          value="Paris"
          renderInput={(params) => <TextField {...params} label="City" />}
        />
      </ThemeProvider>,
    );
    await userEvent.click(screen.getByRole('combobox', { name: 'City' }));
    await userEvent.keyboard('{ArrowDown}');

    expect(mutedIn(screen.getByRole('option', { name: 'Paris' }))).toBe(MAIN);
    expect(mutedIn(screen.getByRole('option', { name: 'Tokyo' }))).toBe(MAIN);
    expect(mutedIn(screen.getByRole('option', { name: 'Toronto' }))).not.toBe(
      MAIN,
    );
  });

  it('is the main text colour in a menu entry the keyboard is on', async () => {
    render(
      <ThemeProvider theme={themeFor('en')}>
        <Menu open anchorEl={document.body}>
          <MenuItem>Shipped</MenuItem>
          <MenuItem>Invoiced</MenuItem>
        </Menu>
      </ThemeProvider>,
    );
    await userEvent.keyboard('{ArrowDown}');

    expect(mutedIn(screen.getByRole('menuitem', { name: 'Invoiced' }))).toBe(
      MAIN,
    );
    expect(mutedIn(screen.getByRole('menuitem', { name: 'Shipped' }))).not.toBe(
      MAIN,
    );
  });
});

// The listbox, its groups and their options, as WAI-ARIA's grouped listbox
// has them; MUI's own took the options out of the listbox (#196).
describe('options under a heading', () => {
  it('are a group of the listbox, named by the heading', async () => {
    render(
      <ThemeProvider theme={themeFor('en')}>
        <Autocomplete
          options={['Paris', 'Lyon', 'Tokyo']}
          groupBy={(city) => (city === 'Tokyo' ? 'Japan' : 'France')}
          renderInput={(params) => <TextField {...params} label="City" />}
        />
      </ThemeProvider>,
    );
    await userEvent.click(screen.getByRole('combobox', { name: 'City' }));

    const france = within(screen.getByRole('listbox')).getByRole('group', {
      name: 'France',
    });
    expect(
      within(france)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual(['Paris', 'Lyon']);
    expect(screen.getByRole('group', { name: 'Japan' })).toContainElement(
      screen.getByRole('option', { name: 'Tokyo' }),
    );
  });
});

// ADR-091: a step of 1.25 from the 16 px text, so a heading is told apart
// by its size, and each line on a 4 px grid, at the Standard text size.
describe('the type scale', () => {
  const { typography } = themeFor('en');
  const px = (size: unknown) => parseFloat(String(size)) * 16;

  it.each([
    ['h5', 25, 32],
    ['h6', 20, 28],
    ['body1', 16, 24],
    ['body2', 14, 20],
  ] as const)('sets %s at %s px on %s', (variant, size, line) => {
    const { fontSize, lineHeight } = typography[variant];

    expect(px(fontSize)).toBe(size);
    expect(px(fontSize) * Number(lineHeight)).toBeCloseTo(line);
  });

  // More room for Chinese strokes, still on the grid (ADR-091), on the
  // variants themselves, so a table's cells and a menu's items take it
  // too, not Typography alone (ADR-091's review).
  it.each([
    ['body1', 28],
    ['body2', 24],
  ] as const)('sets Chinese %s on %s', (variant, line) => {
    const { fontSize, lineHeight } = themeFor('zh-Hans').typography[variant];

    expect(px(fontSize) * Number(lineHeight)).toBeCloseTo(line);
  });
});

// A quick filter is read to decide by: 14 px, never MUI's small 13 (#566).
describe('a quick filter', () => {
  it('sets its words at 14 px', () => {
    render(
      <ThemeProvider theme={themeFor('en')}>
        <QuickFilterPill
          filter={{
            id: 'expiring',
            label: 'Expiring soon',
            count: 2,
            pressed: false,
            onToggle: () => undefined,
          }}
        />
      </ThemeProvider>,
    );

    const { fontSize } = getComputedStyle(
      screen.getByRole('button', { name: /Expiring soon/ }),
    );
    expect(parseFloat(fontSize) * (fontSize.endsWith('rem') ? 16 : 1)).toBe(14);
  });
});

// The browser writes an empty date's format in its own language, not the
// screen's: yyyy-mm-dd beside Chinese labels (#512).
describe('an empty date field', () => {
  function DateField({ value }: { value: string }) {
    return (
      <ThemeProvider theme={themeFor('zh-Hans')}>
        <TextField
          type="date"
          label="预计日期（起）"
          value={value}
          onChange={() => {}}
          slotProps={{ inputLabel: { shrink: true } }}
        />
      </ThemeProvider>
    );
  }
  /**
   * Whether the field's own class hides its text. jsdom computes no
   * -webkit-text-fill-color, so the rule emotion wrote is read instead.
   */
  const hidesText = () => {
    const input = screen.getByLabelText('预计日期（起）');
    const own = [...input.classList].find((name) => name.startsWith('css-'));
    const css = [...document.querySelectorAll('style')]
      .map((style) => style.textContent)
      .join('');
    // Its own rule, not the disabled or autofilled one after it.
    return new RegExp(
      `\\.${own}\\{[^}]*-webkit-text-fill-color:transparent`,
    ).test(css);
  };

  it('shows no format until it is typed in', async () => {
    render(<DateField value="" />);
    expect(hidesText()).toBe(true);

    await userEvent.click(screen.getByLabelText('预计日期（起）'));
    expect(hidesText()).toBe(false);
  });

  it('shows its date once it has one', () => {
    render(<DateField value="2026-11-12" />);
    expect(hidesText()).toBe(false);
  });
});

// A switch off is seen by its track, which MUI draws pale: the theme's is
// the edge's grey, 3:1 on a panel in both modes (WCAG 1.4.11).
describe('a switch', () => {
  it('draws its track while off at 3:1 on a panel, in both modes', () => {
    render(
      <ThemeProvider theme={themeFor('en')}>
        <Switch slotProps={{ input: { 'aria-label': 'Recently opened' } }} />
      </ThemeProvider>,
    );
    const track = screen
      .getByRole('switch', { name: 'Recently opened' })
      .closest('.MuiSwitch-root')!
      .querySelector('.MuiSwitch-track')!;
    const { backgroundColor, opacity } = getComputedStyle(track);
    expect(opacity).toBe('1');
    for (const [mode, scheme] of [
      ['light', LIGHT],
      ['dark', DARK],
    ] as const) {
      expect(
        contrast(drawnIn(mode, backgroundColor), scheme.surface),
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it('leaves its track while on as MUI draws it, in the accent', () => {
    render(
      <ThemeProvider theme={themeFor('en')}>
        <Switch
          defaultChecked
          slotProps={{ input: { 'aria-label': 'Recently opened' } }}
        />
      </ThemeProvider>,
    );
    const track = screen
      .getByRole('switch', { name: 'Recently opened' })
      .closest('.MuiSwitch-root')!
      .querySelector('.MuiSwitch-track')!;
    expect(getComputedStyle(track).backgroundColor).toBe(
      'var(--mui-palette-primary-main)',
    );
  });
});

// A main button under the pointer takes primary.dark: darker in light mode,
// lighter in dark, away from its text, for ADR-060's presets and for a
// chosen accent accent.ts had to adjust (#557).
describe('a main button under the pointer', () => {
  const accents = [
    '#5546B8',
    '#1F5FBF',
    '#0F6E6E',
    '#2F5D50',
    '#7A3B69',
    '#3A4150',
    safeAccent('#FFFF00').accent,
  ];

  it.each(['light', 'dark'] as const)(
    'keeps its text readable in %s',
    (mode) => {
      for (const accent of accents) {
        // The theme has CSS variables, so it carries both modes' palettes.
        const theme = themeFor('en', { accent, rail: 'dark' }) as Theme &
          Pick<CssVarsTheme, 'colorSchemes'>;
        const { primary } = theme.colorSchemes[mode]!.palette;
        expect(
          contrast(rgbToHex(primary.dark), primary.contrastText),
        ).toBeGreaterThanOrEqual(4.5);
      }
    },
  );
});

/**
 * The least heights on touch (ADR-090, amended December 2026): what a
 * finger meets in a row, a picker, a menu, a field, a select and a
 * switch is at least 44 px under a coarse pointer, and nothing of it
 * moves under a mouse. The touch check measures them in a browser
 * (client/e2e/accessibility.spec.ts); this holds where they are set.
 */
describe('the least heights on touch', () => {
  const theme = themeFor('en');
  type Style = Record<string, unknown>;

  /** A part's override, resolved as MUI resolves it. */
  const overrideOf = (component: string, slot: string): Style => {
    const overrides = (
      theme.components as Record<
        string,
        { styleOverrides?: Record<string, unknown> }
      >
    )[component]?.styleOverrides?.[slot];
    return (
      typeof overrides === 'function'
        ? overrides({ theme, ownerState: {} })
        : overrides
    ) as Style;
  };

  /** Each size of a part's override, with the keys that lead to it. */
  const sizesIn = (
    style: Style,
    path: string[] = [],
  ): { path: string[]; key: string; value: unknown }[] =>
    Object.entries(style).flatMap(([key, value]) =>
      value && typeof value === 'object'
        ? sizesIn(value as Style, [...path, key])
        : /^(min)?(height|width)$/i.test(key) || key === 'padding'
          ? [{ path, key, value }]
          : [],
    );

  const OPTION = `& .${autocompleteClasses.option}`;

  it.each([
    ['a table’s row', 'MuiTableRow', 'root', [TOUCH], 'height'],
    [
      'a picker’s option',
      'MuiAutocomplete',
      'listbox',
      [OPTION, TOUCH],
      'minHeight',
    ],
    ['a menu’s entry', 'MuiMenuItem', 'root', [TOUCH], 'minHeight'],
    ['a field and a select', 'MuiInputBase', 'root', [TOUCH], 'minHeight'],
    ['a switch', 'MuiSwitch', 'root', [TOUCH], 'minHeight'],
  ])(
    'holds %s at 44 px, under a coarse pointer alone',
    (_part, component, slot, path, key) => {
      const sizes = sizesIn(overrideOf(component, slot));
      expect(sizes).toContainEqual({ path, key, value: 44 });
      for (const size of sizes) expect(size.path).toContain(TOUCH);
    },
  );

  // A phone keeps MUI's own 48 px for these two, a tablet 44 (S6a): the
  // least height lowered nothing a phone had.
  it.each([
    ['a picker’s option', 'MuiAutocomplete', 'listbox', [OPTION, TOUCH]],
    ['a menu’s entry', 'MuiMenuItem', 'root', [TOUCH]],
  ])('keeps %s at 48 px below 600 px', (_part, component, slot, path) => {
    expect(sizesIn(overrideOf(component, slot))).toContainEqual({
      path: [...path, theme.breakpoints.down('sm')],
      key: 'minHeight',
      value: 48,
    });
  });

  it('gives a switch’s thumb a round target of 44 px under a finger', () => {
    // MUI's thumb is 20 px; its button's padding makes the target.
    expect(sizesIn(overrideOf('MuiSwitch', 'switchBase'))).toEqual([
      { path: [TOUCH], key: 'padding', value: 12 },
    ]);
  });

  // MUI's small size sets its thumb and its button a part deep in its
  // root, which the switch base's own override cannot beat: the Variants
  // table's Active switch kept a 24 px target, its thumb off its track.
  it('draws a small switch as any other under a finger, its thumb on its track', () => {
    const touch = overrideOf('MuiSwitch', 'root')[TOUCH] as Style;
    const small = touch[`&.${switchClasses.sizeSmall}`] as Style | undefined;
    expect(small).toBeDefined();
    const thumb = small![`& .${switchClasses.thumb}`] as Style;
    const base = small![`& .${switchClasses.switchBase}`] as Style;
    const padding = base.padding as number;
    const size = thumb.height as number;

    expect(thumb.width).toBe(size);
    // The target, 44 px each way.
    expect(padding * 2 + size).toBe(44);
    // The thumb's centre at the track's, half the root's least height.
    expect(padding + size / 2).toBe((touch.minHeight as number) / 2);
    // On, it travels the track's length, as any switch's thumb does.
    expect(base[`&.${switchClasses.checked}`]).toEqual({
      transform: 'translateX(20px)',
    });
  });
});
