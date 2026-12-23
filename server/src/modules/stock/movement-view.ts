import {
  and,
  eq,
  gt,
  gte,
  inArray,
  lt,
  or,
  type SQL,
  sql,
  type SQLWrapper,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import { instantRange } from '../../common/date-range';
import { pageOf } from '../../common/keyset';
import type { Locale } from '../../common/locales';
import { detailOf, LENT, ON_CONSIGNMENT } from '../../common/movement-reasons';
import { notInThisList, type SortOrder } from '../../common/sorted-page';
import type { LentRecordKind } from '../../database/schema';
import {
  lentRecords,
  locations,
  lots,
  type MovementReason,
  partners,
  products,
  type ProductType,
  productVariants,
  stockMovements,
  supplierReturns,
  users,
} from '../../database/schema';
import { recordsOwnMove } from '../loans/reported-sales';
import { quantity } from './code-figures';
import type { ListMovementsDto } from './dto/list-movements.dto';
import type {
  MovementDocument,
  MovementPage,
  MovementPeriod,
  MovementRecipient,
  PartnerEnd,
  RecordedMovement,
} from './dto/stock-response.dto';
import { codeThen } from './former-codes';
import { namesIn } from './item-name';
import { pathsOf, placeNameSql } from './place-paths';
import type { Tx } from './stock.service';
import { onHandByItem } from './usable-stock';

/**
 * A movement just recorded, as the API returns it (ADR-068): the ledger's
 * own fields, without the organization or the actor's id. Shared by every
 * route that records one, so a movement has one shape.
 */
export function movementOf(
  row: typeof stockMovements.$inferSelect,
): RecordedMovement {
  return {
    id: row.id,
    variantId: row.variantId,
    sku: row.sku,
    lotId: row.lotId,
    fromLocationId: row.fromLocationId,
    toLocationId: row.toLocationId,
    quantity: row.quantity,
    reason: row.reason,
    reasonDetail: detailOf(row.reasonDetail),
    referenceType: row.referenceType,
    referenceId: row.referenceId,
    note: row.note,
    createdAt: row.createdAt,
  };
}

/**
 * What a reader may see of a movement beyond the ledger's own fields, each
 * by its view permission (ADR-080), as Where it stands reads them.
 */
export interface MovementSight {
  /**
   * `locations.view`: each end's name, code and path; its id is sent to
   * every reader, as Stock's rows keep theirs (ADR-093, 96a).
   */
  places: boolean;
  /** `orders.view`: the order a movement was received, shipped or returned on (55a). */
  orders: boolean;
  /** `production.view`: the run it was issued to or made by (55a). */
  runs: boolean;
  /** `partners.view`: a sample's recipient, or a receipt's sender (125; ADR-094). */
  partners: boolean;
}

/**
 * What a list of movements reads as beside its rows, by its filters
 * (ADR-093, R21, R24 and R34): a stock card, In, Out and a balance after
 * each row, for one code or one of its lots, at its place when one is
 * chosen too (85a); In and Out with no balance for one code with a reason
 * chosen, which leaves movements out (91a), and for an order, whose
 * items' units differ; else each row's change alone. The list, its period
 * and its export read it, so the three never disagree.
 */
export interface MovementCard {
  /** One code: a variant, or one of its lots. */
  oneCode: boolean;
  /** In and Out apart: one code, or an order. */
  inOut: boolean;
  /** The balance after each row, and a range's opening and closing. */
  balance: boolean;
}

export function cardOf(query: ListMovementsDto): MovementCard {
  const oneCode = Boolean(query.variantId || query.lotId);
  return {
    oneCode,
    inOut:
      oneCode ||
      Boolean(
        query.orderId ||
        query.supplierReturnId ||
        query.lentRecordId ||
        query.countSheetId,
      ),
    balance:
      oneCode &&
      !query.reason &&
      !query.orderId &&
      !query.supplierReturnId &&
      !query.lentRecordId &&
      !query.countSheetId,
  };
}

/** A movement's ends, its lots, reason and quantity, as a query names them. */
interface Ends {
  from: SQLWrapper;
  to: SQLWrapper;
  quantity: SQLWrapper;
  reason: SQLWrapper;
  /** The lot it moved in; for a lot change, the lot it leaves. */
  lot: SQLWrapper;
  /** The lot a lot change enters (ADR-094). */
  toLot: SQLWrapper;
}

/** What a list counts by: its place and its lot, each when chosen. */
interface Counted {
  locationId?: string;
  lotId?: string;
}

/**
 * A movement's change to the stock a list counts (ADR-093, 11a and 85a):
 * at the place chosen, what came to it and, negative, what left it;
 * across every place, what arrived and, negative, what left, a move
 * between two places 0, neither In nor Out, so the balance holds. A
 * quantity is never negative; its direction is which end is set
 * (ADR-023). A lot change is told by its reason (ADR-094, R16): 0 for
 * the code, at its place too, and with a lot chosen, out of the lot it
 * leaves and in to the lot it enters. The one rule each row's In, Out
 * and signed change, the balance and the period read, so the screen and
 * the export sign a row alike (review 24).
 */
function changeOf(ends: Ends, counted: Counted): SQL {
  const byPlace = counted.locationId
    ? sql`case when ${ends.to} = ${counted.locationId}::uuid then ${ends.quantity}
      when ${ends.from} = ${counted.locationId}::uuid then -${ends.quantity}
      else 0 end`
    : sql`case when ${ends.from} is null then ${ends.quantity}
      when ${ends.to} is null then -${ends.quantity}
      else 0 end`;
  const byLot = counted.lotId
    ? sql`case when ${ends.toLot} = ${counted.lotId}::uuid then ${ends.quantity}
      when ${ends.lot} = ${counted.lotId}::uuid then -${ends.quantity}
      else 0 end`
    : sql`0`;
  return sql`(case when ${ends.reason} = 'lot_change' then ${byLot}
    else ${byPlace} end)`;
}

/**
 * A movement of the lot chosen (ADR-044): in it, or, a lot change, into
 * it (ADR-094). Each arm by its own index led by the organization.
 */
function ofLot(m: string, lotId: string): SQL {
  const at = sql.raw(m);
  return sql`(${at}.lot_id = ${lotId}::uuid or ${at}.to_lot_id = ${lotId}::uuid)`;
}

/**
 * The movements a balance counts, as conditions on the table or alias
 * `m`: this organization's, of the code, its lot and its place when
 * chosen; never the range, a reason or an order, none of which a balance
 * is kept with.
 */
function countedBy(
  organizationId: string,
  query: ListMovementsDto,
  m: string,
): SQL {
  const at = sql.raw(m);
  return sql`${at}.organization_id = ${organizationId}::uuid
    ${query.variantId ? sql`and ${at}.variant_id = ${query.variantId}::uuid` : sql``}
    ${query.lotId ? sql`and ${ofLot(m, query.lotId)}` : sql``}
    ${
      query.locationId
        ? sql`and (${at}.from_location_id = ${query.locationId}::uuid
            or ${at}.to_location_id = ${query.locationId}::uuid)`
        : sql``
    }`;
}

/**
 * One page of the ledger as the one movement row (ADR-093, R9 and R20),
 * which Movements, the item's page and the export read: the item by
 * today's name, code and type, the code it was recorded under, its unit;
 * the lot with its expiry; each end with its path; who, when, and the
 * document it was for, each part only for a reader who may see it. Beside
 * them, as the list's filters make it a stock card (cardOf): each row's In
 * and Out, its balance after it, and a date range's period.
 *
 * Newest first, or oldest first with `order=asc`, by when each was
 * recorded and then by id, paged by keyset (afterCursor): offset paging
 * would shift every page down as rows arrive at the head, which an
 * append-only ledger does all day.
 *
 * The page is taken first, from the ledger alone, and only its rows are
 * joined: one shelf's movements come from the from and the to place's
 * indexes in no order, so joined first, every one of them was joined,
 * each organization's lots read whole, before the newest were kept
 * (ADR-051's watch). Left joins throughout: a movement with no source is
 * inbound, a lot is null for untracked variants, and an actor may be a
 * tombstone (ADR-012); an inner join would drop exactly the rows the
 * RESTRICT constraints exist to preserve. Two of them are the same table
 * aliased, because a transfer names both a source and a destination, and
 * so are two more, a lot change naming the lot it leaves and the lot it
 * enters (ADR-094).
 *
 * The item's names, today's code, its type and unit, each end's path and
 * the document are read for the page's rows alone, once it is taken
 * (ADR-056; 57a; 55a). Joined before, the names were worked out for every
 * movement a filter matched, a scan of every variant for one shelf at
 * ADR-051's large scale. The recorded SKU is the row's own snapshot
 * (ADR-023), so a changed code does not rewrite history.
 */
export async function movementPage(
  tx: Tx,
  organizationId: string,
  query: ListMovementsDto,
  locale: Locale | null,
  sight: MovementSight,
  /**
   * The language a holder's place is named in (review 57): the reader's,
   * where `locale` is null for a CSV's base item names.
   */
  placeLocale: Locale | null = locale,
): Promise<MovementPage> {
  const limit = query.limit ?? 50;
  const order = query.order ?? 'desc';
  const card = cardOf(query);
  const from = alias(locations, 'from_location');
  const to = alias(locations, 'to_location');
  const toLot = alias(lots, 'to_lot');

  const filters = [
    eq(stockMovements.organizationId, organizationId),
    query.before
      ? await afterCursor(tx, organizationId, query.before, order)
      : undefined,
    query.variantId ? eq(stockMovements.variantId, query.variantId) : undefined,
    query.lotId
      ? or(
          eq(stockMovements.lotId, query.lotId),
          eq(stockMovements.toLotId, query.lotId),
        )
      : undefined,
    query.locationId
      ? or(
          eq(stockMovements.fromLocationId, query.locationId),
          eq(stockMovements.toLocationId, query.locationId),
        )
      : undefined,
    query.orderId ? ofOrder(organizationId, query.orderId) : undefined,
    query.supplierReturnId
      ? ofSupplierReturn(query.supplierReturnId)
      : undefined,
    query.lentRecordId
      ? recordsOwnMove(organizationId, query.lentRecordId)
      : undefined,
    query.countSheetId ? ofCountSheet(query.countSheetId) : undefined,
    query.reason ? eq(stockMovements.reason, query.reason) : undefined,
    ...instantRange(stockMovements.createdAt, query),
  ].filter((filter): filter is SQL => filter !== undefined);

  // One more than asked for, so the presence of a next page is known
  // without a second count query.
  const movement = tx
    .select({
      id: stockMovements.id,
      variantId: stockMovements.variantId,
      sku: stockMovements.sku,
      quantity: stockMovements.quantity,
      reason: stockMovements.reason,
      reasonDetail: stockMovements.reasonDetail,
      note: stockMovements.note,
      referenceType: stockMovements.referenceType,
      referenceId: stockMovements.referenceId,
      fromLocationId: stockMovements.fromLocationId,
      toLocationId: stockMovements.toLocationId,
      lotId: stockMovements.lotId,
      toLotId: stockMovements.toLotId,
      actorId: stockMovements.actorId,
      createdAt: stockMovements.createdAt,
      change: sql<string>`${changeOf(
        {
          from: stockMovements.fromLocationId,
          to: stockMovements.toLocationId,
          quantity: stockMovements.quantity,
          reason: stockMovements.reason,
          lot: stockMovements.lotId,
          toLot: stockMovements.toLotId,
        },
        query,
      )}`.as('change'),
    })
    .from(stockMovements)
    .where(and(...filters))
    .orderBy(...inOrder(stockMovements.createdAt, stockMovements.id, order))
    .limit(limit + 1)
    .as('movement');

  const rows = await tx
    .select({
      id: movement.id,
      variantId: movement.variantId,
      sku: movement.sku,
      quantity: movement.quantity,
      reason: movement.reason,
      reasonDetail: movement.reasonDetail,
      note: movement.note,
      referenceType: movement.referenceType,
      referenceId: movement.referenceId,
      fromLocationId: movement.fromLocationId,
      fromLocationName: placeNameSql(sql.raw('"from_location"'), placeLocale),
      fromLocationCode: from.code,
      toLocationId: movement.toLocationId,
      toLocationName: placeNameSql(sql.raw('"to_location"'), placeLocale),
      toLocationCode: to.code,
      lotId: movement.lotId,
      lotCode: lots.code,
      lotExpiresAt: lots.expiresAt,
      lotExpiry: lots.expiry,
      lotIsAssigned: lots.isAssigned,
      lotSupplierLot: lots.supplierLot,
      toLotId: movement.toLotId,
      toLotCode: toLot.code,
      // The code each lot had when the row was made, where a correction
      // changed it since (ADR-094 amended, M1a), for the page's rows
      // alone: never in a count or a sort.
      lotCodeThen: codeThen(
        { id: sql`${movement.lotId}`, code: sql`${lots.code}` },
        sql`${movement.createdAt}`,
        organizationId,
      ),
      toLotCodeThen: codeThen(
        { id: sql`${movement.toLotId}`, code: sql`${toLot.code}` },
        sql`${movement.createdAt}`,
        organizationId,
      ),
      // Who, by name with their email (ADR-063). An anonymised account
      // keeps its row and its name, Deleted User, and its address is a
      // placeholder, which no one should read as theirs (ADR-012).
      actorName: users.name,
      actorEmail: sql<
        string | null
      >`case when ${users.deletedAt} is null then ${users.email} end`,
      createdAt: movement.createdAt,
      quantityIn: sql<string | null>`case when ${movement.change} > 0
        then ${quantity(sql`${movement.change}`)} end`,
      quantityOut: sql<string | null>`case when ${movement.change} < 0
        then ${quantity(sql`-${movement.change}`)} end`,
      change: sql<string | null>`case when ${movement.change} <> 0
        then ${quantity(sql`${movement.change}`)} end`,
    })
    .from(movement)
    // The organization in each ON clause, though the page is already
    // scoped (ADR-058); users are global, every organization's accounts.
    .leftJoin(
      from,
      and(
        eq(from.id, movement.fromLocationId),
        eq(from.organizationId, organizationId),
      ),
    )
    .leftJoin(
      to,
      and(
        eq(to.id, movement.toLocationId),
        eq(to.organizationId, organizationId),
      ),
    )
    .leftJoin(
      lots,
      and(eq(lots.id, movement.lotId), eq(lots.organizationId, organizationId)),
    )
    .leftJoin(
      toLot,
      and(
        eq(toLot.id, movement.toLotId),
        eq(toLot.organizationId, organizationId),
      ),
    )
    .leftJoin(users, eq(users.id, movement.actorId))
    .orderBy(...inOrder(movement.createdAt, movement.id, order));

  const page = pageOf(rows, limit);
  const items = await itemsOf(
    tx,
    organizationId,
    page.entries.map((row) => row.variantId),
    locale,
  );
  // The places above each end, its warehouse first (57a), only for a
  // reader who may see places, as Stock's reads send them.
  const pathOf = sight.places
    ? await pathsOf(
        tx,
        organizationId,
        page.entries.flatMap((row) =>
          [row.fromLocationId, row.toLocationId].filter(
            (id): id is string => id !== null,
          ),
        ),
      )
    : new Map<string, string[]>();
  const pathTo = (placeId: string | null) =>
    (placeId && pathOf.get(placeId)) || [];
  const documents = await documentsOf(
    tx,
    organizationId,
    page.entries.map((row) => row.id),
    sight,
  );
  const recipients = await recipientsOf(
    tx,
    organizationId,
    page.entries,
    sight,
  );
  const balances = card.balance
    ? await balancesOf(
        tx,
        organizationId,
        query,
        page.entries.map((row) => row.id),
      )
    : new Map<string, string>();

  return {
    nextCursor: page.nextCursor,
    period: await periodOf(tx, organizationId, query, card),
    entries: page.entries.map((row) => {
      const item = items.get(row.variantId)!;
      return {
        id: row.id,
        variantId: row.variantId,
        productId: item.productId,
        sku: row.sku,
        currentSku: item.sku,
        productName: item.productName,
        variantName: item.variantName,
        type: item.type,
        unitOfMeasure: item.unitOfMeasure,
        quantity: row.quantity,
        reason: row.reason,
        // A detail stored as text read as its key (#647); a hand-over to
        // a store as on consignment, by its record's kind (CS4a).
        reasonDetail: detailShown(
          detailOf(row.reasonDetail),
          documents.get(row.id),
        ),
        note: row.note,
        fromLocationId: row.fromLocationId,
        fromLocationName: sight.places ? row.fromLocationName : null,
        fromLocationCode: sight.places ? row.fromLocationCode : null,
        fromLocationPath: pathTo(row.fromLocationId),
        toLocationId: row.toLocationId,
        toLocationName: sight.places ? row.toLocationName : null,
        toLocationCode: sight.places ? row.toLocationCode : null,
        toLocationPath: pathTo(row.toLocationId),
        lotId: row.lotId,
        lotCode: row.lotCode,
        lotExpiresAt: row.lotExpiresAt,
        lotExpiry: row.lotExpiry,
        lotIsAssigned: row.lotIsAssigned,
        lotSupplierLot: row.lotSupplierLot,
        toLotId: row.toLotId,
        toLotCode: row.toLotCode,
        lotCodeThen: row.lotCodeThen,
        toLotCodeThen: row.toLotCodeThen,
        actorName: row.actorName,
        actorEmail: row.actorEmail,
        createdAt: row.createdAt,
        document: documents.get(row.id) ?? null,
        recipient: recipients.get(row.id) ?? null,
        quantityIn: row.quantityIn,
        quantityOut: row.quantityOut,
        change: row.change,
        balance: balances.get(row.id) ?? null,
      };
    }),
  };
}

/**
 * Newest first: when recorded, nulls last as the indexes on the time are
 * built (`.desc()`), then the id; oldest first the same indexes read
 * backward, nulls first. created_at is never null, but Postgres reads an
 * index in a query's order only when its nulls come where the index keeps
 * them: ordered newest first with nulls first, as `desc` alone is, the
 * first page at ADR-051's large scale sorted every movement of the
 * organization, 83 ms, where it now reads 51 rows from the index, 0.3 ms.
 */
function inOrder(
  createdAt: SQLWrapper,
  id: SQLWrapper,
  order: SortOrder,
): SQL[] {
  return order === 'asc'
    ? [sql`${createdAt} asc nulls first`, sql`${id} asc`]
    : [sql`${createdAt} desc nulls last`, sql`${id} desc`];
}

/**
 * The movements after the cursor's, in the list's order, by when each was
 * recorded and then by id (ADR-093). The id alone does not say when: it
 * is made as each row is written, the time when the row's transaction
 * began, so of two transactions at once the one that began later can
 * write the earlier id. Movements recorded together, as a shipment from
 * two lots, share one time, and the id keeps them in one order on every
 * page.
 *
 * The cursor stays the last row's id, as every list sends it (ADR-018);
 * its time is read back as text, keeping its microseconds, in this
 * organization, and a cursor that is no movement here is refused, 400.
 * The time bounds the condition on its own, `created_at <= t` newest
 * first, so an index on the time starts at the cursor, rather than at the
 * newest movement, reading every one between.
 */
async function afterCursor(
  tx: Tx,
  organizationId: string,
  before: string,
  order: SortOrder,
): Promise<SQL> {
  const [cursor] = await tx
    .select({ createdAt: sql<string>`${stockMovements.createdAt}::text` })
    .from(stockMovements)
    .where(
      and(
        eq(stockMovements.organizationId, organizationId),
        eq(stockMovements.id, before),
      ),
    );
  if (!cursor) throw notInThisList();

  const at = sql`${cursor.createdAt}::timestamptz`;
  return order === 'asc'
    ? sql`(${stockMovements.createdAt} >= ${at}
      and (${stockMovements.createdAt} > ${at} or ${gt(stockMovements.id, before)}))`
    : sql`(${stockMovements.createdAt} <= ${at}
      and (${stockMovements.createdAt} < ${at} or ${lt(stockMovements.id, before)}))`;
}

/**
 * Each row's balance after it, by the movement's id (ADR-093, 41a): the
 * stock the list counts today, on hand by the one read (onHandByItem: the
 * code's, at its place, in its lot), less what moved after the row. A
 * page reads only the movements newer than its newest, one range of the
 * code's index on the time, and its own rows, never the whole history; a
 * row's own movements after it are the page's newer rows, summed in the
 * one fixed order, the time and then the id, so two movements in one
 * minute keep theirs. Read in one statement, so the on hand and what moved
 * after are of one moment.
 */
async function balancesOf(
  tx: Tx,
  organizationId: string,
  query: ListMovementsDto,
  movementIds: string[],
): Promise<Map<string, string>> {
  if (movementIds.length === 0) return new Map();

  const ends = (m: string): Ends => ({
    from: sql.raw(`${m}.from_location_id`),
    to: sql.raw(`${m}.to_location_id`),
    quantity: sql.raw(`${m}.quantity`),
    reason: sql.raw(`${m}.reason`),
    lot: sql.raw(`${m}.lot_id`),
    toLot: sql.raw(`${m}.to_lot_id`),
  });
  const { rows } = await tx.execute<{ id: string; balance: string }>(sql`
    with page as (
      select pm.id, pm.created_at,
        ${changeOf(ends('pm'), query)} as change
      from stock_movements pm
      where pm.organization_id = ${organizationId}::uuid
        and pm.id in (${sql.join(
          movementIds.map((id) => sql`${id}::uuid`),
          sql`, `,
        )})
    ),
    newest as (
      select np.created_at, np.id from page np
      order by np.created_at desc, np.id desc
      limit 1
    ),
    here as (
      select coalesce(sum(oh.on_hand), 0) as on_hand
      from (${onHandByItem(
        organizationId,
        query.variantId ? sql`(${query.variantId}::uuid)` : undefined,
        query.locationId,
        query.lotId,
      )}) oh
    ),
    later as (
      select coalesce(sum(${changeOf(ends('lm'), query)}), 0)
        as moved
      from stock_movements lm, newest n
      where ${countedBy(organizationId, query, 'lm')}
        and lm.created_at >= n.created_at
        and (lm.created_at > n.created_at or lm.id > n.id)
    )
    select p.id,
      ${quantity(sql`here.on_hand - later.moved - coalesce(sum(p.change) over (
        order by p.created_at desc, p.id desc
        rows between unbounded preceding and 1 preceding
      ), 0)`)} as balance
    from page p, here, later
  `);
  return new Map(rows.map((row) => [row.id, row.balance]));
}

/**
 * A date range's stock card for one code (ADR-093, R34; 88a): every In
 * and every Out over the range, with the list's filters, and the balance
 * at its start and at its end. Closing is today's on hand less what moved
 * after the range, and Opening the Closing less the range's In plus its
 * Out, so Closing = Opening + In − Out holds by construction, and a range
 * ending today closes at today's on hand. Opening and Closing only where
 * the list keeps a balance (91a). Null for several items, whose units
 * differ, and without a range.
 */
async function periodOf(
  tx: Tx,
  organizationId: string,
  query: ListMovementsDto,
  card: MovementCard,
): Promise<MovementPeriod | null> {
  if (!card.oneCode || (!query.from && !query.until)) return null;

  // No alias: the order's condition names the ledger's own columns.
  const change = changeOf(
    {
      from: stockMovements.fromLocationId,
      to: stockMovements.toLocationId,
      quantity: stockMovements.quantity,
      reason: stockMovements.reason,
      lot: stockMovements.lotId,
      toLot: stockMovements.toLotId,
    },
    query,
  );
  const inRange = query.until
    ? sql`${stockMovements.createdAt} < ${query.until}::timestamptz`
    : sql`true`;
  const kept = [
    query.orderId ? ofOrder(organizationId, query.orderId) : undefined,
    query.supplierReturnId
      ? ofSupplierReturn(query.supplierReturnId)
      : undefined,
    query.lentRecordId
      ? recordsOwnMove(organizationId, query.lentRecordId)
      : undefined,
    query.countSheetId ? ofCountSheet(query.countSheetId) : undefined,
    query.reason ? eq(stockMovements.reason, query.reason) : undefined,
    query.from
      ? gte(stockMovements.createdAt, new Date(query.from))
      : undefined,
  ].filter((filter): filter is SQL => filter !== undefined);
  const here = onHandByItem(
    organizationId,
    query.variantId ? sql`(${query.variantId}::uuid)` : undefined,
    query.locationId,
    query.lotId,
  );

  const { rows } = await tx.execute<{
    opening: string | null;
    quantity_in: string;
    quantity_out: string;
    closing: string | null;
  }>(sql`
    with moved as (
      select
        coalesce(sum(${change}) filter (where ${change} > 0 and ${inRange}), 0)
          as quantity_in,
        coalesce(sum(-${change}) filter (where ${change} < 0 and ${inRange}), 0)
          as quantity_out,
        coalesce(sum(${change}) filter (where not ${inRange}), 0) as later
      from stock_movements
      where ${countedBy(organizationId, query, 'stock_movements')}
        ${kept.length > 0 ? sql`and ${and(...kept)}` : sql``}
    ),
    closed as (
      select ${
        card.balance
          ? sql`(select coalesce(sum(oh.on_hand), 0) from (${here}) oh) - m.later`
          : sql`null::numeric`
      } as closing, m.*
      from moved m
    )
    select
      ${quantity(sql`c.closing - c.quantity_in + c.quantity_out`)} as opening,
      ${quantity(sql`c.quantity_in`)} as quantity_in,
      ${quantity(sql`c.quantity_out`)} as quantity_out,
      ${quantity(sql`c.closing`)} as closing
    from closed c
  `);
  const [period] = rows;
  return {
    opening: period.opening,
    quantityIn: period.quantity_in,
    quantityOut: period.quantity_out,
    closing: period.closing,
  };
}

/**
 * An order's movements (ADR-093, R24): what was received on it, shipped
 * on it by its shipments (their voids among them, which reference the
 * shipment they undo, ADR-041), returned on it by its returns, and, for a
 * purchase, sent back to its supplier by its supplier returns, their
 * ship backs and the undos of them (ADR-098, R8), as documentsOf names
 * each movement's document. Each arm by the movements' reference index;
 * the shipments and returns are read first, each an array the arm
 * matches, so the four arms are one bitmap OR rather than a subquery
 * tried on every movement.
 */
function ofOrder(organizationId: string, orderId: string): SQL {
  const org = sql`${organizationId}::uuid`;
  const order = sql`${orderId}::uuid`;
  return sql`(
    (${stockMovements.referenceType} = 'purchase_order'
      and ${stockMovements.referenceId} = ${order})
    or (${stockMovements.referenceType} = 'shipment'
      and ${stockMovements.referenceId} = any(array(
        select sh.id from shipments sh
        where sh.organization_id = ${org} and sh.order_id = ${order}
      )))
    or (${stockMovements.referenceType} = 'order_return'
      and ${stockMovements.referenceId} = any(array(
        select rt.id from order_returns rt
        where rt.organization_id = ${org} and rt.order_id = ${order}
      )))
    or (${stockMovements.referenceType} = 'supplier_return'
      and ${stockMovements.referenceId} = any(array(
        select sr.id from supplier_returns sr
        where sr.organization_id = ${org} and sr.order_id = ${order}
      )))
  )`;
}

/**
 * A supplier return's movements (ADR-098, R8): its ship back and its
 * undo, each naming the return as its reference (ship-back.service.ts),
 * by the movements' reference index. The organization is the list's own
 * first condition.
 */
function ofSupplierReturn(supplierReturnId: string): SQL {
  return sql`(${stockMovements.referenceType} = 'supplier_return'
    and ${stockMovements.referenceId} = ${supplierReturnId}::uuid)`;
}

/**
 * A count sheet's corrections (ADR-101, R9): what its Submit wrote, each
 * naming the sheet as its reference, by the movements' reference index.
 * The organization is the list's own first condition.
 */
function ofCountSheet(countSheetId: string): SQL {
  return sql`(${stockMovements.referenceType} = 'count_sheet'
    and ${stockMovements.referenceId} = ${countSheetId}::uuid)`;
}

/**
 * The document each movement was for, by the movement's id (55a), for the
 * page's alone: a purchase order received on, a sale shipped on (by its
 * shipment) or returned on (by its return), a supplier return shipped
 * back or undone (ADR-098, R8), a lent record handed over, taken back
 * or closed on (ADR-099, R10), a count sheet whose correction it is
 * (ADR-101, R9), or a run. An order or a supplier return only for a reader
 * with orders.view, a run with production.view; a lent record and a count
 * sheet for every reader of Movements, seen with stock.view (A3). Every
 * join names the organization (ADR-003).
 */
async function documentsOf(
  tx: Tx,
  organizationId: string,
  movementIds: string[],
  sight: MovementSight,
): Promise<Map<string, MovementDocument>> {
  if (movementIds.length === 0) return new Map();
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    id: string;
    order_id: string | null;
    order_number: string | null;
    run_id: string | null;
    run_reference: string | null;
    supplier_return_id: string | null;
    supplier_return_number: string | null;
    lent_record_id: string | null;
    lent_record_number: string | null;
    lent_kind: LentRecordKind | null;
    count_sheet_id: string | null;
    count_sheet_number: string | null;
    reported_from_id: string | null;
    reported_from_number: string | null;
    reported_from_kind: LentRecordKind | null;
  }>(sql`
    select m.id,
      coalesce(po.id, so.id, ro.id) as order_id,
      coalesce(po.number, so.number, ro.number) as order_number,
      run.id as run_id,
      run.reference as run_reference,
      sr.id as supplier_return_id,
      sr.number as supplier_return_number,
      lr.id as lent_record_id,
      lr.number as lent_record_number,
      lr.kind as lent_kind,
      cs.id as count_sheet_id,
      cs.number as count_sheet_number,
      rr.id as reported_from_id,
      rr.number as reported_from_number,
      rr.kind as reported_from_kind
    from stock_movements m
    left join orders po
      on m.reference_type = 'purchase_order'
      and po.id = m.reference_id
      and po.organization_id = ${org}
    left join shipments sh
      on m.reference_type = 'shipment'
      and sh.id = m.reference_id
      and sh.organization_id = ${org}
    left join orders so
      on so.id = sh.order_id
      and so.organization_id = ${org}
    -- A shipment Report sold made out of a store's place names its
    -- consignment record beside its sale (ADR-099, amended, R11).
    left join lent_record_sales rs
      on rs.shipment_id = sh.id
      and rs.organization_id = ${org}
    left join lent_records rr
      on rr.id = rs.lent_record_id
      and rr.organization_id = ${org}
    left join order_returns rt
      on m.reference_type = 'order_return'
      and rt.id = m.reference_id
      and rt.organization_id = ${org}
    left join orders ro
      on ro.id = rt.order_id
      and ro.organization_id = ${org}
    left join production_orders run
      on m.reference_type = 'production_order'
      and run.id = m.reference_id
      and run.organization_id = ${org}
    left join supplier_returns sr
      on m.reference_type = 'supplier_return'
      and sr.id = m.reference_id
      and sr.organization_id = ${org}
    left join lent_records lr
      on m.reference_type = 'lent_record'
      and lr.id = m.reference_id
      and lr.organization_id = ${org}
    left join count_sheets cs
      on m.reference_type = 'count_sheet'
      and cs.id = m.reference_id
      and cs.organization_id = ${org}
    where m.organization_id = ${org}
      and m.id in (${sql.join(
        movementIds.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})
  `);

  const documents = new Map<string, MovementDocument>();
  for (const row of rows) {
    if (sight.orders && row.order_id) {
      documents.set(row.id, {
        kind: 'order',
        id: row.order_id,
        number: row.order_number,
        lentKind: null,
        reportedFrom:
          row.reported_from_id &&
          row.reported_from_number &&
          row.reported_from_kind
            ? {
                lentRecordId: row.reported_from_id,
                number: row.reported_from_number,
                kind: row.reported_from_kind,
              }
            : null,
      });
    } else if (sight.orders && row.supplier_return_id) {
      documents.set(row.id, {
        kind: 'supplierReturn',
        id: row.supplier_return_id,
        number: row.supplier_return_number,
        lentKind: null,
        reportedFrom: null,
      });
    } else if (row.lent_record_id) {
      documents.set(row.id, {
        kind: 'lentRecord',
        id: row.lent_record_id,
        number: row.lent_record_number,
        lentKind: row.lent_kind,
        reportedFrom: null,
      });
    } else if (row.count_sheet_id) {
      documents.set(row.id, {
        kind: 'countSheet',
        id: row.count_sheet_id,
        number: row.count_sheet_number,
        lentKind: null,
        reportedFrom: null,
      });
    } else if (sight.runs && row.run_id) {
      documents.set(row.id, {
        kind: 'run',
        id: row.run_id,
        number: row.run_reference,
        lentKind: null,
        reportedFrom: null,
      });
    }
  }
  return documents;
}

/**
 * A movement's detail as Movements, the stock card and the stock export
 * say it (ADR-099, amended, CS4a): a hand-over to a store, `lent` on a
 * consignment record, reads `on_consignment`, from the record's kind,
 * where a loan's reads `lent`; nothing new is stored, so the movement
 * keeps the detail Hand over wrote (A3).
 */
function detailShown(
  detail: string | null,
  document: MovementDocument | undefined,
): string | null {
  return detail === LENT && document?.lentKind === 'consignment'
    ? ON_CONSIGNMENT
    : detail;
}

/**
 * Each movement's partner, by the movement's id (125): the partner Send
 * sample recorded as its reference, or the one a receipt with no order
 * came from (ADR-094, R11), which only these two may carry, checked
 * against this organization when it was (ADR-042; `referenceFor`); or the
 * supplier a supplier return's ship back went to, and its undo came back
 * from, read through the return its movement names (ADR-098, R8); or, for
 * goods lent and closed as handed out, a sample naming its lent record,
 * the record's holder (ADR-099, R5, F54). Each with the end of From → to
 * it is (`endOf`). For the page's rows alone, and only for a reader with
 * partners.view. A movement with no partner recorded has none here.
 */
async function recipientsOf(
  tx: Tx,
  organizationId: string,
  rows: {
    id: string;
    reason: MovementReason;
    referenceType: string | null;
    referenceId: string | null;
  }[],
  sight: MovementSight,
): Promise<Map<string, MovementRecipient>> {
  const named = rows.filter(
    (row) =>
      (row.referenceType === 'partner' ||
        row.referenceType === 'supplier_return' ||
        (row.referenceType === 'lent_record' && row.reason === 'sample')) &&
      row.referenceId !== null,
  );
  if (!sight.partners || named.length === 0) return new Map();

  const ids = (type: string) => [
    ...new Set(
      named
        .filter((row) => row.referenceType === type)
        .map((row) => row.referenceId!),
    ),
  ];
  const samples = ids('partner');
  const returns = ids('supplier_return');
  const records = ids('lent_record');
  const found = samples.length
    ? await tx
        .select({ id: partners.id, name: partners.name })
        .from(partners)
        .where(
          and(
            eq(partners.organizationId, organizationId),
            inArray(partners.id, samples),
          ),
        )
    : [];
  const suppliers = returns.length
    ? await tx
        .select({
          returnId: supplierReturns.id,
          id: partners.id,
          name: partners.name,
        })
        .from(supplierReturns)
        .innerJoin(
          partners,
          and(
            eq(partners.id, supplierReturns.partnerId),
            eq(partners.organizationId, organizationId),
          ),
        )
        .where(
          and(
            eq(supplierReturns.organizationId, organizationId),
            inArray(supplierReturns.id, returns),
          ),
        )
    : [];
  const holders = records.length
    ? await tx
        .select({
          recordId: lentRecords.id,
          id: partners.id,
          name: partners.name,
        })
        .from(lentRecords)
        .innerJoin(
          partners,
          and(
            eq(partners.id, lentRecords.partnerId),
            eq(partners.organizationId, organizationId),
          ),
        )
        .where(
          and(
            eq(lentRecords.organizationId, organizationId),
            inArray(lentRecords.id, records),
          ),
        )
    : [];
  const byReference = new Map<string, { id: string; name: string }>([
    ...found.map(
      (partner) =>
        [
          `partner:${partner.id}`,
          { id: partner.id, name: partner.name },
        ] as const,
    ),
    ...suppliers.map(
      (supplier) =>
        [
          `supplier_return:${supplier.returnId}`,
          { id: supplier.id, name: supplier.name },
        ] as const,
    ),
    ...holders.map(
      (holder) =>
        [
          `lent_record:${holder.recordId}`,
          { id: holder.id, name: holder.name },
        ] as const,
    ),
  ]);

  return new Map(
    named.flatMap((row) => {
      const partner = byReference.get(
        `${row.referenceType}:${row.referenceId}`,
      );
      return partner
        ? [
            [
              row.id,
              { id: partner.id, name: partner.name, end: endOf(row.reason) },
            ] as const,
          ]
        : [];
    }),
  );
}

/**
 * Which end of From → to a movement's partner is, here alone, so the
 * list, its export and the screen read it as sent, never each from the
 * reason (#669's 56): a receipt's partner where it came from, its From
 * (ADR-094, D3, amending ADR-093's 82a); a ship back's supplier where it
 * went, its To (ADR-098, R8). Null for a partner at neither end, whom
 * the movement was for, which For names where no document is: a
 * sample's recipient, its To reading "sample" (125), and the supplier of
 * a ship back undone, a correction whose From reads "counted in"
 * (ADR-098, R4).
 */
function endOf(reason: MovementReason): PartnerEnd | null {
  switch (reason) {
    case 'receipt':
      return 'from';
    case 'supplier_return':
      return 'to';
    default:
      return null;
  }
}

/** An item as a movement's row names it, today. */
interface ItemToday {
  productId: string;
  sku: string;
  productName: string;
  variantName: string | null;
  type: ProductType;
  unitOfMeasure: string;
}

/**
 * The page's items by the code's id, as they are today: the names, in the
 * locale given or the base names for null (ADR-056), the code (7a), the
 * type and the unit, for the few a page shows.
 */
async function itemsOf(
  tx: Tx,
  organizationId: string,
  variantIds: string[],
  locale: Locale | null,
): Promise<Map<string, ItemToday>> {
  if (variantIds.length === 0) return new Map();

  const shown = namesIn(locale, organizationId);
  const rows = await tx
    .select({
      id: productVariants.id,
      productId: products.id,
      sku: productVariants.sku,
      productName: shown.productName,
      variantName: shown.variantName,
      type: sql<ProductType>`${products.type}`,
      unitOfMeasure: productVariants.unitOfMeasure,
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
        inArray(productVariants.id, [...new Set(variantIds)]),
      ),
    );

  return new Map(rows.map(({ id, ...item }) => [id, item]));
}
