import type { IntlShape } from 'react-intl';

import { withQuery } from '../lib/api';

/**
 * What a way into Movements filters it to (ADR-093, R11, R12 and R24):
 * a code, at a place or of one of its lots, an order's or a lent record's
 * movements (review 14); and
 * the days, both included, as a code's "All movements of…" opens on this
 * month (review 1). A lot's way in names no days, so it reads the lot's
 * whole life, the receipt it starts from too (132b).
 */
export interface MovementsOf {
  variantId?: string;
  locationId?: string | null;
  lotId?: string | null;
  orderId?: string;
  lentRecordId?: string;
  /** A count sheet's corrections (ADR-101, R9). */
  countSheetId?: string;
  from?: string;
  until?: string;
}

/**
 * Movements filtered as a way in asks, by the keys its address and the
 * API share, ids and never codes, since a code can change (95a). A link
 * to it passes `OFFER_BACK`, so Movements offers Back.
 */
export function movementsPath(of: MovementsOf): string {
  return withQuery('/movements', {
    variantId: of.variantId,
    locationId: of.locationId ?? undefined,
    lotId: of.lotId ?? undefined,
    orderId: of.orderId,
    lentRecordId: of.lentRecordId,
    countSheetId: of.countSheetId,
    from: of.from,
    until: of.until,
  });
}

/**
 * A place's link to Movements at it, named by where it leads, "Movements
 * at Main warehouse › Shelf A2 (A2)", its whole path (#853).
 */
export function movementsAtName(place: string, intl: IntlShape): string {
  return intl.formatMessage(
    {
      id: 'inventory.movementsAtPlace',
      defaultMessage: 'Movements at {place}',
    },
    { place },
  );
}
