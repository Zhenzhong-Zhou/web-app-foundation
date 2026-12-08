import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type {
  InvoiceDetail,
  ReturnAuthorizationDetail,
  ReturnAuthorizationSummary,
} from '../api/types.gen';
import { ToastProvider } from '../components/toast-provider';
import { CreditInvoiceDialog } from './credit-invoice-dialog';

/** An issued invoice for 1,200 of FOCUS-60CT. */
const INVOICE: InvoiceDetail = {
  id: 'inv-1',
  number: 'INV-000453',
  status: 'issued',
  orderId: 'order-1',
  orderNumber: 'SO-000001',
  orderReference: 'PO-ACME-1',
  shipmentId: 'ship-1',
  partnerId: 'partner-1',
  partnerName: 'Northside Pharmacy',
  currency: 'CAD',
  invoiceDate: null,
  dueDate: null,
  note: null,
  subtotal: null,
  taxTotal: null,
  total: null,
  sellerName: null,
  sellerTaxNumber: null,
  sellerLine1: null,
  sellerLine2: null,
  sellerCity: null,
  sellerRegion: null,
  sellerPostalCode: null,
  sellerCountry: null,
  billToName: null,
  billToLine1: null,
  billToLine2: null,
  billToCity: null,
  billToRegion: null,
  billToPostalCode: null,
  billToCountry: null,
  shipToLabel: null,
  shipToLine1: null,
  shipToLine2: null,
  shipToCity: null,
  shipToRegion: null,
  shipToPostalCode: null,
  shipToCountry: null,
  issuedAt: null,
  voidedAt: null,
  voidReason: null,
  lines: [
    {
      id: 'il-1',
      orderLineId: 'ol-1',
      variantId: 'v-focus',
      sku: 'FOCUS-60CT',
      description: 'Focus 60ct',
      secondDescription: null,
      quantity: '1200.0000',
      unitPrice: '9.5000',
      taxCodeId: null,
      taxCodeName: null,
      netAmount: '11400.00',
    },
  ],
  taxes: null,
  preview: null,
  creditNotes: [],
  language: 'en',
  secondLanguage: null,
};

/** An RMA for its 1,200: 1,000.5 back, 12 credited already. */
const SUMMARY: ReturnAuthorizationSummary = {
  id: 'rma-12',
  number: 'RMA-000012',
  status: 'open',
  orderId: 'so-9',
  orderNumber: 'SO-000009',
  orderReference: null,
  partnerId: 'harbour',
  partnerName: 'Harbour Health',
  reason: 'Cracked in transit',
  expectsGoods: true,
  quantities: {
    unit: 'each',
    expected: '5.0000',
    back: '2.0000',
    toCome: '3.0000',
  },
  allBack: false,
  createdAt: '2026-11-30T18:00:00.000Z',
};

const RMA: ReturnAuthorizationDetail = {
  ...SUMMARY,
  invoiceId: null,
  invoiceNumber: null,
  sendBackTo: null,
  note: null,
  closedAt: null,
  cancelledAt: null,
  lines: [
    {
      id: 'line-1',
      orderLineId: 'ol-1',
      variantId: 'v-focus',
      sku: 'FOCUS-60CT',
      description: '专注胶囊 (60粒)',
      quantity: '1200.0000',
      resolution: 'credit',
      quantityReceived: '1000.5000',
      quantityCredited: '12.0000',
    },
  ],
};

function open(rma: ReturnAuthorizationDetail) {
  render(
    <ToastProvider>
      <CreditInvoiceDialog
        invoice={INVOICE}
        rma={rma}
        open
        onClose={() => undefined}
        onIssued={() => undefined}
      />
    </ToastProvider>,
  );
}

/**
 * Credit's sentences write quantities as the page does, 1,200 not
 * 1200.0000 (#160); its fields keep their four places.
 */
describe('CreditInvoiceDialog', () => {
  it('says what the RMA authorized, got back and credited, and what was billed', () => {
    open(RMA);

    expect(screen.getByText(/authorized/)).toHaveTextContent(
      /^RMA-000012: 1,200 authorized, 1,000\.5 back, 12 credited$/,
    );
    expect(screen.getByText(/^1,200 at /)).toBeInTheDocument();
  });

  it('says what it authorized and credited where no goods come back', () => {
    open({ ...RMA, expectsGoods: false });

    expect(screen.getByText(/authorized/)).toHaveTextContent(
      /^RMA-000012: 1,200 authorized, 12 credited$/,
    );
  });
});
