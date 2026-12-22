import type {
  Column,
  Content,
  ContentStack,
  ContentText,
  DynamicContent,
  Size,
  Style,
  TableCell,
} from 'pdfmake/interfaces';

import type { Locale } from '../../common/locales';
import { UNIT_WORDS } from '../../common/units';
import { t, type Translatable, translate } from '../../i18n/translate';
import type { DocumentText, Said } from './document-text';
import { piecesOf } from './fonts';
import {
  formatMoney,
  formatQuantity,
  formatUnitPrice,
  NO_VALUE,
} from './format';
import type { RaisedBy } from './parties';

/**
 * The parts every document shares, as the print pages drew them (ADR-055),
 * now for pdfmake (ADR-071): the logo, a warning banner, the masthead, a
 * party, the lines and the totals. The invoice and the credit note use the
 * same lines and totals, so a credit reads as the invoice it reverses.
 *
 * Sizes are the print pages' in points, a CSS pixel being 0.75 of one:
 * a title 18, a document number 15, a party 12, the lines and totals 10.5,
 * a heading above a party 9.
 */

/** The red of a warning that must survive the printer, as a border. */
const WARNING = '#d32f2f';
/** The rule under each line of a table. */
const RULE = '#e0e0e0';
/** A box's border, and the words at a page's foot. */
const QUIET = '#757575';
/** Space between a sheet's parts: the print pages' 24 px. */
export const GAP = 18;

const millimetres = (mm: number) => (mm / 25.4) * 72;

/** 16 mm, the margin the print pages had, in points. */
export const MARGIN = millimetres(16);

/**
 * Between a document's kind and its number, at its foot, and between two
 * values of one label: an invoice and its day.
 */
export const DOT = ' \u00b7 ';

/** The parts that are there: no null, no empty string. */
export function present<Part>(
  parts: (Part | null | false | undefined)[],
): Part[] {
  return parts.filter((part): part is Part => Boolean(part));
}

/**
 * A run of text in the families that have its characters: one piece, or a
 * line cut where a family lacks the next character (piecesOf).
 */
export function run(text: string, style: Style = {}): ContentText {
  const pieces = piecesOf(text);
  return pieces.length === 1
    ? { text, font: pieces[0].font, ...style }
    : { text: pieces, ...style };
}

/** A space a line never breaks at. */
const NO_BREAK = '\u00a0';

/**
 * A line as a document says it (#747): a phrase, as a run; or a label and
 * its value, the label in each language in the quieter colour, the value
 * once in the text's own.
 *
 * A value a person did not type is kept whole: its spaces do not break, so
 * where the line is too short the value moves to the next whole, as a word
 * does, and a tax number or a tracking number is never split in its middle
 * while it fits a line. One longer than a whole line is broken where the
 * line ends rather than run off the paper: in sideBySide's blocks, where
 * its block ends, since each block keeps its share (#785). Typed text
 * wraps as text does.
 */
export function said(text: Said, style: Style = {}): ContentText {
  if (typeof text === 'string') return run(text, style);
  const pieces = (part: string, own: Style = {}) =>
    part ? piecesOf(part).map((piece) => ({ ...piece, ...own })) : [];
  return {
    text: [
      ...(text.lead ? pieces(`${text.lead} `) : []),
      ...pieces(text.label, { color: QUIET }),
      ...pieces(text.gap),
      ...pieces(text.typed ? text.value : text.value.replaceAll(' ', NO_BREAK)),
    ],
    ...style,
  };
}

/** A sentence of the sheet's own, with a part's space beneath it. */
export function paragraph(text: Said): ContentText {
  return said(text, { fontSize: 10.5, margin: [0, 0, 0, GAP] });
}

/** The organization's logo, at most 60 mm wide and 18 mm tall (ADR-060). */
export function logo(dataUrl: string): Content {
  return {
    image: dataUrl,
    fit: [millimetres(60), millimetres(18)],
    margin: [0, 0, 0, GAP],
  };
}

/** A warning across the top of a sheet; each detail line one language's. */
export function banner(title: string, detail: string[]): Content {
  const ruled = () => 2;
  const red = () => WARNING;
  const padded = () => 12;
  return {
    table: {
      widths: ['*'],
      body: [
        [
          {
            stack: [
              run(title, { fontSize: 15, color: WARNING }),
              ...detail.map((line) =>
                run(line, { fontSize: 10.5, margin: [0, 2, 0, 0] }),
              ),
            ],
          },
        ],
      ],
    },
    layout: {
      hLineWidth: ruled,
      vLineWidth: ruled,
      hLineColor: red,
      vLineColor: red,
      paddingLeft: padded,
      paddingRight: padded,
      paddingTop: padded,
      paddingBottom: padded,
    },
    margin: [0, 0, 0, GAP],
  };
}

/**
 * The top of a sheet: the title, and beneath it its number or whose it
 * is; on the right its dates and references, those it has.
 */
export function masthead(
  title: string,
  beneath: Content | null,
  facts: (Said | null | false | undefined)[],
): Content {
  return {
    columns: [
      {
        width: '*',
        stack: [run(title, { fontSize: 18 }), ...(beneath ? [beneath] : [])],
      },
      {
        width: 'auto',
        stack: present(facts).map((fact) =>
          said(fact, { fontSize: 10.5, alignment: 'right' }),
        ),
      },
    ],
    margin: [0, 0, 0, GAP],
  };
}

/**
 * Blocks side by side, as a sheet's parties sit, each an equal share of
 * the line (#785). A share, not pdfmake's '*': a star column widens to its
 * longest unbroken word, so a long tracking number pushed the row past the
 * paper; in a share of its own it breaks where its block ends.
 */
export function sideBySide(blocks: Content[]): Content {
  const share = `${100 / blocks.length}%`;
  return {
    columns: blocks.map((each) => ({ width: share, stack: [each] })),
    columnGap: 36,
    margin: [0, 0, 0, GAP],
  };
}

/** A heading, then one line for each part there is. */
export function block(
  heading: string,
  lines: (Said | null | false | undefined)[],
  extra: Content[] = [],
): Content {
  return {
    stack: [
      run(heading.toUpperCase(), {
        fontSize: 9,
        characterSpacing: 0.75,
        margin: [0, 0, 0, 2],
      }),
      ...present(lines).map((line) => said(line, { fontSize: 12 })),
      ...extra,
    ],
  };
}

/**
 * An address as a letter is addressed: each street line, then the city,
 * region and postal code on one, then the country.
 */
export function addressLines([
  line1,
  line2,
  city,
  region,
  postalCode,
  country,
]: (string | null | undefined)[]): (string | null | undefined)[] {
  return [
    line1,
    line2,
    // eslint-disable-next-line no-restricted-syntax -- an address's parts on one line, not names in a list (ADR-071)
    present([city, region, postalCode]).join(', '),
    country,
  ];
}

/** A name and an address, one line per part, as a letter is addressed. */
export function party(
  heading: string,
  name: string | null,
  lines: (string | null)[],
  extra: Content[] = [],
): Content {
  return block(heading, [name, ...addressLines(lines)], extra);
}

/** The seller as a document's From, its tax registration beneath. */
export function sellerParty(
  doc: DocumentText,
  name: string | null,
  lines: (string | null)[],
  taxNumber: string | null,
): Content {
  return party(
    doc.label(t({ id: 'documents.from', defaultMessage: 'From' })),
    name,
    lines,
    taxRegistration(doc, taxNumber),
  );
}

/** The seller's tax registration, under its name: nothing without one. */
export function taxRegistration(
  doc: DocumentText,
  taxNumber: string | null,
): Content[] {
  return taxNumber
    ? [
        said(
          doc.labelled({
            phrase: t(
              {
                id: 'documents.taxRegistration',
                defaultMessage: 'Tax registration {number}',
              },
              { number: taxNumber },
            ),
            label: t({
              id: 'documents.taxRegistration.label',
              defaultMessage: 'Tax registration',
            }),
            value: taxNumber,
          }),
          { fontSize: 10.5 },
        ),
      ]
    : [];
}

/** A table's rules: one under the header and under each line. */
const LINES_LAYOUT = {
  hLineWidth: (index: number) => (index === 0 ? 0 : 0.75),
  vLineWidth: () => 0,
  hLineColor: () => RULE,
  paddingLeft: () => 6,
  paddingRight: () => 6,
  paddingTop: () => 4,
  paddingBottom: () => 4,
};

/** A column's heading, in a table of lines. */
export function head(
  text: string,
  alignment: 'left' | 'right' = 'left',
): ContentText {
  return run(text, { fontSize: 10.5, bold: true, alignment });
}

/** A cell, in a table of lines: a figure on the right never wraps. */
export function cell(
  text: string,
  alignment: 'left' | 'right' = 'left',
): ContentText {
  return run(text, {
    fontSize: 10.5,
    alignment,
    noWrap: alignment === 'right',
  });
}

/** A table of lines under its headings, ruled under each one. */
export function linesOf(
  widths: Size[],
  header: TableCell[],
  rows: TableCell[][],
  /** Each row kept on one page, where one is several lines tall. */
  wholeRows = false,
): Content {
  return {
    table: {
      headerRows: 1,
      widths,
      body: [header, ...rows],
      dontBreakRows: wholeRows,
    },
    layout: LINES_LAYOUT,
    margin: [0, 0, 0, GAP],
  };
}

/**
 * An item's cell in a table of lines: its name in each language on its own
 * line, the same weight, the second only when it differs.
 */
export function itemNames(line: {
  description: string;
  secondDescription: string | null;
}): ContentStack {
  return {
    stack: [
      run(line.description, { fontSize: 10.5 }),
      ...(line.secondDescription && line.secondDescription !== line.description
        ? [run(line.secondDescription, { fontSize: 10.5 })]
        : []),
    ],
  };
}

/** One billed line, as an invoice or a credit note prints it. */
export interface SheetLine {
  sku: string;
  description: string;
  /** The name in the second language, copied at issue; null for one. */
  secondDescription: string | null;
  quantity: string;
  unitPrice: string;
  taxCodeName: string | null;
  /** Before tax; null prints a dash. */
  netAmount: string | null;
}

/**
 * The lines of an invoice or a credit note: the same columns in the same
 * order on both. Each language's name on its own line, the same weight:
 * the second is not a footnote to the first.
 */
export function linesTable(
  doc: DocumentText,
  currency: string,
  lines: SheetLine[],
): Content {
  const money = (amount: string | null) =>
    formatMoney(amount, currency, doc.locale);

  const header: TableCell[] = [
    head(doc.label(t({ id: 'documents.sku', defaultMessage: 'Code' }))),
    head(doc.label(t({ id: 'documents.item', defaultMessage: 'Item' }))),
    head(
      doc.label(t({ id: 'documents.quantity', defaultMessage: 'Quantity' })),
      'right',
    ),
    head(
      doc.label(t({ id: 'documents.unitPrice', defaultMessage: 'Unit price' })),
      'right',
    ),
    head(doc.label(t({ id: 'documents.tax', defaultMessage: 'Tax' }))),
    head(
      doc.label(t({ id: 'documents.amount', defaultMessage: 'Amount' })),
      'right',
    ),
  ];

  const rows: TableCell[][] = lines.map((line) => [
    cell(line.sku),
    itemNames(line),
    cell(formatQuantity(line.quantity, doc.locale), 'right'),
    cell(formatUnitPrice(line.unitPrice, currency, doc.locale), 'right'),
    cell(line.taxCodeName ?? NO_VALUE),
    cell(money(line.netAmount), 'right'),
  ]);

  return linesOf(['auto', '*', 'auto', 'auto', 'auto', 'auto'], header, rows);
}

/** A tax as a document totals it. */
export interface SheetTax {
  name: string;
  rate: string;
  taxableAmount: string;
  amount: string;
}

/** A rate as a message, its figure in a language's own way. */
function rateOf(rate: string, tag: string): Translatable {
  return t(
    { id: 'documents.rate', defaultMessage: '{value}%' },
    { value: formatQuantity(rate, tag) },
  );
}

/** "9.975%" in English, "9,975 %" in French: a rate in one language. */
function rateIn(rate: string, language: Locale, tag: string): string {
  return translate(rateOf(rate, tag), language);
}

/**
 * Subtotal, one line per tax, and the total, right-aligned under the
 * lines. The currency code is spelled out beside the total, because "$"
 * alone is five currencies.
 */
export function totals(
  doc: DocumentText,
  currency: string,
  subtotal: string | null,
  taxes: SheetTax[],
  total: string | null,
  /** "Total" or "Total credited". */
  totalLabel: Translatable,
): Content {
  const money = (amount: string | null) =>
    formatMoney(amount, currency, doc.locale);
  const row = (label: Said, amount: string, bold = false): TableCell[] => [
    said(label, { fontSize: 10.5, bold }),
    run(amount, { fontSize: 10.5, bold, alignment: 'right', noWrap: true }),
  ];

  const body: TableCell[][] = [
    row(
      doc.label(t({ id: 'documents.subtotal', defaultMessage: 'Subtotal' })),
      money(subtotal),
    ),
    ...taxes.map((tax) =>
      row(
        doc.labelled({
          phrase: (language, tag) =>
            t(
              {
                id: 'documents.taxOn',
                defaultMessage: '{tax} {rate} on {amount}',
              },
              {
                tax: tax.name,
                rate: rateIn(tax.rate, language, tag),
                amount: money(tax.taxableAmount),
              },
            ),
          // The tax's name and rate once, then "on" in each language.
          lead: `${tax.name} ${doc.once((_language, tag) => rateOf(tax.rate, tag))}`,
          label: t({ id: 'documents.taxOn.label', defaultMessage: 'on' }),
          value: money(tax.taxableAmount),
        }),
        money(tax.amount),
      ),
    ),
    row(
      doc.labelled({
        phrase: t(
          { id: 'documents.totalIn', defaultMessage: '{total} ({currency})' },
          { total: totalLabel, currency },
        ),
        label: totalLabel,
        value: `(${currency})`,
      }),
      money(total),
      true,
    ),
  ];

  return {
    columns: [
      { width: '*', text: '' },
      {
        width: 'auto',
        table: { widths: ['auto', 'auto'], body },
        layout: {
          hLineWidth: () => 0,
          vLineWidth: () => 0,
          paddingLeft: (column: number) => (column === 0 ? 0 : 24),
          paddingRight: () => 0,
          paddingTop: () => 2,
          paddingBottom: () => 2,
        },
      },
    ],
    margin: [0, 0, 0, GAP],
  };
}

/**
 * Every page's foot, on all six documents (ADR-071, amended): the
 * document's kind and number, and "Page 1 of 2", so a second page found
 * loose says what it belongs to.
 */
export function pageFooter(doc: DocumentText, which: string): DynamicContent {
  return (page: number, count: number) => ({
    columns: [
      run(which, { fontSize: 8.5, color: QUIET }),
      said(
        doc.labelled({
          phrase: t(
            {
              id: 'documents.pageOf',
              defaultMessage: 'Page {page} of {count}',
            },
            { page, count },
          ),
          label: t({ id: 'documents.pageOf.label', defaultMessage: 'Page' }),
          // "1 / 2", which a reader of either language follows.
          value: `${page} / ${count}`,
        }),
        { fontSize: 8.5, color: QUIET, alignment: 'right' },
      ),
    ],
    margin: [MARGIN, MARGIN / 2, MARGIN, 0],
  });
}

/** "Purchase order · PO-000045": the kind in each language, the number once. */
export function kindAndNumber(kind: string, number: string): string {
  return `${kind}${DOT}${number}`;
}

/**
 * A boxed note a reader must not miss: the pro forma's "nothing is owed",
 * the purchase order's number to quote, the RMA's number on every box.
 * Each line one language's, or one per sentence.
 */
export function notice(lines: string[], emphasis = false): Content {
  const thin = () => 0.75;
  const quiet = () => QUIET;
  const padded = () => 10;
  return {
    table: {
      widths: ['*'],
      body: [
        [
          {
            stack: lines.map((line, index) =>
              run(line, {
                fontSize: 10.5,
                bold: emphasis && index === 0,
                margin: [0, index === 0 ? 0 : 3, 0, 0],
              }),
            ),
          },
        ],
      ],
    },
    layout: {
      hLineWidth: thin,
      vLineWidth: thin,
      hLineColor: quiet,
      vLineColor: quiet,
      paddingLeft: padded,
      paddingRight: padded,
      paddingTop: padded,
      paddingBottom: padded,
    },
    margin: [0, 0, 0, GAP],
  };
}

/**
 * Where whoever takes the goods signs (#739): their name in print, the
 * signature and the date, each a ruled line with its label under it, once
 * whatever the paper's languages, each language's label on a line of its
 * own; under a heading where the paper names who signs, as the supplier
 * return's Collected by, and with the name already typed on its line
 * where a paper has one (`typed`, null where none was typed). Never split
 * over two pages.
 */
export function signingBlock(
  doc: DocumentText,
  name: Translatable,
  heading?: Translatable,
  typed?: string | null,
): Content {
  // A row above the lines where the name may be typed, in every column,
  // so the three lines stay level.
  const above = (written: string | null | undefined): Content[] =>
    typed === undefined ? [] : [run(written || ' ', { fontSize: 10.5 })];
  const field = (
    width: string,
    label: Translatable,
    written?: string | null,
  ): Column => ({
    width,
    stack: [...above(written), ruled(label)],
  });
  const ruled = (label: Translatable): Content => ({
    table: {
      widths: ['*'],
      body: [
        [
          {
            stack: doc.lines(label).map((line) => run(line, { fontSize: 9 })),
          },
        ],
      ],
    },
    layout: {
      hLineWidth: (index) => (index === 0 ? 0.75 : 0),
      vLineWidth: () => 0,
      paddingLeft: () => 0,
      paddingRight: () => 0,
      paddingTop: () => 3,
      paddingBottom: () => 0,
    },
  });

  return {
    stack: [
      ...(heading
        ? [
            run(doc.label(heading).toUpperCase(), {
              fontSize: 9,
              characterSpacing: 0.75,
              // Room under it to write on.
              margin: [0, 0, 0, 30],
            }),
          ]
        : []),
      {
        columns: [
          field('40%', name, typed),
          field(
            '40%',
            t({ id: 'documents.signature', defaultMessage: 'Signature' }),
          ),
          field('20%', t({ id: 'documents.date', defaultMessage: 'Date' })),
        ],
        columnGap: GAP,
      },
    ],
    unbreakable: true,
    // Room above the lines to write on, or above the heading.
    margin: [0, heading ? GAP : 36, 0, 0],
  };
}

/**
 * An item's cell, its names first and its code after, quieter: where a
 * paper has no column for the code.
 */
export function itemNamesAndCode(line: {
  sku: string;
  description: string;
  secondDescription: string | null;
}): ContentStack {
  return {
    stack: [
      ...itemNames(line).stack,
      run(line.sku, { fontSize: 9, color: QUIET }),
    ],
  };
}

/** Between a place's names, "Zone A › Shelf 1", as the screens write it. */
export const PATH = ' › ';

/**
 * The longest code a list keeps whole on one line: one word, never broken
 * at a hyphen or in its middle. It starts a line of its own, across every
 * column but the shelf, so even 20 of the widest letter fit on A4. A
 * longer code may break at any letter, so it wraps there and never runs
 * off the page.
 */
const WHOLE_CODE = 20;

/**
 * An item on a paper for the floor, a pick list or a count sheet: its code
 * first, as the shelf's label has it, then its name.
 */
export function codeAndName(line: {
  sku: string;
  description: string;
}): ContentText {
  return {
    text: [
      run(line.sku, {
        bold: true,
        ...(line.sku.length <= WHOLE_CODE
          ? { noWrap: true }
          : { wordBreak: 'break-all' }),
      }),
      ' ',
      run(line.description),
    ],
    fontSize: 10.5,
  };
}

/**
 * The columns under a line's code and name, and under Item in the
 * heading, the same widths in every row, so they align.
 */
export function underItem(widths: Size[], cells: Content[]): Content {
  return {
    columns: cells.map((each, index) => ({
      width: widths[index],
      stack: [each],
    })),
    columnGap: 8,
  };
}

/**
 * What is written by hand at a paper's end, Picked by and Checked by, each
 * a ruled line with its label under it, as the packing slip's receiver
 * signs: never split over two pages.
 */
export function writtenBy(doc: DocumentText, labels: Translatable[]): Content {
  const field = (label: Translatable): Column => ({
    width: '40%',
    table: {
      widths: ['*'],
      body: [[run(doc.label(label), { fontSize: 9 })]],
    },
    layout: {
      hLineWidth: (index) => (index === 0 ? 0.75 : 0),
      vLineWidth: () => 0,
      paddingLeft: () => 0,
      paddingRight: () => 0,
      paddingTop: () => 3,
      paddingBottom: () => 0,
    },
  });

  return {
    stack: [{ columns: labels.map(field), columnGap: GAP }],
    unbreakable: true,
    // Room above the lines to write on.
    margin: [0, 36, 0, 0],
  };
}

/** "20 box": the figure once, the unit in each language. */
export function quantityWithUnit(
  doc: DocumentText,
  quantity: string,
  unitOfMeasure: string,
): string {
  const unit = UNIT_WORDS[unitOfMeasure];
  return [
    formatQuantity(quantity, doc.locale),
    unit ? doc.label(unit) : unitOfMeasure,
  ].join(' ');
}

/**
 * "Raised by Bob Zhou, Purchasing · 604 555 0142": who to call about a
 * purchase order or an RMA, as typed in their membership. Nothing when
 * nobody is left to name.
 */
export function raisedByLine(
  doc: DocumentText,
  person: RaisedBy | null,
): Content[] {
  if (!person) return [];
  // The parts as values, so each language punctuates them its own way.
  const parts = {
    name: person.name,
    jobTitle: person.jobTitle || 'none',
    phone: person.workPhone || 'none',
  };
  return [
    paragraph(
      doc.labelled({
        phrase: t(
          {
            id: 'documents.raisedBy',
            defaultMessage:
              'Raised by {name}{jobTitle, select, none {} other {, {jobTitle}}}{phone, select, none {} other { · {phone}}}',
          },
          parts,
        ),
        label: t({
          id: 'documents.raisedBy.label',
          defaultMessage: 'Raised by',
        }),
        value: t(
          {
            id: 'documents.raisedBy.who',
            defaultMessage:
              '{name}{jobTitle, select, none {} other {, {jobTitle}}}{phone, select, none {} other { · {phone}}}',
          },
          parts,
        ),
        typed: true,
      }),
    ),
  ];
}
