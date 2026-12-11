import { expect, test } from './fixtures';
import {
  created,
  createLocation,
  createPartner,
  createProduct,
  daysFromNow,
  signInAs,
} from './support/api';
import { saidOn } from './support/said';
import { receive } from './support/stock';

/**
 * Lend… from a lot's page through to Hand over (ADR-099, D7a, S18a; the
 * v5 board's parts ① and ②): the item filled in and the lot kept as asked
 * for, nothing moved at the raise; at Hand over that lot proposed first,
 * though another expires sooner, for as much as it holds, the rest from
 * the other lot with a grey line saying so. freshOrg, as the record's
 * figures are read from its own stock.
 */
test('a lot’s page, Lend…: the lot asked for, then Hand over proposes it first, the rest from another lot, and hands both over (S18a)', async ({
  page,
  freshOrg,
}) => {
  const { api } = freshOrg;
  await createPartner(api, { name: 'Pacific Labs' });
  const vitamin = await createProduct(api, {
    name: 'E2E Vitamin C',
    sku: 'E2E-VITC',
    tracksLots: true,
  });
  const main = await createLocation(api, { name: 'Main' });
  const asked = await receive(api, vitamin, main, '5', {
    code: 'VC-0402',
    expiresAt: daysFromNow(400),
  });
  await receive(api, vitamin, main, '20', {
    code: 'VC-0410',
    expiresAt: daysFromNow(200),
  });

  await signInAs(page, api);
  await page.goto(`/lots/${asked}`);
  await page.getByRole('button', { name: 'Lend…' }).click();

  const lend = page.getByRole('dialog', { name: 'Lend' });
  const askedFor = saidOn('en', 'loans.lend.askedLot', { lot: 'VC-0402' });
  await expect(lend.getByText(askedFor)).toBeVisible();
  await lend.getByRole('combobox', { name: 'Customer or supplier' }).click();
  await page.getByRole('option', { name: /Pacific Labs/ }).click();
  await lend.getByRole('combobox', { name: 'Why' }).click();
  await page.getByRole('option', { name: 'For a show' }).click();
  await lend.getByLabel(/^Expected back/).fill(daysFromNow(30));
  await lend.getByRole('textbox', { name: 'Quantity' }).fill('8');
  await lend.getByRole('button', { name: 'Raise', exact: true }).click();

  const title = page.getByRole('heading', { level: 1, name: /^LN-/ });
  await expect(title).toBeFocused();
  await expect(page.getByText(askedFor)).toBeVisible();
  const recordId = page.url().split('/').pop()!;

  await page.getByRole('button', { name: 'Hand over…' }).click();
  const handOver = page.getByRole('dialog', { name: /^Hand over · LN-/ });
  const rows = handOver.getByRole('row');
  await expect(rows.nth(1)).toContainText(
    `VC-0402 ${saidOn('en', 'loans.handOver.asked')}`,
  );
  await expect(rows.nth(1).getByRole('cell').last()).toHaveText('5');
  await expect(rows.nth(2)).toContainText('VC-0410');
  await expect(rows.nth(2).getByRole('cell').last()).toHaveText('3');
  await expect(
    handOver.getByText(
      saidOn('en', 'loans.handOver.askedShort', {
        lot: 'VC-0402',
        site: 'Main',
        held: '5',
        rest: '3',
      }),
    ),
  ).toBeVisible();

  await handOver.getByRole('button', { name: 'Hand over' }).click();
  await expect(handOver).toBeHidden();
  await expect(title).toBeFocused();

  const { lentRecord } = await created<{
    lentRecord: {
      status: string;
      lines: { lots: { lotCode: string; quantity: string }[] }[];
    };
  }>(await api.get(`/v1/lent-records/${recordId}`));
  expect(lentRecord.status).toBe('lent');
  expect(
    lentRecord.lines[0]!.lots.map((lot) => [lot.lotCode, lot.quantity]),
  ).toEqual([
    ['VC-0410', '3.0000'],
    ['VC-0402', '5.0000'],
  ]);
});
