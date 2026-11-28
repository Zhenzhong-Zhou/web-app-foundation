/**
 * No numeric corner (#505's 51, ADR-095's R19). In sx a number in
 * borderRadius multiplies the theme's corner, so about 30 corners grew when
 * that token went from 6 to 10 px, some off every token. A corner is one of
 * RADIUS (src/theme/tokens.ts), in pixels. The rule refuses each number in a
 * borderRadius, a breakpoint's or a branch's among them, but for 0 and 999,
 * square and round whatever the corner. A number kept in a variable is not
 * seen.
 */
const KEPT = new Set([0, 999]);

/** A key's name, which may be written as a string. */
const nameOf = (key) => (key.type === 'Identifier' ? key.name : key.value);

/** The numbers a value gives: itself, its branches, its breakpoints. */
function* numbersIn(node) {
  switch (node?.type) {
    case 'Literal':
      if (typeof node.value === 'number') yield node;
      break;
    case 'ConditionalExpression':
      yield* numbersIn(node.consequent);
      yield* numbersIn(node.alternate);
      break;
    case 'LogicalExpression':
      yield* numbersIn(node.left);
      yield* numbersIn(node.right);
      break;
    case 'ObjectExpression':
      for (const property of node.properties) yield* numbersIn(property.value);
      break;
    case 'ArrayExpression':
      for (const element of node.elements) yield* numbersIn(element);
      break;
  }
}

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
        if (property.computed || nameOf(property.key) !== 'borderRadius') {
          return;
        }
        for (const number of numbersIn(property.value)) {
          if (!KEPT.has(number.value)) {
            context.report({ node: number, messageId: 'refused' });
          }
        }
      },
    };
  },
};
