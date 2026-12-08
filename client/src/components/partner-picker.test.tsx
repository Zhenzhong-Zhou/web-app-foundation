import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { useIntl } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';

import type { Partner } from '../api/types.gen';
import type { OrderDirection, PartnerKind } from '../lib/api-names';
import { FIRST_FOR } from '../lib/partner-kinds';
import { partnerRow } from '../test/factories';
import { server } from '../test/setup';
import { notYetLine } from './not-yet-line';
import { PartnerPicker } from './partner-picker';

function partner(
  id: string,
  name: string,
  code: string | null = null,
  counts: { customer?: boolean; supplier?: boolean } = {},
) {
  return partnerRow({
    id,
    name,
    code,
    countsAsCustomer: counts.customer ?? false,
    countsAsSupplier: counts.supplier ?? false,
  });
}

const ACME = partner('partner-acme', 'Acme Supplies', 'ACME');
const MINGDE = partner('partner-mingde', '明德药房');
const PARTNERS = [ACME, MINGDE];

function renderPicker({
  none,
  value = '',
  onChange = vi.fn(),
}: { none?: string; value?: string; onChange?: () => void } = {}) {
  render(
    <PartnerPicker
      id="picker"
      label="Partner"
      options={PARTNERS}
      none={none}
      value={value}
      onChange={onChange}
    />,
  );

  return { onChange };
}

/** Each search the picker asks, and the answer `rows` gives it. */
function serve(rows: (search: string) => Promise<Partner[]>) {
  const asked: string[] = [];
  server.use(
    http.get('/api/v1/partners', async ({ request }) => {
      const search = new URL(request.url).searchParams.get('search') ?? '';
      asked.push(search);
      return HttpResponse.json(await rows(search));
    }),
  );
  return asked;
}

const box = () => screen.getByRole('combobox', { name: 'Partner' });
const shown = () =>
  within(screen.getByRole('listbox'))
    .getAllByRole('option')
    .map((option) => option.textContent);

/**
 * Searched on the server (ADR-056, amended), as the item pickers are
 * (usePickerSearch, whose late answer VariantPicker's tests drop): what the
 * form gives until something is typed, then the server's answer, in its
 * order.
 */
describe('PartnerPicker', () => {
  it('lists what it is given before anything is typed, and asks nothing', async () => {
    const user = userEvent.setup();
    const asked = serve(async () => []);
    renderPicker();

    await user.click(box());

    expect(shown()).toEqual(['Acme Supplies (ACME)', '明德药房']);
    expect(asked).toEqual([]);
  });

  // A retired partner the server finds stays out: the form left it out.
  it('asks once typing stops, and lists the answer in its order, within what it was given', async () => {
    const user = userEvent.setup();
    const retired = {
      ...partner('partner-old', 'Mingde Old'),
      isActive: false,
    };
    const asked = serve(async () => [MINGDE, retired, ACME]);
    const { onChange } = renderPicker();

    await user.type(box(), 'mingde');

    expect(
      await screen.findByRole('option', { name: '明德药房' }),
    ).toBeVisible();
    expect(asked).toEqual(['mingde']);
    expect(shown()).toEqual(['明德药房', 'Acme Supplies (ACME)']);

    await user.click(screen.getByRole('option', { name: '明德药房' }));

    expect(onChange).toHaveBeenCalledWith('partner-mingde');
  });

  it('says it is loading while it asks, and that nothing matches only from an answer', async () => {
    const user = userEvent.setup();
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    serve(async () => {
      await answered;
      return [];
    });
    renderPicker();

    await user.type(box(), '药');

    // In the popup's status, which a screen reader hears.
    expect(await screen.findByRole('status')).toHaveTextContent('Loading…');
    expect(screen.queryByText('No matching partners')).not.toBeInTheDocument();

    answer();

    expect(await screen.findByText('No matching partners')).toBeVisible();
  });

  /**
   * Plan run's "We make it ourselves" (#274): the field's value while no
   * partner is chosen, and a row of its own, first whatever is typed.
   */
  it('names the empty choice in words, as the value and as the first row', async () => {
    const user = userEvent.setup();
    serve(async () => [MINGDE]);
    const { onChange } = renderPicker({
      none: 'We make it ourselves',
      value: 'partner-acme',
    });

    await user.clear(box());
    await user.type(box(), 'mdyf');

    expect(
      await screen.findByRole('option', { name: '明德药房' }),
    ).toBeVisible();
    expect(shown()).toEqual(['We make it ourselves', '明德药房']);

    // Clearing the field reported none already; the row must too.
    vi.mocked(onChange).mockClear();
    await user.click(
      screen.getByRole('option', { name: 'We make it ourselves' }),
    );

    expect(onChange).toHaveBeenCalledWith('');
  });

  it('marks a partner’s option, so a browser translating the page leaves it as typed, and not the empty choice’s words (#245)', async () => {
    const user = userEvent.setup();
    serve(async () => []);
    renderPicker({ none: 'We make it ourselves' });

    await user.click(box());

    expect(
      screen.getByRole('option', { name: 'Acme Supplies (ACME)' }),
    ).toHaveAttribute('translate', 'no');
    expect(
      screen.getByRole('option', { name: 'We make it ourselves' }),
    ).not.toHaveAttribute('translate');
  });

  /**
   * A form that checks itself (#310, #818's R10): a picker it refuses is
   * marked invalid, the refusal's words read with it, as any field's.
   */
  it('is marked refused, its words read with it; its help alone marks nothing', () => {
    const { rerender } = render(
      <PartnerPicker
        id="picker"
        label="Supplier"
        options={PARTNERS}
        value=""
        onChange={vi.fn()}
        required
        error
        helperText="Choose a supplier."
      />,
    );
    const field = screen.getByRole('combobox', { name: 'Supplier' });

    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription('Choose a supplier.');

    rerender(
      <PartnerPicker
        id="picker"
        label="Supplier"
        options={PARTNERS}
        value=""
        onChange={vi.fn()}
        required
        helperText="First in the list: whoever this stock was received from."
      />,
    );

    expect(field).toHaveAttribute('aria-invalid', 'false');
    expect(field).toHaveAccessibleDescription(
      'First in the list: whoever this stock was received from.',
    );
  });

  it('shows the empty choice as the field’s value, never a blank', () => {
    renderPicker({ none: 'We make it ourselves' });

    expect(box()).toHaveValue('We make it ourselves');
  });
});

// The directory as the server sends it: by name, each with what it counts
// as by the server's one rule (#818's R5).
const SUPPLIES = partner('partner-acme-s', 'Acme Supplies', 'ACME', {
  supplier: true,
});
const CASC = partner('partner-casc', 'Cascade Botanicals', 'CASC', {
  supplier: true,
});
const CASCADIA = partner(
  'partner-cascadia',
  'Cascadia Natural Grocers',
  'CASCADIA',
  { customer: true },
);
const MINGDE_SHOP = partner('partner-mingde-c', '明德药房', null, {
  customer: true,
});
const PRAIRIE = partner(
  'partner-prairie',
  'Prairie Naturals Wholesale',
  'PRAIRIE',
  { customer: true, supplier: true },
);
const QUIET = partner('partner-quiet', 'Quiet Partner');
const DIRECTORY = [SUPPLIES, CASC, CASCADIA, MINGDE_SHOP, PRAIRIE, QUIET];

function renderFirst({
  first,
  options = DIRECTORY,
  none,
  suggested,
  value = '',
}: {
  first: PartnerKind;
  options?: Partner[];
  none?: string;
  suggested?: string;
  value?: string;
}) {
  const onChange = vi.fn();
  const submit = vi.fn((event: { preventDefault: () => void }) =>
    event.preventDefault(),
  );
  render(
    <form onSubmit={submit}>
      <PartnerPicker
        id="picker"
        label="Partner"
        options={options}
        first={first}
        none={none}
        suggested={suggested}
        value={value}
        onChange={onChange}
      />
      <button type="submit">Send</button>
    </form>,
  );

  return { onChange, submit };
}

/** The options under a heading, as a screen reader hears the group. */
const inGroup = (name: string) =>
  within(screen.getByRole('group', { name }))
    .getAllByRole('option')
    .map((option) => option.textContent);

/**
 * Whom it puts first (ADR-026, amended for #818, R6): the likely first
 * under their heading, the rest folded into one last row, opened in place;
 * typing draws both groups; a form's own first rows stay above them.
 */
describe('PartnerPicker, putting the likely first', () => {
  it.each([
    {
      first: 'customer' as const,
      heading: 'Customers',
      firsts: [
        'Cascadia Natural Grocers (CASCADIA)',
        '明德药房',
        'Prairie Naturals Wholesale (PRAIRIE)',
      ],
    },
    {
      first: 'supplier' as const,
      heading: 'Suppliers',
      firsts: [
        'Acme Supplies (ACME)',
        'Cascade Botanicals (CASC)',
        'Prairie Naturals Wholesale (PRAIRIE)',
      ],
    },
  ])(
    'puts the $heading first under their heading, in the order given, the rest folded into one last row with its count',
    async ({ first, heading, firsts }) => {
      const user = userEvent.setup();
      serve(async () => []);
      renderFirst({ first });

      await user.click(box());

      expect(inGroup(heading)).toEqual(firsts);
      expect(shown()).toEqual([...firsts, 'Other partners (3)']);
      expect(
        screen.getByRole('option', {
          name: 'Other partners (3), collapsed',
        }),
      ).toBeVisible();
      expect(
        screen.queryByRole('group', { name: 'Other partners' }),
      ).not.toBeInTheDocument();
    },
  );

  it('opens the others in place by a tap, under their heading, choosing nothing and staying open', async () => {
    const user = userEvent.setup();
    serve(async () => []);
    const { onChange } = renderFirst({ first: 'customer' });

    await user.click(box());
    await user.click(
      screen.getByRole('option', { name: 'Other partners (3), collapsed' }),
    );

    expect(inGroup('Other partners')).toEqual([
      'Acme Supplies (ACME)',
      'Cascade Botanicals (CASC)',
      'Quiet Partner',
    ]);
    expect(inGroup('Customers')).toHaveLength(3);
    expect(
      screen.queryByRole('option', { name: /collapsed/ }),
    ).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
    expect(box()).toHaveFocus();
  });

  /**
   * The row last highlighted is forgotten once the list closes: Enter in
   * the closed field sends the form, as without the fold (second review's
   * A of #818's).
   */
  it('sends the form on Enter once the list has closed, the folded row last under the pointer', async () => {
    const user = userEvent.setup();
    serve(async () => []);
    const { submit } = renderFirst({ first: 'customer' });

    await user.click(box());
    await user.hover(
      screen.getByRole('option', { name: 'Other partners (3), collapsed' }),
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.keyboard('{Enter}');

    expect(submit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('opens the others by Enter, the keyboard on the first of them, sending nothing', async () => {
    const user = userEvent.setup();
    serve(async () => []);
    const { onChange, submit } = renderFirst({ first: 'customer' });

    await user.click(box());
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}');

    expect(box()).toHaveAttribute(
      'aria-activedescendant',
      screen.getByRole('option', { name: 'Other partners (3), collapsed' }).id,
    );

    await user.keyboard('{Enter}');

    expect(inGroup('Other partners')).toHaveLength(3);
    await waitFor(() =>
      expect(box()).toHaveAttribute(
        'aria-activedescendant',
        screen.getByRole('option', { name: 'Acme Supplies (ACME)' }).id,
      ),
    );
    expect(submit).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();

    await user.keyboard('{ArrowDown}{Enter}');

    expect(onChange).toHaveBeenCalledWith('partner-casc');
    expect(submit).not.toHaveBeenCalled();
  });

  it('lists everyone in one run with no heading when nobody it is given is in the first group', async () => {
    const user = userEvent.setup();
    serve(async () => []);
    renderFirst({ first: 'customer', options: [SUPPLIES, CASC, QUIET] });

    await user.click(box());

    expect(shown()).toEqual([
      'Acme Supplies (ACME)',
      'Cascade Botanicals (CASC)',
      'Quiet Partner',
    ]);
    expect(screen.queryAllByRole('group')).toEqual([]);
  });

  // Folding one row behind one row hides nothing.
  it('lists one other partner under its heading rather than folding it', async () => {
    const user = userEvent.setup();
    serve(async () => []);
    renderFirst({ first: 'supplier', options: [SUPPLIES, CASC, QUIET] });

    await user.click(box());

    expect(inGroup('Suppliers')).toEqual([
      'Acme Supplies (ACME)',
      'Cascade Botanicals (CASC)',
    ]);
    expect(inGroup('Other partners')).toEqual(['Quiet Partner']);
  });

  it('lists the others opened when the partner chosen is among them', async () => {
    const user = userEvent.setup();
    serve(async () => []);
    renderFirst({ first: 'customer', value: QUIET.id });

    await user.click(box());

    expect(inGroup('Other partners')).toContain('Quiet Partner');
    expect(
      screen.getByRole('option', { name: 'Quiet Partner' }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  it('draws what is typed in the two groups, the server’s order kept in each, nothing folded', async () => {
    const user = userEvent.setup();
    const asked = serve(async () => [CASC, MINGDE_SHOP, QUIET, CASCADIA]);
    renderFirst({ first: 'customer' });

    await user.type(box(), 'cas');

    expect(
      await screen.findByRole('group', { name: 'Customers' }),
    ).toBeVisible();
    expect(asked).toEqual(['cas']);
    expect(inGroup('Customers')).toEqual([
      '明德药房',
      'Cascadia Natural Grocers (CASCADIA)',
    ]);
    expect(inGroup('Other partners')).toEqual([
      'Cascade Botanicals (CASC)',
      'Quiet Partner',
    ]);
    expect(
      screen.queryByRole('option', { name: /collapsed/ }),
    ).not.toBeInTheDocument();
  });

  /**
   * Plan run's "We make it ourselves" and the return's supplier from its
   * receipt: above the groups, and never repeated in one, typed or not.
   */
  it('keeps a form’s own first rows above the groups, never repeated in one', async () => {
    const user = userEvent.setup();
    serve(async () => [CASCADIA, CASC]);
    renderFirst({
      first: 'supplier',
      none: 'We make it ourselves',
      suggested: CASC.id,
    });

    await user.click(box());

    expect(shown()).toEqual([
      'We make it ourselves',
      'Cascade Botanicals (CASC)',
      'Acme Supplies (ACME)',
      'Prairie Naturals Wholesale (PRAIRIE)',
      'Other partners (3)',
    ]);
    expect(inGroup('Suppliers')).toEqual([
      'Acme Supplies (ACME)',
      'Prairie Naturals Wholesale (PRAIRIE)',
    ]);

    await user.type(box(), 'cas');

    expect(
      await screen.findByRole('group', { name: 'Other partners' }),
    ).toBeVisible();
    expect(shown()).toEqual([
      'We make it ourselves',
      'Cascade Botanicals (CASC)',
      'Cascadia Natural Grocers (CASCADIA)',
    ]);
    expect(
      screen.queryByRole('group', { name: 'Suppliers' }),
    ).not.toBeInTheDocument();
  });
});

/**
 * The quiet line (#818's R9): under the field once the partner chosen is
 * not in the first group, read with it, in four wordings; it stops nobody.
 */
describe('notYetLine', () => {
  /** The picker with the line a form would give it, in the reader's words. */
  function Quiet({
    direction,
    chosen,
  }: {
    direction: OrderDirection;
    chosen: Partner;
  }) {
    const intl = useIntl();
    return (
      <PartnerPicker
        id="picker"
        label="Partner"
        options={DIRECTORY}
        first={FIRST_FOR[direction]}
        value={chosen.id}
        onChange={vi.fn()}
        helperText={notYetLine(intl, direction, chosen)}
      />
    );
  }

  it.each<{
    direction: OrderDirection;
    chosen: Partner;
    words: string;
  }>([
    {
      direction: 'purchase',
      chosen: QUIET,
      words:
        'Not one of your suppliers yet. This would be a first purchase from them.',
    },
    {
      direction: 'purchase',
      chosen: CASCADIA,
      words:
        'A customer, not one of your suppliers yet. This would be a first purchase from them.',
    },
    {
      direction: 'sale',
      chosen: QUIET,
      words:
        'Not one of your customers yet. This would be a first sale to them.',
    },
    {
      direction: 'sale',
      chosen: CASC,
      words:
        'A supplier, not one of your customers yet. This would be a first sale to them.',
    },
  ])(
    'says, for a $direction to $chosen.name, that it would be a first',
    ({ direction, chosen, words }) => {
      render(<Quiet direction={direction} chosen={chosen} />);

      expect(box()).toHaveAccessibleDescription(words);
      expect(box()).toHaveAttribute('aria-invalid', 'false');
    },
  );

  it('says nothing of a partner in the first group, one that is both among them', () => {
    const said: (string | undefined)[] = [];
    function Lines() {
      const intl = useIntl();
      said.push(
        notYetLine(intl, 'sale', CASCADIA),
        notYetLine(intl, 'sale', PRAIRIE),
        notYetLine(intl, 'purchase', PRAIRIE),
        notYetLine(intl, 'purchase', CASC),
      );
      return null;
    }
    render(<Lines />);

    expect(said).toEqual([undefined, undefined, undefined, undefined]);
  });
});
