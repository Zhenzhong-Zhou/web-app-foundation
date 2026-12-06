import { and, asc, eq, type SQL, sql } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import type { Transaction } from '../../database/database.module';
import {
  products,
  productVariants,
  returnAuthorizationLines,
} from '../../database/schema';
import { itemName, namesIn } from '../stock/item-name';

/**
 * What came back against one RMA line, named by `line` in plain SQL: the
 * `return` movements of returns naming its RMA, for the line's variant, an
 * order having one line per variant (ADR-027). The one rule a line's
 * Received and the RMA's goods both read (#671's 4).
 */
function receivedOn(organizationId: string, line: SQL): SQL {
  return sql`coalesce((
    select sum(sm.quantity)
    from stock_movements sm
    join order_returns r on r.id = sm.reference_id
    where sm.organization_id = ${organizationId}::uuid
      and sm.reason = 'return'
      and sm.reference_type = 'order_return'
      and r.return_authorization_id = ${line}.return_authorization_id
      and sm.variant_id = ${line}.variant_id
  ), 0)`;
}

/** An RMA's goods summed, as `goodsOf` sends them. */
export interface RmaQuantities {
  unit: string;
  expected: string;
  back: string;
  toCome: string;
}

/**
 * An RMA's goods as one figure each, for the order's Returns tab and the
 * RMA's own page (#671's 4 and 5): authorized, back, and still to come,
 * summed over its lines when every line counts in one unit (ADR-055), and
 * null when the units differ or nothing comes back. `allBack` says every
 * line is back in full, for the message after the last box (#671's 7);
 * false while anything is to come, and where nothing comes back.
 *
 * The outer row is `return_authorizations`, named in plain SQL as the
 * lines' query names its own, and summed here (ADR-025). One subquery
 * gives both, its lines and their Received read once for each RMA: a
 * column each read them twice, 51 RMAs a page. `goodsFields` spreads it
 * into the row.
 */
export function goodsOf(organizationId: string) {
  const lines = sql`(
    select ral.quantity, ral.variant_id,
      ${receivedOn(organizationId, sql.raw('ral'))} as received
    from return_authorization_lines ral
    where ral.organization_id = ${organizationId}::uuid
      and ral.return_authorization_id = return_authorizations.id
  )`;

  return {
    goods: sql<RmaGoods>`(
      select json_build_object(
        'quantities', case
          when return_authorizations.expects_goods
            and count(distinct pv.unit_of_measure) = 1
          then json_build_object(
            'unit', min(pv.unit_of_measure),
            'expected', sum(l.quantity)::numeric(18, 4)::text,
            'back', sum(l.received)::numeric(18, 4)::text,
            'toCome', sum(greatest(l.quantity - l.received, 0))
              ::numeric(18, 4)::text
          )
        end,
        'allBack', return_authorizations.expects_goods
          and coalesce(bool_and(l.received >= l.quantity), true)
      )
      from ${lines} l
      join product_variants pv on pv.id = l.variant_id
    )`,
  };
}

/** An RMA's goods as goodsOf reads them, in one column. */
export interface RmaGoods {
  quantities: RmaQuantities | null;
  allBack: boolean;
}

/** A row read with goodsOf, its goods as the API's two fields. */
export function goodsFields<Row extends { goods: RmaGoods }>({
  goods,
  ...row
}: Row): Omit<Row, 'goods'> & RmaGoods {
  return { ...row, quantities: goods.quantities, allBack: goods.allBack };
}

/**
 * Per line: its item's name, authorized, received against this RMA, and
 * credited against it. Received is `receivedOn`'s. Summed in SQL and
 * returned as numeric text (ADR-025).
 *
 * The name is in the reader's language, else the base name (#296; ADR-056,
 * amended), as an order's lines name it; the base name where no reader
 * asks, as a receipt's check does.
 */
export async function linesWithProgress(
  tx: Transaction,
  organizationId: string,
  returnAuthorizationId: string,
  locale: Locale | null = null,
) {
  const shown = namesIn(locale, organizationId);
  const rows = await tx
    .select({
      id: returnAuthorizationLines.id,
      orderLineId: returnAuthorizationLines.orderLineId,
      variantId: returnAuthorizationLines.variantId,
      sku: returnAuthorizationLines.sku,
      productName: shown.productName,
      variantName: shown.variantName,
      quantity: returnAuthorizationLines.quantity,
      resolution: returnAuthorizationLines.resolution,
      /**
       * The outer row is named in plain SQL, not through Drizzle: in a
       * query with no joins Drizzle writes a column without its table, and
       * inside a subquery a bare "id" or "variant_id" binds to the
       * subquery's own tables instead of this row.
       */
      quantityReceived: sql<string>`${receivedOn(
        organizationId,
        sql.raw('return_authorization_lines'),
      )}::numeric(18, 4)::text`,
      quantityCredited: sql<string>`coalesce((
        select sum(cnl.quantity)
        from credit_note_lines cnl
        where cnl.organization_id = ${organizationId}::uuid
          and cnl.return_authorization_line_id = return_authorization_lines.id
      ), 0)::numeric(18, 4)::text`,
    })
    .from(returnAuthorizationLines)
    .innerJoin(
      productVariants,
      and(
        eq(productVariants.id, returnAuthorizationLines.variantId),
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
        eq(returnAuthorizationLines.organizationId, organizationId),
        eq(
          returnAuthorizationLines.returnAuthorizationId,
          returnAuthorizationId,
        ),
      ),
    )
    .orderBy(asc(returnAuthorizationLines.sku));

  return rows.map(({ productName, variantName, ...line }) => ({
    ...line,
    description: itemName(productName, variantName),
  }));
}
