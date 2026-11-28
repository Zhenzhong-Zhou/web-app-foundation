/**
 * No subtitle2 (#593, ADR-095's R22). The app's text has five type sizes,
 * h5, h6, body1, body2 and caption (.claude/rules/ui.md), each set by the
 * theme (src/theme/index.ts); subtitle2 is not one, and the theme does not
 * set it, so it keeps MUI's own line height and letter spacing. The rule
 * refuses the name written as a string anywhere in the app's code, since a
 * variant reaches Typography from more than its own prop: a variant prop, a
 * prop passed on to one (NameAndEmail's nameVariant), a branch, a variable,
 * sx's typography, or a type that offers it. A comment is not code.
 */
const NAME = 'subtitle2';

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Refuse subtitle2, which is not one of the five type sizes of the theme',
    },
    schema: [],
    messages: {
      refused:
        "A type size is one of five, h5, h6, body1, body2 or caption (.claude/rules/ui.md), never subtitle2, which the theme does not set, so it keeps MUI's own line height and letter spacing (#593).",
    },
  },
  create(context) {
    return {
      Literal(literal) {
        if (literal.value === NAME) {
          context.report({ node: literal, messageId: 'refused' });
        }
      },
      TemplateLiteral(template) {
        if (
          template.expressions.length === 0 &&
          template.quasis[0].value.cooked === NAME
        ) {
          context.report({ node: template, messageId: 'refused' });
        }
      },
    };
  },
};
