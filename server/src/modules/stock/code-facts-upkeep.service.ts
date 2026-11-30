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
 *
 * Reported as the hourly timer reports, for the tracker's monthly
 * allowance (ADR-084; review 21): a pass's differences in one report, and
 * an organization's failure once, until that stage succeeds for it.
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
  /** The failures reported and not yet cleared, by stage and organization. */
  private readonly failing = new Set<string>();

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
        this.cleared('fill', claim.organizationId);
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
      .then(() => this.cleared('fill', organizationId))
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
        this.cleared('renewal', organizationId);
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
    const differing: { organizationId: string; first: Difference }[] = [];
    for (const organizationId of [...this.toCompare].slice(
      0,
      COMPARED_A_PASS,
    )) {
      try {
        const differences = await compareFacts(this.db, organizationId);
        this.toCompare.delete(organizationId);
        this.cleared('comparison', organizationId);
        if (differences.length > 0) {
          this.logger.warn(
            `Kept facts of organization ${organizationId}: ${differences.length} differed from the worked-out ones, and were mended`,
          );
          differing.push({ organizationId, first: differences[0] });
        }
        found.push(...differences);
      } catch (error) {
        // Still due, behind the rest, so one that keeps failing holds up
        // no other.
        this.toCompare.delete(organizationId);
        this.toCompare.add(organizationId);
        this.failed(error, 'comparison', organizationId);
      }
    }
    this.reportDifferences(differing, found.length);
    return found;
  }

  /**
   * A pass's differences as one report: how many, in how many
   * organizations, in its message; the first's ids and two figures in its
   * tags. Each organization's count is logged.
   */
  private reportDifferences(
    differing: { organizationId: string; first: Difference }[],
    count: number,
  ): void {
    const [first] = differing;
    if (!first) return;

    const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
    reportFault(
      new Error(
        `Kept facts differed from the worked-out ones, and were mended (ADR-095, R8): ${many(count, 'difference')} in ${many(differing.length, 'organization')}, the first in its tags`,
      ),
      {
        failed: "the kept facts' comparison",
        organization: first.organizationId,
        code: first.first.variantId,
        part: first.first.part,
        kept: first.first.kept,
        worked_out: first.first.workedOut,
      },
    );
  }

  /** Logged each time; reported once, until cleared marks it passed. */
  private failed(error: unknown, what: Stage, organizationId: string): void {
    this.logger.error(
      `Kept facts: the ${what} of organization ${organizationId} failed`,
      error instanceof Error ? error.stack : String(error),
    );
    const key = `${what} ${organizationId}`;
    if (this.failing.has(key)) return;
    this.failing.add(key);
    reportFault(error, {
      failed: `the kept facts' ${what}`,
      organization: organizationId,
    });
  }

  /** A stage that succeeded for an organization: a failure after is new. */
  private cleared(what: Stage, organizationId: string): void {
    this.failing.delete(`${what} ${organizationId}`);
  }
}

/** A stage of the pass, as a failure names it. */
type Stage = 'fill' | 'renewal' | 'comparison';
