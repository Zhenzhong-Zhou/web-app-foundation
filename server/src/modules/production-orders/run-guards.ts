import { ConflictException, NotFoundException } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { boms, productionOrders } from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { lockCodes } from '../stock/code-facts';
import type { ProductionOrder } from './production-orders.service';

type Tx = Parameters<Parameters<TenantDb['transaction']>[0]>[0];
type Bom = typeof boms.$inferSelect;

/**
 * The checks every action on a production order starts from: that the run is
 * this organization's, that its status allows the action, and — for anything
 * that issues — the recipe behind it. Shared by the services that plan,
 * release and close a run, so none of them can check differently.
 */

/** Refuses an action the run's status does not allow, naming both. */
export function assertStatus(
  actual: string,
  required: string,
  verb: string,
): void {
  if (actual !== required) {
    throw new ConflictException(
      t(
        {
          id: 'production.actualRunVerbRequired',
          // A select key cannot hold a space, so the one verb with
          // spaces travels as a key and is worded here.
          defaultMessage:
            'A {actual} run cannot be {verb, select, creditedWithOutput {credited with output} other {{verb}}} — it must be {required}',
        },
        { actual, verb, required },
      ),
    );
  }
}

/**
 * A run of this organization, or a 404 — the organization is in the where
 * clause, so another tenant's run reads as one that does not exist.
 *
 * Locked (FOR UPDATE) unless the caller only reads it, as loadOrder locks
 * an order: every save decides by the status it reads here, so a second
 * save on the same run waits for the first to commit and reads what it
 * left (#729). The run's row comes before its codes' locks (lockRunCodes),
 * the order an order's save takes them in.
 */
export async function loadWithin(
  tx: Tx,
  organizationId: string,
  runId: string,
  { lock = true }: { lock?: boolean } = {},
) {
  const query = tx
    .select()
    .from(productionOrders)
    .where(
      and(
        eq(productionOrders.organizationId, organizationId),
        eq(productionOrders.id, runId),
      ),
    );
  const [run] = await (lock ? query.for('update') : query);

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
 * The run and the recipe behind it, for the two paths that answer "what
 * would this issue": the preview and the release itself.
 *
 * Shared so they cannot drift. A preview built from a different recipe, or
 * one that allowed a status release refuses, would show somebody a plan
 * they cannot act on. What differs comes after: release copies the lines
 * and takes locks, the preview does neither.
 */
export async function loadForIssue(
  tx: Tx,
  organizationId: string,
  runId: string,
  options: { lock?: boolean } = {},
): Promise<{ run: ProductionOrder; bom: Bom }> {
  const run = await loadWithin(tx, organizationId, runId, options);

  assertStatus(run.status, 'draft', 'released');

  if (!run.bomId) {
    throw new ConflictException(
      t({
        id: 'production.runBomSoThere',
        defaultMessage:
          'This run has no BOM, so there is nothing to issue — attach one first',
      }),
    );
  }

  const [bom] = await tx
    .select()
    .from(boms)
    .where(
      and(eq(boms.organizationId, organizationId), eq(boms.id, run.bomId)),
    );

  if (!bom)
    throw new NotFoundException(
      t({ id: 'production.suchBom', defaultMessage: 'No such BOM' }),
    );

  return { run, bom };
}

/**
 * The codes a run's save changes, their locks taken (ADR-095, 11a): its
 * output, and every component of its lines or, before it is released and
 * has none, of its recipe's. Called once the run is read, before any stock
 * is; the caller keeps their facts last (keepCodeFacts).
 */
export async function lockRunCodes(
  tx: Tx,
  organizationId: string,
  run: { id: string; outputVariantId: string; bomId: string | null },
): Promise<string[]> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute(sql`
    select pol.component_variant_id as variant_id
    from production_order_lines pol
    where pol.organization_id = ${org}
      and pol.production_order_id = ${run.id}::uuid
    union
    select bl.component_variant_id
    from bom_lines bl
    where bl.organization_id = ${org}
      and bl.bom_id = ${run.bomId}::uuid
  `);
  const codes = [
    run.outputVariantId,
    ...(rows as { variant_id: string }[]).map((row) => row.variant_id),
  ];
  await lockCodes(tx, organizationId, codes);

  return codes;
}
