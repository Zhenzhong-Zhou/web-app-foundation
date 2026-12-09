# The design language

How every screen looks and behaves, at every size
([ADR-090](adr/0090-the-design-language.md)). [principles.md](principles.md)
says what the product aims for; this says how a screen gets there. The
tokens, the type, the colours and the shared pieces it builds with are
[ADR-055](adr/0055-the-look.md) and
[conventions.md, The look](conventions.md#the-look-adr-055); the code
rules, [`.claude/rules/ui.md`](../.claude/rules/ui.md); the mark,
[brand/](brand/README.md). The Claude Design canvas that
[engineering.md](engineering.md#how-code-is-delivered) names has a row
for it: the type at each text size, on a laptop and on a phone, and the
rules for Chinese beside Latin letters and digits. ADR-091's boards add
each pattern as Home uses it, and a row of its own draws
[States](#states): a screen's five states, and each shared piece's own.

It came from a first-time viewer's look at Home (#335) and from two
walkthrough panels of personas, on 4 November 2026: who they are is in
[personas.md](../.claude/skills/usability-walkthrough/personas.md), and
how a panel walks a journey in
[the walkthrough skill](../.claude/skills/usability-walkthrough/SKILL.md).

A screen is built to it when it is new or next changed, the most-used
first: Home, Inventory, Orders, and the Receive and Ship dialogs. A
pattern a screen needs and this lacks is added here first, with an
amendment of ADR-090, as the pull request's first commit.

## Simple first, detail one step away

One app, in layers, rather than a simple mode beside an expert one:

| Layer | Who it serves | For example |
| --- | --- | --- |
| The surface | someone who knows nothing, or reads poorly up close | Home: a few large tiles, in plain words |
| One step | someone who checks in and learns fast | a tile opens its list, already filtered and sorted |
| The depth | someone who knows the trade | the list's columns, sorting and export; the record, its whole history |

## The principles

1. **Plain words, names before codes.** A person's words, not the
   trade's or the code's: "late", not "overdue"; "Code", not "SKU"; the
   product's or customer's name first, its code after.
2. **One name for one thing,** on every screen and in all three
   languages. A page is called what the menu calls it, everywhere that
   links to it; the glossary holds each word.
3. **The next step visible,** and one main action per screen. A person
   never has to guess what to do next, nor why they cannot.
4. **What can be clicked looks clickable,** with a hover and a focus
   state, and looks the same wherever it appears.
5. **Simple first, detail one step away.** The most-used screens are the
   plainest; detail is on the next screen, not on this one.
6. **Readable and tappable by everyone:** text to decide by at 16 px,
   targets of 44 px on touch, and nothing covering text or numbers.
7. **You never lose your place:** focus, a sort, a filter and Back come
   back as they were, and what was typed survives a reload.
8. **No default that can be wrong.** A choice that changes everything
   after it (selling or buying) starts with neither chosen.

## The patterns

Each with what holds it in the code today, or the issue that will.

### Status carried through

- Home's word and chip ("2 days late", "expired 4 days ago") show on the
  list and the record too, as colour, word and icon together
  (`StatusChip`, `STATUS_TONES` in `client/src/theme/status.ts`).
- Each status a tile counts is a filter on its list: a tile counting
  late orders opens Orders with Late chosen.
- A status says what is true now: an order with everything shipped reads
  "All shipped" until it is closed.

### Tiles open their lists

- A tile opens its list, filtered and sorted by what it counts:
  "Expiring soon" opens Inventory's expiring lots, the soonest first.
- The filter and the sort are in the address, so Back and a bookmark
  keep them (#302).
- A tile and the filter it opens share one name, the plainer of the two,
  in each language: "Late", never "overdue". A tile whose word alone does
  not say what it is about puts its page's name first: "Invoices · To
  issue".
- A tile with nothing to do stays in its place, quiet: muted, "Nothing to
  ship", still a link.

### Rows

- A list's row with controls of its own has one link, its name: the one
  way in. A click or tap elsewhere in the row, or on its card, opens
  nothing; the row tints under the pointer, which stays an arrow, so a
  screen reader and a pointer meet the same one link (ADR-093 v3; Stock,
  Reorder and Items, their cards and the Lot view).
- A row with nothing in it but what it opens, as Home's Recently opened
  and Getting started's steps are, is one link, its whole row.
- A row's own controls, a check box, a figure with its status and its
  actions, are targets of their own, never inside the link
  ([Text and targets](#text-and-targets)).
- The name first, then the code: "Omega-3 fish oil · OMG-120". A second
  code says what it is ("their ref. SO-DEMO-1").
- A table's Code column comes after its name, each table moved when its
  list is next changed, Inventory's on ADR-093's Inventory branch.
- A picker's option reads "Vitamin C 500 mg · VITC-100", the code grey
  after the name, a typed code still finding it and an exact one still
  leading its group (`VariantPicker`, #563).
- A code with a page of its own is a link wherever it appears, a lot's
  code included.
- A row's actions have words, not icons alone: one quiet button,
  "Actions" in grey with a small down arrow and no border, its tint and
  accent on hover and focus, named for what it acts on ("Actions for
  Vitamin C 500 mg", "Actions for lot VC-0302 at Shelf A2"), its
  column's header for a screen reader alone (`ActionsMenu`, ADR-093).
- Its menu groups its choices with dividers, "…" after one that asks
  more, and a line first where one says what comes next ("3 lots in 2
  places: you choose the lot next"). A choice that cannot be done here
  is greyed with its reason beneath ("Nothing on hand to move"),
  `aria-disabled` and still reached by the keyboard; one the role cannot
  use is not shown; a menu of one is a plain link.
- A place reads as its path, the warehouse first: "Main warehouse › Zone
  A › Shelf A2". Where it does not fit it is cut in its middle, "Main
  warehouse › … › Shelf A2": the warehouse and the place's own name
  whole, the shelves nearest the place kept while they fit, a path with
  nothing between them never cut. The whole path is on hover, on focus
  and on a tap, and in its accessible name. It starts where the row's
  name starts, and a lot's page names its place by the whole path
  (`PlacePath`, ADR-093, 93a; #639).
- A kind is a word: an item's type in a mixed list is a word on the
  row's second line beside its icon, and on the record the line under
  its title (#548, which gives each type its singular).
- An icon that tells a kind is never alone, and a kind takes no status's
  colour, since a kind is not a state: on Items' All, Stock and the
  lookup, "VITC-100 · Product" (`NameAndCode`'s `withType`).
- A list page's table keeps its own header row under the top bar while
  the page scrolls: the table's header cells, never a copy, so a screen
  reader keeps each cell's column (`ListTable`, ADR-090, #632). It is
  every list page's own table, not a record's lines, a dialog's table or
  one opened inside a row.
  - It stays while the table fits its box and the window is tall enough
    ([Height counts](#screen-sizes)): the window is decided by CSS media
    queries, whether the table fits by measuring it. A phone has cards,
    with no header, and paper a plain header row.
  - It is solid, in light and dark, with a line and a soft shadow under
    it only once it sticks; its words and its line are held in
    `tokens.test.ts`.
  - A focused control stops below it, by the one scroll margin
    ([The way back](#the-way-back)); the header's own controls, reached
    by Tab, leave the page where it is.
  - A header that sorts, pressed while it stays, brings the list's first
    row back under it, focus kept on that header: a sort starts the list
    again from its first page.
- A table wider than its box scrolls sideways, at any width, and its
  header goes with the page, since a header kept in step by script would
  be a copy. It is measured as the box or the table changes size, so
  Show 50 more is counted as well.
  - Its box takes keyboard focus, a region named "Stock, scrolls
    sideways" in the reader's language.
  - The name stays pinned, wherever it stands in the row, and the row's
    Actions at the end, the last column a list heads with `ActionsHeader`
    (E12a), so each row's Actions shows without scrolling. The name is
    the column a list marks, `NAME_COLUMN` or `name` on `SortHeader`, as
    `ACTIONS_COLUMN` marks the Actions: a column before it, Movements'
    When, passes under it as the box scrolls, and a list with none marked
    pins its first column, after a tick box where it has one.
    `name-column.test.ts` holds every list to one or the other, so a list
    too wide with neither fails (81a).
  - The pinned name keeps a least width, 320 px in rem with its picture,
    so the demo's longest name takes two lines at 1366, not the five its
    narrowest gave; the other columns pass under it.
  - A pinned name stops at two lines, a longer one ending in "…", and its
    whole name shows in a tooltip on hover and on focus; Escape closes it
    and the pointer can rest on it (WCAG 1.4.13). The cut is CSS's, so
    the link's text stays the whole name for a screen reader
    (`CutName`, 83a).
  - Both are pinned only while together they take no more than half the
    box; past that, the name alone. It follows the box's width, never
    how far the table has scrolled, so the pins do not change sides.
  - An edge shows on a pinned side only while columns lie under it: at
    the start once the table has scrolled, at the end while more lies
    past it.
  - The box's scroll padding is the pinned sides' widths, so a control
    reached by Tab or Shift + Tab is scrolled wholly clear of both.
  - A pinned cell keeps its row's tint, under the pointer, ticked or
    opened, in light and dark, and so does the fade beside its edge. A
    row whose cells do not stand under the columns, an opened row's
    detail or a line across the row (`SPANNING_ROW`), pins nothing.

### Numbers

- A number says what it counts: "12 left · reorder at 36", not "12 of
  36".
- A number column takes the width its header and figures need, no more;
  the text columns take the rest. A wider frame gives its extra width to
  the names, so each of Stock's number columns is as wide at 1920 as at
  1366 (`NUMBER_COLUMN`, E1).
- One format, the page's (`displayQuantity`): "48", not "48.0000", a
  dialog's text included (#160). Only a field keeps the exact places it
  takes.
  - A dialog's sentence reads a quantity by `displayQuantity` or
    `displayWithUnit`; `foundation/no-padded-quantity` fails, in a file
    that imports MUI's `Dialog`, on `withUnit` and on a `formatQuantity`
    whose text is read, as a message's value, a list, a template or a
    words prop, and lets a field's value, a state's start and a setter
    pass (`client/src/quantity-lint.test.ts`).
  - On the server, every message that holds a quantity writes it
    through `readableQuantity`, or a document's `formatQuantity` (ADR-090,
    amended December 2026; #160, #798): "10 ordered, 4 already
    shipped.", with no thousands separator, which the screens add. A
    test reads each message whose placeholder names a quantity, and the
    value each call gives it, and fails on one passed on as SQL gave it
    (`server/src/i18n/quantity-in-words.spec.ts`).
- Numbers are right-aligned in tabular figures, and nothing covers them:
  a pinned column never sits over a cell.
- The figure beside a status is the figure it judges, or links to where
  it is worked out. Items' Low and Out open the item's "Where it stands",
  the figures they judge, and the stock on hand beside them, read from
  the same count with what of it is not usable, opens Inventory for that
  item alone (`item-rows.tsx`; ADR-093, #570, #590).

### Sorting and filters

- A list sorts on the few columns a person decides by; its default is
  the one most asked for, named in that list's own ADR (ADR-092).
- What sorts looks sortable before it is pressed: a faint up-and-down
  arrow on each header that sorts, the sorted one's solid for its way,
  the default marked while nothing else is chosen, `aria-sort` on the
  header (`SortHeader`'s `atRest`; Stock, the Lot view and Reorder, each
  other list as it is next changed). The sort is kept in the address
  with the filters.
- A date column shows the date the list is sorted by; where a list keeps
  two dates, the column's header switches between them.
- After sorting from the keyboard, focus stays on the column's header.
- A list its filters made empty is No results, as
  [the five states](#the-five-states) say.
- A list's dates are one When field opening a menu: Today, This week,
  This month, Last 30 days, Last month and This year, each with its
  dates beside its name, then Choose dates… with From and To, then Any
  time. A period ends on the organization's today, in calendar days, a
  week from Monday in every language; a range is written by
  `formatRange` in the reader's language, the year once, and in Chinese
  2026年11月1日至20日 (`client/src/inventory/when-menu.tsx`,
  `client/src/lib/date-range.ts`; Movements first, the other lists as
  each is next changed, ADR-090's amendment for ADR-093).
- Where a list filters by things known by name or number, one find box
  finds them, by the top bar's lookup and the reader's permissions:
  exact matches alone when there are any, close ones under "Close
  matches" only when none; a choice becomes its chip and the box
  empties (`client/src/inventory/movement-finder.tsx`). It never filters
  by free text.
- Every filter set is a chip under the row, its × removing it; a chip's
  words wrap, never ending in "…" (`client/src/components/filter-chips.tsx`).

### Lists on a phone

- Below 600 px a list's rows become cards: the name, its status, and the
  one or two numbers that matter, the card opened by its name, as its
  row is (#159). Each list names its card's fields, built list by list as each
  is next changed.
- Above it, a table scrolls inside its own container, as ADR-055 set,
  and shows where it is cut (`scrollShades`, `client/src/theme/cut-edge.ts`).
- Until its cards come, a table that stays a table on a phone owes four
  things (#159):
  - its key columns first, and its name column fixed while the rest
    scrolls;
  - a visible edge where it scrolls;
  - its scrolling part taking keyboard focus, with a name;
  - a detail opened from a row opening below it, the scroll kept, never
    sliding the table sideways.
- The shared list table gives the fixed name, the edge and the named
  box taking focus to every list that scrolls sideways, at any width
  ([Rows](#rows)); a list's key columns first and its detail below a row
  are its own.
- Inventory's two tabs have their cards (ADR-093): Stock's holds the
  name, the status, On hand, Free and Expires first, and opens to Held,
  Coming and its lots; Reorder's holds the name, the status, "12 left ·
  reorder at 36" and the main action; at `sm`, the suggested order too.
  Movements' came with its branch; the next is the item's names
  table's, in Items' next.

### A main action the role cannot use

- One quiet line in its place says who can do it and whom to ask:
  "Raising orders is for Sales or Admin. Ask Demo Owner."
- Help hides the steps a role cannot take.

### Refusals at their field

- Each form checks itself (`noValidate`) and says under each field what
  it needs, focus on the first one's visible control, through one shared
  hook, `useFormCheck` in `client/src/lib/use-form-check.ts` (#310). Every
  refusal says what to do next ([principles.md](principles.md)).
- A form made `noValidate` covers each check the browser made before: a
  required field, a number's bounds and its step, a number's or a date's
  type, each said under its field, or left to a refusal from the server
  said at it. An entry the browser holds but cannot read, a date typed in
  part or a number with a letter in it (`validity.badInput`), is refused
  at its field, never read as empty and sent as none (`unreadableEntry`
  in `client/src/lib/use-form-check.ts`; #818's second review).
- A field's refusal goes once that field is changed, not when the form is
  sent again (#764).
- A form's main button is not greyed for a missing field, since pressing
  it is what says what is missing; it is greyed only while it saves
  (#764).
- A field brought into view brings its label, in a dialog and on a page,
  so a refused Name never sits under the dialog's top edge (#310's hook).
- A refusal from the server is put at its field by name, scrolled to and
  focused, and one that matches no field comes into view with focus
  (#310, #148); today it is one line above the form (`FormError`).
- A refusal from the server shows no field path or code, and says what
  to type, with an example: a currency such as CAD, never
  `lines.0.currency must be a 3-letter ISO code` (#148).
- A long form, an order, a run or an invoice, shows a summary at its
  top, each refusal a link to its field and focus on the summary, as
  GOV.UK's error summary does (#310).
- A dialog or a short form focuses its first refused field instead.

### Loading

- Every wait past 250 ms shows something (`INDICATOR_DELAY_MS`): a
  list's placeholder, a button's own progress
  ([conventions.md, Loading states](conventions.md#loading-states)).
- A tap inside the app shows the top loading bar at once, a screen's
  code loading included (#431).
- The app's first load says it is loading, in words, and after 10 s that
  the network is slow.

### Actions that cannot be undone

- Never the page's biggest button, and they ask first, in one sentence
  that says what happens: "Close SO-000003? It can't be reopened."
- An action that can be undone runs at once and offers Undo
  (`UndoSnackbar`).
- Undo's message sits where every message sits, at every width
  ([After saving](#after-saving)): above any pinned bar and an open
  dialog's buttons, the page gaining room at its foot while it shows, so
  the last row can scroll clear of it (#545, #700; `UndoSnackbar` is
  `FootSnackbar` and its Undo button).
- Focus goes to Undo only when the control that started the action is
  gone, as after Move in Items.
- Its timer waits while focus or the pointer is on it, and runs again
  once both have left (`FootSnackbar`, every message's). Undo's message
  is the one with an action that still leaves on its own, after 10 s,
  since the change it undoes settles when it goes; its Close, every
  message's, settles at once.

### Unsaved work

- A long form (an order, a run, an invoice) keeps what is typed in this
  browser as it is typed, and offers to continue when it opens again;
  cleared once saved and at sign-out. A short dialog keeps nothing.
- Leaving still asks first
  ([conventions.md, Unsaved changes](conventions.md#unsaved-changes)),
  but a phone discards a tab without asking, and Safari ignores the
  question, so asking is not enough (#198, #263).

### A field with a known set of values

- A list, never free text: the currency in the reader's words (加元 CAD),
  filled from the partner's price list; a unit, a country, a type.
- A select's empty choice is named in words ("Everywhere", "All
  actions"), not a blank box (#274).

### Exports

- In the same place on every list, the recall list included, and in the
  screen's words and the reader's language, never a code such as
  `just_enough`.

### After saving

- The record takes the form's place in the history, so Back does not
  open an empty form.
- The message says what happened: "Draft saved. Confirm it to send.",
  not "Order raised" for a draft.
- A form that adds a record has a second, text button, "Add and add
  another", the main button still opening the new record (#562 for
  Items' Add item).
- It saves, says what was added with Open ("Added “Vitamin C 500 mg”."),
  and clears the form, keeping what repeats: the type, the category and
  the unit, so nothing is typed twice (WCAG 3.3.7).
- The page shows what changed; the message says what happened. A message
  is for a change the page no longer shows where the person is looking:
  the page moved on, or the record is elsewhere (ADR-090, amended
  December 2026).
- While the page stays, the word is beside what was saved, not at the
  foot of the screen (#543, #486):
  - A form says what it saved, beside its button: "Your details are
    saved. Colleagues see them on People." on Your account's work
    details, "Your name is saved." on its name, and Change password's
    "Password changed.", with how many other devices were signed out,
    never a bare "Saved." above fields that stack on a phone.
  - A field that saves itself says so twice: "Saves as soon as you
    choose." under it, and after the choice "Language saved.", in the
    language just chosen, kept until the next choice. It comes first,
    above the fields a Save submits, so that Save, grey until one
    changes, never sits under it as if it were its own (finding 1 of
    ADR-090's review: both personas of `join` read it so).
  - Each word is a status region on the page before the save, so a
    screen reader says it when it comes (WCAG 4.1.3), and it is brought
    into view as it comes, below the top bar and 24 px above the screen's
    foot (`SavedWord`, `client/src/account/saved-word.tsx`). A form's goes
    at the next change to it, so it never vouches for an unsaved value.
- The message at the foot is one piece, `FootSnackbar`, which draws the
  toast, Undo's message and the export's refusal (ADR-090, amended
  December 2026; #700, #545):
  - **With a button it stays** until the button is used or its × is
    pressed (WCAG 2.2.1); a plain one leaves after 4 seconds. Undo's
    message is the one with a button that goes by itself, after 10
    seconds wherever it shows (`UNDO_MS`), since the change it undoes
    settles as it goes: the gallery sends a removal only then. Its ×
    settles it at once, as the time would.
  - **Any message's timer waits** while the pointer or focus is on it,
    and runs again once both have left.
  - **Messages shown at once stack** in one place, the toast provider's,
    a confirmation above Undo's message or a refusal, and what stays
    until closed below them: none covers another, and none replaces
    another (ADR-090's review, finding 9).
  - **It never covers what is pinned at the foot.** What is pinned sets
    one offset, `--pinned-foot`, as the top bar sets `--bar-height`
    (`client/src/layout/foot-room.ts`): Reorder's bar of chosen items,
    and an open dialog's buttons where the dialog stands on the foot, a
    form dialog on a phone or one as tall as its 32 px margin allows. The
    message sits above the largest offset; a short card, a confirmation,
    stands clear of the foot and the message stays below it.
  - **The page makes room for it:** each message publishes its height as
    `--message-foot` while it shows, the page's `main` gains that at its
    foot and Reorder's bar rides above it, so a list's last row scrolls
    clear.
  - **Its button and its × are 44 × 44 on touch,** by the theme's
    buttons ([Text and targets](#text-and-targets)).
  - Home's, Items' several at once and the gallery's messages follow
    through `UndoSnackbar`, the export's through `FootSnackbar`, and a
    language that failed to load through the toast's stack.

### Headings and their actions

- A page's heading and its actions are two groups; below the space they
  need, the actions drop to their own line, right-aligned, and wrap
  among themselves (#275;
  [conventions.md, Responsive layout](conventions.md#responsive-layout)).

### The bell and Home

- The same counts in the same words: the bell does not say 3 where Home
  says 26 of the same thing.

### The way back

- A page reached by a link inside the app offers Back (`OFFER_BACK`); one
  opened from the menu, a new tab or a bookmark does not
  ([conventions.md, Back from a link inside the app](conventions.md#back-from-a-link-inside-the-app)).
- A breadcrumb shows the way the person came, not a page they never
  visited.
- Back returns a list as it was: its loaded rows, its scroll, and focus
  on the row the person opened (#473, #509). Its filters and sort come
  back from the address, and Stock's opened rows, a place's opened lots
  with them (`?open=`).
  - After Show more, the rows shown are read again, page by page, before
    they show, and focus is on the link the person followed from its row,
    or the row's first link if that is gone: on Items, Stock, Reorder and
    Movements (`useKeysetList`'s `keep`, `useRowReturn`, `return-focus.ts`;
    P2a, #473). A page failing on the way keeps the pages before it, with
    Try again.
  - One record is kept for each history entry, the last twenty, so Back
    twice finds each list's row.
  - #509's scroll on a change of page stays its own.
- Back to Home focuses the tile the person left from (`return-focus.ts`,
  ADR-093).
- A page reached by a link puts focus on its title, so a screen reader
  hears where it is, as GOV.UK and React Router advise for an app that
  changes pages without reloading (#565).
- Today the item's page does when a link brings a person there
  (ADR-093), and a page whose action took away the focused button, by
  `PageHeader`'s `headingRef`, such as after Remove a member, Delete a
  role or a category, and Issue an invoice.
- Nothing under the top bar covers the focused control (WCAG 2.4.11):
  one scroll margin on the root, the bar's height, a list's stuck
  header's and 8 px (`scroll-padding-top`, `client/src/theme/index.ts`;
  #507's 41).
  - The bar's height is measured once, `--bar-height` on the root
    (`useBarHeight`), and what else stays under the bar reads it: the
    details layout's and the role editor's summaries, Customise Home's
    Done row, Help beside the page and a link's landing (`useArrival`).
  - A stuck header sets `--stuck-header`, its own height, while it
    sticks, and 0 otherwise.
  - A dialog's buttons and a message at the foot (Undo's among them) sit
    at the foot, not under the bar, the message above the buttons and
    any pinned bar ([Height counts](#screen-sizes),
    [After saving](#after-saving),
    [Actions that cannot be undone](#actions-that-cannot-be-undone)).
- A control that takes focus inside a table's scrolling box is brought
  wholly into view, never left half past the box's edge. `ListTable`
  does it itself for every list too wide, so no list passes `wholeOnFocus`
  by hand; its stuck and sideways styles are built once for each theme
  (#642).

### One Settings page

The rail's Settings opens one page of the setup links, as Shopify's and
GitHub's do, built with #513. Today the menu holds a Settings group of
six links (`client/src/layout/navigation.ts`), and Categories opens from
Items' category filter, Manage categories.

- Its links are grouped by what they set up: the organization, people
  and access, the catalogue, money, and documents.
- Each link has a line under it saying what that page is for.
- Settings stays highlighted on every page under it, Categories
  included.
- The lookup then finds each page it links to (#154).

### Arranging your own screen

Where a person may arrange a screen: Home, by Customise Home (ADR-091),
and the places #337 names, each when its trigger comes.

- One button opens it, named for what it changes ("Customise Home"),
  beside the part it changes, not in a menu.
- Each thing that moves has a handle, and Up, Down and Hide as buttons,
  always there, so dragging is never the only way (WCAG 2.5.7). The
  keyboard drags too: Space to pick up, the arrows to move, Space to
  drop, and a screen reader hears the new place.
- What may not move stays in view, faded, with a lock and words saying
  so.
- What is hidden waits in one list below, each with Show.
- Done saves; leaving with changes not saved asks first (Unsaved work).
  Reset to default returns to the order the person's role gives.
- It changes that person's screen alone, on every device they use.

### Text and targets

- Text by its role, at the Standard text size:
  - a name, a figure, a status, a tile's label and a field's label at
    rest are 16 px, the text a person decides by;
  - a label floated above its value, a code, a filter chip and a line
    that explains a figure ("Bought · 48 at a time") are 14 px;
  - a caption is only for footnotes, and nothing else a person reads is
    under 14 px, stricter than Material's 12 px labels, for older eyes
    and for Chinese.
- Two kinds of place are under it today, both on #566: a floated label
  at 12 px, which waits for its decision on labels above the field, and
  six captions at 12.5 px that ADR-097's branch added. The line under a
  reorder point's item is on `body2`, and a quick filter is 14 px in the
  theme (`MuiToggleButton`, `QuickFilterPill`), as a status chip is
  (`MuiChip`).
- The scale steps by 1.25: a section heading at 20 px and a page's title
  at 25 px, so a heading is told apart by size, not weight alone. Line
  heights sit on a 4 px grid: 16 on 24, 14 on 20, 20 on 28, 25 on 32; in
  Chinese, with more room for its strokes, 16 on 28 and 14 on 24.
- The text size is named in words where a person looks for it, not only
  behind their initials.
- On touch every target is at least 44 × 44 px (#170); with a mouse,
  WCAG's 24 px minimum, which axe checks on every screen in `SCREENS`
  (`wcag22aa`).
- On touch a row keeps ADR-055's touch density: the row at least 44 px
  tall, and each control in it a 44 × 44 target by its padding, not a
  bigger glyph; with a mouse, compact rows (Items' rows).
- The 44 px is the theme's touch density, held once, each rule under
  `TOUCH`, `@media (pointer: coarse)`, in `client/src/theme/index.ts`
  ([conventions.md, The look](conventions.md#the-look-adr-055); ADR-090,
  amended December 2026; #170):
  - **A least height, never a fixed one,** so a row of two lines, or
    Larger text, grows past it: a table's row (`MuiTableRow`), a
    picker's option (`MuiAutocomplete`, set on its listbox, whose own
    rule for an option would win), a menu's entry (`MuiMenuItem`), a
    field and a select (`MuiInputBase`), and a switch's target
    (`MuiSwitch`, its 14 px track and 20 px travel as they were; a
    small one, as the Variants table's Active, drawn as any other, small
    for a mouse alone, by a selector as deep as the library's own for
    that size). A
    button, an icon button, a chip and its ×, a check box and a radio
    were a fingertip before, and a quick filter's width now joins its
    height.
  - **Six pickers** get it from the theme alone, none with a height of
    its own: the lookup, `VariantPicker`, the time zone picker,
    `lot-fields.tsx`, `movement-finder.tsx` and
    `new-supplier-return-dialog.tsx`; the partner picker's own line went
    with it. The component library gives an option 48 px below 600 and
    36 px above, so on a tablet all of them were short. On a tablet they
    are now 44; a phone keeps the 48, as a menu's entry does, so the
    least height lowers nothing a phone had.
  - **Under a mouse nothing changes:** compact rows, targets of at least
    24 px. `pointer: coarse` reads the main pointer, so a touch laptop or
    a tablet with a mouse can get the other density; a choice per person
    is ADR-055's, deferred.
  - `theme/index.test.tsx` holds each least height, and that none is set
    outside `TOUCH`.
- **The touch check** (`client/e2e/accessibility.spec.ts`, beside axe's
  24 px) first proves the test's device counts as a finger,
  `matchMedia('(pointer: coarse)')`, which `hasTouch` alone gives in
  Chromium, WebKit and Firefox. It then measures every link, button,
  field, select, switch, option, menu entry, check box, radio and tab, 44
  px each way, at 820 × 1180 and 390 × 844, on Items, Stock by lot with a
  lot row's Actions open, Reorder, New order with Supplier's list open,
  Your account and an item's page with its Variants table (#170); and
  that each switch's thumb sits on its track.
  - A link inside a sentence is exempt, as WCAG 2.5.8 exempts it.
  - Each place known to be short is one entry in the spec's
    `KNOWN_SHORT`, with its issue, so the check passes on the branch and
    fails on a new one:
    - a link in a row or a card: a lot's code, "64 left · reorder at
      100", a stock figure (#606);
    - a sort header's label, 24 px tall (#170);
    - Your account's See all your work, a link on its own line (#170);
    - an item's All movements of its code, a link on its own line, 24 px
      tall (#170).
  - A target short on a screen the check does not walk is not found:
    ADR-090's Deferred holds that.

## States

What a screen shows while it reads, and how each piece it is built from
looks in each state it has
([ADR-090, amended](adr/0090-the-design-language.md#decision--the-five-states-and-each-pieces)).
The canvas row "状态 第一版 · States v1" draws them, in English, French
and 中文, light and dark. Each with what holds it in the code today, or
the issue that will.

### The five states

Every screen, and each part of one that reads on its own, is in one of
five; Items drew them first (ADR-092), and its words are the examples.

- **As it should be:** what it read, whole: Items' rows, with how many
  under them, always (P1a, #638). "Showing 50 of 312 items" while there
  are more, beside Show 50 more; "31 items" once every one is shown, and
  the same for codes on Stock and Reorder, and lots on the Lot view. No
  column numbers the rows.
- **Empty,** in one of three kinds, each in its own words:
  - **First use** says what to add first, with the action: "No items
    yet. Add what you sell first, or the raw materials you make it
    from.", with Add item; where the action is not the role's, its line
    instead ([A main action the role cannot use](#a-main-action-the-role-cannot-use)).
  - **No results** names the filters that are on, with one button that
    clears them all, as Items' Show all items does; each chip's × still
    clears one.
  - **Done** is the goal reached, and says so: "Every item has a
    category."
- **Loading:** as [Loading](#loading) says, a table's head kept above
  its placeholder rows, so a header pressed to sort keeps its focus
  (`PlaceholderRows`).
- **Failed:** the part alone says it could not be read, with Try again
  (`ListError`), never an empty state, which would say there is
  nothing.
- **Partial:** what came is kept, and what did not is said beside it:
  - Items' Show 50 more, failing, keeps the rows and says "The next 50
    could not be loaded.", with Try again (#544 for every list).
  - A search with no match on this tab says where the matches are:
    "Nothing in Products matches “vit”. 3 items in Supplies match.",
    with See in Supplies.

### Each piece's states

Each piece draws its states once, here and on the canvas; a feature
draws a piece again only where it differs. The nine states are Material
3's set: selected is chosen, ticked or on; busy, while it works; invalid,
refused.

| Piece | Rest | Hover | Focus | Pressed | Selected | Disabled | Busy | Invalid | Dragged | To build |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| The main button (`MuiButton`) | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | — | — | — |
| A plain button, text or outlined | ✓ | ✓ | ✓ | ✓ | — | ✓ | ✓ | — | — | — |
| The tonal button (`TONAL`) | ✓ | ✓ | ✓ | ✓ | — | ✓ | — | — | — | #507's 48: a variant in the theme, not three props by hand |
| A link (`MuiLink`) | ✓ | ✓ | ✓ | — | — | — | — | — | — | — |
| A field | ✓ | ✓ | ✓ | — | — | ✓ | — | ✓ | — | #566: its floated label at 14 px |
| A select, or a picker | ✓ | ✓ | ✓ | — | ✓ | ✓ | ✓ | ✓ | — | #566: its floated label at 14 px |
| A check box and a radio | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | — | — |
| A switch (`MuiSwitch`) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | — |
| A chip: a status, a filter's with its ×, a quick filter | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — |
| A tab | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — |
| A row | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | — | #606: a link in a row, short on touch |
| A tile | ✓ | ✓ | ✓ | ✓ | — | — | — | — | ✓ | — |
| A dialog | ✓ | — | ✓ | — | — | — | ✓ | ✓ | — | — |
| The message with Undo (`UndoSnackbar`) | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | — |
| Load more (`LoadMoreButton`) | ✓ | ✓ | ✓ | ✓ | — | — | ✓ | — | — | #544: each list but Items, Stock, Reorder and Movements passes its failed page |
| The opening row, a row's places or a place's lots (`aria-expanded`) | ✓ | ✓ | ✓ | ✓ | ✓ | — | ✓ | — | — | — |
| A row's Actions (`ActionsMenu`), selected while open, a choice greyed with its reason | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | — |
| A header that sorts (`SortHeader`), selected while it sorts | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | — | Items, Orders, Invoices and Credit notes: `atRest` as each is next changed |
| A drag handle (Customise Home's) | ✓ | ✓ | ✓ | ✓ | — | — | — | — | ✓ | — |

- **✓ marks a state the piece has,** and — one it has not; in To
  build, — means nothing is left to build.
- **Pressed looks as hover does:** the theme turns MUI's ripple off, the
  hover and the focus ring showing what it did (`MuiButtonBase` in
  `client/src/theme/index.ts`).
- **Busy says what it is doing,** a button's word changing ("Add item",
  then "Adding…") and the dialog holding still while it saves
  (`DialogFooter`); Load more says "Loading…".
- **Focus is one ring,** as
  [conventions.md, The look](conventions.md#the-look-adr-055) says; a
  dialog takes focus in, and gives it back to what opened it when it
  closes.
- **Dragged lifts** with the lift's shadow and an accent edge, where it
  would drop a dashed box (`DraggableTile` in Customise Home).

### Their look

- **Each state's look is a token,** as Material 3's state layers are,
  read through the theme as
  [conventions.md, The look](conventions.md#the-look-adr-055) says.
- **Every state keeps its text at 4.5 : 1 and its edge and focus ring
  at 3 : 1,** in light and dark. A disabled control is exempt, as WCAG's
  1.4.3 and 1.4.11 say; the line beside it saying why stays at 4.5 : 1.
- **A disabled control keeps its enabled size** (#170).
- **Held today in part:** `tokens.test.ts` holds an entry hovered,
  focused or chosen, the tonal button, the opening row and a quick
  filter in each state (#561, b62ec32b), and a list's header while it
  sticks (its words and line on the head, and the accent as its focus
  ring, for ADR-060's six presets); `index.test.tsx` a switch's track,
  #557's hover and a quick filter's 14 px; #561 holds every piece in
  every state.

## Screen sizes

By width, as Material 3's window size classes do, on the theme's
breakpoints:

| Class | Width | Devices |
| --- | --- | --- |
| Phone (`xs`) | under 600 px | phones; a foldable closed, as the iPhone Duo at about 466 |
| Small tablet (`sm`) | 600–899 | a tablet upright; a foldable open, as the Duo at about 890; a phone held sideways |
| Tablet sideways (`md`) | 900–1199 | a tablet held sideways, a small laptop |
| Laptop (`lg`) | 1200–1535 | laptops; the menu becomes a rail |
| Desktop (`xl`) | 1536 and wider | desktops |

- **One frame for every signed-in page:** 1,600 px with its gutters,
  centred beside the rail, one setting (`FRAME_WIDTH`,
  `client/src/layout/frame.ts`). About 68 px stays empty on each side at
  1920, 388 at 2560, and none at 1366, where the window is narrower than
  it. It is in px, not rem, so it stays 1,600 at Large and Larger text;
  wide enough for a table's columns, and stopping short of a table wider
  than a person reads across (ADR-090, #632).
- **A narrower page keeps `lg`'s 1,200 px,** centred like the frame, so
  it looks as it did: Home, Your account (`/account`) and Organization
  (`/settings/organization`).
  - Each says so in its route, `narrower` in `client/src/routes.ts`, and
    the layout reads it from the matched route; this list and those
    routes agree.
  - Why they are narrower: Home's tiles would be 510 px wide at the
    frame's width, and a form's fields too long to read.
- **A page sets no width of its own:** `client/e2e/page-frame.spec.ts`
  opens every signed-in route at 1920 × 1080 and holds the page to its
  route's width, centred.
- The canvas draws the frame, the narrower pages, the header and the
  table too wide in the rows "页面宽度和表头 第二版 · v2", "第三版 · v3"
  and "第四版 · v4"; v4 is the last, with Actions pinned at the end.
- **Each pattern says what it does in each class,** as Lists on a phone
  does.
- **Height counts:** on a screen under about 700 px tall (a phone held
  sideways, the Duo open, about 626, or closed, about 678), nothing fixed
  takes more than the top bar, with one exception.
  - A list's header stays under the bar from `lg` on a window at least
    500 px tall, since only a laptop's window is that short at that
    width (a 1366 × 768 screen's browser window is about 640 to 670 px);
    from `md` it needs 700 px, so a tablet held sideways, 1180 × 820,
    keeps it and a phone held sideways does not. Below 900 px it goes
    with the page.
  - A dialog's buttons stay pinned at its foot at every height, only its
    body scrolling, since a form taller than the dialog hides them at any
    height: Add item at 1366 × 768 and Receive at 890 × 626 had theirs
    below the fold (#564, #828).
    - It is one rule in the theme (`MuiDialog`), for every dialog and
      none edited by hand: the `<form>` between the paper and its parts
      is a column, so the body scrolls and the buttons stay. A dialog
      with no form already has them in the paper itself.
  - Below 600 px a form dialog fills the screen, by CSS at the
    breakpoint: `100dvh`, no margin, no corners. A dialog with no form, a
    confirmation, stays a card (ADR-090, amended December 2026; #564,
    #567).
    - No dialog asks the window's width itself, so its first paint is
      right: `theme/dialog-full-screen.test.ts` fails on a
      `fullScreen={…}` in any file. A dialog always the whole screen, the
      lookup, Help on a phone and the image viewer, says a bare
      `fullScreen` and draws its own paper and its own way out.
    - A Close sits at its top, before the title (`VersionPaper`, drawn
      once for every dialog): 44 × 44, named "Close", outside the part
      that scrolls, so Cancel has a twin always in view. It closes as
      Escape does, through the dialog's own `onClose`, and is off while a
      save holds the dialog; it is shown wherever the dialog fills the
      screen, so a desktop window narrower than 600 px has it too.
    - A dialog that saves holds every way out while the save is on its
      way, its Close, Escape and a click outside, by withholding its
      `onClose` (`submitting ? undefined : close`), as Cancel is held:
      `theme/dialog-held.test.ts` fails on one that does not (ADR-090's
      review, finding 21).
  - The phone's keyboard lies over the dialog, not under it: Chrome on
    Android and Safari on an iPhone shrink only the visible part of the
    page when it opens, so `dvh` stays and the buttons may sit beneath the
    keys until it closes.
    - The field typed in keeps a 24 px margin above and below it when it
      scrolls into view, so it is never left at the keys' edge or under
      the title.
    - Both actions remain: the Close for Cancel, and for the main action
      the keyboard's own key as Enter; after a quantity on an iPhone,
      whose number pad has no Enter key, Done above the keys, then the
      button.
    - No browser test opens a keyboard, so it is checked by hand on a
      phone, MC-1577.
- **Both sides of a breakpoint:** a layout is checked just below and
  just above each one, since a slightly different scale or Split View
  tips a device over; the Duo open sits about 10 px below 900.
- **A foldable opening or closing** re-flows to its new width and keeps
  what was typed.
- **Nothing works only by hovering;** a tablet and a foldable are touch
  screens.
- **The menu** is a rail from `lg`, and below it ADR-055's drawer, with
  its words, not a rail of icons.
- **Settings is one entry in the menu,** opening
  [One Settings page](#one-settings-page), so the rail no longer hides
  Settings links at 1366 × 768, as it does today (#513).
- **The top bar** below `lg` has a short word under each icon, as a
  phone's tab bar has, the app's own names (Notifications under the
  bell); on a narrow phone the organization's name shortens first.
- **Help** sits beside the page where there is room; where there is not,
  it is a modal side sheet that keeps focus inside it, so nothing focused
  sits under it (#272).
- **Checked** by the before-and-after screenshots at each class, the
  Duo's two sizes among them; by the walkthrough panel, which gives the
  classes to a journey's personas in turn unless the journey names its
  own sizes; and by `/production-readiness`'s device pass on real devices
  before real users.

The Duo's sizes are estimates, at the 3× scale iPhones use, until
measured on the device.

## Chinese beside Latin letters

- A space between Chinese and Latin letters or digits: "D3-1000-120
  已有库存下限", "另外 4 个".
- A list joins with 、 and its last item with 和, the joiner adding the
  space beside Latin text, once on each side (`joinList` on the server;
  `makeIntl`'s `intl.formatList` on the screens; on each side the only
  join lint allows).
- A list item that holds 和 itself is worded so the join does not double
  it: 采购订单、销售订单及其价格, not 采购订单和销售订单和订单价格 (#150).

## How it is held

- **The code rules:** `.claude/rules/ui.md` points here, so Claude Code
  reads it with every screen's files.
- **`/code-review`** judges a screen the change touches against it.
- **The walkthrough panel:** every pull request that changes what a
  person sees walks the journeys it touches, the personas at once, in
  [the review step](engineering.md#the-review-step)
  (`/usability-walkthrough panel <journey>`), and what two personas or
  more hit is settled here.
- **The canvas:** a design is drawn there, at the classes it changes,
  before its code. A changed design is a new row, titled with its
  version, never drawn over the old one: every earlier row stays as the
  design's history, and the version the build follows is named in its
  ADR. [States](#states) names the row it follows.

## Not yet

Each in [ADR-090](adr/0090-the-design-language.md#deferred--each-with-what-brings-it-in),
with what brings it in: a list beside its record on a wide screen; a
dual screen's hinge; a test with real people; and ADR-055's density
setting per person.
