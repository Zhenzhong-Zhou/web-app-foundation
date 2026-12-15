import type { APIRequestContext } from '@playwright/test';

import { expect, test } from './fixtures';
import {
  created,
  createLocation,
  createPartner,
  createProduct,
  daysFromNow,
  signInAs,
} from './support/api';
import { folded, inGroup, listed } from './support/partner-picker';

/**
 * The flow with the most moving parts, driven through the browser: a
 * licensed recipe, a lot-tracked component, a run planned, released with its
 * lots previewed, output recorded into a batch, and closed over plan.
 *
 * Seeded through the API and acted on through the UI. The seeding is the
 * part other suites already cover; what only a browser can check is that the
 * dialogs send what the server expects and render what it sends back — the
 * earliest-expiry preview, the batch picker, the variance on close.
 *
 * freshOrg, because the run list and the lot preview both count rows.
 */

/** The recipe, its shelf and Blending, for a test that plans its own run. */
async function seedRecipe(api: APIRequestContext) {
  const { licence } = await created<{ licence: { id: string } }>(
    await api.post('/v1/product-licences', {
      data: { number: '80099999', authority: 'Health Canada' },
    }),
  );

  const { location: site } = await created<{ location: { id: string } }>(
    await api.post('/v1/locations', {
      data: { type: 'site', name: 'E2E Plant' },
    }),
  );

  for (const [name, code] of [
    ['E2E Shelf', 'E2E-SHELF'],
    ['E2E Blending', 'E2E-BLEND'],
  ]) {
    await created(
      await api.post('/v1/locations', {
        data: { type: 'bin', name, code, parentId: site.id },
      }),
    );
  }

  const locations = (await (await api.get('/v1/locations')).json()) as {
    id: string;
    name: string;
  }[];
  const shelf = locations.find((row) => row.name === 'E2E Shelf');
  const blending = locations.find((row) => row.name === 'E2E Blending');
  if (!shelf || !blending) throw new Error('The places were not created');

  const variantOf = async (sku: string, type: string, unit: string) =>
    (
      await created<{ product: { variants: { id: string }[] } }>(
        await api.post('/v1/products', {
          data: {
            type,
            name: sku,
            variant: { sku, unitOfMeasure: unit, tracksLots: true },
          },
        }),
      )
    ).product.variants[0].id;

  const output = await variantOf('E2E-FOCUS', 'good', 'each');
  const blend = await variantOf('E2E-BLEND-MIX', 'material', 'kg');

  // Two lots on the shelf, so the preview has a choice to make: the one
  // expiring sooner must be picked first (ADR-039). EARLY-LOT's day is kept,
  // so a test checks the day set, not one computed again (#908).
  const earlyExpires = daysFromNow(100);
  for (const [code, expiresAt] of [
    ['LATE-LOT', daysFromNow(400)],
    ['EARLY-LOT', earlyExpires],
  ] as const) {
    await created(
      await api.post('/v1/stock/movements', {
        data: {
          variantId: blend,
          toLocationId: shelf.id,
          quantity: '20',
          reason: 'receipt',
          lot: { code, expiresAt },
        },
      }),
    );
  }

  const { bom } = await created<{ bom: { id: string } }>(
    await api.post('/v1/boms', {
      data: {
        outputVariantId: output,
        outputQuantity: '1000',
        licenceId: licence.id,
        lines: [{ componentVariantId: blend, quantity: '30' }],
      },
    }),
  );

  const promoted = await api.post(`/v1/boms/${bom.id}/promote`);
  expect(promoted.ok(), await promoted.text()).toBeTruthy();

  return {
    shelf: shelf.id,
    blending: blending.id,
    output,
    blend,
    bomId: bom.id,
    earlyExpires,
  };
}

test('plans, releases by lot, records output and closes a run', async ({
  page,
  freshOrg,
}) => {
  await seedRecipe(freshOrg.api);
  await signInAs(page, freshOrg.api);

  // --- Plan -----------------------------------------------------------------
  await page.goto('/production');
  await page.getByRole('button', { name: 'Plan a run' }).click();

  const plan = page.getByRole('dialog');
  await plan.getByLabel('Making').fill('E2E-FOCUS');
  await page.getByRole('option', { name: /E2E-FOCUS/ }).click();
  await plan.getByLabel('Quantity to make').fill('1000');
  // What it uses comes once typing pauses, drawn above Made at: opened
  // before it came, the list moved under the click (#750).
  await expect(plan.getByRole('region', { name: 'Uses' })).toHaveAttribute(
    'aria-busy',
    'false',
  );
  await plan.getByLabel('Made at').click();
  // Only a place that can hold stock, each as its path (ADR-024, #666).
  await expect(
    page.getByRole('option', { name: 'E2E Plant', exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('option', { name: 'E2E Plant › E2E Blending (E2E-BLEND)' })
    .click();
  // Chosen, not only clicked: a field arriving above it once moved the
  // list under the click, which chose nothing and left it open (#750).
  await expect(plan.getByRole('combobox', { name: 'Made at' })).toContainText(
    'E2E Blending',
  );
  await plan.getByLabel('Reference').fill('E2E-RUN-1');

  // The recipe comes after the item, and Plan run waits for it: pressed
  // before it came, the run was planned without one (#290).
  await expect(plan.getByRole('combobox', { name: 'Recipe' })).toContainText(
    'v1 (current)',
  );

  /**
   * Read the response rather than trusting the list to show it. Two things
   * can make the row fail to appear, and they need different fixes: the
   * server refused the plan, or it accepted it but dropped the reference.
   * The second is what a stale server does — validation strips a property
   * it does not know rather than refusing it, so an old process still
   * listening on the e2e port saves the run without one.
   */
  const [planned] = await Promise.all([
    page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname.endsWith('/v1/production-orders'),
    ),
    plan.getByRole('button', { name: 'Plan run' }).click(),
  ]);

  expect(planned.ok(), await planned.text()).toBeTruthy();

  const { productionOrder: run } = (await planned.json()) as {
    productionOrder: {
      id: string;
      reference: string | null;
      bomId: string | null;
    };
  };

  // The plan dialog shows the active recipe; the run must carry it.
  expect(run.bomId, 'The run was planned without its recipe').not.toBeNull();

  expect(
    run.reference,
    'The server saved the run without its reference: either create() does ' +
      'not write it, or an older server is still running on port 3100 and ' +
      'being reused.',
  ).toBe('E2E-RUN-1');

  await expect(plan).toBeHidden();

  // The list shows it by reference, then opening it lands on its page.
  const row = page.getByRole('row', { name: /E2E-RUN-1/ });
  await expect(row).toBeVisible();
  await row.getByRole('link', { name: 'Open' }).click();
  await expect(page).toHaveURL(new RegExp(`/production/${run.id}$`));

  // Titled by its reference, not by '1000.0000 planned'.
  await expect(page.getByRole('heading', { name: 'E2E-RUN-1' })).toBeVisible();

  // --- Release, with the lot preview ----------------------------------------
  await page.getByRole('button', { name: 'Release' }).click();

  const release = page.getByRole('dialog');
  await release.getByLabel('Pick components from').click();
  await expect(
    page.getByRole('option', { name: 'E2E Plant', exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('option', { name: 'E2E Plant › E2E Shelf (E2E-SHELF)' })
    .click();

  /**
   * The preview is the point: 30 kg needed, 20 in each lot, so earliest
   * expiry first takes all of EARLY-LOT and 10 of LATE-LOT. Seeing it here
   * means the dialog asked for the plan and rendered what came back.
   */
  await expect(release).toContainText('E2E-BLEND-MIX');
  // Each lot's quantity as the page writes quantities (#160).
  await expect(release).toContainText(/EARLY-LOT \(expires [^)]+\): 20/);
  await expect(release).toContainText(/LATE-LOT \(expires [^)]+\): 10/);

  await release.getByRole('button', { name: 'Release' }).click();
  await expect(release).toBeHidden();

  // The run page names the lots that went in — the recall trail.
  await expect(page.getByRole('row', { name: /E2E-BLEND-MIX/ })).toContainText(
    'EARLY-LOT',
  );

  // --- Output into a new batch ----------------------------------------------
  await page.getByRole('button', { name: 'Record output' }).click();

  const output = page.getByRole('dialog');
  await output.getByLabel('Finished this time').fill('980');
  await output.getByLabel('Batch number').fill('E2E-BATCH-1');
  await output.getByRole('button', { name: 'Record' }).click();
  await expect(output).toBeHidden();

  // A second recording offers the batch by its code, not its id.
  await page.getByRole('button', { name: 'Record output' }).click();
  await page.getByRole('dialog').getByLabel('Batch number').click();
  await expect(page.getByRole('option', { name: /E2E-BATCH-1/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Cancel' })
    .click();

  // --- Close, over plan -----------------------------------------------------
  await page.getByRole('button', { name: 'Close run' }).click();

  const close = page.getByRole('dialog');
  await close
    .getByRole('row', { name: /E2E-BLEND-MIX/ })
    .getByRole('textbox')
    .fill('34');
  await close.getByRole('button', { name: 'Close run' }).click();
  await expect(close).toBeHidden();

  // 34 against 30 is over the threshold, so it is said once, here.
  await expect(page.getByText(/One component was well off plan/)).toBeVisible();
  await expect(
    page
      .getByRole('table', { name: 'Components' })
      .getByRole('row', { name: /E2E-BLEND-MIX/ }),
  ).toContainText('used');
});

/**
 * The last row of ADR-097's interaction table: at Release, Choose lots is
 * the one table Ship draws too (#282), where an expired lot is listed so it
 * is seen, takes no quantity, and the line under the table says why and
 * what to do (R3). Back as today: Use earliest expiry closes the table.
 */
test('Choose lots at release lists an expired lot taking no quantity, the line under the table saying why', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedRecipe(freshOrg.api);
  await created(
    await freshOrg.api.post('/v1/stock/movements', {
      data: {
        variantId: seeded.blend,
        toLocationId: seeded.shelf,
        quantity: '5',
        reason: 'receipt',
        lot: { code: 'OLD-LOT', expiresAt: daysFromNow(-35) },
      },
    }),
  );
  const { productionOrder: run } = await created<{
    productionOrder: { id: string };
  }>(
    await freshOrg.api.post('/v1/production-orders', {
      data: {
        outputVariantId: seeded.output,
        bomId: seeded.bomId,
        locationId: seeded.blending,
        quantityPlanned: '1000',
      },
    }),
  );
  await signInAs(page, freshOrg.api);
  await page.goto(`/production/${run.id}`);

  await page.getByRole('button', { name: 'Release' }).click();
  const release = page.getByRole('dialog');
  await release.getByLabel('Pick components from').click();
  await page
    .getByRole('option', { name: 'E2E Plant › E2E Shelf (E2E-SHELF)' })
    .click();
  // The automatic pick takes the good lots, the expired one left out.
  await expect(release).toContainText(/EARLY-LOT \(expires [^)]+\): 20/);
  await expect(release).not.toContainText('OLD-LOT');

  await release.getByRole('button', { name: 'Choose lots' }).click();

  const expired = release.getByRole('row', { name: /OLD-LOT/ });
  await expect(expired).toContainText(/Expired \d+ days ago/);
  await expect(expired.getByRole('link', { name: 'OLD-LOT' })).toHaveAttribute(
    'href',
    /\/lots\//,
  );
  await expect(release.getByLabel('Use from lot OLD-LOT')).toHaveCount(0);
  await expect(release.getByLabel('Use from lot EARLY-LOT')).toHaveValue(
    '20.0000',
  );
  await expect(
    release.getByRole('alert').filter({ hasText: 'OLD-LOT' }),
  ).toHaveText(
    'OLD-LOT has expired, so it cannot ship or go into a run. Write it off on Inventory with Correct the count, or send it back to its supplier.',
  );

  // Back as today: the automatic pick again, the table gone.
  await release.getByRole('button', { name: 'Use earliest expiry' }).click();
  await expect(release.getByRole('table')).toHaveCount(0);
  await expect(
    release.getByRole('button', { name: 'Choose lots' }),
  ).toBeVisible();
});

/**
 * A new batch expires no later than the lots it is made from (ADR-032
 * amended, #331): Record output opens with Expires filled by the run's
 * earliest lot, says which, and a later day is refused at the field.
 */
test('Record output fills Expires with the day of the run’s earliest lot and refuses a later one at its field', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedRecipe(freshOrg.api);
  const { productionOrder: run } = await created<{
    productionOrder: { id: string };
  }>(
    await freshOrg.api.post('/v1/production-orders', {
      data: {
        outputVariantId: seeded.output,
        bomId: seeded.bomId,
        locationId: seeded.blending,
        quantityPlanned: '1000',
      },
    }),
  );
  // EARLY-LOT and LATE-LOT go to Blending; EARLY-LOT is the earlier.
  await created(
    await freshOrg.api.post(`/v1/production-orders/${run.id}/release`, {
      data: { sourceLocationId: seeded.shelf },
    }),
  );
  await signInAs(page, freshOrg.api);
  await page.goto(`/production/${run.id}`);

  await page.getByRole('button', { name: 'Record output' }).click();
  const output = page.getByRole('dialog');
  const expires = output.getByLabel('Expires');
  await expect(expires).toHaveValue(seeded.earlyExpires);
  await expect(expires).toHaveAccessibleDescription(
    /^Lot EARLY-LOT expires on .+, so this batch can’t expire later\.$/,
  );

  await output.getByLabel('Finished this time').fill('980');
  await output.getByLabel('Batch number').fill('E2E-BATCH-1');
  await expires.fill(daysFromNow(101));
  await output.getByRole('button', { name: 'Record' }).click();

  await expect(expires).toHaveAccessibleDescription(
    /^Lot EARLY-LOT expires on .+, so a batch made from it can’t expire later\. Give a day on or before .+\.$/,
  );
  await expect(expires).toHaveAttribute('aria-invalid', 'true');
  await expect(expires).toBeFocused();

  await expires.fill(seeded.earlyExpires);
  await output.getByRole('button', { name: 'Record' }).click();
  await expect(output).toBeHidden();
});

/**
 * A run with no output recorded (#788): Close says so first and offers
 * Record output…; Close anyway finishes it, and the note after it says the
 * components' cost is a loss, not a yield to check (ADR-048).
 */
test('Close says a run has no output recorded, and Close anyway closes it as a loss', async ({
  page,
  freshOrg,
}) => {
  const seeded = await seedRecipe(freshOrg.api);
  const { productionOrder: run } = await created<{
    productionOrder: { id: string };
  }>(
    await freshOrg.api.post('/v1/production-orders', {
      data: {
        outputVariantId: seeded.output,
        bomId: seeded.bomId,
        locationId: seeded.blending,
        quantityPlanned: '1000',
      },
    }),
  );
  await created(
    await freshOrg.api.post(`/v1/production-orders/${run.id}/release`, {
      data: { sourceLocationId: seeded.shelf },
    }),
  );
  await signInAs(page, freshOrg.api);
  await page.goto(`/production/${run.id}`);

  await page.getByRole('button', { name: 'Close run' }).click();
  const close = page.getByRole('dialog', { name: 'Close this run' });
  await expect(close).toContainText('No output is recorded for this run.');

  await close.getByRole('button', { name: 'Close anyway' }).click();
  await expect(close).toBeHidden();

  await expect(page.getByText(/closed with no output recorded/)).toBeVisible();
  await expect(page.getByText(/yield/)).toBeHidden();
  await expect(page.getByText(/^Finished\./)).toBeVisible();
});

/**
 * Plan a run's Making lists what has a promoted recipe first, then the
 * rest under No recipe yet, still to be chosen; and the Production list
 * names each run's item, so a run planned with no reference is told
 * apart (#783).
 */
test('Plan a run lists what has a recipe first, and the Production list names the item of a run planned with no reference', async ({
  page,
  freshOrg,
}) => {
  await seedRecipe(freshOrg.api);
  // A blend made in house, with no recipe yet: a material, still offered.
  await created(
    await freshOrg.api.post('/v1/products', {
      data: {
        type: 'material',
        name: 'E2E Night blend',
        variant: { sku: 'E2E-NIGHT', unitOfMeasure: 'kg' },
      },
    }),
  );
  await signInAs(page, freshOrg.api);

  await page.goto('/production');
  await page.getByRole('button', { name: 'Plan a run' }).click();
  const plan = page.getByRole('dialog', { name: 'Plan a run' });
  await plan.getByLabel('Making').click();

  const withRecipe = page.getByRole('group', { name: 'With a recipe' });
  const noRecipe = page.getByRole('group', { name: 'No recipe yet' });
  await expect(
    withRecipe.getByRole('option', { name: /E2E-FOCUS/ }),
  ).toBeVisible();
  await expect(
    noRecipe.getByRole('option', { name: /E2E-BLEND-MIX/ }),
  ).toBeVisible();
  await noRecipe.getByRole('option', { name: /E2E-NIGHT/ }).click();
  await expect(
    plan.getByText('No promoted recipe for this item.', { exact: false }),
  ).toBeVisible();

  await plan.getByLabel('Quantity to make').fill('40');
  await plan.getByLabel('Made at').click();
  await page
    .getByRole('option', { name: 'E2E Plant › E2E Blending (E2E-BLEND)' })
    .click();
  await expect(plan.getByRole('combobox', { name: 'Made at' })).toContainText(
    'E2E Blending',
  );
  await plan.getByRole('button', { name: 'Plan run' }).click();
  await expect(plan).toBeHidden();

  // The row says what is made, its reference a dash.
  const table = page.getByRole('table', { name: 'Production' });
  const row = table.getByRole('row', { name: /E2E Night blend/ });
  await expect(row).toBeVisible();
  await expect(row.getByRole('cell').first()).toHaveText(
    'E2E Night blendE2E-NIGHT',
  );
  await expect(row.getByRole('cell').nth(1)).toHaveText('—');

  // And it is found by the item's name.
  await page.getByRole('searchbox', { name: 'Search' }).fill('night');
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(row).toBeVisible();
});

/**
 * Plan a run's Contract manufacturer (ADR-026, amended for #818, R7; its
 * interaction table's row): We make it ourselves, then the suppliers, then
 * the rest folded. One supplier by its mark, and one by a run planned with
 * it alone, no order and no mark; a customer and one that is neither
 * folded.
 */
test('Plan a run › Open Contract manufacturer: We make it ourselves, then Suppliers, then Other partners; Cancel', async ({
  page,
  freshOrg,
}) => {
  await createPartner(freshOrg.api, {
    name: 'E2E Bottle Works',
    isSupplier: true,
  });
  const maker = await createPartner(freshOrg.api, {
    name: 'E2E Capsule Makers',
  });
  await createPartner(freshOrg.api, {
    name: 'E2E Corner Pharmacy',
    isCustomer: true,
  });
  await createPartner(freshOrg.api, { name: 'E2E Quiet Co' });
  const product = await createProduct(freshOrg.api, { sku: 'E2E-RUN-818' });
  const plant = await createLocation(freshOrg.api, { name: 'E2E Plant' });
  await created(
    await freshOrg.api.post('/v1/production-orders', {
      data: {
        outputVariantId: product.variantId,
        locationId: plant.id,
        partnerId: maker.id,
        quantityPlanned: '100',
      },
    }),
  );
  await signInAs(page, freshOrg.api);

  await page.goto('/production');
  await page.getByRole('button', { name: 'Plan a run' }).click();
  const plan = page.getByRole('dialog', { name: 'Plan a run' });
  const contract = plan.getByRole('combobox', {
    name: 'Contract manufacturer',
  });
  await expect(contract).toHaveValue('We make it ourselves');

  await contract.click();
  await expect(listed(page)).toHaveText([
    'We make it ourselves',
    'E2E Bottle Works',
    'E2E Capsule Makers',
    'Other partners (2)',
  ]);
  await expect(inGroup(page, 'Suppliers')).toHaveText([
    'E2E Bottle Works',
    'E2E Capsule Makers',
  ]);
  await expect(folded(page, 2)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);

  await plan.getByRole('button', { name: 'Cancel' }).click();
  await expect(plan).toBeHidden();
});
