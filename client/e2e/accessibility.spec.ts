import AxeBuilder from '@axe-core/playwright';
import type {
  APIRequestContext,
  Locator,
  Page,
  Request,
} from '@playwright/test';

import { expect, test } from './fixtures';
import {
  createCategory,
  created,
  createLocation,
  createPartner,
  createProduct,
  daysFromNow,
  inviteByLink,
  joinByLink,
  roleIdNamed,
  signInAs,
  uniqueEmail,
} from './support/api';
import { numberingChangedSevenWays } from './support/audit';
import { shownCards } from './support/customise-home';
import { printedDemoSale, shippedTwoBoxes } from './support/demo-sale';
import { dragByKeyboard } from './support/drag';
import { lateInDatabase } from './support/loans';
import { confirmEmailInDatabase } from './support/mail';
import { releasedRun } from './support/stock';
import { deploy } from './support/version';

/**
 * WCAG 2.2 AA on the main screens, in both colour modes (ADR-055, step 6).
 *
 * axe finds what a machine can: contrast, names, roles, landmarks, labels.
 * It cannot say whether a page makes sense read aloud, or whether focus goes
 * somewhere sensible after a dialog closes; those stay in manual-checks.md.
 * What it can find, it finds on every run, so a token change that drops a
 * chip's text below 4.5:1 fails here rather than on someone's screen.
 *
 * A new screen gets a line in SCREENS. A violation is fixed, not excluded:
 * the rules are on by default, and none is turned off.
 */
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * One row per screen: where it is, what says it has loaded, and what to
 * open on it first, if anything.
 */
interface Screen {
  name: string;
  path: (seed: Seed) => string;
  ready: (page: Page) => ReturnType<Page['getByRole']>;
  open?: (page: Page) => Promise<void>;
  /** A new version out before the screen loads (ADR-081). */
  version?: 'newer' | 'urgent';
  /**
   * A page's source, whose chunk will not load while version.json still
   * names this build: a real failure, so the crash page (ADR-081). Both
   * are the static host's files, never the API's; clientFiles finds the
   * chunk.
   */
  broken?: string;
  /** The rail folded on this device, as a person may keep it. */
  folded?: boolean;
  /**
   * What this screen alone needs, beside the seed, so the other screens
   * draw as they did: its ids, as `Seed.more`.
   */
  more?: (api: APIRequestContext, seed: Seed) => Promise<More>;
}

/** What a screen's `more` added. */
interface More {
  productId?: string;
  orderId?: string;
  /** A production run released, for its Record output. */
  runId?: string;
  /** A supplier return raised (ADR-098). */
  supplierReturnId?: string;
  /** A return authorization on `orderId` (#671). */
  rmaId?: string;
  /** A count sheet of the seed's place (ADR-101). */
  countSheetId?: string;
  /** A lent record of the seed's item (ADR-099). */
  lentRecordId?: string;
  /** A borrowed record kept at the seed's place (ADR-099, R7). */
  borrowedRecordId?: string;
}

interface Seed {
  orderId: string;
  productId: string;
  variantId: string;
  /** The product's lot, A11Y-LOT-1. */
  lotId: string;
  /** An item with nothing on hand, coming or needed, and no point. */
  bareProductId: string;
  /** Where the product's lot is. */
  locationId: string;
  /** Who the seed's purchase is from. */
  partnerId: string;
  /** A role made from the Warehouse template, held by nobody. */
  roleId: string;
  viewerId: string;
  /** What the screen's `more` added, if anything. */
  more: More;
}

const heading = (page: Page) => page.getByRole('heading', { level: 1 });

/** A laptop's window, which the rail's links outgrow. */
const LAPTOP = { width: 1280, height: 800 };

/** Whether the links fade into the rail's foot, as they do while more run on under it. */
const fades = (foot: Locator) =>
  foot.evaluate(
    (line) =>
      getComputedStyle(line.parentElement!, '::before').backgroundImage !==
      'none',
  );

const help = (page: Page) =>
  page.getByRole('complementary', { name: 'Help', exact: true });

/** WCAG's relative luminance of a colour as the browser computes it. */
function luminance(colour: string): number {
  const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(colour);
  if (!rgb) throw new Error(`Translucent, or not rgb(): ${colour}`);
  const [r, g, b] = rgb.slice(1).map((channel) => {
    const value = Number(channel) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Each rail's own colour in each mode, as the browser computes it: tokens.ts's
 * RAILS[rail][mode].bg, written out since no spec imports from src.
 */
const RAIL_GROUND = {
  dark: { light: 'rgb(28, 34, 48)', dark: 'rgb(16, 19, 24)' },
  light: { light: 'rgb(255, 255, 255)', dark: 'rgb(30, 35, 44)' },
} as const;

/**
 * The keyboard on a button of the rail's, and its ring at 3 : 1 or more
 * against what the ring is drawn on, as WCAG 2.2's 1.4.11 asks: the ring
 * stands off the button, so on the nearest box with a colour of its own,
 * the rail or the menu drawer (#246). axe does not measure a ring.
 *
 * Measured once that box is the chosen rail's own colour: the organization's
 * rail arrives with the session, and Linux WebKit once read the light rail's
 * ring on the dark rail's ground, the page still changing.
 */
async function expectRingOnRail(button: Locator, railGround: string) {
  await expect(button).toBeFocused();
  await expect(button).toHaveClass(/Mui-focusVisible/);
  const read = () =>
    button.evaluate((element) => {
      let box = element.parentElement;
      while (
        box &&
        getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)'
      ) {
        box = box.parentElement;
      }
      return {
        style: getComputedStyle(element).outlineStyle,
        ring: getComputedStyle(element).outlineColor,
        ground: getComputedStyle(box ?? document.body).backgroundColor,
      };
    });
  await expect.poll(async () => (await read()).ground).toBe(railGround);
  const { style, ring, ground } = await read();
  expect(style).toBe('solid');
  const [light, dark] = [luminance(ring), luminance(ground)].sort(
    (x, y) => y - x,
  );
  expect(
    (light + 0.05) / (dark + 0.05),
    `${ring} on ${ground}`,
  ).toBeGreaterThanOrEqual(3);
}

/**
 * A message's Undo under the keyboard, and its ring at 3 : 1 or more on the
 * message, as WCAG 2.2's 1.4.11 asks: the accent's was under it on the dark
 * message (#545). axe does not measure a ring.
 */
async function expectRingOnMessage(undo: Locator) {
  await expect(undo).toBeFocused();
  await expect(undo).toHaveClass(/Mui-focusVisible/);
  const { style, ring, ground } = await undo.evaluate((element) => {
    let box = element.parentElement;
    while (
      box &&
      getComputedStyle(box).backgroundColor === 'rgba(0, 0, 0, 0)'
    ) {
      box = box.parentElement;
    }
    return {
      style: getComputedStyle(element).outlineStyle,
      ring: getComputedStyle(element).outlineColor,
      ground: getComputedStyle(box ?? document.body).backgroundColor,
    };
  });
  expect(style).toBe('solid');
  // The message's words, so its ring, are translucent black in dark mode:
  // laid on the message first, as a person sees them.
  const seen = onGround(ring, ground);
  const [light, dark] = [luminance(seen), luminance(ground)].sort(
    (x, y) => y - x,
  );
  expect(
    (light + 0.05) / (dark + 0.05),
    `${ring} on ${ground}`,
  ).toBeGreaterThanOrEqual(3);
}

/** A colour, `rgba()` or `rgb()`, as it shows on an opaque `rgb()` ground. */
function onGround(colour: string, ground: string): string {
  const rgba = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/.exec(colour);
  if (!rgba) return colour;
  const below = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(ground);
  if (!below) throw new Error(`Translucent, or not rgb(): ${ground}`);
  const alpha = Number(rgba[4]);
  const [r, g, b] = [1, 2, 3].map((at) =>
    Math.round(Number(rgba[at]) * alpha + Number(below[at]) * (1 - alpha)),
  );
  return `rgb(${r}, ${g}, ${b})`;
}

/** A 2 × 2 PNG, as small as a valid photo gets. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGPQyNsCRAwQCgAh9gUpSr06YAAAAABJRU5ErkJggg==',
  'base64',
);

/**
 * The screens before sign-in, the product's own (ADR-082): its mark and
 * name above, the © line below.
 */
const SIGNED_OUT: { name: string; path: string; title: string }[] = [
  { name: 'sign-in', path: '/login', title: 'Sign in' },
  {
    name: 'a status page, signed out',
    path: '/no-such-page',
    title: 'Page not found',
  },
  {
    // A page that throws as it draws, its code broken (#244): there on
    // purpose in the suite's build and on the dev server, never in a build
    // that ships (src/errors/throws-on-purpose-page.tsx). The screens
    // before sign-in load with the app, not split, so they cannot fail to
    // load as `broken` makes a signed-in page's chunk do: the whole app
    // would not start.
    name: 'the crash page before sign-in',
    path: '/throws-on-purpose',
    title: 'Something went wrong',
  },
];

/**
 * The entry the keyboard is on, in a menu or a list. MUI tints it, and on
 * that tint muted text falls below AA, so the theme draws it in the main
 * text colour there (#196); these rows let axe measure it.
 */
const keyboardOn = (page: Page) => page.locator('.Mui-focusVisible');

const joined = (page: Page) =>
  page.getByRole('menuitem', { name: /E2E Joiner joined/ });

/**
 * The demo sale, two boxes shipped, and an authorization for one of them,
 * nothing back yet (#671's 4 and 5).
 */
async function authorizedSale(api: APIRequestContext): Promise<More> {
  const { orderId, site } = await printedDemoSale(api, {
    shipNeedsPickList: true,
  });
  await shippedTwoBoxes(api, orderId, site.id);
  const order = (await (await api.get(`/v1/orders/${orderId}`)).json()) as {
    lines: { id: string; sku: string }[];
  };
  const boxes = order.lines.find((line) => line.sku === 'E2E-BOX-S')!;
  const { returnAuthorization } = await created<{
    returnAuthorization: { id: string };
  }>(
    await api.post('/v1/return-authorizations', {
      data: {
        orderId,
        reason: 'One box crushed',
        lines: [{ lineId: boxes.id, quantity: '1', resolution: 'credit' }],
      },
    }),
  );
  return { orderId, rmaId: returnAuthorization.id };
}

/**
 * A lent record of the seed's item to its partner (ADR-099): raised, due
 * back in 10 days, which its lot outlasts; handed over by the proposal
 * where asked; and late where asked, its day set back in the database.
 * Due back in 30 days, the lot expires before it: its place is by hand
 * only, so Hand over chooses none and says why (S6a, S32a). With `kind`
 * consignment, a consignment record to the same partner, its next report
 * due in 10 days, with no why (ADR-099, amended, R9).
 */
async function lentRecordOf(
  api: APIRequestContext,
  seed: Seed,
  moment: 'raised' | 'outlasted' | 'lent' | 'late' = 'raised',
  kind: 'loan' | 'consignment' = 'loan',
): Promise<More> {
  const { lentRecord } = await created<{ lentRecord: { id: string } }>(
    await api.post('/v1/lent-records', {
      data: {
        partnerId: seed.partnerId,
        ...(kind === 'consignment' ? { kind } : { purpose: 'show' }),
        expectedBack: daysFromNow(moment === 'outlasted' ? 30 : 10),
        contact: 'Dana Ruiz, 604 555 0134',
        lines: [{ variantId: seed.variantId, quantity: '4' }],
      },
    }),
  );
  if (moment === 'lent' || moment === 'late') {
    const handed = await api.post(
      `/v1/lent-records/${lentRecord.id}/hand-over`,
      { data: { fromLocationId: seed.locationId, receivedBy: 'Dana Ruiz' } },
    );
    expect(handed.status(), await handed.text()).toBe(204);
  }
  if (moment === 'late') await lateInDatabase(lentRecord, 'lent', 3);
  return { lentRecordId: lentRecord.id };
}

/** A count sheet started where the seed's lot is (ADR-101). */
async function countSheetOf(api: APIRequestContext, seed: Seed): Promise<More> {
  const { countSheet } = await created<{ countSheet: { id: string } }>(
    await api.post('/v1/count-sheets', {
      data: { locationId: seed.locationId },
    }),
  );
  return { countSheetId: countSheet.id };
}

/**
 * That sheet counted one over on its first line and To review; then, as
 * `then` says, the line's stock moved since, or the sheet submitted.
 */
async function reviewedSheetOf(
  api: APIRequestContext,
  seed: Seed,
  then?: 'moved' | 'submitted',
): Promise<More> {
  const more = await countSheetOf(api, seed);
  const path = `/v1/count-sheets/${more.countSheetId}`;
  const read = await api.get(path);
  expect(read.ok(), await read.text()).toBeTruthy();
  const { countSheet } = (await read.json()) as {
    countSheet: { lines: { id: string; variantId: string; lotId: string }[] };
  };
  const [line] = countSheet.lines;
  const counted = await api.put(`${path}/lines/${line.id}/count`, {
    data: { countedQuantity: '99999' },
  });
  expect(counted.ok(), await counted.text()).toBeTruthy();
  const finished = await api.post(`${path}/finish-counting`);
  expect(finished.ok(), await finished.text()).toBeTruthy();
  if (then === 'moved') {
    await created(
      await api.post('/v1/stock/movements', {
        data: {
          variantId: line.variantId,
          lotId: line.lotId ?? undefined,
          toLocationId: seed.locationId,
          quantity: '1',
          reason: 'adjustment',
          note: 'Found since',
        },
      }),
    );
  }
  if (then === 'submitted') {
    const done = await api.post(`${path}/submit`);
    expect(done.ok(), await done.text()).toBeTruthy();
  }
  return more;
}

/**
 * A borrowed record of two units kept at the seed's place, from its
 * partner, late by three days (ADR-099, R7).
 */
async function borrowedRecordOf(
  api: APIRequestContext,
  seed: Seed,
): Promise<More> {
  const { borrowedRecord } = await created<{
    borrowedRecord: { id: string };
  }>(
    await api.post('/v1/borrowed-records', {
      data: {
        partnerId: seed.partnerId,
        purpose: 'repair_or_test',
        giveBackBy: daysFromNow(10),
        conditionOnArrival: 'Good, with its case and power cord.',
        lines: [
          {
            description: 'Moisture analyser, model MA-50',
            quantity: '2',
            lotOrSerial: 'SN 40-2291',
            locationId: seed.locationId,
          },
        ],
      },
    }),
  );
  await lateInDatabase(borrowedRecord, 'borrowed', 3);
  return { borrowedRecordId: borrowedRecord.id };
}

/** A record's More, then one of its items. */
async function fromMore(page: Page, item: string): Promise<void> {
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

const SCREENS: Screen[] = [
  { name: 'home', path: () => '/', ready: heading },
  {
    name: 'the bell’s menu, the keyboard on an entry',
    path: () => '/',
    open: async (page) => {
      await page.getByRole('button', { name: /^Notifications/ }).focus();
      await page.keyboard.press('Enter');
      await expect(joined(page)).toBeVisible();
      await page.keyboard.press('ArrowDown');
      await expect(joined(page)).toBeFocused();
    },
    ready: (page) => joined(page).and(keyboardOn(page)),
  },
  {
    // The bar's bell at a phone's width, its word above an unread count:
    // its name holds the words it shows, in order (WCAG 2.5.3).
    name: 'home at 390 px, the bell with an unread notice',
    path: () => '/',
    open: (page) => page.setViewportSize({ width: 390, height: 844 }),
    ready: (page) =>
      page.getByRole('button', { name: /^Notifications, \d+ unread$/ }),
  },
  {
    // Getting started dismissed, so Home has its main action and More.
    name: 'Home’s More menu, the keyboard on an entry',
    path: () => '/',
    open: async (page) => {
      await page
        .getByRole('region', { name: 'Getting started' })
        .getByRole('button', { name: 'Dismiss' })
        .click();
      // Tabbed to from the main action, as a keyboard user reaches it.
      // Firefox rings an element focused by script only if focus last
      // moved by the keyboard, and a key that moves nothing, the Enter
      // here, does not count: focused by script after the click on
      // Dismiss, More and then the item MUI focuses had no ring.
      const more = page.getByRole('button', { name: 'More', exact: true });
      await expect(more).toBeVisible();
      await page
        .getByRole('link', { name: 'Raise an order', exact: true })
        .focus();
      await page.keyboard.press('Tab');
      await expect(more).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('menu', { name: 'More' })).toBeVisible();
    },
    ready: (page) =>
      page.getByRole('menu', { name: 'More' }).locator('.Mui-focusVisible'),
  },
  {
    // Customise Home, a tile moved by the keyboard (ADR-091, amended
    // November 2026): tabbed to its handle, Space, an arrow, Space, so each
    // engine drags by the keyboard and the dropped tile keeps the keyboard.
    name: 'Customise Home, a tile moved by the keyboard',
    path: () => '/',
    open: async (page) => {
      await page.getByRole('button', { name: 'Customise Home' }).click();
      const panel = page.getByRole('region', { name: 'Customise Home' });
      const tiles = shownCards(panel);
      await expect(tiles.first()).toHaveAccessibleName('To ship');
      // The panel focuses its heading as it mounts; on a slow runner that
      // comes after a focus on Hide and takes it back (#560).
      await expect(
        panel.getByRole('heading', { name: 'Customise Home' }),
      ).toBeFocused();
      const hide = tiles.first().getByRole('button', { name: 'Hide' });
      await hide.focus();
      await expect(hide).toBeFocused();
      await page.keyboard.press('Tab');
      const handle = panel.getByRole('button', {
        name: 'Drag To receive',
        exact: true,
      });
      await expect(handle).toBeFocused();
      await dragByKeyboard(page, handle, ['ArrowLeft']);
      await expect(tiles.first()).toHaveAccessibleName('To receive');
      await expect(handle).toBeFocused();
    },
    ready: (page) =>
      page.getByRole('button', { name: 'Drag To receive', exact: true }),
  },
  { name: 'inventory', path: () => '/inventory', ready: heading },
  // The Lot view (ADR-093, R4).
  {
    name: 'inventory, by lot',
    path: () => '/inventory?group=lot',
    ready: heading,
  },
  {
    // A row opened to its place, the place to its lot: the opening
    // button open, in the accent, and the rows it opened (ADR-093, R2).
    name: 'inventory, a row opened to its places and lots',
    path: () => '/inventory',
    open: async (page) => {
      await page.getByRole('button', { name: /^1 place: show where / }).click();
      await page
        .getByRole('button', { name: /^1 lot: show the lots at / })
        .click();
    },
    ready: (page) => page.getByRole('link', { name: 'A11Y-LOT-1' }),
  },
  {
    // An item still to come on the seed's purchase: Receive stock… asks
    // which delivery it is, its one order chosen (ADR-093, v3).
    name: 'inventory, Receive stock… asking which delivery it is',
    path: () => '/inventory',
    open: async (page) => {
      await page
        .getByRole('button', { name: /^Actions for E2E Widget / })
        .first()
        .click();
      await page.getByRole('menuitem', { name: 'Receive stock…' }).click();
    },
    ready: (page) =>
      page.getByRole('radiogroup', { name: 'Which delivery is this?' }),
  },
  {
    // One place chosen: each header "here", the line saying Free and Held
    // count every place (ADR-093, 20a).
    name: 'inventory, one place chosen',
    path: (seed) => `/inventory?locationId=${seed.locationId}`,
    ready: (page) => page.getByRole('columnheader', { name: 'On hand here' }),
  },
  {
    // Out in the Lot view: its empty state, with Group by Item (31a).
    name: 'inventory, by lot with Out on',
    path: () => '/inventory?group=lot&out=1',
    ready: (page) => page.getByText('Items that are out have no lots.'),
  },
  {
    // A low row opened and chosen: its four boxes and the floating bar
    // (ADR-085).
    name: 'reorder points, a row opened and chosen',
    path: () => '/inventory?tab=reorder',
    open: async (page) => {
      await page.getByRole('button', { name: /^Who waits · .+ for / }).click();
      await page
        .getByRole('checkbox', { name: /^Choose / })
        .first()
        .check();
      await expect(
        page.getByRole('region', { name: 'Chosen to order' }),
      ).toBeVisible();
    },
    ready: (page) => page.getByText('+ Coming', { exact: true }),
  },
  {
    // Edit from a row's menu: the rule's cards and Today (ADR-085).
    name: 'reorder points, the Edit dialog',
    path: () => '/inventory?tab=reorder',
    open: async (page) => {
      await page
        .getByRole('button', { name: /^Actions for / })
        .first()
        .click();
      await page.getByRole('menuitem', { name: 'Edit reorder point' }).click();
    },
    ready: (page) =>
      page.getByRole('dialog').getByText(/^Below .* now, so it would suggest/),
  },
  {
    name: 'the lookup, the keyboard on a result',
    path: () => '/inventory',
    open: async (page) => {
      const box = page.getByRole('combobox', { name: 'Search everything' });
      await box.fill('A11Y-LOT');
      await expect(
        page.getByRole('option', { name: /A11Y-LOT-1/ }),
      ).toBeVisible();
      // The first result is highlighted already, though not by the
      // keyboard; down to Show all and back up puts the keyboard on it.
      await box.press('ArrowDown');
      await box.press('ArrowUp');
    },
    ready: (page) =>
      page.getByRole('option', { name: /A11Y-LOT-1/ }).and(keyboardOn(page)),
  },
  { name: 'movements', path: () => '/movements', ready: heading },
  {
    // One item over a range: In, Out and Balance, and the period line
    // above them (ADR-093, R21, R34).
    name: 'movements, one item with a date range',
    path: (seed) =>
      `/movements?variantId=${seed.variantId}&from=${daysFromNow(-30)}`,
    ready: (page) => page.getByText(/^Opening, /),
  },
  {
    // An order's way in: its chip, nothing received on it yet (R24).
    name: 'movements, one order, its chip',
    path: (seed) => `/movements?orderId=${seed.orderId}`,
    ready: (page) => page.getByText(/^No movements match: PO-/),
  },
  {
    // A lot's trace, each place by its whole path (#639).
    name: 'a lot',
    path: (seed) => `/lots/${seed.lotId}`,
    ready: (page) => page.getByText('Where it is now'),
  },
  {
    // A lot whose code was corrected (ADR-094 amended, R9): "was" beside
    // its title, and Former codes.
    name: 'a lot, its code corrected',
    path: (seed) => `/lots/${seed.lotId}`,
    more: async (api, seed) => {
      await corrected(api, seed);
      return {};
    },
    ready: (page) =>
      page.getByRole('heading', { name: 'Former codes', exact: true }),
  },
  {
    // Move to another lot (ADR-094, R20), from the lot's Actions.
    name: 'inventory, Move to another lot…',
    path: () => '/inventory',
    open: async (page) => {
      await page.getByRole('button', { name: /^1 place: show where / }).click();
      await page
        .getByRole('button', { name: /^1 lot: show the lots at / })
        .click();
      await page
        .getByRole('button', { name: /^Actions for lot A11Y-LOT-1 at / })
        .click();
      await page
        .getByRole('menuitem', { name: 'Move to another lot…', exact: true })
        .click();
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: 'Move to another lot' })
        .getByRole('textbox', { name: 'Note' }),
  },
  {
    // A new lot whose code is made for us (ADR-094, R3): Supplier's lot
    // shown, Expires on Not known yet.
    name: 'inventory, Receive stock, Make a code for us',
    path: () => '/inventory',
    open: async (page) => {
      await page
        .getByRole('button', { name: /^Actions for E2E Widget / })
        .first()
        .click();
      await page.getByRole('menuitem', { name: 'Receive stock…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Receive stock' });
      await dialog.getByRole('radio', { name: 'Not on an order' }).check();
      await dialog.getByRole('button', { name: 'Continue' }).click();
      await dialog.getByRole('button', { name: 'Make a code for us' }).click();
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: 'Receive stock' })
        .getByRole('textbox', { name: 'Supplier’s lot' }),
  },
  {
    // Edit lot details for a code made here (ADR-094, R5, R7): its code
    // open to correct, Supplier's lot to add, Expires' three choices.
    name: 'inventory, Edit lot details…, a code made here',
    path: () => '/inventory?group=lot',
    more: async (api, seed) => {
      await madeLot(api, seed);
      return {};
    },
    open: async (page) => {
      await page.getByRole('button', { name: /^Actions for lot L-/ }).click();
      await page
        .getByRole('menuitem', { name: 'Edit lot details…', exact: true })
        .click();
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: /^Lot L-/ })
        .getByRole('radiogroup', { name: 'Expires' }),
  },
  {
    // The code changed and saved with no reason (ADR-094 amended, R8,
    // E2a): "Why is the code changing?" shown, refused at its field.
    name: 'inventory, Edit lot details…, the code changed and no reason given',
    path: () => '/inventory?group=lot',
    more: async (api, seed) => {
      await madeLot(api, seed);
      return {};
    },
    open: async (page) => {
      await page.getByRole('button', { name: /^Actions for lot L-/ }).click();
      await page
        .getByRole('menuitem', { name: 'Edit lot details…', exact: true })
        .click();
      const dialog = page.getByRole('dialog', { name: /^Lot L-/ });
      await dialog
        .getByRole('textbox', { name: 'Lot number' })
        .fill('A11Y-LOT-9');
      await dialog.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(
        dialog.getByRole('textbox', { name: 'Why is the code changing?' }),
      ).toHaveAttribute('aria-invalid', 'true');
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: /^Lot L-/ })
        .getByRole('textbox', { name: 'Why is the code changing?' }),
  },
  {
    // Another lot's former code typed for a new lot (ADR-094 amended,
    // R11, 4a): refused at the field, naming that lot, with Use.
    name: 'inventory, Receive stock, another lot’s former code typed',
    path: () => '/inventory',
    more: async (api, seed) => {
      await corrected(api, seed);
      return {};
    },
    open: async (page) => {
      await page
        .getByRole('button', { name: /^Actions for E2E Widget / })
        .first()
        .click();
      await page.getByRole('menuitem', { name: 'Receive stock…' }).click();
      const dialog = page.getByRole('dialog', { name: 'Receive stock' });
      await dialog.getByRole('radio', { name: 'Not on an order' }).check();
      await dialog.getByRole('button', { name: 'Continue' }).click();
      await dialog
        .getByRole('combobox', { name: 'Lot number' })
        .fill('A11Y-LOT-1');
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: 'Receive stock' })
        .getByRole('button', { name: 'Use A11Y-LOT-2', exact: true }),
  },
  {
    // Found stock (#628): Correct the count with a place and Which lot,
    // neither chosen.
    name: 'inventory, Count it in…',
    path: () => '/inventory',
    open: async (page) => {
      await page.getByRole('button', { name: /^1 place: show where / }).click();
      await page.getByRole('button', { name: /^Count it in .+…$/ }).click();
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: 'Correct the count' })
        .getByRole('radiogroup', { name: 'Which lot' }),
  },
  ...([null, 390] as const).map((width) => ({
    // Inventory's Count sheets (ADR-101, R11): a sheet open, as a row, and
    // at a phone's width as a card.
    name: `inventory, Count sheets${width ? ` at ${width} px, its cards` : ''}`,
    path: () => '/inventory/count-sheets',
    more: countSheetOf,
    open: width
      ? (page: Page) => page.setViewportSize({ width, height: 844 })
      : undefined,
    ready: (page: Page) => page.getByRole('link', { name: 'CNT-000001' }),
  })),
  {
    // No sheet yet: what one is for, and New count sheet….
    name: 'inventory, no count sheet yet',
    path: () => '/inventory/count-sheets',
    ready: (page) =>
      page
        .getByRole('main')
        .getByRole('button', { name: 'New count sheet…' })
        .last(),
  },
  {
    // A place an open sheet covers, refused at its field as it is chosen
    // (ADR-101, R2, S5a).
    name: 'inventory, New count sheet…, its place refused',
    path: () => '/inventory/count-sheets',
    more: countSheetOf,
    open: async (page) => {
      await page.getByRole('button', { name: 'New count sheet…' }).click();
      await page.getByRole('combobox', { name: 'Place to count' }).click();
      await page.getByRole('option').nth(1).click();
    },
    ready: (page) =>
      page.getByRole('dialog').getByText(/^CNT-000001 is still open/),
  },
  ...([null, 390] as const).flatMap((width): Screen[] => {
    // A count sheet (ADR-101, R3), Counting: a field for each line, a
    // count refused at its field; Finish counting's confirm; then To
    // review, its two confirms, and submitted. At a phone's width, its
    // cards and pinned button.
    const at = width ? ` at ${width} px` : '';
    const sheet = {
      path: (seed: Seed) => `/inventory/count-sheets/${seed.more.countSheetId}`,
      more: countSheetOf,
    };
    const sized = async (page: Page) => {
      if (!width) return;
      await page.setViewportSize({ width, height: 844 });
      // The table's fields go as its cards come: none is typed in before.
      await expect(page.getByRole('main').getByRole('table')).toHaveCount(0);
    };
    return [
      {
        ...sheet,
        name: `a count sheet, a count refused${at}`,
        open: async (page) => {
          await sized(page);
          await page.getByRole('main').getByRole('textbox').first().fill('-3');
          await page.keyboard.press('Enter');
        },
        ready: (page) =>
          page
            .getByRole('main')
            .getByText(/^Type a number of zero or more/)
            .first(),
      },
      {
        ...sheet,
        name: `a count sheet, Finish counting${at}`,
        open: async (page) => {
          await sized(page);
          await page.getByRole('button', { name: 'Finish counting' }).click();
        },
        ready: (page) =>
          page
            .getByRole('dialog', { name: 'Finish counting?' })
            .getByRole('listitem')
            .first(),
      },
      {
        ...sheet,
        name: `a count sheet, Add a line${at}`,
        open: async (page) => {
          await sized(page);
          await page.getByRole('button', { name: /^Add a line/ }).click();
        },
        ready: (page) =>
          page
            .getByRole('dialog', { name: 'Add a line' })
            .getByRole('combobox', { name: 'Item' }),
      },
      {
        ...sheet,
        name: `a count sheet, Cancel count sheet${at}`,
        open: async (page) => {
          await sized(page);
          await fromMore(page, 'Cancel count sheet');
        },
        ready: (page) => page.getByRole('dialog'),
      },
      {
        // To review, its book shown (ADR-101, R5, R7): a line that moved,
        // marked and ticked, and Submit count greyed with why.
        ...sheet,
        name: `a count sheet, To review, a line moved${at}`,
        more: (api, seed) => reviewedSheetOf(api, seed, 'moved'),
        open: sized,
        ready: (page) => page.getByText(/^Stock moved on 1 line during/),
      },
      {
        ...sheet,
        name: `a count sheet, Count again…${at}`,
        more: (api, seed) => reviewedSheetOf(api, seed, 'moved'),
        open: async (page) => {
          await sized(page);
          await page
            .getByRole('button', { name: 'Count 1 line again…' })
            .click();
        },
        ready: (page) =>
          page.getByRole('dialog', { name: 'Count 1 line again?' }),
      },
      {
        ...sheet,
        name: `a count sheet, Submit count${at}`,
        more: (api, seed) => reviewedSheetOf(api, seed),
        open: async (page) => {
          await sized(page);
          await page.getByRole('button', { name: 'Submit count' }).click();
        },
        ready: (page) =>
          page
            .getByRole('dialog', { name: 'Submit CNT-000001?' })
            .getByRole('listitem')
            .first(),
      },
      {
        ...sheet,
        name: `a count sheet, Change why…${at}`,
        more: (api, seed) => reviewedSheetOf(api, seed),
        open: async (page) => {
          await sized(page);
          await page.getByRole('button', { name: /^Change why…/ }).click();
        },
        ready: (page) =>
          page
            .getByRole('dialog', { name: 'Why does this line differ?' })
            .getByRole('combobox', { name: 'Why' }),
      },
      {
        ...sheet,
        name: `a count sheet, submitted${at}`,
        more: (api, seed) => reviewedSheetOf(api, seed, 'submitted'),
        open: sized,
        ready: (page) => page.getByRole('link', { name: 'Its 1 movement' }),
      },
    ];
  }),
  { name: 'orders', path: () => '/orders', ready: heading },
  {
    // New order as it opens, no direction chosen: its field reads
    // Customer or supplier (ADR-026, amended for #818, R2).
    name: 'New order',
    path: () => '/orders/new',
    ready: (page) =>
      page.getByRole('combobox', { name: 'Customer or supplier', exact: true }),
  },
  {
    // Raise as draft pressed on an empty form, once the partners have
    // come: each field missing marked and saying what it needs (R10).
    name: 'New order, Raise as draft pressed with nothing filled',
    path: () => '/orders/new',
    open: async (page) => {
      const field = page.getByRole('combobox', {
        name: 'Customer or supplier',
        exact: true,
      });
      await field.click();
      await expect(page.getByRole('option').first()).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('listbox')).toHaveCount(0);
      await page.getByRole('button', { name: 'Raise as draft' }).click();
      await expect(field).toHaveAttribute('aria-invalid', 'true');
    },
    ready: (page) =>
      page
        .getByRole('combobox', { name: 'Item', exact: true })
        .and(page.locator('[aria-invalid="true"]')),
  },
  {
    // Beside the page at this run's 1280 px, the page keeping its room
    // (ADR-079; ADR-091).
    name: 'Help, open on Orders',
    path: () => '/orders',
    open: (page) =>
      page.getByRole('button', { name: 'Help', exact: true }).click(),
    ready: (page) =>
      page
        .getByRole('complementary', { name: 'Help', exact: true })
        .getByRole('heading', { level: 2, name: 'Orders', exact: true }),
  },
  {
    // Its foot names the product, and the © line follows (ADR-082).
    name: 'Help’s foot',
    path: () => '/orders',
    open: async (page) => {
      await page.getByRole('button', { name: 'Help', exact: true }).click();
      await help(page)
        .getByText(/ · Version /)
        .scrollIntoViewIfNeeded();
    },
    ready: (page) => help(page).getByText(/ · Version /),
  },
  {
    // A modal side sheet over the dimmed page, where the window leaves it
    // less than 720 px beside Help (ADR-091, #272).
    name: 'Help as a sheet, at 1024 × 768',
    path: () => '/orders',
    open: async (page) => {
      await page.setViewportSize({ width: 1024, height: 768 });
      await page.getByRole('button', { name: 'Help', exact: true }).click();
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: 'Help · Orders', exact: true })
        .getByRole('heading', { level: 2, name: 'Orders', exact: true }),
  },
  {
    // A MacBook's window, 1440 × 900: every link above the rail's foot,
    // with nothing fading into it, under the default name, which every run
    // builds (playwright.config.ts) and which takes the foot to two
    // lines. At a laptop's 1280 × 800
    // the foot is pinned in view without scrolling the rail, and the links
    // run on under it, fading into it, until the rail is scrolled to their
    // end (ADR-082).
    name: 'the rail at 1440 × 900, every link above its foot',
    path: () => '/orders',
    open: async (page) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      const foot = page.getByText(/^Powered by /);
      const last = page
        .getByRole('navigation', { name: 'Settings' })
        .getByRole('link')
        .last();
      await expect(last).toBeInViewport({ ratio: 1 });
      const [link, line] = await Promise.all([
        last.boundingBox(),
        foot.boundingBox(),
      ]);
      expect(link!.y + link!.height).toBeLessThanOrEqual(line!.y);
      await expect.poll(() => fades(foot)).toBe(false);

      await page.setViewportSize(LAPTOP);
      await expect(foot).toBeInViewport({ ratio: 1 });
      await expect.poll(() => fades(foot)).toBe(true);
      await last.scrollIntoViewIfNeeded();
      await expect.poll(() => fades(foot)).toBe(false);
    },
    ready: (page) => page.getByText(/^Powered by /),
  },
  {
    // Its top the organization's plate, initials on the accent with no
    // logo, and the product's mark at its foot, pinned in view at a
    // laptop's height, named in a tooltip (ADR-082).
    name: 'the rail folded, its initials plate and its foot’s tooltip',
    folded: true,
    path: () => '/orders',
    open: async (page) => {
      await page.setViewportSize(LAPTOP);
      const mark = page.getByRole('img', { name: /^Powered by / });
      await expect(mark).toBeInViewport({ ratio: 1 });
      await mark.hover();
    },
    ready: (page) => page.getByRole('tooltip', { name: /^Powered by / }),
  },
  {
    // The top bar's button and its note (ADR-081).
    name: 'a new version, its note open',
    version: 'newer',
    path: () => '/orders',
    open: async (page) => {
      await page
        .getByRole('button', { name: 'New version', exact: true })
        .click();
      // It grows in: axe measures its colours once it has.
      await expect(page.getByRole('dialog', { name: 'New version' })).toHaveCSS(
        'opacity',
        '1',
      );
    },
    ready: (page) => page.getByRole('dialog', { name: 'New version' }),
  },
  {
    name: 'a new version whose saves would be refused, the amber banner',
    version: 'urgent',
    path: () => '/orders',
    ready: (page) =>
      page.getByRole('status').filter({ hasText: 'can no longer save' }),
  },
  {
    name: 'the crash page',
    broken: 'src/inventory/inventory-page.tsx',
    path: () => '/inventory',
    ready: (page) =>
      page.getByRole('heading', { level: 1, name: 'Something went wrong' }),
  },
  {
    name: 'an order',
    path: (seed) => `/orders/${seed.orderId}`,
    ready: (page) => page.getByRole('tab', { name: 'Items' }),
  },
  {
    name: "an order's history",
    path: (seed) => `/orders/${seed.orderId}?tab=history`,
    ready: (page) => page.getByRole('tab', { name: 'History' }),
  },
  {
    // A purchase's returns to its supplier, none yet and nothing received
    // to send back (ADR-098, R8).
    name: "a purchase's returns",
    path: (seed) => `/orders/${seed.orderId}?tab=returns`,
    ready: (page) =>
      page.getByText(
        'Nothing has been received on this purchase yet, so nothing can go back. Receive the goods first.',
      ),
  },
  {
    // A purchase's receipts, none yet, and All movements of PO-… (R25).
    name: "an order's receipts",
    path: (seed) => `/orders/${seed.orderId}?tab=receipts`,
    ready: (page) =>
      page.getByText('Nothing has been received on this order yet.'),
  },
  {
    // Ship a lot whose expiry is to add (ADR-094, D2): the amber line
    // naming it, measured in both modes.
    name: 'an order, Ship with a lot whose expiry is to add',
    path: (seed) => `/orders/${seed.more.orderId}`,
    more: async (api, seed) => {
      const oil = await createProduct(api, {
        name: 'E2E Made Oil',
        tracksLots: true,
      });
      await madeLot(api, seed, oil.variantId);
      const { order } = await created<{ order: { id: string } }>(
        await api.post('/v1/orders', {
          data: {
            partnerId: seed.partnerId,
            direction: 'sale',
            lines: [
              {
                variantId: oil.variantId,
                quantityOrdered: '2',
                unitPrice: '9.50',
                currency: 'CAD',
              },
            ],
          },
        }),
      );
      const confirmed = await api.patch(`/v1/orders/${order.id}`, {
        data: { status: 'confirmed' },
      });
      expect(confirmed.ok(), await confirmed.text()).toBeTruthy();
      return { orderId: order.id };
    },
    open: async (page) => {
      await page.getByRole('button', { name: 'Ship', exact: true }).click();
      await page.getByRole('dialog').getByLabel('Ship from').click();
      await page.getByRole('option').first().click();
    },
    ready: (page) =>
      page.getByRole('dialog').getByText(/expiry has not been entered\./),
  },
  {
    // ADR-097, R15 and R16: two of the six boxes shipped on Print 1, a
    // shipment that differs from its list, with its reason and who
    // picked it, as steps 29 to 31's tests start.
    name: 'an order, the Shipments tab with a shipment that differs from its list',
    path: (seed) => `/orders/${seed.more.orderId}?tab=shipments`,
    more: async (api) => {
      const { orderId, site } = await printedDemoSale(api, {
        shipNeedsPickList: true,
      });
      await shippedTwoBoxes(api, orderId, site.id);
      return { orderId };
    },
    ready: (page) => page.getByText('Differs from Print 1').first(),
  },
  {
    // The names corrected after Ship (R16), on the same shipment.
    name: 'an order, Edit shipment details',
    path: (seed) => `/orders/${seed.more.orderId}?tab=shipments`,
    more: async (api) => {
      const { orderId, site } = await printedDemoSale(api, {
        shipNeedsPickList: true,
      });
      await shippedTwoBoxes(api, orderId, site.id);
      return { orderId };
    },
    open: async (page) => {
      await page.getByRole('button', { name: 'Edit shipment details' }).click();
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: 'Edit shipment details' })
        .getByRole('textbox', { name: /^Picked by/ }),
  },
  {
    // Ship with Print 1 to follow and both names asked (R14, R16, S33a).
    name: 'an order, Ship with a list and both names asked',
    path: (seed) => `/orders/${seed.more.orderId}`,
    more: async (api) => {
      const { orderId } = await printedDemoSale(api, {
        shipNeedsPickList: true,
        shipNeedsSecondCheck: true,
      });
      return { orderId };
    },
    open: async (page) => {
      await page.getByRole('button', { name: 'Ship', exact: true }).click();
    },
    ready: (page) =>
      page
        .getByRole('dialog')
        .getByRole('textbox', { name: 'Checked by', exact: true }),
  },
  {
    // #671's 4: a sale's Returns tab, its authorization in a group of its
    // own above what came back, both actions above them.
    name: "a sale's Returns tab, Authorized and Came back",
    path: (seed) => `/orders/${seed.more.orderId}?tab=returns`,
    more: authorizedSale,
    ready: (page) => page.getByRole('heading', { name: 'Authorized' }),
  },
  {
    // #671's 5: an authorization's page, its goods in one line and Take
    // a return….
    name: "a return authorization's page, with Take a return…",
    path: (seed) => `/return-authorizations/${seed.more.rmaId}`,
    more: authorizedSale,
    ready: (page) => page.getByRole('button', { name: 'Take a return…' }),
  },
  { name: 'invoices', path: () => '/invoices', ready: heading },
  { name: 'credit notes', path: () => '/credit-notes', ready: heading },
  { name: 'returns', path: () => '/return-authorizations', ready: heading },
  ...([null, 390] as const).map((width) => ({
    // Returns, To suppliers (ADR-098, R8): a return to ship back, as a
    // row, and at a phone's width as a card under its Filters button.
    name: `returns, To suppliers${width ? ` at ${width} px, its cards` : ''}`,
    path: () => '/return-authorizations?tab=suppliers',
    more: async (api: APIRequestContext, seed: Seed) => {
      const { supplierReturn } = await created<{
        supplierReturn: { id: string };
      }>(
        await api.post('/v1/supplier-returns', {
          data: {
            partnerId: seed.partnerId,
            lines: [
              {
                variantId: seed.variantId,
                lots: [{ lotId: seed.lotId, quantity: '2' }],
                reason: 'damaged',
                answerWanted: 'credit',
              },
            ],
          },
        }),
      );
      return { supplierReturnId: supplierReturn.id };
    },
    open: width
      ? (page: Page) => page.setViewportSize({ width, height: 844 })
      : undefined,
    ready: (page: Page) => page.getByRole('link', { name: 'SR-000001' }),
  })),
  {
    // A supplier return (ADR-098), open, its money drawn for the Owner.
    name: 'a supplier return',
    path: (seed) => `/supplier-returns/${seed.more.supplierReturnId}`,
    more: async (api, seed) => {
      const { supplierReturn } = await created<{
        supplierReturn: { id: string };
      }>(
        await api.post('/v1/supplier-returns', {
          data: {
            partnerId: seed.partnerId,
            supplierReturnNumber: 'PX-RMA-8821',
            lines: [
              {
                variantId: seed.variantId,
                lots: [{ lotId: seed.lotId, quantity: '2' }],
                reason: 'damaged',
                answerWanted: 'credit',
                unitPrice: '4.20',
                currency: 'CAD',
              },
            ],
          },
        }),
      );
      return { supplierReturnId: supplierReturn.id };
    },
    ready: (page) => page.getByText('Credit expected, before tax'),
  },
  ...(['proposed', 'chosen'] as const).map((shelves) => ({
    // Ship back… (ADR-098, R3): the shelves proposed, then Choose shelves'
    // lot table; the amber line for the supplier's number missing.
    name: `a supplier return, Ship back…${shelves === 'chosen' ? ', Choose shelves' : ''}`,
    path: (seed: Seed) => `/supplier-returns/${seed.more.supplierReturnId}`,
    more: async (api: APIRequestContext, seed: Seed) => {
      const { supplierReturn } = await created<{
        supplierReturn: { id: string };
      }>(
        await api.post('/v1/supplier-returns', {
          data: {
            partnerId: seed.partnerId,
            lines: [
              {
                variantId: seed.variantId,
                lots: [{ lotId: seed.lotId, quantity: '2' }],
                reason: 'damaged',
                answerWanted: 'credit',
              },
            ],
          },
        }),
      );
      return { supplierReturnId: supplierReturn.id };
    },
    open: async (page: Page) => {
      await page.getByRole('button', { name: 'Ship back…' }).click();
      if (shelves === 'chosen') {
        await page
          .getByRole('dialog')
          .getByRole('button', { name: 'Choose shelves' })
          .click();
      }
    },
    ready: (page: Page) =>
      page.getByRole('dialog').getByRole('button', {
        name:
          shelves === 'chosen' ? 'Use the shelves proposed' : 'Choose shelves',
      }),
  })),
  ...(['answering', 'closed'] as const).map((moment) => ({
    // The supplier's answer (ADR-098, R5): Record the supplier's answer…
    // on a return shipped back, each line's answer and how the credit came;
    // then the return closed with it, the credit, what was expected and
    // how much less came.
    name:
      moment === 'answering'
        ? 'a supplier return, Record the supplier’s answer…'
        : 'a supplier return, closed with its answer',
    path: (seed: Seed) => `/supplier-returns/${seed.more.supplierReturnId}`,
    more: async (api: APIRequestContext, seed: Seed) => {
      const { supplierReturn } = await created<{
        supplierReturn: { id: string; lines: { id: string }[] };
      }>(
        await api.post('/v1/supplier-returns', {
          data: {
            partnerId: seed.partnerId,
            supplierReturnNumber: 'PX-RMA-8821',
            lines: [
              {
                variantId: seed.variantId,
                lots: [{ lotId: seed.lotId, quantity: '2' }],
                reason: 'damaged',
                answerWanted: 'credit',
                unitPrice: '4.20',
                currency: 'CAD',
              },
            ],
          },
        }),
      );
      await created(
        await api.post(`/v1/supplier-returns/${supplierReturn.id}/ship-back`, {
          data: {},
        }),
      );
      if (moment === 'closed') {
        const answered = await api.post(
          `/v1/supplier-returns/${supplierReturn.id}/answer`,
          {
            data: {
              lines: [
                { lineId: supplierReturn.lines[0]!.id, answer: 'credit' },
              ],
              credits: [
                {
                  currency: 'CAD',
                  kind: 'credit_note',
                  reference: 'CN-5531',
                  creditDate: '2026-12-17',
                  amount: '7.40',
                  note: 'Restocking fee',
                },
              ],
            },
          },
        );
        expect(answered.ok(), await answered.text()).toBeTruthy();
      }
      return { supplierReturnId: supplierReturn.id };
    },
    ...(moment === 'answering' && {
      open: async (page: Page) => {
        await page
          .getByRole('button', { name: 'Record the supplier’s answer…' })
          .click();
      },
    }),
    ready: (page: Page) =>
      moment === 'answering'
        ? page
            .getByRole('dialog')
            .getByRole('combobox', { name: 'How the credit came' })
        : page.getByText('CA$8.40 · CA$1.00 less: Restocking fee'),
  })),
  ...(
    [
      {
        // Edit, on an open return: its lines, their reason and answer.
        name: 'a supplier return, Edit',
        shipped: false,
        open: async (page: Page) => {
          await page.getByRole('button', { name: 'Edit', exact: true }).click();
        },
        ready: (page: Page) =>
          page.getByRole('dialog').getByLabel('Supplier’s return number'),
      },
      {
        // Undo ship back, under More on a return waiting for its supplier.
        name: 'a supplier return, Undo ship back',
        shipped: true,
        open: async (page: Page) => {
          await page.getByRole('button', { name: 'More', exact: true }).click();
          await page
            .getByRole('menuitem', { name: 'Undo ship back', exact: true })
            .click();
        },
        ready: (page: Page) =>
          page.getByRole('dialog').getByRole('textbox', { name: 'Why' }),
      },
      {
        // Edit shipment details, once shipped back.
        name: 'a supplier return, Edit shipment details',
        shipped: true,
        open: async (page: Page) => {
          await page
            .getByRole('button', { name: 'Edit shipment details' })
            .click();
        },
        ready: (page: Page) => page.getByRole('dialog').getByLabel('Carrier'),
      },
      {
        // The supplier's return number, added once shipped back.
        name: 'a supplier return, its supplier’s return number',
        shipped: true,
        open: async (page: Page) => {
          await page
            .getByRole('button', { name: 'Add the supplier’s return number' })
            .click();
        },
        ready: (page: Page) =>
          page.getByRole('dialog').getByLabel('Supplier’s return number'),
      },
    ] as const
  ).map(({ name, shipped, open, ready }) => ({
    // The return's other dialogs (ADR-098; its review's finding 70), each
    // on a return in the status that offers it.
    name,
    path: (seed: Seed) => `/supplier-returns/${seed.more.supplierReturnId}`,
    more: async (api: APIRequestContext, seed: Seed) => {
      const { supplierReturn } = await created<{
        supplierReturn: { id: string };
      }>(
        await api.post('/v1/supplier-returns', {
          data: {
            partnerId: seed.partnerId,
            lines: [
              {
                variantId: seed.variantId,
                lots: [{ lotId: seed.lotId, quantity: '2' }],
                reason: 'damaged',
                answerWanted: 'credit',
              },
            ],
          },
        }),
      );
      if (shipped) {
        await created(
          await api.post(
            `/v1/supplier-returns/${supplierReturn.id}/ship-back`,
            { data: { carrier: 'Purolator' } },
          ),
        );
      }
      return { supplierReturnId: supplierReturn.id };
    },
    open,
    ready,
  })),
  {
    // Returns' New supplier return: From a purchase or No purchase order,
    // neither chosen, then the purchase.
    name: 'returns, New supplier return',
    path: () => '/return-authorizations?tab=suppliers',
    open: async (page: Page) => {
      // In the header; an empty list offers it a second time.
      await page
        .getByRole('button', { name: 'New supplier return' })
        .first()
        .click();
    },
    ready: (page: Page) =>
      page
        .getByRole('dialog')
        .getByRole('radiogroup', { name: 'Where the goods came from' }),
  },
  ...([null, 390] as const).map((width) => ({
    // Lent and borrowed, Lent (ADR-099, R8): a record late, as a row, and
    // at a phone's width as a card under its Filters button.
    name: `lent and borrowed, Lent${width ? ` at ${width} px, its cards` : ''}`,
    path: () => '/lent-records',
    more: (api: APIRequestContext, seed: Seed) =>
      lentRecordOf(api, seed, 'late'),
    open: width
      ? (page: Page) => page.setViewportSize({ width, height: 844 })
      : undefined,
    ready: (page: Page) => page.getByRole('link', { name: 'LN-000001' }),
  })),
  {
    // Nothing lent yet: what the page is for, and Lend… (ADR-099).
    name: 'lent and borrowed, nothing lent yet',
    path: () => '/lent-records',
    ready: (page) =>
      page.getByRole('main').getByRole('button', { name: 'Lend…' }).last(),
  },
  {
    // Lend… (ADR-099, R2; rows 1 to 5): Held by, why, the day and a line.
    name: 'lent and borrowed, Lend…',
    path: () => '/lent-records',
    open: async (page) => {
      // In the header; an empty list offers it a second time.
      await page.getByRole('button', { name: 'Lend…' }).first().click();
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: 'Lend' })
        .getByRole('radio', { name: 'A customer or supplier' }),
  },
  ...([null, 390] as const).map((width) => ({
    // Lent and borrowed, On consignment (ADR-099, amended, R9): a record
    // late, as a row with Sent on, Sent, Sold, Back and Still with them,
    // and at a phone's width as a card.
    name: `lent and borrowed, On consignment${width ? ` at ${width} px, its cards` : ''}`,
    path: () => '/lent-records?tab=consignment',
    more: (api: APIRequestContext, seed: Seed) =>
      lentRecordOf(api, seed, 'late', 'consignment'),
    open: width
      ? (page: Page) => page.setViewportSize({ width, height: 844 })
      : undefined,
    ready: (page: Page) => page.getByRole('link', { name: 'CSG-000001' }),
  })),
  {
    // Nothing on consignment yet: what consignment is, and Consign….
    name: 'lent and borrowed, nothing on consignment yet',
    path: () => '/lent-records?tab=consignment',
    ready: (page) =>
      page.getByRole('main').getByRole('button', { name: 'Consign…' }).last(),
  },
  {
    // Consign… (ADR-099, amended, R2, R9): Held by first, no why.
    name: 'lent and borrowed, Consign…',
    path: () => '/lent-records?tab=consignment',
    open: async (page) => {
      await page.getByRole('button', { name: 'Consign…' }).first().click();
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: 'Consign' })
        .getByRole('combobox', { name: 'Held by' }),
  },
  {
    // Lent and borrowed, Borrowed (ADR-099, R7, R8): a record late.
    name: 'lent and borrowed, Borrowed',
    path: () => '/lent-records?tab=borrowed',
    more: borrowedRecordOf,
    ready: (page) => page.getByRole('link', { name: 'BW-000001' }),
  },
  {
    // Record borrowed goods… (ADR-099, R7; row 21).
    name: 'lent and borrowed, Record borrowed goods…',
    path: () => '/lent-records?tab=borrowed',
    open: async (page) => {
      await page
        .getByRole('button', { name: 'Record borrowed goods…' })
        .first()
        .click();
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: 'Record borrowed goods' })
        .getByRole('combobox', { name: 'From' }),
  },
  {
    // A lent record to hand over (ADR-099, R2): Edit, Cancel and Hand over….
    name: 'a lent record, to hand over',
    path: (seed) => `/lent-records/${seed.more.lentRecordId}`,
    more: (api, seed) => lentRecordOf(api, seed),
    ready: (page) => page.getByRole('button', { name: 'Hand over…' }),
  },
  {
    // Hand over… (ADR-099, R3; S6a, S32a): the one lot expires before the
    // day back, so its place is under By hand only, none is chosen, and
    // one grey line says why.
    name: 'a lent record, Hand over…, no lot to propose, none chosen',
    path: (seed) => `/lent-records/${seed.more.lentRecordId}`,
    more: (api, seed) => lentRecordOf(api, seed, 'outlasted'),
    open: async (page) => {
      await page.getByRole('button', { name: 'Hand over…' }).click();
    },
    ready: (page) =>
      page
        .getByRole('dialog')
        .getByText(
          'No lot can be proposed for this record. Choose a place and pick the lots by hand.',
        ),
  },
  {
    // A consignment record late (ADR-099, amended, R9): its lots with
    // Sent and Sold, Next report due and its late chip, and Take back….
    name: 'a consignment record, on consignment and late',
    path: (seed) => `/lent-records/${seed.more.lentRecordId}`,
    more: (api, seed) => lentRecordOf(api, seed, 'late', 'consignment'),
    ready: (page) => page.getByRole('button', { name: 'Take back…' }),
  },
  {
    // Report sold… (ADR-099, amended, R4): each line with what is still
    // with them, Sold and its price, the lots' line, Next report due.
    name: 'a consignment record, Report sold…',
    path: (seed) => `/lent-records/${seed.more.lentRecordId}`,
    more: (api, seed) => lentRecordOf(api, seed, 'late', 'consignment'),
    open: async (page) => {
      await page.getByRole('button', { name: 'Report sold…' }).click();
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: /^Report sold · CSG-/ })
        .getByRole('textbox', { name: /^Sold of / }),
  },
  {
    // A lent record late (ADR-099, R6, R8): its lots, the late chip,
    // Received by and Take back….
    name: 'a lent record, lent and late',
    path: (seed) => `/lent-records/${seed.more.lentRecordId}`,
    more: (api, seed) => lentRecordOf(api, seed, 'late'),
    ready: (page) => page.getByRole('button', { name: 'Take back…' }),
  },
  ...(
    [
      {
        // Take back… (ADR-099, R4; rows 10 to 12).
        name: 'a lent record, Take back…',
        open: async (page: Page) => {
          await page.getByRole('button', { name: 'Take back…' }).click();
        },
        ready: (page: Page) =>
          page
            .getByRole('dialog')
            .getByRole('textbox', { name: 'How many are back' }),
      },
      {
        // Close what will not come back… (ADR-099, R5; rows 14, 15).
        name: 'a lent record, Close what will not come back…',
        open: (page: Page) => fromMore(page, 'Close what will not come back…'),
        ready: (page: Page) =>
          page
            .getByRole('dialog')
            .getByRole('textbox', { name: 'How many will not come back' }),
      },
      {
        // Move the day… (ADR-099, R6; row 16).
        name: 'a lent record, Move the day…',
        open: (page: Page) => fromMore(page, 'Move the day…'),
        ready: (page: Page) =>
          page.getByRole('dialog').getByRole('textbox', { name: 'Why' }),
      },
    ] as const
  ).map(({ name, open, ready }) => ({
    name,
    path: (seed: Seed) => `/lent-records/${seed.more.lentRecordId}`,
    more: (api: APIRequestContext, seed: Seed) =>
      lentRecordOf(api, seed, 'lent'),
    open,
    ready,
  })),
  ...(
    [
      {
        // A borrowed record late (ADR-099, R7): its lines, Give back….
        name: 'a borrowed record, late',
        open: undefined,
        ready: (page: Page) => page.getByRole('button', { name: 'Give back…' }),
      },
      {
        // Give back… (ADR-099, R7; row 23).
        name: 'a borrowed record, Give back…',
        open: async (page: Page) => {
          await page.getByRole('button', { name: 'Give back…' }).click();
        },
        ready: (page: Page) =>
          page
            .getByRole('dialog')
            .getByRole('textbox', { name: 'How many go back' }),
      },
      {
        // Lost or damaged here… (ADR-099, R7; row 24).
        name: 'a borrowed record, Lost or damaged here…',
        open: (page: Page) => fromMore(page, 'Lost or damaged here…'),
        ready: (page: Page) =>
          page
            .getByRole('dialog')
            .getByRole('textbox', { name: 'What happened' }),
      },
    ] as const
  ).map(({ name, open, ready }) => ({
    name,
    path: (seed: Seed) => `/borrowed-records/${seed.more.borrowedRecordId}`,
    more: borrowedRecordOf,
    open,
    ready,
  })),
  {
    // Return to supplier… from a purchase (ADR-098, R1): what it received,
    // by lot, its places and the credit expected as the preview sends it.
    name: 'a purchase, Return to supplier…',
    path: (seed) => `/orders/${seed.more.orderId}`,
    more: async (api, seed) => {
      const { order } = await created<{
        order: { id: string; lines: { id: string }[] };
      }>(
        await api.post('/v1/orders', {
          data: {
            partnerId: seed.partnerId,
            direction: 'purchase',
            lines: [
              {
                variantId: seed.variantId,
                quantityOrdered: '10',
                unitPrice: '4.20',
                currency: 'CAD',
              },
            ],
          },
        }),
      );
      const confirmed = await api.patch(`/v1/orders/${order.id}`, {
        data: { status: 'confirmed' },
      });
      expect(confirmed.ok(), await confirmed.text()).toBeTruthy();
      await created(
        await api.post(
          `/v1/orders/${order.id}/lines/${order.lines[0]!.id}/receipts`,
          {
            data: {
              toLocationId: seed.locationId,
              quantity: '10',
              lot: { code: 'A11Y-SR-1', expiresAt: daysFromNow(200) },
            },
          },
        ),
      );
      return { orderId: order.id };
    },
    open: async (page) => {
      await page.getByRole('button', { name: 'More', exact: true }).click();
      await page
        .getByRole('menuitem', { name: 'Return to supplier…', exact: true })
        .click();
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Return from lot A11Y-SR-1').fill('2');
      // Neither is chosen for a new line: the credit is worked out once
      // both are.
      await dialog.getByLabel(/^Reason, /).click();
      await page.getByRole('option', { name: 'Damaged' }).click();
      await dialog.getByLabel(/^Answer wanted, /).click();
      await page.getByRole('option', { name: 'Credit' }).click();
    },
    ready: (page) =>
      page.getByRole('dialog').getByTestId('credit-expected').filter({
        hasText: 'CA$8.40',
      }),
  },
  {
    // Return to supplier… with no purchase (ADR-098, 2b), from a lot
    // received by hand.
    name: 'a lot, Return to supplier… with no purchase',
    path: (seed) => `/lots/${seed.lotId}`,
    open: (page) =>
      page.getByRole('button', { name: 'Return to supplier…' }).click(),
    ready: (page) =>
      page
        .getByRole('dialog', { name: 'Return to supplier · no purchase order' })
        .getByRole('textbox', { name: 'Quantity' }),
  },
  { name: 'production', path: () => '/production', ready: heading },
  { name: 'items', path: () => '/items', ready: heading },
  {
    name: 'items, a row ticked and the bar over it',
    path: () => '/items',
    open: async (page) => {
      // The first of its two items, the bare one among them.
      await page
        .getByRole('checkbox', { name: /^Select (?!every)/ })
        .first()
        .check();
    },
    ready: (page) => page.getByRole('region', { name: 'Selected items' }),
  },
  {
    name: 'items, Set category',
    path: () => '/items',
    open: async (page) => {
      // The first of its two items, the bare one among them.
      await page
        .getByRole('checkbox', { name: /^Select (?!every)/ })
        .first()
        .check();
      await page.getByRole('button', { name: 'Set category' }).click();
    },
    ready: (page) =>
      page.getByRole('dialog', { name: 'Set the category of 1 item' }),
  },
  {
    name: 'items, Add item',
    path: () => '/items',
    open: (page) =>
      page.getByRole('button', { name: 'Add item', exact: true }).click(),
    ready: (page) => page.getByRole('dialog', { name: 'Add an item' }),
  },
  {
    name: 'items at 390 px, the filters and sort in their sheet',
    path: () => '/items',
    open: async (page) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole('button', { name: 'Filters' }).click();
    },
    ready: (page) => page.getByRole('heading', { name: 'Filters and sort' }),
  },
  {
    name: 'an item',
    path: (seed) => `/items/${seed.productId}`,
    ready: heading,
  },
  {
    // At a phone's width its variants table is cut, and scrolls: the
    // keyboard reaches it (axe's scrollable-region-focusable).
    name: 'an item at 390 px, its variants table',
    path: (seed) => `/items/${seed.productId}`,
    open: (page) => page.setViewportSize({ width: 390, height: 844 }),
    ready: (page) => page.getByRole('region', { name: /Variants/ }),
  },
  {
    // None on hand and no reorder point: the next step (ADR-093's states).
    name: 'an item with none on hand, Where it stands',
    path: (seed) => `/items/${seed.bareProductId}`,
    ready: (page) => page.getByRole('button', { name: 'Set a reorder point' }),
  },
  {
    // Start tracking lots (ADR-094, R14) for a code with stock, a day
    // already past chosen: the amber line that it will read as expired.
    name: 'an item, Start tracking lots… with a day already past',
    path: (seed) => `/items/${seed.more.productId}`,
    more: async (api, seed) => {
      const tea = await createProduct(api, { name: 'E2E Loose Tea' });
      await receive(api, seed, tea.variantId, '10');
      return { productId: tea.id };
    },
    open: async (page) => {
      // The Variants table's, one of the item's page's two doors. A click
      // that opens no dialog, as Firefox on CI showed (#685), is tried
      // again until the dialog is open.
      const door = page
        .getByRole('region', { name: /Variants/ })
        .getByRole('button', { name: /^Start tracking lots for .+…$/ });
      const dialog = page.getByRole('dialog', {
        name: /^Start tracking lots for /,
      });
      await expect(async () => {
        if (!(await dialog.isVisible())) await door.click();
        await expect(dialog).toBeVisible({ timeout: 2_000 });
      }).toPass();
      await dialog.getByRole('radio', { name: 'On a date' }).check();
      await dialog
        .getByRole('textbox', { name: 'The day it expires' })
        .fill(daysFromNow(-10));
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: /^Start tracking lots for / })
        .getByText(/^That day has passed: /),
  },
  {
    // A run's output under another lot's former code (ADR-094 amended,
    // R11, 8a): the server's refusal at Batch number, with no button.
    name: 'a run, Record output, another lot’s former code refused',
    path: (seed) => `/production/${seed.more.runId}`,
    more: async (api, seed) => {
      await corrected(api, seed);
      return {
        runId: await releasedRun(
          api,
          { variantId: seed.variantId },
          { id: seed.locationId },
        ),
      };
    },
    open: async (page) => {
      await page
        .getByRole('button', { name: 'Record output', exact: true })
        .click();
      const dialog = page.getByRole('dialog', { name: 'Record output' });
      await dialog
        .getByRole('textbox', { name: 'Finished this time' })
        .fill('4');
      await dialog
        .getByRole('textbox', { name: 'Batch number' })
        .fill('A11Y-LOT-1');
      await dialog.getByRole('button', { name: 'Record', exact: true }).click();
      await expect(
        dialog.getByRole('textbox', { name: 'Batch number' }),
      ).toHaveAttribute('aria-invalid', 'true');
    },
    ready: (page) =>
      page
        .getByRole('dialog', { name: 'Record output' })
        .getByRole('textbox', { name: 'Batch number' }),
  },
  {
    name: 'an item, Edit',
    path: (seed) => `/items/${seed.productId}`,
    // The item's Edit item, in its header, named apart from a variant's.
    open: (page) => page.getByRole('button', { name: 'Edit item' }).click(),
    ready: (page) => page.getByRole('dialog', { name: 'Edit the item' }),
  },
  { name: 'partners', path: () => '/partners', ready: heading },
  { name: 'locations', path: () => '/locations', ready: heading },
  { name: 'stock value', path: () => '/costs', ready: heading },
  { name: 'audit log', path: () => '/audit', ready: heading },
  {
    // An entry's seven changes, one a line, all shown (ADR-076 amended;
    // ADR-094 amended, R23).
    name: 'audit log, an entry’s seven changes shown whole',
    path: () => '/audit',
    more: async (api) => {
      await numberingChangedSevenWays(api);
      return {};
    },
    open: (page) =>
      page.getByRole('button', { name: 'Show all 7 changes' }).click(),
    ready: (page) => page.getByRole('button', { name: 'Show fewer' }),
  },
  { name: 'account', path: () => '/account', ready: heading },
  {
    name: 'organization',
    path: () => '/settings/organization',
    ready: heading,
  },
  {
    // On the chosen zone: chosen and under the keyboard is the darkest of
    // MUI's tints (tokens.test.ts).
    name: 'the time zone’s list, the keyboard on the chosen zone',
    path: () => '/settings/organization',
    open: async (page) => {
      const zone = page.getByRole('combobox', { name: 'Time zone' });
      await zone.focus();
      // It opens with the chosen zone highlighted; down and back up puts
      // the keyboard on it.
      await zone.press('ArrowDown');
      await expect(page.getByRole('option', { selected: true })).toBeVisible();
      await zone.press('ArrowDown');
      await zone.press('ArrowUp');
    },
    ready: (page) =>
      page.getByRole('option', { selected: true }).and(keyboardOn(page)),
  },
  {
    // The two logos' rows side by side on a computer, and the line under
    // the square logo naming the initials the folded plate shows, in the
    // plate's colours (ADR-060, amended).
    name: 'Branding, the two logos side by side',
    path: () => '/settings/organization?tab=branding',
    open: async (page) => {
      const [logo, square] = await Promise.all([
        page.getByRole('group', { name: 'Logo', exact: true }).boundingBox(),
        page.getByRole('group', { name: 'Square logo' }).boundingBox(),
      ]);
      expect(square!.x).toBeGreaterThanOrEqual(logo!.x + logo!.width);
      expect(square!.y).toBeCloseTo(logo!.y, 0);
    },
    ready: (page) =>
      page
        .getByRole('group', { name: 'Square logo' })
        .getByText(/^Without one, the initials \S+ show there\.$/),
  },
  {
    // The room line's amber (ADR-094, S5): a 16-character prefix that
    // never starts again leaves room for 9,999 codes in all, too few.
    name: 'Organization › Documents, Lot codes with little room, its amber line',
    path: () => '/settings/organization?tab=documents',
    open: async (page) => {
      const row = page.getByRole('row', { name: /^Lot codes/ });
      await row
        .getByRole('combobox', { name: 'Lot codes: Starts again' })
        .click();
      await page.getByRole('option', { name: 'Never', exact: true }).click();
      await row
        .getByRole('textbox', { name: 'Lot codes: Prefix' })
        .fill('ABCDEFGHIJKLMNO-');
      // Typing scrolled the section's heading, and its Learn more, under
      // the top bar, which axe reads as a target too small; the section
      // whole below the bar, as a person reads it, its amber line in view.
      await page
        .getByRole('heading', { level: 2, name: 'Numbering' })
        .evaluate((heading) => {
          heading.scrollIntoView({ block: 'start' });
          window.scrollBy(0, -96);
        });
    },
    ready: (page) =>
      page.getByText('Room for 9,999 codes in all within 20 characters', {
        exact: true,
      }),
  },
  { name: 'members', path: () => '/members', ready: heading },
  {
    name: 'the Invite dialog',
    path: () => '/members?invite',
    ready: (page) => page.getByRole('dialog'),
  },
  { name: 'tax codes', path: () => '/settings/tax-codes', ready: heading },
  {
    name: 'exchange rates',
    path: () => '/settings/exchange-rates',
    ready: heading,
  },
  { name: 'price lists', path: () => '/settings/price-lists', ready: heading },
  { name: 'categories', path: () => '/settings/categories', ready: heading },
  {
    name: 'categories, a delete refused at its row',
    path: () => '/settings/categories',
    open: async (page) => {
      await page.getByRole('button', { name: 'Actions for Vitamins' }).click();
      await page.getByRole('menuitem', { name: 'Delete' }).click();
    },
    ready: (page) => page.getByRole('alert').filter({ hasText: 'still holds' }),
  },
  { name: 'roles', path: () => '/settings/roles', ready: heading },
  {
    name: 'a made role',
    path: (seed) => `/settings/roles/${seed.roleId}`,
    ready: heading,
  },
  {
    name: 'a built-in role',
    path: (seed) => `/settings/roles/${seed.viewerId}`,
    ready: (page) => page.getByRole('note'),
  },
  {
    // From a template, so the summary and the boxes are drawn filled.
    name: 'the role editor',
    path: () => '/settings/roles/new',
    open: (page) => page.getByRole('radio', { name: /^Warehouse/ }).check(),
    ready: (page) =>
      page.getByRole('complementary', { name: 'What Warehouse can do' }),
  },
];

/**
 * Enough for each screen to draw what it draws when in use: a stock row
 * with a lot 20 days from expiry (a red chip), and a confirmed order with a
 * line, which opens in tabs beside its summary, expected on a day that has
 * passed, so its subtitle runs on past the partner's link and Home's To
 * receive is tinted late.
 */
async function seed(api: APIRequestContext, ownerEmail: string): Promise<Seed> {
  // Someone on Members' Invited (ADR-077), which needs a confirmed inviter,
  // confirmed in the database: no email waited for in setup (#248).
  await confirmEmailInDatabase(ownerEmail);
  await inviteByLink(api, uniqueEmail('a11y'));
  // Someone who has joined, so the bell has an entry, with its time.
  const { token } = await inviteByLink(api, uniqueEmail('a11y-joined'));
  await (await joinByLink(token, 'E2E Joiner')).dispose();

  // In a category, so Items' rows show its path and Settings › Categories
  // has one that holds an item (ADR-092).
  const product = await createProduct(api, {
    tracksLots: true,
    categoryId: await createCategory(api, 'Vitamins'),
  });
  // A weight, so the variant's chevron is drawn and axe checks that it is
  // named (ADR-075): without one, the product page has no chevron at all.
  const weighed = await api.patch(
    `/v1/products/${product.id}/variants/${product.variantId}`,
    { data: { weightGrams: 250 } },
  );
  expect(weighed.ok(), await weighed.text()).toBeTruthy();
  const location = await createLocation(api);
  const partner = await createPartner(api);

  const { movement } = await created<{ movement: { lotId: string } }>(
    await api.post('/v1/stock/movements', {
      data: {
        variantId: product.variantId,
        toLocationId: location.id,
        quantity: '24',
        reason: 'receipt',
        lot: { code: 'A11Y-LOT-1', expiresAt: daysFromNow(20) },
      },
    }),
  );

  const { order } = await created<{ order: { id: string } }>(
    await api.post('/v1/orders', {
      data: {
        partnerId: partner.id,
        direction: 'purchase',
        expectedAt: daysFromNow(-3),
        lines: [
          {
            variantId: product.variantId,
            quantityOrdered: '40',
            unitPrice: '12.50',
            currency: 'CAD',
          },
        ],
      },
    }),
  );
  const confirmed = await api.patch(`/v1/orders/${order.id}`, {
    data: { status: 'confirmed' },
  });
  expect(confirmed.ok(), await confirmed.text()).toBeTruthy();

  // Low: 24 on the shelf and 40 coming, under a point of 100 (ADR-085).
  const pointed = await api.post(
    `/v1/stock/reorder-points/${product.variantId}`,
    {
      data: {
        source: 'bought',
        reorderPoint: '100',
        rule: 'fixed',
        fixedQuantity: '48',
      },
    },
  );
  expect(pointed.ok(), await pointed.text()).toBeTruthy();

  const catalogue = (await (await api.get('/v1/roles/catalogue')).json()) as {
    templates: { key: string; permissions: string[] }[];
  };
  const role = await created<{ id: string }>(
    await api.post('/v1/roles', {
      data: {
        name: 'Dock crew',
        description: 'Receives and ships, and keeps the shelves straight.',
        permissions: catalogue.templates.find(
          (each) => each.key === 'warehouse',
        )?.permissions,
      },
    }),
  );

  const bare = await createProduct(api, { name: 'E2E Bare Widget' });

  return {
    orderId: order.id,
    productId: product.id,
    variantId: product.variantId,
    lotId: movement.lotId,
    bareProductId: bare.id,
    locationId: location.id,
    partnerId: partner.id,
    roleId: role.id,
    viewerId: await roleIdNamed(api, 'Viewer'),
    more: {},
  };
}

/** Received into the seed's place with no order, as opening stock. */
async function receive(
  api: APIRequestContext,
  seed: Seed,
  variantId: string,
  quantity: string,
  lot?: { makeCode: true; expiry: 'unknown' },
): Promise<void> {
  await created(
    await api.post('/v1/stock/movements', {
      data: {
        variantId,
        toLocationId: seed.locationId,
        quantity,
        reason: 'receipt',
        reasonDetail: 'opening',
        lot,
      },
    }),
  );
}

/**
 * A lot made here with nothing known yet, no supplier's lot and its
 * expiry to add (ADR-094, R5, R9): of the seed's item, or of a new one.
 */
async function madeLot(
  api: APIRequestContext,
  seed: Seed,
  variantId = seed.variantId,
): Promise<void> {
  await receive(api, seed, variantId, '6', {
    makeCode: true,
    expiry: 'unknown',
  });
}

/**
 * The seed's lot, A11Y-LOT-1, marked as a code made here and corrected to
 * A11Y-LOT-2 with its reason (ADR-094 amended, R8): A11Y-LOT-1 is then
 * its former code, which no other lot of the item may take.
 */
async function corrected(api: APIRequestContext, seed: Seed): Promise<void> {
  const saved = await api.patch(`/v1/stock/lots/${seed.lotId}`, {
    data: {
      madeHere: true,
      code: 'A11Y-LOT-2',
      reason: 'Typed up from a smudged label.',
    },
  });
  expect(saved.ok(), await saved.text()).toBeTruthy();
}

/** A page's requests in flight, and when the last one began or ended. */
interface Traffic {
  open: Set<Request>;
  last: number;
}

const traffic = new WeakMap<Page, Traffic>();

/** As Playwright's networkidle: no request open for half a second. */
const QUIET_MS = 500;

/** Counts a page's requests; called before the page first navigates. */
function watch(page: Page): void {
  const seen: Traffic = { open: new Set(), last: Date.now() };
  const ended = (request: Request) => {
    seen.open.delete(request);
    seen.last = Date.now();
  };
  page.on('request', (request) => {
    seen.open.add(request);
    seen.last = Date.now();
  });
  page.on('requestfinished', ended);
  page.on('requestfailed', ended);
  traffic.set(page, seen);
}

// Every test's own page; a page a test opens itself is watched there.
test.beforeEach(({ page }) => watch(page));

/** Every violation, one line each, so a failure reads as a list to fix. */
async function violations(page: Page): Promise<string[]> {
  // The screen loaded first, so axe sees what a person does (#445).
  // networkidle fires once per page, at its first quiet half-second: on a
  // slow runner that came while React drew the shell, before the screen
  // asked for its lists, so waiting for it returned at once, and axe
  // measured Inventory's Refresh and Receive stock as the lists arrived
  // and enabled them. Quiet is counted here instead, from now.
  const seen = traffic.get(page);
  if (!seen) throw new Error('watch(page) before it navigates (#445)');
  await expect
    .poll(() => !seen.open.size && Date.now() - seen.last >= QUIET_MS, {
      message: 'no request open for half a second before axe',
    })
    .toBe(true);
  // Then two frames (#232). Less motion shortens a transition to 0.01ms
  // but still starts it, and Linux WebKit reports its first colours until
  // a frame has run: axe, which reads the styles at once, measured a
  // button just enabled after its list loaded in its disabled grey.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  return results.violations.map(
    (violation) =>
      `${violation.id} (${violation.impact ?? 'unknown'}): ${violation.nodes
        .map((node) => node.target.join(' '))
        .join(' | ')}`,
  );
}

// Less motion, as a person may ask for (ADR-075): transitions end at once,
// so axe measures a dialog or a menu once it has appeared, never halfway.
test.use({ reducedMotion: 'reduce' });

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`accessibility, ${colorScheme}`, () => {
    // The app follows the system until someone chooses (defaultMode
    // "system"), so emulating the system's scheme is choosing the mode.
    test.use({ colorScheme });

    // Each screen its own test, so a slow screen or browser times out only
    // itself, and a retry reruns one screen; the report still lists every
    // screen to fix in one run.
    test.describe('the main screens meet WCAG 2.2 AA', () => {
      for (const screen of SCREENS) {
        test(screen.name, async ({ page, freshOrg, clientFiles }) => {
          // A seed, a screen and an axe pass: longer than one flow.
          test.setTimeout(60_000);

          const seeded = await seed(freshOrg.api, freshOrg.email);
          const data = {
            ...seeded,
            more: (await screen.more?.(freshOrg.api, seeded)) ?? {},
          };
          await signInAs(page, freshOrg.api);

          if (screen.version) {
            await deploy(page, { urgent: screen.version === 'urgent' });
          }
          const broken = screen.broken
            ? await clientFiles.refuse(screen.broken)
            : undefined;
          if (screen.folded) {
            await page.addInitScript(() =>
              localStorage.setItem('nav.folded', 'true'),
            );
          }
          await page.goto(screen.path(data));
          if (screen.open) {
            await expect(heading(page)).toBeVisible();
            await screen.open(page);
          }
          await expect(screen.ready(page).first()).toBeVisible();

          const list = await violations(page);
          if (screen.version) await page.unroute('**/version.json?*');
          await broken?.lift();
          expect(list).toEqual([]);
        });
      }
    });

    // The rail's own buttons, tabbed to as a keyboard user reaches them, on
    // each shade of the rail (ADR-060): the theme's ring, the accent, was
    // 2.24 : 1 on the dark rail, and they take the rail's own (#246).
    test.describe('the rail’s buttons have a ring at 3 : 1 on it', () => {
      for (const rail of ['dark', 'light'] as const) {
        test(`the ${rail} rail`, async ({ page, freshOrg }) => {
          const branded = await freshOrg.api.patch('/v1/organization', {
            data: { rail },
          });
          expect(branded.ok(), await branded.text()).toBeTruthy();
          await signInAs(page, freshOrg.api);
          await page.goto('/orders');
          await expect(heading(page)).toBeVisible();
          // The session read and its rail drawn before anything is measured.
          await page.waitForLoadState('networkidle');

          // The fold button, next after the organization's link.
          await page
            .getByRole('link', { name: freshOrg.organizationName, exact: true })
            .focus();
          await page.keyboard.press('Tab');
          await expectRingOnRail(
            page.getByRole('button', {
              name: 'Collapse navigation',
              exact: true,
            }),
            RAIL_GROUND[rail][colorScheme],
          );

          // Below 1200 px, the menu drawer's Close, its first stop.
          await page.setViewportSize({ width: 1024, height: 768 });
          await page.getByRole('button', { name: 'Menu', exact: true }).focus();
          await page.keyboard.press('Enter');
          const close = page.getByRole('button', {
            name: 'Close navigation',
            exact: true,
          });
          await expect(close).toBeVisible();
          await page.keyboard.press('Tab');
          await expectRingOnRail(close, RAIL_GROUND[rail][colorScheme]);
        });
      }
    });

    test.describe('the screens before sign-in meet WCAG 2.2 AA', () => {
      test.use({ storageState: { cookies: [], origins: [] } });

      for (const screen of SIGNED_OUT) {
        test(screen.name, async ({ page }) => {
          await page.goto(screen.path);
          await expect(
            page.getByRole('heading', { level: 1, name: screen.title }),
          ).toBeVisible();
          // The © line the e2e server is built with (playwright.config.ts).
          await expect(page.getByRole('contentinfo')).toBeVisible();

          expect(await violations(page)).toEqual([]);
        });
      }
    });

    test('a newcomer’s Home, with their welcome, meets WCAG 2.2 AA', async ({
      page,
      freshOrg,
    }) => {
      // A Viewer with a note and colleagues to ask (ADR-079), the card's
      // fullest state; the founder's is the Home row above.
      await confirmEmailInDatabase(freshOrg.email);
      const { token } = await inviteByLink(
        freshOrg.api,
        uniqueEmail('a11y-welcome'),
        'Viewer',
        { note: 'Bring boots.\nAsk for Li Na.' },
      );
      const newcomer = await joinByLink(token, 'E2E Newcomer');
      await signInAs(page, newcomer);
      await page.goto('/');
      await expect(
        page.getByRole('region', { name: /^Welcome to / }),
      ).toBeVisible();

      expect(await violations(page)).toEqual([]);
      await newcomer.dispose();
    });

    // The one Undo every message draws (#545): the gallery's and Home's were
    // the theme's filled button, their ring the accent.
    test.describe('a message’s Undo meets WCAG 2.2 AA, its ring at 3 : 1', () => {
      test('Image removed, on an item’s page', async ({ page, freshOrg }) => {
        const product = await createProduct(freshOrg.api);
        await signInAs(page, freshOrg.api);
        await page.goto(`/items/${product.id}`);
        await page.locator('input[type="file"]').setInputFiles({
          name: 'front.png',
          mimeType: 'image/png',
          buffer: PNG,
        });
        await page
          .getByRole('button', {
            name: `Options for ${product.name}, image 1 of 1, the cover`,
            exact: true,
          })
          .click();
        await page
          .getByRole('menuitem', { name: 'Remove', exact: true })
          .click();
        const undo = page.getByRole('button', { name: 'Undo', exact: true });
        await expect(undo).toBeFocused();
        // Focus put there by the page, not the keyboard: Tab away and back
        // so the ring shows.
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');

        await expectRingOnMessage(undo);
        expect(await violations(page)).toEqual([]);
      });

      test('Welcome card hidden, on Home', async ({ page, freshOrg }) => {
        await confirmEmailInDatabase(freshOrg.email);
        const { token } = await inviteByLink(
          freshOrg.api,
          uniqueEmail('a11y-undo'),
          'Viewer',
        );
        const newcomer = await joinByLink(token, 'E2E Newcomer');
        await signInAs(page, newcomer);
        await page.goto('/');
        await page
          .getByRole('button', {
            name: 'Dismiss the welcome card',
            exact: true,
          })
          .click();
        const undo = page.getByRole('button', { name: 'Undo', exact: true });
        await expect(undo).toBeFocused();
        // Focus put there by the page, not the keyboard: Tab away and back
        // so the ring shows.
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');

        await expectRingOnMessage(undo);
        expect(await violations(page)).toEqual([]);
        await newcomer.dispose();
      });
    });

    test('an order with a voided shipment meets WCAG 2.2 AA', async ({
      page,
      freshOrg,
    }) => {
      // What it carried stays listed, struck through, for the slip someone
      // may hold (ADR-041); faded, its text fell below 4.5 : 1 (#214).
      const { api } = freshOrg;
      const product = await createProduct(api, { tracksLots: true });
      const location = await createLocation(api);
      const partner = await createPartner(api);
      await created(
        await api.post('/v1/stock/movements', {
          data: {
            variantId: product.variantId,
            toLocationId: location.id,
            quantity: '24',
            reason: 'receipt',
            lot: { code: 'A11Y-VOID-1', expiresAt: daysFromNow(200) },
          },
        }),
      );
      const { order } = await created<{
        order: { id: string; lines: { id: string }[] };
      }>(
        await api.post('/v1/orders', {
          data: {
            partnerId: partner.id,
            direction: 'sale',
            lines: [
              {
                variantId: product.variantId,
                quantityOrdered: '10',
                unitPrice: '12.50',
                currency: 'CAD',
              },
            ],
          },
        }),
      );
      const confirmed = await api.patch(`/v1/orders/${order.id}`, {
        data: { status: 'confirmed' },
      });
      expect(confirmed.ok(), await confirmed.text()).toBeTruthy();
      const { shipment } = await created<{ shipment: { id: string } }>(
        await api.post(`/v1/orders/${order.id}/shipments`, {
          data: {
            fromLocationId: location.id,
            lines: [{ lineId: order.lines[0].id, quantity: '6' }],
          },
        }),
      );
      const voided = await api.post(
        `/v1/orders/${order.id}/shipments/${shipment.id}/void`,
        { data: { reason: 'Packed the wrong box' } },
      );
      expect(voided.ok(), await voided.text()).toBeTruthy();

      await signInAs(page, api);
      await page.goto(`/orders/${order.id}?tab=shipments`);
      await expect(page.getByText(/Packed the wrong box/)).toBeVisible();
      await expect(
        page.getByRole('link', { name: 'A11Y-VOID-1' }),
      ).toBeVisible();

      expect(await violations(page)).toEqual([]);
    });

    test('the invitation page meets WCAG 2.2 AA, signed out', async ({
      browser,
      freshOrg,
    }) => {
      await confirmEmailInDatabase(freshOrg.email);
      const { token } = await inviteByLink(
        freshOrg.api,
        uniqueEmail('a11y-page'),
        'Viewer',
        { note: 'Bring boots.' },
      );
      // The newcomer's own browser, with no session (ADR-077).
      const context = await browser.newContext({
        colorScheme,
        storageState: { cookies: [], origins: [] },
      });
      const page = await context.newPage();
      watch(page);
      await page.goto(`/invitation?token=${token}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

      expect(await violations(page)).toEqual([]);
      await context.close();
    });
  });
}

/**
 * The touch check (ADR-090, amended December 2026, R7): beside axe's
 * 24 px, every target on the screens it walks is a fingertip, 44 × 44
 * px, under a finger, at a tablet's and a phone's size.
 *
 * It first proves the page counts as touched: `pointer: coarse`, the
 * question the theme asks (TOUCH). `hasTouch` alone gives it in
 * Chromium, WebKit and Firefox; `isMobile` is not needed, and would
 * draw the page at a phone's 980 px wherever no viewport is declared.
 *
 * Exempt, as WCAG 2.5.8 is: a link inside a sentence, whose size the
 * line of words around it sets. Each place known to be short is listed
 * in KNOWN_SHORT with the issue that holds it, so the check passes here
 * and fails on any new one.
 */
interface Target {
  kind: string;
  name: string;
  width: number;
  height: number;
  /** Inside a table's row, or a list's card on a phone, an `li`. */
  inRow: boolean;
  /** A sort header's label (SortHeader). */
  sortLabel: boolean;
}

const FINGERTIP = 44;

/** A place known to be short on touch, and the issue that holds it. */
interface KnownShort {
  what: string;
  issue: number;
  is: (target: Target) => boolean;
}

const KNOWN_SHORT: KnownShort[] = [
  {
    what: 'a link in a row or a card, in the app’s link style',
    issue: 606,
    is: (target) => target.kind === 'link' && target.inRow,
  },
  {
    what: 'a sort header’s label',
    issue: 170,
    is: (target) => target.sortLabel,
  },
  {
    what: 'Your account’s See all your work, a link on its own line',
    issue: 170,
    is: (target) =>
      target.kind === 'link' && target.name === 'See all your work',
  },
  {
    what: 'an item’s All movements of its code, a link on its own line',
    issue: 170,
    is: (target) =>
      target.kind === 'link' && target.name.startsWith('All movements of '),
  },
];

/**
 * Every target shown on the page, measured: a field, a select and a
 * picker by their whole box, which a tap anywhere in focuses; a check
 * box, a radio and a switch by the button drawn around their input.
 * What is hidden from everyone, or from assistive technology while a
 * menu or a dialog is open over it, is not measured.
 */
async function targets(page: Page): Promise<Target[]> {
  return page.evaluate(() => {
    const SELECTOR = [
      'a[href]',
      'button',
      'input:not([type="hidden"]):not([type="file"])',
      'select',
      'textarea',
      '[role="button"]',
      '[role="link"]',
      '[role="option"]',
      '[role="menuitem"]',
      '[role="menuitemradio"]',
      '[role="menuitemcheckbox"]',
      '[role="switch"]',
      '[role="combobox"]',
      '[role="checkbox"]',
      '[role="radio"]',
      '[role="tab"]',
    ].join(', ');

    const kindOf = (el: Element): string => {
      const role = el.getAttribute('role');
      if (role) return role;
      if (el.tagName === 'A') return 'link';
      if (el.tagName === 'BUTTON') return 'button';
      if (el.tagName === 'SELECT') return 'select';
      const type = el.getAttribute('type');
      if (type === 'checkbox' || type === 'radio') return type;
      return 'field';
    };

    // The box a finger meets: a field's outline, a check box's button.
    const boxOf = (el: Element): Element =>
      el.closest('.MuiInputBase-root') ??
      (el.matches('input[type="checkbox"], input[type="radio"]')
        ? (el.closest('.MuiButtonBase-root') ?? el)
        : el);

    // A link inside a sentence, Learn more's inline one among them: drawn
    // inline, with words of its block outside it (WCAG 2.5.8's inline
    // exception).
    const inSentence = (el: Element): boolean => {
      if (
        !el.matches('a, .MuiLink-root') ||
        !getComputedStyle(el).display.startsWith('inline')
      ) {
        return false;
      }
      let block = el.parentElement;
      while (block && getComputedStyle(block).display === 'inline') {
        block = block.parentElement;
      }
      if (!block) return false;
      const around = (block.textContent ?? '').replace(
        el.textContent ?? '',
        '',
      );
      return /\p{L}{2,}/u.test(around);
    };

    const shown = (el: Element, box: DOMRect): boolean => {
      // Hidden, or a visually hidden one only a screen reader reads.
      if (box.width <= 1 || box.height <= 1) return false;
      // Off the page until the keyboard reaches it, as the skip link is.
      if (box.bottom + scrollY <= 0 || box.right + scrollX <= 0) return false;
      if (el.closest('[aria-hidden="true"], [inert]')) return false;
      return getComputedStyle(el).visibility !== 'hidden';
    };

    const seen = new Set<Element>();
    const found: Target[] = [];
    for (const el of document.querySelectorAll(SELECTOR)) {
      const target = boxOf(el);
      if (seen.has(target)) continue;
      seen.add(target);
      const box = target.getBoundingClientRect();
      if (!shown(el, box) || inSentence(el)) continue;
      const label =
        el.getAttribute('aria-label') ??
        (el.textContent ?? '').replace(/\s+/g, ' ').trim() ??
        '';
      found.push({
        kind: kindOf(el),
        name:
          label.slice(0, 48) ||
          (el.closest('.MuiFormControl-root')?.querySelector('label')
            ?.textContent ??
            ''),
        width: Math.round(box.width * 10) / 10,
        height: Math.round(box.height * 10) / 10,
        inRow: Boolean(el.closest('tr, li:not([role])')),
        sortLabel: Boolean(el.closest('.MuiTableSortLabel-root')),
      });
    }
    return found;
  });
}

/** What is short of a fingertip and not known: one line each. */
async function shortOnTouch(page: Page): Promise<string[]> {
  // A frame after the screen settled, as violations() waits.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  return (await targets(page))
    .filter(
      (target) =>
        (target.width < FINGERTIP - 0.5 || target.height < FINGERTIP - 0.5) &&
        !KNOWN_SHORT.some((known) => known.is(target)),
    )
    .map(
      (target) =>
        `${target.kind} “${target.name}”: ${target.width} × ${target.height}`,
    );
}

/** A screen the touch check walks, and what it opens there. */
interface TouchPlace {
  name: string;
  /** The page, or how it is found from the seed. */
  path: string | ((seeded: Seed) => string);
  ready: (page: Page) => Locator;
  /** Opened after the page is measured, then measured again. */
  open?: (page: Page) => Promise<Locator>;
  /** What this place alone needs, beside the seed. */
  more?: (api: APIRequestContext) => Promise<void>;
  /** A target of two lines, which grows past the least height. */
  taller?: (page: Page) => Locator;
}

/**
 * Each switch shown whose thumb is off its track, one line each: its
 * thumb's centre outside the track's box, as a small switch's was on
 * touch while MUI's own small size beat the theme's (ADR-090's second
 * review, finding 2).
 */
async function thumbsOffTrack(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll('.MuiSwitch-root')].flatMap((root) => {
      const thumb = root.querySelector('.MuiSwitch-thumb');
      const track = root.querySelector('.MuiSwitch-track');
      if (!thumb || !track) return [];
      const t = thumb.getBoundingClientRect();
      const k = track.getBoundingClientRect();
      if (t.width <= 1) return [];
      const [x, y] = [t.x + t.width / 2, t.y + t.height / 2];
      return x >= k.left && x <= k.right && y >= k.top && y <= k.bottom
        ? []
        : [
            `${root.querySelector('input')?.getAttribute('aria-label')}: thumb at ${Math.round(x - k.left)}, ${Math.round(y - k.top)} of a ${Math.round(k.width)} × ${Math.round(k.height)} track`,
          ];
    }),
  );
}

/** A supplier's name long enough to wrap in a picker at either size. */
const LONG_SUPPLIER =
  'E2E Okanagan Valley Contract Encapsulation, Bottling, Labelling and Cold-Chain Packaging Cooperative';

const TOUCH_PLACES: TouchPlace[] = [
  { name: 'Items', path: '/items', ready: heading },
  {
    name: 'Stock by lot, a lot row’s Actions open',
    path: '/inventory?group=lot',
    ready: (page) => page.getByRole('link', { name: 'A11Y-LOT-1' }).first(),
    open: async (page) => {
      await page
        .getByRole('button', { name: /^Actions for / })
        .first()
        .click();
      // Grown to its size: measured while it grows, its entries are a
      // share of it (MUI's Grow, whose end less motion only hastens).
      await expect(page.locator('.MuiMenu-paper')).toHaveCSS(
        'transform',
        'none',
      );
      return page.getByRole('menu');
    },
  },
  {
    name: 'Reorder',
    path: '/inventory?tab=reorder',
    ready: (page) => page.getByRole('checkbox', { name: /^Choose / }).first(),
  },
  {
    name: 'New order, Supplier’s list open',
    path: '/orders/new',
    ready: (page) =>
      page.getByRole('combobox', { name: 'Customer or supplier', exact: true }),
    open: async (page) => {
      await page.getByRole('radio', { name: /^Buying/ }).check();
      await page.getByRole('combobox', { name: 'Supplier' }).click();
      return page.getByRole('option').first();
    },
    more: async (api) => {
      await createPartner(api, { name: LONG_SUPPLIER, isSupplier: true });
    },
    taller: (page) => page.getByRole('option', { name: LONG_SUPPLIER }),
  },
  { name: 'Your account', path: '/account', ready: heading },
  {
    name: 'An item’s Variants table, its small Active switch',
    path: (seeded) => `/items/${seeded.productId}`,
    ready: (page) => page.getByRole('switch', { name: /^Active: / }),
  },
];

test.describe('the touch check: every target 44 px under a finger', () => {
  for (const viewport of [
    { width: 820, height: 1180 },
    { width: 390, height: 844 },
  ]) {
    test.describe(`at ${viewport.width} × ${viewport.height}`, () => {
      test.use({ viewport, hasTouch: true });

      for (const place of TOUCH_PLACES) {
        test(place.name, async ({ page, freshOrg }) => {
          test.setTimeout(60_000);
          const seeded = await seed(freshOrg.api, freshOrg.email);
          await place.more?.(freshOrg.api);
          await signInAs(page, freshOrg.api);
          await page.goto(
            typeof place.path === 'string' ? place.path : place.path(seeded),
          );
          await expect(place.ready(page)).toBeVisible();

          // The device counts as a finger, or the check measures nothing.
          expect(
            await page.evaluate(() => matchMedia('(pointer: coarse)').matches),
          ).toBe(true);

          const short = await shortOnTouch(page);
          if (place.open) {
            await expect(await place.open(page)).toBeVisible();
            short.push(...(await shortOnTouch(page)));
          }
          expect(short).toEqual([]);
          expect(await thumbsOffTrack(page)).toEqual([]);
          if (place.taller) {
            const box = await place.taller(page).boundingBox();
            expect(box?.height).toBeGreaterThan(FINGERTIP);
          }
        });
      }
    });
  }
});
