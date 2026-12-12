import type { INestApplication } from '@nestjs/common';
import { sql } from 'drizzle-orm';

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
  customRole,
  registerOrganization,
} from './utils/fixtures';
import { item, order, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';
import { captureStatements, type SentStatement } from './utils/statements';

type Org = Awaited<ReturnType<typeof registerOrganization>>;

interface Place {
  locationId: string;
  locationName: string | null;
  locationPath: string[];
  type: string;
  hasPlacesInside: boolean;
  isAvailable: boolean;
  byHandOnly: boolean;
  listed: boolean;
  lines: { lineId: string; canHandOver: string; byHand: string }[];
}

interface Places {
  lines: { lineId: string; sku: string; quantity: string }[];
  places: Place[];
}

interface PlanLine {
  lineId: string;
  quantity: string;
  shortBy: string | null;
  piles: { take: string; locationId: string }[];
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
 * Take from's places (ADR-099, S27a) and the place asked for (S30a): the
 * read lists only the places of our own that hold some of the record,
 * each figure what Hand over's proposal takes there, as Ship from lists a
 * sale's; and a record keeps the place Lend… was opened from, which Edit
 * can remove, refused where it is not one of our own.
 */
describe('Lent records, Take from and the place asked for (e2e)', () => {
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
   * Two sites: Main, with Shelf A, Shelf B, Shelf C and Quarantine (not
   * available), and Richmond with Shelf R. BOTTLE by lot: 20 that last at
   * Shelf B, 3 expired and 5 that expire before the day back at Shelf A,
   * 4 that last at Shelf R. STAND without lots: 3 at Shelf B, 2 in
   * Quarantine. Shelf C holds nothing.
   */
  async function world(slug = 'alpha') {
    const org = await registerOrganization(app, slug);
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const place = (name: string, type: 'site' | 'shelf', parentId?: string) =>
      createLocation(org.agent, { type, name, parentId });
    const main = await place('Main', 'site');
    const shelfA = await place('Shelf A', 'shelf', main);
    const shelfB = await place('Shelf B', 'shelf', main);
    const shelfC = await place('Shelf C', 'shelf', main);
    const quarantine = await place('Quarantine', 'shelf', main);
    await org.agent
      .patch(`/v1/locations/${quarantine}`)
      .send({ isAvailable: false })
      .expect(204);
    const richmond = await place('Richmond', 'site');
    const shelfR = await place('Shelf R', 'shelf', richmond);

    const bottle = await item(org.agent, 'BOTTLE', true);
    const stand = await item(org.agent, 'STAND');
    const today = await todayFor(db, org.organizationId);
    await receive(org.agent, bottle, shelfA, '3', {
      code: 'B-OLD',
      expiresAt: dayFrom(today, -1),
    });
    await receive(org.agent, bottle, shelfA, '5', {
      code: 'B-SHORT',
      expiresAt: dayFrom(today, 5),
    });
    await receive(org.agent, bottle, shelfB, '20', {
      code: 'B-LONG',
      expiresAt: dayFrom(today, 60),
    });
    await receive(org.agent, bottle, shelfR, '4', {
      code: 'B-RICH',
      expiresAt: dayFrom(today, 60),
    });
    await receive(org.agent, stand, shelfB, '3');
    await receive(org.agent, stand, quarantine, '2');
    return {
      org,
      acme,
      main,
      shelfA,
      shelfB,
      shelfC,
      quarantine,
      richmond,
      shelfR,
      bottle,
      stand,
      today,
    };
  }

  type World = Awaited<ReturnType<typeof world>>;

  async function raise(w: World, changes: Record<string, unknown> = {}) {
    return body<{
      lentRecord: {
        id: string;
        askedLocationId: string | null;
        lines: { id: string; sku: string }[];
      };
    }>(
      await w.org.agent
        .post('/v1/lent-records')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines: [
            { variantId: w.bottle, quantity: '6' },
            { variantId: w.stand, quantity: '2' },
          ],
          ...changes,
        })
        .expect(201),
    ).lentRecord;
  }

  async function placesOf(org: Org, id: string) {
    return body<Places>(
      await org.agent
        .get(`/v1/lent-records/${id}/hand-over/places`)
        .expect(200),
    );
  }

  async function plan(org: Org, id: string, fromLocationId: string) {
    return body<{ handOver: { lines: PlanLine[] } }>(
      await org.agent
        .get(`/v1/lent-records/${id}/hand-over`)
        .query({ fromLocationId })
        .expect(200),
    ).handOver.lines;
  }

  /**
   * Each place's figures, by the line's code, as "code figure": what the
   * proposal takes, or by hand only what Choose the lots by hand lists.
   */
  function figures(read: Places, place: Place): string[] {
    return place.lines.map((line) => {
      const sku = read.lines.find((each) => each.lineId === line.lineId)!.sku;
      return place.byHandOnly
        ? `${sku} ${line.byHand} by hand`
        : `${sku} ${line.canHandOver}`;
    });
  }

  /** Each place as its path, with its figures. */
  function listed(read: Places): [string, string[]][] {
    return read.places.map((place) => [
      [...place.locationPath, place.locationName].join(' › '),
      figures(read, place),
    ]);
  }

  it('lists only the places that hold some of the record, the one that hands over the most first, of equals the more exact, then those by hand only, and never one that holds none (S27a, S32a)', async () => {
    const w = await world();
    const record = await raise(w);

    const read = await placesOf(w.org, record.id);
    expect(read.lines.map((line) => [line.sku, line.quantity])).toEqual([
      ['BOTTLE', '6.0000'],
      ['STAND', '2.0000'],
    ]);
    expect(
      read.places.map((place) => [
        [...place.locationPath, place.locationName].join(' › '),
        place.hasPlacesInside,
        place.isAvailable,
        place.byHandOnly,
        figures(read, place),
      ]),
    ).toEqual([
      // Of two that hand over the same, the more exact first.
      ['Main › Shelf B', false, true, false, ['BOTTLE 6.0000', 'STAND 2.0000']],
      // Two places inside Main hold some: Main, as a whole site.
      ['Main', true, true, false, ['BOTTLE 6.0000', 'STAND 2.0000']],
      // One place inside Richmond: no row for Richmond.
      [
        'Richmond › Shelf R',
        false,
        true,
        false,
        ['BOTTLE 4.0000', 'STAND 0.0000'],
      ],
      // By hand only, last, in path order: what Choose the lots by hand
      // lists there, never more nor less than its piles.
      [
        'Main › Quarantine',
        false,
        false,
        true,
        ['BOTTLE 0.0000 by hand', 'STAND 2.0000 by hand'],
      ],
      [
        'Main › Shelf A',
        false,
        true,
        true,
        ['BOTTLE 8.0000 by hand', 'STAND 0.0000 by hand'],
      ],
    ]);
    // A by-hand place hands over nothing by the proposal.
    for (const place of read.places.filter((each) => each.byHandOnly)) {
      expect(place.lines.map((line) => line.canHandOver)).toEqual([
        '0.0000',
        '0.0000',
      ]);
    }
    expect(read.places.map((place) => place.locationId)).not.toContain(
      w.shelfC,
    );
  });

  it('gives at each place marked available what the proposal read there hands over, a site, a shelf and a short one alike (S27a)', async () => {
    const w = await world();
    const record = await raise(w);
    const read = await placesOf(w.org, record.id);

    for (const place of read.places.filter((each) => each.isAvailable)) {
      const proposal = await plan(w.org, record.id, place.locationId);
      for (const line of place.lines) {
        const proposed = proposal.find((each) => each.lineId === line.lineId)!;
        // What the proposal takes, its piles summed: the line less its
        // shortfall.
        const taken = proposed.piles.reduce(
          (total, pile) => total + Number(pile.take),
          0,
        );
        expect(Number(line.canHandOver), place.locationName ?? '').toBe(taken);
        expect(Number(line.canHandOver), place.locationName ?? '').toBe(
          Number(proposed.quantity) - Number(proposed.shortBy ?? '0'),
        );
      }
    }
  });

  it('gives at a place not available, by hand only, every pile Choose the lots by hand lists there, expired or not (S32a)', async () => {
    const w = await world();
    await w.org.agent
      .patch(`/v1/locations/${w.shelfA}`)
      .send({ isAvailable: false })
      .expect(204);
    const record = await raise(w, {
      lines: [{ variantId: w.bottle, quantity: '6' }],
    });

    const read = await placesOf(w.org, record.id);
    const shelfA = read.places.find((place) => place.locationId === w.shelfA)!;
    // 3 expired and 5 that expire before the day back: 8 by hand, what
    // Choose the lots by hand lists there.
    expect(shelfA).toMatchObject({
      isAvailable: false,
      byHandOnly: true,
      lines: [{ canHandOver: '0.0000', byHand: '8.0000' }],
    });
    expect(read.places.at(-1)?.locationId).toBe(w.shelfA);
    const piles = (await plan(w.org, record.id, w.shelfA))[0].piles;
    expect(piles.map((pile) => pile.locationId)).toEqual([w.shelfA, w.shelfA]);
  });

  it('lists a place by hand only for an expired lot alone, a lot that does not last until the day back, and a place not available; with those alone, no place the lots are proposed from (S32a)', async () => {
    const w = await world();
    const place = (name: string) =>
      createLocation(w.org.agent, {
        type: 'shelf',
        name,
        parentId: w.richmond,
      });
    const shelfOld = await place('Shelf Old');
    const shelfSoon = await place('Shelf Soon');
    const caps = await item(w.org.agent, 'CAPS', true);
    await receive(w.org.agent, caps, shelfOld, '7', {
      code: 'C-OLD',
      expiresAt: dayFrom(w.today, -2),
    });
    await receive(w.org.agent, caps, shelfSoon, '4', {
      code: 'C-SOON',
      expiresAt: dayFrom(w.today, 3),
    });
    await receive(w.org.agent, caps, w.quarantine, '2', {
      code: 'C-HELD',
      expiresAt: dayFrom(w.today, 90),
    });
    const record = await raise(w, {
      lines: [{ variantId: caps, quantity: '5' }],
    });

    const read = await placesOf(w.org, record.id);
    expect(listed(read)).toEqual([
      ['Main › Quarantine', ['CAPS 2.0000 by hand']],
      ['Richmond › Shelf Old', ['CAPS 7.0000 by hand']],
      ['Richmond › Shelf Soon', ['CAPS 4.0000 by hand']],
    ]);
    // Richmond holds some at two places, but its walk proposes none.
    expect(read.places.every((each) => each.byHandOnly)).toBe(true);
  });

  it('lists a site as a whole where two or more places inside it hold some, of equals after them, and none where one does; from it every pile is there to choose by hand (S32a)', async () => {
    const w = await world();
    const stand = await item(w.org.agent, 'STAND-2');
    const shelfR2 = await createLocation(w.org.agent, {
      type: 'shelf',
      name: 'Shelf R2',
      parentId: w.richmond,
    });
    await receive(w.org.agent, stand, w.shelfB, '30');
    await receive(w.org.agent, stand, w.shelfC, '30');
    await receive(w.org.agent, stand, w.shelfR, '30');
    const record = await raise(w, {
      lines: [{ variantId: stand, quantity: '50' }],
    });

    // Main's two shelves hold 30 each: Main hands over the whole 50, and
    // is the way to split it 30 and 20 by hand. Richmond holds some at one
    // place only.
    expect(listed(await placesOf(w.org, record.id))).toEqual([
      ['Main', ['STAND-2 50.0000']],
      ['Main › Shelf B', ['STAND-2 30.0000']],
      ['Main › Shelf C', ['STAND-2 30.0000']],
      ['Richmond › Shelf R', ['STAND-2 30.0000']],
    ]);

    // With 50 on one shelf of each site, a site hands over no more than
    // it: listed after its two shelves where two hold some, never before.
    await receive(w.org.agent, stand, w.shelfB, '20');
    await receive(w.org.agent, stand, shelfR2, '50');
    expect(listed(await placesOf(w.org, record.id))).toEqual([
      ['Main › Shelf B', ['STAND-2 50.0000']],
      ['Richmond › Shelf R2', ['STAND-2 50.0000']],
      ['Main', ['STAND-2 50.0000']],
      ['Richmond', ['STAND-2 50.0000']],
      ['Main › Shelf C', ['STAND-2 30.0000']],
      ['Richmond › Shelf R', ['STAND-2 30.0000']],
    ]);
    // From the whole site, every pile is there to choose by hand, the one
    // the proposal takes none of after it.
    const [line] = await plan(w.org, record.id, w.main);
    expect(line.piles.map((pile) => [pile.locationId, pile.take])).toEqual([
      [w.shelfB, '50.0000'],
      [w.shelfC, '0'],
    ]);
  });

  /**
   * Inside Main, the zone North, its Aisle 1, and Shelf 1 and Shelf 2 in
   * that aisle: places nested three deep under a site.
   */
  async function north(w: World) {
    const place = (name: string, type: string, parentId: string) =>
      createLocation(w.org.agent, { type, name, parentId });
    const zone = await place('North', 'zone', w.main);
    const aisle = await place('Aisle 1', 'aisle', zone);
    const shelf1 = await place('Shelf 1', 'shelf', aisle);
    const shelf2 = await place('Shelf 2', 'shelf', aisle);
    return { zone, aisle, shelf1, shelf2 };
  }

  /** Each place in the read's order, its figures, and whether it is listed. */
  function shown(read: Places): [string, string[], boolean][] {
    return read.places.map((place) => [
      [...place.locationPath, place.locationName].join(' › '),
      figures(read, place),
      place.listed,
    ]);
  }

  it('marks as listed every exact place, a place above only where it hands over more of some line, and of nested places handing over the same the highest alone, dropping no row (#882, R7)', async () => {
    const w = await world();
    const n = await north(w);
    const jar = await item(w.org.agent, 'JAR');
    await receive(w.org.agent, jar, n.shelf1, '12');
    await receive(w.org.agent, jar, n.shelf2, '8');
    await receive(w.org.agent, jar, w.shelfC, '5');
    await receive(w.org.agent, jar, w.quarantine, '1');
    const record = await raise(w, {
      lines: [{ variantId: jar, quantity: '25' }],
    });

    expect(shown(await placesOf(w.org, record.id))).toEqual([
      ['Main', ['JAR 25.0000'], true],
      // Aisle 1 hands over what North does: North alone, the higher.
      ['Main › North › Aisle 1', ['JAR 20.0000'], false],
      ['Main › North', ['JAR 20.0000'], true],
      ['Main › North › Aisle 1 › Shelf 1', ['JAR 12.0000'], true],
      ['Main › North › Aisle 1 › Shelf 2', ['JAR 8.0000'], true],
      ['Main › Shelf C', ['JAR 5.0000'], true],
      ['Main › Quarantine', ['JAR 1.0000 by hand'], true],
    ]);

    // A place above that adds nothing to one shelf is not listed beside it.
    const lid = await item(w.org.agent, 'LID');
    await receive(w.org.agent, lid, n.shelf1, '12');
    const one = await raise(w, {
      lines: [{ variantId: lid, quantity: '12' }],
    });
    expect(shown(await placesOf(w.org, one.id))).toEqual([
      ['Main › North › Aisle 1 › Shelf 1', ['LID 12.0000'], true],
      ['Main › North › Aisle 1', ['LID 12.0000'], false],
      ['Main › North', ['LID 12.0000'], false],
    ]);

    // The same only where every line is: Aisle 1 hands over what North
    // does of JAR but none of POT, which North holds beside it.
    const shelfN = await createLocation(w.org.agent, {
      type: 'shelf',
      name: 'Shelf N',
      parentId: n.zone,
    });
    const pot = await item(w.org.agent, 'POT');
    await receive(w.org.agent, pot, shelfN, '3');
    const both = await raise(w, {
      lines: [
        { variantId: jar, quantity: '25' },
        { variantId: pot, quantity: '3' },
      ],
    });
    expect(shown(await placesOf(w.org, both.id))).toEqual([
      ['Main', ['JAR 25.0000', 'POT 3.0000'], true],
      ['Main › North', ['JAR 20.0000', 'POT 3.0000'], true],
      ['Main › North › Shelf N', ['JAR 0.0000', 'POT 3.0000'], true],
      ['Main › North › Aisle 1', ['JAR 20.0000', 'POT 0.0000'], true],
      ['Main › North › Aisle 1 › Shelf 1', ['JAR 12.0000', 'POT 0.0000'], true],
      ['Main › North › Aisle 1 › Shelf 2', ['JAR 8.0000', 'POT 0.0000'], true],
      ['Main › Shelf C', ['JAR 5.0000', 'POT 0.0000'], true],
      ['Main › Quarantine', ['JAR 1.0000 by hand', 'POT 0.0000 by hand'], true],
    ]);
  });

  it('marks as listed a site the read gives as a whole, though it hands over no more than one place inside it, and a zone only where it hands over more (#882, R7, S32a)', async () => {
    const w = await world();
    const n = await north(w);
    const tub = await item(w.org.agent, 'TUB');
    await receive(w.org.agent, tub, n.shelf1, '20');
    await receive(w.org.agent, tub, n.shelf2, '20');
    await receive(w.org.agent, tub, w.quarantine, '4');
    const record = await raise(w, {
      lines: [{ variantId: tub, quantity: '20' }],
    });

    expect(shown(await placesOf(w.org, record.id))).toEqual([
      ['Main › North › Aisle 1 › Shelf 1', ['TUB 20.0000'], true],
      ['Main › North › Aisle 1 › Shelf 2', ['TUB 20.0000'], true],
      ['Main › North › Aisle 1', ['TUB 20.0000'], false],
      ['Main › North', ['TUB 20.0000'], false],
      ['Main', ['TUB 20.0000'], true],
      ['Main › Quarantine', ['TUB 4.0000 by hand'], true],
    ]);
  });

  it('lists no place where none of our own holds any of the record, for the dialog’s alert (S32a)', async () => {
    const w = await world();
    const caps = await item(w.org.agent, 'CAPS', true);
    const record = await raise(w, {
      lines: [{ variantId: caps, quantity: '1' }],
    });
    expect((await placesOf(w.org, record.id)).places).toEqual([]);
  });

  it('reads what is on hand of each item at places of our own for Lend, usable or not, never at a holder’s place nor another organization’s (S33a)', async () => {
    const w = await world();
    const other = await world('beta');
    const onHand = async (org: Org) =>
      body<{
        items: { variantId: string; onHand: string; notUsable: string }[];
      }>(await org.agent.get('/v1/lent-records/items-on-hand').expect(200))
        .items;

    // BOTTLE: 3 expired, 5, 20 and 4; STAND: 3, and 2 in Quarantine.
    const before = await onHand(w.org);
    expect(before).toEqual(
      expect.arrayContaining([
        { variantId: w.bottle, onHand: '32.0000', notUsable: '3.0000' },
        { variantId: w.stand, onHand: '5.0000', notUsable: '2.0000' },
      ]),
    );
    expect(before).toHaveLength(2);

    // Two STAND lent: with the holder, so on hand here no more.
    const record = await raise(w, {
      lines: [{ variantId: w.stand, quantity: '2' }],
    });
    await w.org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: w.shelfB })
      .expect(204);
    const after = await onHand(w.org);
    expect(after.find((each) => each.variantId === w.stand)).toEqual({
      variantId: w.stand,
      onHand: '3.0000',
      notUsable: '2.0000',
    });
    // Another organization's items are its own alone.
    expect(
      (await onHand(other.org)).some(
        (each) => each.variantId === w.bottle || each.variantId === w.stand,
      ),
    ).toBe(false);

    // Under stock.move, as Lend.
    await customRole(app, w.org.organizationId, 'Looker', ['stock.view']);
    const looker = await addMember(app, w.org, 'looker@example.com', 'Looker');
    await looker.get('/v1/lent-records/items-on-hand').expect(403);
  });

  it('answers the lines typed before a record exists as it answers the record, each line named by its item (Q4b, S27a)', async () => {
    const w = await world();
    const record = await raise(w);
    const forRecord = await placesOf(w.org, record.id);

    const forLines = body<Places>(
      await w.org.agent
        .post('/v1/lent-records/hand-over-now/places')
        .send({
          expectedBack: dayFrom(w.today, 10),
          lines: [
            { variantId: w.bottle, quantity: '6' },
            { variantId: w.stand, quantity: '2' },
          ],
        })
        .expect(200),
    );
    expect(forLines.lines.map((line) => line.lineId)).toEqual([
      w.bottle,
      w.stand,
    ]);
    expect(
      forLines.places.map((place) => [
        place.locationId,
        figures(forLines, place),
      ]),
    ).toEqual(
      forRecord.places.map((place) => [
        place.locationId,
        figures(forRecord, place),
      ]),
    );
  });

  it('marks each place listed for the lines typed before a record exists as for the record with the same lines (#882, R7, Q4b)', async () => {
    const w = await world();
    const n = await north(w);
    const jar = await item(w.org.agent, 'JAR');
    await receive(w.org.agent, jar, n.shelf1, '12');
    await receive(w.org.agent, jar, n.shelf2, '8');
    await receive(w.org.agent, jar, w.shelfC, '5');
    await receive(w.org.agent, jar, w.quarantine, '1');
    const lines = [{ variantId: jar, quantity: '25' }];
    const record = await raise(w, { lines });

    const forRecord = await placesOf(w.org, record.id);
    const forLines = body<Places>(
      await w.org.agent
        .post('/v1/lent-records/hand-over-now/places')
        .send({ expectedBack: dayFrom(w.today, 10), lines })
        .expect(200),
    );
    const marks = (read: Places) =>
      read.places.map((place) => [place.locationId, place.listed]);
    // Aisle 1 hands over what North does, so the record's read leaves it
    // unlisted: the two reads are compared where a place is not listed.
    expect(marks(forRecord)).toContainEqual([n.aisle, false]);
    expect(marks(forLines)).toEqual(marks(forRecord));
  });

  it('names each place only for a reader who may see places, and lists none of another organization (96a, ADR-003)', async () => {
    const w = await world();
    const other = await world('beta');
    const record = await raise(w);

    const read = await placesOf(w.org, record.id);
    const theirs = new Set([
      other.main,
      other.shelfA,
      other.shelfB,
      other.quarantine,
      other.richmond,
      other.shelfR,
    ]);
    expect(read.places.some((place) => theirs.has(place.locationId))).toBe(
      false,
    );
    // Another organization's record is not found.
    await other.org.agent
      .get(`/v1/lent-records/${record.id}/hand-over/places`)
      .expect(404);

    // A role that moves stock without seeing places: ids, no names.
    await customRole(app, w.org.organizationId, 'Mover', [
      'stock.view',
      'stock.move',
    ]);
    const mover = await addMember(app, w.org, 'mover@example.com', 'Mover');
    const unnamed = body<Places>(
      await mover
        .get(`/v1/lent-records/${record.id}/hand-over/places`)
        .expect(200),
    );
    expect(unnamed.places.map((place) => place.locationId)).toEqual(
      read.places.map((place) => place.locationId),
    );
    for (const place of unnamed.places) {
      expect(place).toMatchObject({ locationName: null, locationPath: [] });
    }

    // Without stock.move, as Hand over.
    await customRole(app, w.org.organizationId, 'Looker', ['stock.view']);
    const looker = await addMember(app, w.org, 'looker@example.com', 'Looker');
    await looker
      .get(`/v1/lent-records/${record.id}/hand-over/places`)
      .expect(403);
  });

  it('keeps the place asked for, removes it in Edit while to hand over, and refuses one not of our own before the record is read (S30a)', async () => {
    const w = await world();
    const other = await world('beta');

    const record = await raise(w, { askedLocationId: w.shelfB });
    expect(record.askedLocationId).toBe(w.shelfB);

    // Another place, then none: each change kept as sent.
    await w.org.agent
      .patch(`/v1/lent-records/${record.id}`)
      .send({ askedLocationId: w.quarantine })
      .expect(204);
    const read = async () =>
      body<{ lentRecord: { askedLocationId: string | null } }>(
        await w.org.agent.get(`/v1/lent-records/${record.id}`).expect(200),
      ).lentRecord.askedLocationId;
    // A place not available may be asked for: a broken unit leaves from it.
    expect(await read()).toBe(w.quarantine);
    // Left out, it stays.
    await w.org.agent
      .patch(`/v1/lent-records/${record.id}`)
      .send({ note: 'For the show' })
      .expect(204);
    expect(await read()).toBe(w.quarantine);
    await w.org.agent
      .patch(`/v1/lent-records/${record.id}`)
      .send({ askedLocationId: null })
      .expect(204);
    expect(await read()).toBeNull();

    // Another organization's place, on a raise and on a change.
    const refused = await w.org.agent
      .post('/v1/lent-records')
      .send({
        partnerId: w.acme,
        purpose: 'show',
        expectedBack: dayFrom(w.today, 10),
        lines: [{ variantId: w.bottle, quantity: '1' }],
        askedLocationId: other.shelfB,
      })
      .expect(400);
    expect(message(refused)).toBe(said('en', 'stock.unknownLocation'));
    // Before the record is read: one that does not exist says the place.
    const changed = await w.org.agent
      .patch(`/v1/lent-records/${other.main}`)
      .send({ askedLocationId: other.shelfB })
      .expect(400);
    expect(message(changed)).toBe(said('en', 'stock.unknownLocation'));
  });

  it('keeps the place asked for on Raise and hand over now, the goods taken from where Take from says', async () => {
    const w = await world();
    const done = body<{
      lentRecord: { askedLocationId: string | null; fromLocationId: string };
    }>(
      await w.org.agent
        .post('/v1/lent-records/hand-over-now')
        .send({
          partnerId: w.acme,
          purpose: 'show',
          expectedBack: dayFrom(w.today, 10),
          lines: [{ variantId: w.stand, quantity: '2' }],
          askedLocationId: w.shelfB,
          fromLocationId: w.shelfB,
        })
        .expect(201),
    ).lentRecord;
    expect(done).toMatchObject({
      askedLocationId: w.shelfB,
      fromLocationId: w.shelfB,
    });
  });

  /**
   * The statements of the read's own transaction, from its begin to its
   * commit on its connection: anchored on the record's lines, read once.
   */
  function transactionOf(statements: SentStatement[]): string[] {
    const lines = statements.findIndex(({ text }) =>
      /from lent_record_lines l\b/.test(text),
    );
    expect(lines).toBeGreaterThan(0);
    const { client } = statements[lines];
    const on = statements.flatMap((each, index) =>
      each.client === client ? [{ ...each, index }] : [],
    );
    const begin = on.findLast(
      ({ text, index }) => index < lines && /^\s*begin\b/i.test(text),
    )!;
    const commit = on.find(
      ({ text, index }) => index > lines && /^\s*commit\b/i.test(text),
    )!;
    return on
      .filter(({ index }) => index > begin.index && index < commit.index)
      .map(({ text }) => text);
  }

  it('reads every place’s figures in as many statements for eight lines whose goods sit at twelve places as at two (#882, R4)', async () => {
    const org = await registerOrganization(app, 'alpha');
    const acme = await createPartner(org.agent, { name: 'Acme Retail' });
    const customer = await createPartner(org.agent, {
      name: 'Northside Pharmacy',
    });
    const today = await todayFor(db, org.organizationId);
    const place = (name: string, type: string, parentId?: string) =>
      createLocation(org.agent, { type, name, parentId });

    /**
     * A site of `count` shelves, half of them in a zone, and a record of
     * eight lines whose goods sit on all of them: tracked and not, one
     * lot asked for, one item held in full by a sale, one lot expired.
     */
    async function recordAt(prefix: string, count: number) {
      const site = await place(`Site ${prefix}`, 'site');
      const zone = await place(`Zone ${prefix}`, 'zone', site);
      const shelves: string[] = [];
      for (let index = 0; index < count; index++) {
        shelves.push(
          await place(
            `Shelf ${prefix}${index}`,
            'shelf',
            index < count / 2 ? site : zone,
          ),
        );
      }
      const lotCode = (index: number) => `${prefix}-${index}`;
      const lines: {
        variantId: string;
        quantity: string;
        askedLotId?: string;
      }[] = [];
      for (let index = 0; index < 8; index++) {
        const tracked = index % 2 === 0;
        const variantId = await item(org.agent, `${prefix}${index}`, tracked);
        const at = new Set([index % count, (index + 8) % count]);
        let first = true;
        for (const shelf of at) {
          await receive(
            org.agent,
            variantId,
            shelves[shelf],
            '5',
            tracked
              ? first
                ? { code: lotCode(index), expiresAt: dayFrom(today, 60) }
                : { code: lotCode(index) }
              : undefined,
          );
          first = false;
        }
        lines.push({ variantId, quantity: '6' });
      }
      // An expired lot of the third item, beside its lasting one.
      await receive(org.agent, lines[2].variantId, shelves[2 % count], '3', {
        code: `${prefix}-old`,
        expiresAt: dayFrom(today, -1),
      });
      // The second item held in full by a confirmed sale.
      await order(org.agent, 'sale', customer, lines[1].variantId, '500');
      // The first item's lot asked for.
      const { rows } = await db.execute<{ id: string }>(sql`
        select id from lots
        where organization_id = ${org.organizationId}::uuid
          and code = ${lotCode(0)}
      `);
      lines[0].askedLotId = rows[0].id;

      const record = body<{ lentRecord: { id: string } }>(
        await org.agent
          .post('/v1/lent-records')
          .send({
            partnerId: acme,
            purpose: 'show',
            expectedBack: dayFrom(today, 10),
            lines,
          })
          .expect(201),
      ).lentRecord;
      return { id: record.id, shelves };
    }

    const two = await recordAt('T', 2);
    const twelve = await recordAt('W', 12);

    const counted = async (id: string) => {
      const { result, statements } = await captureStatements(() =>
        placesOf(org, id),
      );
      return { read: result, inside: transactionOf(statements) };
    };
    const atTwo = await counted(two.id);
    const atTwelve = await counted(twelve.id);

    // Every shelf holding some is listed, at two places and at twelve.
    const exact = (read: Places) =>
      read.places
        .filter((each) => !each.hasPlacesInside)
        .map((each) => each.locationId)
        .sort();
    expect(exact(atTwo.read)).toEqual([...two.shelves].sort());
    expect(exact(atTwelve.read)).toEqual([...twelve.shelves].sort());
    // The same statements, whatever the number of places.
    expect(atTwelve.inside.length).toBe(atTwo.inside.length);
  });
});
