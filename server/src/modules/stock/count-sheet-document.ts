import type { Content, ContentText, TableCell } from 'pdfmake/interfaces';

import type { Locale } from '../../common/locales';
import { UNIT_WORDS } from '../../common/units';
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
  codeAndName,
  DOT,
  head,
  kindAndNumber,
  linesOf,
  masthead,
  paragraph,
  PATH,
  present,
  quantityWithUnit,
  run,
  underItem,
  writtenBy,
} from '../../core/documents/sheet';
import { joinList, t, type Translatable } from '../../i18n/translate';
import { RESULT_WORDS, WHY_WORDS } from './count-sheet-exports';
import type {
  CountSheetDetail,
  CountSheetLine,
} from './dto/count-sheet-response.dto';

const TITLE = t({ id: 'documents.countSheet', defaultMessage: 'Count sheet' });

/** To count on: Lot, Expires, Unit, and Counted, which takes what is left. */
const TO_COUNT = [84, 84, 64, '*'];

/** The record: Lot and its expiry, then Book, Counted, Difference, Result. */
const RECORD = ['*', 66, 66, 66, 66];

/** How long the line to write a count on is. */
const BLANK = 110;

/** A sheet, when it is printed and the language it is read in. */
export interface CountSheetPrint {
  sheet: CountSheetDetail;
  printedAt: Date;
  language: Locale;
}

/**
 * A count sheet as a PDF (ADR-101, R14), in one language, of whoever
 * prints it, as the pick list is. Before Submit it is the paper to count
 * on: a line to write on for each count still to be typed, those typed
 * already as the counting page shows them, and no book quantity, which
 * the sheet given here never holds then (R3). Submitted, it is the record:
 * book, counted, difference and result, who counted and who submitted.
 */
function countSheetDocument(
  { sheet, printedAt, language }: CountSheetPrint,
  doc: DocumentText,
): Drawing {
  const say = (message: Translatable) => doc.label(message);
  const moment = (value: Date) => formatMoment(value, doc.locale, doc.timeZone);
  const title = say(TITLE);
  const submitted = sheet.status === 'submitted';
  const place = placeNames(sheet);

  const facts = [
    place.join(PATH),
    say(
      t(
        {
          id: 'documents.countSheet.started',
          defaultMessage: 'Started {when} by {name}',
        },
        { when: moment(sheet.startedAt), name: sheet.startedByName },
      ),
    ),
    sheet.submittedAt && sheet.submittedByName
      ? say(
          t(
            {
              id: 'documents.countSheet.submitted',
              defaultMessage: 'Submitted {when} by {name}',
            },
            { when: moment(sheet.submittedAt), name: sheet.submittedByName },
          ),
        )
      : say(
          t(
            {
              id: 'documents.countSheet.printed',
              defaultMessage: 'Printed {when}',
            },
            { when: moment(printedAt) },
          ),
        ),
  ];
  const content: Content[] = [
    masthead(title, run(sheet.number, { fontSize: 15 }), facts),
    ...(submitted
      ? outcome(sheet, doc, language)
      : sheet.lines.some((line) => isToWrite(sheet, line))
        ? [
            paragraph(
              say(
                t({
                  id: 'documents.countSheet.howTo',
                  defaultMessage:
                    'Write what is there on each line, and 0 where there is none. A line left empty is not counted.',
                }),
              ),
            ),
          ]
        : []),
  ];

  // The shelf, only where the place has some, and by its path below it.
  const hasShelves =
    place.length > 0 &&
    sheet.lines.some((line) => line.locationId !== sheet.locationId);
  const shelfOf = (line: CountSheetLine) => {
    const path = placeNames(line);
    return (path.slice(place.length).join(PATH) || path.at(-1)) ?? NO_VALUE;
  };
  const [heads, cells] = submitted
    ? [recordHeads(doc), recordLine]
    : [toCountHeads(doc), toCountLine];

  const header: TableCell[] = [
    ...(hasShelves
      ? [
          head(
            say(
              t({
                id: 'documents.countSheet.shelf',
                defaultMessage: 'Shelf',
              }),
            ),
          ),
        ]
      : []),
    {
      stack: [
        head(say(t({ id: 'documents.item', defaultMessage: 'Item' }))),
        heads,
      ],
    },
  ];
  const rows = sheet.lines.map((line): TableCell[] => [
    ...(hasShelves ? [cell(shelfOf(line))] : []),
    { stack: [codeAndName(line), ...cells(sheet, line, doc)] },
  ]);
  // A line is kept on one page, its count beside its item.
  content.push(linesOf(hasShelves ? ['auto', '*'] : ['*'], header, rows, true));

  if (!submitted) {
    content.push(
      writtenBy(doc, [
        t({
          id: 'documents.countSheet.countedBy',
          defaultMessage: 'Counted by',
        }),
        t({ id: 'documents.date', defaultMessage: 'Date' }),
      ]),
    );
  }

  return { info: { title }, content };
}

/** A place's names, the site first; none for a reader who may not see it. */
function placeNames({
  locationPath,
  locationName,
}: Pick<CountSheetLine, 'locationPath' | 'locationName'>): string[] {
  return locationName === null ? [] : [...locationPath, locationName];
}

/** Whether its count is still to be typed, so written by hand first (J4). */
function isToWrite(sheet: CountSheetDetail, line: CountSheetLine): boolean {
  return (
    sheet.status === 'counting' && line.toCount && line.countedQuantity === null
  );
}

/** How the count came out, at the record's top, as its page has it. */
function outcome(
  sheet: CountSheetDetail,
  doc: DocumentText,
  language: Locale,
): Content[] {
  const counted = sheet.lines.filter((line) => line.countedQuantity !== null);
  const matches = counted.filter((line) => line.result === 'matches').length;
  const counters = [
    ...new Set(counted.flatMap((line) => line.countedByName ?? [])),
  ];
  const lastCounted = Math.max(
    ...counted.map((line) => line.countedAt?.getTime() ?? 0),
  );
  const facts = present([
    t(
      {
        id: 'documents.countSheet.counted',
        defaultMessage: '{counted} of {lines} counted',
      },
      { counted: sheet.countedCount, lines: sheet.lineCount },
    ),
    // Rounded down, so 100% means every line counted matches (I5).
    counted.length > 0 &&
      t(
        {
          id: 'documents.countSheet.accuracy',
          defaultMessage:
            'Accuracy {accuracy} ({matches} of {counted, plural, one {# line counted matches} other {# lines counted match}})',
        },
        {
          accuracy: new Intl.NumberFormat(doc.locale, {
            style: 'percent',
          }).format(Math.floor((matches * 100) / counted.length) / 100),
          matches,
          counted: counted.length,
        },
      ),
    counters.length > 0 &&
      t(
        {
          id: 'documents.countSheet.countedByNames',
          defaultMessage: 'Counted by {names}, last {when}',
        },
        {
          names: joinList(counters, language),
          when: formatMoment(new Date(lastCounted), doc.locale, doc.timeZone),
        },
      ),
    sheet.countedAndSubmittedByOne &&
      t({
        id: 'documents.countSheet.onePerson',
        defaultMessage: 'Counted and submitted by the same person.',
      }),
  ]);
  return facts.map((fact, index) => ({
    ...paragraph(doc.label(fact)),
    ...(index < facts.length - 1 ? { margin: [0, 0, 0, 3] } : {}),
  }));
}

const LOT = t({ id: 'documents.lot', defaultMessage: 'Lot' });
const EXPIRES = t({ id: 'documents.expires', defaultMessage: 'Expires' });
const COUNTED = t({
  id: 'documents.countSheet.countedQuantity',
  defaultMessage: 'Counted',
});

function toCountHeads(doc: DocumentText): Content {
  return underItem(
    TO_COUNT,
    [
      LOT,
      EXPIRES,
      t({ id: 'documents.countSheet.unit', defaultMessage: 'Unit' }),
      COUNTED,
    ].map((label) => head(doc.label(label))),
  );
}

function recordHeads(doc: DocumentText): Content {
  return underItem(RECORD, [
    head([LOT, EXPIRES].map((label) => doc.label(label)).join(DOT)),
    ...[
      t({ id: 'documents.countSheet.book', defaultMessage: 'Book' }),
      COUNTED,
      t({
        id: 'documents.countSheet.difference',
        defaultMessage: 'Difference',
      }),
    ].map((label) => head(doc.label(label), 'right')),
    head(
      doc.label(
        t({ id: 'documents.countSheet.result', defaultMessage: 'Result' }),
      ),
    ),
  ]);
}

/** A lot's expiry, or that it is still to be added; null where it has none. */
function expiryOf(line: CountSheetLine, doc: DocumentText): string | null {
  if (line.expiresAt) return doc.day(line.expiresAt);
  return line.expiry === 'unknown'
    ? doc.label(
        t({
          id: 'documents.pickList.expiryToAdd',
          defaultMessage: 'Expiry to add',
        }),
      )
    : null;
}

/** A lot's code, which breaks at any letter rather than leave its column. */
function lotCode(code: string | null): ContentText {
  return { ...cell(code ?? NO_VALUE), wordBreak: 'break-all' };
}

/** A line to count: a line to write on, or the count already typed. */
function toCountLine(
  sheet: CountSheetDetail,
  line: CountSheetLine,
  doc: DocumentText,
): Content[] {
  const unit = UNIT_WORDS[line.unitOfMeasure];
  return [
    underItem(TO_COUNT, [
      lotCode(line.lotCode),
      cell(expiryOf(line, doc) ?? NO_VALUE),
      cell(unit ? doc.label(unit) : line.unitOfMeasure),
      isToWrite(sheet, line)
        ? {
            canvas: [
              {
                type: 'line',
                x1: 0,
                y1: 13,
                x2: BLANK,
                y2: 13,
                lineWidth: 0.75,
              },
            ],
          }
        : cell(
            line.countedQuantity === null
              ? doc.label(RESULT_WORDS.not_counted)
              : formatQuantity(line.countedQuantity, doc.locale),
          ),
    ]),
  ];
}

/** A line of the record, and under it why it differs and its first count. */
function recordLine(
  _sheet: CountSheetDetail,
  line: CountSheetLine,
  doc: DocumentText,
): Content[] {
  const quantity = (value: string | null | undefined): Content => ({
    ...cell(
      value == null
        ? NO_VALUE
        : quantityWithUnit(doc, value, line.unitOfMeasure),
      'right',
    ),
    // Its column fixed, a long figure wraps rather than run into the next.
    noWrap: false,
  });
  const expiry = expiryOf(line, doc);
  const more = present([
    line.why && [doc.label(WHY_WORDS[line.why]), line.whyNote],
    line.countedAgain && [
      doc.label(
        t({
          id: 'documents.countSheet.countedAgain',
          defaultMessage: 'Counted again',
        }),
      ),
    ],
    line.firstCountedQuantity != null && [
      doc.label(
        t(
          {
            id: 'documents.countSheet.firstCount',
            defaultMessage: 'First count {quantity}',
          },
          {
            quantity: quantityWithUnit(
              doc,
              line.firstCountedQuantity,
              line.unitOfMeasure,
            ),
          },
        ),
      ),
    ],
  ]).flatMap((parts) => present(parts));

  return [
    underItem(RECORD, [
      {
        text: [lotCode(line.lotCode), ...(expiry ? [cell(DOT + expiry)] : [])],
      },
      quantity(line.bookQuantity),
      quantity(line.countedQuantity),
      quantity(line.difference && signed(line.difference)),
      cell(doc.label(RESULT_WORDS[line.result ?? 'not_counted'])),
    ]),
    ...(more.length > 0 ? [run(more.join(DOT), { fontSize: 9 })] : []),
  ];
}

/** "+3" or "−2", as the record's page writes a difference; "0" as it is. */
function signed(difference: string): string {
  if (difference.startsWith('-')) return `\u2212${difference.slice(1)}`;
  return /[1-9]/.test(difference) ? `+${difference}` : difference;
}

/**
 * The sheet for its PDF route: in its reader's language alone, formatted
 * in the organization's country as it is now, named by its number.
 */
export function printableCountSheet(print: CountSheetPrint): Printable {
  const { number } = print.sheet;
  return {
    language: print.language,
    secondLanguage: null,
    sellerCountry: null,
    name: () => `${number}.pdf`,
    which: (doc) => kindAndNumber(doc.label(TITLE), number),
    draw: (doc) => countSheetDocument(print, doc),
  };
}
