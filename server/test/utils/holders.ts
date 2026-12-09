import type { INestApplication } from '@nestjs/common';

import { runInTenantContext } from '../../src/database/tenant-context';
import { TenantDb } from '../../src/database/tenant-db.service';
import { holderPlace } from '../../src/modules/locations/holder-places';
import { keepCodeFacts, lockCodes } from '../../src/modules/stock/code-facts';
import { StockService } from '../../src/modules/stock/stock.service';

/** An organization as registerOrganization hands it back. */
interface Org {
  organizationId: string;
  userId: string;
}

/**
 * Goods put at a holder's place as a lent record's own move would put
 * them (ADR-099, R1), until the records' Hand over exists: the place
 * found or made for `partnerId`, or for our own people when null, then a
 * transfer from `fromLocationId` that may reach it, the code's lock first
 * and its kept facts last, as every save takes them. The place's id.
 */
export function lendToHolder(
  app: INestApplication,
  org: Org,
  goods: {
    variantId: string;
    fromLocationId: string;
    quantity: string;
    partnerId: string | null;
    lotId?: string | null;
  },
): Promise<string> {
  return runInTenantContext(
    { userId: org.userId, organizationId: org.organizationId },
    () =>
      app.get(TenantDb).transaction(async (tx, organizationId) => {
        await lockCodes(tx, organizationId, [goods.variantId]);
        const place = await holderPlace(tx, organizationId, goods.partnerId);
        await app.get(StockService).recordWithin(
          tx,
          organizationId,
          {
            variantId: goods.variantId,
            lotId: goods.lotId ?? null,
            fromLocationId: goods.fromLocationId,
            toLocationId: place,
            quantity: goods.quantity,
            reason: 'transfer',
            byRecord: true,
          },
          org.userId,
        );
        await keepCodeFacts(tx, organizationId, [goods.variantId]);
        return place;
      }),
  );
}

/** The holder's place for `partnerId`, or for our own people, as made. */
export function holderPlaceOf(
  app: INestApplication,
  org: Org,
  partnerId: string | null,
): Promise<string> {
  return runInTenantContext(
    { userId: org.userId, organizationId: org.organizationId },
    () =>
      app
        .get(TenantDb)
        .transaction((tx, organizationId) =>
          holderPlace(tx, organizationId, partnerId),
        ),
  );
}
