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
} from '@nestjs/common';

import { AUDIT_ACTIONS } from '../../core/audit/audit-actions';
import { Audited } from '../../core/audit/audited.decorator';
import { CurrentUser } from '../../core/auth/current-user.decorator';
import type { RequestContext } from '../../core/auth/request-context';
import { PERMISSIONS } from '../../core/authorization/permissions';
import { RequirePermissions } from '../../core/authorization/require-permissions.decorator';
import { AcceptLanguage } from '../../i18n/accept-language.decorator';
import { localeOf } from '../../i18n/translate';
import type { LentRecordEnvelope } from './dto/lent-record-response.dto';
import { RaiseLentRecordDto } from './dto/raise-lent-record.dto';
import { UpdateLentRecordDto } from './dto/update-lent-record.dto';
import { LentRecordsService } from './lent-records.service';

/**
 * Lent records (ADR-099): raised, read, changed and cancelled while to
 * hand over. No permission of their own (A3): seeing one is stock.view,
 * raising, changing and cancelling one stock.move, whoever moves stock.
 *
 * Cancel is a POST to an action, as a supplier return's is: an event, not
 * a status someone edits.
 */
@Controller({ path: 'lent-records', version: '1' })
export class LentRecordsController {
  constructor(private readonly records: LentRecordsService) {}

  @Get(':id')
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  async get(
    @Param('id', ParseUUIDPipe) id: string,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<LentRecordEnvelope> {
    return {
      lentRecord: await this.records.findById(id, localeOf(acceptLanguage)),
    };
  }

  /** Raised, to hand over: nothing moves (R2). The read's own detail. */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_CREATED,
    resourceType: 'lent_record',
    resourceId: (response: { lentRecord: { id: string } }) =>
      response.lentRecord.id,
    // Not the note, the contact or our own people's words: free text stays
    // on the record (ADR-018).
    fields: ['partnerId', 'purpose', 'expectedBack', 'theirReference', 'lines'],
  })
  async raise(
    @Body() dto: RaiseLentRecordDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<LentRecordEnvelope> {
    const { id } = await this.records.raise(dto, user.userId);
    return this.get(id, acceptLanguage);
  }

  /** Its holder, why, day, contact, reference, note or lines (R2). */
  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_UPDATED,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
    fields: ['partnerId', 'purpose', 'expectedBack', 'theirReference', 'lines'],
  })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLentRecordDto,
  ): Promise<void> {
    await this.records.update(id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_CANCELLED,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
  })
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.records.cancel(id, user.userId);
  }
}
