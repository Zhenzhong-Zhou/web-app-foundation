import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { ERROR_CODES, withCode } from '../../common/error-codes';
import { readableQuantity } from '../../common/readable-quantity';
import { recordContext } from '../../core/audit/audit-context';
import { documentLanguages } from '../../core/organizations/document-languages';
import { todayOf } from '../../core/organizations/time-zone';
import { isCheckViolation } from '../../database/errors';
import { assertOwnIds } from '../../database/own-ids';
import { locations, orderLines, shipments } from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { refuseHolderPlaces } from '../locations/holder-places';
import { assertTakeable, inVariantOrder } from '../stock/availability';
import { keepCodeFacts, lockCodes } from '../stock/code-facts';
import {
  allocateFefo,
  allocateUntracked,
  assertPickedLots,
  type PlacedLotCandidate,
  placedLotCandidates,
  placePickedLots,
  untrackedByPlace,
} from '../stock/lot-allocation';
import { shortDated } from '../stock/not-expired';
import { placesToPick } from '../stock/pick-places';
import { pathsOf, type PlaceSeen, placesSeen } from '../stock/place-paths';
import { StockService, type Tx } from '../stock/stock.service';
import { trackedVariants } from '../stock/tracked-variants';
import type { PrintedLot } from './dto/pick-list-response.dto';
import type { PreviewShipmentDto, ShipOrderDto } from './dto/ship-order.dto';
import type {
  ShipFromPlace,
  ShipFromPlaces,
} from './dto/shipment-response.dto';
import { loadOrder } from './load-order';
import { lineFor, type OrderLine, requestedLines } from './order-line-lookup';
import {
  assertOnList,
  coverOf,
  type FollowedLot,
  latestPrint,
  lotsToFollow,
  pickListOf,
  printedPick,
  printedTotal,
  printFrom,
  type PrintHeader,
} from './pick-lists';
import { minDaysLeftOf, shipFromRows } from './ship-from';
import { differencesOf } from './shipment-differences';
import {
  assertSignedNames,
  shippingRules,
  type SignedNames,
} from './signed-names';

/** One line as a shipment would send it, lots included (ADR-041). */
export interface ShipmentPlanLine {
  lineId: string;
  sku: string;
  quantity: string;
  tracksLots: boolean;
  /**
   * Candidates on the shelves Ship from draws on, earliest expiry first,
   * the expired last and never taken, each with its shelf (ADR-097);
   * empty if untracked.
   */
  lots: (PlacedLotCandidate & PlaceSeen)[];
  /** What the source is missing for this line, or null if it can cover it. */
  shortBy: string | null;
  /** More than the line still has outstanding — the ship would be refused. */
  exceedsOutstanding: boolean;
  /**
   * The latest pick list's lots for this line, which Ship takes when none
   * are chosen, each with what its shelf holds now (ADR-097, R8).
   */
  printed: PrintedLot[];
  /**
   * Whether the quantity asked is what the print lists for the line, so
   * Ship takes its lots as printed; absent where `printed` is empty (S20a).
   */
  asPrinted?: boolean;
}

/** The print Ship follows from a place, and its lots still followed. */
interface Following {
  print: PrintHeader;
  lots: FollowedLot[];
}

/**
 * Shipping against sales orders (ADR-041).
 *
 * A shipment is one transaction: every line in it moves, or none does. A
 * box that could only be half packed is not a shipment to record as sent, and
 * a record that says otherwise is the one a customer disputes.
 *
 * Stock leaves by the ADR-039 rule — earliest expiry first, oldest first where
 * nothing expires — one `shipment` movement per lot and shelf, each
 * referencing the shipment. That is forward traceability: from a lot, every
 * customer who received it, read straight from the ledger.
 *
 * Ship from is an exact place, or one with places inside it, whose places
 * marked available are walked (ADR-097, R4): each movement records the
 * shelf it left, the shipment the place chosen.
 */
@Injectable()
export class ShippingService {
  private readonly logger = new Logger(ShippingService.name);

  constructor(
    private readonly tenantDb: TenantDb,
    private readonly stock: StockService,
  ) {}

  /**
   * What a shipment would take, line by line, without moving anything.
   *
   * Advice rather than a reservation: stock can move between this and the
   * ship, and ship recomputes against the shelf as it is then. Each lot's
   * shelf by its name and path only for a reader who may see places.
   */
  async preview(
    orderId: string,
    input: PreviewShipmentDto,
    seesPlaces: boolean,
  ) {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      // A place sent in a body is checked first (ADR-099, R1).
      await refuseHolderPlaces(tx, organizationId, [input.fromLocationId]);
      // A read changes nothing, so it waits on no Ship of the order.
      await this.loadShippable(tx, organizationId, orderId, { lock: false });
      await placesToPick(tx, organizationId, input.fromLocationId);
      // The customer's minimum shelf life, which the pick reads (2a).
      const minDaysLeft = await minDaysLeftOf(tx, organizationId, orderId);
      const following = await this.following(
        tx,
        organizationId,
        orderId,
        await printFrom(tx, organizationId, orderId, input.fromLocationId),
        minDaysLeft,
      );

      const lines = await requestedLines(
        tx,
        organizationId,
        orderId,
        input.lines.map((line) => line.lineId),
      );

      const tracked = await trackedVariants(
        tx,
        organizationId,
        lines.map((line) => line.variantId),
      );

      const plan: ShipmentPlanLine[] = [];
      // Each line's lots, named once all are known, in one read.
      const placed: {
        entry: ShipmentPlanLine;
        candidates: PlacedLotCandidate[];
      }[] = [];

      for (const requested of input.lines) {
        const line = lineFor(lines, requested.lineId);
        const tracksLots = tracked.has(line.variantId);

        const [outstanding] = (
          await tx.execute(sql`
            select (${line.quantityOrdered}::numeric - ${line.quantityFulfilled}::numeric)
              < ${requested.quantity}::numeric as exceeds
          `)
        ).rows as { exceeds: boolean }[];

        const entry: ShipmentPlanLine = {
          lineId: line.id,
          sku: line.sku,
          quantity: requested.quantity,
          tracksLots,
          lots: [],
          shortBy: null,
          exceedsOutstanding: outstanding.exceeds,
          printed: [],
        };

        // Sent with no lots, the line ships the print's only at its total:
        // said before Ship, as Ship's own check works it (S17a, S20a).
        const printedLots =
          following?.lots.filter((lot) => lot.lineId === line.id) ?? [];
        if (printedLots.length > 0) {
          entry.asPrinted = (
            await printedTotal(tx, printedLots, requested.quantity)
          ).matches;
        }

        if (tracksLots) {
          const { candidates, shortBy } = await placedLotCandidates(tx, {
            organizationId,
            variantId: line.variantId,
            locationId: input.fromLocationId,
            walk: true,
            minDaysLeft,
            quantity: requested.quantity,
          });

          placed.push({ entry, candidates });
          entry.shortBy = shortBy;
        } else {
          entry.shortBy = (
            await untrackedByPlace(tx, {
              organizationId,
              variantId: line.variantId,
              locationId: input.fromLocationId,
              walk: true,
              quantity: requested.quantity,
            })
          ).shortBy;
        }

        plan.push(entry);
      }

      const followed = following?.lots ?? [];
      const seen = await placesSeen(
        tx,
        organizationId,
        [
          ...placed.flatMap(({ candidates }) =>
            candidates.map((candidate) => candidate.locationId),
          ),
          ...followed.map((lot) => lot.locationId),
        ],
        seesPlaces,
      );
      for (const { entry, candidates } of placed) {
        entry.lots = candidates.map((candidate) => ({
          ...candidate,
          ...seen(candidate.locationId),
        }));
      }
      for (const entry of plan) {
        entry.printed = followed
          .filter((lot) => lot.lineId === entry.lineId)
          .map(({ lineId: _line, ...lot }) => ({
            ...lot,
            ...seen(lot.locationId),
          }));
      }

      return {
        lines: plan,
        minDaysLeft,
        // Its place by name, for a reader who may see places (96a).
        pickList:
          following && seesPlaces
            ? await pickListOf(tx, organizationId, following.print)
            : null,
      };
    });
  }

  /**
   * Ship from's places (ADR-097, R5): each place that holds some of what
   * the order still has to ship, the one that ships the most first, with
   * each line's figures there (shipFromRows). Its names for a reader who
   * may see places, the only reader the controller lets through (S9a),
   * who is also the reader the order's `pickList` goes to: at the latest
   * print's place, a line it covers gains what the print lists and what
   * more can ship there now (S17a, S20a), and every line whether the
   * print covers it, beside the organization's choice that Ship needs a
   * list (R14) and which names a shipment that follows one must give
   * (R16).
   */
  async places(orderId: string): Promise<ShipFromPlaces> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      // A read changes nothing, so it waits on no Ship of the order.
      await this.loadShippable(tx, organizationId, orderId, { lock: false });
      const minDaysLeft = await minDaysLeftOf(tx, organizationId, orderId);

      const rows = await shipFromRows(
        tx,
        organizationId,
        orderId,
        await todayOf(tx, organizationId),
        await latestPrint(tx, organizationId, orderId),
        minDaysLeft,
      );
      const paths = await pathsOf(
        tx,
        organizationId,
        rows.map((row) => row.location_id),
      );

      // In the rows' order: the place that ships the most first.
      const places = new Map<string, ShipFromPlace>();
      for (const row of rows) {
        const place = places.get(row.location_id) ?? {
          locationId: row.location_id,
          locationName: row.name,
          locationCode: row.code,
          locationPath: paths.get(row.location_id) ?? [],
          type: row.type,
          hasPlacesInside: row.has_places_inside,
          lines: [],
        };
        places.set(row.location_id, place);
        place.lines.push({
          lineId: row.line_id,
          outstanding: row.outstanding,
          canShip: row.can_ship,
          heldForOthers: row.held_for_others,
          notHere: row.not_here,
          expired: row.expired,
          expiredLots: row.expired_lots,
          shortDated: row.short_dated,
          // Absent where the print does not cover the line, as the
          // document describes them.
          ...(row.printed !== null && row.more_than_printed !== null
            ? { printed: row.printed, moreThanPrinted: row.more_than_printed }
            : {}),
          ...(row.covered !== null ? { covered: row.covered } : {}),
        });
      }

      const rules = await shippingRules(tx, organizationId);
      return {
        places: [...places.values()],
        minDaysLeft,
        shipNeedsPickList: rules.needsList,
        pickedByRequired: rules.names.pickedBy,
        checkedByRequired: rules.names.checkedBy,
      };
    });
  }

  async ship(orderId: string, input: ShipOrderDto, actorId: string) {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      // Places sent in a body are checked first (ADR-099, R1): Ship from
      // and each lot's place chosen by hand.
      await refuseHolderPlaces(tx, organizationId, [
        input.fromLocationId,
        ...input.lines.flatMap((line) =>
          (line.lots ?? []).map((lot) => lot.locationId),
        ),
      ]);
      const order = await this.loadShippable(tx, organizationId, orderId);

      // Lots are allocated at the source before any movement checks it, so
      // another tenant's is refused here, not answered as short (ADR-003).
      await assertOwnIds(
        tx,
        locations,
        organizationId,
        [input.fromLocationId],
        t({
          id: 'orders.unknownLocation',
          defaultMessage:
            'That location is not in this organization. Choose one from the list.',
        }),
      );
      // A site or zone whose places are all marked not available holds
      // nothing to ship, said before anything is worked out (ADR-097, R4).
      await placesToPick(tx, organizationId, input.fromLocationId);

      const ids = input.lines.map((line) => line.lineId);

      const lines = await requestedLines(tx, organizationId, orderId, ids);
      const codes = lines.map((line) => line.variantId);
      /**
       * Every code's lock, in variant order, before any of their stock is
       * read (ADR-095, 11a): the holds assertTakeable reads below, and the
       * kept facts written last, then see every save on them before this
       * one. assertTakeable takes each again, which waits for nothing.
       */
      await lockCodes(tx, organizationId, codes);

      for (const line of lines) {
        if (line.isClosedShort) {
          throw new ConflictException(
            t(
              {
                id: 'orders.skuWasClosedShort',
                defaultMessage:
                  '{sku} was closed short, so nothing more ships against it',
              },
              { sku: line.sku },
            ),
          );
        }
      }

      const tracked = await trackedVariants(
        tx,
        organizationId,
        lines.map((line) => line.variantId),
      );
      // The customer's minimum shelf life, which the rule's pick keeps
      // to; lots chosen by hand may go under it (ADR-097, 2a, A8).
      const minDaysLeft = await minDaysLeftOf(tx, organizationId, orderId);

      // The organization's switches, read once (R14, R16).
      const rules = await shippingRules(tx, organizationId);
      const needsList = rules.needsList;
      // The latest list from this place, and the lines it covers, read
      // before this shipment exists (ADR-097, R14, R15): the print once,
      // for its cover and the lots Ship follows (R8).
      const print = await printFrom(
        tx,
        organizationId,
        orderId,
        input.fromLocationId,
      );
      const cover = await coverOf(tx, organizationId, orderId, print);
      // While the organization ships from a printed list, each line sent
      // must be on it, before anything is written (R14).
      if (needsList) {
        await assertOnList(
          tx,
          organizationId,
          cover,
          input.fromLocationId,
          input.lines.map((requested) => lineFor(lines, requested.lineId)),
        );
      }
      // The list the shipment keeps: that one, where it covers at least
      // one of the lines sent (R15).
      const listFollowed =
        cover &&
        input.lines.some((requested) => cover.lines.has(requested.lineId))
          ? cover.print
          : null;
      // The names signed on that list, kept only beside it, under the
      // organization's rule for them, before anything is written (R16).
      const names: SignedNames = listFollowed
        ? {
            pickedBy: input.pickedBy || null,
            checkedBy: input.checkedBy || null,
          }
        : { pickedBy: null, checkedBy: null };
      if (listFollowed) {
        assertSignedNames(names, rules.names);
      }

      // The latest pick list from this place, read before this shipment
      // exists, so its lines are followed (ADR-097, R8).
      const following = await this.following(
        tx,
        organizationId,
        orderId,
        print,
        minDaysLeft,
      );

      // The packing slip's languages, fixed as the box leaves (ADR-054).
      const languages = await documentLanguages(
        tx,
        organizationId,
        order.partnerId,
      );

      const [shipment] = await tx
        .insert(shipments)
        .values({
          organizationId,
          orderId,
          fromLocationId: input.fromLocationId,
          pickListId: listFollowed?.id ?? null,
          pickedBy: names.pickedBy,
          checkedBy: names.checkedBy,
          carrier: input.carrier,
          trackingNumber: input.trackingNumber,
          note: input.note,
          ...languages,
          createdBy: actorId,
        })
        .returning();

      /**
       * In variant order, not the order they were sent in. Two shipments
       * touching the same two products in opposite orders would each lock one
       * and wait for the other; taking locks in one global order is the same
       * rule transfers follow (ADR-023).
       */
      const ordered = inVariantOrder(
        input.lines,
        (requested) => lineFor(lines, requested.lineId).variantId,
      );

      for (const requested of ordered) {
        const line = lineFor(lines, requested.lineId);

        /**
         * This order may take its own hold and whatever nobody holds, but
         * not stock promised to another order (ADR-045). Checked here, in
         * variant order, under the locks lockCodes took above.
         */
        await assertTakeable(tx, {
          organizationId,
          variantId: line.variantId,
          quantity: requested.quantity,
          sku: line.sku,
          forOrderId: orderId,
        });

        const from = {
          organizationId,
          variantId: line.variantId,
          locationId: input.fromLocationId,
          walk: true,
          minDaysLeft,
        };
        // Each lot, and stock with no lot, from its own shelf (ADR-097, R4).
        const allocations = tracked.has(line.variantId)
          ? await this.lotsToShip(tx, from, line, requested, following)
          : (
              await allocateUntracked(tx, {
                ...from,
                quantity: requested.quantity,
                sku: line.sku,
              })
            ).map((take) => ({ lotId: null, ...take }));

        for (const allocation of allocations) {
          await this.stock.recordWithin(
            tx,
            organizationId,
            {
              variantId: line.variantId,
              lotId: allocation.lotId,
              fromLocationId: allocation.locationId,
              quantity: allocation.quantity,
              reason: 'shipment',
              referenceType: 'shipment',
              referenceId: shipment.id,
            },
            actorId,
          );
        }

        /**
         * Shaped like a return's counter update, and kept apart on purpose:
         * the two are held to different limits by different constraints —
         * this one to what was ordered, a return's to what shipped — and
         * each refusal names its own limit.
         */
        try {
          await tx
            .update(orderLines)
            .set({
              quantityFulfilled: sql`${orderLines.quantityFulfilled} + ${requested.quantity}::numeric`,
            })
            .where(eq(orderLines.id, line.id));
        } catch (error) {
          if (
            isCheckViolation(
              error,
              'order_lines_fulfilled_within_ordered_check',
            )
          ) {
            throw new ConflictException(
              t(
                {
                  id: 'orders.moreSkuThanWas',
                  defaultMessage:
                    'That is more {sku} than was ordered. {quantityOrdered} ordered, {quantityFulfilled} already shipped.',
                },
                // As the page writes them, 10 not 10.0000 (#160).
                {
                  sku: line.sku,
                  quantityOrdered: readableQuantity(line.quantityOrdered),
                  quantityFulfilled: readableQuantity(line.quantityFulfilled),
                },
              ),
            );
          }
          throw error;
        }
      }

      await keepCodeFacts(tx, organizationId, codes);

      // What left, readable in History without opening the shipment: a
      // list, which History joins the way its reader's language joins one;
      // and the place chosen, by reference (ADR-076; ADR-097, S8). Each
      // lot's shelf stays on Movements.
      recordContext({
        items: input.lines.map(
          (requested) =>
            `${lineFor(lines, requested.lineId).sku} ${requested.quantity}`,
        ),
        locationId: input.fromLocationId,
        // The names as given, explicit, though they name people: a signed
        // name is the record itself, and its first entry must outlive a
        // correction in Edit shipment details (ADR-097, R16; ADR-018).
        ...(names.pickedBy ? { pickedBy: names.pickedBy } : {}),
        ...(names.checkedBy ? { checkedBy: names.checkedBy } : {}),
      });

      // How many of its lots left with fewer days than the customer
      // needs, chosen by hand or printed before they became so (ADR-097,
      // A8, S37a): a count, never a lot's code. None without a minimum.
      if (minDaysLeft) {
        recordContext({
          shortDatedLots: await this.shortDatedLots(
            tx,
            organizationId,
            shipment.id,
            minDaysLeft,
          ),
        });
      }

      if (listFollowed) {
        await this.keepWhyItDiffers(
          tx,
          organizationId,
          shipment.id,
          listFollowed,
          input.differsReason,
          needsList,
        );
      }

      this.logger.log(
        `Order ${orderId} shipped ${input.lines.length} lines as ${shipment.id}`,
      );

      return shipment;
    });
  }

  // ---------------------------------------------------------------------------

  /**
   * A shipment that follows a list beside it (ADR-097, R15): what
   * differs, worked out by the server alone (differencesOf), once every
   * movement is written. Where something does, the reason given is kept,
   * and with none, while the organization ships from a printed list, Ship
   * is refused at the field, nothing moved. A reason sent with a shipment
   * that left as printed is not kept.
   *
   * Its Activity log entry names the list, by reference, whether it left
   * as printed, how many differences it had, and whether a reason was
   * given: never the reason's words (ADR-018), which the shipment keeps.
   */
  private async keepWhyItDiffers(
    tx: Tx,
    organizationId: string,
    shipmentId: string,
    list: PrintHeader,
    reason: string | undefined,
    needsList: boolean,
  ): Promise<void> {
    const differences =
      (await differencesOf(tx, organizationId, [shipmentId])).get(shipmentId) ??
      [];
    // The DTO trims it; empty is none.
    const kept = differences.length > 0 && reason ? reason : null;

    if (differences.length > 0 && !kept && needsList) {
      throw new ConflictException(
        withCode(
          t(
            {
              id: 'orders.pickList.reasonNeeded',
              defaultMessage:
                'Say why this shipment differs from Print {number}.',
            },
            { number: list.number },
          ),
          ERROR_CODES.pickListReasonNeeded,
        ),
      );
    }
    if (kept) {
      await tx
        .update(shipments)
        .set({ differsReason: kept })
        .where(
          and(
            eq(shipments.organizationId, organizationId),
            eq(shipments.id, shipmentId),
          ),
        );
    }

    recordContext({
      pickListId: list.id,
      asPrinted: differences.length === 0,
      differences: differences.length,
      differsReasonGiven: kept !== null,
    });
  }

  /**
   * The lots a shipment took with fewer days left than `minDaysLeft` on
   * the day it left, by the one test (shortDated), each lot once though
   * it left from two shelves.
   */
  private async shortDatedLots(
    tx: Tx,
    organizationId: string,
    shipmentId: string,
    minDaysLeft: number,
  ): Promise<number> {
    const org = sql`${organizationId}::uuid`;
    const today = await todayOf(tx, organizationId);
    const [row] = (
      await tx.execute<{ lots: number }>(sql`
        select count(distinct lt.id)::int as lots
        from stock_movements sm
        join lots lt
          on lt.id = sm.lot_id
          and lt.organization_id = ${org}
        where sm.organization_id = ${org}
          and sm.reference_type = 'shipment'
          and sm.reference_id = ${shipmentId}::uuid
          and sm.reason = 'shipment'
          and ${shortDated(today, minDaysLeft)}
      `)
    ).rows;
    return row.lots;
  }

  /** Locked for Ship, which changes the order; unlocked for a read. */
  private async loadShippable(
    tx: Tx,
    organizationId: string,
    orderId: string,
    { lock = true }: { lock?: boolean } = {},
  ) {
    const order = await loadOrder(tx, organizationId, orderId, { lock });

    if (order.direction !== 'sale') {
      throw new BadRequestException(
        t({
          id: 'orders.salesOrderShippedPurchase',
          defaultMessage:
            'Only a sales order is shipped. A purchase is received.',
        }),
      );
    }

    /**
     * Confirmed only, the same rule receiving follows. A draft is not yet a
     * commitment to the customer, and stock leaving against one is a real
     * event that belongs in the ledger as an unreferenced shipment instead.
     */
    if (order.status !== 'confirmed') {
      throw new ConflictException(
        t(
          {
            id: 'orders.statusOrderShippedAgainst',
            defaultMessage: 'A {status} order cannot be shipped against',
          },
          { status: order.status },
        ),
      );
    }

    return order;
  }

  /**
   * The latest pick list, where it was printed from the place Ship takes
   * from (printFrom), with its lots still followed (ADR-097, R8); null
   * otherwise, and Ship picks afresh.
   */
  private async following(
    tx: Tx,
    organizationId: string,
    orderId: string,
    print: PrintHeader | null,
    minDaysLeft: number | null,
  ): Promise<Following | null> {
    if (!print) return null;
    return {
      print,
      lots: await lotsToFollow(
        tx,
        organizationId,
        orderId,
        print,
        await todayOf(tx, organizationId),
        minDaysLeft,
      ),
    };
  }

  /**
   * The person's pick if they made one, none expired, each from the shelf
   * it names or its shelves in path order (S3), a lot under the
   * customer's minimum allowed (A8); else the latest pick list's lots for
   * the line, exactly as printed (R8); otherwise earliest expiry first,
   * the expired left out, and a lot under the customer's minimum (2a).
   */
  private async lotsToShip(
    tx: Tx,
    from: {
      organizationId: string;
      variantId: string;
      locationId: string;
      walk: boolean;
      minDaysLeft: number | null;
    },
    line: OrderLine,
    requested: ShipOrderDto['lines'][number],
    following: Following | null,
  ): Promise<{ lotId: string; locationId: string; quantity: string }[]> {
    const printed =
      following?.lots.filter((lot) => lot.lineId === line.id) ?? [];
    const picked =
      requested.lots ??
      (following && printed.length
        ? await printedPick(
            tx,
            following.print,
            line,
            requested.quantity,
            printed,
          )
        : null);

    if (picked) {
      await assertPickedLots(
        tx,
        from.organizationId,
        picked,
        requested.quantity,
        line.sku,
      );
      return placePickedLots(tx, from, picked);
    }

    return allocateFefo(tx, {
      ...from,
      quantity: requested.quantity,
      sku: line.sku,
      takenFor: 'shipment',
    });
  }
}
