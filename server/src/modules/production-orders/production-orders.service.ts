import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, lt, or, type SQL, sql } from 'drizzle-orm';

import { instantRange } from '../../common/date-range';
import { pageOf } from '../../common/keyset';
import type { Locale } from '../../common/locales';
import {
  codeMatches,
  type SearchTerms,
  searchTerms,
} from '../../common/search';
import { assertOwnIds } from '../../database/own-ids';
import {
  boms,
  locations,
  type LotExpiry,
  partners,
  productionOrderLines,
  productionOrders,
  products,
  productVariants,
  stockMovements,
  users,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { refuseHolderPlaces } from '../locations/holder-places';
import { itemMatches } from '../products/item-search';
import { keepCodeFacts } from '../stock/code-facts';
import { namesIn } from '../stock/item-name';
import { type LotCandidate, lotCandidates } from '../stock/lot-allocation';
import type {
  CreateProductionOrderDto,
  ListProductionOrdersDto,
  RunPreviewQueryDto,
  UpdateProductionOrderDto,
} from './dto/production-order.dto';
import type {
  RunDetail,
  RunPage,
  RunPreview,
} from './dto/production-order-response.dto';
import type {
  CancelProductionOrderDto,
  IssuePlanQueryDto,
} from './dto/transitions.dto';
import { checkLicence } from './licence-check';
import { outputExpiry } from './output-expiry';
import { scaledQuantity } from './recipe-scaling';
import {
  assertStatus,
  loadForIssue,
  loadWithin,
  lockRunCodes,
} from './run-guards';
import { runLineOf, runOf } from './run-views';

type Tx = Parameters<Parameters<TenantDb['transaction']>[0]>[0];

/**
 * Local, unlike the exported row types below: it appears only in a private
 * helper's signature, so declaration emit never has to name it.
 */
/**
 * Exported because they appear in this service's public return types, and a
 * type the controller's inferred signature references has to be nameable from
 * outside the module or declaration emit fails (TS4053).
 */
export type ProductionOrder = typeof productionOrders.$inferSelect;
export type ProductionOrderLine = typeof productionOrderLines.$inferSelect;

/** One recipe line as release would issue it, lots included (ADR-039). */
export interface IssuePlanLine {
  componentVariantId: string;
  sku: string;
  unitOfMeasure: string;
  tracksLots: boolean;
  supplyType: 'stocked' | 'external';
  quantity: string;
  lots: LotCandidate[];
  shortBy: string | null;
  /** What sits expired at the source, never taken; "0.0000" when none. */
  expired: string;
}

const DEFAULT_LIMIT = 25;

/**
 * How the batch itself came out against its plan (ADR-032's rule applied to
 * output). Null unless it is far enough off to be worth saying.
 */
export interface OutputVariance {
  quantityPlanned: string;
  quantityProduced: string;
  /** Positive is over plan. Computed, never stored. */
  variance: number;
}

export interface LineVariance {
  lineId: string;
  componentVariantId: string;
  /** Snapshotted on the line at release — a UUID reads as nothing in a bell. */
  sku: string;
  quantityPlanned: string;
  quantityConsumed: string;
  /** Positive is over plan. Computed, never stored. */
  variance: number;
}

/**
 * Making one variant out of others (ADR-030, ADR-032).
 *
 * Four transitions, each a transaction, each writing to the ledger through
 * StockService.recordWithin so there is exactly one path into
 * `stock_movements` (ADR-023).
 *
 *   release — copies lines from the BOM and issues components to the run
 *   output  — repeatable; a batch spanning days reports several times
 *   close   — consumes actual quantities and ends the run
 *   cancel  — stops it, leaving issued material for a person to deal with
 */
@Injectable()
export class ProductionOrdersService {
  private readonly logger = new Logger(ProductionOrdersService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * Keyset paging, in the envelope /orders uses (ADR-018).
   *
   * One row over the limit is fetched and dropped. That extra row is the only
   * honest way to answer "is there more" — inferring it from a full page is
   * wrong exactly once, on a final page that happens to be full, and the
   * symptom is a Load more button that returns nothing.
   *
   * Each run with its item, named for the reader, and its code (#783): a
   * run has no number of its own, and its reference is optional.
   */
  async list(query: ListProductionOrdersDto, locale: Locale): Promise<RunPage> {
    const limit = query.limit ?? DEFAULT_LIMIT;

    return this.tenantDb.transaction(async (tx, organizationId) => {
      const shown = namesIn(locale, organizationId);
      const terms = query.search ? searchTerms(query.search) : null;

      const rows = await tx
        .select({
          run: productionOrders,
          sku: productVariants.sku,
          productName: shown.productName,
          variantName: shown.variantName,
        })
        .from(productionOrders)
        .innerJoin(
          productVariants,
          and(
            eq(productVariants.id, productionOrders.outputVariantId),
            eq(productVariants.organizationId, organizationId),
          ),
        )
        .innerJoin(
          products,
          and(
            eq(products.id, productVariants.productId),
            eq(products.organizationId, organizationId),
          ),
        )
        .where(
          and(
            eq(productionOrders.organizationId, organizationId),
            query.status
              ? eq(productionOrders.status, query.status)
              : undefined,
            query.outputVariantId
              ? eq(productionOrders.outputVariantId, query.outputVariantId)
              : undefined,
            query.partnerId
              ? eq(productionOrders.partnerId, query.partnerId)
              : undefined,
            query.before ? lt(productionOrders.id, query.before) : undefined,
            // When planned (ADR-057).
            ...instantRange(productionOrders.createdAt, query),
            // Its reference, or its item as every search finds one
            // (ADR-056; #783).
            terms ? runMatches(terms, organizationId) : undefined,
          ),
        )
        .orderBy(desc(productionOrders.id))
        .limit(limit + 1);

      return pageOf(
        rows.map((row) => ({
          ...runOf(row.run),
          sku: row.sku,
          productName: row.productName,
          variantName: row.variantName,
        })),
        limit,
      );
    });
  }

  async findById(runId: string) {
    const [run] = await this.tenantDb.select(
      productionOrders,
      eq(productionOrders.id, runId),
    );

    if (!run)
      throw new NotFoundException(
        t({
          id: 'production.suchProductionOrder',
          defaultMessage: 'No such production order',
        }),
      );

    return run;
  }

  /**
   * The run, its lines, and the lots it has produced so far.
   *
   * `outputLots` is read from the ledger rather than a column, because a run
   * can produce several and the movements already carry one each (ADR-030).
   * The output dialog needs them to offer joining an open lot instead of
   * asking someone to retype a code, and `outputExpiry` to fill a new
   * batch's day by the rule Record output refuses by (ADR-032 amended).
   */
  async findDetail(runId: string): Promise<RunDetail> {
    const run = await this.findById(runId);

    const [lines, outputLots] = await Promise.all([
      this.tenantDb.select(
        productionOrderLines,
        eq(productionOrderLines.productionOrderId, runId),
        { orderBy: [asc(productionOrderLines.id)] },
      ),
      this.tenantDb.select(
        stockMovements,
        and(
          eq(stockMovements.referenceType, 'production_order'),
          eq(stockMovements.referenceId, runId),
          eq(stockMovements.reason, 'production'),
        ),
        { orderBy: [asc(stockMovements.id)] },
      ),
    ]);

    return {
      ...runOf(run),
      licenceOverriddenByName: run.licenceOverriddenBy
        ? await this.nameOf(run.licenceOverriddenBy)
        : null,
      lines: lines.map(runLineOf),
      componentLots: await this.componentLots(run),
      outputExpiry: await this.tenantDb.transaction((tx, organizationId) =>
        outputExpiry(tx, organizationId, run),
      ),
      outputLots: [
        ...new Set(
          outputLots
            .map((movement) => movement.lotId)
            .filter((lotId): lotId is string => lotId !== null),
        ),
      ],
    };
  }

  /**
   * Who overrode the licence policy at release, by name, for the run page's
   * "released by" (ADR-050). Reached through the run, which is already this
   * organization's, so the id cannot lead to another tenant's member. The
   * name is whatever the row holds now: someone since removed reads as
   * ADR-012 anonymised them, not as who they were.
   */
  private async nameOf(userId: string): Promise<string | null> {
    return this.tenantDb.transaction(async (tx) => {
      const [user] = await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, userId));

      return user?.name ?? null;
    });
  }

  /**
   * Which lot of each component went into this run, and how much of it was
   * consumed — the recall question, answered from the ledger (ADR-039).
   * Issued counts transfers into the run's location, top-ups included;
   * consumed counts what close used up.
   */
  private async componentLots(run: ProductionOrder) {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const result = await tx.execute(sql`
        select
          sm.variant_id as component_variant_id,
          sm.lot_id,
          l.code,
          l.expires_at,
          l.expiry,
          coalesce(
            sum(sm.quantity) filter (
              where sm.reason = 'transfer'
                and sm.to_location_id = ${run.locationId}::uuid
            ),
            0
          )::text as issued,
          coalesce(
            sum(sm.quantity) filter (where sm.reason = 'consumption'),
            0
          )::text as consumed
        from stock_movements sm
        join lots l
          on l.id = sm.lot_id
         and l.organization_id = ${organizationId}::uuid
        where sm.organization_id = ${organizationId}::uuid
          and sm.reference_type = 'production_order'
          and sm.reference_id = ${run.id}::uuid
          and sm.reason in ('transfer', 'consumption')
        group by sm.variant_id, sm.lot_id, l.code, l.expires_at, l.expiry
        order by l.expires_at asc nulls last, l.code asc
      `);

      return result.rows.map((row) => ({
        componentVariantId: row.component_variant_id as string,
        lotId: row.lot_id as string,
        code: row.code as string,
        expiresAt: (row.expires_at as string | null) ?? null,
        expiry: row.expiry as LotExpiry,
        issued: row.issued as string,
        consumed: row.consumed as string,
      }));
    });
  }

  /**
   * What release would issue from a source, and from which lots, without
   * moving anything (ADR-039).
   *
   * The release dialog shows this so the earliest-expiry pick is visible
   * before it happens and can be changed. Read-only and unlocked: stock can
   * move between the preview and the release, and release recomputes rather
   * than trusting what the dialog saw. Scaling is scaledQuantity, which
   * release uses, so the numbers agree.
   *
   * Expired lots are listed and never taken, as release takes none
   * (ADR-097), and a line's shortfall leaves them out: for a run made where
   * its components sit too, whose close is the first pick from the shelf,
   * so the dialog says it before production starts (S1a). Beside the
   * shortfall, how much there has expired, by the same one test, so the
   * dialog says the count as Ship does (R3, S16).
   *
   * With it, what release would do with the recipe's licence (ADR-050), from
   * the same check release runs, so the dialog can show a refusal or ask
   * for a reason before Release is pressed. Unlocked, like the rest.
   */
  async issuePlan(runId: string, query: IssuePlanQueryDto) {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      // A place sent in a query is checked first (ADR-099, R1).
      await refuseHolderPlaces(tx, organizationId, [query.sourceLocationId]);
      const { run, bom } = await loadForIssue(tx, organizationId, runId, {
        lock: false,
      });

      const planned = await tx.execute(sql`
        select
          bl.component_variant_id,
          pv.sku,
          pv.unit_of_measure,
          pv.tracks_lots,
          bl.supply_type,
          ${scaledQuantity(run.quantityPlanned, bom.outputQuantity)}::text as quantity
        from bom_lines bl
        join product_variants pv
          on pv.id = bl.component_variant_id
          and pv.organization_id = ${organizationId}::uuid
        where bl.bom_id = ${bom.id}::uuid
          and bl.organization_id = ${organizationId}::uuid
        order by pv.sku
      `);

      const lines: IssuePlanLine[] = [];

      for (const row of planned.rows) {
        const line: IssuePlanLine = {
          componentVariantId: row.component_variant_id as string,
          sku: row.sku as string,
          unitOfMeasure: row.unit_of_measure as string,
          tracksLots: row.tracks_lots as boolean,
          supplyType: row.supply_type as 'stocked' | 'external',
          quantity: row.quantity as string,
          lots: [],
          shortBy: null,
          // Stock with no lot has no expiry, and an external line no stock.
          expired: '0.0000',
        };

        if (line.supplyType === 'stocked' && line.tracksLots) {
          const { candidates, shortBy, expired } = await lotCandidates(tx, {
            organizationId,
            variantId: line.componentVariantId,
            locationId: query.sourceLocationId,
            quantity: line.quantity,
          });

          line.lots = candidates;
          line.shortBy = shortBy;
          line.expired = expired ?? '0.0000';
        }

        lines.push(line);
      }

      const licenceCheck = await checkLicence(
        tx,
        organizationId,
        bom.licenceId,
        { lock: false },
      );

      return { lines, licenceCheck };
    });
  }

  /**
   * What a run of a recipe would use, before it is planned (ADR-085): each
   * line at `quantityPlanned`, scaled by scaledQuantity as release will
   * issue it, named in the reader's language (ADR-056). The run dialog
   * shows it while the quantity is typed, or filled from Reorder points.
   * Nothing is saved or locked; a recipe not this organization's is not
   * found, as reading it is.
   */
  async preview(
    query: RunPreviewQueryDto,
    locale: Locale,
  ): Promise<RunPreview> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const [bom] = await tx
        .select({ id: boms.id, outputQuantity: boms.outputQuantity })
        .from(boms)
        .where(
          and(
            eq(boms.organizationId, organizationId),
            eq(boms.id, query.bomId),
          ),
        );

      if (!bom)
        throw new NotFoundException(
          t({ id: 'boms.suchBom', defaultMessage: 'No such BOM' }),
        );

      const shown = namesIn(locale, organizationId, {
        product: 'pr',
        variant: 'pv',
      });
      const rows = (
        await tx.execute(sql`
          select
            bl.component_variant_id,
            pv.sku,
            ${shown.productName} as product_name,
            ${shown.variantName} as variant_name,
            pv.unit_of_measure,
            bl.supply_type,
            ${scaledQuantity(query.quantityPlanned, bom.outputQuantity)}::text as quantity
          from bom_lines bl
          join product_variants pv
            on pv.id = bl.component_variant_id
            and pv.organization_id = ${organizationId}::uuid
          join products pr
            on pr.id = pv.product_id and pr.organization_id = ${organizationId}::uuid
          where bl.bom_id = ${bom.id}::uuid
            and bl.organization_id = ${organizationId}::uuid
          order by pv.sku
        `)
      ).rows as {
        component_variant_id: string;
        sku: string;
        product_name: string;
        variant_name: string | null;
        unit_of_measure: string;
        supply_type: 'stocked' | 'external';
        quantity: string;
      }[];

      return {
        lines: rows.map((row) => ({
          componentVariantId: row.component_variant_id,
          sku: row.sku,
          productName: row.product_name,
          variantName: row.variant_name,
          unitOfMeasure: row.unit_of_measure,
          supplyType: row.supply_type,
          quantity: row.quantity,
        })),
      };
    });
  }

  async create(input: CreateProductionOrderDto): Promise<ProductionOrder> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      // A place sent in a body is checked first (ADR-099, R1).
      await refuseHolderPlaces(tx, organizationId, [input.locationId]);
      await this.assertOwnRecords(tx, organizationId, input);

      if (input.bomId) {
        await this.assertBomMatches(
          tx,
          organizationId,
          input.bomId,
          input.outputVariantId,
        );
      }

      const [run] = await tx
        .insert(productionOrders)
        .values({
          organizationId,
          outputVariantId: input.outputVariantId,
          bomId: input.bomId,
          locationId: input.locationId,
          partnerId: input.partnerId,
          quantityPlanned: input.quantityPlanned,
          reference: input.reference,
          notes: input.notes,
          status: 'draft',
        })
        .returning();

      this.logger.log(`Production order ${run.id} created`);
      return run;
    });
  }

  async update(runId: string, input: UpdateProductionOrderDto): Promise<void> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      // A place sent in a body is checked first (ADR-099, R1).
      await refuseHolderPlaces(tx, organizationId, [input.locationId]);
      const run = await loadWithin(tx, organizationId, runId);

      assertStatus(run.status, 'draft', 'edited');

      await this.assertOwnRecords(tx, organizationId, input);

      if (input.bomId) {
        await this.assertBomMatches(
          tx,
          organizationId,
          input.bomId,
          run.outputVariantId,
        );
      }

      await tx
        .update(productionOrders)
        .set(input)
        .where(eq(productionOrders.id, runId));

      this.logger.log(`Production order ${runId} updated`);
    });
  }

  /**
   * Stops the run. Anything already issued stays where it is.
   *
   * Cancelling does not unwind movements: material at the run's location is
   * physically there, and a reversing movement invented here would claim
   * somebody moved it back. The response says what is sitting there so a
   * person can put it away (ADR-032).
   */
  async cancel(
    runId: string,
    input: CancelProductionOrderDto,
  ): Promise<{ strandedLines: ProductionOrderLine[] }> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const run = await loadWithin(tx, organizationId, runId);

      if (run.status === 'completed' || run.status === 'cancelled') {
        throw new ConflictException(
          t(
            {
              id: 'production.statusRunCancelled',
              defaultMessage: 'A {status} run cannot be cancelled',
            },
            { status: run.status },
          ),
        );
      }

      // A released run's output stops coming and its components stop being
      // subtracted, with no movement (ADR-095, 11a); a draft's change none.
      const codes =
        run.status === 'released'
          ? await lockRunCodes(tx, organizationId, run)
          : [];

      const stranded =
        run.status === 'released'
          ? (
              await tx
                .select()
                .from(productionOrderLines)
                .where(
                  and(
                    eq(productionOrderLines.productionOrderId, runId),
                    eq(productionOrderLines.supplyType, 'stocked'),
                  ),
                )
                .orderBy(asc(productionOrderLines.id))
            ).filter(
              // Issued in place moved nothing, so nothing is stranded.
              (line) => line.sourceLocationId !== run.locationId,
            )
          : [];

      await tx
        .update(productionOrders)
        .set({
          status: 'cancelled',
          notes: run.notes
            ? `${run.notes}\n\nCancelled: ${input.reason}`
            : `Cancelled: ${input.reason}`,
        })
        .where(eq(productionOrders.id, runId));
      await keepCodeFacts(tx, organizationId, codes);

      this.logger.log(
        `Production order ${runId} cancelled, ${stranded.length} lines still issued`,
      );

      return { strandedLines: stranded };
    });
  }

  // ---------------------------------------------------------------------------

  /**
   * Each id in the body is looked for in this organization first: another
   * tenant's partner, location or variant is refused as unknown (ADR-003).
   */
  private async assertOwnRecords(
    tx: Tx,
    organizationId: string,
    ids: {
      outputVariantId?: string;
      locationId?: string;
      partnerId?: string | null;
    },
  ): Promise<void> {
    await assertOwnIds(
      tx,
      productVariants,
      organizationId,
      [ids.outputVariantId],
      t({
        id: 'production.unknownVariant',
        defaultMessage:
          'That item is not in this organization. Choose one from the list.',
      }),
    );
    await assertOwnIds(
      tx,
      locations,
      organizationId,
      [ids.locationId],
      t({
        id: 'production.unknownLocation',
        defaultMessage:
          'That location is not in this organization. Choose one from the list.',
      }),
    );
    await assertOwnIds(
      tx,
      partners,
      organizationId,
      [ids.partnerId],
      t({
        id: 'production.unknownPartner',
        defaultMessage:
          'That partner is not in this organization. Choose one from the list.',
      }),
    );
  }

  /**
   * A BOM for a different variant would issue the wrong components and credit
   * the wrong stock row, and nothing downstream would notice — the run would
   * simply be wrong.
   */
  private async assertBomMatches(
    tx: Tx,
    organizationId: string,
    bomId: string,
    outputVariantId: string,
  ): Promise<void> {
    const [bom] = await tx
      .select()
      .from(boms)
      .where(and(eq(boms.organizationId, organizationId), eq(boms.id, bomId)));

    if (!bom)
      throw new BadRequestException(
        t({
          id: 'production.bomidDoesExist',
          defaultMessage: 'That recipe no longer exists. Choose another one.',
        }),
      );

    if (bom.outputVariantId !== outputVariantId) {
      throw new BadRequestException(
        t({
          id: 'production.bomMakesDifferentVariant',
          defaultMessage: 'That BOM makes a different variant than this run',
        }),
      );
    }
  }
}

/**
 * A run a list's search finds (ADR-056; #783): by its reference, or by its
 * item, its code or a name in any language, as itemMatches finds an item
 * everywhere. The items are found once, as an array, and the run matched
 * by its item's id, since an `in` inside an OR is a hashed subplan no
 * index serves (database.md).
 */
function runMatches(terms: SearchTerms, organizationId: string): SQL {
  return or(
    codeMatches(productionOrders.reference, terms),
    sql`${productionOrders.outputVariantId} = any(array(
      select ${productVariants.id}
      from ${productVariants}
      join ${products}
        on ${products.id} = ${productVariants.productId}
       and ${products.organizationId} = ${organizationId}
      where ${productVariants.organizationId} = ${organizationId}
        and ${itemMatches(terms, organizationId)}
    ))`,
  )!;
}
