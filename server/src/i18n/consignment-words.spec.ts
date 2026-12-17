import {
  isLiteralElement,
  isPluralElement,
  isSelectElement,
  isTagElement,
  type MessageFormatElement,
  parse,
} from '@formatjs/icu-messageformat-parser';

import frCA from './fr-CA.json';
import zhHans from './zh-Hans.json';

/**
 * A refusal a consignment record can meet chooses its words by the
 * record's kind inside one message, {kind, select, consignment {…} other
 * {…}} (ADR-099's December amendment, the board's part ⑨). A branch for
 * a consignment record copied from the loan's names actions the record
 * does not offer: « Prêter… » and « Déplacer la date… » in French, 借出
 * and 预计取回 in 中文 (the second review, 2-2). This reads every such
 * message the server words, so the next copy fails here rather than on a
 * person's screen.
 */
const NOT_IN_A_CONSIGNMENT_BRANCH: Record<string, RegExp> = {
  'fr-CA': /prêt|Déplacer la date…|retour prévu/i,
  'zh-Hans': /借出|预计取回/,
};

const CATALOGUES: Record<string, Record<string, string>> = {
  'fr-CA': frCA,
  'zh-Hans': zhHans,
};

/** The words a branch shows, every nested branch's included. */
function wordsOf(elements: MessageFormatElement[]): string {
  return elements
    .map((element) => {
      if (isLiteralElement(element)) return element.value;
      if (isTagElement(element)) return wordsOf(element.children);
      if (isSelectElement(element) || isPluralElement(element)) {
        return Object.values(element.options)
          .map((option) => wordsOf(option.value))
          .join(' | ');
      }
      return '';
    })
    .join('');
}

/** Each consignment branch of a select on `kind`, however deep. */
function consignmentBranches(elements: MessageFormatElement[]): string[] {
  return elements.flatMap((element) => {
    if (isTagElement(element)) return consignmentBranches(element.children);
    if (!isSelectElement(element) && !isPluralElement(element)) return [];
    const own =
      isSelectElement(element) &&
      element.value === 'kind' &&
      element.options.consignment
        ? [wordsOf(element.options.consignment.value)]
        : [];
    return [
      ...own,
      ...Object.values(element.options).flatMap((option) =>
        consignmentBranches(option.value),
      ),
    ];
  });
}

describe.each(Object.keys(CATALOGUES))(
  'a consignment record’s refusals in %s',
  (locale) => {
    const branches = Object.entries(CATALOGUES[locale]).flatMap(
      ([id, message]) =>
        consignmentBranches(parse(message)).map((words) => ({ id, words })),
    );

    it('finds every message that chooses by the record’s kind', () => {
      expect(new Set(branches.map(({ id }) => id)).size).toBeGreaterThanOrEqual(
        13,
      );
    });

    it('never names a loan’s action or word in a consignment branch', () => {
      const wrong = branches
        .filter(({ words }) => NOT_IN_A_CONSIGNMENT_BRANCH[locale].test(words))
        .map(({ id }) => id);
      expect(wrong).toEqual([]);
    });
  },
);
