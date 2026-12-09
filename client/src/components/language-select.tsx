import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import { useIntl } from 'react-intl';

import { useAuth } from '../auth/use-auth';
import { useLanguage } from '../i18n/use-language';
import { api } from '../lib/api';
import {
  isScreenLocale,
  pickerName,
  SCREEN_LOCALES,
  serverLocale,
} from '../lib/locales';
import type { PreferenceControl } from './preference-control';

/**
 * The language the app speaks to you (ADR-054): in the account menu beside
 * the colour mode, on the signed-out pages, and on the Account page.
 *
 * The screens switch as soon as the language has loaded, and this device
 * remembers the choice. Signed in, it is saved to the account too, so it
 * follows you to another device, and the session is read again, so every
 * picker shows what the account now holds. If that save fails, this device
 * has still switched, and the next choice saves again — a preference, not
 * a record worth a dialog. A language that will not load saves nothing
 * anywhere until it does, after Try again in the toast that says so
 * (ADR-081).
 *
 * `onSave` hears each choice, with whether the account then holds it, so
 * the Account page can say "Language saved." in the language just chosen
 * (ADR-090, amended December 2026, R4; #543).
 *
 * `account` shows the account's own choice instead of this device's (#119).
 * An account with none chosen gets its emails in English when a colleague's
 * action sends them, while its screens follow the device; showing the
 * device's language there read as chosen, and picking it changed nothing,
 * so it could never be saved. There, none reads Not chosen, and any choice,
 * the one already on screen included, saves.
 *
 * Each language is listed in its own name and marked with its own lang, so
 * a screen reader says 简体中文 in Chinese, whatever the screen is in. In
 * development and the browser tests, en-XA is offered last, by its tag
 * (ADR-054's November 2026 amendment): it switches this device's screens,
 * and the account, which knows no en-XA, is saved as English.
 */
export function LanguageSelect({
  account = false,
  describedBy,
  control,
  onSave,
}: {
  account?: boolean;
  /** The ids of the lines that say more about the choice. */
  describedBy?: string;
  /** Opened by its row, in the account menu (#151). */
  control?: PreferenceControl;
  /**
   * Told at each choice: true once the account holds it, false if the
   * language would not load or the save failed.
   */
  onSave?: (saved: Promise<boolean>) => void;
}) {
  const intl = useIntl();
  const { shown, setLocale } = useLanguage();
  const { session, refresh } = useAuth();
  // '' is none chosen, which only the account can be.
  const chosen = account ? (session?.user.locale ?? '') : shown;
  const notChosen = intl.formatMessage({
    id: 'language.notChosen',
    defaultMessage: 'Not chosen',
  });

  return (
    <Select
      {...control}
      size="small"
      value={chosen}
      displayEmpty
      renderValue={(value) =>
        isScreenLocale(value) ? pickerName(value) : notChosen
      }
      inputProps={{
        'aria-label': intl.formatMessage({
          id: 'language.label',
          defaultMessage: 'Language',
        }),
        'aria-describedby': describedBy,
      }}
      onChange={(event) => {
        const next = event.target.value;
        if (!isScreenLocale(next) || next === chosen) return;

        const saved = setLocale(next).then((switched) =>
          switched && session
            ? api('/account/profile', {
                method: 'PATCH',
                body: JSON.stringify({ locale: serverLocale(next) }),
              })
                .then(refresh)
                .then(
                  () => true,
                  () => false,
                )
            : false,
        );
        onSave?.(saved);
      }}
    >
      {SCREEN_LOCALES.map((tag) => (
        <MenuItem key={tag} value={tag} lang={tag}>
          {pickerName(tag)}
        </MenuItem>
      ))}
    </Select>
  );
}
