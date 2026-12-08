/**
 * A dialog's words write a quantity as the page does (ADR-090's Numbers,
 * #160): "24 each" by displayQuantity or displayWithUnit, not "24.0000
 * each". Only the field typed into keeps its four places, since
 * toApiDecimal reads back what it shows.
 *
 * A dialog's file is one that draws MUI's Dialog. In it the rule refuses
 * every withUnit, whose unit makes it words, and a formatQuantity whose
 * text is read: a value of formatMessage, formatList or listNameParts, a
 * part of a template or of an array joined, a JSX child, or a prop that
 * holds words (label, helperText, title and the like), by itself or kept
 * in a variable first. A field's value, a value= prop, a state's start or
 * a setter's argument, passes. A quantity returned from a function of the
 * file's own before it is read is not seen.
 */
import { keyName, memberName } from './ast.js';

/** The calls whose arguments become a sentence or a list a person reads. */
const WORDS_CALLS = new Set(['formatMessage', 'formatList', 'listNameParts']);

/** The props that hold words, as formatjs/no-literal-string-in-jsx reads them. */
const WORDS_PROP =
  /^(label|helperText|title|heading|subtitle|placeholder|message|detail|empty|noOptionsText|aria-label|.+Label)$/;

/** A call's name, `f()` or `a.f()`. */
const calleeName = (callee) =>
  callee.type === 'Identifier'
    ? callee.name
    : callee.type === 'MemberExpression'
      ? memberName(callee)
      : undefined;

/** Whether a value ends up in words: read up from it to what holds it. */
function readAsWords(start) {
  let child = start;
  for (
    let parent = start.parent;
    parent;
    child = parent, parent = parent.parent
  ) {
    switch (parent.type) {
      case 'TemplateLiteral':
        return true;
      case 'JSXExpressionContainer':
        // A prop: words or not by its name, and no further, since the
        // element it sits on is itself a child of something.
        if (parent.parent.type === 'JSXAttribute') {
          const { name } = parent.parent;
          return WORDS_PROP.test(
            name.type === 'JSXIdentifier' ? name.name : name.name.name,
          );
        }
        return true;
      case 'CallExpression':
        if (
          parent.arguments.includes(child) &&
          WORDS_CALLS.has(calleeName(parent.callee))
        ) {
          return true;
        }
        break;
      case 'MemberExpression':
        if (parent.object === child && memberName(parent) === 'join') {
          return true;
        }
        break;
    }
  }
  return false;
}

/** Whether the file draws MUI's Dialog. */
const drawsDialog = (program) =>
  program.body.some(
    (statement) =>
      statement.type === 'ImportDeclaration' &&
      statement.source.value === '@mui/material' &&
      statement.specifiers.some(
        (specifier) =>
          specifier.type === 'ImportSpecifier' &&
          keyName(specifier.imported) === 'Dialog',
      ),
  );

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        "Refuse a quantity at four places in a dialog's words, which read as the page writes them",
    },
    schema: [],
    messages: {
      refused:
        'A dialog\'s words write a quantity as the page does, by displayQuantity or displayWithUnit: "24 each", not "24.0000 each" (ADR-090\'s Numbers, #160). formatQuantity keeps its four places for a field\'s value alone, and withUnit is for no dialog\'s words.',
    },
  },
  create(context) {
    if (!drawsDialog(context.sourceCode.ast)) return {};

    return {
      CallExpression(call) {
        const name = call.callee.type === 'Identifier' && call.callee.name;
        if (name === 'withUnit') {
          context.report({ node: call, messageId: 'refused' });
          return;
        }
        if (name !== 'formatQuantity') return;

        // Kept in a variable: words if any place that reads it is.
        const read =
          call.parent.type === 'VariableDeclarator' && call.parent.init === call
            ? context.sourceCode
                .getDeclaredVariables(call.parent)
                .flatMap((variable) => variable.references)
                .filter((reference) => reference.identifier !== call.parent.id)
                .map((reference) => reference.identifier)
            : [call];

        if (read.some(readAsWords)) {
          context.report({ node: call, messageId: 'refused' });
        }
      },
    };
  },
};
