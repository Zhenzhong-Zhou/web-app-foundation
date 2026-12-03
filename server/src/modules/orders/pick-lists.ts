import { ConflictException } from '@nestjs/common';
import { type SQL, sql } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import { readableQuantity } from '../../common/readable-quantity';
import type { LotExpiry } from '../../database/schema';
import { t } from '../../i18n/translate';
import { notExpired, shortDated } from '../stock/not-expired';
import { pathsOf } from '../stock/place-paths';
import type { Tx } from '../stock/stock.service';
import type { PickList } from './dto/pick-list-response.dto';

/** A print as stored: which of its order, when, and from where. */
export interface PrintHeader {
  id: string;
  number: number;
  createdAt: Date;
  locationId: string;
}

/**
 * The order's latest pick list (ADR-097, R8), by its number, or null when
 * none was printed. Read through the order's own index of its prints.
 */
export async function latestPrint(
  tx: Tx,
  organizationId: string,
  orderId: string,
): Promise<PrintHeader | null> {
  const [print] = (
    await tx.execute<{
      id: string;
      number: number;
      created_at: string;
      location_id: string;
    }>(sql`
      select pl.id, pl.number, pl.created_at, pl.location_id
      from pick_lists pl
      where pl.organization_id = ${organizationId}::uuid
        and pl.order_id = ${orderId}::uuid
      order by pl.number desc
      limit 1
    `)
  ).rows;

  return print
    ? {
        id: print.id,
        number: print.number,
        createdAt: new Date(print.created_at),
        locationId: print.location_id,
      }
    : null;
}

/**
 * A print as the API gives it: its place by name and path, for whoever
 * may ship, who may see places (S13a).
 */
export async function pickListOf(
  tx: Tx,
  organizationId: string,
  print: PrintHeader,
): Promise<PickList> {
  const [place] = (
    await tx.execute<{ name: string }>(sql`
      select l.name from locations l
      where l.organization_id = ${organizationId}::uuid
        and l.id = ${print.locationId}::uuid
    `)
  ).rows;
  const paths = await pathsOf(tx, organizationId, [print.locationId]);

  return {
    id: print.id,
    number: print.number,
    printedAt: print.createdAt,
    locationId: print.locationId,
    locationName: place.name,
    locationPath: paths.get(print.locationId) ?? [],
  };
}

/** A lot the print takes for one line, and what its shelf holds now. */
export interface FollowedLot {
  lineId: string;
  lotId: string;
  code: string;
  expiresAt: string | null;
  expiry: LotExpiry;
  locationId: string;
  quantity: string;
  onHand: string;
  shortBy: string | null;
  expired: boolean;
  shortDated: boolean;
}

/**
 * Whether a shipment standing since the print has carried the order's
 * item (ADR-097, R8, R14), and, given `before`, one made before then: the
 * one "since the print" test. Such a line is done with the print, so the
 * next Ship of what is left of it picks afresh, or by a new print, and
 * what that shipment differs from the print is not judged for it
 * (differencesOf). Each argument is SQL, so a query may pass its own
 * columns. Its aliases, `s`, `sm` and `p`, are its own.
 */
export function carriedSinceThePrint(
  organizationId: string,
  of: { orderId: SQL; variantId: SQL; printId: SQL; before?: SQL },
): SQL {
  const org = sql`${organizationId}::uuid`;
  return sql`exists (
    select 1
    from shipments s
    join stock_movements sm
      on sm.organization_id = ${org}
      and sm.reference_type = 'shipment'
      and sm.reference_id = s.id
      and sm.variant_id = ${of.variantId}
    where s.organization_id = ${org}
      and s.order_id = ${of.orderId}
      and s.created_at > (
        select p.created_at from pick_lists p
        where p.organization_id = ${org}
          and p.id = ${of.printId}
      )
      and s.voided_at is null
      ${of.before ? sql`and s.created_at < ${of.before}` : sql``}
  )`;
}

/**
 * A print's rows for the lines it still holds (ADR-097, R8, R14): each
 * row of the print joined to its order line as `pll` and `ol`, where no
 * shipment standing since the print has carried the line's item
 * (carriedSinceThePrint). Read by followedLines and coveredLines alike.
 */
function sinceThePrint(
  organizationId: string,
  orderId: string,
  printId: string,
): SQL {
  const org = sql`${organizationId}::uuid`;
  return sql`
    pick_list_lines pll
    join order_lines ol
      on ol.id = pll.order_line_id
      and ol.organization_id = ${org}
    where pll.organization_id = ${org}
      and pll.pick_list_id = ${printId}::uuid
      and not ${carriedSinceThePrint(organizationId, {
        orderId: sql`${orderId}::uuid`,
        variantId: sql`ol.variant_id`,
        printId: sql`${printId}::uuid`,
      })}
  `;
}

/**
 * The lot lines of a print that Ship still follows (ADR-097, R8), as a
 * query to select from: each row the print's line, lot, shelf, quantity
 * and position, with the line's item. Written once, for the lots Ship
 * takes (lotsToFollow) and the print's total that Ship from gives
 * (shipFromRows), so the two cannot disagree on which lines a print
 * covers.
 *
 * A line that a shipment standing since the print has carried is done
 * with it (sinceThePrint). Stock with no lot is printed and never
 * followed: it is taken shelf by shelf in path order, as the print listed
 * it, and no recall reads which.
 */
export function followedLines(
  organizationId: string,
  orderId: string,
  printId: string,
): SQL {
  return sql`
    select
      pll.order_line_id,
      pll.lot_id,
      pll.location_id,
      pll.quantity,
      pll.position,
      ol.variant_id
    from ${sinceThePrint(organizationId, orderId, printId)}
      and pll.lot_id is not null
  `;
}

/**
 * The order lines a print covers (ADR-097, R14), as a query to select
 * `order_line_id` from: those it has a picked row for, a lot on its shelf
 * or stock with no lot on its shelf, and that no shipment standing since
 * the print has carried (sinceThePrint). A row with neither lot nor
 * shelf, what could not be picked, covers nothing. Stock with no lot is
 * covered by its shelf's row, though Ship still takes it shelf by shelf
 * (followedLines), so a line of it never waits on a list it is on.
 * Written once, for Ship's rule (assertOnList), the list a shipment keeps
 * (coverFrom; R15) and Ship from's flag (shipFromRows).
 */
export function coveredLines(
  organizationId: string,
  orderId: string,
  printId: string,
): SQL {
  return sql`
    select distinct pll.order_line_id
    from ${sinceThePrint(organizationId, orderId, printId)}
      and pll.location_id is not null
  `;
}

/**
 * The organization's choice that Ship needs a pick list (ADR-097, R14),
 * off unless it was turned on.
 */
export async function shipNeedsPickList(
  tx: Tx,
  organizationId: string,
): Promise<boolean> {
  const [row] = (
    await tx.execute<{ ship_needs_pick_list: boolean }>(sql`
      select o.ship_needs_pick_list
      from organizations o
      where o.id = ${organizationId}::uuid
    `)
  ).rows;
  return row?.ship_needs_pick_list ?? false;
}

/** The latest print from the place chosen, and the lines it covers. */
export interface Cover {
  print: PrintHeader;
  /** The order lines it covers (coveredLines), by id. */
  lines: Set<string>;
}

/**
 * What the order's latest list covers (coveredLines), where it was
 * printed from the place chosen (ADR-097, R14, R15); null where none was
 * printed, or the latest from another place, which covers nothing here.
 * Read before a shipment exists, so its own lines do not count as shipped
 * since the print: Ship's rule (assertOnList) and the list a shipment
 * keeps both read it.
 */
export async function coverFrom(
  tx: Tx,
  organizationId: string,
  orderId: string,
  fromLocationId: string,
): Promise<Cover | null> {
  const print = await latestPrint(tx, organizationId, orderId);
  if (!print || print.locationId !== fromLocationId) return null;
  const { rows } = await tx.execute<{ order_line_id: string }>(
    coveredLines(organizationId, orderId, print.id),
  );
  return { print, lines: new Set(rows.map((row) => row.order_line_id)) };
}

/**
 * Ship's rule while the organization needs a pick list (ADR-097, R14), in
 * one place, which Ship calls while the switch is on: each line sent must
 * be covered (coverFrom) by the order's latest list, printed from the
 * place chosen. Refused, 409, nothing moved, naming the first line that
 * is not and carrying its id: with no list from here, print one; else
 * print again, or leave the line out. Fewer than the list is chosen lots,
 * which the line's cover allows.
 */
export async function assertOnList(
  tx: Tx,
  organizationId: string,
  cover: Cover | null,
  fromLocationId: string,
  lines: { id: string; sku: string }[],
): Promise<void> {
  if (lines.length === 0) return;
  const needed = (message: ReturnType<typeof t>, lineId: string) =>
    new ConflictException(
      withCode(message, ERROR_CODES.pickListNeeded, { lineId }),
    );

  if (!cover) {
    const [place] = (
      await tx.execute<{ name: string }>(sql`
        select l.name from locations l
        where l.organization_id = ${organizationId}::uuid
          and l.id = ${fromLocationId}::uuid
      `)
    ).rows;
    throw needed(
      t(
        {
          id: 'orders.pickList.needed',
          defaultMessage:
            'This organization ships from a printed pick list. Print one from {place} first, then ship.',
        },
        { place: place?.name ?? '' },
      ),
      lines[0].id,
    );
  }

  const missing = lines.find((line) => !cover.lines.has(line.id));
  if (missing) {
    throw needed(
      t(
        {
          id: 'orders.pickList.notOnList',
          defaultMessage:
            '{sku} is not on print {number}, or has shipped since it was printed. Print the list again, or leave {sku} out to ship the other lines.',
        },
        { sku: missing.sku, number: cover.print.number },
      ),
      missing.id,
    );
  }
}

/**
 * The lots of a print that Ship still follows (followedLines): each lot
 * on its shelf, in printed order, with what the shelf holds of it now,
 * the gap where it holds less, and whether it has expired since, by
 * usable stock's own test (notExpired); and, with the customer's minimum
 * shelf life, whether it has fewer days left than that now (shortDated;
 * 2a), which Ship still takes as printed, as a lot chosen by hand (A8).
 */
export async function lotsToFollow(
  tx: Tx,
  organizationId: string,
  orderId: string,
  print: PrintHeader,
  today: string,
  minDaysLeft: number | null,
): Promise<FollowedLot[]> {
  const org = sql`${organizationId}::uuid`;
  const { rows } = await tx.execute<{
    line_id: string;
    lot_id: string;
    code: string;
    expires_at: string | null;
    expiry: LotExpiry;
    location_id: string;
    quantity: string;
    on_hand: string;
    short_by: string | null;
    expired: boolean;
    short_dated: boolean;
  }>(sql`
    select
      pll.order_line_id as line_id,
      pll.lot_id,
      lt.code,
      lt.expires_at,
      lt.expiry,
      pll.location_id,
      pll.quantity::text as quantity,
      coalesce(sl.quantity, 0)::numeric(18, 4)::text as on_hand,
      case when coalesce(sl.quantity, 0) < pll.quantity
        then (pll.quantity - coalesce(sl.quantity, 0))::numeric(18, 4)::text
      end as short_by,
      not ${notExpired(today)} as expired,
      ${
        minDaysLeft
          ? sql`${notExpired(today)} and ${shortDated(today, minDaysLeft)}`
          : sql`false`
      } as short_dated
    from (${followedLines(organizationId, orderId, print.id)}) pll
    join lots lt
      on lt.id = pll.lot_id
      and lt.organization_id = ${org}
    left join stock_levels sl
      on sl.organization_id = ${org}
      and sl.variant_id = pll.variant_id
      and sl.location_id = pll.location_id
      and sl.lot_id = pll.lot_id
    order by pll.position
  `);

  return rows.map((row) => ({
    lineId: row.line_id,
    lotId: row.lot_id,
    code: row.code,
    expiresAt: row.expires_at,
    expiry: row.expiry,
    locationId: row.location_id,
    quantity: row.quantity,
    onHand: row.on_hand,
    shortBy: row.short_by,
    expired: row.expired,
    shortDated: row.short_dated,
  }));
}

/**
 * What a print lists for one line, its followed lots summed, and whether
 * a quantity is that, both in SQL (ADR-025): Ship's check of the quantity
 * sent (printedPick) and the preview's flag (`asPrinted`) alike.
 */
export async function printedTotal(
  tx: Tx,
  lots: Pick<FollowedLot, 'quantity'>[],
  quantity: string,
): Promise<{ printed: string; matches: boolean }> {
  const values = sql.join(
    lots.map((lot) => sql`(${lot.quantity}::numeric)`),
    sql`, `,
  );
  const [total] = (
    await tx.execute<{ printed: string; matches: boolean }>(sql`
      select
        sum(v.q)::numeric(18, 4)::text as printed,
        sum(v.q) = ${quantity}::numeric as matches
      from (values ${values}) as v(q)
    `)
  ).rows;
  return total;
}

/**
 * The lots Ship takes for a line sent with none chosen, where the print
 * it follows lists the line (ADR-097, R8): exactly the print's, each from
 * its shelf, never another silently. Refused, nothing moved, where a lot
 * has expired since or its shelf holds less than printed, naming the lot
 * and the gap, and where the quantity sent is not what the print lists
 * for the line; lots chosen by hand settle either. The refusal carries
 * the line, for the dialog to open its Choose lots.
 */
export async function printedPick(
  tx: Tx,
  print: PrintHeader,
  line: { id: string; sku: string },
  quantity: string,
  lots: FollowedLot[],
): Promise<{ lotId: string; quantity: string; locationId: string }[]> {
  const changed = (message: ReturnType<typeof t>) =>
    new ConflictException(
      withCode(message, ERROR_CODES.pickListChanged, { lineId: line.id }),
    );

  for (const lot of lots) {
    if (lot.expired) {
      throw changed(
        t(
          {
            id: 'orders.pickList.lotExpired',
            defaultMessage:
              'Lot {code} has expired since print {number} was made. Choose lots for {sku}, or print the list again.',
          },
          { code: lot.code, number: print.number, sku: line.sku },
        ),
      );
    }
    if (lot.shortBy !== null) {
      throw changed(
        t(
          {
            id: 'orders.pickList.lotShort',
            defaultMessage:
              'Lot {code} has {onHand} left on its shelf, where print {number} says {quantity}: {shortBy} short. Choose lots for {sku}, or print the list again.',
          },
          {
            code: lot.code,
            onHand: readableQuantity(lot.onHand),
            number: print.number,
            quantity: readableQuantity(lot.quantity),
            shortBy: readableQuantity(lot.shortBy),
            sku: line.sku,
          },
        ),
      );
    }
  }

  const total = await printedTotal(tx, lots, quantity);

  if (!total.matches) {
    throw changed(
      t(
        {
          id: 'orders.pickList.otherQuantity',
          defaultMessage:
            'Print {number} lists {printed} of {sku}, not {quantity}. Ship {printed}, choose lots for {quantity}, or print the list again.',
        },
        {
          number: print.number,
          printed: readableQuantity(total.printed),
          sku: line.sku,
          quantity: readableQuantity(quantity),
        },
      ),
    );
  }

  return lots.map((lot) => ({
    lotId: lot.lotId,
    quantity: lot.quantity,
    locationId: lot.locationId,
  }));
}
