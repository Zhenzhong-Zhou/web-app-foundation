---
paths:
  - "client/src/theme/**"
  - "client/src/**/*.tsx"
  - "client/e2e/{accessibility,text-size}.spec.ts"
---

# The look: the code rules, for Claude

It loads when Claude reads, writes or edits a file its `paths` match:
what to keep true when a component styles itself (ADR-055;
[conventions.md, The look](../../docs/conventions.md#the-look-adr-055)).

- **A screen follows `docs/design-language.md`** (ADR-090): a change to
  it reads "The principles", its patterns in "The patterns", "States" for a
  piece's states, and "Screen sizes" for a page's width; a pattern missing
  there is added first, amending ADR-090.
- **Colours are tokens,** `client/src/theme/tokens.ts`, by name, never a
  hex value; one they lack is added first, its pair in `tokens.test.ts`.
- **A colour given as a path goes in `sx`;** a `color` prop takes only a
  name. Lint refuses a path there, but not one kept in a variable.
- **Status is a tone:** `StatusChip` with a row in `STATUS_TONES`
  (`client/src/theme/status.ts`), the words carrying the meaning.
- **A corner is `RADIUS`, a size `h5`, `h6`, `body1`, `body2`, `caption`
  or `TYPE.figure`,** no capitals; a width beside text is `rem(px)`
  (ADR-075). Lint refuses the rest: `foundation/no-numeric-corner`,
  `foundation/no-written-font-size`, `foundation/no-subtitle2`.
- **One filled button per group;** heights by the theme's density; no
  outline removed.
- **Breakpoint props where a layout breaks,** CSS `display` deciding what
  shows, not a `useMediaQuery` branch
  ([conventions.md](../../docs/conventions.md#responsive-layout)); a list
  whose table and cards would each draw every row switches by
  `TableOrCards`, the rest of its page asking `useCards` (ADR-090, "The
  width switch").
- **The shared pieces first:** `ExpiryChip`, `displayQuantity`,
  `DetailLayout`, `ListTable`, `FilterRow`, `EmptyState`, `ListError`,
  `Reference`, `UndoSnackbar`, `PasswordField`, `NewPasswordField`,
  `IconBadge`
  ([conventions.md](../../docs/conventions.md#shared-pieces-for-screens-adr-055)).
- **Each new screen is in SCREENS,** `client/e2e/accessibility.spec.ts`,
  its violations fixed, never excluded; a sentence's link `underline="always"`.
- **No words typed into JSX:** they come from the catalogues, which lint
  holds (ADR-054; [conventions.md](../../docs/conventions.md#adding-text)).
- **A list a person reads is `intl.formatList`,** its names as text, or
  `listNameParts` to draw each as a link or a code: the join spaces a
  Latin name from 和 and 或 in Chinese, and lint refuses any other
  (ADR-090; [conventions.md](../../docs/conventions.md#adding-text)).
- **A link or `navigate()` to a top-level page passes `OFFER_BACK`**
  (`client/src/lib/offer-back.ts`) as its router state, so the page offers
  Back; the menu, the trail, an "up" link and a move after an action pass
  none ([conventions.md](../../docs/conventions.md#back-from-a-link-inside-the-app)).
- **A dialog's key goes on the component the page renders,** never on
  MUI's `Dialog`, which lint refuses
  ([conventions.md](../../docs/conventions.md#keys-that-rebuild-a-component)).
