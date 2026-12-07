import type { INestApplication } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import {
  type Database,
  UNSAFE_GLOBAL_DB,
} from '../src/database/database.module';
import { auditLog } from '../src/database/schema';
import {
  asOrganizationFromBefore,
  body,
  createE2eApp,
  createPartner,
  createVariant,
  registerOrganization,
} from './utils/fixtures';
import { item, order, partner, receive, site } from './utils/reorder-world';
import { resetDatabase } from './utils/reset-db';
import { said } from './utils/said';

/**
 * CSV exports (ADR-057, step 5): every row the list's filters match, as a
 * file a spreadsheet opens in any language, formula-safe, and audited.
 */
describe('Exports (e2e)', () => {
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

  type Org = Awaited<ReturnType<typeof registerOrganization>>;

  /** The rows of a CSV, without its BOM, split simply (no quoted commas here). */
  function linesOf(text: string): string[] {
    return text
      .replace(/^\uFEFF/, '')
      .trimEnd()
      .split('\r\n');
  }

  async function twoOrders(org: Org) {
    const variant = await createVariant(org.agent, {
      type: 'good',
      name: 'Focus 60ct',
      variant: { sku: 'FOCUS-60', tracksLots: false },
    });
    const northside = await createPartner(org.agent, { name: 'Northside' });
    const sly = await createPartner(org.agent, { name: '=1+2' });
    for (const [partnerId, reference, expectedAt] of [
      [northside, 'PO-SEP', '2026-09-15'],
      [sly, 'PO-OCT', '2026-10-15'],
    ]) {
      await org.agent
        .post('/v1/orders')
        .send({
          partnerId,
          direction: 'purchase',
          reference,
          expectedAt,
          lines: [{ variantId: variant, quantityOrdered: '3' }],
        })
        .expect(201);
    }
  }

  it('writes every matching order as a CSV a spreadsheet opens', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    await twoOrders(alpha);

    const res = await alpha.agent
      .get('/v1/orders/export?status=all&sort=expectedAt')
      .expect(200);

    expect(res.headers['content-type']).toMatch(/^text\/csv; charset=utf-8/);
    expect(res.headers['content-disposition']).toMatch(
      /^attachment; filename="orders-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    // The byte-order mark, for Excel.
    expect(res.text.startsWith('\uFEFF')).toBe(true);

    const [header, first, second, ...rest] = linesOf(res.text);
    expect(header.split(',').slice(0, 4)).toEqual([
      'Number',
      'Reference',
      'Direction',
      'Status',
    ]);
    // Sorted as asked, every row, quantities as data; ours, then theirs.
    expect(first).toMatch(
      /^PO-\d{6},PO-SEP,purchase,draft,Northside,2026-09-15,1,3/,
    );
    // A partner named like a formula stays text.
    expect(second).toContain(",'=1+2,");
    expect(rest).toEqual([]);
  });

  it('writes its headers in the language asked for', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    await twoOrders(alpha);

    const res = await alpha.agent
      .get('/v1/orders/export?status=all')
      .set('Accept-Language', 'zh-Hans')
      .expect(200);

    expect(linesOf(res.text)[0].split(',').slice(0, 4)).toEqual([
      '编号',
      '参考号',
      '方向',
      '状态',
    ]);
  });

  it("keeps to the list's filters, and audits what left", async () => {
    const alpha = await registerOrganization(app, 'alpha');
    await twoOrders(alpha);

    const res = await alpha.agent
      .get('/v1/orders/export?status=all&from=2026-10-01')
      .expect(200);
    expect(linesOf(res.text)).toHaveLength(2);

    const [entry] = await db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, alpha.organizationId),
          eq(auditLog.action, 'list.exported'),
        ),
      );
    expect(entry.payload).toMatchObject({
      list: 'orders',
      rows: 1,
      filters: { status: 'all', from: '2026-10-01' },
    });
  });

  it('writes the catalogue, a row per variant', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    await createVariant(alpha.agent, {
      type: 'good',
      name: 'Focus 60ct',
      variant: { sku: 'FOCUS-60', tracksLots: true },
    });

    const lines = linesOf(
      (await alpha.agent.get('/v1/products/export').expect(200)).text,
    );
    expect(lines[0].split(',').slice(0, 2)).toEqual(['Code', 'Item']);
    expect(lines[1]).toMatch(/^FOCUS-60,Focus 60ct,/);
    expect(lines[1]).toContain(',true,false,');
  });

  it('writes partners with their billing address on one line', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const partner = await createPartner(alpha.agent, {
      name: 'Northside Pharmacy',
      code: 'NORTH',
    });
    await alpha.agent
      .post(`/v1/partners/${partner}/addresses`)
      .send({
        line1: '12 King St',
        city: 'Toronto',
        region: 'ON',
        postalCode: 'M5H 1A1',
        country: 'CA',
        isBilling: true,
      })
      .expect(201);

    const res = await alpha.agent.get('/v1/partners/export').expect(200);
    expect(res.text).toContain(
      'Northside Pharmacy,NORTH,,No,No,,false,"12 King St, Toronto, ON, M5H 1A1, CA"',
    );
  });

  // What the list shows, by its own query and in its order (ADR-092,
  // #306's 20), and History keeps the filters but not the search, text a
  // person typed (ADR-018).
  it('writes the items the list shows, by its own query and in its order', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const herbs = body<{ category: { id: string } }>(
      await alpha.agent
        .post('/v1/products/categories')
        .send({ name: 'Herbs' })
        .expect(201),
    ).category.id;
    const added = async (
      name: string,
      sku: string,
      fields: Record<string, unknown> = {},
    ) =>
      body<{ product: { id: string } }>(
        await alpha.agent
          .post('/v1/products')
          .send({ type: 'good', name, variant: { sku }, ...fields })
          .expect(201),
      ).product.id;
    await added('Focus 60ct', 'FOCUS-60');
    const calm = await added('Calm 90ct', 'CALM-90');
    await added('Ashwagandha', 'ASH-1', {
      type: 'material',
      categoryId: herbs,
    });
    await alpha.agent
      .patch(`/v1/products/${calm}`)
      .send({ isActive: false })
      .expect(204);

    const skus = async (query: string) =>
      linesOf(
        (await alpha.agent.get(`/v1/products/export${query}`).expect(200)).text,
      )
        .slice(1)
        .map((line) => line.split(',')[0]);

    expect(await skus('')).toEqual(['ASH-1', 'FOCUS-60']);
    expect(await skus('?search=focus')).toEqual(['FOCUS-60']);
    expect(await skus('?discontinued=only')).toEqual(['CALM-90']);
    expect(await skus('?discontinued=include&order=desc')).toEqual([
      'FOCUS-60',
      'CALM-90',
      'ASH-1',
    ]);
    expect(await skus('?type=material')).toEqual(['ASH-1']);
    expect(await skus(`?category=${herbs}`)).toEqual(['ASH-1']);
    expect(await skus('?category=uncategorised')).toEqual(['FOCUS-60']);
    // The quick filter's old word, before the list hid the discontinued.
    await alpha.agent.get('/v1/products/export?discontinued=true').expect(400);

    const entries = await db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, alpha.organizationId),
          eq(auditLog.action, 'list.exported'),
        ),
      );
    const filters = entries.map(
      (entry) => (entry.payload as { filters: object }).filters,
    );
    expect(filters).toEqual(
      expect.arrayContaining([
        {},
        { discontinued: 'only' },
        { type: 'material' },
        { categoryId: { id: herbs, label: 'Herbs' } },
        { category: 'uncategorised' },
      ]),
    );
    expect(JSON.stringify(filters)).not.toContain('focus');

    // In words in History: the filters as the list names them.
    const history = await alpha.agent
      .get('/v1/audit?action=list.exported')
      .expect(200);
    const texts = body<{
      entries: { details: { value: { text: string } | null }[] }[];
    }>(history).entries.flatMap((entry) =>
      entry.details.map((detail) => detail.value?.text),
    );
    expect(texts).toEqual(
      expect.arrayContaining([
        'Discontinued Discontinued only',
        'Type Raw materials',
        'Category Herbs',
        'Category Uncategorised',
      ]),
    );
  });

  // The type and the category in the reader's words (ADR-092), and the
  // product's and the variant's names in every language they have one in
  // (#306's 21).
  it('writes the type and the category in the reader’s words, and every language’s names', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const category = async (name: string, parentId?: string) =>
      body<{ category: { id: string } }>(
        await alpha.agent
          .post('/v1/products/categories')
          .send({ name, parentId })
          .expect(201),
      ).category.id;
    const adaptogens = await category('Adaptogens', await category('Herbs'));
    const created = body<{
      product: { id: string; variants: { id: string }[] };
    }>(
      await alpha.agent
        .post('/v1/products')
        .send({
          type: 'material',
          name: 'Ashwagandha',
          categoryId: adaptogens,
          variant: { sku: 'ASH-60', name: '60ct' },
        })
        .expect(201),
    ).product;
    // As an organization from before, its items named in no language yet,
    // so an English name is kept beside the own one (ADR-054, amended for
    // #531).
    await asOrganizationFromBefore(app, alpha.organizationId);
    await alpha.agent
      .put(`/v1/products/${created.id}/translations`)
      .send({
        translations: [
          { locale: 'en', name: 'Ashwagandha root' },
          { locale: 'zh-Hans', name: '南非醉茄' },
        ],
      })
      .expect(204);
    await alpha.agent
      .put(
        `/v1/products/${created.id}/variants/${created.variants[0].id}/translations`,
      )
      .send({ translations: [{ locale: 'zh-Hans', name: '60粒' }] })
      .expect(204);

    const [header, row] = linesOf(
      (
        await alpha.agent
          .get('/v1/products/export')
          .set('Accept-Language', 'zh-Hans')
          .expect(200)
      ).text,
    ).map((line) => line.split(','));
    expect(
      Object.fromEntries(header.map((name, at) => [name, row[at]])),
    ).toEqual(
      Object.fromEntries(
        (
          [
            ['exports.column.sku', 'ASH-60'],
            ['exports.column.item', 'Ashwagandha'],
            ['exports.column.variant', '60ct'],
            ['exports.column.type', said('zh-Hans', 'products.type.material')],
            ['exports.column.category', 'Herbs › Adaptogens'],
            ['exports.column.unit', 'each'],
            ['exports.column.tracksLots', 'false'],
            ['exports.column.discontinued', 'false'],
            ['exports.column.nameEnglish', 'Ashwagandha root'],
            ['exports.column.nameFrench', ''],
            ['exports.column.nameChinese', '南非醉茄'],
            ['exports.column.variantEnglish', ''],
            ['exports.column.variantFrench', ''],
            ['exports.column.variantChinese', '60粒'],
          ] as const
        ).map(([id, value]) => [said('zh-Hans', id), value]),
      ),
    );
  });

  // In the language the items are named in, an item's own name is its
  // name (ADR-054, amended for #531): a new organization's is English.
  it('writes the own names in the columns of the language the items are named in, the variants’ too', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const created = body<{ product: { id: string } }>(
      await alpha.agent
        .post('/v1/products')
        .send({
          type: 'good',
          name: 'Ashwagandha',
          variant: { sku: 'ASH-60', name: '60ct' },
        })
        .expect(201),
    ).product;
    await alpha.agent
      .post(`/v1/products/${created.id}/variants`)
      .send({ sku: 'ASH-120' })
      .expect(201);
    await alpha.agent
      .put(`/v1/products/${created.id}/translations`)
      .send({ translations: [{ locale: 'zh-Hans', name: '南非醉茄' }] })
      .expect(204);

    const [header, ...rows] = linesOf(
      (await alpha.agent.get('/v1/products/export').expect(200)).text,
    ).map((line) => line.split(','));
    const names = rows.map((row) =>
      Object.fromEntries(
        (
          [
            'exports.column.sku',
            'exports.column.nameEnglish',
            'exports.column.nameChinese',
            'exports.column.variantEnglish',
            'exports.column.variantChinese',
          ] as const
        ).map((id) => [id, row[header.indexOf(said('en', id))]]),
      ),
    );
    expect(names).toEqual([
      {
        'exports.column.sku': 'ASH-60',
        'exports.column.nameEnglish': 'Ashwagandha',
        'exports.column.nameChinese': '南非醉茄',
        'exports.column.variantEnglish': '60ct',
        'exports.column.variantChinese': '',
      },
      // A variant with no name of its own has none in any language.
      {
        'exports.column.sku': 'ASH-120',
        'exports.column.nameEnglish': 'Ashwagandha',
        'exports.column.nameChinese': '南非醉茄',
        'exports.column.variantEnglish': '',
        'exports.column.variantChinese': '',
      },
    ]);
  });

  // Past 50,000 rows the refusal names what narrows this list, which has
  // no dates (#306's 38).
  it('refuses past 50,000 rows, naming what narrows the list', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const created = body<{ product: { id: string } }>(
      await alpha.agent
        .post('/v1/products')
        .send({ type: 'good', name: 'Bulk', variant: { sku: 'BULK-0' } })
        .expect(201),
    ).product;
    await db.execute(sql`
      insert into product_variants (organization_id, product_id, sku)
      select ${alpha.organizationId}::uuid, ${created.id}::uuid, 'BULK-' || n
      from generate_series(1, 50000) n
    `);

    const res = await alpha.agent.get('/v1/products/export').expect(400);
    expect(body<{ message: string }>(res).message).toBe(
      'More than 50,000 rows match. Choose a type or a category, or search, and export again.',
    );
    await alpha.agent.get('/v1/products/export?type=material').expect(200);
  });

  // Node 26 can abort while Express measures a large string (#602): the
  // file leaves as bytes, and reads back whole past a megabyte.
  it('sends an export past a megabyte whole, its length and its mark', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const created = body<{ product: { id: string } }>(
      await alpha.agent
        .post('/v1/products')
        .send({
          type: 'good',
          name: '深海鱼油 Bulk',
          variant: { sku: 'BULK-0' },
        })
        .expect(201),
    ).product;
    await db.execute(sql`
      insert into product_variants (organization_id, product_id, sku)
      select ${alpha.organizationId}::uuid, ${created.id}::uuid, 'BULK-' || n
      from generate_series(1, 20000) n
    `);

    const res = await alpha.agent.get('/v1/products/export').expect(200);

    const length = Number(res.headers['content-length']);
    expect(length).toBeGreaterThan(1_000_000);
    expect(Buffer.byteLength(res.text)).toBe(length);
    expect(res.text.startsWith('\uFEFF')).toBe(true);
    const lines = linesOf(res.text);
    expect(lines).toHaveLength(20_002);
    expect(lines.slice(1).every((line) => line.includes('深海鱼油 Bulk'))).toBe(
      true,
    );
  });

  // History keeps the search and Retired, as the exports of Orders and
  // the others keep theirs, Retired only when on, since the export reads
  // no other value (S3a).
  it('writes the partners the list shows: its search and Retired, as History names them', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    await createPartner(alpha.agent, { name: 'Northside Pharmacy' });
    const mill = await createPartner(alpha.agent, { name: 'Old Mill Herbs' });
    await alpha.agent
      .patch(`/v1/partners/${mill}`)
      .send({ isActive: false })
      .expect(204);

    const names = async (query: string) =>
      linesOf(
        (await alpha.agent.get(`/v1/partners/export${query}`).expect(200)).text,
      )
        .slice(1)
        .map((line) => line.split(',')[0]);

    expect(await names('')).toEqual(['Northside Pharmacy', 'Old Mill Herbs']);
    expect(await names('?search=north')).toEqual(['Northside Pharmacy']);
    expect(await names('?retired=true')).toEqual(['Old Mill Herbs']);
    expect(await names('?retired=false')).toEqual([
      'Northside Pharmacy',
      'Old Mill Herbs',
    ]);

    const entries = await db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, alpha.organizationId),
          eq(auditLog.action, 'list.exported'),
        ),
      );
    const filters = entries.map(({ payload }) =>
      JSON.stringify((payload as { filters: object }).filters),
    );
    expect(filters.sort()).toEqual(
      ['{}', '{"search":"north"}', '{"retired":"true"}', '{}'].sort(),
    );
  });

  // ADR-026's amendment for #818 (R12): what each partner counts as, by
  // the rule the list's labels follow, in words; the list's Customers or
  // Suppliers followed, and its order, a search's closest first; History
  // keeps the filter beside the search (S3a).
  it('writes whether each partner counts as a customer and a supplier, and follows Customers or Suppliers', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { agent } = alpha;
    await createPartner(agent, {
      name: 'Northside Pharmacy',
      isCustomer: true,
    });
    const bought = await partner(agent, 'Pharma Supply');
    await createPartner(agent, { name: 'Pharmacie Saint-Laurent' });
    await order(agent, 'purchase', bought, await item(agent, 'FOCUS-60'), '1');

    const rows = async (query: string, language = 'en') =>
      linesOf(
        (
          await agent
            .get(`/v1/partners/export${query}`)
            .set('Accept-Language', language)
            .expect(200)
        ).text,
      ).map((line) => line.split(',').slice(0, 5));

    const yes = said('zh-Hans', 'exports.value.yes');
    const no = said('zh-Hans', 'exports.value.no');
    expect(await rows('', 'zh-Hans')).toEqual([
      [
        said('zh-Hans', 'exports.column.name'),
        said('zh-Hans', 'exports.column.code'),
        said('zh-Hans', 'exports.column.taxId'),
        said('zh-Hans', 'exports.column.customer'),
        said('zh-Hans', 'exports.column.supplier'),
      ],
      ['Northside Pharmacy', '', '', yes, no],
      ['Pharma Supply', '', '', no, yes],
      ['Pharmacie Saint-Laurent', '', '', no, no],
    ]);

    const names = async (query: string) =>
      (await rows(query)).slice(1).map(([name]) => name);
    expect(await names('?kind=customer')).toEqual(['Northside Pharmacy']);
    expect(await names('?kind=supplier')).toEqual(['Pharma Supply']);
    // The list's order with a search: the closest first, not by name.
    expect(await names('?search=pharma')).toEqual([
      'Pharma Supply',
      'Pharmacie Saint-Laurent',
      'Northside Pharmacy',
    ]);
    expect(await names('?search=pharma&kind=customer')).toEqual([
      'Northside Pharmacy',
    ]);
    await agent.get('/v1/partners/export?kind=both').expect(400);

    const entries = await db
      .select({ payload: auditLog.payload })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, alpha.organizationId),
          eq(auditLog.action, 'list.exported'),
        ),
      );
    // One entry for each file, by its filters and its search.
    const filters = entries.map(({ payload }) =>
      JSON.stringify((payload as { filters: object }).filters),
    );
    expect(filters.sort()).toEqual(
      [
        '{}',
        '{"kind":"customer"}',
        '{"kind":"supplier"}',
        '{"search":"pharma"}',
        '{"kind":"customer","search":"pharma"}',
      ].sort(),
    );
  });

  // ADR-093's R30 (77a, #473's 29): a quantity as data without its padding
  // zeros in every export, no grouping; money at its currency's places,
  // never fewer and never rounded (99a).
  it('writes every quantity without its padding zeros, 600, 12.5 and 0.0001, and money at its currency’s places', async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const { agent } = alpha;
    const shelf = await site(agent, 'SHELF');
    const supplier = await partner(agent, 'Harbour Supply');
    const priceList = async (name: string, currency: string) =>
      body<{ priceList: { id: string } }>(
        await agent
          .post('/v1/price-lists')
          .send({ name, direction: 'sale', currency })
          .expect(201),
      ).priceList.id;
    const wholesale = await priceList('Wholesale', 'CAD');
    const tokyo = await priceList('Tokyo', 'JPY');
    const figures = { BULK: '600', HALF: '12.5', DUST: '0.0001' };
    const prices = { BULK: '12.5', HALF: '0.0125', DUST: '7' };
    for (const [sku, quantity] of Object.entries(figures)) {
      const variantId = await item(agent, sku, true);
      await receive(agent, variantId, shelf, quantity, { code: `${sku}-1` });
      await order(agent, 'purchase', supplier, variantId, quantity);
      for (const [list, unitPrice] of [
        [wholesale, prices[sku as keyof typeof prices]],
        [tokyo, '1250'],
      ]) {
        await agent
          .put(`/v1/price-lists/${list}/items/${variantId}`)
          .send({ unitPrice })
          .expect(200);
      }
    }

    /** Each code's value in one column of an export, by its header. */
    const column = async (path: string, header: string, code = 'Code') => {
      const [names, ...rows] = linesOf(
        (await agent.get(path).expect(200)).text,
      ).map((line) => line.split(','));
      return Object.fromEntries(
        rows.map((row) => [
          row[names.indexOf(code)],
          row[names.indexOf(header)],
        ]),
      );
    };

    expect(await column('/v1/stock/by-code/export', 'On hand')).toEqual(
      figures,
    );
    expect(await column('/v1/stock/by-lot/export', 'Quantity')).toEqual(
      figures,
    );
    expect(await column('/v1/stock/movements/export', 'Change')).toEqual(
      figures,
    );
    expect(
      Object.values(
        await column('/v1/orders/export', 'Quantity ordered', 'Number'),
      ).sort(),
    ).toEqual(['0.0001', '12.5', '600']);
    expect(
      Object.values(
        await column(
          '/v1/orders/export',
          'Quantity received or shipped',
          'Number',
        ),
      ),
    ).toEqual(['0', '0', '0']);
    // Money at its currency's places, stored 12.5000, 0.0125, 7.0000 and
    // 1250.0000: cents for CAD, never fewer and never rounded; none for yen.
    expect(
      await column(`/v1/price-lists/${wholesale}/export`, 'Price'),
    ).toEqual({ BULK: '12.50', HALF: '0.0125', DUST: '7.00' });
    expect(await column(`/v1/price-lists/${tokyo}/export`, 'Price')).toEqual({
      BULK: '1250',
      HALF: '1250',
      DUST: '1250',
    });
  });

  it("writes one price list's items, and audits which list left", async () => {
    const alpha = await registerOrganization(app, 'alpha');
    const list = (
      await alpha.agent
        .post('/v1/price-lists')
        .send({ name: 'Wholesale', direction: 'sale', currency: 'CAD' })
        .expect(201)
    ).body as { priceList: { id: string } };

    const res = await alpha.agent
      .get(`/v1/price-lists/${list.priceList.id}/export`)
      .expect(200);
    expect(linesOf(res.text)[0]).toBe('Code,Item,Unit,Price,Currency');

    const [entry] = await db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, alpha.organizationId),
          eq(auditLog.action, 'list.exported'),
        ),
      );
    expect(entry).toMatchObject({
      resourceType: 'price_list',
      resourceId: list.priceList.id,
    });
  });

  it('writes the audit log, and its own export is an entry in it', async () => {
    const alpha = await registerOrganization(app, 'alpha');

    const res = await alpha.agent.get('/v1/audit/export').expect(200);
    expect(linesOf(res.text)[0].split(',')[0]).toBe('When');

    const entries = await db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.organizationId, alpha.organizationId),
          eq(auditLog.action, 'list.exported'),
        ),
      );
    expect(entries.map((entry) => entry.resourceType)).toEqual(['audit']);
  });

  it.each([
    ['/v1/invoices/export', 'Number'],
    ['/v1/credit-notes/export', 'Number'],
    ['/v1/stock/by-code/export', 'Code'],
    ['/v1/stock/by-lot/export', 'Code'],
    ['/v1/stock/movements/export', 'When (UTC time)'],
    ['/v1/stock/reorder-points/export', 'Code'],
    ['/v1/orders/export', 'Number'],
    ['/v1/products/export', 'Code'],
    ['/v1/partners/export', 'Name'],
    ['/v1/costs/valuation/export', 'Code'],
  ])('writes %s, a header alone when nothing matches', async (path, first) => {
    const alpha = await registerOrganization(app, 'alpha');

    const res = await alpha.agent.get(path).expect(200);
    const lines = linesOf(res.text);
    expect(lines).toHaveLength(1);
    expect(lines[0].split(',')[0]).toBe(first);
  });
});
