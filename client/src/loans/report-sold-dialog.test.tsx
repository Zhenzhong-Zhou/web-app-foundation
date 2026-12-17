import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

import type {
  LentRecordDetail,
  ReportedSale,
  ReportSoldPlan,
  ReportSoldSameReport,
  ReportSoldSameReports,
} from '../api/types.gen';
import { ToastContext } from '../components/toast-context';
import fr from '../locales/fr-CA.json';
import zh from '../locales/zh-Hans.json';
import { apiError } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { ReportSoldDialog } from './report-sold-dialog';

const line = (id: string, sku: string, description: string) => ({
  id,
  sku,
  description,
  lots: [],
});

/** CSG-000003 at Harbour Health: Focus, Sleep and a stand, in that order. */
const RECORD = {
  id: 'lr-3',
  number: 'CSG-000003',
  kind: 'consignment',
  status: 'lent',
  partnerName: 'Harbour Health',
  expectedBack: '2099-12-01',
  daysLate: null,
  lines: [
    line('line-1', 'FOCUS-60CT', 'Focus 60 ct'),
    line('line-2', 'SLEEP-60CT', 'Sleep 60 ct'),
    line('line-3', 'STAND-01', 'Display stand'),
  ],
} as unknown as LentRecordDetail;

const lot = (
  lotId: string,
  lotCode: string,
  still: string,
  expired = false,
) => ({
  lotId,
  lotCode,
  expiresAt: expired ? '2026-12-10' : '2099-10-01',
  expired,
  stillWithThem: still,
});

/**
 * The read, its lines in the server's order: Sleep's expired lot first, at
 * the store's list price; Focus at its price; the stand on no list.
 */
const PLAN: ReportSoldPlan = {
  placeName: 'Harbour Health',
  currency: 'CAD',
  hasPriceList: true,
  sameReports: null,
  invoiceMakers: null,
  lines: [
    {
      lineId: 'line-2',
      variantId: 'v-2',
      sku: 'SLEEP-60CT',
      tracksLots: true,
      stillWithThem: '6.0000',
      lots: [
        lot('lot-601', 'L-0601', '2.0000', true),
        lot('lot-918', 'L-0918', '4.0000'),
      ],
      unitPrice: '16.5000',
      currency: 'CAD',
    },
    {
      lineId: 'line-1',
      variantId: 'v-1',
      sku: 'FOCUS-60CT',
      tracksLots: true,
      stillWithThem: '6.0000',
      lots: [lot('lot-1002', 'L-1002', '6.0000')],
      unitPrice: '18.0000',
      currency: 'CAD',
    },
    {
      lineId: 'line-3',
      variantId: 'v-3',
      sku: 'STAND-01',
      tracksLots: false,
      stillWithThem: '3.0000',
      lots: [
        {
          lotId: null,
          lotCode: null,
          expiresAt: null,
          expired: false,
          stillWithThem: '3.0000',
        },
      ],
      unitPrice: null,
      currency: null,
    },
  ],
};

/** A sale recorded before with a report number, on record `record`. */
const earlier = (
  day: number,
  record: 'CSG-000002' | 'CSG-000003' | 'CSG-000004',
): ReportSoldSameReport => ({
  recordedOn: `2026-12-0${day}`,
  orderId: `so-3${day + 5}`,
  orderNumber: `SO-00003${day + 5}`,
  lentRecordId: `lr-${record.slice(-1)}`,
  recordNumber: record,
});

/**
 * What the read says of each report number, by the number in capitals, as
 * the server matches it whatever its case (CS25a): recorded before on this
 * record alone; on another; on both; on four, three named; none.
 */
const SAME_REPORTS: Record<string, ReportSoldSameReports> = {
  'HH-NOV-02': { sales: [earlier(1, 'CSG-000003')], more: 0 },
  'HH-NOV-03': { sales: [earlier(1, 'CSG-000002')], more: 0 },
  'HH-NOV-04': {
    sales: [earlier(1, 'CSG-000002'), earlier(2, 'CSG-000003')],
    more: 0,
  },
  'HH-NOV-05': {
    sales: [
      earlier(1, 'CSG-000002'),
      earlier(2, 'CSG-000004'),
      earlier(3, 'CSG-000002'),
    ],
    more: 2,
  },
};

const REPORTED: ReportedSale = {
  orderId: 'so-41',
  orderNumber: 'SO-000041',
  shipmentId: 'sh-41',
  invoiceId: 'inv-50',
  invoiceMakers: null,
  recordClosed: false,
  expiredLots: [],
};

function renderDialog({
  plan = PLAN,
  reported = REPORTED,
  record = RECORD,
  locale,
}: {
  plan?: ReportSoldPlan;
  reported?: ReportedSale;
  record?: LentRecordDetail;
  locale?: { locale: string; messages: Record<string, string> };
} = {}) {
  const sent: unknown[] = [];
  const asked: (string | null)[] = [];
  server.use(
    http.get('/api/v1/lent-records/lr-3/report-sold', ({ request }) => {
      const number = new URL(request.url).searchParams.get('reportNumber');
      asked.push(number);
      const same = (number && SAME_REPORTS[number.toUpperCase()]) || null;
      return HttpResponse.json({
        reportSold: same ? { ...plan, sameReports: same } : plan,
      });
    }),
    http.post('/api/v1/lent-records/lr-3/report-sold', async ({ request }) => {
      sent.push(await request.json());
      return HttpResponse.json({ reportedSale: reported });
    }),
  );
  const onReported = vi.fn(async () => {});
  const toast = vi.fn();
  const dialog = (
    <ToastContext.Provider value={toast}>
      <MemoryRouter>
        <ReportSoldDialog
          record={record}
          onClose={() => {}}
          onReported={onReported}
        />
      </MemoryRouter>
    </ToastContext.Provider>
  );
  renderWithAuth(
    locale ? (
      <IntlProvider
        locale={locale.locale}
        messages={locale.messages}
        defaultLocale="en"
      >
        {dialog}
      </IntlProvider>
    ) : (
      dialog
    ),
    {
      permissions: ['stock.view', 'stock.move', 'orders.create', 'orders.ship'],
    },
  );
  return { sent, asked, onReported, toast };
}

async function opened() {
  const dialog = await screen.findByRole('dialog', {
    name: 'Report sold · CSG-000003 · Harbour Health',
  });
  await within(dialog).findByRole('textbox', { name: 'Sold of FOCUS-60CT' });
  return dialog;
}

/** The amber lines, each as it reads. */
const amber = (dialog: HTMLElement) =>
  within(dialog)
    .queryAllByRole('alert')
    .filter((one) => one.className.includes('Warning'))
    .map((one) => one.textContent);

const field = (dialog: HTMLElement, name: string) =>
  within(dialog).getByRole('textbox', { name });

describe('ReportSoldDialog (ADR-099, amended, R4)', () => {
  it('opens on the store’s report number, the record’s lines in its order, each with what is still with them and its price proposed from the store’s list (the table’s row 6)', async () => {
    renderDialog();
    const dialog = await opened();

    expect(field(dialog, 'Store’s report no.')).toHaveFocus();
    const table = within(dialog).getByRole('table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Item', 'Still with them', 'Sold', 'Unit price (CAD)']);
    expect(
      within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => within(row).getAllByRole('cell')[0]!.textContent),
    ).toEqual([
      'FOCUS-60CTFocus 60 ct',
      'SLEEP-60CTSleep 60 ct',
      'STAND-01Display stand',
    ]);
    expect(field(dialog, 'Unit price of FOCUS-60CT')).toHaveValue('18');
    expect(field(dialog, 'Unit price of SLEEP-60CT')).toHaveValue('16.5');
    expect(field(dialog, 'Unit price of STAND-01')).toHaveValue('');
    expect(dialog).toHaveTextContent(
      'Prices come from the price list that applies to this store and can be changed; an item not on it is left blank. Lots are taken earliest expiry first.',
    );
    expect(dialog).toHaveTextContent(
      'Saving makes a confirmed sale, ships it from Harbour Health, and makes a draft invoice.',
    );
    expect(dialog).not.toHaveTextContent('Your role does not create invoices');
  });

  // Review 54: the hint that appears when the day moves sits at the foot
  // of the dialog's body, so it is brought into view, never left under
  // the buttons at Larger text.
  it('brings the hint under Next report due into view once the day is moved', async () => {
    const seen: string[] = [];
    // jsdom draws nothing, so it has no scrollIntoView of its own.
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(this.id);
    };
    try {
      renderDialog();
      const dialog = await opened();
      const day = within(dialog).getByLabelText(/Next report due/);
      expect(seen).toEqual([]);

      fireEvent.change(day, { target: { value: '2099-12-31' } });
      await vi.waitFor(() =>
        expect(seen).toContain('report-sold-next-helper-text'),
      );
      expect(day).toHaveAccessibleDescription(/^It was /);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  // Review 53, words ㊷ and ㊸: the day reads as a day, never a count.
  it('names its day Sales up to, the last day the store’s report covers', async () => {
    renderDialog();
    const dialog = await opened();

    expect(
      within(dialog).getByLabelText(/Sales up to/),
    ).toHaveAccessibleDescription('The last day the store’s report covers.');
    expect(dialog).not.toHaveTextContent(/Sold through/);
  });

  // Review 51, words ㊴, then Ⓓ (second review 2-8): no list applies, the
  // store's own or the organization's default, so each price is typed.
  it('says that no price list applies to the store, so each price is typed', async () => {
    renderDialog({
      plan: {
        ...PLAN,
        hasPriceList: false,
        lines: PLAN.lines.map((line) => ({
          ...line,
          unitPrice: null,
          currency: null,
        })),
      },
    });
    const dialog = await opened();

    expect(dialog).toHaveTextContent(
      'No price list applies to Harbour Health, so type each price. Lots are taken earliest expiry first.',
    );
    expect(dialog).not.toHaveTextContent(/Prices come from/);
  });

  // On a loan the partner who bought is its holder, not a store (second
  // review 2-9; words Ⓔ), as Edit and Void say (㊹, ㉝).
  it('says “the holder” on a loan: the report number’s label, the hint under Sales up to, and its two refusals', async () => {
    const user = userEvent.setup();
    const { sent } = renderDialog({
      record: { ...RECORD, number: 'LN-000003', kind: 'loan' },
    });
    const dialog = await screen.findByRole('dialog', {
      name: 'Report sold · LN-000003 · Harbour Health',
    });
    expect(
      await within(dialog).findByRole('textbox', {
        name: 'Holder’s report no.',
      }),
    ).toHaveFocus();
    expect(dialog).not.toHaveTextContent(/store/);
    expect(dialog).toHaveTextContent(
      'The last day the holder’s report covers.',
    );

    await user.type(
      await within(dialog).findByRole('textbox', {
        name: 'Sold of FOCUS-60CT',
      }),
      '1',
    );
    const through = within(dialog).getByLabelText(/Sales up to/);
    const report = within(dialog).getByRole('button', { name: 'Report sold' });
    await user.clear(through);
    await user.click(report);
    expect(
      await within(dialog).findByText(
        'Choose the last day the holder’s report covers.',
      ),
    ).toBeVisible();

    await user.type(through, '2099-01-01');
    await user.click(report);
    expect(
      await within(dialog).findByText(
        'Choose the last day the holder’s report covers: today or an earlier day.',
      ),
    ).toBeVisible();
    expect(sent).toEqual([]);
  });

  it('refuses each at its field, nothing sent: more than is still with them, saying how many are; a price left empty; Sales up to later than today; a next report due already past (the table’s rows 8 and 9)', async () => {
    const user = userEvent.setup();
    const { sent } = renderDialog();
    const dialog = await opened();
    const report = within(dialog).getByRole('button', { name: 'Report sold' });

    await user.type(field(dialog, 'Sold of FOCUS-60CT'), '7');
    await user.click(report);
    expect(
      await within(dialog).findByText(
        'Only 6 of FOCUS-60CT are with Harbour Health. Report no more than that sold.',
      ),
    ).toBeVisible();
    expect(field(dialog, 'Sold of FOCUS-60CT')).toHaveFocus();

    await user.clear(field(dialog, 'Sold of FOCUS-60CT'));
    await user.type(field(dialog, 'Sold of FOCUS-60CT'), '4');
    await user.type(field(dialog, 'Sold of STAND-01'), '1');
    await user.click(report);
    expect(
      await within(dialog).findByText(
        'Type a price: a sale is priced before it is confirmed. Zero is a price.',
      ),
    ).toBeVisible();
    expect(field(dialog, 'Unit price of STAND-01')).toHaveFocus();

    await user.type(field(dialog, 'Unit price of STAND-01'), '0');
    const through = within(dialog).getByLabelText(/Sales up to/);
    await user.clear(through);
    await user.type(through, '2099-01-01');
    const next = within(dialog).getByLabelText(/Next report due/);
    await user.clear(next);
    await user.type(next, '2020-01-01');
    await user.click(report);
    expect(
      await within(dialog).findByText(
        'Choose the last day the store’s report covers: today or an earlier day.',
      ),
    ).toBeVisible();
    expect(
      within(dialog).getByText('Choose today or a later day.'),
    ).toBeVisible();
    expect(through).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('asks for the next report’s day once the day has passed, the field empty and saying so; saved empty, it stops there, nothing sent; a report of all that is with the store asks for none (CS31a; words.md’s ⑮)', async () => {
    const user = userEvent.setup();
    const { sent } = renderDialog({ record: { ...RECORD, daysLate: 2 } });
    const dialog = await opened();
    const next = within(dialog).getByLabelText(/Next report due/);
    expect(next).toHaveValue('');
    expect(next).toBeRequired();
    const passed = 'Dec 1, 2099 has passed. Choose the next report’s day.';
    expect(dialog).toHaveTextContent(passed);

    await user.type(field(dialog, 'Sold of FOCUS-60CT'), '4');
    await user.click(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );
    expect(next).toHaveFocus();
    expect(next).toHaveAccessibleDescription(passed);
    expect(sent).toEqual([]);

    // All that is with the store sold: the record closes, no day asked.
    await user.clear(field(dialog, 'Sold of FOCUS-60CT'));
    await user.type(field(dialog, 'Sold of FOCUS-60CT'), '6');
    await user.type(field(dialog, 'Sold of SLEEP-60CT'), '6');
    await user.type(field(dialog, 'Sold of STAND-01'), '3');
    await user.type(field(dialog, 'Unit price of STAND-01'), '0');
    expect(next).not.toBeRequired();
    await user.click(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).not.toHaveProperty('expectedBack');
  });

  it('sends one report for a double click on Report sold, its buttons waiting while it saves (review 21)', async () => {
    const user = userEvent.setup();
    const { sent, onReported } = renderDialog();
    const dialog = await opened();
    await user.type(field(dialog, 'Sold of FOCUS-60CT'), '4');
    await user.dblClick(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );
    await vi.waitFor(() => expect(onReported).toHaveBeenCalled());
    expect(sent).toHaveLength(1);
  });

  it('sends the next report’s day chosen once the day has passed (CS31a)', async () => {
    const user = userEvent.setup();
    const { sent } = renderDialog({ record: { ...RECORD, daysLate: 2 } });
    const dialog = await opened();
    await user.type(field(dialog, 'Sold of FOCUS-60CT'), '4');
    await user.type(
      within(dialog).getByLabelText(/Next report due/),
      '2100-01-15',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ expectedBack: '2100-01-15' });
  });

  it('sends what is typed, a price as the list proposed it or as typed, the next report due where it moved, and says what it made; the page reads again (R4, CS8a; the table’s row 7)', async () => {
    const user = userEvent.setup();
    const { sent, onReported, toast } = renderDialog();
    const dialog = await opened();

    await user.type(field(dialog, 'Store’s report no.'), '  HH-DEC-01 ');
    await user.type(field(dialog, 'Sold of FOCUS-60CT'), '4');
    await user.type(field(dialog, 'Sold of SLEEP-60CT'), '6');
    await user.clear(field(dialog, 'Unit price of SLEEP-60CT'));
    await user.type(field(dialog, 'Unit price of SLEEP-60CT'), '15');
    const through = within(dialog).getByLabelText(/Sales up to/);
    await user.clear(through);
    await user.type(through, '2026-12-14');
    const next = within(dialog).getByLabelText(/Next report due/);
    await user.clear(next);
    await user.type(next, '2100-01-15');
    expect(dialog).toHaveTextContent(
      'It was Dec 1, 2099. The change is kept in History.',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );

    await vi.waitFor(() => expect(onReported).toHaveBeenCalled());
    expect(sent).toEqual([
      {
        reportNumber: 'HH-DEC-01',
        soldThrough: '2026-12-14',
        expectedBack: '2100-01-15',
        lines: [
          {
            lineId: 'line-1',
            quantity: '4',
            unitPrice: '18',
            currency: 'CAD',
          },
          {
            lineId: 'line-2',
            quantity: '6',
            unitPrice: '15',
            currency: 'CAD',
          },
        ],
      },
    ]);
    expect(toast).toHaveBeenCalledWith(
      'CSG-000003: 4 of FOCUS-60CT and 6 of SLEEP-60CT reported sold. Sale SO-000041 is shipped, and a draft invoice is made.',
    );
  });

  it('says a report number recorded before on this record in one amber line, to check it is not the same report typed twice, asked of the read as it is typed, and still saves (CE10; the table’s row 10; review 52)', async () => {
    const user = userEvent.setup();
    const { asked, sent } = renderDialog();
    const dialog = await opened();

    await user.type(field(dialog, 'Store’s report no.'), 'HH-NOV-02');
    await vi.waitFor(() =>
      expect(amber(dialog)).toEqual([
        'HH-NOV-02 was already recorded on this record: on Dec 1, 2026 as SO-000036. Check that this is not the same report typed twice.',
      ]),
    );
    expect(asked).toContain('HH-NOV-02');

    await user.type(field(dialog, 'Sold of FOCUS-60CT'), '1');
    await user.click(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({ reportNumber: 'HH-NOV-02' });
  });

  it.each([
    {
      what: 'on another record, naming it',
      typed: 'HH-NOV-03',
      line: 'HH-NOV-03 was already recorded for this store on Dec 1, 2026, as SO-000036 on CSG-000002. That is expected when one report covers several records.',
    },
    {
      what: 'in another case, as typed',
      typed: 'hh-nov-03',
      line: 'hh-nov-03 was already recorded for this store on Dec 1, 2026, as SO-000036 on CSG-000002. That is expected when one report covers several records.',
    },
    {
      what: 'on another record and on this one, as on this one alone (review 52)',
      typed: 'HH-NOV-04',
      line: 'HH-NOV-04 was already recorded on this record: on Dec 2, 2026 as SO-000037. Check that this is not the same report typed twice.',
    },
    {
      what: 'on several, three named, then how many more',
      typed: 'HH-NOV-05',
      line: 'HH-NOV-05 was already recorded for this store: on Dec 1, 2026 as SO-000036 on CSG-000002, on Dec 2, 2026 as SO-000037 on CSG-000004, on Dec 3, 2026 as SO-000038 on CSG-000002 and 2 more. That is expected when one report covers several records.',
    },
  ])(
    'says a report number recorded before for this store $what, in one amber line (CS25a)',
    async ({ typed, line }) => {
      const user = userEvent.setup();
      const { asked } = renderDialog();
      const dialog = await opened();

      await user.type(field(dialog, 'Store’s report no.'), typed);
      await vi.waitFor(() => expect(amber(dialog)).toEqual([line]));
      expect(asked).toContain(typed);
    },
  );

  // Report sold also runs on a loan a partner holds (CQ6a), and the read
  // matches by partner, not by kind: a record is named by its number
  // alone, this one as 本单 or « ce bon » (second review 2-4; words Ⓐ, Ⓑ).
  it.each([
    {
      locale: 'zh-Hans',
      messages: zh,
      here: 'HH-NOV-04 已在本单登记过：',
      several: 'HH-NOV-05 已登记过',
      kinds: /寄售单|借出单/,
    },
    {
      locale: 'fr-CA',
      messages: fr,
      here: 'HH-NOV-04 a déjà été déclaré sur ce bon',
      several: 'HH-NOV-05 a déjà été déclaré pour ce magasin',
      kinds: /consignation|prêt/,
    },
  ])(
    'names each record by its number alone on a loan, in $locale, never by a kind it may not be (second review 2-4)',
    async ({ locale, messages, here, several, kinds }) => {
      const user = userEvent.setup();
      renderDialog({
        record: { ...RECORD, number: 'LN-000003', kind: 'loan' },
        locale: { locale, messages },
      });
      const dialog = await screen.findByRole('dialog');
      // The report number is Report sold's first field.
      const reportNumber = (await within(dialog).findAllByRole('textbox'))[0];

      await user.type(reportNumber, 'HH-NOV-04');
      await vi.waitFor(() => expect(amber(dialog)).toHaveLength(1));
      expect(amber(dialog)[0]).toContain(here);
      expect(amber(dialog)[0]).not.toMatch(kinds);

      await user.clear(reportNumber);
      await user.type(reportNumber, 'HH-NOV-05');
      await vi.waitFor(() => expect(amber(dialog)[0]).toContain(several));
      expect(amber(dialog)[0]).toContain('CSG-000004');
      expect(amber(dialog)[0]).not.toMatch(kinds);
    },
  );

  it('says nothing of a report number whose sale was voided, which the read no longer names (CS25a)', async () => {
    const user = userEvent.setup();
    const { asked } = renderDialog();
    const dialog = await opened();

    await user.type(field(dialog, 'Store’s report no.'), 'HH-NOV-06');
    await vi.waitFor(() => expect(asked).toContain('HH-NOV-06'));
    expect(amber(dialog)).toEqual([]);
  });

  it('says in one amber line a lot that has expired, taken earliest expiry first, and still saves; none while it is not taken (CE4; the table’s row 11)', async () => {
    const user = userEvent.setup();
    const { sent } = renderDialog();
    const dialog = await opened();
    const expired =
      'Lot L-0601 expired on Dec 10, 2026. It is recorded as sold all the same.';

    await user.type(field(dialog, 'Sold of FOCUS-60CT'), '1');
    expect(amber(dialog)).toEqual([]);
    await user.type(field(dialog, 'Sold of SLEEP-60CT'), '1');
    expect(amber(dialog)).toEqual([expired]);
    await user.click(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );
    await vi.waitFor(() => expect(sent).toHaveLength(1));
  });

  it('takes the lots chosen by hand, each starting as the save would take it, adding up to Sold, or refused at the line’s first lot (R4)', async () => {
    const user = userEvent.setup();
    const { sent } = renderDialog();
    const dialog = await opened();

    await user.type(field(dialog, 'Sold of SLEEP-60CT'), '3');
    await user.click(
      within(dialog).getByRole('button', { name: 'Choose the lots by hand' }),
    );
    const expiredLot = field(dialog, 'Sold of lot L-0601');
    const goodLot = field(dialog, 'Sold of lot L-0918');
    expect(expiredLot).toHaveValue('2');
    expect(goodLot).toHaveValue('1');
    expect(dialog).toHaveTextContent('3 of 3 chosen');

    await user.clear(expiredLot);
    await user.click(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );
    expect(
      await within(dialog).findByText(
        'The lots chosen add up to 1, not the 3 sold. Make them add up.',
      ),
    ).toBeVisible();
    expect(field(dialog, 'Sold of lot L-0601')).toHaveFocus();
    expect(sent).toEqual([]);

    await user.type(field(dialog, 'Sold of lot L-0918'), '{Backspace}3');
    await user.click(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0]).toMatchObject({
      lines: [
        {
          lineId: 'line-2',
          quantity: '3',
          lots: [{ lotId: 'lot-918', quantity: '3' }],
        },
      ],
    });
  });

  // Review 29, words ⑯ and ⑰: Hand over's count line, by how many.
  it('says by how many the lots chosen by hand are too many or too few, as Hand over does', async () => {
    const user = userEvent.setup();
    renderDialog();
    const dialog = await opened();

    await user.type(field(dialog, 'Sold of SLEEP-60CT'), '3');
    await user.click(
      within(dialog).getByRole('button', { name: 'Choose the lots by hand' }),
    );
    expect(dialog).toHaveTextContent('3 of 3 chosen');

    await user.type(field(dialog, 'Sold of lot L-0918'), '{Backspace}4');
    expect(dialog).toHaveTextContent('6 of 3 chosen: 3 too many');

    await user.clear(field(dialog, 'Sold of lot L-0601'));
    await user.clear(field(dialog, 'Sold of lot L-0918'));
    await user.type(field(dialog, 'Sold of lot L-0918'), '1');
    expect(dialog).toHaveTextContent('1 of 3 chosen: 2 more to choose');
  });

  it('tells a role that may not create invoices whom to ask, before it saves and in the message after (CE11; the table’s row 12)', async () => {
    const user = userEvent.setup();
    const { toast } = renderDialog({
      plan: { ...PLAN, invoiceMakers: ['Maria Chen', 'Admin'] },
      reported: {
        ...REPORTED,
        invoiceId: null,
        invoiceMakers: ['Maria Chen', 'Admin'],
      },
    });
    const dialog = await opened();

    expect(dialog).toHaveTextContent(
      'Saving makes a confirmed sale and ships it from Harbour Health.',
    );
    expect(dialog).toHaveTextContent(
      'Your role does not create invoices. The sale will say an invoice is still to make; ask Maria Chen or Admin.',
    );
    await user.type(field(dialog, 'Sold of FOCUS-60CT'), '2');
    await user.click(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );
    await vi.waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        'CSG-000003: 2 of FOCUS-60CT reported sold. Sale SO-000041 is shipped. An invoice is still to make: ask Maria Chen or Admin.',
      ),
    );
  });

  it('says a refusal from the server at the line it names, nothing saved (R4, step 7’s loan_line_refused)', async () => {
    const user = userEvent.setup();
    const { onReported } = renderDialog();
    server.use(
      http.post('/api/v1/lent-records/lr-3/report-sold', () =>
        apiError(
          409,
          'Only 2 of SLEEP-60CT are with Harbour Health. Report no more than that sold.',
          'loan_line_refused',
          { lineId: 'line-2' },
        ),
      ),
    );
    const dialog = await opened();

    await user.type(field(dialog, 'Sold of SLEEP-60CT'), '5');
    await user.click(
      within(dialog).getByRole('button', { name: 'Report sold' }),
    );
    expect(
      await within(dialog).findByText(
        'Only 2 of SLEEP-60CT are with Harbour Health. Report no more than that sold.',
      ),
    ).toBeVisible();
    expect(field(dialog, 'Sold of SLEEP-60CT')).toHaveFocus();
    // Said at its line, not again above the fields.
    expect(
      within(dialog).getAllByText(
        'Only 2 of SLEEP-60CT are with Harbour Health. Report no more than that sold.',
      ),
    ).toHaveLength(1);
    expect(onReported).not.toHaveBeenCalled();
  });
});
