import { describe, expect, it } from 'vitest';

import type { Messages } from '../i18n/catalogues';
import fr from '../i18n/compiled/fr-CA.json';
import { makeIntl } from '../i18n/intl';
import { countedWords } from './count-sheet-words';

describe('The lines counted, in French', () => {
  const intl = makeIntl('fr-CA', fr as Messages);
  const SAID = [
    [0, '0 ligne comptée sur 3'],
    [1, '1 ligne comptée sur 3'],
    [2, '2 lignes comptées sur 3'],
  ] as const;

  it.each(SAID)('agree with their number: %i', (countedCount, said) => {
    expect(countedWords({ countedCount, lineCount: 3 }, intl)).toBe(said);
    expect(
      intl
        .formatMessage(
          {
            id: 'countSheets.finish.body',
            defaultMessage:
              '{counted} of {lines} counted. After this the counts are closed and the sheet goes to review.',
          },
          { counted: countedCount, lines: 3 },
        )
        .startsWith(`${said}. `),
    ).toBe(true);
  });
});
