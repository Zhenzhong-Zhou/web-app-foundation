import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import type { OrganizationProfile } from '../api/types.gen';
import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { OrganizationPage } from './organization-page';

const ORGANIZATION: OrganizationProfile = {
  id: 'org-1',
  name: 'Alpha Co',
  slug: 'alpha-co',
  taxRegistrationNumber: null,
  whatWeDo: 'We import natural health products.',
  address: null,
  baseCurrency: 'CAD',
  defaultSalePriceListId: null,
  licenceNotInForcePolicy: 'block',
  licenceExpiredPolicy: 'block',
  licenceRequired: false,
  shipNeedsPickList: false,
  shipNeedsSecondCheck: false,
  shipBackNeedsSupplierReturnNumber: false,
  countSheetNeedsSecondPerson: false,
  countSheetTolerancePercent: null,
  documentLanguage: 'en',
  documentSecondLanguage: null,
  requiredNameLanguages: [],
  productNameLanguage: 'en',
  logoFileId: null,
  squareLogoFileId: null,
  accentColor: null,
  rail: 'dark',
  logoOnDocuments: true,
  paperSize: null,
  timeZone: 'America/Vancouver',
  expiryWarningDays: 90,
  expiryCriticalDays: 30,
  idleSignOutMinutes: null,
  idleSignOutScope: 'unticked',
  lastExport: null,
};

function page(
  tab: string,
  organization: Partial<OrganizationProfile> = {},
  permissions = ['organizations.update'],
) {
  server.use(
    http.get('/api/v1/organization', () =>
      HttpResponse.json({ organization: { ...ORGANIZATION, ...organization } }),
    ),
  );
  renderWithAuth(
    <MemoryRouter initialEntries={[`/settings/organization?tab=${tab}`]}>
      <OrganizationPage />
    </MemoryRouter>,
    { permissions },
  );
}

/** A section by its heading. */
async function section(title: string) {
  const heading = await screen.findByRole('heading', { name: title });
  return heading.closest('form')!;
}

/** The Organization page's riders from #487 and #505. */
describe('OrganizationPage', () => {
  it('says there is no logo yet on Documents, its link opening Branding', async () => {
    const user = userEvent.setup();
    page('documents');

    const logo = await section('Logo on documents');
    await user.click(
      within(logo).getByRole('button', { name: 'Add one on Branding.' }),
    );

    const branding = screen.getByRole('tab', { name: 'Branding' });
    expect(branding).toHaveAttribute('aria-selected', 'true');
    expect(branding).toHaveFocus();
  });

  it('says nothing of a logo once there is one', async () => {
    page('documents', { logoFileId: 'file-1' });
    const logo = await section('Logo on documents');
    expect(within(logo).queryByText(/No logo yet/)).not.toBeInTheDocument();
  });

  it('sends no reader to Branding, a tab they do not have', async () => {
    page('documents', {}, []);
    const logo = await section('Logo on documents');
    expect(within(logo).queryByText(/No logo yet/)).not.toBeInTheDocument();
  });

  it('keeps every Save on Documents off until something changes', async () => {
    const user = userEvent.setup();
    page('documents');

    const logo = await section('Logo on documents');
    const paper = await section('Paper size');
    const saves = [
      within(logo).getByRole('button', { name: 'Save logo on documents' }),
      within(paper).getByRole('button', { name: 'Save paper size' }),
    ];
    for (const save of saves) {
      expect(save).toHaveAttribute('aria-disabled', 'true');
    }

    await user.click(within(logo).getByRole('switch'));
    await user.click(within(paper).getByRole('radio', { name: /^A4/ }));
    for (const save of saves) {
      expect(save).not.toHaveAttribute('aria-disabled');
    }

    // Back as saved, nothing to save.
    await user.click(within(logo).getByRole('switch'));
    await user.click(within(paper).getByRole('radio', { name: /^Automatic/ }));
    for (const save of saves) {
      expect(save).toHaveAttribute('aria-disabled', 'true');
    }
  });

  // ADR-097, R14: the organization's choice, off by default, on Stock.
  it('turns on Ship needs a pick list on Stock, saying what on means, and saves it', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.patch('/api/v1/organization', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    page('stock');

    const shipping = await section('Shipping');
    const toggle = within(shipping).getByRole('switch', {
      name: 'Ship needs a pick list',
    });
    expect(toggle).not.toBeChecked();
    expect(
      within(shipping).getByText(/^Off: a pick list may be printed or not/),
    ).toBeInTheDocument();
    const save = within(shipping).getByRole('button', {
      name: 'Save shipping',
    });
    expect(save).toHaveAttribute('aria-disabled', 'true');

    await user.click(toggle);
    expect(
      within(shipping).getByText(/^On: every line must be on the latest/),
    ).toBeInTheDocument();
    await user.click(save);
    await expect
      .poll(() => sent)
      .toEqual([
        {
          shipNeedsPickList: true,
          shipNeedsSecondCheck: false,
          shipBackNeedsSupplierReturnNumber: false,
        },
      ]);
  });

  // ADR-098, 10a: beside the two, in their pattern, off by default.
  it('turns on Ship back needs the supplier’s return number on Stock, saying what on means, and saves it', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.patch('/api/v1/organization', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    page('stock');

    const shipping = await section('Shipping');
    const toggle = within(shipping).getByRole('switch', {
      name: 'Ship back needs the supplier’s return number',
    });
    expect(toggle).not.toBeChecked();
    expect(
      within(shipping).getByText(
        /^Off: Ship back warns when the supplier’s return number is missing/,
      ),
    ).toBeInTheDocument();

    await user.click(toggle);
    expect(
      within(shipping).getByText(
        /^On: a return to a supplier cannot be shipped back until/,
      ),
    ).toBeInTheDocument();
    await user.click(
      within(shipping).getByRole('button', { name: 'Save shipping' }),
    );
    await expect
      .poll(() => sent)
      .toEqual([
        {
          shipNeedsPickList: false,
          shipNeedsSecondCheck: false,
          shipBackNeedsSupplierReturnNumber: true,
        },
      ]);
  });

  // ADR-097, R16 and S33a: the second choice, under the first.
  it('shows A second person checks each shipment only while Ship needs a pick list is on, and saves it', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.patch('/api/v1/organization', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    page('stock');

    const shipping = await section('Shipping');
    const second = 'A second person checks each shipment';
    expect(
      within(shipping).queryByRole('switch', { name: second }),
    ).not.toBeInTheDocument();

    await user.click(
      within(shipping).getByRole('switch', { name: 'Ship needs a pick list' }),
    );
    const checks = within(shipping).getByRole('switch', { name: second });
    expect(checks).not.toBeChecked();
    await user.click(checks);
    expect(
      within(shipping).getByText(/^On: Checked by must be given too/),
    ).toBeInTheDocument();
    await user.click(
      within(shipping).getByRole('button', { name: 'Save shipping' }),
    );
    await expect
      .poll(() => sent)
      .toEqual([
        {
          shipNeedsPickList: true,
          shipNeedsSecondCheck: true,
          shipBackNeedsSupplierReturnNumber: false,
        },
      ]);
  });

  it('turns A second person checks each shipment off with Ship needs a pick list, hiding it', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.patch('/api/v1/organization', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    page('stock', { shipNeedsPickList: true, shipNeedsSecondCheck: true });

    const shipping = await section('Shipping');
    const second = 'A second person checks each shipment';
    expect(
      within(shipping).getByRole('switch', { name: second }),
    ).toBeChecked();

    await user.click(
      within(shipping).getByRole('switch', { name: 'Ship needs a pick list' }),
    );
    expect(
      within(shipping).queryByRole('switch', { name: second }),
    ).not.toBeInTheDocument();
    await user.click(
      within(shipping).getByRole('button', { name: 'Save shipping' }),
    );
    await expect
      .poll(() => sent)
      .toEqual([
        {
          shipNeedsPickList: false,
          shipNeedsSecondCheck: false,
          shipBackNeedsSupplierReturnNumber: false,
        },
      ]);
  });

  // ADR-101, R19: a section of its own, off by default.
  it('has a count sheet submitted by someone who did not count it once turned on, on Stock, saying what on means', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    server.use(
      http.patch('/api/v1/organization', async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    page('stock');

    const counts = await section('Count sheets');
    const toggle = within(counts).getByRole('switch', {
      name: 'A count sheet is submitted by someone who did not count it',
    });
    expect(toggle).not.toBeChecked();
    expect(
      within(counts).getByText(/^Off: whoever counted a sheet may also/),
    ).toBeInTheDocument();
    const save = within(counts).getByRole('button', {
      name: 'Save count sheets',
    });
    expect(save).toHaveAttribute('aria-disabled', 'true');

    await user.click(toggle);
    expect(
      within(counts).getByText(/^On: whoever counted a line on a sheet cannot/),
    ).toBeInTheDocument();
    await user.click(save);
    await expect
      .poll(() => sent)
      .toEqual([{ countSheetNeedsSecondPerson: true }]);
  });

  // ADR-101, R18: beside it, empty by default.
  it('takes a count sheet’s tolerance in percent, sends it alone, and clears it when emptied', async () => {
    const user = userEvent.setup();
    const sent: unknown[] = [];
    const kept: Partial<OrganizationProfile> = {};
    server.use(
      http.patch('/api/v1/organization', async ({ request }) => {
        const body = (await request.json()) as Partial<OrganizationProfile>;
        sent.push(body);
        Object.assign(kept, body);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    // Read again after each save, as it is kept.
    page('stock', kept);

    const field = async () =>
      within(await section('Count sheets')).getByRole('textbox', {
        name: 'Tolerance (%)',
      });
    const save = async () =>
      within(await section('Count sheets')).getByRole('button', {
        name: 'Save count sheets',
      });
    expect(await field()).toHaveValue('');
    expect(await field()).toHaveAccessibleDescription(
      /must be counted again once before the sheet is submitted/,
    );

    await user.type(await field(), '2.5');
    await user.click(await save());
    await expect
      .poll(() => sent)
      .toEqual([{ countSheetTolerancePercent: '2.5' }]);
    await waitFor(async () =>
      expect(await save()).toHaveAttribute('aria-disabled', 'true'),
    );
    expect(await field()).toHaveValue('2.5');
    // The same percent written otherwise is no change.
    await user.type(await field(), '0');
    expect(await save()).toHaveAttribute('aria-disabled', 'true');

    await user.clear(await field());
    await user.click(await save());
    await expect
      .poll(() => sent.at(-1))
      .toEqual({ countSheetTolerancePercent: null });
  });

  it('takes What we do on one line', async () => {
    page('profile');

    const field = await screen.findByRole('textbox', { name: 'What we do' });
    expect(field.tagName).toBe('INPUT');
  });
});
