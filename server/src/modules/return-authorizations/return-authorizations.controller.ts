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
} from '@nestjs/common';

import { AUDIT_ACTIONS } from '../../core/audit/audit-actions';
import { Audited } from '../../core/audit/audited.decorator';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import type { RequestContext } from '../../core/auth/request-context';
import { PERMISSIONS } from '../../core/authorization/permissions';
import { RequirePermissions } from '../../core/authorization/require-permissions.decorator';
import { AcceptLanguage } from '../../i18n/accept-language.decorator';
import { localeOf } from '../../i18n/translate';
import { CreateReturnAuthorizationDto } from './dto/create-return-authorization.dto';
import { LinkReturnDto } from './dto/link-return.dto';
import { ListReturnAuthorizationsDto } from './dto/list-return-authorizations.dto';
import type {
  ReplacementEnvelope,
  ReturnAuthorizationEnvelope,
  ReturnAuthorizationPage,
} from './dto/return-authorization-response.dto';
import { UpdateReturnAuthorizationDto } from './dto/update-return-authorization.dto';
import { ReturnAuthorizationReceiptsService } from './return-authorization-receipts.service';
import { ReturnAuthorizationReplacementsService } from './return-authorization-replacements.service';
import { ReturnAuthorizationsService } from './return-authorizations.service';

/**
 * Return authorizations (ADR-047): raised, read, cancelled, closed, and a
 * return received without one linked to it afterwards. Receiving against
 * one is the returns route's; crediting one is the credit notes'.
 *
 * Cancel and close are POSTs to actions, as ship, issue and void are: each
 * is an event with its own refusals, not a status someone edits.
 */
@Controller({ path: 'return-authorizations', version: '1' })
export class ReturnAuthorizationsController {
  constructor(
    private readonly rmas: ReturnAuthorizationsService,
    private readonly receipts: ReturnAuthorizationReceiptsService,
    private readonly replacements: ReturnAuthorizationReplacementsService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.RETURN_AUTHORIZATIONS_VIEW)
  list(
    @Query() query: ListReturnAuthorizationsDto,
  ): Promise<ReturnAuthorizationPage> {
    return this.rmas.list(query);
  }

  /** Each line's item named in the reader's language (#296). */
  @Get(':id')
  @RequirePermissions(PERMISSIONS.RETURN_AUTHORIZATIONS_VIEW)
  async get(
    @Param('id', ParseUUIDPipe) id: string,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<ReturnAuthorizationEnvelope> {
    return {
      returnAuthorization: await this.rmas.findById(
        id,
        localeOf(acceptLanguage),
      ),
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(PERMISSIONS.RETURN_AUTHORIZATIONS_CREATE)
  @Audited({
    action: AUDIT_ACTIONS.RETURN_AUTHORIZATION_CREATED,
    resourceType: 'return_authorization',
    resourceId: (response: { returnAuthorization: { id: string } }) =>
      response.returnAuthorization.id,
    // Not the reason or note: free text stays on the document (ADR-018).
    fields: ['orderId', 'invoiceId', 'expectsGoods', 'sendBackToId', 'lines'],
  })
  async create(
    @Body() dto: CreateReturnAuthorizationDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<ReturnAuthorizationEnvelope> {
    const created = await this.rmas.create(dto, user.userId);
    return {
      returnAuthorization: await this.rmas.findById(
        created.id,
        localeOf(acceptLanguage),
      ),
    };
  }

  /**
   * Where the goods come back to (ADR-071, amended): the one thing on an
   * RMA that changes after it is raised. A PATCH, unlike cancel and close:
   * it edits a field rather than recording an event.
   */
  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.RETURN_AUTHORIZATIONS_UPDATE)
  @Audited({
    action: AUDIT_ACTIONS.RETURN_AUTHORIZATION_UPDATED,
    resourceType: 'return_authorization',
    resourceId: (_response, request) => request.params.id,
    fields: ['sendBackToId'],
  })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateReturnAuthorizationDto,
  ): Promise<void> {
    await this.rmas.update(id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.RETURN_AUTHORIZATIONS_UPDATE)
  @Audited({
    action: AUDIT_ACTIONS.RETURN_AUTHORIZATION_CANCELLED,
    resourceType: 'return_authorization',
    resourceId: (_response, request) => request.params.id,
  })
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.rmas.cancel(id, user.userId);
  }

  @Post(':id/close')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.RETURN_AUTHORIZATIONS_UPDATE)
  @Audited({
    action: AUDIT_ACTIONS.RETURN_AUTHORIZATION_CLOSED,
    resourceType: 'return_authorization',
    resourceId: (_response, request) => request.params.id,
  })
  async close(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.rmas.close(id, user.userId);
  }

  /**
   * Counts a return already received against this RMA. Customer service's
   * act, not the dock's: deciding that goods which arrived unannounced were
   * the ones agreed to.
   */
  @Post(':id/returns')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.RETURN_AUTHORIZATIONS_UPDATE)
  @Audited({
    action: AUDIT_ACTIONS.RETURN_AUTHORIZATION_RETURN_LINKED,
    resourceType: 'return_authorization',
    resourceId: (_response, request) => request.params.id,
    fields: ['returnId'],
  })
  async linkReturn(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkReturnDto,
  ): Promise<void> {
    await this.receipts.linkReturn(id, dto.returnId);
  }

  /**
   * A draft sale at zero for the lines resolved as replace. Customer
   * service's act, as the RMA is; the order is then confirmed and shipped
   * as any sale, by whoever does that. It raises an order, so it also
   * needs orders.create, which a role holding only the RMA's update need
   * not (ADR-080).
   */
  @Post(':id/replacement')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(
    PERMISSIONS.RETURN_AUTHORIZATIONS_UPDATE,
    PERMISSIONS.ORDERS_CREATE,
  )
  @Audited({
    action: AUDIT_ACTIONS.RETURN_AUTHORIZATION_REPLACEMENT_RAISED,
    resourceType: 'return_authorization',
    resourceId: (_response, request) => request.params.id,
  })
  async raiseReplacement(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
  ): Promise<ReplacementEnvelope> {
    // By id: the order is read through its own route, and the orders
    // module depends on this one, so it cannot be read from here.
    const order = await this.replacements.raiseReplacement(id, user.userId);
    return { order: { id: order.id } };
  }
}
