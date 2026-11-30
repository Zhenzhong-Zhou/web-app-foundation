/**
 * No font size written in a component (ADR-095's R20). The type sizes are
 * the theme's (src/theme/), five variants and TYPE's figure, each in rem
 * so it grows with the person's text size (ADR-075); a size written beside
 * a component is off that scale, and a number is px, which does not grow.
 * The rule refuses each number, and each px, rem or em value, a fontSize
 * gives, a breakpoint's or a branch's among them. A size worked out, as
 * rem(TYPE.small) or a template with a value in it, is left alone, and so
 * is one kept in a variable.
 */
import { fixedText, keyName, leavesOf } from './ast.js';

const WRITTEN = /^\s*[+-]?(\d+\.?\d*|\.\d+)(px|r?em)\b/i;

/** Whether a value is a size written: a number, or a px, rem or em text. */
const written = (leaf) =>
  (leaf.type === 'Literal' && typeof leaf.value === 'number') ||
  WRITTEN.test(fixedText(leaf) ?? '');

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Refuse a number, or a px, rem or em value, in fontSize outside the theme',
    },
    schema: [],
    messages: {
      refused:
        'A font size comes from the theme, never written in a component: text takes a variant (h5, h6, body1, body2, caption) or rem(TYPE.…) from src/theme/tokens.ts, an icon fontSize="small", "large" or "inherit". A number is px, which ignores the person\'s text size (ADR-075).',
    },
  },
  create(context) {
    return {
      Property(property) {
        if (property.computed || keyName(property.key) !== 'fontSize') return;
        for (const leaf of leavesOf(property.value)) {
          if (written(leaf)) {
            context.report({ node: leaf, messageId: 'refused' });
          }
        }
      },
    };
  },
};
