import type { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { expectFactsKept } from './utils/code-facts';
import { createE2eApp, registerOrganization } from './utils/fixtures';
import {
  item,
  order,
  partner,
  point,
  receive,
  ship,
  site,
} from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';

type Org = Awaited<ReturnType<typeof registerOrganization>>;

/**
 * The saves write their codes' facts (ADR-095, step 15): after the routes,
 * every kept row and pool is what the one rule works out (R6, 11a), and
 * two saves on one code from two routes at once neither deadlock nor lose
 * a count (E2). The truth is the worked-out read.
 */
describe('The saves keep their codes’ facts (e2e)', () => {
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

  /** Kept equals worked out, rows and pools, every code with a row. */
  function expectKept(org: Org) {
    return expectFactsKept(db, org.organizationId);
  }

  it('keeps every code’s facts as the one rule works them out, after the routes that change them', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { agent } = alpha;
    const bottle = await item(agent, 'BOTTLE', true);
    const capsule = await item(agent, 'CAPSULE');
    const idle = await item(agent, 'IDLE');
    const shelf = await site(agent, 'SHELF');
    const back = await site(agent, 'BACK');

    // A new code is kept from its creation, every fact empty.
    expect((await expectKept(alpha)).kept).toHaveLength(3);

    await receive(agent, bottle, shelf, '40', {
      code: 'L-1',
      expiresAt: '2099-01-01',
    });
    await receive(agent, bottle, back, '10', { code: 'L-2' });
    await receive(agent, capsule, shelf, '5');
    const northside = await partner(agent, 'Northside');
    const sale = await order(agent, 'sale', northside, bottle, '30');
    await order(
      agent,
      'purchase',
      await partner(agent, 'Harbour'),
      capsule,
      '8',
    );
    await point(agent, bottle, '60');
    await point(agent, idle, '1');
    await expectKept(alpha);

    // A shipment, then the place it left marked not for use.
    await ship(agent, sale, shelf, '12');
    await agent
      .patch(`/v1/locations/${back}`)
      .send({ isAvailable: false })
      .expect(204);
    await expectKept(alpha);

    // A point removed, an item discontinued, a lot's expiry moved.
    await agent.delete(`/v1/stock/reorder-points/${idle}`).expect(204);
    const { rows: products } = await db.execute<{ product_id: string }>(
      sql`select product_id from product_variants where id = ${capsule}::uuid`,
    );
    await agent
      .patch(`/v1/products/${products[0].product_id}`)
      .send({ isActive: false })
      .expect(204);
    const { rows: lots } = await db.execute<{ id: string }>(
      sql`select id from lots where code = 'L-1'
        and organization_id = ${alpha.organizationId}::uuid`,
    );
    await agent
      .patch(`/v1/stock/lots/${lots[0].id}`)
      .send({ expiry: 'date', expiresAt: '2020-01-01' })
      .expect(204);

    const after = await expectKept(alpha);
    const kept = new Map(
      after.kept.map((row) => [row.variant_id as string, row]),
    );
    // L-1's 28 left expired, BACK not for use: no usable stock is left.
    expect(kept.get(bottle)).toMatchObject({
      usable: '0.0000',
      still_needed: '18.0000',
    });
    expect(kept.get(idle)).toMatchObject({ listed: false, status: null });
  });

  it('keeps a code’s count when a shipment and a sale confirmed save on it at once, neither waiting on the other for ever (E2)', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { agent } = alpha;
    const bottle = await item(agent, 'BOTTLE');
    const shelf = await site(agent, 'SHELF');
    const northside = await partner(agent, 'Northside');
    await receive(agent, bottle, shelf, '100');
    await point(agent, bottle, '10');

    for (let round = 0; round < 5; round += 1) {
      const sale = await order(agent, 'sale', northside, bottle, '3');
      const draft = await order(agent, 'sale', northside, bottle, '4', {
        draft: true,
      });

      const [shipped, confirmed] = await Promise.all([
        agent.post(`/v1/orders/${sale.id}/shipments`).send({
          fromLocationId: shelf,
          lines: [{ lineId: sale.lineId, quantity: '3' }],
        }),
        agent.patch(`/v1/orders/${draft.id}`).send({ status: 'confirmed' }),
      ]);
      expect(shipped.status).toBe(201);
      expect(confirmed.status).toBe(204);
    }

    const { kept } = await expectKept(alpha);
    // 100 less five shipments of 3; five sales of 4 still need theirs.
    expect(kept).toEqual([
      expect.objectContaining({
        variant_id: bottle,
        usable: '85.0000',
        still_needed: '20.0000',
        position: '65.0000',
      }),
    ]);
  });

  it('keeps a code’s usable stock when a place is marked not for use and renamed from an older dialog at once (review 17)', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { agent } = alpha;
    const bottle = await item(agent, 'BOTTLE');
    const shelf = await site(agent, 'SHELF');
    await receive(agent, bottle, shelf, '10');

    // The first edit stops at its last statement, the place changed and
    // not yet committed; the rename, from a dialog opened before it, sends
    // Available as it was then.
    const { release, done } = await holdFactsOf(bottle);
    const unticked = agent
      .patch(`/v1/locations/${shelf}`)
      .send({ isAvailable: false })
      .then((res) => res);
    await waitersReach(1);
    const renamed = agent
      .patch(`/v1/locations/${shelf}`)
      .send({ name: 'Front shelf', isAvailable: true })
      .then((res) => res);
    await waitersReach(2);
    release();
    await done;

    expect((await unticked).status).toBe(204);
    expect((await renamed).status).toBe(204);
    const { rows } = await db.execute<{ is_available: boolean }>(
      sql`select is_available from locations where id = ${shelf}::uuid`,
    );
    expect(rows).toEqual([{ is_available: true }]);
    const { kept } = await expectKept(alpha);
    expect(kept).toEqual([
      expect.objectContaining({ variant_id: bottle, usable: '10.0000' }),
    ]);
  });

  it('keeps a code’s status when an item is discontinued and made active again from an older screen at once (review 18)', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { agent } = alpha;
    const bottle = await item(agent, 'BOTTLE');
    const shelf = await site(agent, 'SHELF');
    await receive(agent, bottle, shelf, '10');
    await point(agent, bottle, '5');
    const { rows: products } = await db.execute<{ product_id: string }>(
      sql`select product_id from product_variants where id = ${bottle}::uuid`,
    );
    const path = `/v1/products/${products[0].product_id}`;

    // Discontinued, stopped before its commit; made active again by a
    // screen that read the item before it.
    const { release, done } = await holdFactsOf(bottle);
    const discontinued = agent
      .patch(path)
      .send({ isActive: false })
      .then((res) => res);
    await waitersReach(1);
    const active = agent
      .patch(path)
      .send({ isActive: true })
      .then((res) => res);
    await waitersReach(2);
    release();
    await done;

    expect((await discontinued).status).toBe(204);
    expect((await active).status).toBe(204);
    const { rows } = await db.execute<{ is_active: boolean }>(
      sql`select is_active from products where id = ${products[0].product_id}::uuid`,
    );
    expect(rows).toEqual([{ is_active: true }]);
    const { kept } = await expectKept(alpha);
    expect(kept).toEqual([
      expect.objectContaining({ variant_id: bottle, status: 'enough' }),
    ]);
  });

  /**
   * The code's kept row locked from another transaction, so a save that
   * keeps it stops at keepCodeFacts, its changes made and not committed,
   * until `release`; `done` once the lock is let go.
   */
  async function holdFactsOf(variantId: string) {
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    let held!: () => void;
    const holding = new Promise<void>((resolve) => (held = resolve));
    const done = db.transaction(async (tx) => {
      await tx.execute(sql`
        select 1 from code_facts where variant_id = ${variantId}::uuid
        for update
      `);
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
});
