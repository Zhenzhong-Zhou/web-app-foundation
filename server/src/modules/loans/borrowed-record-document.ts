import type { Content, Size, TableCell } from 'pdfmake/interfaces';

import { BORROWED_PURPOSE_WORDS } from '../../common/lent-record-words';
import type { DocumentText } from '../../core/documents/document-text';
import type {
  Drawing,
  Printable,
} from '../../core/documents/documents.service';
import { formatQuantity, NO_VALUE } from '../../core/documents/format';
import { addressParts } from '../../core/documents/parties';
import {
  addressLines,
  banner,
  block,
  cell,
  head,
  itemNames,
  itemNamesAndCode,
  kindAndNumber,
  linesOf,
  masthead,
  notice,
  paragraph,
  quantityWithUnit,
  run,
  sideBySide,
  signingBlock,
} from '../../core/documents/sheet';
import { t } from '../../i18n/translate';
import type {
  BorrowedRecordPrint,
  BorrowedRecordPrintLine,
} from './borrowed-record-print.service';

const TITLE = t({
  id: 'documents.goodsBorrowed',
  defaultMessage: 'Borrowed goods',
});

/**
 * A borrowed record as a PDF, Borrowed goods (ADR-099, R14), the mirror of
 * Goods on loan: the paper that travels with another party's goods when
 * they are given back, signed by whoever receives them. Its number and
 * date, From, the owner, and Held by, the organization where the goods are
 * kept; why, the day to give back and their condition on arrival; each
 * line with its lot or serial; a line that the goods are the owner's; and
 * a block for Given back by and Received by. No prices: the goods were
 * never the organization's, and whoever may see the record may print it.
 *
 * Once anything is given back, or lost or damaged here, Given back and
 * Still with us stand beside each line, so one paper is also the owner's
 * statement; what was lost or damaged is neither, as a lent record's
 * paper prints what it closed. Cancelled, it prints as cancelled.
 *
 * Its heading, parties and Note block are a copy of lentRecordDocument's,
 * kept so (review 52): the two papers name their parties and lines differently.
 * Extracted with the loans' other copies, filed for branch 4.
 */
export function borrowedRecordDocument(
  record: BorrowedRecordPrint,
  doc: DocumentText,
): Drawing {
  const content: Content[] = [];
  // When it was recorded, in the organization's zone (ADR-072).
  const recorded = doc.dayOf(record.createdAt);
  const cancelled = record.status === 'cancelled';

  // A paper found later must not pass for goods kept here.
  if (cancelled) {
    content.push(
      banner(
        doc.label(
          t({
            id: 'documents.goodsBorrowed.cancelled',
            defaultMessage: 'CANCELLED — nothing is borrowed on this record',
          }),
        ),
        [],
      ),
    );
  }

  content.push(
    masthead(
      doc.label(TITLE),
      run(record.number, { fontSize: 15, bold: true }),
      [
        doc.labelled({
          phrase: t(
            { id: 'documents.dateOn', defaultMessage: 'Date {date}' },
            { date: recorded },
          ),
          label: t({ id: 'documents.date', defaultMessage: 'Date' }),
          value: recorded,
        }),
        record.theirReference &&
          doc.labelled({
            phrase: t(
              {
                id: 'documents.yourReference',
                defaultMessage: 'Your reference {reference}',
              },
              { reference: record.theirReference },
            ),
            label: t({
              id: 'documents.yourReference.label',
              defaultMessage: 'Your reference',
            }),
            value: record.theirReference,
          }),
      ],
    ),
  );

  const { seller, keptAt } = record;
  content.push(
    sideBySide([
      // The owner, who lent them, at its address; then whom to call, as
      // typed.
      block(
        doc.label(
          t({ id: 'documents.goodsOnLoan.from', defaultMessage: 'From' }),
        ),
        [
          record.ownerName,
          ...addressLines(addressParts(record.ownerAddress)),
          record.contact,
        ],
      ),
      // The organization at the site the goods are kept at; the registered
      // address while it has none.
      block(
        doc.label(
          t({ id: 'documents.goodsOnLoan.heldBy', defaultMessage: 'Held by' }),
        ),
        [
          seller.name,
          keptAt?.name,
          ...addressLines(addressParts(keptAt?.address ?? seller.address)),
        ],
      ),
    ]),
    sideBySide([
      block(
        doc.label(
          t({ id: 'documents.goodsOnLoan.why', defaultMessage: 'Why' }),
        ),
        [doc.label(BORROWED_PURPOSE_WORDS[record.purpose])],
      ),
      block(
        doc.label(
          t({
            id: 'documents.goodsBorrowed.giveBackBy',
            defaultMessage: 'Give back by',
          }),
        ),
        [doc.day(record.giveBackBy)],
      ),
    ]),
  );

  // How they arrived, as typed, for the owner to check them against.
  if (record.conditionOnArrival) {
    content.push(
      sideBySide([
        block(
          doc.label(
            t({
              id: 'documents.goodsBorrowed.conditionOnArrival',
              defaultMessage: 'Condition on arrival',
            }),
          ),
          [record.conditionOnArrival],
        ),
      ]),
    );
  }

  content.push(linesTable(record, doc));

  if (record.note) {
    content.push(
      paragraph(
        doc.labelled({
          phrase: t(
            { id: 'documents.noteText', defaultMessage: 'Note: {note}' },
            { note: record.note },
          ),
          label: t({ id: 'documents.noteText.label', defaultMessage: 'Note:' }),
          value: record.note,
          typed: true,
        }),
      ),
    );
  }

  // Nothing is borrowed on a cancelled record: nothing to give back, and
  // nothing to sign for.
  if (!cancelled) {
    content.push(
      notice(
        doc.lines(
          t(
            {
              id: 'documents.goodsBorrowed.property',
              defaultMessage:
                'These goods remain the property of {owner}. They are lent to {organization}, not sold, and are to be given back by the day above.',
            },
            { owner: record.ownerName, organization: seller.name },
          ),
        ),
      ),
      signingBlock(
        doc,
        t({ id: 'documents.nameInPrint', defaultMessage: 'Name in print' }),
        t({
          id: 'documents.goodsBorrowed.givenBackBy',
          defaultMessage: 'Given back by',
        }),
        // Written by hand, its line kept level with Received by's.
        null,
      ),
      signingBlock(
        doc,
        t({ id: 'documents.nameInPrint', defaultMessage: 'Name in print' }),
        t({
          id: 'documents.goodsOnLoan.receivedBy',
          defaultMessage: 'Received by',
        }),
        // The owner's, written by hand when the goods reach them.
        null,
      ),
    );
  }

  return { info: { title: record.number }, content };
}

/**
 * The goods: each line, its lot or serial and how many were borrowed; and
 * once anything is given back, or lost or damaged here, how many are given
 * back and still with us. An item by its names and code, a line in words
 * as typed, its quantity with no unit.
 */
function linesTable(record: BorrowedRecordPrint, doc: DocumentText): Content {
  const figure = (value: string) =>
    cell(formatQuantity(value, doc.locale), 'right');
  const what = (line: BorrowedRecordPrintLine) =>
    line.sku === null
      ? itemNames(line)
      : itemNamesAndCode({ ...line, sku: line.sku });
  const borrowed = (line: BorrowedRecordPrintLine) =>
    line.unitOfMeasure === null
      ? formatQuantity(line.quantity, doc.locale)
      : quantityWithUnit(doc, line.quantity, line.unitOfMeasure);

  const settled = record.settledInPart;
  const widths: Size[] = ['*', 'auto', 'auto'];
  const header: TableCell[] = [
    head(doc.label(t({ id: 'documents.item', defaultMessage: 'Item' }))),
    head(
      doc.label(
        t({
          id: 'documents.goodsBorrowed.lotOrSerial',
          defaultMessage: 'Lot or serial',
        }),
      ),
    ),
    head(
      doc.label(
        t({
          id: 'documents.goodsBorrowed.borrowed',
          defaultMessage: 'Borrowed',
        }),
      ),
      'right',
    ),
  ];
  if (settled) {
    widths.push('auto', 'auto');
    header.push(
      head(
        doc.label(
          t({
            id: 'documents.goodsBorrowed.givenBack',
            defaultMessage: 'Given back',
          }),
        ),
        'right',
      ),
      head(
        doc.label(
          t({
            id: 'documents.goodsBorrowed.stillWithUs',
            defaultMessage: 'Still with us',
          }),
        ),
        'right',
      ),
    );
  }
  return linesOf(
    widths,
    header,
    record.lines.map((line) => [
      what(line),
      cell(line.lotOrSerial ?? NO_VALUE),
      cell(borrowed(line), 'right'),
      ...(settled ? [figure(line.givenBack), figure(line.stillHere)] : []),
    ]),
  );
}

/** The borrowed record for its PDF route, named by its number. */
export function printableBorrowedRecord(
  record: BorrowedRecordPrint,
): Printable {
  return {
    language: record.language,
    secondLanguage: record.secondLanguage,
    sellerCountry: null,
    name: () => `${record.number}.pdf`,
    which: (doc) => kindAndNumber(doc.label(TITLE), record.number),
    draw: (doc) => borrowedRecordDocument(record, doc),
  };
}
