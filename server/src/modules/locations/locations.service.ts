import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, gt, isNotNull } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import { isUniqueViolation } from '../../database/errors';
import { addresses, locations, stockLevels } from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { keepCodeFacts, lockEveryCode } from '../stock/code-facts';
import type { CreateLocationDto } from './dto/create-location.dto';
import type { Location, SiteAddress } from './dto/location-response.dto';
import type { SiteAddressDto } from './dto/site-address.dto';
import type { UpdateLocationDto } from './dto/update-location.dto';
import { refuseHolderPlaceChange } from './holder-places';
import { assertAddressable } from './sites';

/** A tree this deep is a data-entry mistake, not a warehouse. */
const MAX_DEPTH = 10;

@Injectable()
export class LocationsService {
  private readonly logger = new Logger(LocationsService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * Flat, ordered by name. The client nests it.
   *
   * A recursive CTE would be the database-side answer and is not worth it at
   * tens of rows — and the client needs the flat list anyway, for the parent
   * picker on the create form.
   */
  async list(): Promise<Location[]> {
    const [rows, siteAddresses] = await Promise.all([
      this.tenantDb.select(locations, undefined, {
        orderBy: asc(locations.name),
      }),
      this.tenantDb.select(
        addresses,
        and(isNotNull(addresses.locationId), eq(addresses.isDefault, true)),
      ),
    ]);
    const addressOf = new Map(
      siteAddresses.map((row) => [row.locationId, siteAddressOf(row)]),
    );
    return rows.map((row) => locationOf(row, addressOf.get(row.id) ?? null));
  }

  /**
   * A site's address, created or replaced (ADR-071): one row per site,
   * updated in place, sent whole as the registered address is. Only a site
   * has one; a zone, an aisle, a shelf or a bin is at its site's.
   */
  async setAddress(locationId: string, input: SiteAddressDto): Promise<void> {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      await refuseHolderPlaceChange(tx, organizationId, [locationId]);
      await assertAddressable(tx, organizationId, locationId);

      const fields = {
        line1: input.line1,
        line2: input.line2 ?? null,
        city: input.city ?? null,
        region: input.region ?? null,
        postalCode: input.postalCode ?? null,
        country: input.country,
      };
      const [existing] = await tx
        .select({ id: addresses.id })
        .from(addresses)
        .where(
          and(
            eq(addresses.organizationId, organizationId),
            eq(addresses.locationId, locationId),
            eq(addresses.isDefault, true),
          ),
        );

      if (existing) {
        await tx
          .update(addresses)
          .set(fields)
          .where(
            and(
              eq(addresses.organizationId, organizationId),
              eq(addresses.id, existing.id),
            ),
          );
      } else {
        await tx.insert(addresses).values({
          ...fields,
          organizationId,
          locationId,
          isShipping: true,
          isDefault: true,
        });
      }
    });

    this.logger.log(`Location ${locationId} address set`);
  }

  /**
   * A site's address removed: its documents fall back to the registered.
   * Refused as setting one is, so an id from elsewhere is a 404, not a
   * removal of nothing recorded against it.
   */
  async removeAddress(locationId: string): Promise<void> {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      await refuseHolderPlaceChange(tx, organizationId, [locationId]);
      await assertAddressable(tx, organizationId, locationId);
      await tx
        .delete(addresses)
        .where(
          and(
            eq(addresses.organizationId, organizationId),
            eq(addresses.locationId, locationId),
          ),
        );
    });
    this.logger.log(`Location ${locationId} address removed`);
  }

  async create(input: CreateLocationDto): Promise<Location> {
    if (input.parentId) {
      // A holder's place holds no other places (ADR-099, R1).
      const { parentId } = input;
      await this.tenantDb.transaction((tx, organizationId) =>
        refuseHolderPlaceChange(tx, organizationId, [parentId]),
      );
      await this.assertCanBeParent(input.parentId);

      // Checked on create as well as on reparent: a chain built downward can
      // exceed the limit without any single step looking wrong.
      await this.assertDepthAllows(input.parentId);
    }

    try {
      const [location] = await this.tenantDb
        .insert(locations, {
          type: input.type,
          name: input.name,
          code: input.code,
          parentId: input.parentId,
        })
        .returning();

      this.logger.log(`Location ${location.id} created`);
      // A new location has no address yet.
      return locationOf(location, null);
    } catch (error) {
      if (isUniqueViolation(error)) {
        // Codes are unique within a parent, not globally: Bin 5 in two aisles
        // is two bins, and both labels reading "5" is normal.
        throw new ConflictException(
          t(
            {
              id: 'locations.codeCodeUsedLocation',
              defaultMessage: 'Code {code} is already used in this location',
            },
            { code: input.code },
          ),
        );
      }
      throw error;
    }
  }

  /**
   * One transaction (ADR-095): a place marked available or not changes the
   * usable stock of every code held there, and so their kept facts, a
   * wide write (S10a): the organization's lock alone, exclusive, before the
   * place changes, and every code's row in one statement after. A name, a
   * code, a parent or retiring it change none.
   *
   * The place is read `for no key update`, so a second edit sent at once
   * decides from what the first committed, not from what it read before:
   * a rename from an older dialog, which sends Available as it was, then
   * sees the change and keeps the facts (review 17). No other save locks a
   * place's row, so none waits for it while holding the organization lock.
   */
  async update(locationId: string, input: UpdateLocationDto) {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      // A holder's place is kept by its records, and holds no other places
      // (ADR-099, R1): neither the place edited nor its new parent.
      await refuseHolderPlaceChange(tx, organizationId, [
        locationId,
        input.parentId,
      ]);
      const here = and(
        eq(locations.organizationId, organizationId),
        eq(locations.id, locationId),
      );
      const [existing] = await tx
        .select()
        .from(locations)
        .where(here)
        .for('no key update');

      if (!existing)
        throw new NotFoundException(
          t({
            id: 'locations.suchLocation',
            defaultMessage: 'No such location',
          }),
        );

      if (
        input.parentId !== undefined &&
        input.parentId !== existing.parentId
      ) {
        if (input.parentId !== null) {
          // The place on the screen is the one edited, so a refusal names
          // the parent chosen (#855).
          await this.assertCanBeParent(input.parentId, 'chosen');

          // The database's check constraint catches a location parented to
          // itself. A → B → A needs walking the chain, which no constraint can
          // see (ADR-024).
          await this.assertNotDescendant(locationId, input.parentId);
          await this.assertDepthAllows(input.parentId);
        }
      }

      const availability =
        input.isAvailable !== undefined &&
        input.isAvailable !== existing.isAvailable;
      if (availability) await lockEveryCode(tx, organizationId);

      try {
        await tx.update(locations).set(input).where(here);
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new ConflictException(
            t(
              {
                id: 'locations.codeCodeUsedLocation',
                defaultMessage: 'Code {code} is already used in this location',
              },
              { code: input.code },
            ),
          );
        }
        throw error;
      }

      if (availability) {
        const held = await tx
          .selectDistinct({ variantId: stockLevels.variantId })
          .from(stockLevels)
          .where(
            and(
              eq(stockLevels.organizationId, organizationId),
              eq(stockLevels.locationId, locationId),
              gt(stockLevels.quantity, '0'),
            ),
          );
        await keepCodeFacts(
          tx,
          organizationId,
          held.map((row) => row.variantId),
        );
      }
    });

    this.logger.log(`Location ${locationId} updated`);
  }

  /**
   * A location that can take children: this organization's — scoped, so a
   * parent in another organization is simply not found (400, as any id in a
   * body) — and holding no stock, since stock sits only at leaves (ADR-024).
   * On Add inside the parent is the place on the screen; on Edit it is the
   * one chosen for Inside, which its refusal names (#855).
   */
  private async assertCanBeParent(
    parentId: string,
    parent: 'shown' | 'chosen' = 'shown',
  ): Promise<void> {
    const [row] = await this.tenantDb.select(
      locations,
      eq(locations.id, parentId),
    );

    if (!row)
      throw new BadRequestException(
        t({
          id: 'locations.unknownParentLocation',
          defaultMessage: 'Unknown parent location',
        }),
      );

    await this.assertHoldsNoStock(
      parentId,
      // As Inside lists it, "Shelf 3 (A-01-03)".
      parent === 'chosen'
        ? row.code
          ? `${row.name} (${row.code})`
          : row.name
        : null,
    );
  }

  /**
   * Stock lives only at leaves (ADR-024), and leaf-ness is computed rather than
   * declared — so a shelf holding 40 units stops being a leaf the moment
   * someone adds a bin beneath it, and the invariant breaks with nothing having
   * errored. This is the operation that has to refuse, not the receipt.
   *
   * Zero-quantity rows do not block: a shelf that once held something and now
   * holds nothing is a leaf that can gain children. The stock has to move down
   * first, which is a movement with an actor and a reason.
   *
   * `chosen` is the parent chosen on Edit, as its refusal names it; null on
   * Add inside, whose refusal is about the place on the screen (#855).
   */
  private async assertHoldsNoStock(
    locationId: string,
    chosen: string | null,
  ): Promise<void> {
    const [held] = await this.tenantDb.select(
      stockLevels,
      and(
        eq(stockLevels.locationId, locationId),
        gt(stockLevels.quantity, '0'),
      ),
    );

    if (held && chosen !== null) {
      throw new ConflictException(
        withCode(
          t(
            {
              id: 'locations.parentHoldsStock',
              defaultMessage:
                '{name} holds stock, so no location can go inside it. Choose another for Inside, or move its stock to another location first.',
            },
            { name: chosen },
          ),
          ERROR_CODES.parentHoldsStock,
        ),
      );
    }
    if (held) {
      throw new ConflictException(
        t({
          id: 'locations.locationHoldsStockMove',
          // Not to a location inside it: none can be added while it holds
          // stock (#148).
          defaultMessage:
            'This location holds stock. Move its stock to another location first.',
        }),
      );
    }
  }

  /**
   * Refuses to move a location under one of its own descendants, which would
   * detach the whole subtree from the tree — every row still present, none of
   * them reachable from a root.
   */
  private async assertNotDescendant(
    locationId: string,
    candidateParentId: string,
  ): Promise<void> {
    let current: string | null = candidateParentId;

    for (let depth = 0; depth < MAX_DEPTH && current !== null; depth += 1) {
      if (current === locationId) {
        throw new BadRequestException(
          t({
            id: 'locations.locationMovedInsideItself',
            defaultMessage: 'A location cannot be moved inside itself',
          }),
        );
      }

      current = await this.parentOf(current);
    }
  }

  private async assertDepthAllows(parentId: string): Promise<void> {
    let current: string | null = parentId;
    let depth = 1;

    while (current !== null && depth <= MAX_DEPTH) {
      current = await this.parentOf(current);
      depth += 1;
    }

    if (depth > MAX_DEPTH) {
      throw new BadRequestException(
        t({
          id: 'locations.locationNestingTooDeep',
          defaultMessage: 'Location nesting is too deep',
        }),
      );
    }
  }

  /** Null when the location does not exist or is at the top level. */
  private async parentOf(locationId: string): Promise<string | null> {
    const [row] = await this.tenantDb.select(
      locations,
      eq(locations.id, locationId),
    );

    return row?.parentId ?? null;
  }
}

/**
 * A location as the API returns it (ADR-068): the tree's fields, not the
 * row, which would also send the organization it belongs to.
 */
function locationOf(
  row: Omit<Location, 'address'>,
  address: SiteAddress | null,
): Location {
  return {
    id: row.id,
    type: row.type,
    name: row.name,
    code: row.code,
    parentId: row.parentId,
    isAvailable: row.isAvailable,
    isActive: row.isActive,
    holder: row.holder,
    address,
  };
}

function siteAddressOf(row: SiteAddress): SiteAddress {
  return {
    line1: row.line1,
    line2: row.line2,
    city: row.city,
    region: row.region,
    postalCode: row.postalCode,
    country: row.country,
  };
}
