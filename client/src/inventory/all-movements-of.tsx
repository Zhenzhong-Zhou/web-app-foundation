import { Link } from '@mui/material';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import { useCan } from '../auth/permissions';
import { OFFER_BACK } from '../lib/offer-back';
import { type MovementsOf, movementsPath } from './movements-path';

/**
 * All movements of a document, Movements filtered to it by the address's
 * key (ADR-093, R25; 95a): an order's receipts on a purchase, its
 * shipments and returns on a sale; a lent record's moves, its reported
 * sales' and their returns' too (CS28a; review 14). Only for a reader with
 * stock.view, which Movements needs; the document's page asks its own.
 */
export function AllMovementsOf({
  of,
  number,
}: {
  of: Pick<MovementsOf, 'orderId' | 'lentRecordId'>;
  number: string;
}) {
  const intl = useIntl();
  const can = useCan();
  if (!can('stock.view')) return null;

  return (
    <Link
      component={RouterLink}
      to={movementsPath(of)}
      state={OFFER_BACK}
      sx={{ alignSelf: 'flex-start' }}
    >
      {intl.formatMessage(
        {
          id: 'orders.allMovements',
          defaultMessage: 'All movements of {number}',
        },
        { number },
      )}
    </Link>
  );
}
