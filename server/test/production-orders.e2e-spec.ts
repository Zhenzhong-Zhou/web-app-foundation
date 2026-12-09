import type { INestApplication } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  bomLines,
  boms,
  lots,
  notifications,
  productionOrderLines,
  productionOrders,
  stockLevels,
  stockMovements,
} from '../src/database/schema';
import { calendarDay } from '../src/i18n/translate';
import { productLockKey } from '../src/modules/stock/availability';
import {
  addViewer,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  createVariant,
  registerOrganization,
} from './utils/fixtures';
import { authedAgent } from './utils/request';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';
import { inDays } from './utils/time-zones';

interface RunResponse {
  id: string;
  status: 'draft' | 'released' | 'completed' | 'cancelled';
  quantityPlanned: string;
  quantityProduced: string;
  reference: string | null;
  licenceNumber: string | null;
}

interface RunDetailResponse extends RunResponse {
  lines: {
    id: string;
    componentVariantId: string;
    quantityPlanned: string;
    quantityConsumed: string;
    supplyType: 'stocked' | 'external';
    sourceLocationId: string | null;
  }[];
  outputLots: string[];
}

interface CreatedRun {
  productionOrder: RunResponse;
}

interface CloseResponse {
  variances: { lineId: string; variance: number }[];
  outputVariance: {
    quantityPlanned: string;
    quantityProduced: string;
    variance: number;
  } | null;
}

interface CancelResponse {
  strandedLines: { id: string }[];
}

interface CreatedBom {
  bom: { id: string };
}

interface RunPage {
  entries: RunResponse[];
  nextCursor: string | null;
}

/**
 * Making one variant out of others (ADR-030, ADR-032).
 *
 * The interesting assertions are about the ledger rather than the rows: that
 * release moves material without consuming it, that output can happen twice,
 * that consuming over plan tops up instead of failing, and that cancelling
 * leaves issued material exactly where it is.
 */
describe('Production orders (e2e)', () => {
  let app: INestApplication;
  let db: Database;

  beforeAll(async () => {
    app = await createE2eApp();
    db = app.get<Database>(UNSAFE_GLOBAL_DB);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  type Org = Awaited<ReturnType<typeof registerOrganization>>;

  async function makeVariant(
    org: Org,
    sku: string,
    type: 'good' | 'material' | 'packaging' = 'good',
    tracksLots = false,
  ) {
    return createVariant(org.agent, {
      type,
      name: sku,
      variant: { sku, unitOfMeasure: 'each', tracksLots },
    });
  }

  async function makeLocation(org: Org, name: string, parentId?: string) {
    return createLocation(org.agent, {
      name,
      code: name,
      type: parentId ? 'bin' : 'site',
      parentId,
    });
  }

  /**
   * One finished good made from a blend and a bottle the co-packer supplies,
   * with 10000 of the blend on a shelf. Enough to exercise both supply types.
   */
  async function scenario(org: Org) {
    const site = await makeLocation(org, 'SITE');
    const [shelf, wip] = await Promise.all([
      makeLocation(org, 'SHELF', site),
      makeLocation(org, 'WIP', site),
    ]);

    const [output, blend, bottle] = await Promise.all([
      makeVariant(org, 'D3-60CT', 'good', true),
      makeVariant(org, 'BLEND-D3', 'material'),
      makeVariant(org, 'BOTTLE', 'packaging'),
    ]);

    const bomRes = await org.agent
      .post('/v1/boms')
      .send({
        outputVariantId: output,
        outputQuantity: '1000',
        lines: [
          { componentVariantId: blend, quantity: '2400' },
          {
            componentVariantId: bottle,
            quantity: '1000',
            supplyType: 'external',
          },
        ],
      })
      .expect(201);

    const bomId = body<CreatedBom>(bomRes).bom.id;
    await org.agent.post(`/v1/boms/${bomId}/promote`).expect(204);

    await org.agent
      .post('/v1/stock/movements')
      .send({
        variantId: blend,
        toLocationId: shelf,
        quantity: '10000',
        reason: 'receipt',
      })
      .expect(201);

    return { site, shelf, wip, output, blend, bottle, bomId };
  }

  async function createRun(
    org: Org,
    fields: Record<string, unknown>,
  ): Promise<RunResponse> {
    const res = await org.agent
      .post('/v1/production-orders')
      .send(fields)
      .expect(201);

    return body<CreatedRun>(res).productionOrder;
  }

  async function onHand(variantId: string, locationId: string) {
    const [level] = await db
      .select()
      .from(stockLevels)
      .where(
        and(
          eq(stockLevels.variantId, variantId),
          eq(stockLevels.locationId, locationId),
        ),
      );

    return level?.quantity ?? '0.0000';
  }

  describe('creation', () => {
    it('creates a draft', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      expect(run.status).toBe('draft');
      expect(run.quantityProduced).toBe('0.0000');
    });

    it('refuses a BOM that makes a different variant', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const other = await makeVariant(alpha, 'OTHER');

      await alpha.agent
        .post('/v1/production-orders')
        .send({
          outputVariantId: other,
          bomId: s.bomId,
          locationId: s.wip,
          quantityPlanned: '500',
        })
        .expect(400);
    });

    // The DTO accepted a reference while create() never wrote it, and only a
    // browser test noticed. Pinned here, where it belongs.
    it('keeps the reference a run is planned with', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
        reference: 'RUN-0042',
      });

      expect(run.reference).toBe('RUN-0042');
    });
  });

  /**
   * What a run would use, shown before it is planned (ADR-085): scaled by
   * the expression release issues by, so the two never differ.
   */
  describe('preview', () => {
    const previewOf = (org: Org, bomId: string, quantityPlanned: string) =>
      org.agent
        .get('/v1/production-orders/preview')
        .query({ bomId, quantityPlanned });

    it('shows what release then issues, to the fourth place', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      // A third of a batch, so both round: 2400 × 0.3333333 is 799.99992.
      const quantityPlanned = '333.3333';

      const { lines } = body<{
        lines: {
          componentVariantId: string;
          sku: string;
          supplyType: string;
          quantity: string;
        }[];
      }>(await previewOf(alpha, s.bomId, quantityPlanned).expect(200));

      expect(
        lines.map((line) => [line.sku, line.supplyType, line.quantity]),
      ).toEqual([
        ['BLEND-D3', 'stocked', '799.9999'],
        ['BOTTLE', 'external', '333.3333'],
      ]);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned,
      });
      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);
      const detail = body<RunDetailResponse>(
        await alpha.agent.get(`/v1/production-orders/${run.id}`).expect(200),
      );

      expect(
        Object.fromEntries(
          detail.lines.map((line) => [
            line.componentVariantId,
            line.quantityPlanned,
          ]),
        ),
      ).toEqual(
        Object.fromEntries(
          lines.map((line) => [line.componentVariantId, line.quantity]),
        ),
      );
    });

    it('refuses what planning refuses, and another organization’s recipe', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await scenario(alpha);
      const theirs = await scenario(beta);

      await previewOf(alpha, s.bomId, '0').expect(400);
      await previewOf(alpha, s.bomId, '1,000').expect(400);
      await previewOf(alpha, theirs.bomId, '500').expect(404);
    });

    it('is planning’s to ask', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const viewer = await addViewer(app, alpha, 'viewer@alpha.example.com');

      await viewer
        .get('/v1/production-orders/preview')
        .query({ bomId: s.bomId, quantityPlanned: '500' })
        .expect(403);
    });
  });

  describe('release', () => {
    it('scales the recipe, issues stocked lines, and consumes nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      const res = await alpha.agent
        .get(`/v1/production-orders/${run.id}`)
        .expect(200);
      const detail = body<RunDetailResponse>(res);

      expect(detail.status).toBe('released');

      // Half the batch, so half the recipe: 2400 * (500 / 1000).
      const blendLine = detail.lines.find(
        (line) => line.componentVariantId === s.blend,
      )!;
      expect(blendLine.quantityPlanned).toBe('1200.0000');
      expect(blendLine.sourceLocationId).toBe(s.shelf);

      // External lines are recorded but have no source and move nothing.
      const bottleLine = detail.lines.find(
        (line) => line.componentVariantId === s.bottle,
      )!;
      expect(bottleLine.supplyType).toBe('external');
      expect(bottleLine.sourceLocationId).toBeNull();

      // Issued, not consumed: the material moved, the total did not drop.
      expect(await onHand(s.blend, s.shelf)).toBe('8800.0000');
      expect(await onHand(s.blend, s.wip)).toBe('1200.0000');

      const consumption = await db
        .select()
        .from(stockMovements)
        .where(eq(stockMovements.reason, 'consumption'));
      expect(consumption).toHaveLength(0);
    });

    it('honours a per-line source override', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const coldRoom = await makeLocation(alpha, 'COLD', s.site);

      await alpha.agent
        .post('/v1/stock/movements')
        .send({
          variantId: s.blend,
          toLocationId: coldRoom,
          quantity: '5000',
          reason: 'receipt',
        })
        .expect(201);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({
          sourceLocationId: s.shelf,
          overrides: [
            { componentVariantId: s.blend, sourceLocationId: coldRoom },
          ],
        })
        .expect(200);

      expect(await onHand(s.blend, s.shelf)).toBe('10000.0000');
      expect(await onHand(s.blend, coldRoom)).toBe('3800.0000');
    });

    it('refuses to release a run with no BOM', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(409);
    });

    it('refuses to release twice', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(409);
    });

    it('refuses to edit a released run', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      await alpha.agent
        .patch(`/v1/production-orders/${run.id}`)
        .send({ quantityPlanned: '600' })
        .expect(409);
    });

    /**
     * The batch keeps the number it was made under. Correcting the licence
     * row afterwards changes the registry, not the history (ADR-040).
     */
    it('snapshots the licence at release', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const licence = body<{ licence: { id: string } }>(
        await alpha.agent
          .post('/v1/product-licences')
          .send({ number: '80012344', authority: 'Health Canada' })
          .expect(201),
      ).licence;

      await alpha.agent
        .patch(`/v1/boms/${s.bomId}`)
        .send({ licenceId: licence.id })
        .expect(204);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      await alpha.agent
        .patch(`/v1/product-licences/${licence.id}`)
        .send({ number: '80012345' })
        .expect(204);

      const detail = body<RunResponse>(
        await alpha.agent.get(`/v1/production-orders/${run.id}`).expect(200),
      );

      expect(detail.licenceNumber).toBe('80012344');
    });
  });

  /**
   * A lot-tracked component leaves the shelf earliest expiry first, one
   * transfer per lot, and close consumes the lots the run was given
   * (ADR-039). Without this a recipe containing any lot-tracked stocked
   * component could not be released at all.
   */
  describe('lot-tracked components', () => {
    interface IssuePlan {
      lines: {
        componentVariantId: string;
        quantity: string;
        tracksLots: boolean;
        lots: {
          code: string;
          take: string;
          taken: boolean;
          expired: boolean;
        }[];
        shortBy: string | null;
        expired: string;
      }[];
    }

    interface ComponentLotsDetail extends RunDetailResponse {
      componentLots: {
        componentVariantId: string;
        code: string;
        issued: string;
        consumed: string;
      }[];
    }

    /**
     * A tracked blend in three lots on the shelf: one expiring soon, one
     * later, one that never expires. 2400 per 1000 made, so a run of 1000
     * needs 2400 — more than the earliest lot holds.
     */
    async function trackedScenario(org: Org) {
      const site = await makeLocation(org, 'SITE');
      const [shelf, wip] = await Promise.all([
        makeLocation(org, 'SHELF', site),
        makeLocation(org, 'WIP', site),
      ]);

      const [output, blend] = await Promise.all([
        makeVariant(org, 'FOCUS-60CT', 'good', true),
        makeVariant(org, 'BLEND-T', 'material', true),
      ]);

      const bomRes = await org.agent
        .post('/v1/boms')
        .send({
          outputVariantId: output,
          outputQuantity: '1000',
          lines: [{ componentVariantId: blend, quantity: '2400' }],
        })
        .expect(201);

      const bomId = body<CreatedBom>(bomRes).bom.id;
      await org.agent.post(`/v1/boms/${bomId}/promote`).expect(204);

      for (const [code, quantity, expiresAt] of [
        ['LATE', '1500', inDays(180)],
        ['EARLY', '1500', inDays(30)],
        ['NEVER', '5000', undefined],
      ] as const) {
        await org.agent
          .post('/v1/stock/movements')
          .send({
            variantId: blend,
            toLocationId: shelf,
            quantity,
            reason: 'receipt',
            lot: { code, expiresAt },
          })
          .expect(201);
      }

      const run = await createRun(org, {
        outputVariantId: output,
        bomId,
        locationId: wip,
        quantityPlanned: '1000',
      });

      return { shelf, wip, output, blend, bomId, run };
    }

    /** Quantity per lot code of one variant at one location. */
    async function byLot(variantId: string, locationId: string) {
      const rows = await db
        .select({ code: lots.code, quantity: stockLevels.quantity })
        .from(stockLevels)
        .innerJoin(lots, eq(lots.id, stockLevels.lotId))
        .where(
          and(
            eq(stockLevels.variantId, variantId),
            eq(stockLevels.locationId, locationId),
          ),
        );

      return Object.fromEntries(rows.map((row) => [row.code, row.quantity]));
    }

    async function lotIdOf(code: string) {
      const [lot] = await db.select().from(lots).where(eq(lots.code, code));
      return lot.id;
    }

    it('issues earliest expiry first, splitting across lots', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      // EARLY is emptied, LATE covers the rest, NEVER is untouched.
      expect(await byLot(s.blend, s.wip)).toEqual({
        EARLY: '1500.0000',
        LATE: '900.0000',
      });
      expect(await byLot(s.blend, s.shelf)).toEqual({
        EARLY: '0.0000',
        LATE: '600.0000',
        NEVER: '5000.0000',
      });

      // One transfer per lot, so the ledger names each one.
      const transfers = await db
        .select()
        .from(stockMovements)
        .where(
          and(
            eq(stockMovements.referenceId, s.run.id),
            eq(stockMovements.reason, 'transfer'),
          ),
        );
      expect(transfers).toHaveLength(2);
    });

    it('previews the same pick without moving anything', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      const plan = body<IssuePlan>(
        await alpha.agent
          .get(
            `/v1/production-orders/${s.run.id}/issue-plan?sourceLocationId=${s.shelf}`,
          )
          .expect(200),
      );

      const [line] = plan.lines;
      expect(line.quantity).toBe('2400.0000');
      expect(line.shortBy).toBeNull();
      expect(
        line.lots.filter((lot) => lot.taken).map((lot) => [lot.code, lot.take]),
      ).toEqual([
        ['EARLY', '1500.0000'],
        ['LATE', '900.0000'],
      ]);

      expect(await byLot(s.blend, s.wip)).toEqual({});
    });

    it('takes hand-picked lots instead of the default', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/release`)
        .send({
          sourceLocationId: s.shelf,
          lots: [
            {
              componentVariantId: s.blend,
              lots: [{ lotId: await lotIdOf('NEVER'), quantity: '2400' }],
            },
          ],
        })
        .expect(200);

      expect(await byLot(s.blend, s.wip)).toEqual({ NEVER: '2400.0000' });
    });

    it('refuses hand-picked lots that do not add up', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      const res = await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/release`)
        .send({
          sourceLocationId: s.shelf,
          lots: [
            {
              componentVariantId: s.blend,
              lots: [{ lotId: await lotIdOf('NEVER'), quantity: '100' }],
            },
          ],
        })
        .expect(400);

      // Both as the page writes them (ADR-090's review, S4a).
      expect((res.body as { message: string }).message).toBe(
        'The lots chosen for BLEND-T add up to 100, but 2400 is needed',
      );
      expect(await byLot(s.blend, s.wip)).toEqual({});
    });

    it('refuses a release the lots cannot cover, naming the component and how short as the page writes them', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      // 5000 needs 12000; the shelf holds 8000.
      const big = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '5000',
      });

      const res = await alpha.agent
        .post(`/v1/production-orders/${big.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(409);

      // 12000 and 4000, not 12000.0000 and 4000.0000 (#160, #798).
      expect((res.body as { message: string }).message).toBe(
        'Not enough BLEND-T in lots at that location: 12000 needed, 4000 short.',
      );
      expect(await byLot(s.blend, s.wip)).toEqual({});
    });

    it('consumes the lots the run was given, and shows them', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({})
        .expect(200);

      expect(await byLot(s.blend, s.wip)).toEqual({
        EARLY: '0.0000',
        LATE: '0.0000',
      });

      const detail = body<ComponentLotsDetail>(
        await alpha.agent.get(`/v1/production-orders/${s.run.id}`).expect(200),
      );

      // The recall question: which lots went into this run.
      expect(
        detail.componentLots.map((lot) => [lot.code, lot.issued, lot.consumed]),
      ).toEqual([
        ['EARLY', '1500.0000', '1500.0000'],
        ['LATE', '900.0000', '900.0000'],
      ]);
    });

    /**
     * The single-site case: stored and blended in the same room. Nothing
     * moves, because a transfer to its own location is a ledger row for an
     * event that did not happen — and close consumes straight off the shelf.
     */
    it('issues nothing when the source is the run location, and still consumes', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      const inPlace = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.shelf,
        quantityPlanned: '1000',
      });

      await alpha.agent
        .post(`/v1/production-orders/${inPlace.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      const transfers = await db
        .select()
        .from(stockMovements)
        .where(
          and(
            eq(stockMovements.referenceId, inPlace.id),
            eq(stockMovements.reason, 'transfer'),
          ),
        );
      expect(transfers).toHaveLength(0);

      await alpha.agent
        .post(`/v1/production-orders/${inPlace.id}/close`)
        .send({})
        .expect(200);

      // 2400 consumed earliest expiry first, straight from the shelf.
      expect(await byLot(s.blend, s.shelf)).toEqual({
        EARLY: '0.0000',
        LATE: '600.0000',
        NEVER: '5000.0000',
      });
    });

    it('refuses lots chosen for a component already where the run is made, and releases nothing (#777)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      const inPlace = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.shelf,
        quantityPlanned: '1000',
      });

      const refused = await alpha.agent
        .post(`/v1/production-orders/${inPlace.id}/release`)
        .send({
          sourceLocationId: s.shelf,
          lots: [
            {
              componentVariantId: s.blend,
              lots: [{ lotId: await lotIdOf('NEVER'), quantity: '2400' }],
            },
          ],
        })
        .expect(400);

      expect(body<{ message: string }>(refused).message).toBe(
        said('en', 'production.lotsAlreadyWhereMade', { sku: 'BLEND-T' }),
      );

      const detail = await alpha.agent
        .get(`/v1/production-orders/${inPlace.id}`)
        .expect(200);
      expect(body<RunDetailResponse>(detail).status).toBe('draft');
    });

    it('tops up over plan from the next lot to expire', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      const detail = body<RunDetailResponse>(
        await alpha.agent.get(`/v1/production-orders/${s.run.id}`).expect(200),
      );

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({
          lines: [{ lineId: detail.lines[0].id, quantityConsumed: '2500' }],
        })
        .expect(200);

      // 100 more came from LATE, the next to expire, not from NEVER.
      expect(await byLot(s.blend, s.shelf)).toEqual({
        EARLY: '0.0000',
        LATE: '500.0000',
        NEVER: '5000.0000',
      });
      expect(await byLot(s.blend, s.wip)).toEqual({
        EARLY: '0.0000',
        LATE: '0.0000',
      });
    });

    /** Closes a one-line run at this consumption, expecting this status. */
    async function closeAt(
      org: Org,
      runId: string,
      quantityConsumed: string,
      status: number,
    ) {
      const detail = body<RunDetailResponse>(
        await org.agent.get(`/v1/production-orders/${runId}`).expect(200),
      );
      await org.agent
        .post(`/v1/production-orders/${runId}/close`)
        .send({ lines: [{ lineId: detail.lines[0].id, quantityConsumed }] })
        .expect(status);
    }

    // #28: a top-up continues the lots release was given, picked by hand
    // here, before opening the next to expire.
    it('tops up first from the lots picked at release', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/release`)
        .send({
          sourceLocationId: s.shelf,
          lots: [
            {
              componentVariantId: s.blend,
              lots: [{ lotId: await lotIdOf('NEVER'), quantity: '2400' }],
            },
          ],
        })
        .expect(200);

      await closeAt(alpha, s.run.id, '2500', 200);

      // The 100 more came from NEVER, not from EARLY, the next to expire.
      expect(await byLot(s.blend, s.shelf)).toEqual({
        EARLY: '1500.0000',
        LATE: '1500.0000',
        NEVER: '2500.0000',
      });
    });

    // #28: a top-up takes from the shelf, so it obeys release's rule
    // (ADR-045): only what no confirmed sale holds.
    it('refuses a top-up of stock a confirmed sale holds', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      // A customer confirms all but 50 of the blend there is.
      const partnerId = await createPartner(alpha.agent, { name: 'Bulk' });
      const sale = body<{ order: { id: string } }>(
        await alpha.agent
          .post('/v1/orders')
          .send({
            partnerId,
            direction: 'sale',
            lines: [
              {
                variantId: s.blend,
                quantityOrdered: '7950',
                unitPrice: '1',
                currency: 'CAD',
              },
            ],
          })
          .expect(201),
      ).order;
      await alpha.agent
        .patch(`/v1/orders/${sale.id}`)
        .send({ status: 'confirmed' })
        .expect(204);

      await closeAt(alpha, s.run.id, '2500', 409);

      // Nothing moved: the shelf is as release left it.
      expect(await byLot(s.blend, s.shelf)).toEqual({
        EARLY: '0.0000',
        LATE: '600.0000',
        NEVER: '5000.0000',
      });
    });

    /**
     * Expired lots (ADR-097): release and a top-up take none, by usable
     * stock's own test, nor by hand; a close of what the run was issued
     * still consumes it (A2); a run made where its components sit is
     * picked at its close, and takes none there either (S1a).
     */
    async function receiveLot(
      org: Org,
      variantId: string,
      locationId: string,
      code: string,
      quantity: string,
      expiresAt: string,
    ) {
      await org.agent
        .post('/v1/stock/movements')
        .send({
          variantId,
          toLocationId: locationId,
          quantity,
          reason: 'receipt',
          lot: { code, expiresAt },
        })
        .expect(201);
    }

    /** A lot's day moved, as the calendar moves it past. */
    async function expireLot(code: string) {
      await db
        .update(lots)
        .set({ expiry: 'date', expiresAt: inDays(-1) })
        .where(eq(lots.code, code));
    }

    async function issuePlanOf(org: Org, runId: string, sourceId: string) {
      return body<IssuePlan>(
        await org.agent
          .get(
            `/v1/production-orders/${runId}/issue-plan?sourceLocationId=${sourceId}`,
          )
          .expect(200),
      ).lines[0];
    }

    it('issues no expired lot, the preview listing it last and taking nothing (R1)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);
      await receiveLot(alpha, s.blend, s.shelf, 'GONE', '1000', inDays(-10));

      const line = await issuePlanOf(alpha, s.run.id, s.shelf);
      expect(line.shortBy).toBeNull();
      expect(
        line.lots.map((lot) => [lot.code, lot.taken, lot.expired]),
      ).toEqual([
        ['EARLY', true, false],
        ['LATE', true, false],
        ['NEVER', false, false],
        ['GONE', false, true],
      ]);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      expect(await byLot(s.blend, s.wip)).toEqual({
        EARLY: '1500.0000',
        LATE: '900.0000',
      });
      expect((await byLot(s.blend, s.shelf)).GONE).toBe('1000.0000');
    });

    it('refuses an expired lot chosen by hand at release, naming it, and moves nothing (1a)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);
      await receiveLot(alpha, s.blend, s.shelf, 'GONE', '1000', inDays(-10));

      const refused = await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/release`)
        .send({
          sourceLocationId: s.shelf,
          lots: [
            {
              componentVariantId: s.blend,
              lots: [
                { lotId: await lotIdOf('GONE'), quantity: '1000' },
                { lotId: await lotIdOf('NEVER'), quantity: '1400' },
              ],
            },
          ],
        })
        .expect(409);

      expect(body<{ message: string }>(refused).message).toBe(
        said('en', 'stock.lots.chosenExpired', { code: 'GONE' }),
      );
      expect(await byLot(s.blend, s.wip)).toEqual({});
    });

    it('refuses a release too little can cover, saying how many there have expired', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);
      await receiveLot(alpha, s.blend, s.shelf, 'GONE', '1000', inDays(-10));

      // 5000 needs 12000; the shelf holds 8000 good and 1000 expired.
      const big = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '5000',
      });

      const refused = await alpha.agent
        .post(`/v1/production-orders/${big.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(409);

      expect(body<{ message: string }>(refused).message).toBe(
        said('en', 'stock.lots.runShortExpired', {
          usable: '8000',
          sku: 'BLEND-T',
          expired: '1000',
        }),
      );
      expect(await byLot(s.blend, s.wip)).toEqual({});
    });

    // S4: a top-up has no lots chosen by hand; its automatic pick passes
    // over a lot expired since release, even one release issued.
    it('tops up over plan past a lot expired since release, even one the run was issued', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);
      await expireLot('LATE');

      await closeAt(alpha, s.run.id, '2500', 200);

      // The 100 more came from NEVER, not from LATE, release's own lot.
      expect(await byLot(s.blend, s.shelf)).toEqual({
        EARLY: '0.0000',
        LATE: '600.0000',
        NEVER: '4900.0000',
      });
    });

    // ADR-090's review (S4a): its quantities as the page writes them.
    it('refuses a close short of what the run was issued, saying both as the page writes them', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);
      // 500 of what release issued taken back to the shelf.
      await alpha.agent
        .post('/v1/stock/movements')
        .send({
          variantId: s.blend,
          lotId: await lotIdOf('EARLY'),
          fromLocationId: s.wip,
          toLocationId: s.shelf,
          quantity: '500',
          reason: 'transfer',
        })
        .expect(201);

      const refused = await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({})
        .expect(409);

      expect(body<{ message: string }>(refused).message).toBe(
        'Not enough BLEND-T was issued to this run to consume 2400: 500 short. Move the missing units to the run’s location first.',
      );
    });

    it('still consumes at close a lot the run was issued and that has expired since (A2)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);
      await expireLot('EARLY');

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({})
        .expect(200);

      expect(await byLot(s.blend, s.wip)).toEqual({
        EARLY: '0.0000',
        LATE: '0.0000',
      });
    });

    it('takes no expired lot at the close of a run made where its components sit (S1a)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);
      await receiveLot(alpha, s.blend, s.shelf, 'GONE', '1000', inDays(-10));

      const inPlace = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.shelf,
        quantityPlanned: '1000',
      });
      await alpha.agent
        .post(`/v1/production-orders/${inPlace.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);
      await alpha.agent
        .post(`/v1/production-orders/${inPlace.id}/close`)
        .send({})
        .expect(200);

      // 2400 earliest expiry first, GONE, the earliest, left out.
      expect(await byLot(s.blend, s.shelf)).toEqual({
        GONE: '1000.0000',
        EARLY: '0.0000',
        LATE: '600.0000',
        NEVER: '5000.0000',
      });
    });

    it('says the shortfall of a run made where its components sit before release, and refuses its close, saying how many have expired (S1a)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);
      const inPlace = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.shelf,
        quantityPlanned: '1000',
      });
      await expireLot('LATE');
      await expireLot('NEVER');

      // 2400 needed, 1500 good: said before production starts.
      const line = await issuePlanOf(alpha, inPlace.id, s.shelf);
      expect(line.shortBy).toBe('900.0000');

      await alpha.agent
        .post(`/v1/production-orders/${inPlace.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);
      const refused = await alpha.agent
        .post(`/v1/production-orders/${inPlace.id}/close`)
        .send({})
        .expect(409);
      const detail = body<RunDetailResponse>(
        await alpha.agent
          .get(`/v1/production-orders/${inPlace.id}`)
          .expect(200),
      );

      expect(body<{ message: string }>(refused).message).toBe(
        said('en', 'stock.lots.runShortExpired', {
          usable: '1500',
          sku: 'BLEND-T',
          expired: '6500',
        }),
      );
      expect(detail.status).toBe('released');
      expect(await byLot(s.blend, s.shelf)).toEqual({
        EARLY: '1500.0000',
        LATE: '1500.0000',
        NEVER: '5000.0000',
      });
    });

    // S16: the count the dialog says beside the shortfall, as Ship says it.
    it('gives how much at the source has expired, beside a good lot and where the run is made (R3, S16)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await trackedScenario(alpha);
      const inPlace = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.shelf,
        quantityPlanned: '1000',
      });

      // None, written as the plan's other quantities and Ship from's read
      // write it (S19).
      expect((await issuePlanOf(alpha, s.run.id, s.shelf)).expired).toBe(
        '0.0000',
      );

      // Beside the good lots, which cover the 2400 needed.
      await receiveLot(alpha, s.blend, s.shelf, 'GONE', '1000', inDays(-10));
      const beside = await issuePlanOf(alpha, s.run.id, s.shelf);
      expect([beside.shortBy, beside.expired]).toEqual([null, '1000.0000']);

      // Where the run is made, 1500 good of the 2400 needed.
      await expireLot('LATE');
      await expireLot('NEVER');
      const here = await issuePlanOf(alpha, inPlace.id, s.shelf);
      expect([here.shortBy, here.expired]).toEqual(['900.0000', '7500.0000']);
    });

    /**
     * A new batch's day (ADR-032 amended, #331, #442's first point): no
     * later than the earliest lot it is made from, by one helper that
     * gives the run's detail its field and refuses Record output.
     */
    describe('a new batch’s expiry', () => {
      interface OutputExpiry {
        expiresBy: string;
        code: string;
        expiredAsMade: boolean;
      }

      async function outputExpiryOf(org: Org, runId: string) {
        return body<{ outputExpiry: OutputExpiry | null }>(
          await org.agent.get(`/v1/production-orders/${runId}`).expect(200),
        ).outputExpiry;
      }

      function output(org: Org, runId: string, lot: Record<string, unknown>) {
        return org.agent
          .post(`/v1/production-orders/${runId}/output`)
          .send({ quantity: '10', lot });
      }

      function refusal(res: { body: unknown }) {
        const { code, message } = body<{ code: string; message: string }>(res);
        return [code, message];
      }

      it('gives the earliest day of the lots release moved, and refuses a later one, naming the lot', async () => {
        const alpha = await registerOrganization(app, 'alpha');
        const s = await trackedScenario(alpha);
        expect(await outputExpiryOf(alpha, s.run.id)).toBeNull();

        await alpha.agent
          .post(`/v1/production-orders/${s.run.id}/release`)
          .send({ sourceLocationId: s.shelf })
          .expect(200);

        // EARLY and LATE moved; EARLY is the earlier.
        expect(await outputExpiryOf(alpha, s.run.id)).toEqual({
          expiresBy: inDays(30),
          lotId: await lotIdOf('EARLY'),
          code: 'EARLY',
          expiredAsMade: false,
        });

        const later = await output(alpha, s.run.id, {
          code: 'B-LATER',
          expiresAt: inDays(31),
        }).expect(400);
        expect(refusal(later)).toEqual([
          'output_expiry_refused',
          said('en', 'production.output.expiryAfterLot', {
            code: 'EARLY',
            day: calendarDay(inDays(30)),
          }),
        ]);

        await output(alpha, s.run.id, {
          code: 'B-SAME',
          expiresAt: inDays(30),
        }).expect(201);
      });

      it('refuses no day where a lot is dated, and allows it where none is (S27a)', async () => {
        const alpha = await registerOrganization(app, 'alpha');
        const s = await trackedScenario(alpha);
        await alpha.agent
          .post(`/v1/production-orders/${s.run.id}/release`)
          .send({ sourceLocationId: s.shelf })
          .expect(200);

        const none = await output(alpha, s.run.id, { code: 'B-1' }).expect(400);
        expect(refusal(none)).toEqual([
          'output_expiry_refused',
          said('en', 'production.output.expiryNeeded', {
            day: calendarDay(inDays(30)),
          }),
        ]);

        // Made from NEVER alone, the batch's day is free.
        const undated = await createRun(alpha, {
          outputVariantId: s.output,
          bomId: s.bomId,
          locationId: s.wip,
          quantityPlanned: '1000',
        });
        await alpha.agent
          .post(`/v1/production-orders/${undated.id}/release`)
          .send({
            sourceLocationId: s.shelf,
            lots: [
              {
                componentVariantId: s.blend,
                lots: [{ lotId: await lotIdOf('NEVER'), quantity: '2400' }],
              },
            ],
          })
          .expect(200);
        expect(await outputExpiryOf(alpha, undated.id)).toBeNull();
        await output(alpha, undated.id, { code: 'B-2' }).expect(201);
      });

      it('takes, for a run made where its components sit, the first lot its close would take (S26a)', async () => {
        const alpha = await registerOrganization(app, 'alpha');
        const s = await trackedScenario(alpha);
        const inPlace = await createRun(alpha, {
          outputVariantId: s.output,
          bomId: s.bomId,
          locationId: s.shelf,
          quantityPlanned: '1000',
        });
        await alpha.agent
          .post(`/v1/production-orders/${inPlace.id}/release`)
          .send({ sourceLocationId: s.shelf })
          .expect(200);

        expect(await outputExpiryOf(alpha, inPlace.id)).toMatchObject({
          expiresBy: inDays(30),
          code: 'EARLY',
        });

        // Expired, EARLY is never picked (S1a), so LATE is the first.
        await expireLot('EARLY');
        expect(await outputExpiryOf(alpha, inPlace.id)).toMatchObject({
          expiresBy: inDays(180),
          code: 'LATE',
          expiredAsMade: false,
        });
        await output(alpha, inPlace.id, {
          code: 'B-LATER',
          expiresAt: inDays(181),
        }).expect(400);
        await output(alpha, inPlace.id, {
          code: 'B-1',
          expiresAt: inDays(180),
        }).expect(201);
      });

      it('takes the day of an issued lot expired since, on or before it, and refuses a later one (S28a)', async () => {
        const alpha = await registerOrganization(app, 'alpha');
        const s = await trackedScenario(alpha);
        await alpha.agent
          .post(`/v1/production-orders/${s.run.id}/release`)
          .send({ sourceLocationId: s.shelf })
          .expect(200);
        await expireLot('EARLY');

        expect(await outputExpiryOf(alpha, s.run.id)).toMatchObject({
          expiresBy: inDays(-1),
          code: 'EARLY',
          expiredAsMade: true,
        });

        await output(alpha, s.run.id, {
          code: 'B-TODAY',
          expiresAt: inDays(0),
        }).expect(400);
        await output(alpha, s.run.id, {
          code: 'B-SAME',
          expiresAt: inDays(-1),
        }).expect(201);
        await output(alpha, s.run.id, {
          code: 'B-EARLIER',
          expiresAt: inDays(-3),
        }).expect(201);
      });

      it('does not call a batch expired as made on its lot’s last day, and takes that day', async () => {
        const alpha = await registerOrganization(app, 'alpha');
        const s = await trackedScenario(alpha);
        await alpha.agent
          .post(`/v1/production-orders/${s.run.id}/release`)
          .send({ sourceLocationId: s.shelf })
          .expect(200);
        // EARLY's last day is today: still usable today (A1, ADR-052).
        await db
          .update(lots)
          .set({ expiry: 'date', expiresAt: inDays(0) })
          .where(eq(lots.code, 'EARLY'));

        expect(await outputExpiryOf(alpha, s.run.id)).toMatchObject({
          expiresBy: inDays(0),
          code: 'EARLY',
          expiredAsMade: false,
        });

        await output(alpha, s.run.id, {
          code: 'B-TOMORROW',
          expiresAt: inDays(1),
        }).expect(400);
        await output(alpha, s.run.id, {
          code: 'B-TODAY',
          expiresAt: inDays(0),
        }).expect(201);
      });

      it('refuses today or before otherwise, with or without a dated lot', async () => {
        const alpha = await registerOrganization(app, 'alpha');
        const s = await trackedScenario(alpha);
        await alpha.agent
          .post(`/v1/production-orders/${s.run.id}/release`)
          .send({ sourceLocationId: s.shelf })
          .expect(200);

        for (const day of [inDays(0), inDays(-5)]) {
          const past = await output(alpha, s.run.id, {
            code: 'B-PAST',
            expiresAt: day,
          }).expect(400);
          expect(refusal(past)).toEqual([
            'output_expiry_refused',
            said('en', 'production.output.expiryPast'),
          ]);
        }

        const undated = await createRun(alpha, {
          outputVariantId: s.output,
          bomId: s.bomId,
          locationId: s.wip,
          quantityPlanned: '100',
        });
        await alpha.agent
          .post(`/v1/production-orders/${undated.id}/release`)
          .send({
            sourceLocationId: s.shelf,
            lots: [
              {
                componentVariantId: s.blend,
                lots: [{ lotId: await lotIdOf('NEVER'), quantity: '240' }],
              },
            ],
          })
          .expect(200);
        await output(alpha, undated.id, {
          code: 'B-PAST',
          expiresAt: inDays(0),
        }).expect(400);
        await output(alpha, undated.id, {
          code: 'B-NEXT',
          expiresAt: inDays(1),
        }).expect(201);
      });

      it('counts a lot with no day, and one with its day to add, for nothing', async () => {
        const alpha = await registerOrganization(app, 'alpha');
        const s = await trackedScenario(alpha);
        await alpha.agent
          .post('/v1/stock/movements')
          .send({
            variantId: s.blend,
            toLocationId: s.shelf,
            quantity: '1000',
            reason: 'receipt',
            lot: { code: 'TO-ADD', expiry: 'unknown' },
          })
          .expect(201);

        await alpha.agent
          .post(`/v1/production-orders/${s.run.id}/release`)
          .send({
            sourceLocationId: s.shelf,
            lots: [
              {
                componentVariantId: s.blend,
                lots: [
                  { lotId: await lotIdOf('TO-ADD'), quantity: '1000' },
                  { lotId: await lotIdOf('NEVER'), quantity: '1400' },
                ],
              },
            ],
          })
          .expect(200);

        expect(await outputExpiryOf(alpha, s.run.id)).toBeNull();
        await output(alpha, s.run.id, { code: 'B-1' }).expect(201);
      });

      it('leaves a batch joined with its own day, by its id or its code', async () => {
        const alpha = await registerOrganization(app, 'alpha');
        const s = await trackedScenario(alpha);
        await alpha.agent
          .post(`/v1/production-orders/${s.run.id}/release`)
          .send({ sourceLocationId: s.shelf })
          .expect(200);
        await output(alpha, s.run.id, {
          code: 'B-1',
          expiresAt: inDays(20),
        }).expect(201);

        const [made] = body<{ outputLots: string[] }>(
          await alpha.agent.get(`/v1/production-orders/${s.run.id}`),
        ).outputLots;
        await alpha.agent
          .post(`/v1/production-orders/${s.run.id}/output`)
          .send({ quantity: '10', lotId: made })
          .expect(201);
        await output(alpha, s.run.id, { code: 'B-1' }).expect(201);

        const [kept] = await db.select().from(lots).where(eq(lots.id, made));
        expect(kept.expiresAt).toBe(inDays(20));
      });

      it('is not found from another organization', async () => {
        const alpha = await registerOrganization(app, 'alpha');
        const beta = await registerOrganization(app, 'beta');
        const s = await trackedScenario(alpha);
        await alpha.agent
          .post(`/v1/production-orders/${s.run.id}/release`)
          .send({ sourceLocationId: s.shelf })
          .expect(200);

        await beta.agent.get(`/v1/production-orders/${s.run.id}`).expect(404);
        await output(beta, s.run.id, {
          code: 'B-1',
          expiresAt: inDays(30),
        }).expect(404);
      });
    });
  });

  describe('output', () => {
    async function released(alpha: Org) {
      const s = await scenario(alpha);
      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      return { ...s, run };
    }

    /**
     * A batch spanning days. The run stays released through both, because a
     * run finishes when somebody says so rather than when a number is reached
     * (ADR-032).
     */
    it('accumulates across several output events and stays released', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/output`)
        .send({ quantity: '200', lot: { code: 'BATCH-001' } })
        .expect(201);

      const res = await alpha.agent
        .get(`/v1/production-orders/${s.run.id}`)
        .expect(200);
      const lots = body<RunDetailResponse>(res).outputLots;

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/output`)
        .send({ quantity: '280', lotId: lots[0] })
        .expect(201);

      const [run] = await db
        .select()
        .from(productionOrders)
        .where(eq(productionOrders.id, s.run.id));

      expect(run.quantityProduced).toBe('480.0000');
      expect(run.status).toBe('released');
      expect(await onHand(s.output, s.wip)).toBe('480.0000');
    });

    it('offers the run own lots so a second day can join the first', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/output`)
        .send({ quantity: '200', lot: { code: 'BATCH-001' } })
        .expect(201);

      const joined = await alpha.agent
        .get(`/v1/production-orders/${s.run.id}`)
        .expect(200);
      const lots = body<RunDetailResponse>(joined).outputLots;
      expect(lots).toHaveLength(1);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/output`)
        .send({ quantity: '280', lotId: lots[0] })
        .expect(201);

      const after = await alpha.agent
        .get(`/v1/production-orders/${s.run.id}`)
        .expect(200);
      expect(body<RunDetailResponse>(after).outputLots).toHaveLength(1);
    });

    it('creates a second lot when the batch genuinely divides', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/output`)
        .send({ quantity: '200', lot: { code: 'BATCH-001' } })
        .expect(201);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/output`)
        .send({ quantity: '280', lot: { code: 'BATCH-002' } })
        .expect(201);

      const res = await alpha.agent
        .get(`/v1/production-orders/${s.run.id}`)
        .expect(200);
      expect(body<RunDetailResponse>(res).outputLots).toHaveLength(2);
    });

    it('refuses output against a draft', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/output`)
        .send({ quantity: '10', lot: { code: 'X' } })
        .expect(409);
    });
  });

  describe('close', () => {
    async function released(alpha: Org) {
      const s = await scenario(alpha);
      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      const detail = await alpha.agent
        .get(`/v1/production-orders/${run.id}`)
        .expect(200);

      return {
        ...s,
        run,
        lines: body<RunDetailResponse>(detail).lines,
      };
    }

    it('consumes what was planned when a line is left out', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({})
        .expect(200);

      expect(await onHand(s.blend, s.wip)).toBe('0.0000');
      expect(await onHand(s.blend, s.shelf)).toBe('8800.0000');

      const [run] = await db
        .select()
        .from(productionOrders)
        .where(eq(productionOrders.id, s.run.id));
      expect(run.status).toBe('completed');
    });

    /**
     * The case the top-up exists for. 1200 was issued, 1260 was used, and the
     * extra 60 has to come from the shelf in the same transaction or the
     * non-negative check fires on a shortfall that is real rather than a
     * mistake.
     */
    it('tops up from the source when consumption runs over plan', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      const blendLine = s.lines.find(
        (line) => line.componentVariantId === s.blend,
      )!;

      const res = await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({
          lines: [{ lineId: blendLine.id, quantityConsumed: '1260' }],
        })
        .expect(200);

      expect(await onHand(s.blend, s.wip)).toBe('0.0000');
      expect(await onHand(s.blend, s.shelf)).toBe('8740.0000');

      // 5% over plan is under the flag threshold, so nothing is reported.
      // The top-up still happened — that is what the balances above show.
      expect(body<CloseResponse>(res).variances).toHaveLength(0);
    });

    it('records the variance without refusing a large one', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      const blendLine = s.lines.find(
        (line) => line.componentVariantId === s.blend,
      )!;

      const res = await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({
          lines: [{ lineId: blendLine.id, quantityConsumed: '1800' }],
        })
        .expect(200);

      expect(body<CloseResponse>(res).variances[0].variance).toBeCloseTo(
        0.5,
        3,
      );

      const [line] = await db
        .select()
        .from(productionOrderLines)
        .where(eq(productionOrderLines.id, blendLine.id));
      expect(line.quantityConsumed).toBe('1800.0000');
    });

    it('leaves the remainder at the run location when consumption is under plan', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      const blendLine = s.lines.find(
        (line) => line.componentVariantId === s.blend,
      )!;

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({
          lines: [{ lineId: blendLine.id, quantityConsumed: '1150' }],
        })
        .expect(200);

      // 50 still sitting in WIP. Nothing here can know where it went, so a
      // person moves it (ADR-032).
      expect(await onHand(s.blend, s.wip)).toBe('50.0000');
    });

    it('writes no consumption movement for an external line', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({})
        .expect(200);

      const consumption = await db
        .select()
        .from(stockMovements)
        .where(eq(stockMovements.reason, 'consumption'));

      expect(consumption).toHaveLength(1);
      expect(consumption[0].variantId).toBe(s.blend);
    });

    it('refuses a line belonging to another run', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({
          lines: [
            {
              lineId: '00000000-0000-7000-8000-000000000000',
              quantityConsumed: '1',
            },
          ],
        })
        .expect(404);
    });

    it('refuses to close twice', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({})
        .expect(200);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({})
        .expect(409);
    });

    /**
     * The yield is the number the run exists to produce, so it is flagged on
     * the same threshold as the components — including a run that made
     * nothing, which is the case somebody most wants to hear about.
     */
    it('flags output that came out far off plan', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/output`)
        .send({ quantity: '100', lot: { code: 'B1' } })
        .expect(201);

      const res = await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({})
        .expect(200);

      const { outputVariance } = body<CloseResponse>(res);
      expect(outputVariance).toEqual({
        quantityPlanned: '500.0000',
        quantityProduced: '100.0000',
        variance: -0.8,
      });

      const [row] = await db
        .select()
        .from(notifications)
        .where(eq(notifications.type, 'production.variance'));

      // The yield leads the title; components, if any, explain it in the
      // body. Quantities as a person reads them, without padding zeros.
      expect(row.title).toBe('A production run made 100 against a plan of 500');
    });

    it('tells everyone who can close a run about a variance', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      const blendLine = s.lines.find(
        (line) => line.componentVariantId === s.blend,
      )!;

      // 50% over plan, well past the flag threshold.
      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({ lines: [{ lineId: blendLine.id, quantityConsumed: '1800' }] })
        .expect(200);

      const rows = await db
        .select()
        .from(notifications)
        .where(eq(notifications.type, 'production.variance'));

      /**
       * Targeting is by permission: the Owner holds production.complete. By
       * involvement would need created_by to mean "owner", which it means
       * only by accident — it records who typed it in (ADR-036).
       */
      expect(rows).toHaveLength(1);
      expect(rows[0].resourceId).toBe(s.run.id);
      expect(rows[0].organizationId).toBe(alpha.organizationId);
      // The SKU, not a UUID — a bell nobody can read is a bell nobody opens.
      expect(rows[0].body).toContain('BLEND-D3');
    });

    /**
     * Each line off plan, written and joined as the reader's language does:
     * two components consumed half again over plan, read in Chinese, and
     * in French, which writes CODE : 50 %.
     */
    it('lists each line off plan in the reader’s language', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const site = await makeLocation(alpha, 'SITE');
      const [shelf, wip] = await Promise.all([
        makeLocation(alpha, 'SHELF', site),
        makeLocation(alpha, 'WIP', site),
      ]);
      const [output, blend, caps] = await Promise.all([
        makeVariant(alpha, 'D3-60CT', 'good', true),
        makeVariant(alpha, 'BLEND-D3', 'material'),
        makeVariant(alpha, 'CAPS-D3', 'material'),
      ]);
      const bomId = body<CreatedBom>(
        await alpha.agent
          .post('/v1/boms')
          .send({
            outputVariantId: output,
            outputQuantity: '1000',
            lines: [
              { componentVariantId: blend, quantity: '2400' },
              { componentVariantId: caps, quantity: '1000' },
            ],
          })
          .expect(201),
      ).bom.id;
      await alpha.agent.post(`/v1/boms/${bomId}/promote`).expect(204);
      for (const variantId of [blend, caps]) {
        await alpha.agent
          .post('/v1/stock/movements')
          .send({
            variantId,
            toLocationId: shelf,
            quantity: '10000',
            reason: 'receipt',
          })
          .expect(201);
      }
      const run = await createRun(alpha, {
        outputVariantId: output,
        bomId,
        locationId: wip,
        quantityPlanned: '500',
      });
      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: shelf })
        .expect(200);
      const { lines } = body<RunDetailResponse>(
        await alpha.agent.get(`/v1/production-orders/${run.id}`).expect(200),
      );
      const lineOf = (variantId: string) =>
        lines.find((line) => line.componentVariantId === variantId)!.id;

      // The whole yield, so the lines lead; 1200 and 500 planned, 1800 and
      // 750 consumed, each 50% over.
      await alpha.agent
        .post(`/v1/production-orders/${run.id}/output`)
        .send({ quantity: '500', lot: { code: 'B1' } })
        .expect(201);
      await alpha.agent
        .post(`/v1/production-orders/${run.id}/close`)
        .send({
          lines: [
            { lineId: lineOf(blend), quantityConsumed: '1800' },
            { lineId: lineOf(caps), quantityConsumed: '750' },
          ],
        })
        .expect(200);

      for (const language of ['zh-Hans', 'fr-CA'] as const) {
        const [entry] = body<{ entries: { title: string; body: string }[] }>(
          await alpha.agent
            .get('/v1/notifications')
            .set('Accept-Language', language)
            .expect(200),
        ).entries;
        expect(entry.title).toBe(
          said(language, 'notifications.variance.lines', { count: 2 }),
        );
        expect(entry.body).toBe(
          said(language, 'notifications.variance.body', {
            lines: ['BLEND-D3', 'CAPS-D3'].map((sku) =>
              said(language, 'notifications.variance.line', {
                sku,
                percent: 0.5,
              }),
            ),
          }),
        );
      }
    });

    it('says nothing when everything went to plan', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await released(alpha);

      // The whole plan, so the yield is on target too.
      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/output`)
        .send({ quantity: '500', lot: { code: 'B1' } })
        .expect(201);

      await alpha.agent
        .post(`/v1/production-orders/${s.run.id}/close`)
        .send({})
        .expect(200);

      expect(
        await db
          .select()
          .from(notifications)
          .where(eq(notifications.type, 'production.variance')),
      ).toHaveLength(0);
    });
  });

  describe('cancel', () => {
    it('cancels a draft with nothing stranded', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      const res = await alpha.agent
        .post(`/v1/production-orders/${run.id}/cancel`)
        .send({ reason: 'Wrong quantity' })
        .expect(200);

      expect(body<CancelResponse>(res).strandedLines).toHaveLength(0);
    });

    /**
     * Cancelling does not unwind movements. The material is physically at the
     * run's location, and a reversing movement would claim somebody carried it
     * back (ADR-032).
     */
    it('leaves issued material where it is and says what is stranded', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      const res = await alpha.agent
        .post(`/v1/production-orders/${run.id}/cancel`)
        .send({ reason: 'Equipment failure' })
        .expect(200);

      expect(body<CancelResponse>(res).strandedLines).toHaveLength(1);
      expect(await onHand(s.blend, s.wip)).toBe('1200.0000');
    });

    it('refuses to cancel a completed run', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);
      await alpha.agent
        .post(`/v1/production-orders/${run.id}/close`)
        .send({})
        .expect(200);

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/cancel`)
        .send({ reason: 'Too late' })
        .expect(409);
    });

    /**
     * #729: a save sent while a cancel on the same run is under way. The
     * run's row is locked first, so the save waits for the cancel to commit
     * and reads the status it left. The output's lock is held from another
     * transaction until both wait, so the save has read the run before the
     * cancel moves it.
     */
    it('refuses a close sent while a cancel on the run is under way', async () => {
      await cancelBeside('close', {});
    });

    it('refuses an output sent while a cancel on the run is under way', async () => {
      await cancelBeside('output', { quantity: '200', lot: { code: 'B-1' } });
    });

    /** A cancel, then the action once the cancel waits on the output's lock. */
    async function cancelBeside(
      action: 'close' | 'output',
      fields: Record<string, unknown>,
    ) {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);
      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });
      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);

      const output = await holdCode(alpha.organizationId, s.output);
      const cancelled = alpha.agent
        .post(`/v1/production-orders/${run.id}/cancel`)
        .send({ reason: 'Line stopped' })
        .then((res) => res);
      await waitersReach(1);
      const acted = alpha.agent
        .post(`/v1/production-orders/${run.id}/${action}`)
        .send(fields)
        .then((res) => res);
      await waitersReach(2);
      output.release();
      await output.done;

      expect((await cancelled).status).toBe(200);
      expect((await acted).status).toBe(409);
    }
  });

  /**
   * One code's lock (lockCodes) held from another transaction until
   * `release`, so every save on it stops there; `done` once let go.
   */
  async function holdCode(organizationId: string, variantId: string) {
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    let held!: () => void;
    const holding = new Promise<void>((resolve) => (held = resolve));
    const done = db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${productLockKey(organizationId, variantId)}, 0))`,
      );
      held();
      await released;
    });
    await holding;
    return { release, done };
  }

  /** Until this many of the test database's sessions wait on a lock. */
  async function waitersReach(count: number) {
    for (let tries = 0; tries < 200; tries++) {
      const { rows } = await db.execute<{ waiting: number }>(sql`
        select count(*)::int as waiting
        from pg_stat_activity
        where datname = current_database() and wait_event_type = 'Lock'
      `);
      if (rows[0].waiting >= count) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    throw new Error(`Fewer than ${count} sessions wait on a lock`);
  }

  describe('scoping', () => {
    it('does not find another organization run', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');

      const s = await scenario(beta);
      const run = await createRun(beta, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      await alpha.agent.get(`/v1/production-orders/${run.id}`).expect(404);
      expect(
        body<RunPage>(
          await alpha.agent.get('/v1/production-orders').expect(200),
        ).entries,
      ).toHaveLength(0);
    });

    it('does not act on another organization run', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');

      const s = await scenario(beta);
      const run = await createRun(beta, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });

      // Release starts from loadForIssue and cancel from loadWithin; both
      // have the organization in their where clause, so another tenant's
      // run reads as one that does not exist, before any check on it.
      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(404);
      await alpha.agent
        .post(`/v1/production-orders/${run.id}/cancel`)
        .send({ reason: 'Not yours' })
        .expect(404);

      const detail = body<RunDetailResponse>(
        await beta.agent.get(`/v1/production-orders/${run.id}`).expect(200),
      );
      expect(detail.status).toBe('draft');
      expect(await onHand(s.blend, s.shelf)).toBe('10000.0000');
    });

    // A foreign key takes a row of any organization, so each id in the body
    // is checked against the caller's before anything is written (ADR-003).
    it('refuses another organization’s partner, location and variant on a new run, and writes nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await scenario(alpha);
      const [theirLocation, theirVariant, theirPartner] = await Promise.all([
        makeLocation(beta, 'SITE'),
        makeVariant(beta, 'D3-60CT'),
        createPartner(beta.agent, { name: 'Theirs' }),
      ]);

      const plan = {
        outputVariantId: s.output,
        locationId: s.wip,
        quantityPlanned: '500',
      };
      for (const [fields, message] of [
        [
          { partnerId: theirPartner },
          'That partner is not in this organization. Choose one from the list.',
        ],
        [
          { locationId: theirLocation },
          'That location is not in this organization. Choose one from the list.',
        ],
        [
          { outputVariantId: theirVariant },
          'That item is not in this organization. Choose one from the list.',
        ],
      ] as const) {
        const refused = await alpha.agent
          .post('/v1/production-orders')
          .send({ ...plan, ...fields })
          .expect(400);
        expect(body<{ message: string }>(refused).message).toBe(message);
      }

      const written = await db
        .select()
        .from(productionOrders)
        .where(eq(productionOrders.organizationId, alpha.organizationId));
      expect(written).toHaveLength(0);
    });

    it('refuses another organization’s partner and location on a run’s change, and leaves it as it was', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await scenario(alpha);
      const ours = await createPartner(alpha.agent, { name: 'Ours' });
      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        partnerId: ours,
        quantityPlanned: '500',
      });
      const [theirLocation, theirPartner] = await Promise.all([
        makeLocation(beta, 'SITE'),
        createPartner(beta.agent, { name: 'Theirs' }),
      ]);

      for (const [fields, message] of [
        [
          { partnerId: theirPartner },
          'That partner is not in this organization. Choose one from the list.',
        ],
        [
          { locationId: theirLocation },
          'That location is not in this organization. Choose one from the list.',
        ],
      ] as const) {
        const refused = await alpha.agent
          .patch(`/v1/production-orders/${run.id}`)
          .send(fields)
          .expect(400);
        expect(body<{ message: string }>(refused).message).toBe(message);
      }

      const [stored] = await db
        .select()
        .from(productionOrders)
        .where(eq(productionOrders.id, run.id));
      expect(stored).toMatchObject({ partnerId: ours, locationId: s.wip });
    });

    it('refuses another organization’s location as a release’s source, its own or a line’s, and writes nothing', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await scenario(alpha);
      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });
      const theirLocation = await makeLocation(beta, 'SHELF');

      for (const release of [
        { sourceLocationId: theirLocation },
        {
          sourceLocationId: s.shelf,
          overrides: [
            { componentVariantId: s.blend, sourceLocationId: theirLocation },
          ],
        },
      ]) {
        const refused = await alpha.agent
          .post(`/v1/production-orders/${run.id}/release`)
          .send(release)
          .expect(400);
        expect(body<{ message: string }>(refused).message).toBe(
          'That location is not in this organization. Choose one from the list.',
        );
      }

      const lines = await db
        .select()
        .from(productionOrderLines)
        .where(eq(productionOrderLines.productionOrderId, run.id));
      expect(lines).toHaveLength(0);
      expect(await onHand(s.blend, s.shelf)).toBe('10000.0000');
    });

    /**
     * A recipe's line naming another organization's item, which only a bug
     * or a hand-written row could make, since a recipe's lines are checked
     * as its own when saved. The reads and release join the line to its
     * item by the organization too (#226), so none of them shows the item
     * or issues it.
     */
    it('never reads or issues another organization’s item through a recipe’s line', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await scenario(alpha);
      const theirs = await makeVariant(beta, 'THEIRS');
      await db.insert(bomLines).values({
        organizationId: alpha.organizationId,
        bomId: s.bomId,
        componentVariantId: theirs,
        quantity: '5',
      });
      const ours = [s.blend, s.bottle].sort();
      const idsOf = (lines: { componentVariantId: string }[]) =>
        lines.map((line) => line.componentVariantId).sort();

      const preview = body<{ lines: { componentVariantId: string }[] }>(
        await alpha.agent
          .get('/v1/production-orders/preview')
          .query({ bomId: s.bomId, quantityPlanned: '500' })
          .expect(200),
      );
      expect(idsOf(preview.lines)).toEqual(ours);

      const run = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '500',
      });
      const plan = body<{ lines: { componentVariantId: string }[] }>(
        await alpha.agent
          .get(
            `/v1/production-orders/${run.id}/issue-plan?sourceLocationId=${s.shelf}`,
          )
          .expect(200),
      );
      expect(idsOf(plan.lines)).toEqual(ours);

      await alpha.agent
        .post(`/v1/production-orders/${run.id}/release`)
        .send({ sourceLocationId: s.shelf })
        .expect(200);
      const detail = body<RunDetailResponse>(
        await alpha.agent.get(`/v1/production-orders/${run.id}`).expect(200),
      );
      expect(idsOf(detail.lines)).toEqual(ours);
      expect(
        await db
          .select()
          .from(stockMovements)
          .where(eq(stockMovements.variantId, theirs)),
      ).toHaveLength(0);
    });

    it('requires a session', async () => {
      await authedAgent(app).get('/v1/production-orders').expect(401);
    });
  });

  /**
   * Plan a run's Making and the Production list (#783): the catalogue's
   * read says which items have a promoted recipe, and each run on the list
   * names its item, found by it as by its reference.
   */
  describe('what Plan a run lists, and the list’s item', () => {
    it('says an item has a promoted recipe for an active one alone: not a draft, not an archived one, not another organization’s', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await scenario(alpha);
      const [drafted, archived, none] = await Promise.all([
        makeVariant(alpha, 'DRAFTED'),
        makeVariant(alpha, 'ARCHIVED'),
        makeVariant(alpha, 'NONE'),
      ]);
      const recipeOf = async (output: string) =>
        body<CreatedBom>(
          await alpha.agent
            .post('/v1/boms')
            .send({
              outputVariantId: output,
              outputQuantity: '1',
              lines: [{ componentVariantId: s.blend, quantity: '1' }],
            })
            .expect(201),
        ).bom.id;
      await recipeOf(drafted);
      const old = await recipeOf(archived);
      await alpha.agent.post(`/v1/boms/${old}/promote`).expect(204);
      await alpha.agent.post(`/v1/boms/${old}/archive`).expect(204);
      // Another organization's active recipe naming alpha's item, which
      // only a bug or a hand-written row could make.
      await db.insert(boms).values({
        organizationId: beta.organizationId,
        outputVariantId: none,
        outputQuantity: '1',
        status: 'active',
      });

      const options = body<{ sku: string; hasActiveRecipe: boolean }[]>(
        await alpha.agent.get('/v1/products/variants').expect(200),
      );
      expect(
        Object.fromEntries(
          options.map((option) => [option.sku, option.hasActiveRecipe]),
        ),
      ).toEqual({
        ARCHIVED: false,
        'BLEND-D3': false,
        BOTTLE: false,
        'D3-60CT': true,
        DRAFTED: false,
        NONE: false,
      });

      // A search's answer says it too, as the picker shows it.
      const found = body<{ sku: string; hasActiveRecipe: boolean }[]>(
        await alpha.agent
          .get('/v1/products/variants')
          .query({ search: 'D3-60' })
          .expect(200),
      );
      expect(found).toEqual([
        expect.objectContaining({ sku: 'D3-60CT', hasActiveRecipe: true }),
      ]);
    });

    it('names each run’s item, and finds a run by its item’s code or name as well as by its reference', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const beta = await registerOrganization(app, 'beta');
      const s = await scenario(alpha);
      const drops = await createVariant(alpha.agent, {
        type: 'good',
        name: 'Vitamin D3 drops',
        variant: { sku: 'VD3-DROPS', name: '30 mL', unitOfMeasure: 'each' },
      });
      const batch = await createRun(alpha, {
        outputVariantId: s.output,
        bomId: s.bomId,
        locationId: s.wip,
        quantityPlanned: '10',
        reference: 'BATCH-7',
      });
      const unnamed = await createRun(alpha, {
        outputVariantId: drops,
        locationId: s.wip,
        quantityPlanned: '5',
      });
      // Beta's run of an item of the same name is never alpha's.
      const theirs = await createVariant(beta.agent, {
        type: 'good',
        name: 'Vitamin D3 drops',
        variant: { sku: 'VD3-DROPS', unitOfMeasure: 'each' },
      });
      await createRun(beta, {
        outputVariantId: theirs,
        locationId: await makeLocation(beta, 'SITE'),
        quantityPlanned: '5',
      });

      type Entry = {
        id: string;
        sku: string;
        productName: string;
        variantName: string | null;
        reference: string | null;
      };
      const listed = async (search?: string) =>
        body<{ entries: Entry[] }>(
          await alpha.agent
            .get('/v1/production-orders')
            .query(search ? { search } : {})
            .expect(200),
        ).entries;

      expect(await listed()).toEqual([
        expect.objectContaining({
          id: unnamed.id,
          sku: 'VD3-DROPS',
          productName: 'Vitamin D3 drops',
          variantName: '30 mL',
          reference: null,
        }),
        expect.objectContaining({
          id: batch.id,
          sku: 'D3-60CT',
          productName: 'D3-60CT',
          variantName: null,
          reference: 'BATCH-7',
        }),
      ]);
      const ids = async (search: string) =>
        (await listed(search)).map((entry) => entry.id);
      // By the item's code, its name, and the reference, as before.
      expect(await ids('vd3-drops')).toEqual([unnamed.id]);
      expect(await ids('drops')).toEqual([unnamed.id]);
      expect(await ids('batch-7')).toEqual([batch.id]);
      expect(await ids('D3')).toEqual([unnamed.id, batch.id]);
      expect(await ids('nothing like it')).toEqual([]);
    });
  });

  describe('paging', () => {
    it('pages with a cursor and stops when there is nothing left', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const s = await scenario(alpha);

      for (let i = 0; i < 3; i += 1) {
        await createRun(alpha, {
          outputVariantId: s.output,
          bomId: s.bomId,
          locationId: s.wip,
          quantityPlanned: '10',
        });
      }

      const first = body<RunPage>(
        await alpha.agent.get('/v1/production-orders?limit=2').expect(200),
      );

      expect(first.entries).toHaveLength(2);
      expect(first.nextCursor).toBe(first.entries[1].id);

      const second = body<RunPage>(
        await alpha.agent
          .get(`/v1/production-orders?limit=2&before=${first.nextCursor!}`)
          .expect(200),
      );

      expect(second.entries).toHaveLength(1);
      // Null rather than the last id: the extra row fetched is what proves
      // there is nothing more, and guessing from a short page is exactly what
      // the envelope exists to avoid.
      expect(second.nextCursor).toBeNull();
    });
  });
});
