import {
  Link,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import { useIntl } from 'react-intl';
import { Link as RouterLink } from 'react-router-dom';

import type { ShipmentItem, ShipmentShelf } from '../api/types.gen';
import { ExpiryChip } from '../components/expiry-chip';
import { Reference } from '../components/reference';
import { PlacePath } from '../inventory/place-path';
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
 *
 * A shipment's items carry the shelves they left (ADR-097, S6): then each
 * row is a lot or an item off one shelf, with the shelf by its path and
 * how much left it, as Movements records it. Named only for a reader who
 * may see places; for anyone else, and for a return, one row per lot.
 *
 * A shipment's lot whose code was corrected after it left says the code
 * on its boxes under today's, "shipped as …", as Who received it does
 * (ADR-094 amended, E3a; #696).
 */
export function LotItemsTable({
  items,
}: {
  items: (ShipmentItem & {
    shelves?: ShipmentShelf[];
    lotCodeThen?: string | null;
  })[];
}) {
  const intl = useIntl();
  const byShelf = items.some((item) =>
    item.shelves?.some((shelf) => shelf.locationName !== null),
  );
  const rows: {
    item: (typeof items)[number];
    shelf: ShipmentShelf | null;
    quantity: string;
  }[] = items.flatMap((item) =>
    byShelf && item.shelves?.length
      ? item.shelves.map((shelf) => ({
          item,
          shelf,
          quantity: shelf.quantity,
        }))
      : [
          {
            item,
            shelf: null as ShipmentShelf | null,
            quantity: item.quantity,
          },
        ],
  );

  const lot = (item: (typeof items)[number]) => {
    if (!item.lotCode) return NO_VALUE;
    const link = (
      <Link
        component={RouterLink}
        to={`/lots?${new URLSearchParams({ code: item.lotCode }).toString()}`}
        state={OFFER_BACK}
      >
        {item.lotCode}
      </Link>
    );
    return item.lotCodeThen ? (
      <Stack sx={{ alignItems: 'flex-start' }}>
        {link}
        <span>
          {intl.formatMessage(
            {
              id: 'inventory.trace.shippedAs',
              defaultMessage: 'shipped as {code}',
            },
            { code: <Reference>{item.lotCodeThen}</Reference> },
          )}
        </span>
      </Stack>
    ) : (
      link
    );
  };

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
            {byShelf && (
              <TableCell>
                {intl.formatMessage({
                  id: 'orders.shipments.from',
                  defaultMessage: 'From',
                })}
              </TableCell>
            )}
            <TableCell align="right">
              {intl.formatMessage({
                id: 'inventory.quantity',
                defaultMessage: 'Quantity',
              })}
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map(({ item, shelf, quantity }) => (
            <TableRow
              key={`${item.sku}-${item.lotCode ?? 'none'}-${shelf?.locationId ?? ''}`}
            >
              <TableCell>
                <Reference>{item.sku}</Reference>
              </TableCell>
              <TableCell>{item.description}</TableCell>
              <TableCell>{lot(item)}</TableCell>
              <TableCell>
                {/* Days left when it is close (ADR-055): a shipment of
                    a lot about to expire is what a customer complains of. */}
                <ExpiryChip expiresAt={item.expiresAt} expiry={item.expiry} />
              </TableCell>
              {byShelf && (
                <TableCell>
                  {shelf?.locationName ? <PlacePath place={shelf} /> : NO_VALUE}
                </TableCell>
              )}
              <TableCell align="right">
                {displayWithUnit(quantity, item.unitOfMeasure, intl)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
