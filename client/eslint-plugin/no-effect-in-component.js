/**
 * Effects only in hook files (#720, ADR-095's R16). An effect written by
 * hand in a component is copied by the next screen, so the work goes to a
 * hook: a read to useResource or useKeysetList (src/lib/), which hold its
 * pattern once, anything else to a hook of its own. eslint.config.js names
 * the files the rule reads; in them it refuses each call of React's
 * useEffect or useLayoutEffect, by its name, another name it is imported
 * under, or through React itself.
 */
const EFFECTS = new Set(['useEffect', 'useLayoutEffect']);

/** An import's name, which may be written as a string. */
const nameOf = (node) => (node.type === 'Identifier' ? node.name : node.value);

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'suggestion',
    docs: {
      description: 'Refuse useEffect and useLayoutEffect in a component',
    },
    schema: [],
    messages: {
      refused:
        'An effect goes in a hook file (use-*.ts), never in a component (#720): a read to useResource or useKeysetList, anything else to a hook of its own.',
    },
  },
  create(context) {
    /** The names this file gives React's effects, and React itself. */
    const effects = new Set();
    const react = new Set();

    return {
      Program(program) {
        for (const statement of program.body) {
          if (
            statement.type !== 'ImportDeclaration' ||
            statement.source.value !== 'react'
          ) {
            continue;
          }
          for (const specifier of statement.specifiers) {
            if (specifier.type !== 'ImportSpecifier') {
              react.add(specifier.local.name);
            } else if (EFFECTS.has(nameOf(specifier.imported))) {
              effects.add(specifier.local.name);
            }
          }
        }
      },
      CallExpression(call) {
        const { callee } = call;
        const refused =
          callee.type === 'Identifier'
            ? effects.has(callee.name)
            : callee.type === 'MemberExpression' &&
              !callee.computed &&
              callee.object.type === 'Identifier' &&
              react.has(callee.object.name) &&
              callee.property.type === 'Identifier' &&
              EFFECTS.has(callee.property.name);
        if (refused) context.report({ node: call, messageId: 'refused' });
      },
    };
  },
};
