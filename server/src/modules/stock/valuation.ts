import { type SQL, sql } from 'drizzle-orm';

import type {
  LotChangeDetail,
  ReceiptDetail,
} from '../../common/movement-reasons';
import { todayOf } from '../../core/organizations/time-zone';
import type { stockMovements } from '../../database/schema';
import { openNeedsCost } from '../costs/open-needs-cost';
import { baseCurrency, rateOnOrBefore } from './rates';
import type { Tx } from './stock.service';

type Movement = typeof stockMovements.$inferSelect;

/** What a row in brings back, as shippedAt reads it. */
type Returning = Pick<
  Movement,
  | 'id'
  | 'variantId'
  | 'lotId'
  | 'quantity'
  | 'referenceType'
  | 'referenceId'
  | 'reversesMovementId'
>;

/** A movement's id after every other: uuidv7's last. */
const AFTER_EVERY = 'ffffffff-ffff-7fff-bfff-ffffffffffff';

/** What a receipt against a priced purchase line paid per unit (ADR-035). */
export interface PurchaseCost {
  unitPrice: string;
  currency: string;
}

/** What one movement is worth, before its direction is applied. */
interface Valued {
  /** Positive, in the base currency. */
  value: string;
  unitPrice: string | null;
  currency: string | null;
  exchangeRate: string | null;
  needsCost: boolean;
  /**
   * The pool whose average valued a return with no shipped cost (#661),
   * the row's mark (AT_POOL_AVERAGE); unset for every other.
   */
  averageOf?: string;
  /**
   * What a row in brings back of the cost late values put to `issued` for
   * the stock it reverses (shippedAt), already in `value`; unset for every
   * other row.
   */
  issuedBack?: IssuedBack[];
}

/**
 * The part of one late value's `issued` that stock coming back brings back
 * with it (ADR-098, R4; #693): no longer gone, so held again.
 */
interface IssuedBack {
  /** The late value's own row in the pool, which the row taking it back names. */
  arrivingId: string;
  /** That pool's lot, where its `issued` was recorded. */
  lotId: string | null;
  /** Signed as the late value was: a cost corrected down brings back less. */
  value: string;
}

/**
 * The reference a return's value row carries when its pool's average
 * valued it, for want of a cost it shipped at (ADR-048 amended, #661): the
 * row says where its value came from, and Set cost may correct it.
 */
export const AT_POOL_AVERAGE = 'valuation_pool';

function unvalued(cost: PurchaseCost | null): Valued {
  return {
    value: '0',
    unitPrice: cost?.unitPrice ?? null,
    currency: cost?.currency ?? null,
    exchangeRate: null,
    needsCost: true,
  };
}

function derived(value: string): Valued {
  return {
    value,
    unitPrice: null,
    currency: null,
    exchangeRate: null,
    needsCost: false,
  };
}

/**
 * Values one movement and applies it to its pool (ADR-048), inside the
 * movement's own transaction.
 *
 * Called by `StockService.recordWithin` and nothing else, so every movement
 * is valued by the one write path the ledger already has (ADR-023).
 *
 * The pool is locked first, as `stock_levels` is: an outbound reads the
 * pool's average, and two outbounds reading it together would each take
 * value from a balance the other had already spent. Arithmetic stays in
 * Postgres (ADR-025).
 *
 * Returns whether the movement waits for a cost, as its value row says,
 * so the write can say so (ADR-093, 90a).
 */
export async function valueMovement(
  tx: Tx,
  organizationId: string,
  movement: Movement,
  cost: PurchaseCost | null,
): Promise<boolean> {
  const inbound = movement.fromLocationId === null;
  const outbound = movement.toLocationId === null;

  // The lot change that starts a code's lot tracking carries no value of
  // its own: its value went into the lot with the pool and its rows,
  // relabelled in the same transaction (ADR-094; LotTrackingService.start).
  // Any other lot change carries its share from one pool into the other.
  if (movement.reason === 'lot_change') {
    if (movement.reasonDetail === ('lots_started' satisfies LotChangeDetail)) {
      return false;
    }
    return valueLotChange(tx, organizationId, movement);
  }

  // A transfer. The pool is not per location, so nothing about its value
  // changed.
  if (!inbound && !outbound) return false;

  if (cost && movement.reason !== 'receipt') {
    throw new Error(`A ${movement.reason} carries no purchase cost`);
  }

  const poolId = await lockPool(
    tx,
    organizationId,
    movement.variantId,
    movement.lotId,
  );

  const valued = outbound
    ? await takeFromPool(tx, poolId, movement.quantity)
    : await valueInbound(tx, organizationId, poolId, movement, cost);

  const sign = outbound ? -1 : 1;

  await tx.execute(sql`
    update valuation_pools
    set quantity = quantity + ${sign}::integer * ${movement.quantity}::numeric,
        value = value + ${sign}::integer * ${valued.value}::numeric
    where id = ${poolId}::uuid
  `);

  await tx.execute(sql`
    insert into stock_valuations
      (organization_id, variant_id, lot_id, kind, movement_id, quantity, value,
       unit_price, currency, exchange_rate, needs_cost, reference_type,
       reference_id, actor_id)
    values (
      ${organizationId}::uuid, ${movement.variantId}::uuid,
      ${movement.lotId}::uuid, 'movement', ${movement.id}::uuid,
      ${sign}::integer * ${movement.quantity}::numeric,
      ${sign}::integer * ${valued.value}::numeric,
      ${valued.unitPrice}::numeric, ${valued.currency},
      ${valued.exchangeRate}::numeric, ${valued.needsCost},
      ${valued.averageOf ? AT_POOL_AVERAGE : null},
      ${valued.averageOf ?? null}::uuid,
      ${movement.actorId}::uuid
    )
  `);

  // What came back of a late value's `issued` is no longer gone: a row
  // against it for each, naming the late value's row, never the stock it
  // corrected, whose own corrections add up to what it cost (correctCost).
  if (valued.issuedBack?.length) {
    await tx.execute(sql`
      insert into stock_valuations
        (organization_id, variant_id, lot_id, kind, quantity, value,
         reference_type, reference_id, actor_id)
      values ${sql.join(
        valued.issuedBack.map(
          (back) => sql`(
            ${organizationId}::uuid, ${movement.variantId}::uuid,
            ${back.lotId}::uuid, 'issued', 0, -${back.value}::numeric,
            'stock_valuation', ${back.arrivingId}::uuid,
            ${movement.actorId}::uuid
          )`,
        ),
        sql`, `,
      )}
    `);
  }

  return valued.needsCost;
}

/**
 * The order every write that holds more than one of a code's pools takes
 * them in: the pool with no lot first, then by the lot's id. A move between
 * lots takes its two so (valueLotChange), and a late value every pool it
 * may reach (revaluation.ts), so neither holds one the other waits for.
 */
export function inLotOrder(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return a < b ? -1 : 1;
}

/**
 * Locks a code's pools, each lot's, in lot order (inLotOrder), and gives
 * each pool's id by its lot: the one rule that keeps a move and a late
 * cost from each holding a pool the other waits for (review 50).
 */
export async function lockPools(
  tx: Tx,
  organizationId: string,
  variantId: string,
  lotIds: (string | null)[],
): Promise<Map<string | null, string>> {
  const pools = new Map<string | null, string>();
  for (const lotId of [...new Set(lotIds)].sort(inLotOrder)) {
    pools.set(lotId, await lockPool(tx, organizationId, variantId, lotId));
  }
  return pools;
}

/**
 * A lot change carries the value its stock has today (ADR-094, Q1a): the
 * first pool's share at its average, out of that pool and into the
 * second, two value rows of their own. Where the first pool has stock
 * still waiting for a cost, the row in waits too, carrying its share, so
 * Stock value lists the moved stock until what it waited for is costed
 * (openNeedsCost); the first pool's average is low while it waits. That
 * cost, given later, follows the stock moved (ADR-094, D5; revaluation.ts),
 * so the row in takes none of its own.
 *
 * Both pools are locked in the order of their lots (inLotOrder), as the
 * piles are (recordWithin): a move from A to B and one from B to A at two
 * places at once would otherwise each hold one pool and wait for the
 * other.
 */
async function valueLotChange(
  tx: Tx,
  organizationId: string,
  movement: Movement,
): Promise<boolean> {
  const pools = await lockPools(tx, organizationId, movement.variantId, [
    movement.lotId,
    movement.toLotId,
  ]);
  const leaves = pools.get(movement.lotId)!;
  const enters = pools.get(movement.toLotId)!;

  const { value } = await takeFromPool(tx, leaves, movement.quantity);

  const waiting = openNeedsCost(
    organizationId,
    sql`(${movement.variantId}::uuid)`,
  );
  const found = await tx.execute(sql`
    select exists (
      select 1
      from (${waiting}) o
      where o.lot_id is not distinct from ${movement.lotId}::uuid
    ) as waits
  `);
  const needsCost = (found.rows[0] as { waits: boolean }).waits;

  for (const [poolId, sign] of [
    [leaves, -1],
    [enters, 1],
  ] as const) {
    await tx.execute(sql`
      update valuation_pools
      set quantity = quantity + ${sign}::integer * ${movement.quantity}::numeric,
          value = value + ${sign}::integer * ${value}::numeric
      where id = ${poolId}::uuid
    `);
  }

  await tx.execute(sql`
    insert into stock_valuations
      (organization_id, variant_id, lot_id, kind, movement_id, quantity, value,
       needs_cost, actor_id)
    values
      (${organizationId}::uuid, ${movement.variantId}::uuid,
       ${movement.lotId}::uuid, 'lot_change', ${movement.id}::uuid,
       -${movement.quantity}::numeric, -${value}::numeric, false,
       ${movement.actorId}::uuid),
      (${organizationId}::uuid, ${movement.variantId}::uuid,
       ${movement.toLotId}::uuid, 'lot_change', ${movement.id}::uuid,
       ${movement.quantity}::numeric, ${value}::numeric, ${needsCost},
       ${movement.actorId}::uuid)
  `);

  return needsCost;
}

/**
 * Makes the pool row present and takes its lock — the `stock_levels`
 * pattern (ADR-025). DO UPDATE rather than DO NOTHING, because DO NOTHING
 * returns no row on conflict.
 */
export async function lockPool(
  tx: Tx,
  organizationId: string,
  variantId: string,
  lotId: string | null,
): Promise<string> {
  const result = await tx.execute(sql`
    insert into valuation_pools
      (organization_id, variant_id, lot_id, quantity, value)
    values (${organizationId}::uuid, ${variantId}::uuid, ${lotId}::uuid, 0, 0)
    on conflict on constraint valuation_pools_org_variant_lot_key
    do update set updated_at = now()
    returning id
  `);

  return (result.rows[0] as { id: string }).id;
}

/**
 * An outbound takes the pool's average. The last unit out takes whatever
 * value is left, so rounding never strands value in an empty pool.
 *
 * A pool holding less than is leaving would mean it has drifted from
 * `stock_levels`, which refused the movement first if the shelf was short.
 * Taking everything then drives the pool negative, and its check aborts the
 * transaction: a bug surfaced rather than a balance quietly wrong.
 */
async function takeFromPool(
  tx: Tx,
  poolId: string,
  quantity: string,
): Promise<Valued> {
  const result = await tx.execute(sql`
    select case
             when quantity <= ${quantity}::numeric then value
             else round(${quantity}::numeric * value / quantity, 6)
           end as value
    from valuation_pools
    where id = ${poolId}::uuid
  `);

  return derived((result.rows[0] as { value: string }).value);
}

async function valueInbound(
  tx: Tx,
  organizationId: string,
  poolId: string,
  movement: Movement,
  cost: PurchaseCost | null,
): Promise<Valued> {
  switch (movement.reason) {
    case 'receipt':
      if (cost) return purchased(tx, organizationId, movement.quantity, cost);
      // A return recorded on Stock with no order has no shipment to come
      // back at, so it lands at its pool's average where there is one
      // (#661). Any other receipt by hand, or against an unpriced line, is
      // still a real delivery; it waits for a cost rather than being
      // refused (ADR-032).
      return (
        (movement.reasonDetail === ('returned' satisfies ReceiptDetail)
          ? await returnAtAverage(tx, organizationId, poolId, movement)
          : null) ?? unvalued(null)
      );

    case 'production':
      // The batch's cost exists only once its run closes (ADR-032), which
      // posts it.
      return unvalued(null);

    case 'return': {
      // A customer returns what they were sold, at what it cost when it
      // went, late costs since included — not at whatever the pool
      // averages today (ADR-098, R4; #693). A shipment from
      // before costs were kept has no cost to come back at: the return
      // lands at its pool's average, marked so, or waits and takes a cost
      // on its own row (#661).
      const shipped = comesBack(movement)
        ? await shippedAt(tx, organizationId, movement)
        : null;

      return (
        shipped ??
        (await returnAtAverage(tx, organizationId, poolId, movement)) ??
        unvalued(null)
      );
    }

    default: {
      // An inbound adjustment. A voided shipment's reversal, a supplier
      // return's ship back undone (ADR-098, R4), and a lent record's close
      // undone (ADR-099, R5), come back at the value they left with, late
      // costs since included; found stock rides at its pool's average,
      // since it was bought at the price its pool already carries, and
      // waits for a cost while that pool does.
      const reversed = comesBack(movement)
        ? await shippedAt(tx, organizationId, movement)
        : null;

      return (
        reversed ??
        (await atPoolAverage(tx, organizationId, poolId, movement)) ??
        unvalued(null)
      );
    }
  }
}

/**
 * A purchase, converted into the base currency at the latest rate on or
 * before today. With no base currency, or no rate for a foreign price, the
 * receipt is recorded at zero with its price kept, and waits for a cost.
 *
 * "Today" is the organization's, in its own time zone (ADR-072), rather
 * than Postgres's `current_date`, which is the session's day and so depends
 * on how the database is configured. A receipt at 5 pm in Vancouver reads
 * that day's rate, not tomorrow's, once the organization says it is in
 * Vancouver.
 */
async function purchased(
  tx: Tx,
  organizationId: string,
  quantity: string,
  cost: PurchaseCost,
): Promise<Valued> {
  const base = await baseCurrency(tx, organizationId);

  if (!base) return unvalued(cost);

  const applied =
    cost.currency === base
      ? null
      : await rateOnOrBefore(
          tx,
          organizationId,
          cost.currency,
          sql`${await todayOf(tx, organizationId)}::date`,
        );

  if (cost.currency !== base && !applied) return unvalued(cost);

  const result = await tx.execute(sql`
    select round(
      ${quantity}::numeric * ${cost.unitPrice}::numeric
        * ${applied ?? '1'}::numeric,
      6
    ) as value
  `);

  return {
    value: (result.rows[0] as { value: string }).value,
    unitPrice: cost.unitPrice,
    currency: cost.currency,
    exchangeRate: applied,
    needsCost: false,
  };
}

/**
 * The shipments a row in brings stock back from, by its movement's
 * reference: an order's return, its order's shipments not voided; a voided
 * shipment's reversal, the shipment it names. One select of their ids, for
 * the cost it comes back at (shippedAt) and the late cost's walk
 * (walkOf) alike, its aliases its own, so the reference may name the
 * caller's row.
 */
export function shipmentsReversed(
  organizationId: string,
  referenceType: SQL,
  referenceId: SQL,
): SQL {
  return sql`
    select reversed_shipment.id
    from order_returns reversed_return
    join shipments reversed_shipment
      on reversed_shipment.organization_id = ${organizationId}::uuid
     and reversed_shipment.order_id = reversed_return.order_id
     and reversed_shipment.voided_at is null
    where ${referenceType} = 'order_return'
      and reversed_return.organization_id = ${organizationId}::uuid
      and reversed_return.id = ${referenceId}
    union all
    select ${referenceId}
    where ${referenceType} = 'shipment'
  `;
}

/**
 * The movements that bring back stock that left with its cost (ADR-098,
 * R4; S1a), by reason and what they name: a customer's return of an order
 * return, and a voided shipment's or an undone ship back's adjustment.
 * One list, read by the cost a row in takes (comesBack) and the late
 * cost's walk (comesBackSql): a kind added to one alone would leave a late
 * cost in `issued` for stock back on the shelf, saying nothing. Beside it,
 * any row that names the movement it reverses (`reverses_movement_id`, a
 * lent record's close undone: ADR-099, S13a), read by both the same way.
 */
const COMES_BACK = {
  return: ['order_return'],
  adjustment: ['shipment', 'supplier_return'],
} as const satisfies Partial<Record<string, readonly string[]>>;

/** Whether a movement brings back stock that left with its cost. */
function comesBack(movement: {
  reason: string;
  referenceType: string | null;
  referenceId: string | null;
  reversesMovementId: string | null;
}): boolean {
  if (movement.reversesMovementId !== null) return true;
  const named: readonly string[] | undefined =
    COMES_BACK[movement.reason as keyof typeof COMES_BACK];
  return (
    named !== undefined &&
    movement.referenceType !== null &&
    named.includes(movement.referenceType) &&
    movement.referenceId !== null
  );
}

/** comesBack in SQL, for the movement aliased `m`. */
function comesBackSql(m: SQL): SQL {
  return sql`(${m}.reverses_movement_id is not null or ${sql.join(
    Object.entries(COMES_BACK).map(
      ([reason, references]) =>
        sql`(${m}.reason = ${reason} and ${m}.reference_type in (${sql.join(
          references.map((reference) => sql`${reference}`),
          sql`, `,
        )}))`,
    ),
    sql` or `,
  )})`;
}

/**
 * The movements a row in brings stock back from, by its movement's
 * reference: a shipment's, from the shipments shipmentsReversed names; or,
 * for a supplier return's ship back undone (ADR-098, R4), the movements of
 * that return's latest ship back before it, the one it undoes: a return is
 * shipped back once at a time, and an undo makes it open again, so its ship
 * backs and undos take turns (#825's 31). Or, by the movement itself, the
 * one it names as reversed (`reverses_movement_id`): a lent record's close
 * undone, each of its movements naming one the close made (ADR-099,
 * S13a). One select of their ids, for the cost it comes back at
 * (shippedAt) and the late cost's walk (walkOf) alike, its aliases its
 * own, so the reference and the movement may name the caller's row.
 */
export function movementsReversed(
  organizationId: string,
  referenceType: SQL,
  referenceId: SQL,
  movementId: SQL,
): SQL {
  return sql`
    select reversed_movement.id
    from stock_movements reversed_movement
    where reversed_movement.organization_id = ${organizationId}::uuid
      and reversed_movement.reason = 'shipment'
      and reversed_movement.reference_type = 'shipment'
      and reversed_movement.reference_id in (${shipmentsReversed(
        organizationId,
        referenceType,
        referenceId,
      )})
    union all
    select shipped_back.id
    from stock_movements shipped_back
    where ${referenceType} = 'supplier_return'
      and shipped_back.organization_id = ${organizationId}::uuid
      and shipped_back.reason = 'supplier_return'
      and shipped_back.reference_type = 'supplier_return'
      and shipped_back.reference_id = ${referenceId}
      and shipped_back.created_at = (
        select latest.created_at
        from stock_movements latest
        where latest.organization_id = ${organizationId}::uuid
          and latest.reason = 'supplier_return'
          and latest.reference_type = 'supplier_return'
          and latest.reference_id = ${referenceId}
          and latest.id < ${movementId}
        order by latest.id desc
        limit 1
      )
    union all
    select undoing.reverses_movement_id
    from stock_movements undoing
    where undoing.organization_id = ${organizationId}::uuid
      and undoing.id = ${movementId}
      and undoing.reverses_movement_id is not null
  `;
}

/** A pool's lot, as a condition its index can serve. */
function lotIs(column: SQL, lotId: string | null): SQL {
  return lotId === null
    ? sql`${column} is null`
    : sql`${column} = ${lotId}::uuid`;
}

/** What a walk follows through one pool (walkOf). */
export interface Walked {
  /** The pool's lot; null for an item without lots. */
  lotId: string | null;
  /** Its value rows in the pool's history: a condition on `h`. */
  rows: SQL;
}

/**
 * The walk a late value takes through one pool's history (ADR-094's
 * amendment, "A late cost follows each unit once"), as the start of a
 * statement: its tables, `steps` the rows walked and `walk` the
 * acquisition's units in the pool after each, for the caller's own select.
 * A late value is spread by it (revaluation.ts, plan), and stock coming back
 * asks it what a late value given since put to `issued` for it (shippedAt).
 *
 * The walk takes the pool's rows in time order from the acquisition's first,
 * keeping how many of the acquisition's units the pool still holds. Each row
 * out takes them in proportion: its quantity times those units, over what
 * the pool held just before; the last unit out takes what is left. A row in
 * dilutes them, all but the acquisition's own rows, which add their units,
 * and a row that brings back stock a shipment took: an order's return, a
 * voided shipment's reversal, or a supplier return's ship back undone
 * (ADR-098, R4), from the movements movementsReversed names, their rows in
 * this pool, stock back from before lot tracking among them, by its lot
 * change (review 74). It takes back the units the shipment took, times the
 * quantity coming back over the quantity shipped, so they are in the pool
 * again. A return whose shipment took none, and a "Returned" receipt with
 * no order, bring nothing back. Once the pool holds none of the units and
 * no later row can bring any back, the walk stops.
 *
 * Stock back by a later lot change is a later row in, so it carries only
 * what its own units carry and a unit is never counted twice (#678). What
 * the pool still holds is its share and never more (#677). Units are kept
 * to twelve places, each taken exactly from what is left.
 *
 * `before`, a value row's id, walks the history as it stood when that row
 * was written: a late value's own walk, worked out again (lateSince).
 */
export function walkOf(
  organizationId: string,
  variantId: string,
  acquisition: Walked,
  before?: string,
): SQL {
  return sql`
    with recursive ledger as (
      select h.id, h.kind, h.quantity, h.movement_id,
             (${acquisition.rows}) as acquired,
             coalesce(sum(h.quantity) over earlier, 0) as before
      from stock_valuations h
      where h.organization_id = ${organizationId}::uuid
        and h.variant_id = ${variantId}::uuid
        and ${lotIs(sql`h.lot_id`, acquisition.lotId)}
        ${before ? sql`and h.id < ${before}::uuid` : sql``}
      window earlier as (
        order by h.id rows between unbounded preceding and 1 preceding
      )
    ),
    history as (
      select l.id, l.kind, l.quantity, l.movement_id, l.acquired, l.before,
             row_number() over (order by l.id) as n
      from ledger l
      where l.quantity <> 0
        and l.id >= (
          select f.id from ledger f where f.acquired order by f.id limit 1
        )
    ),
    -- Rows in that bring back stock a shipment took, and the shipments'
    -- rows in this pool before them: those that may bring units back. A
    -- row in by a lot change from before lot tracking is its stock back
    -- from a shipment then: the return or reversal it follows, the row
    -- before its own out of the pool with no lot, both in one transaction
    -- under that pool's lock (StockService.recordWithin's fromBefore).
    reversals as (
      select r.id, m.id as movement_id, m.reason, m.reference_type,
             m.reference_id
      from history r
      cross join lateral (
        select r.movement_id as id
        where r.kind = 'movement'
        union all
        select back.movement_id
        from stock_movements c
        join stock_valuations o
          on o.organization_id = ${organizationId}::uuid
         and o.movement_id = c.id
         and o.kind = 'lot_change'
         and o.quantity < 0
        cross join lateral (
          select p.movement_id, p.kind, p.quantity
          from stock_valuations p
          where p.organization_id = ${organizationId}::uuid
            and p.variant_id = ${variantId}::uuid
            and p.lot_id is null
            and p.created_at = o.created_at
            and p.id < o.id
          order by p.id desc
          limit 1
        ) back
        where r.kind = 'lot_change'
          and c.organization_id = ${organizationId}::uuid
          and c.id = r.movement_id
          and c.reason_detail = 'from_before'
          and back.kind = 'movement'
          and back.quantity = -o.quantity
      ) came
      join stock_movements m
        on m.organization_id = ${organizationId}::uuid
       and m.id = came.id
      where r.quantity > 0
        and ${comesBackSql(sql`m`)}
    ),
    backs as (
      select r.id, array_agg(s.id) as shipments, -sum(s.quantity) as shipped
      from reversals r
      cross join lateral (
        ${movementsReversed(
          organizationId,
          sql`r.reference_type`,
          sql`r.reference_id`,
          sql`r.movement_id`,
        )}
      ) reversed
      join stock_valuations s
        on s.organization_id = ${organizationId}::uuid
       and s.movement_id = reversed.id
       and s.kind = 'movement'
       and s.variant_id = ${variantId}::uuid
       and ${lotIs(sql`s.lot_id`, acquisition.lotId)}
       and s.id < r.id
      group by r.id
    ),
    steps as (
      select h.n, h.id, h.quantity, h.acquired, h.before,
             b.shipments, b.shipped,
             exists (
               select 1 from backs bb where h.id = any (bb.shipments)
             ) as watched,
             i.id as in_id, i.lot_id as to_lot_id,
             max(case when h.acquired or b.id is not null then h.n end)
               over () as needed
      from history h
      left join backs b on b.id = h.id
      left join stock_valuations i
        on h.kind = 'lot_change'
       and h.quantity < 0
       and i.organization_id = ${organizationId}::uuid
       and i.movement_id = h.movement_id
       and i.kind = 'lot_change'
       and i.quantity > 0
    ),
    -- The acquisition's units in the pool after each row, and what each
    -- shipment a later row brings back took of them.
    walk (n, units, took, change) as (
      select 0::bigint, 0::numeric, '{}'::jsonb, 0::numeric
      union all
      select k.n, w.units + d.change,
             case
               when k.watched
                 then w.took || jsonb_build_object(k.id::text, -d.change)
               else w.took
             end,
             d.change
      from walk w
      join steps k on k.n = w.n + 1
      cross join lateral (
        select case
                 when k.acquired then k.quantity
                 when k.quantity > 0 and k.shipped > 0 then
                   round(
                     k.quantity * (
                       select coalesce(sum((w.took ->> t.id::text)::numeric), 0)
                       from unnest(k.shipments) as t(id)
                     ) / k.shipped,
                     12
                   )
                 when k.quantity > 0 then 0
                 when k.before + k.quantity <= 0 then -w.units
                 else greatest(
                   round(k.quantity * w.units / k.before, 12),
                   -w.units
                 )
               end as change
      ) d
      where w.units <> 0 or k.n <= k.needed
    )
  `;
}

/**
 * The value rows of the movements a row in reverses (movementsReversed),
 * matched by the movement's own lot, the one the stock comes back with,
 * whatever lot those rows carry now: stock shipped with no lot before its
 * code's lot tracking started comes back with no lot, though its value rows
 * have since taken the start lot's (ADR-094, Q3a).
 */
function goneWith(organizationId: string, movement: Returning): SQL {
  return sql`
    select v.id, v.lot_id, v.quantity, v.value
    from stock_valuations v
    join stock_movements m on m.id = v.movement_id
    where v.organization_id = ${organizationId}::uuid
      and v.kind = 'movement'
      and v.variant_id = ${movement.variantId}::uuid
      and m.organization_id = ${organizationId}::uuid
      and m.lot_id is not distinct from ${movement.lotId}::uuid
      and m.id in (${movementsReversed(
        organizationId,
        sql`${movement.referenceType}::text`,
        sql`${movement.referenceId}::uuid`,
        sql`${movement.id}::uuid`,
      )})
  `;
}

/**
 * The value that left on the movements this stock reverses, as it stands
 * now (ADR-098, R4; #693): their unit cost when they left, applied to what
 * is coming back, with what every late value given since put to `issued`
 * for them (lateSince), in the share coming back. So a voided shipment, an
 * order's return and a ship back undone each come back where the pool
 * would be had nothing left, whichever came first, the late value or the
 * stock coming back; the walk brings back the units of a late value given
 * after it. Null when none of it was valued — a shipment from before
 * valuation began.
 *
 * Every pool those rows are in is locked first, in lot order after the
 * movement's own: a late value given meanwhile there is then read here, or
 * reads this row in its walk, never neither. A read that writes nothing
 * asks it unlocked (valueAway).
 */
async function shippedAt(
  tx: Tx,
  organizationId: string,
  movement: Returning,
  lock = true,
): Promise<Valued | null> {
  const gone = goneWith(organizationId, movement);
  const result = await tx.execute(sql`
    select round(
             ${movement.quantity}::numeric * sum(g.value) / sum(g.quantity),
             6
           ) as value,
           -sum(g.quantity) as shipped,
           array_agg(distinct g.lot_id::text) as lot_ids
    from (${gone}) g
    having sum(g.quantity) <> 0
  `);

  const [row] = result.rows as {
    value: string;
    shipped: string;
    lot_ids: (string | null)[];
  }[];
  if (!row) return null;

  if (lock) {
    await lockPools(tx, organizationId, movement.variantId, row.lot_ids);
  }
  const issuedBack = await lateSince(
    tx,
    organizationId,
    movement,
    gone,
    row.shipped,
  );
  if (issuedBack.length === 0) return derived(row.value);

  const total = await tx.execute(sql`
    select ${row.value}::numeric ${sql.join(
      issuedBack.map((back) => sql`+ ${back.value}::numeric`),
      sql` `,
    )} as value
  `);
  return {
    ...derived((total.rows[0] as { value: string }).value),
    issuedBack,
  };
}

/**
 * The value that left on a supplier return's ship back standing now, as it
 * stands now, in the base currency (ADR-098, R5): what its undo would bring
 * back, by shippedAt's own rule, each lot's late values since included;
 * so its return's page and its undo never differ. Asked of each lot it
 * took, at the whole of what left of it, by a movement after every one,
 * which movementsReversed reads as the latest ship back's undo. A read: it
 * locks and writes nothing. Null where nothing stands shipped back, or
 * none of it was valued.
 */
export async function valueAway(
  tx: Tx,
  organizationId: string,
  supplierReturnId: string,
): Promise<string | null> {
  const left = await tx.execute(sql`
    select m.variant_id, m.lot_id, sum(m.quantity)::text as quantity
    from stock_movements m
    where m.organization_id = ${organizationId}::uuid
      and m.id in (${movementsReversed(
        organizationId,
        sql`'supplier_return'::text`,
        sql`${supplierReturnId}::uuid`,
        sql`${AFTER_EVERY}::uuid`,
      )})
    group by m.variant_id, m.lot_id
    order by m.variant_id, m.lot_id nulls first
  `);

  const values: string[] = [];
  for (const lot of left.rows as {
    variant_id: string;
    lot_id: string | null;
    quantity: string;
  }[]) {
    const valued = await shippedAt(
      tx,
      organizationId,
      {
        id: AFTER_EVERY,
        variantId: lot.variant_id,
        lotId: lot.lot_id,
        quantity: lot.quantity,
        referenceType: 'supplier_return',
        referenceId: supplierReturnId,
        reversesMovementId: null,
      },
      false,
    );
    if (valued) values.push(valued.value);
  }
  if (values.length === 0) return null;

  const total = await tx.execute(sql`
    select (${sql.join(
      values.map((value) => sql`${value}::numeric`),
      sql` + `,
    )})::text as value
  `);
  return (total.rows[0] as { value: string }).value;
}

/**
 * What each late value given since the stock left put to `issued` for the
 * share of it coming back (ADR-098, R4; #693). No row says it: a late
 * value's `issued` is one row a pool. So each late value in a pool of the
 * rows that left, given after the first of them, for an acquisition there
 * before the last, is walked again as it stood when given (walkOf): what
 * those rows took of its units, times the quantity coming back over the
 * quantity that left, at its value over its units.
 *
 * A late value's row in the pool is the one naming its acquisition there:
 * the row it corrected, a lot change's row in where it followed stock, or
 * its run, whose output there is the acquisition; its value there is that
 * row's and its `issued` row's, written together. A part it carried on to
 * another lot names a row there, so it is left out here and found there.
 */
async function lateSince(
  tx: Tx,
  organizationId: string,
  movement: Returning,
  gone: SQL,
  shipped: string,
): Promise<IssuedBack[]> {
  const found = await tx.execute(sql`
    with gone as materialized (${gone}),
    pools as (
      select g.lot_id,
             (array_agg(g.id order by g.id))[1] as first_id,
             (array_agg(g.id order by g.id desc))[1] as last_id
      from gone g
      group by g.lot_id
    )
    select a.id, a.lot_id, a.value + coalesce(i.value, 0) as value,
           x.ids, x.quantity,
           array(
             select g.id::text
             from gone g
             where g.lot_id is not distinct from a.lot_id
               and g.id < a.id
           ) as gone
    from pools p
    join stock_valuations a
      on a.organization_id = ${organizationId}::uuid
     and a.variant_id = ${movement.variantId}::uuid
     and a.lot_id is not distinct from p.lot_id
     and a.kind in ('correction', 'run_close')
     and a.id > p.first_id
    cross join lateral (
      select array_agg(c.id::text order by c.id) as ids,
             sum(c.quantity) as quantity
      from stock_valuations c
      where c.organization_id = ${organizationId}::uuid
        and c.variant_id = ${movement.variantId}::uuid
        and c.lot_id is not distinct from a.lot_id
        and (
          (a.reference_type = 'stock_valuation' and c.id = a.reference_id)
          or (
            a.reference_type = 'production_order'
            and c.kind = 'movement'
            and c.movement_id in (
              select o.id
              from stock_movements o
              where o.organization_id = ${organizationId}::uuid
                and o.reference_type = 'production_order'
                and o.reference_id = a.reference_id
                and o.reason = 'production'
            )
          )
        )
    ) x
    left join lateral (
      select sum(s.value) as value
      from stock_valuations s
      where s.organization_id = ${organizationId}::uuid
        and s.variant_id = ${movement.variantId}::uuid
        and s.lot_id is not distinct from a.lot_id
        and s.kind = 'issued'
        and s.reference_type = a.reference_type
        and s.reference_id = a.reference_id
        and s.created_at = a.created_at
    ) i on true
    where x.ids is not null
      and x.ids[1]::uuid < p.last_id
    order by a.id
  `);

  const lates = (
    found.rows as {
      id: string;
      lot_id: string | null;
      value: string;
      ids: string[];
      quantity: string;
      gone: string[];
    }[]
  ).filter((late) => late.gone.length > 0);

  const backs: IssuedBack[] = [];
  for (const late of lates) {
    const walked = walkOf(
      organizationId,
      movement.variantId,
      { lotId: late.lot_id, rows: sql`h.id in ${late.ids}` },
      late.id,
    );
    const share = await tx.execute(sql`
      ${walked}
      select t.value
      from (
        select round(
                 ${late.value}::numeric * coalesce(-sum(w.change), 0)
                   * ${movement.quantity}::numeric
                   / (${shipped}::numeric * ${late.quantity}::numeric),
                 6
               ) as value
        from walk w
        join steps k on k.n = w.n
        where k.id in ${late.gone}
      ) t
      where t.value <> 0
    `);
    const [back] = share.rows as { value: string }[];
    if (back) {
      backs.push({
        arrivingId: late.id,
        lotId: late.lot_id,
        value: back.value,
      });
    }
  }
  return backs;
}

/**
 * A return with no shipped cost at its pool's average (#661), its row
 * marked with the pool, so it says where its value came from.
 */
async function returnAtAverage(
  tx: Tx,
  organizationId: string,
  poolId: string,
  movement: Movement,
): Promise<Valued | null> {
  const valued = await atPoolAverage(tx, organizationId, poolId, movement);
  return valued && { ...valued, averageOf: poolId };
}

/**
 * The pool's current unit cost: null for an empty pool, and null while any
 * of its stock still waits for a cost, the whole or a part (ADR-048, amended
 * by ADR-094; #650). Those units sit in the pool at nothing, so its average
 * is low, 0 where all of it waits: stock taken in at it would read as
 * costed, and the cost given later would be spread over it as well. "Still
 * waiting" is `openNeedsCost`'s, the rows Stock value's Waiting for a cost
 * lists.
 */
async function atPoolAverage(
  tx: Tx,
  organizationId: string,
  poolId: string,
  movement: Movement,
): Promise<Valued | null> {
  const waiting = openNeedsCost(
    organizationId,
    sql`(${movement.variantId}::uuid)`,
  );

  const result = await tx.execute(sql`
    select round(${movement.quantity}::numeric * p.value / p.quantity, 6)
             as value
    from valuation_pools p
    where p.id = ${poolId}::uuid
      and p.quantity > 0
      and not exists (
        select 1
        from (${waiting}) o
        where o.lot_id is not distinct from p.lot_id
      )
  `);

  const [row] = result.rows as { value: string }[];
  return row ? derived(row.value) : null;
}
