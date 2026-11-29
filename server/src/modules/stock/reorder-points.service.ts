import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import { readableQuantity } from '../../common/readable-quantity';
import {
  type FieldValues,
  recordContext,
} from '../../core/audit/audit-context';
import {
  productVariants,
  reorderPoints,
  type ReorderRule,
  type ReorderSource,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { keepCodeFacts, lockCodes } from './code-facts';
import type { SetReorderPointDto } from './dto/set-reorder-point.dto';
import type { Tx } from './stock.service';

/** A point's own columns, as kept and as the log reads them. */
interface PointValues {
  source: ReorderSource;
  reorderPoint: string;
  rule: ReorderRule;
  fixedQuantity: string | null;
  maximumQuantity: string | null;
}

const POINT_COLUMNS = {
  source: reorderPoints.source,
  reorderPoint: reorderPoints.reorderPoint,
  rule: reorderPoints.rule,
  fixedQuantity: reorderPoints.fixedQuantity,
  maximumQuantity: reorderPoints.maximumQuantity,
};

/**
 * Setting, changing and removing an item's reorder point (ADR-085), by
 * the item's id: an item has one point at most. What is low, and what to
 * order, is read from the points, never kept beside them.
 */
@Injectable()
export class ReorderPointsService {
  private readonly logger = new Logger(ReorderPointsService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * Adds an item's point. Refused when it has one, by the unique index
   * rather than a read first, so two people adding at once cannot both
   * succeed; the dialog offers to change the one there is.
   */
  async create(variantId: string, input: SetReorderPointDto): Promise<void> {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      // A point makes its code listed, and gives it a status (ADR-095, 11a).
      await lockCodes(tx, organizationId, [variantId]);
      const [variant] = await tx
        .select({ sku: productVariants.sku })
        .from(productVariants)
        .where(
          and(
            eq(productVariants.id, variantId),
            eq(productVariants.organizationId, organizationId),
          ),
        );

      // In the path, so a variant that is not this organization's is not
      // found, as any other path id is.
      if (!variant)
        throw new NotFoundException(
          t({ id: 'stock.suchItem', defaultMessage: 'No such item' }),
        );

      await refuseMaximumAtOrBelowPoint(tx, input);

      const [created] = await tx
        .insert(reorderPoints)
        .values({ organizationId, variantId, ...keptOf(input) })
        .onConflictDoNothing({
          target: [reorderPoints.organizationId, reorderPoints.variantId],
        })
        .returning({ id: reorderPoints.id });

      if (!created)
        throw new ConflictException(
          withCode(
            t(
              {
                id: 'stock.reorderPointExists',
                defaultMessage:
                  '{sku} already has a reorder point. Change it instead.',
              },
              { sku: variant.sku },
            ),
            ERROR_CODES.reorderPointExists,
          ),
        );
      await keepCodeFacts(tx, organizationId, [variantId]);

      // What was kept, read as the log reads it: the body may also carry a
      // quantity its rule does not use.
      recordContext(loggedOf(keptOf(input)));
    });

    this.logger.log(`Reorder point added for ${variantId}`);
  }

  /** Changes an item's point, every part of it at once. */
  async update(variantId: string, input: SetReorderPointDto): Promise<void> {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      // The point decides the code's status (ADR-095, 11a).
      await lockCodes(tx, organizationId, [variantId]);
      const [existing] = await tx
        .select(POINT_COLUMNS)
        .from(reorderPoints)
        .where(
          and(
            eq(reorderPoints.organizationId, organizationId),
            eq(reorderPoints.variantId, variantId),
          ),
        )
        .for('update');

      if (!existing) throw noPoint();

      await refuseMaximumAtOrBelowPoint(tx, input);

      const kept = keptOf(input);
      await tx
        .update(reorderPoints)
        .set(kept)
        .where(
          and(
            eq(reorderPoints.organizationId, organizationId),
            eq(reorderPoints.variantId, variantId),
          ),
        );
      await keepCodeFacts(tx, organizationId, [variantId]);

      // What was kept before and what is now, never the body: the quantity
      // its rule does not use may hold anything, or be left out, as the
      // dialog leaves it (ADR-018).
      recordContext(changeOf(existing, kept));
    });

    this.logger.log(`Reorder point changed for ${variantId}`);
  }

  /** Removes an item's point: it is never low again until one is set. */
  async remove(variantId: string): Promise<void> {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      // Without its point the code may leave the list, and has no status
      // (ADR-095, 11a): one transaction, the lock first, the facts last.
      await lockCodes(tx, organizationId, [variantId]);
      const [removed] = await tx
        .delete(reorderPoints)
        .where(
          and(
            eq(reorderPoints.organizationId, organizationId),
            eq(reorderPoints.variantId, variantId),
          ),
        )
        .returning(POINT_COLUMNS);

      if (!removed) throw noPoint();
      await keepCodeFacts(tx, organizationId, [variantId]);

      // What it was, so the log says what went.
      recordContext(loggedOf(removed));
    });

    this.logger.log(`Reorder point removed for ${variantId}`);
  }
}

/** What a point keeps of the request: the rule's own quantity alone. */
export function keptOf(input: SetReorderPointDto): PointValues {
  return {
    source: input.source,
    reorderPoint: input.reorderPoint,
    rule: input.rule,
    fixedQuantity:
      input.rule === 'fixed' ? (input.fixedQuantity ?? null) : null,
    maximumQuantity:
      input.rule === 'maximum' ? (input.maximumQuantity ?? null) : null,
  };
}

/**
 * A point as the audit log reads it (ADR-085: its numbers, its rule, and
 * bought or made): "2000", not "2000.0000", and the quantity its rule does
 * not use left out.
 */
function loggedOf(point: PointValues): FieldValues {
  return {
    source: point.source,
    reorderPoint: readableQuantity(point.reorderPoint),
    rule: point.rule,
    ...(point.fixedQuantity && {
      fixedQuantity: readableQuantity(point.fixedQuantity),
    }),
    ...(point.maximumQuantity && {
      maximumQuantity: readableQuantity(point.maximumQuantity),
    }),
  };
}

/**
 * A change as the audit log reads it: each of the point's values, from
 * what was kept to what is, the quantity a rule does not use as null, so
 * a change of rule reads as one quantity going and the other coming. The
 * log leaves out a value that did not move, and writes nothing when none
 * did.
 */
function changeOf(before: PointValues, after: PointValues): FieldValues {
  const was = {
    fixedQuantity: null,
    maximumQuantity: null,
    ...loggedOf(before),
  };
  const now = {
    fixedQuantity: null,
    maximumQuantity: null,
    ...loggedOf(after),
  };
  return {
    source: { from: was.source, to: now.source },
    reorderPoint: { from: was.reorderPoint, to: now.reorderPoint },
    rule: { from: was.rule, to: now.rule },
    fixedQuantity: { from: was.fixedQuantity, to: now.fixedQuantity },
    maximumQuantity: { from: was.maximumQuantity, to: now.maximumQuantity },
  };
}

/**
 * A maximum fills to a level above the point, which the check constraint
 * also holds; the preview refuses it alike. Compared in Postgres, never as
 * JavaScript numbers (ADR-025).
 */
export async function refuseMaximumAtOrBelowPoint(
  tx: Tx,
  input: SetReorderPointDto,
): Promise<void> {
  if (input.rule !== 'maximum' || !input.maximumQuantity) return;

  const { rows } = await tx.execute<{ above: boolean }>(
    sql`select ${input.maximumQuantity}::numeric > ${input.reorderPoint}::numeric as above`,
  );

  if (!rows[0].above)
    throw new BadRequestException(
      withCode(
        t(
          {
            id: 'stock.reorderMaximumAbovePoint',
            defaultMessage:
              'The maximum must be above the reorder point, {point}.',
          },
          { point: readableQuantity(input.reorderPoint) },
        ),
        ERROR_CODES.reorderMaximumNotAbovePoint,
      ),
    );
}

/** An item with no point: not found, as another organization's is. */
export function noPoint(): NotFoundException {
  return new NotFoundException(
    t({
      id: 'stock.noReorderPoint',
      defaultMessage: 'That item has no reorder point',
    }),
  );
}
