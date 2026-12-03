import type { Column, Content, TableCell } from 'pdfmake/interfaces';

import { dayIn } from '../../common/today';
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
  kindAndNumber,
  linesOf,
  masthead,
  quantityWithUnit,
  run,
  sideBySide,
} from '../../core/documents/sheet';
import { t, type Translatable } from '../../i18n/translate';
import type { PackingSlip } from './dto/shipment-response.dto';

const TITLE = t({
  id: 'documents.packingSlip',
  defaultMessage: 'Packing slip',
});

/**
 * One shipment as a PDF (ADR-071), as its packing slip page had it
 * (ADR-041). The lot and expiry columns are why it exists beyond a
 * courtesy: a customer checking a delivery, or a recall a year later,
 * reads them here.
 *
 * Its moments, when it shipped or was voided, are read in the
 * organization's time zone (ADR-072, #41): a shipment at 5 pm in Vancouver
 * shipped that day. A lot's expiry is a calendar day and is written as it
 * is.
 */
export function packingSlipDocument(
  slip: PackingSlip,
  doc: DocumentText,
): Drawing {
  const small = (text: string) => run(text, { fontSize: 10.5 });
  const title = doc.label(TITLE);

  const content: Content[] = [];

  // A voided slip found in a drawer later must not pass for goods that
  // left.
  if (slip.voidedAt) {
    content.push(
      banner(
        doc.label(
          t({
            id: 'documents.packingSlip.void',
            defaultMessage: 'VOID — nothing on this slip left',
          }),
        ),
        doc.lines(
          t(
            {
              id: 'documents.voidedOn',
              defaultMessage: 'Voided {date}: {reason}',
            },
            { date: doc.dayOf(slip.voidedAt), reason: slip.voidReason ?? '' },
          ),
        ),
      ),
    );
  }

  const shipped = doc.dayOf(slip.createdAt);
  content.push(
    masthead(title, small(slip.organizationName), [
      doc.labelled({
        phrase: t(
          { id: 'documents.shippedOn', defaultMessage: 'Shipped {date}' },
          { date: shipped },
        ),
        label: t({
          id: 'documents.shippedOn.label',
          defaultMessage: 'Shipped',
        }),
        value: shipped,
      }),
      // Ours, which the slip is filed and asked about by, then theirs.
      doc.labelled({
        phrase: t(
          { id: 'documents.orderNumber', defaultMessage: 'Order {number}' },
          { number: slip.order.number },
        ),
        label: t({
          id: 'documents.orderNumber.label',
          defaultMessage: 'Order',
        }),
        value: slip.order.number,
      }),
      slip.order.reference &&
        doc.labelled({
          phrase: t(
            {
              id: 'documents.yourOrder',
              defaultMessage: 'Your order {reference}',
            },
            { reference: slip.order.reference },
          ),
          label: t({
            id: 'documents.yourOrder.label',
            defaultMessage: 'Your order',
          }),
          value: slip.order.reference,
        }),
    ]),
  );

  const address = slip.shipTo;
  content.push(
    sideBySide([
      block(
        doc.label(t({ id: 'documents.shipTo', defaultMessage: 'Ship to' })),
        [
          slip.order.partnerName,
          address?.label,
          ...addressLines([
            address?.line1,
            address?.line2,
            address?.city,
            address?.region,
            address?.postalCode,
            address?.country,
          ]),
        ],
      ),
      // The site, at its address; never the shelf, which is ours alone
      // (ADR-071, amended, #672).
      block(
        doc.label(
          t({ id: 'documents.shippedFrom', defaultMessage: 'Shipped from' }),
        ),
        [
          slip.shippedFrom.siteName,
          ...addressLines(addressParts(slip.shippedFrom.address)),
        ],
      ),
      ...(slip.carrier || slip.trackingNumber
        ? [
            block(
              doc.label(
                t({ id: 'documents.shipment', defaultMessage: 'Shipment' }),
              ),
              [
                slip.carrier &&
                  doc.labelled({
                    phrase: t(
                      {
                        id: 'documents.carrier',
                        defaultMessage: 'Carrier: {carrier}',
                      },
                      { carrier: slip.carrier },
                    ),
                    label: t({
                      id: 'documents.carrier.label',
                      defaultMessage: 'Carrier:',
                    }),
                    value: slip.carrier,
                    typed: true,
                  }),
                slip.trackingNumber &&
                  doc.labelled({
                    phrase: t(
                      {
                        id: 'documents.tracking',
                        defaultMessage: 'Tracking: {number}',
                      },
                      { number: slip.trackingNumber },
                    ),
                    label: t({
                      id: 'documents.tracking.label',
                      defaultMessage: 'Tracking:',
                    }),
                    // Kept whole: two halves are copied wrong.
                    value: slip.trackingNumber,
                  }),
              ],
            ),
          ]
        : []),
    ]),
  );

  // On paper a lot is a code to read: no link, as the page had none.
  const header: TableCell[] = [
    head(doc.label(t({ id: 'documents.sku', defaultMessage: 'Code' }))),
    head(doc.label(t({ id: 'documents.item', defaultMessage: 'Item' }))),
    head(doc.label(t({ id: 'documents.lot', defaultMessage: 'Lot' }))),
    head(doc.label(t({ id: 'documents.expires', defaultMessage: 'Expires' }))),
    head(
      doc.label(t({ id: 'documents.quantity', defaultMessage: 'Quantity' })),
      'right',
    ),
  ];
  const rows: TableCell[][] = slip.items.map((item) => [
    cell(item.sku),
    cell(item.description),
    cell(item.lotCode ?? NO_VALUE),
    cell(item.expiresAt ? doc.day(item.expiresAt) : NO_VALUE),
    cell(quantityWithUnit(doc, item.quantity, item.unitOfMeasure), 'right'),
  ]);

  content.push(linesOf(['auto', '*', 'auto', 'auto', 'auto'], header, rows));

  if (slip.note) content.push(small(slip.note));

  // For the person unpacking: a paper slip is often signed and kept. Not
  // on a voided one: nothing arrived to sign for.
  if (!slip.voidedAt) content.push(signingBlock(doc));

  return { info: { title }, content };
}

/**
 * Where the receiver signs (#739): their name in print, the signature and
 * the date, each a ruled line with its label under it, once whatever the
 * slip's languages, each language's label on a line of its own. Never
 * split over two pages.
 */
function signingBlock(doc: DocumentText): Content {
  const field = (width: string, label: Translatable): Column => ({
    width,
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
      {
        columns: [
          field(
            '40%',
            t({
              id: 'documents.receiverName',
              defaultMessage: 'Received by (print name)',
            }),
          ),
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
    // Room above the lines to write on.
    margin: [0, 36, 0, 0],
  };
}

/**
 * The slip for its PDF route, named by the day it shipped, in the
 * organization's zone (ADR-072), and the start of its id. It has no seller
 * copied: it formats in the organization's country as it is now.
 */
export function printablePackingSlip(slip: PackingSlip): Printable {
  return {
    language: slip.language,
    secondLanguage: slip.secondLanguage,
    sellerCountry: null,
    name: (doc) =>
      `packing-slip-${dayIn(doc.timeZone, slip.createdAt)}-${slip.id.slice(0, 8)}.pdf`,
    // A slip has no number of its own: the order's names it.
    which: (doc) => kindAndNumber(doc.label(TITLE), slip.order.number),
    draw: (doc) => packingSlipDocument(slip, doc),
  };
}
