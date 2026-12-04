import { BadRequestException } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import { addDays } from '../../common/today';
import { todayOf } from '../../core/organizations/time-zone';
import type { TenantDb } from '../../database/tenant-db.service';
import { calendarDay, t, type Translatable } from '../../i18n/translate';
import { lotCandidates } from '../stock/lot-allocation';
import { notExpired } from '../stock/not-expired';

type Tx = Parameters<Parameters<TenantDb['transaction']>[0]>[0];

/**
 * The latest day a new batch of a run may expire (ADR-032 amended, #331),
 * and the lot that gives it.
 */
export interface OutputExpiry {
  /** YYYY-MM-DD (ADR-052). */
  expiresBy: string;
  lotId: string;
  code: string;
  /**
   * The day is before today, so a batch dated by it is expired as it is
   * made (S28a): taken, said in amber, and written off afterwards. A day
   * that is today is still usable today (A1, ADR-052), so it is not.
   */
  expiredAsMade: boolean;
}

/**
 * The earliest day among the lots a run is made from, which a new batch
 * of it may not expire after (ADR-032 amended, #331; ADR-097, 7a): the
 * lots release moved to the run, expired or not (S28a), and, for each
 * tracked line of a run made where its components sit, the first lot its
 * close would take now (S26a), read by the picking rule's own read at the
 * run's place, never a second copy of its order. A lot with no day, or
 * with its day still to add, counts for nothing; with no dated lot there
 * is none. Only for a released run, the one that records output.
 *
 * Whether the day has passed is the one test of expired (notExpired)
 * read for today, as Ship reads it.
 */
export async function outputExpiry(
  tx: Tx,
  organizationId: string,
  run: { id: string; locationId: string; status: string },
): Promise<OutputExpiry | null> {
  if (run.status !== 'released') return null;

  const inPlace = (
    await tx.execute<{ variant_id: string; quantity: string }>(sql`
      select pol.component_variant_id as variant_id, pol.quantity_planned::text as quantity
      from production_order_lines pol
      join product_variants pv
        on pv.id = pol.component_variant_id
       and pv.organization_id = ${organizationId}::uuid
      where pol.organization_id = ${organizationId}::uuid
        and pol.production_order_id = ${run.id}::uuid
        and pol.supply_type = 'stocked'
        and pol.source_location_id = ${run.locationId}::uuid
        and pv.tracks_lots
      order by pol.id
    `)
  ).rows;

  const first: string[] = [];
  for (const line of inPlace) {
    // As close picks for a run made in place: no `fromRunId` (S1a).
    const { candidates } = await lotCandidates(tx, {
      organizationId,
      variantId: line.variant_id,
      locationId: run.locationId,
      quantity: line.quantity,
    });
    const taken = candidates.find((candidate) => candidate.taken);
    if (taken) first.push(taken.lotId);
  }

  const firstLots: SQL =
    first.length > 0
      ? sql`or lt.id in (${sql.join(
          first.map((lotId) => sql`${lotId}::uuid`),
          sql`, `,
        )})`
      : sql``;
  const today = await todayOf(tx, organizationId);

  const [lot] = (
    await tx.execute<{
      lot_id: string;
      code: string;
      expires_by: string;
      expired_as_made: boolean;
    }>(sql`
      select
        lt.id as lot_id,
        lt.code,
        lt.expires_at::text as expires_by,
        not ${notExpired(today)} as expired_as_made
      from lots lt
      where lt.organization_id = ${organizationId}::uuid
        and lt.expires_at is not null
        and (
          lt.id = any(array(
            select sm.lot_id from stock_movements sm
            where sm.organization_id = ${organizationId}::uuid
              and sm.reference_type = 'production_order'
              and sm.reference_id = ${run.id}::uuid
              and sm.reason = 'transfer'
              and sm.to_location_id = ${run.locationId}::uuid
              and sm.lot_id is not null
          ))
          ${firstLots}
        )
      order by lt.expires_at asc, lt.code asc
      limit 1
    `)
  ).rows;

  return lot
    ? {
        expiresBy: lot.expires_by,
        lotId: lot.lot_id,
        code: lot.code,
        expiredAsMade: lot.expired_as_made,
      }
    : null;
}

/**
 * A new batch's day, refused by Record output's rules (ADR-032 amended):
 * none where the run's lots have one (S27a); later than its latest day,
 * naming the lot; or today or before, unless that day is itself today or
 * before, when a day on or before it is taken (S28a). Each at the dialog's
 * Expires, by its code.
 */
export async function assertOutputExpiry(
  tx: Tx,
  organizationId: string,
  latest: OutputExpiry | null,
  expiresAt: string | undefined,
): Promise<void> {
  const refuse = (message: Translatable) =>
    new BadRequestException(withCode(message, ERROR_CODES.outputExpiryRefused));

  if (!expiresAt) {
    if (!latest) return;
    throw refuse(
      t(
        {
          id: 'production.output.expiryNeeded',
          defaultMessage:
            'A batch made from lots that expire expires too: give a day on or before {day}.',
        },
        { day: calendarDay(latest.expiresBy) },
      ),
    );
  }

  const tomorrow = addDays(await todayOf(tx, organizationId), 1);
  const [day] = (
    await tx.execute<{
      later: boolean;
      past: boolean;
      latest_past: boolean;
    }>(sql`
      select
        ${latest ? sql`lt.expires_at > ${latest.expiresBy}::date` : sql`false`} as later,
        not ${notExpired(tomorrow)} as past,
        ${
          latest
            ? sql`(select not ${notExpired(tomorrow)} from (select ${latest.expiresBy}::date as expires_at) lt)`
            : sql`false`
        } as latest_past
      from (select ${expiresAt}::date as expires_at) lt
    `)
  ).rows;

  if (latest && day.later) {
    throw refuse(
      t(
        {
          id: 'production.output.expiryAfterLot',
          defaultMessage:
            'Lot {code} expires on {day}, so a batch made from it can’t expire later. Give a day on or before {day}.',
        },
        { code: latest.code, day: calendarDay(latest.expiresBy) },
      ),
    );
  }

  if (day.past && !day.latest_past) {
    throw refuse(
      t({
        id: 'production.output.expiryPast',
        defaultMessage:
          'A batch made today can’t already be expired: give a day after today.',
      }),
    );
  }
}
