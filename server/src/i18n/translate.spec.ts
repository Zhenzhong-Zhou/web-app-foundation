import { SUPPORTED_LOCALES } from '../common/locales';
import {
  calendarDay,
  joinList,
  languageName,
  languageWord,
  localeOf,
  recipientLocale,
  t,
  translate,
  translateParts,
} from './translate';

/**
 * The server's language rules (ADR-054): which language a request asks
 * for, and that English comes out word for word whatever happens.
 */
describe('localeOf', () => {
  it('is English with no header, or nothing supported', () => {
    expect(localeOf(undefined)).toBe('en');
    expect(localeOf('')).toBe('en');
    expect(localeOf('de-DE,de;q=0.9')).toBe('en');
    expect(localeOf('*')).toBe('en');
  });

  it('takes the first supported language in order of preference', () => {
    expect(localeOf('fr-CA')).toBe('fr-CA');
    expect(localeOf('de;q=0.9,zh-Hans;q=0.8')).toBe('zh-Hans');
    expect(localeOf('en;q=0.5,fr;q=0.9')).toBe('fr-CA');
  });

  it('matches by language when the region differs', () => {
    expect(localeOf('fr-FR')).toBe('fr-CA');
    expect(localeOf('zh-CN')).toBe('zh-Hans');
    expect(localeOf('zh')).toBe('zh-Hans');
    expect(localeOf('en-GB')).toBe('en');
  });

  it('does not answer Traditional Chinese in Simplified', () => {
    expect(localeOf('zh-TW')).toBe('en');
    expect(localeOf('zh-Hant,fr;q=0.5')).toBe('fr-CA');
  });
});

describe('t and translate', () => {
  const thrown = t(
    {
      id: 'organizations.baseCurrencyFixed',
      defaultMessage:
        'Stock is already valued in {baseCurrency}, so the base currency cannot change',
    },
    { baseCurrency: 'CAD' },
  );

  it('writes the English at once, so logs and English readers see what they always did', () => {
    expect(thrown.message).toBe(
      'Stock is already valued in CAD, so the base currency cannot change',
    );
    expect(translate(thrown, 'en')).toBe(thrown.message);
  });

  it('renders the same id and values in another language', () => {
    expect(translate(thrown, 'fr-CA')).toContain('CAD');
    expect(translate(thrown, 'fr-CA')).not.toBe(thrown.message);
    expect(translate(thrown, 'zh-Hans')).toContain('CAD');
  });

  it('keeps the English when a catalogue lacks the id', () => {
    const unknown = t({
      id: 'test.unknown',
      defaultMessage: 'Only in English',
    });
    expect(translate(unknown, 'fr-CA')).toBe('Only in English');
  });

  // A customer's minimum may be 1 (ADR-097): "1 day", never "1 days".
  it('says one day left in the singular', () => {
    const daysLeft = (days: number) =>
      t(
        {
          id: 'documents.pickList.minDaysLeft',
          defaultMessage:
            'Customer needs {days, plural, one {# day} other {# days}} left: no lot with fewer is listed. Take no other lot with fewer.',
        },
        { days },
      );
    expect(daysLeft(1).message).toContain('needs 1 day left');
    expect(daysLeft(60).message).toContain('needs 60 days left');
    expect(translate(daysLeft(1), 'fr-CA')).toContain('1 jour restant');
    expect(translate(daysLeft(60), 'fr-CA')).toContain('60 jours restants');
  });
});

/** Words with something drawn at a placeholder: a link in an email (ADR-083). */
describe('translateParts', () => {
  const sentence = t(
    {
      id: 'mail.security.notYouHtml',
      defaultMessage:
        'If it was not, {resetLink} now — that signs out every device. Then {sessionsLink}.',
    },
    {
      resetLink: t({
        id: 'mail.security.resetLink',
        defaultMessage: 'reset your password',
      }),
      sessionsLink: t({
        id: 'mail.security.sessionsLink',
        defaultMessage: 'check which devices are signed in',
      }),
    },
  );
  const parts = {
    resetLink: { to: 'reset' },
    sessionsLink: { to: 'sessions' },
  };

  it('leaves each value named whole, where each language puts it', () => {
    expect(translateParts(sentence, 'en', parts)).toEqual([
      'If it was not, ',
      { to: 'reset' },
      ' now — that signs out every device. Then ',
      { to: 'sessions' },
      '.',
    ]);
    expect(translateParts(sentence, 'zh-Hans', parts)).toEqual([
      '如果不是您本人，请立即',
      { to: 'reset' },
      '——这会让所有设备退出登录。然后',
      { to: 'sessions' },
      '。',
    ]);
  });

  it('writes the English as a sentence, the values as their words', () => {
    expect(sentence.message).toBe(
      'If it was not, reset your password now — that signs out every device. Then check which devices are signed in.',
    );
  });

  it('renders the values not named as translate does', () => {
    expect(
      translateParts(
        t(
          {
            id: 'mail.deletion.scheduled.subject',
            defaultMessage: 'Your account will be deleted after {date}',
          },
          { date: '25 novembre 2026' },
        ),
        'fr-CA',
        {},
      ),
    ).toEqual(['Votre compte sera supprimé après le 25 novembre 2026']);
  });
});

describe('recipientLocale', () => {
  it('takes the person’s own choice first', () => {
    expect(recipientLocale('zh-Hans', 'fr-CA')).toBe('zh-Hans');
  });

  it('falls back to the request that caused it, then English', () => {
    expect(recipientLocale(null, 'fr-FR,fr;q=0.9')).toBe('fr-CA');
    expect(recipientLocale(null, undefined)).toBe('en');
    // A stored tag the app no longer speaks is no choice at all.
    expect(recipientLocale('de', undefined)).toBe('en');
  });
});

// ADR-090, #501: a space between a Latin name and 和, none between two
// Chinese ones, as the client's lists have (makeIntl).
describe('joinList in Chinese', () => {
  it('spaces two Latin names from 和', () => {
    expect(joinList(['Mei Lin', 'David Park'], 'zh-Hans')).toBe(
      'Mei Lin 和 David Park',
    );
  });

  it('runs two Chinese names into 和', () => {
    expect(joinList(['李明', '王芳'], 'zh-Hans')).toBe('李明和王芳');
  });

  it('spaces only the side a Latin name is on, and never 、', () => {
    expect(joinList(['李明', 'David Park'], 'zh-Hans')).toBe(
      '李明和 David Park',
    );
    expect(joinList(['Owner', 'Olu Ade', '王芳'], 'zh-Hans')).toBe(
      'Owner、Olu Ade 和王芳',
    );
  });

  it('leaves English and French as they join', () => {
    const names = ['Mei Lin', 'David Park', 'Ada Byrne'];

    expect(joinList(names, 'en')).toBe('Mei Lin, David Park and Ada Byrne');
    expect(joinList(names, 'fr-CA')).toBe('Mei Lin, David Park et Ada Byrne');
  });
});

describe('values', () => {
  it('joins a list the way each language joins one', () => {
    const mixed = t(
      {
        id: 'orders.saleInvoicedOneCurrency',
        defaultMessage:
          'A sale is invoiced in one currency, and this one has {currencies}. Price every item in one of them',
      },
      { currencies: ['CAD', 'USD'] },
    );

    expect(mixed.message).toContain('this one has CAD and USD.');
    expect(translate(mixed, 'fr-CA')).toContain('CAD et USD');
    expect(translate(mixed, 'zh-Hans')).toContain('CAD 和 USD');
  });

  it('joins three in British English, with no comma before the and', () => {
    const mixed = t(
      {
        id: 'orders.saleInvoicedOneCurrency',
        defaultMessage:
          'A sale is invoiced in one currency, and this one has {currencies}. Price every item in one of them',
      },
      { currencies: ['CAD', 'EUR', 'USD'] },
    );

    expect(mixed.message).toContain('this one has CAD, EUR and USD.');
    expect(translate(mixed, 'en')).toContain('CAD, EUR and USD.');
    expect(translate(mixed, 'fr-CA')).toContain('CAD, EUR et USD');
  });

  // ADR-080: a member's roles, a built-in one translated, a made one as
  // named, in one list.
  it('joins a list whose items are messages of their own', () => {
    const viewer = t({
      id: 'audit.value.role.viewer',
      defaultMessage: 'Viewer',
    });
    const refused = t(
      {
        id: 'roles.cannotGive',
        defaultMessage:
          'Your roles don’t include everything {roles} can do, so you can’t give {count, plural, one {it} other {them}}.',
      },
      { roles: [viewer, 'Warehouse lead'], count: 2 },
    );

    expect(refused.message).toBe(
      'Your roles don’t include everything Viewer and Warehouse lead can do, so you can’t give them.',
    );
    // A role is attribué in French, as on the screens and in the guides.
    expect(translate(refused, 'fr-CA')).toContain(
      'les permissions de Lecteur et Warehouse lead; vous ne pouvez donc pas les attribuer.',
    );
    expect(translate(refused, 'zh-Hans')).toContain('查看者和 Warehouse lead');
  });

  // ADR-054's November 2026 amendment: as the item's page names it, never
  // in its own name, which ran English into Chinese.
  it('names a language in the language of the sentence around it', () => {
    const refused = t(
      {
        id: 'invoices.skuLanguageNameWhich',
        defaultMessage:
          '{which, select, variant {The variant {sku} ({variation}) of {product}} other {{product} ({sku})}} has no {language} name, which this organization requires on its documents. Add it on the item’s page, under Names in other languages.',
      },
      {
        which: 'product',
        sku: 'FOCUS-60CT',
        product: 'Focus',
        variation: '',
        language: languageName('en'),
      },
    );

    expect(refused.message).toContain('Focus (FOCUS-60CT) has no English name');
    expect(translate(refused, 'fr-CA')).toContain('n’a pas de nom en anglais');
    expect(translate(refused, 'zh-Hans')).toContain('没有英文名称');
  });

  // ADR-094 amended, R11: a refusal saying until when an old code was a
  // lot's, the day as each language writes one, never moved a day by the
  // server's own zone.
  it('writes a calendar day as the sentence’s language writes one', () => {
    const refused = t(
      {
        id: 'stock.lotCodeFormer',
        defaultMessage:
          '{code} was the code of lot {lot} until {day}. A code is never given to a second lot. Type another code.',
      },
      { code: 'ASH-06O1', lot: 'ASH-0601', day: calendarDay('2026-11-24') },
    );

    expect(refused.message).toBe(
      'ASH-06O1 was the code of lot ASH-0601 until Nov 24, 2026. A code is never given to a second lot. Type another code.',
    );
    expect(translate(refused, 'fr-CA')).toContain('jusqu’au 24 nov. 2026.');
    expect(translate(refused, 'zh-Hans')).toContain('2026年11月24日');
  });

  // Chinese says the language a name is written in, 英文, as the exports'
  // columns do, not Intl's 英语.
  it('names each language by its language alone, in each', () => {
    expect(
      SUPPORTED_LOCALES.map((reader) =>
        SUPPORTED_LOCALES.map((language) => languageWord(language, reader)),
      ),
    ).toEqual([
      ['English', 'French', 'Chinese'],
      ['anglais', 'français', 'chinois'],
      ['英文', '法文', '中文'],
    ]);
  });

  it('words a verb with spaces in every language, the English unchanged', () => {
    const refused = t(
      {
        id: 'production.actualRunVerbRequired',
        defaultMessage:
          'A {actual} run cannot be {verb, select, creditedWithOutput {credited with output} other {{verb}}} — it must be {required}',
      },
      { actual: 'draft', verb: 'creditedWithOutput', required: 'released' },
    );

    expect(refused.message).toBe(
      'A draft run cannot be credited with output — it must be released',
    );
    expect(translate(refused, 'fr-CA')).toContain(
      'recevoir une quantité produite',
    );
    expect(translate(refused, 'zh-Hans')).toContain('记录产出');
  });
});
