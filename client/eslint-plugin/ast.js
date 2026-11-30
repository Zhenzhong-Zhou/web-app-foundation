/**
 * What the repository's lint rules read of the syntax, written once
 * (review 7): a name, the text a node writes, and the values a value gives.
 */

/** A key's or an import's name, which may be written as a string. */
export const keyName = (node) =>
  node.type === 'Identifier' ? node.name : node.value;

/** A member's name, `a.b`, or `a['b']` written as a string; none for `a[b]`. */
export const memberName = ({ computed, property }) =>
  computed && property.type !== 'Literal' ? undefined : keyName(property);

/**
 * The text a node writes as it stands: a string, or a template with nothing
 * worked out in it; none for anything else.
 */
export function fixedText(node) {
  if (node?.type === 'Literal') {
    return typeof node.value === 'string' ? node.value : undefined;
  }
  if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0].value.cooked ?? undefined;
  }
  return undefined;
}

/**
 * The values a value gives, as sx reads it: itself, or each branch of a
 * condition or a logical, each breakpoint of an object or an array.
 */
export function* leavesOf(node) {
  switch (node?.type) {
    case undefined:
      break;
    case 'ConditionalExpression':
      yield* leavesOf(node.consequent);
      yield* leavesOf(node.alternate);
      break;
    case 'LogicalExpression':
      yield* leavesOf(node.left);
      yield* leavesOf(node.right);
      break;
    case 'ObjectExpression':
      for (const property of node.properties) yield* leavesOf(property.value);
      break;
    case 'ArrayExpression':
      for (const element of node.elements) yield* leavesOf(element);
      break;
    default:
      yield node;
  }
}
