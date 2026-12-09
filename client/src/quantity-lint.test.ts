// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { messageOf, refusalsOf } from './test/lint';

/**
 * A dialog's words write a quantity as the page does (ADR-090's Numbers,
 * #160), read through eslint.config.js as npm run lint reads it: in a file
 * that draws MUI's Dialog, withUnit and a formatQuantity read as words are
 * refused; a field's value keeps its four places, and a file with no
 * dialog, or a test, is left alone.
 */
const refusals = refusalsOf(
  'foundation/no-padded-quantity',
  'src/sample/sample-dialog.tsx',
);

const REFUSED = await messageOf('foundation/no-padded-quantity', 'refused');

/** A dialog's file around `body`, which may use q, unit, intl and setQ. */
const dialog = (body: string) => `
import { Dialog, TextField } from '@mui/material';
import { useState } from 'react';
import { useIntl } from 'react-intl';
import { formatQuantity, listNameParts } from '../lib/format';
import { withUnit } from '../products/units';
export function Sample({ q, unit }: { q: string; unit: string }) {
  const intl = useIntl();
  const [value, setQ] = useState(formatQuantity(q));
  ${body}
}`;

describe("a quantity in a dialog's words", () => {
  it.each([
    [
      "a sentence's value",
      `return <Dialog open>{intl.formatMessage({ id: 'a', defaultMessage: '{n} left' }, { n: formatQuantity(q) })}</Dialog>;`,
    ],
    [
      'a JSX child',
      'return <Dialog open><td>{formatQuantity(q)}</td></Dialog>;',
    ],
    ['a template', 'return <Dialog open>{`A ${formatQuantity(q)}`}</Dialog>;'],
    [
      'a list',
      "return <Dialog open>{intl.formatList([formatQuantity(q)], { type: 'conjunction' })}</Dialog>;",
    ],
    [
      "a list's parts",
      'return <Dialog open>{listNameParts(intl, [formatQuantity(q)])}</Dialog>;',
    ],
    [
      'an array joined',
      "return <Dialog open>{['A', formatQuantity(q)].join(' — ')}</Dialog>;",
    ],
    [
      'a variable read as a child',
      'const amount = formatQuantity(q);\n  return <Dialog open>{amount}</Dialog>;',
    ],
    [
      "a field's help",
      'return <Dialog open><TextField value={value} helperText={formatQuantity(q)} /></Dialog>;',
    ],
    [
      'withUnit anywhere',
      'const amount = withUnit(q, unit, intl);\n  return <Dialog open>{value}{amount.length}</Dialog>;',
    ],
  ])('is refused: %s', async (_, body) => {
    expect(await refusals(dialog(body))).toEqual([REFUSED]);
  });

  it.each([
    [
      "a field's value",
      'return <Dialog open><TextField value={value || formatQuantity(q)} /></Dialog>;',
    ],
    [
      "a setter's argument, in a field's event",
      'return <Dialog open><TextField value={value} onFocus={() => setQ(formatQuantity(q))} /></Dialog>;',
    ],
    [
      'a variable kept for a field',
      'const start = formatQuantity(q);\n  return <Dialog open><TextField defaultValue={start} /></Dialog>;',
    ],
  ])('passes %s', async (_, body) => {
    expect(await refusals(dialog(body))).toEqual([]);
  });

  it('leaves a file with no dialog alone', async () => {
    expect(
      await refusals(
        dialog('return <p>{formatQuantity(q)}</p>;').replace(
          'Dialog, TextField',
          'TextField',
        ),
        'src/sample/sample-panel.tsx',
      ),
    ).toEqual([]);
  });

  it('leaves a test alone', async () => {
    expect(
      await refusals(
        dialog('return <Dialog open>{formatQuantity(q)}</Dialog>;'),
        'src/sample/sample-dialog.test.tsx',
      ),
    ).toEqual([]);
  });
});
