import type { INestApplication } from '@nestjs/common';
import { eq, type SQL, sql } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

import { fillCommand, fillTargetOf } from '../src/cli/code-facts-fill-command';
import { UsageError } from '../src/cli/org-invite-options';
import { todayIn } from '../src/common/today';
import { TimeZoneChanges } from '../src/core/organizations/time-zone-changes';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { CODE_FACTS_VERSION, codeFactFills } from '../src/database/schema';
import {
  claimFills,
  type Difference,
  fillClaimed,
} from '../src/modules/stock/code-facts-upkeep';
import {
  CodeFactsUpkeepService,
  COMPARED_A_PASS,
} from '../src/modules/stock/code-facts-upkeep.service';
import { expectFactsKept, keptAndWorkedOut } from './utils/code-facts';
import { createE2eApp, registerOrganization } from './utils/fixtures';
import { RecordingTracker } from './utils/recording-tracker';
import {
  item,
  order,
  partner,
  point,
  receive,
  site,
} from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';

type Org = Awaited<ReturnType<typeof registerOrganization>>;

const PAGO_PAGO = 'Pacific/Pago_Pago';
const KIRITIMATI = 'Pacific/Kiritimati';

/**
 * The kept facts kept whole outside the saves (ADR-095, step 19): the
 * fill, after a start, each hour and after a change of time zone; rows
 * past their day renewed; the hourly comparison, which mends and reports
 * a planted wrong row; the fallback seen; and the command. The truth each
 * compares with is the worked-out read (R11).
 */
describe('The kept facts’ fill, comparison and command (e2e)', () => {
  let app: INestApplication;
  let db: Database;
  let upkeep: CodeFactsUpkeepService;
  // The tracker as main.ts starts it, recording what it would send, after
  // the scrub (ADR-084).
  const faults = new RecordingTracker();

  beforeAll(async () => {
    app = await createE2eApp();
    db = app.get<Database>(UNSAFE_GLOBAL_DB);
    upkeep = app.get(CodeFactsUpkeepService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    faults.start();
  });

  afterEach(() => faults.stop());

  /**
   * BOTTLE, tracked: 40 in a lot expiring on `expiresAt`, 500 in a lot
   * expiring in 2099, each received without a cost, so each lot's pool
   * waits; a sale of 100 and a point of 600, so it is low. LOOSE, without
   * lots, 5 received without a cost. CAPSULE, a point alone: out.
   */
  async function world(org: Org, expiresAt = '2098-01-01') {
    const { agent } = org;
    const bottle = await item(agent, 'BOTTLE', true);
    const loose = await item(agent, 'LOOSE');
    const capsule = await item(agent, 'CAPSULE');
    const shelf = await site(agent, 'SHELF');
    await receive(agent, bottle, shelf, '40', { code: 'L-SOON', expiresAt });
    await receive(agent, bottle, shelf, '500', {
      code: 'L-NEW',
      expiresAt: '2099-01-01',
    });
    await receive(agent, loose, shelf, '5');
    await order(
      agent,
      'sale',
      await partner(agent, 'Northside'),
      bottle,
      '100',
    );
    await point(agent, bottle, '600');
    await point(agent, capsule, '10');
    return { bottle, loose, capsule };
  }

  async function fillOf(org: Org) {
    const [fill] = await db
      .select()
      .from(codeFactFills)
      .where(eq(codeFactFills.organizationId, org.organizationId));
    return fill;
  }

  /** The organization as the release before this one left it: no rows. */
  async function unfill(org: Org): Promise<void> {
    const ours = sql`organization_id = ${org.organizationId}::uuid`;
    await db.execute(sql`delete from code_facts where ${ours}`);
    await db.execute(sql`delete from waiting_pools where ${ours}`);
    await db.execute(sql`delete from code_fact_fills where ${ours}`);
  }

  /** A kept row made wrong by hand: its `listed` turned over. */
  async function plantListed(org: Org, variantId: string): Promise<void> {
    await db.execute(sql`
      update code_facts set listed = not listed
      where organization_id = ${org.organizationId}::uuid
        and variant_id = ${variantId}::uuid
    `);
  }

  /**
   * The database, but a statement that reads code_fact_fills fails while
   * `broken.on`: an organization's comparison fails at its first query,
   * and the pass's own queries before it do not. Each failure is numbered,
   * so the tracker's dedupe, which drops a report like the one before it,
   * hides none.
   */
  function failingFills(broken: { on: boolean }): Database {
    const dialect = new PgDialect();
    let failures = 0;
    return new Proxy(db, {
      get(target, name, receiver) {
        if (name !== 'execute')
          return Reflect.get(target, name, receiver) as unknown;
        return (query: SQL) => {
          if (
            broken.on &&
            dialect.sqlToQuery(query).sql.includes('code_fact_fills')
          )
            return Promise.reject(
              new Error(`The comparison is down, ${++failures}`),
            );
          return target.execute(query);
        };
      },
    });
  }

  /** The service as a start leaves it, its first comparison every organization's. */
  function freshUpkeep(): CodeFactsUpkeepService {
    return new CodeFactsUpkeepService(db, app.get(TimeZoneChanges));
  }

  /** The reports sent, each by its message and its tags but `side`. */
  async function reports() {
    return (await faults.sent()).map((event) => ({
      message: event.exception?.values?.[0]?.value,
      ...Object.fromEntries(
        Object.entries(event.tags ?? {}).filter(([name]) => name !== 'side'),
      ),
    }));
  }

  it('fills an organization from empty: every code kept by the one rule, and marked filled at this version (R10, E7)', async () => {
    const org = await registerOrganization(app, 'from-empty');
    await world(org);
    await unfill(org);
    expect((await keptAndWorkedOut(db, org.organizationId)).kept).toEqual([]);

    expect(await upkeep.fillDue()).toBe(1);

    const facts = await expectFactsKept(db, org.organizationId);
    expect(facts.kept).toHaveLength(3);
    expect(facts.keptPools).toHaveLength(3);
    const fill = await fillOf(org);
    expect(fill.ruleVersion).toBe(CODE_FACTS_VERSION);
    expect(fill.filledAt).not.toBeNull();
    // Filled, nothing is due.
    expect(await upkeep.fillDue()).toBe(0);
  });

  it('fills again under a raised version, and leaves a filled organization alone (E5)', async () => {
    const older = await registerOrganization(app, 'older-version');
    const current = await registerOrganization(app, 'current-version');
    await world(older);
    await world(current);
    await db
      .update(codeFactFills)
      .set({ ruleVersion: CODE_FACTS_VERSION - 1 })
      .where(eq(codeFactFills.organizationId, older.organizationId));
    const before = await fillOf(current);

    expect(await upkeep.fillDue()).toBe(1);

    expect((await fillOf(older)).ruleVersion).toBe(CODE_FACTS_VERSION);
    expect((await fillOf(current)).startedAt).toEqual(before.startedAt);
    await expectFactsKept(db, older.organizationId);
  });

  it('never marks a fill done once a change of time zone set it back while it ran, and the hourly pass fills it should the process stop (S11a, E13)', async () => {
    const org = await registerOrganization(app, 'set-back', {
      timeZone: PAGO_PAGO,
    });
    await world(org);
    const [claim] = await claimFills(db, [org.organizationId]);

    // The change commits between the claim and the last batch, and the
    // process stops before its own fill starts.
    const told = vi
      .spyOn(app.get(TimeZoneChanges), 'changed')
      .mockImplementation(() => undefined);
    try {
      await org.agent
        .patch('/v1/organization')
        .send({ timeZone: KIRITIMATI })
        .expect(204);
      expect(told).toHaveBeenCalledWith(org.organizationId);
    } finally {
      told.mockRestore();
    }

    expect((await fillClaimed(db, claim)).filled).toBe(false);
    expect((await fillOf(org)).filledAt).toBeNull();
    expect(await upkeep.fillDue()).toBe(1);
    await expectFactsKept(db, org.organizationId);
  });

  it('fills an organization again once its time zone change commits, on the new zone’s today (E13)', async () => {
    const org = await registerOrganization(app, 'zone-change', {
      timeZone: PAGO_PAGO,
    });
    // L-SOON expires on Pago Pago's today: usable there, expired at
    // Kiritimati's, a day or two on.
    await world(org, todayIn(PAGO_PAGO));
    const before = await keptAndWorkedOut(db, org.organizationId);

    await org.agent
      .patch('/v1/organization')
      .send({ timeZone: KIRITIMATI })
      .expect(204);
    await upkeep.settled();

    expect((await fillOf(org)).filledAt).not.toBeNull();
    const after = await expectFactsKept(db, org.organizationId);
    // The day moved what is usable: the fill read the new zone's today,
    // not the request's.
    expect(after.kept).not.toEqual(before.kept);
  });

  it('mends a planted wrong row and pool and reports them once, the first by ids and its two figures, never a name (R8)', async () => {
    const org = await registerOrganization(app, 'planted');
    const { bottle, loose } = await world(org);
    const ours = sql`organization_id = ${org.organizationId}::uuid`;
    await db.execute(sql`
      update code_facts set usable = usable + 1, status = 'enough'
      where ${ours} and variant_id = ${bottle}::uuid
    `);
    await db.execute(sql`
      update waiting_pools set waiting = waiting + 2
      where ${ours} and variant_id = ${loose}::uuid
    `);
    const truth = await keptAndWorkedOut(db, org.organizationId);
    const usable = (
      truth.workedOut as { variant_id: string; usable: string }[]
    ).find((row) => row.variant_id === bottle)?.usable;

    const pass = freshUpkeep();
    const differences = await pass.compareDue();

    expect(differences).toEqual([
      {
        variantId: bottle,
        part: 'usable',
        kept: (Number(usable) + 1).toFixed(4),
        workedOut: usable,
      },
      { variantId: bottle, part: 'status', kept: 'enough', workedOut: 'low' },
      { variantId: loose, part: 'waiting', kept: '3', workedOut: '1' },
    ]);
    await expectFactsKept(db, org.organizationId);
    // One report for the pass (review 21): the count, then the first by
    // its ids and two figures.
    expect(await reports()).toEqual([
      {
        message:
          'Kept facts differed from the worked-out ones, and were mended (ADR-095, R8): 3 differences in 1 organization, the first in its tags',
        failed: "the kept facts' comparison",
        organization: org.organizationId,
        code: bottle,
        part: 'usable',
        kept: differences[0].kept,
        worked_out: differences[0].workedOut,
      },
    ]);
    expect(JSON.stringify(await reports())).not.toMatch(
      /BOTTLE|LOOSE|Northside/,
    );

    // Mended: the next pass, which reads this organization's writes,
    // finds nothing.
    expect(await pass.compareDue()).toEqual([]);
  });

  it('writes a code with no row, and leaves a row past its day to the renewal (R8, 12a)', async () => {
    const org = await registerOrganization(app, 'missing-row');
    const { capsule, bottle } = await world(org);
    const ours = sql`organization_id = ${org.organizationId}::uuid`;
    await db.execute(
      sql`delete from code_facts where ${ours} and variant_id = ${capsule}::uuid`,
    );
    await db.execute(sql`
      update code_facts set true_through = '2000-01-01', usable = 0
      where ${ours} and variant_id = ${bottle}::uuid
    `);

    expect(await freshUpkeep().compareDue()).toEqual([
      { variantId: capsule, part: 'row', kept: 'none', workedOut: 'present' },
    ]);
    // Both figures reach the tracker (review 22).
    expect(await reports()).toEqual([
      expect.objectContaining({
        code: capsule,
        part: 'row',
        kept: 'none',
        worked_out: 'present',
      }),
    ]);

    expect(await upkeep.renewDue()).toBe(1);
    await expectFactsKept(db, org.organizationId);
    expect(await upkeep.renewDue()).toBe(0);
  });

  it('compares every organization after a start, then only those with an Activity log entry since (E4, E8)', async () => {
    const quiet = await registerOrganization(app, 'quiet');
    const busy = await registerOrganization(app, 'busy');
    const quietWorld = await world(quiet);
    const busyWorld = await world(busy);
    const plant = async () => {
      for (const [org, variantId] of [
        [quiet, quietWorld.loose],
        [busy, busyWorld.loose],
      ] as const) {
        await db.execute(sql`
          update code_facts set listed = not listed
          where organization_id = ${org.organizationId}::uuid
            and variant_id = ${variantId}::uuid
        `);
      }
    };
    const found = (differences: Difference[]) =>
      differences
        .map(({ variantId }) =>
          variantId === quietWorld.loose ? 'quiet' : 'busy',
        )
        .sort();

    // As after a start: the first pass reads every organization.
    const started = freshUpkeep();
    await plant();
    expect(found(await started.compareDue())).toEqual(['busy', 'quiet']);
    expect(await reports()).toEqual([
      expect.objectContaining({
        message: expect.stringContaining(
          '2 differences in 2 organizations',
        ) as string,
      }),
    ]);

    // Then those with a write since, which only busy has: quiet's last
    // entry is a day older than the pass.
    await db.execute(sql`
      update audit_log set created_at = created_at - interval '1 day'
      where organization_id = ${quiet.organizationId}::uuid
    `);
    await plant();
    await item(busy.agent, 'NEW');
    expect(found(await started.compareDue())).toEqual(['busy']);
    expect(COMPARED_A_PASS).toBeGreaterThan(0);
  });

  it('runs each stage of the pass on its own: a fill that fails leaves the comparison its run (review 20)', async () => {
    const org = await registerOrganization(app, 'stages');
    const { loose } = await world(org);
    await plantListed(org, loose);

    const pass = freshUpkeep();
    const fill = vi
      .spyOn(pass, 'fillDue')
      .mockRejectedValue(new Error('The fill is down'));
    try {
      await expect(pass.pass()).rejects.toThrow('The fill is down');
    } finally {
      fill.mockRestore();
    }
    await expectFactsKept(db, org.organizationId);
  });

  it('keeps an organization whose comparison failed due, and compares it at the next pass (review 20)', async () => {
    const org = await registerOrganization(app, 'retried');
    const { loose } = await world(org);
    await plantListed(org, loose);
    const broken = { on: true };
    const pass = new CodeFactsUpkeepService(
      failingFills(broken),
      app.get(TimeZoneChanges),
    );

    expect(await pass.compareDue()).toEqual([]);
    // No write since: only the failure keeps it due.
    await db.execute(sql`
      update audit_log set created_at = created_at - interval '1 day'
      where organization_id = ${org.organizationId}::uuid
    `);
    broken.on = false;
    expect(await pass.compareDue()).toEqual([
      expect.objectContaining({ variantId: loose, part: 'listed' }),
    ]);
  });

  it('reports an organization’s failing comparison once, and again once it has passed between (review 21)', async () => {
    const org = await registerOrganization(app, 'failing');
    await world(org);
    const broken = { on: true };
    const pass = new CodeFactsUpkeepService(
      failingFills(broken),
      app.get(TimeZoneChanges),
    );

    // Its writes are minutes old, so every pass below finds it due.
    await pass.compareDue();
    await pass.compareDue();
    broken.on = false;
    await pass.compareDue();
    broken.on = true;
    await pass.compareDue();

    expect(await reports()).toEqual([
      expect.objectContaining({
        message: 'The comparison is down, 1',
        failed: "the kept facts' comparison",
        organization: org.organizationId,
      }),
      expect.objectContaining({ message: 'The comparison is down, 3' }),
    ]);
  });

  it('compares no organization whose fill is not done, whose rows no count reads (R8)', async () => {
    const org = await registerOrganization(app, 'not-filled');
    const { loose } = await world(org);
    await db.execute(sql`
      update code_facts set listed = not listed
      where organization_id = ${org.organizationId}::uuid
        and variant_id = ${loose}::uuid
    `);
    await db
      .update(codeFactFills)
      .set({ filledAt: null })
      .where(eq(codeFactFills.organizationId, org.organizationId));

    expect(await freshUpkeep().compareDue()).toEqual([]);
    expect(await reports()).toEqual([]);
  });

  it('reports an organization worked out whole with no fill begun in the last hour, once an hour at most (E3)', async () => {
    const org = await registerOrganization(app, 'falling-back');
    await world(org);
    const ours = eq(codeFactFills.organizationId, org.organizationId);

    // A fill begun within the hour explains it: nothing is reported.
    await db
      .update(codeFactFills)
      .set({ filledAt: null, startedAt: sql`now()` })
      .where(ours);
    await org.agent.get('/v1/home').expect(200);
    expect(await reports()).toEqual([]);

    await db
      .update(codeFactFills)
      .set({ startedAt: sql`now() - interval '2 hours'` })
      .where(ours);
    await org.agent.get('/v1/home').expect(200);
    await org.agent.get('/v1/home').expect(200);
    expect(await reports()).toEqual([
      {
        message:
          'Counts worked out whole, with no fill of the kept facts begun in the last hour (ADR-095, E3)',
        failed: "the kept facts' fill",
        organization: org.organizationId,
      },
    ]);
  });

  it('the command fills one organization or all, and refuses anything else (R8)', async () => {
    const one = await registerOrganization(app, 'command-one');
    const other = await registerOrganization(app, 'command-other');
    await world(one);
    await world(other);
    await unfill(one);
    await unfill(other);
    const lines: string[] = [];

    expect(
      await fillCommand(
        db,
        fillTargetOf([one.organizationId]),
        (line) => void lines.push(line),
      ),
    ).toBe(0);
    await expectFactsKept(db, one.organizationId);
    expect((await keptAndWorkedOut(db, other.organizationId)).kept).toEqual([]);
    expect(lines).toEqual([
      expect.stringMatching(
        new RegExp(`^${one.organizationId}: filled, 3 codes in \\d+ ms$`),
      ),
    ]);

    expect(
      await fillCommand(db, fillTargetOf(['--all']), () => undefined),
    ).toBe(0);
    await expectFactsKept(db, other.organizationId);
    expect((await fillOf(other)).filledAt).not.toBeNull();

    expect(
      await fillCommand(
        db,
        fillTargetOf(['00000000-0000-4000-8000-000000000000']),
        () => undefined,
      ),
    ).toBe(1);
    for (const args of [[], ['--every'], ['one', 'two']]) {
      expect(() => fillTargetOf(args)).toThrow(UsageError);
    }
  });
});
