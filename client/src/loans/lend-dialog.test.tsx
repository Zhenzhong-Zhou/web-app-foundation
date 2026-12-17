import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { LentRecordDetail, LentRecordHandOver } from '../api/types.gen';
import { ToastProvider } from '../components/toast-provider';
import { partnerRow } from '../test/factories';
import { apiError } from '../test/handlers';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { LendDialog, type LentItem } from './lend-dialog';

/** What a POST or PATCH sent, in order. */
let sent: unknown[] = [];

beforeEach(() => {
  sent = [];
  server.use(
    http.get('/api/v1/partners', () =>
      HttpResponse.json([
        partnerRow({ id: 'acme', name: 'Acme Retail' }),
        partnerRow({ id: 'gone', name: 'Gone Ltd', isActive: false }),
      ]),
    ),
    // Stock's Free for the plain widget: 3 each.
    http.get('/api/v1/stock/by-code', () =>
      HttpResponse.json({
        entries: [
          {
            variantId: 'variant-plain',
            free: '3',
            held: '0',
            unitOfMeasure: 'each',
          },
        ],
        nextCursor: null,
      }),
    ),
    http.post('/api/v1/lent-records', async ({ request }) => {
      sent.push(await request.json());
      return HttpResponse.json(
        { lentRecord: { id: 'lr-1', number: 'LN-000001' } },
        { status: 201 },
      );
    }),
  );
});

function renderDialog(item?: LentItem, kind?: 'consignment') {
  return renderWithAuth(
    <MemoryRouter initialEntries={['/lent-records']}>
      <Routes>
        <Route
          path="/lent-records"
          element={
            <LendDialog item={item} kind={kind} onClose={() => undefined} />
          }
        />
        <Route path="/lent-records/:id" element={<p>The record</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

async function chooseWhy(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('combobox', { name: 'Why' }));
  await user.click(await screen.findByRole('option', { name: 'For a show' }));
}

describe('LendDialog', () => {
  it('opens on Held by, a Stock row’s item filled in (ADR-099, the table’s rows 1 and 2)', async () => {
    renderDialog({ variantId: 'variant-plain', sku: 'PLAIN-1' });

    expect(
      screen.getByRole('radio', { name: 'A customer or supplier' }),
    ).toHaveFocus();
    await waitFor(
      () =>
        expect(screen.getByRole('combobox', { name: 'Item' })).toHaveValue(
          'Plain Widget · PLAIN-1',
        ),
      { timeout: 3000 },
    );
  });

  it('raises items and quantities with the holder, why and the day, more than is free one amber line that does not stop it, and opens the record (R2)', async () => {
    const user = userEvent.setup();
    renderDialog({ variantId: 'variant-plain', sku: 'PLAIN-1' });

    await user.click(
      screen.getByRole('combobox', { name: 'Customer or supplier' }),
    );
    // A retired partner is never offered (ADR-026).
    expect(
      screen.queryByRole('option', { name: /Gone Ltd/ }),
    ).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    await chooseWhy(user);
    await user.type(screen.getByLabelText(/^Expected back/), '2099-12-19');
    await user.type(screen.getByLabelText('Contact'), 'Li Wei');
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '5');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Only 3 each of PLAIN-1 are free now. It can still be raised',
    );

    await user.click(screen.getByRole('button', { name: 'Raise' }));

    expect(await screen.findByText('The record')).toBeVisible();
    expect(sent).toEqual([
      {
        partnerId: 'acme',
        purpose: 'show',
        expectedBack: '2099-12-19',
        contact: 'Li Wei',
        lines: [{ variantId: 'variant-plain', quantity: '5' }],
      },
    ]);
  });

  it('says under the item how many confirmed orders hold, so they are not free (review 43’s 15, K31)', async () => {
    server.use(
      http.get('/api/v1/stock/by-code', () =>
        HttpResponse.json({
          entries: [
            {
              variantId: 'variant-plain',
              free: '0',
              held: '538.0000',
              unitOfMeasure: 'each',
            },
          ],
          nextCursor: null,
        }),
      ),
    );
    renderDialog({ variantId: 'variant-plain', sku: 'PLAIN-1' });

    expect(
      await screen.findByText(
        '538 are held for confirmed orders, so they are not free.',
      ),
    ).toBeVisible();
  });

  it('never says 0 free for an item the read did not reach, past 100 codes, and asks for it by its code (review 54)', async () => {
    const asked: URL[] = [];
    server.use(
      http.get('/api/v1/stock/by-code', ({ request }) => {
        asked.push(new URL(request.url));
        // 100 other codes of the product, and more after them.
        return HttpResponse.json({ entries: [], nextCursor: 'more' });
      }),
    );
    renderDialog({ variantId: 'variant-plain', sku: 'PLAIN-1' });

    await vi.waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]!.searchParams.get('search')).toBe('PLAIN-1');
    const free = screen.getByText('Free now').nextElementSibling!;
    await vi.waitFor(() => expect(free).toHaveTextContent('—'));
    expect(screen.queryByText(/^0/)).toBeNull();
  });

  it('says nothing of holds where none hold any', async () => {
    renderDialog({ variantId: 'variant-plain', sku: 'PLAIN-1' });

    expect(await screen.findByText('3 each')).toBeVisible();
    expect(screen.queryByText(/held for confirmed orders/)).toBeNull();
  });

  it('says who can raise it where the partners are refused, Our own people still there to choose (review 36)', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/partners', () =>
        apiError(403, 'You don’t have permission to do this.'),
      ),
    );
    renderDialog({ variantId: 'variant-plain', sku: 'PLAIN-1' });

    await user.click(
      screen.getByRole('combobox', { name: 'Customer or supplier' }),
    );
    expect(
      await screen.findByText(
        'You can’t see customers and suppliers. Someone who can see them can raise this, or choose Our own people.',
      ),
    ).toBeVisible();
    expect(screen.queryByText('No matching partners')).toBeNull();
    expect(
      screen.getByRole('radio', { name: /^Our own people/ }),
    ).toBeEnabled();
  });

  // Review 49, words ㊱: Consign… has no Our own people, so it says only
  // who can raise it.
  it('says on Consign…’s Held by, where the partners are refused, that no store can be chosen and who can raise it, never Our own people', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/partners', () =>
        apiError(403, 'You don’t have permission to do this.'),
      ),
    );
    renderDialog(undefined, 'consignment');

    await user.click(screen.getByRole('combobox', { name: 'Held by' }));
    expect(
      await screen.findByText(
        'You can’t see customers and suppliers, so you can’t choose a store. Someone who can see them can raise this.',
      ),
    ).toBeVisible();
    expect(screen.queryByText(/Our own people/)).toBeNull();
    expect(screen.queryByRole('radio', { name: /^Our own people/ })).toBeNull();
  });

  it('from a lot’s page, keeps the lot as asked for and sends it with the line (D7a, S18a)', async () => {
    const user = userEvent.setup();
    renderDialog({
      variantId: 'variant-plain',
      sku: 'PLAIN-1',
      lot: { id: 'lot-402', code: 'VC-0402' },
    });

    expect(screen.getByText(/^Asked for: lot/)).toHaveTextContent(
      'Asked for: lot VC-0402',
    );
    await user.click(
      screen.getByRole('combobox', { name: 'Customer or supplier' }),
    );
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    await chooseWhy(user);
    await user.type(screen.getByLabelText(/^Expected back/), '2099-12-19');
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '2');
    await user.click(screen.getByRole('button', { name: 'Raise' }));

    expect(await screen.findByText('The record')).toBeVisible();
    expect(sent).toEqual([
      {
        partnerId: 'acme',
        purpose: 'show',
        expectedBack: '2099-12-19',
        lines: [
          { variantId: 'variant-plain', quantity: '2', askedLotId: 'lot-402' },
        ],
      },
    ]);
  });

  it('from a Stock row, keeps its place as asked for, shown with Remove, and sends it; removed, sends none (S30a)', async () => {
    const user = userEvent.setup();
    const item = { variantId: 'variant-plain', sku: 'PLAIN-1' };
    const view = renderWithAuth(
      <MemoryRouter initialEntries={['/lent-records']}>
        <Routes>
          <Route
            path="/lent-records"
            element={
              <LendDialog
                item={{ ...item, placeId: 'location-a' }}
                onClose={() => undefined}
              />
            }
          />
          <Route path="/lent-records/:id" element={<p>The record</p>} />
        </Routes>
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move', 'locations.view'] },
    );

    expect(await screen.findByText(/^Asked for: from/)).toHaveTextContent(
      'Asked for: from Main Site (MAIN)',
    );
    await user.click(
      screen.getByRole('combobox', { name: 'Customer or supplier' }),
    );
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    await chooseWhy(user);
    await user.type(screen.getByLabelText(/^Expected back/), '2099-12-19');
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '2');
    await user.click(screen.getByRole('button', { name: 'Raise' }));

    expect(await screen.findByText('The record')).toBeVisible();
    expect(sent).toEqual([
      expect.objectContaining({
        lines: [{ variantId: 'variant-plain', quantity: '2' }],
        askedLocationId: 'location-a',
      }),
    ]);
    view.unmount();

    // Removed: the record asks for no place.
    sent = [];
    renderWithAuth(
      <MemoryRouter initialEntries={['/lent-records']}>
        <Routes>
          <Route
            path="/lent-records"
            element={
              <LendDialog
                item={{ ...item, placeId: 'location-a' }}
                onClose={() => undefined}
              />
            }
          />
          <Route path="/lent-records/:id" element={<p>The record</p>} />
        </Routes>
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move', 'locations.view'] },
    );
    await screen.findByText(/^Asked for: from/);
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.queryByText(/^Asked for: from/)).not.toBeInTheDocument();
    await user.click(
      screen.getByRole('combobox', { name: 'Customer or supplier' }),
    );
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    await chooseWhy(user);
    await user.type(screen.getByLabelText(/^Expected back/), '2099-12-19');
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '2');
    await user.click(screen.getByRole('button', { name: 'Raise' }));
    expect(await screen.findByText('The record')).toBeVisible();
    expect(sent).toEqual([
      expect.not.objectContaining({ askedLocationId: expect.anything() }),
    ]);
  });

  it('says in its item list what is on hand of each item, those with none after the rest and still there to choose, and once one is chosen how much of it is not usable (S33a)', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/v1/lent-records/items-on-hand', () =>
        HttpResponse.json({
          items: [
            {
              variantId: 'variant-lotted',
              onHand: '12.0000',
              notUsable: '12.0000',
            },
          ],
        }),
      ),
    );
    renderDialog();

    await user.click(screen.getByRole('combobox', { name: 'Item' }));
    await waitFor(() =>
      expect(screen.getAllByRole('option')[0]).toHaveTextContent('12 on hand'),
    );
    const options = screen.getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      'Tracked Supplement (60ct) · LOTTED-112 on hand',
      'Plain Widget · PLAIN-10 on hand',
    ]);
    // The figure is part of the row's name, and an empty one is no less a
    // choice.
    expect(
      screen.getByRole('option', { name: /PLAIN-1 0 on hand/ }),
    ).not.toHaveAttribute('aria-disabled', 'true');
    // The type is the group's heading, no longer each row's.
    expect(screen.getByText('Products')).toBeInTheDocument();

    await user.click(options[0]!);
    expect(
      await screen.findByText(
        '12 more on hand but not usable: expired, or at a place not available.',
      ),
    ).toBeVisible();
  });

  it('sends our own people in their words, with no partner (Q3a)', async () => {
    const user = userEvent.setup();
    renderDialog({ variantId: 'variant-plain', sku: 'PLAIN-1' });

    await user.click(
      screen.getByRole('radio', {
        name: 'Our own people, at a show or on the road',
      }),
    );
    await user.type(
      screen.getByRole('textbox', { name: 'Who and where' }),
      'Maria, sales car',
    );
    await chooseWhy(user);
    await user.type(screen.getByLabelText(/^Expected back/), '2099-12-19');
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '1');
    await user.click(screen.getByRole('button', { name: 'Raise' }));

    await screen.findByText('The record');
    expect(sent).toEqual([
      {
        whoAndWhere: 'Maria, sales car',
        purpose: 'show',
        expectedBack: '2099-12-19',
        lines: [{ variantId: 'variant-plain', quantity: '1' }],
      },
    ]);
  });

  it('refuses a missing holder, a day already past and an item twice at their fields, nothing sent (R2)', async () => {
    const user = userEvent.setup();
    renderDialog({ variantId: 'variant-plain', sku: 'PLAIN-1' });

    await chooseWhy(user);
    await user.type(screen.getByLabelText(/^Expected back/), '2020-01-01');
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '1');
    await user.click(screen.getByRole('button', { name: 'Add another item' }));
    const items = screen.getAllByRole('combobox', { name: 'Item' });
    await user.click(items[1]!);
    await user.click(await screen.findByRole('option', { name: /PLAIN-1/ }));
    await user.type(
      screen.getAllByRole('textbox', { name: 'Quantity' })[1]!,
      '2',
    );
    await user.click(screen.getByRole('button', { name: 'Raise' }));

    const holder = screen.getByRole('combobox', {
      name: 'Customer or supplier',
    });
    expect(holder).toHaveFocus();
    expect(holder).toHaveAccessibleDescription('Choose who holds the goods.');
    expect(screen.getByLabelText(/^Expected back/)).toHaveAccessibleDescription(
      'Choose today or a later day.',
    );
    expect(
      screen.getAllByRole('combobox', { name: 'Item' })[1],
    ).toHaveAccessibleDescription(
      'PLAIN-1 is on this record already. Put all of it on one line.',
    );
    expect(sent).toEqual([]);
  });

  it('changes a record still to hand over, its fields as they stand, by one PATCH of what it has (R2)', async () => {
    const user = userEvent.setup();
    let saved = false;
    server.use(
      http.patch('/api/v1/lent-records/lr-12', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const record = {
      id: 'lr-12',
      number: 'LN-000012',
      status: 'to_hand_over',
      partnerId: 'acme',
      partnerName: 'Acme Retail',
      whoAndWhere: null,
      purpose: 'show',
      contact: 'Li Wei',
      expectedBack: '2099-12-19',
      theirReference: null,
      note: null,
      takeBacks: [],
      undoneTakeBacks: [],
      closes: [],
      undoneCloses: [],
      lines: [
        {
          id: 'line-1',
          variantId: 'variant-plain',
          productId: 'product-plain',
          sku: 'PLAIN-1',
          description: 'Plain Widget',
          quantity: '12.0000',
        },
      ],
    } as unknown as LentRecordDetail;
    renderWithAuth(
      <MemoryRouter>
        <LendDialog
          record={record}
          onClose={() => undefined}
          onSaved={() => {
            saved = true;
          }}
        />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('dialog', { name: 'Edit LN-000012' }),
    ).toBeVisible();
    const quantity = screen.getByRole('textbox', { name: 'Quantity' });
    expect(quantity).toHaveValue('12.0000');
    await user.clear(quantity);
    await user.type(quantity, '9');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await expect.poll(() => saved).toBe(true);
    expect(sent).toEqual([
      {
        partnerId: 'acme',
        purpose: 'show',
        expectedBack: '2099-12-19',
        contact: 'Li Wei',
        theirReference: '',
        note: '',
        // The line by its id, so its History stays (review 2).
        lines: [{ id: 'line-1', variantId: 'variant-plain', quantity: '9' }],
        // No place asked for, said as it stands (S30a).
        askedLocationId: null,
      },
    ]);
  });

  // Review 23: Edit of a consignment record says so after the save.
  it('says Consignment record saved. after Edit of a consignment record', async () => {
    const user = userEvent.setup();
    let saved = false;
    server.use(
      http.patch(
        '/api/v1/lent-records/lr-13',
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    const record = {
      id: 'lr-13',
      number: 'CSG-000003',
      kind: 'consignment',
      status: 'to_hand_over',
      partnerId: 'acme',
      partnerName: 'Acme Retail',
      whoAndWhere: null,
      purpose: null,
      contact: null,
      expectedBack: '2099-12-19',
      theirReference: null,
      note: null,
      takeBacks: [],
      undoneTakeBacks: [],
      closes: [],
      undoneCloses: [],
      lines: [
        {
          id: 'line-1',
          variantId: 'variant-plain',
          productId: 'product-plain',
          sku: 'PLAIN-1',
          description: 'Plain Widget',
          quantity: '12.0000',
        },
      ],
    } as unknown as LentRecordDetail;
    renderWithAuth(
      <MemoryRouter>
        <ToastProvider>
          <LendDialog
            record={record}
            onClose={() => undefined}
            onSaved={() => {
              saved = true;
            }}
          />
        </ToastProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await expect.poll(() => saved).toBe(true);
    // The dialog stays open here, so the toast is under its aria-hidden.
    expect(
      await screen.findByRole('status', { hidden: true }),
    ).toHaveTextContent('Consignment record saved.');
  });

  it('keeps a line History names in Edit: its item read-only, Remove off yet reached by the keyboard, and why beside the line (2nd 5, S46a, S47a)', async () => {
    const user = userEvent.setup();
    const line = (id: string, variant: string, sku: string) => ({
      id,
      variantId: `variant-${variant}`,
      productId: `product-${variant}`,
      sku,
      description: sku,
      quantity: '2.0000',
    });
    const record = {
      id: 'lr-12',
      number: 'LN-000012',
      status: 'to_hand_over',
      partnerId: 'acme',
      partnerName: 'Acme Retail',
      whoAndWhere: null,
      purpose: 'show',
      contact: null,
      expectedBack: '2099-12-19',
      theirReference: null,
      note: null,
      lines: [
        line('line-1', 'plain', 'PLAIN-1'),
        line('line-2', 'lotted', 'LOTTED-1'),
      ],
      takeBacks: [],
      closes: [],
      undoneCloses: [],
      // A take-back of PLAIN-1, undone: History names its line.
      undoneTakeBacks: [{ piles: [{ lineId: 'line-1' }] }],
    } as unknown as LentRecordDetail;
    renderWithAuth(
      <MemoryRouter>
        <LendDialog
          record={record}
          onClose={() => undefined}
          onSaved={() => undefined}
        />
      </MemoryRouter>,
    );

    const words =
      'PLAIN-1 can’t be removed: History holds a step for it that was undone. Change its quantity, or cancel this record and start a new one.';
    expect(screen.getByText(/can’t be removed/)).toHaveTextContent(words);
    const [plain, lotted] = screen.getAllByRole('combobox', { name: 'Item' });
    expect(plain).toHaveAttribute('readonly');
    expect(lotted).not.toHaveAttribute('readonly');

    const remove = screen.getByRole('button', { name: 'Remove PLAIN-1' });
    expect(remove).toHaveAttribute('aria-disabled', 'true');
    expect(remove).toHaveAccessibleDescription(words);
    remove.focus();
    expect(remove).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getAllByRole('combobox', { name: 'Item' })).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Remove LOTTED-1' }));
    expect(screen.getAllByRole('combobox', { name: 'Item' })).toHaveLength(1);
  });

  it('removes the lot asked for in Edit, the line sent without it (S18a)', async () => {
    const user = userEvent.setup();
    server.use(
      http.patch('/api/v1/lent-records/lr-12', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const record = {
      id: 'lr-12',
      number: 'LN-000012',
      status: 'to_hand_over',
      partnerId: 'acme',
      partnerName: 'Acme Retail',
      whoAndWhere: null,
      purpose: 'show',
      contact: null,
      expectedBack: '2099-12-19',
      theirReference: null,
      note: null,
      takeBacks: [],
      undoneTakeBacks: [],
      closes: [],
      undoneCloses: [],
      lines: [
        {
          id: 'line-1',
          variantId: 'variant-plain',
          productId: 'product-plain',
          sku: 'PLAIN-1',
          description: 'Plain Widget',
          quantity: '12.0000',
          askedLotId: 'lot-402',
          askedLotCode: 'VC-0402',
        },
      ],
    } as unknown as LentRecordDetail;
    let saved = false;
    renderWithAuth(
      <MemoryRouter>
        <LendDialog
          record={record}
          onClose={() => undefined}
          onSaved={() => {
            saved = true;
          }}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/^Asked for: lot/)).toHaveTextContent(
      'Asked for: lot VC-0402',
    );
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    expect(screen.queryByText(/^Asked for: lot/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await expect.poll(() => saved).toBe(true);
    expect(sent).toEqual([
      expect.objectContaining({
        lines: [
          { id: 'line-1', variantId: 'variant-plain', quantity: '12.0000' },
        ],
      }),
    ]);
  });

  it('raises and hands over in one save: the fields checked first, Hand over’s proposal for the lines held, Cancel back to the fields as they were, then one POST and the record (Q4b)', async () => {
    const asked: unknown[] = [];
    const plan: LentRecordHandOver = {
      fromLocationId: 'location-a',
      expectedBack: '2099-12-19',
      lines: [
        {
          lineId: 'variant-plain',
          variantId: 'variant-plain',
          sku: 'PLAIN-1',
          quantity: '2.0000',
          tracksLots: false,
          askedLot: null,
          piles: [
            {
              lotId: null,
              lotCode: null,
              expiresAt: null,
              expiry: 'none',
              locationId: 'shelf-1a',
              locationName: 'Shelf 1-A',
              locationCode: null,
              locationPath: ['Main Site'],
              onHand: '3.0000',
              take: '2.0000',
              expired: false,
              expiresBeforeDue: false,
              asked: false,
            },
          ],
          shortBy: null,
          lasting: null,
          expiresBeforeDue: null,
          expired: null,
        },
      ],
    } as LentRecordHandOver;
    server.use(
      // Take from's places for the lines held: Main Site, all of it.
      http.post('/api/v1/lent-records/hand-over-now/places', () =>
        HttpResponse.json({
          lines: [
            { lineId: 'variant-plain', sku: 'PLAIN-1', quantity: '2.0000' },
          ],
          places: [
            {
              locationId: 'location-a',
              locationName: 'Main Site',
              locationCode: 'MAIN',
              locationPath: [],
              type: 'site',
              hasPlacesInside: false,
              isAvailable: true,
              listed: true,
              lines: [{ lineId: 'variant-plain', canHandOver: '2.0000' }],
            },
          ],
        }),
      ),
      http.post(
        '/api/v1/lent-records/hand-over-now/preview',
        async ({ request }) => {
          asked.push(await request.json());
          return HttpResponse.json({ handOver: plan });
        },
      ),
      http.post('/api/v1/lent-records/hand-over-now', async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(
          {
            lentRecord: {
              id: 'lr-1',
              number: 'LN-000001',
              partnerName: 'Acme Retail',
              whoAndWhere: null,
            },
          },
          { status: 201 },
        );
      }),
    );
    const user = userEvent.setup();
    renderWithAuth(
      <MemoryRouter initialEntries={['/lent-records']}>
        <Routes>
          <Route
            path="/lent-records"
            element={
              <LendDialog
                item={{ variantId: 'variant-plain', sku: 'PLAIN-1' }}
                onClose={() => undefined}
              />
            }
          />
          <Route path="/lent-records/:id" element={<p>The record</p>} />
        </Routes>
      </MemoryRouter>,
      { permissions: ['stock.view', 'stock.move', 'locations.view'] },
    );

    // Checked as Raise checks: nothing asked while a field is missing.
    await user.click(
      screen.getByRole('button', { name: 'Raise and hand over now' }),
    );
    expect(
      await screen.findByText('Choose who holds the goods.'),
    ).toBeVisible();
    expect(asked).toEqual([]);

    await user.click(
      screen.getByRole('combobox', { name: 'Customer or supplier' }),
    );
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    await chooseWhy(user);
    await user.type(screen.getByLabelText(/^Expected back/), '2099-12-19');
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '2');
    await user.click(
      screen.getByRole('button', { name: 'Raise and hand over now' }),
    );

    // Hand over's step, for the lines held: no paper before the record.
    expect(
      await screen.findByRole('heading', { name: 'Raise and hand over now' }),
    ).toBeVisible();
    expect(
      await screen.findByText('Plain Widget · 2 to hand over', {
        exact: false,
      }),
    ).toBeVisible();
    expect(asked).toEqual([
      {
        fromLocationId: 'location-a',
        expectedBack: '2099-12-19',
        lines: [{ variantId: 'variant-plain', quantity: '2' }],
      },
    ]);
    expect(
      screen.queryByRole('link', { name: 'Print the paper' }),
    ).not.toBeInTheDocument();

    // Cancel goes back to the fields, as they were.
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      await screen.findByRole('textbox', { name: 'Quantity' }),
    ).toHaveValue('2');
    await user.click(
      screen.getByRole('button', { name: 'Raise and hand over now' }),
    );
    await screen.findByText('Plain Widget · 2 to hand over', { exact: false });
    await user.type(screen.getByLabelText('Received by'), 'Li Wei');
    await user.click(screen.getByRole('button', { name: 'Hand over' }));

    expect(await screen.findByText('The record')).toBeVisible();
    expect(sent).toEqual([
      {
        partnerId: 'acme',
        purpose: 'show',
        expectedBack: '2099-12-19',
        lines: [{ variantId: 'variant-plain', quantity: '2' }],
        fromLocationId: 'location-a',
        receivedBy: 'Li Wei',
      },
    ]);
  });
});

describe('LendDialog as Consign… (ADR-099, amended, R2, R9)', () => {
  it('raises a consignment record: Held by a partner and first, no why, the day worded Next report due, no Raise and hand over now', async () => {
    const user = userEvent.setup();
    renderDialog({ variantId: 'variant-plain', sku: 'PLAIN-1' }, 'consignment');

    expect(screen.getByRole('heading', { name: 'Consign' })).toBeVisible();
    const holder = screen.getByRole('combobox', { name: 'Held by' });
    expect(holder).toHaveFocus();
    expect(screen.queryByRole('radio')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('combobox', { name: 'Why' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Raise and hand over now' }),
    ).not.toBeInTheDocument();

    // Each refused at its field, nothing sent: no store, no day.
    await user.type(screen.getByRole('textbox', { name: 'Quantity' }), '5');
    await user.click(screen.getByRole('button', { name: 'Raise' }));
    expect(holder).toHaveFocus();
    expect(holder).toHaveAccessibleDescription('Choose who holds the goods.');
    expect(
      screen.getByLabelText(/^Next report due/),
    ).toHaveAccessibleDescription(
      'Choose the day the store’s next report is due.',
    );
    expect(sent).toEqual([]);

    await user.click(holder);
    await user.click(await screen.findByRole('option', { name: /Acme/ }));
    await user.type(screen.getByLabelText(/^Next report due/), '2099-12-19');
    await user.click(screen.getByRole('button', { name: 'Raise' }));

    expect(await screen.findByText('The record')).toBeVisible();
    expect(sent).toEqual([
      {
        partnerId: 'acme',
        kind: 'consignment',
        expectedBack: '2099-12-19',
        lines: [{ variantId: 'variant-plain', quantity: '5' }],
      },
    ]);
  });
});
