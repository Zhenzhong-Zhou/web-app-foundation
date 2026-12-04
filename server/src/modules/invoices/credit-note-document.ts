import type { Content } from 'pdfmake/interfaces';

import type { DocumentText } from '../../core/documents/document-text';
import type {
  Drawing,
  Printable,
} from '../../core/documents/documents.service';
import {
  DOT,
  kindAndNumber,
  linesTable,
  masthead,
  paragraph,
  party,
  present,
  run,
  sellerParty,
  sideBySide,
  totals,
} from '../../core/documents/sheet';
import { t } from '../../i18n/translate';
import type { CreditNoteDetail } from './dto/credit-note-response.dto';

const TITLE = t({ id: 'documents.creditNote', defaultMessage: 'Credit note' });

/**
 * A credit note as a PDF (ADR-071): the invoice's layout, as its print page
 * had it (ADR-046), stating what is given back and which invoice it
 * reverses. Amounts print positive, since a credit note says what it
 * credits, not a negative invoice, and the reason prints, because the
 * customer reads it too.
 */
export function creditNoteDocument(
  note: CreditNoteDetail,
  doc: DocumentText,
): Drawing {
  const kind = note.isVoid ? 'void' : 'credit';
  const invoiceDate = note.invoiceDate ? doc.day(note.invoiceDate) : null;

  const content: Content[] = [];

  content.push(
    masthead(doc.label(TITLE), run(note.number, { fontSize: 15, bold: true }), [
      doc.labelled({
        phrase: t(
          { id: 'documents.dateOn', defaultMessage: 'Date {date}' },
          { date: doc.day(note.creditDate) },
        ),
        label: t({ id: 'documents.date', defaultMessage: 'Date' }),
        value: doc.day(note.creditDate),
      }),
      // "Credits" and "Voids" are words to read, so they stay with the
      // label in each language; the invoice and its day are values.
      doc.labelled({
        phrase: t(
          {
            id: 'documents.creditNote.against',
            defaultMessage:
              '{kind, select, void {Voids} other {Credits}} invoice {number}{date, select, none {} other { of {date}}}',
          },
          {
            kind,
            number: note.invoiceNumber ?? '',
            date: invoiceDate ?? 'none',
          },
        ),
        label: t(
          {
            id: 'documents.creditNote.against.label',
            defaultMessage:
              '{kind, select, void {Voids} other {Credits}} invoice',
          },
          { kind },
        ),
        value: present([note.invoiceNumber, invoiceDate]).join(DOT),
      }),
    ]),
  );

  content.push(
    sideBySide([
      sellerParty(
        doc,
        note.sellerName,
        [
          note.sellerLine1,
          note.sellerLine2,
          note.sellerCity,
          note.sellerRegion,
          note.sellerPostalCode,
          note.sellerCountry,
        ],
        note.sellerTaxNumber,
      ),
      party(
        doc.label(t({ id: 'documents.to', defaultMessage: 'To' })),
        note.billToName,
        [
          note.billToLine1,
          note.billToLine2,
          note.billToCity,
          note.billToRegion,
          note.billToPostalCode,
          note.billToCountry,
        ],
      ),
    ]),
  );

  // The reason as written: data, in whatever language it was typed.
  content.push(
    paragraph(
      doc.labelled({
        phrase: t(
          { id: 'documents.reason', defaultMessage: 'Reason: {reason}' },
          { reason: note.reason },
        ),
        label: t({ id: 'documents.reason.label', defaultMessage: 'Reason:' }),
        value: note.reason,
        typed: true,
      }),
    ),
    linesTable(doc, note.currency, note.lines),
    totals(
      doc,
      note.currency,
      note.subtotal,
      note.taxes,
      note.total,
      t({ id: 'documents.totalCredited', defaultMessage: 'Total credited' }),
    ),
  );

  return { info: { title: note.number }, content };
}

/** The credit note for its PDF route, named by its number. */
export function printableCreditNote(note: CreditNoteDetail): Printable {
  return {
    language: note.language,
    secondLanguage: note.secondLanguage,
    // Copied at issue, as the invoice's was.
    sellerCountry: note.sellerCountry,
    name: () => `${note.number}.pdf`,
    which: (doc) => kindAndNumber(doc.label(TITLE), note.number),
    draw: (doc) => creditNoteDocument(note, doc),
  };
}
