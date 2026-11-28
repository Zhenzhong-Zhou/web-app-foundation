/**
 * Browser tests wait for what they check (ADR-095's R21). A wait for a
 * time is too short on a slow runner and wasted on a fast one; networkidle,
 * no request for half a second, came on a slow runner while React drew the
 * shell, before the screen asked for its lists, so a test that waited for
 * it measured a screen not yet there (#445). eslint.config.js names the
 * files the rule reads, the browser tests and their support; in them it
 * refuses each waitForTimeout, on a page or anything else, called or not,
 * and each networkidle written as a string, which Playwright reads only as
 * a page's load state: given to waitForLoadState, as a navigation's
 * waitUntil, or kept in a variable for either. A comment is not code.
 */
const IDLE = 'networkidle';

/** A member's name, which may be written as a string. */
function nameOf(member) {
  const { computed, property } = member;
  if (!computed && property.type === 'Identifier') return property.name;
  return property.type === 'Literal' ? property.value : undefined;
}

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Refuse waitForTimeout and networkidle in a browser test, which waits for what it checks',
    },
    schema: [],
    messages: {
      time: 'A browser test waits for what it checks, never for a time, which is too short on a slow runner and wasted on a fast one: an expect that retries (toBeVisible, toHaveText, expect.poll), or a request or response it names. A time that is itself the check moves with page.clock.',
      idle: 'A browser test waits for what it checks, never for networkidle, which can come before the screen asks for its lists (#445): an expect that retries (toBeVisible, toHaveText, expect.poll), or a request or response it names.',
    },
  },
  create(context) {
    return {
      MemberExpression(member) {
        if (nameOf(member) === 'waitForTimeout') {
          context.report({ node: member, messageId: 'time' });
        }
      },
      Literal(literal) {
        if (literal.value === IDLE) {
          context.report({ node: literal, messageId: 'idle' });
        }
      },
      TemplateLiteral(template) {
        if (
          template.expressions.length === 0 &&
          template.quasis[0].value.cooked === IDLE
        ) {
          context.report({ node: template, messageId: 'idle' });
        }
      },
    };
  },
};
