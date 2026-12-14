import type { APIRequestContext, Page } from '@playwright/test';

import { expect, test } from './fixtures';
import {
  created,
  createLocation,
  createPartner,
  createProduct,
  type SeededLocation,
  type SeededPartner,
  type SeededProduct,
  signInAs,
} from './support/api';
import { choose } from './support/choose';
import { folded, inGroup, listed } from './support/partner-picker';
import { saidOn } from './support/said';

/**
 * The path the whole app was built for: an order raised against a partner,
 * confirmed, received against, and the stock landing on a shelf. Five modules
 * that meet nowhere else.
 *
 * "Raise an order" is a link, not a button — it is a MUI Button rendered as a
 * RouterLink, so its role is `link`. Worth knowing: a toBeHidden() against the
 * wrong role passes whether the control is there or not.
 */

test('raises an order, receives against it, and moves the stock', async ({
  page,
  freshOrg,
}) => {
  await createPartner(freshOrg.api, { name: 'E2E Mill Co' });
  await createProduct(freshOrg.api, { sku: 'E2E-ORD-1' });
  await createLocation(freshOrg.api, { type: 'site', name: 'E2E Dock' });

  await signInAs(page, freshOrg.api);
  await page.goto('/orders');

  await page.getByRole('link', { name: 'Raise an order' }).click();

  // Asked first, neither chosen (#454): received against below, a purchase.
  await page.getByRole('radio', { name: /^Buying/ }).check();
  await page.getByRole('combobox', { name: 'Supplier' }).fill('E2E Mill');
  await page.getByRole('option', { name: /E2E Mill Co/ }).click();

  await page.getByLabel('Item', { exact: true }).fill('E2E-ORD-1');
  await choose(page, page.getByLabel('Item', { exact: true }), /E2E-ORD-1/);
  await page.getByLabel('Quantity').fill('40');

  await page.getByRole('button', { name: 'Raise as draft' }).click();

  /**
   * Landed on the detail page, and as a draft. Asserted through the controls
   * rather than the status chip: what "draft" means here is that confirming is
   * still ahead and nothing can be received yet, and that is what the buttons
   * say.
   */
  await expect(page.getByRole('button', { name: 'Confirm' })).toBeVisible();
  // The line's Receive is named for it (#706).
  await expect(
    page.getByRole('button', { name: 'Receive E2E-ORD-1', exact: true }),
  ).toBeHidden();

  await page.getByRole('button', { name: 'Confirm' }).click();
  await page
    .getByRole('button', { name: 'Receive E2E-ORD-1', exact: true })
    .click();

  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Into').click();
  await choose(page, dialog.getByLabel('Into'), /E2E Dock/);
  await dialog.getByLabel('Quantity').fill('15');
  await dialog.getByRole('button', { name: 'Receive' }).click();

  // Partial, and the line says so rather than the order advancing on its own.
  // Received and outstanding, read without padding zeros (ADR-055), each
  // with its unit (#706); nothing went back, so no Returned and no Kept
  // (#25): Received says it once.
  const line = page.getByRole('row', { name: /E2E-ORD-1/ });
  await expect(
    line.getByRole('cell', { name: '15 each', exact: true }),
  ).toHaveCount(1);
  await expect(
    page.getByRole('columnheader', { name: 'Kept after returns' }),
  ).toBeHidden();
  await expect(
    line.getByRole('cell', { name: '25 each', exact: true }),
  ).toBeVisible();

  /**
   * The point of the whole vertical: receiving wrote a movement and the stock
   * level moved, in the same transaction. One ledger, no receipts table.
   */
  await page.goto('/inventory');
  await expect(
    page
      .getByRole('row', { name: /E2E-ORD-1/ })
      .getByRole('cell', { name: '15 each', exact: true })
      .first(),
  ).toBeVisible();
});

test('asks before closing an order that is short', async ({
  page,
  freshOrg,
}) => {
  const partner = await createPartner(freshOrg.api, { name: 'E2E Short Co' });
  const product = await createProduct(freshOrg.api, { sku: 'E2E-ORD-2' });

  await signInAs(page, freshOrg.api);

  // Raised through the API: this test is about closing, and driving the form
  // again would make it fail for reasons that belong to the test above.
  const response = await freshOrg.api.post('/v1/orders', {
    data: {
      partnerId: partner.id,
      direction: 'purchase',
      lines: [{ variantId: product.variantId, quantityOrdered: '40' }],
    },
  });

  const { order } = (await response.json()) as { order: { id: string } };

  await page.goto(`/orders/${order.id}`);
  await page.getByRole('button', { name: 'Confirm' }).click();
  await page.getByRole('button', { name: 'Close order' }).click();

  /**
   * Asked, not refused. A short shipment nobody expects to complete is a real
   * reason to close an order (ADR-027) — the dialog is for the other case,
   * where somebody reached for the wrong button.
   */
  await expect(page.getByText('Close this order?')).toBeVisible();

  await page.getByRole('button', { name: 'Keep it open' }).click();
  await expect(
    page.getByRole('button', { name: 'Receive E2E-ORD-2', exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Close order' }).click();
  await page.getByRole('button', { name: 'Close it' }).click();

  /**
   * Terminal, so every control goes. Asserted through the buttons rather than
   * the status text, which collides with the Received column header and with
   * the dialog's own copy.
   */
  await expect(
    page.getByRole('button', { name: 'Receive E2E-ORD-2', exact: true }),
  ).toBeHidden();
  await expect(page.getByRole('button', { name: 'Close order' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Cancel order' })).toBeHidden();
});

test('hides every write control from a viewer', async ({
  page,
  api,
  viewerApi,
}) => {
  await createPartner(api, { name: `E2E Readonly ${Date.now()}` });

  await signInAs(page, viewerApi);
  await page.goto('/orders');

  // Display only — the 403 is the actual control (ADR-016) — but a control
  // that always fails is worse than one that is absent. Asserted as a link:
  // against the wrong role this would pass with the control on screen.
  await expect(page.getByRole('link', { name: 'Raise an order' })).toBeHidden();
});

/**
 * #221: at the 16 px text an order's items are wider than their place
 * beside the summary, and its Total ran under the row's actions. On a
 * computer the Total is held beside them, the other columns passing under
 * both, a shadow on its edge while they do; the phone holds only the
 * actions (#159).
 */
test('holds each line’s Total beside its actions on a computer', async ({
  page,
  freshOrg,
}) => {
  const partner = await createPartner(freshOrg.api, { name: 'E2E Total Co' });
  const product = await createProduct(freshOrg.api, {
    sku: 'E2E-TOTAL-1',
    name: 'E2E Focus capsules, sixty count, with lemon balm and chamomile',
  });
  const { order } = await created<{ order: { id: string } }>(
    await freshOrg.api.post('/v1/orders', {
      data: {
        partnerId: partner.id,
        direction: 'sale',
        lines: [
          {
            variantId: product.variantId,
            quantityOrdered: '500',
            unitPrice: '14.00',
            currency: 'CAD',
          },
        ],
      },
    }),
  );

  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${order.id}`);

  const row = page.getByRole('row', { name: /E2E-TOTAL-1/ });
  const cells = row.getByRole('cell');
  await expect(cells.last()).toBeVisible();
  const count = await cells.count();
  const total = cells.nth(count - 2);
  const actions = cells.nth(count - 1);
  const frame = page.locator('.MuiTableContainer-root').filter({ has: row });
  await expect(total).toContainText('7,000.00');

  // The table is wider than its frame, as SO-DEMO-1's is at 1440.
  expect(await frame.evaluate((box) => box.scrollWidth > box.clientWidth)).toBe(
    true,
  );

  const totalBox = (await total.boundingBox())!;
  const actionsBox = (await actions.boundingBox())!;
  const frameBox = (await frame.boundingBox())!;
  expect(totalBox.x + totalBox.width).toBeLessThanOrEqual(actionsBox.x + 1);
  expect(totalBox.x).toBeGreaterThanOrEqual(frameBox.x);
  const shadow = () =>
    total.evaluate((cell) => getComputedStyle(cell).boxShadow);
  expect(await shadow()).not.toBe('none');

  // Scrolled to its end, nothing is under the Total, and no shadow says so.
  await frame.evaluate((box) => {
    box.scrollLeft = box.scrollWidth;
  });
  await expect.poll(shadow).toBe('none');

  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => total.evaluate((cell) => getComputedStyle(cell).position))
    .toBe('static');
});

// ---------------------------------------------------------------------------
// How much has come (#605; ADR-093's Orders table, row by row)
// ---------------------------------------------------------------------------

/** A confirmed purchase of 30, with `received` of it received on its line. */
async function purchaseOf(
  api: APIRequestContext,
  partner: SeededPartner,
  product: SeededProduct,
  dock: SeededLocation,
  received: string | null,
): Promise<{ id: string; number: string }> {
  const { order } = await created<{ order: { id: string; number: string } }>(
    await api.post('/v1/orders', {
      data: {
        partnerId: partner.id,
        direction: 'purchase',
        lines: [{ variantId: product.variantId, quantityOrdered: '30' }],
      },
    }),
  );
  const confirmed = await api.patch(`/v1/orders/${order.id}`, {
    data: { status: 'confirmed' },
  });
  expect(confirmed.ok(), await confirmed.text()).toBeTruthy();
  if (received) {
    const { lines } = (await (
      await api.get(`/v1/orders/${order.id}`)
    ).json()) as {
      lines: { id: string }[];
    };
    await created(
      await api.post(`/v1/orders/${order.id}/lines/${lines[0]!.id}/receipts`, {
        data: { toLocationId: dock.id, quantity: received },
      }),
    );
  }
  return order;
}

test('Orders, Receiving › Partly received: the list narrows to orders partly received; ?fulfillment=part; Back leaves Orders', async ({
  page,
  freshOrg,
}) => {
  const partner = await createPartner(freshOrg.api, { name: 'E2E Mill Co' });
  const product = await createProduct(freshOrg.api, { sku: 'E2E-ORD-605' });
  const dock = await createLocation(freshOrg.api, { name: 'E2E Dock' });
  const none = await purchaseOf(freshOrg.api, partner, product, dock, null);
  const part = await purchaseOf(freshOrg.api, partner, product, dock, '10');
  const all = await purchaseOf(freshOrg.api, partner, product, dock, '30');

  await signInAs(page, freshOrg.api);
  await page.goto('/locations');
  // All, since Open leaves out the order received in full (#698).
  await page.goto('/orders?direction=purchase&status=all');
  const number = (order: { number: string }) =>
    page.getByRole('link', { name: order.number, exact: true });
  await expect(number(none)).toBeVisible();
  // Each beside its Status, in a purchase's words (92a).
  for (const [order, label] of [
    [none, 'Not received'],
    [part, 'Partly received'],
    [all, 'All received'],
  ] as const) {
    await expect(
      page.getByRole('row', { name: new RegExp(order.number) }),
    ).toContainText(label);
  }

  await page.getByRole('combobox', { name: 'Receiving' }).click();
  await page.getByRole('option', { name: 'Partly received' }).click();

  await expect(page).toHaveURL(/[?&]fulfillment=part(&|$)/);
  await expect(number(part)).toBeVisible();
  await expect(number(none)).toHaveCount(0);
  await expect(number(all)).toHaveCount(0);

  // A filter replaces the address (#341): Back leaves Orders.
  await page.goBack();
  await expect(page).toHaveURL(/\/locations$/);
});

test('An order’s page, Confirmed: received in part, Partly received; the rest received, All received beside Confirmed, with “Everything has arrived. Close the order?”; Close order closes it', async ({
  page,
  freshOrg,
}) => {
  const partner = await createPartner(freshOrg.api, { name: 'E2E Mill Co' });
  const product = await createProduct(freshOrg.api, { sku: 'E2E-ORD-606' });
  const dock = await createLocation(freshOrg.api, { name: 'E2E Dock' });
  const order = await purchaseOf(freshOrg.api, partner, product, dock, null);

  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${order.id}`);
  const main = page.getByRole('main');
  await expect(main.getByText('Not received', { exact: true })).toBeVisible();

  const receive = async (quantity: string) => {
    await page
      .getByRole('button', { name: 'Receive E2E-ORD-606', exact: true })
      .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Into').click();
    await choose(page, dialog.getByLabel('Into'), /E2E Dock/);
    await dialog.getByLabel('Quantity').fill(quantity);
    await dialog.getByRole('button', { name: 'Receive' }).click();
    await expect(dialog).toBeHidden();
  };

  await receive('10');
  await expect(
    main.getByText('Partly received', { exact: true }),
  ).toBeVisible();
  await expect(
    main.getByText('Everything has arrived. Close the order?'),
  ).toHaveCount(0);

  await receive('20');
  await expect(main.getByText('All received', { exact: true })).toBeVisible();
  await expect(main.getByText('Confirmed', { exact: true })).toBeVisible();
  const line = main.getByText('Everything has arrived. Close the order?');
  await expect(line).toBeVisible();
  // One Close order, the line's, which it describes.
  const close = page.getByRole('button', { name: 'Close order' });
  await expect(close).toHaveCount(1);
  await expect(close).toHaveAccessibleDescription(
    'Everything has arrived. Close the order?',
  );

  // Nothing outstanding, so it closes at once, as Close order always has
  // once everything is in.
  await close.click();
  await expect(line).toHaveCount(0);
  await expect(main.getByText('All received', { exact: true })).toHaveCount(0);
  await expect(close).toHaveCount(0);
});

// ---------------------------------------------------------------------------
// New order's field, named by the direction, with the likely first
// (ADR-026, amended for #818; its interaction table, the rows on New order)
// ---------------------------------------------------------------------------

/**
 * Five partners to choose among: two customers by their mark, one with a
 * code; a supplier by its mark; and two that are neither. By name, Big
 * Cascade Drugs comes before Cascade Pharmacy; a search for "cas" puts
 * Cascade Pharmacy first, its name starting with it.
 */
async function fivePartners(api: APIRequestContext) {
  await createPartner(api, {
    name: 'Cascade Pharmacy',
    code: 'CAS-1',
    isCustomer: true,
  });
  await createPartner(api, { name: 'Big Cascade Drugs', isCustomer: true });
  await createPartner(api, { name: 'Mill Packaging', isSupplier: true });
  await createPartner(api, { name: 'Casa Verde Labs' });
  await createPartner(api, { name: 'Dune Botanicals' });
}

/** New order's partner field, by the name the direction gives it. */
const partnerField = (page: Page, name: string) =>
  page.getByRole('combobox', { name, exact: true });

const selling = (page: Page) => page.getByRole('radio', { name: /^Selling/ });
const buying = (page: Page) => page.getByRole('radio', { name: /^Buying/ });

/**
 * New order opened, once its partners have come: a test presses what is
 * below the field only after they have.
 */
async function newOrder(page: Page) {
  const partners = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/v1/partners' &&
      response.request().method() === 'GET',
  );
  await page.goto('/orders/new');
  expect((await partners).ok()).toBe(true);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Raise an order' }),
  ).toBeVisible();
}

test('New order › Choose Selling: the field reads Customer, its list the Customers, then Other partners with its count; Buying switches it', async ({
  page,
  freshOrg,
}) => {
  await fivePartners(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await newOrder(page);

  await selling(page).check();
  await partnerField(page, 'Customer').click();
  await expect(listed(page)).toHaveText([
    'Big Cascade Drugs',
    'Cascade Pharmacy (CAS-1)',
    'Other partners (3)',
  ]);
  await expect(inGroup(page, 'Customers')).toHaveText([
    'Big Cascade Drugs',
    'Cascade Pharmacy (CAS-1)',
  ]);
  await expect(folded(page, 3)).toBeVisible();
  await page.keyboard.press('Escape');

  // Buying: Supplier, the suppliers first, everyone else folded.
  await buying(page).check();
  await expect(partnerField(page, 'Customer')).toHaveCount(0);
  await partnerField(page, 'Supplier').click();
  await expect(listed(page)).toHaveText([
    'Mill Packaging',
    'Other partners (4)',
  ]);
  await expect(inGroup(page, 'Suppliers')).toHaveText(['Mill Packaging']);
  await expect(folded(page, 4)).toBeVisible();
});

test('New order, no direction chosen › Open the field: it reads Customer or supplier, one run by name with no heading', async ({
  page,
  freshOrg,
}) => {
  await fivePartners(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await newOrder(page);

  await partnerField(page, 'Customer or supplier').click();
  await expect(listed(page)).toHaveText([
    'Big Cascade Drugs',
    'Casa Verde Labs',
    'Cascade Pharmacy (CAS-1)',
    'Dune Botanicals',
    'Mill Packaging',
  ]);
  await expect(page.getByRole('listbox').getByRole('group')).toHaveCount(0);
});

test('New order › Choose a partner of the first group: the field shows its name and code, no line under it, focus on it; Clear the field', async ({
  page,
  freshOrg,
}) => {
  await fivePartners(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await newOrder(page);

  await selling(page).check();
  const customer = partnerField(page, 'Customer');
  await customer.click();
  await inGroup(page, 'Customers')
    .filter({ hasText: 'Cascade Pharmacy' })
    .click();

  await expect(customer).toHaveValue('Cascade Pharmacy (CAS-1)');
  await expect(customer).toBeFocused();
  await expect(customer).toHaveAccessibleDescription('');

  // Emptied, nothing is chosen, and still no line.
  await customer.fill('');
  await page.keyboard.press('Escape');
  await expect(customer).toHaveValue('');
  await expect(customer).toHaveAccessibleDescription('');
});

test('New order › Open Other partners by Enter, and choose one: the rest listed by name, then the quiet line says it would be a first; Choose another', async ({
  page,
  freshOrg,
}) => {
  await fivePartners(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await newOrder(page);

  await selling(page).check();
  const customer = partnerField(page, 'Customer');
  // By the keyboard alone: open, the last row, Enter.
  await customer.focus();
  await page.keyboard.press('ArrowDown');
  await expect(folded(page, 3)).toBeVisible();
  await page.keyboard.press('End');
  // The keyboard's row is what a screen reader is told: the field's
  // aria-activedescendant names it.
  await expect(customer).toHaveAttribute(
    'aria-activedescendant',
    (await folded(page, 3).getAttribute('id')) ?? '',
  );
  await page.keyboard.press('Enter');

  // Opened in place, by name, the keyboard on the first of them; nothing
  // chosen and nothing sent.
  await expect(inGroup(page, 'Other partners')).toHaveText([
    'Casa Verde Labs',
    'Dune Botanicals',
    'Mill Packaging',
  ]);
  await expect(customer).toHaveAttribute(
    'aria-activedescendant',
    (await page
      .getByRole('option', { name: 'Casa Verde Labs', exact: true })
      .getAttribute('id')) ?? '',
  );
  await expect(customer).toHaveValue('');
  await expect(page).toHaveURL(/\/orders\/new$/);

  await page.keyboard.press('Enter');
  await expect(customer).toHaveValue('Casa Verde Labs');
  await expect(customer).toHaveAccessibleDescription(
    saidOn('en', 'components.notYetLine.sale'),
  );

  // Another, a supplier: the line says what it has been the other way.
  // The partner chosen is among the others, so they are listed opened.
  await customer.click();
  await expect(inGroup(page, 'Other partners')).toHaveText([
    'Casa Verde Labs',
    'Dune Botanicals',
    'Mill Packaging',
  ]);
  await expect(page.getByRole('option', { name: /collapsed/ })).toHaveCount(0);
  await page
    .getByRole('option', { name: 'Mill Packaging', exact: true })
    .click();
  await expect(customer).toHaveValue('Mill Packaging');
  await expect(customer).toHaveAccessibleDescription(
    saidOn('en', 'components.notYetLine.saleToSupplier'),
  );
});

test('New order › Type “cas”: both groups searched, each under its heading, the closest first; Loading… while it waits, No matching partners for none; Delete the typing', async ({
  page,
  freshOrg,
}) => {
  await fivePartners(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await newOrder(page);

  await selling(page).check();
  const customer = partnerField(page, 'Customer');
  await customer.click();
  await expect(folded(page, 3)).toBeVisible();

  // The search held, so its wait is seen.
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    (url) =>
      url.pathname === '/api/v1/partners' && url.searchParams.has('search'),
    async (route) => {
      await held;
      await route.continue();
    },
  );
  await customer.fill('cas');
  await expect(page.getByText('Loading…', { exact: true })).toBeVisible();
  release();

  await expect(inGroup(page, 'Customers')).toHaveText([
    'Cascade Pharmacy (CAS-1)',
    'Big Cascade Drugs',
  ]);
  await expect(inGroup(page, 'Other partners')).toHaveText(['Casa Verde Labs']);
  await expect(page.getByRole('option', { name: /collapsed/ })).toHaveCount(0);

  await customer.fill('casz');
  await expect(
    page.getByText(saidOn('en', 'components.partnerPicker.noMatches'), {
      exact: true,
    }),
  ).toBeVisible();

  // The typing deleted, the list as it opened.
  await customer.fill('');
  await expect(listed(page)).toHaveText([
    'Big Cascade Drugs',
    'Cascade Pharmacy (CAS-1)',
    'Other partners (3)',
  ]);
});

test('New order › Change the direction after choosing: the partner stays, the field renamed, the line worked out again; Change it back', async ({
  page,
  freshOrg,
}) => {
  await fivePartners(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await newOrder(page);

  await selling(page).check();
  await partnerField(page, 'Customer').click();
  await inGroup(page, 'Customers')
    .filter({ hasText: 'Cascade Pharmacy' })
    .click();
  await expect(partnerField(page, 'Customer')).toHaveAccessibleDescription('');

  // Buying: kept, renamed, and a customer is not one of the suppliers.
  await buying(page).check();
  const supplier = partnerField(page, 'Supplier');
  await expect(supplier).toHaveValue('Cascade Pharmacy (CAS-1)');
  await expect(supplier).toHaveAccessibleDescription(
    saidOn('en', 'components.notYetLine.purchaseFromCustomer'),
  );
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await selling(page).check();
  const customer = partnerField(page, 'Customer');
  await expect(customer).toHaveValue('Cascade Pharmacy (CAS-1)');
  await expect(customer).toHaveAccessibleDescription('');
});

/** The order's lines' first Item, and the Direction's question. */
const firstItem = (page: Page) =>
  page.getByRole('combobox', { name: 'Item', exact: true }).first();
const directionQuestion = (page: Page) =>
  page.getByRole('group', { name: /^Direction/ });

test('New order › Press Raise as draft with nothing filled: each missing field says what it needs, nothing saved; focus on Direction', async ({
  page,
  freshOrg,
}) => {
  await fivePartners(freshOrg.api);
  await signInAs(page, freshOrg.api);
  const posted: string[] = [];
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      new URL(request.url()).pathname === '/api/v1/orders'
    ) {
      posted.push(request.url());
    }
  });
  await newOrder(page);

  await page.getByRole('button', { name: 'Raise as draft' }).click();

  await expect(directionQuestion(page)).toHaveAccessibleDescription(
    saidOn('en', 'orders.create.directionMissing'),
  );
  await expect(selling(page)).toBeFocused();
  const either = partnerField(page, 'Customer or supplier');
  await expect(either).toHaveAttribute('aria-invalid', 'true');
  await expect(either).toHaveAccessibleDescription(
    saidOn('en', 'orders.create.partnerMissing.either'),
  );
  await expect(firstItem(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(firstItem(page)).toHaveAccessibleDescription(
    saidOn('en', 'orders.create.linesMissing'),
  );
  await expect(
    page.getByRole('button', { name: 'Raise as draft' }),
  ).toBeEnabled();
  await expect(page).toHaveURL(/\/orders\/new$/);
  expect(posted).toEqual([]);
});

test('New order › Fill one of the missing fields: its message goes, the others stay', async ({
  page,
  freshOrg,
}) => {
  await fivePartners(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await newOrder(page);
  await page.getByRole('button', { name: 'Raise as draft' }).click();
  await expect(selling(page)).toBeFocused();

  // The direction chosen: its words go; the partner's stay, in its new
  // word, and the line's.
  await buying(page).check();
  await expect(directionQuestion(page)).toHaveAccessibleDescription('');
  await expect(
    page.getByText(saidOn('en', 'orders.create.directionMissing')),
  ).toHaveCount(0);
  const supplier = partnerField(page, 'Supplier');
  await expect(supplier).toHaveAttribute('aria-invalid', 'true');
  await expect(supplier).toHaveAccessibleDescription(
    saidOn('en', 'orders.create.partnerMissing.purchase'),
  );
  await expect(firstItem(page)).toHaveAccessibleDescription(
    saidOn('en', 'orders.create.linesMissing'),
  );

  // The supplier chosen: its words go; the line's stay.
  await supplier.click();
  await inGroup(page, 'Suppliers')
    .filter({ hasText: 'Mill Packaging' })
    .click();
  await expect(supplier).toHaveAttribute('aria-invalid', 'false');
  await expect(supplier).toHaveAccessibleDescription('');
  await expect(firstItem(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(firstItem(page)).toHaveAccessibleDescription(
    saidOn('en', 'orders.create.linesMissing'),
  );
});

test('New order › Raise the draft, then Back: the order opens; Back goes to Orders, where New order was opened from, not to an empty form', async ({
  page,
  freshOrg,
}) => {
  await createPartner(freshOrg.api, {
    name: 'Cascade Pharmacy',
    code: 'CAS-1',
    isCustomer: true,
  });
  await createProduct(freshOrg.api, { sku: 'E2E-ORD-818' });
  await signInAs(page, freshOrg.api);

  await page.goto('/orders');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Orders' }),
  ).toBeVisible();
  const partners = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/v1/partners',
  );
  await page.getByRole('link', { name: 'Raise an order' }).click();
  await partners;

  await selling(page).check();
  await partnerField(page, 'Customer').click();
  await inGroup(page, 'Customers')
    .filter({ hasText: 'Cascade Pharmacy' })
    .click();
  await firstItem(page).fill('E2E-ORD-818');
  await choose(page, firstItem(page), /E2E-ORD-818/);
  await page.getByLabel('Quantity').fill('12');
  await page.getByRole('button', { name: 'Raise as draft' }).click();

  await expect(page.getByRole('button', { name: 'Confirm' })).toBeVisible();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]{36}$/);

  await page.goBack();
  await expect(page).toHaveURL(/\/orders(\?.*)?$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Orders' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Raise an order' }),
  ).toHaveCount(0);
});
