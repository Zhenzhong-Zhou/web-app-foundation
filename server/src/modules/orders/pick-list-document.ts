import type {
  Column,
  Content,
  ContentTable,
  TableCell,
} from 'pdfmake/interfaces';

import type { DocumentText } from '../../core/documents/document-text';
import type {
  Drawing,
  Printable,
} from '../../core/documents/documents.service';
import {
  formatMoment,
  formatQuantity,
  NO_VALUE,
} from '../../core/documents/format';
import {
  cell,
  DOT,
  GAP,
  head,
  kindAndNumber,
  linesOf,
  masthead,
  notice,
  paragraph,
  quantityWithUnit,
  run,
} from '../../core/documents/sheet';
import { t, type Translatable } from '../../i18n/translate';
import type { PickListPrint } from './pick-lists.service';

const TITLE = t({ id: 'documents.pickList', defaultMessage: 'Pick list' });

/** Between a shelf's names, "Zone A › Shelf 1", as the screens write it. */
const PATH = ' › ';

/**
 * The longest code a list keeps whole on one line: one word, never broken
 * at a hyphen or in its middle. It starts a line of its own, across every
 * column but the shelf, so even 20 of the widest letter fit on A4. A
 * longer code may break at any letter, so it wraps there and never runs
 * off the page.
 */
const WHOLE_CODE = 20;

/**
 * A sale's pick list as a PDF (ADR-097, R6), drawn by the documents' own
 * renderer and on the organization's letterhead, though no customer gets
 * it: in one language, of whoever prints it (5a), never the order's
 * document languages. Which print it is and when, and which it replaces,
 * so two papers on the floor can be told apart; the picking note; what
 * could not be picked and the customer's minimum shelf life, at the top;
 * then one lot on one shelf a line, in shelf order, with a blank for what
 * was picked, a box to tick and a blank for another lot taken; the rule
 * that chose the lots; Picked by and Checked by.
 */
function pickListDocument(print: PickListPrint, doc: DocumentText): Drawing {
  const say = (message: Translatable) => doc.label(message);
  const moment = (value: Date) => formatMoment(value, doc.locale, doc.timeZone);
  const small = (text: string) => run(text, { fontSize: 10.5 });
  const title = say(TITLE);

  const content: Content[] = [
    masthead(
      title,
      {
        stack: [
          small(
            say(
              t({
                id: 'documents.pickList.internal',
                defaultMessage: 'Internal. Not for the customer.',
              }),
            ),
          ),
          run(
            print.replaces
              ? say(
                  t(
                    {
                      id: 'documents.pickList.printReplaces',
                      defaultMessage:
                        'Print {number}, replacing print {before} of {when}',
                    },
                    {
                      number: print.number,
                      before: print.replaces.number,
                      when: moment(print.replaces.printedAt),
                    },
                  ),
                )
              : say(
                  t(
                    {
                      id: 'documents.pickList.print',
                      defaultMessage: 'Print {number}',
                    },
                    { number: print.number },
                  ),
                ),
            { fontSize: 10.5, bold: true },
          ),
        ],
      },
      [
        say(
          t(
            { id: 'documents.orderNumber', defaultMessage: 'Order {number}' },
            { number: print.order.number },
          ),
        ),
        say(
          t(
            {
              id: 'documents.pickList.customer',
              defaultMessage: 'Customer {name}',
            },
            { name: print.order.partnerName },
          ),
        ),
        say(
          print.place.hasPlacesInside
            ? t(
                {
                  id: 'documents.pickList.fromWhole',
                  defaultMessage: 'Pick from {place} (all of it)',
                },
                { place: [...print.place.path, print.place.name].join(PATH) },
              )
            : t(
                {
                  id: 'documents.pickList.from',
                  defaultMessage: 'Pick from {place}',
                },
                { place: [...print.place.path, print.place.name].join(PATH) },
              ),
        ),
        say(
          t(
            {
              id: 'documents.pickList.printed',
              defaultMessage: 'Printed {when}',
            },
            { when: moment(print.printedAt) },
          ),
        ),
      ],
    ),
  ];

  if (print.order.pickingNote) {
    content.push(
      notice(
        [
          say(
            t(
              {
                id: 'documents.pickList.note',
                defaultMessage: 'Picking note: {note}',
              },
              { note: print.order.pickingNote },
            ),
          ),
        ],
        true,
      ),
    );
  }

  // The customer's minimum shelf life, which chose the lots (2a).
  if (print.order.minDaysLeft) {
    content.push(
      notice(
        [
          say(
            t(
              {
                id: 'documents.pickList.minDaysLeft',
                defaultMessage:
                  'Customer needs {days, plural, one {# day} other {# days}} left: no lot with fewer is listed. Take no other lot with fewer.',
              },
              { days: print.order.minDaysLeft },
            ),
          ),
        ],
        true,
      ),
    );
  }

  // What cannot be picked, said before anything is picked (ADR-097, R6).
  if (print.missing.length) {
    content.push(
      notice(
        print.missing.map((line) =>
          say(
            t(
              {
                id: 'documents.pickList.covers',
                defaultMessage:
                  '{sku} {name}: the list covers {covered} of {outstanding}. The rest cannot ship yet.',
              },
              {
                covered: formatQuantity(line.covered, doc.locale),
                outstanding: quantityWithUnit(
                  doc,
                  line.outstanding,
                  line.unitOfMeasure,
                ),
                sku: line.sku,
                name: line.description,
              },
            ),
          ),
        ),
      ),
    );
  }

  // A line is one row, kept on one page: its shelf, then its code and
  // name on a line of their own, across the row, and under them its lot,
  // in columns the heading's row draws alike, so they align.
  const header: TableCell[] = [
    head(say(t({ id: 'documents.pickList.shelf', defaultMessage: 'Shelf' }))),
    {
      stack: [
        head(say(t({ id: 'documents.item', defaultMessage: 'Item' }))),
        underItem([
          head(say(t({ id: 'documents.lot', defaultMessage: 'Lot' }))),
          head(say(t({ id: 'documents.expires', defaultMessage: 'Expires' }))),
          head(
            say(t({ id: 'documents.pickList.pick', defaultMessage: 'Pick' })),
            'right',
          ),
          head(
            say(
              t({ id: 'documents.pickList.picked', defaultMessage: 'Picked' }),
            ),
          ),
          head(
            say(t({ id: 'documents.pickList.done', defaultMessage: 'Done' })),
          ),
          head(
            say(
              t({
                id: 'documents.pickList.otherLot',
                defaultMessage: 'Other lot taken',
              }),
            ),
          ),
        ]),
      ],
    },
  ];
  const rows: TableCell[][] = print.lines.map((line) => [
    cell(line.shelf.join(PATH)),
    {
      stack: [
        {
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
        },
        underItem([
          cell(line.lotCode ?? NO_VALUE),
          cell(
            line.expiresAt
              ? doc.day(line.expiresAt)
              : line.expiry === 'unknown'
                ? say(
                    t({
                      id: 'documents.pickList.expiryToAdd',
                      defaultMessage: 'Expiry to add',
                    }),
                  )
                : NO_VALUE,
          ),
          // Its column fixed, a long figure wraps rather than run into
          // the next.
          {
            ...cell(
              quantityWithUnit(doc, line.quantity, line.unitOfMeasure),
              'right',
            ),
            noWrap: false,
          },
          // Blanks to write on, and a box to tick.
          cell(''),
          {
            canvas: [
              { type: 'rect', x: 0, y: 1, w: 10, h: 10, lineWidth: 0.75 },
            ],
          },
          cell(''),
        ]),
      ],
    },
  ]);

  const lines = linesOf(['auto', '*'], header, rows) as ContentTable;
  content.push({ ...lines, table: { ...lines.table, dontBreakRows: true } });

  content.push(
    paragraph(
      say(
        t({
          id: 'documents.pickList.rule',
          defaultMessage:
            'Lots: earliest expiry first, then oldest first. Expired lots are never listed.',
        }),
      ),
    ),
  );

  content.push(signatures(doc));

  return { info: { title }, content };
}

/**
 * The columns under a line's code and name, and under Item in the
 * heading, the same widths in every row, so they align: Lot, Expires,
 * Pick, Picked, Done, and Other lot taken, which takes what is left.
 */
function underItem(cells: Content[]): Content {
  return {
    columns: cells.map((each, index) => ({
      width: UNDER_ITEM[index],
      stack: [each],
    })),
    columnGap: 8,
  };
}

const UNDER_ITEM = [72, 80, 60, 48, 28, '*'];

/**
 * Picked by and Checked by, each a ruled line with its label under it, as
 * the packing slip's receiver signs: never split over two pages.
 */
function signatures(doc: DocumentText): Content {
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
    stack: [
      {
        columns: [
          field(
            t({
              id: 'documents.pickList.pickedBy',
              defaultMessage: 'Picked by',
            }),
          ),
          field(
            t({
              id: 'documents.pickList.checkedBy',
              defaultMessage: 'Checked by',
            }),
          ),
        ],
        columnGap: GAP,
      },
    ],
    unbreakable: true,
    // Room above the lines to write on.
    margin: [0, 36, 0, 0],
  };
}

/**
 * The print for its PDF route: in its reader's language alone, formatted
 * in the organization's country as it is now, named by its order and
 * which print it is.
 */
export function printablePickList(print: PickListPrint): Printable {
  const which = (doc: DocumentText) =>
    doc.label(
      t(
        { id: 'documents.pickList.print', defaultMessage: 'Print {number}' },
        { number: print.number },
      ),
    );
  return {
    language: print.language,
    secondLanguage: null,
    sellerCountry: null,
    name: () => `pick-list-${print.order.number}-${print.number}.pdf`,
    which: (doc) =>
      kindAndNumber(
        doc.label(TITLE),
        `${print.order.number}${DOT}${which(doc)}`,
      ),
    draw: (doc) => pickListDocument(print, doc),
  };
}
