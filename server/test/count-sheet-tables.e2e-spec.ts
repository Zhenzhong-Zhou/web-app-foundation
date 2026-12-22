import type { INestApplication } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  countSheetLines,
  countSheets,
  stockMovements,
} from '../src/database/schema';
import {
  createE2eApp,
  createLocation,
  registerOrganization,
} from './utils/fixtures';
import { item, receive } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';

type Sheet = typeof countSheets.$inferInsert;
type Line = typeof countSheetLines.$inferInsert;

const AT = new Date('2026-12-21T20:00:00Z');

/**
 * What the count sheet's two tables refuse whatever the service believes
 * (ADR-101, R2): written straight to them, past every route.
 */
describe('Count sheet tables (e2e)', () => {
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

  /** One shelf holding 10 of an item, and a sheet and a line to write. */
  async function world() {
    const org = await registerOrganization(app, 'alpha');
    const shelf = await createLocation(org.agent, {
      type: 'site',
      name: 'Main',
    });
    const stand = await item(org.agent, 'STAND');
    await receive(org.agent, stand, shelf, '10');
    const [movement] = await db
      .select({ id: stockMovements.id })
      .from(stockMovements)
      .where(eq(stockMovements.organizationId, org.organizationId));

    let given = 0;
    const sheet = (fields: Partial<Sheet> = {}): Sheet => ({
      organizationId: org.organizationId,
      number: `CNT-${String((given += 1)).padStart(6, '0')}`,
      locationId: shelf,
      createdBy: org.userId,
      ...fields,
    });
    const insert = async (fields: Partial<Sheet> = {}) => {
      const [row] = await db
        .insert(countSheets)
        .values(sheet(fields))
        .returning();
      return row;
    };
    const { id: countSheetId } = await insert();
    const line = (fields: Partial<Line> = {}): Line => ({
      organizationId: org.organizationId,
      countSheetId,
      locationId: shelf,
      variantId: stand,
      unitOfMeasure: 'each',
      bookQuantity: '10',
      bookReadAt: AT,
      ...fields,
    });
    return { by: org.userId, movementId: movement.id, sheet, insert, line };
  }

  it('keeps a sheet in each status with who and when, and refuses one without', async () => {
    const { by, sheet, insert } = await world();
    const finished = { finishedAt: AT, finishedBy: by };
    const submitted = { submittedAt: AT, submittedBy: by };
    const cancelled = { cancelledAt: AT, cancelledBy: by };

    await insert({ status: 'to_review', ...finished });
    await insert({ status: 'submitted', ...finished, ...submitted });
    // Cancelled while Counting, and at To review.
    await insert({ status: 'cancelled', ...cancelled });
    await insert({ status: 'cancelled', ...finished, ...cancelled });

    const refusals: [Partial<Sheet>, string][] = [
      [{ status: 'closed' as Sheet['status'] }, 'count_sheets_status_check'],
      [finished, 'count_sheets_finished_shape_check'],
      [{ status: 'to_review' }, 'count_sheets_finished_shape_check'],
      [
        { status: 'to_review', finishedAt: AT },
        'count_sheets_finished_shape_check',
      ],
      [
        { status: 'submitted', ...submitted },
        'count_sheets_finished_shape_check',
      ],
      [
        { status: 'submitted', ...finished },
        'count_sheets_submitted_shape_check',
      ],
      [
        { status: 'submitted', ...finished, submittedAt: AT },
        'count_sheets_submitted_shape_check',
      ],
      [submitted, 'count_sheets_submitted_shape_check'],
      [{ status: 'cancelled' }, 'count_sheets_cancelled_shape_check'],
      [
        { status: 'cancelled', cancelledBy: by },
        'count_sheets_cancelled_shape_check',
      ],
      [cancelled, 'count_sheets_cancelled_shape_check'],
      [{ number: 'CNT-000001' }, 'count_sheets_org_number_key'],
    ];
    for (const [fields, constraint] of refusals) {
      await expect(
        db.insert(countSheets).values(sheet(fields)),
        JSON.stringify(fields),
      ).rejects.toMatchObject({ cause: { constraint } });
    }
  });

  it('keeps zero as a count and nothing as not counted, and refuses a count below zero or with no one’s name', async () => {
    const { by, movementId, insert, line } = await world();
    const counted = { countedBy: by, countedAt: AT };

    // Each on a sheet of its own, since a sheet has one line for the item.
    const keep = async (fields: Partial<Line>) => {
      const { id } = await insert();
      const [row] = await db
        .insert(countSheetLines)
        .values(line({ countSheetId: id, ...fields }))
        .returning();
      return row;
    };
    expect(await keep({})).toMatchObject({
      countedQuantity: null,
      toCount: true,
      countedAgain: false,
      firstCountedQuantity: null,
      why: null,
      whyNote: null,
    });
    expect(await keep({ countedQuantity: '0', ...counted })).toMatchObject({
      countedQuantity: '0.0000',
    });
    // A first count of zero, of a line sent back since (R18).
    await keep({ countedAgain: true, firstCountedQuantity: '0' });
    // Why a count differs, with a note and with none (R16).
    const short = { countedQuantity: '9', ...counted };
    await keep({ ...short, why: 'damaged', whyNote: 'Crushed' });
    await keep({ ...short, why: 'lost' });
    // A book of zero, as Count again may read one.
    await keep({ bookQuantity: '0' });

    const refusals: [Partial<Line>, string][] = [
      [{ bookQuantity: '-1' }, 'count_sheet_lines_book_non_negative_check'],
      [
        { countedQuantity: '-1', ...counted },
        'count_sheet_lines_counted_non_negative_check',
      ],
      [{ countedQuantity: '9' }, 'count_sheet_lines_counted_shape_check'],
      [
        { countedQuantity: '9', countedBy: by },
        'count_sheet_lines_counted_shape_check',
      ],
      [counted, 'count_sheet_lines_counted_shape_check'],
      // A first count of a line never sent back, and one below zero.
      [{ firstCountedQuantity: '9' }, 'count_sheet_lines_first_counted_check'],
      [
        { countedAgain: true, firstCountedQuantity: '-1' },
        'count_sheet_lines_first_counted_check',
      ],
      // A why no correction has, a note with none, and a why on a line not
      // counted and on one that matches.
      [
        { ...short, why: 'stolen' as Line['why'] },
        'count_sheet_lines_why_check',
      ],
      [{ ...short, whyNote: 'Crushed' }, 'count_sheet_lines_why_shape_check'],
      [{ why: 'damaged' }, 'count_sheet_lines_why_shape_check'],
      [
        { countedQuantity: '10', ...counted, why: 'damaged' },
        'count_sheet_lines_why_shape_check',
      ],
      // A correction on a line not counted, and on one that matches.
      [{ movementId }, 'count_sheet_lines_movement_check'],
      [
        { movementId, countedQuantity: '10', ...counted },
        'count_sheet_lines_movement_check',
      ],
    ];
    for (const [fields, constraint] of refusals) {
      await expect(
        db.insert(countSheetLines).values(line(fields)),
        JSON.stringify(fields),
      ).rejects.toMatchObject({ cause: { constraint } });
    }
  });

  it('keeps one line for a shelf, item and lot on a sheet, no lot being one of them, and one line for a correction', async () => {
    const { by, movementId, insert, line } = await world();
    const short = {
      movementId,
      countedQuantity: '9',
      countedBy: by,
      countedAt: AT,
    };

    await db.insert(countSheetLines).values(line(short));
    await expect(
      db.insert(countSheetLines).values(line()),
    ).rejects.toMatchObject({
      cause: { constraint: 'count_sheet_lines_sheet_location_variant_lot_key' },
    });

    // The same shelf and item on another sheet is another count.
    const { id: countSheetId } = await insert();
    await expect(
      db.insert(countSheetLines).values(line({ countSheetId, ...short })),
    ).rejects.toMatchObject({
      cause: { constraint: 'count_sheet_lines_movement_key' },
    });
    await db.insert(countSheetLines).values(line({ countSheetId }));
  });
});
