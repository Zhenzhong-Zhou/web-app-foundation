import type { INestApplication } from '@nestjs/common';

import { ROLE_TEMPLATES } from '../src/core/authorization/permissions';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { todayFor } from './utils/code-facts';
import {
  addMember,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  createVariant,
  customRole,
  registerOrganization,
} from './utils/fixtures';
import { item, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { buy, cad, expectBooksToReconcile } from './utils/valuation';

type Agent = Awaited<ReturnType<typeof registerOrganization>>['agent'];

interface Value {
  currency: string;
  amount: string;
  provisional: boolean;
}

interface LentRecord {
  id: string;
  status: string;
  lines: { id: string }[];
  valueLent?: Value | null;
}

interface LentPage {
  entries: { id: string }[];
  nextCursor: string | null;
  valueLent?: Value | null;
}

/** The day `days` after a YYYY-MM-DD day. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * The value lent, at cost (ADR-099, R14, E9): what is still with the
 * holder, each lot at its pool's cost now, as Stock value counts it at
 * the holder's place; on the record and as the list's total, for whoever
 * may see costs, and for nobody else.
 */
describe('The value lent, at cost (e2e)', () => {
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

  afterEach(async () => {
    await expectBooksToReconcile(db);
  });

  /**
   * Acme Retail and Northside Repairs to lend to, Harbour Supply to buy
   * from; Main, a site with Shelf A inside; STAND without lots; CAD the
   * base currency unless not asked.
   */
  async function world(currency = true) {
    const org = await registerOrganization(app, 'alpha');
    if (currency) {
      await org.agent
        .patch('/v1/organization')
        .send({ baseCurrency: 'CAD' })
        .expect(204);
    }
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const northside = await createPartner(org.agent, {
      name: 'Northside Repairs',
    });
    const supplier = await createPartner(org.agent, {
      name: 'Harbour Supply',
    });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const shelf = await createLocation(org.agent, {
      type: 'shelf',
      name: 'Shelf A',
      parentId: main,
    });
    const stand = await item(org.agent, 'STAND');
    const today = await todayFor(db, org.organizationId);
    const s = { agent: org.agent, supplier, shelf };
    return { org, acme, northside, main, stand, today, s };
  }

  type World = Awaited<ReturnType<typeof world>>;

  async function raise(
    w: World,
    partnerId: string,
    quantity: string,
  ): Promise<LentRecord> {
    return body<{ lentRecord: LentRecord }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines: [{ variantId: w.stand, quantity }],
        })
        .expect(201),
    ).lentRecord;
  }

  /** Raised for the partner and handed over from Main. */
  async function lent(w: World, partnerId: string, quantity: string) {
    const raised = await raise(w, partnerId, quantity);
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    return read(w.org.agent, raised.id);
  }

  async function read(agent: Agent, id: string) {
    return body<{ lentRecord: LentRecord }>(
      await agent.get(`/v1/lent-records/${id}`).expect(200),
    ).lentRecord;
  }

  async function list(agent: Agent, query: Record<string, string> = {}) {
    return body<LentPage>(
      await agent.get('/v1/lent-records').query(query).expect(200),
    );
  }

  it('is what is still with the holder at its pool’s cost, 4 of 20 at 5.50 to the cent, falling as goods come back and nothing before hand-over or once closed (R14, E9)', async () => {
    const w = await world();
    await buy(w.s, w.stand, '10', cad('5.00'));
    await buy(w.s, w.stand, '10', cad('6.00'));

    const raised = await raise(w, w.acme, '4');
    expect(raised.valueLent).toBeNull();
    expect((await read(w.org.agent, raised.id)).valueLent).toBeNull();

    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    const record = await read(w.org.agent, raised.id);
    expect(record.valueLent).toEqual({
      currency: 'CAD',
      amount: '22.00',
      provisional: false,
    });

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/take-back`)
      .send({
        piles: [
          {
            lineId: record.lines[0].id,
            quantity: '1',
            condition: 'good',
            toLocationId: w.s.shelf,
          },
        ],
      })
      .expect(204);
    expect((await read(w.org.agent, record.id)).valueLent).toEqual({
      currency: 'CAD',
      amount: '16.50',
      provisional: false,
    });

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/take-back`)
      .send({
        piles: [
          {
            lineId: record.lines[0].id,
            quantity: '3',
            condition: 'good',
            toLocationId: w.s.shelf,
          },
        ],
      })
      .expect(204);
    const closed = await read(w.org.agent, record.id);
    expect(closed.status).toBe('closed');
    expect(closed.valueLent).toBeNull();
  });

  it('counts equipment lent at its cost too, which Stock value leaves out (R14, E9; ADR-092)', async () => {
    const w = await world();
    const sealer = await createVariant(w.org.agent, {
      type: 'equipment',
      name: 'Sealer',
      variant: { sku: 'SEALER', unitOfMeasure: 'each' },
    });
    await buy(w.s, sealer, '2', cad('400.00'));
    await buy(w.s, w.stand, '10', cad('5.00'));
    const raised = body<{ lentRecord: LentRecord }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.northside,
          purpose: 'repair',
          expectedBack: dayFrom(w.today, 10),
          lines: [
            { variantId: sealer, quantity: '1' },
            { variantId: w.stand, quantity: '2' },
          ],
        })
        .expect(201),
    ).lentRecord;
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);

    expect((await read(w.org.agent, raised.id)).valueLent).toEqual({
      currency: 'CAD',
      amount: '410.00',
      provisional: false,
    });
  });

  it('totals every record the list’s filters keep, never the page’s alone, and follows a filter (R14, E9)', async () => {
    const w = await world();
    await buy(w.s, w.stand, '20', cad('5.50'));
    await lent(w, w.acme, '4');
    await lent(w, w.acme, '2');
    await lent(w, w.northside, '1');
    await raise(w, w.northside, '5');

    const all = await list(w.org.agent, { limit: '1' });
    expect(all.entries).toHaveLength(1);
    expect(all.valueLent).toEqual({
      currency: 'CAD',
      amount: '38.50',
      provisional: false,
    });
    // With the first page alone, as the counts are.
    const next = await list(w.org.agent, {
      limit: '1',
      cursor: all.nextCursor!,
    });
    expect(next.valueLent).toBeNull();

    expect(
      (await list(w.org.agent, { partnerId: w.acme })).valueLent?.amount,
    ).toBe('33.00');
    expect(
      (await list(w.org.agent, { status: 'to_hand_over' })).valueLent?.amount,
    ).toBe('0.00');
    expect(
      (await list(w.org.agent, { search: 'Northside' })).valueLent?.amount,
    ).toBe('5.50');
  });

  it('says it is provisional while the lent stock waits for a cost, and is absent without a base currency (R14, ADR-048)', async () => {
    const w = await world();
    await buy(w.s, w.stand, '10');
    const record = await lent(w, w.acme, '4');
    expect(record.valueLent).toEqual({
      currency: 'CAD',
      amount: '0.00',
      provisional: true,
    });
    expect((await list(w.org.agent)).valueLent?.provisional).toBe(true);

    await resetDatabase(app);
    const none = await world(false);
    await receive(none.org.agent, none.stand, none.s.shelf, '10');
    const unvalued = await lent(none, none.acme, '4');
    expect(unvalued.valueLent).toBeNull();
    expect((await list(none.org.agent)).valueLent).toBeNull();
  });

  it('is left out where the read asks for none, as a partner’s page, which never shows it, though the reader may see costs (review 16)', async () => {
    const w = await world();
    await buy(w.s, w.stand, '10', cad('5.00'));
    await lent(w, w.acme, '4');

    expect((await list(w.org.agent)).valueLent).not.toBeNull();
    expect(
      await list(w.org.agent, { partnerId: w.acme, withoutValue: 'true' }),
    ).not.toHaveProperty('valueLent');
  });

  it('is left out for a reader without costs.view, on the record, the list and Raise and hand over now’s answer (R14, ADR-048)', async () => {
    const w = await world();
    await buy(w.s, w.stand, '10', cad('5.00'));
    const record = await lent(w, w.acme, '4');
    await customRole(
      app,
      w.org.organizationId,
      'Warehouse',
      ROLE_TEMPLATES.warehouse.permissions,
    );
    expect(ROLE_TEMPLATES.warehouse.permissions).not.toContain('costs.view');
    const warehouse = await addMember(
      app,
      w.org,
      'warehouse@alpha.test',
      'Warehouse',
    );

    expect(await read(warehouse, record.id)).not.toHaveProperty('valueLent');
    expect(await list(warehouse)).not.toHaveProperty('valueLent');

    const now = body<{ lentRecord: LentRecord }>(
      await warehouse
        .post('/v1/lent-records/hand-over-now')
        .send({
          partnerId: w.northside,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines: [{ variantId: w.stand, quantity: '1' }],
          fromLocationId: w.main,
        })
        .expect(201),
    ).lentRecord;
    expect(now.status).toBe('lent');
    expect(now).not.toHaveProperty('valueLent');

    const owners = body<{ lentRecord: LentRecord }>(
      await w.org.agent
        .post('/v1/lent-records/hand-over-now')
        .send({
          partnerId: w.northside,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines: [{ variantId: w.stand, quantity: '1' }],
          fromLocationId: w.main,
        })
        .expect(201),
    ).lentRecord;
    expect(owners.valueLent?.amount).toBe('5.00');
  });
});
