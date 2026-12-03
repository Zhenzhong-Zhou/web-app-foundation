import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq, inArray, notInArray, sql } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import { EXPORT_LIMIT } from '../../common/export';
import { type Locale, SUPPORTED_LOCALES } from '../../common/locales';
import { namePinyin, pinyinOf } from '../../common/pinyin';
import { searchTerms } from '../../common/search';
import {
  afterKeys,
  cursorOf,
  orderOf,
  readKeys,
} from '../../common/sorted-page';
import { AUDIT_ACTIONS } from '../../core/audit/audit-actions';
import { recordContext, recordPrevious } from '../../core/audit/audit-context';
import type { RequestContext } from '../../core/auth/request-context';
import { todayOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import {
  isForeignKeyViolation,
  isUniqueViolation,
} from '../../database/errors';
import {
  auditLog,
  boms,
  productCategories,
  products,
  productTranslations,
  type ProductType,
  productVariants,
  variantTranslations,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { languageName, t } from '../../i18n/translate';
import {
  factsReadOf,
  keepCodeFacts,
  lockCodes,
  lockEveryCode,
} from '../stock/code-facts';
import { namesIn, productNameOrder } from '../stock/item-name';
import { itemFigures, type ItemStockStatus } from '../stock/item-stock';
import {
  assertCategoryIn,
  categoryPaths,
  UNKNOWN_CATEGORY,
} from './category-tree';
import type { ProductChangeDto } from './dto/change-products.dto';
import type { CreateProductDto } from './dto/create-product.dto';
import { CreateVariantDto } from './dto/create-variant.dto';
import type { ExportProductsDto } from './dto/export-products.dto';
import type { ListProductsDto } from './dto/list-products.dto';
import type {
  MissingName,
  ProductChange,
  ProductDetail,
  ProductPage,
  ProductSummary,
  Variant,
  VariantOption,
} from './dto/product-response.dto';
import type {
  SetProductTranslationsDto,
  SetVariantTranslationsDto,
} from './dto/set-translations.dto';
import type { UpdateProductDto } from './dto/update-product.dto';
import { UpdateVariantDto } from './dto/update-variant.dto';
import {
  countedOf,
  countsOf,
  itemOrder,
  lowStockOf,
  matchedBy,
  shownOf,
  type TypeCount,
} from './item-list';
import { itemMatches, itemRank, itemSearch, withOf } from './item-search';
import type { ProductExportRow } from './product-exports';
import { coverOf, imagesOf, publicImages } from './product-images';
import {
  missingNames,
  type NameRules,
  nameRulesOf,
  namesByLanguage,
  productNameLanguageOf,
} from './product-name-language';

/**
 * A set of names in other languages as one line for the audit log:
 * "zh-Hans 专注胶囊 · fr-CA Capsules Focus", or "none" once cleared.
 */
function describeNames(translations: { locale: string; name: string }[]) {
  return translations.length > 0
    ? translations
        .map((translation) => `${translation.locale} ${translation.name}`)
        .join(' · ')
    : 'none';
}

/**
 * No name is kept in the language the items are named in, where an item's
 * own name is its name (ADR-054, amended for #531). Read under a shared
 * lock, so a names save waits for that language's choice under way, and is
 * refused in it once it is made.
 */
async function refuseItemsLanguage(
  tx: Transaction,
  organizationId: string,
  translations: { locale: Locale }[],
) {
  const language = await productNameLanguageOf(tx, organizationId, 'share');
  if (
    language &&
    translations.some((translation) => translation.locale === language)
  ) {
    throw new ConflictException(
      t(
        {
          id: 'products.nameInItemsLanguage',
          defaultMessage:
            'Items are named in {language}, so an item’s own name is its {language} name. Change it with Edit.',
        },
        { language: languageName(language) },
      ),
    );
  }
}

/**
 * The names documents will refuse to print without, for the item's detail
 * (#551's 65): the item's and each named variant's, by the rule issuing
 * refuses with, in every language a document may print in.
 */
function missingNamesOf(
  own: string,
  translations: { locale: Locale; name: string }[],
  variants: Variant[],
  rules: NameRules,
): MissingName[] {
  const kept = (names: { locale: Locale; name: string }[]) =>
    Object.fromEntries(names.map(({ locale, name }) => [locale, name]));

  return missingNames(
    [
      { variantId: null, sku: null, own, kept: kept(translations) },
      ...variants
        .filter((variant) => variant.name !== null)
        .map((variant) => ({
          variantId: variant.id,
          sku: variant.sku,
          own: variant.name,
          kept: kept(variant.translations ?? []),
        })),
    ],
    SUPPORTED_LOCALES,
    rules,
  ).map(({ name, locale }) => ({
    variantId: name.variantId,
    sku: name.sku,
    locale,
  }));
}

/**
 * Its category's key, refused when the category went between the check and
 * the write: deleted by someone else in that moment (ADR-092).
 */
const CATEGORY_KEY = 'products_category_id_product_categories_id_fk';

/** Items' list a page at a time unless asked for fewer (ADR-092). */
const ITEMS_PAGE_SIZE = 50;

/** A place on Items' list: the row, and its order's parts as text. */
type Place = {
  id: string;
  keys: string[];
};

/** A page of Items' list as one row: its places, and a first page's counts. */
type PageRow = {
  places: Place[];
  counts: TypeCount[] | null;
};

/** An item's variants and stock, as itemFigures gives them. */
type StockRow = {
  product_id: string;
  variants: number;
  unit: string | null;
  on_hand: string | null;
  not_usable: string | null;
  status: ItemStockStatus | null;
  status_codes: number | null;
};

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * A variant is visible only when both it and its product are active. Never
   * cascade the product's flag onto variants: deactivating would write false
   * to every one, and reactivating could not know which had been individually
   * discontinued first — that information is destroyed by the write.
   *
   * The cost is two booleans in a WHERE on a join already being made.
   *
   * With a search, the pickers' (ADR-056): only the items it finds, the
   * closest first, then by the name shown; without one, by SKU.
   *
   * Each says whether a recipe is promoted for it, so Plan a run lists
   * what can be made first (#783): found in the same statement by the
   * index that keeps one active recipe an output, ordered as it is, and
   * its status written as the index's own predicate, never a request for
   * each item.
   */
  listActiveVariants(
    locale: Locale,
    search?: string,
  ): Promise<VariantOption[]> {
    return this.tenantDb.transaction((tx, organizationId) => {
      // In the reader's language (ADR-056).
      const shown = namesIn(locale, organizationId);
      const terms = search ? searchTerms(search) : null;

      return tx
        .select({
          id: productVariants.id,
          productId: productVariants.productId,
          sku: productVariants.sku,
          variantName: shown.variantName,
          productName: shown.productName,
          type: products.type,
          unitOfMeasure: productVariants.unitOfMeasure,
          tracksLots: productVariants.tracksLots,
          hasActiveRecipe: sql<boolean>`exists (
            select 1 from ${boms}
            where ${boms.organizationId} = ${organizationId}
              and ${boms.outputVariantId} = ${productVariants.id}
              and ${boms.status} = 'active'
            limit 1
          )`,
        })
        .from(productVariants)
        .innerJoin(
          products,
          and(
            eq(products.id, productVariants.productId),
            eq(products.organizationId, organizationId),
          ),
        )
        .where(
          and(
            eq(productVariants.organizationId, organizationId),
            eq(products.isActive, true),
            eq(productVariants.isActive, true),
            terms ? itemMatches(terms, organizationId) : undefined,
          ),
        )
        .orderBy(
          ...(terms
            ? [
                itemRank(terms, locale, organizationId),
                productNameOrder(locale, organizationId),
              ]
            : []),
          asc(productVariants.sku),
        );
    });
  }

  /**
   * Items' list (ADR-092): a page of fifty unless asked, narrowed by its
   * type, its category with every category under it, or Uncategorised, and
   * its search, discontinued items hidden unless asked, the low alone when
   * asked (ADR-093); sorted by item-list's key, the cursor after the last
   * row's. Each row named for the reader, with its first code, its
   * category's path, and its stock from its codes' figures, read for the
   * page's items alone; the counts with the first page.
   *
   * With a search, only the items it finds through any of their variants,
   * as an item is found everywhere (item-search), each ranked by its
   * closest variant before the sort, as the lookup ranks (ADR-056, amended).
   */
  list(query: ListProductsDto, locale: Locale): Promise<ProductPage> {
    const limit = query.limit ?? ITEMS_PAGE_SIZE;
    const terms = query.search ? searchTerms(query.search) : null;

    return this.tenantDb.transaction(async (tx, organizationId) => {
      const today = await todayOf(tx, organizationId);
      const search = itemSearch(terms, locale, organizationId);
      const { parts, order, joins } = itemOrder(
        query,
        locale,
        organizationId,
        search,
      );
      const matched = matchedBy(query, search, organizationId);
      // The items low or out, worked out once, for the filter and the
      // first page's count; neither on a later page without the filter.
      // From the kept facts while they are read, else the statement of
      // before (ADR-095, factsRead; E15), asked only where it is needed.
      const lowRead = query.low === 'true' || !query.cursor;
      const low = lowStockOf(
        organizationId,
        today,
        lowRead && (await factsReadOf(tx, organizationId, today)),
      );
      const after = query.cursor
        ? afterKeys(parts, readKeys(query.cursor, order, parts))
        : undefined;
      const shown = and(
        eq(products.organizationId, organizationId),
        matched,
        shownOf(query, low.among),
        after,
      );
      const placed = sql`page as (
        select ${products.id} as id,
          array[${sql.join(
            parts.map((part) => sql`(${part.value})::text`),
            sql`, `,
          )}] as keys
        from ${products}
        ${joins}
        where ${shown}
        order by ${sql.join(orderOf(parts), sql`, `)}
        limit ${limit + 1}
      )`;

      // The page's places, by the order's parts; each row's parts as text
      // for the cursor, worked out after the LIMIT for the page alone. One
      // row whatever the page holds: its places, aggregated straight from
      // the page in its order, and a first page's counts, in the same
      // statement, so a search's matching items are worked out once for
      // both (#547).
      const {
        rows: [{ places, counts }],
      } = await tx.execute<PageRow>(sql`
        ${withOf(search?.cte, lowRead ? low.cte : undefined, placed)}
        select (select coalesce(json_agg(page), '[]'::json) from page)
            as places,
          ${
            query.cursor
              ? sql`null`
              : sql`(${countedOf(organizationId, query, matched, low.among)})`
          } as counts
      `);

      const page = places.slice(0, limit);
      const last = page.at(-1);
      return {
        entries: await this.rowsOf(
          tx,
          organizationId,
          today,
          locale,
          page.map((place) => place.id),
        ),
        nextCursor:
          places.length > limit && last ? cursorOf(order, last.keys) : null,
        counts: counts ? countsOf(counts, query) : null,
      };
    });
  }

  /**
   * The rows for the page's items, in the page's order: each named for
   * the reader, its first code, its category's path, and its variants'
   * stock from their figures (itemFigures), read for these items alone.
   */
  private async rowsOf(
    tx: Transaction,
    organizationId: string,
    today: string,
    locale: Locale,
    ids: string[],
  ): Promise<ProductSummary[]> {
    if (ids.length === 0) return [];

    const org = sql`${organizationId}::uuid`;
    const items = sql`(${sql.join(
      ids.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})`;

    const details = await tx
      .select({
        id: products.id,
        type: products.type,
        displayName: namesIn(locale, organizationId).productName,
        // Its codes in their order, a number by its value: FOC-30 before
        // FOC-120.
        sku: sql<string>`(
          select pv.sku from product_variants pv
          where pv.organization_id = ${org}
            and pv.product_id = products.id
          order by pv.sku collate numeric_order, pv.id
          limit 1
        )`,
        categoryId: products.categoryId,
        path: sql<string[] | null>`(
          select cp.names from ${categoryPaths(organizationId)} cp
          where cp.id = products.category_id
        )`,
        coverFileId: coverOf(),
        isActive: products.isActive,
        createdAt: products.createdAt,
        updatedAt: products.updatedAt,
      })
      .from(products)
      .where(
        and(
          eq(products.organizationId, organizationId),
          inArray(products.id, ids),
        ),
      );

    const { rows: stock } = await tx.execute<StockRow>(
      itemFigures(organizationId, today, items),
    );

    const byId = new Map(details.map((row) => [row.id, row]));
    const stockOf = new Map(stock.map((row) => [row.product_id, row]));

    return ids.map((id) => {
      const row = byId.get(id)!;
      const held = stockOf.get(id)!;
      return {
        id,
        type: row.type as ProductType,
        displayName: row.displayName,
        sku: row.sku,
        variantCount: held.variants,
        category:
          row.categoryId && row.path
            ? { id: row.categoryId, path: row.path }
            : null,
        coverFileId: row.coverFileId,
        isActive: row.isActive,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        onHand: held.on_hand,
        notUsable: held.not_usable,
        unitOfMeasure: held.unit,
        stockStatus: held.status,
        stockStatusCodes: held.status_codes,
      };
    });
  }

  /**
   * The catalogue as a spreadsheet (ADR-057): a row per variant, with its
   * product, of the items the list shows (ADR-092), by its own filters and
   * in its order, each with every variant, by code. Names are the base
   * ones, with the product's and the variant's in each language they have;
   * in the language the items are named in, that is the own name (ADR-054,
   * amended for #531). One query, at most EXPORT_LIMIT + 1 rows, for
   * withinLimit to judge.
   */
  exportRows(
    query: ExportProductsDto,
    locale: Locale,
  ): Promise<ProductExportRow[]> {
    const terms = query.search ? searchTerms(query.search) : null;

    return this.tenantDb.transaction(async (tx, organizationId) => {
      const org = sql`${organizationId}::uuid`;
      const search = itemSearch(terms, locale, organizationId);
      const { parts, joins } = itemOrder(query, locale, organizationId, search);
      const today =
        query.low === 'true' ? await todayOf(tx, organizationId) : undefined;
      const low = today
        ? lowStockOf(
            organizationId,
            today,
            await factsReadOf(tx, organizationId, today),
          )
        : undefined;

      // A search's matching items worked out once, for the match and the
      // order alike (#547).
      const { rows } = await tx.execute<{
        id: string;
        sku: string;
        product_name: string;
        variant_name: string | null;
        type: ProductType;
        category: string[] | null;
        unit_of_measure: string;
        tracks_lots: boolean;
        discontinued: boolean;
        product_names: Record<string, string> | null;
        variant_names: Record<string, string> | null;
      }>(sql`
        ${withOf(search?.cte, low?.cte)}
        select pv.id, pv.sku, ${products.name} as product_name,
          pv.name as variant_name, ${products.type} as type,
          shelf.names as category, pv.unit_of_measure, pv.tracks_lots,
          not (${products.isActive} and pv.is_active) as discontinued,
          (
            select jsonb_object_agg(pt.locale, pt.name)
            from product_translations pt
            where pt.organization_id = ${org}
              and pt.product_id = ${products.id}
          ) as product_names,
          (
            select jsonb_object_agg(vt.locale, vt.name)
            from variant_translations vt
            where vt.organization_id = ${org} and vt.variant_id = pv.id
          ) as variant_names
        from ${products}
        ${joins}
        join product_variants pv
          on pv.product_id = ${products.id} and pv.organization_id = ${org}
        left join ${categoryPaths(organizationId)} shelf
          on shelf.id = ${products.categoryId}
        where ${and(
          eq(products.organizationId, organizationId),
          matchedBy(query, search, organizationId),
          shownOf(query, low?.among),
        )}
        order by ${sql.join(orderOf(parts), sql`, `)},
          pv.sku collate numeric_order, pv.id
        limit ${EXPORT_LIMIT + 1}
      `);

      const { productNameLanguage } = await nameRulesOf(tx, organizationId);

      return rows.map((row) => ({
        id: row.id,
        sku: row.sku,
        productName: row.product_name,
        variantName: row.variant_name,
        type: row.type,
        category: row.category,
        unitOfMeasure: row.unit_of_measure,
        tracksLots: row.tracks_lots,
        discontinued: row.discontinued,
        productNames: namesByLanguage(
          row.product_names,
          row.product_name,
          productNameLanguage,
        ),
        variantNames: namesByLanguage(
          row.variant_names,
          row.variant_name,
          productNameLanguage,
        ),
      }));
    });
  }

  /**
   * `name` is the base name, which the edit forms fill from and send back;
   * `displayName` is the one the reader sees, the product's and each
   * variant's (ADR-056).
   */
  async findById(productId: string, locale: Locale): Promise<ProductDetail> {
    const [product] = await this.tenantDb.select(
      products,
      eq(products.id, productId),
    );

    if (!product)
      throw new NotFoundException(
        t({ id: 'products.suchProduct', defaultMessage: 'No such item' }),
      );

    // Its variants with the names shown, its gallery, the cover first
    // (ADR-062), and how documents count its names.
    const { variants, images, rules } = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const shown = namesIn(locale, organizationId);

        return {
          variants: await tx
            .select({
              variant: productVariants,
              productName: shown.productName,
              variantName: shown.variantName,
            })
            .from(productVariants)
            .innerJoin(
              products,
              and(
                eq(products.id, productVariants.productId),
                eq(products.organizationId, organizationId),
              ),
            )
            .where(
              and(
                eq(productVariants.organizationId, organizationId),
                eq(productVariants.productId, productId),
              ),
            )
            .orderBy(asc(productVariants.id)),
          images: await imagesOf(tx, organizationId, productId),
          rules: await nameRulesOf(tx, organizationId),
        };
      },
    );

    // Its names in other languages, and each variant's (ADR-054).
    const [translations, variantNames] = await Promise.all([
      this.tenantDb.select(
        productTranslations,
        eq(productTranslations.productId, productId),
        { orderBy: asc(productTranslations.locale) },
      ),
      this.tenantDb.select(
        variantTranslations,
        inArray(
          variantTranslations.variantId,
          variants.map(({ variant }) => variant.id),
        ),
        { orderBy: asc(variantTranslations.locale) },
      ),
    ]);

    const detailVariants = variants.map(({ variant, variantName }) => ({
      ...variantOf(variant),
      displayName: variantName,
      translations: variantNames
        .filter((row) => row.variantId === variant.id)
        .map(({ locale, name }) => ({ locale, name })),
    }));

    return {
      id: product.id,
      type: product.type,
      name: product.name,
      // Every product has a variant (ADR-023), and each row names it alike.
      displayName: variants[0].productName,
      description: product.description,
      isActive: product.isActive,
      categoryId: product.categoryId,
      images: publicImages(images),
      translations: translations.map(({ locale, name, description }) => ({
        locale,
        name,
        description,
      })),
      variants: detailVariants,
      missingNames: missingNamesOf(
        product.name,
        translations,
        detailVariants,
        rules,
      ),
    };
  }

  /**
   * Creates the product and its first variant together. ADR-023 requires every
   * product to have at least one, and a transaction is what makes that an
   * invariant rather than a convention — a failure after the product insert
   * would otherwise leave a row nothing can be counted against.
   */
  async create(input: CreateProductDto) {
    try {
      return await this.tenantDb.transaction(async (tx, organizationId) => {
        if (input.categoryId) {
          await assertCategoryIn(
            tx,
            organizationId,
            input.categoryId,
            UNKNOWN_CATEGORY,
          );
        }

        const [product] = await tx
          .insert(products)
          .values({
            organizationId,
            type: input.type,
            name: input.name,
            namePinyin: namePinyin(input.name),
            description: input.description,
            categoryId: input.categoryId ?? null,
          })
          .returning();

        const [variant] = await tx
          .insert(productVariants)
          .values({
            // Denormalised, and set from tenant context rather than from the
            // product row: the two must agree, and this is the only writer.
            organizationId,
            productId: product.id,
            ...input.variant,
            namePinyin: namePinyin(input.variant.name),
          })
          .returning();
        // A new code's kept facts, every one empty (ADR-095).
        await lockCodes(tx, organizationId, [variant.id]);
        await keepCodeFacts(tx, organizationId, [variant.id]);

        this.logger.log(
          `Product ${product.id} created with variant ${variant.sku}`,
        );
        return { ...product, variants: [variant] };
      });
    } catch (error) {
      if (isForeignKeyViolation(error, CATEGORY_KEY)) {
        throw new BadRequestException(UNKNOWN_CATEGORY);
      }
      if (isUniqueViolation(error)) {
        // The only unique constraint on either table. Naming the SKU tells the
        // caller whether they meant the existing item or have a collision in
        // their own numbering — "already exists" makes them go hunting.
        throw await this.codeInUse(input.variant.sku);
      }
      throw error;
    }
  }

  /**
   * One transaction (ADR-095): an item's type to or from equipment changes
   * what of every code waits for a cost, a wide write that takes the
   * organization's lock alone, exclusive (S10a); Discontinue changes its
   * codes' status, under their locks. Either before any row is locked, and
   * the codes' kept facts last.
   *
   * The lock is chosen from what was sent, before the item is read, so a
   * second edit sent at once decides from what the first committed: one
   * from an older screen, making the item active again, then sees the
   * change and keeps the facts (review 18). Locking the item's row first
   * instead would deadlock with changeMany, which takes the organization
   * lock and then the items' rows.
   */
  async update(productId: string, input: UpdateProductDto) {
    try {
      await this.tenantDb.transaction(async (tx, organizationId) => {
        const codes =
          input.type !== undefined || input.isActive !== undefined
            ? (
                await tx
                  .select({ id: productVariants.id })
                  .from(productVariants)
                  .where(
                    and(
                      eq(productVariants.organizationId, organizationId),
                      eq(productVariants.productId, productId),
                    ),
                  )
              ).map((variant) => variant.id)
            : [];
        if (input.type !== undefined) await lockEveryCode(tx, organizationId);
        else if (input.isActive !== undefined)
          await lockCodes(tx, organizationId, codes);

        const [existing] = await tx
          .select()
          .from(products)
          .where(
            and(
              eq(products.organizationId, organizationId),
              eq(products.id, productId),
            ),
          );

        if (!existing)
          throw new NotFoundException(
            t({ id: 'products.suchProduct', defaultMessage: 'No such item' }),
          );

        const retyped =
          input.type !== undefined && input.type !== existing.type;
        const turns =
          input.isActive !== undefined && input.isActive !== existing.isActive;

        if (
          input.categoryId !== undefined &&
          input.categoryId !== existing.categoryId
        ) {
          if (input.categoryId) {
            await assertCategoryIn(
              tx,
              organizationId,
              input.categoryId,
              UNKNOWN_CATEGORY,
            );
          }
          // From and to, by name (ADR-076). Only when it moves: a previous
          // equal to the new would mark the whole save unchanged, a rename
          // sent beside it included, and write no entry.
          recordPrevious({ categoryId: existing.categoryId });
        }
        // Its type and Discontinue, from and to, likewise only when they
        // change (ADR-092): the item moves tab, or leaves the list.
        if (retyped) recordPrevious({ type: existing.type });
        if (turns) recordPrevious({ isActive: existing.isActive });

        await tx
          .update(products)
          .set({ ...input, ...pinyinOf(input.name) })
          .where(
            and(
              eq(products.organizationId, organizationId),
              eq(products.id, productId),
            ),
          );
        if (retyped || turns) await keepCodeFacts(tx, organizationId, codes);
      });
    } catch (error) {
      if (isForeignKeyViolation(error, CATEGORY_KEY)) {
        throw new BadRequestException(UNKNOWN_CATEGORY);
      }
      throw error;
    }

    this.logger.log(`Product ${productId} updated`);
  }

  /**
   * A code already in use, refused naming the item that has it, by its
   * base name as every refusal names an item, and asking for another
   * (#306's 35); its id beside, for the form to open it (ADR-092). The
   * code is unique in the organization alone (ADR-023).
   */
  private async codeInUse(sku: string | undefined) {
    const [holder] = sku
      ? await this.tenantDb.transaction((tx, organizationId) =>
          tx
            .select({ id: products.id, name: products.name })
            .from(productVariants)
            .innerJoin(
              products,
              and(
                eq(products.id, productVariants.productId),
                eq(products.organizationId, organizationId),
              ),
            )
            .where(
              and(
                eq(productVariants.organizationId, organizationId),
                eq(productVariants.sku, sku),
              ),
            ),
        )
      : [];

    return new ConflictException(
      holder
        ? withCode(
            t(
              {
                id: 'products.codeInUse',
                defaultMessage:
                  'Code {sku} is already used by {item}. Choose another code.',
              },
              { sku: sku ?? '', item: holder.name },
            ),
            ERROR_CODES.codeInUse,
            { productId: holder.id },
          )
        : t(
            {
              id: 'products.codeTaken',
              defaultMessage:
                'Code {sku} is already used by another item. Choose another code.',
            },
            { sku: sku ?? '' },
          ),
    );
  }

  /**
   * Several items changed at once (ADR-092), each to its own category or
   * in use or not, in one transaction: every item and every category named
   * is this organization's, or nothing changes (ADR-003). Each item that
   * changed is recorded in History, as its own Save would record it, in
   * the same transaction. The answer is each item's values before, in the
   * order sent, which Undo sends back.
   */
  async changeMany(
    changes: ProductChangeDto[],
    actor: RequestContext,
  ): Promise<ProductChange[]> {
    try {
      return await this.tenantDb.transaction(async (tx, organizationId) => {
        /**
         * In use or not changes the status of every code of up to 500 items
         * (ADR-095): a wide write, the organization's lock alone, exclusive,
         * before the items are locked, and every code's kept facts in one
         * statement last (S10a). A category changes none.
         */
        const turning = changes.some((change) => change.isActive !== undefined);
        if (turning) await lockEveryCode(tx, organizationId);

        const ids = changes.map((change) => change.id);
        const rows = await tx
          .select({
            id: products.id,
            name: products.name,
            categoryId: products.categoryId,
            isActive: products.isActive,
          })
          .from(products)
          .where(
            and(
              eq(products.organizationId, organizationId),
              inArray(products.id, ids),
            ),
          )
          .for('update');
        if (rows.length !== ids.length) {
          throw new BadRequestException(
            t({
              id: 'products.changeUnknownItem',
              defaultMessage:
                'One of these items was not found. Refresh the list, and try again.',
            }),
          );
        }
        const row = new Map(rows.map((each) => [each.id, each]));

        // Every category named, sent or left, for the check and History.
        const named = new Set(
          changes.flatMap((change) =>
            [change.categoryId, row.get(change.id)!.categoryId].filter(
              (id): id is string => Boolean(id),
            ),
          ),
        );
        const categories =
          named.size > 0
            ? await tx
                .select({
                  id: productCategories.id,
                  name: productCategories.name,
                })
                .from(productCategories)
                .where(
                  and(
                    eq(productCategories.organizationId, organizationId),
                    inArray(productCategories.id, [...named]),
                  ),
                )
            : [];
        const categoryName = new Map(
          categories.map((category) => [category.id, category.name]),
        );
        if (
          changes.some(
            (change) =>
              change.categoryId && !categoryName.has(change.categoryId),
          )
        ) {
          throw new BadRequestException(UNKNOWN_CATEGORY);
        }
        // A category as History names it (ADR-076): its id and its name.
        const reference = (id: string | null) =>
          id ? { id, label: categoryName.get(id) ?? null } : null;

        const moved = changes.flatMap((change) => {
          const before = row.get(change.id)!;
          const moves =
            change.categoryId !== undefined &&
            change.categoryId !== before.categoryId;
          const turns =
            change.isActive !== undefined &&
            change.isActive !== before.isActive;
          return moves || turns ? [{ change, before, moves, turns }] : [];
        });

        if (moved.length > 0) {
          await tx.execute(sql`
            update ${products} set
              category_id = case when v.moves then v.category_id
                else ${products.categoryId} end,
              is_active = coalesce(v.is_active, ${products.isActive})
            from (values ${sql.join(
              moved.map(
                ({ change, moves, turns }) =>
                  sql`(${change.id}::uuid, ${moves}::boolean,
                    ${moves ? (change.categoryId ?? null) : null}::uuid,
                    ${turns ? change.isActive! : null}::boolean)`,
              ),
              sql`, `,
            )}) as v(id, moves, category_id, is_active)
            where ${products.organizationId} = ${organizationId}::uuid
              and ${products.id} = v.id
          `);

          await tx.insert(auditLog).values(
            moved.map(({ change, before, moves, turns }) => ({
              organizationId,
              actorId: actor.userId,
              action: AUDIT_ACTIONS.PRODUCT_UPDATED,
              resourceType: 'product',
              resourceId: change.id,
              resourceLabel: before.name,
              payload: {
                ...(moves
                  ? {
                      categoryId: {
                        from: reference(before.categoryId),
                        to: reference(change.categoryId ?? null),
                      },
                    }
                  : {}),
                ...(turns
                  ? {
                      isActive: { from: before.isActive, to: change.isActive },
                    }
                  : {}),
              },
              ip: actor.ip,
              userAgent: actor.userAgent,
            })),
          );
        }

        const turned = moved
          .filter(({ turns }) => turns)
          .map(({ change }) => change.id);
        if (turned.length > 0) {
          const codes = await tx
            .select({ id: productVariants.id })
            .from(productVariants)
            .where(
              and(
                eq(productVariants.organizationId, organizationId),
                inArray(productVariants.productId, turned),
              ),
            );
          await keepCodeFacts(
            tx,
            organizationId,
            codes.map((code) => code.id),
          );
        }

        this.logger.log(`${moved.length} of ${changes.length} items changed`);
        return changes.map((change) => {
          const before = row.get(change.id)!;
          return {
            id: change.id,
            ...(change.categoryId !== undefined
              ? { categoryId: before.categoryId }
              : {}),
            ...(change.isActive !== undefined
              ? { isActive: before.isActive }
              : {}),
          };
        });
      });
    } catch (error) {
      // A category deleted by someone else in the moment between.
      if (isForeignKeyViolation(error, CATEGORY_KEY)) {
        throw new BadRequestException(UNKNOWN_CATEGORY);
      }
      throw error;
    }
  }

  /**
   * Adds a variant to an existing product. The ordinary case ADR-023 exists
   * for: a supplement sold in 60ct gains a 120ct, and both are the same
   * product with different physical facts.
   */
  async addVariant(productId: string, input: CreateVariantDto) {
    // Scoped, so a product in another organization is simply not found.
    const [product] = await this.tenantDb.select(
      products,
      eq(products.id, productId),
    );

    if (!product)
      throw new NotFoundException(
        t({ id: 'products.suchProduct', defaultMessage: 'No such item' }),
      );

    try {
      // One transaction, the new code's kept facts with it (ADR-095).
      const variant = await this.tenantDb.transaction(
        async (tx, organizationId) => {
          const [added] = await tx
            .insert(productVariants)
            .values({
              organizationId,
              productId,
              ...input,
              namePinyin: namePinyin(input.name),
            })
            .returning();
          await lockCodes(tx, organizationId, [added.id]);
          await keepCodeFacts(tx, organizationId, [added.id]);

          return added;
        },
      );

      this.logger.log(`Variant ${variant.sku} added to product ${productId}`);
      return variant;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw await this.codeInUse(input.sku);
      }
      throw error;
    }
  }

  /**
   * Renaming a SKU is allowed and audited. The audit row names who and when,
   * not what from — ADR-018 keeps payloads out — which is acceptable while
   * renames are rare and is recorded as a limitation in ADR-023.
   */
  async updateVariant(
    productId: string,
    variantId: string,
    input: UpdateVariantDto,
  ) {
    try {
      /**
       * One transaction (ADR-095): in use or not is the code's status, so
       * with it asked, the code's lock first and its kept facts last. A
       * code's name, SKU and the rest change none.
       */
      await this.tenantDb.transaction(async (tx, organizationId) => {
        const turns = input.isActive !== undefined;
        if (turns) await lockCodes(tx, organizationId, [variantId]);

        // Both ids checked, and the variant must belong to this product:
        // without the second condition a caller could edit any variant in
        // their organization through any product's URL.
        const here = and(
          eq(productVariants.organizationId, organizationId),
          eq(productVariants.id, variantId),
          eq(productVariants.productId, productId),
        );
        const [variant] = await tx.select().from(productVariants).where(here);

        if (!variant)
          throw new NotFoundException(
            t({
              id: 'products.suchVariant',
              defaultMessage: 'No such variant',
            }),
          );

        await tx
          .update(productVariants)
          .set({ ...input, ...pinyinOf(input.name) })
          .where(here);
        if (turns) await keepCodeFacts(tx, organizationId, [variantId]);

        recordPrevious({ sku: variant.sku });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw await this.codeInUse(input.sku);
      }
      throw error;
    }

    this.logger.log(`Variant ${variantId} updated`);
  }

  /**
   * Replaces a product's names in other languages with the set sent
   * (ADR-054): a language sent is written, one left out is removed. Upserted
   * rather than deleted and reinserted, so an unchanged name keeps its row
   * and its updated_at.
   */
  async setTranslations(productId: string, input: SetProductTranslationsDto) {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      const [product] = await tx
        .select({ id: products.id })
        .from(products)
        .where(
          and(
            eq(products.organizationId, organizationId),
            eq(products.id, productId),
          ),
        );

      if (!product)
        throw new NotFoundException(
          t({ id: 'products.suchProduct', defaultMessage: 'No such item' }),
        );

      await refuseItemsLanguage(tx, organizationId, input.translations);
      recordContext({ names: describeNames(input.translations) });

      const kept = input.translations.map((translation) => translation.locale);

      await tx
        .delete(productTranslations)
        .where(
          and(
            eq(productTranslations.organizationId, organizationId),
            eq(productTranslations.productId, productId),
            kept.length > 0
              ? notInArray(productTranslations.locale, kept)
              : undefined,
          ),
        );

      if (input.translations.length === 0) return;

      await tx
        .insert(productTranslations)
        .values(
          input.translations.map((translation) => ({
            organizationId,
            productId,
            locale: translation.locale,
            name: translation.name,
            namePinyin: namePinyin(translation.name),
            // Empty means none, which the column holds as null.
            description: translation.description || null,
          })),
        )
        .onConflictDoUpdate({
          target: [productTranslations.productId, productTranslations.locale],
          set: {
            name: sql`excluded.name`,
            namePinyin: sql`excluded.name_pinyin`,
            description: sql`excluded.description`,
          },
          // Plain SQL, so the table each column belongs to is written here.
          setWhere: sql`(product_translations.name, product_translations.description)
            is distinct from (excluded.name, excluded.description)`,
        });
    });

    this.logger.log(`Product ${productId} translations set`);
  }

  /** A variant's names in other languages, as setTranslations. */
  async setVariantTranslations(
    productId: string,
    variantId: string,
    input: SetVariantTranslationsDto,
  ) {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      // The variant must belong to this product, as updateVariant requires.
      const [variant] = await tx
        .select({ id: productVariants.id, sku: productVariants.sku })
        .from(productVariants)
        .where(
          and(
            eq(productVariants.organizationId, organizationId),
            eq(productVariants.id, variantId),
            eq(productVariants.productId, productId),
          ),
        );

      if (!variant)
        throw new NotFoundException(
          t({ id: 'products.suchVariant', defaultMessage: 'No such variant' }),
        );

      await refuseItemsLanguage(tx, organizationId, input.translations);
      recordContext({
        sku: variant.sku,
        names: describeNames(input.translations),
      });

      const kept = input.translations.map((translation) => translation.locale);

      await tx
        .delete(variantTranslations)
        .where(
          and(
            eq(variantTranslations.organizationId, organizationId),
            eq(variantTranslations.variantId, variantId),
            kept.length > 0
              ? notInArray(variantTranslations.locale, kept)
              : undefined,
          ),
        );

      if (input.translations.length === 0) return;

      await tx
        .insert(variantTranslations)
        .values(
          input.translations.map((translation) => ({
            organizationId,
            variantId,
            locale: translation.locale,
            name: translation.name,
            namePinyin: namePinyin(translation.name),
          })),
        )
        .onConflictDoUpdate({
          target: [variantTranslations.variantId, variantTranslations.locale],
          set: {
            name: sql`excluded.name`,
            namePinyin: sql`excluded.name_pinyin`,
          },
          setWhere: sql`variant_translations.name is distinct from excluded.name`,
        });
    });

    this.logger.log(`Variant ${variantId} translations set`);
  }
}

/**
 * A variant as the API returns it (ADR-068): not the organization or the
 * product it belongs to, the pinyin kept for search, or the case
 * dimensions no screen reads yet.
 */
function variantOf(
  row: Omit<Variant, 'displayName'>,
): Omit<Variant, 'displayName'> {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    unitOfMeasure: row.unitOfMeasure,
    isActive: row.isActive,
    tracksLots: row.tracksLots,
    weightGrams: row.weightGrams,
    lengthMm: row.lengthMm,
    widthMm: row.widthMm,
    heightMm: row.heightMm,
    caseQuantity: row.caseQuantity,
  };
}
