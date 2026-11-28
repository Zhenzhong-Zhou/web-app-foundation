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
const WRITTEN = /^\s*[+-]?(\d+\.?\d*|\.\d+)(px|r?em)\b/i;

/** A key's name, which may be written as a string. */
const nameOf = (key) => (key.type === 'Identifier' ? key.name : key.value);

/** The written sizes a value gives: itself, its branches, its breakpoints. */
function* writtenIn(node) {
  switch (node?.type) {
    case 'Literal':
      if (
        typeof node.value === 'number' ||
        (typeof node.value === 'string' && WRITTEN.test(node.value))
      ) {
        yield node;
      }
      break;
    case 'TemplateLiteral':
      if (
        node.expressions.length === 0 &&
        WRITTEN.test(node.quasis[0].value.cooked ?? '')
      ) {
        yield node;
      }
      break;
    case 'ConditionalExpression':
      yield* writtenIn(node.consequent);
      yield* writtenIn(node.alternate);
      break;
    case 'LogicalExpression':
      yield* writtenIn(node.left);
      yield* writtenIn(node.right);
      break;
    case 'ObjectExpression':
      for (const property of node.properties) yield* writtenIn(property.value);
      break;
    case 'ArrayExpression':
      for (const element of node.elements) yield* writtenIn(element);
      break;
  }
}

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
        if (property.computed || nameOf(property.key) !== 'fontSize') return;
        for (const size of writtenIn(property.value)) {
          context.report({ node: size, messageId: 'refused' });
        }
      },
    };
  },
};
