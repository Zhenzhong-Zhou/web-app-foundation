import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type {
  HandOverPile,
  HandOverPlace,
  HandOverPlaces,
  LentRecordDetail,
  LentRecordHandOver,
  Location,
} from '../api/types.gen';
import { organizationToday } from '../lib/time-zone';
import fr from '../locales/fr-CA.json';
import { apiError, LOCATIONS } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { HandOverDialog } from './hand-over-dialog';

const RECORD = {
  id: 'lr-12',
  number: 'LN-000012',
  status: 'to_hand_over',
  partnerId: 'acme',
  partnerName: 'Acme Retail',
  whoAndWhere: null,
  expectedBack: '2099-12-19',
  receivedBy: null,
  fromLocationId: null,
  askedLocationId: null,
  lines: [
    {
      id: 'line-1',
      variantId: 'variant-lotted',
      productId: 'product-lotted',
      sku: 'VITC-100',
      description: 'Vitamin C 500 mg, 100 ct',
      quantity: '12.0000',
    },
  ],
} as unknown as LentRecordDetail;

const pile = (over: Partial<HandOverPile>): HandOverPile => ({
  lotId: 'lot-402',
  lotCode: 'VC-0402',
  expiresAt: '2100-03-01',
  expiry: 'date',
  locationId: 'shelf-1a',
  locationName: 'Shelf 1-A',
  locationCode: null,
  locationPath: ['Main Site'],
  onHand: '40.0000',
  take: '0',
  expired: false,
  expiresBeforeDue: false,
  asked: false,
  ...over,
});

/** VC-0402 lasts, 5 of it; VC-0301 expires before the day back, 20 of it. */
const SHORT: LentRecordHandOver = {
  fromLocationId: 'location-a',
  expectedBack: '2099-12-19',
  lines: [
    {
      lineId: 'line-1',
      variantId: 'variant-lotted',
      sku: 'VITC-100',
      quantity: '12.0000',
      tracksLots: true,
      askedLot: null,
      piles: [
        pile({ onHand: '5.0000', take: '5.0000' }),
        pile({
          lotId: 'lot-301',
          lotCode: 'VC-0301',
          expiresAt: '2099-12-15',
          onHand: '20.0000',
          expiresBeforeDue: true,
        }),
      ],
      shortBy: '7.0000',
      lasting: '5.0000',
      expiresBeforeDue: '20.0000',
      expired: null,
      heldForSales: null,
    },
  ],
};

/**
 * SHORT for a store that needs 60 days left: VC-0301 has 20, so the
 * proposal leaves it out (review 48).
 */
const SHORT_FOR_STORE: LentRecordHandOver = (() => {
  const day = new Date(`${organizationToday()}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 20);
  const in20 = day.toISOString().slice(0, 10);
  return {
    ...SHORT,
    lines: SHORT.lines.map((line) => ({
      ...line,
      piles: line.piles.map((each) =>
        each.lotId === 'lot-301' ? { ...each, expiresAt: in20 } : each,
      ),
    })),
  };
})();

/** A place Take from lists, holding `count` of the record's 12. */
const place = (
  locationId: string,
  count: string,
  over: Partial<HandOverPlace> = {},
): HandOverPlace => ({
  locationId,
  locationName: locationId,
  locationCode: null,
  locationPath: [],
  type: 'shelf',
  hasPlacesInside: false,
  isAvailable: true,
  byHandOnly: false,
  listed: true,
  lines: [{ lineId: 'line-1', canHandOver: count, byHand: count }],
  ...over,
});

/** A place the goods leave by hand only, `count` of the record's item there. */
const byHand = (
  locationId: string,
  count: string,
  over: Partial<HandOverPlace> = {},
): HandOverPlace =>
  place(locationId, '0.0000', {
    byHandOnly: true,
    lines: [{ lineId: 'line-1', canHandOver: '0.0000', byHand: count }],
    ...over,
  });

const placesOf = (...places: HandOverPlace[]): HandOverPlaces => ({
  lines: [{ lineId: 'line-1', sku: 'VITC-100', quantity: '12.0000' }],
  places,
});

/** Main Site, the one site of the default tree, holding all 12. */
const AT_MAIN = placesOf(
  place('location-a', '12.0000', { locationName: 'Main Site', type: 'site' }),
);

function renderDialog(
  plan: LentRecordHandOver,
  sent: unknown[],
  /** Take from's places, or a promise of them to answer only once it settles. */
  places: HandOverPlaces | Promise<HandOverPlaces> = AT_MAIN,
  record: LentRecordDetail = RECORD,
  permissions = ['stock.view', 'stock.move', 'locations.view'],
  onEdit?: () => void,
  /** Another language's catalogue, for its words. */
  locale?: { locale: string; messages: Record<string, string> },
) {
  server.use(
    http.get('/api/v1/lent-records/lr-12/hand-over/places', async () =>
      HttpResponse.json(await places),
    ),
    // The proposal for the place asked, as the server answers it.
    http.get('/api/v1/lent-records/lr-12/hand-over', ({ request }) =>
      HttpResponse.json({
        handOver: {
          ...plan,
          fromLocationId: new URL(request.url).searchParams.get(
            'fromLocationId',
          ),
        },
      }),
    ),
    http.post('/api/v1/lent-records/lr-12/hand-over', async ({ request }) => {
      sent.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const dialog = (
    <MemoryRouter>
      <HandOverDialog
        record={record}
        onClose={() => undefined}
        onHandedOver={() => Promise.resolve()}
        onEdit={onEdit}
      />
    </MemoryRouter>
  );
  return renderWithAuth(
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
    { permissions },
  );
}

/**
 * 50 of VITC-100 at Main Site, 40 held for SO-000004 (the v10 board's
 * example): 10 can go of the record's 20, the rest short for the hold.
 */
const HELD: LentRecordHandOver = {
  fromLocationId: 'location-a',
  expectedBack: '2099-12-19',
  lines: [
    {
      lineId: 'line-1',
      variantId: 'variant-lotted',
      sku: 'VITC-100',
      quantity: '20.0000',
      tracksLots: true,
      askedLot: null,
      piles: [pile({ onHand: '50.0000', take: '10.0000' })],
      shortBy: '10.0000',
      lasting: '50.0000',
      expiresBeforeDue: null,
      expired: null,
      heldForSales: {
        takeable: '10.0000',
        held: '40.0000',
        orders: [{ id: 'order-4', number: 'SO-000004' }],
      },
    },
  ],
};

/**
 * VC-0402 asked for from its lot's page (S18a): 5 of it at Main Site,
 * expiring before the day back, proposed first all the same; the other 7
 * from VC-0410.
 */
const ASKED: LentRecordHandOver = {
  fromLocationId: 'location-a',
  expectedBack: '2099-12-19',
  lines: [
    {
      lineId: 'line-1',
      variantId: 'variant-lotted',
      sku: 'VITC-100',
      quantity: '12.0000',
      tracksLots: true,
      askedLot: {
        lotId: 'lot-402',
        lotCode: 'VC-0402',
        held: '5.0000',
        rest: '7.0000',
      },
      piles: [
        pile({
          expiresAt: '2099-12-15',
          onHand: '5.0000',
          take: '5.0000',
          asked: true,
          expiresBeforeDue: true,
        }),
        pile({
          lotId: 'lot-410',
          lotCode: 'VC-0410',
          locationId: 'shelf-1b',
          locationName: 'Shelf 1-B',
          onHand: '20.0000',
          take: '7.0000',
        }),
      ],
      shortBy: null,
      lasting: '25.0000',
      expiresBeforeDue: null,
      expired: null,
      heldForSales: null,
    },
  ],
};

/**
 * Main Site › Shelf 1-A, Shelf 1-B and Quarantine, not available; Office ›
 * Shelf O, which holds none of the record.
 */
const TREE: Location[] = [
  LOCATIONS[0]!,
  ...(
    [
      ['shelf-1a', 'Shelf 1-A', 'location-a', true],
      ['shelf-1b', 'Shelf 1-B', 'location-a', true],
      ['quarantine', 'Quarantine', 'location-a', false],
      ['office', 'Office', null, true],
      ['shelf-o', 'Shelf O', 'office', true],
    ] as const
  ).map(([id, name, parentId, isAvailable]): Location => ({
    id,
    type: parentId ? 'shelf' : 'site',
    name,
    code: null,
    parentId,
    isAvailable,
    isActive: true,
    holder: null,
    address: null,
  })),
];

/**
 * In the read's order: Shelf 1-A hands over the 12, and the whole site,
 * two of whose places hold some, as much after it; Shelf 1-B 5; and 3 in
 * Quarantine, not available, by hand only.
 */
const NESTED = placesOf(
  place('shelf-1a', '12.0000', {
    locationName: 'Shelf 1-A',
    locationPath: ['Main Site'],
  }),
  place('location-a', '12.0000', {
    locationName: 'Main Site',
    type: 'site',
    hasPlacesInside: true,
  }),
  place('shelf-1b', '5.0000', {
    locationName: 'Shelf 1-B',
    locationPath: ['Main Site'],
  }),
  byHand('quarantine', '3.0000', {
    locationName: 'Quarantine',
    locationPath: ['Main Site'],
    isAvailable: false,
  }),
);

const WHOLE: LentRecordHandOver = {
  ...SHORT,
  lines: [
    {
      ...SHORT.lines[0]!,
      piles: [pile({ take: '12.0000' })],
      shortBy: null,
      lasting: '40.0000',
      expiresBeforeDue: null,
    },
  ],
};

describe('HandOverDialog, Take from (S27a, S30a, S32a)', () => {
  function withTree() {
    server.use(http.get('/api/v1/locations', () => HttpResponse.json(TREE)));
  }

  it('opens with the place that hands over the most chosen and its lots proposed, lists only places holding some, the whole site, then By hand only, and says first what is listed', async () => {
    const user = userEvent.setup();
    withTree();
    renderDialog(WHOLE, [], NESTED);

    const dialog = await screen.findByRole('dialog');
    const from = await within(dialog).findByRole('combobox', {
      name: 'Take from',
    });
    expect(from).toHaveTextContent('Main Site › Shelf 1-A');
    expect(await within(dialog).findByRole('table')).toHaveTextContent(
      'VC-0402',
    );
    expect(dialog).toHaveTextContent(
      'Only places that hold these goods are listed. 1 other holds none.',
    );

    await user.click(from);
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Main Site › Shelf 1-A · hands over the mostVITC-100 12 of 12',
      'Main Site · whole siteVITC-100 12 of 12',
      'Main Site › Shelf 1-BVITC-100 5 of 12',
      'Main Site › Quarantine (not available)VITC-100 3, by hand only',
    ]);
    // The heading between the two runs is drawn, never an option (K26),
    // and each choice after it is read with it (2nd 9).
    expect(screen.getByRole('listbox')).toHaveTextContent('By hand only');
    expect(
      screen.getByRole('option', { name: /Quarantine/ }),
    ).toHaveAccessibleDescription('By hand only');
    expect(
      screen.getByRole('option', { name: /Shelf 1-B/ }),
    ).not.toHaveAccessibleDescription();
  });

  it('opens Choose the lots by hand at once for a place by hand only, every pile there with its warnings, and sends what is typed (S32a)', async () => {
    const user = userEvent.setup();
    withTree();
    const sent: unknown[] = [];
    // At Quarantine: 3 of VC-0390, expired, which the proposal never takes.
    const atQuarantine: LentRecordHandOver = {
      ...SHORT,
      lines: [
        {
          ...SHORT.lines[0]!,
          // The record's 3, as the proposal names it.
          quantity: '3.0000',
          piles: [
            pile({
              lotId: 'lot-390',
              lotCode: 'VC-0390',
              expiresAt: '2020-01-31',
              locationId: 'quarantine',
              locationName: 'Quarantine',
              onHand: '3.0000',
              expired: true,
            }),
          ],
          shortBy: '3.0000',
          lasting: '0.0000',
          expiresBeforeDue: null,
          expired: '3.0000',
        },
      ],
    };
    renderDialog(atQuarantine, sent, NESTED, {
      ...RECORD,
      lines: [{ ...RECORD.lines[0]!, quantity: '3.0000' }],
    });

    const dialog = await screen.findByRole('dialog');
    await user.click(
      await within(dialog).findByRole('combobox', { name: 'Take from' }),
    );
    await user.click(await screen.findByRole('option', { name: /Quarantine/ }));

    const field = await within(dialog).findByRole('textbox', {
      name: 'Take VC-0390 from Main Site › Quarantine',
    });
    expect(field).toHaveValue('');
    expect(dialog).toHaveTextContent(/Expired/);
    expect(
      within(dialog).queryByRole('button', { name: 'Choose the lots by hand' }),
    ).toBeNull();
    await user.type(field, '3');
    await user.click(within(dialog).getByRole('button', { name: 'Hand over' }));
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({
      fromLocationId: 'quarantine',
      byHand: [
        {
          lineId: 'line-1',
          lotId: 'lot-390',
          locationId: 'quarantine',
          quantity: '3',
        },
      ],
    });
  });

  it('opens every Take field empty at a place by hand only, though the proposal would take some there: nothing is filled in for the person (review 30, K27)', async () => {
    const user = userEvent.setup();
    withTree();
    // At Quarantine, not available: 3 of VC-0402, not expired, which the
    // proposal would take there.
    const atQuarantine: LentRecordHandOver = {
      ...SHORT,
      lines: [
        {
          ...SHORT.lines[0]!,
          piles: [
            pile({
              locationId: 'quarantine',
              locationName: 'Quarantine',
              onHand: '3.0000',
              take: '3.0000',
            }),
          ],
          shortBy: '9.0000',
          lasting: '3.0000',
          expiresBeforeDue: null,
        },
      ],
    };
    renderDialog(atQuarantine, [], NESTED);

    const dialog = await screen.findByRole('dialog');
    await user.click(
      await within(dialog).findByRole('combobox', { name: 'Take from' }),
    );
    await user.click(await screen.findByRole('option', { name: /Quarantine/ }));

    expect(
      await within(dialog).findByRole('textbox', {
        name: 'Take VC-0402 from Main Site › Quarantine',
      }),
    ).toHaveValue('');
  });

  it('with places by hand only alone, chooses none, says why in grey, with no grey bars and Hand over off (S32a)', async () => {
    withTree();
    renderDialog(
      WHOLE,
      [],
      placesOf(
        byHand('shelf-1b', '12.0000', {
          locationName: 'Shelf 1-B',
          locationPath: ['Main Site'],
        }),
      ),
    );

    const dialog = await screen.findByRole('dialog');
    const from = await within(dialog).findByRole('combobox', {
      name: 'Take from',
    });
    expect(from).toHaveTextContent('Choose where the goods leave from');
    expect(dialog).toHaveTextContent(
      'No lot can be proposed for this record. Choose a place and pick the lots by hand.',
    );
    expect(dialog).not.toHaveTextContent(/^Nothing on this record/);
    expect(dialog.querySelector('.MuiSkeleton-root')).toBeNull();
    expect(
      within(dialog).getByRole('button', { name: 'Hand over' }),
    ).toBeDisabled();
  });

  it('with no place holding any, says so, with no list, no grey bars and Hand over off, though there are two sites (K2)', async () => {
    withTree();
    renderDialog(WHOLE, [], placesOf());

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(/^Nothing on this record/),
    ).toHaveTextContent(
      'Nothing on this record can be handed over: no place holds any of it.',
    );
    expect(
      within(dialog).queryByRole('combobox', { name: 'Take from' }),
    ).toBeNull();
    expect(dialog.querySelector('.MuiSkeleton-root')).toBeNull();
    expect(
      within(dialog).getByRole('button', { name: 'Hand over' }),
    ).toBeDisabled();
  });

  it('chooses the place asked for where it hands over every line, marked so in the list', async () => {
    const user = userEvent.setup();
    withTree();
    const sent: unknown[] = [];
    renderDialog(
      WHOLE,
      sent,
      placesOf(
        place('shelf-1a', '12.0000', {
          locationName: 'Shelf 1-A',
          locationPath: ['Main Site'],
        }),
        place('shelf-1b', '12.0000', {
          locationName: 'Shelf 1-B',
          locationPath: ['Main Site'],
        }),
      ),
      { ...RECORD, askedLocationId: 'shelf-1b' },
    );

    const dialog = await screen.findByRole('dialog');
    const from = await within(dialog).findByRole('combobox', {
      name: 'Take from',
    });
    expect(from).toHaveTextContent('Main Site › Shelf 1-B');
    expect(dialog).not.toHaveTextContent('chosen instead');
    await user.click(from);
    expect(
      (await screen.findAllByRole('option')).map((each) => each.textContent),
    ).toContain('Main Site › Shelf 1-B · asked forVITC-100 12 of 12');
    await user.keyboard('{Escape}');

    await within(dialog).findByRole('table');
    await user.click(within(dialog).getByRole('button', { name: 'Hand over' }));
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ fromLocationId: 'shelf-1b' });
  });

  it('chooses the best place where the one asked for hands over only part, and says why in grey', async () => {
    withTree();
    renderDialog(WHOLE, [], NESTED, {
      ...RECORD,
      askedLocationId: 'shelf-1b',
    });

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByRole('combobox', { name: 'Take from' }),
    ).toHaveTextContent('Main Site › Shelf 1-A');
    expect(dialog).toHaveTextContent(
      'Main Site › Shelf 1-B, asked for, can hand over only part of this record. Main Site › Shelf 1-A is chosen instead.',
    );
  });

  it('says the place asked for can be taken from by hand only, where it is so, and what to do (review 33)', async () => {
    withTree();
    renderDialog(WHOLE, [], NESTED, {
      ...RECORD,
      askedLocationId: 'quarantine',
    });

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(/, asked for, can be taken from/),
    ).toHaveTextContent(
      'Main Site › Quarantine, asked for, can be taken from by hand only. Main Site › Shelf 1-A is chosen instead; choose Main Site › Quarantine in the list to pick its lots yourself.',
    );
  });

  it('chooses the best place where the one asked for holds nothing now, and says why in grey', async () => {
    withTree();
    renderDialog(WHOLE, [], NESTED, {
      ...RECORD,
      askedLocationId: 'shelf-o',
    });

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByRole('combobox', { name: 'Take from' }),
    ).toHaveTextContent('Main Site › Shelf 1-A');
    expect(dialog).toHaveTextContent(
      'Office › Shelf O, asked for, holds nothing on this record now. Main Site › Shelf 1-A is chosen instead.',
    );
  });
});

describe('HandOverDialog', () => {
  it('keeps the focus in Received by where a name is typed while Take from’s places are read, and sends the whole name (#900)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    // Take from's places answer only once the test lets them.
    let answer = () => undefined as void;
    renderDialog(
      WHOLE,
      sent,
      new Promise((resolve) => (answer = () => resolve(AT_MAIN))),
    );

    const dialog = await screen.findByRole('dialog');
    const name = within(dialog).getByRole('textbox', { name: 'Received by' });
    await user.click(name);
    await user.keyboard('Dana');
    answer();
    await within(dialog).findByRole('combobox', { name: 'Take from' });
    expect(name).toHaveFocus();
    await user.keyboard(' Ruiz');
    await within(dialog).findByRole('table');

    await user.click(within(dialog).getByRole('button', { name: 'Hand over' }));
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({
      fromLocationId: 'location-a',
      receivedBy: 'Dana Ruiz',
    });
  });

  it('proposes the lot asked for first, “asked for” beside it, with the amber line of a lot chosen by hand, and says in grey that it holds only 5 there; Hand over sends the proposal (S18a)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    renderDialog(ASKED, sent);

    const dialog = await screen.findByRole('dialog');
    const rows = await within(dialog).findAllByRole('row');
    expect(rows[1]).toHaveTextContent(/^VC-0402 · asked for/);
    expect(rows[2]).toHaveTextContent(/^VC-0410/);
    expect(rows[2]).not.toHaveTextContent('asked for');
    expect(
      within(dialog).getByText(
        /expires on Dec 15, 2099, before it is due back/,
      ),
    ).toHaveTextContent(
      'VC-0402 expires on Dec 15, 2099, before it is due back on Dec 19, 2099. It can still go.',
    );
    expect(dialog).not.toHaveTextContent('Not proposed');
    expect(dialog).toHaveTextContent(
      'VC-0402, asked for, has only 5 at Main Site. The other 7 are proposed from other lots.',
    );

    await user.click(within(dialog).getByRole('button', { name: 'Hand over' }));
    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({ fromLocationId: 'location-a' });
  });

  it('says in grey that the lot asked for is no longer at Take from, the lots above proposed in its place (S18a)', async () => {
    const [line] = ASKED.lines;
    renderDialog(
      {
        ...ASKED,
        lines: [
          {
            ...line!,
            askedLot: { ...line!.askedLot!, held: '0.0000', rest: '12.0000' },
            piles: [{ ...line!.piles[1]!, take: '12.0000' }],
          },
        ],
      },
      [],
    );

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(/is no longer at/),
    ).toHaveTextContent(
      'VC-0402, asked for, is no longer at Main Site. The lots above are proposed in its place.',
    );
    expect(dialog).not.toHaveTextContent('· asked for');
  });

  it('names a lot left out as expiring before the day back, proposes the line short, and refuses Hand over at that line with nothing sent (S6a, S8a)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    renderDialog(SHORT, sent);

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(/^Not proposed: /),
    ).toHaveTextContent(
      'Not proposed: VC-0301 expires Dec 15, 2099, before it is due back on Dec 19, 2099.',
    );
    expect(dialog).toHaveTextContent(
      'Only 5 of 12 last until Dec 19, 2099. Choose the other 7 by hand.',
    );

    await user.click(within(dialog).getByRole('button', { name: 'Hand over' }));

    const line = within(dialog).getByRole('heading', {
      name: /VITC-100 · 12 to hand over/,
    });
    expect(line).toHaveFocus();
    expect(sent).toEqual([]);
  });

  it('chooses by hand a lot that expires before the day back, with one amber line, and sends each lot and shelf (R3, E3)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    renderDialog(SHORT, sent);

    const dialog = await screen.findByRole('dialog');
    await user.click(
      await within(dialog).findByRole('button', {
        name: 'Choose the lots by hand',
      }),
    );
    // The proposal's take as a person types it, never "5.0000" (43's 26).
    expect(
      within(dialog).getByRole('textbox', {
        name: 'Take VC-0402 from Main Site › Shelf 1-A',
      }),
    ).toHaveValue('5');
    await user.type(
      within(dialog).getByRole('textbox', {
        name: 'Take VC-0301 from Main Site › Shelf 1-A',
      }),
      '7',
    );
    expect(
      within(dialog).getByText(
        /expires on Dec 15, 2099, before it is due back/,
      ),
    ).toHaveTextContent(
      'VC-0301 expires on Dec 15, 2099, before it is due back on Dec 19, 2099. It can still go.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Hand over' }));

    await expect.poll(() => sent.length).toBe(1);
    expect(sent[0]).toEqual({
      fromLocationId: 'location-a',
      byHand: [
        {
          lineId: 'line-1',
          lotId: 'lot-402',
          locationId: 'shelf-1a',
          quantity: '5',
        },
        {
          lineId: 'line-1',
          lotId: 'lot-301',
          locationId: 'shelf-1a',
          quantity: '7',
        },
      ],
    });
  });

  it('says under each line chosen by hand how many of it are chosen, and keeps Hand over off until every line adds up, a line that does not saying by how many, too many or more to choose, in the error colour, the button described by it (2nd 4, CS32a)', async () => {
    const user = userEvent.setup();
    renderDialog(SHORT, []);

    const dialog = await screen.findByRole('dialog');
    await user.click(
      await within(dialog).findByRole('button', {
        name: 'Choose the lots by hand',
      }),
    );
    const handOver = within(dialog).getByRole('button', { name: 'Hand over' });
    // Short: how many more, in the error colour, the button described by
    // it, so a screen reader hears why it is off (CS32a).
    const under = within(dialog).getByText('5 of 12 chosen: 7 more to choose');
    expect(under).toBeVisible();
    expect(within(under).getByTestId('ErrorOutlinedIcon')).toBeInTheDocument();
    expect(handOver).toBeDisabled();
    expect(handOver).toHaveAccessibleDescription(
      '5 of 12 chosen: 7 more to choose',
    );

    await user.type(
      within(dialog).getByRole('textbox', {
        name: 'Take VC-0301 from Main Site › Shelf 1-A',
      }),
      '8',
    );
    expect(
      within(dialog).getByText('13 of 12 chosen: 1 too many'),
    ).toBeVisible();
    expect(handOver).toBeDisabled();
    expect(handOver).toHaveAccessibleDescription('13 of 12 chosen: 1 too many');

    await user.clear(
      within(dialog).getByRole('textbox', {
        name: 'Take VC-0301 from Main Site › Shelf 1-A',
      }),
    );
    await user.type(
      within(dialog).getByRole('textbox', {
        name: 'Take VC-0301 from Main Site › Shelf 1-A',
      }),
      '7',
    );
    expect(within(dialog).getByText('12 of 12 chosen')).toBeInTheDocument();
    expect(handOver).toBeEnabled();
    expect(handOver).not.toHaveAccessibleDescription();
  });

  it('says in one amber line that an expired lot chosen by hand has expired, once a figure is typed on it (review 28, K25)', async () => {
    const user = userEvent.setup();
    renderDialog(
      {
        ...SHORT,
        lines: [
          {
            ...SHORT.lines[0]!,
            piles: [
              pile({ onHand: '5.0000', take: '5.0000' }),
              pile({
                lotId: 'lot-201',
                lotCode: 'VC-0201',
                expiresAt: '2020-01-31',
                onHand: '3.0000',
                expired: true,
              }),
            ],
            expiresBeforeDue: null,
            expired: '3.0000',
          },
        ],
      },
      [],
    );

    const dialog = await screen.findByRole('dialog');
    await user.click(
      await within(dialog).findByRole('button', {
        name: 'Choose the lots by hand',
      }),
    );
    expect(within(dialog).queryByText(/has expired\. Hand it over/)).toBeNull();
    await user.type(
      within(dialog).getByRole('textbox', {
        name: 'Take VC-0201 from Main Site › Shelf 1-A',
      }),
      '2',
    );
    const lines = within(dialog).getAllByText(/has expired\. Hand it over/);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toHaveTextContent(
      'VC-0201 has expired. Hand it over only if that is intended, such as for display.',
    );
  });

  it('says a refusal under the line it names, nothing moved, the proposal read again (the table’s row 8)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    let reads = 0;
    const whole: LentRecordHandOver = {
      ...SHORT,
      lines: [
        {
          ...SHORT.lines[0]!,
          piles: [pile({ take: '12.0000' })],
          shortBy: null,
          lasting: '40.0000',
          expiresBeforeDue: null,
        },
      ],
    };
    renderDialog(whole, sent);
    server.use(
      http.get('/api/v1/lent-records/lr-12/hand-over', () => {
        reads += 1;
        return HttpResponse.json({
          handOver: { ...whole, fromLocationId: 'location-a' },
        });
      }),
      http.post('/api/v1/lent-records/lr-12/hand-over', () =>
        apiError(
          409,
          'Only 4 of VC-0402 can go: 8 are held for SO-000031. Ship that order first, or choose another lot.',
          'loan_line_refused',
          { lineId: 'line-1', lotId: 'lot-402' },
        ),
      ),
    );

    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('table');
    await user.click(within(dialog).getByRole('button', { name: 'Hand over' }));

    const line = within(dialog).getByRole('heading', {
      name: /VITC-100 · 12 to hand over/,
    });
    await expect.poll(() => line.matches(':focus')).toBe(true);
    expect(
      within(dialog).getByRole('alert', { name: 'Error' }),
    ).toHaveTextContent('Only 4 of VC-0402 can go: 8 are held for SO-000031.');
    // Said once, under its line, never again above the lines.
    expect(
      within(dialog).getAllByRole('alert', { name: 'Error' }),
    ).toHaveLength(1);
    await expect.poll(() => reads).toBeGreaterThan(0);
  });

  it('says a refusal under the line its code names, VITC-1000 beside VITC-100, never by finding a code in its words (review 11)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    const whole = {
      shortBy: null,
      lasting: '40.0000',
      expiresBeforeDue: null,
    };
    const two: LentRecordHandOver = {
      ...SHORT,
      lines: [
        { ...SHORT.lines[0]!, ...whole, piles: [pile({ take: '12.0000' })] },
        {
          ...SHORT.lines[0]!,
          ...whole,
          lineId: 'line-2',
          variantId: 'variant-long',
          sku: 'VITC-1000',
          quantity: '2.0000',
          piles: [
            pile({ lotId: 'lot-900', lotCode: 'VC-0900', take: '2.0000' }),
          ],
        },
      ],
    };
    const record = {
      ...RECORD,
      lines: [
        ...RECORD.lines,
        {
          id: 'line-2',
          variantId: 'variant-long',
          productId: 'product-long',
          sku: 'VITC-1000',
          description: 'Vitamin C 1000 mg',
          quantity: '2.0000',
        },
      ],
    } as unknown as LentRecordDetail;
    const both = [
      { lineId: 'line-1', canHandOver: '12.0000', byHand: '12.0000' },
      { lineId: 'line-2', canHandOver: '2.0000', byHand: '2.0000' },
    ];
    renderDialog(
      two,
      sent,
      {
        lines: [
          { lineId: 'line-1', sku: 'VITC-100', quantity: '12.0000' },
          { lineId: 'line-2', sku: 'VITC-1000', quantity: '2.0000' },
        ],
        places: [
          place('location-a', '12.0000', {
            locationName: 'Main Site',
            type: 'site',
            lines: both,
          }),
        ],
      },
      record,
    );
    server.use(
      http.post('/api/v1/lent-records/lr-12/hand-over', () =>
        apiError(
          409,
          'Only 1 of VITC-1000 can go from Main Site. Edit the record to 1 first, or wait for stock.',
          'loan_line_refused',
          { lineId: 'line-2' },
        ),
      ),
    );

    const dialog = await screen.findByRole('dialog');
    await within(dialog).findAllByRole('table');
    await user.click(within(dialog).getByRole('button', { name: 'Hand over' }));

    const line = within(dialog).getByRole('heading', {
      name: /VITC-1000 · 2 to hand over/,
    });
    await expect.poll(() => line.matches(':focus')).toBe(true);
    expect(
      within(dialog).getAllByRole('alert', { name: 'Error' }),
    ).toHaveLength(1);
  });

  it('says a refusal at the dialog’s top where the line it names is not one shown, never nowhere (2nd 20)', async () => {
    const user = userEvent.setup();
    const words =
      'Only 1 of VITC-9 can go from Main Site. Edit the record to 1 first, or wait for stock.';
    renderDialog(WHOLE, []);
    server.use(
      http.post('/api/v1/lent-records/lr-12/hand-over', () =>
        apiError(409, words, 'loan_line_refused', { lineId: 'line-gone' }),
      ),
    );

    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByRole('table');
    await user.click(within(dialog).getByRole('button', { name: 'Hand over' }));

    expect(
      await within(dialog).findByRole('alert', { name: 'Error' }),
    ).toHaveTextContent(words);
  });
});

describe('HandOverDialog, stock held for a confirmed sale (K31, S39a)', () => {
  const WORDS =
    'Only 10 of VITC-100 can go: 40 are held for SO-000004. Ship that order first, or edit the record to what can go.';

  it('says before the button what the holds leave, the order a link, with Hand over off and Edit the record beside Cancel', async () => {
    const user = userEvent.setup();
    let edited = 0;
    renderDialog(
      HELD,
      [],
      AT_MAIN,
      RECORD,
      ['stock.view', 'stock.move', 'locations.view', 'orders.view'],
      () => (edited += 1),
    );

    const dialog = await screen.findByRole('dialog');
    const line = await within(dialog).findByText(/^Only 10 of /);
    expect(line).toHaveTextContent(WORDS);
    const link = within(line).getByRole('link', { name: 'SO-000004' });
    expect(link).toHaveAttribute('href', '/orders/order-4');
    // In a new tab, as Ship's, so what is typed here stays (2nd 7).
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener');
    const handOver = within(dialog).getByRole('button', { name: 'Hand over' });
    expect(handOver).toBeDisabled();
    expect(handOver).toHaveAccessibleDescription(WORDS);

    await user.click(
      within(dialog).getByRole('button', { name: 'Edit the record' }),
    );
    expect(edited).toBe(1);
  });

  it('lists the places of an item sales hold in full as any, each 0 of the line, chooses the first and says why before the button, never By hand only (2nd 1)', async () => {
    const user = userEvent.setup();
    server.use(http.get('/api/v1/locations', () => HttpResponse.json(TREE)));
    const held = (locationId: string, locationName: string, count: string) =>
      place(locationId, '0.0000', {
        locationName,
        locationPath: ['Main Site'],
        lines: [{ lineId: 'line-1', canHandOver: '0.0000', byHand: count }],
      });
    renderDialog(
      {
        ...HELD,
        lines: [
          {
            ...HELD.lines[0]!,
            quantity: '12.0000',
            piles: [pile({ onHand: '40.0000', take: '0' })],
            shortBy: '12.0000',
            heldForSales: {
              takeable: '0.0000',
              held: '50.0000',
              orders: [{ id: 'order-4', number: 'SO-000004' }],
            },
          },
        ],
      },
      [],
      placesOf(
        held('shelf-1a', 'Shelf 1-A', '40.0000'),
        held('shelf-1b', 'Shelf 1-B', '10.0000'),
      ),
    );

    const dialog = await screen.findByRole('dialog');
    const from = await within(dialog).findByRole('combobox', {
      name: 'Take from',
    });
    expect(from).toHaveTextContent('Main Site › Shelf 1-A');
    expect(await within(dialog).findByText(/^Only 0 of /)).toHaveTextContent(
      'Only 0 of VITC-100 can go: 50 are held for SO-000004.',
    );
    expect(
      within(dialog).getByRole('button', { name: 'Hand over' }),
    ).toBeDisabled();

    await user.click(from);
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Main Site › Shelf 1-AVITC-100 0 of 12',
      'Main Site › Shelf 1-BVITC-100 0 of 12',
    ]);
    expect(screen.getByRole('listbox')).not.toHaveTextContent('By hand only');
  });

  it('says confirmed orders, naming none, for a reader who may not open orders, to whom the server sends none (2nd 19, S55a)', async () => {
    renderDialog(
      {
        ...HELD,
        lines: [
          {
            ...HELD.lines[0]!,
            heldForSales: { ...HELD.lines[0]!.heldForSales!, orders: [] },
          },
        ],
      },
      [],
    );

    const dialog = await screen.findByRole('dialog');
    const line = await within(dialog).findByText(/^Only 10 of /);
    expect(line).toHaveTextContent(
      'Only 10 of VITC-100 can go: 40 are held for confirmed orders. Ship those orders first, or edit the record to what can go.',
    );
    expect(within(line).queryByRole('link')).not.toBeInTheDocument();
  });

  it('ends “or lend what can go” in Raise and hand over now, with no record to edit', async () => {
    server.use(
      http.post('/api/v1/lent-records/hand-over-now/places', () =>
        HttpResponse.json(AT_MAIN),
      ),
      http.post('/api/v1/lent-records/hand-over-now/preview', () =>
        HttpResponse.json({ handOver: HELD }),
      ),
    );
    renderWithAuth(
      <MemoryRouter>
        <HandOverDialog
          draft={{
            body: {
              expectedBack: '2099-12-19',
              lines: [{ variantId: 'variant-lotted', quantity: '20' }],
            },
            items: { 'line-1': 'Vitamin C 500 mg, 100 ct' },
          }}
          onClose={() => undefined}
          onHandedOver={() => Promise.resolve()}
        />
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move', 'locations.view'] },
    );

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/^Only 10 of /)).toHaveTextContent(
      'Only 10 of VITC-100 can go: 40 are held for SO-000004. Ship that order first, or lend what can go.',
    );
    expect(
      within(dialog).getByRole('button', { name: 'Hand over' }),
    ).toBeDisabled();
    expect(
      within(dialog).queryByRole('button', { name: 'Edit the record' }),
    ).not.toBeInTheDocument();
  });
});

describe('HandOverDialog, Raise and hand over now, a short shelf (review 9, K7)', () => {
  it('says to lend less, never to edit a record that does not exist yet', async () => {
    const short: LentRecordHandOver = {
      ...SHORT,
      lines: [{ ...SHORT.lines[0]!, expiresBeforeDue: null, lasting: null }],
    };
    server.use(
      http.post('/api/v1/lent-records/hand-over-now/places', () =>
        HttpResponse.json(AT_MAIN),
      ),
      http.post('/api/v1/lent-records/hand-over-now/preview', () =>
        HttpResponse.json({ handOver: short }),
      ),
    );
    renderWithAuth(
      <MemoryRouter>
        <HandOverDialog
          draft={{
            body: {
              expectedBack: '2099-12-19',
              lines: [{ variantId: 'variant-lotted', quantity: '12' }],
            },
            items: { 'line-1': 'Vitamin C 500 mg, 100 ct' },
          }}
          onClose={() => undefined}
          onHandedOver={() => Promise.resolve()}
        />
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move', 'locations.view'] },
    );

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(/^VITC-100 is 7 short here/),
    ).toHaveTextContent(
      'VITC-100 is 7 short here. Lend less, choose another place, or wait for stock.',
    );
  });
});

describe('HandOverDialog, one site a hand-over (review 38, K30)', () => {
  /** Shelf 1-A at Main Site holds 5 of the 12; Shelf O at Office, 7. */
  const SPLIT = placesOf(
    place('shelf-1a', '5.0000', {
      locationName: 'Shelf 1-A',
      locationPath: ['Main Site'],
    }),
    place('shelf-o', '7.0000', {
      locationName: 'Shelf O',
      locationPath: ['Office'],
    }),
  );

  const FIVE: LentRecordHandOver = {
    ...SHORT,
    lines: [
      {
        ...SHORT.lines[0]!,
        piles: [pile({ onHand: '5.0000', take: '5.0000' })],
        shortBy: '7.0000',
        lasting: '5.0000',
        expiresBeforeDue: null,
      },
    ],
  };

  it('says under a line short here that another site holds the rest, and what to do', async () => {
    server.use(http.get('/api/v1/locations', () => HttpResponse.json(TREE)));
    renderDialog(FIVE, [], SPLIT);

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(/^VITC-100 is 7 short here/),
    ).toBeVisible();
    expect(
      await within(dialog).findByText(/^One hand-over takes from one site/),
    ).toHaveTextContent(
      'One hand-over takes from one site. Office holds the rest: move it here first, or lend what is here and raise a second record.',
    );
  });

  it('says an item has none at the place chosen, in place of an empty table', async () => {
    const user = userEvent.setup();
    server.use(http.get('/api/v1/locations', () => HttpResponse.json(TREE)));
    renderDialog(
      {
        ...FIVE,
        lines: [{ ...FIVE.lines[0]!, piles: [], shortBy: '12.0000' }],
      },
      [],
      SPLIT,
    );

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/^None of/)).toHaveTextContent(
      'None of VITC-100 is at Main Site › Shelf 1-A.',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Choose the lots by hand' }),
    );
    expect(within(dialog).queryByRole('table')).not.toBeInTheDocument();
    expect(within(dialog).getByText(/^None of/)).toHaveTextContent(
      'None of VITC-100 is at Main Site › Shelf 1-A.',
    );
  });
});

describe('HandOverDialog for a consignment record (ADR-099, amended, R3; CS3a)', () => {
  /** A store that asks 60 days left; VC-0301 has fewer. */
  const CONSIGNED = {
    ...RECORD,
    number: 'CSG-000003',
    kind: 'consignment',
    minDaysLeft: 60,
  } as LentRecordDetail;

  // In French « ce bon », never « ce prêt » (second review 2-16; Ⓘ).
  it('says in French that no lot can be proposed for « ce bon », never « ce prêt », with places by hand only', async () => {
    server.use(http.get('/api/v1/locations', () => HttpResponse.json(TREE)));
    renderDialog(
      WHOLE,
      [],
      placesOf(
        byHand('shelf-1b', '12.0000', {
          locationName: 'Shelf 1-B',
          locationPath: ['Main Site'],
        }),
      ),
      CONSIGNED,
      undefined,
      undefined,
      { locale: 'fr-CA', messages: fr },
    );

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(/^Aucun lot ne peut être proposé/),
    ).toHaveTextContent(
      'Aucun lot ne peut être proposé pour ce bon. Choisissez un emplacement et les lots à la main.',
    );
    expect(dialog).not.toHaveTextContent(/ce prêt/);
  });

  it('says under Take from what the store needs, never “due back”, the line short in its days, and above the proposal the lot left out with its days (words ⑤ and ㉞)', async () => {
    const sent: unknown[] = [];
    renderDialog(SHORT_FOR_STORE, sent, AT_MAIN, CONSIGNED);

    const dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(
        'The store needs 60 days left: a lot with fewer is not taken unless you choose it.',
      ),
    ).toBeVisible();
    // The short line and the proposal's rule come with the proposal, read
    // once Take from has chosen its place, after the line above: waited
    // for, so a slow read under load cannot fail it (CS45a).
    await waitFor(() =>
      expect(dialog).toHaveTextContent(
        'Only 5 of 12 have the 60 days left the store needs. Choose the other 7 by hand.',
      ),
    );
    expect(dialog).toHaveTextContent(
      'Earliest expiry first. An expired lot is never proposed.',
    );
    expect(dialog).not.toHaveTextContent(/due back/);
    // Review 48, words ㉞: the lot left out, named once above the proposal.
    expect(within(dialog).getAllByText(/^Not proposed: /)).toHaveLength(1);
    expect(
      within(dialog)
        .getByText(/^Not proposed: /)
        .closest('[role="alert"]'),
    ).toHaveTextContent(
      'Not proposed: VC-0301 has 20 days left, fewer than the 60 the store needs.',
    );
  });

  it('marks a lot with too few days left for the store as soon as it is listed by hand, and once chosen says to check with the store first (words ㉟; review 48)', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    renderDialog(SHORT_FOR_STORE, sent, AT_MAIN, CONSIGNED);

    const dialog = await screen.findByRole('dialog');
    await user.click(
      await within(dialog).findByRole('button', {
        name: 'Choose the lots by hand',
      }),
    );
    // Marked short as soon as listed, before a figure is typed (review 48).
    expect(
      within(within(dialog).getByRole('table')).getByText(
        'Fewer than 60 days left',
      ),
    ).toBeVisible();
    await user.type(
      within(dialog).getByRole('textbox', {
        name: 'Take VC-0301 from Main Site › Shelf 1-A',
      }),
      '7',
    );
    expect(
      within(dialog).getByText(/has fewer than 60 days left/),
    ).toHaveTextContent(
      'VC-0301 has fewer than 60 days left, which the store needs. Check with the store, or with whoever deals with it, before you hand it over. History and the paper will say so.',
    );
  });
});
