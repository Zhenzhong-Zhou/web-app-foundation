import { BadRequestException, ConflictException } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';

import { readableQuantity } from '../../common/readable-quantity';
import type { Transaction } from '../../database/database.module';
import type {
  orders,
  SupplierReturnAnswer,
  SupplierReturnReason,
} from '../../database/schema';
import { t } from '../../i18n/translate';
import { assertPriceAndCurrency } from '../orders/order-line-pricing';
import type { SupplierReturnLineDto } from './dto/raise-supplier-return.dto';

/** A line as it is to be kept, every limit checked. */
export interface CheckedLine {
  variantId: string;
  orderLineId: string | null;
  sku: string;
  quantity: string;
  reason: SupplierReturnReason;
  answerWanted: SupplierReturnAnswer;
  unitPrice: string | null;
  currency: string | null;
  lots: { lotId: string; quantity: string }[];
}

type Order = typeof orders.$inferSelect;

/** Where a return's lines come from, and the return they replace, if any. */
export type ReturnSource =
  { kind: 'purchase'; order: Order; except: string | null } | { kind: 'stock' };

const uuid = (id: string) => sql`${id}::uuid`;

/**
 * What returns not cancelled hold of a purchase line, shipped back or not,
 * the return being changed left out (R2): a scalar, `numeric(18, 4)`. The
 * one piece raising's limit and the raise dialog's figures read.
 */
export function heldOnLine(
  org: SQL,
  orderLineId: SQL,
  except: SQL = sql`null::uuid`,
): SQL {
  return sql`(
    select coalesce(sum(srl.quantity), 0)::numeric(18, 4)
    from supplier_return_lines srl
    join supplier_returns sr
      on sr.id = srl.supplier_return_id
      and sr.organization_id = srl.organization_id
    where srl.organization_id = ${org}
      and srl.order_line_id = ${orderLineId}
      and sr.status <> 'cancelled'
      and sr.id is distinct from ${except}
  )`;
}

/** How much of a lot came on a purchase, by its receipts: a scalar. */
export function cameOfLot(
  org: SQL,
  orderId: SQL,
  variantId: SQL,
  lotId: SQL,
): SQL {
  return sql`(
    select coalesce(sum(m.quantity), 0)::numeric(18, 4)
    from stock_movements m
    where m.organization_id = ${org}
      and m.reference_type = 'purchase_order'
      and m.reference_id = ${orderId}
      and m.reason = 'receipt'
      and m.variant_id = ${variantId}
      and m.lot_id = ${lotId}
  )`;
}

/**
 * What returns not cancelled hold of a lot on a purchase line, shipped
 * back or not, the return being changed left out: a scalar. What came on
 * it less this is what of the lot can still go.
 */
export function heldOfLot(
  org: SQL,
  lotId: SQL,
  orderLineId: SQL,
  except: SQL = sql`null::uuid`,
): SQL {
  return sql`(
    select coalesce(sum(lot.quantity), 0)::numeric(18, 4)
    from supplier_return_lots lot
    join supplier_return_lines srl
      on srl.id = lot.supplier_return_line_id
      and srl.organization_id = lot.organization_id
    join supplier_returns sr
      on sr.id = srl.supplier_return_id
      and sr.organization_id = srl.organization_id
    where lot.organization_id = ${org}
      and lot.lot_id = ${lotId}
      and srl.order_line_id = ${orderLineId}
      and sr.status <> 'cancelled'
      and sr.id is distinct from ${except}
  )`;
}

/**
 * A purchase that goods may go back against (ADR-098, R1): a purchase, not
 * a sale (400), confirmed or closed, never a draft or a cancelled one,
 * which received nothing (409). The status is said, never a raw word.
 */
export function assertReturnablePurchase(order: Order): void {
  if (order.direction !== 'purchase') {
    throw new BadRequestException(
      t(
        {
          id: 'supplierReturns.notAPurchase',
          defaultMessage:
            '{number} is a sale. Goods go back to a supplier only from a purchase.',
        },
        { number: order.number },
      ),
    );
  }

  if (order.status !== 'confirmed' && order.status !== 'fulfilled') {
    throw new ConflictException(
      t(
        {
          id: 'supplierReturns.purchaseStatus',
          defaultMessage:
            '{number} is {status, select, draft {a draft} other {cancelled}}, so nothing on it was received to send back.',
        },
        { number: order.number, status: order.status },
      ),
    );
  }
}

/**
 * Every line held to its limits (ADR-098, R2), before anything is written.
 *
 * Refusals in order (conventions.md): a line's shape, an item named twice,
 * an item or a lot that is not this organization's (400); then, from a
 * purchase, an item it does not hold, more than can still go, and a lot it
 * did not receive (409); with no purchase, more than is on hand (409).
 * Each says how much may still go back, quantities as the page writes
 * them. A line's quantity is its lots' sum, added in SQL (ADR-025).
 */
export async function checkedLines(
  tx: Transaction,
  organizationId: string,
  lines: SupplierReturnLineDto[],
  source: ReturnSource,
): Promise<CheckedLine[]> {
  const items = await itemsOf(tx, organizationId, lines);

  const seen = new Set<string>();
  for (const line of lines) {
    const item = items.get(line.variantId);
    if (!item) {
      throw new BadRequestException(
        t({ id: 'supplierReturns.suchItem', defaultMessage: 'No such item' }),
      );
    }
    if (seen.has(line.variantId)) {
      throw new BadRequestException(
        t(
          {
            id: 'supplierReturns.itemTwice',
            defaultMessage:
              '{sku} is on this return twice. Put it on one line.',
          },
          { sku: item.sku },
        ),
      );
    }
    seen.add(line.variantId);

    if (item.tracksLots && (!line.lots || line.quantity !== undefined)) {
      throw new BadRequestException(
        t(
          {
            id: 'supplierReturns.lotsNeeded',
            defaultMessage:
              '{sku} is tracked by lot. Say how much of each lot goes back.',
          },
          { sku: item.sku },
        ),
      );
    }
    if (!item.tracksLots && (line.lots || line.quantity === undefined)) {
      throw new BadRequestException(
        t(
          {
            id: 'supplierReturns.noLots',
            defaultMessage: '{sku} has no lots. Say how much of it goes back.',
          },
          { sku: item.sku },
        ),
      );
    }

    if (source.kind === 'purchase') {
      if (line.unitPrice !== undefined || line.currency !== undefined) {
        throw new BadRequestException(
          t(
            {
              id: 'supplierReturns.purchasePriced',
              defaultMessage:
                'A line from a purchase is priced as it was bought. Send no price for {sku}.',
            },
            { sku: item.sku },
          ),
        );
      }
    } else {
      assertPriceAndCurrency(line);
    }
  }

  const lots = lines.flatMap((line) =>
    (line.lots ?? []).map((lot) => ({ ...lot, variantId: line.variantId })),
  );
  const lotsNamed = await lotsOf(tx, organizationId, lots);
  const lotSeen = new Set<string>();
  for (const lot of lots) {
    const named = lotsNamed.get(lot.lotId);
    const sku = items.get(lot.variantId)!.sku;
    if (!named || named.variantId !== lot.variantId) {
      throw new BadRequestException(
        t(
          {
            id: 'supplierReturns.suchLot',
            defaultMessage: 'No such lot of {sku}',
          },
          { sku },
        ),
      );
    }
    if (lotSeen.has(lot.lotId)) {
      throw new BadRequestException(
        t(
          {
            id: 'supplierReturns.lotTwice',
            defaultMessage:
              'Lot {lot} is on this return twice. Put it on one line.',
          },
          { lot: named.code },
        ),
      );
    }
    lotSeen.add(lot.lotId);
  }

  const totals = await totalsOf(tx, lines);

  const checked: CheckedLine[] = lines.map((line) => ({
    variantId: line.variantId,
    orderLineId: null,
    sku: items.get(line.variantId)!.sku,
    quantity: totals.get(line.variantId)!,
    reason: line.reason,
    answerWanted: line.answerWanted,
    unitPrice: line.unitPrice ?? null,
    currency: line.unitPrice !== undefined ? (line.currency ?? null) : null,
    lots: line.lots ?? [],
  }));

  if (source.kind === 'purchase') {
    await withinPurchase(tx, organizationId, checked, source);
  } else {
    await withinStock(tx, organizationId, checked, lotsNamed);
  }

  return checked;
}

/** Each item named, by id: its code as it is now, and whether it has lots. */
async function itemsOf(
  tx: Transaction,
  organizationId: string,
  lines: SupplierReturnLineDto[],
) {
  const ids = [...new Set(lines.map((line) => line.variantId))];
  const { rows } = await tx.execute<{
    id: string;
    sku: string;
    tracks_lots: boolean;
  }>(sql`
    select pv.id, pv.sku, pv.tracks_lots
    from product_variants pv
    where pv.organization_id = ${uuid(organizationId)}
      and pv.id in (${sql.join(ids.map(uuid), sql`, `)})
  `);
  return new Map(
    rows.map((row) => [row.id, { sku: row.sku, tracksLots: row.tracks_lots }]),
  );
}

/** Each lot named, by id: its item and its code. */
async function lotsOf(
  tx: Transaction,
  organizationId: string,
  lots: { lotId: string }[],
) {
  if (!lots.length)
    return new Map<string, { variantId: string; code: string }>();
  const { rows } = await tx.execute<{
    id: string;
    variant_id: string;
    code: string;
  }>(sql`
    select l.id, l.variant_id, l.code
    from lots l
    where l.organization_id = ${uuid(organizationId)}
      and l.id in (${sql.join(
        lots.map((lot) => uuid(lot.lotId)),
        sql`, `,
      )})
  `);
  return new Map(
    rows.map((row) => [row.id, { variantId: row.variant_id, code: row.code }]),
  );
}

/** Each line's quantity: as sent, or its lots' sum, worked out in SQL. */
async function totalsOf(tx: Transaction, lines: SupplierReturnLineDto[]) {
  const parts = lines.flatMap((line) =>
    line.lots
      ? line.lots.map((lot) => ({ id: line.variantId, quantity: lot.quantity }))
      : [{ id: line.variantId, quantity: line.quantity! }],
  );
  const { rows } = await tx.execute<{ id: string; quantity: string }>(sql`
    select r.id::text as id, sum(r.quantity)::numeric(18, 4)::text as quantity
    from (values ${sql.join(
      parts.map((part) => sql`(${uuid(part.id)}, ${part.quantity}::numeric)`),
      sql`, `,
    )}) as r(id, quantity)
    group by r.id
  `);
  return new Map(rows.map((row) => [row.id, row.quantity]));
}

/**
 * On a purchase (R2): each item one of its lines, received less what
 * returns not cancelled already hold, shipped or not, leaving out the
 * return being changed; and each lot one it received, no more of it than
 * came on it less what those returns hold of it. Each line takes its
 * purchase line, its price and its currency as bought.
 */
async function withinPurchase(
  tx: Transaction,
  organizationId: string,
  lines: CheckedLine[],
  source: Extract<ReturnSource, { kind: 'purchase' }>,
): Promise<void> {
  const org = uuid(organizationId);
  const order = source.order;
  const except = source.except ? uuid(source.except) : sql`null::uuid`;

  const { rows } = await tx.execute<{
    variant_id: string;
    order_line_id: string | null;
    received: string | null;
    on_returns: string | null;
    left: string | null;
    over: boolean | null;
    unit_price: string | null;
    currency: string | null;
  }>(sql`
    select r.variant_id::text as variant_id,
      ol.id as order_line_id,
      ol.quantity_fulfilled::text as received,
      held.quantity::text as on_returns,
      greatest(ol.quantity_fulfilled - held.quantity, 0)::numeric(18, 4)::text
        as "left",
      r.quantity > ol.quantity_fulfilled - held.quantity as over,
      ol.unit_price::text as unit_price,
      ol.currency
    from (values ${sql.join(
      lines.map(
        (line) => sql`(${uuid(line.variantId)}, ${line.quantity}::numeric)`,
      ),
      sql`, `,
    )}) as r(variant_id, quantity)
    left join order_lines ol
      on ol.organization_id = ${org}
      and ol.order_id = ${uuid(order.id)}
      and ol.variant_id = r.variant_id
    left join lateral (
      select ${heldOnLine(org, sql`ol.id`, except)} as quantity
    ) held on true
  `);
  const found = new Map(rows.map((row) => [row.variant_id, row]));

  for (const line of lines) {
    const row = found.get(line.variantId)!;
    if (!row.order_line_id || row.received === null) {
      throw new ConflictException(
        t(
          {
            id: 'supplierReturns.notOnPurchase',
            defaultMessage:
              '{sku} is not on {order}. Choose an item this purchase received, or raise a return with no purchase order.',
          },
          { sku: line.sku, order: order.number },
        ),
      );
    }
    if (row.over) {
      throw new ConflictException(
        t(
          {
            id: 'supplierReturns.moreThanCanGo',
            defaultMessage:
              '{left, select, 0 {No more of {sku} can go back on {order}.} other {Only {left} more of {sku} can go back on {order}.}} {received} {received, select, 1 {was} other {were}} received and {onReturns} {onReturns, select, 1 {is} other {are}} already on returns.',
          },
          {
            sku: line.sku,
            order: order.number,
            left: readableQuantity(row.left!),
            received: readableQuantity(row.received),
            onReturns: readableQuantity(row.on_returns!),
          },
        ),
      );
    }
    line.orderLineId = row.order_line_id;
    line.unitPrice = row.unit_price;
    line.currency = row.unit_price === null ? null : row.currency;
  }

  const lots = lines.flatMap((line) =>
    line.lots.map((lot) => ({
      ...lot,
      variantId: line.variantId,
      orderLineId: line.orderLineId!,
    })),
  );
  if (!lots.length) return;

  const received = await tx.execute<{
    lot_id: string;
    code: string;
    came: string;
    on_returns: string;
    left: string;
    never_came: boolean;
    over: boolean;
  }>(sql`
    select r.lot_id::text as lot_id, l.code,
      came.quantity::text as came,
      came.quantity = 0 as never_came,
      held.quantity::text as on_returns,
      greatest(came.quantity - held.quantity, 0)::numeric(18, 4)::text
        as "left",
      r.quantity > came.quantity - held.quantity as over
    from (values ${sql.join(
      lots.map(
        (lot) =>
          sql`(${uuid(lot.lotId)}, ${uuid(lot.variantId)}, ${uuid(lot.orderLineId)}, ${lot.quantity}::numeric)`,
      ),
      sql`, `,
    )}) as r(lot_id, variant_id, order_line_id, quantity)
    join lots l on l.id = r.lot_id and l.organization_id = ${org}
    cross join lateral (
      select ${cameOfLot(org, uuid(order.id), sql`r.variant_id`, sql`r.lot_id`)}
        as quantity
    ) came
    cross join lateral (
      select ${heldOfLot(org, sql`r.lot_id`, sql`r.order_line_id`, except)}
        as quantity
    ) held
  `);

  for (const row of received.rows) {
    if (row.never_came) {
      throw new ConflictException(
        t(
          {
            id: 'supplierReturns.lotNotOnPurchase',
            defaultMessage:
              'Lot {lot} did not come on {order}. Choose a lot this purchase received, or raise a return with no purchase order.',
          },
          { lot: row.code, order: order.number },
        ),
      );
    }
    if (row.over) {
      throw new ConflictException(
        t(
          {
            id: 'supplierReturns.moreOfLotThanCame',
            defaultMessage:
              '{left, select, 0 {No more of lot {lot} can go back on {order}.} other {Only {left} more of lot {lot} can go back on {order}.}} {came} came on it and {onReturns} {onReturns, select, 1 {is} other {are}} already on returns.',
          },
          {
            lot: row.code,
            order: order.number,
            left: readableQuantity(row.left),
            came: readableQuantity(row.came),
            onReturns: readableQuantity(row.on_returns),
          },
        ),
      );
    }
  }
}

/**
 * With no purchase (2b): no more than is on hand, of an item without lots
 * at every place, of each lot at every place. Usable or not: an expired
 * lot and stock set apart go back too (R3).
 */
async function withinStock(
  tx: Transaction,
  organizationId: string,
  lines: CheckedLine[],
  lotsNamed: Map<string, { variantId: string; code: string }>,
): Promise<void> {
  const org = uuid(organizationId);
  const wanted = lines.flatMap(
    (
      line,
    ): {
      variantId: string;
      lotId: string | null;
      quantity: string;
      sku: string;
    }[] =>
      line.lots.length
        ? line.lots.map((lot) => ({
            variantId: line.variantId,
            lotId: lot.lotId,
            quantity: lot.quantity,
            sku: line.sku,
          }))
        : [
            {
              variantId: line.variantId,
              lotId: null,
              quantity: line.quantity,
              sku: line.sku,
            },
          ],
  );

  const { rows } = await tx.execute<{
    variant_id: string;
    lot_id: string | null;
    on_hand: string;
  }>(sql`
    select r.variant_id::text as variant_id, r.lot_id::text as lot_id,
      here.quantity::text as on_hand
    from (values ${sql.join(
      wanted.map(
        (part) =>
          sql`(${uuid(part.variantId)}, ${part.lotId ? uuid(part.lotId) : sql`null::uuid`}, ${part.quantity}::numeric)`,
      ),
      sql`, `,
    )}) as r(variant_id, lot_id, quantity)
    cross join lateral (
      select coalesce(sum(sl.quantity), 0)::numeric(18, 4) as quantity
      from stock_levels sl
      where sl.organization_id = ${org}
        and sl.variant_id = r.variant_id
        and sl.lot_id is not distinct from r.lot_id
    ) here
    where r.quantity > here.quantity
  `);

  const [short] = rows;
  if (!short) return;

  const onHand = readableQuantity(short.on_hand);
  const part = wanted.find(
    (each) =>
      each.variantId === short.variant_id && each.lotId === short.lot_id,
  )!;
  throw new ConflictException(
    short.lot_id
      ? t(
          {
            id: 'supplierReturns.moreOfLotThanOnHand',
            defaultMessage:
              '{onHand, select, 0 {None of lot {lot} is on hand, so none of it can go back.} other {Only {onHand} of lot {lot} {onHand, select, 1 {is} other {are}} on hand, so no more can go back.}}',
          },
          { lot: lotsNamed.get(short.lot_id)!.code, onHand },
        )
      : t(
          {
            id: 'supplierReturns.moreThanOnHand',
            defaultMessage:
              '{onHand, select, 0 {None of {sku} is on hand, so none of it can go back.} other {Only {onHand} of {sku} {onHand, select, 1 {is} other {are}} on hand, so no more can go back.}}',
          },
          { sku: part.sku, onHand },
        ),
  );
}
