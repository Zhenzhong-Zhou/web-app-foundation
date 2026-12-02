import {
  Link,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type { ShipmentItem } from '../api/types.gen';
import { ExpiryChip } from '../components/expiry-chip';
import { Reference } from '../components/reference';
import { NO_VALUE } from '../lib/format';
import { OFFER_BACK } from '../lib/offer-back';
import { displayWithUnit } from '../products/units';

/**
 * What a shipment carried, or what a return brought back: one row per SKU and
 * lot. Shared, because the two lists show the same thing in the same way, and
 * a change to one row — a new column, a different link — belongs in both.
 *
 * Lots link by code, not id: these lists know only the code, and the search
 * page resolves an exact one straight to its trace (ADR-044).
 */
export function LotItemsTable({ items }: { items: ShipmentItem[] }) {
  const intl = useIntl();

  return (
    <TableContainer>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>
              {intl.formatMessage({
                id: 'products.sku',
                defaultMessage: 'Code',
              })}
            </TableCell>
            <TableCell>
              {intl.formatMessage({
                id: 'inventory.item',
                defaultMessage: 'Item',
              })}
            </TableCell>
            <TableCell>
              {intl.formatMessage({
                id: 'inventory.lot',
                defaultMessage: 'Lot',
              })}
            </TableCell>
            <TableCell>
              {intl.formatMessage({
                id: 'inventory.lot.expires',
                defaultMessage: 'Expires',
              })}
            </TableCell>
            <TableCell align="right">
              {intl.formatMessage({
                id: 'inventory.quantity',
                defaultMessage: 'Quantity',
              })}
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item) => (
            <TableRow key={`${item.sku}-${item.lotCode ?? 'none'}`}>
              <TableCell>
                <Reference>{item.sku}</Reference>
              </TableCell>
              <TableCell>{item.description}</TableCell>
              <TableCell>
                {item.lotCode ? (
                  <Link
                    component={RouterLink}
                    to={`/lots?${new URLSearchParams({ code: item.lotCode }).toString()}`}
                    state={OFFER_BACK}
                  >
                    {item.lotCode}
                  </Link>
                ) : (
                  NO_VALUE
                )}
              </TableCell>
              <TableCell>
                {/* Days left when it is close (ADR-055): a shipment of
                    a lot about to expire is what a customer complains of. */}
                <ExpiryChip expiresAt={item.expiresAt} expiry={item.expiry} />
              </TableCell>
              <TableCell align="right">
                {displayWithUnit(item.quantity, item.unitOfMeasure, intl)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
