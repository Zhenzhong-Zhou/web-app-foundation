import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';

import { AUDIT_ACTIONS } from '../../core/audit/audit-actions';
import { Audited } from '../../core/audit/audited.decorator';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import type { RequestContext } from '../../core/auth/request-context';
import { PERMISSIONS } from '../../core/authorization/permissions';
import { PermissionsService } from '../../core/authorization/permissions.service';
import { RequirePermissions } from '../../core/authorization/require-permissions.decorator';
import { AcceptLanguage } from '../../i18n/accept-language.decorator';
import { localeOf } from '../../i18n/translate';
import { ChecksHolderPlacesItself } from '../locations/place-fields';
import { CountSheetListService } from './count-sheet-list.service';
import { CountSheetsService } from './count-sheets.service';
import type {
  CountSheetEnvelope,
  CountSheetPage,
  CountSheetPreview,
} from './dto/count-sheet-response.dto';
import { ListCountSheetsDto } from './dto/list-count-sheets.dto';
import { StartCountSheetDto } from './dto/start-count-sheet.dto';

/**
 * Count sheets (ADR-101). No permission of their own (K5a): seeing one is
 * stock.view; starting and cancelling one stock.adjust, the right that
 * corrects a count.
 *
 * Cancel is a POST to an action, as a lent record's is: an event, not a
 * status someone edits.
 */
@Controller({ path: 'count-sheets', version: '1' })
export class CountSheetsController {
  constructor(
    private readonly sheets: CountSheetsService,
    private readonly sheetList: CountSheetListService,
    private readonly permissions: PermissionsService,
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
    const held = await this.permissions.heldBy(user.membershipId);
    return {
      countSheet: await this.sheets.findById(id, {
        locale: localeOf(acceptLanguage),
        seesPlaces: held.has(PERMISSIONS.LOCATIONS_VIEW),
        correctsCounts: held.has(PERMISSIONS.STOCK_ADJUST),
      }),
    };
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
}
