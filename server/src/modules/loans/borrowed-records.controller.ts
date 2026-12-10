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
import { RequirePermissions } from '../../core/authorization/require-permissions.decorator';
import { AcceptLanguage } from '../../i18n/accept-language.decorator';
import { localeOf } from '../../i18n/translate';
import { BorrowedCorrectionsService } from './borrowed-corrections.service';
import {
  borrowedRecordColumns,
  borrowedRecordLines,
} from './borrowed-record-exports';
import { BorrowedRecordListService } from './borrowed-record-list.service';
import { BorrowedRecordsService } from './borrowed-records.service';
import type {
  BorrowedRecordEnvelope,
  BorrowedRecordPage,
} from './dto/borrowed-record-response.dto';
import {
  CancelBorrowedRecordDto,
  MoveGiveBackDayDto,
  UndoSettlementDto,
  UpdateBorrowedRecordDto,
} from './dto/correct-borrowed.dto';
import { ListBorrowedRecordsDto } from './dto/list-borrowed-records.dto';
import {
  GiveBackDto,
  LostOrDamagedDto,
  RecordBorrowedDto,
} from './dto/record-borrowed.dto';

/**
 * Borrowed records (ADR-099, R7): another party's goods kept here, outside
 * stock; recorded, given back in parts, and lost or damaged here; and
 * corrected as a lent record is (S19a). No permission of their own (A3),
 * the same three as a lent record: seeing one is stock.view; recording,
 * giving back, changing, moving the day, cancelling and undoing a
 * give-back, stock.move; lost or damaged here and its undo, as a lent
 * record's close, stock.adjust.
 */
@Controller({ path: 'borrowed-records', version: '1' })
export class BorrowedRecordsController {
  constructor(
    private readonly records: BorrowedRecordsService,
    private readonly list: BorrowedRecordListService,
    private readonly corrections: BorrowedCorrectionsService,
  ) {}

  /**
   * Lent and borrowed, Borrowed (R7, R8): a page, the longest late first,
   * with the quick filters' counts beside the first. Its query in the
   * address, so a filtered list is a link and Back restores it.
   */
  @Get()
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  async listRecords(
    @Query() query: ListBorrowedRecordsDto,
  ): Promise<BorrowedRecordPage> {
    return this.list.list(query);
  }

  /**
   * Every record the filters keep, as CSV (ADR-057): the list's own
   * query, every page, a line for each unit a record borrows in.
   */
  @Get('export')
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  @Audited({
    action: AUDIT_ACTIONS.LIST_EXPORTED,
    resourceType: 'borrowed_records',
  })
  async exportRecords(
    @Query() query: ListBorrowedRecordsDto,
    @Res({ passthrough: true }) res: Response,
    @AcceptLanguage() acceptLanguage?: string,
  ) {
    const rows = await everyRow(async (before, limit) => {
      const page = await this.list.list({ ...query, cursor: before, limit });
      return { entries: page.entries, nextCursor: page.nextCursor };
    });
    recordContext({
      list: 'borrowed_records',
      filters: exportFilters({ ...query, cursor: undefined }),
      rows: rows.length,
    });
    return csvFile(
      res,
      'borrowed-records',
      borrowedRecordColumns(),
      borrowedRecordLines(rows),
      localeOf(acceptLanguage),
    );
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.STOCK_VIEW)
  async get(
    @Param('id', ParseUUIDPipe) id: string,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<BorrowedRecordEnvelope> {
    return {
      borrowedRecord: await this.records.findById(id, localeOf(acceptLanguage)),
    };
  }

  /** Recorded: nothing enters stock (R7). The read's own detail. */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.BORROWED_RECORD_CREATED,
    resourceType: 'borrowed_record',
    resourceId: (response: { borrowedRecord: { id: string } }) =>
      response.borrowedRecord.id,
    // Not the condition, the note or the contact: free text stays on the
    // record (ADR-018). What was borrowed is the context's items.
    fields: ['partnerId', 'purpose', 'giveBackBy', 'theirReference'],
  })
  async record(
    @Body() dto: RecordBorrowedDto,
    @CurrentUser() user: RequestContext,
    @AcceptLanguage() acceptLanguage?: string,
  ): Promise<BorrowedRecordEnvelope> {
    const { id } = await this.records.record(dto, user.userId);
    return this.get(id, acceptLanguage);
  }

  /**
   * Give back… (R7): what goes back to its owner; the record closes itself
   * at none still here, and the page reads it again.
   */
  @Post(':id/give-back')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.BORROWED_RECORD_GIVEN_BACK,
    resourceType: 'borrowed_record',
    resourceId: (_response, request) => request.params.id,
  })
  async giveBack(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: GiveBackDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.records.giveBack(id, dto, user.userId);
  }

  /**
   * Lost or damaged here (R7, E6): how many, what happened, which stays on
   * the record and out of the payload (ADR-018), and the day the owner was
   * told; the record closes itself at none still here.
   */
  @Post(':id/lost-or-damaged')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_ADJUST)
  @Audited({
    action: AUDIT_ACTIONS.BORROWED_RECORD_LOST_OR_DAMAGED,
    resourceType: 'borrowed_record',
    resourceId: (_response, request) => request.params.id,
  })
  async lostOrDamaged(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LostOrDamagedDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.records.lostOrDamaged(id, dto, user.userId);
  }

  /**
   * Edit… (S19a): whose, why, the condition, their reference, the contact,
   * the note and the lines while nothing stands given back or lost; the
   * contact, their reference and the note alone after that. The page reads
   * it again.
   */
  @Patch(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.BORROWED_RECORD_UPDATED,
    resourceType: 'borrowed_record',
    resourceId: (_response, request) => request.params.id,
    // Not the condition, the note or the contact: free text stays on the
    // record (ADR-018). Lines changed are the context's items.
    fields: ['partnerId', 'purpose', 'theirReference'],
  })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBorrowedRecordDto,
  ): Promise<void> {
    await this.corrections.update(id, dto);
  }

  /**
   * Move the day… (R7 as R6, E8; S19a): the new day to give back, kept in
   * History with why, which stays out of the payload (ADR-018).
   */
  @Post(':id/move-day')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.BORROWED_RECORD_DAY_MOVED,
    resourceType: 'borrowed_record',
    resourceId: (_response, request) => request.params.id,
    fields: ['giveBackBy'],
  })
  async moveDay(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MoveGiveBackDayDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.corrections.moveDay(id, dto, user.userId);
  }

  /**
   * Cancel record… (S19a): while nothing stands given back or lost. Why
   * stays on the record, out of the payload (ADR-018).
   */
  @Post(':id/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.BORROWED_RECORD_CANCELLED,
    resourceType: 'borrowed_record',
    resourceId: (_response, request) => request.params.id,
  })
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelBorrowedRecordDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.corrections.cancel(id, dto, user.userId);
  }

  /**
   * Undo the last give-back (S19a): its goods here again. Why stays on the
   * give-back, out of the payload (ADR-018).
   */
  @Post(':id/undo-give-back')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_MOVE)
  @Audited({
    action: AUDIT_ACTIONS.BORROWED_RECORD_GIVE_BACK_UNDONE,
    resourceType: 'borrowed_record',
    resourceId: (_response, request) => request.params.id,
  })
  async undoGiveBack(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UndoSettlementDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.corrections.undoGiveBack(id, dto, user.userId);
  }

  /**
   * Undo lost or damaged (S19a): its goods here again; stock.adjust's, as
   * Lost or damaged here is. Why stays on the part, out of the payload
   * (ADR-018).
   */
  @Post(':id/undo-lost-or-damaged')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions(PERMISSIONS.STOCK_ADJUST)
  @Audited({
    action: AUDIT_ACTIONS.BORROWED_RECORD_LOST_OR_DAMAGED_UNDONE,
    resourceType: 'borrowed_record',
    resourceId: (_response, request) => request.params.id,
  })
  async undoLostOrDamaged(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UndoSettlementDto,
    @CurrentUser() user: RequestContext,
  ): Promise<void> {
    await this.corrections.undoLostOrDamaged(id, dto, user.userId);
  }
}
