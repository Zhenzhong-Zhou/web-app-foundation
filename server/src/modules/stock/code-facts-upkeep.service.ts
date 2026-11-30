import {
  type BeforeApplicationShutdown,
  Inject,
  Injectable,
  Logger,
  type OnModuleInit,
} from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { reportFault } from '../../common/faults/tracker';
import { TimeZoneChanges } from '../../core/organizations/time-zone-changes';
import type { Database } from '../../database/database.module';
import { UNSAFE_GLOBAL_DB } from '../../database/database.tokens';
import {
  claimFills,
  compareFacts,
  type Difference,
  fillClaimed,
  filledOrganizations,
  fillOrganization,
  renewPast,
} from './code-facts-upkeep';

/** The organizations one pass compares (E4); the rest wait for the next. */
export const COMPARED_A_PASS = 50;

/** The differences one organization's comparison reports; the rest are logged. */
const REPORTED_A_PASS = 5;

/**
 * A pass's Activity log read starts this long before the last pass began:
 * an entry is stamped when its transaction began, and may commit later.
 */
const ACTIVITY_OVERLAP = sql`interval '10 minutes'`;

/**
 * The codes' kept facts kept whole outside the saves (ADR-095), over every
 * organization: no request and so no tenant, hence the global database, as
 * the low stock notices have it. Each organization on its own: one that
 * fails is logged and reported without holding up the rest.
 *
 * - **The fill** (E7): each organization not filled at this version, at
 *   start-up and each hour; and one whose time zone changed, once the
 *   change commits (E13).
 * - **Rows past their day** renewed (12a).
 * - **The comparison** (R8): the organizations with an Activity log entry
 *   since the last pass (E8), every one after a start, since the release
 *   before may have saved while this one filled; at most COMPARED_A_PASS a
 *   pass (E4), the rest at the next. A difference is mended at once and
 *   reported, by ids and its two figures, never a name.
 */
@Injectable()
export class CodeFactsUpkeepService
  implements OnModuleInit, BeforeApplicationShutdown
{
  private readonly logger = new Logger(CodeFactsUpkeepService.name);
  /** Organizations still to compare, in the order they came. */
  private readonly toCompare = new Set<string>();
  /** When the last pass began, by the database's clock; none since a start. */
  private comparedSince?: string;
  /** The fills started by a change of time zone, not yet settled. */
  private readonly filling = new Set<Promise<void>>();

  constructor(
    @Inject(UNSAFE_GLOBAL_DB) private readonly db: Database,
    private readonly timeZoneChanges: TimeZoneChanges,
  ) {}

  onModuleInit(): void {
    this.timeZoneChanges.register((organizationId) =>
      this.fillSoon(organizationId),
    );
  }

  /** A fill a change of time zone started finishes before the pool closes. */
  async beforeApplicationShutdown(): Promise<void> {
    await this.settled();
  }

  /**
   * The hourly pass: fill, renew, compare, each on its own, so a stage
   * whose first query fails leaves the others their run (review 20). The
   * first such failure is thrown once the three have run, for the timer to
   * log and report as a run that failed.
   */
  async pass(): Promise<void> {
    const failures: unknown[] = [];
    for (const [stage, run] of [
      ['fill', () => this.fillDue()],
      ['renewal', () => this.renewDue()],
      ['comparison', () => this.compareDue()],
    ] as const) {
      try {
        await run();
      } catch (error) {
        this.logger.error(
          `Kept facts: the ${stage} stage failed`,
          error instanceof Error ? error.stack : String(error),
        );
        failures.push(error);
      }
    }
    if (failures.length > 0) throw failures[0];
  }

  /** Fills each organization not filled at this version; returns how many. */
  async fillDue(): Promise<number> {
    let filled = 0;
    for (const claim of await claimFills(this.db)) {
      try {
        if ((await fillClaimed(this.db, claim)).filled) filled += 1;
      } catch (error) {
        this.failed(error, 'fill', claim.organizationId);
      }
    }
    if (filled > 0)
      this.logger.log(`Kept facts: ${filled} organizations filled`);
    return filled;
  }

  /**
   * Fills an organization again, not waited for (E13): its time zone
   * changed and set its fill back. Should this process stop first, the
   * next pass fills it.
   */
  fillSoon(organizationId: string): void {
    const fill: Promise<void> = fillOrganization(this.db, organizationId)
      .then(() => undefined)
      .catch((error: unknown) => this.failed(error, 'fill', organizationId))
      .finally(() => this.filling.delete(fill));
    this.filling.add(fill);
  }

  /** Waits for the fills fillSoon started. */
  async settled(): Promise<void> {
    await Promise.all([...this.filling]);
  }

  /** Renews the rows past their day of each filled organization. */
  async renewDue(): Promise<number> {
    let renewed = 0;
    for (const organizationId of await filledOrganizations(this.db)) {
      try {
        renewed += await renewPast(this.db, organizationId);
      } catch (error) {
        this.failed(error, 'renewal', organizationId);
      }
    }
    if (renewed > 0) this.logger.log(`Kept facts: ${renewed} rows renewed`);
    return renewed;
  }

  /**
   * Compares the organizations due (E4, E8), mends and reports what
   * differs; returns the differences found, every organization's.
   */
  async compareDue(): Promise<Difference[]> {
    const {
      rows: [{ now }],
    } = await this.db.execute<{ now: string }>(sql`select now()::text as now`);
    const { rows: due } = await this.db.execute<{ id: string }>(
      this.comparedSince === undefined
        ? sql`select o.id from organizations o order by o.id`
        : sql`
          select distinct a.organization_id as id from audit_log a
          where a.created_at >= ${this.comparedSince}::timestamptz - ${ACTIVITY_OVERLAP}
          order by 1
        `,
    );
    this.comparedSince = now;
    for (const { id } of due) this.toCompare.add(id);

    const found: Difference[] = [];
    for (const organizationId of [...this.toCompare].slice(
      0,
      COMPARED_A_PASS,
    )) {
      try {
        const differences = await compareFacts(this.db, organizationId);
        this.toCompare.delete(organizationId);
        this.reportDifferences(organizationId, differences);
        found.push(...differences);
      } catch (error) {
        // Still due, behind the rest, so one that keeps failing holds up
        // no other.
        this.toCompare.delete(organizationId);
        this.toCompare.add(organizationId);
        this.failed(error, 'comparison', organizationId);
      }
    }
    return found;
  }

  private reportDifferences(
    organizationId: string,
    differences: Difference[],
  ): void {
    if (differences.length === 0) return;

    this.logger.warn(
      `Kept facts of organization ${organizationId}: ${differences.length} differed from the worked-out ones, and were mended`,
    );
    for (const difference of differences.slice(0, REPORTED_A_PASS)) {
      reportFault(
        new Error(
          'A kept fact differed from the worked-out one, and was mended (ADR-095, R8)',
        ),
        {
          failed: "the kept facts' comparison",
          organization: organizationId,
          code: difference.variantId,
          part: difference.part,
          kept: difference.kept,
          worked_out: difference.workedOut,
        },
      );
    }
  }

  private failed(
    error: unknown,
    what: 'fill' | 'renewal' | 'comparison',
    organizationId: string,
  ): void {
    this.logger.error(
      `Kept facts: the ${what} of organization ${organizationId} failed`,
      error instanceof Error ? error.stack : String(error),
    );
    reportFault(error, {
      failed: `the kept facts' ${what}`,
      organization: organizationId,
    });
  }
}
