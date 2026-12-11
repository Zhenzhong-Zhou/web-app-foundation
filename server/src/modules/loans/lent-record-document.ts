import type { Content, Size, TableCell } from 'pdfmake/interfaces';

import { LENT_PURPOSE_WORDS } from '../../common/lent-record-words';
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
import type { LentRecordPrint } from './lent-record-print.service';

const TITLE = t({
  id: 'documents.goodsOnLoan',
  defaultMessage: 'Goods on loan',
});

/**
 * A lent record as a PDF, Goods on loan (ADR-099, R9, E5), as the first
 * version's fifth board draws it: the paper that travels with the goods
 * and is signed by whoever receives them. Its number and date, From and
 * Held by, why and the day expected back, each item, a line that the
 * goods stay the organization's, and a block for Handed over by and
 * Received by. No prices: whoever may see the record may print it.
 *
 * Before hand-over it lists items alone, since the lots are chosen when
 * the goods leave (D7a); after, their lots and expiries; and once anything
 * is back or closed, Back and Still with you beside each lot, so one paper
 * is also the holder's statement. A lot that expires before the day
 * expected back is not warned of here: the paper is for the holder to
 * sign. Cancelled, it prints as cancelled.
 *
 * Its heading, parties and Note block are a copy of
 * borrowedRecordDocument's, kept so (review 52): the two papers name their
 * parties and lines differently. Extracted with the loans' other copies, filed
 * for branch 4.
 */
export function lentRecordDocument(
  record: LentRecordPrint,
  doc: DocumentText,
): Drawing {
  const content: Content[] = [];
  // When it was raised, in the organization's zone (ADR-072).
  const raised = doc.dayOf(record.createdAt);
  const cancelled = record.status === 'cancelled';

  // A paper found later must not pass for goods that left.
  if (cancelled) {
    content.push(
      banner(
        doc.label(
          t({
            id: 'documents.goodsOnLoan.cancelled',
            defaultMessage: 'CANCELLED — nothing is lent on this record',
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
            { date: raised },
          ),
          label: t({ id: 'documents.date', defaultMessage: 'Date' }),
          value: raised,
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

  const { seller, shipFrom } = record;
  content.push(
    sideBySide([
      // The organization at the site the goods leave from; the registered
      // address while it has none.
      block(
        doc.label(
          t({ id: 'documents.goodsOnLoan.from', defaultMessage: 'From' }),
        ),
        [
          seller.name,
          shipFrom?.name,
          ...addressLines(addressParts(shipFrom?.address ?? seller.address)),
        ],
      ),
      // A partner at its address, or our own people in their words; then
      // whom to call, as typed.
      block(
        doc.label(
          t({ id: 'documents.goodsOnLoan.heldBy', defaultMessage: 'Held by' }),
        ),
        [
          record.holderName ?? record.whoAndWhere,
          ...addressLines(addressParts(record.holderAddress)),
          record.contact,
        ],
      ),
    ]),
    sideBySide([
      block(
        doc.label(
          t({ id: 'documents.goodsOnLoan.why', defaultMessage: 'Why' }),
        ),
        [doc.label(LENT_PURPOSE_WORDS[record.purpose])],
      ),
      block(
        doc.label(
          t({
            id: 'documents.goodsOnLoan.expectedBack',
            defaultMessage: 'Expected back',
          }),
        ),
        [doc.day(record.expectedBack)],
      ),
    ]),
  );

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

  // Nothing is lent on a cancelled record: nothing stays ours with them,
  // and nothing is to be signed for.
  if (!cancelled) {
    content.push(
      notice(
        doc.lines(
          t(
            {
              id: 'documents.goodsOnLoan.property',
              defaultMessage:
                'These goods remain the property of {organization}. They are lent, not sold, and are to be given back by the day above.',
            },
            { organization: seller.name },
          ),
        ),
      ),
      signingBlock(
        doc,
        t({ id: 'documents.nameInPrint', defaultMessage: 'Name in print' }),
        t({
          id: 'documents.goodsOnLoan.handedOverBy',
          defaultMessage: 'Handed over by',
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
        // The name typed at Hand over, on its line; the signature and the
        // day stay to be written.
        record.receivedBy,
      ),
    );
  }

  return { info: { title: record.number }, content };
}

/**
 * The goods: before hand-over each item and how many; after, each lot
 * with its expiry and how many left; and once anything is back or
 * closed, how many are back and still with them. On paper a lot is a
 * code to read: no link.
 */
function linesTable(record: LentRecordPrint, doc: DocumentText): Content {
  const item = head(
    doc.label(t({ id: 'documents.item', defaultMessage: 'Item' })),
  );
  const figure = (value: string | null) =>
    cell(
      value === null ? NO_VALUE : formatQuantity(value, doc.locale),
      'right',
    );

  if (!record.handedOver) {
    return linesOf(
      ['*', 'auto'],
      [
        item,
        head(
          doc.label(
            t({ id: 'documents.quantity', defaultMessage: 'Quantity' }),
          ),
          'right',
        ),
      ],
      record.lines.map((line) => [
        itemNamesAndCode(line),
        cell(quantityWithUnit(doc, line.quantity, line.unitOfMeasure), 'right'),
      ]),
    );
  }

  const settled = record.settledInPart;
  const widths: Size[] = ['*', 'auto', 'auto', 'auto'];
  const header: TableCell[] = [
    item,
    head(doc.label(t({ id: 'documents.lot', defaultMessage: 'Lot' }))),
    head(doc.label(t({ id: 'documents.expires', defaultMessage: 'Expires' }))),
    head(
      doc.label(
        t({ id: 'documents.goodsOnLoan.lent', defaultMessage: 'Lent' }),
      ),
      'right',
    ),
  ];
  if (settled) {
    widths.push('auto', 'auto');
    header.push(
      head(
        doc.label(
          t({ id: 'documents.goodsOnLoan.back', defaultMessage: 'Back' }),
        ),
        'right',
      ),
      head(
        doc.label(
          t({
            id: 'documents.goodsOnLoan.stillWithYou',
            defaultMessage: 'Still with you',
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
      itemNamesAndCode(line),
      cell(line.lotCode ?? NO_VALUE),
      cell(line.expiresAt ? doc.day(line.expiresAt) : NO_VALUE),
      cell(quantityWithUnit(doc, line.quantity, line.unitOfMeasure), 'right'),
      ...(settled ? [figure(line.back), figure(line.stillWithThem)] : []),
    ]),
  );
}

/** The lent record for its PDF route, named by its number. */
export function printableLentRecord(record: LentRecordPrint): Printable {
  return {
    language: record.language,
    secondLanguage: record.secondLanguage,
    sellerCountry: null,
    name: () => `${record.number}.pdf`,
    which: (doc) => kindAndNumber(doc.label(TITLE), record.number),
    draw: (doc) => lentRecordDocument(record, doc),
  };
}
