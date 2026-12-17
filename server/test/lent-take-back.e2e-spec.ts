import { randomUUID } from 'node:crypto';

import type { INestApplication } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  lentRecordTakeBacks,
  stockLevels,
  stockMovements,
  valuationPools,
} from '../src/database/schema';
import { holdersApart } from '../src/modules/loans/holders-apart';
import { todayFor } from './utils/code-facts';
import {
  addViewer,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  registerOrganization,
} from './utils/fixtures';
import { holderPlaceOf } from './utils/holders';
import { item, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';
import { buy, cad, expectBooksToReconcile } from './utils/valuation';

type Org = Awaited<ReturnType<typeof registerOrganization>>;

interface RecordLot {
  lotId: string | null;
  lotCode: string | null;
  quantity: string;
  back: string;
  stillWithThem: string;
}

interface TakeBack {
  id: string;
  takenAt: string;
  takenByName: string;
  piles: {
    lineId: string;
    sku: string;
    lotId: string | null;
    lotCode: string | null;
    quantity: string;
    condition: 'good' | 'damaged';
    note: string | null;
    toLocationId: string;
  }[];
}

interface LentRecord {
  id: string;
  number: string;
  status: string;
  lines: {
    id: string;
    sku: string;
    quantity: string;
    back: string;
    stillWithThem: string;
    lots: RecordLot[];
  }[];
  takeBacks: TakeBack[];
}

interface Pile {
  lineId: string;
  lotId?: string;
  quantity: string;
  condition: 'good' | 'damaged';
  note?: string;
  toLocationId: string;
}

/** The day `days` after a YYYY-MM-DD day. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function message(res: { body: unknown }): string {
  return body<{ message: string }>(res).message;
}

/**
 * Take back and its undo (ADR-099, R4, E1, E7, E11; S2a, F62): goods back
 * in parts, each lot from the holder's place to the shelf named, Good or
 * Damaged with what is wrong, still with them worked out and the record
 * closed at none; more than is with them refused at its line; the record
 * locked before each save; the last take-back undone by the movements it
 * wrote; and an item lent before its lot tracking started taken back in
 * its start lot.
 */
describe('Lent records taken back (e2e)', () => {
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
   * Acme Retail; Main, a site with Shelf A and Quarantine inside, not
   * available; BOTTLE by lot and STAND without lots, both empty.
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
    return { org, acme, main, shelfA, quarantine, bottle, stand, today };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /** A record raised for Acme and handed over from Main. */
  async function lent(
    w: World,
    lines: { variantId: string; quantity: string }[],
  ): Promise<LentRecord> {
    const raised = body<{ lentRecord: LentRecord }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines,
        })
        .expect(201),
    ).lentRecord;
    await w.org.agent
      .post(`/v1/lent-records/${raised.id}/hand-over`)
      .send({ fromLocationId: w.main })
      .expect(204);
    return read(w.org, raised.id);
  }

  async function read(org: Org, id: string) {
    return body<{ lentRecord: LentRecord }>(
      await org.agent.get(`/v1/lent-records/${id}`).expect(200),
    ).lentRecord;
  }

  function takeBack(org: Org, id: string, piles: Pile[]) {
    return org.agent.post(`/v1/lent-records/${id}/take-back`).send({ piles });
  }

  function undo(org: Org, id: string, takeBackId: string, reason: string) {
    return org.agent
      .post(`/v1/lent-records/${id}/undo-take-back`)
      .send({ takeBackId, reason });
  }

  /** Each pile of the organization with something on it. */
  async function piles(org: Org) {
    const rows = await db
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
    return rows.filter((row) => row.quantity !== '0.0000');
  }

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
        unavailable: string;
        lent: string;
      }[];
    }>(await org.agent.get('/v1/stock/by-code').expect(200)).entries;
    return rows.find((row) => row.variantId === variantId)!;
  }

  async function apart(org: Org) {
    return (await db.execute(holdersApart(org.organizationId))).rows;
  }

  async function auditOf(org: Org, action: string) {
    return db
      .select({ resourceId: auditLog.resourceId, payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, org.organizationId),
          eq(auditLog.action, action),
        ),
      )
      .orderBy(asc(auditLog.id));
  }

  it('takes back in parts: of 10 lent, 6 good to Shelf A and 2 damaged to Quarantine leave 2 still with them, each a transfer naming the record, On hand and Stock value to the cent; 3 more refused; the last 2 close it (R4, E1)', async () => {
    const w = await world();
    await w.org.agent
      .patch('/v1/organization')
      .send({ baseCurrency: 'CAD' })
      .expect(204);
    const supplier = await createPartner(w.org.agent, {
      name: 'Harbour Supply',
    });
    const s = { agent: w.org.agent, supplier, shelf: w.shelfA };
    await buy(s, w.stand, '10', cad('5.00'));
    await buy(s, w.stand, '10', cad('6.00'));
    const record = await lent(w, [{ variantId: w.stand, quantity: '10' }]);
    const [line] = record.lines;
    expect(line).toMatchObject({ back: '0.0000', stillWithThem: '10.0000' });
    const value = await valueOf(w.org);
    const holder = await holderPlaceOf(app, w.org, w.acme);

    await takeBack(w.org, record.id, [
      {
        lineId: line.id,
        quantity: '6',
        condition: 'good',
        toLocationId: w.shelfA,
      },
      {
        lineId: line.id,
        quantity: '2',
        condition: 'damaged',
        note: 'Two boxes crushed',
        toLocationId: w.quarantine,
      },
    ]).expect(204);

    const partly = await read(w.org, record.id);
    expect(partly.status).toBe('lent');
    expect(partly.lines[0]).toMatchObject({
      quantity: '10.0000',
      back: '8.0000',
      stillWithThem: '2.0000',
      lots: [
        {
          lotId: null,
          quantity: '10.0000',
          back: '8.0000',
          stillWithThem: '2.0000',
        },
      ],
    });
    expect(partly.takeBacks).toHaveLength(1);
    expect(
      partly.takeBacks[0].piles.map((pile) => [
        pile.quantity,
        pile.condition,
        pile.note,
        pile.toLocationId,
      ]),
    ).toEqual(
      expect.arrayContaining([
        ['6.0000', 'good', null, w.shelfA],
        ['2.0000', 'damaged', 'Two boxes crushed', w.quarantine],
      ]),
    );

    // Lent falls by what is back; Usable rises by what is on a shelf
    // marked available, not by what went into quarantine.
    expect(await codeRow(w.org, w.stand)).toMatchObject({
      onHand: '20.0000',
      usable: '16.0000',
      unavailable: '2.0000',
      lent: '2.0000',
    });
    expect(await valueOf(w.org)).toBe(value);
    expect(await apart(w.org)).toEqual([]);

    const moves = await db
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.organizationId, w.org.organizationId),
          eq(stockMovements.fromLocationId, holder),
        ),
      )
      .orderBy(asc(stockMovements.quantity));
    expect(
      moves.map((move) => [
        move.reason,
        move.reasonDetail,
        move.referenceType,
        move.referenceId,
        move.toLocationId,
        move.quantity,
        move.note,
      ]),
    ).toEqual([
      [
        'transfer',
        'taken_back',
        'lent_record',
        record.id,
        w.quarantine,
        '2.0000',
        'Two boxes crushed',
      ],
      [
        'transfer',
        'taken_back',
        'lent_record',
        record.id,
        w.shelfA,
        '6.0000',
        null,
      ],
    ]);

    const more = await takeBack(w.org, record.id, [
      {
        lineId: line.id,
        quantity: '3',
        condition: 'good',
        toLocationId: w.shelfA,
      },
    ]).expect(409);
    expect(message(more)).toBe(
      said('en', 'loans.takeBack.moreThanWithThem', {
        count: '2',
        sku: 'STAND',
        lot: '',
        tracked: 'no',
      }),
    );

    await takeBack(w.org, record.id, [
      {
        lineId: line.id,
        quantity: '2',
        condition: 'good',
        toLocationId: w.shelfA,
      },
    ]).expect(204);
    const closed = await read(w.org, record.id);
    expect(closed).toMatchObject({
      status: 'closed',
      lines: [{ back: '10.0000', stillWithThem: '0.0000' }],
    });
    expect(await codeRow(w.org, w.stand)).toMatchObject({
      onHand: '20.0000',
      usable: '18.0000',
      lent: '0.0000',
    });
    expect(await valueOf(w.org)).toBe(value);
    expect(await apart(w.org)).toEqual([]);

    const nothing = await takeBack(w.org, record.id, [
      {
        lineId: line.id,
        quantity: '1',
        condition: 'good',
        toLocationId: w.shelfA,
      },
    ]).expect(409);
    expect(message(nothing)).toBe(
      said('en', 'loans.takeBack.notLent', {
        number: record.number,
        status: 'closed',
      }),
    );

    // History: what is back and what of it damaged, never what is wrong.
    expect(
      (await auditOf(w.org, 'lent_record.taken_back')).map(
        (entry) => entry.payload,
      ),
    ).toEqual([
      { items: ['STAND 6', 'STAND 2'], damaged: ['STAND 2'] },
      { items: ['STAND 2'], closed: true },
    ]);
  });

  it('refuses a line not on the record, Damaged with nothing said, a lot it did not lend, a lot for an item without lots, more of a lot than is with them, another organization’s place and a record not handed over, nothing moved (R4)', async () => {
    const w = await world();
    await receive(w.org.agent, w.bottle, w.shelfA, '4', {
      code: 'B-1',
      expiresAt: dayFrom(w.today, 60),
    });
    await receive(w.org.agent, w.bottle, w.shelfA, '6', {
      code: 'B-2',
      expiresAt: dayFrom(w.today, 90),
    });
    await receive(w.org.agent, w.bottle, w.shelfA, '5', {
      code: 'B-3',
      expiresAt: dayFrom(w.today, 120),
    });
    await receive(w.org.agent, w.stand, w.shelfA, '2');
    const record = await lent(w, [
      { variantId: w.bottle, quantity: '10' },
      { variantId: w.stand, quantity: '2' },
    ]);
    const [bottle, stand] = record.lines;
    const lotOf = (code: string) =>
      bottle.lots.find((lot) => lot.lotCode === code)?.lotId ?? undefined;
    expect(
      bottle.lots.map((lot) => [lot.lotCode, lot.quantity, lot.stillWithThem]),
    ).toEqual([
      ['B-1', '4.0000', '4.0000'],
      ['B-2', '6.0000', '6.0000'],
    ]);
    const [{ id: b3 }] = (
      await db.execute<{ id: string }>(
        sql`select id from lots where code = 'B-3'`,
      )
    ).rows;
    const before = await piles(w.org);
    const good = (pile: Partial<Pile>): Pile => ({
      lineId: bottle.id,
      quantity: '1',
      condition: 'good',
      toLocationId: w.shelfA,
      ...pile,
    });

    const refusals: [Pile[], number, string][] = [
      [
        [good({ lineId: randomUUID(), lotId: lotOf('B-1') })],
        400,
        said('en', 'loans.takeBack.notOnRecord', {
          kind: 'loan',
          number: record.number,
        }),
      ],
      [
        [good({ lotId: lotOf('B-1'), condition: 'damaged' })],
        400,
        said('en', 'loans.takeBack.damagedNeedsNote', { sku: 'BOTTLE' }),
      ],
      [
        [good({})],
        400,
        said('en', 'loans.takeBack.lotOfLine', {
          kind: 'loan',
          sku: 'BOTTLE',
          number: record.number,
          tracked: 'yes',
        }),
      ],
      [
        [good({ lotId: b3 })],
        400,
        said('en', 'loans.takeBack.lotOfLine', {
          kind: 'loan',
          sku: 'BOTTLE',
          number: record.number,
          tracked: 'yes',
        }),
      ],
      [
        [good({ lineId: stand.id, lotId: lotOf('B-1') })],
        400,
        said('en', 'loans.takeBack.lotOfLine', {
          kind: 'loan',
          sku: 'STAND',
          number: record.number,
          tracked: 'no',
        }),
      ],
      [
        [
          good({ lotId: lotOf('B-1'), quantity: '3' }),
          good({
            lotId: lotOf('B-1'),
            quantity: '2',
            condition: 'damaged',
            note: 'Cap cracked',
            toLocationId: w.quarantine,
          }),
          good({ lotId: lotOf('B-2'), quantity: '6' }),
        ],
        409,
        said('en', 'loans.takeBack.moreThanWithThem', {
          count: '4',
          sku: 'BOTTLE',
          lot: 'B-1',
          tracked: 'yes',
        }),
      ],
    ];
    for (const [sent, status, words] of refusals) {
      const res = await takeBack(w.org, record.id, sent);
      expect(res.status, words).toBe(status);
      expect(message(res)).toBe(words);
    }

    const beta = await world('beta');
    await takeBack(w.org, record.id, [
      good({ lotId: lotOf('B-1'), toLocationId: beta.main }),
    ]).expect(400);

    const raised = body<{ lentRecord: LentRecord }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          whoAndWhere: 'Maria, sales car',
          purpose: 'show',
          expectedBack: dayFrom(w.today, 3),
          lines: [{ variantId: w.stand, quantity: '1' }],
        })
        .expect(201),
    ).lentRecord;
    const toHandOver = await takeBack(w.org, raised.id, [
      good({ lineId: raised.lines[0].id }),
    ]).expect(409);
    expect(message(toHandOver)).toBe(
      said('en', 'loans.takeBack.notLent', {
        number: raised.number,
        status: 'to_hand_over',
      }),
    );

    expect(await piles(w.org)).toEqual(before);
    expect(
      await db
        .select()
        .from(lentRecordTakeBacks)
        .where(eq(lentRecordTakeBacks.organizationId, w.org.organizationId)),
    ).toEqual([]);

    // The same lot in two conditions, within what is with them.
    await takeBack(w.org, record.id, [
      good({ lotId: lotOf('B-1'), quantity: '3' }),
      good({
        lotId: lotOf('B-1'),
        quantity: '1',
        condition: 'damaged',
        note: 'Cap cracked',
        toLocationId: w.quarantine,
      }),
    ]).expect(204);
    expect(
      (await read(w.org, record.id)).lines[0].lots.map((lot) => [
        lot.lotCode,
        lot.back,
        lot.stillWithThem,
      ]),
    ).toEqual([
      ['B-1', '4.0000', '0.0000'],
      ['B-2', '0.0000', '6.0000'],
    ]);
    expect(await apart(w.org)).toEqual([]);
  });

  it('locks the record first, so two take-backs sent at once leave the figures right (E7)', async () => {
    const w = await world();
    await receive(w.org.agent, w.stand, w.shelfA, '10');
    const record = await lent(w, [{ variantId: w.stand, quantity: '10' }]);
    const six: Pile = {
      lineId: record.lines[0].id,
      quantity: '6',
      condition: 'good',
      toLocationId: w.shelfA,
    };

    const both = await Promise.all([
      takeBack(w.org, record.id, [six]),
      takeBack(w.org, record.id, [six]),
    ]);
    expect(both.map((res) => res.status).sort()).toEqual([204, 409]);
    const refused = both.find((res) => res.status === 409)!;
    expect(message(refused)).toBe(
      said('en', 'loans.takeBack.moreThanWithThem', {
        count: '4',
        sku: 'STAND',
        lot: '',
        tracked: 'no',
      }),
    );

    const after = await read(w.org, record.id);
    expect(after.lines[0]).toMatchObject({
      back: '6.0000',
      stillWithThem: '4.0000',
    });
    expect(after.takeBacks).toHaveLength(1);
    expect(await codeRow(w.org, w.stand)).toMatchObject({
      usable: '6.0000',
      lent: '4.0000',
    });
    expect(await apart(w.org)).toEqual([]);
  });

  it('undoes the last take-back by the movements it wrote, its goods to the holder’s place again and a record it closed lent again; refuses one not the last, none, a shelf holding less, and Undo hand-over while anything is back (E11; #825’s 31)', async () => {
    const w = await world();
    await receive(w.org.agent, w.stand, w.shelfA, '10');
    const record = await lent(w, [{ variantId: w.stand, quantity: '10' }]);
    const lineId = record.lines[0].id;
    const holder = await holderPlaceOf(app, w.org, w.acme);

    await takeBack(w.org, record.id, [
      { lineId, quantity: '6', condition: 'good', toLocationId: w.shelfA },
    ]).expect(204);
    const first = (await read(w.org, record.id)).takeBacks[0].id;
    const sixBack = await piles(w.org);
    await takeBack(w.org, record.id, [
      { lineId, quantity: '2', condition: 'good', toLocationId: w.shelfA },
      {
        lineId,
        quantity: '2',
        condition: 'damaged',
        note: 'Scratched',
        toLocationId: w.quarantine,
      },
    ]).expect(204);
    const closed = await read(w.org, record.id);
    expect(closed.status).toBe('closed');
    const second = closed.takeBacks[0].id;
    expect(closed.takeBacks.map((each) => each.id)).toEqual([second, first]);

    const back = await w.org.agent
      .post(`/v1/lent-records/${record.id}/undo-hand-over`)
      .send({ reason: 'Wrong record' })
      .expect(409);
    expect(message(back)).toBe(
      said('en', 'loans.undoHandOver.notLent', {
        number: record.number,
        status: 'closed',
      }),
    );

    const notLast = await undo(w.org, record.id, first, 'Counted wrong');
    expect(notLast.status).toBe(409);
    expect(message(notLast)).toBe(
      said('en', 'loans.undoTakeBack.notLast', {
        kind: 'loan',
        number: record.number,
      }),
    );

    await undo(w.org, record.id, second, 'Counted wrong').expect(204);
    const reopened = await read(w.org, record.id);
    expect(reopened).toMatchObject({
      status: 'lent',
      lines: [{ back: '6.0000', stillWithThem: '4.0000' }],
    });
    expect(reopened.takeBacks.map((each) => each.id)).toEqual([first]);
    expect(await piles(w.org)).toEqual(sixBack);
    expect(await apart(w.org)).toEqual([]);

    const undoMoves = await db
      .select()
      .from(stockMovements)
      .where(
        and(
          eq(stockMovements.organizationId, w.org.organizationId),
          eq(stockMovements.reasonDetail, 'take_back_undone'),
        ),
      );
    expect(undoMoves).toHaveLength(2);
    for (const move of undoMoves) {
      expect(move).toMatchObject({
        reason: 'transfer',
        toLocationId: holder,
        referenceType: 'lent_record',
        referenceId: record.id,
        note: 'Counted wrong',
        quantity: '2.0000',
      });
    }
    const [undone] = await db
      .select()
      .from(lentRecordTakeBacks)
      .where(eq(lentRecordTakeBacks.id, second));
    expect(undone).toMatchObject({ undoReason: 'Counted wrong' });
    expect(undone.undoneAt).not.toBeNull();
    expect(
      (await auditOf(w.org, 'lent_record.take_back_undone')).map(
        (entry) => entry.payload,
      ),
    ).toEqual([{ items: ['STAND 2', 'STAND 2'], reopened: true }]);

    // Undo hand-over waits until nothing is back.
    const stillBack = await w.org.agent
      .post(`/v1/lent-records/${record.id}/undo-hand-over`)
      .send({ reason: 'Wrong record' })
      .expect(409);
    expect(message(stillBack)).toBe(
      said('en', 'loans.undoHandOver.takenBack', { number: record.number }),
    );
    await undo(w.org, record.id, first, 'Wrong record').expect(204);
    const none = await undo(w.org, record.id, first, 'Twice');
    expect(none.status).toBe(409);
    expect(message(none)).toBe(
      said('en', 'loans.undoTakeBack.none', { number: record.number }),
    );
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/undo-hand-over`)
      .send({ reason: 'Wrong record' })
      .expect(204);

    // A shelf that no longer holds what the take-back put there.
    const again = await lent(w, [{ variantId: w.stand, quantity: '4' }]);
    await takeBack(w.org, again.id, [
      {
        lineId: again.lines[0].id,
        quantity: '3',
        condition: 'damaged',
        note: 'Wet',
        toLocationId: w.quarantine,
      },
    ]).expect(204);
    await w.org.agent
      .post('/v1/stock/movements')
      .send({
        variantId: w.stand,
        fromLocationId: w.quarantine,
        toLocationId: w.shelfA,
        quantity: '2',
        reason: 'transfer',
      })
      .expect(201);
    const takeBackId = (await read(w.org, again.id)).takeBacks[0].id;
    const short = await undo(w.org, again.id, takeBackId, 'Counted wrong');
    expect(short.status).toBe(409);
    expect(message(short)).toBe(
      said('en', 'loans.undoTakeBack.shelfShort', {
        place: 'Main › Quarantine',
        onHand: '1',
        sku: 'STAND',
        lot: '',
        tracked: 'no',
        quantity: '3',
      }),
    );
    expect((await read(w.org, again.id)).takeBacks).toHaveLength(1);
  });

  it('takes back an item lent before its lot tracking started in its start lot, each record naming the lot with a line in its History; Undo hand-over refused after that, the last take-back still undone (S2a, F62)', async () => {
    const w = await world();
    await receive(w.org.agent, w.stand, w.shelfA, '20');
    const partly = await lent(w, [{ variantId: w.stand, quantity: '10' }]);
    await takeBack(w.org, partly.id, [
      {
        lineId: partly.lines[0].id,
        quantity: '4',
        condition: 'good',
        toLocationId: w.shelfA,
      },
    ]).expect(204);
    const whole = await lent(w, [{ variantId: w.stand, quantity: '3' }]);
    const back = await lent(w, [{ variantId: w.stand, quantity: '2' }]);
    await takeBack(w.org, back.id, [
      {
        lineId: back.lines[0].id,
        quantity: '2',
        condition: 'good',
        toLocationId: w.shelfA,
      },
    ]).expect(204);
    const holder = await holderPlaceOf(app, w.org, w.acme);

    const [{ product_id: productId }] = (
      await db.execute<{ product_id: string }>(
        sql`select product_id from product_variants where id = ${w.stand}::uuid`,
      )
    ).rows;
    const { lot } = body<{ lot: { id: string; code: string } }>(
      await w.org.agent
        .post(`/v1/products/${productId}/variants/${w.stand}/lot-tracking`)
        .send({ expiry: 'unknown' })
        .expect(201),
    );

    // The stock at the holder's place went into the lot where it is, and
    // each record names the lot, what left and what is back.
    expect(
      (await piles(w.org)).map((pile) => [
        pile.locationId,
        pile.lotId,
        pile.quantity,
      ]),
    ).toEqual(
      expect.arrayContaining([
        [holder, lot.id, '9.0000'],
        [w.shelfA, lot.id, '11.0000'],
      ]),
    );
    expect((await read(w.org, partly.id)).lines[0].lots).toEqual([
      expect.objectContaining({
        lotId: lot.id,
        lotCode: lot.code,
        quantity: '10.0000',
        back: '4.0000',
        stillWithThem: '6.0000',
      }),
    ]);
    expect((await read(w.org, partly.id)).takeBacks[0].piles[0].lotId).toBe(
      lot.id,
    );
    expect((await read(w.org, whole.id)).lines[0].lots).toEqual([
      expect.objectContaining({ lotId: lot.id, stillWithThem: '3.0000' }),
    ]);
    expect((await read(w.org, back.id)).lines[0].lots).toEqual([
      expect.objectContaining({ lotId: lot.id, stillWithThem: '0.0000' }),
    ]);
    expect(await apart(w.org)).toEqual([]);

    // A line in the History of each record with goods still out, in the
    // reader's language.
    expect(await auditOf(w.org, 'lent_record.lots_started')).toEqual([
      {
        resourceId: partly.id,
        payload: {
          sku: 'STAND',
          stillWithThem: '6',
          lotId: { id: lot.id, label: lot.code },
        },
      },
      {
        resourceId: whole.id,
        payload: {
          sku: 'STAND',
          stillWithThem: '3',
          lotId: { id: lot.id, label: lot.code },
        },
      },
    ]);
    const history = body<{
      entries: {
        action: string;
        actionName: string;
        details: { field: string; value: { text: string } | null }[];
      }[];
    }>(
      await w.org.agent
        .get('/v1/audit')
        .query({ resourceId: whole.id })
        .set('Accept-Language', 'zh-Hans')
        .expect(200),
    ).entries;
    expect(history[0]).toMatchObject({
      action: 'lent_record.lots_started',
      actionName: said('zh-Hans', 'audit.action.lentRecordLotsStarted'),
    });
    expect(
      history[0].details.map((detail) => [detail.field, detail.value?.text]),
    ).toEqual([
      // In the order a jsonb payload keeps its keys.
      [said('zh-Hans', 'audit.field.sku'), 'STAND'],
      [said('zh-Hans', 'audit.field.lotId'), lot.code],
      [said('zh-Hans', 'audit.field.stillWithThem'), '3'],
    ]);

    // Undo hand-over: refused once the start changed what left (F62).
    const started = await w.org.agent
      .post(`/v1/lent-records/${whole.id}/undo-hand-over`)
      .send({ reason: 'Wrong record' })
      .expect(409);
    expect(message(started)).toBe(
      said('en', 'loans.undoHandOver.lotsStarted', {
        sku: 'STAND',
        number: whole.number,
      }),
    );

    // Take back reads the record's lot: none is no longer enough.
    const noLot = await takeBack(w.org, whole.id, [
      {
        lineId: whole.lines[0].id,
        quantity: '1',
        condition: 'good',
        toLocationId: w.shelfA,
      },
    ]).expect(400);
    expect(message(noLot)).toBe(
      said('en', 'loans.takeBack.lotOfLine', {
        kind: 'loan',
        sku: 'STAND',
        number: whole.number,
        tracked: 'yes',
      }),
    );

    // The last take-back before the start is undone in the lot, and so is
    // the one that closed a record before it.
    const before = (await read(w.org, partly.id)).takeBacks[0].id;
    await undo(w.org, partly.id, before, 'Counted wrong').expect(204);
    expect((await read(w.org, partly.id)).lines[0].lots).toEqual([
      expect.objectContaining({ back: '0.0000', stillWithThem: '10.0000' }),
    ]);
    const closing = (await read(w.org, back.id)).takeBacks[0].id;
    await undo(w.org, back.id, closing, 'Never came').expect(204);
    expect(await read(w.org, back.id)).toMatchObject({
      status: 'lent',
      lines: [{ stillWithThem: '2.0000' }],
    });
    expect(await apart(w.org)).toEqual([]);

    for (const [record, quantity] of [
      [partly, '10'],
      [whole, '3'],
      [back, '2'],
    ] as const) {
      await takeBack(w.org, record.id, [
        {
          lineId: record.lines[0].id,
          lotId: lot.id,
          quantity,
          condition: 'good',
          toLocationId: w.shelfA,
        },
      ]).expect(204);
      expect((await read(w.org, record.id)).status).toBe('closed');
    }
    expect(await codeRow(w.org, w.stand)).toMatchObject({
      onHand: '20.0000',
      usable: '20.0000',
      lent: '0.0000',
    });
    expect(await apart(w.org)).toEqual([]);
  });

  it('is taken back and undone with stock.move alone, and never across organizations (A3)', async () => {
    const w = await world();
    await receive(w.org.agent, w.stand, w.shelfA, '5');
    const record = await lent(w, [{ variantId: w.stand, quantity: '2' }]);
    const pile: Pile = {
      lineId: record.lines[0].id,
      quantity: '1',
      condition: 'good',
      toLocationId: w.shelfA,
    };
    const viewer = await addViewer(app, w.org, 'viewer@alpha.test');
    await viewer
      .post(`/v1/lent-records/${record.id}/take-back`)
      .send({ piles: [pile] })
      .expect(403);

    await takeBack(w.org, record.id, [pile]).expect(204);
    const takeBackId = (await read(w.org, record.id)).takeBacks[0].id;
    await viewer
      .post(`/v1/lent-records/${record.id}/undo-take-back`)
      .send({ takeBackId, reason: 'Not mine' })
      .expect(403);

    const beta = await world('beta');
    await beta.org.agent
      .post(`/v1/lent-records/${record.id}/take-back`)
      .send({ piles: [{ ...pile, toLocationId: beta.shelfA }] })
      .expect(404);
    await beta.org.agent
      .post(`/v1/lent-records/${record.id}/undo-take-back`)
      .send({ takeBackId, reason: 'Not ours' })
      .expect(404);
    expect((await read(w.org, record.id)).takeBacks).toHaveLength(1);
  });
});
