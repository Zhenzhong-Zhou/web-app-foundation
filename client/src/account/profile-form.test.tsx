import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithAuth } from '../test/render-with-auth';
import { server } from '../test/setup';
import { ProfileForm } from './profile-form';

/** The status region holding `words`, if it is one. */
function regionOf(words: HTMLElement) {
  return words.closest('[role="status"]');
}

/**
 * The Account page's Profile: the language line (#119), said only while
 * the account has none chosen, as the picker's description; and what a
 * save says, beside what it saved (ADR-090, amended December 2026, R4).
 */
describe('ProfileForm', () => {
  afterEach(() => {
    localStorage.clear();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('says what no language chosen means, under the picker', () => {
    renderWithAuth(<ProfileForm />, { user: { locale: null } });

    const picker = screen.getByRole('combobox', { name: 'Language' });
    expect(picker).toHaveTextContent('Not chosen');
    expect(picker).toHaveAccessibleDescription(
      /^Saves as soon as you choose\. Not chosen yet: the screens follow this device/,
    );
  });

  it('says only that it saves on choice once the account has one', () => {
    renderWithAuth(<ProfileForm />, { user: { locale: 'en' } });

    const picker = screen.getByRole('combobox', { name: 'Language' });
    expect(picker).toHaveTextContent('English');
    expect(picker).toHaveAccessibleDescription('Saves as soon as you choose.');
    expect(screen.queryByText(/Not chosen yet/)).not.toBeInTheDocument();
  });

  // As the board "A save says so" draws it (finding 1): Language first,
  // then the fields Save saves and Save after them, so the grey Save never
  // sits under "Saves as soon as you choose.".
  it('puts Language first, and Save after the name and email it follows', () => {
    renderWithAuth(<ProfileForm />, { user: { locale: 'en' } });
    const before = (first: HTMLElement, second: HTMLElement) =>
      Boolean(
        first.compareDocumentPosition(second) &
        Node.DOCUMENT_POSITION_FOLLOWING,
      );

    const savesOnChoice = screen.getByText('Saves as soon as you choose.');
    const name = screen.getByRole('textbox', { name: /Your name/ });
    const email = screen.getByRole('textbox', { name: 'Email' });
    const save = screen.getByRole('button', { name: 'Save' });

    expect(before(savesOnChoice, name)).toBe(true);
    expect(before(name, email)).toBe(true);
    expect(before(email, save)).toBe(true);
  });

  it('says "Language saved." in the language just chosen, in a status there before, until the next choice', async () => {
    let saves = 0;
    server.use(
      http.patch('/api/v1/account/profile', () => {
        saves += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderWithAuth(<ProfileForm />, { user: { locale: 'en' } });
    const before = screen.getAllByRole('status');
    expect(before.map((region) => region.textContent)).toEqual(['', '']);

    await userEvent.click(screen.getByRole('combobox', { name: 'Language' }));
    await userEvent.click(
      screen.getByRole('option', { name: '简体中文（测试版）' }),
    );

    const said = await screen.findByText('语言已保存。');
    expect(before).toContain(regionOf(said));
    expect(
      screen.getByText('选好就保存，不用再点“保存”。'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' }),
    );

    // The next choice takes it away, and it comes back once that is saved.
    await userEvent.click(screen.getByRole('combobox', { name: '语言' }));
    await userEvent.click(
      screen.getByRole('option', { name: 'Français (Canada) — bêta' }),
    );
    expect(screen.queryByText('语言已保存。')).not.toBeInTheDocument();
    expect(await screen.findByText('Langue enregistrée.')).toBeInTheDocument();
    expect(saves).toBe(2);
  });

  it('says the name is saved beside Save, in a status there before, until the name changes again', async () => {
    let sent: unknown = null;
    server.use(
      http.patch('/api/v1/account/profile', async ({ request }) => {
        sent = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderWithAuth(<ProfileForm />, { user: { locale: 'en' } });
    const before = screen.getAllByRole('status');

    const name = screen.getByRole('textbox', { name: 'Your name' });
    await userEvent.clear(name);
    await userEvent.type(name, 'Renamed Owner');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    const said = await screen.findByText('Your name is saved.');
    expect(sent).toEqual({ name: 'Renamed Owner' });
    expect(before).toContain(regionOf(said));
    // Beside the button, not above the fields.
    expect(regionOf(said)?.parentElement).toContainElement(
      screen.getByRole('button', { name: 'Save' }),
    );
    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' }),
    );

    await userEvent.type(name, '!');
    expect(screen.queryByText('Your name is saved.')).not.toBeInTheDocument();
  });

  // ADR-090's second review, finding 5: Save's refusal is about the name
  // it sent, so it sits just above it, not above Language, which saves
  // itself and was not refused.
  it('puts Save’s refusal just above the name, below Language', async () => {
    server.use(
      http.patch('/api/v1/account/profile', () =>
        HttpResponse.json(
          {
            statusCode: 400,
            path: '/v1/account/profile',
            message: 'A name can’t be only spaces.',
          },
          { status: 400 },
        ),
      ),
    );
    renderWithAuth(<ProfileForm />, { user: { locale: 'en' } });

    const name = screen.getByRole('textbox', { name: 'Your name' });
    await userEvent.type(name, ' ');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));

    const refusal = await screen.findByRole('alert');
    expect(refusal).toHaveTextContent('A name can’t be only spaces.');
    const savesOnChoice = screen.getByText('Saves as soon as you choose.');
    expect(
      savesOnChoice.compareDocumentPosition(refusal) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Nothing between it and the name.
    expect(refusal.nextElementSibling).toContainElement(name);
  });
});
