import type { APIRequestContext, Locator, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import {
  created,
  createLocation,
  createPartner,
  createProduct,
  inviteByLink,
  joinByLink,
  registerOrganization,
  signInAs,
  uniqueEmail,
} from './support/api';
import {
  countLines,
  countScene,
  sheetSubmitted,
  startSheet,
} from './support/counts';
import { confirmEmailInDatabase } from './support/mail';
import { stockScene } from './support/stock';

/**
 * Text cut by its box on a newcomer's first screens (ADR-054's November
 * 2026 amendment, R9): signing in, accepting an invitation, Home with its
 * welcome and Getting started, Help, and the Account page with its Change
 * password dialog, at a phone's 390 × 844 and at 320 × 640, WCAG 1.4.10's
 * reflow width, each at the Standard and the Larger text size (ADR-075),
 * in English, French, Chinese and en-XA, the pseudo-language, which is
 * about 40 % longer than English. A cut is text wider than its box with the
 * box's overflow hidden, or ended by an ellipsis; or the page, or a
 * dialog, wider than the screen, so it scrolls sideways (WCAG 1.4.10,
 * Reflow), as en-XA's top bar once did. Each is fixed, or listed in KNOWN
 * with its issue.
 */

/** Each screen size walked: a phone's, and WCAG 1.4.10's reflow width. */
const WIDTHS = [
  { width: 390, height: 844 },
  { width: 320, height: 640 },
] as const;

/** Each text size walked, as kept on the device (ADR-075), and its 1rem. */
const TEXT_SIZES = [
  { name: 'Standard', stored: null, rem: '16px' },
  { name: 'Larger', stored: 'larger', rem: '20px' },
] as const;

/** Each language, the account's own beside it, and the words waited for. */
const LANGUAGES = [
  {
    tag: 'en',
    account: 'en',
    signIn: 'Sign in',
    start: 'Getting started',
    help: 'Help',
    title: 'Your account',
    changePassword: 'Change password',
    ship: 'Ship',
    newSheet: 'New count sheet…',
  },
  {
    tag: 'fr-CA',
    account: 'fr-CA',
    signIn: 'Se connecter',
    start: 'Premiers pas',
    help: 'Aide',
    title: 'Votre compte',
    changePassword: 'Changer le mot de passe',
    ship: 'Expédier',
    newSheet: 'Nouvelle feuille de comptage…',
  },
  {
    tag: 'zh-Hans',
    account: 'zh-Hans',
    signIn: '登录',
    start: '入门指引',
    help: '帮助',
    title: '我的账户',
    changePassword: '修改密码',
    ship: '发货',
    newSheet: '新建盘点单…',
  },
  {
    // To the server and the account, en-XA is English.
    tag: 'en-XA',
    account: 'en',
    signIn: '[Šíğñ íñ one]',
    start: '[Ğéťťíñğ šťáŕťéď one two]',
    help: '[Ĥéĺp one]',
    title: '[Ýóúŕ áççóúñť one two]',
    changePassword: '[Çĥáñğé páššŵóŕď one two]',
    ship: '[Šĥíp one]',
    newSheet: '[Ñéŵ çóúñť šĥééť… one two]',
  },
] as const;

/** A text cut by its box, as the page measured it. */
interface Cut {
  /** Its words, as shown, at most 80 characters. */
  text: string;
  /** The landmark or dialog it sits in, then the box, by its MUI class. */
  where: string;
  /** The role of the landmark or dialog it sits in. */
  landmark: string;
}

/** Where a cut was measured: the screen, on which walk. */
interface Where {
  screen: string;
  /** The walk's organization, whose name the top bar shows. */
  organization: string;
  width: number;
}

/**
 * Cuts filed to be designed, each with its issue, or made by a decision,
 * with its ADR.
 */
const KNOWN: {
  issue: string;
  is: (cut: Cut, where: Where) => boolean;
}[] = [
  {
    // The top bar's organization name gives way on a phone, by the design
    // language's Screen sizes; the design that replaces it is #490's.
    issue: '#490',
    is: (cut, { organization }) =>
      cut.landmark === 'banner' && cut.text === organization,
  },
  {
    // Raised above its field, Confirm new password is still wider than the
    // field in Change password's dialog at 320 px, in French and en-XA:
    // its label and the outline's gap for it. Held by its label at either
    // text size: on the Mac's fonts it is cut at Larger text only, on CI's
    // Linux fonts, wider, at Standard too, so one font's measure is not the
    // rule. #566's 14 px raised label would cut more; labels above the
    // field that wrap, an ADR-090 amendment, would clear both.
    issue: '#566',
    is: (cut, { screen, width }) =>
      screen === 'Change password' &&
      width === 320 &&
      [
        'Confirmer le nouveau mot de passe *',
        '[Çóñfíŕm ñéŵ páššŵóŕď one two] *',
      ].includes(cut.text),
  },
  {
    // Inventory's search box: its label, raised above the field once it
    // holds words, is wider than the field on a phone in French and en-XA.
    // The same raised label as Change password's above; #566's labels
    // above the field would clear it.
    issue: '#566',
    is: (cut, { screen }) =>
      (screen === 'Stock' || screen === 'The Lot view') &&
      [
        'Rechercher des articles, des codes ou des lots',
        '[Šéáŕçĥ íťémš, çóďéš óŕ ĺóťš one two three]',
      ].includes(cut.text),
  },
  {
    // The Ship dialog's Tracking number, the field under Carrier on a
    // phone: in en-XA at 320 px and Larger text its label is wider than
    // the field. The same label wider than its field as #566's above;
    // labels above the field would clear it.
    issue: '#566',
    is: (cut, { screen, width }) =>
      screen === 'The Ship dialog' &&
      width === 320 &&
      cut.text === '[Ťŕáçķíñğ ñúmbéŕ one two]',
  },
  {
    // Inventory's row of tabs, three with Count sheets (ADR-101): on a
    // narrow screen the row is wider than its box and scrolls, by its
    // arrow, a swipe or the keyboard (inventory.spec.ts holds that), so the
    // name at its edge is cut. In English at 320 px, in French and en-XA at
    // 390 too; in Chinese it fits. One design for every row of tabs is
    // #955's.
    issue: '#955',
    is: (cut, { screen, width }) =>
      ['Stock', 'The Lot view', 'Reorder', 'Count sheets'].includes(screen) &&
      cut.where === 'main › MuiTabs-root' &&
      ((width === 320 && cut.text === 'Stock Reorder Count sheets') ||
        (width <= 390 &&
          [
            'Stock Réapprovisionner Feuilles de comptage',
            '[Šťóçķ one] [Ŕéóŕďéŕ one] [Çóúñť šĥééťš one two]',
          ].includes(cut.text))),
  },
  {
    // A person's email under their name, as Movements' By and Where it
    // stands' Latest movements write who moved stock: never wider than
    // the name, cut with "…", whole in its tooltip, by ADR-063's decision.
    // The walk's owner's address is longer than most.
    issue: 'ADR-063',
    is: (cut, { screen }) =>
      (screen === 'Where it stands' || screen.startsWith('Movements')) &&
      /^cut-stock-.+@example\.test$/.test(cut.text),
  },
];

/**
 * The cuts under `root`, measured in the page, so it is self-contained.
 * A box counts when its overflow is hidden or clipped and a line of text
 * inside it runs past its left or right edge, or when it ends its text with
 * an ellipsis, on one line or after a few. Text a screen reader alone reads,
 * in a box a pixel wide, is no cut.
 */
function cutsIn(root: Element): Cut[] {
  const LANDMARKS: Record<string, string> = {
    HEADER: 'banner',
    NAV: 'navigation',
    MAIN: 'main',
    FOOTER: 'contentinfo',
    FORM: 'form',
  };
  const tiny = (element: Element) =>
    element.clientWidth <= 1 || element.clientHeight <= 1;
  const clipped = (style: CSSStyleDeclaration) =>
    /hidden|clip/.test(style.overflowX) || /hidden|clip/.test(style.overflowY);

  /** Text inside a box a screen reader alone reads. */
  const unseen = (node: Node, box: Element) => {
    for (
      let element = node.parentElement;
      element && element !== box;
      element = element.parentElement
    ) {
      const style = getComputedStyle(element);
      if (
        (tiny(element) && clipped(style)) ||
        style.clip !== 'auto' ||
        style.clipPath !== 'none'
      ) {
        return true;
      }
    }
    return false;
  };

  /** A line of text past the box's left or right edge. */
  const runsPast = (box: HTMLElement) => {
    const outer = box.getBoundingClientRect();
    const left = outer.left + box.clientLeft;
    const right = left + box.clientWidth;
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim() || unseen(node, box)) continue;
      range.selectNodeContents(node);
      for (const line of range.getClientRects()) {
        if (line.width > 0 && (line.right > right + 1 || line.left < left - 1))
          return true;
      }
    }
    return false;
  };

  const found: HTMLElement[] = [];
  for (const element of [root, ...root.querySelectorAll('*')]) {
    if (!(element instanceof HTMLElement) || tiny(element)) continue;
    if (!element.checkVisibility({ opacityProperty: true })) continue;
    if (!element.innerText.trim()) continue;
    const style = getComputedStyle(element);
    if (!clipped(style)) continue;
    const ellipsis =
      (style.textOverflow === 'ellipsis' &&
        element.scrollWidth > element.clientWidth + 1) ||
      (style.webkitLineClamp !== 'none' &&
        element.scrollHeight > element.clientHeight + 1);
    if (ellipsis || (/hidden|clip/.test(style.overflowX) && runsPast(element)))
      found.push(element);
  }

  // The innermost box of each: an outer one is cut by the same text.
  return found
    .filter(
      (box) => !found.some((other) => other !== box && box.contains(other)),
    )
    .map((box) => {
      const holder = box.closest(
        'header, nav, main, footer, form, [role="dialog"], [role="banner"], [role="navigation"], [role="main"]',
      );
      const landmark = holder
        ? (holder.getAttribute('role') ?? LANDMARKS[holder.tagName])
        : 'page';
      const named = [...box.classList].find((name) => /^Mui\w+-/.test(name));
      return {
        text: box.innerText.replace(/\s+/g, ' ').trim().slice(0, 80),
        where: `${landmark} › ${named ?? box.tagName.toLowerCase()}`,
        landmark,
      };
    });
}

/**
 * What makes `root` wider than the screen, measured in the page, so it is
 * self-contained: the page scrolling sideways, or, for a dialog, the dialog
 * itself, WCAG 1.4.10's loss. Each named by the innermost boxes past the
 * edge, leaving out what sits in a box that scrolls on its own and is
 * itself in view, as a wide table in its container does. Empty when it fits.
 */
function widerIn(root: Element): string[] {
  const page = root === document.body;
  const box = page ? document.documentElement : root;
  if (box.scrollWidth <= box.clientWidth + 1) return [];

  const left = page ? 0 : box.getBoundingClientRect().left + box.clientLeft;
  const right = left + box.clientWidth;
  const past = (element: Element) => {
    const { left: from, right: to, width } = element.getBoundingClientRect();
    return width > 0 && (to > right + 1 || from < left - 1);
  };
  const scrollsOnItsOwn = (element: Element) => {
    for (
      let up = element.parentElement;
      up && up !== box;
      up = up.parentElement
    ) {
      if (getComputedStyle(up).overflowX !== 'visible' && !past(up))
        return true;
    }
    return false;
  };

  const what = [...root.querySelectorAll('*')]
    .filter(
      (element) =>
        element.checkVisibility() &&
        past(element) &&
        !scrollsOnItsOwn(element) &&
        ![...element.children].some(past),
    )
    .slice(0, 3)
    .map((element) => {
      const named = [...element.classList].find((name) =>
        /^Mui\w+-root$/.test(name),
      );
      const words = (
        element.getAttribute('aria-label') ??
        (element instanceof HTMLElement ? element.innerText : '')
      )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40);
      return `${named ?? element.tagName.toLowerCase()} “${words}”`;
    });
  return [
    `${Math.round(box.scrollWidth)} px wide in ${box.clientWidth}, past its edge: ${what.join(', ') || 'something'}`,
  ];
}

/**
 * Once the screen has its words and the fonts that draw them, and `root`
 * has appeared: the cuts under `root`, but those KNOWN, and what makes it
 * wider than the screen, each said with the screen it is on.
 */
async function cuts(
  page: Page,
  where: Where,
  root: Locator = page.locator('body'),
): Promise<string[]> {
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => document.fonts.ready);
  // A dialog is visible to Playwright from its first frame, while it is
  // still at opacity 0, where the measure would pass its text over as
  // unseen and find nothing.
  await expect
    .poll(() =>
      root.evaluate((element) =>
        element.checkVisibility({ opacityProperty: true }),
      ),
    )
    .toBe(true);
  const found = await root.evaluate(cutsIn);
  const wider = await root.evaluate(widerIn);
  return [
    ...found
      .filter((cut) => !KNOWN.some((known) => known.is(cut, where)))
      .map((cut) => `${where.screen}: ${cut.where}: “${cut.text}”`),
    ...wider.map((what) => `${where.screen}: ${what}`),
  ];
}

test('the measure finds text cut by its box, and none a screen reader alone reads', async ({
  page,
}) => {
  await page.setContent(`
    <div style="width: 300px; font: 16px sans-serif">
      <p style="width: 60px; overflow: hidden; white-space: nowrap">Tracer un lot entier</p>
      <p style="width: 60px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis">Rechercher partout</p>
      <p style="width: 100px; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 1">Une phrase assez longue pour deux lignes</p>
      <p style="width: 100px; overflow: hidden">Fits</p>
      <p style="width: 60px; white-space: nowrap">Wider, and shown in full</p>
      <div style="width: 60px; overflow: hidden">
        <span style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap">Read by a screen reader alone</span>
        Short
      </div>
    </div>
  `);

  const found = await page.locator('body').evaluate(cutsIn);

  expect(found.map(({ text }) => text)).toEqual([
    'Tracer un lot entier',
    'Rechercher partout',
    'Une phrase assez longue pour deux lignes',
  ]);
});

test('the measure finds a page or a dialog wider than the screen, and none a box scrolling on its own', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  /** A page that fits, wide things scrolling in their own boxes, and `more`. */
  const content = (more = '', dialog = '<p>Fits</p>') => `
    <body style="margin: 0; font: 16px sans-serif">
      <div style="overflow-x: auto"><table><tr><td style="white-space: nowrap">A wide table, scrolled in its own box</td><td style="width: 400px">Qty</td></tr></table></div>
      <div id="dialog" role="dialog" style="width: 300px; overflow: auto">
        <div style="overflow-x: auto"><span style="display: inline-block; width: 500px">Scrolled in its own box</span></div>
        ${dialog}
      </div>
      ${more}
    </body>
  `;

  await page.setContent(content());
  expect(await page.locator('body').evaluate(widerIn)).toEqual([]);
  expect(await page.locator('#dialog').evaluate(widerIn)).toEqual([]);

  await page.setContent(
    content(
      '<header style="display: flex"><button style="flex: none; width: 523px">Account</button></header>',
      '<p style="width: 420px">Notifications de la semaine</p>',
    ),
  );
  expect(await page.locator('body').evaluate(widerIn)).toEqual([
    '523 px wide in 320, past its edge: button “Account”',
  ]);
  expect(await page.locator('#dialog').evaluate(widerIn)).toEqual([
    expect.stringMatching(
      /^\d+ px wide in 300, past its edge: p “Notifications de la semaine/,
    ),
  ]);
});

for (const language of LANGUAGES) {
  for (const size of TEXT_SIZES) {
    for (const { width, height } of WIDTHS) {
      test(`cuts no text on a newcomer's first screens at ${width} × ${height}, ${size.name} text, in ${language.tag}`, async ({
        browser,
        baseURL,
      }) => {
        // An organization of its own whose Owner is confirmed, as inviting needs.
        const org = await registerOrganization('cut');
        await confirmEmailInDatabase(org.email);
        const { token } = await inviteByLink(
          org.api,
          uniqueEmail('newcomer'),
          'Admin',
          {
            locale: language.account,
          },
        );

        // The newcomer's phone, in the language and at the text size, with no
        // session.
        const context = await browser.newContext({
          viewport: { width, height },
          // Transitions end at once (ADR-075), so nothing is measured while
          // it slides or fades in.
          reducedMotion: 'reduce',
          storageState: {
            cookies: [],
            origins: [
              {
                origin: new URL(baseURL!).origin,
                localStorage: [
                  { name: 'language', value: language.tag },
                  ...(size.stored
                    ? [{ name: 'textSize', value: size.stored }]
                    : []),
                ],
              },
            ],
          },
        });
        const page = await context.newPage();
        const found: string[] = [];
        const walk = {
          organization: org.organizationName,
          width,
        };

        await page.goto('/login');
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(
          language.signIn,
        );
        await expect(page.locator('html')).toHaveCSS('font-size', size.rem);
        found.push(...(await cuts(page, { ...walk, screen: 'Sign in' })));

        await page.goto(`/invitation?token=${token}`);
        await expect(page.getByRole('heading', { level: 1 })).toContainText(
          org.organizationName,
        );
        found.push(
          ...(await cuts(page, { ...walk, screen: 'The invitation' })),
        );

        const member = await joinByLink(token, 'Wang Fang');
        await signInAs(page, member);
        await page.goto('/');
        await expect(
          page.getByRole('region', {
            name: org.organizationName,
            exact: false,
          }),
        ).toBeVisible();
        await expect(
          page.getByRole('heading', { name: language.start, exact: true }),
        ).toBeVisible();
        found.push(...(await cuts(page, { ...walk, screen: 'Home' })));

        await page
          .getByRole('button', { name: language.help, exact: true })
          .click();
        const help = page.getByRole('dialog');
        await expect(help.getByRole('heading').first()).toBeVisible();
        found.push(...(await cuts(page, { ...walk, screen: 'Help' }, help)));
        await page.keyboard.press('Escape');
        await expect(help).toBeHidden();

        await page.goto('/account');
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(
          language.title,
        );
        found.push(
          ...(await cuts(page, { ...walk, screen: 'The Account page' })),
        );

        // Its three password fields, the longest labels on the walk.
        await page
          .getByRole('button', { name: language.changePassword, exact: true })
          .click();
        const changing = page.getByRole('dialog');
        await expect(
          changing.getByRole('heading', { name: language.changePassword }),
        ).toBeVisible();
        found.push(
          ...(await cuts(
            page,
            { ...walk, screen: 'Change password' },
            changing,
          )),
        );

        await context.close();
        await member.dispose();
        expect(found, 'text cut by its box, or wider than the screen').toEqual(
          [],
        );
      });
    }
  }
}

/**
 * Inventory's screens (ADR-093, R14): Stock with a row opened to its
 * places, the Lot view, Reorder, Count sheets with none yet (ADR-101), the
 * item's Where it stands, Movements, every item and one, and a lot's
 * page; and the Ship dialog of the sale short of magnesium, its place
 * chosen and the line saying why the rest cannot ship (ADR-097), at the
 * reflow width, a phone's and a tablet's, each text size and language,
 * signed in as the owner of an organization with stock in two places, a
 * lot expired, an order short and a reorder point low (support/stock.ts).
 */
const INVENTORY_WIDTHS = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
] as const;

/*
 * Its first run found, in 16 of the 24 walks, an expiry chip's words cut
 * and its day past a card's edge, a header placed outside its table at
 * 820 px, rows spanning columns the head hid there, and "Add variant" past
 * the edge at 320 px: each fixed in ADR-093's review (52, 54). The search
 * box's raised label is #566's, in KNOWN.
 */

for (const language of LANGUAGES) {
  for (const size of TEXT_SIZES) {
    for (const { width, height } of INVENTORY_WIDTHS) {
      test(`cuts no text on Inventory's screens at ${width} × ${height}, ${size.name} text, in ${language.tag}`, async ({
        browser,
        baseURL,
      }) => {
        test.setTimeout(60_000);
        const org = await registerOrganization('cut-stock');
        if (language.account !== 'en') {
          const chosen = await org.api.patch('/v1/account/profile', {
            data: { locale: language.account },
          });
          expect(chosen.ok(), await chosen.text()).toBeTruthy();
        }
        const scene = await stockScene(org.api);

        const context = await browser.newContext({
          viewport: { width, height },
          reducedMotion: 'reduce',
          storageState: {
            cookies: (await org.api.storageState()).cookies,
            origins: [
              {
                origin: new URL(baseURL!).origin,
                localStorage: [
                  { name: 'language', value: language.tag },
                  ...(size.stored
                    ? [{ name: 'textSize', value: size.stored }]
                    : []),
                ],
              },
            ],
          },
        });
        const page = await context.newPage();
        const found: string[] = [];
        const walk = { organization: org.organizationName, width };
        const named = (name: string) =>
          page.getByRole('main').getByText(name, { exact: true }).first();

        await page.goto('/inventory');
        await expect(page.locator('html')).toHaveCSS('font-size', size.rem);
        await expect(named('E2E Vitamin C')).toBeVisible();
        // The vitamin's "2 places", named for it in any of the languages;
        // not its Actions, a menu button.
        const opening = page
          .getByRole('main')
          .locator(
            'button[aria-expanded]:not([aria-haspopup])[aria-label*="E2E Vitamin C"]',
          );
        await opening.click();
        await expect(opening).toHaveAttribute('aria-expanded', 'true');
        found.push(...(await cuts(page, { ...walk, screen: 'Stock' })));

        await page.goto('/inventory?group=lot');
        await expect(named('VC-GONE')).toBeVisible();
        found.push(...(await cuts(page, { ...walk, screen: 'The Lot view' })));

        await page.goto('/inventory?tab=reorder');
        await expect(named('E2E Vitamin C')).toBeVisible();
        found.push(...(await cuts(page, { ...walk, screen: 'Reorder' })));

        // Count sheets with no sheet yet, as the scene leaves it: its button
        // stands in the header and in the empty list.
        await page.goto('/inventory/count-sheets');
        await expect(
          page.getByRole('button', { name: language.newSheet, exact: true }),
        ).toHaveCount(2);
        found.push(...(await cuts(page, { ...walk, screen: 'Count sheets' })));

        await page.goto(`/items/${scene.vitamin.id}`);
        await expect(named('VC-LATE')).toBeVisible();
        found.push(
          ...(await cuts(page, { ...walk, screen: 'Where it stands' })),
        );

        // Movements, every item and one item's stock card, and a lot's
        // page naming its places by their paths (Movements' branch).
        await page.goto('/movements');
        await expect(named('E2E Magnesium')).toBeVisible();
        found.push(...(await cuts(page, { ...walk, screen: 'Movements' })));

        await page.goto(`/movements?variantId=${scene.vitamin.variantId}`);
        await expect(named('VC-LATE')).toBeVisible();
        found.push(
          ...(await cuts(page, { ...walk, screen: 'Movements, one item' })),
        );

        await page.goto(`/lots/${scene.lots.soon}`);
        await expect(page.getByRole('heading', { level: 1 })).toContainText(
          'VC-SOON',
        );
        found.push(...(await cuts(page, { ...walk, screen: 'A lot' })));

        // The Ship dialog, with Ship from's list open, its places by path
        // and what each can ship (ADR-097).
        await page.goto(`/orders/${scene.waiting.id}`);
        await page
          .getByRole('button', { name: language.ship, exact: true })
          .click();
        const ship = page.getByRole('dialog');
        await expect(ship.getByRole('alert')).toBeVisible();
        found.push(
          ...(await cuts(page, { ...walk, screen: 'The Ship dialog' }, ship)),
        );
        await ship.getByRole('combobox').first().click();
        const places = page.getByRole('listbox');
        await expect(places.getByRole('option').first()).toBeVisible();
        found.push(
          ...(await cuts(
            page,
            { ...walk, screen: 'Ship from’s places' },
            places,
          )),
        );

        await context.close();
        await org.api.dispose();
        expect(found, 'text cut by its box, or wider than the screen').toEqual(
          [],
        );
      });
    }
  }
}

/**
 * Inventory's Count sheets with sheets in it (ADR-101): one submitted, one
 * To review and one Counting, as the demo has; and the page of the one
 * Counting, at the widths Inventory's walk takes, each text size and
 * language. An organization of its own: Submit corrects the stock.
 */
for (const language of LANGUAGES) {
  for (const size of TEXT_SIZES) {
    for (const { width, height } of INVENTORY_WIDTHS) {
      test(`cuts no text on count sheets at ${width} × ${height}, ${size.name} text, in ${language.tag}`, async ({
        browser,
        baseURL,
      }) => {
        test.setTimeout(60_000);
        const org = await registerOrganization('cut-counts');
        if (language.account !== 'en') {
          const chosen = await org.api.patch('/v1/account/profile', {
            data: { locale: language.account },
          });
          expect(chosen.ok(), await chosen.text()).toBeTruthy();
        }
        const scene = await countScene(org.api);
        await sheetSubmitted(org.api, scene);
        const reviewed = await startSheet(org.api, scene.shelfA1);
        await countLines(org.api, reviewed, { 'E2E-CAPS': '97' });
        const finished = await org.api.post(
          `/v1/count-sheets/${reviewed.id}/finish-counting`,
        );
        expect(finished.ok(), await finished.text()).toBeTruthy();
        const counting = await startSheet(org.api, scene.shelfA2);
        await countLines(org.api, counting, { 'E2E-LABELS': '40' });

        const context = await browser.newContext({
          viewport: { width, height },
          reducedMotion: 'reduce',
          storageState: {
            cookies: (await org.api.storageState()).cookies,
            origins: [
              {
                origin: new URL(baseURL!).origin,
                localStorage: [
                  { name: 'language', value: language.tag },
                  ...(size.stored
                    ? [{ name: 'textSize', value: size.stored }]
                    : []),
                ],
              },
            ],
          },
        });
        const page = await context.newPage();
        const found: string[] = [];
        const walk = { organization: org.organizationName, width };

        await page.goto('/inventory/count-sheets');
        await expect(page.locator('html')).toHaveCSS('font-size', size.rem);
        await expect(
          page.getByRole('link', { name: counting.number }),
        ).toBeVisible();
        found.push(...(await cuts(page, { ...walk, screen: 'Count sheets' })));

        await page.goto(`/inventory/count-sheets/${counting.id}`);
        await expect(page.getByRole('heading', { level: 1 })).toHaveText(
          counting.number,
        );
        await expect(
          page.getByRole('main').getByRole('textbox').first(),
        ).toBeVisible();
        found.push(...(await cuts(page, { ...walk, screen: 'A count sheet' })));

        await context.close();
        await org.api.dispose();
        expect(found, 'text cut by its box, or wider than the screen').toEqual(
          [],
        );
      });
    }
  }
}

/**
 * Returns' two tabs (ADR-098, R8): From customers, an authorization on a
 * sale shipped, and To suppliers, a return with no purchase to ship
 * back, each as a row and below 600 px as a card, at the widths
 * Inventory's walk takes, each text size and language.
 */
async function returnsScene(api: APIRequestContext): Promise<void> {
  const partner = await createPartner(api, { name: 'Pacific Extracts' });
  const product = await createProduct(api, {
    name: 'E2E Vitamin C 500 mg, 100 tablets',
    sku: 'E2E-VITC-100',
  });
  const shelf = await createLocation(api, { name: 'Main' });
  await created(
    await api.post('/v1/stock/movements', {
      data: {
        variantId: product.variantId,
        toLocationId: shelf.id,
        quantity: '40',
        reason: 'receipt',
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
  await created(
    await api.post(`/v1/orders/${order.id}/shipments`, {
      data: {
        fromLocationId: shelf.id,
        lines: [{ lineId: order.lines[0].id, quantity: '6' }],
      },
    }),
  );
  await created(
    await api.post('/v1/return-authorizations', {
      data: {
        orderId: order.id,
        reason: 'Cracked in transit',
        lines: [
          { lineId: order.lines[0].id, quantity: '1', resolution: 'credit' },
        ],
      },
    }),
  );

  await created(
    await api.post('/v1/supplier-returns', {
      data: {
        partnerId: partner.id,
        lines: [
          {
            variantId: product.variantId,
            quantity: '2',
            reason: 'damaged',
            answerWanted: 'credit',
            unitPrice: '4.20',
            currency: 'CAD',
          },
        ],
      },
    }),
  );
}

for (const language of LANGUAGES) {
  for (const size of TEXT_SIZES) {
    for (const { width, height } of INVENTORY_WIDTHS) {
      test(`cuts no text on Returns' two tabs at ${width} × ${height}, ${size.name} text, in ${language.tag}`, async ({
        browser,
        baseURL,
      }) => {
        test.setTimeout(60_000);
        const org = await registerOrganization('cut-returns');
        if (language.account !== 'en') {
          const chosen = await org.api.patch('/v1/account/profile', {
            data: { locale: language.account },
          });
          expect(chosen.ok(), await chosen.text()).toBeTruthy();
        }
        await returnsScene(org.api);

        const context = await browser.newContext({
          viewport: { width, height },
          reducedMotion: 'reduce',
          storageState: {
            cookies: (await org.api.storageState()).cookies,
            origins: [
              {
                origin: new URL(baseURL!).origin,
                localStorage: [
                  { name: 'language', value: language.tag },
                  ...(size.stored
                    ? [{ name: 'textSize', value: size.stored }]
                    : []),
                ],
              },
            ],
          },
        });
        const page = await context.newPage();
        const found: string[] = [];
        const walk = { organization: org.organizationName, width };
        const main = page.getByRole('main');

        await page.goto('/return-authorizations');
        await expect(page.locator('html')).toHaveCSS('font-size', size.rem);
        await expect(
          main.getByRole('link', { name: 'RMA-000001' }),
        ).toBeVisible();
        found.push(
          ...(await cuts(page, { ...walk, screen: 'Returns, From customers' })),
        );

        await page.goto('/return-authorizations?tab=suppliers');
        await expect(
          main.getByRole('link', { name: 'SR-000001' }),
        ).toBeVisible();
        found.push(
          ...(await cuts(page, { ...walk, screen: 'Returns, To suppliers' })),
        );

        await context.close();
        await org.api.dispose();
        expect(found, 'text cut by its box, or wider than the screen').toEqual(
          [],
        );
      });
    }
  }
}
