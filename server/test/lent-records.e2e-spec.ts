import type { INestApplication } from '@nestjs/common';
import { and, asc, desc, eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  lentRecords,
  stockLevels,
  stockMovements,
  valuationPools,
} from '../src/database/schema';
import { keptAndWorkedOut, todayFor } from './utils/code-facts';
import {
  addViewer,
  body,
  createE2eApp,
  createLocation,
  createPartner,
  createVariant,
  registerOrganization,
} from './utils/fixtures';
import { lendToHolder } from './utils/holders';
import { resetDatabase } from './utils/reset-db';

interface Line {
  id: string;
  variantId: string;
  sku: string;
  description: string;
  quantity: string;
  freeNow: string | null;
}

interface LentRecord {
  id: string;
  number: string;
  status: string;
  partnerId: string | null;
  partnerName: string | null;
  whoAndWhere: string | null;
  purpose: string;
  contact: string | null;
  expectedBack: string;
  theirReference: string | null;
  note: string | null;
  raisedByName: string;
  cancelledAt: string | null;
  lines: Line[];
}

interface Refusal {
  message: string;
}

/** The day `days` after a YYYY-MM-DD day, before it when negative. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Lent records raised, read, changed and cancelled (ADR-099, R2): a record
 * names items and quantities, held by a partner or by our own people, and
 * moves nothing until Hand over. More than is free is no refusal; the read
 * says what is free beside each line. A refused raise leaves nothing, its
 * number included.
 */
describe('Lent records (e2e)', () => {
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
   * A partner, Acme Retail, and a shelf, Main; Vitamin C, VITC-100, 20 on
   * Main, 4 of them already with Acme and 5 held for a confirmed sale, so
   * 11 are free; and Elderberry syrup, ELD-250, tracked by lot, none on
   * hand.
   */
  async function world(slug = 'alpha') {
    const org = await registerOrganization(app, slug);
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const vitamin = await createVariant(org.agent, {
      type: 'good',
      name: 'Vitamin C',
      variant: { sku: 'VITC-100' },
    });
    const syrup = await createVariant(org.agent, {
      type: 'good',
      name: 'Elderberry syrup',
      variant: { sku: 'ELD-250', tracksLots: true },
    });
    await org.agent
      .post('/v1/stock/movements')
      .send({
        variantId: vitamin,
        toLocationId: main,
        quantity: '20',
        reason: 'receipt',
      })
      .expect(201);
    await lendToHolder(app, org, {
      variantId: vitamin,
      fromLocationId: main,
      quantity: '4',
      partnerId: acme,
    });

    const sale = body<{ order: { id: string } }>(
      await org.agent
        .post('/v1/orders')
        .send({
          partnerId: acme,
          direction: 'sale',
          lines: [
            {
              variantId: vitamin,
              quantityOrdered: '5',
              unitPrice: '12.5',
              currency: 'CAD',
            },
          ],
        })
        .expect(201),
    ).order;
    await org.agent
      .patch(`/v1/orders/${sale.id}`)
      .send({ status: 'confirmed' })
      .expect(204);

    const today = await todayFor(db, org.organizationId);
    return { org, acme, main, vitamin, syrup, today };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /** A record lent to Acme for a show, a week from today. */
  function toAcme(w: World, changes: Record<string, unknown> = {}) {
    return {
      partnerId: w.acme,
      purpose: 'show',
      contact: 'Li Wei · 604-555-0142',
      expectedBack: dayFrom(w.today, 7),
      note: 'Booth 12, Vancouver Health Show.',
      lines: [
        { variantId: w.vitamin, quantity: '12' },
        { variantId: w.syrup, quantity: '1' },
      ],
      ...changes,
    };
  }

  async function raise(w: World, changes: Record<string, unknown> = {}) {
    return body<{ lentRecord: LentRecord }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send(toAcme(w, changes))
        .expect(201),
    ).lentRecord;
  }

  async function read(w: World, id: string) {
    return body<{ lentRecord: LentRecord }>(
      await w.org.agent.get(`/v1/lent-records/${id}`).expect(200),
    ).lentRecord;
  }

  /**
   * Stock and every count as they stand: each pile, how many movements,
   * the value pools, the kept counts (ADR-095), Stock's rows and their
   * counts, and Home's.
   */
  async function standing(w: World) {
    const organizationId = w.org.organizationId;
    const levels = await db
      .select({
        locationId: stockLevels.locationId,
        variantId: stockLevels.variantId,
        lotId: stockLevels.lotId,
        quantity: stockLevels.quantity,
      })
      .from(stockLevels)
      .where(eq(stockLevels.organizationId, organizationId))
      .orderBy(asc(stockLevels.locationId), asc(stockLevels.variantId));
    const movements = await db
      .select({ id: stockMovements.id })
      .from(stockMovements)
      .where(eq(stockMovements.organizationId, organizationId));
    const pools = await db
      .select()
      .from(valuationPools)
      .where(eq(valuationPools.organizationId, organizationId))
      .orderBy(asc(valuationPools.id));
    const { kept } = await keptAndWorkedOut(db, organizationId);
    const get = async (path: string) =>
      body<unknown>(await w.org.agent.get(path).expect(200));

    return {
      levels,
      movements: movements.length,
      pools,
      kept,
      codes: await get('/v1/stock/by-code'),
      counts: await get('/v1/stock/by-code/counts'),
      home: await get('/v1/home'),
    };
  }

  it('raises a record to hand over, numbered LN-, each line with what is free now, and moves nothing (R2)', async () => {
    const w = await world();
    const before = await standing(w);

    const lent = await raise(w);
    expect(lent).toMatchObject({
      number: 'LN-000001',
      status: 'to_hand_over',
      partnerId: w.acme,
      partnerName: 'Acme Retail',
      whoAndWhere: null,
      purpose: 'show',
      contact: 'Li Wei · 604-555-0142',
      expectedBack: dayFrom(w.today, 7),
      theirReference: null,
      note: 'Booth 12, Vancouver Health Show.',
      raisedByName: 'Owner',
      cancelledAt: null,
    });
    // 12 asked of 11 free is lent all the same (R2): the read says so.
    expect(lent.lines).toEqual([
      expect.objectContaining({
        variantId: w.vitamin,
        sku: 'VITC-100',
        description: 'Vitamin C',
        quantity: '12.0000',
        freeNow: '11.0000',
      }),
      expect.objectContaining({
        variantId: w.syrup,
        sku: 'ELD-250',
        quantity: '1.0000',
        freeNow: '0.0000',
      }),
    ]);
    expect(await read(w, lent.id)).toEqual(lent);

    // Our own people, with a name and a place in words (Q3a).
    const own = await raise(w, {
      partnerId: undefined,
      whoAndWhere: 'Maria, sales car',
      purpose: 'try_or_use',
      theirReference: 'TICKET-88',
    });
    expect(own).toMatchObject({
      number: 'LN-000002',
      partnerId: null,
      partnerName: null,
      whoAndWhere: 'Maria, sales car',
      theirReference: 'TICKET-88',
    });

    expect(await standing(w)).toEqual(before);

    // Audited with its holder, why, day and lines; the note, the contact
    // and our own people's words stay out (ADR-018).
    const [entry] = await db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, 'lent_record.created'),
          eq(auditLog.resourceId, own.id),
        ),
      );
    expect(entry.payload).toMatchObject({
      purpose: 'try_or_use',
      theirReference: 'TICKET-88',
    });
    const said = JSON.stringify(entry.payload);
    expect(said).not.toContain('Booth 12');
    expect(said).not.toContain('Li Wei');
    expect(said).not.toContain('Maria');
  });

  it('refuses a retired partner, an item twice, a day already past, the holder both ways or neither, and Other with no note, each saying what to do, saving nothing (R2)', async () => {
    const w = await world();
    const other = await world('beta');
    const refused = async (changes: Record<string, unknown>, status = 400) =>
      body<Refusal>(
        await w.org.agent
          .post('/v1/lent-records')
          .send(toAcme(w, changes))
          .expect(status),
      ).message;

    expect(
      await refused({
        lines: [
          { variantId: w.vitamin, quantity: '2' },
          { variantId: w.vitamin, quantity: '3' },
        ],
      }),
    ).toBe('VITC-100 is on this record twice. Put all of it on one line.');
    expect(await refused({ expectedBack: dayFrom(w.today, -1) })).toBe(
      'Choose today or a later day.',
    );
    expect(await refused({ whoAndWhere: 'Maria, sales car' })).toBe(
      'Goods lent are held by a partner or by our own people, not both. Choose one.',
    );
    expect(await refused({ partnerId: undefined })).toBe(
      'Say who of our own people has the goods, and where, such as “Maria, sales car”.',
    );
    expect(await refused({ purpose: 'other', note: undefined })).toBe(
      'Why is Other, so the note needs to say why the goods go.',
    );
    expect(await refused({ partnerId: other.acme })).toBe(
      'That partner is not in this organization. Choose one from the list.',
    );
    expect(
      await refused({ lines: [{ variantId: other.vitamin, quantity: '1' }] }),
    ).toBe('That item is not in this organization. Choose one from the list.');

    await w.org.agent
      .patch(`/v1/partners/${w.acme}`)
      .send({ isActive: false })
      .expect(204);
    expect(await refused({}, 409)).toBe(
      'Acme Retail is retired, so nothing new can be lent to them. Choose another holder.',
    );

    // Nothing was saved, and no number was taken: today is a day too.
    expect(
      await db
        .select({ id: lentRecords.id })
        .from(lentRecords)
        .where(eq(lentRecords.organizationId, w.org.organizationId)),
    ).toEqual([]);
    const lent = await raise(w, {
      partnerId: undefined,
      whoAndWhere: 'Maria, sales car',
      expectedBack: w.today,
    });
    expect(lent.number).toBe('LN-000001');
  });

  it('changes a record to hand over, its lines replaced whole, and moves nothing; a day kept as it was is not refused (R2)', async () => {
    const w = await world();
    const lent = await raise(w);
    const before = await standing(w);

    await w.org.agent
      .patch(`/v1/lent-records/${lent.id}`)
      .send({
        partnerId: null,
        whoAndWhere: 'Maria, sales car',
        purpose: 'repair',
        contact: '',
        expectedBack: dayFrom(w.today, 10),
        theirReference: 'RS-4410',
        lines: [{ variantId: w.syrup, quantity: '2' }],
      })
      .expect(204);
    const changed = await read(w, lent.id);
    expect(changed).toMatchObject({
      number: 'LN-000001',
      status: 'to_hand_over',
      partnerId: null,
      whoAndWhere: 'Maria, sales car',
      purpose: 'repair',
      contact: null,
      expectedBack: dayFrom(w.today, 10),
      theirReference: 'RS-4410',
      note: 'Booth 12, Vancouver Health Show.',
    });
    expect(changed.lines).toEqual([
      expect.objectContaining({ variantId: w.syrup, quantity: '2.0000' }),
    ]);

    // Back to a partner, and an item twice refused as at the raise.
    await w.org.agent
      .patch(`/v1/lent-records/${lent.id}`)
      .send({ partnerId: w.acme })
      .expect(204);
    expect(await read(w, lent.id)).toMatchObject({
      partnerId: w.acme,
      whoAndWhere: null,
    });
    const twice = await w.org.agent
      .patch(`/v1/lent-records/${lent.id}`)
      .send({
        lines: [
          { variantId: w.syrup, quantity: '1' },
          { variantId: w.syrup, quantity: '1' },
        ],
      })
      .expect(400);
    expect(body<Refusal>(twice).message).toBe(
      'ELD-250 is on this record twice. Put all of it on one line.',
    );

    // A record whose day has passed keeps it through a change of its
    // note; a day changed to one already past is refused.
    await db
      .update(lentRecords)
      .set({ expectedBack: dayFrom(w.today, -2) })
      .where(eq(lentRecords.id, lent.id));
    await w.org.agent
      .patch(`/v1/lent-records/${lent.id}`)
      .send({
        note: 'Asked for two more days.',
        expectedBack: dayFrom(w.today, -2),
      })
      .expect(204);
    const past = await w.org.agent
      .patch(`/v1/lent-records/${lent.id}`)
      .send({ expectedBack: dayFrom(w.today, -1) })
      .expect(400);
    expect(body<Refusal>(past).message).toBe('Choose today or a later day.');

    expect(await standing(w)).toEqual(before);

    // From what it held to what was sent (ADR-018), the note and our own
    // people's words left out.
    const [entry] = await db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, 'lent_record.updated'),
          eq(auditLog.resourceId, lent.id),
        ),
      )
      .orderBy(asc(auditLog.createdAt))
      .limit(1);
    // A partner and an item read with their names (ADR-076).
    const vitamin = { id: w.vitamin, label: 'VITC-100' };
    const syrup = { id: w.syrup, label: 'ELD-250' };
    expect(entry.payload).toMatchObject({
      partnerId: { from: { id: w.acme, label: 'Acme Retail' }, to: null },
      purpose: { from: 'show', to: 'repair' },
      expectedBack: { from: dayFrom(w.today, 7), to: dayFrom(w.today, 10) },
      theirReference: { from: null, to: 'RS-4410' },
      lines: {
        // As the page writes them (#160, review 25).
        from: [
          { variantId: vitamin, quantity: '12' },
          { variantId: syrup, quantity: '1' },
        ],
        to: [{ variantId: syrup, quantity: '2' }],
      },
    });
    expect(JSON.stringify(entry.payload)).not.toContain('Maria');
  });

  it('writes no Lines change for a Save that changes nothing, nor for a note alone, the lines compared on what a person sees and never their ids (C1)', async () => {
    const w = await world();
    const lent = await raise(w);
    const updates = async () =>
      db
        .select({ payload: auditLog.payload })
        .from(auditLog)
        .where(
          and(
            eq(auditLog.action, 'lent_record.updated'),
            eq(auditLog.resourceId, lent.id),
          ),
        );
    // Everything Edit sends, each line with its id, as the dialog does.
    const asEdit = (changes: Record<string, unknown> = {}) => ({
      partnerId: lent.partnerId,
      purpose: lent.purpose,
      expectedBack: lent.expectedBack,
      theirReference: lent.theirReference ?? '',
      contact: lent.contact ?? '',
      note: lent.note ?? '',
      lines: lent.lines.map((line) => ({
        id: line.id,
        variantId: line.variantId,
        quantity: line.quantity.replace(/\.?0+$/, ''),
      })),
      ...changes,
    });

    await w.org.agent
      .patch(`/v1/lent-records/${lent.id}`)
      .send(asEdit())
      .expect(204);
    await w.org.agent
      .patch(`/v1/lent-records/${lent.id}`)
      .send(asEdit({ note: 'Back by the morning van.' }))
      .expect(204);
    expect(await updates()).toEqual([]);

    // A quantity changed is a change, as the page writes it.
    const [first, ...rest] = asEdit().lines;
    await w.org.agent
      .patch(`/v1/lent-records/${lent.id}`)
      .send(asEdit({ lines: [{ ...first, quantity: '5' }, ...rest] }))
      .expect(204);
    const [entry] = await updates();
    type Side = { variantId: { id: string }; quantity: string }[];
    const { from, to } = (entry.payload as { lines: { from: Side; to: Side } })
      .lines;
    const read = (side: Side) =>
      side.map((line) => [line.variantId.id, line.quantity]).sort();
    expect(read(from)).toEqual(
      asEdit()
        .lines.map((line) => [line.variantId, line.quantity])
        .sort(),
    );
    expect(read(to)).toEqual(
      [
        [first.variantId, '5'],
        ...rest.map((line) => [line.variantId, line.quantity]),
      ].sort(),
    );
    expect(JSON.stringify(entry.payload)).not.toContain(first.id);
  });

  it('refuses a line id the record no longer has, as borrowed Edit does, saving nothing (S61a, 2nd 17)', async () => {
    const w = await world();
    const lent = await raise(w);
    const [first, second] = lent.lines;
    // Another tab removed the second line; this one still sends it.
    await w.org.agent
      .patch(`/v1/lent-records/${lent.id}`)
      .send({
        lines: [{ id: first.id, variantId: first.variantId, quantity: '12' }],
      })
      .expect(204);

    const refused = await w.org.agent
      .patch(`/v1/lent-records/${lent.id}`)
      .send({
        lines: [
          { id: first.id, variantId: first.variantId, quantity: '12' },
          { id: second.id, variantId: second.variantId, quantity: '3' },
        ],
      })
      .expect(400);
    expect(body<Refusal>(refused).message).toBe(
      `This line is no longer on ${lent.number}. Open the record again to see it as it is now.`,
    );
    expect((await read(w, lent.id)).lines.map((line) => line.id)).toEqual([
      first.id,
    ]);
  });

  it('cancels a record to hand over, and refuses a change or a cancel once handed over or cancelled, saying what to do instead (R2)', async () => {
    const w = await world();
    const lent = await raise(w);
    const cancelled = await raise(w);
    const before = await standing(w);

    // As Hand over leaves it, its stock aside: what moves is its own test's
    // (lent-hand-over.e2e-spec.ts).
    await db
      .update(lentRecords)
      .set({
        status: 'lent',
        fromLocationId: w.main,
        handedOverAt: new Date(),
        handedOverBy: w.org.userId,
      })
      .where(eq(lentRecords.id, lent.id));
    const change = await w.org.agent
      .patch(`/v1/lent-records/${lent.id}`)
      .send({ note: 'Later.' })
      .expect(409);
    expect(body<Refusal>(change).message).toBe(
      'LN-000001 has been handed over, so it can no longer be changed. Move the day… changes when it is expected back, and Take back… records what comes back.',
    );
    const cancel = await w.org.agent
      .post(`/v1/lent-records/${lent.id}/cancel`)
      .expect(409);
    expect(body<Refusal>(cancel).message).toBe(
      'LN-000001 has been handed over, so it can no longer be cancelled. Undo hand-over first, or take the goods back.',
    );

    await w.org.agent
      .post(`/v1/lent-records/${cancelled.id}/cancel`)
      .expect(204);
    const read2 = await read(w, cancelled.id);
    expect(read2.status).toBe('cancelled');
    expect(read2.cancelledAt).not.toBeNull();
    // Free now is the raise's question alone.
    expect(read2.lines.map((line) => line.freeNow)).toEqual([null, null]);

    const again = await w.org.agent
      .post(`/v1/lent-records/${cancelled.id}/cancel`)
      .expect(409);
    expect(body<Refusal>(again).message).toBe(
      'LN-000002 is already cancelled.',
    );
    const late = await w.org.agent
      .patch(`/v1/lent-records/${cancelled.id}`)
      .send({ note: 'Later.' })
      .expect(409);
    expect(body<Refusal>(late).message).toBe(
      'LN-000002 is cancelled, so it can no longer be changed. Lend… raises a new record.',
    );

    // Back as it was raised, since Home's Lent and borrowed counts a lent
    // record (ADR-099, S1a): what the refusals and the cancel left.
    await db
      .update(lentRecords)
      .set({
        status: 'to_hand_over',
        fromLocationId: null,
        handedOverAt: null,
        handedOverBy: null,
      })
      .where(eq(lentRecords.id, lent.id));
    expect(await standing(w)).toEqual(before);
  });

  it('is read with stock.view and raised, changed and cancelled with stock.move, and never across organizations (A3)', async () => {
    const w = await world();
    const lent = await raise(w);
    const viewer = await addViewer(app, w.org, 'viewer@alpha.example.com');

    await viewer.get(`/v1/lent-records/${lent.id}`).expect(200);
    await viewer.post('/v1/lent-records').send(toAcme(w)).expect(403);
    await viewer
      .patch(`/v1/lent-records/${lent.id}`)
      .send({ note: 'Later.' })
      .expect(403);
    await viewer.post(`/v1/lent-records/${lent.id}/cancel`).expect(403);

    const beta = await registerOrganization(app, 'beta');
    const missing = await beta.agent
      .get(`/v1/lent-records/${lent.id}`)
      .expect(404);
    // Words that name no kind, since nobody knows the record's (second
    // review 2-15; words Ⓗ).
    expect(body<Refusal>(missing).message).toBe('No such record');
    expect(
      body<Refusal>(
        await beta.agent
          .get(`/v1/lent-records/${lent.id}`)
          .set('Accept-Language', 'zh-Hans')
          .expect(404),
      ).message,
    ).toBe('没有这张单据');
    await beta.agent
      .patch(`/v1/lent-records/${lent.id}`)
      .send({ note: 'Later.' })
      .expect(404);
    await beta.agent.post(`/v1/lent-records/${lent.id}/cancel`).expect(404);

    const [kept] = await db
      .select({ status: lentRecords.status })
      .from(lentRecords)
      .where(eq(lentRecords.id, lent.id))
      .orderBy(desc(lentRecords.createdAt));
    expect(kept.status).toBe('to_hand_over');
  });
});
