import type { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { todayOf } from '../src/core/organizations/time-zone';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  workedOutFacts,
  workedOutPools,
} from '../src/modules/stock/code-facts';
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

  /**
   * Each code's kept row beside the worked-out one, as text, and each
   * waiting pool likewise; `missing` the codes with no kept row.
   */
  async function keptAndWorkedOut(org: Org) {
    const id = org.organizationId;
    const today = await db.transaction((tx) => todayOf(tx, id));
    const codes = sql`(select v.id from product_variants v
      where v.organization_id = ${id}::uuid)`;
    const asText = (alias: string) =>
      sql.raw(`${alias}.variant_id, ${alias}.listed,
        ${alias}.usable::numeric(18, 4)::text as usable,
        ${alias}.coming::numeric(18, 4)::text as coming,
        ${alias}.still_needed::numeric(18, 4)::text as still_needed,
        ${alias}.position::numeric(18, 4)::text as position,
        ${alias}.status, ${alias}.expires_on_hand::text as expires_on_hand,
        ${alias}.waits_for_cost, ${alias}.true_through::text as true_through`);

    const kept = await db.execute(sql`
      select ${asText('k')} from code_facts k
      where k.organization_id = ${id}::uuid
      order by k.variant_id
    `);
    const workedOut = await db.execute(sql`
      select ${asText('w')}
      from (${workedOutFacts(id, today, codes)}) w
      order by w.variant_id
    `);
    const keptPools = await db.execute(sql`
      select wp.variant_id, wp.lot_id, wp.waiting from waiting_pools wp
      where wp.organization_id = ${id}::uuid
      order by wp.variant_id, wp.lot_id nulls first
    `);
    const workedOutPoolRows = await db.execute(sql`
      select p.variant_id, p.lot_id, p.waiting
      from (${workedOutPools(id, codes)}) p
      order by p.variant_id, p.lot_id nulls first
    `);

    return {
      kept: kept.rows,
      workedOut: workedOut.rows,
      keptPools: keptPools.rows,
      workedOutPools: workedOutPoolRows.rows,
    };
  }

  /** Kept equals worked out, rows and pools, every code with a row. */
  async function expectKept(org: Org) {
    const facts = await keptAndWorkedOut(org);
    expect(facts.kept).toEqual(facts.workedOut);
    expect(facts.keptPools).toEqual(facts.workedOutPools);
    return facts;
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
});
