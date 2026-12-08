import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { WorkDetailsForm } from './work-details-form';

/**
 * Your details at work (ADR-063) say what was saved and where colleagues
 * see it, beside Save details rather than above five fields that stack on
 * a phone, in a status there before the save, brought into view (ADR-090,
 * amended December 2026, R4; #543, #486).
 */
describe('WorkDetailsForm', () => {
  afterEach(() => {
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('says the details are saved and seen on People, beside its button, until the next change', async () => {
    let sent: unknown = null;
    server.use(
      http.get('/api/v1/account/details', () =>
        HttpResponse.json({ jobTitle: 'Buyer' }),
      ),
      http.patch('/api/v1/account/details', async ({ request }) => {
        sent = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderWithAuth(<WorkDetailsForm />);

    const title = screen.getByRole('textbox', { name: 'Job title' });
    await waitFor(() => expect(title).toHaveValue('Buyer'));
    const region = screen.getByRole('status');
    expect(region).toBeEmptyDOMElement();

    await userEvent.type(
      screen.getByRole('textbox', { name: 'Extension' }),
      '214',
    );
    const save = screen.getByRole('button', { name: 'Save details' });
    await userEvent.click(save);

    await waitFor(() =>
      expect(region).toHaveTextContent(
        'Your details are saved. Colleagues see them on People.',
      ),
    );
    expect(sent).toMatchObject({ jobTitle: 'Buyer', extension: '214' });
    // Beside the button, not above the fields.
    expect(region.parentElement).toContainElement(save);
    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' }),
    );

    await userEvent.type(title, 's');
    expect(region).toBeEmptyDOMElement();
  });
});
