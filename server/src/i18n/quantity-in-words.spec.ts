import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import {
  isPluralElement,
  isSelectElement,
  type MessageFormatElement,
  parse,
  TYPE,
} from '@formatjs/icu-messageformat-parser';
import ts from 'typescript';

import en from './en.json';

/**
 * Every quantity the server puts in a person's words goes through the
 * helper that writes it as the page does, "24" and not "24.0000"
 * (ADR-090's Numbers, #160; ADR-090's review, S4a): readableQuantity, or
 * a document's formatQuantity and quantityWithUnit.
 *
 * numeric(18, 4) comes out of SQL as text with its four places, so a
 * refusal that passes it on as it came says "2.0000 short". Step 10 of
 * ADR-090's December amendment fixed two such refusals and found four
 * more; the review's scan found six past those. This reads every message
 * the server words whose placeholder holds a quantity, by its name, and
 * the value each call gives it, so the next one fails here rather than
 * on a person's screen. The client's no-padded-quantity rule does the
 * same for a dialog's words.
 */
const SRC = join(__dirname, '..');

/** The placeholders that hold a quantity, wherever a message has one. */
const QUANTITY = new Set([
  'quantity',
  'quantityOrdered',
  'quantityFulfilled',
  'quantityReturned',
  'shortBy',
  'remaining',
  'usable',
  'notUsable',
  'expired',
  'shortDated',
  'onHand',
  'held',
  'takeable',
  'shipped',
  'returned',
  'received',
  'outstanding',
  'ordered',
  'fulfilled',
  'left',
  'onReturns',
  'issued',
  'produced',
  'planned',
  'picked',
  'covered',
  'toReplace',
  'total',
  'expected',
]);

/** Messages whose placeholder of such a name holds no quantity, and why. */
const NOT_A_QUANTITY = new Map<string, string>([
  [
    'invoices.skuRemainingLeftCredit',
    'Money left to credit, not a quantity: written as money is, which this does not judge',
  ],
  [
    'invoices.numberRemainingLeftCredit',
    'Money left to credit, not a quantity: written as money is, which this does not judge',
  ],
  ['documents.totalIn', 'The total’s label, "Total (CAD)", not a figure'],
]);

/** The calls that write a quantity as the page does. */
const WRITERS = new Set([
  'readableQuantity',
  'formatQuantity',
  'quantityWithUnit',
]);

const MESSAGES = en as Record<string, string>;

/** Every argument a message's elements name, its branches' included. */
function argumentsOf(elements: MessageFormatElement[]): string[] {
  return elements.flatMap((element) => {
    if (isSelectElement(element) || isPluralElement(element)) {
      return [
        element.value,
        ...Object.values(element.options).flatMap((option) =>
          argumentsOf(option.value),
        ),
      ];
    }
    return element.type === TYPE.argument || element.type === TYPE.number
      ? [element.value]
      : [];
  });
}

/** A message's placeholders that hold a quantity. */
function quantitiesIn(id: string): string[] {
  if (NOT_A_QUANTITY.has(id) || !(id in MESSAGES)) return [];
  return [
    ...new Set(
      argumentsOf(parse(MESSAGES[id])).filter((name) => QUANTITY.has(name)),
    ),
  ];
}

/** The last `const name = …` before `at` in the file, its initializer. */
function declared(
  file: ts.SourceFile,
  name: string,
  at: number,
): ts.Expression | undefined {
  let found: ts.Expression | undefined;
  const visit = (node: ts.Node) => {
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.name.text === name &&
      node.initializer &&
      node.getStart() < at
    ) {
      found = node.initializer;
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** Whether a value reaches the words written as the page writes it. */
function written(
  file: ts.SourceFile,
  value: ts.Expression,
  seen = new Set<string>(),
): boolean {
  if (ts.isParenthesizedExpression(value) || ts.isNonNullExpression(value)) {
    return written(file, value.expression, seen);
  }
  if (ts.isStringLiteralLike(value) || ts.isNumericLiteral(value)) return true;
  if (ts.isCallExpression(value)) {
    return (
      ts.isIdentifier(value.expression) && WRITERS.has(value.expression.text)
    );
  }
  if (ts.isConditionalExpression(value)) {
    return (
      written(file, value.whenTrue, seen) &&
      written(file, value.whenFalse, seen)
    );
  }
  // `left && readableQuantity(left)`: nothing, or the quantity written.
  if (
    ts.isBinaryExpression(value) &&
    value.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
  ) {
    return written(file, value.right, seen);
  }
  if (ts.isIdentifier(value) && !seen.has(value.text)) {
    const init = declared(file, value.text, value.getStart());
    return (
      init !== undefined && written(file, init, new Set([...seen, value.text]))
    );
  }
  return false;
}

/** The values object a call gives its message: a literal, or a const. */
function valuesOf(
  file: ts.SourceFile,
  call: ts.CallExpression,
): ts.ObjectLiteralExpression | undefined {
  const values = call.arguments[1];
  if (!values) return undefined;
  if (ts.isObjectLiteralExpression(values)) return values;
  if (ts.isIdentifier(values)) {
    const init = declared(file, values.text, values.getStart());
    if (init && ts.isObjectLiteralExpression(init)) return init;
  }
  return undefined;
}

/**
 * Each quantity a file's calls put in words without the helper, as
 * `id: placeholder`: a call whose first argument is `{ id, … }` naming a
 * message with a quantity's placeholder.
 */
export function unwritten(name: string, source: string): string[] {
  const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node)) {
      const first = node.arguments[0];
      const id =
        first &&
        ts.isObjectLiteralExpression(first) &&
        first.properties.find(
          (property): property is ts.PropertyAssignment =>
            ts.isPropertyAssignment(property) &&
            property.name.getText(file) === 'id' &&
            ts.isStringLiteral(property.initializer),
        );
      if (id) {
        const message = (id.initializer as ts.StringLiteral).text;
        const holes = quantitiesIn(message);
        const values = holes.length ? valuesOf(file, node) : undefined;
        for (const hole of holes) {
          const property = values?.properties.find(
            (each) => each.name?.getText(file) === hole,
          );
          const value =
            property && ts.isPropertyAssignment(property)
              ? property.initializer
              : property && ts.isShorthandPropertyAssignment(property)
                ? property.name
                : undefined;
          if (!value || !written(file, value)) {
            found.push(`${message}: ${hole}`);
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** Every module of src/, its tests left out. */
function modules(dir = SRC): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return modules(path);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')
      ? [relative(SRC, path)]
      : [];
  });
}

describe('a quantity in the server’s words', () => {
  const sources = modules().map(
    (module) => [module, readFileSync(join(SRC, module), 'utf8')] as const,
  );

  it('is written as the page writes it, in every message that holds one', () => {
    const left = sources.flatMap(([module, source]) =>
      unwritten(module, source).map((each) => `${module}: ${each}`),
    );
    expect(left).toEqual([]);
  });

  it('is read in the refusals that hold one, so a broken scan cannot pass', () => {
    const read = sources.flatMap(([module, source]) =>
      [...source.matchAll(/id: '([\w.]+)'/g)]
        .map((match) => match[1])
        .filter((id) => quantitiesIn(id).length > 0)
        .map((id) => `${module}: ${id}`),
    );
    for (const refusal of [
      'modules/orders/shipping.service.ts: orders.moreSkuThanWas',
      'modules/stock/lot-allocation.ts: stock.placeShort',
      'modules/return-authorizations/return-authorization-receipts.service.ts: rmas.numberRemainingSkuLeft',
    ]) {
      expect(read).toContain(refusal);
    }
  });

  it('fails a quantity passed on as SQL gave it, kept in a variable or not', () => {
    const planted = `
      t({ id: 'stock.placeShort' }, { sku, quantity: query.quantity, shortBy });
      const values = { sku, quantity: readableQuantity(q), shortBy: gap.shortBy };
      t({ id: 'stock.placeShort' }, values);
      const held = readableQuantity(check.held);
      t({ id: 'rmas.customerHoldsHeldSku' }, { held, sku });
    `;
    expect(unwritten('planted.ts', planted)).toEqual([
      'stock.placeShort: quantity',
      'stock.placeShort: shortBy',
      'stock.placeShort: shortBy',
    ]);
  });
});
