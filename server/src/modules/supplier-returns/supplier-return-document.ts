import type { Content, TableCell } from 'pdfmake/interfaces';

import {
  SUPPLIER_RETURN_ANSWER_WORDS,
  SUPPLIER_RETURN_REASON_WORDS,
} from '../../common/supplier-return-words';
import type { DocumentText } from '../../core/documents/document-text';
import type {
  Drawing,
  Printable,
} from '../../core/documents/documents.service';
import { NO_VALUE } from '../../core/documents/format';
import { addressParts } from '../../core/documents/parties';
import {
  addressLines,
  banner,
  block,
  cell,
  GAP,
  head,
  itemNamesAndCode,
  kindAndNumber,
  linesOf,
  masthead,
  paragraph,
  present,
  quantityWithUnit,
  run,
  said,
  sideBySide,
  signingBlock,
  taxRegistration,
} from '../../core/documents/sheet';
import { t } from '../../i18n/translate';
import type { SupplierReturnPrint } from './supplier-return-print.service';

const TITLE = t({
  id: 'documents.supplierReturn',
  defaultMessage: 'Supplier return',
});

/**
 * A supplier return as a PDF (ADR-098, R7), as the sixth board of "Orders
 * v9" draws it: the paper that goes in the box or to the carrier. Both
 * numbers, the purchase and its reference, From and To, each item and lot
 * with its reason, the carrier once shipped back, the note, and a block
 * for whoever collects the goods to sign (14a). No prices: the money is on
 * the return's page.
 *
 * It prints while the return is open, since goods are packed before they
 * are recorded as gone, without a carrier yet, its ship back undone or
 * not: an undone return is open again, to be shipped back, and its paper
 * is the one that goes. Cancelled, it prints as cancelled.
 */
export function supplierReturnDocument(
  sr: SupplierReturnPrint,
  doc: DocumentText,
): Drawing {
  const content: Content[] = [];
  // When it was raised, in the organization's zone (ADR-072).
  const raised = doc.dayOf(sr.createdAt);

  // A paper found in a box later must not pass for goods that left.
  if (sr.status === 'cancelled') {
    content.push(
      banner(
        doc.label(
          t({
            id: 'documents.supplierReturn.cancelled',
            defaultMessage: 'CANCELLED — nothing goes back on this return',
          }),
        ),
        [],
      ),
    );
  }

  content.push(
    masthead(doc.label(TITLE), run(sr.number, { fontSize: 15, bold: true }), [
      doc.labelled({
        phrase: t(
          { id: 'documents.dateOn', defaultMessage: 'Date {date}' },
          { date: raised },
        ),
        label: t({ id: 'documents.date', defaultMessage: 'Date' }),
        value: raised,
      }),
      sr.supplierReturnNumber &&
        doc.labelled({
          phrase: t(
            {
              id: 'documents.supplierReturnNumber',
              defaultMessage: 'Supplier’s return number {number}',
            },
            { number: sr.supplierReturnNumber },
          ),
          label: t({
            id: 'documents.supplierReturnNumber.label',
            defaultMessage: 'Supplier’s return number',
          }),
          value: sr.supplierReturnNumber,
        }),
      // With none given, the paper says so, so whoever receives the box
      // knows to ask for one (review 13).
      !sr.supplierReturnNumber &&
        sr.status !== 'cancelled' &&
        doc.labelled({
          phrase: t({
            id: 'documents.supplierReturnNumber.none',
            defaultMessage: 'No supplier’s return number given',
          }),
          label: t({
            id: 'documents.supplierReturnNumber.label',
            defaultMessage: 'Supplier’s return number',
          }),
          value: NO_VALUE,
        }),
      sr.orderNumber &&
        doc.labelled({
          phrase: t(
            {
              id: 'documents.purchaseOrderNumber',
              defaultMessage: 'Purchase order {number}',
            },
            { number: sr.orderNumber },
          ),
          label: t({
            id: 'documents.purchaseOrderNumber.label',
            defaultMessage: 'Purchase order',
          }),
          value: sr.orderNumber,
        }),
      sr.reference &&
        doc.labelled({
          phrase: t(
            {
              id: 'documents.supplierReference',
              defaultMessage: 'Supplier’s reference {reference}',
            },
            { reference: sr.reference },
          ),
          label: t({
            id: 'documents.supplierReference.label',
            defaultMessage: 'Supplier’s reference',
          }),
          value: sr.reference,
        }),
    ]),
  );

  const { seller, shipFrom } = sr;
  content.push(
    sideBySide([
      // The organization at the site the goods leave from; the registered
      // address while it has none.
      block(
        doc.label(
          t({ id: 'documents.supplierReturn.from', defaultMessage: 'From' }),
        ),
        [
          seller.name,
          shipFrom?.name,
          ...addressLines(addressParts(shipFrom?.address ?? seller.address)),
        ],
        taxRegistration(doc, seller.taxNumber),
      ),
      block(
        doc.label(
          t({ id: 'documents.supplierReturn.to', defaultMessage: 'To' }),
        ),
        [sr.supplierName, ...addressLines(addressParts(sr.supplierAddress))],
      ),
    ]),
  );

  // On paper a lot is a code to read: no link.
  const header: TableCell[] = [
    head(doc.label(t({ id: 'documents.item', defaultMessage: 'Item' }))),
    head(doc.label(t({ id: 'documents.lot', defaultMessage: 'Lot' }))),
    head(
      doc.label(
        t({ id: 'documents.supplierLot', defaultMessage: 'Supplier’s lot' }),
      ),
    ),
    head(doc.label(t({ id: 'documents.expires', defaultMessage: 'Expires' }))),
    head(
      doc.label(t({ id: 'documents.quantity', defaultMessage: 'Quantity' })),
      'right',
    ),
    head(
      doc.label(t({ id: 'documents.reasonColumn', defaultMessage: 'Reason' })),
    ),
    head(
      doc.label(
        t({
          id: 'documents.answerWantedColumn',
          defaultMessage: 'Answer wanted',
        }),
      ),
    ),
  ];
  const rows: TableCell[][] = sr.lines.map((line) => [
    itemNamesAndCode(line),
    cell(line.lotCode ?? NO_VALUE),
    cell(line.supplierLot ?? NO_VALUE),
    cell(line.expiresAt ? doc.day(line.expiresAt) : NO_VALUE),
    cell(quantityWithUnit(doc, line.quantity, line.unitOfMeasure), 'right'),
    cell(doc.label(SUPPLIER_RETURN_REASON_WORDS[line.reason])),
    cell(doc.label(SUPPLIER_RETURN_ANSWER_WORDS[line.answerWanted])),
  ]);
  content.push(
    linesOf(
      ['*', 'auto', 'auto', 'auto', 'auto', 'auto', 'auto'],
      header,
      rows,
    ),
  );

  // Given at Ship back, so none while it is open and never shipped.
  if (sr.carrier || sr.trackingNumber) {
    content.push({
      stack: present([
        sr.carrier &&
          doc.labelled({
            phrase: t(
              { id: 'documents.carrier', defaultMessage: 'Carrier: {carrier}' },
              { carrier: sr.carrier },
            ),
            label: t({
              id: 'documents.carrier.label',
              defaultMessage: 'Carrier:',
            }),
            value: sr.carrier,
            typed: true,
          }),
        sr.trackingNumber &&
          doc.labelled({
            phrase: t(
              {
                id: 'documents.tracking',
                defaultMessage: 'Tracking: {number}',
              },
              { number: sr.trackingNumber },
            ),
            label: t({
              id: 'documents.tracking.label',
              defaultMessage: 'Tracking:',
            }),
            // Kept whole: two halves are copied wrong.
            value: sr.trackingNumber,
          }),
      ]).map((line) => said(line, { fontSize: 10.5 })),
      margin: [0, 0, 0, GAP],
    });
  }

  if (sr.note) {
    content.push(
      paragraph(
        doc.labelled({
          phrase: t(
            { id: 'documents.noteText', defaultMessage: 'Note: {note}' },
            { note: sr.note },
          ),
          label: t({ id: 'documents.noteText.label', defaultMessage: 'Note:' }),
          value: sr.note,
          typed: true,
        }),
      ),
    );
  }

  // Signed by whoever takes the goods: the proof they left. Not on a
  // cancelled paper, where nothing leaves to sign for.
  if (sr.status !== 'cancelled') {
    content.push(
      signingBlock(
        doc,
        t({ id: 'documents.nameInPrint', defaultMessage: 'Name in print' }),
        t({ id: 'documents.collectedBy', defaultMessage: 'Collected by' }),
        // The name typed at Ship back, on its line; the signature and the
        // day stay to be written.
        sr.collectedBy,
      ),
    );
  }

  return { info: { title: sr.number }, content };
}

/** The supplier return for its PDF route, named by its number. */
export function printableSupplierReturn(sr: SupplierReturnPrint): Printable {
  return {
    language: sr.language,
    secondLanguage: sr.secondLanguage,
    sellerCountry: null,
    name: () => `${sr.number}.pdf`,
    which: (doc) => kindAndNumber(doc.label(TITLE), sr.number),
    draw: (doc) => supplierReturnDocument(sr, doc),
  };
}
