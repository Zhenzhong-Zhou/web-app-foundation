import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { ReturnAuthorizationDetail } from '../api/types.gen';
import { ToastProvider } from '../components/toast-provider';
import { invoiceDetail, rmaDetail } from '../test/factories';
import { CreditInvoiceDialog } from './credit-invoice-dialog';

/** An issued invoice for 1,200 of FOCUS-60CT. */
const INVOICE = invoiceDetail({
  number: 'INV-000453',
  status: 'issued',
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
});

/** An RMA for its 1,200: 1,000.5 back, 12 credited already. */
const RMA = rmaDetail({
  lines: [
    {
      ...rmaDetail().lines[0],
      quantity: '1200.0000',
      quantityReceived: '1000.5000',
      quantityCredited: '12.0000',
    },
  ],
});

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
