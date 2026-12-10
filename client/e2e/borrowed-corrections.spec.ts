import { expect, test } from './fixtures';
import {
  created,
  createLocation,
  createPartner,
  daysFromNow,
  signInAs,
} from './support/api';
import { saidOn } from './support/said';

/**
 * A borrowed record's More (ADR-099, R7; S19a; the v5 board's part ③):
 * Edit…, Move the day…, Undo the last give-back naming what it undoes, and
 * Cancel record… greyed with its reason while something stands given back;
 * the undo asks why, the record reads again at its number with the undo in
 * History, and Cancel record… is offered. Then Move the day… and Cancel
 * record…, each asking why, the page reading again each time. freshOrg, as
 * the record and its parts are its own.
 */
test('a borrowed record’s More: the last give-back undone with why, the day moved, then the record cancelled with why (S19a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  const owner = await createPartner(api, { name: 'Pacific Labs' });
  const bench = await createLocation(api, { name: 'Lab bench' });
  const { borrowedRecord } = await created<{
    borrowedRecord: { id: string; number: string; lines: { id: string }[] };
  }>(
    await api.post('/v1/borrowed-records', {
      data: {
        partnerId: owner.id,
        purpose: 'to_use',
        giveBackBy: daysFromNow(10),
        lines: [
          {
            description: 'Moisture analyser, model MA-50',
            quantity: '2',
            locationId: bench.id,
          },
        ],
      },
    }),
  );
  const giveBack = await api.post(
    `/v1/borrowed-records/${borrowedRecord.id}/give-back`,
    {
      data: { lines: [{ lineId: borrowedRecord.lines[0]!.id, quantity: '1' }] },
    },
  );
  expect(giveBack.status()).toBe(204);

  await signInAs(page, api);
  await page.goto(`/borrowed-records/${borrowedRecord.id}`);
  const title = page.getByRole('heading', {
    level: 1,
    name: borrowedRecord.number,
  });
  await expect(title).toBeVisible();

  // More: the corrections, Cancel record… greyed with its reason.
  const more = page.getByRole('button', { name: 'More' });
  await more.click();
  const menu = page.getByRole('menu');
  await expect(
    menu.getByRole('menuitem', { name: 'Edit…', exact: true }),
  ).toBeVisible();
  await expect(
    menu.getByRole('menuitem', { name: 'Move the day…' }),
  ).toBeVisible();
  const cancel = menu.getByRole('menuitem', { name: /Cancel record…/ });
  await expect(cancel).toHaveAttribute('aria-disabled', 'true');
  await expect(cancel).toContainText(
    saidOn('en', 'loans.borrowed.cancel.unavailable', { given: 'yes' }),
  );
  const undo = menu.getByRole('menuitem', { name: /Undo the last give-back/ });
  await expect(undo).toContainText('1 of Moisture analyser, model MA-50');

  // Undo the last give-back asks why first.
  await undo.click();
  const undoing = page.getByRole('dialog', {
    name: `Undo the last give-back · ${borrowedRecord.number}`,
  });
  await undoing
    .getByRole('button', { name: 'Undo the last give-back' })
    .click();
  await expect(
    undoing.getByText(saidOn('en', 'loans.undo.reasonMissing')),
  ).toBeVisible();
  await undoing.getByRole('textbox', { name: 'Why' }).fill('It never left');
  await undoing
    .getByRole('button', { name: 'Undo the last give-back' })
    .click();
  await expect(undoing).toBeHidden();
  await expect(title).toBeFocused();
  const history = page.getByRole('region', { name: 'History' });
  await expect(history).toContainText(
    'Give-back undone, 1 of Moisture analyser, model MA-50: “It never left”',
  );

  // Move the day… with why: the page says it moved once.
  await more.click();
  await page.getByRole('menuitem', { name: 'Move the day…' }).click();
  const moving = page.getByRole('dialog', {
    name: `Move the day · ${borrowedRecord.number}`,
  });
  await moving.getByLabel(/New day to give back/).fill(daysFromNow(20));
  await moving
    .getByRole('textbox', { name: 'Why' })
    .fill('The test runs longer');
  await moving.getByRole('button', { name: 'Move the day' }).click();
  await expect(moving).toBeHidden();
  await expect(title).toBeFocused();
  await expect(
    page.getByText(saidOn('en', 'loans.list.moved', { times: 1 })),
  ).toBeVisible();

  // Nothing stands given back: Cancel record… is offered, and asks why.
  await more.click();
  await page.getByRole('menuitem', { name: 'Cancel record…' }).click();
  const cancelling = page.getByRole('dialog', {
    name: `Cancel ${borrowedRecord.number}?`,
  });
  await cancelling.getByRole('textbox', { name: 'Why' }).fill('Recorded twice');
  await cancelling.getByRole('button', { name: 'Cancel record' }).click();
  await expect(cancelling).toBeHidden();
  await expect(title).toBeFocused();
  await expect(history).toContainText('Cancelled: “Recorded twice”');
  await expect(page.getByRole('button', { name: 'Give back…' })).toBeHidden();
  await expect(more).toBeHidden();
});
