import type { APIRequestContext, Page, Request } from '@playwright/test';

import { expect, test } from './fixtures';
import { created, createLocation, daysFromNow, signInAs } from './support/api';
import { demoSale } from './support/demo-sale';
import { saidBy, saidOn } from './support/said';
import { moveLot, receive } from './support/stock';

/**
 * The pick list as ADR-097 draws it, rows 1, 6 and 7 of its interaction
 * table, each a test: Pick list on a sale's page makes the list and opens
 * its PDF in a new tab, the page saying when and which print; Ship after
 * the shelf changed since the print is refused, nothing moved, the amber
 * line naming the lot and the gap, focus on that line's Choose lots; a
 * picking note typed on the order's form is saved with it and shown on
 * its page. And Ship filled from the print (S17a, S20a), the second row
 * as it now reads, "the print's quantities, or what can ship with none":
 * stock received since says before Ship that more can ship, and Ship
 * ships the print, nothing refused; fewer typed asks at its line for the
 * lots, which open as printed. On the demo sale of 500 (demoSale).
 *
 * And the board "Orders v6" (R14, S30b): with Ship needs a pick list
 * turned on, Ship opens with Print pick list as its main button and Ship
 * off, printing turns Ship on, and Ship lands on the Shipments tab; a line
 * not on the list is named in amber, and clearing it ships the other.
 *
 * And its second board (R15, S31a): a lot swapped by hand asks why it
 * differs, and Ship lands on the Shipments tab reading "Differs from
 * Print 1" with its difference and its reason, the link opening the
 * list; an order shipped as printed reads "As Print 1"; the amber line
 * for a lot short on its shelf links to its movements since the print.
 *
 * And the boards "Orders v7" and "Orders v8" (R16, S32a, S33a): names
 * typed at Ship read on the Shipments tab, and one changed in Edit
 * shipment details reads changed there; with Ship needs a pick list on,
 * an empty Picked by is refused at its field and the dialog stays; with
 * a second person's check on too, the same name twice is refused at
 * Checked by, and a second name ships.
 */

/** Each lot a shipment of the order carried, and how much of it. */
async function shippedLots(
  api: APIRequestContext,
  orderId: string,
): Promise<string[][]> {
  const response = await api.get(`/v1/orders/${orderId}/shipments`);
  const shipments = (await response.json()) as {
    items: { sku: string; lotCode: string | null; quantity: string }[];
  }[];
  return shipments.flatMap((shipment) =>
    shipment.items.map((item) => [item.sku, item.lotCode ?? '', item.quantity]),
  );
}

/**
 * Picked by or Checked by in Ship and Edit shipment details (R16), with
 * "(optional)" where the organization lets it be empty.
 */
function nameField(field: 'pickedBy' | 'checkedBy', optional = false) {
  return saidOn('en', `orders.signedNames.${field}`, {
    optional: optional ? 'yes' : 'no',
  });
}

/** A message with one value left to match anything, as a pattern. */
function matching(said: string, any: string): RegExp {
  return new RegExp(
    said
      .split(any)
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('.+'),
  );
}

/** The request a pick list's tab makes for its PDF. */
function pdfAsked(page: Page): Promise<Request> {
  return page
    .context()
    .waitForEvent('request', (request) =>
      /\/orders\/[^/]+\/pick-lists\/[^/]+\/pdf/.test(request.url()),
    );
}

test('Pick list makes the list and opens its PDF in a new tab, and the page says when it was printed and which print', async ({
  page,
  freshOrg,
}) => {
  const { orderId } = await demoSale(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await page.goto(`/orders/${orderId}`);
  const pickList = page.getByRole('button', {
    name: saidOn('en', 'orders.pickList.action'),
  });

  const opened = page.waitForEvent('popup');
  const asked = pdfAsked(page);
  await pickList.click();
  const tab = await opened;

  // The PDF, in the app's language, from the place that ships the most.
  const pdf = await asked;
  expect(new URL(pdf.url()).searchParams.get('locale')).toBe('en');
  const file = await page.request.get(pdf.url());
  expect(file.status()).toBe(200);
  expect(file.headers()['content-type']).toContain('application/pdf');

  const printed = (number: number) =>
    page.getByText(
      matching(
        saidOn('en', 'orders.pickList.printed', {
          when: '§',
          number,
          place: 'Main warehouse',
        }),
        '§',
      ),
    );
  await expect(printed(1)).toBeVisible();
  const again = page.getByRole('link', {
    name: saidOn('en', 'orders.pickList.openAgain'),
  });
  await expect(again).toHaveAttribute(
    'href',
    new URL(pdf.url()).pathname + new URL(pdf.url()).search,
  );
  await expect(again).toHaveAttribute('target', '_blank');

  // Closing the tab leaves the page as it was, focus on Pick list.
  await tab.close();
  await expect(pickList).toBeFocused();

  // A second print says it is the second.
  const second = page.waitForEvent('popup');
  await pickList.click();
  await (await second).close();
  await expect(printed(2)).toBeVisible();
});

test('Ship after the shelf changed since the print is refused, nothing moved, the amber line naming the lot and the gap, focus on its Choose lots', async ({
  page,
  freshOrg,
}) => {
  const api = freshOrg.api;
  const { orderId, focus, site, shelfA, f2609 } = await demoSale(api);
  // Printed from Main warehouse: F-2609, 200 on Shelf 1-A, F-2611, 138 on
  // Shelf 1-B, and the boxes.
  await created(
    await api.post(`/v1/orders/${orderId}/pick-lists`, {
      data: { fromLocationId: site.id },
    }),
  );
  // Then 10 of F-2609 leave Shelf 1-A for another site.
  const overflow = await createLocation(api, { name: 'Overflow' });
  await moveLot(api, focus, f2609, shelfA, overflow, '10');

  await signInAs(page, api);
  await page.goto('/orders');
  await page.goto(`/orders/${orderId}`);
  await page.getByRole('button', { name: 'Ship', exact: true }).click();
  const ship = page.getByRole('dialog');

  await expect(ship.getByRole('combobox', { name: /Ship from/ })).toHaveText(
    'Main warehouse · whole site',
  );
  await expect(
    ship.getByRole('note').filter({
      hasText: saidOn('en', 'orders.ship.asPrinted', {
        number: 1,
        when: '§',
      }).split('§')[0],
    }),
  ).toBeVisible();
  const gap = saidOn('en', 'orders.ship.printedShort', {
    code: 'F-2609',
    onHand: '190',
    shelf: 'Shelf 1-A',
    quantity: '200',
    shortBy: '10',
    item: 'Focus 60ct',
  });
  await expect(ship.getByRole('alert').filter({ hasText: gap })).toBeVisible();

  const send = ship.getByRole('button', { name: 'Ship', exact: true });
  await expect(send).toBeEnabled();
  await send.click();

  // Refused, nothing moved: the dialog stays, saying why, focus on the
  // line's Choose lots.
  await expect(
    ship.getByText(
      saidBy('en', 'orders.pickList.lotShort', {
        code: 'F-2609',
        onHand: '190',
        number: 1,
        quantity: '200',
        shortBy: '10',
        sku: 'E2E-FOCUS',
      }),
    ),
  ).toBeVisible();
  const choose = ship.getByRole('button', { name: 'Choose lots' });
  await expect(choose).toBeFocused();
  const shipments = await api.get(`/v1/orders/${orderId}/shipments`);
  expect(await shipments.json()).toEqual([]);

  // Settled by choosing the lots: what Shelf 1-A holds now, the rest from
  // Shelf 1-B.
  await choose.click();
  await expect(ship.getByLabel('Ship from lot F-2609')).toHaveValue('190.0000');
  await ship.getByLabel('Ship from lot F-2611').fill('148');
  await ship.getByRole('button', { name: 'Use these lots' }).click();
  await expect(ship.getByRole('alert').filter({ hasText: gap })).toHaveCount(0);
  await send.click();
  await expect(ship).toBeHidden();
  await expect(page.getByRole('tab', { name: /Shipments/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('Ship after stock received since the print fills what the print lists, says before Ship that 10 more can ship, and ships the print with nothing refused', async ({
  page,
  freshOrg,
}) => {
  const api = freshOrg.api;
  const { orderId, focus, site, shelfB } = await demoSale(api);
  // Printed from Main warehouse: F-2609, 200 on Shelf 1-A, F-2611, 138 on
  // Shelf 1-B, and the boxes. Then 10 more arrive, on no paper.
  await created(
    await api.post(`/v1/orders/${orderId}/pick-lists`, {
      data: { fromLocationId: site.id },
    }),
  );
  await receive(api, focus, shelfB, '10', {
    code: 'F-2612',
    expiresAt: daysFromNow(400),
  });

  await signInAs(page, api);
  await page.goto('/orders');
  await page.goto(`/orders/${orderId}`);
  await page.getByRole('button', { name: 'Ship', exact: true }).click();
  const ship = page.getByRole('dialog');

  await expect(ship.getByRole('combobox', { name: /Ship from/ })).toHaveText(
    'Main warehouse · whole site',
  );
  // The print's 338, from the one read; never the 348 that can ship.
  await expect(ship.getByLabel('Ship E2E-FOCUS')).toHaveValue('338.0000');
  await expect(ship.getByLabel('Ship E2E-BOX-S')).toHaveValue('6.0000');
  const more = ship.getByText(
    saidOn('en', 'orders.ship.morePrinted', {
      number: 1,
      printed: '338',
      more: '10',
    }),
  );
  await expect(more).toBeVisible();
  // Plain, not amber: nothing is wrong.
  await expect(
    ship.getByRole('alert').filter({ hasText: /more can ship now/ }),
  ).toHaveCount(0);

  await ship.getByRole('button', { name: 'Ship', exact: true }).click();
  await expect(ship).toBeHidden();
  await expect(page.getByRole('tab', { name: /Shipments/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(await shippedLots(api, orderId)).toEqual([
    ['E2E-BOX-S', '', '6.0000'],
    ['E2E-FOCUS', 'F-2609', '200.0000'],
    ['E2E-FOCUS', 'F-2611', '138.0000'],
  ]);
});

test('Ship with fewer typed than the print says so at its line, Choose lots opens with the lots for that quantity, and they ship', async ({
  page,
  freshOrg,
}) => {
  const api = freshOrg.api;
  const { orderId, site } = await demoSale(api);
  await created(
    await api.post(`/v1/orders/${orderId}/pick-lists`, {
      data: { fromLocationId: site.id },
    }),
  );

  await signInAs(page, api);
  await page.goto('/orders');
  await page.goto(`/orders/${orderId}`);
  await page.getByRole('button', { name: 'Ship', exact: true }).click();
  const ship = page.getByRole('dialog');
  const quantity = ship.getByLabel('Ship E2E-FOCUS');
  await expect(quantity).toHaveValue('338.0000');

  // Fewer picked than the paper: said before Ship, at the line.
  await quantity.fill('300');
  const otherQuantity = saidOn('en', 'orders.ship.otherThanPrinted', {
    number: 1,
    printed: '338',
  });
  await expect(
    ship.getByRole('alert').filter({ hasText: otherQuantity }),
  ).toBeVisible();
  await expect(quantity).toHaveAccessibleDescription(otherQuantity);
  // The printed lots no longer shown: the line asks for its own (review 3).
  await expect(ship).toContainText('Choose lots for 300.');

  // Its Choose lots is the next stop from the field.
  await quantity.press('Tab');
  const choose = ship.getByRole('button', { name: 'Choose lots' });
  await expect(choose).toBeFocused();
  await choose.click();
  // The lots the plan takes for 300, earliest expiry first.
  await expect(ship.getByLabel('Ship from lot F-2609')).toHaveValue('200.0000');
  await expect(ship.getByLabel('Ship from lot F-2611')).toHaveValue('100.0000');
  await ship.getByRole('button', { name: 'Use these lots' }).click();
  await expect(
    ship.getByRole('alert').filter({ hasText: otherQuantity }),
  ).toHaveCount(0);

  await ship.getByRole('button', { name: 'Ship', exact: true }).click();
  await expect(ship).toBeHidden();
  expect(await shippedLots(api, orderId)).toEqual([
    ['E2E-BOX-S', '', '6.0000'],
    ['E2E-FOCUS', 'F-2609', '200.0000'],
    ['E2E-FOCUS', 'F-2611', '100.0000'],
  ]);
});

test('a picking note typed on the order’s form is saved with it and shown on its page', async ({
  page,
  freshOrg,
}) => {
  const { orderId } = await demoSale(freshOrg.api);
  await signInAs(page, freshOrg.api);
  await page.goto('/orders');
  await page.goto(`/orders/${orderId}`);

  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const form = page.getByRole('dialog');
  await form
    .getByRole('textbox', { name: saidOn('en', 'orders.pickingNote') })
    .fill('Full cases only. Leave at the side door.');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(form).toBeHidden();

  await expect(
    page.getByText('Full cases only. Leave at the side door.'),
  ).toBeVisible();
  await expect(
    page.getByText(saidOn('en', 'orders.pickingNote'), { exact: true }),
  ).toBeVisible();

  // In Ship too, for whoever picks it.
  await page.getByRole('button', { name: 'Ship', exact: true }).click();
  await expect(
    page
      .getByRole('dialog')
      .getByRole('note')
      .filter({ hasText: 'Full cases only. Leave at the side door.' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goBack();
  await expect(page).toHaveURL(/\/orders(\?.*)?$/);
});

test('with Ship needs a pick list turned on, Ship opens with Print pick list as its main button and Ship off, printing turns Ship on, and Ship lands on the Shipments tab', async ({
  page,
  freshOrg,
}) => {
  const api = freshOrg.api;
  const { orderId } = await demoSale(api);
  await signInAs(page, api);

  // Organization › Stock: switched on and saved, where the page stays.
  await page.goto('/settings/organization?tab=stock');
  await page
    .getByRole('switch', {
      name: saidOn('en', 'settings.org.shipping.needsPickList'),
    })
    .click();
  await page
    .getByRole('button', { name: saidOn('en', 'settings.org.shipping.save') })
    .click();
  await expect(
    page.getByText(saidOn('en', 'settings.org.shipping.saved')),
  ).toBeVisible();

  await page.goto('/orders');
  await page.goto(`/orders/${orderId}`);
  const open = page.getByRole('button', { name: 'Ship', exact: true });
  await open.click();
  const ship = page.getByRole('dialog');
  const first = ship.getByRole('note').filter({
    hasText: saidOn('en', 'orders.ship.printFirst', {
      place: 'Main warehouse',
    }),
  });
  await expect(first).toBeVisible();
  const print = ship.getByRole('button', {
    name: saidOn('en', 'orders.pickList.printFromShip'),
  });
  await expect(print).toBeFocused();
  const send = ship.getByRole('button', { name: 'Ship', exact: true });
  await expect(send).toBeDisabled();

  // Escape: the page, focus back on Ship.
  await page.keyboard.press('Escape');
  await expect(ship).toBeHidden();
  await expect(open).toBeFocused();
  await open.click();
  await expect(print).toBeFocused();

  // Printed from the dialog: it follows the new list, and Ship is on.
  const tab = page.waitForEvent('popup');
  await print.click();
  await (await tab).close();
  await expect(first).toHaveCount(0);
  await expect(ship.getByLabel('Ship E2E-FOCUS')).toHaveValue('338.0000');
  await expect(send).toBeEnabled();

  // Picked by, which the switch asks of a list followed (R16).
  await ship
    .getByRole('textbox', { name: nameField('pickedBy') })
    .fill('Sam Wu');
  await send.click();
  await expect(ship).toBeHidden();
  await expect(page.getByRole('tab', { name: /Shipments/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(await shippedLots(api, orderId)).toEqual([
    ['E2E-BOX-S', '', '6.0000'],
    ['E2E-FOCUS', 'F-2609', '200.0000'],
    ['E2E-FOCUS', 'F-2611', '138.0000'],
  ]);
});

test('with Ship needs a pick list turned on, a line not on the list is named in amber, and clearing it ships the other', async ({
  page,
  freshOrg,
}) => {
  const api = freshOrg.api;
  const { orderId, site } = await demoSale(api);
  const switched = await api.patch('/v1/organization', {
    data: { shipNeedsPickList: true },
  });
  expect(switched.ok(), await switched.text()).toBeTruthy();
  await created(
    await api.post(`/v1/orders/${orderId}/pick-lists`, {
      data: { fromLocationId: site.id },
    }),
  );
  // Two of the six boxes ship as printed: the rest is off Print 1.
  const order = (await (await api.get(`/v1/orders/${orderId}`)).json()) as {
    lines: { id: string; sku: string }[];
  };
  const boxes = order.lines.find((line) => line.sku === 'E2E-BOX-S')!;
  // Fewer than printed: a difference, which needs its reason (R15).
  await created(
    await api.post(`/v1/orders/${orderId}/shipments`, {
      data: {
        fromLocationId: site.id,
        lines: [{ lineId: boxes.id, quantity: '2' }],
        differsReason: 'Two boxes now, the rest with the bottles.',
        pickedBy: 'Sam Wu',
      },
    }),
  );

  await signInAs(page, api);
  await page.goto('/orders');
  await page.goto(`/orders/${orderId}`);
  await page.getByRole('button', { name: 'Ship', exact: true }).click();
  const ship = page.getByRole('dialog');

  const offList = ship.getByRole('alert').filter({
    hasText: saidOn('en', 'orders.ship.notOnList', {
      item: 'Shipping box, small',
      number: 1,
    }),
  });
  await expect(offList).toBeVisible();
  const send = ship.getByRole('button', { name: 'Ship', exact: true });
  await expect(send).toBeDisabled();

  // Cleared, the other line ships on the list it is on.
  await ship.getByLabel('Ship E2E-BOX-S').fill('');
  await expect(offList).toHaveCount(0);
  await expect(send).toBeEnabled();
  await ship
    .getByRole('textbox', { name: nameField('pickedBy') })
    .fill('Sam Wu');
  await send.click();
  await expect(ship).toBeHidden();
  await expect(page.getByRole('tab', { name: /Shipments/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  // The newest shipment first, then the boxes sent before.
  expect(await shippedLots(api, orderId)).toEqual([
    ['E2E-FOCUS', 'F-2609', '200.0000'],
    ['E2E-FOCUS', 'F-2611', '138.0000'],
    ['E2E-BOX-S', '', '2.0000'],
  ]);
});

test('a lot swapped by hand asks why it differs, and Ship lands on the Shipments tab reading Differs from Print 1 with its difference and its reason, the link opening the list', async ({
  page,
  freshOrg,
}) => {
  const api = freshOrg.api;
  const { orderId, focus, site, shelfB } = await demoSale(api);
  // Printed: F-2609, 200 on Shelf 1-A, F-2611, 138 on Shelf 1-B. Then 10
  // of F-2612 arrive on Shelf 1-B, on no paper.
  await created(
    await api.post(`/v1/orders/${orderId}/pick-lists`, {
      data: { fromLocationId: site.id },
    }),
  );
  await receive(api, focus, shelfB, '10', {
    code: 'F-2612',
    expiresAt: daysFromNow(400),
  });

  await signInAs(page, api);
  await page.goto('/orders');
  await page.goto(`/orders/${orderId}`);
  await page.getByRole('button', { name: 'Ship', exact: true }).click();
  const ship = page.getByRole('dialog');
  await expect(ship.getByLabel('Ship E2E-FOCUS')).toHaveValue('338.0000');
  const why = ship.getByRole('textbox', {
    name: saidOn('en', 'orders.ship.whyDiffers', { number: 1 }),
  });
  await expect(why).toHaveCount(0);

  // Ten of F-2609 had crushed caps: ten of F-2612 go in their place.
  await ship.getByRole('button', { name: 'Choose lots' }).click();
  await ship.getByLabel('Ship from lot F-2609').fill('190');
  await ship.getByLabel('Ship from lot F-2612').fill('10');
  await ship.getByRole('button', { name: 'Use these lots' }).click();
  await expect(why).toBeVisible();
  await why.fill('10 bottles of F-2609 had crushed caps.');

  await ship.getByRole('button', { name: 'Ship', exact: true }).click();
  await expect(ship).toBeHidden();
  await expect(page.getByRole('tab', { name: /Shipments/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const differs = page.getByRole('link', {
    name: saidOn('en', 'orders.shipments.differsFromPrint', { number: 1 }),
  });
  await expect(differs).toBeVisible();
  await expect(
    page.getByText(
      saidOn('en', 'orders.shipments.shippedBy', { name: '§' }).split('§')[0],
    ),
  ).toBeVisible();
  const block = page.getByRole('alert').filter({
    hasText: saidOn('en', 'orders.shipments.differsWhy', {
      reason: '10 bottles of F-2609 had crushed caps.',
    }),
  });
  await expect(block).toContainText(
    saidOn('en', 'orders.shipments.difference', {
      what: 'F-2609',
      place: 'Shelf 1-A',
      kind: 'both',
      shipped: '190',
      printed: '200',
    }),
  );
  await expect(block).toContainText(
    saidOn('en', 'orders.shipments.difference', {
      what: 'F-2612',
      place: 'Shelf 1-B',
      kind: 'notOnList',
      shipped: '10',
      printed: '',
    }),
  );

  // The link opens the stored list, in a new tab.
  const opened = page.waitForEvent('popup');
  const asked = pdfAsked(page);
  await differs.click();
  await (await opened).close();
  const pdf = await page.request.get((await asked).url());
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()['content-type']).toContain('application/pdf');
});

test('an order shipped as printed reads As Print 1 on the Shipments tab, and asks no reason', async ({
  page,
  freshOrg,
}) => {
  const api = freshOrg.api;
  const { orderId, site } = await demoSale(api);
  await created(
    await api.post(`/v1/orders/${orderId}/pick-lists`, {
      data: { fromLocationId: site.id },
    }),
  );

  await signInAs(page, api);
  await page.goto('/orders');
  await page.goto(`/orders/${orderId}`);
  await page.getByRole('button', { name: 'Ship', exact: true }).click();
  const ship = page.getByRole('dialog');
  await expect(ship.getByLabel('Ship E2E-FOCUS')).toHaveValue('338.0000');
  await expect(
    ship.getByRole('textbox', {
      name: saidOn('en', 'orders.ship.whyDiffers', { number: 1 }),
    }),
  ).toHaveCount(0);

  await ship.getByRole('button', { name: 'Ship', exact: true }).click();
  await expect(ship).toBeHidden();
  await expect(
    page.getByRole('link', {
      name: saidOn('en', 'orders.shipments.asPrint', { number: 1 }),
    }),
  ).toBeVisible();
  // No amber block: nothing differed.
  await expect(
    page.getByRole('alert').filter({
      hasText: saidOn('en', 'orders.shipments.differsFromPrint', {
        number: 1,
      }),
    }),
  ).toHaveCount(0);
});

test('the amber line for a lot short on its shelf links to its movements there since the print, in a new tab, and what was typed stays', async ({
  page,
  freshOrg,
}) => {
  const api = freshOrg.api;
  const { orderId, focus, site, shelfA, f2609 } = await demoSale(api);
  await created(
    await api.post(`/v1/orders/${orderId}/pick-lists`, {
      data: { fromLocationId: site.id },
    }),
  );
  const overflow = await createLocation(api, { name: 'Overflow' });
  await moveLot(api, focus, f2609, shelfA, overflow, '10');

  await signInAs(page, api);
  await page.goto('/orders');
  await page.goto(`/orders/${orderId}`);
  await page.getByRole('button', { name: 'Ship', exact: true }).click();
  const ship = page.getByRole('dialog');
  await ship.getByLabel('Carrier').fill('Canada Post');

  const moved = ship.getByRole('link', {
    name: saidOn('en', 'orders.ship.seeWhatMoved'),
  });
  await expect(moved).toHaveAttribute('target', '_blank');
  const opened = page.waitForEvent('popup');
  await moved.click();
  const tab = await opened;
  const to = new URL(tab.url());
  expect(to.pathname).toBe('/movements');
  expect(to.searchParams.get('lotId')).toBe(f2609);
  expect(to.searchParams.get('locationId')).toBe(shelfA.id);
  expect(to.searchParams.get('from')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await expect(tab.getByText('Overflow').first()).toBeVisible();
  await tab.close();

  await expect(ship.getByLabel('Carrier')).toHaveValue('Canada Post');
});

/** Ship opened on the order's page, its dialog. */
async function openShip(page: Page, orderId: string) {
  await page.goto('/orders');
  await page.goto(`/orders/${orderId}`);
  await page.getByRole('button', { name: 'Ship', exact: true }).click();
  const ship = page.getByRole('dialog');
  await expect(ship.getByLabel('Ship E2E-FOCUS')).toHaveValue('338.0000');
  return ship;
}

test('names typed at Ship read on the Shipments tab, and a name changed in Edit shipment details reads changed there', async ({
  page,
  freshOrg,
}) => {
  const api = freshOrg.api;
  const { orderId, site } = await demoSale(api);
  await created(
    await api.post(`/v1/orders/${orderId}/pick-lists`, {
      data: { fromLocationId: site.id },
    }),
  );
  await signInAs(page, api);
  const ship = await openShip(page, orderId);

  await expect(
    ship.getByRole('heading', {
      name: saidOn('en', 'orders.signedNames.heading'),
    }),
  ).toBeVisible();
  // Both may be empty with the switches off, and neither is filled in.
  const picked = ship.getByRole('textbox', {
    name: nameField('pickedBy', true),
  });
  await expect(picked).toHaveValue('');
  await picked.fill('Sam Wu');
  await ship
    .getByRole('textbox', { name: nameField('checkedBy', true) })
    .fill('Dana Lee');
  await ship.getByRole('button', { name: 'Ship', exact: true }).click();
  await expect(ship).toBeHidden();

  await expect(
    page.getByText(
      saidOn('en', 'orders.shipments.pickedBy', { name: 'Sam Wu' }),
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      saidOn('en', 'orders.shipments.checkedBy', { name: 'Dana Lee' }),
    ),
  ).toBeVisible();

  // Corrected in Edit shipment details: Sam Wu was Sam Wong.
  await page
    .getByRole('button', {
      name: saidOn('en', 'orders.shipments.editDetails'),
    })
    .click();
  const details = page.getByRole('dialog', {
    name: saidOn('en', 'orders.shipmentDetails.title'),
  });
  const again = details.getByRole('textbox', {
    name: nameField('pickedBy', true),
  });
  await expect(again).toHaveValue('Sam Wu');
  await again.fill('Sam Wong');
  await details
    .getByRole('button', { name: saidOn('en', 'common.save') })
    .click();
  await expect(details).toBeHidden();
  await expect(
    page.getByText(
      saidOn('en', 'orders.shipments.pickedBy', { name: 'Sam Wong' }),
    ),
  ).toBeVisible();
});

test('with Ship needs a pick list on, an empty Picked by is refused at its field and the dialog stays, and typed it ships', async ({
  page,
  freshOrg,
}) => {
  const api = freshOrg.api;
  const { orderId, site } = await demoSale(api);
  const switched = await api.patch('/v1/organization', {
    data: { shipNeedsPickList: true },
  });
  expect(switched.ok(), await switched.text()).toBeTruthy();
  await created(
    await api.post(`/v1/orders/${orderId}/pick-lists`, {
      data: { fromLocationId: site.id },
    }),
  );
  await signInAs(page, api);
  const ship = await openShip(page, orderId);

  // Required: no "(optional)" beside it.
  const picked = ship.getByRole('textbox', {
    name: nameField('pickedBy'),
    exact: true,
  });
  await expect(picked).toHaveValue('');
  const send = ship.getByRole('button', { name: 'Ship', exact: true });
  await send.click();

  await expect(picked).toHaveAttribute('aria-invalid', 'true');
  await expect(picked).toBeFocused();
  await expect(picked).toHaveAccessibleDescription(
    saidBy('en', 'orders.ship.pickedByNeeded'),
  );
  await expect(ship).toBeVisible();
  expect(await shippedLots(api, orderId)).toEqual([]);

  await picked.fill('Sam Wu');
  await send.click();
  await expect(ship).toBeHidden();
  await expect(
    page.getByText(
      saidOn('en', 'orders.shipments.pickedBy', { name: 'Sam Wu' }),
    ),
  ).toBeVisible();
});

test('with a second person’s check on too, the same name twice is refused at Checked by, and a second name ships', async ({
  page,
  freshOrg,
}) => {
  const api = freshOrg.api;
  const { orderId, site } = await demoSale(api);
  const switched = await api.patch('/v1/organization', {
    data: { shipNeedsPickList: true, shipNeedsSecondCheck: true },
  });
  expect(switched.ok(), await switched.text()).toBeTruthy();
  await created(
    await api.post(`/v1/orders/${orderId}/pick-lists`, {
      data: { fromLocationId: site.id },
    }),
  );
  await signInAs(page, api);
  const ship = await openShip(page, orderId);

  await ship
    .getByRole('textbox', { name: nameField('pickedBy'), exact: true })
    .fill('Dana Lee');
  const checked = ship.getByRole('textbox', {
    name: nameField('checkedBy'),
    exact: true,
  });
  await checked.fill(' dana LEE ');
  const send = ship.getByRole('button', { name: 'Ship', exact: true });
  await send.click();

  await expect(checked).toHaveAttribute('aria-invalid', 'true');
  await expect(checked).toBeFocused();
  await expect(checked).toHaveAccessibleDescription(
    saidBy('en', 'orders.ship.checkedBySamePerson'),
  );
  await expect(ship).toBeVisible();

  await checked.fill('Sam Wu');
  await send.click();
  await expect(ship).toBeHidden();
  await expect(
    page.getByText(
      saidOn('en', 'orders.shipments.checkedBy', { name: 'Sam Wu' }),
    ),
  ).toBeVisible();
});
