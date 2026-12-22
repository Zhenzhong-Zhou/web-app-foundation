import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { csvFile } from '../../common/export';
import { AUDIT_ACTIONS } from '../../core/audit/audit-actions';
import { recordContext } from '../../core/audit/audit-context';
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
import { pageLocale } from '../../core/documents/refusal-page.filter';
import { AcceptLanguage } from '../../i18n/accept-language.decorator';
import { localeOf } from '../../i18n/translate';
import { ChecksHolderPlacesItself } from '../locations/place-fields';
import { CountSheetCountsService } from './count-sheet-counts.service';
import { printableCountSheet } from './count-sheet-document';
import { countSheetColumns } from './count-sheet-exports';
import { CountSheetListService } from './count-sheet-list.service';
import { CountSheetSubmitService } from './count-sheet-submit.service';
import { CountSheetsService, type SheetReader } from './count-sheets.service';
import {
  AddLineDto,
  CountAgainDto,
  SaveCountDto,
  SaveWhyDto,
} from './dto/count-lines.dto';
import type {
  CountSheetEnvelope,
  CountSheetLineEnvelope,
  CountSheetPage,
  CountSheetPreview,
} from './dto/count-sheet-response.dto';
import { ListCountSheetsDto } from './dto/list-count-sheets.dto';
import { StartCountSheetDto } from './dto/start-count-sheet.dto';

/**
 * Count sheets (ADR-101). No permission of their own (K5a): seeing one is
 * stock.view; typing its counts, adding a line to count and finishing them
 * stock.move; starting one, sending its lines back, saying why one differs, submitting and cancelling it stock.adjust,
 * the right that corrects a count.
 *
 * Finish counting, Count again, Submit and Cancel are each a POST to an action, as
 * a lent record's are: an event, not a status someone edits.
 */
@Controller({ path: 'count-sheets', version: '1' })
export class CountSheetsController {
  constructor(
    private readonly sheets: CountSheetsService,
    private readonly counts: CountSheetCountsService,
    private readonly submitting: CountSheetSubmitService,
    private readonly sheetList: CountSheetListService,
    private readonly permissions: PermissionsService,
    private readonly documents: DocumentsService,
  ) {}

  /** Inventory's third tab (R11): open sheets first, then the newest. */
  @Get()
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  async list(
    @Query() query: ListCountSheetsDto,
    @CurrentUser() user: RequestContext,
  ): Promise<CountSheetPage> {
    const held = await this.permissions.heldBy(user.membershipId);
    return this.sheetList.list(query, held.has(PERMISSIONS.LOCATIONS_VIEW));
  }

  /**
   * What Start would answer for a place, as New count sheet asks once one
   * is chosen (S5a): how many lines are on hand there, or Start's own
   * refusal, its status, code and words. Nothing is started.
   */
  @Get('preview')
  @RequirePermissions(PERMISSIONS.STOCK_ADJUST)
  @ChecksHolderPlacesItself()
  preview(@Query() query: StartCountSheetDto): Promise<CountSheetPreview> {
    return this.sheets.preview(query.locationId);
  }

  /**
   * The sheet and its lines. While the count is blind (R3) no line has
   * its book or its difference: the fields are absent, not empty.
   */
  @Get(':id')
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  async get(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<CountSheetEnvelope> {
    return {
      countSheet: await this.sheets.findById(
        id,
        await this.readerOf(user, acceptLanguage),
      ),
    };
  }

  /**
   * A submitted sheet as CSV (R8, ADR-057), a row a line, with its reader's
   * sight; refused before Submit, 409.
   */
  @Get(':id/export')
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  @Audited({
    action: AUDIT_ACTIONS.LIST_EXPORTED,
    resourceType: 'count_sheet',
    resourceId: (_response, request) => request.params.id,
  })
  async exportSheet(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
    @Res({ passthrough: true }) res: Response,
    @AcceptLanguage() acceptLanguage?: string,
  ) {
    // The base names, as every CSV keeps them (ADR-056).
    const reader = { ...(await this.readerOf(user)), locale: null };
    const sheet = await this.sheets.submittedById(id, reader);
    const rows = sheet.lines.map((line) => ({ sheet, line }));
    recordContext({ list: 'count_sheet', filters: { id }, rows: rows.length });
    return csvFile(
      res,
      'count-sheet',
      countSheetColumns(reader.seesPlaces),
      rows,
      localeOf(acceptLanguage),
    );
  }

  /**
   * The sheet as a PDF (R14), for whoever may read it, with their sight:
   * the paper to count on before Submit, blind, and the record after it.
   * Inline for Print, an attachment with ?download=1, in the language of
   * whoever opens it, as the pick list's.
   */
  @Get(':id/pdf')
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  @PdfResponse('/inventory/count-sheets/:id')
  async pdf(
    @Param('id', ParseUUIDPipe) id: string,
    @DownloadAsked() download: boolean,
    @CurrentUser() user: RequestContext,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<void> {
    const language = pageLocale(req);
    const reader = { ...(await this.readerOf(user)), locale: language };
    await this.documents.send(
      res,
      download,
      this.sheets
        .forPaper(id, reader)
        .then((sheet) =>
          printableCountSheet({ sheet, printedAt: new Date(), language }),
        ),
    );
  }

  /** Started, Counting: nothing moves (R2). The read's own detail. */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(PERMISSIONS.STOCK_ADJUST)
  @ChecksHolderPlacesItself()
  @Audited({
    action: AUDIT_ACTIONS.COUNT_SHEET_STARTED,
    resourceType: 'count_sheet',
    resourceId: (response: { countSheet: { id: string } }) =>
      response.countSheet.id,
    fields: ['locationId'],
  })
  async start(
    @Body() dto: StartCountSheetDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<CountSheetEnvelope> {
    const { id } = await this.sheets.start(dto.locationId, user.userId);
    return this.get(id, user, acceptLanguage);
  }

  /**
   * One line's count, saved as its field is left (R3): zero is a count,
   * null clears it. The line as the sheet lists it, with who and when.
   */
  @Put(':id/lines/:lineId/count')
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  async saveCount(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
    @Body() dto: SaveCountDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<CountSheetLineEnvelope> {
    return {
      line: await this.counts.saveCount(
        id,
        lineId,
        dto.countedQuantity,
        user.userId,
        await this.readerOf(user, acceptLanguage),
      ),
    };
  }

  /**
   * A line added while Counting, for stock found that the sheet does not
   * list (R17): an item and one of its lots at a shelf, not counted yet.
   * The line as the sheet lists it, blind.
   */
  @Post(':id/lines')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  async addLine(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddLineDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<CountSheetLineEnvelope> {
    return {
      line: await this.counts.addLine(
        id,
        dto,
        await this.readerOf(user, acceptLanguage),
      ),
    };
  }

  /**
   * The counts closed, the sheet To review (R5). The read's own detail:
   * the lines not counted are those whose count is null, and a role that
   * only counts still has no book.
   */
  @Post(':id/finish-counting')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.COUNT_SHEET_COUNTING_FINISHED,
    resourceType: 'count_sheet',
    resourceId: (_response, request) => request.params.id,
  })
  async finishCounting(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<CountSheetEnvelope> {
    await this.counts.finish(id, user.userId);
    return this.get(id, user, acceptLanguage);
  }

  /** Lines sent back at review, the sheet Counting and blind again (R5). */
  @Post(':id/count-again')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.STOCK_ADJUST)
  @Audited({
    action: AUDIT_ACTIONS.COUNT_SHEET_SENT_BACK,
    resourceType: 'count_sheet',
    resourceId: (_response, request) => request.params.id,
  })
  async countAgain(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CountAgainDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<CountSheetEnvelope> {
    await this.counts.countAgain(id, dto.lineIds);
    return this.get(id, user, acceptLanguage);
  }

  /**
   * Why one line differs, and a note, chosen at review (R16): what its
   * correction will say. The line as the sheet lists it.
   */
  @Put(':id/lines/:lineId/why')
  @RequirePermissions(PERMISSIONS.STOCK_ADJUST)
  async saveWhy(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('lineId', ParseUUIDPipe) lineId: string,
    @Body() dto: SaveWhyDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<CountSheetLineEnvelope> {
    return {
      line: await this.counts.saveWhy(
        id,
        lineId,
        { why: dto.why, note: dto.note },
        await this.readerOf(user, acceptLanguage),
      ),
    };
  }

  /**
   * Every difference written as a correction in one save, or nothing (R6,
   * R7): the sheet is Submitted, and no route changes it afterwards (R8).
   */
  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions(PERMISSIONS.STOCK_ADJUST)
  @Audited({
    action: AUDIT_ACTIONS.COUNT_SHEET_SUBMITTED,
    resourceType: 'count_sheet',
    resourceId: (_response, request) => request.params.id,
  })
  async submit(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<CountSheetEnvelope> {
    await this.submitting.submit(id, user.userId);
    return this.get(id, user, acceptLanguage);
  }

  /** Cancelled before Submit (R10). 204: the screen reads it again. */
  @Post(':id/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_ADJUST)
  @Audited({
    action: AUDIT_ACTIONS.COUNT_SHEET_CANCELLED,
    resourceType: 'count_sheet',
    resourceId: (_response, request) => request.params.id,
  })
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.sheets.cancel(id, user.userId);
  }

  /** What this reader may see of a sheet, by what they hold. */
  private async readerOf(
    user: RequestContext,
    acceptLanguage?: string,
  ): Promise<SheetReader> {
    const held = await this.permissions.heldBy(user.membershipId);
    return {
      userId: user.userId,
      locale: localeOf(acceptLanguage),
      seesPlaces: held.has(PERMISSIONS.LOCATIONS_VIEW),
      correctsCounts: held.has(PERMISSIONS.STOCK_ADJUST),
    };
  }
}
