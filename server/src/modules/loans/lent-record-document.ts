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
import type { LentRecordKind } from '../../database/schema';
import { t, type Translatable } from '../../i18n/translate';
import type { LentRecordPrint } from './lent-record-print.service';

/**
 * Where the two kinds' papers say different things (ADR-099, amended,
 * R10, CE3): Goods on consignment is Goods on loan with the goods the
 * organization's until sold, sent rather than lent, from whoever sends
 * them, and the next report due where a loan's goods are expected back.
 */
const WORDS: Record<
  LentRecordKind,
  {
    title: Translatable;
    cancelled: Translatable;
    from: Translatable;
    day: Translatable;
    /** The quantity that left, once handed over. */
    left: Translatable;
    stillWithYou: Translatable;
    property: (organization: string) => Translatable;
  }
> = {
  loan: {
    title: t({ id: 'documents.goodsOnLoan', defaultMessage: 'Goods on loan' }),
    cancelled: t({
      id: 'documents.goodsOnLoan.cancelled',
      defaultMessage: 'CANCELLED — nothing is lent on this record',
    }),
    from: t({ id: 'documents.goodsOnLoan.from', defaultMessage: 'From' }),
    day: t({
      id: 'documents.goodsOnLoan.expectedBack',
      defaultMessage: 'Expected back',
    }),
    left: t({ id: 'documents.goodsOnLoan.lent', defaultMessage: 'Lent' }),
    stillWithYou: t({
      id: 'documents.goodsOnLoan.stillWithYou',
      defaultMessage: 'Still with you',
    }),
    property: (organization) =>
      t(
        {
          id: 'documents.goodsOnLoan.property',
          defaultMessage:
            'These goods remain the property of {organization}. They are lent, not sold, and are to be given back by the day above.',
        },
        { organization },
      ),
  },
  consignment: {
    title: t({
      id: 'documents.goodsOnConsignment',
      defaultMessage: 'Goods on consignment',
    }),
    cancelled: t({
      id: 'documents.goodsOnConsignment.cancelled',
      defaultMessage: 'CANCELLED — nothing is on consignment on this record',
    }),
    from: t({
      id: 'documents.goodsOnConsignment.from',
      defaultMessage: 'From',
    }),
    day: t({
      id: 'documents.goodsOnConsignment.nextReportDue',
      defaultMessage: 'Next report due',
    }),
    left: t({
      id: 'documents.goodsOnConsignment.sent',
      defaultMessage: 'Sent',
    }),
    stillWithYou: t({
      id: 'documents.goodsOnConsignment.stillWithYou',
      defaultMessage: 'Still with you',
    }),
    property: (organization) =>
      t(
        {
          id: 'documents.goodsOnConsignment.property',
          defaultMessage:
            'These goods remain the property of {organization} until sold.',
        },
        { organization },
      ),
  },
};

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
 * A consignment record's, Goods on consignment (amended, R10, CE3), says
 * WORDS' own where they differ, has no why and its next report due in
 * the day's place; once anything is sold or back it gives Sold beside
 * Back, as of the day it is printed, and a third block where the store
 * confirms the figures, so it is also the store's statement.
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
  const words = WORDS[record.kind];
  // When it was raised, in the organization's zone (ADR-072).
  const raised = doc.dayOf(record.createdAt);
  const cancelled = record.status === 'cancelled';
  // The store's statement: its figures as of the day printed (CE3).
  const statement = record.kind === 'consignment' && record.settledInPart;

  // A paper found later must not pass for goods that left.
  if (cancelled) {
    content.push(banner(doc.label(words.cancelled), []));
  }

  content.push(
    masthead(
      doc.label(words.title),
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
        statement &&
          doc.labelled({
            phrase: t(
              { id: 'documents.asOf', defaultMessage: 'As of {date}' },
              { date: doc.day(record.asOf) },
            ),
            label: t({ id: 'documents.asOf.label', defaultMessage: 'As of' }),
            value: doc.day(record.asOf),
          }),
      ],
    ),
  );

  const { seller, shipFrom } = record;
  content.push(
    sideBySide([
      // The organization at the site the goods leave from; the registered
      // address while it has none.
      block(doc.label(words.from), [
        seller.name,
        shipFrom?.name,
        ...addressLines(addressParts(shipFrom?.address ?? seller.address)),
      ]),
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
    // A consignment record has no why (R10).
    sideBySide([
      ...(record.purpose
        ? [
            block(
              doc.label(
                t({ id: 'documents.goodsOnLoan.why', defaultMessage: 'Why' }),
              ),
              [doc.label(LENT_PURPOSE_WORDS[record.purpose])],
            ),
          ]
        : []),
      block(doc.label(words.day), [doc.day(record.expectedBack)]),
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
      notice(doc.lines(words.property(seller.name))),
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
      // Where the store confirms the statement's figures, the three
      // blocks stacked (S44a).
      ...(statement
        ? [
            signingBlock(
              doc,
              t({
                id: 'documents.nameInPrint',
                defaultMessage: 'Name in print',
              }),
              t({
                id: 'documents.goodsOnConsignment.confirmedBy',
                defaultMessage: 'Confirmed by the store',
              }),
              // Written by hand, its lines level with the other two's.
              null,
            ),
          ]
        : []),
    );
  }

  return { info: { title: record.number }, content };
}

/**
 * The goods: before hand-over each item and how many; after, each lot
 * with its expiry and how many left; and once anything is back, closed
 * or sold, how many are sold on a consignment record, or on a loan once
 * any is (CQ6a), back and still with them. On paper a lot is a code to
 * read: no link.
 */
function linesTable(record: LentRecordPrint, doc: DocumentText): Content {
  const words = WORDS[record.kind];
  const sells = record.kind === 'consignment' || record.anySold;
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
    head(doc.label(words.left), 'right'),
  ];
  if (settled) {
    widths.push(...(sells ? ['auto'] : []), 'auto', 'auto');
    header.push(
      ...(sells
        ? [
            head(
              doc.label(
                t({
                  id: 'documents.goodsOnConsignment.sold',
                  defaultMessage: 'Sold',
                }),
              ),
              'right',
            ),
          ]
        : []),
      head(
        doc.label(
          t({ id: 'documents.goodsOnLoan.back', defaultMessage: 'Back' }),
        ),
        'right',
      ),
      head(doc.label(words.stillWithYou), 'right'),
    );
  }
  return linesOf(
    widths,
    header,
    record.lines.map((line) => [
      itemNamesAndCode(line),
      cell(line.lotCode ?? NO_VALUE),
      expiryCell(record, line, doc),
      cell(quantityWithUnit(doc, line.quantity, line.unitOfMeasure), 'right'),
      ...(settled
        ? [
            ...(sells ? [figure(line.sold)] : []),
            figure(line.back),
            figure(line.stillWithThem),
          ]
        : []),
    ]),
  );
}

/**
 * A lot's expiry, and under it, for a lot handed over under the store's
 * minimum days left kept with the hand-over, "Under your {days} days" in
 * each of the holder's document languages (ADR-099, amended, CS29a), so
 * the store's signature under Received by covers it.
 */
function expiryCell(
  record: LentRecordPrint,
  line: LentRecordPrint['lines'][number],
  doc: DocumentText,
): Content {
  const expires = cell(line.expiresAt ? doc.day(line.expiresAt) : NO_VALUE);
  if (!line.underStoreMinimum || record.handOverMinDaysLeft === null) {
    return expires;
  }
  return {
    stack: [
      expires,
      ...doc
        .lines(
          t(
            {
              id: 'documents.goodsOnConsignment.underYourDays',
              defaultMessage:
                'Under your {days, plural, one {# day} other {# days}}',
            },
            { days: record.handOverMinDaysLeft },
          ),
        )
        .map((said) => run(said, { fontSize: 9, bold: true })),
    ],
  };
}

/** The lent record for its PDF route, named by its number. */
export function printableLentRecord(record: LentRecordPrint): Printable {
  return {
    language: record.language,
    secondLanguage: record.secondLanguage,
    sellerCountry: null,
    name: () => `${record.number}.pdf`,
    which: (doc) =>
      kindAndNumber(doc.label(WORDS[record.kind].title), record.number),
    draw: (doc) => lentRecordDocument(record, doc),
  };
}
