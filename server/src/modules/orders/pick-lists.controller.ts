import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { AUDIT_ACTIONS } from '../../core/audit/audit-actions';
import { Audited } from '../../core/audit/audited.decorator';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import type { RequestContext } from '../../core/auth/request-context';
import { PERMISSIONS } from '../../core/authorization/permissions';
import { RequirePermissions } from '../../core/authorization/require-permissions.decorator';
import { DocumentsService } from '../../core/documents/documents.service';
import {
  DownloadAsked,
  PdfResponse,
} from '../../core/documents/pdf-response.decorator';
import { recipientLocale } from '../../i18n/translate';
import { PrintPickListDto } from './dto/pick-list.dto';
import type { PickListEnvelope } from './dto/pick-list-response.dto';
import { printablePickList } from './pick-list-document';
import { PickListsService } from './pick-lists.service';

/**
 * A sale's pick lists (ADR-097, R6): printing one, and its PDF. Gated as
 * Ship is, orders.ship, with the sight of places it brings (ADR-080's
 * needs; S13a), since every line names its shelf.
 */
@Controller({ path: 'orders/:id/pick-lists', version: '1' })
export class PickListsController {
  constructor(
    private readonly pickLists: PickListsService,
    private readonly documents: DocumentsService,
  ) {}

  /**
   * A print of what can ship now from the place chosen, stored with its
   * lines, numbered within its order. A write, so audited, by its number
   * and place and never its lines; its PDF is read next, at its own route.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(PERMISSIONS.ORDERS_SHIP, PERMISSIONS.LOCATIONS_VIEW)
  @Audited({
    action: AUDIT_ACTIONS.ORDER_PICK_LIST_PRINTED,
    resourceType: 'order',
    resourceId: (_response, request) => request.params.id,
  })
  async print(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PrintPickListDto,
    @CurrentUser() user: RequestContext,
  ): Promise<PickListEnvelope> {
    return { pickList: await this.pickLists.print(id, dto, user.userId) };
  }

  /**
   * A print as a PDF, as it was printed: inline for Print, an attachment
   * with ?download=1. In the language of whoever opens it (5a): the app's,
   * which the link carries as ?locale=, else the browser's.
   */
  @Get(':pickListId/pdf')
  @RequirePermissions(PERMISSIONS.ORDERS_SHIP, PERMISSIONS.LOCATIONS_VIEW)
  @PdfResponse('/orders/:id')
  async pdf(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('pickListId', ParseUUIDPipe) pickListId: string,
    @DownloadAsked() download: boolean,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const { locale } = req.query;
    const language = recipientLocale(
      typeof locale === 'string' ? locale : undefined,
      req.headers['accept-language'],
    );
    await this.documents.send(
      res,
      download,
      this.pickLists.read(id, pickListId, language).then(printablePickList),
    );
  }
}
