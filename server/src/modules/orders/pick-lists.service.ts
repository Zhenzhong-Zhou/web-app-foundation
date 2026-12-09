import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { sql } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import { recordContext } from '../../core/audit/audit-context';
import { todayOf } from '../../core/organizations/time-zone';
import {
  type LotExpiry,
  type orders,
  pickListLines,
  pickLists,
} from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { refuseHolderPlaces } from '../locations/holder-places';
import { itemName, namesIn } from '../stock/item-name';
import { placedLotCandidates, untrackedByPlace } from '../stock/lot-allocation';
import { placesToPick } from '../stock/pick-places';
import { pathsOf } from '../stock/place-paths';
import type { Tx } from '../stock/stock.service';
import { trackedVariants } from '../stock/tracked-variants';
import type { PrintPickListDto } from './dto/pick-list.dto';
import type { PickList } from './dto/pick-list-response.dto';
import { loadOrder } from './load-order';
import { requestedLines } from './order-line-lookup';
import { pickListOf } from './pick-lists';
import { minDaysLeftOf, shipFromRows } from './ship-from';

/** A print as its PDF draws it (ADR-097, R6). */
export interface PickListPrint {
  id: string;
  number: number;
  printedAt: Date;
  /** Whoever prints it reads it: one language, theirs (5a). */
  language: Locale;
  order: {
    number: string;
    partnerName: string;
    pickingNote: string | null;
    /**
     * The customer's minimum shelf life in days, as it stands when the
     * list is drawn, as the picking note is read (ADR-097, 2a); null for
     * none.
     */
    minDaysLeft: number | null;
  };
  /** The place picked from, its path above it, and whether it is a site. */
  place: { name: string; path: string[]; hasPlacesInside: boolean };
  /** The print before it, which this one replaces; null for the first. */
  replaces: { number: number; printedAt: Date } | null;
  lines: PickListPrintLine[];
  /** What of each line could not be picked when it was printed. */
  missing: {
    sku: string;
    description: string;
    unitOfMeasure: string;
    covered: string;
    outstanding: string;
  }[];
}

export interface PickListPrintLine {
  /** The shelf, by its names below the place picked from. */
  shelf: string[];
  sku: string;
  description: string;
  unitOfMeasure: string;
  lotCode: string | null;
  expiresAt: string | null;
  expiry: LotExpiry | null;
  quantity: string;
}

/**
 * A sale's pick list (ADR-097, R6 to R8): printed from a place, stored
 * with its lines, every print kept, and drawn again as it was printed.
 */
@Injectable()
export class PickListsService {
  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * A print of what can ship now from the place chosen (ADR-097, R6),
   * worked out as Ship works it: what this order may take there of each
   * line still to ship (shipFromRows, Ship from's own figures), its lots
   * earliest expiry first, the expired never, nor one under the
   * customer's minimum shelf life (2a), each on its own shelf in
   * path order (placedLotCandidates), and stock with no lot shelf by
   * shelf (untrackedByPlace). What of a line cannot be picked is stored
   * beside it, for the list to say at its top.
   *
   * The order is locked first, so two prints at once are numbered one
   * after the other. Audited by its number and place, never its lines.
   */
  async print(
    orderId: string,
    input: PrintPickListDto,
    actorId: string,
  ): Promise<PickList> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      // A place sent in a body is checked first (ADR-099, R1).
      await refuseHolderPlaces(tx, organizationId, [input.fromLocationId]);
      const order = await loadOrder(tx, organizationId, orderId);
      assertPickable(order);
      if (!(await stillToShip(tx, organizationId, orderId)))
        throw nothingLeft();

      const shelves = await placesToPick(
        tx,
        organizationId,
        input.fromLocationId,
      );
      const today = await todayOf(tx, organizationId);
      // No lot under the customer's minimum is listed (ADR-097, 2a).
      const minDaysLeft = await minDaysLeftOf(tx, organizationId, orderId);
      // A new print lists what can ship now, whatever the last one said.
      const rows = (
        await shipFromRows(
          tx,
          organizationId,
          orderId,
          today,
          null,
          minDaysLeft,
        )
      ).filter((row) => row.location_id === input.fromLocationId);

      if (rows.length === 0) throw nothingToPick();

      const figures = await figuresOf(tx, rows);
      if (!figures.some((figure) => figure.picks)) throw nothingToPick();

      const lines = await requestedLines(
        tx,
        organizationId,
        orderId,
        figures.map((figure) => figure.lineId),
      );
      const tracked = await trackedVariants(
        tx,
        organizationId,
        lines.map((line) => line.variantId),
      );
      const shelfOrder = new Map(shelves.map((id, index) => [id, index]));

      const takes: {
        lineIndex: number;
        lotId: string | null;
        locationId: string;
        quantity: string;
      }[] = [];

      for (const [lineIndex, figure] of figures.entries()) {
        if (!figure.picks) continue;
        const line = lines.find((each) => each.id === figure.lineId)!;
        const from = {
          organizationId,
          variantId: line.variantId,
          locationId: input.fromLocationId,
          walk: true,
          minDaysLeft,
          quantity: figure.canShip,
        };

        if (tracked.has(line.variantId)) {
          const { candidates } = await placedLotCandidates(tx, from);
          for (const candidate of candidates.filter((each) => each.taken)) {
            takes.push({
              lineIndex,
              lotId: candidate.lotId,
              locationId: candidate.locationId,
              quantity: candidate.take,
            });
          }
        } else {
          const { takes: piles } = await untrackedByPlace(tx, from);
          for (const pile of piles) {
            takes.push({ lineIndex, lotId: null, ...pile });
          }
        }
      }

      // By shelf in path order, then in the order's line order, each
      // line's lots as the pick took them: one walk misses nothing.
      const ordered = takes
        .map((take, index) => ({ take, index }))
        .sort(
          (a, b) =>
            (shelfOrder.get(a.take.locationId) ?? 0) -
              (shelfOrder.get(b.take.locationId) ?? 0) ||
            a.take.lineIndex - b.take.lineIndex ||
            a.index - b.index,
        );

      const [print] = await tx
        .insert(pickLists)
        .values({
          organizationId,
          orderId,
          locationId: input.fromLocationId,
          number: sql`(
            select coalesce(max(pl.number), 0) + 1
            from pick_lists pl
            where pl.organization_id = ${organizationId}::uuid
              and pl.order_id = ${orderId}::uuid
          )`,
          createdBy: actorId,
        })
        .returning();

      await tx.insert(pickListLines).values([
        ...ordered.map(({ take }, index) => ({
          organizationId,
          pickListId: print.id,
          orderLineId: figures[take.lineIndex].lineId,
          lotId: take.lotId,
          locationId: take.locationId,
          quantity: take.quantity,
          position: index + 1,
        })),
        // What could not be picked, after the lines, with no shelf.
        ...figures
          .filter((figure) => figure.missing !== null)
          .map((figure, index) => ({
            organizationId,
            pickListId: print.id,
            orderLineId: figure.lineId,
            lotId: null,
            locationId: null,
            quantity: figure.missing!,
            position: ordered.length + index + 1,
          })),
      ]);

      // Which print and from where, by reference (ADR-076); never its
      // lines, which the print keeps.
      recordContext({
        number: String(print.number),
        locationId: input.fromLocationId,
      });

      return pickListOf(tx, organizationId, {
        id: print.id,
        number: print.number,
        createdAt: print.createdAt,
        locationId: print.locationId,
      });
    });
  }

  /**
   * A print as it was printed, for its PDF: its lines in printed order,
   * each item named in the reader's language or else its own (5a), each
   * shelf by its names below the place picked from.
   */
  async read(
    orderId: string,
    pickListId: string,
    language: Locale,
  ): Promise<PickListPrint> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const org = sql`${organizationId}::uuid`;
      const [header] = (
        await tx.execute<{
          id: string;
          number: number;
          created_at: string;
          location_id: string;
          place_name: string;
          has_places_inside: boolean;
          order_number: string;
          partner_name: string;
          picking_note: string | null;
          min_days_left: number | null;
          replaces_number: number | null;
          replaces_at: string | null;
        }>(sql`
          select
            pl.id, pl.number, pl.created_at, pl.location_id,
            loc.name as place_name,
            exists (
              select 1 from locations c
              where c.parent_id = loc.id
                and c.organization_id = ${org}
            ) as has_places_inside,
            o.number as order_number,
            p.name as partner_name,
            o.picking_note,
            p.min_days_left,
            before.number as replaces_number,
            before.created_at as replaces_at
          from pick_lists pl
          join orders o
            on o.id = pl.order_id
            and o.organization_id = ${org}
          join partners p
            on p.id = o.partner_id
            and p.organization_id = ${org}
          join locations loc
            on loc.id = pl.location_id
            and loc.organization_id = ${org}
          left join pick_lists before
            on before.order_id = pl.order_id
            and before.number = pl.number - 1
            and before.organization_id = ${org}
          where pl.organization_id = ${org}
            and pl.order_id = ${orderId}::uuid
            and pl.id = ${pickListId}::uuid
        `)
      ).rows;

      if (!header) {
        throw new NotFoundException(
          t({
            id: 'orders.pickList.notFound',
            defaultMessage:
              'No such pick list on this order. Print one from the order’s page.',
          }),
        );
      }

      const shown = namesIn(language, organizationId, {
        product: 'pr',
        variant: 'pv',
      });
      const item = sql`
        join order_lines ol
          on ol.id = pll.order_line_id
          and ol.organization_id = ${org}
        join product_variants pv
          on pv.id = ol.variant_id
          and pv.organization_id = ${org}
        join products pr
          on pr.id = pv.product_id
          and pr.organization_id = ${org}
      `;

      const { rows: lines } = await tx.execute<{
        location_id: string;
        shelf_name: string;
        sku: string;
        product_name: string;
        variant_name: string | null;
        unit_of_measure: string;
        lot_code: string | null;
        expires_at: string | null;
        expiry: LotExpiry | null;
        quantity: string;
      }>(sql`
        select
          pll.location_id,
          loc.name as shelf_name,
          ol.sku,
          ${shown.productName} as product_name,
          ${shown.variantName} as variant_name,
          pv.unit_of_measure,
          lt.code as lot_code,
          lt.expires_at,
          lt.expiry,
          pll.quantity::text as quantity
        from pick_list_lines pll
        ${item}
        join locations loc
          on loc.id = pll.location_id
          and loc.organization_id = ${org}
        left join lots lt
          on lt.id = pll.lot_id
          and lt.organization_id = ${org}
        where pll.organization_id = ${org}
          and pll.pick_list_id = ${pickListId}::uuid
          and pll.location_id is not null
        order by pll.position
      `);

      const { rows: missing } = await tx.execute<{
        sku: string;
        product_name: string;
        variant_name: string | null;
        unit_of_measure: string;
        covered: string;
        outstanding: string;
      }>(sql`
        select
          ol.sku,
          ${shown.productName} as product_name,
          ${shown.variantName} as variant_name,
          pv.unit_of_measure,
          picked.covered::numeric(18, 4)::text as covered,
          (picked.covered + pll.quantity)::numeric(18, 4)::text as outstanding
        from pick_list_lines pll
        ${item}
        cross join lateral (
          select coalesce(sum(p.quantity), 0) as covered
          from pick_list_lines p
          where p.organization_id = ${org}
            and p.pick_list_id = pll.pick_list_id
            and p.order_line_id = pll.order_line_id
            and p.location_id is not null
        ) picked
        where pll.organization_id = ${org}
          and pll.pick_list_id = ${pickListId}::uuid
          and pll.location_id is null
        order by pll.position
      `);

      const paths = await pathsOf(tx, organizationId, [
        header.location_id,
        ...lines.map((line) => line.location_id),
      ]);
      const placePath = paths.get(header.location_id) ?? [];
      // Below the place picked from: its own name and those above it are
      // at the list's top, so a shelf reads "Zone A › Shelf 1".
      const below = (locationId: string, name: string) =>
        locationId === header.location_id
          ? [name]
          : [
              ...(paths.get(locationId) ?? []).slice(placePath.length + 1),
              name,
            ];

      return {
        id: header.id,
        number: header.number,
        printedAt: new Date(header.created_at),
        language,
        order: {
          number: header.order_number,
          partnerName: header.partner_name,
          pickingNote: header.picking_note,
          minDaysLeft: header.min_days_left,
        },
        place: {
          name: header.place_name,
          path: placePath,
          hasPlacesInside: header.has_places_inside,
        },
        replaces:
          header.replaces_number !== null && header.replaces_at !== null
            ? {
                number: header.replaces_number,
                printedAt: new Date(header.replaces_at),
              }
            : null,
        lines: lines.map((line) => ({
          shelf: below(line.location_id, line.shelf_name),
          sku: line.sku,
          description: itemName(line.product_name, line.variant_name),
          unitOfMeasure: line.unit_of_measure,
          lotCode: line.lot_code,
          expiresAt: line.expires_at,
          expiry: line.expiry,
          quantity: line.quantity,
        })),
        missing: missing.map((row) => ({
          sku: row.sku,
          description: itemName(row.product_name, row.variant_name),
          unitOfMeasure: row.unit_of_measure,
          covered: row.covered,
          outstanding: row.outstanding,
        })),
      };
    });
  }
}

/**
 * Only a confirmed sale is picked (ADR-097, R6), each refusal saying why
 * and what to do; one with nothing still to ship is refused after.
 */
function assertPickable(
  order: Pick<typeof orders.$inferSelect, 'direction' | 'status'>,
): void {
  if (order.direction !== 'sale') {
    throw new BadRequestException(
      t({
        id: 'orders.pickList.purchase',
        defaultMessage:
          'Only a sale has a pick list. A purchase is received, not picked.',
      }),
    );
  }
  if (order.status === 'draft') {
    throw new ConflictException(
      t({
        id: 'orders.pickList.draft',
        defaultMessage:
          'A draft order is not picked yet. Confirm it first, then print its pick list.',
      }),
    );
  }
  if (order.status === 'cancelled') {
    throw new ConflictException(
      t({
        id: 'orders.pickList.cancelled',
        defaultMessage: 'This order was cancelled, so nothing on it is picked.',
      }),
    );
  }
  if (order.status === 'fulfilled') throw nothingLeft();
}

/** Refused where every line has shipped or was closed short. */
const nothingLeft = () =>
  new ConflictException(
    t({
      id: 'orders.pickList.shipped',
      defaultMessage:
        'Everything on this order has shipped or was closed short, so there is nothing to pick.',
    }),
  );

const nothingToPick = () =>
  new ConflictException(
    t({
      id: 'orders.pickList.nothingHere',
      defaultMessage:
        'Nothing on this order can be picked there now. Choose another place to pick from, or receive more first.',
    }),
  );

/** Whether any line of the order is still to ship. */
async function stillToShip(
  tx: Tx,
  organizationId: string,
  orderId: string,
): Promise<boolean> {
  const [row] = (
    await tx.execute<{ still: boolean }>(sql`
      select exists (
        select 1 from order_lines ol
        where ol.organization_id = ${organizationId}::uuid
          and ol.order_id = ${orderId}::uuid
          and not ol.is_closed_short
          and ol.quantity_ordered > ol.quantity_fulfilled
      ) as still
    `)
  ).rows;
  return row.still;
}

/**
 * Each line's figures at the place, in SQL (ADR-025): whether it picks
 * anything, and what of it cannot be picked, null when nothing.
 */
async function figuresOf(
  tx: Tx,
  rows: { line_id: string; outstanding: string; can_ship: string }[],
): Promise<
  { lineId: string; canShip: string; picks: boolean; missing: string | null }[]
> {
  const values = sql.join(
    rows.map(
      (row, index) =>
        sql`(${index}::int, ${row.line_id}::uuid, ${row.outstanding}::numeric, ${row.can_ship}::numeric)`,
    ),
    sql`, `,
  );
  const { rows: figures } = await tx.execute<{
    line_id: string;
    can_ship: string;
    picks: boolean;
    missing: string | null;
  }>(sql`
    select
      v.line_id,
      v.can_ship::numeric(18, 4)::text as can_ship,
      v.can_ship > 0 as picks,
      case when v.outstanding > v.can_ship
        then (v.outstanding - v.can_ship)::numeric(18, 4)::text
      end as missing
    from (values ${values}) as v(position, line_id, outstanding, can_ship)
    order by v.position
  `);
  return figures.map((figure) => ({
    lineId: figure.line_id,
    canShip: figure.can_ship,
    picks: figure.picks,
    missing: figure.missing,
  }));
}
