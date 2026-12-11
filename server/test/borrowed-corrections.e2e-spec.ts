import type { INestApplication } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  auditLog,
  borrowedRecords,
  stockLevels,
  stockMovements,
  valuationPools,
} from '../src/database/schema';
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
import { said } from './utils/said';

interface Line {
  id: string;
  variantId: string | null;
  sku: string | null;
  description: string;
  lotOrSerial: string | null;
  locationId: string;
  quantity: string;
  givenBack: string;
  lostOrDamaged: string;
  stillHere: string;
}

interface Settlement {
  id: string;
  outcome: string;
  undoneAt: string | null;
  undoneByName: string | null;
  undoReason: string | null;
  lines: { lineId: string; quantity: string }[];
}

interface BorrowedRecord {
  id: string;
  number: string;
  status: string;
  partnerId: string;
  partnerName: string;
  purpose: string;
  contact: string | null;
  giveBackBy: string;
  daysLate: number | null;
  theirReference: string | null;
  conditionOnArrival: string | null;
  note: string | null;
  cancelledAt: string | null;
  cancelledByName: string | null;
  cancelReason: string | null;
  lines: Line[];
  settlements: Settlement[];
  dayMoves: {
    fromDay: string;
    toDay: string;
    reason: string;
    movedByName: string;
  }[];
}

interface Page {
  entries: { id: string; status: string; dayMoves: number }[];
  counts: Record<string, number> | null;
}

/** The day `days` after a YYYY-MM-DD day. */
function dayFrom(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * A borrowed record's corrections (ADR-099, R7; S19a), as a lent record's
 * are made: Edit…, Move the day…, Cancel record…, Undo the last give-back
 * and Undo lost or damaged, each in History and none touching stock; the
 * record's status and Still here after each, and Home's Borrowed tile and
 * the tab's Late counted by the same reads.
 */
describe('Borrowed records corrected (e2e)', () => {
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

  /** Pacific Labs and Coastal Tools; Main › Lab bench; STAND, ours too. */
  async function world(slug = 'alpha') {
    const org = await registerOrganization(app, slug);
    const labs = await createPartner(org.agent, { name: 'Pacific Labs' });
    const tools = await createPartner(org.agent, { name: 'Coastal Tools' });
    const main = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const bench = await createLocation(org.agent, {
      type: 'zone',
      name: 'Lab bench',
      parentId: main,
    });
    const stand = await item(org.agent, 'STAND');
    await receive(org.agent, stand, bench, '10');
    const today = await todayFor(db, org.organizationId);
    return { org, labs, tools, main, bench, stand, today };
  }

  type World = Awaited<ReturnType<typeof world>>;

  /** 3 STAND of theirs and an analyser in words, kept on the lab bench. */
  async function record(w: World): Promise<BorrowedRecord> {
    return body<{ borrowedRecord: BorrowedRecord }>(
      await w.org.agent
        .post('/v1/borrowed-records')
        .send({
          partnerId: w.labs,
          purpose: 'to_use',
          giveBackBy: dayFrom(w.today, 10),
          contact: 'Dr. Chen · 604-555-0177',
          theirReference: 'Loan 7731',
          conditionOnArrival: 'Good, with its case and power cord.',
          lines: [
            { variantId: w.stand, quantity: '3', locationId: w.bench },
            {
              description: 'Moisture analyser, model MA-50',
              lotOrSerial: 'SN 48-2231',
              quantity: '1',
              locationId: w.bench,
            },
          ],
        })
        .expect(201),
    ).borrowedRecord;
  }

  async function read(w: World, id: string) {
    return body<{ borrowedRecord: BorrowedRecord }>(
      await w.org.agent.get(`/v1/borrowed-records/${id}`).expect(200),
    ).borrowedRecord;
  }

  async function list(w: World, query = ''): Promise<Page> {
    return body<Page>(
      await w.org.agent.get(`/v1/borrowed-records${query}`).expect(200),
    );
  }

  /** Home's Borrowed tile: its count and its late. */
  async function tile(w: World) {
    const home = body<{
      cards: { kind: string; count: number; late: number }[];
    }>(await w.org.agent.get('/v1/home').expect(200));
    const card = home.cards.find((one) => one.kind === 'borrowed')!;
    return { count: card.count, late: card.late };
  }

  /** The tab's own reads for the tile: Borrowed, and Borrowed's Late. */
  async function tabCounts(w: World) {
    return {
      count: (await list(w, '?status=borrowed')).entries.length,
      late: (await list(w, '?status=borrowed&due=late')).entries.length,
    };
  }

  async function giveBack(
    w: World,
    id: string,
    lineId: string,
    quantity: string,
  ) {
    await w.org.agent
      .post(`/v1/borrowed-records/${id}/give-back`)
      .send({ lines: [{ lineId, quantity }] })
      .expect(204);
  }

  async function lost(w: World, id: string, lineId: string, quantity: string) {
    await w.org.agent
      .post(`/v1/borrowed-records/${id}/lost-or-damaged`)
      .send({
        lines: [{ lineId, quantity }],
        whatHappened: 'Dropped; the display is cracked.',
        ownerToldOn: w.today,
      })
      .expect(204);
  }

  async function refused(
    request: Promise<{ body: unknown; status: number }>,
    status: number,
  ): Promise<string> {
    const res = await request;
    expect(res.status).toBe(status);
    return (res.body as { message: string }).message;
  }

  /** Stock as it stands: each pile, the movements, the value pools. */
  async function stock(w: World) {
    const organizationId = w.org.organizationId;
    return {
      levels: await db
        .select({
          locationId: stockLevels.locationId,
          variantId: stockLevels.variantId,
          quantity: stockLevels.quantity,
        })
        .from(stockLevels)
        .where(eq(stockLevels.organizationId, organizationId))
        .orderBy(asc(stockLevels.locationId), asc(stockLevels.variantId)),
      movements: (
        await db
          .select({ id: stockMovements.id })
          .from(stockMovements)
          .where(eq(stockMovements.organizationId, organizationId))
      ).length,
      pools: await db
        .select()
        .from(valuationPools)
        .where(eq(valuationPools.organizationId, organizationId))
        .orderBy(asc(valuationPools.id)),
    };
  }

  async function actions(id: string) {
    return db
      .select({ action: auditLog.action, payload: auditLog.payload })
      .from(auditLog)
      .where(eq(auditLog.resourceId, id))
      .orderBy(asc(auditLog.id));
  }

  it('changes every field and the lines while nothing stands given back or lost, a line kept by its id; after a give-back, the contact, their reference and the note alone; closed, nothing; and no stock row, count or value changes (S19a)', async () => {
    const w = await world();
    const before = await stock(w);
    const borrowed = await record(w);
    const [stand, analyser] = borrowed.lines;

    await w.org.agent
      .patch(`/v1/borrowed-records/${borrowed.id}`)
      .send({
        partnerId: w.tools,
        purpose: 'repair_or_test',
        conditionOnArrival: 'Scratched lid.',
        contact: '',
        theirReference: 'Loan 7740',
        note: 'Calibrate before use.',
        lines: [
          {
            id: stand.id,
            variantId: w.stand,
            quantity: '2',
            locationId: w.main,
          },
          {
            description: 'Spare battery',
            quantity: '4',
            locationId: w.bench,
          },
        ],
      })
      .expect(204);
    const changed = await read(w, borrowed.id);
    expect(changed).toMatchObject({
      status: 'borrowed',
      partnerId: w.tools,
      partnerName: 'Coastal Tools',
      purpose: 'repair_or_test',
      conditionOnArrival: 'Scratched lid.',
      contact: null,
      theirReference: 'Loan 7740',
      note: 'Calibrate before use.',
      giveBackBy: dayFrom(w.today, 10),
    });
    // The STAND line kept its id; the analyser's went, a battery's came.
    expect(
      changed.lines.map((line) => [line.description, line.quantity]),
    ).toEqual(
      expect.arrayContaining([
        ['STAND', '2.0000'],
        ['Spare battery', '4.0000'],
      ]),
    );
    expect(changed.lines).toHaveLength(2);
    expect(changed.lines.find((line) => line.sku === 'STAND')?.id).toBe(
      stand.id,
    );
    expect(changed.lines.some((line) => line.id === analyser.id)).toBe(false);

    // Held to a record's rules: Other with no note, a line of another
    // record, a retired owner.
    expect(
      await refused(
        w.org.agent
          .patch(`/v1/borrowed-records/${borrowed.id}`)
          .send({ purpose: 'other', note: '' }),
        400,
      ),
    ).toBe(said('en', 'loans.borrowed.otherNeedsNote'));
    expect(
      await refused(
        w.org.agent.patch(`/v1/borrowed-records/${borrowed.id}`).send({
          lines: [
            {
              id: analyser.id,
              variantId: w.stand,
              quantity: '1',
              locationId: w.bench,
            },
          ],
        }),
        400,
      ),
    ).toBe(said('en', 'loans.borrowed.suchLine'));
    await w.org.agent
      .patch(`/v1/partners/${w.labs}`)
      .send({ isActive: false })
      .expect(204);
    expect(
      await refused(
        w.org.agent
          .patch(`/v1/borrowed-records/${borrowed.id}`)
          .send({ partnerId: w.labs }),
        409,
      ),
    ).toBe(
      said('en', 'loans.borrowed.partnerRetired', { name: 'Pacific Labs' }),
    );

    // Something given back: the contact, their reference and the note
    // alone; the rest refused, saying to undo it first.
    await giveBack(w, borrowed.id, stand.id, '1');
    await w.org.agent
      .patch(`/v1/borrowed-records/${borrowed.id}`)
      .send({ contact: 'Ms. Ito', theirReference: 'Loan 7741', note: '' })
      .expect(204);
    expect(await read(w, borrowed.id)).toMatchObject({
      contact: 'Ms. Ito',
      theirReference: 'Loan 7741',
      note: null,
      purpose: 'repair_or_test',
    });
    expect(
      await refused(
        w.org.agent
          .patch(`/v1/borrowed-records/${borrowed.id}`)
          .send({ purpose: 'to_show' }),
        409,
      ),
    ).toBe(
      said('en', 'loans.borrowed.settledChange', {
        record: borrowed.number,
        outcome: 'given_back',
      }),
    );

    // Closed: nothing changes.
    const battery = changed.lines.find((line) => line.sku === null)!;
    await giveBack(w, borrowed.id, stand.id, '1');
    await giveBack(w, borrowed.id, battery.id, '4');
    expect((await read(w, borrowed.id)).status).toBe('closed');
    expect(
      await refused(
        w.org.agent
          .patch(`/v1/borrowed-records/${borrowed.id}`)
          .send({ note: 'Late note' }),
        409,
      ),
    ).toBe(said('en', 'loans.borrowed.closed', { number: borrowed.number }));

    expect(await stock(w)).toEqual(before);

    // Audited with the owner, why and their reference from and to, the
    // lines as items; the contact, the condition and the note stay out
    // (ADR-018).
    const entries = await actions(borrowed.id);
    const updated = entries.filter(
      (entry) => entry.action === 'borrowed_record.updated',
    );
    expect(updated).toHaveLength(2);
    expect(updated[0].payload).toMatchObject({
      partnerId: {
        from: { id: w.labs, label: 'Pacific Labs' },
        to: { id: w.tools, label: 'Coastal Tools' },
      },
      purpose: { from: 'to_use', to: 'repair_or_test' },
      theirReference: { from: 'Loan 7731', to: 'Loan 7740' },
      items: {
        from: ['STAND 3', 'Moisture analyser, model MA-50 1'],
        to: ['STAND 2', 'Spare battery 4'],
      },
    });
    const kept = JSON.stringify(entries);
    expect(kept).not.toContain('Calibrate');
    expect(kept).not.toContain('Scratched');
    expect(kept).not.toContain('Ms. Ito');
  });

  it('writes no History line for a Save that changes nothing, nor for a note alone, a record with no reference among them (S62a)', async () => {
    const w = await world();
    const borrowed = await record(w);
    await w.org.agent
      .patch(`/v1/borrowed-records/${borrowed.id}`)
      .send({ theirReference: '' })
      .expect(204);
    const was = (await actions(borrowed.id)).length;
    // Everything Edit sends, each line with its id, as the dialog does.
    const asEdit = (changes: Record<string, unknown> = {}) => ({
      partnerId: borrowed.partnerId,
      purpose: borrowed.purpose,
      contact: borrowed.contact ?? '',
      theirReference: '',
      conditionOnArrival: borrowed.conditionOnArrival ?? '',
      note: '',
      lines: borrowed.lines.map((line) => ({
        id: line.id,
        ...(line.variantId
          ? { variantId: line.variantId }
          : { description: line.description }),
        quantity: line.quantity.replace(/\.?0+$/, ''),
        ...(line.lotOrSerial && { lotOrSerial: line.lotOrSerial }),
        locationId: line.locationId,
      })),
      ...changes,
    });

    await w.org.agent
      .patch(`/v1/borrowed-records/${borrowed.id}`)
      .send(asEdit())
      .expect(204);
    await w.org.agent
      .patch(`/v1/borrowed-records/${borrowed.id}`)
      .send(asEdit({ note: 'Kept in the lab, top shelf.' }))
      .expect(204);
    expect(await actions(borrowed.id)).toHaveLength(was);
  });

  it('refuses a line changed after a part is lost or damaged, in its own words (S19a)', async () => {
    const w = await world();
    const borrowed = await record(w);
    await lost(w, borrowed.id, borrowed.lines[1].id, '1');
    expect(
      await refused(
        w.org.agent.patch(`/v1/borrowed-records/${borrowed.id}`).send({
          lines: [
            {
              id: borrowed.lines[0].id,
              variantId: w.stand,
              quantity: '3',
              locationId: w.bench,
            },
          ],
        }),
        409,
      ),
    ).toBe(
      said('en', 'loans.borrowed.settledChange', {
        record: borrowed.number,
        outcome: 'lost_or_damaged',
      }),
    );
  });

  it('moves the day to give back with why, counted on the list and kept in History; a day past, the same day, or a record closed or cancelled refused; late, Home’s tile and the tab’s Late follow the new day (R7 as R6, E8; S19a)', async () => {
    const w = await world();
    const borrowed = await record(w);
    await db
      .update(borrowedRecords)
      .set({ giveBackBy: dayFrom(w.today, -3) })
      .where(eq(borrowedRecords.id, borrowed.id));
    expect(await tile(w)).toEqual({ count: 1, late: 1 });
    expect(await tabCounts(w)).toEqual({ count: 1, late: 1 });

    const next = dayFrom(w.today, 5);
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/move-day`)
      .send({ giveBackBy: next, reason: 'The test runs a week longer.' })
      .expect(204);
    const moved = await read(w, borrowed.id);
    expect(moved).toMatchObject({ giveBackBy: next, daysLate: null });
    expect(moved.dayMoves).toEqual([
      expect.objectContaining({
        fromDay: dayFrom(w.today, -3),
        toDay: next,
        reason: 'The test runs a week longer.',
      }),
    ]);
    expect((await list(w)).entries[0].dayMoves).toBe(1);
    expect(await tile(w)).toEqual({ count: 1, late: 0 });
    expect(await tabCounts(w)).toEqual({ count: 1, late: 0 });

    expect(
      await refused(
        w.org.agent
          .post(`/v1/borrowed-records/${borrowed.id}/move-day`)
          .send({ giveBackBy: dayFrom(w.today, -1), reason: 'Back-dated' }),
        400,
      ),
    ).toBe(said('en', 'loans.dayPast'));
    expect(
      await refused(
        w.org.agent
          .post(`/v1/borrowed-records/${borrowed.id}/move-day`)
          .send({ giveBackBy: next, reason: 'Again' }),
        400,
      ),
    ).toMatch(/BW-000001/);
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/move-day`)
      .send({ giveBackBy: next })
      .expect(400);

    // Audited with the day from and to; why stays out (ADR-018).
    const entry = (await actions(borrowed.id)).find(
      (one) => one.action === 'borrowed_record.day_moved',
    );
    expect(entry?.payload).toEqual({
      giveBackBy: { from: dayFrom(w.today, -3), to: next },
    });

    await giveBack(w, borrowed.id, borrowed.lines[0].id, '3');
    await giveBack(w, borrowed.id, borrowed.lines[1].id, '1');
    expect(
      await refused(
        w.org.agent
          .post(`/v1/borrowed-records/${borrowed.id}/move-day`)
          .send({ giveBackBy: dayFrom(w.today, 7), reason: 'Later' }),
        409,
      ),
    ).toBe(said('en', 'loans.borrowed.closed', { number: borrowed.number }));
  });

  it('cancels with why while nothing stands given back or lost: refused after a give-back in the board’s words, allowed once it is undone; a cancelled record is out of the tile and the tab’s Borrowed, and refuses a give-back, a move and a second cancel (S19a)', async () => {
    const w = await world();
    const borrowed = await record(w);
    const [stand] = borrowed.lines;
    expect(await tile(w)).toEqual({ count: 1, late: 0 });

    await giveBack(w, borrowed.id, stand.id, '1');
    expect(
      await refused(
        w.org.agent
          .post(`/v1/borrowed-records/${borrowed.id}/cancel`)
          .send({ reason: 'Recorded twice' }),
        409,
      ),
    ).toBe(
      said('en', 'loans.borrowed.settledCancel', {
        record: borrowed.number,
        outcome: 'given_back',
      }),
    );
    // Cancel asks why first.
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/cancel`)
      .send({})
      .expect(400);

    const [last] = (await read(w, borrowed.id)).settlements;
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
      .send({ settlementId: last.id, reason: 'The wrong record' })
      .expect(204);
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/cancel`)
      .send({ reason: 'Recorded twice' })
      .expect(204);

    const cancelled = await read(w, borrowed.id);
    expect(cancelled).toMatchObject({
      status: 'cancelled',
      cancelReason: 'Recorded twice',
      cancelledByName: expect.any(String) as string,
      daysLate: null,
    });
    expect(cancelled.cancelledAt).not.toBeNull();
    expect(await tile(w)).toEqual({ count: 0, late: 0 });
    expect(await tabCounts(w)).toEqual({ count: 0, late: 0 });
    expect((await list(w)).counts).toMatchObject({
      borrowed: 0,
      closed: 0,
      cancelled: 1,
      all: 1,
    });
    expect((await list(w, '?status=cancelled')).entries).toHaveLength(1);

    expect(
      await refused(
        w.org.agent
          .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
          .send({ lines: [{ lineId: stand.id, quantity: '1' }] }),
        409,
      ),
    ).toBe(said('en', 'loans.borrowed.cancelled', { number: borrowed.number }));
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/move-day`)
      .send({ giveBackBy: dayFrom(w.today, 20), reason: 'Later' })
      .expect(409);
    expect(
      await refused(
        w.org.agent
          .post(`/v1/borrowed-records/${borrowed.id}/cancel`)
          .send({ reason: 'Again' }),
        409,
      ),
    ).toBe(
      said('en', 'loans.borrowed.alreadyCancelled', {
        number: borrowed.number,
      }),
    );

    const entries = await actions(borrowed.id);
    expect(entries.map((entry) => entry.action)).toEqual([
      'borrowed_record.created',
      'borrowed_record.given_back',
      'borrowed_record.give_back_undone',
      'borrowed_record.cancelled',
    ]);
    const kept = JSON.stringify(entries);
    expect(kept).not.toContain('Recorded twice');
    expect(kept).not.toContain('The wrong record');
  });

  it('refuses a cancel after a part lost or damaged here, in its own words (S19a)', async () => {
    const w = await world();
    const borrowed = await record(w);
    await lost(w, borrowed.id, borrowed.lines[1].id, '1');
    expect(
      await refused(
        w.org.agent
          .post(`/v1/borrowed-records/${borrowed.id}/cancel`)
          .send({ reason: 'Recorded twice' }),
        409,
      ),
    ).toBe(
      said('en', 'loans.borrowed.settledCancel', {
        record: borrowed.number,
        outcome: 'lost_or_damaged',
      }),
    );
  });

  it('undoes the last give-back only, with why, Still here and the status as before it, a closed record borrowed again and back on the tile; an earlier one, one undone and none refused (S19a)', async () => {
    const w = await world();
    const borrowed = await record(w);
    const [stand, analyser] = borrowed.lines;

    await giveBack(w, borrowed.id, stand.id, '1');
    await giveBack(w, borrowed.id, stand.id, '2');
    await giveBack(w, borrowed.id, analyser.id, '1');
    const closed = await read(w, borrowed.id);
    expect(closed.status).toBe('closed');
    expect(await tile(w)).toEqual({ count: 0, late: 0 });
    const [third, second, first] = closed.settlements;

    // Only the last standing.
    expect(
      await refused(
        w.org.agent
          .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
          .send({ settlementId: second.id, reason: 'Wrong number' }),
        409,
      ),
    ).toBe(
      said('en', 'loans.borrowed.undoGiveBack.notLast', {
        number: borrowed.number,
      }),
    );

    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
      .send({ settlementId: third.id, reason: 'The analyser is still here' })
      .expect(204);
    const reopened = await read(w, borrowed.id);
    expect(reopened.status).toBe('borrowed');
    expect(reopened.lines.map((line) => line.stillHere)).toEqual([
      '0.0000',
      '1.0000',
    ]);
    expect(reopened.lines[1].givenBack).toBe('0.0000');
    expect(reopened.settlements[0]).toMatchObject({
      id: third.id,
      undoReason: 'The analyser is still here',
      undoneByName: expect.any(String) as string,
    });
    expect(reopened.settlements[0].undoneAt).not.toBeNull();
    expect(await tile(w)).toEqual({ count: 1, late: 0 });
    expect(await tabCounts(w)).toEqual({ count: 1, late: 0 });

    // Undone already: refused; then the one before it is the last.
    expect(
      await refused(
        w.org.agent
          .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
          .send({ settlementId: third.id, reason: 'Again' }),
        409,
      ),
    ).toBe(
      said('en', 'loans.borrowed.undoGiveBack.none', {
        number: borrowed.number,
        others: 'yes',
      }),
    );
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
      .send({ settlementId: second.id, reason: 'Two were not sent' })
      .expect(204);
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
      .send({ settlementId: first.id, reason: 'None were sent' })
      .expect(204);
    expect(
      (await read(w, borrowed.id)).lines.map((line) => line.stillHere),
    ).toEqual(['3.0000', '1.0000']);
    expect(
      await refused(
        w.org.agent
          .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
          .send({ settlementId: first.id, reason: 'Again' }),
        409,
      ),
    ).toBe(
      said('en', 'loans.borrowed.undoGiveBack.none', {
        number: borrowed.number,
        others: 'no',
      }),
    );

    // Audited with what is here again and reopened; why stays out.
    const undone = (await actions(borrowed.id)).filter(
      (entry) => entry.action === 'borrowed_record.give_back_undone',
    );
    expect(undone[0].payload).toEqual({
      items: ['Moisture analyser, model MA-50 1'],
      reopened: true,
    });
    expect(JSON.stringify(undone)).not.toContain('still here');
  });

  it('undoes lost or damaged with why, its goods here again and a closed record borrowed again; a give-back after it does not stop it; one undone refused (S19a)', async () => {
    const w = await world();
    const borrowed = await record(w);
    const [stand, analyser] = borrowed.lines;
    await lost(w, borrowed.id, analyser.id, '1');
    await giveBack(w, borrowed.id, stand.id, '3');
    const closed = await read(w, borrowed.id);
    expect(closed.status).toBe('closed');
    const lostOne = closed.settlements.find(
      (one) => one.outcome === 'lost_or_damaged',
    )!;

    // The give-back is not a lost or damaged part.
    const gave = closed.settlements.find(
      (one) => one.outcome === 'given_back',
    )!;
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/undo-lost-or-damaged`)
      .send({ settlementId: gave.id, reason: 'Wrong one' })
      .expect(409);

    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/undo-lost-or-damaged`)
      .send({ settlementId: lostOne.id, reason: 'Found it in the van' })
      .expect(204);
    const reopened = await read(w, borrowed.id);
    expect(reopened.status).toBe('borrowed');
    expect(reopened.lines[1]).toMatchObject({
      lostOrDamaged: '0.0000',
      stillHere: '1.0000',
    });
    expect(
      reopened.settlements.find((one) => one.id === lostOne.id),
    ).toMatchObject({ undoReason: 'Found it in the van' });

    expect(
      await refused(
        w.org.agent
          .post(`/v1/borrowed-records/${borrowed.id}/undo-lost-or-damaged`)
          .send({ settlementId: lostOne.id, reason: 'Again' }),
        409,
      ),
    ).toBe(
      said('en', 'loans.borrowed.undoLost.none', {
        number: borrowed.number,
        others: 'no',
      }),
    );
  });

  it('undoes one give-back once when two undos are sent at once (S19a)', async () => {
    const w = await world();
    const borrowed = await record(w);
    await giveBack(w, borrowed.id, borrowed.lines[0].id, '2');
    const [last] = (await read(w, borrowed.id)).settlements;

    const statuses = (
      await Promise.all(
        [1, 2].map(() =>
          w.org.agent
            .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
            .send({ settlementId: last.id, reason: 'Twice' }),
        ),
      )
    ).map((res) => res.status);
    expect(statuses.sort()).toEqual([204, 409]);
    expect((await read(w, borrowed.id)).lines[0].stillHere).toBe('3.0000');
  });

  it('is changed, moved, cancelled and a give-back undone with stock.move; lost or damaged undone with stock.adjust; never across organizations (A3)', async () => {
    const w = await world();
    const borrowed = await record(w);
    const [stand, analyser] = borrowed.lines;
    await lost(w, borrowed.id, analyser.id, '1');
    await giveBack(w, borrowed.id, stand.id, '1');
    const read1 = await read(w, borrowed.id);
    const gave = read1.settlements.find((one) => one.outcome === 'given_back')!;
    const lostOne = read1.settlements.find(
      (one) => one.outcome === 'lost_or_damaged',
    )!;

    await customRole(app, w.org.organizationId, 'Looker', ['stock.view']);
    const looker = await addMember(app, w.org, 'looker@alpha.test', 'Looker');
    await looker
      .patch(`/v1/borrowed-records/${borrowed.id}`)
      .send({ note: 'x' })
      .expect(403);
    await looker
      .post(`/v1/borrowed-records/${borrowed.id}/move-day`)
      .send({ giveBackBy: dayFrom(w.today, 20), reason: 'x' })
      .expect(403);
    await looker
      .post(`/v1/borrowed-records/${borrowed.id}/cancel`)
      .send({ reason: 'x' })
      .expect(403);
    await looker
      .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
      .send({ settlementId: gave.id, reason: 'x' })
      .expect(403);

    await customRole(app, w.org.organizationId, 'Mover', [
      'stock.view',
      'stock.move',
    ]);
    const mover = await addMember(app, w.org, 'mover@alpha.test', 'Mover');
    await mover
      .patch(`/v1/borrowed-records/${borrowed.id}`)
      .send({ note: 'Checked' })
      .expect(204);
    await mover
      .post(`/v1/borrowed-records/${borrowed.id}/move-day`)
      .send({ giveBackBy: dayFrom(w.today, 20), reason: 'Longer' })
      .expect(204);
    await mover
      .post(`/v1/borrowed-records/${borrowed.id}/undo-lost-or-damaged`)
      .send({ settlementId: lostOne.id, reason: 'x' })
      .expect(403);

    const beta = await world('beta');
    await beta.org.agent
      .patch(`/v1/borrowed-records/${borrowed.id}`)
      .send({ note: 'x' })
      .expect(404);
    await beta.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
      .send({ settlementId: gave.id, reason: 'x' })
      .expect(404);
    await beta.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/cancel`)
      .send({ reason: 'x' })
      .expect(404);

    await mover
      .post(`/v1/borrowed-records/${borrowed.id}/undo-give-back`)
      .send({ settlementId: gave.id, reason: 'Not sent' })
      .expect(204);
    await w.org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/undo-lost-or-damaged`)
      .send({ settlementId: lostOne.id, reason: 'Found' })
      .expect(204);
    await mover
      .post(`/v1/borrowed-records/${borrowed.id}/cancel`)
      .send({ reason: 'Recorded twice' })
      .expect(204);
    expect((await read(w, borrowed.id)).status).toBe('cancelled');
  });
});
