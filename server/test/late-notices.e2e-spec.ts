import type { INestApplication } from '@nestjs/common';

import { ROLE_TEMPLATES } from '../src/core/authorization/permissions';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { LateNoticesService } from '../src/modules/loans/late-notices.service';
import { todayFor } from './utils/code-facts';
import {
  addMember,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  customRole,
  registerOrganization,
} from './utils/fixtures';
import { item, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';

type Agent = Awaited<ReturnType<typeof registerOrganization>>['agent'];

interface Notice {
  type: string;
  title: string;
  body: string | null;
  resourceType: string | null;
  resourceId: string | null;
}

/** What every role holds (ADR-080), beside what a test gives it. */
const EVERY_ROLE = ['users.view', 'roles.view', 'organizations.view'];

/** The day `days` after a YYYY-MM-DD day. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Noon in Vancouver, the organization's zone, on a day. */
function noonOn(day: string): Date {
  return new Date(`${day}T20:00:00Z`);
}

/**
 * A record turned late, in the bell (ADR-099, R14), by ADR-085's timer:
 * each time a lent record turns late back, or a borrowed one late to give
 * back, told once, the day after its day and never on it, to whoever may
 * take back, give back or move the day, one notice a kind per person per
 * check; a consignment record past its next report's day in a notice of
 * its own (amended, R15).
 */
describe('Late lent and borrowed records in the bell (e2e)', () => {
  let app: INestApplication;
  let db: Database;
  let notices: LateNoticesService;

  beforeAll(async () => {
    app = await createE2eApp();
    db = app.get<Database>(UNSAFE_GLOBAL_DB);
    notices = app.get(LateNoticesService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(app);
  });

  async function bell(agent: Agent, language = 'en'): Promise<Notice[]> {
    const { entries } = body<{ entries: Notice[] }>(
      await agent
        .get('/v1/notifications')
        .set('Accept-Language', language)
        .expect(200),
    );
    return entries
      .filter((entry) => entry.type.endsWith('_record.late'))
      .map(({ type, title, body: text, resourceType, resourceId }) => ({
        type,
        title,
        body: text,
        resourceType,
        resourceId,
      }));
  }

  /**
   * Acme Retail and Pacific Labs; Main, with Shelf A inside holding 10
   * STAND; the organization's today.
   */
  async function world(slug = 'alpha') {
    const org = await registerOrganization(app, slug);
    await org.agent
      .patch('/v1/organization')
      .send({ timeZone: 'America/Vancouver' })
      .expect(204);
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const labs = await createPartner(org.agent, { name: 'Pacific Labs' });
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
    await receive(org.agent, stand, shelf, '10');
    const today = await todayFor(db, org.organizationId);
    return { org, acme, labs, main, shelf, stand, today };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /** One STAND lent to Acme, handed over, due back in `days`. */
  async function lent(w: World, days: number) {
    const { lentRecord } = body<{
      lentRecord: { id: string; number: string };
    }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, days),
          lines: [{ variantId: w.stand, quantity: '1' }],
        })
        .expect(201),
    );
    await w.org.agent
      .post(`/v1/lent-records/${lentRecord.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    return lentRecord;
  }

  /**
   * One STAND on consignment with Acme, its next report due in `days`:
   * handed over, unless `handOver` is false.
   */
  async function consigned(w: World, days: number, handOver = true) {
    const { lentRecord } = body<{
      lentRecord: { id: string; number: string };
    }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          kind: 'consignment',
          partnerId: w.acme,
          expectedBack: dayFrom(w.today, days),
          lines: [{ variantId: w.stand, quantity: '1' }],
        })
        .expect(201),
    );
    if (handOver) {
      await w.org.agent
        .post(`/v1/lent-records/${lentRecord.id}/hand-over`)
        .send({ fromLocationId: w.main })
        .expect(204);
    }
    return lentRecord;
  }

  /** A moisture analyser borrowed from Pacific Labs, to give back in `days`. */
  async function borrowed(w: World, days: number) {
    return body<{ borrowedRecord: { id: string; number: string } }>(
      await w.org.agent
        .post('/v1/borrowed-records')
        .send({
          partnerId: w.labs,
          purpose: 'to_use',
          giveBackBy: dayFrom(w.today, days),
          lines: [
            {
              description: 'Moisture analyser',
              quantity: '1',
              locationId: w.shelf,
            },
          ],
        })
        .expect(201),
    ).borrowedRecord;
  }

  it('tells a lent record late the day after its day, never on it, once, and again once its moved day passes too (R14, R6)', async () => {
    const w = await world();
    const record = await lent(w, 2);

    expect(await notices.check(noonOn(dayFrom(w.today, 2)))).toBe(0);
    expect(await bell(w.org.agent)).toEqual([]);

    expect(await notices.check(noonOn(dayFrom(w.today, 3)))).toBe(1);
    expect(await notices.check(noonOn(dayFrom(w.today, 4)))).toBe(0);
    expect(await bell(w.org.agent)).toEqual([
      {
        type: 'lent_record.late',
        title: 'LN-000001 is late back',
        body: 'Acme Retail. Take it back, or move the day.',
        resourceType: 'lent_record',
        resourceId: record.id,
      },
    ]);

    // Moved to a later day: no longer late, so its claim clears, and the
    // new day passing is told again.
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/move-day`)
      .send({ expectedBack: dayFrom(w.today, 6), reason: 'The show runs on' })
      .expect(204);
    expect(await notices.check(noonOn(dayFrom(w.today, 4)))).toBe(0);
    expect(await notices.check(noonOn(dayFrom(w.today, 7)))).toBe(1);
    expect(await bell(w.org.agent)).toHaveLength(2);
  });

  it('tells a borrowed record late to give back, in the reader’s language, and opens it (R14, R7)', async () => {
    const w = await world();
    const record = await borrowed(w, 1);

    expect(await notices.check(noonOn(dayFrom(w.today, 2)))).toBe(1);
    expect(await bell(w.org.agent)).toEqual([
      {
        type: 'borrowed_record.late',
        title: 'BW-000001 is late to give back',
        body: 'Pacific Labs. Give it back, or move the day.',
        resourceType: 'borrowed_record',
        resourceId: record.id,
      },
    ]);
    expect((await bell(w.org.agent, 'zh-Hans'))[0]).toMatchObject({
      title: 'BW-000001 逾期未归还',
      body: 'Pacific Labs。请归还，或改期。',
    });
    expect((await bell(w.org.agent, 'fr-CA'))[0]).toMatchObject({
      title: 'BW-000001 : en retard à rendre',
    });
  });

  it('groups several turned late in one check into one notice a kind, naming the first numbers, opening the tab (R14)', async () => {
    const w = await world();
    for (const days of [1, 1, 2, 2]) await lent(w, days);
    await borrowed(w, 1);

    expect(await notices.check(noonOn(dayFrom(w.today, 3)))).toBe(5);
    const told = await bell(w.org.agent);
    expect(told).toHaveLength(2);
    expect(told).toEqual(
      expect.arrayContaining([
        {
          type: 'lent_record.late',
          title: '4 lent records are late back',
          body: 'LN-000001, LN-000002 and 2 more. See them under Late in Lent and borrowed.',
          resourceType: 'lent_records',
          resourceId: null,
        },
        expect.objectContaining({
          type: 'borrowed_record.late',
          resourceType: 'borrowed_record',
        }),
      ]),
    );
  });

  it('tells a consignment record the day after its next report is due, never on it nor while still to hand over, once, and again once its moved day passes too (R15, R8)', async () => {
    const w = await world();
    const record = await consigned(w, 2);
    // Raised, never handed over, its day passed: nothing is at the store.
    await consigned(w, 1, false);

    expect(await notices.check(noonOn(dayFrom(w.today, 2)))).toBe(0);
    expect(await bell(w.org.agent)).toEqual([]);

    expect(await notices.check(noonOn(dayFrom(w.today, 3)))).toBe(1);
    expect(await notices.check(noonOn(dayFrom(w.today, 4)))).toBe(0);
    expect(await bell(w.org.agent)).toEqual([
      {
        type: 'consignment_record.late',
        title: 'CSG-000001 is past its report day',
        body: 'Acme Retail. Report what the store sold, or move the day.',
        resourceType: 'lent_record',
        resourceId: record.id,
      },
    ]);

    // Moved to a later day: its claim clears, and the new day passing is
    // told again.
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/move-day`)
      .send({
        expectedBack: dayFrom(w.today, 6),
        reason: 'The store reports at month end',
      })
      .expect(204);
    expect(await notices.check(noonOn(dayFrom(w.today, 4)))).toBe(0);
    expect(await notices.check(noonOn(dayFrom(w.today, 7)))).toBe(1);
    expect(await bell(w.org.agent)).toHaveLength(2);
  });

  it('tells each consignment record past its day in a notice of its own, never grouped nor as late back, the longest late at the top, in the reader’s language (R15)', async () => {
    const w = await world();
    const later = await consigned(w, 2);
    const earlier = await consigned(w, 1);
    const loan = await lent(w, 1);

    expect(await notices.check(noonOn(dayFrom(w.today, 3)))).toBe(3);
    expect(await bell(w.org.agent)).toEqual([
      {
        type: 'consignment_record.late',
        title: 'CSG-000002 is past its report day',
        body: 'Acme Retail. Report what the store sold, or move the day.',
        resourceType: 'lent_record',
        resourceId: earlier.id,
      },
      {
        type: 'consignment_record.late',
        title: 'CSG-000001 is past its report day',
        body: 'Acme Retail. Report what the store sold, or move the day.',
        resourceType: 'lent_record',
        resourceId: later.id,
      },
      {
        type: 'lent_record.late',
        title: 'LN-000001 is late back',
        body: 'Acme Retail. Take it back, or move the day.',
        resourceType: 'lent_record',
        resourceId: loan.id,
      },
    ]);
    expect((await bell(w.org.agent, 'zh-Hans'))[0]).toMatchObject({
      title: 'CSG-000002 已过对账日',
      body: 'Acme Retail。请登记售出，或改期。',
    });
    expect((await bell(w.org.agent, 'fr-CA'))[0]).toMatchObject({
      title: 'CSG-000002\u00a0: en retard de relevé',
      body: 'Acme Retail. Déclarez les ventes, ou déplacez la date.',
    });
  });

  it('tells whoever may take back or move the day, never one who only sees stock, nor another organization (R14, A3)', async () => {
    const w = await world();
    const other = await world('beta');
    await lent(w, 1);
    await consigned(w, 1);
    await lent(other, 5);
    await customRole(
      app,
      w.org.organizationId,
      'Warehouse',
      ROLE_TEMPLATES.warehouse.permissions,
    );
    await customRole(app, w.org.organizationId, 'Look-up', [
      ...EVERY_ROLE,
      'stock.view',
    ]);
    const warehouse = await addMember(
      app,
      w.org,
      'warehouse@alpha.test',
      'Warehouse',
    );
    const lookUp = await addMember(app, w.org, 'lookup@alpha.test', 'Look-up');

    expect(await notices.check(noonOn(dayFrom(w.today, 2)))).toBe(2);
    expect(await bell(w.org.agent)).toHaveLength(2);
    expect(await bell(warehouse)).toHaveLength(2);
    expect(await bell(lookUp)).toEqual([]);
    expect(await bell(other.org.agent)).toEqual([]);
  });
});
