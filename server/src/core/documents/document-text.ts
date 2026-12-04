import type { Locale } from '../../common/locales';
import { dayIn } from '../../common/today';
import { type Translatable, translate } from '../../i18n/translate';
import { formatDay } from './format';

/**
 * A message in one of the document's languages. A function when a value
 * in it is itself worded per language, a tax rate's "%" or "\u00a0%";
 * either way written with t(), so i18n:extract finds it.
 */
export type Wording =
  Translatable | ((language: Locale, tag: string) => Translatable);

/** Between a bilingual label's two languages. */
const BETWEEN = ' / ';

/**
 * What a document says on a line: a phrase, as a document in one language
 * says it, or a label and its value, as one in two languages prints them
 * (#747).
 */
export type Said = string | LabelAndValue;

/**
 * A label in each language and its value once: "Shipped / 发货日期
 * 2026-11-30". The label is drawn in the sheet's quieter colour, the value
 * in the text's own.
 */
export interface LabelAndValue {
  /** A value the line starts with, before its label: a tax's name and rate. */
  lead: string | null;
  /**
   * The label in each language, joined as a table's header is, and the
   * first language's colon after the pair where its phrase has one.
   */
  label: string;
  /** Between the label and the value: a space, or none after "：". */
  gap: string;
  /** The value, once, the first language's way. */
  value: string;
  /**
   * Typed text, a carrier, a reason or a name, which wraps as text does.
   * Any other value moves to the next line whole.
   */
  typed: boolean;
}

/** A label and its value, for `labelled`. */
export interface Labelling {
  /** The whole phrase, "Shipped {date}": what one language prints. */
  phrase: Wording;
  /**
   * The label alone, "Shipped", with its colon in a language whose phrase
   * has one: "Carrier:", « Transporteur : », 承运商：.
   */
  label: Wording;
  /** Data as typed, or a message written once, the first language's way. */
  value: string | Wording;
  /** A value before the label, as a tax's line starts with its name. */
  lead?: string;
  /** Text a person typed, which wraps; see LabelAndValue. */
  typed?: boolean;
}

/**
 * A document's words in its customer's languages, not the reader's
 * (ADR-054), as the print pages put them. A bilingual label gives both
 * equal weight, "Invoice / Facture", and says it once when the two agree.
 * Numbers, dates and money are written once, the first language's way; on
 * a document in two languages a date is written YYYY-MM-DD, which both
 * read alike, and a label holding its value prints it once (#747).
 */
export interface DocumentText {
  /** The tag the first language formats numbers, dates and money in. */
  locale: string;
  /** A message in each language, kept apart, for lines that stack. */
  lines: (wording: Wording) => string[];
  /** The same, joined "First / Second". */
  label: (wording: Wording) => string;
  /**
   * A message once, the first language's way: a value's own punctuation,
   * "Wei Chen, Purchasing" or "Wei Chen，Purchasing".
   */
  once: (wording: Wording) => string;
  /**
   * A label and its value (#747). In one language, the phrase as it always
   * read, "Carrier: UPS"; in two, the label in each and the value once,
   * "Carrier / 承运商: UPS", the colon only where the first language's
   * phrase has one.
   */
  labelled: (labelling: Labelling) => Said;
  /**
   * The organization's time zone (ADR-072), which decides the day a moment
   * fell on: a shipment at 5 pm in Vancouver shipped that day.
   */
  timeZone: string;
  /**
   * A calendar day, an invoice's date or a lot's expiry: in two languages
   * YYYY-MM-DD, in one its language's way.
   */
  day: (value: string | Date) => string;
  /**
   * The day a moment fell on in the organization's zone, written as `day`
   * writes one. For moments only: a calendar day is written with `day`.
   */
  dayOf: (moment: string | Date) => string;
}

/**
 * A label's colon at its end, with the space a language puts before it:
 * ":", " :" with French's no-break space, "：".
 */
const COLON = /[\s\u00a0\u202f]*[:\uff1a]$/u;

export function documentText(
  language: Locale,
  secondLanguage: Locale | null,
  country: string | null,
  /**
   * The organization's, which every caller passes (#278): no default, so
   * no document reads a moment's day in UTC by leaving it out.
   */
  timeZone: string,
): DocumentText {
  const languages =
    secondLanguage && secondLanguage !== language
      ? [language, secondLanguage]
      : [language];
  const tags = languages.map((each) => formattingTag(each, country));

  const lines = (wording: Wording) => {
    const said = languages.map((each, index) =>
      translate(
        typeof wording === 'function' ? wording(each, tags[index]) : wording,
        each,
      ),
    );
    // Once when both say the same: a SKU, a name with no translation.
    return said.length > 1 && said[0] === said[1] ? [said[0]] : said;
  };

  const once = (wording: Wording) =>
    translate(
      typeof wording === 'function' ? wording(languages[0], tags[0]) : wording,
      languages[0],
    );

  // One way to write a day on the paper: two languages read YYYY-MM-DD
  // alike, where "Nov 30, 2026" asks the second to know the first's months.
  const twoLanguages = languages.length > 1;
  const day = (value: string | Date) =>
    twoLanguages
      ? new Date(value).toISOString().slice(0, 10)
      : formatDay(value, tags[0]);

  const labelled = ({
    phrase,
    label,
    value,
    lead,
    typed = false,
  }: Labelling): Said => {
    if (!twoLanguages) return once(phrase);
    const [first, second] = languages.map((each, index) =>
      translate(
        typeof label === 'function' ? label(each, tags[index]) : label,
        each,
      ),
    );
    // The pair without its colons, said once when the two agree, then the
    // first language's colon, if its phrase has one.
    const colon = COLON.exec(first)?.[0] ?? '';
    const bare = [first, second].map((said) => said.replace(COLON, ''));
    const pair = (bare[0] === bare[1] ? [bare[0]] : bare).join(BETWEEN);
    return {
      lead: lead ?? null,
      label: `${pair}${colon}`,
      // A full-width colon carries its own space.
      gap: colon.endsWith('\uff1a') ? '' : ' ',
      value: typeof value === 'string' ? value : once(value),
      typed,
    };
  };

  return {
    locale: tags[0],
    lines,
    label: (wording) => lines(wording).join(BETWEEN),
    once,
    labelled,
    timeZone,
    day,
    dayOf: (moment) => day(dayIn(timeZone, moment)),
  };
}

/**
 * The tag a language formats in: its own region when it names one, as
 * fr-CA does, or else the seller's country. English from a Canadian
 * business writes its dollars as "$12.50", as the print pages did in a
 * Canadian browser, not "CA$12.50" as English alone would.
 */
export function formattingTag(
  language: Locale,
  country: string | null,
): string {
  if (!country || /-[A-Z]{2}$/.test(language)) return language;
  try {
    return Intl.getCanonicalLocales(`${language}-${country}`)[0] ?? language;
  } catch {
    return language;
  }
}
