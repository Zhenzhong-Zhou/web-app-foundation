import type { INestApplication } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { lots, productVariants } from '../src/database/schema';
import { todayFor } from './utils/code-facts';
import {
  body,
  createE2eApp,
  createLocation,
  createPartner,
  registerOrganization,
} from './utils/fixtures';
import { holderPlaceOf, lendToHolder } from './utils/holders';
import { item, point, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';

/** The day `days` after a YYYY-MM-DD day. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

interface LentOn {
  lentRecordId: string;
  number: string;
  holderName: string;
  quantity: string;
  expectedBack: string;
}

interface Pile {
  locationId: string;
  lotId: string | null;
  quantity: string;
  lentOn: LentOn[];
}

/**
 * Lent goods where stock reads them (ADR-099, R10; S2a, S4a, S5a, S7a,
 * F61; #307's 21): each pile at a holder's place names the records its
 * goods are on, on Stock's opened code, the Lot view, Where it stands and
 * Start tracking lots; Reorder's opened row names what is left out as
 * lent; a lot that expires while lent is still counted expired; Move to
 * another lot there names the record; and a partner holding goods, or
 * whose goods are here, is not retired.
 */
describe('Lent goods where stock reads them (e2e)', () => {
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

  /** Acme Retail; Main, a site; STAND without lots and BOTTLE by lot. */
  async function world() {
    const org = await registerOrganization(app, 'alpha');
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const stand = await item(org.agent, 'STAND');
    const bottle = await item(org.agent, 'BOTTLE', true);
    await receive(org.agent, stand, main, '100');
    const today = await todayFor(db, org.organizationId);
    return { org, acme, main, stand, bottle, today };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /**
   * Raised for Acme, due back on `due`, and handed over from Main: by the
   * proposal, or each line's lot chosen by hand.
   */
  async function lent(
    w: World,
    due: string,
    lines: { variantId: string; quantity: string; lotId?: string }[],
  ): Promise<{ id: string; number: string }> {
    const record = body<{ lentRecord: { id: string; number: string } }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines: lines.map(({ variantId, quantity }) => ({
            variantId,
            quantity,
          })),
        })
        .expect(201),
    ).lentRecord;
    const detail = body<{ lentRecord: { lines: { id: string }[] } }>(
      await w.org.agent.get(`/v1/lent-records/${record.id}`).expect(200),
    ).lentRecord;
    const byHand = lines.some((line) => line.lotId);
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({
        fromLocationId: w.main,
        ...(byHand && {
          byHand: lines.map((line, index) => ({
            lineId: detail.lines[index].id,
            lotId: line.lotId,
            locationId: w.main,
            quantity: line.quantity,
          })),
        }),
      })
      .expect(204);
    await db.execute(
      `update lent_records set expected_back = '${due}' where id = '${record.id}'`,
    );
    return record;
  }

  async function lotOf(w: World, code: string): Promise<string> {
    const [row] = await db
      .select({ id: lots.id })
      .from(lots)
      .where(
        and(eq(lots.organizationId, w.org.organizationId), eq(lots.code, code)),
      );
    return row.id;
  }

  it('names the lent records on each pile at a holder’s place, with how many are still with the holder, on Stock’s opened code, the Lot view and Where it stands; every pile of ours names none (R10, S5a)', async () => {
    const w = await world();
    await receive(w.org.agent, w.bottle, w.main, '10', {
      code: 'BT-9',
      expiry: 'date',
      expiresAt: dayFrom(w.today, 200),
    });
    const bt9 = await lotOf(w, 'BT-9');
    const first = await lent(w, dayFrom(w.today, 5), [
      { variantId: w.bottle, quantity: '3', lotId: bt9 },
      { variantId: w.stand, quantity: '2' },
    ]);
    const second = await lent(w, dayFrom(w.today, 9), [
      { variantId: w.stand, quantity: '4' },
    ]);
    const holder = await holderPlaceOf(app, w.org, w.acme);
    const on = (record: { id: string; number: string }, quantity: string) => ({
      lentRecordId: record.id,
      number: record.number,
      holderName: 'Acme Retail',
      quantity,
      expectedBack: expect.any(String) as string,
    });

    // Stock's opened code: the holder's place, its one pile on each record,
    // the day back first; Main's on none.
    const places = body<{
      places: { locationId: string; lots: Pile[] }[];
    }>(
      await w.org.agent.get(`/v1/stock/by-code/${w.stand}/places`).expect(200),
    ).places;
    const atHolder = places.find((place) => place.locationId === holder)!;
    expect(atHolder.lots).toHaveLength(1);
    expect(atHolder.lots[0].lentOn).toEqual([
      expect.objectContaining(on(first, '2.0000')),
      expect.objectContaining(on(second, '4.0000')),
    ]);
    expect(
      places.find((place) => place.locationId === w.main)!.lots[0].lentOn,
    ).toEqual([]);

    // The Lot view: the lot at the holder's place on the record it left on.
    const byLot = body<{ entries: Pile[] }>(
      await w.org.agent.get('/v1/stock/by-lot').expect(200),
    ).entries;
    expect(
      byLot.find((pile) => pile.locationId === holder && pile.lotId === bt9)!
        .lentOn,
    ).toEqual([expect.objectContaining(on(first, '3.0000'))]);
    expect(
      byLot.find((pile) => pile.locationId === w.main && pile.lotId === bt9)!
        .lentOn,
    ).toEqual([]);

    // Where it stands reads the same places.
    const [variant] = await db
      .select({ productId: productVariants.productId })
      .from(productVariants)
      .where(eq(productVariants.id, w.stand));
    const standing = body<{
      codes: { places: { locationId: string; lots: Pile[] }[] | null }[];
    }>(
      await w.org.agent
        .get(`/v1/products/${variant.productId}/stock`)
        .expect(200),
    );
    expect(
      standing.codes[0]
        .places!.find((place) => place.locationId === holder)!
        .lots[0].lentOn.map((record) => record.number),
    ).toEqual([first.number, second.number]);
  });

  it('names lent stock left out on Reorder’s opened row with the first day it is due back, late once that day has passed; the row’s usable and position as before (S4a, S7a)', async () => {
    const w = await world();
    await point(w.org.agent, w.stand, '150');
    const before = body<{ entries: { variantId: string; position: string }[] }>(
      await w.org.agent.get('/v1/stock/reorder-points').expect(200),
    ).entries.find((row) => row.variantId === w.stand)!;

    const none = body<{ lent: string; lentFirstDueBack: string | null }>(
      await w.org.agent.get(`/v1/stock/reorder-points/${w.stand}`).expect(200),
    );
    expect(none).toMatchObject({
      lent: '0.0000',
      lentFirstDueBack: null,
      lentLate: false,
    });

    await lent(w, dayFrom(w.today, 6), [{ variantId: w.stand, quantity: '5' }]);
    await lent(w, dayFrom(w.today, 2), [{ variantId: w.stand, quantity: '7' }]);
    const due = body<{ lent: string; expired: string; issued: string }>(
      await w.org.agent.get(`/v1/stock/reorder-points/${w.stand}`).expect(200),
    );
    expect(due).toMatchObject({
      lent: '12.0000',
      lentFirstDueBack: dayFrom(w.today, 2),
      lentLate: false,
      expired: '0.0000',
      issued: '0.0000',
    });
    // Its day passes: late back since then.
    await db.execute(
      `update lent_records set expected_back = '${dayFrom(w.today, -1)}'
       where organization_id = '${w.org.organizationId}'
         and expected_back = '${dayFrom(w.today, 2)}'`,
    );
    expect(
      body<object>(
        await w.org.agent
          .get(`/v1/stock/reorder-points/${w.stand}`)
          .expect(200),
      ),
    ).toMatchObject({
      lent: '12.0000',
      lentFirstDueBack: dayFrom(w.today, -1),
      lentLate: true,
    });

    // Lent is never counted toward reorder: usable falls by what left, as
    // it always has, and nothing else moves the position.
    const after = body<{
      entries: { variantId: string; position: string; usable: string }[];
    }>(
      await w.org.agent.get('/v1/stock/reorder-points').expect(200),
    ).entries.find((row) => row.variantId === w.stand)!;
    expect(after.usable).toBe('88.0000');
    expect(Number(before.position) - Number(after.position)).toBe(12);
  });

  it('takes Reorder’s Lent line from the figure the row reads, so the two agree even where a holder’s place holds goods no record names (review 55)', async () => {
    const w = await world();
    await point(w.org.agent, w.stand, '150');
    await lent(w, dayFrom(w.today, 6), [{ variantId: w.stand, quantity: '5' }]);
    // Goods at the holder's place that no record names: what the walk of
    // every record (holdersApart) finds.
    await lendToHolder(app, w.org, {
      variantId: w.stand,
      fromLocationId: w.main,
      quantity: '3',
      partnerId: w.acme,
    });

    const opened = body<{ lent: string; lentFirstDueBack: string | null }>(
      await w.org.agent.get(`/v1/stock/reorder-points/${w.stand}`).expect(200),
    );
    const [row] = body<{
      entries: { variantId: string; lent: string }[];
    }>(await w.org.agent.get('/v1/stock/by-code').expect(200)).entries.filter(
      (entry) => entry.variantId === w.stand,
    );
    expect(row.lent).toBe('8.0000');
    expect(opened).toMatchObject({
      lent: row.lent,
      lentFirstDueBack: dayFrom(w.today, 6),
    });
  });

  it('counts a lot that expires while lent in Home’s Expiring soon, Stock’s Expired and the row’s all expired, its pile still naming the record (S5a)', async () => {
    const w = await world();
    await receive(w.org.agent, w.bottle, w.main, '4', {
      code: 'BT-OLD',
      expiry: 'date',
      expiresAt: dayFrom(w.today, -1),
    });
    const old = await lotOf(w, 'BT-OLD');
    const record = await lent(w, dayFrom(w.today, 10), [
      { variantId: w.bottle, quantity: '4', lotId: old },
    ]);

    const counts = body<{ expired: number }>(
      await w.org.agent.get('/v1/stock/by-code/counts').expect(200),
    );
    expect(counts.expired).toBe(1);
    const row = body<{
      entries: { variantId: string; allExpired: boolean; lent: string }[];
    }>(
      await w.org.agent.get('/v1/stock/by-code?expired=true').expect(200),
    ).entries;
    expect(row).toEqual([
      expect.objectContaining({
        variantId: w.bottle,
        allExpired: true,
        lent: '4.0000',
      }),
    ]);
    const home = body<{
      cards: { kind: string; count: number | null; late: number | null }[];
    }>(await w.org.agent.get('/v1/home').expect(200));
    expect(home.cards.find((card) => card.kind === 'expiring')).toMatchObject({
      late: 1,
    });
    const pile = body<{ entries: Pile[] }>(
      await w.org.agent.get('/v1/stock/by-lot?expired=true').expect(200),
    ).entries;
    expect(pile).toHaveLength(1);
    expect(pile[0].lentOn.map((on) => on.number)).toEqual([record.number]);
  });

  it('lists in Start tracking lots the records whose lent goods go into the lot too, at the holder’s place (S2a, F61)', async () => {
    const w = await world();
    const record = await lent(w, dayFrom(w.today, 10), [
      { variantId: w.stand, quantity: '4' },
    ]);
    const holder = await holderPlaceOf(app, w.org, w.acme);
    const [variant] = await db
      .select({ productId: productVariants.productId })
      .from(productVariants)
      .where(eq(productVariants.id, w.stand));

    const question = body<{
      places: { locationId: string; quantity: string; lentOn: LentOn[] }[];
    }>(
      await w.org.agent
        .get(
          `/v1/products/${variant.productId}/variants/${w.stand}/lot-tracking`,
        )
        .expect(200),
    );
    expect(
      question.places.map((place) => [
        place.locationId,
        place.quantity,
        place.lentOn.map((on) => on.number),
      ]),
    ).toEqual(
      expect.arrayContaining([
        [w.main, '96.0000', []],
        [holder, '4.0000', [record.number]],
      ]),
    );
  });

  it('leaves the record’s contact, free text, out of Stock’s piles and Start tracking lots, which never show it (review 59; ADR-063)', async () => {
    const w = await world();
    const record = await lent(w, dayFrom(w.today, 10), [
      { variantId: w.stand, quantity: '4' },
    ]);
    await db.execute(
      `update lent_records set contact = 'Maria Lopez 604-555-0101' where id = '${record.id}'`,
    );
    const [variant] = await db
      .select({ productId: productVariants.productId })
      .from(productVariants)
      .where(eq(productVariants.id, w.stand));

    for (const path of [
      `/v1/products/${variant.productId}/stock`,
      `/v1/products/${variant.productId}/variants/${w.stand}/lot-tracking`,
    ]) {
      const read = await w.org.agent.get(path).expect(200);
      // The pile still names its record.
      expect(read.text, path).toContain(record.number);
      expect(read.text, path).not.toContain('Maria');
      expect(read.text, path).not.toContain('"contact"');
    }
  });

  it('refuses Move to another lot at a holder’s place, naming the record the goods are on (S2a)', async () => {
    const w = await world();
    await receive(w.org.agent, w.bottle, w.main, '5', {
      code: 'BT-9',
      expiry: 'date',
      expiresAt: dayFrom(w.today, 200),
    });
    await receive(w.org.agent, w.bottle, w.main, '1', {
      code: 'BT-10',
      expiry: 'date',
      expiresAt: dayFrom(w.today, 300),
    });
    const bt9 = await lotOf(w, 'BT-9');
    const record = await lent(w, dayFrom(w.today, 10), [
      { variantId: w.bottle, quantity: '2', lotId: bt9 },
    ]);
    const holder = await holderPlaceOf(app, w.org, w.acme);

    const refused = await w.org.agent
      .post(`/v1/stock/lots/${bt9}/lot-changes`)
      .send({
        locationId: holder,
        quantity: '1',
        toLotId: await lotOf(w, 'BT-10'),
        note: 'Labelled wrong',
      })
      .expect(409);
    expect(body<{ message: string }>(refused).message).toBe(
      said('en', 'locations.holder.changeLotOn', {
        holder: 'Acme Retail',
        record: record.number,
      }),
    );
  });

  it('retires a partner whose record is still To hand over, as a draft order does not stop it, and the record still hands over (review 13, K11)', async () => {
    const w = await world();
    const raised = body<{ lentRecord: { id: string } }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines: [{ variantId: w.stand, quantity: '2' }],
        })
        .expect(201),
    ).lentRecord;

    // Nothing of ours is with them yet: no goods out to refuse it for.
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ isActive: false })
      .expect(204);
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    expect(
      body<{ lentRecord: { status: string } }>(
        await w.org.agent.get(`/v1/lent-records/${raised.id}`).expect(200),
      ).lentRecord.status,
    ).toBe('lent');
  });

  it('refuses to retire a partner still holding goods lent, or whose goods are still here, naming each record; retires it once each is settled (R10; #307’s 21)', async () => {
    const w = await world();
    const record = await lent(w, dayFrom(w.today, 10), [
      { variantId: w.stand, quantity: '2' },
    ]);
    const borrowed = body<{
      borrowedRecord: { id: string; number: string; lines: { id: string }[] };
    }>(
      await w.org.agent
        .post('/v1/borrowed-records')
        .send({
          partnerId: w.acme,
          purpose: 'to_use',
          giveBackBy: dayFrom(w.today, 10),
          lines: [{ variantId: w.stand, quantity: '1', locationId: w.main }],
        })
        .expect(201),
    ).borrowedRecord;

    const refused = await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ isActive: false })
      .expect(409);
    const message = body<{ message: string }>(refused).message;
    expect(message).toBe(
      said('en', 'partners.retireGoodsOut', {
        name: 'Acme Retail',
        lent: 'some',
        lentRecords: record.number,
        consigned: 'none',
        borrowed: 'some',
        borrowedRecords: borrowed.number,
      }),
    );
    // Still in use.
    expect(
      body<{ isActive: boolean }>(
        await w.org.agent.get(`/v1/partners/${w.acme}`).expect(200),
      ).isActive,
    ).toBe(true);

    // Taken back, and given back: retired.
    const detail = body<{ lentRecord: { lines: { id: string }[] } }>(
      await w.org.agent.get(`/v1/lent-records/${record.id}`).expect(200),
    ).lentRecord;
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/take-back`)
      .send({
        piles: [
          {
            lineId: detail.lines[0].id,
            quantity: '2',
            condition: 'good',
            toLocationId: w.main,
          },
        ],
      })
      .expect(204);
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({ lines: [{ lineId: borrowed.lines[0].id, quantity: '1' }] })
      .expect(204);
    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ isActive: false })
      .expect(204);
  });
});
