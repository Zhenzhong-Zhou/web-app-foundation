import type { INestApplication } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  lentRecordLots,
  lentRecords,
  stockLevels,
  stockMovements,
  valuationPools,
} from '../src/database/schema';
import { calendarDay } from '../src/i18n/translate';
import { holdersApart } from '../src/modules/loans/holders-apart';
import { todayFor } from './utils/code-facts';
import {
  addMember,
  addViewer,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  customRole,
  registerOrganization,
} from './utils/fixtures';
import { holderPlaceOf } from './utils/holders';
import { item, order, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';
import { buy, cad, expectBooksToReconcile, lotIdOf } from './utils/valuation';

type Org = Awaited<ReturnType<typeof registerOrganization>>;

interface RecordLot {
  lotId: string | null;
  lotCode: string | null;
  expiresAt: string | null;
  quantity: string;
  expired: boolean;
  expiresBeforeDue: boolean;
}

interface LentRecord {
  id: string;
  number: string;
  status: string;
  expectedBack: string;
  freeNow?: string | null;
  fromLocationId: string | null;
  handedOverAt: string | null;
  handedOverByName: string | null;
  receivedBy: string | null;
  lines: {
    id: string;
    sku: string;
    quantity: string;
    askedLotId: string | null;
    askedLotCode: string | null;
    freeNow: string | null;
    lots: RecordLot[];
  }[];
}

interface Pile {
  lotId: string | null;
  lotCode: string | null;
  expiresAt: string | null;
  locationId: string;
  locationName: string | null;
  locationPath: string[];
  onHand: string;
  take: string;
  expired: boolean;
  expiresBeforeDue: boolean;
  asked: boolean;
}

interface PlanLine {
  lineId: string;
  sku: string;
  quantity: string;
  tracksLots: boolean;
  askedLot: {
    lotId: string;
    lotCode: string;
    held: string;
    rest: string;
  } | null;
  piles: Pile[];
  shortBy: string | null;
  lasting: string | null;
  expiresBeforeDue: string | null;
  expired: string | null;
  heldForSales: {
    takeable: string;
    held: string;
    orders: { id: string; number: string }[];
  } | null;
}

/** The day `days` after a YYYY-MM-DD day, before it when negative. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function message(res: { body: unknown }): string {
  return body<{ message: string }>(res).message;
}

/**
 * Hand over and its undo (ADR-099, R3, E10, E11; S6a, S8a, S11a): the
 * proposal from a site, earliest expiry first, never an expired lot nor
 * one that expires before the day expected back; Hand over once and whole,
 * each lot to the holder's place as a transfer naming the record, refused
 * where the shelf holds less or the goods are held; its undo by the
 * movements it wrote; and the walk that holds every holder's place to its
 * records.
 */
describe('Lent records handed over (e2e)', () => {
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
   * Acme Retail; Main, a site with Shelf A and Shelf B inside and
   * Quarantine, not available; BOTTLE by lot and STAND without lots, both
   * empty; the organization's today.
   */
  async function world(slug = 'alpha') {
    const org = await registerOrganization(app, slug);
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const shelfA = await createLocation(org.agent, {
      type: 'shelf',
      name: 'Shelf A',
      parentId: main,
    });
    const shelfB = await createLocation(org.agent, {
      type: 'shelf',
      name: 'Shelf B',
      parentId: main,
    });
    const quarantine = await createLocation(org.agent, {
      type: 'shelf',
      name: 'Quarantine',
      parentId: main,
    });
    await org.agent
      .patch(`/v1/locations/${quarantine}`)
      .send({ isAvailable: false })
      .expect(204);
    const bottle = await item(org.agent, 'BOTTLE', true);
    const stand = await item(org.agent, 'STAND');
    const today = await todayFor(db, org.organizationId);
    return {
      org,
      acme,
      main,
      shelfA,
      shelfB,
      quarantine,
      bottle,
      stand,
      today,
    };
  }

  type World = Awaited<ReturnType<typeof world>>;

  async function raise(
    w: World,
    lines: { variantId: string; quantity: string; askedLotId?: string }[],
    changes: Record<string, unknown> = {},
  ) {
    return body<{ lentRecord: LentRecord }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines,
          ...changes,
        })
        .expect(201),
    ).lentRecord;
  }

  async function read(org: Org, id: string) {
    return body<{ lentRecord: LentRecord }>(
      await org.agent.get(`/v1/lent-records/${id}`).expect(200),
    ).lentRecord;
  }

  async function plan(org: Org, id: string, fromLocationId: string) {
    return body<{ handOver: { expectedBack: string; lines: PlanLine[] } }>(
      await org.agent
        .get(`/v1/lent-records/${id}/hand-over`)
        .query({ fromLocationId })
        .expect(200),
    ).handOver;
  }

  /** Each pile of the organization, by place, item and lot. */
  async function piles(org: Org) {
    return db
      .select({
        locationId: stockLevels.locationId,
        variantId: stockLevels.variantId,
        lotId: stockLevels.lotId,
        quantity: stockLevels.quantity,
      })
      .from(stockLevels)
      .where(eq(stockLevels.organizationId, org.organizationId))
      .orderBy(
        asc(stockLevels.locationId),
        asc(stockLevels.variantId),
        asc(stockLevels.lotId),
      );
  }

  /** What the organization's pools hold, to the cent. */
  async function valueOf(org: Org) {
    const [row] = await db
      .select({ value: sql<string>`coalesce(sum(value), 0)::text` })
      .from(valuationPools)
      .where(eq(valuationPools.organizationId, org.organizationId));
    return row.value;
  }

  async function codeRow(org: Org, variantId: string) {
    const rows = body<{
      entries: {
        variantId: string;
        onHand: string;
        usable: string;
        free: string;
        lent: string;
      }[];
    }>(await org.agent.get('/v1/stock/by-code').expect(200)).entries;
    return rows.find((row) => row.variantId === variantId)!;
  }

  /** Bottle's lots at Main: one expired, one short of the day back, two that last. */
  async function bottleLots(w: World) {
    await receive(w.org.agent, w.bottle, w.shelfA, '3', {
      code: 'B-OLD',
      expiresAt: dayFrom(w.today, -1),
    });
    await receive(w.org.agent, w.bottle, w.shelfA, '5', {
      code: 'B-SHORT',
      expiresAt: dayFrom(w.today, 5),
    });
    await receive(w.org.agent, w.bottle, w.shelfA, '4', {
      code: 'B-DUE',
      expiresAt: dayFrom(w.today, 10),
    });
    await receive(w.org.agent, w.bottle, w.shelfB, '20', {
      code: 'B-LONG',
      expiresAt: dayFrom(w.today, 60),
    });
  }

  it('proposes each line’s lots from a site, earliest expiry first, naming the expired lot and the one that expires before the day expected back, the lot whose day is that day proposed (R3, S6a, S11a)', async () => {
    const w = await world();
    await bottleLots(w);
    await receive(w.org.agent, w.stand, w.shelfB, '3');
    const record = await raise(w, [
      { variantId: w.bottle, quantity: '6' },
      { variantId: w.stand, quantity: '2' },
    ]);

    const proposal = await plan(w.org, record.id, w.main);
    expect(proposal.expectedBack).toBe(dayFrom(w.today, 10));
    const [bottle, stand] = proposal.lines;

    expect(
      bottle.piles.map((pile) => [
        pile.lotCode,
        pile.take,
        pile.expired,
        pile.expiresBeforeDue,
      ]),
    ).toEqual([
      ['B-DUE', '4.0000', false, false],
      ['B-LONG', '2.0000', false, false],
      ['B-SHORT', '0', false, true],
      ['B-OLD', '0', true, false],
    ]);
    expect(bottle).toMatchObject({
      tracksLots: true,
      shortBy: null,
      lasting: '24.0000',
      expiresBeforeDue: '5.0000',
      expired: '3.0000',
    });
    expect(bottle.piles[0]).toMatchObject({
      locationId: w.shelfA,
      locationName: 'Shelf A',
      locationPath: ['Main'],
    });

    expect(stand).toMatchObject({
      tracksLots: false,
      shortBy: null,
      lasting: null,
      piles: [
        {
          lotId: null,
          locationId: w.shelfB,
          onHand: '3.0000',
          take: '2.0000',
          expiresBeforeDue: false,
        },
      ],
    });
  });

  it('proposes a line short where too few lots last, says how many do, and refuses Hand over until the rest is chosen by hand, that lot then warned of on the record’s line (S8a)', async () => {
    const w = await world();
    await bottleLots(w);
    const record = await raise(w, [{ variantId: w.bottle, quantity: '30' }]);
    // Due back in 90 days, after every lot there expires: none lasts.
    const none = await raise(w, [{ variantId: w.bottle, quantity: '2' }], {
      expectedBack: dayFrom(w.today, 90),
    });
    const [nothing] = (await plan(w.org, none.id, w.main)).lines;
    expect(nothing).toMatchObject({
      lasting: '0',
      shortBy: '2.0000',
      expiresBeforeDue: '29.0000',
      expired: '3.0000',
    });
    expect(nothing.piles.every((pile) => pile.take === '0')).toBe(true);

    const [line] = (await plan(w.org, record.id, w.main)).lines;
    expect(line).toMatchObject({
      lasting: '24.0000',
      shortBy: '6.0000',
      expiresBeforeDue: '5.0000',
    });

    const before = await piles(w.org);
    const refused = await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(409);
    expect(message(refused)).toBe(
      said('en', 'loans.handOver.tooFewLast', {
        sku: 'BOTTLE',
        count: '24',
        quantity: '30',
        due: calendarDay(dayFrom(w.today, 10)),
        rest: '6',
      }),
    );
    expect(await piles(w.org)).toEqual(before);

    const lotIds: Record<string, string | null> = Object.fromEntries(
      line.piles.map((pile) => [pile.lotCode ?? '', pile.lotId]),
    );
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({
        fromLocationId: w.main,
        byHand: [
          {
            lineId: line.lineId,
            lotId: lotIds['B-DUE'],
            locationId: w.shelfA,
            quantity: '4',
          },
          {
            lineId: line.lineId,
            lotId: lotIds['B-LONG'],
            locationId: w.shelfB,
            quantity: '20',
          },
          {
            lineId: line.lineId,
            lotId: lotIds['B-SHORT'],
            locationId: w.shelfA,
            quantity: '5',
          },
          {
            lineId: line.lineId,
            lotId: lotIds['B-OLD'],
            locationId: w.shelfA,
            quantity: '1',
          },
        ],
      })
      .expect(204);

    const lent = await read(w.org, record.id);
    expect(lent.status).toBe('lent');
    expect(
      lent.lines[0].lots.map((lot) => [
        lot.lotCode,
        lot.quantity,
        lot.expired,
        lot.expiresBeforeDue,
      ]),
    ).toEqual([
      ['B-OLD', '1.0000', true, false],
      ['B-SHORT', '5.0000', false, true],
      ['B-DUE', '4.0000', false, false],
      ['B-LONG', '20.0000', false, false],
    ]);
  });

  it('leaves no lot out but the expired once the day expected back has passed, and works the line’s warning out again from the day (S11a)', async () => {
    const w = await world();
    await bottleLots(w);
    const record = await raise(w, [{ variantId: w.bottle, quantity: '10' }]);
    await db
      .update(lentRecords)
      .set({ expectedBack: dayFrom(w.today, -2) })
      .where(eq(lentRecords.id, record.id));

    const [line] = (await plan(w.org, record.id, w.main)).lines;
    expect(
      line.piles.map((pile) => [
        pile.lotCode,
        pile.take,
        pile.expiresBeforeDue,
      ]),
    ).toEqual([
      ['B-SHORT', '5.0000', false],
      ['B-DUE', '4.0000', false],
      ['B-LONG', '1.0000', false],
      ['B-OLD', '0', false],
    ]);
    expect(line).toMatchObject({ shortBy: null, expiresBeforeDue: null });

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    expect(
      (await read(w.org, record.id)).lines[0].lots.every(
        (lot) => !lot.expiresBeforeDue,
      ),
    ).toBe(true);

    // The day moved on: B-SHORT now expires before it is due back.
    await db
      .update(lentRecords)
      .set({ expectedBack: dayFrom(w.today, 10) })
      .where(eq(lentRecords.id, record.id));
    const warned = (await read(w.org, record.id)).lines[0].lots.filter(
      (lot) => lot.expiresBeforeDue,
    );
    expect(warned.map((lot) => lot.lotCode)).toEqual(['B-SHORT']);
  });

  it('hands over once and whole: the shelf falls and the holder’s place rises, On hand and Stock value stay to the cent, Usable and Free fall by what left, each lot a transfer naming the record; Received by kept and corrected (R3, E4)', async () => {
    const w = await world();
    await w.org.agent
      .patch('/v1/organization')
      .send({ baseCurrency: 'CAD' })
      .expect(204);
    const supplier = await createPartner(w.org.agent, {
      name: 'Harbour Supply',
    });
    const s = { agent: w.org.agent, supplier, shelf: w.shelfA };
    await buy(s, w.bottle, '10', cad('5.00'), { code: 'B-1' });
    await buy(s, w.bottle, '10', cad('6.00'), { code: 'B-2' });
    await buy(s, w.stand, '10', cad('5.00'));
    await buy(s, w.stand, '10', cad('6.00'));
    const record = await raise(w, [
      { variantId: w.bottle, quantity: '14' },
      { variantId: w.stand, quantity: '4' },
    ]);

    const value = await valueOf(w.org);
    const bottleBefore = await codeRow(w.org, w.bottle);
    const standBefore = await codeRow(w.org, w.stand);

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main, receivedBy: 'Li Wei' })
      .expect(204);

    expect(await valueOf(w.org)).toBe(value);
    const bottle = await codeRow(w.org, w.bottle);
    const stand = await codeRow(w.org, w.stand);
    expect(bottle).toMatchObject({
      onHand: bottleBefore.onHand,
      usable: '6.0000',
      free: '6.0000',
      lent: '14.0000',
    });
    expect(stand).toMatchObject({
      onHand: standBefore.onHand,
      usable: '16.0000',
      free: '16.0000',
      lent: '4.0000',
    });

    const holder = await holderPlaceOf(app, w.org, w.acme);
    const moved = await db
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.organizationId, w.org.organizationId),
          eq(stockMovements.referenceType, 'lent_record'),
        ),
      )
      .orderBy(asc(stockMovements.sku), asc(stockMovements.quantity));
    expect(
      moved.map((movement) => [
        movement.sku,
        movement.reason,
        movement.fromLocationId,
        movement.toLocationId,
        movement.quantity,
        movement.referenceId,
      ]),
    ).toEqual([
      ['BOTTLE', 'transfer', w.shelfA, holder, '4.0000', record.id],
      ['BOTTLE', 'transfer', w.shelfA, holder, '10.0000', record.id],
      ['STAND', 'transfer', w.shelfA, holder, '4.0000', record.id],
    ]);
    const atHolder = (await piles(w.org)).filter(
      (pile) => pile.locationId === holder,
    );
    expect(atHolder.map((pile) => pile.quantity).sort()).toEqual([
      '10.0000',
      '4.0000',
      '4.0000',
    ]);

    const lent = await read(w.org, record.id);
    expect(lent).toMatchObject({
      status: 'lent',
      fromLocationId: w.main,
      receivedBy: 'Li Wei',
    });
    expect(lent.handedOverAt).not.toBeNull();
    expect(lent.lines.map((line) => line.freeNow)).toEqual([null, null]);
    expect(
      lent.lines[0].lots.map((lot) => [lot.lotCode, lot.quantity]),
    ).toEqual([
      ['B-1', '10.0000'],
      ['B-2', '4.0000'],
    ]);
    expect(lent.lines[1].lots).toEqual([
      expect.objectContaining({ lotId: null, quantity: '4.0000' }),
    ]);

    await w.org.agent
      .patch(`/v1/lent-records/${record.id}/hand-over`)
      .send({ receivedBy: 'Li W.' })
      .expect(204);
    expect((await read(w.org, record.id)).receivedBy).toBe('Li W.');

    const again = await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(409);
    expect(message(again)).toBe(
      said('en', 'loans.handOver.notToHandOver', {
        kind: 'loan',
        number: record.number,
        status: 'lent',
      }),
    );
  });

  it('refuses at the line, nothing moved: stock held for a confirmed sale, naming it and how many can go; less than the record lends; a shelf holding less; lots chosen by hand that are not the item’s or do not add up (R3)', async () => {
    const w = await world();
    await receive(w.org.agent, w.stand, w.shelfA, '10');
    await bottleLots(w);
    const before = await piles(w.org);

    // Less than the record lends, with nothing held yet.
    const more = await raise(w, [{ variantId: w.stand, quantity: '12' }]);
    const moreRes = await w.org.agent
      .post(`/v1/lent-records/${more.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(409);
    expect(message(moreRes)).toBe(
      said('en', 'loans.handOver.tooFewThere', {
        kind: 'loan',
        sku: 'STAND',
        count: '10',
        place: 'Main',
        now: 'no',
      }),
    );
    // Raise and hand over now has no record to edit yet (K7).
    const nowRes = await w.org.agent
      .post('/v1/lent-records/hand-over-now')
      .send({
        partnerId: w.acme,
        purpose: 'show',
        expectedBack: dayFrom(w.today, 10),
        lines: [{ variantId: w.stand, quantity: '12' }],
        fromLocationId: w.main,
      })
      .expect(409);
    expect(message(nowRes)).toBe(
      'Only 10 of STAND can go from Main. Lend 10 instead, or wait for stock.',
    );

    const customer = await createPartner(w.org.agent, {
      name: 'Northside Pharmacy',
    });
    const sale = await order(w.org.agent, 'sale', customer, w.stand, '8');

    const held = await raise(w, [{ variantId: w.stand, quantity: '5' }]);
    const heldRes = await w.org.agent
      .post(`/v1/lent-records/${held.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(409);
    expect(message(heldRes)).toBe(
      said('en', 'loans.handOver.held', {
        kind: 'loan',
        sku: 'STAND',
        takeable: '2',
        held: '8',
        orders: [sale.number],
        count: 'one',
        now: 'no',
      }),
    );

    const bottleRecord = await raise(w, [
      { variantId: w.bottle, quantity: '4' },
    ]);
    const [line] = bottleRecord.lines;
    const [planned] = (await plan(w.org, bottleRecord.id, w.main)).lines;
    const lotId = (code: string) =>
      planned.piles.find((pile) => pile.lotCode === code)!.lotId;

    const shelfRes = await w.org.agent
      .post(`/v1/lent-records/${bottleRecord.id}/hand-over`)
      .send({
        fromLocationId: w.main,
        byHand: [
          {
            lineId: line.id,
            lotId: lotId('B-DUE'),
            locationId: w.shelfB,
            quantity: '4',
          },
        ],
      })
      .expect(409);
    expect(message(shelfRes)).toBe(
      said('en', 'loans.handOver.shelfShort', {
        place: 'Main › Shelf B',
        onHand: '0',
        sku: 'BOTTLE',
        lot: 'B-DUE',
        tracked: 'yes',
        quantity: '4',
      }),
    );

    const offRes = await w.org.agent
      .post(`/v1/lent-records/${bottleRecord.id}/hand-over`)
      .send({
        fromLocationId: w.main,
        byHand: [
          {
            lineId: line.id,
            lotId: lotId('B-DUE'),
            locationId: w.shelfA,
            quantity: '3',
          },
        ],
      })
      .expect(400);
    expect(message(offRes)).toBe(
      said('en', 'loans.handOver.notCovered', {
        kind: 'loan',
        sku: 'BOTTLE',
        picked: '3',
        number: bottleRecord.number,
        quantity: '4',
      }),
    );

    const noLot = await w.org.agent
      .post(`/v1/lent-records/${bottleRecord.id}/hand-over`)
      .send({
        fromLocationId: w.main,
        byHand: [{ lineId: line.id, locationId: w.shelfA, quantity: '4' }],
      })
      .expect(400);
    expect(message(noLot)).toBe(
      said('en', 'loans.handOver.lotOfItem', { sku: 'BOTTLE', tracked: 'yes' }),
    );

    expect(await piles(w.org)).toEqual(before);
    expect(
      await db
        .select()
        .from(lentRecordLots)
        .where(eq(lentRecordLots.organizationId, w.org.organizationId)),
    ).toEqual([]);
  });

  it('refuses in Raise and hand over now, in words that name no record, lots chosen by hand that do not add up and a lot of another item, saving nothing (2nd 4)', async () => {
    const w = await world();
    await bottleLots(w);
    const jar = await item(w.org.agent, 'JAR', true);
    await receive(w.org.agent, jar, w.shelfA, '6', {
      code: 'J-1',
      expiresAt: dayFrom(w.today, 60),
    });
    const now = (byHand: Record<string, unknown>[]) =>
      w.org.agent
        .post('/v1/lent-records/hand-over-now')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines: [{ variantId: w.bottle, quantity: '4' }],
          fromLocationId: w.main,
          byHand,
        })
        .expect(400);

    const short = await now([
      {
        lineId: w.bottle,
        lotId: await lotIdOf(db, 'B-DUE'),
        locationId: w.shelfA,
        quantity: '3',
      },
    ]);
    expect(message(short)).toBe(
      'What you chose for BOTTLE adds up to 3, not 4. Choose the other 1, or lend 3.',
    );
    expect(body<{ details: unknown }>(short).details).toEqual({
      lineId: w.bottle,
    });

    const other = await now([
      {
        lineId: w.bottle,
        lotId: await lotIdOf(db, 'J-1'),
        locationId: w.shelfA,
        quantity: '4',
      },
    ]);
    expect(message(other)).toBe(
      'Lot J-1 belongs to JAR, not BOTTLE. Choose a lot of BOTTLE for this line.',
    );

    expect(
      await db
        .select({ id: lentRecords.id })
        .from(lentRecords)
        .where(eq(lentRecords.organizationId, w.org.organizationId)),
    ).toEqual([]);
  });

  it('refuses in Raise and hand over now lots chosen for an item not among the lines, naming the item and no record (S61a)', async () => {
    const w = await world();
    await bottleLots(w);
    const jar = await item(w.org.agent, 'JAR', true);
    await receive(w.org.agent, jar, w.shelfA, '6', {
      code: 'J-1',
      expiresAt: dayFrom(w.today, 60),
    });

    const refused = await w.org.agent
      .post('/v1/lent-records/hand-over-now')
      .send({
        partnerId: w.acme,
        purpose: 'show',
        expectedBack: dayFrom(w.today, 10),
        lines: [{ variantId: w.bottle, quantity: '4' }],
        fromLocationId: w.main,
        byHand: [
          {
            lineId: jar,
            lotId: await lotIdOf(db, 'J-1'),
            locationId: w.shelfA,
            quantity: '4',
          },
        ],
      })
      .expect(400);
    expect(message(refused)).toBe(
      'JAR is not one of the items you are lending. Remove its lots, or add a line for it.',
    );
    expect(
      await db
        .select({ id: lentRecords.id })
        .from(lentRecords)
        .where(eq(lentRecords.organizationId, w.org.organizationId)),
    ).toEqual([]);
  });

  it('names the line it refuses by its id, never by its code in the words: VITC-1000 beside VITC-100, at Hand over, Raise and hand over now and Take back (review 11)', async () => {
    const w = await world();
    const short = await item(w.org.agent, 'VITC-100');
    const long = await item(w.org.agent, 'VITC-1000');
    await receive(w.org.agent, short, w.shelfA, '10');
    await receive(w.org.agent, long, w.shelfA, '2');
    const lines = [
      { variantId: short, quantity: '5' },
      { variantId: long, quantity: '6' },
    ];
    type Refusal = {
      code?: string;
      details?: { lineId?: string; lotId?: string };
    };

    const record = await raise(w, lines);
    const shortLine = record.lines.find((one) => one.sku === 'VITC-100')!;
    const longLine = record.lines.find((one) => one.sku === 'VITC-1000')!;
    const refused = await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(409);
    expect(message(refused)).toContain('VITC-1000');
    expect(body<Refusal>(refused)).toMatchObject({
      code: 'loan_line_refused',
      details: { lineId: longLine.id },
    });

    // Before the record exists, its lines are its items (planNow).
    const now = await w.org.agent
      .post('/v1/lent-records/hand-over-now')
      .send({
        partnerId: w.acme,
        purpose: 'show',
        expectedBack: dayFrom(w.today, 10),
        lines,
        fromLocationId: w.main,
      })
      .expect(409);
    expect(body<Refusal>(now)).toMatchObject({
      code: 'loan_line_refused',
      details: { lineId: long },
    });

    // Handed over at 2 of VITC-1000, then too many taken back.
    await w.org.agent
      .patch(`/v1/lent-records/${record.id}`)
      .send({
        lines: [
          { id: shortLine.id, variantId: short, quantity: '5' },
          { id: longLine.id, variantId: long, quantity: '2' },
        ],
      })
      .expect(204);
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    const over = await w.org.agent
      .post(`/v1/lent-records/${record.id}/take-back`)
      .send({
        piles: [
          {
            lineId: longLine.id,
            quantity: '3',
            condition: 'good',
            toLocationId: w.shelfA,
          },
        ],
      })
      .expect(409);
    expect(body<Refusal>(over)).toMatchObject({
      code: 'loan_line_refused',
      details: { lineId: longLine.id },
    });
  });

  it('names the line and the lot it refuses by their ids at Take back and Close, and the line at Give back and Lost or damaged here (review 11, 2nd 14)', async () => {
    const w = await world();
    await receive(w.org.agent, w.bottle, w.shelfA, '10', {
      code: 'B-1',
      expiresAt: dayFrom(w.today, 60),
    });
    const lotId = await lotIdOf(db, 'B-1');
    const record = await raise(w, [{ variantId: w.bottle, quantity: '4' }]);
    const [line] = record.lines;
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    type Refusal = {
      code?: string;
      details?: { lineId?: string; lotId?: string };
    };
    const atLotOfLine = { lineId: line.id, lotId };

    const back = await w.org.agent
      .post(`/v1/lent-records/${record.id}/take-back`)
      .send({
        piles: [
          {
            lineId: line.id,
            lotId,
            quantity: '5',
            condition: 'good',
            toLocationId: w.shelfA,
          },
        ],
      })
      .expect(409);
    expect(body<Refusal>(back)).toEqual(
      expect.objectContaining({
        code: 'loan_line_refused',
        details: atLotOfLine,
      }),
    );
    const closed = await w.org.agent
      .post(`/v1/lent-records/${record.id}/close`)
      .send({
        piles: [
          {
            lineId: line.id,
            lotId,
            quantity: '5',
            outcome: 'lost',
            note: 'Not found after the show',
          },
        ],
      })
      .expect(409);
    expect(body<Refusal>(closed)).toEqual(
      expect.objectContaining({
        code: 'loan_line_refused',
        details: atLotOfLine,
      }),
    );

    const borrowed = body<{
      borrowedRecord: { id: string; lines: { id: string }[] };
    }>(
      await w.org.agent
        .post('/v1/borrowed-records')
        .send({
          partnerId: w.acme,
          purpose: 'to_use',
          giveBackBy: dayFrom(w.today, 10),
          lines: [{ variantId: w.stand, quantity: '3', locationId: w.shelfA }],
        })
        .expect(201),
    ).borrowedRecord;
    const borrowedLine = borrowed.lines[0].id;
    for (const [path, more] of [
      ['give-back', {}],
      [
        'lost-or-damaged',
        { whatHappened: 'Dropped in the van', ownerToldOn: w.today },
      ],
    ] as const) {
      const over = await w.org.agent
        .post(`/v1/borrowed-records/${borrowed.id}/${path}`)
        .send({ lines: [{ lineId: borrowedLine, quantity: '4' }], ...more })
        .expect(409);
      expect(body<Refusal>(over), path).toEqual(
        expect.objectContaining({
          code: 'loan_line_refused',
          details: { lineId: borrowedLine },
        }),
      );
    }
  });

  it('proposes no more of an item than confirmed sales leave free, the rest short for that reason; the place’s figure falls with it, and the refusal before and after the button is one, ending as Raise and hand over now needs (K31, S39a)', async () => {
    const w = await world();
    await receive(w.org.agent, w.stand, w.shelfA, '50');
    const customer = await createPartner(w.org.agent, {
      name: 'Northside Pharmacy',
    });
    const sale = await order(w.org.agent, 'sale', customer, w.stand, '40');
    const record = await raise(w, [{ variantId: w.stand, quantity: '20' }]);
    const [line] = record.lines;

    const [planned] = (await plan(w.org, record.id, w.main)).lines;
    expect(planned.piles.map((pile) => pile.take)).toEqual(['10.0000']);
    expect(planned.shortBy).toBe('10.0000');
    expect(planned.heldForSales).toEqual({
      takeable: '10.0000',
      held: '40.0000',
      // Each by its id too, so the dialog can link it (K31's dialog half).
      orders: [{ id: sale.id, number: sale.number }],
    });
    const places = body<{
      places: { locationId: string; lines: { canHandOver: string }[] }[];
    }>(
      await w.org.agent
        .get(`/v1/lent-records/${record.id}/hand-over/places`)
        .expect(200),
    ).places;
    expect(places.length).toBeGreaterThan(0);
    for (const place of places) {
      expect(place.lines[0].canHandOver).toBe('10.0000');
    }

    const words = (now: 'yes' | 'no') =>
      said('en', 'loans.handOver.held', {
        kind: 'loan',
        sku: 'STAND',
        takeable: '10',
        held: '40',
        orders: [sale.number],
        count: 'one',
        now,
      });
    const refused = await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(409);
    expect(message(refused)).toBe(words('no'));
    expect(message(refused)).toBe(
      'Only 10 of STAND can go: 40 are held for ' +
        sale.number +
        '. Ship that order first, or edit the record to what can go.',
    );
    expect(body<{ details: unknown }>(refused).details).toEqual({
      lineId: line.id,
    });
    const now = await w.org.agent
      .post('/v1/lent-records/hand-over-now')
      .send({
        partnerId: w.acme,
        purpose: 'show',
        expectedBack: dayFrom(w.today, 10),
        lines: [{ variantId: w.stand, quantity: '20' }],
        fromLocationId: w.main,
      })
      .expect(409);
    expect(message(now)).toBe(words('yes'));

    // Edited to what can go, it hands over.
    await w.org.agent
      .patch(`/v1/lent-records/${record.id}`)
      .send({ lines: [{ id: line.id, variantId: w.stand, quantity: '10' }] })
      .expect(204);
    const [whole] = (await plan(w.org, record.id, w.main)).lines;
    expect(whole.shortBy).toBeNull();
    expect(whole.heldForSales).toBeNull();
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
  });

  it('lists orders confirmed at the same moment as the holds share them out, the later id first (2nd, ordersShort’s tie-break)', async () => {
    const w = await world();
    await receive(w.org.agent, w.stand, w.shelfA, '10');
    const customer = await createPartner(w.org.agent, {
      name: 'Northside Pharmacy',
    });
    const first = await order(w.org.agent, 'sale', customer, w.stand, '5');
    const second = await order(w.org.agent, 'sale', customer, w.stand, '5');
    // Confirmed at the same moment: the holds then share out by id.
    await db.execute(sql`
      update orders set confirmed_at = '2026-12-01T18:00:00Z'
      where id in (${first.id}::uuid, ${second.id}::uuid)
    `);
    const record = await raise(w, [{ variantId: w.stand, quantity: '10' }]);

    const [line] = (await plan(w.org, record.id, w.main)).lines;
    const later = first.id > second.id ? first : second;
    const earlier = later === first ? second : first;
    expect(line.heldForSales?.orders).toEqual([
      { id: later.id, number: later.number },
      { id: earlier.id, number: earlier.number },
    ]);
  });

  it('names each held line’s own orders, read for every line at once (C4)', async () => {
    const w = await world();
    const banner = await item(w.org.agent, 'BANNER');
    await receive(w.org.agent, w.stand, w.shelfA, '50');
    await receive(w.org.agent, banner, w.shelfA, '10');
    const customer = await createPartner(w.org.agent, {
      name: 'Northside Pharmacy',
    });
    const stands = await order(w.org.agent, 'sale', customer, w.stand, '40');
    const banners = await order(w.org.agent, 'sale', customer, banner, '10');
    const record = await raise(w, [
      { variantId: w.stand, quantity: '20' },
      { variantId: banner, quantity: '5' },
    ]);

    const lines = (await plan(w.org, record.id, w.main)).lines;
    const ordersOf = (sku: string) =>
      lines.find((line) => line.sku === sku)?.heldForSales?.orders;
    expect(ordersOf('STAND')).toEqual([
      { id: stands.id, number: stands.number },
    ]);
    expect(ordersOf('BANNER')).toEqual([
      { id: banners.id, number: banners.number },
    ]);
  });

  it('names the orders that hold stock only to a reader who may open orders; to others the line and the refusal say confirmed orders (2nd 19, S55a)', async () => {
    const w = await world();
    await receive(w.org.agent, w.stand, w.shelfA, '50');
    const customer = await createPartner(w.org.agent, {
      name: 'Northside Pharmacy',
    });
    const sale = await order(w.org.agent, 'sale', customer, w.stand, '40');
    const record = await raise(w, [{ variantId: w.stand, quantity: '20' }]);
    await customRole(app, w.org.organizationId, 'Mover', [
      'stock.view',
      'stock.move',
      'locations.view',
    ]);
    const mover = await addMember(app, w.org, 'mover@example.com', 'Mover');

    // The Owner, who may open orders: each by its number and id.
    const [owners] = (await plan(w.org, record.id, w.main)).lines;
    expect(owners.heldForSales?.orders).toEqual([
      { id: sale.id, number: sale.number },
    ]);

    // The Mover: none of them, and words that name none.
    const [movers] = body<{ handOver: { lines: PlanLine[] } }>(
      await mover
        .get(`/v1/lent-records/${record.id}/hand-over`)
        .query({ fromLocationId: w.main })
        .expect(200),
    ).handOver.lines;
    expect(movers.heldForSales).toEqual({
      takeable: '10.0000',
      held: '40.0000',
      orders: [],
    });
    const refused = await mover
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(409);
    expect(message(refused)).toBe(
      'Only 10 of STAND can go: 40 are held for confirmed orders. Ship those orders first, or edit the record to what can go.',
    );
    expect(message(refused)).not.toContain(sale.number);
    const byHand = await mover
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({
        fromLocationId: w.main,
        byHand: [
          {
            lineId: record.lines[0].id,
            locationId: w.shelfA,
            quantity: '20',
          },
        ],
      })
      .expect(409);
    expect(message(byHand)).not.toContain(sale.number);
  });

  it('lets goods no sale may be promised leave by hand though sales hold every usable one: an expired lot, and a lot at a place not available (K31, S39a)', async () => {
    const w = await world();
    await bottleLots(w);
    await w.org.agent
      .post('/v1/stock/movements')
      .send({
        variantId: w.bottle,
        lotId: await lotIdOf(db, 'B-LONG'),
        fromLocationId: w.shelfB,
        toLocationId: w.quarantine,
        quantity: '2',
        reason: 'transfer',
      })
      .expect(201);
    const customer = await createPartner(w.org.agent, {
      name: 'Northside Pharmacy',
    });
    // Every usable one held: 5 + 4 + 18.
    await order(w.org.agent, 'sale', customer, w.bottle, '27');
    const record = await raise(w, [{ variantId: w.bottle, quantity: '5' }]);
    const [line] = record.lines;
    const [planned] = (await plan(w.org, record.id, w.main)).lines;
    expect(planned.heldForSales).toMatchObject({ takeable: '0.0000' });

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({
        fromLocationId: w.main,
        byHand: [
          {
            lineId: line.id,
            lotId: await lotIdOf(db, 'B-OLD'),
            locationId: w.shelfA,
            quantity: '3',
          },
          {
            lineId: line.id,
            lotId: await lotIdOf(db, 'B-LONG'),
            locationId: w.quarantine,
            quantity: '2',
          },
        ],
      })
      .expect(204);
    expect((await read(w.org, record.id)).status).toBe('lent');
  });

  /** Take from's places for a record, each with its figures. */
  async function placesOf(org: Org, id: string) {
    return body<{
      places: {
        locationId: string;
        byHandOnly: boolean;
        lines: { canHandOver: string; byHand: string }[];
      }[];
    }>(
      await org.agent
        .get(`/v1/lent-records/${id}/hand-over/places`)
        .expect(200),
    ).places;
  }

  it('keeps a shelf whose item sales hold in full a place the lots are proposed from, its figure 0, the held line said before the button, never By hand only (2nd 1)', async () => {
    const w = await world();
    await receive(w.org.agent, w.bottle, w.shelfB, '20', {
      code: 'B-LONG',
      expiresAt: dayFrom(w.today, 60),
    });
    const customer = await createPartner(w.org.agent, {
      name: 'Northside Pharmacy',
    });
    const sale = await order(w.org.agent, 'sale', customer, w.bottle, '20');
    const record = await raise(w, [{ variantId: w.bottle, quantity: '5' }]);

    const shelf = (await placesOf(w.org, record.id)).find(
      (place) => place.locationId === w.shelfB,
    );
    expect(shelf).toMatchObject({
      byHandOnly: false,
      lines: [{ canHandOver: '0.0000' }],
    });

    const [planned] = (await plan(w.org, record.id, w.shelfB)).lines;
    expect(planned.shortBy).toBe('5.0000');
    expect(planned.heldForSales).toEqual({
      takeable: '0.0000',
      held: '20.0000',
      orders: [{ id: sale.id, number: sale.number }],
    });
  });

  it('says a place’s own shortfall, not the holds’, where the place holds less than sales leave free (2nd 2)', async () => {
    const w = await world();
    const north = await createLocation(w.org.agent, {
      type: 'site',
      name: 'North',
    });
    const northShelf = await createLocation(w.org.agent, {
      type: 'shelf',
      name: 'Shelf N',
      parentId: north,
    });
    await receive(w.org.agent, w.stand, w.shelfA, '4');
    await receive(w.org.agent, w.stand, northShelf, '46');
    const customer = await createPartner(w.org.agent, {
      name: 'Northside Pharmacy',
    });
    // 50 usable, 40 held: 10 can go, and Shelf A holds 4 of them.
    await order(w.org.agent, 'sale', customer, w.stand, '40');
    const record = await raise(w, [{ variantId: w.stand, quantity: '20' }]);

    const [here] = (await plan(w.org, record.id, w.shelfA)).lines;
    expect(here.shortBy).toBe('16.0000');
    expect(here.heldForSales).toBeNull();
    const refused = await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.shelfA })
      .expect(409);
    expect(message(refused)).toBe(
      said('en', 'loans.handOver.tooFewThere', {
        kind: 'loan',
        sku: 'STAND',
        count: '4',
        place: 'Main › Shelf A',
        now: 'no',
      }),
    );

    // Where the place covers what the holds leave, the holds' words.
    const [there] = (await plan(w.org, record.id, northShelf)).lines;
    expect(there.heldForSales).toMatchObject({ takeable: '10.0000' });
  });

  it('proposes an expired lot asked for past the holds, though sales hold every usable unit, and hands it over (2nd 3)', async () => {
    const w = await world();
    await bottleLots(w);
    const customer = await createPartner(w.org.agent, {
      name: 'Northside Pharmacy',
    });
    // Every usable one held: 5 + 4 + 20.
    await order(w.org.agent, 'sale', customer, w.bottle, '29');
    const record = await raise(w, [
      {
        variantId: w.bottle,
        quantity: '3',
        askedLotId: await lotIdOf(db, 'B-OLD'),
      },
    ]);

    const [planned] = (await plan(w.org, record.id, w.main)).lines;
    expect(planned.piles[0]).toMatchObject({
      lotCode: 'B-OLD',
      take: '3.0000',
      asked: true,
      expired: true,
    });
    expect(planned.shortBy).toBeNull();
    expect(planned.heldForSales).toBeNull();
    const main = (await placesOf(w.org, record.id)).find(
      (place) => place.locationId === w.main,
    );
    expect(main?.lines[0].canHandOver).toBe('3.0000');

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    expect((await read(w.org, record.id)).lines[0].lots).toMatchObject([
      { lotCode: 'B-OLD', quantity: '3.0000', expired: true },
    ]);
  });

  it('lets an expired lot leave a place not available when chosen by hand, a broken unit out for repair (R3)', async () => {
    const w = await world();
    await receive(w.org.agent, w.bottle, w.quarantine, '2', {
      code: 'B-BROKEN',
      expiresAt: dayFrom(w.today, -30),
    });
    const record = await raise(w, [{ variantId: w.bottle, quantity: '2' }], {
      purpose: 'repair',
    });
    const [line] = (await plan(w.org, record.id, w.main)).lines;
    // The proposal walks the places marked available alone.
    expect(line).toMatchObject({ piles: [], shortBy: '2.0000' });
    const lotId = await lotIdOf(db, 'B-BROKEN');

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({
        fromLocationId: w.quarantine,
        byHand: [
          {
            lineId: line.lineId,
            lotId,
            locationId: w.quarantine,
            quantity: '2',
          },
        ],
      })
      .expect(204);
    expect((await read(w.org, record.id)).lines[0].lots).toEqual([
      expect.objectContaining({
        lotCode: 'B-BROKEN',
        quantity: '2.0000',
        expired: true,
        expiresBeforeDue: false,
      }),
    ]);
  });

  it('undoes a hand-over by the movements it wrote, each lot back on the shelf it left, the record to hand over again; refused where nothing stands to undo (E11; #825’s 31)', async () => {
    const w = await world();
    await bottleLots(w);
    await receive(w.org.agent, w.stand, w.shelfB, '3');
    const record = await raise(w, [
      { variantId: w.bottle, quantity: '6' },
      { variantId: w.stand, quantity: '2' },
    ]);
    const before = await piles(w.org);
    const value = await valueOf(w.org);

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main, receivedBy: 'Li Wei' })
      .expect(204);
    const handedOver = await db
      .select({ id: lentRecordLots.movementId })
      .from(lentRecordLots)
      .where(eq(lentRecordLots.organizationId, w.org.organizationId));
    expect(handedOver).toHaveLength(3);

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/undo-hand-over`)
      .send({ reason: 'Raised against the wrong show' })
      .expect(204);

    // Each pile as it was; the holder's place keeps its rows, at none.
    const standing = (rows: Awaited<ReturnType<typeof piles>>) =>
      rows.filter((pile) => pile.quantity !== '0.0000');
    expect(standing(await piles(w.org))).toEqual(standing(before));
    expect(await valueOf(w.org)).toBe(value);

    const undoMoves = await db
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.organizationId, w.org.organizationId),
          eq(stockMovements.reasonDetail, 'hand_over_undone'),
        ),
      );
    expect(undoMoves).toHaveLength(3);
    for (const undo of undoMoves) {
      expect(undo).toMatchObject({
        reason: 'transfer',
        referenceType: 'lent_record',
        referenceId: record.id,
        note: 'Raised against the wrong show',
      });
    }
    expect(
      await db
        .select()
        .from(lentRecordLots)
        .where(eq(lentRecordLots.organizationId, w.org.organizationId)),
    ).toEqual([]);

    const undone = await read(w.org, record.id);
    expect(undone).toMatchObject({
      status: 'to_hand_over',
      handedOverAt: null,
      receivedBy: null,
      undoneHandOvers: [
        expect.objectContaining({
          undoReason: 'Raised against the wrong show',
          receivedBy: 'Li Wei',
        }),
      ],
    });
    expect(undone.lines.every((line) => line.lots.length === 0)).toBe(true);
    expect(undone.lines[0].freeNow).not.toBeNull();

    const again = await w.org.agent
      .post(`/v1/lent-records/${record.id}/undo-hand-over`)
      .send({ reason: 'Twice' })
      .expect(409);
    expect(message(again)).toBe(
      said('en', 'loans.undoHandOver.notLent', {
        number: record.number,
        status: 'to_hand_over',
      }),
    );

    // Handed over again, the undo is cleared and what left is its own.
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    const lentAgain = await read(w.org, record.id);
    expect(lentAgain).toMatchObject({
      status: 'lent',
      receivedBy: null,
    });
    const now = await db
      .select({ id: lentRecordLots.movementId })
      .from(lentRecordLots)
      .where(eq(lentRecordLots.organizationId, w.org.organizationId));
    expect(now).toHaveLength(3);
    expect(now.some((row) => handedOver.some((was) => was.id === row.id))).toBe(
      false,
    );
  });

  it('walks every record: the stock at each holder’s place is what its records say is still with them (R1, E10)', async () => {
    const w = await world();
    await bottleLots(w);
    await receive(w.org.agent, w.stand, w.shelfB, '10');
    const other = await createPartner(w.org.agent, { name: 'Repair Shop' });

    const toAcme = await raise(w, [
      { variantId: w.bottle, quantity: '6' },
      { variantId: w.stand, quantity: '2' },
    ]);
    const toAcmeToo = await raise(w, [{ variantId: w.stand, quantity: '1' }]);
    const toRepair = await raise(w, [{ variantId: w.bottle, quantity: '2' }], {
      partnerId: other,
      purpose: 'repair',
    });
    const toOurs = await raise(w, [{ variantId: w.stand, quantity: '3' }], {
      partnerId: undefined,
      whoAndWhere: 'Maria, sales car',
    });
    const undone = await raise(w, [{ variantId: w.stand, quantity: '1' }]);
    const cancelled = await raise(w, [{ variantId: w.stand, quantity: '1' }]);
    await raise(w, [{ variantId: w.stand, quantity: '1' }]);

    for (const record of [toAcme, toAcmeToo, toRepair, toOurs, undone]) {
      await w.org.agent
        .post(`/v1/lent-records/${record.id}/hand-over`)
        .send({ fromLocationId: w.main })
        .expect(204);
    }
    await w.org.agent
      .post(`/v1/lent-records/${undone.id}/undo-hand-over`)
      .send({ reason: 'Wrong record' })
      .expect(204);
    await w.org.agent
      .post(`/v1/lent-records/${cancelled.id}/cancel`)
      .expect(204);

    const apart = async () =>
      (await db.execute(holdersApart(w.org.organizationId))).rows;
    expect(await apart()).toEqual([]);

    // Three places stand for holders, each holding what its records say.
    const held = (await piles(w.org)).filter((pile) =>
      [w.main, w.shelfA, w.shelfB, w.quarantine].every(
        (place) => place !== pile.locationId,
      ),
    );
    expect(new Set(held.map((pile) => pile.locationId)).size).toBe(3);

    // A record that says one more than its holder holds is found.
    const [first] = await db
      .select({ id: lentRecordLots.id })
      .from(lentRecordLots)
      .where(eq(lentRecordLots.organizationId, w.org.organizationId))
      .limit(1);
    await db
      .update(lentRecordLots)
      .set({ quantity: sql`${lentRecordLots.quantity} + 1` })
      .where(eq(lentRecordLots.id, first.id));
    expect(await apart()).toHaveLength(1);
  });

  it('is proposed, handed over, corrected and undone with stock.move alone, and never across organizations (A3)', async () => {
    const w = await world();
    await receive(w.org.agent, w.stand, w.shelfA, '5');
    const record = await raise(w, [{ variantId: w.stand, quantity: '1' }]);
    const viewer = await addViewer(app, w.org, 'viewer@alpha.test');

    await viewer
      .get(`/v1/lent-records/${record.id}/hand-over`)
      .query({ fromLocationId: w.main })
      .expect(403);
    await viewer
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(403);
    await viewer
      .patch(`/v1/lent-records/${record.id}/hand-over`)
      .send({ receivedBy: 'Li Wei' })
      .expect(403);
    await viewer
      .post(`/v1/lent-records/${record.id}/undo-hand-over`)
      .send({ reason: 'Not mine' })
      .expect(403);

    const beta = await world('beta');
    await beta.org.agent
      .get(`/v1/lent-records/${record.id}/hand-over`)
      .query({ fromLocationId: beta.main })
      .expect(404);
    await beta.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: beta.main })
      .expect(404);
    await beta.org.agent
      .post(`/v1/lent-records/${record.id}/undo-hand-over`)
      .send({ reason: 'Not ours' })
      .expect(404);
    // Another organization's place is not found, never a 409 of its stock.
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: beta.main })
      .expect(400);
  });

  /** A line's piles as [lot, take, asked], for the lot asked for (S18a). */
  function asked(line: PlanLine) {
    return line.piles.map((pile) => [pile.lotCode, pile.take, pile.asked]);
  }

  it('proposes the lot asked for first, for as much as it holds there; where it holds less, the rest from the other lots by the usual pick, saying what it held (D7a, S18a)', async () => {
    const w = await world();
    await bottleLots(w);
    const long = await lotIdOf(db, 'B-LONG');
    const due = await lotIdOf(db, 'B-DUE');

    const whole = await raise(w, [
      { variantId: w.bottle, quantity: '6', askedLotId: long },
    ]);
    expect(whole.lines[0]).toMatchObject({
      askedLotId: long,
      askedLotCode: 'B-LONG',
    });
    const [line] = (await plan(w.org, whole.id, w.main)).lines;
    expect(line.askedLot).toEqual({
      lotId: long,
      lotCode: 'B-LONG',
      held: '20.0000',
      rest: '0.0000',
    });
    expect(asked(line)).toEqual([
      ['B-LONG', '6.0000', true],
      ['B-DUE', '0.0000', false],
      ['B-SHORT', '0', false],
      ['B-OLD', '0', false],
    ]);
    expect(line).toMatchObject({ shortBy: null, lasting: '10.0000' });

    // It holds 4 of 6: those first, the other 2 by the usual pick.
    const short = await raise(w, [
      { variantId: w.bottle, quantity: '6', askedLotId: due },
    ]);
    const [part] = (await plan(w.org, short.id, w.main)).lines;
    expect(part.askedLot).toMatchObject({ held: '4.0000', rest: '2.0000' });
    expect(asked(part)).toEqual([
      ['B-DUE', '4.0000', true],
      ['B-LONG', '2.0000', false],
      ['B-SHORT', '0', false],
      ['B-OLD', '0', false],
    ]);

    for (const record of [whole, short]) {
      await w.org.agent
        .post(`/v1/lent-records/${record.id}/hand-over`)
        .send({ fromLocationId: w.main })
        .expect(204);
    }
    expect(
      (await read(w.org, whole.id)).lines[0].lots.map((lot) => [
        lot.lotCode,
        lot.quantity,
      ]),
    ).toEqual([['B-LONG', '6.0000']]);
    expect(
      (await read(w.org, short.id)).lines[0].lots.map((lot) => [
        lot.lotCode,
        lot.quantity,
      ]),
    ).toEqual([
      ['B-DUE', '4.0000'],
      ['B-LONG', '2.0000'],
    ]);
  });

  it('proposes as usual where the lot asked for is no longer at the place chosen, saying it holds none there (S18a)', async () => {
    const w = await world();
    await bottleLots(w);
    const long = await lotIdOf(db, 'B-LONG');
    const record = await raise(w, [
      { variantId: w.bottle, quantity: '3', askedLotId: long },
    ]);

    // B-LONG is on Shelf B alone.
    const [line] = (await plan(w.org, record.id, w.shelfA)).lines;
    expect(line.askedLot).toEqual({
      lotId: long,
      lotCode: 'B-LONG',
      held: '0.0000',
      rest: '3.0000',
    });
    expect(asked(line)).toEqual([
      ['B-DUE', '3.0000', false],
      ['B-SHORT', '0', false],
      ['B-OLD', '0', false],
    ]);
    expect(line).toMatchObject({ shortBy: null, lasting: '4.0000' });

    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.shelfA })
      .expect(204);
    expect(
      (await read(w.org, record.id)).lines[0].lots.map((lot) => lot.lotCode),
    ).toEqual(['B-DUE']);
  });

  it('proposes the lot asked for expired or expiring before the day back, as a lot chosen by hand, each pile saying so, and hands it over (S18a, S6a)', async () => {
    const w = await world();
    await bottleLots(w);
    const short = await lotIdOf(db, 'B-SHORT');
    const old = await lotIdOf(db, 'B-OLD');

    const soon = await raise(w, [
      { variantId: w.bottle, quantity: '6', askedLotId: short },
    ]);
    const [line] = (await plan(w.org, soon.id, w.main)).lines;
    expect(line.piles[0]).toMatchObject({
      lotCode: 'B-SHORT',
      take: '5.0000',
      asked: true,
      expiresBeforeDue: true,
      expired: false,
    });
    expect(asked(line).slice(1, 2)).toEqual([['B-DUE', '1.0000', false]]);
    // Asked for, so not left out: only the expired is.
    expect(line).toMatchObject({
      shortBy: null,
      expiresBeforeDue: null,
      expired: '3.0000',
    });

    const lapsed = await raise(w, [
      { variantId: w.bottle, quantity: '2', askedLotId: old },
    ]);
    const [gone] = (await plan(w.org, lapsed.id, w.main)).lines;
    expect(gone.piles[0]).toMatchObject({
      lotCode: 'B-OLD',
      take: '2.0000',
      asked: true,
      expired: true,
    });
    expect(gone).toMatchObject({ shortBy: null, expired: null });

    for (const record of [soon, lapsed]) {
      await w.org.agent
        .post(`/v1/lent-records/${record.id}/hand-over`)
        .send({ fromLocationId: w.main })
        .expect(204);
    }
    expect(
      (await read(w.org, soon.id)).lines[0].lots.map((lot) => [
        lot.lotCode,
        lot.quantity,
        lot.expiresBeforeDue,
      ]),
    ).toEqual([
      ['B-SHORT', '5.0000', true],
      ['B-DUE', '1.0000', false],
    ]);
    expect((await read(w.org, lapsed.id)).lines[0].lots).toMatchObject([
      { lotCode: 'B-OLD', quantity: '2.0000', expired: true },
    ]);
  });

  it('refuses the lot asked for where a confirmed sale holds it, as any lot (S18a, R3)', async () => {
    const w = await world();
    await bottleLots(w);
    const long = await lotIdOf(db, 'B-LONG');
    const customer = await createPartner(w.org.agent, {
      name: 'Northside Pharmacy',
    });
    const sale = await order(w.org.agent, 'sale', customer, w.bottle, '26');
    const record = await raise(w, [
      { variantId: w.bottle, quantity: '6', askedLotId: long },
    ]);
    const before = await piles(w.org);

    const refused = await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(409);
    expect(message(refused)).toBe(
      said('en', 'loans.handOver.held', {
        kind: 'loan',
        sku: 'BOTTLE',
        takeable: '3',
        held: '26',
        orders: [sale.number],
        count: 'one',
        now: 'no',
      }),
    );
    expect(await piles(w.org)).toEqual(before);
  });

  it('keeps the lot asked for through Edit, removes it where Edit leaves it out, and refuses another organization’s lot or another item’s (S18a; ADR-003)', async () => {
    const w = await world();
    await bottleLots(w);
    const long = await lotIdOf(db, 'B-LONG');
    const record = await raise(w, [
      { variantId: w.bottle, quantity: '6', askedLotId: long },
    ]);

    await w.org.agent
      .patch(`/v1/lent-records/${record.id}`)
      .send({
        lines: [{ variantId: w.bottle, quantity: '5', askedLotId: long }],
      })
      .expect(204);
    expect((await read(w.org, record.id)).lines[0]).toMatchObject({
      quantity: '5.0000',
      askedLotId: long,
      askedLotCode: 'B-LONG',
    });

    await w.org.agent
      .patch(`/v1/lent-records/${record.id}`)
      .send({ lines: [{ variantId: w.bottle, quantity: '5' }] })
      .expect(204);
    expect((await read(w.org, record.id)).lines[0]).toMatchObject({
      askedLotId: null,
      askedLotCode: null,
    });
    const [line] = (await plan(w.org, record.id, w.main)).lines;
    expect(line.askedLot).toBeNull();
    expect(line.piles.some((pile) => pile.asked)).toBe(false);
    expect(line.piles[0]).toMatchObject({ lotCode: 'B-DUE', take: '4.0000' });

    // Another item's lot, and another organization's, are not found.
    const cap = await item(w.org.agent, 'CAP', true);
    await receive(w.org.agent, cap, w.shelfA, '2', { code: 'C-ONE' });
    const beta = await world('beta');
    await receive(beta.org.agent, beta.bottle, beta.shelfA, '2', {
      code: 'BETA-ONE',
    });
    for (const lotId of [
      await lotIdOf(db, 'C-ONE'),
      await lotIdOf(db, 'BETA-ONE'),
    ]) {
      const refused = await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines: [{ variantId: w.bottle, quantity: '1', askedLotId: lotId }],
        })
        .expect(400);
      expect(message(refused)).toBe(
        said('en', 'loans.suchAskedLot', { sku: 'BOTTLE' }),
      );
      await w.org.agent
        .patch(`/v1/lent-records/${record.id}`)
        .send({
          lines: [{ variantId: w.bottle, quantity: '5', askedLotId: lotId }],
        })
        .expect(400);
    }
    expect((await read(w.org, record.id)).lines[0].askedLotId).toBeNull();
  });
});
