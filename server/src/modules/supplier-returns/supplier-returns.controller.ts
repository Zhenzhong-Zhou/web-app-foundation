import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';

import { csvFile, everyRow, exportFilters } from '../../common/export';
import { AUDIT_ACTIONS } from '../../core/audit/audit-actions';
import { recordContext } from '../../core/audit/audit-context';
import { Audited } from '../../core/audit/audited.decorator';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import type { RequestContext } from '../../core/auth/request-context';
import { PERMISSIONS } from '../../core/authorization/permissions';
import { PermissionsService } from '../../core/authorization/permissions.service';
import { RequirePermissions } from '../../core/authorization/require-permissions.decorator';
import { AcceptLanguage } from '../../i18n/accept-language.decorator';
import { localeOf } from '../../i18n/translate';
import { RecordSupplierAnswerDto } from './dto/answer.dto';
import { ListSupplierReturnsDto } from './dto/list-supplier-returns.dto';
import { RaiseSupplierReturnDto } from './dto/raise-supplier-return.dto';
import {
  ShipBackDetailsDto,
  ShipBackDto,
  UndoShipBackDto,
} from './dto/ship-back.dto';
import type {
  SupplierReturnablePurchaseEnvelope,
  SupplierReturnCreditPreviewEnvelope,
  SupplierReturnEnvelope,
  SupplierReturnPage,
  SupplierReturnShipBackEnvelope,
} from './dto/supplier-return-response.dto';
import { UpdateSupplierReturnDto } from './dto/update-supplier-return.dto';
import { ShipBackService } from './ship-back.service';
import { SupplierAnswersService } from './supplier-answers.service';
import {
  supplierReturnColumns,
  supplierReturnLines,
} from './supplier-return-exports';
import { SupplierReturnListService } from './supplier-return-list.service';
import { SupplierReturnsService } from './supplier-returns.service';

/**
 * Supplier returns (ADR-098): raised, read, changed and cancelled while
 * open, and what may still go back from a purchase. No permission of their
 * own (8a): seeing one is orders.view, raising, changing and cancelling
 * one orders.update, whoever raises purchases; a line's price needs
 * orders.view_prices, and a place's name locations.view.
 *
 * Ship back, its undo and its shipment details are orders.ship, whoever
 * packs boxes (8a). The supplier's answer, recorded or removed, is
 * orders.update, whoever raises purchases; its amounts reach only a reader
 * with orders.view_prices (R5).
 *
 * Cancel, Ship back and its undo are POSTs to an action, as an RMA's are:
 * events, not a status someone edits.
 */
@Controller({ path: 'supplier-returns', version: '1' })
export class SupplierReturnsController {
  constructor(
    private readonly returns: SupplierReturnsService,
    private readonly list: SupplierReturnListService,
    private readonly shipBacks: ShipBackService,
    private readonly answers: SupplierAnswersService,
    private readonly permissions: PermissionsService,
  ) {}

  /**
   * Returns, To suppliers (R8): a page, the longest wait first, with the
   * quick filters' counts beside the first; the credit expected only with
   * orders.view_prices. Its query in the address, so a filtered list is a
   * link and Back restores it.
   */
  @Get()
  @RequirePermissions(PERMISSIONS.ORDERS_VIEW)
  async listReturns(
    @Query() query: ListSupplierReturnsDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<SupplierReturnPage> {
    return this.list.list(
      query,
      await this.seesPrices(user),
      localeOf(acceptLanguage),
    );
  }

  /**
   * Every return the filters keep, as CSV (ADR-057): the list's own query,
   * every page, its items by their base names as every CSV keeps them
   * (ADR-056), the credit expected a line a currency, only with
   * orders.view_prices.
   */
  @Get('export')
  @RequirePermissions(PERMISSIONS.ORDERS_VIEW)
  @Audited({
    action: AUDIT_ACTIONS.LIST_EXPORTED,
    resourceType: 'supplier_returns',
  })
  async exportReturns(
    @Query() query: ListSupplierReturnsDto,
    @CurrentUser() user: RequestContext,
    @Res({ passthrough: true }) res: Response,
    @AcceptLanguage() acceptLanguage?: string,
  ) {
    const seesPrices = await this.seesPrices(user);
    const rows = await everyRow(async (before, limit) => {
      const page = await this.list.list(
        { ...query, cursor: before, limit },
        seesPrices,
        null,
      );
      return { entries: page.entries, nextCursor: page.nextCursor };
    });
    recordContext({
      list: 'supplier_returns',
      filters: exportFilters({ ...query, cursor: undefined }),
      rows: rows.length,
    });
    return csvFile(
      res,
      'supplier-returns',
      supplierReturnColumns(seesPrices),
      supplierReturnLines(rows),
      localeOf(acceptLanguage),
    );
  }

  /** Return to supplier… from a purchase: what it may still send back. */
  @Get('returnable/:orderId')
  @RequirePermissions(PERMISSIONS.ORDERS_VIEW)
  async returnable(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<SupplierReturnablePurchaseEnvelope> {
    const held = await this.permissions.heldBy(user.membershipId);
    return {
      purchase: await this.returns.returnable(
        orderId,
        held.has(PERMISSIONS.ORDERS_VIEW_PRICES),
        held.has(PERMISSIONS.LOCATIONS_VIEW),
        localeOf(acceptLanguage),
      ),
    };
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.ORDERS_VIEW)
  async get(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<SupplierReturnEnvelope> {
    const held = await this.permissions.heldBy(user.membershipId);
    return {
      supplierReturn: await this.returns.findById(
        id,
        held.has(PERMISSIONS.ORDERS_VIEW_PRICES),
        localeOf(acceptLanguage),
        held.has(PERMISSIONS.LOCATIONS_VIEW),
      ),
    };
  }

  /** The shelves Ship back proposes, each pile its lines may leave from. */
  @Get(':id/ship-back')
  @RequirePermissions(PERMISSIONS.ORDERS_SHIP)
  async shipBackPlan(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
  ): Promise<SupplierReturnShipBackEnvelope> {
    const held = await this.permissions.heldBy(user.membershipId);
    return {
      shipBack: {
        places: await this.shipBacks.plan(
          id,
          held.has(PERMISSIONS.LOCATIONS_VIEW),
        ),
      },
    };
  }

  /**
   * The credit expected of a return not yet raised (S3b), for Return to
   * supplier…'s figure: the body raising takes, checked by its rules and
   * priced as it would be, by the piece the return's read asks. A POST
   * only because the question has a body; it writes nothing, so it is not
   * audited. Its answer is money, so it needs orders.view_prices beside
   * orders.update.
   */
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ORDERS_UPDATE, PERMISSIONS.ORDERS_VIEW_PRICES)
  async previewCredit(
    @Body() dto: RaiseSupplierReturnDto,
  ): Promise<SupplierReturnCreditPreviewEnvelope> {
    return { credit: await this.returns.previewCredit(dto) };
  }

  /** From a purchase, naming it, or with no purchase, naming the supplier. */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(PERMISSIONS.ORDERS_UPDATE)
  @Audited({
    action: AUDIT_ACTIONS.SUPPLIER_RETURN_CREATED,
    resourceType: 'supplier_return',
    resourceId: (response: { supplierReturn: { id: string } }) =>
      response.supplierReturn.id,
    // Not the note: free text stays on the document (ADR-018).
    fields: ['orderId', 'partnerId', 'supplierReturnNumber', 'lines'],
  })
  async raise(
    @Body() dto: RaiseSupplierReturnDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<SupplierReturnEnvelope> {
    const { id } = await this.returns.raise(dto, user.userId);
    return {
      supplierReturn: await this.returns.findById(
        id,
        await this.seesPrices(user),
        localeOf(acceptLanguage),
      ),
    };
  }

  /** Its supplier's number, its note or its lines, while it is open. */
  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.ORDERS_UPDATE)
  @Audited({
    action: AUDIT_ACTIONS.SUPPLIER_RETURN_UPDATED,
    resourceType: 'supplier_return',
    resourceId: (_response, request) => request.params.id,
    fields: ['supplierReturnNumber', 'lines'],
  })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplierReturnDto,
  ): Promise<void> {
    await this.returns.update(id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.ORDERS_UPDATE)
  @Audited({
    action: AUDIT_ACTIONS.SUPPLIER_RETURN_CANCELLED,
    resourceType: 'supplier_return',
    resourceId: (_response, request) => request.params.id,
  })
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.returns.cancel(id, user.userId);
  }

  /**
   * Ship back (R3): the goods leave, from the shelves named or those the
   * server proposes. The return as it now is, waiting or closed.
   */
  @Post(':id/ship-back')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ORDERS_SHIP)
  @Audited({
    action: AUDIT_ACTIONS.SUPPLIER_RETURN_SHIPPED_BACK,
    resourceType: 'supplier_return',
    resourceId: (_response, request) => request.params.id,
    fields: ['carrier', 'trackingNumber', 'collectedBy'],
  })
  async shipBack(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ShipBackDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<SupplierReturnEnvelope> {
    await this.shipBacks.shipBack(id, dto, user.userId);
    return this.get(id, user, acceptLanguage);
  }

  /**
   * Undo ship back (R4): each lot back on the shelf it left; the return
   * open again. Why stays on the return, out of the payload (ADR-018).
   */
  @Post(':id/undo-ship-back')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.ORDERS_SHIP)
  @Audited({
    action: AUDIT_ACTIONS.SUPPLIER_RETURN_SHIP_BACK_UNDONE,
    resourceType: 'supplier_return',
    resourceId: (_response, request) => request.params.id,
  })
  async undoShipBack(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UndoShipBackDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<SupplierReturnEnvelope> {
    await this.shipBacks.undo(id, dto, user.userId);
    return this.get(id, user, acceptLanguage);
  }

  /** Edit shipment details, while the return is not cancelled (R3). */
  @Patch(':id/shipment')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.ORDERS_SHIP)
  @Audited({
    action: AUDIT_ACTIONS.SUPPLIER_RETURN_SHIPMENT_UPDATED,
    resourceType: 'supplier_return',
    resourceId: (_response, request) => request.params.id,
    fields: ['carrier', 'trackingNumber', 'collectedBy'],
  })
  async updateShipment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ShipBackDetailsDto,
  ): Promise<void> {
    await this.shipBacks.updateDetails(id, dto);
  }

  /**
   * The supplier's answer (R5): each line's, and how the credit came, one
   * a currency. The return closes; the page reads it again. Their
   * reference is kept in the payload as a number they gave; why an amount
   * differs is free text and stays out (ADR-018).
   */
  @Post(':id/answer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.ORDERS_UPDATE)
  @Audited({
    action: AUDIT_ACTIONS.SUPPLIER_RETURN_ANSWERED,
    resourceType: 'supplier_return',
    resourceId: (_response, request) => request.params.id,
  })
  async recordAnswer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RecordSupplierAnswerDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.answers.record(id, dto, user.userId);
  }

  /** An answer recorded wrongly, removed: the return waits again (R5). */
  @Post(':id/remove-answer')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.ORDERS_UPDATE)
  @Audited({
    action: AUDIT_ACTIONS.SUPPLIER_RETURN_ANSWER_REMOVED,
    resourceType: 'supplier_return',
    resourceId: (_response, request) => request.params.id,
  })
  async removeAnswer(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.answers.remove(id);
  }

  /** Whether the reader may see an order's prices (ADR-080). */
  private async seesPrices(user: RequestContext): Promise<boolean> {
    const held = await this.permissions.heldBy(user.membershipId);
    return held.has(PERMISSIONS.ORDERS_VIEW_PRICES);
  }
}
