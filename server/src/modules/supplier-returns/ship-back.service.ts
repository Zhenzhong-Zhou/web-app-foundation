import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { and, eq, type SQL, sql } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import { SHIP_BACK_UNDONE } from '../../common/movement-reasons';
import { readableQuantity } from '../../common/readable-quantity';
import { recordContext, recordPrevious } from '../../core/audit/audit-context';
import { todayOf } from '../../core/organizations/time-zone';
import type { Transaction } from '../../database/database.module';
import { isCheckViolation } from '../../database/errors';
import { orders, stockMovements, supplierReturns } from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { loadOrder, lockOrderCodes } from '../orders/load-order';
import { holdsSql, inVariantOrder } from '../stock/availability';
import { keepCodeFacts, lockCodes } from '../stock/code-facts';
import { notExpired } from '../stock/not-expired';
import { pathsOf, placesSeen } from '../stock/place-paths';
import { StockService } from '../stock/stock.service';
import { issuedByPlace, usableByItem } from '../stock/usable-stock';
import { movementsReversed } from '../stock/valuation';
import type {
  ShipBackDetailsDto,
  ShipBackDto,
  ShipBackPlaceDto,
  UndoShipBackDto,
} from './dto/ship-back.dto';
import type { SupplierReturnShipBack } from './dto/supplier-return-response.dto';
import { lockReturn, NO_SUCH_RETURN, statusPhrase } from './lock-open';

const uuid = (id: string) => sql`${id}::uuid`;

/** A line's need: the whole line, or one of its lots. */
type Need = {
  line_id: string;
  variant_id: string;
  sku: string;
  order_line_id: string | null;
  lot_id: string | null;
  lot_code: string | null;
  quantity: string;
  on_hand: string;
  /** Less on hand than it sends. */
  short: boolean;
  answer_wanted: string;
};

/** One pile a need may leave from, and what the server proposes from it. */
type Pile = {
  line_id: string;
  variant_id: string;
  sku: string;
  lot_id: string | null;
  lot_code: string | null;
  expires_at: string | null;
  expired: boolean;
  location_id: string;
  is_available: boolean;
  on_hand: string;
  quantity: string;
  /** Whether the server proposes any from it. */
  proposed: boolean;
};

/** A shelf the ship back takes from: a line's goods, or one lot's. */
interface Pick {
  lineId: string;
  variantId: string;
  sku: string;
  lotId: string | null;
  lotCode: string | null;
  locationId: string;
  quantity: string;
}

/** The return locked, as a ship back and its undo read it. */
type Locked = typeof supplierReturns.$inferSelect;

/** What one ship back carried, read again by its undo. */
type Movement = typeof stockMovements.$inferSelect;

/**
 * A line's goods, or a lot's, as a refusal names them: the lot where the
 * line is tracked, the item's code where it is not, by the words
 * `{tracked, select, yes {lot {lot}} other {{sku}}}` in each message.
 */
function what(sku: string, lotCode: string | null) {
  return { sku, lot: lotCode ?? '', tracked: lotCode ? 'yes' : 'no' };
}

/**
 * Ship back, its undo and its details (ADR-098, R3, R4): the goods leave,
 * each lot from the shelves named, as movements of their own reason that
 * name the return, its supplier read through it; and come back, each on
 * the shelf it left, at the value that left with it, if recorded by
 * mistake. `orders.ship`, whoever packs boxes.
 */
@Injectable()
export class ShipBackService {
  private readonly logger = new Logger(ShipBackService.name);

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly stock: StockService,
  ) {}

  /**
   * The shelves Ship back proposes, for its dialog: every pile of each
   * line's item, or of each of its lots, with what the server would take
   * from it, places marked not available first, where goods set apart
   * wait, then the fullest shelf. With them, each need's on hand and
   * whether it is short, as Ship back refuses by them, and whether the
   * organization ships nothing back without the supplier's return number
   * (10a), so the dialog says both before Ship back is pressed.
   */
  plan(
    supplierReturnId: string,
    seesPlaces: boolean,
  ): Promise<SupplierReturnShipBack> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const found = await tx
        .select({ id: supplierReturns.id })
        .from(supplierReturns)
        .where(
          and(
            eq(supplierReturns.organizationId, organizationId),
            eq(supplierReturns.id, supplierReturnId),
          ),
        );
      if (!found.length) throw new NotFoundException(NO_SUCH_RETURN());

      const piles = await pilesOf(tx, organizationId, supplierReturnId);
      const needs = await needsOf(tx, organizationId, supplierReturnId);
      const seen = await placesSeen(
        tx,
        organizationId,
        piles.map((pile) => pile.location_id),
        seesPlaces,
      );
      return {
        places: piles.map((pile) => ({
          lineId: pile.line_id,
          variantId: pile.variant_id,
          sku: pile.sku,
          lotId: pile.lot_id,
          lotCode: pile.lot_code,
          expiresAt: pile.expires_at,
          expired: pile.expired,
          locationId: pile.location_id,
          ...seen(pile.location_id),
          isAvailable: pile.is_available,
          onHand: pile.on_hand,
          quantity: pile.quantity,
        })),
        needs: needs.map((need) => ({
          lineId: need.line_id,
          lotId: need.lot_id,
          quantity: need.quantity,
          onHand: need.on_hand,
          short: need.short,
        })),
        shipBackNeedsSupplierReturnNumber: await needsSupplierNumber(
          tx,
          organizationId,
        ),
      };
    });
  }

  /**
   * Ship back (R3): one movement for each lot on each shelf, through
   * recordWithin, naming the return; the purchase line's Returned rises in
   * the same transaction; the return waits for its supplier, or closes
   * where every line wants Nothing (R5). Any lot and any place may go, an
   * expired lot and a place marked not available among them: this is their
   * way out.
   *
   * Refused before anything moves, in order: a return not open; one with
   * no supplier's return number where the organization ships nothing back
   * without it (10a), with its code, so the dialog leads to the field; a
   * line or lot with less on hand than the return sends, saying to edit
   * it first (shipped back once and whole, A3); shelves named that do not
   * cover the return exactly (400); a shelf holding less than asked; stock
   * issued to a run at its place; and usable stock a confirmed sale holds,
   * by the figures Ship out reads (assertTakeable's), naming the orders.
   */
  async shipBack(
    supplierReturnId: string,
    input: ShipBackDto,
    actorId: string,
  ): Promise<void> {
    const shipped = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const row = await lockReturn(tx, organizationId, supplierReturnId);
        if (row.status !== 'open') throw notOpen(row, 'ship');
        const order = row.orderId
          ? await loadOrder(tx, organizationId, row.orderId)
          : null;
        if (
          !row.supplierReturnNumber &&
          (await needsSupplierNumber(tx, organizationId))
        ) {
          throw new ConflictException(
            withCode(
              t({
                id: 'supplierReturns.shipBack.numberNeeded',
                defaultMessage:
                  'Add the supplier’s return number first. This organization ships nothing back without one.',
              }),
              ERROR_CODES.supplierReturnNumberNeeded,
            ),
          );
        }

        // A closed purchase reopens where a line goes back to be replaced
        // (ADR-098, R6, 3a), as a voided shipment reopens a closed sale
        // (ADR-046): it was closed on what arrived, and some of that is
        // now to come again, so every open line of it is coming again.
        const reopens =
          order?.status === 'fulfilled' &&
          (await toReplace(tx, organizationId, row.id));

        // The code's lock before its stock is read, its kept facts last
        // (ADR-095, 11a); the same lock the holds read under (lockProduct).
        // Every code on the purchase where it reopens, the return's among
        // them, since it is raised against that purchase's lines.
        let codes: string[];
        if (order && reopens) {
          codes = await lockOrderCodes(tx, organizationId, order.id);
        } else {
          codes = await codesOf(tx, organizationId, row.id);
          await lockCodes(tx, organizationId, codes);
        }

        const needs = await needsOf(tx, organizationId, row.id);
        const short = needs.find((need) => need.short);
        if (short) {
          throw new ConflictException(
            t(
              {
                id: 'supplierReturns.shipBack.lessOnHand',
                defaultMessage:
                  '{onHand, select, 0 {None of {tracked, select, yes {lot {lot}} other {{sku}}} is on hand} other {Only {onHand} of {tracked, select, yes {lot {lot}} other {{sku}}} {onHand, select, 1 {is} other {are}} on hand}}, and {number} sends back {quantity}. Edit the return to what leaves, then ship it back.',
              },
              {
                ...what(short.sku, short.lot_code),
                onHand: readableQuantity(short.on_hand),
                quantity: readableQuantity(short.quantity),
                number: row.number,
              },
            ),
          );
        }

        const picks = input.places
          ? await named(tx, organizationId, row, needs, input.places)
          : (await pilesOf(tx, organizationId, row.id))
              .filter((pile) => pile.proposed)
              .map((pile): Pick => ({
                lineId: pile.line_id,
                variantId: pile.variant_id,
                sku: pile.sku,
                lotId: pile.lot_id,
                lotCode: pile.lot_code,
                locationId: pile.location_id,
                quantity: pile.quantity,
              }));

        await assertShelves(tx, organizationId, picks);
        await assertNotIssued(tx, organizationId, picks);
        await assertNotHeld(tx, organizationId, picks);

        for (const pick of inVariantOrder(picks, (one) => one.variantId)) {
          await this.stock.recordWithin(
            tx,
            organizationId,
            {
              variantId: pick.variantId,
              lotId: pick.lotId,
              fromLocationId: pick.locationId,
              quantity: pick.quantity,
              reason: 'supplier_return',
              referenceType: 'supplier_return',
              referenceId: row.id,
            },
            actorId,
          );
        }

        // Summed in SQL (ADR-025): Received stays, Returned rises beside
        // it (A5), and what a line wants replaced with it (R6); a return
        // with no purchase has no line to raise.
        await returnedBy(tx, organizationId, row.id, '+', order?.number);

        // Every line wants Nothing: nothing will come of it, so it closes
        // with each line's answer said (R5).
        const nothingAsked = needs.every(
          (need) => need.answer_wanted === 'none',
        );
        if (nothingAsked) {
          await tx.execute(sql`
            update supplier_return_lines
            set answer = 'none'
            where organization_id = ${uuid(organizationId)}
              and supplier_return_id = ${uuid(row.id)}
          `);
        }

        const at = new Date();
        await tx
          .update(supplierReturns)
          .set({
            status: nothingAsked ? 'closed' : 'sent',
            closedAt: nothingAsked ? at : null,
            closedBy: nothingAsked ? actorId : null,
            ...details(input, row),
            shippedAt: at,
            shippedBy: actorId,
            undoneAt: null,
            undoneBy: null,
            undoReason: null,
          })
          .where(
            and(
              eq(supplierReturns.organizationId, organizationId),
              eq(supplierReturns.id, row.id),
            ),
          );

        // Part of the same transaction and the same audit row as the ship
        // back, which the purchase's History holds.
        if (order && reopens) {
          await tx
            .update(orders)
            .set({ status: 'confirmed' })
            .where(
              and(
                eq(orders.organizationId, organizationId),
                eq(orders.id, order.id),
              ),
            );
        }

        await keepCodeFacts(tx, organizationId, codes);
        return { row, picks, closed: nothingAsked, reopened: reopens };
      },
    );

    // What left, for History, as a list its reader's language joins.
    recordContext({
      items: shipped.picks.map((pick) => `${pick.sku} ${pick.quantity}`),
      ...(shipped.closed ? { closed: true } : {}),
      ...(shipped.reopened ? { purchaseReopened: true } : {}),
    });
    this.logger.log(`Supplier return ${shipped.row.number} shipped back`);
  }

  /**
   * Undo ship back (R4): a ship back recorded by mistake. An adjustment
   * that names the return for each movement the ship back wrote, back on
   * the shelf it left, at the value that left with it (valuation.ts,
   * shippedAt), stock that left with no lot before its code's lot tracking
   * started back so, then into the lot (ADR-094, Q3a). The purchase line's
   * Returned falls; the return is open again, its ship back kept, struck
   * through, with who undid it, when and why. Refused once the supplier's
   * answer is recorded: the answer is removed first.
   */
  async undo(
    supplierReturnId: string,
    input: UndoShipBackDto,
    actorId: string,
  ): Promise<void> {
    const undone = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const row = await lockReturn(tx, organizationId, supplierReturnId);

        const answered = await tx.execute(sql`
          select 1
          from supplier_return_lines
          where organization_id = ${uuid(organizationId)}
            and supplier_return_id = ${uuid(row.id)}
            and answer is not null
          limit 1
        `);
        if (answered.rows.length) {
          throw new ConflictException(
            t({
              id: 'supplierReturns.undo.answered',
              defaultMessage:
                'The supplier’s answer is already recorded. Remove the answer first, then undo.',
            }),
          );
        }
        if (row.status !== 'sent') throw notOpen(row, 'undo');
        const order = row.orderId
          ? await loadOrder(tx, organizationId, row.orderId)
          : null;

        const moved = await shippedBack(tx, organizationId, row.id);
        const codes = moved.map((movement) => movement.variantId);
        await lockCodes(tx, organizationId, codes);

        for (const movement of inVariantOrder(moved, (one) => one.variantId)) {
          await this.stock.recordWithin(
            tx,
            organizationId,
            {
              variantId: movement.variantId,
              lotId: movement.lotId,
              fromBefore: movement.lotId === null,
              toLocationId: movement.fromLocationId,
              quantity: movement.quantity,
              reason: 'adjustment',
              reasonDetail: SHIP_BACK_UNDONE,
              referenceType: 'supplier_return',
              referenceId: row.id,
              note: input.reason,
            },
            actorId,
          );
        }

        // The purchase stays open: what it still expects falls, and a
        // person closes it again (ADR-098, R6).
        await returnedBy(tx, organizationId, row.id, '-', order?.number);

        await tx
          .update(supplierReturns)
          .set({
            status: 'open',
            undoneAt: new Date(),
            undoneBy: actorId,
            undoReason: input.reason,
          })
          .where(
            and(
              eq(supplierReturns.organizationId, organizationId),
              eq(supplierReturns.id, row.id),
            ),
          );

        await keepCodeFacts(tx, organizationId, codes);
        return { row, moved };
      },
    );

    // What was put back, for History; the reason stays on the return,
    // never in the audit payload (ADR-018).
    recordContext({
      items: undone.moved.map(
        (movement) => `${movement.sku} ${movement.quantity}`,
      ),
    });
    this.logger.log(`Supplier return ${undone.row.number} ship back undone`);
  }

  /**
   * Edit shipment details (R3): the carrier, the tracking number and who
   * collected, given or corrected while the return is not cancelled, as a
   * shipment's are (ADR-097, S15a). Each sent is kept, an empty one
   * clearing it; each not sent stays.
   */
  async updateDetails(
    supplierReturnId: string,
    input: ShipBackDetailsDto,
  ): Promise<void> {
    const before = await this.tenantDb.transaction(
      async (tx, organizationId) => {
        const row = await lockReturn(tx, organizationId, supplierReturnId);
        if (row.status === 'cancelled') throw notOpen(row, 'details');

        await tx
          .update(supplierReturns)
          .set(details(input, row))
          .where(
            and(
              eq(supplierReturns.organizationId, organizationId),
              eq(supplierReturns.id, row.id),
            ),
          );
        return row;
      },
    );

    recordPrevious({
      carrier: before.carrier,
      trackingNumber: before.trackingNumber,
      collectedBy: before.collectedBy,
    });
  }
}

/** Why a return in this status cannot do this, saying what it is. */
function notOpen(row: Locked, doing: 'ship' | 'undo' | 'details') {
  return new ConflictException(
    t(
      {
        id: 'supplierReturns.shipBack.notOpen',
        defaultMessage:
          '{number} is {status}, so {doing, select, ship {it cannot be shipped back.} undo {there is no ship back to undo.} other {its shipment details can no longer be changed.}}',
      },
      { number: row.number, status: statusPhrase(row.status), doing },
    ),
  );
}

/**
 * Whether the organization ships nothing back without the supplier's
 * return number (ADR-098, 10a), off unless turned on.
 */
async function needsSupplierNumber(
  tx: Transaction,
  organizationId: string,
): Promise<boolean> {
  const [row] = (
    await tx.execute<{ needs: boolean }>(sql`
      select o.ship_back_needs_supplier_return_number as needs
      from organizations o
      where o.id = ${uuid(organizationId)}
    `)
  ).rows;
  return row?.needs ?? false;
}

/** The details sent, each kept, an empty one clearing it. */
function details(input: ShipBackDetailsDto, row: Locked) {
  return {
    carrier: input.carrier !== undefined ? input.carrier || null : row.carrier,
    trackingNumber:
      input.trackingNumber !== undefined
        ? input.trackingNumber || null
        : row.trackingNumber,
    collectedBy:
      input.collectedBy !== undefined
        ? input.collectedBy || null
        : row.collectedBy,
  };
}

/** The codes on a return's lines, for their locks. */
async function codesOf(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
): Promise<string[]> {
  const { rows } = await tx.execute<{ variant_id: string }>(sql`
    select distinct srl.variant_id
    from supplier_return_lines srl
    where srl.organization_id = ${uuid(organizationId)}
      and srl.supplier_return_id = ${uuid(supplierReturnId)}
  `);
  return rows.map((row) => row.variant_id);
}

/**
 * Each line's needs, a tracked line's one a lot, with what is on hand of
 * it anywhere, and whether that is less than it sends (compared in SQL).
 */
async function needsOf(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
): Promise<Need[]> {
  const org = uuid(organizationId);
  const { rows } = await tx.execute<Need>(sql`
    select n.line_id, n.variant_id, n.sku, n.order_line_id, n.lot_id,
      n.lot_code, n.quantity::text as quantity, n.answer_wanted,
      h.on_hand::numeric(18, 4)::text as on_hand,
      h.on_hand < n.quantity as short
    from (${needSql(organizationId, supplierReturnId)}) n
    cross join lateral (
      select coalesce(sum(sl.quantity), 0) as on_hand
      from stock_levels sl
      where sl.organization_id = ${org}
        and sl.variant_id = n.variant_id
        and sl.lot_id is not distinct from n.lot_id
    ) h
    order by n.line_id, n.lot_code
  `);
  return rows;
}

/** A return's needs: each untracked line whole, each lot of a tracked one. */
function needSql(organizationId: string, supplierReturnId: string): SQL {
  const org = uuid(organizationId);
  return sql`
    select srl.id as line_id, srl.variant_id, srl.sku, srl.order_line_id,
      srl.answer_wanted, lo.lot_id, l.code as lot_code,
      coalesce(lo.quantity, srl.quantity) as quantity
    from supplier_return_lines srl
    left join supplier_return_lots lo
      on lo.supplier_return_line_id = srl.id
      and lo.organization_id = ${org}
    left join lots l
      on l.id = lo.lot_id
      and l.organization_id = ${org}
    where srl.organization_id = ${org}
      and srl.supplier_return_id = ${uuid(supplierReturnId)}
  `;
}

/**
 * Every pile of each need, wherever it sits, and what the server proposes
 * from it: places marked not available first, where goods set apart wait,
 * then the fullest shelf, each taking what the ones before left to take.
 */
async function pilesOf(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
): Promise<Pile[]> {
  const org = uuid(organizationId);
  const today = await todayOf(tx, organizationId);
  const { rows } = await tx.execute<Pile>(sql`
    with piles as (
      select n.line_id, n.variant_id, n.sku, n.lot_id, n.lot_code,
        lt.expires_at::text as expires_at,
        not ${notExpired(today)} as expired,
        sl.location_id, loc.is_available, sl.quantity as on_hand,
        n.quantity as need,
        coalesce(sum(sl.quantity) over (
          partition by n.line_id, n.lot_id
          order by loc.is_available, sl.quantity desc, sl.location_id
          rows between unbounded preceding and 1 preceding
        ), 0) as before
      from (${needSql(organizationId, supplierReturnId)}) n
      join stock_levels sl
        on sl.organization_id = ${org}
        and sl.variant_id = n.variant_id
        and sl.lot_id is not distinct from n.lot_id
        and sl.quantity > 0
      join locations loc
        on loc.id = sl.location_id
        and loc.organization_id = ${org}
      left join lots lt
        on lt.id = sl.lot_id
        and lt.organization_id = ${org}
    )
    select p.line_id, p.variant_id, p.sku, p.lot_id, p.lot_code,
      p.expires_at, p.expired, p.location_id, p.is_available,
      p.on_hand::text as on_hand,
      least(p.on_hand, greatest(p.need - p.before, 0))
        ::numeric(18, 4)::text as quantity,
      p.need > p.before as proposed
    from piles p
    order by p.line_id, p.lot_code, p.is_available, p.on_hand desc,
      p.location_id
  `);
  return rows;
}

/**
 * The shelves the person named, held to the return (400): each a line of
 * it, a tracked line's with one of its lots and an untracked line's with
 * none; and each line or lot covered exactly, since a return is shipped
 * back once and whole (A3). The same lot at the same shelf twice is one.
 */
async function named(
  tx: Transaction,
  organizationId: string,
  row: Locked,
  needs: Need[],
  places: ShipBackPlaceDto[],
): Promise<Pick[]> {
  for (const place of places) {
    const need = needs.find(
      (one) =>
        one.line_id === place.lineId && one.lot_id === (place.lotId ?? null),
    );
    if (!need) {
      throw new BadRequestException(
        t(
          {
            id: 'supplierReturns.shipBack.notOnReturn',
            defaultMessage:
              'A shelf names a line or a lot that is not on {number}. Choose shelves again.',
          },
          { number: row.number },
        ),
      );
    }
  }

  const values = sql.join(
    places.map(
      (place) =>
        sql`(${place.lineId}::uuid, ${place.lotId ?? null}::uuid, ${place.locationId}::uuid, ${place.quantity}::numeric)`,
    ),
    sql`, `,
  );
  const { rows: covered } = await tx.execute<{
    sku: string;
    lot_code: string | null;
    picked: string;
    quantity: string;
  }>(sql`
    select n.sku, n.lot_code,
      coalesce(sum(p.quantity), 0)::numeric(18, 4)::text as picked,
      n.quantity::text as quantity
    from (${needSql(organizationId, row.id)}) n
    left join (values ${values}) as p(line_id, lot_id, location_id, quantity)
      on p.line_id = n.line_id
      and p.lot_id is not distinct from n.lot_id
    group by n.line_id, n.lot_id, n.sku, n.lot_code, n.quantity
    having coalesce(sum(p.quantity), 0) <> n.quantity
    limit 1
  `);
  const [off] = covered;
  if (off) {
    throw new BadRequestException(
      t(
        {
          id: 'supplierReturns.shipBack.notCovered',
          defaultMessage:
            'The shelves chosen for {tracked, select, yes {lot {lot}} other {{sku}}} add up to {picked}, and {number} sends back {quantity}. Choose shelves for exactly that, or edit the return first.',
        },
        {
          ...what(off.sku, off.lot_code),
          picked: readableQuantity(off.picked),
          quantity: readableQuantity(off.quantity),
          number: row.number,
        },
      ),
    );
  }

  const { rows } = await tx.execute<{
    line_id: string;
    variant_id: string;
    sku: string;
    lot_id: string | null;
    lot_code: string | null;
    location_id: string;
    quantity: string;
  }>(sql`
    select n.line_id, n.variant_id, n.sku, n.lot_id, n.lot_code,
      p.location_id, sum(p.quantity)::numeric(18, 4)::text as quantity
    from (${needSql(organizationId, row.id)}) n
    join (values ${values}) as p(line_id, lot_id, location_id, quantity)
      on p.line_id = n.line_id
      and p.lot_id is not distinct from n.lot_id
    group by n.line_id, n.variant_id, n.sku, n.lot_id, n.lot_code,
      p.location_id
    order by n.line_id, n.lot_code, p.location_id
  `);
  return rows.map((pick) => ({
    lineId: pick.line_id,
    variantId: pick.variant_id,
    sku: pick.sku,
    lotId: pick.lot_id,
    lotCode: pick.lot_code,
    locationId: pick.location_id,
    quantity: pick.quantity,
  }));
}

/** The picks as a VALUES list, every table aliased by the caller. */
function picksSql(picks: Pick[]): SQL {
  return sql.join(
    picks.map(
      (pick) =>
        sql`(${pick.variantId}::uuid, ${pick.sku}, ${pick.lotId}::uuid, ${pick.lotCode}::text, ${pick.locationId}::uuid, ${pick.quantity}::numeric)`,
    ),
    sql`, `,
  );
}

/** A place as a refusal names it: its path (design language, "Numbers"). */
async function placeNamed(
  tx: Transaction,
  organizationId: string,
  locationId: string,
): Promise<string> {
  const [place] = (
    await tx.execute<{ name: string }>(sql`
      select l.name from locations l
      where l.organization_id = ${uuid(organizationId)}
        and l.id = ${uuid(locationId)}
    `)
  ).rows;
  const path = (await pathsOf(tx, organizationId, [locationId])).get(
    locationId,
  );
  return [...(path ?? []), place?.name ?? ''].join(' › ');
}

/** Refused where a shelf holds less than it is asked for (R3). */
async function assertShelves(
  tx: Transaction,
  organizationId: string,
  picks: Pick[],
): Promise<void> {
  if (!picks.length) return;
  const org = uuid(organizationId);
  const { rows } = await tx.execute<{
    sku: string;
    lot_code: string | null;
    location_id: string;
    on_hand: string;
    quantity: string;
  }>(sql`
    select p.sku, p.lot_code, p.location_id,
      coalesce(sl.quantity, 0)::numeric(18, 4)::text as on_hand,
      p.quantity::numeric(18, 4)::text as quantity
    from (values ${picksSql(picks)})
      as p(variant_id, sku, lot_id, lot_code, location_id, quantity)
    left join stock_levels sl
      on sl.organization_id = ${org}
      and sl.variant_id = p.variant_id
      and sl.location_id = p.location_id
      and sl.lot_id is not distinct from p.lot_id
    where coalesce(sl.quantity, 0) < p.quantity
    limit 1
  `);
  const [short] = rows;
  if (!short) return;
  throw new ConflictException(
    t(
      {
        id: 'supplierReturns.shipBack.shelfShort',
        defaultMessage:
          '{place} holds {onHand} of {tracked, select, yes {lot {lot}} other {{sku}}}, not {quantity}. Choose shelves again; nothing moved.',
      },
      {
        ...what(short.sku, short.lot_code),
        place: await placeNamed(tx, organizationId, short.location_id),
        onHand: readableQuantity(short.on_hand),
        quantity: readableQuantity(short.quantity),
      },
    ),
  );
}

/**
 * Refused where it would take stock a released run was issued at that
 * place (R3), at any place, marked available or not: what is left there
 * not expired must still cover what the runs there were issued and have
 * not consumed (issuedByPlace, the usable rule's own figure).
 */
async function assertNotIssued(
  tx: Transaction,
  organizationId: string,
  picks: Pick[],
): Promise<void> {
  if (!picks.length) return;
  const org = uuid(organizationId);
  const today = await todayOf(tx, organizationId);
  const variants = sql`(${sql.join(
    [...new Set(picks.map((pick) => pick.variantId))].map(uuid),
    sql`, `,
  )})`;
  const { rows } = await tx.execute<{
    sku: string;
    location_id: string;
    issued: string;
    takeable: string;
    run: string;
  }>(sql`
    with taken as (
      select p.variant_id, p.sku, p.location_id,
        sum(p.quantity) filter (where ${notExpired(today)}) as unexpired
      from (values ${picksSql(picks)})
        as p(variant_id, sku, lot_id, lot_code, location_id, quantity)
      left join lots lt
        on lt.id = p.lot_id
        and lt.organization_id = ${org}
      group by p.variant_id, p.sku, p.location_id
    ),
    there as (
      select sl.variant_id, sl.location_id,
        coalesce(sum(sl.quantity) filter (where ${notExpired(today)}), 0)
          as unexpired
      from stock_levels sl
      left join lots lt
        on lt.id = sl.lot_id
        and lt.organization_id = ${org}
      where sl.organization_id = ${org}
        and sl.variant_id in ${variants}
      group by sl.variant_id, sl.location_id
    )
    select k.sku, k.location_id,
      i.quantity::numeric(18, 4)::text as issued,
      greatest(h.unexpired - i.quantity, 0)::numeric(18, 4)::text
        as takeable,
      (
        -- A run is named by its reference, or by what it makes where it
        -- has none.
        select coalesce(po.reference, out.sku)
        from production_orders po
        join product_variants out
          on out.id = po.output_variant_id
          and out.organization_id = ${org}
        join production_order_lines pol
          on pol.production_order_id = po.id
          and pol.organization_id = ${org}
        where po.organization_id = ${org}
          and po.status = 'released'
          and po.location_id = k.location_id
          and pol.component_variant_id = k.variant_id
          and pol.supply_type = 'stocked'
        order by po.reference
        limit 1
      ) as run
    from taken k
    join there h
      on h.variant_id = k.variant_id and h.location_id = k.location_id
    join (${issuedByPlace(organizationId, variants)}) i
      on i.variant_id = k.variant_id and i.location_id = k.location_id
    where k.unexpired > 0
      and i.quantity > 0
      and h.unexpired - k.unexpired < i.quantity
    limit 1
  `);
  const [issued] = rows;
  if (!issued) return;
  throw new ConflictException(
    t(
      {
        id: 'supplierReturns.shipBack.issued',
        defaultMessage:
          'Only {takeable} of {sku} can go from {place}: {issued} {issued, select, 1 {is} other {are}} issued to run {run}. Choose another shelf, or close the run first.',
      },
      {
        sku: issued.sku,
        place: await placeNamed(tx, organizationId, issued.location_id),
        issued: readableQuantity(issued.issued),
        takeable: readableQuantity(issued.takeable),
        run: issued.run,
      },
    ),
  );
}

/**
 * Refused where it would take usable stock a confirmed sale holds (R3),
 * by the figures Ship out reads (assertTakeable's): the usable part of
 * what leaves, at places marked available and not expired, may be no more
 * than the usable stock nobody holds. Expired stock and stock at a place
 * not available hold nothing, so they always go. Names the orders that
 * would go short, the latest confirmed first, as the holds share out.
 */
async function assertNotHeld(
  tx: Transaction,
  organizationId: string,
  picks: Pick[],
): Promise<void> {
  if (!picks.length) return;
  const org = uuid(organizationId);
  const today = await todayOf(tx, organizationId);
  const variants = sql`(${sql.join(
    [...new Set(picks.map((pick) => pick.variantId))].map(uuid),
    sql`, `,
  )})`;
  const { rows } = await tx.execute<{
    variant_id: string;
    sku: string;
    lots: string[];
    takeable: string;
    held: string;
    gap: string;
  }>(sql`
    with taken as (
      select p.variant_id, p.sku,
        sum(p.quantity) as usable,
        array_remove(array_agg(distinct p.lot_code), null) as lots
      from (values ${picksSql(picks)})
        as p(variant_id, sku, lot_id, lot_code, location_id, quantity)
      join locations loc
        on loc.id = p.location_id
        and loc.organization_id = ${org}
        and loc.is_available
      left join lots lt
        on lt.id = p.lot_id
        and lt.organization_id = ${org}
      where ${notExpired(today)}
      group by p.variant_id, p.sku
    ),
    holds as (
      select h.variant_id, sum(h.held) as held
      from (${holdsSql(organizationId, today, variants)}) h
      group by h.variant_id
    )
    select k.variant_id, k.sku, k.lots,
      greatest(coalesce(s.usable, 0) - h.held, 0)::numeric(18, 4)::text
        as takeable,
      h.held::numeric(18, 4)::text as held,
      (k.usable - greatest(coalesce(s.usable, 0) - h.held, 0))::text as gap
    from taken k
    join holds h on h.variant_id = k.variant_id
    left join (${usableByItem(organizationId, today, variants)}) s
      on s.variant_id = k.variant_id
    where h.held > 0
      and k.usable > coalesce(s.usable, 0) - h.held
    order by k.sku
    limit 1
  `);
  const [held] = rows;
  if (!held) return;

  // The lines that go short first: the latest confirmed, as the holds
  // share out earliest first (holdsSql), until the gap is covered.
  const { rows: orders } = await tx.execute<{ number: string }>(sql`
    select s.number
    from (
      select o.number, o.confirmed_at,
        coalesce(sum(h.held) over (
          order by o.confirmed_at desc, h.order_id desc, h.line_id desc
          rows between unbounded preceding and 1 preceding
        ), 0) as after
      from (${holdsSql(organizationId, today, sql`(${uuid(held.variant_id)})`)}) h
      join orders o on o.id = h.order_id and o.organization_id = ${org}
      where h.held > 0
    ) s
    where s.after < ${held.gap}::numeric
    group by s.number, s.confirmed_at
    order by s.confirmed_at desc
    limit 3
  `);

  throw new ConflictException(
    t(
      {
        id: 'supplierReturns.shipBack.held',
        defaultMessage:
          'Only {takeable} of {tracked, select, yes {{lots}} other {{sku}}} can go: {held} {held, select, 1 {is} other {are}} held for {orders}. Ship {count, select, one {that order} other {those orders}} first, or choose another lot.',
      },
      {
        sku: held.sku,
        lots: held.lots,
        tracked: held.lots.length ? 'yes' : 'no',
        takeable: readableQuantity(held.takeable),
        held: readableQuantity(held.held),
        orders: orders.map((order) => order.number),
        count: orders.length === 1 ? 'one' : 'other',
      },
    ),
  );
}

/**
 * The purchase lines' Returned, raised at Ship back or lowered at its
 * undo by what the return's lines send, in SQL (ADR-025), and with it
 * what a line that wants Replace sends back to be replaced, which comes
 * again on the same line (R6). The table's checks are translated: that
 * no line returns more than it received, and, at the undo, that no line
 * holds more received than it then expects, its replacement having come.
 */
async function returnedBy(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
  sign: '+' | '-',
  /** The purchase's number, for the undo's refusal. */
  number: string | undefined,
): Promise<void> {
  const org = uuid(organizationId);
  const by = sign === '+' ? sql`+` : sql`-`;
  try {
    await tx.execute(sql`
      update order_lines ol
      set quantity_returned = ol.quantity_returned ${by} srl.quantity,
        quantity_returned_to_replace = ol.quantity_returned_to_replace ${by}
          case when srl.answer_wanted = 'replace' then srl.quantity else 0 end
      from supplier_return_lines srl
      where srl.organization_id = ${org}
        and srl.supplier_return_id = ${uuid(supplierReturnId)}
        and srl.order_line_id = ol.id
        and ol.organization_id = ${org}
    `);
  } catch (error) {
    if (
      isCheckViolation(error, 'order_lines_returned_within_fulfilled_check')
    ) {
      throw new ConflictException(
        t({
          id: 'supplierReturns.shipBack.moreThanReceived',
          defaultMessage:
            'This would send back more of a line than its purchase received. Edit the return to what came, then ship it back.',
        }),
      );
    }
    if (
      sign === '-' &&
      isCheckViolation(error, 'order_lines_fulfilled_within_ordered_check')
    ) {
      throw new ConflictException(
        t(
          {
            id: 'supplierReturns.undo.replacementReceived',
            defaultMessage:
              'A replacement for these goods has already been received on {number}, so they did go back and the ship back stands. Record the supplier’s answer instead.',
          },
          { number: number ?? '' },
        ),
      );
    }
    throw error;
  }
}

/** Whether a line of the return wants its purchase line's goods replaced. */
async function toReplace(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
): Promise<boolean> {
  const { rows } = await tx.execute(sql`
    select 1
    from supplier_return_lines srl
    where srl.organization_id = ${uuid(organizationId)}
      and srl.supplier_return_id = ${uuid(supplierReturnId)}
      and srl.order_line_id is not null
      and srl.answer_wanted = 'replace'
    limit 1
  `);
  return rows.length > 0;
}

/**
 * The movements of the return's ship back standing now, the one its undo
 * reverses: movementsReversed's rule (valuation.ts), so the undo, the cost
 * it comes back at and a late cost's walk read the same ones.
 */
async function shippedBack(
  tx: Transaction,
  organizationId: string,
  supplierReturnId: string,
): Promise<Movement[]> {
  const reversed = movementsReversed(
    organizationId,
    sql`'supplier_return'::text`,
    uuid(supplierReturnId),
    sql`'ffffffff-ffff-7fff-bfff-ffffffffffff'::uuid`,
  );
  return tx
    .select()
    .from(stockMovements)
    .where(
      and(
        eq(stockMovements.organizationId, organizationId),
        sql`${stockMovements.id} in (${reversed})`,
      ),
    )
    .orderBy(stockMovements.variantId, stockMovements.id);
}
