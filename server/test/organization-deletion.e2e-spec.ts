import type { Dirent } from 'node:fs';
import { access, readdir, rm } from 'node:fs/promises';
import path from 'node:path';

import type { INestApplication } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type TestAgent from 'supertest/lib/agent';

import { todayIn } from '../src/common/today';
import {
  AccountDeletionService,
  deletionDayFor,
} from '../src/core/auth/account-deletion.service';
import { OrganizationDeletionService } from '../src/core/auth/organization-deletion.service';
import { PasswordService } from '../src/core/auth/password.service';
import { FILE_STORAGE, type FileStorage } from '../src/core/files/file-storage';
import {
  exportedTables,
  NOT_EXPORTED,
  organizationTables,
  OWNED_THROUGH_PARENT,
} from '../src/core/organizations/organization-tables';
import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import {
  accountEvents,
  auditLog,
  countSheetLines,
  countSheets,
  files,
  membershipRoles,
  memberships,
  organizations,
  roles,
  sessions,
  stockMovements,
  users,
} from '../src/database/schema';
import english from '../src/i18n/en.json';
import french from '../src/i18n/fr-CA.json';
import {
  addMember,
  body,
  createE2eApp,
  createVariant,
  customRole,
  insertMember,
  longDay,
  PASSWORD,
  registerOrganization,
  roleIdNamed,
} from './utils/fixtures';
import { lendToHolder } from './utils/holders';
import { expectMailBrand } from './utils/mail-brand';
import { RecordingMailService } from './utils/recording-mail';
import { authedAgent } from './utils/request';
import { resetDatabase } from './utils/reset-db';
import { shippedSale } from './utils/sales';
import { readCsv, readZip } from './utils/zip';

type Org = Awaited<ReturnType<typeof registerOrganization>>;

interface Refusal {
  code?: string;
}

interface Me {
  user: {
    id: string;
    deletionScheduledAt?: string | null;
    deletionWithOrganization?: { id: string; name: string } | null;
  };
  organization: {
    id: string;
    deletionScheduledAt: string | null;
    deletionStage: 'scheduled' | 'lastWeek' | 'underWay' | null;
  } | null;
}

const SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#2a6"/></svg>',
);

/** The organization registerOrganization(app, 'alpha') makes. */
const ALPHA = 'alpha Co';

/** A day long over everywhere: the deletion is due, and under way. */
const LONG_AGO = '2026-01-01';

/**
 * Deleting an organization (ADR-070): the export, scheduling with the
 * export or its decline, cancelling until the day has ended everywhere,
 * completing, and the only member's one step.
 */
describe('Organization deletion (e2e)', () => {
  let app: INestApplication;
  let db: Database;
  const mail = new RecordingMailService();

  beforeAll(async () => {
    app = await createE2eApp(mail);
    db = app.get<Database>(UNSAFE_GLOBAL_DB);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(app);
    mail.reset();
  });

  async function exportOf(agent: TestAgent): Promise<Map<string, Buffer>> {
    const res = await agent
      .get('/v1/organization/export')
      .responseType('blob')
      .expect(200);
    expect(res.headers['content-type']).toBe('application/zip');
    return readZip(res.body as Buffer);
  }

  async function me(agent: TestAgent): Promise<Me> {
    return body<Me>(await agent.get('/v1/auth/me').expect(200));
  }

  /** An organization with records in many tables, and a file. */
  async function busy(slug: string): Promise<Org> {
    const org = await registerOrganization(app, slug);
    const { shipmentId, orderId, shelf, partnerId } = await shippedSale(
      org.agent,
    );
    await org.agent.post('/v1/invoices').send({ shipmentId }).expect(201);
    // A pick list for what is still to ship, in its two tables (ADR-097).
    await org.agent
      .post(`/v1/orders/${orderId}/pick-lists`)
      .send({ fromLocationId: shelf })
      .expect(201);
    // A reorder point, in stock's own table (ADR-085).
    const vitamin = await createVariant(org.agent, {
      type: 'good',
      name: 'Vitamin D3',
      variant: { sku: 'D3-1000' },
    });
    await org.agent
      .post(`/v1/stock/reorder-points/${vitamin}`)
      .send({ source: 'bought', reorderPoint: '2000', rule: 'just_enough' })
      .expect(204);
    // Goods lent to the customer, at the place that stands for them
    // (ADR-099, F56): the first location to name a partner, which
    // restricts the partner's delete while it stands.
    await org.agent
      .post('/v1/stock/movements')
      .send({
        variantId: vitamin,
        toLocationId: shelf,
        quantity: '10',
        reason: 'receipt',
      })
      .expect(201);
    await lendToHolder(app, org, {
      variantId: vitamin,
      fromLocationId: shelf,
      quantity: '3',
      partnerId,
    });
    // A lent record handed over, part of it closed as lost and the close
    // undone (ADR-099, R5; S13a): the undo's movement names the close's,
    // and both go in the one statement that deletes the organization.
    const record = body<{
      lentRecord: { id: string; lines: { id: string }[] };
    }>(
      await org.agent
        .post('/v1/lent-records')
        .send({
          partnerId,
          purpose: 'repair',
          expectedBack: '2099-12-31',
          lines: [{ variantId: vitamin, quantity: '2' }],
        })
        .expect(201),
    ).lentRecord;
    await org.agent
      .post(`/v1/lent-records/${record.id}/hand-over`)
      .send({ fromLocationId: shelf })
      .expect(204);
    await org.agent
      .post(`/v1/lent-records/${record.id}/close`)
      .send({
        piles: [
          {
            lineId: record.lines[0].id,
            quantity: '1',
            outcome: 'lost',
            note: 'Lost in transit',
          },
        ],
      })
      .expect(204);
    const [close] = body<{ lentRecord: { closes: { id: string }[] } }>(
      await org.agent.get(`/v1/lent-records/${record.id}`).expect(200),
    ).lentRecord.closes;
    await org.agent
      .post(`/v1/lent-records/${record.id}/undo-close`)
      .send({ closeId: close.id, reason: 'Found it' })
      .expect(204);
    // Another party's goods kept here, part given back and part lost
    // (ADR-099, R7): its partner and its shelf both restrict their delete.
    const borrowed = body<{
      borrowedRecord: { id: string; lines: { id: string }[] };
    }>(
      await org.agent
        .post('/v1/borrowed-records')
        .send({
          partnerId,
          purpose: 'to_use',
          giveBackBy: '2099-12-31',
          lines: [
            { variantId: vitamin, quantity: '2', locationId: shelf },
            { description: 'Analyser', quantity: '1', locationId: shelf },
          ],
        })
        .expect(201),
    ).borrowedRecord;
    await org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/give-back`)
      .send({ lines: [{ lineId: borrowed.lines[0].id, quantity: '1' }] })
      .expect(204);
    await org.agent
      .post(`/v1/borrowed-records/${borrowed.id}/lost-or-damaged`)
      .send({
        lines: [{ lineId: borrowed.lines[1].id, quantity: '1' }],
        whatHappened: 'Dropped',
        ownerToldOn: '2020-01-01',
      })
      .expect(204);
    // A count sheet submitted, its line short by one (ADR-101): its place,
    // its item and its movement each restrict their delete.
    const [movement] = await db
      .select({ id: stockMovements.id })
      .from(stockMovements)
      .where(eq(stockMovements.organizationId, org.organizationId))
      .limit(1);
    const at = new Date();
    const [sheet] = await db
      .insert(countSheets)
      .values({
        organizationId: org.organizationId,
        number: 'CNT-000001',
        locationId: shelf,
        status: 'submitted',
        createdBy: org.userId,
        finishedAt: at,
        finishedBy: org.userId,
        submittedAt: at,
        submittedBy: org.userId,
      })
      .returning({ id: countSheets.id });
    await db.insert(countSheetLines).values({
      organizationId: org.organizationId,
      countSheetId: sheet.id,
      locationId: shelf,
      variantId: vitamin,
      unitOfMeasure: 'each',
      bookQuantity: '5',
      bookReadAt: at,
      countedQuantity: '4',
      countedBy: org.userId,
      countedAt: at,
      movementId: movement.id,
    });
    // A category under another, holding an item (ADR-092): the keys among
    // them refuse a delete, so closing must still take them all.
    const vitamins = body<{ category: { id: string } }>(
      await org.agent
        .post('/v1/products/categories')
        .send({ name: 'Vitamins' })
        .expect(201),
    ).category.id;
    const vitaminD = body<{ category: { id: string } }>(
      await org.agent
        .post('/v1/products/categories')
        .send({ name: 'Vitamin D', parentId: vitamins })
        .expect(201),
    ).category.id;
    await org.agent
      .post('/v1/products')
      .send({
        type: 'good',
        name: 'Vitamin D3 drops',
        variant: { sku: 'D3-DROPS' },
        categoryId: vitaminD,
      })
      .expect(201);
    await org.agent
      .post('/v1/files/logo')
      .attach('file', SVG, 'logo.svg')
      .expect(201);
    return org;
  }

  /** Rows each table holds for an organization, by table. */
  async function rowsOf(organizationId: string): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    for (const table of organizationTables()) {
      const { rows } = await db.execute<{ n: number }>(
        sql`select count(*)::int as n from ${sql.identifier(table)}
            where organization_id = ${organizationId}`,
      );
      counts.set(table, rows[0].n);
    }
    return counts;
  }

  async function setDay(organizationId: string, day: string): Promise<void> {
    await db
      .update(organizations)
      .set({ deletionScheduledAt: day })
      .where(eq(organizations.id, organizationId));
  }

  function service() {
    return app.get(OrganizationDeletionService);
  }

  describe('the export', () => {
    it('holds every table the organization owns, and only its rows', async () => {
      const alpha = await busy('alpha');
      await busy('beta');

      const zip = await exportOf(alpha.agent);

      expect(zip.has('README.txt')).toBe(true);
      expect(zip.get('README.txt')!.toString()).toContain('alpha Co');
      const expected = exportedTables();
      for (const table of [...expected, 'organization', 'members']) {
        expect(zip.has(`${table}.csv`), table).toBe(true);
      }
      for (const table of NOT_EXPORTED.keys()) {
        expect(zip.has(`${table}.csv`), table).toBe(false);
      }

      // Every row of every table is alpha's, and invoices with their lines.
      for (const table of expected) {
        for (const row of readCsv(zip.get(`${table}.csv`)!)) {
          expect(row.organization_id, table).toBe(alpha.organizationId);
        }
      }
      expect(readCsv(zip.get('invoices.csv')!)).toHaveLength(1);
      expect(readCsv(zip.get('invoice_lines.csv')!)).toHaveLength(2);
      // A print and its one line: the 4 capsules still to ship.
      expect(readCsv(zip.get('pick_lists.csv')!)).toEqual([
        expect.objectContaining({ number: '1' }),
      ]);
      expect(readCsv(zip.get('pick_list_lines.csv')!)).toEqual([
        expect.objectContaining({ quantity: '4.0000', position: '1' }),
      ]);
      expect(readCsv(zip.get('reorder_points.csv')!)).toEqual([
        expect.objectContaining({
          reorder_point: '2000.0000',
          rule: 'just_enough',
        }),
      ]);
      // The categories, and each item's (ADR-092).
      const categories = readCsv(zip.get('product_categories.csv')!);
      const vitamins = categories.find((row) => row.name === 'Vitamins')!;
      const vitaminD = categories.find((row) => row.name === 'Vitamin D')!;
      expect(vitamins.parent_id).toBe('');
      expect(vitaminD.parent_id).toBe(vitamins.id);
      expect(
        readCsv(zip.get('products.csv')!).find(
          (row) => row.name === 'Vitamin D3 drops',
        )?.category_id,
      ).toBe(vitaminD.id);

      const [member] = readCsv(zip.get('members.csv')!);
      expect(member).toMatchObject({
        user_id: alpha.userId,
        email: alpha.email,
        role: 'Owner',
      });
      const [organization] = readCsv(zip.get('organization.csv')!);
      expect(organization.id).toBe(alpha.organizationId);
      // What each role may do, which has no organization_id of its own.
      const granted = readCsv(zip.get('role_permissions.csv')!);
      expect(granted).toContainEqual(
        expect.objectContaining({
          role: 'Owner',
          permission: 'organizations.delete',
        }),
      );

      // The logo, as the file it is kept as.
      const [logo] = readCsv(zip.get('files.csv')!);
      const kept = [...zip.keys()].filter((name) => name.startsWith('files/'));
      expect(kept).toEqual([`files/${logo.id}-${logo.original_name}`]);
      expect(zip.get(kept[0])!.length).toBeGreaterThan(0);
    });

    it('writes who holds which role by id in membership_roles.csv, a comma in a role’s name and all (#180)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const owner = await roleIdNamed(app, alpha.organizationId, 'Owner');
      // Read from members.csv alone, "Owner, Sales, North" could be three
      // roles as well as two.
      const made = await customRole(app, alpha.organizationId, 'Sales, North', [
        'stock.view',
      ]);
      const [membership] = await db
        .select({ id: memberships.id })
        .from(memberships)
        .where(eq(memberships.userId, alpha.userId));
      await db.insert(membershipRoles).values({
        organizationId: alpha.organizationId,
        membershipId: membership.id,
        roleId: made,
      });

      const zip = await exportOf(alpha.agent);

      const held = readCsv(zip.get('membership_roles.csv')!);
      // Every column as stored, but the member by the user_id members.csv
      // carries rather than a membership_id no file does.
      expect(Object.keys(held[0])).toEqual([
        'id',
        'organization_id',
        'user_id',
        'role_id',
        'created_at',
      ]);
      const inOrder = [owner, made].sort();
      expect(held.map((row) => [row.user_id, row.role_id])).toEqual(
        inOrder.map((role) => [alpha.userId, role]),
      );

      // Each joins: the member to members.csv, the role to roles.csv.
      const [member] = readCsv(zip.get('members.csv')!);
      expect(member.user_id).toBe(alpha.userId);
      const names = new Map(
        readCsv(zip.get('roles.csv')!).map((row) => [row.id, row.name]),
      );
      expect(held.map((row) => names.get(row.role_id))).toEqual(
        inOrder.map((role) => (role === owner ? 'Owner' : 'Sales, North')),
      );
      // members.csv still names them, for reading, in the same order.
      expect(member.role).toBe(
        held.map((row) => names.get(row.role_id)).join(', '),
      );

      expect(zip.get('README.txt')!.toString('utf8')).toContain(
        english['organization.export.glossary.memberRoles'],
      );
    });

    it('writes a built-in role’s line in its language, and a made role’s as written (ADR-080)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const made = await customRole(app, alpha.organizationId, '仓库', [
        'stock.view',
      ]);
      await db
        .update(roles)
        .set({ description: 'The dock' })
        .where(eq(roles.id, made));

      const res = await alpha.agent
        .get('/v1/organization/export?locale=fr-CA')
        .responseType('blob')
        .expect(200);
      const zip = readZip(res.body as Buffer);

      const rows = readCsv(zip.get('roles.csv')!);
      // Every column as stored, but the line.
      expect(Object.keys(rows[0])).toEqual([
        'id',
        'organization_id',
        'name',
        'description',
        'is_system',
        'updated_by',
        'created_at',
        'updated_at',
      ]);
      expect(
        Object.fromEntries(rows.map((row) => [row.name, row.description])),
      ).toEqual({
        Owner: french['roles.description.owner'],
        Admin: french['roles.description.admin'],
        Viewer: french['roles.description.viewer'],
        仓库: 'The dock',
      });
      expect(zip.get('README.txt')!.toString('utf8')).toContain(
        french['organization.export.glossary.roles'],
      );
    });

    it('fails one download, not the server, on a file it cannot read', async () => {
      const alpha = await busy('alpha');
      const [logo] = await db
        .select({ id: files.id })
        .from(files)
        .where(eq(files.organizationId, alpha.organizationId));
      // The bytes gone from storage, the row still there: as when the
      // deletion's run erases files under an export still streaming.
      await rm(path.resolve('storage', alpha.organizationId, logo.id), {
        recursive: true,
        force: true,
      });

      await alpha.agent
        .get('/v1/organization/export')
        .responseType('blob')
        .then(
          () => undefined,
          () => undefined,
        );

      await alpha.agent.get('/v1/auth/me').expect(200);
      const recorded = await db
        .select({ id: auditLog.id })
        .from(auditLog)
        .where(eq(auditLog.action, 'organization.exported'));
      expect(recorded).toEqual([]);
    });

    it('writes its README in the Owner’s own language', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await db
        .update(users)
        .set({ locale: 'zh-Hans' })
        .where(eq(users.id, alpha.userId));

      const zip = await exportOf(alpha.agent);

      expect(zip.get('README.txt')!.toString()).toContain('全部内容');
    });

    it('writes its README in the language the app shows, with a glossary (ADR-071)', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      // The link's language wins over the account's: it is what the Owner
      // is reading the app in now.
      await db
        .update(users)
        .set({ locale: 'fr-CA' })
        .where(eq(users.id, alpha.userId));

      const res = await alpha.agent
        .get('/v1/organization/export?locale=zh-Hans')
        .responseType('blob')
        .expect(200);
      const zip = readZip(res.body as Buffer);

      const readme = zip.get('README.txt')!.toString('utf8');
      expect(readme).toContain('全部内容');
      expect(readme).toContain('术语表：各列的含义');
      expect(readme).toContain('bill_to_…');
      expect(readme).toContain('在 invitations.csv 中，每一条邀请');
      // A shipment's place may be a whole site (ADR-097, S7).
      expect(readme).toContain('在 shipments.csv 中，发货时选择的存放地点');
      // A print's lines, those with no shelf what could not be picked.
      expect(readme).toContain('在 pick_lists.csv 中，为销售订单打印的');
      // A shipment's list, its reason and the two typed names (R15, R16),
      // said to be names and not members.
      expect(readme).toContain('picked_by、checked_by —— 在 shipments.csv 中');
      expect(readme).toContain('是名字，不是成员');
      // Goods with another party: the two records and a holder's place
      // (ADR-099, S24a).
      expect(readme).toContain('在 lent_records.csv 中，每一张借出单');
      expect(readme).toContain('在 borrowed_records.csv 中，每一张借入单');
      // A sale a store reported, and what it took (ADR-099, amended, R11).
      expect(readme).toContain(
        '在 lent_record_sales.csv 中，每一笔在寄售单上登记售出的销售',
      );
      expect(readme).toContain('lent_record_sale_lots.csv');
      // A give-back undone keeps its row, said so (ADR-070; review 60).
      expect(readme).toContain(
        '撤回时还有 undone_at、undone_by 和 undo_reason',
      );
      expect(readme).toContain('holder、partner_id —— 在 locations.csv 中');
      // A count sheet and its lines (ADR-101, S8a).
      expect(readme).toContain('在 count_sheets.csv 中，每一张盘点单');
      expect(readme).toContain('count_sheet_lines.csv');
      // Times as a spreadsheet opens them: no T, no Z, no fractions, and
      // no offset, which is how Postgres writes them.
      const organization = zip.get('organization.csv')!.toString('utf8');
      expect(organization).toMatch(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/);
      expect(organization).not.toMatch(/T\d{2}:\d{2}:\d{2}/);
      expect(organization).not.toMatch(/\d{2}:\d{2}:\d{2}\.\d/);
      expect(organization).not.toMatch(/\d{2}:\d{2}:\d{2}(\.\d+)?[+-]\d{2}/);
      // A draft invoice was never sent: no document of it.
      expect(
        [...zip.keys()].some((name) => name.startsWith('documents/')),
      ).toBe(false);
    });

    it('is recorded in the audit log before the download ends', async () => {
      const alpha = await busy('alpha');

      await exportOf(alpha.agent);

      const [entry] = await db
        .select({ actorId: auditLog.actorId, payload: auditLog.payload })
        .from(auditLog)
        .where(eq(auditLog.action, 'organization.exported'));
      expect(entry.actorId).toBe(alpha.userId);
      expect(entry.payload).toMatchObject({ files: 1 });
    });

    it('is named on the organization, for those who can take one', async () => {
      const alpha = await busy('alpha');
      const admin = await addMember(
        app,
        alpha,
        'admin@alpha.example.com',
        'Admin',
      );
      type Read = { organization: { lastExport: unknown } };
      const read = async (agent: TestAgent) =>
        body<Read>(await agent.get('/v1/organization').expect(200)).organization
          .lastExport;

      expect(await read(alpha.agent)).toBeNull();
      await exportOf(alpha.agent);

      expect(await read(alpha.agent)).toMatchObject({
        exportedBy: 'Owner',
        exportedById: alpha.userId,
        fresh: true,
      });
      expect(await read(admin)).toBeNull();
    });

    it('is the Owners’ alone', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const admin = await addMember(
        app,
        alpha,
        'admin@alpha.example.com',
        'Admin',
      );

      await admin.get('/v1/organization/export').expect(403);
    });

    it('covers every table with an organization_id, or says why not', async () => {
      const { rows } = await db.execute<{ table_name: string }>(sql`
        select distinct table_name from information_schema.columns
        where table_schema = 'public' and column_name = 'organization_id'
      `);

      expect(rows.map((row) => row.table_name).sort()).toEqual(
        organizationTables(),
      );
      for (const name of NOT_EXPORTED.keys()) {
        expect(organizationTables()).toContain(name);
      }
    });

    it('covers the tables owned through a parent, or says why not', async () => {
      // Every foreign key that cascades, child to parent.
      const { rows } = await db.execute<{ child: string; parent: string }>(sql`
        select distinct child.relname as child, parent.relname as parent
        from pg_constraint c
        join pg_class child on child.oid = c.conrelid
        join pg_class parent on parent.oid = c.confrelid
        where c.contype = 'f' and c.confdeltype = 'c'
          and c.connamespace = 'public'::regnamespace
      `);

      // Owned: the organization, and whatever cascades from what it owns,
      // as far as the cascades go.
      const owned = new Set(['organizations', ...organizationTables()]);
      const through = new Set<string>();
      for (let grew = true; grew;) {
        grew = false;
        for (const { child, parent } of rows) {
          if (owned.has(parent) && !owned.has(child)) {
            owned.add(child);
            through.add(child);
            grew = true;
          }
        }
      }

      expect([...through].sort()).toEqual(
        [...OWNED_THROUGH_PARENT.keys()].sort(),
      );
    });
  });

  describe('scheduling', () => {
    it('needs an export from the last 24 hours, or a decline', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      const refused = await alpha.agent
        .post('/v1/organization/deletion')
        .send({ organizationName: ALPHA, password: PASSWORD })
        .expect(409);
      expect(body<Refusal>(refused).code).toBe('organization_export_required');

      await exportOf(alpha.agent);
      const res = await alpha.agent
        .post('/v1/organization/deletion')
        .send({ organizationName: ALPHA, password: PASSWORD })
        .expect(200);

      expect(body<{ deletionScheduledAt: string }>(res)).toEqual({
        deletionScheduledAt: deletionDayFor(new Date()),
      });
      const [entry] = await db
        .select({ payload: auditLog.payload })
        .from(auditLog)
        .where(eq(auditLog.action, 'organization.deletion_scheduled'));
      expect(entry.payload).toMatchObject({ export: 'downloaded' });
    });

    it('tells every member, with a banner and an email', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const member = await addMember(
        app,
        alpha,
        'member@alpha.example.com',
        'Viewer',
      );

      await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: PASSWORD,
          declineExport: true,
        })
        .expect(200);

      const day = deletionDayFor(new Date());
      expect((await me(member)).organization).toMatchObject({
        deletionScheduledAt: day,
        deletionStage: 'scheduled',
      });
      for (const to of [alpha.email, 'member@alpha.example.com']) {
        expect(mail.lastTo(to)?.subject).toMatch(/^alpha Co will be deleted/);
        expectMailBrand(app, mail.lastTo(to));
      }
      expect(mail.lastTo(alpha.email)?.text).toContain(
        'Download everything again',
      );
      // The person who asked reads "You asked", everyone else their name;
      // an Owner's link leads to Settings, a member's to the app.
      expect(mail.lastTo(alpha.email)?.text).toContain(
        'You asked for alpha Co',
      );
      expect(mail.lastTo(alpha.email)?.text).toContain(
        '/settings/organization',
      );
      expect(mail.lastTo('member@alpha.example.com')?.text).toContain(
        'Owner asked for alpha Co',
      );
      expect(mail.lastTo('member@alpha.example.com')?.text).not.toContain(
        '/settings/organization',
      );
      expect(mail.lastTo('member@alpha.example.com')?.text).not.toContain(
        'Download everything again',
      );
      // Everyone keeps working; only an Owner can cancel.
      expect(mail.lastTo('member@alpha.example.com')?.text).toContain(
        'Only an Owner can cancel the deletion',
      );
      const [entry] = await db
        .select({ payload: auditLog.payload })
        .from(auditLog)
        .where(eq(auditLog.action, 'organization.deletion_scheduled'));
      expect(entry.payload).toMatchObject({ export: 'declined' });
    });

    it('needs the organization’s name, typed as it is', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: 'alpha',
          password: PASSWORD,
          declineExport: true,
        })
        .expect(400);
      expect(
        (await me(alpha.agent)).organization?.deletionScheduledAt,
      ).toBeNull();

      await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ' alpha Co ',
          password: PASSWORD,
          declineExport: true,
        })
        .expect(200);
    });

    it('refuses a wrong password, and anyone but an Owner', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const admin = await addMember(
        app,
        alpha,
        'admin@alpha.example.com',
        'Admin',
      );

      const wrong = await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: 'not-the-password',
          declineExport: true,
        })
        .expect(401);
      // The code the dialog marks the password field by (#120).
      expect(body<Refusal>(wrong).code).toBe('password_incorrect');
      await admin
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: PASSWORD,
          declineExport: true,
        })
        .expect(403);
      await admin.delete('/v1/organization/deletion').expect(403);

      expect(
        (await me(alpha.agent)).organization?.deletionScheduledAt,
      ).toBeNull();
    });

    it('changes nothing when asked again', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const ask = () =>
        alpha.agent
          .post('/v1/organization/deletion')
          .send({
            organizationName: ALPHA,
            password: PASSWORD,
            declineExport: true,
          })
          .expect(200);

      await ask();
      const sent = mail.sent.length;
      await setDay(alpha.organizationId, '2026-12-31');
      const again = await ask();

      expect(
        body<{ deletionScheduledAt: string }>(again).deletionScheduledAt,
      ).toBe('2026-12-31');
      expect(mail.sent.length).toBe(sent);
      const scheduled = await db
        .select({ id: auditLog.id })
        .from(auditLog)
        .where(eq(auditLog.action, 'organization.deletion_scheduled'));
      expect(scheduled).toHaveLength(1);
    });
  });

  describe('the reminder', () => {
    it('goes to every member once, 7 days before, and not after cancelling', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await addMember(app, alpha, 'member@alpha.example.com', 'Viewer');
      await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: PASSWORD,
          declineExport: true,
        })
        .expect(200);

      // Not yet, 30 days ahead.
      expect(await service().remindDue()).toBe(0);

      const inAWeek = todayIn(
        'UTC',
        new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      );
      await setDay(alpha.organizationId, inAWeek);
      mail.reset();
      expect(await service().remindDue()).toBe(1);
      expect(await service().remindDue()).toBe(0);

      const subject = `Reminder: alpha Co will be deleted after ${longDay(inAWeek)}`;
      expect(mail.lastTo(alpha.email)?.subject).toBe(subject);
      expectMailBrand(app, mail.lastTo(alpha.email));
      expect(mail.lastTo(alpha.email)?.text).toContain(
        'Download everything again now',
      );
      expect(mail.lastTo('member@alpha.example.com')?.subject).toBe(subject);
      expect(mail.lastTo('member@alpha.example.com')?.text).not.toContain(
        'Download everything',
      );

      await alpha.agent.delete('/v1/organization/deletion').expect(204);
      const [cleared] = await db
        .select({ remindedAt: organizations.deletionRemindedAt })
        .from(organizations)
        .where(eq(organizations.id, alpha.organizationId));
      expect(cleared.remindedAt).toBeNull();
    });

    it('tells every browser where the deletion stands', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const stage = async () =>
        (await me(alpha.agent)).organization?.deletionStage;
      expect(await stage()).toBeNull();

      await setDay(alpha.organizationId, deletionDayFor(new Date()));
      expect(await stage()).toBe('scheduled');

      await setDay(
        alpha.organizationId,
        todayIn('UTC', new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
      );
      expect(await stage()).toBe('lastWeek');

      await setDay(alpha.organizationId, LONG_AGO);
      expect(await stage()).toBe('underWay');
    });

    it('is not sent once the day has ended everywhere', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await setDay(alpha.organizationId, LONG_AGO);

      expect(await service().remindDue()).toBe(0);
    });
  });

  describe('cancelling', () => {
    it('is any Owner’s, and every member is told', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const second = await addMember(
        app,
        alpha,
        'second@alpha.example.com',
        'Owner',
      );
      await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: PASSWORD,
          declineExport: true,
        })
        .expect(200);

      await second.delete('/v1/organization/deletion').expect(204);

      expect(
        (await me(alpha.agent)).organization?.deletionScheduledAt,
      ).toBeNull();
      expect(mail.lastTo(alpha.email)?.subject).toBe(
        'alpha Co will not be deleted',
      );
      expect(mail.lastTo(alpha.email)?.text).toContain('Owner cancelled');
      expectMailBrand(app, mail.lastTo(alpha.email));
    });

    it('is refused once the day has ended everywhere', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await setDay(alpha.organizationId, LONG_AGO);

      expect((await me(alpha.agent)).organization?.deletionStage).toBe(
        'underWay',
      );
      const refused = await alpha.agent
        .delete('/v1/organization/deletion')
        .expect(409);

      expect(body<Refusal>(refused).code).toBe(
        'organization_deletion_under_way',
      );
    });
  });

  describe('completing', () => {
    it('deletes every row and file, and keeps the members’ accounts', async () => {
      const alpha = await busy('alpha');
      const member = await addMember(
        app,
        alpha,
        'member@alpha.example.com',
        'Viewer',
      );
      const beta = await busy('beta');
      const betaBefore = await rowsOf(beta.organizationId);
      const [logo] = readCsv((await exportOf(alpha.agent)).get('files.csv')!);
      const stored = path.resolve(
        'storage',
        alpha.organizationId,
        logo.id,
        'full',
      );
      await access(stored);
      expect((await rowsOf(alpha.organizationId)).get('reorder_points')).toBe(
        1,
      );
      expect(
        (await rowsOf(alpha.organizationId)).get('product_categories'),
      ).toBe(2);
      // Its kept facts' fill, from its start (ADR-095).
      expect((await rowsOf(alpha.organizationId)).get('code_fact_fills')).toBe(
        1,
      );
      // A count sheet and its line (ADR-101).
      expect((await rowsOf(alpha.organizationId)).get('count_sheets')).toBe(1);
      expect(
        (await rowsOf(alpha.organizationId)).get('count_sheet_lines'),
      ).toBe(1);
      // A partner's holder's place, holding stock (ADR-099, F56).
      const [lent] = (
        await db.execute<{ quantity: string }>(sql`
          select sl.quantity::text as quantity
          from stock_levels sl
          join locations l on l.id = sl.location_id
          where l.organization_id = ${alpha.organizationId}::uuid
            and l.holder = 'partner' and l.partner_id is not null
        `)
      ).rows;
      expect(lent).toEqual({ quantity: '5.0000' });
      // A close undone, its movement naming the close's (S13a).
      const [undone] = (
        await db.execute<{ count: string }>(sql`
          select count(*)::text as count
          from stock_movements
          where organization_id = ${alpha.organizationId}::uuid
            and reverses_movement_id is not null
        `)
      ).rows;
      expect(undone).toEqual({ count: '1' });

      await setDay(alpha.organizationId, LONG_AGO);
      expect(await service().completeDue()).toEqual({
        completed: 1,
        failed: 0,
      });

      for (const [table, rows] of await rowsOf(alpha.organizationId)) {
        expect(rows, table).toBe(0);
      }
      expect(await rowsOf(beta.organizationId)).toEqual(betaBefore);
      const [gone] = await db
        .select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.id, alpha.organizationId));
      expect(gone).toBeUndefined();
      await expect(access(stored)).rejects.toThrow();

      // Still signed in, to no organization; the account untouched.
      expect((await me(member)).organization).toBeNull();
      const [kept] = await db
        .select({ deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.email, 'member@alpha.example.com'));
      expect(kept.deletedAt).toBeNull();
      expect(mail.lastTo('member@alpha.example.com')?.subject).toBe(
        'alpha Co has been deleted',
      );
      expectMailBrand(app, mail.lastTo('member@alpha.example.com'));
    });

    it('waits until the day has ended everywhere', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: PASSWORD,
          declineExport: true,
        })
        .expect(200);

      expect(await service().completeDue()).toEqual({
        completed: 0,
        failed: 0,
      });
      expect((await me(alpha.agent)).organization).not.toBeNull();
    });

    it('marks its start before erasing, and no cancel comes after the mark', async () => {
      // One file, so the run has something to erase.
      const alpha = await registerOrganization(app, 'alpha');
      await alpha.agent
        .post('/v1/files/logo')
        .attach('file', SVG, 'logo.svg')
        .expect(201);
      await setDay(alpha.organizationId, LONG_AGO);
      const erase = vi
        .spyOn(app.get<FileStorage>(FILE_STORAGE), 'delete')
        .mockRejectedValueOnce(new Error('Storage unavailable'));

      expect(await service().completeDue()).toEqual({
        completed: 0,
        failed: 1,
      });
      erase.mockRestore();
      const [marked] = await db
        .select({ startedAt: organizations.deletionStartedAt })
        .from(organizations)
        .where(eq(organizations.id, alpha.organizationId));
      expect(marked.startedAt).not.toBeNull();

      // The mark refuses it, not the clock: even with the day moved back
      // into the future, as a cancel racing the cutoff would see it. The
      // session says so too, so no screen offers the cancel.
      await setDay(alpha.organizationId, '2099-12-31');
      expect((await me(alpha.agent)).organization?.deletionStage).toBe(
        'underWay',
      );
      const refused = await alpha.agent
        .delete('/v1/organization/deletion')
        .expect(409);
      expect(body<Refusal>(refused).code).toBe(
        'organization_deletion_under_way',
      );

      // The next run finishes what the first began.
      await setDay(alpha.organizationId, LONG_AGO);
      expect(await service().completeDue()).toEqual({
        completed: 1,
        failed: 0,
      });
    });

    it('refuses an upload once the run has marked its start, and keeps no bytes', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await setDay(alpha.organizationId, LONG_AGO);
      await db
        .update(organizations)
        .set({ deletionStartedAt: new Date() })
        .where(eq(organizations.id, alpha.organizationId));

      await alpha.agent
        .post('/v1/files/logo')
        .attach('file', SVG, 'logo.svg')
        .expect(409);

      const stored = await db
        .select({ id: files.id })
        .from(files)
        .where(eq(files.organizationId, alpha.organizationId));
      expect(stored).toEqual([]);

      // The bytes went first, under their id, and went again when the row
      // was refused: no purge would find them otherwise.
      const folder = path.resolve('storage', alpha.organizationId);
      const entries = await readdir(folder, {
        recursive: true,
        withFileTypes: true,
      }).catch((): Dirent[] => []);
      expect(entries.filter((entry) => entry.isFile())).toEqual([]);
    });

    it('moves a session working in it to the member’s next organization', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await addMember(app, alpha, 'member@alpha.example.com', 'Viewer');
      const memberId = (
        await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.email, 'member@alpha.example.com'))
      )[0].id;

      await setDay(alpha.organizationId, LONG_AGO);
      await service().completeDue();

      const left = await db
        .select({ currentOrgId: sessions.currentOrgId })
        .from(sessions)
        .where(eq(sessions.userId, memberId));
      expect(left).toEqual([{ currentOrgId: null }]);
    });
  });

  describe('the only member', () => {
    async function both(org: Org): Promise<string> {
      const res = await org.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: PASSWORD,
          declineExport: true,
          deleteAccount: true,
        })
        .expect(200);
      return body<{ deletionScheduledAt: string }>(res).deletionScheduledAt;
    }

    /**
     * A member who joined after the deletion was scheduled, signed in.
     * Nobody can now (ADR-077), but an organization scheduled before that
     * rule may hold one, so the database is given them directly.
     */
    async function joinedSince(
      org: Org,
      email: string,
      roleName: string,
    ): Promise<TestAgent> {
      const [user] = await db
        .insert(users)
        .values({
          email,
          name: roleName,
          passwordHash: await app.get(PasswordService).hash(PASSWORD),
        })
        .returning({ id: users.id });
      await insertMember(app, {
        userId: user.id,
        organizationId: org.organizationId,
        roleId: await roleIdNamed(app, org.organizationId, roleName),
      });

      const member = authedAgent(app);
      await member
        .post('/v1/auth/login')
        .send({ email, password: PASSWORD })
        .expect(200);
      return member;
    }

    it('deletes the organization and the account in one step', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      const day = await both(alpha);

      const session = await me(alpha.agent);
      expect(session.user.deletionScheduledAt).toBe(day);
      expect(session.organization?.deletionScheduledAt).toBe(day);
      // One email for both, not the account's own as well.
      const about = mail.sent.filter(
        (sent) => sent.to === alpha.email && sent.subject.includes('deleted'),
      );
      expect(about.map((sent) => sent.subject)).toEqual([
        `Your account and alpha Co will be deleted after ${longDay(day)}`,
      ]);
      expect(mail.lastTo(alpha.email)?.text).toContain(
        'Your account will be deleted straight after it',
      );

      await db
        .update(users)
        .set({ deletionScheduledAt: LONG_AGO })
        .where(eq(users.id, alpha.userId));
      await setDay(alpha.organizationId, LONG_AGO);

      // The account's own run waits for the organization rather than
      // cancelling for only_member…
      await app.get(AccountDeletionService).completeDue();
      const [waiting] = await db
        .select({ day: users.deletionScheduledAt, deletedAt: users.deletedAt })
        .from(users)
        .where(eq(users.id, alpha.userId));
      expect(waiting).toEqual({ day: LONG_AGO, deletedAt: null });

      // …which goes first, the account straight after, in the same run.
      await service().completeDue();
      const [deleted] = await db
        .select({ deletedAt: users.deletedAt, email: users.email })
        .from(users)
        .where(eq(users.id, alpha.userId));
      expect(deleted.deletedAt).not.toBeNull();
      expect(deleted.email).toBe(`deleted-${alpha.userId}@invalid`);
    });

    it('signs out every other device, once the request has committed', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const phone = authedAgent(app);
      await phone
        .post('/v1/auth/login')
        .send({ email: alpha.email, password: PASSWORD })
        .expect(200);

      // A refused request signs no one out.
      await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: PASSWORD,
          deleteAccount: true,
        })
        .expect(409);
      await phone.get('/v1/auth/me').expect(200);

      await both(alpha);
      await phone.get('/v1/auth/me').expect(401);
      await alpha.agent.get('/v1/auth/me').expect(200);
    });

    it('records whose account goes, rather than matching days', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      const member = await addMember(
        app,
        alpha,
        'member@alpha.example.com',
        'Viewer',
      );
      // The member deletes their own account, the day the Owner closes it.
      await member
        .post('/v1/account/deletion')
        .send({ password: PASSWORD })
        .expect(200);
      await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: PASSWORD,
          declineExport: true,
        })
        .expect(200);

      const session = await me(member);
      expect(session.user.deletionScheduledAt).toBe(
        session.organization?.deletionScheduledAt,
      );
      expect(session.user.deletionWithOrganization).toBeNull();
      expect(mail.lastTo('member@alpha.example.com')?.text).toContain(
        'Your account stays',
      );

      // Cancelling the organization keeps the member's own request.
      await alpha.agent.delete('/v1/organization/deletion').expect(204);
      expect((await me(member)).user.deletionScheduledAt).not.toBeNull();
    });

    it('keeps both for the only member, even once others have joined', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await both(alpha);
      expect((await me(alpha.agent)).user.deletionWithOrganization).toEqual({
        id: alpha.organizationId,
        name: ALPHA,
      });
      const second = await joinedSince(
        alpha,
        'second@alpha.example.com',
        'Owner',
      );

      await second.delete('/v1/organization/deletion').expect(204);

      expect((await me(alpha.agent)).user.deletionScheduledAt).toBeNull();
      expect(mail.lastTo(alpha.email)?.text).toContain(
        'Your account will not be deleted either',
      );
      expect(mail.lastTo('second@alpha.example.com')?.text).not.toContain(
        'Your account will not be deleted either',
      );
    });

    it('lets go of the organization once the only member has left it', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await both(alpha);
      await joinedSince(alpha, 'second@alpha.example.com', 'Owner');

      // Having made a colleague Owner, the person who chose both leaves.
      await alpha.agent.delete('/v1/account/membership').expect(204);
      // Keeping their account now keeps their account, not the
      // organization they no longer belong to.
      await alpha.agent.delete('/v1/account/deletion').expect(204);

      expect((await me(alpha.agent)).user.deletionScheduledAt).toBeNull();
      const [organization] = await db
        .select({ day: organizations.deletionScheduledAt })
        .from(organizations)
        .where(eq(organizations.id, alpha.organizationId));
      expect(organization.day).not.toBeNull();
    });

    it('lets go of the organization when an Owner removes the person', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await both(alpha);
      const second = await joinedSince(
        alpha,
        'second@alpha.example.com',
        'Owner',
      );

      await second.delete(`/v1/users/${alpha.userId}`).expect(204);
      expect((await me(alpha.agent)).user.deletionWithOrganization).toBeNull();

      // Cancelling the organization no longer touches the removed person's
      // account: it stays scheduled, and nobody tells them otherwise.
      mail.reset();
      await second.delete('/v1/organization/deletion').expect(204);
      expect((await me(alpha.agent)).user.deletionScheduledAt).not.toBeNull();
      expect(mail.lastTo(alpha.email)).toBeUndefined();
    });

    it('never links an account that is not going', async () => {
      const alpha = await registerOrganization(app, 'alpha');

      await expect(
        db
          .update(users)
          .set({ deletionWithOrganizationId: alpha.organizationId })
          .where(eq(users.id, alpha.userId)),
      ).rejects.toMatchObject({
        cause: { constraint: 'users_deletion_with_organization_check' },
      });
    });

    it('keeps only the account of a person demoted since', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await both(alpha);
      const second = await joinedSince(
        alpha,
        'second@alpha.example.com',
        'Owner',
      );
      await second
        .patch(`/v1/users/${alpha.userId}`)
        .send({
          roleIds: [await roleIdNamed(app, alpha.organizationId, 'Viewer')],
        })
        .expect(204);

      await alpha.agent.delete('/v1/account/deletion').expect(204);

      // A Viewer may not keep the organization: only the account is kept.
      expect((await me(alpha.agent)).user.deletionScheduledAt).toBeNull();
      const [organization] = await db
        .select({ day: organizations.deletionScheduledAt })
        .from(organizations)
        .where(eq(organizations.id, alpha.organizationId));
      expect(organization.day).not.toBeNull();
    });

    it('is refused, not ignored, once the organization is going alone', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: PASSWORD,
          declineExport: true,
        })
        .expect(200);

      await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: PASSWORD,
          declineExport: true,
          deleteAccount: true,
        })
        .expect(409);
      expect((await me(alpha.agent)).user.deletionScheduledAt).toBeNull();
    });

    it('records a colleague’s cancel on the account without their address', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await both(alpha);
      const second = await joinedSince(
        alpha,
        'second@alpha.example.com',
        'Owner',
      );

      await second.delete('/v1/organization/deletion').expect(204);

      const [kept] = await db
        .select({ ip: accountEvents.ip, userAgent: accountEvents.userAgent })
        .from(accountEvents)
        .where(
          and(
            eq(accountEvents.userId, alpha.userId),
            eq(accountEvents.action, 'account.deletion_cancelled'),
          ),
        );
      expect(kept).toEqual({ ip: null, userAgent: null });
    });

    it('is refused with others in the organization', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await addMember(app, alpha, 'member@alpha.example.com', 'Viewer');

      await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: PASSWORD,
          declineExport: true,
          deleteAccount: true,
        })
        .expect(409);
    });

    it('keeps both when either is cancelled', async () => {
      for (const route of [
        '/v1/organization/deletion',
        '/v1/account/deletion',
      ]) {
        await resetDatabase(app);
        mail.reset();
        const alpha = await registerOrganization(app, 'alpha');
        await both(alpha);

        await alpha.agent.delete(route).expect(204);

        const session = await me(alpha.agent);
        expect(session.user.deletionScheduledAt, route).toBeNull();
        expect(session.organization?.deletionScheduledAt, route).toBeNull();
        expect(mail.lastTo(alpha.email)?.text, route).toContain(
          'Your account will not be deleted either',
        );
        const cancelled = await db
          .select({ id: auditLog.id })
          .from(auditLog)
          .where(
            and(
              eq(auditLog.organizationId, alpha.organizationId),
              eq(auditLog.action, 'organization.deletion_cancelled'),
            ),
          );
        expect(cancelled, route).toHaveLength(1);
      }
    });

    it('can ask to delete the account alone once the organization is going', async () => {
      const alpha = await registerOrganization(app, 'alpha');
      await alpha.agent
        .post('/v1/organization/deletion')
        .send({
          organizationName: ALPHA,
          password: PASSWORD,
          declineExport: true,
        })
        .expect(200);

      await alpha.agent
        .post('/v1/account/deletion')
        .send({ password: PASSWORD })
        .expect(200);
    });
  });
});
