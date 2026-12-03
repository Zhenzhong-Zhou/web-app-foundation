import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';

import type { Locale } from '../../common/locales';
import { recordContext, recordUnchanged } from '../../core/audit/audit-context';
import { sellerOf, siteOf } from '../../core/documents/parties';
import { pickLists, shipments, users } from '../../database/schema';
import { TenantDb } from '../../database/tenant-db.service';
import { t } from '../../i18n/translate';
import { siteAbove } from '../locations/sites';
import { codeThen } from '../stock/former-codes';
import { placesSeen } from '../stock/place-paths';
import type { Tx } from '../stock/stock.service';
import type {
  PackingSlip,
  Shipment,
  ShipmentPickList,
  ShipmentShelf,
  ShippedCounts,
} from './dto/shipment-response.dto';
import type { UpdateShipmentDto } from './dto/update-shipment.dto';
import { lotItemsOf, withLotItems } from './lot-items';
import { differencesOf } from './shipment-differences';
import { assertSignedNames, namesNeeded } from './signed-names';

/**
 * Reading shipments: an order's list and one shipment's packing slip; and
 * the one change to a shipment's own row that moves nothing, its carrier
 * and tracking number (ADR-097, S15a).
 *
 * Shipping is ShippingService and voiding ShipmentVoidsService; this keeps
 * the reads, as InvoicesService does beside the services that write
 * invoices.
 */
@Injectable()
export class ShipmentsService {
  constructor(private readonly tenantDb: TenantDb) {}

  /**
   * An order's shipments, newest first, each with what it carried by lot,
   * and each lot's shelves (ADR-097, S6), named for a reader who may see
   * places. Read from the ledger: the movements are the record, the
   * shipment row is only the header they hang from.
   *
   * Each says who shipped it and the names signed on its list (R16), as
   * its carrier is read; and, for a reader the order's pick lists reach
   * (`seesPickLists`, S13a), the list it followed and what differed from
   * it, worked out on this read (R15).
   */
  async listForOrder(
    orderId: string,
    locale: Locale,
    seesPlaces: boolean,
    seesPickLists: boolean,
    only?: string,
  ): Promise<Shipment[]> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      // The fields the API returns (ADR-068), not the row.
      const rows = await tx
        .select({
          id: shipments.id,
          fromLocationId: shipments.fromLocationId,
          carrier: shipments.carrier,
          trackingNumber: shipments.trackingNumber,
          note: shipments.note,
          voidedAt: shipments.voidedAt,
          voidReason: shipments.voidReason,
          createdAt: shipments.createdAt,
          shippedByName: users.name,
          pickedBy: shipments.pickedBy,
          checkedBy: shipments.checkedBy,
          pickListId: shipments.pickListId,
          differsReason: shipments.differsReason,
        })
        .from(shipments)
        .innerJoin(users, eq(users.id, shipments.createdBy))
        .where(
          and(
            eq(shipments.organizationId, organizationId),
            eq(shipments.orderId, orderId),
            // One shipment, as the tab reads it, for Edit shipment details.
            only ? eq(shipments.id, only) : undefined,
          ),
        )
        .orderBy(desc(shipments.createdAt));

      const lists = seesPickLists
        ? await this.listsFollowed(tx, organizationId, rows, seesPlaces)
        : new Map<string, ShipmentPickList>();
      // Who shipped goes only where the tab says it, beside a list
      // followed or the names signed (ADR-063).
      const headers = rows.map(
        ({
          pickListId: _list,
          differsReason: _reason,
          shippedByName,
          ...header
        }) => {
          const pickList = lists.get(header.id) ?? null;
          const said =
            pickList !== null ||
            header.pickedBy !== null ||
            header.checkedBy !== null;
          return {
            ...header,
            shippedByName: said ? shippedByName : null,
            pickList,
          };
        },
      );

      const listed = await withLotItems(
        tx,
        organizationId,
        headers,
        { referenceType: 'shipment', reason: 'shipment' },
        locale,
      );
      const shelvesOf = await this.shelves(
        tx,
        organizationId,
        headers.map((header) => header.id),
        seesPlaces,
      );
      const codeThenOf = await this.codesThen(
        tx,
        organizationId,
        headers.map((header) => header.id),
      );

      return listed.map((shipment) => ({
        ...shipment,
        items: shipment.items.map((item) => ({
          ...item,
          shelves: shelvesOf(shipment.id, item.sku, item.lotCode),
          lotCodeThen: codeThenOf(shipment.id, item.sku, item.lotCode),
        })),
      }));
    });
  }

  /**
   * The pick list each shipment followed, set at Ship, and how it left
   * beside it (ADR-097, R15): its print's number and day, and each
   * difference, worked out now from the list's lines and the shipment's
   * movements by their ids (differencesOf), each place named for a reader
   * who may see places. A voided shipment keeps its list; one that
   * followed none has no entry.
   */
  private async listsFollowed(
    tx: Tx,
    organizationId: string,
    rows: {
      id: string;
      pickListId: string | null;
      differsReason: string | null;
    }[],
    seesPlaces: boolean,
  ): Promise<Map<string, ShipmentPickList>> {
    const following = rows.filter((row) => row.pickListId !== null);
    const lists = new Map<string, ShipmentPickList>();
    if (following.length === 0) return lists;

    const prints = new Map(
      (
        await tx
          .select({
            id: pickLists.id,
            number: pickLists.number,
            printedAt: pickLists.createdAt,
          })
          .from(pickLists)
          .where(
            and(
              eq(pickLists.organizationId, organizationId),
              inArray(
                pickLists.id,
                following.map((row) => row.pickListId!),
              ),
            ),
          )
      ).map((print) => [print.id, print]),
    );
    const differences = await differencesOf(
      tx,
      organizationId,
      following.map((row) => row.id),
    );
    const seen = await placesSeen(
      tx,
      organizationId,
      [...differences.values()].flat().map((each) => each.locationId),
      seesPlaces,
    );
    // What a correction of the names must keep, as Ship's rule reads it.
    const needed = await namesNeeded(tx, organizationId);

    for (const row of following) {
      const print = prints.get(row.pickListId!)!;
      const found = differences.get(row.id) ?? [];
      lists.set(row.id, {
        id: print.id,
        number: print.number,
        printedAt: print.printedAt,
        asPrinted: found.length === 0,
        differences: found.map((each) => ({
          ...each,
          ...seen(each.locationId),
        })),
        differsReason: row.differsReason,
        pickedByRequired: needed.pickedBy,
        checkedByRequired: needed.checkedBy,
      });
    }
    return lists;
  }

  /**
   * The code each lot of some shipments had when it left, where a
   * correction has changed it since (ADR-094 amended, E3a; #696): by
   * former-codes.ts's codeThen, as a lot's recall list reads it, so the
   * Shipments tab and Who received it name the same code on the boxes.
   * Keyed as lotItemsOf groups them; null for a lot never corrected since.
   */
  private async codesThen(
    tx: Tx,
    organizationId: string,
    shipmentIds: string[],
  ): Promise<
    (shipmentId: string, sku: string, lotCode: string | null) => string | null
  > {
    if (!shipmentIds.length) return () => null;

    const { rows } = await tx.execute<{
      shipment_id: string;
      sku: string;
      lot_code: string;
      code_then: string | null;
    }>(sql`
      select
        m.shipment_id,
        m.sku,
        m.lot_code,
        ${codeThen(
          { id: sql`m.lot_id`, code: sql`m.lot_code` },
          sql`m.left_at`,
          organizationId,
        )} as code_then
      from (
        select
          sm.reference_id as shipment_id,
          sm.sku,
          l.id as lot_id,
          l.code as lot_code,
          min(sm.created_at) as left_at
        from stock_movements sm
        join lots l
          on l.id = sm.lot_id and l.organization_id = ${organizationId}::uuid
        where sm.organization_id = ${organizationId}::uuid
          and sm.reference_type = 'shipment'
          and sm.reason = 'shipment'
          and sm.reference_id in (${sql.join(
            shipmentIds.map((id) => sql`${id}::uuid`),
            sql`, `,
          )})
        group by sm.reference_id, sm.sku, l.id, l.code
      ) m
    `);

    const key = (shipmentId: string, sku: string, lotCode: string | null) =>
      `${shipmentId}\u0000${sku}\u0000${lotCode ?? ''}`;
    const byItem = new Map(
      rows.map((row) => [
        key(row.shipment_id, row.sku, row.lot_code),
        row.code_then,
      ]),
    );

    return (shipmentId, sku, lotCode) =>
      lotCode === null
        ? null
        : (byItem.get(key(shipmentId, sku, lotCode)) ?? null);
  }

  /**
   * The shelves each lot of some shipments left, and how much from each,
   * in the order they were picked, which is path order (ADR-097, A5): a
   * movement's id is a uuidv7, whose text sorts as it was made, so the
   * first movement off a shelf says when it was picked. Keyed as lotItemsOf groups them, by SKU and lot code,
   * which one shipment never repeats for two items.
   */
  private async shelves(
    tx: Tx,
    organizationId: string,
    shipmentIds: string[],
    seesPlaces: boolean,
  ): Promise<
    (shipmentId: string, sku: string, lotCode: string | null) => ShipmentShelf[]
  > {
    if (!shipmentIds.length) return () => [];

    const { rows } = await tx.execute<{
      shipment_id: string;
      sku: string;
      lot_code: string | null;
      location_id: string;
      quantity: string;
    }>(sql`
      select
        sm.reference_id as shipment_id,
        sm.sku,
        l.code as lot_code,
        sm.from_location_id as location_id,
        sum(sm.quantity)::text as quantity
      from stock_movements sm
      left join lots l
        on l.id = sm.lot_id and l.organization_id = ${organizationId}::uuid
      where sm.organization_id = ${organizationId}::uuid
        and sm.reference_type = 'shipment'
        and sm.reason = 'shipment'
        and sm.reference_id in (${sql.join(
          shipmentIds.map((id) => sql`${id}::uuid`),
          sql`, `,
        )})
      group by sm.reference_id, sm.sku, l.code, sm.from_location_id
      order by min(sm.id::text)
    `);

    const seen = await placesSeen(
      tx,
      organizationId,
      rows.map((row) => row.location_id),
      seesPlaces,
    );
    const key = (shipmentId: string, sku: string, lotCode: string | null) =>
      `${shipmentId}\u0000${sku}\u0000${lotCode ?? ''}`;
    const byItem = new Map<string, ShipmentShelf[]>();

    for (const row of rows) {
      const at = key(row.shipment_id, row.sku, row.lot_code);
      byItem.set(at, [
        ...(byItem.get(at) ?? []),
        {
          locationId: row.location_id,
          ...seen(row.location_id),
          quantity: row.quantity,
        },
      ]);
    }

    return (shipmentId, sku, lotCode) =>
      byItem.get(key(shipmentId, sku, lotCode)) ?? [];
  }

  /**
   * Everything a packing slip prints, in one read: the shipment and what it
   * carried, the order's reference and customer, where it was going, and who
   * sent it.
   *
   * The address is the order's snapshot, not the partner's address as it is
   * today (ADR-035's neighbour, migration 0012): a slip reprinted next year
   * must show where the box actually went. The item names are joined from the
   * catalogue, which is right for a slip — it is read by a person unpacking a
   * box, not kept as a record — while the SKU beside them is the snapshot.
   */
  /**
   * What a shipment moved, for Ship's message (ADR-055): the order lines
   * something left for, and the places it left from, from its own
   * movements, never a void's.
   */
  async counts(orderId: string, shipmentId: string): Promise<ShippedCounts> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const org = sql`${organizationId}::uuid`;
      const [row] = (
        await tx.execute<{ order_lines: number; shelves: number }>(sql`
          select
            count(distinct ol.id)::int as order_lines,
            count(distinct sm.from_location_id)::int as shelves
          from stock_movements sm
          join order_lines ol
            on ol.organization_id = ${org}
            and ol.order_id = ${orderId}::uuid
            and ol.variant_id = sm.variant_id
          where sm.organization_id = ${org}
            and sm.reference_type = 'shipment'
            and sm.reference_id = ${shipmentId}::uuid
            and sm.reason = 'shipment'
        `)
      ).rows;
      return { orderLines: row.order_lines, shelves: row.shelves };
    });
  }

  async slip(orderId: string, shipmentId: string): Promise<PackingSlip> {
    return this.tenantDb.transaction(async (tx, organizationId) => {
      const [row] = (
        await tx.execute(sql`
          select
            s.id,
            s.created_at,
            s.carrier,
            s.tracking_number,
            s.note,
            s.voided_at,
            s.void_reason,
            s.language,
            s.second_language,
            s.from_location_id,
            o.number,
            o.reference,
            o.direction,
            o.ship_to_label,
            o.ship_to_line1,
            o.ship_to_line2,
            o.ship_to_city,
            o.ship_to_region,
            o.ship_to_postal_code,
            o.ship_to_country,
            p.name as partner_name,
            org.name as organization_name,
            loc.name as from_location_name
          from shipments s
          join orders o on o.id = s.order_id
          join partners p on p.id = o.partner_id
          join organizations org on org.id = s.organization_id
          join locations loc on loc.id = s.from_location_id
          where s.organization_id = ${organizationId}::uuid
            and s.order_id = ${orderId}::uuid
            and s.id = ${shipmentId}::uuid
        `)
      ).rows as {
        id: string;
        created_at: Date;
        carrier: string | null;
        tracking_number: string | null;
        note: string | null;
        voided_at: Date | null;
        void_reason: string | null;
        language: Locale;
        second_language: Locale | null;
        from_location_id: string;
        number: string;
        reference: string | null;
        direction: string;
        ship_to_label: string | null;
        ship_to_line1: string | null;
        ship_to_line2: string | null;
        ship_to_city: string | null;
        ship_to_region: string | null;
        ship_to_postal_code: string | null;
        ship_to_country: string | null;
        partner_name: string;
        organization_name: string;
        from_location_name: string;
      }[];

      if (!row)
        throw new NotFoundException(
          t({
            id: 'orders.suchShipmentOrder',
            defaultMessage: 'No such shipment on this order',
          }),
        );

      // Where the goods left, as a customer reads it: the site that holds
      // the place, at its address, or the registered one while it has none
      // (ADR-071, amended, #672). The shelf stays in fromLocationName.
      const above = await siteAbove(tx, organizationId, row.from_location_id);
      const site = await siteOf(tx, organizationId, above?.id ?? null);
      const address =
        site?.address ?? (await sellerOf(tx, organizationId)).address;

      // The base names: a document, in its own languages (ADR-056, #161).
      const items = await lotItemsOf(
        tx,
        organizationId,
        { referenceType: 'shipment', reason: 'shipment', ids: [shipmentId] },
        null,
      );

      return {
        id: row.id,
        createdAt: row.created_at,
        carrier: row.carrier,
        trackingNumber: row.tracking_number,
        note: row.note,
        // A voided slip still prints, marked as such, so a copy found in a
        // drawer later cannot pass for goods that left.
        voidedAt: row.voided_at,
        voidReason: row.void_reason,
        // What the slip prints in, fixed when it shipped (ADR-054).
        language: row.language,
        secondLanguage: row.second_language,
        fromLocationName: row.from_location_name,
        shippedFrom: { siteName: site?.name ?? null, address },
        organizationName: row.organization_name,
        order: {
          id: orderId,
          number: row.number,
          reference: row.reference,
          partnerName: row.partner_name,
        },
        // Null when the order was raised without a destination: a slip then
        // prints the customer's name alone rather than an empty address box.
        shipTo: row.ship_to_line1
          ? {
              label: row.ship_to_label,
              line1: row.ship_to_line1,
              line2: row.ship_to_line2,
              city: row.ship_to_city,
              region: row.ship_to_region,
              postalCode: row.ship_to_postal_code,
              country: row.ship_to_country,
            }
          : null,
        items: items.get(shipmentId) ?? [],
      };
    });
  }

  /**
   * Edit shipment details (ADR-097, S15a): the carrier and the tracking
   * number, which often come after the goods are packed. Each one sent
   * changes, an empty one clearing it; one left out stays. Nothing moves,
   * and the packing slip reads the row, so printed again it shows them.
   *
   * A voided shipment is refused: its record stays as it was when it was
   * voided. Read for update, so a void at the same moment waits for this
   * save, or this one sees the void.
   *
   * For a shipment that followed a pick list, the names signed on it
   * too (R16), under Ship's rule again where one changes (signed-names).
   *
   * Recorded under the order, beside Order shipped, with the shipment by
   * reference and each field that changed, from and to: a carrier's name
   * and a tracking number are what was typed, as an order's reference is
   * (ADR-018, ADR-076), and so is a name signed on the list, whose first
   * entry must outlive a correction; no note. A save that changes nothing
   * records nothing.
   */
  async updateDetails(
    orderId: string,
    shipmentId: string,
    input: UpdateShipmentDto,
  ): Promise<void> {
    await this.tenantDb.transaction(async (tx, organizationId) => {
      const [shipment] = await tx
        .select({
          carrier: shipments.carrier,
          trackingNumber: shipments.trackingNumber,
          pickListId: shipments.pickListId,
          pickedBy: shipments.pickedBy,
          checkedBy: shipments.checkedBy,
          voidedAt: shipments.voidedAt,
        })
        .from(shipments)
        .where(
          and(
            eq(shipments.organizationId, organizationId),
            eq(shipments.orderId, orderId),
            eq(shipments.id, shipmentId),
          ),
        )
        .for('update');

      if (!shipment) {
        throw new NotFoundException(
          t({
            id: 'orders.suchShipmentOrder',
            defaultMessage: 'No such shipment on this order',
          }),
        );
      }

      if (shipment.voidedAt) {
        throw new ConflictException(
          t({
            id: 'orders.shipmentVoidedDetails',
            defaultMessage:
              'That shipment has been voided, so its details stay as they were. Give the carrier and tracking number on a shipment that stands.',
          }),
        );
      }

      // Empty, or null as an API caller may send it, clears it; the DTO
      // has trimmed it.
      const carrier =
        input.carrier === undefined ? undefined : input.carrier || null;
      const trackingNumber =
        input.trackingNumber === undefined
          ? undefined
          : input.trackingNumber || null;

      // The names signed on the list, for a shipment that followed one
      // alone, as Ship keeps them (R16); sent for another, not kept.
      const followed = shipment.pickListId !== null;
      const pickedBy =
        !followed || input.pickedBy === undefined
          ? undefined
          : input.pickedBy || null;
      const checkedBy =
        !followed || input.checkedBy === undefined
          ? undefined
          : input.checkedBy || null;

      const changes: Partial<typeof shipments.$inferInsert> = {
        ...(carrier !== undefined && carrier !== shipment.carrier
          ? { carrier }
          : {}),
        ...(trackingNumber !== undefined &&
        trackingNumber !== shipment.trackingNumber
          ? { trackingNumber }
          : {}),
        ...(pickedBy !== undefined && pickedBy !== shipment.pickedBy
          ? { pickedBy }
          : {}),
        ...(checkedBy !== undefined && checkedBy !== shipment.checkedBy
          ? { checkedBy }
          : {}),
      };

      if (Object.keys(changes).length === 0) {
        recordUnchanged();
        return;
      }

      // A correction that touches a name holds Ship's rule again, by the
      // organization's switches now: a required name is never emptied,
      // and with a second person's check the two stay apart (R16, S33a).
      // A shipment made before a switch was turned on stays as it is
      // until its names are corrected.
      if (changes.pickedBy !== undefined || changes.checkedBy !== undefined) {
        assertSignedNames(
          {
            pickedBy: pickedBy !== undefined ? pickedBy : shipment.pickedBy,
            checkedBy: checkedBy !== undefined ? checkedBy : shipment.checkedBy,
          },
          await namesNeeded(tx, organizationId),
        );
      }

      await tx
        .update(shipments)
        .set(changes)
        .where(
          and(
            eq(shipments.organizationId, organizationId),
            eq(shipments.id, shipmentId),
          ),
        );

      recordContext({
        shipmentId,
        ...(changes.carrier !== undefined
          ? { carrier: { from: shipment.carrier, to: changes.carrier } }
          : {}),
        ...(changes.trackingNumber !== undefined
          ? {
              trackingNumber: {
                from: shipment.trackingNumber,
                to: changes.trackingNumber,
              },
            }
          : {}),
        // Each name from and to: the first one entered at Ship outlives
        // the correction (R16).
        ...(changes.pickedBy !== undefined
          ? { pickedBy: { from: shipment.pickedBy, to: changes.pickedBy } }
          : {}),
        ...(changes.checkedBy !== undefined
          ? { checkedBy: { from: shipment.checkedBy, to: changes.checkedBy } }
          : {}),
      });
    });
  }
}
