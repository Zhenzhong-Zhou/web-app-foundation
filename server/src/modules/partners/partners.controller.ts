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

import { csvFile, exportFilters, withinLimit } from '../../common/export';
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
import { CreatePartnerDto } from './dto/create-partner.dto';
import { ExportPartnersDto } from './dto/export-partners.dto';
import { ListPartnersDto } from './dto/list-partners.dto';
import type {
  Partner,
  PartnerDetail,
  PartnerEnvelope,
} from './dto/partner-response.dto';
import { UpdatePartnerDto } from './dto/update-partner.dto';
import { PARTNER_COLUMNS } from './partner-exports';
import { MARKS_ALONE, type PartnerSight, partnerSight } from './partner-kinds';
import { PartnersService } from './partners.service';

@Controller({ path: 'partners', version: '1' })
export class PartnersController {
  constructor(
    private readonly partners: PartnersService,
    private readonly permissions: PermissionsService,
  ) {}

  /**
   * Why a partner counts as a customer or a supplier, as far as the reader
   * may see: its orders with orders.view, its runs with production.view,
   * else its marks alone (ADR-026's amendment for #818, R5).
   */
  private async sight(user: RequestContext): Promise<PartnerSight> {
    return partnerSight(await this.permissions.heldBy(user.membershipId));
  }

  @Get()
  @RequirePermissions(PERMISSIONS.PARTNERS_VIEW)
  async list(
    @Query() query: ListPartnersDto,
    @CurrentUser() user: RequestContext,
  ): Promise<Partner[]> {
    return this.partners.list(query, await this.sight(user));
  }

  /**
   * Customers and suppliers as CSV (ADR-057), those its list shows. Above
   * ':id'.
   */
  @Get('export')
  @RequirePermissions(PERMISSIONS.PARTNERS_VIEW)
  @Audited({ action: AUDIT_ACTIONS.LIST_EXPORTED, resourceType: 'partners' })
  async exportPartners(
    @Query() query: ExportPartnersDto,
    @CurrentUser() user: RequestContext,
    @Res({ passthrough: true }) res: Response,
    @AcceptLanguage() acceptLanguage?: string,
  ) {
    const rows = withinLimit(
      await this.partners.exportRows(query, await this.sight(user)),
    );
    // Its filters and its search, as the exports of Orders, Invoices and
    // Movements record theirs; Retired only when on, since the export reads
    // no other value (S3a).
    recordContext({
      list: 'partners',
      filters: exportFilters({
        ...query,
        retired: query.retired === 'true' ? query.retired : undefined,
      }),
      rows: rows.length,
    });
    return csvFile(
      res,
      'partners',
      PARTNER_COLUMNS,
      rows,
      localeOf(acceptLanguage),
    );
  }

  /**
   * Returns the partner with its addresses and contacts embedded.
   *
   * The only consumer is the detail screen, and it wants all three — so this
   * is one request rather than an ?include= protocol built for a single
   * caller. The nested write routes stay as they are: read and write do not
   * have to be symmetrical.
   */
  @Get(':id')
  @RequirePermissions(PERMISSIONS.PARTNERS_VIEW)
  async find(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
  ): Promise<PartnerDetail> {
    return this.partners.findDetail(id, await this.sight(user));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(PERMISSIONS.PARTNERS_CREATE)
  @Audited({
    action: AUDIT_ACTIONS.PARTNER_CREATED,
    resourceType: 'partner',
    resourceId: (response: { partner: { id: string } }) => response.partner.id,
  })
  async create(@Body() dto: CreatePartnerDto): Promise<PartnerEnvelope> {
    const created = await this.partners.create(dto);
    // No order or run names it yet: it counts by its marks, whoever reads.
    return {
      partner: await this.partners.findDetail(created.id, MARKS_ALONE),
    };
  }

  /**
   * Retiring is an update, not a delete: a partner referenced by an order
   * cannot be removed without inventing gaps in the history the order exists to
   * record. There is no partners.delete permission for the same reason.
   */
  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.PARTNERS_UPDATE)
  @Audited({
    action: AUDIT_ACTIONS.PARTNER_UPDATED,
    resourceType: 'partner',
    resourceId: (_response, request) => request.params.id,
  })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePartnerDto,
  ): Promise<void> {
    await this.partners.update(id, dto);
  }
}
