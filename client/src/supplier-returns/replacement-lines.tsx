import { Alert, Link, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type {
  SupplierReturnDetail,
  SupplierReturnLine,
} from '../api/types.gen';
import { Reference } from '../components/reference';
import { displayQuantity } from '../lib/format';

/**
 * The amber line under a line shipped back to be replaced whose answer is
 * not Replace (S19a; the canvas row "Orders v13"): its purchase, a link,
 * still expects how many the server sent, until Close short on that line
 * or the replacement comes. It holds nothing back.
 */
export function StillExpectedLine({
  supplierReturn,
  line,
}: {
  supplierReturn: SupplierReturnDetail;
  line: SupplierReturnLine;
}) {
  const intl = useIntl();
  return (
    <Alert severity="warning">
      {intl.formatMessage(
        {
          id: 'supplierReturns.replacement.stillExpected',
          defaultMessage:
            '<b>{number} still expects {quantity} to replace these.</b> If none will come, Close short on the purchase’s line ends the wait.',
        },
        {
          b: (chunks: ReactNode[]) => <strong>{chunks}</strong>,
          number: (
            <Link
              component={RouterLink}
              to={`/orders/${supplierReturn.orderId}`}
              underline="always"
            >
              <Reference>{supplierReturn.orderNumber}</Reference>
            </Link>
          ),
          quantity: displayQuantity(line.replacementToCome!),
        },
      )}
    </Alert>
  );
}

/**
 * Under a line whose replacement its purchase does not expect (S19a): it
 * comes by hand, as a return with no purchase's does.
 */
export function NotExpectedLine({
  supplierReturn,
}: {
  supplierReturn: SupplierReturnDetail;
}) {
  const intl = useIntl();
  return (
    <Typography variant="body2" sx={{ color: 'text.secondary' }}>
      {intl.formatMessage(
        {
          id: 'supplierReturns.replacement.notExpected',
          defaultMessage:
            '{number} doesn’t expect this replacement. Receive it with Receive stock on Inventory, Not on an order, from {supplier}.',
        },
        {
          number: <Reference>{supplierReturn.orderNumber}</Reference>,
          supplier: supplierReturn.partnerName,
        },
      )}
    </Typography>
  );
}
