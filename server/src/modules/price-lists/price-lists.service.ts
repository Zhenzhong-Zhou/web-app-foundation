import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import { recordContext, recordPrevious } from '../../core/audit/audit-context';
import { PriceListChecks } from '../../core/organizations/price-list-checks';
import { isUniqueViolation } from '../../database/errors';
import {
  priceListItems,
  priceLists,
  products,
  productVariants,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { itemName, namesIn } from '../stock/item-name';
import type { Tx } from '../stock/stock.service';
import type { CreatePriceListDto } from './dto/create-price-list.dto';
import type { ListPriceListsDto } from './dto/list-price-lists.dto';
import type { PriceList, PriceListDetail } from './dto/price-list-response.dto';
import type { SetPriceListItemDto } from './dto/set-price-list-item.dto';
import type { UpdatePriceListDto } from './dto/update-price-list.dto';
import { assertListAssignable } from './list-price';

/**
 * Price lists and their items (ADR-049). Nothing here touches an order: a
 * list is read when a line is added, from the orders module, and never again.
 */
@Injectable()
export class PriceListsService implements OnModuleInit {
  private readonly logger = new Logger(PriceListsService.name);

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly priceListChecks: PriceListChecks,
  ) {}

  /** The organization's default sale list is checked here too (#730). */
  onModuleInit(): void {
    this.priceListChecks.register(assertListAssignable);
  }

  /** Every list, with how many items each prices, for the list page. */
  list(query: ListPriceListsDto): Promise<PriceList[]> {
    return this.tenantDb.transaction((tx, organizationId) =>
      tx
        .select({
          id: priceLists.id,
          name: priceLists.name,
          direction: priceLists.direction,
          currency: priceLists.currency,
          isActive: priceLists.isActive,
          itemCount: sql<number>`(
            select count(*)::int
            from price_list_items i
            where i.price_list_id = price_lists.id
          )`,
        })
        .from(priceLists)
        .where(
          and(
            eq(priceLists.organizationId, organizationId),
            query.direction
              ? eq(priceLists.direction, query.direction)
              : undefined,
          ),
        )
        .orderBy(asc(priceLists.name)),
    );
  }

  /**
   * One list and every item on it, ordered by SKU, named in the locale
   * given: the reader's on its page, null for its CSV, which keeps the base
   * names (ADR-056).
   */
  findById(
    priceListId: string,
    locale: Locale | null,
  ): Promise<PriceListDetail> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const list = await this.load(tx, organizationId, priceListId);
      const shown = namesIn(locale, organizationId);

      const items = await tx
        .select({
          variantId: priceListItems.variantId,
          sku: productVariants.sku,
          productName: shown.productName,
          variantName: shown.variantName,
          unitOfMeasure: productVariants.unitOfMeasure,
          unitPrice: priceListItems.unitPrice,
          updatedAt: priceListItems.updatedAt,
        })
        .from(priceListItems)
        .innerJoin(
          productVariants,
          and(
            eq(productVariants.id, priceListItems.variantId),
            eq(productVariants.organizationId, organizationId),
          ),
        )
        .innerJoin(
          products,
          and(
            eq(products.id, productVariants.productId),
            eq(products.organizationId, organizationId),
          ),
        )
        .where(
          and(
            eq(priceListItems.organizationId, organizationId),
            eq(priceListItems.priceListId, priceListId),
          ),
        )
        .orderBy(asc(productVariants.sku));

      // The list's own fields (ADR-068), not its row.
      return {
        id: list.id,
        name: list.name,
        direction: list.direction,
        currency: list.currency,
        isActive: list.isActive,
        items: items.map(({ productName, variantName, ...item }) => ({
          ...item,
          description: itemName(productName, variantName),
        })),
      };
    });
  }

  async create(input: CreatePriceListDto) {
    try {
      const list = await this.tenantDb.transaction(
        async (tx, organizationId) => {
          const [row] = await tx
            .insert(priceLists)
            .values({
              organizationId,
              name: input.name,
              direction: input.direction,
              currency: input.currency,
            })
            .returning();

          return row;
        },
      );

      this.logger.log(`Price list ${list.id} created`);
      return list;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          t(
            {
              id: 'priceLists.priceListCalledName',
              defaultMessage: 'A price list called {name} already exists',
            },
            { name: input.name },
          ),
        );
      }
      throw error;
    }
  }

  async update(priceListId: string, input: UpdatePriceListDto) {
    try {
      await this.tenantDb.transaction(async (tx, organizationId) => {
        const list = await this.load(tx, organizationId, priceListId);

        recordPrevious({ name: list.name, isActive: list.isActive });

        await tx
          .update(priceLists)
          .set(input)
          .where(eq(priceLists.id, priceListId));
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException(
          t(
            {
              id: 'priceLists.priceListCalledName',
              defaultMessage: 'A price list called {name} already exists',
            },
            { name: input.name },
          ),
        );
      }
      throw error;
    }

    this.logger.log(`Price list ${priceListId} updated`);
  }

  /**
   * Sets one item's price, adding it to the list or replacing what is there.
   * A PUT: the item is the identity, so setting it twice corrects it. Orders
   * already priced from the list keep what they were given (ADR-049).
   */
  setItem(priceListId: string, variantId: string, input: SetPriceListItemDto) {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      await this.load(tx, organizationId, priceListId);

      const [variant] = await tx
        .select({ id: productVariants.id })
        .from(productVariants)
        .where(
          and(
            eq(productVariants.id, variantId),
            eq(productVariants.organizationId, organizationId),
          ),
        );

      // In the path, so a variant that is not this organization's is not
      // found, as any other path id is.
      if (!variant)
        throw new NotFoundException(
          t({ id: 'priceLists.suchItem', defaultMessage: 'No such item' }),
        );

      const [existing] = await tx
        .select({ unitPrice: priceListItems.unitPrice })
        .from(priceListItems)
        .where(
          and(
            eq(priceListItems.priceListId, priceListId),
            eq(priceListItems.variantId, variantId),
          ),
        );

      recordPrevious({ unitPrice: existing?.unitPrice ?? null });
      // Which item, for the audit row: the path names it, the body only a
      // price, and the row's record is the list (ADR-076).
      recordContext({ variantId });

      const [item] = await tx
        .insert(priceListItems)
        .values({
          organizationId,
          priceListId,
          variantId,
          unitPrice: input.unitPrice,
        })
        .onConflictDoUpdate({
          target: [priceListItems.priceListId, priceListItems.variantId],
          set: { unitPrice: input.unitPrice },
        })
        .returning();

      this.logger.log(
        `Price list ${priceListId}: ${variantId} at ${item.unitPrice}`,
      );

      return item;
    });
  }

  /** Takes an item off the list. Lines already priced from it are untouched. */
  removeItem(priceListId: string, variantId: string) {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      await this.load(tx, organizationId, priceListId);

      const [removed] = await tx
        .delete(priceListItems)
        .where(
          and(
            eq(priceListItems.organizationId, organizationId),
            eq(priceListItems.priceListId, priceListId),
            eq(priceListItems.variantId, variantId),
          ),
        )
        .returning({ unitPrice: priceListItems.unitPrice });

      if (!removed)
        throw new NotFoundException(
          t({
            id: 'priceLists.itemList',
            defaultMessage: 'That item is not on the list',
          }),
        );

      // What it was, so the log says what went: the route names no
      // fields, so a previous value alone would be dropped (#339).
      recordContext({ variantId, unitPrice: removed.unitPrice });

      this.logger.log(`Price list ${priceListId}: ${variantId} removed`);
    });
  }

  private async load(tx: Tx, organizationId: string, priceListId: string) {
    const [list] = await tx
      .select()
      .from(priceLists)
      .where(
        and(
          eq(priceLists.id, priceListId),
          eq(priceLists.organizationId, organizationId),
        ),
      );

    if (!list)
      throw new NotFoundException(
        t({
          id: 'priceLists.suchPriceList',
          defaultMessage: 'No such price list',
        }),
      );
    return list;
  }
}
