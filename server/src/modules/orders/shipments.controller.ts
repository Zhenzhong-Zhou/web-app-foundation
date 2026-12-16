import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';

import { reportFault } from '../../common/faults/tracker';
import { type AuditEntry, AuditService } from '../../core/audit/audit.service';
import { AUDIT_ACTIONS } from '../../core/audit/audit-actions';
import { enterAuditContext, takeContext } from '../../core/audit/audit-context';
import { Audited } from '../../core/audit/audited.decorator';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import type { RequestContext } from '../../core/auth/request-context';
import { PERMISSIONS } from '../../core/authorization/permissions';
import { PermissionsService } from '../../core/authorization/permissions.service';
import { RequirePermissions } from '../../core/authorization/require-permissions.decorator';
import { DocumentsService } from '../../core/documents/documents.service';
import {
  DownloadAsked,
  PdfResponse,
} from '../../core/documents/pdf-response.decorator';
import { AcceptLanguage } from '../../i18n/accept-language.decorator';
import { isTranslatable, localeOf, t } from '../../i18n/translate';
import { PreviewShipmentDto, ShipOrderDto } from './dto/ship-order.dto';
import type {
  PackingSlip,
  ShipFromPlaces,
  Shipment,
  ShipmentPlan,
  ShippedEnvelope,
} from './dto/shipment-response.dto';
import { UpdateShipmentDto } from './dto/update-shipment.dto';
import { VoidShipmentDto } from './dto/void-shipment.dto';
import { sightOf } from './orders.service';
import { printablePackingSlip } from './packing-slip-document';
import {
  type CancelledByVoid,
  ShipmentVoidsService,
} from './shipment-voids.service';
import { ShipmentsService } from './shipments.service';
import { ShippingService } from './shipping.service';

/**
 * Shipments against a sales order (ADR-041). Its own controller because a
 * shipment is its own document — several lines, several lots, one parcel —
 * rather than an action on one order line the way a receipt is.
 */
@Controller({ path: 'orders/:id/shipments', version: '1' })
export class ShipmentsController {
  private readonly logger = new Logger(ShipmentsController.name);

  constructor(
    private readonly shipments: ShipmentsService,
    private readonly shipping: ShippingService,
    private readonly voids: ShipmentVoidsService,
    private readonly documents: DocumentsService,
    private readonly permissions: PermissionsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Each lot with the shelves it left, named only for a reader who may
   * see places (ADR-093, 96a; ADR-097, S6); and the pick list each
   * followed, with what differed, for whoever may ship and see places
   * (R15).
   */
  @Get()
  @RequirePermissions(PERMISSIONS.ORDERS_VIEW)
  async list(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<Shipment[]> {
    const held = await this.permissions.heldBy(user.membershipId);
    return this.shipments.listForOrder(
      id,
      localeOf(acceptLanguage),
      held.has(PERMISSIONS.LOCATIONS_VIEW),
      // The list each followed, as the order's pick lists reach a reader
      // (ADR-097, R15; S13a).
      sightOf(held).pickLists,
    );
  }

  /**
   * Ship from's places (ADR-097, R5): where what the order still has to
   * ship can come from, and what can ship from each, before anything is
   * chosen. Gated as Ship is; it names places, so a reader who may not
   * see them is refused, told that shipping needs Locations as well and
   * whom to ask (S9a). Declared before ':shipmentId', whose path it would
   * otherwise be.
   */
  @Get('places')
  @RequirePermissions(PERMISSIONS.ORDERS_SHIP)
  async places(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
  ): Promise<ShipFromPlaces> {
    const held = await this.permissions.heldBy(user.membershipId);
    if (!held.has(PERMISSIONS.LOCATIONS_VIEW)) {
      const refusal = await this.permissions.refusal(user, held, [
        PERMISSIONS.LOCATIONS_VIEW,
      ]);
      const why = refusal.getResponse();
      if (!isTranslatable(why)) throw refusal;
      throw new ForbiddenException(
        t(
          {
            id: 'orders.shipNeedsLocations',
            defaultMessage:
              'Shipping needs Locations as well, since Ship from lists the places that hold the goods. {refusal}',
          },
          { refusal: why },
        ),
      );
    }
    return this.shipping.places(id);
  }

  /**
   * One shipment, with everything its packing slip prints. A read, so
   * orders.view: whoever can see the order can print what left against it.
   */
  @Get(':shipmentId')
  @RequirePermissions(PERMISSIONS.ORDERS_VIEW)
  slip(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shipmentId', ParseUUIDPipe) shipmentId: string,
  ): Promise<PackingSlip> {
    return this.shipments.slip(id, shipmentId);
  }

  /**
   * The packing slip as a PDF (ADR-071), under the permission that reads
   * it: inline for Print, an attachment with ?download=1.
   */
  @Get(':shipmentId/pdf')
  @RequirePermissions(PERMISSIONS.ORDERS_VIEW)
  @PdfResponse('/orders/:id')
  async pdf(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shipmentId', ParseUUIDPipe) shipmentId: string,
    @DownloadAsked() download: boolean,
    @Res() res: Response,
  ): Promise<void> {
    await this.documents.send(
      res,
      download,
      this.shipments.slip(id, shipmentId).then(printablePackingSlip),
    );
  }

  /**
   * A POST because the question has a body — which lines, how much of each —
   * but it writes nothing. Its own permission rather than orders.view: it
   * shows exactly what shipping would take from the shelf.
   */
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ORDERS_SHIP)
  async preview(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PreviewShipmentDto,
    @CurrentUser() user: RequestContext,
  ): Promise<ShipmentPlan> {
    return this.shipping.preview(id, dto, await this.seesPlaces(user));
  }

  /**
   * Its own permission, as receiving has: the person packing boxes is not
   * usually the person who raises orders, and writing to the ledger is a
   * different act from editing a reference.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(PERMISSIONS.ORDERS_SHIP)
  @Audited({
    action: AUDIT_ACTIONS.ORDER_SHIPPED,
    resourceType: 'order',
    resourceId: (_response, request) => request.params.id,
  })
  async ship(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ShipOrderDto,
    @CurrentUser() user: RequestContext,
  ): Promise<ShippedEnvelope> {
    const shipment = await this.shipping.ship(id, dto, user.userId);
    // As its packing slip reads, the one read of a single shipment, and
    // what it moved, counted for the message that says so.
    return {
      shipment: await this.shipments.slip(id, shipment.id),
      counts: await this.shipments.counts(id, shipment.id),
    };
  }

  /**
   * Undoes a shipment that was recorded before the box left (ADR-041).
   * orders.ship, because it is the same act run backwards by the same
   * person — the one who clicked Ship too early. Audited under the order, so
   * its History shows the shipment and its void side by side.
   *
   * A reported sale's void also cancels its order (ADR-099, amended,
   * CS12a), and the order's History says so in a row of its own, as
   * PATCH /orders/:id writes a cancel, naming the record and the shipment
   * voided; never the void's reason, which stays on the shipment
   * (ADR-018; CS13a).
   *
   * So this route writes its rows itself, rather than by @Audited, whose
   * row comes only after the handler: the void's row, as the decorator
   * wrote it, then the cancel's, each awaited, so History, newest first by
   * id, reads the cancel above the void (CS15a). Both carry the request's
   * actor, IP and user agent and are written once the save has committed,
   * so a refused void writes none. As the interceptor does, a failed write
   * is logged rather than reported as a failed void.
   */
  @Post(':shipmentId/void')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.ORDERS_SHIP)
  async void(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shipmentId', ParseUUIDPipe) shipmentId: string,
    @Body() dto: VoidShipmentDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    // Where the service records what was put back, as the interceptor
    // opens it for an @Audited route.
    enterAuditContext();
    const cancelled = await this.voids.void(id, shipmentId, dto, user.userId);
    await this.voidRows(user, id, shipmentId, cancelled);
  }

  /** The void's row, then a reported sale's cancel (CS12a, CS15a). */
  private async voidRows(
    user: RequestContext,
    orderId: string,
    shipmentId: string,
    cancelled: CancelledByVoid | null,
  ): Promise<void> {
    const rows: AuditEntry[] = [
      {
        actorId: user.userId,
        action: AUDIT_ACTIONS.ORDER_SHIPMENT_VOIDED,
        resourceType: 'order',
        resourceId: orderId,
        payload: takeContext(),
      },
      ...(cancelled
        ? [
            {
              actorId: user.userId,
              action: AUDIT_ACTIONS.ORDER_UPDATED,
              resourceType: 'order',
              resourceId: orderId,
              payload: {
                status: 'cancelled',
                lentRecordId: cancelled.lentRecordId,
                shipmentId,
              },
            },
          ]
        : []),
    ];
    try {
      for (const row of rows) {
        await this.audit.record({
          ...row,
          ip: user.ip,
          userAgent: user.userAgent,
        });
      }
    } catch (error) {
      this.logger.error(`Audit write failed: ${String(error)}`);
      reportFault(error, { failed: 'an audit write' });
    }
  }

  /**
   * Edit shipment details (ADR-097, S15a): the carrier and tracking number
   * after Ship, since a number often comes once the goods are packed, and
   * the names signed on its list (R16). orders.ship, as the shipment was
   * written by. Returns the shipment as the order's Shipments tab reads
   * it, for this reader, so the tab shows what the server kept (ADR-068).
   * Audited under the order, beside the shipment it changes.
   */
  @Patch(':shipmentId')
  @RequirePermissions(PERMISSIONS.ORDERS_SHIP)
  @Audited({
    action: AUDIT_ACTIONS.ORDER_SHIPMENT_UPDATED,
    resourceType: 'order',
    resourceId: (_response, request) => request.params.id,
  })
  async updateDetails(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('shipmentId', ParseUUIDPipe) shipmentId: string,
    @Body() dto: UpdateShipmentDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<Shipment> {
    await this.shipments.updateDetails(id, shipmentId, dto);
    const held = await this.permissions.heldBy(user.membershipId);
    const [shipment] = await this.shipments.listForOrder(
      id,
      localeOf(acceptLanguage),
      held.has(PERMISSIONS.LOCATIONS_VIEW),
      sightOf(held).pickLists,
      shipmentId,
    );
    return shipment;
  }

  /** Whether the reader may see places, and so their names (ADR-080). */
  private async seesPlaces(user: RequestContext): Promise<boolean> {
    const held = await this.permissions.heldBy(user.membershipId);
    return held.has(PERMISSIONS.LOCATIONS_VIEW);
  }
}
