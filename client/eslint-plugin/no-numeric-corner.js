/**
 * No numeric corner (#505's 51, ADR-095's R19). In sx a number in
 * borderRadius multiplies the theme's corner, so about 30 corners grew when
 * that token went from 6 to 10 px, some off every token. A corner is one of
 * RADIUS (src/theme/tokens.ts), in pixels. The rule refuses each number in a
 * borderRadius, a breakpoint's or a branch's among them, but for 0 and 999,
 * square and round whatever the corner. A number kept in a variable is not
 * seen.
 */
import { keyName, leavesOf } from './ast.js';

const KEPT = new Set([0, 999]);

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Refuse a number in borderRadius, but for 0 and 999',
    },
    schema: [],
    messages: {
      refused:
        "A corner is one of RADIUS (src/theme/tokens.ts), as `${RADIUS.control}px`, never a number: in sx a number multiplies the theme's corner, so it moves whenever that token does (#505). 0 and 999 stay, for square and round.",
    },
  },
  create(context) {
    return {
      Property(property) {
        if (property.computed || keyName(property.key) !== 'borderRadius') {
          return;
        }
        for (const leaf of leavesOf(property.value)) {
          if (
            leaf.type === 'Literal' &&
            typeof leaf.value === 'number' &&
            !KEPT.has(leaf.value)
          ) {
            context.report({ node: leaf, messageId: 'refused' });
          }
        }
      },
    };
  },
};
