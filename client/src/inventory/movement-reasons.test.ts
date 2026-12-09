import { createIntl } from 'react-intl';
import { describe, expect, it } from 'vitest';

import en from '../locales/en.json';
import fr from '../locales/fr-CA.json';
import zh from '../locales/zh-Hans.json';
import { reasonInWords } from './movement-reasons';

const intlFor = (locale: string, messages: Record<string, string>) =>
  createIntl({ locale, messages, defaultLocale: 'en' });

describe("a movement's reason in words", () => {
  // ADR-099, R10: a lent record's moves say what they did, never the key
  // the server keeps, in each language.
  it("words a lent record's moves by their detail, in each language", () => {
    const words = (locale: string, messages: Record<string, string>) => {
      const intl = intlFor(locale, messages);
      return [
        ['transfer', 'lent'],
        ['transfer', 'taken_back'],
        ['transfer', 'hand_over_undone'],
        ['transfer', 'take_back_undone'],
        ['adjustment', 'close_undone'],
      ].map(([reason, reasonDetail]) =>
        reasonInWords({ reason, reasonDetail }, intl),
      );
    };

    expect(words('en', en)).toEqual([
      'Moved: lent',
      'Moved: taken back',
      'Moved: hand-over undone',
      'Moved: take-back undone',
      'Corrected: close undone',
    ]);
    for (const [locale, messages] of [
      ['fr-CA', fr],
      ['zh-Hans', zh],
    ] as const) {
      for (const said of words(locale, messages)) {
        expect(said).not.toMatch(/_/);
      }
    }
    expect(words('zh-Hans', zh)[0]).toContain('借出');
  });
});
