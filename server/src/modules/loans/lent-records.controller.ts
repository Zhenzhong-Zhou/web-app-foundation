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
import { PermissionsService } from '../../core/authorization/permissions.service';
import { RequirePermissions } from '../../core/authorization/require-permissions.decorator';
import { AcceptLanguage } from '../../i18n/accept-language.decorator';
import { localeOf } from '../../i18n/translate';
import { CloseService } from './close.service';
import { CloseDto, UndoCloseDto } from './dto/close.dto';
import {
  HandOverDetailsDto,
  HandOverDto,
  HandOverPlanQueryDto,
  UndoHandOverDto,
} from './dto/hand-over.dto';
import type {
  LentRecordEnvelope,
  LentRecordHandOverEnvelope,
} from './dto/lent-record-response.dto';
import { RaiseLentRecordDto } from './dto/raise-lent-record.dto';
import { TakeBackDto, UndoTakeBackDto } from './dto/take-back.dto';
import { UpdateLentRecordDto } from './dto/update-lent-record.dto';
import { HandOverService } from './hand-over.service';
import { LentRecordsService } from './lent-records.service';
import { TakeBackService } from './take-back.service';

/**
 * Lent records (ADR-099): raised, read, changed and cancelled while to
 * hand over; handed over, taken back, closed, and each undone. No
 * permission of their own (A3): seeing one is stock.view; closing what
 * will not come back, and its undo, stock.adjust, the right that corrects
 * a count; every other route stock.move, whoever moves stock.
 *
 * Cancel is a POST to an action, as a supplier return's is: an event, not
 * a status someone edits.
 */
@Controller({ path: 'lent-records', version: '1' })
export class LentRecordsController {
  constructor(
    private readonly records: LentRecordsService,
    private readonly handOvers: HandOverService,
    private readonly takeBacks: TakeBackService,
    private readonly closes: CloseService,
    private readonly permissions: PermissionsService,
  ) {}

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

  /**
   * Hand over's proposal (R3): each line's lots and shelves from the place
   * chosen, a shelf's name for a reader with locations.view (ADR-093, 96a).
   */
  @Get(':id/hand-over')
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  async handOverPlan(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: HandOverPlanQueryDto,
    @CurrentUser() user: RequestContext,
  ): Promise<LentRecordHandOverEnvelope> {
    const held = await this.permissions.heldBy(user.membershipId);
    return {
      handOver: await this.handOvers.plan(
        id,
        query.fromLocationId,
        held.has(PERMISSIONS.LOCATIONS_VIEW),
      ),
    };
  }

  /**
   * Hand over (R3): each lot to the holder's place, once and whole; the
   * page reads the record again. Received by is the name signed on the
   * paper, kept in the payload as Picked by is (ADR-097, R16).
   */
  @Post(':id/hand-over')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_HANDED_OVER,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
    fields: ['receivedBy'],
  })
  async handOver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HandOverDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.handOvers.handOver(id, dto, user.userId);
  }

  /** Received by corrected, once handed over (E4). */
  @Patch(':id/hand-over')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_HAND_OVER_UPDATED,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
    fields: ['receivedBy'],
  })
  async updateHandOver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: HandOverDetailsDto,
  ): Promise<void> {
    await this.handOvers.updateDetails(id, dto);
  }

  /**
   * Undo hand-over (R3, E11): each lot back on the shelf it left, the
   * record to hand over again. Why stays on the record, out of the payload
   * (ADR-018).
   */
  @Post(':id/undo-hand-over')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_HAND_OVER_UNDONE,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
  })
  async undoHandOver(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UndoHandOverDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.handOvers.undo(id, dto, user.userId);
  }

  /**
   * Take back (R4): each pile from the holder's place to its shelf, Good
   * or Damaged; the record closes itself at none still with them, and the
   * page reads it again. What is wrong stays on the record and the
   * movement, out of the payload (ADR-018).
   */
  @Post(':id/take-back')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_TAKEN_BACK,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
  })
  async takeBack(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TakeBackDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.takeBacks.takeBack(id, dto, user.userId);
  }

  /**
   * Undo the last take-back (R4, E11): its goods to the holder's place
   * again. Why stays on the take-back, out of the payload (ADR-018).
   */
  @Post(':id/undo-take-back')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_TAKE_BACK_UNDONE,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
  })
  async undoTakeBack(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UndoTakeBackDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.takeBacks.undo(id, dto, user.userId);
  }

  /**
   * Close what will not come back (R5): each pile out of the holder's
   * place at its cost, lost or damaged, or handed out; the record closes
   * itself at none still with them, and the page reads it again. What
   * happened stays on the record and the movement, out of the payload
   * (ADR-018).
   */
  @Post(':id/close')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_ADJUST)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_GOODS_CLOSED,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
  })
  async close(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.closes.close(id, dto, user.userId);
  }

  /**
   * Undo a close (R5; S13a): what it took back at the holder's place, at
   * the value that left. Why stays on the close, out of the payload
   * (ADR-018).
   */
  @Post(':id/undo-close')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_ADJUST)
  @Audited({
    action: AUDIT_ACTIONS.LENT_RECORD_CLOSE_UNDONE,
    resourceType: 'lent_record',
    resourceId: (_response, request) => request.params.id,
  })
  async undoClose(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UndoCloseDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.closes.undo(id, dto, user.userId);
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
